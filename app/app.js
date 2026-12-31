// App: preços da Binance (dados públicos), conta de treino, robô simulado e notícias.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const n = (x, d = 0) => x == null ? '–' : x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (x, d = 2) => (x > 0 ? '+' : '') + n(x, d), cor = x => x > 0 ? 'up' : x < 0 ? 'down' : '';
const cambio = () => D.brl.preco || est.fx || 0; // reais por dólar digital
const fx = M => M.moeda === 'R$' ? 1 : cambio();
const reais = (x, sinal = true) => (x < -.004 ? '-' : sinal && x > .004 ? '+' : '') + 'R$ ' + n(Math.abs(x), 2);
const din = (x, M) => reais(x * fx(M));
const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const kp = (r, v, s = '', c = '') => `<div><span class="s">${r}</span><b class="${c}">${v}</b>${s ? `<span class="s">${s}</span>` : ''}</div>`;
const por = (id, h) => { const e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } };

const APIS = ['https://data-api.binance.vision', 'https://api.binance.com'], CHAVE = 'daytrade-2', CAPITAL = 10000;
const D = {}; for (const k in MERCADOS) D[k] = { velas: [], preco: null, lidos: 0 };
let est, at = 'btc', tempo = '1h', infos = { gerado: 0, itens: [], agenda: null }, bt = {}, cal = {}, rk = {}, ad = {}, wsOk = 0;

function contaNova() { return { saldo: 0, pos: null, ops: [] }; }
// ---------- carteira única do simulador, em reais ----------
function opsTodas() { let s = est.capital; return Object.keys(MERCADOS).flatMap(k => est.conta[k].ops.map(o => ({ ...o, k, resultado: o.rs ?? o.resultado * fx(MERCADOS[k]) }))).sort((a, b) => a.saida_t - b.saida_t).map(o => ({ ...o, saldo: s += o.resultado })); }
const saldo = () => est.capital + opsTodas().reduce((a, o) => a + o.resultado, 0);
const aberto = k => est.conta[k].pos && D[k].preco ? resultado(est.conta[k].pos, D[k].preco, MERCADOS[k].cfg, true) * fx(MERCADOS[k]) : 0;
const emAberto = () => Object.keys(MERCADOS).reduce((a, k) => a + aberto(k), 0);
function guardarCambio() { // fixa em reais o que foi encerrado em dólar digital
  if (!cambio()) return; est.fx = cambio();
  for (const k in MERCADOS) for (const o of est.conta[k].ops) if (o.rs == null) o.rs = o.resultado * fx(MERCADOS[k]);
}
const ANTES = CHAVE + '-antes';
// Zera carteira, robôs, teste e agente, e já liga os dois automáticos. Guarda o que havia para dar para voltar.
const COM_5M = Object.keys(MERCADOS).filter(k => MERCADOS[k].par); // o índice só tem preço atrasado
const testeRapido = (t, o = {}) => ({ inicio: t, fim: t + 7 * 86400000, modo: 'rapido', capital: CAPITAL, ...LIM_RAPIDO, mercados: COM_5M, ops: [], ...o });
const novoRobo = (p, t, capital = CAPITAL) => ({ inicio: t, capital, risco: PERFIS[p].risco, fx: {} }), novosRobos = (t, m) => ({ mod: m || novoRobo('mod', t), med: novoRobo('med', t), agr: novoRobo('agr', t) });
function recomecar(e) {
  const t = Date.now(); localStorage.setItem(ANTES, JSON.stringify(e)); // se não conseguir guardar, não zera
  Object.assign(e, { capital: CAPITAL, ultima: null, conta: {}, robo: {}, zerado: t,
    auto: null, modo: 'fixo', rapido: 1, soAgente: 1, robos: novosRobos(t), perfil: e.perfil || 'med' });
  for (const k in MERCADOS) { e.conta[k] = contaNova(); e.robo[k] = { inicio: t, bloqueios: [] }; }
}
let zerou = false;
function carregar() {
  let e = null, v1 = null;
  try { e = JSON.parse(localStorage.getItem(CHAVE)); v1 = JSON.parse(localStorage.getItem('btc-trade-1')); } catch {}
  const havia = !!e; e = e || { visto: {}, robo: {}, conta: {}, alertas: [], op: { risco: 1, stop: 1.5, alvo: 2 } };
  e.capital = e.capital || CAPITAL; e.sino = e.sino || {}; e.visto = e.visto || {}; e.saiu = e.saiu || {};
  for (const k in MERCADOS) {
    e.conta[k] = e.conta[k] || contaNova();
    e.robo[k] = e.robo[k] || (k === 'btc' && v1 ? { inicio: v1.inicio, bloqueios: v1.bloqueios } : { inicio: Date.now(), bloqueios: [] });
  }
  if (havia && !e.zerado) try { recomecar(e); zerou = true; } catch (x) { console.error(x); } // pedido do dono do app: recomeço único de quem já usava
  const a = e.auto; if (a && !a.parado && a.inicio === e.zerado && a.modo !== 'rapido' && a.mercados.length < 15) { // 1ª versão do recomeço só ligava a B3
    a.mercados = Object.keys(MERCADOS); e.modo = a.modo; if (!a.ops.length) { a.risco = .5; a.inicio = e.zerado = Date.now(); a.fim = a.inicio + 30 * 86400000; } zerou = true; }
  if (!e.rapido && e.auto && !e.auto.parado) { e.autoAntes = e.auto; e.auto = testeRapido(Date.now()); zerou = true; } // pedido do dono do app: testar entradas curtas
  if (havia && !e.soAgente) { // pedido do dono do app: só o agente, com a regra nova; o que havia fica guardado
    e.autoAntes = e.auto || e.autoAntes; e.agenteAntes = e.agente; e.auto = null; e.agente = { inicio: Date.now(), capital: e.agente?.capital || CAPITAL, risco: e.agente?.risco || .5, fx: {} }; zerou = true; }
  if (!e.robos) { const t = Date.now(); if (havia) { e.robos = novosRobos(t, e.agente); zerou = true; } else e.robos = {}; } // o agente diário vira o Moderado e segue de onde estava
  e.perfil = PERFIS[e.perfil] ? e.perfil : 'med'; e.agente = e.robos[e.perfil] || null;
  e.soAgente = e.rapido = 1; e.zerado = e.zerado || Date.now(); return e;
}
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify({ ...est, agente: undefined })); // 'agente' é só um atalho para o robô escolhido
  } catch {} }

// ---------- preços ----------
async function pagina(M, ini, intervalo = '15m') {
  let erro; const q = M.escala || 1;
  for (const b of APIS) try {
    const r = await fetch(`${b}/api/v3/klines?symbol=${M.par}&interval=${intervalo}&startTime=${ini}&limit=1000`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Error('HTTP ' + r.status);
    return (await r.json()).map(k => [k[0], k[1] * q, k[2] * q, k[3] * q, k[4] * q, +k[5]]);
  } catch (e) { erro = e; }
  throw erro;
}
async function paginas(M, desde, ms, intervalo) {
  const ini = []; for (let t = desde; t <= Date.now(); t += 1000 * ms) ini.push(t);
  const r = []; for (let i = 0; i < ini.length; i += 6) r.push(...await Promise.all(ini.slice(i, i + 6).map(t => pagina(M, t, intervalo))));
  return r.flat();
}
async function precos(k) {
  const M = MERCADOS[k], d = D[k], u = d.velas[d.velas.length-1];
  if (!M.par) { // Ibovespa: arquivo atualizado pelo GitHub, com atraso
    const x = await (await fetch('ibov.json', { cache: 'no-store' })).json(); if (!x.velas?.length) throw Error('sem Ibovespa');
    d.velas = x.velas.filter(v => M.aberto(v[0])); d.preco = d.velas[d.velas.length-1][4]; d.lidos = Date.now(); d.dado = x.ultimo; return;
  }
  const novas = await paginas(M, u ? u[0] : Math.floor(est.robo[k].inicio / M15) * M15 - M.margem * M15, M15, '15m');
  const m = new Map(d.velas.map(v => [v[0], v])); novas.forEach(v => m.set(v[0], v));
  d.velas = [...m.values()].filter(v => M.aberto(v[0])).sort((a, b) => a[0] - b[0]);
  d.preco = d.velas[d.velas.length-1][4]; d.lidos = Date.now(); if (MERCADOS[k].par === 'USDTBRL') guardarCambio();
}
async function cotacoes() { // preço e variação de todos os mercados numa só leitura
  const ps = [...new Set(Object.values(MERCADOS).filter(m => m.par).map(m => m.par))];
  for (const b of APIS) try {
    const q = await (await fetch(`${b}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(ps))}`, { signal: AbortSignal.timeout(15000) })).json();
    for (const x of q) for (const k in MERCADOS) if (MERCADOS[k].par === x.symbol) { D[k].var24 = +x.priceChangePercent; if (!D[k].velas.length) D[k].preco = x.lastPrice * (MERCADOS[k].escala || 1); }
    guardarCambio(); salvar(); telaInicio(); return;
  } catch (e) { console.error(e); }
}
let ws, wsT;
function conectar() {
  clearTimeout(wsT); if (ws) { ws.onclose = null; ws.close(); }
  ws = new WebSocket('wss://data-stream.binance.vision/stream?streams=' + [...new Set(Object.values(MERCADOS).filter(m => m.par).map(m => m.par.toLowerCase() + '@kline_15m'))].join('/'));
  ws.onmessage = ev => {
    const x = JSON.parse(ev.data).data.k; wsOk = Date.now();
    for (const k in MERCADOS) if (MERCADOS[k].par === x.s) vela(k, x);
  };
  ws.onclose = () => { wsT = setTimeout(conectar, 5000); };
}
function vela(k, x) {
  const d = D[k]; if (!d.velas.length || !MERCADOS[k].aberto(x.t)) return;
  const e = MERCADOS[k].escala || 1, v = [x.t, x.o * e, x.h * e, x.l * e, x.c * e, +x.v], u = d.velas[d.velas.length-1];
  if (v[0] === u[0]) d.velas[d.velas.length-1] = v; else if (v[0] === u[0] + M15) d.velas.push(v); else if (v[0] > u[0]) return void ciclo(k); else return;
  d.preco = v[4]; d.lidos = Date.now(); tique(k); if (v[0] !== u[0]) { if (k === at) recalcular(k); else fila(k); }
}
const espera = []; let filaT; // recalcula os outros mercados um por vez, para não travar a tela
function fila(k) { if (!espera.includes(k)) espera.push(k); if (!filaT) filaT = setInterval(() => { const q = espera.shift(); if (!q) { clearInterval(filaT); filaT = null; return; } try { recalcular(q); } catch (e) { console.error(e); } }, 250); }
let lendo = false;
async function todos() { if (lendo) return; lendo = true; const o = [at, 'dol', 'ind', 'brl', ...Object.keys(MERCADOS)]; for (const k of new Set(o)) await ciclo(k); lendo = false; }
async function ciclo(k) {
  const d = D[k]; if (d.ocupado) return; d.ocupado = true;
  try { await precos(k); if (!d.sinc) await sincronizar(k); recalcular(k); vencer(k); tique(k); d.erro = null; } catch (e) { console.error(e); d.erro = e; telaInicio(); }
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
    for (const v of await paginas(M, de, ms, ms === M15 ? '15m' : '1m')) {
      if (!M.aberto(v[0])) continue;
      if (p.ate && v[0] >= p.ate) { encerrar(k, v[1], 'fim do prazo', v[0]); break; }
      const x = verificar(p, v); if (x) { encerrar(k, x.preco, x.motivo, v[0]); break; }
    }
    if (c.pos) c.pos.visto = Date.now(); salvar();
  }
  D[k].sinc = true;
}
function encerrar(k, preco, motivo, t = Date.now()) {
  const M = MERCADOS[k], c = est.conta[k], r = fechar(c, preco, motivo, t, M.cfg), o = c.ops[c.ops.length-1]; if (cambio()) o.rs = r * fx(M); est.ultima = { k, t: o.saida_t }; salvar();
  avisar(`${M.nome}: você ${r > 0 ? 'ganhou' : 'perdeu'} ${reais(Math.abs(r * fx(M)), false)} (${motivo}). Saldo: ${reais(saldo(), false)}`, 'Operação encerrada (treino)'); telaOperar(); telaInicio(); marcas();
}
// Encerra no horário limite, mesmo que o mercado já tenha fechado.
function vencer(k) {
  const p = est.conta[k].pos, M = MERCADOS[k], d = D[k]; if (!p || !d.sinc || !d.velas.length) return;
  if (!p.ate && M.b3) p.ate = limite(M, d.velas, p.entrada_t);
  if (p.ate && Date.now() >= p.ate - 60000) encerrar(k, d.preco, M.b3 ? 'fim do pregão' : 'fim do prazo');
}
function abrir(lado, sinal) {
  const M = MERCADOS[at], d = D[at], c = est.conta[at]; if (c.pos || !d.sinc || !d.A || !M.aberto(Date.now())) return;
  const e = d.preco * (1 + lado * M.cfg.slippage_pct / 100), ds = sinal && lado * (e - sinal.stop), dq = sinal && lado * (sinal.alvo - e);
  if (sinal && !(ds > 0 && dq > 0)) return avisar('O preço já passou do stop ou do alvo deste sinal. Espere o próximo.');
  if (!fx(M)) return avisar('Ainda estou lendo a cotação do dólar. Tente de novo em instantes.'); if (saldo() <= 0) return avisar('O saldo do simulador acabou. Recomece em Seu resultado.');
  const p = planejar(d.preco, d.atr, saldo() / fx(M), { ...est.op, lado, ...(sinal ? { stop: ds / d.atr, alvo: dq / ds } : {}) }, M.cfg);
  c.pos = { lado, entrada: p.entrada, stop: p.stop, alvo: p.alvo, qtd: p.qtd, entrada_t: M.par ? Date.now() : d.dado, visto: Date.now(), contratos: p.contratos, ate: sinal ? sinal.ate : M.b3 ? limite(M, d.velas, Date.now()) : null, perda: p.perda, ganho: p.ganho };
  salvar(); avisar(`${lado > 0 ? 'Compra' : 'Venda'} simulada em ${n(p.entrada, M.casas)}`); telaOperar(); marcas(); scrollTo(0, 0);
}

