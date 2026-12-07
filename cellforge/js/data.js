'use strict';
/* =========================================================
   Bubble Armada — game data
   ========================================================= */

const WORLD = 6000;              // size of each open map (square)
const TRIAL_SECONDS = 15 * 60;
const MAX_LEVEL = 40;
const TIER_VAL = [0, 1, 1.45, 1.95];
const ROMAN = ['', 'I', 'II', 'III'];

const MAP_DEFS = [
  { name: 'Tide Pool',       hue: 195, sat: 55 },
  { name: 'Kelp Shallows',   hue: 140, sat: 45 },
  { name: 'Coral Drift',     hue: 14,  sat: 45 },
  { name: 'Sunken Reef',     hue: 228, sat: 45 },
  { name: 'Murk Marsh',      hue: 75,  sat: 40 },
  { name: 'Toxic Bloom',     hue: 290, sat: 45 },
  { name: 'Thermal Vents',   hue: 6,   sat: 55 },
  { name: 'Glacier Melt',    hue: 186, sat: 35 },
  { name: 'Crystal Grotto',  hue: 265, sat: 50 },
  { name: 'Midnight Trench', hue: 222, sat: 60 },
  { name: 'Biolume Abyss',   hue: 168, sat: 60 },
  { name: 'The Rift',        hue: 325, sat: 55 },
];
const FINAL_DEF = { name: 'Primordial Core', hue: 352, sat: 55 };

// ---------------- Parts (Bubble Tanks Arenas–style builder) ----------------
// Everything your tank has comes from a part you DRAG onto it. No upgrades, no tiers:
// stronger versions are separate parts that cost more points.
//   Hull bubbles cost Bubble Points (BP) · they hold your bubbles (health), add size & weight
//   Guns, specials and secondaries cost Gun Points (GP) · attached to the rim of a hull bubble
// Your Level sets your BP / GP budgets.
const U = 10;                                   // world pixels per tank unit
const CORE_R = 1.5;                             // core bubble radius (units)
const DESIGN_RADIUS = 8.5;                      // how far from the core you may build (units)
const bpFor = L => 4 + 3 * L;
const gpFor = L => 4 + Math.floor(1.5 * L);

