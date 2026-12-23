// As in the other DOM checks, run with linkedom available in NODE_PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const {window, document} = parseHTML(fs.readFileSync('dist/index.html','utf8'));
const find = selector => document.querySelector(selector);
const dialog = find('#theme-shop');
dialog.showModal = () => { dialog.open = true; };
dialog.close = () => { dialog.open = false; };
const context = vm.createContext({document, window});
for (const file of ['theme', 'theme-shop']) {
  vm.runInContext(fs.readFileSync('dist/' + file + '.js','utf8'), context);
}
const shop = window.ThemeShop;
const member = {id:1, name:'甲', number:7};
const empty = {playerId:null,owned:['classic'],visible:['classic'],default:'classic',cost:3};
const first = {...empty, playerId:1, earned:3, spent:0, balance:3};
const paid = {...first, owned:['classic','night'],visible:['classic','night'], balance:0, spent:3};
const action = name => find('[data-theme-id=night] [data-shop=' + name + ']');
const displayed = () => find('#shop-wallet b').textContent;
let resolve;
const requests = [];
shop.init({
  refresh() {},
  api(path, options) {
    assert.equal(path, 'stats/themes');
    requests.push(JSON.parse(options.body));
    return new Promise(done => { resolve = done; });
  }
});

(async () => {
  shop.sync(null, empty, shop.version);
  shop.open();
  assert.equal(action('confirm'), null);
  assert(!dialog.open);
  assert(find('#theme-shop-open').hidden);
  shop.sync(member, first, shop.version);
  shop.open();
  assert(dialog.open);
  assert(!find('#theme-shop-open').hidden);
  assert(find('[data-theme-id=tide] [data-shop=confirm]'));
  const before = shop.version;
  assert.equal(displayed(), '3');
  assert.match(find('#shop-summary').textContent, /#7 甲/);
  action('confirm').click();
  action('cancel').click();
  assert.deepEqual(requests, []);
  action('confirm').click();
  action('redeem').click();
  assert.deepEqual(requests, [{action:'redeem', theme:'night', playerId:1}]);
  shop.sync(member, first, before);
  resolve(paid);
  await new Promise(setImmediate);
  shop.sync(member, first, before);
  assert.equal(displayed(), '0'); // Late polling response cannot revert the debit.
  assert.ok(action('use'));
  assert.equal(find('[data-theme-id=dune] [data-shop=confirm]').disabled, true);
  find('[data-shop=manage]').click();
  action('default').click();
  shop.sync({id:2, number:8, name:'乙'}, {...first, playerId:2}, shop.version);
  resolve({...paid, default:'night'});
  await new Promise(setImmediate);
  assert.equal(window.TigaThemes.current(), 'classic');
  assert.equal(displayed(), '3');
  assert.match(find('#shop-summary').textContent, /#8 乙/);
  assert.equal(action('use'), null);
  assert.equal(find('#shop-count').textContent, '1');
  shop.sync(null);
  assert(!dialog.open);
  assert(find('#team-theme-shop').hidden);
  assert.equal(find('#shop-items').textContent, '');
  console.log('Theme shop: guest gate, confirmation, balance, delayed polls and member switching OK');
})().catch(error => { console.error(error); process.exitCode = 1; });
