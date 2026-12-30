// Optional component tests: npm install --prefix /tmp/frisbee-discussion-dom linkedom
// NODE_PATH=/tmp/frisbee-discussion-dom/node_modules node scripts/verify-discussion-dom.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const {document,window}=parseHTML('<html><body><div id="test-discussion"></div></body></html>');
window.HTMLElement.prototype.scrollIntoView=function(){};window.HTMLElement.prototype.focus=function(){};
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.getAttribute('value')||this.querySelector('option')?.getAttribute('value')||'';},set(value){for(const option of this.querySelectorAll('option')){if(option.getAttribute('value')===value)option.setAttribute('selected','');else option.removeAttribute('selected');}}});
const context={document,URLSearchParams,Intl,Date,console};context.setTimeout=()=>0;context.clearTimeout=()=>{};vm.createContext(context);
vm.runInContext(fs.readFileSync('dist/lite-markdown.js','utf8')+'\n'+fs.readFileSync('dist/markdown-editor.js','utf8')+'\n'+fs.readFileSync('dist/bili-video.js','utf8')+'\n'+fs.readFileSync('dist/discussion-text.js','utf8')+'\n'+fs.readFileSync('dist/review-sync/reminders.js','utf8')+'\n'+fs.readFileSync('dist/video-review.js','utf8')+'\n'+fs.readFileSync('dist/reactions.js','utf8')+'\n'+fs.readFileSync('dist/discussion.js','utf8')+'\nglobalThis.discussion=TeamDiscussion;',context);
const host=document.querySelector('#test-discussion'),$=s=>host.querySelector(s),clone=x=>JSON.parse(JSON.stringify(x));
let me={id:1},admin=true,loginCount=0,nextId=3;
const stamp=Date.now();
const video={id:'game-a',name:'训练赛',video:'https://www.bilibili.com/video/BV1B7411m7LV',videoMeta:{key:'BV1B7411m7LV',page:1}};
let data={id:'training-a',games:[video],comments:[{id:1,parentId:null,player:2,name:'另一名队员',number:2,text:'<img src=x onerror=alert(1)>切入时机',avatar:'api/stats/avatars/2/'+('a'.repeat(64)),created:stamp,at:stamp,deleted:false,video:{gameId:'game-a',key:'BV1B7411m7LV',seconds:85,page:1,available:true,name:'训练赛'}},{id:2,parentId:1,player:1,name:'我',number:1,text:'历史回复',avatar:'',created:stamp,at:stamp,deleted:false,video:null}]};
const calls=[],toasts=[];
let ui;
async function api(path,options){calls.push([path,options]);const body=options.body?JSON.parse(options.body):{};const id=Number(path.split('/').at(-1));
 if(options.method==='POST'){data.comments.push({id:nextId++,parentId:body.parentId,player:1,name:'我',number:1,text:body.text,created:stamp,at:stamp,deleted:false,video:null,videoRefs:(body.videoRefs||[]).map(r=>({...r,available:true,name:'训练赛'}))});}
 else if(options.method==='DELETE'){const c=data.comments.find(c=>c.id===id);c.deleted=true;c.saved=c.text;c.text='';}
 else if(body.restore){const c=data.comments.find(c=>c.id===id);c.deleted=false;c.text=c.saved;}
 else{const c=data.comments.find(c=>c.id===id);c.text=body.text;c.video=null;c.videoRefs=(body.videoRefs||[]).map(r=>({...r,available:true,name:'训练赛'}));}
 return {comments:clone(data.comments)};
}
ui=context.discussion.init({getMe:()=>me,canEdit:()=>admin,login:()=>loginCount++,toast:t=>toasts.push(t),api,refresh:async()=>{data=clone(data);ui.render(host,'trainings',data,true);}});
(async()=>{
 ui.render(host,'trainings',data,true);
 assert.equal($('iframe').src.includes('player.bilibili.com'),true);assert.equal($('.discussion-heading'),null);assert.equal($('.discussion-hint'),null);
 const children=[...host.children];assert(children.indexOf($('[data-d="feed"]'))<children.indexOf($('[data-d="form"]')),'composer stays outside and after the scrolling feed');assert.equal($('[data-d="list"]').parentElement,$('[data-d="feed"]'));assert.equal($('[data-d="text"]').closest('.discussion-compose-row'),$('[data-d="submit"]').closest('.discussion-compose-row'));assert.equal($('[data-d="attach"]').closest('.discussion-compose-row'),$('[data-d="submit"]').closest('.discussion-compose-row'));assert.equal($('[data-d="form"]').lastElementChild,$('.discussion-compose-row'),'time fields expand above the bottom input row');
 const text=$('[data-d="text"]');assert.equal(text.getAttribute('rows'),'1');
 Object.defineProperty(text,'scrollHeight',{configurable:true,get:()=>20+24*Math.max(1,text.value.split('\n').length)});
 text.value='一行';text.oninput();assert.equal(text.style.height,'46px');
 text.value='第一行\n第二行\n第三行';text.oninput();assert.equal(text.style.height,'94px');
 text.value='一\n二\n三\n四\n五\n六';text.oninput();assert.equal(text.style.height,'118px');assert.equal(text.style.overflowY,'auto');
 text.value='';text.oninput();assert.equal(text.style.height,'46px');assert.equal(text.style.overflowY,'hidden');
 assert($('[data-d="submit"] svg'));assert.equal($('[data-d="submit"]').getAttribute('aria-label'),'发送评论');
 assert(!$('[data-d="attach"]').hidden);$('[data-d="attach"]').onclick();assert.equal($('[data-d="attach"]').getAttribute('aria-expanded'),'true');assert(!$('[data-d="time-fields"]').hidden);
 $('[data-d="attach"]').onclick();assert.equal($('[data-d="attach"]').getAttribute('aria-pressed'),'false');assert($('[data-d="time-fields"]').hidden);
 assert.equal($('[data-message="1"] .discussion-avatar img').getAttribute('src'),data.comments[0].avatar);
 assert.equal($('[data-message="1"] .discussion-message-main p').textContent,data.comments[0].text+' 1:25');
 assert.equal($('[data-message="1"] .discussion-message-main p img'),null,'comment HTML must remain text');
 $('[data-d="feed"]').scrollTop=123;const frame=$('iframe');$('[data-d="text"]').value='尚未发出的观察';ui.render(host,'trainings',clone(data),true);
 assert.equal($('iframe'),frame,'polling must not reset the player');assert.equal($('[data-d="feed"]').scrollTop,123,'polling preserves the scrolling feed');assert.equal($('[data-d="text"]').value,'尚未发出的观察');
 await host.onclick({target:$('[data-action="reply"][data-comment="1"]')});
 assert.equal($('[data-d="reply-note"]').textContent,'回复 另一名队员 的评论');
 $('[data-d="text"]').value='补充：接盘前先观察。';$('[data-d="attach"]').onclick();
 $('[data-d="time"]').value='1:25';await $('[data-d="form"]').onsubmit({preventDefault(){}});
 const posted=JSON.parse(calls.at(-1)[1].body);assert.equal(posted.parentId,1);assert.equal(posted.videoRefs[0].seconds,85);assert.equal(data.comments.length,3);assert.equal($('[data-d="text"]').value,'');assert.equal($('[data-d="text"]').style.height,'46px');assert($('[data-d="submit"] svg'));assert.equal($('[data-d="attach"]').getAttribute('aria-expanded'),'false');
 await host.onclick({target:$('[data-action="seek"][data-comment="1"]')});
 assert.equal(new URL($('iframe').src).searchParams.get('t'),'85');const firstSeek=$('iframe');
 await host.onclick({target:$('[data-action="seek"][data-comment="1"]')});assert.notEqual($('iframe'),firstSeek,'clicking the same time point must seek again');
 data.comments[0].video.seconds=0;ui.render(host,'trainings',data,true);await host.onclick({target:$('[data-action="seek"][data-comment="1"]')});assert.equal(new URL($('iframe').src).searchParams.get('t'),'0');assert.equal(new URL($('iframe').src).searchParams.get('autoplay'),'0');
 await host.onclick({target:$('[data-action="edit"][data-comment="2"]')});$('[data-d="text"]').value='修订后的补充';await $('[data-d="form"]').onsubmit({preventDefault(){}});
 assert.equal(data.comments.find(c=>c.id===2).text,'修订后的补充');
 await host.onclick({target:$('[data-action="delete"][data-comment="2"]')});await host.onclick({target:$('[data-action="delete"][data-comment="2"]')});assert(data.comments.find(c=>c.id===2).deleted);
 assert(!$('[data-message="2"]'));assert(!$('[data-action="restore"]'));assert(!$('.discussion-reply-group'),'deleted replies do not count towards the fold threshold');
 ui.stop(host);assert.equal($('iframe'),null,'closing a view stops embedded playback');
 me=null;ui.render(host,'trainings',data,true);assert($('[data-d="form"]').hidden);assert(!$('[data-action="login"]').hidden);
 await host.onclick({target:$('[data-action="reply"][data-comment="1"]')});assert.equal(loginCount,1);
 me={id:1};ui.render(host,'trainings',{id:'other-training',games:[],comments:[]},true);assert($('[data-d="attach"]').hidden,'no video means no timestamp button');assert($('.discussion-media').hidden,'no video leaves no empty media explanation');$('[data-d="text"]').value='新训练的评论';const before=calls.length;await $('[data-d="form"]').onsubmit({preventDefault(){}});assert.equal(calls.length,before+1,'changing context must replace old event handlers');
 console.log('PASS: bottom composer outside the feed, same-row input/send with a dedicated tools group, one-to-four-line sizing, icon controls, discussion DOM, XSS-safe text, avatars, reply/timestamp publish, editing, hidden deleted replies, player persistence, repeated seeking, guest login and context isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Load the actual team modules against index.html to catch removed-ID/startup regressions.
async function verifyStartup(){
 const dom=parseHTML(fs.readFileSync('dist/index.html','utf8')),doc=dom.document,win=dom.window;
 win.HTMLElement.prototype.getBoundingClientRect=function(){return{top:0,bottom:60,left:0,right:390,width:390,height:60};};
 win.HTMLElement.prototype.scrollTo=function(){};win.HTMLElement.prototype.showModal=function(){this.open=true;};win.HTMLElement.prototype.close=function(){this.open=false;this.dispatchEvent(new win.Event('close'));};
 doc.body.classList.add('stats-mode');
 win.history={replaceState(){}};
 const size={matches:true,addEventListener(type,fn){this.onchange=fn;}};
 win.matchMedia=q=>q==='(max-width:600px)'?size:{matches:false};
 const g={id:'fixture-game',name:'训练赛',status:'finished',created:stamp,heldOn:'2026-10-28',events:[],comments:clone(data.comments),video:video.video,videoMeta:video.videoMeta};
 const t={id:'fixture-training',name:'训练',status:'completed',created:stamp,heldOn:'2026-10-28',games:[g],comments:clone(data.comments),warmup:'热身',attendees:[1],drills:[]};
 const state={players:[{id:1,number:1,name:'测试队员',gender:'male',avatar:'',loginReady:true}],games:[],trainings:[t],me:{id:1,name:'测试队员',number:1},revision:1};
 const errors=[];let poll;let inboxRows=[];let signedOut=false,editor=false;
 const cx={document:doc,window:win,URLSearchParams,Intl,Date,console,setInterval:fn=>{poll=fn;return 0;},parseFloat,getComputedStyle:()=>({columnGap:'12px'}),MobileUI:{isPhone:()=>false,afterDialogClose:fn=>fn()},bindTap:(el,fn)=>el.onclick=fn};
 require('./team-page-history.cjs')(cx);
 cx.setTimeout=()=>0;cx.clearTimeout=()=>{};vm.createContext(cx);vm.runInContext(fs.readFileSync('dist/lite-markdown.js','utf8')+'\n'+fs.readFileSync('dist/markdown-editor.js','utf8')+'\n'+['bili-video.js','discussion-text.js','review-sync/reminders.js','video-review.js','reactions.js','discussion.js','drill-journal.js','team-metrics.js','participation-calendar.js','team-hub.js','team-messages.js','reflections.js','stats.js'].map(name=>fs.readFileSync('dist/'+name,'utf8')).join('\n')+'\nglobalThis.stats=StatsUI;',cx);
 cx.stats.init({api:async(path,options)=>{
  if(path==='stats/logout'){signedOut=true;return{me:null};}
  if(signedOut)throw new Error('offline after logout');
  if(path.startsWith('stats/notifications?'))return{messages:clone(inboxRows),summary:clone(state.notifications),nextOffset:null};if(path==='stats/notifications/read'){const body=JSON.parse(options.body);inboxRows.forEach(m=>{if(body.all||m.id===body.id||m.gameId===body.gameId||(!m.gameId&&m.trainingId===body.trainingId))m.unread=false;});const summary={unread:0,trainings:{},games:{},trainingComments:{}};for(const m of inboxRows.filter(m=>m.unread)){summary.unread++;if(m.trainingId)summary.trainings[m.trainingId]=(summary.trainings[m.trainingId]||0)+1;if(m.gameId)summary.games[m.gameId]=(summary.games[m.gameId]||0)+1;else if(m.trainingId)summary.trainingComments[m.trainingId]=(summary.trainingComments[m.trainingId]||0)+1;}state.notifications=summary;return{summary:clone(summary)};}return clone(state);},toast:e=>errors.push(e),canEdit:()=>editor,toggleEdit(){editor=!editor;cx.stats.syncHeader();},openTeam(){},requestEdit:fn=>fn?.(),getDrills:()=>[]});
 await new Promise(setImmediate);
 const adminSwitch=doc.querySelector('#member-admin .account-admin'),tools=doc.querySelector('#admin-tools');
 assert.deepEqual([...doc.querySelectorAll('.header-actions button')].map(el=>el.id), ['stats-login']);
 assert.deepEqual([...doc.querySelectorAll('.search button')].map(el=>el.id), ['search-clear','new-btn','ai-rules-btn']);
 assert.equal(doc.querySelector('#ai-rules-btn').getAttribute('aria-controls'),'ai-chat-dialog');
 assert(doc.querySelector('#stats-login .guest-avatar').hidden);
 assert(doc.querySelector('#login-guest').hidden);
 assert.equal(doc.querySelector('#stats-login').getAttribute('aria-label'),'我的账号，测试队员');
 assert(doc.querySelector('#team-identity .team-avatar'));
 assert.equal(doc.querySelector('#access-btn,#stats-unlock,.topbar .more-menu,#help-btn,#ai-new-btn'),null);
 assert(doc.querySelector('#ai-create-btn'),'AI creation remains in the new tactic flow');
 assert.deepEqual([...tools.querySelectorAll('button')].map(el=>el.id),['speed-btn','export-btn','import-btn']);
 function checkTools(enabled){
  assert.equal(adminSwitch.getAttribute('aria-checked'),String(enabled));
  assert.equal(tools.hidden,!enabled);
  assert.equal(doc.querySelector('#ai-chat-speed').hidden,!enabled);
  assert.equal(doc.querySelector('#stats-login').classList.contains('is-admin'),enabled);
 }
 checkTools(false);
 await adminSwitch.onclick({currentTarget:adminSwitch});checkTools(true);
 await adminSwitch.onclick({currentTarget:adminSwitch});checkTools(false);
 editor=true;cx.stats.syncHeader();checkTools(true);
 cx.stats.render();
 assert.equal(doc.querySelector('#stats-meta').textContent.includes('测试'),false);
 assert.equal(doc.querySelector('#trainings-list [data-training-card]')?.textContent.includes('训练'),true,'stats must initialize against real HTML IDs');
 doc.querySelector('#trainings-list [data-training-card]').click();
 const account=doc.querySelector('#training-page .stats-game-head-actions #stats-login');
 assert(account,'mobile detail keeps the same account control');
 size.matches=false;size.onchange();
 assert.equal(doc.querySelector('.topbar .header-actions').lastElementChild,account);
 size.matches=true;size.onchange();
 assert.equal(doc.querySelector('#training-page .stats-game-head-actions').lastElementChild,account);
 size.matches=false;size.onchange(); // Resume the desktop playback scenario.
 assert(doc.querySelector('#training-tab-comments').classList.contains('has-unread'),'training discussion tab advertises unseen comments');
 doc.querySelector('#training-tab-comments').click();
 assert(!doc.querySelector('#training-tab-comments').classList.contains('has-unread'),'entering discussion clears its dot');
 assert.equal(doc.querySelector('#training-page').hidden,false);
 assert(doc.querySelector('#training-discussion iframe'));
 assert(!doc.querySelector('#training-discussion .discussion-attach').hidden);
 assert(doc.querySelector('#team-overview').hidden);
 assert.equal(doc.querySelector('#training-page').tagName,'SECTION');
 assert.equal(win.location.hash,'#team/trainings/fixture-training/comments');
 assert(doc.querySelector('#training-discussion [data-d="text"]'));
 assert(!doc.querySelector('#training-discussion [data-d="form"]').hidden);
 doc.querySelector('#training-tab-games').click();
 assert.equal(doc.querySelector('#training-discussion iframe'),null);
 doc.querySelector('#training-games [data-stats-game]').click();
 assert(!doc.querySelector('#stats-tab-comments').classList.contains('has-unread'),'reading the shared discussion clears the same match messages');
 doc.querySelector('#stats-game-video-link').click();
 assert(!doc.querySelector('#stats-tab-comments').classList.contains('has-unread'));
 assert(doc.querySelector('#game-discussion iframe'));
 assert.equal(doc.querySelector('#game-discussion .discussion-video-editor'),null);
 doc.querySelector('#stats-game-close').click();
 assert.equal(doc.querySelector('#game-discussion iframe'),null);
 assert.equal(win.location.hash,'#team/trainings/fixture-training/games');
 doc.querySelector('#training-close').click();
 assert.equal(doc.querySelector('#training-discussion iframe'),null);
 state.players[0].joinedOn='2026-10-29';state.players.push({id:2,name:'晚添加的队员',number:2,gender:'female',avatar:'',joinedOn:'2026-10-28'});
 state.me.joinedOn='2026-10-29';state.trainings=[{...t,id:'before-join',heldOn:'2026-10-22',attendees:[1,2]},{...t,id:'after-join',heldOn:'2026-10-29',attendees:[1]}];state.revision++;
 poll();await new Promise(setImmediate);
 const averageRows=[...doc.querySelectorAll('#stats-averages tbody tr')];
 assert.equal(averageRows.find(r=>r.textContent.includes('测试队员')).lastElementChild.textContent,'100%2/2');
 assert.equal(averageRows.find(r=>r.textContent.includes('晚添加的队员')).lastElementChild.textContent,'50%1/2');
 assert(doc.querySelector('#team-roster-grid').textContent.includes('训练 2/2'));
 assert(doc.querySelector('#team-dashboard').textContent.includes('出勤 2 / 2 次'));
 assert.equal(doc.querySelectorAll('[data-dial]').length,2);
 assert.deepEqual([...doc.querySelectorAll('.member-home .home-figures .play-tag')].map(el=>el.textContent),['G','A','SA','D','T']);
 assert.deepEqual([...doc.querySelectorAll('.member-home .figure-label')].map(el=>el.textContent.trim()),['得分','助攻','二助','防守','失误']);
 assert(!doc.querySelector('[data-team-scope]'));
 doc.querySelector('[data-dial="training"]').click();assert(doc.querySelector('#participation-detail').open);
 assert.equal(doc.querySelectorAll('[data-history=training]').length,2);
 const calendar=doc.querySelector('#participation-detail'),cal=selector=>calendar.querySelector(selector);
 assert.equal(calendar.querySelectorAll('.cal-month').length,12);
 cal('[data-cal-date="2026-10-22"]').click();
 assert.equal(calendar.querySelectorAll('[data-history=training]').length,1);
 assert.equal(cal('[data-history=training]').dataset.entry,'before-join');
 cal('[data-cal-reset]').click();
 assert.equal(calendar.querySelectorAll('[data-history=training]').length,2);
 cal('[data-cal-mode=all]').click();
 state.games=['finished','finished','live','live'].map((status,i)=>({...g,id:'multi-'+i,heldOn:'2026-10-29',
  trainingId:null,status,name:'比赛 <b>名称</b>',events:[{kind:'point',line:[i===1?2:1]}]}));
 state.revision++;poll();await new Promise(setImmediate);
 cal('[data-cal-mode=game]').click();
 const day=cal('[data-cal-date="2026-10-29"]');
 assert.equal(day.querySelectorAll('i').length,3);
 day.click();
 assert.equal(calendar.querySelectorAll('[data-history=game]').length,4);
 assert(cal('[data-history=game]').textContent.includes('<b>名称</b>'));
 assert.equal(cal('.activity-entry b b'),null);
 cal('[data-cal-mode=all]').click();cal('[data-cal-date="2026-10"]').click();
 assert.equal(calendar.querySelectorAll('[data-history]').length,6);
 calendar.close();assert(!calendar.classList.contains('calendar-open'));
 assert.equal(cal('[data-history]'),null);
 // Only G and A have percentile data. Missing axes must not be plotted as zero.
 const oldEvents=Array.from({length:10},(_,i)=>[
  {kind:'point',seq:2*i+1,line:[1,2,3],start:'offense'},
  {kind:'goal',seq:2*i+2,from:2,to:1}
 ]).flat();
 state.games=[{...g,id:'historical',trainingId:null,events:oldEvents}];state.revision++;
 poll();await new Promise(setImmediate);
 const profile=doc.querySelector('.member-home .profile-block');
 assert(profile.textContent.includes('有效 10 分'));
 assert.equal(profile.querySelectorAll('.profile-dot').length,2);
 assert.equal(profile.querySelector('polygon.profile-shape'),null);
 assert.equal(profile.querySelectorAll('.rank-track').length,2);
 assert.deepEqual([...profile.querySelectorAll('.profile-values b')].map(el=>el.textContent),['10.0','0.0','—','—','—']);
 assert.doesNotMatch(profile.innerHTML,/Pnull|NaN|undefined/);
 profile.querySelector('.open-plot').click();
 assert(calendar.open&&!calendar.classList.contains('calendar-open'));
 assert(cal('.profile-values')&&cal('#participation-body').textContent.includes('T 越少'));
 assert.equal(calendar.querySelectorAll('.profile-dot').length,2);
 calendar.close();
 // Only missing entries appear, with internal scroll retained on refresh.
 win.HTMLElement.prototype.getBoundingClientRect=function(){const i=this.parentElement?.dataset.teamFeed?[...this.parentElement.children].indexOf(this):0;return{top:i*60,bottom:(i+1)*60,left:0,right:390,width:390,height:60};};
 state.me.joinedOn=null;state.players[0].joinedOn=null;state.games=[];state.trainings=Array.from({length:8},(_,i)=>({...t,id:'past-'+i,name:'历史训练'+i,heldOn:'2026-10-'+String(i+1).padStart(2,'0'),attendees:[1],hasReflection:i<2,comments:i<2?[{id:800+i,player:1,text:'已写心得',deleted:false,parentId:null,created:stamp,at:stamp}]:[]}));state.revision++;
 poll();await new Promise(setImmediate);
 for(const list of doc.querySelectorAll('[data-team-feed]')){assert.equal(list.children.length,6);assert(!list.textContent.includes('历史训练1'));list.scrollTop=120;}
 poll();await new Promise(setImmediate);for(const list of doc.querySelectorAll('[data-team-feed]'))assert.equal(list.scrollTop,120,'polling preserves record-list scroll');
 // Inbox deep links land in either a formal match or the right training scrimmage.
 const author={player:2,name:'队友',number:2,created:stamp,at:stamp,parentId:null,deleted:false};
 const formal={...g,id:'formal-match',name:'正式比赛',trainingId:null,comments:[{...author,id:901,text:'@测试队员 正式比赛复盘',mentions:[{player:1,name:'测试队员',start:0,end:5}]}]};
 const scrim={...g,id:'training-match',name:'训练对抗',trainingId:'training-links',comments:[{...author,id:902,privateAudience:[1,2],text:'@测试队员 训练赛复盘',mentions:[{player:1,name:'测试队员',start:0,end:5}]}]};
 state.games=[formal];state.trainings=[{...t,id:'training-links',games:[scrim],comments:[]}];state.players[1].name='队友';state.notifications={unread:2,trainings:{'training-links':1},games:{'formal-match':1,'training-match':1},trainingComments:{}};state.revision++;
 inboxRows=[{id:501,trainingId:null,gameId:formal.id,gameName:formal.name,trainingName:null,commentId:901,name:'队友',text:formal.comments[0].text,heldOn:'2026-10-28',unread:true},{id:502,trainingId:'training-links',gameId:scrim.id,gameName:scrim.name,trainingName:'训练',commentId:902,name:'队友',text:scrim.comments[0].text,heldOn:'2026-10-28',unread:true}];
 poll();await new Promise(setImmediate);assert(doc.querySelector('[data-team-tab=games]').classList.contains('has-alert'));assert(doc.querySelector('[data-team-tab=trainings]').classList.contains('has-alert'));
 assert.equal(doc.querySelector('.notification-dot').textContent,'2');
 assert.equal(doc.querySelector('[data-team-tab=games]').dataset.unread,'2','both match types accessible in games');
 assert.equal(doc.querySelector('[data-team-tab=trainings]').dataset.unread,'1');
 assert.equal(doc.querySelector('#trainings-list .unread-count').textContent,'1');
 doc.querySelector('[data-match-type=practice]').click();
 assert(doc.querySelector('#stats-games [data-stats-game="training-match"]'));
 assert(!doc.querySelector('#stats-games [data-stats-game="formal-match"]'));
 doc.querySelector('[data-match-type=formal]').click();
 assert(doc.querySelector('#stats-games [data-stats-game="formal-match"]'));
 doc.querySelector('#team-password-form').reset=()=>{};
 doc.querySelector('#stats-login').click();
 assert(doc.querySelector('#team-profile-dialog').open);
 doc.querySelector('#team-notifications').click();await new Promise(setImmediate);
 assert(!doc.querySelector('#team-profile-dialog').open);
 await doc.querySelector('[data-messages-list]').onclick({target:doc.querySelector('[data-message-open="501"]')});await new Promise(setImmediate);
 assert(!doc.querySelector('#stats-game-page').hidden);assert(doc.querySelector('#training-page').hidden);assert(doc.querySelector('#game-discussion [data-message="901"]'));
 const input=doc.querySelector('#game-discussion [data-d="text"]');input.value='@#2';input.selectionStart=input.selectionEnd=3;input.oninput();assert(!doc.querySelector('#game-discussion [data-d="mention-picker"]').hidden);assert(doc.querySelector('#game-discussion [data-mention-person="2"]'));assert.equal(doc.querySelector('#game-discussion [data-d="mention-search"]'),null);
 doc.querySelector('#stats-game-close').click();assert(!doc.querySelector('#team-notifications-page').hidden);assert.equal(doc.querySelector('[data-team-tab=games]').dataset.unread,'1');assert(doc.querySelector('[data-team-tab=trainings]').classList.contains('has-alert'),'formal reading does not clear training alerts');
 await new Promise(setImmediate); // The inbox fetches a fresh page before showing any previews.
 assert.equal(doc.querySelector('.notification-dot').textContent,'1');
 await doc.querySelector('[data-messages-list]').onclick({target:doc.querySelector('[data-message-open="502"]')});await new Promise(setImmediate);
 assert(doc.querySelector('#training-page').hidden);assert(doc.querySelector('#team-notifications-page').hidden);assert(!doc.querySelector('#stats-game-page').hidden);assert(doc.querySelector('#game-discussion [data-message="902"]'));assert.equal(doc.querySelector('#stats-game-close').getAttribute('aria-label'),'返回训练赛');
 const gameInput=doc.querySelector('#game-discussion [data-d="text"]');gameInput.value='＠队';gameInput.selectionStart=gameInput.selectionEnd=2;gameInput.oninput();assert(!doc.querySelector('#game-discussion [data-d="mention-picker"]').hidden,'full-width @ also works in training scrimmage discussion');
 doc.querySelector('#stats-game-close').click();assert(!doc.querySelector('#training-page').hidden);assert.equal(doc.querySelector('#training-body').dataset.trainingView,'games');assert(!doc.querySelector('#training-tab-games').classList.contains('has-unread'));assert(!doc.querySelector('#training-tab-comments').classList.contains('has-unread'),'scrimmage mention is not incorrectly shown as a training-comment alert');doc.querySelector('#training-close').click();assert(!doc.querySelector('#team-notifications-page').hidden);
 assert(doc.querySelector('#game-discussion .discussion-private'),'authorized member sees the privacy badge');
 doc.querySelector('#team-password-form').reset=()=>{}; // linkedom omits the native form method.
 doc.querySelector('#stats-logout').click();await new Promise(setImmediate);
 assert(signedOut);assert.equal(errors.pop(),'已退出登录。');
 assert(!doc.querySelector('.member-home'));assert(doc.querySelector('.public-impact'));
 const guestButton=doc.querySelector('#stats-login');
 assert(!guestButton.querySelector('.guest-avatar').hidden);
 assert.equal(guestButton.querySelector('.guest-avatar').getAttribute('src'),'guest-ultraman.svg');
 assert.equal(guestButton.getAttribute('aria-label'),'小奥特曼，队员登录');
 assert.equal(guestButton.getAttribute('aria-controls'),'stats-login-dialog');
 assert(guestButton.querySelector('.notification-dot').hidden);
 assert.equal(doc.querySelector('#team-identity').textContent,'');
 assert(!doc.querySelector('#login-guest').hidden);
 assert.equal(doc.querySelector('#guest-name').textContent,'小奥特曼');
 assert(!doc.body.textContent.includes('@测试队员 训练赛复盘'),'logout clears private messages from closed dialogs and inbox even if the next fetch fails');
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: actual StatsUI/TeamHub startup, formal/scrimmage mention deep links and independent read dots, five-row dashboard viewports with scroll preservation, player cleanup and backfilled attendance.');
}
verifyStartup().catch(error=>{console.error(error);process.exitCode=1;});

// A delayed submission must not clear a different training's composer or replace its thread.
async function verifyPendingNavigation(){
 const iso=document.createElement('div');iso.id='pending-navigation';document.body.append(iso);
 const a={id:'slow-a',games:[],comments:[]};
 const b={id:'visible-b',games:[],comments:[{id:200,parentId:null,player:2,name:'B 队员',number:2,text:'B 训练的讨论',created:stamp,at:stamp,video:null}]};
 let shown=a,release;
 let pendingUI;
 pendingUI=context.discussion.init({getMe:()=>({id:1}),canEdit:()=>false,toast(){},login(){},api:()=>new Promise(resolve=>release=resolve),refresh:async()=>pendingUI.render(iso,'trainings',shown,true)});
 pendingUI.render(iso,'trainings',shown,true);iso.querySelector('[data-d="text"]').value='A 的发言';
 const submission=iso.querySelector('[data-d="form"]').onsubmit({preventDefault(){}});
 shown=b;pendingUI.render(iso,'trainings',shown,true);iso.querySelector('[data-d="text"]').value='B 里还没发出的草稿';
 release({comments:[{id:100,parentId:null,player:1,name:'A 队员',number:1,text:'A 的发言',created:stamp,at:stamp,video:null}]});
 await submission;
 assert.equal(iso.querySelector('[data-d="text"]').value,'B 里还没发出的草稿');
 assert(iso.querySelector('[data-message="200"]'));assert.equal(iso.querySelector('[data-message="100"]'),null);
 console.log('PASS: a late submission response cannot overwrite another training discussion or clear its draft.');
}
verifyPendingNavigation().catch(error=>{console.error(error);process.exitCode=1;});

// Read cursors are scoped to viewer and context, durable per browser, and safe without storage.
function verifyUnread(){
 const dom=parseHTML('<html><body><button role="tab">训练讨论</button></body></html>'),doc=dom.document,tab=doc.querySelector('button');
 const saved=new Map();let reader={id:1},storageBlocked=false;
 const cx={document:doc,localStorage:{getItem(key){if(storageBlocked)throw Error('blocked');return saved.get(key)||null;},setItem(key,value){if(storageBlocked)throw Error('blocked');saved.set(key,value);}}};
 cx.setTimeout=()=>0;cx.clearTimeout=()=>{};vm.createContext(cx);vm.runInContext(fs.readFileSync('dist/lite-markdown.js','utf8')+'\n'+fs.readFileSync('dist/markdown-editor.js','utf8')+'\n'+fs.readFileSync('dist/discussion-text.js','utf8')+'\n'+fs.readFileSync('dist/review-sync/reminders.js','utf8')+'\n'+fs.readFileSync('dist/video-review.js','utf8')+'\n'+fs.readFileSync('dist/reactions.js','utf8')+'\n'+fs.readFileSync('dist/discussion.js','utf8')+'\nglobalThis.discussion=TeamDiscussion;',cx);
 let alerts={};const make=()=>cx.discussion.init({getMe:()=>reader,getSummary:()=>alerts}),has=()=>tab.classList.contains('has-unread');let ui=make();
 const entry={id:'read-training',comments:[{id:100,player:1,deleted:false}]};
 ui.syncUnread(tab,'trainings',entry,false);assert(!has(),'own messages do not trigger a dot');
 entry.comments.push({id:101,player:2,deleted:false});ui.syncUnread(tab,'trainings',entry,false);assert(has());assert(tab.getAttribute('aria-label').includes('未读'));
 ui.syncUnread(tab,'trainings',entry,true);assert(!has());assert.equal(saved.size,1);
 ui=make();ui.syncUnread(tab,'trainings',entry,false);assert(!has(),'read state survives component/page reload');
 entry.comments[1].at=Date.now();ui.syncUnread(tab,'trainings',entry,false);assert(!has(),'editing old comments does not create unread messages');
 entry.comments.push({id:102,parentId:101,player:2,deleted:false});
 alerts={commentIds:[101,102],trainingComments:{'read-training':2}};
 entry.comments.push({id:105,player:2,deleted:false});
 ui.syncUnread(tab,'trainings',entry,false);
 assert.equal(tab.dataset.unread,'3','includes an older mention and counts an unread reply only once');
 entry.comments.pop();alerts={};
 doc.hidden=true;ui.syncUnread(tab,'trainings',entry,true);assert(has(),'a background view must not mark new replies read');
 doc.hidden=false;ui.syncUnread(tab,'trainings',entry,false);assert(has(),'another tab leaves replies unread');
 ui.syncUnread(tab,'trainings',entry,true);assert(!has());
 entry.comments.push({id:103,player:2,deleted:true});ui.syncUnread(tab,'trainings',entry,false);assert(!has(),'deleted comments are not new-message alerts');
 ui.syncUnread(tab,'games',entry,false);assert(has(),'match read state is separate from training');
 reader={id:3};ui.syncUnread(tab,'trainings',entry,false);assert(has(),'different members have separate read state');
 reader=null;ui.syncUnread(tab,'trainings',entry,false);assert(has(),'guest read state is separate');ui.syncUnread(tab,'trainings',entry,true);assert(!has());
 storageBlocked=true;reader={id:4};ui.syncUnread(tab,'trainings',entry,true);ui.syncUnread(tab,'trainings',entry,false);assert(!has(),'blocked storage falls back to current-session memory');
 entry.comments.push({id:104,player:2,deleted:false});ui.syncUnread(tab,'trainings',entry,false);assert(has());
 console.log('PASS: unread roots/replies, own/deleted/edit exclusion, reading, background safety, per-member/context persistence and blocked-storage fallback.');
}
verifyUnread();

async function verifyMultipleVideos(){
 const iso=document.createElement('div');iso.id='multiple-videos';document.body.append(iso);
 const clips=[{id:'first-game',name:'第一场对抗',video:'https://www.bilibili.com/video/av123',videoMeta:{key:'av123',page:1}},{id:'second-game',name:'第二场对抗',video:'https://www.bilibili.com/video/BV1B7411m7LV?p=2',videoMeta:{key:'BV1B7411m7LV',page:2}}];
 const entry={id:'multi-training',games:clips,comments:[{id:1,parentId:null,player:2,name:'队员',number:2,text:'第一场的节点',created:stamp,at:stamp,video:{gameId:clips[0].id,key:'av123',seconds:15,page:1,available:true,name:clips[0].name}}]};
 let payload,scroll,animated=false,multi;
 multi=context.discussion.init({getMe:()=>({id:1}),canEdit:()=>false,toast(){},login(){},api:async(path,options)=>{if(path.includes('/video-part?'))return{key:'BV1B7411m7LV',page:2,cid:2345};payload=JSON.parse(options.body);entry.comments.push({id:2,parentId:null,player:1,name:'我',number:1,text:payload.text,created:stamp,at:stamp,video:null,videoRefs:payload.videoRefs.map(r=>({...r,available:true,name:clips.find(g=>g.id===r.gameId).name}))});return{comments:clone(entry.comments)};},refresh:async()=>multi.render(iso,'trainings',entry,true)});
 const q=s=>iso.querySelector(s);multi.render(iso,'trainings',entry,true);
 assert(!q('.discussion-video-select').hidden);assert.equal(q('[data-d="attach-video"]').options.length,2);
 q('[data-d="attach"]').onclick();q('[data-d="time"]').value='00:15';q('[data-d="attach-video"]').value=clips[1].id;q('[data-d="attach-video"]').onchange({target:q('[data-d="attach-video"]')});
 assert.equal(q('[data-d="time"]').value,'','changing videos clears stale time input');assert.equal(q('[data-d="page"]'),null);
 q('[data-d="text"]').value='观察';q('[data-d="text"]').oninput();q('[data-d="attach-video"]').value=clips[0].id;q('[data-d="attach-video"]').onchange({target:q('[data-d="attach-video"]')});q('[data-d="time"]').value='00:15';q('[data-d="insert-time"]').onclick();
 q('[data-d="text"]').value+='对比';q('[data-d="text"]').oninput();q('[data-d="attach"]').onclick();q('[data-d="attach-video"]').value=clips[1].id;q('[data-d="attach-video"]').onchange({target:q('[data-d="attach-video"]')});q('[data-d="time"]').value='01:25';q('[data-d="insert-time"]').onclick();await q('[data-d="form"]').onsubmit({preventDefault(){}});
 assert.equal(payload.videoRefs.length,2);assert.equal(payload.videoRefs[1].gameId,clips[1].id);assert.equal(payload.videoRefs[1].seconds,85);assert.equal(payload.videoRefs[1].page,2);assert.equal(q('[data-message="2"] p').querySelectorAll('button').length,2,'both nodes flow inside the same paragraph');assert.equal(q('[data-message="2"] p').textContent.includes('P2'),false);
 q('.discussion-media').scrollIntoView=options=>scroll=options;q('.discussion-media').animate=()=>animated=true;
 await iso.onclick({target:q('[data-action="seek"][data-comment="2"][data-ref="1"]')});
 await new Promise(setImmediate);
 const beforeSwitch=q('iframe');
 q('[data-review=danmaku]').onclick();multi.render(iso,'trainings',clone(entry),true);
 assert.equal(q('iframe'),beforeSwitch,'switch and polling keep P2 playing until confirmation');
 q('[data-review=apply-danmaku]').onclick();await new Promise(setImmediate);
 assert.equal(new URL(q('iframe').src).searchParams.get('danmaku'),'1');
 const direct=q('.discussion-video-controls a[aria-label]');assert.equal(new URL(direct.href).searchParams.get('cid'),'2345');assert.equal(new URL(direct.href).searchParams.get('t'),'85');assert.equal(new URL(direct.href).searchParams.get('p'),'2');assert.equal(direct.target,'_blank');const params=new URL(q('iframe').src).searchParams;assert.equal(params.get('bvid'),'BV1B7411m7LV');assert.equal(params.get('t'),'85');assert.equal(params.get('p'),'2');assert.equal(q('[data-d="watch-video"]').value,'second-game');
 assert(q('[data-d="media-current"]').textContent.includes('第二场对抗 · 1:25'));assert.equal(scroll.behavior,'smooth');assert(animated);
 const frame=q('iframe');multi.render(iso,'trainings',clone(entry),true);assert.equal(q('iframe'),frame,'refresh preserves the chosen clip');
 await iso.onclick({target:q('[data-action="seek"][data-comment="1"]')});assert.equal(new URL(q('iframe').src).searchParams.get('aid'),'123');assert.equal(new URL(q('iframe').src).searchParams.get('t'),'15');assert(q('[data-d="media-current"]').textContent.includes('第一场对抗'));
 assert.equal(new URL(q('iframe').src).searchParams.get('danmaku'),'1','timestamp jumps retain the switch');
 console.log('PASS: multiple scrimmage videos, selected source and part submission, timestamp-driven source switching, playback offset, smooth scroll/highlight and polling persistence.');
}
verifyMultipleVideos().catch(error=>{console.error(error);process.exitCode=1;});

async function verifyMentionsAndMobileVideo(){
 const context={document,URLSearchParams,Intl,Date,console,setTimeout:()=>0,clearTimeout:()=>{}};vm.createContext(context);vm.runInContext(fs.readFileSync('dist/lite-markdown.js','utf8')+'\n'+fs.readFileSync('dist/markdown-editor.js','utf8')+'\n'+['bili-video.js','discussion-text.js','review-sync/reminders.js','video-review.js','reactions.js','discussion.js'].map(f=>fs.readFileSync('dist/'+f,'utf8')).join('\n')+'\nglobalThis.discussion=TeamDiscussion;',context);
 const iso=document.createElement('div');iso.id='mention-demo';document.body.append(iso);const entry={id:'mention-training',games:[video],comments:[]};let sent;
 context.window={matchMedia:()=>({matches:true})};
 const ui=context.discussion.init({getMe:()=>({id:1}),getPlayers:()=>[{id:1,name:'我',number:1},{id:2,name:'队友',number:2},...Array.from({length:8},(_,i)=>({id:i+3,name:'训练队友'+(i+3),number:i+3}))],toast(){},login(){},api:async(path,options)=>{sent=JSON.parse(options.body);entry.comments=[{...sent,id:11,parentId:null,player:1,name:'我',number:1,created:stamp,at:stamp,mentions:sent.mentions.map(m=>({...m,name:'队友'})),videoRefs:sent.videoRefs.map(r=>({...r,available:true}))}];return{comments:entry.comments};},refresh:async()=>ui.render(iso,'trainings',entry,true)});
 const q=s=>iso.querySelector(s);ui.render(iso,'trainings',entry,true);
 assert.equal(q('.review-controls'),null);assert.equal(q('iframe'),null,'mobile does not connect to Bili until user chooses to watch');
 const mobileSwitch=q('.discussion-video-controls [role=switch]');
 assert.equal(mobileSwitch.getAttribute('aria-checked'),'false');mobileSwitch.onclick();
 assert.equal(q('iframe'),null,'setting danmaku does not bypass deliberate loading');
 assert.equal(new URL(q('.discussion-video-controls a[aria-label]').href).searchParams.get('danmaku'),'1');
 q('.discussion-video-start').onclick();assert(q('iframe'));assert(q('iframe').src.startsWith('https://player.bilibili.com/player.html?'));assert.equal(new URL(q('iframe').src).searchParams.get('autoplay'),'0');assert(!new URL(q('iframe').src).searchParams.has('high_quality'));const frame=q('iframe');ui.render(iso,'trainings',entry,true);assert.equal(q('iframe'),frame,'polling does not reload video');q('.discussion-video-controls button').onclick();assert.notEqual(q('iframe'),frame,'retry creates a fresh player');
 assert.equal(new URL(q('iframe').src).searchParams.get('danmaku'),'1','retry keeps danmaku choice');
 assert.equal(mobileSwitch.getAttribute('aria-checked'),'true');
 const mobileFrame=q('iframe');mobileSwitch.onclick();
 assert.equal(q('iframe'),mobileFrame);assert.equal(mobileSwitch.getAttribute('aria-checked'),'true');
 q('.danmaku-reload').lastElementChild.onclick();assert(!q('.danmaku-reload'));assert.equal(q('iframe'),mobileFrame);
 const input=q('[data-d="text"]');input.setSelectionRange=(a,b)=>{input.selectionStart=a;input.selectionEnd=b;};input.value='@';input.selectionStart=input.selectionEnd=1;input.oninput();assert.equal(q('[data-d="mention-options"]').querySelectorAll('button').length,9,'bare @ shows all teammates');assert.equal(q('[data-d="mention-search"]'),null,'query is typed in the comment itself');input.value='@#10';input.selectionStart=input.selectionEnd=input.value.length;input.oninput();assert.equal(q('[data-d="mention-options"]').querySelectorAll('button').length,1);assert(q('[data-mention-person="10"]'));input.value='🥏请 @队';input.selectionStart=input.selectionEnd=input.value.length;input.oninput();assert(!q('[data-d="mention-picker"]').hidden);q('[data-d="mention-options"]').onclick({target:q('[data-mention-person="2"]')});assert(input.value.includes('@队友'));assert(!q('[data-d="highlight"]').hidden);assert.equal(q('.discussion-draft-mention').textContent,'@队友');assert(input.classList.contains('has-mention-highlight'));
 q('[data-d="attach"]').onclick();q('[data-d="time"]').value='00:15';q('[data-d="insert-time"]').onclick();await q('[data-d="form"]').onsubmit({preventDefault(){}});
 assert(q('[data-d="highlight"]').hidden,'successful sending clears draft decorations');assert.equal(sent.mentions.length,1);assert.equal(sent.mentions[0].player,2);assert.equal(Array.from(sent.text).slice(sent.mentions[0].start,sent.mentions[0].end).join(''),'@队友');assert.equal(sent.videoRefs.length,1);assert.equal(q('.discussion-mention').textContent,'@队友');assert(q('[data-message="11"] .discussion-timestamp'));
 await iso.onclick({target:q('[data-action="edit"]')});assert(input.value.includes('@队友'));input.value='前缀'+input.value;input.oninput();await q('[data-d="form"]').onsubmit({preventDefault(){}});assert.equal(Array.from(sent.text).slice(sent.mentions[0].start,sent.mentions[0].end).join(''),'@队友');
 ui.stop(iso);assert.equal(q('iframe'),null,'leaving discussion releases the player');
 assert.equal(q('.review-controls'),null);
 let receive;
 context.window={innerWidth:1280,matchMedia:query=>({matches:query.includes('pointer: fine')}),
  addEventListener(type,cb){if(type==='message')receive=cb;},
  removeEventListener(type,cb){if(type==='message'&&cb===receive)receive=null;}};
 const ref={gameId:video.id,key:video.videoMeta.key,page:1,seconds:15,available:true};
 const timed=(id,changes={})=>({id,text:'切入 '+id,name:'队员'+id,player:2,number:2,created:stamp,at:stamp,
  parentId:id===2||id===3?1:null,video:{...ref,...changes}});
 entry.comments=[timed(1),timed(2),timed(3),timed(4),timed(5,{page:2}),timed(6,{gameId:'other'}),
  timed(7,{key:'av123'}),timed(8,{available:false}),{...timed(9),deleted:true},
  {...timed(10),text:'0:16 0:16 0:18 <img>',videoRefs:[16,16,18].map((seconds,i)=>({...ref,seconds,start:i*5,end:i*5+4}))}];
 const refresh=()=>ui.render(iso,'trainings',clone(entry),true);
 refresh();
 const info=q('[data-review=help]'),original=q('.review-original');
 const desktopSwitch=q('.review-controls [role=switch]');
 assert.equal(desktopSwitch.getAttribute('aria-checked'),'false','new session defaults to off');
 assert.equal(new URL(q('iframe').src).searchParams.get('danmaku'),'0');
 assert.equal(info.textContent,'未同步');
 assert.equal(new URL(q('iframe').src).searchParams.get('high_quality'),'1');
 assert(q('.review-help').hidden,'local and alternative playback options start hidden');
 info.onclick();assert(!q('.review-help').hidden);info.onclick();
 const iframe=q('iframe'),source={};Object.defineProperty(iframe,'contentWindow',{value:source});
 const tick=(seconds,seek=false,extra={})=>receive({origin:'https://player.bilibili.com',source,data:{type:'tiga:clock',seconds,seek},...extra});
 const cards=()=>[...iso.querySelectorAll('.review-notice strong')].map(el=>el.textContent);
 q('[data-review=panel]').onclick();assert(iso.classList.contains('review-collapsed'));
 q('[data-review=panel]').onclick();
 q('.review-divider').onkeydown({key:'End',preventDefault(){}});
 assert.equal(q('.review-divider').getAttribute('aria-valuenow'),'70');
 input.value='草稿';input.oninput();tick(12);assert.deepEqual(cards(),[]);
 assert.equal(info.textContent,'已同步 0:12');
 assert.equal(new URL(original.href).searchParams.get('t'),'12');
 assert.equal(new URL(original.href).searchParams.get('p'),'1');
 q('[data-d="attach"]').onclick();assert.equal(q('[data-d="time"]').value,'0:12');q('[data-d="attach"]').onclick();
 await q('[data-review=full]').onclick();assert(iso.classList.contains('review-wide'));
 tick(15,false,{source:{}});tick(15,false,{origin:'https://other.invalid'});tick(NaN);assert.deepEqual(cards(),[]);assert.equal(info.textContent,'已同步 0:12');
 const pending=new Set();
 context.setTimeout=cb=>{pending.add(cb);return cb;};
 context.clearTimeout=cb=>pending.delete(cb);
 tick(15);tick(15.8);refresh();
 tick(15.9,false,{data:{type:'tiga:clock',seconds:15.9,height:360}});
 assert.equal(info.textContent,'已同步 0:15 · 360p');
 tick(15.9,false,{data:{type:'tiga:clock',seconds:15.9,height:1080}});
 assert.equal(info.textContent,'已同步 0:15 · 1080p');
 assert.equal(q('iframe'),iframe);assert.equal(input.value,'草稿');
 assert.deepEqual(cards(),['队员2','队员3','队员4']);
 for(const timer of [...pending])timer();
 assert.deepEqual(cards(),['队员2','队员3','队员4'],'pausing and waiting must not expire comments');
 q('.review-notice-open').onclick();assert(q('details').open);assert(!iso.classList.contains('review-wide'));
 assert.deepEqual(cards(),['队员2','队员3','队员4'],'reading a reply leaves the queue intact');
 tick(16);assert.deepEqual(cards(),['队员3','队员4','队员10'],'only the oldest leaves');assert(!q('.review-notice img'));
 tick(16.75);tick(17);tick(18);refresh();
 assert.deepEqual(cards(),['队员3','队员4','队员10'],'another marker for the same comment reuses its slot');
 assert.equal(iso.querySelectorAll('.review-notice time')[2].textContent,'0:18');
 tick(35);assert.deepEqual(cards(),['队员3','队员4','队员10'],'a gap in clock updates does not expire comments');
 iso.querySelectorAll('.review-notice-close')[1].onclick();refresh();tick(35.1);
 assert.deepEqual(cards(),['队员3','队员10'],'closing one reminder survives refresh and repeated clock ticks');
 tick(14,true);tick(18,true);assert.deepEqual(cards(),['队员10'],'seek skips intermediate markers');
 tick(14,true);tick(15);assert.equal(cards().length,3);
 entry.comments[3].deleted=true;refresh();assert.deepEqual(cards(),['队员2','队员3']);
 q('[data-review=help]').onclick();q('[data-review=retry]').onclick();
 assert.deepEqual(cards(),[],'changing players clears the old reminders');
 assert.equal(info.textContent,'未同步','reload clears stale time');
 tick(42);assert.equal(info.textContent,'未同步','detached player cannot supply a clock');
 const newSource={};Object.defineProperty(q('iframe'),'contentWindow',{value:newSource});
 tick(83.9,false,{source:newSource});
 assert(iso.classList.contains('review-full'));
 desktopSwitch.onclick();
 assert.equal(q('iframe').contentWindow,newSource,'old companions do not cause a reload');
 assert.equal(desktopSwitch.getAttribute('aria-checked'),'false');
 tick(87.1,false,{source:newSource});q('[data-review=apply-danmaku]').onclick();
 const enabled=q('iframe'),params=new URL(enabled.src).searchParams;
 assert.equal(params.get('danmaku'),'1');assert.equal(params.get('t'),'87');assert.equal(params.get('high_quality'),'1');
 assert.equal(desktopSwitch.getAttribute('aria-checked'),'true');assert.equal(input.value,'草稿');
 assert(iso.classList.contains('review-full'));assert.equal(info.textContent,'未同步');
 tick(120,false,{source:newSource});assert.equal(info.textContent,'未同步');
 await q('[data-review=full]').onclick();refresh();
 assert.equal(q('iframe'),enabled,'exiting fullscreen and polling do not reset the player');
 assert.equal(q('.review-controls [role=switch]'),desktopSwitch);
 desktopSwitch.onclick();q('[data-review=apply-danmaku]').onclick();
 assert.equal(new URL(q('iframe').src).searchParams.get('danmaku'),'0');
 assert.equal(new URL(q('iframe').src).searchParams.get('t'),'87','no clock falls back to last requested time');
 // A new companion can toggle the existing player's overlay without a seek.
 context.Event=window.Event;
 context.MessageChannel=class {
  constructor(){
   const port=this.port1={close(){this.closed=true;}};
   this.port2={ack:enabled=>port.onmessage({data:{enabled}})};
  }
 };
 const probe=e=>e.preventDefault();
 document.addEventListener('tiga:probe-danmaku',probe);
 q('[data-review=retry]').onclick();
 const live=q('iframe'),liveURL=new URL(live.src),requests=[];
 assert.equal(liveURL.searchParams.get('danmaku'),'1');assert.equal(liveURL.searchParams.get('tiga_dm'),'0');
 const bridge={postMessage(message,origin,[port]){
  assert.equal(origin,'https://player.bilibili.com');
  assert.equal(message.type,'tiga:danmaku');requests.push({enabled:message.enabled,port});
 }};
 Object.defineProperty(live,'contentWindow',{value:bridge});
 tick(90,false,{source:bridge});
 await q('[data-review=full]').onclick();
 desktopSwitch.onclick();desktopSwitch.onclick();refresh();
 assert.equal(requests.length,1);assert.equal(requests[0].enabled,true);
 assert.equal(desktopSwitch.getAttribute('aria-checked'),'false','wait for acknowledgement');
 requests[0].port.ack(true);refresh();
 assert.equal(desktopSwitch.getAttribute('aria-checked'),'true');
 assert.equal(q('iframe'),live);assert.equal(q('iframe').src,liveURL.href);
 assert.equal(info.textContent,'已同步 1:30');assert.equal(input.value,'草稿');
 await q('[data-review=full]').onclick();
 desktopSwitch.onclick();assert.equal(requests[1].enabled,false);
 for(const timer of [...pending])timer();
 assert(q('.danmaku-reload'));assert.equal(q('iframe'),live,'timeout offers a choice without interrupting playback');
 requests[1].port.ack(false);assert.equal(desktopSwitch.getAttribute('aria-checked'),'true','ignore late ack');
 q('.danmaku-reload').lastElementChild.onclick();desktopSwitch.onclick();
 q('[data-review=retry]').onclick();requests[2].port.ack(false);
 assert.equal(new URL(q('iframe').src).searchParams.get('tiga_dm'),'1');
 assert.equal(desktopSwitch.getAttribute('aria-checked'),'true','stale reply cannot change the new frame');
 document.removeEventListener('tiga:probe-danmaku',probe);
 ui.stop(iso);assert.equal(receive,null);assert(!q('.review-controls'));assert(!q('.review-notice'));
 console.log('PASS: live danmaku toggle, fullscreen, draft, polling, timeout, manual reload, stale reply and legacy fallback.');
 assert(!iso.classList.contains('review-full'));
 delete context.window;
 console.log('PASS: desktop layout, fullscreen draft, clock isolation, persistent cue queue, seek, replay, reply reveal and deletion.');
 console.log('PASS: typed teammate mentions, selection and Unicode anchors coexist with inline video nodes; mobile deliberate loading, retry and polling preservation.');
}
verifyMentionsAndMobileVideo().catch(e=>{console.error(e);process.exitCode=1;});

async function verifySameUploadParts(){
 const key='BV1PE4u6KECn',clip=(id,page)=>({id,name:id,video:'https://www.bilibili.com/video/'+key+'?p='+page,videoMeta:{key,page},comments:[]});
 const host=document.createElement('div');host.id='same-upload';document.body.append(host);
 const q=s=>host.querySelector(s),tick=()=>new Promise(setImmediate);
 let resolve,fail=false;
 const ui=context.discussion.init({getMe:()=>null,toast(){},login(){},api:async()=>{
  if(fail)throw Error('暂时无法确认分 P');
  return new Promise(done=>{resolve=done;});
 }});
 const first=clip('match',1),second=clip('match',2);
 ui.render(host,'games',first,true);
 assert.equal(new URL(q('iframe').src).searchParams.get('p'),'1');
 ui.render(host,'games',second,true);
 assert(!q('iframe'),'same BV configured from P1 to P2 must wait for P2');
 q('[data-review=danmaku]').onclick();
 resolve({key,page:2,cid:43282794064});await tick();
 assert.equal(new URL(q('iframe').src).searchParams.get('cid'),'43282794064');
 assert.equal(host.querySelectorAll('iframe').length,1);assert.equal(new URL(q('iframe').src).searchParams.get('danmaku'),'1');
 const practice={id:'practice',games:[clip('scrim-2',2),clip('scrim-1',1)],comments:[]};
 ui.render(host,'trainings',practice,true);
 const choose=q('[data-d="watch-video"]');
 choose.onchange({target:{value:'scrim-1'}});const frame=q('iframe');assert.equal(new URL(frame.src).searchParams.get('p'),'1');
 resolve({key,page:2,cid:43282794064});await tick();
 assert.equal(q('iframe'),frame,'late P2 lookup cannot replace the selected P1 scrimmage');
 choose.onchange({target:{value:'scrim-2'}});await tick();assert.equal(new URL(q('iframe').src).searchParams.get('cid'),'43282794064');
 fail=true;ui.render(host,'games',clip('unavailable',2),true);await tick();
 assert(!q('iframe'));assert(q('.discussion-video-controls a[aria-label]').hidden);assert.equal(new URL(q('.discussion-video-controls a').href).searchParams.get('p'),'2');
 console.log('PASS: same-BV match edit, two scrimmages, stale lookup isolation and explicit P2 fallback.');
}
verifySameUploadParts().catch(error=>{console.error(error);process.exitCode=1;});

async function verifyMergedReviews(){
 const M=require('../dist/team-metrics.js');
 const box=document.createElement('section');box.id='merged-reviews';document.body.append(box);
 const item=(id,player=1)=>({id,player,name:'队员',text:'发言'+id,number:1,created:stamp,at:stamp});
 const a={...video,created:1,comments:[item(60)]};
 const b={...video,id:'game-b',name:'第二场',created:2,comments:[item(61,2)]};
 const practice={id:'evening',games:[b,a],comments:[item(62,2)]};
 const writes=[];
 const view=context.discussion.init({getMe:()=>({id:1}),toast(){},refresh:async()=>{},
  api:async(path,options)=>{writes.push([path,JSON.parse(options.body)]);return{comments:[]};}});
 const q=sel=>box.querySelector(sel),control=key=>q('[data-d="'+key+'"]');
 const act=(action,id)=>box.onclick({target:q('[data-action="'+action+'"][data-comment="'+id+'"]')});
 async function submit(text){
  control('text').value=text;control('text').oninput();
  await control('form').onsubmit({preventDefault(){}});
  return writes.at(-1);
 }
 view.render(box,'trainings',M.trainingReview(practice),true);
 assert.equal(control('watch-video').value,a.id);
 control('watch-video').onchange({target:{value:b.id}});
 assert.equal((await submit('第二场复盘'))[0],'stats/games/game-b/discussion');
 await act('reply',60);
 assert.equal(control('watch-video').value,a.id);
 assert.equal(control('attach-video').querySelectorAll('option').length,1);
 const [path,reply]=await submit('补充第一场');
 assert.equal(path,'stats/games/game-a/discussion');assert.equal(reply.parentId,60);
 assert.equal(control('attach-video').querySelectorAll('option').length,2);
 await act('edit',60);
 assert.equal((await submit('修改第一场'))[0],'stats/games/game-a/discussion/60');
 await act('reply',61);
 assert.equal(control('watch-video').value,b.id);
 assert.equal((await submit('补充第二场'))[0],'stats/games/game-b/discussion');
 view.render(box,'games',M.trainingReview(practice,b),true);
 assert(!q('[data-message="60"]'));assert(q('[data-message="62"]'));
 await act('reply',62);
 const [target,body]=await submit('在第二场回复训练留言');
 assert.equal(target,'stats/trainings/evening/discussion');
 assert.equal(body.reviewGameId,b.id);assert.equal(body.parentId,62);
 console.log('PASS: merged comments route new posts, edits, time pickers and replies to the correct original thread.');
}
verifyMergedReviews().catch(error=>{console.error(error);process.exitCode=1;});

async function verifyTrainingPosts(){
 const mod=vm.runInContext(fs.readFileSync('dist/reflections.js','utf8')+'\nTrainingReflections',context);
 const box=document.createElement('section');document.body.append(box);
 const q=sel=>box.querySelector(sel),training={id:'test-posts'},writes=[];
 let member=null,posts=[],loads=0,resolve;
 const view=mod.init(box,{getMe:()=>member,toast(){},refresh:async()=>{},api:async(path,options)=>{
  assert.equal(path,'stats/trainings/test-posts/reflections');
  if(!options){loads++;return {posts};}
  const body=JSON.parse(options.body);writes.push(body);
  posts=[{...body,player:member.id,name:'小林',number:7,created:stamp,updated:stamp,photo:''}];
  return {};
 }});
 await view.render(training,1);
 assert(q('[data-post=login]'));assert.equal(loads,0);
 member={id:1};await view.render(training,1);
 q('[data-post=write]').click();
 const text=q('textarea');
 assert.equal(text.getAttribute('maxlength'),'5000');
 text.value='我的 **训练心得** <script>alert(1)</script>';
 await view.render(training,2);
 assert.equal(q('textarea'),text,'polling cannot replace the draft');
 assert.equal(q('.reflection-tools').querySelectorAll('[data-md]').length,5);
 q('[data-post=read]').click();
 assert(q('.reflection-writing').hidden);assert(q('.reflection-reading strong'));
 assert(!q('.reflection-reading script'));
 q('[data-post=read]').click();
 assert(!q('.reflection-writing').hidden);
 assert.equal(text.value,'我的 **训练心得** <script>alert(1)</script>');
 q('form').onsubmit({preventDefault(){}});
 await new Promise(setImmediate);
 assert.equal(writes[0].expectedPlayer,1);assert.equal(writes[0].expectedUpdated,0);
 assert(q('article strong'));assert(!q('script'));assert(q('article').textContent.includes('<script>'));
 assert(!q('[data-post=write]'));assert(q('[data-post=edit]'));
 q('[data-own-post] .light-markdown').click();
 assert(q('.reflection-stage .reflection-editor'));assert(q('textarea').value.includes('我的'));
 q('[data-post=cancel]').click();await new Promise(setImmediate);
 assert(!q('.reflection-stage'));assert(q('[data-own-post] .light-markdown'));
 member={id:2};await view.render(training,3);
 assert(!q('[data-post=edit]'));assert(q('[data-post=write]'));
 member=null;await view.render(training,4);
 assert(q('[data-post=login]'));assert(!q('article'));
 const late=mod.init(box,{getMe:()=>member,api:()=>new Promise(done=>{resolve=done;})});
 member={id:1};const waiting=late.render(training,4);member=null;
 await late.render(training,4);resolve({posts});await waiting;
 assert(q('[data-post=login]'));assert(!q('article'),'a late response cannot leak a post after logout');
 console.log('PASS: member-only posts, editing, safe Markdown, draft preservation, account switching and logout.');
}
verifyTrainingPosts().catch(error=>{console.error(error);process.exitCode=1;});
