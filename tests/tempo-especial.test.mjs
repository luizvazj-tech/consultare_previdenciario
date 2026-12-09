// Fase 3: tempo especial, conversão até 13/11/2019 (art. 25, § 2º, EC 103/2019) e aposentadoria especial
// (arts. 19, § 1º, I, 21 e 26, §§ 2º e 5º, EC 103/2019; ADI 6309 **). Dados fictícios.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar, remPeriodo } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

// marca a atividade especial dos vínculos (índice → anos) e as opções; devolve o resultado da simulação
const marcar = (esp, opc = {}) => ev(page, ({ esp, opc }) => {
  for (const [i, g] of Object.entries(esp)) st.vinc[+i].esp = g;
  st.esp = { fut: opc.fut || 0, adi: opc.adi !== false };
}, { esp, opc });
const rodar = (plano = { cat: 'parar', extras: false }) => ev(page, (plano) => {
  const s = simular(C(), plano); const r = s.rotas, q = quadro(C(), s);
  const rota = id => r[id].data ? { data: r[id].data.toISOString().slice(0, 10), coef: r[id].coef, valor: r[id].valor, media: r[id].media, tempo: r[id].tempo, grau: r[id].espGrau } : null;
  return { t0: s.t0, tEC: s.tEC, esp: s.esp, e21: rota('esp21'), e19: rota('esp19'), adi: rota('espADI'),
    q: q.filter(x => x.id.startsWith('esp')).map(x => ({ id: x.id, av: x.av })), preEC: s.preEC };
}, plano);

test('conversão de 10 anos de atividade de 25 anos (homem, 1,40) acrescenta 4 anos ao tempo comum', async () => {
  const d = { sexo: 'M', nasc: '1975-01-10', vinc: [{ ini: '2000-01-01', fim: '2009-12-31' }, { ini: '2010-01-01', fim: '2026-10-31' }], rem: remPeriodo('2000-01', '2026-10', 3000) };
  await carregar(page, d); await marcar({}); const base = await rodar();
  await carregar(page, d); await marcar({ 0: 25 }); const r = await rodar();
  assert.equal(r.esp.tot[25], 3600); assert.equal(r.esp.ec[25], 3600);
  assert.equal(r.esp.conv, 1440); assert.equal(r.t0 - base.t0, 1440); assert.equal(r.tEC - base.tEC, 1440);
});

test('conversão vedada depois de 13/11/2019: só a parte anterior gera acréscimo', async () => {
  await carregar(page, { sexo: 'M', nasc: '1975-01-10', vinc: [{ ini: '2015-01-01', fim: '2024-12-31' }], rem: remPeriodo('2015-01', '2024-12', 3000) });
  await marcar({ 0: 25 }); const r = await rodar();
  assert.equal(r.esp.tot[25], 3600); assert.equal(r.esp.ec[25], 1753); assert.equal(r.esp.conv, Math.round(1753 * 0.4));
});

test('mulher: multiplicador 1,20 para atividade de 25 anos e 2,00 para 15 anos', async () => {
  const d = { sexo: 'F', nasc: '1975-01-10', vinc: [{ ini: '2000-01-01', fim: '2009-12-31' }], rem: remPeriodo('2000-01', '2009-12', 3000) };
  await carregar(page, d); await marcar({ 0: 25 }); assert.equal((await rodar()).esp.conv, 720);
  await carregar(page, d); await marcar({ 0: 15 }); assert.equal((await rodar()).esp.conv, 3600);
});

test('transição por pontos (art. 21): 25 anos de exposição e 86 pontos; coeficiente 60% + 2% por ano além de 20', async () => {
  await carregar(page, { sexo: 'M', nasc: '1965-03-01', vinc: [{ ini: '1995-01-01', fim: '2026-10-31' }], rem: remPeriodo('1995-01', '2026-10', 4000) });
  await marcar({ 0: 25 }); const r = await rodar();
  assert.ok(r.preEC); assert.ok(r.e21, 'pontos cumpridos'); assert.ok(r.e19, '60 anos cumpridos'); assert.ok(r.adi);
  assert.equal(r.e21.grau, 25);
  assert.equal(r.e21.coef, 60 + 2 * (Math.floor(r.e21.tempo / 360) - 20));
  assert.ok(Math.abs(r.e21.valor - Math.min(Math.max(r.e21.media * r.e21.coef / 100, 1621), 8475.55)) < 0.01);
  assert.ok(r.e21.tempo < r.t0, 'pontos e coeficiente sem o acréscimo da conversão');
});

