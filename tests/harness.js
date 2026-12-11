/* Carrega os scripts do frontend num contexto isolado do Node (sem navegador),
 * com IndexedDB simulado (fake-indexeddb) e WebCrypto do Node. Nunca toca o banco real do usuário. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FRONT = path.join(ROOT, 'frontend');

const CORE_SCRIPTS = [
  'js/core/util.js', 'js/domain/physical.js', 'js/domain/suggestions.js', 'js/domain/analysis.js',
  'js/core/db.js', 'js/core/migrate.js', 'js/core/store.js', 'js/core/auth.js', 'js/core/theme.js',
  'js/import/mapping.js', 'js/import/validate.js', 'js/import/readers.js',
];

function createContext() {
  const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
  const mem = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() };
  };
  const ctx = {
    console, setTimeout, clearTimeout, TextEncoder, TextDecoder, Intl, Date, Math, JSON, Promise, Map, Set, Uint8Array, ArrayBuffer, DataView,
    indexedDB, IDBKeyRange, crypto: require('crypto').webcrypto, localStorage: mem(), sessionStorage: mem(), structuredClone,
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const s of CORE_SCRIPTS) vm.runInContext(fs.readFileSync(path.join(FRONT, s), 'utf8'), ctx, { filename: s });
  ctx.XLSX = require(path.join(ROOT, 'node_modules', 'xlsx'));
  return ctx;
}

/** Lê uma planilha real com SheetJS no mesmo formato produzido por readers.js. */
function readSheetLikeBrowser(XLSX, file) {
  const buf = fs.readFileSync(file);
  const names = XLSX.read(buf, { type: 'buffer', bookSheets: true }).SheetNames;
  const detailed = names.find((n) => /base\s*de\s*dados/i.test(n));
  const toRead = detailed ? [detailed] : names;
  const wb = XLSX.read(buf, { type: 'buffer', sheets: toRead, dense: true });
  return toRead.map((name) => ({
    name,
    raw: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: true }),
    text: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '', blankrows: true }),
  }));
}

module.exports = { createContext, readSheetLikeBrowser, ROOT, FRONT, CORE_SCRIPTS };
