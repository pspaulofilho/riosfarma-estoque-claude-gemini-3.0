/* RIOSFARMA — Validação de linhas importadas.
 * Converte linhas da planilha em registros de estoque (ou do cadastro fixo), separando:
 *   válidos · erros (com linha, motivo e dados) · ignorados com motivo (outros setores, catálogo sem saldo,
 *   cabeçalhos repetidos, rodapés, linhas vazias). Nada é descartado em silêncio: tudo é contado e exibido. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { norm } = U;

  const SECTORS = ['PULMAO', 'FLOWRACK', 'SEGREGADO', 'STAGING'];
  const FOOTER_RE = /\b(total|p[aá]gina|pag\.|emitido|impresso|gerado em|relat[oó]rio|registros|usu[aá]rio:)/i;

  function cellOf(sheet, r, idx, preferText) {
    if (idx == null) return '';
    const raw = sheet.raw[r] ? sheet.raw[r][idx] : '';
    const txt = sheet.text[r] ? sheet.text[r][idx] : '';
    if (preferText) {
      // números inteiros armazenados como número: usar texto formatado preserva zeros à esquerda do formato
      if (typeof raw === 'number' && txt !== '' && txt != null && /^\d+$/.test(String(txt).trim())) return String(txt).trim();
      return U.cellText(raw === '' || raw == null ? txt : raw);
    }
    return raw === '' || raw == null ? txt : raw;
  }

  function rowData(sheet, r, header) {
    const o = {};
    const row = sheet.text[r] || [];
    header.forEach((h, i) => {
      const v = row[i];
      if (v !== '' && v != null) o[String(h || `Coluna ${i + 1}`)] = v;
    });
    return o;
  }

  function isEmptyRow(row) {
    return !row || row.every((c) => c === '' || c == null || String(c).trim() === '');
  }

  function isRepeatedHeader(row, headerNorm) {
    let hits = 0;
    for (const c of row || []) if (c && headerNorm.has(norm(c))) hits++;
    return hits >= 3;
  }

  /** Valida o relatório de estoque. */
  function validateStock(sheet, headerRow, map) {
    const header = sheet.text[headerRow] || [];
    const headerNorm = new Set(header.map(norm).filter(Boolean));
    const sectorActive = map.classificacao != null && (() => {
      for (let r = headerRow + 1; r < Math.min(sheet.text.length, headerRow + 5000); r++) {
        const s = U.upperNoAccent(cellOf(sheet, r, map.classificacao, true));
        if (SECTORS.includes(s)) return true;
      }
      return false;
    })();
    const hasSeq = map.sequencia != null;
    const records = [], errors = [];
    const ignored = { setores: {}, catalogo: 0, cabecalhos: 0, rodapes: 0, vazias: 0, continuacoes: 0 };
    let semSequencia = 0;
    let lastRec = null;

    for (let r = headerRow + 1; r < sheet.text.length; r++) {
      const row = sheet.text[r];
      const linha = r + 1;
      if (isEmptyRow(row)) { ignored.vazias++; lastRec = null; continue; }
      if (isRepeatedHeader(row, headerNorm)) { ignored.cabecalhos++; lastRec = null; continue; }

      const codigo = cellOf(sheet, r, map.codigo, true);
      const enderecoTxt = cellOf(sheet, r, map.endereco, true);
      const estoqueRaw = cellOf(sheet, r, map.estoque, false);
      const nonEmpty = (row || []).filter((c) => String(c == null ? '' : c).trim() !== '').length;

      if (!codigo && !enderecoTxt && (estoqueRaw === '' || estoqueRaw == null)) {
        const joined = (row || []).join(' ');
        if (FOOTER_RE.test(joined) || nonEmpty <= 1 && !lastRec) { ignored.rodapes++; continue; }
        const desc = map.descricao != null ? cellOf(sheet, r, map.descricao, true) : '';
        if (lastRec && desc && nonEmpty <= 2) { lastRec.descricao = (lastRec.descricao + ' ' + desc).trim(); ignored.continuacoes++; continue; }
      }
      if (nonEmpty <= 2 && FOOTER_RE.test((row || []).join(' ')) && !P.normalizeAddr(enderecoTxt)) { ignored.rodapes++; continue; }

      if (sectorActive) {
        const s = U.upperNoAccent(cellOf(sheet, r, map.classificacao, true));
        if (s && s !== 'PULMAO') { ignored.setores[s] = (ignored.setores[s] || 0) + 1; lastRec = null; continue; }
      }

      const qty = U.parseQty(estoqueRaw);
      if (!enderecoTxt && (estoqueRaw === '' || qty === 0)) { ignored.catalogo++; lastRec = null; continue; }

      const motivos = [];
      if (!codigo) motivos.push('Código do produto ausente');
      const endereco = P.normalizeAddr(enderecoTxt);
      if (!enderecoTxt) motivos.push('Endereço ausente');
      else if (!endereco) motivos.push(`Endereço fora do padrão RR.PP.AA (“${enderecoTxt}”)`);
      else if (!P.isWellFormed(endereco)) motivos.push(`Endereço inválido: altura acima de 06 ou rua/posição zero (“${endereco}”)`);
      if (estoqueRaw === '' || estoqueRaw == null) motivos.push('Estoque ausente');
      else if (!isFinite(qty)) motivos.push(`Estoque não numérico (“${estoqueRaw}”)`);
      else if (qty < 0) motivos.push('Estoque negativo');

      let sequencia = null;
      if (hasSeq) {
        const sv = cellOf(sheet, r, map.sequencia, false);
        const sn = typeof sv === 'number' ? sv : String(sv).trim() === '' ? NaN : Number(String(sv).trim().replace(',', '.'));
        if (String(sv).trim() === '') motivos.push('Sequência ausente');
        else if (!Number.isInteger(sn) || sn < 1) motivos.push(`Sequência inválida (“${sv}”): deve ser inteiro positivo`);
        else sequencia = sn;
      }

      let validade = null;
      if (map.validade != null) {
        const vv = cellOf(sheet, r, map.validade, false);
        validade = U.parseDate(vv);
        if (validade === undefined) motivos.push(`Validade inválida (“${vv}”)`);
      }

      if (motivos.length) {
        errors.push({ linha, motivo: motivos.join('; '), dados: rowData(sheet, r, header) });
        lastRec = null;
        continue;
      }
      if (!hasSeq && qty > 0) semSequencia++;
      const rec = {
        endereco, codigo: String(codigo),
        descricao: map.descricao != null ? String(cellOf(sheet, r, map.descricao, true)) : '',
        fornecedor: map.fornecedor != null ? String(cellOf(sheet, r, map.fornecedor, true)) : '',
        lote: map.lote != null ? String(cellOf(sheet, r, map.lote, true)) : '',
        validade: validade || null, sequencia, estoque: qty,
        classificacao: map.classificacao != null ? String(cellOf(sheet, r, map.classificacao, true)) : '',
        grupo: map.grupo != null ? String(cellOf(sheet, r, map.grupo, true)) : '',
        linha,
      };
      records.push(rec);
      lastRec = rec;
    }

    // Informações de conferência (não são erros)
    const rua07 = records.filter((x) => P.isExcludedStreet(x.endereco)).length;
    const alturaInexistente = records.filter((x) => P.classify(x.endereco) === 'fora-do-mapa' && x.estoque > 0);
    const keys = new Map();
    let duplicados = 0;
    for (const x of records) {
      const k = [x.endereco, x.codigo, x.lote, x.validade, x.sequencia].join('|');
      if (keys.has(k)) duplicados++;
      keys.set(k, true);
    }
    return { records, errors, ignored, sectorActive, hasSeq, semSequencia, rua07, alturaInexistente, duplicados };
  }

  /** Compara com o estoque atual: novos, anteriores ausentes, alterados. */
  function compare(current, incoming) {
    const key = (x) => [x.endereco, x.codigo, x.lote, x.validade || '', x.sequencia == null ? '' : x.sequencia].join('|');
    const sum = (arr) => {
      const m = new Map();
      for (const x of arr) {
        const k = key(x);
        const v = m.get(k);
        if (v) v.estoque += Number(x.estoque);
        else m.set(k, { ...x, estoque: Number(x.estoque) });
      }
      return m;
    };
    const a = sum(current), b = sum(incoming);
    const novos = [], ausentes = [], alterados = [];
    for (const [k, v] of b) {
      const o = a.get(k);
      if (!o) novos.push(v);
      else if (o.estoque !== v.estoque) alterados.push({ ...v, estoqueAnterior: o.estoque });
    }
    for (const [k, v] of a) if (!b.has(k)) ausentes.push(v);
    return { novos, ausentes, alterados };
  }

  /** Valida o cadastro fixo (COD, DESCRIÇÃO, END, END FIXO). */
  function validateFixed(sheet, headerRow, map, shared) {
    const header = sheet.text[headerRow] || [];
    const headerNorm = new Set(header.map(norm).filter(Boolean));
    const items = [], errors = [];
    const ignored = { vazias: 0, cabecalhos: 0, repetidos: 0, titulos: 0 };
    const seen = (shared && shared.seen) || new Map();
    const aba = shared ? sheet.name : undefined;
    for (let r = headerRow + 1; r < sheet.text.length; r++) {
      const row = sheet.text[r];
      const linha = r + 1;
      if (isEmptyRow(row)) { ignored.vazias++; continue; }
      if (isRepeatedHeader(row, headerNorm)) { ignored.cabecalhos++; continue; }
      const codigo = cellOf(sheet, r, map.codigo, true);
      const endTxt = cellOf(sheet, r, map.endereco, true);
      const endereco = P.normalizeAddr(endTxt);
      if (!codigo && !endTxt) { ignored.titulos++; continue; } // título de seção (ex.: "NOVOS ENDEREÇOS")
      const motivos = [];
      if (!codigo) motivos.push('COD ausente');
      if (!endTxt) motivos.push('END FIXO ausente');
      else if (!endereco || !P.isWellFormed(endereco)) motivos.push(`END FIXO fora do padrão RR.PP.AA (“${endTxt}”)`);
      if (endereco && seen.has(endereco) && seen.get(endereco) !== String(codigo)) motivos.push(`END FIXO ${endereco} repetido com outro código (${seen.get(endereco)})`);
      if (motivos.length) { errors.push({ aba, linha, motivo: motivos.join('; '), dados: rowData(sheet, r, header) }); continue; }
      if (shared && shared.done.has(endereco)) { ignored.repetidos++; continue; } // mesmo vínculo em outra aba
      seen.set(endereco, String(codigo));
      const item = {
        endereco, codigo: String(codigo),
        descricao: map.descricao != null ? String(cellOf(sheet, r, map.descricao, true)) : '',
        flowrack: map.flowrack != null ? String(cellOf(sheet, r, map.flowrack, true)) : '',
        obs: map.obs != null ? String(cellOf(sheet, r, map.obs, true)) : '',
        linha, aba,
        fisico: P.classify(endereco),
      };
      const dup = items.findIndex((x) => x.endereco === endereco);
      if (dup >= 0) items[dup] = item;
      else items.push(item);
    }
    if (shared) for (const i of items) shared.done.add(i.endereco);
    return { items, errors, ignored };
  }

  /** Lê todas as abas no formato do cadastro fixo (COD + END FIXO). Abas sem esse formato são ignoradas.
   *  Vínculos repetidos entre abas (mesmo endereço e código) entram uma vez; endereço com códigos diferentes é erro.
   *  Códigos de abas chamadas CONTROLADO(S) são devolvidos à parte, para cadastro opcional como controlados. */
  function validateFixedBook(sheets) {
    const shared = { seen: new Map(), done: new Set() };
    const out = { items: [], errors: [], ignored: { vazias: 0, cabecalhos: 0, repetidos: 0, titulos: 0 }, abas: [], abasIgnoradas: [], controlados: [] };
    const ctrl = new Map();
    for (const sheet of sheets) {
      const det = RF.mapping.detect([sheet], RF.mapping.FIXED_FIELDS);
      if (!det || RF.mapping.missingRequired(det.map, RF.mapping.FIXED_FIELDS).length) { out.abasIgnoradas.push(sheet.name); continue; }
      const v = validateFixed(sheet, det.headerRow, det.map, shared);
      out.items.push(...v.items);
      out.errors.push(...v.errors);
      for (const k of Object.keys(out.ignored)) out.ignored[k] += v.ignored[k] || 0;
      out.abas.push({ name: sheet.name, vinculos: v.items.length, erros: v.errors.length, repetidos: v.ignored.repetidos });
      if (/controlad/i.test(U.upperNoAccent(sheet.name))) {
        for (let r = det.headerRow + 1; r < sheet.text.length; r++) {
          const c = cellOf(sheet, r, det.map.codigo, true);
          if (c && /^\d+$/.test(String(c).trim())) ctrl.set(String(c).trim(), map0(sheet, r, det.map));
        }
      }
    }
    out.controlados = [...ctrl.entries()].map(([codigo, descricao]) => ({ codigo, descricao }));
    return out;
  }
  const map0 = (sheet, r, map) => (map.descricao != null ? String(cellOf(sheet, r, map.descricao, true)).trim() : '');

  RF.validate = { validateStock, validateFixed, validateFixedBook, compare, SECTORS };
})(typeof window !== 'undefined' ? window : globalThis);
