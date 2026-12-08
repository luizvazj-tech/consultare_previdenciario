// Testes da competência exata nas inconsistências e do gerador de peças (aba "Peças e requerimentos").
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; await page.evaluate(() => localStorage.clear()); });
after(async () => { await A.fim(); });

// Segurado com competências ausentes dentro do vínculo, vínculo sem remuneração, intervalo sem registro e competências abaixo do mínimo.
async function cenario() {
  const rem = { ...remPeriodo('2000-01', '2004-12', 2000), ...remPeriodo('2008-01', '2026-10', 3000) };
  delete rem['2002-05']; delete rem['2002-06']; rem['2021-03'] = 900; rem['2021-04'] = 800;
  await carregar(page, { nasc: '1962-04-15', vinc: [
    { ini: '2000-01-01', fim: '2004-12-31', nome: 'ACME LTDA' },
    { ini: '2008-01-01', fim: '2026-10-31', nome: 'BETA S/A' },
    { ini: '1995-01-01', fim: '1996-12-31', nome: 'GAMA ME' }], rem });
  await page.evaluate(() => { st.vinc[0].seq = 3; document.getElementById('txt').value =
    '3 123.45678.90-1 12.345.678/0001-90 ACME LTDA Empregado 01/01/2000 31/12/2004 12/2004 PEXT\n03/2003 2.000,00 IREM-INDPEND\n04/2003 2.000,00 IREM-INDPEND\n'; });
}
const zipLer = (buf) => { // leitor mínimo de ZIP sem compressão (método 0), com conferência do CRC-32
  const out = {}; let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const met = buf.readUInt16LE(p + 8), crc = buf.readUInt32LE(p + 14), tam = buf.readUInt32LE(p + 18), n = buf.readUInt16LE(p + 26), x = buf.readUInt16LE(p + 28);
    const nome = buf.toString('utf8', p + 30, p + 30 + n); const d = buf.subarray(p + 30 + n + x, p + 30 + n + x + tam);
    assert.equal(met, 0); assert.equal(zlib.crc32(d), crc, 'CRC de ' + nome); out[nome] = d.toString('utf8'); p += 30 + n + x + tam;
  }
  assert.equal(buf.readUInt32LE(p), 0x02014b50, 'diretório central após os arquivos'); return out;
};

test('inconsistências: cada apontamento traz a competência (mês/ano) e o vínculo exatos', async () => {
  await cenario();
  const L = await ev(page, () => inconsistencias(C()).map(x => ({ cod: x.cod, vinc: x.vinc, comp: x.comp, n: x.nComp, desc: x.desc, esc: x.escopo || '' })));
  const ach = (f) => L.find(f);
  assert.ok(ach(x => x.cod === 'Sem remuneração' && x.comp === '05/2002 a 06/2002' && x.n === 2 && x.vinc === 'ACME LTDA'), 'competências ausentes dentro do vínculo');
  assert.ok(ach(x => x.cod === 'Sem remuneração' && x.comp === '01/1995 a 12/1996' && x.n === 24 && x.vinc === 'GAMA ME' && x.esc === 'todo o vínculo'), 'vínculo inteiro sem remuneração');
  assert.ok(ach(x => x.cod === 'Abaixo do mínimo' && x.comp === '03/2021 a 04/2021' && x.vinc === 'BETA S/A'), 'abaixo do mínimo identifica o vínculo');
  const sr = ach(x => x.cod === 'Sem registro' && x.comp === '01/2005 a 12/2007');
  assert.ok(sr && /entre o término de Seq\. 3 – ACME LTDA .* e o início de BETA S\/A/.test(sr.desc), 'intervalo sem registro situado entre os vínculos vizinhos');
  assert.ok(ach(x => x.cod === 'PEXT' && x.vinc.startsWith('Seq. 3 – ACME LTDA') && x.comp === '01/2000 a 12/2004' && x.n === 60), 'indicador do vínculo abrange todo o período, localizado pelo seq');
  assert.ok(ach(x => x.cod === 'IREM-INDPEND' && x.comp === '03/2003 a 04/2003' && x.n === 2), 'indicadores da mesma sigla no mesmo vínculo agrupados por competência');
  await page.evaluate(() => tab(6));
  const h = await page.evaluate(() => document.getElementById('incBox').innerHTML);
  assert.match(h, /Competência\(s\) com problema/); assert.match(h, /05\/2002 a 06\/2002/); assert.match(h, /Valor no CNIS: 03\/2021 R\$(&nbsp;|\s)900,00/);
  assert.match(h, /Gerar peça/);
  const rel = await page.evaluate(() => { tab(5); return document.getElementById('relBox').innerHTML; });
  assert.ok(!/Gerar peça|onclick/.test(rel.split('Anexo II')[1] || ''), 'relatório sem botões no anexo de inconsistências');
  assert.deepEqual(A.erros, []);
});

