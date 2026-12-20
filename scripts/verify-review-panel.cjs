// Exercise the packaged panel logic without a browser profile or live requests.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const file=name=>fs.readFileSync('dist/review-sync/'+name,'utf8');
const {document,window}=parseHTML(file('panel.html'));
const $=id=>document.getElementById(id);
Object.defineProperties(window.HTMLSelectElement.prototype,{
 value:{get(){return this.options[this.selectedIndex]?.value||'';},
  set(v){for(const o of this.options)o.toggleAttribute('selected',o.value===v);}},
 selectedIndex:{get(){return Math.max(0,[...this.options].findIndex(o=>o.hasAttribute('selected')));}}
});
const key='BV1PE4u6KECn',state={key,page:2,seconds:820,duration:910,height:1080};
const ref={gameId:'g',key,page:2,seconds:820,available:true};
const comment={id:1,name:'队员',text:'跑动',video:ref};
const game={name:'队内对抗',id:'g',videoMeta:{key,page:2},comments:[comment,
 {...comment,id:2,privateAudience:[1,2],text:'私密'},
 {...comment,id:3,privateAudience:[3,4],text:'不可见'},
 {...comment,id:4,video:{...ref,page:1},text:'另一分 P'}]};
const data={games:[],trainings:[{id:'t',games:[game],comments:[{...comment,id:5,text:'训练反馈'}]}],
 revision:12,me:{id:1,name:'甲'}};
const requests=[],sent=[],seeks=[];
const cx={document,setTimeout,clearTimeout,AbortController,setInterval:()=>1,clearInterval(){},
 async fetch(url,options){
  requests.push(url);
  assert.equal(options.credentials,'include');
  assert(!url.includes(key),'never send Bilibili history to stats');
  return {ok:true,json:async()=>data};
 }};
vm.createContext(cx);
vm.runInContext([fs.readFileSync('dist/discussion-text.js','utf8'),file('reminders.js'),file('panel.js')].join('\n'),cx);
const panel=cx.createTigaPanel(document,{seek:t=>seeks.push(structuredClone(t)),preferred:'trainings/t',
 async post(path,body){sent.push({path,...structuredClone(body)});}});
const tick=async seconds=>{panel.update({state:{...state,seconds}});await new Promise(setImmediate);};
const type=text=>{$('draft').value=text;$('draft').oninput();};
const send=(isTrusted=true)=>$('composer').onsubmit({isTrusted,preventDefault(){}});
(async()=>{
 await tick(820);
 assert.equal($('clock').textContent,'13:40');
 assert.equal($('count').textContent,'3');
 assert(!$('timeline').textContent.includes('不可见'));
 assert(!$('timeline').textContent.includes('另一分 P'));
 document.querySelector('.stamp').click();
 assert.deepEqual(seeks,[{key,page:2,seconds:820}]);
 type('🥏 看这里');await tick(830);
 await send(false);assert.equal(sent.length,0);
 await send();
 assert.equal(sent[0].expectedPlayer,1);
 assert.equal(sent[0].path,'trainings/t');
 const marker=sent[0].videoRefs[0];
 assert.equal(marker.seconds,820);
 assert.equal(Array.from(sent[0].text).slice(marker.start,marker.end).join(''),'13:40');
 $('destination').value='games/g:g';
 type('转移 13:40，切入 14：05，越界 15:10');await send();
 assert.equal(sent[1].path,'games/g');
 assert.deepEqual(sent[1].videoRefs.map(r=>r.seconds),[820,845]);
 type('更新坐标');await tick(840);$('tag').onclick();await send();
 assert.equal(sent[2].videoRefs[0].seconds,840);
 type('旧草稿');data.me=null;
 await $('refresh').onclick();
 assert.equal($('draft').value,'');assert($('composer').hidden);
 assert(!$('timeline').textContent.includes('私密'));assert(!document.querySelector('.review-notice'));
 assert(requests.some(url=>url.endsWith('?revision=12&viewer=1')));
 panel.update({state:{...state,page:3}});await new Promise(setImmediate);
 assert.equal($('timeline').textContent,'');assert($('composer').hidden);
 panel.destroy();
 console.log('PASS: extension timeline, scoped privacy, trusted posts, input-time capture, manual override, typed markers and logout.');
})().catch(error=>{console.error(error);process.exitCode=1;});
