'use strict';
// A discussion belongs to a match or a training session. Only reminders and
// seek commands are limited to timestamps on the current video and part.
const ReviewThreads=(()=>{
 function collect(data,clip){
  const viewer=data.me?.id,targets=[],comments=new Map(),names=new Set(),cues=[];
  const visible=c=>!c.deleted&&(!c.privateAudience||!!viewer&&c.privateAudience.includes(viewer));
  const matches=(g,r)=>r.gameId===g.id&&r.key===clip.key&&r.page===clip.page;
  function add(game,training){
   if(game.videoMeta?.key!==clip.key)return;
   const sources=[{path:'games/'+game.id,label:game.name,posts:game.comments}];
   if(training)sources.push({path:'trainings/'+training.id,label:'训练讨论 · '+game.name,posts:training.comments});
   const marked=[];
   for(const source of sources){
    source.posts=(source.posts||[]).filter(visible);
    marked.push(...ReviewReminders.collect(source.posts,r=>matches(game,r)));
   }
   if((game.videoMeta.page||1)!==clip.page&&!marked.length)return;
   names.add(game.name);
   cues.push(...marked);
   for(const {path,label,posts} of sources){
    const target={gameId:game.id,path,label,value:path+':'+game.id};
    targets.push(target);
    for(const c of posts){
     // A shared training thread can reference more than one scrimmage.
     if(!comments.has(c.id))comments.set(c.id,{...c,target});
    }
   }
  }
  for(const game of data.games)add(game);
  for(const session of data.trainings)for(const game of session.games)add(game,session);
  return {targets,comments,names:[...names],cues};
 }
 function avatar(document,person){
  const el=document.createElement('span');
  el.className='avatar';el.setAttribute('aria-hidden','true');
  el.textContent=Array.from(person.name||'?')[0];
  if(/^api\/stats\/avatars\/\d{1,10}\/[a-f0-9]{24}$/.test(person.avatar||'')){
   const image=document.createElement('img');
   image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';
   image.onerror=()=>image.remove();
   image.src='https://jaredan.site/frisbee/'+person.avatar;
   el.append(image);
  }
  return el;
 }
 function mount(document,{seek,reply,format}){
  const timeline=document.getElementById('timeline'),rows=new Map();
  function reveal(id){
   const row=rows.get(id);
   if(!row)return;
   const group=row.closest('details');
   if(group)group.open=true;
   row.focus({preventScroll:true});
   row.scrollIntoView?.({block:'nearest'});
  }
  function render({comments,targets},clip,viewer){
   const opened=new Set([...timeline.querySelectorAll('details[open]')].map(el=>el.dataset.root));
   const fragment=document.createDocumentFragment(),groups=new Map();
   const ordered=[...comments.values()].sort((a,b)=>(a.created||0)-(b.created||0)||a.id-b.id);
   rows.clear();
   function message(c,nested){
    const row=document.createElement('article');
    row.tabIndex=-1;row.dataset.comment=String(c.id);row.className=nested?'reply':'bubble';
    row.innerHTML='<div class="byline"><strong></strong><small class="number"></small><small class="private">私密</small></div><div class="copy"></div><footer></footer>';
    row.querySelector('.byline').prepend(avatar(document,c));
    row.querySelector('strong').textContent=c.name;
    row.querySelector('.number').textContent=(c.number!=null?'#'+c.number:'')+(viewer&&viewer===c.player?' · 我':'');
    if(!c.privateAudience)row.querySelector('.private').remove();
    const {text,refs,mentions}=DiscussionText.draft(c,format);
    const chars=DiscussionText.cp(text);
    const anchors=mentions.map(m=>{
     const span=document.createElement('span');span.className='at';
     span.textContent=chars.slice(m.start,m.end).join('');
     return {...m,html:span.outerHTML};
    });
    const jumps=[];
    for(const r of refs){
     const local=r.available&&r.key===clip.key&&r.page===clip.page&&
      targets.some(t=>t.path===c.target.path&&t.gameId===r.gameId);
     const button=document.createElement('button');
     button.type='button';button.className='stamp';
     button.textContent=(local?'':'P'+r.page+' · ')+format(r.seconds);
     button.title=local?'跳到 '+format(r.seconds):r.available?'来自其他片段，请在 Tiga 中查看':'视频已更换或移除';
     if(local){
      button.dataset.jump=String(jumps.length);
      jumps.push({key:clip.key,page:clip.page,seconds:r.seconds});
     }else button.disabled=true;
     anchors.push({...r,html:button.outerHTML});
    }
    const body=row.querySelector('.copy');
    body.innerHTML=LiteMarkdown.render(text,{anchors});
    for(const button of body.querySelectorAll('button[data-jump]')){
     button.onclick=()=>seek(jumps[Number(button.dataset.jump)]);
    }
    const addressed=comments.get(c.replyTo?.id);
    if(nested&&addressed&&addressed.id!==c.parentId){
     const who=document.createElement('span');
     who.className='reply-to';who.textContent='回复 '+addressed.name+' · ';
     (body.querySelector('p')||body).prepend(who);
    }
    const footer=row.querySelector('footer'),meta=document.createElement('span');
    const info=[];
    if(!nested&&targets.length>1)info.push(c.target.path.startsWith('trainings/')?'训练讨论':targets.length>2?c.target.label:'赛后讨论');
    if(c.created)info.push(new Date(c.created).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}));
    meta.textContent=info.join(' · ');footer.append(meta);
    if(viewer){
     const respond=document.createElement('button');
     respond.type='button';respond.textContent='回复';respond.onclick=()=>reply(c);
     respond.className='reply-action';footer.append(respond);
    }
    const {trigger,bar}=DiscussionReactions.render(c,viewer);
    if(trigger)footer.insertAdjacentHTML('beforeend',trigger);
    if(bar)row.insertAdjacentHTML('beforeend',bar);
    rows.set(c.id,row);
    return row;
   }
   for(const c of ordered){
    const root=comments.get(c.parentId);
    const id=root&&root.target.path===c.target.path?root.id:c.id;
    if(!groups.has(id))groups.set(id,[]);
    if(id!==c.id)groups.get(id).push(c);
   }
   for(const [id,replies] of groups){
    const thread=document.createElement('section');
    thread.setAttribute('role','listitem');thread.append(message(comments.get(id),false));
    if(replies.length){
     const group=document.createElement(replies.length>=2?'details':'div');
     group.className='replies';
     if(replies.length>=2){
      const summary=document.createElement('summary');
      group.dataset.root=String(id);group.open=opened.has(String(id));
      summary.textContent=replies.length+' 条回复';group.append(summary);
     }
     for(const child of replies)group.append(message(child,true));
     thread.append(group);
    }
    fragment.append(thread);
   }
   const top=timeline.scrollTop;
   timeline.replaceChildren(fragment);timeline.scrollTop=top;
  }
  return {render,reveal,clear(){rows.clear();timeline.replaceChildren();}};
 }
 return{collect,avatar,mount};
})();
