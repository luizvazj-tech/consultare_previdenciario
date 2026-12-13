// Relatório com identidade do escritório: logo, responsável pelo estudo, impressão/PDF e Word (.docx) gerado no navegador.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); });
after(async () => { await A.fim(); });

const zipLer = (buf) => { // ZIP sem compressão (método 0), com conferência do CRC-32; devolve Buffers
  const out = {}; let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const met = buf.readUInt16LE(p + 8), crc = buf.readUInt32LE(p + 14), tam = buf.readUInt32LE(p + 18), n = buf.readUInt16LE(p + 26), x = buf.readUInt16LE(p + 28);
    const nome = buf.toString('utf8', p + 30, p + 30 + n); const d = buf.subarray(p + 30 + n + x, p + 30 + n + x + tam);
    assert.equal(met, 0); assert.equal(zlib.crc32(d), crc, 'CRC de ' + nome); out[nome] = d; p += 30 + n + x + tam;
  }
  assert.equal(buf.readUInt32LE(p), 0x02014b50, 'diretório central após os arquivos'); return out;
};
async function cenario() {
  await page.evaluate(() => { const d = document.getElementById('relCfg'); if (d) d.open = true; });
  await carregar(page, { nasc: '1966-08-20', vinc: [{ ini: '1988-02-01', fim: '2009-06-30', nome: 'EMPRESA A' }, { ini: '2008-01-01', fim: '2026-11-30', nome: 'EMPRESA B' }], rem: remPeriodo('1994-07', '2026-11', (y) => 1500 + (y - 1994) * 120) });
  await page.evaluate(() => { st.nome = 'SEGURADO FICTÍCIO'; tab(5); document.getElementById('relCfg').open = true; });
}
const docx = async () => zipLer(Buffer.from(await page.evaluate(async () => { const u = await relDocxBytes(); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); }), 'base64'));
const xmlOk = (z) => page.evaluate(xs => xs.every(x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')), Object.entries(z).filter(([n]) => /\.(xml|rels)$/.test(n)).map(([, d]) => d.toString('utf8')));

test('relatório: logo Consultare padrão e responsável no cabeçalho e na assinatura, guardados e restaurados após recarregar', async () => {
  await cenario();
  assert.ok(await page.$eval('#relCfg', d => d.open), 'configuração aberta enquanto não há responsável');
  await page.fill('#relResp', 'Dra. Responsável Teste'); await page.fill('#relCargo', 'Advogada'); await page.fill('#relOab', 'OAB/SP 123.456'); await page.fill('#relCidade', 'São Paulo/SP');
  const cab = await page.$eval('.relCab', e => ({ txt: e.innerText, img: e.querySelector('img')?.getAttribute('src').slice(0, 22), alt: e.querySelector('img')?.alt }));
  assert.equal(cab.img, 'data:image/png;base64,'); assert.match(cab.alt, /Consultare/);
  assert.match(cab.txt, /Responsável pelo estudo: Dra\. Responsável Teste/); assert.match(cab.txt, /Advogada · OAB\/SP 123\.456/);
  const as = await page.$eval('.relAssin', e => e.innerText);
  assert.match(as, /São Paulo\/SP, \d+ de \w+ de \d{4}\./); assert.match(as, /Dra\. Responsável Teste/); assert.match(as, /Consultare/);
  // o corpo do relatório continua o mesmo (seções I a VIII), sem NaN
  const corpo = await page.$eval('#relCorpo', e => e.innerText);
  for (const s of ['I – Síntese', 'VIII – Conclusão', 'Anexo II']) assert.ok(corpo.includes(s), s);
  // guarda mesmo com "Guardar automaticamente" desligado (dado do escritório, não do cliente)
  await page.evaluate(() => setGuardar(false));
  await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  await cenario();
  assert.deepEqual(await page.evaluate(() => [$('#relResp').value, $('#relOab').value, REL.logo]), ['Dra. Responsável Teste', 'OAB/SP 123.456', 'padrao']);
  await page.evaluate(() => { setGuardar(true); $('#relCfg').open = true; });
  // desligar cabeçalho e assinatura; sem logo, o nome do escritório sai em texto
  await page.uncheck('#relNoCab'); await page.uncheck('#relNoAssin');
  assert.equal(await page.$$eval('.relCab,.relAssin', l => l.length), 0);
  await page.check('#relNoCab'); await page.check('#relNoAssin'); await page.selectOption('#relLogoModo', 'nenhuma');
  assert.equal(await page.$eval('.relCab', e => e.querySelector('img') ? 'img' : e.querySelector('.relEsc').textContent), 'Consultare');
  await page.selectOption('#relLogoModo', 'padrao');
  assert.deepEqual(A.erros, []);
});

test('relatório: impressão/PDF só com o relatório, rodapé com responsável e paginação, estado restaurado depois', async () => {
  await cenario();
  const r = await page.evaluate(() => { let d = null; const o = window.print; const t0 = document.title;
    window.print = () => { d = { cls: document.body.classList.contains('printRel'), css: document.getElementById('relPrintCss')?.textContent, tit: document.title }; };
    relImprimir(); window.print = o; dispatchEvent(new Event('afterprint'));
    return { d, depois: document.body.classList.contains('printRel'), css: !!document.getElementById('relPrintCss'), tit: document.title === t0 }; });
  assert.equal(r.d.cls, true); assert.match(r.d.css, /@bottom-left\{content:"Responsável pelo estudo: Dra\. Responsável Teste · OAB\/SP 123\.456 · Emitido em/);
  assert.match(r.d.css, /counter\(page\) " de " counter\(pages\)/); assert.match(r.d.tit, /^relatorio-previdenciario-segurado-ficticio-\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual([r.depois, r.css, r.tit], [false, false, true]);
  // PDF real (Chromium): cabeçalho repetido em todas as páginas e só o relatório visível
  await page.evaluate(() => { document.body.classList.add('printRel'); const s = document.createElement('style'); s.id = 'relPrintCss'; s.textContent = '@page{size:A4;margin:14mm 15mm 16mm 15mm}'; document.head.append(s); });
  await page.emulateMedia({ media: 'print' });
  const vis = await page.evaluate(() => ({ nav: getComputedStyle(document.querySelector('nav#main')).display, cfg: getComputedStyle(document.querySelector('#relCfg').closest('.card')).display, thead: getComputedStyle(document.querySelector('table.relPg>thead')).display }));
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await page.emulateMedia({ media: 'screen' }); await page.evaluate(() => { document.body.classList.remove('printRel'); document.getElementById('relPrintCss').remove(); });
  assert.deepEqual(vis, { nav: 'none', cfg: 'none', thead: 'table-header-group' });
  assert.ok((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length >= 3, 'relatório com várias páginas');
  // erro claro sem relatório gerado
  await page.evaluate(() => { document.getElementById('relCorpo').innerHTML = ''; });
  await page.click('#btnRelPdf'); await page.waitForFunction(() => /✕/.test(document.getElementById('btnRelPdf').textContent));
  assert.match(await page.$eval('#btnRelPdf ~ .btnMsg', e => e.textContent), /ainda não foi gerado/);
  assert.deepEqual(A.erros, []);
});

test('relatório: Word (.docx) válido, com logo e responsável no cabeçalho, rodapé paginado, gráficos e assinatura', async () => {
  await cenario();
  const nSvg = await page.$$eval('#relCorpo svg', l => l.length);
  const z = await docx();
  const nomes = Object.keys(z);
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/header1.xml', 'word/footer1.xml', 'word/_rels/header1.xml.rels', 'word/media/logo.png']) assert.ok(nomes.includes(n), n);
  assert.equal(nomes.filter(n => /media\/grafico\d+\.png$/.test(n)).length, nSvg, 'um PNG por gráfico');
  for (const [n, d] of Object.entries(z)) if (n.endsWith('.png')) assert.equal(d.subarray(1, 4).toString(), 'PNG', n);
  assert.ok(await xmlOk(z), 'XML bem formado');
  const s = n => z[n].toString('utf8');
  assert.match(s('word/header1.xml'), /r:embed="rIdLogo"/); assert.match(s('word/header1.xml'), /Responsável pelo estudo: Dra\. Responsável Teste/);
  assert.match(s('word/footer1.xml'), /PAGE/); assert.match(s('word/footer1.xml'), /NUMPAGES/); assert.match(s('word/footer1.xml'), /OAB\/SP 123\.456/);
  const doc = s('word/document.xml');
  assert.match(doc, /headerReference/); assert.match(doc, /I – Síntese/); assert.match(doc, /VIII – Conclusão/); assert.match(doc, /Dra\. Responsável Teste/);
  assert.equal((doc.match(/<wp:inline/g) || []).length, nSvg); assert.ok(!/<w:t[^>]*>[^<]*(NaN|undefined)/.test(doc));
  const ids = [...doc.matchAll(/r:embed="([^"]+)"/g)].map(m => m[1]); const rels = s('word/_rels/document.xml.rels');
  for (const id of ids) assert.ok(rels.includes(`Id="${id}"`), 'relação ' + id);
  // sem cabeçalho: nenhuma parte de cabeçalho nem logo
  await page.uncheck('#relNoCab');
  const z2 = await docx();
  assert.ok(!Object.keys(z2).some(n => /header|logo/.test(n))); assert.ok(!/headerReference/.test(z2['word/document.xml'].toString()));
  assert.ok(await xmlOk(z2));
  await page.check('#relNoCab');
  await page.click('#btnRelDocx'); await page.waitForFunction(() => /✓/.test(document.getElementById('btnRelDocx').textContent));
  assert.deepEqual(A.erros, []);
});

test('relatório: logo própria (SVG convertido em PNG), formato inválido recusado, escritório sincronizado e backup', async () => {
  await cenario();
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40"><rect width="120" height="40" fill="#D4AF6A"/><text x="10" y="26" font-size="16">ESCRITÓRIO</text></svg>';
  await page.setInputFiles('#relLogoArq', { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
  await page.waitForFunction(() => /✓/.test(document.getElementById('btnRelLogo').textContent));
  const l = await page.evaluate(() => ({ modo: REL.logo, png: REL.logoImg.slice(0, 22), cab: document.querySelector('.relCab img').src === REL.logoImg, sel: $('#relLogoModo').value, guard: JSON.parse(localStorage.getItem('cnsPrevRelatorio')).logo }));
  assert.deepEqual(l, { modo: 'propria', png: 'data:image/png;base64,', cab: true, sel: 'propria', guard: 'propria' });
  const dim = await page.evaluate(async () => { const i = await relImg(REL.logoImg); return [i.naturalWidth, i.naturalHeight]; });
  assert.deepEqual(dim, [900, 300], 'SVG ampliado até 900×300 mantendo proporção');
  await page.waitForFunction(() => !document.getElementById('btnRelLogo').dataset.ocupado);
  await page.setInputFiles('#relLogoArq', { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await page.waitForFunction(() => /✕/.test(document.getElementById('btnRelLogo').textContent));
  assert.match(await page.$eval('#btnRelLogo ~ .btnMsg', e => e.textContent), /PNG, JPG ou SVG/);
  assert.equal(await page.evaluate(() => REL.logo), 'propria');
  // logo guardada adulterada (não PNG) é descartada
  assert.deepEqual(await page.evaluate(() => { const r = { ...REL }; relAplicar({ ...r, logoImg: 'data:text/html;base64,PHNjcmlwdD4=' }); const o = [REL.logo, REL.logoImg]; relAplicar(r); return o; }), ['padrao', '']);
  // nome do escritório: um só valor para o painel e o relatório
  await page.fill('#relEscIn', 'Consultare Advocacia'); await page.dispatchEvent('#relEscIn', 'change');
  assert.deepEqual(await page.evaluate(() => [ESC.escritorio.nome, REL.esc, $('#marcaTxt').textContent]), ['Consultare Advocacia', 'Consultare Advocacia', 'Consultare Advocacia']);
  // backup completo leva a identidade do relatório
  const bk = await page.evaluate(() => { let blob; const o = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return o(b); }; exportarBackup(); URL.createObjectURL = o; return blob.text(); });
  assert.equal(JSON.parse(bk).relatorio.resp, 'Dra. Responsável Teste');
  assert.deepEqual(A.erros, []);
});

test('reset: identidade do relatório apagada por padrão e mantida só se marcada a opção', async () => {
  await page.evaluate(() => { relSalvar(); tab(1); });
  await page.click('#btnReset'); await page.check('#rstManterRel');
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('#btnRstOk')]);
  await page.waitForFunction(() => typeof simular === 'function');
  const a = await page.evaluate(() => ({ ch: Object.keys(localStorage).filter(k => k.startsWith('cnsPrev')), resp: REL.resp, esc: ESC.escritorio.nome, aviso: document.querySelector('#rstAviso').textContent, cli: ESC.clientes.length }));
  assert.deepEqual(a.ch, ['cnsPrevRelatorio']); assert.equal(a.resp, 'Dra. Responsável Teste'); assert.equal(a.esc, 'Consultare Advocacia'); assert.match(a.aviso, /exceto a identidade do relatório/); assert.equal(a.cli, 0);
  // sem marcar: apaga tudo
  await page.click('#btnReset'); assert.equal(await page.$eval('#rstManterRel', e => e.checked), false);
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('#btnRstOk')]);
  await page.waitForFunction(() => typeof simular === 'function');
  const b = await page.evaluate(() => ({ ch: Object.keys(localStorage).filter(k => k.startsWith('cnsPrev')), resp: REL.resp, esc: ESC.escritorio.nome }));
  assert.deepEqual(b, { ch: [], resp: '', esc: 'Consultare' });
  assert.deepEqual(A.erros, []);
});

test('relatório: quadro explicativo marca cada regra do caso (verde, amarelo, vermelho) na tela e no Word', async () => {
  await cenario();
  const q = await page.evaluate(() => { const h = [...document.querySelectorAll('#relCorpo th')].find(th => th.textContent === 'Indicação no caso'); const t = h.closest('table');
    return [...t.rows].slice(1).map(r => ({ c: r.className, t: r.cells[0].innerText.trim() })); });
  assert.ok(q.length > 5);
  assert.ok(q.every(r => /^sem-(verde|amar|verm)$/.test(r.c)), 'toda regra recebe uma cor');
  assert.equal(q.filter(r => r.c === 'sem-verde').length, 1, 'uma única regra mais indicada');
  for (const r of q) assert.match(r.t, { 'sem-verde': /Mais indicada/, 'sem-amar': /Pode se aplicar/, 'sem-verm': /Não se aplica/ }[r.c]);
  const z = await docx(); assert.ok(await xmlOk(z));
  const doc = z['word/document.xml'].toString('utf8');
  assert.match(doc, /w:fill="1B6E36"/, 'tecla verde no Word'); assert.match(doc, /w:fill="B3261E"/, 'tecla vermelha no Word'); assert.match(doc, /w:fill="DDEEE2"/, 'linha verde tingida no Word');
});
