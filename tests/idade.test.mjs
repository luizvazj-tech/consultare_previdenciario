// Regressão: a idade na data estimada da aposentadoria (ex.: 60,7) não pode aparecer como se fosse a idade atual.
// Caso relatado: segurada nascida em 1982 exibida com "60,7 anos" no card da análise.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

const SEGURADA = { sexo: 'F', nasc: '1982-04-10', vinc: [{ ini: '2005-01-01', fim: '2026-11-30' }], rem: remPeriodo('2005-01', '2026-11', 3500) };

test('fmtIdade: anos e meses completos, sem casas decimais', async () => {
  const r = await ev(page, () => [fmtIdade(60.7), fmtIdade(62), fmtIdade(44.66), fmtIdade(1.09), fmtIdade(59.95), fmtIdade(null)]);
  assert.deepEqual(r, ['60 anos e 8 meses', '62 anos', '44 anos e 7 meses', '1 ano e 1 mês', '59 anos e 11 meses', '—']);
});

test('segurada nascida em 1982: idade atual e idade prevista na data estimada separadas e rotuladas', async () => {
  await carregar(page, SEGURADA);
  const r = await ev(page, () => { const res = resumoAtual(); const hoje = idadeAnos(st.nasc, HOJE); return { res, hoje, html: kpisRes(res), esp: [fmtIdade(hoje), fmtIdade(res.idade)] }; });
  assert.ok(r.hoje >= 44 && r.hoje < 46, 'idade atual coerente com nascimento em 1982');
  assert.ok(r.res.idade > 55, 'a idade da data estimada é a da aposentadoria, não a atual');
  assert.ok(Math.abs(r.res.idadeHoje - r.hoje) < 0.01);
  assert.match(r.html, new RegExp('Idade atual \\(na data da análise\\)</span><b>' + r.esp[0] + '</b>'));
  assert.match(r.html, new RegExp('Idade prevista na data estimada</span><b>' + r.esp[1] + '</b>'));
  assert.doesNotMatch(r.html, /Idade na data<|\d+,\d anos/, 'sem rótulo ambíguo nem idade decimal');
});

test('análise antiga sem idadeHoje continua exibindo a idade prevista', async () => {
  const h = await ev(page, () => kpisRes({ regra: 'Art. 15 EC 103 (pontos)', data: '2042-12-01', valor: 3000, idade: 60.7, t0: 8000, car: 200, media: 3000, nVinc: 1, inc: { alta: 0 } }));
  assert.match(h, /Idade prevista na data estimada<\/span><b>60 anos e 8 meses<\/b>/);
  assert.doesNotMatch(h, /Idade atual/);
});

test('quadros de regras, demonstrativo, KPIs e relatório rotulam a idade', async () => {
  await carregar(page, SEGURADA);
  await page.evaluate(() => { for (const t of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) { try { tab(t); } catch (e) { } } });
  const r = await ev(page, () => { const c = C(), sim = simular(c, { cat: 'ci20', base: baseS(), extras: false }); return { regras: htmlRegras(sim), corpo: document.body.innerText }; });
  assert.match(r.regras, /<th>Idade prevista na data estimada<\/th>/);
  assert.doesNotMatch(r.regras, /<td>\d+\.\d<\/td>/, 'sem idade decimal no quadro de regras');
  assert.doesNotMatch(r.corpo, /Idade hoje/);
  assert.doesNotMatch(r.corpo, /\(\d+,\d anos em /, 'relatório não mostra idade atual decimal');
  assert.deepEqual(A.erros, []);
});
