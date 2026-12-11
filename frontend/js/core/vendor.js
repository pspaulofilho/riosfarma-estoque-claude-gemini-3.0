/* RIOSFARMA — Carregamento sob demanda das bibliotecas pesadas (SheetJS e PDF.js).
 * No HTML independente, o código das bibliotecas fica embutido em <script type="text/plain" id="vendor-NOME">
 * e só é executado quando necessário. No projeto modular, é carregado de assets/vendor/. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const FILES = { xlsx: ['xlsx.full.min.js'], pdf: ['pdf.min.js', 'pdf.worker.min.js'] };
  const loaded = {};

  function runScript(name, file) {
    return new Promise((res, rej) => {
      const doc = g.document;
      const embedded = doc.getElementById(`vendor-${file.replace(/\W/g, '-')}`);
      const s = doc.createElement('script');
      if (embedded) {
        s.textContent = embedded.textContent;
        doc.head.appendChild(s);
        embedded.remove();
        res();
      } else {
        s.src = `assets/vendor/${file}`;
        s.onload = () => res();
        s.onerror = () => rej(new Error(`Não foi possível carregar a biblioteca ${file}.`));
        doc.head.appendChild(s);
      }
    });
  }

  function load(name) {
    if (name === 'xlsx' && g.XLSX) return Promise.resolve(g.XLSX);
    if (!loaded[name]) {
      loaded[name] = (async () => {
        for (const f of FILES[name]) await runScript(name, f);
        if (name === 'pdf') {
          const lib = g.pdfjsLib || g['pdfjs-dist/build/pdf'];
          if (!lib) throw new Error('PDF.js indisponível.');
          return lib; // o worker é executado na própria página (globalThis.pdfjsWorker), funciona offline
        }
        return g.XLSX;
      })();
      loaded[name].catch(() => delete loaded[name]);
    }
    return loaded[name];
  }

  RF.vendor = { load };
})(typeof window !== 'undefined' ? window : globalThis);
