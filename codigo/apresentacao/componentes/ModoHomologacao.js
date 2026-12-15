import { EH_HOMOLOGACAO, URL_SUPABASE } from '../../repositorios/ConfiguracaoBanco.js';
import { GerenciadorAmbiente } from '../../repositorios/GerenciadorAmbiente.js';
import { popularBancoHomologacao, zerarBancoHomologacao } from '../../repositorios/SementeHomologacao.js';

export class ModoHomologacao {
    static toques = 0;
    static timerReset = null;
    static autenticado = false;

    static inicializarTela() {
        this.renderizarModalConfiguracao();
        this.vincularGatilhoSecretoLogin();

        if (EH_HOMOLOGACAO) {
            this.renderizarBannerHomologacao();
        }
    }

    static habilitarControlesAutenticados() {
        this.autenticado = true;
        if (EH_HOMOLOGACAO) {
            this.renderizarBannerHomologacao();
        }
    }

    static vincularGatilhoSecretoLogin() {
        const gatilho = document.getElementById('versao-app-login');
        if (!gatilho || gatilho.dataset.gatilhoHmlVinculado === '1') return;

        gatilho.dataset.gatilhoHmlVinculado = '1';
        gatilho.style.cursor = 'pointer';
        gatilho.style.userSelect = 'none';

        gatilho.addEventListener('click', () => {
            this.toques += 1;
            clearTimeout(this.timerReset);
            this.timerReset = setTimeout(() => {
                this.toques = 0;
            }, 3000);

            if (this.toques >= 7) {
                this.toques = 0;
                this.abrirModalConfiguracao();
            }
        });
    }

    static renderizarBannerHomologacao() {
        let banner = document.getElementById('banner-ambiente-hml');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'banner-ambiente-hml';
            banner.style.cssText = [
                'position: fixed',
                'top: 0',
                'left: 0',
                'right: 0',
                'min-height: 42px',
                'background: linear-gradient(90deg, #b45309, #d97706)',
                'color: #fff',
                'z-index: 25000',
                'display: flex',
                'flex-wrap: wrap',
                'align-items: center',
                'justify-content: space-between',
                'gap: 6px',
                'padding: 6px 12px',
                'font-size: 0.76rem',
                'font-weight: 700',
                'box-shadow: 0 2px 10px rgba(0,0,0,0.35)'
            ].join(';');
            document.body.prepend(banner);
        }

        const hostCurto = URL_SUPABASE.replace('https://', '').split('.')[0];

        banner.innerHTML = `
            <div style="display:flex;align-items:center;gap:6px;">
                <span>🧪 HOMOLOGAÇÃO</span>
                <span style="background:rgba(0,0,0,0.22);padding:2px 6px;border-radius:10px;font-size:0.68rem;">${hostCurto}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
                ${this.autenticado ? `
                    <button type="button" id="btn-hml-abrir-seed"
                        style="background:#fff;color:#78350f;border:none;border-radius:6px;padding:4px 8px;font-size:0.72rem;font-weight:800;cursor:pointer;">
                        🌱 Zerar / Popular
                    </button>
                ` : ''}
                <button type="button" id="btn-hml-configurar"
                    style="background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.45);border-radius:6px;padding:4px 8px;font-size:0.72rem;font-weight:700;cursor:pointer;">
                    ⚙️
                </button>
                <button type="button" id="btn-hml-voltar-prod"
                    style="background:#1c0e07;color:#f3e5ab;border:1px solid #f3e5ab;border-radius:6px;padding:4px 8px;font-size:0.72rem;font-weight:800;cursor:pointer;">
                    ↩️ Produção
                </button>
            </div>
        `;

        document.body.style.paddingTop = '44px';
        const telaLogin = document.getElementById('tela-login-bloqueio');
        if (telaLogin) telaLogin.style.top = '44px';

        document.getElementById('btn-hml-voltar-prod')?.addEventListener('click', () => {
            GerenciadorAmbiente.voltarParaProducao();
            window.location.reload();
        });

        document.getElementById('btn-hml-configurar')?.addEventListener('click', () => {
            this.abrirModalConfiguracao();
        });

