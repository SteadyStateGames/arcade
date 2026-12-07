'use strict';
// ---------- Floor generation ----------
const MAP_W = 42, MAP_H = 30;

function genFloor(dg, floor, seed) {
  const r = U.rng(seed);
  let m;
  if (floor >= dg.floors) m = genBossFloor(dg, floor, r);
  else {
    for (let attempt = 0; attempt < 6 && !m; attempt++) { const t = tryGen(floor, r); if (t && t.rooms.length >= 6) m = t; }
    if (!m) m = tryGen(floor, r);
    populate(m, dg, floor, r);
  }
  dress(m, dg, floor, r);
  return m;
}

function blankMap() {
  const tiles = new Uint8Array(MAP_W * MAP_H); // 0 wall 1 floor
  return { w: MAP_W, h: MAP_H, tiles, decor: new Uint8Array(MAP_W * MAP_H), rooms: [], ents: [], start: null };
}

function carveRect(m, x, y, w, h) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) m.tiles[j * m.w + i] = 1;
}
function carveCorridor(m, ax, ay, bx, by, r) {
  let x = ax, y = ay;
  const horizFirst = r() < 0.5;
  const stepX = () => { while (x !== bx) { m.tiles[y * m.w + x] = 1; x += Math.sign(bx - x); } };
  const stepY = () => { while (y !== by) { m.tiles[y * m.w + x] = 1; y += Math.sign(by - y); } };
  if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  m.tiles[y * m.w + x] = 1;
}

function tryGen(floor, r) {
  const m = blankMap();
  const target = U.ri(r, 9, 13);
  for (let t = 0; t < 400 && m.rooms.length < target; t++) {
    const w = U.ri(r, 4, 9), h = U.ri(r, 4, 7);
    const x = U.ri(r, 1, m.w - w - 2), y = U.ri(r, 1, m.h - h - 2);
    let ok = true;
    for (const o of m.rooms) {
      if (x - 2 < o.x + o.w && x + w + 2 > o.x && y - 2 < o.y + o.h && y + h + 2 > o.y) { ok = false; break; }
    }
    if (!ok) continue;
    m.rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
    carveRect(m, x, y, w, h);
  }
  // Prim's MST connection
  const conn = [0], rest = m.rooms.map((_, i) => i).slice(1);
  while (rest.length) {
    let bi = -1, bj = -1, bd = 1e9;
    for (const i of conn) for (const j of rest) {
      const a = m.rooms[i], b = m.rooms[j];
      const d = Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    carveCorridor(m, m.rooms[bi].cx, m.rooms[bi].cy, m.rooms[bj].cx, m.rooms[bj].cy, r);
    conn.push(bj); rest.splice(rest.indexOf(bj), 1);
  }
  // a few loops
  for (let k = 0; k < 3; k++) {
    const a = U.pick(m.rooms, r), b = U.pick(m.rooms, r);
    if (a !== b) carveCorridor(m, a.cx, a.cy, b.cx, b.cy, r);
  }
  return m;
}

function bfsDist(m, sx, sy) {
  const d = new Int32Array(m.w * m.h).fill(-1);
  const q = [sx + sy * m.w]; d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const p = q[h], x = p % m.w, y = (p / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const np = nx + ny * m.w;
      if (m.tiles[np] !== 1 || d[np] >= 0) continue;
      d[np] = d[p] + 1; q.push(np);
    }
  }
  return d;
}

function monsterPack(dg, r, size) {
  const pool = THEME_MONSTERS[dg.theme];
  const pack = [];
  for (let i = 0; i < size; i++) pack.push(U.pick(pool, r));
  return pack;
}

