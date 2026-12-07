// The alphabet. Each letter is drawn as track on a 10-wide grid (y up) and is its own obstacle idea.
// Every route runs bottom to top: you can only travel upward, so parts of a letter that
// curl downward are print only, and short stubs off a route are coin pockets.
//
// Every letter is one hand-designed encounter: its shape, its hazards and its coins are fixed and
// play the same every time (only the order of letters is shuffled). See DESIGN.md for each recipe.
// Coordinates: x 0..10 across, y up in letter-grid units. Hazard phases are relative to your
// arrival: ph is the hazard's state when you reach its height (saw 0 = at a; crush 0 = open;
// cannon = fraction of a period since its last shot). `big` holds giant coins (worth 10).
//   gate(c, y, x0, x1)  beam you pass only in its colour (o = hold, b = let go)
//   zone(a, b)          rail inside a blue wash: you must let go and ride it.  rail(a, b) plain rail
//   saw(a, b, p, ph)    blade sliding a..b.   spin(at, len, turns/beat)   crush(y, x0, x1, p, ph, gap)
//                       (jaws close to leave `gap` units open in the middle)
//   cannon(c, y, side, x0, x1, p, ph)  wall cannon.   block(x, y, w, h)  solid block (world units)
const arc = (cx, cy, rx, ry, a0, a1) => {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 7)), pts = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return pts;
};
const gate = (c, y, x0 = -99, x1 = 99) => ({ t: 'gate', c, y, x0, x1 });
const rail = (a, b) => ({ t: 'rail', a, b });
// A blue zone on a rail: inside it you must be letting go, so you ride the rail through it.
const zone = (a, b) => ({ t: 'rail', a, b, zone: true });
const saw = (a, b = a, p = 3.5, ph = 0) => ({ t: 'saw', a, b, p, ph });
const spin = (at, len, sp = .1, ph = 0) => ({ t: 'spin', at, len, sp, ph });
const cannon = (c, y, side, x0 = -99, x1 = 99, p = 2.8, ph = 0) => ({ t: 'cannon', c, y, side, x0, x1, p, ph });
const crush = (y, x0 = -99, x1 = 99, p = 3.4, ph = 0, gap = 0) => ({ t: 'crush', y, x0, x1, p, ph, gap });
const block = (x, y, w = 52, h = 44) => ({ t: 'block', x, y, w, h });
const coins = (a, b, n) => Array.from({ length: n }, (_, i) => { const k = n === 1 ? .5 : i / (n - 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; });
const coinArc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = (a0 + (a1 - a0) * (n === 1 ? .5 : i / (n - 1))) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const fork = (y0, xs, y1) => xs.map(x => [[5, y0], [x, y1]]);        // split from centre into stems
const merge = (xs, y0, y1) => xs.map(x => [[x, y0], [5, y1]]);       // join stems back to centre

export const LETTERS = [
  { ch: 'A', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, 2]], [[1.8, 2], [8.2, 2]], [[1.8, 2], [5, 27], [5, 29]], [[8.2, 2], [5, 27]], [[2.85, 10.2], [7.15, 10.2]]],
    hazards: [gate('b', 6, -9, 5), gate('o', 6, 5, 99), gate('b', 19)],
    coins: [...coins([3.4, 10.2], [6.6, 10.2], 4), ...coins([2.4, 4.5], [3.0, 9], 2), ...coins([7.0, 13], [6.2, 19.5], 3), ...coins([5, 24], [5, 28], 3)] },

  { ch: 'B', h: 30, entry: [1.8, 0], exit: [1.8, 30],
    strokes: [[[1.8, 0], [1.8, 30]], [[1.8, 0], [5.2, 0], ...arc(5.2, 6.5, 3.2, 6.5, -90, 90), [1.8, 13]], [[1.8, 13], [5, 13], ...arc(5, 20.5, 3.4, 7.5, -90, 90), [1.8, 28]]],
    hazards: [gate('b', 5, -9, 3.4), gate('o', 9.5, -9, 3.4), gate('b', 20.5, -9, 3.4), saw([9.0, 17.5], [9.0, 23.5], 3.6)],
    coins: [...coinArc(5.2, 6.5, 3.2, 6.5, -60, 60, 5), ...coinArc(5, 20.5, 3.4, 7.5, -60, 60, 5)] },

  { ch: 'C', h: 28, entry: [5.2, 0], exit: [5.2, 28],
    strokes: [[[5.2, 0], [5.2, 1.5]], arc(5.2, 13.5, 3.6, 12, 38, 322), [[5.2, 25.5], [5.2, 28]]],
    hazards: [gate('b', 6.5), gate('o', 13.5), gate('b', 20.5)],
    coins: [...coinArc(5.2, 13.5, 3.6, 12, 200, 250, 3), ...coinArc(5.2, 13.5, 3.6, 12, 290, 320, 2), ...coinArc(5.2, 13.5, 3.6, 12, 110, 160, 3)] },

  { ch: 'D', h: 29, entry: [1.8, 0], exit: [1.8, 29],
    strokes: [[[1.8, 0], [1.8, 29]], [[1.8, 0], [4.4, 0], ...arc(4.4, 14, 4, 14, -90, 90), [1.8, 28]]],
    hazards: [gate('o', 10, -9, 4), cannon('b', 14, 'R', 5, 99, 2.6), gate('b', 25)],
    coins: [...coinArc(4.4, 14, 4, 14, -70, -25, 3), ...coinArc(4.4, 14, 4, 14, 25, 70, 3)] },

  { ch: 'E', h: 30, entry: [1.8, 0], exit: [1.8, 30],
    strokes: [[[1.8, 0], [1.8, 30]], [[1.8, 1], [8.4, 1]], [[1.8, 15], [7.4, 15]], [[1.8, 29], [8.4, 29]]],
    hazards: [gate('b', 7, -9, 4), gate('o', 22, -9, 4), saw([4.2, 15], [6.4, 15], 3.2)],
    coins: [[8, 1], [8, 29], [1.8, 4], [1.8, 17.5], ...coins([3.4, 15], [5.6, 15], 2)], big: [[7.2, 15]] },

  { ch: 'F', h: 30, entry: [1.8, 0], exit: [1.8, 30],
    strokes: [[[1.8, 0], [1.8, 30]], [[1.8, 15], [7.2, 15]], [[1.8, 28.5], [8.6, 28.5]]],
    hazards: [cannon('o', 6, 'L', -9, 4, 2.6), cannon('b', 15, 'R', -9, 99, 2.8, .5), gate('b', 22, -9, 4)],
    coins: [...coins([3.6, 15], [6.8, 15], 3), ...coins([1.8, 19], [1.8, 25], 3), ...coins([3.6, 28.5], [6.2, 28.5], 2)], big: [[8.3, 28.5]] },

  { ch: 'G', h: 29, entry: [5.2, 0], exit: [5.2, 29],
    strokes: [[[5.2, 0], [5.2, 2]], arc(5.2, 14, 3.6, 12, 30, 320), [[5.2, 26], [5.2, 29]], [[7.9, 5.6], [8.2, 12.5]], [[5.6, 12.5], [8.2, 12.5]]],
    hazards: [gate('b', 9, -9, 3.5), gate('o', 18, -9, 3.5), saw([8.55, 6.8], [8.55, 11.2], 3.6)],
    coins: [...coins([8.1, 7.2], [8.2, 11], 3), ...coinArc(5.2, 14, 3.6, 12, 110, 150, 3)], big: [[6.0, 12.5]] },

  { ch: 'H', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, .6]], ...fork(.6, [1.8, 8.2], 4), [[1.8, 4], [1.8, 25]], [[8.2, 4], [8.2, 25]], [[1.8, 14.5], [8.2, 14.5]], ...merge([1.8, 8.2], 25, 28.4), [[5, 28.4], [5, 29]]],
    hazards: [gate('b', 8, -9, 5), gate('o', 8, 5, 99), gate('o', 20, -9, 5), gate('b', 20, 5, 99)],
    coins: [...coins([3, 14.5], [7, 14.5], 4), ...coins([8.2, 11.5], [8.2, 17.5], 3)] },

  { ch: 'I', h: 27, entry: [5, 0], exit: [5, 27],
    strokes: [[[5, 0], [5, 27]], [[2, 1.5], [8, 1.5]], [[2, 25.5], [8, 25.5]]],
    hazards: [gate('b', 6), gate('o', 10.5), crush(18, -9, 99, 3.4, .1, 62)],
    coins: [[2.4, 1.5], [7.6, 1.5], [2.4, 25.5], [7.6, 25.5], ...coins([5, 11], [5, 13], 2), ...coins([5, 17.5], [5, 19.5], 2)] },

  { ch: 'J', h: 28, entry: [4, 0], exit: [6.6, 28],
    strokes: [[[4, 0], [4, 1.5]], arc(4, 7.5, 2.6, 6, 180, 360), [[6.6, 7.5], [6.6, 26.5]], [[2.8, 26.5], [8.8, 26.5]], [[6.6, 26.5], [6.6, 28]]],
    hazards: [cannon('b', 15, 'L', 5, 99, 2.8), gate('o', 21.5, 5, 9)],
    coins: [...coinArc(4, 7.5, 2.6, 6, 200, 250, 3), [3.2, 26.5], [8.4, 26.5]], big: [[1.5, 7.2]] },

  { ch: 'K', h: 30, entry: [5, 0], exit: [5, 30],
    strokes: [[[5, 0], [5, .6]], ...fork(.6, [1.8, 8.2], 2.5), [[1.8, 2.5], [1.8, 27.5]], [[8.2, 2.5], [1.8, 15]], [[1.8, 15], [8.2, 27.5]], ...merge([1.8, 8.2], 27.5, 29.4), [[5, 29.4], [5, 30]]],
    hazards: [zone([8.2, 2.5], [1.8, 15]), zone([1.8, 15], [8.2, 27.5]), gate('o', 8, -9, 3.2), crush(22, -9, 3.2, 3.4, .1)],
    coins: [...coins([7, 4.8], [3, 12.7], 4), ...coins([3, 17.3], [7, 25.2], 4)] },

  { ch: 'L', h: 27, entry: [1.8, 0], exit: [1.8, 27],
    strokes: [[[1.8, 0], [1.8, 27]], [[1.8, 1.5], [8.4, 1.5]]],
    hazards: [gate('b', 9, -9, 4), cannon('o', 15, 'R', -9, 4, 2.6), gate('b', 21, -9, 4)],
    coins: [...coins([7, 1.5], [3, 1.5], 4), ...coins([1.8, 23], [1.8, 26], 2)] },

  { ch: 'M', h: 31, entry: [5, 0], exit: [5, 31],
    strokes: [[[5, 0], [5, 12]], ...fork(0, [1.2, 8.8], 2.2), [[1.2, 2.2], [1.2, 28]], [[8.8, 2.2], [8.8, 28]], [[5, 12], [1.2, 28]], [[5, 12], [8.8, 28]], ...merge([1.2, 8.8], 28, 30.5), [[5, 30.5], [5, 31]]],
    hazards: [zone([5, 12], [1.2, 28]), zone([5, 12], [8.8, 28]), gate('o', 6, 4, 6), crush(10, -9, 2.6, 3.4, .1), crush(19, 7.4, 99, 3.4, .6)],
    coins: [...coins([5, 3], [5, 10], 4), ...coins([4.2, 15.5], [2.4, 23], 3), ...coins([5.8, 15.5], [7.6, 23], 3)] },

  { ch: 'N', h: 30, entry: [5, 0], exit: [5, 30],
    strokes: [[[5, 0], [5, .6]], ...fork(.6, [1.5, 8.5], 2.2), [[1.5, 2.2], [1.5, 27.8]], [[8.5, 2.2], [8.5, 27.8]], [[8.5, 2.2], [1.5, 27.8]], ...merge([1.5, 8.5], 27.8, 29.4), [[5, 29.4], [5, 30]]],
    hazards: [zone([8.5, 2.2], [1.5, 27.8]), saw([0.3, 9], [0.3, 15], 3.6), cannon('b', 15, 'R', 7.2, 99, 2.8)],
    coins: [...coins([6.9, 8], [3.1, 21.8], 5)] },

  { ch: 'O', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 2]], arc(5, 14, 3.4, 12, 0, 360), [[5, 26], [5, 28]]],
    hazards: [saw([0.15, 11], [0.15, 17], 3.6), saw([9.85, 11], [9.85, 17], 3.6, .5), gate('o', 8.5, -9, 5), gate('b', 8.5, 5, 99), gate('b', 19.5, -9, 5), gate('o', 19.5, 5, 99)],
    coins: [...coinArc(5, 14, 3.4, 12, 100, 150, 3), ...coinArc(5, 14, 3.4, 12, 30, 80, 3)] },

  { ch: 'P', h: 29, entry: [1.8, 0], exit: [1.8, 29],
    strokes: [[[1.8, 0], [1.8, 29]], [[1.8, 13], [5, 13], ...arc(5, 20.5, 3.4, 7.5, -90, 90), [1.8, 28]]],
    hazards: [cannon('b', 5, 'L', -9, 99, 2.6), cannon('o', 9.5, 'R', -9, 99, 2.6, .5), gate('b', 18, -9, 3.4), gate('o', 23.5, -9, 3.4)],
    coins: [...coinArc(5, 20.5, 3.4, 7.5, -60, 60, 5)] },

  { ch: 'Q', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, 2.5]], arc(5, 14.5, 3.4, 12, 0, 360), [[9.2, -.3], [6.3, 5.5]], [[5, 0], [9.2, -.3]], [[5, 26.5], [5, 29]]],
    hazards: [cannon('o', 11, 'L', -9, 3, 2.6), cannon('b', 17, 'R', 7, 99, 2.6, .5), gate('b', 14.5, -9, 3)],
    coins: [...coins([8.6, 1], [7, 4.4], 3), ...coinArc(5, 14.5, 3.4, 12, -20, 20, 3)] },

  { ch: 'R', h: 30, entry: [5, 0], exit: [1.8, 30],
    strokes: [[[5, 0], [5, .6]], ...fork(.6, [1.8, 8.4], 2.2), [[1.8, 2.2], [1.8, 30]], [[1.8, 14.5], [4.8, 14.5], ...arc(4.8, 21.5, 3.4, 7, -90, 90), [1.8, 28.5]], [[8.4, 2.2], [4.8, 14.5]]],
    hazards: [zone([8.4, 2.2], [4.8, 14.5]), gate('o', 6, -9, 3.4), gate('b', 22, -9, 3.4), saw([8.75, 18.5], [8.75, 24.5], 3.6)],
    coins: [...coins([7.4, 5.6], [5.6, 11.8], 3), ...coinArc(4.8, 21.5, 3.4, 7, -50, 50, 4)] },

  { ch: 'S', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, 1.5]], arc(5, 7.5, 3.4, 6, -160, 90), arc(5, 20.5, 3.4, 7, 270, 90).concat(arc(5, 20.5, 3.4, 7, 90, 30)), [[5, 27.5], [5, 29]]],
    hazards: [cannon('b', 4, 'L', -9, 5, 2.6), gate('o', 13.5), cannon('b', 20.5, 'R', -9, 99, 2.6, .5)],
    coins: [...coinArc(5, 7.5, 3.4, 6, -150, -110, 2), ...coinArc(5, 7.5, 3.4, 6, 20, 70, 3), ...coinArc(5, 20.5, 3.4, 7, 200, 160, 3)] },

  { ch: 'T', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 28]], [[1, 26.2], [9, 26.2]]],
    hazards: [gate('b', 6), gate('o', 10.5), saw([3.85, 13], [3.85, 16], 3.6), saw([6.15, 18.5], [6.15, 21.5], 3.6, .5)],
    coins: [[1.4, 26.2], [8.6, 26.2], ...coins([5, 2], [5, 4.5], 2)] },

  { ch: 'U', h: 31, entry: [5, 0], exit: [5, 31],
    strokes: [[[5, 0], [5, 1.5]], [[1.8, 26], [1.8, 6], ...arc(5, 6, 3.2, 4.5, 180, 360), [8.2, 26]], ...merge([1.8, 8.2], 26, 30.3), [[5, 30.3], [5, 31]]],
    hazards: [gate('b', 11, -9, 5), gate('o', 19, -9, 5), cannon('o', 11, 'R', 5, 99, 2.6), cannon('b', 19, 'R', 5, 99, 2.6, .5)],
    coins: [...coinArc(5, 6, 3.2, 4.5, 200, 250, 2), ...coinArc(5, 6, 3.2, 4.5, 290, 340, 2), ...coins([8.2, 13], [8.2, 17], 3)] },

  { ch: 'V', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [1.5, 27.5]], [[5, 0], [8.5, 27.5]], ...merge([1.5, 8.5], 27.5, 29)],
    hazards: [zone([5, 0], [1.5, 27.5]), rail([5, 0], [8.5, 27.5]), cannon('b', 13, 'R', 5.5, 99, 2.6), gate('o', 22, 5, 99)],
    coins: [...coins([6.4, 11], [7.6, 20.5], 4)] },

  { ch: 'W', h: 22.5, entry: [5, 0], exit: [5, 22.5],
    strokes: [[[5, 0], [3, 1.12]], [[5, 0], [7, 1.12]], [[3, 1.12], [0.9, 21]], [[3, 1.12], [5, 13.5]], [[7, 1.12], [5, 13.5]], [[7, 1.12], [9.1, 21]], ...merge([0.9, 9.1], 21, 22.5)],
    hazards: [zone([3, 1.12], [0.9, 21]), zone([7, 1.12], [9.1, 21])],
    coins: [...coins([3.7, 5.62], [4.6, 11.25], 3), ...coins([6.3, 5.62], [5.4, 11.25], 2)], big: [[5, 12.6]] },

  { ch: 'X', h: 30, entry: [5, 0], exit: [5, 30],
    strokes: [...fork(0, [1.5, 8.5], 1.5), [[1.5, 1.5], [5, 15], [8.5, 28.5]], [[8.5, 1.5], [5, 15], [1.5, 28.5]], arc(5, 15, 1.4, 1.4, 0, 360), ...merge([1.5, 8.5], 28.5, 30)],
    hazards: [zone([1.5, 1.5], [5, 15]), zone([8.5, 1.5], [5, 15]), zone([5, 15], [8.5, 28.5]), zone([5, 15], [1.5, 28.5])],
    coins: [...coins([2.3, 4.5], [3.4, 9], 2), ...coins([7.7, 4.5], [6.6, 9], 2), ...coins([3.4, 21], [2.3, 25.5], 2), ...coins([6.6, 21], [7.7, 25.5], 2)] },

  { ch: 'Y', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, 14]], [[5, 14], [1.5, 27.5]], [[5, 14], [8.5, 27.5]], ...merge([1.5, 8.5], 27.5, 29)],
    hazards: [zone([5, 14], [1.5, 27.5]), rail([5, 14], [8.5, 27.5]), crush(7, -9, 99, 3.4, .1, 62), gate('o', 22, 5, 99)],
    coins: [...coins([5, 2], [5, 4.5], 2), ...coins([5, 9.5], [5, 12], 2), ...coins([4, 17.5], [2.6, 24], 3)], big: [[2.2, 25.2]] },

  { ch: 'Z', h: 29, entry: [1.2, 0], exit: [8.8, 29],
    strokes: [[[1.2, 0], [1.2, 1.2]], [[1.2, 1.2], [8.8, 1.2]], [[1.2, 1.2], [8.8, 27.2]], [[8.8, 27.2], [1.2, 27.2]], [[8.8, 27.2], [8.8, 29]]],
    hazards: [zone([1.2, 1.2], [8.8, 27.2]), cannon('o', 27.2, 'R', -9, 99, 2.8, .5)],
    coins: [...coins([3, 1.2], [8.2, 1.2], 4), ...coins([2.1, 4.3], [7.9, 24.1], 6), [2, 27.2]] },
];
