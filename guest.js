'use strict';
let pool=[],byId=new Map(),session=null,view='home',query='',filter='all';
const app=()=>$('app');
const count=()=>session?.selectedIds.length||0;
function save(){if(session){E.touch(session);writeStore(GUEST_KEY,session);}try{sessionStorage.setItem(GUEST_KEY+'.view',view);}catch{}}
function show(next){view=next;save();render();window.scrollTo(0,0);}
function home(){show('home');}
function render(){app().replaceChildren();if(view==='home')welcome();else if(view==='tiers')tierBoard();else if(view==='select')selection();else if(view==='matchup')matchup();else if(view==='edit')editor();else if(view==='submitted')confirmed();}
function intro(kicker,title,description){const p=el('section',null,'stack');p.append(el('div',kicker,'eyebrow'),el('h1',title),el('p',description,'muted'));return p;}
function welcome(){
  const box=el('section',null,'welcome stack');
  box.append(el('div','✦ GRAND LINE ARCHIVES','eyebrow'),el('h1','ONE PIECE DAY 2026 — POWER RANKING'),el('div',null,'rule'),
    el('p','Shortlist contenders in S–F and leave the rest unranked. You can shortlist more than 30. Matchups will determine your final Top 30.'),
    el('p','Who is stronger overall? Every shortlisted character, including F, can compete for the Top 30.','muted'));
  const form=el('form',null,'stack'),label=el('label','Guest name'),input=el('input');input.required=true;input.maxLength=80;input.placeholder='Your name';input.value=session?.guestName||'';label.append(input);form.append(label);
  const actions=el('div',null,'row'),start=el('button','Start New Ranking','primary');start.type='submit';actions.append(start);
  if(session)actions.append(button('Resume Previous Ranking',()=>show(session.phase)));
  actions.append(button('Import Session',()=>fileInput.click()));form.append(actions);
  form.onsubmit=ev=>{ev.preventDefault();if(session&&session.phase!=='submitted'&&!confirm('Replace your unfinished ranking with a new one?'))return;
    session=E.tierDraft(input.value,pool);query='';filter='all';show('tiers');};
  box.append(form);app().append(box);
}
function fileInputFactory(){
  const f=el('input');f.type='file';f.accept='.json,application/json';f.hidden=true;
  f.onchange=async()=>{try{
    const file=f.files[0];if(!file)return;
    const incoming=JSON.parse(await file.text());validateBackup(incoming);
    if(session&&!confirm('Replace the saved ranking with this backup?'))return;
    session=incoming;query='';filter='all';show(session.phase);notice('Session restored.');
  }catch(error){notice('Import failed: '+error.message);}finally{f.value='';}};
  document.body.append(f);return f;
}
function validateBackup(s){
  if([2,3].includes(s?.version)){E.validateSession(s,pool);return;}
  if(s?.phase==='select'){
    if(s.version!==1||typeof s.sessionId!=='string'||typeof s.guestName!=='string'||typeof s.createdAt!=='string'||typeof s.updatedAt!=='string')throw Error('Invalid selection draft.');
    E.validateSelection(s.selectedIds,pool);
  }else E.validateSession(s,pool);
}
function exportBackup(){if(session)download(session,'PowerRanking_Session_'+E.safeName(session.guestName)+'.json');}
function homeButton(){return button('Return to Home',()=>{if(view==='matchup'&&!confirm('Return home? Your progress will be saved.'))return;home();});}
function selection(){
  app().append(intro('01 · CANDIDATES','Choose your contenders','Select at least 30 characters. All candidates are selected by default.'));
  const panel=el('section',null,'panel stack space'),stats=el('p'),actions=el('div',null,'row');
  const search=el('input');search.type='search';search.placeholder='Search character names';search.value=query;search.setAttribute('aria-label','Search character names');
  const select=el('select');select.setAttribute('aria-label','Filter characters');
  for(const [v,t] of [['all','All characters'],['selected','Selected only'],['unselected','Unselected only']]){const o=el('option',t);o.value=v;select.append(o);}select.value=filter;
  const start=button('Start Ranking',()=>{if(count()<30)return;session=E.createSession(session.guestName,session.selectedIds,pool,{id:session.sessionId,now:session.createdAt});show('matchup');},'primary');
  const grid=el('div',null,'cards space');
  function update(){
    const n=count(),max=E.maxComparisons(n);
    stats.textContent=n+' / '+pool.length+' selected · '+max+' estimated maximum comparisons · up to ~'+Math.ceil(max*8/60)+' min at 8 sec each';
    start.disabled=n<30;grid.replaceChildren();
    const selected=new Set(session.selectedIds);
    for(const c of pool){
      const on=selected.has(c.id);
      if(!c.name.toLowerCase().includes(query.toLowerCase())||(filter==='selected'&&!on)||(filter==='unselected'&&on))continue;
      const b=button('',()=>{if(selected.has(c.id))session.selectedIds=session.selectedIds.filter(id=>id!==c.id);else session.selectedIds.push(c.id);save();update();},'pick'+(on?' selected':''));
      b.setAttribute('aria-pressed',String(on));b.append(portrait(c),el('span',on?'✓':'+','mark'),el('span',c.name,'label'));grid.append(b);
    }
  }
  actions.append(button('Select All',()=>{session.selectedIds=pool.map(c=>c.id);save();update();}),button('Deselect All',()=>{session.selectedIds=[];save();update();}),search,select);
  search.oninput=()=>{query=search.value;update();};select.onchange=()=>{filter=select.value;update();};
  panel.append(stats,actions,el('div',null,'rule'));const nav=el('div',null,'row');nav.append(start,button('Export Session',exportBackup),homeButton());panel.append(nav);
  app().append(panel,grid);update();
}
function decide(id){if(view!=='matchup')return;if([2,3].includes(session.version))E.chooseTier(session,id);else E.choose(session,id);show(session.phase);}
function undo(){if(!session?.history?.length)return;if([2,3].includes(session.version))E.undoTier(session);else E.undo(session);show('matchup');}
function currentMatch(){return session.version===2?E.replayTiers(session.sortTiers,session.history):E.replay(session.order,session.history);}
function matchup(){
  const state=currentMatch(),max=session.version===2?E.RANK_TIERS.reduce((n,t)=>n+E.maxComparisons(session.sortTiers[t].length),0):E.maxComparisons(count());
  if(!state.matchup)return;
  const top=el('section',null,'panel stack');top.append(el('div','02 · COMPARISONS','eyebrow'),el('div',session.guestName+' · '+count()+' candidates','muted'));
  const meter=el('div',null,'meter'),progress=el('progress');progress.max=max;progress.value=session.history.length;
  meter.append(el('small','Estimated progress · '+session.history.length+' / '+max+' maximum comparisons'),progress);top.append(meter);app().append(top);
  const heading=el('div',null,'center space');heading.append(el('h1','WHO IS STRONGER OVERALL?'),el('p',state.tier?'Tier '+state.tier+' · Choose the stronger character within this tier.':'Choose the character with greater overall strength.','muted'));app().append(heading);
  const match=el('div',null,'match space');
  function fighter(id,side){const c=byId.get(id),card=el('article',null,'fighter');const art=portrait(c);art.onclick=()=>decide(id);
    const actions=el('div',null,'row');actions.append(button('Choose '+side,()=>decide(id),'primary'),button('Wiki ↗',()=>wiki(c)));
    card.append(art,el('h2',c.name),actions);card.onclick=ev=>{if(!ev.target.closest('button'))decide(id);};art.onclick=null;return card;}
  match.append(fighter(state.matchup[0],'Left'),el('div','VS','vs'),fighter(state.matchup[1],'Right'));app().append(match);
  const actions=el('div',null,'row space');actions.append(button('Undo Last Matchup (Z)',undo),button('Pause Ranking',home),button('Export Session',exportBackup),homeButton());
  if([2,3].includes(session.version))actions.append(button('Edit Tier Board',returnToTiers));
  actions.firstChild.disabled=!session.history.length;app().append(actions,el('p','Keyboard · ← / A for left · → / D for right · Z to undo','muted'));
}
function candidateSelect(excluded){
  const select=el('select');select.setAttribute('aria-label','Choose an unranked character');
  const blank=el('option','Choose character…');blank.value='';select.append(blank);
  for(const c of [...pool].sort((a,b)=>a.name.localeCompare(b.name)))if(!excluded.includes(c.id)){const o=el('option',c.name);o.value=c.id;select.append(o);}
  return select;
}
function editAction(fn){fn();save();render();}
function editor(){
  app().append(intro('03 · PERSONAL TOP 30','Review your ranking','Drag rows to reorder, use the controls, or replace a character. Points update with each rank.'));
  const tools=el('div',null,'row space toolbar');
  const submit=button('Submit & Download JSON',()=>{const out=E.submission(session,pool);session.phase='submitted';session.submittedAt=out.submittedAt;download(out,'PowerRanking_'+E.safeName(session.guestName)+'.json');show('submitted');},'primary');
  submit.disabled=session.ranking.length!==30;
  tools.append(el('strong',session.ranking.length+' / 30 ranked'),submit,button('Copy Ranking as Text',copyRanking),button('Print',printRanking),button('Restore Algorithm Ranking',()=>{if(confirm('Discard manual adjustments?'))editAction(()=>E.restore(session));}),button('Undo Last Matchup',()=>{if(confirm('Return to the last comparison? Manual edits will be discarded.'))undo();}),homeButton());
  if([2,3].includes(session.version))tools.append(button('Edit Tier Board',returnToTiers));
  app().append(tools);
  const list=el('div',null,'stack');
  session.ranking.forEach((id,i)=>{
    const c=byId.get(id),row=el('article',null,'rankrow '+(['gold','silver','bronze'][i]||(i<10?'elite':'')));row.draggable=true;
    row.append(el('span','#'+String(i+1).padStart(2,'0'),'ranknum'),portrait(c),el('strong',c.name),el('span',(30-i)+' pts','points'));
    const controls=el('div',null,'controls');
    const up=button('↑ Up',()=>editAction(()=>E.move(session,i,i-1))),down=button('↓ Down',()=>editAction(()=>E.move(session,i,i+1)));up.disabled=i===0;down.disabled=i===session.ranking.length-1;
    const ranks=el('select');ranks.setAttribute('aria-label','Move '+c.name+' to rank');
    session.ranking.forEach((_,j)=>{const o=el('option','Rank '+(j+1));o.value=j;ranks.append(o);});ranks.value=i;ranks.onchange=()=>editAction(()=>E.move(session,i,Number(ranks.value)));
    const replacement=candidateSelect(session.ranking);
    controls.append(up,down,ranks,button('Remove',()=>editAction(()=>E.remove(session,i))),replacement,button('Replace',()=>{if(!replacement.value)throw Error('Choose a replacement first.');editAction(()=>E.replace(session,i,replacement.value,pool));}));
    row.append(controls);row.ondragstart=ev=>{ev.dataTransfer.setData('text/plain',String(i));ev.dataTransfer.effectAllowed='move';};
    row.ondragover=ev=>ev.preventDefault();row.ondrop=ev=>{ev.preventDefault();const raw=ev.dataTransfer.getData('text/plain');const from=Number(raw);if(raw!==''&&Number.isInteger(from))editAction(()=>E.move(session,from,i));};list.append(row);
  });
  app().append(list);
  if(session.ranking.length<30){const add=el('div',null,'panel row space'),select=candidateSelect(session.ranking);
    add.append(el('span','Add an unranked character'),select,button('Add to end',()=>{if(!select.value)throw Error('Choose a character first.');editAction(()=>E.insert(session,select.value,session.ranking.length,pool));},'primary'));app().append(add);}
  if([2,3].includes(session.version))appendHonorableMentions();
}
async function copyRanking(){
  const text=session.ranking.map((id,i)=>'#'+String(i+1).padStart(2,'0')+'  '+byId.get(id).name+' — '+(30-i)+' points').join('\n');
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
  else{const t=el('textarea');t.value=text;document.body.append(t);t.select();document.execCommand('copy');t.remove();}
  notice('Ranking copied.');
}
function printRanking(){
  const sheet=el('section',null,'print-sheet');
  sheet.append(el('h1','ONE PIECE DAY 2026 — POWER RANKING'),el('p',session.guestName));
  session.ranking.forEach((id,i)=>{const c=byId.get(id),row=el('article',null,'rankrow');
    row.append(el('span','#'+String(i+1).padStart(2,'0'),'ranknum'),portrait(c),el('strong',c.name),el('span',(30-i)+' pts','points'));sheet.append(row);});
  document.body.append(sheet);
  window.addEventListener('afterprint',()=>sheet.remove(),{once:true});window.print();
}
function confirmed(){
  const box=el('section',null,'welcome stack');box.append(el('div','✦ SUBMISSION READY','eyebrow'),el('h1','Ranking complete'),el('p','Your Top 30 JSON has been prepared for download. Give the file to the event host to include your votes.'));
  const row=el('div',null,'row');row.append(button('Download JSON',()=>download(E.submission(session,pool,session.submittedAt),'PowerRanking_'+E.safeName(session.guestName)+'.json'),'primary'),button('Copy Ranking as Text',copyRanking),button('Print',printRanking),button('Edit Ranking',()=>{session.phase='edit';show('edit');}),homeButton());
  box.append(row);app().append(box);
}
document.addEventListener('keydown',ev=>{
  if(view!=='matchup'||ev.ctrlKey||ev.metaKey||ev.altKey||ev.repeat||/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName))return;
  const key=ev.key.toLowerCase(),m=currentMatch().matchup;
  if(['arrowleft','a','arrowright','d','z'].includes(key)){ev.preventDefault();if(key==='z'){if(session.history.length)undo();}else decide(m[['arrowleft','a'].includes(key)?0:1]);}
});
let fileInput;
(async()=>{try{
  pool=await loadPool();byId=new Map(pool.map(c=>[c.id,c]));fileInput=fileInputFactory();
  session=readStore(GUEST_KEY);
  if(session){try{validateBackup(session);}catch(error){notice('Saved session could not be restored: '+error.message);session=null;}}
  let previous;try{previous=sessionStorage.getItem(GUEST_KEY+'.view');}catch{}
  const goHome=new URLSearchParams(location.search).has('home');
  if(session&&!goHome&&previous===session.phase)view=previous;
  if(goHome){try{sessionStorage.setItem(GUEST_KEY+'.view','home');history.replaceState(null,'',location.pathname);}catch{}}
  render();
}catch(error){fatal(error);}})();
