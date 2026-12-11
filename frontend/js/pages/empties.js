/* RIOSFARMA — Endereços vazios (endereços distintos sem nenhum registro com saldo positivo). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, bindAddrLinks } = RF.pagesCommon;

  RF.router.register('vazios', {
    title: 'Endereços vazios',
    render(el, params) {
      const an = RF.store.analysis();
      const li = RF.store.state.lastImport;
      const c = an.emptyCounts;
      let cat = params.cat || '';
      const sum = c.controlados + c.fixos + c.outros;
      const box = (k, label, n, kind, icon) => `<button class="kpi ${kind} ${cat === k ? 'selected' : ''}" data-cat="${k}" aria-pressed="${cat === k}"><span class="kpi-ico" aria-hidden="true">${icon}</span><span class="kpi-label">${label}</span><strong class="kpi-value">${an.hasImport ? U.fmtNum(n) : '—'}</strong></button>`;
      el.innerHTML = `
        ${RF.layout.heading('Endereços vazios', 'Endereço do mapa do pulmão sem nenhum produto com saldo no último relatório aplicado. Contagem por endereço distinto; a Rua 07 não participa.')}
        ${RF.layout.noImportNotice()}
        <section class="kpis four">
          ${box('', 'Total de vazios', c.total, 'green', '⬜')}
          ${box('controlados', 'Vazios da área de controlados', c.controlados, 'purple', '🔒')}
          ${box('outros', 'Endereços vazios (demais)', c.outros, 'green', '□')}
          ${box('fixos', 'Endereços fixos vazios', c.fixos, 'orange', '★')}
        </section>
        ${an.hasImport ? `<p class="small ${sum === c.total ? 'ok-text' : 'warn-text'}">${sum === c.total ? '✔' : '⚠'} Conferência: ${U.fmtNum(c.controlados)} + ${U.fmtNum(c.outros)} + ${U.fmtNum(c.fixos)} = ${U.fmtNum(sum)} (total ${U.fmtNum(c.total)}). Um endereço fixo dentro da área de controlados é contado como controlados.</p>` : ''}
        <div class="alert info">ℹ A contagem representa o último relatório aplicado${li ? ` (${esc(U.fmtDateTime(li.data))})` : ''} sobre o mapa do pulmão.</div>
        ${li && li.errosDesconsiderados ? `<div class="alert warn">⚠ A última importação desconsiderou ${U.fmtNum(li.errosDesconsiderados)} linha(s) com erro. Isso pode afetar a identificação de vazios. Veja o <a href="#/historico">histórico</a>.</div>` : ''}
        <section class="panel">
          <div class="panel-head-row"><h2>Mapa dos endereços vazios</h2>
            <label class="dt-field"><span>Rua</span><select id="v-rua"><option value="">Todas</option>${an.streets.map((s) => `<option value="${s}">Rua ${s}</option>`).join('')}</select></label></div>
          <p class="small muted">Somente os endereços vazios aparecem no mapa (conforme a categoria escolhida acima). Clique para ver o endereço.</p>
          ${RF.ui.map.legend()}
          <div id="vmap"></div>
        </section>
        <div id="t"></div>`;
      bindAddrLinks(el);
      let rua = params.rua || '';
      el.querySelector('#v-rua').value = rua;
      const drawMap = () => RF.ui.map.render(el.querySelector('#vmap'), an, {
        streets: rua ? [rua] : an.streets,
        onlyAddrs: new Set(an.empties.filter((x) => !cat || x.categoria === cat).map((x) => x.endereco)),
        hideEmptyPositions: true,
        emptyText: an.hasImport ? 'Nenhum endereço vazio com este filtro.' : 'Disponível após a primeira importação.',
      });
      el.querySelector('#v-rua').onchange = (e) => { rua = e.target.value; drawMap(); };
      drawMap();
      const t = RF.ui.table(el.querySelector('#t'), {
        id: 'vazios', title: 'Endereços vazios', rows: an.empties, sort: 'endereco', seqKey: null,
        extraFilter: (r) => !cat || r.categoria === cat,
        extraDescribe: () => (cat ? `categoria: ${RF.analysis.CATEGORY_LABEL[cat]}` : ''),
        onShowAll: () => { cat = ''; paint(); drawMap(); },
        columns: [
          C.endereco,
          { key: 'rua', label: 'Rua', width: '4rem' },
          { key: 'posicao', label: 'Posição', width: '5rem', get: (r) => r.endereco.slice(3, 5) },
          { key: 'altura', label: 'Altura', width: '5rem', get: (r) => r.endereco.slice(6) },
          { key: 'categoria', label: 'Categoria', width: '12rem', get: (r) => RF.analysis.CATEGORY_LABEL[r.categoria], render: (r) => RF.ui.pill(RF.analysis.CATEGORY_LABEL[r.categoria], r.categoria === 'controlados' ? 'purple' : r.categoria === 'fixos' ? 'orange' : 'green') },
          { key: 'fixoDe', label: 'Fixo de', get: (r) => { const f = RF.store.state.fixed[r.endereco]; return f ? `${f.codigo} — ${f.descricao || ''}` : ''; } },
        ],
      });
      const paint = () => el.querySelectorAll('[data-cat]').forEach((b) => { b.classList.toggle('selected', b.dataset.cat === cat); b.setAttribute('aria-pressed', String(b.dataset.cat === cat)); });
      el.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { cat = b.dataset.cat; paint(); drawMap(); t.state.page = 1; t.refresh(); }));
    },
  });
})(window);
