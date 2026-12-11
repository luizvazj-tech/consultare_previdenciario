// Segurado sem carência suficiente: aviso, qualidade de segurado (art. 15 da Lei 8.213/1991) e estratégia por categoria.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

const SEM_CARENCIA = { sexo: 'F', nasc: '1968-03-01', vinc: [{ ini: '2010-01-01', fim: '2011-12-31' }], rem: remPeriodo('2010-01', '2011-12', 1500) };
const QUASE = { sexo: 'M', nasc: '1960-06-01', vinc: [{ ini: '2010-01-01', fim: '2024-02-28' }], rem: remPeriodo('2010-01', '2024-02', 2500) };
const CUMPRIDA = { sexo: 'M', nasc: '1970-05-10', vinc: [{ ini: '2000-01-01', fim: '2020-12-31' }], rem: remPeriodo('2000-01', '2020-12', 3000) };
const ATIVO = { sexo: 'M', nasc: '1980-06-01', vinc: [{ ini: '2022-01-01', fim: '2030-12-31' }], rem: remPeriodo('2022-01', '2026-11', 3000) };

const caixa = () => ev(page, () => { st.carOpc = { fac: false, desemp: false, rural: 0 }; tab(2); return { html: $('#carBox').innerHTML, txt: $('#carBox').innerText }; });

