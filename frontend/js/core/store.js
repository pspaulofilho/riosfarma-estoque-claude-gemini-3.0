/* RIOSFARMA — Estado da aplicação e operações persistentes.
 * Toda alteração passa por aqui: grava no IndexedDB (transação atômica) e depois atualiza a memória.
 * A análise é calculada uma vez por versão do estado (cache). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;

  const SNAPSHOT_RETENTION = 40; // importações mais recentes que mantêm cópia restaurável do estoque

  const state = {
    loaded: false, version: 0,
    users: [], fixed: {}, positions: [], blocked: {}, controlledCodes: {}, lastImport: null, stock: [], settings: {},
  };
  let cache = { version: -1, day: null, value: null };
  const listeners = new Set();

  function changed() {
    state.version++;
    for (const fn of listeners) try { fn(); } catch (e) { console.error(e); }
  }

  async function load() {
    const kv = await RF.db.getAllKv();
    state.users = kv.users || [];
    state.fixed = kv.fixed || {};
    state.positions = kv.positions || [];
    state.blocked = kv.blocked || {};
    state.controlledCodes = kv.controlledCodes || {};
    state.lastImport = kv.lastImport || null;
    state.settings = kv.settings || {};
    state.migration = kv.migration || null;
    state.stock = (await RF.db.get('stock', 'current')) || [];
    state.loaded = true;
    changed();
  }

  function analysis() {
    const day = U.today();
    if (cache.version !== state.version || cache.day !== day) {
      cache = { version: state.version, day, value: RF.analysis.analyze(state, { today: day }) };
    }
    return cache.value;
  }

  function mergePositions(current, records) {
    const s = new Set(current);
    for (const r of records) if (P.isWellFormed(r.endereco) && !P.isExcludedStreet(r.endereco)) s.add(r.endereco.slice(0, 5));
    return [...s].sort();
  }

  /** Substitui integralmente o estoque (atômico). */
  async function applyImport({ records, arquivo, usuario, modelo, descartadas, ignorados, observacoes }) {
    if (!Array.isArray(records) || !records.length) throw new Error('Nenhum registro válido para aplicar.');
    const positions = mergePositions(state.positions, records);
    const lastImport = {
      data: U.stamp(), arquivo, usuario, quantidade: records.length, modelo: modelo || '',
      errosDesconsiderados: (descartadas || []).length, unidades: records.reduce((s, r) => s + (Number(r.estoque) > 0 ? Number(r.estoque) : 0), 0),
      ignorados: ignorados || null, observacoes: observacoes || [],
    };
    const entry = { ...lastImport, linhasDesconsideradas: descartadas || [], modo: 'substituição completa', snapshot: records };
    const id = await RF.db.tx(['kv', 'stock', 'imports'], async (t) => {
      t.put('stock', records, 'current');
      t.put('kv', positions, 'positions');
      t.put('kv', lastImport, 'lastImport');
      const r = t.add('imports', entry);
      r.onsuccess = () => t.setResult(r.result);
    });
    state.stock = records;
    state.positions = positions;
    state.lastImport = { ...lastImport, id };
    changed();
    pruneSnapshots().catch(() => {});
    return id;
  }

  async function listImports() {
    const all = await RF.db.getAll('imports');
    return all.sort((a, b) => b.id - a.id);
  }

  async function pruneSnapshots() {
    const all = await listImports();
    const old = all.filter((x) => x.snapshot).slice(SNAPSHOT_RETENTION);
    if (!old.length) return;
    await RF.db.tx(['imports'], (t) => {
      for (const x of old) t.put('imports', { ...x, snapshot: null, snapshotRemovido: true });
    });
  }

  /** Restaura somente o estoque de uma importação anterior (cadastro fixo preservado). */
  async function restoreImport(id, usuario) {
    const entry = await RF.db.get('imports', id);
    if (!entry || !Array.isArray(entry.snapshot)) throw new Error('Esta importação não possui cópia restaurável do estoque.');
    const records = entry.snapshot;
    return applyImport({
      records, arquivo: `Restauração da importação nº ${id} (${entry.arquivo || ''})`, usuario, modelo: 'restauração',
      descartadas: [], observacoes: [`Estoque restaurado a partir da importação de ${U.fmtDateTime(entry.data)}. Cadastro fixo preservado.`],
    });
  }

  async function saveKv(key, value) {
    await RF.db.putKv(key, value);
    state[key] = value;
    changed();
  }

  async function saveFixed(fixed) {
    const positions = [...new Set([...state.positions, ...Object.keys(fixed).filter((a) => P.isOperational(a)).map((a) => a.slice(0, 5))])].sort();
    await RF.db.tx(['kv'], (t) => {
      t.put('kv', fixed, 'fixed');
      t.put('kv', positions, 'positions');
    });
    state.fixed = fixed;
    state.positions = positions;
    changed();
  }

  const saveControlled = (codes) => saveKv('controlledCodes', codes);
  const saveUsers = (users) => saveKv('users', users);
  const saveSettings = (s) => saveKv('settings', { ...state.settings, ...s });

  /* ---------------- Backup e restauração ---------------- */
  async function buildBackup() {
    const kv = await RF.db.getAllKv();
    const stock = (await RF.db.get('stock', 'current')) || [];
    const imports = await RF.db.getAll('imports');
    return { app: 'RIOSFARMA', tipo: 'backup-completo', formato: 2, criadoEm: U.stamp(), banco: RF.db.name, kv, stock, imports };
  }

  /** Valida um backup e devolve um resumo. Aceita backups desta versão e do sistema anterior. */
  function inspectBackup(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('Arquivo de backup inválido.');
    if (obj.app === 'RIOSFARMA' && obj.tipo === 'backup-completo') {
      if (!obj.kv || !Array.isArray(obj.stock) || !Array.isArray(obj.imports)) throw new Error('Backup incompleto: faltam dados obrigatórios.');
      if (!Array.isArray(obj.kv.users) || !obj.kv.users.length) throw new Error('Backup sem contas de acesso.');
      for (const u of obj.kv.users) if (!u.username || !u.salt || !u.hash) throw new Error('Backup com conta de acesso inválida.');
      return { tipo: 'atual', criadoEm: obj.criadoEm, usuarios: obj.kv.users.length, estoque: obj.stock.length, fixos: Object.keys(obj.kv.fixed || {}).length, historico: obj.imports.length, data: obj };
    }
    const legacy = obj.data && obj.data.users ? obj.data : obj; // backup antigo
    if (Array.isArray(legacy.users) && Array.isArray(legacy.stock)) {
      const m = RF.migrate.fromLegacy(legacy);
      if (!m.users.length) throw new Error('Backup antigo sem contas de acesso válidas.');
      return { tipo: 'sistema anterior', criadoEm: null, usuarios: m.users.length, estoque: m.stock.length, fixos: Object.keys(m.fixed).length, historico: m.imports.length, legacy: m };
    }
    throw new Error('O arquivo não é um backup do sistema RIOSFARMA.');
  }

  async function restoreBackup(info) {
    await RF.db.tx(['kv', 'stock', 'imports'], (t) => {
      t.clear('kv');
      t.clear('stock');
      t.clear('imports');
      if (info.data) {
        const d = info.data;
        for (const [k, v] of Object.entries(d.kv)) t.put('kv', v, k);
        t.put('kv', RF.migrate.normalizeUsers(d.kv.users), 'users');
        t.put('kv', RF.migrate.SCHEMA, 'schema');
        t.put('stock', d.stock, 'current');
        for (const i of d.imports) t.put('imports', i);
      } else {
        const m = info.legacy;
        t.put('kv', m.users, 'users');
        t.put('kv', m.fixed, 'fixed');
        t.put('kv', m.positions, 'positions');
        t.put('kv', m.blocked, 'blocked');
        t.put('kv', m.controlledCodes, 'controlledCodes');
        t.put('kv', m.lastImport, 'lastImport');
        t.put('kv', m.legacy, 'legacy');
        t.put('kv', RF.migrate.SCHEMA, 'schema');
        t.put('stock', m.stock, 'current');
        for (const i of m.imports) t.add('imports', i);
      }
    });
    await load();
  }

  RF.store = {
    state, load, analysis, applyImport, listImports, restoreImport, saveFixed, saveControlled, saveUsers, saveSettings,
    buildBackup, inspectBackup, restoreBackup, onChange: (fn) => listeners.add(fn), SNAPSHOT_RETENTION,
  };
})(typeof window !== 'undefined' ? window : globalThis);
