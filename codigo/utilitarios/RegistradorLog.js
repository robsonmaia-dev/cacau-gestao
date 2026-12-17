export const NIVEIS_LOG = Object.freeze({
    DEBUG: 'DEBUG',
    INFO: 'INFO',
    AVISO: 'AVISO',
    ERRO: 'ERRO'
});

export const CATEGORIAS_LOG = Object.freeze({
    ERRO: 'ERRO',
    IA_FOLHA: 'IA_FOLHA',
    VENDA: 'VENDA',
    CADASTRO: 'CADASTRO',
    PAGAMENTO: 'PAGAMENTO',
    PERDA: 'PERDA',
    COBRANCA: 'COBRANCA',
    SISTEMA: 'SISTEMA'
});

const CHAVE_STORAGE_LOGS = 'cacau_logs_locais';
const CHAVE_APARELHO_ID = 'cacau_aparelho_id';
const CHAVE_APARELHO_APELIDO = 'cacau_aparelho_apelido';

const CHAVES_SENSIVEIS = [
    'chaveapi',
    'api_key',
    'apikey',
    'x-goog-api-key',
    'senha',
    'password',
    'token',
    'secret',
    'authorization',
    'cookie'
];

const CHAVES_IMAGEM = [
    'base64',
    'imagembase64',
    'dataurl',
    'fotobase64'
];

function obterStorageSeguro(storage = null) {
    if (storage) return storage;
    try {
        return globalThis.localStorage || null;
    } catch (_) {
        return null;
    }
}

export function obterApelidoAparelho(storage = null) {
    const st = obterStorageSeguro(storage);
    if (!st) return '';
    return String(st.getItem(CHAVE_APARELHO_APELIDO) || '').trim();
}

export function salvarApelidoAparelho(apelido, storage = null) {
    const st = obterStorageSeguro(storage);
    if (!st) return '';
    const limpo = String(apelido || '').trim().slice(0, 40);
    if (limpo) {
        st.setItem(CHAVE_APARELHO_APELIDO, limpo);
    } else {
        st.removeItem(CHAVE_APARELHO_APELIDO);
    }
    return limpo;
}

export function obterOuGerarIdAparelho(storage = null) {
    const st = obterStorageSeguro(storage);
    if (!st) return 'local';

    let id = String(st.getItem(CHAVE_APARELHO_ID) || '').trim();
    if (!id) {
        const bruto = (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function')
            ? globalThis.crypto.randomUUID()
            : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
        id = bruto.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toLowerCase();
        st.setItem(CHAVE_APARELHO_ID, id);
    }
    return id;
}

export function detectarResumoAparelho(navigatorObj = null, storage = null) {
    const nav = navigatorObj || (typeof navigator !== 'undefined' ? navigator : null);
    const ua = String(nav?.userAgent || '');

    let sistema = 'Desconhecido';
    if (/Android/i.test(ua)) sistema = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) sistema = 'iOS';
    else if (/Windows/i.test(ua)) sistema = 'Windows';
    else if (/Linux/i.test(ua)) sistema = 'Linux';
    else if (/Mac OS X|Macintosh/i.test(ua)) sistema = 'Mac';

    let navegador = 'Navegador';
    if (/Edg\//i.test(ua)) navegador = 'Edge';
    else if (/Firefox\//i.test(ua)) navegador = 'Firefox';
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) navegador = 'Chrome';
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) navegador = 'Safari';

    const base = `${sistema} • ${navegador}`;
    const apelido = obterApelidoAparelho(storage);
    if (apelido) {
        return `${apelido} (${base})`;
    }

    const idCurto = obterOuGerarIdAparelho(storage);
    return `${base} (#${idCurto})`;
}

function pareceBase64Imagem(texto) {
    if (typeof texto !== 'string') return false;
    if (texto.startsWith('data:image/')) return true;
    if (texto.length > 1000 && /^[A-Za-z0-9+/=]+$/.test(texto.slice(0, 200))) {
        return true;
    }
    return false;
}

