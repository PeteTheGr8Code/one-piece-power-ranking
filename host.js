'use strict';
let pool=[],submissions=[],rows=[],position=30,all=false;
const page=document.body.dataset.page;
const app=()=>$('app');
function persist(){writeStore(HOST_KEY,submissions);rows=E.aggregate(submissions,pool);}
function stat(n,digits=2){return n===null?'—':Number(n.toFixed(digits)).toString();}
function render(){app().replaceChildren();rows=E.aggregate(submissions,pool);if(page==='results')results();else reveal();}
function results(){
  const intro=el('section',null,'stack');intro.append(el('div','WORLD GOVERNMENT RECORDS','eyebrow'),el('h1','Community Power Ranking'),el('p','Import guest submissions to calculate the community standings. Each session can be imported once.','muted'));app().append(intro);
  const panel=el('section',null,'panel stack space'),file=el('input');file.type='file';file.accept='.json,application/json';file.multiple=true;
  const label=el('label','Import guest JSON files');label.append(file);
  file.onchange=async()=>{const messages=[];let added=0;
    for(const f of file.files){try{
      const s=JSON.parse(await f.text());E.validateSubmission(s,pool);
      if(submissions.some(x=>x.sessionId===s.sessionId))throw Error('Duplicate session');
      submissions.push(s);added++;
    }catch(error){messages.push(f.name+': '+error.message);}}
    try{persist();render();notice(added+' imported.'+(messages.length?' '+messages.join(' · '):''));}catch(error){notice(error.message);}
  };
  panel.append(label,el('strong',submissions.length+' guest submissions'));
  const actions=el('div',null,'row');
  const exportButton=button('Export Community JSON',()=>download({version:1,event:'One Piece Day 2026',game:'Power Ranking Community',exportedAt:new Date().toISOString(),submissionCount:submissions.length,ranking:rows},'PowerRanking_Community.json'),'primary');
  exportButton.disabled=!submissions.length;actions.append(exportButton);const link=el('a','Open Reveal →');link.href='reveal.html';actions.append(link);panel.append(actions);
  submissions.forEach(s=>{const row=el('div',null,'row spread');row.append(el('span',s.guestName+' · '+s.sessionId),button('Remove',()=>{if(confirm('Remove '+s.guestName+'’s submission?')){submissions=submissions.filter(x=>x.sessionId!==s.sessionId);persist();render();}}));panel.append(row);});
  app().append(panel);
  if(!submissions.length){app().append(el('p','Import at least one guest ranking to see standings.','muted space'));return;}
  const section=el('section',null,'panel stack space');section.append(el('h2','Community standings'),el('p','Unranked characters receive zero points. Standard deviation uses the population of guests who ranked each character.','muted'));
  const wrap=el('div',null,'tablewrap'),table=el('table'),head=el('thead'),hr=el('tr');
  for(const t of ['Rank','Character','Points','Top 30','Honorable','First','Top 3','Top 10','Avg rank','Best','Worst','Std dev','Contributions'])hr.append(el('th',t));
  head.append(hr);table.append(head);const body=el('tbody');
  rows.forEach(r=>{const tr=el('tr');for(const v of ['#'+r.rank,r.name,r.totalPoints,r.appearances,r.honorableMentions,r.firstPlaceVotes,r.top3,r.top10,stat(r.averageRank),r.highestRank??'—',r.lowestRank??'—',stat(r.standardDeviation)])tr.append(el('td',String(v)));
    const td=el('td'),details=el('details');details.append(el('summary',r.contributions.length+' guests'));
    if(!r.contributions.length)details.append(el('p','No votes'));
    r.contributions.forEach(c=>details.append(el('p',c.guestName+' · '+(c.rank===null?'Unranked':'#'+c.rank)+' · '+c.points+' pts')));td.append(details);tr.append(td);body.append(tr);
  });
  table.append(body);wrap.append(table);section.append(wrap);app().append(section);
}
function reveal(){
  const heading=el('div',null,'stack');heading.append(el('div','ONE PIECE DAY 2026','eyebrow'),el('h1','Community Reveal'));app().append(heading);
  if(!submissions.length){const a=el('a','Import guest submissions first');a.href='results.html';app().append(a);return;}
  const controls=el('div',null,'row space no-print');
  const prev=button('← Previous',()=>{if(all){all=false;position=1;}else position=Math.min(30,position+1);render();});
  const next=button('Next →',()=>{all=false;position=Math.max(1,position-1);render();},'primary');
  prev.disabled=!all&&position===30;next.disabled=!all&&position===1;
  controls.append(prev,next,button('Reveal All',()=>{all=true;render();}),button('Restart Reveal',()=>{position=30;all=false;render();}));app().append(controls);
  if(all){
    const list=el('div',null,'stack space');for(const r of rows.slice(0,30)){const row=el('article',null,'rankrow '+(['gold','silver','bronze'][r.rank-1]||''));row.append(el('span','#'+String(r.rank).padStart(2,'0'),'ranknum'),portrait(r),el('strong',r.name),el('span',r.totalPoints+' pts','points'));list.append(row);}app().append(list);return;
  }
  const r=rows[position-1],stage=el('section',null,'reveal space '+(['gold','silver','bronze'][position-1]||''));
  stage.append(portrait(r));const info=el('div',null,'stack');
  info.append(el('div',position===1?'THE STRONGEST — ONE PIECE DAY 2026':'COMMUNITY RANKING','eyebrow'),el('div','#'+String(position).padStart(2,'0'),'big'),el('h1',r.name),
    el('p',r.totalPoints+' points · '+r.appearances+' appearances'),el('p',r.firstPlaceVotes+' first-place votes · Average rank '+stat(r.averageRank),'muted'));
  stage.append(info);app().append(stage);
}
if($('fullscreen'))$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(error){notice(error.message);}};
window.addEventListener('storage',ev=>{if(ev.key===HOST_KEY){try{submissions=readStore(HOST_KEY)||[];render();}catch(error){notice(error.message);}}});
document.addEventListener('keydown',ev=>{if(page!=='reveal'||!submissions.length||/INPUT|SELECT|BUTTON/.test(ev.target.tagName))return;
  if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){ev.preventDefault();all=false;position=Math.max(1,Math.min(30,position+(ev.key==='ArrowRight'?-1:1)));render();}});
(async()=>{try{
  pool=await loadPool();submissions=readStore(HOST_KEY)||[];
  if(!Array.isArray(submissions))throw Error('Invalid saved host data.');
  E.aggregate(submissions,pool);render();
}catch(error){fatal(error);}})();
