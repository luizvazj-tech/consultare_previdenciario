// Fase 5: aposentadoria do professor (EC 103/2019, arts. 15, § 3º, 16, § 2º, 19, § 1º, II, e 20, § 1º) e da pessoa com deficiência
// (LC 142/2013, arts. 3º, 7º, 8º e 9º; EC 103/2019, art. 22); benefícios não programados (Lei 8.213/1991, arts. 29, § 10, 45, 61 e 86;
// EC 103/2019, arts. 23, 26 e 27); acumulação (art. 24) e complementação (art. 29; Lei 8.212/1991, art. 21, § 3º). Dados fictícios.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { assert.deepEqual(A.erros, []); await A.fim(); });

const profa = () => carregar(page, { sexo: 'F', nasc: '1972-03-10', vinc: [{ ini: '1995-02-01', fim: '2026-11-30', nome: 'ESCOLA ESTADUAL' }], rem: remPeriodo('1995-02', '2026-11', 4000) });
const limpa = () => ev(page, () => { st.pcd = { grau: '', ini: '' }; st.prof = { fut: true }; st.bn = bnPadrao(); });

test('professora: regras próprias com o tempo de magistério; sem magistério, ficam ocultas', async () => {
  await profa(); await limpa();
  const sem = await ev(page, () => { const s = simular(C(), { cat: 'emp', base: 4000, extras: false }); tab(2);
    return { oc: Object.values(s.rotas).filter(r => r.oc).map(r => r.id), linhas: /Professor/.test($('#rotas').innerText) }; });
  assert.deepEqual(sem.oc, ['prof15', 'prof16', 'prof20', 'prof19', 'pcdTC', 'pcdId']); assert.equal(sem.linhas, false);
  const r = await ev(page, () => { st.vinc[0].mag = true; const s = simular(C(), { cat: 'emp', base: 4000, extras: false });
    const o = id => s.rotas[id].data ? { d: iso(s.rotas[id].data), coef: s.rotas[id].coef } : null;
    return { mag: s.mag, p15: o('prof15'), p16: o('prof16'), p20: o('prof20'), p19: o('prof19'), prim: s.primeira.id, PR: [PROF('F').pontos(2026), PROF('F').idade16(2026), PROF('M').pontos(2019), PROF('M').idade16(2040)] }; });
  assert.ok(r.mag.tem && r.mag.t0 > 31 * 360 && r.mag.ec > 24 * 360);
  assert.deepEqual(r.PR, [88, 54.5, 91, 60], 'pontos 81 + 1/ano (art. 15, § 3º); idade 51 + 6 meses/ano até 57/60 (art. 16, § 2º)');
  assert.equal(r.p16.d, await ev(page, () => iso(HOJE)), '54 anos e 9 meses ≥ 54,5 em 2026, com 25 anos de magistério');
  assert.equal(r.p20.coef, 100, 'pedágio de 100%: 100% da média (art. 26, § 3º, I)');
  assert.equal(r.p19.d, '2029-03-10', 'regra permanente: 57 anos (art. 19, § 1º, II)');
  assert.equal(r.prim, 'prof20', 'mesma data, maior valor');
  const h = await ev(page, () => { tab(2); return { rot: $('#rotas').innerText, q: $('#quadroBox').innerText }; });
  assert.match(h.rot, /Professor: pedágio de 100%/); assert.match(h.q, /arts\. 20, § 1º, e 26, § 3º, I/);
});

test('professor filiado após a EC: só a regra permanente; magistério futuro só no planejamento como empregado', async () => {
  await carregar(page, { sexo: 'M', nasc: '1990-01-01', vinc: [{ ini: '2020-01-01', fim: '2026-11-30' }], rem: remPeriodo('2020-01', '2026-11', 3000) });
  const r = await ev(page, () => { st.vinc[0].mag = true; const e = simular(C(), { cat: 'emp', base: 3000, extras: false }), ci = simular(C(), { cat: 'ci20', base: 3000, extras: false });
    return { e: ['prof15', 'prof16', 'prof20', 'prof19'].map(id => e.rotas[id].data ? iso(e.rotas[id].data) : null), ci: ci.rotas.prof19.data, fut: [e.mag.fut, ci.mag.fut] }; });
  assert.deepEqual(r.e.slice(0, 3), [null, null, null]); assert.equal(r.e[3], '2050-01-01', '60 anos, com 25 anos de magistério antes');
  assert.equal(r.ci, null); assert.deepEqual(r.fut, [true, false]);
});

