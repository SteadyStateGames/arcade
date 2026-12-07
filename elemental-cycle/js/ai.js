// The computer opponent. Works for either side, so the sims can play it against itself.
import { H, W, BRIDGES, CARDS, formBeats, elementMult } from './data.js';
import { hand, play } from './sim.js';

// The ladder: each opponent reacts faster, counters better and pushes earlier.
export const OPPONENTS = [
  { react: 1.7, skill: 0.35, pushAt: 10, support: 0.2, mana: 0.8 },
  { react: 1.3, skill: 0.55, pushAt: 10, support: 0.4, mana: 0.9 },
  { react: 1.0, skill: 0.7, pushAt: 9, support: 0.6, mana: 1 },
  { react: 0.7, skill: 0.85, pushAt: 9, support: 0.8, mana: 1.1 },
  { react: 0.45, skill: 1, pushAt: 8, support: 1, mana: 1.2 },
];

// How well card c answers unit u: form counter, element counter, minus being countered.
export function counterScore(c, u) {
  let n = 0;
  if (formBeats(c.form, u.form)) n += 2; else if (formBeats(u.form, c.form)) n -= 2;
  const m = elementMult(c.el, u.el), back = elementMult(u.el, c.el);
  if (m > 1) n += 1.5; if (back > 1) n -= 1.5;
  return n;
}

export function createAI(side, level, rand = Math.random) {
  const p = OPPONENTS[level];
  const own = y => (side ? H - y : y);          // y seen from this side, 0 = own back line
  let wait = p.react, seen = new Set();

  return function think(s, dt) {
    wait -= dt;
    if (wait > 0 || s.over) return;
    wait = 0.25 + rand() * 0.25;
    const cards = hand(s, side), mana = s.mana[side];
    const foes = s.units.filter(u => u.side !== side && u.hp > 0);
    const threats = foes.filter(u => own(u.y) < 17.6);
    for (const u of foes) if (!seen.has(u.id)) { seen.add(u.id); wait = Math.max(wait, p.react * (0.6 + rand() * 0.8)); }
    if (wait > 0.5) return;

    if (threats.length) {
      // answer the heaviest group: the threat with the most cost on the board near it
      const weight = u => CARDS[u.card].cost * (u.hp / u.max) + (own(u.y) < 10 ? 2 : 0);
      const t = threats.reduce((a, b) => (weight(b) > weight(a) ? b : a));
      let options = cards.map((c, i) => ({ c, i, score: counterScore(c, t) })).sort((a, b) => b.score - a.score);
      if (rand() > p.skill) options = options.sort(() => rand() - 0.5);
      const danger = own(t.y) < 11;
      const pick = options.find(o => o.c.cost <= mana && (o.score > 0 || danger));
      if (!pick) return;
      // stand in front of it, ranged ones a little further back
      // meet it where your towers help: a good player waits for the threat to come to them
      const back = pick.c.form === 'blast' ? 4 : pick.c.form === 'brute' ? 1.5 : 2;
      const x = Math.min(W - 1, Math.max(1, t.x + (rand() - 0.5)));
      const meet = p.skill > 0.6 ? Math.min(own(t.y), 12) : own(t.y);
      const fy = Math.max(1.5, Math.min(14.2, meet - back));
      play(s, side, pick.i, x, side ? H - fy : fy);
      return;
    }
    // supporting your own push across the river
    const pushing = s.units.filter(u => u.side === side && own(u.y) > 13);
    if (pushing.length && rand() < p.support) {
      const lead = pushing[0];
      const blast = cards.findIndex(c => c.form === 'blast' && c.cost <= mana - 1);
      if (blast >= 0) { const fy = 13.5; play(s, side, blast, lead.x, side ? H - fy : fy); return; }
    }
    // start a push from the back when the bar is full enough
    if (mana >= p.pushAt) {
      const enemyTowers = s.buildings.filter(b => b.side !== side && b.key !== 'keep');
      const lane = enemyTowers.reduce((a, b) => ((b.hp > 0 ? b.hp : 1e9) < (a.hp > 0 ? a.hp : 1e9) ? b : a));
      const x = lane.x < W / 2 ? BRIDGES[0] : BRIDGES[1];
      const brute = cards.findIndex(c => c.form === 'brute');
      const i = brute >= 0 ? brute : cards.findIndex(c => c.cost <= mana);
      const fy = cards[i].form === 'brute' ? 4.5 : 10;
      play(s, side, i, x + (rand() - 0.5) * 2, side ? H - fy : fy);
    }
  };
}
