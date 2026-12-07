'use strict';
/* In-match HUD, input mapping (2-player keyboard, mouse, gamepads) and the main loop. */

// Rebindable keys: [id, label, action, default code]. Shift + a unit key refits it, Shift + R/F/G fires the area missile.
const KEY_ACTIONS = [
  ['laneUp', 'Lane up', ['laneUp'], 'KeyW'], ['laneDown', 'Lane down', ['laneDown'], 'KeyS'], ['padPrev', 'Pad cursor left', ['padPrev'], 'KeyA'], ['padNext', 'Pad cursor right', ['padNext'], 'KeyD'],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ['unit' + n, 'Build unit ' + n, ['launch', n - 1], 'Digit' + (n % 10)]),
  ...[['rig', 'KeyZ'], ['gun', 'KeyX'], ['flak', 'KeyC'], ['radar', 'KeyV'], ['sonarst', 'KeyJ'], ['arty', 'KeyB'], ['silo', 'KeyN'], ['factory', 'KeyM'], ['shipyard', 'Comma'], ['subpen', 'Period'],
    ['airbase', 'Slash'], ['lab', 'KeyK'], ['bureau', 'KeyL'], ['repair', 'KeyO'], ['scrapper', 'KeyP'], ['spy', 'Semicolon']].map(([k, c]) => ['b_' + k, 'Build ' + BUILDINGS[k].name, ['build', k], c]),
  ['baseUp', 'Upgrade bunker', ['baseUp'], 'KeyU'], ['upgrade', 'Upgrade building', ['upgrade'], 'KeyE'], ['sell', 'Scrap building', ['sell'], 'KeyQ'],
  ['holdLane', 'Hold / release lane', ['holdLane'], 'KeyH'], ['research', 'Research', ['researchPanel'], 'KeyT'],
  ['m_harpoon', 'Harpoon (Shift: Cluster)', ['missileAim', 'harpoon'], 'KeyR'], ['m_skyhunter', 'Skyhunter (Shift: Skyburst)', ['missileAim', 'skyhunter'], 'KeyF'],
  ['m_asroc', 'Sub Killer (Shift: Depth Storm)', ['missileAim', 'asroc'], 'KeyG'], ['icpt', 'Interceptors on/off (Shift: build)', ['icpt'], 'KeyI'], ['m_hammer', 'Hammerfall', ['missileAim', 'hammer'], 'KeyY'],
  ['volley', 'Volley at the mouse', ['volleyMouse'], 'Space'], ['volley2', 'Volley at the mouse (2nd key)', ['volleyMouse'], 'Enter'],
];
const KEY_NAMES = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=', Space: 'SPC', Enter: 'ENT', Backspace: 'BKSP', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', NumpadEnter: 'N.ENT' };
function keyName(code) { if (!code) return '—'; if (KEY_NAMES[code]) return KEY_NAMES[code]; if (/^Key/.test(code)) return code.slice(3); if (/^Digit/.test(code)) return code.slice(5); if (/^Numpad/.test(code)) return 'N' + code.slice(6); return code; }
function keyCode(id) { const a = KEY_ACTIONS.find(x => x[0] === id); const o = typeof Save !== 'undefined' && Save.data && Save.data.keys; return (o && o[id]) || (a && a[3]) || ''; }
const KEYMAP = [{}, { // alternate keys (arrows / numpad)
  ArrowUp: ['laneUp'], ArrowDown: ['laneDown'], ArrowLeft: ['padPrev'], ArrowRight: ['padNext'], NumpadEnter: ['volleyMouse'],
  Numpad1: ['launch', 0], Numpad2: ['launch', 1], Numpad3: ['launch', 2], Numpad4: ['launch', 3], Numpad5: ['launch', 4], Numpad6: ['launch', 5],
  Numpad7: ['launch', 6], Numpad8: ['launch', 7], Numpad9: ['launch', 8], Numpad0: ['launch', 9],
}];
const KEYLABEL = [{}];
// rebuild the keymap + on-screen key labels from the defaults and the player's own bindings
function rebuildKeys() {
  const m = {}; for (const [id, , act] of KEY_ACTIONS) { const c = keyCode(id); if (c) m[c] = act; }
  KEYMAP[0] = m;
  const n = id => keyName(keyCode(id));
  KEYLABEL[0] = { ships: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(k => n('unit' + k)), build: BUILD_ORDER.map(k => n('b_' + k)),
    missiles: [n('m_harpoon'), n('m_skyhunter'), n('m_asroc'), n('icpt'), '⇧' + n('m_harpoon'), '⇧' + n('m_skyhunter'), '⇧' + n('m_asroc'), n('m_hammer')],
    special: 'SPC', up: n('upgrade'), sell: n('sell'), lane: n('laneUp') + '/' + n('laneDown'), pad: n('padPrev') + '/' + n('padNext'), base: n('baseUp'), volley: n('volley') };
}
rebuildKeys();

