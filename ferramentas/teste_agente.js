// Revive dia a dia: o agente não pode mudar entradas nem saídas já decididas. Uso: node teste_agente.js mercado velas_diarias.json [dias]
require('./nucleo.js'); const [, , k, f, d = 700] = process.argv, g = JSON.parse(require('fs').readFileSync(f)), ch = o => [o.id, o.t, o.lado, o.entrada, o.stop].join(), abertas = new Map(), fechadas = new Map(); let erros = 0;
for (let i = g.length - +d; i <= g.length; i++) { const v = g.slice(0, i), s = decidir(k, v, true).sinais, m = new Map(s.map(o => [ch(o), o]));
  for (const c of abertas.keys()) if (!m.has(c)) { erros++; abertas.delete(c); } for (const [c, x] of fechadas) if (!m.get(c)?.fim || m.get(c).saida !== x) erros++;
  for (const o of s) { abertas.set(ch(o), 1); if (o.fim) fechadas.set(ch(o), o.saida); }
  const u = v[v.length-1], a = decidir(k, [...v.slice(0, -1), [u[0], u[1], u[1], u[1], u[1], 0]], true).sinais; if (a.filter(o => o.t === u[0]).map(ch).join(';') !== s.filter(o => o.t === u[0]).map(ch).join(';')) erros++; } // a entrada do dia não depende do resto do dia
console.log(`${k}: ${fechadas.size} operações conferidas, ${erros} mudanças de ideia`); process.exitCode = erros ? 1 : 0;
