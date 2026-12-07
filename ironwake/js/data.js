'use strict';
/* IRONWAKE — static game data: hulls, weapons, buildings, research, missiles, design library, campaign. */

const W = 1920, H = 1080;
const FIELD_TOP = 64, FIELD_BOT = 872;
const COAST = 338;               // land edge for side 0 (side 1 mirrored)
const SHIP_SCALE = 0.68;
const SPEED_MUL = 0.4;          // global unit pace (bigger-feeling battlefield)
// Full rules (Full skirmish + online): units sail at 0.55 instead of 0.4 and factories build 15% faster, so fleets
// meet inside ~45s and the front stays dense. Campaign and Classic keep the base pace.
const FULL_PACE = { speed: 1, build: 1 };   // no Full-rules pace change (user's call)
// Units are drawn this much bigger than their sim size (collision, ranges and blocking keep the sim size);
// capped per hull so a hull never draws wider than 80% of a lane.
const UNIT_SCALE = { sea: 1, sub: 1, air: 1 };   // user asked for smaller units: no upscale
// Survivor veterancy: a unit that sinks enemies worth 1x / 2.5x / 5x its own cost reaches rank 1 / 2 / 3.
// Each rank: +10% damage, +10% max hull and a 15% patch-up on the spot. Same rule for every side (bots included).
const VETERANCY = { on: false, at: [1, 2.5, 5], dmg: 0.1, hp: 0.1, heal: 0.15 };
// Barrage (Classic + Full rules, online too): charged only by damage your side deals to enemy units or the bunker,
// never by time. When full, it shells one whole lane: a 1.5s telegraph band, then `dmg` to every enemy ship and sub in it.
const SPECIALS = { barrage: { charge: 1200, dmg: 220, warn: 1.5, name: 'Barrage' } };

// Unit bodies. Sprites face +y (bow/nose points down in the art). Mount coords are in 128px sprite space.
// domain: 'sea' surface ship, 'sub' submarine, 'air' aircraft.
// Mount types: S light deck, L heavy deck, U submarine tube bay, A aircraft pylon.
// Every hull comes in three tiers. Tier N needs a Command Bunker of level N; higher tiers are bigger,
// tougher, carry more mounts and cost more.
const DOMAINS = { sea: 'Surface', sub: 'Submarine', air: 'Aircraft', shore: 'Base' };
const SLOT_NAMES = { S: 'LIGHT', L: 'HEAVY', U: 'TUBE', A: 'PYLON' };
const TIER_NAMES = ['I', 'II', 'III'];
const _mt = (t, x, y) => ({ t, x, y });
const HULLS = {
  corvette: {
    name: 'Corvette', domain: 'sea', sprite: 1, len: 102, width: 37,
    desc: 'Fast, cheap picket boat.',
    tiers: [
      { hp: 180, speed: 64, cost: 16, build: 4, mounts: [_mt('S', 64.5, 52)] },
      { hp: 280, speed: 62, cost: 28, build: 5, mounts: [_mt('S', 64.5, 34), _mt('S', 64.5, 74)] },
      { hp: 430, speed: 60, cost: 44, build: 6, mounts: [_mt('S', 64.5, 28), _mt('L', 64.5, 60), _mt('S', 64.5, 92)] },
    ],
  },
  gunboat: {
    name: 'Gunboat', domain: 'sea', sprite: 2, len: 91, width: 47,
    desc: 'Sturdy brawler.',
    tiers: [
      { hp: 340, speed: 46, cost: 25, build: 5, mounts: [_mt('S', 64.5, 38), _mt('S', 64.5, 86)] },
      { hp: 510, speed: 45, cost: 41, build: 6, mounts: [_mt('S', 64.5, 32), _mt('S', 64.5, 62), _mt('S', 64.5, 92)] },
      { hp: 760, speed: 44, cost: 63, build: 8, mounts: [_mt('S', 64.5, 30), _mt('L', 64.5, 62), _mt('S', 64.5, 94)] },
    ],
  },
  destroyer: {
    name: 'Destroyer', domain: 'sea', sprite: 4, len: 118, width: 43,
    desc: 'Long-hulled warship built around a heavy mount.',
    tiers: [
      { hp: 450, speed: 42, cost: 36, build: 7, mounts: [_mt('S', 63, 96), _mt('L', 63, 58)] },
      { hp: 610, speed: 40, cost: 52, build: 8, mounts: [_mt('S', 63, 22), _mt('L', 63, 58), _mt('S', 63, 98)] },
      { hp: 880, speed: 39, cost: 80, build: 10, mounts: [_mt('S', 63, 18), _mt('L', 63, 46), _mt('L', 63, 76), _mt('S', 63, 104)] },
    ],
  },
  dreadnought: {
    name: 'Dreadnought', domain: 'sea', sprite: 3, len: 94, width: 71,
    desc: 'Slow floating fortress.',
    tiers: [
      { hp: 880, speed: 25, cost: 61, build: 11, mounts: [_mt('L', 65, 46), _mt('L', 65, 88)] },
      { hp: 1320, speed: 24, cost: 91, build: 14, mounts: [_mt('L', 65, 44), _mt('L', 65, 88), _mt('S', 41, 26), _mt('S', 89, 26)] },
      { hp: 1960, speed: 23, cost: 135, build: 17, mounts: [_mt('L', 65, 40), _mt('L', 65, 70), _mt('L', 65, 100), _mt('S', 41, 24), _mt('S', 89, 24)] },
    ],
  },
  submarine: {
    name: 'Submarine', domain: 'sub', art: 'sub', sprite: 4, len: 108, width: 26,
    desc: 'Runs submerged: needs sonar to be seen at full range; only anti-sub weapons hurt it.',
    tiers: [
      { hp: 200, speed: 46, cost: 40, build: 6, mounts: [_mt('U', 64, 96)] },
      { hp: 280, speed: 46, cost: 60, build: 7, mounts: [_mt('U', 64, 96), _mt('U', 64, 32)] },
      { hp: 400, speed: 45, cost: 95, build: 9, mounts: [_mt('U', 64, 100), _mt('U', 64, 66), _mt('U', 64, 30)] },
    ],
  },
  attacksub: {
    name: 'Attack Sub', domain: 'sub', art: 'sub', sprite: 4, len: 92, width: 28,
    desc: 'Faster, cheaper sub with a thinner hull.',
    tiers: [
      { hp: 150, speed: 58, cost: 28, build: 5, mounts: [_mt('U', 64, 80)] },
      { hp: 210, speed: 58, cost: 42, build: 6, mounts: [_mt('U', 64, 80), _mt('U', 64, 48)] },
      { hp: 300, speed: 57, cost: 62, build: 7, mounts: [_mt('U', 64, 84), _mt('U', 64, 50)] },
    ],
  },
  heli: {
    name: 'Helicopter', fam: 'heli', domain: 'air', behavior: 'lane', art: 'heli', sprite: 2, len: 92, width: 56, scale: 0.62, sightMul: 0.7,
    desc: 'Advances down a lane like a ship.',
    tiers: [
      { hp: 150, speed: 66, cost: 45, build: 6, mounts: [_mt('A', 48, 64), _mt('A', 80, 64)] },
      { hp: 230, speed: 64, cost: 70, build: 7, mounts: [_mt('A', 48, 64), _mt('A', 80, 64), _mt('A', 64, 40)] },
      { hp: 320, speed: 62, cost: 100, build: 9, mounts: [_mt('A', 44, 64), _mt('A', 84, 64), _mt('A', 64, 40), _mt('A', 64, 88)] },
    ],
  },
  divebomber: {
    name: 'Bomber', fam: 'bomber', domain: 'air', behavior: 'dive', art: 'dive', sprite: 1, len: 86, width: 84, scale: 0.72, sightMul: 0.85,
    desc: 'Patrols your line, dives on ships and subs.',
    tiers: [
      { hp: 130, speed: 110, cost: 50, build: 6, mounts: [_mt('A', 36, 66), _mt('A', 92, 66)] },
      { hp: 190, speed: 108, cost: 75, build: 7, mounts: [_mt('A', 36, 66), _mt('A', 92, 66), _mt('A', 64, 40)] },
      { hp: 260, speed: 106, cost: 105, build: 9, mounts: [_mt('A', 30, 66), _mt('A', 98, 66), _mt('A', 50, 66), _mt('A', 78, 66)] },
    ],
  },
  fighter: {
    name: 'Fighter', fam: 'fighter', domain: 'air', behavior: 'fighter', art: 'fighter', sprite: 1, len: 86, width: 78, scale: 0.72, sightMul: 0.85,
    desc: 'Patrols your line, hunts aircraft.',
    tiers: [
      { hp: 100, speed: 140, cost: 40, build: 5, mounts: [_mt('A', 40, 78), _mt('A', 88, 78)] },
      { hp: 150, speed: 140, cost: 60, build: 6, mounts: [_mt('A', 40, 78), _mt('A', 88, 78), _mt('A', 64, 56)] },
      { hp: 210, speed: 138, cost: 90, build: 7, mounts: [_mt('A', 36, 80), _mt('A', 92, 80), _mt('A', 52, 70), _mt('A', 76, 70)] },
    ],
  },
  carpet: {
    name: 'Heavy Bomber', fam: 'bomber', domain: 'air', behavior: 'carpet', art: 'bomber', sprite: 3, len: 100, width: 110, scale: 0.82, sightMul: 0.85,
    desc: 'Carpet-bombs a whole lane, then flies home to reload.',
    tiers: [
      { hp: 240, speed: 80, cost: 80, build: 9, mounts: [_mt('A', 32, 58), _mt('A', 96, 58)] },
      { hp: 320, speed: 78, cost: 110, build: 10, mounts: [_mt('A', 64, 36), _mt('A', 32, 58), _mt('A', 96, 58)] },
      { hp: 420, speed: 76, cost: 150, build: 12, mounts: [_mt('A', 64, 36), _mt('A', 32, 58), _mt('A', 96, 58), _mt('A', 64, 82)] },
    ],
  },
  // super hulls: a player-made boss for each domain, Command Bunker Lv4
  behemoth: {
    name: 'Behemoth', domain: 'sea', sprite: 3, len: 118, width: 74, scale: 2.3, super: true, base: 4,
    desc: 'Super battleship: huge hull, many mounts.',
    tiers: [
      { hp: 16000, speed: 18, cost: 840, build: 40, mounts: [_mt('L', 65, 40), _mt('L', 65, 70), _mt('L', 65, 100), _mt('S', 41, 24), _mt('S', 89, 24), _mt('S', 41, 84), _mt('S', 89, 84)] },
    ],
  },
  kraken: {
    name: 'Nuclear Sub', domain: 'sub', art: 'sub', sprite: 4, len: 122, width: 38, scale: 2.3, super: true, base: 4,
    desc: 'Super submarine: many tubes, cruiser-sized hull.',
    tiers: [
      { hp: 8000, speed: 30, cost: 1040, build: 40, mounts: [_mt('U', 64, 14), _mt('U', 64, 30), _mt('U', 64, 46), _mt('U', 64, 62), _mt('U', 64, 78), _mt('U', 64, 94), _mt('U', 64, 110)] },
    ],
  },
  skyfortress: {
    name: 'Sky Fortress', domain: 'air', behavior: 'lane', art: 'bomber', sprite: 3, len: 100, width: 110, scale: 2.0, sightMul: 0.85, super: true, base: 4,
    desc: 'Flying fortress that fights down a lane.',
    tiers: [
      { hp: 6500, speed: 50, cost: 760, build: 36, mounts: [_mt('A', 64, 36), _mt('A', 32, 58), _mt('A', 96, 58), _mt('A', 64, 82), _mt('A', 18, 64), _mt('A', 110, 64), _mt('A', 64, 104)] },
    ],
  },
  carrier: {
    name: 'Carrier', domain: 'sea', sprite: 4, len: 122, width: 70, scale: 2.4, super: true, base: 4, deck: true,
    desc: 'Your planes launch, rearm and repair here.',
    tiers: [
      { hp: 14000, speed: 16, cost: 800, build: 40, mounts: [_mt('S', 46, 28), _mt('S', 82, 28), _mt('S', 46, 100), _mt('S', 82, 100)] },
    ],
  },
};
// every hull gets one extra small slot (good for a sensor): S on surface ships, U on subs, A on aircraft
for (const k in HULLS) {
  const h = HULLS[k], t = h.domain === 'sub' ? 'U' : h.domain === 'air' ? 'A' : 'S';
  for (const T of h.tiers) {
    const ys = [112, 16, 84, 44, 100, 28, 64];
    const cx = h.domain === 'air' ? 64 : 64;
    const y = ys.find(y2 => T.mounts.every(m => Math.abs(m.y - y2) >= 14 || Math.abs(m.x - cx) >= 18)) ?? 64;
    T.mounts.push(_mt(t, cx, y));
  }
}
// hull + tier -> stats (tier 1..3)
function hullTier(hullKey, tier) { const h = HULLS[hullKey] || HULLS.corvette; return h.tiers[Math.min(clampTier(tier), h.tiers.length) - 1]; }
// hulls with their own art per tier (tools/make_hull_art.py); tier I surface boats use the CraftPix sprites
const HULL_ART = { corvette: [2, 3], gunboat: [2, 3], destroyer: [2, 3], dreadnought: [2, 3], submarine: [1, 2, 3], attacksub: [1, 2, 3], kraken: [1], behemoth: [1], carrier: [1] };
function clampTier(t) { return Math.max(1, Math.min(3, (t | 0) || 1)); }

