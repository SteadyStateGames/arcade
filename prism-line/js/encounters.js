// Every encounter in the game: the 26 letters and the prism shapes, each with its recipes.
// A family is one track shape; a recipe is one fixed set of hazards and coins on it. An
// encounter (family + recipe) always plays the same; only the order is shuffled.
import { LETTERS } from './letters.js';
import { SHAPES } from './shapes.js';
import { FIELDS } from './fields.js';

export const FAMILIES = [
  ...LETTERS.map(L => ({ ...L, id: L.ch, kind: 'letter', title: L.ch })),
  ...SHAPES.map(S => ({ ...S, kind: 'shape' })),
  ...FIELDS.map(S => ({ ...S, kind: 'field' })),
].filter(F => F.recipes.length);
export const ENCOUNTERS = FAMILIES.flatMap((F, family) => F.recipes.map((r, v) => ({
  id: `${F.id}${v + 1}`, family, v, kind: F.kind, ch: F.ch, title: F.title, h: F.h, entry: F.entry, exit: F.exit, strokes: F.strokes,
  name: r.name, hazards: r.hazards ?? [], coins: r.coins ?? [], big: r.big, pairs: r.pairs,
})));
export const byId = id => ENCOUNTERS.find(E => E.id === id);
/** Recipe v of a family first appears this many encounters into a run (v1 from the start). */
export const VARIANT_FROM = [0, 10, 22, 34];

/** Is this stroke only a short straight lead into or out of the shape (not part of the shape)? */
export const isStub = (st, F) => st.length === 2 && st[0][0] === st[1][0] && Math.abs(st[1][1] - st[0][1]) <= 5
  && st.some(p => (p[0] === F.entry[0] && p[1] === F.entry[1]) || (p[0] === F.exit[0] && p[1] === F.exit[1]));