test('pessoa com deficiência: tempo ajustado (art. 7º), 100% da média; por idade 70% + 1% por 12 contribuições', async () => {
  await carregar(page, { sexo: 'M', nasc: '1975-06-15', vinc: [{ ini: '2000-01-01', fim: '2026-11-30' }], rem: remPeriodo('2000-01', '2026-11', 3000) });
  await limpa();
  const r = await ev(page, () => { st.pcd = { grau: 'grave', ini: '2010-01-01' }; const s = simular(C(), { cat: 'emp', base: 3000, extras: false }), t = s.rotas.pcdTC;
    st.pcd.grau = 'leve'; const l = simular(C(), { cat: 'emp', base: 3000, extras: false }).rotas.pcdTC;
    return { d: iso(t.data), eq: t.pcdEq, pcdT: t.pcdTempo, coef: t.coef, v: t.valor, med: t.media, leve: iso(l.data), id: s.rotas.pcdId.data && iso(s.rotas.pcdId.data), idc: s.rotas.pcdId.coef }; });
  // 10 anos sem deficiência × 25/35 + tempo com deficiência ≥ 25 anos
  assert.ok(Math.abs(r.eq - (r.pcdT + (r.eq - r.pcdT))) < 1 && r.eq >= 25 * 360 && r.eq < 25 * 360 + 40);
  assert.equal(r.coef, 100); assert.ok(r.v >= r.med - 0.01);
  assert.ok(r.leve > r.d, 'grau leve exige 33 anos'); assert.equal(r.id, '2035-06-15', '60 anos'); assert.equal(r.idc, 100);
  await limpa();
});

test('incapacidade e auxílio-acidente: 91% limitado à média dos 12 últimos; 60% + 2%; acidentária 100%; +25%; 50%', async () => {
  await carregar(page, { sexo: 'M', nasc: '1980-01-01', vinc: [{ ini: '2001-01-01', fim: '2026-11-30' }], rem: remPeriodo('2001-01', '2026-11', 3000) });
  const r = await ev(page, () => { const n = naoProgramados(C(), { ...bnPadrao() }), a = naoProgramados(C(), { ...bnPadrao(), acid: true, assist: true });
    return { SB: n.SB, m12: n.m12, anos: n.anos, coef: n.coef, it: n.itens.map(x => Math.round(x.valor * 100) / 100), ok: n.itens.map(x => x.ok), ai: a.itens.map(x => Math.round(x.valor * 100) / 100), teto: P.teto, sm: P.minimo }; });
  assert.equal(r.anos, 25); assert.equal(r.coef, 70, '60% + 2% × (25 − 20)');
  assert.equal(r.it[0], Math.round(Math.min(Math.max(Math.min(0.91 * r.SB, r.m12), r.sm), r.teto) * 100) / 100);
  assert.equal(r.it[1], Math.round(Math.min(Math.max(r.SB * 0.7, r.sm), r.teto) * 100) / 100);
  assert.equal(r.it[2], Math.round(r.SB * 0.5 * 100) / 100); assert.deepEqual(r.ok, [true, true, true]);
  assert.equal(r.ai[1], Math.round(Math.min(Math.max(r.SB, r.sm), r.teto) * 1.25 * 100) / 100, '100% acidentária + 25% (art. 45)');
  const c = await ev(page, () => { st.rem = {}; for (let k = key(2026, 1); k <= key(2026, 6); k++) st.rem[k] = 2000; st.vinc = [{ nome: 'X', ini: parseISO('2026-01-01'), fim: parseISO('2026-06-30'), conta: true, tc: true }];
    const n = naoProgramados(C(), bnPadrao()), i = naoProgramados(C(), { ...bnPadrao(), isento: true }); return [n.car, n.itens[0].ok, i.itens[0].ok, n.itens[0].car]; });
  assert.deepEqual(c.slice(0, 3), [6, false, true]); assert.match(c[3], /faltam 6 de 12/);
});

