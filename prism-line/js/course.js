import { TRACK_W, GRID, GRID_Y, LETTER_X, LINK, WORLD_W, BEAT, SPEED_MAX } from './config.js';
import { CORNERS, fillet, inFillet } from './corners.js';
import { isStub } from './encounters.js';
import { sawPos, pendulumBob, wiperEnds, pistonReach, crushReach, doorGap } from './hazards.js';

export const MAX_TIP = 450;
const PLAZA_IN = 80, PLAZA_X = 66; // plaza rows start this far past an exit / before an entry, and this far in from the screen edge
const TIPPED = { saw: 1, slider: 1, pendulum: 1, wiper: 1, piston: 1, crush: 1, doorway: 1 };
/** Fastest speed of a hazard's dangerous part, in world units per beat, for a period of p beats. */
function tipPerBeat(w) {
  const pos = { saw: k => sawPos(w, k), slider: k => sawPos(w, k), pendulum: k => pendulumBob(w, k), wiper: k => wiperEnds(w, k).slice(2),
    piston: k => [pistonReach(w, k), 0], crush: k => [crushReach(w, w.spans[0] ?? [0, 0], k), 0], doorway: k => [doorGap(w, k), 0] }[w.t];
  let best = 0; const d = .002;
  for (let k = 0; k < 1; k += d) { const a = pos(k), b = pos(k + d); best = Math.max(best, Math.hypot(b[0] - a[0], b[1] - a[1]) / d); }
  return best;
}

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
  const strokes = [], letters = [], hazards = [], rails = [], coins = [], segs = [], bins = new Map(), rounds = [], rbins = new Map();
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
  /** Is a disc of radius r fully on the track? */
  const inside = (x, y, r = 0) => {
    const list = bins.get(Math.floor(y / BIN)); if (!list) return false;
    const lim = (half - r) ** 2;
    for (const s of list) if (segDist2(x, y, s[0], s[1], s[2], s[3]) <= lim) return true;
    // Not inside any one stroke: where strokes meet, or by a softened point (js/corners.js), the disc
    // can still be all on paper. Check its centre and rim against the whole track.
    if (!paperAt(x, y)) return false;
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; if (!paperAt(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false; }
    return true;
  };
  /** Is (x, y) paper: on a stroke or on a rounded corner? */
  const paperAt = (x, y) => {
    for (const s of bins.get(Math.floor(y / BIN)) ?? []) if (segDist2(x, y, s[0], s[1], s[2], s[3]) <= half * half) return true;
    for (const f of rbins.get(Math.floor(y / BIN)) ?? []) if (inFillet(f, x, y)) return true;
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
      // Between encounters: an open plaza almost the width of the screen, room to move anywhere.
      const a = prev.exit, y0 = a[1] + PLAZA_IN, y1 = entry[1] - PLAZA_IN;
      addStroke({ pts: [a, [a[0], y0]], letter: i, link: true });
      for (let y = y0; y <= y1 + .1; y += (y1 - y0) / 3) addStroke({ pts: [[PLAZA_X, y], [WORLD_W - PLAZA_X, y]], letter: i, link: true });
      for (const x of [PLAZA_X, WORLD_W - PLAZA_X]) addStroke({ pts: [[x, y0], [x, y1]], letter: i, link: true }); // smooth sides
      addStroke({ pts: [[entry[0], y1], entry], letter: i, link: true });
    } else addStroke({ pts: [[entry[0], -600], entry], letter: i, link: true });
    for (const s of L.strokes) addStroke({ pts: s.map(P), letter: i, stub: isStub(s, L) });
    const own = segs.slice(-L.strokes.reduce((n, s) => n + s.length - 1, 0));
    for (const [cx, cy, rho] of CORNERS[L.id?.replace(/\d+$/, '')] ?? []) {
      const f = fillet(P([cx, cy]), own, half, rho); if (!f) { console.warn('no corner', L.id, cx, cy); continue; }
      rounds.push(f);
      const ys = [f.V[1], f.T1[1], f.T2[1]], lo = Math.floor((Math.min(...ys) - 2) / BIN), hi = Math.floor((Math.max(...ys) + 2) / BIN);
      for (let b = lo; b <= hi; b++) { if (!rbins.has(b)) rbins.set(b, []); rbins.get(b).push(f); }
    }
    const top = Math.max(exit[1], ...L.strokes.flat().map(p => P(p)[1]));
    const rec = { index: i, alpha, id: L.id, name: L.name, ch: L.ch, start: prev ? prev.end : 0, end: exit[1], top, base, entry, exit, hazards: [], coins: [] };
    letters.push(rec);
    for (const h of L.hazards) {
      if (h.t === 'rail') {
        const [ax, ay] = P(h.a), [bx, by] = P(h.b), r = { ax, ay, bx, by, letter: i }; rails.push(r);
        if (h.zone) {
          // The zone covers the middle of the rail, and only where this stroke is the nearest
          // track (so a stem that meets the diagonal at a junction is not part of the zone).
          const len = by - ay, z = { t: 'zone', letter: i, rail: r, fy0: ay + len * .14, fy1: ay + len * .86 };
          z.seg = segs.find(sg => Math.hypot(sg[0] - ax, sg[1] - ay) < 1 && Math.hypot(sg[2] - bx, sg[3] - by) < 1);
          z.covers = (x, y) => y >= z.fy0 && y <= z.fy1 && Math.abs(x - railX(r, y)) < half && nearest(x, y) === z.seg;
          r.zone = z; rec.hazards.push(z);
        }
        continue;
      }
      const w = { ...h, letter: i };
      if (h.y !== undefined) { w.wy = base + h.y * GRID_Y; w.wx0 = gx(h.x0); w.wx1 = gx(h.x1); }
      if (h.a) { w.wa = P(h.a); w.wb = P(h.b); }
      if (h.at) { w.wat = P(h.at); w.wlen = h.len * GRID; }
      if (h.t === 'dart') { [w.wx, w.wy] = P([h.x, h.y]); }
      if (h.t === 'laser') w.wgap = h.gapX === null ? null : gx(h.gapX);
      if (h.t === 'doorway') { w.wga = gx(h.ga); w.wgb = gx(h.gb); }
      if (h.t === 'block') { [w.wx, w.wy] = P([h.x, h.y]); }
      // Phases are authored relative to your arrival; convert to an absolute clock offset.
      const yy = w.wy ?? (w.wa ? (w.wa[1] + w.wb[1]) / 2 : h.t === 'pendulum' ? w.wat[1] - h.len : w.wat?.[1]);
      if (h.p) w.ph = h.ph - yy / BEAT / h.p;
      if (h.t === 'spin') w.ph = h.ph - yy / BEAT * h.sp;
      if (h.t === 'gate' || h.t === 'crush' || h.t === 'laser' || h.t === 'doorway') w.spans = spans(w.wy, w.wx0, w.wx1);
      if (h.t === 'cannon' || h.t === 'piston') {
        // A cannon covers one span, the widest in its range.
        const s = spans(w.wy, w.wx0, w.wx1).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0] ?? [0, 0];
        w.span = s; w.wall = h.side === 'L' ? s[0] : s[1]; w.dir = h.side === 'L' ? 1 : -1;
      }
      // Speed limit: nothing moving may cross the screen faster than MAX_TIP units/s at top speed
      // (fast blades read as unfair even when they are passable). Slow the period if needed; the
      // authored state at your arrival stays the same.
      if (h.p && TIPPED[h.t] && h.t !== 'cannon' && h.t !== 'laser') {
        const tip1 = tipPerBeat({ ...w, p: 1, ph: 0 }), pMin = tip1 * SPEED_MAX / BEAT / MAX_TIP;
        if (pMin > h.p) { w.p = Math.ceil(pMin * 10) / 10; w.ph = h.ph - yy / BEAT / w.p; }
      }
      rec.hazards.push(w);
    }
    hazards.push(...rec.hazards);
    rec.coins = [...L.coins.map(c => ({ c, big: false })), ...(L.big ?? []).map(c => ({ c, big: true }))]
      .map(({ c, big }) => { const [x, y] = P(c); return { x, y, big, letter: i }; });
    // Coin pairs: two coins at one height on opposite sides; both together pay a bonus.
    (L.pairs ?? []).forEach((pr, k) => {
      const a = { x: gx(pr.x0), y: base + pr.y * GRID_Y, big: false, letter: i, pair: `${i}:${k}` }, b = { ...a, x: gx(pr.x1) };
      a.mate = b; b.mate = a; rec.coins.push(a, b);
    });
    coins.push(...rec.coins);
    nearCache = new Map();
    return rec;
  }
  /** Hazards that can matter while you are on letter i. */
  function near(i) {
    if (!nearCache.has(i)) nearCache.set(i, [i - 1, i, i + 1].flatMap(k => letters[k]?.hazards ?? []));
    return nearCache.get(i);
  }
  return { strokes, letters, hazards, rails, coins, rounds, inside, paperAt, spans, nearest, addLetter, near };
}
