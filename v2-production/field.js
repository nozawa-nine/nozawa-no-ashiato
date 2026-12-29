(()=>{
'use strict';
const $=id=>document.getElementById(id),one=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
const action=(label,fn)=>{const a=el('button',label);a.type='button';a.onclick=fn;return a};
const nav=one('.nz-nav'),body=document.body;
const bar=el('div','','club no-print'),inner=el('div'),logo=el('a','野澤の足跡','logo');
logo.href='index.html';
const brand=el('small','NOZAWA NINE');logo.append(brand);
const old=nav.querySelector('.nz-return');old.textContent='旧サイト ↗';
inner.append(logo,old);bar.append(inner,nav);body.prepend(bar);
const links=[...nav.children];
links.forEach((a,i)=>{a.setAttribute('aria-label',a.textContent);a.textContent=['試合一覧','個人成績','選手別','成績推移','タイトル','対戦別'][i]});
const analytics=el('a','分析');analytics.href='analysis.html';if(body.matches('.nz-analysis'))analytics.setAttribute('aria-current','page');nav.append(analytics);
const matchup=el('a','相手カルテ');matchup.href='matchup.html';nav.append(matchup);
const posters=el('a','ポスター');posters.href='posters.html';posters.setAttribute('aria-label','ポスターアーカイブ');nav.append(posters);
if($('ranksection')){
 const active=()=>links.forEach((a,i)=>{if(i===(location.hash==='#ranksection'?4:1))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 active();window.addEventListener('hashchange',active);
}
if(body.matches('.nz-index')){
 const norm=t=>String(t).normalize('NFKC').replace(/\s/g,'').toLowerCase();
 V2Site.load().then(site=>{
  const byID=new Map(site.games.map(g=>[g.id,g]));
  const form=el('form','','search6 no-print');form.setAttribute('role','search');form.onsubmit=e=>e.preventDefault();
  const search=el('input');search.type='search';search.placeholder='対戦相手・球場・試合ID';search.setAttribute('aria-label',search.placeholder);
  const year=el('select'),type=el('select'),count=el('output');year.setAttribute('aria-label','年度');type.setAttribute('aria-label','絞り込み');
  year.add(new Option('全年度',''));type.add(new Option('すべて',''));
  for(const t of ['詳細あり','動画あり','勝利','敗戦','引分'])type.add(new Option(t,t));
  const sections=all('#content .section').map(sec=>{
   const y=sec.querySelector('.season-title').textContent.trim();year.add(new Option(y,y));
   const items=[...sec.querySelectorAll('.game')].map(row=>{
    const id=new URL(row.querySelector('.game-main-link').href).searchParams.get('gameId'),g=byID.get(id);
    const date=row.querySelector('.date');date.textContent=date.textContent.replace(/\s/g,'').replace(/^\d+年/,'');
    const badge=row.querySelector('.result-badge');badge.textContent=({WIN:'勝',LOSE:'負',DRAW:'分'})[badge.textContent.trim()];
    const detail=row.querySelector('.game-detail-link');detail.textContent=g.recorded?'詳細 ›':'試合情報 ›';
    detail.setAttribute('aria-label',g.opponent+'戦 '+(g.recorded?'詳細':'試合情報（詳細未記録）'));
    row.classList.toggle('recorded',g.recorded);
    const video=row.querySelector('.game-video-link');if(video)video.textContent='▶ 動画';
    return {row,key:norm([g.opponent,g.venue,id].join(' ')),tags:['',g.recorded?'詳細あり':null,video?'動画あり':null,g.scoreFor>g.scoreAgainst?'勝利':g.scoreFor<g.scoreAgainst?'敗戦':'引分']};
   });
   return {sec,y,items};
  });
  function filter(){
   const q=norm(search.value);let total=0;
   sections.forEach(({sec,y,items})=>{
    let n=0;for(const {row,key,tags} of items){row.hidden=!!((year.value&&year.value!==y)||!key.includes(q)||!tags.includes(type.value));if(!row.hidden)n++}
    sec.hidden=!n;total+=n;
    sec.querySelector('.stats').hidden=n!==items.length;
   });
   count.textContent=total+' / '+site.games.length+' 試合';empty.hidden=!!total;
  }
  const empty=el('p','一致する試合がありません。条件を変更してください。','empty6');
  const reset=action('解除',()=>{year.value=type.value=search.value='';filter();search.focus()});
  form.append(search,year,type,reset,count);$('content').before(form,empty);form.oninput=filter;form.onchange=filter;filter();
 }).catch(e=>console.error(e));
}
if(body.matches('.nz-stats,.nz-player')){
 for(const id of ['bat','pit']){
  const table=$(id),wrap=table.closest('.scroll');
  const tools=el('div','','metrics6 no-print');
  const groups=id==='bat'?[['基本','打席 打数 安打 打点 得点 盗塁 打率 OPS 得点圏打率'],['打撃','打席 打数 安打 二塁打 三塁打 本塁打 塁打 四球 死球 三振 犠打 犠飛 併殺 打点 打率 出塁率 長打率 OPS 出塁数 詳細打席数 平均被投球数 得点圏打率 得点圏打数 得点圏安打 状況確認打数'],['走塁','得点 盗塁 盗塁死 盗塁成功率 出塁数 得点率']]:[['基本','登板 投球回 被安打 与四球 奪三振 失点 自責点 防御率7回 防御率 WHIP 被安打率 ピンチ時被安打率 奪三振率7回 奪三振率9回 平均投球数/回']];
  groups.push(['全項目','']);
  let selected=0;
  function update(){
   const header=table.rows[0];if(!header)return;
   const names=Array.from(header.cells,c=>c.textContent.trim().replace(/[※＊*]/g,''));
   const wanted=groups[selected][1].split(' ');
   const show=names.map((s,i)=>!i||!groups[selected][1]||wanted.includes(s)||s.startsWith('防御率')||['試合','年度','選手','記録状況'].includes(s));
   for(const tr of table.rows)for(const c of tr.cells)c.classList.toggle('skip6',show.filter(Boolean).length>1&&c.colSpan===1&&show[c.cellIndex]===false);
   [...tools.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
  }
  groups.forEach(([s],i)=>tools.append(action(s,()=>{selected=i;update();wrap.scrollLeft=0})));
  wrap.before(tools);new MutationObserver(update).observe(table,{childList:true,subtree:true});update();
 }
}
if($('ranksection')||body.matches('.nz-player')){
 const jumps=el('div','','jump6 no-print');if($('nxaPlayer')){const a=el('a','打球方向 ↓');a.href='#nxaPlayer';jumps.append(a)}if($('plate7')){const a=el('a','打席動画 ↓');a.href='#plate7';jumps.append(a)}
 for(const [id,label] of [['bat','打撃'],['resultMixSection','打席結果内訳'],['pit','投手'],['pitchResultMixSection','対戦結果内訳'],[$('ranksection')?'ranksection':'games',$('ranksection')?'タイトル':'試合別']]){
  if(!$(id))continue;const section=$(id).closest('section');if(!section.id)section.id='jump-'+id;
  const a=el('a',label+' ↓');a.href='#'+section.id;jumps.append(a);
 }
 $('scope').closest('section').append(jumps);
}
if($('compactTeam')){
 const sel=$('compactTeam'),set=el('div','','metrics6 no-print');
 function sync(){
  set.replaceChildren(...[...sel.options].map(o=>{const b=action(o.text,()=>{sel.value=o.value;sel.dispatchEvent(new Event('change',{bubbles:true}))});b.setAttribute('aria-pressed',String(sel.value===o.value));return b}));
 }
 sel.closest('label').hidden=true;sel.closest('.toolbar').append(set);
 new MutationObserver(sync).observe(sel,{childList:true,subtree:true,characterData:true});sel.addEventListener('change',()=>[...set.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===sel.selectedIndex))));sync();
}
if($('search')&&$('year')){const reset=action('条件を解除',()=>{$('search').value='';$('year').value='all';$('sort').selectedIndex=0;$('year').dispatchEvent(new Event('change'))});reset.className='clear6';$('resultStatus').before(reset)}
const topBtn=action('↑',()=>window.scrollTo(0,0));topBtn.className='top6 no-print';topBtn.setAttribute('aria-label','ページ上部へ');body.append(topBtn);
const show=()=>topBtn.hidden=scrollY<700;show();addEventListener('scroll',show,{passive:true});
})();
(()=>{
 const rank=document.querySelector('#ranksection');
 if(!rank)return;
 const titles=[...rank.querySelectorAll('.rankgroup')],tools=document.createElement('div');
 tools.className='metrics6 no-print';titles[0].before(tools);
 const switchTo=i=>{
  [...tools.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  titles.forEach((h,j)=>{let n=h;while(n&&(!n.matches('.rankgroup')||n===h)){n.classList.toggle('rankOff6',j!==i&&i!==3);n=n.nextElementSibling}});
 };
 ['期間別','歴代通算','単年度','すべて'].forEach((s,i)=>{const b=document.createElement('button');b.textContent=s;b.type='button';b.onclick=()=>switchTo(i);tools.append(b)});
 switchTo(0);
 const jump=()=>{if(location.hash==='#ranksection'&&!rank.closest('[hidden]'))rank.scrollIntoView()};
 const ob=new MutationObserver(()=>{jump();ob.disconnect()});if(rank.closest('[hidden]'))ob.observe(document.getElementById('statsContent'),{attributes:true,attributeFilter:['hidden']});else jump();
})();
