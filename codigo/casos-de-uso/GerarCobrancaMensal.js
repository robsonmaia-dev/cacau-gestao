import { GeradorPixClipboard } from '../utilitarios/GeradorPixClipboard.js';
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
