// Infraestrutura comum: servidor HTTP local do index.html e navegador Chromium (Playwright).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FIX = path.join(RAIZ, 'tests', 'fixtures');

export async function servidor(transformar = null) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    const p = path.join(RAIZ, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
    if (!p.startsWith(RAIZ) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    let corpo = fs.readFileSync(p);
    if (transformar && p.endsWith('index.html')) corpo = Buffer.from(transformar(corpo.toString('utf8'), req));
    res.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
    res.end(corpo);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/index.html`;
  return { url, fechar: () => new Promise(r => srv.close(r)), srv };
}

// Escolhas na interface (abas, subabas, seletores, caixas) ficam "apertadas" e o cálculo roda logo depois do clique.
// Como um usuário, os testes aguardam o fim do processamento antes de conferir a tela.
export const fimProcessamento = page => page.waitForFunction(() => !document.documentElement.classList.contains('processando'));
export function aguardarEscolhas(page) {
  for (const m of ['click', 'dblclick', 'check', 'uncheck', 'setChecked']) {
    const orig = page[m].bind(page);
    page[m] = async (...a) => { const r = await orig(...a); await fimProcessamento(page); return r; };
  }
  return page;
}

export async function abrir(opts = {}) {
  const s = await servidor(opts.transformar);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: false });
  const page = aguardarEscolhas(await ctx.newPage());
  const erros = [];
  page.on('pageerror', e => erros.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(s.url);
  await page.waitForFunction(() => typeof window.simular === 'function');
  return {
    page, ctx, browser, erros, url: s.url,
    async fim() { await browser.close(); await s.fechar(); },
  };
}

// Executa código no escopo global da página (acessa as constantes do script, como P, CATS e st).
export const ev = (page, codigo, arg) => page.evaluate(([c, a]) => (0, eval)(`(${c})`)(a), [codigo.toString(), arg]);

// Carrega um segurado no estado da página. rem: {'AAAA-MM': valor}; vinc: [{ini:'AAAA-MM-DD', fim, nome, tc, conta}]
export async function carregar(page, d) {
  await ev(page, (d) => {
    st.sexo = d.sexo || 'M';
    st.nasc = parseISO(d.nasc || '1970-05-10');
    st.vinc = (d.vinc || []).map((v, i) => ({ nome: v.nome || 'V' + (i + 1), ini: parseISO(v.ini), fim: parseISO(v.fim), conta: v.conta !== false, tc: v.tc !== false }));
    st.rem = {};
    for (const [k, v] of Object.entries(d.rem || {})) st.rem[kStr(k)] = v;
    st.presume = d.presume !== false; st.soRem = d.soRem !== false; st.extra = d.extra || []; st.S = d.S || null;
  }, d);
}

// Remunerações mensais constantes entre duas competências 'AAAA-MM'
export function remPeriodo(de, ate, valor, base = {}) {
  let [y, m] = de.split('-').map(Number); const [y1, m1] = ate.split('-').map(Number);
  const out = { ...base };
  while (y < y1 || (y === y1 && m <= m1)) {
    out[`${y}-${String(m).padStart(2, '0')}`] = typeof valor === 'function' ? valor(y, m) : valor;
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}
