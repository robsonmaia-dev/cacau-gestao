#!/usr/bin/env python3
"""
Script cirúrgico para implementar:
1. Data de fechamento salva no banco (data_ultimo_fechamento / data_fechamento_atual)
2. Extrato mensal detalhado apenas do período, com saldo anterior FIFO e linha informativa de Pix na hora (Opção 2)
3. Valor da cobrança, QR Code e Baixa limitados até a data de fechamento
4. Prévia visual com cópia direta da imagem PNG do QR Code na Cobrança
5. Suíte de testes unitários para os cálculos financeiros (testes/CalculadoraCobranca.test.mjs)
"""

import json
from pathlib import Path
import re

RAIZ = Path(__file__).resolve().parent


def ler_arquivo(caminho_rel: str) -> str:
    caminho = RAIZ / caminho_rel
    if not caminho.exists():
        raise FileNotFoundError(f"Arquivo não encontrado: {caminho}")
    return caminho.read_text(encoding="utf-8")


def escrever_arquivo(caminho_rel: str, conteudo: str) -> None:
    caminho = RAIZ / caminho_rel
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(conteudo, encoding="utf-8")
    print(f"[OK] Atualizado/Criado: {caminho_rel}")


def substituir_exato(texto: str, antigo: str, novo: str, nome_arquivo: str) -> str:
    if antigo not in texto:
        raise RuntimeError(f"Trecho esperado não encontrado em {nome_arquivo}:\n{antigo[:120]}...")
    return texto.replace(antigo, novo, 1)


def atualizar_gerador_pix_clipboard():
    arq = "codigo/utilitarios/GeradorPixClipboard.js"
    conteudo = ler_arquivo(arq)

    if "copiarImagemQrCode" in conteudo:
        print(f"[SKIP] {arq} já possui copiarImagemQrCode.")
        return

    antigo = r"""        await navigator.clipboard.write([
            new ClipboardItem({
                'text/plain': blobTexto,
                'text/html': blobHtml
            })
        ]);
    }
}"""

    novo = r"""        await navigator.clipboard.write([
            new ClipboardItem({
                'text/plain': blobTexto,
                'text/html': blobHtml
            })
        ]);
    }

    static async copiarImagemQrCode(dataUrl) {
        if (!navigator.clipboard || !window.ClipboardItem) {
            throw new Error("Seu navegador não suporta copiar imagens diretamente.");
        }
        const resposta = await fetch(dataUrl);
        const blob = await resposta.blob();
        await navigator.clipboard.write([
            new ClipboardItem({
                [blob.type || 'image/png']: blob
            })
        ]);
    }
}"""

    conteudo = substituir_exato(conteudo, antigo, novo, arq)
    escrever_arquivo(arq, conteudo)


def atualizar_repositorio_configuracoes():
    arq = "codigo/repositorios/RepositorioConfiguracoes.js"
    novo_conteudo = r"""import { RepositorioBase } from './RepositorioBase.js';

export class RepositorioConfiguracoes extends RepositorioBase {
    constructor() {
        super('configuracoes');
        this.idPadrao = 'principal';
    }

    async obter() {
        const cachePix = localStorage.getItem('cacau_chave_pix') || '';
        const cacheCatalogo = localStorage.getItem('cacau_link_catalogo') || '';
        const cacheFonte = localStorage.getItem('cacau_url_fonte_catalogo') || '';
        const cacheUltimoFechamento = localStorage.getItem('cacau_data_ultimo_fechamento') || '';
        const cacheFechamentoAtual = localStorage.getItem('cacau_data_fechamento_atual') || '';

        try {
            const { data, error } = await this.cliente
                .from(this.nomeTabela)
                .select('*')
                .eq('id', this.idPadrao)
                .maybeSingle();

            if (!error && data) {
                const chavePix = data.chave_pix ?? cachePix;
                const linkCatalogo = data.link_catalogo ?? cacheCatalogo;
                const urlFonteCatalogo = data.url_fonte_catalogo ?? cacheFonte;
                const dataUltimoFechamento = data.data_ultimo_fechamento ?? cacheUltimoFechamento;
                const dataFechamentoAtual = data.data_fechamento_atual ?? cacheFechamentoAtual;

                if (chavePix) localStorage.setItem('cacau_chave_pix', chavePix);
                if (linkCatalogo) localStorage.setItem('cacau_link_catalogo', linkCatalogo);
                if (urlFonteCatalogo) localStorage.setItem('cacau_url_fonte_catalogo', urlFonteCatalogo);
                if (dataUltimoFechamento) localStorage.setItem('cacau_data_ultimo_fechamento', dataUltimoFechamento);
                if (dataFechamentoAtual) localStorage.setItem('cacau_data_fechamento_atual', dataFechamentoAtual);

                return {
                    chavePix,
                    linkCatalogo,
                    urlFonteCatalogo,
                    dataUltimoFechamento,
                    dataFechamentoAtual
                };
            }
        } catch (erro) {
            console.warn("Aviso ao buscar configurações na nuvem (usando cache local):", erro);
        }

        return {
            chavePix: cachePix,
            linkCatalogo: cacheCatalogo,
            urlFonteCatalogo: cacheFonte,
            dataUltimoFechamento: cacheUltimoFechamento,
            dataFechamentoAtual: cacheFechamentoAtual
        };
    }

    async salvarConfiguracoes({
        chavePix,
        linkCatalogo,
        urlFonteCatalogo,
        dataUltimoFechamento,
        dataFechamentoAtual
    }) {
        const dadosAtuais = await this.obter().catch(() => ({
            chavePix: localStorage.getItem('cacau_chave_pix') || '',
            linkCatalogo: localStorage.getItem('cacau_link_catalogo') || '',
            urlFonteCatalogo: localStorage.getItem('cacau_url_fonte_catalogo') || '',
            dataUltimoFechamento: localStorage.getItem('cacau_data_ultimo_fechamento') || '',
            dataFechamentoAtual: localStorage.getItem('cacau_data_fechamento_atual') || ''
        }));

        const pixFinal = chavePix !== undefined ? String(chavePix).trim() : dadosAtuais.chavePix;
        const catalogoFinal = linkCatalogo !== undefined ? String(linkCatalogo).trim() : dadosAtuais.linkCatalogo;
        const fonteFinal = urlFonteCatalogo !== undefined ? String(urlFonteCatalogo).trim() : dadosAtuais.urlFonteCatalogo;
        const ultimoFechamentoFinal = dataUltimoFechamento !== undefined
            ? String(dataUltimoFechamento || '').trim()
            : dadosAtuais.dataUltimoFechamento;
        const fechamentoAtualFinal = dataFechamentoAtual !== undefined
            ? String(dataFechamentoAtual || '').trim()
            : dadosAtuais.dataFechamentoAtual;

        localStorage.setItem('cacau_chave_pix', pixFinal);
        localStorage.setItem('cacau_link_catalogo', catalogoFinal);
        localStorage.setItem('cacau_url_fonte_catalogo', fonteFinal);
        localStorage.setItem('cacau_data_ultimo_fechamento', ultimoFechamentoFinal);
        localStorage.setItem('cacau_data_fechamento_atual', fechamentoAtualFinal);

        try {
            const payload = {
                id: this.idPadrao,
                chave_pix: pixFinal,
                link_catalogo: catalogoFinal,
                url_fonte_catalogo: fonteFinal,
                data_ultimo_fechamento: ultimoFechamentoFinal || null,
                data_fechamento_atual: fechamentoAtualFinal || null,
                atualizado_em: new Date().toISOString()
            };

            const { error } = await this.cliente.from(this.nomeTabela).upsert(payload);

            if (error) {
                const msg = String(error.message || '');
                if (
                    msg.includes('url_fonte_catalogo') ||
                    msg.includes('data_ultimo_fechamento') ||
                    msg.includes('data_fechamento_atual')
                ) {
                    await this.cliente.from(this.nomeTabela).upsert({
                        id: this.idPadrao,
                        chave_pix: pixFinal,
                        link_catalogo: catalogoFinal,
                        atualizado_em: new Date().toISOString()
                    });
                } else {
                    console.warn("Aviso ao salvar configurações no Supabase:", msg);
                }
            }
        } catch (erro) {
            console.warn("Falha ao sincronizar configurações com o Supabase:", erro);
        }

        return {
            chavePix: pixFinal,
            linkCatalogo: catalogoFinal,
            urlFonteCatalogo: fonteFinal,
            dataUltimoFechamento: ultimoFechamentoFinal,
            dataFechamentoAtual: fechamentoAtualFinal
        };
    }
}
"""
    escrever_arquivo(arq, novo_conteudo)


