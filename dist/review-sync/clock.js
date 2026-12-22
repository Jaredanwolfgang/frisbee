'use strict';
// This content script runs inside the player, never in the discussion page.
(()=>{
 const site='https://jaredan.site';
 if(window.parent===window||location.ancestorOrigins?.[0]!==site)return;
 // The provider omits the stream entirely for danmaku=0. In opt-in frames
 // mask just the overlay, without changing playback or Bilibili preferences.
 const initial=new URLSearchParams(location.search).get('tiga_dm');
 const live=initial==='0'||initial==='1';
 if(live){
  const sheet=new CSSStyleSheet();
  sheet.replaceSync('.bpx-player-row-dm-wrap,.bili-danmaku-x-dm{visibility:hidden!important;opacity:0!important}');
  sheet.disabled=initial==='1';
  document.adoptedStyleSheets=[...document.adoptedStyleSheets,sheet];
  window.addEventListener('message',event=>{
   if(event.origin!==site||event.source!==window.parent||event.data?.type!=='tiga:danmaku'||
      typeof event.data.enabled!=='boolean'||!event.ports[0])return;
   sheet.disabled=event.data.enabled;
   event.ports[0].postMessage({enabled:sheet.disabled});
   event.ports[0].close();
  });
 }
 function report(event){
  const video=event.target;
  if(!(video instanceof HTMLVideoElement)||!video.isConnected||video.seeking||!video.readyState)return;
  window.parent.postMessage({
   type:'tiga:clock',discussions:true,reactions:true,liveDanmaku:live,seconds:video.currentTime,seek:event.type==='seeked',height:video.videoHeight,
   duration:Number.isFinite(video.duration)&&video.duration>0?video.duration:null
  },site);
 }
 for(const name of ['loadedmetadata','durationchange','loadeddata','playing','timeupdate','seeked','pause','resize']){
  document.addEventListener(name,report,true);
 }
})();
