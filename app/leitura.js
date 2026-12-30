// Leitura do mercado: tendência por tempo gráfico, suportes, resistências e volatilidade.
const TEMPOS = [['15m', M15, '15 min'], ['1h', HORA, '1 hora'], ['4h', 4 * HORA, '4 horas'], ['1d', 24 * HORA, '1 dia']];
function tendencias(velas) {
  return TEMPOS.map(([id, ms, nome]) => {
    const g = agrupar(velas, ms)[0], c = g.map(x => x[4]), k = c.length - 1, a = ema(c, 20)[k], b = ema(c, 50)[k], r = rsi(c)[k], p = c[k];
    const dir = p > a && a > b ? 1 : p < a && a < b ? -1 : 0;
    return { id, nome, dir, rsi: r, var: k ? 100 * (p / c[k-1] - 1) : 0 };
  });
}
function niveis(velas, preco) { // topos e fundos de 1h das últimas 2 semanas, agrupados por proximidade
  const g = agrupar(velas, HORA)[0].slice(-336), pts = [], N = 5;
  for (let i = N; i < g.length - N; i++) {
    const j = g.slice(i - N, i + N + 1);
    if (g[i][2] === Math.max(...j.map(x => x[2]))) pts.push(g[i][2]);
    if (g[i][3] === Math.min(...j.map(x => x[3]))) pts.push(g[i][3]);
  }
  pts.sort((a, b) => a - b);
  const [atr] = atrAdx(g.map(x => x[2]), g.map(x => x[3]), g.map(x => x[4])), tol = atr[atr.length-1] * 0.6, zonas = [];
  for (const p of pts) { const z = zonas[zonas.length-1]; if (z && p - z.p <= tol) { z.p = (z.p * z.n + p) / (z.n + 1); z.n++; } else zonas.push({ p, n: 1 }); }
  return { sup: zonas.filter(z => z.p < preco).slice(-2).reverse(), res: zonas.filter(z => z.p > preco).slice(0, 2) };
}
function volatilidade(A) {
  const a = A.h1.atr.slice(-720).map((x, i, v) => x / A.h1.c[A.h1.c.length - v.length + i]), agora = a[a.length-1], pos = a.filter(x => x < agora).length / a.length;
  return { nivel: pos > 0.75 ? 'alta' : pos < 0.25 ? 'baixa' : 'normal', pct: 100 * agora };
}
function resumo(t, nv, vol, preco, f) {
  const soma = t.reduce((s, x) => s + x.dir, 0), alta = t.filter(x => x.dir > 0).length, baixa = t.filter(x => x.dir < 0).length;
  const titulo = soma >= 3 ? 'Tendência de alta' : soma <= -3 ? 'Tendência de baixa' : soma > 0 ? 'Leve viés de alta' : soma < 0 ? 'Leve viés de baixa' : 'Mercado sem direção';
  const x = [`${alta} de 4 tempos em alta e ${baixa} em baixa.`];
  const h1 = t[1].rsi; if (h1 > 70) x.push('O preço subiu rápido no gráfico de 1 hora (RSI acima de 70): comprar aqui é perseguir o movimento.'); else if (h1 < 30) x.push('O preço caiu rápido no gráfico de 1 hora (RSI abaixo de 30): vender aqui é perseguir o movimento.');
  if (nv.res[0]) x.push(`Resistência mais próxima em ${f(nv.res[0].p)}, a ${(100 * (nv.res[0].p / preco - 1)).toFixed(2).replace('.', ',')}%.`);
  if (nv.sup[0]) x.push(`Suporte em ${f(nv.sup[0].p)}, a ${(100 * (1 - nv.sup[0].p / preco)).toFixed(2).replace('.', ',')}%.`);
  x.push(vol.nivel === 'alta' ? 'Volatilidade alta: stops curtos são atingidos com facilidade.' : vol.nivel === 'baixa' ? 'Volatilidade baixa: os custos pesam mais em cada operação.' : 'Volatilidade normal para o último mês.');
  return { titulo, texto: x.join(' '), dir: Math.sign(soma) };
}
