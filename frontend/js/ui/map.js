/* RIOSFARMA — Mapa do pulmão (componente compartilhado: mapa geral, vazios, controlados e fixos).
 * Rua central; posições ímpares à esquerda e pares à direita; alturas identificadas.
 * Alturas que não existem numa posição aparecem como espaço vazio (não são vagas).
 * Clique abre o conteúdo exato do endereço. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;

  const STATUS_LABEL = { ocupado: 'Ocupado', vazio: 'Vazio', 'sem-info': 'Aguardando relatório' };

  function defaultContent(a) {
    if (a.status === 'ocupado') return { main: `${a.produtos.length} prod.`, qty: `${U.fmtNum(a.total)} un.` };
    if (a.status === 'vazio') return { main: 'vazio', qty: '' };
    return { main: '', qty: '' };
  }

  function cellHtml(a, opts) {
    const cls = ['cell', 'st-' + a.status];
    if (a.fixo) cls.push('fixo');
    if (a.irregular) cls.push('irregular');
    if (a.areaControlados) cls.push('ctrl');
    if (opts.match && !opts.match(a)) cls.push('dim');
    if (opts.cellClass) cls.push(opts.cellClass(a) || '');
    const icons = (a.fixo ? '★' : '') + (a.irregular ? '⚠' : '');
    const { main, qty, tip: extraTip } = (opts.cellContent || defaultContent)(a);
    const tip = `${a.endereco} — ${STATUS_LABEL[a.status]}${a.fixo ? ' · Endereço fixo' : ''}${a.areaControlados ? ' · Área de controlados' : ''}${a.irregular ? ' · Irregularidade' : ''}${a.status === 'ocupado' ? ` · ${a.produtos.length} produto(s), ${U.fmtNum(a.total)} un.` : ''}${extraTip ? ' · ' + extraTip : ''}`;
    return `<button type="button" class="${cls.join(' ')}" data-addr="${a.endereco}" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="h">${a.endereco.slice(6)}${icons ? `<i aria-hidden="true">${icons}</i>` : ''}</span><span class="c">${esc(main)}</span>${qty ? `<span class="q">${esc(qty)}</span>` : ''}</button>`;
  }

  /**
   * opts: { streets, heights, match(a)→bool (esmaece os demais), onlyAddrs:Set (exibe só estes),
   *         hideEmptyPositions (omite posições sem endereço exibido), cellClass(a), cellContent(a)→{main,qty,tip} }
   */
  function render(host, an, opts) {
    opts = opts || {};
    const baseHeights = opts.heights || [0, 1, 2, 3, 4, 5, 6];
    const streets = opts.streets || an.streets;
    const parts = [];
    let matched = 0, shown = 0;
    for (const rua of streets) {
      const st = P.STREETS[+rua];
      if (!st) continue;
      let heights = baseHeights.filter((h) => h >= st.min);
      const positions = new Map();
      for (const a of an.addresses) {
        if (a.rua !== rua) continue;
        const pos = +a.endereco.slice(3, 5);
        if (!positions.has(pos)) positions.set(pos, new Map());
        if (opts.onlyAddrs && !opts.onlyAddrs.has(a.endereco)) continue;
        if (!heights.includes(+a.endereco.slice(6))) continue;
        positions.get(pos).set(+a.endereco.slice(6), a);
        shown++;
        if (!opts.match || opts.match(a)) matched++;
      }
      if (opts.hideEmptyPositions) for (const [p, m] of [...positions]) if (!m.size) positions.delete(p);
      if (![...positions.values()].some((m) => m.size)) continue;
      if (opts.compactHeights) {
        const used = new Set();
        for (const m of positions.values()) for (const h of m.keys()) used.add(h);
        heights = heights.filter((h) => used.has(h));
      }
      const odd = [...positions.keys()].filter((p) => p % 2 === 1).sort((a, b) => a - b);
      const even = [...positions.keys()].filter((p) => p % 2 === 0).sort((a, b) => a - b);
      const n = Math.max(odd.length, even.length);
      const side = (pos) => {
        if (pos == null) return `<div class="pos empty"></div>` + heights.map(() => '<div class="cell placeholder"></div>').join('');
        const m = positions.get(pos);
        return `<div class="pos">${U.pad2(pos)}</div>` + heights.map((h) => {
          const a = m.get(h);
          if (a) return cellHtml(a, opts);
          const exists = P.heightExists(`${rua}.${U.pad2(pos)}.${U.pad2(h)}`);
          return exists ? '<div class="cell placeholder"></div>' : '<div class="cell none" aria-hidden="true"></div>';
        }).join('');
      };
      const headSide = `<div class="pos head">Pos.</div>` + heights.map((h) => `<div class="hh">Alt. ${U.pad2(h)}</div>`).join('');
      let rowsHtml = '';
      for (let i = 0; i < n; i++) rowsHtml += side(odd[i]) + side(even[i]);
      parts.push(`
        <section class="map-street" aria-label="Rua ${rua}">
          <h3>Rua ${rua} <span class="muted small">ímpar 01–${U.pad2(st.impar)} · par 02–${U.pad2(st.par)} · alturas ${opts.compactHeights ? heights.map(U.pad2).join(', ') : `${U.pad2(st.min)}–06`}</span></h3>
          <div class="map-sides"><span>◀ Lado ímpar</span><span>Lado par ▶</span></div>
          <div class="map-grid" style="--h:${heights.length}">
            <div class="street" style="grid-column:${heights.length + 2};grid-row: 1 / span ${n + 1}"><span>RUA ${rua}</span></div>
            ${headSide}${headSide}
            ${rowsHtml}
          </div>
        </section>`);
    }
    host.innerHTML = parts.length ? parts.join('') : `<p class="muted">${esc(opts.emptyText || 'Nenhum endereço para exibir com estes filtros.')}</p>`;
    host.onclick = (e) => {
      const b = e.target.closest('[data-addr]');
      if (b) showAddress(b.dataset.addr);
    };
    return { matched, shown };
  }

  function legend(extra) {
    return `<div class="legend" aria-label="Legenda">
      <span class="lg st-ocupado">■ Ocupado</span><span class="lg st-vazio">□ Vazio</span>
      <span class="lg irregular">⚠ Irregular</span><span class="lg fixo">★ Endereço fixo</span>
      <span class="lg ctrl">▌Área de controlados</span>${extra || ''}</div>`;
  }

  /** Texto de onde pegar o produto para um fixo vazio (com sequência e lote). */
  function fixedPickHtml(fs) {
    const o = fs.origemSugerida;
    const loc = (l) => `<strong>${esc(l.endereco)}</strong> (seq. ${l.sequencia ?? '—'}${l.lote ? `, lote ${esc(l.lote)}` : ''}, ${U.fmtNum(l.quantidade)} un.)`;
    let h;
    if (!o) h = `O produto ${esc(fs.codigo)} não foi encontrado em nenhum local e não há produto em sequência 1 nas alturas 05/06 compatível para ocupar o fixo temporariamente.`;
    else if (o.tipo === 'temporario') h = `O produto ${esc(fs.codigo)} não foi encontrado em nenhum local. Por enquanto, coloque o produto <strong>${esc(o.codigo)}</strong> — ${esc(o.descricao)} (sequência 1 em altura 05/06) que está em ${loc(o)}.`;
    else h = `Pegar o produto ${esc(fs.codigo)} em ${loc(o)}${o.sequencia !== 1 ? ' — não há o produto em sequência 1 em outro local' : ''}.`;
    const outros = (fs.localizacoes || []).filter((l) => !o || o.tipo === 'temporario' || l.endereco !== o.endereco || l.lote !== o.lote);
    return h + (outros.length ? ` Outros locais do produto: ${outros.map(loc).join(', ')}.` : '');
  }

  /** Conteúdo exato de um endereço (independe de filtros anteriores). */
  function showAddress(addr) {
    const an = RF.store.analysis();
    const a = an.addrIndex.get(addr);
    const st = RF.store.state;
    const recs = a ? a.registros : RF.store.state.stock.filter((r) => r.endereco === addr);
    const f = st.fixed[addr];
    const issues = [];
    if (a && a.irregular) {
      if (an.seqIrregular.some((r) => r.endereco === addr)) issues.push('Sequência 5+ abaixo da altura permitida');
      const fw = an.fixedWrong.find((x) => x.endereco === addr);
      if (fw) issues.push(`Produto incorreto no fixo (esperado ${fw.codigo}${fw.esperadoPresente ? ', também presente' : ', ausente'})`);
      if (an.controlledOutside.some((r) => r.endereco === addr)) issues.push('Produto controlado fora da área');
    }
    const fs = f ? an.fixedStatus.find((x) => x.endereco === addr) : null;
    const physical = P.classify(addr);
    const rows = recs.slice().sort((x, y) => (String(x.codigo) < String(y.codigo) ? -1 : 1));
    const body = `
      <div class="addr-head">
        <div class="addr-big">${esc(addr)}</div>
        <div class="addr-tags">
          ${a ? RF.ui.pill(STATUS_LABEL[a.status], 'st-' + a.status) : RF.ui.pill(physical === 'rua07' ? 'Rua 07 — fora das consultas' : 'Fora do mapa do pulmão', 'warn')}
          ${a && a.areaControlados ? RF.ui.pill('Área de controlados', 'purple', '▌') : ''}
          ${f ? RF.ui.pill('Endereço fixo', 'orange', '★') : ''}
        </div>
      </div>
      ${f ? `<p class="fixed-info"><strong>★ Fixo de:</strong> ${esc(f.codigo)} — ${esc(f.descricao || 'sem descrição')}${f.flowrack ? ` · <strong>Flowrack:</strong> ${esc(f.flowrack)}` : ''}</p>` : ''}
      ${fs && fs.status === 'vazio' ? `<div class="alert info">★ Fixo vazio. ${fixedPickHtml(fs)}</div>` : ''}
      ${issues.length ? `<div class="alert warn"><strong>⚠ Irregularidades:</strong> ${esc(issues.join(' · '))}</div>` : ''}
      ${!an.hasImport ? '<div class="alert info">Nenhum relatório aplicado ainda: a ocupação deste endereço é desconhecida.</div>' : ''}
      <p><strong>${rows.length}</strong> registro(s) neste endereço · <strong>${U.fmtNum(a ? a.total : rows.reduce((s, r) => s + Math.max(0, Number(r.estoque)), 0))}</strong> unidade(s)</p>
      ${rows.length ? `<table class="mini"><thead><tr><th>Código</th><th>Descrição</th><th>Lote</th><th>Validade</th><th>Seq.</th><th>Estoque</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="${Number(r.estoque) > 0 ? '' : 'zero'}"><td>${esc(r.codigo)}</td><td>${esc(r.descricao)}${an.isControlledProduct(r) ? ' <span class="pill purple sm">controlado</span>' : ''}</td><td>${esc(r.lote)}</td><td>${U.fmtDate(r.validade)}</td><td>${r.sequencia == null ? '—' : r.sequencia}</td><td class="t-num">${U.fmtNum(r.estoque)}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Nenhum produto registrado neste endereço no último relatório.</p>'}`;
    RF.ui.modal({
      title: `Endereço ${addr}`, body: RF.ui.raw(body), wide: true,
      actions: [
        { label: '🖨 Imprimir', cls: 'secondary', onClick: (dlg) => { RF.ui.printHtml(`Endereço ${addr}`, dlg.querySelector('.modal-body') ? dlg.querySelector('.modal-body').innerHTML : body); return false; } },
        { label: 'Ver na lista de produtos', cls: 'secondary', value: 'list', onClick: () => { RF.router.go('produtos', { endereco: addr }); } },
        { label: 'Fechar', cls: 'primary', value: null },
      ],
    });
  }

  RF.ui = RF.ui || {};
  RF.ui.map = { render, legend, showAddress, STATUS_LABEL };
})(window);
