/* Public read-only poster archive. Filenames deliberately limited to local assets. */
const NZPoster=(()=>{
'use strict';
const categories=['年末のご挨拶','対戦相手募集','メンバー募集','活動予定','大会・試合','その他'];
const file=(v,ext)=>typeof v==='string'&&new RegExp('^poster-[a-z0-9][a-z0-9-]*\\.('+ext+')$').test(v);
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function verify(data){
 if(data?.schema!==1||!Array.isArray(data.posters))throw Error('ポスター一覧の形式が不正です。');
 const ids=new Set(),files=new Set();
 for(const p of data.posters){
  if(!p||typeof p.id!=='string'||!/^\d{4}-[a-z0-9][a-z0-9-]*$/.test(p.id)||ids.has(p.id)||!Number.isInteger(p.year)||p.year<1900||p.year>9998||!p.id.startsWith(p.year+'-')||!dateOK(p.date)||typeof p.title!=='string'||!p.title.trim()||p.title.length>100||typeof p.category!=='string'||!p.category.trim()||typeof p.description!=='string'||p.description.length>500||!file(p.image,'png|jpg|jpeg|webp')||!file(p.thumbnail,'png|jpg|jpeg|webp')||(p.pdf&&!file(p.pdf,'pdf')))throw Error('ポスター情報が不正です。');
  if(p.image!==p.thumbnail&&files.has(p.thumbnail)||files.has(p.image)||p.pdf&&files.has(p.pdf))throw Error('ファイル名が重複しています。');
  ids.add(p.id);[p.image,p.thumbnail,p.pdf].filter(Boolean).forEach(f=>files.add(f));
 }
 return data;
}
async function load(){const r=await fetch('posters.json',{cache:'no-cache'});if(!r.ok)throw Error('ポスター一覧を読み込めません（'+r.status+'）。');return verify(await r.json());}
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
function select(data,{year='',category='',search=''}={}){return verify(data).posters.filter(p=>(!year||String(p.year)===String(year))&&(!category||p.category===category)&&norm([p.title,p.description,p.category,p.year].join(' ')).includes(norm(search))).sort((a,b)=>b.year-a.year||b.date.localeCompare(a.date)||b.id.localeCompare(a.id));}
function asset(p,key){if(!['image','thumbnail','pdf'].includes(key))throw Error('不正なファイル種別です。');return p[key];}
return {categories,verify,load,select,asset};
})();
