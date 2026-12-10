// Ordem de exibição da composição do tempo contado: o usuário escolhe o critério (data de início, nome do vínculo
// ou tempo contado) e o sentido (crescente ou decrescente). A escolha muda só a apresentação, nunca o cálculo,
// e fica guardada no navegador (chave cnsPrevOrdComp).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

const CHAVE = 'cnsPrevOrdComp';
let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

// Vínculos fora de ordem cronológica e alfabética, com tempos distintos.
const DADOS = {
  sexo: 'M', nasc: '1970-05-10',
  vinc: [
    { nome: 'ZETA SERVIÇOS LTDA', ini: '2010-01-01', fim: '2014-12-31' },
    { nome: 'alfa comércio s/a', ini: '1995-03-01', fim: '1996-02-29' },
    { nome: 'Ômega Indústria', ini: '2000-06-01', fim: '2009-12-31' },
  ],
  rem: { ...remPeriodo('2010-01', '2014-12', 4000), ...remPeriodo('1995-03', '1996-02', 1000), ...remPeriodo('2000-06', '2009-12', 2500) },
};

async function abrirApuracao() {
  await carregar(page, DADOS);
  await ev(page, () => { tab(2); });
}
const nomes = () => page.$$eval('#compBox tr td:first-child', tds => tds.map(t => t.textContent).filter(t => !/Total apurado/.test(t)));
const total = () => page.$eval('#compBox tr.totLin td:last-child', t => t.textContent);
async function clicar(sel) {
  await page.click(sel);
  await page.waitForFunction(s => !document.querySelector(s).dataset.ocupado, sel);
}

test('padrão: ordem cronológica crescente, com os botões marcados', async () => {
  await ev(page, (k) => { localStorage.removeItem(k); ordComp = lerOrdComp(); }, CHAVE);
  await abrirApuracao();
  assert.deepEqual(await nomes(), ['alfa comércio s/a', 'Ômega Indústria', 'ZETA SERVIÇOS LTDA']);
  assert.equal(await page.getAttribute('#compOrd [data-ord-c=cron]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#compOrd [data-ord-s=asc]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#compOrd [data-ord-c=alfa]', 'aria-pressed'), 'false');
});

test('alfabética ignora maiúsculas e acentos; decrescente inverte; o total não muda', async () => {
  await abrirApuracao();
  const t0 = await total();
  const calc0 = await ev(page, () => simular(C(), { cat: 'parar', extras: false }).t0);
  await clicar('#compOrd [data-ord-c=alfa]');
  assert.deepEqual(await nomes(), ['alfa comércio s/a', 'Ômega Indústria', 'ZETA SERVIÇOS LTDA']);
  await clicar('#compOrd [data-ord-s=desc]');
  assert.deepEqual(await nomes(), ['ZETA SERVIÇOS LTDA', 'Ômega Indústria', 'alfa comércio s/a']);
  assert.equal(await page.getAttribute('#compOrd [data-ord-s=desc]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#compOrd [data-ord-s=asc]', 'aria-pressed'), 'false');
  await clicar('#compOrd [data-ord-c=cron]');
  assert.deepEqual(await nomes(), ['ZETA SERVIÇOS LTDA', 'Ômega Indústria', 'alfa comércio s/a']);
  assert.equal(await total(), t0);
  assert.equal(await ev(page, () => simular(C(), { cat: 'parar', extras: false }).t0), calc0);
  // a ordem do cadastro de vínculos (st.vinc) não é alterada
  assert.deepEqual(await ev(page, () => st.vinc.map(v => v.nome)), DADOS.vinc.map(v => v.nome));
});

test('por tempo contado, crescente e decrescente', async () => {
  await abrirApuracao();
  await clicar('#compOrd [data-ord-c=tempo]');
  await clicar('#compOrd [data-ord-s=desc]');
  assert.deepEqual(await nomes(), ['Ômega Indústria', 'ZETA SERVIÇOS LTDA', 'alfa comércio s/a']);
  await clicar('#compOrd [data-ord-s=asc]');
  assert.deepEqual(await nomes(), ['alfa comércio s/a', 'ZETA SERVIÇOS LTDA', 'Ômega Indústria']);
});

test('botão segue o padrão acao(): confirma com "✓ Ordenado"', async () => {
  await abrirApuracao();
  await page.click('#compOrd [data-ord-c=alfa]');
  await page.waitForFunction(() => /✓ Ordenado/.test(document.querySelector('#compOrd [data-ord-c=alfa]').textContent));
  await page.waitForFunction(() => !document.querySelector('#compOrd [data-ord-c=alfa]').dataset.ocupado);
  assert.equal(await page.textContent('#compOrd [data-ord-c=alfa]'), 'Nome do vínculo');
});

test('preferência guardada no navegador e restaurada ao reabrir', async () => {
  await abrirApuracao();
  await clicar('#compOrd [data-ord-c=alfa]');
  await clicar('#compOrd [data-ord-s=desc]');
  assert.deepEqual(JSON.parse(await ev(page, (k) => localStorage.getItem(k), CHAVE)), { c: 'alfa', s: 'desc' });
  await page.reload();
  await page.waitForFunction(() => typeof window.simular === 'function');
  assert.deepEqual(await ev(page, () => ordComp), { c: 'alfa', s: 'desc' });
  await abrirApuracao();
  assert.deepEqual(await nomes(), ['ZETA SERVIÇOS LTDA', 'Ômega Indústria', 'alfa comércio s/a']);
  // valor inválido guardado volta ao padrão
  assert.deepEqual(await ev(page, (k) => { localStorage.setItem(k, '{"c":"x","s":"y"}'); return lerOrdComp(); }, CHAVE), { c: 'cron', s: 'asc' });
});

test('relatório e gráfico seguem a ordem escolhida e informam o critério', async () => {
  await carregar(page, DADOS);
  await ev(page, () => { ordComp = { c: 'alfa', s: 'desc' }; tab(5); });
  const txt = await page.textContent('#relBox');
  assert.match(txt, /Vínculos em ordem alfabética \(nome do vínculo\), decrescente\./);
  const i = txt.indexOf('ZETA SERVIÇOS LTDA'), j = txt.indexOf('alfa comércio s/a');
  assert.ok(i > -1 && j > i, 'no relatório, Z antes de A');
  assert.equal(await page.$$eval('#relBox .ordBar', e => e.length), 0, 'controles não vão para o relatório');
  assert.deepEqual(A.erros, []);
});
