import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LoteCompra } from '../codigo/dominio/LoteCompra.js';
import { Produto } from '../codigo/dominio/Produto.js';
import { Venda } from '../codigo/dominio/Venda.js';
import { Cliente } from '../codigo/dominio/Cliente.js';
import { Pagamento } from '../codigo/dominio/Pagamento.js';
import { Perda } from '../codigo/dominio/Perda.js';

function dataRelativa(diasDeslocamento) {
    const d = new Date();
    d.setDate(d.getDate() + diasDeslocamento);
    return d.toISOString().slice(0, 10);
}

describe('Dominio - LoteCompra e Produto', () => {
    it('deve validar dados obrigatorios de LoteCompra e Produto', () => {
        assert.throws(() => new LoteCompra({ produtoId: '', precoCustoUnitario: 2, quantidadeInicial: 5 }), /produtoId/);
        assert.throws(() => new LoteCompra({ produtoId: 'p1', precoCustoUnitario: -1, quantidadeInicial: 5 }), /negativo/);
        assert.throws(() => new LoteCompra({ produtoId: 'p1', precoCustoUnitario: 2, quantidadeInicial: 0 }), /maior que zero/);

        assert.throws(() => new Produto({ nome: '   ', precoVenda: 5 }), /obrigatório/);
        assert.throws(() => new Produto({ nome: 'Trufa', precoVenda: 0 }), /maior que zero/);
    });

    it('deve abater quantidade respeitando o limite disponivel do lote', () => {
        const lote = new LoteCompra({
            produtoId: 'p1',
            precoCustoUnitario: 2.5,
            quantidadeInicial: 10,
            dataValidade: dataRelativa(30)
        });

        assert.equal(lote.abaterQuantidade(0), 0);
        assert.equal(lote.abaterQuantidade(4), 4);
        assert.equal(lote.quantidadeAtual, 6);
        assert.equal(lote.estaEsgotado(), false);

        assert.equal(lote.abaterQuantidade(10), 6);
        assert.equal(lote.quantidadeAtual, 0);
        assert.equal(lote.estaEsgotado(), true);
    });

    it('deve identificar lotes vencidos e proximos do vencimento', () => {
        const vencido = new LoteCompra({
            produtoId: 'p1',
            precoCustoUnitario: 2,
            quantidadeInicial: 3,
            dataValidade: dataRelativa(-2)
        });
        const proximo = new LoteCompra({
            produtoId: 'p1',
            precoCustoUnitario: 2,
            quantidadeInicial: 3,
            dataValidade: dataRelativa(5)
        });
        const distante = new LoteCompra({
            produtoId: 'p1',
            precoCustoUnitario: 2,
            quantidadeInicial: 3,
            dataValidade: dataRelativa(40)
        });

        assert.equal(vencido.estaVencido(), true);
        assert.equal(proximo.estaVencido(), false);
        assert.equal(proximo.estaProximoDoVencimento(15), true);
        assert.equal(distante.estaProximoDoVencimento(15), false);
    });

    it('deve ordenar lotes em PEPS e calcular custo medio ponderado corretamente', () => {
        const produto = new Produto({
            id: 'p1',
            nome: 'Trufa LaNut',
            precoVenda: 6.49,
            estoqueMinimo: 5,
            lotes: [
                { id: 'l-sem-val', produtoId: 'p1', precoCustoUnitario: 3.0, quantidadeInicial: 2 },
                { id: 'l-esgotado', produtoId: 'p1', precoCustoUnitario: 1.0, quantidadeInicial: 5, quantidadeAtual: 0, dataValidade: '2026-01-01' },
                { id: 'l-distante', produtoId: 'p1', precoCustoUnitario: 3.0, quantidadeInicial: 10, dataValidade: '2027-05-01' },
                { id: 'l-proximo', produtoId: 'p1', precoCustoUnitario: 2.0, quantidadeInicial: 5, dataValidade: '2026-06-01' }
            ]
        });

        assert.equal(produto.obterEstoqueTotal(), 17);
        assert.equal(produto.precisaDeReposicao(), false);

        const ordenados = produto.obterLotesParaVenda();
        assert.deepEqual(ordenados.map(l => l.id), ['l-proximo', 'l-distante', 'l-sem-val']);

        // (5*2.0 + 10*3.0 + 2*3.0) / 17 = 46 / 17 = 2.71
        assert.equal(produto.calcularCustoMedioAtual(), 2.71);
    });
});

