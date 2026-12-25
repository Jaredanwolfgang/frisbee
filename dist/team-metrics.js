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
 // Single pass for all participants. Practice winners must have a known side.
 function summarize(games){
  const players={},sample={},team=zero();
  const row=(table,id)=>table[id]||(table[id]=zero());
  function count(e,eligible){
   addEvent(team,e,null);
   for(const id of new Set([e.from,e.to,e.secondary])){
    if(id==null)continue;
    addEvent(row(players,id),e,id);
    if(eligible)addEvent(row(sample,id),e,id);
   }
  }
  for(const game of games){
   const {groups,loose}=groupPoints(game);
   // Old games without SA collection must not dilute a player's average.
   const tracked=new Set((game.events||[]).filter(e=>e.secondary!=null).map(e=>e.secondary));
   for(const e of loose)count(e,false);
   for(const {point,events,result} of groups){
    const practice=!!(point.sides||game.trainingId);
    const known=!!result&&(!practice||(point.sides&&['a','b'].includes(result.side)));
    const eligible=known&&point.quick===true;
    if(!practice)addPoint(team,point.start,known?result.kind==='goal':null);
    for(const id of point.line||[]){
     if(point.quick)tracked.add(id);
     const start=pointStart(point,id);
     const won=!known?null:practice?sideOf(point,id)===result.side:result.kind==='goal';
     addPoint(row(players,id),start,won);
     if(eligible)addPoint(row(sample,id),start,won);
    }
    for(const e of events)count(e,eligible);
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
  const cohort=Object.entries(sample).filter(([pid,t])=>Number(pid)>0&&t.resolved>=10).map(([,t])=>t);
  const ready=mine.resolved>=10&&cohort.length>=3;
  const values=axes.map(([key,code,label,tip])=>{
   const rate=t=>t.resolved?t[key]*10/t.resolved:null;
   const value=rate(mine);
   if(!ready)return {code,label,value,rank:null};
   // Midrank for ties, inverted for turnovers. No fabricated skill grades.
   const diff=cohort.map(t=>(rate(t)-value)*(code==='T'?-1:1));
   const rank=Math.round(100*diff.reduce((n,x)=>n+(x<0?1:x===0 ? 0.5 : 0),0)/cohort.length);
   return {code,label,value,rank,tip};
  });
  const focus=ready?values.filter(v=>v.rank<35).sort((a,b)=>a.rank-b.rank)[0]:null;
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
 function pending(data,p,today,attendance){
  const games=data.games.concat(data.trainings.flatMap(t=>t.games)).filter(g=>g.status==='finished'&&
    (!g.heldOn||g.heldOn<=today)&&participates(g,p.id)).map(entry=>({kind:'game',entry}));
  const trainings=attendance.list.filter(t=>t.attendees.includes(p.id)).map(entry=>({kind:'training',entry}));
  return games.concat(trainings).filter(({entry,kind})=>!entry.comments.some(c=>c.player===p.id&&!c.deleted&&
    (kind==='game'||c.parentId==null))).sort((a,b)=>(b.entry.heldOn||'').localeCompare(a.entry.heldOn||'')||b.entry.created-a.entry.created);
 }
 function personal(data,p,today,practice=false){const source=practice?data.trainings.flatMap(t=>t.games):data.games;const games=gamesByDate(source.filter(g=>participates(g,p.id))),finished=games.filter(g=>g.status==='finished');return{games,finished,totals:tally(finished,p.id),attendance:attendance(data.trainings,p,today)};}
 return{badge,participation,pending,zero,groupPoints,faultOf,rates,summarize,profile,gamesByDate,pointStart,sideOf,score,formalScore,participates,tally,eligible,attendance,personal};
})();
if(typeof module!=='undefined')module.exports=TeamMetrics;
