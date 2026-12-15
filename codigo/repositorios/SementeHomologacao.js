import { clienteSupabase, EH_HOMOLOGACAO, URL_SUPABASE } from './ConfiguracaoBanco.js';
import { REF_PRODUCAO } from './GerenciadorAmbiente.js';

function garantirHomologacao() {
    if (!EH_HOMOLOGACAO || URL_SUPABASE.includes(REF_PRODUCAO)) {
        throw new Error('OPERAÇÃO BLOQUEADA: Seed/Reset só é permitido no modo Homologação.');
    }
}

async function garantirUsuarioAutenticado() {
    const { data: { session } } = await clienteSupabase.auth.getSession();
    if (!session?.user) {
        throw new Error('Faça login no ambiente de Homologação antes de limpar ou popular o banco.');
    }
}

function dataRelativaISO(diasDeslocamento) {
    const d = new Date();
    d.setDate(d.getDate() + diasDeslocamento);
    return d.toISOString();
}

function dataRelativaYYYYMMDD(diasDeslocamento) {
    return dataRelativaISO(diasDeslocamento).slice(0, 10);
}

export async function zerarBancoHomologacao() {
    garantirHomologacao();
    await garantirUsuarioAutenticado();

    const ordemLimpeza = [
        'perdas',
        'pagamentos',
        'vendas',
        'lotes_compra',
        'orcamentos',
        'clientes',
        'produtos'
    ];

    for (const tabela of ordemLimpeza) {
        const { error } = await clienteSupabase
            .from(tabela)
            .delete()
            .not('id', 'is', null);

        if (error) {
            throw new Error(`Falha ao limpar tabela "${tabela}": ${error.message}`);
        }
    }

    return { sucesso: true, mensagem: 'Todas as tabelas transacionais de Homologação foram zeradas!' };
}

