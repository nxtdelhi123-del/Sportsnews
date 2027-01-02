(function(){
const T=window.TSB||{},I=T.issue,S=T.scores||{live:[],results:[],next:[]},D=T.desk||{notes:[],fixtures:[]},R=T.reels||[];
/* the wire and the ratings are extras: a copy of the site without those two files still draws */
let W=T.wire&&Array.isArray(T.wire.items)?T.wire:{items:[]};
const RT=T.ratings&&Array.isArray(T.ratings.games)?T.ratings:{games:[],xi:{}};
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
const dayLow=d=>{const x=dayOf(d);return /^(Today|Tomorrow|Yesterday)$/.test(x)?x.toLowerCase():x};
const dm=d=>fmt(d,{weekday:'short',day:'numeric',month:'short'});
const ago=d=>{const m=Math.round((Date.now()-new Date(d))/6e4);return m<1?'Just now':m<60?m+' min ago':m<720?Math.round(m/60)+' hr ago':dayOf(d)};
/* a match about to start counts down */
const soon=at=>{const d=new Date(at)-Date.now();return d>0&&d<=36e5?'Starts in '+Math.max(1,Math.round(d/6e4))+' min':d<=0&&d>-6e5?'Starting now':when(at)};
/* a cricket score carries its overs in brackets: "159/2 (17.4/20 ov, target 156)" is shown as the score, with the rest small */
const split=s=>{const m=/^(.*?)\s*\((.*)\)\s*$/.exec(String(s||''));return m?[m[1],m[2]]:[String(s||''),'']};
/* marks out of ten: green for an 8 or better, pale green from 7, plain from 6, pale red below */
const mk=(r,i)=>`<span class="mk${r==null?' none':r>=8?' a':r>=7?' b':r<6?' d':''}"${i!=null?` style="--i:${i}"`:''}>${r==null?'–':Number(r).toFixed(1)}</span>`;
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
const xiF=RT.xi&&RT.xi.football,xiC=RT.xi&&RT.xi.cricket,teamName=xiF||!xiC?'Team of the week':'Team of the series';
const TABS=[['top','Home'],['live','Live scores'],['highlights',notes.length?'Highlights':'The wire'],['ratings','Player ratings'],['team',teamName],['watch','Reels']].concat(secs.map(k=>[k,secName(k)]),[['unseen-india','Unseen India'],['over-and-out','Over and Out']])
 .filter(t=>(t[0]!=='highlights'||notes.length||W.items.length)&&(t[0]!=='ratings'||RT.games.length)&&(t[0]!=='team'||xiF||xiC));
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
 $('#hl-box').hidden=!notes.length;
 $('#wire').innerHTML=notes.slice(0,8).map(n=>{const r=reelOf(n);
  return `<li><time datetime="${esc(n.at)}">${clock(n.at)}<span>${dayOf(n.at)}</span></time>${n.to&&isArt(n.to)?`<a class="t" href="#${esc(n.to)}">${esc(n.text)}</a>`:`<span class="t">${esc(n.text)}</span>`}${r?`<button type="button" class="hp" data-reel="${esc(r.id)}" aria-label="Play the reel: ${esc(r.title)}"><img src="reels/${esc(r.id)}.jpg" alt="" loading="lazy" width="54" height="96"><i>${PLAY}</i></button>`:''}</li>`}).join('')}

/* the ticker: what is live, our own lines, the wire's headlines, results and what is coming, moving right to left.
   It is written twice over so that it can loop; the second copy is hidden from screen readers. */
const tickEl=$('#tick'),tickBox=$('#ticker');let deskNow=S,tickKey='';
const okUrl=u=>/^https:\/\/([a-z0-9-]+\.)*(espn\.com|espn\.in|espncricinfo\.com)\//.test(u||'');
function drawTick(){
 const S=deskNow,now=Date.now(),out=[];
 const line=(m,full)=>m.fixture?`${m.league}: ${m.title}${m.detail&&m.state&&m.state!=='pre'?', '+m.detail:''}`:`${m.a.n} ${full?m.a.s:split(m.a.s)[0]}, ${m.b.n} ${full?m.b.s:split(m.b.s)[0]}`;
 (S.live||[]).slice(0,4).forEach(m=>out.push(['Live',line(m,1)+(m.status&&!/^live$/i.test(m.status)?' ('+m.status+')':''),'#live']));
 const news=notes.slice(0,4).map(n=>({at:n.at,k:'Sports Binge',t:n.text,u:n.to&&isArt(n.to)?'#'+n.to:''})).concat(W.items.filter(x=>okUrl(x.u)).slice(0,8).map(x=>({at:x.at,k:x.by||'ESPN',t:x.t,u:x.u,ext:1}))).sort((a,b)=>new Date(b.at)-new Date(a.at));
 const fxDone=(D.fixtures||[]).filter(f=>f.done&&+new Date(f.at)>now-36*36e5).map(f=>Object.assign({fixture:1,state:'post'},f));
 const seen={},res0=(S.results||[]),res=fxDone.concat(res0.filter(m=>!seen[m.sport]&&(seen[m.sport]=1)),res0.filter(m=>seen[m.sport]++>1)).slice(0,6);
 const coming=(S.next||[]).concat((D.fixtures||[]).filter(f=>!f.done&&+new Date(f.at)>now).map(f=>Object.assign({fixture:1},f))).sort((a,b)=>new Date(a.at)-new Date(b.at)).slice(0,4);
 for(let i=0;i<8;i++){
  const n=news[i],r=res[i],c=coming[i];
  if(n)out.push([n.k,n.t,n.u,n.ext]);
  if(r)out.push(['Result',line(r),'#live']);
  if(c)out.push([(dayOf(c.at)==='Today'?'':dayOf(c.at)+' ')+clock(c.at),c.fixture?`${c.sport}: ${c.league}, ${c.title}`:`${c.a.n} v ${c.b.n}`,'#live'])}
 /* the label says Live only while something is */
 {const lab=$('#tick-lab'),on=(S.live||[]).length>0;lab.classList.toggle('on',on);lab.lastElementChild.textContent=on?'Live':'Latest'}
 const key=JSON.stringify(out);if(key===tickKey)return;tickKey=key;
 const item=(x,again)=>`<li${again?' class="again" aria-hidden="true"':''}><b>${esc(x[0])}</b>${x[2]?`<a href="${esc(x[2])}"${x[3]?' target="_blank" rel="noopener"':''}${again?' tabindex="-1"':''}>${esc(x[1])}</a>`:esc(x[1])}</li>`;
 /* the place the ticker has reached is kept when its lines change */
 const an=tickEl.getAnimations?tickEl.getAnimations()[0]:null,was=parseFloat(tickEl.style.getPropertyValue('--dur'))||0;
 const at=an&&was&&an.currentTime!=null?(an.currentTime/1000%was)/was:0;
 tickEl.innerHTML=out.map(x=>item(x)).join('')+out.map(x=>item(x,1)).join('');
 const dur=Math.max(40,Math.round(tickEl.scrollWidth/2/52)||60);
 tickEl.style.setProperty('--dur',dur+'s');tickEl.classList.toggle('run',out.length>1);
 if(an&&at)try{an.currentTime=at*dur*1000}catch(e){}
 tickBox.hidden=!out.length}
{const pb=$('#tick-pause');pb.addEventListener('click',()=>{const p=tickBox.classList.toggle('paused');pb.setAttribute('aria-pressed',String(p));pb.setAttribute('aria-label',p?'Start the ticker again':'Pause the ticker')})}

/* the wire: ESPN's and ESPNcricinfo's newest headlines. Every one opens on their site, in a new tab. */
let wireSeen=null;
function drawWire(w){
 if(w&&Array.isArray(w.items))W=w;
 const items=W.items.filter(x=>okUrl(x.u)).slice(0,9);
 $('#nw-box').hidden=!items.length;$('#two').classList.toggle('solo',!items.length||!notes.length);
 $('#highlights').hidden=!items.length&&!notes.length;
 $('#nw').innerHTML=items.map(x=>`<li${wireSeen&&!wireSeen.has(x.id)?' class="new"':''}><time datetime="${esc(x.at)}">${ago(x.at)}</time><div><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a><small><b>${esc(x.s)}</b>${esc(x.by||'ESPN')}</small></div></li>`).join('');
 wireSeen=new Set(W.items.map(x=>x.id));drawTick()}

/* live scores: drawn from data/scores.js, and drawn again whenever a score changes */
const CHIPS=['Cricket','Football','F1','Tennis','IPL'],LOW={F1:'Formula 1',IPL:'IPL',UFC:'UFC'},UNIT={F1:'session',Chess:'game'};
const chips=$('#chips'),seenScore=new Map();let sportSel='all',live=null;
const isIPL=m=>/indian premier league|\bipl\b/i.test(m.league||'');
const pass=m=>sportSel==='all'||(sportSel==='IPL'?isIPL(m):m.sport===sportSel);
const gameOf=Object.fromEntries(RT.games.map(g=>[g.id,g]));
function drawDesk(S,same){
deskNow=S;const now=Date.now();
/* hand-written fixtures: one still to come sits under Coming up until 3 hours after its start; one marked "done" is a result and sits on top of Results for 36 hours */
const fxAll=(D.fixtures||[]).map(f=>Object.assign({fixture:1},f));
const fx=fxAll.filter(f=>!f.done&&+new Date(f.at)>now-3*36e5),fxDone=fxAll.filter(f=>f.done&&+new Date(f.at)>now-36*36e5);
const liveL=S.live||[],resL=fxDone.concat(S.results||[]),nextL=(S.next||[]).concat(fx).sort((a,b)=>new Date(a.at)-new Date(b.at)),every=liveL.concat(resL,nextL);
/* a line whose score has changed since it was last drawn flashes once */
const key=m=>m.id+'|'+(m.p||''),changed=new Set();
if(!same)every.forEach(m=>{if(m.fixture||!m.id)return;const v=m.a.s+'|'+m.b.s+'|'+m.state;if(seenScore.has(key(m))&&seenScore.get(key(m))!==v)changed.add(key(m));seenScore.set(key(m),v)});
/* the marks can be opened for a football or cricket match that has started: from data/ratings.js, or worked out on the spot by live.js */
const rateable=m=>!m.fixture&&m.state!=='pre'&&!!(gameOf[m.id]||(live&&live.rate&&(/^soccer\//.test(m.p||'')||(m.sport==='Cricket'&&m.sid))));
const side=x=>{const v=split(x.s);return `<span class="tm${x.w?' w':''}">${esc(x.n)}${v[1]?`<small>${esc(v[1])}</small>`:''}</span><span class="sc${x.w?' w':''}">${esc(v[0])}</span>`};
const fxStat=m=>m.done||m.state==='post'?'Result, '+dayLow(m.at):m.state==='in'?'On now':when(m.at);
const sb=m=>m.fixture?`<li class="sb${m.state==='in'?' on':''}"><span class="lg">${esc(m.sport)}, ${esc(m.league)}</span><span class="tm w">${esc(m.title)}</span><span class="sc"></span><span class="st">${m.state==='in'?'<i class="dot"></i>':''}${fxStat(m)}${m.detail?'. '+esc(m.detail):''}${m.to?`.<a href="#${esc(m.to)}">Read more</a>`:''}</span></li>`
 :`<li class="sb${m.state==='in'?' on':''}${changed.has(key(m))?' flash':''}"><span class="lg">${esc(m.sport)}, ${esc(m.league)}</span>${side(m.a)}${side(m.b)}<span class="st">${m.state==='in'?'<i class="dot"></i>':''}${m.state==='pre'?`<span data-at="${esc(m.at)}"${/^Start/.test(soon(m.at))?' class="soon"':''}>${soon(m.at)}</span>`:esc(m.status||(m.state==='in'?'Live':'Result'))+(m.state==='post'?', '+dayLow(m.end||m.at):'')}${rateable(m)?`<button type="button" class="rt" data-rate="${esc(m.id)}">Player ratings</button>`:''}</span></li>`;
/* the sport chips: the five the desk always carries, then any other sport that has a line today */
const sports=CHIPS.concat(every.map(m=>m.sport).filter((s,i,a)=>CHIPS.indexOf(s)<0&&a.indexOf(s)===i));
if(sportSel!=='all'&&sports.indexOf(sportSel)<0)sportSel='all';
chips.innerHTML=['all'].concat(sports).map(s=>`<button type="button" data-sport="${esc(s)}" aria-pressed="${s===sportSel}">${s==='all'?'All sport':esc(s)}${s!=='all'&&liveL.some(m=>s==='IPL'?isIPL(m):m.sport===s)?'<i class="dot"></i>':''}</button>`).join('');
const low=LOW[sportSel]||sportSel.toLowerCase(),unit=UNIT[sportSel]||'match',later=(S.later||[]).find(e=>e.sport===sportSel);
const laterText=e=>e.race?`Next race: ${e.title}${e.detail?', '+e.detail:''}. First practice is on ${dm(e.at)} at ${clock(e.at)} IST, the race on ${dm(e.race)} at ${clock(e.race)} IST.`:`Next: ${e.title}, from ${dm(e.at)}. ${e.detail}.`;
const none=sportSel==='all'?['Nothing is live right now.','No results yet today.','Nothing scheduled in the next two days.']
 :[`No ${low} ${unit} is on right now.`,`No ${low} result in the last two days.`,later?laterText(later):sportSel==='IPL'?'No IPL match in the next two days. IPL scores appear here as soon as the season starts.':`No ${low} ${unit} in the next two days.`];
const lists={live:liveL.filter(pass),res:resL.filter(pass),next:nextL.filter(pass)};
[['#c-live','live'],['#c-res','res'],['#c-next','next']].forEach(([sel,k],i)=>{$(sel).innerHTML=lists[k].length?lists[k].map(sb).join(''):`<li class="none">${esc(none[i])}</li>`});
const at=S.checked||S.updated;
if(at)$('#stamp').textContent=`${S.checked?'Straight from ESPN, last checked at':'Scores from ESPN, updated at'} ${clock(at)} IST on ${fmt(at,{weekday:'long',day:'numeric',month:'long'})}.${live?' The scores refresh by themselves while you read.':''}`;
{const t=tabsS.querySelector('[data-tab=live]');if(t)t.classList.toggle('on',liveL.length>0)}
seg.querySelectorAll('button').forEach(b=>{b.querySelector('i').textContent=lists[b.dataset.col].length||''});
cols.querySelectorAll('.col').forEach(c=>{c.querySelector('h3 i').textContent=lists[c.dataset.col].length||''});
if(!segSet||same==='chip'){segSet=true;segMine=false;showCol(lists.live.length?'live':lists.res.length?'res':'next')}
else if(lists.live.length&&!hadLive&&!segMine)showCol('live');
hadLive=lists.live.length>0;
cols.classList.toggle('quiet',!lists.live.length);{const q=$('#quiet');q.classList.toggle('show',!lists.live.length);q.textContent=lists.live.length?'':none[0]+` A ${unit} moves to the top of this desk the moment it starts.`}
drawTick();
}
/* on a phone the three lists share one place, and a switch picks which one shows. A match that starts while the
   page is open brings up On now, unless the reader has picked a list themselves (segMine) */
const seg=$('#seg'),cols=$('#cols');let segSet=false,segMine=false,hadLive=false;
function showCol(k){cols.dataset.show=k;seg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.col===k)))}
seg.addEventListener('click',e=>{const b=e.target.closest('button');if(b){segMine=true;showCol(b.dataset.col)}});
chips.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sportSel=b.dataset.sport;drawDesk(deskNow,'chip');const n=chips.querySelector('[aria-pressed=true]');if(n)n.focus({preventScroll:true})});
drawWire();drawDesk(S);
setInterval(()=>{if(document.hidden)return;
 document.querySelectorAll('[data-at]').forEach(e=>{const t=soon(e.dataset.at);if(e.textContent!==t)e.textContent=t;e.classList.toggle('soon',/^Start/.test(t))});
 document.querySelectorAll('#nw time').forEach(e=>{const t=ago(e.dateTime);if(e.textContent!==t)e.textContent=t})},30000);