const HUD = {
  regions: [], mouse: { x: -1, y: -1 }, popup: null, hoverTip: null,

  humanSides() { return Game.G ? Game.localSides().map(i => Game.G.sides[i]) : []; },

  draw(ctx) {
    const G = Game.G; if (!G || G.cfg.demo) return;
    this.regions = []; this.hoverMissile = null;
    this.hoverTip = null;
    this.drawTop(ctx);
    for (const side of G.sides) {
      if (Game.isLocal(side.i)) Game.withCrew(side, Game.localCrew, () => this.drawPanel(ctx, side));
      else this.drawPanel(ctx, side);
    }
    // banners
    let by = FIELD_TOP + 44;
    this.tutRect = null;
    if (G.tut && G.tut.i < TUTORIAL.length && Game.isLocal(0)) {
      if (!this.popup) this.drawTutorialPointer(ctx);
      by = this.drawTutorialBanner(ctx, by - 30) + 40;
    }
    if (G.banner) by = this.drawBanner(ctx, G.banner.text, by, '#0f2533', '#9fe3ff', clamp(G.banner.t, 0, 1)) + 34;
    if (G.alert && (G.alert.side == null || Game.isLocal(G.alert.side))) this.drawBanner(ctx, G.alert.text, by, '#3a1210', '#ffb3a8', clamp(G.alert.t * 2, 0, 1), true);
    this.drawTargeting(ctx);
    this.checkHints(); this.drawHint(ctx);
    if (this.popup) this.drawPopup(ctx);
    // ui toasts
    for (const t of G.texts) if (t.ui) {
      ctx.globalAlpha = clamp(t.t / t.max * 3, 0, 1);
      ctx.font = 'bold 22px Rivet, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; const w = ctx.measureText(t.text).width + 30;
      ctx.fillRect(t.x - w / 2, t.y - 24, w, 34);
      ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
      ctx.globalAlpha = 1;
    }
    if (G.over && G.result) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
      const hs = this.humanSides();
      const txt = hs.length === 1 ? (G.result.winner === hs[0].i ? 'VICTORY' : 'DEFEAT') : 'PLAYER ' + (G.result.winner + 1) + ' WINS';
      ctx.font = 'bold 110px Rivet, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#000'; ctx.fillText(txt, W / 2 + 5, H / 2 + 5);
      ctx.fillStyle = txt === 'DEFEAT' ? '#ff6a5a' : '#ffd36b'; ctx.fillText(txt, W / 2, H / 2);
    }
    if (this.helpCard) this.drawTip(ctx, this.helpCard);
    else if (this.helpMode) { const m = this.mouse; if (m.x >= 0) this.drawTip(ctx, { x: m.x, y: m.y, lines: ['Help', this.touch ? 'Tap anything to learn about it' : 'Click anything to learn about it · Esc cancels'] }); }
    else if (this.hoverTip && !this.popup) this.drawTip(ctx, this.hoverTip);
  },
  // on touch screens a long press does what right-click does, and the wheel / A D volley pick is the − / + buttons
  touchTip(lines) {
    if (!this.touch || !lines) return lines;
    return lines.map(t => typeof t !== 'string' ? t : t.replace(/Wheel \/ A D: volley/g, '− / +: volley')
      .replace(/Right-click/g, 'Hold').replace(/right-click/g, 'hold').replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap'));
  },
  // help mode: what is under the click (a button's own tooltip, a unit, a building or the sea)
  helpAt(x, y) {
    const G = Game.G;
    for (let i = this.regions.length - 1; i >= 0; i--) { const r = this.regions[i]; if (r.tip && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h && !/^Help/.test(r.tip[0])) return r.tip; }
    const vw = Game.viewer();
    let best = null, bd = 60;
    for (const s of G.ships) { if (s.dead || (vw != null && !Game.visibleTo(vw, s))) continue; const p = s.domain === 'air' ? Game.airPose(s) : s, d = Math.hypot(p.x - x, p.y - y) - (s.dr || s.r); if (d < bd) { bd = d; best = s; } }
    if (best) {
      const h = HULLS[best.hull], st = best.design ? designStats(best.design) : null;
      if (best.boss) { const BD = G.bossDef || BOSS; return [BD.name, 'The enemy flagship. Break its modules (bars on the boss bar), then sink the hull.', 'Phase 2 at half health: faster, with a telegraphed special attack.']; }
      return [(best.design ? best.design.name : h.name) + (Game.isLocal(best.side) ? '' : ' (enemy)'), h.name + ' · ' + h.desc, st ? 'Hull ' + Math.round(best.hp) + ' / ' + Math.round(best.maxhp) + ' · Speed ' + st.speed + ' · Cost ' + st.cost : ''].filter(Boolean);
    }
    for (const side of G.sides) for (const b of side.buildings) {
      if (vw != null && !Game.knowsBuilding(vw, b)) continue;
      if (Math.hypot(b.x - x, b.y - y) < (b.kind === 'hq' ? 64 : 30)) {
        if (b.kind === 'hq') return ['Command Bunker Lv' + side.baseLvl + (Game.isLocal(side.i) ? '' : ' (enemy)'), 'Sink it to win. Its own guns and artillery defend the shore.', 'HP ' + Math.ceil(b.hp) + ' / ' + b.maxhp];
        const B = BUILDINGS[b.kind]; return [B.name + ' Lv' + b.lvl + (Game.isLocal(side.i) ? '' : ' (enemy)'), B.desc];
      }
    }
    if (y > FIELD_TOP && y < FIELD_BOT) {
      if (Math.abs(x - W / 2) < 30) return ['Center line', 'Have a unit past it for +' + FORWARD_BONUS + ' supply / second. Green: you have the bonus.'];
      return ['Sea lane ' + (Math.floor((y - FIELD_TOP) / G.laneH) + 1), 'Click to pick this lane · right-click to aim artillery · Space fires your volley here'];
    }
    return null;
  },
  // enemy panel: what your Spy Office reveals (Lv2 supply, Lv3 research + missiles)
  drawIntel(ctx, side, xr, y) {
    const vw = Game.viewer(); if (vw == null || vw === side.i) return;
    const L = Game.spyLevel(Game.G.sides[vw]); if (L < 2) return;
    const parts = ['$ ' + Math.floor(side.supply)];
    if (L >= 3) {
      const rs = side.research.cur; parts.push(rs ? RESEARCH[rs.id].name + ' ' + Math.floor(rs.t / rs.total * 100) + '%' : 'No research');
      const mk = MISSILE_ORDER.map(k => [k, Game.loadedCount(side, k)]).filter(a => a[1]); parts.push(mk.length ? mk.map(([k, n]) => n + ' ' + MISSILES[k].name).join(', ') : 'No missiles');
    }
    ctx.font = '15px Relay, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffd36b';
    let t = parts.join('  ·  '); while (ctx.measureText(t).width > 560 && t.length > 10) t = t.slice(0, -2);
    ctx.fillText(t, xr, y);
  },

  drawTargeting(ctx) {
    const G = Game.G, m = this.mouse;
    if (this.place) {
      const inside = m.y > FIELD_TOP && m.y < FIELD_BOT && m.x > COAST && m.x < W - COAST;
      const d = G.sides[this.place.side].crew[Game.localCrew].designs[this.place.slot];
      ctx.strokeStyle = 'rgba(255,226,122,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
      if (inside) { ctx.beginPath(); ctx.moveTo(m.x, FIELD_TOP + 6); ctx.lineTo(m.x, FIELD_BOT - 6); ctx.stroke(); }
      ctx.setLineDash([]);
      this.cursorChip(ctx, d.name, '#ffe27a');
    }
    if (this.moveAir) {
      const s = G.ships.find(o => o.id === this.moveAir.id && !o.dead);
      if (!s) this.moveAir = null;
      else {
        ctx.strokeStyle = 'rgba(255,226,122,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
        ctx.beginPath(); ctx.moveTo(s.px, FIELD_TOP + 6); ctx.lineTo(s.px, FIELD_BOT - 6); ctx.stroke();
        const inside = m.y > FIELD_TOP && m.y < FIELD_BOT && m.x > COAST && m.x < W - COAST;
        if (inside) { ctx.strokeStyle = 'rgba(255,226,122,0.95)'; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(m.x, FIELD_TOP + 6); ctx.lineTo(m.x, FIELD_BOT - 6); ctx.stroke(); }
        ctx.setLineDash([]);
        const p = Game.airPose(s); ctx.strokeStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(p.x, p.y, (s.dr || s.r) + 10, 0, TAU); ctx.stroke();
        this.cursorChip(ctx, HULLS[s.hull].name, '#ffe27a');
      }
    }
    if (this.mAim) {
      const M = MISSILES[this.mAim.key] || { name: 'Volley', radius: 90 };
      if (m.y > FIELD_TOP && m.y < FIELD_BOT) {
        ctx.strokeStyle = '#ffb03c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(m.x, m.y, M.lock ? MISSILE_LOCK : M.radius, 0, TAU); ctx.stroke();
        ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(m.x - 70, m.y); ctx.lineTo(m.x + 70, m.y); ctx.moveTo(m.x, m.y - 70); ctx.lineTo(m.x, m.y + 70); ctx.stroke(); ctx.setLineDash([]);
        if (M.lock) {   // the target a homing missile would lock onto
          let best = null, bd = MISSILE_LOCK;
          for (const s of G.ships) { if (s.dead || s.side === this.mAim.side || s.domain !== M.lock || !Game.visibleTo(this.mAim.side, s)) continue; const d = Math.hypot(s.x - m.x, s.y - m.y); if (d < bd) { bd = d; best = s; } }
          if (best) { const br = best.dr || best.r; ctx.strokeStyle = "#ff5a3c"; ctx.lineWidth = 3; ctx.strokeRect(best.x - br - 8, best.y - br - 8, br * 2 + 16, br * 2 + 16); }
        }
      }
      this.cursorChip(ctx, M.name, '#ffd08a');
    }
    if (this.aim) {
      const side = G.sides[this.aim.side], b = side.pads[this.aim.pad].b;
      if (!b) { this.aim = null; return; }
      // the range line brightens while aiming (Game.drawArtyRanges); the cursor gets the small gun-sight
      if (m.y > FIELD_TOP && m.y < FIELD_BOT) ctx.drawImage(Game.sightSprite(), m.x - 32, m.y - 32);
      this.cursorChip(ctx, BUILDINGS.arty.name, '#ffb3a8');
    }
  },
  // small chip that follows the cursor while aiming: what is being placed, then [LMB] set  [RMB] cancel
  cursorChip(ctx, name, col) {
    const m = this.mouse; if (m.x < 0) return;
    ctx.font = 'bold 16px Relay, sans-serif';
    const nw = ctx.measureText(name).width, w = nw + 200, h = 34;
    const x = clamp(m.x + 22, 4, W - w - 4), y = clamp(m.y + 22, FIELD_TOP + 4, H - h - 4);
    ctx.fillStyle = 'rgba(8,14,20,0.92)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.textAlign = 'left'; ctx.fillStyle = col; ctx.fillText(name, x + 10, y + 23);
    let cx = x + 18 + nw;
    this.keyCap(ctx, 'LMB', cx, y + 5, 44, 24); ctx.font = '14px Relay, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#d6e2ea'; ctx.fillText('set', cx + 48, y + 22);
    cx += 76; this.keyCap(ctx, 'RMB', cx, y + 5, 44, 24); ctx.font = '14px Relay, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#d6e2ea'; ctx.fillText('cancel', cx + 48, y + 22);
  },
  drawBanner(ctx, text, y, bg, fg, a, bold) {
    ctx.globalAlpha = a;
    ctx.font = (bold ? 'bold 26px' : '22px') + ' Relay, sans-serif'; ctx.textAlign = 'center';
    const maxW = 1120, words = text.split(' '), lines = [];
    let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    lines.push(cur);
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 60, lh = 30, h = lines.length * lh + 16;
    ctx.fillStyle = bg; ctx.fillRect(W / 2 - w / 2, y - 30, w, h);
    ctx.strokeStyle = fg; ctx.globalAlpha = a * 0.6; ctx.strokeRect(W / 2 - w / 2, y - 30, w, h); ctx.globalAlpha = a;
    ctx.fillStyle = fg; lines.forEach((l, i) => ctx.fillText(l, W / 2, y + i * lh));
    ctx.globalAlpha = 1;
    return y - 30 + h;
  },

  region(x, y, w, h, opts) {
    const r = Object.assign({ x, y, w, h }, opts);
    this.regions.push(r);
    const m = this.mouse;
    r.hover = m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
    if (r.hover && r.tip) this.hoverTip = { x: m.x, y: m.y, lines: this.touchTip(r.tip), design: r.design || null };
    return r;
  },

  // boss bar: name, phase, total HP and one pip per module, across the top of the sea
  drawBossBar(ctx) {
    const G = Game.G, s = G.ships.find(q => q.boss && !q.dead); if (!s) return;
    const BD = G.bossDef || BOSS, w = 560, x = W / 2 - w / 2, y = FIELD_TOP + 8, p2 = s.phase === 2;
    const f = clamp(Game.bossTotal(s) / Game.bossMax(s), 0, 1), pulse = p2 ? 0.75 + 0.25 * Math.sin(G.time * 6) : 1;
    ctx.fillStyle = 'rgba(6,4,6,0.82)'; ctx.fillRect(x - 10, y - 2, w + 20, s.parts ? 46 : 38);
    ctx.strokeStyle = p2 ? '#ff4a3a' : '#a04a3a'; ctx.lineWidth = 2; ctx.strokeRect(x - 9, y - 1, w + 18, s.parts ? 44 : 36);
    ctx.font = 'bold 17px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = p2 ? '#ff6a5a' : '#ffb3a8';
    ctx.fillText(BD.name + (p2 ? '  ·  PHASE II' : ''), W / 2, y + 15);
    ctx.fillStyle = '#1a0a08'; ctx.fillRect(x, y + 21, w, 9);
    ctx.globalAlpha = pulse; ctx.fillStyle = p2 ? '#ff3a2a' : '#d8483a'; ctx.fillRect(x, y + 21, w * f, 9); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + w * (BD.phase2At || 0.5) - 1, y + 19, 2, 13);   // phase-2 mark
    if (s.parts) {
      const n = s.parts.length, pw = (w - (n - 1) * 6) / n;
      s.parts.forEach((P, k) => {
        const px = x + k * (pw + 6);
        ctx.fillStyle = '#120806'; ctx.fillRect(px, y + 34, pw, 5);
        if (!P.dead) { ctx.fillStyle = P.kind === 'engine' ? '#7fd0e8' : P.kind === 'hangar' ? '#c9a8ff' : '#ffb03c'; ctx.fillRect(px, y + 34, pw * clamp(P.hp / P.maxhp, 0, 1), 5); }
      });
    }
  },
  drawTop(ctx) {
    const G = Game.G;
    this.drawBossBar(ctx);
    G.sides.forEach(side => {
      const x0 = side.i === 0 ? 20 : W - 20 - 700; const bw = 700;
      const f = clamp(side.hq.hp / side.hq.maxhp, 0, 1);
      ctx.fillStyle = '#05090c'; ctx.fillRect(x0, 34, 700, 18);
      ctx.fillStyle = side.i === 0 ? '#2aa6d8' : '#d8483a';
      if (side.i === 0) ctx.fillRect(x0 + 2, 36, 696 * f, 14); else ctx.fillRect(x0 + 2 + 696 * (1 - f), 36, 696 * f, 14);
      ctx.font = 'bold 22px Rivet, sans-serif'; ctx.textAlign = side.i === 0 ? 'left' : 'right';
      ctx.fillStyle = side.color.color;
      const label = (G.cfg.coop && side.crew.length > 1 ? 'YOU + ALLY · ' : Game.net ? (Game.isLocal(side.i) ? 'YOU · ' : 'OPPONENT · ') : '') + side.name.toUpperCase();
      ctx.fillText(label, side.i === 0 ? x0 : x0 + 700, 26);
      ctx.font = '16px Relay, sans-serif'; ctx.fillStyle = '#c9d6de'; ctx.textAlign = side.i === 0 ? 'right' : 'left';
      ctx.fillText('BASE LV' + side.baseLvl + '  ' + Math.ceil(Math.max(0, side.hq.hp)) + ' / ' + side.hq.maxhp, side.i === 0 ? x0 + 700 : x0, 26);
    });
    // clock
    ctx.textAlign = 'center';
    let clock = G.time;
    if (G.cfg.objective === 'survive') clock = Math.max(0, G.cfg.survive - G.time);
    const mm = Math.floor(clock / 60), ss = Math.floor(clock % 60);
    const ot = G.otMul > 1.001;
    ctx.font = 'bold 30px Rivet, sans-serif'; ctx.fillStyle = ot ? '#ff6a5a' : G.cfg.objective === 'survive' ? '#ffd36b' : '#e8f0f4';
    ctx.fillText(mm + ':' + (ss < 10 ? '0' : '') + ss, W / 2, 34);
    // Rising Tide chip: wave icon + current bunker damage multiplier (pulses red)
    if (ot) {
      const ic = Game.icon('tide'), cx = W / 2 + 48;
      this.region(cx, 12, 84, 40, { tip: ['Rising Tide x' + G.otMul.toFixed(1), 'Both bunkers take x' + G.otMul.toFixed(1) + ' damage and flood', 'Both sides earn x' + (G.otInc || 1).toFixed(2)] });
      ctx.fillStyle = 'rgba(90,18,14,' + (0.55 + 0.25 * Math.sin(G.time * 5)) + ')'; ctx.fillRect(cx, 14, 84, 36);
      ctx.drawImage(ic, cx + 4, 32 - ic.height / 2);
      ctx.font = 'bold 18px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd0c8';
      ctx.fillText('x' + G.otMul.toFixed(1), cx + 8 + ic.width, 39);
      ctx.textAlign = 'center';
    }
    ctx.font = '14px Relay, sans-serif'; ctx.fillStyle = '#8fa4b2';
    ctx.fillText((G.cfg.title || '') + (Game.net && Online.rtt != null ? '  ·  ' + Online.rtt + ' ms' : ''), W / 2, 54);
    if (Game.net && Online.rtt != null) { ctx.fillStyle = Online.rtt < 120 ? '#5fe08a' : Online.rtt < 250 ? '#ffd36b' : '#ff6a5a'; ctx.beginPath(); ctx.arc(W / 2 - 120, 50, 4, 0, TAU); ctx.fill(); }
    // key binds help
    const hb = this.region(W / 2 + 184, 12, 40, 40, { act: () => { this.helpMode = !this.helpMode; this.helpCard = null; this.popup = null; }, tip: ['Help: click this, then click anything'] });
    ctx.fillStyle = this.helpMode ? '#4a3a16' : hb.hover ? '#2c4252' : '#18252f'; ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
    ctx.font = 'bold 24px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#d6e2ea'; ctx.fillText('?', hb.x + 20, hb.y + 29);
    // pause button
    const r = this.region(W / 2 + 160 - 22, 12, 40, 40, { act: () => UI.pause(), tip: ['Pause (Esc)'] });
    ctx.fillStyle = r.hover ? '#2c4252' : '#18252f'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#d6e2ea'; ctx.fillRect(r.x + 12, r.y + 10, 6, 20); ctx.fillRect(r.x + 23, r.y + 10, 6, 20);
  },

  drawPanel(ctx, side) {
    const G = Game.G, x0 = side.i * 960, y0 = FIELD_BOT + 4;
    ctx.fillStyle = side.i === 0 ? '#0f1b24' : '#1d1414'; ctx.fillRect(x0 + 4, y0 + 2, 952, H - y0 - 6);
    ctx.fillStyle = side.color.color; ctx.fillRect(x0 + 4, y0 + 2, 952, 3);
    if (!Game.isLocal(side.i)) { this.drawEnemyPanel(ctx, side, x0, y0); return; }
    const K = KEYLABEL[0];
    // header: supply, income, lane, slots, units
    ctx.textAlign = 'left'; ctx.font = 'bold 30px Rivet, sans-serif'; ctx.fillStyle = '#ffd36b';
    ctx.fillText(Math.floor(side.supply), x0 + 22, y0 + 38);
    const sw = ctx.measureText(Math.floor(side.supply) + '').width;
    ctx.font = '16px Relay, sans-serif'; ctx.fillStyle = '#c7b07a';
    ctx.fillText('+' + Game.income(side).toFixed(1) + '/s', x0 + 30 + sw, y0 + 37);
    if (Game.forward(side)) { const iw = ctx.measureText('+' + Game.income(side).toFixed(1) + '/s').width; ctx.font = 'bold 13px Rivet, sans-serif'; ctx.fillStyle = '#ffd36b'; ctx.fillText('▶+' + FORWARD_BONUS, x0 + 38 + sw + iw, y0 + 37); this.region(x0 + 34 + sw + iw, y0 + 22, 40, 20, { tip: ['Forward bonus +' + FORWARD_BONUS + '/s', 'A unit of yours is past the middle'] }); }
    const open = Game.slotCount(side);
    ctx.textAlign = 'right'; ctx.fillStyle = '#9fb3c0';
    // ship cards
    const cw = open <= 6 ? 96 : Math.floor((604 - (open - 1) * 4) / open), gap = open <= 6 ? 5 : 4;
    this.cardRects = [];
    for (let k = 0; k < open; k++) { this.cardRects[k] = { x: x0 + 14 + k * (cw + gap), y: y0 + 52, w: cw, h: 138 }; this.drawShipCard(ctx, side, k, x0 + 14 + k * (cw + gap), y0 + 52, K.ships[k], cw); }
    if (open < FLEET_SLOTS && open <= 5 && side.tech.has('bureau')) {
      const x = x0 + 14 + open * (cw + gap), w = Math.min(96, 618 - (x - x0) - 4);
      ctx.strokeStyle = '#2b3a45'; ctx.setLineDash([5, 5]); ctx.strokeRect(x + 1, y0 + 53, w - 2, 136); ctx.setLineDash([]);
      ctx.fillStyle = '#5b6b75'; ctx.font = 'bold 26px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('+2', x + w / 2, y0 + 126);
      this.region(x, y0 + 52, w, 138, { tip: ['More design slots', 'Design Bureau (L): +2 / +4 / +6 slots.'] });
    }
    // missiles
    // missiles: five fixed slots (locked ones show dim with the Bunker level they need)
    const anyM = MISSILE_ORDER.some(k => side.tech.has(k));
    MISSILE_ORDER.forEach((key, k) => { if (side.tech.has(key)) this.drawMissileBtn(ctx, side, key, x0 + 630 + (k % 4) * 80, y0 + 6 + (k >> 2) * 58, K.missiles[k]); });
    if (anyM) this.drawVolleyBtn(ctx, side, x0 + 630, y0 + 122);
    // bottom row: Command Bunker and Research
    this.drawBaseBtn(ctx, side, x0 + 630, y0 + 148);
    if (side.tech.has('lab')) this.drawResearchChip(ctx, side, x0 + 772, y0 + 148);
    if (G.specialOn) this.drawSpecialBtn(ctx, side, x0 + 630, anyM ? y0 + 96 : y0 + 12, K.special);
    if (side.crew.length > 1) {
      const ally = 1 - side.ac, ac = side.crew[ally];
      const ab = side.queue.filter(q => (q.crew || 0) === ally).length + Game.factories(side).filter(f => f.job && (f.job.crew || 0) === ally).length;
      ctx.font = '14px Relay, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffe27a'; ctx.textAlign = 'right'; ctx.fillText('ALLY  L' + (ac.lane + 1) + '  ·  ' + ab + ' building', x0 + 610, y0 + 16);
    }
  },

  // Command Bunker: bunker art, level and pips, then the upgrade cost / progress bar
  drawBaseBtn(ctx, side, x, y) {
    const cap = Math.min(BASE.hp.length, side.maxBase || BASE.hp.length);
    const max = side.baseLvl >= cap, cost = max ? 0 : BASE.cost[side.baseLvl - 1];
    const busy = side.baseUpT > 0, w = 138, h = 48, ok = !max && !busy && side.supply >= cost;
    const r = this.region(x, y, w, h, { act: max ? null : () => Game.cmd(side.i, 'baseUp'), tip: max ? ['Command Bunker Lv' + side.baseLvl + ' (max' + (cap < BASE.hp.length ? ' this mission' : '') + ')'] : ['Upgrade Command Bunker to Lv' + (side.baseLvl + 1) + ' — ' + cost + ' supply  [U]', 'Base HP ' + Math.round(side.hqBase * BASE.hp[side.baseLvl] / BASE.hp[0]), 'Unlocks: ' + BASE.unlocks[side.baseLvl]] });
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, r.hover && !max ? '#2f4428' : '#22301f'); g.addColorStop(1, '#141c13');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ok ? '#9fd36b' : busy ? '#6f9a4a' : '#34444f'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, 40, h - 6); ctx.clip(); ctx.translate(x + 23, y + h / 2);
    ctx.scale(0.3, 0.3); Game.drawBuilding(ctx, Object.assign(this.fakeB('hq', side), { kind: 'hq', lvl: side.baseLvl, angs: [0, 0], noArty: true }), side); ctx.restore();
    const tx = x + 48;
    ctx.textAlign = 'left'; ctx.font = 'bold 17px Rivet, sans-serif'; ctx.fillStyle = '#e8f0f4'; ctx.fillText('Lv' + side.baseLvl, tx, y + 21);
    for (let k = 0; k < BASE.hp.length; k++) { ctx.fillStyle = k < side.baseLvl ? '#9fd36b' : k < cap ? '#2c3b2a' : '#1a1f1a'; ctx.fillRect(tx + 38 + k * 9, y + 10, 7, 11); }
    if (busy) {
      const tot = side.baseUpTot || BASE.time[side.baseLvl - 1], f = clamp(1 - side.baseUpT / tot, 0, 1);
      ctx.fillStyle = '#0b120a'; ctx.fillRect(tx, y + 29, w - 54, 11); ctx.fillStyle = '#9fd36b'; ctx.fillRect(tx, y + 29, (w - 54) * f, 11);
      ctx.font = 'bold 11px Rivet, sans-serif'; ctx.fillStyle = '#0b120a'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(side.baseUpT) + 's', tx + (w - 54) / 2, y + 39);
    } else if (max) { ctx.font = 'bold 13px Rivet, sans-serif'; ctx.fillStyle = '#7f95a3'; ctx.fillText('MAX', tx, y + 40); }
    else {
      ctx.fillStyle = ok ? '#9fd36b' : '#5b6b5a'; ctx.beginPath(); ctx.moveTo(tx + 6, y + 28); ctx.lineTo(tx + 12, y + 35); ctx.lineTo(tx + 8, y + 35); ctx.lineTo(tx + 8, y + 41); ctx.lineTo(tx + 4, y + 41); ctx.lineTo(tx + 4, y + 35); ctx.lineTo(tx, y + 35); ctx.closePath(); ctx.fill();
      ctx.font = 'bold 15px Rivet, sans-serif'; ctx.fillStyle = side.supply >= cost ? '#ffd36b' : '#ff7a6a'; ctx.fillText(cost, tx + 16, y + 41);
      ctx.fillStyle = '#05090c'; ctx.fillRect(x + w - 19, y + h - 20, 15, 15); ctx.fillStyle = '#e8f0f4'; ctx.font = 'bold 11px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(KEYLABEL[0].base || 'U', x + w - 11.5, y + h - 8);
    }
  },
  // Volley bar: MAX picks every loaded strike missile (again: none), then fire the picks toward the artillery aim
  drawVolleyBtn(ctx, side, x, y) {
    const h = 22, sel = this.volleySel(side.i), at = Game.artyAimPoint(side);
    let total = 0, all = true;
    for (const k of MISSILE_ORDER) { if (MISSILES[k].intercept || Game.canMissile(side, k) !== 'ok') continue; const n = Game.loadedCount(side, k), p = Math.min(sel[k] | 0, n); total += p; if (p < n) all = false; }
    const mx = this.region(x, y, 56, h, { act: () => { for (const k of MISSILE_ORDER) if (!MISSILES[k].intercept) sel[k] = all && total ? 0 : Game.loadedCount(side, k); }, tip: [all && total ? 'Clear the volley' : 'Every loaded missile'] });
    ctx.fillStyle = mx.hover ? '#4a3a20' : '#2a2014'; ctx.fillRect(x, y, 56, h); ctx.strokeStyle = '#a07a3a'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, 54, h - 2);
    ctx.font = 'bold 12px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe2a8'; ctx.fillText(all && total ? 'NONE' : 'MAX', x + 28, y + 15);
    const vx = x + 60, w = 256, ok = total > 0;
    const r = this.region(vx, y, w, h, { act: () => this.startVolleyAim(side.i), tip: ['Volley — fire the picked missiles', 'Space / Enter: at the mouse · Click: then click a target', 'Hammerfall always hits the bunker'] });
    ctx.fillStyle = ok ? (r.hover ? '#5a2e18' : '#3a1f10') : '#16110c'; ctx.fillRect(vx, y, w, h);
    ctx.strokeStyle = ok ? '#ff8a4a' : '#2e261e'; ctx.lineWidth = 2; ctx.strokeRect(vx + 1, y + 1, w - 2, h - 2);
    ctx.font = 'bold 13px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = ok ? '#ffd9b8' : '#6f6458';
    ctx.fillText('VOLLEY  ×' + total, vx + (w - 44) / 2, y + 16);
    ctx.fillStyle = '#05090c'; ctx.fillRect(vx + w - 44, y + 4, 40, 14); ctx.fillStyle = '#e8f0f4'; ctx.font = 'bold 10px Rivet, sans-serif'; ctx.fillText(KEYLABEL[0].volley || 'SPC', vx + w - 24, y + 15);
  },
  // Research: flask, the project's name and a progress bar (or a gold "pick a project" prompt)
  drawResearchChip(ctx, side, x, y) {
    const w = 174, h = 48, rs = side.research.cur, rate = Game.labRate(side), has = side.tech.has('lab');
    const tip = rate ? (rs ? ['Researching ' + RESEARCH[rs.id].name, Math.ceil((rs.total - rs.t) / rate) + 's left  [T]'] : ['Research idle — click or T to pick a project']) : ['Research', 'Build a Research Lab (K) to unlock big upgrades'];
    const r = this.region(x, y, w, h, { tip, act: has ? () => UI.researchPanel(side.i) : null });
    const idle = rate && !rs, pulse = idle ? 0.55 + 0.45 * Math.sin(performance.now() / 300) : 1;
    ctx.fillStyle = r.hover ? '#2a2140' : '#1c1630'; ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = pulse; ctx.strokeStyle = rs ? '#b98cff' : idle ? '#ffd36b' : '#34444f'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); ctx.globalAlpha = 1;
    // test tube icon (pixel art), dimmed with no lab
    const cx = x + 20, cy = y + 24, ri = IMG.ui && IMG.ui.research;
    if (ri && ri.naturalWidth) { ctx.globalAlpha = rate ? 1 : 0.35; ctx.imageSmoothingEnabled = false; ctx.drawImage(ri, cx - 16, cy - 16, 32, 32); ctx.globalAlpha = 1; }
    else {
    ctx.fillStyle = rate ? '#e2d2ff' : '#4b5964';
    ctx.fillRect(cx - 3, cy - 13, 6, 9); ctx.beginPath(); ctx.moveTo(cx - 5, cy - 4); ctx.lineTo(cx + 5, cy - 4); ctx.lineTo(cx + 11, cy + 11); ctx.lineTo(cx - 11, cy + 11); ctx.closePath(); ctx.fill();
    if (rate) { ctx.fillStyle = rs ? '#b98cff' : '#ffd36b'; ctx.beginPath(); ctx.moveTo(cx - 8, cy + 3); ctx.lineTo(cx + 8, cy + 3); ctx.lineTo(cx + 11, cy + 11); ctx.lineTo(cx - 11, cy + 11); ctx.closePath(); ctx.fill(); }
    }
    const tx = x + 40, bw = w - 48;
    ctx.textAlign = 'left'; ctx.font = 'bold 13px Relay, sans-serif';
    let label = !rate ? 'Research' : rs ? RESEARCH[rs.id].name : 'Pick a project';
    while (ctx.measureText(label).width > bw && label.length > 4) label = label.slice(0, -2) + '…';
    ctx.fillStyle = rs ? '#efe6ff' : idle ? '#ffd36b' : '#7f8a99'; ctx.fillText(label, tx, y + 19);
    ctx.fillStyle = '#0b0816'; ctx.fillRect(tx, y + 27, bw, 12);
    if (rs) {
      const f = clamp(rs.t / rs.total, 0, 1); ctx.fillStyle = '#b98cff'; ctx.fillRect(tx, y + 27, bw * f, 12);
      ctx.font = 'bold 10px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText(rate ? Math.ceil((rs.total - rs.t) / rate) + 's' : '', tx + bw / 2, y + 37);
    } else { ctx.font = '10px Relay, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#8f86a8'; ctx.fillText(rate ? Object.keys(side.research.done).length + ' / ' + RESEARCH_ORDER.length + ' done' : 'Needs a Research Lab', tx + bw / 2, y + 37); }
  },
  drawFactoryChip(ctx, side, f, x, y) {
    const w = 44, h = 64, j = f.job;
    const tip = [BUILDINGS[f.kind].name + ' Lv' + f.lvl + ' (' + BUILDINGS[f.kind].speed[f.lvl - 1] + 'x)', j ? 'Building ' + j.d.name + ' → lane ' + (j.lane + 1) + ' (' + Math.ceil(j.total - j.t) + 's)' : 'Idle'];
    const r = this.region(x, y, w, h, { tip: j ? tip.concat(['Click to cancel (full refund)']) : tip, act: j ? () => Game.cmd(side.i, 'cancel', f.pad) : null });
    ctx.fillStyle = r.hover && j ? '#3a2420' : '#162531'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = j ? '#7fd0e8' : '#34444f'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.save(); ctx.translate(x + w / 2, y + 22); ctx.scale(0.4, 0.4); Game.drawBuilding(ctx, this.fakeB(f.kind, side), side); ctx.restore();
    if (j) {
      ctx.fillStyle = '#0b1218'; ctx.fillRect(x + 4, y + 46, w - 8, 6);
      ctx.fillStyle = '#7fd0e8'; ctx.fillRect(x + 4, y + 46, (w - 8) * clamp(j.t / j.total, 0, 1), 6);
      ctx.font = '11px Relay, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#cfdbe3';
      ctx.fillText('L' + (j.lane + 1), x + w / 2, y + 62);
    } else { ctx.font = '11px Relay, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#5b6b75'; ctx.fillText('idle', x + w / 2, y + 62); }
  },

  drawEnemyPanel(ctx, side, x0, y0) {
    const G = Game.G;
    ctx.textAlign = 'left'; ctx.font = 'bold 26px Rivet, sans-serif'; ctx.fillStyle = side.color.color;
    ctx.fillText('ENEMY DESIGNS', x0 + 22, y0 + 38);
    const nw = ctx.measureText('ENEMY DESIGNS').width;
    ctx.font = '16px Relay, sans-serif'; ctx.fillStyle = '#c9b6b2';
    let info = '';
    if (G.cfg.bossEvery) { const boss = G.ships.find(s => s.boss), bn = (G.bossDef || BOSS).name; info = (boss ? bn + ' lane ' + (boss.lane + 1) + ' ' + Math.ceil(Game.bossTotal(boss)) + (boss.phase === 2 ? ' II' : '') : bn + ' in ' + Math.ceil(G.bossT) + 's'); }
    ctx.fillText(info, x0 + 36 + nw, y0 + 37);
    this.drawIntel(ctx, side, x0 + 940, y0 + 37);
    // their active designs, drawn like ours; hover for the stat bars, right-click for the full card
    const open = Math.min(side.designs.length, Game.slotCount(side));
    const cw = open <= 9 ? 96 : Math.floor((924 - (open - 1) * 4) / open), gap = open <= 9 ? 5 : 4;
    for (let k = 0; k < open; k++) { const d = side.designs[k]; if (d) this.drawEnemyCard(ctx, side, k, d, x0 + 14 + k * (cw + gap), y0 + 52, cw, 138); }
  },
  drawEnemyCard(ctx, side, k, d, x, y, w, h) {
    const st = designStats(d), hh = HULLS[d.hull], ok = designValid(d, side.tech), small = w < 80;
    const r = this.region(x, y, w, h, { design: d, act: () => UI.enemyDesign(side.i, k), ract: () => UI.enemyDesign(side.i, k),
      tip: [d.name + ' — ' + hh.name + (hh.super ? '' : ' ' + TIER_NAMES[st.tier - 1]), 'Cost ' + st.cost + ' · Hull ' + st.hp + ' · Speed ' + st.speed, 'Right-click for the full card'] });
    ctx.fillStyle = r.hover ? '#3a2424' : '#261818'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ok ? side.color.color : '#4a3434'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.save(); if (!ok) ctx.globalAlpha = 0.45;
    const sc = (hh.width > 70 ? 0.5 : hh.len > 110 ? 0.46 : 0.52) * (small ? Math.max(0.62, w / 96) : 1);
    drawShipModel(ctx, d, x + w / 2, y + 58, sc, -Math.PI / 2 * side.dir, TEAM[side.i].hullColor, null, null, { t: Game.G ? Game.G.time : 0 });
    if (d.tier > 1) { ctx.font = 'bold 12px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd36b'; ctx.fillText(TIER_NAMES[d.tier - 1], x + 28, y + 19); }
    if (hh.domain !== 'sea') ctx.drawImage(Game.icon(hh.domain), x + 4, y + 28);
    ctx.restore();
    // Bunker tier badge where our cards show the hotkey
    ctx.fillStyle = '#ffd36b'; ctx.fillRect(x + 4, y + 4, 20, 20);
    ctx.fillStyle = '#05090c'; ctx.textAlign = 'center'; ctx.font = 'bold 13px Rivet, sans-serif'; ctx.fillText('B' + st.baseReq, x + 14, y + 19);
    ctx.font = (small ? '12px' : '14px') + ' Relay, sans-serif'; ctx.fillStyle = '#e4d3cf';
    let nm = d.name; if (small) while (nm.length > 3 && ctx.measureText(nm).width > w - 6) nm = nm.slice(0, -1);
    ctx.fillText(nm, x + w / 2, y + 104);
    ctx.font = 'bold ' + (small ? 14 : 16) + 'px Rivet, sans-serif'; ctx.fillStyle = '#ffd36b'; ctx.fillText(st.cost, x + w / 2, y + 126);
  },
  // ✗ can't hit, ✓ hits, ★ super effective — drawn, so they look the same on every machine
  hitMark(ctx, cx, cy, m) {
    ctx.save(); ctx.lineWidth = 2; ctx.lineCap = 'round';
    if (!m) { ctx.strokeStyle = '#e0574a'; ctx.beginPath(); ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx + 4, cy + 4); ctx.moveTo(cx + 4, cy - 4); ctx.lineTo(cx - 4, cy + 4); ctx.stroke(); }
    else if (m < CRIT) { ctx.strokeStyle = '#6fdc7a'; ctx.beginPath(); ctx.moveTo(cx - 5, cy); ctx.lineTo(cx - 1, cy + 4); ctx.lineTo(cx + 5, cy - 5); ctx.stroke(); }
    else {
      ctx.fillStyle = '#ffd36b'; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 2.6 : 6; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  },

  designTip(d) {
    const st = designStats(d), h = HULLS[d.hull];
    const lines = [d.name + ' — ' + h.name + ' ' + (h.super ? 'SUPER' : TIER_NAMES[st.tier - 1]) + ' (' + DOMAINS[h.domain] + ')', 'Cost ' + st.cost + ' · Build ' + st.build + 's (general) · Hull ' + st.hp + ' · Speed ' + st.speed,
      (ENGINES[d.engine] || ENGINES.diesel).name + ' · ' + (ARMORS[d.armor] || ARMORS.none).name + (st.armor ? ' (-' + st.armor + '/hit)' : '') + ' · sight ' + st.vision,
      'Damage/s  ships ' + st.vs.sea + ' · subs ' + st.vs.sub + ' · air ' + st.vs.air + ' · shore ' + st.vs.shore];
    if (st.heal) lines.push('Repairs ' + st.heal + '/s');
    if (st.raid) lines.push('Raider: +' + Math.round(st.raid * 100) + '% of base damage as supply');
    const det = [st.radar ? 'Radar: sees aircraft to full sight' : '', st.sonar ? 'Sonar: sees subs to full sight' : '', st.stealth ? 'Radar-stealth' : '', st.jam ? 'Jammer: hides nearby ships and aircraft from radar' : '', st.flares ? 'Flares vs anti-air missiles' : ''].filter(Boolean);
    if (det.length) lines.push(det.join(' · '));
    lines.push(d.w.filter(w => w !== 'none').map(w => WEAPONS[w].name).join(', ') || 'Unarmed');
    const blind = st.blind.filter(k => k !== 'shore' || h.domain !== 'air');
    if (blind.length) lines.push('Cannot hit: ' + blind.map(k => DOMAINS[k]).join(', '));
    return lines;
  },

  drawShipCard(ctx, side, k, x, y, key, w) {
    w = w || 96;
    const d = side.designs[k], h = 138, small = w < 80;
    const st = d ? Game.canLaunch(side, k) : 'none';
    const extra = st === 'base' ? ['Needs base Lv' + designStats(d).baseReq] : st === 'factory' ? ['No factory can build this type'] : st === 'locked' ? ['Uses parts not yet unlocked'] : st === 'refit' ? ['Refitting — ready in ' + Math.ceil(side.refit[k]) + 's'] : d && Game.needsLine(d) ? ['Click, then click the water to place its patrol line'] : [];
    const r = this.region(x, y, w, h, { design: d || null, act: () => this.clickCard(side, k), ract: () => UI.refitPanel(side.i, k), tip: d ? this.designTip(d).concat(extra, ['Right-click: refit (' + REFIT_COST + ' supply, instant)']) : ['Empty slot — right-click to fit a design'] });
    const ok = st === 'ok';
    ctx.fillStyle = r.hover ? '#24394a' : '#162531'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ok ? side.color.color : '#34444f'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    // wrench (refit) button
    const ws = small ? 20 : 28;
    const wr = this.region(x + w - ws - 2, y + h - ws - 2, ws, ws, { act: () => UI.refitPanel(side.i, k), ract: () => UI.refitPanel(side.i, k), tip: ['Refit slot ' + (k + 1) + ' — ' + REFIT_COST + ' supply, instant', 'Or right-click the card (Shift + ' + key + ')'] });
    if (d) {
      ctx.save();
      if (!ok) ctx.globalAlpha = 0.45;
      const hh = HULLS[d.hull];
      const sc = (hh.width > 70 ? 0.5 : hh.len > 110 ? 0.46 : 0.52) * (small ? Math.max(0.62, w / 96) : 1);
      drawShipModel(ctx, d, x + w / 2, y + 58, sc, -Math.PI / 2 * side.dir, TEAM[side.i].hullColor, null, null, { t: Game.G ? Game.G.time : 0 });
      if (d.tier > 1) { ctx.font = 'bold 12px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd36b'; ctx.fillText(TIER_NAMES[d.tier - 1], x + 28, y + 19); }
      if (hh.domain !== 'sea') { const ic = Game.icon(hh.domain); ctx.drawImage(ic, x + 4, y + 28); }
      ctx.restore();
      const inProd = side.queue.filter(q => q.slot === k && (q.crew || 0) === side.ac).length + Game.factories(side).filter(f => f.job && f.job.slot === k && (f.job.crew || 0) === side.ac).length;
      if (inProd) { ctx.fillStyle = '#7fd0e8'; ctx.fillRect(x + w - 26, y + 4, 22, 16); ctx.fillStyle = '#05090c'; ctx.font = 'bold 12px Relay, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('×' + inProd, x + w - 15, y + 16); }
      ctx.textAlign = 'center';
      ctx.font = (small ? '12px' : '14px') + ' Relay, sans-serif'; ctx.fillStyle = '#dbe6ec';
      let nm = d.name; if (small) while (nm.length > 3 && ctx.measureText(nm).width > w - 6) nm = nm.slice(0, -1);
      ctx.fillText(nm, x + w / 2, y + 104);
      ctx.font = 'bold ' + (small ? 14 : 16) + 'px Rivet, sans-serif'; ctx.fillStyle = st === 'money' ? '#ff7a6a' : '#ffd36b';
      ctx.fillText(designStats(d).cost, x + (small ? w / 2 - 6 : w / 2), y + 126);
      if (!small) { ctx.font = 'bold 11px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#c7b07a'; ctx.fillText('B' + designStats(d).baseReq, x + 6, y + 126); ctx.textAlign = 'center'; }
      if (st === 'base' || st === 'factory' || st === 'locked') {
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x + 2, y + 40, w - 4, 26);
        ctx.fillStyle = '#ffb36b'; ctx.font = (small ? '11px' : '13px') + ' Relay, sans-serif';
        ctx.fillText(st === 'base' ? 'BASE ' + designStats(d).baseReq : st === 'factory' ? (small ? 'NO FAC' : 'NO FACTORY') : 'LOCKED', x + w / 2, y + 58);
      }
    }
    if (st === 'refit') {
      const tot = d ? Math.max(side.refit[k], refitTime(d)) : 30;
      ctx.fillStyle = 'rgba(10,20,30,0.72)'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = '#7fd0e8'; ctx.fillRect(x + 4, y + h - 30, (w - 8) * (1 - side.refit[k] / tot), 4);
      ctx.textAlign = 'center'; ctx.font = 'bold 13px Relay, sans-serif'; ctx.fillStyle = '#9fe3ff';
      ctx.fillText(small ? 'REFIT' : 'REFITTING', x + w / 2, y + 52); ctx.font = 'bold 18px Rivet, sans-serif'; ctx.fillText(Math.ceil(side.refit[k]) + 's', x + w / 2, y + 74);
    }
    ctx.textAlign = 'center'; ctx.font = 'bold 15px Rivet, sans-serif';
    ctx.fillStyle = '#05090c'; ctx.fillRect(x + 4, y + 4, 20, 20);
    ctx.fillStyle = '#e8f0f4'; ctx.fillText(key, x + 14, y + 20);
    // refit button: pixel wrench + gear
    ctx.fillStyle = wr.hover ? '#4a3a18' : 'rgba(10,18,24,0.85)'; ctx.fillRect(wr.x, wr.y, wr.w, wr.h);
    ctx.strokeStyle = wr.hover ? '#ffd36b' : '#4b6070'; ctx.lineWidth = 2; ctx.strokeRect(wr.x + 1, wr.y + 1, wr.w - 2, wr.h - 2);
    const ri = IMG.ui && IMG.ui.refit;
    if (ri && ri.naturalWidth) { ctx.imageSmoothingEnabled = false; ctx.drawImage(ri, wr.x + 2, wr.y + 2, ws - 4, ws - 4); }
  },

  // volley picks, per side: { key: count } (capped at what is loaded when drawn and fired)
  volleySel(sideIdx) { this.vsel = this.vsel || {}; return this.vsel[sideIdx] || (this.vsel[sideIdx] = {}); },
  fireVolley(sideIdx, at) {
    const side = Game.G.sides[sideIdx], sel = this.volleySel(sideIdx), pick = {};
    for (const k of MISSILE_ORDER) if (sel[k]) pick[k] = Math.min(sel[k], Game.loadedCount(side, k));
    Game.cmd(sideIdx, 'volley', { sel: pick, at: at || null });
  },
  // volley with the mouse off the map: the next click on the water fires it there
  startVolleyAim(sideIdx) { this.mAim = { side: sideIdx, key: 'volley' }; this.aim = this.place = null; this.popup = null; },
  adjustPick(sideIdx, key, d) { const sel = this.volleySel(sideIdx), n = Game.loadedCount(Game.G.sides[sideIdx], key); sel[key] = clamp(Math.min(sel[key] | 0, n) + d, 0, n); SFX.play('click'); },
  // missile slot: art on the left; loaded count, key and build cost on the right; the build in progress fills the bottom
  // edge. Strike missiles: click fires one (builds one when empty), right-click builds, and − / + pick how many go in the
  // Volley. Interceptor: click turns it on / off, right-click builds.
  drawMissileBtn(ctx, side, key, x, y, keyLabel) {
    const M = MISSILES[key], w = 76, h = 54, guest = Game.isGuest();
    const st = Game.canMissile(side, key), cs = Game.canCraft(side, key), n = Game.loadedCount(side, key), mk = Game.craftingCount(side, key);
    const req = M.hq || M.base || 1, locked = st === 'locked' || st === 'base', on = M.intercept && !side.icptOff;
    const sel = this.volleySel(side.i), picked = Math.min(sel[key] | 0, n);
    const tip = locked ? [M.name, st === 'base' ? 'Needs Bunker ' + req : 'Not yet available']
      : [M.name + ' · ' + M.cost + ' · ' + M.craft + 's', M.desc, n + ' loaded' + (mk ? ' · ' + mk + ' building' : '') + (M.intercept ? ' · ' + (on ? 'ON' : 'OFF') : ' · ' + picked + ' in volley'),
         M.intercept ? 'Click: on/off · Right-click: build' : 'Click: fire · Right-click: build · Wheel / A D: volley'];
    const r = this.region(x, y, w, h, { act: () => M.intercept ? Game.cmd(side.i, 'icpt') : this.startMissileAim(side.i, key), ract: () => Game.cmd(side.i, 'craft', key), tip });
    if (r.hover && !M.intercept && !locked) this.hoverMissile = { side: side.i, key };
    const aiming = this.mAim && this.mAim.key === key && this.mAim.side === side.i, ready = n > 0;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, aiming ? '#5a3e18' : r.hover ? '#382a18' : M.intercept ? '#14242c' : '#241a10'); g.addColorStop(1, M.intercept ? '#0b151a' : '#140f09');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = aiming ? '#ffd36b' : picked ? '#ff8a4a' : M.intercept ? (on && ready ? '#7fd0e8' : '#2e3a40') : ready ? '#ffb03c' : cs === 'ok' ? '#6a5236' : '#2e261e'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    const ic = IMG.ui && IMG.ui['m_' + key];
    ctx.globalAlpha = locked ? 0.15 : ready ? 1 : 0.45;
    if (ic && ic.naturalWidth) { ctx.imageSmoothingEnabled = false; ctx.drawImage(ic, x + 3, y + 3, 40, 40); }
    ctx.globalAlpha = 1;
    // key badge
    ctx.fillStyle = '#05090c'; const kw = keyLabel && keyLabel.length > 1 ? 22 : 15; ctx.fillRect(x + w - kw - 3, y + 3, kw, 15);
    ctx.fillStyle = '#e8f0f4'; ctx.font = 'bold 11px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(keyLabel || '', x + w - 3 - kw / 2, y + 14);
    ctx.textAlign = 'right';
    if (locked) { ctx.font = 'bold 14px Rivet, sans-serif'; ctx.fillStyle = '#8a7a66'; ctx.fillText(st === 'base' ? 'B' + req : '—', x + w - 5, y + h - 8); return; }
    // loaded count (+ being built)
    ctx.font = 'bold 18px Rivet, sans-serif'; ctx.fillStyle = ready ? '#ffffff' : '#5b5248'; ctx.fillText(n, x + w - 6, y + 35);
    if (mk) { const nw = ctx.measureText(n).width; ctx.font = 'bold 11px Rivet, sans-serif'; ctx.fillStyle = '#ffd36b'; ctx.fillText('+' + mk, x + w - 9 - nw, y + 35); }
    // build cost (red if short, grey if no room or no silo)
    ctx.font = 'bold 11px Rivet, sans-serif'; ctx.fillStyle = cs === 'money' ? '#ff7a6a' : cs === 'ok' ? '#ffd36b' : '#6f6458';
    ctx.fillText(st === 'silo' ? 'Silo' : M.cost, x + w - 6, y + h - 5);
    const f = guest ? -1 : Game.craftProgress(side, key);
    if (f >= 0) { ctx.fillStyle = '#0b0906'; ctx.fillRect(x + 3, y + h - 4, w - 6, 2); ctx.fillStyle = M.intercept ? '#7fd0e8' : '#ffd36b'; ctx.fillRect(x + 3, y + h - 4, (w - 6) * f, 2); }
    if (M.intercept) {   // ON / OFF switch
      const sx = x + 3, sy = y + h - 17;
      ctx.fillStyle = on ? '#1f6a80' : '#2a2f33'; ctx.fillRect(sx, sy, 32, 13);
      ctx.fillStyle = on ? '#bff0ff' : '#6f7a80'; ctx.font = 'bold 10px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(on ? 'ON' : 'OFF', sx + 16, sy + 10);
      return;
    }
    // volley pick: [−] n [+]
    const bx = x + 3, by = y + h - 17;
    const minus = this.region(bx - 3, by - 4, 20, 21, { act: () => { sel[key] = Math.max(0, Math.min(sel[key] | 0, n) - 1); }, tip: ['Volley −1'] });
    const plus = this.region(bx + 24, by - 4, 20, 21, { act: () => { sel[key] = Math.min(n, (sel[key] | 0) + 1); }, tip: ['Volley +1'] });
    for (const [b, t] of [[minus, '−'], [plus, '+']]) { const bx0 = t === '+' ? bx + 28 : bx; ctx.fillStyle = b.hover ? '#6a3a1a' : '#2a1a0e'; ctx.fillRect(bx0, by, 13, 13); ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 1; ctx.strokeRect(bx0 + 0.5, by + 0.5, 12, 12); ctx.fillStyle = '#ffd9b8'; ctx.fillRect(bx0 + 3, by + 6, 7, 2); if (t === '+') ctx.fillRect(bx0 + 5.5, by + 3.5, 2, 7); }
    ctx.fillStyle = picked ? '#ff8a4a' : '#5b5248'; ctx.font = 'bold 12px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(picked, bx + 21, by + 11);
  },

  // click / hotkey on a missile: fire (or aim) one if loaded, otherwise build one
  startMissileAim(sideIdx, key) {
    const side = Game.G.sides[sideIdx], M = MISSILES[key];
    if (M.intercept || Game.canMissile(side, key) !== 'ok') { Game.cmd(sideIdx, 'craft', key); return; }
    if (M.hq) { Game.cmd(sideIdx, 'missile', { key }); return; }
    this.mAim = { side: sideIdx, key }; this.aim = this.place = null; this.popup = null;
  },
  drawBuildBtn(ctx, side, kind, x, y, keyLabel) {
    const B = BUILDINGS[kind], w = 44, h = 64;
    const pad = side.pads[side.cursor];
    const locked = !side.tech.has(kind);
    const r = this.region(x, y, w, h, { act: () => Game.cmd(side.i, 'build', kind), tip: [B.name + ' — ' + B.cost + ' supply', B.desc, 'Upgrades: ' + B.up.join(' / ')].concat(locked ? ['Not yet available'] : []) });
    ctx.fillStyle = r.hover ? '#24394a' : '#162531'; ctx.fillRect(x, y, w, h);
    const can = !locked && side.supply >= B.cost && pad && !pad.b;
    ctx.strokeStyle = can ? '#7fae5a' : '#34444f'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.save(); ctx.globalAlpha = locked ? 0.25 : 0.95;
    ctx.translate(x + w / 2, y + 28); ctx.scale(0.42, 0.42);
    Game.drawBuilding(ctx, this.fakeB(kind, side), side);
    ctx.restore();
    ctx.font = 'bold 13px Rivet, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = locked ? '#5b6b75' : side.supply >= B.cost ? '#ffd36b' : '#ff7a6a';
    ctx.fillText(locked ? '—' : B.cost, x + w / 2, y + 60);
    ctx.fillStyle = '#05090c'; ctx.fillRect(x + 2, y + 2, 16, 16);
    ctx.fillStyle = '#e8f0f4'; ctx.font = 'bold 12px Rivet, sans-serif'; ctx.fillText(keyLabel, x + 10, y + 15);
  },
  fakeB(kind, side) {
    return { fake: true, kind, lvl: 1, build: 0, anim: Game.G ? Game.G.time : 0, ang: -Math.PI / 2 * side.dir, x: 0, y: 0, hp: 1, maxhp: 1, frame: 0, icd: 0, angs: [0, 0], launchT: 0 };
  },

  // empty pad: buildings in labelled groups of icon tiles (icon, short name, cost, hotkey)
  drawBuildMenu(ctx, p, side, pad) {
    const GROUPS = [['ECONOMY', ['rig', 'scrapper', 'bureau', 'lab']], ['FACTORIES', ['factory', 'shipyard', 'subpen', 'airbase']], ['DEFENSE', ['gun', 'flak', 'arty', 'repair']], ['SPECIAL', ['radar', 'sonarst', 'silo', 'spy']]]
      .map(([t, ks]) => [t, ks.filter(k => side.tech.has(k))]).filter(g => g[1].length);
    const tw = 92, th = 86, lab = 104, bw = lab + 4 * (tw + 6) + 10, bh = 38 + GROUPS.length * (th + 8);
    let x = pad.x + (side.i === 0 ? 46 : -46 - bw); x = clamp(x, 4, W - bw - 4);
    const y = clamp(pad.y - bh / 2, FIELD_TOP + 4, FIELD_BOT - bh - 4);
    ctx.fillStyle = 'rgba(8,14,20,0.95)'; ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = side.color.color; ctx.lineWidth = 2; ctx.strokeRect(x, y, bw, bh);
    ctx.font = 'bold 18px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd36b'; ctx.fillText('BUILD', x + 12, y + 26);
    ctx.font = 'bold 18px Rivet, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(Math.floor(side.supply), x + bw - 12, y + 26);
    this.region(x, y, bw, bh, { act: () => {}, keep: true });
    const keys = KEYLABEL[0].build;
    GROUPS.forEach(([title, ks], gi) => {
      const gy = y + 36 + gi * (th + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(x + 6, gy, bw - 12, th);
      ctx.font = 'bold 14px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#9fb3c0'; ctx.fillText(title, x + 14, gy + th / 2 + 5);
      ks.forEach((k, i) => {
        const B = BUILDINGS[k], have = Game.withCrew(side, Game.localCrew, () => Game.hasUnique(side, k));
        const gate = B.base && B.base > side.baseLvl, rich = side.supply >= B.cost, ok = !have && !gate && rich;
        const tx = x + lab + i * (tw + 6), ty = gy + 3;
        const r = this.region(tx, ty, tw, th - 6, { act: () => { if (!have && !gate && Game.cmd(side.i, 'buildAt', { pad: p.pad, kind: k })) this.popup = null; }, tip: [B.name + ' — ' + B.cost, B.desc], kind: k });
        ctx.fillStyle = r.hover ? '#24394a' : '#152330'; ctx.fillRect(tx, ty, tw, th - 6);
        ctx.strokeStyle = ok ? '#4f7a3a' : '#2b3a45'; ctx.lineWidth = 1.5; ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 7);
        ctx.globalAlpha = ok ? 1 : 0.45;
        ctx.save(); ctx.translate(tx + tw / 2, ty + 28); ctx.scale(0.5, 0.5); Game.drawBuilding(ctx, this.fakeB(k, side), side); ctx.restore();
        ctx.globalAlpha = 1;
        ctx.font = '12px Relay, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#dbe6ec'; ctx.fillText(B.short, tx + tw / 2, ty + 62);
        ctx.font = 'bold 13px Rivet, sans-serif'; ctx.fillStyle = have ? '#7fe08a' : gate ? '#8a7a66' : rich ? '#ffd36b' : '#ff7a6a';
        ctx.fillText(have ? 'built' : gate ? 'Bunker ' + B.base : B.cost, tx + tw / 2, ty + 76);
        const kl = keys[BUILD_ORDER.indexOf(k)];
        if (kl) { ctx.fillStyle = '#05090c'; ctx.fillRect(tx + 3, ty + 3, 16, 16); ctx.fillStyle = '#e8f0f4'; ctx.font = 'bold 11px Rivet, sans-serif'; ctx.fillText(kl, tx + 11, ty + 15); }
      });
    });
  },
  drawPopup(ctx) {
    const p = this.popup, G = Game.G, side = G.sides[p.side], pad = side.pads[p.pad];
    if (!pad.b) return this.drawBuildMenu(ctx, p, side, pad);
    const bw = 230, items = [];
    if (!pad.b) {
      BUILD_ORDER.filter(k => side.tech.has(k)).forEach(k => {
        const B = BUILDINGS[k], have = Game.withCrew(side, Game.localCrew, () => Game.hasUnique(side, k));
        const gate = B.base && B.base > side.baseLvl;
        items.push({ label: have ? B.name + ' (built)' : gate ? B.name + ' (Bunker ' + B.base + ')' : B.name, cost: B.cost, ok: !have && !gate && side.tech.has(k) && side.supply >= B.cost, locked: !side.tech.has(k), act: () => Game.cmd(side.i, 'buildAt', { pad: p.pad, kind: k }), kind: k, tip: [B.desc] });
      });
    } else {
      const b = pad.b, B = BUILDINGS[b.kind];
      if (b.kind === 'arty') items.push({ label: 'Aim artillery', cost: '', ok: b.build <= 0, act: () => { this.aim = { side: side.i, pad: p.pad }; this.place = null; return true; }, kind: 'arty', tip: ['Then click a spot in range — or just right-click the water.'] });
      if (b.lvl < (B.maxLvl || 5)) {
        const gate = BLD_LVL_BASE[b.lvl] > side.baseLvl;
        items.push({ label: gate ? 'Lv' + (b.lvl + 1) + ' needs Bunker ' + BLD_LVL_BASE[b.lvl] : 'Upgrade to Lv' + (b.lvl + 1), cost: B.up[b.lvl - 1], ok: !gate && side.supply >= B.up[b.lvl - 1] && b.build <= 0, act: () => Game.cmd(side.i, 'upgrade', p.pad), kind: b.kind, tip: [B.desc] });
      }
      if (b.job) items.push({ label: 'Cancel ' + b.job.d.name + ' (refund)', cost: '', ok: true, act: () => Game.cmd(side.i, 'cancel', p.pad), kind: b.kind });
      if (b.kind === 'lab') items.push({ label: 'Research…', cost: '', ok: b.build <= 0, act: () => { UI.researchPanel(side.i); return true; }, kind: 'lab' });
      items.push({ label: 'Scrap (refund)', cost: '+' + Math.floor(b.invested * 0.5 * b.hp / b.maxhp), ok: true, act: () => Game.cmd(side.i, 'sell', p.pad) });
    }
    const ih = items.length > 10 ? 38 : 46, bh = items.length * ih + 40;
    let x = pad.x + (side.i === 0 ? 46 : -46 - bw), y = clamp(pad.y - bh / 2, FIELD_TOP + 4, FIELD_BOT - bh - 4);
    ctx.fillStyle = 'rgba(8,14,20,0.94)'; ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = side.color.color; ctx.lineWidth = 2; ctx.strokeRect(x, y, bw, bh);
    ctx.font = 'bold 16px Rivet, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd36b';
    ctx.fillText(pad.b ? BUILDINGS[pad.b.kind].name + ' Lv' + pad.b.lvl : 'BUILD', x + 12, y + 26);
    this.region(x, y, bw, bh, { act: () => {}, keep: true });
    items.forEach((it, k) => {
      const r = this.region(x + 6, y + 36 + k * ih, bw - 12, ih - 4, { act: () => { if (it.act()) this.popup = null; }, tip: it.tip, kind: it.kind });
      ctx.fillStyle = r.hover ? '#24394a' : '#152330'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = it.ok ? 1 : 0.45;
      if (it.kind) { ctx.save(); ctx.translate(r.x + 22, r.y + r.h / 2); ctx.scale(ih < 46 ? 0.3 : 0.36, ih < 46 ? 0.3 : 0.36); Game.drawBuilding(ctx, this.fakeB(it.kind, side), side); ctx.restore(); }
      ctx.font = '15px Relay, sans-serif'; ctx.fillStyle = '#e1eaf0'; ctx.textAlign = 'left'; ctx.fillText(it.label, r.x + 46, r.y + r.h / 2 + 5);
      ctx.textAlign = 'right'; ctx.fillStyle = it.locked ? '#8a9aa5' : '#ffd36b'; ctx.font = it.locked ? '13px Relay, sans-serif' : 'bold 15px Rivet, sans-serif'; ctx.fillText(it.locked ? 'locked' : it.cost, r.x + r.w - 8, r.y + r.h / 2 + 5);
      ctx.globalAlpha = 1;
    });
  },

  drawTip(ctx, t) {
    ctx.font = '15px Relay, sans-serif';
    const barH = t.design ? 138 : 0;
    const w = Math.max(t.design ? 250 : 0, ...t.lines.map(l => ctx.measureText(l).width)) + 24, h = t.lines.length * 21 + 14 + barH;
    let x = t.x + 16, y = t.y - h - 10;
    if (x + w > W - 6) x = t.x - w - 16;
    x = clamp(x, 6, Math.max(6, W - w - 6));
    if (y < 6) y = t.y + 20;
    y = clamp(y, 6, Math.max(6, H - h - 6));
    ctx.fillStyle = 'rgba(6,10,14,0.95)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#3d5566'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    t.lines.forEach((l, i) => { ctx.fillStyle = i === 0 ? '#ffd36b' : '#cfdbe3'; ctx.textAlign = 'left'; ctx.fillText(l, x + 12, y + 24 + i * 21); });
    if (t.design) this.drawLevels(ctx, t.design, x + 12, y + t.lines.length * 21 + 16, w - 24);
  },
  // the 1-7 stat bars, the Bunker tier, and what the design can hit (✗ / ✓ / ★)
  drawLevels(ctx, d, x, y, w) {
    const L = designLevels(d), st = designStats(d);
    ctx.strokeStyle = '#2b3a45'; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + w, y - 4); ctx.stroke();
    ctx.textAlign = 'left'; ctx.font = '13px Relay, sans-serif'; ctx.fillStyle = '#9fb3c0'; ctx.fillText('Bunker', x, y + 13);
    ctx.fillStyle = '#ffd36b'; ctx.fillRect(x + 56, y + 1, 22, 16); ctx.fillStyle = '#05090c'; ctx.font = 'bold 13px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(L.tier, x + 67, y + 14);
    const segW = Math.floor((w - 60 - 6 * 3) / 7);
    LEVEL_ROWS.forEach(([k, label, col], i) => {
      const ry = y + 22 + i * 16;
      ctx.textAlign = 'left'; ctx.font = '13px Relay, sans-serif'; ctx.fillStyle = '#9fb3c0'; ctx.fillText(label, x, ry + 10);
      for (let n = 0; n < 7; n++) {
        ctx.fillStyle = n < L[k] ? col : '#16232c'; ctx.fillRect(x + 56 + n * (segW + 3), ry + 1, segW, 10);
      }
    });
    const marks = [['sea', 'Ship'], ['sub', 'Sub'], ['air', 'Air'], ['shore', 'Base']], my = y + 22 + 5 * 16 + 12;
    marks.forEach(([dk, label], i) => {
      const mx = x + i * (w / 4), m = st.vs[dk] ? Math.max(...d.w.map(wk => hitMul(WEAPONS[wk] || WEAPONS.none, dk))) : 0;
      ctx.textAlign = 'left'; ctx.font = '13px Relay, sans-serif'; ctx.fillStyle = '#9fb3c0'; ctx.fillText(label, mx, my + 5);
      this.hitMark(ctx, mx + ctx.measureText(label).width + 12, my, m);
    });
  },

  /* ---------- tutorial pointer + first-time hints ---------- */
  // a step's focus -> screen rect {x, y, w, h} (null when it can't be shown right now)
  tutFocus(F) {
    const G = Game.G, s = G.sides[0];
    if (!F) return null;
    const padRect = p => p && { x: p.x - 40, y: p.y - 40, w: 80, h: 80 };
    if (F.card != null) return this.cardRects && this.cardRects[F.card] || null;
    if (F.pad) {
      const order = F.pad === 'free-front' ? [2, 3, 1, 4, 0, 5] : [6, 7, 8, 9, 10, 11, 13, 14, 15];
      const pi = order.find(i => s.pads[i] && !s.pads[i].b);
      return pi == null ? null : padRect(s.pads[pi]);
    }
    if (F.lane) {
      const l0 = s.tutLane0 != null ? s.tutLane0 : s.lane, l = l0 > 0 ? l0 - 1 : l0 + 1;
      return { x: COAST + 20, y: G.laneY[l] - G.laneH / 2 + 4, w: W / 2 - COAST - 40, h: G.laneH - 8 };
    }
    if (F.kind) {
      const b = s.buildings.find(x => x.kind === F.kind && x.pad != null) || s.buildings.find(x => x.pad != null && x.kind !== 'factory');
      return b ? padRect(b) : null;
    }
    if (F.ship) {
      const u = G.ships.find(x => !x.dead && x.side === s.i && x.domain !== 'air');
      return u ? { x: u.x - u.len / 2 - 10, y: u.y - u.len / 2 - 10, w: u.len + 20, h: u.len + 20 } : null;
    }
    if (F.bunker) { const hq = G.sides[1].hq; return { x: hq.x - 70, y: hq.y - 70, w: 140, h: 140 }; }
    return null;
  },
  arrowSprite() {
    if (this.arrowSpr) return this.arrowSpr;
    const c = document.createElement('canvas'); c.width = 44; c.height = 52;
    const g = c.getContext('2d');
    const path = () => { g.beginPath(); g.moveTo(14, 2); g.lineTo(30, 2); g.lineTo(30, 26); g.lineTo(42, 26); g.lineTo(22, 50); g.lineTo(2, 26); g.lineTo(14, 26); g.closePath(); };
    path(); g.fillStyle = '#ffd36b'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#05090c'; g.stroke();
    g.fillStyle = '#fff1b8'; g.fillRect(17, 5, 4, 20);
    return (this.arrowSpr = c);
  },
  // compact order chip at the top: step n/N, icon, verb + noun, key cap
  drawTutorialBanner(ctx, y) {
    const G = Game.G, T = TUTORIAL[G.tut.i], last = G.tut.i === TUTORIAL.length - 1, s = G.sides[0];
    ctx.font = 'bold 28px Relay, sans-serif';
    const tw = ctx.measureText(T.text).width, kw = T.key ? Math.max(34, ctx.measureText(T.key).width * 0.7 + 18) : 0;
    const w = (last ? 0 : 84) + 54 + tw + (kw ? kw + 18 : 0) + 30, x = W / 2 - w / 2, h = 54;
    ctx.fillStyle = G.tut.flash > 0 ? '#24401c' : '#13261a'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#b8f59a'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    let cx = x + 14;
    if (!last) { ctx.fillStyle = '#2c4a22'; ctx.fillRect(cx, y + 11, 66, 32); ctx.font = 'bold 20px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#b8f59a'; ctx.fillText((G.tut.i + 1) + '/' + (TUTORIAL.length - 1), cx + 33, y + 34); cx += 80; }
    // icon
    const [kind, k] = (T.icon || '').split(':');
    ctx.save(); ctx.translate(cx + 22, y + h / 2);
    if (kind === 'bld') { ctx.scale(0.5, 0.5); Game.drawBuilding(ctx, this.fakeB(k, s), s); }
    else if (kind === 'unit' && s.designs[0]) drawShipModel(ctx, s.designs[0], 0, 0, 0.36, -Math.PI / 2, TEAM[0].hullColor);
    else if (kind === 'hold') { const ic = Game.icon('hold'); ctx.drawImage(ic, -ic.width / 2, -ic.height / 2); }
    else if (kind === 'bunker') { ctx.scale(0.3, 0.3); Game.drawBuilding(ctx, Object.assign(this.fakeB('hq', s), { kind: 'hq', angs: [0, 0], noArty: true }), G.sides[1]); }
    else { ctx.fillStyle = '#b8f59a'; ctx.beginPath(); if (kind === 'up') { ctx.moveTo(0, -14); ctx.lineTo(12, 2); ctx.lineTo(5, 2); ctx.lineTo(5, 14); ctx.lineTo(-5, 14); ctx.lineTo(-5, 2); ctx.lineTo(-12, 2); } else { ctx.moveTo(-16, 0); ctx.lineTo(-6, -10); ctx.lineTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(6, -10); ctx.lineTo(16, 0); ctx.lineTo(6, 10); ctx.lineTo(6, 4); ctx.lineTo(-6, 4); ctx.lineTo(-6, 10); } ctx.closePath(); ctx.fill(); }
    ctx.restore(); cx += 54;
    ctx.font = 'bold 28px Relay, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#e8ffe0'; ctx.fillText(T.text, cx, y + 37); cx += tw + 18;
    if (kw) this.keyCap(ctx, T.key, cx, y + 11, kw, 32);
    return y + h;
  },
  keyCap(ctx, label, x, y, w, h) {
    ctx.fillStyle = '#05090c'; ctx.fillRect(x, y + 2, w, h);
    ctx.fillStyle = '#d6e2ea'; ctx.fillRect(x, y, w, h - 2); ctx.fillStyle = '#26343e'; ctx.fillRect(x + 2, y + 2, w - 4, h - 6);
    ctx.font = 'bold 18px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText(label, x + w / 2, y + h / 2 + 5);
  },
  // pulsing ring + bouncing arrow on the step's target; everything else dimmed to 25%
  drawTutorialPointer(ctx) {
    const G = Game.G;
    const r = this.tutRect = this.tutFocus(TUTORIAL[G.tut.i].focus);
    if (!r) return;
    const t = performance.now() / 1000;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, W, r.y); ctx.fillRect(0, r.y + r.h, W, H - r.y - r.h); ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, W - r.x - r.w, r.h);
    const p = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.strokeStyle = `rgba(255,211,107,${0.55 + 0.45 * p})`; ctx.lineWidth = 3 + 2 * p;
    ctx.strokeRect(r.x - 4 - 3 * p, r.y - 4 - 3 * p, r.w + 8 + 6 * p, r.h + 8 + 6 * p);
    const a = this.arrowSprite(), bob = Math.abs(Math.sin(t * 4)) * 12, up = r.y < 120;
    ctx.save(); ctx.translate(Math.round(r.x + r.w / 2), Math.round(up ? r.y + r.h + 10 + bob : r.y - 10 - bob)); if (up) ctx.scale(1, -1);
    ctx.drawImage(a, -a.width / 2, -a.height); ctx.restore();
  },
  // one-time hint bubbles (single player only, never online or in bot-only matches); saved in Save.data.hints
  HINTS: {
    sub: { bld: 'sonarst', text: 'Sonar finds subs', key: 'J' },
    air: { bld: 'flak', text: 'Flak downs aircraft', key: 'C' },
    fog: { bld: 'radar', text: 'Unseen attacker: add radar', key: 'V' },
    shore: { bld: 'gun', text: 'Shore hit: battery', key: 'X' },
    supply: { bld: 'rig', text: 'Spend: rigs, upgrades', key: 'Z' },
  },
  hintsOn() {
    const G = Game.G;
    if (!G || G.cfg.demo || Game.net || G.over || G.tut) return false;
    const loc = Game.localSides();
    return loc.length === 1 && G.sides[loc[0]].human && typeof Save !== 'undefined' && !!Save.data;
  },
  checkHints() {
    const G = Game.G;
    if (!this.hintsOn()) { this.hint = null; return; }
    const S = Save.data, me = G.sides[Game.localSides()[0]], seen = S.hints = S.hints || {};
    if (this.hint) { if (G.time > this.hint.until || this.hint.gone) this.hint = null; else return; }
    const want = (id, at) => {
      if (seen[id] || !me.tech.has(this.HINTS[id].bld)) return false;
      seen[id] = 1; Save.save();
      this.hint = { id, at, until: G.time + 9 }; SFX.play('notify');
      return true;
    };
    let foeSub = null, foeAir = null;
    for (const o of G.ships) if (!o.dead && o.side !== me.i && Game.visibleTo(me.i, o)) { if (o.domain === 'sub' && !foeSub) foeSub = o; if (o.domain === 'air' && !foeAir) foeAir = o; }
    if (foeSub && want('sub', { ship: foeSub.id })) return;
    if (foeAir && want('air', { ship: foeAir.id })) return;
    if (me.hq.hp < me.hq.maxhp - 1 && want('shore', { x: me.hq.x, y: me.hq.y - 70 })) return;
    if (me.lastLoss && me.lastLoss.t > G.time - 1 && !G.ships.some(o => !o.dead && o.side !== me.i && Game.visibleTo(me.i, o) && Math.hypot(o.x - me.lastLoss.x, o.y - me.lastLoss.y) < 450) && want('fog', { x: me.lastLoss.x, y: me.lastLoss.y })) return;
    if (me.supply >= 300 && G.time > 30 && want('supply', { panel: true })) return;
  },
  drawHint(ctx) {
    const G = Game.G, h = this.hint; if (!h) return;
    const me = G.sides[Game.localSides()[0]], H0 = this.HINTS[h.id];
    let ax, ay;
    if (h.at.ship != null) { const s = G.ships.find(o => o.id === h.at.ship && !o.dead); if (s) { const p = s.domain === 'air' ? Game.airPose(s) : s; h.at.x = p.x; h.at.y = p.y - 24; } }
    if (h.at.panel) { ax = me.i === 0 ? 60 : 1020; ay = FIELD_BOT + 14; } else { ax = h.at.x; ay = h.at.y; }
    ctx.font = 'bold 22px Relay, sans-serif';
    const tw = ctx.measureText(H0.text).width, w = 56 + tw + 16 + 40 + 34, bh = 50;
    const bx = clamp(ax - w / 2, 8, W - w - 8), by = clamp(ay - bh - 24, FIELD_TOP + 60, H - bh - 8);
    const a = clamp((h.until - G.time) * 2, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,16,24,0.95)'; ctx.fillRect(bx, by, w, bh);
    ctx.strokeStyle = '#7fd0e8'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, w - 2, bh - 2);
    ctx.beginPath(); ctx.moveTo(clamp(ax, bx + 16, bx + w - 16) - 8, by + bh); ctx.lineTo(clamp(ax, bx + 16, bx + w - 16) + 8, by + bh); ctx.lineTo(clamp(ax, bx + 16, bx + w - 16), Math.min(ay, by + bh + 18)); ctx.closePath(); ctx.fillStyle = '#7fd0e8'; ctx.fill();
    ctx.save(); ctx.translate(bx + 28, by + bh / 2); ctx.scale(0.5, 0.5); Game.drawBuilding(ctx, this.fakeB(H0.bld, me), me); ctx.restore();
    ctx.textAlign = 'left'; ctx.fillStyle = '#e8f6ff'; ctx.fillText(H0.text, bx + 56, by + 33);
    this.keyCap(ctx, H0.key, bx + 56 + tw + 12, by + 10, 34, 30);
    // dismiss x
    const xr = this.region(bx + w - 30, by + 10, 24, 30, { act: () => { h.gone = true; }, tip: ['Dismiss'] });
    ctx.strokeStyle = xr.hover ? '#ffd36b' : '#8fa4b2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xr.x + 6, xr.y + 9); ctx.lineTo(xr.x + 18, xr.y + 21); ctx.moveTo(xr.x + 18, xr.y + 9); ctx.lineTo(xr.x + 6, xr.y + 21); ctx.stroke();
    ctx.globalAlpha = 1;
  },

  /* ---------- input ---------- */
  click(x, y, button) {
    const G = Game.G; if (!G || G.cfg.demo || Game.paused) return;
    if (this.helpCard) this.helpCard = null;
    if (this.helpMode) {   // help: explain what was clicked (the '?' button itself just toggles it)
      const hb = { x: W / 2 + 184, y: 12, w: 40, h: 40 };
      if (!(x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h)) {
        this.helpMode = false; const lines = this.touchTip(this.helpAt(x, y)); if (lines) this.helpCard = { x, y, lines }; SFX.play('click'); return;
      }
    }
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h && (r.act || r.ract)) {
        if (button === 2 && r.ract) { SFX.play('click'); r.ract(); return; }
        if (!r.act) continue;
        if (!r.keep) SFX.play('click');
        r.act(); return;
      }
    }
    if (this.popup) { this.popup = null; return; }
    if (G.over) return;
    const inField = y > FIELD_TOP && y < FIELD_BOT;
    if (this.place) {
      const pl = this.place; this.place = null;
      if (button === 2 || !inField || x < COAST || x > W - COAST) { SFX.play('click'); return; }
      const lane = clamp(Math.floor((y - FIELD_TOP) / G.laneH), 0, G.lanes - 1);
      G.sides[pl.side].crew[Game.localCrew].airLine = x;
      Game.cmd(pl.side, 'order', { slot: pl.slot, lane, px: Math.round(x) });
      return;
    }
    if (this.mAim) {
      const a = this.mAim; this.mAim = null;
      if (button === 2 || !inField) { SFX.play('click'); return; }
      if (a.key === 'volley') this.fireVolley(a.side, { x: Math.round(x), y: Math.round(y) });
      else Game.cmd(a.side, 'missile', { key: a.key, x: Math.round(x), y: Math.round(y) });
      return;
    }
    if (this.aim) {
      const a = this.aim; this.aim = null;
      if (button === 2 || !inField) { SFX.play('click'); return; }
      Game.cmd(a.side, 'aim', { pad: a.pad, x: Math.round(x), y: Math.round(y) });
      return;
    }
    if (this.moveAir) {
      const a = this.moveAir; this.moveAir = null;
      if (button === 2 || !inField || x < COAST || x > W - COAST) { SFX.play('click'); return; }
      Game.cmd(a.side, 'patrol', { id: a.id, x: Math.round(x) });
      return;
    }
    if (button === 2 && inField && x > COAST && x < W - COAST) {
      for (const sideIdx of Game.localSides()) {
        Game.cmd(sideIdx, 'aimAll', { x: Math.round(x), y: Math.round(y) }); return;
      }
      return;
    }
    // click your own ship / sub / helicopter to hold it (again to send it on); click a fighter or dive bomber to move its patrol line
    for (const sideIdx of Game.localSides()) {
      let best = null, bd = 1e9;
      for (const s of G.ships) {
        if (s.dead || s.side !== sideIdx || s.behavior === 'carpet') continue;
        const pos = s.domain === 'air' && s.behavior !== 'lane' ? Game.airPose(s) : s;
        const d = Math.hypot(pos.x - x, pos.y - y);
        if (d < Math.max(s.domain === "air" ? 30 : 22, (s.dr || s.r) + 6) && d < bd) { bd = d; best = s; }
      }
      if (best && (best.behavior === 'fighter' || best.behavior === 'dive')) { this.moveAir = { side: sideIdx, id: best.id }; this.place = this.aim = this.mAim = null; SFX.play('click'); return; }
      if (best) { Game.cmd(sideIdx, 'hold', best.id); return; }
    }
    // pads
    for (const side of G.sides) {
      if (!Game.isLocal(side.i)) continue;
      for (let i = 0; i < side.pads.length; i++) {
        const p = side.pads[i];
        if (Math.abs(x - p.x) < 38 && Math.abs(y - p.y) < 38) {
          if (side.coop && p.owner != null && p.owner !== Game.localCrew) { Game.toast && Game.toast(side, "Ally's pad"); return; }
          Game.cmd(side.i, 'pad', i);
          this.popup = { side: side.i, pad: i };
          SFX.play('click');
          return;
        }
      }
    }
    // water: select lane
    if (y > FIELD_TOP && y < FIELD_BOT && x > COAST && x < W - COAST) {
      const lane = clamp(Math.floor((y - FIELD_TOP) / G.laneH), 0, G.lanes - 1);
      const hs = this.humanSides();
      const side = hs.length === 2 ? G.sides[x < W / 2 ? 0 : 1] : hs[0];
      if (side) { Game.cmd(side.i, 'lane', lane); SFX.play('tick'); }
    }
  },

  clickCard(side, k) {
    const line = Game.withCrew(side, Game.localCrew, () => { const d = side.designs[k]; return d && Game.needsLine(d) && Game.canOrder(side, k) === 'ok'; });
    if (line) { this.place = { side: side.i, slot: k }; this.aim = null; return; }
    Game.cmd(side.i, 'launch', k);
  },
  key(e) {
    const G = Game.G; if (!G || G.cfg.demo) return false;
    if (e.code === 'Escape') { if (this.helpMode || this.helpCard) { this.helpMode = false; this.helpCard = null; } else if (UI.refitOpen) UI.closeRefit(); else if (this.place || this.aim || this.mAim || this.moveAir) { this.place = this.aim = this.mAim = this.moveAir = null; } else if (this.popup) this.popup = null; else UI.togglePause(); return true; }
    if (Game.paused || G.over) return false;
    if (UI.refitOpen) return false;
    if (e.code === 'Tab') return true;   // keep focus on the game
    const loc = Game.localSides();
    // A / D (or ← / →) over a missile button: one fewer / one more in the volley
    const hm = this.hoverMissile;
    if (hm && /^(KeyA|KeyD|ArrowLeft|ArrowRight)$/.test(e.code)) { this.adjustPick(hm.side, hm.key, e.code === 'KeyD' || e.code === 'ArrowRight' ? 1 : -1); return true; }
    if (e.shiftKey && /^(Digit|Numpad)\d$/.test(e.code) && loc.length) {
      const n = +e.code.slice(-1), slot = n === 0 ? 9 : n - 1;
      if (slot < Game.slotCount(G.sides[loc[0]])) UI.refitPanel(loc[0], slot);
      return true;
    }
    const two = loc.length === 2;
    for (let p = 0; p < 2; p++) {
      const a = KEYMAP[p][e.code];
      if (!a) continue;
      const sideIdx = two ? p : loc[0] != null ? loc[0] : -1;
      if (sideIdx < 0) return false;
      this.popup = null;
      if (a[0] === 'icpt') { const sd = G.sides[sideIdx]; if (!sd.tech.has('interceptor')) return true; if (e.shiftKey) Game.cmd(sideIdx, 'craft', 'interceptor'); else Game.cmd(sideIdx, 'icpt'); }
      else if (a[0] === 'volleyMouse') { const m = this.mouse; if (m.y > FIELD_TOP && m.y < FIELD_BOT && m.x > 0) this.fireVolley(sideIdx, { x: Math.round(m.x), y: Math.round(m.y) }); else this.startVolleyAim(sideIdx); }
      else if (a[0] === 'missileAim') { const k = e.shiftKey && MISSILE_AOE[a[1]] ? MISSILE_AOE[a[1]] : a[1]; if (G.sides[sideIdx].tech.has(k)) this.startMissileAim(sideIdx, k); }
      else if (a[0] === 'researchPanel') { if (G.sides[sideIdx].tech.has('lab')) UI.researchPanel(sideIdx); }
      else if (a[0] === 'build' && !G.sides[sideIdx].tech.has(a[1])) return true;
      else if (a[0] === 'baseUp' && (G.sides[sideIdx].maxBase || 4) <= 1) return true;
      else Game.cmd(sideIdx, a[0], a[1]);
      return true;
    }
    return false;
  },

  // Gamepads: D-pad lanes/pads, A B X Y RB = ships, hold LB + face = build, hold LT + A/B/X = missiles, RT = upgrade, LB+RT = scrap
  pads: [{}, {}],
  pollPads() {
    const G = Game.G; if (!G || G.cfg.demo || Game.paused || G.over) return;
    const gps = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    const loc = Game.localSides();
    const two = loc.length === 2;
    gps.slice(0, 2).forEach((gp, gi) => {
      const sideIdx = two ? gi : loc[0] != null ? loc[0] : -1;
      if (sideIdx < 0) return;
      const prev = this.pads[gi] || {}, now = {};
      const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
      for (let i = 0; i < 16; i++) now[i] = b(i);
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      now.up = now[12] || ay < -0.6; now.down = now[13] || ay > 0.6; now.left = now[14] || ax < -0.6; now.right = now[15] || ax > 0.6;
      const press = k => now[k] && !prev[k];
      const lb = now[4], lt = now[6];
      if (press('up')) Game.cmd(sideIdx, 'laneUp');
      if (press('down')) Game.cmd(sideIdx, 'laneDown');
      if (press('left')) Game.cmd(sideIdx, 'padPrev');
      if (press('right')) Game.cmd(sideIdx, 'padNext');
      const face = [0, 1, 2, 3, 5];
      face.forEach((bi, k) => {
        if (!press(bi)) return;
        if (lb) Game.cmd(sideIdx, 'build', BUILD_ORDER[k]);
        else if (lt) { if (k < 3) this.startMissileAim(sideIdx, MISSILE_ORDER[k]); }
        else Game.cmd(sideIdx, 'launch', k);
      });
      if (press(7)) Game.cmd(sideIdx, lb ? 'sell' : 'upgrade');
      if (press(9)) UI.togglePause();
      this.pads[gi] = now;
    });
  },
};

