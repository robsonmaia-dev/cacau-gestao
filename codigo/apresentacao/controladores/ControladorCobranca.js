import { TelaCobranca } from '../telas/TelaCobranca.js';
import { GeradorPixClipboard } from '../../utilitarios/GeradorPixClipboard.js';
import { logSistema, CATEGORIAS_LOG } from '../../utilitarios/RegistradorLog.js';
import {
    CalculadoraCobranca,
    adicionarDiasYYYYMMDD,
    formatarDataBR,
    sugerirDatasFechamento,
    sugerirProximoFechamento
} from '../../casos-de-uso/CalculadoraCobranca.js';

function normalizar(texto) {
    return (texto || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

export class ControladorCobranca {
    constructor(repositorioClientes, casoDeUsoGerarCobranca, casoDeUsoRegistrarPagamento, aoAtualizarDados, repositorioConfiguracoes = null) {
        this.repositorioClientes = repositorioClientes;
        this.casoDeUsoGerarCobranca = casoDeUsoGerarCobranca;
        this.casoDeUsoRegistrarPagamento = casoDeUsoRegistrarPagamento;
        this.aoAtualizarDados = aoAtualizarDados;
        this.repositorioConfiguracoes = repositorioConfiguracoes;
        this.container = document.getElementById('conteudo-cobranca');

        this.chavePix = localStorage.getItem('cacau_chave_pix') || '';
        this.linkCatalogo = localStorage.getItem('cacau_link_catalogo') || '';

        const padrao = sugerirDatasFechamento();
        this.dataUltimoFechamento = localStorage.getItem('cacau_data_ultimo_fechamento') || padrao.dataUltimoFechamento;
        this.dataFechamentoAtual = localStorage.getItem('cacau_data_fechamento_atual') || padrao.dataFechamentoAtual;

        this.vendas = [];
        this.devedoresComResumo = [];
        this.previewAtual = null;

        this.filtros = {
            termo: '',
            canal: 'TODOS',
            ordem: 'MAIOR_VALOR'
        };
    }

    async inicializar() {
        await this.atualizarTela();
    }

    async atualizarTela() {
        if (!this.container) return;

        try {
            const padrao = sugerirDatasFechamento();

            if (this.repositorioConfiguracoes) {
                const config = await this.repositorioConfiguracoes.obter();
                if (config.chavePix) this.chavePix = config.chavePix;
                if (config.linkCatalogo) this.linkCatalogo = config.linkCatalogo;
                if (config.dataUltimoFechamento !== undefined && config.dataUltimoFechamento !== '') {
                    this.dataUltimoFechamento = config.dataUltimoFechamento;
                } else {
                    this.dataUltimoFechamento = padrao.dataUltimoFechamento;
                }
                if (config.dataFechamentoAtual !== undefined && config.dataFechamentoAtual !== '') {
                    this.dataFechamentoAtual = config.dataFechamentoAtual;
                } else {
                    this.dataFechamentoAtual = padrao.dataFechamentoAtual;
                }
            }

            const [clientes, vendas] = await Promise.all([
                this.repositorioClientes.obterTodosComHistorico(),
                this.casoDeUsoGerarCobranca.repositorioVendas.obterTodas()
            ]);

            this.vendas = vendas;

            const todosDevedores = clientes.filter(c => c.possuiDebito());
            let qtdApenasPosFechamento = 0;

            this.devedoresComResumo = [];
            for (const cli of todosDevedores) {
                const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
                    cliente: cli,
                    vendas: this.vendas,
                    dataUltimoFechamento: this.dataUltimoFechamento,
                    dataFechamentoAtual: this.dataFechamentoAtual
                });

                if (resumo.totalACobrarFechamento > 0) {
                    this.devedoresComResumo.push({ cliente: cli, resumo });
                } else {
                    qtdApenasPosFechamento += 1;
                }
            }

            const totalFechamento = this.devedoresComResumo.reduce(
                (soma, item) => soma + Number(item.resumo.totalACobrarFechamento || 0),
                0
            );
            const totalGeral = todosDevedores.reduce(
                (soma, c) => soma + Number(c.saldoDevedor || 0),
                0
            );

            const inicioPeriodo = this.dataUltimoFechamento
                ? adicionarDiasYYYYMMDD(this.dataUltimoFechamento, 1)
                : '';

            TelaCobranca.renderizarEstrutura(this.container, {
                totalFechamento,
                totalGeral,
                totalDevedoresFechamento: this.devedoresComResumo.length,
                qtdApenasPosFechamento,
                chavePix: this.chavePix,
                linkCatalogo: this.linkCatalogo,
                inicioPeriodo,
                dataUltimoFechamento: this.dataUltimoFechamento,
                dataFechamentoAtual: this.dataFechamentoAtual,
                filtros: this.filtros
            });

            this.vincularEventosGerais();
            this.vincularEventosFiltros();
            this.aplicarFiltrosNaLista();
        } catch (erro) {
            this.container.innerHTML = `<p style="color: var(--cor-perigo); text-align: center;">Erro: ${erro.message}</p>`;
        }
    }

    aplicarFiltrosNaLista() {
        const termoBusca = normalizar(this.filtros.termo);

        const filtrados = this.devedoresComResumo.filter(({ cliente: cli }) => {
            if (termoBusca) {
                const bateuNome = normalizar(cli.nome).includes(termoBusca);
                const bateuContato = normalizar(cli.contato).includes(termoBusca);
                if (!bateuNome && !bateuContato) return false;
            }

            if (this.filtros.canal !== 'TODOS' && cli.canalPreferencial !== this.filtros.canal) {
                return false;
            }

            return true;
        });

        if (this.filtros.ordem === 'MAIOR_VALOR') {
            filtrados.sort((a, b) => Number(b.resumo.totalACobrarFechamento) - Number(a.resumo.totalACobrarFechamento));
        } else if (this.filtros.ordem === 'MENOR_VALOR') {
            filtrados.sort((a, b) => Number(a.resumo.totalACobrarFechamento) - Number(b.resumo.totalACobrarFechamento));
        } else if (this.filtros.ordem === 'NOME') {
            filtrados.sort((a, b) => a.cliente.nome.localeCompare(b.cliente.nome));
        }

        TelaCobranca.atualizarLista(filtrados);
        this.vincularAcoesFaturas(filtrados);
    }

    vincularEventosFiltros() {
        const inputBusca = document.getElementById('filtro-busca-cobranca');
        const btnLimpar = document.getElementById('btn-limpar-busca-cobranca');
        const selectCanal = document.getElementById('filtro-canal-cobranca');
        const selectOrdem = document.getElementById('filtro-ordem-cobranca');

        inputBusca?.addEventListener('input', (e) => {
            this.filtros.termo = e.target.value;
            if (btnLimpar) btnLimpar.style.display = this.filtros.termo ? 'block' : 'none';
            this.aplicarFiltrosNaLista();
        });

        btnLimpar?.addEventListener('click', () => {
            this.filtros.termo = '';
            if (inputBusca) inputBusca.value = '';
            btnLimpar.style.display = 'none';
            this.aplicarFiltrosNaLista();
            inputBusca?.focus();
        });

        selectCanal?.addEventListener('change', (e) => {
            this.filtros.canal = e.target.value;
            this.aplicarFiltrosNaLista();
        });

        selectOrdem?.addEventListener('change', (e) => {
            this.filtros.ordem = e.target.value;
            this.aplicarFiltrosNaLista();
        });
    }

    async prepararPayloadCobranca(cliente) {
        const resultado = await this.casoDeUsoGerarCobranca.executar({
            cliente: cliente,
            chavePix: this.chavePix,
            linkCatalogo: this.linkCatalogo,
            dataUltimoFechamento: this.dataUltimoFechamento,
            dataFechamentoAtual: this.dataFechamentoAtual,
            vendasPreCarregadas: this.vendas
        });

        const qrCodeDataUrl = resultado.payloadPix
            ? await GeradorPixClipboard.gerarQrCodeDataUrl(resultado.payloadPix)
            : '';

        const textoHtml = `
            <div style="font-family: Arial, sans-serif; font-size: 14px; color: #222; line-height: 1.5;">
                <p>Olá, <strong>${resultado.primeiroNome}</strong>! Tudo bem? 😊🍫</p>
                <p>${resultado.textoCabecalhoPeriodo}</p>
                ${resultado.linhasExtratoHtml}
                ${resultado.resumoHtml}
                <p style="font-size: 16px;"><strong>Total a pagar: R$ ${resultado.valorPendente.toFixed(2)}</strong></p>
                ${resultado.infoPixImediatoHtml}
                <p>💳 <strong>Chave Pix:</strong> ${this.chavePix}</p>
                ${qrCodeDataUrl ? `
                    <p style="margin: 10px 0;">
                        <img src="${qrCodeDataUrl}" alt="QR Code Pix" width="220" height="220" style="display: block; border-radius: 8px; border: 1px solid #ddd;" />
                    </p>
                ` : ''}
                ${resultado.payloadPix ? `
                    <p>📱 <strong>Pix Copia e Cola:</strong><br><code style="background: #f4f4f4; padding: 4px 6px; border-radius: 4px; font-size: 12px; word-break: break-all;">${resultado.payloadPix}</code></p>
                ` : ''}
                ${this.linkCatalogo ? `<p>📖 <strong>Catálogo Digital:</strong> <a href="${this.linkCatalogo}">${this.linkCatalogo}</a></p>` : ''}
                <p>Qualquer dúvida, estou à disposição. Obrigado! 🙌</p>
            </div>
        `;

        return { resultado, qrCodeDataUrl, textoHtml };
    }

    vincularAcoesFaturas(itensFiltrados) {
        document.querySelectorAll('.btn-gerar-cobranca').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!this.chavePix) {
                    return alert("Por favor, preencha sua Chave Pix no topo da página antes de cobrar!");
                }

                const clienteId = btn.getAttribute('data-cliente-id');
                const entry = itensFiltrados.find(x => x.cliente.id === clienteId);
                if (!entry) return;
                const cliente = entry.cliente;

                const textoOriginal = btn.innerText;
                btn.disabled = true;
                btn.innerText = "Preparando...";

                try {
                    const { resultado, textoHtml } = await this.prepararPayloadCobranca(cliente);

                    await GeradorPixClipboard.copiarMensagemComQrCode({
                        textoPlano: resultado.mensagemTexto,
                        textoHtml: textoHtml
                    });
                    await logSistema.info(CATEGORIAS_LOG.COBRANCA, 'GERAR_COBRANCA', `Cobrança gerada para ${cliente.nome}`, {
                        clienteId,
                        valorPendente: resultado.valorPendente,
                        canal: resultado.canal
                    });

                    btn.innerText = "✅ Copiado!";
                    setTimeout(() => {
                        btn.innerText = textoOriginal;
                        btn.disabled = false;
                    }, 2500);

                    if (resultado.canal === 'WHATSAPP') {
                        window.open(resultado.linkWhatsApp, '_blank');
                    } else {
                        const abrir = confirm(
                            `🎉 TUDO PRONTO!\n\n` +
                            `A mensagem com o extrato de ${resultado.primeiroNome} E a imagem do QR Code já estão na Área de Transferência.\n\n` +
                            `Basta ir ao chat do Teams e pressionar Ctrl + V para colar a mensagem com o QR Code pronto!\n\n` +
                            `Deseja abrir o chat de "${resultado.primeiroNome}" no Teams agora?`
                        );
                        if (abrir) {
                            window.open(`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(cliente.contato)}`, '_blank');
                        }
                    }
                } catch (erro) {
                    await logSistema.erro(CATEGORIAS_LOG.COBRANCA, 'GERAR_COBRANCA', erro, { clienteId });
                    alert(`Erro ao preparar cobrança: ${erro.message}`);
                    btn.innerText = textoOriginal;
                    btn.disabled = false;
                }
            });
        });

        document.querySelectorAll('.btn-preview-cobranca').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!this.chavePix) {
                    return alert("Por favor, preencha sua Chave Pix no topo da página antes de visualizar o QR Code!");
                }

                const clienteId = btn.getAttribute('data-cliente-id');
                const entry = itensFiltrados.find(x => x.cliente.id === clienteId);
                if (!entry) return;

                try {
                    const { resultado, qrCodeDataUrl, textoHtml } = await this.prepararPayloadCobranca(entry.cliente);
                    this.previewAtual = { resultado, qrCodeDataUrl, textoHtml };

                    document.getElementById('titulo-modal-preview-cobranca').innerText = `Cobrança: ${entry.cliente.nome}`;
                    const imgEl = document.getElementById('preview-cobranca-qr-img');
                    if (imgEl) {
                        imgEl.src = qrCodeDataUrl;
                        imgEl.style.display = qrCodeDataUrl ? 'block' : 'none';
                    }
                    const msgEl = document.getElementById('preview-cobranca-mensagem');
                    if (msgEl) msgEl.innerText = resultado.mensagemTexto;

                    document.getElementById('modal-preview-cobranca')?.classList.add('aberto');
                } catch (erro) {
                    alert(`Erro ao gerar prévia: ${erro.message}`);
                }
            });
        });

        document.querySelectorAll('.btn-quitar-debito').forEach(btn => {
            btn.addEventListener('click', () => {
                const clienteId = btn.getAttribute('data-cliente-id');
                const clienteNome = btn.getAttribute('data-cliente-nome');
                const saldo = btn.getAttribute('data-saldo');

                document.getElementById('pagamento-cliente-id').value = clienteId;
                document.getElementById('titulo-modal-pagamento').innerText = `Baixar Pagamento: ${clienteNome}`;
                document.getElementById('pagamento-valor').value = Number(saldo).toFixed(2);
                document.getElementById('modal-pagamento-cobranca').classList.add('aberto');
            });
        });
    }

    vincularEventosGerais() {
        const inputPix = document.getElementById('campo-chave-pix');
        const inputCatalogo = document.getElementById('campo-link-catalogo');
        const inputDataFechamento = document.getElementById('campo-data-fechamento');
        const btnEncerrar = document.getElementById('btn-encerrar-fechamento');

        inputPix?.addEventListener('change', async () => {
            this.chavePix = inputPix.value.trim();
            localStorage.setItem('cacau_chave_pix', this.chavePix);
            await this.repositorioConfiguracoes?.salvarConfiguracoes({ chavePix: this.chavePix });
        });

        inputCatalogo?.addEventListener('change', async () => {
            this.linkCatalogo = inputCatalogo.value.trim();
            localStorage.setItem('cacau_link_catalogo', this.linkCatalogo);
            await this.repositorioConfiguracoes?.salvarConfiguracoes({ linkCatalogo: this.linkCatalogo });
        });

        inputDataFechamento?.addEventListener('change', async () => {
            const novaData = inputDataFechamento.value.trim();
            if (!novaData) return;
            if (this.dataUltimoFechamento && novaData <= this.dataUltimoFechamento) {
                alert(`A Data de Fechamento precisa ser posterior ao último fechamento (${formatarDataBR(this.dataUltimoFechamento)}).`);
                inputDataFechamento.value = this.dataFechamentoAtual;
                return;
            }
            this.dataFechamentoAtual = novaData;
            await this.repositorioConfiguracoes?.salvarConfiguracoes({ dataFechamentoAtual: novaData });
            await this.atualizarTela();
        });

        btnEncerrar?.addEventListener('click', async () => {
            if (!this.dataFechamentoAtual) {
                return alert("Selecione a Data de Fechamento antes de encerrar o mês.");
            }
            const proximo = sugerirProximoFechamento(this.dataFechamentoAtual);
            const diaSeguinte = adicionarDiasYYYYMMDD(this.dataFechamentoAtual, 1);

            const ok = confirm(
                `Deseja encerrar o fechamento em ${formatarDataBR(this.dataFechamentoAtual)}?\n\n` +
                `• O próximo ciclo começará automaticamente em ${formatarDataBR(diaSeguinte)}.\n` +
                `• A nova data de fechamento sugerida será ${formatarDataBR(proximo)}.\n` +
                `• Nenhuma venda ou dívida em aberto é apagada.`
            );
            if (!ok) return;

            this.dataUltimoFechamento = this.dataFechamentoAtual;
            this.dataFechamentoAtual = proximo;

            await this.repositorioConfiguracoes?.salvarConfiguracoes({
                dataUltimoFechamento: this.dataUltimoFechamento,
                dataFechamentoAtual: this.dataFechamentoAtual
            });
            await logSistema.info(CATEGORIAS_LOG.COBRANCA, 'ENCERRAR_FECHAMENTO', 'Fechamento mensal encerrado', {
                dataUltimoFechamento: this.dataUltimoFechamento,
                dataFechamentoAtual: this.dataFechamentoAtual
            });

            alert(`🔒 Ciclo encerrado até ${formatarDataBR(this.dataUltimoFechamento)}! Próximo período inicia em ${formatarDataBR(diaSeguinte)}.`);
            await this.atualizarTela();
        });

        document.querySelectorAll('.botao-fechar-modal').forEach(btn => {
            btn.addEventListener('click', () => {
                const alvo = btn.getAttribute('data-fechar');
                if (alvo) {
                    document.getElementById(alvo)?.classList.remove('aberto');
                }
            });
        });

        document.getElementById('btn-copiar-so-qr-preview')?.addEventListener('click', async () => {
            if (!this.previewAtual?.qrCodeDataUrl) return;
            try {
                await GeradorPixClipboard.copiarImagemQrCode(this.previewAtual.qrCodeDataUrl);
                alert("🖼️ Imagem do QR Code copiada! Agora basta colar (Ctrl+V) no chat.");
            } catch (erro) {
                alert(`Não foi possível copiar a imagem: ${erro.message}`);
            }
        });

        document.getElementById('btn-copiar-tudo-preview')?.addEventListener('click', async () => {
            if (!this.previewAtual) return;
            try {
                await GeradorPixClipboard.copiarMensagemComQrCode({
                    textoPlano: this.previewAtual.resultado.mensagemTexto,
                    textoHtml: this.previewAtual.textoHtml
                });
                alert("📋 Mensagem + QR Code copiados!");
            } catch (erro) {
                alert(`Erro ao copiar: ${erro.message}`);
            }
        });

        const formPagamento = document.getElementById('form-pagamento-cobranca');
        formPagamento?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btnConfirmar = document.getElementById('btn-confirmar-baixa-pix');
            if (btnConfirmar) {
                btnConfirmar.disabled = true;
                btnConfirmar.innerText = "Registrando baixa na nuvem...";
            }

            const clienteId = document.getElementById('pagamento-cliente-id').value;
            const valor = document.getElementById('pagamento-valor').value;
            const metodo = document.getElementById('pagamento-metodo').value;

            try {
                const res = await this.casoDeUsoRegistrarPagamento.executar({
                    clienteId: clienteId,
                    valor: valor,
                    metodo: metodo,
                    observacao: "Acerto pelo painel de cobrança"
                });

                await logSistema.info(CATEGORIAS_LOG.PAGAMENTO, 'REGISTRAR_PAGAMENTO', res.mensagem, {
                    clienteId,
                    valorPago: res.valorPago,
                    metodo,
                    saldoRestante: res.saldoRestante
                });
                document.getElementById('modal-pagamento-cobranca').classList.remove('aberto');
                alert(res.mensagem);
                await this.atualizarTela();
                if (this.aoAtualizarDados) await this.aoAtualizarDados();
            } catch (erro) {
                await logSistema.erro(CATEGORIAS_LOG.PAGAMENTO, 'REGISTRAR_PAGAMENTO', erro, { clienteId, valor, metodo });
                alert(`Erro: ${erro.message}`);
            } finally {
                if (btnConfirmar) {
                    btnConfirmar.disabled = false;
                    btnConfirmar.innerText = "Confirmar Baixa do Pagamento";
                }
            }
        });
    }
}
