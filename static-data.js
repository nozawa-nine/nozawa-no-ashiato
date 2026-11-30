const PUBLIC_ENDPOINTS = Object.freeze({"stats": "https://script.google.com/macros/s/AKfycbywwCt64Kf-1AsbwuSbkH0Ch04REDeoViQ4C7vWLHPQHQ60QM4L5_2387irVW_sOlLMMQ/exec", "games": "https://script.google.com/macros/s/AKfycbzq93sES0c32ta5NPsjpp67mS3e6P9Cstxj79VBWy2RjSKYt2rVwNWt8kX7vQF70McU/exec", "scorebook": "https://script.google.com/macros/s/AKfycbxMBKXfzrTkblVDx4r5_arAeChNOjVYPvp1orHideZYf7RKuFh3MZ8mG0wfOV1h3rDk/exec"});
// 公開APIへのアクセスを静的JSONへ置き換える。外部通信へのフォールバックなし。
const staticFetch = (() => {
  const pending = new Map(); let generation = null;
  async function bundle(file) {
    if (!pending.has(file)) {
      pending.set(file, (async () => {
        const response = await fetch(new URL('static-preview/'+file, document.baseURI), {cache:'no-cache'});
        if (!response.ok) throw new Error('静的データ未配置: '+file+' (HTTP '+response.status+')');
        const b = await response.json();
        if (!b || b.schema !== 1 || typeof b.generatedAt !== 'string' || !b.payload) throw new Error('静的データ形式が不正: '+file);
        if (generation && generation !== b.generatedAt) throw new Error('更新日時の異なるデータが混在しています。再読み込みしてください。');
        generation = b.generatedAt;
        const date = new Date(generation);
        if (!Number.isFinite(date.getTime())) throw new Error('更新日時が不正です');
        document.getElementById('staticInfo').textContent='公開データ更新：'+date.toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+'（日本時間）';
        return b.payload;
      })().catch(err=>{pending.delete(file);const info=document.getElementById('staticInfo');if(info)info.textContent='公開データ｜'+err.message;throw err;}));
    }
    return pending.get(file);
  }
  function own(obj,key) {if (!obj || !Object.hasOwn(obj,key)) throw new Error('静的データに対象記録がありません: '+key);return obj[key];}
  return async function(url) {
    const u=new URL(String(url),document.baseURI),base=u.origin+u.pathname;let data;
    if(base===PUBLIC_ENDPOINTS.games){data=await bundle('games.json');}
    else if(base===PUBLIC_ENDPOINTS.stats){
      const scope=u.searchParams.get('scope')||'all',v=u.searchParams.get('value')||'';
      if(scope==='all')data=own(await bundle('stats.json'),'all');
      else if(scope==='year'&&/^\d{4}$/.test(v))data=own(own(await bundle('stats.json'),'years'),v);
      else if(scope==='game'&&/^G\d+$/.test(v))data=own(await bundle('game-stats.json'),v);
      else throw new Error('集計条件が不正です');
    }else if(base===PUBLIC_ENDPOINTS.scorebook){
      const id=u.searchParams.get('gameId')||'';if(!/^G\d+$/.test(id))throw new Error('試合IDが不正です');
      data=own(await bundle('scorebooks.json'),id);
    }else throw new Error('静的配信の対象外のURLです');
    return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
  };
})();
