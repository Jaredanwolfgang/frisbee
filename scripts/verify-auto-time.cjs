// Run like verify-discussion-dom.cjs, with linkedom on NODE_PATH.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const {document,window}=parseHTML('<html><body><section id="discussion"></section></body></html>');
window.HTMLElement.prototype.scrollIntoView=function(){};
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{
 get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value||'';},
 set(value){for(const option of this.options)option.toggleAttribute('selected',option.value===value);}
});
const host=document.getElementById('discussion'),q=selector=>host.querySelector(selector);
const context={document,URLSearchParams,Intl,Date,console,setTimeout:()=>0,clearTimeout(){}};
vm.createContext(context);
for(const name of ['lite-markdown','markdown-editor','bili-video','discussion-text','review-sync/reminders','video-review','reactions','discussion']){
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),context);
}
const key='BV1B7411m7LV';
const game=(id,page)=>({id,name:id,video:'https://www.bilibili.com/video/'+key+'?p='+page,videoMeta:{key,page},comments:[]});
const tick=()=>new Promise(setImmediate);
const type=text=>{const input=q('textarea');input.value=text;input.selectionStart=input.selectionEnd=text.length;input.oninput();};
const send=()=>q('form').onsubmit({preventDefault(){}});
const calls=[],posts=[];
let viewer=1,lookup;
const ui=vm.runInContext('TeamDiscussion',context).init({
 getMe:()=>({id:viewer}),getPlayers:()=>[{id:2,name:'队友',number:2}],toast(){},refresh:async()=>{},
 async api(path,opts){
  if(path.includes('/video-part?')){
   const page=Number(new URLSearchParams(path.split('?')[1]).get('page'));
   calls.push(page);
   return lookup(page);
  }
  const body=JSON.parse(opts.body);
  posts.push(body);
  const comment={...body,id:posts.length,name:'我',player:viewer,at:Date.now(),videoRefs:body.videoRefs.map(r=>({...r,available:true}))};
  return {comments:[comment]};
 }
});
(async()=>{
 const first=game('one',1),second=game('two',2);
 lookup=page=>({key,page,cid:100+page,duration:page===1?821:25});
 ui.render(host,'trainings',{id:'test',games:[first,second],comments:[]},true);
 type('没有时间的普通评论');
 assert.deepEqual(calls,[],'P1 ordinary comments do not require a metadata request');
 type('🥏看13:40 和 13:41');
 await tick();
 assert.equal(q('.discussion-draft-time').textContent,'13:40');
 assert.equal(host.querySelectorAll('.discussion-draft-time').length,1);
 q('[data-d="watch-video"]').onchange({target:{value:second.id}});
 type(q('textarea').value+' 比较 00：24 和 00:25');
 await send();
 assert.deepEqual(calls,[1,2],'use the existing part lookup, once per part');
 assert.deepEqual(posts[0].videoRefs.map(r=>[r.gameId,r.page,r.seconds]),[['one',1,820],['two',2,24]]);
 for(const ref of posts[0].videoRefs){
  assert.equal(Array.from(posts[0].text).slice(ref.start,ref.end).join(''),ref.page===1?'13:40':'00：24');
 }
 await host.onclick({target:q('.discussion-timestamp')});
 assert.equal(new URL(q('iframe').src).searchParams.get('t'),'820','typed times are seekable');
 await host.onclick({target:q('[data-action=reply]')});
 type('🥏 @队');
 q('[data-d="mention-options"]').onclick({target:q('[data-mention-person="2"]')});
 q('[data-d="privacy"]').onclick();
 type(q('textarea').value+' 1:23');
 assert(q('.discussion-draft-mention')&&q('.discussion-draft-time'));
 await send();
 assert.equal(posts[1].private,true);
 assert.equal(posts[1].parentId,1);
 assert.equal(posts[1].mentions[0].player,2);
 assert.equal(posts[1].videoRefs[0].seconds,83);

 let report;
 context.window={innerWidth:1280,matchMedia:s=>({matches:s.includes('pointer: fine')}),
  addEventListener(name,cb){if(name==='message')report=cb;},removeEventListener(){}};
 ui.render(host,'games',game('formal',1),true);
 const source={};Object.defineProperty(q('iframe'),'contentWindow',{value:source});
 report({source,origin:'https://player.bilibili.com',data:{type:'tiga:clock',seconds:12,duration:820.5}});
 type('13:40 13:41 '+'0:01 '.repeat(21));
 await send();
 assert.deepEqual(calls,[1,2],'a real desktop clock avoids metadata lookups');
 assert.equal(posts[2].videoRefs.length,20);
 assert.equal(posts[2].videoRefs[0].seconds,820);
 assert.equal(posts[2].videoRefs[1].seconds,1);
 context.window.innerWidth=390;

 lookup=()=>{throw Error('视频信息暂不可用');};
 ui.render(host,'games',game('unavailable',1),true);
 type('13:40 保留正文');await send();
 assert.deepEqual(posts[3].videoRefs,[]);
 assert.equal(posts[3].text,'13:40 保留正文');
 let release;
 lookup=()=>new Promise(resolve=>{release=()=>resolve({key,page:1,duration:999,cid:101});});
 ui.render(host,'games',game('slow',1),true);
 type('13:40');const inFlight=send();
 viewer=2;
 ui.render(host,'games',game('new',1),true);
 type('新队员的评论');release();await inFlight;
 assert.equal(posts.length,4,'a delayed duration must not publish after a user switch');
 assert.equal(q('textarea').value,'新队员的评论');
 console.log('PASS: automatic timestamps, per-part duration, seeking, private replies, missing metadata and stale viewer handling.');
})().catch(error=>{console.error(error);process.exitCode=1;});
