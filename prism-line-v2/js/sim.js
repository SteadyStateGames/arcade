import { BEAT, DOT_R, HIT_R, WORLD_W, SPEED_A, SPEED_STEP, LAP_BOOST, RIDE_PULL, AHEAD, BEHIND } from './config.js';
import { railAt, railX } from './course.js';
import { hits } from './hazards.js';

export const speedFor = (letter, lap) => (SPEED_A + SPEED_STEP * letter) * LAP_BOOST ** (lap - 1);
export const near = (h, letter) => Math.abs(h.letter - letter) <= 1;

export class Run {
  constructor(course, lap = 1) {
    this.course = course; this.lap = lap;
    this.letter = course.from; this.x = course.letters[0].entry[0]; this.scroll = 0; this.oy = 0;
    this.held = false; this.riding = null; this.dead = false; this.reason = ''; this.done = false;
    this.coins = 0; this.time = 0; this.events = []; this.collected = new Set();
  }
  /** The dot's height: the scroll line plus how far ahead (or behind) you have dragged it. */
  get y() { return this.scroll + this.oy; }
  /** Hazards follow the scroll line, so pushing ahead or hanging back changes your timing. */
  get clock() { return this.scroll / BEAT; }
  get speed() { return speedFor(this.letter, this.lap); }
  get current() { return this.course.letters[this.letter - this.course.from]; }
  /** Advance by dt seconds. (targetX, targetOy) is where the finger has put the dot; only used while held. */
  step(dt, held, targetX, targetOy = this.oy) {
    if (this.dead || this.done) return;
    if (held !== this.held) { this.held = held; this.events.push(held ? 'hold' : 'release'); }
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
    if (!this.course.inside(this.x, this.y, HIT_R)) return this.die('wall');
    const c = this.clock;
    for (const h of this.course.hazards) {
      if (!near(h, this.letter)) continue;
      if (hits(h, this.x, y0, this.y, c, this.held)) return this.die(h.t, h);
      if (h.t === 'gate' && Math.min(y0, this.y) < h.wy && Math.max(y0, this.y) >= h.wy && h.spans.some(s => this.x >= s[0] - HIT_R && this.x <= s[1] + HIT_R)) this.events.push({ gate: h.c });
    }
    for (let k = 0; k < this.course.coins.length; k++) {
      const coin = this.course.coins[k];
      if (!this.collected.has(k) && Math.abs(coin.letter - this.letter) <= 1 && (coin.x - this.x) ** 2 + (coin.y - this.y) ** 2 < (DOT_R + 13) ** 2) {
        this.collected.add(k); this.coins++; this.events.push({ coin: k });
      }
    }
    const L = this.current;
    if (L && this.y >= L.end) {
      this.letter++; this.events.push('letter');
      if (this.letter >= this.course.from + this.course.letters.length) { this.done = true; this.events.push('alphabet'); }
    }
  }
  die(reason, hazard) { this.dead = true; this.reason = reason; this.killer = hazard ?? null; this.events.push('death'); }
}
