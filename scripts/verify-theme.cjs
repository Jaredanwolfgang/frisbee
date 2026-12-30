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
  const entry = {label:{}, querySelector: () => entry.label};
  const context = {
    window: {addEventListener: on, matchMedia: () => ({matches: !reduced})},
    document: {
      documentElement: {dataset}, addEventListener: on,
      querySelector: () => meta, getElementById: id => id === 'theme-menu-open' ? entry : button
    },
    localStorage: {
      getItem() { if (blocked) throw Error('storage disabled'); return saved; },
      setItem(key, value) { if (blocked) throw Error('storage disabled'); saved = value; }
    },
    bindTap(target, action) { assert.equal(target, button); listeners.tap = action; }
  };
  vm.runInNewContext(source, context);
  const initial = dataset.theme;
  let opened = 0;
  context.window.ThemeShop = {open: () => opened++};
  listeners.DOMContentLoaded();
  assert.equal(classes.size, 0);
  return {initial, dataset, meta, button, entry, classes, listeners, saved: () => saved, themes: context.window.TigaThemes, opened: () => opened};
}


const page = load('dune');
const {themes, listeners, classes, dataset, meta} = page;
const profile = {playerId: 1, owned: ['classic', 'night', 'chiikawa', 'dune'],
  visible: ['classic', 'night', 'dune', 'christmas'], default: 'night'};
assert.equal(page.initial, undefined);
assert.equal(page.button.disabled, true);
assert.equal(page.entry.hidden, true);
listeners.tap();
assert.equal(page.opened(), 0);
themes.sync({playerId:1, owned:['classic'], visible:['classic'], default:'classic'});
assert.equal(page.button.disabled, false);
assert.equal(page.entry.hidden, false);
assert.equal(page.entry.label.textContent, '经典');
assert.match(page.button.title, /打开主题商店/);
listeners.tap();
assert.equal(page.opened(), 1);
assert.equal(dataset.theme, undefined);
themes.sync(profile);
assert.equal(dataset.theme, 'night');
assert.equal(meta.content, '#0a1012');
assert.match(page.button['aria-label'], /夜龙.*沙丘/);
themes.select(themes.catalog[1]); // Unowned, even with a stale visibility flag.
assert.equal(dataset.theme, 'night');
listeners.tap();
assert.equal(dataset.theme, 'dune');
assert.equal(page.entry.label.textContent, '沙丘');
assert.equal(meta.content, '#100f0d');
assert.ok(classes.has('is-changing'));
listeners.animationend({animationName: 'tiga-sparkle'});
assert.equal(classes.size, 0);
themes.sync({...profile, balance: 10});
assert.equal(dataset.theme, 'dune'); // Polling preserves a session choice.
themes.sync({...profile, visible:['classic', 'night']});
assert.equal(dataset.theme, 'night'); // Hiding the active theme restores the default.
listeners.tap();
assert.equal(meta.content, '#a52d29');
listeners.animationcancel({animationName: 'tiga-sparkle'});
assert.equal(classes.size, 0);
themes.sync({...profile, playerId:2});
assert.equal(dataset.theme, 'night');
themes.sync(null);
assert.equal(page.entry.hidden, true);
assert.equal(dataset.theme, undefined);
assert.equal(page.saved(), 'dune'); // Never read or rewrite the old shared key.
listeners.tap();
assert.equal(page.opened(), 1);
assert.equal(page.button.disabled, true);
listeners.storage({key:'tiga:tide-folded:v1',newValue:'1'});
assert.equal(dataset.tideFolded, '1');
listeners.storage({key:'tiga:tide-folded:v1',newValue:'0'});
assert.equal(dataset.tideFolded, undefined);
const limited = load(null, {blocked:true, reduced:true});
const ids = Array.from(themes.catalog, t => t.id);
assert.ok(ids.includes('tide'));
limited.themes.sync({playerId:3, owned:ids, visible:ids, default:'classic'});
for (const id of ids.slice(1).concat('classic')) {
  limited.listeners.tap();
  assert.equal(limited.themes.current(), id);
  assert.equal(limited.classes.size, 0);
}
console.log('Member defaults, private wheels, classic fallback, full theme cycle and reduced motion OK');