// ---------- alertas e avisos ----------
let toastT, som;
const PIL = g => !g ? '' : g.fase === 'entrar' ? (g.op.lado > 0 ? '▲' : '▼') : g.fase === 'sair' ? '■' : '';
function luzes() { // atalhos para os mercados com hora de entrar ou de sair
  const q = Object.keys(MERCADOS).filter(k => !est.agente && !rodando(k) && PIL(D[k].seg)), chip = k => `<button class="pil ${D[k].seg.fase} ${D[k].seg.op.lado < 0 ? 'v' : ''}" data-k="${k}">${PIL(D[k].seg)} ${MERCADOS[k].nome}</button>`;
  por('#outros', q.filter(k => k !== at).map(chip).join('')); por('#agora', q.length ? q.map(chip).join('') : rodando() ? '<span class="s">Os robôs cuidam das entradas e saídas.</span>' : `<span class="s">${Object.values(D).every(d => d.seg) ? 'Nenhum sinal agora.' : 'Analisando os mercados…'}</span>`);
}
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
  vencer(k);
  vigiar(k);
  const bateu = est.alertas.filter(a => a.m === k && a.lado * (p - a.p) >= 0);
  if (bateu.length) { est.alertas = est.alertas.filter(a => !bateu.includes(a)); salvar(); avisar(`${M.nome} chegou a ${n(bateu[0].p, M.casas)}`); telaAlertas(); }
  if (document.body.dataset.aba === 'auto' && est.auto && Date.now() - (tique.a || 0) > 1000) { tique.a = Date.now(); telaAuto(); }
  if (k === at) { telaTopo(); telaIndicacao(); atualizarVela(); telaPosicao(); if (!c.pos) telaPlano(); }
  if (est.conta[k].pos && document.body.dataset.aba !== 'inicio') telaResultado();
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
    d.ent = entrada(M, A, est.modo === 'fixo' ? null : ad[k]?.escolha, X); d.X = X; anotarAuto(k); vigiar(k); telaAuto();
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
  <p class="s" style="margin:12px 0 0">Descreve o que o preço já fez. Não prevê o que ele vai fazer.${at === 'ouro' ? ' Ouro pelo token PAXG, em dólar digital por onça.' : at === 'brl' ? ' Dólar digital em reais (USDT/BRL), 24 horas. Difere um pouco do dólar comercial.' : at === 'eur' ? ' Preço do euro em USDT (dólar digital) na Binance, que pode diferir um pouco do Forex das corretoras.' : at === 'ind' ? ' Usa o Ibovespa com atraso (Yahoo Finance), sem volume. O mini índice real negocia alguns pontos diferente.' : at === 'dol' ? ' Usa o dólar digital em reais (USDT/BRL) ao vivo. O mini dólar real negocia em nível um pouco diferente.' : ''}</p>`);
}
const variacao = k => { const v = D[k].velas, M = MERCADOS[k]; if (!v.length) return { x: D[k].var24 || 0, v: [] }; let i = Math.max(0, v.length - 96); if (M.b3) { i = v.length - 1; const h = diaDe(v[i][0]); while (i > 0 && diaDe(v[i][0]) === h) i--; } return { x: 100 * (D[k].preco / v[i][4] - 1), v: v.slice(i).map(q => q[4]) }; };
function telaInicio() {
  if (document.body.dataset.aba !== 'inicio') return;
  const h = new Date().getHours(), T = est.agente ? contaAg() || { ops: [], aberto: 0, saldo: est.agente.capital } : est.auto && contaTeste(), feitas = T ? T.ops : opsTodas(), t = totais(feitas), ab = T ? T.aberto : emAberto(), hoje = totais(feitas.filter(o => o.saida_t >= new Date().setHours(0, 0, 0, 0))), sd = (T ? T.saldo : saldo()) + ab, c = (r, v) => `<div><span class="s">${r}</span><b class="${cor(+v.toFixed(2))}">${reais(v)}</b></div>`;
  por('#saudacao', `${h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}${est.nome ? ', ' + esc(est.nome) : ''}`);
  por('#resumo', `<span class="s">${T ? (est.agente ? `Robô ${perfil().nome}` : 'Saldo do automático') : 'Saldo do simulador'}</span><div class="gde">${reais(sd, false)}</div><div class="sal">${c('Ganhos', t.g)}${c('Perdas', t.p)}${c('Resultado', t.g + t.p)}</div><div class="sal">${c('Hoje', hoje.g + hoje.p)}${c('Em aberto', ab)}<div><span class="s">Operações</span><b>${t.n}</b></div></div>`);
  luzes(); telaAuto(); telaAgente(); por('#lista', listaMercados());
}
const totais = ops => ({ g: ops.reduce((a, o) => a + Math.max(0, o.resultado), 0), p: ops.reduce((a, o) => a + Math.min(0, o.resultado), 0), n: ops.length });
const linhaMercado = k => { const M = MERCADOS[k], d = D[k], g = d.seg, p = est.conta[k].pos, au = rodando(k), oa = au && opDoAuto(k, g?.op), viva = oa && !oa.fim; const lv = viva ? oa.lado : 0;
  if (!d.preco) return `<button class="mer" data-k="${k}"><b>${M.nome}</b><span></span><span class="s dir">${d.erro ? 'Sem conexão' : 'Carregando…'}</span></button>`;
  const { x, v } = variacao(k), hi = Math.max(...v), lo = Math.min(...v), pts = v.map((y, i) => `${(i / Math.max(1, v.length - 1) * 70 + 1).toFixed(1)} ${(31 - (y - lo) / (hi - lo || 1) * 28).toFixed(1)}`).join('L'), L = g?.op?.lado;
  const tx = !M.aberto(Date.now()) ? 'Fechado' : est.agente && !au ? 'Fora do agente' : !g && !(au && est.auto?.modo === 'rapido') ? 'Analisando…' : au ? (viva ? (lv > 0 ? '▲ Comprado' : '▼ Vendido') : 'Aguardando sinal') : g.fase === 'entrar' ? (L > 0 ? '▲ Compre agora' : '▼ Venda agora') : g.fase === 'segurar' ? '● Segure' : g.fase === 'sair' ? '■ Saia agora' : 'Aguarde';
  return `<button class="mer" data-k="${k}"><span><b>${M.nome}</b><br><span class="pil ${au ? (viva ? 'entrar' : '') : g?.fase || ''} ${(au ? lv : L) < 0 ? 'v' : ''}">${tx}</span>${viva ? `<br><span class="s">${est.agente ? 'Agente' : 'Automático'}: <span class="${cor(oa.resultado)}">${reais(oa.resultado)}</span></span>` : ''}${p ? `<br><span class="s">Sua ${p.lado > 0 ? 'compra' : 'venda'}: <span class="${cor(aberto(k))}">${reais(aberto(k))}</span></span>` : ''}</span>${v.length ? `<svg viewBox="0 0 72 34" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts}" fill="none" stroke="${x < 0 ? '#f0616d' : '#00b894'}" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>` : '<span></span>'}<span class="dir"><b>${n(d.preco, M.casas)}</b><br><span class="${cor(x)}">${sg(x)}%</span></span></button>`; };
const listaMercados = () => GRUPOS.map(([t, ks]) => `<h3 class="gru">${t}</h3>${ks.map(linhaMercado).join('')}`).join('');
let demo = null;
function painelRapido(k) { const o = prontoRapido(est.auto) && opDoAuto(k); return o ? { fase: 'segurar', op: o } : { fase: 'aguardar' }; }
function painelAgente(k) {
  const M = MERCADOS[k]; if (!AGENTE.includes(k)) return '<div class="ent"><div class="ver">◆ FORA DO AGENTE</div><div>O agente não opera este mercado: falta histórico diário e o preço chega atrasado ou é aproximado.</div></div>';
  const c = contaAg(); if (!c) return '<div class="ent"><div class="ver">Calculando…</div></div>'; const o = c.abertas.find(x => x.k === k), x = c.analise[k], f = v => n(v, M.casas);
  return o ? `<div class="ent ${o.lado > 0 ? 'cpr' : 'vnd'}"><div class="ver">${o.lado > 0 ? '▲ COMPRADO' : '▼ VENDIDO'}</div><div>O robô ${perfil().nome} entrou em ${hora(o.t)} e vai sair sozinho. Agora: <b>${reais(o.resultado)}</b></div></div><div class="nv"><div><span class="s">Entrada</span><b>${f(o.entrada)}</b></div><div><span class="s">Sai se chegar a</span><b class="down">${f(o.stopAgora)}</b></div></div>`
    : `<div class="ent"><div class="ver">◆ AGUARDE</div><div>${leituraDe(k, x)} Próxima decisão: <b>${hora(proxDecisao()).slice(-5)}</b>.</div></div>`;
}
function telaSinal() { // painel fixo, igual em todas as abas
  const d = D[at], M = MERCADOS[at], f = v => n(v, M.casas), hm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), rap = !demo && est.auto?.modo === 'rapido' && rodando(at), g = demo || (rap ? painelRapido(at) : d.seg), b = $('#treinar');
  if (est.agente && !demo) { b.hidden = $('#exemplo').hidden = true; $('#semSinal').hidden = false; return por('#sinal', painelAgente(at)); }
  if (!g) { b.hidden = true; return por('#sinal', '<div class="ent"><div class="ver">Calculando…</div></div>'); }
  const { fase, op } = g, L = op?.lado, agora = Date.now(), pos = est.conta[at].pos;
  const niveis3 = () => `<div class="nv"><div><span class="s">Entrada</span><b>${f(op.entrada)}</b></div><div><span class="s">Stop (perda)</span><b class="down">${f(op.stop)}</b></div><div><span class="s">Alvo (ganho)</span><b class="up">${semAlvo(op) ? 'Sem alvo' : f(op.alvo)}</b></div></div><div class="regra"><b>Quando sair:</b> no stop${semAlvo(op) ? '' : ', no alvo'} ou às ${hm(op.ate)}${diaDe(op.ate) !== diaDe(op.t) ? ' de ' + hora(op.ate).slice(0, 5) : ''}, o que vier primeiro.</div>`;
  let h; const auto = !demo && rodando(at), oa = auto && fase !== 'aguardar' && opDoAuto(at, op);
  if (oa && !oa.fim) h = `<div class="ent ${L > 0 ? 'cpr' : 'vnd'}"><div class="ver">${L > 0 ? '▲ COMPRADO' : '▼ VENDIDO'}</div><div>O automático entrou às ${hm(op.t)} e vai sair sozinho. Agora: <b>${reais(oa.resultado)}</b></div></div>${niveis3()}`;
  else if (oa) h = `<div class="ent seg2"><div class="ver">■ JÁ SAIU</div><div>O automático encerrou a ${L > 0 ? 'compra' : 'venda'} às ${hm(oa.fim)}: <b>${reais(oa.resultado)}</b></div></div>`;
  else if (auto && fase !== 'aguardar') h = `<div class="ent"><div class="ver">◆ AGUARDE</div><div>${op.t < est.auto.inicio ? `O sinal das ${hm(op.t)} é de antes de ligar o automático.` : `O automático não entrou neste sinal: ${recusaDoAuto(at, op)}.`} Ele entra sozinho no próximo.</div></div>`;
  else if (fase === 'entrar') h = `<div class="ent ${L > 0 ? 'cpr' : 'vnd'}"><div class="ver">${L > 0 ? '▲ COMPRE AGORA' : '▼ VENDA AGORA'}</div><div>Sinal das ${hm(op.t)}, vale até ${hm(op.t + VALIDADE(M))}</div></div>${niveis3()}`;
  else if (fase === 'segurar') { const r = 100 * L * (d.preco / op.entrada - 1); h = `<div class="ent seg2"><div class="ver">● SEGURE A ${L > 0 ? 'COMPRA' : 'VENDA'}</div><div>Sinal das ${hm(op.t)}, agora em <b>${sg(r)}%</b>. Se não entrou, não entre mais: espere o próximo.</div></div>${niveis3()}`; }
  else if (fase === 'sair') h = `<div class="ent sai"><div class="ver">■ SAIA AGORA</div><div>${op.motivo === 'stop' ? `O preço bateu no stop (${f(op.stop)}). Saia para a perda não aumentar.` : op.motivo === 'alvo' ? `O preço chegou ao alvo (${f(op.alvo)}). Hora de realizar o ganho.` : `Encerre a ${L > 0 ? 'compra' : 'venda'} até ${hm(op.ate)}: acabou o prazo da operação.`}</div></div>`;
  else if (rap) h = `<div class="ent"><div class="ver">◆ AGUARDE</div><div>${!prontoRapido(est.auto) ? 'Lendo os preços de 5 minutos…' : M.aberto(agora) && M.entrar(agora) ? `Sem entrada agora. Próxima análise: <b>${hm(Math.ceil(agora / M5) * M5)}</b>. O automático entra sozinho.` : 'Fora do horário de entrada deste mercado.'}</div></div>`;
  else {
    const p = proximaAnalise(M, agora), min = p && Math.ceil((p - agora) / 60000), ps = d.ent.passado.filter(o => o.t > agora - 30 * 86400000).length;
    const hs = [...Array(24).keys()].map(x => x * HORA).filter(M.entrar), jan = hs.length < 24 ? ` Entradas só das ${hm(hs[0])} às ${hm(hs[hs.length-1])}.` : '';
    h = `<div class="ent"><div class="ver">◆ AGUARDE</div><div>${auto ? 'Sem sinal agora. O automático entra sozinho quando aparecer.' : 'Não entre agora.'}${p ? ` Próxima análise: <b>${min < 720 ? `${hm(p)}, em ${min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + min % 60 + ' min'}` : hora(p)}</b>.` : ''}${jan}<br>Este mercado deu ${ps} ${ps === 1 ? 'sinal' : 'sinais'} nos últimos 30 dias.</div></div>`;
  }
  por('#sinal', (demo ? '<div class="aviso">EXEMPLO: não é um sinal real</div>' : '') + h + (!M.par && fase !== 'aguardar' ? '<div class="regra">⚠ Preço atrasado: a hora exata pode já ter passado. Só para estudo.</div>' : ''));
  b.hidden = !!demo || auto || fase !== 'entrar' || !!pos; b.textContent = `Entrar nesta ${L > 0 ? 'compra' : 'venda'} com dinheiro fictício`; $('#exemplo').hidden = !!demo || auto || fase !== 'aguardar';
  $('#semSinal').hidden = fase === 'entrar';
}
// Atualiza a fase do sinal e avisa quando for hora de entrar ou de sair.
function vigiar(k) {
  const d = D[k], M = MERCADOS[k]; if (!d.ent) return; const { fase, op } = d.seg = seguir(M, d.ent, d.velas, Date.now());
  const toca = !est.agente && !rodando(k) && (est.sino[k] ?? !M.extra); // com o automático ligado, quem avisa é ele
  if (fase === 'entrar' && est.visto[k] !== op.t) { est.visto[k] = op.t; salvar(); if (toca) avisar(`${op.lado > 0 ? '▲ COMPRE' : '▼ VENDA'} ${M.nome} agora. Entrada ${n(op.entrada, M.casas)}, stop ${n(op.stop, M.casas)}, ${semAlvo(op) ? `sair até ${hora(op.ate).slice(-5)}` : `alvo ${n(op.alvo, M.casas)}`}`, 'Hora de entrar (treino)'); }
  if (fase === 'sair' && est.saiu[k] !== op.t) { est.saiu[k] = op.t; salvar(); if (toca) avisar(`■ SAIA ${op.lado > 0 ? 'da compra' : 'da venda'} de ${M.nome}: ${op.motivo === 'stop' ? 'bateu no stop' : op.motivo === 'alvo' ? 'chegou ao alvo' : 'acabou o prazo'}`, 'Hora de sair (treino)'); }
  luzes(); telaInicio(); if (est.auto) telaAuto(); if (k === at) telaSinal();
}
function telaIndicacao() {
  const d = D[at], M = MERCADOS[at], x = d.ind, en = d.ent; if (!en) return;
  const f = v => n(v, M.casas), fg = v => n(v, M.casasG), ab = M.aberto(Date.now()), cone = cal[at]?.[4] ? cal[at] : null;
  const fixo = est.modo === 'fixo' || !ad[at], c = fixo ? rk[at]?.find(r => r.id === M.alerta.id && r.saida === M.alerta.saida && r.tf === '1h')?.total : en.c, w = ad[at]?.teste, a = x.itens.filter(i => i[1] > 0).length, b = x.itens.filter(i => i[1] < 0).length;
  const risco = est.robo[at].bloqueios.find(q => q[0] <= Date.now() + HORA && Date.now() <= q[1]);
  por('#indicacao', `${risco ? `<div class="aviso" style="margin:10px 0 0">⚠ Cuidado: ${esc(risco[2])}. O preço pode dar saltos.</div>` : ''}
  <div class="fx"><b>Para que lado pende:</b> ${a > b + 1 ? 'compra' : b > a + 1 ? 'venda' : 'indefinido'} (${a} ferramentas para compra, ${b} para venda)${cone && ab ? `<br><b>Projeção:</b> próximas 4 horas entre ${fg(x.preco + cone[4].lo * x.atr)} e ${fg(x.preco + cone[4].hi * x.atr)}; ${M.b3 ? 'um pregão' : '24 horas'} entre ${fg(x.preco + cone[24].lo * x.atr)} e ${fg(x.preco + cone[24].hi * x.atr)}. Acertou a faixa em cerca de ${Math.round(Math.min(cone[4].cobertura, cone[24].cobertura) / 10)} de cada 10 vezes.` : ''}</div>
  <div class="fx">${fixo ? `<b>Gatilho fixo:</b> ${nomeDe(M.alerta.id)}.` : `<b>Mercado agora:</b> ${SITUACOES[en.sit]}.<br><b>Melhor estratégia nessa situação:</b> ${en.c ? nomeDe(en.c.id) + '.' : 'nenhuma deu resultado positivo, então o app não indica entrada.'}`}${c ? ` No histórico, em ${n(c.n)} sinais, ${n(c.acerto)}% deram lucro e a média foi ${sg(100 * c.r, 1)}% do valor arriscado, com custos.${fixo ? '' : ` É a melhor entre ${at === 'ind' ? 23 : 24} estratégias, então esse número costuma ser otimista.`}` : ''}</div>
  ${w ? `<div class="fx"><b>Teste da troca automática,</b> mês a mês desde ${new Date(ad[at].desde).toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric', timeZone: 'UTC' })}, só com dados do passado:<br>Melhor do momento: ${w.situacao.n ? `<b class="${cor(w.situacao.r)}">${sg(100 * w.situacao.r, 1)}%</b> por operação` : '<b>não operou</b>, por falta de estratégia positiva'} · Gatilho fixo: <b class="${cor(w.fixo.r)}">${sg(100 * w.fixo.r, 1)}%</b><br><span class="s">Em % do valor arriscado, com custos.${M.extra ? '' : ' O fixo leva vantagem, porque foi escolhido já conhecendo parte desse período.'}</span></div>` : ''}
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
  const d = D[at], M = MERCADOS[at], sd = saldo() / (fx(M) || 1); if (!d.A || !fx(M) || sd <= 0) return por('#plano', '');
  const [a, b] = [1, -1].map(lado => planejar(d.preco, d.atr, saldo() / fx(M), { ...est.op, lado }, M.cfg)), f = x => n(x, M.casas);
  por('#plano', `<div class="kp">${kp('Se der errado', din(a.perda, M), '', 'down')}${kp('Se der certo', din(a.ganho, M), '', 'up')}</div><div class="s" style="margin-top:8px">Compra: stop ${f(a.stop)}, alvo ${f(a.alvo)}<br>Venda: stop ${f(b.stop)}, alvo ${f(b.alvo)}<br>${a.contratos ? `Tamanho: ${a.contratos} minicontrato${a.contratos > 1 ? 's' : ''}${-a.perda > sd * est.op.risco / 100 * 1.05 ? `. ⚠ O mínimo de 1 contrato arrisca ${n(-100 * a.perda / sd, 1)}% do saldo, acima do escolhido` : ''}` : `Tamanho: ${reais(a.qtd * a.entrada * fx(M), false)}`}${a.limitada ? ' (limitado pelo saldo)' : ''}, custos incluídos</div>`);
}
function telaPosicao() {
  const c = est.conta[at], p = c.pos, M = MERCADOS[at], d = D[at]; $('#ficha').hidden = !!p; $('#enc').hidden = !p; if (!p) return por('#posicao', '');
  const r = resultado(p, d.preco, M.cfg, true), q = Math.max(0, Math.min(100, 100 * (d.preco - p.stop) / ((semAlvo(p) ? 2 * p.entrada - p.stop : p.alvo) - p.stop)));
  por('#posicao', `<div class="pos"><div class="s">${p.lado > 0 ? '▲ Compra' : '▼ Venda'} em ${n(p.entrada, M.casas)}, desde ${hora(p.entrada_t)}${p.ate ? `, sai sozinha até ${hora(p.ate).slice(-5)}` : ''}${p.contratos ? ` · ${p.contratos} contrato${p.contratos > 1 ? 's' : ''}` : ''}</div><div class="gr ${cor(r)}">${din(r, M)}</div>
  <div class="trilho"><i style="left:${q.toFixed(1)}%"></i></div><div class="linha s"><span>Stop ${n(p.stop, M.casas)}<br>${din(p.perda, M)}</span><span style="text-align:right">${semAlvo(p) ? 'Sem alvo<br>sai no horário' : `Alvo ${n(p.alvo, M.casas)}<br>${din(p.ganho, M)}`}</span></div><div class="s">O resultado já desconta os custos de entrada e saída.</div></div>`);
}
function curva(pontos, cap) {
  if (pontos.length < 2) return ''; const W = 340, H = 110, R = 52, ys = pontos, hi = Math.max(...ys, cap), lo = Math.min(...ys, cap), f = (hi - lo) * .08 || 1, X = i => i / (ys.length - 1) * (W - R), Y = y => 6 + (hi + f - y) / (hi - lo + 2 * f) * (H - 12), u = ys[ys.length-1], perto = Math.abs(Y(u) - Y(cap)) < 13;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do saldo, de ${n(ys[0])} a ${n(u)}"><line x1="0" x2="${W - R}" y1="${Y(cap)}" y2="${Y(cap)}" stroke="#3a465a"/>${perto ? '' : `<text x="${W - R + 7}" y="${Y(cap) + 4}">${n(cap)}</text>`}<path d="${ys.map((y, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1)).join('')}" fill="none" stroke="#338ced" stroke-width="2"/><circle cx="${X(ys.length - 1)}" cy="${Y(u)}" r="4" fill="#338ced"/><text x="${W - R + 7}" y="${Y(u) + 4}" style="fill:#eef2f7">${n(u)}</text></svg>`;
}
const lista = (ops, c) => ops.slice(-12).reverse().map(o => `<div class="it"><span>${o.lado > 0 ? '▲ Compra' : '▼ Venda'} ${n(o.entrada, c)} → ${n(o.saida, c)}<br><span class="s">${hora(o.entrada_t)} a ${hora(o.saida_t)} · ${esc(o.motivo)}</span></span><b class="${cor(o.resultado)}">${sg(o.resultado)}</b></div>`).join('');
const PERIODOS = { hoje: ['Hoje', () => new Date().setHours(0, 0, 0, 0)], sem: ['7 dias', () => Date.now() - 7 * 86400000], mes: ['30 dias', () => Date.now() - 30 * 86400000], tudo: ['Tudo', () => 0] };
let periodo = 'tudo', quantas = 20;
const linhasExtrato = ops => [...ops].reverse().map(o => `<div class="it"><span>${o.lado > 0 ? '▲ Compra' : '▼ Venda'} · ${MERCADOS[o.k].nome}<br><span class="s">${n(o.entrada, MERCADOS[o.k].casas)} → ${n(o.saida, MERCADOS[o.k].casas)} · ${esc(o.motivo === 'tempo' ? 'horário' : o.motivo)}<br>${hora(o.entrada_t)} a ${hora(o.saida_t)}</span></span><span><b class="${cor(o.resultado)}">${reais(o.resultado)}</b><br><span class="s">Saldo ${n(o.saldo, 2)}</span></span></div>`).join('');
const porMercado = (ops, ks = Object.keys(MERCADOS).filter(k => ops.some(o => o.k === k))) => ks.map(k => { const q = totais(ops.filter(o => o.k === k)); return `<div class="it"><span>${MERCADOS[k].nome}<br><span class="s">${q.n} ${q.n === 1 ? 'operação' : 'operações'}</span></span><b class="${cor(q.g + q.p)}">${reais(q.g + q.p)}</b></div>`; }).join('');

