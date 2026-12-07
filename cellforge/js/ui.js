'use strict';
/* =========================================================
   Bubble Armada — DOM UI: menus, HUD, diet picker, Tank Builder
   ========================================================= */
const $ = id => document.getElementById(id);

const UI = (() => {
  let shopReturn = 'play';
  let hover = null;              // {kind:'add'|'remove'|'level', id|i}
  let mmClock = 0, previewT = 0, confirmNew = false, newParts = 0;
  let dietCallback = null;
  const cache = {};
  const SCREENS = ['scr-menu', 'scr-howto', 'scr-diet', 'scr-shop', 'scr-pause', 'scr-dead', 'scr-clear', 'scr-over', 'scr-victory'];

  function setText(id, txt) { if (cache[id] !== txt) { cache[id] = txt; $(id).textContent = txt; } }
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }
  function hideScreens() { SCREENS.forEach(hide); }

  function toast(msg, ms = 2400, cls) {
    const box = $('toasts');
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    const el = document.createElement('div');
    el.className = 'toast' + (cls ? ' ' + cls : ''); el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
  }
  const soundLabel = () => 'Sound: ' + (SFX.muted ? 'Off' : 'On');
  const dietName = s => s.herb && s.carn ? 'Omnivore' : s.herb ? 'Herbivore' : s.carn ? 'Carnivore' : 'Starving!';
  function fmtTime(s) {
    s = Math.max(0, Math.floor(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
  }

  // ---------------- menu ----------------
  function showMenu() {
    G.state = 'menu'; G.player = null; G.def = MAP_DEFS[0]; G.mode = null;
    hideScreens(); hide('hud'); show('scr-menu');
    $('toasts').innerHTML = '';
    confirmNew = false;
    const save = loadSave();
    const story = $('btn-story');
    story.innerHTML = 'New Story <small>12 maps + final boss</small>';
    story.classList.remove('warn');
    if (save) {
      show('btn-continue');
      const where = save.map >= 12 ? 'Final Boss' : `Map ${save.map + 1} · ${MAP_DEFS[save.map].name}`;
      $('continue-info').textContent = `${where} · Level ${save.L}`;
      story.classList.remove('primary');
    } else { hide('btn-continue'); story.classList.add('primary'); }
    let best = 0;
    try { best = +localStorage.getItem('bubblearmada_trial_best') || 0; } catch (e) { /* ignore */ }
    $('menu-best').textContent = best ? `Time Trial best: ${fmt(best)} bubbles` : '';
    $('btn-sound').textContent = soundLabel();
    MUSIC.setDuck(1); MUSIC.set('menu');
  }
  function begin() { hideScreens(); show('hud'); $('toasts').innerHTML = ''; newParts = 0; }

  function pickDiet(cb) {
    dietCallback = cb;
    hideScreens(); show('scr-diet');
  }

  function init() {
    $('btn-story').onclick = () => {
      SFX.init(); SFX.play('click');
      if (loadSave() && !confirmNew) {
        confirmNew = true;
        $('btn-story').innerHTML = 'Overwrite saved story? <small>Tap again to start fresh</small>';
        $('btn-story').classList.add('warn');
        return;
      }
      pickDiet(diet => { clearSave(); begin(); startStory(null, diet); });
    };
    $('btn-continue').onclick = () => { SFX.init(); SFX.play('click'); const s = loadSave(); if (!s) return; begin(); startStory(s); };
    $('btn-trial').onclick = () => { SFX.init(); SFX.play('click'); pickDiet(diet => { begin(); startTrial(diet); }); };
    $('btn-howto').onclick = () => { SFX.init(); SFX.play('click'); hide('scr-menu'); show('scr-howto'); };
    document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { SFX.play('click'); hide('scr-howto'); show('scr-menu'); }; });
    document.querySelectorAll('[data-menu]').forEach(b => { b.onclick = () => { SFX.play('click'); showMenu(); }; });
    document.querySelectorAll('.diet-card').forEach(b => { b.onclick = () => { SFX.play('buy'); const cb = dietCallback; dietCallback = null; if (cb) cb(b.dataset.diet); }; });
    $('diet-back').onclick = () => { SFX.play('click'); showMenu(); };
    $('btn-sound').onclick = () => { SFX.init(); SFX.toggle(); MUSIC.refresh(); $('btn-sound').textContent = soundLabel(); };
    $('btn-pause-sound').onclick = () => { SFX.toggle(); MUSIC.refresh(); $('btn-pause-sound').textContent = soundLabel(); };
    $('btn-resume').onclick = resume;
    $('btn-pause-shop').onclick = () => { hide('scr-pause'); openShop('play'); };
    $('btn-quit').onclick = () => showMenu();
    $('btn-modify').onclick = () => { SFX.init(); if (G.state === 'play' && G.player.alive) openShop('play'); };
    $('btn-modify').addEventListener('mousedown', e => e.stopPropagation());
    $('btn-pause').onclick = () => { SFX.play('click'); pause(); };
    $('hud-abilslot').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (G.state === 'play') useAbility(); });
    $('shop-close').onclick = closeShop;
    $('b-levelup').onclick = () => { if (payLevelUp()) { flashLevel(1); renderShop(); updateHUD(true); } };
    $('b-levelup').onmouseenter = () => { previewEditor({ level: true }); };
    $('b-levelup').onmouseleave = () => { previewEditor(null); };
    $('btn-next').onclick = () => { SFX.play('click'); hide('scr-clear'); continueStory(); };
    $('btn-clear-shop').onclick = () => { hide('scr-clear'); openShop('clear'); };
    $('btn-again').onclick = () => { SFX.play('click'); pickDiet(diet => { begin(); startTrial(diet); }); };

    EDITOR.init();
    $('ed-abil').addEventListener('click', e => { const b = e.target.closest('[data-rmb]'); if (b) { G.ability = b.dataset.rmb; SFX.play('click'); renderShop(); } });
    showMenu();
  }

  // ---------------- keys ----------------
  function onKey(code) {
    if (code === 'KeyM') { SFX.toggle(); MUSIC.refresh(); $('btn-pause-sound').textContent = soundLabel(); $('btn-sound').textContent = soundLabel(); toast(SFX.muted ? 'Sound off' : 'Sound on', 900); return; }
    const st = G.state;
    if (st === 'play') {
      if (code === 'Escape') pause();
      else if (code === 'KeyB' || code === 'Tab') { if (G.player && G.player.alive) openShop('play'); }
      else if (code === 'Space') useAbility();
      else if (code === 'KeyQ') cycleAbility();
    } else if (st === 'shop') {
      if (code === 'Escape' || code === 'KeyB' || code === 'Tab') closeShop();
      else if (code === 'KeyL') $('b-levelup').click();
    } else if (st === 'pause') {
      if (code === 'Escape') resume();
    } else if (st === 'menu') {
      if (code === 'Escape' && !$('scr-howto').classList.contains('hidden')) { hide('scr-howto'); show('scr-menu'); }
    }
  }

  function pause() {
    if (G.state !== 'play') return;
    G.state = 'pause';
    input.left = false; input.right = false; touchReset();
    $('btn-pause-sound').textContent = soundLabel();
    $('pause-note').textContent = G.mode === 'story'
      ? 'Story saves a checkpoint each time you enter a map. Quitting resumes from that checkpoint — parts you discovered are always kept.'
      : 'The trial clock is stopped while paused.';
    $('btn-pause-shop').disabled = !(G.player && G.player.alive);
    MUSIC.setDuck(0.35);
    show('scr-pause');
  }
  function resume() { hide('scr-pause'); G.state = 'play'; lastT = performance.now(); MUSIC.setDuck(1); }

  // ---------------- map / overlays ----------------
  function mapStart() {
    hideScreens(); show('hud');
    const name = G.final ? 'Final · ' + G.def.name : `Map ${G.map + 1} · ${G.def.name}${G.tierBonus ? ' +' + G.tierBonus : ''}`;
    setText('hud-map', name);
    if (G.mode === 'trial') show('hud-timer'); else hide('hud-timer');
    hide('hud-boss');
    MUSIC.setDuck(1); MUSIC.set(G.final ? 'final' : 'explore');
    if (G.final) toast('The Mothership awaits. Pop it to free the oceans!', 3500);
    else {
      toast(name, 2200);
      const fresh = Object.keys(ENEMY_TYPES).filter(k => ENEMY_TYPES[k].from === G.map && G.map > 0);
      if (fresh.length) toast('New tanks here: ' + fresh.map(k => ENEMY_TYPES[k].name).join(', '), 4200);
    }
    updateHUD(true);
  }
  function bossEngaged(b) { setText('hud-bossname', b.name.toUpperCase()); show('hud-boss'); MUSIC.set(b.final ? 'final' : 'boss'); }
  function bossGone() { hide('hud-boss'); if (G.state === 'play' || G.state === 'clear') MUSIC.set(G.final ? 'final' : 'explore'); }

  function showDeath() {
    $('dead-info').textContent = `Out of bubbles at Level ${G.L}${G.L > 1 ? ' (the lowest you can shrink on this map)' : ''}. Respawning at the map start` + (G.boss && G.boss.alive && !G.boss.final ? ' — the boss regrows.' : '.');
    show('scr-dead');
  }
  function hideDeath() { hide('scr-dead'); }

  function flashLevel(dir) {
    const el = $('hud-level');
    el.classList.remove('lvup', 'lvdown'); void el.offsetWidth;
    el.classList.add(dir > 0 ? 'lvup' : 'lvdown');
  }
  function discovered(id) {
    newParts++;
    const P = PARTS[id];
    toast(`NEW PART: ${P.icon} ${P.name} — drag it onto your tank in Modify Tank (B).`, 3600, 'gold');
    updateHUD(true);
  }

  function showClear() {
    const next = G.map + 1;
    $('clear-title').textContent = `${G.def.name} Cleared!`;
    const nextName = next >= 12 ? 'FINAL BOSS · ' + FINAL_DEF.name : `Map ${next + 1} · ${MAP_DEFS[next].name}`;
    $('clear-info').innerHTML =
      `<span>Bubbles collected here</span><b>${fmt(G.mapCollected)}</b>` +
      `<span>Time on map</span><b>${fmtTime(G.mapTime)}</b>` +
      `<span>Portal jump</span><b>${G.portalLevel ? 'Level ' + (G.L - 1) + ' → ' + G.L : 'Level ' + G.L + ' (max)'}</b>` +
      `<span>Parts discovered</span><b>${Object.keys(G.disc).length} / ${PART_ORDER.length}</b>` +
      `<span>Next</span><b>${nextName}</b>`;
    $('btn-next').textContent = next >= 12 ? 'Face the Final Boss' : 'Continue';
    show('scr-clear');
  }
  function showOver() {
    hideScreens();
    $('over-score').textContent = fmt(G.total);
    $('over-best').textContent = G.newBest ? '★ New best score! ★' : `Best: ${fmt(G.best)}`;
    $('over-info').innerHTML =
      `<span>Furthest map</span><b>${G.map + 1}${G.tierBonus ? ' +' + G.tierBonus : ''} · ${G.def.name}</b>` +
      `<span>Final level</span><b>${G.L}</b>` +
      `<span>Parts discovered</span><b>${Object.keys(G.disc).length} / ${PART_ORDER.length}</b>` +
      `<span>Tanks popped</span><b>${fmt(G.kills)}</b>`;
    MUSIC.set('menu');
    show('scr-over');
  }
  function showVictory() {
    hideScreens();
    $('victory-info').innerHTML =
      `<span>Play time</span><b>${fmtTime(G.playTime)}</b>` +
      `<span>Bubbles collected</span><b>${fmt(G.total)}</b>` +
      `<span>Final level</span><b>${G.L}</b>` +
      `<span>Parts discovered</span><b>${Object.keys(G.disc).length} / ${PART_ORDER.length}</b>` +
      `<span>Tanks popped</span><b>${fmt(G.kills)}</b>` +
      `<span>Times shrunk / popped</span><b>${G.levelDowns} / ${G.deaths}</b>`;
    MUSIC.set('menu');
    show('scr-victory');
  }

  // ---------------- Tank Editor ----------------
  function openShop(ret) {
    if (!G.stats) return;
    shopReturn = ret || 'play';
    G.state = 'shop';
    input.left = false; input.right = false; touchReset();
    hover = null; newParts = 0;
    EDITOR.opened();
    $('toasts').style.visibility = 'hidden';
    renderShop();
    MUSIC.setDuck(0.6);
    show('scr-shop');
    SFX.play('click');
  }
  function closeShop() {
    if (EDITOR.dragging) return;
    hide('scr-shop'); hide('ed-tip');
    // a lighter class holds fewer bubbles: the overflow spills out around you as food
    if (G.B > G.stats.cap) {
      const ex = Math.floor(G.B - G.stats.cap); G.B = G.stats.cap;
      if (ex > 0 && G.player) { dropBubbles(G.player.x, G.player.y, ex, Math.max(1, G.map + 1), G.stats.carn && !G.stats.herb ? 'tank' : 'plant', 14); toast(`${fmt(ex)} bubbles spilled out. Eat them back up!`, 2600); }
    }
    $('toasts').style.visibility = '';
    MUSIC.setDuck(1);
    SFX.play('click');
    if (shopReturn === 'clear') { G.state = 'clear'; showClear(); }
    else { G.state = 'play'; lastT = performance.now(); }
    updateHUD(true);
  }

  function renderShop() {
    const s = G.stats, info = s.info, cost = levelCost();
    $('b-level').textContent = G.L;
    $('b-bubbles').textContent = fmt(G.B);
    $('b-cap').textContent = fmt(s.cap);
    // tank class picker: 1 nimble ... 7 heavy
    { const cm = s.classMods, pct = v => (v >= 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%';
      let ch = '<div class="cls-head"><span>Class</span><span class="sub small">Nimble ◀ ▶ Heavy</span></div><div class="cls-row">';
      for (let c2 = CLASS_MIN; c2 <= CLASS_MAX; c2++) ch += `<button class="cls${c2 === s.cls ? ' on' : ''}" data-cls="${c2}" title="${CLASS_NAMES[c2]}">${c2}</button>`;
      ch += `</div><div class="cls-fx"><b>${CLASS_NAMES[s.cls]}</b> · Speed ${s.cls === 4 ? '±0%' : pct(cm.speed)} · Bubbles ${s.cls === 4 ? '±0%' : pct(cm.hp)} · GP ${s.cls === 4 ? '±0%' : pct(cm.gp)}</div>`;
      if (G.B > s.cap) ch += `<div class="cls-warn">Over capacity: ${fmt(Math.floor(G.B - s.cap))} bubbles will spill out when you leave.</div>`;
      $('ed-class').innerHTML = ch;
      $('ed-class').querySelectorAll('[data-cls]').forEach(b => b.onclick = () => { G.design.cls = +b.dataset.cls; G.design._ver = (G.design._ver || 0) + 1; refreshStats(); SFX.play('click'); renderShop(); });
    }
    $('b-diet').textContent = dietName(s);
    $('b-disc').textContent = `${Object.keys(G.disc).length}/${PART_ORDER.length}`;
    $('bp-fill').style.width = Math.min(100, info.bpAll / info.bpMax * 100) + '%';
    $('gp-fill').style.width = Math.min(100, info.gpAll / info.gpMax * 100) + '%';
    $('bp-txt').textContent = `${info.bpAll} / ${info.bpMax}`;
    $('gp-txt').textContent = `${info.gpAll} / ${info.gpMax}`;
    $('bp-fill').parentNode.classList.toggle('over', info.bpAll > info.bpMax);
    $('gp-fill').parentNode.classList.toggle('over', info.gpAll > info.gpMax);
    const lb = $('b-levelup');
    if (G.L >= MAX_LEVEL) { lb.disabled = true; lb.innerHTML = 'Max Level'; }
    else {
      lb.disabled = !canLevelUp();
      lb.innerHTML = canLevelUp() ? `Level Up <small>−${fmt(cost)} bubbles · +3 BP +${gpFor(G.L + 1) - gpFor(G.L)} GP</small>` : `Level Up <small>need ${fmt(cost + 1 - Math.floor(G.B))} more bubbles</small>`;
    }
    // right-click ability chooser
    $('ed-abil').innerHTML = s.abilities.length
      ? 'Active ability: ' + s.abilities.map(id => `<button class="abchip${G.ability === id ? ' on' : ''}" data-rmb="${id}">${PARTS[id].icon} ${PARTS[id].name}</button>`).join('')
      : '<span class="sub">Attach an ability part to get an active ability.</span>';
    // palette
    let h = '';
    const used = {}; for (const n of G.design.nodes) used[n.id] = (used[n.id] || 0) + 1;
    for (const [cat, title] of PART_CATS) {
      const n = PART_ORDER.filter(x => PARTS[x].cat === cat), got = n.filter(x => G.disc[x]).length;
      h += `<div class="section-title">${title} <span class="sec-count">${got}/${n.length}</span></div><div class="ptiles">`;
      let lastSub = null;
      for (const id of PART_ORDER) {
        const P = PARTS[id];
        if (P.cat !== cat) continue;
        if (P.sub && P.sub !== lastSub) { lastSub = P.sub; h += `</div><div class="subcat">${P.sub}</div><div class="ptiles">`; }
        const cost = P.bp ? `${P.bp} BP` : `${P.gp} GP`;
        if (!G.disc[id]) {
          const src = (PART_SOURCES[id] || []).join(', ') || BOSS_SOURCES[id] || 'a boss';
          const sl = PART_SOURCES[id] || [], short = sl.length > 3 ? sl.slice(0, 3).join(', ') + ` +${sl.length - 3} more` : src;
          h += `<div class="ptile locked" title="${P.name} — ${P.desc}\nPop a tank carrying it: ${src}"><div class="pimg q">?</div><span class="pn">${P.name}</span><span class="pc">Found on: ${short}</span></div>`;
          continue;
        }
        const chk = checkAdd(G.design, id, G.L);
        const n = used[id] || 0;
        h += `<div class="ptile${chk.ok ? '' : ' cant'}" data-id="${id}" title="${P.name} — ${P.desc}${chk.ok ? '' : '\n' + chk.why}">
          <img class="pimg" src="${EDITOR.thumb(id)}" draggable="false" alt="">
          <span class="pn">${P.name}${n ? ` <b class="cnt">×${n}</b>` : ''}</span>
          <span class="pc ${P.bp ? 'bp' : 'gp'}">${cost}</span><span class="pd">${P.desc}</span></div>`;
      }
      h += '</div>';
    }
    $('shop-list').innerHTML = h;
    renderStats(null);
  }

  // live stat preview while dragging a part / hovering a placed part / hovering Level Up
  function previewEditor(arg) {
    let ps = null;
    if (arg && arg.level && G.L < MAX_LEVEL) ps = computeStats(G.L + 1, G.design);
    else if (arg && arg.removeUid) { const d = cloneDesign(G.design); d._ver = 1; removeNode(d, arg.removeUid); ps = computeStats(G.L, d); }
    else if (arg && arg.place && arg.place.main.ok) {
      const d = cloneDesign(G.design); d._ver = 1;
      const pl = arg.place.main;
      if (arg.moveUid) { const n = d.nodes.find(q => q.uid === arg.moveUid); if (pl.kind === 'bubble') { n.x = pl.x; n.y = pl.y; } else { n.host = pl.host; n.a = pl.a; } d._ver++; }
      else d.nodes.push(pl.kind === 'bubble' ? { uid: 99999, id: arg.id, x: pl.x, y: pl.y } : { uid: 99999, id: arg.id, host: pl.host, a: pl.a });
      d._ver++;
      ps = computeStats(G.L, d);
    }
    renderStats(ps);
  }

  const STAT_DEFS = [
    { key: 'cap', label: 'Bubble capacity (health)', color: 'var(--bub)', max: 3500 },
    { key: 'speed', label: 'Speed', color: 'var(--speed)', max: 420 },
    { key: 'R', label: 'Size', color: 'var(--size)', max: 80 },
    { key: 'dps', label: 'Gun damage / sec', color: 'var(--weapon)', max: 900 },
  ];
  function renderStats(ps) {
    const s = G.stats;
    let h = '';
    for (const d of STAT_DEFS) {
      const v = s[d.key], nv = ps ? ps[d.key] : v;
      const diff = Math.round(nv) - Math.round(v);
      const delta = diff ? `<span class="delta ${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '+' : ''}${fmt(diff)}</span> ` : '';
      const w = clamp(v / d.max, 0.02, 1) * 100, nw = clamp(nv / d.max, 0.02, 1) * 100;
      h += `<div class="stat"><div class="stat-top"><span class="lbl" style="color:${d.color}">${d.label}</span><span class="val">${delta}${fmt(v)}</span></div>
        <div class="sbar">${nw > w ? `<i class="ghost" style="width:${nw}%;background:${d.color}"></i>` : ''}<i style="width:${Math.min(w, nw)}%;background:${d.color}"></i>${nw < w ? `<i class="ghost" style="left:${nw}%;width:${w - nw}%;background:var(--bad)"></i>` : ''}</div></div>`;
    }
    const o = ps || {};
    const mini = (lbl, a, b, f) => {
      const d = b !== undefined && f(b) !== f(a) ? ` <span class="delta ${b > a ? 'up' : 'down'}">→ ${f(b)}</span>` : '';
      return `<span>${lbl}</span><b>${f(a)}${d}</b>`;
    };
    h += '<div class="mini-stats">' +
      mini('Guns', s.guns.length, o.guns && o.guns.length, v => v) +
      mini('Ram damage', s.ram, o.ram, v => Math.round(v) + '/s') +
      mini('Reflect chance', s.reflect, o.reflect, v => Math.round(v * 100) + '%') +
      mini('Mouth suction', s.suck, o.suck, v => Math.round(v)) +
      mini('Diet', 0, undefined, () => dietName(ps || s)) +
      '</div>';
    $('shop-stats').innerHTML = h;
  }

  // ---------------- HUD ----------------
  function drawMinimap() {
    const cv = $('minimap'), c = cv.getContext('2d');
    const W = cv.width, H = cv.height, sc = W / G.W;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(3,14,22,0.92)'; c.fillRect(0, 0, W, H);
    c.fillStyle = `hsla(${G.def.hue},50%,30%,0.3)`; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(160,230,255,0.25)'; c.strokeRect(0.5, 0.5, W - 1, H - 1);
    const vw = VW / G.cam.zoom * sc, vh = VH / G.cam.zoom * sc;
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.strokeRect(G.cam.x * sc - vw / 2, G.cam.y * sc - vh / 2, vw, vh);
    c.fillStyle = 'rgba(110,230,120,0.6)';
    for (const pl of G.plants) if (pl.amount >= 1) c.fillRect(pl.x * sc - 1.5, pl.y * sc - 1.5, 3, 3);
    for (const e of G.enemies) { c.fillStyle = e.T.herb ? 'rgba(150,255,150,0.6)' : 'rgba(255,120,120,0.75)'; c.fillRect(e.x * sc - 1, e.y * sc - 1, 2, 2); }
    c.fillStyle = '#ffd257';
    for (const k of G.pickups) if (k.kind === 'part') c.fillRect(k.x * sc - 2, k.y * sc - 2, 4, 4);
    c.fillStyle = 'rgba(120,220,255,0.5)'; c.beginPath(); c.arc(G.spawn.x * sc, G.spawn.y * sc, 3, 0, TAU); c.fill();
    const b = G.boss;
    if (b && b.alive) {
      c.fillStyle = `rgba(255,60,80,${0.7 + 0.3 * Math.sin(G.time * 5)})`;
      c.beginPath(); c.arc(b.x * sc, b.y * sc, 6, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('B', b.x * sc, b.y * sc + 3);
    }
    if (G.portal) { c.strokeStyle = '#6fffd2'; c.lineWidth = 2; c.beginPath(); c.arc(G.portal.x * sc, G.portal.y * sc, 5 + Math.sin(G.time * 6), 0, TAU); c.stroke(); c.lineWidth = 1; }
    const p = G.player;
    if (p && p.alive) {
      c.save(); c.translate(p.x * sc, p.y * sc); c.rotate(p.aim);
      c.fillStyle = '#5fe3ff'; c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -4); c.lineTo(-4, 4); c.closePath(); c.fill();
      c.restore();
    }
  }

  let lastAfford = null;
  function updateHUD(force) {
    if (!G.player || !G.stats) return;
    const p = G.player, s = G.stats;
    const B = Math.max(0, G.B);
    $('hud-hpfill').style.width = (B / s.cap * 100).toFixed(1) + '%';
    setText('hud-hptext', `${fmt(B)} / ${fmt(s.cap)} bubbles`);
    $('hud-hpfill').classList.toggle('low', B < s.cap * 0.25);
    setText('hud-level', `Level ${G.L}`);
    setText('hud-diet', dietName(s));
    $('hud-diet').className = 'chip diet ' + dietName(s).toLowerCase();
    setText('hud-total', G.mode === 'trial' ? `Score (total collected): ${fmt(G.total)}` : `Total collected: ${fmt(G.total)} · Parts ${Object.keys(G.disc).length}/${PART_ORDER.length}`);
    const cost = levelCost();
    setText('modify-cost', G.L >= MAX_LEVEL ? 'Max level' : `Level up: ${fmt(cost)}`);
    const afford = canLevelUp();
    if (afford !== lastAfford || force) { $('btn-modify').classList.toggle('afford', afford); lastAfford = afford; }
    $('btn-modify').classList.toggle('newpart', newParts > 0);
    setText('modify-new', newParts > 0 ? `${newParts} NEW` : '');
    if (G.mode === 'trial') {
      setText('hud-timer', fmtTime(Math.ceil(G.trialLeft)));
      $('hud-timer').classList.toggle('low', G.trialLeft < 60);
    }
    const gc = {}; for (const g of s.guns) gc[g.id] = (gc[g.id] || 0) + 1;
    setText('hud-primary', s.guns.length ? Object.keys(gc).map(id => `${gc[id]}× ${PARTS[id].name}`).join(' + ') : 'No guns attached!');
    const ab = G.ability;
    if (ab) {
      setText('hud-abilname', PARTS[ab].name);
      setText('hud-abilicon', PARTS[ab].icon);
      const A = abilityStats(ab, s);
      const cd = p.cd[ab] || 0;
      $('hud-abilcd').style.width = cd > 0 ? (cd / A.cd * 100).toFixed(1) + '%' : '0%';
      $('hud-abilslot').classList.toggle('ready', cd <= 0);
    } else { setText('hud-abilname', 'No ability installed'); setText('hud-abilicon', '·'); $('hud-abilslot').classList.remove('ready'); }
    const b = G.boss;
    if (b && b.alive && b.engaged) $('hud-bossfill').style.width = clamp(b.hp / b.maxHp * 100, 0, 100).toFixed(1) + '%';
  }

  function frame(dt) {
    if (G.state === 'play' || G.state === 'shop' || G.state === 'pause' || G.state === 'clear') {
      updateHUD(false);
      mmClock -= dt;
      if (mmClock <= 0 && G.player) { mmClock = 0.1; drawMinimap(); }
    }
    if (G.state === 'shop') {
      EDITOR.draw(dt);
      setText('b-bubbles', fmt(G.B));
    }
    if (G.player && !G.player.alive && G.state === 'play') setText('dead-timer', 'Respawning in ' + Math.ceil(Math.max(0, G.player.respawnT)) + '…');
  }

  return { init, toast, onKey, pause, resume, mapStart, bossEngaged, bossGone, showDeath, hideDeath, showClear, showOver, showVictory,
    frame, openShop, closeShop, showMenu, flashLevel, discovered, pickDiet, renderShop, previewEditor };
})();
