'use strict';
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});

// Only navigate to an original Bilibili video. Do not forward any other
// parameters (including the current Tiga route or session information).
function videoUrl(value){
 let url;
 try{url=new URL(value);}catch{return null;}
 if(url.origin!=='https://www.bilibili.com'||url.username||url.password||
    !/^\/video\/(?:BV[0-9A-Za-z]{10}|av[1-9]\d{0,15})\/?$/.test(url.pathname))return null;
 const out=new URL(url.pathname,url.origin);
 for(const [key,min,max] of [['p',1,1000],['t',0,86400]]){
  const n=url.searchParams.get(key);
  if(n===null)continue;
  if(!/^\d+$/.test(n)||Number(n)<min||Number(n)>max)return null;
  out.searchParams.set(key,String(Number(n)));
 }
 return out.href;
}

async function asset(name){
 const response=await fetch(chrome.runtime.getURL(name));
 if(!response.ok)throw Error('Missing extension asset');
 return response.text();
}

// Each floating window is pinned to the one tab opened for that click.
// Switching the active tab should never switch the user's review session.
chrome.runtime.onConnect.addListener(panel=>{
 const from=panel.sender;
 if(panel.name!=='tiga-float'||from?.id!==chrome.runtime.id||from.frameId!==0||
    !from.tab?.id||!from.url?.startsWith('https://jaredan.site/frisbee/')){
  panel.disconnect();return;
 }
 let started=false,closed=false,tabId=null,loaded=false,ready=false,player=null,clip=null;
 function clearPlayer(){
  const old=player;
  player=null;clip=null;
  old?.disconnect();
  if(!closed&&ready)panel.postMessage({type:'clear'});
 }
 function close(){
  if(closed)return;
  closed=true;
  chrome.tabs.onUpdated.removeListener(updated);
  chrome.tabs.onRemoved.removeListener(removed);
  clearPlayer();
  panel.disconnect();
 }
 function connect(){
  if(closed||!loaded||!ready||player)return;
  const link=chrome.tabs.connect(tabId,{name:'tiga-review',frameId:0});
  player=link;
  link.onMessage.addListener(packet=>{
   if(player!==link)return;
   clip=packet.state;
   panel.postMessage({type:'clock',state:clip,seek:packet.seek===true});
  });
  link.onDisconnect.addListener(()=>{
   void chrome.runtime.lastError;
   if(player===link)clearPlayer();
  });
 }
 function updated(id,change){
  if(id!==tabId)return;
  if(change.status==='loading'){loaded=false;clearPlayer();}
  if(change.status==='complete'){loaded=true;connect();}
 }
 function removed(id){if(id===tabId)close();}
 async function open(message){
  const url=videoUrl(message.url);
  if(!url){close();return;}
  const tab=await chrome.tabs.create({windowId:from.tab.windowId,url,active:true});
  if(closed)return;
  if(!message.float){close();return;}
  tabId=tab.id;
  loaded=tab.status==='complete';
  chrome.tabs.onUpdated.addListener(updated);
  chrome.tabs.onRemoved.addListener(removed);
  const [html,palette,css,reactions]=await Promise.all([asset('panel.html'),asset('palette.css'),asset('panel.css'),asset('reactions.css')]);
  if(closed)return;
  panel.postMessage({type:'template',html,css:palette+'\n'+css+'\n'+reactions});
  ready=true;connect();
 }
 panel.onDisconnect.addListener(close);
 panel.onMessage.addListener(message=>{
  if(closed)return;
  if(!started&&message?.type==='open'){
   started=true;
   open(message).catch(()=>{
    if(!closed&&tabId===null)panel.postMessage({type:'fallback'});
    close();
   });
   return;
  }
  if(message?.type!=='seek'||!player||!clip)return;
  const {key,page,seconds}=message;
  if(key!==clip.key||page!==clip.page||!Number.isInteger(seconds)||seconds<0||seconds>86400||
     (clip.duration!=null&&seconds>=clip.duration))return;
  // Never relay an arbitrary content script message to the video tab.
  player.postMessage({key,page,seconds});
 });
});
