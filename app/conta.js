// Conta manual (treino): cálculo de posição, stop/alvo e custos. Sem tela, para poder testar.
const forexAberto = t => { const h = (Math.floor(t / 3600000) + 72) % 168; return !(h >= 117 && h < 166); };
function planejar(preco, atr, saldo, op, cfg) { // op: {lado, risco, stop (em ATR), alvo (em R)}
  const s = op.lado, tx = cfg.taxa_pct / 100, sl = cfg.slippage_pct / 100, e = preco * (1 + s * sl), dist = op.stop * atr;
  const custo = 2 * (tx + sl) * e, querida = saldo * op.risco / 100 / (dist + custo), max = saldo * cfg.alavancagem_max / e;
  const contratos = cfg.contrato ? Math.max(1, Math.floor(Math.min(querida, max) / cfg.contrato)) : null;
  const qtd = contratos ? contratos * cfg.contrato : Math.min(querida, max), stop = e - s * dist, alvo = e + s * dist * op.alvo;
  return { lado: s, entrada: e, stop, alvo, qtd, contratos, limitada: !contratos && max < querida, perda: resultado({ lado: s, entrada: e, qtd }, stop, cfg, true), ganho: resultado({ lado: s, entrada: e, qtd }, alvo, cfg, false) };
}
function resultado(p, saida, cfg, comSlippage) {
  const x = comSlippage ? saida * (1 - p.lado * cfg.slippage_pct / 100) : saida;
  return p.qtd * (p.lado * (x - p.entrada) - cfg.taxa_pct / 100 * (x + p.entrada));
}
// Verifica uma vela [t,o,h,l,c] (ou um preço único). Se stop e alvo caem juntos, conta o stop.
function verificar(p, v) {
  const s = p.lado, [, o, h, l] = v;
  if (s * ((s > 0 ? l : h) - p.stop) <= 0) return { preco: s > 0 ? Math.min(o, p.stop) : Math.max(o, p.stop), motivo: 'stop' };
  if (s * ((s > 0 ? h : l) - p.alvo) >= 0) return { preco: p.alvo, motivo: 'alvo' };
  return null;
}
function fechar(conta, preco, motivo, t, cfg) {
  const p = conta.pos, r = resultado(p, preco, cfg, motivo !== 'alvo');
  conta.saldo += r;
  conta.ops.push({ ...p, saida: preco, saida_t: t, motivo, resultado: r, saldo: conta.saldo });
  conta.pos = null;
  return r;
}
function estatisticas(ops, capital) {
  const g = ops.filter(o => o.resultado > 0), p = ops.filter(o => o.resultado <= 0), soma = a => a.reduce((s, o) => s + o.resultado, 0);
  let topo = capital, queda = 0;
  for (const o of ops) { topo = Math.max(topo, o.saldo); queda = Math.max(queda, 1 - o.saldo / topo); }
  return { n: ops.length, acerto: ops.length ? 100 * g.length / ops.length : null, ganhoMedio: g.length ? soma(g) / g.length : null,
    perdaMedia: p.length ? soma(p) / p.length : null, fator: p.length && soma(p) ? soma(g) / -soma(p) : null, queda: 100 * queda };
}
if (typeof module !== 'undefined') module.exports = { forexAberto, planejar, resultado, verificar, fechar, estatisticas };
