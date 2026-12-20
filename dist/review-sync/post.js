'use strict';
// Only a Tiga tab can publish. Keep the site's same-origin and expected-player checks.
async function publishTigaComment(path,body,reactionId=null){
 const reacting=reactionId!==null;
 if(!/^(games|trainings)\/[A-Za-z0-9_-]{1,64}$/.test(path)||!body?.expectedPlayer||
    (!reacting&&(!body.text||!body.videoRefs?.length)))throw Error('请核对讨论区、队员身份和时间标记。');
 if(reacting){
  if(!Number.isSafeInteger(reactionId)||reactionId<=0||!('reaction' in body))throw Error('请选择有效的回应。');
 }else if(typeof body.private!=='boolean'||!Array.isArray(body.mentions)||
    (body.private&&!body.mentions.some(m=>m.player!==body.expectedPlayer))||
    !(body.parentId===null||Number.isSafeInteger(body.parentId))||
    (body.expectedAudience!==null&&(!body.parentId||!Array.isArray(body.expectedAudience)||
     !body.expectedAudience.includes(body.expectedPlayer)))){
  throw Error('请核对评论可见范围并重新选择队友。');
 }
 const suffix=reacting?'/'+reactionId+'/reaction':'';
 const response=await fetch('https://jaredan.site/frisbee/api/stats/'+path+'/discussion'+suffix,{
  method:reacting?'PUT':'POST',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(reacting?{expectedPlayer:body.expectedPlayer,expectedAudience:body.expectedAudience,
   reaction:body.reaction}:{text:body.text,videoRefs:body.videoRefs,expectedPlayer:body.expectedPlayer,
   parentId:body.parentId,expectedAudience:body.expectedAudience,mentions:body.mentions,private:body.private}),signal:AbortSignal.timeout(15000)
 });
 const result=await response.json();
 if(!response.ok||!result.commentId)throw Error(result.error||'发送失败，请检查登录状态。');
 return result.commentId;
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('panel.html')||
    !['tiga-discussion-2.1','tiga-reaction-2.2'].includes(message?.type))return;
 const reacting=message.type==='tiga-reaction-2.2';
 if(reacting&&!Number.isSafeInteger(message.reactionId))return;
 publishTigaComment(message.path,message.body,reacting?message.reactionId:null)
  .then(id=>respond({id}),e=>respond({error:e.message}));
 return true;
});
