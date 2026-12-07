'use strict';
/* Shipwright demos, run by the real game engine (swapped in for a moment; silent, no fog), drawn into a menu canvas:
   - a part on your design (parts menu): weapons fire at what they're made for; defensive parts take the fire they answer;
     sensors show their sight rings; plating compares the ship without / with the plate under autocannon and naval-gun fire
   - engines / armor (Shipwright): all six options side by side — engines race, armor levels take the same fire
   Every hit shows its damage. */
const PartDemo = {
  G: null, bg: null, canvas: null, sc: null, last: 0, view: null, hl: null, tag: null,
  // run fn with the demo world in Game (the menu's background battle, music, sound and network stay untouched)
  swap(fn) {
    const keep = { G: Game.G, bg: Game.bg, running: Game.running, paused: Game.paused, onEnd: Game.onEnd, emit: Game.emit };
    const play = SFX.play, mset = MUSIC.set;
    SFX.play = () => {}; MUSIC.set = () => {}; Game.emit = () => {};
    Game.G = this.G; Game.bg = this.bg;
    try { return fn(); } finally {
      this.G = Game.G; this.bg = Game.bg;
      Object.assign(Game, keep); SFX.play = play; MUSIC.set = mset;
    }
  },
  // a premade that carries a weapon matching test(w) (the attacker for defensive parts)
  foe(test, dom) {
    const L = LIBRARY.map(sanitizeDesign).filter(d => (!dom || HULLS[d.hull].domain === dom) && d.w.some(k => WEAPONS[k] && test(WEAPONS[k])));
    return L.sort((a, b) => designStats(a).cost - designStats(b).cost)[0] || null;
  },
  dummy(hull) { const h = HULLS[hull]; return sanitizeDesign({ name: 'Target', hull, tier: 1, engine: 'diesel', armor: 'none', w: h.tiers[0].mounts.map(() => 'none') }); },
  // a test boat with weapon k on every mount it fits (the smallest surface hull that takes it)
  gunBoat(k) {
    for (const hull of ['gunboat', 'corvette', 'destroyer', 'dreadnought']) {
      const h = HULLS[hull];
      for (let t = 1; t <= h.tiers.length; t++) {
        const ms = h.tiers[t - 1].mounts;
        if (ms.some(m => fits(k, m.t, hull))) return sanitizeDesign({ name: WEAPONS[k].name, hull, tier: t, engine: 'diesel', armor: 'none', w: ms.map(m => fits(k, m.t, hull) ? k : 'none') });
      }
    }
    return null;
  },
  with(d, o) { return sanitizeDesign(Object.assign({}, d, { w: d.w.slice() }, o)); },
  // under fire: an autocannon boat and a naval-gun boat (the rows of plating / armor comparisons)
  fire() { return { auto: this.gunBoat('auto'), naval: this.gunBoat('naval') }; },
  // what to show for a part on mount mi: rows of { mine, foes: [[design, dx]], label }
  scenario(d, k, mi) {
    const w = WEAPONS[k] || {}, mine = sanitizeDesign(d), dom = HULLS[mine.hull].domain;
    const one = (foe, dx, o) => Object.assign({ rows: [{ mine, foes: foe ? [[foe, dx]] : [] }] }, o);
    if (w.dmg) {
      const best = ['sub', 'air', 'sea'].filter(t => hitMul(w, t)).sort((a, b) => hitMul(w, b) - hitMul(w, a))[0];
      const reach = clamp((w.range || 260) * 0.8, 150, 520);
      if (!best) return one(null, 0, { shore: true, shoot: 'me', reach });
      return one(this.dummy(best === 'sub' ? 'submarine' : best === 'air' ? 'heli' : 'gunboat'), reach, { shoot: 'me' });
    }
    if (w.raid) return one(null, 0, { shore: true, shoot: 'me', sail: true, reach: 300 });
    if (w.sight || w.radar || w.sonar) { const v = designStats(mine).vision; return one(this.dummy(w.sonar ? 'submarine' : w.radar ? 'heli' : 'gunboat'), v * 0.85, { shoot: 'none', ring: true, wide: v + 200 }); }
    if (w.hpBonus && mi != null) {   // plating: without / with, under autocannon and naval-gun fire
      const bare = this.with(mine, {}); bare.w[mi] = 'none';
      const F = this.fire();
      const tag = (x, name, gun) => { const st = designStats(x); return name + ' · hull ' + st.hp + (st.armor ? ' · -' + st.armor + '/hit' : '') + ' · speed ' + st.speed + ' — vs ' + gun; };
      return { shoot: 'foe', rows: [
        { mine: bare, foes: [[F.auto, 180]], label: tag(bare, 'No plate', 'Autocannon') }, { mine, foes: [[F.auto, 180]], label: tag(mine, w.name, 'Autocannon') },
        { mine: bare, foes: [[F.naval, 290]], label: tag(bare, 'No plate', 'Naval Gun') }, { mine, foes: [[F.naval, 290]], label: tag(mine, w.name, 'Naval Gun') }] };
    }
    const vsMe = dom === 'air' ? 'air' : dom === 'sub' ? 'sub' : 'sea';
    const hitsMe = x => x.dmg && hitMul(x, vsMe);
    const pick = w.antitorp ? this.foe(x => x.proj === 'torpedo' && hitMul(x, vsMe), 'sea')
      : w.antimissile ? this.foe(x => x.proj === 'missile' && hitMul(x, vsMe))
      : w.flares || w.jam || w.stealth ? this.foe(x => x.proj === 'missile' && hitMul(x, 'air'))
      : this.foe(hitsMe, 'sea');
    const f = pick || this.foe(hitsMe);
    return one(f, f ? clamp(designStats(f).range * 0.8, 150, 400) : 200, { shoot: 'foe' });
  },
  // all six engines (a race) or all six armor levels (the same fire) on this design
  compare(kind, d) {
    const mine = sanitizeDesign(d);
    if (kind === 'engine') return { shoot: 'none', race: true, rows: Object.keys(ENGINES).map(e => { const x = this.with(mine, { engine: e }); return { mine: x, key: e, label: ENGINES[e].name + ' · speed ' + designStats(x).speed }; }) };
    const F = this.fire();
    return { shoot: 'foe', rows: Object.keys(ARMORS).map(a => { const x = this.with(mine, { armor: a }), st = designStats(x);
      return { mine: x, key: a, foes: [[F.auto, 170], [F.naval, 300]], label: (ARMORS[a].armor ? '-' + ARMORS[a].armor + '/hit' : 'No armor') + ' · hull ' + st.hp + ' · speed ' + st.speed }; }) };
  },
  show(canvas, d, k, mi) { this.hl = null; this.start(canvas, this.scenario(d, k, mi), 'part:' + k); },
  // Shipwright engine / armor rows; hovering another option of the same kind only moves the highlight
  showCompare(canvas, kind, d, hl) {
    const tag = 'cmp:' + kind + ':' + JSON.stringify(sanitizeDesign(d));
    this.hl = hl;
    if (this.G && this.canvas === canvas && this.tag === tag) return;
    this.start(canvas, this.compare(kind, d), tag);
  },
  start(canvas, sc, tag) {
    this.canvas = canvas; this.sc = sc; this.tag = tag;
    const designs = [sc.rows[0].mine], foes = sc.rows.flatMap(r => r.foes || []).map(f => f[0]);
    const cfg = { demo: true, partDemo: true, lanes: LANES, title: '', music: null,
      sides: [{ human: false, designs, supply: 0, hq: 99999 }, { human: false, designs: foes.length ? [foes[0]] : designs, supply: 0, hq: 99999 }] };
    this.G = null;
    this.swap(() => { Game.start(cfg); for (const s of Game.G.sides) s.supply = 0; });
    this.spawn(-1);
    this.last = performance.now();
  },
  // place (or replace) row r's ships (-1: every row): ours on the left, attackers / targets at their reach
  spawn(r) {
    const sc = this.sc; if (!sc) return;
    this.swap(() => {
      const G = Game.G, n = sc.rows.length, first = Math.max(0, Math.floor((G.lanes - n) / 2));
      const x0 = sc.shore ? W - COAST - sc.reach - 30 : sc.race ? COAST + 60 : 760;
      sc.rows.forEach((row, i) => {
        if (r >= 0 && r !== i) return;
        G.ships = G.ships.filter(u => u.row !== i);
        const lane = first + i, y = G.laneY[lane];
        const put = (side, d, x, hold) => { const u = Game.spawnShip(G.sides[side], d, lane, false); u.x = x; u.y = y; u.offT = y; u.px = null; u.hold = hold; u.demoHome = x; u.row = i; return u; };
        const me = put(0, row.mine, x0, !sc.sail);
        if (sc.shoot === 'none' || sc.shoot === 'foe') me.noFire = true;   // sensors look; defensive parts just take the fire
        for (const [fd, dx] of row.foes || []) { const f = put(1, fd, x0 + dx, true); if (sc.shoot === 'none' || sc.shoot === 'me') f.noFire = true; }
      });
      const span = sc.race ? W - 2 * COAST : sc.shore ? W - x0 + 90 : sc.wide || Math.max(...sc.rows.map(row => Math.max(0, ...(row.foes || []).map(f => f[1])))) + 240;
      this.view = { x: sc.race ? COAST : sc.shore ? x0 - 90 : x0 - 120, w: span, y0: G.laneY[first] - G.laneH / 2, h: n * G.laneH, first };
    });
  },
  stop() { this.G = null; this.bg = null; this.canvas = null; this.sc = null; this.tag = null; this.hl = null; },
  tick() {
    const c = this.canvas; if (!c || !this.G) return;
    if (!c.isConnected) { this.stop(); return; }
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    const sc = this.sc;
    this.swap(() => {
      const G = Game.G;
      const dmg = Game.damage;   // damage numbers over every ship hit
      Game.damage = function (e, amt, srcSide, at) {
        const h0 = e.hp, r = dmg.call(this, e, amt, srcSide, at);
        if (!e.isB && h0 > e.hp) G.texts.push({ x: e.x + rand(-14, 14), y: e.y - 26, text: String(Math.max(1, Math.round(h0 - Math.max(0, e.hp)))), t: 0.9, max: 0.9, color: e.side === 0 ? '#ff8a7a' : '#ffd36b', size: 22 });
        return r;
      };
      try {
        for (const u of G.ships) if (!u.dead) {
          if (u.noFire) for (const m of u.mounts || []) m.cd = 9;
          if (sc.race && u.side === 0) {   // engines: each row sails at its own speed and starts over at the far shore
            u.x += u.speed * dt; u.v = u.speed;
            if (u.x > W - COAST - 40) u.x = COAST + 60;
            u.demoHome = u.x;
          } else if (u.hold && u.demoHome != null) u.x = u.demoHome;
          if (sc.shoot === 'foe' && u.side === 0) u.hp = Math.max(u.hp, u.maxhp * 0.15);   // our ship takes the fire and stays afloat
          if (u.offT != null && u.domain !== 'air') u.y = u.offT;
        }
        Game.update(dt);
      } finally { Game.damage = dmg; }
      G.sides.forEach(s => { s.hq.hp = s.hq.maxhp; });
      if (sc.sail) for (const u of G.ships) if (!u.dead && u.side === 0 && u.x > W - COAST - 40) u.x = this.view.x + 60;   // raiders start over
    });
    // a row whose ship or target sank: back after a moment
    sc.rows.forEach((row, i) => {
      const G = this.G, alive = side => G.ships.some(u => !u.dead && u.row === i && u.side === side);
      if (!alive(0) || ((row.foes || []).length && !alive(1))) { row.t = (row.t || 0) + dt; if (row.t > 0.8) { row.t = 0; this.spawn(i); } }
    });
    this.draw();
  },
  draw() {
    const c = this.canvas, cx = c.getContext('2d'), v = this.view, sc = this.sc;
    const s = Math.min(c.width / v.w, c.height / v.h), x0 = v.x - (c.width / s - v.w) / 2, y0 = v.y0 - (c.height / s - v.h) / 2;
    cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, c.width, c.height);
    cx.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
    this.swap(() => { const ns = Game.noShake; Game.noShake = true; Game.draw(cx); Game.noShake = ns; });
    if (sc.ring) {   // sight, and how far it sees aircraft / subs
      const u = this.G.ships.find(x => !x.dead && x.side === 0);
      if (u) {
        const st = designStats(u.design), seeAir = st.radar ? st.vision : st.vision * BLIND_DETECT, seeSub = st.sonar ? st.vision : st.vision * BLIND_DETECT;
        const ring = (r, col, dash) => { cx.setLineDash(dash); cx.strokeStyle = col; cx.lineWidth = 2 / s; cx.beginPath(); cx.arc(u.x, u.y, r, 0, TAU); cx.stroke(); };
        ring(st.vision, '#e6eef3', []); ring(seeAir, '#ffb02a', [10 / s, 8 / s]); ring(seeSub, '#4fd0ff', [4 / s, 8 / s]); cx.setLineDash([]);
      }
    }
    // row labels (screen space); the hovered option in gold
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.font = '14px Relay, sans-serif'; cx.textBaseline = 'middle';
    sc.rows.forEach((row, i) => {
      if (!row.label) return;
      const y = (this.G.laneY[v.first + i] - this.G.laneH * 0.36 - y0) * s, on = row.key != null && row.key === this.hl;
      const tw = cx.measureText(row.label).width + 10;
      cx.fillStyle = 'rgba(4,8,12,0.72)'; cx.fillRect(4, y - 9, tw, 18);
      cx.fillStyle = on ? '#ffd36b' : '#cfdbe3'; cx.fillText(row.label, 9, y);
    });
    cx.restore();
  },
};
