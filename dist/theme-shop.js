'use strict';

window.ThemeShop = (() => {
  const themes = window.TigaThemes;
  const byId = id => document.getElementById(id);
  const dialog = byId('theme-shop');
  const wallet = byId('shop-wallet');
  const items = byId('shop-items');
  const feedback = byId('shop-feedback');
  const illustrations = {
    christmas: 'Merry<br>Christmas',
    night: 'NIGHT<br>DRAGON',
    chiikawa: 'ちいかわ',
    dune: 'DUNE',
    tide: 'Dream Tide'
  };
  const coin = '<svg class="shop-coin" aria-hidden="true" viewBox="0 0 24 24" width="19" height="19"><circle cx="12" cy="12" r="10.5" fill="#ffca5d" stroke="#bb7018"/><path fill="#9e5115" d="m12 4 2.7 5.3L20 12l-5.3 2.7L12 20l-2.7-5.3L4 12l5.3-2.7z"/></svg>';
  const star = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="m12 2 3.1 6.5 7.1 1-5.1 5 1.2 7-6.3-3.4-6.3 3.4 1.2-7-5.1-5 7.1-1z"/></svg>';
  let deps, playerId, profile, pending, confirmId, version = 0, tab = 'browse', owner = '';

  function sync(member, next, requestVersion) {
    const id = member?.id || null;
    const name = member ? '#' + member.number + ' ' + member.name : '';
    if (id !== playerId || requestVersion === undefined) {
      playerId = id;
      pending = confirmId = null;
      tab = 'browse';
      version++;
    } else if (pending || requestVersion !== version) {
      return; // A poll that started before a purchase must not undo it.
    }
    const updated = playerId && next?.playerId === playerId ? next : null;
    if (owner === name && JSON.stringify(profile) === JSON.stringify(updated)) return;
    owner = name;
    profile = updated;
    confirmId = null;
    themes.sync(profile);
    byId('team-theme-shop').hidden = !profile;
    byId('theme-shop-open').hidden = !profile;
    if (!profile) {
      if (dialog.open) dialog.close();
      wallet.textContent = items.textContent = byId('shop-summary').textContent = '';
      message();
      return;
    }
    if (dialog.open) render();
  }

  function offer(theme) {
    const {id, label} = theme;
    const cost = profile?.cost;
    let controls;
    if (profile?.owned.includes(id)) {
      const active = themes.current() === id;
      const visible = profile.visible.includes(id);
      controls = `<span class="shop-owned">已拥有</span>
        <button data-shop="${visible ? 'use' : 'show'}" ${active ? 'disabled' : ''}>${active ? '使用中' : visible ? '使用' : '加入圆盘'}</button>`;
    } else if (confirmId === id) {
      controls = `<button data-shop="cancel">取消</button>
        <button data-shop="redeem" class="shop-buy" aria-label="确认花费 ${cost} 点兑换${label}">确认 · ${cost} 点</button>`;
    } else {
      const short = playerId && cost > profile?.balance ? cost - profile.balance : 0;
      controls = `<span class="shop-price">${cost ? coin + cost + ' 点' : '—'}</span>`;
      if (playerId) {
        controls += `<button class="shop-buy" data-shop="confirm" ${!cost || short ? 'disabled' : ''}>${short ? '还差 ' + short + ' 点' : '兑换'}</button>`;
      }
    }
    return `<article class="shop-card" data-theme-id="${id}" aria-label="${label}">
      <div class="shop-art" aria-hidden="true"><span>${illustrations[id]}</span></div>
      <div class="shop-info"><h3>${label}</h3><div class="shop-actions">${controls}</div></div>
    </article>`;
  }

  function setting({id, label}) {
    const active = id === themes.current();
    const visible = id === 'classic' || profile.visible.includes(id);
    const preferred = id === (profile?.default || 'classic');
    const lock = id === 'classic' || preferred;
    return `<article class="shop-row" data-theme-id="${id}">
      <div class="shop-mini" aria-hidden="true"></div>
      <div><h3>${label}</h3><small>${active ? '使用中' : !visible ? '未加入圆盘' : id === 'classic' ? '常驻圆盘' : '已加入圆盘'}</small></div>
      <button data-shop="default" aria-pressed="${preferred}" aria-label="将${label}设为登录默认主题"
        ${preferred ? 'disabled' : ''}>${star}${preferred ? '默认主题' : '设为默认'}</button>
      <button data-shop="${visible ? 'hide' : 'show'}" role="switch" aria-checked="${visible}"
        aria-label="在圆盘显示${label}" ${lock ? 'disabled title="经典与默认主题常驻圆盘"' : ''}><span></span></button>
    </article>`;
  }

  function message(text = '') {
    feedback.textContent = text;
    feedback.hidden = !text;
  }

  function render() {
    const managing = tab === 'manage';
    const owned = themes.catalog.filter(t => t.id === 'classic' || profile?.owned.includes(t.id));
    const focused = document.activeElement;
    const row = focused?.closest('[data-theme-id]')?.dataset.themeId;
    const action = focused?.dataset.shop;
    wallet.innerHTML = `${coin}可用 <b>${profile.balance}</b> 点`;
    for (const el of dialog.querySelectorAll('.shop-tabs button')) {
      el.setAttribute('aria-pressed', String(tab === el.dataset.shop));
    }
    byId('shop-count').textContent = profile?.visible.length || 1;
    byId('shop-hint').textContent = managing
      ? '登录时自动使用默认主题。经典飞盘和默认主题常驻圆盘。'
      : '训练出勤 1 次得 1 点，兑换后永久拥有。';
    items.className = managing ? 'shop-settings' : 'shop-grid';
    items.innerHTML = managing ? owned.map(setting).join('') : themes.catalog.slice(1).map(offer).join('');
    byId('shop-summary').textContent = managing
      ? '短按 Logo 切换主题，长按打开圆盘。移出后可免费加回。'
      : `${owner}　·　出勤 ${profile.earned} 次　·　已使用 ${profile.spent} 点`;
    message();
    if (pending) {
      items.querySelectorAll('button').forEach(b => b.disabled = true);
      message('正在保存…');
    } else if (row) {
      const card = items.querySelector(`[data-theme-id="${row}"]`);
      const target = card?.querySelector(`[data-shop="${action}"]:enabled`) || card?.querySelector('button:enabled');
      target?.focus({preventScroll: true});
    }
  }

  async function change(action, theme) {
    const request = {action, theme: theme.id, playerId};
    pending = request;
    render();
    try {
      const result = await deps.api('stats/themes', {method: 'POST', body: JSON.stringify(request)});
      if (pending !== request) return;
      pending = confirmId = null;
      version++;
      profile = result;
      themes.sync(profile);
      if (dialog.open) render();
      if (action === 'redeem') message(theme.label + '已加入圆盘，点击「使用」即可切换。');
      if (action === 'default') message('登录时将自动使用' + theme.label + '主题。');
      try { localStorage.setItem('tiga:themes-changed', String(Date.now())); } catch {}
    } catch (error) {
      if (pending !== request) return;
      pending = confirmId = null;
      version++;
      render();
      message(error.message);
      await deps.refresh(true);
    }
  }

  function open(initialTab = 'browse') {
    if (!deps || !playerId || !profile || dialog.open) return;
    tab = initialTab;
    confirmId = null;
    render();
    dialog.showModal();
    dialog.querySelector('.shop-scroll').scrollTop = 0;
    deps.refresh();
  }

  function init(options) {
    deps = options;
    byId('team-theme-shop').onclick = () => open('manage');
    dialog.addEventListener('click', event => {
      const button = event.target.closest('button[data-shop]');
      if (!button || button.disabled) return;
      const action = button.dataset.shop;
      if (action === 'close') return dialog.close();
      if (action === 'browse' || action === 'manage') {
        tab = action;
        confirmId = null;
        render();
        dialog.querySelector('.shop-scroll').scrollTop = 0;
        return;
      }
      const id = button.closest('[data-theme-id]').dataset.themeId;
      const theme = themes.catalog.find(t => t.id === id);
      if (!theme || !playerId || !profile || pending) return;
      if (action === 'use') {
        themes.select(theme);
        dialog.close();
      } else if (action === 'confirm' || action === 'cancel') {
        confirmId = action === 'confirm' ? id : null;
        render();
      } else {
        change(action, theme);
      }
    });
  }

  return {init, sync, open, get version() { return version; }};
})();
