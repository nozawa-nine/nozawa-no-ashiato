/* V2.9: read-only, verified half-inning outcomes; no new input or schema. */
const NZInnings=(()=>{
'use strict';
const A=NZAnalysis, I=n=>Number.isSafeInteger(n)&&n>=0;
const kinds=new Set(['pitch','play','run','swap','finish']);
const active=new Set(['pitch','play','run','gap','pitchGap']);
const half=n=>I(n)&&n<=1000;
const score=s=>Array.isArray(s?.score)&&s.score.length===2&&s.score.every(v=>v?.exact===true&&I(v.min))?s.score.map(v=>v.min):null;
const bases=s=>Array.isArray(s?.bases)&&s.bases.length===3&&s.bases.every(b=>b===null||typeof b?.id==='string')?s.bases.map(b=>b?.id??null):null;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const valid=(s,h,t)=>s?.half===h&&s.team===t&&I(s.outs)&&s.outs<=2&&bases(s)!==null&&score(s)!==null&&I(s.b)&&s.b<=3&&I(s.s)&&s.s<=2;
const start=(s,h,t)=>valid(s,h,t)&&s.outs===0&&s.b===0&&s.s===0&&bases(s).every(b=>b===null);
const side=(x,h)=>((h%2===0)===x.first)?0:1;
const halfName=h=>(Math.floor(h/2)+1)+'回'+(h%2?'裏':'表');
const compareState=(a,b)=>a?.half===b?.half&&a.team===b.team&&a.order===b.order&&a.batter===b.batter&&a.pitcher===b.pitcher&&a.ended===b.ended&&a.outs===b.outs&&a.b===b.b&&a.s===b.s&&same(bases(a),bases(b))&&same(score(a),score(b));
const reject=(reason)=>({reason});
function game(g){
 const x=g.x;
 if(!g.recorded||!x||x.finalScore||typeof x.first!=='boolean'||x.ended!==true)return {rows:[],excluded:[],noDetail:true};
 const frames=Array.isArray(x.replayFrames)?x.replayFrames:[], pas=Array.isArray(x.pa)?x.pa:[];
 const fp=new Map(), pp=new Map(), dupPA=new Set(), played=new Set();
 let seqOK=frames.length>0&&frames[0]?.kind==='start'&&start(frames[0].after,0,side(x,0))&&score(frames[0].after).every(v=>v===0)&&frames.every((f,i)=>I(f?.seq)&&f.seq>0&&(!i||f.seq===frames[i-1].seq+1));
 for(const [i,f] of frames.entries()){
  const h=f.before?.half;if(!half(h))continue;
  if(active.has(f.kind))played.add(h);
  if(!fp.has(h))fp.set(h,[]);fp.get(h).push({f,i});
 }
 for(const p of pas){if(!p||!half(p.h))continue;played.add(p.h);if(pp.has(p.seq))dupPA.add(p.seq);else pp.set(p.seq,p)}
 for(const [k,l] of Object.entries(x.lines||{})){const h=Number(k);if(half(h)&&(l?.min>0||x.bookHalves?.[h]?.closed===true))played.add(h)}
 for(const [k,b] of Object.entries(x.bookHalves||{})){const h=Number(k);if(half(h)&&b?.closed===true)played.add(h)}
 const rows=[],excluded=[];
 const last=frames.at(-1), final=score(last?.after), exactFinal=last?.after?.ended===true&&final&&final[0]===g.scoreFor&&final[1]===g.scoreAgainst;
 for(const h of [...played].sort((a,b)=>a-b)){
  const t=side(x,h),line=x.lines?.[h],book=x.bookHalves?.[h],list=fp.get(h)||[];
  const meta={game:g.id,date:day(g.date),opponent:g.opponent,half:h,team:t};
  const r=(()=> {
   if(!seqOK)return reject('プレー順序不明');
   if(line?.exact!==true||!I(line.min))return reject('得点不明');
   if(!exactFinal)return reject('確定スコア不整合');
   if(book&&(!Array.isArray(book.gaps)||book.gaps.length))return reject('未記録区間');
   if(!list.length||list.some(({f})=>!kinds.has(f.kind)))return reject('未記録区間');
   const first=list[0], end=list.at(-1), begin=first.f.before, finish=end.f.after;
   // A half must start at a recorded clean changeover (or game start), not merely a first known PA.
   const prev=frames[first.i-1];
   if(!prev||!start(begin,h,t)||!start(prev.after,h,t)||!compareState(prev.after,begin)||
     !(h===0?prev.kind==='start':prev.before?.half===h-1&&['play','run'].includes(prev.kind)))return reject('開始状態不明');
   const normal=book?.closed===true&&['play','run'].includes(end.f.kind)&&start(finish,h+1,1-t);
   const shortened=end.f===last&&end.f.kind==='finish'&&valid(finish,h,t)&&finish.ended===true;
   if(!normal&&!shortened)return reject('終了状態不明');
   let runs=0,walks=0,hbp=0,lead=null;const matched=new Set();
   for(const [j,{f,i}] of list.entries()){
    const b=f.before,a=f.after,bs=score(b),as=score(a);
    if(!valid(b,h,t)||!as||(!valid(a,h,t)&&!(j===list.length-1&&normal))||(!compareState(frames[i-1].after,b))||as[1-t]!==bs[1-t]||as[t]<bs[t])return reject('プレー状態不整合');
    const delta=as[t]-bs[t];runs+=delta;
    if(f.kind!=='play'&&f.kind!=='run'&&delta)return reject('プレー状態不整合');
    if(f.kind!=='play')continue;
    const p=pp.get(f.seq);
    if(!p||dupPA.has(f.seq)||!(f.seq===p.seq&&b.half===p.h&&b.team===p.t&&b.batter===p.id&&f.result===p.result)||!Object.hasOwn(A.labels,p.result)||p.result==='unknown')return reject('打席結果不明');
    matched.add(f.seq);if(p.result==='walk')walks++;if(p.result==='hbp')hbp++;
    if(!lead){
     if(b.outs!==0||!bases(b).every(v=>v===null)||!valid(a,h,t)||delta>1)return reject('先頭打席の状態不明');
     const occupied=bases(a).includes(p.id);
     let group=delta===1&&a.outs===0&&!occupied?'reached':occupied&&delta===0&&a.outs===0?'reached':delta===0&&a.outs===1&&bases(a).every(v=>v===null)?'out':'other';
     lead={group,result:p.result,name:x.names?.[p.id]||'選手不明',video:A.video(p.paVideo,p.video,f.video)};
    }
   }
   if(!lead||pas.some(p=>p?.h===h&&!matched.has(p.seq)))return reject('打席結果不明');
   if(runs!==line.min||score(finish)[t]-score(begin)[t]!==line.min)return reject('イニング得点不整合');
   return {...meta,runs,walks,hbp,lead,shortened:!normal};
  })();
  if(r.reason)excluded.push({...meta,...r});else rows.push(r);
 }
 return {rows,excluded,noDetail:false};
}
const summarize=rows=>({n:rows.length,scored:rows.filter(r=>r.runs>0).length,runs:rows.reduce((s,r)=>s+r.runs,0),rate:A.rate(rows.filter(r=>r.runs>0).length,rows.length),avg:A.rate(rows.reduce((s,r)=>s+r.runs,0),rows.length)});
function report(games,{scope='all',opponent='',team=0}={}){
 const filtered=games.filter(g=>(scope==='all'||year(g.date)===scope)&&(!opponent||NZMatchup.key(g.opponent)===opponent));
 const rows=[],excluded=[];let detailed=0,availableGames=0;
 for(const g of filtered){const m=game(g);if(m.noDetail)continue;detailed++;const r=m.rows.filter(r=>r.team===team);if(r.length)availableGames++;rows.push(...r);excluded.push(...m.excluded.filter(r=>r.team===team))}
 rows.sort((a,b)=>b.date.localeCompare(a.date)||a.game.localeCompare(b.game)||a.half-b.half);
 const split=groups=>groups.map(([id,label,test])=>({id,label,...summarize(rows.filter(test))}));
 const lead=split([['reached','先頭出塁・生還',r=>r.lead.group==='reached'],['out','無走者1アウト',r=>r.lead.group==='out'],['other','その他の状態',r=>r.lead.group==='other']]);
 const free=split([['yes','四死球あり',r=>r.walks+r.hbp>0],['no','四死球なし',r=>r.walks+r.hbp===0]]);
 const result=Object.entries(A.labels).filter(([k])=>k!=='unknown').map(([k,label])=>({id:k,label,...summarize(rows.filter(r=>r.lead.result===k))})).filter(r=>r.n).sort((a,b)=>b.n-a.n);
 return {games:filtered.length,detailed,availableGames,rows,excluded,total:summarize(rows),lead,free,result,walks:rows.reduce((s,r)=>s+r.walks,0),hbp:rows.reduce((s,r)=>s+r.hbp,0),shortened:rows.filter(r=>r.shortened).length};
}
return {game,report,halfName};
})();
