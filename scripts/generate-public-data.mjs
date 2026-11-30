// 野澤の足跡：公開APIから静的JSONを生成する（Node.js 20以上）
// 認証情報不要。公開APIは読み取りのみ。4ファイル検証後に出力する。
import { mkdir, mkdtemp, writeFile, rename, rm, stat } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
const PUBLIC_ENDPOINTS = Object.freeze({"stats": "https://script.google.com/macros/s/AKfycbywwCt64Kf-1AsbwuSbkH0Ch04REDeoViQ4C7vWLHPQHQ60QM4L5_2387irVW_sOlLMMQ/exec", "games": "https://script.google.com/macros/s/AKfycbzq93sES0c32ta5NPsjpp67mS3e6P9Cstxj79VBWy2RjSKYt2rVwNWt8kX7vQF70McU/exec", "scorebook": "https://script.google.com/macros/s/AKfycbxMBKXfzrTkblVDx4r5_arAeChNOjVYPvp1orHideZYf7RKuFh3MZ8mG0wfOV1h3rDk/exec"});
const scalar=(x)=>x===null||['string','number','boolean'].includes(typeof x);
const pick=(o,keys)=>{if(!o||typeof o!=='object'||Array.isArray(o))throw Error('レコード形式が不正');const r={};for(const k of keys.split(' ')){if(Object.hasOwn(o,k)){if(!scalar(o[k]))throw Error('項目形式が不正: '+k);r[k]=o[k];}}return r;};
const list=(v,keys)=>{if(!Array.isArray(v))throw Error('一覧形式が不正');return v.map(x=>pick(x,keys));};
const ids=(items,key,re)=>{const set=new Set();for(const x of items){const id=String(x[key]??'');if(!re.test(id)||set.has(id))throw Error('IDが不正または重複: '+id);set.add(id);}return set;};
function cleanGames(raw){const g=list(raw,'id date opponent scoreFor scoreAgainst venue memo photo youtube');ids(g,'id',/^G\d+$/);for(const x of g){if(typeof x.date!=='string'||!Number.isFinite(new Date(x.date).getTime()))throw Error('日付不正: '+x.id);}return g;}
function cleanStats(raw,scope,value){if(!raw||raw.ok!==true||!Number.isInteger(raw.gameCount)||raw.gameCount<0)throw Error('成績APIの応答が不正: '+scope+' '+value);if(scope==='game'&&String(raw.value)!==value)throw Error('試合別成績のID不一致: '+value);if(raw.scope!==undefined&&raw.scope!==scope)throw Error('集計範囲不一致');if(scope==='year'&&raw.value!==undefined&&String(raw.value)!==value)throw Error('年度不一致');if(!Array.isArray(raw.players))throw Error('選手一覧が不正');const players=raw.players.map(p=>{const r=pick(p,'id name number PA AB H singles doubles triples HR TB BB HBP SO SH SF GDP RBI R SB CS AVG OBP SLG OPS stealRate unresolved');if(!p.pitching)throw Error('投手成績がありません');r.pitching=pick(p.pitching,'G BF outs H HR BB HBP SO WP BK R ER ERA9 ERA7 IP');return r;});ids(players,'id',/^P\d+$/);const r={ok:true,scope,value,gameCount:raw.gameCount,players};if(Array.isArray(raw.years)){r.years=raw.years.map(String);if(r.years.some(y=>!/^\d{4}$/.test(y))||new Set(r.years).size!==r.years.length)throw Error('年度一覧が不正');}else if(scope==='all')throw Error('年度一覧がありません');return r;}
function cleanBook(raw,id){if(!raw||raw.ok!==true||String(raw.gameId)!==id)throw Error('スコアブック応答が不正: '+id);const r={ok:true,gameId:id};const fields={players:'id name',starters:'order playerId position',plateAppearances:'inning sequence order playerId result direction runs rbi',events:'sequence inning timing type order previousId playerId position',positionChanges:'sequence inning timing player1 before1 after1 player2 before2 after2',baserunningRecords:'playerId result',pitchingRecords:'appearanceOrder playerId pitchCount battersFaced outs hits homeRuns walks hitByPitch strikeouts wildPitches balks runs earnedRuns'};for(const [k,v] of Object.entries(fields)){if(Object.hasOwn(raw,k))r[k]=list(raw[k],v);else if(['players','starters','plateAppearances'].includes(k))throw Error('スコアブック必須一覧なし: '+id+' '+k);}if(Object.hasOwn(raw,'lineScore')){if(raw.lineScore===null){r.lineScore=null;}else{r.lineScore=pick(raw.lineScore,'homeAway reason finalInning finalHalf ourErrors opponentAdjust officialOur officialOpponent note');for(const k of ['opponentRuns','ourRuns'])if(Object.hasOwn(raw.lineScore,k)){const a=raw.lineScore[k];if(!Array.isArray(a)||a.some(v=>!scalar(v)))throw Error('回別得点が不正: '+id);r.lineScore[k]=a;}}}return r;}

