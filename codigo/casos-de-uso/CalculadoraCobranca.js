export function arredondarMoeda(valor) {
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
