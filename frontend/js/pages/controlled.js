/* RIOSFARMA — Controlados.
 * Área de controlados (endereço): Rua 03, lados ímpar e par, alturas 02–06 (49/51 e 22/24 somente 04–06).
 * Produto controlado (classificação): cadastro persistente de códigos, ou coluna de grupo do relatório.
 * A classificação NUNCA é deduzida a partir da localização. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;
  const { C, bindAddrLinks } = RF.pagesCommon;

  RF.router.register('controlados', {
    title: 'Controlados',
    render(el, params) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      let ver = params.ver || 'area'; // area | todos | fora
      const codes = Object.entries(st.controlledCodes).map(([codigo, v]) => ({ codigo, descricao: v.descricao || '', origem: v.origem || 'cadastro manual', addedAt: v.addedAt || null }));
      const areaAddrs = an.addresses.filter((a) => a.areaControlados);
      const vazios = areaAddrs.filter((a) => a.status === 'vazio').length;
      el.innerHTML = `
        ${RF.layout.heading('Controlados', 'Área de controlados: Rua 03, lados ímpar e par, alturas 02 a 06 (posições 49, 51, 22 e 24 somente 04 a 06). Endereço da área ≠ produto classificado como controlado. Regra de sequência dos controlados: sequência 1 não pode ficar nas alturas 05 e 06; as demais sequências podem ficar em qualquer altura.')}
        ${RF.layout.noImportNotice()}
        ${!codes.length ? '<div class="alert warn">⚠ Nenhum produto está classificado como controlado. O relatório atual não informa essa classificação: importe o cadastro fixo com a aba CONTROLADO (em Endereços fixos) ou cadastre os códigos em “Produtos classificados como controlados” abaixo.</div>' : ''}
        ${an.controlledOutside.length ? `<div class="alert error">🔒 ${an.controlledOutside.length} registro(s) de produto controlado fora da área permitida.</div>` : ''}
        <div class="chip-bar">${RF.ui.pill(`${areaAddrs.length} endereços na área`, 'purple', '▌')} ${RF.ui.pill(`${areaAddrs.filter((a) => a.status === 'ocupado').length} ocupados`, 'blue')} ${RF.ui.pill(`${an.hasImport ? vazios : '—'} vazios`, 'green')} ${RF.ui.pill(`${codes.length} produto(s) classificados`, 'purple', '🔒')}</div>
        <section class="panel"><h2>Mapa da área de controlados (Rua 03, alturas 02–06)</h2>${RF.ui.map.legend()}<div id="cmap"></div></section>
        <section class="panel">
          <div class="seg" role="group" aria-label="Exibir">
            ${[['area', 'Produtos na área'], ['fora', '🔒 Controlados fora da área'], ['todos', 'Todos os produtos']].map(([k, l]) => `<button class="btn sm ${ver === k ? 'primary' : 'secondary'}" data-ver="${k}" aria-pressed="${ver === k}">${l}</button>`).join('')}
          </div>
          <div id="ct"></div>
        </section>
        <details class="panel collapsible" ${params.cad ? 'open' : ''}>
          <summary><h2>Produtos classificados como controlados</h2><span class="muted small">${codes.length} código(s)</span></summary>
          <form id="c-add" class="inline-form">
            <label>Códigos (um por linha, ou separados por vírgula/espaço)<textarea name="codes" rows="3" placeholder="Ex.: 12345&#10;67890"></textarea></label>
            <button class="btn primary" type="submit">＋ Classificar como controlados</button>
          </form>
          <div id="c-codes"></div>
        </details>`;
      bindAddrLinks(el);
      RF.ui.map.render(el.querySelector('#cmap'), an, { streets: ['03'], heights: [2, 3, 4, 5, 6], onlyAddrs: new Set(areaAddrs.map((a) => a.endereco)) });
      const ctrlFlag = (r) => (an.isControlledProduct(r) ? '🔒 Controlado' : '');
      const datasets = {
        area: () => an.records.filter((r) => P.isControlledArea(r.endereco) && Number(r.estoque) > 0),
        fora: () => an.controlledOutside,
        todos: () => an.recordsPositive,
      };
      const titles = { area: 'Produtos na área de controlados', fora: 'Controlados fora da área', todos: 'Todos os produtos' };
      const draw = () => {
        RF.ui.table(el.querySelector('#ct'), {
          id: 'controlados-' + ver, title: titles[ver], rows: datasets[ver](), sort: 'endereco',
          emptyText: ver === 'fora' ? 'Nenhum controlado fora da área.' : 'Nenhum registro.',
          columns: [
            C.endereco,
            { key: 'area', label: 'Na área?', width: '6rem', get: (r) => (P.isControlledArea(r.endereco) ? 'Sim' : 'Não'), render: (r) => (P.isControlledArea(r.endereco) ? RF.ui.pill('▌ Sim', 'purple') : RF.ui.pill('Não', 'gray')) },
            C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque,
            { key: 'classe', label: 'Classificação', width: '8rem', get: ctrlFlag, render: (r) => (an.isControlledProduct(r) ? RF.ui.pill('🔒 Controlado', 'purple') : '') },
          ],
        });
      };
      el.querySelectorAll('[data-ver]').forEach((b) => (b.onclick = () => {
        ver = b.dataset.ver;
        el.querySelectorAll('[data-ver]').forEach((x) => { x.className = 'btn sm ' + (x.dataset.ver === ver ? 'primary' : 'secondary'); x.setAttribute('aria-pressed', String(x.dataset.ver === ver)); });
        draw();
      }));
      draw();

      // Cadastro de códigos controlados
      const descOf = (code) => { const r = st.stock.find((x) => String(x.codigo) === code); return r ? r.descricao : ''; };
      el.querySelector('#c-add').onsubmit = async (e) => {
        e.preventDefault();
        const list = String(e.target.codes.value).split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
        if (!list.length) return RF.ui.toast('Informe ao menos um código.', 'warn');
        const next = { ...st.controlledCodes };
        for (const c of list) next[c] = next[c] || { descricao: descOf(c), origem: 'cadastro manual', addedAt: U.stamp() };
        await RF.store.saveControlled(next);
        RF.ui.toast(`${list.length} código(s) classificados como controlados.`);
        RF.router.go('controlados', { cad: 1 });
      };
      RF.ui.table(el.querySelector('#c-codes'), {
        id: 'controlados-codigos', title: 'Produtos classificados como controlados', rows: codes, ruaKey: null, seqKey: null, sort: 'codigo',
        emptyText: 'Nenhum código cadastrado.',
        columns: [{ key: 'codigo', label: 'Código', width: '7rem' }, { key: 'descricao', label: 'Descrição' }, { key: 'origem', label: 'Origem', width: '10rem' }, { key: 'addedAt', label: 'Incluído em', type: 'date', width: '7rem' }, { key: 'acoes', label: 'Ações', type: 'actions', width: '7rem' }],
        actions: [{ label: 'Remover', cls: 'danger', onClick: async (r) => {
          if (!(await RF.ui.confirm('Remover classificação', `Deixar de classificar ${r.codigo} como controlado?`, 'Remover', true))) return;
          const next = { ...RF.store.state.controlledCodes };
          delete next[r.codigo];
          await RF.store.saveControlled(next);
          RF.router.go('controlados', { cad: 1 });
        } }],
      });
    },
  });
})(window);
