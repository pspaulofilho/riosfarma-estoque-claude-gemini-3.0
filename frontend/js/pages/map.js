/* RIOSFARMA — Mapa do pulmão com filtros (rua, situação, sequência e produto). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const mem = { rua: '01', filtro: 'todos', seq: '1', q: '' };

  const FILTERS = [
    ['todos', 'Todos os endereços'], ['ocupados', 'Ocupados'], ['vazios', 'Vazios'], ['vazios-controlados', 'Vazios de controlados'],
    ['outros-vazios', 'Outros vazios'], ['vazios-fixos', 'Vazios em endereço fixo'], ['irregulares', 'Com irregularidade'], ['sequencia', 'Sequência…'],
  ];

  RF.router.register('mapa', {
    title: 'Mapa do pulmão',
    render(el, params) {
      const an = RF.store.analysis();
      if (params.rua) mem.rua = params.rua;
      if (params.filtro) mem.filtro = params.filtro;
      if (!an.streets.includes(mem.rua) && mem.rua !== '') mem.rua = an.streets[0] || '';
      el.innerHTML = `
        ${RF.layout.heading('Mapa do pulmão', 'Rua central, posições ímpares à esquerda e pares à direita. Clique em um endereço para ver exatamente o que há nele.')}
        ${RF.layout.noImportNotice()}
        <div class="filters-bar" role="search">
          <label class="dt-field"><span>Rua</span><select id="m-rua"><option value="">Todas</option>${an.streets.map((s) => `<option value="${s}">Rua ${s}</option>`).join('')}</select></label>
          <label class="dt-field"><span>Mostrar</span><select id="m-filtro">${FILTERS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
          <label class="dt-field" id="m-seq-wrap"><span>Sequência</span><select id="m-seq"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6+">6 ou maior</option><option value="irr">Sequência irregular (5+ baixa)</option></select></label>
          <label class="dt-search"><span class="sr">Destacar produto</span><input id="m-q" type="search" placeholder="Destacar produto (código, descrição ou lote)…"></label>
          <button class="btn secondary sm" id="m-all">Mostrar tudo</button>
        </div>
        <div class="map-count" aria-live="polite"></div>
        ${RF.ui.map.legend()}
        <div id="map"></div>`;
      const $ = (s) => el.querySelector(s);
      $('#m-rua').value = mem.rua;
      $('#m-filtro').value = mem.filtro;
      $('#m-seq').value = mem.seq;
      $('#m-q').value = mem.q;
      const draw = () => {
        $('#m-seq-wrap').hidden = mem.filtro !== 'sequencia';
        const q = U.fold(mem.q.trim());
        const seqMatch = (a) => a.registros.some((r) => {
          if (!(Number(r.estoque) > 0) || !Number.isInteger(r.sequencia)) return false;
          if (mem.seq === '6+') return r.sequencia >= 6;
          if (mem.seq === 'irr') return an.isSeqIrregular(r);
          return r.sequencia === Number(mem.seq);
        });
        const f = {
          todos: () => true, ocupados: (a) => a.status === 'ocupado', vazios: (a) => a.status === 'vazio',
          'vazios-controlados': (a) => a.status === 'vazio' && a.categoria === 'controlados', 'outros-vazios': (a) => a.status === 'vazio' && a.categoria === 'outros',
          'vazios-fixos': (a) => a.status === 'vazio' && a.categoria === 'fixos', irregulares: (a) => a.irregular, sequencia: seqMatch,
        }[mem.filtro] || (() => true);
        const match = (a) => f(a) && (!q || a.registros.some((r) => Number(r.estoque) > 0 && U.fold(`${r.codigo} ${r.descricao} ${r.lote}`).includes(q)));
        const res = RF.ui.map.render($('#map'), an, { streets: mem.rua ? [mem.rua] : an.streets, match: mem.filtro === 'todos' && !q ? null : match });
        $('.map-count').innerHTML = `${U.fmtNum(res.shown)} endereço(s) físico(s) exibido(s)${mem.filtro !== 'todos' || q ? ` · <strong>${U.fmtNum(res.matched)}</strong> atendem ao filtro (os demais ficam esmaecidos)` : ''}`;
      };
      $('#m-rua').onchange = (e) => { mem.rua = e.target.value; draw(); };
      $('#m-filtro').onchange = (e) => { mem.filtro = e.target.value; draw(); };
      $('#m-seq').onchange = (e) => { mem.seq = e.target.value; draw(); };
      $('#m-q').oninput = U.debounce((e) => { mem.q = e.target.value; draw(); }, 200);
      $('#m-all').onclick = () => { mem.filtro = 'todos'; mem.q = ''; $('#m-filtro').value = 'todos'; $('#m-q').value = ''; draw(); };
      draw();
    },
  });
})(window);
