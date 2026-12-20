'use strict';
// Desktop only. Keep the iframe in place while resizing or entering fullscreen.
const VideoReview=(()=>{
 const desktop=()=>typeof window!=='undefined'&&window.innerWidth>=940&&
  !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
 const svg=path=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+path+'"/></svg>';
 const expand=svg('M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5');
 const shrink=svg('M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5');
 const panel=svg('M3 4h18v16H3zM13 4v16');
 const localIcon=svg('M3 5h18v12H3zM8 21h8m-4-4v4');
 // Keep only the markers belonging to this exact game, upload and part.
 function reminders(host,openComment){
  const shelf=document.createElement('div');
  shelf.className='review-notices';shelf.setAttribute('role','log');
  shelf.setAttribute('aria-label','视频时间点评论');host.append(shelf);
  const live=new Map(),markers=new Map();
  let last=null;
  function drop(card){
   clearTimeout(live.get(card).timer);live.delete(card);card.remove();
  }
  function reset(){
   last=null;
   for(const card of live.keys())drop(card);
  }
  function index(comments,game,page){
   markers.clear();
   for(const c of comments){
    if(c.deleted||(!c.videoRefs?.length&&!c.video))continue;
    const {refs,text}=DiscussionText.draft(c,BiliVideo.formatTime);
    for(const r of refs){
     if(!r.available||r.gameId!==game.id||r.key!==game.videoMeta.key||r.page!==page)continue;
     if(!markers.has(r.seconds))markers.set(r.seconds,new Map());
     const body=refs.length===1&&r.end===DiscussionText.cp(text).length
      ?DiscussionText.cp(text).slice(0,r.start).join('').trim():text;
     markers.get(r.seconds).set(c.id,{id:c.id,name:c.name,text:body||'查看时间标记',private:!!c.privateAudience});
    }
   }
   // Hide edited or no-longer-visible comments even while their timer is running.
   for(const [card,{time,item}] of live){
    const next=markers.get(time)?.get(item.id);
    if(!next||next.text!==item.text||next.private!==item.private||next.name!==item.name)drop(card);
   }
  }
  function show(time,item){
   if(live.size>=3)drop(live.keys().next().value);
   const card=document.createElement('button');
   card.type='button';card.className='review-notice';
   card.innerHTML='<strong></strong><time></time><span></span>';
   card.querySelector('strong').textContent=item.name+(item.private?' · 私密':'');
   card.querySelector('time').textContent=BiliVideo.formatTime(time);
   card.querySelector('span').textContent=item.text;
   card.title='查看原评论';
   card.onclick=()=>{openComment(item.id);for(const el of live.keys())drop(el);};
   shelf.append(card);
   live.set(card,{time,item,timer:setTimeout(()=>drop(card),3000)});
  }
  function tick(seconds,jump=false){
   const t=Math.floor(seconds);
   if(jump||(last!=null&&(t<last||t-last>2)))reset();
   if(t===last)return;
   for(let n=last==null?t:last+1;n<=t;n++){
    const bucket=markers.get(n);
    if(bucket)for(const item of bucket.values())show(n,item);
   }
   last=t;
  }
  return{index,tick,reset,destroy(){reset();shelf.remove();}};
 }
 function mount(host,onSource,openComment){
  const $=s=>host.querySelector(s),media=$('.discussion-media');
  const controls=document.createElement('div');
  controls.className='review-controls';
  controls.innerHTML='<span class="review-caption"></span><span class="review-sent" role="status"></span><button type="button" data-review="panel"></button><button type="button" data-review="full"></button>';
  const stage=document.createElement('div');stage.className='review-local';stage.hidden=true;
  const sources=document.createElement('div');sources.className='review-sources';
  sources.innerHTML='<button type="button" data-review="local"></button><input type="file" accept="video/*" hidden><span role="status"></span><button type="button" data-review="help" aria-expanded="false">同步提醒</button>';
  const help=document.createElement('div');help.className='review-help';help.hidden=true;
  const version=document.documentElement.dataset.assetsVersion;
  help.innerHTML='播放同一分 P 的本地原片，全屏时会自动提示标记评论，视频仅在本机播放。<br>用 B 站播放时，可在电脑 Chrome 安装 Tiga 进度同步扩展。它只将播放器时间传给本站。<br>';
  if(version){
   const link=document.createElement('a');link.href='assets/'+version+'/tiga-review-sync.zip';
   link.download='tiga-review-sync.zip';link.textContent='下载扩展';help.append(link);
   help.append('并解压，在 chrome://extensions 开启开发者模式，选择「加载已解压的扩展程序」，选中解压后的文件夹，再刷新本页。');
  }else help.append('开发预览使用 dist/review-sync 目录，扩展仅连接正式站。');
  const info=sources.querySelector('[data-review=help]');
  function showHelp(open){
   help.hidden=!open;
   info.setAttribute('aria-expanded',String(open));
   info.textContent=open?'收起说明':'同步提醒';
  }
  info.onclick=()=>showHelp(help.hidden);
  const divider=document.createElement('div');divider.className='review-divider';divider.tabIndex=0;
  divider.setAttribute('role','separator');divider.setAttribute('aria-orientation','vertical');
  divider.setAttribute('aria-label','调整视频和评论宽度');divider.title='拖动调整宽度，双击恢复默认';
  divider.setAttribute('aria-valuemin','30');divider.setAttribute('aria-valuemax','70');
  media.prepend(controls);media.append(stage,sources,help);media.after(divider);
  const full=$('[data-review=full]'),toggle=$('[data-review=panel]'),choose=$('[data-review=local]');
  const file=sources.querySelector('input'),note=sources.querySelector('span');
  let focus=false,collapsed=false,thread=false,native=false,disposed=false;
  let source='',picking='',page=1,seconds=null,player=null,objectURL='',drag=null;
  let share=46,clock=null,sentTimer=null;
  const cues=reminders(host,id=>{thread=true;layout();openComment(id);});
  // The optional desktop companion reports only the active iframe's media clock.
  function progress(event){
   if(player||event.origin!=='https://player.bilibili.com'||event.data?.type!=='tiga:clock'
    ||!event.source||event.source!==$('iframe')?.contentWindow)return;
   const t=event.data.seconds;
   if(!Number.isFinite(t)||t<0||t>86400)return;
   const first=clock==null;clock=t;
   if(first)caption();
   if(focus)cues.tick(t,event.data.seek===true);
  }
  window.addEventListener?.('message',progress);
  function frameChanged(){
   clock=null;cues.reset();caption();
  }
  function currentTime(){
   const t=player?(player.readyState?player.currentTime:null):clock;
   return t==null?null:Math.floor(t);
  }
  function sent(){
   if(!focus)return;
   const label=$('.review-sent');label.textContent='已发送';
   clearTimeout(sentTimer);sentTimer=setTimeout(()=>label.textContent='',1800);
  }

  function size(n){
   share=Math.min(70,Math.max(30,Math.round(n)));
   host.style.setProperty('--video-share',share+'%');
   divider.setAttribute('aria-valuenow',String(share));
  }
  size(share);
  divider.onpointerdown=e=>{
   if(e.button!==0)return;
   drag=e.pointerId;divider.setPointerCapture(drag);host.classList.add('review-sizing');
  };
  divider.onpointermove=e=>{
   if(drag!==e.pointerId)return;
   const box=host.getBoundingClientRect();
   if(box.width)size(100*(e.clientX-box.left)/box.width);
  };
  divider.onlostpointercapture=()=>{drag=null;host.classList.remove('review-sizing');};
  divider.ondblclick=()=>size(46);
  divider.onkeydown=e=>{
   const next={Home:30,End:70,ArrowLeft:share-2,ArrowRight:share+2,Enter:46}[e.key];
   if(typeof next==='number'){e.preventDefault();size(next);}
  };
  function layout(){
   host.classList.toggle('review-full',focus);
   host.classList.toggle('review-collapsed',!focus&&collapsed);
   host.classList.toggle('review-wide',focus&&!thread);
   full.innerHTML=focus?shrink+'退出全屏':expand+'全屏复盘';
   full.setAttribute('aria-pressed',String(focus));
   toggle.innerHTML=panel+(focus?(thread?'隐藏评论':'查看评论'):(collapsed?'展开视频':'收起视频'));
   toggle.setAttribute('aria-expanded',String(focus?thread:!collapsed));
   if(focus&&!thread){
    controls.insertBefore(sources,toggle);
    media.insertBefore(help,controls.nextSibling);
   }else if(sources.parentElement!==media)media.append(sources,help);
   if(!focus)host.classList.remove('review-fallback');
  }
  function exit(){
   if(!focus)return;
   focus=native=false;cues.reset();layout();
   clearTimeout(sentTimer);$('.review-sent').textContent='';
   if(document.fullscreenElement===host)document.exitFullscreen().catch(()=>{});
  }
  function fullscreenChanged(){
   if(document.fullscreenElement===host)native=true;
   else if(native&&!document.fullscreenElement)exit();
  }
  function escape(e){
   if(focus&&e.key==='Escape'&&!document.fullscreenElement&&!e.defaultPrevented)exit();
  }
  document.addEventListener('fullscreenchange',fullscreenChanged);
  document.addEventListener('keydown',escape);
  full.onclick=async()=>{
   if(focus){exit();return;}
   focus=true;thread=false;layout();
   if(currentTime()!=null)cues.tick(currentTime());
   // Browser-denied or unsupported fullscreen still has a viewport-sized layout.
   host.classList.add('review-fallback');
   try{
    await host.requestFullscreen();
    if((disposed||!focus)&&document.fullscreenElement===host)await document.exitFullscreen();
   }catch{/* Retain the in-page layout. */}
  };
  toggle.onclick=()=>{if(focus)thread=!thread;else collapsed=!collapsed;layout();};
  function release(){
   cues.reset();
   if(!player)return;
   player.pause();player.removeAttribute('src');player.load();player.remove();
   URL.revokeObjectURL(objectURL);objectURL='';player=null;
   stage.hidden=true;
  }
  function caption(){
   const time=seconds==null?'':' · '+BiliVideo.formatTime(seconds);
   $('.review-caption').textContent=(player?'本地原片':'B 站')+' · P'+page+time;
   choose.innerHTML=localIcon+(player?'切回 B 站':'本地原片');
   info.hidden=!!player||clock!=null;
   if(info.hidden)showHelp(false);
   note.textContent=player?'仅本机播放 · 全屏时间提醒已开启':clock!=null?'进度已同步 · 全屏时间提醒已开启':'全屏时按时间显示评论';
  }
  function seek(t){
   if(!player)return;
   if(t>=player.duration){note.textContent='时间点超出原片时长，请核对分 P 或切回 B 站。';return;}
   player.currentTime=t;
  }
  choose.onclick=()=>{
   if(player){release();caption();onSource();return;}
   picking=source;file.click();
  };
  file.onchange=()=>{
   const selected=file.files?.[0];file.value='';
   if(!selected||disposed||source!==picking)return;
   objectURL=URL.createObjectURL(selected);
   const video=document.createElement('video');player=video;
   video.controls=true;video.playsInline=true;video.preload='metadata';
   video.setAttribute('aria-label','当前分 P 的本地原片');
   const advance=jump=>{
    if(player===video&&focus&&video.readyState&&!video.seeking)cues.tick(video.currentTime,jump);
   };
   video.ontimeupdate=()=>advance(false);
   video.onplaying=()=>advance(false);
   video.onloadeddata=()=>advance(false);
   video.onseeking=()=>{if(player===video)cues.reset();};
   video.onseeked=()=>advance(true);
   video.onloadedmetadata=()=>{if(player===video&&seconds!=null)seek(seconds);};
   video.onerror=()=>{
    if(player!==video)return;
    release();caption();onSource();note.textContent='无法播放这个文件，请选择浏览器支持的视频。';
   };
   video.src=objectURL;stage.append(video);stage.hidden=false;caption();onSource();
  };
  function sync(game,part,time,comments){
   const key=JSON.stringify([game.id,game.videoMeta.key,game.videoMeta.page,part]);
   cues.index(comments,game,part);
   if(key!==source||page!==part||time!==seconds){
    if(key!==source)release();
    source=key;page=part;seconds=time;caption();
   }
   host.classList.toggle('review-local-active',!!player);
  }
  function showVideo(t){
   if(collapsed&&!focus){collapsed=false;layout();}
   if(player)seek(t);
   else if(focus&&clock==null)cues.tick(t,true);
  }
  function destroy(){
   disposed=true;exit();release();
   window.removeEventListener?.('message',progress);
   clearTimeout(sentTimer);cues.destroy();help.remove();
   document.removeEventListener('fullscreenchange',fullscreenChanged);
   document.removeEventListener('keydown',escape);
   controls.remove();divider.remove();sources.remove();stage.remove();
   host.classList.remove('has-review','review-sizing','review-collapsed','review-local-active');
   host.style.removeProperty('--video-share');
  }
  host.classList.add('has-review');layout();
  return{sync,showVideo,exit,destroy,frameChanged,sent,currentTime,local:()=>!!player};
 }
 return{desktop,mount};
})();
