// Optional DOM integration: NODE_PATH=/tmp/frisbee-discussion-dom/node_modules node scripts/verify-scrimmage-dom.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{parseHTML}=require('linkedom');
const {document:doc,window:win}=parseHTML(fs.readFileSync('dist/index.html','utf8'));
win.HTMLElement.prototype.getBoundingClientRect=function(){return{top:0,bottom:60,left:0,right:390,width:390,height:60};};
win.HTMLElement.prototype.scrollTo=function(){};win.HTMLElement.prototype.scrollIntoView=function(){};win.HTMLElement.prototype.focus=function(){};
win.HTMLElement.prototype.showModal=function(){this.open=true;};win.HTMLElement.prototype.close=function(){this.open=false;this.dispatchEvent(new win.Event('close'));};
for(const form of doc.querySelectorAll('form'))form.reset=()=>{for(const input of form.querySelectorAll('input,textarea'))input.value='';};
Object.defineProperty(win.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.getAttribute('value')||this.querySelector('option')?.getAttribute('value')||'';},set(value){for(const opt of this.querySelectorAll('option'))opt.toggleAttribute('selected',opt.getAttribute('value')===value);}});
doc.body.classList.add('stats-mode');win.history={replaceState(){}};win.matchMedia=()=>({matches:false});
const $=s=>doc.querySelector(s),clone=x=>JSON.parse(JSON.stringify(x)),tick=()=>new Promise(setImmediate),now=Date.now();
const players=Array.from({length:16},(_,i)=>({id:i+1,name:'队员'+(i+1),number:i+1,gender:'male',avatar:'',loginReady:true}));
const game={id:'practice',trainingId:'training',name:'队内对抗',opponent:'旧版的外部队伍',status:'live',heldOn:'2026-10-29',created:now,events:[],comments:[],video:''};
const training={id:'training',name:'训练',heldOn:'2026-10-29',status:'completed',attendees:players.map(p=>p.id),drills:[],warmup:'',games:[game],comments:[]};
const catalog=[{id:'simple',name:'二人钟摆',summary:''},{id:'long',name:'三人四角 Drill 基础版：Handler 接应与竖排排头补位及后续交叉跑动',summary:'观察持盘人，轮流回切。'.repeat(20)}];
const formal={...game,id:'formal',name:'联赛',trainingId:null,events:[],guests:[]};
const state={players,games:[formal],trainings:[training],me:null,revision:1};let seq=0;
const calls=[],toasts=[];
async function api(path,options){if(!options&&path.includes('/notes'))return{notes:[],total:0,trainingCount:0,nextOffset:null};if(!options)return clone(state);const body=JSON.parse(options.body||'{}');calls.push({path,...options,body});
 if(path==='stats/games'&&options.method==='POST'){
  const lines=clone(body.lines),guests=body.newGuests.map(({name,number,lines:roles},i)=>{
   const id=-10-i;
   for(const side of roles)lines[side].push(id);
   return{id,name,number,guest:true};
  });
  return{game:{...formal,id:'pools',name:body.name,guests,lines,events:[]},revision:++state.revision};
 }
 if(path==='stats/games/pools/events')return{event:{...body,seq:1,at:now},revision:++state.revision};
 if(path==='stats/games/formal/events/2'){
  assert.equal(options.method,'PUT');assert.deepEqual(body.expected,formal.events[1]);
  assert.deepEqual(body.expectedPoint,formal.events[0]);
  const preview={added:[3],removed:[body.expected.from],side:null};
  if(body.from===3&&!body.confirm)return{preview};
  let point=null;
  if(body.from===3){assert.deepEqual(body.confirm,preview);point=formal.events[0];point.line=point.line.map(id=>id===preview.removed[0]?3:id);}
  Object.assign(formal.events[1],{from:body.from,to:body.to});
  return{event:clone(formal.events[1]),point:clone(point),revision:++state.revision};
 }
 if(path==='stats/games/formal/points/1'){
  assert.equal(options.method,'PUT');assert.deepEqual(body.expected,formal.events[0]);
  Object.assign(formal.events[0],{line:body.line,start:body.start});
  return{event:clone(formal.events[0]),revision:++state.revision};
 }
 if(path==='stats/games/formal/guests'){const guest={id:-1,guest:true,...body};formal.guests.push(guest);return{guest,revision:++state.revision};}
 if(path==='stats/games/formal/events'){if(options.method==='DELETE')return{removed:formal.events.pop(),revision:++state.revision};const event={...body,seq:formal.events.length+1,at:now};formal.events.push(event);return{event,revision:++state.revision};}
 if(path.endsWith('/events')){let event;if(options.method==='DELETE')return{removed:game.events.pop(),revision:++state.revision};if(body.kind==='point')event={seq:++seq,at:now,kind:'point',line:body.sides?[...body.sides.a,...body.sides.b]:body.line,start:body.sides?(body.sides.offense==='a'?'offense':'defense'):body.start,...(body.sides?{sides:body.sides}:{})};else{const point=game.events.filter(e=>e.kind==='point').at(-1);event={seq:++seq,at:now,kind:body.kind,from:body.from,to:body.to??null,fault:body.fault,secondary:body.secondary,side:point.sides.a.includes(body.from??body.to)?'a':'b'};}game.events.push(clone(event));return{event,revision:++state.revision};}
 if(options.method==='PUT'&&path.startsWith('stats/trainings/')){training.drills=body.drills.map(id=>catalog.find(d=>d.id===id));return{training:clone(training),revision:++state.revision};}
 if(options.method==='PUT'){Object.assign(game,body);return{game:clone(game),revision:++state.revision};}
 return clone(state);
}
const cx={document:doc,window:win,Intl,Date,URLSearchParams,console,parseFloat,setInterval:()=>0,getComputedStyle:()=>({columnGap:'12px'}),MobileUI:{isPhone:()=>true},bindTap:(el,fn)=>el.onclick=fn};
require('./team-page-history.cjs')(cx);
 cx.setTimeout=()=>0;cx.clearTimeout=()=>{};vm.createContext(cx);vm.runInContext(fs.readFileSync('dist/lite-markdown.js','utf8')+'\n'+fs.readFileSync('dist/markdown-editor.js','utf8')+'\n'+['bili-video.js','discussion-text.js','review-sync/reminders.js','video-review.js','reactions.js','discussion.js','drill-journal.js','team-metrics.js','participation-calendar.js','team-hub.js','team-messages.js','reflections.js','stats.js'].map(f=>fs.readFileSync('dist/'+f,'utf8')).join('\n')+'\nglobalThis.stats=StatsUI;',cx);
