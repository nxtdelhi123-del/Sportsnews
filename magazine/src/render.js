(function(){
const T=window.TSB||{},I=T.issue,S=T.scores||{live:[],results:[],next:[]},D=T.desk||{notes:[],fixtures:[]},R=T.reels||[];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SEC={cricket:'Cricket',football:'Football',basketball:'Basketball',chess:'Chess',tennis:'Tennis',f1:'Formula 1',hockey:'Hockey',badminton:'Badminton',athletics:'Athletics',boxing:'Boxing',mma:'UFC',pickleball:'Pickleball'};
const secName=k=>SEC[k]||(k?k[0].toUpperCase()+k.slice(1):'More sport');
const secLow=k=>k==='f1'||k==='mma'?secName(k):secName(k).toLowerCase();
const st=Object.fromEntries(I.stories.map(s=>[s.id,s]));
const ui=Object.fromEntries(I.unseen.map(u=>[u.id,u]));
const ballId=b=>'ball-'+b.replace('.','-');
const balls=Object.fromEntries(I.oao.balls.map(b=>[ballId(b.b),b]));
const RING='M8,52 C6,22 40,4 96,6 C150,8 196,26 194,52 C192,80 150,98 96,96 C46,94 4,78 10,46 C12,34 22,24 34,18';
const uniq=a=>a.filter((id,i)=>st[id]&&a.indexOf(id)===i);

/* time, always shown in Indian time */
const Z='Asia/Kolkata';
const fmt=(d,o)=>new Intl.DateTimeFormat('en-GB',Object.assign({timeZone:Z},o)).format(new Date(d));
const clock=d=>fmt(d,{hour:'numeric',minute:'2-digit',hour12:true}).replace(/\s?([ap])\.?m\.?/i,(m,a)=>' '+a.toUpperCase()+'M');
const dkey=d=>fmt(d,{year:'numeric',month:'2-digit',day:'2-digit'});
const dayOf=d=>{const n=Date.now(),k=dkey(d);return k===dkey(n)?'Today':k===dkey(n+864e5)?'Tomorrow':k===dkey(n-864e5)?'Yesterday':fmt(d,{weekday:'short',day:'numeric',month:'short'})};
const when=d=>dayOf(d)+', '+clock(d)+' IST';
const img=(name,alt,cls)=>`<img src="img/${esc(name)}.jpg" alt="${esc(alt||'')}" loading="lazy"${cls?` class="${cls}"`:''}>`;
const meta=(b,rest)=>`<p class="meta"><b>${esc(b)}</b>${esc(rest)}</p>`;
const ps=a=>a.map(p=>`<p>${esc(p)}</p>`).join('');

/* what leads: the story behind the newest line in the highlights goes first, then the issue's own order
   (cover story, features, briefing). An issue can set the order itself with "top". */
const C=I.cover,ch=I.chess||null,chStory=ch&&(ch.story||I.features[1]);
const notes=(D.notes||[]).slice().sort((a,b)=>new Date(b.at)-new Date(a.at));
const day=uniq([C.story].concat(I.features,I.briefing));
const newest=(notes.find(n=>st[n.to])||{}).to;
const top=uniq(I.top||(newest?[newest]:[]).concat(day));
const all=uniq(top.concat(I.earlier||[],I.stories.map(s=>s.id)));
const bySec={};all.forEach(id=>{const k=st[id].sec||'more';(bySec[k]=bySec[k]||[]).push(id)});
const secs=Object.keys(SEC).filter(k=>bySec[k]).concat(Object.keys(bySec).filter(k=>!SEC[k]));
const isList=h=>h.slice(0,4)==='all-'&&!!bySec[h.slice(4)];
const isArt=h=>!!(st[h]||ui[h]||balls[h]||isList(h));

/* masthead */
$('#issue').innerHTML=`<b>${esc(I.day)}</b>${esc(I.dmy)}<span>Sports beyond the game</span>`;
{const sd=$('#splash-d');if(sd)sd.textContent=I.day+' '+I.dmy}
const TABS=[['top','Home'],['highlights','Highlights'],['live','Live scores'],['watch','Reels']].concat(secs.map(k=>[k,secName(k)]),[['unseen-india','Unseen India'],['over-and-out','Over and Out']]).filter(t=>t[0]!=='highlights'||notes.length);
const tabsS=$('#tabs-s');
tabsS.innerHTML=TABS.map(([id,n],i)=>`<a href="#${id}" data-tab="${id}"${i?'':' aria-current="true"'}>${esc(n)}</a>`).join('');

/* one lead story, then rows: the shape every block of the front page has */
const smeta=s=>meta(secName(s.sec),s.when);
const row=id=>{const s=st[id];return `<a class="row" href="#${id}"><div><h3>${esc(s.hl)}</h3>${smeta(s)}</div>${s.img?img(s.img):''}</a>`};
const lead=id=>{const s=st[id];return `<a class="lead" href="#${id}"><h3>${esc(s.hl)}</h3><p class="deck">${esc(s.sf)}</p>${smeta(s)}${s.img?`<figure>${img(s.img,s.cap)}</figure>`:''}</a>`};
/* the top story may carry a big figure, ringed in marker pen: the cover story's, or the chess score */
const figOf=id=>st[id].fig||(id===C.story&&C.fig)||(id===chStory&&ch.lead)||'';
const noteOf=id=>st[id].note||(id===C.story&&C.note)||(id===chStory&&ch.note)||'';
function leadTop(id){
 const s=st[id],f=figOf(id),n=noteOf(id);let h=esc(s.hl);
 if(f){const rest=s.hl.indexOf(f)===0?s.hl.slice(f.length).trim():s.hl;
  h=`<span class="fig">${esc(f)}<svg class="ring" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${RING}"/></svg>${n?`<span class="note" aria-hidden="true"><svg viewBox="0 0 52 22"><path d="M50,14 C36,18 20,16 6,9 M6,9 L15,3 M6,9 L13,17"/></svg>${esc(n)}</span>`:''}</span> <span class="rest">${esc(rest)}</span>`}
 return `<a class="lead big${f?' has-fig':''}" href="#${id}"><h3>${h}</h3><p class="deck">${esc(s.sf)}</p>${smeta(s)}${s.img?`<figure><img src="img/${esc(s.img)}.jpg" alt="${esc(s.cap)}" fetchpriority="high"><figcaption>${esc(s.cap)}</figcaption></figure>`:''}</a>`}
$('#tn').innerHTML=leadTop(top[0])+`<div class="rows">${top.slice(1,9).map(row).join('')}</div>`;

/* highlights of the day: the lines in data/desk.js, newest first, each with its reel where we made one */
const PLAY='<svg viewBox="0 0 11 12" aria-hidden="true"><path d="M0 0l11 6-11 6z"/></svg>';
{const used={};
 const reelOf=n=>{const r=n.reel?R.find(x=>x.id===n.reel):R.find(x=>x.to&&x.to===n.to&&!used[x.id]);if(r)used[r.id]=1;return r};
 if(!notes.length)$('#highlights').hidden=true;
 $('#wire').innerHTML=notes.slice(0,8).map(n=>{const r=reelOf(n);
  return `<li><time datetime="${esc(n.at)}">${clock(n.at)}<span>${dayOf(n.at)}</span></time>${n.to&&isArt(n.to)?`<a class="t" href="#${esc(n.to)}">${esc(n.text)}</a>`:`<span class="t">${esc(n.text)}</span>`}${r?`<button type="button" class="hp" data-reel="${esc(r.id)}" aria-label="Play the reel: ${esc(r.title)}"><img src="reels/${esc(r.id)}.jpg" alt="" loading="lazy" width="54" height="96"><i>${PLAY}</i></button>`:''}</li>`}).join('')}

/* live scores: drawn from data/scores.js, and drawn again whenever that file changes */
function drawDesk(S){
const now=Date.now();
/* hand-written fixtures: one still to come sits under Coming up until 3 hours after its start; one marked "done" is a result and sits on top of Results for 36 hours */
const fxAll=(D.fixtures||[]).map(f=>Object.assign({fixture:1},f));
const fx=fxAll.filter(f=>!f.done&&+new Date(f.at)>now-3*36e5),fxDone=fxAll.filter(f=>f.done&&+new Date(f.at)>now-36*36e5);
const coming=(S.next||[]).concat(fx).sort((a,b)=>new Date(a.at)-new Date(b.at));
const line=m=>`${m.a.n} ${m.a.s}, ${m.b.n} ${m.b.s}`;
const sb=m=>m.fixture?`<li class="sb"><span class="lg">${esc(m.sport)}, ${esc(m.league)}</span><span class="tm w">${esc(m.title)}</span><span class="sc"></span><span class="st">${m.done?'Result, '+dayOf(m.at).toLowerCase():when(m.at)}. ${esc(m.detail)}${m.to?`. <a href="#${esc(m.to)}">Read more</a>`:''}</span></li>`
 :`<li class="sb"><span class="lg">${esc(m.sport)}, ${esc(m.league)}</span><span class="tm${m.a.w?' w':''}">${esc(m.a.n)}</span><span class="sc${m.a.w?' w':''}">${esc(m.a.s)}</span><span class="tm${m.b.w?' w':''}">${esc(m.b.n)}</span><span class="sc${m.b.w?' w':''}">${esc(m.b.s)}</span><span class="st">${m.state==='pre'?when(m.at):esc(m.status||(m.state==='in'?'Live':'Result'))+(m.state==='post'?', '+dayOf(m.end||m.at).toLowerCase():'')}</span></li>`;
const fill=(sel,list,empty)=>{$(sel).innerHTML=list.length?list.map(sb).join(''):`<li class="none">${empty}</li>`};
fill('#c-live',S.live||[],'Nothing is live right now.');
fill('#c-res',fxDone.concat(S.results||[]),'No results yet today.');
fill('#c-next',coming,'Nothing scheduled in the next two days.');
const at=S.checked||S.updated;
if(at)$('#stamp').innerHTML=`<i></i>${S.checked?'Live scores, checked':'Scores updated'} ${clock(at)} IST, ${fmt(at,{weekday:'long',day:'numeric',month:'long'})}`;
{const t=tabsS.querySelector('[data-tab=live]');if(t)t.classList.toggle('on',(S.live||[]).length>0)}
{const n={live:(S.live||[]).length,res:fxDone.length+(S.results||[]).length,next:coming.length};
 seg.querySelectorAll('button').forEach(b=>{b.querySelector('i').textContent=n[b.dataset.col]||''});
 if(!segSet){segSet=true;showCol(n.live?'live':n.res?'res':'next')}}
const tk=[];
(S.live||[]).slice(0,3).forEach(m=>tk.push([m.status||'Live',line(m)]));
coming.slice(0,2).forEach(m=>tk.push([(dayOf(m.at)==='Today'?'':dayOf(m.at)+' ')+clock(m.at),m.fixture?`${m.sport}: ${m.league}, ${m.title.toLowerCase()}`:`${m.a.n} v ${m.b.n}`]));
fxDone.slice(0,1).forEach(m=>tk.push(['Result',`${m.sport}: ${m.title}`]));
const seen={},res=(S.results||[]);
res.filter(m=>!seen[m.sport]&&(seen[m.sport]=1)).concat(res.filter(m=>seen[m.sport]++>1)).slice(0,4).forEach(m=>tk.push([m.status||'Result',line(m)]));
$('#tick').innerHTML=tk.map(([a,b])=>`<li><b>${esc(a)}</b>${esc(b)}</li>`).join('');
}
/* on a phone the three lists share one place, and a switch picks which one shows */
const seg=$('#seg'),cols=$('#cols');let segSet=false;
function showCol(k){cols.dataset.show=k;seg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.col===k)))}
seg.addEventListener('click',e=>{const b=e.target.closest('button');if(b)showCol(b.dataset.col)});
drawDesk(S);
/* A page that stays open re-reads data/scores.js every 3 minutes. Where the site build switched live
   scores on (window.TSB_LIVE, not in the preview copy), live.js also asks ESPN once a minute. */
