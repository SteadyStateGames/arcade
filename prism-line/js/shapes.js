// The prism shapes: non-letter encounters drawn from light and optics. Same grid as the letters
// (x 0..10 across, y up). Every route runs bottom to top; short stubs are treasure pockets.
// Recipes live in js/recipes/shapes-*.js.
import { arc, fork, merge } from './kit.js';

const wave = (x0, amp, y0, y1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + amp * Math.sin(2 * Math.PI * t), y0 + (y1 - y0) * t]; });
const lens = (side, y0, y1, w, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [5 + side * w * Math.sin(Math.PI * t), y0 + (y1 - y0) * t]; });

export const SHAPE_GEOMETRY = [
  { id: 'prism', title: 'Prism', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 1.5]], [[0.8, 1.5], [9.2, 1.5]], [[1.4, 1.5], [5, 26]], [[8.6, 1.5], [5, 26]], [[5, 26], [5, 28]], [[2.4, 8], [7.0, 14]]] },
  { id: 'gem', title: 'Gem', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 1.5]], [[5, 1.5], [1, 11]], [[5, 1.5], [9, 11]], [[0.4, 11], [9.6, 11]], [[1, 11], [5, 26.5]], [[9, 11], [5, 26.5]], [[5, 26.5], [5, 28]]] },
  { id: 'lens', title: 'Lens', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 1.5]], lens(-1, 1.5, 26.5, 3.6), lens(1, 1.5, 26.5, 3.6), [[0.2, 14], [9.8, 14]], [[5, 26.5], [5, 28]]] },
  { id: 'hex', title: 'Crystal', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 1]], [[5, 1], [1.4, 6], [1.4, 21], [5, 26], [8.6, 21], [8.6, 6], [5, 1]], [[1.4, 13.5], [8.6, 13.5]], [[5, 26], [5, 28]]] },
  { id: 'spectrum', title: 'Spectrum', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 5]], [[5, 5], [1.4, 24]], [[5, 5], [5, 24]], [[5, 5], [8.6, 24]], [[1.4, 24], [8.6, 24]], [[5, 24], [5, 28]]] },
  { id: 'focus', title: 'Focus', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 2]], [[1.4, 2], [8.6, 2]], [[1.4, 2], [5, 21]], [[5, 2], [5, 21]], [[8.6, 2], [5, 21]], [[5, 21], [5, 28]]] },
  { id: 'mirror', title: 'Mirror', h: 30, entry: [5, 0], exit: [5, 30],
    strokes: [[[5, 0], [5, 1.5], [8.4, 4], [1.6, 15], [8.4, 26], [5, 28.5], [5, 30]], [[8.4, 4], [9.4, 2.2]], [[1.6, 15], [0.4, 15]]] },
  { id: 'sparkle', title: 'Sparkle', h: 28, entry: [5, 0], exit: [5, 28],
    strokes: [[[5, 0], [5, 1.5], [6.4, 11.5], [9.6, 14], [6.4, 16.5], [5, 26.5], [5, 28]], [[5, 1.5], [3.6, 11.5], [0.4, 14], [3.6, 16.5], [5, 26.5]]] },
  { id: 'waveguide', title: 'Waveguide', h: 30, entry: [5, 0], exit: [5, 30],
    strokes: [[[5, 0], [5, 1]], ...fork(1, [2.8, 7.2], 3), wave(2.8, 1.8, 3, 27), wave(7.2, 1.8, 3, 27), ...merge([2.8, 7.2], 27, 29), [[5, 29], [5, 30]]] },
  { id: 'splitter', title: 'Splitter', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, .6]], ...fork(.6, [1.8, 8.2], 3), [[1.8, 3], [1.8, 26]], [[8.2, 3], [8.2, 26]], [[1.8, 10], [8.2, 10]], [[1.8, 19], [8.2, 19]], ...merge([1.8, 8.2], 26, 28.4), [[5, 28.4], [5, 29]]] },
  { id: 'braid', title: 'Braid', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [...fork(0, [2, 8], 1.5), [[2, 1.5], [8, 14.5], [2, 27.5]], [[8, 1.5], [2, 14.5], [8, 27.5]], ...merge([2, 8], 27.5, 29)] },
  { id: 'hourglass', title: 'Hourglass', h: 29, entry: [5, 0], exit: [5, 29],
    strokes: [[[5, 0], [5, 1.5]], [[0.6, 1.5], [9.4, 1.5]], [[1.4, 1.5], [5, 14.5]], [[8.6, 1.5], [5, 14.5]], [[5, 14.5], [1.4, 27.5]], [[5, 14.5], [8.6, 27.5]], [[0.6, 27.5], [9.4, 27.5]], [[5, 27.5], [5, 29]]] },
];
void arc;
import { RECIPES as SA, GEOMETRY as GA } from './recipes/shapes-a.js';
import { RECIPES as SB } from './recipes/shapes-b.js';
export const SHAPES = SHAPE_GEOMETRY.map(S => ({ ...S, ...(GA[S.id] ?? {}), recipes: SA[S.id] ?? SB[S.id] ?? [] }));