// Engines (speed) and fire control (weapon range + surface sight) fitted to every design.
// Engines and armor are bought as a share of the hull's price: each step costs 10% of the hull.
const ENGINES = {
  diesel:    { name: 'Engine 0', flat: 0, pct: 0, base: 1, desc: 'Standard engine.' },
  turbine:   { name: 'Engine 1', flat: 10, pct: 0.1, base: 1, desc: '+10 speed.' },
  boost:     { name: 'Engine 2', flat: 20, pct: 0.2, base: 1, desc: '+20 speed.' },
  nuclear:   { name: 'Engine 3', flat: 30, pct: 0.3, base: 2, desc: '+30 speed. Bunker Lv2.' },
  hydrofoil: { name: 'Engine 4', flat: 40, pct: 0.4, base: 2, desc: '+40 speed. Bunker Lv2.' },
  fusion:    { name: 'Engine 5', flat: 50, pct: 0.5, base: 3, desc: '+50 speed. Bunker Lv3.' },
};
// Hull armor (picked with the hull, like the engine): each level takes 2 off every hit (never below 1 damage) and adds 5% hull.
// Armor plates are separate parts that go in mounts.
const ARMORS = {
  none:     { name: 'No Armor', armor: 0, pct: 0, base: 1, desc: 'No damage reduction.' },
  light:    { name: 'Armor 1', armor: 2, hpPct: 0.05, pct: 0.1, base: 1, desc: '-2 damage per hit, +5% hull.' },
  medium:   { name: 'Armor 2', armor: 4, hpPct: 0.1, pct: 0.2, base: 1, desc: '-4 damage per hit, +10% hull.' },
  heavy:    { name: 'Armor 3', armor: 6, hpPct: 0.15, pct: 0.3, base: 2, desc: '-6 damage per hit, +15% hull. Bunker Lv2.' },
  fortress: { name: 'Armor 4', armor: 8, hpPct: 0.2, pct: 0.4, base: 2, desc: '-8 damage per hit, +20% hull. Bunker Lv2.' },
  hull5:    { name: 'Armor 5', armor: 10, hpPct: 0.25, pct: 0.5, base: 3, desc: '-10 damage per hit, +25% hull. Bunker Lv3.' },
};
const BASE_SIGHT = 220;   // every unit's sight before sensor parts
// Detection: everything sees ships inside its sight. Aircraft need radar and subs need sonar to be seen out to full sight;
// without it they only show up inside this share of the sight range.
const BLIND_DETECT = 0.4;

// Cannon sprite pivot data (sprite px), size = image size.
const CANNON_ART = {
  1: { size: 128, px: 61.5, py: 34, tip: 116, frames: 4 },
  2: { size: 128, px: 64.5, py: 45, tip: 104, frames: 3 },
  3: { size: 64, px: 32.5, py: 21.5, tip: 60, frames: 4 },
  4: { size: 64, px: 32, py: 19.5, tip: 54, frames: 3 },
};

