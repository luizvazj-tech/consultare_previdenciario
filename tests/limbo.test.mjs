// Fase 4: limbo previdenciário. Benefício por incapacidade cessado e vínculo de empregado sem remuneração posterior
// (CLT, arts. 476 e 483, "d"; TST, Tribunal Pleno, RR-1000988-62.2023.5.02.0601) e reclamação trabalhista com
// estimativa dos pedidos (CLT, arts. 223-G, § 1º, 790, § 3º, e 840, § 1º; Lei 12.506/2011; Lei 8.036/1990). Dados fictícios.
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
const cnis = (remAte, extra = []) => [
  `1 ${NIT} 12.345.678/0001-90 METALURGICA BETA LTDA Empregado ou Agente Público 04/02/2017 ${remAte.split('-').reverse().join('/')}`,
  'Competência Remuneração Indicadores',
  ...em3([...ks('2017-02', '2020-07'), ...extra].map(c => c + ' 1.890,00')),
  `2 ${NIT} 6312345678 Benefício 31 - AUXILIO POR INCAPACIDADE TEMPORARIA 06/08/2020 14/11/2020 CESSADO`,
].join('\n');
const ler = (txt) => ev(page, (txt) => {
  const r = parseCNIS(txt); st.sexo = 'M'; st.nasc = parseISO('1985-04-10'); st.vinc = r.vinc; st.rem = r.rem; st.S = null;
  st.presume = true; st.soRem = true; st.extra = []; $('#txt').value = txt;
  return limbo(C()).map(x => ({ esp: x.b.especie, fim: iso(x.b.fim), vinc: vincNome(x.v), meses: x.meses, ult: x.ultSal }));
}, txt);

test('alerta: auxílio por incapacidade cessado e vínculo sem remuneração depois da alta', async () => {
  const l = await ler(cnis('2020-07'));
  assert.equal(l.length, 1); assert.equal(l[0].esp, 31); assert.equal(l[0].fim, '2020-11-14'); assert.equal(l[0].ult, 1890);
  const meses = await ev(page, () => kHoje - 1 - key(2020, 11)); assert.equal(l[0].meses, meses);
  const h = await ev(page, () => { tab(2); return document.querySelector('#indic').innerHTML; });
  assert.match(h, /Possível limbo previdenciário/); assert.match(h, /RR-1000988-62\.2023\.5\.02\.0601/);
});

test('sem alerta quando há remuneração depois da cessação (retorno ao trabalho)', async () => {
  const l = await ler(cnis('2021-03', ks('2020-12', '2021-03')));
  assert.equal(l.length, 0);
});

test('estimativa dos pedidos: salários e reflexos, aviso de 42 dias (4 anos) e dano médio de 5 salários', async () => {
  const r = await ev(page, () => limboCalc({ salario: '1.890,00', alta: '2020-11-14', dtBase: '2021-02-05', admissao: '2017-02-04', afast: '2020-08-06', rescInd: true, danoNat: 'media' }));
  assert.equal(r.dias, 83); assert.equal(r.sals, 5229); assert.equal(r.dec, 435.75); assert.equal(r.fer, 581);
  assert.equal(r.fgts, Math.round(0.08 * (5229 + 435.75) * 100) / 100);
  assert.equal(r.anos, 4); assert.equal(r.avisoDias, 42); assert.equal(r.aviso, 2646);
  assert.equal(r.dano, 9450); assert.ok(r.grat, 'salário até 40% do teto'); assert.ok(r.sumar, 'até 40 salários mínimos');
  assert.equal(r.total, Math.round((r.lim + r.resc + r.dano) * 100) / 100);
  const s = await ev(page, () => limboCalc({ salario: '1890', alta: '2020-11-14', dtBase: '2021-02-05', rescInd: false, danoNat: 'grave' }));
  assert.equal(s.resc, 0); assert.equal(s.dano, 1890 * 20);
});

test('reclamação trabalhista: abre pelo alerta, preenche os dados e gera a peça', async () => {
  await ler(cnis('2020-07'));
  const r = await ev(page, () => {
    pecaLimbo(0); const d = PEC.dados; const pre = { tipo: PEC.tipo, alta: d.alta, afast: d.afast, adm: d.admissao, sal: d.salario, emp: d.empNome };
    Object.assign(d, { dtBase: '2021-02-05', varaTrab: 'Indaiatuba/SP', funcao: 'fresador', retorno: '2020-11-14', rescInd: true, danoNat: 'media', valor: '' });
    pecaGerar(); const a = $('#pecaDoc').innerText;
    d.rescInd = false; pecaGerar(); const b = $('#pecaDoc').innerText;
    const radios = [...document.querySelectorAll('input[name=pecaTipo]')].map(i => i.value);
    return { pre, a, b, radios };
  });
  assert.deepEqual(r.pre, { tipo: 'limbo', alta: '2020-11-14', afast: '2020-08-06', adm: '2017-02-04', sal: '1.890,00', emp: 'METALURGICA BETA LTDA' });
  assert.ok(r.radios.includes('limbo'));
  assert.match(r.a, /RECLAMAÇÃO TRABALHISTA/); assert.match(r.a, /rito sumaríssimo/); assert.match(r.a, /42 dias/);
  assert.match(r.a, /R\$\s?9\.450,00/); assert.match(r.a, /RR-1000988-62\.2023\.5\.02\.0601/); assert.match(r.a, /ADIs 6\.050, 6\.069 e 6\.082/);
  assert.match(r.a, /Da rescisão indireta/); assert.doesNotMatch(r.b, /Da rescisão indireta/);
});
