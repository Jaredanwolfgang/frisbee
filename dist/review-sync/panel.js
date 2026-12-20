'use strict';
// Keep discussion data in the Tiga window or extension. The endpoint applies
// the same visibility rules as the website. Filtering by video happens locally.
function createTigaPanel(document,{seek,post,preferred}){
 const $=id=>document.getElementById(id);
 const form=$('composer'),draft=$('draft'),destination=$('destination'),tag=$('tag');
 const hint=$('hint'),timeline=$('timeline');
 const idle='请在 B 站打开比赛或训练视频。已打开时，请刷新视频页。';
 const format=t=>{
  const hh=Math.floor(t/3600),mm=Math.floor(t/60)%60;
  return (hh?hh+':'+String(mm).padStart(2,'0'):mm)+':'+String(Math.floor(t)%60).padStart(2,'0');
 };
 const rows=new Map();
 const cues=ReviewReminders.mount($('alerts'),format,(id,time)=>{
  const row=rows.get(id+':'+time);
  row?.focus({preventScroll:true});
  row?.scrollIntoView({block:'nearest'});
 });
 let clip=null,request=null,revision=null,viewer=0;
 function clearComments(message){
  revision=null;viewer=0;form.hidden=true;
  cues.reset();cues.index([]);rows.clear();timeline.replaceChildren();
  $('viewer').textContent=$('game').textContent='';$('summary').hidden=true;
  hint.textContent=message;
 }
 function clearClip(){
  request?.abort();request=null;clip=null;resetDraft();
  $('media').hidden=true;clearComments(idle);
 }
 function collect(data){
  const names=new Set(),items=[],targets=[];
  function add(game,comments,source,path){
   if(!game.videoMeta||game.videoMeta.key!==clip.key)return;
   const visible=comments.filter(c=>!c.privateAudience||viewer&&c.privateAudience.includes(viewer));
   const entries=ReviewReminders.collect(visible,r=>
    r.gameId===game.id&&r.key===clip.key&&r.page===clip.page);
   if(entries.length||(game.videoMeta.page||1)===clip.page){
    names.add(game.name);
    targets.push({gameId:game.id,path,label:source});
   }
   for(const item of entries)items.push({...item,source});
  }
  for(const g of data.games)add(g,g.comments,g.name,'games/'+g.id);
  for(const training of data.trainings){
   for(const g of training.games){
    add(g,g.comments,g.name,'games/'+g.id);
    add(g,training.comments,'训练讨论 · '+g.name,'trainings/'+training.id);
   }
  }
  items.sort((a,b)=>a.time-b.time||a.id-b.id);
  return {names:[...names],items,targets};
 }
 function render(data){
  const {names,items,targets}=collect(data);
  destinations(targets);
  $('game').textContent=names.length>1?names.length+' 场相关录像':names[0]||'当前视频';
  $('summary').hidden=false;
  $('viewer').textContent=viewer?data.me.name:'访客 · 仅公开评论';
  $('count').textContent=String(items.length);
  hint.textContent=!names.length?'盘队中心没有匹配这条视频和分 P 的记录。':
   !items.length?'这一段还没有可见的时间点评论。':'';
  const fragment=document.createDocumentFragment();
  rows.clear();
  for(const item of items){
   const row=document.createElement('article');
   row.tabIndex=-1;row.setAttribute('role','listitem');
   row.innerHTML='<div class="byline"><button type="button" class="stamp"></button><strong></strong><small></small></div><p></p><footer></footer>';
   const button=row.querySelector('button');
   button.textContent=format(item.time);
   button.title='跳到 '+format(item.time);
   const target={key:clip.key,page:clip.page,seconds:item.time};
   button.onclick=()=>seek(target);
   row.querySelector('strong').textContent=item.name;
   row.querySelector('small').textContent=item.private?'私密':'';
   row.querySelector('p').textContent=item.text;
   if(names.length>1||item.source!==names[0])row.querySelector('footer').textContent=item.source;
   else row.querySelector('footer').remove();
   rows.set(item.id+':'+item.time,row);fragment.append(row);
  }
  const top=timeline.scrollTop;
  timeline.replaceChildren(fragment);timeline.scrollTop=top;
  cues.index(items);
  if(clip.seconds!==null)cues.tick(clip.seconds);
 }
 async function refresh(){
  if(!clip||request)return;
  const controller=new AbortController();
  request=controller;
  const timer=setTimeout(()=>controller.abort(),10000);
  try{
   const query=revision===null?'':'?revision='+revision+'&viewer='+viewer;
   const response=await fetch('https://jaredan.site/frisbee/api/stats'+query,{
    credentials:'include',cache:'no-store',redirect:'error',signal:controller.signal
   });
   if(!response.ok)throw Error('stats');
   const data=await response.json();
   if(request!==controller)return;
   const next=data.me?.id||0;
   if(data.unchanged&&next===viewer&&revision!==null)return;
   if(next!==viewer)clearComments('');
   if(draftOwner&&draftOwner!==next)resetDraft();
   viewer=next;
   render(data);
   revision=data.revision;
  }catch{
   if(request===controller)clearComments('暂时无法同步评论，请检查网络或点击右上角刷新。');
  }finally{
   clearTimeout(timer);
   if(request===controller)request=null;
  }
 }
 function update({state,seek}){
  if(!state){clearClip();return;}
  const changed=state.key!==clip?.key||state.page!==clip?.page;
  if(changed)clearClip();
  clip=state;
  const ready=Number.isFinite(clip.seconds);
  if(!form.hidden)syncComposer();
  $('media').hidden=false;
  $('part').textContent='P'+clip.page;
  $('clock').textContent=ready?format(clip.seconds):'--:--';
  $('resolution').textContent=clip.height?clip.height+'p':'';
  $('status').textContent=!ready?'等待播放':clip.paused?'暂停':'同步中';
  if(changed){
   hint.textContent='正在匹配 Tiga 评论…';refresh();
  }else if(ready&&revision!==null)cues.tick(clip.seconds,seek);
 }
 let anchor=null,draftOwner=0,sending=false,version=0,targets=[];
 function resetDraft(){
  version++;draft.value='';draft.rows=1;anchor=null;draftOwner=0;
  sending=false;draft.readOnly=false;destination.disabled=false;
  $('feedback').textContent='';destination.replaceChildren();targets=[];
 }
 function destinations(next){
  const previous=destination.value;
  targets=next;
  const value=t=>t.path+':'+t.gameId;
  destination.replaceChildren();
  for(const choice of targets){
   const option=document.createElement('option');
   option.value=value(choice);option.textContent=choice.label;
   destination.append(option);
  }
  const choice=targets.find(t=>value(t)===previous)||targets.find(t=>t.path===preferred)||targets[0];
  if(choice)destination.value=value(choice);
  form.hidden=!viewer||!choice;
  syncComposer();
 }
 const now=()=>clip&&Number.isFinite(clip.seconds)&&clip.seconds>=0&&clip.seconds<clip.duration&&clip.seconds<=86400
  ?Math.floor(clip.seconds):null;
 function markers(text,target){
  if(!target||!clip?.duration)return [];
  return DiscussionText.typedTimes(text,[],[],{}).filter(r=>r.seconds<clip.duration).slice(0,20)
   .map(({start,end,seconds})=>({start,end,seconds,gameId:target.gameId,key:clip.key,page:clip.page}));
 }
 function syncComposer(){
  const target=targets[destination.selectedIndex];
  const typed=markers(draft.value.trim(),target);
  const time=anchor??now();
  tag.textContent=typed.length?'已标记 '+typed.length+' 处':time===null?'等待播放':'◷ '+format(time);
  tag.disabled=!!typed.length||now()===null||sending;
  $('send').disabled=sending||!viewer||!target||!draft.value.trim()||
   !typed.length&&(time===null||!(time<clip.duration));
 }
 draft.oninput=()=>{
  draftOwner=viewer;
  draft.rows=1;
  draft.rows=Math.max(1,Math.min(4,Math.ceil((draft.scrollHeight-16)/21)));
  if(!draft.value.trim())anchor=null;
  else if(anchor===null)anchor=now();
  $('feedback').textContent='';syncComposer();
 };
 tag.onclick=()=>{anchor=now();syncComposer();};
 destination.onchange=syncComposer;
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!event.isTrusted||sending||form.hidden||!viewer||viewer!==draftOwner||!clip)return;
  const target=targets[destination.selectedIndex];
  let text=draft.value.trim();
  if(!text||!target)return;
  const videoRefs=markers(text,target);
  if(!videoRefs.length){
   const seconds=anchor??now();
   if(seconds===null||!(seconds<clip.duration))return;
   const start=Array.from(text).length+1;
   text+=' '+format(seconds);
   videoRefs.push({gameId:target.gameId,key:clip.key,page:clip.page,seconds,start,end:Array.from(text).length});
  }
  if(Array.from(text).length>800){$('feedback').textContent='加上时间后超过 800 字，请精简评论。';return;}
  const sequence=version;
  sending=draft.readOnly=destination.disabled=true;
  syncComposer();$('feedback').textContent='发送中…';
  try{
   await post(target.path,{expectedPlayer:viewer,text,videoRefs});
   if(sequence!==version)return;
   draft.value='';draft.rows=1;anchor=null;draftOwner=0;
   $('feedback').textContent='已公开发送到 '+target.label;
   request?.abort();request=null;await refresh();
  }catch(error){
   if(sequence===version)$('feedback').textContent=error.message||'发送失败，请重试。';
  }finally{
   if(sequence===version){sending=draft.readOnly=destination.disabled=false;syncComposer();}
  }
 };
 $('refresh').onclick=refresh;
 const poll=setInterval(refresh,8000);
 return{update,clearClip,destroy(){clearInterval(poll);clearClip();cues.destroy();}};
}
