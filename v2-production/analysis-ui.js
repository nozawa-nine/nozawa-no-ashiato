/* Read-only UI for V2.1. Text from records is inserted as text, never markup. */
const NZAnalysisUI=(()=>{
'use strict';
const A=NZAnalysis,$=id=>document.getElementById(id);
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const node=(tag,cls,...kids)=>{const n=el(tag,'',cls);n.append(...kids);return n};
const button=(t,fn,pressed=false,cls='nxa-btn')=>{const n=el('button',t,cls);n.type='button';n.setAttribute('aria-pressed',String(pressed));n.addEventListener('click',fn);return n};
const link=(text,href,cls='')=>{const a=el('a',text,cls);a.href=href;return a};
const choice=(text,opts,value)=>{const label=el('label',text),s=el('select');s.setAttribute('aria-label',text);for(const [v,l] of opts)s.append(new Option(l,v));s.value=opts.some(o=>o[0]===value)?value:opts[0][0];label.append(s);return {label,s}};
const notice=t=>el('p',t,'nxa-note'),caption=t=>el('p',t,'nxa-caption'),empty=t=>el('p',t,'nxa-empty');
const pct=n=>n===null?'—':(n*100).toFixed(1)+'%',f3=n=>n===null?'—':n.toFixed(3),f1=n=>n===null?'—':n.toFixed(1);
const loc=()=>new URLSearchParams(location.search);
const production='https://nozawa-nine.github.io/nozawa-no-ashiato/v2-production/';
const href=(path,params={})=>{const query=new URLSearchParams(params).toString();return (document.body.dataset.preview==='1'?production:'')+path+(query?'?'+query:'')};
const within=(mode,params={})=>'analysis.html?'+new URLSearchParams({view:mode,...params});
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':');
function metrics(items){return node('div','nxa-stats',...items.map(([label,v])=>node('div','nxa-metric',el('span',label),el('strong',String(v??'—')))));}
function table(headers,rows){const t=el('table','','nxa-table'),tr=t.createTHead().insertRow();for(const h of headers){const th=el('th',h);th.scope='col';tr.append(th)}const b=t.createTBody();for(const row of rows){const r=b.insertRow();for(const v of row){const c=r.insertCell();if(v instanceof HTMLElement)c.append(v);else c.textContent=v??'—'}}return node('div','nxa-scroll',t)}
function paged(host,rows,limit=25,showPlayer=true){
 let p=0;function draw(){
  host.replaceChildren();if(!rows.length){host.append(empty('条件に一致する公開打席明細はありません。'));return}
  const n=Math.ceil(rows.length/limit),part=rows.slice(p*limit,(p+1)*limit);
  host.append(table(showPlayer?['試合','選手','回','結果','方向','映像']:['試合','回','結果','方向','映像'],part.map(r=>{
   const gameLink=link(r.date+' '+r.opponent,href('game.html',{gameId:r.game})),player=r.team===0&&/^0-P\d+$/.test(r.pid)?link(r.name,href('player.html',{playerId:r.pid.slice(2),scope:r.date.slice(0,4)})):el('span',r.name);
   const res=el('span',A.labels[r.result],r.hit?'nxa-hit':'');
   let media='時刻なし／非公開';if(r.video){media=link('▶ '+clock(r.video.seconds),r.video.url,'nxa-video');media.target='_blank';media.rel='noopener noreferrer';media.title='記録時刻の10秒前から再生（YouTube）'}
   return [gameLink,...(showPlayer?[player]:[]),Math.floor(r.half/2)+1+'回'+(r.half%2?'裏':'表'),res,r.hit?A.directionNames[r.dir]+(r.dir==='I'&&r.rawDir?'（'+r.rawDir+'）':''):['ground','fly','line','error','fc','dp','sh','sf'].includes(r.result)?r.rawDir||'—':'—',media];
  })));
  if(n>1){const prev=button('前へ',()=>{p--;draw()}),next=button('次へ',()=>{p++;draw()});prev.disabled=p===0;next.disabled=p===n-1;host.append(node('div','nxa-pager',prev,el('span',p+1+' / '+n+' ページ'),next))}
 }draw();
}
function fieldSvg(){const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 420 310');s.setAttribute('aria-hidden','true');
 const add=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);s.append(n)};
 add('path',{d:'M210 294L19 112Q210 -88 401 112Z',fill:'#88b49a',stroke:'#507f63','stroke-width':3});
 add('path',{d:'M210 294L19 112M210 294L401 112',stroke:'#f8fff7','stroke-width':2});
 add('path',{d:'M210 275L120 185L210 95L300 185Z',fill:'#c5ac84'});
 add('path',{d:'M210 250L145 185L210 120L275 185Z',fill:'#88b49a'});
 for(const [x,y] of [[210,275],[120,185],[210,95],[300,185]])add('rect',{x:x-5,y:y-5,width:10,height:10,fill:'white',transform:'rotate(45 '+x+' '+y+')'});
 add('circle',{cx:210,cy:185,r:13,fill:'#cfb58f'});return s;
}
function drawDirection(host,games,rows,{team='0',pid='',title='',showPlayer=true,compact=false}={}){
 host.replaceChildren();const base=A.select(rows,{team,pid,result:'hits'}),v=A.directions(base),ex=A.expectedHits(games,team,pid);
 const count=ex.gamesWith||v.total;
 if(title)host.append(el('h2',title));
 host.append(caption('公開打撃記録 '+ex.gamesWith+' / '+games.length+' 試合　｜　'+(count?'安打明細 '+v.total+'件（方向判明 '+v.known+'件）':'安打明細なし')));
 if(!count){host.append(empty('選択範囲に公開打撃記録がありません。未記録のため0件とは区別します。'));return}
 if(ex.total!==v.total)host.append(notice('集計済み安打 '+ex.total+'件のうち、利用できる公開安打明細は '+v.total+'件です。明細のない安打を方向別に推定しません。'));
 if(games.some(g=>!g.recorded||g.x?.gaps?.[Number(team)]||(team==='both'&&g.x?.gaps?.some(Boolean))))host.append(caption('未記録の試合・区間は集計から除外。確認できた明細のみの分布です。'));
 const field=node('div','nxa-field',fieldSvg()),breakdown=el('div','','nxa-breakdown'),box=node('div','nxa-field-layout',field,breakdown);
 let current='',buttons=[],list=el('div'),stat=el('p','','nxa-status');
 function sync(z){
  current=current===z?'':z;
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.zone===current));
  const shown=current?base.filter(r=>r.dir===current):base;
  stat.textContent=(current?A.directionNames[current]:'全方向')+'：'+shown.length+'安打　／　全'+v.total+'安打';
  paged(list,shown,compact?10:25,showPlayer);
 }
 for(const z of ['L','C','R','I']){
  const b=button('',()=>sync(z),false,'nxa-zone');b.dataset.zone=z;b.setAttribute('aria-label',A.directionNames[z]+' '+v.counts[z]+'安打');b.append(el('span',A.directionNames[z]),el('strong',String(v.counts[z])));field.append(b);buttons.push(b);
 }
 for(const z of ['L','C','R','I','U']){
  const b=button(A.directionNames[z],()=>sync(z));b.dataset.zone=z;buttons.push(b);
  const bar=el('div','','nxa-bar-fill');bar.style.width=(v.total?100*v.counts[z]/v.total:0)+'%';
  const text=v.counts[z]+'本'+(v.total?' '+Math.round(100*v.counts[z]/v.total)+'%':'');
  breakdown.append(node('div','nxa-bar-row',b,node('div','nxa-bar-track',bar),el('span',text,'nxa-count')));
 }
 host.append(box,caption('位置は方向の区分を示します。正確な落下点ではありません。方向別ボタンで安打明細を絞れます。'));
 const reset=button('全方向を表示',()=>{current='__';sync('')});
 host.append(node('div','nxa-row',stat,reset),list);current='__';sync('');
}
// Keep the filter tied to game IDs; coverage and detail rows must use the same subset.
function opponentKey(name){
 const k=String(name??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ja');
 // Known spelling variants in the public ledger. Do not merge other names by similarity.
 return !k?'__unnamed__':k==='red fingers'||k==='redfingers'?'named:redfingers':'named:'+k;
}
function opponentChoice(games,value=''){
 const groups=new Map();
 for(const g of games){
  const k=opponentKey(g.opponent),name=k==='named:redfingers'?'RED FINGERS':String(g.opponent??'').trim()||'対戦相手未登録';
  const v=groups.get(k)||{key:k,name,total:0,detail:0};
  v.total++;if(g.recorded)v.detail++;groups.set(k,v);
 }
 const ordered=[...groups.values()].sort((a,b)=>Number(b.detail>0)-Number(a.detail>0)||a.name.localeCompare(b.name,'ja'));
 const w=choice('対戦相手',[['','全対戦相手'],...ordered.map(o=>[o.key,o.name+'（詳細 '+o.detail+'/'+o.total+'試合）'])],value);
 return {...w,name:()=>groups.get(w.s.value)?.name||''};
}
function directionSubset(games,rows,key){
 if(!key)return {games,rows};
 const selected=games.filter(g=>opponentKey(g.opponent)===key),ids=new Set(selected.map(g=>g.id));
 return {games:selected,rows:rows.filter(r=>ids.has(r.game))};
}
function teamOptions(value='0'){return choice('チーム',[['0','野澤ナイン'],['1','対戦相手'],['both','両チーム']],value)}
function rosterOpts(site){return [['','全選手'],...site.catalog.roster.map(p=>['0-'+p.id,(p.number==null?'':'#'+p.number+' ')+p.name])]}
function pidChoice(site,team,value=''){const w=choice('選手',team==='0'?rosterOpts(site):[['','全選手']],value);w.s.disabled=team!=='0';return w;}
function drawTeam(host,games,rows){
 const s=A.summary(games);
 host.append(el('h2','チーム戦績'),caption('試合台帳の確定スコア：'+s.n+'試合（詳細公開 '+s.detail+'試合）'));
 host.append(metrics([['試合',s.n],['勝－敗－分',s.w+'－'+s.l+'－'+s.d],['勝率（引分除外）',pct(s.win)],['平均得点',f1(A.rate(s.rf,s.n))],['平均失点',f1(A.rate(s.ra,s.n))],['1点差 勝－敗',s.one.n?s.one.w+'－'+s.one.l:'—']]));
 host.append(el('h2','打撃・走塁（詳細記録の確認分）'),caption('打撃記録 '+s.batGames+' / '+s.n+'試合・部分記録 '+s.partial+'試合'));
 if(!s.batGames)host.append(empty('この年度に公開打撃記録がありません。'));else host.append(metrics([['安打',s.bat.H],['打率',f3(s.avg)],['OPS',f3(s.ops)],['盗塁',s.bat.SB],['盗塁成功率',pct(s.steal)]]));
 if(s.batGames<s.n||s.partial)host.append(notice('詳細記録のない試合は成績に加算しません。一部記録の比率は保留し「—」で表示します。'));
 host.append(el('h2','イニング別得点・失点（確認分）'),caption('確定した半回の得点・失点を合計。各列の対象半回数を括弧内に表示。未実施の半回は除きます。'));
 const max=Math.max(1,...s.innings.map(i=>Math.max(i.rf,i.ra)));
 if(!s.innings.length)host.append(empty('イニング別の詳細記録がありません。'));else{
 host.append(node('div','nxa-inn',el('span','回'),el('strong','得点'),el('strong','失点')));
 for(const i of s.innings){const bar=(n,d,cls)=>{const fill=el('div','','nxa-bar-fill '+cls);fill.style.width=100*n/max+'%';return node('div','nxa-run',node('div','nxa-bar-track',fill),el('span',d?n+' ('+d+')':'—'))};host.append(node('div','nxa-inn',el('span',i.inning+'回'),bar(i.rf,i.nrf,''),bar(i.ra,i.nra,'against')))}
 }
 // Compact coverage list uses all games; status is public only, not DB status.
 host.append(el('h2','公開記録の整備状況'),caption('試合一覧の登録と打席明細の有無。入力途中やDB未公開の状態は公開サイトからは判定しません。'));
 const completed=games.filter(g=>g.recorded&&rows.some(r=>r.game===g.id)).length;
 host.append(metrics([['台帳登録',s.n],['公開詳細あり',s.detail],['打席明細あり',completed],['詳細未公開',s.n-s.detail]]));
}
function drawSituations(host,rows,team,pid){
 const chosen=A.select(rows,{team,pid});const known=chosen.filter(r=>r.situation!==null).length;
 host.append(el('h2','状況別打撃成績'),caption('公開打席 '+chosen.length+'件／打席直前の走者状況を確認できる明細 '+known+'件'));
 if(!chosen.length){host.append(empty('公開打席明細がありません。'));return}
 host.append(table(['状況','打席','打数','安打','打率','四死球','三振'],A.situations(chosen).map(r=>[r.name,r.pa,r.ab,r.h,f3(r.avg),r.walk,r.k])));
 host.append(notice('各状況の確認済み明細のみ。重複する状況区分があり、合計は全打席とは一致しません。0打数の率は「—」。投球経過の不明な記録はカウント別から除外します。'));
}
function drawComparison(host,site,games,scope){
 const aggregateResult=aggregate(site.catalog,site.imported,scope),opts=rosterOpts(site).slice(1),players=aggregateResult.players;
 if(!opts.length){host.append(empty('名簿がありません。'));return;}
 const choices=[choice('選手A',opts,opts.find(p=>players.some(x=>'0-'+x.id===p[0]))?.[0]),choice('選手B',opts,opts.find(p=>p[0]!==opts.find(p=>players.some(x=>'0-'+x.id===p[0]))?.[0]&&players.some(x=>'0-'+x.id===p[0]))?.[0])];
 const content=el('div');host.append(el('h2','選手比較'),node('div','nxa-tools',...choices.map(c=>c.label)),content);
 const draw=()=>{content.replaceChildren();const q=choices.map(c=>players.find(x=>'0-'+x.id===c.s.value));const n=choices.map(c=>opts.find(o=>o[0]===c.s.value)?.[1]||'選手');const batHas=choices.map(c=>games.some(g=>g.recorded&&g.x.batting?.some(r=>r.t===0&&r.id===c.s.value))),pitHas=choices.map(c=>games.some(g=>g.recorded&&g.x.pitching?.some(r=>r.t===0&&r.id===c.s.value)));
 const vals=[['打席',x=>x.PA,batHas],['安打',x=>x.H,batHas],['打率',x=>f3(x.AVG),batHas],['出塁率',x=>f3(x.OBP),batHas],['OPS',x=>f3(x.OPS),batHas],['打点',x=>x.rbiUnknown?x.RBI+'＋不明':x.RBI,batHas],['盗塁',x=>x.SB,batHas],['投球回',x=>x.pitching.IP,pitHas],['奪三振',x=>x.pitching.SO,pitHas],['防御率（7回）',x=>x.pitching.ERA7==null?'—':x.pitching.ERA7.toFixed(2),pitHas]];
 content.append(table(['項目',...n],vals.map(([k,fn,has])=>[k,...q.map((x,i)=>x&&has[i]?fn(x):'—')])),caption('対象 '+games.length+'試合／詳細公開 '+games.filter(g=>g.recorded).length+'試合。未記録は「—」。母数の違いに注意。'));};
 choices.forEach(c=>c.s.onchange=draw);draw();
}
// V2.2 is optional on the player page: original V2.1 direction view remains independent.
function insights(){return typeof NZInsightsUI==='undefined'?null:NZInsightsUI.make({el,node,button,link,choice,notice,caption,empty,metrics,table,pct,f3,f1,href,clock})}
async function main(){
 const site=await V2Site.load(),params=loc(),years=[...new Set(site.games.map(g=>year(g.date)))].sort().reverse(),yr=$('nxaYear'),out=$('nxaContent'),tab=$('nxaTabs'),status=$('nxaStatus');
 for(const [v,l] of [...years.map(y=>[y,y+'年']),['all','通算']])yr.append(new Option(l,v));
 const initial=years.includes(params.get('scope'))||params.get('scope')==='all'?params.get('scope'):years[0]||'all';yr.value=initial;
 const ix=insights();const views=[['team','チーム分析'],['direction','打球方向'],['library','プレー検索'],['situations','状況別成績'],['compare','選手比較'],...(ix?[['pitching','投手分析'],['games','試合展開'],['records','歴代記録']]:[])];
 let mode=views.some(x=>x[0]===params.get('view'))?params.get('view'):(document.body.dataset.defaultMode||'direction'),side=['0','1','both'].includes(params.get('team'))?params.get('team'):'0',pid=params.get('playerId')?'0-'+params.get('playerId'):'',opponent='';
 const all=aggregate(site.catalog,site.imported).selected,allRows=A.collect(all);
 function render(){
  const scope=yr.value,games=all.filter(g=>scope==='all'||year(g.date)===scope),ids=new Set(games.map(g=>g.id)),rows=allRows.filter(r=>ids.has(r.game));out.replaceChildren();
  status.textContent='対象 '+games.length+' 試合 ／ 詳細公開 '+games.filter(g=>g.recorded).length+' 試合　｜　公開打席明細 '+rows.length+'件';
  tab.replaceChildren(...views.map(([v,l])=>button(l,()=>{mode=v;render()},mode===v,'nxa-tab')));
  if(mode==='team'){drawTeam(out,games,rows);if(ix)ix.manager(out,games,scope,v=>{mode=v;render()});return}
  if(ix&&mode==='pitching'){ix.pitch(out,games,site,pid);return}
  if(ix&&mode==='games'){ix.gamesView(out,games);return}
  if(ix&&mode==='records'){ix.recordView(out,games,all);return}
  if(mode==='compare'){drawComparison(out,site,games,scope);return}
  const tools=el('div','','nxa-tools'),content=el('div'),t=teamOptions(side),p=pidChoice(site,side,pid);tools.append(t.label,p.label);out.append(tools,content);
  let result=null,dir=null,linked=null,search=null,opp=null;
  if(mode==='direction'){opp=opponentChoice(games,opponent);tools.append(opp.label)}
  if(mode==='library'){
   result=choice('打席結果',[['all','全打席'],['hits','安打のみ'],...Object.entries(A.labels)],'all');
   dir=choice('安打方向',[['','指定なし'],...Object.entries(A.directionNames)],'');
   linked=el('input');linked.type='checkbox';const ll=node('label','nxa-check',linked,el('span','動画ありのみ'));
   search=el('input');search.type='search';search.placeholder='選手・相手・日付';search.setAttribute('aria-label','検索');const sl=node('label','nxa-grow',el('span','検索'),search);
   tools.append(result.label,dir.label,sl,ll);
  }
  function refresh(){
   content.replaceChildren();side=t.s.value;pid=p.s.value;
   if(mode==='direction'){
    opponent=opp.s.value;const chosen=directionSubset(games,rows,opponent);
    drawDirection(content,chosen.games,chosen.rows,{team:side,pid,title:'安打の打球方向'+(opp.name()?'｜'+opp.name():'')});return
   }
   if(mode==='situations'){drawSituations(content,rows,side,pid);return}
   const chosen=A.select(rows,{team:side,pid,result:result.s.value,linked:linked.checked,q:search.value});
   // Direction only applies to hits, not incidental direction on e.g. walks or strikeouts.
   const filtered=dir.s.value?chosen.filter(r=>r.hit&&r.dir===dir.s.value):chosen;
   content.append(el('h2','プレーライブラリ'),caption('表示 '+filtered.length+'件 ／ 動画 '+filtered.filter(r=>r.video).length+'件。時刻付き公開打席のみ動画再生可。'));
   const list=el('div');content.append(list);paged(list,filtered,30);
  }
  t.s.onchange=()=>{const c=pidChoice(site,t.s.value,'');p.s.replaceChildren(...c.s.options);p.s.value='';p.s.disabled=c.s.disabled;refresh()};p.s.onchange=refresh;
  if(mode==='direction')opp.s.onchange=refresh;
  if(mode==='library'){for(const e of [result.s,dir.s,linked])e.onchange=refresh;search.oninput=refresh;}
  refresh();
 }
 yr.onchange=render;render();$('nxaMain').hidden=false;
}
async function player(){
 const site=await V2Site.load();const player=$('player'),scope=$('scope'),host=$('nxaPlayer');if(!player||!scope||!host)return;
 let opponent='';
 const draw=()=>{
  if(!player.value||!scope.value)return;
  const games=aggregate(site.catalog,site.imported,scope.value).selected,rows=A.collect(games),o=opponentChoice(games,opponent),out=el('div'),heading=el('h2');
  host.replaceChildren(heading,node('div','nxa-tools',o.label),out);
  const refresh=()=>{heading.textContent='安打の打球方向（選択年度）'+(o.name()?'｜'+o.name():'');opponent=o.s.value;const chosen=directionSubset(games,rows,opponent);drawDirection(out,chosen.games,chosen.rows,{team:'0',pid:'0-'+player.value,showPlayer:false,compact:true})};
  o.s.onchange=refresh;refresh();
 };
 player.addEventListener('change',draw);scope.addEventListener('change',draw);draw();
}
async function game(){
 const site=await V2Site.load(),g=aggregate(site.catalog,site.imported).selected.find(g=>g.id===loc().get('gameId')),host=$('nxaGame');if(!host||!g?.recorded)return;
 const t=teamOptions('0'),out=el('div');host.replaceChildren(el('h2','安打の打球方向'),node('div','nxa-tools',t.label),out);
 const rows=A.collect([g]);const draw=()=>drawDirection(out,[g],rows,{team:t.s.value,compact:true});t.s.onchange=draw;draw();
 const gameHost=$('nxaGameInsights'),ix=insights();
 if(gameHost&&ix){gameHost.hidden=false;ix.match(gameHost,g,{replay:seq=>{if(typeof rpFrames==='undefined'||typeof rpShow!=='function')return;const i=rpFrames.findIndex(f=>f.seq===seq);if(i>=0){rpPause();rpShow(i);$('replaySection')?.scrollIntoView({block:'start'})}}})}

}
function start(){let fn=$('nxaMain')?main:$('nxaPlayer')?player:$('nxaGame')?game:null;if(fn)fn().catch(e=>{const host=$('nxaMain')?$('nxaStatus'):$('nxaPlayer')||$('nxaGame');if(host)host.textContent='分析の読み込みに失敗しました：'+e.message;console.error(e)});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
return {drawDirection,drawTeam,drawSituations,paged,start};
})();
