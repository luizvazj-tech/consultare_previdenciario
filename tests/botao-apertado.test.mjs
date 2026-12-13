// Indicação de escolha feita e em processamento (pedido de 12/12/2026): o controle escolhido fica "apertado"
// (classe apertado + aria-busy) ANTES do cálculo, cliques repetidos são ignorados e tudo volta ao normal ao terminar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

const fimProc = page => page.waitForFunction(() => !document.documentElement.classList.contains('processando') && !document.querySelector('.apertado'));

// Observa o controle e registra o estado no instante em que ele fica apertado (antes de o tratador rodar).
async function espiar(page, sel) {
  await page.evaluate(sel => {
    const el = document.querySelector(sel); window.__esp = [];
    new MutationObserver(() => {
      if (el.classList.contains('apertado') && !window.__esp.length) window.__esp.push({
        busy: el.getAttribute('aria-busy'), proc: document.documentElement.classList.contains('processando'),
        status: document.getElementById('procStatus').textContent, aba: abaAtual(), grp: st.grp, presume: st.presume,
      });
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  }, sel);
}

async function preparar() {
  const A = await abrir();
  await carregar(A.page, { nasc: '1970-05-10', sexo: 'M', vinc: [{ ini: '1995-01-01', fim: '2026-10-31', nome: 'EMPRESA' }], rem: remPeriodo('1995-01', '2026-10', 3000) });
  await ev(A.page, () => { tab(1); });
  return A;
}

test('aba do menu: fica apertada (aria-busy, faixa de processamento) antes de trocar e volta ao normal depois', async () => {
  const A = await preparar(); const { page } = A;
  try {
    await espiar(page, 'nav#main button[data-t="2"]');
    await page.click('nav#main button[data-t="2"]');
    await fimProc(page);
    const esp = await page.evaluate(() => window.__esp);
    assert.equal(esp.length, 1, 'o botão chegou a ficar apertado');
    assert.deepEqual(esp[0], { ...esp[0], busy: 'true', proc: true, status: 'Processando…', aba: '1' }, 'apertado antes de o cálculo da aba 2 rodar');
    const depois = await page.evaluate(() => { const b = document.querySelector('nav#main button[data-t="2"]');
      return { aba: abaAtual(), busy: b.getAttribute('aria-busy'), cur: b.getAttribute('aria-current'), proc: b.dataset.proc || null, status: document.getElementById('procStatus').textContent }; });
    assert.deepEqual(depois, { aba: '2', busy: null, cur: 'page', proc: null, status: 'Concluído.' });
    assert.deepEqual(A.erros, []);
  } finally { await A.fim(); }
});

test('subaba do planejamento: clique duplo processa uma vez só; a escolha fica marcada', async () => {
  const A = await preparar(); const { page } = A;
  try {
    await ev(page, () => { tab(3); window.__n = 0; const f = window.subTab; window.subTab = g => { window.__n++; return f(g); }; });
    await espiar(page, '.sub button[data-g=ci]');
    await page.dblclick('.sub button[data-g=ci]');
    await fimProc(page);
    const r = await page.evaluate(() => ({ n: window.__n, grp: st.grp, esp: window.__esp[0] }));
    assert.equal(r.n, 1, 'subTab chamado uma única vez');
    assert.equal(r.grp, 'ci');
    assert.equal(r.esp.busy, 'true');
    assert.notEqual(r.esp.grp, 'ci', 'apertado antes de processar');
    assert.deepEqual(A.erros, []);
  } finally { await A.fim(); }
});

test('caixa de marcar com recálculo: apertada durante o processamento e o valor escolhido é aplicado', async () => {
  const A = await preparar(); const { page } = A;
  try {
    const antes = await ev(page, () => st.presume);
    await espiar(page, '#presume');
    await page.click('#presume');
    await fimProc(page);
    const r = await page.evaluate(() => ({ presume: st.presume, esp: window.__esp[0], busy: document.getElementById('presume').getAttribute('aria-busy') }));
    assert.equal(r.presume, !antes);
    assert.equal(r.esp.busy, 'true');
    assert.equal(r.esp.presume, antes, 'apertada antes de o tratador rodar');
    assert.equal(r.busy, null);
  } finally { await A.fim(); }
});

test('botões que já usam acao() e eventos sintéticos não são interceptados; ações programáticas continuam síncronas', async () => {
  const A = await preparar(); const { page } = A;
  try {
    const r = await ev(page, () => {
      const b = document.querySelector('nav#main button[data-t="4"]'); b.click(); // clique sintético (não confiável): roda na hora
      const sint = abaAtual();
      const fora = ['acao($(\'#x\'),()=>1)', 'mudarOrdComp(this,{c:\'alfa\'})', '$(\'#filePdf\').click()', 'abrirReset()'].every(h => PROC_FORA.test(h));
      return { sint, fora, proc: procOcupado() };
    });
    assert.deepEqual(r, { sint: '4', fora: true, proc: false });
  } finally { await A.fim(); }
});

test('marca de apertado e aviso "Processando…" visíveis e com contraste nos temas claro e escuro', async () => {
  const A = await preparar(); const { page } = A;
  try {
    for (const tema of ['claro', 'escuro']) {
      const r = await page.evaluate(tema => {
        document.documentElement.setAttribute('data-tema', tema);
        const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ct = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => p - q); return (y + 0.05) / (x + 0.05); };
        const fundo = getComputedStyle(document.body).backgroundColor;
        const sel = document.getElementById('presume'); sel.classList.add('apertado');
        const contorno = getComputedStyle(sel).outlineColor, estilo = getComputedStyle(sel).outlineStyle; sel.classList.remove('apertado');
        sel.classList.add('escolhido'); const verde = getComputedStyle(sel).outlineColor; sel.classList.remove('escolhido');
        document.documentElement.classList.add('processando');
        const av = document.getElementById('procAviso'), cs = getComputedStyle(av);
        const res = { estilo, contorno: ct(contorno, fundo), verde: ct(verde, fundo), aviso: ct(cs.color, cs.backgroundColor), display: cs.display, barra: getComputedStyle(document.getElementById('procBarra')).opacity };
        document.documentElement.classList.remove('processando');
        return res;
      }, tema);
      assert.equal(r.estilo, 'solid', tema);
      assert.ok(r.contorno >= 3, `${tema}: contorno do apertado ${r.contorno.toFixed(2)}:1`);
      assert.ok(r.verde >= 3, `${tema}: contorno verde ${r.verde.toFixed(2)}:1`);
      assert.ok(r.aviso >= 4.5, `${tema}: texto do aviso ${r.aviso.toFixed(2)}:1`);
      assert.equal(r.display, 'flex'); assert.equal(r.barra, '1');
    }
  } finally { await A.fim(); }
});
