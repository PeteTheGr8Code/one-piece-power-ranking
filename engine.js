/* Pure ranking and results logic. Shared by the browser and Node tests. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PowerRanking=api;
})(globalThis,function(){
  'use strict';
  const LIMIT=30;
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const unique=a=>new Set(a).size===a.length;
  const RANK_TIERS=['S','A','B','C','D','E'];
  const SHORTLIST_TIERS=[...RANK_TIERS,'F'];
  const ALL_TIERS=[...RANK_TIERS,'F','unranked'];
  function tierDraft(name,pool,options={}){
    const now=options.now||new Date().toISOString();
    const tiers=Object.fromEntries(ALL_TIERS.map(t=>[t,[]]));
    tiers.unranked=pool.map(c=>c.id);
    return {version:3,sessionId:options.id||globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),
      guestName:String(name||'').trim()||'Guest',phase:'tiers',tiers,sortTiers:null,
      selectedIds:[],history:[],ranking:null,algorithmRanking:null,createdAt:now,updatedAt:now};
  }
  const rankedCount=tiers=>RANK_TIERS.reduce((n,t)=>n+tiers[t].length,0);
  const shortlistCount=tiers=>SHORTLIST_TIERS.reduce((n,t)=>n+tiers[t].length,0);
  function validateTiers(tiers,pool,limitRanked=true){
    assert(tiers&&ALL_TIERS.every(t=>Array.isArray(tiers[t])),'Invalid tier board.');
    const ids=ALL_TIERS.flatMap(t=>tiers[t]);
    validateSelection(ids,pool);
    assert(ids.length===pool.length&&(!limitRanked||rankedCount(tiers)<=LIMIT),'Invalid tier membership.');
  }
  function placeTier(s,id,to,index){
    assert([2,3].includes(s.version)&&s.phase==='tiers'&&ALL_TIERS.includes(to),'Invalid tier move.');
    const from=ALL_TIERS.find(t=>s.tiers[t].includes(id));
    assert(from,'Unknown character.');
    if(s.version===2&&RANK_TIERS.includes(to)&&!RANK_TIERS.includes(from))assert(rankedCount(s.tiers)<LIMIT,'S–E already contain 30 characters. Move one to F or Unranked first.');
    s.tiers[from].splice(s.tiers[from].indexOf(id),1);
    const dest=s.tiers[to];
    dest.splice(index===undefined?dest.length:Math.max(0,Math.min(dest.length,index)),0,id);
    touch(s);
  }
  function replayTiers(tiers,history){
    assert(tiers&&RANK_TIERS.every(t=>Array.isArray(tiers[t]))&&Array.isArray(history),'Invalid tier sort.');
    let used=0,ranking=[];
    for(const tier of RANK_TIERS){
      const iterator=mergeSort(tiers[tier]);let step=iterator.next();
      while(!step.done&&used<history.length){
        const winner=history[used++];assert(step.value.includes(winner),'Decision does not match the tier matchup.');
        step=iterator.next(winner);
      }
      if(!step.done)return {matchup:step.value,ranking:null,completed:used,tier};
      ranking.push(...step.value);
    }
    assert(used===history.length,'Unexpected extra decisions.');
    return {matchup:null,ranking,completed:used,tier:null};
  }
  function startTiers(s,random=Math.random){
    if(s.version===3){
      assert(s.phase==='tiers'&&shortlistCount(s.tiers)>=LIMIT,'Shortlist at least 30 characters across S–F first.');
      s.order=SHORTLIST_TIERS.flatMap(t=>shuffle(s.tiers[t],random));
      s.selectedIds=[...s.order];s.history=[];s.ranking=null;s.algorithmRanking=null;
      const next=replay(s.order,s.history);
      s.phase=next.ranking?'edit':'matchup';
      if(next.ranking)s.ranking=s.algorithmRanking=[...next.ranking];
      touch(s);return;
    }
    assert(s.version===2&&s.phase==='tiers'&&rankedCount(s.tiers)===LIMIT,'Place exactly 30 characters in S–E first.');
    s.sortTiers=Object.fromEntries(RANK_TIERS.map(t=>[t,shuffle(s.tiers[t],random)]));
    s.selectedIds=RANK_TIERS.flatMap(t=>s.tiers[t]);s.history=[];s.ranking=null;s.algorithmRanking=null;
    const next=replayTiers(s.sortTiers,s.history);
    s.phase=next.ranking?'edit':'matchup';
    if(next.ranking)s.ranking=s.algorithmRanking=[...next.ranking];
    touch(s);
  }
  function chooseTier(s,id){
    if(s.version===3){
      assert(s.phase==='matchup'&&replay(s.order,s.history).matchup?.includes(id),'Invalid shortlist choice.');
      s.history.push(id);const next=replay(s.order,s.history);
      if(next.ranking){s.ranking=[...next.ranking];s.algorithmRanking=[...next.ranking];s.phase='edit';}
      touch(s);return;
    }
    assert(s.version===2&&s.phase==='matchup'&&replayTiers(s.sortTiers,s.history).matchup?.includes(id),'Invalid tier choice.');
    s.history.push(id);const next=replayTiers(s.sortTiers,s.history);
    if(next.ranking){s.ranking=[...next.ranking];s.algorithmRanking=[...next.ranking];s.phase='edit';}
    touch(s);
  }
  function undoTier(s){
    assert([2,3].includes(s.version)&&s.history.length,'No comparison to undo.');
    s.history.pop();s.phase='matchup';s.ranking=null;s.algorithmRanking=null;s.manual=false;touch(s);
  }
  function backToTiers(s){
    assert([2,3].includes(s.version),'Invalid tier session.');
    s.version=3;s.phase='tiers';s.sortTiers=null;s.order=null;s.selectedIds=[];s.history=[];s.ranking=null;s.algorithmRanking=null;s.manual=false;touch(s);
  }
  function validateTierSession(s,pool){
    if(s?.version===3){
      assert(typeof s.sessionId==='string'&&s.sessionId&&typeof s.guestName==='string'&&typeof s.createdAt==='string'&&typeof s.updatedAt==='string','Invalid shortlist session.');
      validateTiers(s.tiers,pool,false);
      assert(['tiers','matchup','edit','submitted'].includes(s.phase),'Invalid shortlist phase.');
      if(s.phase==='tiers')return s;
      const shortlist=SHORTLIST_TIERS.flatMap(t=>s.tiers[t]);
      validateSelection(s.order,pool);validateSelection(s.selectedIds,pool);
      assert(shortlist.length>=LIMIT&&s.order.length===shortlist.length&&s.selectedIds.length===shortlist.length&&s.order.every(id=>shortlist.includes(id))&&s.selectedIds.every(id=>shortlist.includes(id)),'Invalid shortlist order.');
      const state=replay(s.order,s.history);
      if(s.phase==='matchup')assert(state.matchup,'Invalid matchup phase.');
      else{
        assert(state.ranking&&JSON.stringify(s.algorithmRanking)===JSON.stringify(state.ranking),'Invalid shortlist result.');
        validateSelection(s.ranking,pool);
        assert(s.ranking.length<=LIMIT&&(s.phase!=='submitted'||s.ranking.length===LIMIT),'Invalid final ranking.');
      }
      return s;
    }
    assert(s&&s.version===2&&typeof s.sessionId==='string'&&s.sessionId&&typeof s.guestName==='string'&&typeof s.createdAt==='string'&&typeof s.updatedAt==='string','Invalid tier session.');
    validateTiers(s.tiers,pool);
    assert(['tiers','matchup','edit','submitted'].includes(s.phase),'Invalid tier phase.');
    if(s.phase==='tiers')return s;
    assert(rankedCount(s.tiers)===LIMIT&&s.sortTiers&&RANK_TIERS.every(t=>Array.isArray(s.sortTiers[t])&&s.sortTiers[t].length===s.tiers[t].length&&s.sortTiers[t].every(id=>s.tiers[t].includes(id))&&unique(s.sortTiers[t])),'Invalid tier sort order.');
    const state=replayTiers(s.sortTiers,s.history);
    assert(s.selectedIds.length===LIMIT&&unique(s.selectedIds)&&s.selectedIds.every(id=>RANK_TIERS.some(t=>s.tiers[t].includes(id))),'Invalid ranked selection.');
    if(s.phase==='matchup')assert(state.matchup,'Invalid matchup phase.');
    else{
      assert(state.ranking&&JSON.stringify(s.algorithmRanking)===JSON.stringify(state.ranking),'Invalid tier result.');
      validateSelection(s.ranking,pool);
      if(s.manual){
        assert(s.ranking.length<=LIMIT&&(s.phase!=='submitted'||s.ranking.length===LIMIT),'Invalid edited ranking.');
      }else{
        assert(s.ranking.length===LIMIT&&RANK_TIERS.flatMap(t=>s.tiers[t]).every(id=>s.ranking.includes(id)),'Invalid final ranking.');
        const tierIndex=id=>RANK_TIERS.findIndex(t=>s.tiers[t].includes(id));
        assert(s.ranking.every((id,i)=>i===0||tierIndex(s.ranking[i-1])<=tierIndex(id)),'Ranking crosses tier boundaries.');
      }
    }
    return s;
  }
  const maxComparisons=n=>n<=1?0:n*Math.ceil(Math.log2(n))-2**Math.ceil(Math.log2(n))+1;
  function shuffle(ids,random=Math.random){
    const out=[...ids];
    for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
    return out;
  }
  function* mergeSort(ids){
    if(ids.length<=1)return [...ids];
    const mid=Math.floor(ids.length/2);
    const left=yield* mergeSort(ids.slice(0,mid));
    const right=yield* mergeSort(ids.slice(mid));
    let i=0,j=0;
    const merged=[];
    while(i<left.length&&j<right.length&&merged.length<LIMIT){
      const winner=yield [left[i],right[j]];
      if(winner===left[i])merged.push(left[i++]);
      else if(winner===right[j])merged.push(right[j++]);
      else throw Error('Invalid comparison decision.');
    }
    return merged.concat(left.slice(i),right.slice(j)).slice(0,LIMIT);
  }
  function replay(order,history){
    assert(Array.isArray(order)&&unique(order)&&Array.isArray(history),'Invalid sort data.');
    const iterator=mergeSort(order);
    let step=iterator.next();
    for(const winner of history){
      assert(!step.done&&step.value.includes(winner),'History does not match this matchup.');
      step=iterator.next(winner);
    }
    return {matchup:step.done?null:step.value,ranking:step.done?step.value:null,completed:history.length};
  }
  function validateSelection(ids,pool){
    const known=new Set(pool.map(c=>c.id));
    assert(Array.isArray(ids)&&unique(ids)&&ids.every(id=>known.has(id)),'Unknown or duplicate characters.');
  }
  function createSession(name,ids,pool,options={}){
    validateSelection(ids,pool);
    assert(ids.length>=LIMIT,'Select at least 30 characters.');
    const now=options.now||new Date().toISOString();
    return {version:1,sessionId:options.id||globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),
      guestName:String(name||'').trim()||'Guest',selectedIds:[...ids],order:shuffle(ids,options.random),
      history:[],phase:'matchup',createdAt:now,updatedAt:now,ranking:null,algorithmRanking:null};
  }
  function validateSession(s,pool){
    if([2,3].includes(s?.version))return validateTierSession(s,pool);
    assert(s&&s.version===1&&typeof s.sessionId==='string'&&s.sessionId.length>0&&typeof s.guestName==='string','Invalid session format.');
    validateSelection(s.selectedIds,pool);
    validateSelection(s.order,pool);
    assert(s.selectedIds.length>=LIMIT&&s.order.length===s.selectedIds.length&&s.order.every(id=>s.selectedIds.includes(id)),'Invalid session selection.');
    const state=replay(s.order,s.history);
    assert(['matchup','edit','submitted'].includes(s.phase),'Invalid session phase.');
    if(s.phase!=='matchup'){
      assert(state.ranking&&JSON.stringify(s.algorithmRanking)===JSON.stringify(state.ranking),'Invalid algorithm ranking.');
      validateSelection(s.ranking,pool);
      assert(s.ranking.length<=LIMIT&&(s.phase!=='submitted'||s.ranking.length===LIMIT),'Invalid edited ranking.');
    }else assert(!state.ranking,'Completed session must be in edit mode.');
    assert(typeof s.createdAt==='string'&&typeof s.updatedAt==='string','Invalid timestamps.');
    return s;
  }
  function choose(s,winner){
    const state=replay(s.order,s.history);
    assert(s.phase==='matchup'&&state.matchup?.includes(winner),'Invalid choice.');
    s.history.push(winner);
    const next=replay(s.order,s.history);
    if(next.ranking){s.algorithmRanking=[...next.ranking];s.ranking=[...next.ranking];s.phase='edit';}
    touch(s);return s;
  }
  function undo(s){
    assert(s.history.length,'No comparison to undo.');
    s.history.pop();s.phase='matchup';s.ranking=null;s.algorithmRanking=null;touch(s);return s;
  }
  function touch(s){s.updatedAt=new Date().toISOString();}
  function move(s,from,to){
    assert(s.phase==='edit'&&Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&to>=0&&from<s.ranking.length&&to<s.ranking.length,'Invalid rank.');
    const [id]=s.ranking.splice(from,1);s.ranking.splice(to,0,id);s.manual=true;touch(s);
  }
  function remove(s,index){
    assert(s.phase==='edit'&&Number.isInteger(index)&&index>=0&&index<s.ranking.length,'Invalid rank.');
    s.ranking.splice(index,1);s.manual=true;touch(s);
  }
  function insert(s,id,index,pool){
    validateSelection([id],pool);
    assert(s.phase==='edit'&&s.ranking.length<LIMIT&&!s.ranking.includes(id)&&Number.isInteger(index)&&index>=0&&index<=s.ranking.length,'Invalid insertion.');
    s.ranking.splice(index,0,id);s.manual=true;touch(s);
  }
  function replace(s,index,id,pool){
    validateSelection([id],pool);
    assert(s.phase==='edit'&&Number.isInteger(index)&&index>=0&&index<s.ranking.length&&!s.ranking.includes(id),'Invalid replacement.');
    s.ranking[index]=id;s.manual=true;touch(s);
  }
  function restore(s){assert(s.algorithmRanking,'No algorithm ranking.');s.ranking=[...s.algorithmRanking];s.phase='edit';s.manual=false;touch(s);}
  function submission(s,pool,at=new Date().toISOString()){
    validateSelection(s.ranking,pool);
    assert(s.ranking.length===LIMIT,'Exactly 30 unique characters are required.');
    const byId=new Map(pool.map(c=>[c.id,c]));
    const editedTier=s.version===2&&s.manual;
    return {version:editedTier?3:[2,3].includes(s.version)?s.version:1,event:'One Piece Day 2026',game:'Power Ranking',guestName:s.guestName,sessionId:s.sessionId,
      availableCharacters:pool.length,selectedCharacters:s.selectedIds.length,matchupsCompleted:s.history.length,submittedAt:at,
      ...(s.version===2&&!editedTier?{tiers:s.tiers,honorableMentions:[...s.tiers.F]}:{}),
      ...(s.version===3?{tiers:s.tiers,honorableMentions:s.selectedIds.filter(id=>!s.ranking.includes(id))}:{}),
      ...(editedTier?{tiers:s.tiers,honorableMentions:SHORTLIST_TIERS.flatMap(t=>s.tiers[t]).filter(id=>!s.ranking.includes(id))}:{}),
      ranking:s.ranking.map((id,i)=>{const {name,key,image}=byId.get(id);return {rank:i+1,id,name,key,image,points:LIMIT-i};})};
  }
  function validateSubmission(s,pool){
    assert(s&&[1,2,3].includes(s.version)&&s.event==='One Piece Day 2026'&&s.game==='Power Ranking'&&typeof s.sessionId==='string'&&s.sessionId.trim()&&typeof s.guestName==='string'&&s.guestName.trim(),'Invalid submission header.');
    assert(Array.isArray(s.ranking)&&s.ranking.length===LIMIT,'A submission must have 30 entries.');
    validateSelection(s.ranking.map(r=>r.id),pool);
    assert(s.ranking.every((r,i)=>r.rank===i+1&&r.points===LIMIT-i),'Invalid ranks or points.');
    if(s.version===2){
      validateTiers(s.tiers,pool);
      assert(rankedCount(s.tiers)===LIMIT&&RANK_TIERS.flatMap(t=>s.tiers[t]).every(id=>s.ranking.some(r=>r.id===id)),'Invalid tier submission.');
      assert(Array.isArray(s.honorableMentions)&&JSON.stringify(s.honorableMentions)===JSON.stringify(s.tiers.F),'Invalid honorable mentions.');
      const tierIndex=id=>RANK_TIERS.findIndex(t=>s.tiers[t].includes(id));
      assert(s.ranking.every((r,i)=>i===0||tierIndex(s.ranking[i-1].id)<=tierIndex(r.id)),'Ranking crosses tier boundaries.');
    }
    if(s.version===3){
      validateTiers(s.tiers,pool,false);
      const shortlist=SHORTLIST_TIERS.flatMap(t=>s.tiers[t]);
      assert(shortlist.length>=LIMIT,'Invalid shortlist.');
      const expected=shortlist.filter(id=>!s.ranking.some(r=>r.id===id));
      validateSelection(s.honorableMentions,pool);
      assert(s.honorableMentions.length===expected.length&&s.honorableMentions.every(id=>expected.includes(id)),'Invalid honorable mentions.');
    }
    return s;
  }
  function aggregate(submissions,pool){
    const seen=new Set();
    const rows=pool.map(c=>({id:c.id,name:c.name,key:c.key,image:c.image,totalPoints:0,appearances:0,honorableMentions:0,firstPlaceVotes:0,top3:0,top10:0,averageRank:null,highestRank:null,lowestRank:null,standardDeviation:null,contributions:[]}));
    const byId=new Map(rows.map(r=>[r.id,r]));
    for(const s of submissions){
      validateSubmission(s,pool);assert(!seen.has(s.sessionId),'Duplicate session ID.');seen.add(s.sessionId);
      if([2,3].includes(s.version))for(const id of s.honorableMentions)byId.get(id).honorableMentions++;
      for(const entry of s.ranking){
        const r=byId.get(entry.id);
        r.totalPoints+=entry.points;r.appearances++;r.firstPlaceVotes+=Number(entry.rank===1);
        r.top3+=Number(entry.rank<=3);r.top10+=Number(entry.rank<=10);
        r.contributions.push({sessionId:s.sessionId,guestName:s.guestName,rank:entry.rank,points:entry.points});
      }
    }
    for(const r of rows){
      if(r.appearances){
        const ranks=r.contributions.map(c=>c.rank);
        r.averageRank=ranks.reduce((a,b)=>a+b,0)/ranks.length;
        r.highestRank=Math.min(...ranks);r.lowestRank=Math.max(...ranks);
        r.standardDeviation=Math.sqrt(ranks.reduce((a,b)=>a+(b-r.averageRank)**2,0)/ranks.length);
      }
      const ranked=new Set(r.contributions.map(c=>c.sessionId));
      for(const s of submissions)if(!ranked.has(s.sessionId))r.contributions.push({sessionId:s.sessionId,guestName:s.guestName,rank:null,points:0});
    }
    return rows.sort((a,b)=>b.totalPoints-a.totalPoints||b.firstPlaceVotes-a.firstPlaceVotes||b.top3-a.top3||b.top10-a.top10||b.appearances-a.appearances||a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id))
      .map((r,i)=>({...r,rank:i+1}));
  }
  const safeName=name=>String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,80)||'Guest';
  return {LIMIT,RANK_TIERS,SHORTLIST_TIERS,ALL_TIERS,tierDraft,rankedCount,shortlistCount,validateTiers,placeTier,replayTiers,startTiers,chooseTier,undoTier,backToTiers,maxComparisons,shuffle,replay,validateSelection,createSession,validateSession,choose,undo,move,remove,insert,replace,restore,submission,validateSubmission,aggregate,safeName,touch};
});
