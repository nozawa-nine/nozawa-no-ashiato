const NZPlays=(()=>{
 const results={single:'単打',double:'二塁打',triple:'三塁打',hr:'本塁打',ground:'ゴロ',fly:'フライ',line:'ライナー',error:'失策出塁',fc:'野選',dp:'併殺打',sh:'犠打',sf:'犠飛',hbp:'死球',walk:'四球',k:'三振',drop:'振り逃げ出塁',unknown:'打席結果不明',SB:'盗塁成功',CS:'盗塁死'};
 const hit=new Set(['single','double','triple','hr']);
 function link(...videos){
  const v=videos.find(v=>v&&typeof v.id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v.id)&&Number.isFinite(v.seconds)&&v.seconds>=0&&v.seconds<=8640000);
  if(!v)return {url:null,seconds:null};
  const seconds=Math.max(0,Math.floor(v.seconds)-10);
  return {url:'https://www.youtube.com/watch?v='+v.id+'&t='+seconds+'s',seconds};
 }
 const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(n=>String(n).padStart(2,'0')).join(':');
 function collect(selected,pid,kind='bat',allowed){
  const out=[],id='0-'+pid;
  for(const g of selected){
   if(!g.recorded)continue;
   const pa=new Map(),found=new Map();
   const valid=c=>c&&Number.isSafeInteger(c.seq)&&c.seq>0&&Number.isSafeInteger(c.h)&&c.h>=0;
   for(const p of g.x.pa||[])if(valid(p))pa.set(p.seq,p);
   function add(c,p){
    if(!valid(c)||c.id!==id||found.has(c.seq)||allowed&&!allowed.includes(c.result))return;
    const media=link(p?.paVideo,c.video,p?.video);
    found.set(c.seq,{game:g.id,date:day(g.date),opponent:g.opponent,h:c.h,seq:c.seq,result:c.result,direction:typeof c.direction==='string'?c.direction:'',...media});
   }
   for(const c of g.x.clips||[]){
    if(!valid(c)||c.kind!==kind||c.id!==id)continue;
    const p=pa.get(c.seq);
    const match=p&&p.h===c.h&&p.result===c.result&&((kind==='bat'&&p.t===0&&p.id===id)||(kind==='pit'&&p.t===1));
    if(kind==='bat'&&p&&!match)continue;
    add(c,match?p:null);
   }
   if(kind==='bat')for(const p of pa.values())if(p.t===0&&p.id===id)add(p,p);
   out.push(...found.values());
  }
  return out.sort((a,b)=>b.date.localeCompare(a.date)||a.game.localeCompare(b.game)||a.seq-b.seq);
 }
 function player(selected,pid){
  const $=id=>document.getElementById(id),rows=collect(selected,pid);
  const filter=$('paFilter'),body=$('paRows'),n=rows.filter(x=>x.url).length;
  filter.value='all';filter.disabled=!rows.length;
  function refresh(){
   const shown=rows.filter(c=>filter.value==='all'||(filter.value==='hits'?hit.has(c.result):c.url));
   $('paCount').textContent=rows.length+'打席の明細　動画 '+n+'件'+(filter.value==='all'?'':'　表示 '+shown.length+'件');
   body.replaceChildren();
   const counts=new Map();
   for(const c of rows){
    const num=1+(counts.get(c.game)||0);counts.set(c.game,num);
    if(!shown.includes(c))continue;
    const tr=body.insertRow(),a=document.createElement('a');
    a.href=V2Site.detail({id:c.game});a.textContent=c.date+'　'+c.opponent;tr.insertCell().append(a);
    tr.insertCell().textContent='第'+num+'打席　'+(1+Math.floor(c.h/2))+'回'+(c.h%2?'裏':'表');
    const result=tr.insertCell();result.textContent=(results[c.result]||'結果不明')+(c.direction?'・'+c.direction:'');
    if(hit.has(c.result))result.className='hit7';
    const td=tr.insertCell();
    if(c.url){
     const a=document.createElement('a');a.className='watch7';a.textContent='▶ '+clock(c.seconds);a.href=c.url;
     a.target='_blank';a.rel='noopener noreferrer';a.title='YouTubeで再生（新しいタブ）';td.append(a);
    }else td.textContent='時刻なし／非公開';
   }
   if(!shown.length){const cell=body.insertRow().insertCell();cell.colSpan=4;cell.textContent=!rows.length?'選択期間に公開された打席明細はありません。':filter.value==='hits'?'この期間の安打明細はありません。':'この期間に再生できる打席動画はありません。'}
  }
  filter.onchange=refresh;refresh();
 }
 const state={};
 function sortable(t){
  const heads=Array.from(t.tHead.rows[0].cells),b=t.tBodies[0],base=Array.from(b.rows);
  function sort(){
   const wrap=t.closest('.scroll'),left=wrap?.scrollLeft,top=wrap?.scrollTop;
   const restore=()=>{if(wrap){wrap.scrollLeft=left;wrap.scrollTop=top}};
   const s=state[t.id];
   heads.forEach((h,i)=>{h.removeAttribute('aria-sort');if(s&&s.i===i)h.setAttribute('aria-sort',s.d===1?'ascending':'descending')});
   if(!s){b.append(...base);restore();return}
   const val=r=>r.cells[s.i].dataset.sortValue??r.cells[s.i].textContent.trim();
   const parse=v=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/i.test(v)?parseFloat(v):null;
   const sorted=base.slice().sort((a,b)=>{
    if(!s.i)return s.d*val(a).localeCompare(val(b),'ja');
    const x=parse(val(a)),y=parse(val(b));
    return x===null||y===null?Number(x===null)-Number(y===null):s.d*(x-y);
   });
   b.append(...sorted);restore();
  }
  heads.forEach((h,i)=>{
   const button=document.createElement('button');button.type='button';button.className='sort7';button.textContent=h.textContent;
   h.scope='col';button.title=button.textContent+'で並べ替え';
   button.onclick=()=>{const old=state[t.id],d=i===0?1:-1;state[t.id]=old?.i!==i?{i,d}:old.d===d?{i,d:-d}:null;sort()};
   h.replaceChildren(button);
  });
  if(state[t.id])sort();
  return (i,d=-1)=>{state[t.id]=i==null?null:{i,d};sort()};
 }
 return {collect,player,sortable,clock};
})();