const PARTS = {
  // ======================= HULL BUBBLES (BP) =======================
  bub_mini:    { name: 'Mini Bubble',     cat: 'body', bp: 1, br: 0.55, cap: 30,  icon: '∘', desc: 'Tiny connector bubble. +30 capacity. Great for linking parts.' },
  bub_s:       { name: 'Small Bubble',    cat: 'body', bp: 1, br: 0.8,  cap: 60,  icon: '○', desc: 'Light hull bubble. +60 capacity.' },
  bub_m:       { name: 'Medium Bubble',   cat: 'body', bp: 2, br: 1.15, cap: 125, icon: '◯', desc: 'Standard hull bubble. +125 capacity.' },
  bub_l:       { name: 'Large Bubble',    cat: 'body', bp: 4, br: 1.6,  cap: 260, icon: '⬤', desc: 'Big hull bubble. +260 capacity, but a big target.' },
  bub_huge:    { name: 'Giant Bubble',    cat: 'body', bp: 7, br: 2.15, cap: 500, icon: '●', desc: 'Enormous. +500 capacity — you will be hard to miss.' },
  bub_foam:    { name: 'Foam Bubble',     cat: 'body', bp: 2, br: 1.3,  cap: 90,  heavy: 0.3, icon: '⁘', desc: 'Light froth. Big and cheap, barely slows you down.' },
  bub_armor:   { name: 'Armored Bubble',  cat: 'body', bp: 3, br: 1.15, cap: 230, heavy: 1.6, icon: '◍', desc: 'Thick-walled. +230 capacity in a small space, but heavy.' },
  bub_plate:   { name: 'Plated Bubble',   cat: 'body', bp: 5, br: 1.35, cap: 400, heavy: 2.3, icon: '⬢', desc: 'Hex-plated slab. +400 capacity, very heavy.' },
  bub_regen:   { name: 'Living Bubble',   cat: 'body', bp: 3, br: 1.0,  cap: 110, regen: 1.5, icon: '❀', desc: 'Regrows +1.5 bubbles/sec while you are under half full.' },
  bub_spiked:  { name: 'Spiked Bubble',   cat: 'body', bp: 3, br: 1.0,  cap: 120, ram: 8, icon: '✹', desc: 'Studded hull: +8 ram damage/sec.' },
  bub_crystal: { name: 'Crystal Bubble',  cat: 'body', bp: 3, br: 1.0,  cap: 100, reflect: 0.06, icon: '◇', desc: 'Faceted hull: 6% chance to bounce shots back.' },
  bub_magnet:  { name: 'Magnet Bubble',   cat: 'body', bp: 2, br: 0.95, cap: 80,  pull: 45, icon: '⊃', desc: '+25px suction around every mouth.' },
  bub_shock:   { name: 'Shock Bubble',    cat: 'body', bp: 3, br: 1.0,  cap: 100, retaliate: 14, icon: '✧', desc: 'Shocks anything that rams you for 14 damage.' },
  bub_ballast: { name: 'Ballast Bubble',  cat: 'body', bp: 2, br: 1.0,  cap: 105, heavy: 1.3, knock: 0.2, icon: '◒', desc: 'Weighted keel: 20% less knockback.' },

  // ======================= PRIMARY GUNS (GP, left-click) =======================
  // every gun is a turret that aims at your mouse from where you attached it
  pea:      { name: 'Pea Cannon',      cat: 'gun', gp: 1, icon: '•', gun: { dmg: 10, delay: 0.35, speed: 620, life: 0.8, br: 5 }, desc: 'Cheap, reliable bubble shots.' },
  twin:     { name: 'Twin Cannon',     cat: 'gun', gp: 2, icon: '‖', gun: { dmg: 10, delay: 0.35, speed: 620, life: 0.8, br: 4.5, par: 2 }, desc: 'Two side-by-side barrels.' },
  triple:   { name: 'Triple Cannon',   cat: 'gun', gp: 3, icon: '⦀', gun: { dmg: 10, delay: 0.38, speed: 620, life: 0.8, br: 4.5, par: 3 }, desc: 'Three barrels firing as a wall.' },
  burst:    { name: 'Burst Rifle',     cat: 'gun', gp: 2, icon: '⁝', gun: { dmg: 9, delay: 0.7, speed: 700, life: 0.85, br: 4, burst: 3, gap: 0.07 }, desc: 'Fires tight 3-round bursts.' },
  rapid:    { name: 'Rapid Gun',       cat: 'gun', gp: 2, icon: '⋯', gun: { dmg: 7, delay: 0.12, speed: 720, life: 0.62, br: 3.6, jitter: 0.07 }, desc: 'Machine gun. Sprays fast, light shots.' },
  gatling:  { name: 'Gatling Pod',     cat: 'gun', gp: 4, icon: '⁂', gun: { dmg: 5, delay: 0.06, speed: 760, life: 0.6, br: 3.4, jitter: 0.1 }, desc: 'Triple-barrel spinner. A hose of bubbles.' },
  heavy:    { name: 'Heavy Cannon',    cat: 'gun', gp: 3, icon: '●', gun: { dmg: 34, delay: 0.7, speed: 560, life: 0.95, br: 8 }, desc: 'Big slow shells that hit hard.' },
  massive:  { name: 'Massive Cannon',  cat: 'gun', gp: 5, icon: '⬢', gun: { dmg: 100, delay: 1.5, speed: 480, life: 1.2, br: 13, pierce: 2 }, desc: 'Enormous shells that plough through 2 enemies.' },
  colossus: { name: 'Colossus Cannon', cat: 'gun', gp: 8, icon: '◉', gun: { dmg: 300, delay: 2.6, speed: 420, life: 1.4, br: 19, pierce: 4, knock: 600 }, desc: 'A wrecking ball. Pierces 4 and knocks enemies flying.' },
  spread3:  { name: 'Spread-3',        cat: 'gun', gp: 2, icon: '⋰', gun: { dmg: 8, delay: 0.45, speed: 560, life: 0.55, br: 4.5, pellets: 3, spread: 0.18 }, desc: 'Fan of 3 pellets. Short range.' },
  spread5:  { name: 'Spread-5',        cat: 'gun', gp: 4, icon: '⁖', gun: { dmg: 8, delay: 0.5, speed: 560, life: 0.6, br: 4.5, pellets: 5, spread: 0.15 }, desc: 'Fan of 5 pellets. Shreds packs and homing shots.' },
  spread7:  { name: 'Spread-7',        cat: 'gun', gp: 6, icon: '⁜', gun: { dmg: 8, delay: 0.55, speed: 560, life: 0.6, br: 4.5, pellets: 7, spread: 0.13 }, desc: 'Huge fan of 7 pellets.' },
  shotgun:  { name: 'Scattergun',      cat: 'gun', gp: 4, icon: '⁙', gun: { dmg: 7, delay: 0.8, speed: 640, life: 0.38, br: 4, pellets: 9, spread: 0.09, jitter: 0.06 }, desc: '9-pellet blast. Devastating point-blank.' },
  lancer:   { name: 'Needle Lancer',   cat: 'gun', gp: 3, icon: '➶', gun: { dmg: 32, delay: 0.9, speed: 960, life: 0.9, br: 5, pierce: 3, lance: true }, desc: 'Fast needles that pierce 3 targets.' },
  rail:     { name: 'Rail Spear',      cat: 'gun', gp: 6, icon: '⟶', gun: { dmg: 90, delay: 1.6, speed: 1600, life: 0.7, br: 5, pierce: 99, lance: true }, desc: 'Near-instant spear that pierces everything in line.' },
  longgun:  { name: 'Long Cannon',     cat: 'gun', gp: 5, icon: '⊸', gun: { dmg: 70, delay: 1.2, speed: 1100, life: 1.25, br: 6 }, desc: 'Sniper barrel. Huge range, heavy hits.' },
  beam:     { name: 'Beam Emitter',    cat: 'gun', gp: 4, icon: '═', gun: { beam: true, dps: 90, range: 270, width: 6 }, desc: 'Continuous short-range beam. No travel time.' },
  widebeam: { name: 'Wide Beam',       cat: 'gun', gp: 7, icon: '☰', gun: { beam: true, dps: 170, range: 300, width: 16 }, desc: 'A fat, searing beam that cuts through crowds.' },
  mortar:   { name: 'Bubble Mortar',   cat: 'gun', gp: 3, icon: '◎', gun: { dmg: 40, delay: 1.3, speed: 380, life: 1.0, br: 9, splash: 75, mortar: true }, desc: 'Shells burst in a splash at the end of their flight.' },
  cluster:  { name: 'Cluster Mortar',  cat: 'gun', gp: 6, icon: '❂', gun: { dmg: 30, delay: 1.5, speed: 380, life: 0.9, br: 10, splash: 60, mortar: true, cluster: 6 }, desc: 'Shell bursts into 6 bomblets that splash again.' },
  flak:     { name: 'Flak Cannon',     cat: 'gun', gp: 4, icon: '✳', gun: { dmg: 12, delay: 0.6, speed: 520, life: 0.45, br: 6, flak: 10 }, desc: 'Shells explode into a ring of shrapnel.' },
  seeker:   { name: 'Seeker Launcher', cat: 'gun', gp: 3, icon: '➹', gun: { dmg: 20, delay: 1.0, speed: 300, life: 2.6, br: 6, homing: true }, desc: 'Fires homing missiles at the nearest enemy.' },
  swarm:    { name: 'Swarm Launcher',  cat: 'gun', gp: 6, icon: '⇶', gun: { dmg: 12, delay: 1.2, speed: 280, life: 2.4, br: 4, homing: true, pellets: 4, spread: 0.5 }, desc: 'Volleys of 4 micro-missiles.' },
  chain:    { name: 'Chain Zapper',    cat: 'gun', gp: 4, icon: 'ϟ', gun: { chain: 4, dmg: 22, delay: 0.55, range: 420, jump: 200 }, desc: 'Lightning that leaps between up to 4 enemies.' },
  ricochet: { name: 'Ricochet Gun',    cat: 'gun', gp: 3, icon: '⟁', gun: { dmg: 16, delay: 0.4, speed: 640, life: 1.0, br: 5, bounce: 3 }, desc: 'Shots bounce to the next enemy up to 3 times.' },
  wave:     { name: 'Wave Gun',        cat: 'gun', gp: 3, icon: '≈', gun: { dmg: 14, delay: 0.3, speed: 560, life: 0.9, br: 5, wave: 40, pierce: 2 }, desc: 'Weaving shots that pierce 2 enemies.' },
  boomer:   { name: 'Boomerang Gun',   cat: 'gun', gp: 4, icon: '☾', gun: { dmg: 30, delay: 0.9, speed: 600, life: 1.2, br: 7, boomerang: true, pierce: 99 }, desc: 'Crescents fly out and come back, hitting everything twice.' },
  frost:    { name: 'Frost Cannon',    cat: 'gun', gp: 3, icon: '❄', gun: { dmg: 12, delay: 0.4, speed: 600, life: 0.8, br: 5, slow: 2.5 }, desc: 'Icy shots slow enemies for 2.5s.' },
  acid:     { name: 'Acid Sprayer',    cat: 'gun', gp: 3, icon: '☂', gun: { dmg: 6, delay: 0.16, speed: 430, life: 0.45, br: 4, acid: 14, jitter: 0.12 }, desc: 'Short spray that leaves burning puddles.' },
  vortex:   { name: 'Vortex Gun',      cat: 'gun', gp: 5, icon: '@', gun: { vortex: true, dmg: 70, delay: 2.4, speed: 220, life: 2.2, br: 12, pull: 260, radius: 140 }, desc: 'Slow orb that drags enemies in and grinds them.' },
  minelaunch:{ name: 'Mine Launcher',  cat: 'gun', gp: 3, icon: '⊛', gun: { mine: true, dmg: 55, delay: 1.1, speed: 750, life: 7, br: 7, splash: 70 }, desc: 'Lobs mines that sit and wait for enemies.' },

  // ======================= SPECIALS (GP, passive) =======================
  spike:     { name: 'Ram Spike',       cat: 'special', sub: 'Defense', gp: 1, icon: '✶', desc: '+12 ram damage/sec; collisions hurt you 6% less.' },
  reflector: { name: 'Reflector Plate', cat: 'special', sub: 'Defense', gp: 2, icon: '◗', desc: '12% chance per plate to bounce enemy shots back (max 50%).' },
  repair:    { name: 'Repair Pod',      cat: 'special', sub: 'Defense', gp: 2, icon: '✚', desc: '+2 bubbles/sec while you are under half full.' },
  guardorb:  { name: 'Guard Orbs',      cat: 'special', sub: 'Defense', gp: 3, icon: '⊚', desc: 'Two orbs circle you and block enemy shots (1.5s recharge).' },
  flare:     { name: 'Flare Tube',      cat: 'special', sub: 'Defense', gp: 2, icon: '⁂', desc: 'Every 4s pops flares that destroy nearby homing shots.' },
  siphon:    { name: 'Siphon Fang',     cat: 'special', sub: 'Defense', gp: 3, icon: '⚚', desc: 'Regrow bubbles equal to 3% of the damage you deal.' },
  sticky:    { name: 'Glue Gland',      cat: 'special', sub: 'Defense', gp: 1, icon: '❋', desc: 'Enemies that touch you are slowed for 2s.' },
  magnet:    { name: 'Bubble Magnet',   cat: 'special', sub: 'Utility', gp: 1, icon: '∩', desc: '+30px suction around every mouth.' },
  toxin:     { name: 'Toxin Vent',      cat: 'special', sub: 'Utility', gp: 2, icon: '☁', desc: 'Trails toxic bubbles that hurt enemies (10 dmg/sec).' },
  zap:       { name: 'Zap Coil',        cat: 'special', sub: 'Utility', gp: 3, icon: '↯', desc: 'Zaps up to 3 nearby enemies (8 dmg/sec each).' },
  drones:    { name: 'Drone Bay',       cat: 'special', sub: 'Utility', gp: 4, icon: '⊕', desc: 'Two mini drones orbit you and shoot nearby enemies.' },
  autoturret:{ name: 'Auto Turret',     cat: 'special', sub: 'Utility', gp: 3, icon: '⌖', desc: 'A turret that picks its own targets (8 dmg, 0.6s).' },
  pulse:     { name: 'Pulse Emitter',   cat: 'special', sub: 'Utility', gp: 3, icon: '◌', desc: 'Every 3s a shockwave hits and shoves nearby enemies.' },
  minedrop:  { name: 'Mine Dropper',    cat: 'special', sub: 'Utility', gp: 2, icon: '⊗', desc: 'Drops a mine behind you every 1.2s while moving.' },
  sonar:     { name: 'Sonar Dish',      cat: 'special', sub: 'Utility', gp: 1, unique: true, icon: '◠', desc: 'Marks tanks carrying parts you have not discovered.' },
  tentacle:  { name: 'Bubble Tentacle', cat: 'special', sub: 'Movement', gp: 1, icon: '∿', desc: '+9% speed.' },
  thruster:  { name: 'Thruster Pod',    cat: 'special', sub: 'Movement', gp: 2, icon: '▲', desc: '+6% speed and +25% acceleration.' },
  fins:      { name: 'Sail Fin',        cat: 'special', sub: 'Movement', gp: 1, icon: '⌇', desc: '+5% speed and 25% less knockback (max 75%).' },
  filter:    { name: 'Filter Mouth',    cat: 'special', sub: 'Mouths & Feeding', gp: 1, icon: '❦', mouth: { plant: 1, bite: 0.75 }, desc: 'HERBIVORE MOUTH. Eats green plant bubbles that touch it. Graze kelp by nosing this mouth into it.' },
  grinder:   { name: 'Grinder Mouth',   cat: 'special', sub: 'Mouths & Feeding', gp: 1, icon: '⚙', mouth: { meat: 1, bite: 0.75 }, desc: 'CARNIVORE MOUTH. Eats orange meat bubbles that touch it. +10 bite dmg/sec.' },
  jaw:       { name: 'Omni Jaw',        cat: 'special', sub: 'Mouths & Feeding', gp: 3, icon: 'ᗣ', mouth: { plant: 1, meat: 1, bite: 0.8 }, desc: 'OMNIVORE MOUTH. Eats both green and orange bubbles.' },
  funnel:    { name: 'Suction Funnel',  cat: 'special', sub: 'Mouths & Feeding', gp: 2, icon: '▽', mouth: { plant: 1, bite: 0.8, cone: 170 }, desc: 'HERBIVORE MOUTH. Sucks in green bubbles from a cone up to 170px in front of it.' },
  maw:       { name: 'Crusher Maw',     cat: 'special', sub: 'Mouths & Feeding', gp: 3, icon: 'ᗢ', mouth: { meat: 1, bite: 1.15 }, desc: 'CARNIVORE MOUTH. Huge bite: eats orange bubbles in a wide radius. +18 bite dmg/sec.' },
  feeler:    { name: 'Feeding Tentacle', cat: 'special', sub: 'Mouths & Feeding', gp: 2, icon: '⟆', desc: 'Grabs bubbles your mouths can eat (up to 150px from it) and hauls them into the nearest mouth.' },

  // ======================= SECONDARIES (GP, right-click; Q swaps) =======================
  shield:    { name: 'Shield Emitter',  cat: 'ability', gp: 2, unique: true, icon: '◎', desc: 'Immune to damage for 3s. 10s cooldown.' },
  buster:    { name: 'Bullet Buster',   cat: 'ability', gp: 1, unique: true, icon: '◑', desc: 'Launch a blocker bubble that soaks up to 8 shots. 4s cooldown.' },
  jet:       { name: 'Jet Booster',     cat: 'ability', gp: 2, unique: true, icon: '»', desc: 'Untouchable ramming dash; shakes off leeches. 3s cooldown.' },
  blink:     { name: 'Blink Pod',       cat: 'ability', gp: 2, unique: true, icon: '⇥', desc: 'Teleport up to 320px toward your mouse. 5s cooldown.' },
  nova:      { name: 'Nova Core',       cat: 'ability', gp: 3, unique: true, icon: '✺', desc: 'Shockwave that damages and erases enemy shots. 8s cooldown.' },
  seekpod:   { name: 'Missile Pod',     cat: 'ability', gp: 3, unique: true, icon: '⇉', desc: 'Salvo of 5 homing missiles. 6s cooldown.' },
  barrage:   { name: 'Bubble Barrage',  cat: 'ability', gp: 3, unique: true, icon: '⋙', desc: 'Unload 20 rapid bubbles at your mouse. 7s cooldown.' },
  bomb:      { name: 'Bubble Bomb',     cat: 'ability', gp: 3, unique: true, icon: '◕', desc: 'Throw a bomb that explodes where you aim. 6s cooldown.' },
  lance:     { name: 'Laser Lance',     cat: 'ability', gp: 4, unique: true, icon: '⊢', desc: 'A long piercing laser for 1.2s. 9s cooldown.' },
  tidal:     { name: 'Tidal Wave',      cat: 'ability', gp: 3, unique: true, icon: '⌒', desc: 'Cone wave that shoves enemies away and washes out shots. 7s cooldown.' },
  freeze:    { name: 'Freeze Pulse',    cat: 'ability', gp: 3, unique: true, icon: '✲', desc: 'Freezes nearby enemies and slows their shots for 3s. 11s cooldown.' },
  minefield: { name: 'Minefield',       cat: 'ability', gp: 2, unique: true, icon: '⁛', desc: 'Scatter 6 mines around you. 9s cooldown.' },
  turretdrop:{ name: 'Turret Drop',     cat: 'ability', gp: 3, unique: true, icon: '⊞', desc: 'Deploy a turret that fights for 8s. 14s cooldown.' },
  clone:     { name: 'Mirror Clone',    cat: 'ability', gp: 4, unique: true, icon: '◐', desc: 'A copy of your tank fights beside you for 6s. 16s cooldown.' },
  decoy:     { name: 'Decoy Pod',       cat: 'ability', gp: 2, unique: true, icon: '◌', desc: 'Drop a decoy that enemies chase and shoot for 4s. 12s cooldown.' },
  gravity:   { name: 'Gravity Well',    cat: 'ability', gp: 3, unique: true, icon: '⊙', desc: 'Vortex that drags enemies together and pulls in bubbles. 10s cooldown.' },
  overdrive: { name: 'Overdrive Core',  cat: 'ability', gp: 3, unique: true, icon: '⚡', desc: 'Double fire rate and +30% speed for 4s. 14s cooldown.' },
  mirror:    { name: 'Mirror Shell',    cat: 'ability', gp: 4, unique: true, icon: '⟲', desc: 'For 2s, every shot that hits you is reflected back. 12s cooldown.' },
  magburst:  { name: 'Magnet Burst',    cat: 'ability', gp: 1, unique: true, icon: '⊂', desc: 'Every edible bubble on screen streams into your mouths. 10s cooldown.' },
  repairb:   { name: 'Repair Burst',    cat: 'ability', gp: 3, unique: true, icon: '✙', desc: 'Instantly regrow 25% of your bubbles. 25s cooldown.' },
};
const PART_ORDER = Object.keys(PARTS);
const PART_CATS = [['body', 'Hull bubbles (BP)'], ['gun', 'Primary guns (left-click)'], ['special', 'Specials (passive)'], ['ability', 'Secondaries (right-click)']];
const ABILITY_IDS = PART_ORDER.filter(id => PARTS[id].cat === 'ability');
const STARTER_PARTS = ['bub_s', 'bub_m', 'pea', 'shield'];   // plus your chosen intake

