/* V2.8: local-only lineup planning; no writes to games or publication. */
const NZOrder=(()=>{
'use strict';
const POS=[['P','投手'],['C','捕手'],['1B','一塁'],['2B','二塁'],['3B','三塁'],['SS','遊撃'],['LF','左翼'],['CF','中堅'],['RF','右翼'],['DH','DH']];
const label=Object.fromEntries(POS);
const allowed=mode=>POS.filter(([id])=>mode==='dh'?id!=='P':id!=='DH').map(([id])=>id);
const blank=(mode='normal')=>({mode,slots:Array.from({length:9},(_,i)=>({id:'',pos:allowed(mode)[i]})),pitcher:''});
function changeMode(plan,mode){if(mode===plan.mode)return plan;return {...blank(mode),slots:plan.slots.map((r,i)=>({id:r.id,pos:allowed(mode)[i]}))}}
const name=p=>p?(p.number==null?'':'#'+p.number+' ')+p.name:'—';
function errors(plan,roster){
 const ids=new Set(roster.map(p=>p.id)),seen=new Set(),field=new Set(),issues=[];
 const add=(msg)=>issues.push(msg);
 if(!plan||!['normal','dh'].includes(plan.mode)||!Array.isArray(plan.slots)||plan.slots.length!==9)return ['オーダー形式が不正です'];
 for(const [i,r] of plan.slots.entries()){
  if(!ids.has(r.id))add((i+1)+'番：選手未選択');
  else if(seen.has(r.id))add((i+1)+'番：選手が重複');
  else seen.add(r.id);
  if(!allowed(plan.mode).includes(r.pos))add((i+1)+'番：守備位置が不正');
  else if(field.has(r.pos))add((i+1)+'番：守備位置が重複');
  else field.add(r.pos);
 }
 if(plan.mode==='dh'){
  if(!ids.has(plan.pitcher))add('投手：選手未選択');
  else if(seen.has(plan.pitcher))add('投手：打順の選手と重複');
 }
 return issues;
}
function restore(raw,roster){
 const p=JSON.parse(raw),ids=new Set(roster.map(p=>p.id));
 if(p?.version!==1||!['normal','dh'].includes(p.mode)||!Array.isArray(p.slots)||p.slots.length!==9||p.slots.some(r=>!r||typeof r.id!=='string'||(r.id&&!ids.has(r.id))||!allowed(p.mode).includes(r.pos))||typeof p.pitcher!=='string'||(p.pitcher&&!ids.has(p.pitcher))||(p.mode==='normal'&&p.pitcher))throw Error('保存内容と現在の名簿が一致しません');
 return {mode:p.mode,slots:p.slots.map(r=>({id:r.id,pos:r.pos})),pitcher:p.pitcher};
}
function unselected(p,roster){const used=new Set([...p.slots.map(s=>s.id),...(p.mode==='dh'?[p.pitcher]:[])]);return roster.filter(r=>!used.has(r.id))}
function reference(site,scope='all',opp='',all=aggregate(site.catalog,site.imported).selected){
 const games=all.filter(g=>(scope==='all'||year(g.date)===scope)&&(!opp||NZMatchup.key(g.opponent)===opp));
 const ids=new Set(games.map(g=>g.id));
 const subset=aggregate({...site.catalog,games:site.catalog.games.filter(g=>ids.has(g.id))},new Map([...site.imported].filter(([id])=>ids.has(id))));
 const detailed=games.filter(g=>g.recorded&&!g.x.finalScore);
 const batGames=detailed.filter(g=>g.x.batting.some(r=>r.t===0));
 const pitGames=detailed.filter(g=>g.x.pitching.some(r=>r.t===0));
 const own=(rows,id)=>rows.find(r=>r.t===0&&r.id==='0-'+id);
 const rows=site.catalog.roster.map(p=>{
  const q=subset.players.find(r=>r.id===p.id);
  const bg=batGames.filter(g=>own(g.x.batting,p.id)),pg=pitGames.filter(g=>own(g.x.pitching,p.id));
  const b=!!(q&&bg.length),pit=!!(q&&pg.length);
  const partial=b&&(q.batPartial||q.unresolved>0||bg.some(g=>g.x.gaps?.[0]||own(g.x.batting,p.id).partial));
  const pitPartial=pit&&(q.pitPartial||pg.some(g=>g.x.gaps?.[1]||own(g.x.pitching,p.id).counts?.partial));
  return {...p,batGames:bg.length,pitGames:pg.length,partial,pitPartial,PA:b?q.PA:null,H:b?q.H:null,AVG:b&&!partial?q.AVG:null,OBP:b&&!partial?q.OBP:null,OPS:b&&!partial?q.OPS:null,SB:b?q.SB:null,outs:pit?q.pitching.outs:null,SO:pit?q.pitching.SO:null,ERA7:pit&&!pitPartial&&!q.erUnknown?q.pitching.ERA7:null};
 });
 return {rows,games:games.length,batGames:batGames.length,pitGames:pitGames.length};
}
function sorted(rows,field,asc=false){
 return [...rows].sort((a,b)=>{
  const x=a[field],y=b[field];
  if(x==null||y==null)return Number(x==null)-Number(y==null)||a.name.localeCompare(b.name,'ja');
  return (asc?1:-1)*(typeof x==='string'?x.localeCompare(y,'ja'):x-y)||a.name.localeCompare(b.name,'ja');
 });
}
function lineupText(plan,roster){
 if(errors(plan,roster).length)throw Error('オーダーが未完成です');
 const byId=new Map(roster.map(p=>[p.id,p]));
 const lines=['野澤ナイン　先発オーダー（'+(plan.mode==='dh'?'DH制':'通常9人制')+'）',...plan.slots.map((s,i)=>(i+1)+'番　'+label[s.pos]+'　'+name(byId.get(s.id)))];
 if(plan.mode==='dh')lines.push('投手（打順外）　'+name(byId.get(plan.pitcher)));
 return lines.join('\n');
}
return {POS,label,allowed,blank,changeMode,name,errors,restore,unselected,reference,sorted,lineupText};
})();
