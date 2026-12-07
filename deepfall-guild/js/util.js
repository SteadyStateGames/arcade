'use strict';
// ---------- Generic helpers ----------
const U = {
  // mulberry32 seeded RNG
  rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); },        // int in [a,b]
  rand(a, b) { return a + Math.random() * (b - a); },
  randi(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); },
  pick(arr, r) { return arr[Math.floor((r || Math.random)() * arr.length)]; },
  shuffle(arr, r) {
    r = r || Math.random;
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  },
  weighted(entries, r) { // entries: [[value, weight], ...]
    r = r || Math.random;
    let tot = 0; for (const e of entries) tot += e[1];
    let x = r() * tot;
    for (const e of entries) { x -= e[1]; if (x <= 0) return e[0]; }
    return entries[entries.length - 1][0];
  },
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
  easeOut(t) { return 1 - (1 - t) * (1 - t); },
  dist(a, b, c, d) { return Math.hypot(c - a, d - b); },
  el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  },
  esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },
  fmt(n) { return Math.round(n).toLocaleString('en-US'); },
};

// Simple tween/timer manager used by scenes
class Tweens {
  constructor() { this.list = []; }
  add(dur, fn, done, delay) { const t = { t: -(delay || 0), dur, fn, done }; this.list.push(t); return t; }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      tw.t += dt;
      if (tw.t < 0) continue;
      const p = Math.min(1, tw.t / tw.dur);
      if (tw.fn) tw.fn(p);
      if (p >= 1) { this.list.splice(i, 1); if (tw.done) tw.done(); }
    }
  }
  clear() { this.list.length = 0; }
  get busy() { return this.list.length > 0; }
}