// ---------- teste automático ----------
const DIA = 86400000, QUAIS = { todos: ['Todos os 15 mercados', Object.keys(MERCADOS)], b3: ['Só B3', GRUPOS[0][1]], cri: ['Só criptomoedas', GRUPOS[1][1]], moe: ['Só moedas e ouro', GRUPOS[2][1]] };
function sinaisDe(k, modo) { // sinais do mercado no modo escolhido (com memória, porque o cálculo é pesado)
  const d = D[k]; if (!d.A) return null; if (modo === (est.modo === 'fixo' ? 'fixo' : 'auto')) return d.ent;
  if (d.outro?.id !== d.id + modo) d.outro = { id: d.id + modo, en: entrada(MERCADOS[k], d.A, modo === 'fixo' ? null : ad[k]?.escolha, d.X) }; return d.outro.en;
}
const bruto = (k, o) => ({ k, t: o.t, fim: o.fim || null, lado: o.lado, entrada: o.entrada, stop: o.stop, alvo: o.alvo, saida: o.saida ?? null, liquida: o.r !== undefined, motivo: o.motivo, fx: fx(MERCADOS[k]) });
const cabeNoTeste = (T, o, k) => o.t >= T.inicio && o.t < T.fim && !T.ops.some(x => x.k === k && o.t < x.fim);
function anotarAuto(k) { // guarda as operações já encerradas, inclusive as de quando o app estava fechado
  const T = est.auto; if (!T || T.modo === 'rapido' || T.parado || !T.mercados.includes(k) || !cambio()) return; const en = sinaisDe(k, T.modo); if (!en) return;
  const novas = en.passado.filter(o => o.motivo !== 'aberta' && cabeNoTeste(T, o, k)).map(o => bruto(k, o)); if (novas.length) { T.ops.push(...novas); salvar(); }
}
function vivasAuto(T) { // em andamento agora
  return T.parado ? [] : T.mercados.flatMap(k => { const en = sinaisDe(k, T.modo); if (!en || !cambio()) return []; const { op } = seguir(MERCADOS[k], en, D[k].velas, Date.now()); if (!op || op.r !== undefined || !cabeNoTeste(T, op, k)) return [];
    const x = bruto(k, op); if (x.fim && x.saida == null) x.saida = D[k].preco; return [x]; });
}
// ---------- modo rápido (velas de 5 minutos) ----------
const RAP = { v: {}, ops: {}, inicio: 0, lido: 0, lendo: false, erro: null, memo: null };
async function lerRapido() { // lê sempre desde o mesmo ponto, para nunca mudar uma decisão já tomada
  const T = est.auto; if (T?.modo !== 'rapido' || T.parado || RAP.lendo) return; RAP.lendo = true;
  try {
    if (RAP.inicio !== T.inicio) { RAP.v = {}; RAP.ops = {}; RAP.inicio = T.inicio; }
    const de = Math.floor(T.inicio / M5) * M5 - 600 * M5, pares = new Map();
    await Promise.all(T.mercados.map(async k => {
      const M = MERCADOS[k], u = RAP.v[k]?.length ? RAP.v[k][RAP.v[k].length-1][0] : de, q = M.par + u + (M.escala || 1); if (!pares.has(q)) pares.set(q, paginas(M, u, M5, '5m'));
      const m = new Map((RAP.v[k] || []).map(v => [v[0], v])); for (const v of await pares.get(q)) m.set(v[0], v);
      const v = [...m.values()].sort((a, b) => a[0] - b[0]); if (T !== est.auto) return; RAP.v[k] = v; D[k].preco = v[v.length-1][4];
      RAP.ops[k] = operarRapido(M, v, REGRA_RAPIDA(k), { desde: T.inicio, folga: FOLGA_RAPIDA }).filter(o => o.t < T.fim);
    }));
    RAP.lido = Date.now(); RAP.erro = null;
  } catch (e) { console.error(e); RAP.erro = e; }
  RAP.lendo = false; RAP.memo = null; telaInicio(); telaAuto(); telaSinal();
}
const prontoRapido = T => T.parado || (RAP.inicio === T.inicio && RAP.lido > 0 && T.mercados.every(k => RAP.ops[k]));
function vivasRapido(T) {
  if (T.parado || !prontoRapido(T) || !cambio()) return []; if (!T.cambio) { T.cambio = cambio(); salvar(); } const agora = Date.now();
  return T.mercados.flatMap(k => RAP.ops[k].map(o => ({ ...o, k, fim: o.fim && Math.min(o.fim, agora), liquida: true, fx: MERCADOS[k].moeda === 'R$' ? 1 : T.cambio })));
}
const contaTeste = () => { const T = est.auto; if (T.modo !== 'rapido') return contaNormal(); if (RAP.memo?.T === T && Date.now() - RAP.memo.em < 1000) return RAP.memo.c; const c = contaAuto([...T.ops, ...vivasRapido(T)], T, k => D[k].preco); RAP.memo = { T, em: Date.now(), c }; return c; };
const contaNormal = () => contaAuto([...est.auto.ops, ...vivasAuto(est.auto)], est.auto, k => D[k].preco);
const opAuto = { cap: 10000, risco: 1, dias: 30, quais: 'todos', modo: null };
const modoAuto = () => opAuto.modo || (est.modo === 'fixo' ? 'fixo' : 'auto');
const rodando = k => { if (est.agente) return !k || AGENTE.includes(k); const T = est.auto; return !!T && !T.parado && Date.now() < T.fim && (T.modo === 'rapido' || T.modo === (est.modo === 'fixo' ? 'fixo' : 'auto')) && (!k || T.mercados.includes(k)); };
const recusaDoAuto = (k, op) => contaTeste().recusas.find(o => o.k === k && o.t === op.t)?.porque || 'sem saldo livre';
function opDoAuto(k, op) { if (est.agente) return contaAg()?.abertas.find(o => o.k === k) || null; if (est.auto.modo === 'rapido') { const c = contaTeste(); return c.abertas.find(o => o.k === k) || c.ops.findLast(o => o.k === k && Date.now() - o.fim < 2 * M5) || null; }
  if (!op) return null; const c = contaTeste(); return c.abertas.find(o => o.k === k && o.t === op.t) || c.ops.find(o => o.k === k && o.t === op.t) || null; }
