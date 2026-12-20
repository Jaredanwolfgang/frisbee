'use strict';
// Shared by the website, the review window and Chrome sidebar.
const DiscussionReactions=(()=>{
 const choices={seen:['👌','收到'],agree:['👍','同意'],question:['🤔','有疑问'],teamwork:['🙌','好配合'],cheer:['💪','加油']};
 const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M13 3a9 9 0 1 0 8 8M8 14a4.5 4.5 0 0 0 8 0M9 9v1m6-1v1m4-9v6m-3-3h6"/></svg>';
 function render(c,viewer){
  const allowed=viewer&&viewer!==c.player;
  const trigger=allowed?'<button type="button" class="rx-add" data-rx-id="'+c.id+'" aria-expanded="false" title="添加表情" aria-label="添加表情">'+icon+'</button>':'';
  const badges=[];
  for(const [key,[emoji,label]] of Object.entries(choices)){
   const count=c.reactions?.[key];
   if(!Number.isSafeInteger(count)||count<1)continue;
   const selected=c.myReaction===key;
   const action=allowed?' aria-pressed="'+selected+'"':' aria-disabled="true"';
   badges.push('<button type="button" class="rx-badge" data-rx-id="'+c.id+'" data-rx="'+key+'"'+action+' aria-label="'+label+'，'+count+' 人"><span>'+emoji+'</span>'+count+'</button>');
  }
  return {trigger,bar:badges.length?'<div class="rx-bar">'+badges.join('')+'</div>':''};
 }
 function bind(host,{lookup,viewer,players,save,fail,trusted=false}){
  const doc=host.ownerDocument,win=doc.defaultView;
  const busy=new Set();
  let source=null,float=null,origin=null,hold=null,blocked=null;
  function cancelHold(){if(hold)clearTimeout(hold.timer);hold=null;}
  function close(){
   cancelHold();
   if(!float)return;
   if(source.classList.contains('rx-add'))source.setAttribute('aria-expanded','false');
   source.removeAttribute('aria-describedby');
   float.remove();float=source=null;
   doc.removeEventListener('pointerdown',outside,true);
   doc.removeEventListener('keydown',escape,true);
   doc.removeEventListener('scroll',scrolled,true);
   win?.removeEventListener('resize',close);
  }
  function outside(e){if(!float.contains(e.target)&&!source.contains(e.target))close();}
  function escape(e){
   if(e.key==='Escape'){
    const back=source;close();e.preventDefault();e.stopPropagation();back.focus({preventScroll:true});
   }
  }
  function scrolled(e){
   // A delayed scroll event from revealing a reply can arrive after pointerover.
   if(float.contains(e.target))return;
   const box=source.getBoundingClientRect();
   if(box.top!==origin.top||box.left!==origin.left)close();
  }
  function show(button,popup){
   close();source=button;float=popup;
   // Manual top layer also works inside a full-screen review or a modal.
   const parent=button.closest('dialog[open]')||doc.fullscreenElement||doc.body;
   if(popup.showPopover)popup.setAttribute('popover','manual');
   parent.append(popup);popup.showPopover?.();
   const box=button.getBoundingClientRect(),size=popup.getBoundingClientRect(),vp=win?.visualViewport;
   origin=box;
   const w=vp?.width||win?.innerWidth||320,h=vp?.height||win?.innerHeight||480;
   const left=vp?.offsetLeft||0,top=vp?.offsetTop||0;
   const menu=popup.classList.contains('rx-picker');
   const x=menu?box.right-size.width:box.left+box.width/2-size.width/2;
   const above=box.top-size.height-6,below=box.bottom+6;
   const fitsBelow=below+size.height<=top+h-6;
   const y=(menu&&fitsBelow)||above<top+6?below:above;
   popup.style.left=Math.max(left+6,Math.min(x,left+w-size.width-6))+'px';
   popup.style.top=Math.max(top+6,Math.min(y,top+h-size.height-6))+'px';
   doc.addEventListener('pointerdown',outside,true);
   doc.addEventListener('keydown',escape,true);
   doc.addEventListener('scroll',scrolled,true);
   win?.addEventListener('resize',close);
  }
  async function choose(event,comment,key){
   const me=viewer();
   if((trusted&&!event.isTrusted)||!me||comment.player===me||busy.has(comment.id))return;
   busy.add(comment.id);close();
   try{
    await save(comment,{reaction:comment.myReaction===key?null:key,expectedPlayer:me,
     expectedAudience:comment.privateAudience||null});
   }catch(err){if(viewer()===me)fail(err.message||'回应失败，请重试。');}
   finally{busy.delete(comment.id);}
  }
  function picker(button,c,keyboard){
   const menu=doc.createElement('div');
   menu.className='rx-float rx-picker';menu.setAttribute('role','group');menu.setAttribute('aria-label','选择表情');
   for(const [key,[emoji,label]] of Object.entries(choices)){
    const b=doc.createElement('button');
    b.type='button';b.textContent=emoji;b.title=label;b.setAttribute('aria-label',label);
    b.setAttribute('aria-pressed',String(key===c.myReaction));
    b.onclick=e=>choose(e,c,key);
    menu.append(b);
   }
   show(button,menu);button.setAttribute('aria-expanded','true');
   if(keyboard)menu.querySelector('button').focus({preventScroll:true});
   menu.onfocusout=e=>{if(e.relatedTarget&&!menu.contains(e.relatedTarget)&&e.relatedTarget!==button)close();};
  }
  function names(b){
   if(!viewer()||!b.isConnected||source?.classList.contains('rx-add'))return;
   const key=b.dataset.rx,ids=lookup(Number(b.dataset.rxId))?.reactionPlayers?.[key];
   if(!ids?.length)return;
   const roster=new Map(players().map(p=>[p.id,p]));
   const text=ids.map(id=>roster.get(id)?.name).filter(Boolean).join('、');
   if(!text)return;
   const tip=doc.createElement('div');tip.className='rx-float rx-names';tip.setAttribute('role','tooltip');
   tip.id='rx-names-'+b.dataset.rxId+'-'+key;
   tip.textContent=choices[key][0]+' '+text;
   show(b,tip);b.setAttribute('aria-describedby',tip.id);
  }
  host.addEventListener('click',e=>{
   const b=e.target.closest('[data-rx-id]');if(!b)return;
   if(blocked===b){blocked=null;return;}
   const c=lookup(Number(b.dataset.rxId));
   if(!c||c.deleted)return;
   if(b.dataset.rx)choose(e,c,b.dataset.rx);
   else if(source===b)close();
   else picker(b,c,e.detail===0);
  });
  host.addEventListener('pointerover',e=>{
   const b=e.target.closest('.rx-badge');
   if(e.pointerType==='mouse'&&b&&!b.contains(e.relatedTarget))names(b);
  });
  host.addEventListener('pointerout',e=>{
   if(e.pointerType==='mouse'&&source?.classList.contains('rx-badge')&&!source.contains(e.relatedTarget))close();
  });
  host.addEventListener('focusin',e=>{
   if(e.target.closest('.rx-badge')&&e.target.matches(':focus-visible'))names(e.target);
  });
  host.addEventListener('focusout',e=>{if(source===e.target&&source.classList.contains('rx-badge'))close();});
  host.addEventListener('pointerdown',e=>{
   blocked=null;cancelHold();
   const b=e.target.closest('.rx-badge');
   if(!b||!viewer()||e.pointerType==='mouse')return;
   hold={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{blocked=b;names(b);},420)};
  });
  host.addEventListener('pointermove',e=>{if(hold&&Math.hypot(hold.x-e.clientX,hold.y-e.clientY)>8)cancelHold();});
  for(const type of ['pointercancel','pointerup','pointerleave'])host.addEventListener(type,cancelHold);
  host.addEventListener('contextmenu',e=>{if(e.target.closest('.rx-badge'))e.preventDefault();});
  return {close};
 }
 return {render,bind};
})();
