// Extrato com benefício (pensão por morte) listado no CNIS com "Remunerações": a renda mensal do benefício não é
// salário de contribuição e não pode somar-se aos recolhimentos do facultativo/contribuinte individual (art. 28,
// Lei 8.212/1991; arts. 29, § 5º, 32 e 55, II, Lei 8.213/1991). Recolhimentos no plano simplificado (LC 123/2006)
// não contam como tempo de contribuição sem complementação (art. 55, § 4º, Lei 8.213/1991; art. 21, §§ 2º e 3º, Lei 8.212/1991).
// Dados fictícios, com o mesmo leiaute do extrato que originou o relato (segurada facultativa com última contribuição
// de R$ 448,51 sobre R$ 2.242,55 e pensão de R$ 7.808,55 listada no mesmo período).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

const ks = (de, ate) => { const [y0, m0] = de.split('-').map(Number), [y1, m1] = ate.split('-').map(Number); const o = [];
  for (let k = y0 * 12 + m0 - 1; k <= y1 * 12 + m1 - 1; k++) o.push(String(k % 12 + 1).padStart(2, '0') + '/' + Math.floor(k / 12)); return o; };
const em3 = (cs) => { const o = []; for (let i = 0; i < cs.length; i += 3) o.push('   ' + cs.slice(i, i + 3).join('   ')); return o; };
const NIT = '123.45678.90-1';
const TXT = [
  `1 ${NIT} 12.345.678/0001-90 EMPRESA ALFA LTDA Empregado ou Agente Público 01/03/2000 31/12/2009 12/2009`,
  'Competência Remuneração Indicadores',
  ...em3(ks('2000-03', '2009-12').map(c => c + ' 1.500,00')),
  `2 ${NIT} 1305675301 Benefício 21 - PENSAO POR MORTE PREVIDENCIARIA 13/08/2003 0 - ATIVO`,
  'Remunerações',
  'Competência Remuneração Indicadores',
  ...em3(ks('2025-01', '2026-11').reverse().map(c => c + ' 7.808,55')),
  `3 ${NIT} RECOLHIMENTO Contribuinte Individual 01/01/2017 31/10/2017 IREC-INDPEND`,
  'Competência Data Pgto. Contribuição Salário Contribuição Indicadores',
  ...ks('2017-01', '2017-10').map((c, i) => `   ${c} 30/01/2018 46,85 937,00 ${i === 9 ? 'PREC-MENOR-MIN,' : 'IREC-MEI, IREC-LC123'}`),
  `4 ${NIT} RECOLHIMENTO Facultativo 01/01/2025 31/10/2026`,
  'Competência Data Pgto. Contribuição Salário Contribuição Indicadores',
  ...ks('2025-01', '2025-12').map(c => `   ${c} 15/02/2025 420,00 2.100,00`),
  ...ks('2026-01', '2026-10').map(c => `   ${c} 15/11/2026 448,51 2.242,55`),
].join('\n');

const ler = () => ev(page, (txt) => {
  const r = parseCNIS(txt); st.sexo = 'F'; st.nasc = parseISO('1970-09-25'); st.vinc = r.vinc; st.rem = r.rem; st.S = null;
  st.presume = true; st.soRem = true; st.extra = []; $('#txt').value = txt; render();
  const k = (y, m) => key(y, m);
  return { r25: r.rem[k(2025, 6)], r26: r.rem[k(2026, 10)], r11: r.rem[k(2026, 11)] ?? null, base: baseS(),
    benef: r.benef.map(b => ({ seq: b.seq, especie: b.especie, n: Object.keys(b.ks).length, incap: b.incap })),
    vinc: r.vinc.map(v => ({ seq: v.seq, tc: v.tc, lc123: !!v.lc123 })) };
}, TXT);

test('renda da pensão por morte não soma ao salário de contribuição do facultativo', async () => {
  const r = await ler();
  assert.equal(r.r25, 2100, '06/2025 = 2.100,00 (sem os 7.808,55 da pensão)');
  assert.equal(r.r26, 2242.55, '10/2026 = 2.242,55');
  assert.equal(r.r11, null, '11/2026 só tem a pensão: não é competência com salário de contribuição');
  assert.deepEqual(r.benef, [{ seq: 2, especie: 21, n: 23, incap: false }]);
  assert.ok(!r.vinc.some(v => v.seq === 2), 'benefício não vira vínculo de trabalho');
});

test('base projetada parte do último salário de contribuição do CNIS (2.242,55), não da pensão', async () => {
  const r = await ler();
  assert.equal(r.base, 2242.55);
});

test('média do salário de benefício igual ao cálculo manual (INPC, teto, só competências de contribuição)', async () => {
  await ler();
  const m = await ev(page, () => { const p = mediaPassada(st.rem);
    // cálculo manual independente: soma dos salários de contribuição limitados ao teto e corrigidos, dividida pelo número de competências
    let s = 0, n = 0; for (const [k, v] of Object.entries(st.rem)) { const kk = +k; if (kk < key(1994, 7)) continue; s += Math.min(v, tetoEm(kk)) * fatorINPC(kk); n++; }
    return { n: p.n, media: p.media, nM: n, mediaM: s / n, max: Math.max(...p.itens.map(i => i.v)) }; });
  assert.equal(m.n, 118 + 10 + 22, '118 (empregado) + 10 (MEI) + 22 (facultativo)');
  assert.equal(m.n, m.nM);
  assert.ok(Math.abs(m.media - m.mediaM) < 0.01);
  assert.ok(m.max <= 2242.55 + 0.001, 'nenhuma competência com a renda da pensão');
});

test('recolhimento só no plano simplificado (MEI/LC 123) não conta para tempo de contribuição, mas conta para idade', async () => {
  const r = await ler();
  assert.deepEqual(r.vinc.find(v => v.seq === 3), { seq: 3, tc: false, lc123: true });
  assert.deepEqual(r.vinc.find(v => v.seq === 4), { seq: 4, tc: true, lc123: false });
  const t = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return { tc: s.t0, ta: s.tA0 }; });
  assert.ok(t.ta - t.tc >= 300 && t.ta - t.tc <= 310, '10 meses de MEI fora do tempo de contribuição, dentro do tempo para idade');
});

test('aviso na leitura do texto menciona o benefício excluído', async () => {
  const msg = await ev(page, (txt) => { $('#txt').value = txt; lerTexto(); return $('#msgLer').textContent; }, TXT);
  assert.match(msg, /Seq\. 2 espécie 21 PENSAO POR MORTE/);
});
