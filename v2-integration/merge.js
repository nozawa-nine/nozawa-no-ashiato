const BAT=['PA','AB','H','doubles','triples','HR','TB','BB','HBP','SO','SH','SF','GDP','RBI','R','SB','CS','unresolved'];
const PIT=['G','BF','outs','H','HR','BB','HBP','SO','R','ER'];
const NEW=['complete','completePitches','swings','whiffs','firstPA','firstAB','firstH','twoAB','twoH','full'];
const div=(a,b)=>b>0?a/b:null;
const year=d=>new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(d));
const day=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tokyo'}).format(new Date(d));
const counts=(o,keys)=>Object.fromEntries(keys.map(k=>{if(!Number.isSafeInteger(o[k])||o[k]<0)throw Error('不正な集計項目: '+k);return [k,o[k]]}));
function merge(legacy, imports, scope='all'){
 const roster=new Map(legacy.stats.players.map(p=>[p.id,p]));const games=new Map(legacy.games.map(g=>[g.id,{...g,source:'旧',record:legacy.gameStats[g.id],book:legacy.books[g.id]}]));
 for(const [id,x] of imports){if(x.schema!=='nozawa-v2-public-preview-1'||!x.ended||id!==x.game.id||!/^G\d{3,8}$/.test(id)||!/^\d{4}-\d{2}-\d{2}$/.test(x.game.date)||day(x.game.date)!==x.game.date||!Number.isSafeInteger(x.game.revision)||x.game.revision<1)throw Error('公開JSON形式が不正: '+id);
 const old=games.get(id);if(old&&(day(old.date)!==x.game.date||old.opponent!==x.game.opponent))throw Error(id+' の日付・対戦相手が旧記録と一致しません');
 if(!Array.isArray(x.batting)||!Array.isArray(x.pitching)||!Array.isArray(x.gaps)||!Array.isArray(x.score))throw Error('記録形式不正');
 for(const rows of [x.batting,x.pitching]){const seen=new Set();for(const r of rows){if(r.t!==0&&r.t!==1)throw Error('チーム識別不正');if(r.t!==0)continue;const pid=r.id.replace(/^0-/,'');if(!r.id.startsWith('0-')||!roster.has(pid))throw Error('名簿と照合できない自チーム選手: '+r.id);if(seen.has(pid))throw Error('選手重複: '+pid);seen.add(pid);}}
 if(x.score.length!==2||x.score.some(s=>typeof s.exact!=='boolean'||!Number.isSafeInteger(s.min)||s.min<0))throw Error('スコア不正');
 if(old && x.score.every(s=>s.exact) && (old.scoreFor!==x.score[0].min||old.scoreAgainst!==x.score[1].min))throw Error(id+' の最終スコアが旧記録と不一致');
 games.set(id,{id,date:x.game.date,opponent:x.game.opponent,source:'V2',x});}
 const selected=[...games.values()].filter(g=>scope==='all'||year(g.date)===scope);const result=new Map();let batGap=false,pitGap=false;
 for(const [id,p] of roster)result.set(id,{id,name:p.name,number:p.number,...Object.fromEntries(BAT.map(k=>[k,0])),pitching:Object.fromEntries(PIT.map(k=>[k,0])),new:Object.fromEntries(NEW.map(k=>[k,0])),batPartial:false,pitPartial:false,erUnknown:false,rbiUnknown:false,reach:0,reachUnknown:false});
 const add=(a,b,keys)=>keys.forEach(k=>a[k]+=b[k]);
 for(const g of selected){if(g.source==='旧'){
 if(!g.record?.ok||!Array.isArray(g.record.players))throw Error('旧試合成績なし '+g.id);
 const pa=g.book?.pa||[];if(!pa.length)batGap=true;if(!g.record.players.some(p=>p.pitching.G>0))pitGap=true;
 for(const p of g.record.players){const q=result.get(p.id);if(!q)throw Error('旧名簿不整合');add(q,counts(p,BAT),BAT);add(q.pitching,counts(p.pitching,PIT),PIT);
 if(p.unresolved)q.batPartial=true;
 const own=pa.filter(r=>r.playerId===p.id), valid=new Set(['単打','二塁打','三塁打','本塁打','四球','死球','失策出塁','野選']);q.reach+=own.filter(r=>valid.has(r.result)).length;
 if(own.length!==p.PA||own.reduce((s,r)=>s+(Number.isInteger(r.runs)?r.runs:0),0)!==p.R||g.book?.events.some(e=>e.type==='代走'&&[e.previousId,e.playerId].includes(p.id)))q.reachUnknown=true;
 }
 }else{const x=g.x;batGap||=!!x.gaps[0];pitGap||=!!x.gaps[1];
 for(const r of x.batting.filter(r=>r.t===0)){const q=result.get(r.id.slice(2)),c=r.counts;add(q,counts({...c,SO:c.K,unresolved:c.unknown},BAT),BAT);add(q.new,counts(c,NEW),NEW);q.batPartial||=!!r.partial;q.rbiUnknown||=c.rbiUnknown>0;q.reach+=counts(c,['reach']).reach;q.reachUnknown||=c.reach>0&&r.metrics?.runRate==null||c.R>c.reach||!!r.partial;}
 for(const r of x.pitching.filter(r=>r.t===0)){const q=result.get(r.id.slice(2)),c=r.counts;add(q.pitching,counts({...c,G:1,outs:c.O,SO:c.K},PIT),PIT);q.pitPartial||=!!c.partial||!!r.metrics?.partial||!!r.metrics?.unassigned;q.erUnknown||=c.erUnknown>0||r.metrics?.unassigned>0;}
 }}
 return {selected,batGap,pitGap,players:[...result.values()].map(q=>{let p=q.pitching;const avg=div(q.H,q.AB),obp=div(q.H+q.BB+q.HBP,q.AB+q.BB+q.HBP+q.SF),slg=div(q.TB,q.AB);return {...q,AVG:q.batPartial?null:avg,OBP:q.batPartial?null:obp,SLG:q.batPartial?null:slg,OPS:q.batPartial||obp===null||slg===null?null:obp+slg,runRate:q.reachUnknown||q.batPartial||q.R>q.reach?null:div(q.R,q.reach),avgP:div(q.new.completePitches,q.new.complete),pitching:{...p,IP:Math.floor(p.outs/3)+'.'+p.outs%3,ERA7:q.pitPartial||q.erUnknown?null:div(p.ER*21,p.outs),ERA9:q.pitPartial||q.erUnknown?null:div(p.ER*27,p.outs),WHIP:q.pitPartial?null:div((p.H+p.BB)*3,p.outs)}}})};
}
