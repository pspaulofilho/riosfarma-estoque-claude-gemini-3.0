/* RIOSFARMA — Endereços fixos: mapa somente dos fixos válidos, irregularidades e manutenção do cadastro.
 * Cadastro persistente: muda só por edição/importação explícita ou restauração de backup. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;
  const { addrLink, bindAddrLinks, locList } = RF.pagesCommon;

  const STATUS = { correto: ['✔ Correto', 'green'], vazio: ['□ Vazio', 'orange'], incorreto: ['⚠ Produto incorreto', 'red'], 'sem-info': ['Aguardando relatório', 'gray'] };
  const mem = { rua: '' };

  /** Origem sugerida em texto curto (endereço, sequência e lote). */
  const origemTxt = (o) => (o ? `${o.endereco} · seq. ${o.sequencia ?? '—'}${o.lote ? ' · lote ' + o.lote : ''}` : '');

  /** Mapa do pulmão completo (todas as alturas), com destaque somente nos endereços fixos. */
  function drawFixedMap(host, an) {
    const byAddr = new Map(an.fixedStatus.map((f) => [f.endereco, f]));
    return RF.ui.map.render(host, an, {
      streets: mem.rua ? [mem.rua] : an.streets,
      match: (a) => byAddr.has(a.endereco),
      emptyText: 'Nenhum endereço para exibir.',
      cellClass: (a) => (byAddr.has(a.endereco) ? 'fx-' + byAddr.get(a.endereco).status : ''),
      cellContent: (a) => {
        const f = byAddr.get(a.endereco);
        if (!f) return { main: a.status === 'ocupado' ? `${a.produtos.length} prod.` : a.status === 'vazio' ? 'vazio' : '', qty: '' };
        const o = f.origemSugerida;
        const qty = f.status === 'correto' ? `${U.fmtNum(f.quantidadeEsperado)} un.` : f.status === 'vazio' ? (o ? `← ${o.endereco}${o.tipo === 'temporario' ? ' (temp.)' : ''}` : 'vazio') : f.status === 'incorreto' ? '⚠ outro produto' : '';
        const tip = `Fixo de ${f.codigo}${f.descricao ? ' — ' + f.descricao : ''} · ${STATUS[f.status][0]}${o ? ` · pegar em ${origemTxt(o)}${o.tipo === 'temporario' ? ` (produto ${o.codigo}, temporário)` : ''}` : ''}`;
        return { main: `★ ${f.codigo}`, qty, tip };
      },
    });
  }

  RF.router.register('fixos', {
    title: 'Endereços fixos',
    render(el) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const counts = { correto: 0, vazio: 0, incorreto: 0, 'sem-info': 0 };
      for (const f of an.fixedStatus) counts[f.status]++;
      el.innerHTML = `
        ${RF.layout.heading('Endereços fixos', 'Mapa do pulmão com todas as alturas e destaque nos endereços fixos, com a situação do produto esperado em cada um. Endereço fixo vazio mostra onde pegar o produto: o correto em sequência 1 ou, se não houver, na menor sequência disponível; sem o produto em nenhum local, sugere temporariamente outro produto em sequência 1 das alturas 05/06. O cadastro é preservado entre importações de estoque.')}
        ${RF.layout.noImportNotice()}
        <div class="chip-bar">${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${RF.ui.pill(`${STATUS[k][0]}: ${n}`, STATUS[k][1])}`).join(' ')} <span class="muted small">${an.fixedStatus.length} endereço(s) fixo(s) no mapa</span></div>
        <section class="panel">
          <div class="panel-head-row"><h2>Mapa dos endereços fixos</h2>
            <label class="dt-field"><span>Rua</span><select id="fx-rua"><option value="">Todas</option>${an.streets.map((r) => `<option value="${r}">Rua ${r}</option>`).join('')}</select></label></div>
          <div class="legend"><span class="lg fx-correto">✔ Produto correto</span><span class="lg fx-vazio">□ Vazio (← onde pegar)</span><span class="lg fx-incorreto">⚠ Outro produto no fixo</span><span class="lg ctrl">▌Área de controlados</span><span class="lg">Esmaecidos: endereços que não são fixos</span></div>
          <div id="fx-map"></div>
        </section>
        ${an.fixedInvalid.length ? `<div class="alert warn">⚠ Fixos cadastrados fora do mapa do pulmão: ${an.fixedInvalid.map((f) => `${esc(f.endereco)} (${esc(f.codigo)})`).join(', ')}.</div>` : ''}
        <section class="panel"><h2>★ Endereços fixos vazios — onde pegar o produto</h2><div id="fx-empty"></div></section>
        <section class="panel"><h2>⚠ Produto incorreto no fixo</h2>${RF.pagesCommon.fixedWrongDetail(an.fixedWrong)}</section>
        <details class="panel collapsible" id="fx-maint">
          <summary><h2>Cadastro fixo — importar e manter</h2><span class="muted small">${Object.keys(st.fixed).length} vínculo(s) · CODIGO, DESCRIÇÃO, END.FLOWRACK (flowrack) e ENDEREÇO.FIXO (pulmão)</span></summary>
          <div class="maint-actions">
            <button class="btn primary" id="fx-import">⬆ Importar cadastro fixo</button>
            <button class="btn secondary" id="fx-add">＋ Adicionar vínculo</button>
          </div>
          <div id="fx-import-area"></div>
          <div id="fx-table"></div>
        </details>`;
      bindAddrLinks(el);
      el.querySelector('#fx-rua').value = mem.rua;
      el.querySelector('#fx-rua').onchange = (e) => { mem.rua = e.target.value; drawFixedMap(el.querySelector('#fx-map'), an); };
      drawFixedMap(el.querySelector('#fx-map'), an);
      RF.ui.table(el.querySelector('#fx-empty'), {
        id: 'fixos-vazios', title: 'Endereços fixos vazios — onde pegar o produto', rows: an.fixedEmpty, sort: 'endereco', seqKey: null,
        emptyText: an.hasImport ? 'Nenhum endereço fixo vazio.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'endereco', label: 'Fixo vazio', type: 'addr', width: '7rem', render: (r) => addrLink(r.endereco) },
          { key: 'codigo', label: 'Produto do fixo', width: '6rem' },
          { key: 'descricao', label: 'Descrição' },
          { key: 'tipo', label: 'Sugestão', width: '9rem', get: (r) => (!r.origemSugerida ? 'Sem sugestão' : r.origemSugerida.tipo === 'temporario' ? 'Outro produto (temporário)' : `Produto correto, seq. ${r.origemSugerida.sequencia ?? '—'}`), render: (r) => (!r.origemSugerida ? '<span class="muted">Sem sugestão</span>' : r.origemSugerida.tipo === 'temporario' ? RF.ui.pill('Outro produto (temporário)', 'orange') : RF.ui.pill(`Produto correto · seq. ${r.origemSugerida.sequencia ?? '—'}`, r.origemSugerida.sequencia === 1 ? 'green' : 'blue')) },
          { key: 'origem', label: 'Pegar em', width: '8rem', get: (r) => (r.origemSugerida ? r.origemSugerida.endereco : ''), render: (r) => (r.origemSugerida ? `${addrLink(r.origemSugerida.endereco)} <b>${U.fmtNum(r.origemSugerida.quantidade)}</b> un.` : '—') },
          { key: 'produtoOrigem', label: 'Produto a pegar', width: '12rem', get: (r) => (r.origemSugerida ? `${r.origemSugerida.codigo} — ${r.origemSugerida.descricao}` : '') },
          { key: 'loteOrigem', label: 'Lote', width: '7rem', get: (r) => (r.origemSugerida ? r.origemSugerida.lote : '') },
          { key: 'outros', label: 'Outros locais do produto do fixo', width: '20%', get: (r) => r.localizacoes.filter((l) => !r.origemSugerida || r.origemSugerida.tipo === 'temporario' || l.endereco !== r.origemSugerida.endereco || l.lote !== r.origemSugerida.lote).map((l) => `${l.endereco} seq. ${l.sequencia ?? '—'} lote ${l.lote || '—'}: ${l.quantidade}`).join(' | '), render: (r) => locList(r.localizacoes.filter((l) => !r.origemSugerida || r.origemSugerida.tipo === 'temporario' || l.endereco !== r.origemSugerida.endereco || l.lote !== r.origemSugerida.lote)) },
        ],
      });
      const rows = Object.entries(st.fixed).map(([endereco, f]) => ({ endereco, ...f, fisico: P.classify(endereco) }));
      RF.ui.table(el.querySelector('#fx-table'), {
        id: 'fixos-cadastro', title: 'Cadastro de endereços fixos', rows, sort: 'endereco', seqKey: null,
        columns: [
          { key: 'codigo', label: 'COD', width: '6rem' },
          { key: 'descricao', label: 'DESCRIÇÃO' },
          { key: 'flowrack', label: 'END.FLOWRACK', width: '8rem' },
          { key: 'endereco', label: 'ENDEREÇO.FIXO (pulmão)', width: '9rem', render: (r) => addrLink(r.endereco) + (r.fisico !== 'operacional' ? ' ' + RF.ui.pill('fora do mapa', 'red') : '') },
          { key: 'obs', label: 'Obs.', width: '8rem' },
          { key: 'acoes', label: 'Ações', type: 'actions', width: '10rem' },
        ],
        actions: [
          { label: 'Editar', onClick: (r) => edit(r) },
          { label: 'Remover', cls: 'danger', onClick: async (r) => {
            if (!(await RF.ui.confirm('Remover vínculo fixo', `Remover o vínculo do endereço ${r.endereco} (${r.codigo})?`, 'Remover', true))) return;
            const f = { ...RF.store.state.fixed };
            delete f[r.endereco];
            await RF.store.saveFixed(f);
            RF.ui.toast('Vínculo removido.');
            keepOpen();
          } },
        ],
      });
      el.querySelector('#fx-add').onclick = () => edit(null);
      el.querySelector('#fx-import').onclick = () => RF.importUI.openFixed(el.querySelector('#fx-import-area'), keepOpen);
      if (sessionStorage.getItem('rf_fx_open') === '1') el.querySelector('#fx-maint').open = true;
      el.querySelector('#fx-maint').addEventListener('toggle', (e) => sessionStorage.setItem('rf_fx_open', e.target.open ? '1' : '0'));
    },
  });

  function keepOpen() {
    sessionStorage.setItem('rf_fx_open', '1');
    RF.router.refresh();
  }

  function edit(r) {
    const body = `<form class="form-grid" id="fx-form">
      <label>COD (código do produto)<input name="codigo" required value="${esc(r ? r.codigo : '')}" autofocus></label>
      <label>DESCRIÇÃO<input name="descricao" value="${esc(r ? r.descricao : '')}"></label>
      <label>END (endereço do flowrack)<input name="flowrack" value="${esc(r ? r.flowrack : '')}"></label>
      <label>END FIXO (endereço do pulmão, RR.PP.AA)<input name="endereco" required value="${esc(r ? r.endereco : '')}" placeholder="03.21.05"></label>
      <label>Observação<input name="obs" value="${esc(r ? r.obs || '' : '')}"></label>
    </form>`;
    RF.ui.modal({
      title: r ? `Editar vínculo ${r.endereco}` : 'Adicionar vínculo fixo', body: RF.ui.raw(body),
      actions: [{ label: 'Cancelar', cls: 'secondary', value: null }, { label: 'Salvar', cls: 'primary', onClick: async (dlg) => {
        const fd = Object.fromEntries(new FormData(dlg.querySelector('#fx-form')));
        const addr = P.normalizeAddr(fd.endereco);
        if (!String(fd.codigo).trim()) throw new Error('Informe o COD.');
        if (!addr || !P.isWellFormed(addr)) throw new Error('END FIXO deve estar no formato RR.PP.AA (alturas 00–06).');
        if (!P.isOperational(addr) && !(await RF.ui.confirm('Endereço fora do mapa', `${addr} não faz parte do mapa do pulmão. Salvar assim mesmo? Ele não aparecerá no mapa.`, 'Salvar mesmo assim'))) return false;
        const f = { ...RF.store.state.fixed };
        const other = f[addr];
        if (other && (!r || r.endereco !== addr) && !(await RF.ui.confirm('Endereço já vinculado', `${addr} já é fixo de ${other.codigo}. Substituir?`, 'Substituir'))) return false;
        if (r && r.endereco !== addr) delete f[r.endereco];
        f[addr] = { codigo: String(fd.codigo).trim(), descricao: String(fd.descricao || '').trim(), flowrack: String(fd.flowrack || '').trim(), obs: String(fd.obs || '').trim() };
        await RF.store.saveFixed(f);
        RF.ui.toast('Cadastro fixo salvo.');
        setTimeout(keepOpen, 0);
      } }],
    });
  }
})(window);