def criar_calculadora_cobranca():
    arq = "codigo/casos-de-uso/CalculadoraCobranca.js"
    conteudo = r"""export function arredondarMoeda(valor) {
    return Number((Math.round((Number(valor || 0) + Number.EPSILON) * 100) / 100).toFixed(2));
}

export function obterDataLocalYYYYMMDD(dataHora, fusoHorario = 'America/Sao_Paulo') {
    if (!dataHora) return '';
    if (typeof dataHora === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dataHora.trim())) {
        return dataHora.trim();
    }

    const d = dataHora instanceof Date ? dataHora : new Date(dataHora);
    if (isNaN(d.getTime())) return '';

    try {
        const partes = new Intl.DateTimeFormat('en-US', {
            timeZone: fusoHorario,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(d);
        const mapa = {};
        for (const p of partes) {
            mapa[p.type] = p.value;
        }
        if (mapa.year && mapa.month && mapa.day) {
            return `${mapa.year}-${mapa.month}-${mapa.day}`;
        }
    } catch (_) {
        // Fallback para fuso local do navegador
    }

    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
}

export function adicionarDiasYYYYMMDD(dataStr, dias) {
    if (!dataStr || !/^\d{4}-\d{2}-\d{2}$/.test(dataStr)) return '';
    const [ano, mes, dia] = dataStr.split('-').map(Number);
    const d = new Date(Date.UTC(ano, mes - 1, dia + Number(dias || 0)));
    const a = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${a}-${m}-${dd}`;
}

export function formatarDataBR(dataStr) {
    if (!dataStr || !/^\d{4}-\d{2}-\d{2}$/.test(dataStr)) return '';
    const [ano, mes, dia] = dataStr.split('-');
    return `${dia}/${mes}/${ano}`;
}

export function sugerirDatasFechamento(referenciaDate = new Date()) {
    const baseStr = obterDataLocalYYYYMMDD(referenciaDate);
    const [ano, mes] = baseStr.split('-').map(Number);

    const ultimoDoisMesesAtras = new Date(Date.UTC(ano, mes - 2, 0));
    const ultimoMesAnterior = new Date(Date.UTC(ano, mes - 1, 0));

    const fmt = (d) => {
        const a = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        return `${a}-${m}-${dd}`;
    };

    return {
        dataUltimoFechamento: fmt(ultimoDoisMesesAtras),
        dataFechamentoAtual: fmt(ultimoMesAnterior)
    };
}

export function sugerirProximoFechamento(dataFechamentoEncerrada) {
    if (!dataFechamentoEncerrada || !/^\d{4}-\d{2}-\d{2}$/.test(dataFechamentoEncerrada)) {
        return sugerirDatasFechamento().dataFechamentoAtual;
    }
    const [ano, mes] = dataFechamentoEncerrada.split('-').map(Number);
    const fimProximoMes = new Date(Date.UTC(ano, mes + 1, 0));
    const a = fimProximoMes.getUTCFullYear();
    const m = String(fimProximoMes.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(fimProximoMes.getUTCDate()).padStart(2, '0');
    return `${a}-${m}-${dd}`;
}

export class CalculadoraCobranca {
    static calcularResumoCobrancaCliente({
        cliente,
        vendas = [],
        dataUltimoFechamento = '',
        dataFechamentoAtual = '',
        fusoHorario = 'America/Sao_Paulo'
    }) {
        if (!cliente) {
            throw new Error("Cliente não informado para cálculo de cobrança.");
        }

        const inicioPeriodo = dataUltimoFechamento
            ? adicionarDiasYYYYMMDD(dataUltimoFechamento, 1)
            : '';

        const vendasCliente = (vendas || []).filter(v => v.clienteId === cliente.id);
        const pagamentosCliente = cliente.historicoPagamentos || [];

        const classificarData = (dataHora) => {
            const dataStr = obterDataLocalYYYYMMDD(dataHora, fusoHorario);
            if (!dataStr) return 'PERIODO';
            if (dataUltimoFechamento && dataStr <= dataUltimoFechamento) return 'ANTERIOR';
            if (dataFechamentoAtual && dataStr > dataFechamentoAtual) return 'POS_FECHAMENTO';
            return 'PERIODO';
        };

        const eventos = [];

        const mapaItensPeriodo = new Map();
        let subtotalBrutoPeriodo = 0;
        let totalDescontosPeriodo = 0;
        let totalPixImediatoPeriodo = 0;
        let qtdVendasPixPeriodo = 0;

        for (const venda of vendasCliente) {
            const bucket = classificarData(venda.dataHora);
            const ehFiado = typeof venda.ehFiado === 'function'
                ? venda.ehFiado()
                : String(venda.tipoPagamento || '').toUpperCase() === 'A_PRAZO';

            if (ehFiado) {
                eventos.push({
                    tipo: 'VENDA',
                    bucket,
                    timestamp: new Date(venda.dataHora).getTime() || 0,
                    valor: Number(venda.valorTotal || 0)
                });

                if (bucket === 'PERIODO') {
                    totalDescontosPeriodo = arredondarMoeda(totalDescontosPeriodo + Number(venda.desconto || 0));
                    for (const item of (venda.itens || [])) {
                        const atual = mapaItensPeriodo.get(item.nomeProduto) || { quantidade: 0, total: 0 };
                        const valorItem = arredondarMoeda(Number(item.quantidade || 0) * Number(item.precoVendaUnitario || 0));
                        subtotalBrutoPeriodo = arredondarMoeda(subtotalBrutoPeriodo + valorItem);
                        mapaItensPeriodo.set(item.nomeProduto, {
                            quantidade: atual.quantidade + Number(item.quantidade || 0),
                            total: arredondarMoeda(atual.total + valorItem)
                        });
                    }
                }
            } else if (bucket === 'PERIODO') {
                totalPixImediatoPeriodo = arredondarMoeda(totalPixImediatoPeriodo + Number(venda.valorTotal || 0));
                qtdVendasPixPeriodo += 1;
            }
        }

        for (const pag of pagamentosCliente) {
            eventos.push({
                tipo: 'PAGAMENTO',
                bucket: classificarData(pag.dataHora),
                timestamp: new Date(pag.dataHora).getTime() || 0,
                valor: Number(pag.valor || 0)
            });
        }

        eventos.sort((a, b) => {
            if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
            if (a.tipo === b.tipo) return 0;
            return a.tipo === 'VENDA' ? -1 : 1;
        });

        let dividaAnterior = 0;
        let dividaPeriodo = 0;
        let dividaPosFechamento = 0;
        let pagamentosAplicadosAnterior = 0;
        let pagamentosAplicadosPeriodo = 0;
        let pagamentosAplicadosPos = 0;

        for (const ev of eventos) {
            if (ev.tipo === 'VENDA') {
                if (ev.bucket === 'ANTERIOR') {
                    dividaAnterior = arredondarMoeda(dividaAnterior + ev.valor);
                } else if (ev.bucket === 'PERIODO') {
                    dividaPeriodo = arredondarMoeda(dividaPeriodo + ev.valor);
                } else {
                    dividaPosFechamento = arredondarMoeda(dividaPosFechamento + ev.valor);
                }
            } else {
                let restante = arredondarMoeda(ev.valor);

                if (dividaAnterior > 0 && restante > 0) {
                    const abate = Math.min(dividaAnterior, restante);
                    dividaAnterior = arredondarMoeda(dividaAnterior - abate);
                    pagamentosAplicadosAnterior = arredondarMoeda(pagamentosAplicadosAnterior + abate);
                    restante = arredondarMoeda(restante - abate);
                }

                if (dividaPeriodo > 0 && restante > 0) {
                    const abate = Math.min(dividaPeriodo, restante);
                    dividaPeriodo = arredondarMoeda(dividaPeriodo - abate);
                    pagamentosAplicadosPeriodo = arredondarMoeda(pagamentosAplicadosPeriodo + abate);
                    restante = arredondarMoeda(restante - abate);
                }

                if (dividaPosFechamento > 0 && restante > 0) {
                    const abate = Math.min(dividaPosFechamento, restante);
                    dividaPosFechamento = arredondarMoeda(dividaPosFechamento - abate);
                    pagamentosAplicadosPos = arredondarMoeda(pagamentosAplicadosPos + abate);
                    restante = arredondarMoeda(restante - abate);
                }
            }
        }

        const totalSimulado = arredondarMoeda(dividaAnterior + dividaPeriodo + dividaPosFechamento);
        const saldoDevedorBanco = arredondarMoeda(cliente.saldoDevedor || 0);
        if (saldoDevedorBanco > totalSimulado) {
            const diferencaLegado = arredondarMoeda(saldoDevedorBanco - totalSimulado);
            dividaAnterior = arredondarMoeda(dividaAnterior + diferencaLegado);
        }

        const consumoLiquidoPeriodo = arredondarMoeda(Math.max(0, subtotalBrutoPeriodo - totalDescontosPeriodo));
        const saldoAnteriorEmAberto = arredondarMoeda(dividaAnterior);
        const saldoPeriodoEmAberto = arredondarMoeda(dividaPeriodo);
        const totalACobrarFechamento = arredondarMoeda(saldoAnteriorEmAberto + saldoPeriodoEmAberto);
        const saldoPosFechamento = arredondarMoeda(dividaPosFechamento);

        const itensPeriodo = Array.from(mapaItensPeriodo.entries()).map(([nomeProduto, info]) => ({
            nomeProduto,
            quantidade: info.quantidade,
            total: info.total
        }));

        return {
            inicioPeriodo,
            dataUltimoFechamento: dataUltimoFechamento || '',
            dataFechamentoAtual: dataFechamentoAtual || '',
            itensPeriodo,
            subtotalBrutoPeriodo: arredondarMoeda(subtotalBrutoPeriodo),
            totalDescontosPeriodo: arredondarMoeda(totalDescontosPeriodo),
            consumoLiquidoPeriodo,
            saldoAnteriorEmAberto,
            pagamentosAplicadosAnterior,
            pagamentosAplicadosPeriodo,
            pagamentosAplicadosPos,
            saldoPeriodoEmAberto,
            totalACobrarFechamento,
            saldoPosFechamento,
            totalPixImediatoPeriodo,
            qtdVendasPixPeriodo
        };
    }
}
"""
    escrever_arquivo(arq, conteudo)