describe('Dominio - Venda', () => {
    const itemBase = {
        produtoId: 'p1',
        nomeProduto: 'Trufa 30g',
        quantidade: 3,
        precoVendaUnitario: 5.29,
        custoUnitarioReal: 2.5,
        loteId: 'l1'
    };

    it('deve exigir clienteId para fiado e aceitar clienteId nulo para Pix imediato', () => {
        assert.throws(() => new Venda({ itens: [itemBase], tipoPagamento: 'A_PRAZO' }), /exigem a identificação/);
        assert.throws(() => new Venda({ itens: [], tipoPagamento: 'PIX_IMEDIATO' }), /pelo menos um item/);

        const vendaPix = new Venda({ itens: [itemBase], tipoPagamento: 'PIX_IMEDIATO' });
        assert.equal(vendaPix.ehFiado(), false);
        assert.equal(vendaPix.valorTotal, 15.87);
        assert.equal(vendaPix.custoTotal, 7.5);
        assert.equal(vendaPix.lucroBruto, 8.37);
    });

    it('deve limitar o desconto ao subtotal e recalcular valorTotal e lucroBruto', () => {
        const vendaComDesconto = new Venda({
            clienteId: 'c1',
            itens: [itemBase],
            tipoPagamento: 'A_PRAZO',
            desconto: 50
        });

        assert.equal(vendaComDesconto.subtotal, 15.87);
        assert.equal(vendaComDesconto.desconto, 15.87);
        assert.equal(vendaComDesconto.valorTotal, 0);
        assert.equal(vendaComDesconto.lucroBruto, -7.5);

        assert.throws(() => new Venda({
            clienteId: 'c1',
            itens: [itemBase],
            desconto: -1
        }), /negativo/);
    });
});

describe('Dominio - Cliente, Pagamento e Perda', () => {
    it('deve somar debitos, amortizar divida e formatar WhatsApp com prefixo 55', () => {
        const cliWhats = new Cliente({
            id: 'c1',
            nome: 'Maria Silva',
            canalPreferencial: 'whatsapp',
            contato: '(41) 99999-8888',
            saldoDevedor: 10
        });

        assert.equal(cliWhats.obterTelefoneLimpoWhatsApp(), '5541999998888');

        cliWhats.adicionarDebito(5.5);
        assert.equal(cliWhats.saldoDevedor, 15.5);

        const parcial = cliWhats.amortizarDivida({ valor: 5.5, metodo: 'PIX' });
        assert.equal(parcial.saldoRestante, 10);
        assert.equal(cliWhats.possuiDebito(), true);

        const quitacao = cliWhats.amortizarDivida({ valor: 20, metodo: 'PIX' });
        assert.equal(quitacao.saldoRestante, 0);
        assert.equal(cliWhats.possuiDebito(), false);
        assert.equal(cliWhats.historicoPagamentos.length, 2);

        const cliTeams = new Cliente({
            id: 'c2',
            nome: 'Joao',
            canalPreferencial: 'TEAMS',
            contato: 'joao@empresa.com'
        });
        assert.equal(cliTeams.obterTelefoneLimpoWhatsApp(), null);
        assert.throws(() => new Pagamento({ clienteId: 'c2', valor: 0 }), /maior que zero/);
    });

    it('deve validar motivos e calcular prejuizoTotal em Perda', () => {
        const perda = new Perda({
            produtoId: 'p1',
            nomeProduto: 'Tablete 20g',
            loteId: 'l1',
            quantidade: 3,
            custoUnitario: 2.15,
            motivo: 'avaria',
            observacao: 'Derreteu no calor'
        });

        assert.equal(perda.motivo, 'AVARIA');
        assert.equal(perda.prejuizoTotal, 6.45);

        assert.throws(() => new Perda({
            produtoId: 'p1',
            nomeProduto: 'Tablete',
            loteId: 'l1',
            quantidade: 1,
            custoUnitario: 2,
            motivo: 'DOACAO'
        }), /Motivo inválido/);
    });
});
