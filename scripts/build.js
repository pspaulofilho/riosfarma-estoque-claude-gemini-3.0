#!/usr/bin/env node
/* RIOSFARMA — Gera, a partir da MESMA fonte (frontend/):
 *   dist/RIOSFARMA_Estoque_Pulmao.html  → HTML independente (CSS, JS, logo e bibliotecas embutidos; funciona offline)
 *   dist/RIOSFARMA_Estoque_Pulmao_projeto.zip → projeto organizado (sem node_modules, sem relatórios reais, sem backups)
 * Uso: node scripts/build.js */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const FRONT = path.join(ROOT, 'frontend');
const DIST = path.join(ROOT, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8').replace(/^﻿/, ''));

function read(p) { return fs.readFileSync(path.join(FRONT, p), 'utf8'); }

function buildStandalone() {
  let html = read('index.html');
  const css = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => `/* ${m[1]} */\n` + read(m[1])).join('\n');
  const js = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => `/* ${m[1]} */\n` + read(m[1]).replace(/<\/script/gi, '<\\/script')).join('\n');
  const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(FRONT, 'assets/images/logo.png')).toString('base64');
  const vendor = ['xlsx.full.min.js', 'pdf.min.js', 'pdf.worker.min.js']
    .map((f) => `<script type="text/plain" id="vendor-${f.replace(/\W/g, '-')}">${fs.readFileSync(path.join(FRONT, 'assets/vendor', f), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`)
    .join('\n');
  html = html
    .replace(/<!-- build:css -->[\s\S]*?<!-- endbuild -->/, () => `<style>\n${css}\n</style>`)
    .replace(/<!-- build:js -->[\s\S]*?<!-- endbuild -->/, () => `${vendor}\n<script>window.RF=window.RF||{};RF.LOGO_DATA_URL=${JSON.stringify(logo)};RF.BUILD=${JSON.stringify({ versao: pkg.version, gerado: new Date().toISOString(), tipo: 'html-independente' })};</script>\n<script>\n${js}\n</script>`)
    .replace(/<link rel="icon"[^>]*>/, () => `<link rel="icon" type="image/png" href="${logo}">`)
    .replace('<html lang="pt-BR"', `<!-- RIOSFARMA ${pkg.version} — gerado por scripts/build.js a partir de frontend/. Não edite este arquivo: edite frontend/ e gere novamente. -->\n<html lang="pt-BR"`);
  fs.mkdirSync(DIST, { recursive: true });
  const out = path.join(DIST, 'RIOSFARMA_Estoque_Pulmao.html');
  fs.writeFileSync(out, html);
  return out;
}

/* ---------- ZIP (deflate) sem dependências ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = f.data;
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += lh.length + name.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

const EXCLUDE = [/^node_modules\//, /^dist\/.*\.zip$/, /^\.git\//, /^tests\/output\//, /\.xlsx?$/i, /backup.*\.json$/i, /^\.claude\//];

function collect(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    const rel = path.relative(base, abs).split(path.sep).join('/');
    if (EXCLUDE.some((r) => r.test(rel + (e.isDirectory() ? '/' : '')))) continue;
    if (e.isDirectory()) collect(abs, base, out);
    else out.push({ name: 'RIOSFARMA-ESTOQUE/' + rel, data: fs.readFileSync(abs) });
  }
  return out;
}

const html = buildStandalone();
console.log('HTML independente:', path.relative(ROOT, html), (fs.statSync(html).size / 1024 / 1024).toFixed(2) + ' MB');
const files = collect(ROOT, ROOT, []);
const zipPath = path.join(DIST, 'RIOSFARMA_Estoque_Pulmao_projeto.zip');
fs.writeFileSync(zipPath, zip(files));
console.log('ZIP do projeto:', path.relative(ROOT, zipPath), files.length + ' arquivos', (fs.statSync(zipPath).size / 1024 / 1024).toFixed(2) + ' MB');
