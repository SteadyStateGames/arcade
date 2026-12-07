// Recipes for prism shapes (see js/shapes.js for their geometry and DESIGN.md for the rules).
// r1 teaches the shape, r2 joins the deal from encounter 10, r3 from 22, r4 from 34 (top speed).
import { gate, rail, zone, saw, cannon, crush, piston, laser, block, slider, pendulum, wiper, dart, coins, coinArc, pair } from '../kit.js';
void coinArc;

// Mirror: a zigzag of two long diagonal legs. Rails on the legs: let go and the dot bounces along them.
const L1 = [[8.4, 4], [1.6, 15]], L2 = [[1.6, 15], [8.4, 26]];
const mirror = [
  { name: 'Ride the mirrors',
    hazards: [rail(...L1), rail(...L2), gate('b', 9.5), gate('b', 20.5)],
    coins: [...coins([7.2, 6], [3.4, 12.2], 4), ...coins([3.4, 17.8], [7.2, 24], 4)], big: [[0.7, 15]] },
  { name: 'Bounce, grab, bounce',
    hazards: [zone(...L1), rail(...L2), cannon('o', 20.5, 'R', -9, 99, 2.6), gate('b', 24.5)],
    coins: [...coins([7.2, 6], [3.4, 12.2], 4), ...coins([3.0, 17.2], [4.4, 19.4], 2)] },
  { name: 'Pendulum mirrors',
    hazards: [rail(...L1), rail(...L2), pendulum([6.8, 13.97], 85, 30, 3.2), pendulum([3.2, 24.97], 85, 30, 3.2, .5)],
    coins: [...coins([7.6, 5.3], [6.6, 7], 2), ...coins([3.4, 17.8], [5.2, 20.7], 3), [7.6, 24.6]], big: [[9.2, 2.6]] },
  { name: 'Ride, then thread',
    hazards: [zone(...L1), cannon('b', 9.5, 'L', -9, 99, 2.6), laser(18, -9, 99, 2.9, 76, 3.2), laser(23, -9, 99, 7.3, 76, 3.2, .5)],
    coins: [...coins([7.2, 6], [3.4, 12.2], 4), [2.9, 18], [7.3, 23]] },
];

// Sparkle: a four-point star. A wide body top and bottom, a spike out to each side (pockets).
const sparkle = [
  { name: 'Star points',
    hazards: [gate('b', 4), block(5, 10.2, 44, 40), gate('b', 22)],
    coins: [...coins([5, 2.5], [5, 4.5], 2), [3.7, 9.5], [6.3, 9.5], ...coins([7.4, 12.6], [8.4, 13.4], 2), ...coins([5, 19], [5, 25], 3)], big: [[9.3, 14]] },
  { name: 'Slider in the body',
    hazards: [gate('b', 4), slider([3.6, 9], [6.4, 9], 44, 34, 3.2), gate('o', 20.5), gate('b', 25)],
    coins: [...coins([5, 19], [5, 23], 2)], pairs: [pair(9, 3.4, 6.6), pair(14, 1.2, 8.8)] },
  { name: 'Guarded points',
    hazards: [piston(5, 'L', -9, 99, .5, 3), saw([7.0, 12.2], [8.9, 13.7], 3.2), saw([3.0, 12.2], [1.1, 13.7], 3.2, .5), cannon('b', 21, 'R', -9, 99, 2.6), gate('b', 25)],
    coins: [...coins([5.6, 3], [5.6, 8], 3), ...coins([5, 18], [5, 24], 3)], big: [[9.3, 14], [0.7, 14]] },
  { name: 'Pendulum heart',
    hazards: [cannon('b', 4.5, 'L', -9, 99, 2.6), pendulum([5, 16], 105, 50, 3), laser(21.5, -9, 99, 5, 76, 3.2, .3)],
    coins: [...coins([5, 2.5], [5, 6], 3), ...coins([5, 20], [5, 25], 3)], big: [[0.7, 14]] },
];

// Waveguide: two wavy lanes side by side. Pick a lane at the fork; they only meet again at the top.
const waveguide = [
  { name: 'Two guides',
    hazards: [gate('b', 9, -9, 6.8), gate('o', 9, 6.8, 99), gate('b', 21, -9, 3.2), gate('b', 15, 5, 99)],
    coins: [...coins([4.07, 6], [4.07, 12], 2), [2.8, 15], [1.0, 21], [8.47, 6], [7.2, 15], [5.4, 21], [5.93, 24]] },
  { name: 'Wave pistons',
    hazards: [piston(9, 'L', -9, 6.8, .5, 3), piston(9, 'R', 6.8, 99, .5, 3, .5), gate('b', 15), piston(21, 'R', -9, 3.2, .5, 3), piston(21, 'L', 3.2, 99, .5, 3, .5)],
    coins: [[4.07, 6], [8.47, 6], [2.8, 15], [7.2, 15], [1.53, 24], [5.93, 24]] },
  { name: 'Blades or the cannon',
    hazards: [saw([5.5, 8], [5.5, 12], 3.4, .5), saw([-0.05, 17], [-0.05, 24], 3.4), cannon('b', 12, 'R', 6.3, 99, 2.6), gate('o', 21, 3.2, 99), gate('b', 25.5, 4.31, 99)],
    coins: [[3.8, 9.5], [1.5, 15], [1.5, 21], [8.47, 6], [7.2, 15], [5.4, 21]] },
  { name: 'Lasers, then the dart',
    hazards: [laser(5, -9, 5.9, 3.9, 76, 3.2), laser(9.5, 6.8, 99, 8.6, 76, 3.2, .5), dart(5, 29.5)],
    coins: [[3.9, 5], [8.6, 9.5], [2.8, 15], [7.2, 15], [1.53, 24], [5.93, 24]] },
];

