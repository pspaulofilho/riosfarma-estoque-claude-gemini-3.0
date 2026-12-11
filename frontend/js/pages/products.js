/* RIOSFARMA — Produtos: todos os registros operacionais do último relatório (Rua 07 excluída). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, bindAddrLinks } = RF.pagesCommon;

  RF.router.register('produtos', {
    title: 'Produtos',
    render(el, params) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const addr = params.endereco || '';
      const flagsCache = new WeakMap();
      const seqIrr = new Set(an.seqIrregular);
      const flags = (r) => {
        let f = flagsCache.get(r);
        if (f) return f;
        f = [];
        if (st.fixed[r.endereco]) f.push(String(st.fixed[r.endereco].codigo) === String(r.codigo) ? 'fixo-ok' : 'fixo-errado');
        if (an.isControlledProduct(r)) f.push('controlado');
        if (seqIrr.has(r)) f.push('seq');
        if (Number(r.estoque) <= 0) f.push('zero');
        flagsCache.set(r, f);
        return f;
      };
      const FLAG = { 'fixo-ok': ['★ Fixo', 'orange'], 'fixo-errado': ['⚠ Fixo incorreto', 'red'], controlado: ['🔒 Controlado', 'purple'], seq: ['⚠ Seq. 5+ baixa', 'red'], zero: ['Saldo zero', 'gray'] };
      let incluirZero = params.zero === '1';
      el.innerHTML = `
        ${RF.layout.heading('Produtos', 'Consulta de produtos, códigos, lotes, validades, sequências, quantidades e endereços do último relatório.')}
        ${RF.layout.noImportNotice()}
        ${addr ? `<div class="chip-bar"><span class="chip">Endereço exato: <strong>${esc(addr)}</strong></span><a class="btn secondary sm" href="#/produtos">✕ Mostrar todos os produtos</a></div>` : ''}
        <div id="t"></div>
        <p class="small muted">${U.fmtNum(an.rua07.length)} registro(s) da Rua 07 ficam fora das consultas.</p>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'produtos', title: addr ? `Produtos do endereço ${addr}` : 'Produtos', rows: an.records,
        reset: !!addr, sort: 'endereco',
        extraFilter: (r) => (addr ? r.endereco === addr : incluirZero || Number(r.estoque) > 0),
        extraDescribe: () => (addr ? `endereço ${addr}` : incluirZero ? 'incluindo linhas com saldo zero' : ''),
        extraFilters: addr ? null : (box, apply) => {
          box.innerHTML = `<label class="check"><input type="checkbox" ${incluirZero ? 'checked' : ''}> Incluir linhas com saldo zero</label>`;
          box.querySelector('input').onchange = (e) => { incluirZero = e.target.checked; apply(); };
        },
        columns: [
          C.endereco, C.codigo, C.descricao, { ...C.fornecedor, hidden: true }, C.lote, C.validade, C.sequencia, C.estoque,
          { key: 'situacao', label: 'Situação', width: '9rem', get: (r) => flags(r).map((f) => FLAG[f][0]).join(' · '), render: (r) => flags(r).map((f) => RF.ui.pill(FLAG[f][0], FLAG[f][1])).join(' ') },
        ],
      });
    },
  });
})(window);
