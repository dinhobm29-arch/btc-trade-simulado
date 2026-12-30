// Compara as estratégias clássicas no histórico, com custos. Uso: node ranking.js btc.json eur.json saida.json
const fs = require('fs'), M = require('../app/motor.js'); Object.assign(globalThis, M, require('../app/indicacao.js'));
const { SAIDAS, ESTRATEGIAS, preparar } = require('../app/estrategias.js'), CORTE = Date.UTC(2024, 0, 1);
function rodar(X, sinal, saida, cfg, forex) {
  const v = X.A.v, H = X.H, tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, per = [[], []]; let livre = 8000;
  for (let j = 2100; j < H.c.length - 26; j++) {
    const i = X.fim[j]; if (i < livre || (v[i][0] + M15) % HORA) continue;
    const s = sinal(X, j); if (!s) continue;
    const hr = (v[i][0] + M15) % 86400000 / HORA; if (forex && !(hr >= 7 && hr < 17)) continue;
    const e = v[i+1][1] * (1 + s * sl), dist = saida.stop * H.atr[j], stop = e - s * dist, alvo = e + s * dist * saida.alvo; let sai, m = i + 1;
    for (; m < i + 97; m++) {
      if (s * ((s > 0 ? v[m][3] : v[m][2]) - stop) <= 0) { sai = (s > 0 ? Math.min(v[m][1], stop) : Math.max(v[m][1], stop)) * (1 - s * sl); break; }
      if (s * ((s > 0 ? v[m][2] : v[m][3]) - alvo) >= 0) { sai = alvo; break; }
      if (forex && (v[m][0] + M15) % 86400000 === 20 * HORA) { sai = v[m][4] * (1 - s * sl); break; }
    }
    if (sai === undefined) { m = i + 96; sai = v[m][4] * (1 - s * sl); }
    per[v[i][0] < CORTE ? 0 : 1].push((s * (sai - e) - tx * (sai + e)) / (dist + 2 * (tx + sl) * e)); livre = m;
  }
  return per;
}
const est = a => { const n = a.length, m = a.reduce((x, y) => x + y, 0) / n, d = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)); return { n, r: +m.toFixed(3), acerto: +(100 * a.filter(x => x > 0).length / n).toFixed(1), t: +(m / d * Math.sqrt(n)).toFixed(2) }; };
if (require.main === module) {
  const [, , fb, fe, out] = process.argv, R = {};
  for (const [k, f, cfg] of [['btc', fb, M.CFG], ['eur', fe, M.CFG_EUR]]) {
    const X = preparar(M.analisar(JSON.parse(fs.readFileSync(f)))); R[k] = [];
    for (const id in ESTRATEGIAS) for (const s in SAIDAS) { const p = rodar(X, ESTRATEGIAS[id][1], SAIDAS[s], cfg, k === 'eur'); R[k].push({ id, saida: s, ajuste: est(p[0]), teste: est(p[1]), total: est([...p[0], ...p[1]]) }); }
    R[k].forEach(x => x.ok = x.ajuste.r > 0 && x.teste.r > 0); R[k].sort((a, b) => b.total.r - a.total.r);
    console.log(k, 'positivas nos dois períodos:', R[k].filter(x => x.ok).length, 'de', R[k].length);
    R[k].forEach((x, i) => (i < 10 || x.ok) && console.log(x.id.padEnd(9), x.saida.padEnd(6), ...['ajuste', 'teste', 'total'].map(p => `${p}: n${x[p].n} R${x[p].r} t${x[p].t} ac${x[p].acerto}`)));
  }
  fs.writeFileSync(out, JSON.stringify(R));
}
module.exports = { rodar };
