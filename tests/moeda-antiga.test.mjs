// Remunerações anteriores a 07/1994 (moeda da época) e INPC de 11/2026 (12/12/2026).
// O CNIS lança os valores pré-Real em cruzeiro, cruzado, cruzado novo e cruzeiro real, sem conversão: não podem ser comparados
// com o teto ou o mínimo em R$ (art. 1º, Lei 9.069/1995) nem entrar na média (art. 3º, caput, Lei 9.876/1999).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, ev, carregar } from './helpers.mjs';

let A, page;
before(async () => { A = await abrir(); page = A.page; });
after(async () => { await A.fim(); });

async function antigo() {
  await carregar(page, { sexo: 'F', nasc: '1968-05-10', vinc: [{ ini: '1988-03-01', fim: '1996-12-31' }], presume: false });
  await ev(page, () => {
    // Valores fictícios na ordem de grandeza do CNIS real: Cz$ em 1988, NCz$ em 1989, Cr$ em 1990, R$ a partir de 07/1994.
    st.rem[key(1988, 3)] = 15154.99; st.rem[key(1988, 12)] = 75184.03; st.rem[key(1989, 1)] = 125.99;
    st.rem[key(1990, 10)] = 24272.89; st.rem[key(1994, 6)] = 275.89; st.rem[key(1994, 7)] = 330.2; st.rem[key(1995, 6)] = 600;
  });
}

test('pré-07/1994 não gera "Acima do teto" nem "abaixo do mínimo"; depois de 07/1994 a comparação continua', async () => {
  await antigo();
  const r = await ev(page, () => {
    const L = inconsistencias(C()).filter(x => x.cod === 'Acima do teto');
    st.rem[key(1995, 6)] = 5000; // acima do teto de 06/1995 (R$ 832,66)
    const L2 = inconsistencias(C()).filter(x => x.cod === 'Acima do teto');
    st.rem[key(1995, 6)] = 600;
    const met = metodologia(C());
    return { n: L.length, n2: L2.length, comp2: L2.map(x => x.comp).join(), met };
  });
  assert.equal(r.n, 0, 'nenhum alerta de teto por valores em moeda antiga');
  assert.equal(r.n2, 1); assert.match(r.comp2, /06\/1995/);
  assert.doesNotMatch(r.met, /inferior ao salário mínimo da época: [^<]*1989/, 'NCz$ 125,99 não é "abaixo do mínimo"');
  assert.match(r.met, /anteriores a 07\/1994[^<]*moeda da época/);
  assert.match(r.met, /Lei 9\.069\/1995/);
});

test('valores pré-Real exibidos sem R$; valores em real com R$', async () => {
  const r = await ev(page, () => [brlK(key(1988, 3), 15154.99), brlK(key(1994, 7), 330.2), brlK(key(1994, 6), null)]);
  assert.equal(r[0], '15.154,99 (moeda da época)');
  assert.match(r[1], /^R\$\s?330,20$/);
  assert.equal(r[2], '—');
});

test('média e carência: pré-Real fora da média, dentro da carência', async () => {
  await antigo();
  const r = await ev(page, () => { const m = mediaPassada(st.rem); return { ks: m.itens.map(i => i.k), k0: key(1994, 7), car: carencia(st.rem) }; });
  assert.ok(r.ks.every(k => k >= r.k0));
  assert.equal(r.car, 7);
});

test('INPC de 11/2026 carregado (0,41%, BCB SGS 188): data-base 11/2026', async () => {
  const r = await ev(page, () => ({ kDB, k: key(2026, 11), nov: fatorINPC(key(2026, 11)), dez: fatorINPC(key(2026, 12)) }));
  assert.equal(r.kDB, r.k);
  assert.ok(Math.abs(r.nov - 1.0041) < 1e-9); assert.equal(r.dez, 1);
});
