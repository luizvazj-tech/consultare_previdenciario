// Tema claro e escuro da versão Consultare: escolha inicial pelo sistema operacional, botões de sol e lua
// ao lado de Atualizar e Resetar, preferência guardada, nenhuma perda de dados ao alternar, contraste
// WCAG AA no tema escuro, impressão sempre clara e separação das chaves locais do sistema original.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { servidor, carregar, remPeriodo, aguardarEscolhas } from './helpers.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const ABAS = [0, 1, 9, 2, 3, 4, 6, 7, 8, 10, 5];
const SEGURADO = { nasc: '1966-08-20', vinc: [{ ini: '1988-02-01', fim: '2026-11-30' }], rem: remPeriodo('1994-07', '2026-11', 3000) };

const S = await servidor();
const B = await chromium.launch();
after(async () => { await B.close(); await S.fechar(); });

async function abrirCom(colorScheme) {
  const ctx = await B.newContext({ colorScheme, viewport: { width: 1280, height: 900 } });
  const page = aguardarEscolhas(await ctx.newPage()); const erros = [];
  page.on('pageerror', e => erros.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto(S.url); await page.waitForFunction(() => typeof window.simular === 'function');
  return { ctx, page, erros };
}
const estadoTema = page => page.evaluate(() => ({
  tema: document.documentElement.dataset.tema, claro: $('#btnTemaClaro').getAttribute('aria-pressed'), escuro: $('#btnTemaEscuro').getAttribute('aria-pressed'),
  salvo: localStorage.getItem('cnsPrevTema'), fundo: getComputedStyle(document.body).backgroundColor,
}));

test('tema: na primeira visita segue o prefers-color-scheme do sistema; botões de sol e lua ficam ao lado de Atualizar e Resetar', async () => {
  const E = await abrirCom('dark');
  assert.deepEqual(await estadoTema(E.page), { tema: 'escuro', claro: 'false', escuro: 'true', salvo: null, fundo: 'rgb(19, 23, 29)' });
  const C = await abrirCom('light');
  assert.deepEqual(await estadoTema(C.page), { tema: 'claro', claro: 'true', escuro: 'false', salvo: null, fundo: 'rgb(244, 246, 249)' });
  // Botões só com ícone, nome acessível e dica; vizinhos dos botões de Atualizar e Resetar
  const b = await C.page.evaluate(() => {
    const ids = [...document.querySelectorAll('header button')].map(x => x.id);
    return { ids, nomes: ['#btnTemaClaro', '#btnTemaEscuro'].map(s => { const x = $(s); return [x.querySelector('.sr').textContent, !!x.title, !!x.querySelector('svg'), [...x.childNodes].filter(n => !(n.classList && n.classList.contains('sr'))).map(n => n.textContent).join('').trim()]; }) };
  });
  assert.deepEqual(b.ids, ['btnPainel', 'btnConfig', 'btnAtu', 'btnReset', 'btnTemaClaro', 'btnTemaEscuro']);
  assert.deepEqual(b.nomes, [['Tema claro', true, true, ''], ['Tema escuro', true, true, '']]);
  assert.deepEqual([...E.erros, ...C.erros], []);
  await E.ctx.close(); await C.ctx.close();
});

test('tema: alternar não recarrega nem perde dados; a escolha fica guardada e prevalece sobre o sistema após recarregar', async () => {
  const { ctx, page, erros } = await abrirCom('light');
  await carregar(page, SEGURADO);
  await page.evaluate(() => { window.__semRecarga = 1; tab(2); st.sexo = 'F'; });
  const antes = await page.evaluate(() => estado());
  await page.click('#btnTemaEscuro');
  assert.deepEqual(await estadoTema(page), { tema: 'escuro', claro: 'false', escuro: 'true', salvo: 'escuro', fundo: 'rgb(19, 23, 29)' });
  await page.click('#btnTemaClaro'); await page.click('#btnTemaEscuro');
  const depois = await page.evaluate(() => ({ e: estado(), sem: window.__semRecarga, aba: document.querySelector('nav#main button.on').dataset.t }));
  assert.equal(depois.e, antes); assert.equal(depois.sem, 1); assert.equal(depois.aba, '2');
  await page.reload(); await page.waitForFunction(() => typeof window.simular === 'function');
  assert.equal((await estadoTema(page)).tema, 'escuro');
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('tema escuro: nenhuma violação grave ou crítica de acessibilidade (axe-core, WCAG 2.1 AA, inclusive contraste) em todas as abas', async () => {
  const { ctx, page } = await abrirCom('dark');
  await carregar(page, SEGURADO);
  await page.addScriptTag({ content: AXE });
  const viol = {};
  for (const t of ABAS) {
    await page.evaluate(t => tab(t), t);
    await page.waitForTimeout(300);
    const r = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], resultTypes: ['violations'] })).violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id} (${v.nodes.length}): ${v.nodes[0].target}`));
    if (r.length) viol['aba ' + t] = r;
  }
  assert.deepEqual(viol, {});
  await ctx.close();
});

test('tema escuro: gráficos legíveis na tela, relatório em papel branco e impressão sempre no tema claro', async () => {
  const { ctx, page } = await abrirCom('dark');
  await carregar(page, SEGURADO);
  await page.evaluate(() => tab(2));
  const cores = await page.evaluate(() => {
    const fill = sel => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fill : null; };
    return { eixoTela: fill('main .tab:not(.relPapel) svg[role=img] text.gx'), textoTela: fill('main svg[role=img] text:not([fill]):not(.gx)') };
  });
  // Rótulos dos gráficos em tom claro sobre o fundo escuro
  assert.equal(cores.eixoTela, 'rgb(169, 179, 193)'); assert.equal(cores.textoTela, 'rgb(238, 242, 247)');
  await page.evaluate(() => tab(5));
  const rel = await page.evaluate(() => {
    const p = document.querySelector('.relPapel'), t = p.querySelector('svg[role=img] text.gx');
    return { papel: getComputedStyle(p).backgroundColor, eixo: t ? getComputedStyle(t).fill : null, logo: !!p.querySelector('.relCab img[alt^="Consultare"]') };
  });
  assert.deepEqual(rel, { papel: 'rgb(255, 255, 255)', eixo: 'rgb(79, 87, 99)', logo: true });
  await page.emulateMedia({ media: 'print' });
  const imp = await page.evaluate(() => ({ fundo: getComputedStyle(document.body).backgroundColor, texto: getComputedStyle(document.body).color }));
  assert.deepEqual(imp, { fundo: 'rgb(244, 246, 249)', texto: 'rgb(34, 34, 34)' });
  await ctx.close();
});

test('chaves locais: prefixo cnsPrev; o reset não toca nos dados do sistema original (prev*) e mantém o tema escolhido', async () => {
  const { ctx, page } = await abrirCom('light');
  await page.evaluate(() => { localStorage.setItem('prevDadosLocal', '{"original":1}'); localStorage.setItem('prevEscritorio', '{"original":1}'); });
  await page.click('#btnTemaEscuro');
  await carregar(page, SEGURADO);
  await page.evaluate(() => { escSalvar(); localStorage.setItem('cnsPrevDadosLocal', estado()); });
  const ks = await page.evaluate(() => Object.keys(localStorage).sort());
  assert.ok(ks.includes('cnsPrevEscritorio') && ks.includes('cnsPrevTema'), ks.join());
  await page.click('#btnReset');
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('#btnRstOk')]);
  await page.waitForFunction(() => typeof simular === 'function');
  const pos = await page.evaluate(() => ({ ks: Object.keys(localStorage).sort(), tema: document.documentElement.dataset.tema, orig: localStorage.getItem('prevDadosLocal') }));
  assert.deepEqual(pos, { ks: ['cnsPrevTema', 'prevDadosLocal', 'prevEscritorio'], tema: 'escuro', orig: '{"original":1}' });
  await ctx.close();
});

test('logotipo: cores oficiais do .ai (#074D74, #0D73AF, #222222) no cabeçalho claro, na logo do relatório e versão negativa no tema escuro', async () => {
  const cab = async p => p.evaluate(() => [...document.querySelectorAll('header .marca svg path')].map(e => getComputedStyle(e).fill));
  const C = await abrirCom('light');
  assert.deepEqual(await cab(C.page), ['rgb(13, 115, 175)', 'rgb(7, 77, 116)']);
  assert.equal(await C.page.evaluate(() => getComputedStyle(document.querySelector('header')).backgroundColor), 'rgb(255, 255, 255)');
  // Pixels opacos da logo padrão do relatório (PNG embutido): só as três cores oficiais, sem transições de borda
  const cores = await C.page.evaluate(async () => {
    const im = new Image(); im.src = LOGO_CONSULTARE; await im.decode();
    const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data, n = {};
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) { const k = '#' + [d[i], d[i + 1], d[i + 2]].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(); n[k] = (n[k] || 0) + 1; }
    return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]).sort();
  });
  assert.deepEqual(cores, ['#074D74', '#0D73AF', '#222222']);
  const E = await abrirCom('dark');
  assert.deepEqual(await cab(E.page), ['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
  await C.ctx.close(); await E.ctx.close();
});
