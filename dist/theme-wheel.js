'use strict';

function bindThemeWheel(logo, themes, current, select, toggle, openShop) {
  const picker = document.getElementById('theme-picker');
  const bounds = picker.querySelector('.theme-bounds');
  const dial = picker.querySelector('.theme-dial');
  const wheel = document.getElementById('theme-wheel');
  const caption = dial.querySelector('.theme-hub small');
  const name = dial.querySelector('.theme-hub strong');
  const shop = document.getElementById('theme-shop-open');
  const shortcut = document.getElementById('theme-menu-open');
  const header = logo.closest('.topbar');
  const switcher = document.getElementById('workspace-toggle');
  const wrap = i => (i % themes.length + themes.length) % themes.length;
  const targets = [];
  let slots, step, origin, orbit, centerX, centerY, pivot;
  let position = 0, active = -1, gesture, timer, animation, returnTo;

  // One spare button enters as the first theme slides off the arc.
  const options = Array.from({length: 7}, (_, slot) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.id = 'theme-slot-' + slot;
    item.className = 'theme-option';
    item.tabIndex = -1;
    item.setAttribute('role', 'menuitemradio');
    item.append(document.createElement('span'), document.createElement('b'));
    item.addEventListener('click', event => {
      if (!picker.hidden && (!event.detail || !window.PointerEvent)) finish(Number(item.dataset.index));
    });
    wheel.append(item);
    return item;
  });

  function layout(value) {
    position = value;
    targets.length = 0;
    const first = Math.floor(value);
    options.forEach((item, slot) => {
      const offset = first + slot - value;
      item.hidden = offset <= -1 || offset >= slots;
      if (item.hidden) return;
      const i = wrap(first + slot);
      const theme = themes[i];
      item.dataset.index = i;
      if (item.dataset.icon !== theme.id) {
        item.dataset.icon = theme.id;
        item.firstChild.style.backgroundColor = theme.color;
        item.firstChild.textContent = (theme.short || theme.label).slice(0, 1);
        item.lastChild.textContent = theme.short || theme.label;
        item.setAttribute('aria-label', theme.label);
      }
      item.setAttribute('aria-checked', String(theme === current()));
      const angle = origin + offset * step;
      const x = orbit * Math.cos(angle), y = orbit * Math.sin(angle);
      const opacity = Math.min(1, offset + 1, slots - offset);
      if (opacity >= .5) targets.push({index:i, x, y});
      item.style.opacity = opacity;
      item.style.left = (pivot + x) + 'px';
      item.style.top = y + 'px';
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
    if (themes.length > slots && theme === current()) caption.textContent = '沿弧滑动查看更多';
    else if (i < 0 && slots > 1) caption.textContent = '点选或旋转';
    else caption.textContent = theme === current() ? '当前主题' : gesture ? '松开切换' : '选择主题';
  }

  function stopSpin() {
    cancelAnimationFrame(animation);
    animation = 0;
    wheel.classList.remove('turning');
  }

  function spin(target) {
    stopSpin();
    highlight(-1);
    const start = position, at = performance.now();
    if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      layout(target);
      return;
    }
    wheel.classList.add('turning');
    function frame(now) {
      const t = Math.max(0, Math.min(1, (now - at) / 180));
      layout(target + (start - target) * (1 - t) ** 3);
      if (t < 1) animation = requestAnimationFrame(frame);
      else stopSpin();
    }
    animation = requestAnimationFrame(frame);
  }

  // The real masthead logo is the pivot. Only the part of the dial below
  // the masthead is painted, so neither the logo nor its artwork moves.
  function place(reset = false) {
    if (picker.hidden) return;
    const anchor = logo.getBoundingClientRect();
    centerX = anchor.left + anchor.width / 2;
    centerY = anchor.top + anchor.height / 2;
    const edge = header.getBoundingClientRect().bottom;
    picker.style.setProperty('--header', edge + 'px');
    const area = bounds.getBoundingClientRect();
    const left = centerX - area.left, right = area.right - centerX;
    // A semicircle needs at least 192px per side to fit six 44px targets.
    const half = area.width > 600 && Math.min(left, right) >= 192;
    const side = half ? 0 : right >= left ? 1 : -1;
    const available = half ? Math.min(left, right) : Math.max(left, right);
    const radius = Math.min(themes.length === 1 ? 206 : 264, available, area.bottom - centerY);
    const compact = radius < 244;
    const lead = Math.min(anchor.width / 2 + 16, Math.min(left, right) + 12);
    pivot = side === 1 ? lead : radius;
    dial.dataset.arc = half ? 'half' : side === 1 ? 'right' : 'left';
    dial.classList.toggle('compact', compact);
    dial.style.setProperty('--radius', radius + 'px');
    dial.style.setProperty('--cx', pivot + 'px');
    dial.style.left = (left - pivot) + 'px';
    dial.style.top = (centerY - edge) + 'px';
    dial.style.width = (radius + (half ? radius : lead)) + 'px';
    const shopX = switcher.getBoundingClientRect().left;
    shop.style.left = Math.max(area.left, Math.min(shopX,area.right - shop.offsetWidth)) + 'px';
    shop.style.top = centerY + 'px';

    // Reserve room at both ends for the complete icon and label. Angles
    // run from left to right, matching the arrow keys on either side.
    orbit = radius - (compact ? 36 : 60);
    dial.style.setProperty('--orbit', orbit + 'px');
    const top = Math.asin(Math.min(1, (edge - centerY + (compact ? 34 : 49)) / orbit));
    const bottom = Math.PI / 2 - .035;
    const start = side === 1 ? bottom : Math.PI - top;
    const end = side === -1 ? Math.PI - bottom : top;
    slots = Math.min(themes.length, half ? 6 : compact ? 3 : 4);
    step = (end - start) / Math.max(1, slots - 1);
    origin = slots === 1 ? (start + end) / 2 : start;
    const i = active < 0 ? themes.indexOf(current()) : active;
    if (reset || wrap(i - Math.round(position)) >= slots) {
      stopSpin();
      position = themes.length > slots ? i : 0;
    }
    layout(position);
    highlight(active);
  }

  function open(keyboard = false, trigger = logo) {
    if (logo.disabled || !picker.hidden) return;
    returnTo = trigger;
    picker.hidden = false;
    active = keyboard ? themes.indexOf(current()) : -1;
    place(true);
    logo.setAttribute('aria-expanded', 'true');
    wheel.focus({preventScroll:true});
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
    stopSpin();
    picker.hidden = true;
    logo.setAttribute('aria-expanded', 'false');
    returnTo.focus({preventScroll:true});
    if (i >= 0) select(themes[i]);
  }

  function polar(event) {
    const dx = event.clientX - centerX;
    const dy = event.clientY - centerY;
    const angle = Math.atan2(dy, dx);
    const radius = Math.hypot(dx, dy) / orbit;
    let index = -1, distance = 40;
    for (const t of targets) {
      const d = Math.hypot(dx - t.x, dy - t.y);
      if (d < distance) { index = t.index; distance = d; }
    }
    return {angle, radius, index};
  }

  function down(event) {
    if (logo.disabled || event.button !== 0 || event.isPrimary === false || gesture) return;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, logo:target === logo};
    if (gesture.logo) {
      logo.classList.add('is-holding');
      timer = setTimeout(() => {
        logo.classList.remove('is-holding');
        open();
      }, 420);
    } else {
      stopSpin();
      const point = polar(event);
      if (point.radius >= .6) gesture.angle = point.angle;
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
    if (slots > 1 && gesture.angle != null && point.radius >= .6) {
      const diff = point.angle - gesture.angle;
      const delta = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (gesture.turning || (distance > 12 && Math.abs(delta) > .1)) {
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
    // pointerup may already have opened or closed the dial. A compatibility
    // click would hit the new backdrop or a card underneath the old dial.
    if (window.PointerEvent) el.addEventListener('touchend', event => {
      if (event.cancelable) event.preventDefault();
    }, {passive:false});
    for (const type of ['pointercancel', 'lostpointercapture']) {
      el.addEventListener(type, event => {
        if (gesture?.id === event.pointerId) finish();
      });
    }
    el.addEventListener('contextmenu', event => {
      event.preventDefault();
      if (el === logo && !gesture) open(true);
    });
  }
  wheel.addEventListener('pointerleave', () => { if (!gesture) highlight(-1); });
  logo.setAttribute('aria-haspopup', 'menu');
  logo.setAttribute('aria-controls', wheel.id);
  logo.setAttribute('aria-expanded', 'false');
  // Physical presses already run on pointerup, even when WebKit omits click.
  logo.addEventListener('click', event => {
    if (!event.detail || !window.PointerEvent) toggle();
  });
  logo.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open(true);
    }
  });
  shortcut.addEventListener('click', () => open(true, switcher));
  picker.addEventListener('click', event => {
    if (event.target === picker) finish();
  });
  shop.addEventListener('click', () => {
    finish();
    openShop?.();
  });
  picker.addEventListener('wheel', event => {
    if (event.ctrlKey) return;
    event.preventDefault();
    if (gesture || animation || slots < 2 || !dial.contains(event.target)) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (delta) spin(Math.round(position) + Math.sign(delta));
  }, {passive:false});
  picker.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      return;
    }
    if (event.key === 'Tab' && !shop.hidden && (event.shiftKey ? event.target === shop : event.target !== shop)) {
      event.preventDefault();
      (event.target === shop ? wheel : shop).focus({preventScroll:true});
      return;
    }
    if (event.key === 'Tab' || event.key === 'Escape') {
      event.preventDefault();
      finish();
      return;
    }
    if (event.target === shop) return;
    const arrows = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1};
    if (arrows[event.key] || event.key === 'Home' || event.key === 'End') {
      stopSpin();
      const first = Math.round(position);
      const base = active < 0 ? themes.indexOf(current()) : active;
      const i = event.key === 'Home' ? 0 : event.key === 'End' ? themes.length-1 : wrap(base + arrows[event.key]);
      layout(wrap(i - first) < slots ? first : i);
      highlight(i);
    } else if (event.key === 'Enter' || event.key === ' ') {
      finish(active);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => finish());
  window.addEventListener('pagehide', () => finish());
  window.addEventListener('hashchange', () => finish());
  window.addEventListener('resize', () => place());
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(() => place());
    observer.observe(logo);
    observer.observe(header);
    observer.observe(bounds);
  }
  function update(available) {
    finish();
    themes = available;
    active = -1;
    for (const item of options) item.hidden = true;
  }
  update(themes);
  return update;
}
