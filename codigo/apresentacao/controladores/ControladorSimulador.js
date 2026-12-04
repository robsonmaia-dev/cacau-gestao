import { TelaSimulador } from '../telas/TelaSimulador.js';

function normalizar(texto) {
    return (texto || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

export class ControladorSimulador {
    constructor(repositorioProdutos, repositorioClientes, repositorioConfiguracoes, repositorioOrcamentos) {
        this.repositorioProdutos = repositorioProdutos;
        this.repositorioClientes = repositorioClientes;
        this.repositorioConfiguracoes = repositorioConfiguracoes;
        this.repositorioOrcamentos = repositorioOrcamentos;
        this.container = document.getElementById('conteudo-simulador');

        this.carrinho = [];
        this.produtos = [];
        this.clientes = [];
        this.orcamentosRecentes = [];

        this.clienteNome = '';
        this.clienteContato = '';
        this.observacoes = 'Embalagem para presente inclusa • Pronta entrega';
        this.tipoDesconto = 'VALOR';
        this.valorDesconto = 0;
        this.whatsappVendedor = localStorage.getItem('cacau_whatsapp_vendas') || '5541984051401';

        const dataValidadePadrao = new Date();
        dataValidadePadrao.setDate(dataValidadePadrao.getDate() + 3);
        this.validoAte = dataValidadePadrao.toISOString().slice(0, 10);

        this.linkGerado = '';
    }

    async inicializar() {
        await this.atualizarTela();
    }

    async atualizarTela() {
        if (!this.container) return;

        try {
            const [produtos, clientes, orcamentos, config] = await Promise.all([
                this.repositorioProdutos.obterTodosComLotes(),
                this.repositorioClientes.obterTodosComHistorico(),
                this.repositorioOrcamentos.obterTodosOrdenados(),
                this.repositorioConfiguracoes ? this.repositorioConfiguracoes.obter() : Promise.resolve({})
            ]);

            this.produtos = produtos;
            this.clientes = clientes;
            this.orcamentosRecentes = orcamentos || [];

            const whatsCache = localStorage.getItem('cacau_whatsapp_vendas');
            if (whatsCache) {
                this.whatsappVendedor = whatsCache;
            }

            TelaSimulador.renderizar(this.container, {
                carrinho: this.carrinho,
                clientes: this.clientes,
                produtos: this.produtos,
                whatsappVendedor: this.whatsappVendedor,
                orcamentosRecentes: this.orcamentosRecentes,
                clienteNome: this.clienteNome,
                clienteContato: this.clienteContato,
                validoAte: this.validoAte,
                observacoes: this.observacoes,
                tipoDesconto: this.tipoDesconto,
                valorDesconto: this.valorDesconto,
                linkGerado: this.linkGerado
            });

            this.vincularEventos();
        } catch (erro) {
            this.container.innerHTML = `<p style="color: var(--cor-perigo); text-align: center;">Erro ao carregar simulador: ${erro.message}</p>`;
        }
    }

    vincularEventos() {
        const inputBusca = document.getElementById('sim-busca-produto');
        const btnLimparBusca = document.getElementById('btn-limpar-sim-busca');
        const divSugestoes = document.getElementById('sim-sugestoes-produtos');
        const inputQtd = document.getElementById('sim-item-qtd');
        const inputPreco = document.getElementById('sim-item-preco');
        const inputCusto = document.getElementById('sim-item-custo');
        const btnAdicionar = document.getElementById('btn-adicionar-item-sim');

        const inputCliente = document.getElementById('sim-cliente-nome');
        const inputContato = document.getElementById('sim-cliente-contato');
        const inputValidade = document.getElementById('sim-valido-ate');
        const inputWhats = document.getElementById('sim-whatsapp-vendedor');
        const inputObs = document.getElementById('sim-observacoes');
        const inputDesc = document.getElementById('sim-desconto-valor');
        const btnDescValor = document.getElementById('btn-sim-desc-valor');
        const btnDescPerc = document.getElementById('btn-sim-desc-perc');
        const btnGerarLink = document.getElementById('btn-gerar-link-orcamento');
        const btnCopiarLink = document.getElementById('btn-copiar-link-orcamento');
        const btnPurgar = document.getElementById('btn-purgar-orcamentos-expirados');

        inputCliente?.addEventListener('input', (e) => { this.clienteNome = e.target.value; });
        inputContato?.addEventListener('input', (e) => { this.clienteContato = e.target.value; });
        inputValidade?.addEventListener('change', (e) => { this.validoAte = e.target.value; });
        inputWhats?.addEventListener('change', (e) => {
            const limpo = e.target.value.replace(/\D/g, '');
            if (limpo) {
                this.whatsappVendedor = limpo.startsWith('55') ? limpo : `55${limpo}`;
                localStorage.setItem('cacau_whatsapp_vendas', this.whatsappVendedor);
            }
        });
        inputObs?.addEventListener('input', (e) => { this.observacoes = e.target.value; });

        btnDescValor?.addEventListener('click', () => {
            this.tipoDesconto = 'VALOR';
            this.atualizarTela();
        });
        btnDescPerc?.addEventListener('click', () => {
            this.tipoDesconto = 'PERCENTUAL';
            this.atualizarTela();
        });
        inputDesc?.addEventListener('input', (e) => {
            this.valorDesconto = Number(e.target.value || 0);
            this.atualizarTela();
        });

        // Autocomplete inteligente de produtos
        let itemSelecionado = null;
        inputBusca?.addEventListener('input', (e) => {
            const termo = normalizar(e.target.value);
            if (!termo) {
                divSugestoes.style.display = 'none';
                if (btnLimparBusca) btnLimparBusca.style.display = 'none';
                return;
            }
            if (btnLimparBusca) btnLimparBusca.style.display = 'block';

            const pontuar = (p) => {
                const n = normalizar(p.nome);
                const c = normalizar(p.categoria);
                let pts = 0;
                if (n.startsWith(termo)) pts += 100;
                else if (n.includes(termo)) pts += 60;
                if (c.startsWith(termo)) pts += 40;
                else if (c.includes(termo)) pts += 20;
                return pts;
            };

            const filtrados = this.produtos
                .map(p => ({ prod: p, pts: pontuar(p) }))
                .filter(x => x.pts > 0)
                .sort((a, b) => b.pts - a.pts)
                .slice(0, 20)
                .map(x => x.prod);

            if (filtrados.length === 0) {
                divSugestoes.innerHTML = `
                    <div style="padding: 10px; font-size: 0.8rem; color: var(--cor-texto-suave);">
                        Pressione <strong>+ Inserir</strong> para adicionar como item avulso personalizado.
                    </div>
                `;
                divSugestoes.style.display = 'block';
                return;
            }

            divSugestoes.innerHTML = filtrados.map((p, idx) => `
                <div class="item-sugestao" data-pid="${p.id}" style="padding: 8px 12px; cursor: pointer; border-bottom: 1px solid var(--cor-borda);">
                    <div style="font-weight: 700; font-size: 0.85rem;">${p.nome}</div>
                    <div style="font-size: 0.72rem; color: var(--cor-texto-suave);">
                        Venda: <strong>${TelaSimulador.formatarMoeda(p.precoVenda)}</strong>
                        • Custo: ${TelaSimulador.formatarMoeda(p.calcularCustoMedioAtual())}
                        • Estoque atual: ${p.obterEstoqueTotal()} un
                    </div>
                </div>
            `).join('');
            divSugestoes.style.display = 'block';

            divSugestoes.querySelectorAll('.item-sugestao').forEach(el => {
                el.addEventListener('click', () => {
                    const pid = el.getAttribute('data-pid');
                    const p = this.produtos.find(x => x.id === pid);
                    if (p) {
                        itemSelecionado = p;
                        inputBusca.value = p.nome;
                        inputPreco.value = Number(p.precoVenda || 0).toFixed(2);
                        inputCusto.value = Number(p.calcularCustoMedioAtual() || 0).toFixed(2);
                        divSugestoes.style.display = 'none';
                        inputQtd.focus();
                        inputQtd.select();
                    }
                });
            });
        });

        btnLimparBusca?.addEventListener('click', () => {
            itemSelecionado = null;
            inputBusca.value = '';
            inputPreco.value = '';
            inputCusto.value = '';
            btnLimparBusca.style.display = 'none';
            divSugestoes.style.display = 'none';
            inputBusca.focus();
        });

        btnAdicionar?.addEventListener('click', () => {
            const nomeDigitado = (inputBusca?.value || '').trim();
            const qtd = Number(inputQtd?.value || 1);
            const preco = Number(inputPreco?.value || 0);
            const custo = Number(inputCusto?.value || 0);

            if (!nomeDigitado) return alert("Digite o nome do chocolate ou produto.");
            if (qtd <= 0) return alert("A quantidade deve ser de no mínimo 1.");
            if (preco <= 0) return alert("Informe o preço de venda da proposta.");

            this.carrinho.push({
                produtoId: itemSelecionado ? itemSelecionado.id : null,
                nome: nomeDigitado,
                quantidade: qtd,
                precoVenda: preco,
                precoCusto: custo
            });

            itemSelecionado = null;
            inputBusca.value = '';
            inputPreco.value = '';
            inputCusto.value = '';
            inputQtd.value = '1';
            divSugestoes.style.display = 'none';
            this.atualizarTela();
        });

        document.querySelectorAll('.btn-remover-item-sim').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = Number(btn.getAttribute('data-idx'));
                this.carrinho.splice(idx, 1);
                this.atualizarTela();
            });
        });

        btnGerarLink?.addEventListener('click', async () => {
            if (this.carrinho.length === 0) return alert("Adicione chocolates à proposta.");

            const subtotal = this.carrinho.reduce((acc, it) => acc + (it.quantidade * it.precoVenda), 0);
            let descontoMoeda = 0;
            const descNum = Math.max(0, Number(this.valorDesconto || 0));
            if (subtotal > 0 && descNum > 0) {
                if (this.tipoDesconto === 'PERCENTUAL') {
                    descontoMoeda = (subtotal * Math.min(100, descNum)) / 100;
                } else {
                    descontoMoeda = Math.min(subtotal, descNum);
                }
            }
            const totalFinal = Math.max(0, subtotal - descontoMoeda);

            btnGerarLink.disabled = true;
            btnGerarLink.innerText = "Gravando na nuvem...";

            try {
                const orcamentoSalvo = await this.repositorioOrcamentos.salvarOrcamento({
                    clienteNome: this.clienteNome.trim(),
                    clienteContato: this.clienteContato.trim(),
                    whatsappVendedor: this.whatsappVendedor.trim(),
                    itens: this.carrinho,
                    subtotal: Number(subtotal.toFixed(2)),
                    desconto: Number(descontoMoeda.toFixed(2)),
                    total: Number(totalFinal.toFixed(2)),
                    observacoes: this.observacoes.trim(),
                    validoAte: this.validoAte || null
                });

                const urlBase = window.location.origin + window.location.pathname.replace('index.html', '').replace('indice.html', '');
                this.linkGerado = `${urlBase}orcamento.html?id=${orcamentoSalvo.id}`;

                try {
                    await navigator.clipboard.writeText(this.linkGerado);
                    alert("🎉 Orçamento gerado com sucesso!\nO link já foi copiado para a sua área de transferência.");
                } catch (_) {
                    alert("🎉 Orçamento gerado com sucesso!");
                }

                await this.atualizarTela();
            } catch (erro) {
                alert(`Erro ao gerar orçamento: ${erro.message}`);
            } finally {
                btnGerarLink.disabled = false;
                btnGerarLink.innerText = "🔗 Gerar Link do Orçamento (Formato Profissional)";
            }
        });

        btnCopiarLink?.addEventListener('click', async () => {
            if (!this.linkGerado) return;
            try {
                await navigator.clipboard.writeText(this.linkGerado);
                btnCopiarLink.innerText = "✅ Copiado!";
                setTimeout(() => { btnCopiarLink.innerText = "📋 Copiar"; }, 2000);
            } catch (_) {
                prompt("Copie o link abaixo:", this.linkGerado);
            }
        });

        document.querySelectorAll('.btn-copiar-link-lista').forEach(b => {
            b.addEventListener('click', async () => {
                const link = b.getAttribute('data-link');
                try {
                    await navigator.clipboard.writeText(link);
                    b.innerText = "✅ Copiado!";
                    setTimeout(() => { b.innerText = "📋 Link"; }, 2000);
                } catch (_) {
                    prompt("Copie o link:", link);
                }
            });
        });

        document.querySelectorAll('.btn-excluir-orcamento').forEach(b => {
            b.addEventListener('click', async () => {
                const id = b.getAttribute('data-id');
                if (confirm("Excluir este orçamento da nuvem? O link deixará de funcionar.")) {
                    try {
                        await this.repositorioOrcamentos.remover(id);
                        await this.atualizarTela();
                    } catch (err) {
                        alert(`Erro ao excluir: ${err.message}`);
                    }
                }
            });
        });

        btnPurgar?.addEventListener('click', async () => {
            if (confirm("Deseja apagar todos os orçamentos que venceram há mais de 30 dias para limpar o banco?")) {
                btnPurgar.disabled = true;
                btnPurgar.innerText = "Limpando...";
                await this.repositorioOrcamentos.purgarExpirados(30);
                await this.atualizarTela();
                alert("🧹 Faxina concluída no banco de dados!");
            }
        });
    }
}
