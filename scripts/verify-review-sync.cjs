// Run with linkedom on NODE_PATH, as in scripts/verify-discussion-dom.cjs.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const source=name=>fs.readFileSync('dist/review-sync/'+name+'.js','utf8');
const key='BV1B7411m7LV';

function testNativeClock(){
 const {document,window}=parseHTML('<html><body><video id="preview"></video><div id="bilibili-player"><video id="thumb"></video><video id="main"></video></div></body></html>');
 const video=(id,width,time)=>Object.assign(document.getElementById(id),{
  clientWidth:width,clientHeight:360,readyState:4,currentTime:time,duration:1000,videoHeight:1080,paused:false,seeking:false
 });
 const preview=video('preview',1600,40),thumb=video('thumb',160,80),main=video('main',960,12.3);
 const emit=(v,type)=>v.dispatchEvent(new window.Event(type,{bubbles:true}));
 const signal=()=>({addListener(fn){this.fire=fn;}});
 const runtime={id:'tiga-test',onConnect:signal()},location=new URL('https://www.bilibili.com/video/'+key+'/');
 const messages=[],timers=new Set(),poll=()=>{for(const fn of timers)fn();};
 const port={name:'tiga-review',sender:{id:runtime.id},onMessage:signal(),onDisconnect:signal(),
  postMessage(message){messages.push(structuredClone(message));}};
 const state=()=>messages.at(-1).state;
 vm.runInNewContext(source('native'),{chrome:{runtime},document,location,URLSearchParams,
  setInterval(fn){timers.add(fn);return fn;},clearInterval(fn){timers.delete(fn);}});
 runtime.onConnect.fire({...port,name:'other'});
 runtime.onConnect.fire({...port,sender:{id:'other'}});
 assert.equal(timers.size,0);assert.equal(messages.length,0);
 runtime.onConnect.fire(port);
 assert.equal(timers.size,1);
 assert.equal(state().key,key);assert.equal(state().page,1);assert.equal(state().seconds,12.3);
 assert.equal(state().height,1080);assert.equal(state().paused,false);
 main.currentTime=14;
 emit(preview,'timeupdate');emit(thumb,'seeked');
 assert.equal(messages.length,1,'ignore unrelated videos');
 emit(main,'timeupdate');poll();assert.equal(messages.length,2);
 assert.equal(state().seconds,14);
 main.paused=true;emit(main,'pause');assert.equal(state().paused,true);
 main.seeking=true;emit(main,'timeupdate');assert.equal(state().seconds,null);
 main.seeking=false;emit(main,'seeked');assert.equal(messages.at(-1).seek,true);
 assert.equal(state().seconds,14);
 location.search='?share=1&p=2';poll();assert.equal(state().page,2);
 const seek=(seconds,target={})=>port.onMessage.fire({key,page:2,seconds,...target});
 port.onMessage.fire(null);seek(1,{page:1});seek(1,{key:'av123'});
 for(const t of [-1,12.5,1000,1001,'14',NaN,Infinity])seek(t);
 assert.equal(main.currentTime,14,'stale or out-of-bounds seeks must be ignored');
 seek(820);assert.equal(main.currentTime,820);assert.equal(thumb.currentTime,80);
 main.remove();thumb.clientWidth=0;poll();assert.equal(state().seconds,null);
 const next=video('thumb',900,0);
 location.pathname='/video/av123';location.search='';poll();
 assert.equal(state().key,'av123');assert.equal(state().seconds,0);
 seek(4,{page:1});assert.equal(next.currentTime,0);
 for(const query of ['?p=0','?p=1001','?p=x','?p=1.5','?p=0x2','?p=2e0']){
  location.search=query;poll();assert.equal(state(),null);
 }
 location.search='';
 for(const path of ['/video/BVshort','/video/av0','/video/'+key+'/more','/watch/'+key]){
  location.pathname=path;poll();assert.equal(state(),null);
 }
 port.onDisconnect.fire();assert.equal(timers.size,0);
 const count=messages.length;
 location.pathname='/video/'+key;emit(next,'seeked');poll();
 assert.equal(messages.length,count,'disconnect detaches media listeners and polling');
}

