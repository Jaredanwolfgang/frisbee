const assert=require('node:assert/strict');
const M=require('../dist/team-metrics.js');
const calendar=require('../dist/participation-calendar.js');
const p={id:1,joinedOn:'2026-10-01'},today='2026-10-27';
const training=(id,day,status,attendees)=>({id,heldOn:day,status,attendees,games:[],comments:[]});
const trainings=[training('old','2026-09-30','completed',[1]),training('yes','2026-10-10','completed',[1]),training('no','2026-10-12','completed',[]),training('future','2026-11-01','completed',[]),training('planned','2026-10-13','planned',[]),training('cancelled','2026-10-14','cancelled',[])];
assert.deepEqual([M.attendance(trainings,p,today).present,M.attendance(trainings,p,today).total,M.attendance(trainings,p,today).rate],[2,3,67]);
assert.equal(M.attendance([],p,today).rate,null);
const game=(status,events)=>({status,events});
const games=[game('finished',[{kind:'point',line:[1,2],start:'offense'},{kind:'pass',from:1,to:2},{kind:'goal',from:2,to:1},{kind:'turnover',from:2,to:1},{kind:'defense',from:1}]),game('finished',[{kind:'goal',from:3,to:4}]),game('live',[{kind:'goal',from:1,to:2}])];
trainings[0].games=[game('finished',[{kind:'goal',from:1,to:2}])];
const data={games,trainings};
const personal=M.personal(data,p,today);
assert.equal(personal.games.length,2);assert.equal(personal.finished.length,1);
assert.deepEqual(personal.totals,{secondary:0,saGames:0,resolved:1,wins:1,holds:1,oResolved:1,dResolved:0,breaks:0,goals:1,assists:0,passes:1,turnovers:1,steals:1,points:1,oPoints:1,dPoints:0});
const practice=M.personal(data,p,today,true);
assert.equal(practice.finished.length,1);assert.equal(practice.totals.assists,1);assert.equal(practice.totals.goals,0);
assert.equal(M.personal(data,{id:9},today).finished.length,0);
console.log('PASS: personal participation, finished-game totals, practice isolation, zero denominators, and attendance excluding future/cancelled/planned sessions while retaining explicitly recorded pre-join attendance.');

const dated=[{id:'unknown',created:999},{id:'older',heldOn:'2026-09-01',created:900},{id:'newer',heldOn:'2026-10-20',created:100}];
assert.deepEqual(M.gamesByDate(dated).map(g=>g.id),['newer','older','unknown']);
assert.deepEqual(dated.map(g=>g.id),['unknown','older','newer'],'sorting must not mutate API records');
console.log('PASS: game chronology uses actual match dates, leaves unknown dates last and preserves input order.');

const twoSides={kind:'point',line:[1,2,3,4],start:'offense',sides:{a:[1,2],b:[3,4],offense:'a'}};
assert.equal(M.tally([{events:[twoSides]}],1).oPoints,1);
assert.equal(M.tally([{events:[twoSides]}],3).dPoints,1);
assert.equal(M.sideOf(twoSides,3),'b');assert.equal(M.sideOf(twoSides,9),null);
assert.deepEqual(M.score({events:[twoSides,{kind:'goal',side:'a'},{kind:'goal',side:'b'},{kind:'goal'}]}),{a:1,b:1,unassigned:1});
const swapped={...twoSides,start:'defense',sides:{a:[1,3],b:[2,4],offense:'b'}};
assert.equal(M.tally([{events:[twoSides,swapped]}],2).oPoints,2);
assert.equal(M.tally([{events:[twoSides,swapped]}],1).dPoints,1);
console.log('PASS: per-player A/B opening roles, per-point lineup changes and explicit/unassigned team scores.');

