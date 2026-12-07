'use strict';
/* Computer admiral. Drives a side through the same commands a human uses. */
class AI {
  constructor(game, side, prof) {
    this.g = game; this.side = side; this.p = Object.assign({ diff: 1, maxGuns: 4, maxRigs: 6, missiles: [], missileRate: 1, builds: BUILD_ORDER, calm: 30 }, prof);
    this.spent = 0;
    this.t = 2 + Math.random();
    this.saveFor = null;
    this.nextShip = null;
    // never more income than a player: easy bots earn a little less, harder bots only play better
    this.side.incomeMul = Math.min(1, 0.6 + 0.4 * this.p.diff);
    this.sharp = clamp(this.p.diff, 0.4, 2);
    this.p.missileRate = Math.min(this.p.missileRate, 1.2);   // how well it reads the board (counter-picking, timing)
    this.missileT = 40 / this.p.missileRate;
    // strategy knobs (tuned in tools/arena.mjs); defaults = the classic bot
    const given = this.p.style && Object.keys(this.p.style).length ? this.p.style : AI.styleFor(this.p.diff);
    this.st = Object.assign({}, AI.STYLE_BASE, given);
    // Classic rules (Quick Battle) are short: start building at once and push with smaller waves
    if (game.G.cfg.rules === 'classic') { Object.assign(this.st, AI.CLASSIC_PACE); this.p.calm = Math.min(this.p.calm, AI.CLASSIC_PACE.calm); }
    // Full rules sail faster (FULL_PACE): shorter staging holds
    else if ((game.G.paceSpeed || 1) > 1) {
      const F = AI.FULL_PACE;
      this.st.stageAt += F.stageAdd; this.st.pushWait *= F.waitMul; this.st.pushRand *= F.randMul; this.st.richAt = Math.max(this.st.richAt, F.richMin); Object.assign(this.st, F.style);
      if (this.p.diff < 1.35) Object.assign(this.st, AI.FULL_PACE_LOW);
    }
    // pressure floor: keep at least this many units at sea before saving for buildings or upgrades
    this.floor = AI.pressureFor(this.p.diff);
    this.refitT = 3;
  }
  count(kind) { return this.side.buildings.filter(b => b.kind === kind).length; }
  level(kind) { return this.side.buildings.filter(b => b.kind === kind).reduce((m, b) => Math.max(m, b.lvl), 0); }
  freePad(prefer) {
    const pads = this.side.pads;
    const order = prefer === 'front' ? [2, 3, 1, 4, 0, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] : [10, 11, 12, 13, 14, 15, 6, 7, 8, 9, 0, 5, 1, 4, 2, 3];
    const own = i => pads[i] && !pads[i].b && this.g.ownsPad(this.side, pads[i]);
    const r = order.find(own);
    return r != null ? r : pads.map((p, i) => i).find(own);
  }
  frontPadNear(y) {
    let best = null, bd = 1e9;
    this.side.pads.forEach((p, i) => { if (!p.b && p.coastal && Math.abs(p.y - y) < bd) { bd = Math.abs(p.y - y); best = i; } });
    if (best == null) this.side.pads.forEach((p, i) => { if (!p.b && Math.abs(p.y - y) < bd) { bd = Math.abs(p.y - y); best = i; } });
    return best;
  }
  // Threat per lane from enemy units this side can actually see (same fog as a player), plus a fading
  // memory of what was seen there recently. Also notes when enemy subs / aircraft were last spotted.
  laneThreat() {
    const g = this.g, G = g.G, s = this.side, out = new Array(G.lanes).fill(0), mine = new Array(G.lanes).fill(0);
    const home = s.i === 0 ? COAST : W - COAST;
    this.seen = this.seen || { sub: -1e9, air: -1e9 };
    for (const sh of G.ships) {
      if (sh.dead) continue;
      const lane = clamp(Math.floor((sh.y - FIELD_TOP) / G.laneH), 0, G.lanes - 1);
      if (sh.side === s.i) { mine[lane] += sh.cost; continue; }
      if (!g.visibleTo(s.i, sh)) continue;
      if (sh.domain !== 'sea') this.seen[sh.domain] = G.time;
      out[lane] += sh.cost * (Math.abs(sh.x - home) < 700 ? 1.6 : 0.7);
      if (this.st.contest && sh.domain !== 'air' && (sh.x - W / 2) * s.dir - (sh.len || 0) * 0.5 < 0) out[lane] += this.st.contest;   // it holds the middle: +5/s for them
    }
    // remembered threat fades (AI.THREAT_FADE per second), so a fleet that slips into the fog isn't forgotten at once
    if (!this.laneMem || this.laneMem.length !== G.lanes) this.laneMem = new Array(G.lanes).fill(0);
    const fade = Math.pow(AI.THREAT_FADE, Math.max(0, G.time - (this.laneMemT || G.time)));
    // a slow-fading memory of where enemy fleets were seen (any lane, any distance): push lanes avoid them
    if (!this.pushMem || this.pushMem.length !== G.lanes) this.pushMem = new Array(G.lanes).fill(0);
    const pf = Math.pow(AI.PUSH_FADE, Math.max(0, G.time - (this.laneMemT || G.time)));
    for (let l = 0; l < G.lanes; l++) this.pushMem[l] = Math.max(out[l] / 1.6, this.pushMem[l] * pf);
    if (g.spyLevel(s) >= 4) for (const f of g.factories(g.enemyOf(s))) if (f.job) out[f.job.lane] += designStats(f.job.d).cost * 0.8;   // Spy Lv4: units on the way
    for (let l = 0; l < G.lanes; l++) out[l] = this.laneMem[l] = Math.max(out[l], this.laneMem[l] * fade);
    this.laneMemT = G.time;
    return { out, mine };
  }
  // seen an enemy unit of this domain within the last `within` seconds?
  spotted(domain, within) { return !!this.seen && this.g.G.time - this.seen[domain] < (within || 90); }
  // shore full: scrap the least useful building (cheap rig, salvage yard, extra factory) to free a pad
  makeRoom() {
    const g = this.g, s = this.side, facs = g.factories(s).length;
    const order = ['rig', 'scrapper', 'repair', 'gun', 'sonarst', 'factory'];
    const cand = s.buildings.filter(b => b.pad != null && b.build <= 0 && order.includes(b.kind) && !b.job && (b.kind !== 'factory' || (facs > 2 && b.kind === 'factory')))
      .sort((a, c) => order.indexOf(a.kind) - order.indexOf(c.kind) || a.lvl - c.lvl);
    if (cand.length) return g.trySell(s, cand[0].pad);
    return false;
  }
  build(kind, pad) {
    if (pad == null) return false;
    return this.g.tryBuild(this.side, pad, kind);
  }
  // keep every idle factory busy: pick a counter-weighted design it can build and send it down a lane
  // Production capacity (style knob prod): slipway speed x the open designs' supply-per-second must cover prod x income.
  // Found from match logs: a player with 2-4 Shipyards out-built the Admiral's lone 0.8x General Factory 3:1 on the same income.
  // Adds a factory of the fleet's main domain (new while back pads are free, else upgrades one). Returns true when it
  // built, a supply amount to save for, or false when capacity is fine.
  capacity() {
    const g = this.g, G = g.G, s = this.side, B = BUILDINGS;
    const open = s.designs.slice(0, g.slotCount(s)).filter(d => designStats(d).baseReq <= s.baseLvl);
    if (!open.length) return false;
    let r = 0; const nd = { sea: 0, sub: 0, air: 0 };
    for (const d of open) { const st = designStats(d); r += st.cost / (st.build * BUILD_TIME_MUL * (G.paceBuild || 1)); nd[HULLS[d.hull].domain]++; }
    r /= open.length;
    const facs = g.factories(s), cap = facs.reduce((a, f) => a + B[f.kind].speed[f.lvl - 1] * (f.build > 0 || f.upT > 0 ? 0.999 : 1), 0);
    if (cap * r >= this.st.prod * g.income(s)) return false;
    const dom = Object.keys(nd).sort((a, b) => nd[b] - nd[a])[0], k = { sea: 'shipyard', sub: 'subpen', air: 'airbase' }[dom];
    if (!s.tech.has(k) || !this.p.builds.includes(k)) return false;
    if (facs.some(f => f.build > 0)) return false;   // one at a time
    const own = facs.filter(f => f.kind === k), pad = this.freePad('back');
    const up = own.filter(f => f.lvl < (B[k].maxLvl || 5) && BLD_LVL_BASE[f.lvl] <= s.baseLvl && !(f.upT > 0)).sort((a, b) => a.lvl - b.lvl)[0];
    if (pad != null && (own.length < this.st.prodYards || !up)) return s.supply >= B[k].cost ? !!this.build(k, pad) || false : B[k].cost;
    if (up) return s.supply >= B[k].up[up.lvl - 1] ? !!g.tryUpgrade(s, up.pad) || false : B[k].up[up.lvl - 1];
    return false;
  }
  produce(threat, mine) {
    const g = this.g, G = g.G, s = this.side, p = this.p, time = G.time;
    const maxT = Math.max(...threat), tl = threat.indexOf(maxT);
    const defending = maxT > 100 && maxT > mine[tl] * 1.15;
    if (time < p.calm && !defending) return false;
    if (p.slow && Math.random() > p.slow) return false;   // training bots dawdle
    if (s.queue.length) return false;
    const idle = g.factories(s).filter(f => !f.job && f.build <= 0);
    if (!idle.length) return false;
    const reserve = this.noReserve ? 0 : (this.saveFor ? BUILDINGS[this.saveFor].cost : 0) + (this.reserveCash || 0);
    const comp = { sea: 0, sub: 0, air: 0 };
    const seenNow = new Map();
    for (const x of G.ships) if (!x.dead && x.side !== s.i && g.visibleTo(s.i, x)) { comp[x.domain] += x.cost; if (this.st.meta && x.design) { const key = AI.metaKey(x.design), o = seenNow.get(key); if (o) o.v += x.cost; else seenNow.set(key, { d: x.design, v: x.cost }); } }
    if (this.st.meta) this.rememberFoe(seenNow);
    // remember what we've seen (subs and stealth planes vanish), and expect what enemy factories make
    const foeB = g.knownBuildings(s.i, g.enemyOf(s));
    if (foeB.some(b => b.kind === 'subpen')) comp.sub += 220;
    if (foeB.some(b => b.kind === 'airbase')) comp.air += 220;
    if (G.cfg.bossEvery && G.bossDef && HULLS[G.bossDef.hull].domain === 'air' && s.i === 0 && time > (G.cfg.bossFirst || 0) - 40) comp.air += 400;
    this.mem = this.mem || { sea: 0, sub: 0, air: 0 };
    for (const d of ['sea', 'sub', 'air']) { this.mem[d] = Math.max(comp[d], this.mem[d] * 0.97); comp[d] = this.mem[d]; }
    const tot = comp.sea + comp.sub + comp.air;
    const ownSonar = G.cfg.fog === false || s.buildings.some(b => b.kind === 'sonarst' && b.build <= 0);   // no fog: every sub is in plain view
    const patrols = G.ships.filter(x => !x.dead && x.side === s.i && (x.behavior === 'fighter' || x.behavior === 'dive')).length;
    const spotCount = G.ships.filter(x => !x.dead && x.side === s.i && (x.radar || (x.sonar && x.domain !== 'sub'))).length;
    if (!this.focus || time > this.focusT) {
      const foeSide = g.enemyOf(s);
      const score = G.laneY.map((y, li) => {
        let v = threat[li] * 0.6;
        for (const b of g.knownBuildings(s.i, foeSide)) if ((b.kind === 'gun' || b.kind === 'flak') && Math.abs(b.y - y) < G.laneH * 1.5) v += 80 * b.lvl;
        return v + Math.random() * 150;
      });
      this.focus = { lane: score.indexOf(Math.min(...score)) }; this.focusT = time + this.st.focusHold + Math.random() * 20;
    }
    let acted = false;
    for (const f of idle) {
      const makes = BUILDINGS[f.kind].makes;
      // choose by need, not by what is affordable this second: save up for the pick if needed
      const ready = s.designs.map((d, i) => i).filter(i => { const c = g.canOrder(s, i); return (c === 'ok' || c === 'money') && (!makes || HULLS[s.designs[i].hull].domain === makes); });
      if (!ready.length) continue;
      if (this.nextShip != null && ready.includes(this.nextShip) && s.designs[this.nextShip] === this.nextD) {
        const d0 = s.designs[this.nextShip];
        if (s.supply - designStats(d0).cost < reserve) break;
        const lane0 = this.laneFor(defending, tl);
        const line0 = g.needsLine(d0) ? (s.i === 0 ? rand(COAST + 220, W / 2 - 60) : rand(W / 2 + 60, W - COAST - 220)) : null;
        if (g.order(s, this.nextShip, { lane: lane0, px: line0 })) { this.spent += designStats(d0).cost; acted = true; }
        this.nextShip = null;
        continue;
      }
      const needs = this.st.meta ? this.metaNeeds(true) : null;
      const w = ready.map(i => {
        const st = designStats(s.designs[i]);
        let k = 1 + this.st.costBias * st.cost / 80 * clamp(time / 300, 0.2, 1.5);
        if (this.st.meta) k *= Math.exp(this.st.meta * this.metaValue(s.designs[i], needs));   // counter what their fleet has that ours doesn't answer yet
        else if (tot > 0) for (const d of ['sea', 'sub', 'air']) if (comp[d]) {
          // anti-sub weapons only count if this unit (or a sonar station) can find the subs
          const can2 = st.vs[d] > 0 && (d !== 'sub' || st.sonar || ownSonar || st.domain === 'sub');
          k *= can2 ? 1 + 1.6 * this.sharp * comp[d] / tot : Math.max(0.05, 1 - 0.5 * this.sharp * comp[d] / tot);
        }
        const beh = HULLS[s.designs[i].hull].behavior;
        if (beh === 'fighter') k *= comp.air > 0 ? 1.5 : 0.03;          // interceptors only when there's something to intercept
        if (!st.vs.sea && !st.vs.shore && !st.vs.sub) k *= comp.air > 0 ? 1 : 0.03;
        if ((beh === 'fighter' || beh === 'dive') && patrols >= 6) k *= 0.02;
        if (this.st.spotters && (st.radar || (st.sonar && st.domain !== 'sub')) && spotCount < this.st.spotters) k *= 4;
        if (this.st.backline) k *= 1 + this.st.backline * clamp((st.rng.sea - 300) / 80, 0, 1);
        if (st.raid && this.st.raiders) k *= this.raidGo ? 3 * this.st.raiders : 0.05;   // raiders reinforce a push that is already landing hits
        return Math.max(0.01, k);
      });
      let r = Math.random() * w.reduce((a, c) => a + c, 0), pick = ready[0];
      for (let k = 0; k < ready.length; k++) { r -= w[k]; if (r <= 0) { pick = ready[k]; break; } }
      const d = s.designs[pick];
      if (s.supply - designStats(d).cost < reserve) { this.nextShip = pick; this.nextD = d; break; }
      const lane = this.st.raiders && designStats(d).raid && this.raidGo ? this.raidLaneN : this.laneFor(defending, tl);
      const line = g.needsLine(d) ? (s.i === 0 ? rand(COAST + 220, W / 2 - 60) : rand(W / 2 + 60, W - COAST - 220)) : null;
      if (g.order(s, pick, { lane, px: line })) { this.spent += designStats(d).cost; acted = true; }
    }
    return acted;
  }
  // Pressure floor: with fewer than `floor` units at sea, order the cheapest design that can hurt ships or the shore
  // right away (ahead of building/upgrade saves). Bot logic only: same costs, same units.
  pressure() {
    const g = this.g, G = g.G, s = this.side;
    if (!this.floor || G.time < this.p.calm || s.queue.length) return false;
    let n = 0;
    for (const u of G.ships) if (!u.dead && u.side === s.i && !u.boss) n++;
    for (const f of g.factories(s)) if (f.job) n++;   // already on the slipway
    if (n >= this.floor) return false;
    if (!g.factories(s).some(f => !f.job && f.build <= 0)) return false;
    if (this.p.diff >= 1.35) {   // Brutal+: its usual counter-weighted pick, just without holding supply back
      const { out: threat, mine } = this.laneThreat();
      this.noReserve = true;
      try { return this.produce(threat, mine); } finally { this.noReserve = false; }
    }
    let pick = -1, pc = Infinity;
    for (let i = 0; i < s.designs.length; i++) {
      if (g.canOrder(s, i) !== 'ok') continue;
      const st = designStats(s.designs[i]);
      if (!st.vs.sea && !st.vs.shore) continue;
      if (st.cost < pc) { pc = st.cost; pick = i; }
    }
    if (pick < 0) return false;
    const { out: threat, mine } = this.laneThreat();
    const maxT = Math.max(...threat), tl = threat.indexOf(maxT), defending = maxT > 100 && maxT > mine[tl] * 1.15;
    if (!this.focus) this.focus = { lane: (Math.random() * G.lanes) | 0 };
    const d = s.designs[pick];
    const line = g.needsLine(d) ? (s.i === 0 ? rand(COAST + 220, W / 2 - 60) : rand(W / 2 + 60, W - COAST - 220)) : null;
    if (g.order(s, pick, { lane: this.laneFor(defending, tl), px: line })) { this.spent += pc; return true; }
    return false;
  }
  // Barrage: Easy fires blind (a random lane); Normal/Hard fire it as soon as it is charged, on the lane with the most
  // enemy hulls in view; Brutal+ wait
  // (up to 25s) for a lane where enough would sink or be crippled, preferring the lane its own wave is fighting in.
  barrage() {
    const g = this.g, G = g.G, s = this.side, SP = SPECIALS.barrage;
    if (g.canSpecial(s) !== 'ok') { this.specReady = null; return false; }
    if (this.specReady == null) this.specReady = G.time;
    const val = this._bv || (this._bv = []), front = this._bf || (this._bf = []);
    for (let l = 0; l < G.lanes; l++) { val[l] = 0; front[l] = 0; }
    for (const u of G.ships) {
      if (u.dead || u.domain === 'air') continue;
      const l = this.laneOf(u);
      if (u.side === s.i) { if (u.engaged || u.push) front[l] += u.cost; continue; }
      if (!g.visibleTo(s.i, u)) continue;
      val[l] += u.cost * Math.min(1, SP.dmg / Math.max(1, u.hp));
    }
    const smart = this.p.diff >= 1.35;
    if (this.p.diff < 0.8) return this.g.G.time - this.specReady > 8 && g.fireSpecial(s, (Math.random() * G.lanes) | 0);   // Easy: blind fire
    let best = -1, bv = 0;
    for (let l = 0; l < G.lanes; l++) { const v = val[l] * (smart && front[l] > 0 ? 1.5 : 1); if (v > bv) { bv = v; best = l; } }
    const waited = G.time - this.specReady;
    if (best < 0) { if (waited > 20) best = (Math.random() * G.lanes) | 0; else return false; }
    if (smart && bv < 90 && waited < 25) return false;
    return g.fireSpecial(s, best);
  }
  // which lane a new unit sails: a threatened lane (defense), else the push lane (Hard+), else the focus lane / random
  laneFor(defending, tl) {
    const G = this.g.G;
    if (defending && Math.random() < this.st.defend) return tl;
    if (this.contestLane != null) { const l = this.contestLane; this.contestLane = null; return l; }   // contest: an enemy holds the middle there
    if (this.st.pushFocus && this.pushLane != null) return this.st.wall ? clamp(this.pushLane + Math.round((Math.random() * 2 - 1) * this.st.wall), 0, G.lanes - 1) : this.pushLane;   // wall: spread over the neighbouring lanes
    return Math.random() < this.st.focus ? this.focus.lane : (Math.random() * G.lanes) | 0;
  }
  laneOf(u) { const G = this.g.G; return clamp(Math.floor((u.y - FIELD_TOP) / G.laneH), 0, G.lanes - 1); }
  // enemy shore defense covering a lane (the shore buildings it has scouted): batteries, artillery, flak, bunker guns
  shoreDef(l) {
    const g = this.g, G = g.G, foe = g.enemyOf(this.side), y = G.laneY[l];
    let v = 0;
    for (const b of g.knownBuildings(this.side.i, foe)) {
      if (b.build > 0) continue;
      const dy = Math.abs(b.y - y);
      if (b.kind === 'hq') v += 220 * clamp(1 - dy / HQ.gunRange, 0, 1);
      else if (b.kind === 'gun') v += 150 * b.lvl * clamp(1 - dy / BUILDINGS.gun.range[b.lvl - 1], 0.2, 1);
      else if (b.kind === 'arty') v += 90 * b.lvl;
      else if (b.kind === 'flak') v += 30 * b.lvl * clamp(1 - dy / 300, 0, 1);
    }
    return v;
  }
  // Hard+: one push lane per wave, where the enemy looks weakest (seen + remembered threat, shore guns), favoring
  // a lane we already have units staged in. Fog-fair: only seen/remembered units and the (always visible) shore.
  pickPushLane(threat) {
    const G = this.g.G, s = this.side, staged = new Array(G.lanes).fill(0);
    for (const u of G.ships) if (!u.dead && u.side === s.i && u.staged) staged[this.laneOf(u)] += u.cost;
    let best = 0, bv = Infinity;
    for (let l = 0; l < G.lanes; l++) {
      const v = threat[l] + (this.pushMem ? this.pushMem[l] : 0) + this.shoreDef(l) - 0.5 * staged[l] + Math.random() * this.st.pushRand
        + this.st.center * Math.abs(l - (G.lanes - 1) / 2) / Math.max(1, (G.lanes - 1) / 2);   // center: edge lanes cost this much more
      if (v < bv) { bv = v; best = l; }
    }
    this.pushLane = best;
  }
  aimArtillery() {
    const g = this.g, G = g.G, s = this.side, foe = g.enemyOf(s);
    for (const b of g.artyGuns(s)) {
      if (b.build > 0) continue;
      const gp = g.artyPos(s, b);
      let best = null, bv = 0;
      for (const o of G.ships) {
        if (o.dead || o.side === s.i || o.domain === 'air' || (o.domain === 'sub' && !s.research.done.depthshells) || !g.visibleTo(s.i, o)) continue;
        if (Math.hypot(o.x - gp.x, o.y - gp.y) > g.artyRange(s)) continue;
        let v = 0; for (const q of G.ships) if (!q.dead && q.side !== s.i && q.domain === 'sea' && Math.hypot(q.x - o.x, q.y - o.y) < 120 && g.visibleTo(s.i, q)) v += q.cost;
        if (v > bv) { bv = v; best = o; }
      }
      // artillery can't hurt the base: only ever aim it at ships
      if (best) {
        g.aimArtyAt(s, b, best.x + (best.v || 0) * (s.dir * -1) * 1.5, best.y);
        // low-skill gunners fire short bursts, then lose interest
        b.aimUntil = this.p.diff < 0.9 ? G.time + 2 + 4 * this.p.diff : null;
      }
    }
  }
  // adaptive loadout: refit open slots from the design library to fit the bunker tier and counter what we've seen
  manageLoadout() {
    const g = this.g, G = g.G, s = this.side, open = g.slotCount(s);
    const mem = this.mem || { sea: 0, sub: 0, air: 0 }, tot = mem.sea + mem.sub + mem.air || 1;
    const need = { sea: 1.2 + 1.5 * mem.sea / tot, sub: 1.6 * mem.sub / tot, air: 1.6 * mem.air / tot, shore: 0.5 };
    const ownSonar = G.cfg.fog === false || s.buildings.some(b => b.kind === 'sonarst' && b.build <= 0);   // no fog: every sub is in plain view
    const pool = LIBRARY.concat(s.designs).map(sanitizeDesign).filter(d => designValid(d, s.tech) && designStats(d).baseReq <= s.baseLvl);
    const value = (d, nd) => {
      const st = designStats(d);
      let v = 0;
      for (const k of ['sea', 'sub', 'air', 'shore']) {
        const ok = k !== 'sub' || st.sonar || ownSonar || st.domain === 'sub';
        if (st.vs[k] && ok) v += nd[k] * st.vs[k];
      }
      if (HULLS[d.hull].behavior === 'fighter' && !mem.air) v *= 0.1;
      const tank = this.st.tank, rf = clamp((st.rng.sea - 300) / 80, 0, 1);
      return v * Math.pow(st.hp / 100, 0.5 + tank) * (1 + 0.03 * tank * st.armor) * (1 + this.st.backline * rf) / st.cost;
    };
    const nd = Object.assign({}, need), picks = [];
    if (this.st.meta) {   // portfolio: best counter to the remembered enemy mix, then the best counter to what's still unanswered
      const needs = this.metaNeeds(false);
      for (let k = 0; k < open; k++) {
        let best = null, bv = -Infinity;
        for (const d of pool) { if (picks.some(p => p.name === d.name)) continue; const hb = HULLS[d.hull].behavior; if (hb === 'fighter' && !mem.air) continue;
          const v = this.metaValue(d, needs) + 0.05 * Math.log(designStats(d).hp / 100) * this.st.tank; if (v > bv) { bv = v; best = d; } }
        if (!best) break;
        picks.push(best);
        for (const e of needs) e.w *= 1 - 0.6 * Math.max(0, AI.metaScore(best, e.d, this.share(), null, this.st.metaP));
      }
    } else
    for (let k = 0; k < open; k++) {
      let best = null, bv = -1;
      for (const d of pool) { if (picks.some(p => p.name === d.name)) continue; const v = value(d, nd); if (v > bv) { bv = v; best = d; } }
      if (!best) break;
      picks.push(best);
      const st = designStats(best);
      for (const dk of ['sea', 'sub', 'air']) if (st.vs[dk]) nd[dk] *= 0.45;   // diversify
    }
    const hits2 = (d, k) => { const st3 = designStats(d); return st3.vs[k] > 0 && (k !== 'sub' || st3.sonar || ownSonar || st3.domain === 'sub'); };
    const isSpot = d => { const st2 = designStats(d); return st2.radar || (st2.sonar && st2.domain !== 'sub'); };
    if (this.st.spotters && picks.length && !picks.some(isSpot)) {
      let best = null, bv = -1;
      for (const d of pool) if (isSpot(d) && !picks.some(p => p.name === d.name)) { const v = value(d, need); if (v > bv) { bv = v; best = d; } }
      if (best) picks[picks.length - 1] = best;
    }
    if (this.st.cover && picks.length >= 3) for (const k of ['air', 'sub']) {   // no weaknesses: something that hits aircraft and subs
      const hits = d => hits2(d, k);
      if (picks.some(hits)) continue;
      let best = null, bv = -1;
      const nk = Object.assign({}, need); nk[k] += 1;
      for (const d of pool) if (hits(d) && !picks.some(p => p.name === d.name)) { const v = value(d, nk); if (v > bv) { bv = v; best = d; } }
      if (!best) continue;
      let slot = picks.length - 1; while (slot > 0 && (isSpot(picks[slot]) || ['air', 'sub'].some(q => q !== k && hits2(picks[slot], q) && picks.filter(p => hits2(p, q)).length === 1))) slot--;
      picks[slot] = best;
    }
    if (this.st.raiders && picks.length >= this.st.raidSlots && s.baseLvl >= 2 && !picks.some(d => designStats(d).raid)) {
      let best = null, bv = -1;
      for (const d of pool) { const st3 = designStats(d); if (!st3.raid || picks.some(p => p.name === d.name)) continue; const v = st3.vs.shore * st3.speed / st3.cost; if (v > bv) { bv = v; best = d; } }
      if (best) picks[picks.length - (this.st.spotters ? 2 : 1)] = best;
    }
    if (this.st.stableRefit) {   // picks are a set: refit only a slot whose design dropped out, with a pick we don't have
      const same = (a, b) => a && b && a.name === b.name && a.tier === b.tier;
      const missing = picks.filter(p => !s.designs.slice(0, open).some(c => same(c, p)));
      if (!missing.length) return;
      for (let k = 0; k < Math.min(open, s.designs.length || open); k++) {
        if (picks.some(p => same(s.designs[k], p))) continue;
        const busy = s.queue.some(q => q.slot === k) || g.factories(s).some(f => f.job && f.job.slot === k);
        if (busy || s.supply < REFIT_COST + 40) continue;
        g.refitSlot(s, { slot: k, design: missing[0] });
        if (this.nextShip === k) this.nextShip = null;
        return;
      }
      return;
    }
    for (let k = 0; k < picks.length; k++) {
      const cur = s.designs[k];
      if (cur && cur.name === picks[k].name && cur.tier === picks[k].tier) continue;
      const busy = s.queue.some(q => q.slot === k) || g.factories(s).some(f => f.job && f.job.slot === k);
      if (busy || s.supply < REFIT_COST + 40) continue;
      g.refitSlot(s, { slot: k, design: picks[k] });
      if (this.nextShip === k) this.nextShip = null;
      return;   // one refit per pass
    }
  }
  // ---- meta: what the enemy fields, what our army already answers (AI.metaScore, fitted to simulated fleet battles) ----
  rememberFoe(seenNow) {
    this.foeMix = this.foeMix || new Map();
    for (const [k, o] of this.foeMix) { o.v *= 0.97; if (o.v < 5 && !seenNow.has(k)) this.foeMix.delete(k); }
    for (const [k, o] of seenNow) { const m = this.foeMix.get(k); if (m) m.v = Math.max(m.v, o.v); else this.foeMix.set(k, o); }
  }
  share() {
    const g = this.g, G = g.G, s = this.side;
    if (this._shT === G.time) return this._sh;
    const sh = { sonar: G.cfg.fog === false || s.buildings.some(b => b.kind === 'sonarst' && b.build <= 0), radar: G.cfg.fog === false || s.buildings.some(b => b.kind === 'radar' && b.build <= 0) };
    for (const u of G.ships) if (!u.dead && u.side === s.i) { if (u.sonar) sh.sonar = true; if (u.radar) sh.radar = true; }
    this._shT = G.time; return (this._sh = sh);
  }
  // enemy designs weighted by remembered value, minus what our fleet at sea already beats; plus a small prior of every
  // premade at their likely tier (no weaknesses against what we haven't seen yet)
  metaNeeds(cover) {
    const g = this.g, G = g.G, s = this.side, out = [];
    let tot = 0;
    for (const o of (this.foeMix || new Map()).values()) { out.push({ d: o.d, w: o.v }); tot += o.v; }
    const lv = Math.min(4, this.g.enemyOf(s).baseLvl || s.baseLvl), prior = AI.metaPrior[lv - 1] || [];
    const pw = Math.max(25, tot * this.st.metaPrior) / Math.max(1, prior.length);
    for (const d of prior) out.push({ d, w: pw });
    if (cover) {
      const mine = G.ships.filter(u => !u.dead && u.side === s.i && !u.boss && u.design), sh = this.share();
      for (const e of out) {
        let c = 0; for (const u of mine) c += u.cost * Math.max(0, AI.metaScore(u.design, e.d, sh, null, this.st.metaP));
        e.w *= clamp(1 - c / Math.max(1, e.w * 1.5), 0.15, 1);
      }
    }
    return out;
  }
  metaValue(d, needs) {
    let v = 0, w = 0; const sh = this.share();
    for (const e of needs) { v += e.w * AI.metaScore(d, e.d, sh, null, this.st.metaP); w += e.w; }
    return w ? v / w : 0;
  }
  // the lane a raider should take: little seen there, little shore defense on the far side
  raidLane() {
    const G = this.g.G, th = this.laneMem || [];
    let best = 0, bv = Infinity;
    for (let l = 0; l < G.lanes; l++) { const v = (th[l] || 0) + (this.pushMem ? this.pushMem[l] : 0) + 1.5 * this.shoreDef(l); if (v < bv) { bv = v; best = l; } }
    this.raidV = bv;
    return best;
  }
  // forward bonus: one unit anchors just past the middle (in the quietest lane) while nobody else is over it
  managePicket() {
    const g = this.g, G = g.G, s = this.side, mid = W / 2;
    let pk = this.picket;
    if (pk && (pk.dead || pk.push)) { if (pk.dead) this.picketCd = G.time + 25; pk = this.picket = null; }
    if (!pk) {
      if (g.forward(s) || G.time < this.p.calm || G.time < (this.picketCd || 0)) return;
      const th = this.laneMem || [];
      let bv = Infinity;
      for (const u of G.ships) {
        if (u.dead || u.side !== s.i || u.boss || u.push || u.engaged || u.domain === 'air' || (this.st.picket === 'sub' && u.domain !== 'sub')) continue;
        const l = this.laneOf(u), v = (th[l] || 0) + (this.pushMem ? this.pushMem[l] * 0.5 : 0) + u.cost * 0.5 - (u.domain === 'sub' ? 150 : 0);
        if (v < bv) { bv = v; pk = u; }
      }
      if (!pk) return;
      this.picket = pk; pk.picket = true; pk.staged = false;
    }
    const pl = this.laneOf(pk);   // a wave sails past in its lane: the picket joins it
    if (G.ships.some(u => !u.dead && u.side === s.i && u.push && u !== pk && this.laneOf(u) === pl && (u.x - pk.x) * s.dir > 0)) { pk.push = true; pk.picket = false; pk.hold = false; pk.aiHeld = false; this.picket = null; return; }
    const past = (pk.x - mid) * s.dir + pk.len * 0.5;
    if (past > 14) { pk.hold = true; pk.aiHeld = true; }
    else if (!pk.engaged) { pk.hold = false; pk.aiHeld = false; }
  }
  micro() {
    const G = this.g.G, s = this.side;
    if (this.st.raiders) {   // raid window: most of the enemy's seen fleet is on our half, or our own wave is out
      // raid window: our push is landing (units deep on their side, or their bunker took a hit in the last 12s)
      const foe = this.g.enemyOf(s), coast = s.i === 0 ? W - COAST : COAST;
      if (this.foeHp != null && foe.hq.hp < this.foeHp) this.foeHitT = G.time;
      this.foeHp = foe.hq.hp;
      let deep = null, dv = 0;
      for (const u of G.ships) if (!u.dead && u.side === s.i && u.push && Math.abs(coast - u.x) < 0.3 * W) { dv += u.cost; if (!deep || Math.abs(coast - u.x) < Math.abs(coast - deep.x)) deep = u; }
      this.raidGo = !!deep && (dv >= 400 || G.time - (this.foeHitT || -99) < 12);
      if (deep) this.raidLaneN = this.laneOf(deep);
    }
    for (const u of G.ships) {
      if (u.dead || u.side !== s.i || u.boss || (u.domain === 'air' && u.behavior !== 'lane')) continue;
      if (u.picket && !u.push) continue;
      if (u.raid && this.st.raiders && !u.push && this.raidGo) { u.push = true; u.staged = false; }   // raiders slip out while their fleet is away
      if (u.push) { if (u.hold && u.aiHeld) { u.hold = false; u.aiHeld = false; } continue; }
      if (u.staged) continue;
      if (u.engaged) { if (!u.hold) { u.hold = true; u.aiHeld = true; } }
      else if (u.hold && u.aiHeld) { u.hold = false; u.aiHeld = false; }
    }
    if (this.st.formation) this.formation();
  }
  // Formation push (style knob formation = layering factor): a released wave moves as one block with the same lock/unlock
  // a player has. The tanks (shortest-range ships) lead but never get more than formGap ahead of the wave's middle;
  // every other ship stays behind the lead by (its range - the tanks' range) x formation, so it fires over the wall.
  formation() {
    const G = this.g.G, s = this.side, st = this.st, own = s.i === 0 ? COAST : W - COAST;
    const P = u => (u.x - own) * s.dir;
    const wave = G.ships.filter(u => !u.dead && u.side === s.i && u.push && !u.boss && !u.picket && u.domain !== 'air');
    if (wave.length < 2) { for (const u of wave) if (u.hold && u.aiHeld && !u.engaged) { u.hold = false; u.aiHeld = false; } return; }
    const maxP = Math.max(...wave.map(P)), grp = wave.filter(u => P(u) >= maxP - st.formReach);   // stragglers/reinforcements sail on to catch up
    const R = u => u.formR != null ? u.formR : (u.formR = u.design ? designStats(u.design).rng.sea || 0 : 0);
    const rs = grp.map(R).filter(r => r > 0), minR = rs.length ? Math.min(...rs) : 0;
    const tank = u => R(u) <= minR + 60;
    const tanks = grp.filter(tank), lead = Math.max(...(tanks.length ? tanks : grp).map(P));
    const mid = grp.reduce((a, u) => a + P(u), 0) / grp.length;
    for (const u of wave) {
      let hold = false;
      if (grp.includes(u)) hold = tank(u) ? P(u) > mid + st.formGap : P(u) > lead - st.formation * (R(u) - minR);
      if (hold) { if (!u.hold) { u.hold = true; u.aiHeld = true; } }
      else if (u.hold && u.aiHeld) { u.hold = false; u.aiHeld = false; }
    }
  }
  // Gather the army at a staging line, then send everything at once (a "death push").
  managePush() {
    const st = this.st; if (!st.push) return;
    const g = this.g, G = g.G, s = this.side, dir = s.dir;
    if (st.contest) this.contestMid();
    const span = W - 2 * COAST, lineX = s.i === 0 ? COAST + st.stageAt * span : W - COAST - st.stageAt * span;
    const army = G.ships.filter(u => !u.dead && u.side === s.i && !u.boss && !u.push && !u.picket && !u.contest && (u.domain !== 'air' || u.behavior === 'lane'));
    let val = 0, spotters = 0;
    for (const u of army) {
      if ((u.x - lineX) * dir >= -10 && !u.engaged) { u.staged = true; u.hold = true; u.aiHeld = true; }
      if (u.staged) { val += u.cost; if (u.radar || (u.sonar && u.domain !== 'sub')) spotters++; }
    }
    if (st.pushFocus) return this.manageFocusPush(army, val, spotters);
    const staged = army.filter(u => u.staged);
    if (!staged.length) { this.stageStart = null; return; }
    if (this.stageStart == null) this.stageStart = G.time;
    // Rising Tide (overtime): bunkers flood, so commit sooner with smaller waves
    const ot = G.otOn ? 0.5 : 1;
    const need = (st.pushBase + st.pushGrow * G.time) * ot;
    const waited = G.time - this.stageStart > st.pushWait * ot;
    if ((val >= need && spotters >= Math.min(st.spotters, 1)) || waited || (st.pushUnits && staged.length >= st.pushUnits)) {
      for (const u of staged) { u.staged = false; u.push = true; u.hold = false; u.aiHeld = false; }
      this.stageStart = null;
    } else if (st.openLane && G.time - this.stageStart > st.openLane) {
      // nothing hostile seen (or remembered) in a lane: its staged units sail on instead of idling at the line
      const threat = this.laneMem || [];
      for (const u of staged) if (!(threat[this.laneOf(u)] > 1)) { u.staged = false; u.push = true; u.hold = false; u.aiHeld = false; }
    }
  }
  // Contest the middle (style knob contest = threat added to that lane): an enemy ship with its bow over the middle line earns
  // them +5/s. Staged ships in that lane (and the lanes next to it) sail out to sink it, holding to fire once in range (micro),
  // then stage again where they stand. From a match log: a lone Picket on an edge lane held the bonus all game.
  contestMid() {
    const g = this.g, G = g.G, s = this.side, mid = W / 2;
    const lanes = new Map();
    for (const o of G.ships) if (!o.dead && o.side !== s.i && !o.boss && o.domain !== 'air' && (o.x - mid) * s.dir - (o.len || 0) * 0.5 < 0 && g.visibleTo(s.i, o)) { const l = this.laneOf(o); lanes.set(l, (lanes.get(l) || 0) + o.cost); }
    // nobody of ours near it (staged, on the way or contesting): the next new ship sails that lane
    this.contestLane = null;
    for (const [L] of lanes) if (!G.ships.some(u => !u.dead && u.side === s.i && !u.push && u.domain !== 'air' && Math.abs(this.laneOf(u) - L) <= 1)) { this.contestLane = L; break; }
    for (const u of G.ships) {
      if (u.dead || u.side !== s.i || u.boss || u.push || u.picket || u.domain === 'air') continue;
      const l = this.laneOf(u); let v = 0, best = null;
      for (const [L, c] of lanes) if (Math.abs(L - l) <= 1 && (best == null || Math.abs(L - l) < Math.abs(best - l))) { best = L; v = c; }
      if (u.contest && best == null) { u.contest = false; continue; }   // gone: stage again here (managePush)
      if (!u.contest && best != null && u.staged) {
        let mine = 0; for (const q of G.ships) if (!q.dead && q.side === s.i && q.staged && Math.abs(this.laneOf(q) - best) <= 1) mine += q.cost;
        if (mine >= v * 1.3) { u.contest = true; u.staged = false; if (u.hold && u.aiHeld) { u.hold = false; u.aiHeld = false; } }
      }
    }
  }
  // Hard+ (hammerSync): a Hammerfall is a door-opener, so time its blackout to a wave reaching the enemy shore
  // (a loaded one lets the push lane go a little early, see manageFocusPush). Never hoard it forever.
  hammerTime() {
    const st = this.st; if (!st.hammerSync) return true;
    const G = this.g.G, s = this.side, coast = s.i === 0 ? W - COAST : COAST;
    let near = 0;
    for (const u of G.ships) if (!u.dead && u.side === s.i && !u.boss && u.push && Math.abs(coast - u.x) < st.hammerReach * W) near++;
    if (near >= st.hammerUnits) return true;
    if (this.g.enemyOf(s).hq.hp <= MISSILES.hammer.dmg * 1.05) return true;   // finishing blow
    return this.hammerReadyAt != null && G.time - this.hammerReadyAt > st.hammerWait;
  }
  waveOut() { const G = this.g.G, s = this.side; return G.ships.some(u => !u.dead && u.side === s.i && u.push && (u.x - W / 2) * s.dir > 0); }
  // Hard+ focus push: the push lane goes once it outguns what it will meet there (x pushOver); other lanes keep the
  // old wave rule (they are mostly defenders)
  manageFocusPush(army, val, spotters) {
    const st = this.st, G = this.g.G, s = this.side;
    const threat = this.laneThreat().out;
    if (this.pushLane == null) this.pickPushLane(threat);
    const pl = this.pushLane;
    let pv = 0, pn = 0, ov = 0;
    const inPl = u => Math.abs(this.laneOf(u) - pl) <= (st.wall ? Math.ceil(st.wall) : 0);   // wall: the neighbouring lanes go with it
    for (const u of army) if (u.staged) { if (inPl(u)) { pv += u.cost; pn++; } else ov += u.cost; }
    if (this.stageStart == null && (pv || ov)) this.stageStart = G.time;
    if (this.pushStart == null && pv) this.pushStart = G.time;
    const need = Math.max(st.pushMin + st.pushMinGrow * G.time, st.pushOver * (threat[pl] + this.shoreDef(pl)));
    const waited = this.pushStart != null && G.time - this.pushStart > st.pushWait;
    // punish: an enemy wave we saw coming has just been broken at home -> go now, before it rebuilds
    let tot = 0; for (const v of threat) tot += v;
    if (G.time - (this.peakT || 0) > 25 || tot > (this.peak || 0)) { this.peak = tot; this.peakT = G.time; }
    const broke = this.g.spyLevel(s) >= 2 && this.g.enemyOf(s).supply < 120 && pv >= st.pushMin * 0.6;   // Spy Lv2: they can't rebuild right now
    const punish = (st.punish && this.peak > st.punish && tot < this.peak * 0.15 && pv >= st.pushMin * 0.6) || broke;
    if (punish) this.peak = 0;
    // a loaded Hammerfall lowers the bar a little: its blackout covers the wave's arrival
    const hamOk = this.st.hammerSync && this.hammerReadyAt != null ? st.hammerLower : 1;
    if (pv && (pv >= need * hamOk || waited || punish)) {
      for (const u of army) if (u.staged && inPl(u)) { u.staged = false; u.push = true; u.hold = false; u.aiHeld = false; }
      this.pushStart = null;
      this.pickPushLane(threat);   // next wave: re-read the board
    }
    // other lanes: old wave rule (or a long wait), so defenders don't idle forever
    const need2 = st.pushBase + st.pushGrow * G.time;
    if (ov && (ov >= need2 || (this.stageStart != null && G.time - this.stageStart > st.pushWait * 1.5))) {
      for (const u of army) if (u.staged && !inPl(u)) { u.staged = false; u.push = true; u.hold = false; u.aiHeld = false; }
      this.stageStart = null;
    }
    if (!pv && !ov) this.stageStart = null;
  }
  update(dt) {
    // micro: sharper bots react faster
    this.microT = (this.microT || 0) - dt;
    if (this.microT <= 0) { this.microT = 0.3 + 1.2 * Math.max(0, 1.1 - this.p.diff); this.managePush(); if (this.st.picket) this.managePicket(); this.micro(); }
    if (this.st.loadout === 'adaptive' && !this.g.G.cfg.demo) {
      this.refitT -= dt;
      if (this.refitT <= 0) { this.refitT = this.st.refitEvery; this.manageLoadout(); }
    }
    this.artyT = (this.artyT || 0) - dt;
    if (this.artyT <= 0) { this.artyT = Math.max(2, 8 - 3.5 * this.p.diff); this.aimArtillery(); }
    for (const b of this.g.artyGuns(this.side)) if (b.aimUntil && this.g.G.time > b.aimUntil) { b.aim = null; b.aimUntil = null; }
    this.t -= dt;
    this.missileT -= dt; this.craftT = (this.craftT || 0) - dt;
    if (this.t > 0) return;
    this.t = Math.max(0.25, 1.5 - 0.75 * clamp(this.p.diff, 0, 1.8)) + Math.random() * 0.3;
    this.think();
  }
  think() {
    const g = this.g, G = g.G, s = this.side, p = this.p, B = BUILDINGS;
    const time = G.time;
    this.barrage();
    if (this.pressure()) return;   // dead-air guard: a unit at sea before any saving
    const { out: threat, mine } = this.laneThreat();
    // army race (style knob match): the enemy fleet we've seen (remembered, fog-fair) outweighs ours -> units before any
    // economy or tech spending. Found from match logs: the Admiral held 4-5 units from 2:00 to 5:00 while a player massed 13-20.
    if (this.st.match && this.mem) {
      let own = 0; for (const u of this.g.G.ships) if (!u.dead && u.side === this.side.i && !u.boss) own += u.cost;
      for (const f of this.g.factories(this.side)) if (f.job) own += designStats(f.job.d).cost;
      const foe = this.mem.sea + this.mem.sub + this.mem.air;
      if (foe > 300 && foe > own * this.st.match) {
        const worst = threat.indexOf(Math.max(...threat)), B = BUILDINGS;
        if (this.p.builds.includes('gun') && this.count('gun') < 1 && threat[worst] > 300 && this.side.supply >= B.gun.cost) { if (this.build('gun', this.frontPadNear(this.g.G.laneY[worst]))) return; }
        this.noReserve = true; try { this.produce(threat, mine); } finally { this.noReserve = false; }
        return;
      }
    }
    const totalThreat = threat.reduce((a, b) => a + b, 0);
    const can = k => p.builds.includes(k) && s.tech.has(k);
    const guns = this.count('gun'), rigs = this.count('rig');

    // 1. emergency shore defense (only saves up while the threat lasts)
    this.saveFor = null; this.reserveCash = 0;
    const worst = threat.indexOf(Math.max(...threat));
    const maxGuns = this.st.maxGuns != null ? this.st.maxGuns : p.maxGuns;
    if (can('gun') && guns < maxGuns && threat[worst] > 140 + guns * 90 && threat[worst] > mine[worst] * 1.3) {
      if (s.supply >= B.gun.cost) { if (this.build('gun', this.frontPadNear(G.laneY[worst]))) return; }
      this.saveFor = 'gun';
    }
    // 3. production buildings, base level, radar, artillery
    const facs = g.factories(s);
    const allDomains = new Set(s.designs.map(d => HULLS[d.hull].domain));
    const facKind = { sea: 'shipyard', sub: 'subpen', air: 'airbase' };
    if (time > 20 && rigs >= 1) for (const dom of ['sea', 'sub', 'air']) {
      const k = facKind[dom];
      if (!allDomains.has(dom) || !can(k) || facs.some(f => f.kind === k)) continue;
      if (dom !== 'sea' && time < 80) continue;
      if (s.supply >= B[k].cost + 30) { if (this.build(k, this.freePad('back'))) return; }
    }
    // first sonar station before anything else once enemy subs are expected
    const subsExpected = g.knownBuildings(s.i, g.enemyOf(s)).some(b => b.kind === 'subpen') || this.spotted('sub');
    if (subsExpected && can('sonarst') && this.count('sonarst') < 1 && s.supply >= B.sonarst.cost) { if (this.build('sonarst', this.frontPadNear(G.laneY[worst]))) return; }
    // enough slipways to turn the income into units (ahead of rigs and upgrades)
    if (this.st.prod && time > 6 && can('shipyard')) { const r = this.capacity(); if (r === true) return; if (r) { this.reserveCash = r; this.produce(threat, mine); return; } }
    // keep the economy growing even while units are queued (rigs pay back in ~80s)
    const rigGoal = Math.min(this.st.maxRigs || p.maxRigs, 1 + Math.floor(time / this.st.rigEvery));
    const underAttack = threat[worst] > 140 + guns * 90 && threat[worst] > mine[worst] * 1.3;
    if (can('rig') && rigs < rigGoal && !underAttack && s.supply >= B.rig.cost) { if (this.build('rig', this.freePad('back'))) return; }
    // air threats (including bosses) want radar + flak at home
    const airBoss = G.cfg.bossEvery && G.bossDef && HULLS[G.bossDef.hull].domain === 'air' && s.i === 0;
    const airSeen = airBoss || (this.mem && this.mem.air > 0) || g.knownBuildings(s.i, g.enemyOf(s)).some(b => b.kind === 'airbase');
    if (airSeen && time > 40) {
      if (can('radar') && this.count('radar') < 1 && s.supply >= B.radar.cost) { if (this.build('radar', this.freePad('front'))) return; }
      if (can('flak') && this.count('flak') < 2 && s.supply >= B.flak.cost) { if (this.build('flak', this.freePad('front'))) return; }
    }
    // tech toward Bunker Lv4: once it's time for the next level, hold supply for it (unless a lane is about to break)
    const baseCap = Math.min(BASE.hp.length, s.maxBase || 9);
    if (s.baseLvl < baseCap && s.baseUpT <= 0 && time > this.st.techEvery * s.baseLvl) {
      const c = BASE.cost[s.baseLvl - 1];
      if (s.supply >= c) { if (g.baseUpgrade(s)) return; }
      const breaking = threat[worst] > 140 + guns * 90 && threat[worst] > mine[worst] * 1.6;
      if (!breaking) this.reserveCash = c;
    }
    // a stored Hammerfall: remember since when (hammerSync waits for a wave before firing it)
    const loaded = s.baseLvl >= 4 && p.missiles.includes('hammer') && g.loadedCount(s, 'hammer') > 0;
    if (!loaded) this.hammerReadyAt = null; else if (this.hammerReadyAt == null) this.hammerReadyAt = time;
    if (this.produce(threat, mine)) return;
    // 2. economy
    const rigTarget = rigGoal;
    if (can('rig') && rigs < rigTarget && s.supply >= B.rig.cost && totalThreat < 600) { if (this.build('rig', this.freePad('back'))) return; }
    const facs2 = g.factories(s);
    if (can('factory') && time > this.st.facAt && facs2.length < this.st.facMax && s.supply > this.st.facCash) { if (this.build('factory', this.freePad('back'))) return; }
    const needBase = s.designs.reduce((m, d) => Math.max(m, designStats(d).baseReq), 1);
    const openSlots = s.designs.slice(0, g.slotCount(s));
    const blocked = openSlots.length && openSlots.every(d => designStats(d).baseReq > s.baseLvl);
    // sharper bots tech up (bigger hull tiers) sooner instead of hoarding supply
    if (s.baseLvl < Math.min(BASE.hp.length, s.maxBase || 9) && s.baseUpT <= 0 && (blocked || time > this.st.techEvery * s.baseLvl) && (blocked || s.baseLvl < needBase || s.supply > BASE.cost[s.baseLvl - 1] + this.st.techMargin) && s.supply >= BASE.cost[s.baseLvl - 1] + (blocked ? 0 : 60)) { if (g.baseUpgrade(s)) return; }
    // sonar once enemy subs are about, labs + research, a design bureau when slots run short
    const foeS = g.enemyOf(s);
    const enemySubs = g.knownBuildings(s.i, foeS).some(b => b.kind === 'subpen') || this.spotted('sub');
    if (can('sonarst') && enemySubs && time > 20 && this.count('sonarst') < 1 && s.supply >= B.sonarst.cost + 30) { if (this.build('sonarst', this.frontPadNear(G.laneY[worst]))) return; }
    if (can('bureau') && time > this.st.bureauAt && (s.designs.length > g.slotCount(s) || this.st.loadout === 'adaptive') && this.count('bureau') < 1 && s.supply >= B.bureau.cost + 80) { if (this.build('bureau', this.freePad('back'))) return; }
    if (this.st.lab && can('lab') && time > this.st.labAt && this.count('lab') < (time > 420 && s.supply > 600 ? 2 : 1) && rigs >= 2 && s.supply >= B.lab.cost + 150) { if (this.build('lab', this.freePad('back'))) return; }
    if (!s.research.cur && g.labRate(s) > 0) {
      const enemyAir2 = this.spotted('air');
      const pref = [enemyAir2 ? 'aaguns' : null, enemySubs ? 'hunterkiller' : null, 'hulls', 'damagectl', 'apshells', 'loaders', 'turbo', 'lookouts', 'longsensors', 'proxfuse', 'seeker', 'bunkerbust', 'aaguns', 'hunterkiller', 'depthshells'];
      const id = pref.find(k => k && s.tech.has(k) && !s.research.done[k]);
      if (id && s.supply >= RESEARCH[id].cost + 120) { if (g.startResearch(s, id)) return; }
    }
    if (can('repair') && time > 90 && this.count('repair') < 1 && s.hq.hp < s.hq.maxhp * 0.75 && s.supply >= B.repair.cost + 40) { if (this.build('repair', this.freePad('front'))) return; }
    if (can('scrapper') && time > 120 && this.count('scrapper') < 1 && s.supply >= B.scrapper.cost + 120) { if (this.build('scrapper', this.freePad('front'))) return; }
    if (can('radar') && time > 60 && this.count('radar') < 1 && s.supply >= B.radar.cost + 40) { if (this.build('radar', this.freePad('front'))) return; }
    if (this.st.spy && can('spy') && time > this.st.spyAt && rigs >= Math.min(this.st.spyRigs, this.st.maxRigs || p.maxRigs)) {   // intel: a Spy Office, levelled to the style's target
      const sl = this.level('spy');
      if (!sl && s.supply >= B.spy.cost + 120) { if (this.st.spyRoom && this.freePad('back') == null && this.freePad('front') == null) this.makeRoom(); const pad = this.freePad('back') ?? this.freePad('front'); if (pad != null && this.build('spy', pad)) return; }
      const sb = sl && s.buildings.find(b => b.kind === 'spy' && b.build <= 0);
      if (sb && sl < this.st.spy && BLD_LVL_BASE[sl] <= s.baseLvl && time > this.st.spyAt + 80 * sl && s.supply >= B.spy.up[sl - 1] + 150) { if (g.tryUpgrade(s, sb.pad)) return; }
    }
    if (this.st.arty && can('arty') && s.baseLvl >= 2 && time > 160 && this.count('arty') < 1 && s.supply >= B.arty.cost + 80) { if (this.build('arty', this.freePad('back'))) return; }
    const missiles = this.st.missiles ? p.missiles.filter(k => s.tech.has(k)) : [];
    if (can('silo') && missiles.length && time > 70 && !this.level('silo') && s.supply >= B.silo.cost) { if (this.build('silo', this.freePad('back'))) return; }
    // flak against aircraft (missiles are only stopped by CIWS)
    const foe = g.enemyOf(s);
    const enemyAir = this.spotted('air');
    if (can('flak') && enemyAir && rigs >= 2 && this.count('flak') < 2 + (enemyAir ? 1 : 0) && s.supply >= B.flak.cost + 40) {
      if (this.build('flak', this.freePad('front'))) return;
    }
    // upgrades when rich
    if (s.supply > this.st.richAt) {
      const cand = s.buildings.filter(b => b.kind !== 'hq' && b.lvl < (B[b.kind].maxLvl || 5) && BLD_LVL_BASE[b.lvl] <= s.baseLvl && b.build <= 0 && ['rig', 'gun', 'flak', 'lab', 'bureau', 'sonarst'].includes(b.kind));
      if (cand.length) { const b = cand[(Math.random() * cand.length) | 0]; if (s.supply >= B[b.kind].up[b.lvl - 1]) { if (g.tryUpgrade(s, b.pad)) return; } }
      if (can('gun') && guns < maxGuns) { if (this.build('gun', this.freePad('front'))) return; }
    }
    // 4. missiles: silos build and store them; fire when a stored one has a target worth it
    if (missiles.includes('hammer') && s.baseLvl >= 4) {
      if (g.canMissile(s, 'hammer') === 'ok' && this.hammerTime() && g.fireMissile(s, 'hammer', {})) { this.hammerReadyAt = g.loadedCount(s, 'hammer') > 0 ? time : null; return; }
      const silos = s.buildings.filter(b => b.kind === 'silo');
      if (can('silo') && silos.length < this.st.silos && s.supply >= B.silo.cost) {
        if (this.freePad('back') == null) this.makeRoom();
        if (this.build('silo', this.freePad('back'))) return;
      }
      const low = silos.find(b => b.lvl < 3 && b.build <= 0);
      if (low && s.supply >= B.silo.up[low.lvl - 1] + 100) { if (g.tryUpgrade(s, low.pad)) return; }
    }
    if (missiles.length && g.silos(s).length) {
      // what each missile would hit right now: single target = the best target it would lock onto; area = the richest cluster
      const aim = k => {
        const M = MISSILES[k], foes = G.ships.filter(sh => !sh.dead && sh.side !== s.i && M.hits[sh.domain] && g.visibleTo(s.i, sh));
        let best = null, bv = 0;
        for (const o of foes) { let v = 0; if (M.lock) v = Math.min(o.cost, o.cost * M.dmg / Math.max(1, o.maxhp)); else for (const q of foes) if (Math.hypot(q.x - o.x, q.y - o.y) < M.radius) v += q.cost * Math.min(1, M.dmg / Math.max(1, q.maxhp)); if (v > bv) { bv = v; best = o; } }
        return { best, bv };
      };
      if (this.missileT <= 0) {
        let pick = null, pv = 0;
        for (const k of missiles) {
          if (MISSILES[k].intercept || k === 'hammer' || g.canMissile(s, k) !== 'ok') continue;
          const a = aim(k); if (a.best && a.bv >= MISSILES[k].cost * 0.9 && a.bv / MISSILES[k].cost > pv) { pv = a.bv / MISSILES[k].cost; pick = { k, best: a.best }; }
        }
        if (pick) {
          const lead = MISSILES[pick.k].lock ? 0 : (pick.best.v || pick.best.speed || 0) * -s.dir * 1.5;
          g.fireMissile(s, pick.k, { x: pick.best.x + lead, y: pick.best.y });
          this.missileT = (6 + Math.random() * 6) / p.missileRate;
          return;
        }
      }
      // keep the silos stocked: an interceptor or two once the enemy has silos, then strike missiles for what we see most of
      if (this.craftT <= 0) {
        this.craftT = 4 / p.missileRate;
        const spare = s.supply - this.reserveCash, stock = k => g.loadedCount(s, k) + g.craftingCount(s, k);
        const want = [];
        if (missiles.includes('hammer') && this.st.hammerSave && s.baseLvl >= 4) want.push(['hammer', 1]);   // from spare supply, never starving the fleet
        const foeLoaded = MISSILE_ORDER.reduce((n, k) => n + (MISSILES[k].intercept ? 0 : g.loadedCount(foe, k)), 0);
        if (missiles.includes('interceptor') && (g.spyLevel(s) >= 3 ? foeLoaded >= 2 : foe.stats.missiles >= 3 && g.knownBuildings(s.i, foe).filter(b => b.kind === 'silo').length >= 2)) want.push(['interceptor', g.spyLevel(s) >= 3 && foeLoaded >= 4 ? 2 : 1]);   // pricey: only vs a real missile threat (Spy Lv3: what they have loaded)
        const val = { sea: 0, air: 0, sub: 0 }, cnt = { sea: 0, air: 0, sub: 0 };
        for (const o of G.ships) if (!o.dead && o.side !== s.i && val[o.domain] != null && g.visibleTo(s.i, o)) { val[o.domain] += o.cost; cnt[o.domain]++; }
        const dom = Object.keys(val).sort((a, b) => val[b] - val[a])[0];
        if (val[dom] > 150) {
          const single = { sea: 'harpoon', air: 'skyhunter', sub: 'asroc' }[dom], area = MISSILE_AOE[single];
          const k = cnt[dom] >= 4 && missiles.includes(area) && g.canCraft(s, area) !== 'base' ? area : single;
          if (missiles.includes(k)) want.push([k, 1]);
        }
        for (const [k, n] of want) if (stock(k) < n && g.canCraft(s, k) === 'ok' && spare >= MISSILES[k].cost + 60) { if (g.craftMissile(s, k)) return; }
      }
    }
    // (production happens first in think(); see produce())
  }
}

