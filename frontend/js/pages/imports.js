/* RIOSFARMA — Importar relatórios e Histórico de importações. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;

  RF.router.register('importar', {
    title: 'Importar relatórios',
    render(el) {
      const st = RF.store.state;
      el.innerHTML = `
        ${RF.layout.heading('Importar relatórios', 'Cada relatório de estoque confirmado substitui integralmente o estoque atual. O cadastro fixo e o histórico são preservados.')}
        <div class="tabs" role="tablist">
          <button class="tab active" role="tab" aria-selected="true" data-tab="estoque">📦 Relatório de estoque</button>
          <button class="tab" role="tab" aria-selected="false" data-tab="fixo">★ Cadastro fixo</button>
        </div>
        <section data-pane="estoque">
          <div class="panel small">
            <p><strong>Modelos reconhecidos:</strong> Avaliador de Sequência (aba “Base de Dados”: somente setor PULMAO compõe o pulmão; abas de resumo são ignoradas), PDF “WMS: Lote e Validade dos Produtos” (PRODUTO, DESCRIÇÃO, FORNECEDOR, ENDEREÇO, ESTOQUE, LOTE, VALIDADE — “ENDEREÇO DE LINHA” não é usado) e planilhas genéricas com cabeçalhos equivalentes.</p>
            <p><strong>PDF e imagens:</strong> PDFs com camada de texto têm os dados extraídos automaticamente para revisão. PDFs digitalizados e imagens não têm OCR embutido: o sistema abre uma grade de transcrição manual ao lado do documento. Tudo funciona offline; nenhum arquivo é enviado para serviços externos.</p>
            <p>Estoque atual: <strong>${U.fmtNum(st.stock.length)}</strong> registro(s)${st.lastImport ? ` · último relatório em ${esc(U.fmtDateTime(st.lastImport.data))}` : ''}.</p>
          </div>
          <div id="imp-stock"></div>
        </section>
        <section data-pane="fixo" hidden>
          <div class="panel small"><p>O cadastro fixo é persistente e não precisa ser reenviado a cada relatório. Colunas: <strong>COD</strong> (código), <strong>DESCRIÇÃO</strong> (nome), <strong>END</strong> (endereço do flowrack) e <strong>END FIXO</strong> (endereço fixo do pulmão). Cadastro atual: ${Object.keys(st.fixed).length} vínculo(s). <a href="#/fixos">Abrir Endereços fixos</a></p></div>
          <div id="imp-fixed"></div>
        </section>`;
      RF.importUI.openStock(el.querySelector('#imp-stock'));
      RF.importUI.openFixed(el.querySelector('#imp-fixed'), () => RF.router.go('fixos'));
      el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => {
        el.querySelectorAll('[data-tab]').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', String(x === b)); });
        el.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.tab));
      }));
    },
  });

  RF.router.register('historico', {
    title: 'Histórico de importações',
    render(el) {
      el.innerHTML = `${RF.layout.heading('Histórico de importações', `Data, arquivo, usuário, quantidade e linhas desconsideradas. Restaurar recoloca somente o estoque daquela importação; o cadastro fixo é preservado. As ${RF.store.SNAPSHOT_RETENTION} importações mais recentes mantêm cópia restaurável.`)}<div id="t"><p class="muted">Carregando…</p></div>`;
      RF.store.listImports().then((list) => {
        const rows = list.map((x) => ({ ...x, restauravel: Array.isArray(x.snapshot) }));
        RF.ui.table(el.querySelector('#t'), {
          id: 'historico', title: 'Histórico de importações', rows, sort: 'data', dir: 'desc', ruaKey: null, seqKey: null,
          searchKeys: ['arquivo', 'usuario', 'modelo'],
          emptyText: 'Nenhuma importação registrada.',
          columns: [
            { key: 'id', label: 'Nº', type: 'num', width: '4rem' },
            { key: 'data', label: 'Data', width: '9rem', get: (r) => r.data || '', render: (r) => esc(U.fmtDateTime(r.data)), csv: (r) => U.fmtDateTime(r.data) },
            { key: 'arquivo', label: 'Arquivo' },
            { key: 'usuario', label: 'Usuário', width: '7rem' },
            { key: 'quantidade', label: 'Registros', type: 'num', width: '6rem' },
            { key: 'errosDesconsiderados', label: 'Erros desconsiderados', type: 'num', width: '7rem', get: (r) => r.errosDesconsiderados || 0 },
            { key: 'modelo', label: 'Modelo/origem', width: '10rem', hidden: true, get: (r) => r.modelo || r.origem || '' },
            { key: 'restauravel', label: 'Cópia', width: '5rem', get: (r) => (r.restauravel ? 'Sim' : 'Não') },
            { key: 'acoes', label: 'Ações', type: 'actions', width: '12rem' },
          ],
          actions: [
            { label: 'Ver erros', show: (r) => (r.linhasDesconsideradas || []).length > 0, onClick: (r) => showErrors(r) },
            { label: 'Restaurar', cls: 'primary', show: (r) => r.restauravel, onClick: async (r) => {
              const ok = await RF.ui.confirm('Restaurar estoque anterior', RF.ui.raw(`<p>Restaurar o estoque da importação nº ${r.id} (${esc(r.arquivo)}, ${esc(U.fmtDateTime(r.data))}, ${U.fmtNum(r.quantidade)} registros)?</p><p>O estoque atual será substituído. O cadastro fixo é preservado. A restauração fica registrada no histórico.</p>`), 'Restaurar');
              if (!ok) return;
              try {
                await RF.store.restoreImport(r.id, RF.auth.current());
                RF.ui.toast('Estoque restaurado.');
                RF.router.refresh();
              } catch (e) { RF.ui.toast(e.message, 'error'); }
            } },
          ],
        });
      });
    },
  });

  function showErrors(r) {
    const list = r.linhasDesconsideradas || [];
    const body = document.createElement('div');
    RF.ui.modal({ title: `Linhas desconsideradas — importação nº ${r.id}`, body, wide: true });
    RF.ui.table(body, {
      id: 'hist-erros', title: `Linhas desconsideradas — importação ${r.id}`, rows: list, reset: true, ruaKey: null, seqKey: null,
      columns: [{ key: 'linha', label: 'Linha', type: 'num', width: '4.5rem' }, { key: 'motivo', label: 'Motivo' }, { key: 'dados', label: 'Dados', get: (x) => Object.entries(x.dados || {}).map(([k, v]) => `${k}: ${v}`).join(' · ') }],
    });
  }
})(window);