const backfilled=[training('earlier-missed','2026-10-20','completed',[]),training('first','2026-10-22','completed',[1,2]),training('second','2026-10-29','completed',[1]),training('not-done','2026-10-21','planned',[1,2]),training('cancelled','2026-10-21','cancelled',[1,2]),training('future','2026-11-01','completed',[1,2])];
const lateA={id:1,joinedOn:'2026-10-29'},lateB={id:2,joinedOn:'2026-10-28'};
const a=M.attendance(backfilled,lateA,'2026-10-30'),b=M.attendance(backfilled,lateB,'2026-10-30');
assert.deepEqual([a.present,a.total,a.rate],[2,2,100]);
assert.deepEqual([b.present,b.total,b.rate],[1,2,50]);
assert.equal(a.list.some(t=>t.id==='earlier-missed'),false,'unattended pre-join sessions do not become absences');
assert.equal(M.attendance(backfilled,{id:3,joinedOn:'2026-10-29'},'2026-10-30').total,1,'a new teammate is not charged for earlier practices');
assert.equal(M.attendance(backfilled,{id:3,joinedOn:''},'2026-10-30').total,3,'no join date retains all completed past sessions');
console.log('PASS: backfilled pre-join attendance is counted, later absences remain in the denominator, and new members are not charged for unrecorded pre-join practices.');

const actions=[
 {kind:'point',seq:1,line:[1,2,3],start:'offense',quick:true,pool:'b'},
 {kind:'turnover',from:1,to:2,fault:'both'},
 {kind:'turnover',from:null,to:2,fault:'receiver'},
 {kind:'point',seq:4,line:[1,2,3],start:'defense',quick:true,pool:'b'},
 {kind:'defense',from:3},
 {kind:'goal',from:2,to:1,secondary:3,quick:true},
 {kind:'point',seq:7,line:[1,3],start:'offense',quick:true},
 {kind:'opponent_goal',pointSeq:1}
];
const fixture={status:'finished',heldOn:'2026-10-15',events:actions,comments:[]};
assert.equal(M.tally([fixture,...games],1).saGames,1,'older games do not dilute SA averages');
assert.equal(M.tally([fixture],3).saGames,1,'count games not points for SA');
const result=M.summarize([fixture]);
assert.equal(result.team.turnovers,2);assert.equal(result.players[1].turnovers,1);assert.equal(result.players[2].turnovers,2);
assert.equal(result.players[3].secondary,1);assert.equal(result.players[2].passes,0);
assert.equal(result.players[1].points,3);assert.equal(result.players[1].resolved,2);
assert.deepEqual(M.rates(result.players[1]),{winRate:50,holdRate:0,breakRate:100});
assert.equal(M.rates(M.zero()).winRate,null);
const scrim={...fixture,trainingId:'training',events:[twoSides,{kind:'goal',from:3,to:4,side:'b'}]};
assert.equal(M.rates(M.tally([scrim],3)).breakRate,100);assert.equal(M.rates(M.tally([scrim],1)).holdRate,0);
assert.equal(M.tally([{...scrim,events:[twoSides,{kind:'goal',from:3,to:4}]}],3).resolved,0);
assert.equal(M.profile([fixture],1).ready,false);
const chart=M.profile(Array(5).fill(fixture),1);
assert(chart.ready);assert.equal(chart.points,10);assert.equal(chart.values[0].value,5);
const turnovers=[1,2,3].map(id=>M.profile(Array(5).fill(fixture),id).values[4]);
assert.deepEqual(turnovers.map(t=>[t.value,t.rank]),[[5,50],[10,17],[0,83]],
 'T keeps the actual rate but fewer turnovers plot farther out');
// Old events keep quick unset, even when the SA was restored from a pass chain.
const oldPoint={kind:'point',seq:1,line:[1,2,3],start:'offense'};
const oldGoal={kind:'goal',from:2,to:1};
const legacy=game('finished',[oldPoint,{kind:'pass',from:3,to:2},{...oldGoal,secondary:3},
 {...oldPoint,seq:4},oldGoal]);
const historic=M.profile(Array(5).fill(legacy),3);
assert.equal(historic.points,10);
assert.deepEqual(historic.values.map(v=>[v.code,v.points,v.value]),[
 ['G',10,0],['A',10,0],['SA',5,10],['D',0,null],['T',0,null]
]);
assert.equal(historic.values[2].rank,null,'five observed SA points do not meet the threshold');
assert.equal(historic.values[3].rank,null,'unknown is not a zero-rated axis');
assert.equal(historic.focus.code,'G','only ranked metrics may suggest a review');
assert.equal(M.profile(Array(10).fill(legacy),3).values[2].rank,83);
const partial=game('finished',[oldPoint,{kind:'defense',from:3},{kind:'turnover',from:1,to:2},{kind:'goal',to:1},
 {...oldPoint,seq:5},{kind:'opponent_goal',pointSeq:5}]);
