'use strict';
// A direct Bilibili visit can use the action icon. Send via an existing Tiga
// tab so posting requires the same first-party session as the floating view.
(()=>{
 let port=null,tabId=null,connection=0;
 const panel=createTigaPanel(document,{
  seek:target=>port?.postMessage(target),
  async post(path,body,reactionId=null){
   const [team]=await chrome.tabs.query({url:'https://jaredan.site/frisbee/*',discarded:false});
   if(!team)throw Error('请先在同一浏览器打开盘队中心，登录后保留该标签页。');
   // A 2.0 bridge strips mentions and forces public visibility. Never fall back to it.
   const type=reactionId===null?'tiga-discussion-2.1':'tiga-reaction-2.2';
   const result=await chrome.tabs.sendMessage(team.id,{type,path,body,reactionId},{frameId:0})
    .catch(()=>{throw Error('请刷新盘队中心页面后再试。');});
   if(!result?.id)throw Error(result?.error||'发送失败，请检查登录状态。');
   return result.id;
  }
 });
 async function connect(){
  const seq=++connection;
  port?.disconnect();port=null;tabId=null;panel.clearClip();
  if(document.hidden)return;
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(seq!==connection||!tab?.id)return;
  tabId=tab.id;
  const link=chrome.tabs.connect(tabId,{name:'tiga-review',frameId:0});
  port=link;
  link.onMessage.addListener(message=>{if(port===link)panel.update(message);});
  link.onDisconnect.addListener(()=>{
   // Non-video tabs have no listener.
   void chrome.runtime.lastError;
   if(port===link){port=null;panel.clearClip();}
  });
 }
 document.addEventListener('visibilitychange',connect);
 chrome.tabs.onUpdated.addListener((id,change)=>{
  if(id===tabId&&!port&&change.status==='complete')connect();
 });
 chrome.windows.getCurrent().then(win=>{
  chrome.tabs.onActivated.addListener(tab=>{if(tab.windowId===win.id)connect();});
  connect();
 });
})();
