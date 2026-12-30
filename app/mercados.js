// Tudo que muda de um mercado para outro. Horas em UTC (Brasília + 3 h).
const diaUtil = t => { const d = new Date(t).getUTCDay(); return d > 0 && d < 6; }, hUTC = t => t % 86400000 / HORA;
// Custos da B3 estimados: 1 tick de execução por lado mais corretagem e taxas. Dólar em pontos (R$ por US$ 1.000).
const CFG_IND = { ...CFG, vender: true, taxa_pct: 0.0015, slippage_pct: 0.003, alavancagem_max: 20, contrato: 0.2 };
const CFG_DOL = { ...CFG, vender: true, taxa_pct: 0.002, slippage_pct: 0.009, alavancagem_max: 20, contrato: 10 };
const MERCADOS = {
  btc: { alerta: { id: 'consenso', saida: 'larga' }, par: 'BTCUSDT', nome: 'Bitcoin', casas: 2, casasG: 0, moeda: 'USDT', cfg: CFG, aberto: () => true, margem: 8200, robo: true, entrar: () => true, fecha: null, dia: 96, corte: Date.UTC(2024, 0, 1), per: ['até 2023', 'desde 2024'], aquece: 8000 },
  eur: { alerta: { id: 'consenso', saida: 'larga' }, par: 'EURUSDT', nome: 'Euro/Dólar', casas: 4, casasG: 4, moeda: 'USDT', cfg: CFG_EUR, aberto: forexAberto, margem: 11900, robo: true, entrar: t => hUTC(t) >= 7 && hUTC(t) < 17, fecha: 20, dia: 96, corte: Date.UTC(2024, 0, 1), per: ['até 2023', 'desde 2024'], aquece: 8000 },
  ind: { alerta: { id: 'tres', saida: 'curta' }, nome: 'Mini índice', casas: 0, casasG: 0, moeda: 'R$', cfg: CFG_IND, aberto: t => diaUtil(t) && hUTC(t) >= 13 && hUTC(t) < 21, min: 1200, entrar: t => hUTC(t) >= 14 && hUTC(t) <= 19, fecha: 'dia', dia: 28, corte: Date.UTC(2026, 0, 1), per: ['2025', '2026'], aquece: 2400, b3: true, noticias: 'eur' },
  dol: { alerta: { id: 'super', saida: 'larga' }, par: 'USDTBRL', escala: 1000, nome: 'Mini dólar', casas: 1, casasG: 0, moeda: 'R$', cfg: CFG_DOL, aberto: t => diaUtil(t) && hUTC(t) >= 12 && hUTC(t) < 21, margem: 12000, min: 1500, entrar: t => hUTC(t) >= 13 && hUTC(t) <= 19, fecha: 'dia', dia: 36, corte: Date.UTC(2024, 0, 1), per: ['até 2023', 'desde 2024'], aquece: 8000, b3: true, noticias: 'eur' } };
