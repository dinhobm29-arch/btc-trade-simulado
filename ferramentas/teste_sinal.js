// Revive o passado vela a vela: o app deve mandar entrar e sair nas mesmas horas do histórico, sem mudar de ideia depois.
// Uso: node teste_sinal.js mercado velas.json [passos]
require('./nucleo.js'); const fs = require('fs'), [, , k, f, q = 600] = process.argv, M = MERCADOS[k], N = (M.margem || 3500), todas = JSON.parse(fs.readFileSync(f)).slice(-N - +q);
const esc = JSON.parse(fs.readFileSync(__dirname + '/../app/adaptativo.json'))[k].escolha, vistos = new Map(); let en, h = 0;
for (let i = N; i < todas.length; i++) { // na abertura da vela i, com as anteriores fechadas
  const v = todas.slice(i - N, i), a = todas[i], agora = a[0] + 1000, velas = [...v, [a[0], a[1], a[1], a[1], a[1], 0]];
  en = entrada(M, analisar(v), esc); const g = seguir(M, en, velas, agora); if (!g.op) continue;
  const c = g.op.t + '|' + g.op.lado; if (g.fase === 'entrar' && !vistos.has(c)) vistos.set(c, { t: g.op.t, ini: agora, stop: g.op.stop }); const x = vistos.get(c); if (x && g.fase === 'sair' && !x.sai) { x.sai = agora; x.motivo = g.op.motivo; }
}
const t0 = Math.max(todas[N][0] + 1000, en.passado[1]?.t || 0), hist = en.passado.filter(o => o.t >= t0 && o.motivo !== 'aberta'); let ok = 0, erros = 0;
for (const o of hist) { const x = vistos.get(o.t + '|' + o.lado), p = [];
  if (!x) p.push('sem alerta de entrada'); else { if (x.ini - o.t > M15) p.push('entrada atrasada'); if (Math.abs(x.stop - o.stop) > 1e-6 * o.stop) p.push('stop diferente');
    if (!x.sai && o.fim - o.t > M15) p.push('sem alerta de saída'); else if (x.sai && o.motivo !== 'tempo' && Math.abs(x.sai - o.fim) > M15 + 1000) p.push('saída fora de hora'); else if (x.sai && o.motivo === 'tempo' && (x.sai > o.fim || o.fim - x.sai > 2 * M15)) p.push('prazo errado'); }
  p.length ? (erros++, console.log(' ', new Date(o.t).toISOString(), o.id, o.motivo, new Date(o.fim).toISOString().slice(11, 16), p.join(', '), x?.sai && new Date(x.sai).toISOString().slice(11, 16))) : ok++; }
const fora = [...vistos.values()].filter(x => x.t >= t0 && !en.passado.some(o => o.t === x.t)); fora.forEach(x => console.log('  sumiu', new Date(x.t).toISOString()));
console.log(`${k}: ${ok} operações iguais, ${erros} diferentes, ${fora.length} avisos que sumiram`); process.exitCode = erros + fora.length ? 1 : 0;