// ---------------- Bosses ----------------
const BOSSES = [
  { name: 'Bulwark',           hue: 200, deco: 'cannon',  turrets: 1, drop: 'spread3',  attacks: ['aimed', 'ring'] },
  { name: 'Twin Tide',         hue: 130, deco: 'chains',  turrets: 0, drop: 'seekpod',  attacks: ['aimed', 'summon', 'ring'] },
  { name: 'Coral Spinner',     hue: 14,  deco: 'spikes',  turrets: 1, drop: 'jet',     attacks: ['spiral', 'charge', 'aimed'] },
  { name: 'Reef Fortress',     hue: 230, deco: 'armor',   turrets: 2, drop: 'bub_l',    attacks: ['ring', 'aimed', 'summon', 'charge'] },
  { name: 'Hive Carrier',      hue: 80,  deco: 'hangars', turrets: 1, drop: 'repair',   attacks: ['summon', 'seekers', 'ring'] },
  { name: 'Mine Layer Prime',  hue: 295, deco: 'mines',   turrets: 2, drop: 'mortar',    attacks: ['spiral', 'aimed', 'mines'] },
  { name: 'Magma Juggernaut',  hue: 8,   deco: 'spikes',  turrets: 3, drop: 'heavy',   attacks: ['charge', 'ring', 'spiral', 'aimed'] },
  { name: 'Frost Bastion',     hue: 188, deco: 'shards',  turrets: 2, drop: 'zap',      attacks: ['aimed', 'seekers', 'ring', 'mines'] },
  { name: 'Prism Array',       hue: 265, deco: 'shards',  turrets: 3, drop: 'beam',   attacks: ['spiral', 'ring', 'aimed', 'mines'] },
  { name: 'Trench Overseer',   hue: 220, deco: 'radar',   turrets: 3, drop: 'spread5',     attacks: ['seekers', 'charge', 'spiral', 'summon'] },
  { name: 'Lumen Dreadnought', hue: 165, deco: 'chains',  turrets: 4, drop: 'drones',     attacks: ['ring', 'spiral', 'summon', 'seekers', 'aimed'] },
  { name: 'Rift Dreadnought',  hue: 325, deco: 'armor',   turrets: 4, drop: 'massive',     attacks: ['charge', 'spiral', 'aimed', 'seekers', 'mines', 'ring'] },
];
const FINAL_BOSS = { name: 'The Mothership', hue: 352, deco: 'final', attacks: ['ring', 'aimed', 'spiral', 'seekers', 'summon', 'charge', 'mines'] };
const BOSS_SOURCES = {};
BOSSES.forEach(b => { if (!BOSS_SOURCES[b.drop]) BOSS_SOURCES[b.drop] = 'boss ' + b.name; });
