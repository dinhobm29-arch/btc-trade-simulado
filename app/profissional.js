// Agente profissional: regras públicas das Tartarugas (Richard Dennis, 1983), em velas diárias.
// Sistema 1: rompe 20 dias, sai em 10. Sistema 2: rompe 55 dias, sai em 20. Stop de 2N (N = oscilação média de 20 dias).
const SISTEMAS = [['S1', 20, 10], ['S2', 55, 20]], UM_DIA = 86400000, FINANC = 0.0003; // custo diário de manter venda ou alavancagem
const AGENTE = ['btc', 'eth', 'sol', 'xrp', 'bnb', 'doge', 'ada', 'link', 'avax', 'ltc', 'brl', 'eur', 'ouro'];
const LIMITES = { grupo: 6, direcao: 10 }; // posições no mesmo sentido: criptomoedas e carteira toda
const CRIPTOS = new Set(AGENTE.slice(0, 10));
// g: velas diárias [t,o,h,l,c]; a última pode estar em formação (aberta = true) e só serve para conferir saídas.
function tartarugas(k, g, aberta, desde = 0) {
  const M = MERCADOS[k], c = g.map(x => x[4]), N = atrAdx(g.map(x => x[2]), g.map(x => x[3]), c, 20)[0], sl = M.cfg.slippage_pct / 100, fechadas = g.length - (aberta ? 1 : 0), r = [], canal = {};
  const maxi = (i, n) => { let a = -Infinity; for (let q = Math.max(0, i - n); q < i; q++) a = Math.max(a, g[q][2]); return a; }, mini = (i, n) => { let a = Infinity; for (let q = Math.max(0, i - n); q < i; q++) a = Math.min(a, g[q][3]); return a; };
  for (const [id, ent, sai] of SISTEMAS) {
    for (let i = 60; i < fechadas; i++) {
      const lado = i + 1 < g.length && g[i+1][0] >= desde ? c[i] > maxi(i, ent) ? 1 : c[i] < mini(i, ent) ? -1 : 0 : 0; if (!lado) continue; // começa sem posição em 'desde'
      const e = g[i+1][1] * (1 + lado * sl), dist = 2 * N[i], ini = e - lado * dist; let stop = ini, q = i + 1, fim = null, saida = null, motivo = 'aberta';
      for (; q < g.length; q++) {
        if (lado > 0 ? g[q][3] <= stop : g[q][2] >= stop) { saida = (lado > 0 ? Math.min(g[q][1], stop) : Math.max(g[q][1], stop)) * (1 - lado * sl); fim = g[q][0] + UM_DIA; motivo = stop === ini ? 'stop' : 'saída móvel'; break; }
        if (q < fechadas) { const t = lado > 0 ? mini(q + 1, sai) : maxi(q + 1, sai); if (lado > 0 ? t > stop : t < stop) stop = t; }
      }
      r.push({ k, id, t: g[i+1][0], fim, lado, entrada: e, stop: ini, stopAgora: stop, alvo: e + lado * 50 * dist, saida, liquida: true, motivo, canal: ent, juros: lado < 0 || M.cfg.alavancagem_max > 1 ? FINANC : 0 });
      if (!fim) break; i = q - 1;
    }
    canal[id] = [maxi(fechadas, ent), mini(fechadas, ent)];
  }
  return { sinais: r, canal, N: N[fechadas-1] };
}
if (typeof module !== 'undefined') module.exports = { tartarugas, AGENTE, LIMITES, CRIPTOS, SISTEMAS, FINANC };