let stampAt=S.updated,live=null;
setInterval(()=>{if(document.hidden)return;
 fetch('data/scores.js',{cache:'no-store'}).then(r=>r.ok?r.text():'').then(t=>{const i=t.indexOf('window.TSB.scores=');if(i<0)return;
  const s=JSON.parse(t.slice(i+18).trim().replace(/;$/,''));if(s.updated&&s.updated!==stampAt){stampAt=s.updated;live?live.adopt(s):drawDesk(s)}}).catch(()=>{})},180000);
if(window.TSB_LIVE&&S.pool)import('./live.js').then(m=>{live=m.start(S,drawDesk)}).catch(()=>{});

/* reels: the rail plays a reel in place; a highlight opens its reel in the player */
const mmss=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
$('#rail').innerHTML=R.map(r=>`<article class="reel"><div class="frame"><button type="button" class="play" data-id="${esc(r.id)}" aria-label="Play reel: ${esc(r.title)}"><img src="reels/${esc(r.id)}.jpg" alt="" loading="lazy" width="540" height="960"><i>${PLAY}${mmss(r.secs)}</i></button></div><h3>${esc(r.title)}</h3><p>${dayOf(r.date+'T12:00:00+05:30')}. ${esc(r.credit)}${r.to?`. <a href="#${esc(r.to)}">Read the story</a>`:''}</p></article>`).join('');
const rail=$('#rail'),still=matchMedia('(prefers-reduced-motion: reduce)');
const player=$('#player'),pv=player.querySelector('video');
const stopAll=keep=>document.querySelectorAll('.frame video').forEach(v=>v!==keep&&v.pause());
rail.addEventListener('click',e=>{const b=e.target.closest('.play');if(!b)return;
 const v=document.createElement('video'),id=b.dataset.id;
 v.src='reels/'+id+'.mp4';v.poster='reels/'+id+'.jpg';v.controls=true;v.playsInline=true;v.preload='auto';
 v.addEventListener('play',()=>stopAll(v));
 b.parentNode.replaceChildren(v);v.play().catch(()=>{});v.focus({preventScroll:true})});
