'use strict';
// Shared by Tiga fullscreen and the extension panel. Keep private text in the
// caller's document. The Bilibili content script never loads this module.
const ReviewReminders=(()=>{
 function collect(comments,accept){
  const entries=[];
  for(const c of comments){
   if(c.deleted)continue;
   const refs=c.videoRefs?.length?c.videoRefs:c.video?[c.video]:[];
   const seen=new Set();
   for(const ref of refs){
    const time=ref.seconds;
    if(!ref.available||!Number.isInteger(time)||time<0||time>86400||seen.has(time)||!accept(ref))continue;
    seen.add(time);
    const chars=Array.from(c.text);
    const body=refs.length===1&&ref.end===chars.length&&Number.isInteger(ref.start)
     ?chars.slice(0,ref.start).join('').trim():c.text;
    entries.push({id:c.id,time,name:c.name,text:body||'查看时间标记',private:!!c.privateAudience});
   }
  }
  return entries;
 }
 function mount(host,format,openComment){
  const document=host.ownerDocument;
  const shelf=document.createElement('div');
  shelf.className='review-notices';shelf.setAttribute('role','log');
  shelf.setAttribute('aria-label','视频时间点评论');host.append(shelf);
  const live=new Map(),markers=new Map();
  let last=null;
  function drop(id){
   live.get(id)?.card.remove();live.delete(id);
  }
  function reset(){
   last=null;live.clear();shelf.replaceChildren();
  }
  function index(entries){
   const previous=markers.get(last);
   markers.clear();
   for(const item of entries){
    if(!markers.has(item.time))markers.set(item.time,new Map());
    markers.get(item.time).set(item.id,item);
   }
   for(const [id,{item}] of live){
    const next=markers.get(item.time)?.get(id);
    if(!next||next.text!==item.text||next.private!==item.private||next.name!==item.name)drop(id);
   }
   // Include arrivals at the paused second, without reopening dismissed cards.
   for(const item of markers.get(last)?.values()||[]){
    if(!previous?.has(item.id))show(item);
   }
  }
  function show(item){
   drop(item.id);
   if(live.size>=3)drop(live.keys().next().value);
   const card=document.createElement('div');
   card.className='review-notice';
   card.innerHTML='<button type="button" class="review-notice-open" title="查看原评论"><strong></strong><time></time><span></span></button><button type="button" class="review-notice-close" aria-label="关闭这条提醒" title="关闭提醒">×</button>';
   card.querySelector('strong').textContent=item.name+(item.private?' · 私密':'');
   card.querySelector('time').textContent=format(item.time);
   card.querySelector('span').textContent=item.text;
   card.querySelector('.review-notice-open').onclick=()=>openComment(item.id,item.time);
   card.querySelector('.review-notice-close').onclick=()=>drop(item.id);
   shelf.append(card);shelf.scrollTop=shelf.scrollHeight;
   live.set(item.id,{card,item});
  }
  function tick(seconds,jump=false){
   const t=Math.floor(seconds);
   if(jump||(last!==null&&t<last))reset();
   if(t===last)return;
   // An intermittent clock is not a seek. Keep the cards but skip missed cues.
   for(let n=last===null||t-last>2?t:last+1;n<=t;n++){
    const bucket=markers.get(n);
    if(bucket)for(const item of bucket.values())show(item);
   }
   last=t;
  }
  return{index,tick,reset,destroy(){reset();shelf.remove();}};
 }
 return{collect,mount};
})();
