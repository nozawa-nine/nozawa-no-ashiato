(async()=>{
'use strict';
const $=id=>document.getElementById(id), M=NZOrder;
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
const option=(value,text)=>{const e=el('option',text);e.value=value;return e};
const opts=(select,entries,value)=>{select.replaceChildren(...entries.map(([v,t])=>option(v,t)));select.value=value};
const fmt=(v,type='n')=>v==null?'—':type==='rate'?v.toFixed(3).replace(/^0\./,'.'):type==='era'?v.toFixed(2):type==='ip'?Math.floor(v/3)+'.'+v%3:String(v);
const key=document.body.dataset.preview==='1'?'nozawa-order-preview-v28':'nozawa-order-v28';
let site,all,roster,plan=M.blank(),ref,sort={id:'PA',asc:false},rows=[],pitcherSelect,pitcherStat,member;
let scope=$('scope'),opp=$('opponent');
const msg=s=>{$('message').textContent=s};
const byId=id=>roster.find(p=>p.id===id);
const getRef=id=>ref?.rows.find(p=>p.id===id);
function opponents(){
 const prev=opp.value,gs=NZMatchup.groups(all,scope.value);
 opts(opp,[['','全対戦相手'],...gs.map(g=>[g.key,g.name])],gs.some(g=>g.key===prev)?prev:'');
}
function statText(id,isPit=false){
 if(!id)return '—';
 const r=getRef(id);if(!r)return '—';
 if(isPit)return r.pitGames?'登板 '+r.pitGames+'｜投球回 '+fmt(r.outs,'ip')+'｜防御率(7回) '+fmt(r.ERA7,'era')+(r.pitPartial?' ※':''):'投手記録なし';
 return r.batGames?'打席 '+fmt(r.PA)+'｜安打 '+fmt(r.H)+'｜OPS '+fmt(r.OPS,'rate')+(r.partial?' ※':''):'打撃記録なし';
}
function buildSlots(){
 const host=$('slots');host.replaceChildren();
 const header=el('div','','slot head');for(const t of ['打順','選手','守備','参考成績'])header.append(el('span',t,t==='参考成績'?'stat':''));
 host.append(header);rows=[];
 const players=[['','選択…'],...roster.map(p=>[p.id,M.name(p)])];
 plan.slots.forEach((r,i)=>{
  const row=el('div','','slot'),n=el('span',String(i+1),'num'),p=el('select'),pos=el('select'),stat=el('span','','stat');
  p.setAttribute('aria-label',(i+1)+'番 選手');pos.setAttribute('aria-label',(i+1)+'番 守備');
  opts(p,players,r.id);opts(pos,M.allowed(plan.mode).map(k=>[k,M.label[k]]),r.pos);
  p.onchange=()=>{plan.slots[i].id=p.value;paint()};pos.onchange=()=>{plan.slots[i].pos=pos.value;paint()};
  row.append(n,p,pos,stat);host.append(row);rows.push({row,p,pos,stat});
 });
 const pr=$('pitcherRow');pr.replaceChildren();pr.hidden=plan.mode!=='dh';
 if(plan.mode==='dh'){
  const box=el('div','','pitcher'),name=el('strong','投手（打順外）');pitcherSelect=el('select');pitcherStat=el('div','','stat');pitcherSelect.setAttribute('aria-label','打順外の投手');
  opts(pitcherSelect,players,plan.pitcher);pitcherSelect.onchange=()=>{plan.pitcher=pitcherSelect.value;paint()};box.append(name,pitcherSelect,pitcherStat);pr.append(box);
 }
}
function refreshRef(){
 ref=M.reference(site,scope.value,opp.value,all);
 $('coverage').textContent='対象 '+ref.games+'試合 ／ 自チーム打撃記録 '+ref.batGames+'試合・投手記録 '+ref.pitGames+'試合。未記録試合は個人成績に加算しません。';
 paint();
}
function table(){
 const pit=$('view').value==='pit';
 const cols=pit?[['name','選手'],['pitGames','登板'],['outs','投球回','ip'],['SO','奪三振'],['ERA7','防御率(7回)','era']]:[['name','選手'],['batGames','記録試合'],['PA','打席'],['H','安打'],['AVG','打率','rate'],['OBP','出塁率','rate'],['OPS','OPS','rate'],['SB','盗塁']];
 const inPlan=new Set([...plan.slots.map(s=>s.id),plan.mode==='dh'?plan.pitcher:'']);
 const t=el('table'),head=t.createTHead().insertRow();
 for(const [id,title] of cols){
  const th=el('th'),b=el('button',title+(sort.id===id?(sort.asc?' ↑':' ↓'):''));b.type='button';
  if(sort.id===id)th.setAttribute('aria-sort',sort.asc?'ascending':'descending');
  b.onclick=()=>{sort={id,asc:sort.id===id?!sort.asc:id==='name'||id==='ERA7'};table();b.blur?.()};th.append(b);head.append(th);
 }
 const body=t.createTBody();for(const p of M.sorted(ref.rows,sort.id,sort.asc)){
  const tr=body.insertRow();
  for(const [id,,type] of cols){
   const cell=tr.insertCell();
   if(id==='name'){cell.textContent=M.name(p)+(inPlan.has(p.id)?' ✓':'');if(inPlan.has(p.id))cell.className='assigned'}
   else{
    const partial=pit?p.pitPartial:p.partial;
    const v=(id==='batGames'||id==='pitGames')&&!p[id]?null:p[id];
    cell.textContent=fmt(v,type)+(partial&&v!=null?'※':'');if(partial&&v!=null)cell.className='partial';
   }
  }
 }
 $('reference').replaceChildren(t);
}
function field(){
 const positions={LF:[18,20],CF:[50,12],RF:[82,20],SS:[33,39], '2B':[67,39], '3B':[19,59], '1B':[81,59],P:[50,57],C:[50,85]};
 const host=$('field');host.replaceChildren();
 for(const k of Object.keys(positions)){
  const ids=k==='P'&&plan.mode==='dh'?[plan.pitcher]:plan.slots.filter(s=>s.pos===k).map(s=>s.id);
  const valid=ids.filter(Boolean),p=el('div','','field-chip'+(ids.length>1?' duplicate':''));
  const [x,y]=positions[k];p.style.left=x+'%';p.style.top=y+'%';p.append(el('span',M.label[k]),el('strong',ids.length>1?'重複':M.name(byId(valid[0]))));host.append(p);
 }
 if(plan.mode==='dh'){
  const p=el('div','','field-chip'),r=plan.slots.filter(s=>s.pos==='DH');p.style.left='84%';p.style.top='85%';p.append(el('span','DH'),el('strong',r.length>1?'重複':M.name(byId(r[0]?.id))));host.append(p);
 }
}
function printSheet(valid){
 const h=$('printSheet');h.replaceChildren();h.hidden=!valid;if(!valid)return;
 h.append(el('h1','野澤ナイン　先発オーダー'),el('p',plan.mode==='dh'?'DH制（9打者＋投手）':'通常9人制'),el('p','試合日：＿＿＿＿＿＿＿＿　対戦相手：＿＿＿＿＿＿＿＿'));
 const t=el('table'),head=t.createTHead().insertRow();for(const v of ['打順','守備','選手'])head.append(el('th',v));
 const b=t.createTBody();for(const [i,s] of plan.slots.entries()){const tr=b.insertRow();for(const v of [String(i+1),M.label[s.pos],M.name(byId(s.id))])tr.insertCell().textContent=v}
 if(plan.mode==='dh'){const tr=b.insertRow();for(const v of ['打順外','投手',M.name(byId(plan.pitcher))])tr.insertCell().textContent=v}
 h.append(t,el('p','控え・備考：＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿'),el('p','検討用。試合記録・公式な先発登録には反映されません。','print-note'));
}
function paint(){
 const ids=[...plan.slots.map(s=>s.id),...(plan.mode==='dh'?[plan.pitcher]:[])].filter(Boolean);
 const need=plan.mode==='dh'?10:9,unique=new Set(ids).size;
 $('completion').textContent=unique+' / '+need+'人';
 for(const [i,r] of rows.entries()){
  const s=plan.slots[i];r.stat.textContent=statText(s.id,s.pos==='P');r.row.className='slot'+((s.id&&ids.filter(id=>id===s.id).length>1)||plan.slots.filter(x=>x.pos===s.pos).length>1?' invalid':'');
 }
 if(plan.mode==='dh')pitcherStat.textContent=statText(plan.pitcher,true);
 const errors=M.errors(plan,roster),valid=!errors.length;
 $('validation').className='validation'+(valid?' complete':'');
 $('validation').textContent=valid?'先発オーダー完成。印刷・コピーできます。':errors.join(' ／ ');
 $('print').disabled=$('copy').disabled=!valid;
 const bench=M.unselected(plan,roster);$('benchCount').textContent=bench.length+'人';
 $('bench').replaceChildren(...bench.map(p=>el('span',M.name(p))));
 $('copyText').hidden=true;msg('');field();table();printSheet(valid);member?.refresh();
}
function replacePlan(p){plan=p;$('mode').value=p.mode;buildSlots();paint()}
try{
 site=await V2Site.load();all=aggregate(site.catalog,site.imported).selected;roster=site.catalog.roster;
 $('preview').hidden=document.body.dataset.preview!=='1';
 const years=[...new Set(all.map(g=>year(g.date)))].sort((a,b)=>b.localeCompare(a));
 opts(scope,[...years.map(y=>[y,y+'年']),['all','通算']],years[0]||'all');
 opponents();member=NZMember.controller(roster,()=>plan);buildSlots();refreshRef();
 scope.onchange=()=>{opponents();refreshRef()};opp.onchange=refreshRef;
 $('mode').onchange=()=>replacePlan(M.changeMode(plan,$('mode').value));
 $('view').onchange=()=>{sort={id:$('view').value==='pit'?'pitGames':'PA',asc:false};table()};
 $('save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify({version:1,...plan,member:member.get()}));msg('この端末のブラウザに下書きを保存しました。')}catch{msg('下書き保存に失敗しました。ブラウザの保存設定をご確認ください。')}};
 $('load').onclick=()=>{try{const raw=localStorage.getItem(key);if(!raw){msg('端末内に下書きがありません。');return}const p=M.restore(raw,roster);if(plan.slots.some(s=>s.id)||plan.pitcher||member.hasEdits()){if(!confirm('現在の未保存の内容を置き換えますか？'))return}replacePlan(p);member.restore(JSON.parse(raw).member);msg('下書きを読み込みました。')}catch(e){msg('下書きを読み込めません：'+e.message)}};
 $('reset').onclick=()=>{if((plan.slots.some(s=>s.id)||plan.pitcher||member.hasEdits())&&!confirm('現在のオーダーを空にしますか？ 保存済み下書きは残ります。'))return;replacePlan(M.blank(plan.mode));member.reset();msg('新規オーダーを開始しました。')};
 $('print').onclick=()=>{if(!M.errors(plan,roster).length){member.printA4();window.print()}};
 $('copy').onclick=async()=>{if(M.errors(plan,roster).length)return;const text=M.lineupText(plan,roster);try{await navigator.clipboard.writeText(text);msg('オーダーをコピーしました。')}catch{const t=$('copyText');t.value=text;t.hidden=false;t.focus();t.select();msg('コピー欄を表示しました。端末のコピー操作をご利用ください。')}};
 $('status').hidden=true;$('content').hidden=false;
}catch(e){$('status').textContent='読み込みに失敗しました：'+e.message;console.error(e)}
})();
