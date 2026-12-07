// Deals the course: the 26 letters in a shuffled order (all 26 before any repeats), each one a
// fixed, hand-designed encounter. Nothing about a letter is random, only the order.
import { LETTERS } from './letters.js';
import { makeCourse } from './course.js';
import { sweep, alive, startState } from './reach.js';
import { speedFor } from './sim.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const zoned = i => LETTERS[i].hazards.some(h => h.zone);

export class Generator {
  /** keepRows: also sweep each letter so the proof bot (js/bot.js) can play it. */
  /** first: letters (e.g. 'GJ') dealt before the shuffle, for tests and screenshots. */
  constructor(seed = (Math.random() * 2 ** 32) >>> 0, { keepRows = false, first = '' } = {}) {
    this.first = [...first].map(ch => LETTERS.findIndex(L => L.ch === ch)); this.seed = seed; this.r = rng(seed); this.course = makeCourse(); this.bag = []; this.last = -1; this.keepRows = keepRows; this.state = null; this.pending = null;
  }
  pick() {
    if (this.first.length) return this.last = this.first.shift();
    if (!this.bag.length) {
      this.bag = Array.from({ length: LETTERS.length }, (_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
      if (this.bag.at(-1) === this.last) this.bag.unshift(this.bag.pop());
    }
    // Two blue-zone letters in a row feel samey: swap in a letter without zones when possible.
    if (this.last >= 0 && zoned(this.last) && zoned(this.bag.at(-1))) {
      const k = this.bag.findLastIndex(i => !zoned(i));
      if (k >= 0) [this.bag[k], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1], this.bag[k]];
    }
    return this.last = this.bag.pop();
  }
  next() {
    const alpha = this.pick(), rec = this.course.addLetter(LETTERS[alpha], alpha);
    if (this.keepRows) {
      this.state ??= startState(rec.entry[0]);
      const res = sweep(this.course, rec.index, this.state, speedFor(rec.index));
      if (!res.ok) throw new Error(`letter ${rec.ch} blocked`);
      alive(res);
      // The letter before only counts as alive where it leads on into this one.
      if (this.pending) { alive(this.pending.res, res.startAlive); this.pending.rec.rows = this.pending.res.rows; }
      rec.reach = res.reach; this.pending = { rec, res }; this.state = res.end;
    }
    return rec;
  }
}
