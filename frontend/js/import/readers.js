/* RIOSFARMA — Leitores de arquivos.
 * Saída comum: { formato, sheets: [{ name, raw: [[valor]], text: [[texto]] }], avisos, imagens? }
 * - XLS/XLSX/XLSM/XLSB/ODS/XML (SpreadsheetML): SheetJS (carregado sob demanda)
 * - CSV/TSV/TXT: leitor próprio (detecta separador e codificação)
 * - JSON: lista de objetos (validada)
 * - PDF: PDF.js — extrai a camada de texto e reconstrói linhas/colunas; sem texto → transcrição manual
 * - Imagens: sem OCR embutido; abre a transcrição manual com a imagem ao lado */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;

  const EXT_SHEET = ['xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'fods'];
  const EXT_TEXT = ['csv', 'tsv', 'txt', 'tab'];
  const EXT_IMG = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tif', 'tiff'];
  const ACCEPT = '.xls,.xlsx,.xlsm,.xlsb,.ods,.fods,.xml,.csv,.tsv,.txt,.tab,.json,.pdf,.jpg,.jpeg,.png,.gif,.bmp,.webp,.tif,.tiff';

  const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

  const readBuffer = (file) =>
    file.arrayBuffer ? file.arrayBuffer() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(file); });

  function decodeText(buf) {
    const bytes = new Uint8Array(buf);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    const utf8 = new TextDecoder('utf-8').decode(bytes);
    if (!utf8.includes('�')) return utf8.replace(/^﻿/, '');
    try { return new TextDecoder('windows-1252').decode(bytes); } catch (_) { return utf8; }
  }

  /** CSV/TSV com aspas; detecta separador pela primeira linha não vazia. */
  function parseDelimited(text) {
    const first = (text.split(/\r?\n/).find((l) => l.trim()) || '');
    const cands = ['\t', ';', ',', '|'];
    let sep = ';', best = -1;
    for (const c of cands) {
      const n = first.split(c).length;
      if (n > best) { best = n; sep = c; }
    }
    const rows = [];
    let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; } else q = false;
        } else cur += ch;
      } else if (ch === '"' && cur === '') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); rows.push(row); row = []; cur = '';
      } else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    const t = rows.map((r) => r.map((c) => c.trim()));
    return { sep, rows: t };
  }

  function friendlySheetError(e) {
    const m = String((e && e.message) || e);
    if (/password|encrypt|protected|CFB|ECMA-376/i.test(m)) return 'O arquivo está protegido por senha ou criptografado. Remova a proteção no Excel e tente novamente.';
    if (/Unsupported|not supported|unknown/i.test(m)) return 'Formato de planilha não suportado. Salve como XLSX ou CSV e tente novamente.';
    return 'Não foi possível ler a planilha (arquivo corrompido ou incompatível). Detalhe técnico: ' + m;
  }

  async function readSheetFile(buf, ext, onProgress) {
    const XLSX = await RF.vendor.load('xlsx');
    onProgress && onProgress(15, 'Lendo estrutura da planilha…');
    await U.tick();
    let names;
    try {
      names = XLSX.read(buf, { type: 'array', bookSheets: true }).SheetNames;
    } catch (e) {
      throw new Error(friendlySheetError(e));
    }
    // Modelo Avaliador de Sequência: ler somente a base detalhada
    const detailed = names.find((n) => /base\s*de\s*dados/i.test(n));
    const toRead = detailed ? [detailed] : names;
    onProgress && onProgress(25, `Lendo ${detailed ? 'aba “' + detailed + '”' : names.length + ' aba(s)'}…`);
    await U.tick();
    let wb;
    try {
      wb = XLSX.read(buf, { type: 'array', sheets: toRead, cellDates: false, dense: true });
    } catch (e) {
      throw new Error(friendlySheetError(e));
    }
    const sheets = [];
    for (const name of toRead) {
      const ws = wb.Sheets[name];
      if (!ws) continue;
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
      const text = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true });
      sheets.push({ name, raw, text });
      await U.tick();
    }
    const avisos = [];
    if (detailed && names.length > 1) avisos.push(`Modelo com várias abas: usada a base detalhada “${detailed}”. Abas de resumo ignoradas: ${names.filter((n) => n !== detailed).join(', ')}.`);
    return { formato: ext.toUpperCase(), sheets, avisos, abas: names };
  }

  function objectsToSheet(list, name) {
    const keys = [];
    for (const o of list) if (o && typeof o === 'object') for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
    if (!keys.length) throw new Error('JSON sem campos reconhecíveis.');
    const raw = [keys, ...list.map((o) => keys.map((k) => (o && o[k] != null ? o[k] : '')))];
    const text = raw.map((r) => r.map((v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))));
    return { name, raw, text };
  }

  function readJson(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('JSON inválido: ' + e.message); }
    if (data && data.app === 'RIOSFARMA' && data.tipo === 'backup-completo') throw new Error('Este arquivo é um backup completo. Use Configurações → Restaurar backup.');
    const list = Array.isArray(data) ? data : data && (data.records || data.stock || data.produtos || data.dados || data.itens || data.items);
    if (!Array.isArray(list)) throw new Error('O JSON deve conter uma lista de registros (ou um objeto com "records", "produtos" ou "dados").');
    if (!list.length) throw new Error('O JSON não contém registros.');
    if (!list.every((x) => x && typeof x === 'object' && !Array.isArray(x))) throw new Error('Cada item do JSON deve ser um objeto com os campos do produto.');
    return { formato: 'JSON', sheets: [objectsToSheet(list, 'JSON')], avisos: [] };
  }

  function readGenericXml(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('XML inválido ou corrompido.');
    // encontra o elemento cujos filhos repetidos têm somente folhas (registros)
    let best = null, bestN = 0;
    const all = doc.getElementsByTagName('*');
    for (const el of all) {
      const kids = [...el.children];
      if (kids.length < 1) continue;
      const tag = kids[0].tagName;
      const same = kids.filter((k) => k.tagName === tag && k.children.length > 0 && [...k.children].every((c) => c.children.length === 0));
      if (same.length > bestN) { bestN = same.length; best = same; }
    }
    if (!best) throw new Error('Não foi possível identificar registros no XML.');
    const list = best.map((rec) => {
      const o = {};
      for (const c of rec.children) o[c.tagName] = c.textContent.trim();
      for (const a of rec.attributes) o[a.name] = a.value;
      return o;
    });
    return { formato: 'XML', sheets: [objectsToSheet(list, 'XML')], avisos: [] };
  }

  /* ---------------- PDF ---------------- */
  async function readPdf(buf, onProgress) {
    const pdfjs = await RF.vendor.load('pdf');
    let doc;
    try {
      doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true }).promise;
    } catch (e) {
      if (/password/i.test(String(e && (e.name + e.message)))) throw new Error('O PDF está protegido por senha.');
      throw new Error('PDF inválido ou corrompido: ' + ((e && e.message) || e));
    }
    const lines = [];
    let items = 0;
    for (let p = 1; p <= doc.numPages; p++) {
      onProgress && onProgress(10 + Math.round((p / doc.numPages) * 50), `Extraindo texto da página ${p} de ${doc.numPages}…`);
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const its = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ x: i.transform[4], y: i.transform[5], w: i.width, s: i.str.trim() }));
      items += its.length;
      its.sort((a, b) => b.y - a.y || a.x - b.x);
      const pl = [];
      for (const it of its) {
        const ln = pl.find((l) => Math.abs(l.y - it.y) < 3);
        if (ln) ln.items.push(it);
        else pl.push({ y: it.y, page: p, items: [it] });
      }
      for (const l of pl) l.items.sort((a, b) => a.x - b.x);
      lines.push(...pl);
      await U.tick();
    }
    if (items < 5) {
      const imagens = [];
      for (let p = 1; p <= Math.min(doc.numPages, 10); p++) imagens.push(await renderPage(doc, p));
      return { formato: 'PDF', sheets: [], avisos: ['O PDF não possui camada de texto (provavelmente digitalizado). Use a transcrição manual.'], imagens, semTexto: true };
    }
    const sheet = pdfLinesToSheet(lines);
    return { formato: 'PDF', sheets: [sheet], avisos: ['Dados extraídos da camada de texto do PDF. Confira a revisão: colunas reconstruídas pela posição do texto podem conter valores duvidosos.'], pdf: true };
  }

  async function renderPage(doc, n) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1.5 });
    const c = g.document.createElement('canvas');
    c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c.toDataURL('image/png');
  }

  /** Reconstrói tabela a partir das linhas do PDF usando a posição x dos títulos das colunas. */
  function pdfLinesToSheet(lines) {
    const isHeader = (l) => {
      const t = RF.util.norm(l.items.map((i) => i.s).join(' '));
      return t.includes('produto') && (t.includes('lote') || t.includes('validade')) && (t.includes('endereco') || t.includes('estoque'));
    };
    const hdr = lines.find(isHeader);
    if (!hdr) {
      // sem cabeçalho reconhecido: cada item vira uma coluna
      const raw = lines.map((l) => l.items.map((i) => i.s));
      return { name: 'PDF', raw, text: raw };
    }
    // junta palavras do cabeçalho próximas (ex.: "ENDEREÇO DE LINHA", "MOTIVO SEGREGADO")
    const cols = [];
    for (const it of hdr.items) {
      const last = cols[cols.length - 1];
      if (last && it.x - (last.x + last.w) < 6) { last.s += ' ' + it.s; last.w = it.x + it.w - last.x; }
      else cols.push({ ...it });
    }
    const starts = cols.map((c) => c.x);
    const header = cols.map((c) => c.s);
    const raw = [header];
    for (const l of lines) {
      if (l === hdr) continue;
      const row = new Array(cols.length).fill('');
      for (const it of l.items) {
        let idx = 0;
        for (let k = 0; k < starts.length; k++) if (it.x + 2 >= starts[k]) idx = k;
        // texto alinhado à direita (números) pode começar antes do título: usa o centro
        const center = it.x + it.w / 2;
        if (idx + 1 < starts.length && center > starts[idx + 1]) idx = idx + 1;
        row[idx] = row[idx] ? row[idx] + ' ' + it.s : it.s;
      }
      raw.push(row);
    }
    return { name: 'PDF', raw, text: raw };
  }

  async function readFile(file, onProgress) {
    const ext = extOf(file.name);
    onProgress && onProgress(5, 'Lendo arquivo…');
    if (EXT_IMG.includes(ext)) {
      const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
      return { formato: 'Imagem', sheets: [], imagens: [url], avisos: ['Imagens não têm extração automática neste sistema (sem OCR embutido). Transcreva os dados na grade ao lado da imagem.'], semTexto: true };
    }
    const buf = await readBuffer(file);
    if (!buf || !buf.byteLength) throw new Error('Arquivo vazio.');
    if (EXT_SHEET.includes(ext)) return readSheetFile(buf, ext, onProgress);
    if (ext === 'pdf') return readPdf(buf, onProgress);
    const text = decodeText(buf);
    if (ext === 'json') return readJson(text);
    if (ext === 'xml') {
      if (/urn:schemas-microsoft-com:office:spreadsheet|<office:document/i.test(text.slice(0, 4000))) return readSheetFile(buf, ext, onProgress);
      return readGenericXml(text);
    }
    if (EXT_TEXT.includes(ext) || !ext) {
      const { rows, sep } = parseDelimited(text);
      return { formato: ext.toUpperCase() || 'Texto', sheets: [{ name: 'Texto', raw: rows, text: rows }], avisos: [`Separador detectado: ${sep === '\t' ? 'tabulação' : sep}`] };
    }
    throw new Error(`Formato “.${ext}” não suportado. Use XLSX, XLS, XLSM, XLSB, ODS, XML, CSV, TSV, TXT, JSON, PDF ou imagem.`);
  }

  RF.readers = { readFile, parseDelimited, decodeText, pdfLinesToSheet, readJson, extOf, ACCEPT };
})(typeof window !== 'undefined' ? window : globalThis);
