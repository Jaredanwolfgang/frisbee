// Exercise the packaged page's sea controls with a deterministic frame clock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const {window, document} = parseHTML(fs.readFileSync('dist/index.html', 'utf8'));
const find = selector => document.querySelector(selector);
const sea = find('#tide-sea');
const root = document.documentElement;
const media = {matches:false, addEventListener(type, fn) { this.change = fn; }};
window.matchMedia = () => media;
window.Path2D = class {};
let now = 0, frame, leaps = 0, paints = 0;
const ctx = new Proxy({
  createLinearGradient: () => ({addColorStop(){}}),
  createRadialGradient: () => ({addColorStop(){}}),
  drawImage() { paints++; },
  // Only the whale is clipped at the waterline.
  clip() { leaps++; }
}, {get: (obj,key) => obj[key] ?? (() => {})});
const create = document.createElement.bind(document);
document.createElement = name => {
  const el = create(name);
  if (name === 'canvas') el.getContext = () => ctx;
  return el;
};
sea.getContext = () => ctx;
Object.defineProperties(sea,{clientWidth:{value:390},clientHeight:{value:341}});
const context = vm.createContext({
  window, document, Path2D:window.Path2D, MutationObserver:window.MutationObserver,
  performance:{now:() => now}, getComputedStyle:() => ({}),
  requestAnimationFrame(fn) { frame = fn; return 1; },
  cancelAnimationFrame() { frame = null; }
});
for (const name of ['tap','tide']) vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),context);

async function verify() {
  assert.equal(paints,0);
  root.dataset.theme = 'tide';
  await Promise.resolve();
  assert.ok(paints);
  assert.equal(leaps,0);
  for (let i=0;i<85;i++) frame(now+=40);
  assert.ok(leaps);
  for (let i=0;i<95;i++) frame(now+=40);
  const landed = leaps;
  frame(now+=40);
  assert.equal(leaps,landed);
  find('#tide-whale').onclick();
  frame(now+=40);
  assert.ok(leaps>landed);
  const pause = find('#tide-motion');
  pause.onclick();
  assert.equal(pause.getAttribute('aria-pressed'),'true');
  assert.equal(frame,null);
  pause.onclick();
  assert.ok(frame);
  media.matches = true;
  media.change();
  const before = leaps;
  find('#tide-whale').onclick();
  assert.equal(leaps,before+1);
  assert.equal(frame,null);
  media.matches = false;
  media.change();
  assert.ok(frame);
  // The fold button also works when the browser denies access to storage.
  find('#tide-collapse').onclick();
  await Promise.resolve();
  assert.equal(root.dataset.tideFolded,'1');
  assert.equal(frame,null);
  assert.equal(sea.width,0);
  find('#tide-expand').onclick();
  await Promise.resolve();
  assert.equal(root.dataset.tideFolded,undefined);
  assert.ok(frame);
  root.dataset.theme = 'dune';
  await Promise.resolve();
  assert.equal(frame,null);
  assert.equal(sea.width,0);
  console.log('Dream Tide auto and manual jumps, pause, reduced motion and cleanup OK');
}
verify().catch(error => {console.error(error);process.exitCode = 1;});
