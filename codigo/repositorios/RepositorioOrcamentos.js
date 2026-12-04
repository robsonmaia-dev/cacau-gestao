import { RepositorioBase } from './RepositorioBase.js';

export class RepositorioOrcamentos extends RepositorioBase {
    constructor() {
        super('orcamentos');
    }

    async obterTodosOrdenados() {
        return await this.obterTodos('criado_em', false);
    }

    async obterPorIdPublico(id) {
        return await this.obterPorId(id);
    }

    async salvarOrcamento(orcamento) {
        return await this.salvar({
            id: orcamento.id || undefined,
            cliente_nome: orcamento.clienteNome || '',
            cliente_contato: orcamento.clienteContato || '',
            whatsapp_vendedor: orcamento.whatsappVendedor || '',
            itens: orcamento.itens || [],
            subtotal: Number(orcamento.subtotal || 0),
            desconto: Number(orcamento.desconto || 0),
            total: Number(orcamento.total || 0),
            observacoes: orcamento.observacoes || '',
            valido_ate: orcamento.validoAte || null
        });
    }

    async purgarExpirados(diasAposVencimento = 30) {
        try {
            const limite = new Date();
            limite.setDate(limite.getDate() - Number(diasAposVencimento || 30));
            const dataLimiteStr = limite.toISOString().slice(0, 10);

            const { error } = await this.cliente
                .from(this.nomeTabela)
                .delete()
                .not('valido_ate', 'is', null)
                .lt('valido_ate', dataLimiteStr);

            if (error) {
                console.warn("Aviso ao limpar orçamentos expirados:", error.message);
            }
        } catch (erro) {
            console.warn("Falha silenciosa ao purgar orçamentos antigos:", erro);
        }
    }
}
