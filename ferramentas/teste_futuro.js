// Confere que as estratégias agressivas não usam dados do futuro. Uso: node teste_futuro.js btc.json
const M = require('../app/motor.js'); Object.assign(globalThis, M, require('../app/indicacao.js'));
const E = require('../app/estrategias.js'), v = JSON.parse(require('fs').readFileSync(process.argv[2])).slice(-14000), Y = E.prepararAgr(v), n = {}; let erros = 0;
for (const k in E.AGRESSIVAS) { n[k] = 0; const f = E.AGRESSIVAS[k][1], com = [];
  for (let i = 9000; i < 14000; i++) if (f(Y, i)) { n[k]++; com.push(i); }
  for (let t = 0; t < 8; t++) for (const i of [com[Math.floor(t * com.length / 8)], 9000 + t * 613]) if (i) { const Z = E.prepararAgr(v.slice(0, i + 1)); if (f(Y, i) !== f(Z, i)) erros++; } }
console.log('usa o futuro:', erros, '| sinais em 52 dias:', JSON.stringify(n)); if (erros) process.exitCode = 1;