function testReminders(){
 const {document}=parseHTML('<html><body></body></html>');
 const api=vm.runInNewContext(source('reminders')+'\nReviewReminders',{document});
 const ref=(seconds,extra={})=>({key,gameId:'scrimmage',page:2,seconds,available:true,...extra});
 const comment=(id,seconds,extra={})=>({id,name:'队员'+id,text:'观察',video:ref(seconds),...extra});
 const accept=r=>r.key===key&&r.page===2&&r.gameId==='scrimmage';
 const comments=[
  comment(1,0,{name:'<img>',text:'<script>test</script>',privateAudience:[1,2]}),
  comment(2,10,{videoRefs:[ref(1,{start:3,end:7})],text:'🥏看 0:01'}),
  comment(3,10,{videoRefs:[ref(2,{page:1}),ref(2),ref(2),ref(5)],parentId:1}),
  comment(4,3),comment(5,4,{deleted:true}),comment(6,4,{video:ref(4,{available:false})}),
  comment(7,4,{video:ref(4,{gameId:'other'})}),comment(8,4,{video:ref(4,{key:'av123'})}),
  comment(9,4,{videoRefs:[ref(-1),ref(5.5),ref(86401),ref(4,{page:1})]})
 ];
 const entries=api.collect(comments,accept);
 assert.deepEqual(Array.from(entries,e=>[e.id,e.time]),[[1,0],[2,1],[3,2],[3,5],[4,3]]);
 assert.equal(entries[1].text,'🥏看','strip only a single trailing time, using code points');
 const opened=[],queue=api.mount(document.body,String,(id,time)=>opened.push([id,time]));
 const cards=()=>[...document.querySelectorAll('.review-notice')];
 const times=()=>cards().map(el=>Number(el.querySelector('time').textContent));
 queue.index(entries);queue.tick(0);
 assert.equal(document.querySelector('img,script'),null);
 assert.equal(document.querySelector('strong').textContent,'<img> · 私密');
 assert.equal(document.querySelector('span').textContent,'<script>test</script>');
 queue.tick(2);assert.deepEqual(times(),[0,1,2]);
 queue.tick(3);assert.deepEqual(times(),[1,2,3]);
 queue.tick(5);assert.deepEqual(times(),[1,3,5],'a second marker moves the same reply to the end');
 cards()[1].querySelector('.review-notice-close').click();
 queue.index(entries);queue.tick(5.4);queue.tick(28);
 assert.deepEqual(times(),[1,5]);assert.deepEqual(opened,[]);
 cards()[1].querySelector('.review-notice-open').click();
 assert.deepEqual(opened,[[3,5]]);assert.deepEqual(times(),[1,5]);
 queue.tick(3,true);assert.deepEqual(times(),[3]);
 queue.tick(0);assert.deepEqual(times(),[0]);
 queue.index(entries.filter(e=>e.id!==1));assert.deepEqual(times(),[],'remove revoked comments');
 queue.tick(1);queue.index(entries.map(e=>({...e,text:'edited'})));
 assert.deepEqual(times(),[],'remove stale comment text');
 queue.index([...entries,{...entries[1],id:55}]);assert.deepEqual(times(),[1],'new comments on a paused marker appear once');
 cards()[0].querySelector('.review-notice-close').click();
 queue.index([...entries,{...entries[1],id:55}]);assert.deepEqual(times(),[]);
 queue.destroy();assert.equal(document.querySelector('.review-notices'),null);
}

function testEmbeddedDanmaku(){
 const site='https://jaredan.site',parent={};
 function load(search,origin=site){
  const existing={},document={adoptedStyleSheets:[existing],addEventListener(){}};
  const window={parent,addEventListener(name,fn){if(name==='message')this.receive=fn;}};
  class CSSStyleSheet {replaceSync(text){this.css=text;}}
  vm.runInNewContext(source('clock'),{window,document,location:{search,ancestorOrigins:[origin]},URLSearchParams,CSSStyleSheet});
  assert.equal(document.adoptedStyleSheets[0],existing);
  return {sheet:document.adoptedStyleSheets[1],receive:window.receive};
 }
 assert.equal(load('?danmaku=0').sheet,undefined);
 assert.equal(load('?tiga_dm=0','https://other.invalid').receive,undefined);
 assert.equal(load('?tiga_dm=1').sheet.disabled,true);
 const {sheet,receive}=load('?tiga_dm=0');
 assert.equal(sheet.disabled,false);assert.match(sheet.css,/bpx-player-row-dm-wrap/);
 let ack;
 const send=(enabled,other={})=>receive({origin:site,source:parent,data:{type:'tiga:danmaku',enabled},
  ports:[{postMessage(data){ack=data.enabled;},close(){}}],...other});
 send(true,{source:{}});send(true,{origin:'https://other.invalid'});send(true,{ports:[]});send('1');
 assert.equal(ack,undefined);assert.equal(sheet.disabled,false);
 send(true);assert.equal(ack,true);assert.equal(sheet.disabled,true);
 send(false);assert.equal(ack,false);assert.equal(sheet.disabled,false);
}
testEmbeddedDanmaku();
testNativeClock();
testReminders();
console.log('PASS: Bilibili main video clock, P navigation, seek guards, disconnect, marker filtering, safe persistent reminders and dismissal.');
