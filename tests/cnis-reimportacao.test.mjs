// Renda de benefício (pensão por morte, espécie 21) que sobrevive de leitura antiga do CNIS. Relato de 09/12/2026: mesmo após a
// versão 2026-12-09.3, a "última remuneração" continuava R$ 7.808,55 (pensão de 11/2026) porque (a) a nova leitura do extrato
// somava-se às remunerações já carregadas, mantendo a competência que só existia na leitura antiga, e (b) dados guardados no
// navegador, fichas de clientes e a passagem pelo botão Atualizar traziam a renda somada. Base: art. 28, Lei 8.212/1991.
// Dados fictícios com o leiaute do extrato do relato (nunca versionar o CNIS real).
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
  ...em3(ks('2000-03', '2009-12').map(c => c + ' 9.500,00')),
  `3 ${NIT} 1305675301 Benefício 21 - PENSAO POR MORTE PREVIDENCIARIA 13/08/2003 0 - ATIVO`,
  'Remunerações',
  'Competência Remuneração Indicadores',
  ...em3(ks('2026-01', '2026-11').reverse().map(c => c + ' 7.808,55')),
  ...em3(ks('2025-01', '2025-12').reverse().map(c => c + ' 7.515,45')),
  `12 ${NIT} RECOLHIMENTO Facultativo 01/11/2024 31/10/2026`,
  'Contribuições',
  'Competência Data Pgto. Contribuição Salário Contribuição Indicadores',
  ...ks('2024-11', '2025-12').map(c => `   ${c} 15/02/2025 420,00 2.100,00`),
  ...ks('2026-01', '2026-10').map(c => c === '03/2026' ? `   ${c} 17/03/2026 897,02 4.485,10` : `   ${c} 15/11/2026 448,51 2.242,55`),
].join('\n');

const prep = () => ev(page, () => { st.sexo = 'F'; st.nasc = parseISO('1970-09-25'); });
const ler = () => ev(page, (txt) => { $('#txt').value = txt; lerTexto(); render(); }, TXT);
// Estado como gravado pela versão anterior a 2026-12-09.3: renda da pensão somada ao salário de contribuição, sem marcador remV
const estadoAntigo = () => ev(page, (txt) => { st.rem = {}; st.vinc = []; $('#txt').value = txt; const r = parseCNIS(txt);
  for (const k in r.rem) st.rem[k] = r.rem[k];
  for (const b of r.benef) for (const [k, v] of Object.entries(b.ks)) st.rem[+k] = (st.rem[+k] || 0) + v;
  const o = JSON.parse(estado()); delete o.remV; return o; }, TXT);
const resumo = () => ev(page, () => { render(); const u = ultRem();
  return { k: u && u.k, v: u && u.v, k1126: st.rem[key(2026, 11)], k1026: st.rem[key(2026, 10)], k0125: st.rem[key(2025, 1)], R: $('#R').value, dep: _depBenef }; });

test('nova leitura do CNIS substitui as remunerações anteriores: não sobra a pensão de 11/2026', async () => {
  await prep();
  const o = await estadoAntigo();
  await ev(page, (o) => { aplicarSalvo(o); }, { ...o, campos: { ...o.campos, txt: '' } }); // sem texto guardado: nada a depurar
  let r = await resumo();
  assert.equal(r.v, 7808.55, 'pré-condição: estado antigo mantém a pensão como última remuneração');
  await ler();
  r = await resumo();
  assert.equal(r.k1126, undefined, '11/2026 só tem pensão: não é remuneração');
  assert.equal(r.v, 2242.55); assert.equal(r.R, '2242.55');
  assert.equal(r.k, await ev(page, () => key(2026, 10)));
  const msg = await ev(page, () => $('#msgLer').textContent);
  assert.match(msg, /substituíram as da leitura anterior/);
});

test('estado gravado por versão anterior (local, ficha ou botão Atualizar) tem a renda do benefício retirada', async () => {
  await prep();
  const o = await estadoAntigo();
  await ev(page, (o) => { st.rem = {}; aplicarSalvo(o); }, o);
  const r = await resumo();
  assert.equal(r.dep, 23, '11 competências de 2026 e 12 de 2025');
  assert.equal(r.k1126, undefined); assert.equal(r.k1026, 2242.55); assert.equal(r.k0125, 2100);
  assert.equal(r.v, 2242.55); assert.equal(r.R, '2242.55');
  for (const i of [2, 3, 4, 5]) {
    const t = await ev(page, (i) => { tab(i); render(); return $('#t' + i).innerText; }, i);
    assert.doesNotMatch(t, /7\.808,55|7\.515,45|10\.051,10|9\.615,45/, 'aba ' + i);
  }
});

test('valor digitado em competência do benefício é preservado e estado novo não é alterado', async () => {
  await prep();
  const o = await estadoAntigo();
  o.rem[String(await ev(page, () => key(2026, 5)))] = 3000; // alterado pelo operador: não corresponde a recolhimento + pensão
  await ev(page, (o) => { st.rem = {}; aplicarSalvo(o); }, o);
  assert.equal(await ev(page, () => st.rem[key(2026, 5)]), 3000);
  const novo = await ev(page, () => { const n = JSON.parse(estado()); n.rem[key(2026, 11)] = 7808.55; return n; });
  assert.equal(novo.remV, 2);
  await ev(page, (n) => { st.rem = {}; aplicarSalvo(n); }, novo);
  assert.equal(await ev(page, () => _depBenef), 0);
});
