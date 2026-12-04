import test from 'node:test';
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
