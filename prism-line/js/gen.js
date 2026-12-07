// Rolls the course: a shuffled stream of letters, each with randomly placed hazards. Every
// roll is checked with reach.js before it is accepted, from anywhere you could be when the
// letter starts, so a run is always passable however you came into it. Coins are only kept
// where you can grab them and still get out.
import { LETTERS } from './letters.js';
import { makeCourse } from './course.js';
import { sweep, alive, startState, B, N } from './reach.js';
import { SAW_R } from './config.js';
import { speedFor } from './sim.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Generator {
  constructor(seed = (Math.random() * 2 ** 32) >>> 0, { keepRows = false } = {}) {
    this.seed = seed; this.r = rng(seed); this.course = makeCourse(); this.bag = []; this.last = -1; this.state = null; this.keepRows = keepRows;
  }
  pick() {
    if (!this.bag.length) {
      this.bag = Array.from({ length: LETTERS.length }, (_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
      if (this.bag[this.bag.length - 1] === this.last) this.bag.unshift(this.bag.pop());
    }
    // Two blue-zone letters in a row feel samey: swap in a letter without zones when possible.
    const zoned = i => LETTERS[i].hazards.some(h => h.zone);
    if (this.last >= 0 && zoned(this.last) && zoned(this.bag.at(-1))) {
      const k = this.bag.findLastIndex(i => !zoned(i));
      if (k >= 0) [this.bag[k], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1], this.bag[k]];
    }
    return this.last = this.bag.pop();
  }
  /** How many hazards letter number li gets. */
  count(li) { return li === 0 ? 1 : li < 4 ? 2 : li < 10 ? 2 + (this.r() < .5) : li < 18 ? 3 : 3 + (this.r() < .5); }
  next() {
    const alpha = this.pick(), rec = this.course.addLetter(LETTERS[alpha], alpha), li = rec.index;
    this.state ??= startState(rec.entry[0]);
    const speed = speedFor(li);
    // Baseline: the letter with no rolled hazards. Some entry cells are dead ends by shape
    // alone (a serif you drifted into); every other one must stay passable after the roll.
    this.course.setHazards(rec, []);
    const base = sweep(this.course, li, this.state, speed);
    if (!base.ok) throw new Error(`letter ${rec.ch} cannot be passed even without hazards`);
    this.baseAlive = alive(base).startAlive;
    // The letter before can now be finished: only count it as alive where it leads on into this one.
    if (this.pending) this.finish(this.pending, this.baseAlive);
    let res = null;
    for (let t = 0; t < 12 && !res; t++) {
      this.course.setHazards(rec, this.roll(rec, li, Math.max(0, this.count(li) - Math.floor(t / 4))));
      res = this.check(rec, li, speed);
    }
    if (!res) { this.course.setHazards(rec, []); res = base; }
    this.state = res.end; rec.reach = res.reach; this.pending = { rec, res };
    return rec;
  }
  finish({ rec, res }, terminal) {
    alive(res, terminal);
    // Coins: keep the letter's coins that sit on cells you can still get out of.
    this.course.setCoins(rec, rec.authoredCoins.filter(([x, y]) => res.rows.some(row => Math.abs(row.y - y) <= 6 && row.alive.some((a, i) => a && Math.abs(i * B - x) <= 16))));
    rec.rows = this.keepRows ? res.rows : null; this.pending = null;
  }
  /** Accept a roll only if it can be passed from every place you could have entered it from. */
  check(rec, li, speed) {
    const s = sweep(this.course, li, this.state, speed); if (!s.ok) return null;
    alive(s);
    for (let i = 0; i < N; i++) if (this.baseAlive[i] && !s.startAlive[i]) return null;
    return s;
  }
  roll(rec, li, n) {
    const c = this.course, r = this.r, out = [], used = [];
    const types = ['gate', 'gate', 'gate', ...(li >= 1 ? ['saw', 'saw', 'saw'] : []), ...(li >= 3 ? ['crush', 'crush'] : []), ...(li >= 5 ? ['cannon', 'cannon'] : [])];
    const zones = rec.hazards.filter(h => h.t === 'zone' || h.t === 'spin').map(h => h.t === 'zone' ? [h.fy0 - 45, h.fy1 + 45] : [h.wat[1] - 90, h.wat[1] + 90]);
    const rows = []; for (let y = rec.entry[1] + 70; y < rec.top - 60; y += 6) if (!zones.some(z => y > z[0] && y < z[1])) rows.push(y);
    const pickRow = () => { for (let k = 0; k < 30; k++) { const y = rows[Math.floor(r() * rows.length)]; if (y !== undefined && used.every(u => Math.abs(u - y) >= 125)) return y; } return null; };
    for (let k = 0; k < n; k++) {
      const y = pickRow(); if (y === null) break;
      const sp = c.spans(y), type = types[Math.floor(r() * types.length)], wide = sp.filter(s => s[1] - s[0] >= 90);
      const colour = () => r() < .5 ? 'o' : 'b';
      if (type === 'gate' || !wide.length) {
        if (sp.length >= 2 && r() < .6) for (const s of sp) out.push({ t: 'gate', c: colour(), wy: y, spans: [s] });
        else out.push({ t: 'gate', c: colour(), wy: y, spans: sp });
      } else if (type === 'saw') {
        const s = wide[Math.floor(r() * wide.length)], p = 3 + r() * 1.4, ph = r();
        if (s[1] - s[0] > 2 * SAW_R + 40 && r() < .6) out.push({ t: 'saw', wa: [s[0] + SAW_R + 4, y], wb: [s[1] - SAW_R - 4, y], p, ph });
        else {
          // A blade sliding along one wall: you take the other side.
          const x = r() < .5 ? s[0] + SAW_R + 2 : s[1] - SAW_R - 2;
          if (!c.inside(x, y - 55, 0) || !c.inside(x, y + 55, 0)) { k--; used.push(y); continue; }
          out.push({ t: 'saw', wa: [x, y - 55], wb: [x, y + 55], p, ph });
        }
      } else if (type === 'crush') {
        const s = wide.filter(s => s[1] - s[0] <= 220)[0]; if (!s) { k--; used.push(y); continue; }
        out.push({ t: 'crush', wy: y, spans: [s], p: 3 + r(), ph: r() });
      } else {
        const s = [...sp].sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
        if (s[1] - s[0] < 150) { k--; used.push(y); continue; }
        const side = r() < .5 ? 'L' : 'R';
        out.push({ t: 'cannon', c: colour(), wy: y, side, span: s, wall: side === 'L' ? s[0] : s[1], dir: side === 'L' ? 1 : -1, p: 2.4 + r() * .8, ph: r() });
      }
      used.push(y);
    }
    return out;
  }
}
