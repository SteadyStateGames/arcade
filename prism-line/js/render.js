// World drawing. Art direction (see DESIGN.md): a two-ink riso print.
// Walls are ink plate with a halftone screen, the track is paper, orange and blue are the
// two spot inks, fluorescent pink is danger, yellow is coins. Flat fills, one outline weight,
// no glows or gradients. Motion only where it means something.
import { INK, TRACK_W, DOT_R, SAW_R, BEAT, WORLD_W } from './config.js';
import { sawPos, spinEnds, crushReach, shots, cannonTiming, pistonReach, laserState, sliderPos, pendulumBob, wiperEnds, PEND_R, doorGap } from './hazards.js';
import { railX } from './course.js';

// Wall plates: the ink the walls are printed in moves through a dark spectrum as a run goes on
// (a new plate every PLATE_EVERY encounters), like light through a prism.
export const PLATE_EVERY = 10;
export const PLATES = [
  { wall: '#202a45', dot: '#2b375a', bleed: '#34416a' }, // indigo
  { wall: '#143a3e', dot: '#1d4a4f', bleed: '#2a5b60' }, // teal
  { wall: '#1f3824', dot: '#294630', bleed: '#36573e' }, // green
  { wall: '#3a3418', dot: '#4a4222', bleed: '#5b522d' }, // olive
  { wall: '#46261a', dot: '#573224', bleed: '#6a3f2f' }, // rust
  { wall: '#431d29', dot: '#542735', bleed: '#683443' }, // oxblood
  { wall: '#33204a', dot: '#412b5c', bleed: '#51386e' }, // violet
];
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mixHex = (a, b, k) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
/** The plate for a run that has cleared `cleared` encounters, blending over `blend` (0..1). */
export function plateFor(cleared, blend = 1) {
  const i = Math.floor(cleared / PLATE_EVERY), a = PLATES[Math.max(0, i - 1) % PLATES.length], b = PLATES[i % PLATES.length];
  if (i === 0 || blend >= 1) return b;
  return { wall: mixHex(a.wall, b.wall, blend), dot: mixHex(a.dot, b.dot, blend), bleed: mixHex(a.bleed, b.bleed, blend) };
}

const halftones = new Map();
function screen(ctx, s, dpr, plate) {
  const key = `${s}|${dpr}|${plate.wall}|${plate.dot}`;
  if (halftones.has(key)) return halftones.get(key);
  if (halftones.size > 24) halftones.clear();
  const step = 5.5 * s, px = Math.max(2, Math.round(step * dpr)), c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); g.fillStyle = plate.wall; g.fillRect(0, 0, px, px);
  g.fillStyle = plate.dot; g.beginPath(); g.arc(px / 2, px / 2, px * .22, 0, 7); g.fill();
  const out = { p: ctx.createPattern(c, 'repeat'), step: px / dpr }; halftones.set(key, out); return out;
}

export function makeView(w, h, dpr, safeTop, safeBottom) {
  const s = Math.min(w / WORLD_W, h / 640), ox = (w - WORLD_W * s) / 2;
  return { w, h, dpr, s, ox, py: h * .74, safeTop, safeBottom };
}