test('sem carência: aviso destacado com contagem, quanto falta e competência em que se cumpre', async () => {
  await carregar(page, SEM_CARENCIA);
  const r = await caixa();
  assert.match(r.txt, /Carência insuficiente: 24 de 180 contribuições/);
  assert.match(r.txt, /Faltam 156 contribuições mensais/);
  assert.match(r.txt, /art\. 25, II, da Lei 8\.213\/1991/);
  const e = await ev(page, () => { const e = estrategiaCarencia(C()); return { falta: e.falta, ks: e.linhas.map(x => x.kC), cats: e.linhas.map(x => x.cat), kHoje }; });
  assert.equal(e.falta, 156);
  assert.deepEqual(e.cats, ['emp', 'ci20', 'ci11', 'mei', 'fac20', 'fac11', 'fac5']);
  assert.ok(e.ks.every(k => k === e.kHoje + 155), 'todas as categorias completam a 180ª contribuição no mesmo mês');
  assert.match(r.txt, /BPC\/LOAS/);
  assert.match(r.txt, /Não é aposentadoria/);
  assert.match(r.txt, /art\. 48, § 3º/);
  assert.match(r.txt, /art\. 21, § 3º/);
  assert.match(r.html, /acao\(this,\(\)=&gt;tab\(6\)/, 'aponta a aba Inconsistências');
  assert.match(r.html, /acao\(this,\(\)=&gt;tab\(10\)/, 'aponta a aba Peças');
});

test('sem carência: plano de menor custo destacado e custo proporcional à alíquota', async () => {
  await carregar(page, SEM_CARENCIA);
  const r = await ev(page, () => { const e = estrategiaCarencia(C()); return { ...Object.fromEntries(e.linhas.map(x => [x.cat, x.custo])), aj: AJ_DB }; });
  // mínimo de hoje até o reajuste anual e, depois, o mínimo na data-base dos salários (mínimo × INPC de 01/2026 até a data-base)
  assert.ok(r.mei >= 156 * 0.05 * 1621 - 1 && r.mei <= 156 * 0.05 * 1621 * r.aj + 1, 'MEI: ' + r.mei);
  assert.ok(Math.abs(r.ci11 / r.mei - 11 / 5) < 1e-9, 'custo proporcional à alíquota');
  assert.ok(r.mei < r.ci11 && r.ci11 < r.ci20);
  const h = (await caixa()).html;
  assert.match(h, /<tr class="carMelhor"><td>MEI/);
});

test('perda da qualidade de segurado: prazo de 12 meses e data do art. 15, § 4º', async () => {
  await carregar(page, SEM_CARENCIA);
  const q = await ev(page, () => { const q = qualidadeSegurado(C(), { fac: false, desemp: false }); return { u: mmaa(q.u), meses: q.meses, perda: fd(q.perda), perdida: q.perdida }; });
  assert.deepEqual(q, { u: '12/2011', meses: 12, perda: '16/02/2013', perdida: true });
  const r = await caixa();
  assert.match(r.txt, /qualidade de segurado foi perdida em 16\/02\/2013/);
  assert.match(r.txt, /art\. 3º, § 1º, da Lei 10\.666\/2003/);
  assert.match(r.txt, /art\. 27-A da Lei 8\.213\/1991/);
  assert.match(r.txt, /revogado pela Lei 13\.457\/2017/);
});

test('mais de 120 contribuições sem perda: 24 meses (§ 1º); facultativo: 6 meses (VI); desemprego: + 12 meses (§ 2º)', async () => {
  await carregar(page, QUASE);
  const q = await ev(page, () => [{ fac: false, desemp: false }, { fac: true, desemp: false }, { fac: false, desemp: true }].map(o => { const q = qualidadeSegurado(C(), o); return [q.meses, fd(q.perda)]; }));
  assert.deepEqual(q, [[24, '16/04/2026'], [6, '16/10/2024'], [36, '16/04/2027']]);
});

test('quase na carência: aviso específico e orientação de verificar o CNIS antes de recolher', async () => {
  await carregar(page, QUASE);
  const r = await caixa();
  assert.match(r.txt, /Quase na carência: 170 de 180/);
  assert.match(r.txt, /Faltam 10 contribuições mensais/);
  assert.match(r.txt, /verificar se o CNIS omite competências/);
  assert.match(r.html, /class="carAlerta quase"/);
});

test('competências abaixo do mínimo após 11/2019 aparecem como recuperáveis pela complementação', async () => {
  await carregar(page, { ...QUASE, vinc: [{ ini: '2009-01-01', fim: '2024-02-28' }], rem: remPeriodo('2020-01', '2020-12', 500, remPeriodo('2009-01', '2024-02', 2500)) });
  assert.match((await caixa()).txt, /Quase na carência: 170 de 180/);
  const r = await caixa();
  assert.match(r.txt, /12 competências desde 11\/2019 com remuneração abaixo do mínimo/);
  assert.match(r.txt, /o que bastaria para cumpri-la/);
});

test('carência cumprida: nenhum aviso; empregado ativo que cumpre antes da idade: quadro recolhido', async () => {
  await carregar(page, CUMPRIDA);
  assert.equal((await caixa()).html, '');
  await carregar(page, ATIVO);
  const r = await caixa();
  assert.match(r.html, /<details><summary><b>Carência: \d+ de 180 contribuições<\/b>/);
  assert.match(r.txt, /antes da idade mínima/);
  const rel = await ev(page, () => htmlCarencia(C(), 'rel'));
  assert.equal(rel, '', 'relatório omite quando a carência não é decisiva');
});

test('tempo rural informado: carência somada e data estimada da híbrida', async () => {
  await carregar(page, SEM_CARENCIA);
  const t = await ev(page, () => { tab(2); setCarOpc('rural', 96); return $('#carBox').innerText; });
  assert.match(t, /Com 96 meses rurais comprovados, faltariam 60 contribuições/);
  assert.match(t, /data estimada da aposentadoria híbrida/);
  assert.match(t, /STJ, Tema 1\.007\) \*\*/);
  const salvo = await ev(page, () => JSON.parse(estado()).carOpc);
  assert.deepEqual(salvo, { fac: false, desemp: false, rural: 96 });
  const n = await ev(page, () => validarEstado({ vinc: [], carOpc: { rural: -5, fac: 1 } }).carOpc);
  assert.deepEqual(n, { fac: true, desemp: false, rural: 0 });
});

test('planejamento e relatório trazem a análise de carência; sem erros de página', async () => {
  await carregar(page, SEM_CARENCIA);
  const r = await ev(page, () => { st.carOpc = { fac: false, desemp: false, rural: 0 }; tab(3); const p = $('#carBoxP').innerText; tab(5); return { p, rel: $('#relBox').innerText }; });
  assert.match(r.p, /Carência insuficiente: 24 de 180/);
  assert.match(r.rel, /I-A – Carência, qualidade de segurado e estratégia/);
  assert.doesNotMatch(r.rel, /Ver inconsistências do CNIS/, 'sem botões no relatório');
  assert.deepEqual(A.erros, []);
});

test('o motor de cálculo não muda: carência e datas do art. 18 iguais às da simulação', async () => {
  await carregar(page, SEM_CARENCIA);
  const r = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 1621, extras: false }); return { car0: s.car0, d: fd(s.rotas.art18.data) }; });
  assert.equal(r.car0, 24);
  assert.ok(r.d !== '—');
});
