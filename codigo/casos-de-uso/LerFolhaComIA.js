import { logSistema, CATEGORIAS_LOG } from '../utilitarios/RegistradorLog.js';

export const MODELO_IA_PADRAO = 'gemini-4-hydrogen';
export const ENDPOINT_INTERACTIONS = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export class LerFolhaComIA {
    constructor(chaveApiGemini, { modelo = MODELO_IA_PADRAO, fetchFn = null, logger = logSistema } = {}) {
        this.chaveApi = String(chaveApiGemini || '').trim();
        this.modelo = modelo;
        this.fetchFn = fetchFn || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
        this.logger = logger;
    }

    async arquivoParaBase64(arquivo) {
        if (typeof FileReader !== 'undefined') {
            return new Promise((resolve, reject) => {
                const leitor = new FileReader();
                leitor.onload = () => {
                    const resultado = String(leitor.result || '');
                    resolve(resultado.includes(',') ? resultado.split(',')[1] : resultado);
                };
                leitor.onerror = erro => reject(erro);
                leitor.readAsDataURL(arquivo);
            });
        }

        if (arquivo && typeof arquivo.arrayBuffer === 'function') {
            const buffer = Buffer.from(await arquivo.arrayBuffer());
            return buffer.toString('base64');
        }

        throw new Error('Formato de imagem não suportado neste ambiente.');
    }

    async prepararImagemParaEnvio(arquivo, { larguraMaxima = 1600, qualidade = 0.82 } = {}) {
        const tamanhoOriginalKb = Math.max(1, Math.round((arquivo?.size || 0) / 1024));
        const mimeOriginal = arquivo?.type || 'image/jpeg';

        const podeComprimirNoBrowser = (
            typeof document !== 'undefined' &&
            typeof Image !== 'undefined' &&
            typeof URL !== 'undefined' &&
            typeof URL.createObjectURL === 'function'
        );

        if (!podeComprimirNoBrowser) {
            const base64 = await this.arquivoParaBase64(arquivo);
            return {
                base64,
                mimeType: mimeOriginal,
                tamanhoOriginalKb,
                tamanhoComprimidoKb: tamanhoOriginalKb,
                comprimida: false
            };
        }

        try {
            const urlObj = URL.createObjectURL(arquivo);
            const img = await new Promise((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error('Falha ao decodificar imagem para compressão.'));
                el.src = urlObj;
            });
            URL.revokeObjectURL(urlObj);

            const escala = Math.min(1, larguraMaxima / Math.max(img.width || 1, img.height || 1));
            const largura = Math.max(1, Math.round(img.width * escala));
            const altura = Math.max(1, Math.round(img.height * escala));

            const canvas = document.createElement('canvas');
            canvas.width = largura;
            canvas.height = altura;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, largura, altura);

            const dataUrl = canvas.toDataURL('image/jpeg', qualidade);
            const base64Comprimido = dataUrl.split(',')[1];
            const tamanhoComprimidoKb = Math.max(1, Math.round((base64Comprimido.length * 0.75) / 1024));

            if (tamanhoComprimidoKb < tamanhoOriginalKb || escala < 1) {
                return {
                    base64: base64Comprimido,
                    mimeType: 'image/jpeg',
                    tamanhoOriginalKb,
                    tamanhoComprimidoKb,
                    comprimida: true
                };
            }
        } catch (_) {
            // Fallback seguro para a imagem original caso o canvas falhe
        }

        const base64 = await this.arquivoParaBase64(arquivo);
        return {
            base64,
            mimeType: mimeOriginal,
            tamanhoOriginalKb,
            tamanhoComprimidoKb: tamanhoOriginalKb,
            comprimida: false
        };
    }

    construirPrompt({ produtos = [], clientes = [] } = {}) {
        const listaProdutos = (produtos || [])
            .slice(0, 60)
            .map(p => `- ${p.nome} (R$ ${Number(p.precoVenda || 0).toFixed(2)})`)
            .join('\n');

        const listaClientes = (clientes || [])
            .slice(0, 80)
            .map(c => c.nome)
            .join(', ');

        return `Você é um especialista em ler folhas impressas com anotações manuscritas de consumo corporativo de chocolates (Cacau Show).
Analise com precisão a imagem da tabela em anexo.

COMO LER A TABELA:
1. Leia os nomes dos produtos diretamente no cabeçalho das colunas da folha (ou no card de destaque se for folha de 1 produto).
2. Para CADA linha preenchida à mão na tabela:
   - Extraia o "nomeCliente" (Nome Completo) e o "setor" (se houver coluna Setor, senão "").
   - Para cada coluna de chocolate com marcação (números 1, 2, 3 ou tracinhos I, II, III, X), gere um item separado com a quantidade inteira correspondente.
   - Ignore linhas em branco sem nome ou sem quantidade marcada.
3. REGRA CRUCIAL DE PAGAMENTO ("pagoNaHora"):
   - Se na linha ou ao lado da quantidade estiver escrito "PG", "pago", "P", "(PG)", "pix" ou similar, defina pagoNaHora: true.
   - Se houver apenas número ou tracinho SEM indicação de pago, defina pagoNaHora: false (fiado para cobrar no fechamento).

${listaProdutos ? `PRODUTOS CADASTRADOS NO ESTOQUE (prefira exatamente estes nomes quando baterem com a coluna da folha):\n${listaProdutos}\n` : ''}
${listaClientes ? `CLIENTES CADASTRADOS (use como referência caso a caligrafia pareça similar):\n${listaClientes}\n` : ''}
Retorne APENAS o JSON estruturado no formato solicitado.`;
    }

    construirSchemaResposta() {
        return {
            type: 'object',
            properties: {
                itens: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            nomeCliente: { type: 'string' },
                            setor: { type: 'string' },
                            nomeChocolate: { type: 'string' },
                            quantidade: { type: 'integer' },
                            pagoNaHora: { type: 'boolean' }
                        },
                        required: ['nomeCliente', 'nomeChocolate', 'quantidade', 'pagoNaHora'],
                        additionalProperties: false
                    }
                }
            },
            required: ['itens'],
            additionalProperties: false
        };
    }

    limparJsonResposta(texto) {
        let limpo = String(texto || '').trim();
        if (limpo.startsWith('```json')) {
            limpo = limpo.replace(/^```json\s*/i, '').replace(/\s*```$/i, '');
        } else if (limpo.startsWith('```')) {
            limpo = limpo.replace(/^```\s*/i, '').replace(/\s*```$/i, '');
        }
        return limpo.trim();
    }

    extrairTextoResposta(dados) {
        if (!dados || typeof dados !== 'object') return null;
        if (dados.output_text) return dados.output_text;

        if (Array.isArray(dados.outputs) && dados.outputs.length > 0) {
            for (let i = dados.outputs.length - 1; i >= 0; i--) {
                if (dados.outputs[i]?.text) return dados.outputs[i].text;
            }
        }

        if (Array.isArray(dados.steps)) {
            for (const step of dados.steps) {
                if (Array.isArray(step.content)) {
                    for (const c of step.content) {
                        if (c.type === 'text' && c.text) return c.text;
                    }
                }
            }
        }

        if (dados.candidates?.[0]?.content?.parts?.[0]?.text) {
            return dados.candidates[0].content.parts[0].text;
        }

        return null;
    }

    normalizarItensResposta(parsed) {
        const listaBruta = Array.isArray(parsed)
            ? parsed
            : (Array.isArray(parsed?.itens) ? parsed.itens : []);

        return listaBruta
            .map(item => ({
                nomeCliente: String(item?.nomeCliente || '').trim(),
                setor: String(item?.setor || '').trim(),
                nomeChocolate: String(item?.nomeChocolate || '').trim(),
                quantidade: Math.round(Number(item?.quantidade || 0)),
                pagoNaHora: Boolean(item?.pagoNaHora)
            }))
            .filter(item => item.quantidade > 0 && (item.nomeCliente || item.nomeChocolate));
    }

    async processarImagemFolha(arquivoImagem, contexto = {}) {
        if (!this.chaveApi) {
            throw new Error('Chave da API do Google Gemini não configurada.');
        }
        if (!this.fetchFn) {
            throw new Error('Fetch indisponível neste ambiente.');
        }

        const inicioMs = Date.now();
        const imagem = await this.prepararImagemParaEnvio(arquivoImagem);

        const corpoRequisicao = {
            model: this.modelo,
            store: false,
            input: [
                {
                    type: 'text',
                    text: this.construirPrompt(contexto)
                },
                {
                    type: 'image',
                    data: imagem.base64,
                    mime_type: imagem.mimeType
                }
            ],
            response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: this.construirSchemaResposta()
            }
        };

        let statusHttp = 0;
        try {
            const resposta = await this.fetchFn(ENDPOINT_INTERACTIONS, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': this.chaveApi
                },
                body: JSON.stringify(corpoRequisicao)
            });

            statusHttp = resposta.status;

            if (!resposta.ok) {
                const erroJson = await resposta.json().catch(() => ({}));
                throw new Error(`Falha na Interactions API (${statusHttp}): ${erroJson.error?.message || resposta.statusText}`);
            }

            const dadosResposta = await resposta.json();
            const textoGerado = this.extrairTextoResposta(dadosResposta);

            if (!textoGerado) {
                throw new Error('A IA não retornou texto compreensível da imagem.');
            }

            const parsed = JSON.parse(this.limparJsonResposta(textoGerado));
            const itensNormalizados = this.normalizarItensResposta(parsed);
            const tempoMs = Date.now() - inicioMs;

            await this.logger?.info(CATEGORIAS_LOG.IA_FOLHA, 'LEITURA_GEMINI_SUCESSO', 'Folha interpretada pelo Gemini', {
                modelo: this.modelo,
                statusHttp,
                tempoMs,
                tamanhoOriginalKb: imagem.tamanhoOriginalKb,
                tamanhoComprimidoKb: imagem.tamanhoComprimidoKb,
                comprimida: imagem.comprimida,
                itensDetectados: itensNormalizados.length,
                qtdPagosNaHora: itensNormalizados.filter(i => i.pagoNaHora).length
            });

            return itensNormalizados;
        } catch (erro) {
            await this.logger?.erro(CATEGORIAS_LOG.IA_FOLHA, 'LEITURA_GEMINI_FALHA', erro, {
                modelo: this.modelo,
                statusHttp,
                tempoMs: Date.now() - inicioMs,
                tamanhoOriginalKb: imagem.tamanhoOriginalKb,
                tamanhoComprimidoKb: imagem.tamanhoComprimidoKb,
                comprimida: imagem.comprimida
            });
            throw erro;
        }
    }
}
