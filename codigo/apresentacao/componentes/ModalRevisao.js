import { prepararItensRevisao, agruparEValidarLote } from '../../casos-de-uso/ProcessadorLoteIA.js';

export class ModalRevisao {
    constructor({ produtos = [], clientes = [], aoConfirmarLote }) {
        this.produtos = produtos;
        this.clientes = clientes;
        this.aoConfirmarLote = aoConfirmarLote;
        this.itensRevisao = [];
        this.proximoIdTemp = 1;
    }

    escaparHtml(texto) {
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    abrirComDados(itensDetectados = [], { produtos = null, clientes = null } = {}) {
        if (Array.isArray(produtos)) this.produtos = produtos;
        if (Array.isArray(clientes)) this.clientes = clientes;

        this.itensRevisao = prepararItensRevisao(itensDetectados, {
            produtos: this.produtos,
            clientes: this.clientes
        });
        this.proximoIdTemp = this.itensRevisao.length + 1;

        this.renderizar();
        document.getElementById('modal-revisao-ia')?.classList.add('aberto');
    }

    sincronizarEdicoesDoDom() {
        const linhas = document.querySelectorAll('#lista-linhas-revisao .cartao-revisao-item');
        if (!linhas.length) return;

        this.itensRevisao = Array.from(linhas).map(linha => {
            const idTemp = Number(linha.getAttribute('data-item-id'));
            const orig = this.itensRevisao.find(i => i.idTemp === idTemp) || {};
            return {
                ...orig,
                idTemp,
                clienteId: linha.querySelector('.sel-cliente')?.value || '',
                produtoId: linha.querySelector('.sel-produto')?.value || '',
                quantidade: Number(linha.querySelector('.input-qtd')?.value || 1),
                pagoNaHora: linha.querySelector('.sel-pagamento')?.value === 'PIX_IMEDIATO'
            };
        });
    }

    renderizar() {
        const modal = document.getElementById('modal-revisao-ia');
        if (!modal) return;

        modal.innerHTML = `
            <div class="janela-modal" style="max-width: 600px;">
                <div class="modal-cabecalho">
                    <h3>🔍 Revisão Humana: Vendas da Folha</h3>
                    <button type="button" class="botao-fechar-modal" id="btn-fechar-revisao">&times;</button>
                </div>
                <p style="font-size: 0.8rem; color: var(--cor-texto-suave); margin-bottom: 10px;">
                    Confira os colegas, chocolates, quantidades e se estava marcado como <strong>PG (Pix)</strong> ou <strong>Fiado</strong> antes de gravar.
                </p>

                <div id="lista-linhas-revisao" style="max-height: 55vh; overflow-y: auto; margin-bottom: 12px;">
                    ${this.itensRevisao.length === 0 ? `
                        <p style="text-align: center; color: var(--cor-perigo); padding: 20px;">
                            Nenhuma anotação detectada. Use "+ Adicionar Linha" se quiser lançar manualmente.
                        </p>
                    ` : this.itensRevisao.map(item => {
                        const ehPix = Boolean(item.pagoNaHora);
                        const borda = ehPix ? '1.5px solid #2E7D32' : '1px solid var(--cor-secundaria-leve)';
                        const fundo = ehPix ? '#F3FBF4' : '#FFFDF9';

                        return `
                            <div class="cartao cartao-revisao-item" style="padding: 10px; margin-bottom: 8px; background: ${fundo}; border: ${borda};" data-item-id="${item.idTemp}">
                                <div style="display: flex; gap: 6px; margin-bottom: 6px;">
                                    <select class="campo-selecao sel-cliente" style="flex: 2; height: 38px; font-size: 0.84rem;">
                                        <option value="">${ehPix ? '🏪 Balcão / Sem cliente (Pix)' : `❓ Quem pegou? (${this.escaparHtml(item.textoOriginalCliente || 'Sem nome')})`}</option>
                                        ${this.clientes.map(c => `
                                            <option value="${c.id}" ${c.id === item.clienteId ? 'selected' : ''}>${this.escaparHtml(c.nome)}</option>
                                        `).join('')}
                                    </select>

                                    <input type="number" class="campo-entrada input-qtd" value="${item.quantidade}" min="1"
                                        style="width: 64px; height: 38px; text-align: center; font-size: 0.85rem;">

                                    <button type="button" class="btn-remover-linha" data-remover-id="${item.idTemp}"
                                        style="background: none; border: none; color: var(--cor-perigo); font-size: 1.2rem; cursor: pointer; padding: 0 4px;">✕</button>
                                </div>

                                <div style="display: flex; gap: 6px;">
                                    <select class="campo-selecao sel-produto" style="flex: 1.8; height: 38px; font-size: 0.84rem;">
                                        <option value="">❓ Qual chocolate? (${this.escaparHtml(item.textoOriginalProduto || 'Não identificado')})</option>
                                        ${this.produtos.map(p => `
                                            <option value="${p.id}" ${p.id === item.produtoId ? 'selected' : ''}>
                                                ${this.escaparHtml(p.nome)} (Est: ${p.obterEstoqueTotal()})
                                            </option>
                                        `).join('')}
                                    </select>

                                    <select class="campo-selecao sel-pagamento" style="flex: 1; height: 38px; font-size: 0.8rem; font-weight: 700;">
                                        <option value="A_PRAZO" ${!ehPix ? 'selected' : ''}>📝 Fiado</option>
                                        <option value="PIX_IMEDIATO" ${ehPix ? 'selected' : ''}>⚡ Pago (PG)</option>
                                    </select>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>

                <button type="button" id="btn-adicionar-linha-revisao" class="botao botao-suave botao-bloco"
                    style="height: 36px; font-size: 0.82rem; margin-bottom: 10px; border: 1px dashed var(--cor-borda);">
                    + Adicionar Linha Manualmente
                </button>

                <div style="display: flex; gap: 8px;">
                    <button type="button" id="btn-cancelar-revisao" class="botao botao-suave" style="flex: 1;">Descartar</button>
                    <button type="button" id="btn-confirmar-lote-revisao" class="botao botao-sucesso" style="flex: 2;">
                        Confirmar e Baixar Tudo
                    </button>
                </div>
            </div>
        `;

        this.vincularEventos();
    }

    vincularEventos() {
        const fechar = () => document.getElementById('modal-revisao-ia')?.classList.remove('aberto');

        document.getElementById('btn-fechar-revisao')?.addEventListener('click', fechar);
        document.getElementById('btn-cancelar-revisao')?.addEventListener('click', fechar);

        document.querySelectorAll('.sel-pagamento').forEach(sel => {
            sel.addEventListener('change', () => {
                this.sincronizarEdicoesDoDom();
                this.renderizar();
            });
        });

        document.getElementById('btn-adicionar-linha-revisao')?.addEventListener('click', () => {
            this.sincronizarEdicoesDoDom();
            this.itensRevisao.push({
                idTemp: this.proximoIdTemp++,
                clienteId: '',
                produtoId: '',
                quantidade: 1,
                pagoNaHora: false,
                textoOriginalCliente: 'Manual',
                textoOriginalProduto: 'Manual'
            });
            this.renderizar();
        });

        document.querySelectorAll('.btn-remover-linha').forEach(btn => {
            btn.addEventListener('click', () => {
                this.sincronizarEdicoesDoDom();
                const id = Number(btn.getAttribute('data-remover-id'));
                this.itensRevisao = this.itensRevisao.filter(i => i.idTemp !== id);
                this.renderizar();
            });
        });

        document.getElementById('btn-confirmar-lote-revisao')?.addEventListener('click', async () => {
            this.sincronizarEdicoesDoDom();

            let vendasAgrupadas;
            try {
                vendasAgrupadas = agruparEValidarLote(this.itensRevisao, this.produtos);
            } catch (erroValidacao) {
                alert(erroValidacao.message);
                return;
            }

            const btnConfirmar = document.getElementById('btn-confirmar-lote-revisao');
            btnConfirmar.disabled = true;
            btnConfirmar.innerText = 'Gravando no Banco...';

            try {
                await this.aoConfirmarLote(vendasAgrupadas, this.itensRevisao.length);
                fechar();
                alert(`🎉 Sucesso! ${vendasAgrupadas.length} venda(s) gravada(s) e estoque baixado.`);
            } catch (erro) {
                alert(`Erro ao gravar lote: ${erro.message}`);
                btnConfirmar.disabled = false;
                btnConfirmar.innerText = 'Confirmar e Baixar Tudo';
            }
        });
    }
}