// Damage is simple: against each target type a weapon either can't hit (missing), hits normally (1), or
// lands a super effective hit (2.5x). Anything that hits ships or subs also hits the enemy base normally.
const CRIT = 2.5;
const SL = ['S', 'L'], SLA = ['S', 'L', 'A'];
const WEAPONS = {
  none:     { name: 'Empty Mount', slots: ['S', 'L', 'U', 'A'], cost: 0, desc: 'Nothing fitted — saves money.' },
  // ---- ship guns ----
  lmg:      { name: 'Light Machine Gun', slots: SL, cost: 10, dmg: 4, reload: 0.2, range: 200, proj: 'shell', pspeed: 820, art: 3, sfx: 'gun_light', hits: { sea: 1, air: 1 }, desc: 'Very cheap light gun vs ships and aircraft. Armor soaks most of each bullet.' },
  auto:     { name: 'Autocannon', base: 2, slots: SL, cost: 20, dmg: 10, reload: 0.556, range: 200, proj: 'shell', pspeed: 760, art: 3, sfx: 'gun_light', hits: { sea: 1, air: 1 }, desc: 'Rapid light gun. Hits ships and aircraft.' },
  twin:     { name: 'Twin Autocannon', base: 3, slots: SL, cost: 35, dmg: 10, barrels: 2, reload: 0.556, range: 200, proj: 'shell', pspeed: 760, art: 4, sfx: 'gun_twin', hits: { sea: 1, air: 1 }, desc: 'Two autocannon barrels: twice the fire.' },
  rotary:   { name: 'Rotary Cannon', base: 4, slots: ['L'], cost: 120, dmg: 10, reload: 0.1, range: 200, proj: 'shell', pspeed: 880, art: 3, sfx: 'gun_light', hits: { sea: 1, air: 1 }, desc: 'Gatling autocannon: five times the fire rate.' },
  naval:    { name: 'Naval Gun', slots: ['L'], cost: 35, dmg: 40, reload: 2.2, range: 345, splash: 22, proj: 'shell', pspeed: 620, art: 1, sfx: 'cannon_heavy', hits: { sea: 1 }, desc: 'Heavy long-range cannon.' },
  howitzer: { name: 'Howitzer', base: 2, slots: ['L'], cost: 45, dmg: 70, reload: 3.4, range: 430, splash: 48, proj: 'arc', pspeed: 250, art: 1, sfx: 'cannon_heavy', hits: { sea: 1 }, desc: 'High arcing shell that lands where the target was when it fired: deadly to slow ships, fast boats sail out of it.' },
  vls:      { name: 'Missile Cells', base: 3, slots: ['L'], cost: 35, dmg: 40, salvo: 2, reload: 5, range: 410, splash: 42, proj: 'missile', pspeed: 400, sfx: 'whoosh', hits: { sea: 1 }, desc: 'Long-reach homing anti-ship missiles.' },
  cruise:   { name: 'Cruise Missiles', base: 3, slots: ['L'], cost: 110, dmg: 75, salvo: 2, reload: 6.5, range: 570, splash: 50, proj: 'missile', pspeed: 360, sfx: 'whoosh', hits: { sea: 1 }, desc: 'The longest reach afloat: two heavy missiles vs ships and the base.' },
  railgun:  { name: 'Railgun', base: 4, slots: ['L'], cost: 200, dmg: 500, reload: 6, range: 450, splash: 14, proj: 'shell', pspeed: 1500, art: 1, sfx: 'cannon_heavy', hits: { sea: 1 }, desc: 'Magnetic gun: one huge, near-instant hit at very long range.' },
  // ---- anti-air ----
  flakgun:  { name: 'Flak Gun', slots: SL, cost: 30, dmg: 6, barrels: 2, reload: 0.5, range: 260, proj: 'shell', pspeed: 900, art: 4, sfx: 'gun_twin', hits: { air: CRIT }, desc: 'Anti-aircraft only: super effective vs aircraft.' },
  sam:      { name: 'SAM Launcher', base: 2, slots: ['L'], cost: 65, dmg: 55, salvo: 2, reload: 4, range: 410, splash: 20, proj: 'missile', pspeed: 520, sfx: 'whoosh', hits: { air: 1 }, desc: 'Long-range anti-air missiles. Aircraft only.' },
  heavyflak:{ name: 'Heavy Flak', base: 3, slots: ['L'], cost: 100, dmg: 12, barrels: 2, reload: 0.5, range: 330, proj: 'shell', pspeed: 950, art: 4, sfx: 'gun_twin', hits: { air: CRIT }, desc: 'Long-reach twin flak. Aircraft only, super effective.' },
  sam2:     { name: 'Double SAM', base: 4, slots: ['L'], cost: 170, dmg: 55, salvo: 4, reload: 4, range: 430, splash: 20, proj: 'missile', pspeed: 540, sfx: 'whoosh', hits: { air: 1 }, desc: 'Two SAM launchers in one mount. Aircraft only.' },
  // ---- torpedoes and anti-sub (ships; torpedoes also fit subs) ----
  depth:    { name: 'Depth Charges', slots: SLA, cost: 20, dmg: 40, reload: 2.6, range: 190, splash: 46, proj: 'depth', pspeed: 260, sfx: 'splash', hits: { sub: CRIT }, desc: 'Subs only: super effective vs subs. Fits ships and aircraft.' },
  hedgehog: { name: 'Hedgehog Mortar', base: 2, slots: SL, cost: 20, dmg: 32, salvo: 4, reload: 4.2, range: 240, splash: 40, proj: 'depth', pspeed: 300, sfx: 'splash', hits: { sub: CRIT }, desc: 'Throws four anti-sub bombs ahead of the ship. Super effective vs subs.' },
  heavydepth:{ name: 'Heavy Depth Charges', base: 3, slots: ['L'], cost: 110, dmg: 80, reload: 2.8, range: 210, splash: 60, proj: 'depth', pspeed: 260, sfx: 'splash', hits: { sub: CRIT }, desc: 'Big anti-sub charges with a wide blast. Super effective vs subs.' },
  torpedo:  { name: 'Torpedo Tube', slots: ['S', 'L', 'U'], cost: 40, dmg: 95, reload: 4.6, range: 310, proj: 'torpedo', pspeed: 165, sfx: 'launch', hits: { sea: 1, sub: 1 }, desc: 'Slow, heavy warhead vs ships and subs. Pops up as a missile against the base.' },
  hetorp:   { name: 'HE Torpedo', base: 2, slots: ['S', 'L', 'U'], cost: 25, dmg: 40, splash: 75, reload: 4.6, range: 290, proj: 'torpedo', pspeed: 160, sfx: 'launch', hits: { sea: 1, sub: 1 }, desc: 'High-explosive torpedo: low damage, but the blast hits everything around the target.' },
  heavytorp:{ name: 'Heavy Torpedo', base: 3, slots: ['L', 'U'], cost: 70, dmg: 165, reload: 6.5, range: 370, proj: 'torpedo', pspeed: 150, sfx: 'launch', hits: { sea: 1, sub: 1 }, desc: 'Massive warhead vs ships and subs.' },
  swarmtorp:{ name: 'Swarm Torpedoes', base: 4, slots: ['L', 'U'], cost: 150, dmg: 40, reload: 0.92, range: 310, proj: 'torpedo', pspeed: 165, sfx: 'launch', hits: { sea: 1, sub: 1 }, desc: 'Fires light torpedoes five times as fast.' },
  hehtorp:  { name: 'Heavy HE Torpedo', base: 4, slots: ['L', 'U'], cost: 30, dmg: 80, splash: 110, reload: 5.5, range: 330, proj: 'torpedo', pspeed: 155, sfx: 'launch', hits: { sea: 1, sub: 1 }, desc: 'A huge high-explosive blast that hits everything around the target.' },
  // ---- support ----
  ciws:     { name: 'CIWS', slots: SL, cost: 35, range: 180, reload: 1, antimissile: true, smShots: 1, support: true, desc: 'Shoots down incoming missiles and rockets near the ship.' },
  raidkit:  { name: 'Raiding Crew', slots: ['S', 'L', 'U', 'A'], cost: 40, raid: 0.2, passive: true, desc: 'Plunder: earn 1 supply for every 5 damage this unit deals to the enemy base.' },
  tordef:   { name: 'Torpedo Defense', base: 2, slots: SL, cost: 35, range: 200, reload: 2.4, antitorp: true, support: true, desc: 'Fires decoy charges that destroy incoming torpedoes near the ship.' },
  crane:    { name: 'Repair Crane', base: 2, slots: SL, cost: 40, heal: 7.5, range: 200, support: true, desc: 'Repairs the most damaged friendly unit nearby (7.5/s).' },
  twinciws: { name: 'Twin CIWS', base: 3, slots: ['L'], cost: 70, range: 200, reload: 0.5, antimissile: true, smShots: 2, support: true, desc: 'Two CIWS mounts: shoots down missiles and rockets twice as fast.' },
  jammer:   { name: 'Jammer', base: 3, slots: ['L'], cost: 60, jam: 220, passive: true, desc: 'Radar jamming field: your ships and aircraft within 220 are only seen at 40% of enemy sight range, radar or not. Sonar still finds subs.' },
  // ---- ship armor plates: more hull and lower speed; heavy plates also take damage off every hit ----
  lightar1: { name: 'Light Armor I', slots: SL, cost: 25, hpBonus: 50, spd: 5, passive: true, desc: '+50 hull, -5 speed.' },
  lightar2: { name: 'Light Armor II', base: 2, slots: SL, cost: 30, hpBonus: 100, spd: 5, passive: true, desc: '+100 hull, -5 speed.' },
  lightar3: { name: 'Light Armor III', base: 3, slots: SL, cost: 40, hpBonus: 150, spd: 5, passive: true, desc: '+150 hull, -5 speed.' },
  lightar4: { name: 'Light Armor IV', base: 4, slots: SL, cost: 45, hpBonus: 200, spd: 5, passive: true, desc: '+200 hull, -5 speed.' },
  heavyar1: { name: 'Heavy Armor I', slots: ['L'], cost: 40, hpBonus: 100, armor: 2, spd: 10, passive: true, desc: '+100 hull, -2 damage per hit, -10 speed.' },
  heavyar2: { name: 'Heavy Armor II', base: 2, slots: ['L'], cost: 80, hpBonus: 200, armor: 4, spd: 10, passive: true, desc: '+200 hull, -4 damage per hit, -10 speed.' },
  heavyar3: { name: 'Heavy Armor III', base: 3, slots: ['L'], cost: 130, hpBonus: 300, armor: 6, spd: 10, passive: true, desc: '+300 hull, -6 damage per hit, -10 speed.' },
  heavyar4: { name: 'Heavy Armor IV', base: 4, slots: ['L'], cost: 170, hpBonus: 400, armor: 8, spd: 10, passive: true, desc: '+400 hull, -8 damage per hit, -10 speed.' },
  // ---- aircraft (A). air: which chassis may fit it (heli / fighter / bomber); none listed = every aircraft ----
  gunpod:   { name: 'Gun Pod', slots: ['A'], cost: 20, dmg: 6, reload: 0.22, range: 170, proj: 'shell', pspeed: 900, sfx: 'gun_light', hits: { air: 1, sea: 1 }, desc: 'Aircraft cannon. Dogfights and strafes.' },
  rockets:  { name: 'Rocket Pod', slots: ['A'], cost: 30, dmg: 13, salvo: 4, reload: 3.4, range: 230, splash: 36, proj: 'rocket', pspeed: 430, sfx: 'rocket_fire', hits: { sea: 1 }, desc: 'Salvo of four splash rockets. CIWS wastes its fire on them.' },
  aam:      { name: 'Air-to-Air Missiles', base: 2, slots: ['A'], cost: 35, dmg: 60, reload: 3.2, range: 310, splash: 16, proj: 'missile', pspeed: 560, sfx: 'whoosh', hits: { air: 1 }, desc: 'Homing missiles. Aircraft only.' },
  airtorp:  { name: 'Aerial Torpedo', base: 2, slots: ['A'], air: ['heli', 'bomber'], cost: 45, dmg: 125, reload: 6, range: 250, proj: 'torpedo', pspeed: 175, sfx: 'launch', hits: { sea: 1 }, desc: 'Air-dropped torpedo vs ships. Helicopters and bombers.' },
  heavygun: { name: 'Heavy Gun Pod', base: 3, slots: ['A'], air: ['heli', 'fighter'], cost: 95, dmg: 12, reload: 0.22, range: 210, proj: 'shell', pspeed: 950, sfx: 'gun_light', hits: { air: 1, sea: 1 }, desc: 'Big-bore aircraft cannon vs aircraft and ships. Helicopters and fighters.' },
  heavyrockets:{ name: 'Heavy Rockets', base: 4, slots: ['A'], air: ['heli', 'fighter'], cost: 80, dmg: 30, salvo: 4, reload: 4, range: 270, splash: 50, proj: 'rocket', pspeed: 460, sfx: 'rocket_fire', hits: { sea: 1 }, desc: 'Four heavy splash rockets. Helicopters and fighters.' },
  bombs:    { name: 'Bombs', slots: ['A'], air: ['bomber'], cost: 40, dmg: 100, salvo: 2, reload: 4, range: 70, splash: 44, proj: 'bomb', pspeed: 200, sfx: 'boom_rocket', hits: { sea: 1 }, desc: 'Dropped straight down on ships and the base. Bombers only.' },
  hebomb:   { name: 'HE Bombs', base: 2, slots: ['A'], air: ['bomber'], cost: 25, dmg: 45, reload: 4, range: 70, splash: 85, proj: 'bomb', pspeed: 200, sfx: 'boom_rocket', hits: { sea: 1 }, desc: 'High-explosive bombs: low damage, but a wide blast. Bombers only.' },
  heavybomb:{ name: 'Heavy Bombs', base: 3, slots: ['A'], air: ['bomber'], cost: 110, dmg: 250, salvo: 3, reload: 5, range: 70, splash: 50, proj: 'bomb', pspeed: 200, sfx: 'boom_rocket', hits: { sea: 1 }, desc: 'Three huge bombs on ships and the base. Bombers only.' },
  flares:   { name: 'Flares', base: 2, slots: ['A'], air: ['fighter'], cost: 20, flares: 1, passive: true, desc: 'Pulls one incoming SAM or air-to-air missile off this fighter. One use.' },
  flares2:  { name: 'Advanced Flares', base: 4, slots: ['A'], air: ['fighter'], cost: 60, flares: 3, passive: true, desc: 'Pulls three incoming SAMs or air-to-air missiles off this fighter. One use each.' },
  coating:  { name: 'Anti-Radar Coating', base: 2, slots: ['A'], cost: 45, stealth: true, passive: true, desc: 'Radar can’t lock this aircraft: it is only seen at 40% of sight range.' },
  airL:     { name: 'Light Plating', slots: ['A'], cost: 15, hpBonus: 80, armor: 2, slow: 0.05, passive: true, desc: '+80 hull, -2 damage per hit, -5% speed.' },
  airH:     { name: 'Heavy Plating', base: 2, slots: ['A'], cost: 85, hpBonus: 180, armor: 4, slow: 0.12, passive: true, desc: '+180 hull, -4 damage per hit, -12% speed.' },
  // ---- submarines (U); the torpedo family above also fits subs ----
  hunter:   { name: 'Hunter Torpedo', base: 2, slots: ['U'], cost: 55, dmg: 110, reload: 5, range: 410, proj: 'torpedo', pspeed: 210, turn: 3, sfx: 'launch', hits: { sub: 1 }, desc: 'Fast homing torpedo. Subs only.' },
  subsam:   { name: 'Sub SAM', base: 2, slots: ['U'], cost: 45, dmg: 50, reload: 4, range: 350, splash: 16, proj: 'missile', pspeed: 520, sfx: 'whoosh', hits: { air: 1 }, desc: 'Launches anti-air missiles from below. Aircraft only.' },
  subcruise:{ name: 'Siege Missile', base: 3, slots: ['U'], cost: 70, dmg: 36, reload: 7, range: 420, splash: 40, proj: 'missile', pspeed: 380, sfx: 'whoosh', hits: { shore: CRIT, sea: 1 }, desc: 'Siege weapon: super effective vs the enemy base.' },
  subsam2:  { name: 'Double Sub SAM', base: 4, slots: ['U'], cost: 90, dmg: 50, salvo: 2, reload: 4, range: 370, splash: 16, proj: 'missile', pspeed: 540, sfx: 'whoosh', hits: { air: 1 }, desc: 'Two anti-air missiles per volley from below. Aircraft only.' },
  wakehoming:{ name: 'Wake-Homing Torpedo', base: 4, slots: ['U'], cost: 160, dmg: 290, reload: 7, range: 460, proj: 'torpedo', pspeed: 185, turn: 2.5, sfx: 'launch', hits: { sea: 1 }, desc: 'Follows a surface ship’s wake from far away. Ships only.' },
  subL:     { name: 'Light Hull', slots: ['U'], cost: 10, hpBonus: 60, armor: 1, slow: 0.05, passive: true, desc: '+60 hull, -1 damage per hit, -5% speed.' },
  subH:     { name: 'Heavy Hull', base: 2, slots: ['U'], cost: 25, hpBonus: 150, armor: 3, slow: 0.12, passive: true, desc: '+150 hull, -3 damage per hit, -12% speed.' },
  // ---- sensors: radar sees aircraft, sonar sees subs (both add sight) ----
  radarmast:{ name: 'Radar I', slots: SLA, cost: 30, sight: 30, radar: true, passive: true, desc: 'Sees aircraft out to full sight (40% without radar) and +30 sight.' },
  radar2:   { name: 'Radar II', base: 2, slots: SLA, cost: 70, sight: 55, radar: true, passive: true, desc: 'Radar (sees aircraft to full sight) and +55 sight.' },
  radar3:   { name: 'Radar III', base: 3, slots: ['L', 'A'], cost: 150, sight: 95, radar: true, passive: true, desc: 'Radar (sees aircraft to full sight) and +95 sight.' },
  radar4:   { name: 'Radar IV', base: 4, slots: ['L'], cost: 300, sight: 160, radar: true, passive: true, desc: 'Top-end radar (sees aircraft to full sight) and +160 sight.' },
  sonarset: { name: 'Sonar I', slots: ['S', 'L', 'U'], cost: 30, sight: 30, sonar: true, passive: true, desc: 'Sees submarines out to full sight (40% without sonar) and +30 sight.' },
  sonar2:   { name: 'Sonar II', base: 2, slots: ['S', 'L', 'U'], cost: 70, sight: 55, sonar: true, passive: true, desc: 'Sonar (sees subs to full sight) and +55 sight.' },
  sonar3:   { name: 'Sonar III', base: 3, slots: ['L', 'U'], cost: 150, sight: 95, sonar: true, passive: true, desc: 'Sonar (sees subs to full sight) and +95 sight.' },
  sonar4:   { name: 'Sonar IV', base: 4, slots: ['L'], cost: 300, sight: 160, sonar: true, passive: true, desc: 'Top-end sonar (sees subs to full sight) and +160 sight.' },
};
// parts that were cut or merged: old saved designs load with the replacement (anything that no longer fits a mount becomes empty)
const LEGACY_PARTS = { twinnaval: 'naval', guidedbomb: 'bombs', sensorsuite: 'radar2',
  plate: 'lightar1', composite: 'lightar2', bulk: 'heavyar1', armorL: 'lightar1', armorH: 'heavyar1', scope: 'none', rangefind: 'none', crowsnest: 'none',
  director: 'none', periscope: 'none', periscope2: 'none', camera: 'none', reconpod: 'none' };