const diaDe = t => Math.floor(t / 86400000);
const fimDoPregao = (M, v, m) => M.fecha === 'dia' ? !v[m+1] || diaDe(v[m+1][0]) !== diaDe(v[m][0]) : M.fecha ? (v[m][0] + M15) % 86400000 === M.fecha * HORA : false;
// Percorre um sinal no histórico, com custos. Uma operação por vez; stop e alvo juntos contam como stop.
function percorrer(M, v, g, atr, fim, ms, sinal, saida, { cfg = M.cfg, de = M.aquece } = {}) {
  const tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, r = []; let livre = de;
  for (let j = 1; j < g.length; j++) {
    const i = fim[j]; if (i < livre || i >= v.length - 1 || v[i][0] + M15 !== g[j][0] + ms) continue;
    if (!M.entrar(v[i][0] + M15) || (M.fecha === 'dia' && fimDoPregao(M, v, i))) continue;
    const s = sinal(j); if (!s) continue;
    const e = v[i+1][1] * (1 + s * sl), dist = saida.stop * atr[j], stop = e - s * dist, alvo = e + s * dist * saida.alvo; let sai, motivo, m = i + 1;
    for (; m < v.length; m++) {
      if (s * ((s > 0 ? v[m][3] : v[m][2]) - stop) <= 0) { sai = (s > 0 ? Math.min(v[m][1], stop) : Math.max(v[m][1], stop)) * (1 - s * sl); motivo = 'stop'; break; }
      if (s * ((s > 0 ? v[m][2] : v[m][3]) - alvo) >= 0) { sai = alvo; motivo = 'alvo'; break; }
      if (m >= i + 96 || fimDoPregao(M, v, m)) { if (m === v.length - 1 && m < i + 96) { m = v.length; break; } sai = v[m][4] * (1 - s * sl); motivo = 'tempo'; break; }
    }
    if (!motivo) { r.push({ t: v[i][0] + M15, lado: s, entrada: e, stop, alvo, motivo: 'aberta' }); break; }
    r.push({ t: v[i][0] + M15, fim: v[m][0] + M15, lado: s, entrada: e, stop, alvo, saida: sai, motivo, r: (s * (sai - e) - tx * (sai + e)) / (dist + 2 * (tx + sl) * e) }); livre = m;
  }
  return r;
}
// Situação do mercado na hora j: tendência (ADX de 1 h acima de 20) e agitação (oscilação acima da mediana de 30 dias).
const SITUACOES = { TA: 'com tendência e agitado', TC: 'com tendência e calmo', LA: 'lateral e agitado', LC: 'lateral e calmo' };
function situacao(X, j) {
  const H = X.H, p = k => H.atr[k] / H.c[k], n = Math.min(j, 720), x = p(j); let m = 0; for (let k = j - n; k < j; k++) if (p(k) < x) m++;
  return (H.adx[j] > 20 ? 'T' : 'L') + (m > n / 2 ? 'A' : 'C');
}
// Sinal de entrada, em velas de 1 h. Com 'escolha' (adaptativo.json), usa a melhor estratégia para a situação atual;
// sem ela, o gatilho fixo M.alerta. Usado na tela e nos avisos enviados pelo GitHub.
function entrada(M, A, escolha, X = preparar(A)) {
  const H = X.H, v = A.v, Y = prepararAgr(H.g), f = c => AGRESSIVAS[c.id] ? j => AGRESSIVAS[c.id][1](Y, j) : j => ESTRATEGIAS[c.id][1](X, j);
  let i = v.length - 1; while ((v[i][0] + M15) % HORA) i--;
  const j = H.ult[i], t = v[i][0] + M15, sit = situacao(X, j), c = escolha ? escolha[sit] : M.alerta, S = SAIDAS_AGR[(c || M.alerta).saida];
  const lado = c && M.entrar(t) ? f(c)(j) : 0, p = H.c[j], d = S.stop * H.atr[j], de = M.min || 3000;
  let passado = escolha ? Object.entries(escolha).filter(x => x[1]).flatMap(([g, x]) => percorrer(M, v, H.g, H.atr, X.fim, HORA, k => situacao(X, k) === g ? f(x)(k) : 0, SAIDAS_AGR[x.saida], { de }).map(o => ({ ...o, id: x.id })))
    : percorrer(M, v, H.g, H.atr, X.fim, HORA, f(c), S, { de }).map(o => ({ ...o, id: c.id }));
  let livre = 0; passado = passado.sort((a, b) => a.t - b.t).filter(o => o.t >= livre && (livre = o.fim || Infinity));
  return { lado, t, preco: p, dist: d, stop: p - lado * d, alvo: p + lado * d * S.alvo, S, sit, c, passado };
}
const nomeDe = id => (ESTRATEGIAS[id] || AGRESSIVAS[id])[0];
if (typeof module !== 'undefined') module.exports = { MERCADOS, percorrer, entrada, diaDe, SITUACOES, situacao, nomeDe, CFG_IND, CFG_DOL };
