// Vínculo sem data fim no CNIS: não pode ser tratado como em curso quando a última remuneração é antiga,
// registros duplicados da mesma empregadora não somam tempo nem carência em dobro, e o usuário pode informar
// a data de encerramento (art. 29-A, §§ 2º e 5º, Lei 8.213/1991; art. 19-B, Decreto 3.048/1999).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

// Gera linhas de remuneração no formato do CNIS (3 colunas por linha)
function linhasRem(de, ate, valor) {
  const [y0, m0] = de.split('-').map(Number), [y1, m1] = ate.split('-').map(Number);
  const cs = []; for (let k = y0 * 12 + m0 - 1; k <= y1 * 12 + m1 - 1; k++) cs.push(String(k % 12 + 1).padStart(2, '0') + '/' + Math.floor(k / 12) + ' ' + valor);
  const out = []; for (let i = 0; i < cs.length; i += 3) out.push('   ' + cs.slice(i, i + 3).join('   '));
  return out;
}

// Caso relatado: SEED com dois registros; o primeiro sem data fim e com última remuneração antiga.
const SEED = [
  '1 123.45678.90-1 76.416.890/0001-89 SECRETARIA DE ESTADO DA EDUCACAO - SEED Empregado ou Agente Público 01/03/1993 06/2001',
  'Competência Remuneração Indicadores',
  ...linhasRem('1993-03', '2001-06', '1.200,00'),
  '2 123.45678.90-1 76.416.890/0001-89 SECRETARIA DE ESTADO DA EDUCACAO - SEED Empregado ou Agente Público 05/03/1993 30/09/1995 09/1995',
  ...linhasRem('1993-03', '1995-09', '300,00'),
  '3 123.45678.90-1 12.345.678/0001-90 EMPRESA ALFA LTDA Empregado 01/08/2001 31/12/2015 12/2015',
  ...linhasRem('2001-08', '2015-12', '3.000,00'),
].join('\n');

const ler = (txt) => ev(page, (txt) => {
  const r = parseCNIS(txt); st.sexo = 'F'; st.nasc = parseISO('1972-04-10'); st.vinc = r.vinc; st.rem = r.rem; st.presume = true; st.soRem = true; st.extra = [];
  $('#txt').value = txt; render();
  return r.vinc.map(v => ({ seq: v.seq, fim: iso(v.fim), semFim: v.semFim || null, uk: v.uk != null ? mmaa(v.uk) : null }));
}, txt);

test('sem data fim e última remuneração antiga: término estimado na última remuneração, não em curso', async () => {
  const v = await ler(SEED);
  assert.deepEqual(v[0], { seq: 1, fim: '2001-06-30', semFim: 'ultrem', uk: '06/2001' });
  assert.equal(v[1].fim, '1995-09-30');
  const comp = await ev(page, () => htmlComposicao(C()));
  assert.doesNotMatch(comp, /a em curso/, 'nenhum vínculo encerrado aparece como em curso');
  assert.match(comp, /30\/06\/2001 \(estimado: última remuneração 06\/2001/);
});

test('última remuneração ausente na linha do vínculo: usa a última competência lançada no próprio vínculo', async () => {
  const txt = SEED.replace('01/03/1993 06/2001', '01/03/1993');
  const v = await ler(txt);
  assert.equal(v[0].semFim, 'ultrem'); assert.equal(v[0].uk, '06/2001'); assert.equal(v[0].fim, '2001-06-30');
});

test('tempo e carência: sem inflar até hoje e sem duplicidade dos registros sobrepostos da mesma empregadora', async () => {
  await ler(SEED);
  const r = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return { car: s.car0, t0: s.t0, pres: presumidos(C().vinc, C().rem).size }; });
  // 03/1993 a 12/2015 = 274 meses, menos 07/2001 (sem registro) = 273, cada competência contada uma vez
  assert.equal(r.car, 273);
  assert.equal(r.pres, 0, 'nenhuma competência presumida após a última remuneração');
  assert.ok(r.t0 < 23 * 360 && r.t0 > 22 * 360, 'tempo ≈ 22 anos e 10 meses, não 33 anos');
  const L = await ev(page, () => inconsistencias(C()).map(x => ({ cod: x.cod, grav: x.grav, guia: x.guia })));
  assert.ok(L.some(x => x.cod === 'Sem data fim' && x.grav === 'media' && x.guia === 'semfim'));
  assert.ok(L.some(x => x.cod === 'Duplicidade' && x.grav === 'media'), 'mesma empregadora sobreposta é apontada como possível duplicidade');
});

test('antes da correção o mesmo CNIS contava o vínculo até hoje; o total da composição não soma em dobro', async () => {
  await ler(SEED);
  const h = await ev(page, () => { tab(2); return $('#compBox').innerText; });
  assert.match(h, /Total apurado/);
  assert.match(h, /contados uma única vez/);
});

