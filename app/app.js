// App: preços da Binance (dados públicos), conta de treino, robô simulado e notícias.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const n = (x, d = 0) => x == null ? '–' : x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (x, d = 2) => (x > 0 ? '+' : '') + n(x, d), cor = x => x > 0 ? 'up' : x < 0 ? 'down' : '';
const din = (x, M) => M.moeda === 'R$' ? (x < 0 ? '-' : '+') + 'R$ ' + n(Math.abs(x), 2) : sg(x) + ' USDT';
const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const kp = (r, v, s = '', c = '') => `<div><span class="s">${r}</span><b class="${c}">${v}</b>${s ? `<span class="s">${s}</span>` : ''}</div>`;
const por = (id, h) => { const e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } };

const APIS = ['https://data-api.binance.vision', 'https://api.binance.com'], CHAVE = 'daytrade-2', CAPITAL = 10000;
const D = {}; for (const k in MERCADOS) D[k] = { velas: [], preco: null, lidos: 0 };
let est, at = 'btc', tempo = '1h', infos = { gerado: 0, itens: [], agenda: null }, bt = {}, cal = {}, rk = {}, ad = {}, wsOk = 0;

function contaNova() { return { saldo: CAPITAL, pos: null, ops: [] }; }
function carregar() {
  let e = null, v1 = null;
  try { e = JSON.parse(localStorage.getItem(CHAVE)); v1 = JSON.parse(localStorage.getItem('btc-trade-1')); } catch {}
  e = e || { visto: {}, robo: {}, conta: {}, alertas: [], op: { risco: 1, stop: 1.5, alvo: 2 } };
  e.visto = e.visto || {}; e.saiu = e.saiu || {};
  for (const k in MERCADOS) {
    e.conta[k] = e.conta[k] || contaNova();
    e.robo[k] = e.robo[k] || (k === 'btc' && v1 ? { inicio: v1.inicio, bloqueios: v1.bloqueios } : { inicio: Date.now(), bloqueios: [] });
  }
  return e;
}
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(est)); } catch {} }

// ---------- preços ----------
async function pagina(par, ini, intervalo = '15m') {
  let erro; const q = Object.values(MERCADOS).find(m => m.par === par).escala || 1;
  for (const b of APIS) try {
    const r = await fetch(`${b}/api/v3/klines?symbol=${par}&interval=${intervalo}&startTime=${ini}&limit=1000`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Error('HTTP ' + r.status);
    return (await r.json()).map(k => [k[0], k[1] * q, k[2] * q, k[3] * q, k[4] * q, +k[5]]);
  } catch (e) { erro = e; }
  throw erro;
}
async function paginas(par, desde, ms, intervalo) {
  const ini = []; for (let t = desde; t <= Date.now(); t += 1000 * ms) ini.push(t);
  const r = []; for (let i = 0; i < ini.length; i += 6) r.push(...await Promise.all(ini.slice(i, i + 6).map(t => pagina(par, t, intervalo))));
  return r.flat();
}
async function precos(k) {
  const M = MERCADOS[k], d = D[k], u = d.velas[d.velas.length-1];
  if (!M.par) { // Ibovespa: arquivo atualizado pelo GitHub, com atraso
    const x = await (await fetch('ibov.json', { cache: 'no-store' })).json(); if (!x.velas?.length) throw Error('sem Ibovespa');
    d.velas = x.velas.filter(v => M.aberto(v[0])); d.preco = d.velas[d.velas.length-1][4]; d.lidos = Date.now(); d.dado = x.ultimo; return;
  }
  const novas = await paginas(M.par, u ? u[0] : Math.floor(est.robo[k].inicio / M15) * M15 - M.margem * M15, M15, '15m');
  const m = new Map(d.velas.map(v => [v[0], v])); novas.forEach(v => m.set(v[0], v));
  d.velas = [...m.values()].filter(v => M.aberto(v[0])).sort((a, b) => a[0] - b[0]);
  d.preco = d.velas[d.velas.length-1][4]; d.lidos = Date.now();
}
let ws, wsT;
function conectar() {
  clearTimeout(wsT); if (ws) { ws.onclose = null; ws.close(); }
  ws = new WebSocket('wss://data-stream.binance.vision/stream?streams=' + Object.values(MERCADOS).filter(m => m.par).map(m => m.par.toLowerCase() + '@kline_15m').join('/'));
  ws.onmessage = ev => {
    const x = JSON.parse(ev.data).data.k, k = Object.keys(MERCADOS).find(q => MERCADOS[q].par === x.s), d = D[k];
    wsOk = Date.now(); if (!k || !d.velas.length || !MERCADOS[k].aberto(x.t)) return;
    const e = MERCADOS[k].escala || 1, v = [x.t, x.o * e, x.h * e, x.l * e, x.c * e, +x.v], u = d.velas[d.velas.length-1];
    if (v[0] === u[0]) d.velas[d.velas.length-1] = v; else if (v[0] === u[0] + M15) d.velas.push(v); else if (v[0] > u[0]) return void ciclo(k); else return;
    d.preco = v[4]; d.lidos = Date.now(); tique(k); if (v[0] !== u[0]) recalcular(k);
  };
  ws.onclose = () => { wsT = setTimeout(conectar, 5000); };
}
async function ciclo(k) {
  const d = D[k]; if (d.ocupado) return; d.ocupado = true;
  try { await precos(k); if (!d.sinc) await sincronizar(k); recalcular(k); tique(k); d.erro = null; } catch (e) { console.error(e); d.erro = e; telaInicio(); }
  d.ocupado = false; if (k === at) erroTela();
}
function erroTela() { const d = D[at]; $('#erro').hidden = !d.erro; $('#erro').textContent = d.preco ? 'Sem conexão com os preços. Os números podem estar atrasados.' : 'Não consegui ler os preços. Verifique a internet; vou tentar de novo sozinho.'; }

// ---------- conta de treino ----------
async function sincronizar(k) { // confere, minuto a minuto, o que houve com o app fechado
  const c = est.conta[k], p = c.pos, M = MERCADOS[k];
  if (p && M.b3) { // day trade: confere as velas e encerra no fim do pregão
    let ant = null;
    for (const v of D[k].velas) { if (v[0] < p.entrada_t) { ant = v; continue; }
      const f = ant && diaDe(v[0]) !== diaDe(p.entrada_t), x = f ? { preco: ant[4], motivo: 'fim do pregão' } : verificar(p, v); ant = v; if (x) { encerrar(k, x.preco, x.motivo, v[0]); break; } }
  } else if (p) {
    const ms = Date.now() - p.visto > 10 * 86400000 ? M15 : 60000, de = Math.max(Math.floor(p.visto / ms) * ms, Math.floor(p.entrada_t / ms) * ms + ms);
    for (const v of await paginas(M.par, de, ms, ms === M15 ? '15m' : '1m')) {
      if (!M.aberto(v[0])) continue;
      if (p.ate && v[0] >= p.ate) { encerrar(k, v[1], 'fim do prazo', v[0]); break; }
      const x = verificar(p, v); if (x) { encerrar(k, x.preco, x.motivo, v[0]); break; }
    }
    if (c.pos) c.pos.visto = Date.now(); salvar();
  }
  D[k].sinc = true;
}
function encerrar(k, preco, motivo, t = Date.now()) {
  const r = fechar(est.conta[k], preco, motivo, t, MERCADOS[k].cfg); salvar();
  avisar(`${MERCADOS[k].nome}: operação encerrada (${motivo}), ${din(r, MERCADOS[k])}`); telaOperar(); marcas();
}
function abrir(lado, sinal) {
  const M = MERCADOS[at], d = D[at], c = est.conta[at]; if (c.pos || !d.sinc || !d.A || !M.aberto(Date.now())) return;
  const e = d.preco * (1 + lado * M.cfg.slippage_pct / 100), ds = sinal && lado * (e - sinal.stop), dq = sinal && lado * (sinal.alvo - e);
  if (sinal && !(ds > 0 && dq > 0)) return avisar('O preço já passou do stop ou do alvo deste sinal. Espere o próximo.');
  const p = planejar(d.preco, d.atr, c.saldo, { ...est.op, lado, ...(sinal ? { stop: ds / d.atr, alvo: dq / ds } : {}) }, M.cfg);
  c.pos = { lado, entrada: p.entrada, stop: p.stop, alvo: p.alvo, qtd: p.qtd, entrada_t: M.par ? Date.now() : d.dado, visto: Date.now(), contratos: p.contratos, ate: sinal ? sinal.ate : M.b3 ? limite(M, d.velas, Date.now()) : null, perda: p.perda, ganho: p.ganho };
  salvar(); avisar(`${lado > 0 ? 'Compra' : 'Venda'} simulada em ${n(p.entrada, M.casas)}`); telaOperar(); marcas(); scrollTo(0, 0);
}

// ---------- alertas e avisos ----------
let toastT, som;
function luzes() { for (const b of $$('#mercados button')) { const g = D[b.dataset.m].seg; b.dataset.sinal = !g ? '' : g.fase === 'entrar' ? (g.op.lado > 0 ? '▲' : '▼') : g.fase === 'segurar' ? '●' : g.fase === 'sair' ? '■' : ''; } }
function avisar(m, forte) {
  if (forte && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification(forte, { body: m, icon: 'icone-192.png', vibrate: [300, 100, 300] })).catch(() => {});
  const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => t.className = '', forte ? 12000 : 5000);
  try { navigator.vibrate?.(forte ? [400, 150, 400, 150, 400] : 200); if (som) for (let i = 0; i < (forte ? 4 : 1); i++) { const o = som.createOscillator(), g = som.createGain(); o.frequency.value = 880; g.gain.value = forte ? .2 : .08; o.connect(g).connect(som.destination); o.start(som.currentTime + i * .3); o.stop(som.currentTime + i * .3 + .18); } } catch {}
}
addEventListener('pointerdown', () => { try { som = som || new AudioContext(); } catch {} }, { once: true });
function telaAlertas() {
  por('#alertas', est.alertas.map((a, i) => a.m === at ? `<div class="it"><span>${a.lado > 0 ? 'Subir até' : 'Cair até'} ${n(a.p, MERCADOS[at].casas)}</span><button class="link" data-x="${i}">Apagar</button></div>` : '').join(''));
}