/* ---------- stage, scaling, loop ---------- */
const Stage = {
  init() {
    this.stage = document.getElementById('stage');
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    window.addEventListener('resize', () => this.fit());
    window.addEventListener('orientationchange', () => setTimeout(() => this.fit(), 200));
    this.fit();
    this.canvas.addEventListener('pointermove', e => { const p = this.toWorld(e); HUD.mouse = p; });
    this.canvas.addEventListener('pointerleave', () => { HUD.mouse = { x: -1, y: -1 }; });
    // touch: a tap is a left click on release, a long press (0.5 s) is a right click (refit, build missile, aim artillery)
    HUD.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    window.addEventListener('pointerdown', e => { HUD.touch = e.pointerType === 'touch'; }, { capture: true });
    this.canvas.addEventListener('pointerdown', e => {
      const p = this.toWorld(e); HUD.mouse = p;
      if (e.pointerType !== 'touch') { HUD.click(p.x, p.y, e.button); return; }
      if (this.touch) clearTimeout(this.touch.timer);
      const t = this.touch = { id: e.pointerId, p, timer: setTimeout(() => { if (this.touch === t) { this.touch = null; HUD.click(p.x, p.y, 2); } }, 500) };
    });
    this.canvas.addEventListener('pointerup', e => {
      const t = this.touch; if (!t || t.id !== e.pointerId) return;
      clearTimeout(t.timer); this.touch = null; HUD.click(t.p.x, t.p.y, 0);
    });
    this.canvas.addEventListener('pointercancel', () => { if (this.touch) { clearTimeout(this.touch.timer); this.touch = null; } });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    this.canvas.addEventListener('wheel', e => { const hm = HUD.hoverMissile; if (!hm || !Game.G) return; e.preventDefault(); HUD.adjustPick(hm.side, hm.key, e.deltaY < 0 ? 1 : -1); }, { passive: false });
    // the refit panel opens under the cursor on right-click: keep the browser menu from covering it
    document.addEventListener('contextmenu', e => { if (Game.G && !Game.G.cfg.demo && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) e.preventDefault(); });
    window.addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (HUD.key(e)) e.preventDefault();
    });
    // leaving the tab or window pauses a single-player match (online matches can't pause)
    const away = () => { if (Game.G && Game.running && !Game.paused && !Game.net && !Game.G.cfg.demo && !Game.G.over) UI.pause(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
    window.addEventListener('blur', away);
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      HUD.pollPads();
      if (Game.G && Game.running && !Game.paused) Game.update(dt);
      const ctx = this.ctx;
      ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#0b1218'; ctx.fillRect(0, 0, W, H);
      if (Game.G) { Game.draw(ctx); HUD.draw(ctx); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },
  fit() {
    // clientWidth/Height: on phones innerWidth grows to the zoomed-out layout width while the 1920px stage loads
    const de = document.documentElement;
    const vw = de.clientWidth || window.innerWidth, vh = de.clientHeight || window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    this.s = s;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.stage.style.transform = `translate(${(vw - W * s) / 2}px, ${(vh - H * s) / 2}px) scale(${s})`;
    this.canvas.width = Math.round(W * s * dpr); this.canvas.height = Math.round(H * s * dpr);
    this.k = s * dpr;
  },
  toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  },
};
