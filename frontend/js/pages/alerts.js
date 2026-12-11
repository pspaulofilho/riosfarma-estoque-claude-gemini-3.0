/* RIOSFARMA — Alertas e sugestões de organização. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, addrLink, bindAddrLinks } = RF.pagesCommon;

  RF.router.register('alertas', {
    title: 'Alertas e sugestões',
    render(el, params) {
      const an = RF.store.analysis();
      const items = [
        ['Produtos fora do endereço correto', an.outOfPlace.length, 'fora', '↪'],
        ['Produto incorreto em endereço fixo', an.fixedWrong.length, 'fixos', '★'],
        ['Controlados fora da área', an.controlledOutside.length, 'controlados?ver=fora', '🔒'],
        ['Endereços fixos vazios', an.fixedEmpty.length, 'fixos', '★'],
        ['Sequência 5+ em altura irregular', an.seqIrregular.length, 'sequencia', '⚠'],
        ['Validades vencidas ou em até 14 meses', an.validity.length, 'validades', '⏳'],
        ['Mesmo lote em vários endereços', an.multiLots.length, 'lotes', '🧩'],
      ];
      el.innerHTML = `
        ${RF.layout.heading('Alertas e sugestões', 'Resumo das irregularidades e sugestões de organização. Sequência 1 em altura 05/06 é a prioridade máxima.')}
        ${RF.layout.noImportNotice()}
        <section class="alert-list">${items.map(([l, n, r, i]) => `<a class="alert-item ${n ? 'has' : 'ok'}" href="#/${r}"><span class="ai-ico" aria-hidden="true">${n ? i : '✔'}</span><span>${esc(l)}</span><strong>${an.hasImport ? U.fmtNum(n) : '—'}</strong><span class="sr">${n ? 'com ocorrências' : 'sem ocorrências'}</span></a>`).join('')}</section>
        <section class="panel">
          <h2>Sugestões de organização</h2>
          <p class="small muted">Destinos sugeridos entre endereços do mapa vazios no último relatório, respeitando os vínculos fixos, a área de controlados e as alturas permitidas para cada sequência. Endereço fixo vazio: indica onde pegar o produto correto em sequência 1.</p>
          <div id="sug"></div>
        </section>`;
      bindAddrLinks(el);
      const prio = { 1: 'Máxima', 2: 'Alta', 3: 'Alta', 4: 'Média' };
      RF.ui.table(el.querySelector('#sug'), {
        id: 'sugestoes', title: 'Sugestões de organização', rows: an.suggestions, sort: 'prioridade',
        emptyText: an.hasImport ? 'Nenhuma sugestão no momento.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'prioridade', label: 'Prioridade', type: 'num', width: '6.5rem', render: (r) => `<span class="pill ${r.prioridade === 1 ? 'red' : r.prioridade < 4 ? 'orange' : 'blue'}">${r.prioridade === 1 ? '🔺 ' : ''}${prio[r.prioridade]}</span>`, csv: (r) => prio[r.prioridade] },
          { key: 'tipo', label: 'Tipo', width: '11rem' },
          C.codigo, C.descricao, C.lote, C.sequencia, { ...C.estoque, label: 'Qtd.' },
          { key: 'origem', label: 'Origem', width: '7rem', render: (r) => addrLink(r.origem) },
          { key: 'destino', label: 'Destino sugerido', width: '8rem', render: (r) => (r.destino ? addrLink(r.destino) : '<span class="muted">—</span>'), csv: (r) => r.destino || '—' },
          { key: 'observacao', label: 'Observação', width: '13rem' },
        ],
      });
    },
  });
})(window);
