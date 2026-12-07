'use strict';
// ---------- DOM UI helpers: modals, toasts, shared panels ----------
const UI = {
  root: null, modals: [],
  init() { this.root = document.getElementById('ui'); this.toastBox = document.getElementById('toasts'); },
  clear() { this.root.innerHTML = ''; this.closeAll(); },
  modalOpen() { return this.modals.length > 0; },
  modal(opt) {
    const back = U.el('div', 'modal-back');
    const box = U.el('div', 'modal panel' + (opt.wide ? ' wide' : '') + (opt.cls ? ' ' + opt.cls : ''));
    if (opt.title) box.appendChild(U.el('div', 'modal-title', opt.title));
    const body = U.el('div', 'modal-body');
    if (typeof opt.body === 'string') body.innerHTML = opt.body; else if (opt.body) body.appendChild(opt.body);
    box.appendChild(body);
    const m = { el: box, back, body, onClose: opt.onClose, dismissable: opt.dismissable !== false };
    if (opt.buttons && opt.buttons.length) {
      const bar = U.el('div', 'modal-buttons');
      for (const b of opt.buttons) {
        const btn = U.el('button', 'btn ' + (b.cls || ''), b.label);
        if (b.disabled) btn.disabled = true;
        btn.onclick = () => { Sound.play('click'); if (b.close !== false) this.close(m); if (b.onClick) b.onClick(); };
        bar.appendChild(btn);
        if (b.key) m.key = m.key || {}, m.key[b.key] = btn;
      }
      box.appendChild(bar);
      m.bar = bar;
    }
    if (opt.closeX !== false && m.dismissable) {
      const x = U.el('button', 'modal-x', '✕');
      x.onclick = () => { Sound.play('click'); this.close(m); };
      box.appendChild(x);
    }
    back.appendChild(box);
    back.addEventListener('pointerdown', e => { if (e.target === back && m.dismissable) this.close(m); });
    document.body.appendChild(back);
    this.modals.push(m);
    requestAnimationFrame(() => back.classList.add('show'));
    return m;
  },
  close(m) {
    if (!m) m = this.modals[this.modals.length - 1];
    if (!m) return;
    const i = this.modals.indexOf(m); if (i < 0) return;
    this.modals.splice(i, 1);
    m.back.remove();
    if (m.onClose) m.onClose();
  },
  closeAll() { while (this.modals.length) { const m = this.modals.pop(); m.back.remove(); } },
  escape() {
    const m = this.modals[this.modals.length - 1];
    if (m && m.dismissable) { this.close(m); return true; }
    return false;
  },
  confirm(title, text, yes, onYes, no) {
    return this.modal({ title, body: `<p>${text}</p>`, buttons: [{ label: no || 'Cancel', cls: 'ghost' }, { label: yes, cls: 'primary', onClick: onYes }] });
  },
  toast(msg, color) {
    const t = U.el('div', 'toast', msg);
    if (color) t.style.borderColor = color;
    this.toastBox.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2700);
    while (this.toastBox.children.length > 4) this.toastBox.firstChild.remove();
  },
  // ---------- shared fragments ----------
  hpBar(cur, max, cls) {
    const p = max > 0 ? U.clamp(cur / max, 0, 1) : 0;
    const col = p > 0.5 ? '#5fd16a' : p > 0.25 ? '#e8c050' : '#e0473d';
    return `<div class="bar ${cls || ''}"><div style="width:${(p * 100).toFixed(1)}%;background:${col}"></div></div>`;
  },
  portrait(u, scale) {
    const px = { 2: 30, 3: 44, 4: 60, 5: 84, 6: 128 }[scale || 3] || 44;
    return Art.portraitHtml(Art.heroKey(u), px);
  },
  itemHtml(it, extra) {
    const R = RARITY[it.rarity];
    return `<div class="item-row">${Icons.item(it, 32)}<div class="item-text"><div class="item-name" style="color:${R.color}">${U.esc(Items.title(it))}${it.found ? ' <span class="tag new">found</span>' : ''}</div>
      <div class="item-stats">${Items.statLine(it)}</div>${extra || ''}</div></div>`;
  },
  statTable(u, blessings) {
    const s = Units.stats(u, blessings);
    const row = (k, v) => `<div class="st"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="stat-grid">${row('HP', (u.ko ? 0 : Math.round(u.hp)) + '/' + s.maxhp)}${row('ATK', s.atk)}${row('MAG', s.mag)}${row('DEF', s.def)}${row('SPD', s.spd)}${row('CRIT', s.crit + '%')}</div>`;
  },
  // Equipment / unit detail modal. source: array the swap items come from/return to.
  unitSheet(u, opt) {
    opt = opt || {};
    const wrap = U.el('div', 'unit-sheet');
    let slot = 'weapon';
    const render = () => {
      const C = CLASSES[u.cls];
      const need = Units.xpNeed(u.level);
      wrap.innerHTML = `
        <div class="us-left">
          <div class="us-portrait">${this.portrait(u, 6)}</div>
          <div class="us-name">${U.esc(u.name)}</div>
          <div class="us-class" style="color:${C.color}">Lv ${u.level} ${C.name} · <span class="stars">${Units.stars(u)}</span></div>
          <div class="xpbar"><div style="width:${(u.xp / need * 100).toFixed(1)}%"></div></div>
          <div class="dim small">XP ${Math.floor(u.xp)} / ${need}</div>
          ${this.statTable(u, opt.blessings)}
          <div class="skill-box"><b>Skill · ${C.skill.name}</b><br>${C.skill.desc}</div>
          <div class="skill-box"><b>Passive · ${C.passive.name}</b><br>${C.passive.desc}</div>
          <div class="us-actions"></div>
        </div>
        <div class="us-right">
          <div class="slot-tabs"></div>
          <div class="equipped"></div>
          <div class="cand-title dim small">${opt.sourceName || 'Vault'} — click an item to equip</div>
          <div class="cand-list"></div>
        </div>`;
      const tabs = wrap.querySelector('.slot-tabs');
      for (const sl of ['weapon', 'armor', 'charm']) {
        const it = u.equip[sl];
        const b = U.el('button', 'slot-tab' + (sl === slot ? ' on' : ''), `${it ? Icons.item(it, 28) : '<span class="slot-empty-ic"></span>'}<div><span class="dim">${sl.toUpperCase()}</span><br>${it ? `<span style="color:${RARITY[it.rarity].color}">${U.esc(Items.title(it))}</span>` : '<span class="dim">— empty —</span>'}</div>`);
        b.onclick = () => { Sound.play('click'); slot = sl; render(); };
        tabs.appendChild(b);
      }
      const cur = u.equip[slot];
      const eq = wrap.querySelector('.equipped');
      if (cur) {
        eq.innerHTML = `<div class="item-card equipped-card">${this.itemHtml(cur)}</div>`;
        if (opt.source) {
          const ub = U.el('button', 'btn small ghost', 'Unequip');
          ub.onclick = () => { Sound.play('click'); opt.source.push(cur); u.equip[slot] = null; this.clampHp(u); render(); opt.onChange && opt.onChange(); };
          eq.firstChild.appendChild(ub);
        }
      } else eq.innerHTML = '<div class="item-card empty dim">Nothing equipped</div>';
      const list = wrap.querySelector('.cand-list');
      const cands = (opt.source || []).filter(it => it.slot === slot).sort((a, b) => Items.score(b) - Items.score(a));
      if (!opt.source) list.innerHTML = '<div class="dim small">Equipment can be changed in the guild or with items found on a dive.</div>';
      else if (!cands.length) list.innerHTML = `<div class="dim small">No ${slot}s available.</div>`;
      for (const it of cands) {
        const diff = this.diffLine(cur, it);
        const card = U.el('div', 'item-card clickable', this.itemHtml(it, `<div class="diff">${diff}</div>`));
        card.onclick = () => {
          Sound.play('buy');
          const i = opt.source.indexOf(it); opt.source.splice(i, 1);
          if (cur) opt.source.push(cur);
          u.equip[slot] = it; this.clampHp(u, cur);
          render(); opt.onChange && opt.onChange();
        };
        list.appendChild(card);
      }
      const acts = wrap.querySelector('.us-actions');
      if (opt.actions) for (const a of opt.actions(u, render)) acts.appendChild(a);
    };
    render();
    return wrap;
  },
  clampHp(u) {
    const mx = Units.stats(u, G && G.dive ? G.dive.blessings : null).maxhp;
    if (u.hp > mx) u.hp = mx;
    if (G && !G.dive && !u.ko) u.hp = mx; // at the guild everyone is rested
  },
  diffLine(cur, it) {
    const out = [];
    for (const k of STAT_ORDER) {
      const a = Items.eff(it), b = cur ? Items.eff(cur) : {};
      const d = (a[k] || 0) - (b[k] || 0);
      if (!d) continue;
      out.push(`<span class="${d > 0 ? 'up' : 'down'}">${STAT_NAMES[k]} ${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>`);
    }
    return out.join(' ') || '<span class="dim">no change</span>';
  },
  settingsModal(extraButtons) {
    const body = U.el('div', 'settings');
    const mk = (label, get, set) => {
      const row = U.el('label', 'toggle-row', `<span>${label}</span>`);
      const cb = U.el('input'); cb.type = 'checkbox'; cb.checked = get();
      cb.onchange = () => { set(cb.checked); saveSettings(); };
      row.appendChild(cb); body.appendChild(row);
    };
    mk('Music', () => Sound.musicOn, v => Sound.setMusic(v));
    mk('Sound effects', () => Sound.sfxOn, v => Sound.setSfx(v));
    mk('Auto-cast skills in battle', () => Settings.autoSkill, v => Settings.autoSkill = v);
    const sp = U.el('div', 'toggle-row', '<span>Battle speed</span>');
    const sel = U.el('select');
    for (const v of [1, 2, 4]) { const o = U.el('option', null, v + 'x'); o.value = v; if (Settings.speed === v) o.selected = true; sel.appendChild(o); }
    sel.onchange = () => { Settings.speed = +sel.value; saveSettings(); };
    sp.appendChild(sel); body.appendChild(sp);
    body.appendChild(U.el('div', 'dim small', 'Keys: WASD / arrows move · B bag · P party · M map · Esc menu'));
    return this.modal({ title: 'Settings', body, buttons: (extraButtons || []).concat([{ label: 'Close', cls: 'primary' }]) });
  },
};

const Settings = { autoSkill: false, speed: 1 };
function saveSettings() {
  try { localStorage.setItem('deepfall_settings', JSON.stringify({ a: Settings.autoSkill, s: Settings.speed, m: Sound.musicOn, x: Sound.sfxOn })); } catch (e) { }
}
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('deepfall_settings') || 'null');
    if (s) { Settings.autoSkill = !!s.a; Settings.speed = s.s || 1; Sound.musicOn = s.m !== false; Sound.sfxOn = s.x !== false; }
  } catch (e) { }
}
