// Aba "2. Contribuições" (todas as competências do CNIS, lançamento a lançamento) e semáforo das regras de aposentadoria
// (verde = mais indicada, amarelo = pode se aplicar, vermelho = não se aplica), com a orientação das cores no quadro
// explicativo. Ambos são só apresentação: não alteram o motor. Dados fictícios.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';
const CHAVE_SEM = 'cnsPrevSemaforo';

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
  'Competência Remuneração Indicadores',
  ...em3(ks('2025-01', '2025-03').map(c => c + ' 7.808,55')),
  `3 ${NIT} RECOLHIMENTO Contribuinte Individual 01/01/2017 31/10/2017 IREC-INDPEND`,
  'Competência Data Pgto. Contribuição Salário Contribuição Indicadores',
  ...ks('2017-01', '2017-10').map((c, i) => `   ${c} 30/01/2018 46,85 937,00 ${i === 9 ? 'PREC-MENOR-MIN' : 'IREC-LC123'}`),
  `4 ${NIT} RECOLHIMENTO Facultativo 01/01/2025 31/10/2026`,
  'Competência Data Pgto. Contribuição Salário Contribuição Indicadores',
  ...ks('2025-01', '2025-12').map(c => `   ${c} 15/02/2025 420,00 2.100,00`),
  '   02/2026 15/03/2026 100,00 500,00',
].join('\n');

const ler = () => ev(page, (txt) => {
  const r = parseCNIS(txt); st.sexo = 'F'; st.nasc = parseISO('1970-09-25'); st.vinc = r.vinc; st.rem = r.rem; st.S = null;
  st.presume = true; st.soRem = true; st.extra = []; $('#txt').value = txt; CB = { q: '', seq: '', de: '', ate: '', sit: '', ord: 'asc' }; tab(14);
}, TXT);
const linhasTab = () => page.$$eval('#cbBox tbody tr', trs => trs.map(tr => [...tr.cells].map(td => td.innerText.trim())));

test('menu: aba "2. Contribuições" logo após Dados/CNIS, abas seguintes renumeradas', async () => {
  const nav = await page.$$eval('nav#main button', bs => bs.map(b => b.textContent));
  assert.deepEqual(nav.slice(0, 4), ['Início', '1. Dados/CNIS', '2. Contribuições', '3. Simulador']);
  assert.equal(nav.at(-1), '12. Relatório');
});

test('lista todos os lançamentos do CNIS, com vínculo, contribuição, data de pagamento e indicadores', async () => {
  await ler();
  const L = await linhasTab();
  // 118 do empregado + 3 do benefício + 10 do CI + 12 + 1 do facultativo
  assert.equal(L.length, 118 + 3 + 10 + 13);
  const ci = L.find(l => l[0] === '05/2017');
  assert.equal(ci[1], '3'); assert.match(ci[3], /Contribuinte individual/i);
  assert.match(ci[4], /937,00/); assert.match(ci[5], /46,85/); assert.equal(ci[6], '30/01/2018');
  assert.match(ci[7], /IREC-LC123/); assert.match(ci[8], /Plano simplificado/);
  const pend = L.find(l => l[0] === '10/2017'); assert.match(pend[8], /Indicador de pendência/);
  const ben = L.filter(l => l[1] === '2');
  assert.equal(ben.length, 3); assert.ok(ben.every(l => /Benefício/.test(l[8]) && l[9] === '—'), 'renda do benefício fica fora da média');
  const min = L.find(l => l[0] === '02/2026'); assert.match(min[8], /Abaixo do mínimo/);
  const emp = L.find(l => l[0] === '06/2005'); assert.match(emp[8], /Regular/); assert.notEqual(emp[9], '—', 'valor atualizado na média');
  const kp = await page.innerText('#cbResumo');
  assert.match(kp, /Lançamentos\s*144/); assert.match(kp, /Benefício \(renda, fora da média\)\s*3/);
});

test('filtros por vínculo, ano, situação e texto; ordem decrescente; limpar', async () => {
  await ler();
  await page.selectOption('#cbSeq', '3');
  assert.equal((await linhasTab()).length, 10);
  await page.selectOption('#cbSit', 'pend');
  assert.deepEqual((await linhasTab()).map(l => l[0]), ['10/2017']);
  await page.click('button:has-text("Limpar filtros")');
  await page.waitForFunction(() => !document.querySelector('.cbAcoes button').dataset.ocupado);
  assert.equal((await linhasTab()).length, 144);
  await page.fill('#cbDe', '2025'); await page.fill('#cbAte', '2025');
  assert.equal((await linhasTab()).length, 15);
  await page.selectOption('#cbOrd', 'desc');
  assert.equal((await linhasTab())[0][0], '12/2025');
  await page.fill('#cbQ', 'pensao');
  assert.equal((await linhasTab()).length, 3);
  // a aba não altera o motor
  assert.equal(await ev(page, () => Object.keys(st.rem).length), await ev(page, (t) => Object.keys(parseCNIS(t).rem).length, TXT));
});