def atualizar_gerar_cobranca_mensal():
    arq = "codigo/casos-de-uso/GerarCobrancaMensal.js"
    conteudo = r"""import { GeradorPixClipboard } from '../utilitarios/GeradorPixClipboard.js';
import { CalculadoraCobranca, formatarDataBR } from './CalculadoraCobranca.js';

function obterTelefoneWhatsAppSeguro(cliente) {
    if (typeof cliente.obterTelefoneLimpoWhatsApp === 'function') {
        return cliente.obterTelefoneLimpoWhatsApp();
    }
    const numeros = String(cliente.contato || '').replace(/\D/g, '');
    if (!numeros) return '';
    return numeros.startsWith('55') ? numeros : `55${numeros}`;
}

export class GerarCobrancaMensal {
    constructor(repositorioVendas) {
        this.repositorioVendas = repositorioVendas;
    }

    async executar({
        cliente,
        chavePix,
        linkCatalogo = '',
        dataUltimoFechamento = '',
        dataFechamentoAtual = '',
        vendasPreCarregadas = null
    }) {
        if (!cliente) throw new Error("Cliente não informado para cobrança.");
        if (!chavePix) throw new Error("Chave Pix não configurada.");

        const todasVendas = Array.isArray(vendasPreCarregadas)
            ? vendasPreCarregadas
            : await this.repositorioVendas.obterTodas();

        const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
            cliente,
            vendas: todasVendas,
            dataUltimoFechamento,
            dataFechamentoAtual
        });

        let linhasExtrato = "";
        let linhasExtratoHtml = "";

        if (resumo.itensPeriodo.length > 0) {
            resumo.itensPeriodo.forEach(item => {
                linhasExtrato += `• ${item.quantidade}x ${item.nomeProduto} (R$ ${item.total.toFixed(2)})\n`;
                linhasExtratoHtml += `<li><strong>${item.quantidade}x</strong> ${item.nomeProduto} — R$ ${item.total.toFixed(2)}</li>`;
            });
            if (resumo.totalDescontosPeriodo > 0) {
                linhasExtrato += `• Descontos aplicados: - R$ ${resumo.totalDescontosPeriodo.toFixed(2)}\n`;
                linhasExtratoHtml += `<li style="color: #2E7D32;"><strong>Descontos aplicados:</strong> - R$ ${resumo.totalDescontosPeriodo.toFixed(2)}</li>`;
            }
            linhasExtratoHtml = `<ul style="margin: 8px 0; padding-left: 20px;">${linhasExtratoHtml}</ul>`;
        } else if (resumo.saldoAnteriorEmAberto > 0) {
            linhasExtrato = `• Saldo anterior em aberto (sem novos lançamentos no período)\n`;
            linhasExtratoHtml = `<p style="margin: 6px 0;">• Saldo anterior em aberto (sem novos lançamentos no período)</p>`;
        } else {
            linhasExtrato = `• Sem lançamentos em aberto até a data de fechamento\n`;
            linhasExtratoHtml = `<p style="margin: 6px 0;">• Sem lançamentos em aberto até a data de fechamento</p>`;
        }

        const valorPendente = resumo.totalACobrarFechamento;
        const saldoFormatado = valorPendente.toFixed(2);
        const primeiroNome = (cliente.nome || '').trim().split(/\s+/)[0] || 'Colega';

        const payloadPix = valorPendente > 0
            ? GeradorPixClipboard.gerarPayloadPix({
                chavePix: chavePix,
                valor: valorPendente
            })
            : '';

        let textoCabecalhoPeriodo = "Segue o fechamento dos seus chocolates deste mês:";
        if (resumo.inicioPeriodo && resumo.dataFechamentoAtual) {
            textoCabecalhoPeriodo = `Segue o fechamento dos seus chocolates (${formatarDataBR(resumo.inicioPeriodo)} a ${formatarDataBR(resumo.dataFechamentoAtual)}):`;
        } else if (resumo.dataFechamentoAtual) {
            textoCabecalhoPeriodo = `Segue o fechamento dos seus chocolates (até ${formatarDataBR(resumo.dataFechamentoAtual)}):`;
        }

        let linhasResumoTexto = "";
        let linhasResumoHtml = "";

        if (resumo.itensPeriodo.length > 0 && resumo.saldoAnteriorEmAberto > 0) {
            linhasResumoTexto += `Consumo do período: R$ ${resumo.consumoLiquidoPeriodo.toFixed(2)}\n`;
            linhasResumoTexto += `(+) Saldos anteriores em aberto: R$ ${resumo.saldoAnteriorEmAberto.toFixed(2)}\n`;
            linhasResumoHtml += `Consumo do período: R$ ${resumo.consumoLiquidoPeriodo.toFixed(2)}<br>`;
            linhasResumoHtml += `(+) Saldos anteriores em aberto: <strong>R$ ${resumo.saldoAnteriorEmAberto.toFixed(2)}</strong><br>`;
        } else if (resumo.itensPeriodo.length === 0 && resumo.saldoAnteriorEmAberto > 0) {
            linhasResumoTexto += `Saldos anteriores em aberto: R$ ${resumo.saldoAnteriorEmAberto.toFixed(2)}\n`;
            linhasResumoHtml += `Saldos anteriores em aberto: <strong>R$ ${resumo.saldoAnteriorEmAberto.toFixed(2)}</strong><br>`;
        } else if (resumo.pagamentosAplicadosPeriodo > 0 && resumo.itensPeriodo.length > 0) {
            linhasResumoTexto += `Subtotal do período: R$ ${resumo.consumoLiquidoPeriodo.toFixed(2)}\n`;
            linhasResumoHtml += `Subtotal do período: R$ ${resumo.consumoLiquidoPeriodo.toFixed(2)}<br>`;
        }

        if (resumo.pagamentosAplicadosPeriodo > 0) {
            linhasResumoTexto += `(-) Pagamentos já realizados no período: R$ ${resumo.pagamentosAplicadosPeriodo.toFixed(2)}\n`;
            linhasResumoHtml += `(-) Pagamentos já realizados no período: R$ ${resumo.pagamentosAplicadosPeriodo.toFixed(2)}<br>`;
        }

        const resumoHtml = linhasResumoHtml ? `<p style="margin: 6px 0;">${linhasResumoHtml}</p>` : '';

        const infoPixImediatoTexto = resumo.totalPixImediatoPeriodo > 0
            ? `\nℹ️ No período você também pagou R$ ${resumo.totalPixImediatoPeriodo.toFixed(2)} na hora via Pix (já quitado).\n`
            : '';

        const infoPixImediatoHtml = resumo.totalPixImediatoPeriodo > 0
            ? `<p style="font-size: 13px; color: #555; margin: 8px 0;">ℹ️ <em>No período você também pagou R$ ${resumo.totalPixImediatoPeriodo.toFixed(2)} na hora via Pix (já quitado).</em></p>`
            : '';

        let mensagemTexto = `Olá, ${primeiroNome}! Tudo bem? 😊🍫\n\n`;
        mensagemTexto += `${textoCabecalhoPeriodo}\n\n`;
        mensagemTexto += `${linhasExtrato}\n`;
        if (linhasResumoTexto) {
            mensagemTexto += `${linhasResumoTexto}`;
        }
        mensagemTexto += `*Total a pagar: R$ ${saldoFormatado}*\n`;
        if (infoPixImediatoTexto) {
            mensagemTexto += infoPixImediatoTexto;
        }
        mensagemTexto += `\n💳 *Chave Pix:* ${chavePix}\n\n`;
        if (payloadPix) {
            mensagemTexto += `📱 *Pix Copia e Cola:*\n${payloadPix}\n`;
        }

        if (linkCatalogo && linkCatalogo.trim() !== '') {
            mensagemTexto += `\n📖 Já estou montando os próximos pedidos da Cacau Show! Catálogo novo no link:\n${linkCatalogo.trim()}\n`;
        }

        mensagemTexto += `\nQualquer dúvida, estou à disposição. Obrigado! 🙌`;

        return {
            sucesso: true,
            cliente: cliente,
            primeiroNome: primeiroNome,
            valorPendente: valorPendente,
            payloadPix: payloadPix,
            textoCabecalhoPeriodo: textoCabecalhoPeriodo,
            linhasExtratoHtml: linhasExtratoHtml,
            resumoHtml: resumoHtml,
            infoPixImediatoHtml: infoPixImediatoHtml,
            subtotalConsumido: resumo.consumoLiquidoPeriodo,
            saldoAnteriorEmAberto: resumo.saldoAnteriorEmAberto,
            totalPagamentos: resumo.pagamentosAplicadosPeriodo,
            totalPixImediatoPeriodo: resumo.totalPixImediatoPeriodo,
            saldoPosFechamento: resumo.saldoPosFechamento,
            inicioPeriodo: resumo.inicioPeriodo,
            dataFechamentoAtual: resumo.dataFechamentoAtual,
            mensagemTexto: mensagemTexto,
            canal: cliente.canalPreferencial,
            linkWhatsApp: cliente.canalPreferencial === 'WHATSAPP'
                ? `https://wa.me/${obterTelefoneWhatsAppSeguro(cliente)}?text=${encodeURIComponent(mensagemTexto)}`
                : null
        };
    }
}
"""
    escrever_arquivo(arq, conteudo)