assert.deepEqual(M.profile([partial],2).values.map(v=>v.value),[0,null,null,0,5]);
assert.deepEqual(M.profile([partial],3).values.map(v=>v.value),[0,null,null,5,0]);
assert.deepEqual(M.profile([legacy,fixture],3).values.map(v=>v.points),[4,4,3,2,2]);
const mixed=game('finished',[oldPoint,oldGoal,{...oldPoint,seq:3,quick:true},
 {kind:'defense',from:1},{kind:'goal',to:1,quick:true},
 {...oldPoint,seq:6},{kind:'turnover',from:2}]);
assert.deepEqual(M.profile([mixed],1).values.map(v=>v.points),[2,1,0,1,1],
 'unfinished and quick points do not turn untracked legacy metrics into zeroes');
const badTurn=game('finished',[oldPoint,{kind:'turnover',from:1},{kind:'turnover',from:null},oldGoal]);
assert.equal(M.profile([badTurn,partial],1).values[4].value,0,'skip numerator and denominator together on incomplete attribution');
assert.equal(M.profile([scrim],4).values[0].value,10);
const incomplete=[
 {...legacy,status:'live'},game('finished',[oldGoal]),game('finished',[oldPoint]),
 game('finished',[{...oldPoint,line:[]},oldGoal]),game('finished',[{...oldPoint,line:[1,1]},oldGoal]),
 game('finished',[{...oldPoint,line:[1,3]},oldGoal]),
 game('finished',[oldPoint,oldGoal,{kind:'opponent_goal',pointSeq:1}]),
 {...scrim,events:[twoSides,oldGoal]}, {...scrim,events:[oldPoint,oldGoal]}
];
assert.equal(M.profile(incomplete,1).points,0);
assert(M.profile(incomplete,1).values.every(v=>v.value===null&&v.rank===null));
assert.equal(M.tally([legacy],3).passes,1,'profile conversion preserves legacy passes');
const duo=game('finished',[{...oldPoint,line:[1,2,-1]},oldGoal]);
assert.equal(M.profile(Array(10).fill(duo),1).ready,false,'a temporary guest cannot supply the third qualifying member');
console.log('PASS: legacy lineups, independent metric coverage, missing ranks, attached outcomes and invalid point isolation.');
const skipped={...fixture,events:[{kind:'point',line:[3]}]};
const rate=M.participation([fixture,skipped,{...skipped,heldOn:'2026-09-01'},{...skipped,status:'live'},{...skipped,events:[]}],p,today);
assert.equal(rate.rate,50);assert.equal(rate.total,2);
const reply={player:1,parentId:88};
const practiceGame={...scrim,comments:[reply]};
const session={...training('t','2026-10-21','completed',[1]),games:[practiceGame],comments:[reply]};
const remaining=M.pending({games:[fixture,skipped],trainings:[session]},p,today,{list:[session]});
assert.deepEqual(remaining.map(r=>r.kind),['training','game']);
session.comments.push({player:1,parentId:null});
assert.equal(M.pending({games:[],trainings:[session]},p,today,{list:[session]}).length,1,'discussion does not count as a post');
session.hasReflection=true;
assert.equal(M.pending({games:[],trainings:[session]},p,today,{list:[session]}).length,0);
console.log('PASS: point outcomes, two-sided turnovers, SA, sample gates, participation and discussion reminders.');

