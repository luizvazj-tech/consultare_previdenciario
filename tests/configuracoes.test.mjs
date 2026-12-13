// Configurações do sistema (relatório, premissas padrão, tema, aba inicial) e painel de uso calculado no navegador.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import AxeBuilder from 'axe-core';
import { abrir, carregar, remPeriodo } from './helpers.mjs';

const P = 'cnsPrev';
let A, page;
before(async () => { A = await abrir(); page = A.page; await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.reload(); await page.waitForFunction(() => typeof window.simular === 'function'); });
after(async () => { await A.fim(); });

async function segurado() {
  await carregar(page, { nasc: '1966-08-20', vinc: [{ ini: '1988-02-01', fim: '2009-06-30', nome: 'EMPRESA A' }, { ini: '2008-01-01', fim: '2026-11-30', nome: 'EMPRESA B' }], rem: remPeriodo('1994-07', '2026-11', (y) => 1500 + (y - 1994) * 120) });
  await page.evaluate(() => { st.nome = 'SEGURADO FICTÍCIO'; });
}
const titulos = () => page.evaluate(() => [...document.querySelectorAll('#relCorpo h3')].map(h => h.textContent));

test('botões do topo só com ícones abrem Painel de uso e Configurações sem mexer no menu de linha única', async () => {
  for (const [id, aba, nome] of [['#btnPainel', 't12', 'Painel de uso'], ['#btnConfig', 't13', 'Configurações']]) {
    await page.click(id);
    const r = await page.evaluate(([id, aba]) => ({ vis: !document.getElementById(aba).hidden, press: document.querySelector(id).getAttribute('aria-pressed'), txt: [...document.querySelector(id).childNodes].filter(n => !(n.classList && n.classList.contains('sr'))).map(n => n.textContent).join('').trim(), sr: document.querySelector(id + ' .sr').textContent, abaAtual: abaAtual() }), [id, aba]);
    assert.equal(r.vis, true); assert.equal(r.press, 'true'); assert.equal(r.sr, nome); assert.equal(r.txt, '', 'sem palavras visíveis'); assert.equal(r.abaAtual, aba.slice(1));
  }
  assert.equal(await page.evaluate(() => document.querySelectorAll('nav#main button').length), 13, 'menu principal com a aba Contribuições');
  await page.evaluate(() => tab(1));
  assert.equal(await page.$eval('#btnConfig', b => b.getAttribute('aria-pressed')), 'false');
  assert.deepEqual(A.erros, []);
});

test('relatório: seções podem ser excluídas e reordenadas, com numeração refeita e notas ** mantidas', async () => {
  await segurado();
  await page.evaluate(() => tab(5));
  const padrao = await titulos();
  assert.deepEqual(padrao.filter(t => !/^I-A/.test(t)), ['I – Síntese', 'II – Fato', 'III – Direito', 'IV – Resultado da apuração', 'IV-A – Benefícios não programados, acumulação e complementação', 'V – Planejamento previdenciário e tributário', 'VI – Imposto de renda', 'VII – Revisão dos cálculos', 'VIII – Conclusão', 'Anexo I – Metodologia e ressalvas', 'Anexo II – Inconsistências do CNIS']);
  await page.evaluate(() => tab(13));
  await page.uncheck('#sec_revisao'); await page.uncheck('#sec_metodologia');
  await page.click('#sec_conclusao_sobe'); await page.waitForTimeout(900);
  assert.equal(await page.$eval('#cfgSecoes', e => e.innerText.includes('Conclusão')), true);
  const cfg = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), P + 'Config');
  assert.ok(cfg.rel.fora.includes('revisao') && cfg.rel.fora.includes('metodologia'));
  assert.ok(cfg.rel.ordem.indexOf('conclusao') < cfg.rel.ordem.indexOf('revisao'), 'conclusão subiu acima da revisão');
  await page.evaluate(() => tab(5));
  const t = await titulos();
  assert.ok(!t.some(x => /Revisão dos cálculos|Metodologia/.test(x)), 'seções excluídas não saem');
  assert.equal(t[t.length - 1], 'Anexo I – Inconsistências do CNIS', 'anexo renumerado');
  assert.ok(t.includes('VII – Conclusão'), 'conclusão renumerada: ' + t.join(' | '));
  assert.match(await page.$eval('#relCorpo', e => e.innerText), /\*\* Ponto que depende de confirmação em fonte oficial/);
  assert.ok(!/VERIFICAR FONTE OFICIAL/.test(await page.$eval('#relCorpo', e => e.innerText)));
  // subseções do planejamento acompanham o novo número
  await page.evaluate(() => { cfgSet('rel.ordem', ['ir', ...CFG.rel.ordem.filter(x => x !== 'ir')]); tab(5); });
  const t2 = await titulos();
  assert.equal(t2[0], 'I – Imposto de renda');
  const h4 = await page.evaluate(() => [...document.querySelectorAll('#relCorpo h4')].map(h => h.textContent.slice(0, 4)));
  assert.ok(h4.length && h4.every(x => x.startsWith('VI.')), 'planejamento passou a VI: ' + h4.join(','));
  // não deixa desmarcar todas
  await page.evaluate(() => tab(13));
  await page.evaluate(() => cfgSet('rel.fora', REL_SECOES.map(s => s.id).filter(x => x !== 'sintese')));
  await page.evaluate(() => rConfig());
  await page.uncheck('#sec_sintese').catch(() => {});
  assert.equal(await page.$eval('#sec_sintese', e => e.checked), true, 'última seção não pode ser desmarcada');
  await page.click('text=Restaurar padrão do relatório'); await page.waitForTimeout(500);
  await page.evaluate(() => tab(5));
  assert.deepEqual(await titulos(), padrao);
});

