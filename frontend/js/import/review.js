/* RIOSFARMA — Fluxo de importação com revisão antes de aplicar.
 * Estoque: leitura → mapeamento (revisável) → validação → comparação → revisão → escolha explícita → confirmação → aplicação atômica.
 * Cadastro fixo: mesma revisão, com modo mesclar/substituir.
 * Cancelar nunca altera dados. Nenhuma importação sem registros válidos. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;
  const { C } = RF.pagesCommon;

  const MANUAL_HEADER = ['Código', 'Descrição', 'Fornecedor', 'Endereço', 'Estoque', 'Lote', 'Validade', 'Sequência'];

  /* ---------------- Seleção de arquivo ---------------- */
  function dropZone(host, label, onFile) {
    host.innerHTML = `
      <label class="drop" tabindex="0">
        <input type="file" accept="${RF.readers.ACCEPT}" hidden>
        <span class="drop-ico" aria-hidden="true">⬆</span>
        <strong>${esc(label)}</strong>
        <span class="muted small">Arraste o arquivo aqui ou clique para escolher · XLSX, XLS, XLSM, XLSB, ODS, XML, CSV, TSV, TXT, JSON, PDF ou imagem</span>
      </label>
      <div class="import-progress"></div>
      <div class="import-review"></div>`;
    const drop = host.querySelector('.drop');
    const input = host.querySelector('input');
    input.onchange = () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; };
    drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); };
  }

  /* ---------------- Editor de mapeamento ---------------- */
  function mappingEditor(ctx, fields, onApply) {
    const sheet = ctx.read.sheets[ctx.sheetIdx];
    const header = (sheet.text[ctx.headerRow] || []).map((h, i) => h || `Coluna ${i + 1}`);
    const opts = (sel) => `<option value="">— não usar —</option>` + header.map((h, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(h)}</option>`).join('');
    const missing = RF.mapping.missingRequired(ctx.map, fields);
    const box = document.createElement('details');
    box.className = 'panel collapsible mapping';
    box.open = missing.length > 0 || ctx.forceMapping;
    box.innerHTML = `
      <summary><h3>Mapeamento de colunas</h3><span class="small ${missing.length ? 'warn-text' : 'muted'}">${missing.length ? '⚠ Revise: faltam ' + missing.map((f) => f.label).join(', ') : '✔ Colunas reconhecidas automaticamente — confira se necessário'}</span></summary>
      <div class="map-form">
        ${ctx.read.sheets.length > 1 ? `<label>Aba<select data-m="sheet">${ctx.read.sheets.map((s, i) => `<option value="${i}" ${i === ctx.sheetIdx ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
        <label>Linha do cabeçalho<input type="number" min="1" data-m="header" value="${ctx.headerRow + 1}"></label>
        ${fields.map((f) => `<label>${esc(f.label)}${f.required ? ' *' : ''}<select data-f="${f.key}">${opts(ctx.map[f.key])}</select></label>`).join('')}
      </div>
      <button class="btn secondary sm" data-m="apply">↻ Reprocessar com este mapeamento</button>`;
    box.querySelector('[data-m=apply]').onclick = () => {
      const map = {};
      box.querySelectorAll('[data-f]').forEach((s) => { if (s.value !== '') map[s.dataset.f] = Number(s.value); });
      const used = Object.values(map);
      if (new Set(used).size !== used.length) return RF.ui.toast('Uma mesma coluna foi associada a dois campos.', 'error');
      const sh = box.querySelector('[data-m=sheet]');
      const newSheet = sh ? Number(sh.value) : ctx.sheetIdx;
      const newHeader = Math.max(0, Number(box.querySelector('[data-m=header]').value) - 1);
      if (newSheet !== ctx.sheetIdx || newHeader !== ctx.headerRow) {
        ctx.sheetIdx = newSheet; ctx.headerRow = newHeader;
        ctx.map = RF.mapping.mapHeader(ctx.read.sheets[newSheet].text[newHeader] || [], fields);
      } else ctx.map = map;
      ctx.forceMapping = true;
      onApply();
    };
    return box;
  }

  /* ---------------- Transcrição manual (imagens / PDF digitalizado / complementação) ---------------- */
  function manualEditor(host, { imagens, rows, title, onDone, onCancel }) {
    rows = rows && rows.length ? rows.map((r) => MANUAL_HEADER.map((_, i) => (r[i] == null ? '' : String(r[i])))) : Array.from({ length: 5 }, () => MANUAL_HEADER.map(() => ''));
    host.innerHTML = `
      <section class="panel manual">
        <h2>${esc(title || 'Transcrição manual')}</h2>
        <p class="small">Digite ou cole (Ctrl+V de uma planilha) os dados do documento. Nada é enviado para serviços externos. Os dados passam pela mesma validação e revisão antes de serem aplicados.</p>
        <div class="manual-layout ${imagens && imagens.length ? 'with-img' : ''}">
          ${imagens && imagens.length ? `<div class="manual-img">${imagens.map((src, i) => `<figure><img src="${src}" alt="Página/imagem ${i + 1} do documento"><figcaption>Página ${i + 1}</figcaption></figure>`).join('')}</div>` : ''}
          <div class="manual-grid-wrap">
            <table class="manual-grid"><thead><tr><th>#</th>${MANUAL_HEADER.map((h) => `<th>${h}</th>`).join('')}<th></th></tr></thead><tbody></tbody></table>
            <div class="manual-actions">
              <button class="btn secondary sm" data-a="add">＋ Linha</button>
              <button class="btn secondary sm" data-a="add10">＋ 10 linhas</button>
              <button class="btn secondary sm" data-a="paste">📋 Colar dados tabulados</button>
            </div>
          </div>
        </div>
        <div class="row-actions"><button class="btn secondary" data-a="cancel">Cancelar</button><button class="btn primary" data-a="done">Concluir e revisar</button></div>
      </section>`;
    const tbody = host.querySelector('tbody');
    const paint = () => {
      if (rows.length > 3000) { tbody.innerHTML = `<tr><td colspan="10">${rows.length} linhas — grade muito grande para edição; use “Concluir e revisar”.</td></tr>`; return; }
      tbody.innerHTML = rows.map((r, i) => `<tr><td>${i + 1}</td>${r.map((v, j) => `<td><input data-r="${i}" data-c="${j}" value="${esc(v)}" aria-label="${MANUAL_HEADER[j]} linha ${i + 1}"></td>`).join('')}<td><button class="icon-btn" data-del="${i}" title="Remover linha" aria-label="Remover linha ${i + 1}">✕</button></td></tr>`).join('');
    };
    paint();
    tbody.addEventListener('input', (e) => { const t = e.target; if (t.dataset.r) rows[+t.dataset.r][+t.dataset.c] = t.value; });
    tbody.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) { rows.splice(+b.dataset.del, 1); paint(); } });
    tbody.addEventListener('paste', (e) => {
      const t = e.target;
      const text = e.clipboardData && e.clipboardData.getData('text');
      if (!t.dataset.r || !text || !/[\t\n]/.test(text)) return;
      e.preventDefault();
      const { rows: pr } = RF.readers.parseDelimited(text);
      const r0 = +t.dataset.r, c0 = +t.dataset.c;
      pr.forEach((pRow, i) => {
        if (!rows[r0 + i]) rows[r0 + i] = MANUAL_HEADER.map(() => '');
        pRow.forEach((v, j) => { if (c0 + j < MANUAL_HEADER.length) rows[r0 + i][c0 + j] = v; });
      });
      paint();
    });
    host.querySelector('.manual').addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const act = a.dataset.a;
      if (act === 'add') { rows.push(MANUAL_HEADER.map(() => '')); paint(); }
      else if (act === 'add10') { for (let i = 0; i < 10; i++) rows.push(MANUAL_HEADER.map(() => '')); paint(); }
      else if (act === 'paste') {
        const v = await RF.ui.modal({ title: 'Colar dados tabulados', body: RF.ui.raw(`<p class="small">Colunas na ordem: ${MANUAL_HEADER.join(', ')}. Separadas por tabulação, ponto e vírgula ou vírgula.</p><textarea id="paste-area" rows="10" style="width:100%" autofocus></textarea>`), actions: [{ label: 'Cancelar', cls: 'secondary', value: null }, { label: 'Adicionar', cls: 'primary', onClick: (dlg) => { const txt = dlg.querySelector('#paste-area').value; const { rows: pr } = RF.readers.parseDelimited(txt); for (const r of pr) if (r.some((x) => x)) rows.push(MANUAL_HEADER.map((_, j) => r[j] || '')); paint(); } }] });
      } else if (act === 'cancel') onCancel();
      else if (act === 'done') {
        const data = rows.filter((r) => r.some((v) => String(v).trim()));
        if (!data.length) return RF.ui.toast('Nenhuma linha preenchida.', 'warn');
        onDone({ name: 'Transcrição manual', raw: [MANUAL_HEADER, ...data], text: [MANUAL_HEADER, ...data] });
      }
    });
  }

  /* ---------------- Importação do estoque ---------------- */
  function openStock(host) {
    dropZone(host, 'Selecionar relatório de estoque', (file) => processStock(host, file));
  }

  async function processStock(host, file) {
    const progEl = host.querySelector('.import-progress');
    const revEl = host.querySelector('.import-review');
    revEl.innerHTML = '';
    const prog = RF.ui.progress(progEl);
    try {
      prog(3, `Arquivo: ${file.name}`);
      const read = await RF.readers.readFile(file, prog);
      const ctx = { file, read, sheetIdx: 0, headerRow: 0, map: {}, fonte: read.formato };
      if (read.semTexto) {
        prog(100, 'Aguardando transcrição manual.');
        manualEditor(revEl, {
          imagens: read.imagens, title: `Transcrição manual — ${file.name}`,
          onCancel: () => { revEl.innerHTML = ''; progEl.innerHTML = ''; RF.ui.toast('Importação cancelada. Nenhum dado foi alterado.'); },
          onDone: (sheet) => { ctx.read = { ...read, sheets: [sheet] }; ctx.manual = true; detectAndReview(host, ctx, prog); },
        });
        return;
      }
      await detectAndReview(host, ctx, prog);
    } catch (e) {
      console.error(e);
      prog(100, '');
      progEl.innerHTML = `<div class="alert error">✖ ${esc(e.message)}</div>`;
    }
  }

  async function detectAndReview(host, ctx, prog) {
    prog(65, 'Reconhecendo colunas…');
    await U.tick();
    const det = RF.mapping.detect(ctx.read.sheets, RF.mapping.STOCK_FIELDS);
    if (det) { ctx.sheetIdx = det.sheet; ctx.headerRow = det.headerRow; ctx.map = det.map; }
    else ctx.forceMapping = true;
    await runStockValidation(host, ctx, prog);
  }

  async function runStockValidation(host, ctx, prog) {
    const revEl = host.querySelector('.import-review');
    prog(75, 'Validando linhas…');
    await U.tick();
    const sheet = ctx.read.sheets[ctx.sheetIdx];
    const missing = RF.mapping.missingRequired(ctx.map, RF.mapping.STOCK_FIELDS);
    ctx.result = missing.length ? null : RF.validate.validateStock(sheet, ctx.headerRow, ctx.map);
    prog(90, 'Comparando com o estoque atual…');
    await U.tick();
    ctx.cmp = ctx.result ? RF.validate.compare(RF.store.state.stock, ctx.result.records) : null;
    prog(100, 'Revisão pronta. Nada foi alterado até você confirmar.');
    renderStockReview(host, ctx, prog);
    revEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function renderStockReview(host, ctx, prog) {
    const revEl = host.querySelector('.import-review');
    revEl.innerHTML = '';
    const r = ctx.result;
    const sheet = ctx.read.sheets[ctx.sheetIdx];
    const avaliador = RF.mapping.isAvaliador(sheet, ctx.map);
    const modelo = ctx.manual ? 'Transcrição manual' : avaliador ? 'Avaliador de Sequência (base detalhada)' : ctx.read.pdf ? 'PDF com camada de texto (ex.: WMS Lote e Validade)' : 'Planilha/arquivo genérico';
    const head = document.createElement('div');
    head.innerHTML = `
      <section class="panel review-head">
        <h2>Revisão da importação</h2>
        <dl class="facts">
          <dt>Arquivo</dt><dd>${esc(ctx.file.name)}</dd>
          <dt>Formato</dt><dd>${esc(ctx.read.formato)}${sheet ? ` · aba/fonte “${esc(sheet.name)}” · cabeçalho na linha ${ctx.headerRow + 1}` : ''}</dd>
          <dt>Modelo reconhecido</dt><dd>${esc(modelo)}</dd>
        </dl>
        ${(ctx.read.avisos || []).map((a) => `<div class="alert info">ℹ ${esc(a)}</div>`).join('')}
      </section>`;
    revEl.appendChild(head);
    if (sheet) revEl.appendChild(mappingEditor(ctx, RF.mapping.STOCK_FIELDS, () => runStockValidation(host, ctx, prog)));
    if (!r) {
      const d = document.createElement('div');
      d.innerHTML = `<div class="alert error">✖ Não foi possível identificar as colunas obrigatórias (código, endereço e estoque). Ajuste o mapeamento acima e reprocesse.</div><div class="row-actions"><button class="btn secondary" data-cancel>Cancelar importação</button></div>`;
      d.querySelector('[data-cancel]').onclick = () => cancel(host);
      revEl.appendChild(d);
      return;
    }
    const ign = r.ignored;
    const setores = Object.entries(ign.setores);
    const cur = RF.store.state.stock.length;
    const doubtful = (ctx.read.pdf || ctx.manual) ? r.records.filter((x) => !x.lote || !x.validade || !x.descricao) : [];
    const sum = document.createElement('section');
    sum.className = 'panel';
    sum.innerHTML = `
      <div class="kpis compact">
        <div class="kpi green"><span class="kpi-label">Registros válidos</span><strong class="kpi-value">${U.fmtNum(r.records.length)}</strong></div>
        <div class="kpi ${r.errors.length ? 'red' : ''}"><span class="kpi-label">Linhas com erro</span><strong class="kpi-value">${U.fmtNum(r.errors.length)}</strong></div>
        <div class="kpi blue"><span class="kpi-label">Registros novos</span><strong class="kpi-value">${U.fmtNum(ctx.cmp.novos.length)}</strong></div>
        <div class="kpi orange"><span class="kpi-label">Anteriores ausentes (sairão)</span><strong class="kpi-value">${U.fmtNum(ctx.cmp.ausentes.length)}</strong></div>
        <div class="kpi"><span class="kpi-label">Quantidade alterada</span><strong class="kpi-value">${U.fmtNum(ctx.cmp.alterados.length)}</strong></div>
      </div>
      <ul class="facts-list small">
        ${setores.length ? `<li>Linhas de outros setores ignoradas (somente PULMAO compõe o estoque do pulmão): ${setores.map(([s, n]) => `${esc(s)} ${U.fmtNum(n)}`).join(' · ')}</li>` : ''}
        ${ign.catalogo ? `<li>Linhas sem endereço e sem saldo (cadastro de produtos sem estoque) ignoradas: ${U.fmtNum(ign.catalogo)}</li>` : ''}
        ${ign.cabecalhos ? `<li>Cabeçalhos repetidos reconhecidos e ignorados: ${U.fmtNum(ign.cabecalhos)}</li>` : ''}
        ${ign.rodapes ? `<li>Rodapés/totais reconhecidos e ignorados: ${U.fmtNum(ign.rodapes)}</li>` : ''}
        ${ign.continuacoes ? `<li>Linhas de continuação de descrição unidas ao registro anterior: ${U.fmtNum(ign.continuacoes)}</li>` : ''}
        ${ign.vazias ? `<li>Linhas vazias: ${U.fmtNum(ign.vazias)}</li>` : ''}
        ${r.rua07 ? `<li>Registros da Rua 07: ${U.fmtNum(r.rua07)} — serão guardados, mas ficam fora das consultas, mapas e vazios.</li>` : ''}
        ${r.alturaInexistente.length ? `<li class="warn-text">⚠ ${U.fmtNum(r.alturaInexistente.length)} registro(s) com saldo em endereço fora do mapa do pulmão — serão guardados, mas não aparecem nas consultas.</li>` : ''}
        ${r.duplicados ? `<li class="warn-text">⚠ ${U.fmtNum(r.duplicados)} registro(s) repetidos (mesmo endereço, código, lote, validade e sequência) — as quantidades serão somadas nas consultas.</li>` : ''}
      </ul>`;
    revEl.appendChild(sum);

    const addTable = (title, id, rows, cols, open, extra) => {
      const d = document.createElement('details');
      d.className = 'panel collapsible';
      d.open = !!open;
      d.innerHTML = `<summary><h3>${esc(title)}</h3><span class="muted small">${U.fmtNum(rows.length)}</span></summary>${extra || ''}<div></div>`;
      revEl.appendChild(d);
      let made = false;
      const make = () => { if (made) return; made = true; RF.ui.table(d.lastElementChild, { id, title, rows, columns: cols, reset: true, pageSize: 25 }); };
      if (open) make(); else d.addEventListener('toggle', make);
    };
    const recCols = [{ key: 'linha', label: 'Linha', type: 'num', width: '4.5rem' }, { key: 'endereco', label: 'Endereço', width: '7rem' }, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque];
    if (r.errors.length) {
      addTable('✖ Linhas com erro', 'imp-erros', r.errors, [
        { key: 'linha', label: 'Linha', type: 'num', width: '4.5rem' },
        { key: 'motivo', label: 'Motivo do erro', width: '30%' },
        { key: 'dados', label: 'Dados da linha', get: (x) => Object.entries(x.dados).map(([k, v]) => `${k}: ${v}`).join(' · ') },
      ], true);
    }
    if (doubtful.length) addTable('⚠ Valores duvidosos para conferir (sem lote, validade ou descrição)', 'imp-duvidosos', doubtful, recCols, true);
    if (r.alturaInexistente.length) addTable('⚠ Endereço fora do mapa do pulmão', 'imp-altura', r.alturaInexistente, recCols, false);
    addTable('Registros novos', 'imp-novos', ctx.cmp.novos, recCols, false);
    addTable('Registros anteriores ausentes (sairão do estoque)', 'imp-ausentes', ctx.cmp.ausentes, recCols.slice(1), false);
    addTable('Quantidades alteradas', 'imp-alterados', ctx.cmp.alterados, [...recCols.slice(1), { key: 'estoqueAnterior', label: 'Anterior', type: 'num', width: '6rem' }], false);
    addTable('Todos os registros válidos', 'imp-validos', r.records, recCols, false);

    // Decisão
    const dec = document.createElement('section');
    dec.className = 'panel decision';
    const noSeq = !r.hasSeq && r.semSequencia > 0;
    dec.innerHTML = `
      ${r.records.length ? `<div class="alert warn">⚠ <strong>Substituição do estoque:</strong> ao aplicar, o estoque atual (${U.fmtNum(cur)} registro(s)) será substituído integralmente por ${U.fmtNum(r.records.length)} registro(s) deste relatório. Produtos ausentes deixam o estoque e mapas/alertas são recalculados. O cadastro fixo e o histórico são preservados.</div>`
        : '<div class="alert error">✖ Nenhum registro válido: a importação está bloqueada. Ajuste o mapeamento ou o arquivo.</div>'}
      ${r.errors.length && r.records.length ? `<fieldset class="choice"><legend>Há ${U.fmtNum(r.errors.length)} linha(s) com erro. O que deseja fazer?</legend>
        <label><input type="radio" name="err" value="cancel" checked> Não aplicar — vou corrigir o arquivo (cancelar sem alterar o estoque)</label>
        <label><input type="radio" name="err" value="discard"> Desconsiderar as ${U.fmtNum(r.errors.length)} linha(s) com erro e aplicar somente os ${U.fmtNum(r.records.length)} válidos (ficará registrado no histórico)</label>
      </fieldset>` : ''}
      ${noSeq ? `<fieldset class="choice"><legend>⚠ O arquivo não informa sequência (${U.fmtNum(r.semSequencia)} registro(s) com saldo)</legend>
        <p class="small">A sequência não é inventada. Sem ela, estes registros não participam das regras de sequência (sequência irregular, prioridade da sequência 1, localizações em sequência 1). Você pode complementar a sequência na grade antes de aplicar.</p>
        <button class="btn secondary sm" data-complement>✎ Complementar sequência na grade</button>
        <label><input type="checkbox" name="noseq"> Aplicar sem sequência mesmo assim</label>
      </fieldset>` : ''}
      <div class="row-actions">
        <button class="btn secondary" data-cancel>Cancelar importação</button>
        <button class="btn primary" data-apply ${r.records.length ? '' : 'disabled'}>Aplicar relatório</button>
      </div>`;
    revEl.appendChild(dec);
    dec.querySelector('[data-cancel]').onclick = () => cancel(host);
    const cb = dec.querySelector('[data-complement]');
    if (cb) cb.onclick = () => {
      const rows = r.records.map((x) => [x.codigo, x.descricao, x.fornecedor, x.endereco, x.estoque, x.lote, U.fmtDate(x.validade) === '—' ? '' : U.fmtDate(x.validade), '']);
      manualEditor(revEl, {
        title: 'Complementar sequência', rows,
        onCancel: () => renderStockReview(host, ctx, prog),
        onDone: (sheet) => { ctx.read = { ...ctx.read, sheets: [sheet], avisos: [...(ctx.read.avisos || []), 'Registros complementados manualmente na grade.'] }; ctx.manual = true; ctx.sheetIdx = 0; ctx.headerRow = 0; ctx.map = RF.mapping.mapHeader(MANUAL_HEADER, RF.mapping.STOCK_FIELDS); runStockValidation(host, ctx, prog); },
      });
    };
    dec.querySelector('[data-apply]').onclick = async () => {
      if (!r.records.length) return;
      if (r.errors.length) {
        const ch = dec.querySelector('input[name=err]:checked');
        if (!ch || ch.value !== 'discard') return RF.ui.toast('Escolha explicitamente desconsiderar as linhas com erro, ou cancele a importação.', 'warn');
      }
      if (noSeq && !dec.querySelector('input[name=noseq]').checked) return RF.ui.toast('Confirme a aplicação sem sequência ou complemente a sequência.', 'warn');
      const ok = await RF.ui.confirm('Confirmar substituição do estoque',
        RF.ui.raw(`<p>Substituir o estoque atual (<strong>${U.fmtNum(cur)}</strong> registros) por <strong>${U.fmtNum(r.records.length)}</strong> registros de <strong>${esc(ctx.file.name)}</strong>?</p>${r.errors.length ? `<p>${U.fmtNum(r.errors.length)} linha(s) com erro serão desconsideradas e registradas no histórico.</p>` : ''}<p class="small muted">A operação é atômica: em caso de falha, o estoque anterior permanece intacto. É possível restaurar o estoque anterior pelo Histórico.</p>`),
        'Aplicar e substituir');
      if (!ok) return;
      const btn = dec.querySelector('[data-apply]');
      btn.disabled = true; btn.textContent = 'Aplicando…';
      try {
        await RF.store.applyImport({
          records: r.records, arquivo: ctx.file.name, usuario: RF.auth.current(), modelo,
          descartadas: r.errors, ignorados: { ...r.ignored, rua07: r.rua07, alturaInexistente: r.alturaInexistente.length, semSequencia: r.hasSeq ? 0 : r.semSequencia },
        });
        RF.ui.toast(`Relatório aplicado: ${U.fmtNum(r.records.length)} registros.`);
        RF.router.go('dashboard');
      } catch (e) {
        console.error(e);
        btn.disabled = false; btn.textContent = 'Aplicar relatório';
        RF.ui.toast('Falha ao aplicar — nenhum dado foi alterado. ' + e.message, 'error');
      }
    };
  }

  function cancel(host) {
    host.querySelector('.import-review').innerHTML = '';
    host.querySelector('.import-progress').innerHTML = '<div class="alert info">Importação cancelada. Nenhum dado foi alterado.</div>';
  }

  /* ---------------- Importação do cadastro fixo ---------------- */
  function openFixed(host, done) {
    host.innerHTML = '<div class="fx-imp"></div>';
    const box = host.firstChild;
    dropZone(box, 'Selecionar arquivo do cadastro fixo (CODIGO, DESCRIÇÃO, END.FLOWRACK, ENDEREÇO.FIXO)', async (file) => {
      const progEl = box.querySelector('.import-progress');
      const revEl = box.querySelector('.import-review');
      revEl.innerHTML = '';
      const prog = RF.ui.progress(progEl);
      try {
        const read = await RF.readers.readFile(file, prog);
        const ctx = { file, read, sheetIdx: 0, headerRow: 0, map: {} };
        const go = () => {
          if (read.semTexto && !ctx.manualDone) return;
          const det = ctx.mapped ? null : RF.mapping.detect(ctx.read.sheets, RF.mapping.FIXED_FIELDS);
          if (det) { ctx.sheetIdx = det.sheet; ctx.headerRow = det.headerRow; ctx.map = det.map; }
          if (!ctx.mapped) {
            const book = RF.validate.validateFixedBook(ctx.read.sheets);
            if (book.abas.length > 1 || book.controlados.length) ctx.book = book;
          }
          ctx.mapped = true;
          renderFixedReview(box, ctx, done);
          prog(100, 'Revisão pronta. Nada foi alterado até você confirmar.');
        };
        if (read.semTexto) {
          prog(100, 'Este arquivo não possui texto legível. Use um arquivo de planilha para o cadastro fixo.');
          revEl.innerHTML = '<div class="alert warn">⚠ Imagens e PDFs digitalizados não têm extração automática. Para o cadastro fixo, use XLSX/CSV ou adicione os vínculos manualmente.</div>';
          return;
        }
        go();
      } catch (e) {
        progEl.innerHTML = `<div class="alert error">✖ ${esc(e.message)}</div>`;
      }
    });
  }

  function renderFixedReview(box, ctx, done) {
    const revEl = box.querySelector('.import-review');
    revEl.innerHTML = '';
    const missing = ctx.book ? [] : RF.mapping.missingRequired(ctx.map, RF.mapping.FIXED_FIELDS);
    if (ctx.book) {
      const b = ctx.book;
      const d = document.createElement('div');
      d.className = 'panel';
      d.innerHTML = `<h3>Abas lidas</h3>
        <ul class="small">${b.abas.map((a) => `<li><strong>${esc(a.name.trim())}</strong>: ${a.vinculos} vínculo(s)${a.repetidos ? `, ${a.repetidos} repetido(s) de outras abas (entram uma vez)` : ''}${a.erros ? `, <span class="warn-text">${a.erros} com erro</span>` : ''}</li>`).join('')}
        ${b.abasIgnoradas.length ? `<li class="muted">Ignoradas (sem as colunas COD e END FIXO): ${b.abasIgnoradas.map((n) => esc(n.trim())).join(', ')}</li>` : ''}
        ${b.ignored.titulos ? `<li class="muted">Linhas de título sem COD e END FIXO ignoradas: ${b.ignored.titulos}</li>` : ''}</ul>
        <button class="btn secondary sm" data-single>Ler uma única aba com mapeamento manual</button>`;
      d.querySelector('[data-single]').onclick = () => { ctx.book = null; ctx.forceMapping = true; renderFixedReview(box, ctx, done); };
      revEl.appendChild(d);
    } else revEl.appendChild(mappingEditor(ctx, RF.mapping.FIXED_FIELDS, () => renderFixedReview(box, ctx, done)));
    if (missing.length) {
      const d = document.createElement('div');
      d.innerHTML = '<div class="alert error">✖ Identifique as colunas COD e END FIXO no mapeamento acima.</div>';
      revEl.appendChild(d);
      return;
    }
    const v = ctx.book || RF.validate.validateFixed(ctx.read.sheets[ctx.sheetIdx], ctx.headerRow, ctx.map);
    const ctrlList = (ctx.book && ctx.book.controlados) || [];
    const ctrlNew = ctrlList.filter((c) => !RF.store.state.controlledCodes[c.codigo]);
    const cur = RF.store.state.fixed;
    const novos = v.items.filter((i) => !cur[i.endereco]);
    const alterados = v.items.filter((i) => cur[i.endereco] && (cur[i.endereco].codigo !== i.codigo || (cur[i.endereco].descricao || '') !== i.descricao || (cur[i.endereco].flowrack || '') !== i.flowrack || (cur[i.endereco].obs || '') !== i.obs));
    const inFile = new Set(v.items.map((i) => i.endereco));
    const removidos = Object.keys(cur).filter((a) => !inFile.has(a)).map((a) => ({ endereco: a, ...cur[a] }));
    const inexist = v.items.filter((i) => i.fisico !== 'operacional');
    const sec = document.createElement('section');
    sec.className = 'panel';
    sec.innerHTML = `
      <h3>Revisão do cadastro fixo — ${esc(ctx.file.name)}</h3>
      <p class="small">Mapeamento: COD/CODIGO → código · DESCRIÇÃO → nome · <strong>END / END.FLOWRACK → endereço do flowrack</strong> · <strong>END FIXO / ENDEREÇO.FIXO → endereço fixo do pulmão</strong>.</p>
      <div class="kpis compact">
        <div class="kpi green"><span class="kpi-label">Vínculos válidos</span><strong class="kpi-value">${v.items.length}</strong></div>
        <div class="kpi ${v.errors.length ? 'red' : ''}"><span class="kpi-label">Linhas com erro</span><strong class="kpi-value">${v.errors.length}</strong></div>
        <div class="kpi blue"><span class="kpi-label">Novos</span><strong class="kpi-value">${novos.length}</strong></div>
        <div class="kpi orange"><span class="kpi-label">Alterados</span><strong class="kpi-value">${alterados.length}</strong></div>
        <div class="kpi"><span class="kpi-label">Atuais fora do arquivo</span><strong class="kpi-value">${removidos.length}</strong></div>
      </div>
      ${inexist.length ? `<div class="alert warn">⚠ ${inexist.length} END FIXO fora do mapa do pulmão: ${inexist.map((i) => esc(i.endereco)).join(', ')}. Serão guardados, mas não aparecem no mapa.</div>` : ''}
      <div data-err></div><div data-items></div>
      <fieldset class="choice"><legend>Modo de aplicação</legend>
        <label><input type="radio" name="fxmode" value="merge" checked> Mesclar: incluir novos e atualizar alterados, mantendo os ${removidos.length} vínculo(s) atuais que não estão no arquivo</label>
        <label><input type="radio" name="fxmode" value="replace"> Substituir todo o cadastro fixo pelo arquivo (${removidos.length} vínculo(s) atuais serão removidos)</label>
      </fieldset>
      ${ctrlList.length ? `<label class="check"><input type="checkbox" name="fxctrl" checked> Cadastrar os ${ctrlList.length} código(s) da aba CONTROLADO como produtos controlados (${ctrlNew.length} novo(s)). Isso ativa a regra de sequência dos controlados e o aviso de controlado fora da área.</label>` : ''}
      ${v.errors.length ? `<label class="check"><input type="checkbox" name="fxdiscard"> Desconsiderar as ${v.errors.length} linha(s) com erro e aplicar somente os vínculos válidos</label>` : ''}
      <div class="row-actions"><button class="btn secondary" data-cancel>Cancelar</button><button class="btn primary" data-apply ${v.items.length ? '' : 'disabled'}>Aplicar cadastro fixo</button></div>`;
    revEl.appendChild(sec);
    if (v.errors.length) RF.ui.table(sec.querySelector('[data-err]'), { id: 'fx-err', title: 'Linhas com erro', rows: v.errors, reset: true, ruaKey: null, seqKey: null, columns: [{ key: 'aba', label: 'Aba', width: '7rem', hidden: !ctx.book }, { key: 'linha', label: 'Linha', type: 'num', width: '4.5rem' }, { key: 'motivo', label: 'Motivo' }, { key: 'dados', label: 'Dados', get: (x) => Object.entries(x.dados).map(([k, val]) => `${k}: ${val}`).join(' · ') }] });
    RF.ui.table(sec.querySelector('[data-items]'), { id: 'fx-items', title: 'Vínculos do arquivo', rows: v.items, reset: true, seqKey: null, pageSize: 25, columns: [{ key: 'aba', label: 'Aba', width: '7rem', hidden: !ctx.book }, { key: 'linha', label: 'Linha', type: 'num', width: '4.5rem' }, { key: 'codigo', label: 'COD', width: '6rem' }, { key: 'descricao', label: 'DESCRIÇÃO' }, { key: 'flowrack', label: 'END (flowrack)', width: '8rem' }, { key: 'endereco', label: 'END FIXO', width: '7rem' }, { key: 'obs', label: 'Obs.', width: '8rem' }, { key: 'situacao', label: 'Situação', width: '7rem', get: (i) => (!cur[i.endereco] ? 'Novo' : alterados.includes(i) ? 'Alterado' : 'Sem mudança') }] });
    sec.querySelector('[data-cancel]').onclick = () => { box.querySelector('.import-review').innerHTML = ''; box.querySelector('.import-progress').innerHTML = '<div class="alert info">Importação do cadastro fixo cancelada. Nada foi alterado.</div>'; };
    sec.querySelector('[data-apply]').onclick = async () => {
      if (v.errors.length && !sec.querySelector('[name=fxdiscard]').checked) return RF.ui.toast('Marque a opção para desconsiderar as linhas com erro, ou cancele.', 'warn');
      const mode = sec.querySelector('[name=fxmode]:checked').value;
      const msg = mode === 'replace' ? `Substituir todo o cadastro fixo (${Object.keys(cur).length} vínculos) pelos ${v.items.length} vínculos do arquivo?` : `Mesclar ${novos.length} novo(s) e ${alterados.length} alterado(s) ao cadastro fixo atual?`;
      if (!(await RF.ui.confirm('Confirmar cadastro fixo', msg, 'Aplicar'))) return;
      const next = mode === 'replace' ? {} : { ...cur };
      for (const i of v.items) next[i.endereco] = { codigo: i.codigo, descricao: i.descricao, flowrack: i.flowrack, obs: i.obs };
      await RF.store.saveFixed(next);
      const ck = sec.querySelector('[name=fxctrl]');
      if (ck && ck.checked && ctrlNew.length) {
        const cc = { ...RF.store.state.controlledCodes };
        for (const c of ctrlNew) cc[c.codigo] = { descricao: c.descricao, origem: 'Aba CONTROLADO do cadastro fixo', addedAt: U.stamp() };
        await RF.store.saveControlled(cc);
      }
      RF.ui.toast(`Cadastro fixo atualizado: ${Object.keys(next).length} vínculo(s).`);
      done && done();
    };
  }

  RF.importUI = { openStock, openFixed, manualEditor, MANUAL_HEADER };
})(window);
