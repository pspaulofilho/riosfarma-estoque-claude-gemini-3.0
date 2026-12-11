/* RIOSFARMA — Persistência em IndexedDB.
 * Banco: "riosfarma-gestao" (o banco antigo "riosfarma-pulmao-local-v1" nunca é apagado; ver migrate.js).
 * Stores:
 *   kv       → chave/valor (users, settings, fixed, positions, blocked, controlledCodes, lastImport, schema, legacy...)
 *   stock    → chave "current": lista completa do estoque atual (substituída atomicamente a cada importação)
 *   imports  → histórico de importações (keyPath "id", autoincremento), com snapshot do estoque aplicado */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});

  const DB_NAME_DEFAULT = 'riosfarma-gestao';
  const DB_VERSION = 1;
  let dbName = DB_NAME_DEFAULT;
  let dbp = null;

  function idb() {
    const f = g.indexedDB;
    if (!f) throw new Error('Este navegador não oferece IndexedDB. Use Chrome ou Edge atualizados.');
    return f;
  }

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const q = idb().open(dbName, DB_VERSION);
      q.onupgradeneeded = (ev) => {
        const d = q.result;
        // Migrações estruturais por versão (nunca apagam stores existentes)
        if (ev.oldVersion < 1) {
          d.createObjectStore('kv');
          d.createObjectStore('stock');
          d.createObjectStore('imports', { keyPath: 'id', autoIncrement: true });
        }
      };
      q.onsuccess = () => {
        const d = q.result;
        d.onversionchange = () => { d.close(); dbp = null; };
        res(d);
      };
      q.onerror = () => rej(q.error);
      q.onblocked = () => rej(new Error('Banco de dados bloqueado por outra aba. Feche as outras abas do sistema.'));
    });
    return dbp;
  }

  const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  async function get(store, key) {
    const d = await open();
    return reqP(d.transaction(store).objectStore(store).get(key));
  }

  async function getAll(store) {
    const d = await open();
    return reqP(d.transaction(store).objectStore(store).getAll());
  }

  async function getAllKv() {
    const d = await open();
    const st = d.transaction('kv').objectStore('kv');
    const [keys, vals] = await Promise.all([reqP(st.getAllKeys()), reqP(st.getAll())]);
    const o = {};
    keys.forEach((k, i) => (o[k] = vals[i]));
    return o;
  }

  /** Executa várias operações numa única transação (atômica: tudo ou nada). */
  async function tx(stores, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(stores, 'readwrite');
      let out;
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Transação cancelada'));
      try {
        const api = {
          put: (store, value, key) => (key === undefined ? t.objectStore(store).put(value) : t.objectStore(store).put(value, key)),
          add: (store, value) => t.objectStore(store).add(value),
          del: (store, key) => t.objectStore(store).delete(key),
          clear: (store) => t.objectStore(store).clear(),
          get: (store, key) => reqP(t.objectStore(store).get(key)),
          getAll: (store) => reqP(t.objectStore(store).getAll()),
          setResult: (v) => (out = v),
          abort: () => t.abort(),
        };
        const r = fn(api);
        if (r && typeof r.then === 'function') r.catch((e) => { try { t.abort(); } catch (_) {} rej(e); });
      } catch (e) {
        try { t.abort(); } catch (_) {}
        rej(e);
      }
    });
  }

  const putKv = (key, value) => tx(['kv'], (t) => t.put('kv', value, key));

  /** Lê o banco legado sem alterá-lo. Retorna null se não existir. */
  function readLegacy(name) {
    name = name || 'riosfarma-pulmao-local-v1';
    return new Promise((res) => {
      let created = false;
      let q;
      try { q = idb().open(name); } catch (_) { return res(null); }
      q.onupgradeneeded = (ev) => {
        // O banco não existia: abortar para não criá-lo
        created = ev.oldVersion === 0;
        try { q.transaction.abort(); } catch (_) {}
      };
      q.onsuccess = () => {
        const d = q.result;
        if (created || !d.objectStoreNames.contains('data')) { d.close(); return res(null); }
        const r = d.transaction('data').objectStore('data').get('main');
        r.onsuccess = () => { d.close(); res(r.result || null); };
        r.onerror = () => { d.close(); res(null); };
      };
      q.onerror = () => res(null);
    });
  }

  function useDatabase(name) {
    if (dbp) dbp.then((d) => d.close()).catch(() => {});
    dbp = null;
    dbName = name || DB_NAME_DEFAULT;
  }

  RF.db = { open, get, getAll, getAllKv, tx, putKv, readLegacy, useDatabase, get name() { return dbName; }, DB_NAME_DEFAULT };
})(typeof window !== 'undefined' ? window : globalThis);
