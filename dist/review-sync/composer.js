'use strict';
// The PiP window and Chrome sidebar share one editor. Keep identity, audience
// and target in the draft so that a poll can never silently reroute a reply.
function createReviewComposer(document,{format,preferred,post,refresh}){
 const $=id=>document.getElementById(id);
 const form=$('composer'),draft=$('draft'),destination=$('destination'),tag=$('tag');
 const menu=$('people'),mirror=$('mirror'),feedback=$('feedback');
 let viewer=0,players=[],targets=[],comments=new Map(),clip=null;
 let version=0,sending=false,anchor=null,reply=null,limited=false;
 let last='',mentions=[],range=null,selected=0;
 const now=()=>Number.isFinite(clip?.seconds)&&clip.seconds>=0&&clip.seconds<clip.duration&&clip.seconds<=86400
  ?Math.floor(clip.seconds):null;
 const inherited=()=>reply?.privateAudience||null;
 const activeTarget=()=>targets[destination.selectedIndex];
 function closeMenu(){
  range=null;menu.hidden=true;menu.replaceChildren();
  $('mention').setAttribute('aria-expanded','false');draft.removeAttribute('aria-activedescendant');
 }
 function reset(){
  version++;sending=false;draft.readOnly=false;
  draft.value=last='';draft.rows=1;mentions=[];anchor=null;reply=null;limited=false;
  feedback.textContent=$('reply-note').textContent=$('audience').textContent='';
  closeMenu();mirror.hidden=true;mirror.replaceChildren();
  draft.classList.remove('highlighted');$('replying').hidden=$('visibility').hidden=true;
 }
 function clear(){
  reset();viewer=0;players=[];targets=[];comments=new Map();clip=null;
  form.hidden=true;destination.replaceChildren();
 }
 function setData(data,discussion){
  const next=data.me?.id||0;
  if(viewer!==next)reset();
  viewer=next;players=data.players||[];comments=discussion.comments;
  const previous=destination.value;
  targets=discussion.targets;
  destination.replaceChildren();
  for(const t of targets){
   const option=document.createElement('option');
   option.value=t.value;option.textContent=t.label;destination.append(option);
  }
  const retained=targets.find(t=>t.value===previous);
  if(previous&&!retained&&(reply||last.trim())){
   reset();feedback.textContent='原讨论区已不可用，请重新选择后发言。';
  }
  const choice=retained||targets.find(t=>t.path===preferred)||targets[0];
  if(choice)destination.value=choice.value;
  form.hidden=!viewer||!choice;
  if(range)picker();
  sync();
 }
 function chooseReply(comment){
  if(!viewer||sending)return;
  // Leaving a private thread with an unfinished draft must not publish it.
  if(inherited()&&draft.value.trim())limited=true;
  reply=comment;
  if(comment)destination.value=comment.target.value;
  if(!draft.value.trim())limited=false;
  closeMenu();feedback.textContent='';sync();draft.focus({preventScroll:true});
 }
 $('cancel-reply').onclick=()=>chooseReply(null);
 function privacy(){
  const parent=comments.get(reply?.id);
  const stale=reply&&(!parent||reply.target.value!==activeTarget()?.value||
   JSON.stringify(inherited())!==JSON.stringify(parent.privateAudience||null));
  const ids=[...new Set(mentions.map(m=>m.player))];
  const audience=inherited();
  const unavailable=mentions.some(m=>!players.some(p=>p.id===m.player&&p.name===m.name)||
   (audience&&!audience.includes(m.player)));
  const missing=limited&&!ids.length;
  const names=(limited?ids:audience||[]).filter(id=>id!==viewer)
   .map(id=>players.find(p=>p.id===id)?.name||'已离队队友');
  const privateMode=limited||!!audience;
  $('visibility').hidden=!ids.length&&!privateMode&&!stale;
  $('public').textContent=audience?'原参与者':'公开';
  $('private').textContent=audience?'仅 @ 队友':'私密';
  $('public').setAttribute('aria-pressed',String(!limited));
  $('private').setAttribute('aria-pressed',String(limited));
  $('public').disabled=$('private').disabled=!!(sending||stale);
  $('audience').textContent=stale?'原评论已变化，请重新选择回复':
   unavailable?'请重新选择可见范围内的队友':missing?'请先 @ 至少一名队友':
   privateMode?'仅你'+(names.length?'和'+names.join('、'):'')+'可见':'所有人可见';
  form.classList.toggle('is-private',privateMode);
  const label=privateMode?'私密发送':'公开发送';
  $('send').title=label;$('send').setAttribute('aria-label',label);
  return !(stale||unavailable||missing);
 }
 for(const id of ['public','private']){
  $(id).onclick=()=>{if(!sending){limited=id==='private';sync();}};
 }
 function times(text,refs){
  if(!clip?.duration)return [];
  return DiscussionText.typedTimes(text,[],refs,{}).filter(r=>r.seconds<clip.duration).slice(0,20);
 }
 function scroll(){mirror.scrollTop=draft.scrollTop;mirror.scrollLeft=draft.scrollLeft;}
 function highlight(typed){
  const anchors=DiscussionText.clean(last,[...mentions,...typed]);
  mirror.hidden=!anchors.length;draft.classList.toggle('highlighted',!!anchors.length);
  mirror.replaceChildren();
  if(!anchors.length)return;
  const chars=DiscussionText.cp(last);
  let end=0;
  for(const a of anchors){
   const span=document.createElement('span');
   span.className=a.player?'at':'time-text';span.textContent=chars.slice(a.start,a.end).join('');
   mirror.append(chars.slice(end,a.start).join(''),span);end=a.end;
  }
  mirror.append(chars.slice(end).join('')+'\n');scroll();
 }
 draft.onscroll=scroll;
 function sync(){
  if(form.hidden)return;
  const allowed=privacy(),typed=times(last,mentions);
  $('replying').hidden=!reply;
  $('reply-note').textContent=reply?'回复 '+reply.name:'';
  $('cancel-reply').disabled=$('mention').disabled=sending;
  destination.disabled=sending||!!reply;
  draft.placeholder=reply?'回复 '+reply.name+'…':'写下你的观察或心得…';
  const time=anchor??now();
  tag.textContent=typed.length?'已标记 '+typed.length+' 处':time===null?'等待播放':'◷ '+format(time);
  tag.disabled=!!typed.length||now()===null||sending;
  $('send').disabled=sending||!allowed||!viewer||!activeTarget()||!last.trim()||
   !typed.length&&(time===null||!(time<clip?.duration));
  highlight(typed);
 }
 function setClock(state){
  const changed=now()!==Math.floor(state.seconds)||state.duration!==clip?.duration||
   Number.isFinite(clip?.seconds)!==Number.isFinite(state.seconds);
  clip=state;
  if(changed)sync();
 }
 function change(){
  if(sending)return;
  mentions=DiscussionText.rebase(last,draft.value,mentions);last=draft.value;
  draft.rows=1;draft.rows=Math.max(1,Math.min(4,Math.ceil((draft.scrollHeight-16)/21)));
  if(!last.trim())anchor=null;
  else if(anchor===null)anchor=now();
  feedback.textContent='';sync();picker();
 }
 function insert(from,to,chunk,person){
  const value=last.slice(0,from)+chunk+last.slice(to);
  if(value.length>800){feedback.textContent='评论最多 800 字。';return;}
  mentions=DiscussionText.replace(last,mentions,from,to,chunk);
  if(person){
   const start=DiscussionText.cp(last.slice(0,from)).length;
   mentions.push({start,end:start+DiscussionText.cp('@'+person.name).length,player:person.id,name:person.name});
   mentions.sort((a,b)=>a.start-b.start);
  }
  draft.value=last=value;
  draft.focus({preventScroll:true});draft.setSelectionRange(from+chunk.length,from+chunk.length);
  change();
 }
 function select(person){
  if(!range||sending)return;
  if(mentions.length>=20){feedback.textContent='每条评论最多提及 20 次队友。';return;}
  insert(range.start,range.end,'@'+person.name+' ',person);
 }
 function mark(index){
  const options=menu.querySelectorAll('button');
  if(!options.length)return;
  selected=(index+options.length)%options.length;
  options.forEach((el,i)=>el.setAttribute('aria-selected',String(i===selected)));
  draft.setAttribute('aria-activedescendant',options[selected].id);
  options[selected].scrollIntoView?.({block:'nearest'});
 }
 function picker(){
  closeMenu();
  if(sending||form.hidden)return;
  range=DiscussionText.mentionToken(draft,mentions);
  if(!range)return;
  const choices=DiscussionText.mentionChoices(players,viewer,range.query,inherited());
  for(const p of choices){
   const option=document.createElement('button');
   option.type='button';option.id='player-'+p.id;option.tabIndex=-1;option.setAttribute('role','option');
   const name=document.createElement('span'),number=document.createElement('small');
   name.textContent=p.name;number.textContent='#'+p.number;
   option.append(ReviewThreads.avatar(document,p),name,number);
   option.onmousedown=e=>e.preventDefault();option.onclick=()=>select(p);menu.append(option);
  }
  if(!choices.length)menu.textContent='没有匹配的队友，试试盘名或队号';
  $('mention').setAttribute('aria-expanded','true');menu.hidden=false;mark(0);
 }
 $('mention').onmousedown=e=>e.preventDefault();
 $('mention').onclick=()=>{
  if(sending)return;
  if(range){closeMenu();draft.focus();return;}
  if(DiscussionText.mentionToken(draft,mentions)){draft.focus();picker();return;}
  insert(draft.selectionStart,draft.selectionEnd,'@');
 };
 draft.oninput=change;draft.oncompositionend=change;draft.onclick=picker;
 draft.onkeyup=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))picker();};
 draft.onkeydown=e=>{
  if(!range||e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();closeMenu();}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mark(selected+(e.key==='ArrowDown'?1:-1));}
  if(e.key==='Enter'&&menu.querySelector('button')){
   e.preventDefault();menu.querySelectorAll('button')[selected].click();
  }
 };
 draft.onblur=e=>{if(!menu.contains(e.relatedTarget))closeMenu();};
 tag.onclick=()=>{anchor=now();sync();};
 destination.onchange=sync;
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!event.isTrusted||sending||form.hidden||!viewer||!clip||draft.value!==last||!privacy())return;
  const target=activeTarget(),trimmed=DiscussionText.trim(last,mentions);
  let text=trimmed.text;
  if(!text||!target)return;
  const videoRefs=times(text,trimmed.refs).map(({start,end,seconds})=>
   ({start,end,seconds,gameId:target.gameId,key:clip.key,page:clip.page}));
  if(!videoRefs.length){
   const seconds=anchor??now();
   if(seconds===null||!(seconds<clip.duration))return;
   const start=DiscussionText.cp(text).length+1;
   text+=' '+format(seconds);
   videoRefs.push({gameId:target.gameId,key:clip.key,page:clip.page,seconds,start,end:DiscussionText.cp(text).length});
  }
  if(DiscussionText.cp(text).length>800){feedback.textContent='加上时间后超过 800 字，请精简评论。';return;}
  const seq=version,privateMode=limited||!!inherited();
  closeMenu();sending=draft.readOnly=true;sync();feedback.textContent='发送中…';
  try{
   const id=await post(target.path,{expectedPlayer:viewer,text,videoRefs,private:limited,
    parentId:reply?.id||null,expectedAudience:inherited(),
    mentions:trimmed.refs.map(({player,start,end})=>({player,start,end}))});
   if(seq!==version)return;
   reset();sync();
   feedback.textContent=privateMode?'已私密发送':'已发送到 '+target.label;
   await refresh(id);
  }catch(error){
   if(seq===version)feedback.textContent=error.message||'发送失败，请重试。';
  }finally{
   if(seq===version){sending=draft.readOnly=false;sync();}
  }
 };
 return {clear,setData,setClock,chooseReply,hide(){form.hidden=true;closeMenu();}};
}
