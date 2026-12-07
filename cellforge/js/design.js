'use strict';
/* =========================================================
   Bubble Armada — tank DESIGNS (Bubble Tanks Arenas–style)
   A design is a list of placed nodes in tank units (front = +x):
     { uid, id:'core' | body-bubble id, x, y }          body bubbles
     { uid, id:part id, host:uid, a:angle }               parts attached to a bubble's rim
   Placement order matters: if your level drops, the newest parts go inactive first.
   ========================================================= */
let NODE_UID = 1;
const isBubbleId = id => id === 'core' || (PARTS[id] && PARTS[id].cat === 'body');
const nodeR = (d, n) => (n.r || (n.id === 'core' ? (d.coreR || CORE_R) : PARTS[n.id].br * (n.sc || 1)));
// scaled hull bubbles cost BP by area; scaled parts cost the same GP (size is your call)
const partCost = (id, n) => {
  if (id === 'core') return { bp: 0, gp: 0 };
  const P = PARTS[id], sc = (n && n.sc) || 1;
  return { bp: P.bp ? Math.max(1, Math.round(P.bp * sc * sc)) : 0, gp: P.gp || 0 };
};
// ---- tank classes: 1 = nimble ... 4 = balanced (start) ... 7 = heavy ----
const CLASS_MIN = 1, CLASS_MAX = 7, CLASS_START = 4;
const CLASS_NAMES = { 1: 'Dart', 2: 'Skiff', 3: 'Runner', 4: 'Balanced', 5: 'Bruiser', 6: 'Bulwark', 7: 'Leviathan' };
function classMods(c) {
  const n = (c || CLASS_START) - CLASS_START;
  // flat steps, applied as a multiplier on the finished stat (base + every part bonus)
  if (n < 0) return { speed: 1 + 0.2 * -n, hp: 1 - 0.2 * -n, gp: 1 - 0.2 * -n };
  return { speed: 1 - 0.15 * n, hp: 1 + 0.2 * n, gp: 1 + 0.2 * n };
}

function cloneDesign(d) {
  const o = { coreR: d.coreR, nodes: d.nodes.map(n => { const q = { uid: n.uid, id: n.id, x: n.x, y: n.y, host: n.host, a: n.a }; if (n.r) q.r = n.r; if (n.rot) q.rot = n.rot; if (n.sc && n.sc !== 1) q.sc = n.sc; if (n.aim) q.aim = true; return q; }) };
  if (d.cls) o.cls = d.cls;
  if (d.faceMouse) o.faceMouse = true;
  return o;
}
function designToSave(d) { return cloneDesign(d); }
function designFromSave(s) {
  const d = cloneDesign(s);
  for (const n of d.nodes) NODE_UID = Math.max(NODE_UID, n.uid + 1);
  return d;
}

function addNode(d, n) {
  n.uid = NODE_UID++;
  d.nodes.push(n);
  d._ver = (d._ver || 0) + 1;
  return n;
}

function newDesign(diet) {
  const d = { cls: CLASS_START, faceMouse: true, nodes: [{ uid: 0, id: 'core', x: 0, y: 0 }] };
  const rear = addNode(d, { id: 'bub_m', x: -2.35, y: 0.25 });
  const top = addNode(d, { id: 'bub_s', x: 0.15, y: -2.05 });
  addNode(d, { id: 'pea', host: 0, a: 0 });
  addNode(d, { id: diet, host: 0, a: 0.85 });
  addNode(d, { id: 'shield', host: top.uid, a: -1.75 });
  return d;
}

