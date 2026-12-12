// Testes da página inicial do escritório: cadastro a partir do CNIS, fichas com várias análises, comparação,
// salvaguardas contra mistura de clientes, persistência local (LGPD), exportação/importação e painéis.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { abrir, ev, carregar, remPeriodo, FIX } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; await page.evaluate(() => { localStorage.clear(); apagarBase(); }); });
after(async () => { await A.fim(); });

// Texto no formato extraído do PDF real do Meu INSS (dados fictícios; CPF de teste com dígitos válidos)
const CAB = 'Página 1 de 3\nINSS\nCNIS - Cadastro Nacional de Informações Sociais\nExtrato Previdenciário\n'
  + 'Identificação do Filiado\nNIT: 123.45678.90-1 CPF: 529.982.247-25 Nome: MARIA DE TESTE SILVA\n'
  + 'Data de nascimento: 14/02/1968 Nome da mãe: JOANA DE TESTE\nRelações Previdenciárias\n';

async function esperaBotao(sel) {
  await page.waitForFunction(s => /✓|✕/.test(document.querySelector(s).textContent), sel, { timeout: 30000 });
  const t = await page.$eval(sel, b => b.textContent);
  await page.waitForTimeout(1700);
  return t;
}

test('identCNIS: lê NIT, CPF, nome, nascimento e nome da mãe (layout do Meu INSS e linha única)', async () => {
  const r = await ev(page, (t) => [identCNIS(t), identCNIS('Identificação do Filiado NIT: 123.45678.90-1 Nome: SEGURADO FICTICIO DE TESTE Data de nascimento: 10/05/1970\nRelações Previdenciárias'), identCNIS('')], CAB);
  assert.deepEqual(r[0], { nit: '123.45678.90-1', cpf: '529.982.247-25', nome: 'MARIA DE TESTE SILVA', nasc: '1968-02-14', mae: 'JOANA DE TESTE' });
  assert.deepEqual(r[1], { nit: '123.45678.90-1', nome: 'SEGURADO FICTICIO DE TESTE', nasc: '1970-05-10' });
  assert.deepEqual(r[2], {});
  const v = await ev(page, () => [cpfValido('529.982.247-25'), cpfValido('111.111.111-11'), cpfValido('529.982.247-26'), cpfValido('123')]);
  assert.deepEqual(v, [true, false, false, false]);
});

test('Início é a página aberta por padrão e renderiza sem erros com a base vazia', async () => {
  await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  assert.equal(await page.evaluate(() => document.querySelector('nav#main button.on').dataset.t), '0');
  assert.match(await page.$eval('#cliT', e => e.textContent), /Nenhum cliente cadastrado/);
  assert.match(await page.$eval('#cliBar', e => e.textContent), /Nenhum cliente em atendimento/);
  assert.deepEqual(A.erros, []);
});

test('importar PDF no Início: cadastro pré-preenchido pelo CNIS, sexo obrigatório, ficha com 1ª análise', async () => {
  await carregar(page, { nasc: '1990-01-01', vinc: [{ ini: '2010-01-01', fim: '2011-01-01' }], rem: { '1991-05': 1234 } });
  await page.evaluate(() => tab(0));
  await page.setInputFiles('#filePdfCli', path.join(FIX, 'cnis_retrato.pdf'));
  assert.match(await esperaBotao('#btnPdfCli'), /✓/);
  const f = await page.evaluate(() => ({ nome: $('#cc_nome').value, nit: $('#cc_nit').value, nasc: $('#cc_nasc').value, sexo: $('#cc_sexo').value, selos: document.querySelectorAll('#pendCard .org.cnis').length, nrem: Object.keys(st.rem).length, r1234: st.rem[key(1991, 5)] }));
  assert.equal(f.nome, 'SEGURADO FICTICIO DE TESTE'); assert.equal(f.nit, '123.45678.90-1'); assert.equal(f.nasc, '1970-05-10');
  assert.equal(f.sexo, ''); assert.ok(f.selos >= 3, 'campos marcados como lidos do CNIS');
  assert.equal(f.nrem, 368, 'dados do atendimento anterior não se misturam'); assert.equal(f.r1234, undefined);
  const btn = page.locator('#pendCard button', { hasText: 'Confirmar cadastro' });
  await btn.click(); await page.waitForFunction(() => /✕/.test([...document.querySelectorAll('#pendCard button')].map(b => b.textContent).join()));
  assert.match(await btn.evaluate(b => b.nextElementSibling.textContent), /sexo/);
  await page.waitForTimeout(1700);
  await page.selectOption('#cc_sexo', 'M');
  await btn.click(); await page.waitForTimeout(400);
  const r = await ev(page, () => { const c = ESC.clientes[0]; return { n: ESC.clientes.length, ativo: ESC.ativo === c.id, an: c.analises.length, org: c.origem.nome, nasc: iso(st.nasc), sexo: st.sexo, res: c.analises[0].res, txt: !!c.analises[0].snap.campos.txt }; });
  assert.equal(r.n, 1); assert.ok(r.ativo); assert.equal(r.an, 1); assert.equal(r.org, 'cnis'); assert.equal(r.nasc, '1970-05-10'); assert.equal(r.sexo, 'M');
  assert.ok(r.res.regra && r.res.data && r.res.valor > 0, 'resumo com regra, data e valor'); assert.ok(r.txt);
  const esperado = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: baseS(), extras: false }); return { d: iso(s.primeira.data), v: Math.round(s.primeira.valor * 100) / 100 }; });
  assert.deepEqual({ d: r.res.data, v: r.res.valor }, esperado, 'resumo igual ao motor de cálculo (sem alterar os cálculos)');
  assert.match(await page.$eval('#cliBar', e => e.textContent), /SEGURADO FICTICIO DE TESTE/);
  assert.deepEqual(A.erros, []);
});

