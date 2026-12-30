// All preview pages use the same source and validate the whole set before displaying it.
const V2Site=(()=>{
 let pending;
 // Known alias only: keep archived JSON/DB unchanged and normalize the public display copy.
 const opponentName=name=>typeof name==='string'&&name.normalize('NFKC').replace(/\s+/g,'').toUpperCase()==='REDFINGERS'?'REDFINGERS':name;
 const memoText=value=>typeof value==='string'?value.replace(/\bred\s*fingers\b/gi,'REDFINGERS'):value;
 const validId=id=>typeof id==='string'&&/^G\d{3,8}$/.test(id);
 // A locally recorded game can also have an explicitly published YouTube link
 // attached to its score events and plate appearances, without a sources entry.
 // Only use an unambiguous public video ID; never infer from private input data.
 const validVideoId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);
 function linkedVideoId(x){
  if(!x)return null;
  const ids=new Set();
  const add=v=>{if(v&&validVideoId(v.id)&&Number.isFinite(v.seconds)&&v.seconds>=0&&v.seconds<=8640000)ids.add(v.id)};
  for(const p of x.pa)add(p.paVideo);
  for(const f of x.replayFrames)add(f.scoreVideo);
  return ids.size===1?ids.values().next().value:null;
 }
 const youtubeUrl=id=>'https://www.youtube.com/watch?v='+id;

 async function get(path){const r=await fetch(new URL(path,document.baseURI),{cache:'no-cache'});if(!r.ok)throw Error(path+' HTTP '+r.status);return r.json()}
 async function read(){
 const [catalog,manifest]=await Promise.all([get('catalog.json'),get('records/manifest.json')]);
 if(catalog.schema!==1||!Array.isArray(catalog.games)||!Array.isArray(catalog.roster)||new Set(catalog.games.map(g=>g.id)).size!==catalog.games.length||new Set(catalog.roster.map(r=>r.id)).size!==catalog.roster.length||catalog.games.some(g=>!validId(g.id)||!Number.isFinite(Date.parse(g.date))||typeof g.opponent!=='string'||![g.scoreFor,g.scoreAgainst].every(n=>Number.isSafeInteger(n)&&n>=0))||catalog.roster.some(r=>!/^P\d+$/.test(r.id)||typeof r.name!=='string'))throw Error('試合台帳・選手名簿が不正');
 if(manifest.schema!==1||!Array.isArray(manifest.games)||manifest.games.length>2000)throw Error('公開試合一覧の形式が不正');
 const seen=new Set();for(const e of manifest.games){if(!validId(e.id)||seen.has(e.id)||!Number.isSafeInteger(e.revision)||e.revision<1)throw Error('公開試合一覧に重複または不正なID・版番号');seen.add(e.id)}
 const entries=[];for(let i=0;i<manifest.games.length;i+=8){entries.push(...await Promise.all(manifest.games.slice(i,i+8).map(async e=>{const x=await get('records/public-'+e.id+'.json');if(x.game?.id!==e.id||x.game.revision!==e.revision||x.schema!=='nozawa-v2-public-preview-1'||x.ended!==true||!Array.isArray(x.score)||x.score.length!==2||!x.score.every(s=>s.exact===true)||!Array.isArray(x.pa)||!Array.isArray(x.timeline)||!Array.isArray(x.sources)||!x.lines||!x.names||!Array.isArray(x.bookStart)||!Array.isArray(x.bookChanges)||!x.bookHalves||!Array.isArray(x.replayFrames)||!x.replayFrames.length)throw Error(e.id+' の公開JSON・版番号・確定スコアを確認してください');return [e.id,x]})))}
 const displayCatalog={...catalog,games:catalog.games.map(g=>({...g,opponent:opponentName(g.opponent),...(typeof g.memo==='string'?{memo:memoText(g.memo)}:{})}))};
 const imported=new Map(entries.map(([id,x])=>[id,{...x,game:{...x.game,opponent:opponentName(x.game.opponent)}}]));
 const result=aggregate(displayCatalog,imported);
 const games=result.selected.map(g=>{const {x,...meta}=g;const source=x?.sources.find(validVideoId);const linked=linkedVideoId(x);return {...meta,youtube:source?youtubeUrl(source):(g.youtube||(linked?youtubeUrl(linked):''))};});
 return {catalog:displayCatalog,imported,games};
 }
 return {opponentName,load:()=>pending||(pending=read()),detail:g=>'game.html?gameId='+encodeURIComponent(g.id)};
})();
