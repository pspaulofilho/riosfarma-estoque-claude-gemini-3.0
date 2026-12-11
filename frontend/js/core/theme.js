/* RIOSFARMA — Temas. Somente dois: "vivo" (Claro vivo) e "escuro" (Escuro).
 * Preferências antigas ("light", "accessible", "dark") são convertidas. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const KEY = 'rios_theme';
  const THEMES = { vivo: 'Claro vivo', escuro: 'Escuro' };

  const normalize = (t) => (t === 'escuro' || t === 'dark' ? 'escuro' : 'vivo');

  function get() {
    try { return normalize(g.localStorage.getItem(KEY)); } catch (_) { return 'vivo'; }
  }

  function apply(t) {
    t = normalize(t);
    if (g.document) g.document.documentElement.dataset.theme = t;
    try { g.localStorage.setItem(KEY, t); } catch (_) {}
    return t;
  }

  RF.theme = { THEMES, get, apply, normalize, init: () => apply(get()) };
})(typeof window !== 'undefined' ? window : globalThis);
