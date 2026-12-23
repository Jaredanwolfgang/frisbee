// Apply the local preference before the body paints. This script stays outside
// the app bundle so changing the stationery never restarts a play or a video.
(function () {
  'use strict';
  const key = 'tiga:theme:v1';
  const root = document.documentElement;
  const color = document.querySelector('meta[name="theme-color"]');
  const themes = [
    {id: 'classic', label: '经典', color: color.content},
    {id: 'christmas', label: '圣诞', color: '#11483e'},
    {id: 'night', label: '夜龙', color: '#0a1012'},
    {id: 'chiikawa', label: 'Chiikawa 晴空', short: '晴空', color: '#cceaff'},
    {id: 'dune', label: '沙丘', color: '#100f0d'},
    {id: 'tide', label: '梦幻海', color: '#644f9f'}
  ];
  let button, current = themes[0];

  function next(theme) {
    return themes[(themes.indexOf(theme) + 1) % themes.length];
  }

  function apply(id) {
    current = themes.find(item => item.id === id) || themes[0];
    if (current.id === 'classic') delete root.dataset.theme;
    else root.dataset.theme = current.id;
    color.content = current.color;
    if (button) {
      button.title = '切换到' + next(current).label + '主题，长按或按 ↓ 选择主题';
      button.setAttribute('aria-label', 'Tiga ' + current.label + '主题，' + button.title);
    }
  }

  function select(theme) {
    if (theme === current) return;
    apply(theme.id);
    try { localStorage.setItem(key, theme.id); }
    catch { /* Storage may be disabled. Keep the choice for this page. */ }
    if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      button.classList.add('is-changing');
    }
  }

  try { apply(localStorage.getItem(key)); }
  catch { /* Use the default theme. */ }
  // Restore the compact header before the first paint, even on a slow connection.
  try {
    if (localStorage.getItem('tiga:tide-folded:v1') === '1') root.dataset.tideFolded = '1';
  } catch { /* Storage may be disabled. */ }

  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('theme-toggle');
    apply(root.dataset.theme);
    const toggle = () => select(next(current));
    if (typeof bindThemeWheel === 'function') bindThemeWheel(button, themes, () => current, select, toggle);
    else if (typeof bindTap === 'function') bindTap(button, toggle);
    else button.addEventListener('click', toggle);
    function stopEffect(event) {
      if (event.animationName === 'tiga-sparkle') button.classList.remove('is-changing');
    }
    button.addEventListener('animationend', stopEffect);
    button.addEventListener('animationcancel', stopEffect);
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
    if (event.key === 'tiga:tide-folded:v1' || event.key === null) {
      if (event.newValue === '1') root.dataset.tideFolded = '1';
      else delete root.dataset.tideFolded;
    }
  });
})();
