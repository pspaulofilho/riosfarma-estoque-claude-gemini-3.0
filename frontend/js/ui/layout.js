/* RIOSFARMA — Tela de login, estrutura (cabeçalho + menu lateral) e navegação.
 * O menu lateral é criado uma única vez: navegar troca apenas o conteúdo, preservando a rolagem do menu. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const { esc } = RF.util;
  const SCROLL_KEY = 'rf_menu_scroll';

  const MENU = [
    { key: 'dashboard', label: 'Dashboard', icon: '📊' },
    { key: 'alertas', label: 'Alertas e sugestões', icon: '🔔' },
    { key: 'produtos', label: 'Produtos', icon: '📦' },
    { key: 'mapa', label: 'Mapa do pulmão', icon: '🗺' },
    { key: 'vazios', label: 'Endereços vazios', icon: '⬜' },
    { key: 'fora', label: 'Fora do endereço', icon: '↪' },
    { key: 'sequencia', label: 'Sequência irregular', icon: '⚠' },
    { key: 'lotes', label: 'Lotes em vários endereços', icon: '🧩' },
    { key: 'fixos', label: 'Endereços fixos', icon: '★' },
    { key: 'controlados', label: 'Controlados', icon: '🔒' },
    { key: 'validades', label: 'Validades', icon: '⏳' },
    { key: 'importar', label: 'Importar relatórios', icon: '⬆' },
    { key: 'historico', label: 'Histórico de importações', icon: '🕘' },
    { key: 'relatorios', label: 'Relatórios', icon: '🖨' },
    { key: 'configuracoes', label: 'Configurações', icon: '⚙' },
    { key: 'conta', label: 'Minha conta', icon: '👤' },
  ];

  const pages = {};
  let current = null;

  function logoSrc() {
    return RF.LOGO_DATA_URL || 'assets/images/logo.png';
  }

  /* ---------------- Login ---------------- */
  function showLogin(message) {
    document.body.className = 'is-login';
    const app = document.getElementById('app');
    app.innerHTML = `
      <main class="login">
        <section class="login-card" aria-labelledby="login-title">
          <div class="login-brand">
            <img src="${logoSrc()}" alt="Logotipo RIOSFARMA" width="96" height="96">
            <div><h1 id="login-title">RIOSFARMA</h1><p>Gestão de Estoque e Pulmão</p></div>
          </div>
          <form id="login-form" autocomplete="off" novalidate>
            <label for="lg-user">Usuário</label>
            <input id="lg-user" name="rf-user-${Date.now()}" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="" required>
            <label for="lg-pass">Senha</label>
            <div class="pass-wrap">
              <input id="lg-pass" name="rf-pass-${Date.now()}" type="password" autocomplete="new-password" value="" required>
              <button type="button" class="btn secondary sm" id="lg-toggle" aria-pressed="false" aria-controls="lg-pass">👁 Mostrar</button>
            </div>
            <div class="login-msg" role="alert">${message ? esc(message) : ''}</div>
            <button type="submit" class="btn primary block">Entrar</button>
          </form>
          <p class="login-note">Acesso local deste navegador. Os dados ficam armazenados somente neste computador e navegador.</p>
        </section>
      </main>`;
    const u = document.getElementById('lg-user');
    const p = document.getElementById('lg-pass');
    // garante campos vazios mesmo se o navegador tentar preencher automaticamente
    u.value = ''; p.value = '';
    u.focus();
    setTimeout(() => { if (document.activeElement !== p) u.focus(); }, 0);
    document.getElementById('lg-toggle').onclick = (e) => {
      const show = p.type === 'password';
      p.type = show ? 'text' : 'password';
      e.currentTarget.textContent = show ? '🙈 Ocultar' : '👁 Mostrar';
      e.currentTarget.setAttribute('aria-pressed', String(show));
      p.focus();
    };
    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Verificando…';
      try {
        await RF.auth.login(u.value, p.value);
        startShell();
      } catch (err) {
        document.querySelector('.login-msg').textContent = err.message;
        p.value = '';
        btn.disabled = false;
        btn.textContent = 'Entrar';
        u.focus();
      }
    };
  }

  /* ---------------- Estrutura ---------------- */
  function startShell() {
    document.body.className = 'is-app';
    const app = document.getElementById('app');
    const user = RF.auth.current();
    app.innerHTML = `
      <a class="skip" href="#content">Pular para o conteúdo</a>
      <header class="topbar">
        <div class="brand"><img src="${logoSrc()}" alt="" width="36" height="36"><div><strong>RIOSFARMA</strong><span>Gestão de Estoque e Pulmão</span></div></div>
        <div class="top-info" id="top-info"></div>
        <div class="top-actions">
          <button class="btn ghost sm" id="btn-theme" title="Alternar tema"></button>
          <span class="user-chip" title="Usuário conectado">👤 ${esc(user)}</span>
          <button class="btn ghost sm" id="btn-logout">Sair</button>
        </div>
      </header>
      <nav class="sidebar" id="sidebar" aria-label="Menu principal">
        <ul>${MENU.map((m) => `<li><a href="#/${m.key}" data-route="${m.key}"><span class="mi" aria-hidden="true">${m.icon}</span><span>${esc(m.label)}</span><span class="badge" data-badge="${m.key}"></span></a></li>`).join('')}</ul>
      </nav>
      <main id="content" tabindex="-1"></main>`;
    const sb = document.getElementById('sidebar');
    try { sb.scrollTop = Number(sessionStorage.getItem(SCROLL_KEY)) || 0; } catch (_) {}
    sb.addEventListener('scroll', RF.util.debounce(() => { try { sessionStorage.setItem(SCROLL_KEY, String(sb.scrollTop)); } catch (_) {} }, 100));
    sb.addEventListener('mousedown', (e) => { if (e.target.closest('a')) e.preventDefault(); }); // evita foco que rola o menu
    sb.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-route]');
      if (!a) return;
      e.preventDefault();
      const top = sb.scrollTop;
      go(a.dataset.route);
      sb.scrollTop = top;
    });
    const themeBtn = document.getElementById('btn-theme');
    const paintTheme = () => {
      const t = RF.theme.get();
      themeBtn.textContent = t === 'escuro' ? '☀ Claro vivo' : '🌙 Escuro';
      themeBtn.setAttribute('aria-label', `Tema atual: ${RF.theme.THEMES[t]}. Alternar tema.`);
    };
    themeBtn.onclick = () => { RF.theme.apply(RF.theme.get() === 'escuro' ? 'vivo' : 'escuro'); paintTheme(); const s = document.getElementById('set-theme'); if (s) s.value = RF.theme.get(); };
    paintTheme();
    document.getElementById('btn-logout').onclick = () => { RF.auth.logout(); location.hash = ''; showLogin(); };
    window.onhashchange = () => renderRoute();
    paintTopInfo();
    renderRoute();
  }

  function paintTopInfo() {
    const el = document.getElementById('top-info');
    if (!el) return;
    const li = RF.store.state.lastImport;
    el.innerHTML = li
      ? `<span title="Último relatório aplicado">📄 Último relatório: <strong>${esc(RF.util.fmtDateTime(li.data))}</strong> · ${esc(li.arquivo || '')}</span>`
      : '<span class="warn-text">⚠ Nenhum relatório de estoque aplicado</span>';
    const an = RF.store.analysis();
    const badges = {
      alertas: an.hasImport ? an.suggestions.length : 0, fora: an.outOfPlace.length, sequencia: an.seqIrregular.length,
      lotes: an.multiLots.length, validades: an.validity.length, controlados: an.controlledOutside.length,
      fixos: an.fixedWrong.length + an.fixedEmpty.length,
    };
    for (const b of document.querySelectorAll('[data-badge]')) {
      const n = badges[b.dataset.badge];
      b.textContent = n ? (n > 999 ? '999+' : String(n)) : '';
      b.hidden = !n;
    }
  }

  /* ---------------- Rotas ---------------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const params = {};
    if (qs) for (const part of qs.split('&')) { const [k, v] = part.split('='); if (k) params[decodeURIComponent(k)] = decodeURIComponent(v || ''); }
    return { key: pages[path] ? path : 'dashboard', params };
  }

  function go(key, params) {
    const qs = params ? Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : '';
    const target = `#/${key}${qs ? '?' + qs : ''}`;
    // fecha janelas abertas antes de navegar
    document.querySelectorAll('.modal-back').forEach((m) => m.remove());
    if (location.hash === target) renderRoute();
    else location.hash = target;
  }

  function renderRoute() {
    if (!RF.auth.current()) return showLogin();
    const { key, params } = parseHash();
    current = { key, params };
    const sb = document.getElementById('sidebar');
    const top = sb ? sb.scrollTop : 0;
    for (const a of document.querySelectorAll('#sidebar a')) {
      const on = a.dataset.route === key;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    if (sb) sb.scrollTop = top;
    const content = document.getElementById('content');
    const page = pages[key];
    document.title = `${page.title} — RIOSFARMA`;
    content.innerHTML = '';
    if (!content.__printBound) {
      content.__printBound = true;
      content.addEventListener('click', (e) => {
        if (e.target.closest('[data-print-page]')) {
          const h = content.querySelector('.page-head h1');
          RF.ui.printPage(content, h ? h.textContent : document.title);
        }
      });
    }
    try {
      page.render(content, params);
    } catch (e) {
      console.error(e);
      content.innerHTML = `<div class="alert error">Erro ao abrir a página: ${esc(e.message)}</div>`;
    }
    paintTopInfo();
    window.scrollTo(0, 0);
    content.scrollTop = 0;
  }

  function register(key, def) { pages[key] = def; }

  /** Cabeçalho padrão de página. */
  function heading(title, desc, actionsHtml) {
    const printBtn = `<button class="btn secondary sm" data-print-page title="Imprimir ou salvar em PDF os dados desta página">🖨 Imprimir página</button>`;
    return `<div class="page-head"><div><h1>${esc(title)}</h1>${desc ? `<p class="lead">${desc}</p>` : ''}</div><div class="page-actions">${actionsHtml || ''}${printBtn}</div></div>`;
  }

  function noImportNotice() {
    return RF.store.state.lastImport ? '' : `<div class="alert info">ℹ Nenhum relatório de estoque foi aplicado ainda. As ocupações e os vazios só são conhecidos depois da primeira importação. <a href="#/importar">Importar relatório</a></div>`;
  }

  RF.router = { register, go, refresh: renderRoute, get current() { return current; }, MENU };
  RF.layout = { showLogin, startShell, heading, paintTopInfo, noImportNotice, logoSrc };
})(window);