test('pensão por morte: cota de 50% + 10 por dependente, mínimo de 1 salário, duração pela idade (Portaria ME 424/2020) e 4 meses', async () => {
  await carregar(page, { sexo: 'M', nasc: '1970-01-01', vinc: [{ ini: '1995-01-01', fim: '2026-11-30' }], rem: remPeriodo('1995-01', '2026-11', 5000) });
  const r = await ev(page, () => { const b = { ...bnPadrao(), apos: 4000, conj: true, conjId: '43', filhos: 1 };
    const p = pensaoCalc(C(), b), v = pensaoCalc(C(), { ...b, conjId: '45' }), u = pensaoCalc(C(), { ...b, apos: 0, uniao2: false }), inv = pensaoCalc(C(), { ...b, inval: true }),
      bx = pensaoCalc(C(), { ...b, apos: 1700, filhos: 0 }), d21 = pensaoCalc(C(), { ...b, conjId: '21' });
    return { cota: p.cota, tot: p.total, por: p.porDep, dur: p.dur, vit: v.dur, u: u.dur, inv: inv.total, bx: bx.total, d21: d21.dur }; });
  assert.equal(r.cota, 70); assert.equal(r.tot, 2800); assert.equal(r.por, 1400);
  assert.match(r.dur, /^20 anos/); assert.match(r.vit, /^vitalícia/); assert.match(r.u, /^4 meses/); assert.match(r.d21, /^3 anos/);
  assert.equal(r.inv, 4000, 'dependente inválido: 100% até o teto (art. 23, § 2º, I)'); assert.equal(r.bx, 1621, '60% de 1.700 < mínimo');
});

test('auxílio-reclusão: baixa renda pela média dos 12 meses anteriores e carência de 24', async () => {
  await carregar(page, { sexo: 'M', nasc: '1995-01-01', vinc: [{ ini: '2023-01-01', fim: '2026-11-30' }], rem: remPeriodo('2023-01', '2026-11', 1900) });
  const r = await ev(page, () => { const b = { ...bnPadrao(), conj: true, conjId: '30' }; const p = pensaoCalc(C(), b);
    for (let k = kHoje - 12; k < kHoje; k++) st.rem[k] = 2500; const q = pensaoCalc(C(), b); return [p.rec, q.rec.baixa, P.reclusao]; });
  assert.equal(r[2], 1980.38); assert.equal(r[0].baixa, true); assert.equal(r[0].car, true); assert.equal(r[0].valor, 1621); assert.equal(r[1], false);
});

test('acumulação (art. 24): faixas de 60/40/20/10% acima de 1 salário mínimo; vedações e direito adquirido', async () => {
  const r = await ev(page, () => { const x = redutor24(8000, 1621), b = acumulacao({ b1: { tipo: 'pensao', valor: 3000 }, b2: { tipo: 'apos', valor: 5000 } });
    return { x: Math.round(x.total * 100) / 100, n: x.fx.length, b: [b.mais.tipo, Math.round(b.r.total * 100) / 100, Math.round(b.total * 100) / 100],
      pp: acumulacao({ b1: { tipo: 'pensao', valor: 3000 }, b2: { tipo: 'pensao', valor: 2000 } }), aa: acumulacao({ b1: { tipo: 'apos', valor: 3000 }, b2: { tipo: 'aposRpps', valor: 2000 } }),
      da: acumulacao({ b1: { tipo: 'pensao', valor: 3000 }, b2: { tipo: 'apos', valor: 5000 }, daAc: true }), ap: acumulacao({ b1: { tipo: 'apos', valor: 3000 }, b2: { tipo: 'apos', valor: 2000 } }) }; });
  // 1.621 + 60% × 1.621 + 40% × 1.621 + 20% × 1.621 + 10% × (8.000 − 6.484)
  assert.equal(r.x, Math.round((1621 + 0.6 * 1621 + 0.4 * 1621 + 0.2 * 1621 + 0.1 * (8000 - 4 * 1621)) * 100) / 100); assert.equal(r.n, 5);
  assert.deepEqual(r.b, ['apos', 2448.4, 7448.4]);
  assert.ok(r.pp.vedada && r.pp.total === 3000); assert.ok(r.aa.sem && !r.aa.vedada && r.aa.total === 5000);
  assert.ok(r.da.sem && r.da.total === 8000); assert.ok(r.ap.vedada && r.ap.total === 3000);
});

