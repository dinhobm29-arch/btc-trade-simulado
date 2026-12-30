// Estratégias clássicas de day trade. Cada uma devolve 1 (compra), -1 (venda) ou 0 no fechamento da hora j.
// Parâmetros de livro, sem ajuste ao histórico. Regras de saída em SAIDAS; tudo encerra em até 24 h.
const SAIDAS = { curta: { nome: 'stop curto, alvo 2x', stop: 1.5, alvo: 2 }, larga: { nome: 'stop largo, alvo 2x', stop: 3, alvo: 2 }, livre: { nome: 'stop largo, sem alvo', stop: 3, alvo: 50 } };
const cruz = (a, b, j) => a[j] > b[j] && a[j-1] <= b[j-1] ? 1 : a[j] < b[j] && a[j-1] >= b[j-1] ? -1 : 0;
const ESTRATEGIAS = {
  medias: ['Cruzamento de médias (9/21)', (X, j) => cruz(X.e9, X.e21, j)],
  macd: ['Cruzamento do MACD', (X, j) => cruz(X.T.mac, X.zero, j)],
  rsi: ['Reversão pelo RSI (30/70)', (X, j) => X.H.rsi[j-1] < 30 && X.H.rsi[j] >= 30 ? 1 : X.H.rsi[j-1] > 70 && X.H.rsi[j] <= 70 ? -1 : 0],
  bolVolta: ['Volta à média (Bollinger)', (X, j) => X.T.bb[j-1] < -1 && X.T.bb[j] >= -1 ? 1 : X.T.bb[j-1] > 1 && X.T.bb[j] <= 1 ? -1 : 0],
  bolRompe: ['Rompimento de Bollinger', (X, j) => X.T.bb[j-1] <= 1 && X.T.bb[j] > 1 ? 1 : X.T.bb[j-1] >= -1 && X.T.bb[j] < -1 ? -1 : 0],
  super: ['Virada do Supertrend', (X, j) => X.T.st[j] !== X.T.st[j-1] ? X.T.st[j] : 0],
  don20: ['Rompimento de 20 horas', (X, j) => X.T.don[j] && !X.T.don[j-1] ? X.T.don[j] : 0],
  dia: ['Rompimento do dia anterior', (X, j) => X.dia[j] ? (X.c[j] > X.dia[j][0] && X.c[j-1] <= X.dia[j][0] ? 1 : X.c[j] < X.dia[j][1] && X.c[j-1] >= X.dia[j][1] ? -1 : 0) : 0],
  vwap: ['Retomada da VWAP na tendência', (X, j) => { const d = X.tend[j]; return d && d * (X.c[j-1] - X.vw[j-1]) < 0 && d * (X.c[j] - X.vw[j]) > 0 ? d : 0; }],
  recuo: ['Recuo na média na tendência', (X, j) => { const d = X.tend[j]; return d && d * (X.c[j-1] - X.H.e20[j-1]) < 0 && d * (X.c[j] - X.H.e20[j]) > 0 ? d : 0; }],
  estoc: ['Estocástico na tendência', (X, j) => { const d = X.tend[j]; return d > 0 && X.T.k[j-1] < 20 && X.T.k[j] >= 20 ? 1 : d < 0 && X.T.k[j-1] > 80 && X.T.k[j] <= 80 ? -1 : 0; }],
  ichi: ['Rompimento da nuvem (Ichimoku)', (X, j) => X.T.ich[j] && X.T.ich[j] !== X.T.ich[j-1] ? X.T.ich[j] : 0],
  engolfo: ['Engolfo a favor da tendência', (X, j) => X.T.eng[j] && X.T.eng[j] === X.tend[j] ? X.T.eng[j] : 0],
  consenso: ['Consenso forte das 13 ferramentas', (X, j) => { const a = X.nota(j), b = X.nota(j - 1); return a >= 80 && b < 80 ? 1 : a <= -80 && b > -80 ? -1 : 0; }] };
function preparar(A) {
  const H = A.h1, Q = A.h4, T = ferramentas(A), c = H.c, fim = []; A.v.forEach((v, i) => { if (!((v[0] + M15) % HORA)) fim[H.ult[i]] = i; });
  for (let j = 0; j < c.length; j++) if (fim[j] === undefined) fim[j] = j ? fim[j-1] : 0; // hora com velas faltando
  const dias = new Map(); H.g.forEach(g => { const d = Math.floor(g[0] / 86400000), x = dias.get(d); dias.set(d, x ? [Math.max(x[0], g[2]), Math.min(x[1], g[3])] : [g[2], g[3]]); });
  const ks = [...dias.keys()], ant = new Map(ks.map((d, i) => [d, i ? dias.get(ks[i-1]) : null])), memo = [];
  const X = { A, T, H, c, fim, e9: ema(c, 9), e21: ema(c, 21), zero: c.map(() => 0), vw: fim.map(i => A.vwap[i]), dia: H.g.map(g => ant.get(Math.floor(g[0] / 86400000))),
    tend: fim.map((i, j) => { const q = Q.ult[i], d = q < 0 ? 0 : Math.sign(Q.e20[q] - Q.e50[q]); return d && d === Math.sign(H.e20[j] - H.e50[j]) ? d : 0; }) };
  X.nota = j => memo[j] ?? (memo[j] = votar(A, T, fim[j]).nota);
  return X;
}
if (typeof module !== 'undefined') module.exports = { SAIDAS, ESTRATEGIAS, preparar };
