/* RIOSFARMA — Regras físicas do pulmão (fonte única).
 * Endereço: RR.PP.AA (rua, posição, altura). Alturas até 06.
 * Mapa definido pelo início e fim de cada rua (lado ímpar e lado par) e pela altura inicial:
 *   Rua 01: 01.01.01 a 01.51.01 (ímpar) · 01.02.01 a 01.52.04 (par) — começa na altura 01
 *   Rua 02: 02.01.00 a 02.51.04 · 02.02.00 a 02.52.04
 *   Rua 03: 03.01.00 a 03.51.04 · 03.02.00 a 03.38.00
 *   Rua 04: 04.01.00 a 04.37.00 · 04.02.00 a 04.40.00
 *   Rua 05: 05.01.01 a 05.39.01 · 05.02.01 a 05.40.01 — começa na altura 01
 *   Rua 06: 06.01.01 a 06.39.01 · 06.02.01 a 06.40.01 — começa na altura 01
 * Rua 07: fora das consultas operacionais.
 * Posições que começam na altura 04 (somente 04, 05 e 06 existem).
 * Área de controlados: Rua 03, lados ímpar e par, alturas 02–06 (respeitando as exceções físicas). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const { pad2 } = RF.util;

  const EXCLUDED_STREETS = [7];
  const MAX_HEIGHT = 6;

  /** Última posição de cada lado e altura inicial de cada rua. */
  const STREETS = {
    1: { impar: 51, par: 52, min: 1 },
    2: { impar: 51, par: 52, min: 0 },
    3: { impar: 51, par: 38, min: 0 },
    4: { impar: 37, par: 40, min: 0 },
    5: { impar: 39, par: 40, min: 1 },
    6: { impar: 39, par: 40, min: 1 },
  };

  /** Posições cuja primeira altura existente é 04. */
  const UPPER_ONLY = {
    1: [50, 52],
    2: [49, 50, 51, 52],
    3: [49, 51, 22, 24], // ímpar: 49 e 51 · par: 22 e 24
    4: [21, 22, 23, 24],
    5: [21, 22, 23, 24],
    6: [21, 23],
  };

  const CONTROLLED_STREET = 3;
  const CONTROLLED_MIN_HEIGHT = 2;

  const ADDR_RE = /^(\d{2})\.(\d{2})\.(\d{2})$/;

  /** Normaliza entrada (ex.: "3.21.5", "03-21-05", "032105") para "03.21.05". Retorna null se não reconhecer. */
  function normalizeAddr(input) {
    if (input == null) return null;
    let s = String(input).trim();
    if (!s) return null;
    let m = s.match(/^(\d{1,2})\s*[.\-\/ ]\s*(\d{1,2})\s*[.\-\/ ]\s*(\d{1,2})$/);
    if (!m) m = s.match(/^(\d{2})(\d{2})(\d{2})$/);
    if (!m) return null;
    return `${pad2(+m[1])}.${pad2(+m[2])}.${pad2(+m[3])}`;
  }

  function parse(addr) {
    const m = ADDR_RE.exec(String(addr || ''));
    if (!m) return null;
    return { rua: +m[1], pos: +m[2], alt: +m[3], ruaS: m[1], posS: m[2], altS: m[3], position: `${m[1]}.${m[2]}` };
  }

  const isWellFormed = (addr) => {
    const p = parse(addr);
    return !!p && p.alt <= MAX_HEIGHT && p.rua >= 1 && p.pos >= 1;
  };

  /** A posição RR.PP existe no mapa do pulmão? */
  function positionExists(rua, pos) {
    const st = STREETS[rua];
    if (!st || pos < 1) return false;
    return pos <= (pos % 2 === 1 ? st.impar : st.par);
  }

  const minHeight = (rua, pos) => ((UPPER_ONLY[rua] || []).includes(pos) ? 4 : STREETS[rua] ? STREETS[rua].min : 0);

  const isExcludedStreet = (addr) => {
    const p = parse(addr);
    return !!p && EXCLUDED_STREETS.includes(p.rua);
  };

  /** A altura existe fisicamente nesta posição? */
  function heightExists(addr) {
    const p = parse(addr);
    if (!p || p.alt > MAX_HEIGHT) return false;
    if (!positionExists(p.rua, p.pos)) return false;
    return p.alt >= minHeight(p.rua, p.pos);
  }

  /** Endereço válido para consultas, mapas, ocupação e vazios. */
  function isOperational(addr) {
    const p = parse(addr);
    if (!p || p.rua < 1 || p.pos < 1) return false;
    if (EXCLUDED_STREETS.includes(p.rua)) return false;
    return heightExists(addr);
  }

  function isControlledArea(addr) {
    const p = parse(addr);
    if (!p) return false;
    return p.rua === CONTROLLED_STREET && p.alt >= CONTROLLED_MIN_HEIGHT && isOperational(addr);
  }

  /** Alturas existentes para uma posição. */
  function heightsFor(rua, pos) {
    const out = [];
    for (let h = minHeight(rua, pos); h <= MAX_HEIGHT; h++) out.push(h);
    return out;
  }

  /** Classifica um endereço com formato reconhecido. */
  function classify(addr) {
    const p = parse(addr);
    if (!p || p.alt > MAX_HEIGHT || p.rua < 1 || p.pos < 1) return 'invalido';
    if (EXCLUDED_STREETS.includes(p.rua)) return 'rua07';
    if (!heightExists(addr)) return 'fora-do-mapa';
    return 'operacional';
  }

  /** Todas as posições do mapa ("RR.PP"). */
  function allPositions() {
    const out = [];
    for (const [r, st] of Object.entries(STREETS)) {
      const last = Math.max(st.impar, st.par);
      for (let p = 1; p <= last; p++) if (positionExists(+r, p)) out.push(`${pad2(+r)}.${pad2(p)}`);
    }
    return out;
  }

  /** Todos os endereços físicos do pulmão. */
  const allAddresses = () => expandPositions(allPositions());

  /** Posições definidas pela regra física (sempre conhecidas). */
  function specialPositions() {
    const out = [];
    for (const [r, ps] of Object.entries(UPPER_ONLY)) for (const p of ps) out.push(`${pad2(+r)}.${pad2(p)}`);
    return out;
  }

  /** Lista todos os endereços operacionais a partir das posições conhecidas ("RR.PP"). */
  function expandPositions(positions) {
    const out = [];
    for (const pos of positions) {
      const m = /^(\d{2})\.(\d{2})$/.exec(pos);
      if (!m) continue;
      const r = +m[1], p = +m[2];
      if (EXCLUDED_STREETS.includes(r) || !positionExists(r, p)) continue;
      for (const h of heightsFor(r, p)) out.push(`${m[1]}.${m[2]}.${pad2(h)}`);
    }
    return out.sort();
  }

  const ruaOf = (addr) => String(addr || '').slice(0, 2);
  const isOdd = (addr) => {
    const p = parse(addr);
    return !!p && p.pos % 2 === 1;
  };

  RF.physical = {
    UPPER_ONLY, STREETS, EXCLUDED_STREETS, CONTROLLED_STREET, CONTROLLED_MIN_HEIGHT, MAX_HEIGHT,
    normalizeAddr, parse, isWellFormed, minHeight, heightExists, isOperational, isControlledArea,
    isExcludedStreet, heightsFor, classify, specialPositions, expandPositions, ruaOf, isOdd,
    positionExists, allPositions, allAddresses,
  };
})(typeof window !== 'undefined' ? window : globalThis);