// The calendar is a view of the schedule, not a change to the participation denominator.
const match=(id,day,status,line)=>({id,heldOn:day,status,events:line?[{kind:'point',line}]:[]});
const calendarData={
 trainings:[
  training('before','2026-09-11','completed',[]),training('credited','2026-09-20','completed',[1]),
  training('absent','2026-10-20','completed',[]),training('next','2026-11-01','planned',[1]),
  training('cancelled','2026-10-20','cancelled',[1]),training('later','2026-12-01','completed',[1])
 ],
 games:[
  match('a','2026-10-20','finished',[1]),match('b','2026-10-20','finished',[2]),
  match('live','2026-10-20','live',[1]),match('future','2026-10-28','live',[]),
  match('missing','2026-10-21','finished'),match('undated','','finished',[1])
 ]
};
const schedule=M.schedule(calendarData,p,today);
assert.deepEqual([schedule.training.present,schedule.training.total,schedule.game.present,schedule.game.total],[1,2,2,3]);
assert.deepEqual(Object.fromEntries(schedule.entries.map(e=>[e.id,e.status])),{
 credited:'present',absent:'absent',next:'planned',cancelled:'other',later:'planned',
 a:'present',b:'absent',live:'live',future:'planned',missing:'other',undated:'present'
});
assert.equal(schedule.entries.filter(e=>e.date==='2026-10-20').length,5);
assert.equal(M.schedule({games:[],trainings:[]},p,today).entries.length,0);
for(const year of [2023,2024,2026,2012]){
 const weeks=calendar.weeks(year),days=weeks.flat().filter(Boolean);
 assert.equal(days.length,year%4===0?366:365);
 assert.equal(new Set(days).size,days.length);
 assert.equal(days[0],year+'-01-01');assert.equal(days.at(-1),year+'-12-31');
 for(const week of weeks)week.forEach((date,i)=>{
  if(date)assert.equal(new Date(date+'T00:00:00Z').getUTCDay(),(i+1)%7);
 });
}
console.log('PASS: dated and undated history, pre-join credit, mixed days, cancelled, planned, live and leap years.');

{
 const first={...scrim,id:'one',created:10,video:'clip-a',comments:[]};
 const second={...scrim,id:'two',created:20,video:'clip-b',comments:[]};
 const bench={...scrim,id:'bench',events:[{kind:'point',line:[4,5]}],comments:[]};
 const playing={...scrim,id:'live',status:'live',comments:[]};
 const practice={...training('evening','2026-10-15','completed',[1]),games:[second,first,bench,playing],
  comments:[{id:10,player:1,text:'旧训练通用留言'},{id:11,player:2,video:{gameId:'one'}}]};
 const due=()=>M.pending({games:[],trainings:[practice]},p,today,{list:[practice]}).map(t=>t.entry.id).sort();
 const view=g=>M.trainingReview(practice,g).comments.map(c=>c.id);
 assert.deepEqual(due(),['evening','one','two'],'only played, finished matches plus one post');
 assert.deepEqual(M.trainingReview(practice).parts.map(g=>g.id),['one','two']);
 assert.equal(practice.games[0],second,'review must not reorder the training list');
 first.comments.push({id:12,player:1});
 assert.deepEqual(due(),['evening','two']);
 assert.deepEqual(view(second),[10],'a sibling review is not a second match comment');
 practice.comments.push({id:13,player:1,parentId:10,reviewGameId:'two'});
 assert.deepEqual(due(),['evening']);
 assert.deepEqual(view(first),[10,11,12]);
 practice.hasReflection=true;
 assert.deepEqual(due(),[]);
 first.comments=[];practice.comments.pop();
 practice.comments.push({id:14,player:1,parentId:11});
 assert.deepEqual(due(),['two'],'reply inherits the legacy time reference');
 practice.comments.push({id:15,player:1,videoRefs:[{gameId:'two'},{gameId:'one'},{gameId:'two'}]});
 assert.deepEqual(view(),[10,11,14,15]);
 assert.deepEqual(view(second),[10,15]);
 assert.deepEqual(view(first),[10,11,14,15]);
 assert.deepEqual(due(),[]);
 practice.comments.pop();practice.hasReflection=false;practice.attendees=[];
 assert.deepEqual(due(),['evening','two'],'playing counts even before the attendance sheet is updated');
 practice.status='cancelled';
 assert.deepEqual(due(),[]);
 console.log('PASS: merged reviews retain scope, per-match participation and one post per training.');
}
