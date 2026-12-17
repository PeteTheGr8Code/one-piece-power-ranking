globalThis.PowerRankingSite = {standalone:true,imageBase:'./'};
'use strict';
const E=PowerRanking;
const SITE=globalThis.PowerRankingSite||{standalone:false,imageBase:'../Database/'};
const $=id=>document.getElementById(id);
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,fn,cls){const b=el('button',text,cls);b.type='button';b.onclick=()=>{try{const result=fn();if(result?.catch)result.catch(error=>notice(error.message));}catch(error){notice(error.message);}};return b;}
let noticeTimer;
function notice(text){$('notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',5000);}
function portrait(c){
  const box=el('div',null,'portrait');
  box.append(el('span',c.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase(),'fallback'));
  if(c.hasImage!==false&&typeof c.image==='string'&&/^images\/[^/]+$/i.test(c.image)){
    const img=el('img');img.alt=c.name;img.loading='lazy';img.onerror=()=>img.remove();
    img.src=new URL(SITE.imageBase+c.image,location.href).href;box.append(img);
  }
  return box;
}
function wiki(c){window.open('https://onepiece.fandom.com/wiki/'+encodeURIComponent(c.name.trim().replace(/\s+/g,'_')),'_blank','popup=yes,width=1100,height=850,resizable=yes,scrollbars=yes,noopener,noreferrer');}
function download(data,name){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function readStore(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
function writeStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{throw Error('Browser storage is unavailable. Export a backup to keep your progress.');}}
const siteScope=SITE.standalone?'.'+location.pathname.slice(0,location.pathname.lastIndexOf('/')+1):'';
const GUEST_KEY='opday.power-ranking.guest.v1'+siteScope,HOST_KEY='opday.power-ranking.host.v1'+siteScope;
async function loadPool(){
  const get=async path=>{const r=await fetch(path);if(!r.ok)throw Error('Unable to load '+path);return r.json();};
  const curated=await get('top-candidates.json');
  if(!Array.isArray(curated)||new Set(curated.map(c=>c.id)).size!==curated.length)throw Error('Invalid candidate pool.');
  if(SITE.standalone){
    if(curated.length<30||curated.some(c=>typeof c.id!=='string'||typeof c.name!=='string'||!c.canon))throw Error('Invalid candidate records.');
    return curated;
  }
  const db=await get('../Database/characters.json');
  const byId=new Map(db.map(c=>[c.id,c]));
  const pool=curated.map(c=>byId.get(c.id));
  if(pool.length<30||pool.some(c=>!c||!c.canon||typeof c.name!=='string'))throw Error('Candidate pool does not match the character database.');
  return pool;
}
function fatal(error){$('app').replaceChildren(el('h2','Unable to load Power Ranking'),el('p',error.message),el('p','Start the project server with npm start and open the page through http://localhost:3349.'));}

