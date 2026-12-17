import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    RegistradorLog,
    DestinoMemoria,
    DestinoLocalStorage,
    NIVEIS_LOG,
    CATEGORIAS_LOG,
    sanitizarDetalhes,
    detectarResumoAparelho,
    salvarApelidoAparelho
} from '../codigo/utilitarios/RegistradorLog.js';

function criarStorageFake(inicial = {}) {
    const mapa = new Map(Object.entries(inicial));
    return {
        getItem(k) { return mapa.has(k) ? mapa.get(k) : null; },
        setItem(k, v) { mapa.set(k, String(v)); },
        removeItem(k) { mapa.delete(k); }
    };
}

describe('RegistradorLog - Classificacao, Contexto e Seguranca', () => {
    it('deve registrar logs separados por categoria e nivel com contexto de usuario e aparelho', async () => {
        const memoria = new DestinoMemoria();
        const logger = new RegistradorLog({
            destinos: [memoria],
            registrarDebug: false,
            obterContexto: () => ({
                ambiente: 'HML',
                versaoApp: '26.2.0',
                usuarioEmail: 'robson@exemplo.com',
                aparelho: 'Celular Rob (Android • Chrome)'
            })
        });

        await logger.info(CATEGORIAS_LOG.VENDA, 'REGISTRAR_VENDA', 'Venda concluida', { valorTotal: 15.5 });
        await logger.erro(CATEGORIAS_LOG.IA_FOLHA, 'PROCESSAR_IMAGEM', new Error('Falha na rede'));
        const debugIgnorado = await logger.debug(CATEGORIAS_LOG.SISTEMA, 'TRACE', 'So em debug');

        assert.equal(debugIgnorado, null);

        const itens = memoria.obterTodos();
        assert.equal(itens.length, 2);
        assert.equal(itens[0].nivel, NIVEIS_LOG.ERRO);
        assert.equal(itens[0].categoria, CATEGORIAS_LOG.IA_FOLHA);
        assert.equal(itens[0].mensagem, 'Falha na rede');
        assert.equal(itens[1].categoria, CATEGORIAS_LOG.VENDA);
        assert.equal(itens[1].usuario_email, 'robson@exemplo.com');
        assert.equal(itens[1].aparelho, 'Celular Rob (Android • Chrome)');
        assert.equal(itens[1].ambiente, 'HML');
    });

    it('deve sanitizar fotos em base64 e segredos sem remover chavePix ou metadados seguros', () => {
        const fotoGigante = 'data:image/jpeg;base64,' + 'A'.repeat(4000);
        const resultado = sanitizarDetalhes({
            chaveApi: 'AIzaSySegredo123',
            senha: '123',
            chavePix: '41984051401',
            imagemBase64: 'B'.repeat(5000),
            anexo: fotoGigante,
            tamanhoComprimidoKb: 280
        });

        assert.equal(resultado.chaveApi, '[REDIGIDO]');
        assert.equal(resultado.senha, '[REDIGIDO]');
        assert.equal(resultado.chavePix, '41984051401');
        assert.match(resultado.imagemBase64, /^\[IMAGEM_OMITIDA/);
        assert.match(resultado.anexo, /^\[IMAGEM_OMITIDA/);
        assert.equal(resultado.tamanhoComprimidoKb, 280);
    });

    it('nao deve falhar se um dos destinos lancar erro ao gravar', async () => {
        const memoria = new DestinoMemoria();
        const destinoQuebrado = {
            async gravar() {
                throw new Error('Banco offline');
            }
        };

        const logger = new RegistradorLog({
            destinos: [destinoQuebrado, memoria]
        });

        const reg = await logger.aviso(CATEGORIAS_LOG.CADASTRO, 'SALVAR_CLIENTE', 'Aviso qualquer');
        assert.ok(reg);
        assert.equal(memoria.obterTodos().length, 1);
    });
});

describe('RegistradorLog - Aparelho e Retencao de 5 dias no LocalStorage', () => {
    it('deve detectar SO/navegador e respeitar apelido salvo no aparelho', () => {
        const storage = criarStorageFake();
        const nav = { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile' };

        const semApelido = detectarResumoAparelho(nav, storage);
        assert.match(semApelido, /^Android • Chrome \(#[a-z0-9]{6}\)$/);

        salvarApelidoAparelho('Celular Bia', storage);
        const comApelido = detectarResumoAparelho(nav, storage);
        assert.equal(comApelido, 'Celular Bia (Android • Chrome)');
    });

    it('deve remover automaticamente logs com mais de 5 dias no DestinoLocalStorage', async () => {
        const storage = criarStorageFake();
        const antigo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString();
        const recente = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();

        storage.setItem('cacau_logs_teste', JSON.stringify([
            { id: '1', criado_em: antigo, mensagem: 'velho' },
            { id: '2', criado_em: recente, mensagem: 'novo' }
        ]));

        const destino = new DestinoLocalStorage({
            chaveStorage: 'cacau_logs_teste',
            diasRetencao: 5,
            storage
        });

        await destino.gravar({
            id: '3',
            criado_em: new Date().toISOString(),
            mensagem: 'atual'
        });

        const salvos = destino.obterTodos();
        assert.deepEqual(salvos.map(s => s.id), ['3', '2']);
    });
});
