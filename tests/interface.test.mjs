// Testes da interface: leitura de PDF do CNIS, botões, persistência, atualização, acessibilidade e desempenho.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { abrir, ev, carregar, remPeriodo, FIX } from './helpers.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const ABAS = [0, 1, 9, 2, 3, 4, 6, 7, 8, 10, 5];

let A, page;
before(async () => { A = await abrir(); page = A.page; await page.evaluate(() => localStorage.clear()); });
after(async () => { await A.fim(); });

async function enviarPDF(nome) {
  await page.evaluate(() => { const b = document.getElementById('btnPdf'); b.classList.remove('done', 'err'); delete b.dataset.ocupado; });
  await page.setInputFiles('#filePdf', path.join(FIX, nome));
  await page.waitForFunction(() => /✓|✕/.test(document.getElementById('btnPdf').textContent), null, { timeout: 30000 });
  return page.evaluate(() => ({ btn: document.getElementById('btnPdf').textContent, msg: (document.querySelector('#btnPdf ~ .btnMsg') || document.querySelector('.btnMsg') || {}).textContent || '', ler: document.getElementById('msgLer').textContent, nrem: Object.keys(st.rem).length, nvinc: st.vinc.length }));
}

test('PDF do CNIS em retrato: lê remunerações e vínculos', async () => {
  await ev(page, () => { st.rem = {}; st.vinc = []; });
  const r = await enviarPDF('cnis_retrato.pdf');
  assert.match(r.btn, /✓/);
  assert.equal(r.nvinc, 3);
  assert.equal(r.nrem, 130 + 166 + 72, 'todas as competências dos três vínculos');
  const v = await ev(page, () => [st.rem[key(1995, 3)], st.rem[key(2019, 11)], st.rem[key(2025, 12)]]);
  assert.deepEqual(v, [900, 5800, 3000]);
});

test('PDF em paisagem (/Rotate 90): mesmo resultado do retrato', async () => {
  await ev(page, () => { st.rem = {}; st.vinc = []; });
  const r = await enviarPDF('cnis_paisagem_rotate90.pdf');
  assert.match(r.btn, /✓/);
  assert.equal(r.nvinc, 3); assert.equal(r.nrem, 368);
});

test('PDF digitalizado (sem texto), com senha e arquivo que não é PDF: mensagens de erro claras', async () => {
  let r = await enviarPDF('cnis_digitalizado.pdf'); assert.match(r.btn, /✕/); assert.match(r.msg, /texto pesquisável/);
  await page.waitForTimeout(1700);
  r = await enviarPDF('cnis_senha.pdf'); assert.match(r.btn, /✕/); assert.match(r.msg, /senha/);
  await page.waitForTimeout(1700);
  r = await enviarPDF('nao_e_pdf.pdf'); assert.match(r.btn, /✕/); assert.match(r.msg, /Não foi possível ler o PDF/);
  await page.waitForTimeout(1700);
});

test('PDF sem remunerações: alerta o usuário', async () => {
  await ev(page, () => { st.rem = {}; st.vinc = []; });
  const r = await enviarPDF('cnis_sem_remuneracoes.pdf');
  assert.match(r.btn, /✓/); assert.equal(r.nrem, 0); assert.match(r.ler, /nenhuma remuneração encontrada/);
  await page.waitForTimeout(1700);
});

test('todas as abas renderizam sem erro, com CNIS vazio e carregado', async () => {
  await carregar(page, { vinc: [], rem: {} });
  for (const t of ABAS) await page.evaluate(t => tab(t), t);
  await carregar(page, { nasc: '1966-08-20', vinc: [{ ini: '1988-02-01', fim: '2009-06-30' }, { ini: '2008-01-01', fim: '2026-11-30' }], rem: remPeriodo('1994-07', '2026-11', (y) => 1500 + (y - 1994) * 120) });
  for (const t of ABAS) await page.evaluate(t => tab(t), t);
  for (const g of ['emp', 'ci', 'fac', 'cmp']) await page.evaluate(g => { tab(3); subTab(g); }, g);
  assert.deepEqual(A.erros, []);
});

test('relatório: seções I a VIII, anexos e nota de rodapé **', async () => {
  await page.evaluate(() => tab(5));
  const h = await page.$eval('#relBox', e => e.innerText);
  for (const s of ['I – Síntese', 'II – Fato', 'III – Direito', 'IV – Resultado', 'V – Planejamento', 'VI – Imposto de renda', 'VII – Revisão', 'VIII – Conclusão', 'Anexo I', 'Anexo II']) assert.ok(h.includes(s), s);
  assert.ok(h.includes('**'));
  assert.ok(!/NaN|undefined|Infinity/.test(h), 'sem NaN/undefined no relatório');
});

test('botões: estado ocupado, sucesso, erro com mensagem e clique duplo ignorado', async () => {
  await page.evaluate(() => { tab(1); document.getElementById('txt').value = ''; });
  const btn = page.locator('button', { hasText: 'Ler texto' });
  await btn.click(); await btn.click({ force: true });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === '✕ Erro'));
  assert.equal(await btn.getAttribute('aria-busy'), null);
  const msg = await btn.evaluate(b => b.nextElementSibling.textContent);
  assert.match(msg, /Cole o texto do CNIS/);
  await page.waitForTimeout(1700);
  assert.equal(await btn.textContent(), 'Ler texto');
});

