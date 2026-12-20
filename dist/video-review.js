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
  controls.innerHTML='<button type="button" data-review="help" aria-expanded="false"></button><span class="review-sent" role="status"></span><button type="button" data-review="panel"></button><button type="button" data-review="full"></button>';
  const info=controls.querySelector('[data-review=help]');
  const stage=document.createElement('div');stage.className='review-local';stage.hidden=true;
  const help=document.createElement('div');help.className='review-help';help.hidden=true;
  help.id=host.id+'-review-help';info.setAttribute('aria-controls',help.id);
  help.innerHTML='<div class="review-help-status"></div><div class="review-install"></div><div class="review-sources"><a class="review-original" target="_blank" rel="noopener noreferrer">原站画质 ↗</a><button type="button" data-review="local"></button><input type="file" accept="video/*" hidden><button type="button" data-review="retry">重新加载</button></div>';
  const install=help.querySelector('.review-install'),retry=help.querySelector('[data-review=retry]'),original=help.querySelector('.review-original');
  const version=document.documentElement.dataset.assetsVersion;
  if(version){
   const link=document.createElement('a');link.href='assets/'+version+'/tiga-review-sync.zip';
   link.download='tiga-review-sync.zip';link.textContent='下载 Tiga 同步扩展';install.append(link);
   install.append('，解压后打开 chrome://extensions，开启开发者模式，点击「加载已解压的扩展程序」选择解压后的目录，再刷新本页。');
  }else install.textContent='开发预览使用 dist/review-sync 目录，扩展仅连接正式站。';
  function showHelp(open){
   help.hidden=!open;
   info.setAttribute('aria-expanded',String(open));
  }
  info.onclick=()=>{if(collapsed&&!focus){collapsed=false;layout();}showHelp(help.hidden);};
  retry.onclick=()=>{showHelp(false);$('.discussion-video-controls button')?.click();};
  const divider=document.createElement('div');divider.className='review-divider';divider.tabIndex=0;
  divider.setAttribute('role','separator');divider.setAttribute('aria-orientation','vertical');
  divider.setAttribute('aria-label','调整视频和评论宽度');divider.title='拖动调整宽度，双击恢复默认';
  divider.setAttribute('aria-valuemin','30');divider.setAttribute('aria-valuemax','70');
  media.prepend(controls,help);media.append(stage);media.after(divider);
  const full=$('[data-review=full]'),toggle=$('[data-review=panel]'),choose=$('[data-review=local]');
  const file=help.querySelector('input'),note=help.querySelector('.review-help-status');
  let focus=false,collapsed=false,thread=false,native=false,disposed=false;
  let source='',picking='',meta=null,page=1,seconds=null,player=null,objectURL='',drag=null;
  let share=46,clock=null,frameHeight=0,sentTimer=null;
  const cues=reminders(host,id=>{thread=true;layout();openComment(id);});
  // Accept timing and resolution only from the current player, including older time-only companions.
  function progress(event){
   if(player||event.origin!=='https://player.bilibili.com'||event.data?.type!=='tiga:clock'
    ||!event.source||event.source!==$('iframe')?.contentWindow)return;
   const t=event.data.seconds;
   if(!Number.isFinite(t)||t<0||t>86400)return;
   const h=event.data.height;
   const height=Number.isInteger(h)&&h>0&&h<=16384?h:0;
   const first=clock==null,changed=first||Math.floor(clock)!==Math.floor(t)||frameHeight!==height;
   clock=t;frameHeight=height;
   if(first){caption();showHelp(false);}
   else if(changed)updateTime();
   if(focus)cues.tick(t,event.data.seek===true);
  }
  window.addEventListener?.('message',progress);
  function frameChanged(){
   clock=null;frameHeight=0;cues.reset();caption();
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
   showHelp(false);
   for(const button of [toggle,full]){
    button.title=button.textContent;
    button.setAttribute('aria-label',button.textContent);
   }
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
   if(e.key==='Escape'&&!help.hidden){showHelp(false);return;}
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
  // Only actual media time can enable cues and prefilling; a requested seek is not playback.
  function updateTime(){
   const t=currentTime(),stamp=BiliVideo.formatTime(t??seconds??0);
   const height=player?player.videoHeight:frameHeight;
   const label=t==null?'未同步':'已同步 '+stamp+(height?' · '+height+'p':'');
   if(info.textContent!==label){
    info.textContent=label;
    info.classList.toggle('is-synced',t!=null);
   }
   info.title='P'+page+' · '+(t==null?'尚未收到播放时间，点击查看同步方法':'查看同步和画质详情');
   original.href=BiliVideo.link(meta,t??seconds??0,page);
   original.title='在 B 站打开 P'+page+' · '+stamp+'，可选画质由原站提供';
  }
  function caption(){
   updateTime();
   choose.innerHTML=localIcon+(player?'切回 B 站':'打开本地高清原片');
   install.hidden=!!player||clock!=null;
   retry.hidden=!!player;
   note.textContent=player?'本地视频仅在本机播放，请使用与当前分 P 对应的原片。':
    clock!=null?'全屏复盘会按播放进度提醒。内嵌画质由 B 站提供，可在原站查看其他画质。':
    '尚未收到 B 站的播放进度。请先播放视频，仍未同步时请检查 Chrome 扩展。未同步时无法自动弹出时间点评论。';
  }
  function seek(t){
   if(!player)return;
   if(t>=player.duration){showHelp(true);note.textContent='时间点超出原片时长，请核对分 P 或切回 B 站。';return;}
   player.currentTime=t;
  }
  choose.onclick=()=>{
   showHelp(false);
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
    if(player!==video||!video.readyState||video.seeking)return;
    updateTime();
    if(focus)cues.tick(video.currentTime,jump);
   };
   video.ontimeupdate=video.onresize=()=>advance(false);
   video.onplaying=()=>advance(false);
   video.onloadeddata=()=>advance(false);
   video.onseeking=()=>{if(player===video)cues.reset();};
   video.onseeked=()=>advance(true);
   video.onloadedmetadata=()=>{if(player===video&&seconds!=null)seek(seconds);};
   video.onerror=()=>{
    if(player!==video)return;
    release();caption();onSource();showHelp(true);note.textContent='无法播放这个文件，请选择浏览器支持的视频。';
   };
   video.src=objectURL;stage.append(video);stage.hidden=false;caption();onSource();
  };
  function sync(game,part,time,comments){
   const key=JSON.stringify([game.id,game.videoMeta.key,game.videoMeta.page,part]);
   cues.index(comments,game,part);
   if(key!==source||page!==part||time!==seconds){
    if(key!==source){release();clock=null;showHelp(false);}
    meta=game.videoMeta;
    source=key;page=part;seconds=time;caption();
   }
   host.classList.toggle('review-local-active',!!player);
  }
  function showVideo(t){
   if(collapsed&&!focus){collapsed=false;layout();}
   if(player)seek(t);
  }
  function destroy(){
   disposed=true;exit();release();
   window.removeEventListener?.('message',progress);
   clearTimeout(sentTimer);cues.destroy();help.remove();
   document.removeEventListener('fullscreenchange',fullscreenChanged);
   document.removeEventListener('keydown',escape);
   controls.remove();divider.remove();stage.remove();
   host.classList.remove('has-review','review-sizing','review-collapsed','review-local-active');
   host.style.removeProperty('--video-share');
  }
  host.classList.add('has-review');layout();
  return{sync,showVideo,exit,destroy,frameChanged,sent,currentTime,local:()=>!!player};
 }
 return{desktop,mount};
})();