// Splitter: two stems joined by two rungs, like a ladder. Switch stems on a rung.
const splitter = [
  { name: 'Rung sprint',
    hazards: [gate('b', 6, -9, 5), gate('o', 6, 5, 99), gate('b', 14.5), gate('b', 23.5)],
    coins: [[1.8, 4.5], [8.2, 4.5], [1.8, 23.5], [8.2, 23.5]], pairs: [pair(10, 1.6, 8.4), pair(19, 1.6, 8.4)] },
  { name: 'Rung sliders',
    hazards: [gate('b', 6), slider([1.8, 10], [5, 10], 50, 30, 3.6), gate('b', 14.5), slider([8.2, 19], [5, 19], 50, 30, 3.6, .5), gate('o', 23.5, -9, 5), gate('b', 23.5, 5, 99)],
    coins: [...coins([3.5, 10], [6.5, 10], 3), ...coins([3.5, 19], [6.5, 19], 3)] },
  { name: 'Cross for the light',
    hazards: [laser(14.5, -9, 99, 1.3, 70, 3.2), laser(23.5, -9, 99, 8.7, 70, 3.2, .5), wiper([5, 19], 80, 90, 60, 3.4)],
    coins: [[1.8, 6], [8.2, 6], ...coins([3.5, 10], [6.5, 10], 2), ...coins([3.5, 19], [6.5, 19], 2)] },
  { name: 'Jaws, ram, then the dart',
    hazards: [crush(6, -9, 5, 3.4, .1, 50), piston(6, 'R', 5, 99, .55, 3, .5), dart(5, 27.5)],
    coins: [[1.8, 4], [8.2, 4], [1.8, 14.5], [8.2, 14.5]], pairs: [pair(10, 1.6, 8.4)] },
];

// Braid: two lanes crossing twice around a small island in the middle.
const braid = [
  { name: 'Around the knot',
    hazards: [gate('b', 5), gate('b', 14.5, -9, 5), gate('o', 14.5, 5, 99), gate('b', 24)],
    coins: [...coins([5, 2.5], [5, 8], 3), [2, 14.5], [8, 14.5], ...coins([5, 19], [5, 23], 2)] },
  { name: 'Pendulums outside',
    hazards: [pendulum([0.3, 19.5], 95, 30, 3), pendulum([9.7, 19.5], 95, 30, 3, .5)],
    coins: [[5, 6], [2.8, 12], [7.2, 12], [2.8, 17], [7.2, 17], [5, 22]] },
  { name: 'Cannons round the knot',
    hazards: [piston(5, 'L', -9, 99, .42, 3), piston(5, 'R', -9, 99, .42, 3, .5), cannon('b', 14.5, 'L', -9, 5, 2.6), cannon('o', 14.5, 'R', 5, 99, 2.6, .5), gate('b', 24)],
    coins: [[5, 5], [2, 14.5], [8, 14.5], ...coins([5, 19], [5, 23], 2)] },
  { name: 'Wiper and lasers',
    hazards: [laser(8, -9, 99, 5, 76, 3.2), wiper([5, 14.5], 70, -90, 40, 3, .7), laser(23, -9, 99, 4.1, 76, 3.2, .5)],
    coins: [[5, 8], [3.0, 10], [7.0, 10], [2, 14.5], [8, 14.5], [4.1, 23]] },
];

// Hourglass: two lanes squeeze into one waist and split again. Bars top and bottom.
const hourglass = [
  { name: 'Pick a side',
    hazards: [gate('b', 5, -9, 5), gate('o', 5, 5, 99), gate('b', 24.5)],
    coins: [[2.4, 5], [7.6, 5], ...coins([5, 11], [5, 18], 3), [2.4, 24.5], [7.6, 24.5]], big: [[0.5, 1.5]] },
  { name: 'Waist jaws',
    hazards: [gate('b', 5), crush(14.5, -9, 99, 3.4, .1, 62), piston(24, 'L', -9, 5, .5, 3), piston(24, 'R', 5, 99, .5, 3, .5)],
    coins: [[5, 12], [5, 14.5], [5, 17], [2.6, 24], [7.4, 24]], pairs: [pair(1.5, 1.0, 9.0)] },
  { name: 'Pendulum and slider',
    hazards: [gate('b', 5), pendulum([5, 16], 114, 50, 3), slider([4.3, 20], [5.7, 20], 44, 30, 3.2, .5), cannon('b', 24.5, 'L', -9, 99, 2.6)],
    coins: [[2.4, 5], [7.6, 5], [5, 14.5], [3.6, 22], [6.4, 22]], big: [[9.35, 27.5]] },
  { name: 'Dart, laser, wipers',
    hazards: [dart(5, 15.5), laser(16.5, -9, 99, 4.4, 76, 3.2), wiper([5, 23.5], 60, 160, 20, 3), wiper([5, 23.5], 60, 20, 20, 3, .5)],
    coins: [[2.4, 5], [7.6, 5], [4.4, 16.5], [1.9, 24], [8.1, 24]] },
];

export const RECIPES = { mirror, sparkle, waveguide, splitter, braid, hourglass };
