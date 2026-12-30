// The page starts in classic. Only a verified member snapshot can populate
// the wheel. A device's old shared theme key never grants another user access.
window.TigaThemes = (function () {
  'use strict';
  const root = document.documentElement;
  const color = document.querySelector('meta[name="theme-color"]');
  const catalog = [
    {id: 'classic', label: '经典飞盘', short: '经典', color: color.content},
    {id: 'christmas', label: '圣诞', color: '#11483e'},
    {id: 'night', label: '夜龙', color: '#0a1012'},
    {id: 'chiikawa', label: 'Chiikawa 晴空', short: '晴空', color: '#cceaff'},
    {id: 'dune', label: '沙丘', color: '#100f0d'},
    {id: 'tide', label: '梦幻海', color: '#271c35'}
  ];
  let button, updateWheel, member, preferred;
  let current = catalog[0], themes = [current];
  const next = () => themes[(themes.indexOf(current) + 1) % themes.length];

  function apply(id) {
    current = themes.find(item => item.id === id) || catalog[0];
    if (current.id === 'classic') delete root.dataset.theme;
    else root.dataset.theme = current.id;
    color.content = current.color;
    if (button) {
      button.disabled = !member;
      const entry = document.getElementById('theme-menu-open');
      if (entry) {
        entry.hidden = !member;
        entry.querySelector('small').textContent = current.short || current.label;
      }
      if (!member) {
        button.title = 'Tiga';
        button.setAttribute('aria-label', 'Tiga');
        return;
      }
      const tap = themes.length === 1 ? '打开主题商店' : '切换到' + next().label + '主题';
      button.title = tap + '，长按、右键或按 ↓ 打开主题圆盘';
      button.setAttribute('aria-label', 'Tiga ' + current.label + '主题，' + button.title);
    }
  }

  function sync(profile) {
    const allowed = catalog.filter(t => t.id === 'classic' ||
      (profile?.playerId && profile.owned.includes(t.id) && profile.visible.includes(t.id)));
    const reset = member !== profile?.playerId || preferred !== profile?.default;
    if (reset || themes.length !== allowed.length || themes.some((t, i) => t !== allowed[i])) {
      themes = allowed;
      member = profile?.playerId;
      preferred = profile?.default;
      apply(reset || !themes.includes(current) ? preferred : current.id);
      updateWheel?.(themes);
    }
  }

  function select(theme) {
    if (theme === current || !themes.includes(theme)) return;
    apply(theme.id);
    if (button && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      button.classList.add('is-changing');
    }
  }

  apply('classic');
  try {
    if (localStorage.getItem('tiga:tide-folded:v1') === '1') root.dataset.tideFolded = '1';
  } catch { /* Device storage is optional. */ }
  window.addEventListener('storage', event => {
    if (event.key === 'tiga:tide-folded:v1' || event.key === null) {
      if (event.newValue === '1') root.dataset.tideFolded = '1';
      else delete root.dataset.tideFolded;
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('theme-toggle');
    apply(current.id);
    const openShop = () => window.ThemeShop?.open();
    const toggle = () => member && (themes.length === 1 ? openShop() : select(next()));
    if (typeof bindThemeWheel === 'function') {
      updateWheel = bindThemeWheel(button, themes, () => current, select, toggle, openShop);
    } else if (typeof bindTap === 'function') bindTap(button, toggle);
    else button.addEventListener('click', toggle);
    function stopEffect(event) {
      if (event.animationName === 'tiga-sparkle') button.classList.remove('is-changing');
    }
    button.addEventListener('animationend', stopEffect);
    button.addEventListener('animationcancel', stopEffect);
  });
  return {catalog, sync, select, current: () => current.id};
})();
