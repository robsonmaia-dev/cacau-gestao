import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Produto } from '../codigo/dominio/Produto.js';
import { Cliente } from '../codigo/dominio/Cliente.js';
import { ComprarEstoque } from '../codigo/casos-de-uso/ComprarEstoque.js';
import { RegistrarVenda } from '../codigo/casos-de-uso/RegistrarVenda.js';
import { EstornarVenda } from '../codigo/casos-de-uso/EstornarVenda.js';
import { RegistrarPagamento } from '../codigo/casos-de-uso/RegistrarPagamento.js';
import { RegistrarPerda } from '../codigo/casos-de-uso/RegistrarPerda.js';
import { ObterBalancoFinanceiro } from '../codigo/casos-de-uso/ObterBalancoFinanceiro.js';
import { CalcularPontoEquilibrio } from '../codigo/casos-de-uso/CalcularPontoEquilibrio.js';
import { CalcularCapitalEstoque } from '../codigo/casos-de-uso/CalcularCapitalEstoque.js';
import { CalcularPrevisaoReposicao } from '../codigo/casos-de-uso/CalcularPrevisaoReposicao.js';
import { ObterDesempenhoProdutos } from '../codigo/casos-de-uso/ObterDesempenhoProdutos.js';
import { ObterPerfilClientes } from '../codigo/casos-de-uso/ObterPerfilClientes.js';

import {
    RepositorioProdutosEmMemoria,
    RepositorioClientesEmMemoria,
    RepositorioVendasEmMemoria,
    RepositorioPerdasEmMemoria
} from './suporte/RepositoriosEmMemoria.mjs';

describe('Fluxo PEPS: ComprarEstoque, RegistrarVenda e EstornarVenda', () => {
    it('deve consumir multiplos lotes em PEPS, aplicar desconto e estornar corretamente', async () => {
        const repoProdutos = new RepositorioProdutosEmMemoria([
            new Produto({ id: 'p1', nome: 'Trufa 30g', precoVenda: 6.00, estoqueMinimo: 2 })
        ]);
        const repoClientes = new RepositorioClientesEmMemoria([
            new Cliente({ id: 'c1', nome: 'Beatriz', canalPreferencial: 'TEAMS', contato: 'bia@empresa.com' })
        ]);
        const repoVendas = new RepositorioVendasEmMemoria();

        const comprar = new ComprarEstoque(repoProdutos);
        await comprar.executar({
            produtoId: 'p1',
            precoCustoUnitario: 2.00,
            quantidade: 3,
            dataValidade: '2026-06-01'
        });
        await comprar.executar({
            produtoId: 'p1',
            precoCustoUnitario: 3.00,
            quantidade: 5,
            dataValidade: '2026-12-01'
        });

        const registrarVenda = new RegistrarVenda(repoProdutos, repoClientes, repoVendas);
        const resVenda = await registrarVenda.executar({
            clienteId: 'c1',
            tipoPagamento: 'A_PRAZO',
            desconto: 2.00,
            itens: [{ produtoId: 'p1', quantidade: 5 }]
        });

        // 5 * 6.00 = 30.00 - 2.00 desconto = 28.00 | custo = 3*2.00 + 2*3.00 = 12.00 | lucro = 16.00
        assert.equal(resVenda.venda.itens.length, 2);
        assert.equal(resVenda.venda.valorTotal, 28.00);
        assert.equal(resVenda.venda.custoTotal, 12.00);
        assert.equal(resVenda.lucroObtido, 16.00);

        let produtosAtualizados = await repoProdutos.obterTodosComLotes();
        assert.equal(produtosAtualizados[0].obterEstoqueTotal(), 3);

        let clientesAtualizados = await repoClientes.obterTodosComHistorico();
        assert.equal(clientesAtualizados[0].saldoDevedor, 28.00);

        const estornar = new EstornarVenda(repoVendas, repoProdutos, repoClientes);
        const resEstorno = await estornar.executar({ vendaId: resVenda.venda.id });

        assert.equal(resEstorno.sucesso, true);
        assert.equal(resEstorno.desconto, 2.00);

        produtosAtualizados = await repoProdutos.obterTodosComLotes();
        assert.equal(produtosAtualizados[0].obterEstoqueTotal(), 8);

        clientesAtualizados = await repoClientes.obterTodosComHistorico();
        assert.equal(clientesAtualizados[0].saldoDevedor, 0);
        assert.equal((await repoVendas.obterTodas()).length, 0);
    });

    it('deve impedir venda sem estoque e impedir estorno com mais de 30 dias', async () => {
        const repoProdutos = new RepositorioProdutosEmMemoria([
            new Produto({
                id: 'p1',
                nome: 'Tablete 20g',
                precoVenda: 5.00,
                lotes: [{ id: 'l1', produtoId: 'p1', precoCustoUnitario: 2.00, quantidadeInicial: 2, dataValidade: '2026-10-01' }]
            })
        ]);
        const repoClientes = new RepositorioClientesEmMemoria([
            new Cliente({ id: 'c1', nome: 'Robson', canalPreferencial: 'TEAMS', contato: 'rob@empresa.com' })
        ]);
        const repoVendas = new RepositorioVendasEmMemoria();

        const registrarVenda = new RegistrarVenda(repoProdutos, repoClientes, repoVendas);
        await assert.rejects(() => registrarVenda.executar({
            clienteId: 'c1',
            itens: [{ produtoId: 'p1', quantidade: 4 }]
        }), /Estoque insuficiente/);

        const quarentaDiasAtras = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
        const resAntiga = await registrarVenda.executar({
            clienteId: 'c1',
            dataHora: quarentaDiasAtras,
            itens: [{ produtoId: 'p1', quantidade: 1 }]
        });

        const estornar = new EstornarVenda(repoVendas, repoProdutos, repoClientes);
        await assert.rejects(() => estornar.executar({ vendaId: resAntiga.venda.id }), /mais de 30 dias/);
    });
});