export function sanitizarDetalhes(valor, profundidade = 0) {
    if (valor === null || valor === undefined) return valor;

    if (valor instanceof Error) {
        return {
            nomeErro: valor.name || 'Error',
            mensagemErro: String(valor.message || 'Erro desconhecido').slice(0, 500)
        };
    }

    if (typeof valor === 'string') {
        if (pareceBase64Imagem(valor)) {
            const kb = Math.max(1, Math.round((valor.length * 0.75) / 1024));
            return `[IMAGEM_OMITIDA ~${kb} KB]`;
        }
        return valor.length > 1000 ? `${valor.slice(0, 1000)}... [truncado]` : valor;
    }

    if (typeof valor === 'number' || typeof valor === 'boolean') {
        return valor;
    }

    if (profundidade >= 4) {
        return '[NIVEL_MAXIMO]';
    }

    if (Array.isArray(valor)) {
        return valor.slice(0, 30).map(item => sanitizarDetalhes(item, profundidade + 1));
    }

    if (typeof valor === 'object') {
        const limpo = {};
        for (const [chave, val] of Object.entries(valor)) {
            const chaveLower = chave.toLowerCase();

            if (CHAVES_IMAGEM.some(k => chaveLower.includes(k))) {
                const tamanhoKb = typeof val === 'string'
                    ? Math.max(1, Math.round((val.length * 0.75) / 1024))
                    : 0;
                limpo[chave] = tamanhoKb > 0 ? `[IMAGEM_OMITIDA ~${tamanhoKb} KB]` : '[IMAGEM_OMITIDA]';
                continue;
            }

            if (CHAVES_SENSIVEIS.some(k => chaveLower.includes(k))) {
                limpo[chave] = '[REDIGIDO]';
                continue;
            }

            limpo[chave] = sanitizarDetalhes(val, profundidade + 1);
        }
        return limpo;
    }

    return String(valor);
}

export class DestinoMemoria {
    constructor(limite = 200) {
        this.limite = limite;
        this.itens = [];
    }

    async gravar(registro) {
        this.itens.unshift(registro);
        if (this.itens.length > this.limite) {
            this.itens.length = this.limite;
        }
    }

    obterTodos() {
        return [...this.itens];
    }

    limpar() {
        this.itens = [];
    }
}

export class DestinoConsole {
    async gravar(registro) {
        const prefixo = `[${registro.ambiente}][${registro.nivel}][${registro.categoria}][${registro.acao}]`;
        const meta = `(${registro.usuario_email || 'nao-autenticado'} | ${registro.aparelho || 'aparelho'})`;

        if (registro.nivel === NIVEIS_LOG.ERRO) {
            console.error(prefixo, registro.mensagem, meta, registro.detalhes || '');
        } else if (registro.nivel === NIVEIS_LOG.AVISO) {
            console.warn(prefixo, registro.mensagem, meta, registro.detalhes || '');
        } else {
            console.log(prefixo, registro.mensagem, meta, registro.detalhes || '');
        }
    }
}

export class DestinoLocalStorage {
    constructor({ chaveStorage = CHAVE_STORAGE_LOGS, limite = 120, diasRetencao = 5, storage = null } = {}) {
        this.chaveStorage = chaveStorage;
        this.limite = limite;
        this.diasRetencao = diasRetencao;
        this.storage = storage;
    }

    obterTodos() {
        const st = obterStorageSeguro(this.storage);
        if (!st) return [];
        try {
            const lista = JSON.parse(st.getItem(this.chaveStorage) || '[]');
            return Array.isArray(lista) ? lista : [];
        } catch (_) {
            return [];
        }
    }

    filtrarDentroRetencao(lista, referenciaAgora = new Date()) {
        const limiteMs = referenciaAgora.getTime() - (this.diasRetencao * 24 * 60 * 60 * 1000);
        return (lista || []).filter(item => {
            const t = new Date(item.criado_em || 0).getTime();
            return !isNaN(t) && t >= limiteMs;
        });
    }

    async gravar(registro) {
        const st = obterStorageSeguro(this.storage);
        if (!st) return;

        const atuais = this.filtrarDentroRetencao(this.obterTodos());
        atuais.unshift(registro);
        if (atuais.length > this.limite) {
            atuais.length = this.limite;
        }
        st.setItem(this.chaveStorage, JSON.stringify(atuais));
    }

