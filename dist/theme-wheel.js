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
  const circle = 2 * Math.PI;
  const wrap = i => (i % themes.length + themes.length) % themes.length;
  const targets = [];
  let slots, step, origin, orbit;
  let position = 0, active = -1, gesture, timer, animation, returnTo;

  // Keep the hit targets and the rendered icons on exactly the same orbit.
  // Above eight themes, the next item enters at the top as the dial turns.
  const options = Array.from({length: 8}, (_, slot) => {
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
    const first = themes.length > slots ? Math.round(value) : 0;
    options.forEach((item, slot) => {
      item.hidden = slot >= slots;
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
      const angle = origin + (first + slot - value) * step;
      const x = orbit * Math.cos(angle), y = orbit * Math.sin(angle);
      targets.push({index:i, x, y});
      item.style.left = (50 + 100 * x) + '%';
      item.style.top = (50 + 100 * y) + '%';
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
    if (i < 0 && themes.length > slots) caption.textContent = '旋转查看更多';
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

  // Bounds include the phone safe areas. Use the actual logo, not the window
  // edge, and re-anchor without dismissing the menu on resize or rotation.
  function place() {
    if (picker.hidden) return;
    const area = bounds.getBoundingClientRect();
    const anchor = logo.getBoundingClientRect();
    const phone = area.width < 580;
    const size = Math.min(area.width, area.height, slots === 1 ? 260 : phone ? 320 : 352);
    const x = phone ? area.width / 2 : anchor.left + anchor.width / 2 - area.left;
    const header = logo.closest('.topbar')?.getBoundingClientRect();
    const y = (header?.bottom ?? anchor.bottom) + 10 - area.top;
    dial.style.setProperty('--size', size + 'px');
    dial.style.left = Math.max(0, Math.min(x - size / 2, area.width - size)) + 'px';
    dial.style.top = Math.max(0, Math.min(y, area.height - size)) + 'px';
    dial.classList.toggle('compact', size < 280);
  }

  function open(keyboard = false, trigger = logo) {
    if (logo.disabled || !picker.hidden) return;
    returnTo = trigger;
    picker.hidden = false;
    place();
    const index = themes.indexOf(current());
    layout(themes.length > slots ? index : 0);
    highlight(keyboard ? index : -1);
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
    const rect = wheel.getBoundingClientRect();
    const dx = (event.clientX - rect.left) / rect.width - .5;
    const dy = (event.clientY - rect.top) / rect.height - .5;
    const angle = Math.atan2(dy, dx);
    const radius = Math.hypot(dx, dy);
    // Leave gaps between options neutral: releasing away from an icon cancels.
    const hit = targets.find(t => Math.hypot(dx - t.x, dy - t.y) <= .13);
    return {angle, radius, index: radius <= .5 && hit ? hit.index : -1};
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
      if (point.radius >= .22) gesture.angle = point.angle;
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
    if (slots > 1 && gesture.angle != null && point.radius >= .22) {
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
  shortcut.addEventListener('click', () => open(true, document.getElementById('workspace-toggle')));
  picker.addEventListener('click', event => {
    if (!dial.contains(event.target)) finish();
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
  window.addEventListener('resize', place);
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(place);
    observer.observe(logo);
    observer.observe(bounds);
  }
  function update(available) {
    finish();
    themes = available;
    slots = Math.min(options.length, themes.length);
    step = circle / slots;
    origin = slots === 2 ? Math.PI : -Math.PI / 2;
    orbit = slots === 1 ? .245 : .35;
    dial.classList.toggle('single', slots === 1);
    layout(0);
    highlight(-1);
  }
  update(themes);
  return update;
}