test('peças: os cinco modelos saem preenchidos, com base legal, quadro de competências e marcação **', async () => {
  await cenario();
  await page.evaluate(() => { tab(10); pecaMarcar('todas'); Object.assign(PEC.dados, { nome: 'Maria <b>Teste</b> & Cia', cpf: '529.982.247-25', adv: 'Dra. Ana', oab: '123.456/SP', der: '2025-03-01', indef: '2026-11-20', nb: '123.456.789-0', subsecao: 'Campinas/SP' }); });
  const n = await ev(page, () => PEC.sel.length);
  for (const t of ['req', 'emp', 'rec', 'dec', 'apo']) {
    const r = await page.evaluate(t => { PEC.tipo = t; PEC.editado = false; pecaGerar(); const d = document.getElementById('pecaDoc'); return { h: d.innerHTML, t: d.innerText, linhas: d.querySelectorAll('table')[0] ? d.querySelectorAll('table')[0].rows.length : 0 }; }, t);
    assert.ok(!/undefined|NaN|\[object|Infinity/.test(r.h), t + ': sem valores indefinidos');
    assert.ok(r.h.includes('Maria &lt;b&gt;Teste&lt;/b&gt; &amp; Cia') && !r.h.includes('<b>Teste</b>'), t + ': dados do cliente escapados');
    assert.match(r.t, /05\/2002 a 06\/2002/, t + ': competência exata');
    assert.match(r.t, /art\. 29-A, (caput|§ 2º)/, t + ': base legal do CNIS');
    assert.match(r.t, /\*\*/, t + ': pontos a confirmar marcados com **');
    assert.match(r.t, /Notas de conferência/, t + ': nota final');
    assert.equal(r.linhas, n + 1, t + ': quadro com uma linha por apontamento');
  }
  const ini = await page.evaluate(() => { PEC.tipo = 'apo'; pecaGerar(); return document.getElementById('pecaDoc').innerText; });
  assert.match(ini, /Tema 995/); assert.match(ini, /RE 631\.240/); assert.match(ini, /art\. 3º, caput e § 3º, da Lei 10\.259\/2001/); assert.match(ini, /Prioridade de tramitação/);
  const emp = await page.evaluate(() => { PEC.tipo = 'emp'; pecaGerar(); return document.getElementById('pecaDoc').innerText; });
  assert.match(emp, /Modelo de declaração do empregador/i); assert.match(emp, /art\. 19-B, § 4º, do Decreto 3\.048\/1999/);
  const conf = await page.evaluate(() => document.getElementById('pecaConf').innerText);
  assert.match(conf, /campos? a preencher/); assert.match(conf, /trechos? a conferir/);
  assert.deepEqual(A.erros, []);
});

test('peças: sugestão do documento, prazo do recurso e valor da causa', async () => {
  await cenario();
  const r = await page.evaluate(() => { tab(10); const L = pecaLista(); const semi = L.filter(x => x.guia === 'semrem');
    PEC.dados.indef = ''; PEC.dados.prot = ''; const a = tipoSugerido(semi); const b = tipoSugerido(L);
    PEC.dados.indef = iso(new Date(+HOJE - 10 * 864e5)); const c = tipoSugerido(L);
    PEC.dados.indef = iso(new Date(+HOJE - 90 * 864e5)); PEC.dados.nb = ''; PEC.dados.especie = ''; const d = tipoSugerido(L); PEC.dados.nb = '1'; const e = tipoSugerido(L);
    PEC.dados.indef = iso(new Date(+HOJE - 10 * 864e5)); PEC.tipo = 'apo'; PEC.dados.der = iso(new Date(+HOJE - 400 * 864e5)); pecaResumo();
    return { a, b, c, d, e, res: document.getElementById('pecaResumo').innerText, v: pecaValorCausa().v }; });
  assert.deepEqual([r.a, r.b, r.c, r.d, r.e], ['emp', 'req', 'rec', 'dec', 'apo']);
  assert.match(r.res, /prazo termina em \d{2}\/\d{2}\/\d{4} \(20 dias restantes/);
  assert.match(r.res, /Valor da causa sugerido/); assert.ok(r.v > 0);
});

test('peças pela interface: botão da aba Inconsistências, edição, Word (.docx) válido, impressão e persistência', async () => {
  await cenario();
  await page.evaluate(() => { localStorage.removeItem('cnsPrevPecas'); PEC.sel = []; PEC.html = ''; PEC.editado = false; tab(6); });
  await page.evaluate(() => [...document.querySelectorAll('#incBox button')].find(b => /Gerar peça/.test(b.textContent)).click());
  const s = await ev(page, () => ({ aba: document.querySelector('nav#main button.on').dataset.t, sel: PEC.sel.length, marc: document.querySelectorAll('#pecaSel input:checked').length }));
  assert.deepEqual(s, { aba: '10', sel: 1, marc: 1 });
  await page.click('#btnPecaGerar');
  await page.waitForFunction(() => /✓/.test(document.getElementById('btnPecaGerar').textContent));
  // edição livre do texto antes de exportar
  await page.evaluate(() => { const d = document.getElementById('pecaDoc'); d.insertAdjacentHTML('beforeend', '<p>Parágrafo incluído pelo advogado.</p>'); pecaEditou(); });
  const b64 = await page.evaluate(() => { const u = pecaDocxBytes(document.getElementById('pecaDoc')); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); });
  const z = zipLer(Buffer.from(b64, 'base64'));
  assert.deepEqual(Object.keys(z).sort(), ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml']);
  const xmlOk = await page.evaluate(xs => xs.every(x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')), Object.values(z));
  assert.ok(xmlOk, 'XML bem formado');
  assert.match(z['word/document.xml'], /Parágrafo incluído pelo advogado\./); assert.match(z['word/document.xml'], /<w:tbl>/); assert.match(z['word/document.xml'], /w:highlight/);
  await page.click('#btnPecaDocx'); await page.waitForFunction(() => /✓/.test(document.getElementById('btnPecaDocx').textContent));
  // impressão: só o documento (classe printPeca durante a impressão)
  const imp = await page.evaluate(() => { let durante = null; const o = window.print; window.print = () => { durante = document.body.classList.contains('printPeca'); }; pecaImprimir(); window.print = o; dispatchEvent(new Event('afterprint')); return { durante, depois: document.body.classList.contains('printPeca') }; });
  assert.deepEqual(imp, { durante: true, depois: false });
  // gerar de novo após edição pede confirmação (aceita no teste) e substitui o texto
  await page.click('#btnPecaGerar'); await page.waitForFunction(() => /✓/.test(document.getElementById('btnPecaGerar').textContent));
  assert.ok(!(await ev(page, () => document.getElementById('pecaDoc').innerText)).includes('Parágrafo incluído'));
  // rascunho guardado no navegador e restaurado; desligar a guarda apaga
  await page.evaluate(() => { PEC.dados.adv = 'Dra. Persistente'; pecaSalvar(); });
  await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  const p = await page.evaluate(() => { tab(10); return { adv: PEC.dados.adv, doc: document.getElementById('pecaDoc').innerText.length > 500 }; });
  assert.deepEqual(p, { adv: 'Dra. Persistente', doc: true });
  await page.evaluate(() => setGuardar(false)); assert.equal(await ev(page, () => localStorage.getItem('cnsPrevPecas')), null);
  await page.evaluate(() => setGuardar(true));
  // erro claro ao exportar sem documento
  await page.evaluate(() => { PEC.html = ''; document.getElementById('pecaDoc').innerHTML = ''; });
  await page.click('#btnPecaDocx'); await page.waitForFunction(() => /✕/.test(document.getElementById('btnPecaDocx').textContent));
  assert.match(await ev(page, () => document.querySelector('#btnPecaDocx ~ .btnMsg').textContent), /Gere o documento/);
  assert.deepEqual(A.erros, []);
});

test('peças: rascunho guardado é saneado (sem scripts nem atributos de evento) e troca de cliente limpa os dados', async () => {
  const r = await page.evaluate(() => { const h = pecaLimpa('<p onclick="x()">ok<script>alert(1)</script><img src=x onerror=alert(1)></p>'); return h; });
  assert.equal(r, '<p>ok</p>');
  const t = await page.evaluate(() => { PEC.cli = 'outro'; PEC.dados.nome = 'Anterior'; PEC.html = '<p>x</p>'; ESC.ativo = null; pecaPrefill(); return { nome: PEC.dados.nome, html: PEC.html, cli: PEC.cli }; });
  assert.equal(t.html, ''); assert.equal(t.cli, null); assert.notEqual(t.nome, 'Anterior');
});