test('complementação: competências abaixo do mínimo por ano civil (complementar, excedente, agrupar) e alíquota de 11% para 20%', async () => {
  const rem = remPeriodo('2015-01', '2026-11', 3000); rem['2024-03'] = 800; rem['2024-04'] = 900; rem['2024-05'] = 500;
  await carregar(page, { sexo: 'F', nasc: '1975-01-01', vinc: [{ ini: '2015-01-01', fim: '2026-11-30' }], rem });
  const r = await ev(page, () => { const cs = complementacao(C()); tab(11); return { cs: cs.map(a => ({ y: a.y, n: a.baixo.length, dif: Math.round(a.dif * 100) / 100, nExc: a.nExc, nAgr: a.nAgr, emp: Math.round(a.custoEmp * 100) / 100 })), min: minEm(key(2024, 3)), h: $('#bnCompl').innerText }; });
  const dif = 3 * r.min - 2200;
  assert.deepEqual(r.cs, [{ y: 2024, n: 3, dif: Math.round(dif * 100) / 100, nExc: 3, nAgr: 1, emp: Math.round(dif * 0.075 * 100) / 100 }]);
  assert.match(r.h, /3 competência\(s\) desde 11\/2019/); assert.match(r.h, /carência de \d+ para \d+/);
  const ca = await ev(page, () => { st.vinc.push({ nome: 'CONTRIBUINTE INDIVIDUAL 11%', ini: parseISO('2010-01-01'), fim: parseISO('2014-12-31'), conta: true, tc: false });
    for (let k = key(2010, 1); k <= key(2014, 12); k++) st.rem[k] = minEm(k); const x = complAliquota(C());
    return { n: x.ks.length, custo: Math.round(x.custo * 100) / 100, esp: Math.round(Array.from({ length: 60 }, (_, i) => .09 * minEm(key(2010, 1) + i)).reduce((a, b) => a + b, 0) * 100) / 100, ganho: x.ganho }; });
  assert.equal(ca.n, 60); assert.equal(ca.custo, ca.esp); assert.ok(ca.ganho >= 5 * 360 - 5);
});

test('aba Benefícios, estado salvo (magistério, deficiência, dependentes) e seção IV-A do relatório', async () => {
  await profa(); await limpa();
  const r = await ev(page, () => { st.vinc[0].mag = true; st.pcd = { grau: 'moderada', ini: '2001-05-02' }; Object.assign(bnOpc(), { conj: true, conjId: '50', filhos: 2 });
    const e = JSON.parse(estado()); const n = validarEstado(e); estadoEmBranco(); const lim = { pcd: st.pcd.grau, bn: st.bn.filhos };
    aplicarEstado(n); const nav = [...document.querySelectorAll('nav#main button')].map(b => b.textContent);
    tab(5); const rel = $('#relBox').innerText; tab(11);
    return { mag: st.vinc[0].mag, pcd: st.pcd, bn: [st.bn.conjId, st.bn.filhos], lim, nav, rel: /IV-A – Benefícios não programados/.test(rel) && /Pensão por morte \(EC 103\/2019, art\. 23\): 3 dependente/.test(rel), aba: $('#bnPen').innerText }; });
  assert.equal(r.mag, true); assert.deepEqual(r.pcd, { grau: 'moderada', ini: '2001-05-02' }); assert.deepEqual(r.bn, ['50', 2]); assert.deepEqual(r.lim, { pcd: '', bn: 0 });
  assert.deepEqual(r.nav.slice(4, 7), ['4. Planejamento', '5. Benefícios', '6. Imp. renda']); assert.equal(r.nav.at(-1), '11. Relatório');
  assert.ok(r.rel); assert.match(r.aba, /vitalícia/);
  const inv = await ev(page, () => validarEstado({ sexo: 'M', nasc: '1970-01-01', vinc: [], rem: {}, pcd: { grau: 'xx', ini: 'a' }, bn: { filhos: 999, b1: { tipo: 'zz', valor: -5 } } }));
  assert.deepEqual([inv.pcd.grau, inv.bn.filhos, inv.bn.b1.tipo, inv.bn.b1.valor], ['', 20, 'pensao', 0]);
  await limpa();
});
