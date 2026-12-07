'use strict';
// ---------- Static game data ----------
const CLASSES = {
  vanguard: {
    name: 'Vanguard', role: 'Tank', range: 'melee', power: 'atk', row: 'front', color: '#9aa3b5',
    base: { hp: 62, atk: 9, def: 8, mag: 2, spd: 8 }, grow: { hp: 11, atk: 1.5, def: 1.7, mag: 0.2, spd: 0.25 }, crit: 4,
    skill: { name: 'Bulwark', desc: 'Taunts every foe and shields the party (-35% damage) for 5s.' },
    passive: { name: 'Stalwart', desc: 'Map: traps deal half damage to the party.' },
    blurb: 'Iron-clad wall. Draws fire so the backline can work.',
  },
  duelist: {
    name: 'Duelist', role: 'Striker', range: 'melee', power: 'atk', row: 'front', color: '#e07a5a',
    base: { hp: 48, atk: 13, def: 5, mag: 2, spd: 11 }, grow: { hp: 8, atk: 2.3, def: 0.9, mag: 0.2, spd: 0.45 }, crit: 12,
    skill: { name: 'Whirlwind', desc: 'Dashes into the enemy line, hitting every nearby foe for 170%.' },
    passive: { name: 'First Blood', desc: 'Battle: the whole squad strikes 30% faster for the first 5 seconds.' },
    blurb: 'Fast blades, faster temper. Huge single-target damage.',
  },
  ranger: {
    name: 'Ranger', role: 'Marksman', range: 'ranged', power: 'atk', row: 'back', color: '#5fbf5a',
    base: { hp: 42, atk: 11, def: 4, mag: 3, spd: 12 }, grow: { hp: 7, atk: 1.9, def: 0.7, mag: 0.3, spd: 0.55 }, crit: 8,
    skill: { name: 'Arrow Rain', desc: 'Looses a volley at every enemy for 100% damage.' },
    passive: { name: 'Keen Eyes', desc: 'Map: +2 sight radius and hidden traps are revealed.' },
    blurb: 'Shoots from the back row. Sees danger coming.',
  },
  arcanist: {
    name: 'Arcanist', role: 'Mage', range: 'magic', power: 'mag', row: 'back', color: '#a67fe0',
    base: { hp: 36, atk: 4, def: 3, mag: 14, spd: 9 }, grow: { hp: 6, atk: 0.4, def: 0.6, mag: 2.5, spd: 0.4 }, crit: 5,
    skill: { name: 'Starfall', desc: 'Calls down a pillar of light on every enemy for 190% magic damage.' },
    passive: { name: 'Arcane Sense', desc: 'Map: the stairs down are revealed on arrival.' },
    blurb: 'Fragile, but magic shrugs off armour.',
  },
  cleric: {
    name: 'Cleric', role: 'Healer', range: 'magic', power: 'mag', row: 'back', color: '#f0d98a',
    base: { hp: 44, atk: 6, def: 5, mag: 11, spd: 9 }, grow: { hp: 8, atk: 0.6, def: 0.9, mag: 1.9, spd: 0.4 }, crit: 4,
    skill: { name: 'Sanctuary', desc: 'Heals the whole party for 30% and revives fallen allies.' },
    passive: { name: 'Mending', desc: 'Map: the party slowly regains health as it walks.' },
    blurb: 'Automatically heals wounded allies in battle.',
  },
  prowler: {
    name: 'Prowler', role: 'Scout', range: 'melee', power: 'atk', row: 'front', color: '#6fd0d0',
    base: { hp: 42, atk: 10, def: 4, mag: 2, spd: 15 }, grow: { hp: 7, atk: 1.8, def: 0.7, mag: 0.2, spd: 0.7 }, crit: 18,
    skill: { name: 'Shadowstrike', desc: 'Vanishes and strikes the weakest foe for a 260% critical hit.' },
    passive: { name: 'Treasure Nose', desc: 'Map: chests are revealed and +25% gold is found.' },
    blurb: 'Quickest diver in the guild. Sniffs out loot.',
  },
};
const CLASS_IDS = Object.keys(CLASSES);