test('ADI 6309: sem idade mínima; desligada, só restam a permanente (60 anos) e os pontos', async () => {
  await carregar(page, { sexo: 'M', nasc: '1985-06-15', vinc: [{ ini: '2001-01-01', fim: '2026-10-31' }], rem: remPeriodo('2001-01', '2026-10', 3500) });
  await marcar({ 0: 25 }); let r = await rodar();
  assert.ok(r.adi, 'com a ADI, requerível já'); assert.ok(r.adi.data < '2027-02-01');
  assert.ok(r.e19 && r.e19.data.startsWith('2045'), 'regra permanente aos 60 anos: ' + (r.e19 && r.e19.data));
  await marcar({ 0: 25 }, { adi: false }); r = await rodar();
  assert.equal(r.adi, null); assert.equal(r.q.find(x => x.id === 'espADI').av, 'Desativada nas opções da aba Dados');
});

test('exposição futura no planejamento como empregado completa os 25 anos', async () => {
  const d = { sexo: 'M', nasc: '1985-06-15', vinc: [{ ini: '2010-01-01', fim: '2026-10-31' }], rem: remPeriodo('2010-01', '2026-10', 3500) };
  const plano = { cat: 'emp', base: 3500, extras: false };
  await carregar(page, d); await marcar({ 0: 25 }); let r = await rodar(plano);
  assert.equal(r.adi, null, 'sem exposição futura não completa');
  await carregar(page, d); await marcar({ 0: 25 }, { fut: 25 }); r = await rodar(plano);
  assert.ok(r.adi && r.adi.data >= '2034-12-01' && r.adi.data <= '2035-03-31', 'cerca de 8 anos e 2 meses: ' + (r.adi && r.adi.data));
  r = await rodar({ cat: 'ci20', base: 3500, extras: false });
  assert.equal(r.adi, null, 'exposição futura só como empregado');
});

test('sem vínculo especial: rotas especiais não se aplicam e o tempo não muda', async () => {
  await carregar(page, { sexo: 'F', nasc: '1975-01-10', vinc: [{ ini: '2000-01-01', fim: '2026-10-31' }], rem: remPeriodo('2000-01', '2026-10', 2500) });
  await marcar({}); const r = await rodar();
  assert.equal(r.esp.conv, 0); assert.equal(r.esp.temEsp, false); assert.equal(r.e21, null);
  assert.deepEqual(r.q.map(x => x.av), ['Sem período especial marcado', 'Sem período especial marcado', 'Sem período especial marcado']);
});

test('marcação na tabela de vínculos e persistência no estado salvo', async () => {
  await carregar(page, { sexo: 'M', nasc: '1975-01-10', vinc: [{ ini: '2000-01-01', fim: '2009-12-31' }], rem: remPeriodo('2000-01', '2009-12', 3000) });
  const r = await ev(page, () => {
    st.esp = { fut: 20, adi: false };
    editV(0, 'esp', '20'); editV(0, 'prova', 'PPP 2010'); rDados();
    const sel = document.querySelector('#vbody select'); const opc = [...sel.options].map(o => o.value);
    const n = validarEstado(JSON.parse(estado()));
    const v = n.vinc[0]; editV(0, 'esp', '0');
    return { opc, sel: sel.value, esp: v.esp, prova: v.prova, opEsp: n.esp, depois: st.vinc[0].esp ?? null, prova2: st.vinc[0].prova ?? null, fut: document.querySelector('#espFut').value, adi: document.querySelector('#espAdi').checked };
  });
  assert.deepEqual(r.opc, ['0', '15', '20', '25']); assert.equal(r.sel, '20');
  assert.equal(r.esp, 20); assert.equal(r.prova, 'PPP 2010'); assert.deepEqual(r.opEsp, { fut: 20, adi: false });
  assert.equal(r.depois, null); assert.equal(r.prova2, null); assert.equal(r.fut, '20'); assert.equal(r.adi, false);
});
