'use strict';
const TrainingReflections=(()=>{
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=stamp=>new Intl.DateTimeFormat('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(stamp));
 const picture='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m4 18 4-4 3 3 5-6 5 6"/></svg>';
 async function compress(file){
  if(file.size>10*1024*1024)throw Error('照片不能超过 10 MB。');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请选择 JPG、PNG 或 WebP 照片。');
  const img=new Image();
  // The site's CSP permits local data URLs for previews.
  img.src=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('读取照片失败。'));
   reader.readAsDataURL(file);
  });
  try{await img.decode();}catch{throw Error('无法读取这张照片，请重新选择。');}
  const w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h||w*h>50000000)throw Error('图片分辨率过高，请先缩小照片。');
  const scale=Math.min(1,1440/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const q of [.84,.72,.58]){
   const data=canvas.toDataURL('image/jpeg',q);
   if(data.startsWith('data:image/jpeg;base64,')&&data.length<=1398000)return data;
  }
  throw Error('照片压缩后仍过大，请更换图片。');
 }
 function card(post,me){
  const avatar=post.avatar?'<img src="'+esc(post.avatar)+'" alt="">':esc(Array.from(post.name)[0]);
  const photo=post.photo?'<img class="reflection-photo" loading="lazy" src="'+esc(post.photo)+'" alt="'+esc(post.name)+'分享的训练照片">':'';
  return '<article class="reflection-card"'+(post.player===me?' data-own-post':'')+'><header><span class="discussion-avatar">'+avatar+'</span>'+
   '<div><strong>'+esc(post.name)+'</strong> <small>#'+post.number+'</small><time>'+date(post.created)+(post.updated>post.created?' · 已编辑':'')+'</time></div>'+
   (post.player===me?'<button type="button" class="team-link" data-post="edit">编辑</button><button type="button" class="team-link" data-post="delete">删除</button>':'')+'</header>'+
   (post.title?'<h3>'+esc(post.title)+'</h3>':'')+'<div class="light-markdown">'+LiteMarkdown.render(post.text)+'</div>'+photo+'</article>';
 }
 function init(host,d){
  let owner=null,training=null,version=null,posts=[],editing=false,busy=false,serial=0,format=null;
  const $=selector=>host.querySelector(selector);
  const path=()=>'stats/trainings/'+training+'/reflections';
  function hide(){format?.close();}
  function reset(){
   serial++;hide();format=null;owner=training=version=null;posts=[];editing=busy=false;host.replaceChildren();
  }
  function flip(stage,back=false){
   const form=stage.querySelector('form');
   if(!form.animate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
   // Use a short-lived, inert copy so the feed keeps its position and focus.
   const origin=$('.reflection-list [data-post="edit"]')?.closest('article')||$('.reflection-empty')||$('.reflection-heading');
   if(!origin)return;
   const bounds=origin.getBoundingClientRect(),screen=stage.getBoundingClientRect();
   const top=Math.max(0,bounds.top-screen.top),height=Math.min(bounds.height,screen.height-top);
   if(!bounds.width||height<=0)return;
   const front=origin.cloneNode(true);
   front.inert=true;front.setAttribute('aria-hidden','true');front.classList.add('reflection-face');
   Object.assign(front.style,{left:(bounds.left-screen.left)+'px',top:top+'px',width:bounds.width+'px',height:height+'px'});
   stage.append(front);
   const dx=screen.width/2-(bounds.left-screen.left+bounds.width/2);
   const dy=screen.height/2-(top+height/2);
   const direction=back?'reverse':'normal';
   const turn=front.animate([
    {transform:'perspective(1600px) rotateY(0deg)'},
    {transform:'perspective(1600px) translate('+dx+'px,'+dy+'px) rotateY(-90deg) scale(1.05)'}
   ],{duration:170,delay:back?220:0,easing:'ease-in',fill:'both',direction});
   const unfold=form.animate([
    {transform:'perspective(1900px) rotateY(90deg) scale(.78)'},
    {transform:'perspective(1900px) rotateY(0deg) scale(1)'}
   ],{duration:220,delay:back?0:170,easing:'ease-out',fill:'both',direction});
   const animation=Promise.allSettled([turn.finished,unfold.finished]).then(()=>{
    front.remove();turn.cancel();unfold.cancel();
   });
   return animation;
  }
  function draw(){
   if(!owner){
    host.innerHTML='<div class="reflection-card reflection-empty"><p>训练心得和照片仅登录队员可见</p><button class="primary" data-post="login">队员登录</button></div>';
    return;
   }
   if(!$('.reflection-list'))host.innerHTML='<div class="reflection-list"></div>';
   const own=posts.find(p=>p.player===owner);
   $('.reflection-list').innerHTML='<div class="reflection-heading"><div><h3>训练心得 <small>'+posts.length+' 篇</small></h3><small>仅登录队员可见</small></div>'+
    (own?'':'<button type="button" class="primary" data-post="write">＋ 写心得</button>')+'</div>'+
    (posts.map(p=>card(p,owner)).join('')||'<div class="reflection-card reflection-empty">还没有心得，写下这次训练最值得记住的一刻吧。</div>');
  }
  async function finish(){
   const stage=$('.reflection-stage');
   if(!stage)return;
   format.close();
   if(!host.hidden)await flip(stage,true);
   if(stage!==$('.reflection-stage'))return;
   stage.remove();editing=false;format=null;
   $('.reflection-list').inert=false;
   const trigger=$('[data-post=edit]')||$('[data-post=write]');
   if(trigger&&!host.hidden)trigger.focus({preventScroll:true});
  }
  async function render(t,revision){
   const user=d.getMe()?.id||null;
   if(owner!==user||training!==t.id){
    reset();owner=user;training=t.id;
    if(!owner){draw();return;}
    host.innerHTML='<p class="stats-empty">正在加载心得…</p>';
   }
   if(!owner||editing||busy||version===revision)return;
   const request=++serial;version=revision;
   try{
    const result=await d.api(path());
    if(serial!==request||editing||busy||owner!==d.getMe()?.id)return;
    if(JSON.stringify(posts)!==JSON.stringify(result.posts)||!$('.reflection-heading')){
     posts=result.posts;draw();
    }
   }catch(error){
    if(serial!==request)return;
    version=null;
    if(error.status===401){reset();draw();return;}
    if(!posts.length)host.innerHTML='<p class="stats-empty">'+esc(error.message)+' <button class="team-link" data-post="retry">重试</button></p>';
   }
  }
  async function save(method,post,body={}){
   if(busy||!owner||owner!==d.getMe()?.id)return;
   const request=++serial;busy=true;
   for(const control of host.querySelectorAll('button,input,textarea'))control.disabled=true;
   try{
    const result=await d.api(path(),{method,body:JSON.stringify({...body,expectedPlayer:owner,expectedUpdated:post?.updated||0})});
    if(serial!==request)return;
    // Render the saved card behind the editor before turning it back over.
    const snapshot=await d.api(path()).catch(()=>null);
    if(serial!==request)return;
    version=snapshot?result.revision:null;
    if(snapshot){posts=snapshot.posts;draw();}
    await finish();
    if(serial!==request)return;
    busy=false;
    if(!snapshot)host.innerHTML='<p class="stats-empty">正在更新…</p>';
    d.toast(method==='DELETE'?'已删除训练心得':'训练心得已发布');
    await d.refresh(true);
    if(!snapshot&&serial===request)await render({id:training},-1);
   }catch(error){
    if(serial!==request)return;
    busy=false;
    for(const control of host.querySelectorAll('button,input,textarea'))control.disabled=false;
    d.toast(error.message);
    if($('.reflection-status'))$('.reflection-status').textContent=error.message;
   }
  }
  function write(post){
   editing=true;serial++;
   const icon=paths=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
   const eye=icon('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');
   const pen=icon('<path d="m4 16 12-12a3 3 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>');
   const lock=icon('<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>');
   const tools=[
    ['bold','加粗','<path stroke-width="2.8" d="M6 4h7a4 4 0 0 1 0 8H6zM6 12h8a4 4 0 0 1 0 8H6z"/>'],
    ['list','无序列表','<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>'],
    ['ordered','有序列表','<path d="M10 7h11M10 17h11M3 4h1v6m-1 0h2m-3 5a2 2 0 0 1 4 0l-4 5h4"/>'],
    ['quote','引用','<path d="M9 6C5 6 3 9 3 13v5h6v-6H4m17-6c-4 0-6 3-6 7v5h6v-6h-5"/>'],
    ['link','插入链接','<path d="m10 13 4-4m-5 0 4-4a5 5 0 0 1 7 7l-3 3M7 9l-3 3a5 5 0 0 0 7 7l4-4"/>']
   ].map(([kind,label,path])=>'<button type="button" data-md="'+kind+'" title="'+label+'" aria-label="'+label+'">'+icon(path)+'</button>').join('');
   host.insertAdjacentHTML('beforeend',`<div class="reflection-stage">
   <form class="reflection-editor" aria-label="训练心得编辑器">
    <header>
     <button type="button" class="team-link" data-post="cancel">取消</button>
     <h3>${post?'编辑心得':'写训练心得'}</h3>
     <button type="button" class="team-link" data-post="read" aria-pressed="false">${eye}预览</button>
     <button type="submit" class="primary">${post?'保存修改':'发布心得'}</button>
    </header>
    <div class="reflection-tools" role="group" aria-label="编辑工具">
     ${tools}
     <input type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="选择训练照片">
     <button type="button" data-post="photo" aria-label="添加训练照片，限一张，10 MB 以内" title="限 1 张，10 MB 内，自动压缩">${picture}<span>添加照片</span></button>
    </div>
    <div class="reflection-writing">
     <div class="reflection-paper">
      <input type="text" class="reflection-title" aria-label="心得标题" maxlength="80" placeholder="标题（选填）">
      <textarea maxlength="5000" placeholder="写下这次训练的收获，或是下次想改进的地方…"></textarea>
     </div>
     <aside class="reflection-preview" hidden>
      <img alt="训练照片预览">
      <div><small>训练照片</small><button type="button" class="team-link" data-post="remove">移除</button></div>
     </aside>
    </div>
    <article class="reflection-reading" hidden></article>
    <footer><small>${lock}仅登录队员可见</small><small class="photo-limit">限 1 张 · 10 MB<span>内 · 自动压缩</span></small><small class="word-count"></small></footer>
    <p role="status" class="reflection-status"></p>
   </form></div>`);
   const stage=$('.reflection-stage');
   const form=$('form'),title=$('.reflection-title'),text=$('textarea'),picker=$('input[type=file]'),status=$('.reflection-status');
   title.value=post?.title||'';text.value=post?.text||'';
   text.oninput=()=>$('.word-count').textContent=text.value.length+' / 5000';
   text.oninput();
   format=MarkdownEditor.mount(text,{inline:true,toolbarHost:$('.reflection-tools'),inputLabel:'心得正文'});
   let photo;
   function preview(url){
    $('.reflection-preview').hidden=!url;
    if(url)$('.reflection-preview img').src=url;
    else $('.reflection-preview img').removeAttribute('src');
    const action=url?'更换照片':'添加照片';
    $('[data-post=photo] span').textContent=action;
    $('[data-post=photo]').setAttribute('aria-label',action+'，限一张，10 MB 以内');
   }
   const read=$('[data-post=read]'),article=$('.reflection-reading');
   $('[data-post=cancel]').onclick=async event=>{
    event.stopPropagation();
    if(busy)return;
    const dirty=title.value!==(post?.title||'')||text.value!==(post?.text||'')||
     (!!photo||(photo===null&&!!post?.photo));
    if(dirty&&!confirm('放弃未保存的心得内容和照片更改？'))return;
    const request=++serial;busy=true;
    await finish();
    if(serial!==request)return;
    busy=false;version=null;d.refresh();
   };
   function reading(show){
    format.close();
    if(form.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
     const page=show?article:$('.reflection-writing');
     page.animate([{transform:'perspective(1400px) rotateY('+(show?'75':'-75')+'deg)',opacity:.3},
      {transform:'perspective(1400px) rotateY(0)',opacity:1}],{duration:280,easing:'ease-out'});
    }
    read.setAttribute('aria-pressed',String(show));
    read.innerHTML=show?pen+'继续写':eye+'预览';
    $('.reflection-tools').hidden=$('.reflection-writing').hidden=show;
    article.hidden=!show;
    article.replaceChildren();
    if(show){
     article.innerHTML=(title.value.trim()?'<h3>'+esc(title.value.trim())+'</h3>':'')+
      '<div class="light-markdown">'+(LiteMarkdown.render(text.value.trim())||'<small>还没有填写正文</small>')+'</div>';
     if(!$('.reflection-preview').hidden){
      const image=$('.reflection-preview img').cloneNode();
      image.className='reflection-photo';article.append(image);
     }
     article.scrollTop=0;
    }else text.focus({preventScroll:true});
   }
   read.onclick=()=>reading(article.hidden);
   preview(post?.photo);
   $('[data-post=remove]').onclick=()=>{photo=null;preview('');status.textContent='';};
   $('[data-post=photo]').onclick=()=>picker.click();
   picker.onchange=async()=>{
    const file=picker.files[0];if(!file)return;
    picker.value='';const request=++serial;
    status.textContent='正在压缩照片…';
    const buttons=[...form.querySelectorAll('[data-post=photo],[data-post=read],[data-post=remove],[type=submit]')];
    buttons.forEach(b=>b.disabled=true);
    try{
     const data=await compress(file);
     if(request!==serial)return;
     photo=data.split(',')[1];preview(data);status.textContent='';
    }catch(error){status.textContent=error.message;}
    finally{buttons.forEach(b=>b.disabled=false);}
   };
   form.onsubmit=event=>{
    event.preventDefault();
    if(busy||$('[type=submit]').disabled)return;
    if(!text.value.trim()){
     if(!article.hidden)reading(false);
     status.textContent='请先写下训练心得。';text.focus();return;
    }
    format.close();save('PUT',post,{title:title.value.trim(),text:text.value.trim(),photo});
   };
   title.onkeydown=event=>{
    if(event.key==='Enter'&&!event.isComposing){event.preventDefault();text.focus();}
   };
   form.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||busy)return;
    event.preventDefault();
    if(!article.hidden)reading(false);
    else $('[data-post=cancel]').click();
   });
   $('.reflection-list').inert=true;
   flip(stage);
   text.focus({preventScroll:true});
  }
  host.onclick=event=>{
   if(busy||editing)return;
   let action=event.target.closest('[data-post]')?.dataset.post;
   if(!action&&event.target.closest('[data-own-post]')&&!event.target.closest('a,button,img')
      &&!document.getSelection?.()?.toString())action='edit';
   if(!action)return;
   if(action==='login'){d.login();return;}
   if(!owner||owner!==d.getMe()?.id)return;
   const post=posts.find(p=>p.player===owner);
   if(action==='write'||action==='edit')write(post);
   if(action==='delete'&&post&&confirm('删除你的训练心得和所附照片？'))save('DELETE',post);
   if(action==='retry')d.refresh(true);
  };
  return{render,reset,hide};
 }
 return{init};
})();
