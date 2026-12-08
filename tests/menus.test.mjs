// Menus em linha única (abas e subabas) e ícones dos botões Atualizar / Resetar sistema.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

const medir = () => page.evaluate(() => {
  const linha = sel => { const bs = [...document.querySelectorAll(sel + ' > button')]; const tops = new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))); const n = document.querySelector(sel); return { linhas: tops.size, rola: n.scrollWidth > n.clientWidth + 1 }; };
  document.getElementById('subnav').closest('.tab').hidden = false;
  return { main: linha('nav#main'), sub: linha('#subnav') };
});

test('desktop (1366 px): abas e subabas cabem em uma única linha, sem rolagem', async () => {
  await page.setViewportSize({ width: 1366, height: 800 });
  const r = await medir();
  assert.deepEqual(r, { main: { linhas: 1, rola: false }, sub: { linhas: 1, rola: false } });
});

test('notebook (1024 px) e celular (390 px): nunca quebram linha; em tela estreita, rolam na horizontal', async () => {
  await page.setViewportSize({ width: 1024, height: 700 });
  assert.equal((await medir()).main.linhas, 1);
  await page.setViewportSize({ width: 390, height: 800 });
  const r = await medir();
  assert.equal(r.main.linhas, 1); assert.equal(r.sub.linhas, 1); assert.equal(r.main.rola, true);
  await page.evaluate(() => tab(5));
  const vis = await page.evaluate(() => { const b = document.querySelector('nav#main button.on'), n = b.parentNode.getBoundingClientRect(), x = b.getBoundingClientRect(); return x.left >= n.left - 1 && x.right <= n.right + 1; });
  assert.ok(vis, 'aba ativa rolada para a vista');
  await page.evaluate(() => tab(0));
  await page.setViewportSize({ width: 1280, height: 800 });
});

test('rótulos curtos mantêm o nome completo em title', async () => {
  const t = await page.$$eval('nav#main button, #subnav button', bs => bs.every(b => b.title && b.title.length >= b.textContent.length - 3));
  assert.ok(t);
});

test('Atualizar e Resetar com ícone SVG embutido; Resetar em vermelho; ícone restaurado após acao()', async () => {
  const r = await page.evaluate(() => {
    const a = document.getElementById('btnAtu'), z = document.getElementById('btnReset');
    return { a: !!a.querySelector('svg.ico[aria-hidden=true]'), z: !!z.querySelector('svg.ico[aria-hidden=true]'), nomeA: a.textContent.trim(), nomeZ: z.textContent.trim(),
      corZ: getComputedStyle(z).borderTopColor, icoZ: getComputedStyle(z.querySelector('svg')).color };
  });
  assert.deepEqual([r.a, r.z, r.nomeA, r.nomeZ], [true, true, 'Atualizar', 'Resetar sistema']);
  // Consultare: vermelho clareado para manter contraste ≥ 3:1 sobre o cabeçalho azul (claro) e grafite (escuro)
  assert.equal(r.corZ, 'rgb(255, 138, 141)');
  const so = await page.evaluate(() => ['btnAtu', 'btnReset'].map(id => { const b = document.getElementById(id), t = b.querySelector('.sr'); return t && getComputedStyle(t).width === '1px' && b.title.length > 10 && b.getBoundingClientRect().width < 60; }));
  assert.deepEqual(so, [true, true], 'só ícone visível; nome no texto oculto e no title'); assert.equal(r.icoZ, 'rgb(255, 154, 157)');
  await page.evaluate(() => acao(document.getElementById('btnAtu'), () => 'ok'));
  await page.waitForFunction(() => { const b = document.getElementById('btnAtu'); return !b.dataset.ocupado && b.querySelector('svg.ico'); }, null, { timeout: 5000 });
});
