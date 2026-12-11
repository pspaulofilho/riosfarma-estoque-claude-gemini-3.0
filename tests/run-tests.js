#!/usr/bin/env node
/* RIOSFARMA — Testes automatizados (Node, banco IndexedDB simulado e isolado).
 * Uso: node tests/run-tests.js
 * Opcional (relatórios reais, NÃO distribuídos com o projeto):
 *   RF_REAL_REPORT="caminho/Avaliador.xlsx" RF_REAL_FIXED="caminho/endereco fixo.xlsx" node tests/run-tests.js */
'use strict';
const fs = require('fs');
const path = require('path');
const H = require('./harness');

const results = [];
let current = '';
async function test(name, fn) {
  current = name;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log('  ✔', name);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    console.log('  ✖', name, '\n     →', e.message);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'falhou'); }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'diferente'}: esperado ${JSON.stringify(b)}, obtido ${JSON.stringify(a)}`); }

const rec = (endereco, codigo, estoque, sequencia, extra) => ({ endereco, codigo: String(codigo), descricao: 'P' + codigo, fornecedor: '', lote: 'L1', validade: '2030-01-01', sequencia, estoque, classificacao: 'PULMAO', grupo: '', ...(extra || {}) });

function sheetFrom(rows) { return { name: 'Teste', raw: rows, text: rows.map((r) => r.map((c) => (c == null ? '' : String(c)))) }; }

(async () => {
  console.log('\nRIOSFARMA — testes automatizados\n');
  const ctx = H.createContext();
  const RF = ctx.RF;
  const P = RF.physical;
  const A = RF.analysis;
  const baseState = (stock, extra) => ({ stock, fixed: {}, positions: [], blocked: {}, controlledCodes: {}, lastImport: { data: 'x' }, ...(extra || {}) });

  console.log('Regras físicas');
  await test('05. Rua 07 fora de consultas, mapas, ocupação e vazios (registro preservado)', () => {
    const an = A.analyze(baseState([rec('07.02.03', 1, 10, 1), rec('01.01.01', 2, 5, 1)], { positions: ['07.02'] }));
    assert(!an.addresses.some((a) => a.rua === '07'), 'rua 07 apareceu nos endereços');
    assert(!an.records.some((r) => r.endereco.startsWith('07.')), 'rua 07 nas consultas');
    eq(an.rua07.length, 1, 'registro rua 07 preservado');
    assert(!an.empties.some((a) => a.rua === '07'), 'rua 07 nos vazios');
    eq(an.units, 5, 'unidades sem rua 07');
  });
  await test('06. Todas as posições especiais têm somente alturas 04–06', () => {
    const table = { 1: [50, 52], 2: [49, 50, 51, 52], 3: [49, 51, 22, 24], 4: [21, 22, 23, 24], 5: [21, 22, 23, 24], 6: [21, 23] };
    for (const [r, ps] of Object.entries(table)) for (const p of ps) {
      for (let h = 0; h <= 6; h++) {
        const a = `${String(r).padStart(2, '0')}.${String(p).padStart(2, '0')}.0${h}`;
        eq(P.heightExists(a), h >= 4, `altura ${a}`);
      }
    }
    const an = A.analyze(baseState([], { lastImport: { data: 'x' } }));
    for (const a of an.addresses) {
      const p = P.parse(a.endereco);
      if ((table[p.rua] || []).includes(p.pos)) assert(p.alt >= 4, `${a.endereco} inexistente apareceu como endereço`);
    }
    assert(!an.empties.some((a) => a.endereco === '01.50.00'), '01.50.00 apareceu como vaga');
    assert(an.empties.some((a) => a.endereco === '01.50.04'), '01.50.04 deveria ser vaga');
  });
  await test('06b. Saldo fora do mapa do pulmão é guardado, mas não conta como ocupação', () => {
    const an = A.analyze(baseState([rec('01.50.02', 9, 30, 1), rec('01.03.00', 8, 5, 1), rec('03.40.01', 7, 5, 1)]));
    eq(an.outsideMap.length, 3, 'guardados fora do mapa');
    assert(!an.addrIndex.has('01.50.02') && !an.addrIndex.has('01.03.00') && !an.addrIndex.has('03.40.01'), 'não viram endereços');
    eq(an.units, 0, 'não conta unidades');
  });
  await test('06c. Mapa do pulmão pelo início e fim de cada rua', () => {
    const ex = (a) => P.isOperational(a);
    // Rua 01: 01.01.01 … 01.51.01 e 01.02.01 … 01.52.04 (sem altura 00)
    assert(ex('01.01.01') && ex('01.02.01') && ex('01.51.01') && ex('01.52.04') && !ex('01.01.00') && !ex('01.53.01') && !ex('01.54.04'), 'rua 01');
    // Rua 02: 02.01.00 … 02.51.04 e 02.02.00 … 02.52.04
    assert(ex('02.01.00') && ex('02.02.00') && ex('02.48.00') && ex('02.51.04') && ex('02.52.04') && !ex('02.51.03') && !ex('02.53.04'), 'rua 02');
    // Rua 03: ímpar até 51, par até 38
    assert(ex('03.01.00') && ex('03.02.00') && ex('03.51.04') && ex('03.38.00') && !ex('03.40.00') && !ex('03.53.04'), 'rua 03');
    // Rua 04: ímpar até 37, par até 40
    assert(ex('04.01.00') && ex('04.37.00') && ex('04.40.00') && !ex('04.39.00') && !ex('04.42.00'), 'rua 04');
    // Ruas 05 e 06: começam na altura 01; ímpar até 39, par até 40
    for (const r of ['05', '06']) assert(ex(`${r}.01.01`) && ex(`${r}.39.01`) && ex(`${r}.40.01`) && !ex(`${r}.01.00`) && !ex(`${r}.41.01`) && !ex(`${r}.42.01`), 'rua ' + r);
    // Posições que começam em 04 continuam valendo
    assert(!ex('05.21.03') && ex('05.21.04') && !ex('06.23.01') && ex('06.22.01'), 'exceções 04–06');
    const all = P.allAddresses();
    eq(new Set(all).size, all.length, 'sem repetição');
    assert(!all.some((a) => a.startsWith('07.')), 'sem rua 07');
    const an = A.analyze(baseState([rec('02.01.00', 1, 5, 1)]));
    eq(an.addresses.length, all.length, 'todos os endereços do mapa participam');
    eq(an.emptyCounts.total, all.length - 1, 'vazios = mapa − ocupados');
  });
  await test('07. Área de controlados: Rua 03, ímpar e par, alturas 02–06, exceções 04–06', () => {
    assert(P.isControlledArea('03.01.02') && P.isControlledArea('03.01.03') && P.isControlledArea('03.02.06') && P.isControlledArea('03.10.02'), 'ímpar/par 02–06');
    assert(!P.isControlledArea('03.01.01') && !P.isControlledArea('03.02.00'), 'alturas 00–01 fora');
    assert(!P.isControlledArea('03.49.03') && P.isControlledArea('03.49.04') && !P.isControlledArea('03.51.03'), 'exceção 49/51');
    assert(!P.isControlledArea('03.22.03') && P.isControlledArea('03.24.05'), 'exceção 22/24');
    assert(!P.isControlledArea('02.01.05') && !P.isControlledArea('04.01.05'), 'outras ruas fora');
  });
  await test('07b. Classificação de controlado não é deduzida da localização', () => {
    const r = rec('03.01.05', 5, 10, 1);
    const an = A.analyze(baseState([r]));
    assert(!an.isControlledProduct(r), 'classificado pela localização');
    const an2 = A.analyze(baseState([rec('02.01.05', 5, 10, 1)], { controlledCodes: { 5: {} } }));
    eq(an2.controlledOutside.length, 1, 'controlado fora da área');
  });

  console.log('Vazios e ocupação');
  await test('08. Endereço com saldo positivo nunca é vazio (mesmo com linha de saldo zero)', () => {
    const an = A.analyze(baseState([rec('01.01.01', 1, 0, 1), rec('01.01.01', 2, 7, 1), rec('01.01.02', 3, 0, 1)]));
    eq(an.addrIndex.get('01.01.01').status, 'ocupado');
    eq(an.addrIndex.get('01.01.02').status, 'vazio');
  });
  await test('09. Soma dos vazios por categoria = total (endereços distintos)', () => {
    const an = A.analyze(baseState([rec('03.01.05', 1, 4, 1), rec('01.01.01', 2, 4, 1), rec('01.01.01', 3, 4, 1)], { fixed: { '01.02.01': { codigo: '9' }, '03.01.04': { codigo: '8' } } }));
    const c = an.emptyCounts;
    eq(c.controlados + c.fixos + c.outros, c.total, 'soma');
    eq(new Set(an.empties.map((e) => e.endereco)).size, c.total, 'distintos');
    eq(an.addrIndex.get('03.01.04').categoria, 'controlados', 'fixo na área conta como controlados');
    eq(an.addrIndex.get('01.02.01').categoria, 'fixos');
  });
  await test('09b. Antes da primeira importação não presume vazios', () => {
    const an = A.analyze(baseState([], { lastImport: null }));
    eq(an.emptyCounts.total, 0);
    assert(an.addresses.every((a) => a.status === 'sem-info'), 'status sem informação');
  });

  console.log('Sequência');
  await test('10. Sequência 3 não gera irregularidade de altura', () => {
    for (let h = 0; h <= 6; h++) assert(!A.isSeqIrregular(rec(`01.01.0${h}`, 1, 5, 3)), 'seq 3 altura ' + h);
  });
  await test('11. Alerta de sequência só para seq. 5+ na altura 04 ou abaixo, fora da altura permitida', () => {
    for (let h = 0; h <= 6; h++) assert(!A.isSeqIrregular(rec(`02.01.0${h}`, 1, 5, 4)), `seq 4 alt ${h} sem alerta`);
    for (let h = 0; h <= 3; h++) assert(A.isSeqIrregular(rec(`02.01.0${h}`, 1, 5, 5)), `seq 5 alt ${h}`);
    for (const h of [4, 5, 6]) assert(!A.isSeqIrregular(rec(`02.01.0${h}`, 1, 5, 5)), `seq 5 alt ${h} permitida`);
    for (const s of [6, 9, 24]) {
      for (let h = 0; h <= 4; h++) assert(A.isSeqIrregular(rec(`02.01.0${h}`, 1, 5, s)), `seq ${s} alt ${h}`);
      for (const h of [5, 6]) assert(!A.isSeqIrregular(rec(`02.01.0${h}`, 1, 5, s)), `seq ${s} alt ${h} regular`);
    }
    assert(!A.isSeqIrregular(rec('02.01.01', 1, 0, 6)), 'sem saldo não gera');
    assert(!A.isSeqIrregular(rec('02.01.00', 1, 5, 9), true), 'controlado não gera');
  });
  await test('11b. Alturas permitidas por sequência (geral e controlados)', () => {
    eq(A.allowedHeights(1, false), [0, 1, 2, 3, 4], 'seq 1 nunca em 05/06');
    eq(A.allowedHeights(2, false), [0, 1, 2, 3, 4, 5, 6], 'seq 2 em qualquer altura');
    eq(A.allowedHeights(3, false), [3, 4, 5, 6], 'seq 3 a partir de 03');
    eq(A.allowedHeights(4, false), [3, 4, 5, 6], 'seq 4 a partir de 03');
    eq(A.allowedHeights(5, false), [4, 5, 6], 'seq 5 a partir de 04');
    eq(A.allowedHeights(6, false), [5, 6], 'seq 6+ só 05/06');
    eq(A.allowedHeights(1, true), [0, 1, 2, 3, 4], 'controlado seq 1 nunca em 05/06');
    for (const s of [2, 3, 5, 8]) eq(A.allowedHeights(s, true), [0, 1, 2, 3, 4, 5, 6], 'controlado seq ' + s + ' em qualquer altura');
    const an = A.analyze(baseState([rec('02.01.00', 50, 5, 8), rec('02.03.00', 51, 5, 8)], { controlledCodes: { 50: {} } }));
    eq(an.seqIrregular.map((r) => r.codigo), ['51'], 'controlado fora do alerta de sequência');
  });
  await test('12. Sequência preservada conforme a planilha; ausente/inválida não vira 1', () => {
    const rows = [['CodigoProduto', 'Endereco', 'Estoque', 'Sequencia', 'Lote', 'ValidadeLote'], [10, '01.01.01', 5, 7, '001', '01/02/27'], [11, '01.01.02', 5, '', 'A', '01/02/27'], [12, '01.01.03', 5, 0, 'A', '01/02/27'], [13, '01.01.04', 5, 2.5, 'A', '01/02/27'], [14, '01.01.05', 5, 3, '007', '01/02/27']];
    const sh = sheetFrom(rows);
    const det = RF.mapping.detect([sh], RF.mapping.STOCK_FIELDS);
    const v = RF.validate.validateStock(sh, det.headerRow, det.map);
    eq(v.records.map((r) => r.sequencia), [7, 3], 'sequências válidas preservadas');
    eq(v.errors.length, 3, 'ausente, zero e fracionária são erros');
    assert(v.records.every((r) => r.sequencia !== 1), 'nenhuma virou 1');
    eq(v.records[0].lote, '001', 'zero à esquerda do lote');
    eq(v.records[0].validade, '2027-02-01', 'data dd/mm/aa');
  });

  console.log('Endereços fixos');
  await test('16. Mapeamento COD, DESCRIÇÃO, END (flowrack) e END FIXO (pulmão)', () => {
    const sh = sheetFrom([['COD', 'DESCRIÇÃO', 'END', 'END FIXO', 'Obs'], [90808, 'SORO', 10051, '01.01.01', 'x'], [1, 'A', 2, '1.2.3', '']]);
    const det = RF.mapping.detect([sh], RF.mapping.FIXED_FIELDS);
    eq(det.map, { codigo: 0, descricao: 1, flowrack: 2, endereco: 3, obs: 4 }, 'mapeamento');
    const v = RF.validate.validateFixed(sh, det.headerRow, det.map);
    eq(v.items[0], { endereco: '01.01.01', codigo: '90808', descricao: 'SORO', flowrack: '10051', obs: 'x', linha: 2, fisico: 'operacional' }, 'quatro campos preservados');
    eq(v.items[1].endereco, '01.02.03', 'normaliza zeros à esquerda');
  });
  await test('17. Produto incorreto no fixo: localizações do esperado somente em sequência 1, somadas', () => {
    const stock = [rec('01.01.01', 2, 10, 1), rec('01.01.01', 2, 5, 1), rec('02.01.01', 1, 30, 1), rec('02.01.01', 1, 20, 1, { lote: 'L2' }), rec('02.02.05', 1, 99, 2), rec('02.03.05', 1, 40, 4)];
    const an = A.analyze(baseState(stock, { fixed: { '01.01.01': { codigo: '1', descricao: 'Esperado' } } }));
    eq(an.fixedWrong.length, 1);
    const f = an.fixedWrong[0];
    eq(f.outros, [{ codigo: '2', descricao: 'P2', quantidade: 15, registros: 2 }], 'encontrado somado');
    eq(f.esperadoPresente, false);
    eq(f.localizacoesSeq1, [{ endereco: '02.01.01', quantidade: 50, lotes: ['L1', 'L2'] }], 'somente seq 1, com lotes');
    const an2 = A.analyze(baseState([rec('01.01.01', 2, 1, 1)], { fixed: { '01.01.01': { codigo: '77' } } }));
    eq(an2.fixedWrong[0].localizacoesSeq1, [], 'não inventa locais');
  });
  await test('14. Mapa de fixos contém somente fixos fisicamente válidos', () => {
    const an = A.analyze(baseState([], { fixed: { '01.01.01': { codigo: '1' }, '01.50.01': { codigo: '2' }, '07.01.01': { codigo: '3' } } }));
    eq(an.fixedStatus.map((f) => f.endereco), ['01.01.01'], 'somente válidos');
    eq(an.fixedInvalid.length, 2, 'inválidos listados à parte');
  });

  console.log('Lotes');
  await test('18. Mesmo lote em vários endereços: mesmo código, lote, validade e sequência; avisa endereço fixo', () => {
    const stock = [rec('01.01.01', 1, 10, 1), rec('01.01.01', 1, 5, 1), rec('01.02.01', 1, 7, 1), rec('01.05.01', 1, 4, 2), rec('01.03.01', 1, 3, 1, { lote: 'OUTRO' }), rec('01.04.01', 2, 3, 1), rec('01.04.01', 2, 3, 1)];
    const an = A.analyze(baseState(stock, { fixed: { '01.09.01': { codigo: '1' } } }));
    eq(an.multiLots.length, 1, 'um grupo (sequência diferente não agrupa)');
    eq(an.multiLots[0].enderecos, [{ endereco: '01.01.01', quantidade: 15 }, { endereco: '01.02.01', quantidade: 7 }]);
    eq(an.multiLots[0].total, 22);
    eq(an.multiLots[0].sequencia, 1);
    eq([an.multiLots[0].temFixo, an.multiLots[0].enderecosFixos], [true, ['01.09.01']], 'aviso de endereço fixo');
  });
  await test('18b. Fixo vazio: seq. 1, depois a menor sequência; sem o produto, outro produto em seq. 1 de 05/06 (temporário)', () => {
    const stock = [rec('02.10.00', 7, 30, 1), rec('02.20.06', 7, 12, 1, { lote: 'LX' }), rec('02.12.00', 7, 99, 2), rec('02.30.00', 8, 5, 1),
      rec('02.40.03', 11, 40, 3), rec('02.41.00', 11, 9, 2, { lote: 'L9' }), rec('02.33.05', 12, 20, 1, { lote: 'T1' })];
    const an = A.analyze(baseState(stock, { fixed: { '02.11.00': { codigo: '7' }, '02.30.00': { codigo: '8' }, '02.31.00': { codigo: '9' }, '02.48.00': { codigo: '11' } } }));
    eq(an.fixedEmpty.map((f) => f.endereco), ['02.11.00', '02.31.00', '02.48.00'], 'fixos vazios');
    const [f7, f9, f11] = an.fixedEmpty;
    eq([f7.origemSugerida.endereco, f7.origemSugerida.sequencia, f7.origemSugerida.lote, f7.origemSugerida.tipo], ['02.20.06', 1, 'LX', 'correto'], 'prefere seq. 1 em 05/06, com lote');
    eq(f7.localizacoes.map((l) => [l.endereco, l.sequencia]), [['02.10.00', 1], ['02.20.06', 1], ['02.12.00', 2]], 'todos os locais em ordem de sequência');
    eq([f11.origemSugerida.endereco, f11.origemSugerida.sequencia, f11.origemSugerida.lote], ['02.41.00', 2, 'L9'], 'sem seq. 1: menor sequência disponível');
    eq([f9.origemSugerida.codigo, f9.origemSugerida.endereco, f9.origemSugerida.tipo], ['12', '02.33.05', 'temporario'], 'sem o produto: outro em seq. 1 de 05/06');
    const sug = an.suggestions.find((x) => x.codigo === '7' && x.origem === '02.20.06');
    eq([sug.prioridade, sug.destino], [1, '02.11.00'], 'sugestão leva ao fixo vazio');
    const tmp = an.suggestions.find((x) => x.codigo === '12');
    eq([tmp.prioridade, tmp.destino, tmp.lote], [1, '02.31.00', 'T1'], 'temporário sugerido ao fixo vazio');
    eq(an.seq1High.map((r) => r.endereco), ['02.20.06', '02.33.05'], 'sequência 1 em altura irregular');
    const s1 = an.seqByHeight.find((r) => r.rotulo === '1');
    eq([s1.alturas[0].registros, s1.alturas[5].registros, s1.alturas[6].registros], [2, 1, 1], 'sequência × altura');
  });
  await test('18c. Cadastro fixo com várias abas (CODIGO, END.FLOWRACK, ENDEREÇO.FIXO) e aba CONTROLADO', () => {
    const H1 = ['     CODIGO', '   DESCRIÇAO DO PRODUTO', ' END.FLOWRACK', ' ENDEREÇO.FIXO'];
    const sh = (name, rows) => ({ ...sheetFrom(rows), name });
    const b = RF.validate.validateFixedBook([
      sh('CONTROLADO ', [H1, [95362, 'CARBA', 5185, '03.01.03'], ['', '', '', ''], ['', 'NOVOS ENDEREÇOS', '', ''], [86410, 'CLONA', 5114, '03.01.02']]),
      sh('RUA 1 ', [H1, ['198072', 'SORO', 10013, '01.01.01']]),
      sh('1,2,3', [H1, ['198072', 'SORO', 10013, '01.01.01'], [5, 'X', 1, '03.01.03']]),
      sh('Planilha1', [['Código', 'Produto', 'Endereço', 'Und Separadas Flowrack'], [1, 'A', '13.042', 5]]),
    ]);
    eq(b.items.map((i) => [i.endereco, i.codigo, i.flowrack]), [['03.01.03', '95362', '5185'], ['03.01.02', '86410', '5114'], ['01.01.01', '198072', '10013']], 'vínculos');
    eq(b.abasIgnoradas, ['Planilha1'], 'aba sem END FIXO ignorada');
    eq(b.ignored.titulos, 1, 'título de seção ignorado');
    eq(b.errors.length, 1, 'mesmo endereço com outro código é erro');
    eq(b.controlados.map((c) => c.codigo), ['95362', '86410'], 'códigos da aba CONTROLADO');
  });

  console.log('Validades');
  await test('Validade: vencidos e até 14 meses de calendário (virada de mês/ano)', () => {
    eq(RF.util.addMonths('2026-12-31', 14), '2028-02-29', 'fim de mês bissexto');
    eq(RF.util.addMonths('2026-01-31', 1), '2026-02-28');
    const stock = [rec('01.01.01', 1, 1, 1, { validade: '2026-12-07' }), rec('01.01.02', 2, 1, 1, { validade: '2028-02-08' }), rec('01.01.03', 3, 1, 1, { validade: '2028-02-09' }), rec('01.01.04', 4, 0, 1, { validade: '2020-01-01' })];
    const an = A.analyze(baseState(stock), { today: '2026-12-08' });
    eq(an.validity.map((v) => [v.codigo, v.situacao]), [['1', 'Vencido'], ['2', 'A vencer']]);
  });

  console.log('Persistência, importação e migração');
  RF.db.useDatabase('rf-test-' + Date.now());
  await RF.migrate.ensure();
  await RF.store.load();
  await test('Banco novo: conta padrão RiosFarma (Empilhador), sem estoque nem vazios presumidos', () => {
    eq(RF.store.state.users.map((u) => [u.username, u.role]), [['RiosFarma', 'Empilhador']]);
    eq(RF.store.state.stock.length, 0);
    eq(RF.store.analysis().emptyCounts.total, 0);
  });
  await test('15/19. Substituição completa do estoque; cadastro fixo preservado', async () => {
    await RF.store.saveFixed({ '01.01.01': { codigo: '1', descricao: 'A', flowrack: '10', obs: '' } });
    await RF.store.applyImport({ records: [rec('01.01.01', 1, 5, 1), rec('01.02.01', 2, 5, 1)], arquivo: 'a.xlsx', usuario: 't' });
    await RF.store.applyImport({ records: [rec('01.03.01', 3, 8, 1)], arquivo: 'b.xlsx', usuario: 't' });
    eq(RF.store.state.stock.map((r) => r.codigo), ['3'], 'somente o novo relatório');
    eq(RF.store.state.fixed['01.01.01'].codigo, '1', 'fixo preservado');
    const an = RF.store.analysis();
    eq(an.addrIndex.get('01.01.01').status, 'vazio', 'ausência torna endereço conhecido vazio');
    eq(an.addrIndex.get('01.02.01').status, 'vazio', 'posição conhecida preservada');
    const db = await RF.db.get('stock', 'current');
    eq(db.length, 1, 'persistido');
  });
  await test('Aplicação atômica: falha não mistura estoque antigo e novo', async () => {
    const before = JSON.stringify(await RF.db.get('stock', 'current'));
    let failed = false;
    try {
      await RF.db.tx(['kv', 'stock', 'imports'], (t) => { t.put('stock', [rec('09.09.09', 9, 9, 9)], 'current'); t.put('kv', 'x', 'lastImport'); t.add('imports', { id: 1 }); t.add('imports', { id: 1 }); });
    } catch (_) { failed = true; }
    assert(failed, 'deveria falhar (id duplicado)');
    eq(JSON.stringify(await RF.db.get('stock', 'current')), before, 'estoque intacto');
  });
  await test('21. Importação vazia é bloqueada sem alterar dados', async () => {
    const before = RF.store.state.stock.length;
    let err = null;
    try { await RF.store.applyImport({ records: [], arquivo: 'x', usuario: 't' }); } catch (e) { err = e; }
    assert(err, 'deveria bloquear');
    eq(RF.store.state.stock.length, before);
  });
  await test('20. Linhas com erro registradas no histórico quando desconsideradas', async () => {
    const erros = [{ linha: 5, motivo: 'Estoque ausente', dados: { a: 1 } }];
    await RF.store.applyImport({ records: [rec('01.04.01', 4, 1, 1)], arquivo: 'c.xlsx', usuario: 't', descartadas: erros });
    const list = await RF.store.listImports();
    eq(list[0].errosDesconsiderados, 1);
    eq(list[0].linhasDesconsideradas, erros);
  });
  await test('Histórico: restauração do estoque anterior preserva o cadastro fixo', async () => {
    const list = await RF.store.listImports();
    const b = list.find((x) => x.arquivo === 'b.xlsx');
    await RF.store.saveFixed({ ...RF.store.state.fixed, '02.01.01': { codigo: '5' } });
    await RF.store.restoreImport(b.id, 't');
    eq(RF.store.state.stock.map((r) => r.codigo), ['3']);
    eq(Object.keys(RF.store.state.fixed).sort(), ['01.01.01', '02.01.01']);
  });
  await test('22. Backup completo e restauração validada', async () => {
    const bk = JSON.parse(JSON.stringify(await RF.store.buildBackup()));
    const snapshot = { stock: RF.store.state.stock.length, fixed: Object.keys(RF.store.state.fixed).length, hist: (await RF.store.listImports()).length };
    await RF.store.applyImport({ records: [rec('05.05.05', 55, 1, 1)], arquivo: 'z', usuario: 't' });
    await RF.store.saveFixed({});
    const info = RF.store.inspectBackup(bk);
    await RF.store.restoreBackup(info);
    eq({ stock: RF.store.state.stock.length, fixed: Object.keys(RF.store.state.fixed).length, hist: (await RF.store.listImports()).length }, snapshot);
    let bad = null;
    try { RF.store.inspectBackup({ app: 'RIOSFARMA', tipo: 'backup-completo', kv: {}, stock: [], imports: [] }); } catch (e) { bad = e; }
    assert(bad, 'backup inválido deveria ser recusado');
  });
  await test('02. Migração do sistema anterior: senhas, perfis, Rios→RiosFarma, banco antigo intacto', async () => {
    const h1 = await RF.auth.hashPassword('senhaAntiga1');
    const h2 = await RF.auth.hashPassword('outra');
    const legacy = {
      version: 1, users: [{ id: 1, username: 'Rios', role: 'Administrador', ...h1 }, { id: 2, username: 'joao', role: 'Conferente', ...h2 }],
      stock: [{ endereco: '02.10.03', codigo: '123', descricao: 'X', sequencia: 2, lote: '0099', fornecedor: '', classificacao: '', validade: '2027-05-01', grupo: 'CONTROLADOS', estoque: 12 }],
      fixed: { '01.01.01': '90808' }, fixedDetails: { '01.01.01': { descricao: 'SORO', flowrack: '10051' } },
      locations: { '02.10.03': { endereco: '02.10.03', capacidade: 0, bloqueado: false }, '04.05.02': { bloqueado: true } },
      imports: [{ id: 1, data: '2026-12-01T10:00:00Z', usuario: 'Rios', arquivo: 'antigo.xlsx', quantidade: 1, snapshot: [{ endereco: '02.10.03', codigo: '123', estoque: 12, sequencia: 2, validade: '2027-05-01' }] }],
      audit: [{ acao: 'x' }], config: { limite: '500' },
    };
    // cria o banco legado no IndexedDB simulado
    await new Promise((res, rej) => {
      const q = ctx.indexedDB.open('riosfarma-pulmao-local-v1', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('data');
      q.onsuccess = () => { const t = q.result.transaction('data', 'readwrite'); t.objectStore('data').put(legacy, 'main'); t.oncomplete = () => { q.result.close(); res(); }; t.onerror = rej; };
      q.onerror = rej;
    });
    ctx.localStorage.setItem('rios_theme', 'light');
    RF.db.useDatabase(RF.db.DB_NAME_DEFAULT); // banco real "riosfarma-gestao", porém dentro do IndexedDB simulado
    const r = await RF.migrate.ensure();
    eq(r.from, 'legacy');
    await RF.store.load();
    const users = RF.store.state.users;
    eq(users.map((u) => [u.username, u.role]), [['RiosFarma', 'Empilhador'], ['joao', 'Empilhador']]);
    assert(await RF.auth.login('RiosFarma', 'senhaAntiga1'), 'senha preservada (RiosFarma)');
    assert(await RF.auth.login('joao', 'outra'), 'senha preservada (joao)');
    eq(RF.store.state.fixed['01.01.01'], { codigo: '90808', descricao: 'SORO', flowrack: '10051', obs: '' });
    eq(RF.store.state.stock[0].lote, '0099');
    assert(RF.store.state.blocked['04.05.02'], 'bloqueio preservado');
    assert(RF.store.state.controlledCodes['123'], 'grupo CONTROLADOS migrado para cadastro');
    eq((await RF.store.listImports()).length, 1, 'histórico migrado');
    eq(ctx.localStorage.getItem('rios_theme'), 'vivo', 'tema claro comum → Claro vivo');
    const still = await RF.db.readLegacy();
    eq(still.users[0].username, 'Rios', 'banco antigo não foi alterado');
    const again = await RF.migrate.ensure();
    eq(again.migrated, false, 'migração não repete');
  });
  await test('Senha: troca exige senha atual; nova senha mínima', async () => {
    let e1 = null;
    try { await RF.auth.changePassword('joao', 'errada', 'novaSenha1'); } catch (e) { e1 = e; }
    assert(e1, 'senha atual errada deveria falhar');
    await RF.auth.changePassword('joao', 'outra', 'novaSenha1');
    assert(await RF.auth.login('joao', 'novaSenha1'));
  });

  console.log('Temas');
  await test('03. Somente dois temas; preferências antigas convertidas', () => {
    eq(Object.keys(RF.theme.THEMES), ['vivo', 'escuro']);
    eq(['light', 'accessible', 'dark', 'x', null].map(RF.theme.normalize), ['vivo', 'vivo', 'escuro', 'vivo', 'vivo']);
  });

  console.log('Leitores');
  await test('CSV/TSV: separador, aspas e zeros à esquerda; cabeçalho repetido e rodapé reconhecidos', () => {
    const { rows, sep } = RF.readers.parseDelimited('PRODUTO;DESCRIÇÃO;ENDEREÇO;ESTOQUE;LOTE;VALIDADE;ENDEREÇO DE LINHA\n00123;"A; B";03.21.05;1.200;0012;31/12/2027;10.001\nPRODUTO;DESCRIÇÃO;ENDEREÇO;ESTOQUE;LOTE;VALIDADE;ENDEREÇO DE LINHA\n456;C;3.2.4;5;X;12/2027;9\nTotal de registros: 2\n');
    eq(sep, ';');
    const sh = sheetFrom(rows);
    const det = RF.mapping.detect([sh], RF.mapping.STOCK_FIELDS);
    eq(det.map.endereco, 2, 'ENDEREÇO DE LINHA não é o endereço do pulmão');
    const v = RF.validate.validateStock(sh, det.headerRow, det.map);
    eq(v.records.map((r) => [r.codigo, r.descricao, r.endereco, r.estoque, r.lote, r.validade, r.sequencia]), [['00123', 'A; B', '03.21.05', 1200, '0012', '2027-12-31', null], ['456', 'C', '03.02.04', 5, 'X', '2027-12-31', null]]);
    eq(v.ignored.cabecalhos, 1); eq(v.ignored.rodapes, 1); eq(v.errors.length, 0);
    eq(v.semSequencia, 2, 'sem sequência exige revisão');
  });
  await test('JSON validado; backup recusado como relatório', () => {
    const r = RF.readers.readJson(JSON.stringify({ produtos: [{ codigo: '1', endereco: '01.01.01', estoque: 3 }] }));
    eq(r.sheets[0].raw[0], ['codigo', 'endereco', 'estoque']);
    let e = null;
    try { RF.readers.readJson('{"app":"RIOSFARMA","tipo":"backup-completo"}'); } catch (x) { e = x; }
    assert(e && /backup/.test(e.message));
  });
  await test('Avaliador de Sequência: somente PULMAO; outros setores e catálogo contados, não descartados em silêncio', () => {
    const sh = { name: 'Base de Dados', raw: [], text: [] };
    const rows = [['CodigoProduto', 'DescricaoProduto', 'Fornecedor', 'ValidadeLote', 'Classificacao', 'Lote', 'Sequencia', 'Estoque', 'Endereco'], [1, 'A', 'F', '01/07/30', 'PULMAO', '0001', 1, 10, '01.01.01'], [2, 'B', 'F', '01/07/30', 'FLOWRACK', 'x', 1, 10, '10.001'], [3, 'C', 'F', '', '', '', 0, 0, '']];
    Object.assign(sh, sheetFrom(rows), { name: 'Base de Dados' });
    const det = RF.mapping.detect([sh], RF.mapping.STOCK_FIELDS);
    assert(RF.mapping.isAvaliador(sh, det.map));
    const v = RF.validate.validateStock(sh, det.headerRow, det.map);
    eq(v.records.length, 1); eq(v.ignored.setores, { FLOWRACK: 1 }); eq(v.ignored.catalogo, 1);
  });

  // ---------------- Interface (jsdom) ----------------
  console.log('Interface (jsdom)');
  await test('23. Tabela: filtra e ordena o conjunto completo antes de paginar; ações funcionam após ordenar', async () => {
    const { JSDOM } = require('jsdom');
    const dom = new JSDOM('<!DOCTYPE html><body><div id="h"></div></body>', { runScripts: 'outside-only' });
    const w = dom.window;
    for (const s of ['js/core/util.js', 'js/ui/dom.js', 'js/ui/table.js']) w.eval(fs.readFileSync(path.join(H.FRONT, s), 'utf8'));
    const rows = Array.from({ length: 120 }, (_, i) => ({ endereco: `0${1 + (i % 6)}.01.01`, codigo: String(i), descricao: 'Item ' + i, estoque: (i * 37) % 101, sequencia: 1 + (i % 5), validade: `2027-${String(1 + (i % 12)).padStart(2, '0')}-01` }));
    let clicked = null;
    const t = w.RF.ui.table(w.document.getElementById('h'), {
      id: 't1', rows, pageSize: 25,
      columns: [{ key: 'endereco', label: 'End' }, { key: 'codigo', label: 'Cod' }, { key: 'estoque', label: 'Qtd', type: 'num' }, { key: 'validade', label: 'Val', type: 'date' }, { key: 'a', label: 'Ações', type: 'actions' }],
      actions: [{ label: 'Ver', onClick: (r) => (clicked = r) }],
    });
    w.document.querySelector('[data-sort=estoque]').click();
    w.document.querySelector('[data-sort=estoque]').click(); // decrescente
    const first = w.document.querySelector('tbody tr td:nth-child(3)').textContent;
    eq(first, String(Math.max(...rows.map((r) => r.estoque))), 'maior quantidade do conjunto inteiro na 1ª linha');
    eq(w.document.querySelectorAll('tbody tr').length, 25, 'paginação');
    eq([...w.document.querySelectorAll('[data-k=seq] option')].map((o) => o.value).slice(0, 3), ['', '1', '2'], 'filtro lista cada sequência');
    w.document.querySelector('[data-k=seq]').value = '5';
    w.document.querySelector('[data-k=seq]').dispatchEvent(new w.Event('change', { bubbles: true }));
    eq(t.getFiltered().length, rows.filter((r) => r.sequencia === 5).length, 'filtro somente a sequência 5');
    assert(t.getFiltered().every((r, i, a) => i === 0 || a[i - 1].estoque >= r.estoque), 'ordem mantida após filtro');
    w.document.querySelector('[data-sort=validade]').click();
    const vals = t.getFiltered().map((r) => r.validade);
    eq(vals, vals.slice().sort(), 'datas em ordem cronológica');
    w.document.querySelector('tbody [data-act]').click();
    eq(clicked && clicked.codigo, t.getFiltered()[0].codigo, 'botão de ação usa a linha correta após ordenar/filtrar');
    w.document.querySelector('[data-k=size]').value = '0';
    w.document.querySelector('[data-k=size]').dispatchEvent(new w.Event('change', { bubbles: true }));
    eq(w.document.querySelectorAll('tbody tr').length, t.getFiltered().length, 'opção Todos');
    eq(w.RF.ui.csvCell('=1+1'), "'=1+1", 'CSV protegido contra fórmulas');
  });

  // ---------------- Build ----------------
  console.log('Build');
  await test('25. HTML independente gerado da mesma fonte, com todos os scripts na mesma ordem', () => {
    const dist = path.join(H.ROOT, 'dist', 'RIOSFARMA_Estoque_Pulmao.html');
    assert(fs.existsSync(dist), 'execute "node scripts/build.js" antes dos testes');
    const html = fs.readFileSync(dist, 'utf8');
    const idx = fs.readFileSync(path.join(H.FRONT, 'index.html'), 'utf8');
    const scripts = [...idx.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
    let pos = 0;
    for (const s of scripts) {
      const p = html.indexOf(`/* ${s} */`, pos);
      assert(p > 0, 'faltou ' + s);
      const src = fs.readFileSync(path.join(H.FRONT, s), 'utf8').replace(/<\/script/gi, '<\\/script');
      assert(html.includes(src), 'conteúdo divergente: ' + s);
      pos = p;
    }
    assert(/id="vendor-xlsx-full-min-js"/.test(html) && /id="vendor-pdf-worker-min-js"/.test(html), 'bibliotecas embutidas (offline)');
    assert(!/https?:\/\/(cdn|unpkg|fonts)/.test(html.replace(/<script type="text\/plain"[\s\S]*?<\/script>/g, '')), 'sem dependências externas');
  });

  // ---------------- Relatórios reais (opcional) ----------------
  if (process.env.RF_REAL_REPORT && fs.existsSync(process.env.RF_REAL_REPORT)) {
    console.log('Relatórios reais (não distribuídos)');
    await test('Relatório real: importação e contagens consistentes', () => {
      const sheets = H.readSheetLikeBrowser(ctx.XLSX, process.env.RF_REAL_REPORT);
      const det = RF.mapping.detect(sheets, RF.mapping.STOCK_FIELDS);
      const v = RF.validate.validateStock(sheets[det.sheet], det.headerRow, det.map);
      // conferência independente direto da planilha
      const raw = ctx.XLSX.utils.sheet_to_json(ctx.XLSX.read(fs.readFileSync(process.env.RF_REAL_REPORT), { sheets: ['Base de Dados'] }).Sheets['Base de Dados'], { defval: '' });
      const pul = raw.filter((r) => String(r.Classificacao).toUpperCase() === 'PULMAO');
      eq(v.records.length + v.errors.length, pul.length, 'todas as linhas PULMAO consideradas');
      const seqCount = (arr, f) => arr.reduce((m, r) => ((m[f(r)] = (m[f(r)] || 0) + 1), m), {});
      eq(seqCount(v.records, (r) => r.sequencia), seqCount(pul, (r) => Number(r.Sequencia)), 'sequências idênticas à planilha');
      let fixed = {};
      const controlledCodes = {};
      if (process.env.RF_REAL_FIXED && fs.existsSync(process.env.RF_REAL_FIXED)) {
        const fs2 = H.readSheetLikeBrowser(ctx.XLSX, process.env.RF_REAL_FIXED);
        const book = RF.validate.validateFixedBook(fs2);
        for (const i of book.items) fixed[i.endereco] = i;
        for (const c of book.controlados) controlledCodes[c.codigo] = c;
        console.log(`     cadastro fixo: ${book.items.length} vínculos · ${book.errors.length} erro(s) · abas ${book.abas.map((x) => x.name.trim()).join(', ')} · ${book.controlados.length} controlados`);
      }
      const an = A.analyze(baseState(v.records, { fixed, controlledCodes }));
      const c = an.emptyCounts;
      eq(c.controlados + c.fixos + c.outros, c.total, 'soma das categorias');
      const occAddrs = new Set(pul.filter((r) => Number(r.Estoque) > 0 && !String(r.Endereco).startsWith('07.')).map((r) => r.Endereco));
      eq(an.occupied, occAddrs.size, 'ocupados = endereços distintos com saldo (sem rua 07)');
      assert(an.empties.every((e) => !occAddrs.has(e.endereco)), 'nenhum endereço com saldo marcado como vazio');
      console.log(`     registros ${v.records.length} · erros ${v.errors.length} · endereços ${an.addresses.length} · ocupados ${an.occupied} · vazios ${c.total} (controlados ${c.controlados}, fixos ${c.fixos}, demais ${c.outros}) · seq. irregular ${an.seqIrregular.length} · fixos vazios ${an.fixedEmpty.length} · fixos incorretos ${an.fixedWrong.length} · lotes em vários endereços ${an.multiLots.length} · validade ${an.validity.length}`);
    });
  }

  const ok = results.filter((r) => r.ok).length;
  console.log(`\n${ok}/${results.length} testes aprovados${ok === results.length ? '' : ' — FALHAS: ' + results.filter((r) => !r.ok).map((r) => r.name).join('; ')}\n`);
  fs.mkdirSync(path.join(__dirname, 'output'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'output', 'resultado-testes.json'), JSON.stringify({ data: new Date().toISOString(), aprovados: ok, total: results.length, results }, null, 2));
  process.exit(ok === results.length ? 0 : 1);
})().catch((e) => { console.error('Erro no teste', current, e); process.exit(1); });
