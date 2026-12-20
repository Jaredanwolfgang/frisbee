'use strict';
// Keep discussion data in the Tiga window or extension. The endpoint applies
// the same visibility rules as the website. Filtering by video happens locally.
function createTigaPanel(document,{seek,post,preferred}){
 const $=id=>document.getElementById(id);
 const hint=$('hint');
 const idle='请在 B 站打开比赛或训练视频。已打开时，请刷新视频页。';
 const format=t=>{
  const hh=Math.floor(t/3600),mm=Math.floor(t/60)%60;
  return (hh?hh+':'+String(mm).padStart(2,'0'):mm)+':'+String(Math.floor(t)%60).padStart(2,'0');
 };
 const threads=ReviewThreads.mount(document,{format,seek,reply:comment=>composer.chooseReply(comment)});
 const cues=ReviewReminders.mount($('alerts'),format,threads.reveal);
 const composer=createReviewComposer(document,{format,post,preferred,async refresh(id){
  request?.abort();request=null;
  const active=viewer;
  await refresh();
  if(active===viewer)threads.reveal(id);
 }});
 let clip=null,request=null,revision=null,viewer=0,commentsById=new Map(),roster=[];
 const reactions=DiscussionReactions.bind($('timeline'),{
  trusted:true,viewer:()=>viewer,players:()=>roster,lookup:id=>commentsById.get(id),
  async save(c,body){
   await post(c.target.path,body,c.id);
   if(!commentsById.has(c.id)||viewer!==body.expectedPlayer)return;
   request?.abort();request=null;await refresh();
  },
  fail:message=>{$('feedback').textContent=message;}
 });
 function clearComments(message){
  reactions.close();commentsById=new Map();roster=[];
  revision=null;viewer=0;composer.hide();
  cues.reset();cues.index([]);threads.clear();
  $('viewer').textContent=$('game').textContent='';$('summary').hidden=true;
  hint.textContent=message;
 }
 function clearClip(){
  request?.abort();request=null;clip=null;composer.clear();
  $('media').hidden=true;clearComments(idle);
 }
 function render(data){
  const discussion=ReviewThreads.collect(data,clip);
  const {names,comments}=discussion;
  $('game').textContent=names.length>1?names.length+' 场相关录像':names[0]||'当前视频';
  $('summary').hidden=false;
  $('viewer').textContent=viewer?data.me.name:'访客';
  $('count').textContent=String(comments.size);
  hint.textContent=!names.length?'盘队中心没有匹配这条视频和分 P 的记录。':
   !comments.size?'还没有评论。':'';
  reactions.close();commentsById=comments;roster=data.players||[];
  threads.render(discussion,clip,viewer);
  composer.setData(data,discussion);
  cues.index(discussion.cues);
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
  composer.setClock(clip);
  $('media').hidden=false;
  $('part').textContent='P'+clip.page;
  $('clock').textContent=ready?format(clip.seconds):'--:--';
  $('resolution').textContent=clip.height?clip.height+'p':'';
  $('status').textContent=!ready?'等待播放':clip.paused?'暂停':'同步中';
  if(changed){
   hint.textContent='正在匹配 Tiga 评论…';refresh();
  }else if(ready&&revision!==null)cues.tick(clip.seconds,seek);
 }
 $('refresh').onclick=refresh;
 const poll=setInterval(refresh,8000);
 return{update,clearClip,destroy(){clearInterval(poll);clearClip();cues.destroy();}};
}