// The classic bot. Every knob here is tested in tools/arena.mjs.
AI.STYLE_BASE = {
  focus: 0.75, defend: 0.7, focusHold: 35, costBias: 1,
  rigEvery: 46, maxGuns: null, techEvery: 80, techMargin: 450,
  facAt: 240, facMax: 4, facCash: 550, bureauAt: 110,
  lab: true, labAt: 150, arty: true, missiles: true, richAt: 420,
  loadout: 'fixed', refitEvery: 12,
  silos: 2, hammerSave: true,
  push: true, stageAt: 0.35, pushBase: 500, pushGrow: 0.6, pushWait: 80, spotters: 0,
  pushFocus: false, pushOver: 1.3, pushMin: 300, pushMinGrow: 0.5,
  hammerSync: false, hammerUnits: 3, hammerReach: 0.3, hammerWait: 90, hammerLower: 0.8, pushRand: 200, punish: 0,
  spy: 0, spyAt: 200,   // Spy Office level to reach (0 = never) and when to start it
  spyRigs: 0,           // ...and only once this many rigs are pumping (a late-game, solid-economy building)
  picket: false,        // keep one unit just past the middle line for the forward bonus ('sub': only a sub stands picket)
  stableRefit: false,   // loadout picks are matched to slots as a set (no refits for a reshuffled order)
  meta: 0,              // >0: pick loadout + production from the fitted combat model (AI.metaScore); the value is the pick sharpness
  metaPrior: 0.15,      // weight of unseen premades vs what has been seen
  metaP: null,          // combat-model parameters (null = AI.META); arena tests of an old fit vs a new one
  tank: 0,              // loadout: extra weight on hull HP and armor (0 = plain sqrt(HP))
  backline: 0,          // loadout + production: bonus for long-range guns (380+ range gets the full bonus)
  cover: false,         // loadout always keeps an anti-air and an anti-sub design: no weaknesses
  raidSlots: 6,         // ...once this many fleet slots are open (a raider shouldn't cost a core design)
  formation: 0,         // >0: released waves keep formation (tanks lead, long range layered behind by range x this); see formation()
  formGap: 120, formReach: 450,   // ...tanks at most this far ahead of the wave's middle; ships this far behind the front aren't in it
  wall: 0,              // pushFocus: spread new units over the push lane +- this many lanes (a wall, not a column)
  center: 0,            // push lane pick: an edge lane counts as this much extra threat (center attacks)
  contest: 0,           // >0: an enemy ship over the middle line counts as this much lane threat, and staged ships nearby sail out to sink it
  match: 0,             // >0: when the remembered enemy army > ours x match, spend on units only (army race)
  prod: 0,              // >0: keep production speed at this share of income (capacity()); 0 = the classic one-per-domain factories
  prodYards: 2,         // ...new factories up to this many of the main kind, then upgrades
  raiders: 0,           // keep a Raiding Crew design in the loadout and send raiders down the emptiest lane (production weight)
};

