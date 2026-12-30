// Mesmo motor de estrategia.py. ferramentas/paridade.js confere que os resultados são iguais.
const M15 = 900000, HORA = 3600000, AQUECIMENTO = 8000;
const CFG = { capital: 10000, risco_pct: 0.5, perda_dia_pct: 1.5, max_trades_dia: 3, alavancagem_max: 1,
  taxa_pct: 0.10, slippage_pct: 0.02, nota_min: 80, gatilhos: ['rompimento'], stop_atr: 3, alvo_r: 4,
  horas_max: 24, vender: false, horario: null, fecha_hora: null };
const CFG_EUR = { ...CFG, vender: true, horario: [7, 17], fecha_hora: 20, alavancagem_max: 5,
  taxa_pct: 0.005, slippage_pct: 0.005, horas_max: 13, nota_min: 65, stop_atr: 1.5 };

function ema(x, n) { const k = 2 / (n + 1); let e = x[0]; return x.map(v => e += k * (v - e)); }
function rsi(c, n = 14) {
  let g = 0, p = 0; const r = [50];
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i-1];
    g += (Math.max(d, 0) - g) / n; p += (Math.max(-d, 0) - p) / n;
    r.push(g + p ? 100 * g / (g + p) : 50);
  }
  return r;
}
function atrAdx(h, l, c, n = 14) {
  let a = h[0] - l[0], dp = 0, dm = 0, dx = 0; const atr = [a], adx = [0];
  for (let i = 1; i < c.length; i++) {
    const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i-1]), Math.abs(l[i] - c[i-1]));
    const up = h[i] - h[i-1], dn = l[i-1] - l[i];
    a += (tr - a) / n;
    dp += ((up > dn && up > 0 ? up : 0) - dp) / n;
    dm += ((dn > up && dn > 0 ? dn : 0) - dm) / n;
    dx += ((dp + dm ? 100 * Math.abs(dp - dm) / (dp + dm) : 0) - dx) / n;
    atr.push(a); adx.push(dx);
  }
  return [atr, adx];
}
function agrupar(velas, ms) {
  const g = [], ult = [];
  for (const v of velas) {
    const t = v[0] - v[0] % ms;
    let u = g[g.length-1];
    if (!u || u[0] !== t) g.push([t, ...v.slice(1, 6)]);
    else { u[2] = Math.max(u[2], v[2]); u[3] = Math.min(u[3], v[3]); u[4] = v[4]; u[5] += v[5]; }
    ult.push(g.length - (v[0] + M15 >= t + ms ? 1 : 2)); // só velas já fechadas
  }
  return [g, ult];
}
function analisar(velas) {
  const c = velas.map(v => v[4]), A = { v: velas, c, ema50: ema(c, 50), vwap: [] };
  const lenta = ema(c, 26), macd = ema(c, 12).map((x, i) => x - lenta[i]), sinal = ema(macd, 9);
  A.macdh = macd.map((x, i) => x - sinal[i]);
  let dia = null, pv = 0, vol = 0;
  for (const v of velas) {
    const d = Math.floor(v[0] / 86400000);
    if (d !== dia) { dia = d; pv = vol = 0; }
    pv += (v[2] + v[3] + v[4]) / 3 * v[5]; vol += v[5];
    A.vwap.push(vol ? pv / vol : v[4]);
  }
  for (const [nome, ms] of [['h1', HORA], ['h4', 4 * HORA]]) {
    const [g, ult] = agrupar(velas, ms), gc = g.map(x => x[4]);
    const [atr, adx] = atrAdx(g.map(x => x[2]), g.map(x => x[3]), gc);
    A[nome] = { g, ult, c: gc, e20: ema(gc, 20), e50: ema(gc, 50), e200: ema(gc, 200), rsi: rsi(gc), atr, adx };
  }
  const H = A.h1, ant = i => i ? H.g.slice(Math.max(0, i - 24), i) : [H.g[0]];
  H.max24 = H.g.map((_, i) => Math.max(...ant(i).map(x => x[2])));
  H.min24 = H.g.map((_, i) => Math.min(...ant(i).map(x => x[3])));
  H.volm = H.g.map((_, i) => i ? ant(i).reduce((s, x) => s + x[5], 0) / Math.min(i, 24) : 0);
  return A;
}
function avaliar(A, i, s) {
  const H = A.h1, Q = A.h4, j = H.ult[i], k = Q.ult[i], p = A.c[i];
  const vol = H.volm[j] ? H.g[j][5] / H.volm[j] : 0, forca = s > 0 ? H.rsi[j] : 100 - H.rsi[j];
  const itens = [
    ['Tendência de 4h', 20, s * (Q.e50[k] - Q.e200[k]) > 0],
    ['Preço x média de 4h', 15, s * (p - Q.e50[k]) > 0],
    ['Tendência de 1h', 15, s * (H.e20[j] - H.e50[j]) > 0],
    ['Força da tendência (ADX)', 10, H.adx[j] > 20],
    ['Preço x VWAP do dia', 10, s * (p - A.vwap[i]) > 0],
    ['Momento de 15 min (MACD)', 10, s * A.macdh[i] > 0],
    ['Volume acima da média', 10, vol > 1.2],
    ['RSI sem exagero', 10, forca > 45 && forca < 75]];
  let gat = null;
  if (H.g[j][0] + HORA === A.v[i][0] + M15) {
    const nivel = s > 0 ? H.max24[j] : H.min24[j];
    if (s * (p - nivel) > 0) gat = 'rompimento';
    else if (s * (H.c[j-1] - H.e20[j-1]) < 0 && s * (p - H.e20[j]) > 0 && s * (H.e20[j] - H.e50[j]) > 0) gat = 'recuo';
  }
  return { nota: itens.reduce((t, x) => t + (x[2] ? x[1] : 0), 0), gat, itens };
}
function simular(A, cfg, inicio = 0, bloqueios = []) {
  const v = A.v, tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, ops = [];
  let saldo = cfg.capital, pos = null, pend = null, dia = null, nDia = 0, saldoDia = saldo;
  for (let i = AQUECIMENTO; i < v.length; i++) {
    const [t, o, h, l, c] = v[i];
    if (t < inicio) continue;
    const d = Math.floor(t / 86400000);
    if (d !== dia) { dia = d; nDia = 0; saldoDia = saldo; }
    if (pend && !pos) {
      const { s, dist, nota, gat } = pend, e = o * (1 + s * sl), custo = 2 * (tx + sl) * e;
      const q = Math.min(saldo * cfg.risco_pct / 100 / (dist + custo), saldo * cfg.alavancagem_max / e);
      pos = { lado: s, entrada_t: t, entrada: e, stop: e - s * dist, alvo: e + s * dist * cfg.alvo_r,
        qtd: q, nota, gatilho: gat, risco: q * (dist + custo) };
      nDia++;
    }
    pend = null;
    if (pos) {
      const s = pos.lado; let sai, motivo;
      if (s * ((s > 0 ? l : h) - pos.stop) <= 0) { sai = s > 0 ? Math.min(o, pos.stop) : Math.max(o, pos.stop); motivo = 'stop'; }
      else if (s * ((s > 0 ? h : l) - pos.alvo) >= 0) { sai = pos.alvo; motivo = 'alvo'; }
      else if (t + M15 - pos.entrada_t >= cfg.horas_max * HORA || (cfg.fecha_hora && (t + M15) % 86400000 === cfg.fecha_hora * HORA)) { sai = c; motivo = 'tempo'; }
      if (motivo) {
        if (motivo !== 'alvo') sai *= 1 - s * sl;
        const resultado = pos.qtd * (s * (sai - pos.entrada) - tx * (sai + pos.entrada));
        saldo += resultado;
        ops.push({ ...pos, saida_t: t + M15, saida: sai, motivo, resultado, saldo });
        pos = null;
      }
    }
    const fecha = t + M15;
    if (pos || nDia >= cfg.max_trades_dia || saldo <= saldoDia * (1 - cfg.perda_dia_pct / 100) ||
        fecha % HORA || bloqueios.some(b => b[0] <= fecha && fecha <= b[1])) continue;
    const hr = Math.floor(fecha % 86400000 / HORA);
    if (cfg.horario && !(cfg.horario[0] <= hr && hr < cfg.horario[1])) continue;
    for (const s of cfg.vender ? [1, -1] : [1]) {
      const { nota, gat } = avaliar(A, i, s);
      if (cfg.gatilhos.includes(gat) && nota >= cfg.nota_min) {
        pend = { s, dist: cfg.stop_atr * A.h1.atr[A.h1.ult[i]], nota, gat }; break;
      }
    }
  }
  return { ops, pos, saldo, pendente: pend, nDia, saldoDia };
}
if (typeof module !== 'undefined') module.exports = { agrupar, analisar, avaliar, simular, CFG, CFG_EUR, ema, rsi, atrAdx, M15, HORA };
