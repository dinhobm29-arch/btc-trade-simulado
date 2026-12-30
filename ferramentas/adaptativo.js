// Escolhe a melhor estratégia para cada situação do mercado e testa essa escolha mês a mês, só com dados do passado.
// Uso: node adaptativo.js saida.json btc=arquivo.json ... (com o mesmo nome de mercado do app)
require('./nucleo.js'); const fs = require('fs'), [, , saida, ...arqs] = process.argv, R = {}; try { Object.assign(R, JSON.parse(fs.readFileSync(saida))); } catch {}
const est = a => { const n = a.length; if (n < 2) return { n, r: 0, acerto: 0, t: 0 }; const m = a.reduce((x, y) => x + y, 0) / n, d = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)); return { n, r: +m.toFixed(3), acerto: +(100 * a.filter(x => x > 0).length / n).toFixed(1), t: +(d ? m / d * Math.sqrt(n) : 0).toFixed(2) }; };
for (const a of arqs) {
  const [k, f] = a.split('='), M = MERCADOS[k], v = JSON.parse(fs.readFileSync(f)), X = preparar(analisar(v)), H = X.H, sit = new Map(), C = [];
  for (let j = 30; j < H.c.length; j++) sit.set(H.g[j][0] + HORA, situacao(X, j));
  const Y = prepararAgr(H.g), add = (id, s, fn, S) => C.push({ id, saida: s, ops: percorrer(M, v, H.g, H.atr, X.fim, HORA, fn, S).filter(o => o.r !== undefined).map(o => ({ ...o, s: sit.get(o.t) })) });
  for (const id in ESTRATEGIAS) for (const s in SAIDAS) add(id, s, j => ESTRATEGIAS[id][1](X, j), SAIDAS[s]);
  for (const id in AGRESSIVAS) if (!AGRESSIVAS[id][2] && !(k === 'ind' && id === 'forca')) for (const s in SAIDAS_AGR) add(id, s, j => AGRESSIVAS[id][1](Y, j), SAIDAS_AGR[s]);
  // melhor por situação: resultado médio positivo, pelo menos MIN operações, maior t; senão, não opera
  const melhor = (g, ate, de = 0, MIN = k === 'ind' ? 15 : 30) => { let b = null; for (const c of C) { const e = est(c.ops.filter(o => o.fim <= ate && o.t >= de && (!g || o.s === g)).map(o => o.r)); if (e.n >= MIN && e.r > 0 && (!b || e.t > b.e.t)) b = { c, e }; } return b; };
  const ini = v[M.aquece][0], comeco = ini + (k === 'ind' ? 300 : 730) * 86400000, wf = { situacao: [], recente: [], fixo: [] }, livre = { situacao: 0, recente: 0 };
  const d0 = new Date(comeco); let mes = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 1), primeiro = mes;
  while (mes < v[v.length-1][0]) {
    const d = new Date(mes), prox = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1), no = (c, g) => c ? c.c.ops.filter(o => o.t >= mes && o.t < prox && (!g || o.s === g)) : [];
    const junta = { situacao: Object.keys(SITUACOES).flatMap(g => no(melhor(g, mes), g)), recente: no(melhor(null, mes, mes - 180 * 86400000, 15)) };
    for (const q in junta) for (const o of junta[q].sort((x, y) => x.t - y.t)) if (o.t >= livre[q]) { wf[q].push(o.r); livre[q] = o.fim; }
    mes = prox;
  }
  wf.fixo = C.find(c => c.id === M.alerta.id && c.saida === M.alerta.saida).ops.filter(o => o.t >= primeiro).map(o => o.r);
  R[k] = { desde: primeiro, teste: Object.fromEntries(Object.entries(wf).map(([q, x]) => [q, est(x)])), escolha: Object.fromEntries(Object.keys(SITUACOES).map(g => { const b = melhor(g, Infinity); return [g, b && { id: b.c.id, saida: b.c.saida, ...b.e }]; })) };
  console.log(k, 'desde', new Date(primeiro).toISOString().slice(0, 7), JSON.stringify(R[k].teste)); for (const g in SITUACOES) console.log('  ', g, JSON.stringify(R[k].escolha[g]));
}
fs.writeFileSync(saida, JSON.stringify(R));
