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

// Estratégias agressivas: mais rápidas, valem para velas de 15 min ou 1 h. f(Y, i) usa só velas até i.
const SAIDAS_AGR = { justa: { nome: 'stop justo, alvo 2x', stop: 1, alvo: 2 }, ...SAIDAS };
const horaNY = t => { // horário de verão dos EUA: 2º domingo de março ao 1º de novembro
  const a = new Date(t).getUTCFullYear(), dom = (m, k) => { const d = new Date(Date.UTC(a, m, 1)); return Date.UTC(a, m, 1 + (7 - d.getUTCDay()) % 7 + 7 * (k - 1), m === 2 ? 7 : 6); };
  return ((t - (t >= dom(2, 2) && t < dom(10, 1) ? 4 : 5) * HORA) % 86400000) / HORA;
};
function faixaSessao(Y, i, ini, fim, ate, hora) { // rompimento da faixa formada entre ini e fim (horas), válido até 'ate'
  const h = hora(Y.g[i][0]); if (h < fim || h >= ate) return 0;
  let a = -Infinity, b = Infinity, n = 0;
  for (let k = i - 1; k >= 0 && i - k < 80; k--) { const x = hora(Y.g[k][0]); if (x < ini || x > h) break; if (x < fim) { a = Math.max(a, Y.g[k][2]); b = Math.min(b, Y.g[k][3]); n++; } else if (Y.c[k] > a && a > 0 || Y.c[k] < b && b < Infinity) break; }
  if (!n) return 0; // só o primeiro fechamento fora da faixa conta
  for (let k = i - 1; hora(Y.g[k][0]) >= fim && hora(Y.g[k][0]) < h; k--) if (Y.c[k] > a || Y.c[k] < b) return 0;
  return Y.c[i] > a ? 1 : Y.c[i] < b ? -1 : 0;
}
const AGRESSIVAS = {
  s91: ['Setup 9.1 (Larry Williams)', (Y, i) => Y.s91(i)],
  s91t: ['Setup 9.1 a favor da tendência', (Y, i) => { const s = Y.s91(i); return s === Y.lado(i) ? s : 0; }],
  squeeze: ['Explosão após compressão (TTM Squeeze)', (Y, i) => { for (let k = 1; k <= 6; k++) if (!Y.sq[i-k]) return 0; return Y.sq[i] ? 0 : Math.sign(Y.c[i] - Y.m20[i]); }],
  rsi2: ['RSI de 2 períodos (Connors)', (Y, i) => { const d = Y.lado(i); return d > 0 && Y.r2[i] < 10 && Y.r2[i-1] >= 10 ? 1 : d < 0 && Y.r2[i] > 90 && Y.r2[i-1] <= 90 ? -1 : 0; }],
  londres: ['Abertura de Londres', (Y, i) => faixaSessao(Y, i, 0, 7, 10, t => t % 86400000 / HORA), 1],
  ny: ['Abertura de Nova York (ORB)', (Y, i) => faixaSessao(Y, i, 9.5, 10, 12, horaNY), 1],
  liquidez: ['Caça à liquidez (falso rompimento)', (Y, i) => { const v = Y.g[i], [a, b] = Y.ext(i - 1, 48); return v[3] < b && v[4] > b && v[2] <= a ? 1 : v[2] > a && v[4] < a && v[3] >= b ? -1 : 0; }],
  fvg: ['Reteste de fair value gap', (Y, i) => Y.fvg[i]],
  forca: ['Barra de força com volume', (Y, i) => { const v = Y.g[i], r = v[2] - v[3]; if (r < 2 * Y.atr[i-1] || v[5] < 1.5 * Y.vm[i-1]) return 0; const p = (v[4] - v[3]) / r; return p > .8 ? 1 : p < .2 ? -1 : 0; }],
  tres: ['Três velas de força na tendência', (Y, i) => { const f = k => Math.sign(Y.g[k][4] - Y.g[k][1]), s = f(i); return s && s === f(i-1) && s === f(i-2) && s !== f(i-3) && s === Y.lado(i) && Math.abs(Y.c[i] - Y.g[i-2][1]) > 1.5 * Y.atr[i] ? s : 0; }],
  nr7: ['Rompimento de vela estreita (NR7)', (Y, i) => { const a = k => Y.g[k][2] - Y.g[k][3]; for (let k = 2; k < 8; k++) if (a(i-1) >= a(i-k)) return 0; return Y.c[i] > Y.g[i-1][2] ? 1 : Y.c[i] < Y.g[i-1][3] ? -1 : 0; }],
  volat: ['Rompimento de volatilidade (Larry Williams)', (Y, i) => { const D = Y.dia[i]; if (!D) return 0; const [o, r] = D, u = o + r / 2, d = o - r / 2, c = Y.c, m = Y.dia[i-1] && Y.dia[i-1][0] === o; return c[i] > u && (!m || c[i-1] <= u) ? 1 : c[i] < d && (!m || c[i-1] >= d) ? -1 : 0; }] };