/* A page that stays open re-reads data/scores.js and data/wire.js every 3 minutes. Where the site build switched
   the live layer on (window.TSB_LIVE, not in the preview copy), live.js also asks ESPN itself: every 20 seconds
   while a match is on, and for the wire every 3 minutes. */
const reread=(file,name,then)=>fetch('data/'+file,{cache:'no-store'}).then(r=>r.ok?r.text():'').then(t=>{const k='window.TSB.'+name+'=',i=t.indexOf(k);if(i>=0)then(JSON.parse(t.slice(i+k.length).trim().replace(/;$/,'')))}).catch(()=>{});
let stampAt=S.updated,wireAt=W.updated;
setInterval(()=>{if(document.hidden)return;
 reread('scores.js','scores',s=>{if(s.updated&&s.updated!==stampAt){stampAt=s.updated;live?live.adopt(s):drawDesk(s)}});
 if(!live)reread('wire.js','wire',w=>{if(w.updated&&w.updated!==wireAt){wireAt=w.updated;drawWire(w)}})},180000);
if(window.TSB_LIVE&&S.pool)import('./live.js').then(m=>{live=m.start(S,{desk:drawDesk,wire:drawWire,have:W});drawDesk(deskNow,true)}).catch(()=>{});

/* player ratings: a card for each key game, and every mark of a game in a pop-up */
const HOW={Football:'How we mark: every player starts on 6. Goals, assists, shots on target, saves and clean sheets add to it; cards, own goals, goals conceded and a defeat take away. A substitute who played under ten minutes is not marked. The formula reads ESPN’s match figures, so it cannot see passing, tackling or work off the ball.',
 Cricket:'How we mark: every player starts on 6. Runs count for more when they came quickly, wickets for more when they came cheaply, and catches and stumpings add a little; a win adds, a defeat takes away. The scale changes with the length of the match. The formula reads ESPN’s scorecard, so it cannot see the pitch, the pressure or a dropped catch.'};
