/* RIOSFARMA — Migrações de dados.
 * 1) Na primeira abertura, importa o banco antigo (v1–v7, "riosfarma-pulmao-local-v1") sem apagá-lo:
 *    usuários e senhas (hash PBKDF2), estoque, histórico, cadastro fixo e detalhes, base física e bloqueios.
 * 2) Normaliza perfis para "Empilhador" e renomeia "Rios" → "RiosFarma" quando não houver conflito.
 * 3) Converte a preferência de tema antiga (claro comum → Claro vivo).
 * Também converte backups do sistema antigo na restauração. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;

  const SCHEMA = 2;

  /** Conta padrão das versões anteriores (mesmo hash/salt: a senha conhecida pela empresa é preservada). */
  const STANDARD_ACCOUNT = { salt: '8d8a4a89ea4d8fdc3d718e82702085bf', hash: '501e8ffea66e4c617ffacb7a5522b8a4cdfb20243846cfc53d36a60eb27c4d6f' };

  function normalizeUsers(users) {
    const out = [];
    const seen = new Set();
    for (const u of users || []) {
      if (!u || !u.username || !u.hash || !u.salt) continue;
      const name = String(u.username).trim();
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ username: name, salt: u.salt, hash: u.hash, role: 'Empilhador', createdAt: u.createdAt || U.stamp(), legacyRole: u.role && u.role !== 'Empilhador' ? u.role : u.legacyRole });
    }
    const rios = out.find((u) => u.username === 'Rios');
    if (rios && !out.some((u) => u.username === 'RiosFarma')) rios.username = 'RiosFarma';
    return out;
  }

  function normalizeRecord(r, i) {
    const endereco = P.normalizeAddr(r.endereco) || String(r.endereco || '').trim();
    const seq = r.sequencia == null || r.sequencia === '' ? null : Number(r.sequencia);
    const val = U.parseDate(r.validade);
    return {
      endereco, codigo: U.cellText(r.codigo), descricao: String(r.descricao || ''), fornecedor: String(r.fornecedor || ''),
      lote: U.cellText(r.lote), validade: val || null, sequencia: Number.isInteger(seq) && seq >= 1 ? seq : null,
      estoque: Number(r.estoque) || 0, classificacao: String(r.classificacao || ''), grupo: String(r.grupo || ''),
      linha: r.linha || i + 1,
    };
  }

  /** Converte o objeto do sistema antigo (store "data", chave "main") para o modelo atual. */
  function fromLegacy(s) {
    const fixed = {};
    for (const [a, code] of Object.entries(s.fixed || {})) {
      const addr = P.normalizeAddr(a);
      if (!addr || !code) continue;
      const det = (s.fixedDetails || {})[a] || {};
      fixed[addr] = { codigo: String(code), descricao: det.descricao || '', flowrack: det.flowrack || '', obs: det.obs || '' };
    }
    const positions = new Set();
    const blocked = {};
    for (const src of [s.locations || {}, s.archivedLocations || {}]) {
      for (const [a, loc] of Object.entries(src)) {
        const addr = P.normalizeAddr(a);
        if (!addr || P.isExcludedStreet(addr)) continue;
        positions.add(addr.slice(0, 5));
        if (loc && loc.bloqueado) blocked[addr] = true;
      }
    }
    const stock = (s.stock || []).map(normalizeRecord);
    for (const r of stock) if (P.isWellFormed(r.endereco) && !P.isExcludedStreet(r.endereco)) positions.add(r.endereco.slice(0, 5));
    const imports = (s.imports || []).map((i) => ({
      legacyId: i.id, data: i.data, usuario: i.usuario || '', arquivo: i.arquivo || '', quantidade: i.quantidade || 0,
      errosDesconsiderados: i.errosDesconsiderados || 0, linhasDesconsideradas: i.linhasDesconsideradas || [], modo: i.modo || 'completo',
      origem: 'sistema anterior', snapshot: Array.isArray(i.snapshot) ? i.snapshot.map(normalizeRecord) : null,
    }));
    const controlledCodes = {};
    for (const r of s.stock || []) if (U.upperNoAccent(r.grupo).startsWith('CONTROLADO')) controlledCodes[String(r.codigo)] = { descricao: r.descricao || '', origem: 'grupo do relatório antigo' };
    const last = imports[0];
    return {
      users: normalizeUsers(s.users),
      fixed, positions: [...positions].sort(), blocked, controlledCodes,
      stock, imports: imports.slice().reverse(), // armazenados do mais antigo ao mais recente
      lastImport: last ? { data: last.data, arquivo: last.arquivo, usuario: last.usuario, quantidade: last.quantidade, errosDesconsiderados: last.errosDesconsiderados } : (stock.length ? { data: null, arquivo: 'Estoque migrado do sistema anterior', quantidade: stock.length } : null),
      legacy: { audit: (s.audit || []).slice(0, 2000), config: s.config || {}, tasks: s.tasks || [], inventory: s.inventory || [], stockCoverage: s.stockCoverage || null, migratedAt: U.stamp() },
    };
  }

  function migrateTheme() {
    try {
      const t = g.localStorage && g.localStorage.getItem('rios_theme');
      if (t && t !== 'vivo' && t !== 'escuro') g.localStorage.setItem('rios_theme', t === 'dark' || t === 'escuro' ? 'escuro' : 'vivo');
    } catch (_) {}
  }

  /** Garante que o banco atual está inicializado e migrado. Nunca apaga dados. */
  async function ensure() {
    migrateTheme();
    const kv = await RF.db.getAllKv();
    if (kv.schema >= SCHEMA) return { migrated: false };

    if (!kv.schema) {
      // Primeira abertura desta versão
      const legacy = await RF.db.readLegacy();
      if (legacy && (legacy.users || legacy.stock)) {
        const m = fromLegacy(legacy);
        if (!m.users.length) m.users.push({ username: 'RiosFarma', ...STANDARD_ACCOUNT, role: 'Empilhador', createdAt: U.stamp() });
        await RF.db.tx(['kv', 'stock', 'imports'], (t) => {
          t.put('kv', m.users, 'users');
          t.put('kv', m.fixed, 'fixed');
          t.put('kv', m.positions, 'positions');
          t.put('kv', m.blocked, 'blocked');
          t.put('kv', m.controlledCodes, 'controlledCodes');
          t.put('kv', m.lastImport, 'lastImport');
          t.put('kv', m.legacy, 'legacy');
          t.put('kv', { migratedFrom: 'riosfarma-pulmao-local-v1', at: U.stamp() }, 'migration');
          t.put('stock', m.stock, 'current');
          for (const i of m.imports) t.add('imports', i);
          t.put('kv', SCHEMA, 'schema');
        });
        return { migrated: true, from: 'legacy' };
      }
      await RF.db.tx(['kv', 'stock'], (t) => {
        t.put('kv', [{ username: 'RiosFarma', ...STANDARD_ACCOUNT, role: 'Empilhador', createdAt: U.stamp() }], 'users');
        t.put('kv', {}, 'fixed');
        t.put('kv', [], 'positions');
        t.put('kv', {}, 'blocked');
        t.put('kv', {}, 'controlledCodes');
        t.put('kv', null, 'lastImport');
        t.put('stock', [], 'current');
        t.put('kv', SCHEMA, 'schema');
      });
      return { migrated: false, fresh: true };
    }

    // Migrações futuras de esquema: kv.schema < SCHEMA
    await RF.db.tx(['kv'], (t) => {
      t.put('kv', normalizeUsers(kv.users), 'users');
      t.put('kv', SCHEMA, 'schema');
    });
    return { migrated: true, from: kv.schema };
  }

  RF.migrate = { ensure, fromLegacy, normalizeUsers, normalizeRecord, STANDARD_ACCOUNT, SCHEMA };
})(typeof window !== 'undefined' ? window : globalThis);