// ---------- cálculo ----------
function tique(k) {
  const d = D[k], M = MERCADOS[k], c = est.conta[k], p = d.preco;
  if (c.pos && d.sinc && M.aberto(Date.now())) { const x = verificar(c.pos, [0, p, p, p]); if (x) encerrar(k, x.preco, x.motivo); else c.pos.visto = Date.now(); }
  if (c.pos?.ate && Date.now() >= c.pos.ate - 60000 && d.sinc && M.aberto(Date.now())) encerrar(k, p, M.b3 ? 'fim do pregão' : 'fim do prazo');
  vigiar(k);
  const bateu = est.alertas.filter(a => a.m === k && a.lado * (p - a.p) >= 0);
  if (bateu.length) { est.alertas = est.alertas.filter(a => !bateu.includes(a)); salvar(); avisar(`${M.nome} chegou a ${n(bateu[0].p, M.casas)}`); telaAlertas(); }
  if (k === at) { telaTopo(); telaIndicacao(); atualizarVela(); telaPosicao(); if (!c.pos) telaPlano(); }
}
function recalcular(k) {
  const d = D[k], M = MERCADOS[k], f = d.velas.slice(0, -1); if (f.length < (M.min || AQUECIMENTO)) throw Error('histórico insuficiente');
  const id = f.length + ':' + f[f.length-1][0] + ':' + est.robo[k].inicio + ':' + est.robo[k].bloqueios.length;
  if (d.id !== id) {
    const A = analisar(f), i = f.length - 1, r = M.robo ? simular(A, M.cfg, est.robo[k].inicio, est.robo[k].bloqueios) : null, antes = d.robo;
    d.id = id; d.A = A; d.robo = r; d.atr = A.h1.atr[A.h1.ult[i]]; d.lados = M.robo && [1, -1].map(s => avaliar(A, i, s)); d.nivel = [A.h1.max24[A.h1.ult[i]], A.h1.min24[A.h1.ult[i]]];
    let q = i; while ((f[q][0] + M15) % HORA) q--;
    const X = preparar(A), j = A.h1.ult[q]; d.ind = votar(A, X.T, q);
    d.sinais = Object.fromEntries(Object.entries(ESTRATEGIAS).map(([e, x]) => [e + '1h', x[1](X, j)]));
    for (const [tf, Y] of [['15m', prepararAgr(f)], ['1h', prepararAgr(A.h1.g.slice(0, j + 1))]]) for (const e in AGRESSIVAS) d.sinais[e + tf] = AGRESSIVAS[e][1](Y, Y.g.length - 1);
    d.ent = entrada(M, A, est.modo === 'fixo' ? null : ad[k]?.escolha, X); d.X = X; vigiar(k);
    if (antes && r && r.ops.length > antes.ops.length) avisar(`Robô (${M.nome}): saiu por ${r.ops[r.ops.length-1].motivo}, ${sg(r.ops[r.ops.length-1].resultado)} ${M.moeda}`);
    else if (antes && r.pendente && !antes.pendente) avisar(`Robô (${M.nome}): sinal de ${r.pendente.s > 0 ? 'compra' : 'venda'}`);
    if (k === at) { telaTudo(); }
  }
}

