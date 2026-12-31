// Agente: 15 ferramentas votam em cada mercado, uma vez por dia, em velas diárias.
// Entra com 60% de convicção, sai quando ela cai abaixo de 20% ou no stop móvel de 4 oscilações médias (ATR de 20 dias).
// Regra escolhida entre 72 com dados de 2019 a 2023 e testada de 2024 em diante (ferramentas/profissional.js).
const UM_DIA = 86400000, FINANC = 0.0003; // custo diário de manter venda ou alavancagem
const AGENTE = ['btc', 'eth', 'sol', 'xrp', 'bnb', 'doge', 'ada', 'link', 'avax', 'ltc', 'brl', 'eur', 'ouro'];
const LIMITES = { grupo: 6, direcao: 10 }; // posições no mesmo sentido: criptomoedas e carteira toda
const CRIPTOS = new Set(AGENTE.slice(0, 10)), REGRA = { ent: .6, sai: .2, stop: 4 }, MIN_DIAS = 200;
const VOTOS = ['Força em 1 mês', 'Força em 3 meses', 'Força em 6 meses', 'Força em 1 ano', 'Médias de 20 e 50 dias', 'Médias de 50 e 200 dias', 'Média de 200 dias', 'Rompimento de 20 dias', 'Rompimento de 55 dias', 'MACD', 'ADX e direção', 'Supertrend', 'Ichimoku', 'Volume (OBV)', 'RSI'];
function votosDiarios(g) { // g: velas diárias [t,o,h,l,c,v]; devolve os votos (+1, 0, -1) de cada dia e a oscilação média
  const c = g.map(x => x[4]), h = g.map(x => x[2]), l = g.map(x => x[3]), s = Math.sign, [atr, adx] = atrAdx(h, l, c, 20), e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200), T = ferramentas({ h1: { g, c, atr } }), r = rsi(c, 14), v = []; let d20 = 0, d55 = 0;
  const mo = (i, N) => i >= N ? s(c[i] - c[i-N]) : 0, faixa = (i, N) => { let a = -Infinity, b = Infinity; for (let q = Math.max(0, i - N); q < i; q++) { a = Math.max(a, h[q]); b = Math.min(b, l[q]); } return [a, b]; };
  for (let i = 0; i < g.length; i++) {
    const [a, b] = faixa(i, 20), [A, B] = faixa(i, 55); d20 = c[i] > a ? 1 : c[i] < b ? -1 : d20; d55 = c[i] > A ? 1 : c[i] < B ? -1 : d55;
    v.push([mo(i, 30), mo(i, 90), mo(i, 180), mo(i, 365), s(e20[i] - e50[i]), s(e50[i] - e200[i]), s(c[i] - e200[i]), d20, d55, s(T.mac[i]), adx[i] > 20 ? s(T.di[i]) : 0, T.st[i], T.ich[i], s(T.obv[i] - T.obvm[i]), r[i] > 55 ? 1 : r[i] < 45 ? -1 : 0]);
  }
  return { v, atr, nota: v.map((x, i) => i < MIN_DIAS ? 0 : x.reduce((p, q) => p + q, 0) / x.length) };
}
// 'aberta': a última vela ainda está em formação e só serve para conferir o stop. Começa sem posição em 'desde'.
function decidir(k, g, aberta, desde = 0) {
  const M = MERCADOS[k], X = votosDiarios(g), { nota, atr, v } = X, sl = M.cfg.slippage_pct / 100, fechadas = g.length - (aberta ? 1 : 0), sinais = [];
  for (let i = MIN_DIAS; i < fechadas && i + 1 < g.length; i++) {
    if (g[i+1][0] < desde) continue; const lado = nota[i] >= REGRA.ent ? 1 : nota[i] <= -REGRA.ent && !CRIPTOS.has(k) ? -1 : 0; if (!lado) continue;
    const e = g[i+1][1] * (1 + lado * sl), dist = REGRA.stop * atr[i], ini = e - lado * dist; let stop = ini, melhor = e, q = i + 1, fim = null, saida = null, motivo = 'aberta';
    for (; q < g.length; q++) {
      if (lado > 0 ? g[q][3] <= stop : g[q][2] >= stop) { saida = (lado > 0 ? Math.min(g[q][1], stop) : Math.max(g[q][1], stop)) * (1 - lado * sl); fim = g[q][0] + UM_DIA; motivo = stop === ini ? 'stop' : 'saída móvel'; break; }
      if (q >= fechadas) break;
      if (q + 1 < g.length && lado * nota[q] < REGRA.sai) { saida = g[q+1][1] * (1 - lado * sl); fim = g[q+1][0]; motivo = 'virada'; break; }
      melhor = lado > 0 ? Math.max(melhor, g[q][4]) : Math.min(melhor, g[q][4]); const t = melhor - lado * REGRA.stop * atr[q]; if (lado > 0 ? t > stop : t < stop) stop = t;
    }
    sinais.push({ k, id: 'V', t: g[i+1][0], fim, lado, entrada: e, stop: ini, stopAgora: stop, alvo: e + lado * 50 * dist, saida, liquida: true, motivo, favor: v[i].filter(x => x === lado).length, juros: lado < 0 || M.cfg.alavancagem_max > 1 ? FINANC : 0 });
    if (!fim) break; i = q - 1;
  }
  return { sinais, nota: nota[fechadas-1], votos: v[fechadas-1] };
}
if (typeof module !== 'undefined') module.exports = { decidir, votosDiarios, VOTOS, REGRA, AGENTE, LIMITES, CRIPTOS, FINANC };
