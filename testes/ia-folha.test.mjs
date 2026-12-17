import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Produto } from '../codigo/dominio/Produto.js';
import { Cliente } from '../codigo/dominio/Cliente.js';
import {
    encontrarMelhorCliente,
    encontrarMelhorProduto,
    prepararItensRevisao,
    agruparEValidarLote
} from '../codigo/casos-de-uso/ProcessadorLoteIA.js';
import { LerFolhaComIA, MODELO_IA_PADRAO, ENDPOINT_INTERACTIONS } from '../codigo/casos-de-uso/LerFolhaComIA.js';
import { RegistradorLog, DestinoMemoria, CATEGORIAS_LOG } from '../codigo/utilitarios/RegistradorLog.js';

describe('ProcessadorLoteIA - Casamento de Nomes e Produtos', () => {
    const clientes = [
        new Cliente({ id: 'c1', nome: 'João Silva', canalPreferencial: 'TEAMS', contato: 'joao@empresa.com' }),
        new Cliente({ id: 'c2', nome: 'Mariana Souza', canalPreferencial: 'WHATSAPP', contato: '41999998888' })
    ];

    const produtos = [
        new Produto({
            id: 'p1',
            nome: 'TRUFA TRADICIONAL 30GX90UN',
            categoria: 'Trufas',
            precoVenda: 5.29,
            lotes: [{ id: 'l1', produtoId: 'p1', precoCustoUnitario: 2.5, quantidadeInicial: 5, dataValidade: '2026-12-01' }]
        }),
        new Produto({
            id: 'p2',
            nome: 'TABLETE LACREME AO LEITE 20GX130UN',
            categoria: 'Tabletes',
            precoVenda: 5.29,
            lotes: [{ id: 'l2', produtoId: 'p2', precoCustoUnitario: 2.4, quantidadeInicial: 10, dataValidade: '2026-12-01' }]
        })
    ];

    it('nao deve casar string vazia com o primeiro cliente ou produto (bug antigo do includes)', () => {
        assert.equal(encontrarMelhorCliente('', clientes), null);
        assert.equal(encontrarMelhorCliente('   ', clientes), null);
        assert.equal(encontrarMelhorProduto('', produtos), null);
    });

    it('deve casar nomes ignorando acentos e abreviacoes comuns', () => {
        assert.equal(encontrarMelhorCliente('Joao', clientes)?.id, 'c1');
        assert.equal(encontrarMelhorCliente('mariana s', clientes)?.id, 'c2');
        assert.equal(encontrarMelhorProduto('Trufa 30g', produtos)?.id, 'p1');
        assert.equal(encontrarMelhorProduto('Tablete 20g', produtos)?.id, 'p2');
    });

    it('deve preservar pagoNaHora na preparacao dos itens de revisao', () => {
        const revisao = prepararItensRevisao([
            { nomeCliente: 'Joao', nomeChocolate: 'Trufa 30g', quantidade: 2, pagoNaHora: true },
            { nomeCliente: 'Mariana', nomeChocolate: 'Tablete 20g', quantidade: 1, pagoNaHora: false }
        ], { produtos, clientes });

        assert.equal(revisao[0].clienteId, 'c1');
        assert.equal(revisao[0].produtoId, 'p1');
        assert.equal(revisao[0].pagoNaHora, true);
        assert.equal(revisao[1].pagoNaHora, false);
    });

    it('deve agrupar itens do mesmo cliente e forma de pagamento e validar estoque total antes de gravar', () => {
        const agrupado = agruparEValidarLote([
            { clienteId: 'c1', produtoId: 'p1', quantidade: 2, pagoNaHora: false },
            { clienteId: 'c1', produtoId: 'p2', quantidade: 1, pagoNaHora: false },
            { clienteId: 'c1', produtoId: 'p1', quantidade: 1, pagoNaHora: true },
            { clienteId: '', produtoId: 'p2', quantidade: 2, pagoNaHora: true }
        ], produtos);

        // Joao tem 1 venda fiado (com 2 itens) + 1 venda Pix (1 item); Pix sem cliente vira 1 venda BALCAO
        assert.equal(agrupado.length, 3);
        assert.equal(agrupado[0].tipoPagamento, 'A_PRAZO');
        assert.equal(agrupado[0].itens.length, 2);
        assert.equal(agrupado[1].tipoPagamento, 'PIX_IMEDIATO');
        assert.equal(agrupado[2].clienteId, null);
        assert.equal(agrupado[2].tipoPagamento, 'PIX_IMEDIATO');

        // Fiado sem cliente deve ser bloqueado
        assert.throws(() => agruparEValidarLote([
            { clienteId: '', produtoId: 'p1', quantidade: 1, pagoNaHora: false }
        ], produtos), /fiado exigem selecionar o cliente/);

        // Soma de quantidades acima do estoque do produto (p1 so tem 5 un) deve bloquear tudo
        assert.throws(() => agruparEValidarLote([
            { clienteId: 'c1', produtoId: 'p1', quantidade: 3, pagoNaHora: false },
            { clienteId: 'c2', produtoId: 'p1', quantidade: 3, pagoNaHora: false }
        ], produtos), /Estoque insuficiente/);
    });
});