const avisoRapido = () => { const h = rapHist?.teste; return h ? `<div class="aviso">⚠ <b>No teste com 40 dias de preços reais, este modo perdeu ${n(-h.retorno_pct, 0)}% do saldo.</b> Ele acertou ${n(h.acerto_pct)}% das operações. O ganho de cada entrada curta é pequeno e o custo leva quase tudo. Use só para aprender.</div>` : ''; };
// Cada mercado numa conta só dele, com os mesmos sinais: sem disputar as 3 vagas da conta principal.
function umPorUm(T) {
  const todos = [...T.ops, ...vivasRapido(T)], agora = Date.now(); if (!prontoRapido(T)) return '';
  const l = T.mercados.map(k => { const c = contaAuto(todos.filter(o => o.k === k), T, x => D[x].preco); return { k, c, x: c.saldo + c.aberto - T.capital, g: c.ops.filter(o => o.resultado > 0).length }; }).sort((a, b) => b.x - a.x);
  return `<h3>Mercados, um por um</h3><p class="s">Cada mercado avaliado sozinho, com ${reais(T.capital, false)} só para ele. Por isso a soma não bate com o saldo acima, em que todos dividem uma conta com no máximo 3 operações abertas.</p>${l.map(({ k, c, x, g }) => { const M = MERCADOS[k], a = c.abertas[0], h = rapHist?.mercados?.[k];
    return `<div class="it"><span><b>${M.nome}</b> · ${T.parado ? 'encerrado' : a ? (a.lado > 0 ? '▲ comprado' : '▼ vendido') : !M.aberto(agora) ? 'mercado fechado' : !M.entrar(agora) ? 'fora do horário' : 'aguardando sinal'}<br><span class="s">${c.ops.length ? `${c.ops.length} ${c.ops.length > 1 ? 'operações' : 'operação'}, ${g} com lucro` : 'Nenhuma operação ainda'}${h ? `<br>No teste de 40 dias: ${sg(h.teste, 1)}%` : ''}</span></span><b class="${cor(+x.toFixed(2))}">${reais(x)}</b></div>`; }).join('')}${T.mercados.length > 1 ? '<p class="s">O mini índice não entra: o preço dele chega atrasado demais para operar em 5 minutos.</p>' : ''}`;
}
let rapHist = null, antesAuto = null;
function telaAuto() {
  const aba = document.body.dataset.aba, T = est.auto; if (!T) { antesAuto = null; if (aba === 'inicio') por('#cartaoAuto', '<div class="ult"><span>Nenhum teste rodando<br><span class="s">O simulador entra e sai sozinho nos sinais.</span></span><b>›</b></div>'); if (aba === 'auto') telaPrevia(); $('#autoNovo').hidden = false; $('#autoRel').hidden = true; return; }
  const c = contaTeste(), res = c.saldo + c.aberto - T.capital, rapido = T.modo === 'rapido', prontos = rapido ? (prontoRapido(T) ? T.mercados.length : 0) : T.mercados.filter(k => D[k].A).length, tudo = T.parado || prontos === T.mercados.length, acabou = T.parado || (Date.now() >= T.fim && !c.abertas.length && tudo);
  if (tudo) { const id = o => o.k + o.t, ab = new Set(c.abertas.map(id)), fe = new Set(c.ops.map(id)); // avisa só o que acontece com o app aberto
    if (antesAuto) { for (const o of c.abertas) if (!antesAuto.ab.has(id(o))) avisar(`Automático ${o.lado > 0 ? 'comprou' : 'vendeu'} ${MERCADOS[o.k].nome} a ${n(o.entrada, MERCADOS[o.k].casas)}`, 'Entrou sozinho (fictício)'); for (const o of c.ops) if (antesAuto.ab.has(id(o)) && !antesAuto.fe.has(id(o))) avisar(`Automático saiu de ${MERCADOS[o.k].nome}: ${reais(o.resultado)}`, 'Saiu sozinho (fictício)'); }
    antesAuto = { ab, fe }; }
  const dias = Math.max(0, (Math.min(Date.now(), T.parado || T.fim) - T.inicio) / DIA), sit = acabou ? 'Encerrado' : !tudo ? `Atualizando ${prontos} de ${T.mercados.length} mercados…` : `Rodando há ${dias < 1 ? Math.floor(dias * 24) + ' h' : n(Math.floor(dias)) + (dias < 2 ? ' dia' : ' dias')}`;
  if (aba === 'inicio') por('#cartaoAuto', `<div class="ult"><span>${sit}<br><span class="s">${c.ops.length} encerradas, ${c.abertas.length} abertas</span></span><b class="${cor(+res.toFixed(2))}">${reais(res)}</b></div>`);
  if (aba !== 'auto') return; $('#autoNovo').hidden = true; $('#autoRel').hidden = false;
  const t = totais(c.ops), e = estatisticas(c.ops, T.capital), ate = T.fim - T.inicio > 3000 * DIA ? 'sem prazo' : `até ${hora(T.fim)}`;
  por('#autoTela', `<div class="s">${sit} · ${rapido ? 'Rápido, a cada 5 minutos' : T.modo === 'fixo' ? 'Gatilho fixo' : 'Melhor do momento'} · risco de ${n(T.risco, T.risco % 1 ? (T.risco * 10 % 1 ? 2 : 1) : 0)}% por operação<br>Começou ${hora(T.inicio)}, ${ate}</div>
  ${rapido ? avisoRapido() : ''}<div class="gde ${cor(+res.toFixed(2))}" style="margin-top:8px">${reais(res)}</div><div class="s">${sg(100 * res / T.capital)}% · saldo ${reais(c.saldo + c.aberto, false)}, começou com ${reais(T.capital, false)}</div>
  <div class="soma"><div><span>Total ganho</span><b class="up">${reais(t.g)}</b></div><div><span>Total perdido</span><b class="down">${reais(t.p)}</b></div><div><span>Em aberto</span><b class="${cor(+c.aberto.toFixed(2))}">${reais(c.aberto)}</b></div></div>
  <div class="kp">${kp('Operações', e.n)}${kp('Acertos', e.acerto == null ? '–' : n(e.acerto) + '%')}${kp('Maior queda', e.n ? n(c.queda, 1) + '%' : '–')}</div>${curva([T.capital, ...c.ops.map(o => o.saldo)], T.capital)}
  <p class="s">${!e.n ? `As operações aparecem aqui assim que surgir um sinal. ${rapido ? 'A análise é feita a cada 5 minutos.' : 'Pode levar algumas horas.'}` : e.n < 30 ? `Com menos de 30 operações, o resultado é principalmente sorte. Faltam ${30 - e.n}.` : 'Mesmo com mais de 30 operações, um período bom não garante o próximo.'}${c.puladas ? ` ${c.puladas} ${c.puladas > 1 ? 'sinais ficaram' : 'sinal ficou'} de fora, ${rapido ? 'pelos limites: 3 operações abertas, perda de 2% no dia ou saldo livre' : 'por falta de saldo livre ou por risco acima de 2% do saldo'}.` : ''}</p>
  ${c.abertas.length ? `<h3>Abertas agora</h3>${c.abertas.map(o => `<div class="it"><span>${o.lado > 0 ? '▲ Compra' : '▼ Venda'} · ${MERCADOS[o.k].nome}<br><span class="s">Entrou a ${n(o.entrada, MERCADOS[o.k].casas)}, ${hora(o.t)}<br>Stop ${n(o.stop, MERCADOS[o.k].casas)}${semAlvo(o) ? '' : `, alvo ${n(o.alvo, MERCADOS[o.k].casas)}`}</span></span><b class="${cor(o.resultado)}">${reais(o.resultado)}</b></div>`).join('')}` : ''}
  ${rapido ? umPorUm(T) : ''}${c.ops.length ? `${rapido ? '' : `<h3>Por mercado</h3>${porMercado(c.ops)}`}<h3>Extrato</h3>${linhasExtrato(c.ops.slice(-40))}` : ''}`);
  $('#autoParar').textContent = acabou ? 'Começar outro teste' : 'Encerrar o teste'; $('#autoParar').dataset.f = acabou ? 'novo' : 'parar';
}
// ---------- agente profissional ----------
const AGS = Object.fromEntries(Object.keys(PERFIS).map(p => [p, { g: {}, lido: 0, lendo: false }])); let AG = AGS.med, hist = null;
const opAg = { cap: 10000 }, perfil = () => PERFIS[est.perfil];
const inicioPrevia = p => Math.floor(Date.now() / PERFIS[p].ms) * PERFIS[p].ms - PERFIS[p].previa * DIA;
async function lerVelas(p) { // velas desde uma data fixa, para o robô não mudar de ideia sobre o passado; depois, só as novas
  const A = AGS[p], P = PERFIS[p], T = est.robos[p], ms = P.ms, virou = Math.floor(A.lido / ms) !== Math.floor(Date.now() / ms); if (A.lendo || (!virou && Date.now() - A.lido < (p === 'mod' ? 300000 : 60000))) return; A.lendo = true;
  try {
    const de = Math.floor((T?.inicio || inicioPrevia(p)) / ms) * ms - 900 * ms, g = {}, tem = A.de === de ? A.g : {};
    await Promise.all(AGENTE.map(async k => {
      const M = MERCADOS[k], u = tem[k]?.length ? tem[k][tem[k].length-1][0] : de, m = new Map((tem[k] || []).map(v => [v[0], v])); for (const v of await paginas(M, u, ms, P.vela)) m.set(v[0], v);
      g[k] = [...m.values()].sort((a, b) => a[0] - b[0]).filter(v => k !== 'eur' || (p === 'mod' ? new Date(v[0]).getUTCDay() !== 6 : M.aberto(v[0])));
    }));
    A.g = g; A.de = de; A.dec = null; A.lido = Date.now(); A.erro = null;
  } catch (e) { console.error(e); A.erro = e; }
  A.lendo = false; A.memo = null; novidades(p); if (p === est.perfil) { telaInicio(); telaSinal(); } telaAgente();
}
function lerRobos() { for (const p in PERFIS) if (est.robos[p]) lerVelas(p); }
function contaAgente(T, p) { // T: { inicio, capital, risco, fx }
  const A = AGS[p]; if (!A.lido || !cambio()) return null; const agora = Date.now(), s = [], analise = {}, px = k => D[k].preco || A.g[k][A.g[k].length-1][4];
  for (const k of AGENTE) { const x = A.dec?.[k + T.inicio] || ((A.dec = A.dec || {})[k + T.inicio] = decidir(k, A.g[k], true, T.inicio, PERFIS[p])); analise[k] = x;
    for (const o of x.sinais) { const id = o.k + o.id + o.t; if (T.fx && !T.fx[id]) T.fx[id] = fx(MERCADOS[k]); s.push({ ...o, fim: o.fim && Math.min(o.fim, agora), fx: T.fx?.[id] || fx(MERCADOS[k]) }); } }
  return { ...contaAuto(s, { capital: T.capital, risco: T.risco, pro: true }, px, agora), analise };
}
function contaAg(p = est.perfil) { const T = est.robos[p], A = AGS[p]; if (!T) return null; if (A.memo?.T === T && Date.now() - A.memo.em < 1000) return A.memo.c; const c = contaAgente(T, p); A.memo = { T, em: Date.now(), c }; return c; }
function novidades(p) { // avisa o que o robô fez desde a última vez
  const T = est.robos[p], c = T && contaAg(p); if (!c) return; const id = o => o.k + o.id + o.t, ab = c.abertas.map(id), fe = c.ops.map(id), v = T.vistos; T.vistos = { ab, fe }; salvar(); if (!v) return;
  const novo = c.abertas.filter(o => !v.ab.includes(id(o)) && !v.fe.includes(id(o))), saiu = c.ops.filter(o => !v.fe.includes(id(o))); if (!novo.length && !saiu.length) return;
  avisar(`${PERFIS[p].nome}: ${[...novo.map(o => `${o.lado > 0 ? 'comprou' : 'vendeu'} ${MERCADOS[o.k].nome} a ${n(o.entrada, MERCADOS[o.k].casas)}, stop ${n(o.stop, MERCADOS[o.k].casas)}`), ...saiu.map(o => `saiu de ${MERCADOS[o.k].nome} (${reais(o.resultado)})`)].slice(0, 4).join('; ')}`, 'O robô operou (fictício)');
}
const proxDecisao = () => Math.ceil(Date.now() / perfil().ms) * perfil().ms;
const recente = o => Date.now() - o.t < Math.min(perfil().ms, 4 * HORA) / 2; // ainda perto do preço de entrada
const vendaVetada = (k, x) => x.nota < 0 && CRIPTOS.has(k) && !perfil().vende;
function escolherPerfil(p) { est.perfil = p; est.agente = est.robos[p] || null; AG = AGS[p]; AG.erro = null; salvar(); lerVelas(p); telaInicio(); telaAgente(); telaSinal(); }
const placar = v => [v.filter(x => x > 0).length, v.filter(x => x < 0).length];
function leituraDe(k, x) { const [a, b] = placar(x.votos), p = a >= b ? 'compra' : 'venda', forte = Math.abs(x.nota) >= perfil().ent;
  return `Votos: ${a} de compra, ${b} de venda${15 - a - b ? ` e ${15 - a - b} neutro${15 - a - b > 1 ? 's' : ''}` : ''}. ${!forte ? 'Falta convicção para entrar.' : vendaVetada(k, x) ? 'A tendência é de queda, e este robô não vende criptomoeda.' : `Já dá para entrar na ${p}, se continuar assim até a decisão.`}`; }
