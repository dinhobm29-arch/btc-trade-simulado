// Agente: 15 ferramentas votam em cada mercado. Três perfis mudam o ritmo: velas diárias, de 4 horas ou de 5 minutos.
// Entra com 'ent' de convicção; sai quando ela cai abaixo de 'sai' ou no stop móvel de 'stop' oscilações médias (ATR de 20 velas).
// Cada regra foi a melhor do próprio ritmo no período de escolha e depois testada em outro período (ferramentas/profissional.js).
const UM_DIA = 86400000, FINANC = 0.0003; // custo diário de manter venda ou alavancagem
const AGENTE = ['btc', 'eth', 'sol', 'xrp', 'bnb', 'doge', 'ada', 'link', 'avax', 'ltc', 'brl', 'eur', 'ouro'];
const LIMITES = { grupo: 6, direcao: 10 }; // posições no mesmo sentido: criptomoedas e carteira toda
const CRIPTOS = new Set(AGENTE.slice(0, 10)), MIN_DIAS = 200;
const PERFIS = {
  mod: { nome: 'Moderado', ms: UM_DIA, vela: '1d', un: 'dias', ent: .6, sai: .2, stop: 4, vende: false, risco: .5, ritmo: 'uma vez por dia, às 21h', previa: 90 },
  med: { nome: 'Menos moderado', ms: UM_DIA / 6, vela: '4h', un: 'velas de 4 h', ent: .8, sai: 0, stop: 6, vende: true, risco: .25, ritmo: 'a cada 4 horas', previa: 60 },
  agr: { nome: 'Agressivo', ms: 300000, vela: '5m', un: 'velas de 5 min', ent: .8, sai: 0, stop: 12, vende: false, risco: .25, ritmo: 'a cada 5 minutos', previa: 3 }
};
const nomesVotos = u => [`Força em 30 ${u}`, `Força em 90 ${u}`, `Força em 180 ${u}`, `Força em 365 ${u}`, 'Médias de 20 e 50', 'Médias de 50 e 200', 'Média de 200', `Rompimento de 20 ${u}`, `Rompimento de 55 ${u}`, 'MACD', 'ADX e direção', 'Supertrend', 'Ichimoku', 'Volume (OBV)', 'RSI'], N_VOTOS = 15;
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
function decidir(k, g, aberta, desde = 0, P = PERFIS.mod, X = votosDiarios(g)) {
  const M = MERCADOS[k], { nota, atr, v } = X, sl = M.cfg.slippage_pct / 100, fechadas = g.length - (aberta ? 1 : 0), sinais = [];
  for (let i = MIN_DIAS; i < fechadas && i + 1 < g.length; i++) {
    if (g[i+1][0] < desde) continue; const lado = nota[i] >= P.ent ? 1 : nota[i] <= -P.ent && (P.vende || !CRIPTOS.has(k)) ? -1 : 0; if (!lado) continue;
    const e = g[i+1][1] * (1 + lado * sl), dist = P.stop * atr[i], ini = e - lado * dist; let stop = ini, melhor = e, q = i + 1, fim = null, saida = null, motivo = 'aberta';
    for (; q < g.length; q++) {
      if (lado > 0 ? g[q][3] <= stop : g[q][2] >= stop) { saida = (lado > 0 ? Math.min(g[q][1], stop) : Math.max(g[q][1], stop)) * (1 - lado * sl); fim = g[q][0] + P.ms; motivo = stop === ini ? 'stop' : 'saída móvel'; break; }
      if (q >= fechadas) break;
      if (q + 1 < g.length && lado * nota[q] < P.sai) { saida = g[q+1][1] * (1 - lado * sl); fim = g[q+1][0]; motivo = 'virada'; break; }
      melhor = lado > 0 ? Math.max(melhor, g[q][4]) : Math.min(melhor, g[q][4]); const t = melhor - lado * P.stop * atr[q]; if (lado > 0 ? t > stop : t < stop) stop = t;
    }
    sinais.push({ k, id: 'V', t: g[i+1][0], fim, lado, entrada: e, stop: ini, stopAgora: stop, alvo: e + lado * 50 * dist, saida, liquida: true, motivo, favor: v[i].filter(x => x === lado).length, juros: lado < 0 || M.cfg.alavancagem_max > 1 ? FINANC : 0 });
    if (!fim) break; i = q - 1;
  }
  return { sinais, nota: nota[fechadas-1], votos: v[fechadas-1] };
}
if (typeof module !== 'undefined') module.exports = { decidir, votosDiarios, nomesVotos, N_VOTOS, PERFIS, AGENTE, LIMITES, CRIPTOS, FINANC };
