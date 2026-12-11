// Correção monetária (11/12/2026): média limitada ao teto antes do coeficiente (art. 29, § 2º, Lei 8.213/1991), data-base única
// para salários passados, teto, mínimo e contribuições futuras, e memória de cálculo mês a mês no relatório.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });
const perto = (a, b, tol = 0.01, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, obtido ${a}`);

// Segurado que contribuiu pelo teto da época de 01/2006 até o último mês com índice: o teto de cada competência, corrigido,
// supera o teto nominal vigente, e a média corrigida fica acima de R$ 8.475,55. Com 68 anos e 20 anos de contribuição,
// já tem direito hoje (art. 18 da EC 103/2019), de modo que o teto da data de início é o nominal de 2026.
async function noTeto() {
  await carregar(page, { sexo: 'M', nasc: '1958-03-15', vinc: [{ ini: '2006-01-02', fim: '2026-10-31' }], presume: false });
  await ev(page, () => { for (let k = key(2006, 1); k <= kDB; k++) st.rem[k] = tetoEm(k); });
}

test('data-base: último índice carregado; teto e mínimo nominais até o reajuste e na data-base depois', async () => {
  const r = await ev(page, () => {
    let aj = 1; for (let k = kTAB; k <= kDB; k++) aj *= 1 + COR[k - key(INPC_START[0], INPC_START[1])] / 100;
    return { kDB, last: lastINPCkey, kTAB, kREAJ, AJ_DB, aj, t26: tetoK(key(2026, 12)), t27: tetoK(key(2027, 1)), m26: minK(key(2026, 12)), m27: minK(key(2030, 6)), P: { teto: P.teto, min: P.minimo },
      falta: dataBase().falta, esperadoFalta: Array.from({ length: Math.max(0, kHoje - 1 - kDB) }, (_, i) => kDB + 1 + i) };
  });
  assert.equal(r.kDB, r.last);
  assert.equal(r.kTAB, 2026 * 12, 'última tabela: 01/2026');
  assert.equal(r.kREAJ, 2027 * 12, 'próximo reajuste: 01/2027');
  perto(r.AJ_DB, r.aj, 1e-12, 'fator de 01/2026 até a data-base');
  assert.ok(r.AJ_DB > 1.03 && r.AJ_DB < 1.06, 'INPC de 01 a 10/2026 em torno de 4%: ' + r.AJ_DB);
  assert.equal(r.t26, r.P.teto); assert.equal(r.m26, r.P.min);
  perto(r.t27, r.P.teto * r.AJ_DB, 1e-9); perto(r.m27, r.P.min * r.AJ_DB, 1e-9);
  assert.deepEqual(r.falta, r.esperadoFalta, 'competências sem índice listadas de forma explícita');
});

test('competência sem índice carregado entra com fator 1', async () => {
  const r = await ev(page, () => [fatorINPC(kDB + 1), fatorINPC(kDB + 2), fatorINPC(kDB) > 1]);
  assert.deepEqual(r, [1, 1, true]);
});

test('média acima do teto é limitada ANTES do coeficiente, em todas as regras (art. 29, § 2º, Lei 8.213/1991)', async () => {
  await noTeto();
  const r = await ev(page, () => {
    const s = simular(C(), { cat: 'ci20', base: P.teto, extras: false });
    const out = [];
    for (const b of Object.values(s.rotas)) if (b.data && !b.da) out.push({ id: b.id, media: b.media, bruta: b.mediaBruta, lim: b.limTeto, teto: b.tetoB, min: minK(kDe(b.data)), coef: b.coef, fp: b.fp && b.fp.f, valor: b.valor });
    return { out, pasMedia: s.pas.soma / divisorMedia(s.pas.n, s.fil) };
  });
  assert.ok(r.pasMedia > 8475.55, 'média corrigida de quem pagou pelo teto supera o teto vigente: ' + r.pasMedia);
  assert.ok(r.out.length > 0, 'há regras alcançáveis');
  assert.ok(r.out.some(b => b.lim), 'ao menos uma regra com a média limitada ao teto');
  for (const b of r.out) {
    assert.ok(b.media <= b.teto + 1e-6, `${b.id}: média ${b.media} ≤ teto ${b.teto}`);
    assert.ok(b.bruta >= b.media - 1e-6, `${b.id}: média apurada preservada`);
    if (b.bruta > b.teto + 0.01) assert.equal(b.lim, true, b.id);
    const esperado = b.fp ? b.media * b.fp : b.media * (b.coef ?? 100) / 100;
    perto(b.valor, Math.min(Math.max(esperado, b.min), b.teto), 0.01, b.id);
  }
  const cf = r.out.find(b => b.coef && b.coef < 100 && !b.fp);
  if (cf) assert.ok(cf.valor < cf.teto * cf.coef / 100 + 0.01, 'coeficiente aplicado sobre a média já limitada');
});

test('média abaixo do teto não é alterada', async () => {
  await carregar(page, { sexo: 'F', nasc: '1968-05-10', vinc: [{ ini: '1990-01-01', fim: '2026-10-31' }], rem: remPeriodo('1994-07', '2026-10', 2000) });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 3000, extras: false }); return Object.values(s.rotas).filter(b => b.data && !b.da).map(b => [b.media, b.mediaBruta, b.limTeto]); });
  assert.ok(r.length > 0);
  for (const [m, b, l] of r) { assert.equal(m, b); assert.equal(l, false); }
});

test('contribuições futuras: teto e mínimo da competência na data-base; base no teto acompanha o teto', async () => {
  await carregar(page, { sexo: 'M', nasc: '1975-01-20', vinc: [{ ini: '2000-01-01', fim: '2026-10-31' }], rem: remPeriodo('2000-01', '2026-10', 4000) });
  const r = await ev(page, () => {
    const iJan = key(2028, 1) - kHoje, iAtual = 0;
    const t = simular(C(), { cat: 'ci20', base: P.teto, extras: false }), acima = simular(C(), { cat: 'ci20', base: 20000, extras: false });
    const mei = simular(C(), { cat: 'mei', extras: false }), fixo = simular(C(), { cat: 'ci20', base: 5000, extras: false });
    return { kHoje, kREAJ, t0: t.fut[iAtual].sc, tJ: t.fut[iJan].sc, aJ: acima.fut[iJan].sc, mJ: mei.fut[iJan].sc, mC: mei.fut[iJan].custo, fJ: fixo.fut[iJan].sc,
      tetoJ: tetoK(key(2028, 1)), minJ: minK(key(2028, 1)), t0e: tetoK(kHoje) };
  });
  assert.equal(r.t0, r.t0e);
  perto(r.tJ, r.tetoJ, 1e-9, 'base no teto acompanha o teto em 2028');
  perto(r.aJ, r.tetoJ, 1e-9, 'base acima do teto limitada ao teto de 2028');
  perto(r.mJ, r.minJ, 1e-9, 'MEI sobre o mínimo de 2028 na data-base');
  perto(r.mC, 0.05 * r.minJ, 1e-9, 'custo do MEI sobre o mínimo da competência');
  assert.equal(r.fJ, 5000, 'base fixa intermediária permanece em R$ de hoje');
});

test('benefícios não programados: salário de benefício limitado ao teto', async () => {
  await noTeto();
  const r = await ev(page, () => { const n = naoProgramados(C()); return { SB: n.SB, SBb: n.SBb, teto: P.teto, perm: n.permBase }; });
  assert.ok(r.SBb > r.teto); assert.equal(r.SB, r.teto); assert.ok(r.perm <= r.teto + 1e-9);
});

test('relatório e Apuração: data-base e memória de cálculo com competência, valor, teto, índice e fator', async () => {
  await noTeto();
  await ev(page, () => { st.rem[key(1994, 7)] = 582.86; st.rem[key(1996, 5)] = 99999; });
  const rel = await ev(page, () => { tab(5); return document.getElementById('relBox').innerText; });
  assert.match(rel, /Memória de cálculo da atualização monetária/);
  assert.match(rel, /Data-base da atualização: \d{2}\/\d{4}/);
  assert.match(rel, /Competência\s+Remuneração\s+Teto da competência\s+Valor considerado\s+Índice\s+Fator\s+Valor atualizado/);
  assert.match(rel, /07\/1994\s+R\$\s?582,86\s+R\$\s?582,86\s+R\$\s?582,86\s+IPC-r\s+\d+,\d{6}/);
  assert.match(rel, /05\/1996\s+R\$\s?99\.999,00\s+R\$\s?957,56\s+R\$\s?957,56 \(teto\)\s+IGP-DI/);
  assert.match(rel, /Média limitada ao teto vigente/);
  assert.match(rel, /art\. 29, § 2º, Lei 8\.213\/1991/);
  assert.ok(!/NaN|undefined|Infinity/.test(rel), 'sem NaN/undefined');
  const ap = await ev(page, () => { tab(2); const h = document.getElementById('chHist').innerHTML; return { h, k: document.getElementById('kpis').innerText }; });
  assert.match(ap.h, /Teto da época corrigido/);
  assert.match(ap.h, /<details class="?memCor/);
  assert.match(ap.k, /limitada ao teto/);
  assert.match(ap.k, /Data-base da atualização/);
  assert.deepEqual(A.erros, []);
});