test('cabeçalho e rodapé: título, data por extenso e texto adicional valem na tela e no Word', async () => {
  await page.evaluate(() => tab(13));
  await page.fill('#cfgTitulo', 'Estudo previdenciário personalizado');
  await page.selectOption('#cfgDataFmt', 'ext');
  await page.fill('#cfgRodape', 'Rua Fictícia, 100 · (11) 0000-0000');
  await page.evaluate(() => tab(5));
  const cab = await page.$eval('.relCab', e => e.innerText);
  assert.match(cab, /Estudo previdenciário personalizado/); assert.match(cab, /Emitido em \d+ de \w+ de \d{4}/);
  assert.match(await page.evaluate(() => relRodapeTxt()), /Rua Fictícia, 100 .* Emitido em \d+ de \w+ de \d{4}/);
  const hdr = await page.evaluate(() => relHeaderXml(null));
  assert.match(hdr, /Estudo previdenciário personalizado/);
  // o formulário de identidade é o mesmo nas duas telas
  await page.evaluate(() => tab(13));
  assert.equal(await page.evaluate(() => document.getElementById('relCfg').closest('section').id), 't13');
  await page.evaluate(() => tab(5));
  assert.equal(await page.evaluate(() => document.getElementById('relCfg').closest('section').id), 't5');
  await page.evaluate(() => cfgRelPadrao());
});

test('premissas padrão e aba inicial valem para novo atendimento e sobrevivem ao recarregar; tema escolhido', async () => {
  await page.evaluate(() => tab(13));
  await page.fill('#cfgInfl', '5.5'); await page.dispatchEvent('#cfgInfl', 'change');
  await page.fill('#cfgSob', '85'); await page.dispatchEvent('#cfgSob', 'change');
  await page.selectOption('#cfgAtiv', 'comercio');
  await page.uncheck('#cfgPresume');
  await page.selectOption('#cfgAba', '12');
  await page.selectOption('#cfgTema', 'escuro');
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-tema')), 'escuro');
  await page.fill('#cfgSob', '999'); await page.dispatchEvent('#cfgSob', 'change');
  assert.equal(await page.$eval('#cfgSob', e => e.value), '110', 'limitado ao máximo');
  await page.fill('#cfgSob', '85'); await page.dispatchEvent('#cfgSob', 'change');
  // novo atendimento usa as premissas padrão
  await page.evaluate(() => { estadoEmBranco(); });
  assert.deepEqual(await page.evaluate(() => [$('#infl').value, $('#sob').value, $('#ativ').value, st.presume]), ['5.5', '85', 'comercio', false]);
  await page.evaluate(() => { localStorage.removeItem('prevDadosLocal'); localStorage.removeItem('cnsPrevDadosLocal'); });
  await page.reload(); await page.waitForFunction(() => typeof window.simular === 'function');
  assert.equal(await page.evaluate(() => abaAtual()), '12', 'abre no painel de uso');
  assert.deepEqual(await page.evaluate(() => [$('#infl').value, $('#sob').value, st.presume, document.documentElement.getAttribute('data-tema')]), ['5.5', '85', false, 'escuro']);
  await page.evaluate(() => { localStorage.removeItem(CHAVE_CFG); cfgCarregar(); cfgPremAplicar(); });
});

