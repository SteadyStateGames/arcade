// Building blocks for authoring encounters. Coordinates: x 0..10 across, y up, in grid units
// (one unit is GRID across and GRID_Y up in the world). Hazard phases are relative to your
// arrival: ph is the hazard's state when you reach its height (saw 0 = at a; crush/piston 0 =
// open; laser 0 = just switched off; cannon = fraction of a period since its last shot).
export const arc = (cx, cy, rx, ry, a0, a1) => {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 7)), pts = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return pts;
};
export const fork = (y0, xs, y1, x = 5) => xs.map(xx => [[x, y0], [xx, y1]]);   // split from one point into stems
export const merge = (xs, y0, y1, x = 5) => xs.map(xx => [[xx, y0], [x, y1]]);  // join stems back to one point

/** Beam you pass only in its colour (o = hold, b = let go), across x0..x1. */
export const gate = (c, y, x0 = -99, x1 = 99) => ({ t: 'gate', c, y, x0, x1 });
/** Dotted rail: let go on it and you ride it. */
export const rail = (a, b) => ({ t: 'rail', a, b });
/** Rail inside a blue wash: you must let go and ride it. */
export const zone = (a, b) => ({ t: 'rail', a, b, zone: true });
/** Blade sliding between a and b; r is its radius in world units (21 normal, up to ~48 big). */
export const saw = (a, b = a, p = 3.5, ph = 0, r) => ({ t: 'saw', a, b, p, ph, ...(r ? { r } : {}) });
/** Wall across the track with an opening `gapW` world units wide whose middle glides between grid
 *  x a and b. Go through the opening. */
export const doorway = (y, gapW, a, b, p = 4, ph = 0, thick = 28) => ({ t: 'doorway', y, x0: -99, x1: 99, gapW, ga: a, gb: b, p, ph, thick });
/** Bar spinning about its middle. */
export const spin = (at, len, sp = .1, ph = 0) => ({ t: 'spin', at, len, sp, ph });
/** Wall cannon firing orange or blue shots across the track. */
export const cannon = (c, y, side, x0 = -99, x1 = 99, p = 2.8, ph = 0) => ({ t: 'cannon', c, y, side, x0, x1, p, ph });
/** Jaws closing from both walls, leaving `gap` units open in the middle at full close. */
export const crush = (y, x0 = -99, x1 = 99, p = 3.4, ph = 0, gap = 0) => ({ t: 'crush', y, x0, x1, p, ph, gap });
/** Ram from one wall, reaching `reach` of the way across at full stroke. */
export const piston = (y, side, x0 = -99, x1 = 99, reach = .6, p = 3, ph = 0) => ({ t: 'piston', y, side, x0, x1, reach, p, ph });
/** Charged beam: lethal in any colour while lit (the last `on` of each period), with an opening
 *  `gapW` world units wide at grid x `gapX` (null for no opening). It flickers before it lights. */
export const laser = (y, x0, x1, gapX, gapW = 76, p = 3.2, ph = 0, on = .38) => ({ t: 'laser', y, x0, x1, gapX, gapW, p, ph, on });
/** Solid block (size in world units). */
export const block = (x, y, w = 52, h = 44) => ({ t: 'block', x, y, w, h });
/** Sliding door: a block gliding between a and b. */
export const slider = (a, b, w = 64, h = 36, p = 3.6, ph = 0) => ({ t: 'slider', a, b, w, h, p, ph });
/** Weight swinging on an arm from a pivot above it; only the weight is dangerous. */
export const pendulum = (at, len, amp = 55, p = 3.2, ph = 0) => ({ t: 'pendulum', at, len, amp, p, ph });
/** Arm swinging from a pivot on the wall, `base` ± `amp` degrees (0 = pointing right, 90 = up). */
export const wiper = (at, len, base, amp, p = 3.2, ph = 0) => ({ t: 'wiper', at, len, base, amp, p, ph });
/** Dart: as you approach it follows your column, then freezes its aim (a warning line) 340 units
 *  ahead of you and fires straight down at 170. Keep other hazards out of the 420 units below it. Step aside. The only hazard that reacts to you. */
export const dart = (x, y) => ({ t: 'dart', x, y });

export const coins = (a, b, n) => Array.from({ length: n }, (_, i) => { const k = n === 1 ? .5 : i / (n - 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; });
export const coinArc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = (a0 + (a1 - a0) * (n === 1 ? .5 : i / (n - 1))) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
/** Two coins on opposite sides of the track at the same height: grab both for a bonus. */
export const pair = (y, x0, x1) => ({ y, x0, x1 });