test('ficha comporta mais de cinco análises, compara-as e recusa a 13ª', async () => {
  for (let i = 0; i < 5; i++) {
    await ev(page, (i) => { st.S = 2000 + i * 1000; $('#anRot').value = 'Cenário ' + (i + 2); salvarAnaliseAtual(); }, i);
  }
  const r = await ev(page, () => { const c = ESC.clientes[0]; verFicha(c.id); return { n: c.analises.length, linhas: document.querySelectorAll('#fichaCard table.anT tr').length - 1, barras: document.querySelectorAll('#fichaCard svg rect').length, txt: c.analises.filter(a => a.snap.campos.txt).length, valores: c.analises.map(a => a.res.valor), rot: c.analises[1].rotulo }; });
  assert.equal(r.n, 6); assert.equal(r.linhas, 6); assert.equal(r.barras, 6); assert.equal(r.rot, 'Cenário 2');
  assert.equal(r.txt, 1, 'só a análise mais recente guarda o texto integral do CNIS');
  assert.ok(r.valores[5] > r.valores[1], 'salário maior, valor estimado maior');
  const ev1 = await page.$eval('#fichaCard', e => e.innerText);
  assert.match(ev1, /Entre a primeira análise/); assert.match(ev1, /Variação do valor/);
  for (let i = 0; i < 6; i++) await ev(page, () => salvarAnaliseAtual());
  const erro = await ev(page, () => { try { salvarAnaliseAtual(); return null; } catch (e) { return e.message; } });
  assert.match(erro, /já tem 12 análises/);
  assert.equal(await ev(page, () => ESC.clientes[0].analises.length), 12);
  await ev(page, () => { const c = ESC.clientes[0]; for (const a of c.analises.slice(6)) excluirAnalise(c.id, a.id); });
  assert.equal(await ev(page, () => ESC.clientes[0].analises.length), 6);
});

test('salvaguardas: CNIS de outro CPF ou nascimento divergente não é salvo na ficha do cliente em atendimento', async () => {
  const antes = await ev(page, () => ESC.clientes[0].analises.length);
  await ev(page, (cab) => { const c = ESC.clientes[0]; c.cad.cpf = '529.982.247-25'; $('#txt').value = cab.replace('529.982.247-25', '153.509.460-56'); }, CAB);
  let e = await ev(page, () => { try { salvarAnaliseAtual(); return null; } catch (x) { return x.message; } });
  assert.match(e, /outro CPF/);
  await ev(page, (cab) => { $('#txt').value = cab; st.nasc = parseISO('1971-01-01'); }, CAB);
  e = await ev(page, () => { try { salvarAnaliseAtual(); return null; } catch (x) { return x.message; } });
  assert.match(e, /nascimento/);
  assert.equal(await ev(page, () => ESC.clientes[0].analises.length), antes);
  await ev(page, () => { st.nasc = parseISO('1970-05-10'); delete ESC.clientes[0].cad.cpf; });
});

test('abrir análise salva restaura o estado completo e leva à Apuração', async () => {
  const r = await ev(page, () => { const c = ESC.clientes[0], a = c.analises[2]; st.S = 9999; st.rem = {}; abrirAnalise(c.id, a.id);
    return { S: st.S, esperado: a.snap.S, nrem: Object.keys(st.rem).length, aba: document.querySelector('nav#main button.on').dataset.t }; });
  assert.equal(r.S, r.esperado); assert.equal(r.nrem, 368); assert.equal(r.aba, '2');
});

