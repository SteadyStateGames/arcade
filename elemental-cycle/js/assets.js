// Loads the staged KayKit files once and hands out clones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CARDS } from './data.js';

THREE.Cache.enabled = true;  // every world piece shares one texture file
const loader = new GLTFLoader();
const load = (url, tries = 3) => new Promise((res, rej) => loader.load(url, res, undefined, e => (tries > 1 ? load(url, tries - 1).then(res, rej) : rej(e))));

export const WORLD = ['hex_grass', 'hex_water', 'building_castle_yellow', 'building_castle_red', 'building_tower_A_yellow', 'building_tower_A_red',
  'building_bridge_A', 'building_destroyed', 'trees_A_large', 'trees_A_medium', 'trees_A_small', 'trees_B_large', 'trees_B_medium',
  'trees_B_small', 'tree_single_A', 'tree_single_B', 'mountain_A_grass_trees', 'mountain_B_grass_trees', 'mountain_C_grass_trees',
  'hills_A_trees', 'hills_B_trees', 'hills_C_trees', 'rock_single_A', 'rock_single_C', 'rock_single_E', 'waterlily_A', 'waterplant_B',
  'cloud_big', 'cloud_small', 'flag_yellow', 'flag_red', 'barrel', 'haybale', 'crate_A_small', 'fence_wood_straight'];
const ANIMS = { Medium: ['General', 'MovementBasic', 'CombatMelee', 'CombatRanged'], Large: ['General', 'MovementBasic', 'CombatMelee'] };

export const lib = { world: {}, chars: {}, weapons: {}, clips: { Medium: {}, Large: {} } };

export async function loadAll(onProgress) {
  const jobs = [];
  const add = (p, fn) => jobs.push(p.then(fn));
  for (const n of WORLD) add(load(`assets/world/${n}.gltf`), g => { lib.world[n] = g.scene; });
  const models = new Set(Object.values(CARDS).map(c => c.model)), weapons = new Set(Object.values(CARDS).map(c => c.weapon).filter(Boolean));
  for (const m of models) add(load(`assets/chars/${m}.glb`), g => { lib.chars[m] = g.scene; });
  for (const w of weapons) add(load(`assets/weapons/${w}.gltf`), g => { lib.weapons[w] = g.scene; });
  for (const rig in ANIMS) for (const a of ANIMS[rig])
    add(load(`assets/anims/Rig_${rig}_${a}.glb`), g => { for (const c of g.animations) lib.clips[rig][c.name] = c; });
  let done = 0;
  await Promise.all(jobs.map(j => j.then(() => onProgress?.(++done / jobs.length))));
  for (const g of [...Object.values(lib.world), ...Object.values(lib.chars), ...Object.values(lib.weapons)])
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // the arena floor only receives shadows
  for (const n of ['hex_grass', 'hex_water']) lib.world[n].traverse(o => { if (o.isMesh) o.castShadow = false; });
}

export const worldPiece = name => lib.world[name].clone();

// A posed, animated character with its weapon in hand.
export function makeCharacter(cardId) {
  const c = CARDS[cardId];
  const root = cloneSkinned(lib.chars[c.model]);
  if (c.weapon) {
    const slot = root.getObjectByName(c.weaponHand === 'l' ? 'handslotl' : 'handslotr');
    if (slot) slot.add(lib.weapons[c.weapon].clone());
  }
  const mixer = new THREE.AnimationMixer(root);
  const clips = lib.clips[c.rig];
  const pick = (...names) => names.map(n => clips[n]).find(Boolean);
  const actions = {
    idle: pick('Idle_A', 'Idle_B'),
    walk: pick(c.form === 'horde' ? 'Running_A' : 'Walking_A', 'Walking_A'),
    attack: pick(c.attack, 'Melee_1H_Attack_Chop', 'Melee_1H_Slash', 'Melee_Unarmed_Punch'),
    hit: pick('Hit_A'),
    die: pick('Death_A'),
    spawn: pick('Spawn_Ground'),
  };
  for (const k in actions) if (actions[k]) actions[k] = mixer.clipAction(actions[k]);
  for (const k of ['attack', 'hit', 'die', 'spawn']) if (actions[k]) { actions[k].setLoop(THREE.LoopOnce); actions[k].clampWhenFinished = true; }
  return { root, mixer, actions };
}

export function sizeOf(obj) {
  const b = new THREE.Box3().setFromObject(obj);
  return b.getSize(new THREE.Vector3());
}
