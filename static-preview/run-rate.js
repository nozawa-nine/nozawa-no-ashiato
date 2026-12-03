// 得点率：公開済みスコアブックのみから算出。保存処理の変更なし。
const NozawaRunRate = (() => {
 const hits=new Set(['単打','二塁打','三塁打','本塁打']);
 const reaches=new Set([...hits,'四球','死球','失策出塁','野選']);
 const valid=new Set([...reaches,'三振','ゴロ','フライ','併殺打','犠打','犠飛']);
 const yearFmt=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric'});
 const fields=['PA','H','BB','HBP','R','unresolved'];
 const empty=()=>({PA:0,H:0,BB:0,HBP:0,R:0,unresolved:0,reach:0,questionable:false});
 let pending;
 async function json(url){const r=await staticFetch(url);if(!r.ok)throw Error('公開データ取得失敗');return r.json();}
 function load(){
  if(!pending)pending=(async()=>{
   const games=await json(PUBLIC_ENDPOINTS.games);
   if(!Array.isArray(games)||new Set(games.map(g=>g.id)).size!==games.length)throw Error('試合一覧不正');
   return Promise.all(games.map(async g=>{
    const u=new URL(PUBLIC_ENDPOINTS.scorebook);u.searchParams.set('gameId',g.id);
    const b=await json(u);if(!b.ok||b.gameId!==g.id||!Array.isArray(b.plateAppearances))throw Error('打席一覧不正');
    const year=yearFmt.format(new Date(g.date)),map=new Map();
    for(const p of b.plateAppearances){
     const id=String(p.playerId||'');if(!id)throw Error('選手ID不正');
     if(!map.has(id))map.set(id,empty());const c=map.get(id),r=String(p.result||'').trim();
     if(!valid.has(r)){c.unresolved++;c.questionable=true;continue;}
     c.PA++;if(hits.has(r))c.H++;if(r==='四球')c.BB++;if(r==='死球')c.HBP++;
     if(reaches.has(r))c.reach++;
     if(!Number.isSafeInteger(p.runs)||p.runs<0||p.runs>1){c.questionable=true;continue;}
     c.R+=p.runs;if(p.runs&&!reaches.has(r))c.questionable=true;
     if(r==='本塁打'&&p.runs!==1)c.questionable=true;
    }
    // 代走による得点の帰属は打席記録だけでは確定できない。
    for(const e of b.events||[])if(e.type==='代走')for(const raw of [e.previousId,e.playerId]){
     const id=String(raw||'');if(!id)continue;if(!map.has(id))map.set(id,empty());map.get(id).questionable=true;
    }
    return {id:g.id,year,map};
   }));
  })().catch(e=>{pending=null;throw e;});return pending;
 }
 async function enrich(data,scope,value){
  const records=await load(),selected=records.filter(g=>scope==='all'||scope==='year'&&g.year===String(value)||scope==='game'&&g.id===String(value));
  if(selected.length!==data.gameCount)throw Error('集計対象試合数が一致しません');
  const totals=new Map();
  for(const g of selected)for(const [id,c] of g.map){
   if(!totals.has(id))totals.set(id,empty());const t=totals.get(id);
   for(const k of [...fields,'reach'])t[k]+=c[k];t.questionable||=c.questionable;
  }
  if([...totals.keys()].some(id=>!data.players.some(p=>String(p.id)===id)))throw Error('成績一覧にない選手がいます');
  return {...data,players:data.players.map(p=>{
   const t=totals.get(String(p.id))||empty();
   if(fields.some(k=>!Number.isSafeInteger(p[k])||p[k]!==t[k]))return {...p,reachCount:null,runRate:null,runRateIssue:'成績と打席記録が一致しません'};
   const issue=t.R>t.reach?'得点が出塁数を超えています':t.questionable?'出塁結果・得点帰属に要確認の打席あり':'';
   return {...p,reachCount:t.reach,runRate:t.reach>0&&t.R<=t.reach?t.R/t.reach:null,runRateIssue:issue};
  })};
 }
 async function safe(data,scope,value){try{return await enrich(data,scope,value);}catch(e){console.warn('得点率の集計を保留:',e.message);return {...data,runRateUnavailable:true,players:data.players.map(p=>({...p,reachCount:null,runRate:null,runRateIssue:'得点率データ未取得・不整合'}))};}}
 const eligible=p=>Number.isSafeInteger(p.reachCount)&&p.reachCount>=10&&Number.isFinite(p.runRate)&&!p.runRateIssue;
 const format=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'—';
 function rank(players){const sorted=players.filter(eligible).sort((a,b)=>b.runRate-a.runRate||String(a.name).localeCompare(String(b.name),'ja'));const groups=[];for(const p of sorted){const last=groups.at(-1);if(last&&p.R*last.players[0].reachCount===last.players[0].R*p.reachCount){last.players.push(p);continue;}const rank=last?last.rank+last.players.length:1;if(rank>3)break;groups.push({rank,players:[p],value:p.runRate});}return groups;}
 return {safe,eligible,format,rank};
})();
