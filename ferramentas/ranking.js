// Compara as estratégias no histórico, com custos, e mede a faixa de preço projetada.
// Uso: node ranking.js pasta_app btc=arquivo.json eur=... (atualiza ranking.json e calibragem.json)
require('./nucleo.js'); const fs = require('fs'), [, , pasta, ...arqs] = process.argv;
const le = f => { try { return JSON.parse(fs.readFileSync(pasta + '/' + f)); } catch { return {}; } }, R = le('ranking.json'), C = {};
const est = a => { const n = a.length, m = a.reduce((x, y) => x + y, 0) / n, d = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)); return { n, r: +m.toFixed(3), acerto: +(100 * a.filter(x => x > 0).length / n).toFixed(1), t: +(m / d * Math.sqrt(n)).toFixed(2) }; };
for (const a of arqs) {
  const [k, f] = a.split('='), M = MERCADOS[k], v = JSON.parse(fs.readFileSync(f)), X = preparar(analisar(v)), H = X.H, L = [];
  const testar = (id, s, tf, g, atr, fim, sinal, saida) => {
    const go = cfg => percorrer(M, v, g, atr, fim, tf === '15m' ? M15 : HORA, sinal, saida, { cfg }).filter(o => o.r !== undefined), o = go(M.cfg), z = go({ ...M.cfg, taxa_pct: 0, slippage_pct: 0 });
    const p = [o.filter(x => x.t < M.corte), o.filter(x => x.t >= M.corte)].map(x => x.map(y => y.r)); if (Math.min(p[0].length, p[1].length) < 15) return;
    L.push({ id, saida: s, tf, ajuste: est(p[0]), teste: est(p[1]), total: est([...p[0], ...p[1]]), bruto: est(z.map(x => x.r)).r, alvo: +(100 * o.filter(x => x.motivo === 'alvo').length / o.length).toFixed(1), stop: +(100 * o.filter(x => x.motivo === 'stop').length / o.length).toFixed(1) });
  };
  for (const id in ESTRATEGIAS) for (const s in SAIDAS) testar(id, s, '1h', H.g, H.atr, X.fim, j => ESTRATEGIAS[id][1](X, j), SAIDAS[s]);
  const q = { '15m': [prepararAgr(v), v.map((_, i) => i)], '1h': [prepararAgr(H.g), X.fim] }, tfs = k === 'ind' ? ['1h'] : ['15m', '1h']; // o índice só tem 1 h no histórico longo
  for (const id in AGRESSIVAS) { if (k === 'ind' && (id === 'forca' || AGRESSIVAS[id][2]) || M.b3 && id === 'londres') continue; // sem volume no índice; Londres é antes do pregão
    for (const tf of AGRESSIVAS[id][2] ? ['15m'] : tfs) for (const s in SAIDAS_AGR) testar(id, s, tf, q[tf][0].g, q[tf][0].atr, q[tf][1], j => AGRESSIVAS[id][1](q[tf][0], j), SAIDAS_AGR[s]); }
  L.forEach(x => x.ok = x.ajuste.r > 0 && x.teste.r > 0); L.sort((a, b) => b.total.r - a.total.r); R[k] = L;
  C[k] = {}; for (const [h, n] of [[4, 16], [24, M.dia]]) { const p = [[], []]; for (let i = M.aquece; i < v.length - n; i++) if (!((v[i][0] + M15) % HORA)) p[v[i][0] < M.corte ? 0 : 1].push((v[i+n][4] - v[i][4]) / H.atr[H.ult[i]]);
    const o = p[0].sort((x, y) => x - y), lo = o[Math.floor(.1 * o.length)], hi = o[Math.floor(.9 * o.length)]; C[k][h] = { lo: +lo.toFixed(2), hi: +hi.toFixed(2), cobertura: +(100 * p[1].filter(x => x >= lo && x <= hi).length / p[1].length).toFixed(1) }; }
  console.log(`${k}: ${v.length} velas, positivas nos dois períodos ${L.filter(x => x.ok).length} de ${L.length}, sem custos ${L.filter(x => x.bruto > 0).length}`, JSON.stringify(C[k]));
  L.filter((x, i) => i < 5 || (x.id === 'consenso' && x.saida === 'larga')).forEach(x => console.log('  ', x.id, x.tf, x.saida, 'n', x.total.n, 'bruto', x.bruto, 'aj', x.ajuste.r, 'te', x.teste.r, 'tot', x.total.r, 't', x.total.t));
}
fs.writeFileSync(pasta + '/ranking.json', JSON.stringify(R)); fs.writeFileSync(pasta + '/calibragem.json', JSON.stringify({ ...Object.fromEntries(Object.entries(le('calibragem.json')).filter(([, x]) => !x.tab)), ...C }));
