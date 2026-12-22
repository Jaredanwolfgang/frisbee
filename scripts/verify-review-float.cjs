// Run with linkedom on NODE_PATH. No live tabs, network, cookies or user data.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML,DOMParser}=require('linkedom');
const file=name=>fs.readFileSync('dist/review-sync/'+name,'utf8');
function signal(){
 const listeners=new Set();
 return {addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f),
  fire(...args){for(const fn of listeners)fn(...args);},size:()=>listeners.size};
}
function ports(){
 const a={onMessage:signal(),onDisconnect:signal()},b={onMessage:signal(),onDisconnect:signal()};
 for(const [local,remote] of [[a,b],[b,a]]){
  local.postMessage=msg=>remote.onMessage.fire(structuredClone(msg));
  local.disconnect=()=>{
   if(local.closed)return;
   local.closed=remote.closed=true;
   remote.onDisconnect.fire();
  };
 }
 return [a,b];
}

async function verify(){
 const sender={id:'tiga',url:'https://jaredan.site/frisbee/#team',frameId:0,tab:{id:1,windowId:7}};
 const runtime={id:'tiga',onConnect:signal(),getURL:name=>name};
 const created=[],players=[];
 const tabs={onUpdated:signal(),onRemoved:signal(),
  async create(options){created.push(structuredClone(options));return {id:81,status:'loading'};},
  connect(id,options){
   assert.equal(id,81);assert.equal(options.frameId,0);assert.equal(options.name,'tiga-review');
   const [worker,video]=ports();players.push(video);return worker;
  }};
 const chrome={runtime,tabs,sidePanel:{setPanelBehavior:opts=>assert(opts.openPanelOnActionClick)}};
 vm.runInNewContext(file('worker.js'),{chrome,URL,fetch:async name=>({ok:true,text:()=>['palette.css','reactions.css'].includes(name)?fs.readFileSync('dist/'+name,'utf8'):file(name)})});
 runtime.connect=({name='tiga-float',from=sender})=>{
  const [worker,team]=ports();
  runtime.onConnect.fire(Object.assign(worker,{name,sender:from}));return team;
 };
 for(const from of [{...sender,frameId:1},{...sender,id:'other'},{...sender,url:'https://jaredan.site.evil/frisbee/'}]){
  assert(runtime.connect({from}).closed,'only the Tiga top frame can open the bridge');
 }
 for(const url of ['https://other.test/video/av123','http://www.bilibili.com/video/av123','https://www.bilibili.com/video/BVshort']){
  const peer=runtime.connect({});peer.postMessage({type:'open',url,float:true});assert(peer.closed);
 }
 assert.equal(created.length,0);
 const url='https://www.bilibili.com/video/av123/?p=2&t=35';
 const link=parseHTML('<a class="review-original" data-review-target="games/abc" href="'+url+'&unused=secret">原站画质</a>').document.querySelector('a');
 const timers=new Set(),pip=Object.assign(new EventTarget(),{
  document:parseHTML('<html><head></head><body></body></html>').document,
  CSSStyleSheet:class{replaceSync(css){assert(css.includes('#timeline'));assert(css.includes('--brick:'));}},
  setInterval(fn){timers.add(fn);return fn;},clearInterval(fn){timers.delete(fn);},close(){this.closed=true;}
 });
 const window=Object.assign(new EventTarget(),{documentPictureInPicture:{requestWindow:async()=>pip}});
 window.top=window;
 let click,options,last,clears=0,destroyed=0;
 const document={addEventListener(name,fn){if(name==='click')click=fn;}};
 const publishTigaComment=()=>{};
 vm.runInNewContext(file('team.js'),{chrome,window,document,DOMParser,publishTigaComment,console,
  createTigaPanel(doc,config){
   assert.equal(doc,pip.document);assert(doc.querySelector('#timeline'));assert(!doc.querySelector('script'));
   options=config;
   return {update(packet){last=packet;},clearClip(){clears++;},destroy(){destroyed++;}};
  }});
 const gesture={button:0,isTrusted:true,target:link,preventDefault(){this.defaultPrevented=true;}};
 for(const extra of [{metaKey:true},{ctrlKey:true},{shiftKey:true},{button:1},{isTrusted:false}])await click({...gesture,...extra});
 assert.equal(created.length,0);
 const settle=()=>new Promise(done=>setImmediate(done));
 await click(gesture);await settle();
 assert(gesture.defaultPrevented);assert.deepEqual(created,[{windowId:7,url,active:true}]);
 assert.equal(options.post,publishTigaComment);assert.equal(options.preferred,'games/abc');
 tabs.onUpdated.fire(92,{status:'complete'});assert.equal(players.length,0);
 tabs.onUpdated.fire(81,{status:'complete'});
 const state={key:'av123',page:2,seconds:35,duration:100};
 players[0].postMessage({state,seek:true});assert.equal(last.state.seconds,35);assert(last.seek);
 const seeks=[];players[0].onMessage.addListener(m=>seeks.push(m));
 for(const extra of [{page:1},{key:'av456'},{seconds:100},{seconds:-1}])options.seek({...state,...extra});
 options.seek({...state,text:'must not reach video'});
 assert.deepEqual(seeks,[{key:'av123',page:2,seconds:35}]);
 tabs.onUpdated.fire(81,{status:'loading'});assert(players[0].closed);assert(clears);
 tabs.onUpdated.fire(81,{status:'complete'});assert.equal(players.length,2);
 tabs.onRemoved.fire(81);assert(pip.closed);assert(players[1].closed);assert.equal(destroyed,1);
 assert.equal(timers.size+tabs.onUpdated.size()+tabs.onRemoved.size(),0);
 pip.closed=false;
 await click({...gesture,defaultPrevented:false});await settle();
 tabs.onUpdated.fire(81,{status:'complete'});
 pip.dispatchEvent(new Event('pagehide'));
 assert(players[2].closed);assert.equal(destroyed,2);
 assert.equal(timers.size+tabs.onUpdated.size()+tabs.onRemoved.size(),0,'manual close disconnects without closing the video tab');
 const opened=created.length;
 window.documentPictureInPicture.requestWindow=async()=>{throw Error('permission denied');};
 await click({...gesture,defaultPrevented:false});await settle();
 assert.equal(created.length,opened+1);assert.equal(created.at(-1).url,url,'PiP failure still opens the original video once');
 assert.equal(tabs.onUpdated.size()+tabs.onRemoved.size(),0);
 console.log('PASS: trusted Tiga link, floating template, pinned tab, seek isolation, reload, cleanup and denied-PiP fallback.');
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
