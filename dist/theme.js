// Apply the local preference before the body paints. This script stays outside
// the app bundle so changing the stationery never restarts a play or a video.
(function () {
  'use strict';
  const key = 'tiga:theme:v1';
  const root = document.documentElement;
  const color = document.querySelector('meta[name="theme-color"]');
  const originalColor = color.content;
  let button;

  function apply(christmas) {
    if (christmas) root.dataset.theme = 'christmas';
    else delete root.dataset.theme;
    color.content = christmas ? '#11483e' : originalColor;
    if (button) {
      button.setAttribute('aria-pressed', String(christmas));
      button.title = christmas ? '切换到经典主题' : '切换到圣诞主题';
    }
  }

  function toggle() {
    const christmas = root.dataset.theme !== 'christmas';
    apply(christmas);
    try { localStorage.setItem(key, christmas ? 'christmas' : 'classic'); }
    catch { /* Storage may be disabled. Keep the choice for this page. */ }
    if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      button.classList.add('is-changing');
    }
  }

  try { apply(localStorage.getItem(key) === 'christmas'); }
  catch { /* Use the default theme. */ }

  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('theme-toggle');
    apply(root.dataset.theme === 'christmas');
    if (typeof bindTap === 'function') bindTap(button, toggle);
    else button.addEventListener('click', toggle);
    button.addEventListener('animationend', event => {
      if (event.animationName === 'tiga-sparkle') button.classList.remove('is-changing');
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue === 'christmas');
  });
})();
