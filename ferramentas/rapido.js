// Testa a conta do modo rápido (5 minutos). Uso: node rapido.js saida.json pasta (com m5_PAR.json, velas de 5 min)
require('./nucleo.js'); const fs = require('fs'), [, , saida, pasta] = process.argv, V = {}, D = 86400000;
for (const k in MERCADOS) { const M = MERCADOS[k], e = M.escala || 1; if (M.par) V[k] = JSON.parse(fs.readFileSync(`${pasta}/m5_${M.par}.json`)).map(x => [x[0], x[1] * e, x[2] * e, x[3] * e, x[4] * e, x[5]]); }
const ini = V.btc[0][0], C = ini + 80 * D, F = V.btc[V.btc.length-1][0], zero = M => ({ ...M, cfg: { ...M.cfg, taxa_pct: 0, slippage_pct: 0 } });
function conta(de, ate, lim, ks = Object.keys(V), semCusto) {
  const s = ks.flatMap(k => operarRapido(semCusto ? zero(MERCADOS[k]) : MERCADOS[k], V[k], REGRA_RAPIDA(k), { aberta: false, folga: FOLGA_RAPIDA, desde: de }).filter(o => o.fim && o.t < ate).map(o => ({ ...o, k, liquida: true, fx: MERCADOS[k].moeda === 'R$' ? 1 : 5.7 })));
  const cf = {}; if (semCusto) for (const k of ks) { cf[k] = MERCADOS[k].cfg; MERCADOS[k].cfg = zero(MERCADOS[k]).cfg; } const c = contaAuto(s, { capital: 10000, ...lim }); if (semCusto) for (const k of ks) MERCADOS[k].cfg = cf[k];
  const g = c.ops.filter(o => o.resultado > 0), dias = new Map(); for (const o of c.ops) { const d = Math.floor((o.fim - 10800000) / D); dias.set(d, (dias.get(d) || 0) + o.resultado); }
  return { retorno_pct: +(c.saldo / 100 - 100).toFixed(1), operacoes: c.ops.length, por_dia: +(c.ops.length / ((ate - de) / D)).toFixed(1), acerto_pct: +(100 * g.length / c.ops.length).toFixed(0), dias_pos_pct: +(100 * [...dias.values()].filter(x => x > 0).length / dias.size).toFixed(0), queda_pct: +c.queda.toFixed(1), ganho_medio: +(g.reduce((a, o) => a + o.resultado, 0) / g.length).toFixed(2), perda_media: +(c.ops.filter(o => o.resultado <= 0).reduce((a, o) => a + o.resultado, 0) / (c.ops.length - g.length)).toFixed(2) };
}
const R = { escolha: conta(ini, C, LIM_RAPIDO), teste: conta(C, F, LIM_RAPIDO), de: C, ate: F }; console.log('escolha', JSON.stringify(R.escolha)); console.log('teste', JSON.stringify(R.teste));
console.log('teste sem custos', JSON.stringify(R.sem_custos = conta(C, F, LIM_RAPIDO, undefined, true))); console.log('teste sem freios', JSON.stringify(conta(C, F, { risco: .5 })));
console.log('só mini dólar 1%', JSON.stringify(conta(C, F, { risco: 1 }, ['dol']))); console.log('últimos 7 dias', JSON.stringify(R.sete = conta(F - 7 * D, F, LIM_RAPIDO)));
R.mercados = {}; for (const k in V) { const a = conta(ini, C, LIM_RAPIDO, [k]), b = conta(C, F, LIM_RAPIDO, [k]); R.mercados[k] = { antes: a.retorno_pct, teste: b.retorno_pct, n: b.operacoes, acerto: b.acerto_pct }; console.log(k.padEnd(5), JSON.stringify(R.mercados[k])); }
fs.writeFileSync(saida, JSON.stringify(R));
