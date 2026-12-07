// Exact reachability, used to prove every rolled letter can be passed. Hazards run on the
// distance clock, so the state is just (x, held) at each height: sweep upward in small steps
// and keep every x the dot could occupy, with a human finger-speed limit and a safety margin
// on every hitbox. (This assumes the dot sits on the scroll line; dragging ahead or behind
// only adds options.)
import { railAt, railX } from './course.js';
import { hits } from './hazards.js';
import { BEAT, HIT_R, WORLD_W, RIDE_PULL } from './config.js';

export const B = 2, N = WORLD_W / B + 1, DY = 4;

export function startState(x) { const held = new Uint8Array(N); held[Math.round(x / B)] = 1; return { y: 0, held, free: new Uint8Array(N) }; }

/** Sweep letter li from the given state to the letter's end. Returns the rows for alive() / bots. */
export function sweep(course, li, start, speed, { finger = 900, margin = 5, shift = 0 } = {}) {
  const L = course.letters[li], hz = course.near(li), R = HIT_R + margin, reach = Math.ceil(finger * DY / speed / B);
  const ok = (x, y0, y1, isHeld) => {
    if (!course.inside(x, y1, R)) return false;
    const c = y1 / BEAT + shift;
    for (const h of hz) if (hits(h, x, y0, y1, c, isHeld, R) || (isHeld && h.t === 'zone' && (h.covers(x, y0) || h.covers(x, (y0 + y1) / 2) || h.covers(x, y1)))) return false;
    return true;
  };
  let { y, held, free } = start; const rows = []; let min = Infinity;
  while (y < L.end) {
    const y1 = y + DY, any = new Uint8Array(N);
    for (let i = 0; i < N; i++) any[i] = held[i] | free[i];
    const nh = new Uint8Array(N), nf = new Uint8Array(N), open = new Uint8Array(N), ft = new Int16Array(N).fill(-1);
    for (let i = 0; i < N; i++) open[i] = ok(i * B, y, y1, true) ? 1 : 0;
    // Holding: move up, then slide sideways through open cells only, up to finger reach.
    for (let i = 0; i < N; i++) if (any[i] && open[i]) nh[i] = 1;
    for (const dir of [1, -1]) {
      let src = -1, dist = 0;
      for (let i = dir > 0 ? 0 : N - 1; i >= 0 && i < N; i += dir) {
        if (!open[i]) { src = -1; continue; }
        if (any[i]) { src = i; dist = 0; } else if (src >= 0) dist++;
        if (src >= 0 && dist <= reach) nh[i] = 1;
      }
    }
    // Letting go: stay put, or ride a rail.
    for (let i = 0; i < N; i++) if (any[i]) {
      let x = i * B; const r = railAt(course, x, y);
      if (r && y1 <= r.by) { const f = railX(r, y1) - railX(r, y), t = railX(r, y1), dt = DY / speed; x += f + Math.max(-RIDE_PULL * dt, Math.min(RIDE_PULL * dt, t - (x + f))); }
      const j = Math.round(x / B); if (j >= 0 && j < N && ok(j * B, y, y1, false)) { nf[j] = 1; ft[i] = j; }
    }
    rows.push({ y: y1, any, open, ft, held: nh, free: nf });
    held = nh; free = nf; y = y1;
    let count = 0; for (let i = 0; i < N; i++) count += held[i] | free[i];
    min = Math.min(min, count);
    if (!count) return { ok: false, y, rows, reach };
  }
  return { ok: true, end: { y, held, free }, rows, reach, min };
}

/** Marks row.alive: the cells at row.y from which the end of the sweep (or the terminal cells) can still be reached. */
export function alive(res, terminal = null) {
  const { rows, reach } = res, n = rows.length;
  let next = new Uint8Array(N); for (let i = 0; i < N; i++) next[i] = (rows[n - 1].held[i] | rows[n - 1].free[i]) & (terminal ? terminal[i] : 1);
  rows[n - 1].alive = next;
  for (let k = n - 1; k >= 0; k--) {
    const row = rows[k], prev = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (row.any[i]) prev[i] = canGo(row, reach, i, next) >= 0 ? 1 : 0;
    if (k > 0) rows[k - 1].alive = prev; else res.startAlive = prev;
    next = prev;
  }
  return res;
}

/** From cell i through this row, the best next cell that is still alive (-1 if none).
 *  Prefers letting go (free) when that is safe, otherwise the alive cell deepest inside its run. */
export function canGo(row, reach, i, alive, depth) {
  if (row.ft[i] >= 0 && alive[row.ft[i]] && (!depth || depth[row.ft[i]] >= 3)) return row.ft[i];
  let best = -1, bd = -1;
  if (row.open[i]) for (const dir of [1, -1]) for (let d = 0; d <= reach; d++) {
    const j = i + dir * d; if (j < 0 || j >= N || !row.open[j]) break;
    if (alive[j]) { const dj = depth ? depth[j] : 1; if (dj > bd) { bd = dj; best = j; } }
  }
  if (best < 0 && row.ft[i] >= 0 && alive[row.ft[i]]) return row.ft[i];
  return best;
}
/** Distance from each alive cell to the nearest dead one, for bots that keep to the middle. */
export function depthOf(alive) {
  const d = new Int16Array(N);
  let run = 0; for (let i = 0; i < N; i++) { run = alive[i] ? run + 1 : 0; d[i] = run; }
  run = 0; for (let i = N - 1; i >= 0; i--) { run = alive[i] ? run + 1 : 0; d[i] = Math.min(d[i], run); }
  return d;
}