// Strategies found in arena testing (tools/arena.mjs, equal income and stats on both sides):
//  Hard    — adaptive loadout (refit slots from the library to counter what it sees) + 1 battery
//  Brutal  — 1 long-range battery (pairs with radar/sonar), faster rigs, all-in lane defense, spends surplus
//  Admiral — + rigs as fast as possible up to 6, defends every threatened lane, upgrades early
//  Brutal  — + times its Hammerfalls to a wave reaching the enemy shore (hammerSync; waits up to 40s for one)
//  Admiral — + finer Hammerfall timing (up to 90s), one push lane per wave where the enemy looks weakest (pushFocus),
//            staging further back (25% across). Arena: focus alone loses to the classic push; focus + timing wins.
//  Spy Office (Hard Lv1, Brutal Lv3, Admiral Lv4; started at 400-450s, only on a free pad — arena: Admiral 63%, Brutal 56%
//            vs the same bot without one; earlier spying or scrapping a rig for it lost): Lv1 shows every enemy building, Lv2 cash (push when they're broke),
//            Lv3 their stored missiles (Interceptors before a volley), Lv4 their builds (expected threat per lane)
//  Late spying (spyRigs: only once the rigs are up) — arena: even with the earlier timing, and it fits a solid economy.
//  tank 0.3 (Hard+): loadout leans to hull HP and armor — Admiral 58% vs 53% control (100 games).
//  meta (Hard 2, Brutal 6, Admiral 12): loadout + production from AI.metaScore, a combat model fitted to simulated fleet
//            battles (tools/meta.mjs + tools/meta_fit.py). Admiral with it beat the previous Admiral 84% (100 paired games);
//            pick sharpness 6-25 all play about the same.
//  stableRefit (Hard+): refit only slots whose design dropped out of the picks (found from a match log: the meta
//            Admiral refit 26 times in 8 min reshuffling slots) — Admiral 58%, Brutal 57% (200 paired games each).
//  From 4 logged human wins vs Admiral (2026-11-24): the bot held 4-5 units from 2:00 to 5:00 while the player massed 13-20
//  on the same income (it spent on rigs, upgrades and tech).
//  match 1 (Brutal+): units-only spending while the seen enemy army outweighs ours — vs Admiral 53% (200), vs a massing
//            rusher bot 72% (Admiral without it: 64%, same seeds). Combat model refit with splash + torpedo defense on premades
//            + the player's designs (r 0.917 -> 0.926): 49-51% in the arena, it just judges custom designs better.
//  formation 0.5 + wall 1 (Admiral): released waves keep formation with the player's lock/unlock (tanks lead, long range
//            layered behind) and spread over the push lane +-1 — vs Admiral 53% (200), vs the massing rusher 73% (67% without).
//            Bot-vs-bot waves are only 2-3 ships, so it shows most against big fleets.
//  contest 150 + stageAt 0.35 (Admiral): sink an enemy ship sitting over the middle line (a player's Picket held +5/s
//            uncontested on an edge lane); staging nearer the middle spots it. vs Admiral 46-54%, vs a picketing Admiral 51-52%
//            (160 each): neutral bot-vs-bot, aimed at the human picket. center (edge lanes cost more): 37-49% / 38-39% — left off,
//            edge lanes really are softer (the bunker's own guns cover the middle).
//  Tested and left off: prod (factories sized to income) 30-59% vs the rusher (Admiral now 70%); more rigs (8: 56%, 10-12: 28-32%).
//  picket (off): one unit holding past the middle for the forward bonus lost every test (Admiral 37-45%); waves earn it anyway.
//  Tested and left off (100 games each, Admiral): cover (always AA + ASW) -9%, backline 0.5 -8%, raiders that reinforce a
//            landing push -9%, solo raiders down an open lane -22%.
//  All levels gather at a staging line (35% across) and release in pushes; Hard+ keep radar/sonar spotters in the wave
AI.STYLES = {
  hard: { loadout: 'adaptive', maxGuns: 1, push: true, spotters: 1, spy: 1, spyAt: 450, spyRigs: 4, tank: 0.3, meta: 2, stableRefit: true },
  brutal: { loadout: 'adaptive', maxGuns: 1, rigEvery: 22, defend: 0.9, richAt: 250, push: true, spotters: 2, hammerSync: true, hammerWait: 40, spy: 3, spyAt: 300, spyRigs: 5, tank: 0.3, meta: 6, stableRefit: true, match: 1 },
  admiral: { loadout: 'adaptive', maxGuns: 1, rigEvery: 10, defend: 1.0, richAt: 150, push: true, spotters: 2, pushBase: 900, pushGrow: 0.9, pushFocus: true, hammerSync: true, stageAt: 0.35, pushRand: 80, spy: 4, spyAt: 300, spyRigs: 6, tank: 0.3, meta: 12, stableRefit: true, match: 1, formation: 0.5, wall: 1, contest: 150 },
};
AI.PUSH_FADE = 0.985;   // where enemy fleets were seen, kept per second for picking a push lane
AI.THREAT_FADE = 0.8;    // remembered lane threat kept per second (tested in tools/arena.mjs)
AI.CLASSIC_PACE = { calm: 6, pushBase: 260, pushGrow: 0.35, pushWait: 50, rigEvery: 30, pushUnits: 12 };   // pushUnits: a stash this big always goes
// Full rules (faster sailing): stage nearer mid-sea, hold less, keep more supply for units before upgrading buildings.
// Full Admiral mirrors (tools/arena/arena_pace_*.json): ~13 min games, opposing units within 400px ~75% of the time.
AI.FULL_PACE = { stageAdd: 0.13, waitMul: 0.75, randMul: 1, richMin: 220, style: {} };
AI.FULL_PACE_LOW = { pushWait: 45, openLane: 20 };   // Easy-Hard: short holds; an empty lane goes after 20s
AI.pressureFor = d => d >= 1.35 ? 4 : d >= 1.1 ? 3 : d >= 0.8 ? 2 : 1;   // units kept at sea: Easy 1, Normal 2, Hard 3, Brutal+ 4
AI.styleFor = d => d >= 1.65 ? AI.STYLES.admiral : d >= 1.35 ? AI.STYLES.brutal : d >= 1.1 ? AI.STYLES.hard : {};

