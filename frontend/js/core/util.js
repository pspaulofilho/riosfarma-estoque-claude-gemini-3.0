/* RIOSFARMA — utilitários gerais (texto, números, datas).
 * Fonte única para formatação e conversão de datas usadas por todo o sistema. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});

  const esc = (v) =>
    String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Remove acentos, deixa minúsculo e somente letras/números. */
  const norm = (v) =>
    String(v == null ? '' : v)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  /** Texto para pesquisa: sem acentos, minúsculo, espaços preservados. */
  const fold = (v) =>
    String(v == null ? '' : v)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();

  const upperNoAccent = (v) => fold(v).toUpperCase().trim();

  const nf = new Intl.NumberFormat('pt-BR');
  const fmtNum = (n) => (n == null || n === '' || !isFinite(n) ? '—' : nf.format(n));

  const pad2 = (n) => String(n).padStart(2, '0');

  /* ---------- Datas (sempre ISO yyyy-mm-dd internamente) ---------- */
  function isoFromParts(y, m, d) {
    y = +y; m = +m; d = +d;
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
  }

  function lastDay(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  /** Converte vários formatos de data para ISO. Retorna null se vazio, undefined se inválido. */
  function parseDate(v) {
    if (v == null) return null;
    if (v instanceof Date) {
      if (isNaN(v)) return undefined;
      return isoFromParts(v.getFullYear(), v.getMonth() + 1, v.getDate());
    }
    if (typeof v === 'number') {
      if (!isFinite(v) || v <= 0) return undefined;
      // Número de série do Excel (sistema 1900)
      if (v > 20000 && v < 120000) {
        const ms = Math.round((v - 25569) * 86400000);
        const d = new Date(ms);
        return isoFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      }
      return undefined;
    }
    const s = String(v).trim();
    if (!s) return null;
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/))) return isoFromParts(m[1], m[2], m[3]) || undefined;
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})(?:\s.*)?$/))) {
      let y = +m[3];
      if (m[3].length === 2) y += 2000;
      return isoFromParts(y, m[2], m[1]) || undefined;
    }
    // mm/aaaa ou mm/aa → último dia do mês
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{4}|\d{2})$/))) {
      let y = +m[2];
      if (m[2].length === 2) y += 2000;
      const mo = +m[1];
      if (mo < 1 || mo > 12) return undefined;
      return isoFromParts(y, mo, lastDay(y, mo)) || undefined;
    }
    if (/^\d+(\.\d+)?$/.test(s)) return parseDate(Number(s));
    return undefined;
  }

  const fmtDate = (iso) => {
    if (!iso) return '—';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso);
  };

  const fmtDateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  /** Data local de hoje em ISO. */
  const today = (now) => {
    const d = now || new Date();
    return isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };

  /** Soma meses de calendário a uma data ISO (dia ajustado ao fim do mês quando necessário). */
  function addMonths(iso, months) {
    const [y, m, d] = iso.split('-').map(Number);
    const total = y * 12 + (m - 1) + months;
    const ny = Math.floor(total / 12);
    const nm = (total % 12) + 1;
    return isoFromParts(ny, nm, Math.min(d, lastDay(ny, nm)));
  }

  const daysBetween = (aIso, bIso) => Math.round((Date.parse(bIso + 'T00:00:00Z') - Date.parse(aIso + 'T00:00:00Z')) / 86400000);

  const stamp = () => new Date().toISOString();

  /** Converte quantidade (aceita "1.234", "1.234,5", "1234.5"). */
  function parseQty(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    let s = String(v == null ? '' : v).trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  /** Texto de célula preservando zeros à esquerda. */
  function cellText(v) {
    if (v == null) return '';
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
    if (v instanceof Date) return today(v);
    return String(v).trim();
  }

  const tick = () => new Promise((r) => setTimeout(r, 0));

  const debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  const deepClone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

  const groupBy = (arr, keyFn) => {
    const m = new Map();
    for (const x of arr) {
      const k = keyFn(x);
      let a = m.get(k);
      if (!a) m.set(k, (a = []));
      a.push(x);
    }
    return m;
  };

  RF.util = {
    esc, norm, fold, upperNoAccent, fmtNum, pad2, parseDate, fmtDate, fmtDateTime, today, addMonths,
    daysBetween, stamp, parseQty, cellText, tick, debounce, uid, deepClone, groupBy, isoFromParts,
  };
})(typeof window !== 'undefined' ? window : globalThis);