// ---------- geometry (cached per design version) ----------
function geometry(d) {
  if (d._geo && d._geoVer === d._ver) return d._geo;
  const byUid = new Map(), bubbles = [], atts = [];
  for (const n of d.nodes) byUid.set(n.uid, n);
  for (const n of d.nodes) if (isBubbleId(n.id)) bubbles.push({ n, x: n.x, y: n.y, r: nodeR(d, n) });
  const bub = new Map(bubbles.map(b => [b.n.uid, b]));
  for (const n of d.nodes) {
    if (isBubbleId(n.id)) continue;
    const h = bub.get(n.host); if (!h) continue;
    atts.push({ n, host: h, a: n.a, f: n.a + (n.rot || 0), sc: n.sc || 1, x: h.x + Math.cos(n.a) * h.r, y: h.y + Math.sin(n.a) * h.r });
  }
  let R = 0;
  for (const b of bubbles) R = Math.max(R, Math.hypot(b.x, b.y) + b.r);
  d._geo = { byUid, bubbles, bub, atts, R };
  d._geoVer = d._ver;
  return d._geo;
}

// Which nodes are powered at this level (BP/GP budget), in placement order.
function activeInfo(d, L) {
  const bpMax = bpFor(L), gpMax = Math.max(1, Math.round(gpFor(L) * classMods(d.cls).gp));
  let bp = 0, gp = 0;
  const on = new Set([0]);
  const geo = geometry(d);
  for (const n of d.nodes) {
    if (n.id === 'core') continue;
    const c = partCost(n.id, n);
    if (isBubbleId(n.id)) { if (bp + c.bp <= bpMax) { bp += c.bp; on.add(n.uid); } }
  }
  for (const n of d.nodes) {
    if (isBubbleId(n.id)) continue;
    const c = partCost(n.id, n);
    if (!on.has(n.host)) continue;
    if (gp + c.gp <= gpMax) { gp += c.gp; on.add(n.uid); }
  }
  // total (wanted) costs, for the editor
  let bpAll = 0, gpAll = 0;
  for (const n of d.nodes) { const c = partCost(n.id, n); bpAll += c.bp; gpAll += c.gp; }
  return { on, bp, gp, bpMax, gpMax, bpAll, gpAll, geo };
}

function touching(a, b) { return Math.hypot(a.x - b.x, a.y - b.y) <= a.r + b.r + 0.08; }

// remove nodes that no longer connect to the core (and parts on missing bubbles)
function pruneDesign(d) {
  const geo = geometry(d);
  const seen = new Set([0]), q = [geo.bub.get(0)];
  while (q.length) {
    const b = q.pop();
    for (const o of geo.bubbles) if (!seen.has(o.n.uid) && touching(b, o)) { seen.add(o.n.uid); q.push(o); }
  }
  const before = d.nodes.length;
  d.nodes = d.nodes.filter(n => n.uid === 0 || (isBubbleId(n.id) ? seen.has(n.uid) : seen.has(n.host)));
  if (d.nodes.length !== before) d._ver = (d._ver || 0) + 1;
}
function removeNode(d, uid) {
  if (uid === 0) return false;
  d.nodes = d.nodes.filter(n => n.uid !== uid && n.host !== uid);
  d._ver = (d._ver || 0) + 1;
  pruneDesign(d);
  return true;
}

