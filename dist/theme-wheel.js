'use strict';

// Only a quadrant is visible. The logo owns the first stroke; after releasing
// in place, a second stroke along the rim rotates the available themes.
function bindThemeWheel(logo, themes, current, select, toggle, openShop) {
  const picker = document.getElementById('theme-picker');
  const dial = picker.querySelector('.theme-dial');
  const wheel = document.getElementById('theme-wheel');
  const caption = wheel.querySelector('small');
  const name = wheel.querySelector('strong');
  const shop = document.getElementById('theme-shop-open');
  let slots = Math.min(4, themes.length);
  let step = Math.PI / 2 / slots;
  const wrap = i => (i % themes.length + themes.length) % themes.length;
  let position = 0, active = -1, gesture, timer, animation;

  // One spare slot slides into view while the opposite end slides out.
  const options = Array.from({length: 5}, (_, slot) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.id = 'theme-slot-' + slot;
    item.className = 'theme-option';
    item.tabIndex = -1;
    item.setAttribute('role', 'menuitemradio');
    item.append(document.createElement('span'));
    item.addEventListener('click', event => {
      if (!picker.hidden && (!event.detail || !window.PointerEvent)) finish(Number(item.dataset.index));
    });
    wheel.append(item);
    return item;
  });

  function layout(value) {
    position = value;
    const first = Math.floor(value);
    options.forEach((item, slot) => {
      item.hidden = slot > slots || (slot === slots && value === first);
      if (item.hidden) return;
      const i = wrap(first + slot);
      const theme = themes[i];
      item.dataset.index = i;
      if (item.dataset.icon !== theme.id) {
        item.dataset.icon = theme.id;
        item.style.backgroundColor = theme.color;
        item.firstChild.textContent = (theme.short || theme.label).slice(0, 1);
        item.setAttribute('aria-label', theme.label);
      }
      item.setAttribute('aria-checked', String(theme === current()));
      item.style.setProperty('--angle', (slot + .5 + first - value) * step + 'rad');
    });
  }

  function highlight(i) {
    active = i;
    wheel.removeAttribute('aria-activedescendant');
    for (const item of options) {
      const aimed = !item.hidden && Number(item.dataset.index) === i;
      item.classList.toggle('aimed', aimed);
      if (aimed) wheel.setAttribute('aria-activedescendant', item.id);
    }
    const theme = themes[i] || current();
    name.textContent = theme.short || theme.label;
    if (i < 0 && themes.length > slots) caption.textContent = '沿弧滑动旋转';
    else caption.textContent = theme === current() ? '当前主题' : gesture ? '松开切换' : '选择主题';
  }

  function spin(target) {
    cancelAnimationFrame(animation);
    highlight(-1);
    const start = position, at = performance.now();
    if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      layout(target);
      return;
    }
    function frame(now) {
      const t = Math.max(0, Math.min(1, (now - at) / 180));
      layout(target + (start - target) * (1 - t) ** 3);
      animation = t < 1 ? requestAnimationFrame(frame) : 0;
    }
    animation = requestAnimationFrame(frame);
  }

  function open(keyboard = false) {
    if (logo.disabled) return;
    // On ultrawide screens anchor to the left edge of the workspace.
    dial.style.left = Math.max(0, logo.getBoundingClientRect().left - 40) + 'px';
    picker.hidden = false;
    wheel.style.setProperty('--orbit', wheel.offsetWidth * .785 + 'px');
    const index = themes.indexOf(current());
    layout(themes.length > slots ? index : 0);
    highlight(keyboard ? index : -1);
    logo.setAttribute('aria-expanded', 'true');
    wheel.focus({preventScroll: true});
  }

  function resetGesture() {
    clearTimeout(timer);
    gesture = null;
    logo.classList.remove('is-holding');
    wheel.classList.remove('turning');
  }

  function finish(i = -1) {
    resetGesture();
    if (picker.hidden) return;
    cancelAnimationFrame(animation);
    animation = 0;
    picker.hidden = true;
    logo.setAttribute('aria-expanded', 'false');
    logo.focus({preventScroll: true});
    if (i >= 0) select(themes[i]);
  }

  function polar(event) {
    const rect = wheel.getBoundingClientRect();
    const dx = event.clientX - rect.left, dy = event.clientY - rect.top;
    const radius = Math.hypot(dx, dy) / rect.width;
    const angle = Math.atan2(Math.max(0, dy), Math.max(0, dx));
    const hit = dx >= 0 && dy >= 0 && radius >= .58 && radius <= 1;
    const slot = Math.min(slots - .0001, angle / step);
    return {angle, radius, index: hit ? wrap(Math.floor(position + slot)) : -1};
  }

  function down(event) {
    if (logo.disabled || event.button !== 0 || event.isPrimary === false || gesture) return;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    gesture = {id: event.pointerId, x: event.clientX, y: event.clientY, logo: target === logo};
    if (gesture.logo) {
      logo.classList.add('is-holding');
      timer = setTimeout(() => {
        logo.classList.remove('is-holding');
        open();
      }, 420);
    } else {
      cancelAnimationFrame(animation);
      animation = 0;
      const point = polar(event);
      if (point.index >= 0) gesture.angle = point.angle;
      highlight(point.index);
    }
  }

  function move(event) {
    if (!gesture) {
      if (!animation && !picker.hidden && event.pointerType === 'mouse') highlight(polar(event).index);
      return;
    }
    if (gesture.id !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y);
    if (picker.hidden) {
      if (distance > 12) resetGesture();
      return;
    }
    const point = polar(event);
    if (themes.length > slots && gesture.angle != null && point.radius >= .55) {
      const delta = point.angle - gesture.angle;
      if (gesture.turning || (distance > 10 && Math.abs(delta) > .08)) {
        gesture.turning = true;
        gesture.angle = point.angle;
        wheel.classList.add('turning');
        layout(position - delta / step);
      }
    }
    highlight(gesture.turning ? -1 : point.index);
  }

  function up(event) {
    if (gesture?.id !== event.pointerId) return;
    const {logo: fromLogo, turning, x, y} = gesture;
    const stationary = Math.hypot(event.clientX - x, event.clientY - y) <= 12;
    resetGesture();
    if (picker.hidden) {
      if (fromLogo && stationary) toggle();
    } else if (turning) {
      spin(Math.round(position));
    } else if (!fromLogo || !stationary) {
      finish(polar(event).index);
    }
  }

  for (const el of [logo, wheel]) {
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    for (const type of ['pointercancel', 'lostpointercapture']) {
      el.addEventListener(type, event => {
        if (gesture?.id === event.pointerId) finish();
      });
    }
    el.addEventListener('contextmenu', event => event.preventDefault());
  }
  wheel.addEventListener('pointerleave', () => { if (!gesture) highlight(-1); });
  logo.setAttribute('aria-haspopup', 'menu');
  logo.setAttribute('aria-controls', wheel.id);
  logo.setAttribute('aria-expanded', 'false');
  // Physical presses have already been handled on pointer-up, including on
  // WebKit where the compatibility click can be lost.
  logo.addEventListener('click', event => {
    if (!event.detail || !window.PointerEvent) toggle();
  });
  logo.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open(true);
    }
  });
  picker.addEventListener('click', event => {
    if (event.target === picker || event.target === dial) finish();
  });
  shop.addEventListener('click', () => {
    finish();
    openShop?.();
  });
  picker.addEventListener('wheel', event => {
    if (event.ctrlKey) return;
    event.preventDefault();
    if (gesture || animation || themes.length <= slots) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (delta) spin(position + Math.sign(delta));
  }, {passive: false});
  picker.addEventListener('keydown', event => {
    if (event.key === 'Tab' && (event.target === shop) === event.shiftKey) {
      event.preventDefault();
      (event.shiftKey ? wheel : shop).focus({preventScroll: true});
      return;
    }
    if (event.key === 'Tab' || event.key === 'Escape') {
      if (event.key === 'Escape') event.preventDefault();
      finish();
      return;
    }
    if (event.target === shop) return;
    const arrows = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1};
    if (arrows[event.key]) {
      cancelAnimationFrame(animation);
      animation = 0;
      const first = Math.round(position), delta = arrows[event.key];
      const i = wrap((active < 0 ? first : active) + delta);
      layout(wrap(i - first) >= slots ? first + delta : first);
      highlight(i);
    } else if (event.key === 'Enter' || event.key === ' ') {
      finish(active);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => finish());
  window.addEventListener('resize', () => finish());
  return available => {
    finish();
    themes = available;
    slots = Math.min(4, themes.length);
    step = Math.PI / 2 / slots;
    layout(0);
    highlight(-1);
  };
}