def atualizar_tela_cobranca():
    arq = "codigo/apresentacao/telas/TelaCobranca.js"
    conteudo = r"""import { formatarDataBR } from '../../casos-de-uso/CalculadoraCobranca.js';

export class TelaCobranca {
    static formatarMoeda(valor) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);
    }

    static renderizarEstrutura(container, {
        totalFechamento = 0,
        totalGeral = 0,
        totalDevedoresFechamento = 0,
        qtdApenasPosFechamento = 0,
        chavePix = '',
        linkCatalogo = '',
        inicioPeriodo = '',
        dataUltimoFechamento = '',
        dataFechamentoAtual = '',
        filtros = {}
    }) {
        const textoInicio = inicioPeriodo
            ? formatarDataBR(inicioPeriodo)
            : 'Início do histórico';
        const textoFechamento = dataFechamentoAtual
            ? formatarDataBR(dataFechamentoAtual)
            : 'Hoje';

        container.innerHTML = `
            <!-- Card de Configuração do Pix, Catálogo e Fechamento -->
            <div class="cartao" style="background-color: #FAF6F0; padding: 12px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 6px;">
                    <span class="cartao-titulo" style="font-size: 0.9rem;">⚙️ Dados da Cobrança</span>
                </div>

                <!-- Período e Data de Fechamento -->
                <div style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 10px; margin-bottom: 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 0.78rem;">
                        <span style="color: var(--cor-texto-suave);">📅 Período detalhado:</span>
                        <strong style="color: var(--cor-primaria);">${textoInicio} até ${textoFechamento}</strong>
                    </div>

                    <div style="display: flex; gap: 8px; align-items: flex-end;">
                        <div style="flex: 1;">
                            <label class="rotulo-campo" for="campo-data-fechamento" style="font-size: 0.74rem; margin-bottom: 2px;">
                                Data de Fechamento (corte)
                            </label>
                            <input type="date" id="campo-data-fechamento" class="campo-entrada"
                                value="${dataFechamentoAtual || ''}"
                                style="height: 38px; font-size: 0.85rem; background: #FFF;">
                        </div>
                        <button type="button" id="btn-encerrar-fechamento" class="botao botao-primario"
                            style="height: 38px; font-size: 0.78rem; padding: 0 12px;"
                            title="Salva esta data como último fechamento encerrado para o próximo mês não encavalar">
                            🔒 Encerrar Mês
                        </button>
                    </div>
                    <div style="font-size: 0.7rem; color: var(--cor-texto-suave); margin-top: 5px;">
                        ${dataUltimoFechamento
                            ? `Último fechamento encerrado no banco: <strong>${formatarDataBR(dataUltimoFechamento)}</strong>.`
                            : 'Nenhum fechamento anterior encerrado ainda.'}
                    </div>
                </div>

                <div class="grupo-campo" style="margin-bottom: 8px;">
                    <label class="rotulo-campo" style="font-size: 0.75rem; margin-bottom: 2px;">Sua Chave Pix</label>
                    <input type="text" id="campo-chave-pix" class="campo-entrada" value="${chavePix}" placeholder="Ex: seu-pix@email.com" style="height: 38px; font-size: 0.85rem; background: #FFF;">
                </div>
                <div class="grupo-campo" style="margin-bottom: 0;">
                    <label class="rotulo-campo" style="font-size: 0.75rem; margin-bottom: 2px;">Link do Catálogo (Google Drive / Revista)</label>
                    <input type="text" id="campo-link-catalogo" class="campo-entrada" value="${linkCatalogo}" placeholder="Ex: https://..." style="height: 38px; font-size: 0.85rem; background: #FFF;">
                </div>
            </div>

            <!-- Resumo Financeiro a Receber -->
            <div class="card-metrica" style="margin-bottom: 12px; padding: 10px;">
                <div class="metrica-rotulo">Total do Fechamento (até ${textoFechamento})</div>
                <div class="metrica-valor negativo" style="font-size: 1.4rem;">${this.formatarMoeda(totalFechamento)}</div>
                <div style="font-size: 0.75rem; color: var(--cor-texto-suave); margin-top: 2px;">
                    ${totalDevedoresFechamento} cliente(s) com débito até o fechamento
                    ${totalGeral > totalFechamento ? `<br><span style="color: var(--cor-primaria);">Total geral na carteira (com pós-fechamento): <strong>${this.formatarMoeda(totalGeral)}</strong></span>` : ''}
                    ${qtdApenasPosFechamento > 0 ? `<br><span>(${qtdApenasPosFechamento} cliente(s) só possuem compras após ${textoFechamento})</span>` : ''}
                </div>
            </div>

            <!-- PAINEL DE FILTROS DA COBRANÇA -->
            <div class="cartao" style="background: #FAF7F5; padding: 12px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 8px;">
                    <span class="cartao-titulo" style="font-size: 0.95rem;">🔍 Filtros de Cobrança</span>
                    <span id="contador-faturas-cobranca" style="font-size: 0.78rem; font-weight: 700; color: var(--cor-primaria);">
                        ${totalDevedoresFechamento} fatura(s)
                    </span>
                </div>

                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <div style="position: relative;">
                        <input type="text" id="filtro-busca-cobranca" class="campo-entrada"
                            placeholder="Buscar cliente por nome, setor ou contato..."
                            value="${filtros.termo || ''}" style="height: 40px; font-size: 0.88rem; background:#FFF; padding-right: 32px;">
                        <button type="button" id="btn-limpar-busca-cobranca"
                            style="display: ${filtros.termo ? 'block' : 'none'}; position: absolute; right: 8px; top: 9px; background: none; border: none; font-size: 1.1rem; color: #888; cursor: pointer;">✕</button>
                    </div>

                    <div style="display: flex; gap: 8px;">
                        <select id="filtro-canal-cobranca" class="campo-selecao" style="flex: 1; height: 38px; font-size: 0.8rem; background:#FFF;">
                            <option value="TODOS" ${filtros.canal === 'TODOS' ? 'selected' : ''}>Todos os Canais</option>
                            <option value="TEAMS" ${filtros.canal === 'TEAMS' ? 'selected' : ''}>🟣 Teams</option>
                            <option value="WHATSAPP" ${filtros.canal === 'WHATSAPP' ? 'selected' : ''}>🟢 WhatsApp</option>
                        </select>

                        <select id="filtro-ordem-cobranca" class="campo-selecao" style="flex: 1.2; height: 38px; font-size: 0.8rem; background:#FFF;">
                            <option value="MAIOR_VALOR" ${filtros.ordem === 'MAIOR_VALOR' ? 'selected' : ''}>Maior Dívida ⬇</option>
                            <option value="MENOR_VALOR" ${filtros.ordem === 'MENOR_VALOR' ? 'selected' : ''}>Menor Dívida ⬆</option>
                            <option value="NOME" ${filtros.ordem === 'NOME' ? 'selected' : ''}>Nome (A-Z)</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- CONTAINER DINÂMICO PARA AS FATURAS -->
            <div class="cartao">
                <div class="lista-linhas" id="lista-faturas-cobranca"></div>
            </div>

            <!-- MODAL: BAIXAR PAGAMENTO -->
            <div id="modal-pagamento-cobranca" class="fundo-modal">
                <div class="janela-modal">
                    <div class="modal-cabecalho">
                        <h3 id="titulo-modal-pagamento">Registrar Pagamento</h3>
                        <button class="botao-fechar-modal" data-fechar="modal-pagamento-cobranca">&times;</button>
                    </div>
                    <form id="form-pagamento-cobranca">
                        <input type="hidden" id="pagamento-cliente-id">
                        <div class="grupo-campo">
                            <label class="rotulo-campo">Valor Pago (R$)</label>
                            <input type="number" step="0.01" id="pagamento-valor" class="campo-entrada" required>
                            <span style="font-size: 0.75rem; color: var(--cor-texto-suave);">Pode ser total ou parcial.</span>
                        </div>
                        <div class="grupo-campo">
                            <label class="rotulo-campo">Forma de Pagamento</label>
                            <select id="pagamento-metodo" class="campo-selecao">
                                <option value="PIX">Pix</option>
                                <option value="DINHEIRO">Dinheiro</option>
                            </select>
                        </div>
                        <button type="submit" id="btn-confirmar-baixa-pix" class="botao botao-sucesso botao-bloco">Confirmar Baixa do Pagamento</button>
                    </form>
                </div>
            </div>

            <!-- MODAL: PRÉVIA DA COBRANÇA + QR CODE PIX -->
            <div id="modal-preview-cobranca" class="fundo-modal">
                <div class="janela-modal" style="max-width: 460px;">
                    <div class="modal-cabecalho">
                        <h3 id="titulo-modal-preview-cobranca">Cobrança &amp; QR Code</h3>
                        <button class="botao-fechar-modal" data-fechar="modal-preview-cobranca">&times;</button>
                    </div>

                    <div id="preview-cobranca-qr-box" style="text-align: center; background: #FAF6F0; border: 1px solid var(--cor-secundaria); border-radius: 10px; padding: 12px; margin-bottom: 12px;">
                        <img id="preview-cobranca-qr-img" alt="QR Code Pix"
                            style="width: 210px; height: 210px; margin: 0 auto 8px auto; display: block; border-radius: 8px; border: 2px solid var(--cor-borda); background: #FFF; padding: 6px;" />
                        <div style="display: flex; gap: 8px; justify-content: center;">
                            <button type="button" id="btn-copiar-so-qr-preview" class="botao botao-suave"
                                style="height: 36px; font-size: 0.78rem; border: 1px solid var(--cor-borda);">
                                🖼️ Copiar Só QR (Imagem)
                            </button>
                            <button type="button" id="btn-copiar-tudo-preview" class="botao botao-secundario"
                                style="height: 36px; font-size: 0.78rem;">
                                📋 Copiar Texto + QR
                            </button>
                        </div>
                    </div>

                    <div id="preview-cobranca-mensagem"
                        style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 10px; font-size: 0.8rem; max-height: 220px; overflow-y: auto; white-space: pre-wrap; margin-bottom: 10px;"></div>
                </div>
            </div>
        `;
    }

    static atualizarLista(itensFiltrados = []) {
        const containerLista = document.getElementById('lista-faturas-cobranca');
        const contador = document.getElementById('contador-faturas-cobranca');
        if (!containerLista) return;

        const totalFiltrado = itensFiltrados.reduce((soma, item) => soma + Number(item.resumo.totalACobrarFechamento || 0), 0);

        if (contador) {
            contador.innerText = `${itensFiltrados.length} fatura(s) • Total: ${this.formatarMoeda(totalFiltrado)}`;
        }

        if (itensFiltrados.length === 0) {
            containerLista.innerHTML = `
                <p style="text-align: center; color: var(--cor-sucesso); padding: 24px 0; font-weight: bold;">
                    🎉 Nenhuma fatura pendente para este fechamento!
                </p>
            `;
            return;
        }

        containerLista.innerHTML = itensFiltrados.map(({ cliente: cli, resumo }) => `
            <div class="item-linha" style="flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px 0;">
                <div style="display: flex; justify-content: space-between; width: 100%;">
                    <div>
                        <div class="item-info-principal" style="font-size: 0.95rem;">👤 ${cli.nome}</div>
                        <div class="item-info-secundaria">
                            Canal: <strong>${cli.canalPreferencial === 'WHATSAPP' ? '🟢 WhatsApp' : '🟣 Teams'}</strong> (${cli.contato})
                        </div>
                        ${resumo.saldoAnteriorEmAberto > 0 ? `
                            <div class="item-info-secundaria" style="color: var(--cor-perigo);">
                                • Saldo anterior em aberto: <strong>${this.formatarMoeda(resumo.saldoAnteriorEmAberto)}</strong>
                            </div>
                        ` : ''}
                        ${resumo.totalPixImediatoPeriodo > 0 ? `
                            <div class="item-info-secundaria" style="color: var(--cor-sucesso);">
                                • ⚡ Pago na hora no período (Pix): <strong>${this.formatarMoeda(resumo.totalPixImediatoPeriodo)}</strong>
                            </div>
                        ` : ''}
                        ${resumo.saldoPosFechamento > 0 ? `
                            <div class="item-info-secundaria" style="color: var(--cor-alerta);">
                                • + ${this.formatarMoeda(resumo.saldoPosFechamento)} após fechamento (próx. mês)
                            </div>
                        ` : ''}
                    </div>
                    <div style="text-align: right;">
                        <span class="etiqueta etiqueta-perigo" style="font-size: 0.88rem; padding: 4px 8px;">
                            ${this.formatarMoeda(resumo.totalACobrarFechamento)}
                        </span>
                    </div>
                </div>

                <div style="display: flex; gap: 6px; width: 100%; margin-top: 4px;">
                    <button class="botao botao-secundario btn-gerar-cobranca" data-cliente-id="${cli.id}" style="flex: 2; height: 38px; font-size: 0.8rem;">
                        ${cli.canalPreferencial === 'WHATSAPP' ? '📲 Abrir WhatsApp' : '📋 Copiar Mensagem + QR Code'}
                    </button>
                    <button class="botao botao-suave btn-preview-cobranca" data-cliente-id="${cli.id}"
                        style="height: 38px; padding: 0 10px; font-size: 0.8rem; border: 1px solid var(--cor-borda);"
                        title="Visualizar mensagem e QR Code">
                        🖼️ QR
                    </button>
                    <button class="botao botao-sucesso btn-quitar-debito" data-cliente-id="${cli.id}" data-cliente-nome="${cli.nome}" data-saldo="${resumo.totalACobrarFechamento}" style="flex: 1; height: 38px; font-size: 0.8rem;">
                        💰 Baixar Pix
                    </button>
                </div>
            </div>
        `).join('');
    }
}
"""
    escrever_arquivo(arq, conteudo)