// ---- combat model: equal-supply fleet A vs fleet B, from design stats (fitted by tools/meta_fit.py to tools/meta.mjs) ----
// Lanchester-style: strength = N^e x DPS vs the target's domain (each hit cut by the target's armor) x HP x range edge, where the range a side can
// actually fire at is capped by detection (subs need sonar, aircraft radar; a fleet shares its sensors). DPS vs ships grows with shell
// splash (s), and torpedoes lose share t of their damage to a target with Torpedo Defense (both found from a match log: a player's
// howitzer + torpedo-defense dreadnought that the premade-only fit underrated; refit on premades + 11 player designs).
AI.META = { e: 1.89, c: 0, r: 0.36, k: 0.56, eps: 0.061, blind: 0.45, s: 0.2, t: 1 };   // fit: r = 0.926 (old 0.917), 94% same winner
AI.metaKey = d => d.hull + '|' + d.tier + '|' + d.engine + '|' + d.armor + '|' + (d.w || []).join(',');
AI._ms = new Map();
AI.metaStats = d => {
  const key = AI.metaKey(d); let m = AI._ms.get(key);
  if (!m) {
    const st = designStats(d), h = HULLS[d.hull], T = h.tiers[Math.min(d.tier === 'auto' ? 1 : clampTier(d.tier), h.tiers.length) - 1];
    const guns = { sea: [], sub: [], air: [] };   // per weapon: damage per second and per hit (armor is a flat cut per hit, before the multiplier)
    T.mounts.forEach((mt, i) => { const w = WEAPONS[d.w[i] || 'none'] || WEAPONS.none; if (!w.dmg) return;
      for (const k of ['sea', 'sub', 'air']) { const hm = hitMul(w, k); if (hm) guns[k].push([w.dmg * (w.barrels || 1) * (w.salvo || 1) / w.reload * hm, w.dmg]); } });   // [dps x multiplier, base hit]: armor cuts the base hit, then the multiplier
    const Wd = (d.w || []).map(k => WEAPONS[k] || {}), sea = Wd.filter(w => w.dmg && w.hits && w.hits.sea), all = Wd.filter(w => w.dmg), sum = (L, f) => L.reduce((a, w) => a + f(w), 0);
    const splash = sum(sea, w => (w.splash || 0) * w.dmg / w.reload) / Math.max(1e-9, sum(sea, w => w.dmg / w.reload)), torp = sum(all, w => w.proj === 'torpedo' ? w.dmg / w.reload : 0) / Math.max(1e-9, sum(all, w => w.dmg / w.reload));
    m = { splash, torp, tordef: Wd.some(w => w.antitorp) ? 1 : 0, cost: st.cost, hp: st.hp, armor: st.armor, vision: st.vision * (h.sightMul || 1), radar: !!st.radar, sonar: !!st.sonar, stealth: !!st.stealth, vs: st.vs, rng: st.rng, guns, carrier: d.hull === 'carrier', dom: st.domain === 'sub' || st.domain === 'air' ? st.domain : 'sea' };
    AI._ms.set(key, m);
  }
  return m;
};
AI.metaScore = (da, db, shA, shB, P0) => {
  const P = P0 || AI.META, a = AI.metaStats(da), b = AI.metaStats(db);
  if (a.carrier || b.carrier) return 0;   // a carrier fights through its planes: the model can't price it
  const det = (x, y, sh) => y.dom === 'sub' ? x.vision * (x.sonar || (sh && sh.sonar) ? 1 : P.blind) : y.dom === 'air' ? x.vision * ((x.radar || (sh && sh.radar)) && !y.stealth ? 1 : P.blind) : x.vision;
  const E = (x, y, sh) => x.rng[y.dom] > 0 && x.vs[y.dom] > 0 ? Math.min(x.rng[y.dom], det(x, y, sh)) : 0;
  const Ea = E(a, b, shA), Eb = E(b, a, shB);
  const dps = (x, y) => { let v = 0; for (const g of x.guns[y.dom]) v += g[0] * Math.max(1, g[1] - y.armor) / g[1]; return v * (y.dom === 'sea' ? 1 + (P.s || 0) * x.splash / 50 : 1) * (1 - x.torp * (P.t || 0) * y.tordef); };
  const S = (x, y, Ex, Ey) => Ex > 0 ? Math.pow(1500 / x.cost, P.e) * dps(x, y) * x.hp * (1 + P.c * x.armor) * (1 + P.r * Math.max(0, Ex - Ey) / 100) : 0;
  const sa = S(a, b, Ea, Eb), sb = S(b, a, Eb, Ea), eps = P.eps * (a.hp + b.hp);
  return Math.tanh(P.k * Math.log((sa + eps) / (sb + eps)));
};
// unseen-enemy prior: every premade of a tier (plus the tier below)
AI.metaPrior = [1, 2, 3, 4].map(t => LIBRARY.filter(d => d.lv === t || d.lv === t - 1).map(sanitizeDesign));
