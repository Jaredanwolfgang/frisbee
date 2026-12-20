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
game.comments.push(
 {id:6,name:'甲',text:'**普通留言** @乙',mentions:[{player:2,name:'乙',start:9,end:11}]},
 {id:7,parentId:6,name:'乙',text:'没有时间的回复'},
 {id:8,parentId:6,replyTo:{id:7},name:'丙',text:'14:00 和 14:10',videoRefs:[
  {...ref,start:0,end:5,seconds:840},{...ref,start:8,end:13,seconds:850}]},
 {id:9,name:'丙',text:'已移除',deleted:true});
const players=[{id:1,name:'甲',number:1},{id:2,name:'乙',number:7},{id:3,name:'丙',number:24}];
const data={players,games:[],trainings:[{id:'t',games:[game],comments:[{...comment,id:5,text:'训练反馈'}]}],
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
vm.runInContext([fs.readFileSync('dist/discussion-text.js','utf8'),fs.readFileSync('dist/lite-markdown.js','utf8'),file('reminders.js'),fs.readFileSync('dist/reactions.js','utf8'),file('threads.js'),file('composer.js'),file('panel.js')].join('\n'),cx);
let failure=false;
const panel=cx.createTigaPanel(document,{seek:t=>seeks.push(structuredClone(t)),preferred:'trainings/t',
 async post(path,body){if(failure)throw Error('请重试');sent.push({path,...structuredClone(body)});}});
const tick=async seconds=>{panel.update({state:{...state,seconds}});await new Promise(setImmediate);};
const draft=$('draft');
draft.setSelectionRange=(a,b)=>{draft.selectionStart=a;draft.selectionEnd=b;};
const type=text=>{draft.value=text;draft.setSelectionRange(text.length,text.length);draft.oninput();};
const row=id=>document.querySelector('[data-comment="'+id+'"]');
const reply=id=>row(id).querySelector('footer button').click();
const send=(isTrusted=true)=>$('composer').onsubmit({isTrusted,preventDefault(){}});
(async()=>{
 await tick(820);
 assert.equal($('clock').textContent,'13:40');
 assert.equal($('count').textContent,'7');
 assert.equal(document.querySelectorAll('article').length,7);
 assert(!row(9));
 assert.equal(row(6).querySelector('.copy strong').textContent,'普通留言');
 assert.equal(row(6).querySelector('.at').textContent,'@乙');
 assert(row(7).textContent.includes('没有时间的回复'));
 assert(row(8).textContent.includes('回复 乙'));
 assert.equal(row(8).querySelectorAll('.stamp').length,2);
 assert.equal(row(8).parentNode,row(7).parentNode);
 assert.equal(row(8).closest('details').open,false);
 assert(!$('timeline').textContent.includes('不可见'));
 assert($('timeline').textContent.includes('另一分 P'));assert(document.querySelector('[data-comment="4"] .stamp').disabled,'different part cannot seek the current video');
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
 const notice=[...document.querySelectorAll('.review-notice-open')].find(b=>b.textContent.includes('14:00'));
 assert(notice);notice.click();assert(row(8).closest('details').open);
 reply(8);type('  🥏 @#7');
 assert.equal($('people').querySelectorAll('button').length,1);
 $('people').querySelector('button').click();
 assert.equal(draft.value,'  🥏 @乙 ');
 assert.equal($('mirror').querySelector('.at').textContent,'@乙');
 $('private').click();type(draft.value+'13:40');
 assert.equal($('send').title,'私密发送');
 failure=true;await send();failure=false;
 assert.equal($('feedback').textContent,'请重试');
 assert.equal($('private').getAttribute('aria-pressed'),'true');
 assert.equal(draft.value,'  🥏 @乙 13:40');
 await send();assert.equal(sent[3].parentId,8);
 assert.equal(sent[3].private,true);assert.equal(sent[3].expectedAudience,null);
 assert.deepEqual(sent[3].mentions,[{player:2,start:2,end:4}]);
 assert.equal(sent[3].videoRefs[0].seconds,820);
 reply(2);$('mention').click();
 assert.equal($('people').querySelectorAll('button').length,1,'only original participants');
 $('people').querySelector('button').click();
 assert.equal($('public').textContent,'原参与者');
 await send();assert.deepEqual(sent[4].expectedAudience,[1,2]);assert.equal(sent[4].parentId,2);
 type('＠丙');draft.onkeydown({key:'Enter',preventDefault(){}});
 assert.equal(draft.value,'@丙 ');$('private').click();
 type('收件人被删除');assert($('send').disabled);await send();assert.equal(sent.length,5);
 type('');reply(2);type('私密草稿');
 game.comments[1].privateAudience=[1,2,3];await $('refresh').onclick();
 assert($('send').disabled);await send();assert.equal(sent.length,5);
 $('cancel-reply').click();assert($('send').disabled,'private reply cannot fall back to public');
 await tick(820);assert($('alerts').textContent.includes('私密'));
 type('旧草稿');data.me=null;
 await $('refresh').onclick();
 assert.equal($('draft').value,'');assert($('composer').hidden);
 assert(!$('timeline').textContent.includes('私密'));assert(!$('alerts').textContent.includes('私密'));assert.equal($('audience').textContent,'');
 assert(requests.some(url=>url.endsWith('?revision=12&viewer=1')));
 panel.update({state:{...state,page:3}});await new Promise(setImmediate);
 assert.equal($('timeline').textContent,'');assert($('composer').hidden);
 panel.destroy();
 console.log('PASS: full discussions, flat replies, timed reveal, mentions, private delivery, audience changes, timestamps and logout.');
})().catch(error=>{console.error(error);process.exitCode=1;});