const nudge=d=>rail.scrollBy({left:d*rail.clientWidth*.8,behavior:still.matches?'auto':'smooth'});
$('#rp').addEventListener('click',()=>nudge(-1));$('#rn').addEventListener('click',()=>nudge(1));
const shut=()=>{if(player.open)player.close()};
$('#wire').addEventListener('click',e=>{const b=e.target.closest('.hp');if(!b)return;
 const r=R.find(x=>x.id===b.dataset.reel);if(!r)return;
 if(!player.showModal){location.hash='watch';return}
 stopAll();pv.poster='reels/'+r.id+'.jpg';pv.src='reels/'+r.id+'.mp4';
 $('#player-t').innerHTML=`<strong>${esc(r.title)}</strong>${esc(r.credit)}${r.to&&isArt(r.to)?`. <a href="#${esc(r.to)}">Read the story</a>`:''}`;
 player.showModal();pv.play().catch(()=>{})});
player.addEventListener('click',e=>{if(e.target===player||e.target.closest('.x')||e.target.closest('a'))shut()});
player.addEventListener('close',()=>{pv.pause();pv.removeAttribute('src');pv.load()});

/* a block for each sport: one with four or more stories runs full width, the rest sit side by side */
{const full=secs.filter(k=>bySec[k].length>=4),mini=secs.filter(k=>bySec[k].length<4);
 const more=(k,n)=>bySec[k].length>n?`<a class="va" href="#all-${k}">All ${bySec[k].length} ${esc(secLow(k))} stories</a>`:'';
 $('#sports').innerHTML=full.map(k=>`<section class="blk" id="${k}"><div class="wrap"><h2 class="hd"><span>${esc(secName(k))}</span></h2><div class="sec">${lead(bySec[k][0])}<div><div class="rows">${bySec[k].slice(1,6).map(row).join('')}</div>${more(k,6)}</div></div></div></section>`).join('')
  +(mini.length?`<div class="blk"><div class="wrap minis" style="--n:${Math.min(mini.length,4)}">${mini.map(k=>`<section class="mini" id="${k}"><h2 class="hd"><span>${esc(secName(k))}</span></h2>${lead(bySec[k][0])}${bySec[k].length>1?`<div class="rows">${bySec[k].slice(1,4).map(row).join('')}</div>`:''}</section>`).join('')}</div></div>`:'')}

