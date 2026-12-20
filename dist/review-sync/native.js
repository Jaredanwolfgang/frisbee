'use strict';
// Read the main player's actual clock only while an extension panel is connected.
// No Tiga data or tokens cross into this tab. The only command is a bounded seek.
(()=>{
 function source(){
  const key=location.pathname.match(/^\/video\/(BV[0-9A-Za-z]{10}|av[1-9]\d{0,15})\/?$/)?.[1];
  const raw=new URLSearchParams(location.search).get('p')??'1';
  if(!/^\d+$/.test(raw))return null;
  const page=Number(raw);
  if(!key||!Number.isInteger(page)||page<1||page>1000)return null;
  const root=document.querySelector('#bilibili-player,.bpx-player-container,#playerWrap');
  const media=[...(root||document).querySelectorAll('video,bwp-video')];
  const video=media.filter(v=>v.clientWidth&&v.clientHeight&&v.readyState)
   .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  return {key,page,video};
 }
 chrome.runtime.onConnect.addListener(port=>{
  if(port.name!=='tiga-review'||port.sender?.id!==chrome.runtime.id)return;
  let previous='';
  function report(event){
   const clip=source(),v=clip?.video;
   if(event&&event.target!==v)return;
   const seconds=v&&!v.seeking&&Number.isFinite(v.currentTime)?v.currentTime:null;
   const state=clip?{key:clip.key,page:clip.page,seconds,height:v?.videoHeight||0,paused:!!v?.paused,
    duration:Number.isFinite(v?.duration)&&v.duration>0?v.duration:null}:null;
   const signature=JSON.stringify(state);
   const seek=event?.type==='seeked';
   if(signature!==previous||seek){
    previous=signature;port.postMessage({state,seek});
   }
  }
  port.onMessage.addListener(message=>{
   const clip=source(),v=clip?.video,t=message?.seconds;
   if(!v||message?.key!==clip.key||message.page!==clip.page||
      !Number.isInteger(t)||t<0||t>86400||!(t<v.duration))return;
   v.currentTime=t;
  });
  // A single page navigation can replace both the video and the P number.
  const polling=setInterval(report,600);
  const events=['timeupdate','seeked','loadeddata','playing','pause','resize'];
  for(const type of events)document.addEventListener(type,report,true);
  port.onDisconnect.addListener(()=>{
   clearInterval(polling);
   for(const type of events)document.removeEventListener(type,report,true);
  });
  report();
 });
})();
