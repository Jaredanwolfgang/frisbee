'use strict';
// This content script runs inside the player, never in the discussion page.
(()=>{
 const site='https://jaredan.site';
 if(window.parent===window||location.ancestorOrigins?.[0]!==site)return;
 function report(event){
  const video=event.target;
  if(!(video instanceof HTMLVideoElement)||!video.isConnected||video.seeking||!video.readyState)return;
  window.parent.postMessage({
   type:'tiga:clock',discussions:true,reactions:true,seconds:video.currentTime,seek:event.type==='seeked',height:video.videoHeight,
   duration:Number.isFinite(video.duration)&&video.duration>0?video.duration:null
  },site);
 }
 for(const name of ['loadedmetadata','durationchange','loadeddata','playing','timeupdate','seeked','pause','resize']){
  document.addEventListener(name,report,true);
 }
})();