/* unseen india */
const facts=u=>u.facts?`<div class="facts">${u.facts.map(f=>`<div><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('')}</div>`:'';
const u0=I.unseen[0];
$('#ui').innerHTML=`<h2 class="hd"><span>Unseen India</span></h2><p class="hd-sub">The Indian athletes you should already know. A new one every day, presented by Aditya Soni.</p>
<div class="ui-top"><div class="ui-lead"><h3>${esc(u0.hl)}</h3>${meta('No. '+u0.n,u0.name+'. '+u0.tag)}<p class="sf">${esc(u0.sf)}</p>${facts(u0)}<a class="go" href="#${u0.id}">Read No. ${u0.n}</a></div>
<div class="flag" aria-hidden="true"><div class="s"><p class="no">No. ${u0.n}</p></div><div class="w"><div><p class="nm">${esc(u0.name)}</p><p class="tg">${esc(u0.tag)}</p></div></div><div class="g"><p>${u0.facts?esc(u0.facts[0][0]+' '+u0.facts[0][1]):''}</p></div></div></div>
<div class="ui-list">${I.unseen.slice(1).map(u=>`<a href="#${u.id}"><span class="k">${u.n}</span><strong>${esc(u.hl)}</strong><span>${esc(u.name)}. ${esc(u.tag)}</span></a>`).join('')}</div>
<details class="arch"><summary>Every earlier athlete, No. ${I.archive[0][0]} to No. ${I.archive[I.archive.length-1][0]}</summary><ol>${I.archive.map(a=>`<li><b>${a[0]}</b><div>${esc(a[1])} <span>${esc(a[2])}</span></div></li>`).join('')}</ol></details>`;

/* over and out */
const O=I.oao,cur=O.tracker.find(o=>o.now)||O.tracker[0],ov=cur.b.split('.')[0],b0=O.balls[0];
const tcls=o=>o.now?'now':o.t==='next'?'next':o.t==='open'?'open':'done';
$('#oao').innerHTML=`<h2 class="hd"><span>Over and Out</span></h2><p class="hd-sub">Vinol’s cricket series, one ball at a time: a vote on India’s World Cup XI, a googly, then a true story told over two balls.</p>
<ol class="trk" aria-label="Over ${ov}">${O.tracker.filter(o=>o.b.split('.')[0]===ov).map(o=>`<li class="${tcls(o)}"><span class="ball">${esc(o.b)}</span><b>${esc(o.now?'This ball: '+o.ty:o.ty)}</b><span>${esc(o.tp)}</span></li>`).join('')}</ol>
<div class="oao-grid"><div><h3 class="q">${esc(b0.hl)}</h3>${meta(b0.chip,b0.when)}${b0.clues?`<ol class="clues">${b0.clues.map(c=>`<li><span>${esc(c)}</span></li>`).join('')}</ol>`:''}<p class="after">${b0.body.map(esc).join(' ')}</p><a class="go" href="#${ballId(b0.b)}">Open ball ${esc(b0.b)}</a></div>
<aside class="sheet"><h3>Janta Ki XI: India’s 2027 World Cup team, as voted</h3><ol>${O.xi.map(r=>`<li class="${esc(r[4])}"><b>${esc(r[0])}</b><strong>${esc(r[2])}</strong><em>${esc(r[1])}${r[3]?'. '+esc(r[3]):''}</em></li>`).join('')}</ol></aside></div>
<div class="balls">${O.balls.slice(1).map(b=>`<a href="#${ballId(b.b)}"><span class="k">${esc(b.b)}</span><strong>${esc(b.hl)}</strong><span>${esc([b.chip,b.when.replace(/^Ball [\d.]+,?\s*/,'')].filter(Boolean).join('. '))}</span></a>`).join('')}</div>`;

/* story pages, and the page that lists every story of one sport */
const SND=`<button type="button" class="snd" aria-pressed="true" aria-label="Page-turn sound" title="Sound is on"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.6h2.8L10 4v12l-4.2-3.6H3z"/><path class="w" d="M12.8 7.3c.9.7 1.4 1.6 1.4 2.7s-.5 2-1.4 2.7M15 5.1c1.5 1.3 2.3 2.9 2.3 4.9s-.8 3.6-2.3 4.9"/><path class="x" d="m13.2 7.6 4.8 4.8m0-4.8-4.8 4.8"/></svg></button>`;
const mag=$('#mag'),art=$('#art');
const mark=`<a href="#top" aria-label="Back to the front page"><img class="d-only" src="img/wordmark.png" alt="The Sports Binge" width="544" height="363"><img class="n-only" src="img/wordmark-night.png" alt="The Sports Binge" width="544" height="363"></a>`;
const srcline=s=>`<p class="srcline">${s.status?`<b>${esc(s.status)}.</b> `:''}Sources: ${esc(s.src)}</p>`;
/* a story's extras: an over ball by ball, and a box of figures. They sit on the story ("extra"), or on the cover block for the cover story */
const extra=id=>st[id].extra||(id===C.story?C:null)||{};
function strip(x){if(!x.over)return '';let run=0;return `<ol class="strip" aria-label="The over, ball by ball">`+x.over.map(([r,v,t],i)=>{run+=v;
 return `<li class="${r==='6'?'six':''}"><span class="n">Ball ${i+1}</span><span class="r">${esc(r)}</span><span class="t">${esc(t)}</span><span class="tot">${run}</span></li>`}).join('')+`</ol>`}