function populate(m, dg, floor, r) {
  const tier = dg.theme + 1;
  const start = m.rooms[0];
  m.start = { x: start.cx, y: start.cy };
  const dist = bfsDist(m, start.cx, start.cy);
  // stairs: farthest room center
  let far = m.rooms[1], fd = -1;
  for (const room of m.rooms.slice(1)) {
    const d = dist[room.cx + room.cy * m.w];
    if (d > fd) { fd = d; far = room; }
  }
  const occupied = new Set();
  const key = (x, y) => x + y * m.w;
  const put = (e) => { m.ents.push(e); occupied.add(key(e.x, e.y)); return e; };
  put({ type: 'stairs', x: far.cx, y: far.cy });
  occupied.add(key(m.start.x, m.start.y));
  // keep tiles around start free of monsters
  const freeTile = (room, avoidStart) => {
    for (let t = 0; t < 40; t++) {
      const x = U.ri(r, room.x, room.x + room.w - 1), y = U.ri(r, room.y, room.y + room.h - 1);
      if (occupied.has(key(x, y))) continue;
      if (avoidStart && Math.abs(x - m.start.x) + Math.abs(y - m.start.y) < 7) continue;
      return { x, y };
    }
    return null;
  };
  const others = m.rooms.slice(1);
  if (floor === dg.checkpoint) put({ type: 'waystone', x: m.start.x + 1, y: m.start.y });
  // monsters
  const packs = 6 + Math.floor(floor / 3);
  for (let i = 0; i < packs; i++) {
    const room = U.pick(others, r); const p = freeTile(room, true); if (!p) continue;
    const maxSize = Math.min(6, 2 + Math.floor(floor / 2) + tier - 1);
    const size = floor <= 1 && tier === 1 ? U.ri(r, 1, 2) : U.ri(r, 2, maxSize);
    const elite = floor >= 2 && r() < 0.16;
    put({ type: 'monster', x: p.x, y: p.y, pack: monsterPack(dg, r, elite ? Math.max(2, size - 1) : size), elite, wait: 0 });
  }
  // chests
  const chests = U.ri(r, 2, 4);
  for (let i = 0; i < chests; i++) {
    const room = U.pick(others, r); const p = freeTile(room); if (!p) continue;
    put({ type: 'chest', x: p.x, y: p.y, opened: false, bonus: r() < 0.15 ? 1 : 0 });
  }
  // gold
  const golds = U.ri(r, 3, 6);
  for (let i = 0; i < golds; i++) {
    const room = U.pick(m.rooms, r); const p = freeTile(room); if (!p) continue;
    put({ type: 'gold', x: p.x, y: p.y, amt: Math.round((8 + effLevel(dg, floor) * 6) * (0.6 + r() * 0.8)) });
  }
  // loose consumables
  if (r() < 0.6) {
    const room = U.pick(others, r); const p = freeTile(room);
    if (p) put({ type: 'item', x: p.x, y: p.y, item: U.weighted([['potion', 65], ['elixir', 15], ['feather', 10], ['scroll', 10]], r) });
  }
  if (r() < 0.35) { const room = U.pick(others, r); const p = freeTile(room); if (p) put({ type: 'spring', x: p.x, y: p.y, used: false }); }
  if (r() < 0.3) { const room = U.pick(others, r); const p = freeTile(room); if (p) put({ type: 'shrine', x: p.x, y: p.y, used: false, blessing: U.pick(['might', 'ward', 'haste', 'vigor', 'fortune'], r) }); }
  if (r() < 0.22) { const room = U.pick(others.filter(o => o.w >= 4 && o.h >= 4), r); const p = room && freeTile({ x: room.x + 1, y: room.y + 1, w: room.w - 2, h: room.h - 2 }); if (p) put({ type: 'merchant', x: p.x, y: p.y }); }
  if (floor >= 2 && r() < 0.16) { const room = U.pick(others, r); const p = freeTile(room); if (p) put({ type: 'recruit', x: p.x, y: p.y, cls: U.pick(CLASS_IDS, r), look: U.ri(r, 0, 55) }); }
  // traps in corridors / rooms
  const traps = U.ri(r, 1, 2 + Math.floor(floor / 4));
  for (let i = 0; i < traps; i++) {
    for (let t = 0; t < 50; t++) {
      const x = U.ri(r, 1, m.w - 2), y = U.ri(r, 1, m.h - 2);
      if (m.tiles[key(x, y)] !== 1 || occupied.has(key(x, y))) continue;
      if (Math.abs(x - m.start.x) + Math.abs(y - m.start.y) < 5) continue;
      put({ type: 'trap', x, y, hidden: true });
      break;
    }
  }
}

