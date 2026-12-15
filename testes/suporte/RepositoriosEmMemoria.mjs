import { Produto } from '../../codigo/dominio/Produto.js';
import { LoteCompra } from '../../codigo/dominio/LoteCompra.js';
import { Cliente } from '../../codigo/dominio/Cliente.js';
import { Pagamento } from '../../codigo/dominio/Pagamento.js';
import { Venda } from '../../codigo/dominio/Venda.js';
import { Perda } from '../../codigo/dominio/Perda.js';

export class RepositorioProdutosEmMemoria {
    constructor(produtosIniciais = []) {
        this.produtos = new Map();
        this.lotes = new Map();

        for (const prod of produtosIniciais) {
            this.produtos.set(prod.id, {
                id: prod.id,
                nome: prod.nome,
                categoria: prod.categoria,
                precoVenda: prod.precoVenda,
                estoqueMinimo: prod.estoqueMinimo
            });
            for (const lote of (prod.lotes || [])) {
                this.lotes.set(lote.id, { ...lote });
            }
        }
    }

    async obterTodosComLotes() {
        const lista = [];
        for (const prod of this.produtos.values()) {
            const lotesDoProduto = Array.from(this.lotes.values())
                .filter(l => l.produtoId === prod.id)
                .map(l => new LoteCompra({ ...l }));
            lista.push(new Produto({ ...prod, lotes: lotesDoProduto }));
        }
        return lista;
    }

    async salvarProduto(produto) {
        this.produtos.set(produto.id, {
            id: produto.id,
            nome: produto.nome,
            categoria: produto.categoria,
            precoVenda: produto.precoVenda,
            estoqueMinimo: produto.estoqueMinimo
        });
        return produto;
    }

    async salvarLote(lote) {
        this.lotes.set(lote.id, {
            id: lote.id,
            produtoId: lote.produtoId,
            precoCustoUnitario: lote.precoCustoUnitario,
            quantidadeInicial: lote.quantidadeInicial,
            quantidadeAtual: lote.quantidadeAtual,
            dataCompra: lote.dataCompra,
            dataValidade: lote.dataValidade
        });
        return lote;
    }
}

export class RepositorioClientesEmMemoria {
    constructor(clientesIniciais = []) {
        this.clientes = new Map();
        this.pagamentos = [];

        for (const cli of clientesIniciais) {
            this.clientes.set(cli.id, {
                id: cli.id,
                nome: cli.nome,
                canalPreferencial: cli.canalPreferencial,
                contato: cli.contato,
                saldoDevedor: cli.saldoDevedor
            });
            for (const pag of (cli.historicoPagamentos || [])) {
                this.pagamentos.push({ ...pag });
            }
        }
    }

    async obterTodosComHistorico() {
        const lista = [];
        for (const cli of this.clientes.values()) {
            const pags = this.pagamentos
                .filter(p => p.clienteId === cli.id)
                .map(p => new Pagamento({ ...p }));
            lista.push(new Cliente({ ...cli, historicoPagamentos: pags }));
        }
        return lista;
    }

    async salvarCliente(cliente) {
        this.clientes.set(cliente.id, {
            id: cliente.id,
            nome: cliente.nome,
            canalPreferencial: cliente.canalPreferencial,
            contato: cliente.contato,
            saldoDevedor: cliente.saldoDevedor
        });
        return cliente;
    }

    async registrarPagamento(pagamento) {
        this.pagamentos.push({
            id: pagamento.id,
            clienteId: pagamento.clienteId,
            valor: pagamento.valor,
            dataHora: pagamento.dataHora,
            metodo: pagamento.metodo,
            observacao: pagamento.observacao
        });
        return pagamento;
    }
}

export class RepositorioVendasEmMemoria {
    constructor(vendasIniciais = []) {
        this.registros = new Map();
        for (const venda of vendasIniciais) {
            this.registros.set(venda.id, this.#paraRegistroBanco(venda));
        }
    }

    #paraRegistroBanco(venda) {
        return {
            id: venda.id,
            cliente_id: venda.clienteId,
            itens: (venda.itens || []).map(i => ({ ...i })),
            valor_total: venda.valorTotal,
            custo_total: venda.custoTotal,
            lucro_bruto: venda.lucroBruto,
            tipo_pagamento: venda.tipoPagamento,
            origem: venda.origem,
            observacao: venda.observacao || '',
            desconto: Number(venda.desconto || 0),
            data_hora: venda.dataHora
        };
    }

    async obterTodas() {
        return Array.from(this.registros.values()).map(item => new Venda({
            id: item.id,
            clienteId: item.cliente_id,
            itens: item.itens,
            tipoPagamento: item.tipo_pagamento,
            dataHora: item.data_hora,
            origem: item.origem,
            observacao: item.observacao,
            desconto: Number(item.desconto || 0)
        }));
    }

    async obterPorId(id) {
        const reg = this.registros.get(id);
        return reg ? { ...reg, itens: reg.itens.map(i => ({ ...i })) } : null;
    }

    async salvarVenda(venda) {
        const reg = this.#paraRegistroBanco(venda);
        this.registros.set(venda.id, reg);
        return reg;
    }

    async remover(id) {
        return this.registros.delete(id);
    }
}

export class RepositorioPerdasEmMemoria {
    constructor(perdasIniciais = []) {
        this.registros = [...perdasIniciais];
    }

    async obterTodas() {
        return this.registros.map(p => new Perda({ ...p }));
    }

    async salvarPerda(perda) {
        this.registros.push({ ...perda });
        return perda;
    }
}