for (const k in WEAPONS) {
  const w = WEAPONS[k];
  w.size = w.slots.includes('S') || w.slots.includes('A') || w.slots.includes('U') ? 'S' : 'L';
  w.hits = w.hits || {};
  w.base = w.base || 1;   // Command Bunker level needed to fit it (keeps early designs simple)
  if (w.dmg && !w.hits.shore && (w.hits.sea || w.hits.sub)) w.hits.shore = 1;   // anything that hits ships/subs hits the base
}
// Can weapon `wk` be fitted to a mount of type `t`?
function fits(wk, t, hull) {
  const w = WEAPONS[wk]; if (!w || !w.slots.includes(t)) return false;
  const fam = t === 'A' && hull && HULLS[hull] && HULLS[hull].fam;
  return !(fam && w.air && !w.air.includes(fam));
}
// Damage multiplier (0 / 1 / CRIT) of weapon w against domain d.
function hitMul(w, d) { return (w.hits && w.hits[d]) || 0; }
// A sub that just fired is exposed: weapons that hit ships can hit it normally for a moment.
const EXPOSE_TIME = 2.5;
function effMul(hits, e) {
  if (!hits) return 0;
  if (e.isB) return hits.shore || 0;
  let m2 = hits[e.domain] || 0;
  if (e.domain === 'sub' && e.exposed > 0 && hits.sea) m2 = Math.max(m2, 1);
  return m2;
}

// Buildings can't be destroyed: any damage they take comes off your base HP. Five levels each;
// level 4 needs a Lv2 Command Bunker and level 5 a Lv4 bunker.
const BLD_LVL_BASE = [1, 1, 1, 2, 4];
const BUILDINGS = {
  rig:      { name: 'Oil Rig', short: 'Rig', cost: 120, up: [140, 230, 320, 440], income: [1.5, 2.5, 4, 5.5, 7.5], desc: 'Supply per second: +1.5 / 2.5 / 4 / 5.5 / 7.5.' },
  // range covers the shore approach, not the mid-sea staging lines (bot-vs-bot tests: longer reach froze every lane)
  gun:      { name: 'Coastal Battery', short: 'Battery', cost: 125, up: [150, 240, 320, 420], dmg: [36, 40, 46, 52, 60], barrels: [2, 2, 2, 3, 3], reload: [1.6, 1.4, 1.25, 1.2, 1.05], range: [480, 510, 540, 570, 600], desc: 'Long-range shore guns vs ships and subs (45 / 57 / 74 / 130 / 171 dmg/s, reach 480–600). They only see 170 on their own — pair them with a Radar or Sonar Station to use their full range.' },
  flak:     { name: 'Flak Tower', short: 'Flak', cost: 90, up: [110, 180, 260, 360], range: [250, 270, 290, 310, 340], intercept: [6, 4.5, 3.2, 2.6, 2], dmg: [3, 3.5, 4, 5, 6], reload: 0.28, desc: 'Super effective vs aircraft (only CIWS can stop missiles).' },
  radar:    { name: 'Radar Station', short: 'Radar', cost: 110, up: [140, 230, 320, 420], vision: [700, 900, 1100, 1300, 1500], desc: 'Radar mast: sight 700 / 900 / 1100 / 1300 / 1500, seeing aircraft out to its full range.' },
  sonarst:  { name: 'Sonar Station', short: 'Sonar', cost: 110, up: [140, 230, 320, 420], sonar: [450, 600, 750, 900, 1050], desc: 'Hydrophones: sight 450 / 600 / 750 / 900 / 1050, seeing submarines out to its full range.' },
  arty:     { name: 'Artillery', short: 'Artillery', cost: 400, up: [200, 320, 420, 520], dmg: [32, 40, 50, 59, 71], reload: [2, 1.67, 1.33, 1.17, 1], splash: 62, desc: 'Bombards ships out to 42% of the map (55% with Long Barrels research). Every Command Bunker has one built in. Right-click the water to aim all your artillery there. Can\'t hurt the enemy base.' },
  silo:     { name: 'Missile Silo', short: 'Silo', cost: 200, up: [220, 380], maxLvl: 3, base: 2, reloadMul: [1, 1, 1], desc: 'Needs Bunker Lv2. Builds and stores strategic missiles: 2 / 4 / 6 at a time, faster each level. More silos build in parallel.' },
  factory:  { name: 'General Factory', short: 'Factory', cost: 150, up: [150, 150, 150, 150], speed: [0.8, 1.6, 2.4, 3.2, 4], makes: null, desc: 'Builds any unit. Each level adds its base speed: 0.8x / 1.6x / 2.4x / 3.2x / 4x.' },
  shipyard: { name: 'Shipyard', short: 'Shipyard', cost: 150, up: [150, 150, 150, 150], speed: [1.6, 3.2, 4.8, 6.4, 8], makes: 'sea', desc: 'Surface ships only. Each level adds its base speed: 1.6x / 3.2x / 4.8x / 6.4x / 8x.' },
  subpen:   { name: 'Sub Pen', short: 'Sub Pen', cost: 150, up: [150, 150, 150, 150], speed: [1.6, 3.2, 4.8, 6.4, 8], makes: 'sub', desc: 'Submarines only. Each level adds its base speed: 1.6x / 3.2x / 4.8x / 6.4x / 8x.' },
  airbase:  { name: 'Air Base', short: 'Air Base', cost: 150, up: [150, 150, 150, 150], speed: [1.6, 3.2, 4.8, 6.4, 8], makes: 'air', desc: 'Aircraft only. Each level adds its base speed: 1.6x / 3.2x / 4.8x / 6.4x / 8x.' },
  lab:      { name: 'Research Lab', short: 'Lab', cost: 220, up: [200, 320, 440, 560], rate: [1, 1.5, 2, 2.5, 3], desc: 'Researches upgrades (T). More labs and higher levels research faster.' },
  repair:   { name: 'HQ Repair', short: 'HQ Repair', cost: 80, up: [80, 130, 180, 230], heal: [7.2, 10.8, 14.4, 19.2, 26.4], range: [300, 340, 380, 420, 460], bunker: [2.4, 3.6, 4.8, 7.2, 9.6], contested: 1, desc: 'Patches the Command Bunker (+2 / 3 / 4 / 6 / 8 HP/s; half while enemy ships are in its range). Does not repair ships.' },
  scrapper: { name: 'Salvage Yard', short: 'Salvage', cost: 140, up: [150, 240, 330, 430], salvage: [0.05, 0.1, 0.15, 0.2, 0.25], unique: true, desc: 'Every enemy you sink pays 25% of its cost; the yard adds +5% per level (up to 50%). One per base.' },
  spy:      { name: 'Spy Office', short: 'Spy', unique: true, maxLvl: 4, cost: 200, up: [200, 300, 400], desc: 'Intel on the enemy. Lv1: all their buildings · Lv2: their supply · Lv3: their research and missiles · Lv4: their builds and lanes.' },
  bureau:   { name: 'Design Bureau', short: 'Bureau', unique: true, maxLvl: 3, cost: 160, up: [180, 280], slots: [2, 4, 6], desc: 'More design slots: +2 / +4 / +6 (up to 10). Three levels, all available from Bunker Lv1.' },
};
const BUILD_ORDER = ['rig', 'gun', 'flak', 'radar', 'sonarst', 'arty', 'silo', 'factory', 'shipyard', 'subpen', 'airbase', 'lab', 'bureau', 'repair', 'scrapper', 'spy'];
const FACTORY_KINDS = ['factory', 'shipyard', 'subpen', 'airbase'];
const ARTY_RANGE = W * 0.65 * 0.65;  // ~42% of the map (35% shorter than before); Long Barrels research adds 25%
// Siege: unit hits on a bunker land x SIEGE.mul when fired from within SIEGE.zone of the map of the enemy coast
// (rewards fleets that break through instead of shelling from mid-sea). Same rule for both sides.
const SIEGE = { on: false, mul: 1.5, zone: 0.15 };
// Command Bunker levels: more HP, bigger hull tiers, building levels 4-5.
const BASE = {
  hp: [3000, 4500, 6000, 8000], cost: [250, 500, 900], time: [10, 20, 30], vision: [430, 470, 510, 560], detect: 0.8, fastTime: 0.6,   // fastTime: upgrade time in skirmish + online   // the bunker has its own radar and sonar, reaching 80% of its sight
  unlocks: ['Tier I hulls', 'Tier II hulls, building Lv4, Engine & Armor 3-4', 'Tier III hulls, Engine & Armor 5', 'Building Lv5'],
};

// Research (labs). Big, expensive one-time upgrades for the whole side.
const RESEARCH = {
  aaguns:   { name: 'AA Gunnery', cost: 320, time: 60, desc: 'Machine guns, autocannons and gun pods super effective vs aircraft.', weapon: ['lmg', 'auto', 'twin', 'rotary', 'gunpod', 'heavygun'], hit: ['air', CRIT] },
  hulls:    { name: 'Reinforced Hulls', cost: 360, time: 70, desc: 'All units +20% hull.', hpMul: 1.2 },
  lookouts: { name: 'Lookout Training', cost: 220, time: 45, desc: 'All units +40 sight.', sight: 40 },
  turbo:    { name: 'Turbochargers', cost: 260, time: 50, desc: 'All units +15% speed.', speedMul: 1.15 },
  loaders:  { name: 'Rapid Loaders', cost: 420, time: 80, desc: 'All weapons reload 15% faster.', reloadMul: 0.85 },
  apshells: { name: 'AP Shells', cost: 480, time: 90, desc: 'Naval Guns super effective vs ships.', weapon: ['naval'], hit: ['sea', CRIT] },
  hunterkiller: { name: 'Hunter-Killer Torpedoes', cost: 360, time: 70, desc: 'Torpedoes, Heavy Torpedoes and Swarm Torpedoes super effective vs subs.', weapon: ['torpedo', 'heavytorp', 'swarmtorp'], hit: ['sub', CRIT] },
  bunkerbust: { name: 'Bunker Busters', cost: 450, time: 80, desc: 'Bombs and Missile Cells super effective vs the enemy base.', weapon: ['bombs', 'vls'], hit: ['shore', CRIT] },
  damagectl: { name: 'Damage Control', cost: 320, time: 60, desc: 'All units repair 2 hull per second.', regen: 2 },
  longsensors: { name: 'Long-Range Sensors', cost: 300, time: 60, desc: 'Anything with radar or sonar sees 30% farther.', detectMul: 1.3 },
  proxfuse: { name: 'Proximity Fuses', cost: 260, time: 50, desc: 'Flak Guns, Heavy Flak and Flak Towers +40% range.', flakRange: 1.4 },
  longbarrels: { name: 'Long Barrels', cost: 300, time: 60, desc: 'Artillery reaches 25% farther.', artyRange: 1.25 },
  depthshells: { name: 'Depth Shells', cost: 280, time: 55, desc: 'Artillery shells also hit submarines.', artySub: true },
  seeker:   { name: 'Seeker Heads', cost: 380, time: 70, desc: 'SAMs, Sub SAMs and Air-to-Air Missiles super effective vs aircraft.', weapon: ['sam', 'sam2', 'subsam', 'subsam2', 'aam'], hit: ['air', CRIT] },
};
const RESEARCH_ORDER = Object.keys(RESEARCH);