const click=s=>{const el=$(s);assert(el,'missing '+s);assert(!el.disabled,'disabled '+s);el.click();};
(async()=>{
 cx.stats.init({api,toast:t=>toasts.push(t),canEdit:()=>true,toggleEdit(){},openTeam(){},requestEdit:f=>f?.(),getDrills:()=>catalog});await tick();
 win.scrollTo(0,620);
 click('[data-stats-game="formal"]');click('#rec-point');
 const lineTabs=()=>[...doc.querySelectorAll('#point-pools [data-pool]')].map(b=>b.dataset.pool);
 assert.deepEqual(lineTabs(),['a','b'],'empty match still offers both default Lines');
 click('[data-pool="b"]');click('[data-stats-chip="2"]');click('[data-pool="a"]');
 assert.equal($('[data-stats-chip="2"]').getAttribute('aria-pressed'),'false');
 click('[data-stats-chip="1"]');
 assert.equal(win.scrollY,0);
 click('#stats-guest-open');assert(!$('#stats-guest-form').hidden);
 $('#stats-guest-name').value='小飞';$('#stats-guest-number').value='';
 await $('#stats-guest-form').onsubmit({preventDefault(){}});await tick();
 assert($('#stats-guest-form').hidden);assert.equal($('[data-stats-chip="1"]').getAttribute('aria-pressed'),'true','adding a guest preserves the draft lineup');
 assert($('[data-stats-chip="-1"]').textContent.includes('外援'));assert(!$('[data-stats-chip="-1"]').textContent.includes('null'));
 click('[data-stats-chip="-1"]');click('#point-confirm');await tick();assert.deepEqual(formal.events[0].line,[1,-1]);
 click('[data-stats-chip="1"]');click('[data-stats-chip="-1"]');click('#rec-goal');await tick();
 click('#stats-tab-box');assert($('#stats-boxscore').textContent.includes('小飞'));assert($('#stats-boxscore').textContent.includes('外援'));
 click('#stats-tab-log');assert($('#stats-event-log').textContent.includes('外援 小飞'));assert(!$('#team-roster-grid').textContent.includes('小飞'));
 click('[data-edit-line="1"]');assert.equal($('#point-confirm').textContent,'保存阵容');
 assert.equal($('[data-stats-chip="-1"]').getAttribute('aria-pressed'),'true');
 click('[data-stats-chip="2"]');click('#point-confirm');await tick();
 assert.equal($('#stats-tab-log').getAttribute('aria-selected'),'true');assert.deepEqual(formal.events[0].line,[1,-1,2]);
 assert.equal(formal.events.length,2);assert.equal(formal.events[1].kind,'goal');
 click('#stats-tab-record');assert(!$('#rec-edit-point').hidden);click('#rec-edit-point');click('[data-stats-chip="2"]');click('#point-cancel');
 assert.deepEqual(formal.events[0].line,[1,-1,2],'cancel leaves saved lineup intact');
 click('#stats-tab-log');click('[data-edit-play="2"]');
 assert.equal($('#play-edit-title').textContent,'第 1 分 · 修改得分记录');
 assert.equal($('#play-receiver-label').textContent,'得分队员');
 assert.equal($('#play-thrower').value,'1');assert.equal($('#play-receiver').value,'-1');
 $('#play-thrower').value='2';
 await $('#stats-play-edit').onsubmit({preventDefault(){}});
 assert($('#stats-play-edit').hidden);assert.equal(formal.events[1].from,2);
 click('[data-edit-play="2"]');$('#play-thrower').value='3';
 await $('#stats-play-edit').onsubmit({preventDefault(){}});
 assert(!$('#stats-play-edit').hidden);assert($('#play-edit-note').textContent.includes('队员3'));
 assert.equal(formal.events[1].from,2);assert.equal($('#play-edit-save').textContent,'确认并保存');
 await $('#stats-play-edit').onsubmit({preventDefault(){}});
 assert.deepEqual(formal.events[0].line,[1,-1,3]);assert.equal(formal.events[1].from,3);
 assert.equal(formal.events.length,2);assert($('#stats-event-log').textContent.includes('队员3'));
 click('#stats-tab-box');assert($('#stats-boxscore').textContent.includes('队员3'));

 click('#stats-tab-record');click('#rec-point');click('#point-confirm');await tick();
 const missing=formal.events.at(-1).seq;
 click('#rec-point');click('#point-confirm');await tick();
 const current=formal.events.at(-1).seq;
 click('#stats-tab-log');click('[data-opponent-point="'+missing+'"]');await tick();
 assert($('[data-point-key="'+missing+'"] summary').textContent.includes('对方得分'));
 assert($('[data-point-key="'+current+'"] summary').textContent.includes('进行中'));
 click('#stats-tab-record');assert.equal($('#stats-score-b-label').textContent,'对方');
 assert.equal($('#stats-score-us').textContent,'1');assert.equal($('#stats-score-b').textContent,'1');
 click('#rec-opponent-goal');await tick();assert.equal(formal.events.at(-1).pointSeq,current);
 assert.equal($('#stats-score-b').textContent,'2');assert($('#rec-opponent-goal').disabled);
 click('#rec-point');assert.equal($('#point-offense').getAttribute('aria-pressed'),'true');click('#point-cancel');
 click('#rec-undo');await tick();assert.equal($('#stats-score-b').textContent,'1');assert(!$('#rec-opponent-goal').disabled);
 click('#stats-game-close');
 assert.equal(win.scrollY,620,'return to the same position in a long list');
 click('[data-training-card]');click('#training-drill-add');
 assert($('#drill-picker-dialog').open);assert.equal($('#drill-picker-dialog .stats-players-content'),null,'picker does not inherit roster modal widths');
 const longRow=$('[data-drill-pick="long"]').closest('.drill-picker-item');assert.equal(longRow.querySelector('.drill-picker-copy strong').textContent,catalog[1].name);assert(longRow.querySelector('button'),'add stays in its own grid column');
 click('[data-drill-pick="long"]');await tick();assert(!$('#drill-picker-dialog').open);assert($('#training-drills').textContent.includes(catalog[1].name));
 click('#training-drills [data-team-drill]');assert(!$('#training-page').hidden,'opening a Drill preserves the parent training for phone Back');
 click('#training-drill-add');assert.equal($('[data-drill-pick="long"]'),null,'already added Drills are filtered out');click('#drill-picker-close');
 click('#training-tab-games');$('#training-body').scrollTop=340;click('#training-games [data-stats-game]');
 assert.equal($('#stats-game-page').tagName,'SECTION');assert($('#training-page').hidden);
 assert.equal(win.location.hash,'#team/games/practice');
 assert($('#rec-opponent-goal').hidden);assert($('#stats-guest-open').hidden);assert(!$('[data-stats-chip="-1"]'));
 assert(!$('#stats-game-sub').textContent.includes('外部'));assert(!$('#stats-score-b-box').hidden);assert.equal($('#stats-score-label').textContent,'A 队');assert(!$('#rec-pass'));assert($('#rec-goal').disabled);
 click('#stats-game-date-edit');assert($('#stats-opponent-field').hidden);assert($('#stats-game-opponent').disabled);$('#stats-new-game-dialog').close();
 click('#rec-point');assert($('#stats-recorder').classList.contains('scrimmage-setting'));assert($('#point-confirm').disabled);
 click('[data-stats-chip="1"]');click('[data-stats-chip="2"]');click('[data-pick-side="b"]');click('[data-stats-chip="3"]');click('[data-stats-chip="4"]');assert(!$('#point-confirm').disabled);
 click('[data-stats-chip="1"]');assert($('[data-stats-chip="1"]').classList.contains('side-b'),'assigning an A player to B transfers them');
 click('[data-stats-chip="1"]');click('[data-pick-side="a"]');click('[data-stats-chip="1"]');
 click('[data-pick-side="b"]');for(let i=5;i<=9;i++)click('[data-stats-chip="'+i+'"]');click('[data-stats-chip="10"]');assert(!$('[data-stats-chip="10"]').classList.contains('side-b'),'the UI caps each side at seven');
 for(let i=5;i<=9;i++)click('[data-stats-chip="'+i+'"]');
 click('#point-defense');click('#point-confirm');await tick();
 assert.deepEqual(calls.at(-1).body.sides,{a:[2,1],b:[3,4],offense:'b'});assert.equal($('#stats-chips').querySelectorAll('button').length,4);assert($('#stats-show-all').hidden);
 click('[data-stats-chip="1"]');click('[data-stats-chip="3"]');assert(!$('#rec-drop').hidden,'cross-team selection replaces the first player');
 click('[data-stats-chip="4"]');click('#rec-goal');await tick();assert.equal($('#stats-score-b').textContent,'1');assert.equal($('#stats-score-us').textContent,'0');assert($('#rec-goal').disabled);assert(!$('#rec-undo').disabled,'a scored point can still be undone');
 click('#rec-undo');await tick();assert.equal($('#stats-score-b').textContent,'0');
 click('[data-stats-chip="1"]');click('#rec-drop');await tick();
 assert.deepEqual([game.events.at(-1).from,game.events.at(-1).to,game.events.at(-1).fault],[null,1,'receiver']);
 click('[data-stats-chip="1"]');click('[data-stats-chip="2"]');click('#rec-turn');await tick();
 assert.equal(game.events.at(-1).fault,'both');assert($('#stats-boxscore [data-stat=turnovers]'));
 click('[data-stats-chip="3"]');click('#rec-defense');await tick();click('[data-stats-chip="3"]');click('[data-stats-chip="4"]');click('#rec-goal');await tick();
 click('#rec-point');assert.equal($('#point-offense').getAttribute('aria-pressed'),'true','after B scores A receives next');assert($('[data-pick-side="a"]').textContent.includes('2/7'),'the previous lineup is retained');
 click('#point-confirm');await tick();click('[data-stats-chip="1"]');click('[data-stats-chip="2"]');click('#rec-goal');await tick();assert.equal($('#stats-score-us').textContent,'1');assert.equal($('#stats-score-b').textContent,'1');
 click('#stats-tab-log');assert($('#stats-event-log').textContent.includes('B 队得分'));assert($('#stats-event-log').textContent.includes('A 队得分'));assert(!$('#stats-event-log').textContent.includes('我方得分'));
 for(const code of ['T','D','A','G']){
  for(const area of ['summary','.stats-point-body'])assert.equal($('#stats-event-log '+area+' .tag-'+code).textContent,code);
 }
 click('#stats-new-game');assert(!$('#stats-opponent-field').hidden,'formal matches retain the opponent input');assert(!$('#stats-game-opponent').disabled);$('#stats-new-game-dialog').close();
 click('#stats-game-close');assert.equal($('#training-body').scrollTop,340);
 click('#training-game-add');assert($('#stats-opponent-field').hidden,'new scrimmages have no opponent field');
 assert.equal($('#stats-game-date').value,'2026-10-29');
 $('#stats-new-game-dialog').close();
 cx.browserHistory('replaceState',null,'','#team/games/practice/log');
 cx.stats.navigate(win.location.hash);
 assert(!$('#stats-pane-log').hidden);
 click('#stats-game-close');
 assert(!$('#training-pane-games').hidden,'a direct link returns to the parent training');
 assert(!$('#training-page').hidden);
 console.log('PASS: long-name Drill selection and adding, mobile A/B setup, transfer and seven-player cap, per-point offense, score and undo, lineup reuse, same-team recording, two-side logs and formal-match isolation.');
})().then(verifyLinePools).catch(e=>{console.error(e);process.exitCode=1;});