const gTitle=g=>`${g.a.n} ${split(g.a.s)[0]}, ${g.b.n} ${split(g.b.s)[0]}`;
const gRes=g=>(g.st==='FT'?'Full time':g.st)+(g.state==='post'?', '+dayLow(g.at):'');
const gRow=x=>{const v=split(x.s);return `<span${x.w?' class="w"':''}>${esc(x.n)}${v[1]?`<small>${esc(v[1])}</small>`:''}</span><b${x.w?' class="w"':''}>${esc(v[0])}</b>`};
function gameCard(g){
 const s=g.star;if(!s)return '';
 const rest=g.a.pl.map(p=>[p,g.a]).concat(g.b.pl.map(p=>[p,g.b])).filter(x=>x[0].r!=null&&x[0].n!==s.n).sort((x,y)=>y[0].r-x[0].r).slice(0,3);
 return `<article class="game"><p class="lg">${esc(g.comp)}${g.note?', '+esc(g.note):''}</p><div class="score">${gRow(g.a)}${gRow(g.b)}</div><p class="res">${esc(gRes(g))}</p>
<div class="star">${mk(s.r,0)}<div><strong>${esc(s.n)}</strong><span>${esc([s.team,s.l].filter(Boolean).join(', '))}</span></div></div>
<ol class="top4">${rest.map((x,j)=>`<li><div>${esc(x[0].n)} <span>${esc(x[0].l||x[1].n)}</span></div>${mk(x[0].r,j+1)}</li>`).join('')}</ol>
<button type="button" class="go" data-game="${esc(g.id)}">All the marks</button></article>`}
$('#ratings').hidden=!RT.games.length;
$('#games').innerHTML=RT.games.map(gameCard).join('');
const mdl=$('#match'),mIn=$('#match-in');
function showGame(g){
 const sideH=x=>`<div class="side"><h4>${esc(x.n)}</h4><ol>${x.pl.map(p=>`<li><div><b>${esc(p.n)}${p.g?`<i>${esc(p.g)}</i>`:''}${p.sub?'<i>SUB</i>':''}</b>${p.l?`<span>${esc(p.l)}</span>`:''}</div>${mk(p.r)}</li>`).join('')}</ol></div>`;
 mIn.innerHTML=`<p class="lg">${esc(g.comp)}${g.note?', '+esc(g.note):''}</p><h3>${esc(gTitle(g))}</h3><p class="res">${g.state==='post'?esc(gRes(g)):'Still being played. These are the marks so far.'}</p><div class="sides">${sideH(g.a)}${sideH(g.b)}</div><p class="how">${HOW[g.sport]||''}</p>`;
 if(!mdl.open&&mdl.showModal)mdl.showModal();mdl.scrollTop=0}
