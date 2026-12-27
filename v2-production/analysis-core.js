/* V2.1 candidate: read only, no new input fields or schema. */
const NZAnalysis=(()=>{
'use strict';
const hit=new Set(['single','double','triple','hr']);
const labels={single:'単打',double:'二塁打',triple:'三塁打',hr:'本塁打',ground:'ゴロ',fly:'フライ',line:'ライナー',error:'失策出塁',fc:'野選',dp:'併殺打',sh:'犠打',sf:'犠飛',hbp:'死球',walk:'四球',k:'三振',drop:'振り逃げ出塁',unknown:'打席結果不明'};
const directionNames={L:'レフト',C:'センター',R:'ライト',I:'内野',U:'方向不明'};
const ab=new Set([...hit,'ground','fly','line','error','fc','dp','k','drop']);
const bb=new Set(['walk','hbp']);
const countable=new Set(Object.keys(labels).filter(x=>x!=='unknown'));
const rate=(n,d)=>d>0?n/d:null;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const recognized=Object.hasOwn;
const norm=s=>String(s??'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
function direction(d){
 if(['左','左翼','レフト'].includes(d))return'L';
 if(['中','中堅','センター'].includes(d))return'C';
 if(['右','右翼','ライト'].includes(d))return'R';
 if(['投','捕','一','二','三','遊','投手','捕手','一塁','二塁','三塁','遊撃','内野'].includes(d))return'I';
 return'U';
}
function video(...vs){const v=vs.find(v=>v&&typeof v.id==='string'&&/^[\w-]{11}$/.test(v.id)&&Number.isFinite(v.seconds)&&v.seconds>=0&&v.seconds<=8640000);if(!v)return null;const t=Math.max(0,Math.floor(v.seconds)-10);return {url:'https://www.youtube.com/watch?v='+v.id+'&t='+t+'s',seconds:t};}
function actualFrame(p,f){return f&&f.kind==='play'&&f.seq===p.seq&&f.before?.half===p.h&&f.before.team===p.t&&f.before.batter===p.id&&f.result===p.result?f.before:null;}
function collect(games){
 const rows=[];
 for(const g of games){
  if(!g.recorded||!g.x)continue;
  const x=g.x,frames=new Map(),duplicates=new Set(),pa=new Set();
  for(const f of x.replayFrames||[]){if(frames.has(f?.seq))duplicates.add(f.seq);else frames.set(f?.seq,f)}
  for(const p of x.pa||[]){
   if(!p||!int(p.seq)||p.seq===0||!int(p.h)||p.h>1000||![0,1].includes(p.t)||typeof p.id!=='string'||!recognized(labels,p.result)||pa.has(p.seq))continue;
   pa.add(p.seq);
   const f=duplicates.has(p.seq)?null:frames.get(p.seq),before=actualFrame(p,f);
   const base=before&&Array.isArray(before.bases)&&before.bases.length===3&&before.bases.every(b=>b===null||(b&&typeof b.id==='string'))?before.bases:null;
   // Count before the decisive pitch; don't infer from unrecorded pitches.
   const k=before&&p.complete===true&&f.pitchMissing===false&&int(before.s)&&before.s<=2?before.s:null;
   const b=before&&p.complete===true&&f.pitchMissing===false&&int(before.b)&&before.b<=3?before.b:null;
   const situation=base?base[1]||base[2]?'risp':base[0]?'first':'empty':null;
   const outs=before&&int(before.outs)&&before.outs<=2?before.outs:null;
   rows.push({game:g.id,date:day(g.date),opponent:g.opponent,team:p.t,pid:p.id,name:x.names?.[p.id]||'選手不明',half:p.h,seq:p.seq,
    result:p.result,dir:direction(p.direction),rawDir:typeof p.direction==='string'?p.direction:'',hit:hit.has(p.result),video:video(p.paVideo,p.video),situation,outs,strikes:k,balls:b,pitches:p.complete===true&&Array.isArray(p.pitches)?p.pitches.length:null,
    rbi:int(p.rbi)?p.rbi:null,pitcher:before?.pitcher||null});
  }
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||a.game.localeCompare(b.game)||a.seq-b.seq);
}
function select(rows,{team='0',pid='',result='all',dir='',linked=false,q=''}={}){
 const key=norm(q);
 return rows.filter(r=>(team==='both'||String(r.team)===team)&&(!pid||r.pid===pid)&&(result==='all'||(result==='hits'?r.hit:r.result===result))&&(!dir||r.dir===dir)&&(!linked||r.video)&&(!key||norm([r.name,r.date,r.opponent,r.game,labels[r.result]].join(' ')).includes(key)));
}
function directions(rows){const c={L:0,C:0,R:0,I:0,U:0};for(const r of rows)if(r.hit)c[r.dir in c?r.dir:'U']++;return {counts:c,total:Object.values(c).reduce((a,b)=>a+b,0),known:c.L+c.C+c.R+c.I};}
function expectedHits(games,team='0',pid=''){let gamesWith=0,total=0;for(const g of games){if(!g.recorded||!Array.isArray(g.x?.batting))continue;const rs=g.x.batting.filter(r=>(team==='both'||String(r.t)===team)&&(!pid||r.id===pid)&&int(r.counts?.H));if(rs.length){gamesWith++;total+=rs.reduce((n,r)=>n+r.counts.H,0)}}return {gamesWith,total};}
function summary(games){
 const n=games.length,detail=games.filter(g=>g.recorded),w=games.filter(g=>g.scoreFor>g.scoreAgainst).length,l=games.filter(g=>g.scoreFor<g.scoreAgainst).length,d=n-w-l;
 const rf=games.reduce((a,g)=>a+g.scoreFor,0),ra=games.reduce((a,g)=>a+g.scoreAgainst,0),one=games.filter(g=>Math.abs(g.scoreFor-g.scoreAgainst)===1),innings={};
 let lob=0,lobCount=0;const bat={PA:0,AB:0,H:0,TB:0,BB:0,HBP:0,SF:0,SB:0,CS:0},batKeys=Object.keys(bat);let batGames=0,partial=0,batKnown=0;
 for(const g of detail){
  const x=g.x;
  if(!x)continue;
  const br=x.batting?.filter(r=>r.t===0)||[];
  if(br.length&&br.every(r=>batKeys.every(k=>int(r.counts?.[k])))){batGames++;if(x.gaps?.[0]||br.some(r=>r.partial||r.counts.unknown>0))partial++;else batKnown++;for(const r of br)for(const k of batKeys)bat[k]+=r.counts[k]}
  if(x.finalScore||typeof x.first!=='boolean')continue;
  // Use only actually played half innings: completed or with recorded events. No unplayed next half zeros.
  const played=new Set((x.replayFrames||[]).filter(f=>['play','pitch','run','gap','pitchGap'].includes(f.kind)&&int(f.before?.half)).map(f=>f.before.half));
  for(const [h,value] of Object.entries(x.lines||{})){
   const num=Number(h);if(!int(num)||num>1000||value?.exact!==true||!int(value.min)||(!played.has(num)&&!x.bookHalves?.[h]?.closed&&value.min===0))continue;
   const side=(num%2===0)===x.first?0:1,no=1+Math.floor(num/2);const a=innings[no]??={inning:no,rf:0,ra:0,nrf:0,nra:0};
   if(side===0){a.rf+=value.min;a.nrf++;}else{a.ra+=value.min;a.nra++;}
   const half=x.bookHalves?.[h];if(side===0&&half?.closed&&int(half.lob)&&Array.isArray(half.gaps)&&!half.gaps.length){lob+=half.lob;lobCount++}
  }
 }
 const avg=rate(bat.H,bat.AB),obp=rate(bat.H+bat.BB+bat.HBP,bat.AB+bat.BB+bat.HBP+bat.SF),slg=rate(bat.TB,bat.AB);
 return {n,w,l,d,rf,ra,win:rate(w,w+l),one:{n:one.length,w:one.filter(g=>g.scoreFor>g.scoreAgainst).length,l:one.filter(g=>g.scoreFor<g.scoreAgainst).length},detail:detail.length,batGames,batKnown,partial,bat,lob,lobCount,avg:partial?null:avg,ops:partial||obp===null||slg===null?null:obp+slg,steal:partial?null:rate(bat.SB,bat.SB+bat.CS),innings:Object.values(innings).sort((a,b)=>a.inning-b.inning)};
}
function batting(rows){const known=rows.filter(r=>countable.has(r.result));const nAB=known.filter(r=>ab.has(r.result)).length,H=known.filter(r=>r.hit).length;return {pa:rows.length,known:known.length,ab:nAB,h:H,avg:rate(H,nAB),walk:known.filter(r=>bb.has(r.result)).length,k:known.filter(r=>['k','drop'].includes(r.result)).length};}
function situations(rows){return [
 ['走者なし',r=>r.situation==='empty'],['一塁のみ',r=>r.situation==='first'],['得点圏（2・3塁）',r=>r.situation==='risp'],['2アウト',r=>r.outs===2],['初球で終了（完全記録）',r=>r.pitches===1],['2ストライク後（完全記録）',r=>r.strikes===2]
 ].map(([name,pred])=>({name,...batting(rows.filter(pred))}));}
return {labels,hit,directionNames,direction,video,collect,select,directions,expectedHits,summary,batting,situations,rate};
})();