async function verifyLinePools(){
 $('#stats-new-game-dialog').close();
 click('#stats-new-game');
 const submit=()=>$('#stats-new-game-form').onsubmit({preventDefault(){}});
 const pick=(id,side)=>click('[data-line-member="'+id+'"][data-line-side="'+side+'"]');
 const chip=id=>'[data-stats-chip="'+id+'"]';
 $('#stats-game-name').value='交流赛';$('#stats-game-date').value='2026-12-19';
 const before=calls.length;await submit();
 assert.equal(calls.length,before,'step one does not create a partial game');
 assert(!$('#game-line-fields').hidden);
 const columns=()=>[...doc.querySelectorAll('.line-row:first-child [data-line-side]')].map(b=>b.dataset.lineSide);
 assert.deepEqual(columns(),['offense','defense']);
 assert($('#line-third').hidden);assert(!$('.line-columns button'));
 click('#line-add-third');assert(!$('#line-third').hidden);pick(4,'third');
 assert.deepEqual(columns(),['offense','defense','third']);
 click('#line-add-third');assert.deepEqual(columns(),['offense','defense']);
 click('#line-add-third');assert.equal($('#line-count-c').textContent,'1','undoing removal keeps the draft');
 pick(1,'offense');pick(2,'defense');pick(2,'offense');
 click('#line-guest-toggle');$('#line-guest-name').value='外援一';$('#line-guest-number').value='0';
 click('#line-guest-add');pick('new-1','offense');
 click('#line-guest-toggle');$('#line-guest-name').value='移除';click('#line-guest-add');
 pick('new-2','defense');click('[data-line-remove="new-2"]');
 $('#line-search').value='#16';$('#line-search').oninput();
 assert.equal(doc.querySelectorAll('.line-row').length,1);
 click('#game-form-previous');assert.equal($('#stats-game-name').value,'交流赛');
 await submit();await submit();await tick();
 const creation=calls.find(c=>c.path==='stats/games'&&c.method==='POST').body;
 assert.deepEqual(creation.lines,{offense:[1,2],defense:[2],third:[4]});
 assert.deepEqual(creation.newGuests,[{name:'外援一',number:0,lines:['offense']}]);
 assert($(chip(1))&&$(chip(-10))&&!$(chip(3)));
 click(chip(1));click('#point-defense');
 assert.equal($(chip(1)).getAttribute('aria-pressed'),'true','D start does not change A Line');
 click('[data-pool="c"]');assert($(chip(4))&&!$(chip(1)));
 click('[data-pool="b"]');
 assert(!$(chip(1))&&$(chip(2))&&!$(chip(-10)));
 click('#point-offense');click('[data-pool="a"]');assert.equal($(chip(1)).getAttribute('aria-pressed'),'true');
 click('#stats-show-all');click(chip(3));click('#stats-show-all');
 assert.equal($(chip(3)).getAttribute('aria-pressed'),'true','supplements remain visible');
 click(chip(-10));click('#point-defense');click('#point-confirm');await tick();
 assert.equal(calls.at(-1).body.pool,'a');assert.equal(calls.at(-1).body.start,'defense');
 assert.deepEqual(calls.find(c=>c.path==='stats/games/pools/events').body.line,[1,3,-10]);
 click(chip(1));click(chip(3));click(chip(-10));
 assert($('#rec-turn').hidden);click('#rec-goal');await tick();
 assert.equal(calls.at(-1).body.secondary,-10);
 assert($('#stats-event-log').textContent.includes('SA 外援'));
 assert.deepEqual([...$('#stats-event-log').querySelectorAll('#stats-event-log summary .play-tag')].map(e=>e.textContent),['SA','A','G']);
 click('#rec-edit-point');click('#point-offense');
 assert.equal($(chip(3)).getAttribute('aria-pressed'),'true','editing an existing point keeps its lineup');
 click('#point-cancel');click('#stats-new-game');
 $('#stats-game-date').value='2026-12-20';await submit();
 assert.deepEqual(columns(),['offense','defense'],'the next game must never inherit C Line');
 assert($('#line-third').hidden);
 pick(1,'offense');await submit();await tick();
 assert.deepEqual(calls.filter(c=>c.path==='stats/games'&&c.method==='POST').at(-1).body.lines,{offense:[1],defense:[]});
 assert($('[data-pool="b"]')&&!$('[data-pool="c"]'),'a blank B is available, C must be requested');
 console.log('PASS: pregame A/B/C pools, independent O/D, explicit SA and shared T, temporary players, return to step one, cross-line picks and per-point edits.');
}