const motivoEntrada = o => `${o.favor} de ${N_VOTOS} ferramentas a favor`;
function telaAgente() {
  const aba = document.body.dataset.aba; if (aba !== 'agente' && aba !== 'inicio') return; const T = est.agente; if ((aba === 'agente' || T) && !AG.erro) lerVelas(est.perfil);
  const c = T && contaAg(), res = c && c.saldo + c.aberto - T.capital;
  const linha = p => { const t = est.robos[p], q = t && contaAg(p), y = q && q.saldo + q.aberto - t.capital; return `<button class="rob" data-perfil="${p}" aria-pressed="${p === est.perfil}"><span><b>${PERFIS[p].nome}</b><br><span class="s">${!t ? 'Desligado' : !q ? 'Atualizando…' : `${q.abertas.length} abertas, ${q.ops.length} encerradas`}</span></span><b class="${q ? cor(+y.toFixed(2)) : ''}">${q ? reais(y) : '›'}</b></button>`; };
  if (aba === 'inicio') return por('#cartaoAgente', Object.keys(PERFIS).map(linha).join(''));
  const P = perfil(), h = hist?.[est.perfil]; $$('#agPerfil button').forEach(b => b.setAttribute('aria-pressed', b.dataset.perfil === est.perfil));
  por('#agRitmo', `Decide <b>${P.ritmo}</b>, com risco de ${n(P.risco, P.risco === .25 ? 2 : 1)}% por operação.${h ? ` No teste (${h.per[1]}): <b class="${cor(h.teste.retorno_pct)}">${sg(h.teste.retorno_pct, 1)}%</b>, com cerca de ${h.teste.operacoes / h.teste.meses > 90 ? `${n(h.teste.operacoes / h.teste.meses / 30.4)} operações por dia` : `${n(h.teste.operacoes / h.teste.meses)} operações por mês`}.` : ''}`);
  $('#agNovo').hidden = !!T; $('#agRel').hidden = !T;
  if (!T) {
    if (h) por('#agHist', `<div class="aviso">⚠ ${h.teste.retorno_pct > 1 ? '<b>Ganhou pouco no teste, e isso não garante nada.</b>' : h.teste.retorno_pct > -1 ? '<b>Ficou no zero a zero no teste.</b>' : '<b>Perdeu dinheiro no teste.</b>'} De ${h.per[1]}: ${sg(h.teste.retorno_pct, 1)}%, e chegou a cair ${n(h.teste.queda_max_pct)}% no caminho. Use para aprender.</div>${curva(h.teste.curva.map(x => x[1] / 10), CAPITAL)}<div class="kp">${kp(h.per[0], sg(h.ajuste.retorno_pct, 1) + '%')}${kp(h.per[1], sg(h.teste.retorno_pct, 1) + '%', '', cor(h.teste.retorno_pct))}${kp('Acertos', n(h.teste.acerto_pct) + '%')}${kp('Duração média', h.teste.horas > 48 ? n(h.teste.horas / 24) + ' dias' : n(h.teste.horas, 1) + ' h')}</div>`);
    const q = contaAgente({ inicio: inicioPrevia(est.perfil), capital: opAg.cap, risco: P.risco }, est.perfil); if (!q) return por('#agPrevia', `<div class="s">${AG.erro ? 'Não consegui ler os preços. Tente de novo em instantes.' : 'Calculando…'}</div>`);
    const x = q.saldo + q.aberto - opAg.cap; return por('#agPrevia', `<div class="s">Se estivesse ligado há ${P.previa} dias</div><div class="gde ${cor(+x.toFixed(2))}">${reais(x)}</div><div class="s">${sg(100 * x / opAg.cap)}%, com ${q.ops.length} operações encerradas e ${q.abertas.length} abertas. Custos incluídos. É pouco tempo: o histórico acima pesa mais.</div>`);
  }
  if (!c) return por('#agTela', `<p class="s">${AG.erro ? 'Sem conexão com os preços. Tente de novo em instantes.' : 'Atualizando…'}</p>`);
  const t = totais(c.ops), e = estatisticas(c.ops, T.capital), N = c.abertas.length, risco = c.abertas.reduce((a, o) => a + Math.max(0, o.lado * ((D[o.k].preco || o.entrada) - o.stopAgora)) * o.qtd * o.fx, 0), compra = c.abertas.filter(o => o.lado > 0).length, prox = proxDecisao();
  const ev = (infos.agenda || []).filter(x => x.impacto === 'alto' && x.t > Date.now() && x.t < Date.now() + 2 * DIA)[0], pronto = AGENTE.filter(k => !c.abertas.some(o => o.k === k) && Math.abs(c.analise[k].nota) >= P.ent && !vendaVetada(k, c.analise[k]));
  por('#agVotos', `<h3>Como ele lê cada mercado</h3><p class="s">15 ferramentas votam ${P.ritmo}. Ele entra com ${n(100 * P.ent)}% de convicção e sai ${P.sai ? `quando ela cai abaixo de ${n(100 * P.sai)}%` : 'quando a maioria vira para o outro lado'}. Toque para ver os votos.</p>${[...AGENTE].sort((a, b) => Math.abs(c.analise[b].nota) - Math.abs(c.analise[a].nota)).map(k => { const x = c.analise[k], [a, b] = placar(x.votos); return `<details class="vt"><summary><span><b>${MERCADOS[k].nome}</b><br><span class="s">${a} compra · ${b} venda</span></span><b class="${cor(x.nota)}">${x.nota > 0 ? '▲' : x.nota < 0 ? '▼' : '◆'} ${n(Math.abs(100 * x.nota))}%</b></summary><p class="s">${leituraDe(k, x)}</p>${nomesVotos(P.un).map((t, q) => `<div class="it"><span>${t}</span><span class="${cor(x.votos[q])}">${x.votos[q] > 0 ? '▲ Compra' : x.votos[q] < 0 ? '▼ Venda' : '◆ Neutro'}</span></div>`).join('')}</details>`; }).join('')}`);
  const diario = [...c.ops, ...c.abertas].flatMap(o => { const M = MERCADOS[o.k], z = [{ t: o.t, x: `<b>${o.lado > 0 ? '▲ Comprei' : '▼ Vendi'} ${M.nome}</b> a ${n(o.entrada, M.casas)}: ${motivoEntrada(o)}. Arrisquei ${n(o.risco, 2)}% do saldo, com stop em ${n(o.stop, M.casas)}.` }]; if (o.fim) z.push({ t: o.fim, x: `<b>■ Saí de ${M.nome}</b> a ${n(o.saida, M.casas)}: ${o.motivo === 'stop' ? 'bateu no stop' : o.motivo === 'virada' ? 'as ferramentas perderam a convicção' : 'o preço voltou até a saída móvel'}. <span class="${cor(o.resultado)}">${reais(o.resultado)}</span>` }); return z; })
    .concat(c.recusas.map(o => ({ t: o.t, x: `<b>◆ Não entrei em ${MERCADOS[o.k].nome}</b> (${o.lado > 0 ? 'compra' : 'venda'}): ${o.porque}.` }))).sort((a, b) => b.t - a.t).slice(0, 30);
  por('#agTela', `<div class="s">Trabalhando desde ${hora(T.inicio)} · risco de ${n(T.risco, T.risco === .25 ? 2 : T.risco % 1 ? 1 : 0)}% por operação</div><div class="gde ${cor(+res.toFixed(2))}" style="margin-top:8px">${reais(res)}</div><div class="s">${sg(100 * res / T.capital)}% · saldo ${reais(c.saldo + c.aberto, false)}, começou com ${reais(T.capital, false)}</div>
  <div class="soma"><div><span>Total ganho</span><b class="up">${reais(t.g)}</b></div><div><span>Total perdido</span><b class="down">${reais(t.p)}</b></div><div><span>Em aberto</span><b class="${cor(+c.aberto.toFixed(2))}">${reais(c.aberto)}</b></div></div>
  <h3>Plano de hoje</h3><p class="txt">${N ? `Estou com ${N} ${N > 1 ? 'posições' : 'posição'}: ${compra} de compra e ${N - compra} de venda. Se todos os stops forem atingidos agora, devolvo ${reais(risco, false)}.` : 'Estou sem posição. Só entro quando a maioria das ferramentas concorda.'} Próxima decisão: ${hora(prox)}.${ev ? ` Atenção: ${esc(ev.nome)} em ${hora(ev.t)}, o preço pode dar saltos.` : ''}${infos.sentimento ? ` Humor das criptomoedas: ${n(infos.sentimento.valor)} de 100 (${infos.sentimento.valor < 45 ? 'medo' : infos.sentimento.valor > 55 ? 'ganância' : 'neutro'}). Notícias e humor são só aviso: não entram na votação.` : ''}</p>
  ${pronto.length ? `<h3>Prontos para entrar</h3>${pronto.map(k => `<div class="it"><span>${c.analise[k].nota > 0 ? '▲ Comprar' : '▼ Vender'} ${MERCADOS[k].nome}<br><span class="s">Convicção de ${n(Math.abs(100 * c.analise[k].nota))}%. Entra às ${hora(prox).slice(-5)} se ela continuar em ${n(100 * P.ent)}% ou mais.</span></span></div>`).join('')}` : ''}
  ${N ? `<h3>Posições</h3><p class="s">Para copiar à mão, use só as marcadas como "acabou de entrar", com o mesmo stop. Treine em conta demo.</p>${[...c.abertas].sort((a, b) => b.t - a.t).map(o => `<div class="it"><span>${o.lado > 0 ? '▲ Compra' : '▼ Venda'} · ${MERCADOS[o.k].nome}${recente(o) ? ' <b class="nov">acabou de entrar</b>' : ''}<br><span class="s">Entrou a ${n(o.entrada, MERCADOS[o.k].casas)}, ${hora(o.t)}<br>Stop agora em ${n(o.stopAgora, MERCADOS[o.k].casas)}</span></span><b class="${cor(o.resultado)}">${reais(o.resultado)}</b></div>`).join('')}` : ''}
  <h3>Diário de decisões</h3>${diario.length ? diario.map(x => `<div class="it"><span>${x.x}<br><span class="s">${hora(x.t)}</span></span></div>`).join('') : `<p class="s">Ainda não houve decisão. A primeira pode sair às ${hora(prox).slice(-5)}.</p>`}
  ${e.n ? `<h3>Desempenho</h3><div class="kp">${kp('Operações', e.n)}${kp('Acertos', n(e.acerto) + '%')}${kp('Maior queda', n(c.queda, 1) + '%')}</div>${curva([T.capital, ...c.ops.map(o => o.saldo)], T.capital)}${porMercado(c.ops)}` : ''}`);
}
let previaT;
function telaPrevia() { // o mesmo teste, como se tivesse começado há 14 dias
  $$('#autoNovo .opA').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(g.dataset.k === 'modo' ? modoAuto() : opAuto[g.dataset.k]))));
  if (modoAuto() === 'rapido') { telaPrevia.id = null; clearTimeout(previaT); return por('#previa', `${avisoRapido()}<div class="s">Neste modo, o risco é de 0,25% por operação, com no máximo 3 abertas. Ele para de entrar se perder 2% no dia. No mini dólar, o menor contrato já arrisca mais: até 2%. O mini índice fica de fora, porque o preço chega atrasado.</div>`); }
  const ks = QUAIS[opAuto.quais][1], modo = modoAuto(), falta = ks.filter(k => !D[k].A || !cambio());
  if (falta.length) return por('#previa', `<div class="s">Calculando os últimos 14 dias… ${ks.length - falta.length} de ${ks.length} mercados</div>`);
  const id = [modo, opAuto.quais, opAuto.cap, opAuto.risco, ...ks.map(k => D[k].id)].join(); if (telaPrevia.id === id) return; telaPrevia.id = id; clearTimeout(previaT);
  const l = [], ini = Date.now() - 14 * DIA, passo = i => { // um mercado por vez, para não travar a tela
    if (i < ks.length) { l.push(...sinaisDe(ks[i], modo).passado.filter(o => o.t >= ini && o.motivo !== 'aberta').map(o => bruto(ks[i], o))); previaT = setTimeout(() => passo(i + 1), 10); return; }
    const c = contaAuto(l, { capital: opAuto.cap, risco: opAuto.risco }), t = totais(c.ops), e = estatisticas(c.ops, opAuto.cap), x = t.g + t.p;
    por('#previa', `<div class="s">Se tivesse começado há 14 dias, com estas opções</div><div class="gde ${cor(+x.toFixed(2))}">${reais(x)}</div><div class="s">${sg(100 * x / opAuto.cap)}% em ${c.ops.length} operações${e.n ? `, ${n(e.acerto)}% com lucro. Ganhou ${reais(t.g, false)} e perdeu ${reais(-t.p, false)}` : ''}, já com custos. É pouco tempo: não indica o que vem depois.</div>`); };
  por('#previa', '<div class="s">Calculando os últimos 14 dias…</div>'); passo(0);
}
function telaResultado() {
  const todas = opsTodas(), ops = todas.filter(o => o.saida_t >= PERIODOS[periodo][1]()), e = estatisticas(ops, est.capital), t = totais(ops), ab = emAberto(), ks = Object.keys(MERCADOS).filter(k => ops.some(o => o.k === k));
  por('#carteira', `<div class="kp">${kp('Saldo', reais(saldo(), false), `começou com ${reais(est.capital, false)}`)}${kp('Em aberto agora', reais(ab), '', cor(+ab.toFixed(2)))}</div>
  <div class="seg" id="periodos" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([k, x]) => `<button data-p="${k}" aria-pressed="${k === periodo}">${x[0]}</button>`).join('')}</div>
  <div class="soma"><div><span>Total ganho</span><b class="up">${reais(t.g)}</b></div><div><span>Total perdido</span><b class="down">${reais(t.p)}</b></div><div><span>Resultado</span><b class="${cor(+(t.g + t.p).toFixed(2))}">${reais(t.g + t.p)}</b></div></div>
  <div class="kp">${kp('Operações', e.n)}${kp('Acertos', e.acerto == null ? '–' : n(e.acerto) + '%')}${kp('Ganho médio', e.ganhoMedio == null ? '–' : reais(e.ganhoMedio))}${kp('Perda média', e.perdaMedia == null ? '–' : reais(e.perdaMedia))}</div>
  ${periodo === 'tudo' ? curva([est.capital, ...todas.map(o => o.saldo)], est.capital) : ''}
  ${ks.length > 1 ? `<h3>Por mercado</h3>${porMercado(ops, ks)}` : ''}
  <h3>Extrato</h3>${ops.length ? linhasExtrato(ops.slice(-quantas)) + (ops.length > quantas ? '<button class="link" data-mais="1">Ver mais</button>' : '') : `<p class="s">${todas.length ? 'Nenhuma operação encerrada neste período.' : 'As operações entram aqui quando são encerradas.'}</p>`}
  ${e.n && e.n < 30 && periodo === 'tudo' ? `<p class="s">Faltam ${30 - e.n} operações para uma primeira avaliação. Antes disso, o resultado é principalmente sorte.</p>` : ''}`);
}
function telaOperar() {
  const M = MERCADOS[at], ab = M.aberto(Date.now()), u = est.ultima, uo = u && opsTodas().find(o => o.k === u.k && o.saida_t === u.t);
  por('#ultima', uo ? `<div class="ult"><span>Última operação: ${MERCADOS[uo.k].nome}<br><span class="s">${uo.resultado > 0 ? 'Você ganhou' : 'Você perdeu'} · ${esc(uo.motivo)}, ${hora(uo.saida_t)}</span></span><b class="${cor(uo.resultado)}">${reais(uo.resultado)}</b></div>` : '');
  telaPosicao(); telaPlano(); $('#comprar').disabled = $('#vender').disabled = !D[at].sinc || !D[at].A || !ab;
  $('#avOper').textContent = !ab ? (M.b3 ? 'Pregão fechado. Volta em dia útil, de manhã.' : 'O Forex está fechado. Reabre no domingo à noite.') : M.b3 ? `Cada ponto vale R$ ${at === 'ind' ? '0,20' : '10,00'} por contrato. A posição é encerrada no fim do pregão.${at === 'ind' ? ' Preço atrasado: serve só para estudo.' : ''}` : at === 'brl' ? 'Simula até 5x o saldo, com custos estimados.' : at !== 'eur' ? `Vender ${M.nome.toLowerCase() === 'ouro' ? 'ouro' : M.nome} sem ter exige futuros ou margem na vida real.` : 'Simula até 5x o saldo. No Brasil, a CVM não autoriza corretoras a oferecer Forex ao público.';
  telaResultado();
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
function telaTudo() {
  $('#graf').style.visibility = ''; telaTopo(); telaSinal(); telaIndicacao(); telaRanking(); telaLeitura(); grafico(); telaOperar(); telaRobo(); telaHist(); telaNoticias(); }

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
function trocar(k) {
  if (!MERCADOS[k]) return; const f = $('#folha'); if (f.open) f.close(); if (k !== at) { at = k; demo = null; $('#iAlerta').value = ''; }
  $('#nomeMer').textContent = MERCADOS[k].nome; $('#graf').style.visibility = D[k].A ? '' : 'hidden'; luzes(); telaSinal(); erroTela(); telaSino(); for (const q of ['#indicacao', '#ranking', '#leitura', '#plano']) if (!D[k].A) por(q, '');
  if (D[k].A) telaTudo(); else { $('#preco').textContent = D[k].preco ? n(D[k].preco, MERCADOS[k].casas) : '–'; $('#var').textContent = ''; telaOperar(); telaRobo(); ciclo(k); }
}
function telaSino() { const l = est.sino[at] ?? !MERCADOS[at].extra; $('#sino').hidden = rodando(at); $('#sino').textContent = `Avisos de ${MERCADOS[at].nome}: ${l ? 'ligados' : 'desligados'}`; $('#sino').setAttribute('aria-pressed', l); }
$('#sino').onclick = () => { est.sino[at] = !(est.sino[at] ?? !MERCADOS[at].extra); salvar(); telaSino(); };
$('#abreMer').onclick = () => { por('#listaFolha', listaMercados()); $('#folha').showModal(); };
$('#folha').onclick = e => { const b = e.target.closest('[data-k]'); if (b) trocar(b.dataset.k); else if (e.target === $('#folha') || e.target.closest('#fechaFolha')) $('#folha').close(); };
$('#outros').onclick = e => { const b = e.target.closest('[data-k]'); if (b) trocar(b.dataset.k); };
$('#sIni').onclick = e => { if (e.target.closest('#verExtrato')) { if (est.agente) return irPara('agente'); irPara('operar'); $('#sCart').scrollIntoView(); scrollBy(0, -130); } };
$('#carteira').onclick = e => { const p = e.target.dataset.p; if (p) { periodo = p; quantas = 20; telaResultado(); } if (e.target.dataset.mais) { quantas += 30; telaResultado(); } };
$('#recomecar').onclick = e => { const b = e.target, v = +$('#capital').value; if (!b._c) { b._c = 1; b.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { b._c = 0; b.textContent = 'Recomeçar do zero'; }, 6000); return; }
  b._c = 0; b.textContent = 'Recomeçar do zero'; est.capital = v; est.ultima = null; for (const k in MERCADOS) est.conta[k] = contaNova(); salvar(); telaOperar(); marcas(); avisar(`Simulador recomeçado com ${reais(v, false)}`); };
