// As in the other DOM checks, run with linkedom available in NODE_PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const {window, document} = parseHTML(fs.readFileSync('dist/index.html', 'utf8'));
const logo = document.getElementById('theme-toggle');
const picker = document.getElementById('theme-picker');
const wheel = document.getElementById('theme-wheel');
let hold = null;
window.PointerEvent = window.Event;
window.matchMedia = () => ({matches: true});
logo.setPointerCapture = wheel.setPointerCapture = () => {};
logo.getBoundingClientRect = () => ({left:420, width:120, bottom:58});
picker.querySelector('.theme-bounds').getBoundingClientRect = () => ({left:12, top:12, width:1000, height:700});
wheel.getBoundingClientRect = () => ({left:0, top:0, width:320, height:320});
const context = vm.createContext({
  document, window, performance,
  setTimeout(fn) { hold = fn; return 1; }, clearTimeout() { hold = null; },
  cancelAnimationFrame() {}
});
vm.runInContext(fs.readFileSync('dist/theme-wheel.js', 'utf8'), context);
const themes = ['classic','christmas','night','chiikawa','dune','tide'].map(id =>
  ({id, label: id, color: '#123456'}));
let selected = themes[0], taps = 0;
let shops = 0;
const updateWheel = context.bindThemeWheel(logo, themes, () => selected, theme => selected = theme, () => taps++, () => shops++);
function emit(el, type, xy = [38,30], extra = {}) {
  const e = new window.Event(type, {bubbles: true, cancelable: true});
  Object.assign(e, {pointerId: 1, pointerType: 'touch', button: 0, clientX: xy[0], clientY: xy[1]}, extra);
  el.dispatchEvent(e);
}
const point = (slot,n=6) => {
  const angle = (n===2 ? Math.PI : -Math.PI/2) + slot*2*Math.PI/n;
  return [160+112*Math.cos(angle),160+112*Math.sin(angle)];
};
const tap = xy => {emit(wheel,'pointerdown',xy);emit(wheel,'pointerup',xy);};
const visible = () => Array.from(wheel.querySelectorAll('button:not([hidden])'), item => item.dataset.icon);
const key = k => emit(wheel, 'keydown', undefined, {key:k});
function open() {
  emit(logo, 'pointerdown');
  hold();
  assert.equal(picker.hidden, false);
  assert.equal(logo.getAttribute('aria-expanded'), 'true');
}

emit(logo, 'pointerdown');
assert.equal(hold, null);
emit(logo, 'keydown', undefined, {key:'ArrowDown'});
assert(picker.hidden);
logo.disabled = false;
emit(logo, 'pointerdown');
emit(logo, 'pointerup');
emit(logo, 'click', undefined, {detail: 1});
assert.equal(taps, 1);
assert.equal(hold, null);
emit(logo, 'pointerdown');
emit(logo, 'pointermove', [75,70]);
emit(logo, 'pointerup');
assert.equal(hold, null);
assert.equal(taps, 1);

for (const [i,theme] of themes.entries()) {
  const previous = selected;
  open();
  emit(logo, 'pointermove', point(i));
  assert.equal(picker.querySelector('.theme-hub strong').textContent, theme.id);
  assert.equal(selected, previous);
  emit(logo, 'pointerup', point(i));
  emit(logo, 'click', undefined, {detail:1});
  assert.equal(taps, 1);
  assert.equal(selected, theme);
  assert(picker.hidden);
}

open();
emit(logo, 'pointerup');
assert.deepEqual(visible(), themes.map(t=>t.id));
emit(wheel, 'pointerdown', point(2));
emit(wheel, 'pointermove', point(1));
emit(wheel, 'pointerup', point(1));
assert.equal(selected.id, 'tide');
tap(point(1));
assert.equal(selected.id, 'night');

open();
emit(logo, 'pointercancel');
assert(picker.hidden);
open();
emit(logo, 'pointerup', [280,280]);
assert(picker.hidden);
open();
emit(logo, 'pointerup');
emit(wheel, 'wheel', undefined, {deltaY:1});
tap(point(0));
assert.equal(selected.id,'christmas');
emit(logo,'contextmenu');
assert(!picker.hidden);
key('Escape');
assert(picker.hidden);
assert.equal(selected.id,'christmas');

emit(logo, 'keydown', undefined, {key:'ArrowDown'});
key('ArrowLeft');
assert.equal(wheel.querySelector('.aimed').dataset.icon,'classic');
key('End');
key('Enter');
assert.equal(selected.id, 'tide');
assert.equal(logo.getAttribute('aria-expanded'),'false');
selected = themes[0];
updateWheel([selected]);
open();
emit(logo, 'pointerup');
assert.deepEqual(visible(), ['classic']);
emit(document.getElementById('theme-shop-open'), 'click');
assert.equal(shops, 1);
assert(picker.hidden);
updateWheel([selected, themes[2]]);
open();
emit(logo, 'pointerup');
assert.deepEqual(visible(), ['classic','night']);
tap(point(0));
assert.equal(selected.id,'classic'); // Neutral space between the only two themes.
open();
emit(logo, 'pointerup');
tap(point(1,2));
assert.equal(selected.id,'night');
const more = [...themes,...['seven','eight','nine','ten'].map(id=>({id,label:id,color:'#123456'}))];
selected=themes[0];
updateWheel(more);
emit(document.getElementById('theme-menu-open'),'click');
assert.deepEqual(visible(),more.slice(0,8).map(t=>t.id));
emit(wheel, 'wheel', undefined, {deltaY:-1});
assert.equal(visible()[0],'ten');
tap(point(0,8));
assert.equal(selected.id,'ten');
open();
updateWheel([selected]);
assert(picker.hidden);
assert.deepEqual(visible(), ['ten']);
console.log('Full dial: taps, capture, drag, cancellation, rotation, personal wheels, shop and keyboard OK');
