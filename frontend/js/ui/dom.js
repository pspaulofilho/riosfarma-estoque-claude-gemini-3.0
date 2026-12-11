/* RIOSFARMA — Utilitários de interface: elementos, avisos, janelas modais, download, impressão. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const { esc } = RF.util;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

  function html(strings, ...vals) {
    // template literal seguro: valores escapados, exceto os marcados com raw()
    let out = '';
    strings.forEach((s, i) => {
      out += s;
      if (i < vals.length) {
        const v = vals[i];
        if (v && v.__raw) out += v.html;
        else if (Array.isArray(v)) out += v.map((x) => (x && x.__raw ? x.html : esc(x))).join('');
        else out += esc(v);
      }
    });
    return raw(out);
  }
  const raw = (s) => ({ __raw: true, html: String(s), toString() { return this.html; } });

  function toast(msg, kind) {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || 'ok');
    t.innerHTML = `<span class="ico" aria-hidden="true">${kind === 'error' ? '✖' : kind === 'warn' ? '⚠' : '✔'}</span><span>${esc(msg)}</span>`;
    box.appendChild(t);
    setTimeout(() => t.classList.add('out'), kind === 'error' ? 7000 : 4000);
    setTimeout(() => t.remove(), kind === 'error' ? 7600 : 4600);
  }

  /** Janela modal. actions: [{label, cls, value, onClick}] → Promise com o value escolhido (null ao fechar). */
  function modal({ title, body, actions, wide, onOpen }) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      const dlg = document.createElement('div');
      dlg.className = 'modal' + (wide ? ' wide' : '');
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');
      dlg.innerHTML = `<header><h2>${esc(title)}</h2><button class="icon-btn close" aria-label="Fechar" title="Fechar">✕</button></header><div class="modal-body"></div><footer></footer>`;
      const bodyEl = dlg.querySelector('.modal-body');
      if (body instanceof Node) bodyEl.appendChild(body);
      else bodyEl.innerHTML = body && body.__raw ? body.html : String(body || '');
      const foot = dlg.querySelector('footer');
      const prevFocus = document.activeElement;
      const close = (v) => {
        back.remove();
        document.removeEventListener('keydown', onKey);
        if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (_) {}
        resolve(v);
      };
      for (const a of actions || [{ label: 'Fechar', cls: 'secondary', value: null }]) {
        const b = document.createElement('button');
        b.className = 'btn ' + (a.cls || '');
        b.textContent = a.label;
        b.onclick = async () => {
          if (a.onClick) {
            try { const r = await a.onClick(dlg); if (r === false) return; } catch (e) { toast(e.message, 'error'); return; }
          }
          close(a.value === undefined ? a.label : a.value);
        };
        foot.appendChild(b);
      }
      dlg.querySelector('.close').onclick = () => close(null);
      back.addEventListener('mousedown', (e) => { if (e.target === back) close(null); });
      const onKey = (e) => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', onKey);
      back.appendChild(dlg);
      document.body.appendChild(back);
      onOpen && onOpen(dlg, close);
      const f = dlg.querySelector('[autofocus]') || foot.querySelector('.btn');
      f && f.focus({ preventScroll: true });
    });
  }

  const confirm = (title, message, okLabel, danger) =>
    modal({ title, body: message, actions: [{ label: 'Cancelar', cls: 'secondary', value: false }, { label: okLabel || 'Confirmar', cls: danger ? 'danger' : 'primary', value: true }] }).then((v) => v === true);

  function download(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /** Impressão / salvar em PDF de um conteúdo HTML. */
  function printHtml(title, innerHtml) {
    let area = $('#print-area');
    if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
    area.innerHTML = `<div class="print-head"><strong>RIOSFARMA — Gestão de Estoque e Pulmão</strong><h1>${esc(title)}</h1><div>Gerado em ${esc(RF.util.fmtDateTime(new Date().toISOString()))}</div></div>${innerHtml}`;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); area.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => { window.print(); setTimeout(done, 500); }, 50);
  }

  /** Imprime a página atual como relatório: indicadores, mapas e cartões como aparecem na tela,
   *  e cada tabela com TODOS os registros filtrados (sem paginação). Controles interativos são omitidos. */
  function printPage(el, title) {
    const clone = el.cloneNode(true);
    const orig = [...el.querySelectorAll('.dt')];
    [...clone.querySelectorAll('.dt')].forEach((c, i) => {
      const o = orig[i];
      const box = document.createElement('div');
      box.className = 'print-dt';
      box.innerHTML = o && o.__printTable ? o.__printTable(true) : '';
      c.replaceWith(box);
    });
    clone.querySelectorAll('details').forEach((d) => { if (!d.open) d.remove(); });
    clone.querySelectorAll('.page-actions, .filters-bar, .seg, form, .maint-actions, .row-actions, .dt-search, input, select, textarea, [data-noprint], .print-hide').forEach((x) => x.remove());
    clone.querySelectorAll('.page-head h1').forEach((x) => x.remove());
    RF.ui.printHtml(title, `<div class="print-page">${clone.innerHTML}</div>`);
  }

  const pill = (text, kind, icon) => raw(`<span class="pill ${esc(kind || '')}">${icon ? `<span aria-hidden="true">${esc(icon)}</span> ` : ''}${esc(text)}</span>`);

  function progress(container) {
    container.innerHTML = '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="bar"></div></div><div class="progress-msg"></div>';
    const bar = container.querySelector('.bar'), msg = container.querySelector('.progress-msg'), pb = container.querySelector('.progress');
    return (pct, text) => { bar.style.width = Math.max(0, Math.min(100, pct)) + '%'; pb.setAttribute('aria-valuenow', pct); if (text) msg.textContent = text; };
  }

  RF.ui = Object.assign(RF.ui || {}, { $, $$, html, raw, toast, modal, confirm, download, printHtml, printPage, pill, progress });
})(window);
