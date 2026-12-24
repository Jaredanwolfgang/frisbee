'use strict';
const TeamMessages=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const display=count=>count>99?'99+':String(count);
 const badge=count=>Number.isSafeInteger(count)&&count>0?'<i class="unread-count" aria-label="'+count+' 条未读消息">'+display(count)+'</i>':'';
 function updateAvatar(me,unread){
  const button=document.querySelector('#stats-login'),badge=button.querySelector('.notification-dot');
  const count=me&&unread||0;
  badge.hidden=!count;
  badge.textContent=count?display(count):'';
  button.setAttribute('aria-label',me?'我的账号，'+me.name+(count?'，'+count+' 条未读消息':''):document.querySelector('#guest-name').textContent+'，队员登录');
 }
 function init(d){const $=s=>document.querySelector(s),page=$('#team-notifications-page'),button=$('#team-notifications');let actor=null,token=0,rows=[],offset=null,loading=false,revision;
  function draw(){const list=$('[data-messages-list]');list.innerHTML=rows.map(m=>'<button type="button" class="team-message'+(m.unread?' has-alert':'')+'" data-message-open="'+m.id+'"><span class="discussion-avatar">'+(/^api\/stats\/avatars\/\d+\/[a-f0-9]+$/.test(m.avatar||'')?'<img src="'+esc(m.avatar)+'" width="36" height="36" alt="" loading="lazy">':esc(m.name.slice(0,1)))+'</span><span><strong>'+esc(m.name)+' <small>'+(m.gameId?'在赛后讨论中':'在训练讨论中')+(m.type==='reply'?'回复了你':' @ 了你')+'</small></strong><small>'+esc(m.heldOn||'日期未设置')+' · '+esc([m.trainingName,m.gameName].filter(Boolean).join(' · '))+'</small><p>'+esc(LiteMarkdown.text(m.text))+'</p></span></button>').join('');}
  function update(){
   const id=d.getMe()?.id||null,next=d.getRevision?.(),switched=id!==actor;
   const invalidate=next!==revision;
   revision=next;
   if(switched||invalidate){
    actor=id;token++;rows=[];offset=null;loading=false;draw();
    $('[data-messages-more]').hidden=true;
    if(!page.hidden){
     if(switched)d.back();
     else load(true);
    }
   }
   const summary=d.getSummary(),ids=summary.commentIds&&new Set(summary.commentIds);
   let changed=false;
   for(const m of rows){
    const hasUnread=m.gameId?summary.games?.[m.gameId]:(summary.trainingComments||summary.trainings)?.[m.trainingId];
    const unread=ids?ids.has(m.commentId):m.unread&&!!hasUnread;
    if(unread!==m.unread){m.unread=unread;changed=true;}
   }
   if(changed)draw();
   const count=actor&&summary.unread||0,badge=$('#team-profile-unread');
   updateAvatar(d.getMe(),count);
   button.hidden=!actor;
   badge.hidden=!count;
   badge.textContent=count?display(count):'';
   button.setAttribute('aria-label',count?'我的消息，'+count+' 条未读消息':'我的消息');
   $('[data-messages-read]').disabled=!count;
  }
  async function load(reset=false){if(loading||!actor)return;if(reset){rows=[];offset=null;draw();$('[data-messages-more]').hidden=true;}loading=true;const request=++token,id=actor;$('[data-messages-status]').textContent='正在读取消息…';try{const result=await d.api('stats/notifications?offset='+(reset?0:offset||0));if(request!==token||actor!==id)return;rows=reset?result.messages:[...rows,...result.messages];offset=result.nextOffset;d.onSummary(result.summary);draw();$('[data-messages-more]').hidden=offset===null;$('[data-messages-status]').textContent=rows.length?'':'还没有收到队友的回复或 @ 提醒。';}catch(error){if(request===token)$('[data-messages-status]').textContent=error.message;}finally{if(request===token)loading=false;}}
  button.onclick=()=>{update();if(actor)d.show();};
  $('[data-messages-close]').onclick=d.back;$('[data-messages-more]').onclick=()=>load();
  $('[data-messages-read]').onclick=async()=>{const id=actor;try{const result=await d.api('stats/notifications/read',{method:'POST',body:JSON.stringify({all:true})});if(id!==actor)return;rows.forEach(m=>m.unread=false);d.onSummary(result.summary);draw();}catch(e){d.toast(e.message);}};
  $('[data-messages-list]').onclick=async event=>{const target=event.target.closest('[data-message-open]'),message=rows.find(m=>m.id===Number(target?.dataset.messageOpen));if(!message)return;const id=actor;try{await d.openMessage(message);if(id!==actor)return;const result=await d.api('stats/notifications/read',{method:'POST',body:JSON.stringify({id:message.id})});if(id!==actor)return;message.unread=false;d.onSummary(result.summary);draw();}catch(e){d.toast(e.message);}};
  return{update,open(){update();if(actor)load(true);}};
 }
 return{init,badge,display,updateAvatar};
})();
