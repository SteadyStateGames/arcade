// A bot that plays the real Run using the generator's reachability rows (needs keepRows).
// Used by the tests and the developer autoplay to prove a rolled course can be played.
import { B, N, canGo, depthOf } from './reach.js';

export function botStep(run, { react = 0 } = {}) {
  const L = run.course.letters[run.letter]; if (!L?.rows) return false;
  const row = L.rows.find(r => r.y > run.y + .01);
  if (!row) { run.step(.5 / run.speed, run.held, run.x); return true; } // float dust at the letter's end
  let i = Math.round(run.x / B);
  if (!row.any[i]) { let best = -1; for (let k = 0; k < N; k++) if (row.any[k] && (best < 0 || Math.abs(k - i) < Math.abs(best - i))) best = k; i = best; }
  // Darts react to you, so the sweep cannot plan for them: once one has locked its aim, its column
  // is off limits (any cell still alive outside it reaches the end just the same).
  let al = row.alive, depth = row.depth ??= depthOf(row.alive);
  const locked = [...run.darts.values()].filter(d => (d.phase === 'lock' || d.phase === 'fly') && d.y > run.y - 40 && run.time - d.lockAt >= react);
  if (locked.length) {
    const m = row.alive.slice(); for (let k = 0; k < N; k++) if (locked.some(d => Math.abs(k * B - d.col) < 36)) m[k] = 0;
    if (m.some(Boolean)) { al = m; depth = depthOf(m); }
  }
  let j = canGo(row, L.reach, i, al, depth);
  if (j < 0 && al !== row.alive) {
    // The way out of the dart's line is more than one step away: head for it through cells that are still alive.
    let t = -1; for (let k = 0; k < N; k++) if (al[k] && (t < 0 || Math.abs(k - i) < Math.abs(t - i))) t = k;
    const dir = Math.sign(t - i);
    for (let d = 0; d <= L.reach; d++) { const k = i + dir * d; if (k < 0 || k >= N || !row.open[k]) break; if (row.alive[k]) j = k; }
    if (j < 0) j = canGo(row, L.reach, i, row.alive, row.depth);
  }
  const held = !(j >= 0 && j === row.ft[i]);
  const x = j >= 0 ? j * B : run.x;
  run.step((row.y - run.y) / run.speed, held, held ? x : run.x);
  if (!run.dead) run.scroll = row.y - run.oy; // land exactly on the row, as the proof does
  return true;
}

/** A scripted finger for treasure runs: follows world waypoints [x, y, held] in letter-grid
 *  units, moving the finger at most `finger` units/s and dragging ahead/behind as needed. */
export function waypointStep(run, plan, dt, finger = 700) {
  const L = run.course.letters[plan.letter]; if (!L) return;
  const pts = plan.pts.map(([gx, gy, held]) => [30 + gx * 34, L.base + gy * 19, held ?? true]);
  plan.k ??= 0;
  const [tx, ty, held] = pts[Math.min(plan.k, pts.length - 1)];
  const dx = tx - run.x, dy = ty - run.y, d = Math.hypot(dx, dy), step = finger * dt;
  if (d < 6 && plan.k < pts.length - 1) plan.k++;
  // Finger motion is relative to the scroll line: oy changes by the world move minus the carry.
  const k = d > step ? step / d : 1, wx = run.x + dx * k, wy = run.y + dy * k;
  const carry = run.speed * dt, oy = held ? wy - (run.scroll + carry) : run.oy;
  run.step(dt, held, wx, oy);
}
