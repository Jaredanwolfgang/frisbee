'use strict';
// Shared, deterministic calculations: formal games and practice never mix.
const TeamMetrics=(()=>{
 const badge=code=>'<span class="play-tag tag-'+code+'">'+code+'</span>';
 const zero=()=>({goals:0,assists:0,secondary:0,saGames:0,passes:0,turnovers:0,steals:0,points:0,oPoints:0,dPoints:0,
  resolved:0,wins:0,oResolved:0,dResolved:0,holds:0,breaks:0});
 const gamesByDate=games=>games.slice().sort((a,b)=>(b.heldOn||'').localeCompare(a.heldOn||'')||(b.created||0)-(a.created||0));
 const pointStart=(e,id)=>e.sides?((e.sides[e.sides.offense]||[]).includes(id)?'offense':'defense'):e.start;
 const sideOf=(point,id)=>point?.sides?.a.includes(id)?'a':point?.sides?.b.includes(id)?'b':null;
 const score=g=>(g.events||[]).reduce((out,e)=>{if(e.kind==='goal'){if(e.side==='a'||e.side==='b')out[e.side]++;else out.unassigned++;}return out;},{a:0,b:0,unassigned:0});
 function formalScore(game){
  const result={us:0,opponent:0};
  for(const e of game.events||[]){
   if(e.kind==='goal')result.us++;
   if(e.kind==='opponent_goal')result.opponent++;
  }
  return result;
 }
 const participates=(g,id)=>(g.events||[]).some(e=>e.from===id||e.to===id||e.secondary===id||(e.line||[]).includes(id));
 const faultOf=e=>e.fault||(e.to!=null?'receiver':'thrower');
 // An opponent goal can be entered after a later point. Use the explicit link, not its position.
 function groupPoints(game){
  const groups=[],byPoint=new Map(),loose=[];
  for(const e of game.events||[]){
   if(e.kind==='point'){
    const group={point:e,events:[],result:null};
    groups.push(group);byPoint.set(e.seq,group);
   }else{
    const group=e.kind==='opponent_goal'?byPoint.get(e.pointSeq):groups[groups.length-1];
    if(!group){loose.push(e);continue;}
    group.events.push(e);
    if(e.kind==='goal'||e.kind==='opponent_goal')group.result=e;
   }
  }
  return {groups,loose};
 }
 function addEvent(t,e,id){
  const team=id==null;
  if(e.kind==='pass'&&(team||e.from===id))t.passes++;
  if(e.kind==='goal'){
   if(e.from!=null&&(team||e.from===id)){if(!e.quick)t.passes++;t.assists++;}
   if(team||e.to===id)t.goals++;
   if(e.secondary!=null&&(team||e.secondary===id))t.secondary++;
  }
  if(e.kind==='turnover'){
   const fault=faultOf(e);
   if(team||(fault!=='receiver'&&e.from===id)||(fault!=='thrower'&&e.to===id))t.turnovers++;
  }
  if(e.kind==='defense'&&(team||e.from===id))t.steals++;
 }
 function addPoint(t,start,won){
  const offense=start==='offense';
  t.points++;t[offense?'oPoints':'dPoints']++;
  if(won==null)return;
  t.resolved++;t[offense?'oResolved':'dResolved']++;
  if(won){t.wins++;t[offense?'holds':'breaks']++;}
 }
 function rates(t){
  const pct=(n,d)=>d?Math.round(n/d*100):null;
  return {winRate:pct(t.wins,t.resolved),holdRate:pct(t.holds,t.oResolved),breakRate:pct(t.breaks,t.dResolved)};
 }
 function hasLineup({point,events,result},practice){
  if(!result||events.filter(e=>e.kind==='goal'||e.kind==='opponent_goal').length!==1)return false;
  const line=point.line||[],roster=new Set(line);
  if(!line.length||line.length!==roster.size||line.some(id=>!Number.isInteger(id)||!id))return false;
  if(practice){
   if(!point.sides||!['a','b'].includes(result.side))return false;
   const {a,b}=point.sides;
   if(!a?.length||!b?.length||a.length+b.length!==line.length||
    line.some(id=>a.includes(id)===b.includes(id)))return false;
  }
  for(const e of events){
   const actors=[e.from,e.to,e.secondary].filter(id=>id!=null);
   if(actors.some(id=>!roster.has(id)))return false;
   if(practice&&actors.some(id=>sideOf(point,id)!==e.side))return false;
  }
  return true;
 }
 function turnoverKnown(e){
  const fault=faultOf(e);
  return (fault==='receiver'||e.from!=null)&&(fault==='thrower'||e.to!=null);
 }
 // Legacy games lack collection flags. Only use evidence from valid legacy
 // points in this game, never from another match or later quick-entry points.
 function profileCoverage(game,groups){
  const available=new Map();
  if(game.status!=='finished')return available;
  const valid=groups.filter(g=>hasLineup(g,!!(g.point.sides||game.trainingId)));
  const tracked=new Set();
  for(const {point,events} of valid){
   if(point.quick)continue;
   for(const e of events){
    if(e.kind==='goal'&&e.from!=null)tracked.add('assists');
    if(e.kind==='goal'&&e.secondary!=null)tracked.add('secondary');
    if(e.kind==='defense'&&e.from!=null)tracked.add('defense');
    if(e.kind==='turnover'&&turnoverKnown(e))tracked.add('turnover');
   }
  }
  for(const {point,events,result} of valid){
   const recorded=kind=>point.quick||tracked.has(kind);
   const complete=(kind,check)=>recorded(kind)&&events.every(e=>e.kind!==kind||check(e));
   const conceded=result.kind==='opponent_goal';
   available.set(point,{
    goals:conceded||result.to!=null,
    assists:conceded?recorded('assists'):result.from!=null,
    secondary:conceded?recorded('secondary'):result.secondary!=null,
    steals:complete('defense',e=>e.from!=null),
    turnovers:complete('turnover',turnoverKnown)
   });
  }
  return available;
 }
 // Totals retain even ungrouped events. The profile has a separate denominator per axis.
 function summarize(games){
  const players={},sample={},team=zero();
  const row=(table,id)=>table[id]||(table[id]=zero());
  function count(e,available){
   addEvent(team,e,null);
   for(const id of new Set([e.from,e.to,e.secondary])){
    if(id==null)continue;
    addEvent(row(players,id),e,id);
    if(available){
     const t=sample[id];
     if((e.kind==='defense'&&!available.steals)||(e.kind==='turnover'&&!available.turnovers))continue;
     addEvent(t,e,id);
    }
   }
  }
  for(const game of games){
   const {groups,loose}=groupPoints(game);
   const coverage=profileCoverage(game,groups);
   // Old games without SA collection must not dilute a player's average.
   const tracked=new Set((game.events||[]).filter(e=>e.secondary!=null).map(e=>e.secondary));
   for(const e of loose)count(e,false);
   for(const {point,events,result} of groups){
    const practice=!!(point.sides||game.trainingId);
    const known=!!result&&(!practice||(point.sides&&['a','b'].includes(result.side)));
    const available=coverage.get(point);
    if(!practice)addPoint(team,point.start,known?result.kind==='goal':null);
    for(const id of point.line||[]){
     if(point.quick)tracked.add(id);
     const start=pointStart(point,id);
     const won=!known?null:practice?sideOf(point,id)===result.side:result.kind==='goal';
     addPoint(row(players,id),start,won);
     if(available){
      const t=row(sample,id);
      addPoint(t,start,won);
      t.valid??={};
      for(const [key,observed] of Object.entries(available)){
       if(observed)t.valid[key]=(t.valid[key]||0)+1;
      }
     }
    }
    for(const e of events)count(e,available);
   }
   if(tracked.size)team.saGames++;
   for(const id of tracked)row(players,id).saGames++;
  }
  return {players,team,sample};
 }
 const tally=(games,id)=>summarize(games).players[id]||zero();
 const axes=[
  ['goals','G','得分','回看端区切入的时机和接盘空间。'],
  ['assists','A','助攻','回看得分前的出盘窗口和传盘选择。'],
  ['secondary','SA','二助','关注倒数第二传，看看何时能转移到空侧。'],
  ['steals','D','防守','回看防守站位，观察能否提前封住传盘线路。'],
  ['turnovers','T','失误','先区分传盘和接盘失误，再针对性练习。']
 ];
 function profile(games,id){
  const {sample}=summarize(games),mine=sample[id]||zero();
  const members=Object.entries(sample).filter(([pid])=>Number(pid)>0).map(([,t])=>t);
  const values=axes.map(([key,code,label,tip])=>{
   const count=t=>t.valid?.[key]||0;
   const rate=t=>count(t)?t[key]*10/count(t):null;
   const points=count(mine),value=rate(mine);
   const cohort=members.filter(t=>count(t)>=10);
   if(points<10||cohort.length<3||id<=0)return {code,label,points,value,rank:null};
   // Midrank for ties, inverted for turnovers. No fabricated skill grades.
   const diff=cohort.map(t=>(rate(t)-value)*(code==='T'?-1:1));
   const rank=Math.round(100*diff.reduce((n,x)=>n+(x<0?1:x===0 ? 0.5 : 0),0)/cohort.length);
   return {code,label,points,value,rank,tip};
  });
  const ready=values.some(v=>v.rank!=null);
  const focus=values.filter(v=>v.rank!=null&&v.rank<35).sort((a,b)=>a.rank-b.rank)[0]||null;
  return {points:mine.resolved,ready,values,focus};
 }
 function eligible(t,p,today){return t.status==='completed'&&!!t.heldOn&&t.heldOn<=today&&(!p?.joinedOn||t.heldOn>=p.joinedOn||t.attendees.includes(p.id));}
 function attendance(trainings,p,today){const list=trainings.filter(t=>eligible(t,p,today)),present=list.filter(t=>t.attendees.includes(p.id));return{total:list.length,present:present.length,rate:list.length?Math.round(present.length/list.length*100):null,list:list.slice().sort((a,b)=>b.heldOn.localeCompare(a.heldOn))};}
 function participation(games,p,today){
  const list=gamesByDate(games.filter(g=>g.status==='finished'&&(!g.heldOn||g.heldOn<=today)&&
   (participates(g,p.id)||((!p.joinedOn||g.heldOn>=p.joinedOn)&&g.events.some(e=>e.kind==='point'&&e.line?.length)))));
  const present=list.filter(g=>participates(g,p.id)).length;
  return {list,present,total:list.length,rate:list.length?Math.round(present/list.length*100):null};
 }
 // Calendar and dials share eligibility. A scheduled session is never a missed session.
 function schedule(data,me,today){
  const training=attendance(data.trainings,me,today),game=participation(data.games,me,today);
  const entries=[];
  function collect(kind,items,stats){
   const counted=new Set(stats.list),isTraining=kind==='training';
   for(const item of items){
    const date=/^[1-9]\d{3}-\d{2}-\d{2}$/.test(item.heldOn)?item.heldOn:'';
    const present=isTraining?item.attendees.includes(me.id):participates(item,me.id);
    if(date&&me.joinedOn&&date<me.joinedOn&&!present)continue;
    let status,label;
    if(counted.has(item)){
     status=present?'present':'absent';
     label=(present?'已':'未')+(isTraining?'出勤':'上场');
    }else if(item.status==='cancelled'){
     status='other';label='已取消';
    }else if(date>today||item.status==='planned'){
     status='planned';label='计划中';
    }else if(item.status==='live'){
     status='live';label='未结束';
    }else{
     status='other';label=date?'无上场记录':'未统计';
    }
    entries.push({id:item.id,kind,name:item.name,date,status,label});
   }
  }
  collect('training',data.trainings,training);
  collect('game',data.games,game);
  entries.sort((a,b)=>b.date.localeCompare(a.date));
  return {entries,training,game};
 }
 // Build both views from the viewer-filtered snapshot. Keep the original
 // endpoint on each comment, including old training threads with video refs.
 function trainingReview(training,game=null){
  const games=training.games.slice().sort((a,b)=>a.created-b.created);
  const parts=games.filter(g=>g.video);
  const scopes=new Map(),threads=new Map(),comments=new Map();
  for(const c of training.comments){
   const refs=c.videoRefs?.length?c.videoRefs:c.video?[c.video]:[];
   const targets=refs.length?[...new Set(refs.map(r=>r.gameId))]:c.reviewGameId?[c.reviewGameId]:[];
   scopes.set(c.id,targets);
   const root=c.parentId||c.id;
   if(!threads.has(root))threads.set(root,new Set());
   for(const id of targets)threads.get(root).add(id);
  }
  for(const c of training.comments){
   const own=scopes.get(c.id),root=scopes.get(c.parentId)||[];
   const related=own.length?own:root;
   // Always include the root of a visible reply. A legacy general thread
   // remains visible to all games, without giving credit for every game.
   if(game&&related.length&&!related.includes(game.id)&&!root.includes(game.id)
      &&(c.parentId||!threads.get(c.id).has(game.id)))continue;
   comments.set(c.id,{...c,discussionPath:'trainings/'+training.id,related});
  }
  for(const g of game?[game]:games){
   for(const c of g.comments){
    comments.set(c.id,{...c,discussionPath:'games/'+g.id,related:[g.id]});
   }
  }
  const list=[...comments.values()].sort((a,b)=>a.created-b.created||a.id-b.id);
  return {...(game||training),games,parts,comments:list};
 }
 function pending(data,p,today,attendance){
  const due=g=>g.status==='finished'&&(!g.heldOn||g.heldOn<=today)&&participates(g,p.id);
  const mine=c=>c.player===p.id&&!c.deleted;
  const tasks=data.games.filter(g=>due(g)&&!g.comments.some(mine)).map(entry=>({kind:'game',entry}));
  const attended=new Set(attendance.list.filter(t=>t.attendees.includes(p.id)).map(t=>t.id));
  for(const t of data.trainings){
   if(t.status==='cancelled')continue;
   const games=t.games.filter(due);
   if(games.length){
    const discussed=new Set(trainingReview(t).comments.filter(mine).flatMap(c=>c.related));
    for(const entry of games)if(!discussed.has(entry.id))tasks.push({kind:'game',entry});
   }
   if((attended.has(t.id)||games.length)&&!t.hasReflection)tasks.push({kind:'training',entry:t});
  }
  return tasks.sort((a,b)=>(b.entry.heldOn||'').localeCompare(a.entry.heldOn||'')||b.entry.created-a.entry.created);
 }
 function personal(data,p,today,practice=false){const source=practice?data.trainings.flatMap(t=>t.games):data.games;const games=gamesByDate(source.filter(g=>participates(g,p.id))),finished=games.filter(g=>g.status==='finished');return{games,finished,totals:tally(finished,p.id),attendance:attendance(data.trainings,p,today)};}
 return{badge,participation,schedule,trainingReview,pending,zero,groupPoints,faultOf,rates,summarize,profile,gamesByDate,pointStart,sideOf,score,formalScore,participates,tally,eligible,attendance,personal};
})();
if(typeof module!=='undefined')module.exports=TeamMetrics;
