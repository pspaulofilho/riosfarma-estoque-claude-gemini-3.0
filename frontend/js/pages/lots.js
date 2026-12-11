/* RIOSFARMA — Mesmo lote em vários endereços: mesmo código, lote, validade e sequência com saldo em mais de um
 * endereço distinto (são os mesmos produtos). Avisa quando o produto tem endereço fixo. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { C, bindAddrLinks, locList, addrLink } = RF.pagesCommon;

  RF.router.register('lotes', {
    title: 'Lotes em vários endereços',
    render(el) {
      const an = RF.store.analysis();
      const comFixo = an.multiLots.filter((x) => x.temFixo).length;
      let soFixo = false;
      el.innerHTML = `
        ${RF.layout.heading('Lotes em vários endereços', 'Somente o mesmo produto com o mesmo lote, a mesma validade e a mesma sequência, com saldo em mais de um endereço distinto. Várias linhas no mesmo endereço contam como um único endereço.')}
        ${RF.layout.noImportNotice()}
        ${comFixo ? `<div class="alert warn">★ ${U.fmtNum(comFixo)} destes produtos têm endereço fixo cadastrado: veja a coluna “Endereço fixo”.</div>` : ''}
        <div id="t"></div>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'lotes', title: 'Mesmo lote em vários endereços', rows: an.multiLots, sort: 'qtdEnderecos', dir: 'desc', ruaKey: null,
        searchKeys: ['codigo', 'descricao', 'lote', 'enderecosTxt'],
        emptyText: an.hasImport ? 'Nenhum lote distribuído em vários endereços.' : 'Disponível após a primeira importação.',
        extraFilters: (box, apply) => {
          box.innerHTML = '<label class="check"><input type="checkbox"> Somente produtos com endereço fixo</label>';
          box.querySelector('input').onchange = (e) => { soFixo = e.target.checked; apply(); };
        },
        extraFilter: (r) => !soFixo || r.temFixo,
        extraDescribe: () => (soFixo ? 'somente produtos com endereço fixo' : ''),
        columns: [
          C.codigo, C.descricao, C.lote, C.validade, C.sequencia,
          { key: 'fixo', label: 'Endereço fixo', width: '9rem', get: (r) => (r.temFixo ? r.enderecosFixos.join(' | ') : ''), render: (r) => (r.temFixo ? `<span class="pill orange">★ Tem fixo</span> ${r.enderecosFixos.map(addrLink).join(' ')}` : '<span class="muted">—</span>') },
          { key: 'enderecos', label: 'Endereços e quantidades', width: '28%', get: (r) => r.enderecos.map((x) => `${x.endereco}: ${x.quantidade}`).join(' | '), render: (r) => locList(r.enderecos) },
          { key: 'qtdEnderecos', label: 'Nº end.', type: 'num', width: '5rem' },
          { key: 'total', label: 'Total', type: 'num', width: '6rem' },
        ],
      });
    },
  });
})(window);
