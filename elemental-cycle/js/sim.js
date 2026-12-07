// Battle rules. Deterministic, no rendering: the view and the tests both drive it.
import { W, H, RIVER, BRIDGES, BRIDGE_HALF, ELEMENTS, FORMS, CARDS, BUILDINGS, MANA, MATCH, DEPLOY_DELAY, elementMult } from './data.js';

const MID = (RIVER[0] + RIVER[1]) / 2;
const sideOfY = y => (y < MID ? 0 : 1);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const gap = (a, b) => dist(a, b) - a.r - b.r;

export function createBattle({ hands } = {}) {
  const s = {
    t: 0, time: MATCH.time, overtime: false, over: false, winner: -1,
    units: [], shots: [], events: [], nextId: 1,
    mana: [MANA.start, MANA.start], crowns: [0, 0],
    // which form each element slot shows next, per side
    rings: hands ? hands.map(h => [...h]) : [[1, 2, 0], [1, 2, 0]],
    manaRate: [1, 1],
    buildings: [],
  };
  for (const side of [0, 1]) for (const b of BUILDINGS)
    s.buildings.push({ id: s.nextId++, side, building: true, key: b.key, x: b.x, y: side ? H - b.y : b.y, r: b.r,
      hp: b.hp, max: b.hp, dmg: b.dmg, rate: b.rate, range: b.range, shotSpeed: b.shot, cool: 0.5,
      active: b.key !== 'keep', el: null, target: null });
  return s;
}

export const hand = (s, side) => ELEMENTS.map((el, i) => CARDS[`${el}-${FORMS[s.rings[side][i]]}`]);
export const nextHand = (s, side) => ELEMENTS.map((el, i) => CARDS[`${el}-${FORMS[(s.rings[side][i] + 1) % 3]}`]);

// Where a side may drop units: its own half, plus the enemy half of a lane whose tower has fallen.
export function canDeploy(s, side, x, y) {
  if (x < 0.5 || x > W - 0.5 || y < 0.5 || y > H - 0.5) return false;
  const own = side === 0 ? y <= RIVER[0] - 0.4 : y >= RIVER[1] + 0.4;
  if (own) return true;
  const lane = x < W / 2 ? 'left' : 'right';
  const fallen = !s.buildings.find(b => b.side !== side && b.key === lane && b.hp > 0);
  if (!fallen) return false;
  return side === 0 ? y >= RIVER[1] + 0.4 && y <= H - 10 : y <= RIVER[0] - 0.4 && y >= 10;
}

export function play(s, side, slot, x, y) {
  if (s.over) return false;
  const card = hand(s, side)[slot];
  if (!card || s.mana[side] < card.cost || !canDeploy(s, side, x, y)) return false;
  s.mana[side] -= card.cost;
  s.rings[side][slot] = (s.rings[side][slot] + 1) % 3;
  spawn(s, side, card.id, x, y);
  s.events.push({ type: 'play', side, card: card.id, x, y });
  return true;
}

export function spawn(s, side, id, x, y) {
  const card = CARDS[id];
  const spots = card.count === 1 ? [[0, 0]] : [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.45], [0.55, 0.45]];
  for (const [dx, dy] of spots) {
    const u = { id: s.nextId++, side, card: card.id, el: card.el, form: card.form,
      x: Math.min(W - 0.4, Math.max(0.4, x + dx)), y: y + (side ? -dy : dy), r: card.r,
      hp: card.hp, max: card.hp, dmg: card.dmg, rate: card.rate, range: card.range, speed: card.speed, sight: card.sight,
      splash: card.splash || 0, shotSpeed: card.shot || 0, hitDelay: card.hitDelay,
      deploy: DEPLOY_DELAY, cool: 0.2, target: null, retarget: 0, swing: -1, face: side ? Math.PI : 0, moving: false };
    s.units.push(u);
    s.events.push({ type: 'spawn', unit: u });
  }
}

const enemiesOf = (s, side) => [...s.units.filter(u => u.side !== side && u.hp > 0), ...s.buildings.filter(b => b.side !== side && b.hp > 0)];

