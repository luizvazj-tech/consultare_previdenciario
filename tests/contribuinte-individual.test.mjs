// Contribuinte individual × empregado: alíquota, base de cálculo, média e IR (conferência manual, valores de 2026).
// Lei 8.212/1991, art. 21, caput (CI e facultativo: 20% sobre o salário de contribuição) e art. 28, I, III, IV e § 5º;
// EC 103/2019, art. 28 e § 1º (empregado: alíquotas progressivas por faixa) e art. 26 (média dos salários de contribuição).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });
const perto = (a, b, tol = 0.01, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, obtido ${a}`);
// Segurado com histórico de empregado a R$ 3.000 (último salário do CNIS), para mostrar que o CI não herda essa base
const SEG = { sexo: 'M', nasc: '1972-03-10', vinc: [{ ini: '1995-01-01', fim: '2026-11-30' }], rem: remPeriodo('1995-01', '2026-11', 3000) };

test('alíquota por categoria: 20% linear no CI, progressiva no empregado, fixa sobre o mínimo nos planos reduzidos', async () => {
  const r = await ev(page, () => {
    const f = (cat, v) => CATS[cat].ali(CATS[cat].base === 'min' ? P.minimo : clampSC(v));
    return { ci3: f('ci20', 3000), emp3: f('emp', 3000), ci10: f('ci20', 10000), emp10: f('emp', 10000), ci1: f('ci20', 1000), fac20: f('fac20', 5000), ci11: f('ci11', 9000), mei: f('mei', 9000), fac5: f('fac5', 9000) };
  });
  perto(r.ci3, 600, 0.001, 'CI: 20% × 3.000');
  // empregado: 1.621 × 7,5% + (2.902,84 − 1.621) × 9% + (3.000 − 2.902,84) × 12% = 121,575 + 115,3656 + 11,6592
  perto(r.emp3, 248.60, 0.01, 'empregado: faixas progressivas');
  perto(r.ci10, 1695.11, 0.001, 'CI: base limitada ao teto (8.475,55 × 20%)');
  perto(r.emp10, 988.09, 0.01, 'empregado: contribuição máxima no teto');
  perto(r.ci1, 324.20, 0.001, 'CI: base elevada ao mínimo (1.621 × 20%)');
  perto(r.fac20, 1000, 0.001);
  perto(r.ci11, 178.31, 0.001, '11% × 1.621'); perto(r.mei, 81.05, 0.001, '5% × 1.621'); perto(r.fac5, 81.05, 0.001);
});

test('média: entra o salário de contribuição, não o valor recolhido; mesma base dá o mesmo benefício no CI e no empregado', async () => {
  await carregar(page, SEG);
  const r = await ev(page, () => {
    const o = c => { const s = simular(C(), { cat: c, base: 5000, extras: false }); const p = s.primeira;
      return { sc: s.fut[0].sc, custo: s.fut[0].custo, media: p.media, valor: p.valor, nF: p.nF, pasS: s.pas.soma, pasN: s.pas.n, custoTot: p.custo, data: p.off }; };
    return { ci: o('ci20'), emp: o('emp') };
  });
  assert.equal(r.ci.sc, 5000); assert.equal(r.emp.sc, 5000);
  perto(r.ci.custo, 1000, 0.001, 'CI recolhe 20% de 5.000');
  perto(r.emp.custo, 501.51, 0.01, 'empregado recolhe 501,51 sobre 5.000');
  // média = (soma corrigida do passado + nF × 5.000) / (n passado + nF)
  perto(r.ci.media, (r.ci.pasS + r.ci.nF * 5000) / (r.ci.pasN + r.ci.nF), 0.001, 'média do CI usa o salário de contribuição');
  perto(r.ci.media, r.emp.media, 0.001); perto(r.ci.valor, r.emp.valor, 0.001); assert.equal(r.ci.data, r.emp.data);
  perto(r.ci.custoTot, 1000 * r.ci.nF, 0.01, 'custo acumulado do CI');
  perto(r.emp.custoTot, 501.5144 * r.emp.nF, 0.05, 'custo acumulado do empregado');
});

test('planejamento CI: base padrão é o rendimento das premissas, não o salário de empregado do CNIS', async () => {
  await carregar(page, SEG);
  const r = await ev(page, () => { $('#R').value = '8000'; lerPlan(); st.cenSel.ci = -2; st.mod.ci = 'ci20';
    const pl = planoGrupo('ci'); const s = simular(C(), pl); const t = tribMod('ci20', pl);
    const plE = planoGrupo('emp'); const sE = simular(C(), plE);
    return { base: pl.base, sc: s.fut[0].sc, custo: s.fut[0].custo, contrib: t.contrib, ir: t.ir, liq: t.liquido, R: t.R, mediaCI: s.primeira.media, mediaE: sE.primeira.media, scE: sE.fut[0].sc };
  });
  assert.equal(r.base, 8000); assert.equal(r.sc, 8000); assert.equal(r.R, 8000);
  perto(r.custo, 1600, 0.001); perto(r.contrib, 1600, 0.001, '20% × 8.000');
  // IR: base = 8.000 − 1.600 = 6.400; 6.400 × 27,5% − 908,73 = 851,27; redutor zero acima de R$ 7.350
  perto(r.ir, 851.27, 0.01); perto(r.liq, 8000 - 1600 - 851.27, 0.01);
  assert.equal(r.scE, 3000, 'o empregado continua com o salário do CNIS');
  assert.ok(r.mediaCI > r.mediaE, 'média do CI reflete a remuneração de 8.000');
});

test('planejamento CI: rendimento acima do teto limita o salário de contribuição; IR sobre o rendimento integral', async () => {
  await carregar(page, SEG);
  const r = await ev(page, () => { $('#R').value = '12000'; lerPlan(); st.cenSel.ci = -2; st.mod.ci = 'ci20';
    const pl = planoGrupo('ci'); const t = tribMod('ci20', pl); return { base: pl.base, contrib: t.contrib, R: t.R, ir: t.ir }; });
  perto(r.base, 8475.55, 0.001); perto(r.contrib, 1695.11, 0.001); assert.equal(r.R, 12000);
  // base IR = 12.000 − 1.695,11 = 10.304,89 → 10.304,89 × 27,5% − 908,73 = 1.925,10
  perto(r.ir, 1925.11, 0.02);
});

test('planejamento CI com valor fixo: IR e contribuição usam a mesma remuneração', async () => {
  await carregar(page, SEG);
  const r = await ev(page, () => { $('#R').value = '8000'; lerPlan(); st.cenSel.ci = -1; st.baseFixa.ci = 4000; st.mod.ci = 'ci20';
    const pl = planoGrupo('ci'); const t = tribMod('ci20', pl); const aviso = avisoCI(pl, t); st.cenSel.ci = -2; return { contrib: t.contrib, R: t.R, ir: t.ir, aviso }; });
  perto(r.contrib, 800, 0.001); assert.equal(r.R, 4000);
  // base IR = 4.000 − 800 = 3.200 → 3.200 × 15% − 394,16 = 85,84; redutor (até 5.000) zera
  perto(r.ir, 0, 0.001);
  assert.match(r.aviso, /difere do rendimento bruto/);
});

test('painel CI explica 20% linear e compara com a progressiva do empregado', async () => {
  await carregar(page, SEG);
  const h = await ev(page, () => { $('#R').value = '8000'; lerPlan(); st.cenSel.ci = -2; st.mod.ci = 'ci20'; return painelGrupo('ci'); });
  assert.match(h, /20% = R\$\s1\.600,00/);
  // 1.621 × 7,5% + 1.281,84 × 9% + 1.451,43 × 12% + 3.645,73 × 14% = 921,51
  assert.match(h, /o empregado recolheria R\$\s921,51/);
  assert.match(h, /Rendimento bruto das premissas/);
});

test('estado salvo antigo (CI no cenário do CNIS) migra para o rendimento; estado novo é respeitado', async () => {
  const r = await ev(page, () => {
    const base = JSON.parse(estado()); const velho = { ...base, cenSel: { emp: 0, ci: 0, fac: -1 } }; delete velho.ciBase;
    aplicarSalvo(velho); const a = st.cenSel.ci;
    aplicarSalvo({ ...base, cenSel: { emp: 0, ci: 0, fac: -1 }, ciBase: 2 }); const b = st.cenSel.ci;
    aplicarSalvo({ ...base, cenSel: { emp: 0, ci: -2, fac: -1 }, ciBase: 2 }); const c = st.cenSel.ci;
    return { a, b, c };
  });
  assert.deepEqual(r, { a: -2, b: 0, c: -2 });
});
