// All preview pages use the same source and validate the whole set before displaying it.
const V2Site=(()=>{
 let pending;
 const validId=id=>typeof id==='string'&&/^G\d{3,8}$/.test(id);
 async function get(path){const r=await fetch(new URL(path,document.baseURI),{cache:'no-cache'});if(!r.ok)throw Error(path+' HTTP '+r.status);return r.json()}
 async function read(){
 const files=['games','stats','game-stats','scorebooks'];const [bundles,manifest]=await Promise.all([Promise.all(files.map(f=>get('../static-preview/'+f+'.json'))),get('records/manifest.json')]);
 if(bundles.some(b=>b.schema!==1||!b.payload||typeof b.generatedAt!=='string'||b.generatedAt!==bundles[0].generatedAt)||!Number.isFinite(Date.parse(bundles[0].generatedAt)))throw Error('旧公開データの形式または更新日時が不一致');
 const [games,stats,gameStats,books]=bundles.map(b=>b.payload);
 if(!Array.isArray(games)||new Set(games.map(g=>g.id)).size!==games.length||!Array.isArray(stats.all?.players))throw Error('旧公開データの試合・名簿が不正');
 const legacy={games,stats:stats.all,gameStats,books:Object.fromEntries(Object.entries(books).map(([k,v])=>[k,{pa:v.plateAppearances||[],events:v.events||[]}]))};
 if(manifest.schema!==1||!Array.isArray(manifest.games)||manifest.games.length>2000)throw Error('公開試合一覧の形式が不正');
 const seen=new Set();for(const e of manifest.games){if(!validId(e.id)||seen.has(e.id)||!Number.isSafeInteger(e.revision)||e.revision<1)throw Error('公開試合一覧に重複または不正なID・版番号');seen.add(e.id)}
 const entries=[];for(let i=0;i<manifest.games.length;i+=8){entries.push(...await Promise.all(manifest.games.slice(i,i+8).map(async e=>{const x=await get('records/public-'+e.id+'.json');if(x.game?.id!==e.id||x.game.revision!==e.revision||x.schema!=='nozawa-v2-public-preview-1'||x.ended!==true||!Array.isArray(x.score)||x.score.length!==2||!x.score.every(s=>s.exact===true)||!Array.isArray(x.pa)||!Array.isArray(x.timeline)||!Array.isArray(x.sources)||!x.lines||!x.names||!Array.isArray(x.bookStart)||!Array.isArray(x.bookChanges)||!x.bookHalves||!Array.isArray(x.replayFrames)||!x.replayFrames.length)throw Error(e.id+' の公開JSON・版番号・確定スコアを確認してください');return [e.id,x]})))}
 const imported=new Map(entries);merge(legacy,imported); // same validation and replacement as Ver.2.9c
 const combined=new Map(games.map(g=>[g.id,{...g,v2:false}]));for(const [id,x] of imported){const prior=combined.get(id);const source=x.sources.find(s=>typeof s==='string'&&/^[A-Za-z0-9_-]{11}$/.test(s));combined.set(id,{...prior,id,date:x.game.date+'T00:00:00+09:00',opponent:x.game.opponent,scoreFor:x.score[0].min,scoreAgainst:x.score[1].min,youtube:source?'https://www.youtube.com/watch?v='+source:(prior?.youtube||''),v2:true});}
 return {legacy,imported,games:[...combined.values()],generatedAt:bundles[0].generatedAt};
 }
 return {load:()=>pending||(pending=read()),detail:g=>g.v2?'game.html?gameId='+encodeURIComponent(g.id):'../game.html?gameId='+encodeURIComponent(g.id)};
})();
