// Hazards are pure functions of the beat clock (distance travelled / BEAT). Where a
// hazard is when you reach it never depends on frame rate or luck, so every letter
// can be proven passable (see tools/solver.js) and plays the same every time.
import { HIT_R, SAW_R, SHOT_SPEED } from './config.js';
import { segDist2 } from './course.js';

const wave = (c, p, ph) => .5 - .5 * Math.cos(2 * Math.PI * (c / p + ph));

export function sawPos(h, c) { const k = wave(c, h.p, h.ph); return [h.wa[0] + (h.wb[0] - h.wa[0]) * k, h.wa[1] + (h.wb[1] - h.wa[1]) * k]; }
export function spinEnds(h, c) {
  const a = 2 * Math.PI * (c * h.sp + h.ph), dx = Math.cos(a) * h.wlen / 2, dy = Math.sin(a) * h.wlen / 2;
  return [h.wat[0] - dx, h.wat[1] - dy, h.wat[0] + dx, h.wat[1] + dy];
}
/** Jaw length from each wall; at full close the jaws meet, or leave h.gap open in the middle. */
export function crushReach(h, span, c) { return Math.max(0, (span[1] - span[0] - (h.gap ?? 0)) / 2) * wave(c, h.p, h.ph) ** 1.6; }
/** Shots currently in flight: their x and age in beats. */
export function shots(h, c) {
  const out = [], width = h.span[1] - h.span[0] + 30;
  let k = Math.floor((c - h.ph * h.p) / h.p);
  for (; ; k--) {
    const fired = k * h.p + h.ph * h.p, age = c - fired;
    if (age < 0) continue;
    const travel = age * SHOT_SPEED; if (travel > width) break;
    out.push({ x: h.wall + h.dir * (travel - 8), age });
  }
  return out;
}
/** 0..1 while a cannon is about to fire, and beats since it last fired. */
export function cannonTiming(h, c) {
  const local = ((c - h.ph * h.p) % h.p + h.p) % h.p;
  return { since: local, charge: Math.max(0, 1 - (h.p - local) / .6) };
}

const matches = (colour, held) => (colour === 'o') === held;
/** Does moving from (x, y0) to (x, y1) in this colour hit h? */
export function hits(h, x, y0, y1, c, held, r = HIT_R) {
  switch (h.t) {
    case 'gate': {
      if (!(Math.min(y0, y1) < h.wy && Math.max(y0, y1) >= h.wy) || matches(h.c, held)) return false;
      return h.spans.some(s => x >= s[0] - r && x <= s[1] + r);
    }
    case 'zone': return held && h.covers(x, y1);
    case 'saw': { const [sx, sy] = sawPos(h, c); return (x - sx) ** 2 + (y1 - sy) ** 2 < (SAW_R - 3 + r) ** 2; }
    case 'spin': { const e = spinEnds(h, c); return segDist2(x, y1, e[0], e[1], e[2], e[3]) < (7 + r) ** 2; }
    case 'crush': {
      if (Math.abs(y1 - h.wy) > 18 + r) return false;
      return h.spans.some(s => { if (x < s[0] - r || x > s[1] + r) return false; const reach = crushReach(h, s, c); return x < s[0] + reach + r || x > s[1] - reach - r; });
    }
    case 'block': return Math.abs(x - h.wx) < h.w / 2 + r && Math.abs(y1 - h.wy) < h.h / 2 + r;
    case 'cannon': {
      if (Math.abs(y1 - h.wy) > 9 + r || matches(h.c, held)) return false;
      return shots(h, c).some(s => Math.abs(s.x - x) < 9 + r);
    }
  }
  return false;
}
