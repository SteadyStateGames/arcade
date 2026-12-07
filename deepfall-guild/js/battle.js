'use strict';
// ---------- Auto battler: units run, fight, shoot and cast on their own (no player input) ----------
const BattleMath = {
  monster(id, level, elite) {
    const M = MONSTERS[id], F = level;
    const dg = curDungeon(), pw = M.boss ? dg.bossPower : dg.power;
    const e = (elite ? 1.35 : 1) * pw;
    const hp = Math.round(35 * (1 + 0.36 * (F - 1)) * M.mult.hp * (M.boss ? 1.5 : 1) * e);
    const atk = Math.round(23 * (1 + 0.2 * (F - 1)) * M.mult.atk * (M.boss ? 1.9 : 1) * (elite ? 1.2 : 1) * pw);
    const def = Math.round(3 * (1 + 0.18 * (F - 1)) * M.mult.def);
    const spd = Math.round((9 + 0.25 * (F - 1)) * M.mult.spd);
    return { maxhp: hp, atk, mag: atk, def, spd, crit: 5 };
  },
  damage(att, def, mult, opt) {
    opt = opt || {};
    const magic = att.power === 'mag';
    const pow = magic ? att.mag : att.atk;
    let d = pow * mult * (magic ? 40 / (40 + def.def * 0.5) : 40 / (40 + def.def));
    d *= U.rand(0.9, 1.1);
    const crit = opt.crit || Math.random() * 100 < att.crit;
    if (crit) d *= 1.6;
    if (def.buffs && def.buffs.shield > 0) d *= 0.65;
    return { dmg: Math.max(1, Math.round(d)), crit };
  },
};

const SPECIAL_FX = { 'Hex Storm': 'spikes', 'Grave Chill': 'blackhole', 'Foxfire': 'firewall', 'Wrathful Wail': 'blackhole', 'Bramble Burst': 'spikes',
  'Petrifying Gaze': 'lightning', 'Molten Quake': 'explosion', 'Crimson Requiem': 'explosion' };
const GROUND_FX = { spikes: 1, firewall: 1, sunstrike: 1, lightning: 1 };