$('#tempos').onclick = e => { const t = e.target.dataset.t; if (!t) return; tempo = t; escolher('#tempos button', 't', t); grafico(); };
$$('.op').forEach(g => g.onclick = e => { const v = e.target.dataset.v; if (!v) return; est.op[g.dataset.k] = +v; salvar(); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.target)); telaPlano(); });
$('#enc').onclick = () => { if (est.conta[at].pos && MERCADOS[at].aberto(Date.now())) encerrar(at, D[at].preco, 'manual'); };
$('#modo').onclick = e => { const v = e.target.dataset.v; if (!v) return; if (est.auto && rodando() && est.auto.modo !== 'rapido') return avisar('O automático está usando esta estratégia. Encerre o teste em Operar para trocar.'); mudarModo(v); };
function mudarModo(v) { est.modo = v; salvar(); escolher('#modo button', 'v', v); for (const k in D) if (D[k].A) D[k].ent = entrada(MERCADOS[k], D[k].A, v === 'fixo' ? null : ad[k]?.escolha, D[k].X); for (const k in D) vigiar(k); telaIndicacao(); }
$('#treinar').onclick = () => { const g = D[at].seg; if (g?.fase !== 'entrar') return; irPara('operar'); abrir(g.op.lado, g.op); telaSinal(); };
$('#exemplo').onclick = () => { // mostra a sequência de alertas sem mexer na conta
  const d = D[at], M = MERCADOS[at], p = d.preco, x = d.ent.dist, t = Math.floor(Date.now() / HORA) * HORA, op = { t, lado: 1, entrada: p, stop: p - x, alvo: p + x * Math.min(2, d.ent.S.alvo), ate: t + 4 * HORA, motivo: 'aberta' }, k = at;
  const passo = (g, m, tt) => { demo = at === k ? g : null; telaSinal(); if (demo) avisar(m, tt); };
  passo({ fase: 'entrar', op }, `EXEMPLO: ▲ COMPRE ${M.nome} agora`, 'Exemplo de entrada');
  setTimeout(() => passo({ fase: 'sair', op: { ...op, motivo: 'stop' } }, `EXEMPLO: ■ SAIA da compra de ${M.nome}`, 'Exemplo de saída'), 7000);
  setTimeout(() => { demo = null; telaSinal(); }, 14000);
};
$('#comprar').onclick = () => abrir(1); $('#vender').onclick = () => abrir(-1);
$('#fAlerta').onsubmit = e => { e.preventDefault(); const at0p = D[at].preco, s = $('#iAlerta').value.trim(), p = +(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : at0p >= 1000 ? s.replace(/\.(?=\d{3}(\D|$))/g, '') : s), at0 = D[at].preco;
  if (!at0 || !(p > at0 * .5 && p < at0 * 2)) return avisar('Digite um preço próximo do atual'); est.alertas.push({ m: at, p, lado: p >= at0 ? 1 : -1 }); salvar(); $('#iAlerta').value = ''; telaAlertas(); avisar('Alerta criado em ' + n(p, MERCADOS[at].casas)); };
