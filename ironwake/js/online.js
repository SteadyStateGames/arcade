'use strict';
/* Online match sync. The host runs the real simulation and streams snapshots + effect events;
   the guest renders them and sends its commands back. */
const KIND_IDX = BUILD_ORDER;              // building kind <-> index
const PROJ_KINDS = ['shell', 'torpedo', 'rocket', 'missile', 'depth', 'bomb', 'arty'];
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

const Online = {
  snapT: 0, SNAP: 1 / 12, last: null,

  /* ---------- host ---------- */
  hostTick(dt) {
    const G = Game.G;
    this.pingTick();
    this.collectNew(G);
    this.snapT -= dt;
    if (this.snapT > 0) return;
    this.snapT = this.SNAP;
    if (Net.buffered() > 512 * 1024) return;          // let a slow link catch up
    Net.send({ t: 'snap', s: this.snapshot(G), ev: G.ev });
    G.ev = [];
  },
  // emit newly created visual objects that the guest must recreate
  collectNew(G) {
    for (const p of G.projs) if (!p._s) {
      p._s = 1;
      G.ev.push(['pj', PROJ_KINDS.indexOf(p.kind), p.side, r1(p.x), r1(p.y), r1(p.tx != null ? p.tx : 0), r1(p.ty != null ? p.ty : 0), Math.round(p.sp), r2(p.delay || 0), r2(p.a || 0), p.tgt && !p.tgt.isB ? p.tgt.id : 0, p.heavy ? 1 : 0, r1(p.life || 0),
        (p.rail ? 1 : 0) | (p.aa ? 2 : 0) | ((p.splash || 0) >= 40 ? 4 : 0) | (p.kind === 'torpedo' && p.splash ? 8 : 0) | ((p.turn || 0) > 1.5 ? 16 : 0) | (p.flak ? 32 : 0)]);
    }
    for (const w of G.wrecks) if (!w._s) { w._s = 1; G.ev.push(['wr', Math.round(w.x), Math.round(w.y), r2(w.ang), IMG.wreck.indexOf(w.img), r2(w.scale), r1(w.t)]); }
    for (const t of G.texts) if (!t._s) { t._s = 1; G.ev.push(['tx', t]); }
    for (const t of G.tracers) if (!t._s) { t._s = 1; G.ev.push(['tr', Math.round(t.x1), Math.round(t.y1), Math.round(t.x2), Math.round(t.y2), r2(t.t), r2(t.max), t.color, t.w]); }
    for (const f of G.fx) if (!f._s) {
      f._s = 1;
      if (f.type === 'muzzle' || f.type === 'heal' || f.type === 'scorch' || f.type === 'launchTrail' || f.type === 'blackout') G.ev.push(['p', f]);
    }
  },
  snapshot(G) {
    return {
      time: r1(G.time), ot: r2(G.otMul || 1), oti: r2(G.otInc || 1), shake: r1(G.shake), flash: r2(G.flash), alert: G.alert, over: G.over, bossT: Math.round(G.bossT || 0),
      ships: G.ships.filter(s => !s.dead).map(s => [s.id, s.side, s.boss ? -1 : G.sides[s.side].dlib.indexOf(s.design), Math.round(s.x), Math.round(s.y), Math.round(s.hp), Math.round(s.maxhp), Math.round(s.v), s.lane,
        s.mounts.map(m => r2(m.ang)), s.mounts.map(m => m.frame | 0), s.exposed > 0 ? 1 : 0, r2(s.ang), s.hold ? 1 : 0, s.ammo | 0,
        s.parts ? s.parts.map(P => Math.max(0, Math.round(P.hp))) : 0, s.phase | 0, s.rank | 0]),
      br: G.barrages.map(B => [B.side, B.lane, r1(B.t), B.max]),
      bs: G.bossStrike ? [G.bossStrike.id, G.bossStrike.lane, Math.round(G.bossStrike.x0), Math.round(G.bossStrike.x1), r1(G.bossStrike.t), G.bossStrike.max, G.bossStrike.dir] : 0,
      sides: G.sides.map(side => ({
        supply: Math.floor(side.supply), io: side.icptOff ? 1 : 0, sp: Math.round(side.special || 0), lvl: side.baseLvl, bu: r1(side.baseUpT), q: side.queue.map(q => [q.slot, q.lane, q.crew || 0]),
        crews: side.crew.map(c => ({ sd: c.designs.map(d => side.dlib.indexOf(d)), rf: c.refit.map(r1), so: c.slotsOpen, lane: c.lane, cursor: c.cursor })),
        hq: [Math.round(side.hq.hp), side.hq.maxhp, r2(side.hq.angs[0]), r2(side.hq.angs[1]), r2(side.hq.aang), side.hq.aim ? [side.hq.aim.x, side.hq.aim.y] : 0, side.hq.aframe | 0],
        b: side.buildings.filter(b => b.kind !== 'hq').map(b => [b.pad, KIND_IDX.indexOf(b.kind), b.lvl, Math.round(b.hp), Math.round(b.maxhp), r1(b.build), r1(b.buildMax || 2), r2(b.ang || 0), b.frame | 0, b.icd > 0 ? 1 : 0, r1(b.launchT || 0), b.invested, b.job ? [b.job.slot, r1(b.job.t), r1(b.job.total), b.job.lane, b.job.crew || 0] : 0, b.aim ? [b.aim.x, b.aim.y] : 0, b.kind === 'silo' ? [(b.store || []).map(k => MISSILE_ORDER.indexOf(k)), (b.craft || []).map(c => [MISSILE_ORDER.indexOf(c.key), r1(c.t), r1(c.total)])] : 0]),
        stats: side.stats,
        rs: [Object.keys(side.research.done), side.research.cur ? [side.research.cur.id, r1(side.research.cur.t), side.research.cur.total] : 0],
      })),
      missiles: G.missiles.map(m => [MISSILE_ORDER.indexOf(m.key), m.side, Math.round(m.sx), Math.round(m.sy), Math.round(m.tx), Math.round(m.ty), r2(m.t), r2(m.T), Math.round(m.peak || 200), Math.round(m.hEnd || 0)]),
    };
  },
  hostOnMessage(m) {
    const G = Game.G;
    if (m.t === 'cmd' && G && !G.over) {
      // versus: the guest commands side 1; co-op: the guest is crew 1 of the shared side 0
      const coop = !!G.cfg.coop, sideIdx = coop ? 0 : 1, crew = coop ? 1 : 0, c = G.sides[sideIdx].crew[crew];
      if (m.lane != null) c.lane = clamp(m.lane | 0, 0, G.lanes - 1);
      if (m.cursor != null) c.cursor = clamp(m.cursor | 0, 0, G.sides[sideIdx].pads.length - 1);
      Game.cmd(sideIdx, m.a, m.arg, crew);
    }

  },

  /* ---------- guest ---------- */
  guestCmd(side, action, arg) {
    const G = Game.G;
    switch (action) {
      case 'lane': side.lane = clamp(arg, 0, G.lanes - 1); return true;
      case 'laneUp': side.lane = (side.lane + G.lanes - 1) % G.lanes; SFX.play('tick'); return true;
      case 'laneDown': side.lane = (side.lane + 1) % G.lanes; SFX.play('tick'); return true;
      case 'padPrev': case 'padNext': {
        const own = side.pads.map((p, k) => k).filter(k => Game.ownsPad(side, side.pads[k]));
        const at = Math.max(0, own.indexOf(side.cursor)), step = action === 'padNext' ? 1 : own.length - 1;
        side.cursor = own[(at + step) % own.length]; SFX.play('tick'); return true;
      }
      case 'pad': side.cursor = arg; return true;
    }
    Net.send({ t: 'cmd', a: action, arg: arg == null ? null : arg, lane: side.lane, cursor: side.cursor, crew: Game.localCrew });
    return true;
  },
  guestOnMessage(m) {

    if (m.t === 'snap') { this.last = m.s; this.applySnap(m.s); (m.ev || []).forEach(e => this.applyEvent(e)); }
  },
  applySnap(S) {
    const G = Game.G; if (!G) return;
    const me = Game.localSides()[0];
    G.time = S.time; G.otMul = S.ot || 1; G.otInc = S.oti || 1;
    if (G.otMul > 1 && !G.otOn) { G.otOn = true; SFX.play('notify'); }
    G.shake = Math.max(G.shake, S.shake); G.flash = Math.max(G.flash, S.flash); G.bossT = S.bossT;
    G.alert = S.alert;
    // ships
    const byId = new Map(G.ships.map(s => [s.id, s]));
    const seen = new Set();
    for (const a of S.ships) {
      const [id, sideIdx, di, x, y, hp, maxhp, v, lane, angs, frames, exposed, ang, hold, ammo, parts, phase, rank] = a;
      seen.add(id);
      let s = byId.get(id);
      if (!s) {
        const side = G.sides[sideIdx];
        const boss = di === -1;
        const d = boss ? Game.bossDesign() : side.dlib[di];
        if (!d) continue;
        s = Game.spawnShip(side, d, lane, boss);
        s.id = id; s.x = x; s.y = y;
      }
      s.nx = x; s.ny = y;
      if (hp < s.hp) s.flash = 0.12;
      s.hp = hp; s.maxhp = maxhp; s.v = v; s.lane = lane; s.exposed = exposed ? 1 : 0; s.nang = ang; s.hold = !!hold; s.ammo = ammo;
      s.mounts.forEach((m, i) => { if (angs[i] != null) m.ang = angs[i]; m.frame = frames[i] || 0; });
      if (parts && s.parts) parts.forEach((h, k) => { const P = s.parts[k]; if (!P) return; if (h < P.hp) s.flash = 0.12; P.hp = h; if (h <= 0 && !P.dead) Game.breakPart(s, P, true); });
      if (phase) s.phase = phase;
      s.rank = rank | 0;   // veterancy chevrons (the rank-up burst arrives as an fx event)
    }
    G.barrages = (S.br || []).map(([side, lane, t, max]) => ({ side, lane, t, max, x0: COAST + 10, x1: W - COAST - 10, dir: G.sides[side].dir }));
    G.bossStrike = S.bs ? { id: S.bs[0], lane: S.bs[1], x0: S.bs[2], x1: S.bs[3], t: S.bs[4], max: S.bs[5], dir: S.bs[6] } : null;
    for (const s of G.ships) if (!seen.has(s.id) && s.domain === 'sea') Game.addSinker(s);   // sunk on the host
    G.ships = G.ships.filter(s => seen.has(s.id));
    // sides & buildings
    S.sides.forEach((ss, i) => {
      const side = G.sides[i];
      side.supply = ss.supply; side.special = ss.sp || 0;
      if (ss.lvl !== side.baseLvl) side.baseLvl = ss.lvl;
      side.baseUpT = ss.bu; side.icptOff = !!ss.io;
      ss.crews.forEach((cs, ci) => {
        const c = side.crew[ci]; if (!c) return;
        c.refit = cs.rf; c.slotsOpen = cs.so; c.designs = cs.sd.map((k, j) => side.dlib[k] || c.designs[j]);
        if (!(i === me && ci === Game.localCrew)) { c.lane = cs.lane; c.cursor = cs.cursor; }
      });
      side.queue = ss.q.map(([slot, lane, crew]) => ({ slot, lane, crew, d: (side.crew[crew] || side.crew[0]).designs[slot] }));
      side.stats = ss.stats;
      if (ss.rs) {
        const done = {}; ss.rs[0].forEach(k => { done[k] = true; });
        side.research.done = done;
        side.research.cur = ss.rs[1] ? { id: ss.rs[1][0], t: ss.rs[1][1], total: ss.rs[1][2] } : null;
      }
      side.hq.hp = ss.hq[0]; side.hq.maxhp = ss.hq[1]; side.hq.angs[0] = ss.hq[2]; side.hq.angs[1] = ss.hq[3]; side.hq.aang = ss.hq[4]; side.hq.aim = ss.hq[5] ? { x: ss.hq[5][0], y: ss.hq[5][1] } : null; side.hq.aframe = ss.hq[6] || 0;
      const keep = new Set();
      for (const a of ss.b) {
        const [pad, ki, lvl, hp, maxhp, build, buildMax, ang, frame, icd, launchT, invested, job, aim, silo] = a;
        const kind = KIND_IDX[ki];
        keep.add(pad);
        let b = side.pads[pad].b;
        if (!b || b.kind !== kind) { if (b) Game.removeBuilding(b); b = Game.placeBuilding(side, pad, kind, true); }
        if (hp < b.hp) b.flash = 0.12;
        Object.assign(b, { lvl, hp, maxhp, build, buildMax, ang, frame, icd: icd ? 1 : 0, launchT, invested });
        if (silo) { b.store = silo[0].map(k => MISSILE_ORDER[k]); b.craft = silo[1].map(c => ({ key: MISSILE_ORDER[c[0]], t: c[1], total: c[2] })); }
        b.job = job ? { slot: job[0], t: job[1], total: job[2], lane: job[3], crew: job[4] || 0, d: (side.crew[job[4] || 0] || side.crew[0]).designs[job[0]] || side.dlib[0] } : null;
        b.aim = aim ? { x: aim[0], y: aim[1] } : null;
      }
      side.pads.forEach((p, pi) => { if (p.b && !keep.has(pi)) Game.removeBuilding(p.b); });
    });
    // strategic missiles
    G.missiles = S.missiles.map(a => {
      const [ki, side, sx, sy, tx, ty, t, T, peak, hEnd] = a;
      const m = { key: MISSILE_ORDER[ki], side, sx, sy, tx, ty, t, T, peak, hEnd: hEnd || 0, trail: 0 };
      Online.placeMissile(m); return m;
    });
    if (S.over && !G.over) G.over = true;
  },
  // a strategic missile's position along its flight (interceptors climb to their target's height)
  placeMissile(m) {
    const u = clamp(m.t / m.T, 0, 1);
    if (m.key === 'interceptor') { const e = u * (2 - u); m.x = m.sx + (m.tx - m.sx) * e; m.y = m.sy + (m.ty - m.sy) * e; m.h = m.hEnd * e + Math.sin(u * Math.PI) * 30; return; }
    const e = u * u * (3 - 2 * u); m.x = m.sx + (m.tx - m.sx) * e; m.y = m.sy + (m.ty - m.sy) * e; m.h = Math.sin(u * Math.PI) * m.peak;
  },
  applyEvent(e) {
    const G = Game.G; if (!G) return;
    const me = Game.localSides()[0];
    switch (e[0]) {
      case 'fx': Game.fx(e[1], e[2], e[3]); break;
      case 'sfx': if (e[4] == null || e[4] === me) SFX.play(e[1], { x: e[2] == null ? undefined : e[2], vol: e[3] == null ? undefined : e[3] }); break;
      case 'p': G.fx.push(Object.assign({}, e[1])); break;
      case 'tx': { const t = e[1]; if (t.ui && t.side != null && t.side !== me) break; G.texts.push(Object.assign({}, t)); break; }
      case 'tr': G.tracers.push({ x1: e[1], y1: e[2], x2: e[3], y2: e[4], t: e[5], max: e[6], color: e[7], w: e[8] }); break;
      case 'wr': G.wrecks.push({ x: e[1], y: e[2], ang: e[3], img: IMG.wreck[e[4]], water: IMG.wreckWater[e[4]], scale: e[5], t: e[6], max: e[6] }); break;
      case 'pj': {
        const [, ki, side, x, y, tx, ty, sp, delay, a, tgtId, heavy, life, fl] = e, F = fl | 0;
        const kind = PROJ_KINDS[ki];
        const p = { kind, side, x, y, sx: x, sy: y, tx, ty, sp, delay, a, heavy: !!heavy, life, trail: 0, t: 0, dmg: 0, hits: { sea: 1, sub: 1, air: 1, shore: 1 },
          rail: !!(F & 1), aa: !!(F & 2), splash: F & 4 ? 40 : F & 8 ? 1 : 0, turn: F & 16 ? 3 : 1.4, flak: !!(F & 32) };
        if (tgtId) p.tgt = G.ships.find(s => s.id === tgtId) || null;
        G.projs.push(p);
        break;
      }
      case 'dz': { const sd = G.sides[e[1]]; sd.dlib[e[2]] = sanitizeDesign(e[3]); break; }
      case 'end': this.endResult = e[1]; G.overT = 0.6; break;
    }
  },
  guestTick(dt) {
    const G = Game.G;
    this.pingTick();
    const k = Math.min(1, dt * 12);
    for (const s of G.ships) {
      if (s.nx != null) { s.x += (s.nx - s.x) * k; s.y += (s.ny - s.y) * k; }
      if (s.nang != null) s.ang += angDiff(s.ang, s.nang) * k;
      s.flash = Math.max(0, s.flash - dt);
      s.wakeF += dt * (2 + s.v / 12);
      if (s.domain === 'air') s.orbit += dt * (1.2 + 1.6 * (1 - s.v / s.speed));
      if (s.hp < s.maxhp * 0.45 && s.domain !== 'sub') {
        s.smokeT -= dt;
        if (s.smokeT <= 0) { s.smokeT = 0.12; G.fx.push({ type: 'smoke', x: s.x + rand(-6, 6), y: s.y + rand(-6, 6), vx: rand(-8, 8), vy: rand(-20, -10), t: 1.2, max: 1.2, size: rand(5, 9) * s.scale / SHIP_SCALE }); }
      }
    }
    for (const side of G.sides) for (const b of side.buildings) {
      b.anim = (b.anim || 0) + dt; b.flash = Math.max(0, (b.flash || 0) - dt);
      if (b.hp < b.maxhp * 0.4 && Math.random() < dt * 6) G.fx.push({ type: 'smoke', x: b.x + rand(-20, 20), y: b.y + rand(-20, 20), vx: rand(-6, 6), vy: rand(-26, -14), t: 1.4, max: 1.4, size: rand(6, 11) });
    }
    for (const m of G.missiles) {
      m.t += dt; this.placeMissile(m);
      m.trail -= dt; if (m.trail <= 0) { m.trail = 0.02; G.fx.push({ type: 'puff', x: m.x, y: m.y - m.h, vx: rand(-6, 6), vy: rand(-4, 4), t: 1.1, max: 1.1, size: m.key === 'hammer' ? 7 : 5, high: true }); }
    }
    Game.updateProjs(dt);
    for (const f of G.fx) { f.t -= dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; if (f.drag) { f.vx *= 1 - f.drag * dt; f.vy *= 1 - f.drag * dt; } }
    G.fx = G.fx.filter(f => f.t > 0);
    for (const w of G.wrecks) w.t -= dt;
    G.wrecks = G.wrecks.filter(w => w.t > 0);
    for (const t of G.texts) { t.t -= dt; if (!t.ui) t.y -= 22 * dt; }
    G.texts = G.texts.filter(t => t.t > 0);
    for (const t of G.tracers) t.t -= dt;
    G.tracers = G.tracers.filter(t => t.t > 0);
    G.shake = Math.max(0, G.shake - dt * 18);
    G.flash = Math.max(0, G.flash - dt * 1.5);
    if (this.endResult && Game.running) {
      G.over = true; G.result = this.endResult; G.overT = (G.overT == null ? 3.2 : G.overT) - dt;
      if (G.overT <= 0) { Game.running = false; this.endResult = null; if (Game.onEnd) Game.onEnd(G.result); }
    }
  },

  /* ---------- match lifecycle ---------- */
  startHost(cfg) {
    Game.net = { role: 'host' };
    this.snapT = 0;
    Net.onMessage = m => this.lobbyMsg(m);
    UI.launch(cfg);
    Game.G.ev = [];
    Net.send({ t: 'start', cfg });
    const prevEnd = Game.onEnd;
    Game.onEnd = r => { Net.send({ t: 'snap', s: this.snapshot(Game.G), ev: [['end', r]] }); prevEnd(r); };
  },
  startGuest(cfg) {
    Game.net = { role: 'guest' };
    this.endResult = null;
    Game.localCrew = cfg.coop ? 1 : 0;
    UI.launch(Object.assign({}, cfg, { local: [cfg.coop ? 0 : 1] }));
    Game.G.overT = 3.2;
  },
  stop() { Game.net = null; Game.localCrew = 0; this.rtt = null; },
  // round-trip latency, measured by both peers every 2s
  rtt: null, pingAt: 0, pingId: 0, pings: {},
  pingTick() {
    const now = performance.now();
    if (now - this.pingAt < 2000 || !Net.connected) return;
    this.pingAt = now; this.pingId++;
    this.pings[this.pingId] = now;
    Net.send({ t: 'ping', id: this.pingId });
  },

  // shared message router while connected
  lobbyMsg(m) {
    if (m.t === 'ping') { Net.send({ t: 'pong', id: m.id }); return; }
    if (m.t === 'pong') { const t = this.pings[m.id]; if (t) { this.rtt = Math.round(performance.now() - t); delete this.pings[m.id]; } return; }
    if (m.t === 'cmd') return this.hostOnMessage(m);
    if (m.t === 'snap') return this.guestOnMessage(m);
    if (UI.onlineMsg) UI.onlineMsg(m);
  },
};
