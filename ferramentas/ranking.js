// Compara as estratégias clássicas no histórico, com custos. Uso: node ranking.js btc.json eur.json saida.json
const fs = require('fs'), M = require('../app/motor.js'); Object.assign(globalThis, M, require('../app/indicacao.js'));
const { SAIDAS, SAIDAS_AGR, ESTRATEGIAS, AGRESSIVAS, preparar, prepararAgr } = require('../app/estrategias.js'), CORTE = Date.UTC(2024, 0, 1);
// g: velas do sinal; v: velas de 15 min; fim[j]: índice em v da última vela de 15 min de g[j]
function rodar(v, g, atr, fim, sinal, saida, cfg, forex, ms) {
  const tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, per = [[], []]; let livre = 8000;
  for (let j = 2100; j < g.length - 1; j++) {
    const i = fim[j]; if (i < livre || i > v.length - 98 || v[i][0] + M15 !== g[j][0] + ms) continue;
    const s = sinal(j); if (!s) continue;
    const hr = (v[i][0] + M15) % 86400000 / HORA; if (forex && !(hr >= 7 && hr < 17)) continue;
    const e = v[i+1][1] * (1 + s * sl), dist = saida.stop * atr[j], stop = e - s * dist, alvo = e + s * dist * saida.alvo; let sai, m = i + 1;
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
    const v = JSON.parse(fs.readFileSync(f)), X = preparar(M.analisar(v)), H = X.H, fx = k === 'eur'; R[k] = [];
    const add = (id, s, tf, p, zero) => R[k].push({ id, saida: s, tf, ajuste: est(p[0]), teste: est(p[1]), total: est([...p[0], ...p[1]]), bruto: est([...zero[0], ...zero[1]]).r });
    const livreC = { ...cfg, taxa_pct: 0, slippage_pct: 0 }, testar = (id, s, tf, ...a) => add(id, s, tf, rodar(...a, cfg, fx, tf === '15m' ? M15 : HORA), rodar(...a, livreC, fx, tf === '15m' ? M15 : HORA));
    for (const id in ESTRATEGIAS) for (const s in SAIDAS) testar(id, s, '1h', v, H.g, H.atr, X.fim, j => ESTRATEGIAS[id][1](X, j), SAIDAS[s]);
    const q = { '15m': [prepararAgr(v), v.map((_, i) => i)], '1h': [prepararAgr(H.g), X.fim] };
    for (const id in AGRESSIVAS) for (const tf of AGRESSIVAS[id][2] ? ['15m'] : ['15m', '1h']) for (const s in SAIDAS_AGR) { const [Y, fim] = q[tf]; testar(id, s, tf, v, Y.g, Y.atr, fim, j => AGRESSIVAS[id][1](Y, j), SAIDAS_AGR[s]); }
    R[k].forEach(x => x.ok = x.ajuste.r > 0 && x.teste.r > 0); R[k].sort((a, b) => b.total.r - a.total.r);
    console.log(k, 'positivas nos dois períodos:', R[k].filter(x => x.ok).length, 'de', R[k].length);
    R[k].forEach((x, i) => (i < 12 || x.ok) && console.log(x.id.padEnd(9), x.tf, x.saida.padEnd(6), 'bruto', x.bruto, ...['ajuste', 'teste', 'total'].map(p => `${p}: n${x[p].n} R${x[p].r} t${x[p].t} ac${x[p].acerto}`)));
  }
  fs.writeFileSync(out, JSON.stringify(R));
}
module.exports = { rodar };