// Strategic missiles are built in Missile Silos (Bunker Lv2) and stored there until fired; more silos build in parallel.
// base: Command Bunker level needed. lock: homes on the visible enemy of that type nearest the click (single target);
// the others land where you click (area). Interceptors launch on their own at incoming enemy missiles (one each).
// Only Hammerfall damages the enemy bunker; it can't be intercepted. A CIWS shoots down 1 silo missile (Twin CIWS: 2) per
// CIWS_SM_CD seconds, plus ordinary missiles and rockets at its reload; flak can't touch silo missiles.
const CIWS_SM_CD = 3;
const MISSILES = {
  harpoon:     { name: 'Harpoon', base: 2, cost: 80, craft: 18, dmg: 300, radius: 34, hp: 1, lock: 'sea', hits: { sea: 1 }, desc: 'Homes on the ship nearest your click.' },
  skyhunter:   { name: 'Skyhunter', base: 2, cost: 100, craft: 18, dmg: 150, radius: 34, hp: 1, lock: 'air', hits: { air: 1 }, desc: 'Homes on the aircraft nearest your click.' },
  asroc:       { name: 'Sub Killer', base: 2, cost: 100, craft: 18, dmg: 220, radius: 34, hp: 1, lock: 'sub', hits: { sub: 1 }, desc: 'Homes on the spotted sub nearest your click.' },
  interceptor: { name: 'Interceptor', base: 3, cost: 150, craft: 5, intercept: true, hp: 1, hits: {}, desc: 'Shoots down incoming missiles, one each.' },
  cluster:     { name: 'Cluster Barrage', base: 3, cost: 160, craft: 30, dmg: 190, radius: 130, hp: 1, hits: { sea: 1 }, desc: 'Hits every ship in a wide circle.' },
  skyburst:    { name: 'Skyburst', base: 3, cost: 170, craft: 30, dmg: 100, radius: 150, hp: 1, hits: { air: 1 }, desc: 'Hits every aircraft in a wide circle.' },
  depthstorm:  { name: 'Depth Storm', base: 3, cost: 170, craft: 30, dmg: 130, radius: 130, hp: 1, hits: { sub: 1 }, desc: 'Hits every sub in a wide circle.' },
  hammer:      { name: 'Hammerfall', hq: 4, cost: 900, craft: 60, dmg: 600, radius: 90, hp: 1, noIntercept: true, hits: { shore: 1 }, desc: 'Hits the enemy bunker for 600. Cannot be stopped.' },
};
// HUD grid order: top row single target + Interceptor, bottom row area + Hammerfall
const MISSILE_ORDER = ['harpoon', 'skyhunter', 'asroc', 'interceptor', 'cluster', 'skyburst', 'depthstorm', 'hammer'];
const MISSILE_AOE = { harpoon: 'cluster', skyhunter: 'skyburst', asroc: 'depthstorm' };   // Shift + key
// each silo stores (and builds toward) cap missiles; level speeds up building
const SILO = { cap: [2, 4, 6], speed: [1, 1.3, 1.6] };   // 2, +2 per level
const MISSILE_LOCK = 170;   // homing missiles pick the nearest target of their type within this of the click

const HQ_GUNS = [{ wk: 'flakgun', range: 320 }, { wk: 'depth', range: 240 }];   // the bunker's own guns
const BUNKER_HP_MUL = 0.5;   // every bunker (all levels, every mode) at half its listed hull
const BUILD_TIME_MUL = 2;   // every unit takes twice its listed build time
const HQ = { hp: 3000, income: 12.5, gunDmg: 11, gunReload: 0.55, gunRange: 380 };
const CAMPAIGN_HQ = 1.3;   // campaign player base HP multiplier
const START_SUPPLY = 160;
const SHIP_CAP = Infinity;   // no unit cap
const FLEET_SLOTS = 10;     // designs in a saved fleet
const CREW_KEYS = ['designs', 'designCd', 'refit', 'slotsOpen', 'lane', 'cursor', 'airLine'];
const START_SLOTS = 4;      // design slots before a Design Bureau
const TOOLING_TIME = 0;
const REFIT_COST = 20;     // refits are instant and cost this much supply    // seconds before a newly opened slot can produce
const LANES = 7;
function refitTime(d) { return Math.round(Math.min(45, 16 + designStats(d).cost / 10)); }
// parts with their own pixel-art mount sprite in assets/img/Parts (radars spin)
const PART_ART = ['lightar1', 'lightar2', 'lightar3', 'lightar4', 'heavyar1', 'heavyar2', 'heavyar3', 'heavyar4', 'airL', 'airH', 'subL', 'subH', 'rockets', 'heavyrockets', 'raidkit', 'coating', 'radarmast', 'radar2', 'radar3', 'radar4', 'sonarset', 'sonar2', 'sonar3', 'sonar4', 'heavygun', 'bombs',
  'ciws', 'twinciws', 'tordef', 'vls', 'sam', 'sam2', 'cruise', 'torpedo', 'heavytorp', 'hetorp', 'hunter', 'swarmtorp', 'hehtorp', 'wakehoming',
  'depth', 'heavydepth', 'hedgehog', 'subcruise', 'subsam', 'subsam2', 'jammer', 'crane', 'flares', 'flares2', 'gunpod', 'aam', 'airtorp', 'hebomb', 'heavybomb'];
const FORWARD_BONUS = 5;   // supply per second while any of your units is past the middle of the map
const BOUNTY = 0.25;        // fraction of a sunk unit's cost paid to the side that sank it

// All tech ids (for skirmish everything unlocked).
const ALL_TECH = [
  ...Object.keys(HULLS), ...Object.keys(WEAPONS), ...Object.keys(BUILDINGS), ...Object.keys(MISSILES), ...Object.keys(ENGINES), ...Object.keys(ARMORS), ...Object.keys(RESEARCH)
];

/* ---------- Design library: 10 premade designs for each Bunker level (Tier 1-4 premades) ---------- */
// Every tier row has one design per role column, in this order, so the rows read like a table.
// a scout, 4 ships, an attack sub, an anti-sub hunter (ship on odd tiers, sub on even), a helicopter,
// a plane (fighter on odd tiers, bomber on even) and a special (missile defense / jammer escort)
const LIBRARY_ROLES = ['Scout', 'Warship', 'Long range', 'Raider', 'Anti-air', 'Attack sub', 'Anti-sub', 'Helicopter', 'Plane', 'Special'];
// Engines put each role in a speed band: Scouts ~36-45, Raiders always the fastest engine, the battle line
// (Warship, Anti-air, Special, Attack sub) ~26-29 so escorts keep pace, Long range ~20-26, Anti-sub ~28-43, Helicopters ~36-39.
// Hull armor: Warships the most their Bunker level allows, Scouts none, the rest in between.
// Engine and hull armor levels: 0-2 at Bunker 1, up to 4 at Bunker 2, all 5 from Bunker 3.
// _ld(name, hull, hull tier, engine, hull armor, parts) — parts fill the mounts in order, the rest stay empty
const _ld = (name, hull, tier, engine, armor, w) => {
  const n = hullTier(hull, tier).mounts.length, parts = w.slice(0, n);
  while (parts.length < n) parts.push('none');
  return { name, hull, tier, engine, armor, w: parts };
};
const LIBRARY_ROWS = [
  [   // Tier 1 premades (Bunker 1)
    _ld('Picket', 'corvette', 1, 'boost', 'none', ['lmg', 'radarmast']),
    _ld('Corsair', 'destroyer', 1, 'turbine', 'medium', ['lmg', 'naval', 'lmg']),
    _ld('Bulwark', 'dreadnought', 1, 'turbine', 'light', ['naval', 'naval', 'radarmast']),
    _ld('Privateer', 'gunboat', 1, 'boost', 'light', ['lmg', 'raidkit', 'lmg']),
    _ld('Picket Flak', 'gunboat', 1, 'turbine', 'light', ['radarmast', 'flakgun', 'flakgun']),
    _ld('Stinger', 'submarine', 1, 'turbine', 'light', ['torpedo', 'torpedo']),
    _ld('Sub Chaser', 'gunboat', 1, 'boost', 'light', ['sonarset', 'depth', 'depth']),
    _ld('Gunship', 'heli', 1, 'turbine', 'light', ['gunpod', 'rockets', 'rockets']),
    _ld('Sparrow', 'fighter', 1, 'turbine', 'light', ['gunpod', 'gunpod', 'radarmast']),
    _ld('Warden', 'gunboat', 1, 'turbine', 'light', ['ciws', 'ciws', 'lmg']),
  ],
  [   // Tier 2 premades (Bunker 2)
    _ld('Lookout', 'corvette', 2, 'boost', 'none', ['auto', 'radar2', 'sonarset']),
    _ld('Lancer', 'destroyer', 2, 'turbine', 'fortress', ['auto', 'naval', 'torpedo', 'radarmast']),
    _ld('Howler', 'destroyer', 2, 'turbine', 'light', ['auto', 'howitzer', 'tordef', 'radarmast']),
    _ld('Cutlass', 'gunboat', 2, 'hydrofoil', 'medium', ['auto', 'raidkit', 'hetorp', 'lightar2']),
    _ld('Aegis', 'destroyer', 2, 'turbine', 'medium', ['flakgun', 'sam', 'auto', 'radar2']),
    _ld('Shark', 'attacksub', 2, 'turbine', 'medium', ['torpedo', 'hetorp', 'subH']),
    _ld('Barracuda', 'submarine', 2, 'boost', 'light', ['hunter', 'hunter', 'sonar2']),
    _ld('Hawk', 'heli', 2, 'turbine', 'medium', ['gunpod', 'rockets', 'airtorp', 'radarmast']),
    _ld('Stuka', 'divebomber', 2, 'turbine', 'light', ['bombs', 'bombs', 'hebomb', 'airL']),
    _ld('Bastion', 'destroyer', 2, 'turbine', 'medium', ['ciws', 'naval', 'ciws', 'tordef']),
  ],
  [   // Tier 3 premades (Bunker 3)
    _ld('Watchtower', 'corvette', 3, 'boost', 'none', ['auto', 'radar3', 'sonar2', 'twin']),
    _ld('Leviathan Mk I', 'dreadnought', 3, 'nuclear', 'hull5', ['naval', 'naval', 'heavyar3', 'twin', 'ciws', 'radar2']),
    _ld('Longbow', 'destroyer', 3, 'turbine', 'medium', ['auto', 'cruise', 'cruise', 'tordef', 'radar2']),
    _ld('Buccaneer', 'gunboat', 3, 'fusion', 'heavy', ['twin', 'heavytorp', 'raidkit', 'lightar3']),
    _ld('Typhoon', 'destroyer', 3, 'turbine', 'heavy', ['twin', 'heavyflak', 'sam', 'flakgun', 'radar2']),
    _ld('Wolf Sub', 'submarine', 3, 'turbine', 'heavy', ['heavytorp', 'heavytorp', 'torpedo', 'sonar2']),
    _ld('Sea Urchin', 'gunboat', 3, 'boost', 'medium', ['hedgehog', 'heavydepth', 'auto', 'sonar2']),
    _ld('Battle Heli', 'heli', 3, 'boost', 'heavy', ['heavygun', 'rockets', 'rockets', 'airH', 'radarmast']),
    _ld('Super Hornet', 'fighter', 3, 'turbine', 'medium', ['aam', 'aam', 'heavygun', 'flares', 'radar2']),
    _ld('Shroud', 'destroyer', 3, 'turbine', 'heavy', ['ciws', 'twinciws', 'jammer', 'auto', 'radar2']),
  ],
  [   // Tier 4 premades (Bunker 4)
    _ld('Overwatch', 'corvette', 3, 'boost', 'none', ['twin', 'radar4', 'sonar2', 'twin']),
    _ld('Behemoth', 'behemoth', 1, 'boost', 'hull5', ['naval', 'naval', 'vls', 'ciws', 'flakgun', 'depth', 'twin', 'radar2']),
    _ld('Railstorm', 'dreadnought', 3, 'boost', 'medium', ['railgun', 'railgun', 'rotary', 'lightar3', 'twin', 'radarmast']),
    _ld('Marauder', 'gunboat', 3, 'fusion', 'heavy', ['twin', 'rotary', 'raidkit', 'lightar4']),
    _ld('Carrier', 'carrier', 1, 'boost', 'heavy', ['flakgun', 'radarmast', 'flakgun', 'ciws']),
    _ld('Nuclear Sub', 'kraken', 1, 'boost', 'heavy', ['heavytorp', 'heavytorp', 'subcruise', 'sonarset', 'heavytorp', 'subcruise', 'heavytorp']),
    _ld('Abyss Hunter', 'attacksub', 3, 'boost', 'medium', ['swarmtorp', 'hunter', 'sonar3']),
    _ld('Firestorm', 'heli', 3, 'boost', 'heavy', ['heavyrockets', 'heavyrockets', 'heavygun', 'airH', 'radar2']),
    _ld('Sky Fortress', 'skyfortress', 1, 'nuclear', 'medium', ['gunpod', 'aam', 'rockets', 'radarmast', 'bombs', 'bombs', 'aam']),
    _ld('Citadel', 'dreadnought', 3, 'boost', 'heavy', ['twinciws', 'twinciws', 'sam2', 'ciws', 'tordef', 'radar2']),
  ],
];
// lv: the Bunker level (premade row); role: the column the design sits in
const LIBRARY = LIBRARY_ROWS.flatMap((row, i) => row.map((d, c) => Object.assign(d, { lv: i + 1, role: LIBRARY_ROLES[c] })));
const SAVED_SLOTS = 20;   // your own saved designs to start with: two named rows of 10 (players can add, rename and delete rows)
function defaultFleet() {
  // the 4 open slots: a scout, a fighting ship, a sub and a helicopter; the 6 Design Bureau slots hold the other Tier 1 premades
  return ['Picket', 'Corsair', 'Stinger', 'Gunship', 'Bulwark', 'Privateer', 'Picket Flak', 'Sub Chaser', 'Sparrow', 'Warden'].map(n => Object.assign({}, LIBRARY.find(x => x.name === n)));
}
/* ---------- Refit Yard: permanent campaign perks bought with Merit ----------
   Merit per campaign win: MERIT.win + 1 per star, + MERIT.first on a first clear, + MERIT.newStar per star above your best.
   Perks only change the campaign player's own starting kit and crews — never the enemy's units, bunker or income. */