function pickTarget(s, u) {
  let best = null, bd = Infinity;
  for (const e of s.units) {
    if (e.side === u.side || e.hp <= 0) continue;
    const d = gap(u, e);
    if (d <= u.sight && d < bd) { bd = d; best = e; }
  }
  if (best) return best;
  // no unit in sight: march on the nearest standing building, by lane
  for (const b of s.buildings) {
    if (b.side === u.side || b.hp <= 0) continue;
    const d = dist(u, b) + (b.key === 'keep' ? 6 : 0);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function damage(s, from, target, amount) {
  if (target.hp <= 0) return;
  const mult = elementMult(from.el, target.el);
  const dealt = Math.round(amount * mult);
  target.hp -= dealt;
  if (target.building && target.key === 'keep') target.active = true;
  s.events.push({ type: 'hit', target, amount: dealt, mult, el: from.el, side: from.side });
  if (target.hp <= 0) {
    target.hp = 0;
    if (target.building) {
      s.events.push({ type: 'fall', building: target });
      const enemy = 1 - target.side;
      s.crowns[enemy] += target.key === 'keep' ? 3 : 1;
      if (target.key === 'keep') s.crowns[enemy] = 3;
      for (const b of s.buildings) if (b.side === target.side && b.key === 'keep') b.active = true;
      if (target.key === 'keep') end(s, enemy);
      else if (s.overtime) end(s, enemy);
    } else s.events.push({ type: 'die', unit: target });
  }
}

function end(s, winner) {
  if (s.over) return;
  s.over = true; s.winner = winner;
  s.events.push({ type: 'end', winner });
}

function strike(s, a, t) {
  if (a.shotSpeed) {
    s.shots.push({ x: a.x, y: a.y, target: t, tx: t.x, ty: t.y, speed: a.shotSpeed, dmg: a.dmg, el: a.el, side: a.side,
      splash: a.splash || 0, from: a.building ? 'building' : a.form });
    s.events.push({ type: 'shoot', from: a, target: t });
  } else damage(s, a, t, a.dmg);
}

// Lane walking: cross the river only on a bridge.
function waypoint(u, tx, ty) {
  const need = sideOfY(u.y) !== sideOfY(ty);
  const inBand = u.y > RIVER[0] - 0.05 && u.y < RIVER[1] + 0.05;
  if (!need && !inBand) return [tx, ty];
  const bx = Math.abs(u.x - BRIDGES[0]) < Math.abs(u.x - BRIDGES[1]) ? BRIDGES[0] : BRIDGES[1];
  const goingUp = ty > u.y;
  const near = goingUp ? RIVER[0] - 0.2 : RIVER[1] + 0.2, far = goingUp ? RIVER[1] + 0.3 : RIVER[0] - 0.3;
  if (!need) return [tx, ty];
  if (inBand && Math.abs(u.x - bx) < BRIDGE_HALF) return [bx, far];
  if (Math.hypot(u.x - bx, u.y - near) < 0.35) return [bx, far];
  return [bx, near];
}

export function step(s, dt) {
  if (s.over) return;
  s.t += dt;
  s.time -= dt; if (!s.buildings.length) s.time = 999;
  const double = !s.overtime && s.time <= MATCH.double || s.overtime;
  for (const i of [0, 1]) s.mana[i] = Math.min(MANA.max, s.mana[i] + dt / MANA.per * (double ? 2 : 1) * s.manaRate[i]);
  if (s.time <= 0) {
    if (!s.overtime && s.crowns[0] === s.crowns[1]) { s.overtime = true; s.time = MATCH.overtime; s.events.push({ type: 'overtime' }); }
    else if (s.crowns[0] !== s.crowns[1]) return end(s, s.crowns[0] > s.crowns[1] ? 0 : 1);
    else {
      // still tied after overtime: the side whose buildings took less damage wins
      const lost = side => s.buildings.filter(b => b.side === side).reduce((n, b) => n + (b.max - b.hp) / b.max, 0);
      const a = lost(0), b = lost(1);
      return end(s, Math.abs(a - b) < 0.01 ? -1 : a < b ? 0 : 1);
    }
  }

  // units
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if (u.deploy > 0) { u.deploy -= dt; continue; }
    u.cool -= dt; u.retarget -= dt;
    if (u.swing >= 0) {
      u.swing -= dt;
      if (u.swing < 0) { if (u.target && u.target.hp > 0 && gap(u, u.target) <= u.range + 0.6) strike(s, u, u.target); }
      u.moving = false; continue;
    }
    const locked = u.target && u.target.hp > 0 && gap(u, u.target) <= u.range + 0.25;
    if (!locked && u.retarget <= 0) { u.target = pickTarget(s, u); u.retarget = 0.25; }
    const t = u.target;
    if (!t || t.hp <= 0) { u.target = null; u.retarget = 0; u.moving = false; continue; }
    if (gap(u, t) <= u.range) {
      u.moving = false;
      u.face = Math.atan2(t.x - u.x, t.y - u.y);
      if (u.cool <= 0) { u.cool = u.rate; u.swing = u.hitDelay; s.events.push({ type: 'swing', unit: u }); }
    } else {
      const [wx, wy] = waypoint(u, t.x, t.y);
      const dx = wx - u.x, dy = wy - u.y, d = Math.hypot(dx, dy) || 1;
      const v = Math.min(d, u.speed * dt);
      u.x += dx / d * v; u.y += dy / d * v;
      u.face = Math.atan2(dx, dy); u.moving = true;
    }
  }
  // keep bodies apart, out of buildings and out of the water
  const live = s.units.filter(u => u.hp > 0);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
    if (d < m && d > 1e-6) {
      const push = (m - d) / 2, ma = a.r * a.r, mb = b.r * b.r, wa = mb / (ma + mb), wb = ma / (ma + mb);
      a.x -= dx / d * push * wa * 2; a.y -= dy / d * push * wa * 2; b.x += dx / d * push * wb * 2; b.y += dy / d * push * wb * 2;
    } else if (d <= 1e-6) { a.x -= 0.01; b.x += 0.01; }
  }
  for (const u of live) {
    for (const b of s.buildings) {
      if (b.hp <= 0) continue;
      const dx = u.x - b.x, dy = u.y - b.y, d = Math.hypot(dx, dy) || 1e-6, m = u.r + b.r;
      if (d < m) { u.x = b.x + dx / d * m; u.y = b.y + dy / d * m; }
    }
    if (u.y > RIVER[0] && u.y < RIVER[1]) {
      const bx = Math.abs(u.x - BRIDGES[0]) < Math.abs(u.x - BRIDGES[1]) ? BRIDGES[0] : BRIDGES[1];
      if (Math.abs(u.x - bx) > BRIDGE_HALF - 0.1) {
        if (Math.abs(u.x - bx) < BRIDGE_HALF + 0.6) u.x = bx + Math.sign(u.x - bx) * (BRIDGE_HALF - 0.1);
        else u.y = u.y < MID ? RIVER[0] : RIVER[1];
      }
    }
    u.x = Math.min(W - u.r, Math.max(u.r, u.x)); u.y = Math.min(H - u.r, Math.max(u.r, u.y));
  }

  // buildings
  for (const b of s.buildings) {
    if (b.hp <= 0 || !b.active) continue;
    b.cool -= dt;
    if (!b.target || b.target.hp <= 0 || gap(b, b.target) > b.range) {
      b.target = null; let bd = Infinity;
      for (const u of s.units) if (u.side !== b.side && u.hp > 0) { const d = gap(b, u); if (d <= b.range && d < bd) { bd = d; b.target = u; } }
    }
    if (b.target && b.cool <= 0) { b.cool = b.rate; strike(s, b, b.target); }
  }

  // projectiles home on their target; splash lands on everything near the impact
  for (const p of s.shots) {
    if (p.target.hp > 0) { p.tx = p.target.x; p.ty = p.target.y; }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), v = p.speed * dt;
    if (d <= v) {
      p.done = true;
      if (p.splash) {
        s.events.push({ type: 'splash', x: p.tx, y: p.ty, r: p.splash, el: p.el, side: p.side });
        for (const e of enemiesOf(s, p.side)) if (Math.hypot(e.x - p.tx, e.y - p.ty) - e.r <= p.splash) damage(s, p, e, e.building ? p.dmg * 0.5 : p.dmg);
      } else damage(s, p, p.target, p.dmg);
    } else { p.x += dx / d * v; p.y += dy / d * v; }
  }
  s.shots = s.shots.filter(p => !p.done);
  s.units = s.units.filter(u => u.hp > 0);
}

export const DT = 1 / 30;
export function run(s, seconds, onTick) {
  for (let t = 0; t < seconds && !s.over; t += DT) { onTick?.(s); step(s, DT); s.events.length = 0; }
}
