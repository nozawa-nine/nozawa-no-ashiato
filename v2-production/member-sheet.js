/* V2.8.1: print-only member card based on the user's supplied A5 two-up form. */
const NZMember=(()=>{
'use strict';
const MAX=15,fields={date:'memberDate',venue:'memberVenue',team:'memberTeam',manager:'memberManager',opponent:'memberOpponent',label:'memberLabel'};
const defaults=()=>({date:'',venue:'',team:'野澤ナイン',manager:'',opponent:'',label:'',bench:[]});
const fieldLimits={date:10,venue:40,team:40,manager:40,opponent:40,label:12};
const candidateIds=(plan,roster)=>NZOrder.unselected(plan,roster).map(p=>p.id);
const sanitize=(raw,plan,roster)=>{
 const m=defaults(),ids=new Set(candidateIds(plan,roster));
 if(raw&&typeof raw==='object'){
  for(const k of Object.keys(fields))if(typeof raw[k]==='string')m[k]=raw[k].slice(0,fieldLimits[k]);
  if(!['','先攻','後攻'].includes(m.label))m.label='';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(m.date)||Number.isNaN(Date.parse(m.date))||new Date(m.date).toISOString().slice(0,10)!==m.date)m.date='';
  if(Array.isArray(raw.bench))m.bench=[...new Set(raw.bench.filter(id=>ids.has(id)))].slice(0,MAX);
 }
 return m;
};
const shortPos={P:'投',C:'捕','1B':'一','2B':'二','3B':'三',SS:'遊',LF:'左',CF:'中',RF:'右',DH:'DH'};
function data(plan,raw,roster){
 const issues=NZOrder.errors(plan,roster);if(issues.length)throw Error('先発オーダーを完成させてください。');
 if(!raw||!Array.isArray(raw.bench)||raw.bench.length>MAX||new Set(raw.bench).size!==raw.bench.length||raw.bench.some(id=>!candidateIds(plan,roster).includes(id)))throw Error('控え選手を確認してください。');
 const m=sanitize(raw,plan,roster),byId=new Map(roster.map(p=>[p.id,p]));
 const player=id=>{const p=byId.get(id);return {name:p?.name||'',number:!p?'':p.number==null?'---':String(p.number)}};
 const starters=plan.slots.map((s,i)=>({order:String(i+1),pos:shortPos[s.pos],...player(s.id)}));
 starters.push(plan.mode==='dh'?{order:'打順外',pos:'投',...player(plan.pitcher)}:{order:'予備',pos:'',name:'',number:''});
 const bench=candidateIds(plan,roster).filter(id=>m.bench.includes(id)).map(player);
 while(bench.length<MAX)bench.push({name:'',number:''});
 return {...m,date:m.date.replace(/-/g,'/'),starters,bench};
}
const create=(tag,txt='',cls='')=>{const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e};
function cell(tr,tag,value,span=1){const td=create(tag,value);if(span!==1)td.colSpan=span;tr.append(td);return td}
function card(d){
 const root=create('div','','member-card'),title=create('div','','member-title');
 title.append(create('strong','打 順 表'),create('span',d.label,'member-tag'));root.append(title);
 const meta=create('table','','member-meta');
 const widths=create('colgroup');for(const w of [25,25,16.67,33.33]){const col=create('col');col.style.width=w+'%';widths.append(col)}meta.append(widths);
 const mb=meta.createTBody(),r=mb.insertRow();cell(r,'th','日付');cell(r,'td',d.date);cell(r,'th','球場');cell(r,'td',d.venue);
 for(const [t,v] of [['チーム名',d.team],['監督名',d.manager],['対戦相手',d.opponent]]){const tr=mb.insertRow();cell(tr,'th',t);cell(tr,'td',v,3)}
 const batting=create('table','','member-batting'),cg=create('colgroup');for(const w of [16.67,16.67,50,16.66]){const c=create('col');c.style.width=w+'%';cg.append(c)}batting.append(cg);
 const h=batting.createTHead().insertRow();for(const label of ['打順','位置','氏名','背番号'])cell(h,'th',label);
 const body=batting.createTBody();for(const s of d.starters){const tr=body.insertRow();for(const v of [s.order,s.pos,s.name,s.number])cell(tr,'td',v)}
 const reserve=create('table','','member-reserves'),rc=create('colgroup');for(let i=0;i<3;i++)for(const w of [25,8.333]){const c=create('col');c.style.width=w+'%';rc.append(c)}reserve.append(rc);
 const rh=reserve.createTHead().insertRow();for(let i=0;i<3;i++){cell(rh,'th','氏名');cell(rh,'th','背番')}
 const rb=reserve.createTBody();for(let i=0;i<5;i++){const tr=rb.insertRow();for(let j=0;j<3;j++){const p=d.bench[i+j*5];cell(tr,'td',p.name);cell(tr,'td',p.number)}}
 root.append(meta,batting,create('div','控 え 選 手','member-reserve-title'),reserve);return root;
}
function twoUp(target,d){target.replaceChildren(card(d),card(d))}
function controller(roster,getPlan){
 const $=id=>document.getElementById(id);
 let m=defaults();
 function readFields(){for(const [k,id] of Object.entries(fields))m[k]=$(id).value}
 function writeFields(){for(const [k,id] of Object.entries(fields))$(id).value=m[k]}
 function refresh(){
  readFields();const plan=getPlan();m=sanitize(m,plan,roster);
  const list=NZOrder.unselected(plan,roster);
  $('memberBench').replaceChildren(...list.map(p=>{
   const label=create('label','','member-choice'),checkbox=create('input');checkbox.type='checkbox';checkbox.value=p.id;checkbox.checked=m.bench.includes(p.id);checkbox.disabled=!checkbox.checked&&m.bench.length>=MAX;
   checkbox.onchange=()=>{m.bench=checkbox.checked?[...m.bench,p.id].slice(0,MAX):m.bench.filter(id=>id!==p.id);refresh()};
   label.append(checkbox,create('span',NZOrder.name(p)));return label;
  }));
  $('memberBenchCount').textContent=m.bench.length+' / 15人';
  $('memberAll').disabled=list.length>MAX||list.length===0;
  $('memberNone').disabled=m.bench.length===0;
  const valid=!NZOrder.errors(plan,roster).length;
  $('memberPrint').disabled=$('memberPreview').disabled=!valid;
  $('memberStatus').textContent=valid?(list.length>MAX?'控えは15人まで個別に選択してください。':'A5横、1ページ、倍率100%（実寸）、ヘッダー・フッターなしで印刷してください。'):'先発オーダーが完成するとプレビューと印刷ができます。';
  if(valid){const d=data(plan,m,roster);twoUp($('memberPreviewSheet'),d);twoUp($('memberPrintSheet'),d)}
  else{$('memberPreviewSheet').replaceChildren();$('memberPrintSheet').replaceChildren();$('memberPreviewPanel').hidden=true}
 }
 function printA4(){$('paperStyle').textContent='';document.body.dataset.printMode='order';$('memberPrintSheet').hidden=true}
 for(const id of Object.values(fields))$(id).oninput=refresh;
 $('memberAll').onclick=()=>{const ids=candidateIds(getPlan(),roster);if(ids.length<=MAX)m.bench=ids;refresh()};
 $('memberNone').onclick=()=>{m.bench=[];refresh()};
 $('memberPreview').onclick=()=>{if(NZOrder.errors(getPlan(),roster).length)return;refresh();const p=$('memberPreviewPanel');p.hidden=false;p.open=true;p.scrollIntoView?.({block:'nearest',behavior:'smooth'})};
 $('memberPrint').onclick=()=>{if(NZOrder.errors(getPlan(),roster).length)return;refresh();document.body.dataset.printMode='member';$('paperStyle').textContent='@page { size: A5 landscape; margin: 5mm; }';$('memberPrintSheet').hidden=false;window.print()};
 if(typeof window.addEventListener==='function')window.addEventListener('afterprint',printA4);
 writeFields();
 return {refresh,hasEdits:()=>{readFields();const d=defaults();return m.bench.length>0||Object.keys(fields).some(k=>m[k]!==d[k])},get:()=>{readFields();return sanitize(m,getPlan(),roster)},restore:raw=>{m=sanitize(raw,getPlan(),roster);writeFields();refresh()},reset:()=>{m=defaults();writeFields();$('memberPreviewPanel').hidden=true;refresh()},printA4};
}
return {MAX,defaults,sanitize,data,twoUp,controller};
})();
