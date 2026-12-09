// O rendimento bruto mensal das premissas do planejamento (base do contribuinte individual de 20%, do DAS do MEI e do IR)
// deve partir da última remuneração lida no CNIS — competência mais recente de vínculo ou recolhimento —, nunca da renda
// de benefício (art. 28, I e III, Lei 8.212/1991). Antes ficava fixo em R$ 8.000,00 após a leitura do extrato.
// Dados fictícios, com o mesmo leiaute do extrato que originou o relato (facultativa com R$ 2.242,55 em 10/2026 e
// pensão por morte de R$ 7.808,55 até 11/2026).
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
  `2 ${NIT} 1305675301 Benefício 21 - PENSAO POR MORTE PREVIDENCIARIA 13/08/2003 0 - ATIVO`,
  'Remunerações',
  'Competência Remuneração Indicadores',
  ...em3(ks('2025-01', '2026-11').reverse().map(c => c + ' 7.808,55')),
  `3 ${NIT} RECOLHIMENTO Facultativo 01/01/2025 31/10/2026`,
  'Competência Data Pgto. Contribuição Salário Contribuição Indicadores',
  ...ks('2025-01', '2025-12').map(c => `   ${c} 15/02/2025 420,00 2.100,00`),
  ...ks('2026-01', '2026-10').map(c => `   ${c} 15/11/2026 448,51 ${c === '03/2026' ? '4.485,10' : '2.242,55'}`),
].join('\n');

const estado = () => ev(page, () => { render(); const e = $('#R');
  return { campo: e.value, R: st.R, auto: !!e.dataset.auto, manual: !!e.dataset.manual, info: $('#Rinfo').textContent, btn: !$('#btnRCnis').hidden }; });

const ler = (txt = TXT) => ev(page, (txt) => { st.rem = {}; st.vinc = []; st.sexo = 'F'; st.nasc = parseISO('1970-09-25');
  $('#txt').value = txt; lerTexto(); }, txt);

test('sem CNIS o campo mantém o valor padrão e não exibe a origem', async () => {
  await ev(page, () => { st.rem = {}; st.vinc = []; st.sexo = 'F'; st.nasc = parseISO('1970-09-25'); tab(3); });
  const r = await estado();
  assert.equal(r.campo, '8000'); assert.equal(r.info, ''); assert.equal(r.btn, false);
});

test('após ler o CNIS o rendimento das premissas é a última remuneração (2.242,55 de 10/2026), não a pensão', async () => {
  await ler();
  const r = await estado();
  assert.equal(r.campo, '2242.55'); assert.equal(r.R, 2242.55); assert.equal(r.auto, true);
  assert.match(r.info, /R\$\s2\.242,55, competência 10\/2026/);
  assert.doesNotMatch(r.info, /7\.808,55/);
});

test('CI 20%, MEI e IR passam a usar o rendimento lido no CNIS', async () => {
  await ler();
  const r = await ev(page, () => { render(); const o = opts();
    const ci = tribMod('ci20', planoGrupo('ci')); const mei = tribMod('mei', { cat: 'mei' });
    tab(4); render(); const ir = $('#irt').innerText;
    return { ciR: ci.R, ciContrib: ci.contrib, meiR: mei.R, ir }; });
  assert.equal(r.ciR, 2242.55);
  assert.equal(Math.round(r.ciContrib * 100) / 100, 448.51, '20% de 2.242,55 = 448,51, igual ao recolhimento do CNIS');
  assert.equal(r.meiR, 2242.55);
  assert.match(r.ir, /2\.242,55/); assert.doesNotMatch(r.ir, /8\.000,00/);
});

test('valor digitado prevalece, com aviso; o botão e nova leitura do CNIS voltam à última remuneração', async () => {
  await ler();
  await ev(page, () => { tab(3); const e = $('#R'); e.value = '5000'; e.dispatchEvent(new Event('change')); });
  let r = await estado();
  assert.equal(r.campo, '5000'); assert.equal(r.R, 5000); assert.equal(r.manual, true);
  assert.match(r.info, /manualmente; a última remuneração do CNIS é R\$\s2\.242,55 \(10\/2026\)/);
  await ev(page, () => usarRCNIS());
  r = await estado(); assert.equal(r.campo, '2242.55'); assert.equal(r.manual, false);
  await ev(page, () => { const e = $('#R'); e.value = '6000'; e.dispatchEvent(new Event('change')); });
  await ler();
  r = await estado(); assert.equal(r.campo, '2242.55', 'novo extrato lido substitui o valor manual anterior');
});

test('relatório identifica a origem do rendimento considerado', async () => {
  await ler();
  const t = await ev(page, () => { tab(5); render(); return $('#t5').innerText; });
  assert.match(t, /Rendimento bruto mensal considerado: R\$\s2\.242,55 \(última remuneração do CNIS, competência 10\/2026\)/);
});
