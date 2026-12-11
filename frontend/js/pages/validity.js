/* RIOSFARMA — Validades: vencidos e a vencer em até 14 meses de calendário . */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { C, bindAddrLinks, locList } = RF.pagesCommon;

  RF.router.register('validades', {
    title: 'Validades',
    render(el, params) {
      const an = RF.store.analysis();
      let sit = params.situacao || '';
      el.innerHTML = `
        ${RF.layout.heading('Validades', `Produtos com saldo positivo vencidos ou a vencer em até ${RF.analysis.VALIDITY_MONTHS} meses de calendário (até ${U.fmtDate(an.validityLimit)}). Referência: ${U.fmtDate(an.today)}.`)}
        ${RF.layout.noImportNotice()}
        ${an.semValidade ? `<p class="small muted">${U.fmtNum(an.semValidade)} registro(s) com saldo não informam validade.</p>` : ''}
        <div id="t"></div>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'validades', title: 'Alertas de validade', rows: an.validity, sort: 'validade',
        extraFilter: (r) => !sit || r.situacao === sit,
        extraDescribe: () => (sit ? `situação: ${sit}` : ''),
        extraFilters: (box, apply) => {
          box.innerHTML = `<div class="seg" role="group" aria-label="Situação">${[['', 'Todos'], ['Vencido', '✖ Vencidos'], ['A vencer', '⏳ A vencer']].map(([k, l]) => `<button class="btn sm ${sit === k ? 'primary' : 'secondary'}" data-sit="${k}" aria-pressed="${sit === k}">${l}</button>`).join('')}</div>`;
          box.onclick = (e) => { const b = e.target.closest('[data-sit]'); if (!b) return; sit = b.dataset.sit; box.querySelectorAll('[data-sit]').forEach((x) => { x.className = 'btn sm ' + (x.dataset.sit === sit ? 'primary' : 'secondary'); x.setAttribute('aria-pressed', String(x.dataset.sit === sit)); }); apply(); };
        },
        columns: [
          { key: 'situacao', label: 'Situação', width: '7rem', render: (r) => RF.ui.pill(r.situacao === 'Vencido' ? '✖ Vencido' : '⏳ A vencer', r.situacao === 'Vencido' ? 'red' : 'orange') },
          C.validade, { key: 'dias', label: 'Dias', type: 'num', width: '5rem' }, C.codigo, C.descricao, C.lote, C.endereco, C.sequencia, C.estoque,
          { key: 'rua', label: 'Rua', width: '3.5rem', get: (r) => r.endereco.slice(0, 2), hidden: true },
        ],
      });
    },
  });

})(window);
