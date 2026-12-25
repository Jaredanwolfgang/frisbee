'use strict';
const TeamDiscussion=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const avatar=c=>'<span class="discussion-avatar">'+(/^api\/stats\/avatars\/\d+\/[a-f0-9]+$/.test(c.avatar||'')?'<img src="'+esc(c.avatar)+'" alt="'+esc(c.name)+'的头像" width="36" height="36" loading="lazy">':esc(c.name?.slice(0,1)||'队'))+'</span>';
 const date=stamp=>new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(stamp));
 function setTabUnread(tab,label,count){
  tab.classList.toggle('has-unread',count>0);
  if(count)tab.dataset.unread=count>99?'99+':String(count);
  else tab.removeAttribute('data-unread');
  tab.setAttribute('aria-label',label+(count?'，'+count+' 条未读消息':''));
 }
 function init(d){
  const instances=new Map(),drafts=new Map(),readPositions=new Map();
  const positionAll=()=>instances.forEach(view=>view.positionMentions?.());if(typeof window!=='undefined'){window.addEventListener?.('resize',()=>{positionAll();instances.forEach(view=>view.fitReview());});window.visualViewport?.addEventListener?.('resize',positionAll);}
  function syncUnread(tab,kind,entry,visible){
   if(!tab)return;
   const me=d.getMe()?.id,prefix='tiga:discussion-read:v1:'+(me||'guest')+':';
   const positions=new Map(),latest=new Map();
   function seen(key){
    if(!positions.has(key)){
     let n=readPositions.get(key)||0;
     try{const stored=Number(localStorage.getItem(key));if(Number.isSafeInteger(stored)&&stored>n)n=stored;}catch{}
     positions.set(key,n);
    }
    return positions.get(key);
   }
   // A recent comment may also be a reply or @ notification. Count it once.
   const summary=d.getSummary?.(),alerts=new Set(summary?.commentIds||[]);
   let local=0;
   for(const c of entry.comments){
    if(c.deleted)continue;
    const path=c.discussionPath||kind+'/'+entry.id,base=prefix+path.replace('/',':');
    // Old training comments can appear in a subset of matches. Reading one
    // match must not move the cursor for the other clips.
    const key=path.startsWith('trainings/')&&entry.parts?base+':'+(c.related.join(',')||'general'):base;
    if(c.player!==me&&(c.id>Math.max(seen(base),seen(key))||alerts.has(c.id)))local++;
    latest.set(key,Math.max(latest.get(key)||0,c.id));
   }
   if(visible&&!document.hidden)for(const [key,id] of latest){
    if(id<=seen(key))continue;
    readPositions.set(key,id);try{localStorage.setItem(key,String(id));}catch{}
   }
   const notified=kind==='games'?summary?.games?.[entry.id]:summary?.trainingComments?.[entry.id];
   setTabUnread(tab,kind==='games'?'赛后讨论':'训练讨论',visible&&!document.hidden?0:Math.max(local,notified||0));
  }
  function render(host,kind,entry,visible){if(!host)return;const key=kind+':'+entry.id+':'+(d.getMe()?.id||'guest');let view=instances.get(host.id);if(!view||view.key!==key){if(view){drafts.set(view.key,view.snapshot());view.stop();}view=mount(host,kind,entry,key);instances.set(host.id,view);}view.update(entry,visible);}
  function mount(host,kind,initial,key){
   let saved=drafts.get(key),entry=initial,reply=null,editing=null,attached=false,pending=false,confirmDelete=null,selected=null,mediaTime=0,mediaPage=1,playRequested=false,mediaKey='',mediaTimer=null,mediaRequested=false,watchedKey='',attachmentKey=null,refs=[],mentions=[],mentionRange=null,mentionOpen=false,mentionQuery='',lastText='',caret=null,lastList='',lastOptions='',lastMentionOptions='',active=false;
   let limitToMentions=false,initialAudience=null;
   const token={},current=()=>instances.get(host.id)?.instanceToken===token;
   const $=s=>host.querySelector(s),gameMode=kind==='games',base='stats/'+kind+'/'+initial.id;
   const icon=paths=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
   const timeIcon=icon('<circle cx="10" cy="12" r="7"/><path d="M10 8v4l2.5 1.5M20 5v6m-3-3h6"/>'),sendIcon=icon('<path d="m21 3-7 18-4-7-7-4 18-7ZM10 14 21 3"/>');
   host.classList.add('discussion-view');
   host.innerHTML='<div class="discussion-feed" data-d="feed" tabindex="0" role="region" aria-label="评论与训练视频"><div class="discussion-media"><div class="discussion-video-select"><label>复盘场次<select data-d="watch-video" aria-label="选择训练赛视频"></select></label></div><p class="discussion-playing" data-d="media-current" role="status" hidden></p><div data-d="media"></div></div><div class="discussion-list" data-d="list"></div></div><button type="button" class="quiet-btn discussion-login" data-action="login">登录队员身份后参与讨论</button><form class="discussion-composer" data-d="form"><div class="discussion-context" data-d="context" hidden><div class="discussion-replying" data-d="reply-note" hidden></div><div class="discussion-visibility" data-d="visibility" hidden><button type="button" data-d="public" aria-pressed="true">公开</button><button type="button" data-d="privacy" aria-pressed="false">私密</button><small data-d="audience" aria-live="polite"></small></div><button type="button" class="quiet-btn" data-action="cancel" hidden>取消</button></div><div class="discussion-time-fields" id="'+host.id+'-time-fields" data-d="time-fields" hidden><label>'+(gameMode?'引用视频':'选择训练赛视频')+'<select data-d="attach-video" aria-label="评论引用的视频"></select></label><label>时间点<input data-d="time" inputmode="text" placeholder="01:25 或 85" aria-label="视频时间点"></label><button type="button" class="quiet-btn" data-d="insert-time">插入时间点</button></div><div class="discussion-mention-picker" data-d="mention-picker" hidden><div data-d="mention-options" class="discussion-mention-options" role="group" aria-label="队友候选"></div></div><p data-d="status" class="discussion-status" role="status"></p><div class="discussion-compose-row"><label><span data-d="composer-label" class="discussion-sr-only">写评论</span><div data-d="highlight" class="discussion-draft-highlight" aria-hidden="true" hidden></div><textarea data-d="text" rows="1" maxlength="800" required placeholder="写下你的观察…"></textarea></label><div class="discussion-submit"><div class="discussion-tools" data-d="format-tools" role="group" aria-label="评论工具"><button type="button" class="quiet-btn discussion-icon discussion-mention-trigger" data-d="mention" aria-label="提及队友" title="提及队友" aria-expanded="false">@</button><button type="button" class="quiet-btn discussion-icon discussion-attach" data-d="attach" aria-label="添加视频时间点" title="添加视频时间点" aria-pressed="false" aria-expanded="false" aria-controls="'+host.id+'-time-fields">'+timeIcon+'</button></div><button class="primary discussion-icon" type="submit" data-d="submit" aria-label="发送评论" title="发送评论">'+sendIcon+'</button></div></div></form>';
   const games=()=>gameMode?[entry]:entry.games;
   const videos=()=>!gameMode&&entry.parts?games():games().filter(g=>g.video);
   const part=id=>entry.parts?.findIndex(g=>g.id===id)+1||0;
   const tag=id=>part(id)?'P'+part(id):'';
   const gameLabel=g=>[tag(g.id),g.name,!g.video?'无录像':''].filter(Boolean).join(' · ');
   // Route mutations to the stored thread. Only a new root chooses a destination.
   const pathFor=c=>c?.discussionPath?'stats/'+c.discussionPath:base;
   function postPath(nodes){
    if(reply||editing)return pathFor(draftTarget());
    if(gameMode||!entry.parts)return base;
    const ids=new Set(nodes.map(r=>r.gameId));
    const id=ids.size===1?nodes[0].gameId:ids.size===0?selected:null;
    return id?'stats/games/'+id:base;
   }
   const pinned=()=>!gameMode&&draftTarget()?.discussionPath?.startsWith('games/')?draftTarget().related[0]:null;
   function playable(){
    const id=pinned();
    return games().filter(g=>g.videoMeta&&(!id||g.id===id));
   }
   const findVideo=id=>games().find(g=>g.id===id);
   function updateOptions(){
    const vs=videos(),ps=playable();
    if(!vs.some(g=>g.id===selected)){selected=(vs.find(g=>g.video)||vs[0])?.id||null;playRequested=false;mediaTime=0;mediaPage=findVideo(selected)?.videoMeta?.page||1;}
    const signature=JSON.stringify([vs.map(g=>[g.id,g.name,g.video,g.videoMeta]),selected,pinned()]);
    if(signature===lastOptions)return;
    lastOptions=signature;
    if(!gameMode&&entry.parts){
     const target=findVideo(pinned()||selected);
     $('[data-d="text"]').placeholder=target?'评论 '+(tag(target.id)||target.name)+'…':'写下你的观察…';
    }
    const choices=vs.map(g=>'<option value="'+esc(g.id)+'">'+esc(gameLabel(g))+'</option>').join('');$('[data-d="watch-video"]').innerHTML=choices;$('[data-d="watch-video"]').value=selected||'';$('.discussion-video-select').hidden=gameMode||vs.length<2;
    const previous=$('[data-d="attach-video"]').value;$('[data-d="attach-video"]').innerHTML=ps.map(g=>'<option value="'+esc(g.id)+'">'+esc(gameLabel(g))+'</option>').join('');$('[data-d="attach-video"]').value=ps.some(g=>g.id===previous)?previous:ps.some(g=>g.id===selected)?selected:ps[0]?.id||'';
    $('.discussion-attach').hidden=!ps.length;if(!ps.length){attached=false;attachment();}
   }
   const sourceKey=g=>g?.videoMeta?JSON.stringify([g.id,g.videoMeta.key,g.videoMeta.page]):'';
   const partLookup=new Map(),owner=d.getMe()?.id;
   let review=null,danmaku=false;
   // Keep the applied state separate from the identity of the playing frame.
   let pendingToggle=null;
   const reloadNote=document.createElement('div');
   reloadNote.className='danmaku-reload';
   reloadNote.innerHTML='<span role="status"></span><button type="button" data-review="apply-danmaku">重新加载并应用</button><button type="button" aria-label="取消切换弹幕">×</button>';
   const danmakuSwitch=document.createElement('button');
   danmakuSwitch.type='button';danmakuSwitch.dataset.review='danmaku';
   danmakuSwitch.setAttribute('role','switch');danmakuSwitch.setAttribute('aria-label','B 站弹幕');
   danmakuSwitch.innerHTML='弹幕<span aria-hidden="true"></span>';
   function clearToggle(){
    if(pendingToggle){
     clearTimeout(pendingToggle.timer);pendingToggle.port.close();pendingToggle=null;
     danmakuSwitch.removeAttribute('aria-busy');
    }
    reloadNote.remove();
   }
   function applyWithReload(){
    const focused=document.activeElement===danmakuSwitch||reloadNote.contains(document.activeElement);
    if($('.discussion-player iframe'))mediaRequested=true;
    mediaTime=review?.currentTime()??mediaTime;
    danmaku=!danmaku;mediaKey='';media();
    if(focused)danmakuSwitch.focus({preventScroll:true});
   }
   reloadNote.querySelector('[data-review=apply-danmaku]').onclick=applyWithReload;
   reloadNote.lastElementChild.onclick=()=>{clearToggle();danmakuSwitch.focus({preventScroll:true});};
   function offerReload(){
    clearToggle();
    reloadNote.firstElementChild.textContent=danmaku?'关闭弹幕会中断播放':'开启弹幕会中断播放';
    danmakuSwitch.parentElement.after(reloadNote);
   }
   danmakuSwitch.onclick=()=>{
    if(pendingToggle)return;
    if(reloadNote.parentNode){clearToggle();return;}
    const frame=$('.discussion-player iframe');
    if(!frame){applyWithReload();return;} // Mobile placeholder or pending part lookup.
    if(!frame.dataset.liveDanmaku||!frame.contentWindow){offerReload();return;}
    const enabled=!danmaku,{port1,port2}=new MessageChannel();
    danmakuSwitch.setAttribute('aria-busy','true');
    pendingToggle={port:port1,timer:setTimeout(offerReload,1500)};
    port1.onmessage=event=>{
     if(pendingToggle?.port!==port1||frame!==$('.discussion-player iframe'))return;
     if(event.data?.enabled!==enabled){offerReload();return;}
     clearToggle();danmaku=enabled;placeDanmakuSwitch();
     const separate=$('.discussion-video-controls a[aria-label]');
     separate.href=separate.href.replace(/danmaku=[01]/,'danmaku='+(enabled?'1':'0'));
    };
    try{frame.contentWindow.postMessage({type:'tiga:danmaku',enabled},'https://player.bilibili.com',[port2]);}
    catch{offerReload();}
   };
   function placeDanmakuSwitch(){
    const bar=$(review?'.review-controls':'.discussion-video-controls');
    danmakuSwitch.setAttribute('aria-checked',String(danmaku));
    danmakuSwitch.title=danmaku?'关闭 B 站弹幕':'开启 B 站弹幕';
    if(danmakuSwitch.parentNode!==bar){
     bar.insertBefore(danmakuSwitch,bar.querySelector('[data-review=panel]'));
     if(reloadNote.parentNode)bar.after(reloadNote);
    }
   }
   function fitReview(){
    if(active&&!!review!==!!(VideoReview.desktop()&&sourceKey(gameMode?entry:findVideo(selected))))media();
   }
   function lookupPart(g,page){
    const key=g.videoMeta.key,id=key+':'+page;
    const cached=partLookup.get(id);
    if(cached&&!cached.failed)return cached.promise;
    const record={};
    record.promise=d.api('stats/games/'+encodeURIComponent(g.id)+'/video-part?key='+encodeURIComponent(key)+'&page='+page)
     .then(part=>{
      if(part.key!==key||part.page!==page||!Number.isSafeInteger(part.cid)||part.cid<=0)throw Error('分 P 信息无效，请重试。');
      if(Number.isFinite(part.duration)&&part.duration>0)record.duration=part.duration;
      if(current()&&active)highlightDraft();
      return part.cid;
     }).catch(error=>{record.failed=Date.now();throw error;});
    partLookup.set(id,record);return record.promise;
   }
   function typedDuration(r){
    if(findVideo(r.gameId)?.videoMeta?.key!==r.key)return null;
    const live=r.gameId===selected&&r.page===mediaPage?review?.duration():null;
    return live??r.duration??partLookup.get(r.key+':'+r.page)?.duration;
   }
   function scanTimes(){
    const g=findVideo(pinned()||selected);
    const clip=g?.videoMeta?{gameId:g.id,key:g.videoMeta.key,page:g.id===selected?mediaPage:g.videoMeta.page}:null;
    refs=DiscussionText.typedTimes(lastText,refs,mentions,clip);
    for(const r of refs){
     if(!r.typed)continue;
     const video=findVideo(r.gameId);
     if(video?.videoMeta?.key!==r.key)continue;
     const duration=typedDuration(r);
     if(duration)r.duration=duration;
     else{
      const cached=partLookup.get(r.key+':'+r.page);
      // Avoid an automatic retry on each keystroke after a network failure.
      if(!cached||(cached.failed&&Date.now()-cached.failed>10000))lookupPart(video,r.page).catch(()=>{});
     }
    }
   }
   // Explicit timestamps always keep their slots, even when the duration is unknown.
   function linkedTimes(){
    let free=20-refs.filter(r=>!r.typed).length;
    return refs.filter(r=>{
     if(!r.typed)return true;
     const duration=typedDuration(r);
     if(free<=0||duration==null||r.seconds>=duration)return false;
     free--;return true;
    });
   }
   function media(){
    const g=gameMode?entry:findVideo(selected),source=sourceKey(g);
    if(source&&source!==watchedKey){
     playRequested=false;mediaRequested=false;mediaTime=0;mediaPage=g.videoMeta.page||1;
    }
    watchedKey=source;
    if(!active||!source)danmaku=false;
    if(active&&source&&VideoReview.desktop()){
     if(!review)review=VideoReview.mount(host,()=>{mediaRequested=true;media();},id=>instances.get(host.id)?.reveal(id));
     review.sync(g,mediaPage,(playRequested||mediaTime)?mediaTime:null,entry.comments);
     $('.review-original').dataset.reviewTarget=entry.parts?'games/'+g.id:kind+'/'+entry.id;
    }else if(review){review.destroy();review=null;}
    const next=active&&source&&!review?.local()?JSON.stringify([source,mediaTime,mediaPage,playRequested,mediaRequested]):'';
    if(next!==mediaKey){clearToggle();review?.frameChanged();mediaKey=next;clearTimeout(mediaTimer);mediaTimer=null;
     if(next){
      const page=mediaPage,seconds=mediaTime,meta=g.videoMeta;
      const wrap=document.createElement('div');wrap.className='discussion-player';
      const link=document.createElement('a');link.href=BiliVideo.link(meta,seconds,page);link.dataset.reviewTarget=entry.parts?'games/'+g.id:kind+'/'+entry.id;link.target='_blank';link.rel='noopener noreferrer';link.textContent='在 B 站打开 ↗';
      const hint=document.createElement('small');hint.className='discussion-video-status';hint.setAttribute('role','status');
      const controls=document.createElement('div');controls.className='discussion-video-controls';
      const retry=document.createElement('button');retry.type='button';retry.className='team-link';retry.setAttribute('aria-label','重新加载视频');
      retry.innerHTML=icon('<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>')+'<span>重新加载</span>';
      retry.onclick=()=>{mediaRequested=true;mediaKey='';media();};
      const separate=document.createElement('a');separate.target='_blank';separate.rel='noopener noreferrer';separate.textContent='独立播放 ↗';
      separate.setAttribute('aria-label','在独立播放器打开 '+g.name+' '+BiliVideo.formatTime(seconds));
      separate.hidden=true;controls.append(link,separate,retry);
      $('[data-d="media"]').replaceChildren(wrap,controls,hint);
      const here=()=>active&&wrap.parentElement===$('[data-d="media"]');
      const phone=typeof window!=='undefined'&&window.matchMedia?.('(max-width:600px)').matches;
      const deferred=phone&&!mediaRequested&&!playRequested;
      if(deferred){
       const start=document.createElement('button');start.type='button';start.className='discussion-video-start';
       start.innerHTML='<span aria-hidden="true">▶</span><strong>加载训练视频'+(page>1?' · P'+page:'')+'</strong>';
       start.onclick=()=>{mediaRequested=true;mediaKey='';media();};wrap.append(start);
      }
      function ready(cid){
       if(!here())return;
       const url=BiliVideo.embed(meta,seconds,page,false,cid,danmaku);
       separate.href=url;separate.hidden=false;
       if(deferred){retry.hidden=true;hint.textContent='点击加载视频；页内播放受限时可独立播放。';return;}
       const frame=document.createElement('iframe');frame.title=g.name+' · P'+page;frame.width='640';frame.height='360';frame.loading='eager';
       frame.allow='autoplay; fullscreen; picture-in-picture';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;frame.setAttribute('scrolling','no');
       hint.textContent='正在连接 B 站播放器 · P'+page+'…';
       frame.onload=()=>{
        if(!here())return;
        if(review){clearTimeout(mediaTimer);hint.textContent='';}
        else hint.textContent='P'+page+' · 页内无法播放时，可尝试独立播放。';
       };
       frame.onerror=()=>{if(here())hint.textContent='播放器未能加载，请重试或在 B 站打开。';};
       // Only pre-load the stream if the companion can mask it before playback.
       const live=typeof MessageChannel!=='undefined'&&!document.dispatchEvent(new Event('tiga:probe-danmaku',{cancelable:true}));
       if(live)frame.dataset.liveDanmaku='1';
       const playerUrl=live?BiliVideo.embed(meta,seconds,page,false,cid,true)+'&tiga_dm='+(danmaku?'1':'0'):url;
       // Legacy quality preference only. The provider chooses the actual stream.
       frame.src=review?playerUrl+'&high_quality=1':playerUrl;wrap.append(frame);mediaTimer=setTimeout(()=>{if(here())hint.textContent=review?'仍未显示视频？点击同步状态可重新加载。':'仍未显示视频？可独立播放，保留此时间点。';},12000);
      }
      if(page===1)ready(null);
      else{
       hint.textContent='正在定位 P'+page+'…';
       lookupPart(g,page).then(ready).catch(error=>{if(here())hint.textContent=error.message+' 可在 B 站打开 P'+page+'。';});
      }
     }else $('[data-d="media"]').replaceChildren();}
    if(next)placeDanmakuSwitch();
    else danmakuSwitch.remove();
    if(!next&&active&&!review?.local()){$('[data-d="media"]').innerHTML=g?.video?'<p class="discussion-video-empty">这条链接可在原站观看。 <a href="'+esc(g.video)+'" target="_blank" rel="noopener noreferrer">打开视频 ↗</a></p>':'';}
    const now=$('[data-d="media-current"]');now.hidden=!playRequested||!g?.videoMeta;now.textContent=playRequested&&g?.videoMeta?'正在回看：'+g.name+' · '+BiliVideo.formatTime(mediaTime):'';$('.discussion-media').hidden=!g?.video&&$('.discussion-video-select').hidden;
   }
   function inlineTime(ref,id,index){return '<button type="button" class="discussion-timestamp" data-action="seek" data-comment="'+id+'" data-ref="'+index+'" title="'+esc(ref.name||'视频')+' · '+esc(BiliVideo.formatTime(ref.seconds))+(!ref.available?'（视频已更换或移除）':'')+'" aria-label="回看 '+esc(ref.name||'视频')+' '+esc(BiliVideo.formatTime(ref.seconds))+'"'+(!ref.available?' disabled':'')+'>'+(!gameMode&&entry.parts?.length>1&&tag(ref.gameId)?tag(ref.gameId)+' · ':'')+esc(BiliVideo.formatTime(ref.seconds))+'</button>';}
   const reactions=DiscussionReactions.bind($('[data-d="list"]'),{
    viewer:()=>d.getMe()?.id,players:()=>d.getPlayers?.()||[],
    lookup:id=>entry.comments.find(c=>c.id===id),
    async save(c,body){
     await d.api(pathFor(c)+'/discussion/'+c.id+'/reaction',{method:'PUT',body:JSON.stringify(body)});
     if(current())await d.refresh(true);
    },
    fail:message=>d.toast(message)
   });
   function message(c,nested=false,replyTargetVisible=false){const mine=d.getMe()?.id===c.player,draft=DiscussionText.draft(c,BiliVideo.formatTime);
    const chars=DiscussionText.cp(draft.text),anchors=[...draft.refs.map((ref,index)=>({...ref,html:inlineTime(ref,c.id,index)})),...draft.mentions.map(m=>({...m,html:'<span class="discussion-mention">'+esc(chars.slice(m.start,m.end).join(''))+'</span>'}))];
    const prefix=replyTargetVisible?'<span class="discussion-reply-target">回复 <b>'+esc(c.replyTo.name)+'</b>：</span>':'';
    const copy=LiteMarkdown.render(draft.text,{anchors,prefix});
    const reactionsUI=DiscussionReactions.render(c,d.getMe()?.id);
    const scope=!gameMode&&entry.parts&&entry.games.length&&!nested?(c.related||[]).map(id=>tag(id)||findVideo(id)?.name).filter(Boolean).join(' / ')||'训练':'';
    const buttons='<button type="button" data-action="reply" data-comment="'+c.id+'" aria-label="回复 '+esc(c.name)+'">回复</button>'+reactionsUI.trigger+(mine?'<button type="button" data-action="edit" data-comment="'+c.id+'">编辑</button><button type="button" data-action="delete" data-comment="'+c.id+'">'+(confirmDelete===c.id?'确认删除':'删除')+'</button>':'');
    return '<article class="discussion-message'+(nested?' is-reply':'')+'" data-message="'+c.id+'"><div class="discussion-message-main"><header>'+avatar(c)+'<strong>'+esc(c.name)+'</strong><small>#'+c.number+(mine?' · 我':'')+'</small>'+(scope?'<small class="review-scope">'+esc(scope)+'</small>':'')+(c.privateAudience?'<small class="discussion-private" title="'+esc(audienceNames(c.privateAudience))+'可见">私密</small>':'')+'</header><div class="discussion-copy light-markdown">'+copy+'</div><div class="discussion-message-actions"><time>'+esc(date(c.created||c.at))+(c.at>(c.created||c.at)?' · 已编辑':'')+'</time>'+buttons+'</div>'+reactionsUI.bar+'</div></article>';
   }
   function list(){
    const container=$('[data-d="list"]');
    const opened=new Set([...container.querySelectorAll('details[open]')].map(e=>e.dataset.thread));
    const comments=entry.comments.filter(c=>!c.deleted);
    const visible=new Set(comments.map(c=>c.id));
    const html=comments.filter(c=>!visible.has(c.parentId)).map(c=>{
     const replies=comments.filter(r=>r.parentId===c.id);
     const body=replies.map(r=>message(r,true,visible.has(r.replyTo?.id))).join('');
     const group=replies.length<2?body:'<details class="discussion-reply-group" data-thread="'+c.id+'"'+(opened.has(String(c.id))?' open':'')+'><summary><span class="reply-expand">展开 '+replies.length+' 条回复</span><span class="reply-collapse">收起 '+replies.length+' 条回复</span></summary>'+body+'</details>';
     return '<div class="discussion-thread">'+message(c)+(body?'<div class="discussion-replies">'+group+'</div>':'')+'</div>';
    }).join('')||'<p class="stats-empty">还没有评论，来分享第一条观察吧。</p>';
    if(html!==lastList){reactions.close();lastList=html;container.innerHTML=html;}
   }
   function draftTarget(){return entry.comments.find(c=>!c.deleted&&c.id===(editing||reply));}
   function keepAudience(){
    if(!editing||!initialAudience)return false;
    const target=draftTarget();
    // An inherited private reply need not mention every participant.
    return target?.privateThread||initialAudience.some(id=>id!==d.getMe()?.id&&!target?.mentions?.some(m=>m.player===id));
   }
   function existingAudience(){
    return (reply||(limitToMentions&&keepAudience()))?initialAudience:null;
   }
   function audienceNames(ids){
    const roster=d.getPlayers?.()||[];
    return ids.map(id=>id===d.getMe()?.id?'你':(roster.find(p=>p.id===id)?.name||'已离队队友')).join(ids.length===2?'和':'、');
   }
   function privacyControls(){
    const target=draftTarget(),self=d.getMe()?.id;
    const recipients=[...new Set(mentions.map(m=>m.player).filter(id=>id!==self))];
    const stale=!!(editing||reply)&&(!target||JSON.stringify(target.privateAudience||null)!==JSON.stringify(initialAudience));
    const inherited=existingAudience(),locked=editing&&target?.privateThread;
    const preserve=limitToMentions&&keepAudience();
    const audience=limitToMentions&&!preserve?[self,...recipients]:inherited;
    const toggle=$('[data-d="privacy"]'),publicButton=$('[data-d="public"]'),hint=$('[data-d="audience"]');
    const visibility=$('[data-d="visibility"]');
    visibility.hidden=!editing&&!recipients.length&&!limitToMentions&&!inherited&&!stale;
    $('[data-d="context"]').hidden=!reply&&!editing&&visibility.hidden;
    publicButton.hidden=toggle.hidden=!!locked||stale||!!(reply&&inherited&&!recipients.length&&!limitToMentions);
    publicButton.textContent=reply&&inherited?'原参与者':'公开';
    toggle.textContent=reply&&inherited?'仅 @ 队友':'私密';
    publicButton.disabled=toggle.disabled=pending;
    toggle.setAttribute('aria-pressed',String(limitToMentions));
    publicButton.setAttribute('aria-pressed',String(!limitToMentions));
    const missing=limitToMentions&&!preserve&&!recipients.length;
    hint.textContent=stale?'评论已变化，请取消后重新选择':missing?'请先 @ 至少一名队友':audience?'仅'+audienceNames(audience)+'可见':'所有人可见';
    $('[data-d="submit"]').disabled=pending||missing||stale;
   }
   for(const mode of ['public','privacy']){
    const button=$('[data-d="'+mode+'"]');
    button.onpointerdown=event=>event.preventDefault();
    button.onclick=()=>{limitToMentions=mode==='privacy';privacyControls();};
   }
   function composer(){const me=d.getMe();$('[data-d="form"]').hidden=!me;$('[data-action="login"]').hidden=!!me;$('[data-d="submit"]').disabled=pending;const sendLabel=pending?'正在发送…':editing?'保存修改':reply?'发送回复':'发送评论';$('[data-d="submit"]').setAttribute('aria-label',sendLabel);$('[data-d="submit"]').title=sendLabel;$('[data-d="submit"]').setAttribute('aria-busy',String(pending));$('[data-action="cancel"]').hidden=!reply&&!editing;mentionPicker();const target=entry.comments.find(c=>c.id===reply);$('[data-d="reply-note"]').hidden=!target;$('[data-d="reply-note"]').textContent=target?'回复 '+target.name+' 的评论':'';$('[data-d="composer-label"]').textContent=editing?'编辑我的评论':reply?'补充你的观点':'写评论';privacyControls();}
   function reset(){markdownEditor.close();reply=editing=null;initialAudience=null;limitToMentions=false;attached=false;refs=[];mentions=[];mentionRange=null;mentionOpen=false;lastText='';caret=null;mentionPicker();$('[data-d="text"]').value='';$('[data-d="time"]').value='';updateOptions();attachment();$('[data-d="status"]').textContent='';resize();composer();}
   function seek(ref){if(!ref?.available){d.toast('这个时间点关联的视频已更换或移除。');return;}if(gameMode&&ref.gameId!==entry.id&&d.openGameTime){d.openGameTime(ref);return;}selected=ref.gameId;mediaRequested=true;playRequested=true;mediaTime=ref.seconds;mediaPage=ref.page;watchedKey=sourceKey(findVideo(selected));updateOptions();mediaKey='';media();review?.showVideo(mediaTime);const target=$('.discussion-media'),reduced=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion:reduce)')?.matches;target.scrollIntoView({block:'start',behavior:reduced?'auto':'smooth'});if(!reduced)target.animate?.([{opacity:.6,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:260,easing:'ease-out'});}
   async function mutate(path,options){if(pending)return null;pending=true;if(current()){composer();$('[data-d="status"]').textContent='';}try{const result=await d.api(path,options);if(current()&&result.comments&&!entry.parts)entry.comments=result.comments;await d.refresh(true);return result;}catch(error){if(current())$('[data-d="status"]').textContent=error.message;d.toast(error.message);return null;}finally{pending=false;if(current()){composer();list();}}}
   function syncText(){const value=$('[data-d="text"]').value;refs=DiscussionText.rebase(lastText,value,refs);mentions=DiscussionText.rebase(lastText,value,mentions);lastText=value;if(current()&&active&&owner===d.getMe()?.id)scanTimes();resize();}
   function insertTime(focus=true){if(linkedTimes().length>=20){d.toast('每条评论最多插入 20 个时间节点。');return false;}const seconds=BiliVideo.parseTime($('[data-d="time"]').value),g=findVideo($('[data-d="attach-video"]').value);
    if(seconds===null||!g?.videoMeta){$('[data-d="status"]').textContent='请选择视频并输入有效时间，如 01:25。';return false;}
    if(attachmentKey&&sourceKey(g)!==attachmentKey){$('[data-d="status"]').textContent='视频已更换，请重新选择时间点。';return false;}
    syncText();const input=$('[data-d="text"]'),range=caret||{start:input.value.length,end:input.value.length};const next=DiscussionText.insert(input.value,refs,Math.min(range.start,input.value.length),Math.min(range.end,input.value.length),{gameId:g.id,key:g.videoMeta.key,seconds,page:g.id===selected&&playRequested?mediaPage:g.videoMeta.page||1},BiliVideo.formatTime(seconds));
    if(next.text.length>800){d.toast('评论最多 800 字，请精简后插入。');return false;}
    mentions=DiscussionText.replace(input.value,mentions,Math.min(range.start,input.value.length),Math.min(range.end,input.value.length),' '+BiliVideo.formatTime(seconds)+' ');input.value=lastText=next.text;refs=next.refs;caret={start:next.caret,end:next.caret};input.setSelectionRange?.(next.caret,next.caret);attached=false;attachment();$('[data-d="time"]').value='';$('[data-d="status"]').textContent='';resize();if(focus)input.focus({preventScroll:true});return true;
   }
   $('[data-d="form"]').onsubmit=async event=>{
    event.preventDefault();
    if(!owner||owner!==d.getMe()?.id||pending||!active||!current())return;
    if(attached&&$('[data-d="time"]').value.trim()&&!insertTime(false))return;
    syncText();
    if(!lastText.trim()||$('[data-d="submit"]').disabled)return;
    // Fast send after a paste can race the metadata response. Never wait for a
    // slow player indefinitely, or send a draft that changed while we waited.
    const lookups=new Set(refs.filter(r=>r.typed&&!typedDuration(r)).map(r=>partLookup.get(r.key+':'+r.page)?.promise).filter(Boolean));
    if(lookups.size){
     const context=()=>JSON.stringify([selected,mediaPage,watchedKey,reply,editing,limitToMentions,$('[data-d="text"]').value,mentions,refs]);
     const before=context();
     pending=true;composer();
     let timer;
     try{await Promise.race([Promise.allSettled(lookups),new Promise(resolve=>{timer=setTimeout(resolve,2000);})]);}
     finally{clearTimeout(timer);pending=false;if(current())composer();}
     if(!current()||!active||owner!==d.getMe()?.id||before!==context())return;
    }
    const draft=DiscussionText.trim(lastText,linkedTimes());
    if($('[data-d="submit"]').disabled)return;
    const scope=limitToMentions&&keepAudience()?{}:{private:limitToMentions};
    const body={expectedPlayer:d.getMe().id,expectedAudience:initialAudience,...scope,text:draft.text,mentions:DiscussionText.trim(lastText,mentions).refs.map(({player,start,end})=>({player,start,end})),videoRefs:draft.refs.map(({gameId,key,seconds,page,start,end})=>({gameId,key,seconds,page,start,end})),...(!editing?{parentId:reply}:{} )};
    const destination=postPath(draft.refs);
    if(reply&&destination.startsWith('stats/trainings/')&&entry.parts&&!draft.refs.length){
     const gameId=gameMode?entry.id:selected;
     if(gameId)body.reviewGameId=gameId;
    }
    const result=await mutate(destination+'/discussion'+(editing?'/'+editing:''),{method:editing?'PUT':'POST',body:JSON.stringify(body)});if(result){if(current()){reset();list();review?.sent();}else drafts.delete(key);d.toast('评论已保存到讨论区。');}
   };
   $('[data-d="insert-time"]').onclick=()=>insertTime();
   // Buttons must not blur an active draft while iOS animates its keyboard.
   $('[data-d="form"]').addEventListener('pointerdown',event=>{if(event.target.closest('.discussion-submit button,[data-mention-person],[data-d="insert-time"]'))event.preventDefault();});
   function attachment(){const button=$('[data-d="attach"]');button.setAttribute('aria-pressed',String(attached));button.setAttribute('aria-expanded',String(attached));button.setAttribute('aria-label',attached?'收起时间点设置':'添加视频时间点');button.title=attached?'收起时间点设置':'添加视频时间点';$('[data-d="time-fields"]').hidden=!attached;}
   function resize(){privacyControls();highlightDraft();const input=$('[data-d="text"]'),style=typeof getComputedStyle==='function'?getComputedStyle(input):null;const line=parseFloat(style?.lineHeight)||24,padding=(parseFloat(style?.paddingTop)||10)+(parseFloat(style?.paddingBottom)||10),border=(parseFloat(style?.borderTopWidth)||1)+(parseFloat(style?.borderBottomWidth)||1);input.style.height='auto';const min=line+padding+border,max=line*4+padding+border;input.style.height=Math.min(max,Math.max(min,(input.scrollHeight||0)+border))+'px';input.style.overflowY=input.scrollHeight+border>max?'auto':'hidden';syncHighlightScroll();}
   function syncHighlightScroll(){const mirror=$('[data-d="highlight"]'),input=$('[data-d="text"]');mirror.scrollTop=input.scrollTop;mirror.scrollLeft=input.scrollLeft;}
   function highlightDraft(){const input=$('[data-d="text"]'),mirror=$('[data-d="highlight"]'),valid=DiscussionText.clean(input.value,[...mentions,...linkedTimes()]),show=valid.length>0;mirror.hidden=!show;input.classList.toggle('has-mention-highlight',show);if(!show){mirror.replaceChildren();return;}const style=typeof getComputedStyle==='function'?getComputedStyle(input):null;if(style)for(const prop of ['fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','textIndent','tabSize','wordSpacing'])if(style[prop])mirror.style[prop]=style[prop];const chars=DiscussionText.cp(input.value);let text='',end=0;for(const m of valid){text+=esc(chars.slice(end,m.start).join(''))+'<span class="discussion-draft-'+(m.player?'mention':'time')+'">'+esc(chars.slice(m.start,m.end).join(''))+'</span>';end=m.end;}mirror.innerHTML=text+esc(chars.slice(end).join(''))+'\n';syncHighlightScroll();}
   $('[data-d="text"]').onscroll=syncHighlightScroll;
   const mentionToken=()=>DiscussionText.mentionToken($('[data-d="text"]'),mentions);
   function positionMentions(){if(!mentionOpen)return;const form=$('[data-d="form"]'),button=$('[data-d="mention"]'),picker=$('[data-d="mention-picker"]');if(!form.getBoundingClientRect||!host.getBoundingClientRect)return;const box=form.getBoundingClientRect(),anchor=button.getBoundingClientRect(),view=host.getBoundingClientRect();if(!box.width)return;const width=Math.min(280,box.width-16);picker.style.width=width+'px';picker.style.right=Math.max(8,Math.min(box.width-width-8,box.right-anchor.right))+'px';const inputTop=$('[data-d="text"]').getBoundingClientRect().top;picker.style.bottom=(box.bottom-Math.min(anchor.top,inputTop)+8)+'px';$('[data-d="mention-options"]').style.maxHeight=Math.max(44,Math.min(240,Math.min(anchor.top,inputTop)-view.top-18))+'px';}
   function mentionPicker(){const picker=$('[data-d="mention-picker"]');picker.hidden=!mentionOpen;$('[data-d="form"]').classList.toggle('is-mentioning',mentionOpen);$('[data-d="mention"]').hidden=false;$('[data-d="mention"]').setAttribute('aria-expanded',String(mentionOpen));if(!mentionOpen)return;const players=DiscussionText.mentionChoices(d.getPlayers?.()||[],d.getMe()?.id,mentionQuery,existingAudience());const html=players.map(p=>'<button type="button" data-mention-person="'+p.id+'"><span>'+esc(p.name)+'</span><small>#'+p.number+'</small></button>').join('')||'<small>没有匹配的队友，继续输入盘名或队号筛选</small>';if(html!==lastMentionOptions){lastMentionOptions=html;$('[data-d="mention-options"]').innerHTML=html;$('[data-d="mention-options"]').scrollTop=0;}positionMentions();}
   function updateMention(){const token=mentionToken();mentionOpen=!!token;if(token){mentionRange={start:token.start,end:token.end};mentionQuery=token.query;attached=false;attachment();}mentionPicker();}
   $('[data-d="mention"]').onclick=()=>{markdownEditor.close();if(pending)return;const input=$('[data-d="text"]');if(mentionOpen){mentionOpen=false;mentionPicker();input.focus({preventScroll:true});return;}syncText();if(!mentionToken()){const from=input.selectionStart??input.value.length,to=input.selectionEnd??from;refs=DiscussionText.replace(input.value,refs,from,to,'@');mentions=DiscussionText.replace(input.value,mentions,from,to,'@');input.value=lastText=input.value.slice(0,from)+'@'+input.value.slice(to);input.setSelectionRange?.(from+1,from+1);}resize();updateMention();input.focus({preventScroll:true});};
   $('[data-d="mention-options"]').onmousedown=event=>{if(event.target.closest('[data-mention-person]'))event.preventDefault();};
   $('[data-d="mention-options"]').onclick=event=>{const button=event.target.closest('[data-mention-person]'),player=(d.getPlayers?.()||[]).find(p=>p.id===Number(button?.dataset.mentionPerson));if(!player||pending)return;syncText();if(mentions.length>=20){d.toast('每条评论最多提及 20 次队友。');return;}const input=$('[data-d="text"]'),range=mentionRange||{start:input.value.length,end:input.value.length},label='@'+player.name,from=Math.min(range.start,input.value.length),to=Math.min(range.end,input.value.length),next=DiscussionText.insert(input.value,mentions,from,to,{player:player.id,name:player.name},label);if(next.text.length>800){d.toast('评论最多 800 字。');return;}refs=DiscussionText.replace(input.value,refs,from,to,' '+label+' ');input.value=lastText=next.text;mentions=next.refs;mentionOpen=false;mentionPicker();caret={start:next.caret,end:next.caret};input.setSelectionRange?.(next.caret,next.caret);resize();input.focus({preventScroll:true});};
   $('[data-d="mention-options"]').onkeydown=event=>{const buttons=[...$('[data-d="mention-options"]').querySelectorAll('button')],index=buttons.indexOf(event.target);if(index<0)return;if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();buttons[(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}if(event.key==='Escape'){event.preventDefault();mentionOpen=false;mentionPicker();$('[data-d="text"]').focus({preventScroll:true});}};
   $('[data-d="text"]').onkeydown=event=>{if(!mentionOpen||event.isComposing)return;if(event.key==='ArrowDown'){event.preventDefault();$('[data-d="mention-options"] button')?.focus();}else if(event.key==='Escape'){event.preventDefault();mentionOpen=false;mentionPicker();}};
   $('[data-d="text"]').oninput=()=>{syncText();caret=null;updateMention();};
   $('[data-d="text"]').oncompositionend=()=>{syncText();updateMention();};
   $('[data-d="text"]').onclick=updateMention;
   $('[data-d="text"]').onkeyup=event=>{if(!['Escape','ArrowDown','ArrowUp'].includes(event.key))updateMention();};
   $('[data-d="attach"]').onclick=()=>{
    markdownEditor.close();mentionOpen=false;mentionPicker();attached=!attached;
    const input=$('[data-d="text"]'),time=$('[data-d="time"]'),picker=$('[data-d="attach-video"]');
    if(attached){
     caret={start:input.selectionStart??input.value.length,end:input.selectionEnd??input.value.length};
     const current=pinned()&&pinned()!==selected?null:review?.currentTime();
     if(pinned())picker.value=pinned();
     else if(findVideo(selected)?.videoMeta)picker.value=selected;
     const g=findVideo(picker.value)||findVideo(selected);
     if(g)attachmentKey=sourceKey(g);
     time.value=current!=null?BiliVideo.formatTime(current):'';
    }
    attachment();(attached?time:input).focus({preventScroll:true});
   };
   $('[data-d="attach-video"]').onchange=event=>{attachmentKey=sourceKey(findVideo(event.target.value));$('[data-d="time"]').value='';};
   function selectGame(id){
    if(selected===id)return;
    selected=id;mediaRequested=false;playRequested=false;mediaTime=0;mediaPage=findVideo(id)?.videoMeta?.page||1;
    attached=false;attachment();updateOptions();media();
   }
   $('[data-d="watch-video"]').onchange=event=>selectGame(event.target.value);
   const markdownEditor=MarkdownEditor.mount($('[data-d="text"]'),{inline:true,toggleHost:$('[data-d="format-tools"]'),overlay:$('[data-d="highlight"]'),labelElement:$('[data-d="composer-label"]'),onOpen(){if($('[data-d="time-fields"]').contains(document.activeElement))$('[data-d="text"]').focus({preventScroll:true});host.classList.add('has-format-panel');mentionOpen=false;mentionPicker();attached=false;attachment();},onClose(){host.classList.remove('has-format-panel');},canLink(range){const start=DiscussionText.cp($('[data-d="text"]').value.slice(0,range.start)).length,end=DiscussionText.cp($('[data-d="text"]').value.slice(0,range.end)).length;return ![...linkedTimes(),...mentions].some(r=>r.start<end&&r.end>start);},onEdit(before,changes,next){let value=before;for(const change of changes){refs=DiscussionText.replace(value,refs,change.from,change.to,change.text);mentions=DiscussionText.replace(value,mentions,change.from,change.to,change.text);value=value.slice(0,change.from)+change.text+value.slice(change.to);}lastText=next;caret=null;}});
   host.onclick=async event=>{const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action,c=entry.comments.find(c=>c.id===Number(button.dataset.comment));if(action==='login'){review?.exit();d.login();return;}if(action==='cancel'){reset();return;}if(action==='seek'){if(c){const ref=DiscussionText.draft(c,BiliVideo.formatTime).refs[Number(button.dataset.ref)];if(ref)seek(ref);}return;}if(!d.getMe()){d.login();return;}if(pending||!c)return;
    if(action==='reply'||action==='edit'){
     if(!gameMode&&c.related?.length===1&&findVideo(c.related[0]))selectGame(c.related[0]);
     markdownEditor.close();reply=action==='reply'?c.id:null;editing=action==='edit'?c.id:null;initialAudience=c.privateAudience||null;limitToMentions=!!(editing&&initialAudience);const draft=editing?DiscussionText.draft(c,BiliVideo.formatTime):{text:'',refs:[]};$('[data-d="text"]').value=lastText=draft.text;refs=draft.refs;mentions=draft.mentions||[];mentionOpen=false;mentionPicker();caret=null;attached=false;updateOptions();attachment();resize();composer();$('[data-d="text"]').focus({preventScroll:true});return;}
    if(action==='delete'){if(confirmDelete!==c.id){confirmDelete=c.id;list();return;}confirmDelete=null;const result=await mutate(pathFor(c)+'/discussion/'+c.id,{method:'DELETE'});if(result&&current()&&(editing===c.id||reply===c.id))reset();return;}
   };
   return{key,instanceToken:token,positionMentions,fitReview,seek,reveal(id){const target=$('[data-message="'+Number(id)+'"]');if(!target)return;const details=target.closest('details');if(details)details.open=true;target.scrollIntoView({block:'center',behavior:'smooth'});target.animate?.([{backgroundColor:'var(--selection)'},{backgroundColor:'transparent'}],{duration:1600});},snapshot(){syncText();return{text:lastText,selected,refs:refs.map(r=>({...r})),mentions:mentions.map(r=>({...r})),reply,editing,initialAudience,limitToMentions,attached,time:$('[data-d="time"]').value,videoId:$('[data-d="attach-video"]').value,attachmentKey,caret};},stop(){reactions.close();markdownEditor.close();clearTimeout(mediaTimer);active=false;playRequested=false;media();},update(next,visible){entry=next;active=visible;if(!visible){markdownEditor.close();reactions.close();}if(saved){selected=saved.selected;mediaPage=findVideo(selected)?.videoMeta?.page||1;reply=saved.reply;editing=saved.editing;}updateOptions();if(saved){initialAudience=saved.initialAudience;limitToMentions=!!saved.limitToMentions;attached=saved.attached&&playable().some(g=>g.id===saved.videoId);attachmentKey=saved.attachmentKey;$('[data-d="text"]').value=lastText=saved.text;refs=saved.refs||[];mentions=saved.mentions||[];caret=saved.caret;attachment();$('[data-d="time"]').value=saved.time;if(attached)$('[data-d="attach-video"]').value=saved.videoId;saved=null;}media();composer();if(active)resize();list();}};
  }
  return{render,syncUnread,seek(host,ref){instances.get(host.id)?.seek(ref);},reveal(host,id){instances.get(host.id)?.reveal(id);},stop(host){instances.get(host.id)?.stop();},reset(){for(const [id,view] of instances){view.stop();document.getElementById(id)?.replaceChildren();}instances.clear();drafts.clear();}};
 }
 return{init,setTabUnread};
})();
