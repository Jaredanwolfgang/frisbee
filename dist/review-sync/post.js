'use strict';
// Only a Tiga tab can publish. Keep the site's same-origin and expected-player checks.
async function publishTigaComment(path,body){
 if(!/^(games|trainings)\/[A-Za-z0-9_-]{1,64}$/.test(path)||!body?.expectedPlayer||
    !body.text||!body.videoRefs?.length)throw Error('请核对讨论区、队员身份和时间标记。');
 const response=await fetch('https://jaredan.site/frisbee/api/stats/'+path+'/discussion',{
  method:'POST',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({text:body.text,videoRefs:body.videoRefs,expectedPlayer:body.expectedPlayer,
   parentId:null,mentions:[],private:false}),signal:AbortSignal.timeout(15000)
 });
 const result=await response.json();
 if(!response.ok||!result.commentId)throw Error(result.error||'发送失败，请检查登录状态。');
 return result.commentId;
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('panel.html')||
    message?.type!=='tiga-publish')return;
 publishTigaComment(message.path,message.body)
  .then(id=>respond({id}),e=>respond({error:e.message}));
 return true;
});
