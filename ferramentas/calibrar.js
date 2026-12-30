// Mede no histórico o acerto das indicações. Uso: node calibrar.js btc.json eur.json saida.json
const fs = require('fs'), M = require('../app/motor.js'); Object.assign(globalThis, M);
const { IND, ferramentas, votar, faixaNota } = require('../app/indicacao.js'), CORTE = Date.UTC(2024, 0, 1);
const q = (a, p) => a[Math.floor(p * (a.length - 1))];
function medir(v, cfg) {
  const A = M.analisar(v), T = ferramentas(A), tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, S = {}, cone = { 4: [[], []], 24: [[], []] };
  for (let i = 8000; i < v.length - 97; i++) {
    if ((v[i][0] + M15) % HORA) continue;
    const per = v[i][0] < CORTE ? 0 : 1, x = votar(A, T, i);
    for (const h of [4, 24]) cone[h][per].push((v[i + h * 4][4] - x.preco) / x.atr);
    if (!x.lado) continue;
    const s = x.lado, dist = IND.stop * x.atr;
    for (const modo of ['mercado', 'recuo']) {
      let k = i + 1, e = v[k][1] * (1 + s * sl);
      if (modo === 'recuo') { const lim = x.preco - s * IND.recuo * x.atr; const fim = i + IND.validade * 4; while (k <= fim && s * ((s > 0 ? v[k][3] : v[k][2]) - lim) > 0) k++; e = k <= fim ? lim : null; }
      const st = ((S[modo] = S[modo] || {})[faixaNota(x.nota) + s] = S[modo][faixaNota(x.nota) + s] || [0, 1].map(() => ({ n: 0, ent: 0, alvo: 0, stop: 0, pos: 0, r: 0 })))[per];
      st.n++; if (e == null) continue; st.ent++;
      const stop = e - s * dist, alvo = e + s * dist * IND.alvo; let sai, fim = Math.min(k + IND.horas * 4 - 1, v.length - 1);
      for (let m = k; m <= fim; m++) {
        if (s * ((s > 0 ? v[m][3] : v[m][2]) - stop) <= 0) { sai = (s > 0 ? Math.min(v[m][1], stop) : Math.max(v[m][1], stop)) * (1 - s * sl); if (modo === 'recuo' && m === k) sai = stop * (1 - s * sl); st.stop++; break; }
        if ((modo === 'mercado' || m > k) && s * ((s > 0 ? v[m][2] : v[m][3]) - alvo) >= 0) { sai = alvo; st.alvo++; break; }
      }
      if (sai === undefined) sai = v[fim][4] * (1 - s * sl);
      const r = (s * (sai - e) - tx * (sai + e)) / (dist + 2 * (tx + sl) * e); st.r += r; if (r > 0) st.pos++;
    }
  }
  const tab = {};
  for (const m in S) { tab[m] = {}; for (const f in S[m]) tab[m][f] = S[m][f].map(x => ({ n: x.n, entrou: +(100 * x.ent / x.n).toFixed(1), alvo: +(100 * x.alvo / x.ent).toFixed(1), stop: +(100 * x.stop / x.ent).toFixed(1), positivo: +(100 * x.pos / x.ent).toFixed(1), r: +(x.r / x.ent).toFixed(3) })); }
  const cn = {}; for (const h in cone) { const a = cone[h][0].sort((x, y) => x - y), lo = q(a, .1), hi = q(a, .9), b = cone[h][1]; cn[h] = { lo: +lo.toFixed(2), hi: +hi.toFixed(2), cobertura: +(100 * b.filter(x => x >= lo && x <= hi).length / b.length).toFixed(1) }; }
  return { tab, cone: cn };
}
const [, , fb, fe, out] = process.argv, r = { btc: medir(JSON.parse(fs.readFileSync(fb)), M.CFG), eur: medir(JSON.parse(fs.readFileSync(fe)), M.CFG_EUR) };
fs.writeFileSync(out, JSON.stringify(r));
for (const k in r) { console.log(k, JSON.stringify(r[k].cone)); for (const m in r[k].tab) for (const f of Object.keys(r[k].tab[m]).sort()) console.log(k, m, f, r[k].tab[m][f].map(x => `n${x.n} entrou${x.entrou} alvo${x.alvo} stop${x.stop} pos${x.positivo} R${x.r}`).join('  | 2024+ ')); }