test('sem o texto do extrato, mostra as remunerações consolidadas e avisa', async () => {
  await carregar(page, { sexo: 'M', nasc: '1965-01-10', vinc: [{ ini: '2000-01-01', fim: '2004-12-31' }], rem: remPeriodo('2000-01', '2004-12', 2000) });
  await ev(page, () => { $('#txt').value = ''; cbLimpar(); tab(14); });
  assert.equal((await linhasTab()).length, 60);
  assert.match(await page.innerText('#cbResumo'), /consolidadas por competência/);
});

const SEG = { sexo: 'M', nasc: '1962-03-10', vinc: [{ ini: '1985-01-01', fim: '2026-10-31' }], rem: remPeriodo('1994-07', '2026-10', 4000) };

test('semáforo: uma regra verde, amarelas alcançáveis e vermelhas não aplicáveis, com ícone e texto', async () => {
  await carregar(page, SEG);
  const r = await ev(page, () => { semCrit = 'data'; tab(2); const s = simular(C(), { cat: 'ci20', base: baseS(), extras: false }); const S = semaforo(s);
    const rows = [...document.querySelectorAll('#rotas tr')].slice(1).map(tr => ({ c: tr.className, t: tr.cells[0].innerText, r: tr.cells[1].innerText }));
    return { rows, ind: S.ind && S.ind.id, prim: s.primeira.id, cor: S.cor, art19: S.cor.art19 }; });
  const verdes = r.rows.filter(x => x.c === 'sem-verde');
  assert.equal(verdes.length, 1);
  assert.match(verdes[0].t, /Mais indicada/);
  assert.ok(r.rows.filter(x => x.c === 'sem-verm').every(x => /Não se aplica/.test(x.t)));
  assert.ok(r.rows.filter(x => x.c === 'sem-amar').every(x => /Pode se aplicar/.test(x.t)));
  assert.equal(r.art19, 'verm', 'regra permanente não se aplica a filiado antes da EC 103');
  assert.equal(r.ind, r.prim, 'critério padrão: data mais próxima');
});

test('critério "Maior renda" muda a verde, fica guardado e usa acao()', async () => {
  await carregar(page, SEG);
  await ev(page, (k) => { localStorage.removeItem(k); semCrit = 'data'; tab(2); }, CHAVE_SEM);
  await page.click('#semCrit [data-sem-crit=valor]');
  await page.waitForFunction(() => /✓ Aplicado/.test(document.querySelector('#semCrit [data-sem-crit=valor]').textContent));
  await page.waitForFunction(() => !document.querySelector('#semCrit [data-sem-crit=valor]').dataset.ocupado);
  assert.equal(await page.getAttribute('#semCrit [data-sem-crit=valor]', 'aria-pressed'), 'true');
  assert.equal(await ev(page, (k) => localStorage.getItem(k), CHAVE_SEM), 'valor');
  const r = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: baseS(), extras: false }); const S = semaforo(s);
    const mx = Object.values(s.rotas).filter(x => x.data).reduce((a, b) => b.valor > a.valor ? b : a); return { ind: S.ind.valor, mx: mx.valor }; });
  assert.ok(Math.abs(r.ind - r.mx) < 0.01);
  await ev(page, (k) => { semCrit = 'data'; localStorage.removeItem(k); }, CHAVE_SEM);
});

test('quadro explicativo traz a orientação das cores e as teclas por regra; relatório também', async () => {
  await carregar(page, SEG);
  const r = await ev(page, () => { semCrit = 'data'; tab(2); const leg = $('#semLegBox').innerText, q = $('#quadroBox').innerHTML;
    tab(5); return { leg, q, rel: $('#relBox').innerText, ctl: $('#relBox').querySelectorAll('[data-sem-crit]').length }; });
  assert.match(r.leg, /Mais indicada/); assert.match(r.leg, /Pode se aplicar/); assert.match(r.leg, /Não se aplica/);
  assert.match(r.leg, /EC 103\/2019/); assert.match(r.leg, /\*\*/);
  assert.match(r.q, /class="tecla t-verde"/); assert.match(r.q, /class="tecla t-verm"/);
  assert.match(r.rel, /Mais indicada/); assert.equal(r.ctl, 0, 'botões de critério não vão para o relatório');
  assert.deepEqual(A.erros, []);
});
