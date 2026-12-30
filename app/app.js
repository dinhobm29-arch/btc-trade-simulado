// Busca preços na Binance (dados públicos, sem conta), roda o motor e desenha a tela.
const APIS = ['https://data-api.binance.vision', 'https://api.binance.com'], CHAVE = 'btc-trade-1';
let velas = [], est, E = null, noticias = { gerado: 0, itens: [] }, bt = [], ultPos, ocupado = false, lidos = 0, analise = null;

function novo() { return { inicio: Date.now(), cfg: { ...CFG }, bloqueios: [] }; }
function carregar() { try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch { return null; } }
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(est)); } catch {} }

async function pagina(ini) {
  let erro;
  for (const b of APIS) {
    try {
      const r = await fetch(`${b}/api/v3/klines?symbol=BTCUSDT&interval=15m&startTime=${ini}&limit=1000`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw Error('HTTP ' + r.status);
      return (await r.json()).map(k => [k[0], +k[1], +k[2], +k[3], +k[4], +k[5]]);
    } catch (e) { erro = e; }
  }
  throw erro;
}
async function precos() {
  const desde = velas.length ? velas[velas.length-1][0] : Math.floor(est.inicio / M15) * M15 - (AQUECIMENTO + 200) * M15;
  const inis = []; for (let t = desde; t <= Date.now(); t += 1000 * M15) inis.push(t);
  const pags = [];
  for (let i = 0; i < inis.length; i += 5) pags.push(...await Promise.all(inis.slice(i, i + 5).map(pagina)));
  const m = new Map(velas.map(v => [v[0], v])); pags.flat().forEach(v => m.set(v[0], v));
  velas = [...m.values()].sort((a, b) => a[0] - b[0]); lidos = Date.now();
}
async function lerNoticias() {
  try {
    noticias = await (await fetch('noticias.json', { cache: 'no-store' })).json();
    const agora = Date.now(); // a trava vale de agora em diante, nunca para trás
    for (const x of noticias.itens) if (x.impacto === 'alto' && x.t <= agora && agora < x.t + HORA && !est.bloqueios.some(b => b[2] === x.titulo))
      est.bloqueios.push([agora, x.t + HORA, x.titulo]);
    salvar();
  } catch {}
}
function montar() {
  const f = velas.slice(0, -1), at = velas[velas.length-1], cfg = est.cfg, i = f.length - 1, preco = at[4];
  const id = f[i][0] + ':' + f.length;
  if (!analise || analise.id !== id) analise = { id, A: analisar(f) };
  const A = analise.A, r = simular(A, cfg, est.inicio, est.bloqueios), H = A.h1, j = H.ult[i], dist = cfg.stop_atr * H.atr[j];
  let pos = r.pos;
  if (pos) { const s = pos.lado, sai = preco * (1 - s * cfg.slippage_pct / 100);
    pos = { ...pos, aberto: pos.qtd * (s * (sai - pos.entrada) - cfg.taxa_pct / 100 * (sai + pos.entrada)) }; }
  let topo = cfg.capital, queda = 0; for (const o of r.ops) { topo = Math.max(topo, o.saldo); queda = Math.max(queda, 1 - o.saldo / topo); }
  const b = est.bloqueios.find(x => x[0] <= Date.now() && Date.now() <= x[1]);
  E = { preco, cfg, pos, saldo: r.saldo, ops: r.ops, pendente: !!r.pendente && !r.pos, nivel: H.max24[j], bloqueio: b && b[2],
    lados: [1, -1].map(s => ({ lado: s, ativo: s > 0 || cfg.vender, ...avaliar(A, i, s) })),
    parado: r.nDia >= cfg.max_trades_dia ? 'Limite de operações do dia atingido.' : r.saldo <= r.saldoDia * (1 - cfg.perda_dia_pct / 100) ? 'Limite de perda do dia atingido.' : null,
    stop: preco - dist, alvo: preco + dist * cfg.alvo_r, var24h: 100 * (preco / f[f.length-96][4] - 1),
    velas: velas.slice(innerWidth < 600 ? -90 : -161), queda: 100 * queda, acerto: r.ops.length ? 100 * r.ops.filter(o => o.resultado > 0).length / r.ops.length : null };
  const q = E.velas.length - 1; E.ema50 = A.ema50.slice(-q); E.vwap = A.vwap.slice(-q);
}
function desenhar(erro) {
  const e = E; if (!e) { $('#m').innerHTML = `<div class="aviso erro">✕ Não consegui ler os preços da Binance. Verifique a internet; tento de novo sozinho.</div>`; return; }
  const [tit, exp] = decisao({ ...e, gatilhos: [] }), p = e.pos, cap = e.cfg.capital, t = bt[1], velho = noticias.gerado && Date.now() - noticias.gerado > 3 * HORA;
  $('#m').innerHTML = `
  <header><h1>Bitcoin</h1><span class="preco">${n(e.preco, 2)}</span><span>${sg(e.var24h)}% em 24h</span><span class="s">Atualizado ${hora(lidos)} · dinheiro fictício</span></header>
  ${erro ? '<div class="aviso erro">✕ Sem conexão com os preços. Os números abaixo podem estar velhos.</div>' : ''}
  ${t && t.retorno_pct < 0 ? `<div class="aviso">⚠ <b>Estratégia reprovada no teste:</b> ${sg(t.retorno_pct, 1)}% de 2024 a nov/2026. Não use com dinheiro real.</div>` : ''}
  <div class="col"><section data-a="agora"><h2>Preço, velas de 15 minutos</h2><div class="leg"><span>□ alta</span><span>■ baixa</span><span><i style="background:var(--ema)"></i>Média EMA50</span><span><i style="background:var(--vwap)"></i>VWAP do dia</span></div><div id="gv"></div><div class="s" id="dica">Toque no gráfico para ver cada vela.</div></section>
  <section data-a="conta"><h2>Conta simulada desde ${hora(est.inicio)}</h2><div class="kpis">${kpi('Saldo', n(e.saldo, 2), 'USDT')}${kpi('Resultado', sg(100 * (e.saldo / cap - 1)) + '%', 'operações fechadas')}${kpi('Operações', e.ops.length)}${kpi('Acerto', e.acerto == null ? '–' : n(e.acerto) + '%')}${kpi('Maior queda', e.ops.length ? n(e.queda, 1) + '%' : '–')}</div>
   ${e.ops.length ? e.ops.slice(-15).reverse().map(o => `<div class="nt" style="display:flex;justify-content:space-between;gap:12px"><span>${n(o.entrada)} → ${n(o.saida)}<br><span class="s">${hora(o.entrada_t)} a ${hora(o.saida_t)} · ${o.motivo}</span></span><b>${o.resultado > 0 ? '▲' : '▼'} ${sg(o.resultado)}</b></div>`).join('') : '<p class="s">Nenhuma operação fechada ainda. A estratégia costuma entrar cerca de 2 vezes por semana.</p>'}
   <p><button id="re">Zerar conta simulada</button></p></section></div>
  <div class="col"><section data-a="agora" class="dcs"><h2>Decisão agora</h2><div class="dec">${tit}</div><div class="s">${exp}</div>
   <div class="kpis" style="margin-top:14px">${p ? kpi('Entrada', n(p.entrada)) + kpi('Stop', n(p.stop)) + kpi('Alvo', n(p.alvo)) + kpi('Resultado aberto', sg(p.aberto), 'USDT') : kpi('Se entrasse agora, stop', n(e.stop)) + kpi('Alvo', n(e.alvo))}</div>
   ${lado(e.lados[0], e.cfg)}<ul>${e.lados[0].itens.map(i => `<li class="${i[2] ? '' : 'nao'}"><span>${i[2] ? '✓' : '✕'}</span><span>${i[0]}</span><span>${i[2] ? i[1] : 0}/${i[1]}</span></li>`).join('')}</ul>${lado(e.lados[1], e.cfg)}</section>
  <section data-a="noticias"><h2>Notícias</h2>${!noticias.itens.length ? '<p class="s">Nenhuma notícia carregada ainda.</p>' : `<div class="s">${velho ? '⚠ Desatualizadas. ' : ''}Coletadas ${hora(noticias.gerado)}</div>`}
   ${noticias.itens.slice(0, 12).map(x => `<div class="nt"><a href="${/^https:\/\//.test(x.link) ? esc(x.link) : '#'}" target="_blank" rel="noopener noreferrer">${esc(x.titulo)}</a><div class="s">${esc(x.fonte)} · ${hora(x.t)} · ${esc(x.tom)}${x.impacto === 'alto' ? ' · ⚠ alto impacto' : ''}</div></div>`).join('')}</section></div>
  <section data-a="teste" class="larga"><h2>O que aconteceu no histórico real, com custos</h2><div style="display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${bt.map((b, i) => `<div style="min-width:0"><h3>${esc(b.periodo)}</h3><div id="c${i}"></div><div class="s">&nbsp;</div><div class="kpis">${kpi('Com custos', sg(b.retorno_pct, 1) + '%')}${kpi('Sem custos', sg(b.sem_custos_pct, 1) + '%')}${kpi('Comprar e segurar', sg(b.segurar_pct, 1) + '%')}${kpi('Operações', b.operacoes)}${kpi('Acerto', n(b.acerto_pct) + '%')}${kpi('Maior queda', n(b.queda_max_pct, 1) + '%')}</div></div>`).join('')}</div></section>`;
  graficos();
  let conf = false;
  $('#re').onclick = ev => { if (!conf) { conf = true; ev.target.textContent = 'Toque de novo para apagar tudo'; return; } est = novo(); velas = []; analise = null; salvar(); atualizar(); };
}
function graficos() {
  if (!E) return;
  if ($('#gv') && $('#gv').clientWidth) velas_(E);
  bt.forEach((b, i) => { const c = $('#c' + i); if (c && c.clientWidth) curva('#c' + i, b.curva, E.cfg.capital); });
}
async function atualizar() {
  if (ocupado) return; ocupado = true;
  try { await precos(); montar(); desenhar(); } catch (e) { console.error(e); desenhar(true); }
  ocupado = false;
}
document.querySelector('nav').onclick = ev => {
  const b = ev.target.closest('button'); if (!b) return;
  document.body.dataset.aba = b.dataset.ir;
  document.querySelectorAll('nav button').forEach(x => x === b ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  scrollTo(0, 0); graficos();
};
(async () => {
  est = carregar() || novo(); salvar();
  try { bt = await (await fetch('backtest.json')).json(); } catch {}
  await lerNoticias(); await atualizar();
  setInterval(() => { if (!document.hidden) atualizar(); }, 15000);
  setInterval(lerNoticias, 600000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lerNoticias(); atualizar(); } });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(graficos, 150); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
