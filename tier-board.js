/* Tier board and review controls for version 2 sessions. */
const tierNames={S:'Exceptional',A:'Top tier',B:'Very strong',C:'Strong',D:'Competitive',E:'Ranked',F:'Honorable / contender',unranked:'Unranked pool'};
function tierBoard(){
  if(session.version===2){session.version=3;save();}
  app().append(intro('01 · TIER BOARD','Build your strength tiers','Shortlist at least 30 characters across S–F. F can include honorable contenders. Leave everyone else unranked. All shortlisted characters enter matchups.'));
  const toolbar=el('section',null,'panel stack space toolbar tier-toolbar'),summary=el('strong'),actions=el('div',null,'row');
  const start=button('Continue to Matchups',()=>{E.startTiers(session);show(session.phase);},'primary');
  const search=el('input');search.type='search';search.placeholder='Find a character';search.setAttribute('aria-label','Find a character');
  actions.append(start,button('Export Session',exportBackup),homeButton());
  toolbar.append(summary,el('small','Drag cards into a tier or use each card’s tier selector. Matchups determine the final Top 30 across all shortlisted tiers.'),search,actions);app().append(toolbar);
  const board=el('div',null,'tier-board');app().append(board);
  let query='';
  function move(id,t){
    E.placeTier(session,id,t);save();draw();
  }
  function draw(){
    const n=E.shortlistCount(session.tiers);
    summary.textContent=n+' shortlisted · '+(n<30?(30-n)+' more needed':'Top 30 will be decided in matchups')+' · '+session.tiers.unranked.length+' unranked';
    start.disabled=n<30;board.replaceChildren();
    for(const t of E.ALL_TIERS){
      const lane=el('section',null,'tier-lane tier-'+t),label=el('div',null,'tier-label');
      label.append(el('strong',t==='unranked'?'—':t),el('small',tierNames[t]),el('small',String(session.tiers[t].length)));
      const cards=el('div',null,'tier-cards');
      const ids=session.tiers[t].filter(id=>byId.get(id).name.toLowerCase().includes(query));
      if(!ids.length)cards.append(el('span',query?'No matching characters':'Drop characters here','tier-empty'));
      for(const id of ids){
        const c=byId.get(id),card=el('article',null,'tier-card');card.draggable=true;
        card.append(portrait(c),el('strong',c.name));
        const select=el('select');select.setAttribute('aria-label','Move '+c.name+' to tier');
        for(const target of E.ALL_TIERS){
          const o=el('option',target==='unranked'?'Unranked':target+' · '+tierNames[target]);o.value=target;select.append(o);
        }
        select.value=t;select.onchange=()=>{try{move(id,select.value);}catch(error){select.value=t;notice(error.message);}};
        card.append(select);
        card.ondragstart=ev=>{ev.dataTransfer.setData('text/plain',id);ev.dataTransfer.effectAllowed='move';};
        cards.append(card);
      }
      lane.ondragover=ev=>{ev.preventDefault();lane.classList.add('drag-over');};
      lane.ondragleave=ev=>{if(!lane.contains(ev.relatedTarget))lane.classList.remove('drag-over');};
      lane.ondrop=ev=>{ev.preventDefault();lane.classList.remove('drag-over');try{move(ev.dataTransfer.getData('text/plain'),t);}catch(error){notice(error.message);}};
      lane.append(label,cards);board.append(lane);
    }
  }
  search.oninput=()=>{query=search.value.trim().toLowerCase();draw();};draw();
}
function returnToTiers(){
  if(!confirm('Return to the tier board? Your matchup decisions will be cleared.'))return;
  E.backToTiers(session);show('tiers');
}
function tierReview(){
  app().append(intro('03 · PERSONAL TOP 30','Review your ranking',session.version===3?'Your matchups determined the final Top 30 across the shortlist.':'Your matchups have ordered the characters within each tier.'));
  const tools=el('div',null,'row space toolbar');
  tools.append(button('Submit & Download JSON',()=>{const out=E.submission(session,pool);session.phase='submitted';session.submittedAt=out.submittedAt;download(out,'PowerRanking_'+E.safeName(session.guestName)+'.json');show('submitted');},'primary'),
    button('Copy Ranking as Text',copyRanking),button('Print',printRanking),button('Edit Tier Board',returnToTiers),homeButton());
  if(session.history.length)tools.append(button('Undo Last Matchup',()=>{E.undoTier(session);show('matchup');}));
  app().append(tools);
  const list=el('div',null,'stack');
  session.ranking.forEach((id,i)=>{
    const c=byId.get(id),tier=E.SHORTLIST_TIERS.find(t=>session.tiers[t].includes(id));
    const row=el('article',null,'rankrow '+(['gold','silver','bronze'][i]||(i<10?'elite':'')));
    row.append(el('span','#'+String(i+1).padStart(2,'0'),'ranknum'),portrait(c),el('strong',c.name+' · '+tier),el('span',(30-i)+' pts','points'));list.append(row);
  });
  app().append(list,el('h2','F · Honorable mentions','space'));
  const mentions=session.version===3?session.selectedIds.filter(id=>!session.ranking.includes(id)):session.tiers.F;
  if(!mentions.length)app().append(el('p','No honorable mentions.','muted'));
  else{const list=el('div',null,'cards space');for(const id of mentions){const c=byId.get(id),card=el('article',null,'tier-card');card.append(portrait(c),el('strong',c.name));list.append(card);}app().append(list);}
}