export function drawWorld(ctx, v, run, fx, t, opts = {}) {
  const { s, ox, py } = v, cam = run.scroll + (fx.camKick || 0);
  const X = x => ox + x * s, Y = y => py - (y - cam) * s;
  const top = v.y0 ?? 0, lo = cam - (top + v.h - py) / s - 60, hi = cam + (py - top) / s + 60;
  const course = run.course, c = run.clock;

  // Ink plate with a halftone screen that scrolls with the world.
  const plate = fx.plate ?? PLATES[0], ht = screen(ctx, s, v.dpr, plate), pat = ht.p; ctx.save(); ctx.fillStyle = pat;
  pat.setTransform?.(new DOMMatrix().translate(v.x0 ?? 0, (cam * s) % ht.step).scale(1 / v.dpr));
  ctx.fillRect(v.x0 ?? 0, v.y0 ?? 0, v.w, v.h); ctx.restore();

  // Track: a slightly lighter bleed, then paper.
  const visible = course.strokes.filter(st => !(opts.shapeOnly && (st.link || st.stub))).filter(st => { let a = 1e9, b = -1e9; for (const p of st.pts) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } return b > lo - TRACK_W && a < hi + TRACK_W; });
  const trace = st => { ctx.beginPath(); st.pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))); };
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = plate.bleed; ctx.lineWidth = (TRACK_W + 7) * s; for (const st of visible) { trace(st); ctx.stroke(); }
  ctx.strokeStyle = INK.paper; ctx.lineWidth = TRACK_W * s; for (const st of visible) { trace(st); ctx.stroke(); }

  // Blue zones: a blue wash over the part of a rail you must ride with your finger off.
  ctx.lineCap = 'round';
  for (const r of course.rails) {
    const z = r.zone; if (!z || z.fy1 < lo || z.fy0 > hi) continue;
    ctx.strokeStyle = '#c4d9ee'; ctx.lineWidth = (TRACK_W - 12) * s;
    ctx.beginPath(); ctx.moveTo(X(railX(r, z.fy0)), Y(z.fy0)); ctx.lineTo(X(railX(r, z.fy1)), Y(z.fy1)); ctx.stroke();
  }
  // Rails: dotted blue guides; the dots you are riding turn solid ink.
  for (const r of course.rails) {
    if (r.by < lo || r.ay > hi) continue;
    const len = Math.hypot(r.bx - r.ax, r.by - r.ay), ux = (r.bx - r.ax) / len, uy = (r.by - r.ay) / len, on = run.riding === r;
    for (let d = 10, i = 0; d < len - 6; d += 17, i++) {
      const x = X(r.ax + ux * d), y = Y(r.ay + uy * d);
      if (i % 4 === 3) { // chevron, pointing the way the rail carries you
        const nx = -uy, ny = ux, b = 7 * s, w = 7 * s;
        ctx.beginPath(); ctx.moveTo(x - ux * b + nx * w, y + uy * b - ny * w); ctx.lineTo(x + ux * 3 * s, y - uy * 3 * s); ctx.lineTo(x - ux * b - nx * w, y + uy * b + ny * w);
        ctx.strokeStyle = on ? INK.ink : INK.blue; ctx.lineWidth = 3.5 * s; ctx.stroke();
      } else { ctx.fillStyle = on ? INK.ink : INK.blue; ctx.beginPath(); ctx.arc(x, y, 3.2 * s, 0, 7); ctx.fill(); }
    }
  }

  for (const h of course.hazards) {
    const hy = h.wy ?? h.wa?.[1] ?? h.wat?.[1];
    if (hy < lo - 80 || hy > hi + 80) continue;
    if (h.t === 'gate') drawGate(ctx, h, X, Y, s, run.held);
    else if (h.t === 'saw') drawSaw(ctx, h, X, Y, s, c, t);
    else if (h.t === 'spin') drawSpin(ctx, h, X, Y, s, c);
    else if (h.t === 'crush') drawCrush(ctx, h, X, Y, s, c);
    else if (h.t === 'cannon') drawCannon(ctx, h, X, Y, s, c);
    else if (h.t === 'block') drawBlock(ctx, h, X, Y, s, pat, null, plate);
    else if (h.t === 'piston') drawPiston(ctx, h, X, Y, s, c);
    else if (h.t === 'laser') drawLaser(ctx, h, X, Y, s, c);
    else if (h.t === 'slider') { const [x, y] = sliderPos(h, c); drawBlock(ctx, { wx: x, wy: y, w: h.w, h: h.h }, X, Y, s, pat, h, plate); }
    else if (h.t === 'pendulum') drawPendulum(ctx, h, X, Y, s, c);
    else if (h.t === 'wiper') drawWiper(ctx, h, X, Y, s, c);
    else if (h.t === 'dart') drawDart(ctx, h, X, Y, s, run, t);
    else if (h.t === 'doorway') drawDoorway(ctx, h, X, Y, s, c, pat, plate);
  }

  // Coins: stamped with a star, spinning on their axis. Pairs are tied by a thread.
  for (const coin of course.coins) {
    if (!coin.mate || coin.x > coin.mate.x || coin.y < lo || coin.y > hi) continue;
    const done = run.collected.has(coin) || run.collected.has(coin.mate);
    ctx.strokeStyle = INK.yellowDeep; ctx.lineWidth = 2.5 * s; ctx.setLineDash([3 * s, 6 * s]); ctx.globalAlpha = done ? .35 : 1;
    ctx.beginPath(); ctx.moveTo(X(coin.x), Y(coin.y)); ctx.lineTo(X(coin.mate.x), Y(coin.y)); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  for (const coin of course.coins) {
    if (run.collected.has(coin) || coin.y < lo || coin.y > hi) continue;
    if (coin.big) drawCoin(ctx, X(coin.x), Y(coin.y), 21 * s, t * 1.8, true);
    else drawCoin(ctx, X(coin.x), Y(coin.y), 11 * s, t * 2.6 + coin.y * .013, true);
  }

  if (!opts.noPlayer) drawPlayer(ctx, run, fx, X, Y, s, t);
}