    limparAntigos(dias = this.diasRetencao) {
        const st = obterStorageSeguro(this.storage);
        if (!st) return;
        const diasOrig = this.diasRetencao;
        this.diasRetencao = dias;
        const filtrados = this.filtrarDentroRetencao(this.obterTodos());
        this.diasRetencao = diasOrig;
        st.setItem(this.chaveStorage, JSON.stringify(filtrados));
    }
}

export class RegistradorLog {
    constructor({ destinos = [], obterContexto = () => ({}), registrarDebug = false } = {}) {
        this.destinos = destinos;
        this.obterContexto = obterContexto;
        this.registrarDebug = registrarDebug;
    }

    configurar({ destinos, obterContexto, registrarDebug }) {
        if (Array.isArray(destinos)) this.destinos = destinos;
        if (typeof obterContexto === 'function') this.obterContexto = obterContexto;
        if (typeof registrarDebug === 'boolean') this.registrarDebug = registrarDebug;
    }

    criarRegistro({ nivel, categoria, acao, mensagem, detalhes = null }) {
        let contexto = {};
        try {
            contexto = this.obterContexto() || {};
        } catch (_) {
            contexto = {};
        }

        const id = (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function')
            ? globalThis.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

        return {
            id,
            criado_em: new Date().toISOString(),
            ambiente: String(contexto.ambiente || 'PROD'),
            nivel: String(nivel || NIVEIS_LOG.INFO).toUpperCase(),
            categoria: String(categoria || CATEGORIAS_LOG.SISTEMA).toUpperCase(),
            acao: String(acao || 'EVENTO').toUpperCase(),
            mensagem: String(mensagem || '').slice(0, 500),
            detalhes: detalhes !== null && detalhes !== undefined ? sanitizarDetalhes(detalhes) : null,
            usuario_email: String(contexto.usuarioEmail || 'nao-autenticado'),
            aparelho: String(contexto.aparelho || 'desconhecido'),
            versao_app: String(contexto.versaoApp || '')
        };
    }

    async registrar({ nivel, categoria, acao, mensagem, detalhes = null }) {
        const nivelNorm = String(nivel || NIVEIS_LOG.INFO).toUpperCase();
        if (nivelNorm === NIVEIS_LOG.DEBUG && !this.registrarDebug) {
            return null;
        }

        const registro = this.criarRegistro({
            nivel: nivelNorm,
            categoria,
            acao,
            mensagem,
            detalhes
        });

        await Promise.all(this.destinos.map(async (destino) => {
            try {
                await destino.gravar(registro);
            } catch (_) {
                // Destino de log nunca pode interromper o fluxo principal do sistema
            }
        }));

        return registro;
    }

    debug(categoria, acao, mensagem, detalhes = null) {
        return this.registrar({ nivel: NIVEIS_LOG.DEBUG, categoria, acao, mensagem, detalhes });
    }

    info(categoria, acao, mensagem, detalhes = null) {
        return this.registrar({ nivel: NIVEIS_LOG.INFO, categoria, acao, mensagem, detalhes });
    }

    aviso(categoria, acao, mensagem, detalhes = null) {
        return this.registrar({ nivel: NIVEIS_LOG.AVISO, categoria, acao, mensagem, detalhes });
    }

    erro(categoria, acao, erroOuMensagem, detalhes = null) {
        let mensagem = '';
        let detalhesMesclados = detalhes && typeof detalhes === 'object' ? { ...detalhes } : {};

        if (erroOuMensagem instanceof Error) {
            mensagem = erroOuMensagem.message || 'Erro inesperado';
            detalhesMesclados.erro = sanitizarDetalhes(erroOuMensagem);
        } else {
            mensagem = String(erroOuMensagem || 'Erro inesperado');
            if (detalhes !== null && detalhes !== undefined && typeof detalhes !== 'object') {
                detalhesMesclados = { info: detalhes };
            }
        }

        const temDetalhes = Object.keys(detalhesMesclados).length > 0;
        return this.registrar({
            nivel: NIVEIS_LOG.ERRO,
            categoria: categoria || CATEGORIAS_LOG.ERRO,
            acao,
            mensagem,
            detalhes: temDetalhes ? detalhesMesclados : null
        });
    }
}

export const logSistema = new RegistradorLog({
    destinos: [new DestinoConsole(), new DestinoLocalStorage()]
});
