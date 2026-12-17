import { CATEGORIAS_LOG, NIVEIS_LOG } from '../../utilitarios/RegistradorLog.js';

export class TelaLogs {
    static escaparHtml(texto) {
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    static formatarDataHora(isoString) {
        if (!isoString) return '-';
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return '-';
        return d.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    }

    static renderizarEstrutura(container, { apelidoAparelho = '', resumoAparelho = '', filtros = {} }) {
        const categorias = Object.values(CATEGORIAS_LOG);
        const niveis = Object.values(NIVEIS_LOG);

        container.innerHTML = `
            <!-- 1. IDENTIFICACAO DO APARELHO -->
            <div class="cartao" style="background: #FAF6F0; padding: 12px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 6px;">
                    <span class="cartao-titulo" style="font-size: 0.92rem;">📱 Identificação deste Aparelho</span>
                </div>
                <div style="font-size: 0.75rem; color: var(--cor-texto-suave); margin-bottom: 8px;">
                    Aparece nos logs como: <strong id="logs-preview-aparelho" style="color: var(--cor-primaria);">${this.escaparHtml(resumoAparelho)}</strong>
                </div>
                <div style="display: flex; gap: 6px;">
                    <input type="text" id="campo-apelido-aparelho" class="campo-entrada"
                        value="${this.escaparHtml(apelidoAparelho)}"
                        placeholder="Ex: Celular Rob, Celular Bia, PC Casa"
                        style="height: 38px; font-size: 0.85rem; background: #FFF; flex: 1;">
                    <button type="button" id="btn-salvar-apelido-aparelho" class="botao botao-primario"
                        style="height: 38px; font-size: 0.8rem; padding: 0 12px;">
                        Salvar
                    </button>
                </div>
            </div>

            <!-- 2. FILTROS & MANUTENCAO (RETENCAO DE 5 DIAS) -->
            <div class="cartao" style="background: #FAF7F5; padding: 12px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 8px;">
                    <span class="cartao-titulo" style="font-size: 0.92rem;">📋 Logs (Últimos 5 dias)</span>
                    <span id="contador-logs-sistema" style="font-size: 0.76rem; font-weight: 700; color: var(--cor-primaria);">0 registro(s)</span>
                </div>

                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <input type="text" id="filtro-busca-logs" class="campo-entrada"
                        value="${this.escaparHtml(filtros.termo || '')}"
                        placeholder="Buscar por mensagem, ação, usuário ou aparelho..."
                        style="height: 38px; font-size: 0.85rem; background: #FFF;">

                    <div style="display: flex; gap: 6px;">
                        <select id="filtro-categoria-logs" class="campo-selecao" style="flex: 1; height: 36px; font-size: 0.78rem; background: #FFF;">
                            <option value="TODAS" ${filtros.categoria === 'TODAS' ? 'selected' : ''}>Todos os Tipos</option>
                            ${categorias.map(cat => `
                                <option value="${cat}" ${filtros.categoria === cat ? 'selected' : ''}>${cat}</option>
                            `).join('')}
                        </select>

                        <select id="filtro-nivel-logs" class="campo-selecao" style="flex: 1; height: 36px; font-size: 0.78rem; background: #FFF;">
                            <option value="TODOS" ${filtros.nivel === 'TODOS' ? 'selected' : ''}>Todos os Níveis</option>
                            ${niveis.map(niv => `
                                <option value="${niv}" ${filtros.nivel === niv ? 'selected' : ''}>${niv}</option>
                            `).join('')}
                        </select>
                    </div>

                    <div style="display: flex; gap: 8px;">
                        <button type="button" id="btn-atualizar-logs" class="botao botao-suave"
                            style="flex: 1; height: 36px; font-size: 0.78rem; border: 1px solid var(--cor-borda);">
                            🔄 Atualizar
                        </button>
                        <button type="button" id="btn-purgar-logs-antigos" class="botao botao-suave"
                            style="flex: 1; height: 36px; font-size: 0.78rem; border: 1px solid var(--cor-borda);">
                            🧹 Limpar &gt; 5 dias
                        </button>
                    </div>
                </div>
            </div>

            <div id="aviso-origem-logs" style="display:none;font-size:0.76rem;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:#FFF4E5;color:#9A3412;border:1px solid #FED7AA;"></div>

            <!-- 3. LISTA DE LOGS -->
            <div id="lista-logs-sistema"></div>
        `;
    }

    static atualizarLista(logs = []) {
        const listaEl = document.getElementById('lista-logs-sistema');
        const contadorEl = document.getElementById('contador-logs-sistema');
        if (!listaEl) return;

        if (contadorEl) {
            contadorEl.innerText = `${logs.length} registro(s)`;
        }

        if (logs.length === 0) {
            listaEl.innerHTML = `
                <div class="cartao" style="text-align: center; padding: 24px; color: var(--cor-texto-suave);">
                    Nenhum log encontrado nos filtros selecionados.
                </div>
            `;
            return;
        }

        const coresNivel = {
            ERRO: 'etiqueta-perigo',
            AVISO: 'etiqueta-alerta',
            INFO: 'etiqueta-sucesso',
            DEBUG: ''
        };

        listaEl.innerHTML = logs.map(log => {
            const classeBadge = coresNivel[log.nivel] || '';
            const detalhesStr = log.detalhes ? JSON.stringify(log.detalhes, null, 2) : '';

            return `
                <div class="cartao" style="padding: 10px 12px; margin-bottom: 8px; border-left: 4px solid ${log.nivel === 'ERRO' ? 'var(--cor-perigo)' : log.nivel === 'AVISO' ? 'var(--cor-alerta)' : 'var(--cor-sucesso)'};">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px;">
                        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                            <span class="etiqueta ${classeBadge}" style="font-size: 0.65rem;">${this.escaparHtml(log.nivel)}</span>
                            <span class="etiqueta" style="font-size: 0.65rem; background: #EFE6DD; color: var(--cor-primaria);">${this.escaparHtml(log.categoria)}</span>
                            <strong style="font-size: 0.78rem; color: var(--cor-primaria);">${this.escaparHtml(log.acao)}</strong>
                        </div>
                        <span style="font-size: 0.7rem; color: var(--cor-texto-suave); white-space: nowrap;">
                            ${this.formatarDataHora(log.criado_em)}
                        </span>
                    </div>

                    <div style="font-size: 0.84rem; color: var(--cor-texto); margin-bottom: 6px;">
                        ${this.escaparHtml(log.mensagem)}
                    </div>

                    <div style="font-size: 0.7rem; color: var(--cor-texto-suave); display: flex; flex-wrap: wrap; gap: 8px;">
                        <span>👤 ${this.escaparHtml(log.usuario_email || 'nao-autenticado')}</span>
                        <span>📱 ${this.escaparHtml(log.aparelho || 'desconhecido')}</span>
                        ${log.versao_app ? `<span>v${this.escaparHtml(log.versao_app)}</span>` : ''}
                        <span>[${this.escaparHtml(log.ambiente || 'PROD')}]</span>
                    </div>

                    ${detalhesStr ? `
                        <details style="margin-top: 6px;">
                            <summary style="font-size: 0.72rem; color: var(--cor-secundaria); font-weight: 700; cursor: pointer;">
                                Ver detalhes
                            </summary>
                            <pre style="margin-top: 4px; padding: 8px; background: #FAF7F5; border: 1px solid var(--cor-borda); border-radius: 6px; font-size: 0.7rem; overflow-x: auto; white-space: pre-wrap;">${this.escaparHtml(detalhesStr)}</pre>
                        </details>
                    ` : ''}
                </div>
            `;
        }).join('');
    }
}
