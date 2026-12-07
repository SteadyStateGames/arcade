import { TRACK_W, GRID, GRID_Y, LETTER_X, LINK, WORLD_W, BEAT } from './config.js';

const gx = x => LETTER_X + x * GRID;
export const segDist2 = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  const px = ax + dx * t - x, py = ay + dy * t - y; return px * px + py * py;
};
export const railX = (r, y) => r.ax + (r.bx - r.ax) * (y - r.ay) / (r.by - r.ay);
export function railAt(course, x, y) {
  for (const r of course.rails) if (y >= r.ay && y <= r.by && Math.abs(x - railX(r, y)) <= TRACK_W / 2) return r;
  return null;
}

/** An endless course, built one letter at a time (bottom to top) and linked by smooth connectors. */
export function makeCourse() {
  const strokes = [], letters = [], hazards = [], rails = [], coins = [], segs = [], bins = new Map();
  const BIN = 64, half = TRACK_W / 2;
  let nearCache = new Map();
  const addStroke = st => {
    strokes.push(st);
    for (let k = 1; k < st.pts.length; k++) {
      const sg = [st.pts[k - 1][0], st.pts[k - 1][1], st.pts[k][0], st.pts[k][1]]; segs.push(sg);
      const lo = Math.floor((Math.min(sg[1], sg[3]) - half) / BIN), hi = Math.floor((Math.max(sg[1], sg[3]) + half) / BIN);
      for (let b = lo; b <= hi; b++) { if (!bins.has(b)) bins.set(b, []); bins.get(b).push(sg); }
    }
  };
  /** Is a disc of radius r fully on the track (inside the union of round-capped strokes)? */
  const inside = (x, y, r = 0) => {
    const list = bins.get(Math.floor(y / BIN)); if (!list) return false;
    const lim = (half - r) ** 2;
    for (const s of list) if (segDist2(x, y, s[0], s[1], s[2], s[3]) <= lim) return true;
    return false;
  };
  /** The track segment whose centre line is closest to (x, y). */
  const nearest = (x, y) => {
    const list = bins.get(Math.floor(y / BIN)); if (!list) return null;
    let best = null, d = Infinity;
    for (const sg of list) { const e = segDist2(x, y, sg[0], sg[1], sg[2], sg[3]); if (e < d) { d = e; best = sg; } }
    return best;
  };
  /** Open spans of track across the row at height y. */
  const spans = (y, x0 = -1e9, x1 = 1e9) => {
    const out = []; let start = null;
    for (let x = 0; x <= WORLD_W; x += 1) {
      const on = x >= x0 && x <= x1 && inside(x, y, 0);
      if (on && start === null) start = x;
      if (!on && start !== null) { out.push([start, x - 1]); start = null; }
    }
    if (start !== null) out.push([start, WORLD_W]);
    return out;
  };

  /** Appends a letter's track, rails and zones. `alpha` is its place in the alphabet. */
  function addLetter(L, alpha) {
    const i = letters.length, prev = letters[i - 1];
    const entryWorldY = prev ? prev.exit[1] + LINK : 520;
    const base = entryWorldY - L.entry[1] * GRID_Y;
    const P = ([x, yy]) => [gx(x), base + yy * GRID_Y];
    const entry = P(L.entry), exit = P(L.exit);
    if (prev) {
      const pts = [], a = prev.exit;
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, u = 1 - t, c1 = [a[0], a[1] + LINK * .55], c2 = [entry[0], entry[1] - LINK * .55];
        pts.push([u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * entry[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * entry[1]]);
      }
      addStroke({ pts, letter: i, link: true });
    } else addStroke({ pts: [[entry[0], -600], entry], letter: i, link: true });
    for (const s of L.strokes) addStroke({ pts: s.map(P), letter: i });
    const top = Math.max(exit[1], ...L.strokes.flat().map(p => P(p)[1]));
    // Track runs on past the exit until the next letter links on.
    const rec = { index: i, alpha, ch: L.ch, start: prev ? prev.end : 0, end: exit[1], top, base, entry, exit, hazards: [], coins: [] };
    letters.push(rec);
    for (const h of L.hazards) {
      if (h.t === 'spin') {
        const at = P(h.at), sp = { t: 'spin', letter: i, wat: at, wlen: h.len * GRID, sp: h.sp, ph: h.ph - at[1] / BEAT * h.sp, fixed: true };
        rec.hazards.push(sp); hazards.push(sp); continue;
      }
      const [ax, ay] = P(h.a), [bx, by] = P(h.b), r = { ax, ay, bx, by, letter: i }; rails.push(r);
      if (h.zone) {
        // The zone covers the middle of the rail, and only where this stroke is the nearest
        // track (so a stem that meets the diagonal at a junction is not part of the zone).
        const len = by - ay, z = { t: 'zone', letter: i, rail: r, fy0: ay + len * .14, fy1: ay + len * .86, fixed: true };
        z.seg = segs.find(sg => Math.hypot(sg[0] - ax, sg[1] - ay) < 1 && Math.hypot(sg[2] - bx, sg[3] - by) < 1);
        z.covers = (x, y) => y >= z.fy0 && y <= z.fy1 && Math.abs(x - railX(r, y)) < half && nearest(x, y) === z.seg;
        r.zone = z; rec.hazards.push(z); hazards.push(z);
      }
    }
    rec.authoredCoins = L.coins.map(([x, yy]) => P([x, yy]));
    nearCache = new Map();
    return rec;
  }
  /** Replaces a letter's rolled hazards (zones and the spinner stay). */
  function setHazards(rec, list) {
    const keep = rec.hazards.filter(h => h.fixed);
    for (let k = hazards.length - 1; k >= 0; k--) if (hazards[k].letter === rec.index && !hazards[k].fixed) hazards.splice(k, 1);
    for (const h of list) { h.letter = rec.index; hazards.push(h); }
    rec.hazards = [...keep, ...list]; nearCache = new Map();
  }
  function setCoins(rec, list) {
    rec.coins = list.map(([x, y]) => ({ x, y, letter: rec.index, ch: rec.ch }));
    coins.push(...rec.coins);
  }
  /** Hazards that can matter while you are on letter i. */
  function near(i) {
    if (!nearCache.has(i)) nearCache.set(i, [i - 1, i, i + 1].flatMap(k => letters[k]?.hazards ?? []));
    return nearCache.get(i);
  }
  return { strokes, letters, hazards, rails, coins, inside, spans, nearest, addLetter, setHazards, setCoins, near };
}
