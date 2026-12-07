'use strict';
// ---------- Guild hub: squad, world map, tavern, training, forge, shop, fame ----------
const gl = n => `<img class="pix uiglyph" src="assets/icons/ui_${n}.png" alt="">`;
const ROSTER_CAP = 10;

const GuildScene = {
  tab: 'roster', sel: null, vaultFilter: 'all',
  enter(arg) {
    arg = arg || {};
    Sound.music('guild');
    if (G.dive) { Game.setScene(Dungeon, { resume: true }); return; }
    Guild.healAll();
    this.sel = null;
    this.embers = [];
    for (let i = 0; i < 40; i++) this.embers.push({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, s: Math.random() * 2 + 1 });
    this.build();
    if (arg.summary) this.showSummary(arg.summary);
    else if (arg.intro) this.showIntro();
    this.checkRankUp();
  },
  exit() { },
  build() {
    UI.root.innerHTML = '';
    const g = U.el('div', 'guild');
    g.innerHTML = `
      <div class="g-top panel">
        <div class="g-title">${gl('crown')} ${U.esc(G.guildName)}</div>
        <div class="g-stats"></div>
        <button class="btn ghost icon g-settings" title="Settings">${gl('menu')}</button>
      </div>
      <div class="g-main">
        <div class="g-left panel">
          <div class="section-title">Squad Formation <span class="dim small">· click two slots to swap</span></div>
          <div class="formation"></div>
          <div class="squad-power"></div>
          <button class="btn primary big travel-btn">${gl('map')} World Map &amp; Dive</button>
          <div class="supplies small"></div>
        </div>
        <div class="g-right panel">
          <div class="tabs"></div>
          <div class="tab-body"></div>
        </div>
      </div>`;
    UI.root.appendChild(g);
    this.el = g;
    g.querySelector('.g-settings').onclick = () => { Sound.play('click'); this.openSettings(); };
    g.querySelector('.travel-btn').onclick = () => { Sound.play('click'); this.openWorldMap(); };
    this.refresh();
  },
  refresh() {
    if (!this.el) return;
    const rank = Guild.rank(), next = Guild.nextRank();
    const pct = next ? (G.fame - rank.fame) / (next.fame - rank.fame) : 1;
    this.el.querySelector('.g-stats').innerHTML = `
      <span class="chip">Day <b>${G.day}</b></span>
      <span class="chip gold">${gl('coin')} <b>${U.fmt(G.gold)}</b></span>
      <span class="chip fame-chip" title="${next ? `${next.fame - G.fame} fame to ${next.name}: ${next.perk}` : 'Maximum rank'}"><span style="color:${rank.color}">★ ${rank.name}</span>
        <span class="fame-bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></span><b>${G.fame}</b>${next ? `<span class="dim">/${next.fame}</span>` : ''}</span>`;
    this.renderFormation();
    const party = Guild.partyUnits().filter(Boolean);
    const pw = party.reduce((s, u) => s + Units.power(u), 0);
    this.el.querySelector('.squad-power').innerHTML = `<span class="chip">Squad <b>${party.length}/${Guild.rank().slots}</b></span><span class="chip">Avg Lv <b>${Guild.squadLevel()}</b></span><span class="chip">Power <b>${pw}</b></span>`;
    this.el.querySelector('.supplies').innerHTML = CONSUMABLE_IDS.map(id => `<span class="sup" title="${CONSUMABLES[id].name}: ${CONSUMABLES[id].desc}">${Icons.html(id, 22)}×${G.bag[id] || 0}</span>`).join('');
    this.renderTabs();
    Guild.save();
  },
  // ---------- formation (front row 0-2, back row 3-5) ----------
  renderFormation() {
    const f = this.el.querySelector('.formation');
    f.innerHTML = `<div class="frow"><div class="frow-label">Back row</div><div class="fslots" data-r="back"></div></div><div class="frow"><div class="frow-label">Front row</div><div class="fslots" data-r="front"></div></div><div class="formation-hint dim small">Enemies ➜</div>`;
    const open = Guild.openSlots();
    const slotEl = i => {
      if (!open.includes(i)) {
        const need = FAME_RANKS.find(r => r.slots >= (i === 2 ? 5 : 6));
        return U.el('div', 'fslot locked', `<div class="flock">🔒</div><div class="dim small">${need ? need.name : ''}</div>`);
      }
      const u = G.party[i] != null ? Guild.unit(G.party[i]) : null;
      const d = U.el('div', 'fslot' + (this.sel === i ? ' sel' : '') + (u ? '' : ' empty'));
      if (u) {
        const C = CLASSES[u.cls];
        d.innerHTML = `<div class="fport">${UI.portrait(u, 4)}</div><div class="fname">${U.esc(u.name)}</div><div class="fclass" style="color:${C.color}">Lv${u.level} ${C.name}</div><button class="fx-btn" title="Remove from squad">✕</button>`;
        d.querySelector('.fx-btn').onclick = ev => { ev.stopPropagation(); Sound.play('click'); G.party[i] = null; this.sel = null; this.refresh(); };
      } else d.innerHTML = `<div class="fempty">+</div><div class="dim small">${i < 3 ? 'Front' : 'Back'}</div>`;
      d.onclick = () => {
        Sound.play('click');
        if (this.sel == null) this.sel = i;
        else if (this.sel === i) this.sel = null;
        else { const a = G.party[this.sel]; G.party[this.sel] = G.party[i]; G.party[i] = a; this.sel = null; }
        this.refresh();
      };
      return d;
    };
    const back = f.querySelector('[data-r=back]'), front = f.querySelector('[data-r=front]');
    for (const i of [3, 4, 5]) back.appendChild(slotEl(i));
    for (const i of [0, 1, 2]) front.appendChild(slotEl(i));
  },
  freeSlotFor(u) {
    const open = Guild.openSlots();
    const order = CLASSES[u.cls].row === 'front' ? [0, 1, 2, 3, 4, 5] : [3, 4, 5, 0, 1, 2];
    return order.find(i => open.includes(i) && G.party[i] == null);
  },
  // ---------- world map ----------
  openWorldMap() {
    const wrap = U.el('div', 'worldmap');
    wrap.innerHTML = `<div class="wm-canvas"><svg class="wm-paths" viewBox="0 0 100 100" preserveAspectRatio="none"></svg></div><div class="wm-side"></div>`;
    const cv = wrap.querySelector('.wm-canvas'), svg = wrap.querySelector('.wm-paths'), side = wrap.querySelector('.wm-side');
    let sel = DUNGEON_BY_ID[G.lastDungeon] || DUNGEONS[0];
    if (!Guild.dungeonUnlocked(sel)) sel = DUNGEONS[0];
    let m;
    const draw = () => {
      cv.querySelectorAll('.wm-node').forEach(n => n.remove());
      svg.innerHTML = '';
      for (let i = 0; i < DUNGEONS.length - 1; i++) {
        const a = DUNGEONS[i].map, b = DUNGEONS[i + 1].map;
        const open = Guild.dungeonUnlocked(DUNGEONS[i + 1]);
        svg.innerHTML += `<path d="M${a[0] * 100} ${a[1] * 100} Q ${(a[0] + b[0]) * 50} ${Math.min(a[1], b[1]) * 100 - 8} ${b[0] * 100} ${b[1] * 100}" stroke="${open ? '#f0c64e' : '#5a4a6a'}" stroke-width="0.6" stroke-dasharray="1.4 1.2" fill="none"/>`;
      }
      for (const d of DUNGEONS) {
        const open = Guild.dungeonUnlocked(d), prog = G.dungeons[d.id];
        const n = U.el('button', 'wm-node' + (open ? '' : ' locked') + (d === sel ? ' sel' : '') + (prog.cleared ? ' cleared' : ''));
        n.style.left = (d.map[0] * 100) + '%'; n.style.top = (d.map[1] * 100) + '%';
        n.innerHTML = `<div class="wm-icon" style="background-image:url(${Art.bg(THEMES[d.theme].bg) ? 'assets/bg/' + THEMES[d.theme].bg + '.png' : ''})">${Art.portraitHtml(MONSTERS[d.boss].art, 52)}${prog.cleared ? '<span class="wm-crown">♛</span>' : ''}${open ? '' : '<span class="wm-lock">🔒</span>'}</div>
          <div class="wm-name">${d.name}</div><div class="wm-lv">Lv ${d.base}–${d.base + d.floors - 1}</div>`;
        n.onclick = () => { Sound.play('click'); sel = d; draw(); };
        cv.appendChild(n);
      }
      // side panel
      const prog = G.dungeons[sel.id], open = Guild.dungeonUnlocked(sel);
      const sq = Guild.squadLevel();
      const diff = sq - sel.base;
      const verdict = diff >= 3 ? ['Comfortable', '#6fdc6a'] : diff >= 0 ? ['Fair fight', '#e8c050'] : diff >= -3 ? ['Risky', '#ff9a5a'] : ['Deadly', '#ff5a5a'];
      const starts = [1]; if (prog.best >= sel.checkpoint) starts.push(sel.checkpoint);
      side.innerHTML = `
        <div class="wm-title">${sel.name}</div>
        <div class="dim small">${sel.blurb}</div>
        <div class="wm-boss">${Art.portraitHtml(MONSTERS[sel.boss].art, 64)}<div><div class="dim small">Boss on floor ${sel.floors}</div><b>${MONSTERS[sel.boss].name}</b></div></div>
        <div class="stat-grid">
          <div class="st"><span>Floors</span><b>${sel.floors}</b></div><div class="st"><span>Monster Lv</span><b>${sel.base}–${sel.base + sel.floors - 1}</b></div>
          <div class="st"><span>Best floor</span><b>${prog.best || '—'}</b></div><div class="st"><span>Cleared</span><b>${prog.clears || 0}×</b></div>
        </div>
        <div class="wm-verdict">Your squad (avg Lv ${sq}): <b style="color:${verdict[1]}">${verdict[0]}</b></div>
        ${open ? `<div class="section-title">Start from</div><div class="wm-starts"></div><button class="btn primary big wm-go">${gl('dive')} Dive</button>` :
          `<p class="warn">Locked: ${sel.unlock && !G.dungeons[sel.unlock].cleared ? `defeat the boss of ${DUNGEON_BY_ID[sel.unlock].name}` : ''}${sel.unlock && !G.dungeons[sel.unlock].cleared && G.fame < sel.fame ? ' and ' : ''}${G.fame < sel.fame ? `reach ${sel.fame} fame (you have ${G.fame})` : ''}.</p>`}`;
      if (open) {
        let start = starts[starts.length - 1];
        const sb = side.querySelector('.wm-starts');
        const drawStarts = () => {
          sb.innerHTML = '';
          for (const f of starts) {
            const b = U.el('button', 'btn small floor-btn' + (f === start ? ' on' : ''), f === 1 ? 'Floor 1' : `Waystone · Floor ${f}`);
            b.onclick = () => { Sound.play('click'); start = f; drawStarts(); };
            sb.appendChild(b);
          }
        };
        drawStarts();
        side.querySelector('.wm-go').onclick = () => {
          Sound.play('click');
          const party = Guild.partyUnits().filter(Boolean);
          if (!party.length) { UI.toast('Add at least one diver to the squad first.'); return; }
          const go = () => { UI.close(m); Dungeon.startDive(sel.id, start); };
          if (!G.bag.scroll) UI.confirm('No Homeward Tonic', 'Without a Homeward Tonic the only way home is a waystone or a total wipe. Dive anyway?', 'Dive anyway', go, 'Go back');
          else if (party.length < Guild.openSlots().length && G.roster.length > party.length) UI.confirm('Empty squad slots', `Only ${party.length} of ${Guild.openSlots().length} slots are filled, but more divers are waiting in the roster. Dive anyway?`, 'Dive anyway', go, 'Go back');
          else go();
        };
      }
    };
    draw();
    m = UI.modal({ title: 'World Map', body: wrap, wide: true, cls: 'wm-modal' });
  },
  // ---------- tabs ----------
  renderTabs() {
    const tabs = this.el.querySelector('.tabs');
    const defs = [['roster', `Roster ${G.roster.length}/${ROSTER_CAP}`], ['tavern', 'Tavern'], ['training', 'Training'], ['forge', 'Forge'], ['shop', 'Shop'], ['fame', 'Fame']];
    tabs.innerHTML = '';
    for (const [id, label] of defs) {
      const b = U.el('button', 'tab' + (this.tab === id ? ' on' : ''), label);
      b.onclick = () => { Sound.play('click'); this.tab = id; this.renderTabs(); };
      tabs.appendChild(b);
    }
    const body = this.el.querySelector('.tab-body');
    const st = body.scrollTop;
    body.innerHTML = '';
    this['tab_' + this.tab](body);
    body.scrollTop = st;
  },
  unitCard(u, extraBtns) {
    const C = CLASSES[u.cls], s = Units.stats(u);
    const card = U.el('div', 'unit-card');
    card.innerHTML = `
      <div class="uc-port">${UI.portrait(u, 3)}</div>
      <div class="uc-info">
        <div><b>${U.esc(u.name)}</b> <span class="stars" title="Talent: stat growth">${Units.stars(u)}</span></div>
        <div class="small" style="color:${C.color}">Lv ${u.level} ${C.name} <span class="dim">· ${C.role}</span></div>
        <div class="statchips"><span>❤ ${s.maxhp}</span><span>⚔ ${s.atk}</span><span>✦ ${s.mag}</span><span>⛨ ${s.def}</span><span>➶ ${s.spd}</span></div>
        <div class="small dim"><span class="eq-icons">${['weapon', 'armor', 'charm'].map(sl => u.equip[sl] ? Icons.item(u.equip[sl], 20) : '<span class="slot-empty-ic small"></span>').join('')}</span> ${u.kills || 0} kills</div>
      </div>
      <div class="uc-btns"></div>`;
    const bb = card.querySelector('.uc-btns');
    for (const b of extraBtns) bb.appendChild(b);
    return card;
  },
  tab_roster(body) {
    body.appendChild(U.el('div', 'tab-intro dim small', 'Your divers. Open one to swap gear or dismiss them. Everyone rests to full health between dives.'));
    const list = U.el('div', 'unit-list');
    for (const u of G.roster.slice().sort((a, b) => b.level - a.level)) {
      const slot = G.party.indexOf(u.id);
      const det = U.el('button', 'btn small', 'Gear & Info');
      det.onclick = () => { Sound.play('click'); this.openUnit(u); };
      let sq;
      if (slot >= 0) { sq = U.el('button', 'btn small ghost', 'In squad ✓'); sq.onclick = () => { Sound.play('click'); G.party[slot] = null; this.refresh(); }; }
      else {
        const free = this.freeSlotFor(u);
        sq = U.el('button', 'btn small primary', 'Add to squad'); sq.disabled = free == null;
        if (free == null) sq.title = 'Squad is full: remove someone first';
        sq.onclick = () => { Sound.play('click'); G.party[free] = u.id; this.refresh(); };
      }
      list.appendChild(this.unitCard(u, [det, sq]));
    }
    body.appendChild(list);
  },
  openUnit(u) {
    let m;
    const sheet = UI.unitSheet(u, {
      source: G.vault, sourceName: 'Vault', onChange: () => this.refresh(),
      actions: (unit, rerender) => {
        const out = [];
        const tb = this.trainButton(unit, () => { rerender(); this.refresh(); });
        out.push(tb);
        const db = U.el('button', 'btn small ghost danger', 'Dismiss');
        db.disabled = G.roster.length <= 1;
        db.onclick = () => UI.confirm('Dismiss diver?', `${U.esc(unit.name)} will leave the guild. Their equipment returns to the vault.`, 'Dismiss', () => {
          for (const sl in unit.equip) if (unit.equip[sl]) G.vault.push(unit.equip[sl]);
          G.roster.splice(G.roster.indexOf(unit), 1);
          const i = G.party.indexOf(unit.id); if (i >= 0) G.party[i] = null;
          UI.close(m); this.refresh();
        });
        out.push(db);
        return out;
      },
    });
    m = UI.modal({ title: 'Diver', body: sheet, wide: true, onClose: () => this.refresh() });
  },
  trainButton(u, after) {
    const cap = Guild.rank().trainCap, cost = Units.trainCost(u);
    const b = U.el('button', 'btn small primary', `Train +1 Lv · ${gl('coin')} ${cost}`);
    b.disabled = u.level >= cap || G.gold < cost;
    b.title = u.level >= cap ? `Training cap is Lv ${cap} at your fame rank. Earn fame to raise it.` : '';
    b.onclick = () => {
      if (G.gold < cost || u.level >= cap) return;
      G.gold -= cost; u.level++; u.xp = 0; Guild.healAll();
      Sound.play('level'); UI.toast(`${u.name} trained to Lv ${u.level}!`, '#6fdc6a');
      after && after();
    };
    return b;
  },
  tab_tavern(body) {
    body.appendChild(U.el('div', 'tab-intro dim small', `Adventurers looking for work. New faces arrive every day; fame attracts more talented ones. Roster: ${G.roster.length}/${ROSTER_CAP}.`));
    const list = U.el('div', 'unit-list');
    if (!G.tavern.length) list.appendChild(U.el('div', 'dim', 'The tavern is quiet today. Come back after your next dive.'));
    for (const u of G.tavern) {
      const C = CLASSES[u.cls], cost = Units.hireCost(u);
      const b = U.el('button', 'btn small primary', `Hire · ${gl('coin')} ${cost}`);
      b.disabled = G.gold < cost || G.roster.length >= ROSTER_CAP;
      if (G.roster.length >= ROSTER_CAP) b.title = 'Roster is full: dismiss someone first';
      b.onclick = () => {
        if (G.gold < cost || G.roster.length >= ROSTER_CAP) return;
        G.gold -= cost; u.hp = Units.stats(u).maxhp;
        G.tavern.splice(G.tavern.indexOf(u), 1); G.roster.push(u);
        const free = this.freeSlotFor(u);
        if (free != null) G.party[free] = u.id;
        Sound.play('buy'); UI.toast(`${u.name} the ${C.name} joins the guild!${free != null ? ' (added to squad)' : ''}`, '#6fdc6a');
        this.refresh();
      };
      const card = this.unitCard(u, [b]);
      card.querySelector('.uc-info').insertAdjacentHTML('beforeend', `<div class="small"><span class="dim">Skill:</span> ${C.skill.name} · <span class="dim">Map:</span> ${C.passive.name}</div>`);
      list.appendChild(card);
    }
    body.appendChild(list);
  },
  tab_training(body) {
    const cap = Guild.rank().trainCap;
    body.appendChild(U.el('div', 'tab-intro dim small', `Pay the drill sergeant to level divers instantly. Training cap at your rank: <b>Lv ${cap}</b>. Higher fame ranks raise it.`));
    const list = U.el('div', 'unit-list');
    for (const u of G.roster.slice().sort((a, b) => (G.party.includes(b.id) - G.party.includes(a.id)) || b.level - a.level)) {
      const tb = this.trainButton(u, () => this.refresh());
      const b5 = U.el('button', 'btn small ghost', 'Train ×5');
      let total = 0; for (let i = 0; i < 5 && u.level + i < cap; i++) total += Units.trainCost({ level: u.level + i });
      b5.innerHTML = `Train ×5 · ${gl('coin')} ${total}`;
      b5.disabled = u.level + 5 > cap || G.gold < total;
      b5.onclick = () => { if (G.gold < total) return; G.gold -= total; u.level += 5; u.xp = 0; Guild.healAll(); Sound.play('level'); this.refresh(); };
      const card = this.unitCard(u, [tb, b5]);
      if (G.party.includes(u.id)) card.classList.add('insquad');
      list.appendChild(card);
    }
    body.appendChild(list);
  },
  tab_forge(body) {
    const max = Guild.rank().forge;
    body.appendChild(U.el('div', 'tab-intro dim small', `The guild smith permanently upgrades gear. Each + adds 12% to every stat. Max at your rank: <b>+${max}</b>. Found gear can be forged once it's home.`));
    const entries = [];
    for (const u of G.roster) for (const sl of ['weapon', 'armor', 'charm']) if (u.equip[sl]) entries.push({ it: u.equip[sl], who: u });
    for (const it of G.vault) entries.push({ it, who: null });
    entries.sort((a, b) => (!!b.who - !!a.who) || Items.score(b.it) - Items.score(a.it));
    if (!entries.length) body.appendChild(U.el('div', 'dim', 'No gear to forge yet.'));
    const list = U.el('div', 'item-list');
    for (const { it, who } of entries) {
      const plus = it.plus || 0, cost = Items.forgeCost(it);
      const nextIt = Object.assign({}, it, { plus: plus + 1 });
      const card = U.el('div', 'item-card row', UI.itemHtml(it, `<div class="dim small">${who ? `Equipped by ${U.esc(who.name)}` : 'In vault'} · next: <span class="up">${Items.statLine(nextIt)}</span></div>`));
      const b = U.el('button', 'btn small primary', plus >= max ? `Max +${max}` : `Forge +${plus + 1} · ${gl('coin')} ${cost}`);
      b.disabled = plus >= max || G.gold < cost;
      b.onclick = () => {
        if (G.gold < cost || plus >= max) return;
        G.gold -= cost; it.plus = plus + 1; Guild.healAll();
        Sound.play('rare'); UI.toast(`${Items.title(it)} forged!`, RARITY[it.rarity].color);
        this.refresh();
      };
      card.appendChild(b);
      list.appendChild(card);
    }
    body.appendChild(list);
  },
  tab_shop(body) {
    body.appendChild(U.el('div', 'section-title', 'Supplies'));
    const list = U.el('div', 'cons-list');
    for (const id of CONSUMABLE_IDS) {
      const C = CONSUMABLES[id], n = G.bag[id] || 0;
      const row = U.el('div', 'cons-row', `${Icons.html(id, 36)}<div class="cons-info"><b>${C.name}</b> <span class="dim">owned ×${n}</span><div class="small dim">${C.desc}</div></div>`);
      const b = U.el('button', 'btn small primary', `${gl('coin')} ${C.price}`);
      b.disabled = G.gold < C.price || n >= 20;
      b.onclick = () => { if (G.gold < C.price) return; G.gold -= C.price; G.bag[id] = n + 1; Sound.play('buy'); this.refresh(); };
      row.appendChild(b); list.appendChild(row);
    }
    body.appendChild(list);
    body.appendChild(U.el('div', 'section-title', 'Armory <span class="dim small">· restocks daily, scales with your deepest dive</span>'));
    const gl2 = U.el('div', 'item-list');
    if (!G.shop.length) gl2.appendChild(U.el('div', 'dim', 'Sold out! New stock tomorrow.'));
    for (const it of G.shop) {
      const price = Math.round(it.value * 2.5);
      const card = U.el('div', 'item-card row', UI.itemHtml(it, `<div class="dim small">Item level ${it.ilvl} · ${RARITY[it.rarity].name}</div>`));
      const b = U.el('button', 'btn small primary', `${gl('coin')} ${price}`);
      b.disabled = G.gold < price;
      b.onclick = () => { if (G.gold < price) return; G.gold -= price; G.shop.splice(G.shop.indexOf(it), 1); G.vault.push(it); Sound.play('buy'); UI.toast(`${it.name} sent to the vault.`, RARITY[it.rarity].color); this.refresh(); };
      card.appendChild(b); gl2.appendChild(card);
    }
    body.appendChild(gl2);
    // vault selling
    const commons = G.vault.filter(i => i.rarity === 0 && !i.plus);
    const head = U.el('div', 'section-title', `Vault <span class="dim small">· ${G.vault.length} items</span>`);
    body.appendChild(head);
    const bar = U.el('div', 'vault-bar');
    const sc = U.el('button', 'btn small ghost', `Sell unforged commons (${commons.length})`);
    sc.disabled = !commons.length;
    sc.onclick = () => { const v = commons.reduce((s, i) => s + i.value, 0); UI.confirm('Sell commons', `Sell ${commons.length} items for ${v} gold?`, 'Sell', () => { G.vault = G.vault.filter(i => !commons.includes(i)); G.gold += v; Sound.play('coin'); this.refresh(); }); };
    bar.appendChild(sc); body.appendChild(bar);
    const vl = U.el('div', 'item-list');
    for (const it of G.vault.slice().sort((a, b) => b.rarity - a.rarity || Items.score(b) - Items.score(a))) {
      const card = U.el('div', 'item-card row', UI.itemHtml(it));
      const b = U.el('button', 'btn small ghost', `Sell ${it.value}g`);
      b.onclick = () => { G.vault.splice(G.vault.indexOf(it), 1); G.gold += it.value; Sound.play('coin'); this.refresh(); };
      card.appendChild(b); vl.appendChild(card);
    }
    body.appendChild(vl);
  },
  tab_fame(body) {
    const ri = Guild.rankIndex();
    body.innerHTML = `<div class="tab-intro dim small">Fame comes from conquering dungeons, pushing deeper, and coming home rich. Each rank unlocks more of the guild.</div>`;
    const ladder = U.el('div', 'rank-ladder');
    FAME_RANKS.forEach((r, i) => {
      ladder.appendChild(U.el('div', 'rank-row' + (i <= ri ? ' got' : '') + (i === ri ? ' cur' : ''), `<span class="rk-star" style="color:${r.color}">★</span><div><b style="color:${r.color}">${r.name}</b> <span class="dim small">${r.fame} fame</span><div class="small">${r.perk} Training cap Lv ${r.trainCap}.</div></div>`));
    });
    body.appendChild(ladder);
    body.appendChild(U.el('div', 'section-title', 'Dungeons'));
    for (const d of DUNGEONS) {
      const p = G.dungeons[d.id];
      body.appendChild(U.el('div', 'boss-rec' + (p.cleared ? ' done' : ''), `${p.cleared ? '♛' : Guild.dungeonUnlocked(d) ? '◆' : '🔒'} ${d.name} · best floor ${p.best || 0}/${d.floors} · ${MONSTERS[d.boss].name}${p.clears ? ` · cleared ${p.clears}×` : ''}`));
    }
    if (G.fameLog && G.fameLog.length) {
      body.appendChild(U.el('div', 'section-title', 'Recent fame'));
      body.appendChild(U.el('div', 'small dim', G.fameLog.map(U.esc).join('<br>')));
    }
    body.appendChild(U.el('div', 'section-title', 'Ledger'));
    body.appendChild(U.el('div', 'stat-grid', `
      <div class="st"><span>Days</span><b>${G.day}</b></div><div class="st"><span>Dives</span><b>${G.stats.dives}</b></div>
      <div class="st"><span>Safe returns</span><b>${G.stats.returns}</b></div><div class="st"><span>Wipes</span><b>${G.stats.wipes}</b></div>
      <div class="st"><span>Monsters slain</span><b>${G.stats.kills}</b></div><div class="st"><span>Gold earned</span><b>${U.fmt(G.stats.goldEarned)}</b></div>`));
    body.appendChild(U.el('div', 'section-title', 'Tips'));
    body.appendChild(U.el('ul', 'tips', TIPS.map(t => `<li>${t}</li>`).join('')));
  },
  checkRankUp() {
    if (!G.pendingRankUp) return;
    const name = G.pendingRankUp; G.pendingRankUp = null; Guild.save();
    const r = Guild.rank();
    setTimeout(() => {
      Sound.play('level');
      UI.modal({ title: '★ Fame Rank Up! ★', body: `<p>Word spreads through the taverns. Your guild is now <b style="color:${r.color}">${name}</b>.</p><p>${r.perk} Training cap is now <b>Lv ${r.trainCap}</b>.</p>`, buttons: [{ label: 'Glorious', cls: 'primary' }] });
    }, 400);
  },
  openSettings() {
    UI.settingsModal([
      { label: 'How to play', cls: 'ghost', close: false, onClick: () => showHowTo() },
      { label: 'Rename guild', cls: 'ghost', onClick: () => this.rename() },
      { label: 'Quit to title', cls: 'ghost', onClick: () => { Guild.save(); Game.setScene(Title); } },
    ]);
  },
  rename() {
    const body = U.el('div', null, '<p>Name your guild:</p>');
    const inp = U.el('input', 'text-in'); inp.maxLength = 28; inp.value = G.guildName;
    body.appendChild(inp);
    UI.modal({ title: 'Rename Guild', body, buttons: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save', cls: 'primary', onClick: () => { const v = inp.value.trim(); if (v) G.guildName = v; this.build(); } }] });
    setTimeout(() => inp.focus(), 50);
  },
  showIntro() {
    UI.modal({
      title: 'Welcome, Guildmaster', body: `
        <p>The old mine beneath town has broken open into a web of dungeons, each deeper and richer than the last.</p>
        <p>You run <b>${U.esc(G.guildName)}</b>. Three divers have signed on. Your squad has room for a <b>fourth</b>; fame will unlock slots five and six.</p>
        <p>▸ Hire a fourth diver at the <b>Tavern</b>.<br>▸ Open the <b>World Map</b> and dive into Mossy Hollows.<br>▸ Battles fight themselves: win them with levels, gear, and a smart formation.</p>`,
      buttons: [{ label: 'To the Tavern', cls: 'primary', onClick: () => { this.tab = 'tavern'; this.renderTabs(); } }],
    });
  },
  showSummary(s) {
    if (s.kind === 'return') {
      Sound.play('win');
      UI.modal({
        title: 'Home Safe!', body: `
          <p>The squad returns from <b>${U.esc(s.dungeon)}</b> ${s.how === 'waystone' ? 'through the waystone' : 'with a Homeward Tonic'}, after diving from floor ${s.start} to <b>floor ${s.floor}</b>.</p>
          <div class="reward-row"><span class="gold">${gl('coin')} +${s.gold} banked</span><span>${gl('bag')} ${s.items} item${s.items === 1 ? '' : 's'} to the vault</span><span style="color:#ffd84a">★ +${s.fame || 0} fame</span></div>
          <p class="dim">${s.kills} monsters slain. Everyone rests up. A new day: fresh faces at the tavern, new stock in the armory.</p>`,
        buttons: [{ label: 'Excellent', cls: 'primary' }],
      });
    } else {
      UI.modal({
        title: 'Rescued…', body: `
          <p>The rescue crew drags the squad home from <b>${U.esc(s.dungeon)}</b>, floor ${s.floor}. They'll recover by morning.</p>
          <p class="warn">Lost: ${s.gold} gold and ${s.items} found item${s.items === 1 ? '' : 's'}.</p>
          <p class="dim">Train and forge with what you have, then try again. Loot only counts once it's home.</p>`,
        buttons: [{ label: 'We\'ll be back', cls: 'primary' }],
      });
    }
  },
  update(dt) { for (const e of this.embers) { e.y -= e.v * dt; if (e.y < 0) { e.y = 1; e.x = Math.random(); } } },
  render(c) {
    const W = Game.W, H = Game.H, t = Game.time;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2a1a14'); g.addColorStop(1, '#140c0a');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2;
    for (let y = 0; y < H; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); for (let x = ((y / 26) % 2) * 60; x < W; x += 120) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 26); c.stroke(); } }
    for (const tx of [0.08, 0.92]) {
      const x = W * tx, y = H * 0.18, f = 1 + Math.sin(t * 9 + tx * 10) * 0.05 + Math.sin(t * 23) * 0.03;
      const rg = c.createRadialGradient(x, y, 4, x, y, 260 * f);
      rg.addColorStop(0, 'rgba(255,170,80,0.35)'); rg.addColorStop(1, 'rgba(255,170,80,0)');
      c.fillStyle = rg; c.fillRect(x - 300, y - 300, 600, 600);
    }
    for (const e of this.embers) { c.fillStyle = `rgba(255,${150 + e.s * 30 | 0},80,0.5)`; c.fillRect(e.x * W, e.y * H, e.s, e.s); }
  },
  onKey(k, down) { if (down && k === 'Escape' && !UI.modalOpen()) this.openSettings(); },
};
