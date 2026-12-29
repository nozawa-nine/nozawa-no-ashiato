/* 野澤の足跡 V2.7: read-only matchup analysis, existing public schema. */
const NZMatchup=(()=>{
'use strict';
const key=name=>String(name??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ja').replace(/^red\s*fingers$/,'redfingers');
const cmp=(a,b)=>day(b.date).localeCompare(day(a.date))||Number(b.id.slice(1))-Number(a.id.slice(1));
const ratio=(n,d)=>d>0?n/d:null;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const hit=new Set(['single','double','triple','hr']);
const own=(rows,id)=>(rows||[]).find(r=>r.t===0&&r.id==='0-'+id);
function groups(games,scope='all'){
 const map=new Map();
 for(const g of [...games].sort(cmp)){
  if(scope!=='all'&&year(g.date)!==scope)continue;
  const k=key(g.opponent);
  if(!k)continue; // unnamed opponents are not assumed to be one team
  if(!map.has(k))map.set(k,{key:k,name:k==='redfingers'?'REDFINGERS':g.opponent,games:[]});
  map.get(k).games.push(g);
 }
 return [...map.values()];
}
// Count before each pitch, reconstructed only from a complete, legal PA.
// Pitch codes in the public schema: B ball, S called, K swinging, F foul, X contact, H HBP.
const swing=new Set(['K','F','X']), batted=new Set([...hit,'ground','fly','line','error','fc','dp','sh','sf']);
const atBat=new Set([...batted,'k','drop']);atBat.delete('sh');atBat.delete('sf');
function sequence(p){
 if(p?.complete!==true||!Array.isArray(p.pitches)||!p.pitches.length)return null;
 let b=0,s=0;const rows=[];
 for(let i=0;i<p.pitches.length;i++){
  const v=p.pitches[i],last=i===p.pitches.length-1;
  rows.push({b,s,v,n:i+1});
  let terminal=null;
  if(v==='B'){if(++b===4)terminal='walk'}
  else if(v==='S'||v==='K'){if(++s===3)terminal='strikeout'}
  else if(v==='F'){if(s<2)s++}
  else if(v==='X')terminal='contact';
  else if(v==='H')terminal='hbp';
  else return null;
  if(last!==!!terminal)return null;
  if(last&&!(terminal==='contact'?batted.has(p.result):terminal==='strikeout'?p.result==='k'||p.result==='drop':p.result===terminal))return null;
 }
 return rows;
}
function tendencies(games){
 const row=()=>({pitches:0,swings:0,misses:0,contacts:0,first:0,pa:0,ab:0,h:0});
 const counts=Array.from({length:4},(_,b)=>Array.from({length:3},(_,s)=>({...row(),b,s}))).flat();
 const numbers=new Map();let recorded=0,complete=0,firstSwingSum=0,swungPA=0,firstTwo=0,gameCount=0;
 for(const g of games){
  const pa=g.x?.pa||[],seen=new Set(),dup=new Set();let used=false;
  for(const p of pa){if(integer(p?.seq)&&p.seq>0){if(seen.has(p.seq))dup.add(p.seq);seen.add(p.seq)}}
  for(const p of pa){
   if(p?.t!==1)continue;
   recorded++;
   if(!integer(p.seq)||p.seq===0||dup.has(p.seq))continue;
   const seq=sequence(p);if(!seq)continue;
   ++complete;used=true;
   let didSwing=false;
   for(const [i,z] of seq.entries()){
    // 11+ is a pool of pitches, not a count of distinct plate appearances.
    const n=Math.min(z.n,11),c=counts[z.b*3+z.s];
    if(!numbers.has(n))numbers.set(n,{...row(),n});
    const k=numbers.get(n),first=!didSwing&&swing.has(z.v);
    if(first){didSwing=true;swungPA++;firstSwingSum+=z.n;if(z.n<=2)firstTwo++}
    for(const r of [c,k]){
     r.pitches++;
     if(swing.has(z.v))r.swings++;
     if(z.v==='K')r.misses++;
     if(z.v==='F'||z.v==='X')r.contacts++;
     if(first)r.first++;
     if(i===seq.length-1){r.pa++;if(atBat.has(p.result))r.ab++;if(hit.has(p.result))r.h++}
    }
   }
  }
  if(used)gameCount++;
 }
 return {counts,numbers:[...numbers.values()].sort((a,b)=>a.n-b.n),recorded,complete,gameCount,swungPA,firstTwo,firstSwingAvg:ratio(firstSwingSum,swungPA),firstSwingRate:ratio(numbers.get(1)?.swings||0,complete),firstTwoRate:ratio(firstTwo,complete),totalPitches:counts.reduce((s,c)=>s+c.pitches,0),totalSwings:counts.reduce((s,c)=>s+c.swings,0)};
}
function report(site,opponent,scope='all',all=aggregate(site.catalog,site.imported).selected){
 const g=groups(all,scope).find(x=>x.key===key(opponent));
 const games=g?.games||[],ids=new Set(games.map(g=>g.id));
 const r=aggregate({...site.catalog,games:site.catalog.games.filter(g=>ids.has(g.id))},new Map([...site.imported].filter(([id])=>ids.has(id))));
 const detailed=games.filter(g=>g.recorded&&!g.x.finalScore);
 const batGames=detailed.filter(g=>g.x.batting.some(r=>r.t===0));
 const pitGames=detailed.filter(g=>g.x.pitching.some(r=>r.t===0));
 const oppGames=detailed.filter(g=>g.x.batting.some(r=>r.t===1));
 const w=games.filter(g=>g.scoreFor>g.scoreAgainst).length,l=games.filter(g=>g.scoreFor<g.scoreAgainst).length,d=games.length-w-l;
 const rf=games.reduce((n,g)=>n+g.scoreFor,0),ra=games.reduce((n,g)=>n+g.scoreAgainst,0);
 const batting=[],pitching=[];
 for(const p of r.players){
  const bg=batGames.filter(g=>own(g.x.batting,p.id)),pg=pitGames.filter(g=>own(g.x.pitching,p.id));
  if(bg.length){
   const partial=p.batPartial||p.unresolved>0||bg.some(g=>g.x.gaps?.[0]||own(g.x.batting,p.id).partial);
   batting.push({id:p.id,name:p.name,number:p.number,games:bg.length,partial,PA:p.PA,AB:p.AB,H:p.H,RBI:p.RBI,rbiUnknown:p.rbiUnknown,SB:p.SB,BB:p.BB,HBP:p.HBP,SO:p.SO,AVG:partial?null:p.AVG,OBP:partial?null:p.OBP,OPS:partial?null:p.OPS});
  }
  if(pg.length){
   const q=p.pitching,partial=p.pitPartial||pg.some(g=>g.x.gaps?.[1]||own(g.x.pitching,p.id).counts?.partial);
   pitching.push({id:p.id,name:p.name,number:p.number,games:pg.length,partial,outs:q.outs,BF:q.BF,H:q.H,SO:q.SO,BB:q.BB,HBP:q.HBP,R:q.R,ER:q.ER,erUnknown:p.erUnknown,ERA7:partial||p.erUnknown?null:q.ERA7,WHIP:partial?null:q.WHIP});
  }
 }
 // Opponent player IDs are local to a game. Aggregate team counts only.
 const totals={PA:0,AB:0,H:0,BB:0,HBP:0,K:0,SB:0};let oppPartial=false;
 for(const g of oppGames){
  oppPartial ||= !!g.x.gaps?.[1];
  for(const b of g.x.batting.filter(b=>b.t===1)){
   oppPartial ||= !!b.partial||!integer(b.counts?.unknown)||b.counts.unknown>0;
   for(const k of Object.keys(totals)){
    if(!integer(b.counts?.[k])){totals[k]=null;oppPartial=true}
    else if(totals[k]!==null)totals[k]+=b.counts[k];
   }
  }
 }
 // Only confirmed hits in PA detail. Never infer an exact landing point.
 const dirs={L:0,C:0,R:0,I:0,U:0};
 for(const g of detailed){
  const pa=g.x.pa||[],seq=new Set(),duplicate=new Set();
  for(const p of pa){if(!p||!integer(p.seq)||p.seq===0)continue;if(seq.has(p.seq))duplicate.add(p.seq);seq.add(p.seq)}
  for(const p of pa){
   if(!p||p.t!==1||!hit.has(p.result)||!integer(p.seq)||p.seq===0||duplicate.has(p.seq))continue;
   const dir=p.direction;
   const z=['左','左翼','レフト'].includes(dir)?'L':['中','中堅','センター'].includes(dir)?'C':['右','右翼','ライト'].includes(dir)?'R':['投','捕','一','二','三','遊','投手','捕手','一塁','二塁','三塁','遊撃','内野'].includes(dir)?'I':'U';
   dirs[z]++;
  }
 }
 return {name:g?.name||'',games,detailed:detailed.length,batGames:batGames.length,pitGames:pitGames.length,oppGames:oppGames.length,w,l,d,rf,ra,win:ratio(w,w+l),batting,pitching,totals,oppPartial,tendencies:tendencies(detailed),oppAvg:oppGames.length&&!oppPartial&&totals.H!==null&&totals.AB!==null?ratio(totals.H,totals.AB):null,dirs,dirTotal:Object.values(dirs).reduce((a,b)=>a+b,0)};
}
function sorted(rows,field,ascending=false){
 return [...rows].sort((a,b)=>{
  const x=a[field],y=b[field];
  if(x==null||y==null)return Number(x==null)-Number(y==null)||a.name.localeCompare(b.name,'ja');
  return (ascending?1:-1)*(typeof x==='string'?x.localeCompare(y,'ja'):x-y)||a.name.localeCompare(b.name,'ja');
 });
}
return {key,groups,report,sorted,tendencies};
})();
