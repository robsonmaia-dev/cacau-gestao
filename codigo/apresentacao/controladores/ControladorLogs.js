import { TelaLogs } from '../telas/TelaLogs.js';
import {
    DestinoLocalStorage,
    detectarResumoAparelho,
    obterApelidoAparelho,
    salvarApelidoAparelho
} from '../../utilitarios/RegistradorLog.js';

function normalizar(texto) {
    return String(texto || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

export class ControladorLogs {
    constructor(repositorioLogs) {
        this.repositorioLogs = repositorioLogs;
        this.destinoLocal = new DestinoLocalStorage({ diasRetencao: 5 });
        this.container = document.getElementById('conteudo-logs');
        this.logs = [];
        this.filtros = {
            termo: '',
            categoria: 'TODAS',
            nivel: 'TODOS'
        };
    }

    async inicializar() {
        await this.atualizarTela();
    }

    mesclarLogsSemDuplicar(logsNuvem = [], logsLocais = []) {
        const mapa = new Map();
        for (const item of [...logsNuvem, ...logsLocais]) {
            if (item && item.id && !mapa.has(item.id)) {
                mapa.set(item.id, item);
            }
        }
        return Array.from(mapa.values())
            .sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));
    }

    async atualizarTela() {
        if (!this.container) return;

        TelaLogs.renderizarEstrutura(this.container, {
            apelidoAparelho: obterApelidoAparelho(),
            resumoAparelho: detectarResumoAparelho(),
            filtros: this.filtros
        });

        this.vincularEventos();

        const logsLocais = this.destinoLocal.filtrarDentroRetencao(this.destinoLocal.obterTodos());
        const avisoEl = document.getElementById('aviso-origem-logs');

        try {
            const logsNuvem = await this.repositorioLogs.obterRecentes(150, 5);
            this.logs = this.mesclarLogsSemDuplicar(logsNuvem, logsLocais);
            if (avisoEl) avisoEl.style.display = 'none';
        } catch (erro) {
            this.logs = logsLocais;
            if (avisoEl) {
                avisoEl.innerText = `Exibindo apenas logs salvos neste aparelho (${erro.message}).`;
                avisoEl.style.display = 'block';
            }
        }

        this.aplicarFiltros();
    }

    aplicarFiltros() {
        const termo = normalizar(this.filtros.termo);

        const filtrados = this.logs.filter(log => {
            if (this.filtros.categoria !== 'TODAS' && log.categoria !== this.filtros.categoria) {
                return false;
            }
            if (this.filtros.nivel !== 'TODOS' && log.nivel !== this.filtros.nivel) {
                return false;
            }
            if (termo) {
                const alvo = normalizar([
                    log.mensagem,
                    log.acao,
                    log.categoria,
                    log.usuario_email,
                    log.aparelho
                ].join(' '));
                if (!alvo.includes(termo)) return false;
            }
            return true;
        });

        TelaLogs.atualizarLista(filtrados);
    }

    vincularEventos() {
        const inputApelido = document.getElementById('campo-apelido-aparelho');
        const btnSalvarApelido = document.getElementById('btn-salvar-apelido-aparelho');
        const previewEl = document.getElementById('logs-preview-aparelho');

        btnSalvarApelido?.addEventListener('click', () => {
            salvarApelidoAparelho(inputApelido?.value || '');
            if (previewEl) previewEl.innerText = detectarResumoAparelho();
            alert('Identificação deste aparelho atualizada!');
        });

        document.getElementById('filtro-busca-logs')?.addEventListener('input', (e) => {
            this.filtros.termo = e.target.value;
            this.aplicarFiltros();
        });

        document.getElementById('filtro-categoria-logs')?.addEventListener('change', (e) => {
            this.filtros.categoria = e.target.value;
            this.aplicarFiltros();
        });

        document.getElementById('filtro-nivel-logs')?.addEventListener('change', (e) => {
            this.filtros.nivel = e.target.value;
            this.aplicarFiltros();
        });

        document.getElementById('btn-atualizar-logs')?.addEventListener('click', async () => {
            await this.atualizarTela();
        });

        document.getElementById('btn-purgar-logs-antigos')?.addEventListener('click', async () => {
            this.destinoLocal.limparAntigos(5);
            await this.repositorioLogs.purgarAntigos(5);
            await this.atualizarTela();
            alert('🧹 Logs com mais de 5 dias removidos!');
        });
    }
}
