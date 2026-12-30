// Indicação de compra/venda: 13 ferramentas votam (+1 compra, -1 venda, 0 neutro), todas com o mesmo peso.
// Os pesos e limites não foram ajustados ao histórico. O acerto passado vem de ferramentas/calibrar.js.
const IND = { stop: 3, alvo: 2, horas: 24, recuo: 0.5, validade: 6, minimo: 40 };
function ferramentas(A) { // séries de 1h sobre velas fechadas
  const g = A.h1.g, H = A.h1, c = H.c, n = c.length, media = (f, i, N) => { let s = 0; for (let k = i - N + 1; k <= i; k++) s += f(k); return s / N; };
  const mac = (() => { const l = ema(c, 26), m = ema(c, 12).map((x, i) => x - l[i]), s = ema(m, 9); return m.map((x, i) => x - s[i]); })();
  let dp = 0, dm = 0, obv = 0; const di = [0], ob = [0], k = [], st = [], T = { mac, di, k, st, bb: [], ich: [], don: [], eng: [0] };
  for (let i = 1; i < n; i++) {
    const up = g[i][2] - g[i-1][2], dn = g[i-1][3] - g[i][3];
    dp += ((up > dn && up > 0 ? up : 0) - dp) / 14; dm += ((dn > up && dn > 0 ? dn : 0) - dm) / 14; di.push(dp - dm);
    obv += Math.sign(c[i] - c[i-1]) * g[i][5]; ob.push(obv);
    const [o0, c0, o1, c1] = [g[i-1][1], c[i-1], g[i][1], c[i]];
    T.eng.push(c1 > o1 && c0 < o0 && c1 >= o0 && o1 <= c0 ? 1 : c1 < o1 && c0 > o0 && c1 <= o0 && o1 >= c0 ? -1 : 0);
  }
  T.obv = ob; T.obvm = ema(ob, 20);
  const mm = (i, N) => { let a = -Infinity, b = Infinity; for (let q = Math.max(0, i - N + 1); q <= i; q++) { a = Math.max(a, g[q][2]); b = Math.min(b, g[q][3]); } return [a, b]; };
  let dir = 1, su = -Infinity, sd = Infinity;
  for (let i = 0; i < n; i++) {
    const [a, b] = mm(i, 14); k.push(a > b ? 100 * (c[i] - b) / (a - b) : 50);
    if (i < 80) { T.bb.push(0); T.ich.push(0); T.don.push(0); } else {
      const m = media(q => c[q], i, 20), dv = Math.sqrt(media(q => (c[q] - m) ** 2, i, 20)); T.bb.push(dv ? (c[i] - m) / (2 * dv) : 0);
      const M = (N, j) => { const [x, y] = mm(j, N); return (x + y) / 2; }, a1 = (M(9, i - 26) + M(26, i - 26)) / 2, a2 = M(52, i - 26);
      T.ich.push(c[i] > Math.max(a1, a2) ? 1 : c[i] < Math.min(a1, a2) ? -1 : 0);
      const [x, y] = mm(i - 1, 20); T.don.push(c[i] > x ? 1 : c[i] < y ? -1 : 0);
    }
    const mid = (g[i][2] + g[i][3]) / 2, u = mid - 3 * H.atr[i], d = mid + 3 * H.atr[i], ant = i ? c[i-1] : c[i];
    su = ant > su ? Math.max(u, su) : u; sd = ant < sd ? Math.min(d, sd) : d; dir = c[i] > sd ? 1 : c[i] < su ? -1 : dir; st.push(dir);
  }
  T.kd = T.k.map((_, i) => i < 2 ? 50 : (k[i] + k[i-1] + k[i-2]) / 3);
  return T;
}
function votar(A, T, i) { // i: índice da vela de 15 min que fecha uma hora
  const H = A.h1, Q = A.h4, j = H.ult[i], q = Q.ult[i], p = H.c[j], s = Math.sign, r = H.rsi[j];
  const itens = [['Médias de 1h (EMA 20/50)', s(H.e20[j] - H.e50[j])], ['Média longa (EMA 200)', s(p - H.e200[j])], ['Tendência de 4h', s(Q.e20[q] - Q.e50[q])],
    ['MACD', s(T.mac[j])], ['RSI', r > 75 || r < 25 ? 0 : r > 55 ? 1 : r < 45 ? -1 : 0], ['Estocástico', s(T.k[j] - T.kd[j])],
    ['Bandas de Bollinger', Math.abs(T.bb[j]) > 1 ? 0 : T.bb[j] > .2 ? 1 : T.bb[j] < -.2 ? -1 : 0], ['ADX e direção', H.adx[j] > 20 ? s(T.di[j]) : 0], ['VWAP do dia', s(p - A.vwap[i])],
    ['Supertrend', T.st[j]], ['Volume (OBV)', s(T.obv[j] - T.obvm[j])], ['Ichimoku', T.ich[j]], ['Rompimento e candle', T.don[j] || T.eng[j]]];
  const nota = Math.round(100 * itens.reduce((t, x) => t + x[1], 0) / itens.length);
  return { nota, itens, lado: nota >= IND.minimo ? 1 : nota <= -IND.minimo ? -1 : 0, atr: H.atr[j], preco: p, t: A.v[i][0] + M15 };
}
const faixaNota = x => Math.abs(x) >= 80 ? 'forte' : Math.abs(x) >= 60 ? 'media' : 'fraca';
if (typeof module !== 'undefined') module.exports = { IND, ferramentas, votar, faixaNota };