test('cadastro manual: valida CPF e impede CPF duplicado; atualização pela ficha usa os dados do CNIS', async () => {
  await ev(page, () => novoManual());
  const preencher = async (cpf) => {
    await page.fill('#cc_nome', 'João Manual'); await page.fill('#cc_cpf', cpf); await page.fill('#cc_nasc', '1980-03-03'); await page.selectOption('#cc_sexo', 'M');
    return ev(page, () => { try { confirmarCadastro(); return null; } catch (e) { return e.message; } });
  };
  assert.match(await preencher('123.456.789-00'), /CPF inválido/);
  await ev(page, (cab) => { ESC.clientes[0].cad.cpf = '529.982.247-25'; }, CAB);
  assert.match(await preencher('52998224725'), /já cadastrado/);
  assert.equal(await preencher('153.509.460-56'), null);
  const r = await ev(page, () => { const c = ESC.clientes.find(x => x.cad.nome === 'João Manual'); return { n: ESC.clientes.length, cpf: c.cad.cpf, org: c.origem.cpf, an: c.analises.length, ativoOutro: ESC.ativo !== c.id }; });
  assert.deepEqual(r, { n: 2, cpf: '153.509.460-56', org: 'manual', an: 0, ativoOutro: true });
  // atualizar a ficha com o CNIS carregado: nome e nascimento do extrato prevalecem
  await ev(page, (cab) => { $('#txt').value = cab.replace('529.982.247-25', '153.509.460-56').replace('123.45678.90-1', '987.65432.10-9'); const c = ESC.clientes.find(x => x.cad.nome === 'João Manual'); cadDoCNIS(c.id); }, CAB);
  const u = await ev(page, () => { const c = ESC.clientes.find(x => x.cad.cpf === '153.509.460-56'); return { nome: c.cad.nome, nasc: c.cad.nasc, org: c.origem.nome, mae: c.cad.mae }; });
  assert.deepEqual(u, { nome: 'MARIA DE TESTE SILVA', nasc: '1968-02-14', org: 'cnis', mae: 'JOANA DE TESTE' });
});

test('painel: indicadores, lista com busca e gráficos refletem a base', async () => {
  await page.evaluate(() => tab(0));
  const k = await page.$$eval('#escKpis .k b', b => b.map(x => x.textContent));
  assert.equal(k[0], '2'); assert.equal(k[1], '6');
  await page.fill('#escBusca', '153.509');
  assert.equal(await page.$$eval('#cliT tr', t => t.length), 2);
  await page.fill('#escBusca', '');
  assert.equal(await page.$$eval('#cliT tr', t => t.length), 3);
  assert.ok(await page.$('#dMes svg')); assert.ok(await page.$('#dReg svg'));
  const html = await page.$eval('#t0', e => e.innerText);
  assert.ok(!/NaN|undefined|Infinity/.test(html), 'sem NaN/undefined no painel');
  assert.deepEqual(A.erros, []);
});

test('persistência local, exportação/importação da base e apagamento (LGPD)', async () => {
  await page.waitForTimeout(500);
  await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  const json = await ev(page, () => baseJSON());
  assert.equal(await ev(page, () => ESC.clientes.length), 2, 'base restaurada após recarregar');
  const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'esc-')), 'base.json');
  fs.writeFileSync(arq, json);
  await page.evaluate(() => apagarBase());
  assert.equal(await ev(page, () => [ESC.clientes.length, localStorage.getItem(CHAVE_ESC)]).then(x => x.join()), '0,');
  await page.setInputFiles('#fileBase', arq);
  assert.match(await esperaBotao('#btnImpBase'), /2 novo/);
  assert.equal(await ev(page, () => ESC.clientes.reduce((s, c) => s + c.analises.length, 0)), 6);
  fs.writeFileSync(arq, '{"x":1}');
  await page.setInputFiles('#fileBase', arq);
  assert.match(await esperaBotao('#btnImpBase'), /✕/);
  assert.equal(await ev(page, () => ESC.clientes.length), 2, 'arquivo inválido não altera a base');
  // guarda desativada: a base não fica no navegador
  await page.evaluate(() => { document.getElementById('guardar').checked = false; setGuardar(false); });
  assert.equal(await ev(page, () => localStorage.getItem(CHAVE_ESC)), null);
  await page.reload(); await page.waitForFunction(() => typeof simular === 'function');
  assert.equal(await ev(page, () => ESC.clientes.length), 0);
  await page.evaluate(() => setGuardar(true));
  assert.deepEqual(A.erros, []);
});

test('formulário de cadastro e formulário das peças não repetem ids (a sincronização das peças sobrescrevia o CPF digitado)', async () => {
  const r = await ev(page, () => {
    novoManual(); pecaForm();
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
    const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
    PEC.dados.cpf = '529.982.247-25'; $('#cc_cpf').value = '153.509.460-56'; $('#pecaForm').dataset.ok = ''; pecaForm();
    return { dup, cad: $('#cc_cpf').value, peca: $('#pc_cpf').value };
  });
  assert.deepEqual(r.dup, []);
  assert.equal(r.cad, '153.509.460-56'); assert.equal(r.peca, '529.982.247-25');
});
