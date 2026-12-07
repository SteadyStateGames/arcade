import { TRACK_W, BEAT, DOT_R, HIT_R, WORLD_W, SPEED_A, SPEED_STEP, SPEED_MAX, RIDE_PULL, AHEAD, BEHIND } from './config.js';
import { railAt, railX } from './course.js';
import { hits } from './hazards.js';

export const WALL_GIVE = 10;
export const COLOUR_GRACE = .09; // seconds // how far into a wall you can brush and be pushed back
export const GIANT = 10;     // a giant coin is worth this many
export const PAIR_BONUS = 3; // both coins of a pair
// Darts work on distance, like every other hazard: from DART_RANGE ahead of you a dart follows
// your column, at DART_LOCK it freezes its aim (the warning line), at DART_FIRE it flies straight
// down at DART_SPEED. Step out of the line between the lock and the shot.
export const DART_RANGE = 420, DART_LOCK = 340, DART_FIRE = 170, DART_SPEED = 700;
/** Seconds from a dart locking to reaching you, at a given speed (at least half a second at top speed). */
export const dartWarning = v => (DART_LOCK - DART_FIRE) / v + DART_FIRE / (DART_SPEED + v);
/** Speed on the li-th letter of a run. */
export const speedFor = li => Math.min(SPEED_MAX, SPEED_A + SPEED_STEP * li);

