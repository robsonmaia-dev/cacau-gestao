export class TelaSimulador {
    static formatarMoeda(valor) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor || 0));
    }

    static renderizar(container, {
        carrinho = [],
        clientes = [],
        produtos = [],
        whatsappVendedor = '',
        orcamentosRecentes = [],
        clienteNome = '',
        clienteContato = '',
        validoAte = '',
        observacoes = '',
        tipoDesconto = 'VALOR',
        valorDesconto = 0,
        linkGerado = ''
    }) {
        const subtotal = carrinho.reduce((acc, it) => acc + (it.quantidade * it.precoVenda), 0);
        const custoTotal = carrinho.reduce((acc, it) => acc + (it.quantidade * (it.precoCusto || 0)), 0);

        let descontoMoeda = 0;
        const descNum = Math.max(0, Number(valorDesconto || 0));
        if (subtotal > 0 && descNum > 0) {
            if (tipoDesconto === 'PERCENTUAL') {
                descontoMoeda = (subtotal * Math.min(100, descNum)) / 100;
            } else {
                descontoMoeda = Math.min(subtotal, descNum);
            }
        }

        const totalFinal = Math.max(0, subtotal - descontoMoeda);
        const lucroPrevisto = Math.max(0, totalFinal - custoTotal);
        const margemPercentual = totalFinal > 0 ? ((lucroPrevisto / totalFinal) * 100).toFixed(1) : '0.0';

        container.innerHTML = `
            <!-- 1. PAINEL DO SIMULADOR (VISÃO DO VENDEDOR) -->
            <div class="cartao" style="background: linear-gradient(135deg, #FAF6F0, #F3E5D8); border: 1.5px solid var(--cor-secundaria); padding: 14px; margin-bottom: 12px;">
                <div class="cartao-cabecalho" style="margin-bottom: 8px;">
                    <span class="cartao-titulo" style="font-size: 1rem;">🧾 Simulador de Vendas &amp; Orçamentos</span>
                    <span style="font-size: 0.72rem; background: var(--cor-primaria); color: #FFF; padding: 2px 8px; border-radius: 12px; font-weight: 700;">
                        Livre de Estoque
                    </span>
                </div>
                <p style="font-size: 0.78rem; color: var(--cor-texto-suave); margin-bottom: 10px;">
                    Monte propostas comerciais para encomendas, presentes ou Páscoa/Natal mesmo de produtos com estoque zerado.
                </p>

                <!-- DADOS DO CLIENTE E VALIDADE -->
                <div style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 10px; margin-bottom: 10px;">
                    <div style="display: flex; gap: 8px; margin-bottom: 8px;">
                        <div style="flex: 1.5; position: relative;">
                            <label class="rotulo-campo" style="font-size: 0.74rem; margin-bottom: 2px;">Cliente / Destinatário</label>
                            <input type="text" id="sim-cliente-nome" class="campo-entrada"
                                value="${clienteNome}" placeholder="Ex: Mariana RH ou Empresa XYZ"
                                style="height: 38px; font-size: 0.85rem; background: #FFF;">
                        </div>
                        <div style="flex: 1;">
                            <label class="rotulo-campo" style="font-size: 0.74rem; margin-bottom: 2px;">WhatsApp do Cliente</label>
                            <input type="text" id="sim-cliente-contato" class="campo-entrada"
                                value="${clienteContato}" placeholder="DDD + Número"
                                style="height: 38px; font-size: 0.85rem; background: #FFF;">
                        </div>
                    </div>

                    <div style="display: flex; gap: 8px;">
                        <div style="flex: 1;">
                            <label class="rotulo-campo" style="font-size: 0.74rem; margin-bottom: 2px;">Validade da Proposta</label>
                            <input type="date" id="sim-valido-ate" class="campo-entrada"
                                value="${validoAte}" style="height: 38px; font-size: 0.85rem; background: #FFF;">
                        </div>
                        <div style="flex: 1.5;">
                            <label class="rotulo-campo" style="font-size: 0.74rem; margin-bottom: 2px;">Seu WhatsApp (Recebedor)</label>
                            <input type="text" id="sim-whatsapp-vendedor" class="campo-entrada"
                                value="${whatsappVendedor}" placeholder="Ex: 5541984051401"
                                style="height: 38px; font-size: 0.85rem; background: #FFF;">
                        </div>
                    </div>
                </div>

                <!-- ADICIONAR ITEM NA PROPOSTA -->
                <div style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 10px; margin-bottom: 10px;">
                    <label class="rotulo-campo" style="font-size: 0.78rem; margin-bottom: 4px;">🍫 Adicionar Chocolate ao Orçamento</label>
                    <div style="position: relative; margin-bottom: 8px;">
                        <input type="text" id="sim-busca-produto" class="campo-entrada"
                            placeholder="Buscar chocolate do catálogo ou estoque..." autocomplete="off"
                            style="height: 40px; font-size: 0.88rem; background: #FFF; padding-right: 32px;">
                        <button type="button" id="btn-limpar-sim-busca"
                            style="display: none; position: absolute; right: 8px; top: 10px; background: none; border: none; font-size: 1rem; color: #888; cursor: pointer;">✕</button>
                        <div id="sim-sugestoes-produtos" class="lista-sugestoes-flutuante" style="display: none;"></div>
                    </div>

                    <div style="display: flex; gap: 6px; align-items: flex-end;">
                        <div style="flex: 1;">
                            <label class="rotulo-campo" style="font-size: 0.72rem; margin-bottom: 2px;">Qtd</label>
                            <input type="number" id="sim-item-qtd" class="campo-entrada" value="1" min="1"
                                style="height: 38px; text-align: center; font-weight: bold; background: #FFF;">
                        </div>
                        <div style="flex: 1.3;">
                            <label class="rotulo-campo" style="font-size: 0.72rem; margin-bottom: 2px;">Preço Venda (R$)</label>
                            <input type="number" step="0.01" id="sim-item-preco" class="campo-entrada"
                                placeholder="0,00" style="height: 38px; font-weight: bold; background: #FFF;">
                        </div>
                        <div style="flex: 1.3;">
                            <label class="rotulo-campo" style="font-size: 0.72rem; margin-bottom: 2px;">Custo Unit. (R$)</label>
                            <input type="number" step="0.01" id="sim-item-custo" class="campo-entrada"
                                placeholder="0,00" style="height: 38px; background: #FFF;" title="Visível apenas para você calcular seu lucro">
                        </div>
                        <button type="button" id="btn-adicionar-item-sim" class="botao botao-secundario"
                            style="flex: 1.4; height: 38px; font-size: 0.8rem;">
                            + Inserir
                        </button>
                    </div>
                </div>

                <!-- LISTA DE ITENS DO ORÇAMENTO -->
                <div style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 8px; padding: 8px 12px; margin-bottom: 10px;">
                    <div style="font-size: 0.78rem; font-weight: 700; color: var(--cor-primaria); margin-bottom: 6px;">
                        Itens na Proposta (${carrinho.length}):
                    </div>
                    <div id="sim-lista-carrinho">
                        ${carrinho.length === 0 ? `
                            <p style="text-align: center; color: var(--cor-texto-suave); font-size: 0.8rem; padding: 10px 0;">
                                Nenhum chocolate adicionado ainda.
                            </p>
                        ` : carrinho.map((it, idx) => `
                            <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px dashed var(--cor-borda);">
                                <div>
                                    <div style="font-size: 0.85rem; font-weight: 700;">${it.quantidade}x ${it.nome}</div>
                                    <div style="font-size: 0.72rem; color: var(--cor-texto-suave);">
                                        Venda: ${TelaSimulador.formatarMoeda(it.precoVenda)} un
                                        ${it.precoCusto > 0 ? ` • Custo: ${TelaSimulador.formatarMoeda(it.precoCusto)}` : ''}
                                    </div>
                                </div>
                                <div style="display: flex; align-items: center; gap: 8px;">
                                    <strong style="color: var(--cor-primaria); font-size: 0.88rem;">${TelaSimulador.formatarMoeda(it.quantidade * it.precoVenda)}</strong>
                                    <button type="button" class="btn-remover-item-sim" data-idx="${idx}"
                                        style="background: none; border: none; color: var(--cor-perigo); font-weight: bold; cursor: pointer; padding: 4px;">✕</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <!-- DESCONTO & OBSERVAÇÕES -->
                <div style="display: flex; gap: 8px; margin-bottom: 10px;">
                    <div style="flex: 1.2;">
                        <label class="rotulo-campo" style="font-size: 0.74rem; margin-bottom: 2px;">Desconto Promocional</label>
                        <div style="display: flex; gap: 4px;">
                            <div style="display: flex; border: 1px solid var(--cor-borda); border-radius: 4px; overflow: hidden; background: #FFF;">
                                <button type="button" id="btn-sim-desc-valor"
                                    style="padding: 4px 8px; font-size: 0.75rem; border: none; cursor: pointer; font-weight: 700; ${tipoDesconto === 'VALOR' ? 'background: var(--cor-primaria); color: #FFF;' : 'background: #FFF; color: #555;'}">
                                    R$
                                </button>
                                <button type="button" id="btn-sim-desc-perc"
                                    style="padding: 4px 8px; font-size: 0.75rem; border: none; cursor: pointer; font-weight: 700; ${tipoDesconto === 'PERCENTUAL' ? 'background: var(--cor-primaria); color: #FFF;' : 'background: #FFF; color: #555;'}">
                                    %
                                </button>
                            </div>
                            <input type="number" step="0.01" id="sim-desconto-valor" class="campo-entrada"
                                value="${valorDesconto > 0 ? valorDesconto : ''}" placeholder="0,00"
                                style="height: 36px; font-size: 0.85rem; text-align: right; font-weight: bold; background: #FFF; flex: 1;">
                        </div>
                    </div>
                    <div style="flex: 2;">
                        <label class="rotulo-campo" style="font-size: 0.74rem; margin-bottom: 2px;">Condições / Mensagem ao Cliente</label>
                        <input type="text" id="sim-observacoes" class="campo-entrada"
                            value="${observacoes}" placeholder="Ex: Embalagem para presente inclusa • Pronta entrega"
                            style="height: 36px; font-size: 0.82rem; background: #FFF;">
                    </div>
                </div>

                <!-- PAINEL INTERNO DE LUCRATIVIDADE (SÓ PARA ROB & BIA) -->
                <div style="background: rgba(44, 24, 16, 0.08); border: 1px dashed var(--cor-primaria); border-radius: 8px; padding: 10px; margin-bottom: 12px;">
                    <div style="font-size: 0.72rem; text-transform: uppercase; font-weight: 800; color: var(--cor-primaria); margin-bottom: 4px;">
                        👁️ Raio-X Interno do Pedido (Apenas Vendedor):
                    </div>
                    <div style="display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--cor-texto);">
                        <span>Custo Total: <strong>${TelaSimulador.formatarMoeda(custoTotal)}</strong></span>
                        <span>Desconto: <strong style="color: var(--cor-sucesso);">${TelaSimulador.formatarMoeda(descontoMoeda)}</strong></span>
                        <span>Lucro Previsto: <strong style="color: var(--cor-sucesso);">${TelaSimulador.formatarMoeda(lucroPrevisto)} (${margemPercentual}%)</strong></span>
                    </div>
                </div>

                <!-- TOTAL FINAL & BOTÃO GERAR LINK -->
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding: 8px 12px; background: #FFF; border-radius: 8px; border: 1px solid var(--cor-borda);">
                    <div>
                        <span style="font-size: 0.75rem; color: var(--cor-texto-suave);">Valor para o Cliente:</span>
                        ${descontoMoeda > 0 ? `<div style="font-size: 0.72rem; text-decoration: line-through; color: #888;">De ${TelaSimulador.formatarMoeda(subtotal)}</div>` : ''}
                    </div>
                    <div style="font-size: 1.45rem; font-weight: 900; color: var(--cor-primaria);">
                        ${TelaSimulador.formatarMoeda(totalFinal)}
                    </div>
                </div>

                <button type="button" id="btn-gerar-link-orcamento" class="botao botao-primario botao-bloco"
                    style="height: 48px; font-size: 0.95rem;" ${carrinho.length === 0 ? 'disabled' : ''}>
                    🔗 Gerar Link do Orçamento (Formato Profissional)
                </button>
            </div>

            <!-- MODAL / CARD DE SUCESSO DO LINK GERADO -->
            <div id="card-sucesso-orcamento" class="cartao" style="display: ${linkGerado ? 'block' : 'none'}; background: #E8F5E9; border: 1.5px solid #2E7D32; padding: 14px; margin-bottom: 14px;">
                <div style="font-weight: 800; color: #2E7D32; font-size: 0.92rem; margin-bottom: 6px;">
                    🎉 Proposta Comercial Pronta!
                </div>
                <p style="font-size: 0.8rem; color: #1B5E20; margin-bottom: 10px;">
                    Envie o link abaixo para o cliente abrir no celular ou computador e confirmar com 1 toque no WhatsApp:
                </p>
                <div style="display: flex; gap: 6px; margin-bottom: 10px;">
                    <input type="text" id="campo-link-orcamento-gerado" class="campo-entrada"
                        value="${linkGerado}" readonly style="height: 42px; font-size: 0.8rem; background: #FFF; flex: 1;">
                    <button type="button" id="btn-copiar-link-orcamento" class="botao botao-sucesso" style="height: 42px; font-size: 0.85rem; padding: 0 14px;">
                        📋 Copiar
                    </button>
                    <a id="link-abrir-orcamento" href="${linkGerado}" target="_blank" class="botao botao-suave"
                        style="height: 42px; font-size: 0.85rem; padding: 0 12px; border: 1px solid var(--cor-borda);">
                        👁️ Abrir
                    </a>
                </div>
            </div>

            <!-- 2. HISTÓRICO DE ORÇAMENTOS GERADOS (COM EXCLUSÃO E LIMPEZA) -->
            <div class="cartao">
                <div class="cartao-cabecalho">
                    <span class="cartao-titulo" style="font-size: 0.92rem;">📜 Propostas Recentes Salvas na Nuvem</span>
                    <button type="button" id="btn-purgar-orcamentos-expirados" class="botao botao-suave"
                        style="height: 32px; font-size: 0.72rem; padding: 0 10px; border: 1px solid var(--cor-borda);"
                        title="Remove cotações expiradas há mais de 30 dias">
                        🧹 Limpar Expirados (>30d)
                    </button>
                </div>

                <div class="lista-linhas" id="lista-orcamentos-salvos">
                    ${orcamentosRecentes.length === 0 ? `
                        <p style="text-align: center; color: var(--cor-texto-suave); font-size: 0.8rem; padding: 16px 0;">
                            Nenhum orçamento salvo ainda.
                        </p>
                    ` : orcamentosRecentes.map(orc => {
                        const hoje = new Date().toISOString().slice(0, 10);
                        const expirado = orc.valido_ate && orc.valido_ate < hoje;
                        const link = `${window.location.origin}${window.location.pathname.replace('index.html', '').replace('indice.html', '')}orcamento.html?id=${orc.id}`;
                        return `
                            <div class="item-linha" style="align-items: center; padding: 10px 0;">
                                <div style="flex: 1; padding-right: 8px;">
                                    <div style="font-weight: 700; font-size: 0.88rem;">
                                        #${orc.numero || ''} • ${orc.cliente_nome || 'Cliente sem nome'}
                                    </div>
                                    <div style="font-size: 0.72rem; color: var(--cor-texto-suave);">
                                        Total: <strong style="color: var(--cor-primaria);">${TelaSimulador.formatarMoeda(orc.total)}</strong>
                                        ${orc.valido_ate ? ` • Validade: ${orc.valido_ate.split('-').reverse().join('/')}` : ''}
                                        ${expirado ? ' • <span style="color: var(--cor-perigo); font-weight: bold;">Expirado</span>' : ' • <span style="color: var(--cor-sucesso);">Válido</span>'}
                                    </div>
                                </div>
                                <div style="display: flex; gap: 6px;">
                                    <button type="button" class="btn-copiar-link-lista" data-link="${link}"
                                        style="background: #FFF; border: 1px solid var(--cor-borda); border-radius: 4px; padding: 6px 10px; font-size: 0.75rem; cursor: pointer;">
                                        📋 Link
                                    </button>
                                    <a href="${link}" target="_blank"
                                        style="background: #FAF7F5; border: 1px solid var(--cor-borda); border-radius: 4px; padding: 6px 10px; font-size: 0.75rem; text-decoration: none; color: var(--cor-primaria);" title="Abrir">
                                        👁️
                                    </a>
                                    <button type="button" class="btn-excluir-orcamento" data-id="${orc.id}"
                                        style="background: #FFF0F0; border: 1px solid #FFCDD2; border-radius: 4px; padding: 6px 10px; font-size: 0.75rem; color: var(--cor-perigo); cursor: pointer;" title="Excluir">
                                        🗑️
                                    </button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }
}
