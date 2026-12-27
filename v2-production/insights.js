/* V2.2: read-only analytics from public V2 records. No input/schema changes. */
const NZInsights=(()=>{
'use strict';
const A=NZAnalysis, isInt=n=>Number.isSafeInteger(n)&&n>=0, codes=new Set(['B','S','K','F','X','H']), hit=A.hit, ks=new Set(['k','drop']), strike=new Set(['S','K','F','X']);
const halfName=h=>Math.floor(h/2)+1+'回'+(h%2?'裏':'表');
const validHalf=h=>isInt(h)&&h<=1000, validSide=t=>t===0||t===1;
const name=(x,id)=>x.names?.[id]||'選手不明';
const date=g=>day(g.date);
const exactScore=s=>Array.isArray(s?.score)&&s.score.length===2&&s.score.every(q=>q?.exact===true&&isInt(q.min))?s.score.map(q=>q.min):null;
const validFrames=x=>{const a=x?.replayFrames;if(!Array.isArray(a)||!a.length||!a.every((f,i)=>f&&isInt(f.seq)&&(!i||f.seq>a[i-1].seq)))return [];return a};
const bySeq=x=>{const out=new Map(),bad=new Set();for(const p of x?.pa||[]){if(!p||!isInt(p.seq)||p.seq===0)continue;if(out.has(p.seq)){bad.add(p.seq);continue}out.set(p.seq,p)}for(const q of bad)out.delete(q);return out};
function paMatches(p,f){return p&&f?.kind==='play'&&p.seq===f.seq&&p.h===f.before?.half&&p.t===f.before?.team&&p.id===f.before?.batter&&p.result===f.result&&Object.hasOwn(A.labels,p.result)&&p.result!=='unknown'}
function validPitchFrame(f){return ['pitch','play'].includes(f.kind)&&codes.has(f.pitch)&&(f.kind!=='play'||f.pitchMissing===false)&&validHalf(f.before?.half)&&validSide(f.before.team)&&typeof f.before.pitcher==='string'&&f.before.pitcher.startsWith((1-f.before.team)+'-')}
const samePA=(a,b)=>a&&b&&a.half===b.half&&a.team===b.team&&a.order===b.order&&a.batter===b.batter;
function pitchData(games,team=0,pid=''){
 const innings=new Map(),details=[],matches=[],pitchers=new Map(),gamesWith=new Set();let pitchTotal=0,expectedP=0,expectedKnown=true,coverageGap=0,matched=0,expectedBF=0,expectedBFKnown=true;
 const chosen=(t,id)=>t===team&&(!pid||pid===id);
 const put=(h)=>{const no=Math.floor(h/2)+1;if(!innings.has(no))innings.set(no,{inning:no,pitches:0,missing:0,halves:new Set()});return innings.get(no)};
 const totals={P:0,BF:0,H:0,BB:0,K:0,AB:0}, keys=Object.keys(totals);
 for(const g of games){
  if(!g.recorded||!g.x)continue;
  const x=g.x,frames=validFrames(x),pa=bySeq(x);
  const source=(x.pitching||[]).filter(r=>chosen(r.t,r.id));
  if(source.length){gamesWith.add(g.id);if(x.gaps?.[1-team]||source.some(r=>r.counts?.pitchPartial||r.counts?.partial)||!frames.length)coverageGap++}
  for(const r of source){const c=r.counts||{};let v=pitchers.get(r.id);if(!v){v={id:r.id,name:name(x,r.id),games:0,partial:false,...Object.fromEntries(keys.map(k=>[k,0]))};pitchers.set(r.id,v)}v.games++;v.partial||=!!(c.partial||c.pitchPartial||x.gaps?.[1-team]);
   for(const k of keys){if(isInt(c[k])){totals[k]+=c[k];if(v[k]!==null)v[k]+=c[k]}else {v[k]=null;v.partial=true;if(k==='P')expectedKnown=false;if(k==='BF')expectedBFKnown=false}}
   if(isInt(c.P))expectedP+=c.P;else expectedKnown=false;if(isInt(c.BF))expectedBF+=c.BF;
  }
  // A full plate appearance needs an uninterrupted sequence, same batter and same pitcher for every pitch.
  let pending=[],bad=false,origin=null;
  const reset=()=>{pending=[];bad=false;origin=null};
  for(const f of frames){const b=f.before;
   if(origin&&!samePA(origin,b))reset();
   if(f.kind==='gap'||f.kind==='finalOnly'||f.kind==='pitchGap'){if(validHalf(b?.half)&&validSide(b.team)&&chosen(1-b.team,b.pitcher)){const i=put(b.half);i.missing++;i.halves.add(g.id+':'+b.half)}bad=true;continue}
   if(validPitchFrame(f)){
    if(!origin)origin=b;
    pending.push(f);
    if(chosen(1-b.team,b.pitcher)){const i=put(b.half);i.pitches++;i.halves.add(g.id+':'+b.half);pitchTotal++}
   }else if(f.kind==='play'&&validHalf(b?.half)&&validSide(b.team)&&chosen(1-b.team,b.pitcher)){const i=put(b.half);i.missing++;i.halves.add(g.id+':'+b.half);bad=true}
   if(f.kind==='play'){
    const p=pa.get(f.seq);
    if(paMatches(p,f)&&validHalf(b.half)&&validSide(b.team)&&typeof b.pitcher==='string'&&b.pitcher.startsWith((1-b.team)+'-')&&chosen(1-b.team,b.pitcher)){
     matched++;matches.push({result:p.result,dir:A.direction(p.direction),hit:hit.has(p.result),pitcher:b.pitcher,game:g.id});
     if(!bad&&p.complete===true&&Array.isArray(p.pitches)&&p.pitches.length>0&&p.pitches.length===pending.length&&pending[0].before.b===0&&pending[0].before.s===0&&pending.every((z,j)=>samePA(z.before,b)&&z.before.pitcher===b.pitcher&&z.pitch===p.pitches[j]&&isInt(z.before.b)&&z.before.b<=3&&isInt(z.before.s)&&z.before.s<=2)){
      details.push({pitcher:b.pitcher,firstStrike:strike.has(p.pitches[0]),three:pending.some(z=>z.before.b===3),two:pending.some(z=>z.before.s===2),k:ks.has(p.result),pitches:pending.length});
     }
    }
    reset();
   } else if(f.kind==='run'&&b&&!samePA(b,f.after))reset();
  }
 }
 const n=details.length,two=details.filter(p=>p.two).length,three=details.filter(p=>p.three).length,first=details.filter(p=>p.firstStrike).length,twoK=details.filter(p=>p.two&&p.k).length,completeP=details.reduce((a,p)=>a+p.pitches,0);
 const contact={ground:0,fly:0,line:0};for(const r of matches)if(Object.hasOwn(contact,r.result))contact[r.result]++;
 return {games:games.length,gamesWith:gamesWith.size,coverageGap,pitchTotal,expectedP:expectedKnown?expectedP:null,matched,expectedBF:expectedBFKnown?expectedBF:null,complete:n,first,three,two,twoK,completeP,firstRate:A.rate(first,n),threeRate:A.rate(three,n),twoKRate:A.rate(twoK,two),pbf:A.rate(completeP,n),innings:[...innings.values()].sort((a,b)=>a.inning-b.inning).map(i=>({...i,halves:i.halves.size})),directions:A.directions(matches),contact,totals,pitchers:[...pitchers.values()].sort((a,b)=>b.P-a.P||a.id.localeCompare(b.id))};
}
function playedHalves(x){
 const played=new Set(validFrames(x).filter(f=>['play','pitch','run','gap','pitchGap'].includes(f.kind)&&validHalf(f.before?.half)).map(f=>f.before.half));
 for(const [key,l] of Object.entries(x?.lines||{})){const h=Number(key);if(validHalf(h)&&(x.bookHalves?.[key]?.closed===true||(isInt(l?.min)&&l.min>0)))played.add(h)}
 return [...played].sort((a,b)=>a-b);
}
function scoreFlow(g){
 const x=g?.x;if(!g?.recorded||!x||x.finalScore||typeof x.first!=='boolean')return {points:[],reason:'得点経過の詳細記録がありません。'};
 const played=playedHalves(x);if(!played.length)return {points:[],reason:'実施されたイニングを確認できません。'};
 const max=played.at(-1),set=new Set(played),total=[0,0],points=[{half:null,label:'開始',score:[0,0],runs:null,known:true}];
 for(let h=0;h<=max;h++){const t=((h%2===0)===x.first)?0:1,l=x.lines?.[h];const known=set.has(h)&&l?.exact===true&&isInt(l.min);
  total[t]=known&&total[t]!==null?total[t]+l.min:null;
  points.push({half:h,label:halfName(h),team:t,score:total.slice(),runs:known?l.min:null,known,played:set.has(h)});
 }
 if(total.every(n=>n!==null)&&(total[0]!==g.scoreFor||total[1]!==g.scoreAgainst))return {points:[],reason:'イニング別得点と確定スコアが一致しないため、グラフを保留します。'};
 return {points,reason:points.some(p=>!p.known)?'得点不明の区間では累計をつなぎません。最終スコアは試合台帳の確定値です。':''};
}
function highlights(g){
 const x=g?.x;if(!g?.recorded||!x)return [];
 const frames=validFrames(x),pa=bySeq(x),rows=[],winner=g.scoreFor===g.scoreAgainst?null:g.scoreFor>g.scoreAgainst?0:1;
 const complete=winner!==null&&!x.finalScore&&Array.isArray(x.gaps)&&x.gaps.length===2&&x.gaps.every(v=>v===false)&&frames.length>0&&frames.every((f,i)=>{const a=exactScore(f.after),b=exactScore(f.before),prev=i?exactScore(frames[i-1].after):null;return !['gap','finalOnly'].includes(f.kind)&&a&&(!i||b&&prev&&b.every((v,t)=>v===prev[t]&&a[t]>=v))})&&frames[0].kind==='start'&&exactScore(frames[0].after)?.every(v=>v===0)&&exactScore(frames.at(-1).after)?.[0]===g.scoreFor&&exactScore(frames.at(-1).after)?.[1]===g.scoreAgainst;
 let winnerSeq=null;
 if(complete){for(let i=frames.length-1;i>=0;i--){const f=frames[i],a=exactScore(f.after),b=exactScore(f.before);if(a[winner]<=a[1-winner])break;if(b&&b[winner]<=b[1-winner]&&['play','run'].includes(f.kind)){winnerSeq=f.seq;break}}}
 for(const f of frames){if(!['play','run'].includes(f.kind)||!validHalf(f.before?.half)||!validSide(f.before.team))continue;
  const p=pa.get(f.seq),match=paMatches(p,f),tags=[],b=exactScore(f.before),a=exactScore(f.after),t=f.before.team,score=b&&a&&a[t]>b[t]&&a[1-t]===b[1-t];
  if(match&&hit.has(p.result))tags.push('hit');if(match&&['double','triple','hr'].includes(p.result))tags.push('extra');if(match&&ks.has(p.result))tags.push('k');
  if(f.kind==='run'&&typeof f.text==='string'&&/^SB\s*\//.test(f.text))tags.push('steal');
  if(score){tags.push('score');if(b[t]<=b[1-t]&&a[t]>a[1-t])tags.push('lead');if(f.seq===winnerSeq&&t===winner)tags.push('winner')}
  if(!tags.length)continue;
  const v=A.video(score?f.scoreVideo:null,match?p.paVideo:null,match?p.video:null,f.video);
  rows.push({seq:f.seq,half:f.before.half,team:t,tags,text:f.text||'記録されたプレー',player:match?name(x,p.id):'',pitcher:match?name(x,f.before.pitcher):'',result:match?p.result:null,score:a,video:v});
 }
 return rows;
}
function orderStats(games){
 const slots=Array.from({length:9},(_,i)=>({order:i+1,pa:0,ab:0,h:0,bb:0,hbp:0,sf:0,unknown:0}));let omitted=0;
 for(const g of games){if(!g.recorded||!g.x)continue;for(const p of bySeq(g.x).values()){
  if(p.t!==0)continue;if(!isInt(p.order)||p.order<1||p.order>9||!Object.hasOwn(A.labels,p.result)){omitted++;continue}
  const s=slots[p.order-1];s.pa++;
  if(p.result==='unknown'){s.unknown++;continue}
  if(!['walk','hbp','sh','sf'].includes(p.result))s.ab++;
  if(hit.has(p.result))s.h++;
  if(p.result==='walk')s.bb++;if(p.result==='hbp')s.hbp++;if(p.result==='sf')s.sf++;
 }}
 return {omitted,slots:slots.map(s=>({...s,avg:s.unknown?null:A.rate(s.h,s.ab),obp:s.unknown?null:A.rate(s.h+s.bb+s.hbp,s.ab+s.bb+s.hbp+s.sf)}))};
}
function opponentDirections(games){const map=new Map();for(const g of games){if(!g.recorded)continue;const k=g.opponent||'対戦相手不明',v=map.get(k)||{opponent:k,games:0,rows:[]};v.games++;v.rows.push(...A.select(A.collect([g]),{team:'1',result:'hits'}));map.set(k,v)}return [...map.values()].map(v=>({opponent:v.opponent,games:v.games,...A.directions(v.rows)})).sort((a,b)=>b.total-a.total||a.opponent.localeCompare(b.opponent,'ja'))}
function records(games,allGames=games){
 const inOrder=[...games].sort((a,b)=>date(a).localeCompare(date(b))||a.id.localeCompare(b.id));const maxes={H:[],K:[],SB:[]},maxN={H:0,K:0,SB:0},season=new Map(),streaks=new Map(),best={hit:[],reach:[]},bestN={hit:0,reach:0},days=new Map();
 const peak=(k,n,item)=>{if(!isInt(n)||!n)return;if(n>maxN[k]){maxN[k]=n;maxes[k]=[]}if(n===maxN[k])maxes[k].push({...item,n})};
 const bestStreak=(k,s,id,nm)=>{const v=s[k];if(v.n>bestN[k]){bestN[k]=v.n;best[k]=[]}if(v.n&&v.n===bestN[k]){const old=best[k].findIndex(r=>r.id===id&&r.from===v.from);const item={id,name:nm,n:v.n,from:v.from,to:v.to};if(old<0)best[k].push(item);else best[k][old]=item}};
 inOrder.forEach(g=>days.set(date(g),(days.get(date(g))||0)+1));let zero=0,zeroBest=0,zeroFrom=null,zeroBestRange=null;
 for(const g of inOrder){const d=date(g),x=g.x,ambiguous=days.get(d)>1,batOK=g.recorded&&x?.gaps?.[0]===false,pitOK=g.recorded&&x?.gaps?.[1]===false;
  const bat=new Map((x?.batting||[]).filter(r=>r.t===0).map(r=>[r.id,r])),pit=x?.pitching||[];
  if(batOK)for(const r of bat.values()){const c=r.counts||{};if(r.partial||c.unknown!==0)continue;const item={id:r.id,name:name(x,r.id),game:g.id,date:d,opponent:g.opponent};peak('H',c.H,item);peak('SB',c.SB,item);if(isInt(c.SB)){const key=d.slice(0,4)+':'+r.id,v=season.get(key)||{id:r.id,name:item.name,year:d.slice(0,4),n:0,games:0};v.n+=c.SB;v.games++;season.set(key,v)}}
  if(pitOK)for(const r of pit)if(r.t===0&&!r.counts?.partial&&!r.metrics?.partial)peak('K',r.counts?.K,{id:r.id,name:name(x,r.id),game:g.id,date:d,opponent:g.opponent});
  // A missing game, no PA, incomplete record or same-day ordering ambiguity breaks a confirmed streak.
  for(const id of new Set([...streaks.keys(),...bat.keys()])){
   let s=streaks.get(id);if(!s){s={hit:{n:0},reach:{n:0}};streaks.set(id,s)}
   const r=bat.get(id),c=r?.counts||{},ok=batOK&&!ambiguous&&r&&!r.partial&&c.unknown===0&&isInt(c.PA)&&c.PA>0&&[c.H,c.BB,c.HBP].every(isInt);
   for(const [k,yes] of [['hit',c.H>0],['reach',c.H+c.BB+c.HBP>0]]){if(!ok||!yes){s[k]={n:0};continue}const v=s[k];if(v.n===0)v.from=d;v.n++;v.to=d;bestStreak(k,s,id,name(x,id))}
  }
  if(!pitOK||ambiguous||x.finalScore||typeof x.first!=='boolean'){zero=0;continue}
  const played=playedHalves(x);if(!played.length){zero=0;continue}const hs=new Set(played);for(let h=0;h<=played.at(-1);h++){
   if((h%2===0)===x.first)continue; // own attack: not a defensive half
   const l=x.lines?.[h];if(!hs.has(h)||x.bookHalves?.[h]?.closed!==true||l?.exact!==true||!isInt(l.min)||l.min!==0){zero=0;continue}
   if(!zero)zeroFrom=d+' '+halfName(h);zero++;if(zero>zeroBest){zeroBest=zero;zeroBestRange=[zeroFrom,d+' '+halfName(h)]}
  }
 }
 const byYear=new Map();for(const s of season.values()){if(!s.n)continue;const a=byYear.get(s.year)||[];if(!a.length||s.n>a[0].n)byYear.set(s.year,[s]);else if(s.n===a[0].n)a.push(s)}
 const milestones=new Map();for(const g of allGames){if(!g.recorded||!g.x)continue;const x=g.x;const add=(r,k)=>{if(r.t!==0||!isInt(r.counts?.[k]))return;const m=milestones.get(r.id)||{id:r.id,name:name(x,r.id),H:0,SB:0,K:0};m[k]+=r.counts[k];milestones.set(r.id,m)};for(const r of x.batting||[]){add(r,'H');add(r,'SB')}for(const r of x.pitching||[])add(r,'K')}
 const next=n=>[10,25,50,100,200,300,400,500,750,1000].find(x=>x>n)||Math.floor(n/100+1)*100;
 return {games:games.length,detail:games.filter(g=>g.recorded).length,maxes,best,zeroBest,zeroBestRange,annual:[...byYear.values()].flat().sort((a,b)=>b.year.localeCompare(a.year)),milestones:[...milestones.values()].filter(m=>m.H||m.SB||m.K).map(m=>({...m,nextH:next(m.H),nextSB:next(m.SB),nextK:next(m.K)})).sort((a,b)=>b.H+b.SB+b.K-a.H-a.SB-a.K||a.id.localeCompare(b.id))};
}
return {pitchData,scoreFlow,highlights,orderStats,opponentDirections,records,halfName,playedHalves};
})();

/* Integrated with the V2.1 render helpers (safe DOM text, no HTML interpolation). */
const NZInsightsUI=(()=>{
'use strict';
const A=NZAnalysis,I=NZInsights;
function make(h){
 const {el,node,button,link,choice,notice,caption,empty,metrics,table,pct,f3,f1,href,clock}=h;
 const pval=(n,d)=>d?((100*n/d).toFixed(1)+'% ('+n+'/'+d+')'):'—';
 const gameLink=g=>link(day(g.date)+' '+g.opponent,href('game.html',{gameId:g.id}));
 const info=(title,kids)=>{const d=el('details','','nxi-details');d.append(el('summary',title),...kids);return d};
 function contacts(host,s){const total=s.contact.ground+s.contact.fly+s.contact.line;host.append(el('h2','被安打の打球方向'),caption('確認できる被安打 '+s.directions.total+'件／方向判明 '+s.directions.known+'件。打席結果と投手が一致する明細のみ。'));
  if(s.directions.total)host.append(table(['方向','安打','割合'],Object.entries(A.directionNames).map(([k,l])=>[l,s.directions.counts[k],pct(A.rate(s.directions.counts[k],s.directions.total))])));else host.append(empty('対象の被安打明細がありません。'));
  host.append(el('h2','打球結果の内訳'),caption('ゴロ・フライ・ライナーと明記された打席結果のみ（安打・併殺などは推定しません）。'));
  host.append(table(['結果','件数','割合'],[['ゴロ',s.contact.ground,pct(A.rate(s.contact.ground,total))],['フライ',s.contact.fly,pct(A.rate(s.contact.fly,total))],['ライナー',s.contact.line,pct(A.rate(s.contact.line,total))]]));
 }
 function pitch(host,games,site,initialPid=''){
  const active=new Set(games.flatMap(g=>(g.x?.pitching||[]).filter(r=>r.t===0).map(r=>r.id)));const team=choice('投手所属',[['0','野澤ナイン'],['1','対戦相手']],'0'),p=choice('投手',[['','全投手'],...site.catalog.roster.filter(r=>active.has('0-'+r.id)).map(r=>['0-'+r.id,(r.number==null?'':'#'+r.number+' ')+r.name])],initialPid),root=el('div');
  host.append(el('h2','投手詳細分析'),node('div','nxa-tools',team.label,p.label),root);
  function draw(){
   root.replaceChildren();const t=Number(team.s.value),pid=t===0?p.s.value:'',s=I.pitchData(games,t,pid);
   root.append(caption('対象 '+s.games+'試合／投手記録 '+s.gamesWith+'試合／投球・結果の部分記録 '+s.coverageGap+'試合'));
   if(!s.gamesWith){root.append(empty('この条件に公開投手記録がありません。未記録を0件とはみなしません。'));return}
   root.append(metrics([['確認球数',s.pitchTotal],['完全打席',s.complete],['初球ストライク率',pval(s.first,s.complete)],['3ボール到達率',pval(s.three,s.complete)],['2ストライク到達後の奪三振率',pval(s.twoK,s.two)],['1打席あたり投球数',f1(s.pbf)]]));
   root.append(caption('初球は見逃し・空振り・ファウル・打球をストライクに分類。割合は初球から打席終了まで同じ投手で投球記録が一致する打席のみ。振り逃げは奪三振に含みます。'));
   if(s.expectedP!==s.pitchTotal||s.expectedBF!==s.matched||s.coverageGap)root.append(notice('投球経過の欠損または投手と対応できない明細があります。公式集計球数 '+(s.expectedP??'—')+'／経過確認 '+s.pitchTotal+'球、確認打者 '+(s.expectedBF??'—')+'／対応明細 '+s.matched+'件。率は確認分のみです。'));
   root.append(el('h2','イニング別確認球数'),caption('同じ回の確認球数を合計。投球省略・不明球数は補完しません。'));
   const max=Math.max(1,...s.innings.map(i=>i.pitches));
   if(!s.innings.length)root.append(empty('投球経過がありません。'));else for(const i of s.innings){const fill=el('div','','nxa-bar-fill');fill.style.width=(100*i.pitches/max)+'%';root.append(node('div','nxi-pitch-bar',el('span',i.inning+'回'),node('div','nxa-bar-track',fill),el('strong',i.pitches+'球'),el('span',i.halves+'半回'+(i.missing?'・欠損あり':''),'nxa-caption')))}
   contacts(root,s);
   if(t===0&&!pid){root.append(el('h2','投手別成績（公開集計の確認分）'));root.append(table(['投手','登板試合','確認球数','対戦打者','被安打','与四球','奪三振','与四球率','奪三振率'],s.pitchers.map(v=>[v.name,v.games,v.P,v.BF,v.H,v.BB,v.K,v.partial?'—':pct(A.rate(v.BB,v.BF)),v.partial?'—':pct(A.rate(v.K,v.BF))])));root.append(caption('投手別の率は部分記録を含む場合に保留。対戦相手の選手IDは試合を越えて統合しません。'))}
  }
  team.s.onchange=()=>{p.s.disabled=team.s.value!=='0';p.s.value='';draw()};p.s.onchange=draw;draw();
 }
 function scoreChart(points){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),w=Math.max(390,points.length*30+48),height=212,left=34,right=15,top=17,bottom=35;
  svg.setAttribute('viewBox','0 0 '+w+' '+height);svg.setAttribute('role','img');svg.setAttribute('aria-label','得点推移。下記に数値表があります。');svg.setAttribute('class','nxi-score-chart');svg.style.minWidth=Math.min(w,760)+'px';
  const add=(tag,attrs,text)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;svg.append(n);return n};
  const max=Math.max(1,...points.flatMap(p=>p.score.filter(v=>v!==null))),step=Math.max(1,Math.ceil(max/5)),axisMax=Math.ceil(max/step)*step,px=i=>left+(w-left-right)*i/Math.max(1,points.length-1),py=v=>height-bottom-(height-top-bottom)*v/axisMax;
  for(let v=0;v<=axisMax;v+=step){add('line',{x1:left,y1:py(v),x2:w-right,y2:py(v),stroke:'#dce6e6','stroke-width':1});add('text',{x:left-7,y:py(v)+4,'text-anchor':'end','font-size':11,fill:'#546c74'},String(v))}
  points.forEach((p,i)=>{if(i===0||i===points.length-1||p.half%2===1){add('text',{x:px(i),y:height-12,'text-anchor':i===points.length-1?'end':'middle','font-size':11,fill:'#546c74'},p.half===null?'開始':Math.floor(p.half/2)+1+'回'+(i===points.length-1&&p.half%2===0?'表':''))}});
  for(const [t,c] of [[0,'#087c65'],[1,'#be7150']]){
   let d='',prev=null;
   points.forEach((p,i)=>{const v=p.score[t];if(v===null){prev=null;return}const x=px(i),y=py(v);d+=prev===null?' M'+x+' '+y:' H'+x+' V'+y;prev=v});
   add('path',{d,fill:'none',stroke:c,'stroke-width':2.8,'stroke-linejoin':'round'});
   points.forEach((p,i)=>{if(p.score[t]!==null&&(i===0||i===points.length-1||i>0&&p.score[t]!==points[i-1].score[t]))add('circle',{cx:px(i),cy:py(p.score[t]),r:3.5,fill:c,stroke:'white','stroke-width':1})});
  }
  return node('div','nxi-chart-scroll',svg);
 }
 const tagNames={score:'得点場面',hit:'安打',extra:'長打',k:'奪三振',steal:'盗塁',lead:'勝ち越し',winner:'決勝点'};
 function match(host,g,{replay=null}={}){
  host.replaceChildren();host.append(el('h2','試合展開・ハイライト'),node('div','nxi-final',el('span','野澤ナイン'),el('strong',g.scoreFor+' – '+g.scoreAgainst),el('span',g.opponent)));
  const flow=I.scoreFlow(g),moments=I.highlights(g);
  if(flow.points.length){host.append(node('div','nxi-legend',el('span','● 野澤ナイン','nxi-home'),el('span','● '+g.opponent,'nxi-away')),scoreChart(flow.points),info('得点経過を数値で確認',[table(['回','攻撃側','得点','野澤ナイン累計',g.opponent+'累計'],flow.points.slice(1).map(p=>[p.label,p.team===0?'野澤ナイン':g.opponent,p.runs??'不明',p.score[0]??'不明',p.score[1]??'不明']))]));if(flow.reason)host.append(notice(flow.reason))}
  else host.append(empty(flow.reason));
  host.append(caption('実施された半回の確定得点から作成。得点場面を選ぶと、対応する映像または記録再現を確認できます。'));
  if(!moments.length){host.append(empty('公開プレー明細から抽出できるハイライトはありません。'));return}
  const kind=choice('場面',[['score','得点場面'],['all','全ハイライト'],['hit','全安打'],['extra','長打'],['k','奪三振'],['steal','盗塁'],['lead','勝ち越し'],['winner','決勝点']],'score'),side=choice('対象',[['both','両チーム'],['0','野澤ナイン'],['1',g.opponent]],'both'),linked=el('input');linked.type='checkbox';
  const filter=node('div','nxa-tools',kind.label,side.label,node('label','nxa-check',linked,el('span','動画ありのみ'))),list=el('div'),count=el('p','','nxa-caption');
  host.append(el('h2','自動ハイライト'),filter,count,list);
  function draw(){const chosen=moments.filter(r=>{const t=kind.s.value==='k'?1-r.team:r.team;return (kind.s.value==='all'||r.tags.includes(kind.s.value))&&(side.s.value==='both'||String(t)===side.s.value)&&(!linked.checked||r.video)});count.textContent='該当 '+chosen.length+'件／動画 '+chosen.filter(r=>r.video).length+'件';let page=0;const size=20;
   function pageDraw(){list.replaceChildren();if(!chosen.length){list.append(empty('条件に一致する公開ハイライトはありません。'));return}const part=chosen.slice(page*size,(page+1)*size),n=Math.ceil(chosen.length/size);
    list.append(table(['回','場面','記録結果','スコア','映像／再現'],part.map(r=>{const actions=el('div','','nxi-actions');if(r.video){const a=link('▶ '+clock(r.video.seconds),r.video.url,'nxa-video');a.target='_blank';a.rel='noopener noreferrer';actions.append(a)}else actions.append(el('span','動画時刻なし','nxa-caption'));if(replay)actions.append(button('再現',()=>replay(r.seq)));else actions.append(link('試合詳細',href('game.html',{gameId:g.id})));return [I.halfName(r.half),r.tags.map(t=>tagNames[t]).join('・'),r.text,r.score?r.score.join(' – '):'不明',actions]})));
    if(n>1){const prev=button('前へ',()=>{page--;pageDraw()}),next=button('次へ',()=>{page++;pageDraw()});prev.disabled=page===0;next.disabled=page===n-1;list.append(node('div','nxa-pager',prev,el('span',page+1+' / '+n+' ページ'),next))}
   }pageDraw();
  }
  kind.s.onchange=side.s.onchange=linked.onchange=draw;draw();host.append(caption('対象は原則として攻撃側。奪三振を選んだ場合のみ投手所属で絞ります。盗塁は走塁理由SBの場面です。決勝点は確定スコアの連続性を確認できる場合のみ表示。動画は公開・時刻設定済みの記録だけです。'));
 }
 function gamesView(host,games){if(!games.length){host.append(empty('対象試合がありません。'));return}const sorted=[...games].sort((a,b)=>day(b.date).localeCompare(day(a.date))||b.id.localeCompare(a.id));const opts=sorted.map(g=>[g.id,day(g.date)+' '+g.opponent+(g.recorded?'':'（詳細未公開）')]),c=choice('試合',opts,sorted.find(g=>g.recorded)?.id),out=el('div');host.append(node('div','nxa-tools',c.label),out);const draw=()=>match(out,sorted.find(g=>g.id===c.s.value));c.s.onchange=draw;draw()}
 function manager(host,games,scope,navigate){const s=I.orderStats(games),op=I.opponentDirections(games);
  const slotBox=el('div');slotBox.append(caption('野澤ナインの確認済み打席を打順の枠ごとに集計。選手交代後も実際の打順で集計。出塁率は安打・四死球と犠飛から算出。'),table(['打順','打席','打数','安打','打率','出塁率','四死球'],s.slots.map(r=>[r.order+'番',r.pa||'—',r.pa?r.ab:'—',r.pa?r.h:'—',f3(r.avg),f3(r.obp),r.pa?r.bb+r.hbp:'—'])));if(s.omitted)slotBox.append(notice('打順が不明な明細 '+s.omitted+'件を除外しました。'));
  const opp=el('div');opp.append(caption('対戦相手の方向別安打（公開詳細のある試合のみ）。相手の個人選手を試合横断で同一人物とはみなしません。'));if(op.length)opp.append(table(['相手','詳細試合','全安打','左','中','右','内野','不明'],op.map(r=>[r.opponent,r.games,r.total,r.counts.L,r.counts.C,r.counts.R,r.counts.I,r.counts.U])));else opp.append(empty('対戦相手の公開明細がありません。'));
  host.append(el('h2','監督向け戦力分析'),info('打順別出塁・打撃成績',[slotBox]),info('対戦相手の打球方向',[opp]),node('div','nxa-row',button('状況別成績を確認',()=>navigate('situations')),button('投手詳細分析を確認',()=>navigate('pitching'))));
 }
 function recordView(host,games,all){const r=I.records(games,all),lookup=new Map(games.map(g=>[g.id,g]));
  host.append(el('h2','歴代記録・個人記録'),caption('対象 '+r.games+'試合／詳細公開 '+r.detail+'試合。公開記録の確認範囲内での記録です。未公開の試合は順位の保証対象外です。'));
  const peak=[];for(const [k,l] of [['H','1試合最多安打'],['K','1試合最多奪三振'],['SB','1試合最多盗塁']]){const a=r.maxes[k];if(!a.length)peak.push([l,'—','—','—']);else for(const q of a)peak.push([l,q.n,q.name,lookup.has(q.game)?gameLink(lookup.get(q.game)):q.date])}
  host.append(table(['記録','数','選手','試合'],peak));
  const streak=[];for(const [k,l] of [['hit','連続試合安打'],['reach','連続試合出塁（安打・四死球）']]){if(!r.best[k].length||r.best[k][0].n<2)streak.push([l,'2試合以上なし','—','—']);else for(const q of r.best[k])streak.push([l,q.n+'試合',q.name,q.from===q.to?q.from:q.from+'〜'+q.to])}streak.push(['チーム連続無失点半回',r.zeroBest?r.zeroBest+'半回':'—','野澤ナイン',r.zeroBestRange?.join('〜')||'—']);
  host.append(el('h2','連続記録'),table(['記録','数','選手・チーム','期間'],streak),notice('未公開・部分記録・打席なしの試合、同日の試合順が確定できない場合は連続記録を切ります。無失点は終了済みの守備半回のみ。'));
  host.append(el('h2','年間最多盗塁（公開確認分）'));
  if(r.annual.length)host.append(table(['年度','選手','盗塁','確認試合'],r.annual.map(v=>[v.year,v.name,v.n,v.games])));else host.append(empty('確認済みの盗塁記録がありません。'));
  host.append(el('h2','通算記録の次の節目'),caption('ここは年度選択にかかわらず通算の確認分。未記録は加算せず、実績の確認範囲を示します。'));
  if(r.milestones.length)host.append(table(['選手','安打 / 次の節目','盗塁 / 次の節目','奪三振 / 次の節目'],r.milestones.map(m=>[m.name,m.H+' / '+m.nextH,m.SB+' / '+m.nextSB,m.K+' / '+m.nextK])));else host.append(empty('公開個人記録がありません。'));
 }
 return {pitch,match,gamesView,manager,recordView};
}
return {make};
})();
