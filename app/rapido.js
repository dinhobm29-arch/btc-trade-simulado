// Modo rápido: analisa velas fechadas de 5 minutos e busca ganhos pequenos. Cada operação dura no máximo 1 hora.
const M5 = 300000, MAX_RAPIDO = 12, AQUECE_RAPIDO = 300; // 12 velas = 1 hora
const RAPIDOS = {
  volta: 'Volta à média (Bollinger)', rsi2: 'Recuo na tendência (RSI de 2)', recuo: 'Toque na média de 21', rompe: 'Rompimento de 20 velas', exaustao: 'Exaustão (RSI de 14)'
};
function prepararRapido(v) {
  const c = v.map(x => x[4]), n = c.length, atr = atrAdx(v.map(x => x[2]), v.map(x => x[3]), c)[0], e21 = ema(c, 21), e50 = ema(c, 50), e200 = ema(c, 200), r2 = rsi(c, 2), r14 = rsi(c, 14), z = [], b = c[0]; let s = 0, q = 0;
  for (let i = 0; i < n; i++) { const x = c[i] - b; s += x; q += x * x; if (i >= 20) { const y = c[i-20] - b; s -= y; q -= y * y; } const m = s / 20, d = Math.sqrt(Math.max(1e-18, q / 20 - m * m)); z.push(i < 20 ? 0 : (x - m) / (2 * d)); }
  const T = i => c[i] > e200[i] && e50[i] > e200[i] ? 1 : c[i] < e200[i] && e50[i] < e200[i] ? -1 : 0;
  return { v, atr, sinal: {
    volta: i => z[i-1] < -1 && z[i] >= -1 ? 1 : z[i-1] > 1 && z[i] <= 1 ? -1 : 0,
    rsi2: i => T(i) > 0 && r2[i] < 5 ? 1 : T(i) < 0 && r2[i] > 95 ? -1 : 0,
    recuo: i => T(i) > 0 && v[i][3] <= e21[i] && c[i] > e21[i] && c[i] > v[i][1] ? 1 : T(i) < 0 && v[i][2] >= e21[i] && c[i] < e21[i] && c[i] < v[i][1] ? -1 : 0,
    rompe: i => { let a = -Infinity, m = Infinity; for (let k = i - 20; k < i; k++) { a = Math.max(a, v[k][2]); m = Math.min(m, v[k][3]); } return c[i] > a ? 1 : c[i] < m ? -1 : 0; },
    exaustao: i => r14[i-1] < 25 && r14[i] >= 25 ? 1 : r14[i-1] > 75 && r14[i] <= 75 ? -1 : 0 } };
}
// Operações desde 'desde'. A última vela pode estar em formação (aberta = true): serve para sair, nunca para decidir entrada.
// R = { id, stop (em ATR), alvo (em vezes o stop) }. O alvo nunca é menor que 'folga' vezes o custo de ida e volta.
function operarRapido(M, v, R, { desde = 0, aberta = true, folga = 2, X = prepararRapido(v) } = {}) {
  const cfg = M.cfg, tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, r = [], f = X.sinal[R.id];
  for (let i = AQUECE_RAPIDO; i < v.length - 1; i++) {
    const t = v[i+1][0]; if (t < desde || t !== v[i][0] + M5 || !M.entrar(t) || !M.aberto(t) || !M.aberto(t + 3600000)) continue;
    const s = f(i); if (!s) continue;
    const e = v[i+1][1] * (1 + s * sl), alvoD = Math.max(R.stop * R.alvo * X.atr[i], folga * 2 * (tx + sl) * e), dist = alvoD / R.alvo, stop = e - s * dist, alvo = e + s * alvoD, op = { t, fim: null, lado: s, entrada: e, stop, alvo, saida: null, motivo: 'aberta', id: R.id, ate: t + MAX_RAPIDO * M5 }; let m = i + 1;
    for (; m < v.length; m++) {
      const x = v[m], fechada = !aberta || m < v.length - 1;
      if (x[0] >= op.ate) { op.saida = x[1] * (1 - s * sl); op.motivo = 'tempo'; op.fim = op.ate; m--; break; }
      if (s > 0 ? x[3] <= stop : x[2] >= stop) { op.saida = (s > 0 ? Math.min(x[1], stop) : Math.max(x[1], stop)) * (1 - s * sl); op.motivo = 'stop'; op.fim = x[0] + M5; break; }
      if (s > 0 ? x[2] >= alvo : x[3] <= alvo) { op.saida = alvo; op.motivo = 'alvo'; op.fim = x[0] + M5; break; }
      if (fechada && x[0] + M5 >= op.ate) { op.saida = x[4] * (1 - s * sl); op.motivo = 'tempo'; op.fim = op.ate; break; }
    }
    if (op.fim) op.r = (s * (op.saida - e) - tx * (op.saida + e)) / (dist + 2 * (tx + sl) * e);
    r.push(op); if (!op.fim) break; i = m - 1; // a próxima decisão usa a vela em que saiu
  }
  return r;
}
// Regra de cada mercado: a melhor nos 80 primeiros dias do teste. Nenhuma deu lucro nos dois períodos.
const REGRA_RAPIDA = k => k === 'dol' ? { id: 'volta', stop: 3, alvo: 1 } : { id: 'rsi2', stop: 3, alvo: .5 };
const FOLGA_RAPIDA = 2.5, LIM_RAPIDO = { risco: .25, max: 3, perdaDia: 2 };
if (typeof module !== 'undefined') module.exports = { M5, RAPIDOS, prepararRapido, operarRapido, AQUECE_RAPIDO, MAX_RAPIDO, REGRA_RAPIDA, FOLGA_RAPIDA, LIM_RAPIDO };
