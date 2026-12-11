/* RIOSFARMA — Tabela de consulta reutilizável.
 * Pesquisa (produto, código, lote, endereço…), filtro por rua, sequência e por coluna, ordenação crescente/decrescente,
 * colunas visíveis, "Mostrar tudo", paginação (inclui "Todos"), exportação CSV e impressão.
 * Ordem de processamento: filtrar → ordenar → paginar (sempre sobre o conjunto completo).
 * Botões de ação usam delegação de eventos e continuam funcionando após ordenar/filtrar. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const PAGE_SIZES = [25, 50, 100, 250, 500, 0];
  const saved = (RF.tableState = RF.tableState || {});

  const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

  function defaultGet(col) {
    return col.get || ((r) => r[col.key]);
  }

  function display(col, r) {
    const v = defaultGet(col)(r);
    if (col.type === 'date') return U.fmtDate(v);
    if (col.type === 'num') return U.fmtNum(v);
    if (col.type === 'seq') return v == null ? '—' : String(v);
    return v == null ? '' : String(v);
  }

  function cmp(col) {
    const get = defaultGet(col);
    if (col.type === 'num' || col.type === 'seq') {
      return (a, b) => {
        const x = get(a), y = get(b);
        const nx = x == null || x === '' || isNaN(x), ny = y == null || y === '' || isNaN(y);
        if (nx || ny) return nx && ny ? 0 : nx ? 1 : -1;
        return Number(x) - Number(y);
      };
    }
    if (col.type === 'date') {
      return (a, b) => {
        const x = get(a) || '', y = get(b) || '';
        if (!x || !y) return !x && !y ? 0 : !x ? 1 : -1;
        return x < y ? -1 : x > y ? 1 : 0;
      };
    }
    return (a, b) => collator.compare(String(get(a) == null ? '' : get(a)), String(get(b) == null ? '' : get(b)));
  }

  function numFilter(expr, v) {
    const m = String(expr).trim().match(/^(>=|<=|>|<|=)\s*(-?[\d.,]+)$/);
    if (!m) return null;
    const n = U.parseQty(m[2]);
    v = Number(v);
    if (!isFinite(n) || !isFinite(v)) return false;
    return m[1] === '>' ? v > n : m[1] === '<' ? v < n : m[1] === '>=' ? v >= n : m[1] === '<=' ? v <= n : v === n;
  }

  const csvCell = (v) => {
    let s = v == null ? '' : String(v);
    // proteção contra interpretação como fórmula (CSV injection)
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  function toCsv(title, filtersText, cols, rows) {
    const lines = [];
    lines.push(csvCell('Relatório: ' + title));
    lines.push(csvCell('Filtros: ' + (filtersText || 'nenhum (todos os registros)')));
    lines.push(csvCell('Gerado em: ' + U.fmtDateTime(new Date().toISOString())) + ';' + csvCell('Registros: ' + rows.length));
    lines.push('');
    lines.push(cols.map((c) => csvCell(c.label)).join(';'));
    for (const r of rows) lines.push(cols.map((c) => csvCell(c.csv ? c.csv(r) : display(c, r))).join(';'));
    return '﻿' + lines.join('\r\n');
  }

  /**
   * Cria a tabela dentro de `host`. Retorna { update(rows), refresh(), state, getFiltered() }.
   */
  function create(host, opt) {
    const id = opt.id;
    const st = (saved[id] = Object.assign(
      { q: '', rua: '', seq: '', fcol: '', fval: '', sort: opt.sort || null, dir: opt.dir || 'asc', page: 1, size: opt.pageSize || 50, hidden: null },
      saved[id] || {},
      opt.reset ? { q: '', rua: '', seq: '', fcol: '', fval: '', page: 1 } : {},
      opt.preset || {},
    ));
    if (!st.hidden) st.hidden = opt.columns.filter((c) => c.hidden).map((c) => c.key);
    let rows = opt.rows || [];
    let filtered = rows;
    let pageRows = [];
    const ruaKey = opt.ruaKey === undefined ? 'endereco' : opt.ruaKey;
    const seqKey = opt.seqKey === undefined ? 'sequencia' : opt.seqKey;
    const searchCache = new WeakMap();
    const cols = opt.columns;

    host.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'dt';
    root.innerHTML = `
      <div class="dt-toolbar" role="search">
        <label class="dt-search"><span class="sr">Pesquisar</span><input type="search" placeholder="${esc(opt.searchPlaceholder || 'Pesquisar produto, código, lote ou endereço…')}" data-k="q"></label>
        ${ruaKey ? `<label class="dt-field"><span>Rua</span><select data-k="rua"><option value="">Todas</option></select></label>` : ''}
        ${seqKey ? `<label class="dt-field"><span>Sequência</span><select data-k="seq"><option value="">Todas</option></select></label>` : ''}
        <label class="dt-field"><span>Coluna</span><select data-k="fcol"><option value="">Filtrar por coluna…</option>${cols.filter((c) => c.type !== 'actions').map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join('')}</select></label>
        <label class="dt-field dt-fval"><span>Contém</span><input type="text" data-k="fval" placeholder="texto ou >10, <5, =0"></label>
        <div class="dt-buttons">
          <button class="btn secondary sm" data-do="all" title="Remover todos os filtros">Mostrar tudo</button>
          <details class="dt-cols"><summary class="btn secondary sm">Colunas</summary><div class="dt-cols-list">${cols.map((c) => `<label><input type="checkbox" data-col="${esc(c.key)}"> ${esc(c.label)}</label>`).join('')}</div></details>
          ${opt.noExport ? '' : `<button class="btn secondary sm" data-do="csv" title="Exportar os registros filtrados para CSV (Excel)">⬇ CSV</button><button class="btn secondary sm" data-do="print" title="Imprimir ou salvar em PDF">🖨 Imprimir</button>`}
        </div>
      </div>
      ${opt.extraFilters ? '<div class="dt-extra"></div>' : ''}
      <div class="dt-info" aria-live="polite"></div>
      <div class="dt-wrap"><table class="dt-table"><thead></thead><tbody></tbody></table></div>
      <div class="dt-pager"></div>`;
    host.appendChild(root);
    const tbody = root.querySelector('tbody');
    const thead = root.querySelector('thead');

    if (opt.extraFilters) opt.extraFilters(root.querySelector('.dt-extra'), () => { st.page = 1; refresh(); });

    function fillOptions() {
      const ruaSel = root.querySelector('[data-k=rua]');
      if (ruaSel) {
        const ruas = [...new Set(rows.map((r) => String(r[ruaKey] || '').slice(0, 2)).filter((x) => /^\d\d$/.test(x)))].sort();
        ruaSel.innerHTML = '<option value="">Todas</option>' + ruas.map((x) => `<option value="${x}">Rua ${x}</option>`).join('');
        ruaSel.value = ruas.includes(st.rua) ? st.rua : '';
        if (!ruas.includes(st.rua)) st.rua = '';
      }
      const seqSel = root.querySelector('[data-k=seq]');
      if (seqSel) {
        const vals = [...new Set(rows.map((r) => r[seqKey]).filter((x) => Number.isInteger(x)))].sort((a, b) => a - b);
        const hasNull = rows.some((r) => r[seqKey] == null);
        seqSel.innerHTML = '<option value="">Todas as sequências</option>' + vals.map((v) => `<option value="${v}">Somente a ${v}</option>`).join('') + (hasNull ? '<option value="sem">Sem sequência</option>' : '');
        seqSel.value = st.seq;
        if (seqSel.value !== st.seq) st.seq = '';
      }
      root.querySelector('[data-k=q]').value = st.q;
      root.querySelector('[data-k=fcol]').value = st.fcol;
      root.querySelector('[data-k=fval]').value = st.fval;
      for (const cb of root.querySelectorAll('[data-col]')) cb.checked = !st.hidden.includes(cb.dataset.col);
    }

    function searchText(r) {
      let s = searchCache.get(r);
      if (s === undefined) {
        const parts = [];
        for (const c of cols) if (c.type !== 'actions') parts.push(display(c, r));
        for (const k of opt.searchKeys || ['codigo', 'descricao', 'lote', 'endereco', 'fornecedor']) if (r[k] != null) parts.push(r[k]);
        s = U.fold(parts.join(' \u0001 '));
        searchCache.set(r, s);
      }
      return s;
    }

    function applyFilters() {
      const q = U.fold(st.q.trim());
      const terms = q ? q.split(/\s+/) : [];
      const fcol = cols.find((c) => c.key === st.fcol);
      const fval = st.fval.trim();
      let out = rows.filter((r) => {
        if (st.rua && String(r[ruaKey] || '').slice(0, 2) !== st.rua) return false;
        if (st.seq) {
          const s = r[seqKey];
          if (st.seq === 'sem') { if (s != null) return false; }
          else if (String(s) !== st.seq) return false;
        }
        if (terms.length) {
          const t = searchText(r);
          for (const term of terms) if (!t.includes(term)) return false;
        }
        if (fcol && fval) {
          if (fcol.type === 'num' || fcol.type === 'seq') {
            const nf = numFilter(fval, defaultGet(fcol)(r));
            if (nf !== null) return nf;
          }
          if (!U.fold(display(fcol, r)).includes(U.fold(fval))) return false;
        }
        if (opt.extraFilter && !opt.extraFilter(r)) return false;
        return true;
      });
      if (st.sort) {
        const col = cols.find((c) => c.key === st.sort);
        if (col) {
          const f = cmp(col);
          const d = st.dir === 'desc' ? -1 : 1;
          out = out.map((r, i) => [r, i]).sort((a, b) => f(a[0], b[0]) * d || a[1] - b[1]).map((x) => x[0]);
        }
      }
      return out;
    }

    function filtersText() {
      const parts = [];
      if (st.q) parts.push(`pesquisa “${st.q}”`);
      if (st.rua) parts.push(`rua ${st.rua}`);
      if (st.seq) parts.push(`sequência ${st.seq === 'sem' ? 'sem sequência' : st.seq}`);
      const fcol = cols.find((c) => c.key === st.fcol);
      if (fcol && st.fval) parts.push(`${fcol.label} contém “${st.fval}”`);
      if (opt.extraDescribe) { const e = opt.extraDescribe(); if (e) parts.push(e); }
      if (st.sort) { const c = cols.find((x) => x.key === st.sort); if (c) parts.push(`ordenado por ${c.label} (${st.dir === 'desc' ? 'decrescente' : 'crescente'})`); }
      return parts.join(' · ');
    }

    function renderHead() {
      const vis = cols.filter((c) => !st.hidden.includes(c.key));
      thead.innerHTML = '<tr>' + vis.map((c) => {
        if (c.type === 'actions') return `<th class="col-actions" style="${c.width ? 'width:' + c.width : ''}">${esc(c.label)}</th>`;
        const active = st.sort === c.key;
        const arrow = active ? (st.dir === 'desc' ? '▼' : '▲') : '↕';
        return `<th style="${c.width ? 'width:' + c.width : ''}" aria-sort="${active ? (st.dir === 'desc' ? 'descending' : 'ascending') : 'none'}"><button class="th-sort" data-sort="${esc(c.key)}" title="Ordenar por ${esc(c.label)}">${esc(c.label)} <span class="arrow" aria-hidden="true">${arrow}</span></button></th>`;
      }).join('') + '</tr>';
    }

    function renderBody() {
      filtered = applyFilters();
      const total = filtered.length;
      const size = st.size || total || 1;
      const pages = Math.max(1, Math.ceil(total / size));
      if (st.page > pages) st.page = pages;
      if (st.page < 1) st.page = 1;
      const start = st.size ? (st.page - 1) * st.size : 0;
      pageRows = st.size ? filtered.slice(start, start + st.size) : filtered;
      const vis = cols.filter((c) => !st.hidden.includes(c.key));
      if (!pageRows.length) {
        tbody.innerHTML = `<tr class="empty"><td colspan="${vis.length}">${esc(rows.length ? 'Nenhum registro corresponde aos filtros.' : opt.emptyText || 'Nenhum registro.')}</td></tr>`;
      } else {
        const parts = [];
        pageRows.forEach((r, i) => {
          const cls = opt.rowClass ? opt.rowClass(r) : '';
          parts.push(`<tr data-i="${i}" class="${cls || ''}${opt.onRowClick ? ' clickable' : ''}">`);
          for (const c of vis) {
            let content;
            if (c.type === 'actions') {
              content = (opt.actions || []).filter((a) => !a.show || a.show(r)).map((a, k) => `<button class="btn sm ${a.cls || 'secondary'}" data-act="${(opt.actions || []).indexOf(a)}">${esc(a.label)}</button>`).join(' ');
            } else content = c.render ? c.render(r) : esc(display(c, r));
            parts.push(`<td data-label="${esc(c.label)}" class="${c.type ? 't-' + c.type : ''}">${content}</td>`);
          }
          parts.push('</tr>');
        });
        tbody.innerHTML = parts.join('');
      }
      const ft = filtersText();
      root.querySelector('.dt-info').innerHTML = `<strong>${U.fmtNum(total)}</strong> registro(s)${total !== rows.length ? ` de ${U.fmtNum(rows.length)}` : ''}${ft ? ` · <span class="muted">${esc(ft)}</span>` : ''}`;
      root.querySelector('.dt-pager').innerHTML = `
        <label>Linhas por página <select data-k="size">${PAGE_SIZES.map((s) => `<option value="${s}" ${s === st.size ? 'selected' : ''}>${s ? s : 'Todos'}</option>`).join('')}</select></label>
        <span class="pages">
          <button class="btn secondary sm" data-page="first" ${st.page <= 1 ? 'disabled' : ''} aria-label="Primeira página">«</button>
          <button class="btn secondary sm" data-page="prev" ${st.page <= 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>
          <span>Página ${st.page} de ${pages}</span>
          <button class="btn secondary sm" data-page="next" ${st.page >= pages ? 'disabled' : ''} aria-label="Próxima página">›</button>
          <button class="btn secondary sm" data-page="last" ${st.page >= pages ? 'disabled' : ''} aria-label="Última página">»</button>
        </span>`;
      opt.onRender && opt.onRender(filtered);
    }

    function refresh() { renderHead(); renderBody(); }

    const onInput = U.debounce(() => { st.page = 1; renderBody(); }, 180);
    root.addEventListener('input', (e) => {
      const k = e.target.dataset.k;
      if (k === 'q' || k === 'fval') { st[k] = e.target.value; onInput(); }
    });
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.k === 'rua' || t.dataset.k === 'seq' || t.dataset.k === 'fcol') { st[t.dataset.k] = t.value; st.page = 1; renderBody(); }
      else if (t.dataset.k === 'size') { st.size = Number(t.value); st.page = 1; renderBody(); }
      else if (t.dataset.col) {
        const k = t.dataset.col;
        st.hidden = t.checked ? st.hidden.filter((x) => x !== k) : [...st.hidden, k];
        if (cols.filter((c) => !st.hidden.includes(c.key)).length === 0) { st.hidden = st.hidden.filter((x) => x !== k); t.checked = true; }
        refresh();
      }
    });
    root.addEventListener('click', (e) => {
      const sb = e.target.closest('[data-sort]');
      if (sb) {
        const k = sb.dataset.sort;
        if (st.sort === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
        else { st.sort = k; st.dir = 'asc'; }
        st.page = 1;
        refresh();
        return;
      }
      const pb = e.target.closest('[data-page]');
      if (pb) {
        const p = pb.dataset.page;
        const pages = Math.max(1, Math.ceil(filtered.length / (st.size || filtered.length || 1)));
        st.page = p === 'first' ? 1 : p === 'prev' ? st.page - 1 : p === 'next' ? st.page + 1 : pages;
        renderBody();
        root.querySelector('.dt-info').scrollIntoView({ block: 'nearest' });
        return;
      }
      const ab = e.target.closest('[data-act]');
      if (ab) {
        const tr = ab.closest('tr');
        const row = pageRows[Number(tr.dataset.i)];
        const a = (opt.actions || [])[Number(ab.dataset.act)];
        if (row && a) a.onClick(row);
        return;
      }
      const d = e.target.closest('[data-do]');
      if (d) {
        const vis = cols.filter((c) => !st.hidden.includes(c.key) && c.type !== 'actions');
        const title = opt.exportName || opt.title || 'Consulta';
        if (d.dataset.do === 'all') {
          Object.assign(st, { q: '', rua: '', seq: '', fcol: '', fval: '', page: 1 });
          opt.onShowAll && opt.onShowAll();
          fillOptions();
          renderBody();
        } else if (d.dataset.do === 'csv') {
          RF.ui.download(`${title.replace(/[^\w\-]+/g, '_')}_${U.today()}.csv`, toCsv(title, filtersText(), vis, filtered), 'text/csv;charset=utf-8');
        } else if (d.dataset.do === 'print') {
          RF.ui.printHtml(title, printTable());
        }
        return;
      }
      if (opt.onRowClick) {
        const tr = e.target.closest('tbody tr[data-i]');
        if (tr && !e.target.closest('button,a,input,select')) opt.onRowClick(pageRows[Number(tr.dataset.i)]);
      }
    });

    /** Tabela completa para impressão: todos os registros filtrados (sem paginação), colunas visíveis. */
    function printTable(withTitle) {
      const vis = cols.filter((c) => !st.hidden.includes(c.key) && c.type !== 'actions');
      return `${withTitle ? `<h2 class="print-sub">${esc(opt.title || '')}</h2>` : ''}<p class="print-filters"><strong>Filtros:</strong> ${esc(filtersText() || 'nenhum (todos os registros)')} · <strong>Registros:</strong> ${filtered.length}</p><table class="print-table"><thead><tr>${vis.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${filtered.length ? filtered.map((r) => `<tr>${vis.map((c) => `<td>${esc(c.csv ? c.csv(r) : display(c, r))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${vis.length}">${esc(opt.emptyText || 'Nenhum registro.')}</td></tr>`}</tbody></table>`;
    }

    fillOptions();
    refresh();
    root.__printTable = printTable;
    return {
      printTable,
      update(newRows) { rows = newRows; fillOptions(); renderBody(); },
      refresh,
      state: st,
      getFiltered: () => filtered,
      filtersText,
      root,
    };
  }

  RF.ui = RF.ui || {};
  RF.ui.table = create;
  RF.ui.toCsv = toCsv;
  RF.ui.csvCell = csvCell;
})(window);
