// Fase 1 dos textos de referência (09/12/2026): índices legais de correção por período, divisor mínimo de 108 e teto de 08/2006.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });
const perto = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, obtido ${a}`);

test('índice por período: IPC-r até 06/1995, INPC até 04/1996, IGP-DI de 05/1996 a 02/2004, INPC depois', async () => {
  const r = await ev(page, () => [[1994, 7], [1995, 6], [1995, 7], [1996, 4], [1996, 5], [2004, 2], [2004, 3], [2026, 1]].map(([y, m]) => indiceCorrecao(key(y, m))));
  assert.deepEqual(r, ['IPC-r', 'IPC-r', 'INPC', 'INPC', 'IGP-DI', 'IGP-DI', 'INPC', 'INPC']);
});

test('fator de correção encadeia IGP-DI (BCB SGS 190) de 05/1996 a 02/2004 e INPC depois (Lei 9.711/1998, art. 10; Lei 8.213/1991, art. 29-B)', async () => {
  const r = await ev(page, () => {
    let g = 1; for (const v of IGPDI) g *= 1 + v / 100;
    const iMar04 = key(2004, 3) - key(INPC_START[0], INPC_START[1]);
    let n = 1; for (let i = iMar04; i < INPC.length; i++) n *= 1 + INPC[i] / 100;
    let p = 1; for (const v of IPCR) p *= 1 + v / 100;
    const i795 = key(1995, 7) - key(INPC_START[0], INPC_START[1]);
    let q = 1; for (let i = i795; i < i795 + 10; i++) q *= 1 + INPC[i] / 100;
    return { f96: fatorINPC(key(1996, 5)), f04: fatorINPC(key(2004, 3)), f94: fatorINPC(key(1994, 7)), g, n, p, q };
  });
  perto(r.f04, r.n, 1e-9, '03/2004 só INPC');
  perto(r.f96, r.g * r.n, 1e-9, '05/1996 = IGP-DI até 02/2004 × INPC depois');
  perto(r.f94, r.p * r.q * r.g * r.n, 1e-9, '07/1994 = IPC-r × INPC × IGP-DI × INPC');
  perto(r.g, 2.329026, 1e-5, 'IGP-DI acumulado 05/1996–02/2004');
});

test('teto de 08/2006 = R$ 2.801,82', async () => {
  const r = await ev(page, () => [tetoEm(key(2006, 7)), tetoEm(key(2006, 8)), tetoEm(key(2007, 4))]);
  assert.deepEqual(r, [2801.56, 2801.82, 2894.28]);
});

test('divisor mínimo de 108 só para o filiado até 07/1994 (art. 135-A da Lei 8.213/1991)', async () => {
  const r = await ev(page, () => ({ a: divisorMedia(96, D(1990, 3, 1)), b: divisorMedia(96, D(1994, 8, 1)), c: divisorMedia(150, D(1990, 3, 1)), d: divisorMedia(96, null) }));
  assert.deepEqual(r, { a: 108, b: 96, c: 150, d: 96 });
});

// Exemplo do artigo da Ingrácio Advocacia: 96 competências somando R$ 145.000,00 → média R$ 1.342,59 com divisor 108.
test('média com divisor 108: soma/108 para filiado em 1975 e soma/n para filiado em 1995', async () => {
  const base = { sexo: 'M', nasc: '1958-01-10', soRem: false };
  const rem = remPeriodo('2015-01', '2022-12', 2500);
  await carregar(page, { ...base, vinc: [{ ini: '1975-01-01', fim: '1989-12-31' }, { ini: '2015-01-01', fim: '2022-12-31' }], rem });
  const a = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); const p = s.primeira; return { n: p.nMedia, div: p.divisor, media: p.media, soma: s.pas.soma }; });
  assert.equal(a.div, 108); assert.ok(a.n < 108);
  perto(a.media, a.soma / 108, 0.01);
  await carregar(page, { ...base, vinc: [{ ini: '1995-01-01', fim: '2009-12-31', tc: true }, { ini: '2015-01-01', fim: '2022-12-31' }], rem: { ...remPeriodo('1995-01', '1995-12', 900), ...rem } });
  const b = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); const p = s.primeira; return { n: p.nMedia, div: p.divisor, media: p.media, soma: s.pas.soma }; });
  assert.equal(b.div, b.n);
  perto(b.media, b.soma / b.n, 0.01);
  perto(145000 / 108, 1342.59, 0.005, 'exemplo Ingrácio');
});