test('JSON: carga inválida não altera os dados; ida e volta preserva o estado', async () => {
  await carregar(page, { nasc: '1966-08-20', vinc: [{ ini: '1988-02-01', fim: '2026-11-30' }], rem: remPeriodo('2000-01', '2000-12', 2000) });
  await page.evaluate(() => { tab(1); expJSON(); });
  const json = await page.$eval('#json', e => e.value);
  const antes = await ev(page, () => JSON.stringify({ v: st.vinc.length, r: Object.keys(st.rem).length, n: iso(st.nasc) }));
  const erro = await ev(page, () => { const el = document.getElementById('json'); el.value = '{"sexo":"F","nasc":"1999-02-31","vinc":[]}'; try { impJSON(); return null; } catch (e) { return e.message; } });
  assert.match(erro, /Nenhum dado foi alterado/);
  assert.equal(await ev(page, () => JSON.stringify({ v: st.vinc.length, r: Object.keys(st.rem).length, n: iso(st.nasc) })), antes);
  assert.equal(await ev(page, () => st.sexo), 'M', 'sexo não foi trocado pela carga inválida');
  await ev(page, (j) => { st.vinc = []; st.rem = {}; document.getElementById('json').value = j; impJSON(); }, json);
  assert.equal(await ev(page, () => JSON.stringify({ v: st.vinc.length, r: Object.keys(st.rem).length, n: iso(st.nasc) })), antes);
});

test('datas inválidas na interface: nascimento futuro rejeitado; vínculo com fim anterior ao início desconsiderado', async () => {
  await carregar(page, { nasc: '1970-01-01', vinc: [{ ini: '2000-01-01', fim: '2010-12-31' }], rem: {}, soRem: false });
  await ev(page, () => { setNasc('2099-01-01'); editV(0, 'fim', '1990-01-01'); });
  const r = await ev(page, () => ({ n: iso(st.nasc), inv: document.getElementById('nasc').getAttribute('aria-invalid'), t: simular(C(), { cat: 'parar', extras: false }).t0 }));
  assert.equal(r.n, '1970-01-01'); assert.equal(r.inv, 'true'); assert.equal(r.t, 0);
});

test('persistência: dados guardados no navegador sobrevivem ao recarregamento; opção de apagar', async () => {
  await carregar(page, { nome: 'x', nasc: '1961-03-03', vinc: [{ ini: '1990-01-01', fim: '2026-11-30' }], rem: remPeriodo('2010-01', '2010-06', 3333) });
  await page.evaluate(() => { st.nome = 'Fulano Teste'; render(); });
  await page.waitForTimeout(700);
  await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  const r = await ev(page, () => ({ nome: st.nome, n: iso(st.nasc), r: st.rem[key(2010, 3)], msg: document.getElementById('msgLocal').textContent }));
  assert.deepEqual(r, { nome: 'Fulano Teste', n: '1961-03-03', r: 3333, msg: 'Dados restaurados deste navegador.' });
  await page.evaluate(() => apagarLocal());
  await page.waitForTimeout(1200); await page.waitForFunction(() => typeof simular === 'function');
  assert.equal(await ev(page, () => st.nome), '');
  await page.evaluate(() => { document.getElementById('guardar').checked = false; setGuardar(false); st.nome = 'Não guardar'; render(); });
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  assert.equal(await ev(page, () => st.nome), '');
  await page.evaluate(() => setGuardar(true));
});

test('botão Atualizar: mesma versão informa; versão nova recarrega preservando os dados', async () => {
  const B = await abrir({ transformar: (h, req) => req.url.includes('?v=') && global.__novaVersao ? h.replace(/<meta name=versao content="[^"]+">/, '<meta name=versao content="9999-01-01.1">') : h });
  try {
    await B.page.evaluate(() => { st.nome = 'Persistir'; tab(1); });
    await B.page.click('#btnAtu');
    await B.page.waitForFunction(() => /Já na versão mais recente/.test(document.getElementById('btnAtu').textContent));
    await B.page.waitForTimeout(1700);
    global.__novaVersao = true;
    await B.page.evaluate(() => { st.nome = 'Persistir'; document.getElementById('R').value = '12345'; });
    await Promise.all([B.page.waitForNavigation(), B.page.click('#btnAtu')]);
    await B.page.waitForFunction(() => typeof simular === 'function');
    const r = await B.page.evaluate(() => ({ nome: st.nome, R: document.getElementById('R').value, btn: document.getElementById('btnAtu').textContent }));
    assert.equal(r.nome, 'Persistir'); assert.equal(r.R, '12345'); assert.match(r.btn, /dados mantidos/);
    assert.deepEqual(B.erros, []);
  } finally { global.__novaVersao = false; await B.fim(); }
});

test('acessibilidade (axe-core, WCAG 2.1 A/AA): nenhuma violação grave ou crítica em todas as abas', async () => {
  await carregar(page, { nasc: '1966-08-20', vinc: [{ ini: '1988-02-01', fim: '2026-11-30' }], rem: remPeriodo('1994-07', '2026-11', 3000) });
  await page.addScriptTag({ content: AXE });
  const viol = {};
  for (const t of ABAS) {
    await page.evaluate(t => tab(t), t);
    await page.waitForTimeout(300); // aguarda a transição de cor dos botões de navegação
    const r = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], resultTypes: ['violations'] })).violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id} (${v.nodes.length}): ${v.nodes[0].target}`));
    if (r.length) viol['aba ' + t] = r;
  }
  assert.deepEqual(viol, {});
});

test('desempenho: abrir o relatório completo com CNIS de 32 anos em menos de 4 s', async () => {
  await carregar(page, { nasc: '1966-08-20', vinc: Array.from({ length: 12 }, (_, i) => ({ ini: `${1990 + i * 3}-01-01`, fim: `${1993 + i * 3}-02-15` })), rem: remPeriodo('1994-07', '2026-11', 3000) });
  const ms = await page.evaluate(() => { const t = performance.now(); tab(5); return performance.now() - t; });
  assert.ok(ms < 4000, `${ms.toFixed(0)} ms`);
});