const MERIT = { win: 2, first: 4, newStar: 2, cost: [6, 10, 16, 24], vet: 3 };   // vet: extra Merit for every Veteran win
// Veteran replays of cleared missions: a sharper enemy (skill x1.35, at least +0.3; no training dawdle, half the opening
// calm), one more battery, tougher bosses. Never a player nerf, never a timer.
// Veteran stars are kept separately (stars[id + 'v']), so 7 missions are 14 stages.
const VETERAN = { diff: 1.35, minAdd: 0.3, maxGuns: 1, bossHp: 1.35, calm: 0.5 };
const veteranDiff = d => Math.max(d * VETERAN.diff, d + VETERAN.minAdd);
const perkPct = v => Math.round(v * 100) + '%';
const PERKS = [   // every perk has 4 ranks (MERIT.cost)
  { id: 'warchest', name: 'War Chest', icon: 'svg:coin', vals: [50, 100, 150, 200], fmt: v => '+' + v, tip: 'Starting supply' },
  { id: 'rig', name: 'Forward Rig', icon: 'bld:rig', vals: [1, 2, 3, 4], fmt: v => 'Lv' + v, tip: 'Start with an Oil Rig' },
  { id: 'battery', name: 'Shore Battery', icon: 'bld:gun', vals: [1, 2, 3, 4], fmt: v => '×' + v, tip: 'Coastal Batteries on the front pads' },
  { id: 'sonar', name: 'Listening Post', icon: 'bld:sonarst', vals: [1, 2, 3, 4], fmt: v => 'Lv' + v, tip: 'Sonar Station in front of your bunker' },
  { id: 'radar', name: 'Radar Picket', icon: 'bld:radarst', vals: [1, 2, 3, 4], fmt: v => 'Lv' + v, tip: 'Radar Station in front of your bunker' },
  { id: 'bunker', name: 'Thick Walls', icon: 'bld:command', vals: [0.1, 0.2, 0.3, 0.4], fmt: v => '+' + perkPct(v), tip: 'Command Bunker HP' },
  { id: 'tooling', name: 'Fast Tooling', icon: 'bld:hq', vals: [0.1, 0.2, 0.3, 0.4], fmt: v => '-' + perkPct(v), tip: 'Command Bunker upgrade time' },
  { id: 'research', name: 'Fast Research', icon: 'bld:lab', vals: [0.1, 0.2, 0.3, 0.4], fmt: v => '+' + perkPct(v), tip: 'Research speed' },
  { id: 'build', name: 'Slipway Crews', icon: 'bld:factory', vals: [0.1, 0.2, 0.3, 0.4], fmt: v => '+' + perkPct(v), tip: 'Factory build speed' },
  { id: 'plating', name: 'Hull Plating', icon: 'svg:shield', vals: [0.05, 0.1, 0.15, 0.2], fmt: v => '+' + perkPct(v), tip: 'Hull on every unit you launch' },
  { id: 'oil', name: 'Oil Survey', icon: 'svg:oil', vals: [0.05, 0.1, 0.15, 0.2], fmt: v => '+' + perkPct(v), tip: 'Oil Rig income' },
  { id: 'gunnery', name: 'Gun Crews', icon: 'svg:shell', vals: [0.05, 0.1, 0.15, 0.2], fmt: v => '+' + perkPct(v), tip: 'Damage from every unit you launch' },
  { id: 'engines', name: 'Engine Crews', icon: 'svg:prop', vals: [0.05, 0.1, 0.15, 0.2], fmt: v => '+' + perkPct(v), tip: 'Speed of every unit you launch' },
  { id: 'signals', name: 'Signal Corps', icon: 'svg:mast', vals: [5, 10, 15, 20], fmt: v => '+' + v, tip: 'Sight on every unit you launch' },
  { id: 'salvage', name: 'Salvage Rights', icon: 'bld:scrapper', vals: [0.05, 0.1, 0.15, 0.2], fmt: v => '+' + perkPct(v), tip: 'Supply for every enemy sunk (of its cost)' },
  { id: 'missile', name: 'Missile Crews', icon: 'ui:m_harpoon', vals: [0.1, 0.2, 0.3, 0.4], fmt: v => '-' + perkPct(v), tip: 'Missile build time' },
];
const PERK_RANKS = 4;
// Campaign enemies get Refit Yard perks too, so the fight stays fair as your own perks grow: a Merit budget per
// mission (about what a player has earned by then), x1.5 on Veteran, spent rank by rank in this order.
// Only crew and kit values — never buildings — so their base layout stays the AI's own.
const ENEMY_MERIT = [0, 10, 24, 40, 48, 56, 66, 74, 84, 92];
const ENEMY_PERK_ORDER = ['warchest', 'bunker', 'plating', 'gunnery', 'build', 'oil', 'salvage', 'research', 'tooling', 'engines', 'missile', 'signals'];
function enemyPerkRanks(missionIdx, vet) {
  let budget = Math.round((ENEMY_MERIT[missionIdx] || 0) * (vet ? 1.5 : 1));
  const ranks = {};
  for (let rank = 0; rank < PERK_RANKS; rank++) for (const id of ENEMY_PERK_ORDER) {
    if ((ranks[id] || 0) !== rank || budget < MERIT.cost[rank]) continue;
    budget -= MERIT.cost[rank]; ranks[id] = rank + 1;
  }
  return ranks;
}
// starting pads for perk buildings (pad 0-5 is the front row, top to bottom; the bunker sits behind 2 and 3)
const PERK_PADS = { radar: 2, sonarst: 3, gun: [1, 4, 0, 5] };
// {perkId: value} for the ranks bought (0 when not bought)
function perkValues(ranks) {
  const out = {};
  for (const P of PERKS) { const r = Math.min(P.vals.length, (ranks && ranks[P.id]) | 0); out[P.id] = r ? P.vals[r - 1] : 0; }
  return out;
}