// Painted CraftPix battle arenas (mostly floor). [file key, horizon fraction, floor-bottom fraction]
const ARENAS = {
  0: [['m_spider', 0.42, 0.9], ['m_moss', 0.38, 0.92], ['m_forest', 0.36, 0.9], ['m_orcs', 0.42, 0.9]],
  1: [['c_crystal', 0.42, 0.82], ['c_ice', 0.42, 0.88], ['c_grey', 0.36, 0.88], ['c_empty', 0.38, 0.92]],
  2: [['e_lava', 0.36, 0.9], ['e_dragon3', 0.45, 0.95], ['e_dragon4', 0.45, 0.95]],
  3: [['a_hall', 0.45, 0.95], ['a_gate', 0.42, 0.95], ['a_grave', 0.42, 0.95], ['a_ruins', 0.36, 0.9]],
};
const BOSS_ARENAS = { mossy: ['m_boss', 0.38, 0.92], crystal: ['c_crystal', 0.42, 0.82], ember: ['e_boss', 0.45, 0.92], abyss: ['a_boss', 0.45, 0.95] };
const ARENA_KEYS = ['m_spider', 'm_moss', 'm_forest', 'm_orcs', 'm_boss', 'c_crystal', 'c_ice', 'c_grey', 'c_empty', 'e_lava', 'e_dragon3', 'e_dragon4', 'e_boss', 'a_hall', 'a_gate', 'a_grave', 'a_ruins', 'a_boss'];

const THEMES = [
  { name: 'Mossy Hollows', bg: 'mossy', bgTint: '', tint: '#b6d69a', floors: [1, 5], floor: '#55643c', floor2: '#4c5a36', speck: '#6e844a', wall: '#1a2216', wallTop: '#3a4d2c', wallHi: '#65844a', deco: ['moss', 'pebble'], bgA: '#1d2a1a', bgB: '#0c120b', fog: 'rgba(8,14,8,', light: '#d8f0a0' },
  { name: 'Crystal Depths', bg: 'crystal', bgTint: '', tint: '#c8d6ff', floors: [6, 10], floor: '#3d4768', floor2: '#36405f', speck: '#52608e', wall: '#121628', wallTop: '#2c3558', wallHi: '#5a72b4', deco: ['crystal', 'pebble'], bgA: '#1a2040', bgB: '#090b18', fog: 'rgba(6,8,18,', light: '#a8e8ff' },
  { name: 'Ember Forge', bg: 'ember', bgTint: '#ffa070', tint: '#f2ad8e', floors: [11, 15], floor: '#5e3c2f', floor2: '#553529', speck: '#7e4c37', wall: '#1c0e0a', wallTop: '#4a261b', wallHi: '#a04c28', deco: ['ember', 'bones'], bgA: '#3a1610', bgB: '#120605', fog: 'rgba(18,6,4,', light: '#ffc08a' },
  { name: 'The Abyss', bg: 'abyss', bgTint: '#b48ae0', tint: '#bba3e6', floors: [16, 20], floor: '#3a3249', floor2: '#332c42', speck: '#4e4166', wall: '#0e0a14', wallTop: '#2c223c', wallHi: '#6e50a0', deco: ['rune', 'bones'], bgA: '#1c1430', bgB: '#060410', fog: 'rgba(5,3,10,', light: '#d0a8ff' },
];