describe('Pagamentos, Perdas e Balanco Financeiro (Correcao Bug Pix vs Amortizacoes)', () => {
    it('deve transferir lucro do fiado para realizado no bolso conforme cliente amortiza a divida', async () => {
        const repoProdutos = new RepositorioProdutosEmMemoria([
            new Produto({
                id: 'p1',
                nome: 'Trufa',
                precoVenda: 10.00,
                lotes: [{ id: 'l1', produtoId: 'p1', precoCustoUnitario: 4.00, quantidadeInicial: 10, dataValidade: '2026-12-01' }]
            })
        ]);
        const repoClientes = new RepositorioClientesEmMemoria([
            new Cliente({ id: 'c1', nome: 'Lucas', canalPreferencial: 'TEAMS', contato: 'lucas@empresa.com' })
        ]);
        const repoVendas = new RepositorioVendasEmMemoria();
        const repoPerdas = new RepositorioPerdasEmMemoria();

        const registrarVenda = new RegistrarVenda(repoProdutos, repoClientes, repoVendas);
        // 1) Venda Pix imediato: 1 un -> Receita 10, Custo 4, Lucro 6
        await registrarVenda.executar({
            tipoPagamento: 'PIX_IMEDIATO',
            itens: [{ produtoId: 'p1', quantidade: 1 }]
        });
        // 2) Venda Fiado: 2 un -> Receita 20, Custo 8, Lucro 12
        await registrarVenda.executar({
            clienteId: 'c1',
            tipoPagamento: 'A_PRAZO',
            itens: [{ produtoId: 'p1', quantidade: 2 }]
        });

        const obterBalanco = new ObterBalancoFinanceiro(repoVendas, repoPerdas, repoProdutos, repoClientes);

        // Antes da amortizacao
        let balanco = await obterBalanco.executar();
        assert.equal(balanco.totalRecebidoPix, 10.00);
        assert.equal(balanco.lucroRealizadoPix, 6.00);
        assert.equal(balanco.lucroPendenteFiado, 12.00);
        assert.equal(balanco.totalAReceberFiado, 20.00);

        // Amortizacao parcial de 50% (R$ 10,00)
        const registrarPagamento = new RegistrarPagamento(repoClientes);
        await registrarPagamento.executar({ clienteId: 'c1', valor: 10.00, metodo: 'PIX' });

        balanco = await obterBalanco.executar();
        assert.equal(balanco.totalRecebidoPix, 20.00);
        assert.equal(balanco.lucroRealizadoPix, 12.00);
        assert.equal(balanco.lucroPendenteFiado, 6.00);
        assert.equal(balanco.totalAReceberFiado, 10.00);

        // Quitacao total (R$ 10,00 restantes)
        await registrarPagamento.executar({ clienteId: 'c1', valor: 10.00, metodo: 'PIX' });

        balanco = await obterBalanco.executar();
        assert.equal(balanco.totalRecebidoPix, 30.00);
        assert.equal(balanco.lucroRealizadoPix, 18.00);
        assert.equal(balanco.lucroPendenteFiado, 0.00);
        assert.equal(balanco.totalAReceberFiado, 0.00);

        // Registra perda de 1 unidade (custo 4.00) -> Lucro liquido cai de 18 para 14
        const registrarPerda = new RegistrarPerda(repoProdutos, repoPerdas);
        const resPerda = await registrarPerda.executar({
            produtoId: 'p1',
            quantidade: 1,
            motivo: 'DESVIO'
        });
        assert.equal(resPerda.prejuizoTotal, 4.00);

        balanco = await obterBalanco.executar();
        assert.equal(balanco.prejuizoTotalPerdas, 4.00);
        assert.equal(balanco.perdasPorMotivo.DESVIO, 4.00);
        assert.equal(balanco.lucroLiquidoReal, 14.00);
        // 6 unidades restantes * 4.00 = 24.00
        assert.equal(balanco.capitalEstoqueParado, 24.00);
    });
});

