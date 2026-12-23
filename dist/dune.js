// A transient engraving over a label. The underlying control stays in place.
(function () {
  'use strict';
  const root = document.documentElement;
  if (!window.matchMedia || !window.MutationObserver) return;
  const seal = document.getElementById('dune-seal');
  // Only short, nonessential labels. Never replace a score or an unread count.
  const labels = [
    '#cards .kind-chip', '.rule-chapter-grid button>span',
    '#trainings-list .stats-badge', '#stats-games .stats-badge',
    '#training-tab-games:not(.has-unread)', '#training-games .stats-badge'
  ];
  const selectorList = labels.join(',');
  const seen = new Set(); // One unsolicited visit per kind of label per page load.
  const tau = Math.PI * 2;
  const ease = (t, start, end) => {
    const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return x * x * (3 - 2 * x);
  };

  // Overlapping plates follow a curved spine. The tip rolls forwards as
  // the body surfaces, revealing the iris and two counter-rotating crowns.
  function worm(ctx, t) {
    const rise = ease(t, .11, .43) - ease(t, .61, .85);
    if (!rise) return;
    const open = ease(t, .22, .48) - ease(t, .54, .7);
    const metal = ctx.createLinearGradient(-17, -6, 16, 9);
    const bronze = ctx.createLinearGradient(-20,0,18,0);
    ['#fff1bb','#cf8b3f','#42210e','#ae692d','#f4d18a'].forEach((c,i) => metal.addColorStop(i/4,c));
    ['#b57a36','#3e2410','#1e110c','#713f19','#2d1c10'].forEach((c,i) => bronze.addColorStop(i/4,c));
    ctx.save();
    ctx.beginPath();
    ctx.rect(-100,-100,200,158);
    ctx.clip();
    let x, y;
    for (let i = 0; i <= 22; i++) {
      const u = rise * i / 22;
      x = 36 + 7 * Math.sin(u * tau) - 36 * u**3;
      y = 84 - 82 * u - 12 * Math.sin(u * Math.PI);
      const r = 10 + 9 * u;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.atan2(7*tau*Math.cos(u*tau)-108*u*u, 82+12*Math.PI*Math.cos(u*Math.PI)));
      ctx.scale(r/18, (.36 + .46 * u) * r/18);
      ctx.beginPath();
      ctx.arc(0,0,18,0,tau);
      ctx.fillStyle = bronze;
      ctx.fill();
      ctx.strokeStyle = metal;
      ctx.lineWidth = i%3 ? 1.3 : 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0,0,15,.25,2.9);
      ctx.strokeStyle = '#d298545e';
      ctx.lineWidth = .8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.translate(x,y);
    ctx.rotate(-.7 * (1-rise));
    ctx.scale(.65 + .35*rise, .31 + .69*rise);
    const radius = 18 + 8 * open;
    const throat = ctx.createRadialGradient(0,0,2,0,0,radius);
    throat.addColorStop(0,'#090706');
    throat.addColorStop(.45,'#201007');
    throat.addColorStop(1,'#995320');
    ctx.fillStyle = throat;
    ctx.strokeStyle = metal;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0,0,radius,0,tau);
    ctx.fill();
    ctx.stroke();
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 27 : 15;
      const r = radius - layer*5;
      const tip = layer ? 1+11*open : r-7;
      ctx.save();
      ctx.rotate((layer ? 1 : -1) * (t + open*.42));
      ctx.lineWidth = layer ? .7 : 1;
      for (let j = 0; j < n; j++) {
        ctx.rotate(tau/n);
        ctx.beginPath();
        ctx.moveTo(r,-1);
        ctx.quadraticCurveTo(r+1, r*3/n, tip, 3);
        ctx.lineTo(r-3,-r*2/n);
        ctx.closePath();
        ctx.fillStyle = layer ? '#8e5124' : '#562f17';
        ctx.fill();
        ctx.strokeStyle = j%3 ? '#efc478' : '#d59346';
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function sand(ctx, t, direction) {
    const strength = ease(t,0,.17) - ease(t,.75,1);
    ctx.save();
    ctx.translate(direction*36,55);
    ctx.scale(1,.2);
    for (let i=0;i<3;i++) {
      const wave = (t*3+i/3)%1;
      ctx.globalAlpha = strength*(1-wave);
      ctx.beginPath();
      ctx.arc(0,0,9+wave*46,0,tau);
      ctx.strokeStyle = '#f0bd6c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    // Two sprays at the point of emergence and one when the label reforms.
    for (let i=0;i<120;i++) {
      const returning = i>=80;
      const u = (t - (returning ? .69 : i>=40 ? .56 : .07) - (i*13%19)/135) * 3.4;
      if (u<0 || u>1) continue;
      const x = (returning ? 0 : direction*38) + Math.sin(i*8)*(18+i%41)*u;
      const y = (returning ? 8 : 57) - (returning ? 80 : 145)*(1+(i%7)/9)*u*(1-u);
      ctx.globalAlpha = (1-u) * strength;
      ctx.fillStyle = i%4 ? '#ffdd99' : '#d9934b';
      ctx.fillRect(x,y,1+i%2,1+i%3);
    }
    ctx.globalAlpha = 1;
  }

  let cancel, pending, hover;
  function stop() {
    clearTimeout(pending);
    clearTimeout(hover);
    if (cancel) cancel();
  }
  function available() {
    return root.dataset.theme === 'dune' && motion.matches && !document.hidden &&
      !document.querySelector('dialog[open],details.more-menu[open],#theme-picker:not([hidden]),#workspace-menu:not([hidden])') &&
      !document.querySelector('#training-page:not([hidden]) #training-pane-comments:not([hidden])') &&
      !document.activeElement?.matches('input,select,textarea,[contenteditable=true]');
  }
  function onScreen(el) {
    if (!el.isConnected || el.closest('[hidden]') || el.matches('.has-unread')) return false;
    const box = el.getBoundingClientRect();
    if (!box.width || box.top < 30 || box.bottom > innerHeight-48) return false;
    const hit = document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
    return hit === el || el.contains(hit);
  }
  function play(target) {
    if (!available() || !onScreen(target)) return;
    stop();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const box = target.getBoundingClientRect();
    const cx = box.left+box.width/2, cy = box.top+box.height/2;
    const direction = target.matches('.kind-chip,#training-tab-games') ? -1 : 1;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const style = getComputedStyle(target);
    const label = style.textTransform === 'uppercase' ? target.textContent.toUpperCase() : target.textContent;
    const font = style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    canvas.width = 200*dpr;
    canvas.height = 140*dpr;
    canvas.className = 'dune-visitor';
    canvas.setAttribute('aria-hidden','true');
    canvas.style.left = cx-100+'px';
    canvas.style.top = cy-54+'px';
    document.body.append(canvas);
    ctx.scale(dpr,dpr);
    ctx.translate(100,54);
    let id;
    cancel = () => {
      cancelAnimationFrame(id);
      canvas.remove();
      target.classList.remove('dune-taken');
      cancel = null;
    };
    const start = performance.now();
    function draw(now) {
      const t = (now-start)/2700;
      if (t>=1 || !target.isConnected || target.closest('[hidden]') || target.matches('.has-unread')) {
        cancel();
        return;
      }
      ctx.clearRect(-100,-54,200,140);
      ctx.save();
      ctx.scale(direction,1);
      worm(ctx,t);
      ctx.restore();
      sand(ctx,t,direction);
      const taking = t>.32 && t<.85;
      target.classList.toggle('dune-taken', taking);
      if (taking) {
        const fall = ease(t,.32,.53);
        const lift = ease(t,.7,.85);
        const scale = 1 - fall + lift;
        if (scale>0) {
          ctx.save();
          ctx.translate(0, (1-scale)*10);
          ctx.scale(scale,scale);
          ctx.font = font;
          ctx.fillStyle = '#ffebba';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label,0,0);
          ctx.restore();
        }
      }
      id = requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
  }

  function visit(replay) {
    if (!available() || cancel) return;
    for (const selector of labels) {
      if (!replay && seen.has(selector)) continue;
      const choices = [];
      for (const el of document.querySelectorAll(selector)) {
        if (onScreen(el)) choices.push(el);
        if (choices.length === 8) break;
      }
      if (!choices.length) continue;
      seen.add(selector);
      play(choices[Math.floor(Math.random()*choices.length)]);
      return;
    }
  }

  function schedule() {
    clearTimeout(pending);
    pending = setTimeout(() => visit(false),1500);
  }
  function aim(event) {
    if (event.pointerType !== 'mouse' || cancel) return;
    const target = event.target.closest(selectorList);
    if (!target) return;
    clearTimeout(hover);
    hover = setTimeout(() => play(target), 850);
  }
  const motion = watchMedia('(prefers-reduced-motion: no-preference)', configure);
  const views = new MutationObserver(schedule);
  // On touch, focus can follow the seal's pointer-up and must not cancel its own animation.
  const focus = e => { if (e.target !== seal) stop(); };
  const leave = () => clearTimeout(hover);
  function configure() {
    stop();
    views.disconnect();
    const enabled = root.dataset.theme === 'dune' && motion.matches;
    const bind = enabled ? 'addEventListener' : 'removeEventListener';
    document[bind]('pointerover',aim);
    document[bind]('pointerout',leave);
    document[bind]('pointerdown',stop,true);
    document[bind]('focusin',focus);
    document[bind]('scroll',stop,true);
    window[bind]('resize',stop);
    document[bind]('visibilitychange',stop);
    if (!enabled) return;
    for (const el of document.querySelectorAll('#rule-results,#stats-games,#trainings-list,#training-games')) {
      views.observe(el,{childList:true});
    }
    for (const el of document.querySelectorAll('#training-page,#team-overview,[data-team-pane],#training-pane-games,#stats-panel,#rules-panel,#cards')) {
      views.observe(el,{attributes:true,attributeFilter:['hidden'],childList:el.id==='cards'});
    }
    schedule();
  }
  bindTap(seal,() => { stop(); visit(true); });
  new MutationObserver(configure).observe(root,{attributes:true,attributeFilter:['data-theme']});
  configure();
})();
