require('./nucleo.js'); const { contaAuto } = require('../app/piloto.js'), a = require('assert'), perto = (x, y, e = 1e-6) => a(Math.abs(x - y) < e, `${x} != ${y}`);
const c = { capital: 10000, risco: 1 }, s = (k, t, fim, lado, entrada, stop, saida, motivo, fx = 1) => ({ k, t, fim, lado, entrada, stop, alvo: 0, saida, motivo, fx });
// stop perde cerca de 1% do saldo, com custos
let r = contaAuto([s('eur', 1, 5, 1, 1.05, 1.04, 1.04, 'stop', 5.7)], c); a(r.ops[0].resultado < -98 && r.ops[0].resultado > -100.5, r.ops[0].resultado); perto(r.saldo, 10000 + r.ops[0].resultado);
// soma bate, ordem de chegada não importa, segunda operação usa o saldo novo
const l = [s('btc', 1, 5, 1, 50000, 49000, 52000, 'alvo', 5.7), s('eth', 6, 9, -1, 1600, 1640, 1640, 'stop', 5.7), s('dol', 7, 8, 1, 5700, 5690, 5720, 'alvo')];
r = contaAuto(l, c); const q = contaAuto([l[2], l[0], l[1]], c); perto(r.saldo, q.saldo); perto(r.saldo, 10000 + r.ops.reduce((x, o) => x + o.resultado, 0)); a.equal(r.ops.length, 3); perto(r.ops[2].saldo, r.saldo);
// mini dólar: 1 contrato no mínimo, R$ 10 por ponto; 20 pontos = R$ 200 menos custos
const d = r.ops.find(o => o.k === 'dol'); a.equal(d.contratos % 1, 0); a(d.resultado / d.contratos < 200 && d.resultado / d.contratos > 190);
// sem alavancagem em cripto: não usa mais dinheiro do que tem
r = contaAuto(['btc', 'eth', 'sol', 'xrp', 'bnb'].map((k, i) => s(k, i, null, 1, 100, 99, null, 'aberta', 5)), c, () => 100); a(r.abertas.reduce((x, o) => x + o.margem, 0) <= 10000 + 1e-6); a(r.puladas > 0); a(r.aberto < 0);
console.log('teste automático: OK');
