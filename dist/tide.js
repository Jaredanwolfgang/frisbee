// All scene coordinates are in CSS pixels. Static coastlines and reflections are
// painted once per size. Only the chosen theme owns observers and animation frames.
(function () {
  'use strict';

  const root = document.documentElement;
  const sea = document.getElementById('tide-sea');
  const bay = document.getElementById('tide-bay');
  const call = document.getElementById('tide-whale');
  const toggle = document.getElementById('tide-motion');
  const expand = document.getElementById('tide-expand');
  const collapse = document.getElementById('tide-collapse');
  if (!window.MutationObserver || !window.Path2D || !window.matchMedia) return;
  const motion = watchMedia('(prefers-reduced-motion: reduce)', configure);
  const scene = document.createElement('canvas');
  let ctx, g, frame, resizeObserver, visibilityObserver;
  let W = 0,
    H = 0,
    HZ = 0,
    s = 1,
    px = 1,
    moonX,
    lx,
    ly;
  let lights = [],
    wake = [],
    clock = 0,
    lastPaint,
    leapAt,
    nextVisit = 2.6;
  let active = false,
    visible = false,
    paused = false;
  const TAU = Math.PI * 2;
  let seed = 4;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

  function grad(c, x, y, a, b, stops) {
    const f = c.createLinearGradient(x, y, a, b);
    stops.forEach((color, i) => f.addColorStop(i / (stops.length - 1), color));
    return f;
  }
  function box(c, x, y, w, h, fill) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  function oval(c, x, y, a, b, fill) {
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, TAU);
    c.fillStyle = fill;
    c.fill();
  }
  function line(c, x, y, u, v, color, w = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  }
  function path(c, d, fill, stroke, w = 1) {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.lineWidth = w;
      c.strokeStyle = stroke;
      c.stroke(p);
    }
  }
  function glow(c, x, y, r, color) {
    const q = c.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, color);
    q.addColorStop(1, '#f3c5df00');
    box(c, x - r, y - r, 2 * r, 2 * r, q);
  }
  function gem(c, x, y, r, col) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    path(c, 'M0 -1 Q.05 -.08 .74 0 Q.06 .06 0 1 Q-.07 .06 -.74 0 Q-.05 -.09 0 -1', col);
    c.restore();
  }
  function clouds(x, y, w, h) {
    g.save();
    g.translate(x, y);
    g.rotate(-0.035);
    g.scale(w / 230, h / 45);
    const bloom = grad(g, 0, -48, 0, 5, ['#8e669532', '#f2b6ce47', '#e8bfd300']);
    path(
      g,
      'M-20 4Q-9-6 8-6Q13-21 33-17Q43-27 60-18Q74-48 100-40Q122-45 132-21Q147-29 161-12Q195-16 198-9L247-1Q188 9 124 3Z',
      bloom
    );
    for (let i = 0; i < 20; i++) {
      const k = rand() * 190;
      oval(g, k, -rand() * 8, 6 + rand() * 56, 0.35 + rand() * 1.6, '#f3cdda16');
    }
    g.restore();
  }
  function cliffs() {
    g.save();
    g.translate(lx, HZ);
    g.scale(s, s);
    path(
      g,
      'M-81 1l12-7 10-1 6-10 14-2 5-11 12-4 5-6 41 1 8 8 18 4 14 8 24-1 8-8 23-2 17-15 580-4V1Z',
      grad(g, 0, -40, 0, 2, ['#453452', '#392847', '#2c203a'])
    );
    for (let i = 0; i < 90; i++) {
      const x = rand() * 190 - 50,
        y = rand() * 14 + (x < 40 ? 10 : 0);
      line(g, x, -y - 6, x - 5, -y + 1, '#daa4c422', rand() * 3);
    }
    for (const [x, y, h] of [
      [-37, -27, 10],
      [24, -31, 13],
      [40, -23, 9],
      [62, -16, 7]
    ]) {
      box(g, x, y - h, h * 1.45, h, '#907183');
      box(g, x + h * 0.91, y - h, h * 0.54, h, '#483857');
      path(g, 'M' + (x - 2) + ' ' + (y - h) + 'l5 -5h' + h * 1.08 + 'l4 5Z', '#3b2744');
      for (let i = 0; i < 2; i++) box(g, x + 1.7 + i * h * 0.47, y - h + 3, 2, 3, '#ffd0ab');
    }
    for (let i = 0; i < 22; i++) {
      const x = -43 + rand() * 135;
      oval(g, x, -8 - rand() * 12, rand() * 0.82 + 0.4, 1, '#ffd8b8cd');
    }
    for (let i = 0; i < 8; i++) {
      const x = 53 + i * 7,
        y = -20 + 9 * Math.sin(i * 0.75);
      path(g, 'M' + x + ' ' + (y - 19) + 'l-5 16h3l-5 8h14l-5-8h3Z', '#2b1c36');
    }
    const stone = grad(g, -12, 0, 12, 0, ['#fff1e9', '#e8bed3', '#946d98', '#54355d']);
    path(g, 'M-13 -37 -7 -102 7 -102 13 -37Z', stone);
    for (const y of [-92, -62]) {
      const h = 7 + (-y - 102) * -0.09;
      path(
        g,
        'M' + -h + ' ' + y + 'h' + 2 * h + 'l1.35 14h' + (-2 * h - 2.7) + 'Z',
        grad(g, -11, 0, 11, 0, ['#b8708a', '#813f62', '#532d4a'])
      );
    }
    box(g, -13, -39, 26, 3, '#3b264b');
    box(g, -2.6, -45, 5, 7, '#42253e');
    for (const y of [-85, -71, -57]) {
      box(g, -2, y, 3, 5, '#4a2e48');
      box(g, -1.5, y + 1, 1.5, 3, '#f5ce8e');
    }
    path(g, 'M-14-106 14-106 8-100-8-100Z', '#41264c');
    box(g, -13, -108, 26, 2, '#34203e');
    for (let i = -12; i <= 12; i += 4) line(g, i, -108, i, -113, '#482642', 0.8);
    line(g, -12, -113, 12, -113, '#4a3153', 0.9);
    box(g, -7, -123, 14, 15, '#442b49');
    box(g, -5.5, -122, 11, 13, '#fff4c9');
    path(g, 'M-11-123 0-133 11-123Z', '#593250');
    box(g, -10, -124, 20, 2, '#39223c');
    line(g, 0, -133, 0, -140, '#3f2945', 1.4);
    oval(g, 0, -140, 1.5, 1.5, '#ffedbf');
    g.restore();
  }
  function paint() {
    seed = 2965;
    lights = [];
    wake = [];
    g.setTransform(px, 0, 0, px, 0, 0);
    box(g, 0, 0, W, HZ + 1, grad(g, 0, 0, 0, HZ, ['#21172e', '#49355f', '#705783', '#b07892', '#e3a5b1']));
    glow(g, W * 0.34, HZ, Math.min(W * 0.53, 300), '#ffc3d372');
    glow(g, W * 0.58, HZ * 0.34, W * 0.37, '#ab84c123');
    const my = HZ * 0.60,
      mr = Math.min(31, Math.max(17, W * 0.032));
    glow(g, moonX, my, mr * 4.8, '#ffbed45e');
    oval(g, moonX, my, mr, mr, grad(g, moonX, my - mr, moonX, my + mr, ['#fff2eb', '#ffdee4', '#efc6d2b9']));
    g.beginPath();
    g.arc(moonX, my, mr + 5, -1.65, 1.06);
    g.strokeStyle = '#fbd7e353';
    g.lineWidth = 0.8;
    g.stroke();
    for (let i = 0; i < W * 0.12; i++) {
      const x = rand() * W,
        y = rand() * HZ * 0.78,
        r = rand() * 0.9;
      if (Math.hypot(x - moonX, y - my) < mr + 8) continue;
      oval(g, x, y, r, r, '#fce2ed91');
      if (i % 10 === 0) lights.push([x, y, 1 + rand() * 2, rand() * 6]);
    }
    clouds(-30, HZ * 0.72, W * 0.34, 17);
    clouds(W * 0.2, HZ * 0.7, W * 0.26, 9);
    clouds(W * 0.49, HZ * 0.63, W * 0.26, 29);
    clouds(W * 0.87, HZ * 0.52, W * 0.28, 45);
    for (let j = 0; j < 3; j++) {
      g.beginPath();
      g.moveTo(0, HZ);
      for (let i = 0; i < W + 7; i += 4) {
        const dist = Math.abs(i / W - 0.4) * 1.5;
        const rise =
          (Math.sin(i * 0.029 + j * 4) * 12 + Math.sin(i * 0.078 + j) * 4 + Math.cos(i * 0.009 + j * 5) * 14 + 40 - 8 * j) *
          dist;
        g.lineTo(i, HZ - 4 - rise * s - rand() * 2);
      }
      g.lineTo(W, HZ + 1);
      g.closePath();
      g.fillStyle = ['#81558273', '#60416e99', '#483159b0'][j];
      g.fill();
    }
    for (let i = 0; i < 50; i++) {
      const x = rand() * W * 0.25,
        h = (rand() * 12 + 3) * (1 - x / (W * 0.32));
      box(g, x, HZ - h, 4 + rand() * 7, h, '#4b3357c4');
      if (i % 3 !== 0) box(g, x + 1, HZ - h + 2, 1.4, 1.1, '#ffd9bdc1');
    }
    box(g, 0, HZ, W, H - HZ, grad(g, 0, HZ, 0, H, ['#916b93', '#544270', '#392c4a', '#2a2139', '#211a2d']));
    box(g, 0, HZ, W, 1, '#f6cedd78');
    glow(g, moonX, HZ + 22, 140, '#f4aecb65');
    for (let i = 0; i < W * 0.86; i++) {
      const r = rand(),
        y = HZ + r * r * (H - HZ),
        x = rand() * W,
        len = (1 + r * 24) * (0.2 + rand() * 1.7);
      oval(g, x, y, len, 0.2 + r * 0.52, ['#27173750', '#f0d2e929', '#ab76a23a', '#b5a1d13b'][i % 4]);
    }
    for (let i = 0; i < 220; i++) {
      const t = rand(),
        x = moonX + (rand() - 0.5) * (18 + 136 * t);
      oval(g, x, HZ + t * t * 185, 1 + rand() * 12, 0.18 + rand() * 0.72, '#fbe0e5ac');
    }
    cliffs();
    for (let i = 0; i < 220; i++) {
      const r = rand(),
        x = lx + (rand() - 0.5) * 115 * s;
      oval(
        g,
        x,
        HZ + 1 + r * r * 135,
        1 + rand() * 19,
        0.4 + rand() * 1.2,
        Math.abs(lx - x) < 10 * s ? '#fcc79c77' : '#33224260'
      );
    }
    for (let i = 0; i < 65; i++) wake.push([rand() * W, HZ + rand() * (H - HZ), rand() * 6, rand() * 16 + 4]);
    for (let i = 0; i < 5; i++) {
      const x = W * (0.47 + i * 0.037),
        y = HZ * (0.46 + Math.sin(i * 1.35) * 0.07);
      g.save();
      g.translate(x, y);
      g.scale(0.56 + s * 0.35, 0.56 + s * 0.35);
      path(g, 'M-6 0Q-2 0 0 3Q1 -1 5 -2', null, '#35223fc9', 1.15);
      g.restore();
    }
  }
  function ferry(x, y) {
    ctx.save();
    ctx.translate(x, y);
    const k = Math.min(0.78, 0.34 + W / 1800);
    ctx.scale(k, k);
    for (let i = 1; i <= 19; i++) {
      const d = Math.sin(i * 13 + clock * 2) * 6;
      oval(ctx, d, i * 1.36, 62 - i * 1.76, 0.86, i % 4 === 0 ? '#f7cdae66' : '#39274972');
    }
    path(ctx, 'M-62 -5Q-111 0-151 0Q-108 3-40 1L20 0Z', '#dfc1d977');
    path(ctx, 'M-70-13H47L70-17 57-4 43 0H-61Z', grad(ctx, 0, -17, 0, 0, ['#60486c', '#392942', '#291d31']));
    path(ctx, 'M-64 -15H46L70 -18 65 -13 -63 -10Z', '#e9ced9');
    box(ctx, -54, -29, 95, 14, '#ad849f');
    box(ctx, -47, -39, 77, 10, '#d5b1c3');
    box(ctx, -48, -40, 80, 2, '#503d5d');
    box(ctx, -55, -30, 100, 2, '#64476d');
    box(ctx, -35, -52, 10, 12, '#944e65');
    box(ctx, -36, -53, 12, 3, '#47294e');
    box(ctx, 15, -47, 16, 8, '#deacc0');
    box(ctx, 19, -46, 11, 4, '#4b335a');
    line(ctx, 4, -40, 4, -61, '#382540', 1.5);
    line(ctx, 4, -58, 25, -42, '#503459', 0.7);
    line(ctx, 4, -58, -30, -40, '#503459', 0.7);
    path(ctx, 'M4 -61 -10 -58 4 -55Z', '#d289a0');
    for (let i = 0; i < 12; i++) {
      box(ctx, -50 + i * 7.5, -26, 5, 6, '#55344f');
      box(ctx, -49 + i * 7.5, -25, 3.6, 4, '#fbd393');
    }
    for (let i = 0; i < 10; i++) box(ctx, -43 + i * 7.1, -37, 5, 5, '#543c60');
    for (let i = 0; i < 9; i++) oval(ctx, -47 + i * 11, -7, 1.35, 1.35, '#e8c894');
    line(ctx, 44, -17, 44, -23, '#4c3754');
    line(ctx, 44, -23, 56, -24, '#4c3754');
    line(ctx, 56, -24, 56, -17, '#4c3754');
    glow(ctx, 55, -22, 9, '#ffdf8ddd');
    oval(ctx, 55, -23, 1.8, 1.8, '#fff5b3');
    for (let i = 0; i < 10; i++) {
      const r = (clock * 0.47 + i / 10) % 1;
      ctx.globalAlpha = 0.24 * (1 - r);
      oval(ctx, -30 - r * 43, -54 - r * 12, r * 9 + 1, r * 6 + 1, '#fffaff');
    }
    ctx.globalAlpha = 1;
    line(ctx, 40, 1, 80, 1, '#edd2e785', 1.8);
    ctx.restore();
  }
  function ocean() {
    ctx.drawImage(scene, 0, 0, W, H);
    const spread = 0.08 + 0.062 * Math.sin(clock * 0.31),
      length = Math.min(W * 0.68, 460);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(-spread);
    const l = grad(ctx, -length, 0, 2, 0, ['#fff5cb00', '#ffe3d027', '#fff1bad0']);
    path(ctx, 'M0 -3L-' + length + ' -31V36L0 3Z', l);
    ctx.restore();
    glow(ctx, lx, ly, 32 * s, '#ffe198e8');
    oval(ctx, lx, ly, 4.3 * s, 5 * s, '#fffce8');
    for (const [x, y, r, p] of lights) {
      ctx.globalAlpha = 0.14 + 0.45 * (0.5 + 0.5 * Math.sin(clock * 1.4 + p));
      gem(ctx, x, y, r, '#fffbe8');
    }
    for (const [x, y, p, r] of wake) {
      ctx.globalAlpha = 0.07 + 0.35 * (0.5 + 0.5 * Math.sin(clock * 1.2 + p));
      oval(ctx, x + Math.sin(clock + p) * 7, y, r * (0.5 + 0.4 * Math.cos(clock + p)), 0.8, '#fffaff');
      if (r > 16) gem(ctx, x, y, 3.6, '#fffce5');
    }
    ctx.globalAlpha = 1;
    if (leapAt !== undefined) whale((clock - leapAt) / 2.8);
    const route = (clock / 118 + 0.27) % 1;
    ferry(-94 + route * (W + 188), HZ + 25 + 1.25 * Math.sin(clock * 1.5));
  }

  // Water breaks twice, first at the tail and again at the nose. Spray follows
  // short ballistic arcs. Only the surface rings outlast the landing.
  function spray(x, y, age, k) {
    if (age <= 0 || age >= 1) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    for (let j = 0; j < 3; j++) {
      const t = age - j * 0.085;
      if (t <= 0) continue;
      ctx.globalAlpha = 0.94 * (1 - t);
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 + 71 * t, 2 + 9 * t, 0, 0, TAU);
      ctx.strokeStyle = '#fff7ec';
      ctx.lineWidth = 2 - t;
      ctx.stroke();
    }
    for (let j = 0; j < 46; j++) {
      const t = (age - (j % 7) * 0.018) / (0.48 + (j % 5) * 0.072);
      if (t < 0 || t >= 1) continue;
      const dx = Math.sin(j * 4.7) * (11 + ((j * 23) % 62)) * t;
      const dy = -(40 + ((j * 19) % 120)) * t * (1 - t);
      ctx.globalAlpha = 1 - t;
      if (j % 6 === 0) gem(ctx, dx, dy, 5, '#fff5bd');
      else oval(ctx, dx, dy, 1.2, 1.5 + (1 - t) * 2, j % 2 ? '#fffcfe' : '#c4eeff');
    }
    ctx.restore();
  }

  function whale(t) {
    // Rotate along the tangent of the jump, keeping the flukes and fin articulated.
    const k = Math.min(1.15, (HZ - 46) / 135, W / 425);
    const surface = HZ + 14;
    const mid = W * 0.53;
    const u = t - 0.5;
    const x = mid + 348 * k * u,
      y = surface + k * (750 * u * u - 80);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, surface);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(1500 * u, 348));
    ctx.scale(k, k);
    ctx.globalAlpha = 0.94;
    const pearl = grad(ctx, -3, -27, 8, 27, ['#3d2d59', '#745994', '#ac8ebb', '#ebcddc']);
    const fin = grad(ctx, 0, 0, -4, 35, ['#503864', '#c697bd', '#f1d4e2']);
    const rim = '#f2dae6';
    ctx.save();
    ctx.translate(-54, 4);
    ctx.rotate(0.5 * Math.sin(6.4 * t - 1.5));
    path(
      ctx,
      'M3 -4Q-6 -6 -14 -16Q-21 -24 -37 -21Q-31 -17 -29 -11Q-26 -3 -15 0Q-26 5 -28 14L-34 22Q-18 22 -12 14L3 4Z',
      pearl,
      rim,
      1.2
    );
    ctx.restore();
    path(
      ctx,
      'M-58 1Q-40 1 -36 -11L-40 -15Q-36 -18 -26 -13C-6 -23 23 -29 52 -16Q74 -6 60 9C46 24 8 25 -17 17Q-38 9 -57 7Z',
      pearl,
      rim,
      1.3
    );
    path(ctx, 'M-46 7Q-1 17 30 11Q48 9 62 1C57 17 23 27 -15 17Z', '#f9e1ebbd');
    for (let i = 0; i < 3; i++) {
      const a = i * 3;
      path(ctx, 'M5 ' + (14 + a) + 'Q44 ' + (16 + a) + ' 59 6', null, '#76528e8c', 0.8);
    }
    for (let i = 0; i < 19; i++) {
      const dx = -28 + i * 3.9,
        dy = -6 - Math.sin(i * 2) * 4 - Math.sin(i * 0.155) * 4;
      if (i % 5 === 1) gem(ctx, dx, dy, 3.7, '#fff7d6');
      else oval(ctx, dx, dy, 0.9, 0.9, '#fff6ff');
    }
    oval(ctx, 38, 1, 2.2, 2.2, '#291b33');
    oval(ctx, 38.7, 0.45, 0.77, 0.77, 'white');
    ctx.translate(14, 7);
    ctx.rotate(0.45 * Math.sin(t * 5 - 0.8));
    path(ctx, 'M7 1Q5 17 -30 34Q-37 35 -32 28Q-11 11 -8 1', fin, rim, 1.1);
    ctx.restore();
    spray(mid - 105 * k, surface, (t - 0.07) * 1.85, k);
    spray(mid + 109 * k, surface, (t - 0.71) * 1.59, k);
  }

  function resize() {
    if (!active || root.dataset.tideFolded) return;
    const width = sea.clientWidth,
      height = sea.clientHeight;
    if (!width || !height) return;
    const density = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2200000 / (width * height)));
    if (width === W && height === H && density === px) return;
    W = width;
    H = height;
    HZ = H - 196;
    px = density;
    s = Math.min(1, (HZ - 52) / 145, W / 475);
    lx = W * 0.815;
    ly = HZ - 115 * s;
    moonX = W * 0.323;
    for (const canvas of [sea, scene]) {
      canvas.width = Math.round(W * px);
      canvas.height = Math.round(H * px);
    }
    ctx.setTransform(px, 0, 0, px, 0, 0);
    paint();
    ocean();
  }

  function still() {
    return motion.matches || paused;
  }
  function draw(now) {
    frame = 0;
    if (!active || !visible || still() || document.hidden) return;
    if (now - lastPaint >= 1000 / 30 - 1) {
      clock += Math.min(80, now - lastPaint) / 1000;
      lastPaint = now;
      if (clock >= nextVisit && !document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) startLeap();
      if (leapAt !== undefined && clock - leapAt > 3.8) leapAt = undefined;
      ocean();
    }
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    clearWake();
    if (!active || document.hidden || root.dataset.tideFolded || !visible || document.querySelector('dialog[open]')) return;
    resize();
    if (still()) return;
    lastPaint = performance.now();
    frame = requestAnimationFrame(draw);
  }
  function startLeap() {
    if (still()) leapAt = leapAt === undefined ? clock - 1.4 : undefined;
    else leapAt = clock;
    nextVisit = clock + 58 + 22 * Math.random();
  }

  // The wake is separate from card content. It cannot change hit areas or
  // scroll positions, and has no frame loop when the pointer stops moving.
  const glass =
    '.library>.search,.library .card,.rule-chapter-grid button,.rule-card,.team-metric,.team-card,.team-player-card,.stats-game-card';
  const film = document.createElement('div');
  film.className = 'tide-wake';
  film.setAttribute('aria-hidden', 'true');
  let panel,
    lastDrop = 0;
  function clearWake() {
    if (!panel) return;
    panel = null;
    film.remove();
    film.replaceChildren();
  }
  function ripple(e) {
    if (still() || (e.type === 'pointermove' && e.pointerType !== 'mouse')) return;
    const el = e.target.closest(glass);
    if (!el || el.closest('dialog') || document.body.classList.contains('team-detail-open')) {
      if (panel) clearWake();
      return;
    }
    const r = el.getBoundingClientRect();
    if (panel !== el) {
      clearWake();
      panel = el;
      lastDrop = 0;
      Object.assign(film.style, {
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.width + 'px',
        height: r.height + 'px',
        borderRadius: getComputedStyle(el).borderRadius
      });
      document.body.append(film);
    }
    const x = e.clientX - r.left + 'px',
      y = e.clientY - r.top + 'px';
    film.style.setProperty('--spot', x + ' ' + y);
    const tap = e.type === 'pointerdown';
    const now = performance.now();
    if (!tap && now - lastDrop < 115) return;
    lastDrop = now;
    const ring = document.createElement('i');
    ring.style.left = x;
    ring.style.top = y;
    if (tap) ring.className = 'tide-drop';
    film.append(ring);
    ring.addEventListener(
      'animationend',
      () => {
        ring.remove();
        if (!film.childElementCount) clearWake();
      },
      { once: true }
    );
  }

  const dialogs = new MutationObserver(sync);
  function configure() {
    const enabled = root.dataset.theme === 'tide';
    if (!enabled && !active) return;
    if (enabled && !active) {
      ctx = sea.getContext('2d');
      g = scene.getContext('2d');
      if (!ctx || !g) return;
      bay.querySelector('.tide-controls').hidden = false;
      active = true;
      clock = 0;
      nextVisit = 2.6;
      visible = true;
      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(sea);
      }
      if (window.IntersectionObserver) {
        visibilityObserver = new IntersectionObserver(entries => {
          visible = entries[entries.length - 1].isIntersecting;
          sync();
        });
        visibilityObserver.observe(bay);
      }
      for (const el of document.querySelectorAll('dialog'))
        dialogs.observe(el, { attributes: true, attributeFilter: ['open'] });
      document.addEventListener('visibilitychange', sync);
      document.addEventListener('pointermove', ripple, { passive: true });
      document.addEventListener('pointerdown', ripple, { passive: true });
      document.addEventListener('pointerleave', clearWake);
      document.addEventListener('scroll', clearWake, true);
      window.addEventListener('resize', sync);
    } else if (!enabled && active) {
      active = false;
      dialogs.disconnect();
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      document.removeEventListener('pointermove', ripple);
      document.removeEventListener('pointerdown', ripple);
      document.removeEventListener('pointerleave', clearWake);
      document.removeEventListener('scroll', clearWake, true);
      window.removeEventListener('resize', sync);
    }
    if (!active || root.dataset.tideFolded) W = H = sea.width = scene.width = 0;
    leapAt = undefined;
    sync();
    if (active && W && !root.dataset.tideFolded) ocean();
  }

  function fold(compact) {
    if (compact) root.dataset.tideFolded = '1';
    else delete root.dataset.tideFolded;
    try {
      localStorage.setItem('tiga:tide-folded:v1', compact ? '1' : '0');
    } catch { /* Keep the choice for this page. */ }
    (compact ? expand : collapse).focus({ preventScroll: true });
  }
  // Wait for the native click before moving content under the finger. Folding
  // on pointerup would let a subsequent compatibility click hit a filter tab.
  collapse.onclick = () => fold(true);
  expand.onclick = () => fold(false);
  bindTap(call, () => {
    if (!active || !W) return;
    startLeap();
    ocean();
  });
  bindTap(toggle, () => {
    paused = !paused;
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.setAttribute('aria-label', paused ? '播放海景动效' : '暂停海景动效');
    sync();
  });
  new MutationObserver(configure).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-tide-folded'] });
  if (root.dataset.theme === 'tide') configure();
})();
