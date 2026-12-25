'use strict';
// 技术统计：队员名单（含性别）、每一分上场阵容、实时比赛记录与场均数据。读写复用 /api/stats 与编辑会话。
const StatsUI=(()=>{
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const STATS=[['goals','G 得分'],['assists','A 助攻'],['secondary','SA 二助'],['turnovers','T 失误'],['steals','D 防守'],['points','上场'],['oPoints','O 开'],['dPoints','D 开'],['winRate','赢分率'],['holdRate','保分率'],['breakRate','破发率']];
 const ratioKeys={winRate:['wins','resolved'],holdRate:['holds','oResolved'],breakRate:['breaks','dResolved']};
 function metricCells(t,games){
  const rates=TeamMetrics.rates(t);
  return STATS.map(([k])=>{
   const fields=ratioKeys[k];
   let value=games==null?t[k]:games?(t[k]/games).toFixed(1):'—',note=games==null?'':t[k];
   if(k==='secondary'){
    if(!t.saGames){value='—';note='';}
    else if(games!=null)value=(t.secondary/t.saGames).toFixed(1);
   }
   if(fields){
    value=rates[k]==null?'—':rates[k]+'%';
    note=t[fields[0]]+'/'+t[fields[1]];
   }
   return '<td data-stat="'+k+'"><b>'+value+'</b>'+(note!==''?'<small>'+note+'</small>':'')+'</td>';
  }).join('');
 }
 const GENDER_MARK={male:'♂',female:'♀'};
 let deps=null,data={players:[],games:[],trainings:[]},revision=-1,loaded=false,error='',inflight=null,busy=false,me=null;
 let openGameId=null,sel={thrower:null,receiver:null,secondary:null},sort={key:'goals',dir:1},editingId=null,formGender='male';
 let pointMode=false,pointSel=new Set(),pointStart='offense',pointSide='a',pointSides={a:new Set(),b:new Set()},editingGameId=null;
 let playEdit=null;
 let editingPoint=null,pointReturnPane='record',pointReturnScroll=null;
 let openTrainingId=null,attendSel=new Set(),attendDirty=false,scrimmageTrainingId=null;
 let trainingPane='plan',gamePane='record',chipQuery='',showAllPlayers=false,teamHub=null,discussionUI=null,reflections=null,drillJournal=null,messagesUI=null,notifications={unread:0,trainings:{}},readingTraining=null;

 const metricGroups={efficiency:Object.keys(ratioKeys),attack:['goals','assists','secondary'],defense:['turnovers','steals'],line:['points','oPoints','dPoints'],all:STATS.map(([k])=>k)};
 const clearChipSearch=()=>{chipQuery='';$('#stats-chip-search').value='';};
 function focusStatsForm(dialog,field){const title=$(dialog+' h2');if(MobileUI.isPhone()){title?.focus({preventScroll:true});}else $(field).focus();}
 function syncGamePane(){const body=$('#stats-game-page .stats-game-body');body.dataset.pane=gamePane;$$('[data-stats-pane]').forEach(panel=>panel.hidden=panel.dataset.statsPane!==gamePane);$$('[data-stats-tab]').forEach(b=>{const selected=b.dataset.statsTab===gamePane;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});}
 function syncTrainingPane(){
  $('#training-body').dataset.trainingView=trainingPane;
  $$('[data-training-pane]').forEach(panel=>panel.hidden=panel.dataset.trainingPane!==trainingPane);
  $$('[data-training-tab]').forEach(button=>{const selected=button.dataset.trainingTab===trainingPane;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;});
 }
 function bindViewTabs(nav,selector,key,select){
  const buttons=$$(selector);
  buttons.forEach(button=>bindTap(button,()=>select(button.dataset[key])));
  $(nav).addEventListener('keydown',event=>{const index=buttons.indexOf(document.activeElement);if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;select(buttons[next].dataset[key]);buttons[next].focus();});
 }
 const gameDate=g=>g.heldOn||'日期未设置';
 const trainingStatus={planned:'计划中',completed:'已完成',cancelled:'已取消'};
 function activityCard({attribute,id,name,status,label,heldOn,meta,count,unit,unread=0}){
  return '<button type="button" class="stats-game-card" '+attribute+'="'+esc(id)+'"><span class="stats-badge '+esc(status)+'">'+esc(label)+'</span><span class="stats-game-card-main"><strong>'+esc(name)+'</strong><span class="team-activity-date"><time'+(/^\d{4}-\d{2}-\d{2}$/.test(heldOn)?' datetime="'+esc(heldOn)+'"':'')+'>'+esc(heldOn)+'</time></span><span class="team-activity-meta">'+esc(meta)+'</span></span><span class="stats-game-card-side"><b>'+count+'</b><small>'+esc(unit)+'</small></span>'+TeamMessages.badge(unread)+'<span class="row-arrow" aria-hidden="true">›</span></button>';
 }
 const isScrimmage=g=>!!g&&(!!g.trainingId||data.trainings.some(t=>t.games.some(x=>x.id===g.id)));
 const sideName=side=>side==='a'?'A 队':'B 队';
 function formalScoreText(game){
  const score=TeamMetrics.formalScore(game);
  return score.us+' : '+score.opponent;
 }
 function gameCard(g){const internal=isScrimmage(g),score=TeamMetrics.score(g);return activityCard({attribute:'data-stats-game',id:g.id,unread:notifications.games?.[g.id],name:g.name,status:g.status,label:g.status==='live'?'进行中':'已结束',heldOn:gameDate(g),meta:(internal?(parentTraining(g.id)?.name||'队内对抗')+' · ':g.opponent?'vs '+g.opponent+' · ':'')+g.events.length+' 条记录'+(g.video?' · ▶ 视频':'')+(internal&&score.unassigned?' · '+score.unassigned+' 次历史得分未分队':''),count:internal?score.a+' : '+score.b:formalScoreText(g),unit:internal?'A 队 / B 队':'我方 / 对方'});}
 function metricView(target,value){const select=$('#stats-'+target+'-view'),table=$('#'+(target==='average'?'stats-averages':'stats-boxscore'));select.value=metricGroups[value]?value:'attack';table.closest('.stats-table-wrap').dataset.statsView=select.value;document.querySelector('[data-scroll-for="'+table.id+'"]').hidden=select.value!=='all';if(target==='average'&&!metricGroups[select.value].includes(sort.key)&&sort.key!=='name'&&sort.key!=='attendance'){sort={key:metricGroups[select.value][0],dir:1};renderAverages();}}
 const pad=n=>String(n).padStart(2,'0');
 const clock=ms=>{const d=new Date(ms||Date.now());return pad(d.getHours())+':'+pad(d.getMinutes());};
 const gameRoster=game=>data.players.concat(game?.guests||[]);
 // The legacy roster keys remain stable on the wire. The opening role is independent.
 const poolKeys={a:'offense',b:'defense',c:'third'};
 const lineName=side=>({offense:'A Line',defense:'B Line',third:'C Line'})[side];
 // An empty line is still selectable. Only this match's explicit C Line enables a third tab.
 const poolsFor=g=>isScrimmage(g)?[]:Array.isArray(g.lines?.third)?['a','b','c']:['a','b'];
 let pointPool=null,matchType='formal',poolDrafts=null;
 function switchPointStart(side){
  if(side===pointStart)return;
  pointStart=side;
  renderPointUI(currentGame(),canEdit()&&!busy);
 }
 function matchBadge(player){
  const jersey=player.number==null?'':'#'+player.number;
  return player.guest?('外援 '+jersey).trim():jersey;
 }
 const playerName=id=>{
  const p=gameRoster(currentGame()).find(player=>player.id===id);
  return p?matchBadge(p)+' '+p.name:'已删除队员';
 };
 const genderMark=p=>p&&GENDER_MARK[p.gender]?'<b class="stats-g g-'+p.gender+'">'+GENDER_MARK[p.gender]+'</b>':'';
 const canEdit=()=>!!deps?.canEdit();
 const active=()=>document.body.classList.contains('stats-mode')||document.body.classList.contains('trainings-mode');

 function seasonTotals(){
  const finished=data.games.filter(g=>g.status==='finished');
  return {totals:TeamMetrics.summarize(finished).players,games:finished.length};
 }
 function renderMeta(){
  $('#stats-meta').textContent=!loaded&&error?'连接失败：'+error:(!loaded?'正在加载…':data.players.length+' 名队员 · '+data.games.length+' 场比赛'+(canEdit()?'':' · 查看模式'));
  $('#stats-new-game').hidden=$('#stats-players-btn').hidden=!canEdit();
  $('#stats-players-btn').disabled=!loaded&&!error;$('#stats-new-game').disabled=!loaded&&!error;
  const meBox=$('#stats-me');
  meBox.hidden=!me;
  meBox.hidden=true;
  if(me)meBox.innerHTML='已登录：<b>#'+me.number+' '+esc(me.name)+'</b>（可参与赛后讨论）';
  $('#stats-logout').hidden=!me;
  $('#stats-name-options').innerHTML=data.players.map(p=>'<option value="'+esc(p.name)+'">').join('');
 }
 function fitAverageViewport(){const table=$('#stats-averages'),wrap=$('#team-averages-scroll'),rows=[...table.querySelectorAll('tbody tr')];$('#team-averages-hint').hidden=rows.length<=6;if(!rows.length){wrap.style.removeProperty('--team-table-height');return;}const bottom=rows[Math.min(6,rows.length)-1].getBoundingClientRect().bottom,top=table.getBoundingClientRect().top;if(bottom>top)wrap.style.setProperty('--team-table-height',Math.ceil(bottom-top)+'px');}
 function renderAverages(){
  const {totals,games}=seasonTotals(),table=$('#stats-averages'),empty=$('#stats-averages-empty'),wrap=$('#team-averages-scroll'),scroll={top:wrap.scrollTop,left:wrap.scrollLeft};
  $('#stats-average-note').textContent=games?'按 '+games+' 场正式比赛平均 · 二助仅计有采集的场次 · 比率只计有结果的上场分':'结束后计入场均';
  if(!data.players.length){table.innerHTML='';fitAverageViewport();empty.hidden=false;empty.textContent='还没有队员。点「管理队员」添加盘名、号码和性别。';return;}
  empty.hidden=true;
  const trainings=data.trainings||[],today=localDate(),totalTrainings=trainings.filter(t=>TeamMetrics.eligible(t,null,today)).length;
  const attend=p=>{const a=TeamMetrics.attendance(trainings,p,today);return a.total?{n:a.present,r:a.present/a.total,total:a.total}:null;};
  $('#stats-average-note').textContent=(games?'按 '+games+' 场正式比赛平均 · 二助仅计有采集的场次 · 比率只计有结果的上场分':'结束后计入场均')+(totalTrainings?' · 出勤率按 '+totalTrainings+' 次训练':'');
  const rows=data.players.map(p=>({p,t:totals[p.id]||TeamMetrics.zero()}));
  const sortValue=row=>sort.key==='secondary'?(row.t.saGames?row.t.secondary/row.t.saGames:-1):sort.key==='attendance'?(attend(row.p)?.r??-1):ratioKeys[sort.key]?(TeamMetrics.rates(row.t)[sort.key]??-1):row.t[sort.key];
  rows.sort((a,b)=>{if(sort.key==='name')return (a.p.number-b.p.number)*(sort.dir>0?1:-1)||a.p.number-b.p.number;return (sortValue(b)-sortValue(a))*(sort.dir>0?1:-1)||a.p.number-b.p.number;});
  const attendCell=p=>{const a=attend(p);return '<td title="出勤 / 应计训练；入队前已登记的出勤计入，未出勤的入队前训练不算缺勤"><b>'+(a?Math.round(a.r*100)+'%':'—')+'</b><small>'+(a?a.n+'/'+a.total:'—')+'</small></td>';};
  table.innerHTML='<thead><tr>'+[['name','队员'],...STATS].map(([k,t])=>'<th'+(k==='name'?'':' data-stat="'+k+'"')+'><button type="button" data-stats-sort="'+k+'">'+t+(sort.key===k?(sort.dir>0?' ↓':' ↑'):'')+'</button></th>').join('')+'<th><button type="button" data-stats-sort="attendance">出勤率'+(sort.key==='attendance'?(sort.dir>0?' ↓':' ↑'):'')+'</button></th></tr></thead><tbody>'+
   rows.map(({p,t})=>'<tr><th scope="row"><span class="stats-number">#'+p.number+'</span><span class="stats-table-name" title="'+esc(p.name)+'">'+esc(p.name)+'</span>'+genderMark(p)+'</th>'+metricCells(t,games)+attendCell(p)+'</tr>').join('')+'</tbody>';
  fitAverageViewport();wrap.scrollTop=scroll.top;wrap.scrollLeft=scroll.left;
 }
 function renderGames(){
  const box=$('#stats-games'),empty=$('#stats-games-empty');
  const practice=matchType==='practice';
  const matches=practice?data.trainings.flatMap(t=>t.games):data.games;
  const live=matches.filter(g=>g.status==='live').length;
  $('#stats-games-note').textContent=matches.length+' 场'+(live?' · '+live+' 场进行中':'');
  $$('[data-match-type]').forEach(b=>{
   const list=b.dataset.matchType==='practice'?data.trainings.flatMap(t=>t.games):data.games;
   b.setAttribute('aria-pressed',String(b.dataset.matchType===matchType));
   b.innerHTML=(b.dataset.matchType==='practice'?'训练赛':'正式比赛')+' · '+list.length+TeamMessages.badge(list.reduce((n,g)=>n+(notifications.games?.[g.id]||0),0));
  });
  empty.hidden=!!matches.length;
  empty.querySelector('strong').textContent=practice?'还没有训练赛':'还没有正式比赛';
  empty.querySelector('p').textContent=practice?'从训练记录中添加队内对抗，录像和讨论会同步出现在这里。':'新建比赛后即可记录上场阵容和关键事件。';
  empty.querySelector('button').hidden=practice||!canEdit();
  box.innerHTML=TeamMetrics.gamesByDate(matches).map(gameCard).join('');
 }
 const findGameContainer=id=>{
  const g=data.games.find(g=>g.id===id);
  if(g)return g;
  for(const t of data.trainings){const hit=t.games.find(g=>g.id===id);if(hit)return hit;}
  return null;
 };
 const currentGame=()=>openGameId?findGameContainer(openGameId):null;
 const currentTraining=()=>data.trainings.find(t=>t.id===openTrainingId)||null;
 function pointState(g){
  // Returns {point, open, count}: the latest lineup entry, whether that point is still open, and how many points have been recorded.
  let point=null,result=null,count=0;
  for(const e of g.events){
   if(e.kind==='point'){point=e;count++;result=null;}
   else if(e.kind==='goal'||(e.kind==='opponent_goal'&&e.pointSeq===(point?.seq??null)))result=e;
  }
  return {point,result,open:!!point&&!result,count};
 }

 function splitPoint(game){
  return editingPoint ? !!editingPoint.sides : isScrimmage(game);
 }
 function renderChips(editable){
  const box=$('#stats-chips'),scroll=box.scrollTop,g=currentGame(),line=g?pointState(g).point?.line:null,internal=splitPoint(g),all=$('#stats-show-all');
  const roster=gameRoster(g);
  // Pools only narrow the picker. Confirmed points and supplements keep their actual players.
  const pool=pointMode&&!internal?g.lines?.[poolKeys[pointPool]]:null;
  $('.stats-roster-filter').hidden=!pointMode;
  box.hidden=!pointMode&&!pointState(g).open;
  const filter=pointMode?pool:line;
  all.hidden=!pointMode||internal||!filter?.length;
  all.setAttribute('aria-pressed',String(showAllPlayers));
  all.textContent=pointMode?(showAllPlayers?'返回 '+lineName(poolKeys[pointPool]):'全部队员'):(showAllPlayers?'仅本分阵容':'全部 '+roster.length+' 人');
  if(!roster.length){box.innerHTML='<p class="stats-empty">名单为空，先在「管理队员」里添加队员。</p>';return;}
  $('#stats-chip-search').placeholder=filter?.length&&!showAllPlayers?(pointMode?'搜索 '+lineName(poolKeys[pointPool]):'搜索本分队员'):'搜索盘名或号码';
  const players=roster.filter(p=>((pointMode&&showAllPlayers)||!filter?.length||filter.includes(p.id)||(pointMode&&pointSel.has(p.id)))&&(!chipQuery||(p.name+' '+(p.number??'')).toLowerCase().includes(chipQuery)));
  box.innerHTML=players.map(p=>{
   const role=pointMode?(pointSel.has(p.id)?'line':''):(p.id===sel.thrower?'thrower':p.id===sel.receiver?'receiver':p.id===sel.secondary?'secondary':'');
   const side=internal?(pointMode?(pointSides.a.has(p.id)?'a':pointSides.b.has(p.id)?'b':null):TeamMetrics.sideOf(pointState(g).point,p.id)):null;
   const badge=(side?side.toUpperCase()+'队'+(!pointMode&&role?'·':''):'')+(pointMode?(internal?'':role==='line'?'已选':''):role==='thrower'?(sel.receiver!=null?'传 / A':'已选'):role==='receiver'?(p.id===sel.secondary?'G + SA':'接 / G'):role==='secondary'?'SA':'');
   return '<button type="button" class="stats-chip'+(p.guest?' is-guest':'')+(side?' side-'+side:'')+(role?' is-'+role:'')+'" data-stats-chip="'+p.id+'" aria-label="'+matchBadge(p)+' '+esc(p.name)+(badge?'，'+badge:'')+'" title="'+esc(p.name)+'" aria-pressed="'+(!!role)+'"'+(editable&&(pointMode||(pointState(g).open&&(!internal||!!pointState(g).point?.sides)))?'':' disabled')+'><span class="stats-number">'+matchBadge(p)+'</span><span class="stats-chip-name">'+esc(p.name)+'</span>'+genderMark(p)+(badge?'<i>'+badge+'</i>':'')+'</button>';
  }).join('')||'<p class="stats-empty">没有匹配的队员，试试盘名或号码。</p>';
  box.scrollTop=scroll;
 }
 function renderPointUI(g,editable){
  const state=pointState(g),info=$('#stats-point-info'),btn=$('#rec-point'),setup=$('#stats-point-setup');
  const internal=splitPoint(g);$('#scrimmage-team-setup').hidden=!internal;$('#stats-recorder').classList.toggle('scrimmage-setting',internal&&pointMode);
  info.innerHTML=internal?(!state.point?.sides?'先选择两队本分上场队员与进攻方':state.open?'<b>第 '+state.count+' 分</b> · '+sideName(state.point.sides.offense)+'进攻开 · '+state.point.sides.a.length+' vs '+state.point.sides.b.length:'第 '+state.count+' 分已结束，可沿用阵容开始下一分'):!state.point?'先选上场阵容和开局攻防':state.open
   ?'<b>第 '+state.count+' 分</b> · '+(state.point.pool?state.point.pool.toUpperCase()+' Line · ':'')+(state.point.start==='defense'?'D 开':'O 开')+' · 场上 '+state.point.line.length+' 人'
   :'第 '+state.count+' 分已结束，点「新的一分」记录下一分阵容';
  if(editingPoint)info.textContent='第 '+pointOrdinal(g,editingPoint.seq)+' 分 · 修改上场阵容';
  const editButton=$('#rec-edit-point');
  editButton.hidden=!editable||pointMode||!state.point;
  editButton.textContent=state.open?'修改本分阵容':'修改上一分阵容';
  btn.textContent=internal&&!state.point?.sides?'选择两队阵容':!state.point?'设置上场阵容':'＋ 新的一分';btn.hidden=!editable||pointMode;
  setup.hidden=!pointMode;
  $('.stats-point-actions').hidden=!pointMode;
  if(pointMode){
   $$('[data-pick-side]').forEach(button=>{const side=button.dataset.pickSide,ids=[...pointSides[side]];button.disabled=!editable;button.setAttribute('aria-pressed',String(pointSide===side));button.setAttribute('aria-label','调整'+sideName(side)+'阵容，已选 '+ids.length+' 人');button.innerHTML='<strong>'+sideName(side)+' <small>'+ids.length+'/7</small></strong><span>'+esc(ids.map(id=>data.players.find(p=>p.id===id)?.name||'').join('、')||'点选下方队员')+'</span>';});
   $('#point-offense').textContent=internal?'A 攻 · B 防':'O 开 · 进攻';
   $('#point-defense').textContent=internal?'B 攻 · A 防':'D 开 · 防守';
   $('#point-offense').disabled=$('#point-defense').disabled=!editable;
   $('#point-offense').setAttribute('aria-pressed',String(pointStart==='offense'));
   $('#point-defense').setAttribute('aria-pressed',String(pointStart==='defense'));
   $('#point-setup-note').textContent=internal?'正在选 '+sideName(pointSide)+'：点队员加入或移除，可直接换队。':'点选本分上场队员（已选 '+pointSel.size+' 人）'+(state.point?' · 上一分'+(state.point.start==='defense'?'防守':'进攻')+'开':'');
   if(editingPoint){
    const count=internal?sideName(pointSide)+'已选 '+pointSides[pointSide].size+' 人':'已选 '+pointSel.size+' 人';
    $('#point-setup-note').textContent='修改第 '+pointOrdinal(g,editingPoint.seq)+' 分阵容 · '+count;
   }
   const pools=poolsFor(g),pick=$('#point-pools');
   pick.hidden=internal||!pools.length;
   pick.innerHTML=pools.map(k=>'<button type="button" data-pool="'+k+'" aria-pressed="'+(pointPool===k)+'">'+lineName(poolKeys[k])+'</button>').join('');
   if(!internal&&pools.length){
    const hint=g.lines?.[poolKeys[pointPool]]?.length?'可从全部队员补选':'从全部队员选择';
    $('#point-setup-note').textContent=(editingPoint?'修改第 '+pointOrdinal(g,editingPoint.seq)+' 分 · ':'')+'已选 '+pointSel.size+' 人 · '+hint;
   }
   $('#point-confirm').disabled=!editable||(internal?(!pointSides.a.size||!pointSides.b.size):!pointSel.size);$('#point-confirm').textContent=editingPoint?'保存阵容':internal?'开始这一分':'确认上场';
  }
 }
 function renderActions(editable,g){
  const state=pointState(g),internal=isScrimmage(g);
  const open=state.open&&(!internal||!!state.point.sides),live=canEdit()&&g.status==='live';
  const t=sel.thrower!=null,pair=sel.receiver!=null,sa=sel.secondary!=null;
  const allowed=editable&&open&&!pointMode;
  $('#rec-opponent-goal').hidden=internal||pointMode||!live||!open;
  $('#rec-opponent-goal').disabled=!allowed;
  $('.stats-actions').hidden=pointMode||!live||!open;
  $('#stats-recorder .stats-undo-row').hidden=pointMode||!live||(!open&&!g.events.length);
  $('#rec-turn strong').textContent=pair?'T 共同失误':'T 传盘失误';
  $('#rec-turn').hidden=sa;
  $('#rec-turn').disabled=!allowed||!t||sa;
  $('#rec-defense').hidden=$('#rec-drop').hidden=pair;
  $('#rec-defense').disabled=$('#rec-drop').disabled=!allowed||!t||pair;
  $('#rec-goal strong').textContent=sa?'G + A + SA 得分':pair?'G + A 得分':'G 得分 · 无助攻';
  $('#rec-goal').disabled=!allowed||!t;
  $('#rec-undo').disabled=!editable||!g.events.length;
  $('#rec-clear').hidden=!open;
  $('#rec-clear').disabled=!t||busy;
  const name=id=>gameRoster(g).find(p=>p.id===id)?.name||'';
  $('#stats-recorder-hint').textContent=!canEdit()?'开启编辑后可记录':g.status!=='live'?'比赛已结束':pointMode?'选择本分上场队员和攻防':!open?'选择阵容开始下一分':
   !t?'点一人记 T / D / G，配合得分按 A → G → SA 选人':
   !pair?name(sel.thrower)+' · 可再点接盘人':
   'A '+name(sel.thrower)+' → G '+name(sel.receiver)+(sa?' · SA '+name(sel.secondary):' · 可再选二助');
 }
 function renderBoxScore(g){
  const totals=TeamMetrics.summarize([g]).players,table=$('#stats-boxscore'),empty=$('#stats-boxscore-empty');
  const rows=gameRoster(g).filter(p=>totals[p.id]).map(p=>({p,t:totals[p.id]}));
  empty.hidden=!!rows.length;
  if(!rows.length){table.innerHTML='';return;}
  rows.sort((a,b)=>(b.t.goals+b.t.assists)-(a.t.goals+a.t.assists)||a.p.number-b.p.number);
  table.innerHTML='<thead><tr><th>队员</th>'+STATS.map(([k,t])=>'<th data-stat="'+k+'">'+t+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(({p,t})=>'<tr><th scope="row"><span class="stats-number">'+matchBadge(p)+'</span><span class="stats-table-name" title="'+esc(p.name)+'">'+esc(p.name)+'</span>'+genderMark(p)+'</th>'+metricCells(t)+'</tr>').join('')+'</tbody>';
 }
 function playTags(e,compact=false){
  const player=(code,id)=>'<span class="tag-player">'+TeamMetrics.badge(code)+' '+esc(playerName(id))+'</span>';
  if(e.kind==='goal'){
   const roles=[['SA',e.secondary],['A',e.from],['G',e.to]];
   return roles.filter(([,id])=>id!=null).map(([code,id])=>player(code,id)).join('<span class="chain-arrow" aria-hidden="true">→</span>');
  }
  if(e.kind==='defense')return player('D',e.from);
  if(e.kind==='turnover'){
   const label={both:'共同失误',thrower:'传盘失误',receiver:'接盘失误'}[TeamMetrics.faultOf(e)];
   const pair=[e.from,e.to].filter(id=>id!=null).map(id=>esc(playerName(id))).join(' → ');
   return '<span class="tag-player">'+TeamMetrics.badge('T')+' '+pair+'</span>'+(compact?'':'<span class="fault-label">'+label+'</span>');
  }
  return '';
 }
 function describe(e,pointNumber){
  if(e.kind==='opponent_goal')return '<em class="opponent-result">对方得分</em>';
  if(e.kind==='point')return '<em class="point">第 '+pointNumber+' 分 · '+(e.start==='defense'?'防守开':'进攻开')+' · 场上 '+(e.line||[]).map(id=>esc(playerName(id))).join('、')+'</em>';
  if(e.kind==='pass')return esc(playerName(e.from))+' <i>→</i> '+esc(playerName(e.to))+'<em>传盘</em>';
  return '<span class="play-chain">'+playTags(e)+'</span>';
 }
 function describePlain(e,pointNumber){
  if(e.kind==='opponent_goal')return '对方得分';
  if(e.kind==='point'&&e.sides)return '第 '+pointNumber+' 分阵容（A 队 '+e.sides.a.length+' 人，B 队 '+e.sides.b.length+' 人，'+sideName(e.sides.offense)+'进攻开）';
  if(e.kind==='point')return '第 '+pointNumber+' 分阵容（'+(e.start==='defense'?'防守开':'进攻开')+'，'+(e.line||[]).length+' 人）';
  if(e.kind==='pass')return playerName(e.from)+' → '+playerName(e.to)+' 传盘';
  if(e.kind==='goal')return [e.secondary!=null?'SA '+playerName(e.secondary):'',e.from!=null?'A '+playerName(e.from):'','G '+playerName(e.to)].filter(Boolean).join(' → ');
  if(e.kind==='turnover'){
   const label={both:'共同失误',thrower:'传盘失误',receiver:'接盘失误'}[TeamMetrics.faultOf(e)];
   return 'T '+label+' · '+[e.from,e.to].filter(id=>id!=null).map(playerName).join(' → ');
  }
  return 'D 防守成功 · '+playerName(e.from);
 }
 const pointOrdinal=(g,seq)=>g.events.filter(e=>e.kind==='point'&&e.seq<=seq).length;
 function eventRow(e){
  const editable=canEdit()&&currentGame()?.status==='live'&&['pass','goal','turnover','defense'].includes(e.kind);
  const button=editable?'<button type="button" class="quiet-btn play-edit-trigger" data-edit-play="'+e.seq+'" aria-label="修改'+esc(describePlain(e))+'">修改</button>':'';
  return '<div class="stats-event-row"><span class="stats-desc">'+describe(e)+'</span><time>'+clock(e.at)+'</time>'+button+'</div>';
 }
 function openPlayEditor(seq){
  const game=currentGame(),event=game?.events.find(e=>e.seq===seq);
  if(!canEdit()||busy||game?.status!=='live'||!event||!['pass','goal','turnover','defense'].includes(event.kind))return;
  const point=game.events.filter(e=>e.kind==='point'&&e.seq<seq).pop()||null;
  const container=$('#stats-game-page .stats-game-body');
  playEdit={gameId:game.id,event,point,scroll:container.scrollTop,pageY:window.scrollY||0,confirm:null};
  const options=gameRoster(game).map(p=>'<option value="'+p.id+'">'+esc(matchBadge(p)+' '+p.name)+'</option>').join('');
  const goal=event.kind==='goal',turn=event.kind==='turnover',defense=event.kind==='defense';
  const optional='<option value="">不记录</option>';
  for(const [id,value] of [['#play-thrower',event.from],['#play-receiver',event.to],['#play-secondary',event.secondary]]){
   const field=$(id);
   field.required=id==='#play-thrower'?!(turn||(goal&&event.quick)):id==='#play-receiver'&&!defense&&!turn;
   field.innerHTML=(field.required?'':optional)+options;
   field.value=String(value??'');
  }
  $('#play-fault-field').hidden=!turn;
  $('#play-fault').value=turn?TeamMetrics.faultOf(event):'thrower';
  $('#play-secondary-field').hidden=!goal;
  $('#play-receiver').closest('label').hidden=defense;
  $('#play-thrower-label').textContent=defense?'D 防守队员':goal?'A 助攻':'传盘人';
  $('#play-receiver-label').textContent=goal?'得分队员':'接盘人';
  const label={pass:'传盘',goal:'得分',defense:'防守',turnover:'失误'}[event.kind];
  $('#play-edit-title').textContent=(point?'第 '+pointOrdinal(game,seq)+' 分 · ':'')+'修改'+label+'记录';
  $('#play-edit-note').textContent='';
  $('#play-edit-save').textContent='保存修改';
  renderLog(game);
  container.scrollTop=0;
  window.scrollTo(0,0);
  $('#play-edit-title').focus({preventScroll:true});
 }
 function closePlayEditor(){
  const draft=playEdit;
  playEdit=null;
  if(!draft||currentGame()?.id!==draft.gameId)return;
  renderLog(currentGame());
  $('#stats-game-page .stats-game-body').scrollTop=draft.scroll;
  window.scrollTo(0,draft.pageY);
  $('[data-edit-play="'+draft.event.seq+'"]')?.focus({preventScroll:true});
 }
 async function savePlay(event){
  event.preventDefault();
  const draft=playEdit,game=currentGame();
  if(!draft||busy||game?.id!==draft.gameId||!canEdit())return;
  const read=s=>Number($(s).value)||null;
  const from=read('#play-thrower'),to=read('#play-receiver');
  const note=$('#play-edit-note');
  const body={from,to,expected:draft.event,expectedPoint:draft.point,confirm:draft.confirm};
  if(draft.event.kind==='goal')body.secondary=read('#play-secondary');
  if(draft.event.kind==='turnover')body.fault=$('#play-fault').value;
  if(from===to){note.textContent='请选择队员，传接盘不能是同一人。';return;}
  if(body.secondary!=null&&(!from||body.secondary===from)){note.textContent='二助需要有助攻队员，且两人不能相同。';return;}
  if(body.fault&&((body.fault!=='receiver'&&!from)||(body.fault!=='thrower'&&!to))){note.textContent='请选择对应的失误队员。';return;}
  const result=await mutate('stats/games/'+game.id+'/events/'+draft.event.seq,{method:'PUT',body:JSON.stringify(body)},r=>{
   if(r.preview||!r.event)return;
   const match=findGameContainer(game.id);
   if(!match)return;
   match.events=match.events.map(e=>{
    if(e.seq===r.event.seq)return r.event;
    if(r.point&&e.seq===r.point.seq)return r.point;
    return e;
   });
  },false,error=>{if(playEdit===draft)note.textContent=error.message;});
  if(!result||playEdit!==draft)return;
  if(result.preview){
   const change=result.preview,lines=[];
   draft.confirm=change;
   if(change.removed.length)lines.push('移出本分阵容：'+change.removed.map(playerName).join('、'));
   if(change.added.length)lines.push('加入本分阵容：'+change.added.map(playerName).join('、'));
   if(change.side&&change.side!==draft.event.side)lines.push('这条记录将计入'+sideName(change.side));
   note.textContent=lines.join('。')+'。';
   $('#play-edit-save').textContent='确认并保存';
  }else{
   closePlayEditor();
   deps.toast('已更新这条记录和本场统计。');
  }
 }
 function renderLog(g){
  const box=$('#stats-event-log');
  if(playEdit&&(playEdit.gameId!==g.id||g.status!=='live'||!canEdit()))playEdit=null;
  $('#stats-play-edit').hidden=!playEdit;
  box.hidden=!!playEdit;
  for(const selector of ['#play-edit-save','#play-edit-cancel','#play-thrower','#play-receiver','#play-secondary','#play-fault'])$(selector).disabled=busy;
  if(playEdit)return;
  const expanded=new Map([...box.querySelectorAll('[data-point-key]')].map(el=>[el.dataset.pointKey,el.open]));
  $('#play-legend').hidden=!g.events.length;
  if(!g.events.length){box.innerHTML='<p class="stats-empty">每一分的得分结果会显示在这里；点开一分可看阵容与关键事件。</p>';return;}
  const {groups,loose}=TeamMetrics.groupPoints(g);
  $('#play-legend').innerHTML=[['T','失误'],['D','防守'],['SA','二助'],['A','助攻'],['G','得分']].map(([code,label])=>'<span>'+TeamMetrics.badge(code)+label+'</span>').join('');
  let html='';
  if(loose.length)html+='<details class="stats-point-group loose" data-point-key="loose"'+(expanded.get('loose')?' open':'')+'><summary><span class="stats-point-title">未记录阵容的记录</span><span class="stats-point-meta">'+loose.length+' 条</span></summary><div class="stats-point-body">'+loose.map(eventRow).join('')+'</div></details>';
  groups.forEach((grp,i)=>{
   const n=i+1,goal=grp.events.find(e=>e.kind==='goal'||e.kind==='opponent_goal'),hasGoal=!!goal,isLast=i===groups.length-1;
   const live=!hasGoal&&isLast&&g.status==='live';
   const result=goal?.kind==='opponent_goal'?'<em class="opponent-result">对方得分</em>':hasGoal?'<em class="us">'+(isScrimmage(g)?(goal.side?sideName(goal.side)+'得分':'未分队得分'):'我方得分')+'</em>':live?'<em class="livebit">进行中</em>':'<em class="unrecorded">未记录结果</em>';
   const start=grp.point.sides?sideName(grp.point.sides.offense)+'进攻开':(grp.point.pool?grp.point.pool.toUpperCase()+' Line · ':'')+(grp.point.start==='defense'?'D 开':'O 开');
   const keyPlays=grp.events.filter(e=>['turnover','goal','defense'].includes(e.kind));
   const recap=keyPlays.slice(-3).map(e=>'<span class="play-chain">'+playTags(e,true)+'</span>').join('')+
    (keyPlays.length>3?'<span class="fault-label">另 '+(keyPlays.length-3)+' 条</span>':'');
   const passes=grp.events.filter(e=>e.kind==='pass');
   const key=String(grp.point.seq),open=expanded.has(key)?expanded.get(key):live;
   html+='<details class="stats-point-group" data-point-key="'+key+'"'+(open?' open':'')+'><summary><span class="stats-point-title">第 '+n+' 分</span>'+result+'<span class="stats-point-meta">'+start+' · '+grp.point.line.length+' 人</span>'+(recap?'<span class="point-recap">'+recap+'</span>':'')+'</summary>'
    +'<div class="stats-point-body"><div class="point-roster"><div>'+(grp.point.sides?['a','b'].map(side=>'<div class="stats-point-line"><b>'+sideName(side)+' · '+(grp.point.sides.offense===side?'进攻开':'防守开')+'</b>'+grp.point.sides[side].map(id=>esc(playerName(id))).join('、')+'</div>').join(''):'<div class="stats-point-line"><b>上场</b>'+(grp.point.line.map(id=>esc(playerName(id))).join('、')||'未记录')+'</div>')+'</div>'
    +(canEdit()&&g.status==='live'?'<button type="button" class="quiet-btn point-log-edit" data-edit-line="'+key+'" aria-label="修改第 '+n+' 分阵容">修改阵容</button>':'')
    +(!hasGoal&&!isScrimmage(g)&&canEdit()&&g.status==='live'?'<button type="button" class="quiet-btn point-log-edit" data-opponent-point="'+key+'" aria-label="第 '+n+' 分记为对方得分">记为对方得分</button>':'')
    +'</div>'+(grp.events.length?grp.events.filter(e=>e.kind!=='pass').map(eventRow).join(''):'<p class="stats-empty">本分还没有关键事件。</p>')
    +(passes.length?'<details class="legacy-passes"><summary>历史传盘 · '+passes.length+' 手</summary>'+passes.map(eventRow).join('')+'</details>':'')+'</div></details>';
  });
  box.innerHTML=html;
 }
 function renderVideo(g){
  const link=$('#stats-game-video-link');
  if(g.video){link.hidden=false;link.href='#';}else{link.hidden=true;link.removeAttribute('href');}
 }
 function discussionVisible(kind,pane){
  const page=$(kind==='games'?'#stats-game-page':'#training-page');
  return pane==='comments'&&!page.hidden&&active()&&!document.hidden&&!document.querySelector('dialog[open]');
 }
 function renderComments(g){
  const parent=parentTraining(g.id);
  renderDiscussion('games',parent?TeamMetrics.trainingReview(parent,g):g,gamePane);
 }
 function renderGame(){
  const g=currentGame();
  if(!g){missingPage('games');return;}
  const editable=canEdit()&&g.status==='live'&&!busy;
  if(pointMode&&!editingPoint&&pointPool==='c'&&!poolsFor(g).includes('c')){
   pointPool='a';
   pointSel=poolDrafts.a;
   showAllPlayers=false;
   clearChipSearch();
  }
  const allowGuest=canEdit()&&g.status==='live'&&!isScrimmage(g);
  $('#stats-guest-open').hidden=!allowGuest;
  const guestForm=$('#stats-guest-form');
  if(!allowGuest||guestForm.dataset.game!==g.id)guestForm.hidden=true;
  $('#stats-guest-save').disabled=!editable;
  syncGamePane();
  $('#stats-game-title').textContent=g.name;
  $('#stats-game-sub').textContent=gameDate(g)+(isScrimmage(g)?' · 队内对抗':g.opponent?' · vs '+g.opponent:'')+' · '+(g.status==='live'?'进行中':'已结束');
  renderVideo(g);
  $('#stats-game-status').textContent=g.status==='live'?'结束比赛':'重新开始';
  $('#stats-game-status').hidden=!canEdit();$('#stats-game-date-edit').hidden=!canEdit();$('.stats-game-more').hidden=!canEdit();
  const internal=isScrimmage(g),score=TeamMetrics.score(g);$('#stats-score-label').textContent=internal?'A 队':'我们';$('#stats-score-b-box').hidden=false;$('#stats-score-b-label').textContent=internal?'B 队':'对方';const formal=TeamMetrics.formalScore(g);$('#stats-score-b').textContent=internal?score.b:formal.opponent;$('#stats-score-us').textContent=internal?score.a:formal.us;$('#stats-score-unassigned').hidden=!internal||!score.unassigned;$('#stats-score-unassigned').textContent=score.unassigned+' 次历史得分未分队';
  const latest=g.events.filter(e=>['turnover','goal','defense','opponent_goal'].includes(e.kind)).slice(-3).reverse();
  $('#recent-plays').hidden=pointMode||!latest.length;
  $('#recent-plays').innerHTML='<h3>最近记录</h3>'+latest.map(e=>'<div>'+describe(e)+'<time>'+clock(e.at)+'</time></div>').join('');
  $('#stats-recorder').classList.toggle('between-points',!pointMode&&!pointState(g).open);
  $('#stats-event-count').textContent=g.events.length+' 条记录 · '+pointState(g).count+' 分';
  renderChips(editable);renderPointUI(g,editable);renderActions(editable,g);renderBoxScore(g);renderLog(g);renderComments(g);
 }
 function renderPlayers(){
  const box=$('#stats-players-list'),scroll=box.scrollTop;
  box.innerHTML=data.players.length?data.players.map(p=>'<div class="stats-player-row'+(p.id===editingId?' is-editing':'')+'"><span class="stats-number">#'+p.number+'</span><strong>'+esc(p.name)+'</strong><span class="stats-gender '+(p.gender==='female'?'f':'m')+'">'+(p.gender==='female'?'女':p.gender==='male'?'男':'未设置')+'</span><small class="team-login-ready">'+(p.loginReady?'已设口令':'待设口令')+'</small><button type="button" class="quiet-btn" data-stats-edit="'+p.id+'">修改</button><button type="button" class="quiet-btn danger-text" data-stats-delete="'+p.id+'">删除</button></div>').join(''):'<p class="stats-empty">还没有队员。在上方填好盘名、号码和性别后点「添加队员」。</p>';
  box.scrollTop=scroll;$('#stats-player-save').textContent=editingId?'保存修改':'添加队员';$('#stats-player-password').required=!editingId;$('#stats-player-cancel').hidden=!editingId;
 }
 function renderAll(){renderMeta();renderAverages();renderGames();renderPlayers();renderTrainingsPanel();if(!$('#stats-game-page').hidden)renderGame();if(!$('#training-page').hidden)renderTraining();teamHub?.render();messagesUI?.update();}
 function discussionCount(t){
  const n=[t,...t.games].reduce((sum,item)=>sum+item.comments.filter(c=>!c.deleted).length,0);
  return n?' · '+n+' 条发言':'';
 }
 function renderTrainingsPanel(){
  const meta=$('#trainings-meta');if(!meta)return;
  meta.textContent=!loaded&&error?'连接失败：'+error:(!loaded?'正在加载…':data.trainings.length+' 次训练 · '+data.players.length+' 名队员'+(canEdit()?'':' · 查看模式'));
  $('#trainings-new').disabled=!loaded&&!error;$('#trainings-new').hidden=!canEdit();
  const box=$('#trainings-list'),empty=$('#trainings-empty');
  empty.hidden=!!data.trainings.length;
  box.innerHTML=data.trainings.map(t=>activityCard({attribute:'data-training-card',id:t.id,unread:notifications.trainings[t.id],name:t.name,status:t.status,label:trainingStatus[t.status]||'训练',heldOn:t.heldOn,meta:t.drills.length+' 个 Drill · '+t.games.length+' 场训练赛'+discussionCount(t),count:t.attendees.length,unit:'出勤'})).join('');
 }
 function renderAttendance(t,editable){
  const note=$('#training-attendance-note');
  note.textContent=!data.players.length?'先在盘队中心添加队员':editable?'点选本次出勤的队员，保存后计入出勤率':'查看模式 · 出勤由编辑者记录';
  $('#training-attendance-chips').innerHTML=data.players.length?data.players.map(p=>{
   const on=attendSel.has(p.id);
   return '<button type="button" class="stats-chip'+(on?' is-line':'')+'" data-attend-chip="'+p.id+'" aria-pressed="'+on+'"'+(editable?'':' disabled')+'><span class="stats-number">#'+p.number+'</span><span class="stats-chip-name">'+esc(p.name)+'</span>'+genderMark(p)+(on?'<i>出勤</i>':'')+'</button>';
  }).join(''):'<p class="stats-empty">名单为空。</p>';
  $('#training-attendance-save').hidden=!editable||!attendDirty;
  $('#training-attendance-save').disabled=busy;
  $('#training-attendance-hint').textContent=editable?'已选 '+attendSel.size+' / '+data.players.length+' 人':'';
 }
 function renderWarmup(t){
  const ta=$('#training-warmup'),dirty=ta.value!==t.warmup;
  if(document.activeElement!==ta&&!dirty)ta.value=t.warmup;
  ta.readOnly=!canEdit();
  $('#training-warmup-save').hidden=!canEdit();$('#training-warmup-save').disabled=busy||!dirty;
  $('#training-warmup-save').textContent=dirty?'保存热身 ·':'保存热身';
 }
 function renderDrills(t){
  drillJournal?.renderTraining($('#training-drills'),t,canEdit()&&!busy,revision);
  $('#training-drill-add').hidden=!canEdit();$('#training-drill-add').disabled=busy;
 }
 function renderTrainingGames(t){
  $('#training-games').innerHTML=t.games.length?TeamMetrics.gamesByDate(t.games).map(gameCard).join(''):'<p class="stats-empty">还没有训练赛。点「添加训练赛」记录队内对抗。</p>';
  $('#training-game-add').hidden=!canEdit();$('#training-game-add').disabled=busy;
  const count=t.games.reduce((n,g)=>n+(notifications.games?.[g.id]||0),0);
  TeamDiscussion.setTabUnread($('#training-tab-games'),'训练赛',count);
 }
 function applyNotifications(summary){notifications=summary||{unread:0,trainings:{}};renderAll();}
 function renderDiscussion(kind,entry,pane){
  const game=kind==='games',visible=discussionVisible(kind,pane);
  discussionUI?.render($(game?'#game-discussion':'#training-discussion'),kind,entry,visible);
  discussionUI?.syncUnread($(game?'#stats-tab-comments':'#training-tab-comments'),kind,entry,visible);
  if(!visible||!me||readingTraining)return;
  // Mark only the notifications represented in this view, never a sibling game's.
  const ids=new Set(entry.comments.map(c=>c.id));
  const commentIds=notifications.commentIds?.filter(id=>ids.has(id)).slice(0,400);
  if(commentIds&&!commentIds.length)return;
  const unread=kind==='games'?notifications.games?.[entry.id]:(notifications.trainingComments?notifications.trainingComments[entry.id]:notifications.trainings[entry.id]);
  if(!commentIds&&!unread)return;
  const actor=me.id,context=commentIds?{commentIds}:game?{gameId:entry.id}:{trainingId:entry.id};
  readingTraining=actor;
  deps.api('stats/notifications/read',{method:'POST',body:JSON.stringify(context)}).then(result=>{
   if(me?.id===actor)applyNotifications(result.summary);
  }).catch(error=>deps.toast(error.message)).finally(()=>readingTraining=null);
 }
 function renderTrainingComments(t){renderDiscussion('trainings',TeamMetrics.trainingReview(t),trainingPane);}
 function renderReflections(t){
  if(trainingPane==='reflections')reflections.render(t,revision);
  else reflections.hide();
 }
 function renderTraining(){
  const t=currentTraining();
  if(!t){missingPage('trainings');return;}
  const editable=canEdit()&&!busy;
  $('#training-title').textContent=t.name;
  $('#training-sub').textContent=t.heldOn+' · '+(trainingStatus[t.status]||'')+' · 出勤 '+t.attendees.length+'/'+data.players.length+' 人 · '+t.games.length+' 场训练赛';
  $('#training-more').hidden=!canEdit();$('#team-training-date-edit').hidden=!canEdit();syncTrainingPane();
  renderAttendance(t,editable);renderWarmup(t);renderDrills(t);renderTrainingGames(t);renderTrainingComments(t);renderReflections(t);
 }
 // Detail pages share the workspace header. Only short forms use the dialog stack.
 let pendingRoute=null;
 const baseRoute=section=>section==='dashboard'?'#team':'#team/'+section;
 const trainingRoute=id=>'#team/trainings/'+encodeURIComponent(id);
 const gameRoute=id=>'#team/games/'+encodeURIComponent(id);
 // On a phone the detail header replaces the global one. Keep the same
 // account button so its unread badge and administrator state stay in sync.
 const compactHeader=window.matchMedia('(max-width:600px)');
 function placeAccount(){
  const target=compactHeader.matches&&$('.team-detail:not([hidden]) .stats-game-head-actions');
  const host=target||$('.topbar .header-actions'),button=$('#stats-login');
  if(button.parentElement!==host)host.append(button);
 }
 function showPage(id){
  for(const page of $$('.team-detail'))page.hidden=page.id!==id;
  $('#team-overview').hidden=!!id;
  document.body.classList.toggle('team-detail-open',!!id);
  placeAccount();
  if(id!=='stats-game-page'){
   discussionUI?.stop($('#game-discussion'));
   openGameId=null;editingPoint=null;playEdit=null;pointMode=false;pointSel=new Set();sel={thrower:null,receiver:null,secondary:null};
  }
  if(id!=='training-page'){discussionUI?.stop($('#training-discussion'));reflections?.hide();}
  if(!id){openTrainingId=null;attendSel=new Set();attendDirty=false;}
  $$('.team-detail .more-menu').forEach(menu=>menu.open=false);
 }
 function leave(){pendingRoute=null;showPage(null);}
 function visit(hash){
  const from=window.location.hash;
  if(from!==hash){
   // The destination replaces the list in the DOM before native scroll restoration.
   const teamScroll=window.scrollY||0;
   const paneScroll=$('.team-detail:not([hidden]) .stats-game-body')?.scrollTop||0;
   browserHistory('replaceState',{...window.history.state,teamScroll,paneScroll},'',from);
   browserHistory('pushState',{teamFrom:from},'',hash);
  }
  if(active())navigate(hash);
  else deps.openTeam(hash);
 }
 function parentTraining(gameId){
  return data.trainings.find(t=>t.games.some(g=>g.id===gameId));
 }
 function back(){
  const from=window.history.state?.teamFrom;
  if(from?.startsWith('#team')||typeof from==='string'&&window.location.hash==='#team/messages'){browserHistory('go',-1);return;}
  const parent=openGameId&&parentTraining(openGameId);
  const section=window.location.hash.split('/')[1];
  const target=parent?trainingRoute(parent.id)+'/games':['games','trainings'].includes(section)?baseRoute(section):'#team';
  browserHistory('replaceState',null,'',target);
  navigate(target);
 }
 function missingPage(kind){
  const target=baseRoute(kind);
  browserHistory('replaceState',null,'',target);
  navigate(target);
  deps.toast(kind==='games'?'这场比赛已被删除。':'这次训练已被删除。');
 }
 function changePane(pane){
  const game=!$('#stats-game-page').hidden;
  const path=game?gameRoute(openGameId):trainingRoute(openTrainingId);
  browserHistory('replaceState',{...window.history.state,teamScroll:0,paneScroll:0},'',path+'/'+pane);
  if(game){gamePane=pane;syncGamePane();renderComments(currentGame());}
  else{trainingPane=pane;syncTrainingPane();renderTrainingComments(currentTraining());renderReflections(currentTraining());}
  $(game?'#stats-game-page .stats-game-body':'#training-body').scrollTop=0;
  window.scrollTo(0,0);
 }
 function navigate(hash){
  pendingRoute=null;
  const [,section,id,pane]=hash==='#trainings'?['','trainings']:hash.split('/');
  const training=section==='trainings'&&id,game=section==='games'&&id;
  const {teamFrom:from,teamScroll=0,paneScroll=0}=window.history.state||{};
  if(!training&&!game&&section!=='messages'){
   leave();teamHub.navigate(section||'dashboard',false);
   document.title='盘队中心 · Tiga';
   window.scrollTo(0,teamScroll);
   return;
  }
  if(!loaded){pendingRoute=hash;return;}
  const label=from==='#team/messages'?'返回消息':from==='#team'?'返回看板':
   from?.startsWith('#team/trainings/')?'返回训练赛':game?'返回比赛列表':'返回训练列表';
  let title;
  if(training){
   const t=data.trainings.find(item=>encodeURIComponent(item.id)===id);
   if(!t){missingPage(section);return;}
   if(openTrainingId!==t.id){
    openTrainingId=t.id;attendSel=new Set(t.attendees);attendDirty=false;
    $('#training-warmup').value=t.warmup;
   }
   trainingPane=$$('[data-training-tab]').some(b=>b.dataset.trainingTab===pane)?pane:'plan';
   showPage('training-page');
   $('#training-close').setAttribute('aria-label',label);
   renderTraining();
   $('#training-body').scrollTop=paneScroll;
   title=$('#training-title');
  }else if(game){
   const g=findGameContainer(id);
   if(!g){missingPage(section);return;}
   showPage('stats-game-page');
   $('#stats-game-close').setAttribute('aria-label',!from&&parentTraining(g.id)?'返回训练赛':label);
   $('#stats-guest-form').hidden=true;
   playEdit=null;editingPoint=null;openGameId=g.id;sel={thrower:null,receiver:null,secondary:null};pointMode=false;pointSel=new Set();
   gamePane=$$('[data-stats-tab]').some(b=>b.dataset.statsTab===pane)?pane:g.status==='finished'?'box':'record';
   clearChipSearch();showAllPlayers=false;$('#stats-event-log').innerHTML='';
   renderGame();
   $('#stats-game-page .stats-game-body').scrollTop=paneScroll;
   title=$('#stats-game-title');
  }else{
   if(!me){browserHistory('replaceState',null,'','#team');navigate('#team');return;}
   showPage('team-notifications-page');
   messagesUI.open();
   title=$('#team-notifications-title');
  }
  document.title=title.textContent+' · 盘队中心 · Tiga';
  title.focus({preventScroll:true});
  window.scrollTo(0,teamScroll);
 }
 function openTraining(id){visit(trainingRoute(id));}
 function openGame(id){visit(gameRoute(id));}
 function openDrillPicker(){
  const t=currentTraining();
  if(!t)return;
  const have=new Set(t.drills.map(d=>d.id)),drills=(deps.getDrills?.()||[]).filter(d=>!have.has(d.id));
  $('#drill-picker-list').innerHTML=drills.length?drills.map(d=>'<div class="drill-picker-item"><span class="stats-drill-icon" aria-hidden="true">▶</span><div class="drill-picker-copy"><strong>'+esc(d.name)+'</strong>'+(d.summary?'<small>'+esc(d.summary)+'</small>':'')+'</div><button type="button" class="quiet-btn" data-drill-pick="'+esc(d.id)+'">添加</button></div>').join(''):'<p class="stats-empty">训练库里还没有可添加的 Drill，或都已添加。先在战术库新建 Drill。</p>';
  $('#drill-picker-dialog').showModal();$('#drill-picker-title').focus({preventScroll:true});
 }

 function render(){
  renderAll();
  if(!loaded&&!inflight)refresh();
 }
 let identityEpoch=0;
 function setMember(next, themes, themeVersion){
  if((me?.id||0)!==(next?.id||0)){
   identityEpoch++;
   revision=-1;
   discussionUI?.reset();reflections?.reset();
   for(const item of [...data.games,...data.trainings,...data.trainings.flatMap(t=>t.games)]){
    item.comments=item.comments.filter(c=>!c.privateAudience);
    if('hasReflection' in item)item.hasReflection=false;
   }
   notifications={unread:0,trainings:{}};
  }
  me=next;
  window.ThemeShop?.sync(me, themes, themeVersion);
 }
 function signalMemberChange(){
  try{localStorage.setItem('tiga:member-changed',String(Date.now()));}catch{}
 }
 async function refresh(force=false){
  if(inflight){await inflight;if(!force)return;}
  if(force)revision=-1;
  inflight=(async()=>{try{
   const epoch=identityEpoch,themeVersion=window.ThemeShop?.version,editorAtStart=canEdit();
   const d=await deps.api('stats'+(revision>=0?'?revision='+revision+'&viewer='+(me?.id||0):''));
   if(epoch!==identityEpoch)return;
   error='';
   if('me' in d)setMember(d.me,d.themes,themeVersion);notifications=d.notifications||{unread:0,trainings:{}};
   if(editorAtStart===canEdit()&&typeof d.canEdit==='boolean'&&deps.syncCanEdit)deps.syncCanEdit(d.canEdit);
   if(!d.unchanged){
    const previous=currentGame();
    data={players:d.players||[],games:d.games||[],trainings:d.trainings||[]};
    revision=d.revision;
    const next=currentGame();
    // A second scorer may have started a different point while we were choosing players.
    if(previous&&next&&!busy&&(sel.thrower!=null||pointMode&&!editingPoint)&&
       (previous.events.at(-1)?.seq!==next.events.at(-1)?.seq||
        JSON.stringify(pointState(previous).point)!==JSON.stringify(pointState(next).point))){
     sel={thrower:null,receiver:null,secondary:null};
     if(pointMode)cancelPoint();
     deps.toast('本场记录已更新，请重新选择队员。');
    }
   }
   loaded=true;
   if(d.unchanged&&!active()&&!pendingRoute){teamHub?.renderHeader();messagesUI?.update();return;}
   renderAll();if(pendingRoute)navigate(pendingRoute);
  }catch(e){error=e.message;if(!loaded)renderAll();}finally{inflight=null;}})();
  return inflight;
 }
 function apply(res){
  if(res.revision!=null){if(res.revision!==revision+1)revision=-1;else revision=res.revision;}
  return res;
 }
 async function mutate(path,options,onDone,playerAuth,onError){
  if(busy)return null;busy=true;if(!$('#stats-game-page').hidden)renderGame();if(!$('#training-page').hidden)renderTraining();
  try{
   const res=apply(await deps.api(path,options));
   onDone?.(res);renderAll();return res;
  }catch(e){
   deps.toast(e.message);
   onError?.(e);
   if(e.status===401&&!playerAuth)deps.onUnauthorized?.();
   return null;
  }finally{busy=false;renderAll();}
 }
 const sortPlayers=()=>data.players.sort((a,b)=>a.number-b.number||a.id-b.id);

 function tapChip(id){
  if(busy||!canEdit())return;id=Number(id);
  if(pointMode){if(splitPoint(currentGame())){const chosen=pointSides[pointSide],other=pointSides[pointSide==='a'?'b':'a'];if(chosen.has(id))chosen.delete(id);else{if(chosen.size>=7){deps.toast('每队每分最多上场 7 人。');return;}const moved=other.delete(id);chosen.add(id);if(moved)deps.toast('已将 '+playerName(id)+' 移到'+sideName(pointSide));}pointSel=new Set([...pointSides.a,...pointSides.b]);}else pointSel.has(id)?pointSel.delete(id):pointSel.add(id);}
  else{
   const game=currentGame(),state=pointState(game);
   if(!state.open||!state.point.line.includes(id))return;
   const side=pid=>TeamMetrics.sideOf(state.point,pid);
   if(sel.thrower==null||side(sel.thrower)!==side(id))sel={thrower:id,receiver:null,secondary:null};
   else if(sel.thrower===id)sel={thrower:null,receiver:null,secondary:null};
   else if(sel.receiver==null)sel.receiver=id;
   else if(sel.secondary===id)sel.secondary=null;
   else if(sel.receiver===id)sel={thrower:sel.thrower,receiver:null,secondary:null};
   else sel.secondary=id;
  }
  renderChips(true);renderPointUI(currentGame(),true);renderActions(true,currentGame());
 }
 function beginPoint(point=null){
  const g=currentGame();
  if(!g||g.status!=='live'||busy||!canEdit())return;
  $('#point-error').textContent='';
  editingPoint=point;
  pointReturnPane=gamePane;
  const body=$('#stats-game-page .stats-game-body');
  pointReturnScroll=point&&gamePane==='log'?{top:body.scrollTop,y:window.scrollY||0}:null;
  gamePane='record';
  const last=point||pointState(g).point;
  pointMode=true;pointSide='a';pointSides={a:new Set(last?.sides?.a||[]),b:new Set(last?.sides?.b||[])};pointSel=new Set(splitPoint(g)?[...pointSides.a,...pointSides.b]:last?.line||[]);clearChipSearch();
  const lastEvent=pointState(g).result;
  pointStart=last?.start||'offense';
  if(!point&&lastEvent?.kind==='opponent_goal')pointStart='offense';
  if(!point&&lastEvent?.kind==='goal'){
   if(!isScrimmage(g)||lastEvent.side==='a')pointStart='defense';
   else if(lastEvent.side==='b')pointStart='offense';
  }
  const pools=poolsFor(g);
  const assigned=pools.find(k=>g.lines?.[poolKeys[k]]?.length);
  pointPool=point?(point.pool??null):pools.includes(last?.pool)?last.pool:assigned||pools[0]||null;
  poolDrafts=!point&&pointPool?Object.fromEntries(pools.map(k=>[k,new Set()])):null;
  if(poolDrafts){
   // Preserve the previous lineup when no pre-game groups have members yet.
   if(!assigned)poolDrafts[pointPool]=pointSel;
   pointSel=poolDrafts[pointPool];
  }
  showAllPlayers=false;$('#stats-chips').scrollTop=0;
  sel={thrower:null,receiver:null,secondary:null};
  renderGame();
  if(pointReturnScroll){body.scrollTop=0;window.scrollTo(0,0);}
 }
 function restorePointScroll(){
  if(!pointReturnScroll||gamePane!=='log')return;
  $('#stats-game-page .stats-game-body').scrollTop=pointReturnScroll.top;
  window.scrollTo(0,pointReturnScroll.y);
  pointReturnScroll=null;
 }
 async function confirmPoint(){
  const g=currentGame();
  const internal=splitPoint(g);if(internal&&(!pointSides.a.size||!pointSides.b.size)){deps.toast('请分别为 A、B 两队选择至少一名上场队员。');return;}
  if(!g||!pointSel.size){deps.toast('请至少选择一名上场队员。');return;}
  const line=[...pointSel],start=pointStart,body=internal?{kind:'point',sides:{a:[...pointSides.a],b:[...pointSides.b],offense:start==='offense'?'a':'b'}}:{kind:'point',line,start};
  const original=editingPoint;
  // Editing a historical point must not silently relabel an ungrouped or retired line.
  if(!internal&&(!original||pointPool!==(original.pool??null)))body.pool=pointPool;
  if(!original){body.quick=true;body.expectedTail=g.events.at(-1)?.seq||0;}
  const path='stats/games/'+g.id+(original?'/points/'+original.seq:'/events');
  if(original)body.expected=original;
  $('#point-error').textContent='';
  const res=await mutate(path,{method:original?'PUT':'POST',body:JSON.stringify(body)},r=>{
   const match=findGameContainer(g.id);
   if(!match)return;
   if(original)match.events=match.events.map(e=>e.seq===original.seq?r.event:e);
   else match.events.push(r.event);
   if(currentGame()?.id!==g.id)return;
   if(original)gamePane=pointReturnPane;
   editingPoint=null;pointMode=false;pointSel=new Set();showAllPlayers=false;clearChipSearch();
  },false,error=>{
   if(currentGame()?.id===g.id&&pointMode&&editingPoint===original)$('#point-error').textContent=error.message;
  });
  if(res&&original&&currentGame()?.id===g.id)restorePointScroll();
  if(res)deps.toast(original?'已更新第 '+pointOrdinal(g,original.seq)+' 分阵容':'已记录第 '+pointState(g).count+' 分阵容。');
 }
 function cancelPoint(){if(editingPoint)gamePane=pointReturnPane;editingPoint=null;pointMode=false;pointSel=new Set();clearChipSearch();renderGame();restorePointScroll();}
 async function recordOpponentGoal(pointSeq){
  const g=currentGame();
  if(!g||isScrimmage(g)||g.status!=='live'||busy||!canEdit())return;
  const body={kind:'opponent_goal',pointSeq,expectedTail:g.events.at(-1)?.seq||0};
  const result=await mutate('stats/games/'+g.id+'/events',{method:'POST',body:JSON.stringify(body)},r=>{
   const match=findGameContainer(g.id);
   if(!match)return;
   match.events.push(r.event);
   if(currentGame()?.id===g.id&&(pointState(match).point?.seq??null)===pointSeq)sel={thrower:null,receiver:null,secondary:null};
  });
  if(result)deps.toast('已记对方得分 · '+formalScoreText(findGameContainer(g.id)||g));
 }
 async function record(kind,fault){
  const g=currentGame();
  if(!g||g.status!=='live'||sel.thrower==null||!canEdit()||pointMode||busy)return;
  const state=pointState(g);
  if(!state.open)return;
  const body={kind,quick:true,expectedPoint:state.point,expectedTail:g.events.at(-1)?.seq||0};
  if(kind==='goal'){
   body.from=sel.receiver==null?null:sel.thrower;
   body.to=sel.receiver??sel.thrower;
   body.secondary=sel.secondary;
  }else if(kind==='turnover'){
   body.fault=sel.receiver!=null?'both':fault;
   body.from=body.fault==='receiver'?null:sel.thrower;
   body.to=body.fault==='receiver'?sel.thrower:sel.receiver;
  }else body.from=sel.thrower;
  const res=await mutate('stats/games/'+g.id+'/events',{method:'POST',body:JSON.stringify(body)},r=>{
   const match=findGameContainer(g.id);
   if(!match)return;
   match.events.push(r.event);
   if(currentGame()?.id===g.id)sel={thrower:null,receiver:null,secondary:null};
  });
  if(res&&currentGame()?.id===g.id)deps.toast((res.event.side?sideName(res.event.side)+' · ':'')+describePlain(res.event));
 }
 function undoEvent(){
  const g=currentGame();
  if(!g||g.status!=='live'||!g.events.length)return;
  mutate('stats/games/'+g.id+'/events',{method:'DELETE'},r=>{
   const last=g.events[g.events.length-1];
   if(last&&last.seq===r.removed.seq){g.events.pop();deps.toast('已撤销：'+describePlain(r.removed,pointOrdinal(g,r.removed.seq)));}
   else revision=-1;
   sel={thrower:null,receiver:null,secondary:null};
  });
 }
 function openPlayers(){
  editingId=null;formGender='male';$('#stats-player-form').reset();syncGenderButtons();renderPlayers();
  $('#stats-player-password').value='';$('#stats-player-joined').value='';
  $('#stats-players-dialog').showModal();focusStatsForm('#stats-players-dialog','#stats-player-name');
 }
 function syncGenderButtons(){$$('.stats-gender-group [data-gender]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gender===formGender)));}
 // Guest keys stay local until the server creates both the match and its guests.
 let lineDraft=null;
 const lineSides=()=>lineDraft.third?['offense','defense','third']:['offense','defense'];
 function resetLineForm(game=null){
  const available=!scrimmageTrainingId&&(!game||game.status==='live');
  const lines=game?.lines||{offense:[],defense:[]};
  lineDraft=available?{
   roster:gameRoster(game),original:lines,next:0,guests:[],
   offense:new Set(lines.offense),defense:new Set(lines.defense),third:lines.third?new Set(lines.third):null
  }:null;
  $('#line-search').value='';
  guestEntry(false);
  gameStep(false);
 }
 function gameStep(grouping){
  const creating=!!lineDraft&&!editingGameId,form=$('#stats-new-game-form');
  form.classList.toggle('picking-lines',grouping);
  $('#game-info-fields').hidden=grouping;
  $('#game-line-fields').hidden=!grouping;
  $('#game-form-step').hidden=!creating;
  $('#game-form-step').textContent=grouping?'2 / 2':'1 / 2';
  $('#game-form-previous').hidden=!grouping;
  $('#game-form-back').textContent=grouping?'← 上一步':'← 返回';
  $('#game-edit-lines').hidden=!editingGameId||!lineDraft;
  if(lineDraft){
   $('#stats-new-game-title').textContent=grouping?'赛前分组':creating?'新建比赛':'修改比赛信息';
   $('#stats-new-game-submit').textContent=creating?(grouping?'开始记录':'下一步 · 赛前分组'):'保存';
   $('#game-edit-lines').textContent='调整分组 · '+lineSides().map(k=>lineName(k)+' '+lineDraft[k].size).join(' / ');
  }
  if(grouping)renderLineRoster();
  if($('#stats-new-game-dialog').open)$('#stats-new-game-title').focus({preventScroll:true});
 }
 function lineError(message=''){
  $('#line-error').textContent=message;
  $('#line-error').hidden=!message;
 }
 function guestEntry(open){
  $('#line-guest-fields').hidden=!open;
  $('#line-guest-toggle').setAttribute('aria-expanded',String(open));
  $('#line-guest-toggle').textContent=open?'取消添加':'＋ 临时队员';
  lineError();
  if(open)$('#line-guest-name').focus();
  else{$('#line-guest-name').value='';$('#line-guest-number').value='';}
 }
 function addDraftGuest(){
  const name=$('#line-guest-name').value.trim(),number=$('#line-guest-number').value.trim();
  if(!name){lineError('请填写临时队员的盘名。');$('#line-guest-name').focus();return false;}
  if(number&&!/^\d{1,2}$/.test(number)){lineError('号码可留空，或填写 0–99。');$('#line-guest-number').focus();return false;}
  const jersey=number?Number(number):null;
  if(lineDraft.roster.concat(lineDraft.guests).some(p=>p.guest&&p.name===name&&p.number===jersey)){
   lineError('本场已有相同盘名和号码的临时队员。');return false;
  }
  lineDraft.guests.unshift({id:'new-'+(++lineDraft.next),name,number:jersey,guest:true});
  guestEntry(false);$('#line-search').value='';
  renderLineRoster();$('#line-roster').scrollTop=0;
  return true;
 }
 function updateLineCounts(){
  $('#game-line-fields').classList.toggle('with-third',!!lineDraft.third);
  $('#line-third').hidden=!lineDraft.third;
  const toggle=$('#line-add-third');
  toggle.setAttribute('aria-expanded',String(!!lineDraft.third));
  toggle.textContent=lineDraft.third?'− 移除 C Line':'＋ 添加分组';
  $('#line-note').textContent=lineDraft.original.third&&!lineDraft.third?'保存后停用 C Line，保留历史阵容':'可兼组，每分单独选攻防';
  $('#line-count-c').textContent=lineDraft.third?.size||0;
  $('#line-count-o').textContent=lineDraft.offense.size;
  $('#line-count-d').textContent=lineDraft.defense.size;
 }
 function renderLineRoster(){
  const query=$('#line-search').value.trim().toLowerCase().replace(/^#/,'');
  const rows=lineDraft.guests.concat(lineDraft.roster).filter(p=>(p.name+' '+(p.number??'')).toLowerCase().includes(query));
  $('#line-roster').innerHTML=rows.map(p=>{
   const label=esc(matchBadge(p)+' '+p.name);
   const remove=typeof p.id==='string'?'<button type="button" class="line-remove" data-line-remove="'+p.id+'" aria-label="移除临时队员 '+label+'">×</button>':'';
   const person='<div class="line-person"><small>'+matchBadge(p)+'</small><strong>'+esc(p.name)+'</strong>'+remove+'</div>';
   const choices=lineSides().map(side=>'<button type="button" data-line-side="'+side+'" data-line-member="'+p.id+'" aria-label="'+label+' '+lineName(side)+'" aria-pressed="'+lineDraft[side].has(p.id)+'"><span aria-hidden="true">✓</span></button>').join('');
   return '<div class="line-row">'+person+choices+'</div>';
  }).join('')||'<p class="stats-empty">'+(query?'没有匹配的队员':'暂无队员，可添加本场临时队员。')+'</p>';
  updateLineCounts();
 }
 function linePayload(){
  if(!lineDraft)return {};
  const existing=side=>[...lineDraft[side]].filter(Number.isInteger).sort((a,b)=>a-b);
  const lines=Object.fromEntries(lineSides().map(k=>[k,existing(k)]));
  const newGuests=lineDraft.guests.map(p=>({name:p.name,number:p.number,lines:lineSides().filter(side=>lineDraft[side].has(p.id))}));
  const removeThird=!!lineDraft.original.third&&!lineDraft.third;
  if(!removeThird&&!newGuests.length&&lineSides().every(side=>JSON.stringify(lines[side])===JSON.stringify(lineDraft.original[side])))return {};
  return {lines,newGuests,expectedLines:editingGameId?lineDraft.original:undefined,removeThird:removeThird||undefined};
 }
 function bindLineForm(){
  const dialog=$('#stats-new-game-dialog');
  const back=()=>{
   if(!$('#game-line-fields').hidden)gameStep(false);
   else{editingGameId=null;dialog.close();}
  };
  $('#game-form-back').onclick=$('#game-form-previous').onclick=back;
  dialog.addEventListener('cancel',event=>{
   if(!$('#game-line-fields').hidden){event.preventDefault();back();}
  });
  $('#game-edit-lines').onclick=()=>{
   if($('#stats-new-game-form').reportValidity?.()!==false)gameStep(true);
  };
  $('#line-add-third').onclick=()=>{
   if(!lineDraft||busy)return;
   // Re-enabling the column before saving restores the unsaved choices.
   if(lineDraft.third){lineDraft.savedThird=lineDraft.third;lineDraft.third=null;}
   else lineDraft.third=lineDraft.savedThird||new Set();
   renderLineRoster();
  };
  $('#line-guest-toggle').onclick=()=>guestEntry($('#line-guest-fields').hidden);
  $('#line-guest-add').onclick=addDraftGuest;
  $('#line-search').oninput=()=>{renderLineRoster();$('#line-roster').scrollTop=0;};
  $('#game-line-fields').onkeydown=event=>{
   if(event.key!=='Enter'||event.isComposing||event.target.tagName!=='INPUT')return;
   event.preventDefault();
   if(event.target.id==='line-search')event.target.blur();else addDraftGuest();
  };
  $('#line-roster').onclick=event=>{
   const button=event.target.closest('button');
   if(!button||!lineDraft)return;
   const {lineSide, lineMember, lineRemove}=button.dataset;
   if(lineRemove){
    lineDraft.guests=lineDraft.guests.filter(p=>p.id!==lineRemove);
    for(const side of lineSides())lineDraft[side].delete(lineRemove);
    lineDraft.savedThird?.delete(lineRemove);
    renderLineRoster();return;
   }
   const id=lineMember.startsWith('new-')?lineMember:Number(lineMember),pool=lineDraft[lineSide];
   if(pool.has(id))pool.delete(id);else pool.add(id);
   button.setAttribute('aria-pressed',String(pool.has(id)));updateLineCounts();
  };
 }
 function openGameInfo(){
  const g=currentGame();
  editingGameId=g?g.id:null;
  if(!g)return;
  document.querySelectorAll('.more-menu').forEach(m=>m.open=false);
  $('#stats-video-field').hidden=false;const internal=isScrimmage(g);scrimmageTrainingId=internal?(g.trainingId||data.trainings.find(t=>t.games.some(x=>x.id===g.id))?.id):null;$('#stats-opponent-field').hidden=internal;$('#stats-game-opponent').disabled=internal;
  $('#stats-new-game-title').textContent=internal?'修改训练赛信息':'修改比赛信息';
  $('#stats-new-game-note').textContent=internal?'队内 A / B 两队对抗，每一分可重新选上场阵容。':'设置实际比赛日期，修改名称、对手和录像链接。';
  $('#stats-new-game-submit').textContent='保存';
  $('#stats-game-date').value=g.heldOn||'';$('#stats-game-name').value=g.name;$('#stats-game-opponent').value=g.opponent;$('#stats-game-video').value=g.video||'';
  resetLineForm(g);
  $('#stats-new-game-dialog').showModal();focusStatsForm('#stats-new-game-dialog',internal?'#stats-game-name':'#stats-game-opponent');
 }

 function init(deps_){
  deps=deps_;
  if(compactHeader.addEventListener)compactHeader.addEventListener('change',placeAccount);
  else compactHeader.addListener?.(placeAccount);
  bindViewTabs('#stats-game-page .stats-game-tabs','[data-stats-tab]','statsTab',changePane);
  bindViewTabs('#training-page .stats-game-tabs','[data-training-tab]','trainingTab',changePane);
  if(window.ResizeObserver)new ResizeObserver(fitAverageViewport).observe($('#stats-averages'));else window.addEventListener('resize',fitAverageViewport);
  $$('[data-match-type]').forEach(b=>b.onclick=()=>{
   matchType=b.dataset.matchType;
   renderGames();teamHub.render();
  });
  $('#stats-average-view').onchange=event=>metricView('average',event.target.value);
  $('#stats-box-view').onchange=event=>metricView('box',event.target.value);
  const guestForm=$('#stats-guest-form');
  $('#stats-guest-open').onclick=()=>{
   const game=currentGame();
   if(!game||isScrimmage(game)||game.status!=='live'||!canEdit())return;
   $('.stats-game-more').open=false;
   guestForm.reset();
   guestForm.dataset.game=game.id;
   guestForm.hidden=false;
   $('#stats-guest-name').focus({preventScroll:true});
  };
  const closeGuestForm=()=>{
   guestForm.hidden=true;
   $('.stats-game-more summary').focus({preventScroll:true});
  };
  $('#stats-guest-cancel').onclick=closeGuestForm;
  guestForm.onsubmit=async event=>{
   event.preventDefault();
   const id=guestForm.dataset.game;
   if(guestForm.hidden||id!==currentGame()?.id||busy||!canEdit())return;
   const number=$('#stats-guest-number').value;
   const body={name:$('#stats-guest-name').value.trim(),number:number===''?null:Number(number)};
   const result=await mutate('stats/games/'+id+'/guests',{method:'POST',body:JSON.stringify(body)},response=>{
    const g=findGameContainer(id);
    if(!g)return;
    g.guests=(g.guests||[]).filter(p=>p.id!==response.guest.id).concat(response.guest);
    if(currentGame()?.id===id){clearChipSearch();showAllPlayers=true;}
   });
   if(result&&currentGame()?.id===id){
    closeGuestForm();
    deps.toast(result.guest.name+' 已加入本场比赛');
   }
  };
  $('#stats-chip-search').oninput=event=>{chipQuery=event.target.value.trim().toLowerCase();const g=currentGame();renderChips(!!g&&canEdit()&&g.status==='live'&&!busy);};
  $('#stats-show-all').onclick=()=>{showAllPlayers=!showAllPlayers;clearChipSearch();$('#stats-chips').scrollTop=0;renderGame();};
  $$('[data-stats-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.statsClose).close());
  $('#stats-players-btn').onclick=()=>deps.requestEdit(openPlayers);
  $('#stats-new-game').onclick=()=>deps.requestEdit(()=>{
   editingGameId=null;scrimmageTrainingId=null;$('#stats-video-field').hidden=true;$('#stats-opponent-field').hidden=false;$('#stats-game-opponent').disabled=false;
   $('#stats-new-game-note').textContent='默认 A、B 两组，下一步可添加分组和临时队员。';
   $('#stats-new-game-form').reset();
   resetLineForm();
   $('#stats-new-game-dialog').showModal();focusStatsForm('#stats-new-game-dialog','#stats-game-name');
  });
  $$('.stats-gender-group [data-gender]').forEach(b=>b.onclick=()=>{formGender=b.dataset.gender;syncGenderButtons();});
  $('#stats-players-close').onclick=()=>$('#stats-players-dialog').close();
  $('#stats-player-cancel').onclick=()=>{editingId=null;$('#stats-player-form').reset();renderPlayers();focusStatsForm('#stats-players-dialog','#stats-player-name');};
  $('#stats-player-form').onsubmit=async e=>{
   e.preventDefault();
   const name=$('#stats-player-name').value.trim(),rawNumber=$('#stats-player-number').value;
   if(!name){deps.toast('请填写盘名。');$('#stats-player-name').focus();return;}
   if(rawNumber===''){deps.toast('请填写号码。');$('#stats-player-number').focus();return;}
   const number=Number(rawNumber);
   if(!Number.isInteger(number)||number<0||number>99){deps.toast('号码需为 0–99 的整数。');return;}
   if(formGender!=='male'&&formGender!=='female'){deps.toast('请选择性别。');return;}
   const password=$('#stats-player-password').value;
   if(!editingId&&!password){deps.toast('请为新队员设置至少 8 位个人口令。');$('#stats-player-password').focus();return;}
   const body=JSON.stringify({name,number,gender:formGender,password,joinedOn:$('#stats-player-joined').value});
   const wasEditing=editingId;
   const res=wasEditing?await mutate('stats/players/'+wasEditing,{method:'PUT',body}):await mutate('stats/players',{method:'POST',body},r=>{data.players.push(r.player);sortPlayers();});
   if(!res)return;
   if(wasEditing){const p=data.players.find(p=>p.id===wasEditing);if(p){Object.assign(p,res.player);}sortPlayers();}
   editingId=null;$('#stats-player-form').reset();await refresh();renderAll();
   deps.toast((wasEditing?'已修改 ':'已添加 ')+'#'+res.player.number+' '+res.player.name);
   focusStatsForm('#stats-players-dialog','#stats-player-name');
  };
  bindLineForm();
  $('#stats-new-game-form').onsubmit=async e=>{
   e.preventDefault();
   if(busy)return;
   const heldOn=$('#stats-game-date').value;
   if(!heldOn){deps.toast('请选择实际比赛日期。');return;}
   if(!editingGameId&&lineDraft&&$('#game-line-fields').hidden){gameStep(true);return;}
   if(lineDraft&&!$('#line-guest-fields').hidden&&($('#line-guest-name').value||$('#line-guest-number').value)){
    if($('#game-line-fields').hidden)gameStep(true);
    if(!addDraftGuest())return;
   }
   lineError();
   const showFormError=err=>{if(!$('#game-line-fields').hidden)lineError(err.message);};
   const pools=linePayload();
   const fallback=heldOn+' '+(scrimmageTrainingId?'训练赛':'比赛');
   const name=$('#stats-game-name').value.trim()||fallback,opponent=scrimmageTrainingId?'':$('#stats-game-opponent').value.trim();
   let video=BiliVideo.extractURL($('#stats-game-video').value);
   if(video&&!/^https?:\/\//i.test(video))video='https://'+video;
   if(editingGameId){
    const id=editingGameId;
    const res=await mutate('stats/games/'+id,{method:'PUT',body:JSON.stringify({name,opponent,video,heldOn,...pools})},r=>{
     const g=findGameContainer(id);if(g){Object.assign(g,r.game,{comments:g.comments});}
    },false,showFormError);
    if(!res)return;
    editingGameId=null;scrimmageTrainingId=null;$('#stats-new-game-dialog').close();
    deps.toast('比赛信息已更新。');
    return;
   }
   const res=await mutate('stats/games',{method:'POST',body:JSON.stringify({name,opponent,video,heldOn,trainingId:scrimmageTrainingId||undefined,...pools})},r=>{
    const t=scrimmageTrainingId&&data.trainings.find(t=>t.id===scrimmageTrainingId);
    if(t)t.games.unshift(r.game);else data.games.unshift(r.game);
   },false,showFormError);
   if(!res)return;
   const created=scrimmageTrainingId;
   scrimmageTrainingId=null;$('#stats-new-game-dialog').close();
   MobileUI.afterDialogClose(()=>{
    openGame(res.game.id);beginPoint();
    deps.toast(created?'已创建训练赛，记录结果不计入场均。':'已创建比赛，先记录第 1 分的上场阵容。');
   });
  };
  const login=$('#stats-login').onclick=()=>{$('#stats-login-name').value='';$('#stats-login-password').value='';$('#stats-login-error').textContent='';$('#stats-login-dialog').showModal();focusStatsForm('#stats-login-dialog','#stats-login-name');};
  $('#stats-login-dialog').addEventListener('close',()=>$('#stats-login-password').value='');
  $('#stats-players-dialog').addEventListener('close',()=>$('#stats-player-password').value='');
  $('#stats-login-cancel').onclick=()=>$('#stats-login-dialog').close();
  $('#stats-login-form').onsubmit=async e=>{
   e.preventDefault();
   const name=$('#stats-login-name').value.trim();
   if(!name){$('#stats-login-error').textContent='请输入盘名。';return;}
   try{
    const res=await deps.api('stats/login',{method:'POST',body:JSON.stringify({name,password:$('#stats-login-password').value})});
    setMember(res.me);renderAll();signalMemberChange();await refresh(true);$('#stats-login-password').value='';$('#stats-login-dialog').close();renderAll();if(active()&&!$('#team-overview').hidden)teamHub?.afterLogin();
    deps.toast('已登录为 #'+me.number+' '+me.name+'。');
   }catch(err){$('#stats-login-error').textContent=err.message;}
  };
  $('#stats-logout').onclick=async()=>{
   try{await deps.api('stats/logout',{method:'POST',body:'{}'});}catch(error){deps.toast(error.message);return;}
   setMember(null);renderAll();signalMemberChange();await refresh(true);deps.toast('已退出登录。');
  };
  $('#stats-new-game-cancel').onclick=()=>{editingGameId=null;$('#stats-new-game-dialog').close();};
  $('#stats-game-close').onclick=back;
  $('#stats-game-video-link').onclick=event=>{event.preventDefault();changePane('comments');};
  $('#stats-game-edit').onclick=$('#stats-game-date-edit').onclick=openGameInfo;
  $('#stats-game-status').onclick=()=>{
   const g=currentGame();if(!g||!canEdit())return;
   const finishing=g.status==='live';
   mutate('stats/games/'+g.id+'/status',{method:'POST',body:JSON.stringify({status:finishing?'finished':'live'})},r=>{
    const game=currentGame();if(game){game.status=r.game.status;game.updated=r.game.updated;}
    deps.toast(finishing?(isScrimmage(g)?'训练赛已结束；仅计入训练赛数据。':'比赛已结束；场均数据已计入这场。'):'已重新开始记录。');
   });
  };
  $('#stats-game-delete').onclick=()=>{
   const g=currentGame();if(!g)return;
   document.querySelectorAll('.more-menu').forEach(m=>m.open=false);
   $('#stats-delete-name').textContent='「'+g.name+'」（'+gameDate(g)+'）';
   $('#stats-delete-dialog').showModal();
  };
  $('#stats-delete-cancel').onclick=()=>$('#stats-delete-dialog').close();
  $('#stats-delete-form').onsubmit=async e=>{
   e.preventDefault();const g=currentGame();if(!g)return;
   const res=await mutate('stats/games/'+g.id,{method:'DELETE'},r=>{
    data.games=data.games.filter(x=>x.id!==r.deleted);
    for(const t of data.trainings)t.games=t.games.filter(x=>x.id!==r.deleted);
    $('#stats-delete-dialog').close();showPage(null);MobileUI.afterDialogClose(back);
   });
   if(res)deps.toast('已删除这场比赛，不再计入场均。');
  };
  $('#rec-point').onclick=()=>beginPoint();
  $('#rec-edit-point').onclick=()=>{
   const game=currentGame(),point=game&&pointState(game).point;
   if(point)beginPoint(point);
  };
  $('#play-edit-cancel').onclick=closePlayEditor;
  $('#stats-play-edit').onsubmit=savePlay;
  $('#stats-play-edit').onchange=()=>{
   if(playEdit)playEdit.confirm=null;
   $('#play-edit-save').textContent='保存修改';
   $('#play-edit-note').textContent='';
  };
  $('#stats-event-log').onclick=event=>{
   const opponent=event.target.closest('[data-opponent-point]');
   if(opponent){recordOpponentGoal(Number(opponent.dataset.opponentPoint));return;}
   const play=event.target.closest('[data-edit-play]');
   if(play){openPlayEditor(Number(play.dataset.editPlay));return;}
   const button=event.target.closest('[data-edit-line]');
   if(!button)return;
   const point=currentGame()?.events.find(e=>e.kind==='point'&&e.seq===Number(button.dataset.editLine));
   if(point)beginPoint(point);
  };
  $('#point-pools').onclick=event=>{
   const key=event.target.closest('[data-pool]')?.dataset.pool;
   if(!key||!pointMode||busy)return;
   pointPool=key;
   if(poolDrafts)pointSel=poolDrafts[key]||(poolDrafts[key]=new Set());
   showAllPlayers=false;clearChipSearch();$('#stats-chips').scrollTop=0;
   renderGame();
  };
  $('#point-offense').onclick=()=>switchPointStart('offense');
  $('#point-defense').onclick=()=>switchPointStart('defense');
  $$('[data-pick-side]').forEach(button=>button.onclick=()=>{if(busy||!canEdit())return;pointSide=button.dataset.pickSide;renderGame();});
  $('#point-confirm').onclick=confirmPoint;
  $('#point-cancel').onclick=()=>{showAllPlayers=false;cancelPoint();};
  $('#rec-drop').onclick=()=>record('turnover','receiver');
  $('#rec-goal').onclick=()=>record('goal');
  $('#rec-opponent-goal').onclick=()=>{
   const g=currentGame();
   if(g)recordOpponentGoal(pointState(g).point?.seq??null);
  };
  $('#rec-turn').onclick=()=>record('turnover','thrower');
  $('#rec-defense').onclick=()=>record('defense');
  $('#rec-undo').onclick=undoEvent;
  $('#rec-clear').onclick=()=>{sel={thrower:null,receiver:null,secondary:null};renderGame();};
  $('#trainings-new').onclick=()=>deps.requestEdit(async()=>{
   const d=new Date(),name=(d.getMonth()+1)+'月'+d.getDate()+'日 训练';
   const res=await mutate('stats/trainings',{method:'POST',body:JSON.stringify({name})},r=>{data.trainings.unshift(r.training);});
   if(res){openTraining(res.training.id);deps.toast('已创建训练，先记录出勤。');}
  });
  $('#training-close').onclick=back;
  $('#training-attendance-save').onclick=async()=>{
   const t=currentTraining();
   if(!t||!canEdit())return;
   const attendees=[...attendSel];
   const res=await mutate('stats/trainings/'+t.id,{method:'PUT',body:JSON.stringify({attendees})},r=>{t.attendees=r.training.attendees;attendSel=new Set(t.attendees);attendDirty=false;});
   if(res)deps.toast('已保存出勤：'+attendees.length+' 人。');
  };
  $('#training-warmup').oninput=()=>renderWarmup(currentTraining());
  $('#training-warmup-save').onclick=async()=>{
   const t=currentTraining();
   if(!t||!canEdit())return;
   const warmup=$('#training-warmup').value;
   const res=await mutate('stats/trainings/'+t.id,{method:'PUT',body:JSON.stringify({warmup})},r=>{t.warmup=r.training.warmup;});
   if(res)deps.toast('热身计划已保存。');
  };
  $('#training-drill-add').onclick=openDrillPicker;
  $('#drill-picker-close').onclick=()=>$('#drill-picker-dialog').close();
  $('#training-game-add').onclick=()=>{
   const t=currentTraining();if(!t)return;
   scrimmageTrainingId=t.id;editingGameId=null;$('#stats-video-field').hidden=true;$('#stats-opponent-field').hidden=true;$('#stats-game-opponent').disabled=true;
   $('#stats-new-game-title').textContent='添加训练赛';$('#stats-new-game-note').textContent='A、B 两队队内对抗，下一步选择上场队员与进攻方。';
   $('#stats-new-game-submit').textContent='开始记录';
   $('#stats-new-game-form').reset();$('#stats-game-date').value=t.heldOn||'';
   resetLineForm();
   $('#stats-new-game-dialog').showModal();focusStatsForm('#stats-new-game-dialog','#stats-game-name');
  };
  $('#training-delete').onclick=async()=>{
   const t=currentTraining();
   if(!t||!canEdit())return;
   document.querySelectorAll('.more-menu').forEach(m=>m.open=false);
   if(!confirm('删除「'+t.name+'」？出勤、热身计划和其中的训练赛都会一并隐藏。'))return;
   const res=await mutate('stats/trainings/'+t.id,{method:'DELETE'},r=>{
    data.trainings=data.trainings.filter(x=>x.id!==r.deleted);
    showPage(null);back();
   });
   if(res)deps.toast('已删除这次训练。');
  };
  document.addEventListener('click',e=>{
   if(!active())return;
   const drillLink=e.target.closest('[data-team-drill]');if(drillLink){deps.openDrill?.(drillLink.dataset.teamDrill);return;}
   const trainingCard=e.target.closest('[data-training-card]');
   if(trainingCard){openTraining(trainingCard.dataset.trainingCard);return;}
   const attendChip=e.target.closest('[data-attend-chip]');
   if(attendChip){if(attendChip.disabled)return;const id=Number(attendChip.dataset.attendChip);attendSel.has(id)?attendSel.delete(id):attendSel.add(id);attendDirty=true;renderTraining();return;}
   const drillRemove=e.target.closest('[data-drill-remove]');
   if(drillRemove){const t=currentTraining();if(!t||!canEdit()||busy)return;const drills=t.drills.filter(d=>d.id!==drillRemove.dataset.drillRemove).map(d=>d.id);mutate('stats/trainings/'+t.id,{method:'PUT',body:JSON.stringify({drills})},r=>{t.drills=r.training.drills;});return;}
   const drillPick=e.target.closest('[data-drill-pick]');
   if(drillPick){const t=currentTraining();if(!t||busy)return;mutate('stats/trainings/'+t.id,{method:'PUT',body:JSON.stringify({drills:[...t.drills.map(d=>d.id),drillPick.dataset.drillPick]})},r=>{t.drills=r.training.drills;$('#drill-picker-dialog').close();deps.toast('已添加 Drill，可记录本次练习的问题和进步。');}).then(result=>{if(result&&!$('#training-page').hidden&&currentTraining()?.id===t.id)drillJournal?.expand($('#training-drills'),drillPick.dataset.drillPick);});return;}
   const sortBtn=e.target.closest('[data-stats-sort]');
   if(sortBtn){const key=sortBtn.dataset.statsSort;if(sort.key===key)sort.dir=-sort.dir;else sort={key,dir:1};renderAverages();return;}
   const chip=e.target.closest('[data-stats-chip]');
   if(chip){if(chip.disabled)return;tapChip(chip.dataset.statsChip);return;}
   const gameCard=e.target.closest('[data-stats-game]');
   if(gameCard){openGame(gameCard.dataset.statsGame);return;}
   const editBtn=e.target.closest('[data-stats-edit]');
   if(editBtn){
    editingId=Number(editBtn.dataset.statsEdit);
    const p=data.players.find(p=>p.id===editingId);
    if(p){$('#stats-player-name').value=p.name;$('#stats-player-number').value=p.number;$('#stats-player-password').value='';$('#stats-player-joined').value=p.joinedOn||'';formGender=p.gender==='female'?'female':'male';syncGenderButtons();}
    renderPlayers();$('#stats-player-name').focus();return;
   }
   const deleteBtn=e.target.closest('[data-stats-delete]');
   if(deleteBtn){
    const p=data.players.find(p=>p.id===Number(deleteBtn.dataset.statsDelete));
    if(p&&!confirm('删除 #'+p.number+' '+p.name+'？'))return;
    if(p)mutate('stats/players/'+p.id,{method:'DELETE'},r=>{data.players=data.players.filter(x=>x.id!==r.deleted);deps.toast('已删除 #'+p.number+' '+p.name);});
   }
  });
  window.ThemeShop?.init({api:deps.api, refresh});
  drillJournal=DrillJournal.init({api:deps.api,toast:deps.toast,getMe:()=>me,login,refresh});
  reflections=TrainingReflections.init($('#training-pane-reflections'),{api:deps.api,toast:deps.toast,getMe:()=>me,login,refresh});
  discussionUI=TeamDiscussion.init({openGameTime:ref=>{
   const g=findGameContainer(ref.gameId);
   if(!g||g.videoMeta?.key!==ref.key){deps.toast('这段录像已更换或移除。');return;}
   visit(gameRoute(g.id)+'/comments');
   discussionUI.seek($('#game-discussion'),ref);
  },getSummary:()=>notifications,api:deps.api,toast:deps.toast,canEdit,getMe:()=>me,getPlayers:()=>data.players,login,refresh});
  teamHub=TeamHub.init({matchType:()=>matchType,api:deps.api,toast:deps.toast,requestEdit:deps.requestEdit,canEdit,refresh,getState:()=>({data,me,loaded,error,busy,notifications}),login,toggleEdit:deps.toggleEdit,openTeam:deps.openTeam,currentTraining,
   openMatch:openGame,openTraining:id=>MobileUI.afterDialogClose(()=>openTraining(id)),
   openReview:id=>visit(gameRoute(id)+'/comments'),openTrainingReview:id=>visit(trainingRoute(id)+'/reflections')});
  messagesUI=TeamMessages.init({getRevision:()=>revision,api:deps.api,toast:deps.toast,getMe:()=>me,getSummary:()=>notifications,onSummary:applyNotifications,
   show:()=>{
    const actor=me?.id;
    teamHub.leaveProfile(()=>{if(actor&&me?.id===actor&&$('#team-notifications-page').hidden)visit('#team/messages');});
   },back,openMessage:async message=>{
    const actor=me?.id;
    await refresh(true);
    if(!actor||actor!==me?.id||$('#team-notifications-page').hidden)return;
    const entry=message.gameId?findGameContainer(message.gameId):data.trainings.find(t=>t.id===message.trainingId);
    if(!entry?.comments.some(c=>c.id===message.commentId&&!c.deleted))throw new Error('这条消息已不可见。');
    if(message.gameId){
     const game=entry;
     if(message.trainingId){
      const training=data.trainings.find(t=>t.id===message.trainingId&&t.games.some(g=>g.id===message.gameId));
      if(!training)throw new Error('这次训练已被删除。');
      visit(trainingRoute(training.id)+'/games');
     }
     visit(gameRoute(game.id)+'/comments');
     discussionUI.reveal($('#game-discussion'),message.commentId);
    }else{
     visit(trainingRoute(message.trainingId)+'/comments');
     discussionUI.reveal($('#training-discussion'),message.commentId);
    }
  }});
  refresh();
  window.addEventListener('storage',event=>{
   if(event.key==='tiga:member-changed'){identityEpoch++;setMember(null);renderAll();refresh(true);}
   if(event.key==='tiga:themes-changed')refresh(true);
  });
  // Reuse the conditional team snapshot outside the team workspace at a slower cadence.
  let ticks=0;
  timer=setInterval(()=>{if(!document.hidden&&!busy&&(active()||me&&++ticks%3===0))refresh();},8000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(active()||me))refresh();});
 }
 let timer=0;
 function localDate(){const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
 return {init,render,navigate,leave,syncHeader:()=>teamHub?.renderHeader(),renderDrillHistory:(host,id,visible=false)=>drillJournal?.renderHistory(host,id,visible)};
})();
