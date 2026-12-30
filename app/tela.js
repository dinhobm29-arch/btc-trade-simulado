// Funções de desenho (gráficos e textos)
const $=(s)=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const n=(x,d=0)=>x==null?'–':x.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const sg=(x,d=2)=>(x>0?'+':'')+n(x,d),hora=t=>new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const kpi=(r,v,s='')=>`<div><span class="s">${r}</span><b>${v}</b><span class="s">${s}</span></div>`;

function decisao(e){
  const c=e.lados[0],v=e.lados[1],g=e.gatilhos,cfg=e.cfg;
  if(e.pos)return['Em operação','Acompanhando a posição simulada até stop, alvo ou tempo.'];
  if(e.bloqueio)return['Entradas pausadas','Evento ou notícia de alto impacto: '+esc(e.bloqueio)];
  if(e.parado)return['Parado por hoje',e.parado];
  if(e.pendente)return['Sinal de entrada','Todas as condições foram atendidas na última hora fechada.'];
  if(c.nota>=cfg.nota_min)return['Aguardando gatilho',`Cenário favorável. Entra se uma hora fechar acima de ${n(e.nivel)}.`];
  if(c.nota<40)return['Ficar de fora','O cenário não favorece compra agora.'];
  return['Aguardando cenário',`Nota ${c.nota}; o mínimo para entrar é ${cfg.nota_min}.`];
}
function lado(l,cfg){
  return `<div class="nota"><span>${l.lado>0?'Compra':'Venda'}${l.ativo?'':' <span class="s">(só informativo)</span>'}</span><b>${l.nota}/100</b></div>
  <div class="barra"><i style="width:${l.nota}%"></i><b style="left:${cfg.nota_min}%" title="mínimo"></b></div>`;
}
function velas_(e){
  const W=Math.max(320,$('#gv').clientWidth),H=W<600?300:400,R=62,B=22,v=e.velas,p=e.pos;
  let hi=Math.max(...v.map(x=>x[2])),lo=Math.min(...v.map(x=>x[3]));
  if(p){hi=Math.max(hi,p.entrada);lo=Math.min(lo,p.stop)}
  const f=(hi-lo)*.05;hi+=f;lo-=f;
  const dx=(W-R)/v.length,X=i=>(i+.5)*dx,Y=y=>(hi-y)/(hi-lo)*(H-B),w=Math.max(1.5,dx-2);
  let s='';const passo=[50,100,200,250,500,1000,2000,2500,5000,10000].find(k=>(hi-lo)/k<=6)||20000;
  for(let y=Math.ceil(lo/passo)*passo;y<hi;y+=passo)s+=`<line x1="0" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}" stroke="#2c2c2c"/><text x="${W-R+6}" y="${Y(y)+4}">${n(y)}</text>`;
  const nt=W<600?3:6;for(let k=0;k<nt;k++){const i=Math.floor((k+.5)*v.length/nt);s+=`<text x="${X(i)}" y="${H-5}" text-anchor="middle">${hora(v[i][0])}</text>`}
  v.forEach((k,i)=>{const up=k[4]>=k[1],c=up?'var(--up)':'var(--down)',a=Y(Math.max(k[1],k[4])),b=Y(Math.min(k[1],k[4]));
    s+=`<line x1="${X(i)}" x2="${X(i)}" y1="${Y(k[2])}" y2="${Y(k[3])}" stroke="${c}"/><rect x="${X(i)-w/2}" y="${a}" width="${w}" height="${Math.max(1,b-a)}" fill="${up?'var(--card)':c}" stroke="${c}"/>`});
  const linha=(a,c)=>`<path d="${a.map((y,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(y).toFixed(1)).join('')}" fill="none" stroke="${c}" stroke-width="2"/>`;
  s=`<defs><clipPath id="cp"><rect width="${W-R}" height="${H-B}"/></clipPath></defs>`+s+`<g clip-path="url(#cp)">${linha(e.ema50,'var(--ema)')}${linha(e.vwap,'var(--vwap)')}</g>`;
  const marca=(y,t)=>{if(y<lo||y>hi)return;s+=`<line x1="0" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--tx)" stroke-dasharray="5 4"/><text x="6" y="${Y(y)-5}" style="fill:var(--tx)">${t} ${n(y)}</text>`};
  if(p){marca(p.entrada,'Entrada');marca(p.stop,'Stop');marca(p.alvo,'Alvo')}
  s+=`<rect x="${W-R+1}" y="${Y(e.preco)-10}" width="${R-2}" height="20" rx="4" fill="var(--tx)"/><text x="${W-R+6}" y="${Y(e.preco)+4}" style="fill:#111;font-weight:600">${n(e.preco)}</text><line id="mira" y1="0" y2="${H-B}" stroke="#777" visibility="hidden"/>`;
  $('#gv').innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preço do Bitcoin em velas de 15 minutos">${s}</svg>`;
  const g=$('#gv svg');
  g.onpointermove=ev=>{const i=Math.floor((ev.clientX-g.getBoundingClientRect().left)/dx),k=v[i];if(!k)return;
    $('#mira').setAttribute('x1',X(i));$('#mira').setAttribute('x2',X(i));$('#mira').setAttribute('visibility','visible');
    $('#dica').textContent=`${hora(k[0])} · abriu ${n(k[1])} · máx ${n(k[2])} · mín ${n(k[3])} · fechou ${n(k[4])}`};
  g.onpointerleave=()=>{$('#mira').setAttribute('visibility','hidden');$('#dica').textContent='Toque no gráfico para ver cada vela.'};
}
function curva(id,c,cap){
  const el=$(id),W=Math.max(280,el.clientWidth),H=170,R=60,B=20,ys=c.map(x=>x[1]),hi=Math.max(...ys,cap)*1.01,lo=Math.min(...ys,cap)*.99;
  const X=i=>i/(c.length-1)*(W-R),Y=y=>(hi-y)/(hi-lo)*(H-B),u=ys[ys.length-1];
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do saldo"><line x1="0" x2="${W-R}" y1="${Y(cap)}" y2="${Y(cap)}" stroke="#555"/><text x="${W-R+6}" y="${Y(cap)+(Math.abs(Y(cap)-Y(u))<14?(u>cap?16:-8):4)}">${n(cap)}</text>
  <path d="${ys.map((y,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(y).toFixed(1)).join('')}" fill="none" stroke="var(--up)" stroke-width="2"/><circle cx="${X(ys.length-1)}" cy="${Y(u)}" r="4" fill="var(--up)"/><text x="${W-R+6}" y="${Y(u)+4}" style="fill:var(--tx)">${n(u)}</text>
  <text x="0" y="${H-4}">${new Date(c[0][0]).getFullYear()}</text><text x="${W-R}" y="${H-4}" text-anchor="end">${new Date(c[c.length-1][0]).getFullYear()}</text></svg>`;
  const g=el.firstChild,d=el.nextElementSibling;
  g.onpointermove=ev=>{const i=Math.max(0,Math.min(c.length-1,Math.round((ev.clientX-g.getBoundingClientRect().left)/(W-R)*(c.length-1))));d.textContent=`${new Date(c[i][0]).toLocaleDateString('pt-BR')}: ${n(c[i][1])} USDT`};
  g.onpointerleave=()=>d.textContent=' ';
}