const wait=t=>{mIn.innerHTML=`<p class="wait">${t}</p>`;if(!mdl.open&&mdl.showModal)mdl.showModal()};
function openMarks(id){
 if(!mdl.showModal)return;
 if(gameOf[id])return showGame(gameOf[id]);
 const m=(deskNow.live||[]).concat(deskNow.results||[],deskNow.pool||[]).find(x=>x.id===id);
 if(!m||!live||!live.rate)return;
 wait('Working out the marks…');
 live.rate(m).then(g=>{if(!mdl.open)return;if(!g)return wait('ESPN has not published the figures for this match yet. Try again in a few minutes.');if(g.state==='post')gameOf[id]=g;showGame(g)},()=>{if(mdl.open)wait('The marks could not be worked out just now. Try again in a minute.')})}
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-rate],[data-game]');if(b)openMarks(b.dataset.rate||b.dataset.game)});
const shutM=()=>{if(mdl.open)mdl.close()};
mdl.addEventListener('click',e=>{if(e.target===mdl||e.target.closest('.x'))shutM()});

/* team of the week (football, on a pitch) and team of the series (cricket, on a team sheet): picked from the marks by tools/update-extras.mjs */
{let n=0;
 const pitch=x=>`<div><h3 class="xi-h">${esc(x.title)}</h3><p class="xi-s">${esc(x.sub)} Each player’s best match of the week counts, in a <span class="nb">${esc(x.shape)}</span>.</p>
<div class="pitch"><i class="pbox t"></i><i class="pbox b"></i>${x.rows.map(r=>`<div class="prow">${r.map(p=>`<div class="pl" style="--i:${n++}">${mk(p.r)}<b>${esc(p.n)}</b><span>${esc(p.ab||p.club)}</span></div>`).join('')}</div>`).join('')}</div>
<ol class="why">${[].concat(...x.rows).map(p=>`<li><div>${esc(p.n)} <span>${esc(p.club)}, ${esc(p.l)}</span></div><em>${Number(p.r).toFixed(1)}</em></li>`).join('')}</ol></div>`;
 const sheet=x=>`<div><h3 class="xi-h">${esc(x.title)}</h3><p class="xi-s">${esc(x.sub)} The mark is each player’s average over the series.</p>
<ol class="card11">${x.list.map((p,i)=>`<li><i>${i+1}</i><div><b>${esc(p.n)}<small>${esc(p.ab||p.team)}</small></b><span>${esc(p.role)}, ${esc(p.l)}</span></div>${mk(p.r,i)}</li>`).join('')}</ol></div>`;
 $('#team').hidden=!xiF&&!xiC;$('#team-h').textContent=teamName;
 $('#xi').className='xi-grid'+(xiF&&xiC?'':' one');
 $('#xi').innerHTML=(xiF?pitch(xiF):'')+(xiC?sheet(xiC):'')}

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