function drawGate(ctx, h, X, Y, s, held) {
  const open = (h.c === 'o') === held, col = h.c === 'o' ? INK.orange : INK.blue, y = Y(h.wy);
  for (const [a, b] of h.spans) {
    const x0 = X(a), x1 = X(b);
    ctx.lineCap = 'butt';
    if (open) { ctx.setLineDash([7 * s, 6 * s]); ctx.strokeStyle = col; ctx.lineWidth = 4 * s; }
    else { ctx.setLineDash([]); ctx.strokeStyle = col; ctx.lineWidth = 9 * s; }
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = INK.ink;
    for (const x of [x0, x1]) { ctx.fillRect(x - 5 * s, y - 12 * s, 10 * s, 24 * s); }
    ctx.fillStyle = col; for (const x of [x0, x1]) ctx.fillRect(x - 2 * s, y - 7 * s, 4 * s, 14 * s);
  }
}

function drawSaw(ctx, h, X, Y, s, c, t) {
  // Slot the blade runs in, cut into the paper.
  if (h.wa[0] !== h.wb[0] || h.wa[1] !== h.wb[1]) {
    ctx.strokeStyle = INK.paperShade; ctx.lineWidth = 10 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(h.wa[0]), Y(h.wa[1])); ctx.lineTo(X(h.wb[0]), Y(h.wb[1])); ctx.stroke();
  }
  const [x, y] = sawPos(h, c), cx = X(x), cy = Y(y), R = (h.r ?? SAW_R) * s, r = R * .74, spin = t * (h.r > 30 ? 6 : 11), n = h.r > 30 ? 15 : 9;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = spin + i * Math.PI * 2 / n, a2 = a0 + Math.PI * 2 / n;
    ctx.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    ctx.lineTo(cx + Math.cos(a0 + .35 * (a2 - a0)) * (r + 1.5 * s), cy + Math.sin(a0 + .35 * (a2 - a0)) * (r + 1.5 * s));
    ctx.lineTo(cx + Math.cos(a2 - .06) * R, cy + Math.sin(a2 - .06) * R);
  }
  ctx.closePath(); ctx.fillStyle = INK.pink; ctx.fill(); ctx.strokeStyle = INK.ink; ctx.lineWidth = 2.5 * s; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(cx, cy, R * .42, 0, 7); ctx.fill();
  ctx.fillStyle = INK.pink; for (let i = 0; i < 3; i++) { const a = spin + i * 2.094; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * .24, cy + Math.sin(a) * R * .24, R * .08, 0, 7); ctx.fill(); }
}