export async function popularBancoHomologacao() {
    garantirHomologacao();
    await garantirUsuarioAutenticado();
    await zerarBancoHomologacao();

    const prodTrufaId = crypto.randomUUID();
    const prodTableteId = crypto.randomUUID();
    const prodCaixaId = crypto.randomUUID();

    const loteTrufa1Id = crypto.randomUUID();
    const loteTrufa2Id = crypto.randomUUID();
    const loteTablete1Id = crypto.randomUUID();
    const loteCaixa1Id = crypto.randomUUID();

    const cliAnaId = crypto.randomUUID();
    const cliBrunoId = crypto.randomUUID();
    const cliCarlaId = crypto.randomUUID();

    const { error: errProd } = await clienteSupabase.from('produtos').insert([
        { id: prodTrufaId, nome: 'Trufa LaNut 30g (Teste)', categoria: 'Trufas', preco_venda: 6.49, estoque_minimo: 5 },
        { id: prodTableteId, nome: 'Tablete LaCreme 20g (Teste)', categoria: 'Tabletes', preco_venda: 5.29, estoque_minimo: 5 },
        { id: prodCaixaId, nome: 'Caixa Bombons Gourmet (Teste)', categoria: 'Presentes', preco_venda: 42.49, estoque_minimo: 3 }
    ]);
    if (errProd) throw new Error(`Erro ao inserir produtos de teste: ${errProd.message}`);

    const { error: errLotes } = await clienteSupabase.from('lotes_compra').insert([
        {
            id: loteTrufa1Id,
            produto_id: prodTrufaId,
            preco_custo_unitario: 2.50,
            quantidade_inicial: 6,
            quantidade_atual: 4,
            data_compra: dataRelativaISO(-12),
            data_validade: dataRelativaYYYYMMDD(10)
        },
        {
            id: loteTrufa2Id,
            produto_id: prodTrufaId,
            preco_custo_unitario: 3.10,
            quantidade_inicial: 10,
            quantidade_atual: 10,
            data_compra: dataRelativaISO(-5),
            data_validade: dataRelativaYYYYMMDD(90)
        },
        {
            id: loteTablete1Id,
            produto_id: prodTableteId,
            preco_custo_unitario: 2.20,
            quantidade_inicial: 15,
            quantidade_atual: 13,
            data_compra: dataRelativaISO(-10),
            data_validade: dataRelativaYYYYMMDD(60)
        },
        {
            id: loteCaixa1Id,
            produto_id: prodCaixaId,
            preco_custo_unitario: 22.00,
            quantidade_inicial: 4,
            quantidade_atual: 2,
            data_compra: dataRelativaISO(-8),
            data_validade: dataRelativaYYYYMMDD(45)
        }
    ]);
    if (errLotes) throw new Error(`Erro ao inserir lotes de teste: ${errLotes.message}`);

    const { error: errCli } = await clienteSupabase.from('clientes').insert([
        { id: cliAnaId, nome: 'Ana Teste (Teams)', canal_preferencial: 'TEAMS', contato: 'ana.teste@exemplo.local', saldo_devedor: 12.98 },
        { id: cliBrunoId, nome: 'Bruno Teste (WhatsApp)', canal_preferencial: 'WHATSAPP', contato: '41999990001', saldo_devedor: 5.29 },
        { id: cliCarlaId, nome: 'Carla Teste (Em Dia)', canal_preferencial: 'TEAMS', contato: 'carla.teste@exemplo.local', saldo_devedor: 0 }
    ]);
    if (errCli) throw new Error(`Erro ao inserir clientes de teste: ${errCli.message}`);

    const { error: errVendas } = await clienteSupabase.from('vendas').insert([
        {
            id: crypto.randomUUID(),
            cliente_id: cliAnaId,
            itens: [{
                produtoId: prodTrufaId,
                nomeProduto: 'Trufa LaNut 30g (Teste)',
                quantidade: 2,
                precoVendaUnitario: 6.49,
                custoUnitarioReal: 2.50,
                loteId: loteTrufa1Id
            }],
            valor_total: 12.98,
            custo_total: 5.00,
            lucro_bruto: 7.98,
            tipo_pagamento: 'A_PRAZO',
            origem: 'MANUAL',
            observacao: 'Seed HML',
            desconto: 0,
            data_hora: dataRelativaISO(-3)
        },
        {
            id: crypto.randomUUID(),
            cliente_id: cliBrunoId,
            itens: [{
                produtoId: prodTableteId,
                nomeProduto: 'Tablete LaCreme 20g (Teste)',
                quantidade: 2,
                precoVendaUnitario: 5.29,
                custoUnitarioReal: 2.20,
                loteId: loteTablete1Id
            }],
            valor_total: 10.58,
            custo_total: 4.40,
            lucro_bruto: 6.18,
            tipo_pagamento: 'A_PRAZO',
            origem: 'MANUAL',
            observacao: 'Seed HML',
            desconto: 0,
            data_hora: dataRelativaISO(-2)
        },
        {
            id: crypto.randomUUID(),
            cliente_id: null,
            itens: [{
                produtoId: prodCaixaId,
                nomeProduto: 'Caixa Bombons Gourmet (Teste)',
                quantidade: 1,
                precoVendaUnitario: 42.49,
                custoUnitarioReal: 22.00,
                loteId: loteCaixa1Id
            }],
            valor_total: 42.49,
            custo_total: 22.00,
            lucro_bruto: 20.49,
            tipo_pagamento: 'PIX_IMEDIATO',
            origem: 'MANUAL',
            observacao: 'Seed HML Pix Hoje',
            desconto: 0,
            data_hora: dataRelativaISO(0)
        }
    ]);
    if (errVendas) throw new Error(`Erro ao inserir vendas de teste: ${errVendas.message}`);

    const { error: errPag } = await clienteSupabase.from('pagamentos').insert([
        {
            id: crypto.randomUUID(),
            cliente_id: cliBrunoId,
            valor: 5.29,
            metodo: 'PIX',
            observacao: 'Pagamento parcial de teste (Seed HML)',
            data_hora: dataRelativaISO(-1)
        }
    ]);
    if (errPag) throw new Error(`Erro ao inserir pagamento de teste: ${errPag.message}`);

    const { error: errPerda } = await clienteSupabase.from('perdas').insert([
        {
            id: crypto.randomUUID(),
            produto_id: prodCaixaId,
            nome_produto: 'Caixa Bombons Gourmet (Teste)',
            lote_id: loteCaixa1Id,
            quantidade: 1,
            custo_unitario: 22.00,
            prejuizo_total: 22.00,
            motivo: 'AVARIA',
            observacao: 'Avaria de exemplo (Seed HML)',
            data_hora: dataRelativaISO(-1)
        }
    ]);
    if (errPerda) throw new Error(`Erro ao inserir perda de teste: ${errPerda.message}`);

    try {
        await clienteSupabase.from('configuracoes').upsert({
            id: 'principal',
            chave_pix: 'teste-hml@pix.local',
            atualizado_em: new Date().toISOString()
        });
        localStorage.setItem('cacau_chave_pix', 'teste-hml@pix.local');
    } catch (_) {

    }

    return { sucesso: true, mensagem: 'Cenário de teste populado com sucesso em Homologação!' };
}