// mult: stat multipliers vs. the floor baseline. kind: melee | ranged | magic. art: CraftPix sheet key
const MONSTERS = {
  // Mossy Hollows
  mossslime: { name: 'Moss Slime', art: 'gslime', mult: { hp: 1.15, atk: 0.8, def: 0.9, spd: 0.8 }, kind: 'melee', slow: true },
  orcgrunt: { name: 'Orc Grunt', art: 'orcwar', mult: { hp: 1.0, atk: 1.0, def: 1.0, spd: 0.95 }, kind: 'melee' },
  orcshaman: { name: 'Orc Shaman', art: 'orcsham', mult: { hp: 0.85, atk: 0.8, def: 0.8, spd: 0.95 }, kind: 'magic', special: { type: 'aoe', every: 3, mult: 0.55, name: 'Hex Storm', fx: '#b8e070' } },
  wolfman: { name: 'Feral Wolfman', art: 'redwolf', mult: { hp: 0.85, atk: 1.05, def: 0.7, spd: 1.4 }, kind: 'melee', special: { type: 'drain', every: 3, mult: 1.2, name: 'Savage Bite', fx: '#ff6a5a' } },
  // Crystal Depths
  frostslime: { name: 'Frost Slime', art: 'bslime', mult: { hp: 1.15, atk: 0.85, def: 1.2, spd: 0.8 }, kind: 'melee', slow: true },
  skeleton: { name: 'Skeleton', art: 'skelwar', mult: { hp: 1.0, atk: 1.1, def: 1.25, spd: 1.0 }, kind: 'melee' },
  bonearcher: { name: 'Bone Archer', art: 'skelarch', mult: { hp: 0.8, atk: 1.05, def: 0.8, spd: 1.15 }, kind: 'ranged' },
  yurei: { name: 'Yurei', art: 'yurei', mult: { hp: 0.85, atk: 1.0, def: 0.8, spd: 1.0 }, kind: 'magic', special: { type: 'aoe', every: 3, mult: 0.6, name: 'Grave Chill', fx: '#7fe6ff' } },
  // Ember Forge
  magmaslime: { name: 'Magma Slime', art: 'rslime', mult: { hp: 1.1, atk: 0.95, def: 1.0, spd: 0.85 }, kind: 'melee', slow: true, special: { type: 'drain', every: 3, mult: 1.1, name: 'Engulf', fx: '#ff9a3a' } },
  minotaur: { name: 'Minotaur', art: 'mino1', mult: { hp: 1.8, atk: 1.25, def: 1.6, spd: 0.65 }, kind: 'melee', slow: true },
  berserker: { name: 'Orc Berserker', art: 'orcber', mult: { hp: 1.0, atk: 1.25, def: 0.9, spd: 1.15 }, kind: 'melee' },
  gotoku: { name: 'Gotoku', art: 'gotoku', mult: { hp: 0.85, atk: 1.0, def: 0.75, spd: 1.2 }, kind: 'magic', special: { type: 'aoe', every: 3, mult: 0.6, name: 'Foxfire', fx: '#ff8a3a' } },
  // The Abyss
  thrall: { name: 'Thrall', art: 'thrall', mult: { hp: 1.05, atk: 1.15, def: 1.2, spd: 1.0 }, kind: 'melee' },
  bloodmaiden: { name: 'Bloodmaiden', art: 'bloodmaid', mult: { hp: 0.95, atk: 1.2, def: 0.9, spd: 1.3 }, kind: 'melee', special: { type: 'drain', every: 3, mult: 1.25, name: 'Blood Kiss', fx: '#ff4a6a' } },
  spearman: { name: 'Hollow Spearman', art: 'skelspear', mult: { hp: 1.0, atk: 1.2, def: 1.3, spd: 1.0 }, kind: 'melee' },
  onryo: { name: 'Onryo', art: 'onre', mult: { hp: 0.9, atk: 1.05, def: 0.9, spd: 1.05 }, kind: 'magic', special: { type: 'aoe', every: 3, mult: 0.65, name: 'Wrathful Wail', fx: '#d0a8ff' } },
  // Bosses
  b_thornmaw: { name: 'Thornmaw', art: 'thornmaw', boss: true, mult: { hp: 7.5, atk: 1.15, def: 1.2, spd: 0.95 }, kind: 'melee', special: { type: 'aoe', every: 3, mult: 0.7, name: 'Bramble Burst', fx: '#a0e070' } },
  b_gorgon: { name: 'The Crystal Gorgon', art: 'gorgon', boss: true, mult: { hp: 8.5, atk: 1.0, def: 1.5, spd: 0.85 }, kind: 'magic', special: { type: 'aoe', every: 3, mult: 0.75, name: 'Petrifying Gaze', fx: '#c08aff' } },
  b_minotaur: { name: 'Cinder Minotaur', art: 'mino3', boss: true, mult: { hp: 11, atk: 1.45, def: 1.3, spd: 1.1 }, kind: 'melee', special: { type: 'aoe', every: 3, mult: 0.8, name: 'Molten Quake', fx: '#ff7a1a' } },
  b_countess: { name: 'The Pale Countess', art: 'countess', boss: true, mult: { hp: 11, atk: 1.3, def: 1.4, spd: 1.1 }, kind: 'magic', special: { type: 'aoe', every: 3, mult: 0.85, name: 'Crimson Requiem', fx: '#ff2a5a' } },
};
for (const id in MONSTERS) MONSTERS[id].id = id;

const THEME_MONSTERS = [
  ['mossslime', 'orcgrunt', 'orcshaman', 'wolfman'],
  ['frostslime', 'skeleton', 'bonearcher', 'yurei'],
  ['magmaslime', 'minotaur', 'berserker', 'gotoku'],
  ['thrall', 'bloodmaiden', 'spearman', 'onryo'],
];
// ---------- Dungeons (travel between them on the world map) ----------
// base: effective monster level of floor 1. Boss waits on the last floor; the checkpoint floor gets a waystone.
const DUNGEONS = [
  { id: 'mossy', power: 1.0, bossPower: 1.0, name: 'Mossy Hollows', theme: 0, floors: 8, base: 1, checkpoint: 5, boss: 'b_thornmaw', minions: ['orcshaman', 'mossslime'], map: [0.16, 0.7],
    blurb: 'Old mine tunnels swallowed by roots. Orcs have moved in.', unlock: null, fame: 0, music: 'mossy' },
  { id: 'crystal', power: 1.05, bossPower: 1.45, name: 'Crystal Depths', theme: 1, floors: 8, base: 9, checkpoint: 5, boss: 'b_gorgon', minions: ['yurei', 'skeleton'], map: [0.38, 0.38],
    blurb: 'A drowned cavern of singing crystal. The dead walk here.', unlock: 'mossy', fame: 60, music: 'crystal' },
  { id: 'ember', power: 1.4, bossPower: 2.0, name: 'Ember Forge', theme: 2, floors: 10, base: 17, checkpoint: 6, boss: 'b_minotaur', minions: ['gotoku', 'berserker'], map: [0.62, 0.66],
    blurb: 'A dwarven forge gone molten. Something huge guards the anvil.', unlock: 'crystal', fame: 250, music: 'ember' },
  { id: 'abyss', power: 1.75, bossPower: 1.8, name: 'The Abyss', theme: 3, floors: 10, base: 27, checkpoint: 6, boss: 'b_countess', minions: ['onryo', 'thrall'], map: [0.84, 0.34],
    blurb: 'The bottom of the world, and the court of the Pale Countess.', unlock: 'ember', fame: 600, music: 'abyss', final: true },
];
const DUNGEON_BY_ID = Object.fromEntries(DUNGEONS.map(d => [d.id, d]));
function curDungeon() { return DUNGEON_BY_ID[(G && G.dive && G.dive.dungeon) || 'mossy']; }
function themeFor() { return THEMES[curDungeon().theme]; }
function effLevel(dg, floor) { return dg.base + floor - 1; }
const MAX_FLOOR = 999; // legacy

