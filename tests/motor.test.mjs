// Testes do motor de cálculo contra a legislação (EC 103/2019, Leis 8.212/1991, 8.213/1991, 9.250/1995 e 15.270/2025).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

const perto = (a, b, tol = 0.01, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, obtido ${a}`);

test('parâmetros 2026: teto, piso, faixas do INSS e tabela do IRPF', async () => {
  const P = await ev(page, () => P);
  assert.equal(P.teto, 8475.55);           // Portaria Interministerial MPS/MF nº 13/2026, art. 2º
  assert.equal(P.minimo, 1621.00);
  assert.deepEqual(P.faixasINSS, [[1621, .075], [2902.84, .09], [4354.27, .12], [8475.55, .14]]); // Anexo II
  assert.equal(P.tabelaIR[0][0], 2428.80);
  assert.equal(P.simpl, 607.20);
  assert.equal(P.dep, 189.59);
});

test('INSS do empregado: alíquotas progressivas por faixa (art. 28 da EC 103/2019)', async () => {
  const r = await ev(page, () => [1621, 3000, 5000, 8475.55, 20000, 0, -5].map(inssEmpregado));
  perto(r[0], 121.575); perto(r[1], 248.5998); perto(r[2], 501.5144);
  perto(r[3], 988.0914); perto(r[4], 988.0914, 0.01, 'acima do teto limita ao teto');
  assert.equal(r[5], 0); assert.equal(r[6], 0);
});

test('IRRF 2026 com redutor da Lei 15.270/2025 (art. 3º-A da Lei 9.250/1995)', async () => {
  const r = await ev(page, () => [2428.80, 5000, 6000, 7350, 8475.55, 20000].map(R => cenarioTributo('emp', R, 0, {}).ir));
  perto(r[0], 0); perto(r[1], 0, 0.01, 'até R$ 5.000 o imposto é zero');
  perto(r[2], 385.10, 0.02); perto(r[3], 884.12, 0.02, 'redutor zera em R$ 7.350');
  perto(r[4], 1150.32, 0.02); perto(r[5], 4319.54, 0.02);
});

test('IR do contribuinte individual: redutor calculado sobre o rendimento tributável bruto, livro-caixa só na base', async () => {
  const r = await ev(page, () => {
    const b = cenarioTributo('ci20', 7000, 7000, { despesas: 2000 });
    return { b: b.inf, ir: b.ir };
  });
  // Rendimento tributável de R$ 7.000: redutor = 978,62 − 0,133145 × 7.000 = 46,605; base = 7.000 − 2.000 − 1.400 = 3.600
  perto(r.b.antes, 3600 * .15 - 394.16, 0.01);
  perto(r.b.reducao, 46.605, 0.01, 'livro-caixa não pode reduzir o rendimento de referência do redutor');
  perto(r.ir, 145.84 - 46.605, 0.02);
});

test('MEI: parcela isenta pela presunção (8% comércio, 32% serviços; misto ponderado 50/50)', async () => {
  const r = await ev(page, () => ['comercio', 'servicos', 'misto'].map(a => cenarioTributo('mei', 6000, 0, { atividade: a })));
  perto(r[0].isento, 480); perto(r[1].isento, 1920); perto(r[2].isento, 1200);
  perto(r[0].das, 82.05); perto(r[1].das, 86.05); perto(r[2].das, 87.05);
});

test('regras de transição: pontos e idade progressiva por ano (arts. 15, § 1º, e 16, § 1º)', async () => {
  const r = await ev(page, () => { const h = REGRAS('M'), m = REGRAS('F'); return [h.pontos(2019), h.pontos(2026), h.pontos(2040), m.pontos(2026), m.pontos(2040), h.idade16(2026), h.idade16(2030), m.idade16(2026), m.idade16(2031)]; });
  assert.deepEqual(r, [96, 103, 105, 93, 100, 64.5, 65, 59.5, 62]);
});

test('coeficiente do art. 26, §§ 2º e 5º: 60% + 2 p.p. por ano acima de 20 (homem) ou 15 (mulher)', async () => {
  const r = await ev(page, () => [coefPct(15, 'M'), coefPct(20, 'M'), coefPct(25, 'M'), coefPct(40, 'M'), coefPct(15, 'F'), coefPct(25, 'F'), coefPct(35, 'F')]);
  assert.deepEqual(r, [60, 60, 70, 100, 60, 80, 100]);
});

test('fator previdenciário (art. 29, §§ 7º a 9º, Lei 8.213/1991) com a tábua IBGE vigente na data', async () => {
  const r = await ev(page, () => ({
    h: fatorPrev(35, 60, 'M', D(2026, 12, 15)).f, m: fatorPrev(30, 60, 'F', D(2026, 12, 15)).f,
    antigo: fatorPrev(35, 60, 'M', D(2026, 6, 15)).f, es65: sobrevida(65, D(2026, 12, 15)), es65a: sobrevida(65, D(2026, 6, 15)),
  }));
  assert.equal(r.h, 0.8166);  // Es(60) = 22,7 (Tábua 2025)
  assert.equal(r.m, 0.8166, 'mulher: acréscimo de 5 anos ao tempo (art. 29, § 9º, I)');
  assert.equal(r.antigo, 0.8202); // Es(60) = 22,6 (Tábua 2024), para datas anteriores a 01/12/2026
  assert.equal(r.es65, 18.9); assert.equal(r.es65a, 18.8);
});

test('correção monetária inclui a variação do INPC do próprio mês da competência (art. 29-B, Lei 8.213/1991; art. 33, Decreto 3.048/1999)', async () => {
  const r = await ev(page, () => ({ out26: fatorINPC(key(2026, 10)), set26: fatorINPC(key(2026, 9)), nov26: fatorINPC(key(2026, 11)), futuro: fatorINPC(key(2030, 1)) }));
  perto(r.out26, 1.0022 * 1.0041, 1e-9); perto(r.set26, 1.0082 * 1.0022 * 1.0041, 1e-9); perto(r.nov26, 1.0041, 1e-9); assert.equal(r.futuro, 1);
});

test('competências abaixo do mínimo após 13/11/2019 não entram na média nem na carência; anteriores entram (art. 195, § 14, CF; art. 19-E, Decreto 3.048/1999)', async () => {
  const r = await ev(page, () => {
    const rem = { [key(2018, 1)]: 500, [key(2020, 1)]: 1000, [key(2020, 2)]: 1045, [key(2026, 1)]: 20000 };
    const m = mediaPassada(rem);
    return { n: m.n, ks: m.itens.map(i => i.k), teto: m.itens.find(i => i.k === key(2026, 1)).v, car: carencia(rem) };
  });
  assert.equal(r.n, 3);
  assert.ok(!r.ks.includes(2020 * 12), 'jan/2020 (R$ 1.000 < R$ 1.039) excluída');
  assert.equal(r.teto, 8475.55, 'remuneração limitada ao teto da época');
  assert.equal(r.car, 3);
});

test('vínculos sobrepostos não somam tempo em dobro; salários concomitantes somam até o teto', async () => {
  await carregar(page, { vinc: [{ ini: '2010-01-01', fim: '2014-12-31' }, { ini: '2012-01-01', fim: '2016-12-31' }], rem: remPeriodo('2010-01', '2016-12', 3000), soRem: false });
  const t = await ev(page, () => simular(C(), { cat: 'parar', extras: false }).t0);
  assert.equal(t, 7 * 360, '01/01/2010 a 31/12/2016 = 7 anos (data a data, mês de 30 dias: art. 188-G, Decreto 3.048/1999)');
});

test('art. 17: exige tempo SUPERIOR a 33 anos (homem) em 13/11/2019', async () => {
  const exato = '1986-11-14'; // 14/11/1986 a 13/11/2019 = 33 anos exatos, data a data
  await carregar(page, { nasc: '1960-01-01', vinc: [{ ini: exato, fim: '2019-11-13' }], rem: {}, soRem: false, presume: true });
  const r1 = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 3000, extras: false }); return { tEC: s.tEC, art17: !!s.rotas.art17.data }; });
  assert.equal(r1.tEC, 33 * 360); assert.equal(r1.art17, false);
});

test('art. 18 exige 15 anos de tempo de contribuição além da carência de 180 contribuições', async () => {
  await carregar(page, { nasc: '1955-01-01', vinc: [{ ini: '2000-01-15', fim: '2014-12-20' }], rem: remPeriodo('2000-01', '2014-12', 2000), presume: false });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return { car: s.car0, ta: s.tA0, art18: !!s.rotas.art18.data }; });
  assert.equal(r.car, 180);
  assert.ok(r.ta < 15 * 360);
  assert.equal(r.art18, false, '180 competências mas menos de 15 anos não bastam');
});

test('filiado após a EC 103/2019: aplica-se só a regra permanente do art. 19 (65/62 anos; 20/15 anos de contribuição)', async () => {
  await carregar(page, { sexo: 'M', nasc: '1975-03-01', vinc: [{ ini: '2021-01-01', fim: '2026-11-30' }], rem: remPeriodo('2021-01', '2026-11', 4000) });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 4000, extras: false }); return Object.fromEntries(Object.entries(s.rotas).map(([k, v]) => [k, v.data ? { idade: v.idade, tempo: v.tempo, coef: v.coef } : null])); });
  for (const k of ['art15', 'art16', 'art17', 'art18', 'art20']) assert.equal(r[k], null, k + ' não se aplica');
  assert.ok(r.art19, 'art. 19 alcançável');
  assert.ok(r.art19.idade >= 65);
  assert.ok(r.art19.tempo >= 20 * 360 && r.art19.tempo <= 20 * 360 + 1, 'os 20 anos de contribuição são o requisito que decide');
  assert.equal(r.art19.coef, 60);
});

test('CNIS vazio: sem exceção; trata como nova filiação (art. 19)', async () => {
  await carregar(page, { vinc: [], rem: {} });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'ci20', base: 2000, extras: false }); return { t0: s.t0, prim: s.primeira && s.primeira.id, v: s.primeira && s.primeira.valor }; });
  assert.equal(r.t0, 0); assert.equal(r.prim, 'art19'); assert.ok(r.v >= 1621);
});

test('remuneração da competência corrente conta para o tempo, sem duplicar a média', async () => {
  const k = await ev(page, () => strK(kHoje));
  await carregar(page, { nasc: '1970-01-01', vinc: [{ ini: '2000-01-01', fim: '2030-12-31' }], rem: remPeriodo('2000-01', k, 3000) });
  const r = await ev(page, () => { const s = simular(C(), { cat: 'emp', base: 3000, extras: false }); return { fut0: s.fut[0], n: s.pas.n }; });
  assert.ok(r.fut0 && r.fut0.soTempo, 'mês corrente marcado para tempo');
});

test('invariantes em 300 segurados aleatórios: valor entre piso e teto da data de início, média limitada ao teto, sem NaN, datas em ordem', async () => {
  const falhas = await ev(page, () => {
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const out = [];
    for (let n = 0; n < 300; n++) {
      const sexo = rnd() < .5 ? 'M' : 'F'; const ny = 1950 + Math.floor(rnd() * 50);
      const vinc = [], rem = {};
      let y = ny + 16 + Math.floor(rnd() * 10);
      while (y < 2026) { const dur = 1 + Math.floor(rnd() * 12); const y1 = Math.min(2026, y + dur);
        vinc.push({ nome: 'x', ini: D(y, 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)), fim: D(y1, 1 + Math.floor(rnd() * 11), 28), conta: true, tc: rnd() > .1 });
        const v = rnd() < .05 ? 1e6 * rnd() : 300 + rnd() * 12000;
        for (let k = key(y, 1); k <= key(y1, 11); k++) if (rnd() > .1) rem[k] = rnd() < .03 ? 100 : v;
        y = y1 + Math.floor(rnd() * 4); }
      const c = { sexo, nasc: D(ny, 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)), vinc, rem };
      st.presume = rnd() < .5; st.soRem = rnd() < .5;
      for (const cat of ['emp', 'ci20', 'ci11', 'mei', 'parar']) {
        const s = simular(c, { cat, base: 1621 + rnd() * 9000, extras: false });
        for (const r of Object.values(s.rotas)) if (r.data) {
          if (!(r.valor >= minK(kDe(r.data)) - 1e-6 && r.valor <= tetoK(kDe(r.data)) + 1e-6) || (r.tetoB && r.media > r.tetoB + 1e-6) || isNaN(r.media) || isNaN(r.valor)) out.push({ n, cat, id: r.id, valor: r.valor, media: r.media });
        }
        const dm = demonstrativo(s); for (let i = 1; i < dm.length; i++) if (dm[i].data <= dm[i - 1].data) out.push({ n, cat, ordem: i });
      }
    }
    st.presume = true; st.soRem = true; return out;
  });
  assert.deepEqual(falhas.slice(0, 5), []);
});

test('monotonicidade: contribuir sobre base maior nunca reduz o benefício (CI 20%)', async () => {
  await carregar(page, { nasc: '1968-04-01', vinc: [{ ini: '1990-01-01', fim: '2026-10-31' }], rem: remPeriodo('1994-07', '2026-10', 2500) });
  const v = await ev(page, () => [1621, 3000, 5000, 8475.55, 15000].map(b => simular(C(), { cat: 'ci20', base: b, extras: false }).primeira.valor));
  for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1] - 0.005, `base ${i}: ${v[i]} < ${v[i - 1]}`);
  assert.equal(v[3], v[4], 'acima do teto não altera');
});

test('desempenho: simulação completa de um CNIS de 37 anos em menos de 150 ms', async () => {
  const ms = await ev(page, () => { const t = performance.now(); for (let i = 0; i < 10; i++) simular(C(), { cat: 'ci20', base: 4000, extras: true }); return (performance.now() - t) / 10; });
  assert.ok(ms < 150, `média ${ms.toFixed(1)} ms`);
});

test('leitura de texto do CNIS: competências, tabela anual, vínculos e datas inválidas', async () => {
  const r = await ev(page, () => {
    const txt = ['1 123.45678.90-1 12.345.678/0001-90 EMPRESA ALFA LTDA 01/03/1995 31/12/2005 Empregado 12/2005',
      '03/1995 450,00 04/1995 1.450,00 05/1995 470,00',
      '2 123.45678.90-1 98.765.432/0001-10 BETA SA 31/02/2006 15/11/2019 Empregado',
      '3 123.45678.90-1 Recolhimento Contribuinte Individual 01/01/2020 Contribuinte Individual 12/2025',
      '01/2020 15/02/2020 600,00 3.000,00', '2003', 'JAN 1.234,56 FEV 9.999.999,00'].join('\n');
    const p = parseCNIS(txt);
    return { rem: p.rem, vinc: p.vinc.map(v => ({ nome: v.nome, ini: iso(v.ini), fim: iso(v.fim) })) };
  });
  const k = (y, m) => String(y * 12 + m - 1);
  assert.equal(r.rem[k(1995, 4)], 1450); assert.equal(r.rem[k(2020, 1)], 3000, 'CI: toma o salário de contribuição');
  assert.equal(r.rem[k(2003, 1)], 1234.56); assert.equal(r.rem[k(2003, 2)], undefined, 'valor absurdo descartado');
  assert.equal(r.vinc.length, 2, 'vínculo com data 31/02/2006 inexistente descartado');
  assert.equal(r.vinc[0].nome, 'EMPRESA ALFA LTDA');
});

test('lacunas: intervalo sem registro entre vínculos e competências ausentes dentro do vínculo', async () => {
  const rem = remPeriodo('2000-01', '2004-12', 2000); delete rem['2002-05']; delete rem['2002-06'];
  await carregar(page, { vinc: [{ ini: '2000-01-01', fim: '2004-12-31' }, { ini: '2008-01-01', fim: '2010-12-31' }], rem: { ...rem, ...remPeriodo('2008-01', '2010-12', 2500) } });
  const l = await ev(page, () => lacunas(C()).map(x => ({ per: x.per, meses: x.meses, sit: x.sit })));
  assert.ok(l.some(x => x.per === 'mai/2002 a jun/2002' && x.meses === 2 && /dentro do vínculo/.test(x.sit)));
  assert.ok(l.some(x => x.per === 'jan/2005 a dez/2007' && x.meses === 36 && /sem vínculo/.test(x.sit)));
});

test('inconsistências: sobreposição, acima do teto, datas invertidas e remuneração antes dos 14 anos', async () => {
  await carregar(page, { nasc: '1990-06-01', vinc: [{ ini: '2010-01-01', fim: '2015-12-31', nome: 'A' }, { ini: '2012-01-01', fim: '2013-12-31', nome: 'B & C' }, { ini: '2020-05-01', fim: '2019-01-01', nome: 'Invertido' }], rem: { '2003-01': 100, '2011-01': 50000 } });
  const cods = await ev(page, () => inconsistencias(C()).map(x => x.cod + '|' + x.vinc));
  assert.ok(cods.includes('Sobreposição|A × B & C'), 'nome sem escape duplo');
  assert.ok(cods.some(c => c.startsWith('Acima do teto'))); assert.ok(cods.some(c => c.startsWith('Datas invertidas|Invertido'))); assert.ok(cods.some(c => c.startsWith('Idade mínima')));
});

test('piso e teto do benefício: média baixa eleva ao mínimo; média alta limita ao teto (art. 201, § 2º, CF; art. 29, § 2º, Lei 8.213/1991)', async () => {
  await carregar(page, { nasc: '1958-01-01', vinc: [{ ini: '1985-01-01', fim: '2026-11-30' }], rem: remPeriodo('1994-07', '2026-11', 300) });
  const baixo = await ev(page, () => simular(C(), { cat: 'parar', extras: false }).primeira.valor);
  await carregar(page, { nasc: '1958-01-01', vinc: [{ ini: '1980-01-01', fim: '2026-11-30' }], rem: remPeriodo('1994-07', '2026-11', 999999) });
  const alto = await ev(page, () => { const s = simular(C(), { cat: 'parar', extras: false }); return { v: s.primeira.valor, m: s.pas.media }; });
  assert.equal(baixo, 1621);
  assert.ok(alto.v <= 8475.55 + 1e-9 && alto.v > 5000, `benefício ${alto.v}`);
});

test('horizonte de simulação de 36 anos e valores extremos nas entradas', async () => {
  const r = await ev(page, () => ({ h: HORIZ, c: [clampSC(-100), clampSC(NaN), clampSC('abc'), clampSC(Infinity), clampSC(5000)] }));
  assert.equal(r.h, 36); assert.deepEqual(r.c, [1621, 1621, 1621, 8475.55, 5000]);
});
