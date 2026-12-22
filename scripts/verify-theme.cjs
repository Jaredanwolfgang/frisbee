const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('dist/theme.js', 'utf8');
function load(saved, {blocked = false, reduced = false} = {}) {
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
      getItem() { if (blocked) throw Error('storage disabled'); return saved; },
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
page.listeners.tap();
assert.equal(page.button['aria-pressed'], 'true');
assert.equal(page.meta.content, '#11483e');
assert.ok(page.classes.has('is-changing'));
page.listeners.animationend({animationName: 'tiga-sparkle'});
assert.equal(page.classes.size, 0);
const restored = load(page.saved());
assert.equal(restored.initial, 'christmas');
assert.equal(restored.button['aria-pressed'], 'true');
restored.listeners.tap();
assert.equal(restored.meta.content, '#a52d29');
assert.equal(restored.button['aria-pressed'], 'false');
assert.equal(load(restored.saved()).initial, undefined);
page.listeners.storage({key: 'tiga:theme:v1', newValue: restored.saved()});
assert.equal(page.dataset.theme, undefined);
assert.equal(page.button['aria-pressed'], 'false');

const limited = load(null, {blocked: true, reduced: true});
limited.listeners.tap();
assert.equal(limited.dataset.theme, 'christmas');
assert.equal(limited.classes.size, 0);
console.log('Theme switching, persistence, storage restrictions and reduced motion OK');
