/* RIOSFARMA — Inicialização: tema → banco/migração → carregamento → login ou sistema. */
(function (g) {
  'use strict';
  const RF = g.RF;
  RF.VERSION = '8.2.0';

  async function boot() {
    RF.theme.init();
    const app = document.getElementById('app');
    try {
      await RF.migrate.ensure();
      await RF.store.load();
      RF.store.onChange(() => RF.layout.paintTopInfo());
      if (RF.auth.current()) RF.layout.startShell();
      else RF.layout.showLogin();
    } catch (e) {
      console.error(e);
      app.innerHTML = `<div class="boot-error"><h1>RIOSFARMA</h1><p>Não foi possível abrir o banco de dados local.</p><p><code>${RF.util.esc(e.message)}</code></p><p>Use Chrome ou Edge atualizados e verifique se o navegador não está em modo que bloqueia armazenamento.</p></div>`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
