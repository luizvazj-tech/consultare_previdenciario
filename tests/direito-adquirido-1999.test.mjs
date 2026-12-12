// Direito adquirido até 16/12/1998 e até 28/11/1999 (regras originais da Lei 8.213/1991) e índices editáveis (12/12/2026).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });
const perto = (a, b, tol = 0.01, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, obtido ${a}`);

// Homem nascido em 1945, empregado de 1964 a 1999 (competências sem remuneração presumidas, art. 34, I, Lei 8.213/1991): 34 anos e 11 meses em 16/12/1998 (proporcional com 94%) e 35 anos em
// 28/11/1999 (integral). Salário fixo de R$ 900 de 07/1994 a 12/1999.
async function homem() {
  await carregar(page, { sexo: 'M', nasc: '1945-01-10', vinc: [{ ini: '1964-01-01', fim: '1999-12-31' }], rem: remPeriodo('1994-07', '1999-12', 900), presume: true, soRem: false });
}

test('16/12/1998: média dos últimos 36 salários (12/1995 a 11/1998), limitados ao teto da época e corrigidos até 11/1998, coeficiente 70% + 6% por ano', async () => {
  await homem();
  const r = await ev(page, () => {
    const s = simular(C(), { cat: 'parar', extras: false }), x = s.daAnt.da98;
    let soma = 0; for (let k = key(1995, 12); k <= key(1998, 11); k++) soma += Math.min(900, tetoEm(k)) * fatorINPC(k) / fatorINPC(key(1998, 12));
    return { ok: x.ok, n: x.n, div: x.div, ks: [x.its.at(-1).k, x.its[0].k], esperado: soma / 36, sbU: x.sbU, coef: x.coef, tipo: x.tipo, anos: x.t / ANO, rmiL: x.rmiL, teto: x.teto, valor: x.valor, rota: s.rotas.da98 && s.rotas.da98.valor, k: [key(1995, 12), key(1998, 11)] };
  });
  assert.equal(r.ok, true); assert.equal(r.n, 36); assert.equal(r.div, 36); assert.deepEqual(r.ks, r.k);
  perto(r.sbU, r.esperado, 1e-6);
  assert.equal(r.tipo, 'tc'); assert.ok(r.anos >= 34 && r.anos < 35, 'anos ' + r.anos); assert.equal(r.coef, 94);
  assert.equal(r.teto, 1200); perto(r.rmiL, Math.min(r.sbU, 1200) * 0.94, 1e-6);
  assert.ok(r.valor >= 1621 && r.valor <= 8475.55); perto(r.rota, r.valor, 1e-9);
});

test('28/11/1999: 35 anos completos dão aposentadoria integral (100%)', async () => {
  await homem();
  const x = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); const d = s.daAnt.da99; return { ok: d.ok, coef: d.coef, tipo: d.tipo, n: d.n }; });
  assert.deepEqual(x, { ok: true, coef: 100, tipo: 'tc', n: 36 });
});

test('menos de 24 contribuições no período de 48 meses: divisor 24 (art. 29, § 1º, redação original)', async () => {
  await carregar(page, { sexo: 'M', nasc: '1930-01-10', vinc: [{ ini: '1960-01-01', fim: '1999-12-31' }], rem: remPeriodo('1997-01', '1998-06', 1000, remPeriodo('1980-01', '1990-12', 5000)), presume: false, soRem: false });
  const x = await ev(page, () => { const d = simular(C(), { cat: 'parar', extras: false }).daAnt.da98; return { n: d.n, div: d.div, tipo: d.tipo, ok: d.ok }; });
  assert.equal(x.n, 18); assert.equal(x.div, 24); assert.equal(x.ok, true);
});

test('28/11/1999 proporcional da EC 20: mulher com 48 anos, 25 anos e pedágio de 40%', async () => {
  // 24 anos em 16/12/1998: faltava 1 ano, pedágio de 0,4 ano; em 28/11/1999 tem 24 anos e 11 meses: ainda não cumpre
  await carregar(page, { sexo: 'F', nasc: '1950-03-01', vinc: [{ ini: '1974-12-16', fim: '2001-12-31' }], rem: remPeriodo('1994-07', '2001-12', 800), presume: true, soRem: false });
  const a = await ev(page, () => { const d = simular(C(), { cat: 'parar', extras: false }).daAnt; return { d98: d.da98.ok, d99: d.da99.ok, t98: d.da99.t98 / ANO }; });
  assert.equal(a.d98, false); assert.equal(a.d99, false); perto(a.t98, 24, 0.01);
  await carregar(page, { sexo: 'F', nasc: '1950-03-01', vinc: [{ ini: '1973-06-01', fim: '2001-12-31' }], rem: remPeriodo('1994-07', '2001-12', 800), presume: true, soRem: false });
  const b = await ev(page, () => { const d = simular(C(), { cat: 'parar', extras: false }).daAnt; return { d98: d.da98.ok, c98: d.da98.coef, d99: d.da99.ok, tipo: d.da99.tipo, c99: d.da99.coef }; });
  assert.equal(b.d98, true); assert.equal(b.c98, 70); // 25 anos e 6 meses em 16/12/1998
  assert.equal(b.d99, true); assert.equal(b.tipo, 'prop'); assert.equal(b.c99, 75); // 26 anos e 6 meses: 1 ano além de 25 (sem pedágio)
});

test('reajustes dos benefícios conferem com a tabela de tetos, salvo os aumentos das EC 20 e 41', async () => {
  const r = await ev(page, () => { const out = []; for (let i = 1; i < TETO.length; i++) { const [y, m, v] = TETO[i]; if ((y === 1998 && m === 12) || (y === 2004 && m === 1)) continue; const pr = REAJ.find(x => x[0] === y && x[1] === m); out.push({ y, m, razao: v / TETO[i - 1][2], p: pr ? pr[2] : null }); } return { out, n: REAJ.length }; });
  for (const x of r.out) { assert.ok(x.p != null, `reajuste ${x.m}/${x.y} ausente`); assert.ok(Math.abs(x.razao - (1 + x.p / 100)) < 0.0006, `${x.m}/${x.y}: teto ${x.razao} × reajuste ${x.p}%`); }
  assert.equal(r.n, r.out.length);
});

test('evolução: teto novo da EC 41 recupera valor limitado (Tema 76) e o resultado não fica abaixo do mínimo', async () => {
  const r = await ev(page, () => { const e = evoluirBeneficio(key(1999, 11), 1300); const ec41 = e.passos.find(p => p.k === key(2004, 1)); const ant = e.passos.find(p => p.k === key(2003, 6)); return { ec41: ec41.lim, ant: ant.lim, valor: e.valor, baixo: evoluirBeneficio(key(1999, 11), 136).valor }; });
  assert.ok(r.ant <= 1869.34 + 1e-6); assert.ok(r.ec41 > 1869.34); assert.equal(r.baixo, 1621); assert.ok(r.valor <= 8475.55);
});

test('índices editáveis: alterar, acrescentar mês, critério do próprio mês e restaurar', async () => {
  const r = await ev(page, () => {
    const k = key(2026, 11), o = {};
    o.f0 = fatorINPC(k); idxEditar('INPC', '2026-11', '0,50'); o.f1 = fatorINPC(k); o.kdb1 = kDB;
    idxAcrescentar.call(null, ($('#idxNovo').value = '0,30')); o.kdb2 = kDB; o.f2 = fatorINPC(k); o.salvo = JSON.parse(localStorage.getItem(CHAVE_IDX));
    idxProprio(false); o.f3 = fatorINPC(k); o.f3b = fatorINPC(key(2026, 12));
    idxRestaurarTudo(); o.f4 = fatorINPC(k); o.kdb4 = kDB; o.salvo4 = localStorage.getItem(CHAVE_IDX);
    return o;
  });
  perto(r.f0, 1.0041, 1e-9); perto(r.f1, 1.005, 1e-9); perto(r.f2, 1.005 * 1.003, 1e-9); assert.equal(r.kdb2, r.kdb1 + 1);
  assert.deepEqual(r.salvo, { INPC: { '2026-11': 0.5, '2026-12': 0.3 } });
  perto(r.f3, 1.003, 1e-9); assert.equal(r.f3b, 1);
  perto(r.f4, 1.0041, 1e-9); assert.equal(r.kdb4, r.kdb1); assert.equal(r.salvo4, '{}');
});

test('Configurações mostram a tabela editável com destaque do valor alterado', async () => {
  await page.evaluate(() => { tab(13); });
  await page.selectOption('#idxSel', 'IGPDI');
  await page.evaluate(() => rIdx());
  const n = await page.$$eval('#idxTab tbody tr', t => t.length);
  assert.equal(n, 94);
  await page.fill('#idxTab tbody tr:last-child input', '2,00'); await page.dispatchEvent('#idxTab tbody tr:last-child input', 'change');
  assert.equal(await page.$$eval('#idxTab tr.idxAlt', t => t.length), 1);
  await page.click('#idxTab tr.idxAlt button');
  assert.equal(await page.$$eval('#idxTab tr.idxAlt', t => t.length), 0);
  assert.deepEqual(A.erros, []);
});

test('seletor: só uma data, data escolhida (melhor benefício), não considerar; opção salva no estado', async () => {
  await carregar(page, { sexo: 'M', nasc: '1945-01-10', vinc: [{ ini: '1964-01-01', fim: '1999-12-31' }], rem: remPeriodo('1994-07', '1999-12', 900), presume: true, soRem: false });
  const r = await ev(page, () => {
    const ids = () => { const s = simular(C(), { cat: 'parar', extras: false }); return Object.keys(s.daAnt).join() + '|' + ['da98', 'da99', 'daMB'].filter(i => s.rotas[i] && s.rotas[i].data).join(); };
    const o = {}; st.da = { modo: 'ambas', data: '' }; o.ambas = ids();
    st.da = { modo: 'da99', data: '' }; o.da99 = ids();
    st.da = { modo: 'data', data: '1998-06-10' }; o.data = ids(); const mb = simular(C(), { cat: 'parar', extras: false }).daAnt.daMB; o.mb = { antiga: mb.antiga, coef: mb.coef, teto: mb.teto, kD: mb.kD === key(1998, 6), pre: mb.preReal };
    st.rem[key(1993, 5)] = 50000; st.da = { modo: 'data', data: '1995-03-01' }; o.pre = simular(C(), { cat: 'parar', extras: false }).daAnt.daMB.preReal;
    st.da = { modo: 'nenhum', data: '' }; o.nenhum = ids();
    st.da = { modo: 'da98', data: '' }; o.json = JSON.parse(estado()).da; o.val = validarEstado({ ...JSON.parse(estado()), da: { modo: 'xx', data: 'abc' } }).da;
    o.semDa = validarEstado((() => { const e = JSON.parse(estado()); delete e.da; return e; })()).da;
    st.da = { modo: 'ambas', data: '' };
    return o;
  });
  assert.equal(r.ambas, 'da98,da99|da98,da99'); assert.equal(r.da99, 'da99|da99'); assert.equal(r.data, 'daMB|daMB'); assert.equal(r.nenhum, '|');
  assert.deepEqual(r.mb, { antiga: true, coef: 94, teto: 1081.5, kD: true, pre: 0 });
  assert.ok(r.pre > 0, 'aviso de salários anteriores a 07/1994');
  assert.deepEqual(r.json, { modo: 'da98', data: '' }); assert.deepEqual(r.val, { modo: 'ambas', data: '' }); assert.deepEqual(r.semDa, { modo: 'ambas', data: '' });
});
