// Render the real UI without a server, account, browser profile or network requests.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');
const dist = path.resolve(__dirname, '../dist');
const root = 'https://layout.test/frisbee/';
const tactics = require('../server/seed.json');
const players = Array.from({length:16}, (_,i) => ({
  id:i+1, name:i===2 ? 'Alexandra Chen' : '队员'+(i+1), number:i+1, gender:i%2?'female':'male', loginReady:true
}));
const events = [];
for (let i=0; i<10; i++) {
  const line = players.slice(i,i+7).map(p=>p.id);
  events.push({kind:'point',seq:2*i+1,start:i%2?'offense':'defense',line,pool:'a'},
    {kind:'goal',seq:2*i+2,from:line[0],to:line[1],secondary:line[2]});
}
const comments = [
  {id:1,player:2,name:'队员2',number:2,text:'**站位** 保持横向间距，给接应队员留出空间。',created:1},
  {id:2,parentId:1,player:3,name:'队员3',number:3,text:'同意，注意回传时机。',created:2}
];
const drill = {id:'test-drill',name:'传接盘练习与切入时机',noteCount:1};
const game = {id:'match',name:'冬季交流赛 Tiga vs 海风飞盘俱乐部',opponent:'海风',heldOn:'2025-12-12',
  status:'finished',events,guests:[],comments,video:'',created:1};
const training = {id:'practice',name:'周末训练与训练赛复盘',heldOn:game.heldOn,created:1,status:'completed',
  attendees:players.map(p=>p.id),games:[{...game,id:'scrimmage',trainingId:'practice'}],comments,warmup:'',drills:[drill]};

async function fixture(page, member, visible=['classic','night']) {
  const themes = {playerId:1,owned:visible,visible,default:'classic',
    balance:4,spent:3,earned:7};
  const stats = {themes:member?themes:null,players,games:[game,{...game,id:'live',events:[],status:'live'}],trainings:[training],revision:1,me:member?players[0]:null,canEdit:member};
  await page.route('**/*', route=>{
    const url = route.request().url();
    if (!url.startsWith(root)) return route.abort();
    const file = new URL(url).pathname.slice('/frisbee/'.length) || 'index.html';
    if (file==='api/tactics') return route.fulfill({json:{tactics,revision:1,canEdit:member}});
    if (file==='api/stats') return route.fulfill({json:stats});
    if (file.endsWith('/notes')) return route.fulfill({json:{notes:[
      {id:1,name:'队员2',player:2,number:2,problems:'注意**接盘**时机。',progress:'出盘更果断。'}
    ]}});
    if (file.startsWith('api/')) return route.fulfill({json:{posts:[],items:[],notes:[],total:0}});
    return route.fulfill({path:path.join(dist,file)});
  });
  page.setDefaultTimeout(7000);
  await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
    const style = document.createElement('style');
    style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
    document.head.append(style);
  }));
  await page.goto(root);
}

