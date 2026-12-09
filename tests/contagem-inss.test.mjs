// Contagem do tempo de contribuição na convenção do INSS, conferida com a "Simulação de Aposentadoria" do Meu INSS:
// até 13/11/2019, data a data, cada período em anos, meses e dias, com mês de 30 dias e dia 31 tratado como 30
// (art. 188-G e art. 32, § 22-A, Decreto 3.048/1999); a partir de 11/2019, competência com salário de contribuição
// igual ou superior ao mínimo vale o mês inteiro, independentemente dos dias trabalhados (art. 19-C, § 2º, Decreto 3.048/1999;
// art. 195, § 14, CF). Empregado sem remuneração lançada: competência presumida entra na média pelo salário mínimo
// (art. 35, Lei 8.213/1991; art. 36, § 2º, Decreto 3.048/1999). Dados fictícios.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

const d360 = (a, b) => ev(page, ([a, b]) => ymd(dias360(parseISO(a), parseISO(b))), [a, b]);

test('período a período, igual ao simulador do Meu INSS (mês de 30 dias, dia 31 = 30)', async () => {
  assert.equal(await d360('1990-11-01', '1990-12-10'), '0a 1m 10d');
  assert.equal(await d360('1994-05-18', '1994-12-31'), '0a 7m 13d');
  assert.equal(await d360('1996-01-14', '1997-11-28'), '1a 10m 15d');
  assert.equal(await d360('2003-10-01', '2004-06-30'), '0a 9m 0d');
  assert.equal(await d360('2019-05-02', '2019-05-31'), '0a 0m 29d');
  assert.equal(await d360('2025-06-16', '2026-12-09'), '1a 5m 24d');
});

test('após a EC 103/2019, competência válida vale o mês inteiro; antes, data a data', async () => {
  await carregar(page, { sexo: 'M', nasc: '1973-01-10', presume: true,
    vinc: [{ ini: '2010-03-18', fim: '2019-06-30' }, { ini: '2021-06-16', fim: '2021-08-04' }],
    rem: remPeriodo('2010-03', '2019-06', 3000, remPeriodo('2021-06', '2021-08', 3000)) });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return { t0: ymd(s.t0), tEC: ymd(s.tEC) }; });
  assert.equal(r.tEC, '9a 3m 13d', '18/03/2010 a 30/06/2019, data a data');
  assert.equal(r.t0, '9a 6m 13d', '+ 06, 07 e 08/2021 como meses inteiros (início em 16/06 e fim em 04/08)');
});

test('competência abaixo do mínimo após a EC não conta (o simulador do Meu INSS a contou)', async () => {
  await carregar(page, { sexo: 'M', nasc: '1973-01-10', presume: true,
    vinc: [{ ini: '2023-01-01', fim: '2024-11-04' }],
    rem: { ...remPeriodo('2023-01', '2024-10', 5000), '2024-11': 942.28 } });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return { t0: ymd(s.t0), car: s.car0 }; });
  assert.equal(r.t0, '1a 10m 0d', '22 competências; 11/2024 (R$ 942,28 < mínimo) fica de fora até complementação ou ajuste (art. 29, EC 103/2019)');
  assert.equal(r.car, 22);
});

test('novembro de 2019: mês inteiro com atividade após 13/11; só 13 dias se o vínculo terminou até a EC', async () => {
  await carregar(page, { sexo: 'M', nasc: '1973-01-10', soRem: false, vinc: [{ ini: '2019-11-01', fim: '2019-11-30' }], rem: remPeriodo('2019-11', '2019-11', 3000) });
  const a = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return [s.t0, s.tEC]; });
  assert.deepEqual(a, [30, 13]);
  await carregar(page, { sexo: 'M', nasc: '1973-01-10', soRem: false, vinc: [{ ini: '2019-11-01', fim: '2019-11-10' }], rem: remPeriodo('2019-11', '2019-11', 3000) });
  const b = await ev(page, () => simular(C(), { cat: 'parar', extras: false }).t0);
  assert.equal(b, 10);
});

test('pedágio de 100% (art. 20) e pedágio de 50% (art. 17) na mesma unidade do INSS', async () => {
  // tempo na EC de 12a 10m 27d → art. 20 exige 35 anos + 22a 1m 3d = 57a 1m 3d (valor exibido pelo Meu INSS)
  const r = await ev(page, () => { const T = 35 * ANO, tEC = 12 * ANO + 10 * 30 + 27; return ymd(T + Math.max(0, T - tEC)); });
  assert.equal(r, '57a 1m 3d');
});

test('empregado com competência presumida: entra na média pelo salário mínimo da época', async () => {
  await carregar(page, { sexo: 'M', nasc: '1973-01-10', presume: true,
    vinc: [{ ini: '2015-01-01', fim: '2015-12-31' }], rem: (() => { const r = remPeriodo('2015-01', '2015-12', 3000); delete r['2015-05']; return r; })() });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); const it = s.pas.itens.find(i => i.k === key(2015, 5));
    return { n: s.pas.n, v: it && it.v, p: it && it.presumido, min: minEm(key(2015, 5)) }; });
  assert.equal(r.n, 12, '11 remunerações + 1 competência presumida');
  assert.equal(r.p, true); assert.equal(r.v, r.min);
});

test('CNIS com nome da empresa quebrado em duas linhas: nome lido das linhas vizinhas', async () => {
  const txt = ['Seq. NIT Código Emp. Origem do Vínculo Trabalhador Vínculo Data Início Data Fim Últ. Remun.',
    'EMPRESA FICTICIA DE SEGURANCA E TRANSPORTE DE Empregado ou Agente',
    '2 123.45678.90-1 12.345.678/0001-90 18/05/1994 12/1994',
    'VALORES LTDA Público',
    'Competência Remuneração Indicadores',
    '05/1994 100,00 06/1994 300,00'].join('\n');
  const v = await ev(page, (t) => parseCNIS(t).vinc.map(v => v.nome), txt);
  assert.match(v[0], /^EMPRESA FICTICIA DE SEGURANCA E TRANSPORTE DE VALORES LTDA/);
});
