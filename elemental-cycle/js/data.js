// Units, elements and arena constants. Pure data, shared by the sim, the AI and the view.

export const W = 18, H = 32, RIVER = [15, 17];
export const BRIDGES = [3.5, 14.5], BRIDGE_HALF = 1.1;
export const ELEMENTS = ['fire', 'plant', 'water'];
export const FORMS = ['brute', 'horde', 'blast'];
export const EL_COLOR = { fire: '#ff7a2f', plant: '#5cc94a', water: '#3a9dff' };
export const TEAM_COLOR = ['#ffd04a', '#e0457b'];

// Fire > Plant > Water > Fire
const BEATS = { fire: 'plant', plant: 'water', water: 'fire' };
export const STRONG = 1.35, WEAK = 0.75;
export const elementMult = (a, d) => !a || !d ? 1 : BEATS[a] === d ? STRONG : BEATS[d] === a ? WEAK : 1;
// Horde > Brute > Blast > Horde (for display and the AI; the sim gets it from the stats)
const FORM_BEATS = { horde: 'brute', brute: 'blast', blast: 'horde' };
export const formBeats = (a, d) => FORM_BEATS[a] === d;

export const FORM_STATS = {
  brute: { cost: 5, count: 1, hp: 1800, dmg: 220, rate: 1.6, range: 0.5, speed: 1.0, r: 0.9, sight: 5.5, hitDelay: 0.45 },
  horde: { cost: 3, count: 4, hp: 300, dmg: 70, rate: 0.8, range: 0.35, speed: 1.6, r: 0.42, sight: 5.5, hitDelay: 0.25 },
  blast: { cost: 4, count: 1, hp: 520, dmg: 130, rate: 1.5, range: 5.5, speed: 1.15, r: 0.5, sight: 6.5, hitDelay: 0.35, splash: 1.6, shot: 10 },
};

// name, KayKit model, rig, weapon and attack animation for each cell of the grid
export const CARDS = {
  'fire-brute': { name: 'Furnace', model: 'Clanker', rig: 'Large', attack: 'Melee_Unarmed_Smash' },
  'fire-horde': { name: 'Embers', model: 'Ninja', rig: 'Medium', weapon: 'Ninja_Katana', attack: 'Melee_1H_Attack_Slice_Diagonal' },
  'fire-blast': { name: 'Hexer', model: 'Tiefling', rig: 'Medium', weapon: 'staff', attack: 'Ranged_Magic_Shoot' },
  'plant-brute': { name: 'Mossback', model: '4GTN_Forgotten', rig: 'Large', attack: 'Melee_2H_Slam' },
  'plant-horde': { name: 'Snappers', model: 'Monster', rig: 'Medium', attack: 'Melee_Unarmed_Attack_Punch_A' },
  'plant-blast': { name: 'Thornsage', model: 'Druid', rig: 'Medium', weapon: 'druid_staff', attack: 'Ranged_Magic_Shoot' },
  'water-brute': { name: 'Glacier', model: 'FrostGolem', rig: 'Large', weapon: 'FrostGolem_Axe_Large', attack: 'Melee_1H_Slash' },
  'water-horde': { name: 'Tidewings', model: 'AvianSwordsman', rig: 'Medium', weapon: 'AvianSwordsman_Sword', attack: 'Melee_1H_Attack_Chop' },
  'water-blast': { name: 'Tidecaller', model: 'Cleric', rig: 'Medium', weapon: 'Cleric_Tome', weaponHand: 'l', attack: 'Ranged_Magic_Shoot' },
};
for (const id in CARDS) { const [el, form] = id.split('-'); Object.assign(CARDS[id], { id, el, form }, FORM_STATS[form]); }

export const TOWER = { hp: 1400, dmg: 75, rate: 0.8, range: 7, r: 1.3, shot: 12 };
export const KEEP = { hp: 2600, dmg: 110, rate: 0.9, range: 7.5, r: 2.0, shot: 12 };
// side 0 is the player at the bottom (small y); side 1 is mirrored
export const BUILDINGS = [
  { key: 'left', x: 3.5, y: 6.5, ...TOWER },
  { key: 'right', x: 14.5, y: 6.5, ...TOWER },
  { key: 'keep', x: 9, y: 3, ...KEEP },
];

export const MANA = { start: 5, max: 10, per: 2.8 };
export const MATCH = { time: 180, double: 60, overtime: 60 };
export const DEPLOY_DELAY = 0.8;
