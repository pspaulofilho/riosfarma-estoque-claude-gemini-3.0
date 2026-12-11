/* RIOSFARMA — Fora do endereço correto (com detalhe de produto incorreto no fixo) e Sequência 5+ irregular. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, addrLink, bindAddrLinks, locList } = RF.pagesCommon;

  /** Detalhe de "Produto incorreto no fixo" (usado também na página de fixos). */
  function fixedWrongDetail(list) {
    if (!list.length) return '<p class="muted">Nenhum endereço fixo com produto incorreto.</p>';
    return `<div class="cards">${list.map((f) => `
      <article class="card issue">
        <header>${addrLink(f.endereco)} <span class="pill red">⚠ Produto incorreto</span></header>
        <dl class="facts">
          <dt>Produto esperado</dt><dd><strong>${esc(f.codigo)}</strong> — ${esc(f.descricao || 'sem descrição no cadastro')}${f.flowrack ? ` <span class="muted">(flowrack ${esc(f.flowrack)})</span>` : ''}</dd>
          <dt>Situação do esperado</dt><dd>${f.esperadoPresente ? `<span class="pill orange">também presente</span> ${U.fmtNum(f.quantidadeEsperado)} un. neste endereço` : '<span class="pill red">ausente deste endereço</span>'}</dd>
          <dt>Encontrado(s)</dt><dd>${f.outros.map((o) => `<div><strong>${esc(o.codigo)}</strong> — ${esc(o.descricao)} · ${U.fmtNum(o.quantidade)} un.${o.registros > 1 ? ` <span class="muted">(${o.registros} registros somados)</span>` : ''}</div>`).join('')}</dd>
          <dt>Esperado em sequência 1</dt><dd>${f.localizacoesSeq1.length ? locList(f.localizacoesSeq1) : '<span class="muted">Não encontrado em sequência 1 no último relatório.</span>'}</dd>
        </dl>
      </article>`).join('')}</div>`;
  }

  RF.router.register('fora', {
    title: 'Fora do endereço',
    render(el) {
      const an = RF.store.analysis();
      el.innerHTML = `
        ${RF.layout.heading('Produtos fora do endereço correto', 'Produto incorreto em endereço fixo e produto controlado fora da área permitida. Cada irregularidade é listada separadamente.')}
        ${RF.layout.noImportNotice()}
        <div id="t"></div>
        <section class="panel"><h2>★ Produto incorreto no fixo — detalhe</h2>${fixedWrongDetail(an.fixedWrong)}</section>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'fora', title: 'Fora do endereço correto', rows: an.outOfPlace, sort: 'endereco',
        emptyText: an.hasImport ? 'Nenhum produto fora do endereço correto.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'tipo', label: 'Irregularidade', width: '11rem', render: (r) => RF.ui.pill(r.tipo, r.tipo.startsWith('Controlado') ? 'purple' : r.tipo.startsWith('Endereço') ? 'gray' : 'red') },
          C.endereco, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque, { key: 'detalhe', label: 'Detalhe', width: '13rem' },
        ],
      });
    },
  });

  RF.router.register('sequencia', {
    title: 'Sequência irregular',
    render(el) {
      const an = RF.store.analysis();
      el.innerHTML = `
        ${RF.layout.heading('Sequência irregular', 'Alerta somente para sequência 5 ou maior na altura 04 ou abaixo, fora da altura permitida: sequência 5 nas alturas 00–03 e sequência 6 ou maior nas alturas 00–04. Produtos controlados não geram este alerta. A sequência é exatamente a informada na planilha.')}
        <details class="panel collapsible"><summary><h2>Regras de sequência por altura</h2></summary>
          <table class="mini"><thead><tr><th>Sequência</th><th>Produtos em geral</th><th>Controlados</th></tr></thead><tbody>
            <tr><td>1</td><td>Não pode ficar nas alturas 05 e 06</td><td>Não pode ficar nas alturas 05 e 06</td></tr>
            <tr><td>2</td><td>Qualquer altura</td><td>Qualquer altura</td></tr>
            <tr><td>3 e 4</td><td>Somente da altura 03 em diante</td><td>Qualquer altura</td></tr>
            <tr><td>5</td><td>Da altura 04 em diante</td><td>Qualquer altura</td></tr>
            <tr><td>6 ou maior</td><td>Somente alturas 05 e 06</td><td>Qualquer altura</td></tr>
          </tbody></table>
          <p class="small muted">Sequência 1 em 05/06 aparece em Alertas e sugestões com prioridade máxima. As regras também orientam os destinos sugeridos.</p>
        </details>
        ${RF.layout.noImportNotice()}
        <div id="t"></div><div id="t1"></div>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t1'), {
        id: 'seq1alta', title: 'Sequência 1 em altura irregular (05 e 06)', rows: an.seq1High, sort: 'endereco',
        emptyText: an.hasImport ? 'Nenhum produto em sequência 1 nas alturas 05 e 06.' : 'Disponível após a primeira importação.',
        columns: [C.endereco, { key: 'altura', label: 'Altura', width: '4.5rem', get: (r) => r.endereco.slice(6) }, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque],
      });
      RF.ui.table(el.querySelector('#t'), {
        id: 'sequencia', title: 'Sequência 5+ em altura irregular', rows: an.seqIrregular, sort: 'endereco',
        emptyText: an.hasImport ? 'Nenhuma irregularidade de sequência.' : 'Disponível após a primeira importação.',
        columns: [C.endereco, { key: 'altura', label: 'Altura', width: '4.5rem', get: (r) => r.endereco.slice(6) }, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque],
      });
    },
  });

  RF.pagesCommon.fixedWrongDetail = fixedWrongDetail;
})(window);