export class Run {
  constructor(course) {
    this.course = course;
    this.letter = 0; this.x = course.letters[0].entry[0]; this.scroll = 0; this.oy = 0;
    this.held = false; this.riding = null; this.dead = false; this.reason = '';
    this.coins = 0; this.time = 0; this.events = []; this.collected = new Set(); this.darts = new Map();
  }
  /** The dot's height: the scroll line plus how far ahead (or behind) you have dragged it. */
  get y() { return this.scroll + this.oy; }
  /** Hazards follow the scroll line, so pushing ahead or hanging back changes your timing. */
  get clock() { return this.scroll / BEAT; }
  get speed() { return speedFor(this.letter); }
  get current() { return this.course.letters[this.letter]; }
  /** One display frame of input: the dot follows the finger's path through the frame (in fixed
   *  1/240 s steps), not its end point first, so a fast drag round a bend can't cut the corner. */
  frame(dt, held, targetX, targetOy = this.oy) {
    const x0 = this.x, oy0 = this.oy; let left = dt;
    while (left > 1e-6 && !this.dead) {
      const d = Math.min(1 / 240, left); left -= d; const k = 1 - left / dt;
      this.step(d, held, x0 + (targetX - x0) * k, oy0 + (targetOy - oy0) * k);
    }
  }
  /** Advance by dt seconds. (targetX, targetOy) is where the finger has put the dot; only used while held. */
  step(dt, held, targetX, targetOy = this.oy) {
    if (this.dead) return;
    // A blue zone is a tool: inside it the dot lets go and rides the rail even while you hold.
    const zone = this.course.near(this.letter).find(h => h.t === 'zone' && h.covers(this.x, this.y));
    this.carried = !!zone; if (zone) held = false;
    if (held !== this.held) { this.held = held; this.switchedAt = this.time; this.events.push(held ? 'hold' : 'release'); }
    this.time += dt;
    const ty = Math.max(-BEHIND, Math.min(AHEAD, targetOy));
    const dy = this.speed * dt, dx = held ? targetX - this.x : 0, doy = held ? ty - this.oy : 0;
    const n = Math.max(1, Math.ceil(Math.max(dy + Math.abs(doy), Math.abs(dx)) / 3));
    for (let i = 0; i < n && !this.dead; i++) this.sub(dt / n, dy / n, dx / n, doy / n);
  }
  sub(dt, dy, dx, doy = 0) {
    const y0 = this.y; this.scroll += dy; this.oy += doy;
    this.riding = null;
    if (this.held) this.x += dx;
    else {
      const r = railAt(this.course, this.x, y0);
      if (r && this.y <= r.by) {
        const follow = railX(r, this.y) - railX(r, y0), target = railX(r, this.y);
        this.x += follow + Math.max(-RIDE_PULL * dt, Math.min(RIDE_PULL * dt, target - (this.x + follow)));
        this.riding = r;
      }
    }
    this.x = Math.max(0, Math.min(WORLD_W, this.x));
    if (!this.course.inside(this.x, this.y, HIT_R) && !this.graze()) return this.die('wall');
    const c = this.clock;
    for (const h of this.course.near(this.letter)) {
      if (h.t === 'dart') { if (this.dart(h, dt)) return this.die('dart', h); continue; }
      if (hits(h, this.x, y0, this.y, c, this.held)) {
        // Colour grace: a beam or shot of the colour you just left (or just took) doesn't count
        // for COLOUR_GRACE seconds after the switch.
        if ((h.t === 'gate' || h.t === 'cannon') && this.time - (this.switchedAt ?? -9) < COLOUR_GRACE && !hits(h, this.x, y0, this.y, c, !this.held)) continue;
        return this.die(h.t, h);
      }
      if (h.t === 'gate' && Math.min(y0, this.y) < h.wy && Math.max(y0, this.y) >= h.wy && h.spans.some(s => this.x >= s[0] - HIT_R && this.x <= s[1] + HIT_R)) this.events.push({ gate: h.c });
    }
    for (let k = this.letter - 1; k <= this.letter + 1; k++) for (const coin of this.course.letters[k]?.coins ?? []) {
      if (!this.collected.has(coin) && (coin.x - this.x) ** 2 + (coin.y - this.y) ** 2 < (DOT_R + (coin.big ? 22 : 13)) ** 2) {
        this.collected.add(coin); this.coins += coin.big ? GIANT : 1; this.events.push({ coin });
        if (coin.mate && this.collected.has(coin.mate)) { this.coins += PAIR_BONUS; this.events.push({ pair: coin }); }
      }
    }
    const L = this.current;
    if (L && this.y >= L.end) { this.letter++; this.events.push('letter'); }
  }
  /** Brushing a wall at an angle slides the dot along it instead of killing it. Running into a
   *  wall ahead of you, or ploughing more than WALL_GIVE deep, is still a death. */
  graze() {
    const sg = this.course.nearest(this.x, this.y); if (!sg) return false;
    const dx = sg[2] - sg[0], dy = sg[3] - sg[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((this.x - sg[0]) * dx + (this.y - sg[1]) * dy) / l)) : 0;
    const px = sg[0] + dx * t, py = sg[1] + dy * t, d = Math.hypot(this.x - px, this.y - py), lim = TRACK_W / 2 - HIT_R - .5;
    if (d - lim > WALL_GIVE || d === 0) return false;
    if ((this.y - py) / d > .72) return false; // a wall straight ahead (within ~45 degrees) still stops you dead
    const nx = px + (this.x - px) * lim / d, ny = py + (this.y - py) * lim / d;
    this.x = nx; this.oy += ny - this.y;
    return this.course.inside(this.x, this.y, HIT_R);
  }
  /** Advance a dart; true if it hits you. */
  dart(h, dt) {
    let d = this.darts.get(h);
    const dist = h.wy - this.y;
    if (!d) { if (dist > DART_RANGE || dist < DART_FIRE) return false; d = { phase: 'aim', col: this.x, y: h.wy }; this.darts.set(h, d); }
    if (d.phase === 'aim') { d.col += Math.max(-700 * dt, Math.min(700 * dt, this.x - d.col)); if (dist <= DART_LOCK) { d.phase = 'lock'; d.lockAt = this.time; } }
    else if (d.phase === 'lock') { if (dist <= DART_FIRE) d.phase = 'fly'; }
    else if (d.phase === 'fly') {
      d.y -= DART_SPEED * dt;
      if (Math.abs(this.x - d.col) < 7 + HIT_R && Math.abs(this.y - d.y) < 16 + HIT_R) return true;
      if (d.y < this.y - 500) d.phase = 'done';
    }
    return false;
  }
  die(reason, hazard) { this.dead = true; this.reason = reason; this.killer = hazard ?? null; this.events.push('death'); }
}