describe('LerFolhaComIA - Gemini 4 Hydrogen, Schema JSON e Logs Sanitizados', () => {
    it('deve enviar para gemini-4-hydrogen em /v1beta/interactions com response_format e logar sem segredos', async () => {
        const memoriaLogs = new DestinoMemoria();
        const logger = new RegistradorLog({ destinos: [memoriaLogs] });

        let chamadaCapturada = null;
        const fetchMock = async (url, init) => {
            chamadaCapturada = { url, init, body: JSON.parse(init.body) };
            return {
                ok: true,
                status: 200,
                async json() {
                    return {
                        output_text: JSON.stringify({
                            itens: [
                                {
                                    nomeCliente: 'João Silva',
                                    setor: 'TI',
                                    nomeChocolate: 'Trufa 30g',
                                    quantidade: 2,
                                    pagoNaHora: true
                                },
                                {
                                    nomeCliente: '',
                                    setor: '',
                                    nomeChocolate: '',
                                    quantidade: 0,
                                    pagoNaHora: false
                                }
                            ]
                        })
                    };
                }
            };
        };

        const leitor = new LerFolhaComIA('AIza-chave-secreta-teste', {
            fetchFn: fetchMock,
            logger
        });

        const arquivoFake = new Blob(['conteudo-imagem-teste'], { type: 'image/jpeg' });
        const itens = await leitor.processarImagemFolha(arquivoFake, {
            produtos: [{ nome: 'TRUFA TRADICIONAL 30GX90UN', precoVenda: 5.29 }],
            clientes: [{ nome: 'João Silva' }]
        });

        assert.equal(chamadaCapturada.url, ENDPOINT_INTERACTIONS);
        assert.equal(chamadaCapturada.init.headers['x-goog-api-key'], 'AIza-chave-secreta-teste');
        assert.equal(chamadaCapturada.body.model, MODELO_IA_PADRAO);
        assert.equal(chamadaCapturada.body.response_format.mime_type, 'application/json');
        assert.ok(chamadaCapturada.body.input[0].text.includes('TRUFA TRADICIONAL 30GX90UN'));
        assert.ok(chamadaCapturada.body.input[0].text.includes('João Silva'));

        assert.equal(itens.length, 1);
        assert.equal(itens[0].pagoNaHora, true);
        assert.equal(itens[0].quantidade, 2);

        const logs = memoriaLogs.obterTodos();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].categoria, CATEGORIAS_LOG.IA_FOLHA);
        assert.equal(logs[0].detalhes.modelo, 'gemini-4-hydrogen');
        assert.equal(logs[0].detalhes.itensDetectados, 1);
        assert.equal(logs[0].detalhes.qtdPagosNaHora, 1);

        const logSerializado = JSON.stringify(logs[0]);
        assert.equal(logSerializado.includes('AIza-chave-secreta-teste'), false);
    });

    it('deve registrar log de erro quando a API retornar HTTP != 200', async () => {
        const memoriaLogs = new DestinoMemoria();
        const logger = new RegistradorLog({ destinos: [memoriaLogs] });

        const fetchErro = async () => ({
            ok: false,
            status: 429,
            statusText: 'Too Many Requests',
            async json() {
                return { error: { message: 'Quota excedida' } };
            }
        });

        const leitor = new LerFolhaComIA('chave-teste', { fetchFn: fetchErro, logger });
        const arquivoFake = new Blob(['img'], { type: 'image/jpeg' });

        await assert.rejects(
            () => leitor.processarImagemFolha(arquivoFake),
            /429.*Quota excedida/
        );

        const logs = memoriaLogs.obterTodos();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].nivel, 'ERRO');
        assert.equal(logs[0].detalhes.statusHttp, 429);
    });
});
