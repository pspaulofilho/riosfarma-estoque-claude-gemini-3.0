#!/usr/bin/env node
/* Servidor estático local apenas para desenvolvimento/testes (http://localhost:PORT).
 * Uso: node scripts/serve.js [porta]  — serve a raiz do projeto: /frontend/ (modular) e /dist/ (independente). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const FRONT = path.join(ROOT, 'frontend');
const port = Number(process.argv[2] || process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.xlsx': 'application/octet-stream', '.pdf': 'application/pdf', '.csv': 'text/csv' };
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  let base = FRONT;
  if (p === '/' || p === '') p = '/index.html';
  // Arquivos de teste locais (relatórios reais NÃO ficam no projeto): RF_FIXTURES=pasta node scripts/serve.js
  else if (p.startsWith('/__fixtures/') && process.env.RF_FIXTURES) { base = path.resolve(process.env.RF_FIXTURES); p = p.slice('/__fixtures'.length); }
  else if (p === '/frontend' || p.startsWith('/frontend/') || p === '/dist' || p.startsWith('/dist/')) { base = ROOT; }
  const rel = p.replace(/^\/+/, '');
  const file = path.resolve(base, rel);
  if ((file !== base && !file.startsWith(base + path.sep)) || /node_modules/.test(file)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    const f = st.isDirectory() ? path.join(file, 'index.html') : file;
    fs.stat(f, (err2, st2) => {
      if (err2 || !st2.isFile()) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    });
  });
}).listen(port, '0.0.0.0', () => console.log(`RIOSFARMA dev: http://0.0.0.0:${port}/  ·  http://0.0.0.0:${port}/dist/RIOSFARMA_Estoque_Pulmao.html`));
