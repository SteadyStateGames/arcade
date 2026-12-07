// Deals the course: every family (letters and prism shapes) in a shuffled order, all of them
// before any repeats. Each family plays one of its fixed recipes; later recipes join the deal
// as the run goes on (VARIANT_FROM). Nothing inside an encounter is random, only the order.
import { FAMILIES, ENCOUNTERS, VARIANT_FROM, byId } from './encounters.js';
import { makeCourse } from './course.js';
import { sweep, alive, startState } from './reach.js';
import { speedFor } from './sim.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const zoned = f => FAMILIES[f].recipes.some(r => (r.hazards ?? []).some(h => h.zone));

export class Generator {
  /** keepRows: also sweep each letter so the proof bot (js/bot.js) can play it. */
  /** first: encounter ids (e.g. ['G1', 'I1']) dealt before the shuffle, for tests and screenshots. */
  constructor(seed = (Math.random() * 2 ** 32) >>> 0, { keepRows = false, first = [] } = {}) {
    this.first = (typeof first === 'string' ? (/[\s,]/.test(first) ? first.split(/[\s,]+/).filter(Boolean) : [...first]) : [...first]).map(id => { const E = byId(id.length === 1 ? id + '1' : id); if (!E) throw new Error(`no encounter ${id}`); return E; }); this.seed = seed; this.r = rng(seed); this.course = makeCourse(); this.bag = []; this.last = -1; this.keepRows = keepRows; this.state = null; this.pending = null;
  }
  pick() {
    if (this.first.length) { const E = this.first.shift(); this.last = E.family; return E; }
    if (!this.bag.length) {
      // Open fields go in twice: wide-open stretches should come round often, not just tight shapes.
      this.bag = FAMILIES.flatMap((F, i) => F.kind === 'field' ? [i, i] : [i]);
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
      for (let k = this.bag.length - 1; k > 0; k--) if (this.bag[k] === this.bag[k - 1]) [this.bag[k], this.bag[0]] = [this.bag[0], this.bag[k]]; // no repeats back to back
      if (this.bag.at(-1) === this.last) this.bag.unshift(this.bag.pop());
    }
    // Two blue-zone letters in a row feel samey: swap in a letter without zones when possible.
    if (this.last >= 0 && zoned(this.last) && zoned(this.bag.at(-1))) {
      const k = this.bag.findLastIndex(i => !zoned(i));
      if (k >= 0) [this.bag[k], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1], this.bag[k]];
    }
    const f = this.last = this.bag.pop(), at = this.course.letters.length;
    const options = ENCOUNTERS.filter(E => E.family === f && at >= VARIANT_FROM[E.v]);
    return options[Math.floor(this.r() * options.length)];
  }
  next() {
    const E = this.pick(), rec = this.course.addLetter(E, E.family);
    if (this.keepRows) {
      this.state ??= startState(rec.entry[0]);
      const res = sweep(this.course, rec.index, this.state, speedFor(rec.index));
      if (!res.ok) throw new Error(`encounter ${rec.id} blocked`);
      alive(res);
      // The letter before only counts as alive where it leads on into this one.
      if (this.pending) { alive(this.pending.res, res.startAlive); this.pending.rec.rows = this.pending.res.rows; }
      rec.reach = res.reach; this.pending = { rec, res }; this.state = res.end;
    }
    return rec;
  }
}
