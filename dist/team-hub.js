'use strict';
const TeamHub=(()=>{
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={dashboard:'看板',games:'比赛',trainings:'训练',players:'队员'};
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
 const stateLabel=t=>({planned:'计划中',completed:'已完成',cancelled:'已取消'}[t.status]||'未设置');
 const avatar=(p,size='')=>'<span class="team-avatar '+size+'">'+(p?.avatar?'<img src="'+esc(p.avatar)+'" alt="'+esc(p.name)+'的头像" width="64" height="64" decoding="async">':esc(p?.name?.slice(0,1)||'人'))+'</span>';
 function init(d){
  let section='dashboard',practice=false,averages=false,lastId=null,trainingEdit=null,profileSaving=false,image=null,photoURL=null,zoom=1,offset={x:0,y:0},drag=null;
  const state=d.getState;
  function navigate(next,updateURL=true){section=labels[next]?next:'dashboard';$$('[data-team-pane]').forEach(el=>el.hidden=el.dataset.teamPane!==section);$$('[data-team-tab]').forEach(el=>{if(el.dataset.teamTab===section)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});if(updateURL&&document.body.classList.contains('stats-mode'))browserHistory('replaceState',window.history.state,'',section==='dashboard'?'#team':'#team/'+section);render();}
  function renderHeader(){
   const {me}=state(),admin=d.canEdit(),button=$('#stats-login');
   const host=me?$('#member-admin'):$('#guest-admin'),panel=$('#account-admin-panel');
   if(panel.parentElement!==host)host.append(panel);
   const control=panel.querySelector('.account-admin');
   control.setAttribute('aria-checked',String(admin));
   control.querySelector('small').textContent=admin?'已开启':'已关闭';
   $('#admin-tools').hidden=!admin;
   $('#ai-chat-speed').hidden=!admin;
   if(!admin&&$('#speed-dialog').open)$('#speed-dialog').close();
   button.classList.toggle('is-admin',admin);
   const identity=$('#team-identity');
   const name=me?'#'+me.number+' '+me.name:$('#guest-name').textContent;
   const content=me?avatar(me,'team-avatar-small'):'';
   button.querySelector('.guest-avatar').hidden=!!me;
   $('#login-guest').hidden=!!me;
   if(identity.innerHTML!==content)identity.innerHTML=content;
   button.classList.toggle('is-member',!!me);
   button.title=name+(me?' · 我的账号':' · 队员登录');
   button.setAttribute('aria-controls',me?'team-profile-dialog':'stats-login-dialog');
   $('#team-user-name').textContent=me?name:'';
   TeamMessages.updateAvatar(me,state().notifications?.unread);
  }
  function card(label,value,note=''){return '<article class="team-metric"><span>'+label+'</span><strong>'+value+'</strong>'+(note?'<small>'+note+'</small>':'')+'</article>';}
  function gameButton(g){return '<button type="button" class="team-feed-row" data-stats-game="'+esc(g.id)+'"><span class="team-feed-icon">◉</span><span><strong>'+esc(g.name)+'</strong><small>'+esc(g.heldOn||'日期未设置')+' · '+(g.status==='live'?'进行中':'已结束')+(g.opponent?' · vs '+esc(g.opponent):'')+'</small></span>'+TeamMessages.badge(state().notifications?.games?.[g.id])+'<span>›</span></button>';}
  function trainingButton(t,personal=false){const p=state().me;return '<button type="button" class="team-feed-row" data-training-card="'+esc(t.id)+'"><span class="team-feed-icon">◷</span><span><strong>'+esc(t.name)+'</strong><small>'+esc(t.heldOn)+' · '+stateLabel(t)+(personal&&p&&TeamMetrics.eligible(t,p,today())?' · '+(t.attendees.includes(p.id)?'已出勤':'未出勤'):'')+'</small></span>'+TeamMessages.badge(state().notifications?.trainings?.[t.id])+'<span>›</span></button>';}
  function panel(title,body,more='',extra=''){return '<section class="team-card '+extra+'"><div class="team-card-heading"><h2>'+title+'</h2>'+more+'</div>'+body+'</section>';}
  const percent=n=>n==null?'—':n+'%';
  function dial(kind,label,stats){
   const number=stats.rate==null?'—':stats.rate+'%';
   const subtitle=(kind==='training'?'出勤 ':'参赛 ')+stats.present+' / '+stats.total+(kind==='training'?' 次':' 场');
   return '<button type="button" class="activity-dial" data-dial="'+kind+'" aria-haspopup="dialog" aria-label="'+label+' '+number+'，'+subtitle+'，查看参与日历">'+
    '<span class="ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="31"/><circle cx="36" cy="36" r="31" pathLength="100" stroke-dasharray="'+(stats.rate||0)+' 100"/></svg><b>'+number+'</b></span>'+
    '<span><strong>'+label+'</strong><small>'+subtitle+'</small></span></button>';
  }
  const detail=$('#participation-detail');
  const calendar=ParticipationCalendar.init(detail,esc);
  function showDetails(kind){
   const {data,me}=state();
   if(!me||detail.open)return;
   const date=today();
   calendar.show(kind,TeamMetrics.schedule(data,me,date),date);
  }
  detail.addEventListener('click',event=>{
   const row=event.target.closest('[data-history]');
   if(!row)return;
   detail.close();
   MobileUI.afterDialogClose(()=>row.dataset.history==='game'?d.openMatch(row.dataset.entry):d.openTraining(row.dataset.entry));
  });
  // Press and hold, tap and keyboard activation all open the same dated breakdown.
  const dashboard=$('#team-dashboard');
  let press=null,lastDashboard=null;
  function cancelHold(){if(press)clearTimeout(press.timer);press=null;}
  dashboard.addEventListener('pointerdown',event=>{
   const ring=event.target.closest('[data-dial]');
   cancelHold();
   if(!ring||event.button!==0||event.isPrimary===false)return;
   press={x:event.clientX,y:event.clientY,timer:setTimeout(()=>{
    cancelHold();
    if(ring.isConnected)showDetails(ring.dataset.dial);
   },420)};
  });
  dashboard.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)cancelHold();});
  for(const type of ['pointerup','pointercancel','pointerleave'])dashboard.addEventListener(type,cancelHold);
  dashboard.addEventListener('contextmenu',e=>{if(e.target.closest('[data-dial]'))e.preventDefault();});
  dashboard.addEventListener('click',e=>{const b=e.target.closest('[data-dial]');if(b)showDetails(b.dataset.dial);});
  function radar(profile){
   const coord=(i,r)=>[116+Math.sin(i*Math.PI*2/5)*r,102-Math.cos(i*Math.PI*2/5)*r].map(Math.round);
   const vertices=fn=>profile.values.map((v,i)=>coord(i,fn(v))).join(' ');
   const grid=[18,36,54,72].map(r=>'<polygon points="'+vertices(()=>r)+'"/>').join('');
   const labels=profile.values.map(({code},i)=>{
    const [x,y]=coord(i,94);
    return '<line x1="116" y1="102" x2="'+coord(i,72)[0]+'" y2="'+coord(i,72)[1]+'"/><text x="'+x+'" y="'+(y+5)+'">'+code+'</text>';
   }).join('');
   // A missing rank is a gap on the radar, never a point at its centre.
   const dots=profile.values.map((v,i)=>v.rank==null?null:coord(i,72*v.rank/100));
   const shape=dots.every(Boolean)?'<polygon class="profile-shape" points="'+dots.join(' ')+'"/>':
    dots.map((p,i)=>{
     if(!p)return '';
     const next=dots[(i+1)%dots.length];
     return (next?'<line class="profile-shape" x1="'+p[0]+'" y1="'+p[1]+'" x2="'+next[0]+'" y2="'+next[1]+'"/>':'')+
      '<circle class="profile-dot" cx="'+p[0]+'" cy="'+p[1]+'" r="3.5"/>';
    }).join('');
   const description=profile.values.map(v=>v.label+(v.rank==null?'暂无排名':' P'+v.rank)).join('，');
   const placeholder=profile.ready?'':'<text x="116" y="108" class="profile-empty">样本不足</text>';
   const svg='<svg class="profile-radar" viewBox="0 -4 232 202" role="img" aria-label="队内百分位，失误越少越靠外。'+description+'">'+grid+labels+shape+placeholder+'</svg>';
   const rows=profile.values.map(v=>{
    const bar=v.rank==null?'':'<svg class="rank-track tag-'+v.code+'" aria-hidden="true"><rect width="'+v.rank+'%" height="100%" rx="2.5"/></svg>';
    const sample=v.points?'有效 '+v.points+' 分':'暂无有效记录';
    return '<div title="'+sample+'"><span>'+TeamMetrics.badge(v.code)+' '+v.label+'</span>'+
     '<small class="axis-sample">'+(v.points?v.points+' 分':'未记录')+'</small>'+bar+
     '<b>'+(v.value==null?'—':v.value.toFixed(1))+'</b>'+(profile.ready?'<small>'+(v.rank==null?'—':'P'+v.rank)+'</small>':'')+'</div>';
   }).join('');
   const note=profile.focus?'建议复盘 · '+profile.focus.tip:dots.every(Boolean)?'暂无明显低项，可结合场上角色复盘。':'各项单独计算，至少 3 人各满 10 分后显示该项百分位。';
   return '<section class="home-block profile-block"><header><h2>能力谱系</h2><small>有效 '+profile.points+' 分 · 每 10 分</small><button type="button" class="open-plot" aria-label="放大能力谱系" aria-haspopup="dialog"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3h5v5m0-5-5 5M8 17H3v-5m0 5 5-5"/></svg></button></header>'+
    '<div class="profile-plot">'+svg+'<div class="profile-values">'+rows+'</div></div><p>'+note+'</p></section>';
  }
  function impact(t){
   const rate=TeamMetrics.rates(t);
   return [['赢分率',rate.winRate,t.wins,t.resolved],['O 开保分',rate.holdRate,t.holds,t.oResolved],['D 开破发',rate.breakRate,t.breaks,t.dResolved]].map(([name,value,n,total])=>
    '<div><span>'+name+'</span><b>'+percent(value)+'</b><small>'+n+'/'+total+'</small></div>').join('');
  }
  function figure(code,label,number){
   return '<div title="'+code+' '+label+'"><span>'+TeamMetrics.badge(code)+'<span class="figure-label"> '+label+'</span></span><b>'+number+'</b></div>';
  }
  function personalHome(data,me){
   const m=TeamMetrics.personal(data,me,today(),practice),t=m.totals;
   const formal=TeamMetrics.participation(data.games,me,today());
   const todo=TeamMetrics.pending(data,me,today(),m.attendance);
   const source=practice?data.trainings.flatMap(t=>t.games):data.games;
   const profile=TeamMetrics.profile(source.filter(g=>g.status==='finished'),me.id);
   const figures=[['G','得分',t.goals],['A','助攻',t.assists],['SA','二助',t.secondary],['D','防守',t.steals],['T','失误',t.turnovers]]
    .map(([code,label,value])=>{
     const games=code==='SA'?t.saGames:m.finished.length;
     const number=games?(averages?(value/games).toFixed(1):value):'—';
     return figure(code,label,number);
    }).join('');
   const rows=todo.map(({entry,kind})=>'<button type="button" class="pending-entry" data-team-review="'+kind+'" data-entry="'+esc(entry.id)+'"><time>'+esc(entry.heldOn?.slice(5)||'—')+'</time><b>'+esc(entry.name)+'</b><span>'+(kind==='training'?'写心得':'参与讨论')+' ›</span></button>').join('');
   const controls='<div class="home-controls"><h2>上场表现</h2><select id="team-game-source" aria-label="统计范围"><option value="formal"'+(!practice?' selected':'')+'>正式比赛</option><option value="practice"'+(practice?' selected':'')+'>训练赛</option></select><div class="team-scope"><button type="button" data-team-average="total" aria-pressed="'+!averages+'">总计</button><button type="button" data-team-average="average" aria-pressed="'+averages+'">场均</button></div></div>';
   return '<div class="member-home"><section class="home-block home-activity"><header><h2>我的参与</h2><small class="dial-instruction">轻触圆盘查看日历</small><small class="dial-desktop">点击查看日历 ›</small></header><div class="activity-pair">'+
    dial('training','训练出勤率',m.attendance)+dial('game','比赛参与率',formal)+'</div></section>'+
    '<section class="home-block home-stats">'+controls+'<div class="home-figures">'+figures+'</div><div class="home-rates">'+impact(t)+'</div>'+
    '<button class="metric-help" type="button" aria-label="统计说明" aria-haspopup="dialog"><span class="metric-summary">'+m.finished.length+' 场 · <span>上场 </span>'+t.points+' 分'+(t.resolved===t.points?'':'<span> · 有结果 '+t.resolved+' 分</span>')+'</span><span class="metric-info"><span>统计说明 </span>ⓘ</span></button></section>'+
    radar(profile)+'<section class="home-block home-tasks"><header><h2>待参与 <small>'+todo.length+'</small></h2><small>训练心得与赛后讨论</small></header><div class="pending-list" data-team-feed="pending" role="region" tabindex="0" aria-label="待参与的讨论与心得">'+(rows||'<p>已全部完成，暂无待办。</p>')+'</div></section></div>';
  }
  dashboard.addEventListener('click',e=>{
   if(e.target.closest('.open-plot')){
    $('#participation-title').textContent='能力谱系';
    const source=dashboard.querySelector('.profile-block');
    $('#participation-body').innerHTML='<p>每 10 分的表现与队内百分位（P）。T 越少，图上越靠外。</p>'+
     source.querySelector('.profile-plot').outerHTML+source.querySelector('p').outerHTML;
    detail.showModal();
    return;
   }
   if(!e.target.closest('.metric-help'))return;
   $('#participation-title').textContent='统计说明';
   $('#participation-body').innerHTML='<div class="metric-guide"><p>G 得分 · A 助攻 · SA 二助 · D 防守成功 · T 失误</p><p>训练按已完成场次统计。比赛参与率只算正式比赛，点圆盘可看参与日历。每场上过场的正式比赛和训练赛，发言或回复一次即可完成讨论。每次出勤或上过场的训练另写一篇心得，多场训练赛合写一篇。</p><p>上场效率只计有明确胜方的上场分。赢分率按所在队得分计算，O 开保分率、D 开破发率分别统计进攻开、防守开时的赢分比例。它们反映阵容表现，受同伴和对手影响。</p><p>总计和场均包括已结束的历史比赛。SA 场均只计本人有新版上场记录或明确二助的场次，未采集时显示「—」。共同失误双方各记一次 T，全队只算一次。对方自行失误不计 D。</p>'+
    '<p>能力谱系包含已结束的新旧比赛，只计阵容完整、胜方明确的分。每项按自己的有效分数折算至每 10 分。得分时没记助攻或二助，该分跳过对应项。旧场次整场没记防守或失误时，跳过对应项。没有有效记录显示「—」。</p>'+
    '<p>同类比赛中，本人和至少两名其他正式队员该项各满 10 分才显示队内百分位 P。同值取中间名次，T 越少越靠外。低于 P35 的项目供复盘参考，位置分工和触盘次数会影响结果。</p></div>';
   detail.showModal();
  });
  const empty=text=>'<p class="team-empty">'+text+'</p>';
  function render(){
   const {data,me,loaded,error}=state();if(lastId!==me?.id){practice=averages=false;lastId=me?.id;if(detail.open)detail.close();if($('#team-profile-dialog').open)$('#team-profile-dialog').close();}
   renderHeader();
   const alerts=state().notifications;
   for(const kind of ['games','trainings']){
    const tab=$('[data-team-tab="'+kind+'"]');
    const records=kind==='games'?data.games.concat(data.trainings.flatMap(t=>t.games)):data.trainings;
    const count=records.reduce((n,item)=>n+(alerts?.[kind]?.[item.id]||0),0);
    tab.classList.toggle('has-alert',count>0);
    if(count)tab.dataset.unread=TeamMessages.display(count);
    else tab.removeAttribute('data-unread');
    tab.setAttribute('aria-label',labels[kind]+(count?'，'+count+' 条未读消息':''));
   }
   const practiceList=d.matchType?.()==='practice';
   $('#team-page-title').textContent=section==='dashboard'?(me?'我的看板':'全队总览'):labels[section];
   $('#stats-new-game').hidden=!d.canEdit()||section!=='games'||practiceList;$('#stats-players-btn').hidden=!d.canEdit()||section!=='players';$('#trainings-new').hidden=!d.canEdit()||section!=='trainings';$('#team-page-actions').hidden=!d.canEdit()||section==='dashboard'||(section==='games'&&practiceList);
   const roster=$('#team-roster-grid'),rosterLeft=roster.scrollLeft;roster.dataset.rows=data.players.length>1?'2':'1';roster.innerHTML=data.players.map(p=>{const a=TeamMetrics.attendance(data.trainings,p,today());return '<article class="team-player-card">'+avatar(p)+'<div><strong>'+esc(p.name)+'</strong><small>#'+p.number+' · '+(p.gender==='female'?'女':p.gender==='male'?'男':'未设置')+'</small><small>训练 '+a.present+'/'+a.total+' · '+(a.rate===null?'暂无出勤率':a.rate+'%')+'</small></div>'+(d.canEdit()?'<span class="team-credential '+(p.loginReady?'':'pending')+'">'+(p.loginReady?'口令已设置':'待设置口令')+'</span>':'')+'</article>';}).join('')||empty('名单为空，管理员可以添加队员。');roster.scrollLeft=rosterLeft;syncRosterHint();
   if(loaded&&section!=='dashboard')$('#stats-meta').textContent=section==='players'?data.players.length+' 名队员':section==='games'?(practiceList?data.trainings.flatMap(t=>t.games).length+' 场训练赛':data.games.length+' 场正式比赛'):data.trainings.length+' 次训练';
   if(!loaded){lastDashboard=null;dashboard.innerHTML=panel(error?'暂时无法同步':'正在加载',empty(error?esc(error):'正在连接全队数据…'));return;}
   if(me&&detail.open&&detail.classList.contains('calendar-open')){
    const date=today();
    calendar.refresh(TeamMetrics.schedule(data,me,date),date);
   }
   const scroll=$('.pending-list')?.scrollTop||0;
   let html='';
   if(me){
    html=personalHome(data,me);
   }else{
    const finished=data.games.filter(g=>g.status==='finished'),completed=data.trainings.filter(t=>TeamMetrics.eligible(t,null,today())),goals=finished.reduce((n,g)=>n+g.events.filter(e=>e.kind==='goal').length,0);
    html='<div class="team-metrics">'+card('队员',data.players.length,'一起奔跑的伙伴')+card('正式比赛',finished.length,'已结束的比赛')+card('训练',completed.length,'已完成的训练')+card('得分',goals,'正式比赛累计')+'</div>';
    const total=TeamMetrics.summarize(finished).team;
    html+='<div class="home-block public-impact"><header><h2>正式比赛 · 上场效率</h2><small>仅统计有结果的分</small></header><div class="home-rates">'+impact(total)+'</div><div class="home-figures">'+[['G','得分',total.goals],['A','助攻',total.assists],['SA','二助',total.saGames?total.secondary:'—'],['D','防守',total.steals],['T','失误',total.turnovers]].map(row=>figure(...row)).join('')+'</div></div>';
    if(d.canEdit())html+='<div class="team-admin-note"><span>管理模式已开启</span><button type="button" class="quiet-btn" data-team-create="game">＋ 比赛</button><button type="button" class="quiet-btn" data-team-create="training">＋ 训练</button><button type="button" class="quiet-btn" data-team-create="player">＋ 队员</button></div>';
    const upcoming=data.trainings.filter(t=>t.status==='planned').sort((a,b)=>a.heldOn.localeCompare(b.heldOn));
    html+='<div class="team-dashboard-grid">'+panel('训练安排',upcoming.slice(0,3).map(t=>trainingButton(t)).join('')||empty('暂无待进行的训练。'),'<button type="button" class="team-link" data-team-goto="trainings">全部训练 ↗</button>')+panel('近期比赛',TeamMetrics.gamesByDate(data.games).slice(0,3).map(gameButton).join('')||empty('暂无比赛记录。'),'<button type="button" class="team-link" data-team-goto="games">全部比赛 ↗</button>')+'</div>';
    html+=panel('一起训练',completed.slice().sort((a,b)=>b.heldOn.localeCompare(a.heldOn)).slice(0,3).map(t=>trainingButton(t)).join('')||empty('完成训练后，这里会留下全队的训练记录。'),'<button type="button" class="team-link" data-team-goto="players">队员与全队统计 ↗</button>');
   }
   if(lastDashboard!==html){
    cancelHold();
    dashboard.innerHTML=html;
    lastDashboard=html;
   }
   if($('.pending-list'))$('.pending-list').scrollTop=scroll;
  }
  function openProfile(){if(!state().me){d.login();return;}$('#account-password').open=false;$('#team-password-form').reset();$('#team-profile-status').textContent='';$('#team-profile-current').innerHTML=avatar(state().me,'team-avatar-large');$('#team-profile-dialog').showModal();$('#team-profile-title').focus({preventScroll:true});}
  function releasePhoto(){image?.close?.();image=null;if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;$('#team-avatar-editor').hidden=true;$('#team-avatar-file').value='';}
  function draw(){if(!image)return;const canvas=$('#team-avatar-canvas'),ctx=canvas.getContext('2d'),base=Math.max(256/image.width,256/image.height)*zoom,w=image.width*base,h=image.height*base;offset.x=Math.max(-(w-256)/2,Math.min((w-256)/2,offset.x));offset.y=Math.max(-(h-256)/2,Math.min((h-256)/2,offset.y));ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);ctx.drawImage(image,(256-w)/2+offset.x,(256-h)/2+offset.y,w,h);}
  async function loadPhoto(file){releasePhoto();if(!file)return;if(!file.type.startsWith('image/')||file.size>30*1024*1024){d.toast('请选择 30MB 以内的照片。');return;}try{photoURL=URL.createObjectURL(file);const img=new Image();img.src=photoURL;await img.decode();if(!img.width||!img.height)throw new Error();image=img;zoom=1;offset={x:0,y:0};$('#team-avatar-zoom').value='1';$('#team-avatar-status').textContent='';$('#team-avatar-editor').hidden=false;draw();}catch{releasePhoto();d.toast('无法读取照片，请转为 JPG、PNG 或 WebP 后重试。');}}
  async function savePhoto(){if(!image||profileSaving)return;profileSaving=true;$('#team-avatar-save').disabled=true;$('#team-avatar-status').textContent='正在压缩并保存…';try{const blob=await new Promise(resolve=>$('#team-avatar-canvas').toBlob(resolve,'image/jpeg',.82));if(!blob)throw new Error('无法压缩照片。');const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});const result=await d.api('stats/me',{method:'PUT',body:JSON.stringify({avatar:encoded})});await d.refresh();$('#team-profile-current').innerHTML=avatar(result.player,'team-avatar-large');releasePhoto();d.toast('头像已压缩并保存到服务器。');}catch(error){$('#team-avatar-status').textContent=error.message;}finally{profileSaving=false;$('#team-avatar-save').disabled=false;}}
  function openTrainingInfo(t=null){if(!d.canEdit())return;document.querySelectorAll('.more-menu').forEach(menu=>menu.open=false);trainingEdit=t;$('#team-training-info-title').textContent=t?'训练信息':'新建训练';$('#team-training-name').value=t?.name||today()+' 训练';$('#team-training-date').value=t?.heldOn||today();$('#team-training-status').value=t?.status||'planned';$('#team-training-info-dialog').showModal();$('#team-training-info-title').focus({preventScroll:true});}
  function syncRosterHint(){const roster=$('#team-roster-grid');$('#team-roster-hint').hidden=roster.scrollWidth<=roster.clientWidth+1;}
  if(window.ResizeObserver)new ResizeObserver(syncRosterHint).observe($('#team-roster-grid'));else window.addEventListener('resize',syncRosterHint);
  $('#team-roster-grid').addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const roster=event.currentTarget,card=roster.querySelector('.team-player-card'),step=(card?.getBoundingClientRect().width||240)+(parseFloat(getComputedStyle(roster).columnGap)||0),left=event.key==='Home'?0:event.key==='End'?roster.scrollWidth:roster.scrollLeft+(event.key==='ArrowRight'?step:-step);roster.scrollTo({left,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});});
  $('#admin-tools').addEventListener('click',event=>{
   if(!d.canEdit()){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  $('.account-admin').onclick=async event=>{
   const control=event.currentTarget;
   const status=control.closest('dialog').querySelector('.admin-error');
   status.textContent='';
   control.disabled=true;
   try{await d.toggleEdit();}
   catch(error){status.textContent=error.message;}
   finally{control.disabled=false;}
  };
  $('#stats-login').onclick=()=>{
   $$('.admin-error').forEach(el=>el.textContent='');
   openProfile();
  };
  $('#team-switch-player').onclick=()=>{if(profileSaving)return;$('#team-profile-dialog').close();MobileUI.afterDialogClose(d.login);};
  const logout=$('#stats-logout').onclick;$('#stats-logout').onclick=()=>{if(profileSaving)return;$('#team-profile-dialog').close();logout();};
  document.addEventListener('click',event=>{const tab=event.target.closest('[data-team-tab],[data-team-goto]');if(tab){
   navigate(tab.dataset.teamTab||tab.dataset.teamGoto);
   // The phone navigation stays fixed while the previous section scrolls.
   if(tab.hasAttribute('data-team-tab')&&window.scrollY)window.scrollTo(0,0);
   return;
  }
  const a=event.target.closest('[data-team-average]');if(a){averages=a.dataset.teamAverage==='average';render();return;}if(event.target.closest('[data-team-profile]'))openProfile();const create=event.target.closest('[data-team-create]');if(create){({game:()=>$('#stats-new-game').click(),training:()=>d.requestEdit(()=>openTrainingInfo()),player:()=>$('#stats-players-btn').click()})[create.dataset.teamCreate]();}const review=event.target.closest('[data-team-review]');if(review){if(review.dataset.teamReview==='game')d.openReview(review.dataset.entry);else d.openTrainingReview(review.dataset.entry);} });
  $('#team-dashboard').addEventListener('change',event=>{if(event.target.id==='team-game-source'){practice=event.target.value==='practice';render();}});
  $$('[data-team-close]').forEach(b=>b.onclick=()=>{if(b.dataset.teamClose==='team-profile-dialog'&&profileSaving){d.toast('头像正在保存，请稍候。');return;}$('#'+b.dataset.teamClose).close();});
  $('#team-avatar-file').onchange=event=>loadPhoto(event.target.files[0]);$('#team-avatar-zoom').oninput=event=>{zoom=Number(event.target.value);draw();};$('#team-avatar-cancel').onclick=releasePhoto;$('#team-avatar-save').onclick=savePhoto;
  const canvas=$('#team-avatar-canvas');canvas.addEventListener('pointerdown',event=>{if(!image)return;drag={x:event.clientX,y:event.clientY,ox:offset.x,oy:offset.y,id:event.pointerId};canvas.setPointerCapture(event.pointerId);});canvas.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.id)return;const scale=256/canvas.getBoundingClientRect().width;offset={x:drag.ox+(event.clientX-drag.x)*scale,y:drag.oy+(event.clientY-drag.y)*scale};draw();});['pointerup','pointercancel','lostpointercapture'].forEach(type=>canvas.addEventListener(type,()=>drag=null));
  $('#team-profile-dialog').addEventListener('cancel',event=>{if(profileSaving){event.preventDefault();d.toast('头像正在保存，请稍候。');}});$('#team-profile-dialog').addEventListener('close',()=>{releasePhoto();$('#team-password-form').reset();});
  $('#team-password-form').onsubmit=async event=>{event.preventDefault();if($('#team-new-password').value!==$('#team-confirm-password').value){$('#team-profile-status').textContent='两次新口令不一致。';return;}const button=$('#team-password-form button');button.disabled=true;try{await d.api('stats/me',{method:'PUT',body:JSON.stringify({password:$('#team-new-password').value,currentPassword:$('#team-current-password').value})});leaveProfile(async()=>{await d.refresh(true);d.login();d.toast('个人口令已更新，请重新登录。');});}catch(error){$('#team-profile-status').textContent=error.message;}finally{button.disabled=false;}};
  $('#trainings-new').onclick=()=>openTrainingInfo();$('#team-training-edit').onclick=$('#team-training-date-edit').onclick=()=>openTrainingInfo(d.currentTraining());
  $('#team-training-info-form').onsubmit=async event=>{event.preventDefault();const button=$('#team-training-info-form button[type="submit"]');button.disabled=true;try{const body={name:$('#team-training-name').value.trim(),heldOn:$('#team-training-date').value,status:$('#team-training-status').value};const result=await d.api('stats/trainings'+(trainingEdit?'/'+trainingEdit.id:''),{method:trainingEdit?'PUT':'POST',body:JSON.stringify(body)});$('#team-training-info-dialog').close();await d.refresh();if(!trainingEdit)d.openTraining(result.training.id);d.toast('训练信息已保存。');}catch(error){d.toast(error.message);}finally{button.disabled=false;}};
  function leaveProfile(fn){
   const dialog=$('#team-profile-dialog');
   if(!dialog.open){fn();return;}
   if(profileSaving){d.toast('头像正在保存，请稍候。');return;}
   dialog.close();
   MobileUI.afterDialogClose(fn);
  }
  renderHeader();
  return{render,renderHeader,navigate,openProfile,leaveProfile,afterLogin:()=>{d.openTeam();navigate('dashboard');}};
 }
 return{init};
})();