def atualizar_controlador_cobranca():
    arq = "codigo/apresentacao/controladores/ControladorCobranca.js"
    conteudo = r"""import { TelaCobranca } from '../telas/TelaCobranca.js';
import { GeradorPixClipboard } from '../../utilitarios/GeradorPixClipboard.js';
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

                document.getElementById('modal-pagamento-cobranca').classList.remove('aberto');
                alert(res.mensagem);
                await this.atualizarTela();
                if (this.aoAtualizarDados) await this.aoAtualizarDados();
            } catch (erro) {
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
"""
    escrever_arquivo(arq, conteudo)


def atualizar_versao_cache():
    arq_versao = "codigo/versao.js"
    escrever_arquivo(arq_versao, "export const VERSAO_APP = '26.1.0';\n")

    arq_index = "index.html"
    if (RAIZ / arq_index).exists():
        html = ler_arquivo(arq_index)
        html_atualizado = re.sub(r"\?v=26\.0\.0", "?v=26.1.0", html)
        html_atualizado = re.sub(r"v26\.0\.0", "v26.1.0", html_atualizado)
        html_atualizado = re.sub(r"Versão 26\.0\.0", "Versão 26.1.0", html_atualizado)
        escrever_arquivo(arq_index, html_atualizado)


def garantir_package_json_esm():
    arq = RAIZ / "package.json"
    if arq.exists():
        try:
            dados = json.loads(arq.read_text(encoding="utf-8"))
        except Exception:
            dados = {}
    else:
        dados = {
            "name": "cacau-gestao",
            "version": "26.1.0",
            "private": True
        }

    dados["type"] = "module"
    scripts = dados.get("scripts", {})
    scripts.setdefault("test", "node --test testes/*.test.mjs")
    dados["scripts"] = scripts

    escrever_arquivo("package.json", json.dumps(dados, ensure_ascii=False, indent=2) + "\n")


