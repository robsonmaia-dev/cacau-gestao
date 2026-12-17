export function normalizarTextoBusca(texto) {
    return String(texto || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function extrairTokens(texto) {
    const norm = normalizarTextoBusca(texto);
    return norm ? norm.split(' ').filter(t => t.length >= 2) : [];
}

export function encontrarMelhorCliente(nomeTexto, clientes = []) {
    const busca = normalizarTextoBusca(nomeTexto);
    if (!busca) return null;

    const exato = clientes.find(c => normalizarTextoBusca(c.nome) === busca);
    if (exato) return exato;

    if (busca.length >= 2) {
        const inclusao = clientes.find(c => {
            const nomeNorm = normalizarTextoBusca(c.nome);
            return nomeNorm.includes(busca) || busca.includes(nomeNorm);
        });
        if (inclusao) return inclusao;
    }

    const tokensBusca = extrairTokens(busca);
    if (tokensBusca.length === 0) return null;

    let melhor = null;
    let maiorPontuacao = 0;

    for (const cli of clientes) {
        const tokensCli = extrairTokens(cli.nome);
        if (tokensCli.length === 0) continue;

        let acertos = 0;
        for (const tb of tokensBusca) {
            if (tokensCli.some(tc => tc.startsWith(tb) || tb.startsWith(tc))) {
                acertos += 1;
            }
        }

        const score = acertos / Math.max(tokensBusca.length, tokensCli.length);
        if (acertos > 0 && score > maiorPontuacao && score >= 0.4) {
            maiorPontuacao = score;
            melhor = cli;
        }
    }

    return melhor;
}

export function encontrarMelhorProduto(nomeTexto, produtos = []) {
    const busca = normalizarTextoBusca(nomeTexto);
    if (!busca) return null;

    const exato = produtos.find(p => normalizarTextoBusca(p.nome) === busca);
    if (exato) return exato;

    const tokensBusca = extrairTokens(busca);
    if (tokensBusca.length === 0) return null;

    let melhor = null;
    let melhorPontuacao = 0;

    for (const prod of produtos) {
        const nomeNorm = normalizarTextoBusca(prod.nome);
        const catNorm = normalizarTextoBusca(prod.categoria);
        const tokensProd = extrairTokens(`${nomeNorm} ${catNorm}`);
        const estoque = typeof prod.obterEstoqueTotal === 'function' ? prod.obterEstoqueTotal() : 0;

        let pontos = 0;
        if (nomeNorm.includes(busca)) pontos += 50;

        let tokensComuns = 0;
        for (const tb of tokensBusca) {
            if (tokensProd.some(tp => tp === tb || (tb.length >= 3 && tp.includes(tb)))) {
                tokensComuns += 1;
            }
        }

        if (tokensComuns === 0 && pontos === 0) continue;

        pontos += tokensComuns * 20;
        if (tokensComuns === tokensBusca.length) pontos += 25;
        if (estoque > 0) pontos += 5;

        if (pontos > melhorPontuacao) {
            melhorPontuacao = pontos;
            melhor = prod;
        }
    }

    return melhorPontuacao >= 20 ? melhor : null;
}

export function prepararItensRevisao(itensDetectados = [], { produtos = [], clientes = [] } = {}) {
    return (itensDetectados || []).map((item, index) => {
        const clienteEncontrado = encontrarMelhorCliente(item.nomeCliente, clientes);
        const produtoEncontrado = encontrarMelhorProduto(item.nomeChocolate, produtos);
        const qtd = Math.max(1, Math.round(Number(item.quantidade || 1)));

        return {
            idTemp: index,
            clienteId: clienteEncontrado ? clienteEncontrado.id : '',
            produtoId: produtoEncontrado ? produtoEncontrado.id : '',
            quantidade: isNaN(qtd) ? 1 : qtd,
            pagoNaHora: Boolean(item.pagoNaHora),
            textoOriginalCliente: String(item.nomeCliente || '').trim(),
            textoOriginalProduto: String(item.nomeChocolate || '').trim(),
            setorOriginal: String(item.setor || '').trim()
        };
    });
}

export function agruparEValidarLote(linhas = [], produtos = []) {
    if (!Array.isArray(linhas) || linhas.length === 0) {
        throw new Error('Nenhum item válido para lançar.');
    }

    const mapaProdutos = new Map(produtos.map(p => [p.id, p]));
    const demandaPorProduto = new Map();
    const grupos = new Map();

    for (let i = 0; i < linhas.length; i++) {
        const item = linhas[i];
        const numeroLinha = i + 1;
        const pagoNaHora = Boolean(item.pagoNaHora);
        const clienteId = String(item.clienteId || '').trim() || null;
        const produtoId = String(item.produtoId || '').trim();
        const quantidade = Number(item.quantidade);

        if (!produtoId) {
            throw new Error(`Linha ${numeroLinha}: selecione o chocolate antes de confirmar.`);
        }
        if (!pagoNaHora && !clienteId) {
            throw new Error(`Linha ${numeroLinha}: vendas no fiado exigem selecionar o cliente.`);
        }
        if (isNaN(quantidade) || quantidade <= 0) {
            throw new Error(`Linha ${numeroLinha}: informe uma quantidade válida maior que zero.`);
        }

        const prod = mapaProdutos.get(produtoId);
        if (!prod) {
            throw new Error(`Linha ${numeroLinha}: produto selecionado não encontrado no catálogo.`);
        }

        demandaPorProduto.set(produtoId, (demandaPorProduto.get(produtoId) || 0) + quantidade);

        const tipoPagamento = pagoNaHora ? 'PIX_IMEDIATO' : 'A_PRAZO';
        const chaveGrupo = `${clienteId || 'BALCAO'}::${tipoPagamento}`;

        if (!grupos.has(chaveGrupo)) {
            grupos.set(chaveGrupo, {
                clienteId,
                tipoPagamento,
                itens: []
            });
        }

        const grupo = grupos.get(chaveGrupo);
        const itemExistente = grupo.itens.find(it => it.produtoId === produtoId);
        if (itemExistente) {
            itemExistente.quantidade += quantidade;
        } else {
            grupo.itens.push({ produtoId, quantidade });
        }
    }

    for (const [produtoId, qtdTotal] of demandaPorProduto.entries()) {
        const prod = mapaProdutos.get(produtoId);
        const disponivel = typeof prod.obterEstoqueTotal === 'function' ? prod.obterEstoqueTotal() : 0;
        if (qtdTotal > disponivel) {
            throw new Error(
                `Estoque insuficiente para "${prod.nome}": o lote pede ${qtdTotal} un, mas há apenas ${disponivel} un disponíveis.`
            );
        }
    }

    return Array.from(grupos.values());
}
