// Fase 2: direito adquirido até 13/11/2019 (art. 3º da EC 103/2019) pelas regras anteriores à emenda.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });
const perto = (a, b, tol = 0.01, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, obtido ${a}`);
const rodar = () => ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); const r = s.rotas;
  return { da: { ...s.da, fp: s.da.fp.f }, tc: r.daTC, id: r.daId, q: quadro(C(), s).filter(x => x.id.startsWith('da')).map(x => ({ id: x.id, av: x.av })) }; });

test('tábua IBGE 2017 vigente em 13/11/2019 (expectativa aos 60 anos: 22,4)', async () => {
  const r = await ev(page, () => [tabuaEm(D(2019, 11, 13)).nome, sobrevida(60, D(2019, 11, 13)), tabuaEm(HOJE).nome]);
  assert.equal(r[0], 'IBGE 2017'); assert.equal(r[1], 22.4); assert.notEqual(r[2], 'IBGE 2017');
});

test('tempo de contribuição com pontos (96 em 2019): fator afastado, média dos 80% maiores (art. 29-C)', async () => {
  await carregar(page, { sexo: 'M', nasc: '1961-01-10', vinc: [{ ini: '1981-01-01', fim: '2019-12-31' }], rem: remPeriodo('1994-07', '2019-12', 2000) });
  const r = await rodar();
  assert.ok(r.da.tc.ok); assert.ok(r.da.pontos >= 96); assert.ok(r.da.tc.semFator, 'fator < 1 afastado');
  assert.equal(r.da.nTop, Math.ceil(r.da.n * 0.8));
  perto(r.tc.valor, Math.min(r.da.media, r.da.tetoDA)); assert.ok(r.tc.data, 'requerível desde já');
  assert.equal(r.q.find(x => x.id === 'daTC').av !== 'Requisitos não cumpridos até 13/11/2019', true);
});

test('tempo de contribuição sem os pontos: aplica o fator previdenciário (art. 29, I, Lei 8.213/1991)', async () => {
  await carregar(page, { sexo: 'M', nasc: '1966-01-10', vinc: [{ ini: '1983-01-01', fim: '2019-12-31' }], rem: remPeriodo('1994-07', '2019-12', 3000) });
  const r = await rodar();
  assert.ok(r.da.tc.ok); assert.ok(r.da.pontos < 96); assert.ok(r.da.fp < 1);
  perto(r.tc.valor, Math.max(1621, Math.min(r.da.media * r.da.fp, r.da.tetoDA)));
});

test('idade (mulher, 60 anos): 70% + 1% por grupo de 12 contribuições (art. 50, Lei 8.213/1991)', async () => {
  await carregar(page, { sexo: 'F', nasc: '1958-06-01', vinc: [{ ini: '2000-01-01', fim: '2019-10-31' }], rem: remPeriodo('2000-01', '2019-10', 2500) });
  const r = await rodar();
  assert.ok(r.da.id.ok); assert.equal(r.da.car, 238); assert.equal(r.da.id.coef, 70 + 19);
  assert.ok(!r.da.tc.ok, 'sem 30 anos não há tempo de contribuição');
  const base = Math.min(r.da.media * Math.max(1, r.da.fp), r.da.tetoDA);
  perto(r.id.valor, Math.max(1621, base * 0.89));
  assert.equal(r.q.find(x => x.id === 'daTC').av, 'Requisitos não cumpridos até 13/11/2019');
});

test('divisor mínimo de 60% do período desde 07/1994 para filiado antes de 29/11/1999 (art. 3º, § 2º, Lei 9.876/1999)', async () => {
  // 100 contribuições após 07/1994 e carência completada com período anterior (presumido)
  await carregar(page, { sexo: 'M', nasc: '1950-01-10', vinc: [{ ini: '1980-01-01', fim: '1994-06-30' }, { ini: '2011-07-01', fim: '2019-10-31' }], rem: remPeriodo('2011-07', '2019-10', 2000) });
  const r = await rodar();
  assert.equal(r.da.n, 100); assert.equal(r.da.nTop, 80); assert.equal(r.da.periodo, 304);
  assert.equal(r.da.div, 100, 'max(80, min(183, 100))'); assert.ok(r.da.id.ok);
});

test('sem requisitos em 13/11/2019 não há rota de direito adquirido', async () => {
  await carregar(page, { sexo: 'F', nasc: '1975-03-10', vinc: [{ ini: '2000-01-01', fim: '2026-10-31' }], rem: remPeriodo('2000-01', '2026-10', 2500) });
  const r = await rodar();
  assert.ok(!r.da.tc.ok && !r.da.id.ok); assert.equal(r.tc.data, null); assert.equal(r.id.data, null);
});