const scorecard=x=>x.card?`<aside class="box"><h3>${esc(x.place)}</h3><table>${x.card.map(r=>`<tr><td>${esc(r[0])}</td><td class="v">${esc(r[1])}</td><td class="s">${esc(r[2])}</td></tr>`).join('')}</table>${x.result?`<p class="res">${esc(x.result)}</p>`:''}${x.perf?`<h4>${esc(x.perfHead||'Top scores')}</h4><table class="perf">${x.perf.map(r=>`<tr><td>${esc(r[0])}</td><td class="v">${esc(r[1])}</td><td class="s">${esc(x.perfHead?r[2]:'off '+r[2])}</td></tr>`).join('')}</table>`:''}</aside>`:'';
const standings=s=>`<aside class="box"><h3>${esc(s.kick)}</h3><span class="n">${esc(ch.lead)}</span><ul class="who">${ch.leaders.map((n,i)=>`<li${ch.india.includes(i)?' class="in"':''}>${esc(n)}</li>`).join('')}</ul><h4>${esc(ch.round)}</h4><ul class="pl">${ch.pairs.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></aside>`;
/* a story's quote is pulled out large, unless the story already prints it in full */
const prose=s=>{const p=s.body.map(x=>`<p>${esc(x)}</p>`);
 if(s.quote&&p.length>2&&s.body.join(' ').indexOf(s.quote[0].replace(/[.,!?]+$/,''))<0)p.splice(2,0,`<blockquote class="pq">“${esc(s.quote[0])}”<cite>${esc(s.quote[1])}</cite></blockquote>`);return p.join('')};
