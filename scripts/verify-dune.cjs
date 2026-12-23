// Exercise the Dune interaction against the real label markup, without a clock or GPU.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const {window,document} = parseHTML(fs.readFileSync('dist/index.html','utf8'));
const find = selector => document.querySelector(selector);
// The Christmas entry animation uses the adjacent sibling selector.
assert.ok(find('#theme-toggle + .holiday-card .holiday-mascot'));
const seal = find('#dune-seal'), tab = find('#training-tab-games');
const media = {matches:true, addEventListener(type,fn) { this.change = fn; }};
window.matchMedia = () => media;
window.PointerEvent = window.Event;
let timer, frame, hit, text;
const ctx = new Proxy({
  createLinearGradient: () => ({addColorStop(){}}),
  createRadialGradient: () => ({addColorStop(){}}),
  fillText(value) { text = value; }
}, {get: (obj, key) => obj[key] ?? (() => {})});
const create = document.createElement.bind(document);
document.createElement = name => {
  const el = create(name);
  if (name === 'canvas') el.getContext = () => ctx;
  return el;
};
document.documentElement.dataset.theme = 'dune';
find('#cards').innerHTML = '<button class="card-open"><span class="kind-chip">战术</span></button>';
const chip = find('.kind-chip');
for (const el of [tab,chip]) {
  el.getBoundingClientRect = () => ({left:100,top:90,bottom:120,width:52,height:30});
}
document.elementFromPoint = () => hit;
const context = vm.createContext({
  window,document,MutationObserver:window.MutationObserver,innerHeight:844,
  getComputedStyle: () => ({}), performance:{now:()=>0},
  setTimeout(fn) { timer = fn; return 1; },clearTimeout(id) { if(id) timer = null; },
  requestAnimationFrame(fn) { frame = fn; return 1; },cancelAnimationFrame() { frame = null; }
});
for (const name of ['tap','dune']) vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'), context);
const emit = (el,type) => el.dispatchEvent(Object.assign(new window.Event(type,{bubbles:true,cancelable:true}),
  {pointerType:'touch',clientX:100,clientY:80}));
function verifyRestore() {
  assert.equal(find('.dune-visitor,.dune-taken'),null);
  assert.equal(chip.textContent,'战术');
  assert.equal(tab.textContent,'训练赛');
}

hit = chip;
timer();
frame(1020);
assert.equal(text,'战术');
assert.equal(find('.dune-visitor').getAttribute('aria-hidden'),'true');
assert.equal(find('.dune-taken'),chip);
frame(2700);
verifyRestore();

// A touch-generated focusin arrives after pointerup on some phones.
for(const type of ['pointerdown','pointerup','focusin']) emit(seal,type);
frame(1200);
assert.equal(find('.dune-taken'),chip);
emit(document,'scroll');
verifyRestore();
media.matches = false;
media.change();
emit(seal,'pointerdown');
emit(seal,'pointerup');
assert.equal(frame,null);
verifyRestore();

media.matches = true;
media.change();
find('#cards').hidden = true;
find('#stats-panel').hidden = false;
find('#training-page').hidden = false;
hit = tab;
const attempt = timer;
tab.classList.add('has-unread');
attempt();
verifyRestore();
tab.classList.remove('has-unread');
attempt();
frame(1010);
assert.equal(text,'训练赛');
tab.classList.add('has-unread');
frame(1030);
verifyRestore();
console.log('Dune: temporary labels, mobile replay, scroll, motion preference and unread guards OK');
