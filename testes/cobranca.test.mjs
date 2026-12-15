import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    CalculadoraCobranca,
    obterDataLocalYYYYMMDD,
    adicionarDiasYYYYMMDD,
    formatarDataBR,
    sugerirDatasFechamento,
    sugerirProximoFechamento
} from '../codigo/casos-de-uso/CalculadoraCobranca.js';
import { GerarCobrancaMensal } from '../codigo/casos-de-uso/GerarCobrancaMensal.js';
import { GeradorPixClipboard } from '../codigo/utilitarios/GeradorPixClipboard.js';
import { Cliente } from '../codigo/dominio/Cliente.js';
import { Venda } from '../codigo/dominio/Venda.js';
import { RepositorioVendasEmMemoria } from './suporte/RepositoriosEmMemoria.mjs';

function calcularCrc16Ccitt(payloadSemCrc) {
    let crc = 0xFFFF;
    for (let i = 0; i < payloadSemCrc.length; i++) {
        crc ^= (payloadSemCrc.charCodeAt(i) << 8);
        for (let j = 0; j < 8; j++) {
            crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
        }
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
}

describe('CalculadoraCobranca - Datas e Fuso Horario', () => {
    it('deve converter horario noturno UTC para o dia local correto de Sao Paulo', () => {
        // 2026-04-01 01:30 UTC corresponde a 2026-03-31 22:30 em America/Sao_Paulo (-03:00)
        const diaLocal = obterDataLocalYYYYMMDD('2026-04-01T01:30:00.000Z', 'America/Sao_Paulo');
        assert.equal(diaLocal, '2026-03-31');
        assert.equal(adicionarDiasYYYYMMDD('2026-03-31', 1), '2026-04-01');
        assert.equal(formatarDataBR('2026-03-31'), '31/03/2026');
    });

    it('deve sugerir datas de fechamento corretamente na virada de ano e fevereiro', () => {
        const jan = sugerirDatasFechamento(new Date('2026-01-10T12:00:00.000Z'));
        assert.equal(jan.dataUltimoFechamento, '2025-11-30');
        assert.equal(jan.dataFechamentoAtual, '2025-12-31');

        const mar = sugerirDatasFechamento(new Date('2026-03-05T12:00:00.000Z'));
        assert.equal(mar.dataUltimoFechamento, '2026-01-31');
        assert.equal(mar.dataFechamentoAtual, '2026-02-28');

        assert.equal(sugerirProximoFechamento('2026-01-31'), '2026-02-28');
        assert.equal(sugerirProximoFechamento('2024-01-31'), '2024-02-29');
        assert.equal(sugerirProximoFechamento('2026-12-31'), '2027-01-31');
    });
});

describe('CalculadoraCobranca - Regras de Periodo, Pagamentos FIFO e Cenarios Extremos', () => {
    it('deve classificar compras nos 3 buckets e abater pagamentos parciais na ordem FIFO', () => {
        const cliente = new Cliente({
            id: 'c1',
            nome: 'Carlos Eduardo',
            canalPreferencial: 'TEAMS',
            contato: 'carlos@empresa.com',
            saldoDevedor: 28,
            historicoPagamentos: [
                { id: 'pg1', clienteId: 'c1', valor: 15, dataHora: '2026-03-10T14:00:00.000Z' }
            ]
        });

        const vendas = [
            // ANTERIOR: 10.00 (<= 2026-02-28)
            new Venda({
                id: 'v-ant',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-02-20T15:00:00.000Z',
                itens: [{ produtoId: 'p1', nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5, custoUnitarioReal: 2, loteId: 'l1' }]
            }),
            // PERIODO: 20.00 - 2.00 desconto = 18.00 (inclui venda as 22:30 BRT do ultimo dia 31/03)
            new Venda({
                id: 'v-per-1',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-03-05T15:00:00.000Z',
                itens: [{ produtoId: 'p1', nomeProduto: 'Trufa 30g', quantidade: 2, precoVendaUnitario: 5, custoUnitarioReal: 2, loteId: 'l1' }]
            }),
            new Venda({
                id: 'v-per-2',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-04-01T01:30:00.000Z', // 31/03 22:30 em SP
                desconto: 2,
                itens: [{ produtoId: 'p2', nomeProduto: 'Tablete 20g', quantidade: 2, precoVendaUnitario: 5, custoUnitarioReal: 2, loteId: 'l2' }]
            }),
            // PIX IMEDIATO no periodo: 8.00 (nao entra na cobranca)
            new Venda({
                id: 'v-pix',
                clienteId: 'c1',
                tipoPagamento: 'PIX_IMEDIATO',
                dataHora: '2026-03-18T15:00:00.000Z',
                itens: [{ produtoId: 'p3', nomeProduto: 'Mini', quantidade: 2, precoVendaUnitario: 4, custoUnitarioReal: 1.5, loteId: 'l3' }]
            }),
            // POS FECHAMENTO: 15.00 (> 2026-03-31)
            new Venda({
                id: 'v-pos',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-04-02T14:00:00.000Z',
                itens: [{ produtoId: 'p4', nomeProduto: 'Caixa Bombom', quantidade: 1, precoVendaUnitario: 15, custoUnitarioReal: 8, loteId: 'l4' }]
            })
        ];

        const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
            cliente,
            vendas,
            dataUltimoFechamento: '2026-02-28',
            dataFechamentoAtual: '2026-03-31'
        });

        // Pagamento de 15 quita 10 do anterior e 5 do periodo (sobra 13 do periodo)
        assert.equal(resumo.inicioPeriodo, '2026-03-01');
        assert.equal(resumo.subtotalBrutoPeriodo, 20);
        assert.equal(resumo.totalDescontosPeriodo, 2);
        assert.equal(resumo.consumoLiquidoPeriodo, 18);
        assert.equal(resumo.pagamentosAplicadosAnterior, 10);
        assert.equal(resumo.pagamentosAplicadosPeriodo, 5);
        assert.equal(resumo.saldoAnteriorEmAberto, 0);
        assert.equal(resumo.saldoPeriodoEmAberto, 13);
        assert.equal(resumo.totalACobrarFechamento, 13);
        assert.equal(resumo.saldoPosFechamento, 15);
        assert.equal(resumo.totalPixImediatoPeriodo, 8);
        assert.equal(resumo.qtdVendasPixPeriodo, 1);
    });

    it('deve priorizar VENDA antes de PAGAMENTO no mesmo timestamp para nao perder amortizacao', () => {
        const mesmoInstante = '2026-03-15T12:00:00.000Z';
        const cliente = new Cliente({
            id: 'c1',
            nome: 'Ana',
            canalPreferencial: 'TEAMS',
            contato: 'ana@empresa.com',
            saldoDevedor: 0,
            historicoPagamentos: [{ id: 'pg1', clienteId: 'c1', valor: 10, dataHora: mesmoInstante }]
        });
        const vendas = [
            new Venda({
                id: 'v1',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: mesmoInstante,
                itens: [{ produtoId: 'p1', nomeProduto: 'Trufa', quantidade: 2, precoVendaUnitario: 5, custoUnitarioReal: 2, loteId: 'l1' }]
            })
        ];

        const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
            cliente,
            vendas,
            dataUltimoFechamento: '2026-02-28',
            dataFechamentoAtual: '2026-03-31'
        });

        assert.equal(resumo.pagamentosAplicadosPeriodo, 10);
        assert.equal(resumo.totalACobrarFechamento, 0);
    });

    it('deve alocar diferenca de saldo legado em saldoAnteriorEmAberto quando banco for maior que simulado', () => {
        const cliente = new Cliente({
            id: 'c1',
            nome: 'Pedro Legado',
            canalPreferencial: 'TEAMS',
            contato: 'pedro@empresa.com',
            saldoDevedor: 35
        });
        const vendas = [
            new Venda({
                id: 'v1',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-03-10T12:00:00.000Z',
                itens: [{ produtoId: 'p1', nomeProduto: 'Trufa', quantidade: 2, precoVendaUnitario: 5, custoUnitarioReal: 2, loteId: 'l1' }]
            })
        ];

        const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
            cliente,
            vendas,
            dataUltimoFechamento: '2026-02-28',
            dataFechamentoAtual: '2026-03-31'
        });

        assert.equal(resumo.saldoAnteriorEmAberto, 25);
        assert.equal(resumo.saldoPeriodoEmAberto, 10);
        assert.equal(resumo.totalACobrarFechamento, 35);
    });

    it('deve acompanhar a simulacao das vendas quando historico simulado superar o saldoDevedor atual', () => {
        const cliente = new Cliente({
            id: 'c1',
            nome: 'Cliente Ajuste Manual',
            canalPreferencial: 'TEAMS',
            contato: 'ajuste@empresa.com',
            saldoDevedor: 5
        });
        const vendas = [
            new Venda({
                id: 'v1',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-03-10T12:00:00.000Z',
                itens: [{ produtoId: 'p1', nomeProduto: 'Trufa', quantidade: 3, precoVendaUnitario: 5, custoUnitarioReal: 2, loteId: 'l1' }]
            })
        ];

        const resumo = CalculadoraCobranca.calcularResumoCobrancaCliente({
            cliente,
            vendas,
            dataUltimoFechamento: '2026-02-28',
            dataFechamentoAtual: '2026-03-31'
        });

        assert.equal(resumo.saldoAnteriorEmAberto, 0);
        assert.equal(resumo.totalACobrarFechamento, 15);
    });
});