// ---------- gráfico ----------
let G, sV, sVol, s20, s50, linhas = [], mk;
const seg = t => t / 1000 - new Date(t).getTimezoneOffset() * 60; // horário local no eixo
const hex = v => v[4] >= v[1] ? '#00b89455' : '#f0616d55';
function criarGrafico() {
  const L = LightweightCharts;
  G = L.createChart($('#graf'), { autoSize: true, layout: { background: { color: 'transparent' }, textColor: '#9aa7b8', fontSize: 12 }, grid: { vertLines: { visible: false }, horzLines: { color: '#263040' } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: .08, bottom: .2 } }, timeScale: { borderVisible: false, timeVisible: true, rightOffset: 4 }, localization: { locale: 'pt-BR' }, handleScroll: { vertTouchDrag: false }, crosshair: { mode: 0 } });
  sV = G.addSeries(L.CandlestickSeries, { upColor: '#00b894', downColor: '#f0616d', wickUpColor: '#00b894', wickDownColor: '#f0616d', borderVisible: false });
  sVol = G.addSeries(L.HistogramSeries, { priceScaleId: 'v', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false }); G.priceScale('v').applyOptions({ scaleMargins: { top: .85, bottom: 0 } });
  const o = { lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false };
  s20 = G.addSeries(L.LineSeries, { ...o, color: '#d28e05' }); s50 = G.addSeries(L.LineSeries, { ...o, color: '#338ced' }); mk = L.createSeriesMarkers(sV, []);
  G.subscribeCrosshairMove(p => { const v = p.seriesData?.get(sV), c = MERCADOS[at].casas; $('#ohlc').textContent = v ? `Abriu ${n(v.open, c)} · máx ${n(v.high, c)} · mín ${n(v.low, c)} · fechou ${n(v.close, c)}` : ''; });
}
const barra = v => ({ time: seg(v[0]), open: v[1], high: v[2], low: v[3], close: v[4] });
const msTempo = () => TEMPOS.find(t => t[0] === tempo)[1];
let emaBase = null;
function grafico() {
  const d = D[at], M = MERCADOS[at]; if (!d.velas.length) return;
  const g = agrupar(d.velas, msTempo())[0].slice(-1500), c = g.map(v => v[4]), a = ema(c, 20), b = ema(c, 50);
  const f = { type: 'price', precision: M.casas, minMove: 10 ** -M.casas }; sV.applyOptions({ priceFormat: f }); G.applyOptions({ localization: { priceFormatter: x => n(x, M.casas) } });
  sV.setData(g.map(barra)); sVol.setData(g.map(v => ({ time: seg(v[0]), value: v[5], color: hex(v) })));
  s20.setData(a.map((value, i) => ({ time: seg(g[i][0]), value })).slice(20)); s50.setData(b.map((value, i) => ({ time: seg(g[i][0]), value })).slice(Math.min(50, g.length - 20)));
  emaBase = [a[a.length-2], b[b.length-2]];
  const chave = at + tempo; if (grafico.v !== chave) { grafico.v = chave; const q = innerWidth < 700 ? 55 : 130; G.timeScale().setVisibleLogicalRange({ from: g.length - q, to: g.length + 3 }); }
  marcas();
}
function atualizarVela() {
  const d = D[at]; if (!emaBase || grafico.v !== at + tempo) return;
  const ms = msTempo(), t0 = d.velas[d.velas.length-1][0]; let i = d.velas.length - 1; while (i && d.velas[i-1][0] >= t0 - t0 % ms) i--;
  const v = agrupar(d.velas.slice(i), ms)[0][0], t = seg(v[0]);
  try { sV.update(barra(v)); sVol.update({ time: t, value: v[5], color: hex(v) }); s20.update({ time: t, value: emaBase[0] + 2 / 21 * (v[4] - emaBase[0]) }); s50.update({ time: t, value: emaBase[1] + 2 / 51 * (v[4] - emaBase[1]) }); } catch { grafico(); }
}
function marcas() {
  if (!G || !D[at].velas.length) return;
  linhas.forEach(l => sV.removePriceLine(l)); linhas = [];
  const p = est.conta[at].pos, add = (price, title, color) => linhas.push(sV.createPriceLine({ price, title, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true }));
  if (p) { add(p.entrada, 'Entrada', '#eef2f7'); add(p.stop, 'Stop', '#f0616d'); if (!semAlvo(p)) add(p.alvo, 'Alvo', '#00b894'); }
  else if (D[at].nv) { D[at].nv.res.slice(0, 1).forEach(z => add(z.p, 'Resistência', '#9aa7b8')); D[at].nv.sup.slice(0, 1).forEach(z => add(z.p, 'Suporte', '#9aa7b8')); }
  const ms = msTempo(), ini = agrupar(D[at].velas, ms)[0].slice(-1500)[0][0], m = [], q = t => seg(t - t % ms);
  for (const o of [...est.conta[at].ops, ...(p ? [p] : [])]) { if (o.entrada_t < ini) continue;
    m.push({ time: q(o.entrada_t), position: o.lado > 0 ? 'belowBar' : 'aboveBar', shape: o.lado > 0 ? 'arrowUp' : 'arrowDown', color: '#eef2f7', text: o.lado > 0 ? 'Compra' : 'Venda' });
    if (o.saida_t) m.push({ time: q(o.saida_t), position: 'aboveBar', shape: 'circle', color: o.resultado > 0 ? '#00b894' : '#f0616d', text: sg(o.resultado, 0) }); }
  mk.setMarkers(m.sort((a, b) => a.time - b.time));
}

