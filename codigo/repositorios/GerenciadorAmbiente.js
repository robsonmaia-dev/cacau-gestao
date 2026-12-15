export const REF_PRODUCAO = 'bvqyiccynvgndugxayzh';
export const URL_SUPABASE_PROD = 'https://bvqyiccynvgndugxayzh.supabase.co';
export const CHAVE_ANON_SUPABASE_PROD = 'sb_publishable_31sF_uP_iTuYo3XRHnfqEA_bFQrg3XB';

export const CHAVE_AMBIENTE_ATIVO = 'cacau_ambiente_ativo';
export const CHAVE_HML_URL = 'cacau_hml_url';
export const CHAVE_HML_KEY = 'cacau_hml_key';
export const STORAGE_KEY_AUTH_HML = 'sb-cacau-hml-auth-token';

export class GerenciadorAmbiente {
    static obterStorageSeguro(storage = null) {
        if (storage) return storage;
        try {
            return globalThis.localStorage || null;
        } catch (_) {
            return null;
        }
    }

    static validarConfigHml(url, chave) {
        const urlLimpa = String(url || '').trim().replace(/\/+$/, '');
        const chaveLimpa = String(chave || '').trim();

        if (!urlLimpa) {
            throw new Error('Informe a URL do projeto Supabase de Homologação.');
        }
        if (!urlLimpa.startsWith('https://') || !urlLimpa.includes('.supabase.co')) {
            throw new Error('A URL de Homologação deve começar com https:// e apontar para .supabase.co.');
        }
        if (urlLimpa.includes(REF_PRODUCAO)) {
            throw new Error('BLOQUEADO: A URL informada pertence ao banco de PRODUÇÃO!');
        }
        if (!chaveLimpa || chaveLimpa.length < 20) {
            throw new Error('Informe a Publishable / Anon Key válida do projeto de Homologação.');
        }

        return { url: urlLimpa, chave: chaveLimpa };
    }

    static obterConfigHmlSalva(storage = null) {
        const st = this.obterStorageSeguro(storage);
        if (!st) return { url: '', chave: '' };
        return {
            url: String(st.getItem(CHAVE_HML_URL) || '').trim(),
            chave: String(st.getItem(CHAVE_HML_KEY) || '').trim()
        };
    }

    static obterConfiguracaoAtiva(storage = null) {
        const st = this.obterStorageSeguro(storage);
        if (st) {
            const ambiente = st.getItem(CHAVE_AMBIENTE_ATIVO);
            const { url, chave } = this.obterConfigHmlSalva(st);

            if (ambiente === 'HML' && url && chave && !url.includes(REF_PRODUCAO)) {
                return {
                    ambiente: 'HML',
                    ehHomologacao: true,
                    url,
                    chave,
                    storageKey: STORAGE_KEY_AUTH_HML
                };
            }
        }

        return {
            ambiente: 'PROD',
            ehHomologacao: false,
            url: URL_SUPABASE_PROD,
            chave: CHAVE_ANON_SUPABASE_PROD,
            storageKey: undefined
        };
    }

    static ativarHomologacao({ url, chave }, storage = null) {
        const st = this.obterStorageSeguro(storage);
        if (!st) throw new Error('localStorage indisponível neste ambiente.');

        const validada = this.validarConfigHml(url, chave);
        st.setItem(CHAVE_HML_URL, validada.url);
        st.setItem(CHAVE_HML_KEY, validada.chave);
        st.setItem(CHAVE_AMBIENTE_ATIVO, 'HML');

        return this.obterConfiguracaoAtiva(st);
    }

    static voltarParaProducao(storage = null) {
        const st = this.obterStorageSeguro(storage);
        if (!st) return;
        st.setItem(CHAVE_AMBIENTE_ATIVO, 'PROD');
    }
}