$('#alertas').onclick = e => { if (e.target.dataset.x) { est.alertas.splice(+e.target.dataset.x, 1); salvar(); telaAlertas(); } };
document.addEventListener('click', e => { const z = e.target.dataset?.zera; if (!z) return; if (!e.target._c) { e.target._c = 1; e.target.textContent = 'Toque de novo para apagar tudo'; return; }
  est.robo[at].inicio = Date.now(); D[at].robo = null; salvar(); recalcular(at); });
function telaAvisos() {
  if (!est.topico) { est.topico = 'dt-' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => (x % 36).toString(36)).join(''); salvar(); }
  $('#topico').textContent = est.topico; $('#perm').hidden = !('Notification' in window) || Notification.permission !== 'default';
}
$('#copiar').onclick = async e => { try { await navigator.clipboard.writeText(est.topico); e.target.textContent = 'Copiado'; } catch { avisar('Copie o código manualmente'); } };
$('#perm').onclick = async () => { await Notification.requestPermission(); telaAvisos(); };
function irPara(a) { document.body.dataset.aba = a; $$('nav button').forEach(b => b.dataset.ir === (a === 'auto' || a === 'agente' ? 'operar' : a) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); escolher('#segOp button', 'ab', a); telaInicio(); if (a === 'auto') telaAuto(); if (a === 'agente') { AG.erro = null; telaAgente(); } if (a === 'mercado' && D[at].A) requestAnimationFrame(() => requestAnimationFrame(() => { grafico.v = null; grafico(); })); scrollTo(0, 0); }
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) irPara(b.dataset.ir === 'operar' ? 'agente' : b.dataset.ir); };
$('#sMer').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; trocar(b.dataset.k); irPara('mercado'); };
$('#iNome').oninput = e => { est.nome = e.target.value.trim(); salvar(); telaInicio(); };
$('#segOp').onclick = e => { const a = e.target.dataset.ab; if (a) irPara(a); };
$('#cartaoAuto').onclick = () => irPara('auto'); $('#cartaoAgente').onclick = e => { const b = e.target.closest('[data-perfil]'); if (b) { escolherPerfil(b.dataset.perfil); irPara('agente'); } };
$('#agPerfil').onclick = e => { const p = e.target.dataset.perfil; if (p) escolherPerfil(p); };
$('#gCap').onchange = e => { opAg.cap = +e.target.value; telaAgente(); };
$('#agLigar').onclick = () => { est.agente = est.robos[est.perfil] = novoRobo(est.perfil, Date.now(), opAg.cap); AG.lido = 0; salvar(); telaAgente(); scrollTo(0, 0); avisar(`Robô ${perfil().nome} ligado, com dinheiro fictício`); };
$('#agParar').onclick = e => { const b = e.target; if (!b._c) { b._c = 1; b.textContent = 'Toque de novo: apaga o histórico dele'; setTimeout(() => { b._c = 0; b.textContent = 'Desligar este robô'; }, 5000); return; } b._c = 0; b.textContent = 'Desligar este robô'; est.agente = null; delete est.robos[est.perfil]; salvar(); telaAgente(); scrollTo(0, 0); };
$('#autoNovo').onclick = e => { const g = e.target.closest('.opA'), v = e.target.dataset.v; if (g && v) { opAuto[g.dataset.k] = isNaN(v) ? v : +v; telaPrevia(); } };
$('#autoNovo').onchange = e => { if (e.target.id === 'aCap') opAuto.cap = +e.target.value; if (e.target.id === 'aQuais') opAuto.quais = e.target.value; telaPrevia(); };
$('#autoIr').onclick = () => { const t = Date.now(); if (modoAuto() === 'rapido') { est.auto = testeRapido(t, { fim: t + opAuto.dias * DIA, capital: opAuto.cap, mercados: QUAIS[opAuto.quais][1].filter(k => COM_5M.includes(k)) }); antesAuto = null; salvar(); lerRapido(); telaAuto(); scrollTo(0, 0); return avisar('Teste rápido ligado, com dinheiro fictício'); }
  est.auto = { inicio: t, fim: t + opAuto.dias * DIA, modo: modoAuto(), capital: opAuto.cap, risco: opAuto.risco, mercados: [...QUAIS[opAuto.quais][1]], ops: [] }; antesAuto = null; mudarModo(est.auto.modo); telaAuto(); scrollTo(0, 0); avisar('Teste automático ligado, com dinheiro fictício'); };