async function verifyNavigation(page, themes) {
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  await fixture(page,true,themes);
  const logo=page.locator('#theme-toggle:enabled'), dial=page.locator('.theme-dial');
  const menu=page.locator('#workspace-toggle');
  await logo.waitFor();
  await logo.click({button:'right'});
  await dial.waitFor();
  // Resize the open dial, including a phone rotation. Check the visible
  // icons against the real logo, independently of the dial's own CSS.
  for(const [width,height] of [[2560,1440],[1920,1080],[1440,900],[1280,720],[768,1024],[390,844],[844,390],[568,320],[320,568]]){
    await page.setViewportSize({width,height});
    for(const theme of themes){
      const issues=await page.evaluate(async id=>{
        const html=document.documentElement;
        if(id==='classic') delete html.dataset.theme;
        else html.dataset.theme=id;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const dial=document.querySelector('.theme-dial'),box=dial.getBoundingClientRect();
        const anchor=document.querySelector('#theme-toggle').getBoundingClientRect();
        const x=anchor.left+anchor.width/2,y=anchor.top+anchor.height/2;
        const header=document.querySelector('.topbar').getBoundingClientRect();
        const shop=document.querySelector('#theme-shop-open');
        const wide=innerWidth>=1440;
        const issues=[];
        if(box.left<-.1 || box.right>innerWidth+.1 || box.bottom>innerHeight-11) issues.push('clipped');
        if(dial.dataset.arc!==(wide?'half':'right')) issues.push('wrong arc '+dial.dataset.arc);
        const pivot=wide?box.left+box.width/2:box.right-box.height;
        if(Math.abs(box.top-y)>1 || Math.abs(pivot-x)>1) issues.push('detached');
        const icons=document.querySelectorAll('.theme-option:not([hidden])');
        if(icons.length!==(wide?6:4)) issues.push('missing themes');
        const radii=[];
        for(const el of [...icons,shop]){
          const b=el.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
          if(b.width<43.9 || b.height<43.9 || document.elementFromPoint(cx,cy)?.closest('button')!==el) issues.push('unreachable '+el.textContent);
          if(el===shop){
            if(b.bottom>header.bottom || b.left<anchor.right || b.right>innerWidth) issues.push('shop overlaps');
          }else{
            if(b.top<header.bottom || b.bottom>box.bottom || (!wide && cx<x)) issues.push('icon crosses edge');
            radii.push(Math.hypot(cx-x,cy-y));
          }
        }
        if(Math.max(...radii)-Math.min(...radii)>1) issues.push('orbit not centred on logo');
        return issues;
      },theme);
      assert.deepEqual(issues,[],[width,height,theme,...issues].join(' '));
    }
  }
  await page.keyboard.press('Escape');
  await page.evaluate(()=>delete document.documentElement.dataset.theme);
  // A stationary touch release must leave the dial open. A second tap on
  // the dial must not hit the page underneath after the pointerup handler.
  const touch=await page.context().newCDPSession(page);
  const start=await logo.boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start.x+start.width/2,y:start.y+start.height/2}]});
  await dial.waitFor();
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert(await dial.isVisible());
  await page.evaluate(()=>{
    window.strayClicks=0;
    document.querySelector('.workspace').addEventListener('click',()=>window.strayClicks++);
  });
  await page.locator('[data-icon=chiikawa]').tap();
  assert.equal(await page.evaluate(()=>window.strayClicks),0);
  assert.equal(await page.evaluate(()=>window.TigaThemes.current()),'chiikawa');
  await menu.tap();
  await page.locator('#theme-menu-open').tap();
  await dial.waitFor();
  assert.equal(await page.locator('#workspace-menu').isVisible(),false);
  // Four visible slots. Drag the third to the first to reveal the other two.
  const from=await page.locator('#theme-slot-2').boundingBox();
  const to=await page.locator('#theme-slot-0').boundingBox();
  const point=b=>({x:b.x+b.width/2,y:b.y+b.height/2});
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(from)]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(to)]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await touch.detach();
  assert.equal(await page.evaluate(()=>window.TigaThemes.current()),'chiikawa');
  await page.locator('[data-icon=night]:visible').waitFor();
  assert.equal(await page.locator('#theme-slot-0').getAttribute('data-icon'),'tide');
  await page.locator('[data-icon=tide]:visible').tap();
  assert.equal(await page.evaluate(()=>window.TigaThemes.current()),'tide');
  assert.equal(await dial.isVisible(),false);
  await logo.tap();
  assert.equal(await page.evaluate(()=>window.TigaThemes.current()),'classic');
  await page.setViewportSize({width:1920,height:1080});
  await logo.hover();
  await page.mouse.down();
  await dial.waitFor();
  await page.locator('[data-icon=dune]').hover();
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>window.TigaThemes.current()),'dune');
  await menu.press('ArrowUp');
  await page.keyboard.press('Enter');
  await dial.waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'workspace-toggle');
  await logo.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.locator('#theme-shop').waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:320,height:568});
  for(const mode of ['rules','stats','tactics']){
    await menu.tap();
    await page.locator('[data-mode='+mode+']').tap();
    if(mode==='stats'){
      await page.locator('.member-home').waitFor();
      await page.locator('[data-team-tab=dashboard]').press('End');
      await page.locator('#team-roster-grid').waitFor();
      await page.evaluate(()=>window.scrollTo(0,200));
      assert((await page.evaluate(()=>scrollY))>0);
      await page.locator('[data-team-tab=dashboard]').tap();
      assert.equal(await page.evaluate(()=>scrollY),0);
      continue;
    }
    const input=page.locator('#search'), clear=page.locator('#search-clear');
    await input.fill('接盘');
    assert((await input.boundingBox()).width>100);
    if(mode==='rules'){
      await page.locator('[data-rule-query]').first().press('ArrowRight');
      assert.equal(await input.inputValue(),'接盘');
    }
    await clear.tap();
    assert.equal(await input.inputValue(),'');
    assert.equal(await clear.isVisible(),false);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'search');
    if(mode==='tactics'){
      await page.locator('[data-kind=all]').press('ArrowRight');
      assert.equal(await page.locator('[data-kind=tactic]').getAttribute('aria-pressed'),'true');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Responsive theme dial, pointer, touch, keyboard, workspace switching and search OK');
}

