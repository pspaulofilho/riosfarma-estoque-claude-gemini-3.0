/* RIOSFARMA — Reconhecimento de cabeçalhos e mapeamento de colunas.
 * Aceita variações de maiúsculas, espaços e acentos. Nunca confunde "ENDEREÇO DE LINHA" com o endereço do pulmão
 * nem "Vencimento_Detalhe" com a validade. No cadastro fixo, END = flowrack e END FIXO = endereço do pulmão. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const { norm } = RF.util;

  const STOCK_FIELDS = [
    { key: 'codigo', label: 'Código do produto', required: true, syn: ['codigoproduto', 'codproduto', 'codigo', 'cod', 'codprod', 'produto', 'sku', 'coditem', 'codigodoproduto'] },
    { key: 'descricao', label: 'Descrição', syn: ['descricaoproduto', 'descricao', 'desc', 'nomeproduto', 'nome', 'descricaodoproduto'] },
    { key: 'fornecedor', label: 'Fornecedor / laboratório', syn: ['fornecedor', 'laboratorio', 'fabricante', 'lab', 'laboratoriofornecedor'] },
    { key: 'endereco', label: 'Endereço do pulmão', required: true, syn: ['endereco', 'enderecopulmao', 'enderecodopulmao', 'end', 'localizacao', 'local', 'posicao', 'enderecoestoque'] },
    { key: 'estoque', label: 'Estoque (quantidade)', required: true, syn: ['estoque', 'quantidade', 'qtd', 'qtde', 'saldo', 'somadeestoque', 'qtdestoque', 'estoqueatual', 'quant'] },
    { key: 'lote', label: 'Lote', syn: ['lote', 'numerolote', 'nlote', 'nrlote', 'numerodolote'] },
    { key: 'validade', label: 'Validade', syn: ['validadelote', 'validade', 'vencimento', 'datavalidade', 'dtvalidade', 'val', 'datavencimento', 'validadedolote'] },
    { key: 'sequencia', label: 'Sequência', syn: ['sequencia', 'seq', 'sequenciaatual'] },
    { key: 'classificacao', label: 'Setor / classificação (PULMAO, FLOWRACK…)', syn: ['classificacao', 'setor', 'area', 'tipoendereco', 'zona'] },
    { key: 'grupo', label: 'Grupo / controlado', syn: ['grupo', 'controlado', 'controlados', 'grupoproduto', 'tipoproduto', 'categoria'] },
  ];

  const FIXED_FIELDS = [
    { key: 'codigo', label: 'COD — código do produto', required: true, syn: ['cod', 'codigo', 'codigoproduto', 'codproduto', 'produto', 'codigodoproduto'] },
    { key: 'descricao', label: 'DESCRIÇÃO — nome do produto', syn: ['descricao', 'descricaoproduto', 'descricaodoproduto', 'desc', 'nome', 'nomeproduto'] },
    { key: 'flowrack', label: 'END — endereço do flowrack', syn: ['end', 'enderecoflowrack', 'flowrack', 'endflowrack', 'enderecodeflowrack', 'enderecodoflowrack'] },
    { key: 'endereco', label: 'END FIXO — endereço fixo do pulmão', required: true, syn: ['endfixo', 'enderecofixo', 'enderecopulmao', 'fixo', 'enderecofixopulmao', 'enderecofixodopulmao', 'endfixopulmao'] },
    { key: 'obs', label: 'Observação', syn: ['obs', 'observacao', 'observacoes'] },
  ];

  /** Cabeçalhos que nunca devem ser associados automaticamente. */
  const NEVER = ['enderecodelinha', 'enderecolinha', 'motivosegregado', 'motivo', 'vencimentodetalhe', 'estoquesn', 'esteira', 'rua', 'secao', 'nivel'];

  function mapHeader(headerRow, fields) {
    const map = {};
    const normed = headerRow.map((h) => norm(h));
    for (const f of fields) {
      let best = -1, bestRank = Infinity;
      normed.forEach((h, idx) => {
        if (!h || NEVER.includes(h)) return;
        if (Object.values(map).includes(idx)) return;
        const rank = f.syn.indexOf(h);
        if (rank >= 0 && rank < bestRank) { best = idx; bestRank = rank; }
      });
      if (best >= 0) map[f.key] = best;
    }
    return map;
  }

  /** Procura a melhor linha de cabeçalho entre as primeiras linhas de cada aba. */
  function detect(sheets, fields) {
    let best = null;
    for (let s = 0; s < sheets.length; s++) {
      const text = sheets[s].text;
      const lim = Math.min(text.length, 40);
      for (let r = 0; r < lim; r++) {
        const map = mapHeader(text[r] || [], fields);
        const n = Object.keys(map).length;
        const req = fields.filter((f) => f.required).filter((f) => map[f.key] != null).length;
        const score = n + req * 2;
        if (n >= 2 && (!best || score > best.score)) best = { sheet: s, headerRow: r, map, score };
      }
    }
    return best;
  }

  function missingRequired(map, fields) {
    return fields.filter((f) => f.required && map[f.key] == null);
  }

  function isAvaliador(sheet, map) {
    return /base\s*de\s*dados/i.test(sheet.name) || (map.classificacao != null && map.sequencia != null && map.codigo != null);
  }

  RF.mapping = { STOCK_FIELDS, FIXED_FIELDS, NEVER, mapHeader, detect, missingRequired, isAvaliador };
})(typeof window !== 'undefined' ? window : globalThis);