describe('Indicadores Estrategicos e Gestao', () => {
    it('deve calcular ponto de equilibrio, capital em estoque, previsao, desempenho e perfil de confianca', async () => {
        const repoProdutos = new RepositorioProdutosEmMemoria([
            new Produto({
                id: 'p1',
                nome: 'Trufa Ouro',
                precoVenda: 10.00,
                estoqueMinimo: 2,
                lotes: [{ id: 'l1', produtoId: 'p1', precoCustoUnitario: 5.00, quantidadeInicial: 10, dataValidade: '2026-12-01' }]
            })
        ]);
        const repoClientes = new RepositorioClientesEmMemoria([
            new Cliente({ id: 'c1', nome: 'Vip', canalPreferencial: 'TEAMS', contato: 'vip@empresa.com' })
        ]);
        const repoVendas = new RepositorioVendasEmMemoria();
        const repoPerdas = new RepositorioPerdasEmMemoria();

        const registrarVenda = new RegistrarVenda(repoProdutos, repoClientes, repoVendas);
        await registrarVenda.executar({
            clienteId: 'c1',
            tipoPagamento: 'A_PRAZO',
            itens: [{ produtoId: 'p1', quantidade: 6 }]
        });

        const registrarPagamento = new RegistrarPagamento(repoClientes);
        await registrarPagamento.executar({ clienteId: 'c1', valor: 60.00 });

        const registrarPerda = new RegistrarPerda(repoProdutos, repoPerdas);
        await registrarPerda.executar({ produtoId: 'p1', quantidade: 2, motivo: 'DESVIO' });

        // Ponto de equilibrio: investido 10*5=50, recebido 60 -> lucro livre 10 (120%)
        const payback = await new CalcularPontoEquilibrio(repoProdutos, repoVendas, repoClientes).executar();
        assert.equal(payback.totalInvestidoEmCompras, 50.00);
        assert.equal(payback.totalRecebidoEmCaixa, 60.00);
        assert.equal(payback.atingiuPontoEquilibrio, true);
        assert.equal(payback.lucroLivreNoBolso, 10.00);
        assert.equal(payback.porcentagemRetorno, 120);

        // Capital em estoque: restam 2 un (custo 10, potencial 20, lucro represado 10, margem 50%)
        const capital = await new CalcularCapitalEstoque(repoProdutos).executar();
        assert.equal(capital.totalUnidadesFisicas, 2);
        assert.equal(capital.capitalImobilizadoCusto, 10.00);
        assert.equal(capital.faturamentoPotencialTabela, 20.00);
        assert.equal(capital.lucroRepresadoEstoque, 10.00);
        assert.equal(capital.margemPotencialPercentual, 50);

        // Previsao reposicao
        const previsao = await new CalcularPrevisaoReposicao(repoProdutos, repoVendas).executar();
        assert.equal(previsao[0].estoqueAtual, 2);
        assert.equal(previsao[0].status, 'ATENCAO');

        // Desempenho de produtos
        const desempenho = await new ObterDesempenhoProdutos(repoProdutos, repoVendas).executar();
        assert.equal(desempenho.maisVendidosVolume[0].quantidadeVendida, 6);
        assert.equal(desempenho.maisLucrativosValor[0].lucroRealTotal, 30.00);

        // Perfil clientes e taxa de honestidade: 6 vendidos vs 2 desviados = 75%
        const perfil = await new ObterPerfilClientes(repoClientes, repoVendas, repoPerdas).executar();
        assert.equal(perfil.clientesVip[0].nome, 'Vip');
        assert.equal(perfil.termometroConfianca.taxaHonestidadePercentual, 75);
    });
});
