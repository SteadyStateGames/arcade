// World drawing. Art direction (see DESIGN.md): a two-ink riso print.
// Walls are ink plate with a halftone screen, the track is paper, orange and blue are the
// two spot inks, fluorescent pink is danger, yellow is coins. Flat fills, one outline weight,
// no glows or gradients. Motion only where it means something.
import { INK, TRACK_W, DOT_R, SAW_R, BEAT, WORLD_W } from './config.js';
import { sawPos, spinEnds, crushReach, shots, cannonTiming } from './hazards.js';
import { railX } from './course.js';

let halftone = null;
function screen(ctx, s, dpr) {
  if (halftone && halftone.s === s && halftone.dpr === dpr) return halftone.p;
  const step = 5.5 * s, px = Math.round(step * dpr), c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); g.fillStyle = INK.wall; g.fillRect(0, 0, px, px);
  g.fillStyle = INK.wallDot; g.beginPath(); g.arc(px / 2, px / 2, px * .22, 0, 7); g.fill();
  halftone = { s, dpr, p: ctx.createPattern(c, 'repeat'), step: px / dpr }; return halftone.p;
}

export function makeView(w, h, dpr, safeTop, safeBottom) {
  const s = Math.min(w / WORLD_W, h / 640), ox = (w - WORLD_W * s) / 2;
  return { w, h, dpr, s, ox, py: h * .74, safeTop, safeBottom };
}

export function drawWorld(ctx, v, run, fx, t, opts = {}) {
  const { s, ox, py } = v, cam = run.scroll + (fx.camKick || 0);
  const X = x => ox + x * s, Y = y => py - (y - cam) * s;
  const lo = cam - (v.h - py) / s - 60, hi = cam + py / s + 60;
  const course = run.course, c = run.clock;

  // Ink plate with a halftone screen that scrolls with the world.
  const pat = screen(ctx, s, v.dpr); ctx.save(); ctx.fillStyle = pat;
  pat.setTransform?.(new DOMMatrix().translate(0, (cam * s) % halftone.step).scale(1 / v.dpr));
  ctx.fillRect(0, 0, v.w, v.h); ctx.restore();

  // Track: a slightly lighter bleed, then paper.
  const visible = course.strokes.filter(st => { let a = 1e9, b = -1e9; for (const p of st.pts) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } return b > lo - TRACK_W && a < hi + TRACK_W; });
  const trace = st => { ctx.beginPath(); st.pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))); };
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#34416a'; ctx.lineWidth = (TRACK_W + 7) * s; for (const st of visible) { trace(st); ctx.stroke(); }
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
    else if (h.t === 'block') drawBlock(ctx, h, X, Y, s, pat);
  }

  // Coins: stamped with their letter, spinning on their axis.
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const coin of course.coins) {
    if (run.collected.has(coin) || coin.y < lo || coin.y > hi) continue;
    if (coin.big) drawCoin(ctx, X(coin.x), Y(coin.y), 21 * s, t * 1.8, '10');
    else drawCoin(ctx, X(coin.x), Y(coin.y), 11 * s, t * 2.6 + coin.y * .013, coin.ch);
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
  const [x, y] = sawPos(h, c), cx = X(x), cy = Y(y), R = SAW_R * s, r = R * .74, spin = t * 11, n = 9;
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
function drawBlock(ctx, h, X, Y, s, pat) {
  const x = X(h.wx - h.w / 2), y = Y(h.wy + h.h / 2), w = h.w * s, hh = h.h * s;
  ctx.fillStyle = '#34416a'; ctx.beginPath(); ctx.roundRect(x - 3.5 * s, y - 3.5 * s, w + 7 * s, hh + 7 * s, 9 * s); ctx.fill();
  ctx.fillStyle = pat; ctx.beginPath(); ctx.roundRect(x, y, w, hh, 6 * s); ctx.fill();
}

export function drawCoin(ctx, x, y, r, phase, ch) {
  const turn = Math.cos(phase), w = Math.max(.09, Math.abs(turn)), edge = r * .22 * Math.sqrt(1 - w * w);
  ctx.fillStyle = INK.yellowDeep; ctx.beginPath(); ctx.ellipse(x + (turn > 0 ? edge : -edge), y, r * w, r, 0, 0, 7); ctx.fill();
  ctx.fillStyle = INK.yellow; ctx.beginPath(); ctx.ellipse(x, y, r * w, r, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = INK.yellowDeep; ctx.lineWidth = Math.max(1, r * .14); ctx.beginPath(); ctx.ellipse(x, y, r * w * .72, r * .72, 0, 0, 7); ctx.stroke();
  if (w > .35 && ch) {
    ctx.save(); ctx.translate(x, y); ctx.scale(w * (turn < 0 ? -1 : 1), 1); ctx.fillStyle = INK.yellowDeep;
    ctx.font = `${Math.round(r * 1.05)}px "Archivo Black", system-ui`; ctx.fillText(ch, 0, r * .06); ctx.restore();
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