function prepararAgr(g) { // g: velas fechadas [t,o,h,l,c,v]
  const c = g.map(x => x[4]), n = c.length, e9 = ema(c, 9), e50 = ema(c, 50), e200 = ema(c, 200), atr = atrAdx(g.map(x => x[2]), g.map(x => x[3]), c)[0], r2 = rsi(c, 2), m20 = [], sq = [], vm = [], fvg = [0, 0], dia = [];
  let s = 0, s2 = 0, sv = 0; const base = c[0];
  for (let i = 0; i < n; i++) { const x = c[i] - base; s += x; s2 += x * x; sv += g[i][5]; if (i >= 20) { const y = c[i-20] - base; s -= y; s2 -= y * y; sv -= g[i-20][5]; } const N = Math.min(i + 1, 20), m = s / N; m20.push(m + base); vm.push(sv / N); sq.push(2 * Math.sqrt(Math.max(0, s2 / N - m * m)) < 1.5 * atr[i]); }
  const Y = { g, c, atr, r2, m20, sq, vm, fvg, dia };
  Y.lado = i => c[i] > e200[i] && e50[i] > e200[i] ? 1 : c[i] < e200[i] && e50[i] < e200[i] ? -1 : 0;
  Y.ext = (i, N) => { let a = -Infinity, b = Infinity; for (let k = Math.max(0, i - N + 1); k <= i; k++) { a = Math.max(a, g[k][2]); b = Math.min(b, g[k][3]); } return [a, b]; };
  const inc = i => Math.sign(e9[i] - e9[i-1]);
  Y.s91 = i => { const d = inc(i); for (let k = 1; k <= 3; k++) { const j = i - k; if (inc(j) !== d) return 0; if (inc(j-1) === -d) { const ref = d > 0 ? g[j][2] : g[j][3]; for (let q = j + 1; q < i; q++) if (d * (c[q] - ref) > 0) return 0; return d * (c[i] - ref) > 0 ? d : 0; } } return 0; };
  let z = null; for (let i = 2; i < n; i++) { let r = 0; // gap de 3 velas a favor da tendência; entra no 1º reteste que segura
    if (z) { const [d, a, b, t] = z; if (i - t > 24 || d * (c[i] - (d > 0 ? a : b)) < 0) z = null; else if (d > 0 ? g[i][3] <= b : g[i][2] >= a) { r = d; z = null; } }
    fvg.push(r); const d = Y.lado(i), up = g[i][3] - g[i-2][2], dn = g[i-2][3] - g[i][2]; if (d > 0 && up > .5 * atr[i]) z = [1, g[i-2][2], g[i][3], i]; else if (d < 0 && dn > .5 * atr[i]) z = [-1, g[i][2], g[i-2][3], i]; }
  let D = null, o = 0, h = 0, l = 0, am = null; for (const v of g) { const d = Math.floor(v[0] / 86400000); if (d !== D) { am = D === null ? null : h - l; D = d; o = v[1]; h = v[2]; l = v[3]; } else { h = Math.max(h, v[2]); l = Math.min(l, v[3]); } dia.push(am ? [o, am] : null); }
  return Y;
}
if (typeof module !== 'undefined') module.exports = { SAIDAS, SAIDAS_AGR, ESTRATEGIAS, AGRESSIVAS, preparar, prepararAgr };
