import { LETTERS } from './letters.js';
import { TRACK_W, GRID, LETTER_X, LINK, WORLD_W, BEAT } from './config.js';

const gx = x => LETTER_X + x * GRID;
export const segDist2 = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  const px = ax + dx * t - x, py = ay + dy * t - y; return px * px + py * py;
};

/** Lays the alphabet out bottom to top, linked by smooth connectors. Pure data: no randomness. */
export function buildCourse(from = 0) {
  const strokes = [], letters = [], hazards = [], rails = [], coins = [], zones = [];
  let y = 0, prevExit = null;
  const runway = 520;
  for (let i = from; i < LETTERS.length; i++) {
    const L = LETTERS[i];
    const entryWorldY = prevExit ? prevExit[1] + LINK : runway;
    const base = entryWorldY - L.entry[1] * GRID;
    const P = ([x, yy]) => [gx(x), base + yy * GRID];
    const entry = P(L.entry), exit = P(L.exit);
    if (prevExit) {
      const pts = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, u = 1 - t, c1 = [prevExit[0], prevExit[1] + LINK * .55], c2 = [entry[0], entry[1] - LINK * .55];
        pts.push([u * u * u * prevExit[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * entry[0], u * u * u * prevExit[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * entry[1]]);
      }
      strokes.push({ pts, letter: i - 1, link: true });
    } else strokes.push({ pts: [[entry[0], -600], entry], letter: i, link: true });
    const first = strokes.length;
    for (const s of L.strokes) strokes.push({ pts: s.map(P), letter: i });
    const top = Math.max(exit[1], ...L.strokes.flat().map(p => P(p)[1]));
    letters.push({ index: i, ch: L.ch, start: entryWorldY, end: exit[1], top, base, strokes: [first, strokes.length], entry, exit });
    for (const h of L.hazards) hazards.push({ ...h, letter: i, ...(h.y !== undefined ? { wy: base + h.y * GRID, wx0: gx(h.x0), wx1: gx(h.x1) } : {}),
      ...(h.a ? { wa: P(h.a), wb: P(h.b) } : {}), ...(h.at ? { wat: P(h.at), wlen: h.len * GRID } : {}) });
    for (const c of L.coins) coins.push({ x: gx(c[0]), y: base + c[1] * GRID, letter: i });
    prevExit = exit; y = exit[1];
  }
  // Exit runway after Z: a long straight finish.
  strokes.push({ pts: [prevExit, [prevExit[0], prevExit[1] + 700]], letter: LETTERS.length - 1, link: true });
  const finish = prevExit[1] + 260;

  // Segment index for fast queries.
  const segs = [];
  for (const s of strokes) for (let k = 1; k < s.pts.length; k++) segs.push([s.pts[k - 1][0], s.pts[k - 1][1], s.pts[k][0], s.pts[k][1]]);
  const BIN = 64, bins = new Map(), half = TRACK_W / 2;
  for (const sg of segs) {
    const lo = Math.floor((Math.min(sg[1], sg[3]) - half) / BIN), hi = Math.floor((Math.max(sg[1], sg[3]) + half) / BIN);
    for (let b = lo; b <= hi; b++) { if (!bins.has(b)) bins.set(b, []); bins.get(b).push(sg); }
  }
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
  for (const h of hazards) {
    // Phases are authored relative to your arrival: ph is the hazard's state at the moment
    // you reach its height (saw 0 = at a, .5 = at b; crush 0 = open; cannon = fraction of
    // the period since the last shot). Convert to an absolute clock offset.
    if (h.p) { const yy = h.wy ?? (h.wa ? (h.wa[1] + h.wb[1]) / 2 : h.wat[1]); h.ph = h.ph - yy / BEAT / h.p; }
    if (h.t === 'spin') { const yy = h.wat[1]; h.ph = h.ph - yy / BEAT * h.sp; }
    if (h.t === 'gate' || h.t === 'crush') h.spans = spans(h.wy, h.wx0, h.wx1);
    if (h.t === 'cannon') {
      const sp = spans(h.wy, h.wx0, h.wx1);
      // A cannon covers one span, the widest in its range.
      const s = sp.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0] ?? [0, 0];
      h.span = s; h.wall = h.side === 'L' ? s[0] : s[1]; h.dir = h.side === 'L' ? 1 : -1;
    }
    if (h.t === 'rail') {
      const r = { ax: h.wa[0], ay: h.wa[1], bx: h.wb[0], by: h.wb[1], letter: h.letter }; rails.push(r);
      if (h.zone) {
        // The zone covers the middle of the rail, and only where this stroke is the nearest
        // track (so a stem that meets the diagonal at a junction is not part of the zone).
        const len = r.by - r.ay, z = { t: 'zone', letter: h.letter, rail: r, fy0: r.ay + len * .14, fy1: r.ay + len * .86 };
        z.covers = (x, y) => y >= z.fy0 && y <= z.fy1 && Math.abs(x - railX(r, y)) < half && nearest(x, y) === z.seg;
        z.seg = segs.find(sg => Math.hypot(sg[0] - r.ax, sg[1] - r.ay) < 1 && Math.hypot(sg[2] - r.bx, sg[3] - r.by) < 1);
        r.zone = z; zones.push(z);
      }
    }
  }
  return { strokes, letters, hazards: [...hazards.filter(h => h.t !== 'rail'), ...zones], rails, coins, inside, spans, nearest, finish, from };
}
export const railX = (r, y) => r.ax + (r.bx - r.ax) * (y - r.ay) / (r.by - r.ay);
export function railAt(course, x, y) {
  for (const r of course.rails) if (y >= r.ay && y <= r.by && Math.abs(x - railX(r, y)) <= TRACK_W / 2) return r;
  return null;
}