// ---------- telas ----------
let ultimo = {};
function telaTopo() {
  const d = D[at], M = MERCADOS[at], e = $('#preco'), v = d.velas; if (!d.preco) return;
  if (ultimo.k === at && ultimo.p !== d.preco) { e.className = d.preco > ultimo.p ? 'up' : 'down'; clearTimeout(telaTopo.t); telaTopo.t = setTimeout(() => e.className = '', 500); }
  ultimo = { k: at, p: d.preco }; e.textContent = n(d.preco, M.casas);
  const { x } = variacao(at); $('#var').textContent = `${x >= 0 ? '▲' : '▼'} ${sg(x)}% ${M.b3 ? 'no dia' : 'em 24h'}`; $('#var').className = cor(x);
  const fechado = !M.aberto(Date.now()), vivo = Date.now() - wsOk < 20000;
  $('#vivo').textContent = fechado ? 'Mercado fechado' : !M.par ? 'Atrasado: ' + hora(d.dado).slice(-5) : vivo ? '● Ao vivo' : 'Lido ' + new Date(d.lidos).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); $('#vivo').className = 's ' + (vivo && !fechado && M.par ? 'up' : '');
}
function telaLeitura() {
  const d = D[at], M = MERCADOS[at], f = x => n(x, M.casasG), t = tendencias(d.velas); d.nv = niveis(d.velas, d.preco);
  const r = resumo(t, d.nv, volatilidade(d.A), d.preco, f), s = infos.sentimento;
  por('#leitura', `<div class="tit">${r.dir > 0 ? '▲' : r.dir < 0 ? '▼' : '◆'} ${r.titulo}</div><p class="txt">${r.texto}</p>
  <div class="tf">${t.map(x => `<div class="${cor(x.dir)}">${x.dir > 0 ? '▲ Alta' : x.dir < 0 ? '▼ Baixa' : '◆ Lateral'}<span class="s">${x.nome}</span><span class="s">RSI ${n(x.rsi)}</span></div>`).join('')}</div>
  <div class="kp">${kp('Resistências', d.nv.res.map(z => f(z.p)).join(' / ') || '–')}${kp('Suportes', d.nv.sup.map(z => f(z.p)).join(' / ') || '–')}${at === 'btc' && s ? kp('Medo e ganância', `${n(s.valor)} de 100`, s.valor < 25 ? 'medo extremo' : s.valor < 45 ? 'medo' : s.valor < 56 ? 'neutro' : s.valor < 76 ? 'ganância' : 'ganância extrema') : ''}</div>
  <p class="s" style="margin:12px 0 0">Descreve o que o preço já fez. Não prevê o que ele vai fazer.${at === 'eur' ? ' Preço do euro em USDT (dólar digital) na Binance, que pode diferir um pouco do Forex das corretoras.' : at === 'ind' ? ' Usa o Ibovespa com atraso (Yahoo Finance), sem volume. O mini índice real negocia alguns pontos diferente.' : at === 'dol' ? ' Usa o dólar digital em reais (USDT/BRL) ao vivo. O mini dólar real negocia em nível um pouco diferente.' : ''}</p>`);
}
const variacao = k => { const v = D[k].velas, M = MERCADOS[k]; let i = Math.max(0, v.length - 96); if (M.b3) { i = v.length - 1; const h = diaDe(v[i][0]); while (i > 0 && diaDe(v[i][0]) === h) i--; } return { x: 100 * (D[k].preco / v[i][4] - 1), v: v.slice(i).map(q => q[4]) }; };
function telaInicio() {
  if (document.body.dataset.aba !== 'inicio') return;
  const h = new Date().getHours(), tot = m => { const ks = Object.keys(MERCADOS).filter(k => MERCADOS[k].moeda === m), v = ks.reduce((a, k) => a + est.conta[k].saldo + (est.conta[k].pos && D[k].preco ? resultado(est.conta[k].pos, D[k].preco, MERCADOS[k].cfg, true) : 0), 0); return [v, 100 * (v / (CAPITAL * ks.length) - 1)]; };
  const [a, b] = [tot('R$'), tot('USDT')], sv = (t, val, x) => `<div><span class="s">${t}</span><b>${val}</b><span class="${cor(+x.toFixed(2))}">${sg(x)}%</span></div>`;
  por('#saudacao', `${h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}${est.nome ? ', ' + esc(est.nome) : ''}`);
  por('#resumo', `<div class="sal">${sv('B3, treino (R$)', n(a[0], 2), a[1])}${sv('Bitcoin e euro, treino (USDT)', n(b[0], 2), b[1])}</div>`);
  por('#lista', Object.entries(MERCADOS).map(([k, M]) => { const d = D[k], g = d.seg, p = est.conta[k].pos;
    if (!d.preco || !g) return `<button class="mer" data-k="${k}"><b>${M.nome}</b><span></span><span class="s dir">${d.erro ? 'Sem conexão' : 'Carregando…'}</span></button>`;
    const { x, v } = variacao(k), hi = Math.max(...v), lo = Math.min(...v), pts = v.map((y, i) => `${(i / Math.max(1, v.length - 1) * 70 + 1).toFixed(1)} ${(31 - (y - lo) / (hi - lo || 1) * 28).toFixed(1)}`).join('L'), L = g.op?.lado;
    const tx = !M.aberto(Date.now()) ? 'Fechado' : g.fase === 'entrar' ? (L > 0 ? '▲ Compre agora' : '▼ Venda agora') : g.fase === 'segurar' ? '● Segure' : g.fase === 'sair' ? '■ Saia agora' : 'Aguarde', r = p && resultado(p, d.preco, M.cfg, true);
    return `<button class="mer" data-k="${k}"><span><b>${M.nome}</b><br><span class="pil ${g.fase} ${L < 0 ? 'v' : ''}">${tx}</span>${p ? `<br><span class="s">Sua ${p.lado > 0 ? 'compra' : 'venda'}: <span class="${cor(r)}">${din(r, M)}</span></span>` : ''}</span><svg viewBox="0 0 72 34" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts}" fill="none" stroke="${x < 0 ? '#f0616d' : '#00b894'}" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg><span class="dir"><b>${n(d.preco, M.casas)}</b><br><span class="${cor(x)}">${sg(x)}%</span></span></button>`; }).join(''));
}
let demo = null;
function telaSinal() { // painel fixo, igual em todas as abas
  const d = D[at], M = MERCADOS[at], f = v => n(v, M.casas), hm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), g = demo || d.seg, b = $('#treinar');
  if (!g) { b.hidden = true; return por('#sinal', '<div class="ent"><div class="ver">Calculando…</div></div>'); }
  const { fase, op } = g, L = op?.lado, agora = Date.now(), pos = est.conta[at].pos;
  const niveis3 = () => `<div class="nv"><div><span class="s">Entrada</span><b>${f(op.entrada)}</b></div><div><span class="s">Stop (perda)</span><b class="down">${f(op.stop)}</b></div><div><span class="s">Alvo (ganho)</span><b class="up">${semAlvo(op) ? 'Sem alvo' : f(op.alvo)}</b></div></div><div class="regra"><b>Quando sair:</b> no stop${semAlvo(op) ? '' : ', no alvo'} ou às ${hm(op.ate)}${diaDe(op.ate) !== diaDe(op.t) ? ' de ' + hora(op.ate).slice(0, 5) : ''}, o que vier primeiro.</div>`;
  let h;
  if (fase === 'entrar') h = `<div class="ent ${L > 0 ? 'cpr' : 'vnd'}"><div class="ver">${L > 0 ? '▲ COMPRE AGORA' : '▼ VENDA AGORA'}</div><div>Sinal das ${hm(op.t)}, vale até ${hm(op.t + VALIDADE(M))}</div></div>${niveis3()}`;
  else if (fase === 'segurar') { const r = 100 * L * (d.preco / op.entrada - 1); h = `<div class="ent seg2"><div class="ver">● SEGURE A ${L > 0 ? 'COMPRA' : 'VENDA'}</div><div>Sinal das ${hm(op.t)}, agora em <b>${sg(r)}%</b>. Se não entrou, não entre mais: espere o próximo.</div></div>${niveis3()}`; }
  else if (fase === 'sair') h = `<div class="ent sai"><div class="ver">■ SAIA AGORA</div><div>${op.motivo === 'stop' ? `O preço bateu no stop (${f(op.stop)}). Saia para a perda não aumentar.` : op.motivo === 'alvo' ? `O preço chegou ao alvo (${f(op.alvo)}). Hora de realizar o ganho.` : `Encerre a ${L > 0 ? 'compra' : 'venda'} até ${hm(op.ate)}: acabou o prazo da operação.`}</div></div>`;
  else {
    const p = proximaAnalise(M, agora), min = p && Math.ceil((p - agora) / 60000), ps = d.ent.passado.filter(o => o.t > agora - 30 * 86400000).length;
    const hs = [...Array(24).keys()].map(x => x * HORA).filter(M.entrar), jan = hs.length < 24 ? ` Entradas só das ${hm(hs[0])} às ${hm(hs[hs.length-1])}.` : '';
    h = `<div class="ent"><div class="ver">◆ AGUARDE</div><div>Não entre agora.${p ? ` Próxima análise: <b>${min < 720 ? `${hm(p)}, em ${min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + min % 60 + ' min'}` : hora(p)}</b>.` : ''}${jan}<br>Este mercado deu ${ps} ${ps === 1 ? 'sinal' : 'sinais'} nos últimos 30 dias.</div></div>`;
  }
  por('#sinal', (demo ? '<div class="aviso">EXEMPLO: não é um sinal real</div>' : '') + h + (!M.par && fase !== 'aguardar' ? '<div class="regra">⚠ Preço atrasado: a hora exata pode já ter passado. Só para estudo.</div>' : ''));
  b.hidden = !!demo || fase !== 'entrar' || !!pos; b.textContent = `Entrar nesta ${L > 0 ? 'compra' : 'venda'} com dinheiro fictício`; $('#exemplo').hidden = !!demo || fase !== 'aguardar';
  $('#semSinal').hidden = fase === 'entrar';
}
// Atualiza a fase do sinal e avisa quando for hora de entrar ou de sair.
function vigiar(k) {
  const d = D[k], M = MERCADOS[k]; if (!d.ent) return; const { fase, op } = d.seg = seguir(M, d.ent, d.velas, Date.now());
  if (fase === 'entrar' && est.visto[k] !== op.t) { est.visto[k] = op.t; salvar(); avisar(`${op.lado > 0 ? '▲ COMPRE' : '▼ VENDA'} ${M.nome} agora. Entrada ${n(op.entrada, M.casas)}, stop ${n(op.stop, M.casas)}, ${semAlvo(op) ? `sair até ${hora(op.ate).slice(-5)}` : `alvo ${n(op.alvo, M.casas)}`}`, 'Hora de entrar (treino)'); }
  if (fase === 'sair' && est.saiu[k] !== op.t) { est.saiu[k] = op.t; salvar(); avisar(`■ SAIA ${op.lado > 0 ? 'da compra' : 'da venda'} de ${M.nome}: ${op.motivo === 'stop' ? 'bateu no stop' : op.motivo === 'alvo' ? 'chegou ao alvo' : 'acabou o prazo'}`, 'Hora de sair (treino)'); }
  luzes(); telaInicio(); if (k === at) telaSinal();
}
function telaIndicacao() {
  const d = D[at], M = MERCADOS[at], x = d.ind, en = d.ent; if (!en) return;
  const f = v => n(v, M.casas), fg = v => n(v, M.casasG), ab = M.aberto(Date.now()), cone = cal[at]?.[4] ? cal[at] : null;
  const fixo = est.modo === 'fixo' || !ad[at], c = fixo ? rk[at]?.find(r => r.id === M.alerta.id && r.saida === M.alerta.saida && r.tf === '1h')?.total : en.c, w = ad[at]?.teste, a = x.itens.filter(i => i[1] > 0).length, b = x.itens.filter(i => i[1] < 0).length;
  const risco = est.robo[at].bloqueios.find(q => q[0] <= Date.now() + HORA && Date.now() <= q[1]);
  por('#indicacao', `${risco ? `<div class="aviso" style="margin:10px 0 0">⚠ Cuidado: ${esc(risco[2])}. O preço pode dar saltos.</div>` : ''}
  <div class="fx"><b>Para que lado pende:</b> ${a > b + 1 ? 'compra' : b > a + 1 ? 'venda' : 'indefinido'} (${a} ferramentas para compra, ${b} para venda)${cone && ab ? `<br><b>Projeção:</b> próximas 4 horas entre ${fg(x.preco + cone[4].lo * x.atr)} e ${fg(x.preco + cone[4].hi * x.atr)}; ${M.b3 ? 'um pregão' : '24 horas'} entre ${fg(x.preco + cone[24].lo * x.atr)} e ${fg(x.preco + cone[24].hi * x.atr)}. Acerta a faixa em cerca de 8 de cada 10 vezes.` : ''}</div>
  <div class="fx">${fixo ? `<b>Gatilho fixo:</b> ${nomeDe(M.alerta.id)}.` : `<b>Mercado agora:</b> ${SITUACOES[en.sit]}.<br><b>Melhor estratégia nessa situação:</b> ${en.c ? nomeDe(en.c.id) + '.' : 'nenhuma deu resultado positivo, então o app não indica entrada.'}`}${c ? ` No histórico, em ${n(c.n)} sinais, ${n(c.acerto)}% deram lucro e a média foi ${sg(100 * c.r, 1)}% do valor arriscado, com custos.${fixo ? '' : ` É a melhor entre ${at === 'ind' ? 23 : 24} estratégias, então esse número costuma ser otimista.`}` : ''}</div>
  ${w ? `<div class="fx"><b>Teste da troca automática,</b> mês a mês desde ${new Date(ad[at].desde).toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric', timeZone: 'UTC' })}, só com dados do passado:<br>Melhor do momento: <b class="${cor(w.situacao.r)}">${sg(100 * w.situacao.r, 1)}%</b> por operação · Gatilho fixo: <b class="${cor(w.fixo.r)}">${sg(100 * w.fixo.r, 1)}%</b><br><span class="s">Em % do valor arriscado, com custos. O fixo leva vantagem, porque foi escolhido já conhecendo parte desse período.</span></div>` : ''}
  ${en.passado.length ? `<h3>Últimos sinais</h3>${en.passado.slice(-5).reverse().map(o => `<div class="it"><span>${o.lado > 0 ? '▲ Compra' : '▼ Venda'} em ${f(o.entrada)}<br><span class="s">${hora(o.t)} · ${nomeDe(o.id)}</span></span><span class="${cor(o.r || 0)}">${o.motivo === 'aberta' ? 'Em andamento' : `${o.motivo === 'alvo' ? 'Alvo' : o.motivo === 'stop' ? 'Stop' : 'Saiu no tempo'}<br>${sg(100 * o.r, 0)}% do risco`}</span></div>`).join('')}` : ''}`);
  por('#votos', x.itens.map(i => `<div class="it"><span>${i[0]}</span><span class="${cor(i[1])}">${i[1] > 0 ? '▲ Compra' : i[1] < 0 ? '▼ Venda' : '◆ Neutro'}</span></div>`).join(''));
}
function telaRanking() {
  const r = rk[at], s = D[at].sinais || {}; if (!r) return por('#ranking', '');
  const vistos = new Set(), m = r.filter(x => !vistos.has(x.id) && vistos.add(x.id)), ok = r.filter(x => x.ok).length, br = r.filter(x => x.bruto > 0).length, p = x => `<b class="${cor(x.r)}">${sg(100 * x.r, 1)}%</b>`;
  por('#ranking', `<div class="aviso">${ok ? `⚠ <b>Só ${ok} de ${r.length} combinações ${ok > 1 ? 'ficaram positivas' : 'ficou positiva'} nos dois períodos.</b> Entre tantas testadas, isso ainda pode ser sorte.` : `⚠ <b>Nenhuma das ${r.length} combinações lucrou nos dois períodos</b>, com custos. A primeira do ranking é a menos ruim, não uma vencedora.`} Sem custos, ${br} ficariam positivas: as taxas consomem a vantagem.</div>
  <p class="s">Resultado médio por operação, em % do valor arriscado. Cada estratégia aparece com sua melhor forma de saída.</p>${m.map((x, i) => `<div class="it"><span>${i + 1}. ${(ESTRATEGIAS[x.id] || AGRESSIVAS[x.id])[0]}<br><span class="s">${AGRESSIVAS[x.id] ? 'Agressiva · ' : ''}velas de ${x.tf === '1h' ? '1 hora' : '15 min'} · ${SAIDAS_AGR[x.saida].nome} · ${n(x.total.n)} operações · acerto ${n(x.total.acerto)}%${s[x.id + x.tf] ? ` · <b style="color:var(--tx)">sinal agora: ${s[x.id + x.tf] > 0 ? '▲ compra' : '▼ venda'}</b>` : ''}</span></span><span>${p(x.total)}<br><span class="s">${MERCADOS[at].per[0]} ${sg(100 * x.ajuste.r, 1)}<br>${MERCADOS[at].per[1]} ${sg(100 * x.teste.r, 1)}<br>sem custos ${sg(100 * x.bruto, 1)}</span></span></div>`).join('')}`);
}
function telaPlano() {
  const d = D[at], M = MERCADOS[at], c = est.conta[at]; if (!d.A) return;
  const [a, b] = [1, -1].map(lado => planejar(d.preco, d.atr, c.saldo, { ...est.op, lado }, M.cfg)), f = x => n(x, M.casas);
  por('#plano', `<div class="kp">${kp('Se der errado', din(a.perda, M), '', 'down')}${kp('Se der certo', din(a.ganho, M), '', 'up')}</div><div class="s" style="margin-top:8px">Compra: stop ${f(a.stop)}, alvo ${f(a.alvo)}<br>Venda: stop ${f(b.stop)}, alvo ${f(b.alvo)}<br>${a.contratos ? `Tamanho: ${a.contratos} minicontrato${a.contratos > 1 ? 's' : ''}${-a.perda > c.saldo * est.op.risco / 100 * 1.05 ? `. ⚠ O mínimo de 1 contrato arrisca ${n(-100 * a.perda / c.saldo, 1)}% do saldo, acima do escolhido` : ''}` : `Tamanho: ${n(a.qtd * a.entrada)} USDT`}${a.limitada ? ' (limitado pelo saldo)' : ''}, custos incluídos</div>`);
}
function telaPosicao() {
  const c = est.conta[at], p = c.pos, M = MERCADOS[at], d = D[at]; $('#ficha').hidden = !!p; $('#enc').hidden = !p; if (!p) return por('#posicao', '');
  const r = resultado(p, d.preco, M.cfg, true), q = Math.max(0, Math.min(100, 100 * (d.preco - p.stop) / ((semAlvo(p) ? 2 * p.entrada - p.stop : p.alvo) - p.stop)));
  por('#posicao', `<div class="pos"><div class="s">${p.lado > 0 ? '▲ Compra' : '▼ Venda'} em ${n(p.entrada, M.casas)}, desde ${hora(p.entrada_t)}${p.ate ? `, sai sozinha até ${hora(p.ate).slice(-5)}` : ''}${p.contratos ? ` · ${p.contratos} contrato${p.contratos > 1 ? 's' : ''}` : ''}</div><div class="gr ${cor(r)}">${din(r, M)}</div>
  <div class="trilho"><i style="left:${q.toFixed(1)}%"></i></div><div class="linha s"><span>Stop ${n(p.stop, M.casas)}<br>${sg(p.perda)}</span><span style="text-align:right">${semAlvo(p) ? 'Sem alvo<br>sai no horário' : `Alvo ${n(p.alvo, M.casas)}<br>${sg(p.ganho)}`}</span></div><div class="s">O resultado já desconta os custos de entrada e saída.</div></div>`);
}
function curva(pontos, cap) {
  if (pontos.length < 2) return ''; const W = 340, H = 110, R = 52, ys = pontos, hi = Math.max(...ys, cap), lo = Math.min(...ys, cap), f = (hi - lo) * .08 || 1, X = i => i / (ys.length - 1) * (W - R), Y = y => 6 + (hi + f - y) / (hi - lo + 2 * f) * (H - 12), u = ys[ys.length-1], perto = Math.abs(Y(u) - Y(cap)) < 13;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do saldo, de ${n(ys[0])} a ${n(u)}"><line x1="0" x2="${W - R}" y1="${Y(cap)}" y2="${Y(cap)}" stroke="#3a465a"/>${perto ? '' : `<text x="${W - R + 7}" y="${Y(cap) + 4}">${n(cap)}</text>`}<path d="${ys.map((y, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1)).join('')}" fill="none" stroke="#338ced" stroke-width="2"/><circle cx="${X(ys.length - 1)}" cy="${Y(u)}" r="4" fill="#338ced"/><text x="${W - R + 7}" y="${Y(u) + 4}" style="fill:#eef2f7">${n(u)}</text></svg>`;
}
const lista = (ops, c) => ops.slice(-12).reverse().map(o => `<div class="it"><span>${o.lado > 0 ? '▲ Compra' : '▼ Venda'} ${n(o.entrada, c)} → ${n(o.saida, c)}<br><span class="s">${hora(o.entrada_t)} a ${hora(o.saida_t)} · ${esc(o.motivo)}</span></span><b class="${cor(o.resultado)}">${sg(o.resultado)}</b></div>`).join('');
function telaOperar() {
  const c = est.conta[at], M = MERCADOS[at], e = estatisticas(c.ops, CAPITAL), ab = M.aberto(Date.now());
  telaPosicao(); telaPlano(); $('#comprar').disabled = $('#vender').disabled = !D[at].sinc || !D[at].A || !ab;
  $('#avOper').textContent = !ab ? (M.b3 ? 'Pregão fechado. Volta em dia útil, de manhã.' : 'O Forex está fechado. Reabre no domingo à noite.') : M.b3 ? `Cada ponto vale R$ ${at === 'ind' ? '0,20' : '10,00'} por contrato. A posição é encerrada no fim do pregão.${at === 'ind' ? ' Preço atrasado: serve só para estudo.' : ''}` : at === 'btc' ? 'Vender Bitcoin sem ter exige futuros ou margem na vida real.' : 'Simula até 5x o saldo. No Brasil, a CVM não autoriza corretoras a oferecer Forex ao público.';
  por('#carteira', `<div class="kp">${kp('Saldo', n(c.saldo, 2), sg(100 * (c.saldo / CAPITAL - 1)) + '%')}${kp('Operações', e.n)}${kp('Acerto', e.acerto == null ? '–' : n(e.acerto) + '%')}${kp('Ganho médio', e.ganhoMedio == null ? '–' : sg(e.ganhoMedio))}${kp('Perda média', e.perdaMedia == null ? '–' : sg(e.perdaMedia))}${kp('Maior queda', e.n ? n(e.queda, 1) + '%' : '–')}</div>
  ${curva([CAPITAL, ...c.ops.map(o => o.saldo)], CAPITAL)}${e.n ? `<p class="s">${e.n < 30 ? `Faltam ${30 - e.n} operações para uma primeira avaliação. Antes disso, o resultado é principalmente sorte.` : e.fator > 1 ? 'Você está positivo. Continue registrando para ver se o resultado se mantém.' : 'Você está negativo. Revise as perdas antes de pensar em dinheiro real.'}</p>` : '<p class="s">Suas operações aparecem aqui.</p>'}
  ${lista(c.ops, M.casas)}${e.n ? '<button class="link" data-zera="conta">Zerar esta conta</button>' : ''}`);
  telaAlertas();
}
function telaRobo() {
  $('#sRobo').hidden = $('#sHist').hidden = !MERCADOS[at].robo; if (!MERCADOS[at].robo) return;
  const d = D[at], M = MERCADOS[at], r = d.robo, cfg = M.cfg, t = bt[at]?.[1], e = estatisticas(r.ops, CAPITAL), bl = est.robo[at].bloqueios.find(b => b[0] <= Date.now() && Date.now() <= b[1]);
  const lados = cfg.vender ? [0, 1] : [0], m = lados.reduce((a, b) => d.lados[b].nota > d.lados[a].nota ? b : a), L = d.lados[m];
  const [tit, tx] = r.pos ? [`Em operação de ${r.pos.lado > 0 ? 'compra' : 'venda'}`, `Entrada ${n(r.pos.entrada, M.casas)}, stop ${n(r.pos.stop, M.casas)}, alvo ${n(r.pos.alvo, M.casas)}.`]
    : bl ? ['Entradas pausadas', 'Evento ou notícia de alto impacto: ' + esc(bl[2])] : r.pendente ? ['Sinal de entrada', 'Entra na abertura da próxima vela.']
    : r.nDia >= cfg.max_trades_dia ? ['Parado por hoje', 'Limite de operações do dia.'] : r.saldo <= r.saldoDia * (1 - cfg.perda_dia_pct / 100) ? ['Parado por hoje', 'Limite de perda do dia.']
    : L.nota >= cfg.nota_min ? ['Aguardando gatilho', `Entra se uma hora fechar ${m ? 'abaixo' : 'acima'} de ${n(d.nivel[m], M.casas)}${cfg.horario ? ', no horário de Londres e Nova York' : ''}.`] : ['Aguardando cenário', `Nota ${L.nota}; o mínimo para entrar é ${cfg.nota_min}.`];
  por('#robo', `${t && t.retorno_pct < 0 ? `<div class="aviso">⚠ <b>Reprovado no teste:</b> ${sg(t.retorno_pct, 1)}% de 2024 a nov/2026. Serve para estudo, não para copiar com dinheiro real.</div>` : ''}<div class="tit">${tit}</div><p class="txt">${tx}</p>
  <h3>Nota de ${m ? 'venda' : 'compra'}: ${L.nota} de 100</h3><div class="bar"><i style="width:${L.nota}%"></i><b style="left:${cfg.nota_min}%"></b></div>${L.itens.map(i => `<div class="it"><span>${i[2] ? '✓' : '✕'} ${i[0]}</span><span class="s">${i[2] ? i[1] : 0}/${i[1]}</span></div>`).join('')}
  <h3>Conta do robô desde ${hora(est.robo[at].inicio)}</h3><div class="kp">${kp('Saldo', n(r.saldo, 2), sg(100 * (r.saldo / CAPITAL - 1)) + '%')}${kp('Operações', e.n)}${kp('Acerto', e.acerto == null ? '–' : n(e.acerto) + '%')}</div>${lista(r.ops, M.casas)}<button class="link" data-zera="robo">Zerar robô</button>`);
}
function telaHist() { por('#hist', (bt[at] || []).map(b => `<h3>${esc(b.periodo)}</h3>${curva(b.curva.map(x => x[1]), CAPITAL)}<div class="kp">${kp('Com custos', sg(b.retorno_pct, 1) + '%', '', cor(b.retorno_pct))}${kp('Sem custos', sg(b.sem_custos_pct, 1) + '%')}${kp('Só segurar', sg(b.segurar_pct, 1) + '%')}${kp('Operações', b.operacoes)}${kp('Acerto', n(b.acerto_pct) + '%')}${kp('Maior queda', n(b.queda_max_pct, 1) + '%')}</div>`).join('')); }
function telaNoticias() {
  const ag = (infos.agenda || []).filter(e => e.t > Date.now() - HORA).slice(0, 10), it = infos.itens.filter(x => !x.m || x.m === (MERCADOS[at].noticias || at)).slice(0, 15), velho = infos.gerado && Date.now() - infos.gerado > 3 * HORA;
  por('#agenda', ag.length ? ag.map(e => `<div class="it"><span>${e.impacto === 'alto' ? '⚠ ' : ''}${esc(e.nome)}<br><span class="s">${esc(e.moeda)}${e.previsao ? ` · previsão ${esc(e.previsao)}` : ''}${e.anterior ? ` · anterior ${esc(e.anterior)}` : ''}</span></span><span class="s">${hora(e.t)}</span></div>`).join('') + '<p class="s">⚠ alto impacto: o robô não abre operações 1 hora antes e depois.</p>' : infos.agenda ? 'Nenhum evento importante de Estados Unidos ou zona do euro no restante desta semana.' : 'Agenda indisponível no momento.');
  por('#noticias', it.length ? `${velho ? '⚠ Desatualizadas. ' : ''}Coletadas ${hora(infos.gerado)}` + it.map(x => `<div class="it"><span><a href="${/^https:\/\//.test(x.link) ? esc(x.link) : '#'}" target="_blank" rel="noopener noreferrer">${esc(x.titulo)}</a><br><span class="s">${esc(x.fonte)} · ${hora(x.t)}${x.tom !== 'neutra' ? ' · ' + esc(x.tom) : ''}${x.impacto === 'alto' ? ' · ⚠ alto impacto' : ''}</span></span></div>`).join('') : 'Nenhuma notícia disponível no momento.');
}
function telaTudo() { telaTopo(); telaSinal(); telaIndicacao(); telaRanking(); telaLeitura(); grafico(); telaOperar(); telaRobo(); telaHist(); telaNoticias(); }

async function lerInfos() {
  try {
    infos = { agenda: null, ...await (await fetch('noticias.json', { cache: 'no-store' })).json() };
    const ag = Date.now();
    for (const k in MERCADOS) {
      const b = est.robo[k].bloqueios, add = x => { if (!b.some(y => y[1] === x[1] && y[2] === x[2])) b.push(x); };
      for (const x of infos.itens) if (x.impacto === 'alto' && (!x.m || x.m === k) && x.t <= ag && ag < x.t + HORA) add([ag, x.t + HORA, x.titulo]);
      for (const e of infos.agenda || []) if (e.impacto === 'alto' && (k === 'eur' || e.moeda === 'USD') && e.t + HORA > ag) add([Math.max(ag, e.t - HORA), e.t + HORA, e.nome]);
    }
    salvar(); telaNoticias(); if (D[at].A) telaLeitura();
  } catch (e) { console.error(e); }
}
function opcoes() { $$('.op').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === est.op[g.dataset.k]))); }
function escolher(sel, attr, v) { $$(sel).forEach(b => b.setAttribute('aria-pressed', b.dataset[attr] === String(v))); }
$('#mercados').onclick = e => { const k = e.target.dataset.m; if (!k || k === at) return; at = k; demo = null; telaSinal(); escolher('#mercados button', 'm', k); $('#iAlerta').value = ''; erroTela(); if (D[k].A) telaTudo(); else { $('#preco').textContent = '–'; $('#var').textContent = ''; ciclo(k); } };
$('#tempos').onclick = e => { const t = e.target.dataset.t; if (!t) return; tempo = t; escolher('#tempos button', 't', t); grafico(); };
$$('.op').forEach(g => g.onclick = e => { const v = e.target.dataset.v; if (!v) return; est.op[g.dataset.k] = +v; salvar(); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.target)); telaPlano(); });
$('#enc').onclick = () => { if (est.conta[at].pos && MERCADOS[at].aberto(Date.now())) encerrar(at, D[at].preco, 'manual'); };
$('#modo').onclick = e => { const v = e.target.dataset.v; if (!v) return; est.modo = v; salvar(); escolher('#modo button', 'v', v); for (const k in D) if (D[k].A) D[k].ent = entrada(MERCADOS[k], D[k].A, v === 'fixo' ? null : ad[k]?.escolha, D[k].X); for (const k in D) vigiar(k); telaIndicacao(); };
$('#treinar').onclick = () => { const g = D[at].seg; if (g?.fase !== 'entrar') return; irPara('operar'); abrir(g.op.lado, g.op); telaSinal(); };
$('#exemplo').onclick = () => { // mostra a sequência de alertas sem mexer na conta
  const d = D[at], M = MERCADOS[at], p = d.preco, x = d.ent.dist, t = Math.floor(Date.now() / HORA) * HORA, op = { t, lado: 1, entrada: p, stop: p - x, alvo: p + x * Math.min(2, d.ent.S.alvo), ate: t + 4 * HORA, motivo: 'aberta' }, k = at;
  const passo = (g, m, tt) => { demo = at === k ? g : null; telaSinal(); if (demo) avisar(m, tt); };
  passo({ fase: 'entrar', op }, `EXEMPLO: ▲ COMPRE ${M.nome} agora`, 'Exemplo de entrada');
  setTimeout(() => passo({ fase: 'sair', op: { ...op, motivo: 'stop' } }, `EXEMPLO: ■ SAIA da compra de ${M.nome}`, 'Exemplo de saída'), 7000);
  setTimeout(() => { demo = null; telaSinal(); }, 14000);
};
$('#comprar').onclick = () => abrir(1); $('#vender').onclick = () => abrir(-1);
$('#fAlerta').onsubmit = e => { e.preventDefault(); const s = $('#iAlerta').value.trim(), p = +(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : at === 'btc' ? s.replace(/\.(?=\d{3}(\D|$))/g, '') : s), at0 = D[at].preco;
  if (!at0 || !(p > at0 * .5 && p < at0 * 2)) return avisar('Digite um preço próximo do atual'); est.alertas.push({ m: at, p, lado: p >= at0 ? 1 : -1 }); salvar(); $('#iAlerta').value = ''; telaAlertas(); avisar('Alerta criado em ' + n(p, MERCADOS[at].casas)); };
