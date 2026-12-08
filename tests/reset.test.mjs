// Teste do botão "Resetar sistema": backup prévio, confirmação reforçada para a base de clientes,
// eliminação efetiva das chaves locais (LGPD), retorno ao estado inicial e mensagem de conclusão.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, carregar } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); });
after(async () => { await A.fim(); });

test('resetar sistema: uma confirmação, backup restaurável, apaga tudo (inclusive sexo e nascimento) e volta ao início', async () => {
  // Estado com dados em todas as áreas guardadas
  await carregar(page, { nasc: '1970-05-10', vinc: [{ ini: '2000-01-01', fim: '2010-12-31' }], rem: { '2005-03': 3000 } });
  await page.evaluate(() => {
    ESC.clientes.push({ id: 'c1', cad: { nome: 'CLIENTE FICTICIO', cpf: '529.982.247-25', sexo: 'M', nasc: '1970-05-10' }, origem: {}, analises: [], criado: new Date().toISOString(), atualizado: new Date().toISOString() });
    escSalvar(); PEC.html = '<p>Rascunho</p>'; pecaSalvar();
    localStorage.setItem('cnsPrevDadosLocal', estado()); sessionStorage.setItem('cnsPrevEstado', estado());
    localStorage.setItem('outroApp', 'mantido');
  });
  // Backup completo antes do reset
  const bk = await page.evaluate(() => {
    let blob; const orig = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return orig(b); };
    exportarBackup(); URL.createObjectURL = orig; return blob.text();
  });
  const o = JSON.parse(bk);
  assert.equal(o.tipo, 'backup-completo'); assert.equal(o.clientes.length, 1); assert.ok(o.atendimento.vinc.length); assert.match(o.pecas.html, /Rascunho/);

  // Um acionamento: o diálogo pergunta se tem certeza e o botão de confirmação já está liberado
  await page.evaluate(() => { st.sexo = 'F'; tab(1); });
  await page.click('#btnReset');
  assert.ok(await page.$eval('#dlgReset', d => d.open));
  assert.match(await page.$eval('#dlgResetT', e => e.textContent), /Tem certeza/);
  assert.match(await page.$eval('#rstQtd', e => e.textContent), /1 cliente/);
  assert.ok(!(await page.$eval('#btnRstOk', b => b.disabled)));

  await Promise.all([page.waitForURL(/index\.html$/, { timeout: 15000 }).catch(() => {}), page.waitForEvent('load', { timeout: 15000 }), page.click('#btnRstOk')]);
  await page.waitForFunction(() => typeof simular === 'function');
  const pos = await page.evaluate(() => ({
    chaves: Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k => k.startsWith('cnsPrev')),
    outro: localStorage.getItem('outroApp'), clientes: ESC.clientes.length, vinc: st.vinc.length, rem: Object.keys(st.rem).length,
    aba: document.querySelector('nav#main button.on').dataset.t, aviso: document.querySelector('#rstAviso').hidden ? '' : document.querySelector('#rstAviso').textContent,
    url: location.search, pec: PEC.html, sexo: st.sexo, nasc: st.nasc,
  }));
  assert.deepEqual(pos.chaves, []);
  assert.equal(pos.outro, 'mantido');
  assert.equal(pos.clientes, 0); assert.equal(pos.vinc, 0); assert.equal(pos.rem, 0); assert.equal(pos.pec, '');
  assert.equal(pos.aba, '0'); assert.equal(pos.url, '');
  assert.match(pos.aviso, /Sistema resetado/);
  // Sexo e nascimento em branco, inclusive nos campos, e as abas de cálculo pedem esses dados
  assert.equal(pos.sexo, ''); assert.equal(pos.nasc, null);
  await page.evaluate(() => tab(1));
  assert.deepEqual(await page.evaluate(() => [$('#sexo').value, $('#nasc').value]), ['', '']);
  await page.evaluate(() => tab(2));
  assert.ok(!(await page.$eval('#idAviso', e => e.hidden)));
  assert.ok(!(await page.isVisible('#t2')));
  await page.click('#idAviso button');
  assert.equal(await page.evaluate(() => document.querySelector('nav#main button.on').dataset.t), '1');
  await page.selectOption('#sexo', 'M'); await page.fill('#nasc', '1970-05-10'); await page.dispatchEvent('#nasc', 'change');
  await page.evaluate(() => tab(2));
  assert.ok(await page.$eval('#idAviso', e => e.hidden));
  assert.ok(await page.isVisible('#t2'));
  await page.evaluate(() => { st.sexo = ''; st.nasc = null; tab(0); });

  // O backup restaura clientes, atendimento e rascunho no sistema em branco
  const r = await page.evaluate(async (txt) => importarBase(new File([txt], 'b.json', { type: 'application/json' })), bk);
  assert.match(r, /1 novo\(s\).*atendimento.*peças/);
  assert.equal(await page.evaluate(() => st.vinc.length), 1);

  // Cancelar fecha o diálogo sem apagar nada
  await page.click('#btnReset');
  await page.click('#dlgReset button[autofocus]');
  assert.ok(!(await page.$eval('#dlgReset', d => d.open)));
  assert.equal(await page.evaluate(() => ESC.clientes.length), 1);
  assert.deepEqual(A.erros, []);
});
