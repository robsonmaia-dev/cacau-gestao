import { RepositorioBase } from './RepositorioBase.js';

export class RepositorioLogs extends RepositorioBase {
    constructor() {
        super('logs_sistema');
    }

    async salvarLog(registro) {
        try {
            const { error } = await this.cliente
                .from(this.nomeTabela)
                .insert({
                    id: registro.id,
                    criado_em: registro.criado_em,
                    ambiente: registro.ambiente,
                    nivel: registro.nivel,
                    categoria: registro.categoria,
                    acao: registro.acao,
                    mensagem: registro.mensagem,
                    detalhes: registro.detalhes,
                    usuario_email: registro.usuario_email,
                    aparelho: registro.aparelho,
                    versao_app: registro.versao_app
                });

            if (error) {
                console.warn('Aviso ao gravar log no Supabase:', error.message);
                return false;
            }
            return true;
        } catch (err) {
            console.warn('Falha silenciosa ao gravar log na nuvem:', err?.message || err);
            return false;
        }
    }

    async obterRecentes(limite = 150, dias = 5) {
        const dataLimite = new Date();
        dataLimite.setDate(dataLimite.getDate() - Number(dias || 5));

        const { data, error } = await this.cliente
            .from(this.nomeTabela)
            .select('*')
            .gte('criado_em', dataLimite.toISOString())
            .order('criado_em', { ascending: false })
            .limit(limite);

        if (error) {
            throw new Error(`Falha ao buscar logs: ${error.message}`);
        }

        return data || [];
    }

    async purgarAntigos(diasRetencao = 5) {
        try {
            const limite = new Date();
            limite.setDate(limite.getDate() - Number(diasRetencao || 5));

            const { error } = await this.cliente
                .from(this.nomeTabela)
                .delete()
                .lt('criado_em', limite.toISOString());

            if (error) {
                console.warn('Aviso ao limpar logs antigos:', error.message);
                return false;
            }
            return true;
        } catch (erro) {
            console.warn('Falha silenciosa ao purgar logs antigos:', erro);
            return false;
        }
    }
}

export class DestinoSupabaseLogs {
    constructor(repositorioLogs) {
        this.repositorioLogs = repositorioLogs;
    }

    async gravar(registro) {
        if (!registro.usuario_email || registro.usuario_email === 'nao-autenticado') {
            return;
        }
        await this.repositorioLogs.salvarLog(registro);
    }
}