describe('GerarCobrancaMensal e GeradorPixClipboard', () => {
    it('deve gerar payload Pix BR Code com CRC16 valido', () => {
        const payload = GeradorPixClipboard.gerarPayloadPix({
            chavePix: 'teste@pix.com',
            valor: 18.5
        });

        assert.ok(payload.startsWith('000201'));
        assert.ok(payload.includes('BR.GOV.BCB.PIX'));
        assert.ok(payload.includes('540518.50'));
        const semCrc = payload.slice(0, -4);
        const crcRecebido = payload.slice(-4);
        assert.equal(crcRecebido, calcularCrc16Ccitt(semCrc));
    });

    it('deve montar mensagem de cobranca para WhatsApp e Teams corretamente', async () => {
        const cliWhats = new Cliente({
            id: 'c1',
            nome: 'Mariana Souza',
            canalPreferencial: 'WHATSAPP',
            contato: '41988887777',
            saldoDevedor: 12.58
        });

        const repoVendas = new RepositorioVendasEmMemoria([
            new Venda({
                id: 'v1',
                clienteId: 'c1',
                tipoPagamento: 'A_PRAZO',
                dataHora: '2026-03-12T15:00:00.000Z',
                itens: [{ produtoId: 'p1', nomeProduto: 'Trufa LaNut', quantidade: 2, precoVendaUnitario: 6.29, custoUnitarioReal: 2.5, loteId: 'l1' }]
            })
        ]);

        const caso = new GerarCobrancaMensal(repoVendas);
        const res = await caso.executar({
            cliente: cliWhats,
            chavePix: '41984051401',
            linkCatalogo: 'https://catalogo.exemplo/revista',
            dataUltimoFechamento: '2026-02-28',
            dataFechamentoAtual: '2026-03-31'
        });

        assert.equal(res.primeiroNome, 'Mariana');
        assert.equal(res.valorPendente, 12.58);
        assert.ok(res.mensagemTexto.includes('01/03/2026 a 31/03/2026'));
        assert.ok(res.mensagemTexto.includes('2x Trufa LaNut'));
        assert.ok(res.mensagemTexto.includes('*Total a pagar: R$ 12.58*'));
        assert.ok(res.mensagemTexto.includes('https://catalogo.exemplo/revista'));
        assert.ok(res.linkWhatsApp.startsWith('https://wa.me/5541988887777?text='));
    });

    it('deve validar falta de cliente ou chave Pix em GerarCobrancaMensal', async () => {
        const caso = new GerarCobrancaMensal(new RepositorioVendasEmMemoria());
        const cli = new Cliente({ id: 'c1', nome: 'Ana', canalPreferencial: 'TEAMS', contato: 'ana@empresa.com' });

        await assert.rejects(() => caso.executar({ cliente: null, chavePix: '123' }), /Cliente não informado/);
        await assert.rejects(() => caso.executar({ cliente: cli, chavePix: '' }), /Chave Pix/);
    });
});
