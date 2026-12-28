/* Read-only. Public JSON data is inserted as text, never HTML. */
(()=>{
'use strict';
const M=NZMatchup, $=id=>document.getElementById(id);
const d=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=String(text);if(cls)e.className=cls;return e};
const dash='—',n=v=>v==null?dash:String(v),f=(v,places=3)=>v==null?dash:v.toFixed(places),pct=v=>v==null?dash:(v*100).toFixed(1)+'%';
const preview=document.body.dataset.preview==='1';
const base=preview?'https://nozawa-nine.github.io/nozawa-no-ashiato/v2-production/':'';
const a=(label,path,params)=>{const e=d('a',label);e.href=base+path+(params?'?'+new URLSearchParams(params):'');return e};
const metric=(label,val)=>{const e=d('div','','metric');e.append(d('span',label),d('strong',val));return e};
function note(host,msg){host.replaceChildren(d('p',msg,'empty'))}
function table(host,headers,rows,{sortField,cell}={}){
 let field=sortField,asc=false;
 function render(){
  const t=d('table'),head=t.createTHead().insertRow(),body=t.createTBody();
  for(const [k,label] of headers){
   const th=d('th');th.scope='col';
   if(sortField){
    const button=d('button',label+(field===k?(asc?' ↑':' ↓'):''));
    button.type='button';button.title=label+'で並べ替え';
    if(field===k)th.setAttribute('aria-sort',asc?'ascending':'descending');
    button.onclick=()=>{asc=field===k?!asc:k==='name';field=k;render();const next=host.querySelector('th[aria-sort] button');next?.focus()};
    th.append(button);
   }else th.textContent=label;
   head.append(th);
  }
  for(const row of sortField?M.sorted(rows,field,asc):rows){
   const tr=body.insertRow();
   for(const [k] of headers){
    const value=cell(row,k),td=tr.insertCell();
    if(value&&typeof value==='object'&&value.nodeType===1)td.append(value);else td.textContent=value??dash;
   }
  }
  host.replaceChildren(t);
 }
 render();
}
function score(r){
 $('teamName').textContent=r.name+' 戦';
 $('scoreSummary').replaceChildren(metric('対戦成績',r.w+'勝 '+r.l+'敗 '+r.d+'分'),metric('勝率',pct(r.win)),metric('平均得点',f(r.games.length?r.rf/r.games.length:null,1)),metric('平均失点',f(r.games.length?r.ra/r.games.length:null,1)),metric('得失点差',(r.rf-r.ra>0?'+':'')+String(r.rf-r.ra)));
 $('resultBar').replaceChildren(...[[r.w,'win'],[r.l,'loss'],[r.d,'draw']].map(([count,cls])=>{const s=d('span','',cls);s.style.width=(100*count/r.games.length)+'%';return s}));
 $('coverage').textContent='対戦 '+r.games.length+'試合 ／ 詳細公開 '+r.detailed+'試合。'+(r.detailed<r.games.length?' 詳細未公開の試合は勝敗・得失点のみ集計しています。':' 詳細のある試合も未記録区間が含まれる場合があります。');
}
function player(row){const e=a((row.number==null?'':'#'+row.number+' ')+row.name+(row.partial?' ※':''),'player.html',{playerId:row.id,scope:$('scope').value});e.title='選手別成績（全対戦相手）';return e}
function bat(r){
 $('batCoverage').textContent='公開打撃記録 '+r.batGames+'／'+r.games.length+'試合。列名をタップすると並べ替え。※ 部分記録。';
 const host=$('batTable');
 if(!r.batting.length){note(host,'この対戦相手の公開個人打撃記録はまだありません。');return}
 const headers=[['name','選手'],['games','試合'],['PA','打席'],['AB','打数'],['H','安打'],['RBI','打点'],['SB','盗塁'],['BB','四球'],['HBP','死球'],['SO','三振'],['AVG','打率'],['OBP','出塁率'],['OPS','OPS']];
 table(host,headers,r.batting,{sortField:'H',cell:(p,k)=>k==='name'?player(p):['AVG','OBP','OPS'].includes(k)?f(p[k]):k==='RBI'&&p.rbiUnknown?n(p[k])+'＋不明':n(p[k])});
}
function pit(r){
 $('pitCoverage').textContent='公開投手記録 '+r.pitGames+'／'+r.games.length+'試合。防御率は7回換算。※ 部分記録。';
 const host=$('pitTable');
 if(!r.pitching.length){note(host,'この対戦相手の公開個人投手記録はまだありません。');return}
 const headers=[['name','選手'],['games','登板'],['outs','投球回'],['BF','対戦打者'],['H','被安打'],['SO','奪三振'],['BB','与四球'],['HBP','与死球'],['R','失点'],['ER','自責点'],['ERA7','防御率'],['WHIP','WHIP']];
 table(host,headers,r.pitching,{sortField:'outs',cell:(p,k)=>k==='name'?player(p):k==='outs'?Math.floor(p.outs/3)+'.'+p.outs%3:['ERA7','WHIP'].includes(k)?f(p[k],2):k==='ER'&&p.erUnknown?n(p[k])+'＋不明':n(p[k])});
}
function tendencies(r){
 const host=$('tendencies'),t=r.tendencies;
 host.replaceChildren(d('h3','カウント・球数別の打撃傾向'));
 if(!t.complete){host.append(d('p','初球から打席終了まで確認できる投球記録がありません。','empty'));return}
 host.append(d('p','完全投球記録 '+t.complete+'／'+t.recorded+'打席（'+t.gameCount+'試合・'+t.totalPitches+'球）。未記録・不完全な打席は除外。','subtle'));
 const cards=d('div','','profile-grid');
 cards.append(metric('初球スイング率',pct(t.firstSwingRate)),metric('2球以内に初スイング',pct(t.firstTwoRate)),metric('初スイング平均（振った打席）',t.firstSwingAvg===null?dash:f(t.firstSwingAvg,1)+'球目'));
 host.append(cards,d('h4','何球目に手を出すか'),d('p','スイング＝空振り・ファウル・打球（バント含む）。初スイングは1打席につき1回。','subtle'));
 const numberHost=d('div','','table-scroll');
 const numHeaders=[['n','球数'],['pitches','投球数'],['swings','スイング'],['rate','スイング率'],['first','初スイング'],['firstRate','全打席中']];
 table(numberHost,numHeaders,t.numbers,{cell:(x,k)=>k==='n'?(x.n===11?'11球目以降':x.n+'球目'):k==='rate'?pct(x.swings/x.pitches):k==='firstRate'?pct(x.first/t.complete):n(x[k])});
 host.append(numberHost,d('h4','ボール・ストライクカウント別'),d('p','各投球直前のB-Sで集計。打率はそのカウントで終了した打数に対する安打数。空振り率はスイング数に対する空振り数。','subtle'));
 const countHost=d('div','','table-scroll');
 const countHeaders=[['bs','B-S'],['pitches','投球数'],['swings','スイング'],['rate','スイング率'],['missRate','空振り率'],['pa','終了打席'],['ab','打数'],['h','安打'],['avg','打率']];
 table(countHost,countHeaders,t.counts,{cell:(x,k)=>{
  if(k==='bs')return x.b+'-'+x.s;
  if(k==='rate')return x.pitches?pct(x.swings/x.pitches):dash;
  if(k==='missRate')return x.swings?pct(x.misses/x.swings):dash;
  if(k==='avg')return x.ab?f(x.h/x.ab):dash;
  return n(x[k]);
 }});
 host.append(countHost);
}
function profile(r){
 const host=$('profile'),dirs=$('directions');
 $('oppCoverage').textContent='相手チームの公開打撃記録 '+r.oppGames+'／'+r.games.length+'試合。'+(r.oppPartial?' 部分記録の確認分です。':' 確認済み明細のみの集計です。');
 $('tendencies').replaceChildren();
 if(!r.oppGames){note(host,'相手の打撃記録はまだありません。');dirs.replaceChildren();return}
 tendencies(r);
 const cards=d('div','','profile-grid'),t=r.totals;
 cards.append(metric('打席',n(t.PA)),metric('安打',n(t.H)),metric('打率',f(r.oppAvg)),metric('四球',n(t.BB)),metric('三振',n(t.K)),metric('盗塁',n(t.SB)));
 host.replaceChildren(cards);
 dirs.replaceChildren();
 dirs.append(d('h3','相手の安打方向'));
 if(!r.dirTotal){dirs.append(d('p','公開安打方向の明細はありません。','empty'));return}
 dirs.append(d('p','安打明細 '+r.dirTotal+'件'+(t.H!==null?' ／ 集計済み安打 '+t.H+'件':'')+'。方向不明も分母に含めます。','subtle'));
 for(const [k,label] of [['L','レフト'],['C','センター'],['R','ライト'],['I','内野'],['U','不明']]){
  const row=d('div','','direction-row'),track=d('div','','track'),fill=d('span');fill.style.width=(100*r.dirs[k]/r.dirTotal)+'%';track.append(fill);
  row.append(d('span',label),track,d('strong',r.dirs[k]+'本'));dirs.append(row);
 }
}
function history(r){
 const headers=[['date','日付'],['score','得点 − 失点'],['outcome','結果'],['detail','詳細']];
 table($('historyTable'),headers,r.games,{cell:(g,k)=>{
  if(k==='date')return a(day(g.date),'game.html',{gameId:g.id});
  if(k==='score')return g.scoreFor+' − '+g.scoreAgainst;
  if(k==='outcome')return g.scoreFor>g.scoreAgainst?d('span','勝','outcome win'):g.scoreFor<g.scoreAgainst?d('span','敗','outcome loss'):d('span','分','outcome draw');
  return a(g.recorded?'試合詳細':'試合情報','game.html',{gameId:g.id});
 }});
}
async function main(){
 if(preview)$('preview').hidden=false;
 const site=await V2Site.load();
 const params=new URLSearchParams(location.search),all=aggregate(site.catalog,site.imported).selected;
 const years=[...new Set(all.map(g=>year(g.date)))].sort().reverse(),scope=$('scope'),op=$('opponent');
 scope.replaceChildren(...years.map(y=>new Option(y+'年',y)),new Option('通算','all'));
 scope.value=years.includes(params.get('scope'))||params.get('scope')==='all'?params.get('scope'):years[0]||'all';
 function render(){
  const group=M.groups(all,scope.value);
  if(!group.length){$('report').hidden=true;$('empty').hidden=false;return}
  $('report').hidden=false;$('empty').hidden=true;
  const r=M.report(site,op.value,scope.value,all);score(r);bat(r);pit(r);profile(r);history(r);
 }
 function options(preferred){
  const group=M.groups(all,scope.value);
  op.replaceChildren(...group.map(g=>new Option(g.name+'（'+g.games.length+'試合）',g.key)));
  if(group.some(g=>g.key===preferred))op.value=preferred;
  op.disabled=!group.length;
  render();
 }
 op.onchange=render;scope.onchange=()=>options(op.value);
 $('status').textContent='試合台帳 '+all.length+'試合 ／ V2公開記録 '+site.imported.size+'試合';
 options(M.key(params.get('opponent')));
 $('content').hidden=false;
}
main().catch(e=>{$('status').textContent='読み込みに失敗しました：'+e.message;console.error(e)});
})();
