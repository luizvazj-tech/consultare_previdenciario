// Número de versão e histórico de versões (aba Configurações).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from 'axe-core';
import { abrir, RAIZ } from './helpers.mjs';

const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const versaoMeta = /<meta name=versao content="([^"]+)"/.exec(html)[1];

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

test('a versão publicada (meta versao) tem entrada no topo do histórico', async () => {
  assert.match(versaoMeta, /^\d{4}-\d{2}-\d{2}\.\d+$/, 'formato AAAA-MM-DD.N');
  const cl = await page.evaluate(() => CHANGELOG);
  assert.equal(await page.evaluate(() => VERSAO), versaoMeta);
  assert.equal(cl[0].v, versaoMeta, 'a primeira entrada do CHANGELOG deve ser a versão atual');
  assert.ok(cl.some(e => e.v === versaoMeta));
});

test('histórico: números únicos, data coerente com o número, ordem decrescente e descrição preenchida', async () => {
  const cl = await page.evaluate(() => CHANGELOG);
  assert.ok(cl.length >= 30);
  assert.equal(new Set(cl.map(e => e.v)).size, cl.length, 'número de versão repetido');
  const ord = v => { const m = /^(\d{4}-\d{2}-\d{2})\.(\d+)$/.exec(v); return m ? m[1] + '.' + m[2].padStart(4, '0') : null; };
  const num = cl.filter(e => e.v !== 'inicial');
  for (const e of num) {
    assert.ok(ord(e.v), 'formato: ' + e.v);
    assert.equal(e.v.slice(0, 10), e.d, 'data da entrada ' + e.v);
    assert.ok(e.t && e.t.length > 5, 'título ' + e.v);
    assert.ok(Array.isArray(e.i) && e.i.length && e.i.every(x => typeof x === 'string' && x.length > 10), 'itens ' + e.v);
    assert.ok(!/VERIFICAR FONTE OFICIAL/.test(e.i.join(' ')), 'usar ** em ' + e.v);
  }
  for (let k = 1; k < num.length; k++) assert.ok(ord(num[k - 1].v) > ord(num[k].v), `ordem: ${num[k - 1].v} antes de ${num[k].v}`);
  assert.equal(cl[cl.length - 1].v, 'inicial');
});

test('Configurações mostram o histórico; o número de versão do topo abre a seção', async () => {
  await page.evaluate(() => tab(1));
  await page.click('#verLink');
  assert.equal(await page.evaluate(() => abaAtual()), '13');
  const r = await page.evaluate(() => ({
    n: document.querySelectorAll('#cfgVersoes details.verItem').length,
    total: CHANGELOG.length,
    primeiro: document.querySelector('#cfgVersoes details').open,
    resumo: document.querySelector('#cfgVersoes summary').textContent,
    txt: document.getElementById('cfgVersoes').innerText,
    topo: document.getElementById('verTxt').textContent,
  }));
  assert.equal(r.n, r.total);
  assert.equal(r.primeiro, true);
  assert.ok(r.resumo.includes(versaoMeta) && r.resumo.includes('em uso'), r.resumo);
  assert.equal(r.topo, versaoMeta);
  assert.match(r.txt, /2026-12-11\.1/);
  assert.match(r.txt, /Versão inicial/);
  await page.addScriptTag({ content: AxeBuilder.source });
  const v = await page.evaluate(async () => (await axe.run(document.getElementById('cfgHist'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => x.id + ': ' + x.nodes.length));
  assert.deepEqual(v, []);
  assert.deepEqual(A.erros, []);
});
