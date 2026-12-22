'use strict';
// Keep the floating document on the Tiga side. The original video stays in its
// own tab with Bilibili's normal playback controls and account quality options.
(()=>{
 // Answer a synchronous capability check before Tiga creates a cross-origin player.
 document.addEventListener('tiga:probe-danmaku',event=>{
  if(window===window.top&&chrome.runtime?.id)event.preventDefault();
 });
 const api=window.documentPictureInPicture;
 if(!api?.requestWindow||window!==window.top)return;
 document.addEventListener('click',async event=>{
  if(!event.isTrusted||event.defaultPrevented||event.button!==0||
     event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const link=event.target.closest?.('a.review-original,.discussion-video-controls a[href^="https://www.bilibili.com/video/"]');
  if(!link||!chrome.runtime?.id)return;
  const route=window.location?.hash?.match(/^#team\/((?:trainings|games)\/[A-Za-z0-9_-]+)(?:\/|$)/);
  const url=link.href,preferred=link.dataset.reviewTarget||route?.[1]||'';
  if(!/^https:\/\/www\.bilibili\.com\/video\/(?:BV[0-9A-Za-z]{10}|av[1-9]\d{0,15})\/?(?:[?#]|$)/.test(url))return;
  event.preventDefault();
  let pip=null;
  // This API must run inside the original user gesture. If permission is
  // denied the worker will still open the video even after activation expires.
  try{pip=await api.requestWindow({width:380,height:640});}catch{}
  let port,panel,heartbeat,closed=false;
  function stop(){
   if(closed)return;
   closed=true;
   window.removeEventListener('pagehide',stop);
   pip?.removeEventListener('pagehide',stop);
   if(heartbeat)pip.clearInterval(heartbeat);
   panel?.destroy();
   port?.disconnect();
   if(pip&&!pip.closed)pip.close();
  }
  function fallback(){
   stop();window.open(url,'_blank','noopener,noreferrer');
  }
  function render({html,css}){
   const doc=pip.document;
   const template=new DOMParser().parseFromString(html,'text/html');
   const sheet=new pip.CSSStyleSheet();
   sheet.replaceSync(css);doc.adoptedStyleSheets=[sheet];
   doc.documentElement.lang='zh-CN';doc.title=template.title;
   doc.body.replaceChildren(...Array.from(template.body.children,node=>doc.importNode(node,true)));
   panel=createTigaPanel(doc,{
    preferred,post:publishTigaComment,
    seek:({key,page,seconds})=>port.postMessage({type:'seek',key,page,seconds})
   });
   // A long pause otherwise leaves the MV3 worker with no messages.
   heartbeat=pip.setInterval(()=>port.postMessage({type:'keepalive'}),20000);
  }
  try{
   port=chrome.runtime.connect({name:'tiga-float'});
   window.addEventListener('pagehide',stop);
   pip?.addEventListener('pagehide',stop);
   port.onDisconnect.addListener(()=>{void chrome.runtime.lastError;stop();});
   port.onMessage.addListener(message=>{
    if(closed)return;
    if(message.type==='fallback'){fallback();return;}
    if(message.type==='template'){
     try{render(message);}catch(error){stop();console.warn('Tiga 复盘窗口加载失败',error);}
    }
    if(message.type==='clock')panel?.update({state:message.state,seek:message.seek});
    if(message.type==='clear')panel?.clearClip();
   });
   port.postMessage({type:'open',url,float:!!pip&&!pip.closed});
  }catch{fallback();}
 });
})();
