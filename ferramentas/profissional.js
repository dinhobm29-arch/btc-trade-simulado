// Testa a carteira do agente profissional, marcada a mercado dia a dia. Uso: node profissional.js saida.json btc=velas.json ...
require('./nucleo.js'); const fs = require('fs'), [, , saida, ...arqs] = process.argv, G = {}, D = 86400000;
for (const a of arqs) { const [k, f] = a.split('='); G[k] = agrupar(JSON.parse(fs.readFileSync(f)), D)[0]; if (fs.existsSync(f + '.d')) G[k] = JSON.parse(fs.readFileSync(f + '.d')); }
const FX = new Map(G.brl.map(x => [x[0], x[4]])), sinais = (de, ate) => AGENTE.filter(k => G[k]).flatMap(k => tartarugas(k, G[k], false, de).sinais.filter(x => x.t < ate).map(s => ({ ...s, fx: MERCADOS[k].moeda === 'R$' ? 1 : 5.5 })));
const preco = Object.fromEntries(Object.entries(G).map(([k, g]) => [k, new Map(g.map(x => [x[0], x[4]]))]));
function curva(de, ate, op) { // saldo diário com posições abertas
  const s = sinais(de, ate), pts = [], ks = Object.keys(G), ult = {};
  const fim = contaAuto(s, op), todas = [...fim.ops, ...fim.abertas];
  for (let t = de; t < ate; t += D) { let v = op.capital; for (const k of ks) ult[k] = preco[k].get(t) ?? ult[k];
    for (const o of todas) { if (o.t > t) continue; if (o.fim && o.fim <= t + D) v += o.resultado; else if (ult[o.k]) v += (resultado(o, ult[o.k], MERCADOS[o.k].cfg, true) - o.juros * (t + D - o.t) / D * o.entrada * o.qtd) * o.fx; } pts.push([t, v]); }
  let topo = op.capital, q = 0; for (const [, v] of pts) { topo = Math.max(topo, v); q = Math.max(q, 1 - v / topo); }
  const g = fim.ops.filter(o => o.resultado > 0), rs = fim.ops.map(o => o.resultado), anos = (ate - de) / D / 365, m = new Map(); let ant = op.capital; for (const [t, v] of pts) m.set(new Date(t).toISOString().slice(0, 7), v); const rm = [...m.values()].map(v => { const x = v / ant - 1; ant = v; return x; }), mu = rm.reduce((a, b) => a + b, 0) / rm.length, sd = Math.sqrt(rm.reduce((a, b) => a + (b - mu) ** 2, 0) / (rm.length - 1));
  return { retorno_pct: +(100 * (pts.at(-1)[1] / op.capital - 1)).toFixed(1), ano_pct: +(100 * ((pts.at(-1)[1] / op.capital) ** (1 / anos) - 1)).toFixed(1), queda_max_pct: +(100 * q).toFixed(1), operacoes: fim.ops.length, acerto_pct: +(100 * g.length / fim.ops.length).toFixed(1), recusadas: fim.puladas, t: +(mu / sd * Math.sqrt(rm.length)).toFixed(2), meses_pos: +(100 * rm.filter(x => x > 0).length / rm.length).toFixed(0), pior_mes: +(100 * Math.min(...rm)).toFixed(1), dias: +(fim.ops.reduce((a, o) => a + (o.fim - o.t) / D, 0) / fim.ops.length).toFixed(1), curva: pts.filter((_, i) => i % 7 === 0 || i === pts.length - 1).map(([t, v]) => [t, Math.round(v)]) };
}
const A = Date.UTC(2021, 2, 5), C = Date.UTC(2024, 0, 1), F = Date.UTC(2026, 11, 1), mostra = (n, r) => console.log(n.padEnd(26), JSON.stringify({ ...r, curva: undefined })), R = {};
for (const [n, pro, risco] of [['com regras 0,5%', true, .5], ['sem regras 0,5%', false, .5], ['com regras 1%', true, 1]]) { const op = { capital: 100000, risco, pro }, x = [curva(A, C, op), curva(C, F, op)]; mostra(n + ' ajuste', x[0]); mostra(n + ' teste', x[1]); if (pro) R[risco] = { ajuste: x[0], teste: x[1] }; }
for (const y of [2021, 2022, 2023, 2024, 2025, 2026]) { const r = curva(Math.max(A, Date.UTC(y, 0, 1)), Math.min(F, Date.UTC(y + 1, 0, 1)), { capital: 100000, risco: .5, pro: true }); (R.anos = R.anos || {})[y] = r.retorno_pct; mostra(String(y), r); }
fs.writeFileSync(saida, JSON.stringify(R));
