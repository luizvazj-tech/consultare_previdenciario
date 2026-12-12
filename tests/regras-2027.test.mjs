// Regras de transição na virada de 2026 para 2027 (EC 103/2019, arts. 15 a 20), conferidas com o texto constitucional
// e com a notícia do INSS "INSS 2027: conheça as novas regras para se aposentar" (gov.br, 26/11/2026).
// A data de hoje é fixada em 09/12/2026 para que o teste não dependa do relógio.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar } from './helpers.mjs';

const HOJE_FIXO = s => s.replace('const _hj=new Date();', 'const _hj=new Date(2026,11,9,12);');
let A, page;
before(async () => { A = await abrir({ transformar: HOJE_FIXO }); page = A.page; });
after(async () => { await A.fim(); });

test('a data de hoje está fixada em 09/12/2026', async () => {
  assert.equal(await ev(page, () => iso(HOJE)), '2026-12-09');
});

test('parâmetros de 2026 e de 2027: pontos (art. 15, § 1º) e idade progressiva (art. 16, § 1º)', async () => {
  const r = await ev(page, () => { const h = REGRAS('M'), m = REGRAS('F');
    return { h26: [h.pontos(2026), h.idade16(2026)], h27: [h.pontos(2027), h.idade16(2027)], h28: h.pontos(2028),
      m26: [m.pontos(2026), m.idade16(2026)], m27: [m.pontos(2027), m.idade16(2027)], m31: m.idade16(2031), m33: m.pontos(2033), m32: m.pontos(2032) }; });
  assert.deepEqual(r.h26, [103, 64.5]); assert.deepEqual(r.h27, [104, 65]); assert.equal(r.h28, 105);
  assert.deepEqual(r.m26, [93, 59.5]); assert.deepEqual(r.m27, [94, 60]);
  assert.equal(r.m31, 62, 'mulher chega a 62 anos em 2031'); assert.equal(r.m32, 99); assert.equal(r.m33, 100, 'mulher chega a 100 pontos em 2033');
});

test('requisitos fixos: tempo, pedágios (arts. 17 e 20), idade (art. 18) e regra permanente (art. 19)', async () => {
  const r = await ev(page, () => { const h = REGRAS('M'), m = REGRAS('F');
    return [h.tempo, m.tempo, h.tempoPed, m.tempoPed, h.idade20, m.idade20, h.idade18, m.idade18, h.idade19, m.idade19, h.tempo19, m.tempo19]; });
  assert.deepEqual(r, [35, 30, 33, 28, 60, 57, 65, 62, 65, 62, 20, 15]);
});

// Homem filiado antes da EC, com 38 anos de contribuição hoje e contribuindo; pontos = idade + tempo.
async function pontosEm(gapDias) {
  const d = await ev(page, (gap) => { const tt = 38 * 365; const ini = new Date(+HOJE - tt * 864e5);
    // idade tal que idade + tempo fique "gap" dias de pontuação abaixo de 103 hoje (cada dia soma 2 dias de pontos)
    const alvo = 103 - 38 - gap / 365; const nasc = new Date(+HOJE - alvo * 365.2425 * 864e5);
    return { ini: iso(ini), fim: iso(new Date(+HOJE - 864e5)), nasc: iso(nasc) }; }, gapDias);
  await carregar(page, { sexo: 'M', nasc: d.nasc, vinc: [{ ini: d.ini, fim: d.fim }], rem: {}, soRem: false, presume: true });
  return ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 3000, extras: false }), r = s.rotas.art15;
    const pts = o => idadeAnos(st.nasc, new Date(+HOJE + o * 864e5)) + s.tt[o] / 365;
    return { data: iso(r.data), ano: r.data.getUTCFullYear(), pts: pts(r.off), antes: pts(r.off - 1) }; });
}

test('pontos completados até 31/12/2026: exige 103 (direito adquirido pelas regras de 2026)', async () => {
  const r = await pontosEm(20);
  assert.equal(r.ano, 2026, 'concedido em ' + r.data);
  assert.ok(r.pts >= 103 && r.antes < 103);
});

test('pontos que só se completariam em 2027: passa a exigir 104', async () => {
  const r = await pontosEm(80);
  assert.equal(r.ano, 2027, 'concedido em ' + r.data);
  assert.ok(r.pts >= 104 && r.antes < 104, `pontos na data ${r.pts}`);
});

test('mulher filiada antes da EC: idade mínima de 59,5 anos em 2026 e 60 anos em 2027 (art. 16)', async () => {
  // 30 anos de contribuição já cumpridos; completa 59 anos e 6 meses em 15/01/2027, quando a exigência já é de 60 anos
  await carregar(page, { sexo: 'F', nasc: '1967-07-15', vinc: [{ ini: '1990-01-01', fim: '2026-12-08' }], rem: {}, soRem: false, presume: true });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 3000, extras: false }); return iso(s.rotas.art16.data); });
  assert.equal(r, '2027-07-15');
  await carregar(page, { sexo: 'F', nasc: '1967-06-15', vinc: [{ ini: '1990-01-01', fim: '2026-12-08' }], rem: {}, soRem: false, presume: true });
  const r2 = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 3000, extras: false }); return iso(s.rotas.art16.data); });
  assert.equal(r2, '2026-12-15', '59 anos e 6 meses completados em dezembro de 2026 bastam');
});