$('#autoParar').onclick = e => { const b = e.target, novo = b.dataset.f === 'novo'; if (!b._c) { b._c = 1; b.textContent = novo ? 'Toque de novo: apaga este resultado' : 'Toque de novo para encerrar'; setTimeout(() => { b._c = 0; telaAuto(); }, 5000); return; }
  b._c = 0; if (novo) { est.auto = null; telaPrevia.id = null; } else { const t = Date.now(); est.auto.ops.push(...(est.auto.modo === 'rapido' ? vivasRapido(est.auto) : vivasAuto(est.auto)).map(o => o.fim ? o : { ...o, fim: t, saida: D[o.k].preco, motivo: 'manual' })); est.auto.parado = t; } salvar(); telaAuto(); scrollTo(0, 0); };
$('#zeraTudo').onclick = e => { const b = e.target; if (!b._c) { b._c = 1; b.textContent = 'Toque de novo para zerar'; setTimeout(() => { b._c = 0; b.textContent = 'Zerar tudo e recomeçar'; }, 6000); return; }
  try { recomecar(est); } catch { return avisar('Não consegui guardar uma cópia. Nada foi zerado.'); } salvar(); location.reload(); };
$('#voltaTudo').onclick = () => { const a = localStorage.getItem(ANTES); if (!a) return; const agora = JSON.stringify(est); est = { ...JSON.parse(a), zerado: 1 }; localStorage.setItem(ANTES, agora); salvar(); location.reload(); };
let instalar; // o navegador oferece a instalação quando o app ainda não está instalado
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; $('#instalar').hidden = false; $('#instTexto').hidden = true; });
$('#instalar').onclick = async () => { if (!instalar) return; instalar.prompt(); await instalar.userChoice; instalar = null; $('#instalar').hidden = true; $('#instTexto').hidden = false; };
addEventListener('appinstalled', () => { $('#sInst').hidden = true; });
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('#sInst').hidden = true;
document.addEventListener('visibilitychange', () => { if (document.hidden) return salvar(); for (const k in D) D[k].sinc = false; lerRapido(); lerRobos(); todos(); lerInfos(); conectar(); });

(async () => {
  est = carregar(); salvar(); $('#voltaTudo').hidden = !localStorage.getItem(ANTES); if (zerou) avisar('Três robôs ligados: Moderado, Menos moderado e Agressivo. Dinheiro fictício.'); $('#iNome').value = est.nome || ''; telaInicio(); telaAvisos(); escolher('#modo button', 'v', est.modo || 'auto'); criarGrafico();
  opcoes();
  setInterval(() => { if (!document.hidden) { lerRapido(); lerRobos(); } }, 15000); AG = AGS[est.perfil]; lerRobos();
  [bt, cal, rk, ad, hist, rapHist] = await Promise.all(['backtest', 'calibragem', 'ranking', 'adaptativo', 'profissional', 'rapido'].map(f => fetch(f + '.json').then(r => r.json()).catch(() => ({}))));
  lerInfos(); telaSino(); await cotacoes(); conectar(); todos();
  setInterval(() => { if (document.hidden) return; for (const k in D) if (!MERCADOS[k].par ? Date.now() - D[k].lidos > 120000 : !lendo && (Date.now() - wsOk > 20000 || !D[k].A || D[k].erro)) ciclo(k); telaTopo(); for (const k in D) { vencer(k); vigiar(k); } telaAuto(); if (document.body.dataset.aba === 'agente') telaAgente(); if (D[at].ent) telaIndicacao(); salvar(); }, 15000);
  setInterval(lerInfos, 600000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