def criar_testes_unitarios():
    arq = "testes/CalculadoraCobranca.test.mjs"
    conteudo = r"""import test from 'node:test';
import assert from 'node:assert/strict';

import {
    CalculadoraCobranca,
    adicionarDiasYYYYMMDD,
    sugerirDatasFechamento,
    sugerirProximoFechamento
} from '../codigo/casos-de-uso/CalculadoraCobranca.js';
import { GerarCobrancaMensal } from '../codigo/casos-de-uso/GerarCobrancaMensal.js';

function criarVenda({ clienteId, itens, tipoPagamento = 'A_PRAZO', dataHora, desconto = 0 }) {
    const subtotal = itens.reduce((s, i) => s + i.quantidade * i.precoVendaUnitario, 0);
    const valorTotal = Number(Math.max(0, subtotal - desconto).toFixed(2));
    return {
        clienteId,
        itens,
        tipoPagamento,
        dataHora,
        desconto,
        valorTotal,
        ehFiado: () => tipoPagamento === 'A_PRAZO'
    };
}

test('Caso real Gabriel: Outubro quitado em 05/11, Novembro detalhado (93.72) e Pix na hora (11.78) informado em Opção 2', async () => {
    const clienteGabriel = {
        id: 'gabriel-1',
        nome: 'Gabriel cont',
        canalPreferencial: 'TEAMS',
        contato: 'gabriel@empresa.com',
        saldoDevedor: 93.72,
        historicoPagamentos: [
            { valor: 43.49, dataHora: '2026-11-05T14:25:17.703-03:00' }
        ]
    };

    const vendas = [
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-10-27T16:42:51-03:00',
            itens: [
                { nomeProduto: 'Trufa 30g', quantidade: 1, precoVendaUnitario: 5.29 },
                { nomeProduto: 'Trufa pequena', quantidade: 2, precoVendaUnitario: 3.79 }
            ]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-10-27T17:25:50-03:00',
            itens: [{ nomeProduto: 'Tablete 5g', quantidade: 3, precoVendaUnitario: 1.39 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-10-27T17:28:23-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-10-28T16:27:29-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 3, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-05T10:54:41-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 4, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-06T10:56:22-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-10T14:59:36-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-13T15:18:34-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-17T19:27:42-03:00',
            itens: [
                { nomeProduto: 'Trufa 30g', quantidade: 3, precoVendaUnitario: 5.29 },
                { nomeProduto: 'Trufa 13,5g', quantidade: 1, precoVendaUnitario: 3.79 }
            ]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-24T19:26:33-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            dataHora: '2026-11-30T14:31:28-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            tipoPagamento: 'PIX_IMEDIATO',
            dataHora: '2026-11-16T16:11:43-03:00',
            itens: [{ nomeProduto: 'Trufa artesanal', quantidade: 1, precoVendaUnitario: 6.49 }]
        }),
        criarVenda({
            clienteId: 'gabriel-1',
            tipoPagamento: 'PIX_IMEDIATO',
            dataHora: '2026-11-16T19:15:20-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 1, precoVendaUnitario: 5.29 }]
        })
    ];

    const gerador = new GerarCobrancaMensal({ obterTodas: async () => vendas });
    const res = await gerador.executar({
        cliente: clienteGabriel,
        chavePix: 'roblmaia30@gmail.com',
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(res.saldoAnteriorEmAberto, 0);
    assert.equal(res.subtotalConsumido, 93.72);
    assert.equal(res.totalPagamentos, 0);
    assert.equal(res.totalPixImediatoPeriodo, 11.78);
    assert.equal(res.valorPendente, 93.72);

    assert.match(res.mensagemTexto, /01\/11\/2026 a 30\/11\/2026/);
    assert.match(res.mensagemTexto, /17x Trufa 30g/);
    assert.match(res.mensagemTexto, /1x Trufa 13,5g/);
    assert.doesNotMatch(res.mensagemTexto, /Tablete 5g/);
    assert.doesNotMatch(res.mensagemTexto, /Trufa artesanal/);
    assert.match(res.mensagemTexto, /pagou R\$ 11\.78 na hora via Pix/);
    assert.match(res.mensagemTexto, /Total a pagar: R\$ 93\.72/);
});

test('Caso real Didinha: pagamento de 1 centavo a mais em Outubro não gera crédito fantasma em Novembro', () => {
    const clienteDidinha = {
        id: 'didinha-1',
        saldoDevedor: 64.90,
        historicoPagamentos: [
            { valor: 110.00, dataHora: '2026-11-02T20:18:08-03:00' }
        ]
    };

    const vendas = [
        criarVenda({
            clienteId: 'didinha-1',
            dataHora: '2026-10-27T15:53:48-03:00',
            itens: [{ nomeProduto: 'Livro monstro', quantidade: 1, precoVendaUnitario: 109.99 }]
        }),
        criarVenda({
            clienteId: 'didinha-1',
            dataHora: '2026-11-05T17:08:59-03:00',
            itens: [{ nomeProduto: 'Trufa artesanal', quantidade: 10, precoVendaUnitario: 6.49 }]
        })
    ];

    const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
        cliente: clienteDidinha,
        vendas,
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(resumo.saldoAnteriorEmAberto, 0);
    assert.equal(resumo.pagamentosAplicadosPeriodo, 0);
    assert.equal(resumo.totalACobrarFechamento, 64.90);
});

test('Saldo anterior parcial não quitado aparece somado como linha única sem detalhar itens antigos', async () => {
    const cliente = {
        id: 'cli-parcial',
        nome: 'Maria Teste',
        canalPreferencial: 'WHATSAPP',
        contato: '41999998888',
        saldoDevedor: 60.00,
        historicoPagamentos: [
            { valor: 20.00, dataHora: '2026-11-05T14:00:00-03:00' }
        ]
    };

    const vendas = [
        criarVenda({
            clienteId: 'cli-parcial',
            dataHora: '2026-10-20T14:00:00-03:00',
            itens: [{ nomeProduto: 'Chocolate Antigo', quantidade: 1, precoVendaUnitario: 50.00 }]
        }),
        criarVenda({
            clienteId: 'cli-parcial',
            dataHora: '2026-11-12T14:00:00-03:00',
            itens: [{ nomeProduto: 'Chocolate Novo', quantidade: 1, precoVendaUnitario: 30.00 }]
        })
    ];

    const gerador = new GerarCobrancaMensal({ obterTodas: async () => vendas });
    const res = await gerador.executar({
        cliente,
        chavePix: 'pix@teste.com',
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(res.saldoAnteriorEmAberto, 30.00);
    assert.equal(res.subtotalConsumido, 30.00);
    assert.equal(res.valorPendente, 60.00);
    assert.doesNotMatch(res.mensagemTexto, /Chocolate Antigo/);
    assert.match(res.mensagemTexto, /Chocolate Novo/);
    assert.match(res.mensagemTexto, /Saldos anteriores em aberto: R\$ 30\.00/);
    assert.match(res.linkWhatsApp, /^https:\/\/wa\.me\/5541999998888\?text=/);
});

test('Adiantamento realizado dentro do período é abatido do consumo do período', () => {
    const cliente = {
        id: 'cli-adiantamento',
        saldoDevedor: 40.00,
        historicoPagamentos: [
            { valor: 50.00, dataHora: '2026-11-05T14:00:00-03:00' },
            { valor: 20.00, dataHora: '2026-11-18T14:00:00-03:00' }
        ]
    };

    const vendas = [
        criarVenda({
            clienteId: 'cli-adiantamento',
            dataHora: '2026-10-25T10:00:00-03:00',
            itens: [{ nomeProduto: 'Outubro', quantidade: 1, precoVendaUnitario: 50.00 }]
        }),
        criarVenda({
            clienteId: 'cli-adiantamento',
            dataHora: '2026-11-10T10:00:00-03:00',
            itens: [{ nomeProduto: 'Novembro', quantidade: 1, precoVendaUnitario: 60.00 }]
        })
    ];

    const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
        cliente,
        vendas,
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(resumo.saldoAnteriorEmAberto, 0);
    assert.equal(resumo.consumoLiquidoPeriodo, 60.00);
    assert.equal(resumo.pagamentosAplicadosPeriodo, 20.00);
    assert.equal(resumo.totalACobrarFechamento, 40.00);
});

test('Compras após a data de fechamento ficam separadas para o próximo mês', () => {
    const cliente = {
        id: 'cli-pos',
        saldoDevedor: 99.01,
        historicoPagamentos: []
    };

    const vendas = [
        criarVenda({
            clienteId: 'cli-pos',
            dataHora: '2026-11-30T22:30:00-03:00',
            itens: [{ nomeProduto: 'Trufa Nov', quantidade: 1, precoVendaUnitario: 93.72 }]
        }),
        criarVenda({
            clienteId: 'cli-pos',
            dataHora: '2026-12-02T10:00:00-03:00',
            itens: [{ nomeProduto: 'Trufa Dez', quantidade: 1, precoVendaUnitario: 5.29 }]
        })
    ];

    const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
        cliente,
        vendas,
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(resumo.totalACobrarFechamento, 93.72);
    assert.equal(resumo.saldoPosFechamento, 5.29);
});

test('Cliente que só comprou após a data de fechamento tem totalACobrarFechamento = 0', () => {
    const cliente = {
        id: 'cli-so-dez',
        saldoDevedor: 10.58,
        historicoPagamentos: []
    };

    const vendas = [
        criarVenda({
            clienteId: 'cli-so-dez',
            dataHora: '2026-12-02T10:00:00-03:00',
            itens: [{ nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5.29 }]
        })
    ];

    const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
        cliente,
        vendas,
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(resumo.totalACobrarFechamento, 0);
    assert.equal(resumo.saldoPosFechamento, 10.58);
});

test('Desconto em venda a prazo é respeitado no consumo do período', () => {
    const cliente = {
        id: 'cli-desc',
        saldoDevedor: 18.00,
        historicoPagamentos: []
    };

    const vendas = [
        criarVenda({
            clienteId: 'cli-desc',
            dataHora: '2026-11-15T15:00:00-03:00',
            itens: [{ nomeProduto: 'Tablete', quantidade: 2, precoVendaUnitario: 10.00 }],
            desconto: 2.00
        })
    ];

    const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
        cliente,
        vendas,
        dataUltimoFechamento: '2026-10-31',
        dataFechamentoAtual: '2026-11-30'
    });

    assert.equal(resumo.subtotalBrutoPeriodo, 20.00);
    assert.equal(resumo.totalDescontosPeriodo, 2.00);
    assert.equal(resumo.consumoLiquidoPeriodo, 18.00);
    assert.equal(resumo.totalACobrarFechamento, 18.00);
});

test('Utilitários de data avançam corretamente na virada de mês e ano', () => {
    assert.equal(adicionarDiasYYYYMMDD('2026-10-31', 1), '2026-11-01');
    assert.equal(adicionarDiasYYYYMMDD('2026-12-31', 1), '2027-01-01');
    assert.equal(sugerirProximoFechamento('2026-11-30'), '2026-12-31');
    assert.equal(sugerirProximoFechamento('2026-12-03'), '2027-01-31');

    const sug = sugerirDatasFechamento(new Date('2026-12-03T12:00:00-03:00'));
    assert.equal(sug.dataUltimoFechamento, '2026-10-31');
    assert.equal(sug.dataFechamentoAtual, '2026-11-30');
});
"""
    escrever_arquivo(arq, conteudo)


def main():
    atualizar_gerador_pix_clipboard()
    atualizar_repositorio_configuracoes()
    criar_calculadora_cobranca()
    atualizar_gerar_cobranca_mensal()
    atualizar_tela_cobranca()
    atualizar_controlador_cobranca()
    garantir_package_json_esm()
    criar_testes_unitarios()
    atualizar_versao_cache()
    print("\n🎉 Implementação aplicada com sucesso! Execute: node --test testes/CalculadoraCobranca.test.mjs")


if __name__ == "__main__":
    main()