function page(h){
 const s=st[h],u=ui[h],b=balls[h];let back='#top-news',body='',more=true;
 if(isList(h)){const k=h.slice(4);back='#'+k;more=false;
  body=`<h1>${esc(secName(k))}</h1><p class="sf">All ${bySec[k].length} ${esc(secLow(k))} stories in these pages.</p><div class="rows two">${bySec[k].map(row).join('')}</div>`}
 else if(s){back=top.indexOf(h)>-1?'#top-news':'#'+(s.sec||'top-news');
  const fig=s.img?`<figure class="${s.tall?'tall':''}">${img(s.img,s.cap)}<figcaption>${esc(s.cap)}</figcaption></figure>`:'';
  const x=extra(h),side=scorecard(x)||(h===chStory?standings(s):'');
  body=`<h1>${esc(s.hl)}</h1><p class="sf">${esc(s.sf)}</p>${meta(secName(s.sec),s.kick+'. '+s.when)}${strip(x)}`+
   (s.tall?`<div class="art-body"><div class="prose drop">${prose(s)}${srcline(s)}</div><div class="side">${fig}</div></div>`
          :`${fig?`<div class="wide">${fig}</div>`:''}<div class="art-body${side?'':' one'}"><div class="prose drop">${prose(s)}${srcline(s)}</div>${side?`<div class="side">${side}</div>`:''}</div>`)}
 else if(u){back='#unseen-india';
  body=`<h1>${esc(u.hl)}</h1><p class="sf">${esc(u.sf)}</p>${meta('Unseen India No. '+u.n,u.name+'. '+u.tag+'. '+u.when)}${facts(u)}<div class="art-body${u.img?'':' one'}"><div class="prose drop">${ps(u.body)}<p class="srcline">Sources: ${esc(u.src)}</p></div>${u.img?`<div class="side"><figure>${img(u.img,'Cover of Unseen India No. '+u.n)}</figure></div>`:''}</div>`}
 else{back='#over-and-out';
  body=`<h1>${esc(b.hl)}</h1>${meta('Over and Out',b.chip+'. '+b.when)}<div class="art-body${b.img?'':' one'}"><div class="prose">${b.clues?`<ol class="clues">${b.clues.map(c=>`<li><span>${esc(c)}</span></li>`).join('')}</ol>`:''}${ps(b.body)}<p class="srcline">Sources: ${esc(b.src)}</p></div>${b.img?`<div class="side"><figure>${img(b.img,'Cover of ball '+b.b)}</figure></div>`:''}</div>`}
 const rest=top.filter(id=>id!==h).slice(0,6);
 return `<div class="wrap"><div class="art-top">${mark}<span class="art-r">${SND}<a class="go" href="${back}">Back to the front page</a></span></div><div class="art-in">${body}${more?`<div class="more"><h3>More top news</h3><ul>${rest.map(id=>`<li><a href="#${id}">${esc(st[id].hl)}</a></li>`).join('')}</ul></div>`:''}</div></div>`}
