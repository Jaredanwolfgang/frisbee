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
wheel.getBoundingClientRect = () => ({left: 0, top: 0, width: 260});
Object.defineProperty(wheel, 'offsetWidth', {value: 260});
const context = vm.createContext({
  document, window, performance,
  setTimeout(fn) { hold = fn; return 1; }, clearTimeout() { hold = null; },
  cancelAnimationFrame() {}
});
vm.runInContext(fs.readFileSync('dist/theme-wheel.js', 'utf8'), context);
const themes = ['classic','christmas','night','chiikawa','five','six','seven'].map(id =>
  ({id, label: id, color: '#123456'}));
let selected = themes[0], taps = 0;
let shops = 0;
const updateWheel = context.bindThemeWheel(logo, themes, () => selected, theme => selected = theme, () => taps++, () => shops++);
function emit(el, type, xy = [38,30], extra = {}) {
  const e = new window.Event(type, {bubbles: true, cancelable: true});
  Object.assign(e, {pointerId: 1, pointerType: 'touch', button: 0, clientX: xy[0], clientY: xy[1]}, extra);
  el.dispatchEvent(e);
}
const point = slot => [Math.cos((slot+.5)*Math.PI/8)*204, Math.sin((slot+.5)*Math.PI/8)*204];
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

open();
emit(logo, 'pointermove', point(2));
assert.equal(wheel.querySelector('strong').textContent, 'night');
assert.equal(selected.id, 'classic');
emit(logo, 'pointerup', point(2));
emit(logo, 'click', undefined, {detail:1});
assert.equal(taps, 1);
assert.equal(selected.id, 'night');
assert(picker.hidden);

open();
emit(logo, 'pointerup');
assert.deepEqual(visible(), ['night','chiikawa','five','six']);
emit(wheel, 'pointerdown', point(2));
emit(wheel, 'pointermove', point(1));
emit(wheel, 'pointerup', point(1));
assert.equal(selected.id, 'night');
assert.deepEqual(visible(), ['chiikawa','five','six','seven']);
emit(wheel, 'pointerdown', point(3));
emit(wheel, 'pointerup', point(3));
assert.equal(selected.id, 'seven');

open();
emit(logo, 'pointercancel');
assert(picker.hidden);
open();
emit(logo, 'pointerup', [280,280]);
assert(picker.hidden);
open();
emit(logo, 'pointerup');
emit(picker, 'wheel', undefined, {deltaY:1});
assert.deepEqual(visible(), ['classic','christmas','night','chiikawa']);
key('Escape');
assert(picker.hidden);
assert.equal(selected.id,'seven');

emit(logo, 'keydown', undefined, {key:'ArrowDown'});
key('ArrowLeft');
assert.equal(wheel.querySelector('.aimed').dataset.icon,'six');
key('Enter');
assert.equal(selected.id, 'six');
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
updateWheel([selected]);
assert(picker.hidden);
assert.deepEqual(visible(), ['classic']);
console.log('Corner picker: taps, capture, drag, cancellation, rotation, personal wheels, shop and keyboard OK');
