// Conta do teste automático: recebe os sinais já com entrada e saída e calcula tamanho, custos e saldo em reais.
// Sinal: { k, t, fim, lado, entrada, stop, alvo, saida, liquida (saída já com execução descontada), motivo, fx }. Sem 'fim', está aberta.
// 'max' limita as posições ao mesmo tempo; 'perdaDia' (em %) para de entrar até o dia seguinte, no horário de Brasília.
// 'pro' liga as regras do agente: limite de posições no mesmo sentido e risco 20% menor a cada 10% de queda.
function contaAuto(sinais, { capital, risco, pro, max, perdaDia }, preco = () => null, agora = Date.now()) {
  let saldo = capital, topo = capital, queda = 0, puladas = 0, abertas = []; let dia = null, saldoDia = capital; const ops = [], recusas = [], ordem = Object.keys(MERCADOS);
  const juros = (o, fim) => (o.juros || 0) * Math.max(0, fim - o.t) / 86400000 * o.entrada * o.qtd;
  const fecharAte = t => { for (const o of abertas.filter(o => o.fim && o.fim <= t).sort((a, b) => a.fim - b.fim)) {
    const M = MERCADOS[o.k]; o.resultado = (resultado(o, o.saida, M.cfg, !o.liquida && o.motivo !== 'alvo') - juros(o, o.fim)) * o.fx; saldo += o.resultado; o.saldo = saldo; topo = Math.max(topo, saldo); queda = Math.max(queda, 1 - saldo / topo);
    ops.push({ ...o, entrada_t: o.t, saida_t: o.fim }); abertas = abertas.filter(x => x !== o); } };
  for (const s of [...sinais].sort((a, b) => a.t - b.t || (pro ? ordem.indexOf(a.k) - ordem.indexOf(b.k) : a.k < b.k ? -1 : 1))) {
    const hoje = Math.floor((s.t - 10800000) / 86400000); if (hoje !== dia) { fecharAte((hoje * 86400000) + 10800000); dia = hoje; saldoDia = saldo; }
    fecharAte(s.t); if (perdaDia && saldo <= saldoDia * (1 - perdaDia / 100)) { puladas++; recusas.push({ ...s, porque: `a perda do dia chegou a ${perdaDia}%` }); continue; }
    if (max && abertas.length >= max) { puladas++; recusas.push({ ...s, porque: `já há ${max} operações abertas` }); continue; }
    const cfg = MERCADOS[s.k].cfg, e = s.entrada, livre = saldo - abertas.reduce((a, o) => a + o.margem, 0), porUn = e * s.fx / cfg.alavancagem_max;
    if (pro) { const m = abertas.filter(o => o.lado === s.lado), x = CRIPTOS.has(s.k) && m.filter(o => CRIPTOS.has(o.k)).length >= LIMITES.grupo ? 'já há criptomoedas demais no mesmo sentido' : m.length >= LIMITES.direcao ? 'carteira cheia neste sentido' : null; if (x) { puladas++; recusas.push({ ...s, porque: x }); continue; } }
    const rk = pro ? risco * .8 ** Math.floor((1 - saldo / topo) * 10 + 1e-9) : risco, quer = saldo * rk / 100 / s.fx / (Math.abs(e - s.stop) + 2 * (cfg.taxa_pct + cfg.slippage_pct) / 100 * e), cabe = livre / porUn;
    const qtd = cfg.contrato ? Math.max(1, Math.floor(Math.min(quer, cabe) / cfg.contrato)) * cfg.contrato : Math.min(quer, cabe);
    if (cfg.contrato && qtd > quer && qtd / quer * rk > Math.max(2, risco)) { puladas++; recusas.push({ ...s, porque: `o menor contrato arriscaria ${(qtd / quer * rk).toFixed(1).replace('.', ',')}% do saldo` }); continue; } // teto de 2%
    if (!(saldo > 0) || qtd > cabe || qtd < quer * .1) { puladas++; recusas.push({ ...s, porque: 'sem saldo livre' }); continue; }
    abertas.push({ ...s, qtd, margem: qtd * porUn, contratos: cfg.contrato ? Math.round(qtd / cfg.contrato) : null, risco: rk });
  }
  fecharAte(Infinity);
  for (const o of abertas) { const p = preco(o.k); o.resultado = p ? (resultado(o, p, MERCADOS[o.k].cfg, true) - juros(o, agora)) * o.fx : 0; }
  return { saldo, ops, abertas, puladas, recusas, queda: 100 * queda, aberto: abertas.reduce((a, o) => a + o.resultado, 0) };
}
if (typeof module !== 'undefined') module.exports = { contaAuto };
