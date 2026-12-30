// Envia ao celular (ntfy) os sinais de entrada da última hora. Roda no GitHub a cada 15 min; não repete aviso.
// Uso: NTFY_TOPICO=codigo node avisar.js [--teste]
require('./nucleo.js'); const fs = require('fs'), path = require('path');
const escolhas = JSON.parse(fs.readFileSync(path.join(__dirname, '../app/adaptativo.json')));
const topico = (process.env.NTFY_TOPICO || '').trim(), URL_APP = 'https://dinhobm29-arch.github.io/btc-trade-simulado/';
const num = (x, c) => x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), h = t => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
async function velas(M) {
  if (!M.par) return JSON.parse(fs.readFileSync(path.join(__dirname, '../app/ibov.json'))).velas.filter(v => M.aberto(v[0]));
  const ini = []; for (let t = Math.floor(Date.now() / M15) * M15 - M.margem * M15; t <= Date.now(); t += 1000 * M15) ini.push(t);
  const e = M.escala || 1, r = await Promise.all(ini.map(async t => { const x = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${M.par}&interval=15m&startTime=${t}&limit=1000`, { signal: AbortSignal.timeout(20000) }); if (!x.ok) throw Error('HTTP ' + x.status); return x.json(); }));
  return r.flat().map(k => [k[0], k[1] * e, k[2] * e, k[3] * e, k[4] * e, +k[5]]).filter(v => M.aberto(v[0]));
}
async function enviar(title, message, tags) {
  const r = await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: topico, title, message, tags, priority: 4, click: URL_APP }) }); if (!r.ok) throw Error('ntfy HTTP ' + r.status);
}
(async () => {
  if (!topico) console.log('Avisos desligados: falta o segredo NTFY_TOPICO.');
  const ja = topico ? (await (await fetch(`https://ntfy.sh/${topico}/json?poll=1&since=12h`)).text()).split('\n').filter(Boolean).map(l => JSON.parse(l).title) : [];
  if (topico && process.argv.includes('--teste')) await enviar('Avisos ligados', 'Você vai receber aqui a hora de entrar e a hora de sair. São só para treino.', ['white_check_mark']);
  for (const k in MERCADOS) if (!MERCADOS[k].extra) try { // os mercados extras só avisam dentro do app
    const M = MERCADOS[k], v = await velas(M), e = entrada(M, analisar(v.slice(0, -1)), escolhas[k].escolha), { fase, op } = seguir(M, e, v, Date.now(), 2 * M15);
    console.log(`${M.nome}: análise das ${h(e.t)}, mercado ${SITUACOES[e.sit]}, ${e.c ? nomeDe(e.c.id) : 'nenhuma'}, fase ${fase}`);
    if (fase !== 'entrar' && fase !== 'sair') continue;
    const entrar = fase === 'entrar', nome = op.lado > 0 ? 'COMPRA' : 'VENDA', titulo = entrar ? `${nome}: ${M.nome} (sinal das ${h(op.t)})` : `SAIA: ${M.nome} (${nome.toLowerCase()} das ${h(op.t)})`;
    if (!topico || ja.includes(titulo)) continue;
    const texto = entrar ? `Entrada ${num(op.entrada, M.casas)}\nStop ${num(op.stop, M.casas)}${semAlvo(op) ? '' : `\nAlvo ${num(op.alvo, M.casas)}`}\nSaia no stop${semAlvo(op) ? '' : ', no alvo'} ou às ${h(op.ate)}\nEstratégia: ${nomeDe(op.id)}`
      : op.motivo === 'stop' ? `Bateu no stop, ${num(op.stop, M.casas)}` : op.motivo === 'alvo' ? `Chegou ao alvo, ${num(op.alvo, M.casas)}` : `Encerre até ${h(op.ate)}: acabou o prazo da operação`;
    await enviar(titulo, `${texto}\n${M.par ? '' : 'Preço com atraso. '}Só para treino com dinheiro fictício.`, [entrar ? (op.lado > 0 ? 'green_circle' : 'red_circle') : 'warning']); console.log('  enviado');
  } catch (e) { console.log(`::warning::${k}: ${e.message}`); }
})().catch(e => { console.log('::warning::' + e.message); process.exitCode = 1; });