// torches on walls, breakable pots/barrels, theme props. Runs for every floor.
function dress(m, dg, floor, r) {
  const key = (x, y) => x + y * m.w;
  const isF = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.tiles[key(x, y)] === 1;
  const taken = new Set(m.ents.map(e => key(e.x, e.y)));
  taken.add(key(m.start.x, m.start.y));
  // torches: on wall faces (wall with floor directly below) along room top edges
  for (const room of m.rooms) {
    const y = room.y - 1;
    for (let x = room.x + 1; x < room.x + room.w - 1; x += U.ri(r, 3, 5)) {
      if (!isF(x, y) && isF(x, y + 1) && !taken.has(key(x, y))) { m.ents.push({ type: 'torch', x, y, big: false }); taken.add(key(x, y)); }
    }
  }
  // breakables hug room walls; each room gets a few
  const pots = ['pot', 'pot2', 'barrel', 'barrel2', 'crate', 'vase'];
  for (const room of m.rooms.slice(1)) {
    const n = U.ri(r, 0, 3);
    for (let i = 0; i < n; i++) {
      for (let t = 0; t < 12; t++) {
        const side = U.ri(r, 0, 3);
        const x = side === 0 ? room.x : side === 1 ? room.x + room.w - 1 : U.ri(r, room.x, room.x + room.w - 1);
        const y = side === 2 ? room.y : side === 3 ? room.y + room.h - 1 : U.ri(r, room.y, room.y + room.h - 1);
        if (taken.has(key(x, y))) continue;
        // never block a doorway: need floor on both sides along the wall
        let open = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isF(x + dx, y + dy)) open++;
        if (open < 2 || open > 3) continue;
        m.ents.push({ type: 'pot', x, y, kind: U.pick(pots, r) }); taken.add(key(x, y)); break;
      }
    }
  }
  // theme props (non-blocking decoration)
  const themeProps = [['roots2', 'barrel'], ['flask', 'flask2', 'pod'], ['barrel2', 'shelf'], ['roots', 'roots2', 'pod']][dg.theme];
  for (const room of m.rooms) {
    if (r() < 0.55) {
      const x = U.ri(r, room.x, room.x + room.w - 1), y = room.y;
      if (!taken.has(key(x, y))) { m.ents.push({ type: 'decor', x, y, kind: U.pick(themeProps, r) }); taken.add(key(x, y)); }
    }
  }
  // braziers in big rooms
  for (const room of m.rooms) if (room.w * room.h >= 36 && r() < 0.5) {
    const x = room.x + 1, y = room.y + room.h - 2;
    if (!taken.has(key(x, y))) { m.ents.push({ type: 'brazier', x, y }); taken.add(key(x, y)); }
  }
  decorate(m, r);
}

function decorate(m, r) {
  for (let i = 0; i < m.tiles.length; i++) {
    if (m.tiles[i] === 1) m.decor[i] = r() < 0.08 ? U.ri(r, 1, 3) : 0;
    else m.decor[i] = U.ri(r, 0, 3);
  }
}

function genBossFloor(dg, floor, r) {
  const m = blankMap();
  // arena at top, start room at bottom, corridor between
  const aw = 17, ah = 11, ax = Math.floor((m.w - aw) / 2), ay = 3;
  const sw = 7, sh = 5, sx = Math.floor((m.w - sw) / 2), sy = m.h - sh - 3;
  carveRect(m, ax, ay, aw, ah);
  carveRect(m, sx, sy, sw, sh);
  const cx = Math.floor(m.w / 2);
  carveCorridor(m, cx, ay + ah, cx, sy, r);
  carveCorridor(m, cx - 1, ay + ah, cx - 1, sy, r);
  // pillars in arena
  for (const [px, py] of [[ax + 3, ay + 3], [ax + aw - 4, ay + 3], [ax + 3, ay + ah - 3], [ax + aw - 4, ay + ah - 3]]) m.tiles[px + py * m.w] = 0;
  m.rooms.push({ x: sx, y: sy, w: sw, h: sh, cx: sx + 3, cy: sy + 2 }, { x: ax, y: ay, w: aw, h: ah, cx, cy: ay + 5 });
  m.start = { x: cx, y: sy + 3 };
  m.boss = true;
  const pack = [dg.boss].concat(dg.minions);
  m.ents.push({ type: 'monster', x: cx, y: ay + 5, pack, boss: true, wait: 0 });
  m.ents.push({ type: 'item', x: sx + 1, y: sy + 1, item: 'potion' });
  m.ents.push({ type: 'spring', x: sx + sw - 2, y: sy + 1, used: false });
  for (const [bx, by] of [[ax + 1, ay + 1], [ax + aw - 2, ay + 1], [ax + 1, ay + ah - 2], [ax + aw - 2, ay + ah - 2]]) m.ents.push({ type: 'brazier', x: bx, y: by });
  return m;
}
