// Testes da conta de treino. Uso: node ferramentas/teste_conta.js
const a = require('assert'), { CFG, CFG_EUR } = require('../app/motor.js'), C = require('../app/conta.js');
const perto = (x, y) => a(Math.abs(x - y) < 1e-6 * Math.max(1, Math.abs(y)), `${x} != ${y}`);
for (const [cfg, preco, atr] of [[CFG, 50000, 300], [CFG_EUR, 1.06, 0.0012]]) for (const lado of [1, -1]) for (const risco of [0.5, 1, 2]) {
  const p = C.planejar(preco, atr, 10000, { lado, risco, stop: 1.5, alvo: 2 }, cfg);
  a(p.perda < 0 && p.ganho > 0); a(-p.perda <= 10000 * risco / 100 * 1.001); // nunca arrisca mais que o pedido
  a(p.qtd * p.entrada <= 10000 * cfg.alavancagem_max * 1.0001);
  a(lado * (p.stop - p.entrada) < 0 && lado * (p.alvo - p.entrada) > 0);
  const conta = { saldo: 10000, pos: { ...p, entrada_t: 1 }, ops: [] };
  a.equal(C.verificar(p, [0, p.entrada, p.entrada, p.entrada]), null);
  const ambos = [0, p.entrada, Math.max(p.stop, p.alvo), Math.min(p.stop, p.alvo)];
  a.equal(C.verificar(p, ambos).motivo, 'stop'); // na dúvida, conta a perda
  const x = C.verificar(p, [0, p.alvo, p.alvo, p.alvo]); a.equal(x.motivo, 'alvo');
  perto(C.fechar(conta, x.preco, x.motivo, 2, cfg), p.ganho); perto(conta.saldo, 10000 + p.ganho); a.equal(conta.pos, null);
  const pulo = p.stop - lado * atr; a.equal(C.verificar(p, [0, pulo, pulo, pulo]).preco, pulo); // salto além do stop custa mais
}
require('./nucleo.js');
{ const p = C.planejar(168500, 600, 10000, { lado: 1, risco: 1, stop: 1, alvo: 2 }, CFG_IND); a.equal(p.contratos, 1); perto(p.qtd, 0.2); a(p.perda < -115 && p.perda > -135); // 600 pontos x R$ 0,20 + custos
  const q = C.planejar(5675, 10, 10000, { lado: -1, risco: 2, stop: 1, alvo: 2 }, CFG_DOL); a.equal(q.contratos, 1); a(q.perda < -100 && q.perda > -120 && q.ganho > 180); } // 10 pontos x R$ 10
const d = s => Date.parse(s + ':00Z');
a(C.forexAberto(d('2026-12-30T14:00'))); a(!C.forexAberto(d('2027-01-02T12:00'))); a(!C.forexAberto(d('2027-01-01T21:00'))); a(C.forexAberto(d('2027-01-03T22:00')));
const e = C.estatisticas([{ resultado: 100, saldo: 10100 }, { resultado: -50, saldo: 10050 }], 10000); a.equal(e.acerto, 50); a.equal(e.fator, 2);
console.log('conta de treino: OK');