const delay=ms=>new Promise(r=>setTimeout(r,ms));
export async function request(kind,params={}){
 const url=new URL(PUBLIC_ENDPOINTS[kind]);
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const label=kind+' '+Object.values(params).join(' ');
 for(let attempt=1;attempt<=3;attempt++){
  const start=performance.now(), controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),120000);
  let retryable=true;
  try{
   const response=await fetch(url,{signal:controller.signal,redirect:'follow',cache:'no-store'});
   if(!response.ok){retryable=[408,429,500,502,503,504].includes(response.status);throw Error('HTTP '+response.status);}
   const raw=await response.json();
   console.log(label+' OK '+((performance.now()-start)/1000).toFixed(1)+'s');
   return raw;
  }catch(e){console.warn(label+' attempt '+attempt+' failed: '+(controller.signal.aborted?'timeout':e.name));if(attempt===3||!retryable)throw Error(label+' failed after '+attempt+' attempt(s)');}
  finally{clearTimeout(timer);}
  await delay(attempt===1?5000:15000);
 }
}
const batting='PA AB H doubles triples HR TB BB HBP SO SH SF GDP RBI R SB CS unresolved'.split(' ');
const pitching='G BF outs H HR BB HBP SO WP BK R ER'.split(' ');
function assert(ok,msg){if(!ok)throw Error(msg);}
function roster(stats){return new Map(stats.players.map(p=>[p.id,p]));}
function validate(games,all,years,gameStats,books){
 const yr=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric'});
 const byYear={};for(const game of games){const y=yr.format(new Date(game.date));(byYear[y]??=[]).push(game.id);}
 const sorted=x=>Object.keys(x).sort();
 assert(isDeepStrictEqual(sorted(years),sorted(byYear)),'年度一覧と試合日が一致しません');
 const gameIds=games.map(g=>g.id).sort();
 assert(isDeepStrictEqual(sorted(gameStats),gameIds)&&isDeepStrictEqual(sorted(books),gameIds),'試合IDの欠損・余分なID');
 const master=roster(all);assert(master.size>0,'選手名簿が空です');
 const maps=new Map();
 for(const [label,s] of [['all',all],...Object.entries(years),...Object.entries(gameStats)]){
  const m=roster(s);maps.set(label,m);
  assert(m.size===master.size,label+' 選手数不一致');
  for(const [id,p] of m){const q=master.get(id);assert(q&&p.name===q.name&&p.number===q.number,label+' 選手名簿不一致');
   for(const f of batting)assert(Number.isSafeInteger(p[f])&&p[f]>=0,label+' 打撃項目不正 '+f);
   for(const f of pitching)assert(Number.isSafeInteger(p.pitching[f])&&p.pitching[f]>=0,label+' 投手項目不正 '+f);
  }
 }
 for(const id of gameIds){assert(gameStats[id].gameCount===1,id+' 試合数不正');const b=books[id], players=ids(b.players,'id',/^P\d+$/);
  assert(players.size===master.size,id+' スコアブック選手数不一致');
  for(const p of b.players)assert(master.get(p.id)?.name===p.name,id+' スコアブック名簿不一致');
  for(const [key,fields] of Object.entries({starters:['playerId'],plateAppearances:['playerId'],events:['playerId','previousId'],positionChanges:['player1','player2'],baserunningRecords:['playerId'],pitchingRecords:['playerId']})){
   for(const r of b[key]??[])for(const f of fields)assert(players.has(r[f]),id+' 選手参照不正 '+key+' '+f);
  }
 }
 for(const [label,group] of [['all',gameIds],...Object.entries(byYear)]){
  const target=label==='all'?all:years[label];assert(target.gameCount===group.length,label+' 試合数不一致');
  for(const p of target.players){for(const f of batting)assert(p[f]===group.reduce((n,id)=>n+maps.get(id).get(p.id)[f],0),label+' 打撃合計不一致 '+p.id+' '+f);
   for(const f of pitching)assert(p.pitching[f]===group.reduce((n,id)=>n+maps.get(id).get(p.id).pitching[f],0),label+' 投手合計不一致 '+p.id+' '+f);
  }
 }
}
export async function generate(get=request,pause=delay){
 const call=async(kind,params={})=>{const r=await get(kind,params);await pause(1000);return r;};
 const games=cleanGames(await call('games'));const all=cleanStats(await call('stats',{scope:'all'}),'all','');
 assert(games.length>0&&all.gameCount===games.length,'試合一覧と通算の試合数不一致');
 const years=Object.create(null),gameStats=Object.create(null),books=Object.create(null);
 for(const y of all.years)years[y]=cleanStats(await call('stats',{scope:'year',value:y}),'year',y);
 for(const {id} of games)gameStats[id]=cleanStats(await call('stats',{scope:'game',value:id}),'game',id);
 for(const {id} of games)books[id]=cleanBook(await call('scorebook',{gameId:id}),id);
 validate(games,all,years,gameStats,books);
 const checkGames=cleanGames(await call('games'));const checkAll=cleanStats(await call('stats',{scope:'all'}),'all','');
 assert(isDeepStrictEqual(checkGames,games)&&isDeepStrictEqual(checkAll,all),'生成中のデータ変更を検出。公開中止');
 const generatedAt=new Date().toISOString();
 console.log('Validated: '+games.length+' games, '+all.players.length+' players, '+all.years.length+' years');
 return Object.fromEntries(Object.entries({'games.json':games,'stats.json':{all,years},'game-stats.json':gameStats,'scorebooks.json':books}).map(([name,payload])=>[name,{schema:1,generatedAt,payload}]));
}
export async function output(files,destination){
 const dest=resolve(destination);try{await stat(dest);throw Error('出力先が既に存在します');}catch(e){if(e.code!=='ENOENT')throw e;}
 await mkdir(dirname(dest),{recursive:true});const temp=await mkdtemp(join(dirname(dest),'.nozawa-'));
 try{for(const [file,data] of Object.entries(files))await writeFile(join(temp,file),JSON.stringify(data),{flag:'wx'});await rename(temp,dest);}finally{await rm(temp,{recursive:true,force:true});}
 console.log('Generated 4 JSON files.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(!process.argv[2])throw Error('Usage: node generate-public-data.mjs OUTPUT_DIRECTORY');await output(await generate(),process.argv[2]);}
 catch(e){console.error(e.message);process.exitCode=1;}
}