// ---------- placement rules ----------
function checkBubble(d, id, x, y, ignoreUid, rr) {
  const r = rr || PARTS[id].br, geo = geometry(d);
  if (Math.hypot(x, y) + r > DESIGN_RADIUS) return { ok: false, why: 'Too far from the core' };
  let touches = false;
  for (const b of geo.bubbles) {
    if (b.n.uid === ignoreUid) continue;
    const dd = Math.hypot(b.x - x, b.y - y);
    if (dd < (r + b.r) * 0.58) return { ok: false, why: 'Overlaps another bubble too much' };
    if (dd <= r + b.r + 0.05) touches = true;
  }
  if (!touches) return { ok: false, why: 'Must touch another bubble' };
  for (const at of geo.atts) if (at.host.n.uid !== ignoreUid && at.n.uid !== ignoreUid && Math.hypot(at.x - x, at.y - y) < r + 0.15) return { ok: false, why: 'Would cover up a part' };
  return { ok: true };
}
// snap a non-bubble part to the nearest bubble rim
function snapAttachment(d, x, y, ignoreUid) {
  const geo = geometry(d);
  let best = null, be = 1.3;
  for (const b of geo.bubbles) {
    const dd = Math.hypot(x - b.x, y - b.y);
    const e = Math.abs(dd - b.r);
    if (e < be) { be = e; best = b; }
  }
  if (!best) return { ok: false, why: 'Drop it on the edge of a bubble' };
  const a = Math.atan2(y - best.y, x - best.x);
  const px = best.x + Math.cos(a) * best.r, py = best.y + Math.sin(a) * best.r;
  for (const o of geo.bubbles) if (o !== best && o.n.uid !== ignoreUid && Math.hypot(px - o.x, py - o.y) < o.r + 0.05) return { ok: false, why: 'That spot is covered by a bubble', host: best.n.uid, a, x: px, y: py };
  for (const at of geo.atts) if (at.n.uid !== ignoreUid && Math.hypot(at.x - px, at.y - py) < 0.8) return { ok: false, why: 'Too close to another part', host: best.n.uid, a, x: px, y: py };
  return { ok: true, host: best.n.uid, a, x: px, y: py };
}
// budget / uniqueness check for adding a part of this id (at level L)
function checkAdd(d, id, L, ignoreUid) {
  const info = activeInfo(d, L), c = partCost(id);
  let bpAll = info.bpAll, gpAll = info.gpAll;
  if (ignoreUid !== undefined) { const n = d.nodes.find(q => q.uid === ignoreUid); if (n) { const oc = partCost(n.id, n); bpAll -= oc.bp; gpAll -= oc.gp; } }
  if (c.bp && bpAll + c.bp > info.bpMax) return { ok: false, why: `Not enough Bubble Points (${info.bpMax - bpAll} left)` };
  if (c.gp && gpAll + c.gp > info.gpMax) return { ok: false, why: `Not enough Gun Points (${info.gpMax - gpAll} left)` };
  if (PARTS[id].unique && d.nodes.some(n => n.id === id && n.uid !== ignoreUid)) return { ok: false, why: 'You can only have one' };
  return { ok: true };
}