async function verify(page, member, widths, themes) {
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  await fixture(page, member);
  if(!member) assert.equal(await page.locator('#theme-menu-open').evaluate(el=>el.hidden),true);
  const show = async (hash,selector)=>{
    await page.goto(root+'#'+hash);
    await page.locator(selector).first().waitFor();
  };
  const panels = [
    ['rules','.rule-chapter-grid'],['team',member?'.member-home':'.team-metrics'],
    ['team/games','#stats-games'],['team/trainings','#trainings-list'],
    ['team/players','#team-roster-grid'],['team/games/match/box','#stats-pane-box'],
    ['team/games/match/log','#stats-pane-log'],['team/games/match/record','#stats-recorder'],
    ['team/games/match/comments','#stats-pane-comments'],
    ...['plan','attendance','games','comments','reflections'].map(k=>['team/trainings/practice/'+k,'#training-pane-'+k])
  ];
  if(member) panels.push(['team/messages','.team-messages-feed']);
  const failures = [];
  let theme, headerHeight;
  const measure = async (label,selectors)=>{
    const problems = await page.evaluate(async ({selectors,theme,headerHeight})=>{
      const html = document.documentElement;
      if(theme==='classic') delete html.dataset.theme;
      else html.dataset.theme=theme;
      // Force style calculation before waiting for any fonts added by the theme.
      html.getBoundingClientRect();
      await document.fonts.ready;
      const issues = [], frame = document.querySelector('.workspace'), css = getComputedStyle(frame);
      const bounds = frame.getBoundingClientRect();
      const left = bounds.left+parseFloat(css.paddingLeft), right = bounds.right-parseFloat(css.paddingRight);
      const width = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth>width+1) issues.push('page overflow '+(document.documentElement.scrollWidth-width));
      if(html.getBoundingClientRect().left>0) issues.push('left strip beside masthead');
      const centerWidth = matchMedia('(min-width:940px) and (hover:hover) and (pointer:fine)').matches ? innerWidth : width;
      if (Math.abs(left+right-centerWidth)>1 || right-left>1161 || left<11) issues.push('frame '+[left,right,centerWidth]);
      for(const sel of ['.topbar',...selectors]){
        const el = [...document.querySelectorAll(sel)].find(e=>e.offsetWidth);
        if(sel==='.topbar' && !el) continue;
        if(!el || !el.offsetWidth){issues.push(sel+' missing');continue;}
        const b = el.getBoundingClientRect();
        if(Math.abs(b.left-left)>1 || Math.abs(b.right-right)>1) issues.push(sel+' edges '+[b.left,b.right,left,right].map(Math.round));
      }
      for(const el of document.querySelectorAll('.topbar,.team-nav,.stats-game-tabs,.stats-game-body,.member-home,.home-block,.team-metrics,.filterbar,.stats-section,.stats-point-group summary,.reflection-editor,.search,.rule-section,.stats-form-fields,.creation-page,.editor-head,.ai-chat-shell,.stats-game-card,.reflection-card,.shop-scroll,.shop-actions,.stats-game-tabs button,.team-nav button,.stats-game-heading,.drill-note-main,.discussion-message,dialog[open]')){
        if(el.clientWidth && el.scrollWidth>el.clientWidth+2) issues.push((el.id||el.className)+' overflow '+(el.scrollWidth-el.clientWidth));
      }
      for (const el of document.querySelectorAll('dialog[open],#ai-chat-dialog:not([hidden])')) {
        const box = el.getBoundingClientRect();
        if(box.left < -1 || box.right > width+1) issues.push(el.id+' out of bounds');
      }
      const sizes = {
        '.card h3,.rule-chapter-grid strong,.team-player-card strong,.stats-game-card-main strong':15,
        '.card-meta,.kind-chip,.stats-badge,.stats-table thead th,.stats-table td small,.stats-point-meta':12,
        '.card-desc,#frame-notes-preview,.drill-note-main .light-markdown,.drill-note-main p':13,
        '.stats-table td b,.stats-table tbody th':14,
        '.rule-copy p,.discussion-copy,.discussion-copy p':15,
        '.creation-header h2,dialog .stats-form-header h2,.stats-players-content h2,#theme-shop-title':18
      };
      for(const [sel,px] of Object.entries(sizes)){
        const el = [...document.querySelectorAll(sel)].find(e=>e.offsetWidth && parseFloat(getComputedStyle(e).fontSize)!==px);
        if(el) issues.push((el.className||el.id||el.tagName)+' expected '+px+', got '+getComputedStyle(el).fontSize);
      }
      const table = [...document.querySelectorAll('.stats-table')].find(e=>e.offsetWidth);
      if(table){
        if(!table.tBodies[0]?.rows.length) issues.push('missing stats rows');
        if(table.tBodies[0]?.rows[0]?.offsetHeight < 39) issues.push(table.id+' row too short');
        if(headerHeight && Math.abs(headerHeight-table.tHead.offsetHeight)>1) issues.push('header heights '+[headerHeight,table.tHead.offsetHeight]);
        for(const cell of table.querySelectorAll('th,td')){
          if(cell.offsetWidth && cell.scrollWidth>cell.clientWidth+2){issues.push(table.id+' clipped cell '+cell.innerText);break;}
        }
      }
      return {issues,header:table?.tHead.offsetHeight};
    },{selectors,theme,headerHeight});
    if(problems.header) headerHeight=problems.header;
    if(problems.issues.length) failures.push([page.viewportSize().width,theme,label,...problems.issues]);
  };
  for (const [width,height] of widths) {
    await page.setViewportSize({width,height});
    headerHeight=0;
    theme='classic';
    if (page.url()!==root) await page.goto(root);
    await page.locator('.card-open').first().waitFor();
    const checkThemes = async (label,selectors)=>{
      for(theme of themes) await measure(label,selectors);
      theme='classic';
    };
    await checkThemes('library',['.search','.filterbar','#cards']);
    for(const [hash,selector] of panels){
      await show(hash,selector);
      if(hash.endsWith('/plan')){
        await page.locator('[data-j=toggle]').first().click();
        await page.locator('.drill-note-main .light-markdown').first().waitFor();
      }
      if(hash.endsWith('/comments')) await page.locator(selector+' .discussion-copy').first().waitFor();
      await checkThemes(hash,[hash==='team/messages' && width<=600 ? '[data-messages-list]' : selector]);
      if(hash==='rules'){
        await page.locator('[data-rule-chapter]').first().click();
        await page.locator('.rule-section').first().waitFor();
        await measure('rule text',['.rule-section']);
      }
      if(hash==='team/players') await measure('averages',['#team-roster-pane>.stats-section']);
      if(width<940 && (hash==='team/players'||hash.endsWith('/box'))){
        const control=hash==='team/players'?'#stats-average-view':'#stats-box-view';
        for(const view of ['defense','efficiency','line','all','attack']){
          await page.selectOption(control,view);
          await measure(control+' '+view,[]);
        }
      }
      if(member&&hash.endsWith('/reflections')){
        await page.locator('[data-post=write]').click();
        await page.locator('.reflection-editor').waitFor();
        await measure('editor',['.reflection-editor']);
        await page.locator('[data-post=cancel]').click();
      }
    }
    if([320,390,1280].includes(width)){
      const dialogs = [
        ['','.card-open','#editor'],['rules','#ai-rules-btn','#ai-chat-dialog.is-open'],
        ['rules','#rules-info-btn','#rules-sources'],['team','#stats-login',member?'#team-profile-dialog':'#stats-login-dialog']
      ];
      if(member) dialogs.push(['team','.activity-dial','#participation-detail'],
        ['team/trainings/practice/plan','#training-drill-add','#drill-picker-dialog'],
        ['','#new-btn','#create-dialog'],['team/games','#stats-new-game','#stats-new-game-dialog'],
        ['team/trainings','#trainings-new','#team-training-info-dialog'],['team/players','#stats-players-btn','#stats-players-dialog']);
      for(const [hash,button,dialog] of dialogs){
        await page.goto(root);
        await show(hash,button);
        await page.locator(button).first().click();
        await page.locator(dialog).waitFor();
        await measure(dialog,[]);
        if(dialog==='#team-profile-dialog'){
          await page.locator('#team-theme-shop').click();
          await page.locator('#theme-shop').waitFor();
          await measure('my themes',[]);
          await page.locator('[data-shop=browse]').click();
          await measure('theme shop',[]);
        }
      }
    }
    const failed=failures.filter(f=>f[0]===width);
    console.log(width+'x'+height,member?'member':'guest',themes.length+' themes',failed.length?failed.slice(0,4):'OK');
  }
  assert.deepEqual(errors,[]);
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,4)));
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const all = ['classic','christmas','night','chiikawa','dune','tide'];
    const extra = process.argv.includes('--full');
    const navigation=await browser.newPage({hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    try {await verifyNavigation(navigation,all);} finally {await navigation.close();}
    for (const [member,hasTouch,widths,themes] of [
      [true,false,[[940,700],[1280,720],[1440,900],[1920,1080]],extra?all:['classic']],
      [true,true,[[320,568],[600,900],[768,1024],[844,390],[1024,768]],extra?all:['classic']],
      [true,true,[[390,844]],all],
      [false,false,[[390,844],[1366,768]],['classic']],
      ...(extra?[[true,true,[[360,740],[375,667],[430,932],[601,850],[760,900],[812,375]],all],
        [true,false,[[939,760],[1120,680],[1121,850],[1200,900],[1201,720],[1366,768],[2560,1440]],all]]:[])
    ]) {
      const page = await browser.newPage({hasTouch,reducedMotion:'reduce'});
      try {await verify(page,member,widths,themes);} finally {await page.close();}
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