$('#alertas').onclick = e => { if (e.target.dataset.x) { est.alertas.splice(+e.target.dataset.x, 1); salvar(); telaAlertas(); } };
document.addEventListener('click', e => { const z = e.target.dataset?.zera; if (!z) return; if (!e.target._c) { e.target._c = 1; e.target.textContent = 'Toque de novo para apagar tudo'; return; }
  if (z === 'conta') { est.conta[at] = { ...contaNova(), pos: null }; salvar(); telaOperar(); marcas(); } else { est.robo[at].inicio = Date.now(); D[at].robo = null; salvar(); recalcular(at); } });
function telaAvisos() {
  if (!est.topico) { est.topico = 'dt-' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => (x % 36).toString(36)).join(''); salvar(); }
  $('#topico').textContent = est.topico; $('#perm').hidden = !('Notification' in window) || Notification.permission !== 'default';
}
$('#copiar').onclick = async e => { try { await navigator.clipboard.writeText(est.topico); e.target.textContent = 'Copiado'; } catch { avisar('Copie o código manualmente'); } };
$('#perm').onclick = async () => { await Notification.requestPermission(); telaAvisos(); };
function irPara(a) { document.body.dataset.aba = a; $$('nav button').forEach(b => b.dataset.ir === a ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); telaInicio(); if (a === 'mercado' && D[at].A) requestAnimationFrame(() => requestAnimationFrame(() => { grafico.v = null; grafico(); })); scrollTo(0, 0); }
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) irPara(b.dataset.ir); };
$('#lista').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; $(`#mercados [data-m=${b.dataset.k}]`).click(); irPara('mercado'); };
$('#iNome').oninput = e => { est.nome = e.target.value.trim(); salvar(); telaInicio(); };
let instalar; // o navegador oferece a instalação quando o app ainda não está instalado
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; $('#instalar').hidden = false; $('#instTexto').hidden = true; });
$('#instalar').onclick = async () => { if (!instalar) return; instalar.prompt(); await instalar.userChoice; instalar = null; $('#instalar').hidden = true; $('#instTexto').hidden = false; };
addEventListener('appinstalled', () => { $('#sInst').hidden = true; });
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('#sInst').hidden = true;
document.addEventListener('visibilitychange', () => { if (document.hidden) return salvar(); for (const k in D) { D[k].sinc = false; ciclo(k); } lerInfos(); conectar(); });

(async () => {
  est = carregar(); salvar(); $('#iNome').value = est.nome || ''; telaInicio(); telaAvisos(); escolher('#modo button', 'v', est.modo || 'auto'); criarGrafico();
  opcoes();
  [bt, cal, rk, ad] = await Promise.all(['backtest', 'calibragem', 'ranking', 'adaptativo'].map(f => fetch(f + '.json').then(r => r.json()).catch(() => ({}))));
  await lerInfos(); conectar(); await ciclo('btc'); for (const k of ['eur', 'dol', 'ind']) ciclo(k);
  setInterval(() => { if (document.hidden) return; for (const k in D) if (!MERCADOS[k].par ? Date.now() - D[k].lidos > 120000 : Date.now() - wsOk > 20000 || !D[k].A || D[k].erro) ciclo(k); telaTopo(); for (const k in D) vigiar(k); if (D[at].ent) telaIndicacao(); salvar(); }, 15000);
  setInterval(lerInfos, 600000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
