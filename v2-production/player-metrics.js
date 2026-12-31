/* V3.3.5 — read-only statistics from published game summaries and verified PA frames. */
const NZPlayerMetrics = (() => {
 'use strict';
 const HITS = new Set(['single','double','triple','hr']);
 const AB = new Set([...HITS,'ground','fly','line','error','fc','dp','k','drop']);
 const CATS = [
  ['single','単打','#147a70'],['double','二塁打','#2a9d83'],['triple','三塁打','#76b99e'],['hr','本塁打','#005b4e'],
  ['walk','四球','#d3a139'],['hbp','死球','#e8bc68'],
  ['k','三振（振り逃げ含む）','#bd504f'],
  ['groundI','内野ゴロ','#527da6'],['groundO','外野ゴロ','#779bc1'],['groundU','方向不明ゴロ','#98b5cf'],
  ['flyI','内野フライ','#785da0'],['flyO','外野フライ','#a18bc3'],['flyU','方向不明フライ','#bfb0d5'],
  ['line','ライナー','#2c8da8'],['error','失策出塁','#b28848'],['fc','野選','#82705f'],
  ['dp','併殺打','#355776'],['sh','犠打','#92a14c'],['sf','犠飛','#b4bd73'],['unknown','結果不明・明細なし','#a5adb2']
 ];
 const catKeys = new Set(CATS.map(c=>c[0]));
 const int = n=>Number.isSafeInteger(n)&&n>=0;
 const rate = (n,d)=>d>0?n/d:null;
 const fmt = (n,d=3)=>n==null?'—':n.toFixed(d);
 const percent = (n,d)=>d>0?(100*n/d).toFixed(1)+'%':'—';
 function direction(v){
  if(['左','中','右','左翼','中堅','右翼','レフト','センター','ライト','外野'].includes(v))return 'O';
  if(['投','捕','一','二','三','遊','投手','捕手','一塁','二塁','三塁','遊撃','内野'].includes(v))return 'I';
  return 'U';
 }
 function category(p){
  if(p.result==='ground'||p.result==='fly')return p.result+direction(p.direction);
  if(p.result==='drop')return 'k';
  return catKeys.has(p.result)?p.result:'unknown';
 }
 function unique(rows){
  const m=new Map(),dups=new Set();
  for(const p of Array.isArray(rows)?rows:[]){
   if(!p||!int(p.seq)||p.seq===0)continue;
   if(m.has(p.seq))dups.add(p.seq);else m.set(p.seq,p);
  }
  for(const k of dups)m.delete(k);
  return m;
 }
 function matchedBefore(p,f){
  const b=f?.before;
  return f?.kind==='play'&&f.result===p.result&&b&&b.half===p.h&&b.team===p.t&&b.batter===p.id&&int(b.outs)&&b.outs<=2?b:null;
 }
 function verifiedBefore(x,p,f){
  const b=matchedBefore(p,f);
  if(!b)return null;
  // The inning must have complete runner-state coverage; missed pitch counts alone do not invalidate base state.
  const half=x.bookHalves?.[p.h];
  if(half){if(!Array.isArray(half.gaps)||half.gaps.length)return null;}
  else{
   // A walk-off or time-limit finish may leave the final half open, without
   // a bookHalves entry. Accept only a confirmed finish in that same half
   // with no recording gap for the attacking team and an exact score line.
   const last=Array.isArray(x.replayFrames)?x.replayFrames.at(-1):null;
   if(x.ended!==true||x.gaps?.[p.t]!==false||x.lines?.[p.h]?.exact!==true||
    last?.kind!=='finish'||last.before?.half!==p.h||!int(last.seq)||last.seq<=p.seq)return null;
  }
  if(!Array.isArray(b.bases)||b.bases.length!==3||!b.bases.every(v=>v===null||(v&&typeof v.id==='string'&&v.id.startsWith(p.t+'-'))))return null;
  return b;
 }
 function emptyCounts(){return Object.fromEntries(CATS.map(([k])=>[k,0]));}
 function blank(){return {pa:0,counts:emptyCounts(),batSituationPA:0,batRispPA:0,batRispCounts:emptyCounts(),pitchPA:0,pitchCounts:emptyCounts(),pitchSituationPA:0,pitchRispPA:0,pitchRispCounts:emptyCounts(),pitchConflicts:0,batAB:0,batH:0,batCheck:0,pitAB:0,pitH:0,pitCheck:0,baaAB:0,baaH:0,pobpN:0,pobpD:0,pobpInvalid:false,k:0,outs:0,batConflicts:0,baaInvalid:false,kInvalid:false,pitRecorded:false,pipPitches:0,pipOuts:0,pipInvalid:false};}
 function calculate(games){
  const all=new Map(),get=id=>{if(!all.has(id))all.set(id,blank());return all.get(id)};
  for(const g of games){
   if(!g.recorded||!g.x)continue;
   const x=g.x,pa=[...unique(x.pa).values()].filter(p=>int(p.h)&&[0,1].includes(p.t)&&typeof p.id==='string'&&p.id.startsWith(p.t+'-')),frames=unique(x.replayFrames);
   const ownBat=new Map((x.batting||[]).filter(r=>r.t===0).map(r=>[r.id,r]));
   const ownPit=new Map((x.pitching||[]).filter(r=>r.t===0).map(r=>[r.id,r]));
   for(const [id,r] of ownBat){
    const a=get(id.slice(2)),p=pa.filter(p=>p.t===0&&p.id===id),c=r.counts;
    if(!int(c?.PA)||p.length>c.PA||p.filter(v=>AB.has(v.result)).length>c.AB||p.filter(v=>HITS.has(v.result)).length>c.H){a.batConflicts++;continue;}
    a.pa+=c.PA;
    a.counts.unknown+=c.PA-p.length;
    for(const v of p){
     a.counts[category(v)]++;
     const b=verifiedBefore(x,v,frames.get(v.seq));
     if(!b)continue;
     a.batSituationPA++;
     const risp=!!(b.bases[1]||b.bases[2]);
     if(risp){a.batRispPA++;a.batRispCounts[category(v)]++;}
     if(!AB.has(v.result))continue;
     a.batCheck++;
     if(risp){a.batAB++;if(HITS.has(v.result))a.batH++;}
    }
   }
   for(const [id,r] of ownPit){
    const a=get(id.slice(2)),c=r.counts;
    a.pitRecorded=true;const partial=c?.partial||r.metrics?.partial||r.metrics?.unassigned;
    if(partial||!int(c?.AB)||!int(c?.H)||c.H>c.AB)a.baaInvalid=true;else{a.baaAB+=c.AB;a.baaH+=c.H;}
    if(partial||![c?.AB,c?.H,c?.BB,c?.HBP,c?.SF].every(int)||c.H>c.AB)a.pobpInvalid=true;
    else{a.pobpN+=c.H+c.BB+c.HBP;a.pobpD+=c.AB+c.BB+c.HBP+c.SF;}
    if(partial||!int(c?.O)||!int(c?.K))a.kInvalid=true;else{a.k+=c.K;a.outs+=c.O;}
    // P/IP uses a weighted total of pitches and outs, not an average of game rates.
    // Unknown pitch counts or incomplete defensive records must not lower the rate.
    if(c?.partial!==false||c?.pitchPartial!==false||r.metrics?.partial||x.gaps?.[1]===true||!int(c?.P)||!int(c?.O))a.pipInvalid=true;
    else{a.pipPitches+=c.P;a.pipOuts+=c.O;}
   }
   // Pitcher outcome distribution uses BF (not AB) and matches the pitcher at the
   // decisive recorded play. Missing/ambiguous attribution remains unknown.
   const byPitcher=new Map(),clipIds=new Map();
   for(const c of x.clips||[]){
    if(c?.kind!=='pit'||!int(c.seq)||typeof c.id!=='string')continue;
    const list=clipIds.get(c.seq)||[];list.push(c);clipIds.set(c.seq,list);
   }
   for(const p of pa){
    if(p.t!==1)continue;
    const b=matchedBefore(p,frames.get(p.seq));
    if(!b||!ownPit.has(b.pitcher))continue;
    const clips=clipIds.get(p.seq)||[];
    if(clips.some(c=>c.id!==b.pitcher||c.result!==p.result||c.h!==p.h))continue;
    const list=byPitcher.get(b.pitcher)||[];list.push(p);byPitcher.set(b.pitcher,list);
   }
   for(const [id,r] of ownPit){
    const a=get(id.slice(2)),c=r.counts,ps=byPitcher.get(id)||[];
    if(!int(c?.BF)){a.pitchConflicts++;continue;}
    a.pitchPA+=c.BF;
    const checks=[
     ['AB',p=>AB.has(p.result)],['H',p=>HITS.has(p.result)],
     ['HR',p=>p.result==='hr'],['K',p=>p.result==='k'||p.result==='drop'],
     ['BB',p=>p.result==='walk'],['HBP',p=>p.result==='hbp'],
     ['SH',p=>p.result==='sh'],['SF',p=>p.result==='sf'],
     ['ROE',p=>p.result==='error'],['FC',p=>p.result==='fc']
    ];
    if(ps.length>c.BF||checks.some(([k,pred])=>int(c[k])&&ps.filter(pred).length>c[k])){
     a.pitchConflicts++;a.pitchCounts.unknown+=c.BF;continue;
    }
    a.pitchCounts.unknown+=c.BF-ps.length;
    for(const p of ps){
     a.pitchCounts[category(p)]++;
     const b=verifiedBefore(x,p,frames.get(p.seq));
     if(!b||b.pitcher!==id)continue;
     a.pitchSituationPA++;
     const risp=!!(b.bases[1]||b.bases[2]);
     if(risp){a.pitchRispPA++;a.pitchRispCounts[category(p)]++;}
     // Keep the established AB-based rate aligned with the same verified
     // attribution used by the PA/BF-based distribution.
     if(AB.has(p.result)&&int(c.AB)&&int(c.H)){
      a.pitCheck++;if(risp){a.pitAB++;if(HITS.has(p.result))a.pitH++;}
     }
    }
   }
  }
  return all;
 }
 const batHead=['得点圏打率','得点圏打数','得点圏安打','状況確認打数'];
 const pitHead=['被安打率','ピンチ時被安打率','奪三振率7回','奪三振率9回','被打数','ピンチ時被打数','ピンチ時被安打','状況確認被打数','平均投球数/回'];
 function batCells(a){return a?[fmt(rate(a.batH,a.batAB)),a.batCheck?a.batAB:'—',a.batCheck?a.batH:'—',a.batCheck]:batHead.map(()=> '—');}
 function avgPitchPerInning(a){return fmt(a?.pitRecorded&&!a.pipInvalid?rate(a.pipPitches*3,a.pipOuts):null,1);}
 function pitCells(a){return a?.pitRecorded?[fmt(a.baaInvalid?null:rate(a.baaH,a.baaAB)),fmt(rate(a.pitH,a.pitAB)),fmt(a.kInvalid?null:rate(a.k*21,a.outs),2),fmt(a.kInvalid?null:rate(a.k*27,a.outs),2),a.baaInvalid?'—':a.baaAB,a.pitCheck?a.pitAB:'—',a.pitCheck?a.pitH:'—',a.pitCheck,avgPitchPerInning(a)]:pitHead.map(()=> '—');}
 const E=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
 // Official batter rates use AB and the OBP denominator, never total PA.
 const batRateDefs=[['avg','打率','#147a70'],['obp','出塁率','#2d779d']];
 function batterRates(p,a,risp){
  const missing={numerator:null,denominator:null,value:null};
  const empty={avg:missing,obp:missing};
  if(!p||!a)return empty;
  const c=risp?a.batRispCounts:p;
  if(!risp&&(p.batPartial||a.batConflicts))return empty;
  const ab=risp?a.batAB:c.AB,h=risp?a.batH:c.H,bb=risp?c.walk:c.BB,hbp=risp?c.hbp:c.HBP,sf=risp?c.sf:c.SF;
  if(![ab,h].every(int)||h>ab)return empty;
  const make=(numerator,denominator)=>({numerator,denominator,value:rate(numerator,denominator)});
  return {avg:make(h,ab),obp:[bb,hbp,sf].every(int)?make(h+bb+hbp,ab+bb+hbp+sf):missing};
 }
 // Pitcher rates use the same official denominators as batter rates.
 const pitRateDefs=[['avg','被打率','#147a70'],['obp','被出塁率','#2d779d']];
 function pitcherRates(a,risp){
  const missing={numerator:null,denominator:null,value:null};
  const empty={avg:missing,obp:missing};
  if(!a?.pitRecorded)return empty;
  const make=(numerator,denominator)=>({numerator,denominator,value:rate(numerator,denominator)});
  if(!risp)return {avg:a.baaInvalid?missing:make(a.baaH,a.baaAB),obp:a.pobpInvalid?missing:make(a.pobpN,a.pobpD)};
  const c=a.pitchRispCounts,ab=a.pitAB,h=a.pitH;
  // A missing or unmatched at-bat must not make a verified RISP OBP look better.
  const classifiedAB=[...HITS,'k','groundI','groundO','groundU','flyI','flyO','flyU','line','error','fc','dp'].reduce((n,k)=>n+c[k],0);
  const classifiedH=[...HITS].reduce((n,k)=>n+c[k],0);
  const completeAB=classifiedAB===ab&&classifiedH===h&&c.unknown===0;
  return {avg:make(h,ab),obp:completeAB?make(h+c.walk+c.hbp,ab+c.walk+c.hbp+c.sf):missing};
 }
 const pitchLabel={single:'被単打',double:'被二塁打',triple:'被三塁打',hr:'被本塁打',walk:'与四球',hbp:'与死球',k:'奪三振（振り逃げ含む）'};
 function mix(root,players,metrics,{scope='all',individual=false,pitching=false,focusMode=false,scrollLeft=0}={}){
  root.replaceChildren();
  const risp=root.dataset.risp==='1';
  const cats=CATS.map(([k,l,c])=>[k,pitching?(pitchLabel[k]||l):l,c]);
  const rateDefs=pitching?pitRateDefs:batRateDefs;
  const fullPAKey=pitching?'pitchPA':'pa',fullCountKey=pitching?'pitchCounts':'counts',issueKey=pitching?'pitchConflicts':'batConflicts';
  const situationKey=pitching?'pitchSituationPA':'batSituationPA';
  const paKey=risp?(pitching?'pitchRispPA':'batRispPA'):fullPAKey;
  const countKey=risp?(pitching?'pitchRispCounts':'batRispCounts'):fullCountKey;
  const unit=pitching?'人':'打席',hitLabel=pitching?'被安打割合':'安打割合';
  const sampleLabel=(risp?'得点圏':'')+(pitching?'対戦打者':'打席');
  const allRows=players.map(p=>({p,a:metrics.get(p.id)})).filter(({a})=>a?.[fullPAKey]>0);
  const rows=allRows.filter(({a})=>a[paKey]>0).map(({p,a},index)=>({p,n:a[paKey],counts:a[countKey],rates:pitching?pitcherRates(a,risp):batterRates(p,a,risp),index}));
  const total=allRows.reduce((sum,r)=>sum+r.a[fullPAKey],0),verified=allRows.reduce((sum,r)=>sum+r.a[situationKey],0),shown=rows.reduce((sum,r)=>sum+r.n,0);
  const conflicts=players.some(p=>metrics.get(p.id)?.[issueKey]);
  const modes=E('div',null,'mix-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','得点圏フィルター');
  modes.append(E('span','得点圏フィルター','mix-mode-label'));
  let activeModeButton;
  for(const [mode,label] of [[false,'OFF 全場面'],[true,'ON 得点圏のみ']]){
   const btn=E('button',label,'mix-mode');btn.type='button';btn.dataset.risp=mode?'1':'0';btn.setAttribute('aria-pressed',String(mode===risp));
   if(mode===risp)activeModeButton=btn;
   btn.onclick=()=>{if(mode===risp)return;root.dataset.risp=mode?'1':'0';mix(root,players,metrics,{scope,individual,pitching,focusMode:true,scrollLeft:root.querySelector?.('.scroll')?.scrollLeft||0});};
   modes.append(btn);
  }
  root.append(modes);
  if(focusMode)activeModeButton?.focus?.({preventScroll:true});
  const coverage=risp?('得点圏 '+shown+unit+' ／ 走者状況確認 '+verified+' / '+total+unit+'。二塁または三塁に走者がいた打席のみ（四球・死球・犠打・犠飛も含む）。走者状況が確認できない打席は除外。'+(allRows.length>rows.length?' 対象打席が確認できない選手 '+(allRows.length-rows.length)+'人は非表示。':'')):('全場面 '+total+unit+'（得点圏を含む）');
  root.append(E('p',coverage,'mix-coverage'));
  if(!rows.length){
   root.append(E('p',risp?'この期間に走者状況と結果を確認できる得点圏の'+(pitching?'対戦打者':'打席')+'はありません。':conflicts?'明細と集計数に不整合があるため、内訳を算出できません。':pitching?'この期間に集計できる投手記録はありません。':'この期間に集計できる打席記録はありません。','muted'));return;
  }
  // Keep the full-period category list when switching to RISP so an absent
  // selected result is a true 0% and the current comparison can be retained.
  const activeCats=cats.filter(([k])=>allRows.some(({a})=>a[fullCountKey][k]>0));
  let selected=[...rateDefs,...activeCats].some(([k])=>k===root.dataset.mixSelected)?root.dataset.mixSelected:'';
  const legend=E('div',null,'mix-legend');legend.setAttribute('role','group');legend.setAttribute('aria-label','比較する結果');
  const buttons=new Map();
  function button(k,l,color){
   const item=E('button',null,'mix-key');item.type='button';item.dataset.category=k;
   item.setAttribute('aria-pressed',String(k===selected));
   if(color){const sw=E('i');sw.style.backgroundColor=color;sw.setAttribute('aria-hidden','true');item.append(sw);}
   item.append(E('span',l));item.title=rateDefs.some(([key])=>key===k)?l+'の高い順に表示（正式な分母を使用）':k?l+'を左端にして割合の高い順に表示':'元の順に戻す';
   item.onclick=()=>{selected=selected===k?'':k;root.dataset.mixSelected=selected;draw();sortTable(selected);};
   buttons.set(k,item);legend.append(item);
  }
  button('','元の順');
  for(const [k,label,color] of rateDefs)button(k,label,color);
  for(const [k,label,color] of activeCats)button(k,label,color);
  root.append(legend);
  const summary=E('p',null,'mix-status');summary.setAttribute('role','status');root.append(summary);
  const chart=E('div',null,'mix-chart');root.append(chart);
  const wrap=E('div',null,'scroll'),t=E('table');t.id=pitching?'pitchResultMix':'resultMix';wrap.append(t);root.append(wrap);
  const th=t.createTHead().insertRow();
  for(const label of ['選手',sampleLabel,hitLabel,...rateDefs.map(c=>c[1]),...cats.map(c=>c[1])])th.append(E('th',label));
  const b=t.createTBody();
  function nameNode(p){
   const name=individual?E('span',p.name):E('a',p.name);
   if(!individual)name.href='player.html?playerId='+encodeURIComponent(p.id)+'&scope='+encodeURIComponent(scope);
   return name;
  }
  for(const {p,n,counts,rates} of rows){
   const tr=b.insertRow();tr.insertCell().append(nameNode(p));tr.insertCell().textContent=n;
   const hits=[...HITS].reduce((sum,k)=>sum+counts[k],0);
   function addProportion(num){const c=tr.insertCell();c.textContent=percent(num,n);c.title=num+' / '+n+' '+unit;c.dataset.sortValue=String(num/n);}
   addProportion(hits);
   for(const [k,label] of rateDefs){
    const r=rates[k],c=tr.insertCell();c.textContent=fmt(r.value);
    if(r.value!=null)c.dataset.sortValue=String(r.value);
    c.title=r.denominator==null?'記録欠損・集計不整合などのため算出不可':label+' '+r.numerator+' / '+r.denominator;
   }
   for(const [k] of cats)addProportion(counts[k]);
  }
  const sortBy=individual?null:NZPlays.sortable(t);
  function sortTable(k){if(sortBy)sortBy(k?3+[...rateDefs,...cats].findIndex(([key])=>key===k):null,-1);}
  function draw(){
   const chosen=activeCats.find(([k])=>k===selected),chosenRate=rateDefs.find(([k])=>k===selected);
   const ordered=chosen?[chosen,...activeCats.filter(c=>c!==chosen)]:activeCats;
   const sorted=chosenRate?[...rows].sort((a,b)=>{
    const x=a.rates[selected].value,y=b.rates[selected].value;
    return (y??-1)-(x??-1)||a.index-b.index;
   }):chosen?[...rows].sort((a,b)=>b.counts[selected]/b.n-a.counts[selected]/a.n||a.index-b.index):rows;
   for(const [k,btn] of buttons)btn.setAttribute('aria-pressed',String(k===selected));
   const rateExplanation=pitching?(selected==='avg'?'被打率：被安打 ÷ 被打数（右端：被安打／被打数）':'被出塁率：（被安打＋与四球＋与死球）÷（被打数＋与四球＋与死球＋被犠飛）（右端：分子／分母）'):(selected==='avg'?'打率：安打 ÷ 打数（右端：安打／打数）':'出塁率：（安打＋四球＋死球）÷（打数＋四球＋死球＋犠飛）（右端：分子／分母）');
   summary.textContent=chosenRate?rateExplanation+'。'+(risp?'得点圏の確認できた記録のみ。':'確認済み成績の合計。')+' 算出不可は —。':chosen?chosen[1]+'：割合の高い順（右側に選択項目の割合を表示）':'色ラベルを押すと、その指標が高い順に比較できます。';
   chart.className='mix-chart'+(chosen||chosenRate?' mix-selected':'');
   chart.replaceChildren();
   for(const {p,n,counts,rates} of sorted){
    const row=E('div',null,'mix-row'),bar=E('div',null,'mix-bar');
    row.dataset.playerId=p.id;
    if(chosenRate){
     const [k,label,color]=chosenRate,r=rates[k],v=fmt(r.value),fraction=r.denominator==null?'—':r.numerator+'/'+r.denominator;
     const detail=label+' '+v+'（'+fraction+'）';
     bar.setAttribute('role','img');bar.setAttribute('aria-label',detail);bar.title=detail;
     if(r.value>0){const seg=E('span',null,'mix-highlight');seg.dataset.category=k;seg.style.flexBasis=100*r.value+'%';seg.style.backgroundColor=color;seg.title=detail;bar.append(seg);}
     const value=E('span',v,'mix-value'),sample=E('span',fraction,'mix-total');value.title=detail;sample.title=selected==='avg'?(pitching?'被安打数 / 被打数':'安打数 / 打数'):(pitching?'被出塁率の分子 / 分母':'出塁率の分子 / 分母');
     row.append(nameNode(p),bar,value,sample);chart.append(row);continue;
    }
    bar.setAttribute('role','img');bar.setAttribute('aria-label',ordered.filter(([k])=>counts[k]).map(([k,l])=>l+' '+percent(counts[k],n)).join('、'));
    for(const [k,l,color] of ordered){
     const num=counts[k];if(!num)continue;
     const seg=E('span',null,chosen&&selected===k?'mix-highlight':'');seg.dataset.category=k;
     seg.style.flexBasis=100*num/n+'%';seg.style.backgroundColor=color;seg.title=l+' '+num+unit+'（'+percent(num,n)+'）';bar.append(seg);
    }
    const value=E('span',chosen?percent(counts[selected],n):'','mix-value');if(chosen)value.title=counts[selected]+' / '+n+' '+unit;
    row.append(nameNode(p),bar,value,E('span',n+unit,'mix-total'));chart.append(row);
   }
  }
  draw();if(selected)sortTable(selected);wrap.scrollLeft=scrollLeft;
  if(conflicts)root.append(E('p',pitching?'一部の投手・試合で明細と公式集計数が一致しないため、該当分を不明または対象外としています。':'一部の試合で打席明細と集計数が一致しないため、その選手・試合は内訳から除外しています。','notice'));
 }
 return {calculate,batHead,pitHead,batCells,pitCells,avgPitchPerInning,mix,CATS,batterRates,pitcherRates};
})();
if(typeof module!=='undefined')module.exports=NZPlayerMetrics;