function drawSpin(ctx, h, X, Y, s, c) {
  const e = spinEnds(h, c);
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK.ink; ctx.lineWidth = 15 * s; ctx.beginPath(); ctx.moveTo(X(e[0]), Y(e[1])); ctx.lineTo(X(e[2]), Y(e[3])); ctx.stroke();
  ctx.strokeStyle = INK.pink; ctx.lineWidth = 10 * s; ctx.stroke();
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(X(h.wat[0]), Y(h.wat[1]), 9 * s, 0, 7); ctx.fill();
  ctx.fillStyle = INK.paper; ctx.beginPath(); ctx.arc(X(h.wat[0]), Y(h.wat[1]), 3 * s, 0, 7); ctx.fill();
}

function drawCrush(ctx, h, X, Y, s, c) {
  const y = Y(h.wy), half = 18 * s;
  for (const sp of h.spans) {
    const reach = crushReach(h, sp, c);
    for (const side of [-1, 1]) {
      const wall = side < 0 ? sp[0] - 14 : sp[1] + 14, tip = side < 0 ? sp[0] + reach : sp[1] - reach;
      const a = X(Math.min(wall, tip)), b = X(Math.max(wall, tip));
      ctx.fillStyle = INK.ink; ctx.fillRect(a, y - half, b - a, half * 2);
      // Pink teeth on the closing edge.
      const edge = X(tip); ctx.fillStyle = INK.pink; ctx.beginPath();
      for (let k = 0; k <= 4; k++) { const yy = y - half + k * half / 2; ctx.lineTo(edge - side * (k % 2 ? 7 : 0) * s, yy); }
      ctx.lineTo(edge + side * 4 * s, y + half); ctx.lineTo(edge + side * 4 * s, y - half); ctx.closePath(); ctx.fill();
    }
  }
}

