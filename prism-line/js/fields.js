// Open fields: wide arenas almost the width of the screen, where the danger is big moving things
// (big blades, moving doorways, long pendulums, sliding walls) rather than tight walls.
// Built from stacked rows of track so the whole area is open.
import { saw, doorway, pendulum, wiper, slider, cannon, gate, laser, coins, pair } from './kit.js';

const rows = (y0, y1, width, step = 2.4) => {
  const out = [], left = [], right = [];
  for (let y = y0; y <= y1 + 1e-6; y += step) { const w = width(y); out.push([[5 - w, y], [5 + w, y]]); left.push([5 - w, y]); right.push([5 + w, y]); }
  return [...out, left, right]; // the two sides as strokes too, so the edges are smooth
};
const stems = h => [[[5, 0], [5, 2.5]], [[5, h - 2.5], [5, h]]];

const FIELD_H = 28, POOL_H = 28, DELTA_H = 28;
export const FIELDS = [
  { id: 'field', title: 'Field', h: FIELD_H, entry: [5, 0], exit: [5, FIELD_H],
    strokes: [...stems(FIELD_H), ...rows(2.5, FIELD_H - 2.5, () => 4.1)],
    recipes: [
      { name: 'Big blades',
        hazards: [saw([0.6, 9], [9.4, 9], 4.2, 0, 46), saw([9.4, 19], [0.6, 19], 4.2, .5, 46)],
        coins: [...coins([2, 5], [8, 5], 4), ...coins([8, 14], [2, 14], 4), ...coins([2, 23.5], [8, 23.5], 4)] },
      { name: 'Moving doorways',
        hazards: [doorway(8, 130, 2, 8, 4.4), doorway(15.5, 130, 8, 2, 4.4, .25), doorway(23, 130, 2, 8, 4.4, .5)],
        coins: [...coins([5, 4], [5, 6], 2), ...coins([5, 11], [5, 13], 2), ...coins([5, 18.5], [5, 20.5], 2)], pairs: [pair(11.8, 0.4, 9.6), pair(19.3, 0.4, 9.6)] },
      { name: 'Pendulum hall',
        hazards: [pendulum([3, 25], 230, 50, 4.6), pendulum([7, 25], 230, 50, 4.6, .5), gate('b', 4.5)],
        coins: [...coins([1, 8], [9, 8], 5), ...coins([5, 12], [5, 20], 3)] },
      { name: 'Blades and doors',
        hazards: [doorway(7, 120, 1.5, 8.5, 4.4), saw([0.6, 14.5], [9.4, 14.5], 4.4, .3, 44), doorway(22, 120, 8.5, 1.5, 4.4, .6)],
        coins: [...coins([5, 3.5], [5, 5], 2), ...coins([2, 18.5], [8, 18.5], 4), [5, 25]] },
    ] },
  { id: 'pool', title: 'Pool', h: POOL_H, entry: [5, 0], exit: [5, POOL_H],
    strokes: [...stems(POOL_H), ...rows(2.5, POOL_H - 2.5, y => 1.2 + 2.9 * Math.sqrt(Math.max(0, 1 - ((y - POOL_H / 2) / 12) ** 2)))],
    recipes: [
      { name: 'Crossing blades',
        hazards: [saw([1.3, 7], [8.7, 21], 4.6, 0, 40), saw([8.7, 7], [1.3, 21], 4.6, .5, 40)],
        coins: [...coins([1.5, 14], [8.5, 14], 5), [5, 4], [5, 24]] },
      { name: 'Sliding walls',
        hazards: [slider([2.6, 8], [7.4, 8], 120, 30, 4.2), slider([7.4, 14.5], [2.6, 14.5], 130, 30, 4.2, .5), slider([2.6, 21], [7.4, 21], 120, 30, 4.2)],
        coins: [...coins([5, 4], [5, 5.5], 2), [1.2, 11], [8.8, 11], [1.2, 17], [8.8, 17], [5, 23.5]] },
      { name: 'Wall wipers',
        hazards: [wiper([0.3, 8.5], 150, 10, 30, 4.2), wiper([9.7, 18.5], 150, 170, 30, 4.2, .5), gate('b', 24)],
        coins: [...coins([7, 7], [7, 11], 3), ...coins([3, 16], [3, 20], 3)] },
      { name: 'Crossfire pool',
        hazards: [cannon('b', 8, 'L', -9, 99, 2.4), cannon('o', 13, 'R', -9, 99, 2.4, .5), saw([1.3, 19], [8.7, 19], 4.4, 0, 40)],
        coins: [...coins([2, 10.5], [8, 10.5], 4), [5, 15.5], [5, 23.5]] },
    ] },
  { id: 'delta', title: 'Delta', h: DELTA_H, entry: [5, 0], exit: [5, DELTA_H],
    strokes: [...stems(DELTA_H), ...rows(2.5, DELTA_H - 2.5, y => 1.4 + 2.7 * Math.min(1, (y - 2.5) / 14))],
    recipes: [
      { name: 'Open delta',
        hazards: [saw([3.2, 9], [6.8, 9], 4, 0, 36), saw([0.8, 18], [9.2, 18], 4.6, .5, 46), gate('b', 24.5)],
        coins: [...coins([2, 13.5], [8, 13.5], 4), ...coins([1, 22], [9, 22], 5)] },
      { name: 'Doorway climb',
        hazards: [doorway(7.5, 130, 3.8, 6.2, 4), doorway(14.5, 135, 2.6, 7.4, 4.4, .25), doorway(21.5, 135, 7.4, 2.6, 4.4, .5)],
        coins: [...coins([5, 4.5], [5, 5.5], 2), ...coins([5, 10.5], [5, 12], 2), ...coins([5, 17.5], [5, 19], 2), [5, 24.5]] },
      { name: 'Pendulum delta',
        hazards: [pendulum([5, 25.5], 250, 48, 4.8), slider([3.6, 8], [6.4, 8], 70, 30, 3.8)],
        coins: [...coins([1, 15], [9, 15], 5), [5, 4.5], [5, 11]] },
      { name: 'Everything moving',
        hazards: [laser(6.5, -9, 99, 5, 90, 3.2), slider([1, 13], [9, 13], 120, 30, 4.4), saw([9.2, 20], [0.8, 20], 4.6, .4, 44)],
        coins: [...coins([5, 3.5], [5, 5], 2), ...coins([2, 16.5], [8, 16.5], 4), [5, 24.5]] },
    ] },
];