test('painel de uso: clientes, análises, regras, documentos gerados e armazenamento calculados localmente', async () => {
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload(); await page.waitForFunction(() => typeof window.simular === 'function');
  await segurado();
  await page.evaluate(() => {
    const c = { id: 'cTeste1', criado: new Date().toISOString(), atualizado: new Date().toISOString(), cad: { nome: 'CLIENTE FICTÍCIO UM', nasc: '1966-08-20', sexo: 'M' }, origem: {}, analises: [] };
    ESC.clientes.push(c, { id: 'cTeste2', criado: new Date().toISOString(), atualizado: '', cad: { nome: 'CLIENTE FICTÍCIO DOIS', nasc: '1990-01-01', sexo: 'F' }, origem: {}, analises: [] });
    registrarAnalise(c, 'Primeira'); escSalvar();
    usoReg('cnis'); usoReg('relPdf'); usoReg('peca', 'req'); usoReg('backup');
    tab(12);
  });
  const txt = await page.$eval('#painelBox', e => e.innerText);
  assert.match(txt, /Clientes cadastrados\s*2/);
  assert.match(txt, /Análises salvas\s*1/);
  assert.match(txt, /CNIS lidos\s*1/);
  assert.match(txt, /Relatórios emitidos\s*1/);
  assert.match(txt, /CLIENTE FICTÍCIO UM/);
  assert.match(txt, /Requerimento administrativo/);
  assert.match(txt, /Base de clientes, fichas e análises salvas/);
  assert.match(txt, /Faixa etária/);
  assert.ok(!/NaN|undefined/.test(txt), 'sem NaN/undefined');
  // contadores ligados às funções reais (registro só quando a operação conclui)
  const antes = await page.evaluate(() => USO.ev.cnis || 0);
  await page.evaluate(() => { $('#txt').value = ''; try { lerTexto(); } catch (e) {} });
  assert.equal(await page.evaluate(() => USO.ev.cnis || 0), antes, 'erro não conta');
  const uso = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), P + 'Uso');
  assert.equal(uso.ev.peca, 1); assert.equal(uso.pecas.req, 1); assert.ok(uso.ultBackup);
  assert.ok(!JSON.stringify(uso).includes('FICTÍCIO'), 'contadores sem dado pessoal');
  // abrir ficha a partir do painel
  await page.click('#painelBox button:has-text("Abrir ficha")'); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => abaAtual()), '0');
  // zerar contadores
  await page.evaluate(() => tab(12));
  await page.click('#painelBox button:has-text("Zerar contadores")'); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), P + 'Uso'), null);
  // acessibilidade das duas telas
  for (const aba of [12, 13]) {
    await page.evaluate(n => tab(n), aba);
    await page.addScriptTag({ content: AxeBuilder.source });
    const r = await page.evaluate(async n => (await axe.run(document.getElementById('t' + n), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.length), aba);
    assert.deepEqual(r, [], 'axe na aba ' + aba);
  }
  assert.deepEqual(A.erros, []);
});

test('reset apaga configurações e contadores, salvo se marcada a opção de manter; backup completo leva as configurações', async () => {
  await page.evaluate(() => { cfgSet('rel.titulo', 'Título mantido'); usoReg('cnis'); });
  const bk = await page.evaluate(() => { let o; const orig = URL.createObjectURL; URL.createObjectURL = b => { o = b; return 'blob:x'; }; exportarBackup(); URL.createObjectURL = orig; return o.text(); });
  assert.equal(JSON.parse(bk).configuracoes.rel.titulo, 'Título mantido');
  await page.click('#btnReset'); await page.check('#rstManterRel'); await page.click('#btnRstOk');
  await page.waitForURL(/r=\d+|index\.html$/); await page.waitForTimeout(1200); await page.waitForFunction(() => typeof window.simular === 'function');
  assert.equal(await page.evaluate(() => CFG.rel.titulo), 'Título mantido');
  assert.equal(await page.evaluate(k => localStorage.getItem(k), P + 'Uso'), null, 'contadores apagados');
  await page.click('#btnReset'); await page.click('#btnRstOk');
  await page.waitForTimeout(1500); await page.waitForFunction(() => typeof window.simular === 'function');
  assert.equal(await page.evaluate(() => CFG.rel.titulo), 'Relatório de apuração e planejamento previdenciário');
});