const root=document.documentElement;
const hashNow=()=>{try{return decodeURIComponent(location.hash.slice(1))}catch(e){return ''}};
const jump=y=>scrollTo({top:y,left:0,behavior:'instant'});
let prevH=hashNow(),leftH='',leftY=0;
function route(){
 const h=hashNow();
 if(isArt(h)){if(!mag.hidden){leftY=scrollY;leftH=prevH}
  stopAll();shut();mag.hidden=true;art.hidden=false;art.innerHTML=page(h);paintSnd();jump(0);root.classList.add('opened');prevH=h;return}
 const was=mag.hidden;art.hidden=true;mag.hidden=false;
 if(was){const t=h&&h!==leftH&&document.getElementById(h);
  if(t)t.scrollIntoView({behavior:'instant'});else jump(h===leftH?leftY:0)}
 prevH=h}

/* sound: recorded page turns, played only when a page is turned. The switch is the speaker button. */
const CLIPS={turn:'sfx/turn.mp3',back:'sfx/turn-back.mp3',leaf:'sfx/leaf.mp3'},VOL={turn:.7,back:.62,leaf:.5};
let quiet=false,ac=null;const raw={},buf={};
try{quiet=localStorage.getItem('tsb-sound')==='off'}catch(e){}
function fetchClips(){for(const k in CLIPS)raw[k]=raw[k]||fetch(CLIPS[k]).then(x=>x.ok?x.arrayBuffer():Promise.reject(new Error(k)))}
function arm(){
 if(quiet)return;
 if(!ac){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  try{ac=new AC()}catch(e){return}
  fetchClips();for(const k in CLIPS)buf[k]=raw[k].then(b=>new Promise((ok,no)=>ac.decodeAudioData(b,ok,no))).catch(()=>null)}
 if(ac.state!=='running')ac.resume().catch(()=>{})}