const Battle = {
  enter(arg) {
    this.arg = arg; this.level = arg.level; this.boss = arg.boss; this.final = arg.final;
    this.dungeon = curDungeon(); this.theme = THEMES[this.dungeon.theme];
    this.fx = []; this.texts = []; this.shots = []; this.parts = []; this.ambient = [];
    this.state = 'intro'; this.t = 0; this.time = 0; this.endT = 0; this.skipping = false;
    this.blessings = G.dive.blessings;
    const set = ARENAS[this.dungeon.theme];
    this.arena = this.boss ? BOSS_ARENAS[this.dungeon.id] : set[Math.floor(Math.random() * set.length)];
    this.layout();
    // squad
    this.party = [];
    const pu = Guild.partyUnits();
    this.firstBlood = pu.some(u => u && !u.ko && u.cls === 'duelist') ? 5 : 0;
    pu.forEach((u, slot) => {
      if (!u) return;
      const C = CLASSES[u.cls], s = Units.stats(u, this.blessings);
      const c = this.makeUnit({
        side: 'p', unit: u, name: u.name, cls: u.cls, art: Art.heroKey(u), kind: C.range, power: C.power,
        maxhp: s.maxhp, hp: u.ko ? 0 : Math.min(u.hp, s.maxhp), atk: s.atk, def: s.def, mag: s.mag, spd: s.spd, crit: s.crit, slot, alive: !u.ko,
      });
      c.mana = 15;
      const col = slot % 3, back = slot >= 3;
      c.x = c.homeX = this.W * (back ? 0.12 : 0.27) - col * 12;
      c.y = c.homeY = this.laneY(col);
      if (!c.alive) c.anim = { name: 'dead', t: 99 };
      this.party.push(c);
    });
    // enemies
    this.enemies = [];
    arg.ent.pack.forEach((id, i) => {
      const M = MONSTERS[id], s = BattleMath.monster(id, this.level, arg.ent.elite && !M.boss);
      const c = this.makeUnit({
        side: 'e', id, mdef: M, name: M.name, art: M.art, boss: !!M.boss, elite: !!arg.ent.elite && !M.boss, kind: M.kind, power: M.kind === 'magic' ? 'mag' : 'atk',
        maxhp: s.maxhp, hp: s.maxhp, atk: s.atk, def: s.def, mag: s.mag, spd: s.spd, crit: s.crit, alive: true,
      });
      const lane = M.boss ? 1 : [1, 0, 2, 1, 0, 2][i % 6];
      const back = M.kind !== 'melee' && !M.boss;
      c.x = c.homeX = this.W * (back ? 0.87 : 0.72) + (i >= 3 ? 40 : 0);
      c.y = c.homeY = this.laneY(lane) + (i >= 3 ? 14 : 0);
      c.x += this.W * 0.45; // run in from off-screen
      if (arg.ambush) { c.atkCd = 0; c.mana = 30; }
      this.enemies.push(c);
    });
    for (const c of this.party) c.atkCd = U.rand(0.1, 0.6) + (arg.ambush ? 0.8 : 0);
    this.buildPanel();
    Sound.music(this.boss ? (this.final ? 'final' : 'boss') : 'battle');
    const bossU = this.enemies.find(e => e.boss);
    this.banner = { text: bossU ? bossU.name.toUpperCase() : arg.ambush ? 'AMBUSH!' : arg.ent.elite ? 'ELITE PACK!' : 'BATTLE!', color: bossU || arg.ambush || arg.ent.elite ? '#ff6a5a' : '#f0e6d0', t: 0 };
    for (let i = 0; i < 40; i++) this.ambient.push({ x: Math.random(), y: Math.random(), v: U.rand(0.01, 0.04), s: U.rand(1, 2.5) });
  },
  exit() { },
  onResize() { this.layout(); },
  layout() {
    this.W = Game.W; this.H = Game.H;
    this.panelH = this.W < 560 ? 168 : 120;
    this.AH = this.H - this.panelH;
    this.bs = this.AH >= 480 && this.W >= 900 ? 2 : 1;
    // fit the arena image (cover, anchored to the bottom) and put the battlefield on its floor
    const IW = 1280, IH = 720, A = this.arena || ['', 0.4, 0.92];
    const k = Math.max(this.W / IW, this.AH / IH);
    this.bgk = k; this.bgx = Math.round((this.W - IW * k) / 2); this.bgy = Math.round(this.AH - IH * k);
    const hz = this.bgy + A[1] * IH * k, fl = this.bgy + A[2] * IH * k;
    this.groundTop = Math.max(this.AH * 0.28, hz + IH * k * 0.08);
    this.groundBot = Math.min(this.AH - 6, fl - 6);
    if (this.groundBot - this.groundTop < this.AH * 0.3) this.groundTop = this.groundBot - this.AH * 0.3;
    // short screens (phone landscape): keep headroom so the back lane's sprites and HP bars stay on screen
    if (this.groundTop < 100 && this.groundBot - 100 >= 120) this.groundTop = 100;
    this.ux = this.W / 1280;
  },
  laneY(l) { return this.groundTop + (this.groundBot - this.groundTop) * (0.18 + l * 0.32); },
  makeUnit(o) {
    const c = Object.assign({ buffs: {}, acts: 0, ox: 0, oy: 0, vx: 0, flash: 0, mana: 0, atkCd: 1, retarget: 0, target: null, act: null, deadT: 0, anim: { name: 'idle', t: Math.random() } }, o);
    c.sc = c.boss ? this.bs + 1 : this.bs;
    c.h = Art.height(c.art) * c.sc; c.w = Art.width(c.art) * c.sc;
    c.face = c.side === 'p' ? 1 : -1;
    return c;
  },
  all() { return this.party.concat(this.enemies); },
  alive(side) { return (side === 'p' ? this.party : this.enemies).filter(c => c.alive); },
  foes(c) { return this.alive(c.side === 'p' ? 'e' : 'p'); },
  setAnim(c, name) { if (!c.alive && name !== 'dead') return; c.anim = { name, t: 0 }; },
  // ---------- panel (read-only status; battles need no input) ----------
  buildPanel() {
    const p = U.el('div', 'battle-panel auto');
    p.style.height = this.panelH + 'px';
    const heroes = U.el('div', 'bp-heroes');
    for (const c of this.party) {
      const card = U.el('div', 'bp-hero', `
        <div class="bph-top">${UI.portrait(c.unit, 2)}<div class="bph-name">${U.esc(c.name)}<div class="dim small">Lv ${c.unit.level} ${CLASSES[c.cls].name}</div></div></div>
        <div class="bar hp"><div></div></div><div class="bar sp"><div></div></div>`);
      heroes.appendChild(card);
      c.card = card; c.hpEl = card.querySelector('.bar.hp > div'); c.spEl = card.querySelector('.bar.sp > div');
    }
    p.appendChild(heroes);
    const acts = U.el('div', 'bp-actions');
    const gl = n => `<img class="pix uiglyph" src="assets/icons/ui_${n}.png" alt="">`;
    this.speedBtn = U.el('button', 'btn ghost', `${gl('speed')} ${Settings.speed}x`);
    this.speedBtn.onclick = () => { Sound.play('click'); Settings.speed = Settings.speed >= 4 ? 1 : Settings.speed * 2; this.speedBtn.innerHTML = `${gl('speed')} ${Settings.speed}x`; saveSettings(); };
    const skip = U.el('button', 'btn ghost', `${gl('dive')} Skip`);
    skip.onclick = () => { Sound.play('click'); this.skip(); };
    acts.appendChild(this.speedBtn); acts.appendChild(skip);
    p.appendChild(acts);
    UI.root.appendChild(p);
    this.panel = p;
    this.updatePanel();
  },
  updatePanel() {
    for (const c of this.party) {
      if (!c.card) continue;
      const pc = Math.max(0, c.hp) / c.maxhp;
      c.hpEl.style.width = (pc * 100) + '%';
      c.hpEl.style.background = pc > 0.5 ? '#5fd16a' : pc > 0.25 ? '#e8c050' : '#e0473d';
      c.spEl.style.width = Math.min(100, c.mana) + '%';
      c.card.classList.toggle('ko', !c.alive);
      c.card.classList.toggle('ready', c.alive && c.mana >= 100);
    }
  },
  skip() {
    if (this.state === 'end') return;
    this.skipping = true;
    const sfx = Sound.sfxOn; Sound.sfxOn = false;
    for (let i = 0; i < 6000 && this.state !== 'end'; i++) this.step(0.05);
    Sound.sfxOn = sfx; this.skipping = false;
    this.fx.length = 0; this.shots.length = 0; this.texts.length = 0;
  },
  // ---------- simulation ----------
  update(dt) {
    this.t += dt;
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.5) this.banner = null; }
    for (const a of this.ambient) { a.y -= a.v * dt; if (a.y < 0) { a.y = 1; a.x = Math.random(); } }
    if (UI.modalOpen()) { this.updatePanel(); return; }
    let left = dt * Settings.speed;
    while (left > 0) { const s = Math.min(0.034, left); this.step(s); left -= s; }
    for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g == null ? 400 : p.g) * dt; if (p.t > p.life) this.parts.splice(i, 1); }
    for (let i = this.texts.length - 1; i >= 0; i--) { const p = this.texts[i]; p.t += dt; if (p.t > p.life) this.texts.splice(i, 1); }
    if (this.state === 'end') { this.endT += dt; if (this.endT > 1.3 && this.onEnd) { const f = this.onEnd; this.onEnd = null; f(); } }
    this.updatePanel();
  },
  step(dt) {
    this.time += dt;
    for (const c of this.all()) {
      c.anim.t += dt;
      if (c.flash > 0) c.flash -= dt;
      if (!c.alive) { c.deadT += dt; continue; }
      if (c.anim.name !== 'idle' && c.anim.name !== 'run' && c.anim.name !== 'walk' && c.anim.name !== 'dead') {
        const nm = Art.has(c.art, c.anim.name) ? c.anim.name : 'attack';
        if (c.anim.t >= Art.dur(c.art, nm)) c.anim = { name: 'idle', t: 0 };
      }
      for (const k in c.buffs) if (c.buffs[k] > 0) c.buffs[k] -= dt;
    }
    for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.t += dt; if (f.t >= f.dur) this.fx.splice(i, 1); }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt;
      if (s.t >= s.dur) { this.shots.splice(i, 1); if (s.onHit) s.onHit(); }
    }
    if (this.state === 'intro') {
      for (const e of this.enemies) {
        const d = e.homeX - e.x;
        e.x += Math.sign(d) * Math.min(Math.abs(d), 560 * this.ux * dt);
        if (Math.abs(d) > 2 && e.anim.name !== 'run' && e.anim.name !== 'walk') this.setAnim(e, Art.has(e.art, 'run') ? 'run' : 'walk');
        if (Math.abs(d) <= 2 && (e.anim.name === 'run' || e.anim.name === 'walk')) this.setAnim(e, 'idle');
      }
      if (this.time > 1.15) { this.state = 'fight'; for (const e of this.enemies) this.setAnim(e, 'idle'); }
      return;
    }
    if (this.state !== 'fight') return;
    if (this.firstBlood > 0) this.firstBlood -= dt;
    for (const c of this.all()) if (c.alive) this.think(c, dt);
    this.separate(dt);
    this.checkEnd();
  },
  pickTarget(c) {
    const foes = this.foes(c); if (!foes.length) return null;
    if (c.side === 'e') { const t = foes.find(f => f.buffs.taunt > 0); if (t) return t; }
    if (c.kind === 'melee') return foes.reduce((a, b) => this.dist(c, a) <= this.dist(c, b) ? a : b);
    const inR = foes.filter(f => this.dist(c, f) <= this.reach(c, f));
    if (inR.length) return inR.reduce((a, b) => a.hp / a.maxhp <= b.hp / b.maxhp ? a : b);
    return foes.reduce((a, b) => this.dist(c, a) <= this.dist(c, b) ? a : b);
  },
  dist(a, b) { return Math.hypot(a.x - b.x, (a.y - b.y) * 1.6); },
  reach(c, t) {
    if (c.kind === 'melee') return c.w * 0.25 + t.w * 0.3 + 18 * this.bs;
    return this.W * (c.kind === 'magic' ? 0.42 : 0.5);
  },
  moveSpeed(c) { return (80 + c.spd * 2.4) * this.ux * (c.boss ? 0.8 : 1); },
  atkInterval(c) { return U.clamp(1.3 * 30 / (20 + c.spd), 0.5, 2.4) / (c.side === 'p' && this.firstBlood > 0 ? 1.3 : 1); },
  think(c, dt) {
    if (c.vx) { c.x += c.vx * dt; c.vx *= Math.pow(0.02, dt); if (Math.abs(c.vx) < 4) c.vx = 0; }
    if (c.act) { this.runAct(c, dt); return; }
    c.atkCd -= dt; c.retarget -= dt;
    if (!c.target || !c.target.alive || c.retarget <= 0) { c.target = this.pickTarget(c); c.retarget = 0.6; }
    if (c.mana >= 100 && this.foes(c).length && this.wantsSkill(c)) { this.castSkill(c); return; }
    const t = c.target;
    if (!t) { if (c.anim.name === 'run' || c.anim.name === 'walk') this.setAnim(c, 'idle'); return; }
    c.face = t.x >= c.x ? 1 : -1;
    const d = this.dist(c, t), r = this.reach(c, t);
    if (d > r) {
      const sp = this.moveSpeed(c) * dt;
      const tx = t.x - c.face * r * 0.85, ty = t.y + (c.y - t.y) * 0.4;
      const ang = Math.atan2(ty - c.y, tx - c.x);
      c.x += Math.cos(ang) * sp; c.y += Math.sin(ang) * sp * 0.7;
      if (c.anim.name !== 'run' && c.anim.name !== 'walk') this.setAnim(c, Art.has(c.art, 'run') ? 'run' : 'walk');
      return;
    }
    if (c.anim.name === 'run' || c.anim.name === 'walk') this.setAnim(c, 'idle');
    if (c.atkCd > 0) return;
    c.atkCd = this.atkInterval(c);
    c.acts++;
    if (c.side === 'e' && c.mdef.special && c.acts % c.mdef.special.every === 0) return this.special(c);
    if (c.cls === 'cleric') {
      const hurt = this.alive('p').filter(p => p.hp < p.maxhp * 0.65);
      if (hurt.length) return this.doHeal(c, hurt.reduce((a, b) => a.hp / a.maxhp <= b.hp / b.maxhp ? a : b));
    }
    this.attack(c, t);
  },
  wantsSkill(c) {
    if (c.side === 'e') return false;
    if (c.cls === 'cleric') return this.party.some(p => !p.alive) || this.party.some(p => p.alive && p.hp < p.maxhp * 0.55);
    if (c.cls === 'vanguard') return this.party.some(p => p.alive && p.hp < p.maxhp * 0.8) || this.boss;
    return true;
  },
  // an action is an animation with an effect at its impact frame
  startAct(c, anim, impact, fn) {
    const nm = Art.has(c.art, anim) ? anim : 'attack';
    const dur = Math.max(0.3, Art.dur(c.art, nm));
    c.act = { t: 0, dur, impact: dur * impact, fn, hit: false };
    this.setAnim(c, nm);
  },
  runAct(c, dt) {
    const a = c.act; a.t += dt;
    if (!a.hit && a.t >= a.impact) { a.hit = true; a.fn(); }
    if (a.t >= a.dur) c.act = null;
  },
  attack(c, t) {
    const anim = U.pick(['attack', 'attack2', 'attack3'].filter(n => Art.has(c.art, n)));
    if (c.kind === 'melee') {
      this.startAct(c, anim, 0.55, () => {
        if (!t.alive || !c.alive) return;
        const r = BattleMath.damage(c, t, 1);
        this.addFx('slash', t.x - c.face * 6, t.y - t.h * 0.5, 0.55 * this.bs * (c.boss ? 1.5 : 1), c.face < 0, 0.28);
        this.hurt(t, r.dmg, r.crit, c, r.crit ? c.face * 260 : c.face * 70);
        c.mana = Math.min(100, c.mana + 20);
      });
    } else {
      const proj = this.projKind(c);
      this.startAct(c, anim, 0.6, () => {
        if (!t.alive || !c.alive) return;
        if (!this.skipping) Sound.play(c.kind === 'magic' ? 'magic' : 'shoot');
        this.shoot(c, t, proj, () => {
          if (!t.alive) return;
          const r = BattleMath.damage(c, t, 1);
          this.hurt(t, r.dmg, r.crit, c, c.face * 50);
          if (proj.boom) this.addFx('explosion', t.x, t.y - t.h * 0.45, 0.6 * this.bs, false, 0.45);
        });
        c.mana = Math.min(100, c.mana + 20);
      });
    }
  },
  projKind(c) {
    if (Art.has(c.art, 'proj')) {
      const P = CHAR_ART[c.art].anims.proj;
      if (c.art === 'archer' || c.art === 'skelarch') return { arrow: true };
      return { img: `c:${c.art}:proj`, fw: P.fw, n: Math.min(P.n, 5), boom: c.art === 'firewiz' };
    }
    if (c.kind === 'ranged') return { arrow: true };
    const col = c.side === 'e' ? ((c.mdef.special && c.mdef.special.fx) || '#ff6a5a') : c.cls === 'cleric' ? '#fff3a0' : '#c08aff';
    return { orb: col };
  },
  shoot(c, t, proj, onHit) {
    const sx = c.x + c.face * c.w * 0.35, sy = c.y - c.h * 0.55;
    const tx = t.x, ty = t.y - t.h * 0.5;
    const d = Math.hypot(tx - sx, ty - sy);
    this.shots.push(Object.assign({ x: sx, y: sy, tx, ty, t: 0, dur: Math.max(0.12, d / ((proj.arrow ? 1100 : 700) * Math.max(0.6, this.ux))), onHit, arc: proj.arrow ? Math.min(60, d * 0.12) : 0 }, proj));
  },
  doHeal(c, h) {
    this.startAct(c, 'attack', 0.6, () => {
      if (!h.alive || !c.alive) return;
      this.heal(h, Math.round(c.mag * 1.3 + 5));
      this.addFx('midas', h.x, h.y - h.h * 0.4, 0.8 * this.bs, false, 0.5);
      c.mana = Math.min(100, c.mana + 20);
    });
  },
  special(c) {
    const S = c.mdef.special;
    this.text(c.x, c.y - c.h - 18, S.name + '!', S.fx, 1.2, true);
    if (S.type === 'aoe') {
      const fx = SPECIAL_FX[S.name] || 'explosion';
      this.startAct(c, Art.has(c.art, 'attack2') ? 'attack2' : 'attack', 0.6, () => {
        if (!c.alive) return;
        if (!this.skipping) Sound.play('boom');
        this.shake(6);
        for (const t of this.alive('p')) {
          const r = BattleMath.damage(c, t, S.mult);
          this.addFx(fx, t.x, GROUND_FX[fx] ? t.y + 4 : t.y - t.h * 0.45, 1.0 * this.bs, false, 0.6, !!GROUND_FX[fx]);
          this.hurt(t, r.dmg, r.crit, c, c.face * 90);
        }
      });
    } else {
      const t = c.target && c.target.alive ? c.target : this.pickTarget(c); if (!t) return;
      this.startAct(c, 'attack', 0.55, () => {
        if (!t.alive || !c.alive) return;
        const r = BattleMath.damage(c, t, S.mult); this.hurt(t, r.dmg, r.crit, c, c.face * 120);
        const h = Math.round(r.dmg * 0.6); c.hp = Math.min(c.maxhp, c.hp + h);
        this.addFx('slash', t.x, t.y - t.h * 0.5, 0.6 * this.bs, c.face < 0, 0.3);
        this.text(c.x, c.y - c.h - 6, '+' + h, '#6fdc6a', 1);
      });
    }
  },
  castSkill(c) {
    c.mana = 0;
    const C = CLASSES[c.cls];
    if (!this.skipping) Sound.play('skill');
    this.text(c.x, c.y - c.h - 26, C.skill.name + '!', '#f0c64e', 1.3, true);
    this.burst(c.x, c.y - c.h * 0.5, '#f0c64e', 14);
    const foes = this.foes(c);
    switch (c.cls) {
      case 'vanguard':
        this.startAct(c, 'skill', 0.4, () => {
          if (!this.skipping) Sound.play('shield');
          for (const p of this.alive('p')) { p.buffs.shield = 5; this.addFx('shield', p.x, p.y - p.h * 0.5, 1.1 * this.bs, false, 0.7); }
          c.buffs.taunt = 5;
        });
        break;
      case 'duelist': {
        const t = c.target && c.target.alive ? c.target : foes[0];
        this.addFx('slash', c.x, c.y - c.h * 0.5, 0.7 * this.bs, false, 0.2);
        c.x = t.x - c.face * (t.w * 0.3 + 10); c.y = t.y;
        this.startAct(c, 'skill', 0.45, () => {
          this.shake(8);
          for (const f of this.foes(c)) if (this.dist(c, f) < 170 * this.bs) {
            const r = BattleMath.damage(c, f, 1.7); this.hurt(f, r.dmg, r.crit, c, c.face * 240);
            this.addFx('slash', f.x, f.y - f.h * 0.5, 0.8 * this.bs, c.face < 0, 0.3);
          }
        });
        break;
      }
      case 'ranger':
        this.startAct(c, 'skill', 0.5, () => {
          if (!this.skipping) Sound.play('shoot');
          for (const f of this.foes(c)) for (let k = 0; k < 3; k++) {
            const hit = k === 0 ? () => { if (f.alive) { const r = BattleMath.damage(c, f, 1.0); this.hurt(f, r.dmg, r.crit, c, 40); } } : null;
            this.shots.push({ x: f.x - 260 * this.ux + k * 30, y: -40 - k * 30, tx: f.x + U.rand(-12, 12), ty: f.y - f.h * 0.4, t: -k * 0.08, dur: 0.45, arrow: true, arc: 0, onHit: hit });
          }
        });
        break;
      case 'arcanist':
        this.startAct(c, 'skill', 0.55, () => {
          if (!this.skipping) Sound.play('boom');
          this.shake(10);
          for (const f of this.foes(c)) {
            this.addFx('sunstrike', f.x, f.y + 6, 1.4 * this.bs, false, 0.6, true);
            const r = BattleMath.damage(c, f, 1.9); this.hurt(f, r.dmg, r.crit, c, 60);
          }
        });
        break;
      case 'cleric':
        this.startAct(c, 'skill', 0.5, () => {
          if (!this.skipping) Sound.play('heal');
          for (const p of this.party) {
            if (p.alive) this.heal(p, Math.round(p.maxhp * 0.3)); else this.revive(p, 0.25);
            this.addFx('midas', p.x, p.y - p.h * 0.4, 1.0 * this.bs, false, 0.6);
          }
        });
        break;
      case 'prowler': {
        const t = foes.reduce((a, b) => a.hp <= b.hp ? a : b);
        this.addFx('blackhole', c.x, c.y - c.h * 0.5, 0.6 * this.bs, false, 0.35);
        c.x = t.x + (t.x > this.W / 2 ? 1 : -1) * (t.w * 0.3 + 12); c.y = t.y;
        c.face = t.x >= c.x ? 1 : -1;
        this.startAct(c, 'skill', 0.5, () => {
          if (!t.alive) return;
          const r = BattleMath.damage(c, t, 2.6, { crit: true }); this.hurt(t, r.dmg, true, c, c.face * 300);
          this.addFx('slash', t.x, t.y - t.h * 0.5, 0.9 * this.bs, c.face < 0, 0.3); this.shake(10);
        });
        break;
      }
    }
  },
  hurt(t, dmg, crit, src, kb) {
    if (!t.alive) return;
    t.hp -= dmg; t.flash = 0.1;
    if (kb && !t.boss) t.vx += kb * this.ux;
    if (t.side === 'p') t.mana = Math.min(100, t.mana + 6);
    if (!this.skipping) {
      Sound.play(crit ? 'crit' : 'hit');
      if (crit) this.shake(5);
      this.text(t.x + U.rand(-14, 14), t.y - t.h - 4, String(dmg), crit ? '#ffd84a' : t.side === 'p' ? '#ff8a7a' : '#ffffff', 0.9, crit);
      this.burst(t.x, t.y - t.h * 0.5, t.side === 'p' ? '#ff6a5a' : '#ffe0c0', crit ? 10 : 5);
    }
    if (t.hp > 0) { if (!t.act && t.anim.name !== 'run' && t.anim.name !== 'walk') this.setAnim(t, 'hurt'); return; }
    t.hp = 0; t.alive = false; t.act = null; t.deadT = 0; t.anim = { name: 'dead', t: 0 }; t.vx *= 0.5;
    if (!this.skipping) Sound.play('ko');
    if (t.side === 'e' && src && src.unit) src.unit.kills = (src.unit.kills || 0) + 1;
  },
  heal(t, amt) {
    if (!t.alive) return;
    const before = t.hp; t.hp = Math.min(t.maxhp, t.hp + amt);
    if (this.skipping) return;
    Sound.play('heal');
    if (t.hp - before >= 1) this.text(t.x, t.y - t.h - 6, '+' + Math.round(t.hp - before), '#6fdc6a', 1);
  },
  revive(t, pct) {
    if (t.alive) return;
    t.alive = true; t.hp = Math.round(t.maxhp * pct); t.anim = { name: 'idle', t: 0 }; t.atkCd = 1; t.act = null;
    this.text(t.x, t.y - t.h - 6, 'Revived!', '#fff3a0', 1.2, true);
  },
  separate(dt) {
    const L = this.all().filter(c => c.alive);
    const minD = 42 * this.bs;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      if (a.side !== b.side) continue;
      const dx = b.x - a.x, dy = (b.y - a.y) * 1.6, d = Math.hypot(dx, dy) || 0.01;
      if (d < minD) {
        const push = (minD - d) * 0.5 * Math.min(1, dt * 8);
        const ny = dy === 0 ? (i % 2 ? 1 : -1) : dy / d;
        a.y -= ny * push * 0.6; b.y += ny * push * 0.6;
        a.x -= (dx / d) * push * 0.4; b.x += (dx / d) * push * 0.4;
      }
    }
    for (const c of L) { c.y = U.clamp(c.y, this.groundTop + 6, this.groundBot); c.x = U.clamp(c.x, 24, this.W - 24); }
  },
  checkEnd() {
    if (this.state !== 'fight') return;
    if (!this.alive('p').length) this.endLose();
    else if (!this.alive('e').length) this.endWin();
  },
  syncUnits() { for (const c of this.party) { c.unit.hp = Math.max(0, Math.round(c.hp)); c.unit.ko = !c.alive; if (c.unit.ko) c.unit.hp = 0; } },
  // ---------- endings ----------
  endWin() {
    this.state = 'end'; this.endT = 0;
    if (!this.skipping) Sound.play('win');
    for (const c of this.alive('p')) { c.act = null; this.setAnim(c, 'idle'); }
    this.syncUnits();
    const F = this.level, D = G.dive;
    let xp = 0, gold = 0; const items = [], cons = [];
    const prowler = this.party.some(c => c.alive && c.cls === 'prowler');
    let eliteDrop = false;
    for (const e of this.enemies) {
      const mult = e.boss ? 6 : e.elite ? 2.5 : 1;
      xp += Math.round((3 + 1.7 * F) * mult);
      gold += Math.round((3 + 2.6 * F) * U.rand(0.8, 1.2) * (e.boss ? 12 : e.elite ? 3 : 1));
      if (e.boss) { for (let k = 0; k < 2; k++) { const it = Items.make(null, F + 1, Math.max(2, Items.rollRarity(F, 2))); it.found = true; items.push(it); } }
      else if (e.elite && !eliteDrop) { eliteDrop = true; const it = Items.make(null, F + 1, Math.max(1, Items.rollRarity(F, 1))); it.found = true; items.push(it); }
      else if (Math.random() < 0.1) { const it = Items.random(F); it.found = true; items.push(it); }
      if (Math.random() < 0.06) cons.push(U.weighted([['potion', 75], ['elixir', 15], ['feather', 10]]));
    }
    if (prowler) gold = Math.round(gold * 1.25);
    D.loot.gold += gold; D.kills += this.enemies.length; G.stats.kills += this.enemies.length;
    for (const it of items) D.loot.items.push(it);
    for (const id of cons) G.bag[id] = (G.bag[id] || 0) + 1;
    const ups = [];
    for (const c of this.party) {
      if (!c.alive) continue;
      const n = Units.gainXp(c.unit, xp, this.blessings);
      if (n) ups.push(`${U.esc(c.name)} reached <b>Lv ${c.unit.level}</b>!`);
    }
    if (ups.length) setTimeout(() => Sound.play('level'), 500);
    this.onEnd = () => {
      const body = `
        <div class="reward-row"><span class="gold"><img class="pix uiglyph" src="assets/icons/ui_coin.png" alt=""> +${gold}</span><span>✦ +${xp} XP</span></div>
        ${items.map(it => `<div class="item-card">${UI.itemHtml(it)}</div>`).join('')}
        ${cons.map(id => `<div class="cons-mini">${Icons.html(id, 24)} ${CONSUMABLES[id].name}</div>`).join('')}
        ${ups.map(s => `<div class="levelup">▲ ${s}</div>`).join('')}`;
      UI.modal({
        title: this.boss ? 'Boss Defeated!' : 'Victory!', body, dismissable: false,
        buttons: [{ label: 'Continue', cls: 'primary', onClick: () => Game.setScene(Dungeon, { returning: true, result: { outcome: 'win', ent: this.arg.ent } }) }],
      });
    };
  },
  endLose() {
    this.state = 'end'; this.endT = -0.8;
    if (!this.skipping) Sound.play('lose');
    this.syncUnits();
    const D = G.dive;
    const lostItems = D.loot.items.filter(i => i.found).length + G.roster.reduce((n, u) => n + Object.values(u.equip).filter(i => i && i.found).length, 0);
    const summary = Dungeon.wipeCore();
    this.onEnd = () => {
      UI.modal({
        title: 'The Squad Has Fallen', dismissable: false, body: `
          <p>Darkness closes in. The guild's rescue crew hauls your divers back to the surface, battered but alive.</p>
          <p class="warn">Lost in the depths: <b>${D.loot.gold} gold</b> and <b>${lostItems} found item${lostItems === 1 ? '' : 's'}</b>.</p>
          <p class="dim">Gear from the vault is safe, and so are the supplies left in your bag.</p>`,
        buttons: [{ label: 'Return to the guild', cls: 'primary', onClick: () => { Dungeon.map = null; Game.setScene(GuildScene, { summary }); } }],
      });
    };
  },
  onKey(k, down) {
    if (!down || UI.modalOpen()) return;
    if (k === ' ' || k === 's' || k === 'S') this.skip();
    else if (k === 'f' || k === 'F') this.speedBtn.click();
  },
  // ---------- fx helpers ----------
  shake(n) { if (!this.skipping) Game.shake = Math.max(Game.shake, n); },
  text(x, y, text, color, life, big) { if (!this.skipping) this.texts.push({ x, y, text, color, t: 0, life: life || 1, big }); },
  burst(x, y, color, n) { if (this.skipping) return; for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: U.rand(-140, 140), vy: U.rand(-220, -40), t: 0, life: U.rand(0.3, 0.7), color, g: 600, size: U.rand(2, 4) }); },
  addFx(key, x, y, scale, flip, dur, ground) { if (!this.skipping) this.fx.push({ key, x, y, scale, flip, t: 0, dur: dur || 0.5, ground }); },
  // ---------- render ----------
  render(c) {
    const W = this.W, AH = this.AH, th = this.theme, t = Game.time, bs = this.bs;
    c.fillStyle = '#07050b'; c.fillRect(0, 0, W, Game.H);
    const bgIm = this.arena && Art.img['a:' + this.arena[0]];
    if (bgIm && bgIm.width) {
      c.imageSmoothingEnabled = true;
      c.drawImage(bgIm, this.bgx, this.bgy, Math.round(1280 * this.bgk), Math.round(720 * this.bgk));
      c.imageSmoothingEnabled = false;
    } else {
      const fb = Art.bg(th.bg, th.bgTint);
      if (fb) { const k = Math.max(W / fb.width, AH / fb.height); c.drawImage(fb, Math.round((W - fb.width * k) / 2), Math.round(AH - fb.height * k), Math.round(fb.width * k), Math.round(fb.height * k)); }
    }
    const vg = c.createRadialGradient(W / 2, AH * 0.62, AH * 0.35, W / 2, AH * 0.62, W * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.4)');
    c.fillStyle = vg; c.fillRect(0, 0, W, AH);
    const mote = th.light === '#ffc08a' ? 'rgba(255,170,90,0.4)' : 'rgba(220,230,255,0.3)';
    for (const a of this.ambient) { c.fillStyle = mote; c.fillRect(a.x * W, a.y * AH, a.s, a.s); }
    for (const f of this.fx) if (f.ground) this.drawFx(c, f);
    const list = this.all().slice().sort((a, b) => a.y - b.y);
    for (const u of list) {
      if (!u.alive && u.side === 'e' && u.deadT > 1.4) continue;
      const x = u.x + u.ox, y = u.y + u.oy;
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x, y - 2, Math.max(18, u.w * 0.42), 6 + bs * 2, 0, 0, 7); c.fill();
      if (u.alive && (u.elite || u.boss)) {
        c.globalAlpha = 0.25 + Math.sin(t * 4 + u.x) * 0.1; c.fillStyle = u.boss ? '#ff3a5a' : '#f0c64e';
        c.beginPath(); c.ellipse(x, y - 2, u.w * 0.6 + 6, 10 + bs * 3, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      }
      if (u.alive && u.buffs.shield > 0) {
        c.globalAlpha = 0.16 + Math.sin(t * 6) * 0.05; c.fillStyle = '#7fc0ff';
        c.beginPath(); c.ellipse(x, y - u.h * 0.5, Math.max(30, u.w * 0.6), u.h * 0.6, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      }
      const fadeA = u.alive ? 1 : u.side === 'e' ? U.clamp(1.4 - u.deadT, 0, 1) : 1;
      const loop = u.anim.name === 'idle' || u.anim.name === 'run' || u.anim.name === 'walk';
      Art.drawChar(c, u.art, u.anim.name, u.anim.t, x, y, u.sc, u.face < 0, { loop, white: u.flash > 0 && u.alive, alpha: fadeA });
      if (u.alive) {
        const bw = U.clamp(u.w * 0.8, 44, 90), by = y - u.h - 10;
        if (!u.boss) this.bar(c, x, by, bw, u.hp / u.maxhp, u.side === 'p' ? (u.hp / u.maxhp > 0.5 ? '#5fd16a' : u.hp / u.maxhp > 0.25 ? '#e8c050' : '#e0473d') : '#e0473d', 5);
        if (u.side === 'p') this.bar(c, x, by + 6, bw, u.mana / 100, u.mana >= 100 ? '#ffe070' : '#c89a3a', 2);
        if (u.elite) { c.fillStyle = '#f0c64e'; c.font = 'bold 12px "Pixelify Sans", monospace'; c.textAlign = 'center'; c.fillText('ELITE', x, by - 4); }
      }
    }
    for (const s of this.shots) {
      if (s.t < 0) continue;
      const k = Math.min(1, s.t / s.dur);
      const x = U.lerp(s.x, s.tx, k), y = U.lerp(s.y, s.ty, k) - Math.sin(k * Math.PI) * s.arc;
      const k2 = Math.max(0, k - 0.05);
      const px = U.lerp(s.x, s.tx, k2), py = U.lerp(s.y, s.ty, k2) - Math.sin(k2 * Math.PI) * s.arc;
      const ang = Math.atan2(y - py, x - px);
      if (s.arrow) {
        const L = 10 + bs * 6;
        c.save(); c.translate(x, y); c.rotate(ang);
        c.fillStyle = '#e8dcc0'; c.fillRect(-L, -1, L, 2); c.fillStyle = '#fff'; c.fillRect(0, -2, 4, 4);
        c.fillStyle = '#c04a3a'; c.fillRect(-L, -2, 3, 4); c.restore();
      } else if (s.img) {
        const im = Art.img[s.img];
        if (im && im.width) {
          const fr = Math.floor(s.t * 14) % s.n, fw = s.fw;
          c.save(); c.translate(x, y); c.rotate(ang);
          c.drawImage(im, fr * fw, 0, fw, im.height, -fw * bs / 2, -im.height * bs / 2, fw * bs, im.height * bs);
          c.restore();
        }
      } else {
        c.fillStyle = s.orb; c.globalAlpha = 0.35; c.beginPath(); c.arc(x, y, 5 * bs + 6, 0, 7); c.fill();
        c.globalAlpha = 1; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill();
        if (Math.random() < 0.6) this.parts.push({ x, y, vx: U.rand(-20, 20), vy: U.rand(-20, 20), t: 0, life: 0.3, color: s.orb, g: 0, size: 2 });
      }
    }
    for (const f of this.fx) if (!f.ground) this.drawFx(c, f);
    for (const p of this.parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.life); c.fillStyle = p.color; c.fillRect(p.x, p.y, p.size, p.size); }
    c.globalAlpha = 1;
    const boss = this.enemies.find(e => e.boss);
    if (boss) {
      const bw = Math.min(560, W * 0.7), bx = (W - bw) / 2, by = 16;
      c.fillStyle = 'rgba(10,6,16,0.85)'; c.fillRect(bx - 6, by - 6, bw + 12, 36);
      c.fillStyle = '#3a1a1a'; c.fillRect(bx, by + 12, bw, 12);
      c.fillStyle = '#c0304a'; c.fillRect(bx, by + 12, bw * Math.max(0, boss.hp / boss.maxhp), 12);
      c.fillStyle = '#f0e6d0'; c.font = 'bold 15px "Pixelify Sans", monospace'; c.textAlign = 'center'; c.fillText(boss.name, W / 2, by + 7);
    }
    c.textAlign = 'center';
    for (const p of this.texts) {
      const k = p.t / p.life;
      const sz = p.big ? 22 + bs * 3 : 16 + bs * 2;
      c.font = `bold ${sz}px "Pixelify Sans", monospace`;
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const yy = p.y - U.easeOut(Math.min(1, k * 2)) * 34;
      const sc = p.t < 0.12 ? 1 + (0.12 - p.t) * 6 : 1;
      c.save(); c.translate(p.x, yy); c.scale(sc, sc);
      c.fillStyle = '#000'; c.fillText(p.text, 2, 2); c.fillStyle = p.color; c.fillText(p.text, 0, 0);
      c.restore();
    }
    c.globalAlpha = 1;
    if (this.banner) {
      const k = this.banner.t;
      const a = k < 0.2 ? k / 0.2 : k > 1.1 ? Math.max(0, 1 - (k - 1.1) / 0.4) : 1;
      c.globalAlpha = a;
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(0, AH * 0.3 - 40, W, 70);
      c.font = `bold ${30 + bs * 6}px "Pixelify Sans", monospace`; c.textAlign = 'center';
      c.fillStyle = '#000'; c.fillText(this.banner.text, W / 2 + 3, AH * 0.3 + 13);
      c.fillStyle = this.banner.color; c.fillText(this.banner.text, W / 2, AH * 0.3 + 10);
      c.globalAlpha = 1;
    }
  },
  drawFx(c, f) {
    const meta = FX_ART[f.key]; const im = Art.img['f:' + f.key];
    if (!meta || !im || !im.width) return;
    const fr = Math.min(meta.n - 1, Math.floor(f.t / f.dur * meta.n));
    const S = meta.size, sz = S * f.scale;
    c.save(); c.translate(Math.round(f.x), Math.round(f.y)); if (f.flip) c.scale(-1, 1);
    c.drawImage(im, fr * S, 0, S, S, Math.round(-sz / 2), Math.round(f.ground ? -sz : -sz / 2), Math.round(sz), Math.round(sz));
    c.restore();
  },
  bar(c, x, y, w, p, col, h) {
    c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    c.fillStyle = col; c.fillRect(x - w / 2, y, w * U.clamp(p, 0, 1), h);
  },
};