        document.getElementById('btn-hml-abrir-seed')?.addEventListener('click', () => {
            this.abrirModalSeed();
        });
    }

    static renderizarModalConfiguracao() {
        if (document.getElementById('modal-config-hml')) return;

        const modal = document.createElement('div');
        modal.id = 'modal-config-hml';
        modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:30000;align-items:center;justify-content:center;padding:16px;';
        modal.innerHTML = `
            <div style="background:#fff;color:#1f1916;width:100%;max-width:410px;border-radius:14px;padding:20px;box-shadow:0 12px 32px rgba(0,0,0,0.45);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <h3 style="font-size:1.05rem;color:#2c1810;margin:0;">🧪 Ambiente de Testes (HML)</h3>
                    <button type="button" id="btn-fechar-modal-hml" style="background:none;border:none;font-size:1.5rem;cursor:pointer;color:#736760;">&times;</button>
                </div>

                <div style="font-size:0.78rem;padding:8px 10px;border-radius:8px;margin-bottom:12px;background:${EH_HOMOLOGACAO ? '#FEF3C7' : '#F3F4F6'};color:${EH_HOMOLOGACAO ? '#92400E' : '#374151'};font-weight:700;">
                    Ambiente atual: ${EH_HOMOLOGACAO ? '🧪 HOMOLOGAÇÃO (Banco de Testes)' : '🔒 PRODUÇÃO (Banco Real)'}
                </div>

                <div class="grupo-campo">
                    <label class="rotulo-campo" for="input-hml-url">URL do Supabase de Homologação</label>
                    <input type="url" id="input-hml-url" class="campo-entrada" placeholder="https://seu-projeto-hml.supabase.co">
                </div>

                <div class="grupo-campo">
                    <label class="rotulo-campo" for="input-hml-key">Publishable / Anon Key (HML)</label>
                    <input type="text" id="input-hml-key" class="campo-entrada" placeholder="sb_publishable_... ou eyJ...">
                </div>

                <div id="erro-modal-hml" style="display:none;color:#c62828;font-size:0.78rem;margin-bottom:10px;"></div>

                <div style="display:flex;flex-direction:column;gap:8px;">
                    <button type="button" id="btn-ativar-hml-modal" class="botao botao-secundario botao-bloco">
                        🧪 Salvar e Entrar em Homologação
                    </button>
                    ${EH_HOMOLOGACAO ? `
                        <button type="button" id="btn-desativar-hml-modal" class="botao botao-primario botao-bloco">
                            🔒 Voltar para Produção
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('btn-fechar-modal-hml')?.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });

        document.getElementById('btn-ativar-hml-modal')?.addEventListener('click', () => {
            const url = document.getElementById('input-hml-url')?.value || '';
            const chave = document.getElementById('input-hml-key')?.value || '';
            const erroEl = document.getElementById('erro-modal-hml');
            if (erroEl) erroEl.style.display = 'none';

            try {
                GerenciadorAmbiente.ativarHomologacao({ url, chave });
                window.location.reload();
            } catch (erro) {
                if (erroEl) {
                    erroEl.innerText = erro.message;
                    erroEl.style.display = 'block';
                }
            }
        });

        document.getElementById('btn-desativar-hml-modal')?.addEventListener('click', () => {
            GerenciadorAmbiente.voltarParaProducao();
            window.location.reload();
        });
    }

    static abrirModalConfiguracao() {
        const modal = document.getElementById('modal-config-hml');
        if (!modal) return;
        const { url, chave } = GerenciadorAmbiente.obterConfigHmlSalva();
        const inputUrl = document.getElementById('input-hml-url');
        const inputKey = document.getElementById('input-hml-key');
        if (inputUrl) inputUrl.value = url;
        if (inputKey) inputKey.value = chave;
        modal.style.display = 'flex';
    }

    static abrirModalSeed() {
        let modal = document.getElementById('modal-seed-hml');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-seed-hml';
            modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:30000;align-items:center;justify-content:center;padding:16px;';
            modal.innerHTML = `
                <div style="background:#fff;color:#1f1916;width:100%;max-width:400px;border-radius:14px;padding:20px;box-shadow:0 12px 32px rgba(0,0,0,0.45);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                        <h3 style="font-size:1.05rem;color:#2c1810;margin:0;">🌱 Dados do Banco HML</h3>
                        <button type="button" id="btn-fechar-seed-hml" style="background:none;border:none;font-size:1.5rem;cursor:pointer;color:#736760;">&times;</button>
                    </div>
                    <p style="font-size:0.8rem;color:#736760;margin-bottom:14px;">
                        Use apenas no ambiente de testes. Estas ações apagam os registros atuais do banco de <strong>Homologação</strong>.
                    </p>
                    <div style="display:flex;flex-direction:column;gap:10px;">
                        <button type="button" id="btn-executar-popular-hml" class="botao botao-sucesso botao-bloco">
                            🌱 Zerar e Popular Cenário de Teste
                        </button>
                        <button type="button" id="btn-executar-zerar-hml" class="botao botao-perigo botao-bloco">
                            🧹 Zerar Tudo (Banco HML Vazio)
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('btn-fechar-seed-hml')?.addEventListener('click', () => {
                modal.style.display = 'none';
            });
            modal.addEventListener('click', (e) => {
                if (e.target === modal) modal.style.display = 'none';
            });

            document.getElementById('btn-executar-popular-hml')?.addEventListener('click', async (e) => {
                if (!confirm('Deseja apagar os dados de Homologação e inserir o cenário fictício padrão?')) return;
                const btn = e.currentTarget;
                btn.disabled = true;
                btn.innerText = 'Populando banco HML...';
                try {
                    const res = await popularBancoHomologacao();
                    alert(`✅ ${res.mensagem}`);
                    window.location.reload();
                } catch (err) {
                    alert(`Erro: ${err.message}`);
                    btn.disabled = false;
                    btn.innerText = '🌱 Zerar e Popular Cenário de Teste';
                }
            });

            document.getElementById('btn-executar-zerar-hml')?.addEventListener('click', async (e) => {
                if (!confirm('Deseja APAGAR TODOS os dados de vendas, clientes, produtos e lotes em Homologação?')) return;
                const btn = e.currentTarget;
                btn.disabled = true;
                btn.innerText = 'Zerando banco HML...';
                try {
                    const res = await zerarBancoHomologacao();
                    alert(`✅ ${res.mensagem}`);
                    window.location.reload();
                } catch (err) {
                    alert(`Erro: ${err.message}`);
                    btn.disabled = false;
                    btn.innerText = '🧹 Zerar Tudo (Banco HML Vazio)';
                }
            });
        }
        modal.style.display = 'flex';
    }
}