// ---------- Fame ranks: the slow, permanent progression ----------
const FAME_RANKS = [
  { fame: 0, name: 'Unknown Upstarts', color: '#b08a6a', slots: 4, trainCap: 10, forge: 3, perk: 'Four-diver squad.' },
  { fame: 60, name: 'Local Heroes', color: '#d0d8e8', slots: 5, trainCap: 18, forge: 5, perk: 'Fifth squad slot. Forge up to +5.' },
  { fame: 250, name: 'Renowned', color: '#7fd0ff', slots: 5, trainCap: 26, forge: 7, perk: 'Better tavern recruits. Forge up to +7.' },
  { fame: 600, name: 'Famous', color: '#f0c64e', slots: 6, trainCap: 36, forge: 9, perk: 'Sixth squad slot. Forge up to +9.' },
  { fame: 1200, name: 'Legendary', color: '#ff9af0', slots: 6, trainCap: 60, forge: 10, perk: 'Legend status. Forge up to +10.' },
];
const CONSUMABLES = {
  potion: { name: 'Healing Draught', price: 30, desc: 'Restore 40 + 30% HP to one diver.', use: 'any', target: 'ally', color: '#e0473d' },
  elixir: { name: 'Group Elixir', price: 95, desc: 'Restore 35% HP to the whole party.', use: 'any', target: 'party', color: '#e08a3d' },
  feather: { name: 'Phoenix Plume', price: 130, desc: 'Revive a fallen diver at 50% HP.', use: 'any', target: 'fallen', color: '#f0c64e' },
  scroll: { name: 'Homeward Tonic', price: 70, desc: 'Return to the guild safely with all loot.', use: 'map', target: 'none', color: '#5ad0e0' },
};
const CONSUMABLE_IDS = Object.keys(CONSUMABLES);

const NAMES = ['Ada', 'Bram', 'Cora', 'Dax', 'Edda', 'Finn', 'Greta', 'Hale', 'Ines', 'Jory', 'Kael', 'Lysa', 'Moss', 'Nell', 'Orin', 'Pip', 'Quin', 'Rook', 'Sable', 'Tamsin', 'Ulf', 'Vera', 'Wren', 'Xan', 'Yara', 'Zed',
  'Aldric', 'Brielle', 'Cass', 'Doran', 'Elowen', 'Fenn', 'Gideon', 'Hollis', 'Isolde', 'Juno', 'Kestrel', 'Lark', 'Mira', 'Noor', 'Oswin', 'Perrin', 'Rhea', 'Soren', 'Thea', 'Vesper', 'Wick', 'Ysolde', 'Briar', 'Corwin', 'Dalia', 'Emrys', 'Fable', 'Garnet', 'Hob', 'Ivo', 'Jessamy', 'Kit', 'Lumen', 'Marlo'];

const TIPS = [
  'Battles fight themselves. Win them before the dive: gear, levels and formation.',
  'Front row soaks the hits. Melee heroes in the back row only deal half damage.',
  'Loot found on a dive is only safe once you get home. Drink a Homeward Tonic or reach a waystone.',
  'Each class has a map passive. A Prowler sniffs out chests, an Arcanist reveals the stairs.',
  'Beating a dungeon boss earns big fame. Fame unlocks squad slots, training caps and forge levels.',
  'The Forge upgrades gear permanently. A +5 weapon you keep beats a lucky drop you lose.',
  'Smash pots and barrels on the map for gold and supplies.',
  'Glowing elite packs hit hard but always drop gear.',
];
