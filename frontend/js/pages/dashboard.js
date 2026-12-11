/* RIOSFARMA — Dashboard: indicadores calculados sobre a base operacional válida. Cada cartão abre a consulta. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;

  function card(label, value, route, params, kind, icon, hint) {
    const qs = params ? '?' + Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : '';
    return `<a class="kpi ${kind || ''}" href="#/${route}${qs}"><span class="kpi-ico" aria-hidden="true">${icon || ''}</span><span class="kpi-label">${esc(label)}</span><strong class="kpi-value">${value}</strong>${hint ? `<span class="kpi-hint">${esc(hint)}</span>` : ''}</a>`;
  }

  /** Mapa de calor sequência × altura (uma linha por sequência, cor proporcional à parte da linha). */
  function seqHeightChart(an) {
    const H = [0, 1, 2, 3, 4, 5, 6];
    const rows = an.seqByHeight;
    if (!rows.length) return '<p class="muted">Nenhum registro com sequência válida.</p>';
    const head = `<tr><th scope="col">Sequência</th>${H.map((x) => `<th scope="col">Alt. ${U.pad2(x)}</th>`).join('')}<th scope="col">Mais comum</th><th scope="col">Total</th></tr>`;
    const body = rows.map((r) => {
      const tot = r.alturas.reduce((s, c) => s + c.registros, 0);
      const max = Math.max(...r.alturas.map((c) => c.registros));
      const top = H.filter((x) => max > 0 && r.alturas[x].registros === max);
      const cells = H.map((x) => {
        const c = r.alturas[x];
        const share = tot ? c.registros / tot : 0;
        const pct = Math.round(share * 100);
        const allowed = RF.analysis.seqAllowed(r.seq, x, false);
        const tip = `Sequência ${r.rotulo} na altura ${U.pad2(x)}: ${U.fmtNum(c.registros)} registro(s), ${pct}% da sequência, ${U.fmtNum(c.unidades)} un.${allowed ? '' : ' · fora da altura permitida (regra geral)'}`;
        const fill = c.registros ? Math.max(8, Math.round(share * 100)) : 0;
        return `<td class="hm-cell${c.registros ? '' : ' zero'}${allowed ? '' : ' off'}${top.includes(x) ? ' top' : ''}" style="--p:${fill}%" data-dark="${fill >= 55 ? 1 : 0}" title="${esc(tip)}"><span class="hm-n">${c.registros ? (top.includes(x) ? '● ' : '') + U.fmtNum(c.registros) : '·'}</span>${c.registros ? `<span class="hm-p">${pct}%</span>` : ''}</td>`;
      }).join('');
      return `<tr><th scope="row">${esc(r.rotulo)}</th>${cells}<td class="hm-top">${top.map((x) => 'Alt. ' + U.pad2(x)).join(', ') || '—'}</td><td class="t-num">${U.fmtNum(tot)}</td></tr>`;
    }).join('');
    const legend = `<div class="hm-legend small muted" aria-hidden="true"><span>Menos</span><span class="hm-ramp"></span><span>Mais da sequência</span><span class="hm-off-key"></span><span>Fora da altura permitida</span></div>`;
    return `<div class="hm-wrap"><table class="heatmap" aria-label="Registros com saldo por sequência e altura">${`<thead>${head}</thead><tbody>${body}</tbody>`}</table></div>${legend}`;
  }

  RF.router.register('dashboard', {
    title: 'Dashboard',
    render(el) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const li = st.lastImport;
      const h = an.hasImport;
      const v = (n) => (h ? U.fmtNum(n) : '—');
      const venc = an.validity.filter((x) => x.situacao === 'Vencido').length;
      el.innerHTML = `
        ${RF.layout.heading('Dashboard', 'Visão geral do pulmão calculada sobre o último relatório aplicado e o mapa do pulmão (Rua 07 não participa).')}
        ${RF.layout.noImportNotice()}
        <section class="kpis" aria-label="Indicadores">
          ${card('Unidades no pulmão', v(an.units), 'produtos', null, 'blue', '📦')}
          ${card('Endereços ocupados', v(an.occupied), 'mapa', { filtro: 'ocupados' }, 'blue', '■', h ? `de ${U.fmtNum(an.addresses.length)} endereços físicos` : '')}
          ${card('Total de vazios', v(an.emptyCounts.total), 'vazios', null, 'green', '⬜')}
          ${card('Vazios de controlados', v(an.emptyCounts.controlados), 'vazios', { cat: 'controlados' }, 'purple', '🔒')}
          ${card('Endereços vazios (demais)', v(an.emptyCounts.outros), 'vazios', { cat: 'outros' }, 'green', '□')}
          ${card('Endereços fixos vazios', v(an.emptyCounts.fixos), 'vazios', { cat: 'fixos' }, 'orange', '★')}
          ${card('Produtos fora do endereço correto', v(an.outOfPlace.length), 'fora', null, an.outOfPlace.length ? 'red' : '', '↪', 'registros')}
          ${card('Sequência 5+ em altura irregular', v(an.seqIrregular.length), 'sequencia', null, an.seqIrregular.length ? 'red' : '', '⚠', 'altura 04 ou abaixo')}
          ${card('Fixos sem produto correto', v(an.fixedWithoutCorrect.length), 'fixos', null, an.fixedWithoutCorrect.length ? 'orange' : '', '★', h ? `${an.fixedEmpty.length} vazio(s) · ${an.fixedWrong.length} com produto incorreto` : '')}
          ${card('Fixos abastecidos com produto incorreto', v(an.fixedWrong.length), 'fixos', null, an.fixedWrong.length ? 'red' : '', '⚠', 'outro produto no endereço fixo')}
          ${card('Sequência 1 em altura irregular', v(an.seq1High.length), 'sequencia', null, an.seq1High.length ? 'red' : '', '⬇', 'alturas 05 e 06 · registros')}
          ${card('Controlados irregulares', v(an.controlledOutside.length), 'controlados', { ver: 'fora' }, an.controlledOutside.length ? 'red' : '', '🔒', 'fora da área permitida')}
          ${card('Alertas de validade', v(an.validity.length), 'validades', null, an.validity.length ? 'orange' : '', '⏳', h ? `${U.fmtNum(venc)} vencido(s) · até 14 meses` : '')}
          ${card('Lotes em vários endereços', v(an.multiLots.length), 'lotes', null, '', '🧩', 'mesmo lote, validade e sequência')}
        </section>
        <section class="panel">
          <h2>Em qual altura está cada sequência</h2>
          <p class="small muted">Registros com saldo por sequência e altura. A cor mostra a parte de cada sequência em cada altura (quanto mais escuro, mais registros daquela sequência estão ali). A altura com mais registros da sequência está em destaque (●). Borda tracejada: altura fora da permitida pela regra geral.</p>
          ${h ? seqHeightChart(an) : '<p class="muted">Disponível após a primeira importação.</p>'}
        </section>
        <section class="panel-grid">
          <div class="panel">
            <h2>Última importação</h2>
            ${li ? `<dl class="facts">
              <dt>Data</dt><dd>${esc(U.fmtDateTime(li.data))}</dd>
              <dt>Arquivo</dt><dd>${esc(li.arquivo || '—')}</dd>
              <dt>Usuário</dt><dd>${esc(li.usuario || '—')}</dd>
              <dt>Registros aplicados</dt><dd>${U.fmtNum(li.quantidade)}</dd>
              <dt>Linhas com erro desconsideradas</dt><dd>${U.fmtNum(li.errosDesconsiderados || 0)}${li.errosDesconsiderados ? ' <span class="pill warn">⚠ podem afetar a identificação de vazios</span>' : ''}</dd>
            </dl>` : '<p class="muted">Nenhum relatório aplicado.</p>'}
            <p class="small muted">Registros da Rua 07 mantidos fora das consultas: ${U.fmtNum(an.rua07.length)}.</p>
          </div>
          <div class="panel">
            <h2>Ocupação por rua</h2>
            ${h ? `<div class="bars">${an.byStreet.map((s) => {
              const pct = s.total ? Math.round((s.ocupados / s.total) * 100) : 0;
              return `<a class="bar-row" href="#/mapa?rua=${s.rua}"><span class="bar-label">Rua ${s.rua}</span><span class="bar-track" role="img" aria-label="Rua ${s.rua}: ${pct}% ocupada"><span class="bar-fill" style="width:${pct}%"></span></span><span class="bar-val">${pct}% · ${U.fmtNum(s.vazios)} vazio(s)</span></a>`;
            }).join('')}</div>` : '<p class="muted">Disponível após a primeira importação.</p>'}
          </div>
        </section>`;
    },
  });
})(window);