test('informar a data de encerramento recalcula e remove o alerta; dado persiste no JSON', async () => {
  await ler(SEED);
  const r = await ev(page, () => {
    st.soRem = false; // período integral dos vínculos: o término informado reduz o tempo
    const antes = simular(C(), { cat: 'parar', extras: false }).t0;
    encerrarV(0, '1999-12-31');
    const depois = simular(C(), { cat: 'parar', extras: false }).t0;
    const L = inconsistencias(C()).filter(x => x.cod === 'Sem data fim').length;
    expJSON(); const j = JSON.parse($('#json').value).vinc[0];
    const n = validarEstado(JSON.parse($('#json').value)).vinc[0];
    return { antes, depois, L, j, fimManual: n.fimManual, nome: st.vinc[0].nome };
  });
  assert.ok(r.antes - r.depois > 500, 'tempo recalculado com o término informado');
  assert.equal(r.L, 0);
  assert.equal(r.j.fim, '1999-12-31'); assert.equal(r.j.fimManual, true); assert.equal(r.fimManual, true);
  assert.doesNotMatch(r.nome, /sem data fim/);
  await assert.rejects(ev(page, () => encerrarV(0, '1990-01-01')), /anterior ao início/);
});

test('sem data fim e sem remuneração: alerta de gravidade alta, nada presumido, não mantém qualidade de segurado', async () => {
  const txt = ['1 123.45678.90-1 76.416.890/0001-89 SECRETARIA DE ESTADO DA EDUCACAO - SEED Empregado 01/03/1993',
    '3 123.45678.90-1 12.345.678/0001-90 EMPRESA ALFA LTDA Empregado 01/08/2001 31/12/2015 12/2015', ...linhasRem('2001-08', '2015-12', '3.000,00')].join('\n');
  const v = await ler(txt);
  assert.equal(v[0].semFim, 'semrem');
  const r = await ev(page, () => ({ car: simular(C(), { cat: 'parar', extras: false }).car0, L: inconsistencias(C()).find(x => x.cod === 'Sem data fim'), ativo: qualidadeSegurado(C(), { fac: false, desemp: false }).ativo,
    comp: htmlComposicao(C()), incons: htmlInconsist(C()) }));
  assert.equal(r.car, 173, 'apenas as competências efetivamente lançadas');
  assert.equal(r.L.grav, 'alta');
  assert.ok(!r.ativo);
  assert.match(r.comp, /em curso\? \(sem data fim nem remuneração/);
  assert.match(r.incons, /Continua ativo/);
  assert.match(r.incons, /Aplicar e recalcular/);
  assert.doesNotMatch(r.L.desc, /<input/, 'o formulário não vai para o texto das peças');
});

test('registro sem data fim e sem remuneração que repete outro da mesma empregadora: duplicidade, término do registro completo', async () => {
  const txt = ['1 123.45678.90-1 76.416.890/0001-89 SECRETARIA DE ESTADO DA EDUCACAO - SEED Empregado 01/03/1993',
    '2 123.45678.90-1 76.416.890/0001-89 SECRETARIA DE ESTADO DA EDUCACAO - SEED Empregado 05/03/1993 30/09/1995 09/1995', ...linhasRem('1993-03', '1995-09', '900,00')].join('\n');
  const v = await ler(txt);
  assert.deepEqual(v[0], { seq: 1, fim: '1995-09-30', semFim: 'duplicado', uk: null });
  const car = await ev(page, () => simular(C(), { cat: 'parar', extras: false }).car0);
  assert.equal(car, 31);
});

test('vínculo sem data fim com remuneração recente continua em curso (informativo)', async () => {
  const txt = ['1 123.45678.90-1 12.345.678/0001-90 EMPRESA ATUAL SA Empregado 01/01/2020', ...linhasRem('2020-01', '2026-11', '4.000,00')].join('\n');
  const v = await ler(txt);
  assert.equal(v[0].semFim, 'ativo');
  const r = await ev(page, () => ({ g: inconsistencias(C()).find(x => x.cod === 'Sem data fim').grav, comp: htmlComposicao(C()) }));
  assert.equal(r.g, 'baixa'); assert.match(r.comp, /a em curso/);
});

test('campo de data fim em branco: só recolhimentos do CNIS; preenchido: presume até a data; limpar volta ao estado sem presunção', async () => {
  const txt = ['1 123.45678.90-1 76.416.890/0001-89 SECRETARIA DE ESTADO DA EDUCACAO - SEED Empregado 01/01/2000',
    ...linhasRem('2000-01', '2000-06', '1.500,00'), ...linhasRem('2001-01', '2001-06', '1.500,00')].join('\n');
  await ler(txt);
  const r = await ev(page, () => {
    const pres = () => presumidos(C().vinc, C().rem).size, car = () => simular(C(), { cat: 'parar', extras: false }).car0;
    tab(1); const campo = document.querySelector('[aria-label="Fim do vínculo 1"]').value;
    const branco = { p: pres(), c: car() };
    encerrarV(0, '2002-03-31');
    const preenchido = { p: pres(), c: car(), manual: st.vinc[0].fimManual };
    editV(0, 'fim', '');
    const limpo = { p: pres(), c: car(), manual: st.vinc[0].fimManual, fim: iso(st.vinc[0].fim) };
    return { campo, branco, preenchido, limpo };
  });
  assert.equal(r.campo, '', 'campo Fim em branco na aba Dados');
  assert.deepEqual(r.branco, { p: 0, c: 12 }, 'lacuna 07 a 12/2000 não presumida');
  assert.equal(r.preenchido.p, 15, '07–12/2000 e 07/2001–03/2002 presumidos'); assert.equal(r.preenchido.c, 27); assert.equal(r.preenchido.manual, true);
  assert.deepEqual(r.limpo, { p: 0, c: 12, manual: false, fim: '2001-06-30' });
});
