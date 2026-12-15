import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    GerenciadorAmbiente,
    REF_PRODUCAO,
    URL_SUPABASE_PROD,
    CHAVE_ANON_SUPABASE_PROD,
    STORAGE_KEY_AUTH_HML
} from '../codigo/repositorios/GerenciadorAmbiente.js';

function criarStorageFake(inicial = {}) {
    const mapa = new Map(Object.entries(inicial));
    return {
        getItem(k) { return mapa.has(k) ? mapa.get(k) : null; },
        setItem(k, v) { mapa.set(k, String(v)); },
        removeItem(k) { mapa.delete(k); }
    };
}

describe('GerenciadorAmbiente - Chaveamento seguro PROD vs HML', () => {
    it('deve iniciar em PROD por padrao quando nao houver configuracao salva', () => {
        const storage = criarStorageFake();
        const cfg = GerenciadorAmbiente.obterConfiguracaoAtiva(storage);

        assert.equal(cfg.ambiente, 'PROD');
        assert.equal(cfg.ehHomologacao, false);
        assert.equal(cfg.url, URL_SUPABASE_PROD);
        assert.equal(cfg.chave, CHAVE_ANON_SUPABASE_PROD);
        assert.equal(cfg.storageKey, undefined);
    });

    it('deve bloquear ativacao de HML se URL apontar para o projeto de producao ou for invalida', () => {
        const storage = criarStorageFake();

        assert.throws(() => GerenciadorAmbiente.ativarHomologacao({
            url: `https://${REF_PRODUCAO}.supabase.co`,
            chave: 'sb_publishable_12345678901234567890'
        }, storage), /PRODUÇÃO/);

        assert.throws(() => GerenciadorAmbiente.ativarHomologacao({
            url: 'http://projeto-hml.supabase.co',
            chave: 'sb_publishable_12345678901234567890'
        }, storage), /https:\/\//);

        assert.throws(() => GerenciadorAmbiente.ativarHomologacao({
            url: 'https://projeto-hml.supabase.co',
            chave: 'curta'
        }, storage), /Key válida/);
    });

    it('deve ativar HML com storageKey isolada e voltar para PROD preservando credenciais HML', () => {
        const storage = criarStorageFake();

        const hml = GerenciadorAmbiente.ativarHomologacao({
            url: 'https://exemplo-hml.supabase.co/',
            chave: 'sb_publishable_chave_hml_valida_123456'
        }, storage);

        assert.equal(hml.ambiente, 'HML');
        assert.equal(hml.ehHomologacao, true);
        assert.equal(hml.url, 'https://exemplo-hml.supabase.co');
        assert.equal(hml.storageKey, STORAGE_KEY_AUTH_HML);

        GerenciadorAmbiente.voltarParaProducao(storage);
        const prod = GerenciadorAmbiente.obterConfiguracaoAtiva(storage);
        assert.equal(prod.ambiente, 'PROD');
        assert.equal(prod.ehHomologacao, false);
        assert.equal(prod.url, URL_SUPABASE_PROD);

        const hmlSalva = GerenciadorAmbiente.obterConfigHmlSalva(storage);
        assert.equal(hmlSalva.url, 'https://exemplo-hml.supabase.co');
    });

    it('deve cair em PROD se alguem adulterar localStorage com URL de producao no modo HML', () => {
        const storage = criarStorageFake({
            cacau_ambiente_ativo: 'HML',
            cacau_hml_url: `https://${REF_PRODUCAO}.supabase.co`,
            cacau_hml_key: 'sb_publishable_chave_qualquer_123456'
        });

        const cfg = GerenciadorAmbiente.obterConfiguracaoAtiva(storage);
        assert.equal(cfg.ambiente, 'PROD');
        assert.equal(cfg.ehHomologacao, false);
    });
});