/* unseen india: saffron, white and green bands, as on the series' covers */
const facts=u=>u.facts?`<div class="facts">${u.facts.map(f=>`<div><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('')}</div>`:'';
const u0=I.unseen[0];
$('#ui').innerHTML=`<div class="band s"><div class="wrap"><span class="ui-kick">Presented by Aditya Soni</span>
<div class="ui-head"><h2 class="ui-title">Unseen<br>India</h2><p class="ui-no" aria-hidden="true"><small>NO.</small><b>${u0.n}</b></p></div>
<p class="ui-sub">The Indian athletes you should already know. A new one every day.</p></div></div>
<div class="band w"><div class="wrap ui-top"><div class="ui-lead"><p class="ui-name">${esc(u0.name)}</p><span class="ui-tag">No. ${u0.n}, ${esc(u0.tag)}</span><h3>${esc(u0.hl)}</h3><p class="sf">${esc(u0.sf)}</p>${facts(u0)}<a class="btn" href="#${u0.id}">Read No. ${u0.n}</a></div>
<div class="flag" aria-hidden="true"><div class="s"><p class="no">No. ${u0.n}</p></div><div class="w"><div><p class="nm">${esc(u0.name)}</p><p class="tg">${esc(u0.tag)}</p></div></div><div class="g"><p>${u0.facts?esc(u0.facts[0][0]+' '+u0.facts[0][1]):''}</p></div></div></div></div>
<div class="band g"><div class="wrap"><p class="ui-more">Earlier in the series</p>
<div class="ui-list">${I.unseen.slice(1).map(u=>`<a href="#${u.id}"><span class="k">${u.n}</span><strong>${esc(u.hl)}</strong><span>${esc(u.name)}. ${esc(u.tag)}</span></a>`).join('')}</div>
<details class="arch"><summary>Every earlier athlete, No. ${I.archive[0][0]} to No. ${I.archive[I.archive.length-1][0]}</summary><ol>${I.archive.map(a=>`<li><b>${a[0]}</b><div>${esc(a[1])} <span>${esc(a[2])}</span></div></li>`).join('')}</ol></details></div></div>`;

/* over and out: night sky, the red ball, yellow for the ball in play */
const O=I.oao,cur=O.tracker.find(o=>o.now)||O.tracker[0],ov=cur.b.split('.')[0],b0=O.balls[0];
const tcls=o=>o.now?'now':o.t==='next'?'next':o.t==='open'?'open':'done';
const kinds=O.tracker.map(o=>String(o.ty||'').replace(/,?\s*part\s*\d+$/i,'')).filter((t,i,a)=>t&&a.indexOf(t)===i).slice(0,3);
$('#oao').innerHTML=`<div class="oao-head"><span class="cball" aria-hidden="true"></span><div><h2 class="oao-title">Over and Out</h2><p class="oao-with">Vinol’s cricket series, one ball at a time</p>
<div class="oao-tags">${kinds.map(k=>`<span>${esc(k)}</span>`).join('')}</div></div></div>
<p class="oao-line">Over ${esc(ov)}, <b>ball ${esc(cur.b.split('.')[1]||cur.b)}</b></p>
<ol class="trk" aria-label="Over ${esc(ov)}">${O.tracker.filter(o=>o.b.split('.')[0]===ov).map(o=>`<li class="${tcls(o)}"><span class="ball">${esc(o.b)}</span><b>${esc(o.now?'This ball: '+o.ty:o.ty)}</b><span>${esc(o.tp)}</span></li>`).join('')}</ol>
<div class="oao-grid"><div><h3 class="q">${esc(b0.hl)}</h3>${meta(b0.chip,b0.when)}${b0.clues?`<ol class="clues">${b0.clues.map(c=>`<li><span>${esc(c)}</span></li>`).join('')}</ol>`:''}<p class="after">${b0.body.map(esc).join(' ')}</p><a class="btn" href="#${ballId(b0.b)}">Open ball ${esc(b0.b)}</a></div>
<aside class="sheet"><h3><b>Janta Ki XI</b><small>India’s 2027 World Cup team, as voted</small></h3><ol>${O.xi.map(r=>`<li class="${esc(r[4])}"><b>${esc(r[0])}</b><strong>${esc(r[2])}</strong><em>${esc(r[1])}${r[3]?'. '+esc(r[3]):''}</em></li>`).join('')}</ol></aside></div>
<div class="balls">${O.balls.slice(1).map(b=>`<a href="#${ballId(b.b)}"><span class="k">${esc(b.b)}</span><strong>${esc(b.hl)}</strong><span>${esc([b.chip,b.when.replace(/^Ball [\d.]+,?\s*/,'')].filter(Boolean).join('. '))}</span></a>`).join('')}</div>`;

/* story pages, and the page that lists every story of one sport */
const SND=`<button type="button" class="snd" aria-pressed="true" aria-label="Page-turn sound" title="Sound is on"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.6h2.8L10 4v12l-4.2-3.6H3z"/><path class="w" d="M12.8 7.3c.9.7 1.4 1.6 1.4 2.7s-.5 2-1.4 2.7M15 5.1c1.5 1.3 2.3 2.9 2.3 4.9s-.8 3.6-2.3 4.9"/><path class="x" d="m13.2 7.6 4.8 4.8m0-4.8-4.8 4.8"/></svg></button>`;
const mag=$('#mag'),art=$('#art');
const mark=`<a href="#top" aria-label="Back to the front page"><img src="img/wordmark.png" alt="The Sports Binge" width="544" height="363"></a>`;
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
  stopAll();shut();shutM();mag.hidden=true;art.hidden=false;art.innerHTML=page(h);paintSnd();jump(0);root.classList.add('opened');prevH=h;return}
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
 where.forEach((id,el)=>io.observe(el));
 /* the marks and the players of a block arrive as it scrolls into view */
 const so=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');so.unobserve(e.target)}}),{rootMargin:'0px 0px -10% 0px'});
 document.querySelectorAll('.see').forEach(el=>so.observe(el))}
else document.querySelectorAll('.see').forEach(el=>el.classList.add('seen'));
})();