// ---------- stats from the placed parts ----------
function computeStats(L, d) {
  const info = activeInfo(d, L), geo = info.geo, on = info.on;
  const C = {};
  const parts = [];
  for (const n of d.nodes) if (n.uid !== 0 && on.has(n.uid)) { C[n.id] = (C[n.id] || 0) + 1; parts.push(n.id); }
  const s = { C, parts, info, L };
  let cap = 70, heavyBp = 0, R = CORE_R;
  const H = { regen: 0, ram: 0, reflect: 0, pull: 0, retaliate: 0, knock: 0 };
  for (const b of geo.bubbles) {
    if (!on.has(b.n.uid)) continue;
    if (b.n.id !== 'core') {
      const P = PARTS[b.n.id], s2 = (b.n.sc || 1) * (b.n.sc || 1); cap += P.cap * s2; heavyBp += P.bp * s2 * (P.heavy ?? 1);
      for (const k in H) H[k] += P[k] || 0;
    }
    R = Math.max(R, Math.hypot(b.x, b.y) + b.r);
  }
  const CM = classMods(d.cls); s.cls = d.cls || CLASS_START; s.classMods = CM;
  s.cap = Math.round(cap * CM.hp);
  s.R = R * U;                     // visual radius (px)
  s.r = Math.max(15, s.R * 0.82);  // collision radius (px)
  const mass = 1 + 0.012 * heavyBp + 0.008 * info.gp;
  const thrust = 0.09 * (C.tentacle || 0) + 0.06 * (C.thruster || 0) + 0.05 * (C.fins || 0);
  s.speed = 245 * (1 + thrust) / mass * CM.speed;
  s.accel = 900 * (1 + 0.25 * (C.thruster || 0));
  s.ram = 4 + 12 * (C.spike || 0) + H.ram + (C.grinder ? 10 : 0) + (C.maw ? 18 : 0);
  s.contactTaken = Math.max(0.45, 1 - 0.06 * (C.spike || 0));
  s.reflect = Math.min(0.5, 0.12 * (C.reflector || 0) + H.reflect);
  s.knockRes = Math.min(0.75, 0.25 * (C.fins || 0) + H.knock);
  s.regen = 1 + 2 * (C.repair || 0) + H.regen;
  s.suck = 22 + 30 * (C.magnet || 0) + 0.55 * H.pull;   // suction radius around each mouth (px)
  s.retaliate = H.retaliate;
  s.guardorbs = Math.min(6, 2 * (C.guardorb || 0));
  s.flare = C.flare || 0; s.siphon = 0.03 * (C.siphon || 0); s.sticky = !!C.sticky;
  s.pulse = C.pulse || 0; s.minedrop = C.minedrop || 0;
  s.toxin = 10 * (C.toxin || 0);
  s.zap = 8 * (C.zap || 0);
  s.zapR = s.R + 75;
  s.drones = Math.min(6, 2 * (C.drones || 0));
  s.sonar = !!C.sonar;
  s.abilScale = 1 + 0.12 * (L - 1);           // abilities grow with your tank's class
  s.guns = []; s.turrets = []; s.mouths = []; s.feelers = [];
  for (const at of geo.atts) {
    if (!on.has(at.n.uid)) continue;
    const M = PARTS[at.n.id].mouth;
    if (M) { const off = 0.35 * at.sc; s.mouths.push({ uid: at.n.uid, id: at.n.id, mx: (at.x + Math.cos(at.f) * off) * U, my: (at.y + Math.sin(at.f) * off) * U, f: at.f, plant: !!M.plant, meat: !!M.meat, bite: M.bite * U * at.sc + 4, cone: M.cone || 0 }); }
    if (at.n.id === 'feeler') s.feelers.push({ uid: at.n.uid, mx: at.x * U, my: at.y * U, f: at.f, reach: 150 });
    if (at.n.id === 'autoturret') s.turrets.push({ uid: at.n.uid, mx: at.x * U, my: at.y * U });
    const P = PARTS[at.n.id]; if (!P.gun) continue;
    s.guns.push(Object.assign({ id: at.n.id, uid: at.n.uid, mx: at.x * U, my: at.y * U, f: at.f, aimMouse: !!at.n.aim, sc: at.sc, pellets: 1, spread: 0, pierce: 0 }, P.gun));
  }
  s.herb = s.mouths.some(m => m.plant); s.carn = s.mouths.some(m => m.meat);
  s.dps = s.guns.reduce((a, g) => a + (g.beam ? g.dps : g.dmg * (g.pellets || 1) * (g.par || 1) * (g.burst || 1) * (g.chain ? 2.2 : 1) / g.delay), 0) + s.drones * 6 / 0.45 + s.turrets.length * 8 / 0.6;
  s.range = s.guns.reduce((a, g) => Math.max(a, g.beam || g.chain ? g.range : g.speed * Math.min(g.life, 1.5)), 0);
  s.abilities = ABILITY_IDS.filter(id => C[id]);
  return s;
}

// ---------- enemy designs (hand-authored in enemy-designs.js) ----------
const ENEMY_DESIGN_CACHE = new Map();
// returns the design for an enemy (plus any elite bonus part, mounted symmetrically on the flanks)
function enemyDesign(type, parts) {
  const key = type + '|' + parts.join(',');
  if (ENEMY_DESIGN_CACHE.has(key)) return ENEMY_DESIGN_CACHE.get(key);
  const base = ENEMY_DESIGNS[type];
  const d = cloneDesign(base);
  const have = new Set(base.nodes.map(n => n.id));
  let uid = 500;
  for (const id of parts) {
    if (have.has(id)) continue;
    have.add(id);
    if (isBubbleId(id)) {
      const r = PARTS[id].br * 0.7, dd = (d.coreR || CORE_R) + r * 0.85;
      d.nodes.push({ uid: uid++, id, x: -dd * 0.55, y: dd, r }); d.nodes.push({ uid: uid++, id, x: -dd * 0.55, y: -dd, r });
    } else {
      d.nodes.push({ uid: uid++, id, host: 0, a: 1.75 }); d.nodes.push({ uid: uid++, id, host: 0, a: -1.75 });
    }
  }
  d._ver = 1;
  ENEMY_DESIGN_CACHE.set(key, d);
  return d;
}