function drawCannon(ctx, h, X, Y, s, c) {
  const col = h.c === 'o' ? INK.orange : INK.blue, y = Y(h.wy), d = h.dir, wall = X(h.wall);
  const { since, charge } = cannonTiming(h, c);
  const kick = since < .45 ? Math.sin(Math.min(1, since / .45) * Math.PI) * (1 - since / .45) * 9 * s : 0;
  const squeeze = charge * 4 * s;
  // Housing, sunk into the wall.
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.roundRect(wall - d * (30 * s) - 16 * s, y - 22 * s, 32 * s, 44 * s, 6 * s); ctx.fill();
  // Barrel: pulls back while charging, kicks on the shot.
  const base = wall - d * (6 * s + squeeze + kick), len = 26 * s;
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.roundRect(Math.min(base, base + d * len), y - 9 * s, len, 18 * s, 4 * s); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(Math.min(base, base + d * (len - 3 * s)) + (d > 0 ? 0 : 3 * s), y - 5.5 * s, len - 3 * s, 11 * s, 3 * s); ctx.fill();
  const muzzle = base + d * len;
  if (charge > 0) { ctx.strokeStyle = col; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.arc(muzzle + d * 4 * s, y, (4 + 10 * (1 - charge)) * s, 0, 7); ctx.globalAlpha = charge; ctx.stroke(); ctx.globalAlpha = 1; }
  if (since < .14) { // muzzle flash: a short paper burst
    const k = since / .14; ctx.strokeStyle = INK.paper; ctx.lineWidth = 3 * s * (1 - k); ctx.lineCap = 'round';
    for (const a of [-.7, 0, .7]) { ctx.beginPath(); ctx.moveTo(muzzle + d * (6 + 6 * k) * s * Math.cos(a), y + (6 + 6 * k) * s * Math.sin(a)); ctx.lineTo(muzzle + d * (14 + 10 * k) * s * Math.cos(a), y + (14 + 10 * k) * s * Math.sin(a)); ctx.stroke(); }
  }
  for (const shot of shots(h, c)) {
    const x = X(shot.x);
    for (let k = 1; k <= 3; k++) { ctx.fillStyle = col; ctx.globalAlpha = .45 - k * .12; ctx.beginPath(); ctx.arc(x - d * k * 10 * s, y, (8 - k * 1.6) * s, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, 12 * s, 8 * s, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = INK.ink; ctx.lineWidth = 2.5 * s; ctx.stroke();
  }
}

/** A solid block: a piece of the wall plate standing in the track, with the same bleed edge. */
function drawBlock(ctx, h, X, Y, s, pat, slider, plate) {
  const x = X(h.wx - h.w / 2), y = Y(h.wy + h.h / 2), w = h.w * s, hh = h.h * s;
  if (slider) { // the groove it slides in
    ctx.strokeStyle = INK.paperShade; ctx.lineWidth = 10 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(slider.wa[0]), Y(slider.wa[1])); ctx.lineTo(X(slider.wb[0]), Y(slider.wb[1])); ctx.stroke();
  }
  ctx.fillStyle = plate.bleed; ctx.beginPath(); ctx.roundRect(x - 3.5 * s, y - 3.5 * s, w + 7 * s, hh + 7 * s, 9 * s); ctx.fill();
  ctx.fillStyle = pat; ctx.beginPath(); ctx.roundRect(x, y, w, hh, 6 * s); ctx.fill();
  if (slider) { ctx.fillStyle = INK.pink; ctx.fillRect(x + 6 * s, y + hh / 2 - 2 * s, w - 12 * s, 4 * s); }
}

/** Doorway: halftone wall plates either side of an opening, with pink edges at the opening. */
function drawDoorway(ctx, h, X, Y, s, c, pat, plate) {
  const g = doorGap(h, c), y = Y(h.wy + h.thick / 2), th = h.thick * s;
  for (const [a, b] of h.spans) for (const [x0, x1] of [[a - 20, g - h.gapW / 2], [g + h.gapW / 2, b + 20]]) {
    if (x1 <= x0) continue;
    ctx.fillStyle = plate.bleed; ctx.fillRect(X(x0), y - 3.5 * s, (x1 - x0) * s, th + 7 * s);
    ctx.fillStyle = pat; ctx.fillRect(X(x0), y, (x1 - x0) * s, th);
  }
  ctx.fillStyle = INK.pink; for (const x of [g - h.gapW / 2, g + h.gapW / 2]) ctx.fillRect(X(x) - 3 * s, y - 3.5 * s, 6 * s, th + 7 * s);
}

function drawPiston(ctx, h, X, Y, s, c) {
  const y = Y(h.wy), half = 18 * s, reach = pistonReach(h, c), d = h.side === 'L' ? 1 : -1;
  const wall = h.side === 'L' ? h.span[0] - 16 : h.span[1] + 16, tip = h.side === 'L' ? h.span[0] + reach : h.span[1] - reach;
  // Rod, then the ram head with a pink face.
  ctx.fillStyle = INK.ink; ctx.fillRect(X(Math.min(wall, tip)), y - 6 * s, Math.abs(X(tip) - X(wall)), 12 * s);
  const hx = X(tip) - (d > 0 ? 16 * s : 0); ctx.fillRect(hx, y - half, 16 * s, half * 2);
  ctx.fillStyle = INK.pink; ctx.fillRect(d > 0 ? X(tip) - 4 * s : X(tip), y - half, 4 * s, half * 2);
}

function drawLaser(ctx, h, X, Y, s, c) {
  const { lit, charge } = laserState(h, c), y = Y(h.wy);
  for (const [a, b] of h.spans) {
    const segs = h.wgap === null || h.wgap < a || h.wgap > b ? [[a, b]] : [[a, h.wgap - h.gapW / 2], [h.wgap + h.gapW / 2, b]];
    // Emitters at both ends of each span, and at the opening.
    ctx.fillStyle = INK.ink; for (const x of [a, b]) ctx.fillRect(X(x) - 5 * s, y - 12 * s, 10 * s, 24 * s);
    for (const [x0, x1] of segs) {
      if (x1 <= x0) continue;
      ctx.lineCap = 'butt';
      if (lit) { ctx.strokeStyle = INK.pink; ctx.lineWidth = 10 * s; ctx.setLineDash([]); }
      else if (charge > 0) { ctx.strokeStyle = INK.pink; ctx.lineWidth = (2 + 4 * charge) * s; ctx.setLineDash([]); ctx.globalAlpha = Math.floor(charge * 9) % 2 ? .95 : .4; }
      else { ctx.strokeStyle = INK.pink; ctx.lineWidth = 1.5 * s; ctx.setLineDash([]); ctx.globalAlpha = .22; }
      ctx.beginPath(); ctx.moveTo(X(x0), y); ctx.lineTo(X(x1), y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (lit) { ctx.strokeStyle = INK.paper; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.moveTo(X(x0), y); ctx.lineTo(X(x1), y); ctx.stroke(); }
    }
    if (h.wgap !== null && h.wgap > a && h.wgap < b) { // brackets marking the opening
      ctx.fillStyle = INK.ink; for (const x of [h.wgap - h.gapW / 2, h.wgap + h.gapW / 2]) ctx.fillRect(X(x) - 3 * s, y - 9 * s, 6 * s, 18 * s);
    }
  }
}

function drawPendulum(ctx, h, X, Y, s, c) {
  const [bx, by] = pendulumBob(h, c), px = X(h.wat[0]), py = Y(h.wat[1]);
  ctx.strokeStyle = INK.ink; ctx.lineWidth = 4 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(X(bx), Y(by)); ctx.stroke();
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(px, py, 8 * s, 0, 7); ctx.fill();
  ctx.fillStyle = INK.pink; ctx.beginPath(); ctx.arc(X(bx), Y(by), PEND_R * s, 0, 7); ctx.fill();
  ctx.strokeStyle = INK.ink; ctx.lineWidth = 3 * s; ctx.stroke();
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(X(bx), Y(by), PEND_R * .38 * s, 0, 7); ctx.fill();
}

function drawWiper(ctx, h, X, Y, s, c) {
  const e = wiperEnds(h, c);
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK.ink; ctx.lineWidth = 15 * s; ctx.beginPath(); ctx.moveTo(X(e[0]), Y(e[1])); ctx.lineTo(X(e[2]), Y(e[3])); ctx.stroke();
  ctx.strokeStyle = INK.pink; ctx.lineWidth = 10 * s; ctx.stroke();
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(X(e[0]), Y(e[1]), 11 * s, 0, 7); ctx.fill();
}

/** Dart: a dart in an ink mount. While it aims, a dashed pink line follows you; when it locks,
 *  the line turns solid and blinks, with a ring where it will cross your height; then it fires. */
function drawDart(ctx, h, X, Y, s, run, t) {
  const d = run.darts?.get(h), hx = X(d && d.phase !== 'idle' ? d.col : h.wx), hy = Y(h.wy), py = Y(run.y);
  if (d && (d.phase === 'aim' || d.phase === 'lock')) {
    const lock = d.phase === 'lock', on = !lock || Math.floor(t * 14) % 2 === 0;
    ctx.strokeStyle = INK.pink; ctx.lineCap = 'butt';
    if (lock) { ctx.lineWidth = 6 * s; ctx.globalAlpha = on ? 1 : .45; ctx.setLineDash([]); }
    else { ctx.lineWidth = 2.5 * s; ctx.globalAlpha = .55; ctx.setLineDash([]); }
    ctx.beginPath(); ctx.moveTo(hx, hy + 14 * s); ctx.lineTo(hx, py + 70 * s); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (lock) { ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.arc(hx, py, 18 * s, 0, 7); ctx.stroke(); }
  }
  if (d?.phase === 'done') return;
  // Mount, drawn where the dart sits (it slides along the mount to follow your column).
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.roundRect(X(h.wx) - 36 * s, hy - 13 * s, 72 * s, 12 * s, 5 * s); ctx.fill();
  const dy = d && d.phase === 'fly' ? Y(d.y) : hy;
  if (d?.phase === 'fly') { ctx.fillStyle = INK.pink; ctx.globalAlpha = .45; ctx.fillRect(hx - 3 * s, dy - 70 * s, 6 * s, 62 * s); ctx.globalAlpha = 1; }
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.moveTo(hx, dy + 26 * s); ctx.lineTo(hx - 13 * s, dy - 8 * s); ctx.lineTo(hx + 13 * s, dy - 8 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK.pink; ctx.beginPath(); ctx.moveTo(hx, dy + 17 * s); ctx.lineTo(hx - 7 * s, dy - 4 * s); ctx.lineTo(hx + 7 * s, dy - 4 * s); ctx.closePath(); ctx.fill();
}

export function drawCoin(ctx, x, y, r, phase, stamp = true) {
  const turn = Math.cos(phase), w = Math.max(.09, Math.abs(turn)), edge = r * .22 * Math.sqrt(1 - w * w);
  ctx.fillStyle = INK.yellowDeep; ctx.beginPath(); ctx.ellipse(x + (turn > 0 ? edge : -edge), y, r * w, r, 0, 0, 7); ctx.fill();
  ctx.fillStyle = INK.yellow; ctx.beginPath(); ctx.ellipse(x, y, r * w, r, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = INK.yellowDeep; ctx.lineWidth = Math.max(1, r * .14); ctx.beginPath(); ctx.ellipse(x, y, r * w * .72, r * .72, 0, 0, 7); ctx.stroke();
  if (stamp && w > .3) { // a four-point sparkle, the light through a prism
    const k = r * .5; ctx.fillStyle = INK.yellowDeep; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? k * .3 : k; ctx.lineTo(x + Math.cos(a) * rr * w, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
}

function drawPlayer(ctx, run, fx, X, Y, s, t) {
  const col = run.held ? INK.orange : INK.blue;
  // Halftone trail.
  fx.trail.forEach((p, i) => { const k = 1 - i / fx.trail.length; ctx.fillStyle = p.c; ctx.globalAlpha = .5 * k; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), DOT_R * s * .55 * k, 0, 7); ctx.fill(); });
  ctx.globalAlpha = 1;
  if (run.dead) return;
  const x = X(run.x), y = Y(run.y), r = DOT_R * s, sq = fx.squash ?? 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(1 + sq, 1 - sq * .6);
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.arc(0, 0, r + 3 * s, 0, 7); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.fillStyle = INK.paper; ctx.beginPath(); ctx.arc(-r * .3, -r * .32, r * .22, 0, 7); ctx.fill();
  ctx.restore();
}

/** Ink splat where the dot died: a lobed blob plus droplets, in the dot's colour. */
export function drawSplat(ctx, v, run, fx) {
  const sp = fx.splat; if (!sp) return;
  const { s, ox, py } = v, cam = run.scroll, x = ox + sp.x * s, y = py - (sp.y - cam) * s, k = Math.min(1, sp.age / .16);
  ctx.fillStyle = sp.c;
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, rr = (16 + sp.lobes[i % sp.lobes.length] * 14) * s * k; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.fill();
  for (const d of sp.drops) { const dk = Math.min(1, sp.age / .3); ctx.beginPath(); ctx.arc(x + d.x * s * dk, y + d.y * s * dk, d.r * s, 0, 7); ctx.fill(); }
}
