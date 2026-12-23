const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('dist/theme.js', 'utf8');
function load(saved, {blocked = false, reduced = false, folded = false} = {}) {
  const listeners = {};
  const on = (name, fn) => { listeners[name] = fn; };
  const dataset = {};
  const meta = {content: '#a52d29'};
  const classes = new Set();
  const button = {
    setAttribute(name, value) { this[name] = value; },
    addEventListener: on,
    classList: {add: name => classes.add(name), remove: name => classes.delete(name)}
  };
  const context = {
    window: {addEventListener: on, matchMedia: () => ({matches: !reduced})},
    document: {
      documentElement: {dataset}, addEventListener: on,
      querySelector: () => meta, getElementById: () => button
    },
    localStorage: {
      getItem(key) {
        if (blocked) throw Error('storage disabled');
        if (key === 'tiga:tide-folded:v1') return folded ? '1' : '0';
        return saved;
      },
      setItem(key, value) { if (blocked) throw Error('storage disabled'); saved = value; }
    },
    bindTap(target, action) { assert.equal(target, button); listeners.tap = action; }
  };
  vm.runInNewContext(source, context);
  const initial = dataset.theme;
  listeners.DOMContentLoaded();
  assert.equal(classes.size, 0);
  return {initial, dataset, meta, button, classes, listeners, saved: () => saved};
}

const page = load('unknown');
assert.equal(page.initial, undefined);
assert.match(page.button.title, /圣诞/);
page.listeners.tap();
assert.equal(page.dataset.theme, 'christmas');
assert.equal(page.meta.content, '#11483e');
assert.ok(page.classes.has('is-changing'));
page.listeners.animationend({animationName: 'tiga-sparkle'});
assert.equal(page.classes.size, 0);

const restored = load(page.saved());
assert.equal(restored.initial, 'christmas');
assert.match(restored.button.title, /夜龙/);
restored.listeners.tap();
assert.equal(restored.dataset.theme, 'night');
assert.equal(restored.meta.content, '#0a1012');
assert.match(restored.button['aria-label'], /夜龙.*Chiikawa/);
restored.listeners.animationcancel({animationName: 'tiga-sparkle'});
assert.equal(restored.classes.size, 0);
const night = load(restored.saved());
assert.equal(night.initial, 'night');
night.listeners.tap();
assert.equal(night.dataset.theme, 'chiikawa');
assert.equal(night.meta.content, '#cceaff');
const sky = load(night.saved());
assert.equal(sky.initial, 'chiikawa');
assert.match(sky.button['aria-label'], /Chiikawa.*沙丘/);
sky.listeners.tap();
assert.equal(sky.meta.content, '#100f0d');
const dune = load(sky.saved());
assert.equal(dune.initial, 'dune');
assert.match(dune.button['aria-label'], /沙丘.*梦幻海/);
dune.listeners.tap();
assert.equal(dune.meta.content, '#644f9f');
const tide = load(dune.saved());
assert.equal(tide.initial, 'tide');
assert.equal(load('tide', {folded:true}).dataset.tideFolded, '1');
assert.equal(tide.dataset.tideFolded, undefined);
assert.match(tide.button['aria-label'], /梦幻海.*经典/);
tide.listeners.tap();
assert.equal(tide.meta.content, '#a52d29');
assert.equal(load(tide.saved()).initial, undefined);

page.listeners.storage({key: 'tiga:theme:v1', newValue: 'night'});
assert.equal(page.dataset.theme, 'night');
page.listeners.storage({key: 'other', newValue: null});
assert.equal(page.dataset.theme, 'night');
page.listeners.storage({key: 'tiga:theme:v1', newValue: 'chiikawa'});
assert.equal(page.dataset.theme, 'chiikawa');
page.listeners.storage({key: 'tiga:theme:v1', newValue: 'dune'});
assert.equal(page.dataset.theme, 'dune');
page.listeners.storage({key: 'tiga:theme:v1', newValue: 'tide'});
assert.equal(page.dataset.theme, 'tide');
page.listeners.storage({key: 'tiga:tide-folded:v1', newValue: '1'});
assert.equal(page.dataset.tideFolded, '1');
assert.equal(page.dataset.theme, 'tide');
page.listeners.storage({key: null, newValue: null});
assert.equal(page.dataset.tideFolded, undefined);
assert.equal(page.dataset.theme, undefined);

const limited = load(null, {blocked: true, reduced: true});
limited.listeners.tap();
assert.equal(limited.dataset.theme, 'christmas');
limited.listeners.tap();
assert.equal(limited.dataset.theme, 'night');
limited.listeners.tap();
assert.equal(limited.dataset.theme, 'chiikawa');
limited.listeners.tap();
assert.equal(limited.dataset.theme, 'dune');
limited.listeners.tap();
assert.equal(limited.dataset.theme, 'tide');
assert.equal(limited.classes.size, 0);
limited.listeners.tap();
assert.equal(limited.dataset.theme, undefined);
console.log('Six-theme cycle, persistence, storage restrictions and reduced motion OK');
