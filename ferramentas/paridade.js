// Compara o motor do celular com o motor Python. Uso: node paridade.js velas.json esperado.json
const fs = require('fs'), M = require('../app/motor.js');
const v = JSON.parse(fs.readFileSync(process.argv[2])), casos = JSON.parse(fs.readFileSync(process.argv[3]));
const A = M.analisar(v), perto = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(b));
for (const { cfg, bloq, ops, saldo } of casos) {
  const r = M.simular(A, cfg, 0, bloq);
  const ok = r.ops.length === ops.length && perto(r.saldo, saldo) && ops.every((o, i) =>
    ['entrada_t', 'saida_t', 'motivo', 'nota'].every(k => r.ops[i][k] === o[k]) && ['entrada', 'saida', 'stop', 'alvo', 'resultado'].every(k => perto(r.ops[i][k], o[k])));
  console.log(ok ? 'IGUAL' : 'DIFERENTE', ops.length, 'operações', saldo.toFixed(2), r.saldo.toFixed(2));
  if (!ok) process.exitCode = 1;
}
