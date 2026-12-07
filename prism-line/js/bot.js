// A bot that plays the real Run using the generator's reachability rows (needs keepRows).
// Used by the tests and the developer autoplay to prove a rolled course can be played.
import { B, N, canGo, depthOf } from './reach.js';

export function botStep(run) {
  const L = run.course.letters[run.letter]; if (!L?.rows) return false;
  const row = L.rows.find(r => r.y > run.y + .01);
  if (!row) { run.step(.5 / run.speed, run.held, run.x); return true; } // float dust at the letter's end
  let i = Math.round(run.x / B);
  if (!row.any[i]) { let best = -1; for (let k = 0; k < N; k++) if (row.any[k] && (best < 0 || Math.abs(k - i) < Math.abs(best - i))) best = k; i = best; }
  row.depth ??= depthOf(row.alive);
  const j = canGo(row, L.reach, i, row.alive, row.depth);
  const held = !(j >= 0 && j === row.ft[i]);
  const x = j >= 0 ? j * B : run.x;
  run.step((row.y - run.y) / run.speed, held, held ? x : run.x);
  if (!run.dead) run.scroll = row.y - run.oy; // land exactly on the row, as the proof does
  return true;
}
