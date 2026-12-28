(()=>{
'use strict';
const $=id=>document.getElementById(id), I=NZInnings, A=NZAnalysis, M=NZMatchup;
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>n===null?'—':(100*n).toFixed(1)+'%';
const dec=n=>n===null?'—':n.toFixed(2);
const option=(v,l)=>'<option value="'+e(v)+'">'+e(l)+'</option>';
const group={reached:'先頭出塁・生還',out:'無走者1アウト',other:'その他'};
const prefix=document.body.dataset.preview?'https://nozawa-nine.github.io/nozawa-no-ashiato/v2-production/':'';
let games=[],team=0,r=null;
const gameLink=g=>'<a href="'+prefix+'game.html?gameId='+encodeURIComponent(g.game)+'">'+e(g.date)+'<br>'+e(g.opponent)+'</a>';
function table(headers,rows,empty='集計できる記録はありません。'){
 return rows.length?'<table><thead><tr>'+headers.map(h=>'<th scope="col">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(c=>'<tr>'+c.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p class="empty">'+empty+'</p>';
}
function metrics(rows,label){return rows.map(s=>'<div class="inning-stat"><div class="inning-stat-title"><strong>'+e(s.label)+'</strong><b>'+pct(s.rate)+'</b></div><div class="track" aria-hidden="true"><span style="width:'+(s.rate===null?0:s.rate*100)+'%"></span></div><div class="inning-stat-values"><span>'+label+'あり／半回<strong>'+s.scored+' / '+s.n+'</strong></span><span>合計'+label+'<strong>'+s.runs+'</strong></span><span>平均'+label+'<strong>'+dec(s.avg)+'</strong></span></div></div>').join('')}
function details(){
 if(!r)return;const f=$('detailFilter').value, rows=r.rows.filter(z=>f==='all'||f==='scored'&&z.runs>0||f==='reached'&&z.lead.group==='reached'||f==='out'&&z.lead.group==='out'||f==='free'&&z.walks+z.hbp>0||f==='none'&&z.walks+z.hbp===0);
 $('details').innerHTML=table(['試合','回','先頭打者','先頭打席結果','状態','四球','死球',team?'失点':'得点'],rows.map(z=>[gameLink(z),I.halfName(z.half)+(z.shortened?' ※':''),e(z.lead.name),z.lead.video?'<a target="_blank" rel="noopener noreferrer" href="'+e(z.lead.video.url)+'" title="動画（記録位置の10秒前から）">'+e(A.labels[z.lead.result])+' ▶</a>':e(A.labels[z.lead.result]),e(group[z.lead.group]),z.walks,z.hbp,'<span class="point-cell">'+z.runs+'</span>']),'該当する半回はありません。')+(rows.some(z=>z.shortened)?'<p class="subtle">※ 試合終了による打ち切り。 </p>':'');
}
function render(){
 const scope=$('scope').value,opponent=$('opponent').value,label=team?'失点':'得点';
 document.body.dataset.side=String(team);$('attack').setAttribute('aria-pressed',String(team===0));$('defense').setAttribute('aria-pressed',String(team===1));
 r=I.report(games,{scope,opponent,team});
 $('headline').textContent=team?'守備｜失点パターン':'攻撃｜得点パターン';
 const kpi=[['集計半回',r.total.n+' 回'],['合計'+label,r.total.n?r.total.runs+' 点':'—'],[label+'発生率',pct(r.total.rate)],['1半回あたり',dec(r.total.avg)]];
 $('kpis').innerHTML=kpi.map(([l,v])=>'<div class="metric"><span>'+e(l)+'</span><strong>'+e(v)+'</strong></div>').join('');
 $('coverage').textContent='対象 '+r.games+'試合 ／ 詳細記録 '+r.detailed+'試合 ／ 集計に使用 '+r.availableGames+'試合・'+r.total.n+'半回 ／ 除外 '+r.excluded.length+'半回'+(r.shortened?'（集計内に打ち切り '+r.shortened+'半回）':'')+(r.total.n===0?'。集計可能な記録がありません。':r.total.n<20?'。記録数が少ないため、傾向の判断は参考程度にしてください。':'。件数を確認しながら比較してください。');
 $('lead').innerHTML=metrics(r.lead,label);$('free').innerHTML=metrics(r.free,label);
 $('result').innerHTML=table(['先頭打席結果','半回数',label+'あり',label+'発生率','合計'+label,'平均'+label],r.result.map(s=>[e(s.label),s.n,s.scored,pct(s.rate),s.runs,dec(s.avg)]));
 $('excluded').hidden=!r.excluded.length;$('excludedTitle').textContent='集計から除外した半回（'+r.excluded.length+'件）';
 $('excludedRows').innerHTML=table(['試合','回','理由'],r.excluded.map(z=>[gameLink(z),I.halfName(z.half),e(z.reason)]));
 details();
}
function fillOpponents(){
 const x=$('opponent'),prev=x.value;
 const groups=M.groups(games,$('scope').value);
 x.innerHTML=option('','すべての対戦相手')+groups.map(g=>option(g.key,g.name+'（'+g.games.length+'試合）')).join('');
 x.value=groups.some(g=>g.key===prev)?prev:'';
}
$('scope').addEventListener('change',()=>{fillOpponents();render()});
$('opponent').addEventListener('change',render);$('detailFilter').addEventListener('change',details);
$('attack').addEventListener('click',()=>{team=0;render()});$('defense').addEventListener('click',()=>{team=1;render()});
if(document.body.dataset.preview)$('preview').hidden=false;
V2Site.load().then(site=>{
 games=aggregate(site.catalog,site.imported).selected;const years=[...new Set(games.map(g=>year(g.date)))].sort((a,b)=>b.localeCompare(a));
 $('scope').innerHTML=years.map(y=>option(y,y+'年')).join('')+option('all','通算');
 $('scope').value=years[0]||'all';fillOpponents();render();$('content').hidden=false;$('status').textContent='公開記録 '+games.length+'試合';
}).catch(err=>{$('content').hidden=true;$('status').textContent='公開記録を読み込めません。再読み込みしてください。';console.error(err)});
})();
