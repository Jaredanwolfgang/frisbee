'use strict';
const ParticipationCalendar=(()=>{
 const modes={all:'全部',training:'训练',game:'正式比赛'};
 const legend={present:'已参加',absent:'未参加',live:'未结束',planned:'计划中',other:'未统计'};
 const weekdays='一二三四五六日';

 // Build civil days in UTC so local daylight-saving changes cannot move a cell.
 function weeks(year){
  const start=Date.UTC(year,0,1),end=Date.UTC(year+1,0,1),day=86400000;
  const offset=(new Date(start).getUTCDay()+6)%7;
  const columns=[];
  for(let monday=start-offset*day;monday<end;monday+=7*day){
   columns.push(Array.from({length:7},(_,i)=>{
    const time=monday+i*day;
    return time<start||time>=end?'':new Date(time).toISOString().slice(0,10);
   }));
  }
  return columns;
 }
 function heatmap(year,entries,today){
  const byDay=new Map(),months=new Set();
  for(const entry of entries){
   if(!byDay.has(entry.date))byDay.set(entry.date,[]);
   byDay.get(entry.date).push(entry);
   months.add(entry.date.slice(0,7));
  }
  function cell(date){
   if(!date)return '<span></span>';
   const items=byDay.get(date),current=date===today?' aria-current="date"':'';
   if(!items)return '<span class="cal-day"'+current+'><span class="cal-tile"></span></span>';
   const hint=date+' · '+items.length+' 项 · '+[...new Set(items.map(e=>e.label))].join('、');
   const states=[...new Set(items.map(e=>e.status))];
   const stripes=states.map(status=>'<i data-cal-state="'+status+'"></i>').join('');
   const count=items.length>1&&states.length===1?'<b>'+Math.min(9,items.length)+(items.length>9?'+':'')+'</b>':'';
   return '<button type="button" class="cal-day" data-cal-date="'+date+'" title="'+hint+'" aria-label="'+hint+'" aria-pressed="false"'+current+'><span class="cal-tile">'+stripes+count+'</span></button>';
  }
  // Start each month over the week containing its first day. The label stays
  // inside its own columns as the user pans back through the year.
  const groups=new Map();
  for(const days of weeks(year)){
   const month=days.filter(Boolean).at(-1).slice(0,7);
   if(!groups.has(month))groups.set(month,[]);
   groups.get(month).push('<div class="cal-week">'+days.map(cell).join('')+'</div>');
  }
  const columns=[...groups].map(([month,cols])=>{
   const label=Number(month.slice(5))+'月';
   const heading=months.has(month)?'<button type="button" data-cal-date="'+month+'" aria-pressed="false">'+label+'</button>':'<span>'+label+'</span>';
   return '<div class="cal-month-group"><div class="cal-month">'+heading+'</div><div class="cal-columns">'+cols.join('')+'</div></div>';
  }).join('');
  return '<div class="cal-map"><div class="cal-axis" aria-hidden="true"><span></span>'+
   [...weekdays].map(d=>'<span>'+d+'</span>').join('')+'</div>'+
   '<div class="cal-scroll" role="region" tabindex="0" aria-label="'+year+' 年参与日历，可左右滚动"><div class="cal-weeks">'+columns+'</div></div></div>';
 }
 function init(dialog,escape){
  const title=dialog.querySelector('#participation-title'),body=dialog.querySelector('#participation-body');
  let kind,year,selection,model,today,signature;
  const items=()=>model.entries.filter(e=>kind==='all'||kind===e.kind);
  function drawList(){
   const matched=items().filter(e=>selection==='undated'?!e.date:e.date.startsWith(selection||year));
   const caption=selection==='undated'?'日期待定':!selection?'全年日程':
    Number(selection.slice(5,7))+'月'+(selection.length===10?Number(selection.slice(8))+'日 · 周'+weekdays[(new Date(selection+'T00:00:00Z').getUTCDay()+6)%7]:'');
   for(const button of body.querySelectorAll('[data-cal-date]')){
    button.setAttribute('aria-pressed',String(button.dataset.calDate===selection));
   }
   body.querySelector('.cal-caption').textContent=caption+' · '+matched.length+' 项';
   body.querySelector('[data-cal-reset]').hidden=!selection;
   const history=body.querySelector('.activity-history');
   history.innerHTML=matched.map(e=>{
    const date=e.date?e.date.slice(5).replace('-',' / '):'待定';
    return '<button type="button" class="activity-entry" data-entry="'+escape(e.id)+'" data-history="'+e.kind+'">'+
     '<time>'+escape(date)+'</time><b>'+(kind==='all'?'<span>'+modes[e.kind]+'</span>':'')+escape(e.name)+'</b>'+
     '<strong data-cal-state="'+e.status+'">'+e.label+'</strong><span class="cal-arrow" aria-hidden="true">›</span></button>';
   }).join('')||'<p class="cal-empty">本年度暂无日程</p>';
   history.scrollTop=0;
  }
  function draw(preserve=false){
   const list=items(),dated=list.filter(e=>e.date);
   const years=[...new Set([today.slice(0,4),...dated.map(e=>e.date.slice(0,4))])].sort();
   const anchor=dated.find(e=>e.date<=today)||dated.at(-1);
   if(!years.includes(year))year=anchor?.date.slice(0,4)||today.slice(0,4);
   const inYear=dated.filter(e=>e.date.startsWith(year));
   const undated=list.length-dated.length;
   if(selection==='undated'?!undated:selection&&!inYear.some(e=>e.date.startsWith(selection)))selection='';
   if(!dated.length&&undated)selection='undated';
   const index=years.indexOf(year);
   const summary=kind==='all'?'训练与正式比赛':(kind==='training'?'累计出勤 ':'累计上场 ')+model[kind].present+' / '+model[kind].total;
   title.innerHTML='参与日历<small>'+summary+'</small>';
   const filters=Object.entries(modes).map(([key,label])=>'<button type="button" data-cal-mode="'+key+'" aria-pressed="'+(kind===key)+'">'+label+'</button>').join('');
   const step=(y,dir,label)=>'<button type="button" data-cal-year="'+(y||'')+'" aria-label="'+label+'"'+(y?'':' disabled')+'>'+dir+'</button>';
   const prevScroll=preserve&&body.querySelector('.cal-scroll')?.scrollLeft;
   const prevList=preserve&&body.querySelector('.activity-history')?.scrollTop;
   body.innerHTML='<div class="cal-controls"><div class="cal-tabs" role="group" aria-label="日程类型">'+filters+'</div>'+
    '<div class="cal-years">'+step(years[index-1],'‹','上一年')+'<b>'+year+' 年</b>'+step(years[index+1],'›','下一年')+'</div></div>'+
    heatmap(Number(year),inYear,today)+
    '<div class="cal-key">'+Object.entries(legend).map(([status,label])=>'<span><i data-cal-state="'+status+'"></i>'+label+'</span>').join('')+'</div>'+
    '<div class="cal-list-head"><b class="cal-caption" aria-live="polite"></b>'+
    (undated?'<button type="button" data-cal-date="undated">待定 '+undated+'</button>':'')+
    '<button type="button" data-cal-reset>查看全年</button></div><div class="activity-history"></div>';
   drawList();
   const scroll=body.querySelector('.cal-scroll');
   const target=inYear.find(e=>e.date<=today)||inYear.at(-1);
   const cell=body.querySelector('[data-cal-date="'+(target?.date||today)+'"]')||body.querySelector('[aria-current=date]');
   if(preserve)scroll.scrollLeft=prevScroll||0;
   else if(cell)scroll.scrollLeft=cell.getBoundingClientRect().left-scroll.getBoundingClientRect().left-scroll.clientWidth*.65;
   if(prevList)body.querySelector('.activity-history').scrollTop=prevList;
  }
  function show(mode,schedule,date){
   kind=mode;model=schedule;today=date;year='';selection='';
   signature=JSON.stringify([date,schedule.entries]);
   dialog.classList.add('calendar-open');
   title.textContent='参与日历';
   body.replaceChildren();
   dialog.showModal();
   draw();
  }
  function refresh(schedule,date){
   const next=JSON.stringify([date,schedule.entries]);
   if(signature===next)return;
   signature=next;model=schedule;today=date;
   draw(true);
  }
  dialog.addEventListener('close',()=>{
   if(!dialog.classList.contains('calendar-open'))return;
   dialog.classList.remove('calendar-open');
   model=null;signature=null;
   body.replaceChildren();
   title.textContent='';
  });
  body.addEventListener('click',event=>{
   const btn=event.target.closest('button');
   if(!btn||!model)return;
   const p=btn.dataset;
   if(p.calDate||btn.hasAttribute('data-cal-reset')){
    selection=p.calDate&&selection!==p.calDate?p.calDate:'';
    drawList();
   }else if(p.calMode||p.calYear){
    if(p.calMode){
     kind=p.calMode;
     if(!items().some(e=>e.date.startsWith(year)))year='';
    }
    if(p.calYear)year=p.calYear;
    selection='';
    draw();
    const focus=p.calMode?'[data-cal-mode="'+kind+'"]':'.cal-years button:not(:disabled)';
    body.querySelector(focus)?.focus({preventScroll:true});
   }
  });
  return {show,refresh};
 }
 return {init,weeks};
})();
if(typeof module!=='undefined')module.exports=ParticipationCalendar;