function sfx(k){
 if(quiet||!ac||!buf[k])return;const t=performance.now();
 const play=b=>{if(quiet||performance.now()-t>320)return;
  const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;s.playbackRate.value=.94+Math.random()*.12;g.gain.value=VOL[k];s.connect(g);g.connect(ac.destination);s.start()};
 buf[k].then(b=>{if(!b)return;if(ac.state==='running')play(b);else ac.resume().then(()=>play(b)).catch(()=>{})})}
['pointerup','touchend','click','keydown'].forEach(ev=>addEventListener(ev,arm,{capture:true,passive:true}));
function paintSnd(){document.querySelectorAll('.snd').forEach(b=>{b.setAttribute('aria-pressed',String(!quiet));b.title=quiet?'Sound is off':'Sound is on'})}
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.snd');if(!b)return;
 quiet=!quiet;try{localStorage.setItem('tsb-sound',quiet?'off':'on')}catch(e){}
 paintSnd();if(!quiet){arm();sfx('leaf')}});
paintSnd();
if(!quiet)setTimeout(()=>{try{fetchClips()}catch(e){}},1500);

/* a page turn: opening a story turns the page forward, going back turns it back; a jump to a section only rustles */
const calm=matchMedia('(prefers-reduced-motion: reduce)');let turnNo=0;
function turn(){
 const h=hashNow(),to=isArt(h),from=mag.hidden;
 if(!to&&!from){if(h!==prevH&&document.getElementById(h||'top'))sfx('leaf');route();return}
 sfx(to?'turn':'back');
 if(!document.startViewTransition||calm.matches){route();return}
 const n=++turnNo;root.dataset.turn=to?'fwd':'back';
 const done=()=>{if(n===turnNo)delete root.dataset.turn};
 try{document.startViewTransition(route).finished.then(done,done)}catch(e){done();route()}}
addEventListener('hashchange',turn);route();

/* opening: the closed magazine opens on its spine. A tap opens it at once, with the sound. */
const splash=$('#splash');
if(splash){
 if(getComputedStyle(splash).display==='none'){splash.remove();root.classList.add('opened')}
 else{
  /* the cover waits, closed, until this script has drawn the issue; time already spent waiting comes off the pause */
  const lag=Math.min(620,Math.max(0,performance.now()-(window.TSB_T0||performance.now())));
  root.style.setProperty('--t0',(.95-lag/1000).toFixed(2)+'s');root.classList.remove('hold');
  const opening=()=>splash.getAnimations().find(x=>x.animationName==='open');
  {const a=opening();if(a&&lag>40)a.currentTime=lag}
  splash.addEventListener('animationend',e=>{if(e.animationName==='open')splash.remove()});
  splash.addEventListener('pointerup',()=>{const a=opening();if(a&&a.currentTime<620){a.currentTime=620;sfx('turn')}});
  setTimeout(()=>root.classList.add('opened'),3600)}}

/* the tabs: the small logo appears once the masthead has scrolled away, and the tab of the block on screen is underlined */
if('IntersectionObserver' in window){
 const tabsEl=$('#tabs');
 new IntersectionObserver(([e])=>{const on=!e.isIntersecting&&e.boundingClientRect.top<0;tabsEl.classList.toggle('stuck',on);tabsEl.querySelector('.home').tabIndex=on?0:-1}).observe($('#top'));
 const where=new Map();TABS.forEach(([id])=>{const el=document.getElementById(id==='top'?'top-news':id);if(el)where.set(el,id)});
 const setTab=id=>{tabsS.querySelectorAll('a').forEach(a=>{const on=a.dataset.tab===id;
  if(on===a.hasAttribute('aria-current'))return;
  if(on){a.setAttribute('aria-current','true');tabsS.scrollTo({left:a.offsetLeft-tabsS.offsetLeft-(tabsS.clientWidth-a.offsetWidth)/2,behavior:calm.matches?'auto':'smooth'})}else a.removeAttribute('aria-current')})};
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)setTab(where.get(e.target))}),{rootMargin:'-40% 0px -59% 0px'});
 where.forEach((id,el)=>io.observe(el))}
})();
