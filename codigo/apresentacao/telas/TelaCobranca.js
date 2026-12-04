import { formatarDataBR } from '../../casos-de-uso/CalculadoraCobranca.js';

export class TelaCobranca {
    static formatarMoeda(valor) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);
    }

    static renderizarEstrutura(container, {
        totalFechamento = 0,
        totalGeral = 0,
        totalDevedoresFechamento = 0,
        qtdApenasPosFechamento = 0,
        chavePix = '',
        linkCatalogo = '',
        inicioPeriodo = '',
        dataUltimoFechamento = '',
        dataFechamentoAtual = '',
        filtros = {}
    }) {
        const textoInicio = inicioPeriodo
            ? formatarDataBR(inicioPeriodo)
            : 'Início do histórico';
        const textoFechamento = dataFechamentoAtual
            ? formatarDataBR(dataFechamentoAtual)
            : 'Hoje';

        container.innerHTML = `
            <!-- Card de Configuração do Pix, Catálogo e Fechamento -->
            <div class="cartao" style="background-color: #FAF6F0; padding: 12px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 6px;">
                    <span class="cartao-titulo" style="font-size: 0.9rem;">⚙️ Dados da Cobrança</span>
                </div>

                <!-- Período e Data de Fechamento -->
                <div style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 10px; margin-bottom: 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 0.78rem;">
                        <span style="color: var(--cor-texto-suave);">📅 Período detalhado:</span>
                        <strong style="color: var(--cor-primaria);">${textoInicio} até ${textoFechamento}</strong>
                    </div>

                    <div style="display: flex; gap: 8px; align-items: flex-end;">
                        <div style="flex: 1;">
                            <label class="rotulo-campo" for="campo-data-fechamento" style="font-size: 0.74rem; margin-bottom: 2px;">
                                Data de Fechamento (corte)
                            </label>
                            <input type="date" id="campo-data-fechamento" class="campo-entrada"
                                value="${dataFechamentoAtual || ''}"
                                style="height: 38px; font-size: 0.85rem; background: #FFF;">
                        </div>
                        <button type="button" id="btn-encerrar-fechamento" class="botao botao-primario"
                            style="height: 38px; font-size: 0.78rem; padding: 0 12px;"
                            title="Salva esta data como último fechamento encerrado para o próximo mês não encavalar">
                            🔒 Encerrar Mês
                        </button>
                    </div>
                    <div style="font-size: 0.7rem; color: var(--cor-texto-suave); margin-top: 5px;">
                        ${dataUltimoFechamento
                            ? `Último fechamento encerrado no banco: <strong>${formatarDataBR(dataUltimoFechamento)}</strong>.`
                            : 'Nenhum fechamento anterior encerrado ainda.'}
                    </div>
                </div>

                <div class="grupo-campo" style="margin-bottom: 8px;">
                    <label class="rotulo-campo" style="font-size: 0.75rem; margin-bottom: 2px;">Sua Chave Pix</label>
                    <input type="text" id="campo-chave-pix" class="campo-entrada" value="${chavePix}" placeholder="Ex: seu-pix@email.com" style="height: 38px; font-size: 0.85rem; background: #FFF;">
                </div>
                <div class="grupo-campo" style="margin-bottom: 0;">
                    <label class="rotulo-campo" style="font-size: 0.75rem; margin-bottom: 2px;">Link do Catálogo (Google Drive / Revista)</label>
                    <input type="text" id="campo-link-catalogo" class="campo-entrada" value="${linkCatalogo}" placeholder="Ex: https://..." style="height: 38px; font-size: 0.85rem; background: #FFF;">
                </div>
            </div>

            <!-- Resumo Financeiro a Receber -->
            <div class="card-metrica" style="margin-bottom: 12px; padding: 10px;">
                <div class="metrica-rotulo">Total do Fechamento (até ${textoFechamento})</div>
                <div class="metrica-valor negativo" style="font-size: 1.4rem;">${this.formatarMoeda(totalFechamento)}</div>
                <div style="font-size: 0.75rem; color: var(--cor-texto-suave); margin-top: 2px;">
                    ${totalDevedoresFechamento} cliente(s) com débito até o fechamento
                    ${totalGeral > totalFechamento ? `<br><span style="color: var(--cor-primaria);">Total geral na carteira (com pós-fechamento): <strong>${this.formatarMoeda(totalGeral)}</strong></span>` : ''}
                    ${qtdApenasPosFechamento > 0 ? `<br><span>(${qtdApenasPosFechamento} cliente(s) só possuem compras após ${textoFechamento})</span>` : ''}
                </div>
            </div>

            <!-- PAINEL DE FILTROS DA COBRANÇA -->
            <div class="cartao" style="background: #FAF7F5; padding: 12px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 8px;">
                    <span class="cartao-titulo" style="font-size: 0.95rem;">🔍 Filtros de Cobrança</span>
                    <span id="contador-faturas-cobranca" style="font-size: 0.78rem; font-weight: 700; color: var(--cor-primaria);">
                        ${totalDevedoresFechamento} fatura(s)
                    </span>
                </div>

                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <div style="position: relative;">
                        <input type="text" id="filtro-busca-cobranca" class="campo-entrada"
                            placeholder="Buscar cliente por nome, setor ou contato..."
                            value="${filtros.termo || ''}" style="height: 40px; font-size: 0.88rem; background:#FFF; padding-right: 32px;">
                        <button type="button" id="btn-limpar-busca-cobranca"
                            style="display: ${filtros.termo ? 'block' : 'none'}; position: absolute; right: 8px; top: 9px; background: none; border: none; font-size: 1.1rem; color: #888; cursor: pointer;">✕</button>
                    </div>

                    <div style="display: flex; gap: 8px;">
                        <select id="filtro-canal-cobranca" class="campo-selecao" style="flex: 1; height: 38px; font-size: 0.8rem; background:#FFF;">
                            <option value="TODOS" ${filtros.canal === 'TODOS' ? 'selected' : ''}>Todos os Canais</option>
                            <option value="TEAMS" ${filtros.canal === 'TEAMS' ? 'selected' : ''}>🟣 Teams</option>
                            <option value="WHATSAPP" ${filtros.canal === 'WHATSAPP' ? 'selected' : ''}>🟢 WhatsApp</option>
                        </select>

                        <select id="filtro-ordem-cobranca" class="campo-selecao" style="flex: 1.2; height: 38px; font-size: 0.8rem; background:#FFF;">
                            <option value="MAIOR_VALOR" ${filtros.ordem === 'MAIOR_VALOR' ? 'selected' : ''}>Maior Dívida ⬇</option>
                            <option value="MENOR_VALOR" ${filtros.ordem === 'MENOR_VALOR' ? 'selected' : ''}>Menor Dívida ⬆</option>
                            <option value="NOME" ${filtros.ordem === 'NOME' ? 'selected' : ''}>Nome (A-Z)</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- CONTAINER DINÂMICO PARA AS FATURAS -->
            <div class="cartao">
                <div class="lista-linhas" id="lista-faturas-cobranca"></div>
            </div>

            <!-- MODAL: BAIXAR PAGAMENTO -->
            <div id="modal-pagamento-cobranca" class="fundo-modal">
                <div class="janela-modal">
                    <div class="modal-cabecalho">
                        <h3 id="titulo-modal-pagamento">Registrar Pagamento</h3>
                        <button class="botao-fechar-modal" data-fechar="modal-pagamento-cobranca">&times;</button>
                    </div>
                    <form id="form-pagamento-cobranca">
                        <input type="hidden" id="pagamento-cliente-id">
                        <div class="grupo-campo">
                            <label class="rotulo-campo">Valor Pago (R$)</label>
                            <input type="number" step="0.01" id="pagamento-valor" class="campo-entrada" required>
                            <span style="font-size: 0.75rem; color: var(--cor-texto-suave);">Pode ser total ou parcial.</span>
                        </div>
                        <div class="grupo-campo">
                            <label class="rotulo-campo">Forma de Pagamento</label>
                            <select id="pagamento-metodo" class="campo-selecao">
                                <option value="PIX">Pix</option>
                                <option value="DINHEIRO">Dinheiro</option>
                            </select>
                        </div>
                        <button type="submit" id="btn-confirmar-baixa-pix" class="botao botao-sucesso botao-bloco">Confirmar Baixa do Pagamento</button>
                    </form>
                </div>
            </div>

            <!-- MODAL: PRÉVIA DA COBRANÇA + QR CODE PIX -->
            <div id="modal-preview-cobranca" class="fundo-modal">
                <div class="janela-modal" style="max-width: 460px;">
                    <div class="modal-cabecalho">
                        <h3 id="titulo-modal-preview-cobranca">Cobrança &amp; QR Code</h3>
                        <button class="botao-fechar-modal" data-fechar="modal-preview-cobranca">&times;</button>
                    </div>

                    <div id="preview-cobranca-qr-box" style="text-align: center; background: #FAF6F0; border: 1px solid var(--cor-secundaria); border-radius: 10px; padding: 12px; margin-bottom: 12px;">
                        <img id="preview-cobranca-qr-img" alt="QR Code Pix"
                            style="width: 210px; height: 210px; margin: 0 auto 8px auto; display: block; border-radius: 8px; border: 2px solid var(--cor-borda); background: #FFF; padding: 6px;" />
                        <div style="display: flex; gap: 8px; justify-content: center;">
                            <button type="button" id="btn-copiar-so-qr-preview" class="botao botao-suave"
                                style="height: 36px; font-size: 0.78rem; border: 1px solid var(--cor-borda);">
                                🖼️ Copiar Só QR (Imagem)
                            </button>
                            <button type="button" id="btn-copiar-tudo-preview" class="botao botao-secundario"
                                style="height: 36px; font-size: 0.78rem;">
                                📋 Copiar Texto + QR
                            </button>
                        </div>
                    </div>

                    <div id="preview-cobranca-mensagem"
                        style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 10px; font-size: 0.8rem; max-height: 220px; overflow-y: auto; white-space: pre-wrap; margin-bottom: 10px;"></div>
                </div>
            </div>
        `;
    }

    static atualizarLista(itensFiltrados = []) {
        const containerLista = document.getElementById('lista-faturas-cobranca');
        const contador = document.getElementById('contador-faturas-cobranca');
        if (!containerLista) return;

        const totalFiltrado = itensFiltrados.reduce((soma, item) => soma + Number(item.resumo.totalACobrarFechamento || 0), 0);

        if (contador) {
            contador.innerText = `${itensFiltrados.length} fatura(s) • Total: ${this.formatarMoeda(totalFiltrado)}`;
        }

        if (itensFiltrados.length === 0) {
            containerLista.innerHTML = `
                <p style="text-align: center; color: var(--cor-sucesso); padding: 24px 0; font-weight: bold;">
                    🎉 Nenhuma fatura pendente para este fechamento!
                </p>
            `;
            return;
        }

        containerLista.innerHTML = itensFiltrados.map(({ cliente: cli, resumo }) => `
            <div class="item-linha" style="flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px 0;">
                <div style="display: flex; justify-content: space-between; width: 100%;">
                    <div>
                        <div class="item-info-principal" style="font-size: 0.95rem;">👤 ${cli.nome}</div>
                        <div class="item-info-secundaria">
                            Canal: <strong>${cli.canalPreferencial === 'WHATSAPP' ? '🟢 WhatsApp' : '🟣 Teams'}</strong> (${cli.contato})
                        </div>
                        ${resumo.saldoAnteriorEmAberto > 0 ? `
                            <div class="item-info-secundaria" style="color: var(--cor-perigo);">
                                • Saldo anterior em aberto: <strong>${this.formatarMoeda(resumo.saldoAnteriorEmAberto)}</strong>
                            </div>
                        ` : ''}
                        ${resumo.totalPixImediatoPeriodo > 0 ? `
                            <div class="item-info-secundaria" style="color: var(--cor-sucesso);">
                                • ⚡ Pago na hora no período (Pix): <strong>${this.formatarMoeda(resumo.totalPixImediatoPeriodo)}</strong>
                            </div>
                        ` : ''}
                        ${resumo.saldoPosFechamento > 0 ? `
                            <div class="item-info-secundaria" style="color: var(--cor-alerta);">
                                • + ${this.formatarMoeda(resumo.saldoPosFechamento)} após fechamento (próx. mês)
                            </div>
                        ` : ''}
                    </div>
                    <div style="text-align: right;">
                        <span class="etiqueta etiqueta-perigo" style="font-size: 0.88rem; padding: 4px 8px;">
                            ${this.formatarMoeda(resumo.totalACobrarFechamento)}
                        </span>
                    </div>
                </div>

                <div style="display: flex; gap: 6px; width: 100%; margin-top: 4px;">
                    <button class="botao botao-secundario btn-gerar-cobranca" data-cliente-id="${cli.id}" style="flex: 2; height: 38px; font-size: 0.8rem;">
                        ${cli.canalPreferencial === 'WHATSAPP' ? '📲 Abrir WhatsApp' : '📋 Copiar Mensagem + QR Code'}
                    </button>
                    <button class="botao botao-suave btn-preview-cobranca" data-cliente-id="${cli.id}"
                        style="height: 38px; padding: 0 10px; font-size: 0.8rem; border: 1px solid var(--cor-borda);"
                        title="Visualizar mensagem e QR Code">
                        🖼️ QR
                    </button>
                    <button class="botao botao-sucesso btn-quitar-debito" data-cliente-id="${cli.id}" data-cliente-nome="${cli.nome}" data-saldo="${resumo.totalACobrarFechamento}" style="flex: 1; height: 38px; font-size: 0.8rem;">
                        💰 Baixar Pix
                    </button>
                </div>
            </div>
        `).join('');
    }
}
