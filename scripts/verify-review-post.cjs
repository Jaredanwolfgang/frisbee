// The sidebar may encounter a Tiga tab still running an older extension bridge.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const file=name=>fs.readFileSync('dist/review-sync/'+name,'utf8');
const url='chrome-extension://tiga/panel.html',sender={id:'tiga',url};
let receive,send;
const requests=[];
const runtime={id:'tiga',getURL:name=>'chrome-extension://tiga/'+name,onMessage:{addListener(fn){receive=fn;}}};
vm.runInNewContext(file('post.js'),{chrome:{runtime},AbortSignal,async fetch(path,options){
 requests.push([path,options.method,options.credentials,JSON.parse(options.body)]);
 return {ok:true,json:async()=>({commentId:33})};
}});
const tabs={
 async query(){return [{id:8}];},onUpdated:{addListener(){}},
 async sendMessage(id,message,options){
  assert.equal(id,8);assert.equal(options.frameId,0);assert.equal(message.type,message.reactionId?'tiga-reaction-2.2':'tiga-discussion-2.1');
  return new Promise(resolve=>assert.equal(receive(message,sender,resolve),true));
 }
};
vm.runInNewContext(file('sidebar.js'),{
 chrome:{runtime,tabs,windows:{getCurrent:()=>({then(){}})}},
 document:{addEventListener(){}},
 createTigaPanel(doc,{post}){send=post;}
});
(async()=>{
 const path='games/sunday',body={text:'@乙 1:30',expectedPlayer:1,parentId:22,expectedAudience:[1,2,3],
  private:true,mentions:[{player:2,start:0,end:2}],videoRefs:[{gameId:'sunday',key:'BV1PE4u6KECn',page:2,seconds:90,start:3,end:7}]};
 const message={type:'tiga-discussion-2.1',path,body};
 assert.equal(receive(message,{...sender,url:'https://www.bilibili.com/'}),undefined);
 assert.equal(receive({...message,type:'tiga-publish'},sender),undefined);
 for(const change of [{mentions:[]},{private:undefined},{expectedAudience:undefined},{expectedAudience:[2,3]}]){
  await assert.rejects(send(path,{...body,...change}),/可见范围/);
 }
 assert.equal(requests.length,0);
 assert.equal(await send(path,body),33);
 assert.deepEqual(requests,[['https://jaredan.site/frisbee/api/stats/games/sunday/discussion','POST','same-origin',body]]);
 const reaction={reaction:'teamwork',expectedPlayer:1,expectedAudience:[1,2]};
 assert.equal(await send(path,reaction,22),33);
 assert.deepEqual(requests[1],['https://jaredan.site/frisbee/api/stats/games/sunday/discussion/22/reaction','PUT','same-origin',reaction]);
 assert.equal(receive({...message,type:'tiga-reaction-2.2'},sender),undefined);
 tabs.sendMessage=async()=>{throw Error('no bridge');};
 await assert.rejects(send(path,body),/刷新/);
 await assert.rejects(send(path,reaction,22),/刷新/);
 assert.equal(requests.length,2);
 console.log('PASS: sidebar preserves private audience, reply, mentions, sender and video, never retries via legacy bridge.');
})().catch(error=>{console.error(error);process.exitCode=1;});
