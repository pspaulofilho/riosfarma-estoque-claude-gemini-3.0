/* RIOSFARMA — Relatórios, Configurações (backup, restauração, tema) e Minha conta. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C } = RF.pagesCommon;

  /* ---------------- Relatórios ---------------- */
  const REPORTS = [
    { key: 'produtos', label: 'Produtos', rows: (an) => an.recordsPositive, cols: [C.endereco, C.codigo, C.descricao, C.fornecedor, C.lote, C.validade, C.sequencia, C.estoque] },
    { key: 'vazios', label: 'Endereços vazios', rows: (an) => an.empties, cols: [C.endereco, { key: 'categoria', label: 'Categoria', get: (r) => RF.analysis.CATEGORY_LABEL[r.categoria] }], seq: false },
    { key: 'fora', label: 'Fora do endereço correto', rows: (an) => an.outOfPlace, cols: [{ key: 'tipo', label: 'Irregularidade' }, C.endereco, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque, { key: 'detalhe', label: 'Detalhe' }] },
    { key: 'fixos', label: 'Produto incorreto no fixo (com localizações em sequência 1)', rows: (an) => an.fixedWrong, cols: [C.endereco, { key: 'codigo', label: 'Esperado' }, { key: 'descricao', label: 'Descrição esperada' }, { key: 'presente', label: 'Esperado presente?', get: (r) => (r.esperadoPresente ? 'Sim' : 'Não') }, { key: 'encontrado', label: 'Encontrado(s)', get: (r) => r.outros.map((o) => `${o.codigo} (${o.quantidade})`).join(' | ') }, { key: 'seq1', label: 'Esperado em seq. 1', get: (r) => r.localizacoesSeq1.map((l) => `${l.endereco}${l.lotes.length ? ' lote ' + l.lotes.join('/') : ''}: ${l.quantidade}`).join(' | ') || 'não encontrado' }], seq: false },
    { key: 'fixosvazios', label: 'Endereços fixos vazios (onde pegar o produto)', rows: (an) => an.fixedEmpty, cols: [C.endereco, { key: 'codigo', label: 'Produto do fixo' }, { key: 'descricao', label: 'Descrição' }, { key: 'tipo', label: 'Sugestão', get: (r) => (!r.origemSugerida ? 'Sem sugestão' : r.origemSugerida.tipo === 'temporario' ? 'Outro produto (temporário)' : `Produto correto, seq. ${r.origemSugerida.sequencia ?? '—'}`) }, { key: 'origem', label: 'Pegar em', get: (r) => (r.origemSugerida ? `${r.origemSugerida.endereco}: ${r.origemSugerida.quantidade}` : '—') }, { key: 'prod', label: 'Produto a pegar', get: (r) => (r.origemSugerida ? r.origemSugerida.codigo : '') }, { key: 'lote', label: 'Lote', get: (r) => (r.origemSugerida ? r.origemSugerida.lote : '') }, { key: 'locais', label: 'Locais do produto do fixo', get: (r) => r.localizacoes.map((l) => `${l.endereco} seq. ${l.sequencia ?? '—'} lote ${l.lote || '—'}: ${l.quantidade}`).join(' | ') || '—' }], seq: false },
    { key: 'sequencia', label: 'Sequência 5+ em altura irregular', rows: (an) => an.seqIrregular, cols: [C.endereco, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque] },
    { key: 'lotes', label: 'Lotes em vários endereços (mesmo lote, validade e sequência)', rows: (an) => an.multiLots, cols: [C.codigo, C.descricao, C.lote, C.validade, C.sequencia, { key: 'fixo', label: 'Endereço fixo', get: (r) => (r.temFixo ? r.enderecosFixos.join(' | ') : '') }, { key: 'enderecos', label: 'Endereços', get: (r) => r.enderecos.map((x) => `${x.endereco}: ${x.quantidade}`).join(' | ') }, { key: 'total', label: 'Total', type: 'num' }], rua: false },
    { key: 'validades', label: 'Validades (vencidos e até 14 meses)', rows: (an) => an.validity, cols: [{ key: 'situacao', label: 'Situação' }, C.validade, { key: 'dias', label: 'Dias', type: 'num' }, C.codigo, C.descricao, C.lote, C.endereco, C.sequencia, C.estoque] },
    { key: 'controlados', label: 'Controlados fora da área', rows: (an) => an.controlledOutside, cols: [C.endereco, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque] },
    { key: 'sugestoes', label: 'Sugestões de organização', rows: (an) => an.suggestions, cols: [{ key: 'tipo', label: 'Tipo' }, C.codigo, C.descricao, C.sequencia, C.estoque, { key: 'origem', label: 'Origem' }, { key: 'destino', label: 'Destino', get: (r) => r.destino || '—' }, { key: 'observacao', label: 'Observação' }] },
  ];

  RF.router.register('relatorios', {
    title: 'Relatórios',
    render(el, params) {
      const an = RF.store.analysis();
      const sel = REPORTS.find((r) => r.key === params.r) || REPORTS[0];
      el.innerHTML = `
        ${RF.layout.heading('Relatórios', 'Escolha o conteúdo, aplique filtros e exporte em CSV (compatível com Excel, separador “;”) ou imprima/salve em PDF. O arquivo identifica o relatório, os filtros aplicados e a data de geração.')}
        <label class="dt-field wide"><span>Relatório</span><select id="r-sel">${REPORTS.map((r) => `<option value="${r.key}" ${r === sel ? 'selected' : ''}>${esc(r.label)} (${U.fmtNum(r.rows(an).length)})</option>`).join('')}</select></label>
        <div id="t"></div>`;
      el.querySelector('#r-sel').onchange = (e) => RF.router.go('relatorios', { r: e.target.value });
      RF.pagesCommon.bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'rel-' + sel.key, title: sel.label, exportName: 'RIOSFARMA_' + sel.label, rows: sel.rows(an), columns: sel.cols,
        ruaKey: sel.rua === false ? null : 'endereco', seqKey: sel.seq === false ? null : 'sequencia',
      });
    },
  });

  /* ---------------- Configurações ---------------- */
  RF.router.register('configuracoes', {
    title: 'Configurações',
    render(el) {
      const st = RF.store.state;
      el.innerHTML = `
        ${RF.layout.heading('Configurações', 'Aparência, backup completo e restauração.')}
        <section class="panel">
          <h2>Aparência</h2>
          <label class="dt-field"><span>Tema</span><select id="set-theme">${Object.entries(RF.theme.THEMES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        </section>
        <section class="panel">
          <h2>Backup completo</h2>
          <p>Gera um arquivo JSON com estoque atual, histórico (com cópias restauráveis), cadastro fixo, produtos controlados, contas (somente hash das senhas) e preferências. Use-o para transferir os dados para outro computador ou navegador.</p>
          <p class="small warn-text">⚠ O backup contém dados da empresa e os hashes das senhas: guarde-o em local seguro e não o publique em repositórios.</p>
          <button class="btn primary" id="bk-make">⬇ Baixar backup completo</button>
        </section>
        <section class="panel">
          <h2>Restaurar backup</h2>
          <p>Aceita backups desta versão e do sistema anterior. O arquivo é validado e um resumo é exibido antes da confirmação. <strong>Restaurar substitui todos os dados atuais deste navegador</strong>, inclusive as contas e senhas, pelas do backup.</p>
          <input type="file" id="bk-file" accept=".json,application/json">
          <div id="bk-info"></div>
        </section>
        <section class="panel">
          <h2>Armazenamento</h2>
          <p class="small">Os dados ficam no IndexedDB deste navegador, nesta origem (${esc(location.protocol === 'file:' ? 'arquivo local' : location.origin)}), banco “${esc(RF.db.name)}”. Não há sincronização entre computadores, navegadores ou cópias do arquivo: use o backup para transferir. Limpar os dados de navegação apaga estas informações.</p>
          <dl class="facts small">
            <dt>Registros no estoque atual</dt><dd>${U.fmtNum(st.stock.length)}</dd>
            <dt>Endereços no mapa do pulmão</dt><dd>${U.fmtNum(RF.physical.allAddresses().length)}</dd>
            <dt>Vínculos fixos</dt><dd>${U.fmtNum(Object.keys(st.fixed).length)}</dd>
            <dt>Produtos controlados cadastrados</dt><dd>${U.fmtNum(Object.keys(st.controlledCodes).length)}</dd>
            ${st.migration ? `<dt>Migração</dt><dd>Dados importados do sistema anterior em ${esc(U.fmtDateTime(st.migration.at))} (o banco antigo foi mantido intacto).</dd>` : ''}
          </dl>
        </section>`;
      const sel = el.querySelector('#set-theme');
      sel.value = RF.theme.get();
      sel.onchange = () => { RF.theme.apply(sel.value); const b = document.getElementById('btn-theme'); if (b) b.textContent = sel.value === 'escuro' ? '☀ Claro vivo' : '🌙 Escuro'; RF.ui.toast('Tema aplicado: ' + RF.theme.THEMES[sel.value]); };
      el.querySelector('#bk-make').onclick = async () => {
        const b = await RF.store.buildBackup();
        RF.ui.download(`RIOSFARMA_backup_${U.today()}.json`, JSON.stringify(b), 'application/json');
        RF.ui.toast('Backup gerado.');
      };
      el.querySelector('#bk-file').onchange = async (e) => {
        const f = e.target.files[0];
        const info = el.querySelector('#bk-info');
        if (!f) return;
        try {
          const obj = JSON.parse(RF.readers.decodeText(await f.arrayBuffer()));
          const sum = RF.store.inspectBackup(obj);
          info.innerHTML = `<div class="alert info"><strong>Backup válido (${esc(sum.tipo)})</strong>${sum.criadoEm ? ` · criado em ${esc(U.fmtDateTime(sum.criadoEm))}` : ''}<br>Contas: ${sum.usuarios} · Registros de estoque: ${U.fmtNum(sum.estoque)} · Vínculos fixos: ${sum.fixos} · Importações no histórico: ${sum.historico}</div><button class="btn danger" id="bk-apply">Restaurar este backup</button>`;
          info.querySelector('#bk-apply').onclick = async () => {
            if (!(await RF.ui.confirm('Restaurar backup', 'Todos os dados atuais deste navegador (estoque, histórico, cadastro fixo, contas e senhas) serão substituídos pelos do backup. Continuar?', 'Restaurar', true))) return;
            try {
              await RF.store.restoreBackup(sum);
              RF.ui.toast('Backup restaurado.');
              if (!RF.auth.current()) { RF.auth.logout(); RF.layout.showLogin('Backup restaurado. Entre novamente.'); } else RF.layout.startShell();
            } catch (err) { RF.ui.toast('Falha na restauração — dados atuais mantidos. ' + err.message, 'error'); }
          };
        } catch (err) {
          info.innerHTML = `<div class="alert error">✖ ${esc(err.message)}</div>`;
        }
        e.target.value = '';
      };
    },
  });

  /* ---------------- Minha conta ---------------- */
  RF.router.register('conta', {
    title: 'Minha conta',
    render(el) {
      const u = RF.auth.findUser(RF.auth.current());
      el.innerHTML = `
        ${RF.layout.heading('Minha conta', '')}
        <section class="panel">
          <dl class="facts"><dt>Usuário</dt><dd>${esc(u.username)}</dd><dt>Perfil</dt><dd>Empilhador (acesso completo)</dd>${u.passwordChangedAt ? `<dt>Senha alterada em</dt><dd>${esc(U.fmtDateTime(u.passwordChangedAt))}</dd>` : ''}</dl>
        </section>
        <section class="panel">
          <h2>Alterar senha</h2>
          <form id="pw" class="form-grid narrow" autocomplete="off">
            <label>Senha atual<input type="password" name="atual" autocomplete="current-password" required></label>
            <label>Nova senha (mínimo 6 caracteres)<input type="password" name="nova" autocomplete="new-password" required minlength="6"></label>
            <label>Repita a nova senha<input type="password" name="repete" autocomplete="new-password" required></label>
            <label class="check"><input type="checkbox" id="pw-show"> Mostrar senhas</label>
            <button class="btn primary" type="submit">Salvar nova senha</button>
          </form>
        </section>
        <section class="panel"><p class="small muted">Login local deste navegador: protege o acesso casual ao sistema neste computador, mas não é autenticação de servidor nem proteção multiusuário.</p>
          <button class="btn secondary" id="logout2">Sair do sistema</button></section>`;
      el.querySelector('#pw-show').onchange = (e) => el.querySelectorAll('#pw input[type=password], #pw input[data-pw]').forEach((i) => { i.dataset.pw = '1'; i.type = e.target.checked ? 'text' : 'password'; });
      el.querySelector('#pw').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        if (f.nova.value !== f.repete.value) return RF.ui.toast('A confirmação não confere com a nova senha.', 'error');
        try {
          await RF.auth.changePassword(u.username, f.atual.value, f.nova.value);
          f.reset();
          RF.ui.toast('Senha alterada.');
        } catch (err) { RF.ui.toast(err.message, 'error'); }
      };
      el.querySelector('#logout2').onclick = () => { RF.auth.logout(); location.hash = ''; RF.layout.showLogin(); };
    },
  });
})(window);
