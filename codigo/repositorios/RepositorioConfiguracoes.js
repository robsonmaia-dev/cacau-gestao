import { RepositorioBase } from './RepositorioBase.js';

export class RepositorioConfiguracoes extends RepositorioBase {
    constructor() {
        super('configuracoes');
        this.idPadrao = 'principal';
    }

    async obter() {
        const cachePix = localStorage.getItem('cacau_chave_pix') || '';
        const cacheCatalogo = localStorage.getItem('cacau_link_catalogo') || '';
        const cacheFonte = localStorage.getItem('cacau_url_fonte_catalogo') || '';
        const cacheUltimoFechamento = localStorage.getItem('cacau_data_ultimo_fechamento') || '';
        const cacheFechamentoAtual = localStorage.getItem('cacau_data_fechamento_atual') || '';

        try {
            const { data, error } = await this.cliente
                .from(this.nomeTabela)
                .select('*')
                .eq('id', this.idPadrao)
                .maybeSingle();

            if (!error && data) {
                const chavePix = data.chave_pix ?? cachePix;
                const linkCatalogo = data.link_catalogo ?? cacheCatalogo;
                const urlFonteCatalogo = data.url_fonte_catalogo ?? cacheFonte;
                const dataUltimoFechamento = data.data_ultimo_fechamento ?? cacheUltimoFechamento;
                const dataFechamentoAtual = data.data_fechamento_atual ?? cacheFechamentoAtual;

                if (chavePix) localStorage.setItem('cacau_chave_pix', chavePix);
                if (linkCatalogo) localStorage.setItem('cacau_link_catalogo', linkCatalogo);
                if (urlFonteCatalogo) localStorage.setItem('cacau_url_fonte_catalogo', urlFonteCatalogo);
                if (dataUltimoFechamento) localStorage.setItem('cacau_data_ultimo_fechamento', dataUltimoFechamento);
                if (dataFechamentoAtual) localStorage.setItem('cacau_data_fechamento_atual', dataFechamentoAtual);

                return {
                    chavePix,
                    linkCatalogo,
                    urlFonteCatalogo,
                    dataUltimoFechamento,
                    dataFechamentoAtual
                };
            }
        } catch (erro) {
            console.warn("Aviso ao buscar configurações na nuvem (usando cache local):", erro);
        }

        return {
            chavePix: cachePix,
            linkCatalogo: cacheCatalogo,
            urlFonteCatalogo: cacheFonte,
            dataUltimoFechamento: cacheUltimoFechamento,
            dataFechamentoAtual: cacheFechamentoAtual
        };
    }

    async salvarConfiguracoes({
        chavePix,
        linkCatalogo,
        urlFonteCatalogo,
        dataUltimoFechamento,
        dataFechamentoAtual
    }) {
        const dadosAtuais = await this.obter().catch(() => ({
            chavePix: localStorage.getItem('cacau_chave_pix') || '',
            linkCatalogo: localStorage.getItem('cacau_link_catalogo') || '',
            urlFonteCatalogo: localStorage.getItem('cacau_url_fonte_catalogo') || '',
            dataUltimoFechamento: localStorage.getItem('cacau_data_ultimo_fechamento') || '',
            dataFechamentoAtual: localStorage.getItem('cacau_data_fechamento_atual') || ''
        }));

        const pixFinal = chavePix !== undefined ? String(chavePix).trim() : dadosAtuais.chavePix;
        const catalogoFinal = linkCatalogo !== undefined ? String(linkCatalogo).trim() : dadosAtuais.linkCatalogo;
        const fonteFinal = urlFonteCatalogo !== undefined ? String(urlFonteCatalogo).trim() : dadosAtuais.urlFonteCatalogo;
        const ultimoFechamentoFinal = dataUltimoFechamento !== undefined
            ? String(dataUltimoFechamento || '').trim()
            : dadosAtuais.dataUltimoFechamento;
        const fechamentoAtualFinal = dataFechamentoAtual !== undefined
            ? String(dataFechamentoAtual || '').trim()
            : dadosAtuais.dataFechamentoAtual;

        localStorage.setItem('cacau_chave_pix', pixFinal);
        localStorage.setItem('cacau_link_catalogo', catalogoFinal);
        localStorage.setItem('cacau_url_fonte_catalogo', fonteFinal);
        localStorage.setItem('cacau_data_ultimo_fechamento', ultimoFechamentoFinal);
        localStorage.setItem('cacau_data_fechamento_atual', fechamentoAtualFinal);

        try {
            const payload = {
                id: this.idPadrao,
                chave_pix: pixFinal,
                link_catalogo: catalogoFinal,
                url_fonte_catalogo: fonteFinal,
                data_ultimo_fechamento: ultimoFechamentoFinal || null,
                data_fechamento_atual: fechamentoAtualFinal || null,
                atualizado_em: new Date().toISOString()
            };

            const { error } = await this.cliente.from(this.nomeTabela).upsert(payload);

            if (error) {
                const msg = String(error.message || '');
                if (
                    msg.includes('url_fonte_catalogo') ||
                    msg.includes('data_ultimo_fechamento') ||
                    msg.includes('data_fechamento_atual')
                ) {
                    await this.cliente.from(this.nomeTabela).upsert({
                        id: this.idPadrao,
                        chave_pix: pixFinal,
                        link_catalogo: catalogoFinal,
                        atualizado_em: new Date().toISOString()
                    });
                } else {
                    console.warn("Aviso ao salvar configurações no Supabase:", msg);
                }
            }
        } catch (erro) {
            console.warn("Falha ao sincronizar configurações com o Supabase:", erro);
        }

        return {
            chavePix: pixFinal,
            linkCatalogo: catalogoFinal,
            urlFonteCatalogo: fonteFinal,
            dataUltimoFechamento: ultimoFechamentoFinal,
            dataFechamentoAtual: fechamentoAtualFinal
        };
    }
}