/* ---------- Classic rules (Quick Battle): 5 lanes, no fog, small tech list, double income, short matches ---------- */
const CLASSIC = {
  lanes: 5, hq: 1500, supply: 300, maxBase: 2, incomeMul: 2,   // tuned in tools/arena (arena_classic.json): ~5 min matches
  tech: ['corvette', 'gunboat', 'destroyer', 'submarine', 'heli',
    'none', 'lmg', 'auto', 'flakgun', 'depth', 'torpedo', 'rockets', 'naval', 'gunpod', 'radarmast', 'sonarset', 'lightar1', 'airL', 'subL',
    'rig', 'flak', 'shipyard', 'factory', 'diesel', 'turbine', 'light'],   // no Coastal Battery: with it, Classic games stall past 18 minutes
  fleet: ['Corsair', 'Stinger', 'Sub Chaser', 'Gunship', 'Bulwark', 'Picket Flak', 'Lancer', 'Picket'],
};
// Rising Tide (overtime): a symmetric stalemate breaker — the same rule for both sides, never a bot bonus.
// Past `at` seconds, every hit on either bunker is multiplied by 1 + dmgPerMin per minute of overtime, both sides
// earn 1 + incomePerMin per minute more, and both bunkers flood: drain x maxhp per second, growing by +100% a minute.
// Campaign missions only get it when they set `overtime` (a number of seconds or an object like these).
const OVERTIME = {
  classic: { at: 240, dmgPerMin: 0.5, incomePerMin: 0.2, drain: 0.0016 },
  full: { at: 1200, dmgPerMin: 0.25, incomePerMin: 0.15, drain: 0.0008 },
};
CLASSIC.overtime = OVERTIME.classic;
// a Classic fleet: keeps the given designs where Classic rules allow them, the Classic set elsewhere
function classicFleet(base) {
  const tech = new Set(CLASSIC.tech), ok = d => designValid(d, tech) && designStats(d).baseReq <= CLASSIC.maxBase;
  const def = CLASSIC.fleet.map(n => sanitizeDesign(LIBRARY.find(x => x.name === n))).filter(ok);
  const out = [];
  for (let i = 0; i < FLEET_SLOTS; i++) {
    const d = base && base[i] ? sanitizeDesign(base[i]) : null;
    out.push(d && ok(d) ? d : def[i % def.length]);
  }
  return out;
}
function starterCampaignFleet() {
  return [
    { name: 'Picket', hull: 'corvette', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg'] },
    { name: 'Brawler', hull: 'gunboat', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg', 'lmg'] },
    { name: 'Escort', hull: 'gunboat', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg', 'lmg'] },
    { name: 'Raider', hull: 'corvette', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg'] },
    { name: 'Guardian', hull: 'gunboat', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg', 'lmg'] },
    { name: 'Spare 6', hull: 'corvette', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg'] },
    { name: 'Spare 7', hull: 'gunboat', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg', 'lmg'] },
    { name: 'Spare 8', hull: 'corvette', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg'] },
    { name: 'Spare 9', hull: 'gunboat', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg', 'lmg'] },
    { name: 'Spare 10', hull: 'corvette', tier: 1, engine: 'diesel', sensor: 'optics', w: ['lmg'] },
  ];
}

/* ---------- Campaign ---------- */
// Enemy fleet designs referenced by missions.
const ENEMY_DESIGNS = {
  skiff:   { name: 'Skiff', hull: 'corvette', tier: 'auto', w: ['auto'] },
  skiff2:  { name: 'MG Skiff', hull: 'corvette', tier: 'auto', w: ['lmg', 'lmg'] },
  torpskiff:{ name: 'Torpedo Skiff', hull: 'corvette', tier: 'auto', w: ['torpedo'] },
  cutter:  { name: 'Cutter', hull: 'gunboat', tier: 'auto', w: ['auto', 'auto'] },
  cutter2: { name: 'Heavy Cutter', hull: 'gunboat', tier: 'auto', w: ['auto', 'sonarset', 'depth'] },
  rocketboat:{ name: 'Blast Boat', hull: 'gunboat', tier: 'auto', w: ['hetorp', 'auto'] },
  tender:  { name: 'Tender', hull: 'gunboat', tier: 'auto', w: ['crane', 'auto'] },
  reaver:  { name: 'Reaver', hull: 'destroyer', tier: 'auto', w: ['auto', 'naval', 'auto'] },
  reaverT: { name: 'Reaver-T', hull: 'destroyer', tier: 'auto', w: ['torpedo', 'naval', 'torpedo'] },
  reaverM: { name: 'Reaver-M', hull: 'destroyer', tier: 'auto', w: ['auto', 'vls', 'auto'] },
  titan:   { name: 'Titan', hull: 'dreadnought', tier: 'auto', w: ['naval', 'naval', 'radarmast', 'depth', 'auto'] },
  titanM:  { name: 'Titan-M', hull: 'dreadnought', tier: 'auto', w: ['vls', 'naval', 'auto', 'crane'] },
  reaverD: { name: 'Reaver-D', hull: 'destroyer', tier: 'auto', w: ['depth', 'naval', 'sonarset', 'flakgun'] },
  sub1:    { name: 'U-Raider', hull: 'submarine', tier: 'auto', w: ['torpedo', 'torpedo'] },
  sub2:    { name: 'Deep Lancer', hull: 'submarine', tier: 'auto', w: ['heavytorp', 'torpedo'] },
  subM:    { name: 'Siege Sub', hull: 'submarine', tier: 'auto', w: ['subcruise', 'torpedo'] },
  heli1:   { name: 'Gunship', hull: 'heli', tier: 'auto', w: ['gunpod', 'rockets'] },
  heliD:   { name: 'Sub Hunter', hull: 'heli', tier: 'auto', w: ['depth', 'depth', 'gunpod'] },
  fighter1:{ name: 'Interceptor', hull: 'fighter', tier: 'auto', w: ['gunpod', 'aam'] },
  strike:  { name: 'Striker', hull: 'divebomber', tier: 'auto', w: ['bombs', 'rockets'] },
  bomber1: { name: 'Raven', hull: 'carpet', tier: 'auto', w: ['bombs', 'bombs', 'depth'] },
  torpbomb:{ name: 'Sea Raven', hull: 'divebomber', tier: 'auto', w: ['airtorp', 'bombs'] },
  jamDest: { name: 'Shadow', hull: 'destroyer', tier: 'auto', w: ['auto', 'jammer', 'naval', 'radarmast'] },
  silo1:   { name: 'Warden-A', hull: 'destroyer', tier: 'auto', w: ['flakgun', 'naval', 'ciws', 'radarmast'] },
  giantB:  { name: 'Colossus', hull: 'behemoth', tier: 1, w: ['naval', 'naval', 'vls', 'ciws', 'flakgun', 'depth', 'twin', 'radar2'] },
  giantK:  { name: 'Abyssal', hull: 'kraken', tier: 1, w: ['heavytorp', 'heavytorp', 'subcruise', 'sonarset', 'heavytorp', 'torpedo', 'heavytorp'] },
  giantF:  { name: 'Black Wing', hull: 'skyfortress', tier: 1, w: ['gunpod', 'aam', 'rockets', 'radarmast', 'bombs', 'bombs', 'aam'] },
};

// Bosses (spawned by script every few minutes in their mission). Multi-part fights:
//  parts[] — modules with their own HP, drawn at a mount position (sprite space). Shots aimed at a boss lock onto the
//            nearest live part; a hit near a live part damages that part first. A destroyed part silences its mounts
//            (engines: the boss slows by `slow`). hp = core HP (the boss sinks when the core is gone).
//  phase2At — share of total HP (core + parts) where phase 2 starts: faster, and the special unlocks.
//  special — telegraphed for `warn` seconds with a red lane band, then fires; repeats every `cd` seconds.
//            broadside: a salvo of heavy shells along the band ahead of the boss (ships only).
//            carpetRun: a carpet of bombs along the band (ships and subs).
const BOSSES = {
  leviathan: {
    name: 'LEVIATHAN', art: 'leviathan', hull: 'dreadnought', scale: 1.9, hp: 3200, speed: 12, sensor: 'optics',
    w: ['naval', 'naval', 'naval', 'sam', 'sonarset', 'depth'],
    mounts: [{ t: 'L', x: 65, y: 40 }, { t: 'L', x: 65, y: 92 }, { t: 'L', x: 50, y: 66 }, { t: 'L', x: 80, y: 66 }, { t: 'S', x: 41, y: 24 }, { t: 'S', x: 89, y: 24 }],
    parts: [
      { kind: 'turret', mounts: [0], hp: 650 },
      { kind: 'turret', mounts: [1], hp: 550 },
      { kind: 'turret', mounts: [2], hp: 450 },
      { kind: 'turret', mounts: [3], hp: 450 },
      { kind: 'engine', mounts: [4, 5], x: 65, y: 16, hp: 700, slow: 0.55 },
    ],
    phase2At: 0.5, phase2Speed: 1.6,
    special: { kind: 'broadside', warn: 2.5, cd: 15, reach: 640, shots: 12, dmg: 95, splash: 55 },
  },
  stormcrow: {
    name: 'STORMCROW', art: 'stormcrow', hull: 'carpet', tier: 3, scale: 1.9, hp: 2000, sensor: 'searchradar',
    w: ['bombs', 'bombs', 'bombs', 'bombs'],
    parts: [
      { kind: 'engine', mounts: [1], hp: 320, slow: 0.8 },
      { kind: 'engine', mounts: [2], hp: 320, slow: 0.8 },
      { kind: 'hangar', mounts: [0, 3], x: 64, y: 59, hp: 400 },
    ],
    phase2At: 0.5, phase2Speed: 1.35,
    special: { kind: 'carpetRun', warn: 2.5, cd: 13, reach: 720, shots: 16, dmg: 70, splash: 46 },
  },
};
const BOSS = BOSSES.leviathan;

// Tutorial (mission 1): each order stays on screen until it is done. Short verb + noun, an icon (bld:kind / unit),
// a key cap and a focus the HUD points at: {pad:'free-back'|'free-front'} | {card:0} | {lane:true} | {kind:'rig'} | {ship:'own'} | {bunker:'enemy'}.
const TUTORIAL = [
  { text: 'Build Oil Rig', icon: 'bld:rig', key: 'Z', focus: { pad: 'free-back' }, done: (G, s) => s.buildings.some(b => b.kind === 'rig') },
  { text: 'Pick a lane', icon: 'lane', key: 'W/S', focus: { lane: true }, done: (G, s) => s.lane !== s.tutLane0 },
  { text: 'Launch a ship', icon: 'unit', key: '1', focus: { card: 0 }, done: (G, s) => s.stats.launched >= 1 },
  { text: 'Build Shipyard', icon: 'bld:shipyard', key: ',', focus: { pad: 'free-back' }, done: (G, s) => s.buildings.some(b => b.kind === 'shipyard') },
  { text: 'Build Coastal Battery', icon: 'bld:gun', key: 'X', focus: { pad: 'free-front' }, done: (G, s) => s.buildings.some(b => b.kind === 'gun') },
  { text: 'Hold a ship', icon: 'hold', key: 'Click', focus: { ship: 'own' }, done: (G, s) => !!s.didHold },
  { text: 'Upgrade a building', icon: 'up', key: 'E', focus: { kind: 'rig' }, done: (G, s) => s.buildings.some(b => b.kind !== 'factory' && b.lvl > 1) },
  { text: 'Sink their bunker', icon: 'bunker', key: '', focus: { bunker: 'enemy' }, done: (G) => G.time > (G.tutDoneT || 1e9) },
];

const _ALLB = ['rig', 'gun', 'shipyard', 'silo', 'flak', 'airbase', 'factory', 'radar', 'arty', 'subpen', 'sonarst', 'lab', 'bureau', 'repair', 'scrapper'];
const CAMPAIGN = [
  {
    id: 'c1', name: 'Shakedown', lanes: 7, objective: 'destroy', tutorial: true, maxBase: 1,
    unlock: ['corvette', 'gunboat', 'lmg', 'auto', 'rig', 'gun', 'factory', 'shipyard', 'diesel', 'none'],
    enemy: { base: 1, maxBase: 1, diff: 0.2, designs: ['skiff', 'cutter'], builds: ['factory'], hq: 1500, maxGuns: 0, maxRigs: 0, calm: 150, slow: 0.5 },
    player: { supply: 250 },
    par: 480,
    brief: "Commander, welcome to Tidewatch Coastal Command.\n\nThis is a training run against a small Obsidian Armada outpost. Follow the orders at the top of the screen: build an Oil Rig, launch ships down a lane, add a Shipyard and a Coastal Battery — then sink their Command Bunker.",
    tips: [],
  },
  {
    id: 'c2', name: 'Silent Running', lanes: 7, objective: 'destroy', maxBase: 2,
    unlock: ['destroyer', 'naval', 'lightar1', 'heavyar1', 'raidkit', 'ciws', 'turbine', 'light', 'depth', 'torpedo', 'sonarset', 'sonarst', 'bureau', 'repair', 'scrapper'],
    gift: ['Sub Chaser', 'Corsair'], playerPrebuilt: [['sonarst', 1]],
    enemy: { base: 1, diff: 0.25, calm: 90, designs: ['sub1', 'torpskiff', 'cutter'], builds: ['rig', 'gun', 'subpen', 'factory', 'sonarst'], hq: 1500, maxBase: 1, maxGuns: 1, maxRigs: 0, prebuilt: [['subpen', 1]], slow: 0.2 },
    player: { supply: 260 },
    par: 540,
    brief: "TWIST — an all-submarine wolfpack.\n\nThe Armada fleet here runs submerged. Without SONAR, subs only show up at 40% of your sight range, and only Depth Charges and Torpedoes can hurt them.\n\nNew: the Sonar fitting and Sonar Station (J), Depth Charges (super effective vs subs), Torpedoes, the Destroyer, the Design Bureau (L) for more design slots, HQ Repair (O) to patch your bunker, and the Salvage Yard (P). A Sub Chaser joins your fleet. Your Command Bunker can now reach Lv2 (U) for tier II hulls.",
    tips: ['Sonar sees subs out to full sight (blue ring). Sub Chasers carry sonar AND depth charges.', 'A Sonar Station on a front pad covers the water near your shore.'],
  },
  {
    id: 'c3', name: 'Stormcrow', lanes: 7, objective: 'destroy', maxBase: 3,
    unlock: ['flak', 'flakgun', 'radar', 'radarmast', 'boost', 'medium', 'airbase', 'heli', 'fighter', 'gunpod', 'rockets', 'aam', 'sam', 'airL', 'flares', 'lab', 'aaguns', 'proxfuse'],
    gift: ['Picket Flak', 'Gunship'],
    enemy: { base: 1, diff: 0.44, designs: ['skiff2', 'cutter', 'heli1', 'rocketboat', 'heli1'], builds: ['rig', 'gun', 'shipyard', 'airbase', 'factory', 'radar', 'flak'], hq: 2000, maxBase: 2, maxGuns: 1, maxRigs: 3, boss: 'stormcrow', bossEvery: 180, bossFirst: 150 },
    player: { supply: 280 },
    par: 600,
    brief: "BOSS — the STORMCROW, a giant bomber that sweeps a whole lane and flattens every ship under it.\n\nWithout RADAR you only see aircraft at 40% of your sight range. Flak Guns and Flak Towers are super effective against aircraft.\n\nNew: Flak, Radar (fitting and station), helicopters, Fighters and the Air Base, the Research Lab (K, then T to research), and Bunker Lv3 for tier III hulls.",
    tips: ['Radar sees aircraft out to full sight (orange ring). A Picket Flak carries radar and a flak gun.', 'Research AA Gunnery to make every autocannon super effective vs aircraft.'],
  },
  {
    id: 'c4', name: 'Hold the Light', lanes: 7, objective: 'survive', survive: 360, maxBase: 4, gift: ['Stinger'],
    unlock: ['silo', 'harpoon', 'skyhunter', 'asroc', 'arty', 'subpen', 'submarine', 'attacksub', 'heavytorp', 'crane', 'ciws', 'hulls', 'turbo', 'lookouts', 'depthshells', 'longbarrels', 'hammer', 'subL', 'hunter', 'hetorp', 'tordef', 'howitzer', 'lightar2', 'heavyar2', 'coating', 'hedgehog', 'radar2', 'sonar2'],
    enemy: { base: 2, diff: 0.72, designs: ['cutter2', 'reaver', 'heli1', 'sub1', 'skiff2', 'rocketboat'], builds: ['rig', 'gun', 'shipyard', 'silo', 'airbase', 'factory', 'radar', 'subpen', 'sonarst'], hq: 4200, maxGuns: 3, maxRigs: 4, missiles: ['harpoon'], missileRate: 1.4, prebuilt: [['silo', 1], ['shipyard', 1]], startSupply: 280, calm: 25 },
    player: { supply: 320 },
    par: 360,
    brief: "TWIST — a siege. The Armada throws wave after wave, plus missiles, at Saltmarch Light. Hold out for 6 minutes (or sink their bunker).\n\nNew: the Missile Silo — it builds and stores missiles; press R, then click a ship to fire a Harpoon. Artillery (click it, Aim, click a spot). Your own Submarines and Sub Pen, Repair Cranes, CIWS, and Bunker Lv4 for building level 4.",
    tips: ['CIWS ships shoot down incoming missiles.', 'Pick a volley with the mouse wheel, then Space fires it at the mouse.'],
  },
  {
    id: 'c8n', name: 'Eyes in the Dark', lanes: 7, objective: 'destroy', maxBase: 3, gift: ['Lookout'],
    unlock: ['spy', 'jammer', 'radar3', 'sonar3', 'seeker', 'twin', 'lightar3', 'heavyar3'],
    enemy: { base: 2, diff: 0.4, designs: ['jamDest', 'reaver', 'reaverT', 'heli1', 'cutter2', 'fighter1'], builds: _ALLB, hq: 2600, maxBase: 3, maxGuns: 2, maxRigs: 5, missiles: ['harpoon'], missileRate: 0.7, startSupply: 250, prebuilt: [['rig', 1], ['rig', 1]] },
    player: { supply: 320 },
    par: 720,
    brief: "TWIST — a hidden base. The Armada has dug in behind the fog on the far shore, with Jammer ships screening its fleet from radar.\n\nYou can't see an enemy building until a unit has scouted it. Build the new Spy Office: Lv1 shows every enemy building, Lv2 their supply, Lv3 their research and missiles, Lv4 what they are building and where.\n\nNew: the Spy Office, the Jammer, Radar and Sonar III, Twin Autocannons and level-3 armor plates.",
    tips: ['Unscouted enemy pads all look empty: send a scout or build a Spy Office.', 'Jammers hide nearby ships from radar; sonar still finds subs.'],
  },
  {
    id: 'c5', name: 'Leviathan', lanes: 7, objective: 'destroy', maxBase: 4,
    unlock: ['dreadnought', 'vls', 'divebomber', 'bombs', 'hebomb', 'airH', 'subH', 'heavyflak', 'heavydepth', 'heavybomb', 'heavygun', 'cruise', 'nuclear', 'heavy', 'hydrofoil', 'fortress', 'apshells', 'loaders', 'hunterkiller', 'damagectl'],
    enemy: { base: 2, diff: 0.4, designs: ['cutter2', 'skiff2', 'sub1', 'tender', 'torpskiff', 'fighter1'], builds: _ALLB, hq: 3000, maxGuns: 4, maxRigs: 5, missiles: ['harpoon', 'skyhunter'], missileRate: 1, startSupply: 350, slow: 0.8, boss: 'leviathan', bossEvery: 260, bossFirst: 180 },
    player: { supply: 340 },
    par: 780,
    brief: "BOSS — the LEVIATHAN, the Armada flagship, returns to the fight every few minutes.\n\nNew: the Dreadnought hull, Missile Cells, Cruise Missiles, Bombers, heavy guns and depth charges, Engine 3-4, Armor 4 and four research projects.",
    tips: ['The Leviathan is slow. Torpedoes, Dive Bombers and Harpoons wear it down.', 'Dive Bombers and Fighters patrol a line: click the card, then click the water.'],
  },
  {
    id: 'c9n', name: 'Missile Crisis', lanes: 7, objective: 'destroy', maxBase: 4,
    unlock: ['cluster', 'skyburst', 'depthstorm', 'interceptor', 'twinciws'],
    enemy: { base: 3, diff: 0.6, designs: ['silo1', 'reaverM', 'sub2', 'strike', 'cutter2', 'fighter1'], builds: _ALLB, hq: 3000, maxGuns: 3, maxRigs: 5, missiles: ['harpoon', 'skyhunter', 'asroc', 'cluster', 'skyburst', 'interceptor'], missileRate: 2.2, startSupply: 380, prebuilt: [['silo', 2], ['silo', 1], ['rig', 1]] },
    player: { supply: 380 },
    par: 780,
    brief: "TWIST — a missile battery island. Their silos are full and they fire often.\n\nOne CIWS stops one silo missile at a time and a Twin CIWS stops two; Interceptors stored in your silos shoot down whole volleys while switched on.\n\nNew: area missiles (Cluster Barrage, Skyburst, Depth Storm — Shift + R/F/G), Interceptors and the Twin CIWS.",
    tips: ['Keep a Warden or Bastion with every push: CIWS thins their volleys.', 'Interceptors cost 150 but build in 5s: stock them before their silos are full.'],
  },
  {
    id: 'c6', name: 'Black Tide', lanes: 7, objective: 'destroy', maxBase: 4,
    unlock: ['carpet', 'airtorp', 'subcruise', 'subsam', 'bunkerbust', 'longsensors', 'railgun', 'wakehoming', 'rotary', 'sam2', 'swarmtorp', 'hehtorp', 'flares2', 'subsam2', 'heavyrockets', 'radar4', 'sonar4', 'lightar4', 'heavyar4'],
    enemy: { base: 3, diff: 0.75, designs: ['cutter2', 'reaverM', 'sub2', 'torpbomb', 'titan', 'bomber1'], builds: _ALLB, hq: 3000, maxGuns: 6, maxRigs: 5, missiles: ['harpoon', 'skyhunter', 'asroc', 'interceptor', 'cluster'], missileRate: 1.1, startSupply: 330, slow: 0.8, prebuilt: [['gun', 3], ['gun', 3], ['gun', 2], ['flak', 2], ['flak', 2], ['silo', 1]] },
    player: { supply: 360 },
    par: 900,
    brief: "TWIST — an assault on a fortress. The Black Tide sits behind heavy batteries and flak, and its silos are stocked with missiles.\n\nNew: Heavy Bombers, Anti-Radar Coating (hides bombers from radar), Siege Missiles for subs, Radar and Sonar III, and Bunker Busters research.",
    tips: ['Siege Subs and coated bombers slip past the fortress guns.', 'Turn your Interceptors on before their volley lands.'],
  },
  {
    id: 'c10n', name: 'Iron Giants', lanes: 7, objective: 'destroy', maxBase: 4, gift: ['Behemoth'],
    unlock: ['behemoth', 'kraken', 'skyfortress', 'carrier', 'fusion', 'hull5'],
    enemy: { base: 3, diff: 0.6, designs: ['giantB', 'giantK', 'giantF', 'reaverM', 'cutter2', 'fighter1'], builds: _ALLB, hq: 3200, maxGuns: 3, maxRigs: 5, missiles: ['harpoon', 'skyhunter', 'asroc', 'interceptor', 'cluster', 'hammer'], missileRate: 0.9, startSupply: 350, prebuilt: [['rig', 2]] },
    player: { supply: 420 },
    par: 960,
    brief: "TWIST — the Armada's super-ships. Colossus battleships, Abyssal super-subs and Black Wing flying fortresses lead their fleet.\n\nSupers are huge but slow and expensive: focus them down with heavy torpedoes, Hammerfalls on their shore and bombers — or build your own.\n\nNew: the four super hulls (Behemoth, Nuclear Sub, Sky Fortress, Carrier), Engine 5 and Armor 5.",
    tips: ['A super ship is one big target: Harpoons and heavy torpedoes pay off.', 'Their Black Wing needs radar and real anti-air: SAMs and Skyhunters.'],
  },
  {
    id: 'c7', name: 'Grand Admiral', lanes: 7, objective: 'destroy', maxBase: 4,
    unlock: [],
    enemy: { base: 1, diff: 1.8, designs: ['cutter2', 'reaverD', 'sub2', 'heliD', 'titan', 'bomber1'], builds: _ALLB, hq: 3000, maxGuns: 5, maxRigs: 6, missiles: ['harpoon', 'skyhunter', 'asroc', 'interceptor', 'cluster', 'skyburst', 'depthstorm', 'hammer'], missileRate: 1.2, startSupply: 250, prebuilt: [['rig', 1]] },
    player: { supply: 250 },
    par: 1080,
    brief: "FINAL BATTLE — Grand Admiral Vorne, the Armada's best commander, on even terms.\n\nNo bosses, no tricks: the same tech you have and the same bunker — plus one Oil Rig already pumping. Out-build, out-think and out-fight the Admiral.",
    tips: ['The Admiral counters what it sees. Mix ships, subs and aircraft.'],
  },
];
