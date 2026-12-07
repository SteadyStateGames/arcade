'use strict';
/* =========================================================
   Bubble Armada — the enemy roster (hand-crafted, mirror-symmetric)
   Every enemy faces +x (right). Angles are in DEGREES.
     o(id, deg, r)          hull bubble touching the core at that angle (mirrored if not 0/180)
     f(host, id, deg, r)    hull bubble touching another bubble
     b(id, x, y, r)         hull bubble at an exact spot (mirrored if y ≠ 0)
     p(id, host, deg, solo) part on a bubble's rim (mirrored onto the twin / -deg unless solo)
     ring(id, n, r, off)    n bubbles evenly around the core
   An enemy FIRES the guns it carries, USES the pods/specials it carries,
   and DROPS exactly what it carries.
   ========================================================= */
const ENEMY_TYPES = {}, ENEMY_DESIGNS = {}, ENEMY_ORDER = [];
const MOVE_AGGRO = { graze: 0, chase: 560, kite: 650, orbit: 640, charger: 600, turret: 720, kamikaze: 650, leech: 620, support: 600, bounce: 0, carrier: 800 };

function blueprint(coreR, fn) {
  const d = { coreR, nodes: [{ uid: 0, id: 'core', x: 0, y: 0 }] };
  const pos = new Map([[0, { x: 0, y: 0, r: coreR }]]);
  let u = 1;
  const R = deg => deg * Math.PI / 180;
  const b = (id, x, y, r) => {
    r = r || PARTS[id].br;
    const n = { uid: u++, id, x, y, r }; d.nodes.push(n); pos.set(n.uid, { x, y, r });
    if (Math.abs(y) > 0.01) { const m = { uid: u++, id, x, y: -y, r }; d.nodes.push(m); pos.set(m.uid, { x, y: -y, r }); return [n.uid, m.uid]; }
    return [n.uid];
  };
  const f = (host, id, deg, r) => {
    r = r || PARTS[id].br;
    const h = pos.get(host[0]), dd = h.r + r * 0.86;
    return b(id, h.x + Math.cos(R(deg)) * dd, h.y + Math.sin(R(deg)) * dd, r);
  };
  const o = (id, deg, r) => f([0], id, deg, r);
  const ring = (id, n, r, off = 0, dm = 1) => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const a = off + k * 360 / n;
      const sy = Math.sin(R(a));
      if (sy < -0.01) continue;
      r = r || PARTS[id].br;
      const dd = (coreR + r * 0.86) * dm;
      out.push(b(id, Math.cos(R(a)) * dd, sy * dd, r));
    }
    return out;
  };
  const p = (id, host, deg, solo) => {
    d.nodes.push({ uid: u++, id, host: host[0], a: R(deg) });
    if (solo) return;
    if (host.length > 1) d.nodes.push({ uid: u++, id, host: host[1], a: -R(deg) });
    else if (Math.abs(Math.sin(R(deg))) > 0.01) d.nodes.push({ uid: u++, id, host: host[0], a: -R(deg) });
  };
  fn({ o, f, b, p, ring, C: [0] });
  d._ver = 1;
  return d;
}

function E(id, name, map, hue, move, st, opt, core, build) {
  const [hp, speed, r, dmg, drop] = st;
  ENEMY_TYPES[id] = Object.assign({ name, hp, speed, r, dmg, drop, hue, behavior: move, from: map, w: 1, aggroR: MOVE_AGGRO[move], herb: move === 'graze' }, opt);
  ENEMY_DESIGNS[id] = blueprint(core, build);
  ENEMY_ORDER.push(id);
}
// stat presets: [hp, speed, size, damage, drop]
const S = {
  graze: [22, 70, 16, 6, 4], grazeBig: [80, 60, 27, 12, 12], skit: [14, 215, 12, 4, 8],
  swarm: [10, 200, 10, 6, 2], chase: [30, 150, 18, 12, 5], charge: [55, 120, 22, 20, 9],
  kite: [36, 115, 19, 8, 7], orbit: [34, 185, 17, 8, 8], turret: [110, 0, 28, 6, 15],
  support: [45, 115, 19, 5, 12], boom: [20, 195, 15, 36, 5], leech: [26, 175, 13, 12, 6],
  bounce: [45, 320, 18, 16, 8], carrier: [150, 60, 34, 10, 24], heavy: [200, 70, 34, 12, 28],
};
const sc = (a, m) => a.map((v, i) => (i === 1 ? v : Math.round(v * (i === 2 ? Math.sqrt(m) : m))));

// =================================================================
// MAP 1 · TIDE POOL — basic bubble tanks
// =================================================================
E('grazer', 'Grazer', 0, 120, 'graze', S.graze, { herd: [2, 3], w: 2, info: 'Peaceful kelp grazer travelling in herds.' }, 1.0, ({ o, p, C }) => {
  const r = o('bub_s', 145, 0.8); p('filter', C, 0, true); p('tentacle', r, 160);
});
E('skitter', 'Skitter', 0, 152, 'graze', S.skit, { skittish: true, w: 1.3, info: 'Fast, nervous grazer. Rich if you can catch it.' }, 0.8, ({ o, p, C }) => {
  const t = o('bub_s', 180, 0.6); p('filter', C, 0, true); p('fins', C, 120); p('thruster', t, 180, true);
});
E('drifter', 'Kelp Drifter', 0, 165, 'graze', S.graze, { herd: [2, 3], info: 'Drifts in loose groups, finned and harmless.' }, 0.95, ({ o, p, C }) => {
  const s = o('bub_mini', 90, 0.55); o('bub_mini', 180, 0.55); p('filter', C, 0, true); p('fins', s, 90);
});
E('swarm', 'Swarmlet', 0, 52, 'chase', S.swarm, { group: [4, 7], w: 1.1, info: 'Tiny attack bubbles in packs.' }, 0.75, ({ o, p, C }) => {
  o('bub_mini', 180, 0.42); p('thruster', C, 180, true);
});
E('chaser', 'Chaser', 0, 0, 'chase', S.chase, { w: 2.5, info: 'Carnivore arrowhead that rams anything it sees.' }, 1.0, ({ o, p, C }) => {
  const w = o('bub_m', 138, 0.9); p('grinder', C, 0, true); p('thruster', w, 170);
});
E('nipper', 'Nipper', 0, 12, 'chase', [22, 175, 14, 10, 4], { w: 1.4, info: 'Small biter with a spiked snout.' }, 0.85, ({ o, p, C }) => {
  o('bub_mini', 180, 0.5); p('grinder', C, 0, true); p('spike', C, 55);
});
E('bumper', 'Bumper', 0, 330, 'charger', S.charge, { w: 1.2, info: 'Winds up (red ring), then rams.' }, 1.05, ({ o, p, C }) => {
  const s = o('bub_m', 120, 0.85); p('spike', C, 0, true); p('spike', s, 60); p('thruster', s, 170); p('jet', C, 180, true);
});
E('scout', 'Scout', 0, 200, 'kite', S.kite, { w: 2, info: 'Keeps its distance and plinks at you.' }, 0.9, ({ o, p, C }) => {
  const t = o('bub_s', 180, 0.65); p('pea', C, 0, true); p('fins', C, 115);
});
E('twinner', 'Twinner', 0, 185, 'kite', S.kite, { w: 1.4, info: 'Paired shots from a twin-barrel nose.' }, 0.95, ({ o, p, C }) => {
  o('bub_s', 100, 0.7); o('bub_mini', 180, 0.5); p('twin', C, 0, true);
});
E('finner', 'Finner', 0, 175, 'orbit', S.orbit, { w: 1.3, info: 'Circles you, spraying a rapid gun.' }, 0.85, ({ o, f, p, C }) => {
  const w = o('bub_s', 125, 0.62); const t = f(w, 'bub_mini', 150, 0.45); p('rapid', C, 0, true); p('fins', t, 150);
});
E('buoy', 'Buoy', 0, 210, 'turret', S.turret, { w: 0.8, info: 'Anchored turret that turns to track you.' }, 1.3, ({ ring, p, C }) => {
  ring('bub_mini', 6, 0.55, 30); p('pea', C, 0, true);
});
E('warden', 'Bubble Warden', 0, 205, 'support', S.support, { escort: true, w: 0.6, info: 'Shields nearby enemies (−60% damage).' }, 0.95, ({ o, p, C }) => {
  const s = o('bub_s', 90, 0.7); o('bub_mini', 180, 0.5); p('shield', C, 0, true); p('magnet', s, 90);
});
E('fizzer', 'Fizzer', 0, 18, 'kamikaze', S.boom, { w: 0.9, info: 'Kamikaze. Flashes, then pops. Get away!' }, 1.0, ({ ring, p, C }) => {
  ring('bub_mini', 5, 0.4, 36); p('thruster', C, 180, true);
});
E('leechling', 'Leechling', 0, 345, 'leech', S.leech, { w: 0.9, info: 'Latches on and drains. Dash or shield to shake it.' }, 0.75, ({ o, p, C }) => {
  const t = o('bub_mini', 180, 0.5); p('grinder', C, 0, true); p('tentacle', t, 150);
});
E('brute', 'Bubble Brute', 0, 222, 'kite', sc(S.heavy, 0.6), { want: 300, w: 0.6, info: 'Chunky four-bubble tank with twin guns.' }, 1.1, ({ o, p, C }) => {
  const f1 = o('bub_m', 55, 0.85); o('bub_m', 125, 0.85); p('twin', C, 0, true); p('pea', f1, 15);
});
E('nest', 'Nest Pod', 0, 40, 'carrier', sc(S.carrier, 0.6), { spawn: 'swarm', w: 0.5, info: 'Hatches Swarmlets from its pouches.' }, 1.2, ({ ring, o, p, C }) => {
  ring('bub_s', 4, 0.75, 45); o('bub_s', 180, 0.75); p('magnet', C, 0, true);
});

// =================================================================
// MAP 2 · KELP SHALLOWS — bursts, spreads and foam
// =================================================================
E('bloomback', 'Bloomback', 1, 95, 'graze', S.grazeBig, { defend: true, w: 1, info: 'Big grazer with a foam shell. Peaceful until hit.' }, 1.25, ({ o, f, p, C }) => {
  const sh = o('bub_foam', 120, 1.0); const back = o('bub_l', 180, 1.25); p('filter', C, 0, true); p('repair', back, 180, true);
});
E('kelpie', 'Kelpie', 1, 140, 'graze', S.graze, { herd: [2, 4], info: 'Frothy kelp-muncher.' }, 0.9, ({ o, p, C }) => {
  const f = o('bub_foam', 180, 0.9); p('filter', C, 0, true); p('feeler', f, 160);
});
E('gunner', 'Gunner', 1, 28, 'kite', S.kite, { w: 1.8, info: 'Bar-shaped tank with three forward guns.' }, 1.0, ({ o, p, C }) => {
  const w = o('bub_m', 95, 0.95); p('pea', C, 0, true); p('rapid', w, 10);
});
E('popper', 'Popper', 1, 12, 'kamikaze', S.boom, { w: 1.1, info: 'Kamikaze with a crown of charges.' }, 1.1, ({ ring, p, C }) => {
  ring('bub_mini', 6, 0.45, 30); p('thruster', C, 180, true); p('decoy', C, 0, true);
});
E('medic', 'Medic', 1, 140, 'support', S.support, { heals: true, escort: true, w: 0.8, info: 'Heals nearby enemies. Pop it first.' }, 0.95, ({ ring, p }) => {
  const r = ring('bub_s', 4, 0.7, 0); p('repair', r[1], 90); p('magnet', r[2], 180, true);
});
E('burster', 'Burster', 1, 210, 'kite', S.kite, { w: 1.4, info: 'Fires tight three-round bursts.' }, 0.95, ({ o, p, C }) => {
  const w = o('bub_s', 120, 0.7); o('bub_s', 180, 0.7); p('burst', C, 0, true); p('fins', w, 120);
});
E('fanner', 'Fanner', 1, 30, 'kite', S.kite, { want: 260, w: 1.4, info: 'Short-range fan of three pellets.' }, 1.0, ({ o, p, C }) => {
  const h = o('bub_s', 60, 0.72); p('spread3', C, 0, true); p('thruster', C, 180, true); p('spike', h, 70);
});
E('cannoneer', 'Cannoneer', 1, 205, 'kite', sc(S.kite, 1.6), { want: 400, w: 1, info: 'Lobs heavy, slow cannonballs.' }, 1.25, ({ o, p, C }) => {
  const s = o('bub_l', 180, 1.1); o('bub_s', 100, 0.7); p('heavy', C, 0, true); p('thruster', s, 180, true);
});
E('gluepod', 'Glue Pod', 1, 75, 'chase', S.chase, { w: 1, info: 'Its touch gums you up and slows you down.' }, 1.0, ({ o, p, C }) => {
  const s = o('bub_s', 150, 0.75); p('grinder', C, 0, true); p('sticky', C, 70);
});
E('kelpswarm', 'Kelp Swarmer', 1, 120, 'chase', S.swarm, { group: [4, 6], info: 'Green packs that dart in and out.' }, 0.7, ({ o, p, C }) => {
  o('bub_mini', 140, 0.38); p('thruster', C, 180, true);
});
E('frondtower', 'Frond Tower', 1, 125, 'turret', S.turret, { spin: true, w: 0.8, info: 'Spinning stalk turret shooting three ways.' }, 1.2, ({ o, f, p, C }) => {
  const a = o('bub_s', 0, 0.7); const b2 = o('bub_s', 120, 0.7); p('pea', a, 0, true); p('pea', b2, 120);
});
E('mimic', 'Mimic Fish', 1, 285, 'orbit', S.orbit, { w: 0.9, info: 'Circles you with twin guns; drops decoys.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 120, 0.65); p('twin', C, 0, true); p('decoy', C, 180, true); p('fins', w, 130);
});
E('bulwark', 'Bulwark Pod', 1, 215, 'support', S.support, { escort: true, w: 0.6, info: 'Shields allies and launches blocker bubbles.' }, 1.0, ({ o, p, C }) => {
  const s = o('bub_foam', 90, 0.85); p('shield', C, 0, true); p('buster', C, 180, true);
});
E('foamram', 'Foam Ram', 1, 175, 'charger', S.charge, { w: 1, info: 'Big frothy battering ram.' }, 1.0, ({ o, p, C }) => {
  const s = o('bub_foam', 135, 1.0); p('spike', C, 0, true); p('spike', C, 40); p('thruster', s, 180);
});
E('kelpnest', 'Kelp Nest', 1, 110, 'carrier', S.carrier, { spawn: 'kelpswarm', w: 0.5, info: 'Floating nest that releases Kelp Swarmers.' }, 1.3, ({ ring, o, p, C }) => {
  ring('bub_foam', 3, 0.9, 60); const fr = o('bub_s', 0, 0.7); p('magburst', fr, 0, true);
});
E('magneel', 'Magnet Eel', 1, 48, 'orbit', S.orbit, { w: 0.9, info: 'Long eel that circles with a rapid gun.' }, 0.8, ({ o, f, p, C }) => {
  const a = o('bub_mini', 180, 0.6); const b2 = f(a, 'bub_mini', 180, 0.55); const c = f(b2, 'bub_mini', 180, 0.5);
  p('rapid', C, 0, true); p('magnet', b2, 90); p('tentacle', c, 180, true);
});

// =================================================================
// MAP 3 · CORAL DRIFT — spikes, lancers, blinkers
// =================================================================
E('rammer', 'Rammer', 2, 330, 'charger', S.charge, { w: 1.6, info: 'Armored wedge. Winds up, then charges.' }, 1.1, ({ o, p, C }) => {
  const sh = o('bub_armor', 80, 1.0); const r = o('bub_m', 180, 1.0);
  p('spike', C, 0, true); p('spike', C, 25); p('spike', sh, 30); p('jet', r, 180, true); p('thruster', sh, 145);
});
E('orbiter', 'Orbiter', 2, 190, 'orbit', S.orbit, { w: 1.5, info: 'Swept-wing fighter that circles while firing.' }, 0.9, ({ o, f, p, C }) => {
  const w1 = o('bub_s', 120, 0.62); const w2 = f(w1, 'bub_s', 130, 0.55); p('twin', C, 0, true); p('fins', w2, 130); p('tentacle', C, 180, true);
});
E('scatterer', 'Scatterer', 2, 40, 'kite', S.kite, { want: 220, w: 1.4, info: 'Hammerhead shotgun tank that closes in.' }, 1.0, ({ o, p, C }) => {
  const h = o('bub_m', 70, 0.9); const r = o('bub_s', 180, 0.75); p('spread3', C, 0, true); p('spread3', h, 20); p('thruster', r, 180, true);
});
E('crab', 'Coral Crab', 2, 15, 'kite', sc(S.kite, 1.3), { want: 300, w: 1.2, info: 'Spiked claws flank a triple cannon.' }, 1.05, ({ o, f, p, C }) => {
  const cl = o('bub_spiked', 65, 0.85); const leg = o('bub_s', 140, 0.6); p('triple', C, 0, true); p('fins', leg, 140);
});
E('blunder', 'Blunderbuss', 2, 30, 'chase', sc(S.chase, 1.2), { w: 1, info: 'Rushes in and fires a 9-pellet blast.' }, 1.0, ({ o, p, C }) => {
  const s = o('bub_m', 150, 0.85); p('shotgun', C, 0, true); p('thruster', s, 175);
});
E('needler', 'Needler', 2, 320, 'kite', S.kite, { want: 520, w: 1.1, info: 'Aims a red line, then fires a piercing needle.' }, 0.85, ({ o, f, p, C }) => {
  const a = o('bub_s', 180, 0.62); const b2 = f(a, 'bub_mini', 180, 0.48); p('lancer', C, 0, true); p('fins', b2, 145);
});
E('spinecoral', 'Spine Coral', 2, 22, 'graze', S.grazeBig, { defend: true, w: 0.8, info: 'Spiky coral grazer. Hits back hard.' }, 1.15, ({ ring, p, C }) => {
  ring('bub_spiked', 3, 0.8, 60); p('filter', C, 0, true);
});
E('blinker', 'Blinker', 2, 290, 'kite', S.kite, { w: 1, info: 'Teleports around you between shots.' }, 0.9, ({ o, p, C }) => {
  const w = o('bub_s', 100, 0.65); p('pea', C, 0, true); p('blink', C, 180, true); p('pea', w, 10);
});
E('flareray', 'Flare Ray', 2, 40, 'orbit', S.orbit, { w: 1, info: 'Manta that circles with twin guns and flares.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 95, 0.6); const t = f(w, 'bub_mini', 110, 0.48); p('twin', C, 0, true); p('flare', C, 180, true); p('fins', t, 120);
});
E('urchin', 'Nova Urchin', 2, 300, 'chase', sc(S.chase, 1.4), { w: 0.9, info: 'Charges a shockwave when close.' }, 1.1, ({ ring, p, C }) => {
  ring('bub_s', 6, 0.6, 30); p('nova', C, 0, true);
});
E('reefgate', 'Reef Gate', 2, 20, 'turret', sc(S.turret, 1.2), { w: 0.8, info: 'Armored gun emplacement with a triple cannon.' }, 1.3, ({ o, p, C }) => {
  o('bub_armor', 75, 0.95); o('bub_armor', 180, 0.95); p('triple', C, 0, true);
});
E('mirrorcrab', 'Mirror Crab', 2, 200, 'support', S.support, { escort: true, w: 0.6, info: 'Shields allies; its plates bounce your shots.' }, 1.0, ({ o, p, C }) => {
  const pr = o('bub_s', 65, 0.75); p('reflector', pr, 40); p('reflector', C, 0, true); p('shield', C, 180, true);
});
E('coralswarm', 'Coral Swarmer', 2, 350, 'chase', S.swarm, { group: [4, 6], info: 'Spiky little packs.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.38); p('spike', C, 0, true);
});
E('snail', 'Armor Snail', 2, 35, 'kite', sc(S.heavy, 0.7), { want: 340, w: 0.6, info: 'Slow armored shell with a heavy cannon.' }, 1.1, ({ o, f, p, C }) => {
  const shell = o('bub_armor', 160, 1.15); f(shell, 'bub_armor', 180, 0.9); p('heavy', C, 0, true); p('spike', shell, 95);
});
E('coralbomb', 'Coral Bomb', 2, 5, 'kamikaze', S.boom, { w: 0.8, info: 'Spiked kamikaze. Blows up next to you.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_spiked', 4, 0.5, 45); p('thruster', C, 180, true);
});
E('polyp', 'Polyp Mother', 2, 335, 'carrier', S.carrier, { spawn: 'coralswarm', w: 0.5, info: 'Breeds Coral Swarmers in its spiked chambers.' }, 1.3, ({ ring, o, p, C }) => {
  ring('bub_spiked', 4, 0.85, 45); o('bub_m', 180, 0.85); p('flare', C, 0, true);
});

// =================================================================
// MAP 4 · SUNKEN REEF — mortars, ricochets, seekers, plating
// =================================================================
E('turret', 'Turret Pod', 3, 280, 'turret', S.turret, { spin: true, w: 0.9, info: 'Radial gun platform firing rings of shots.' }, 1.35, ({ ring, p }) => {
  const r = ring('bub_s', 6, 0.72, 0); r.forEach((h, i) => p('pea', h, i * 60, h.length === 1));
});
E('leech', 'Leech', 3, 345, 'leech', S.leech, { w: 1.2, info: 'Jaws and grabbers. Latches on and drains.' }, 0.8, ({ o, p, C }) => {
  const bd = o('bub_s', 180, 0.7); p('grinder', C, 0, true); p('tentacle', bd, 180, true); p('feeler', bd, 145); p('repair', C, 90, true);
});
E('lobber', 'Lobber', 3, 25, 'kite', sc(S.kite, 1.2), { want: 420, w: 1.2, info: 'Lobs mortar shells that burst where you stand.' }, 1.05, ({ o, p, C }) => {
  o('bub_ballast', 150, 0.85); p('mortar', C, 0, true);
});
E('caromray', 'Carom Ray', 3, 150, 'orbit', S.orbit, { w: 1.1, info: 'Its shots ricochet off the walls.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 100, 0.62); const t = f(w, 'bub_s', 105, 0.5); p('ricochet', C, 0, true); p('fins', t, 110);
});
E('waveeel', 'Wave Eel', 3, 190, 'kite', S.kite, { w: 1.1, info: 'Long eel firing weaving shots.' }, 0.85, ({ o, f, p, C }) => {
  const a = o('bub_s', 180, 0.65); const b2 = f(a, 'bub_s', 180, 0.58); const c = f(b2, 'bub_mini', 180, 0.45);
  p('wave', C, 0, true); p('fins', a, 90); p('tentacle', c, 180, true);
});
E('seekerpod', 'Seeker Pod', 3, 35, 'kite', S.kite, { want: 450, w: 1, info: 'Launches homing orbs. Shoot them down!' }, 1.0, ({ o, p, C }) => {
  const w = o('bub_m', 100, 0.8); p('seeker', C, 0, true); p('thruster', w, 160);
});
E('platebrute', 'Plate Brute', 3, 230, 'chase', sc(S.chase, 2.2), { w: 0.9, info: 'Hex-plated bruiser that shoves you around.' }, 1.1, ({ o, p, C }) => {
  const pl = o('bub_plate', 120, 1.05); p('grinder', C, 0, true); p('spike', pl, 60);
});
E('bell', 'Ballast Bell', 3, 215, 'turret', sc(S.turret, 1.3), { w: 0.8, info: 'Weighted bell emplacement with a heavy cannon.' }, 1.25, ({ o, p, C }) => {
  o('bub_ballast', 120, 1.0); o('bub_ballast', 180, 1.0); p('heavy', C, 0, true);
});
E('guardian', 'Orb Guardian', 3, 200, 'support', S.support, { escort: true, w: 0.6, info: 'Shields allies; guard orbs deflect your shots.' }, 1.0, ({ o, p, C }) => {
  const s = o('bub_s', 120, 0.7); p('guardorb', C, 0, true); p('shield', C, 180, true);
});
E('sentry', 'Sentry', 3, 210, 'kite', S.kite, { w: 1, info: 'Its auto-turret picks its own targets.' }, 0.95, ({ o, p, C }) => {
  const w = o('bub_s', 90, 0.7); p('pea', C, 0, true); p('autoturret', w, 90);
});
E('reefgrazer', 'Reef Grazer', 3, 180, 'graze', S.graze, { herd: [2, 3], info: 'Ballast-bottomed grazer.' }, 1.0, ({ o, p, C }) => {
  const k = o('bub_ballast', 180, 0.8); p('funnel', C, 0, true); p('fins', C, 100);
});
E('reefswarm', 'Reef Swarmer', 3, 230, 'chase', S.swarm, { group: [5, 7], info: 'Blue packs from the reef.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 160, 0.36); p('thruster', C, 180, true);
});
E('shellcannon', 'Shell Cannon', 3, 30, 'kite', sc(S.kite, 1.5), { want: 440, w: 0.8, info: 'Twin mortars lobbing shells side by side.' }, 1.1, ({ o, p, C }) => {
  const w = o('bub_m', 90, 0.8); p('mortar', w, 0); const bk = o('bub_s', 180, 0.7); p('minefield', bk, 180, true);
});
E('missilewhale', 'Missile Whale', 3, 240, 'kite', sc(S.heavy, 0.9), { want: 480, w: 0.5, info: 'Plated whale packed with seeker launchers.' }, 1.3, ({ o, f, p, C }) => {
  const pl = o('bub_plate', 180, 1.2); const w = o('bub_m', 80, 0.85); p('seeker', w, 10); p('seekpod', C, 0, true); p('thruster', pl, 150);
});
E('reefnest', 'Reef Nest', 3, 225, 'carrier', S.carrier, { spawn: 'reefswarm', w: 0.5, info: 'Plated nest of Reef Swarmers.' }, 1.35, ({ ring, p, C }) => {
  ring('bub_plate', 3, 0.8, 60); p('autoturret', C, 0, true);
});
E('ricoturret', 'Ricochet Turret', 3, 160, 'turret', S.turret, { spin: true, w: 0.7, info: 'Spinning turret whose shots bounce around.' }, 1.2, ({ ring, p }) => {
  const r = ring('bub_s', 4, 0.68, 45); r.forEach((h, i) => p('ricochet', h, 45 + i * 90, h.length === 1));
});

// =================================================================
// MAP 5 · MURK MARSH — acid, boomerangs, regen, splitters
// =================================================================
E('toxic', 'Toxic Drifter', 4, 100, 'chase', sc(S.chase, 1.4), { w: 1.2, info: 'Puffball leaving a poison trail.' }, 1.0, ({ o, p, C }) => {
  const pf = o('bub_s', 140, 0.75); p('toxin', pf, 150); p('tentacle', C, 45);
});
E('splitter', 'Splitter', 4, 88, 'chase', sc(S.chase, 2), { split: 'splinter', w: 1.4, info: 'Two halves that split apart when popped.' }, 0.85, ({ o, p, C }) => {
  const h = o('bub_m', 90, 1.0); p('acid', C, 0, true); p('repair', h, 90);
});
E('splinter', 'Splinter', 12, 88, 'chase', [18, 175, 13, 8, 2], { w: 0, noDrop: true, info: 'Spawned when a Splitter pops.' }, 0.85, ({ o }) => {
  o('bub_mini', 180, 0.45);
});
E('bouncer', 'Bouncer', 4, 305, 'bounce', S.bounce, { w: 1.1, info: 'Studded ball that ricochets around at speed.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_armor', 4, 0.58, 0); p('spike', C, 45); p('spike', C, 135);
});
E('shielder', 'Shielder', 4, 200, 'support', S.support, { escort: true, w: 0.8, info: 'Crescent of plates that shields allies.' }, 1.05, ({ o, p, C }) => {
  const pr = o('bub_m', 64, 0.85); const r = o('bub_s', 180, 0.75); p('reflector', C, 0, true); p('reflector', pr, 45); p('shield', r, 107); p('buster', r, 180, true);
});
E('spitter', 'Acid Spitter', 4, 95, 'kite', S.kite, { want: 260, w: 1.3, info: 'Sprays acid that leaves burning puddles.' }, 0.95, ({ o, p, C }) => {
  const g = o('bub_s', 110, 0.7); p('acid', C, 0, true); p('toxin', C, 180, true);
});
E('boomcrab', 'Boomer Crab', 4, 48, 'kite', S.kite, { w: 1.1, info: 'Throws crescents that fly back.' }, 1.0, ({ o, p, C }) => {
  const c = o('bub_s', 60, 0.72); p('boomer', C, 0, true); p('spike', c, 50); o('bub_s', 180, 0.72);
});
E('frog', 'Spread Frog', 4, 120, 'kite', sc(S.kite, 1.3), { want: 300, w: 1.1, info: 'Wide mouth spitting a five-pellet fan.' }, 1.05, ({ o, p, C }) => {
  const lg = o('bub_s', 135, 0.7); p('spread5', C, 0, true); p('fins', lg, 150);
});
E('bogleech', 'Bog Leech', 4, 340, 'leech', sc(S.leech, 1.3), { w: 1, info: 'Siphons bubbles to heal itself.' }, 0.85, ({ o, p, C }) => {
  const bd = o('bub_s', 180, 0.72); p('jaw', C, 0, true); p('siphon', C, 60); p('tentacle', bd, 160);
});
E('mire', 'Mire Mine', 4, 0, 'kite', S.kite, { w: 0.9, info: 'Drops mines as it circles you.' }, 0.95, ({ o, p, C }) => {
  const b2 = o('bub_m', 180, 0.85); p('pea', C, 0, true); p('minedrop', b2, 180, true); p('fins', C, 110);
});
E('swampgrazer', 'Swamp Grazer', 4, 85, 'graze', S.graze, { herd: [2, 3], info: 'Living bubbles that regrow when hurt.' }, 1.0, ({ o, p, C }) => {
  o('bub_regen', 180, 0.85); p('filter', C, 0, true);
});
E('bloater', 'Rot Bloater', 4, 70, 'kamikaze', sc(S.boom, 1.6), { w: 0.8, info: 'Toxic kamikaze that drifts and bursts.' }, 1.2, ({ ring, p, C }) => {
  ring('bub_s', 4, 0.55, 45); p('toxin', C, 180, true);
});
E('mudturret', 'Mud Turret', 4, 60, 'turret', S.turret, { spin: true, w: 0.7, info: 'Spinning acid sprinkler.' }, 1.25, ({ ring, p }) => {
  const r = ring('bub_s', 4, 0.7, 0); r.forEach((h, i) => p('acid', h, i * 90, h.length === 1));
});
E('murkswarm', 'Murk Swarmer', 4, 70, 'chase', S.swarm, { group: [5, 7], info: 'Olive packs that hide in the murk.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('toxin', C, 180, true);
});
E('regenbrute', 'Regen Brute', 4, 130, 'chase', sc(S.chase, 2.6), { w: 0.8, info: 'Living hull that heals; patches itself once.' }, 1.1, ({ o, p, C }) => {
  const s = o('bub_regen', 120, 0.95); p('grinder', C, 0, true); p('repairb', C, 180, true); p('spike', s, 70);
});
E('bombtoad', 'Bomb Toad', 4, 15, 'kite', sc(S.kite, 1.6), { want: 420, w: 0.7, info: 'Squat mortar toad.' }, 1.15, ({ o, p, C }) => {
  const lg = o('bub_m', 150, 0.85); p('mortar', C, 0, true); p('bomb', C, 90, true); p('fins', lg, 160);
});
E('marshnest', 'Marsh Nest', 4, 75, 'carrier', S.carrier, { spawn: 'murkswarm', w: 0.5, info: 'Regrowing nest of Murk Swarmers.' }, 1.3, ({ ring, p, C }) => {
  ring('bub_regen', 4, 0.8, 45); p('minedrop', C, 180, true);
});

// =================================================================
// MAP 6 · TOXIC BLOOM — gatlings, flak, lightning, pulses
// =================================================================
E('raider', 'Bubble Raider', 5, 222, 'kite', sc(S.kite, 2.3), { want: 300, w: 1.6, info: 'A tank like yours. Shields when hurt, overdrives low.' }, 1.1, ({ o, p, C }) => {
  const w = o('bub_m', 108, 0.95); const r = o('bub_m', 180, 0.95); p('twin', C, 0, true); p('heavy', w, 8); p('shield', r, 90, true); p('overdrive', r, -90, true); p('thruster', r, 180, true);
});
E('minelayer', 'Mine Layer', 5, 265, 'orbit', sc(S.kite, 1.5), { want: 380, w: 1, info: 'Manta hull lobbing mortars behind it.' }, 1.0, ({ o, f, p, C }) => {
  const m = o('bub_m', 180, 1.0); const w = f(m, 'bub_s', 90, 0.72); const t = f(m, 'bub_s', 180, 0.7); p('magnet', C, 0, true); p('minedrop', t, 180, true); p('fins', w, 100);
});
E('zapper', 'Zapper', 5, 58, 'chase', sc(S.chase, 1.6), { w: 1.3, info: 'Tri-coil generator with an electric aura.' }, 1.0, ({ o, p, C }) => {
  const n = o('bub_s', 58, 0.65); const bk = o('bub_s', 180, 0.65); p('grinder', C, 0, true); p('zap', n, 60); p('zap', bk, 180, true); p('chain', n, 5);
});
E('wasp', 'Gatling Wasp', 5, 50, 'orbit', S.orbit, { w: 1.3, info: 'Fast circler with a spinning gatling.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 110, 0.6); const t = o('bub_s', 180, 0.6); p('gatling', C, 0, true); p('fins', w, 115); p('thruster', t, 180, true);
});
E('flakbloom', 'Flak Bloom', 5, 300, 'turret', sc(S.turret, 1.1), { spin: true, w: 0.8, info: 'Flower turret bursting with flak.' }, 1.3, ({ ring, p }) => {
  const r = ring('bub_s', 3, 0.75, 0); r.forEach((h, i) => p('flak', h, i * 120, h.length === 1));
});
E('jelly', 'Chain Jelly', 5, 270, 'kite', S.kite, { w: 1.1, info: 'Arcs lightning at you from range.' }, 1.0, ({ o, f, p, C }) => {
  const t = o('bub_mini', 150, 0.5); const t2 = f(t, 'bub_mini', 170, 0.45); p('chain', C, 0, true); p('tentacle', t2, 170); o('bub_s', 180, 0.6);
});
E('pulsespore', 'Pulse Spore', 5, 285, 'chase', sc(S.chase, 1.3), { w: 1, info: 'Thrums out shockwaves when it gets close.' }, 1.05, ({ ring, p, C }) => {
  ring('bub_magnet', 3, 0.6, 60); p('pulse', C, 0, true);
});
E('moth', 'Magnet Moth', 5, 45, 'graze', S.graze, { herd: [2, 3], skittish: true, info: 'Flutters away, magnetic wings full of bubbles.' }, 0.85, ({ o, p, C }) => {
  const w = o('bub_magnet', 90, 0.8); p('filter', C, 0, true); p('fins', w, 120);
});
E('toxswarm', 'Toxic Swarmer', 5, 290, 'chase', S.swarm, { group: [5, 7], info: 'Purple packs with zappy stingers.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.38); p('spike', C, 0, true);
});
E('beetle', 'Barrage Beetle', 5, 255, 'kite', sc(S.kite, 1.7), { want: 320, w: 0.9, info: 'Shell of guns that unloads in volleys.' }, 1.05, ({ o, p, C }) => {
  const s = o('bub_armor', 115, 0.9); p('triple', C, 0, true); p('twin', s, 40); p('barrage', C, 180, true);
});
E('tidalray', 'Tidal Ray', 5, 195, 'orbit', S.orbit, { w: 1, info: 'Sweeping ray with a rapid gun.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 95, 0.62); const w2 = f(w, 'bub_s', 95, 0.55); p('rapid', C, 0, true); p('tidal', C, 180, true); p('fins', w2, 110);
});
E('thornbloom', 'Thorn Bloom', 5, 320, 'charger', sc(S.charge, 1.3), { w: 0.9, info: 'Spiked flower that charges.' }, 1.05, ({ ring, p, C }) => {
  ring('bub_spiked', 4, 0.65, 45); p('spike', C, 0, true); p('jet', C, 180, true);
});
E('sporemedic', 'Spore Medic', 5, 140, 'support', S.support, { heals: true, escort: true, w: 0.6, info: 'Heals allies and pulses at intruders.' }, 1.0, ({ ring, p, C }) => {
  const r = ring('bub_regen', 3, 0.7, 60); p('pulse', C, 0, true);
});
E('bloombrute', 'Bloom Brute', 5, 280, 'kite', sc(S.heavy, 1.0), { want: 300, w: 0.6, info: 'Plated fortress with twin gatlings.' }, 1.3, ({ o, p, C }) => {
  const f1 = o('bub_plate', 60, 1.0); const bk = o('bub_plate', 180, 1.0); p('gatling', f1, 5); p('chain', C, 0, true); p('thruster', bk, 180, true);
});
E('bloomnest', 'Bloom Nest', 5, 295, 'carrier', S.carrier, { spawn: 'toxswarm', w: 0.5, info: 'Toxic nest with a defensive pulse.' }, 1.3, ({ ring, p, C }) => {
  ring('bub_magnet', 4, 0.85, 45); p('pulse', C, 0, true);
});
E('blight', 'Blight Popper', 5, 75, 'kamikaze', sc(S.boom, 1.2), { w: 0.8, info: 'Toxic kamikaze with a zap fuse.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_mini', 6, 0.45, 0); p('toxin', C, 180, true);
});

// =================================================================
// MAP 7 · THERMAL VENTS — massive guns, cluster bombs, drones
// =================================================================
E('sniper', 'Sniper', 6, 175, 'kite', S.kite, { want: 560, w: 1.2, info: 'Long rifle body. Aims a line, then fires.' }, 0.9, ({ o, f, p, C }) => {
  const s1 = o('bub_s', 180, 0.62); const s2 = f(s1, 'bub_s', 180, 0.55); p('lancer', C, 0, true); p('fins', s2, 150);
});
E('bomber', 'Seeker Bomber', 6, 290, 'kite', sc(S.kite, 1.3), { want: 450, w: 1, info: 'Wide wings with homing-orb launchers.' }, 1.1, ({ o, f, p, C }) => {
  const w = o('bub_m', 97, 0.95); const tip = f(w, 'bub_s', 110, 0.6); p('seeker', w, 10); p('seekpod', C, 180, true); p('fins', tip, 135);
});
E('pulser', 'Pulser', 6, 210, 'chase', sc(S.chase, 2), { w: 1, info: 'Four armored lobes around a nova core.' }, 1.3, ({ o, p, C }) => {
  const fr = o('bub_armor', 45, 0.8); const bk = o('bub_armor', 135, 0.8); p('spread5', C, 0, true); p('nova', bk, 150);
});
E('magmacannon', 'Magma Cannon', 6, 10, 'kite', sc(S.kite, 2.2), { want: 460, w: 1, info: 'Fires enormous molten shells.' }, 1.2, ({ o, p, C }) => {
  const w = o('bub_shock', 120, 0.9); p('massive', C, 0, true); p('thruster', w, 160);
});
E('clustercrab', 'Cluster Crab', 6, 25, 'kite', sc(S.kite, 1.8), { want: 440, w: 0.9, info: 'Mortar shells that split into bomblets.' }, 1.1, ({ o, f, p, C }) => {
  const cl = o('bub_s', 55, 0.72); const lg = o('bub_s', 130, 0.65); p('cluster', C, 0, true); p('spike', cl, 50); p('fins', lg, 150);
});
E('ventminer', 'Vent Miner', 6, 0, 'kite', sc(S.kite, 1.4), { want: 380, w: 0.9, info: 'Launches mines that wait for you.' }, 1.0, ({ o, p, C }) => {
  const b2 = o('bub_m', 180, 0.9); p('minelaunch', C, 0, true); p('minedrop', b2, 180, true);
});
E('shockurchin', 'Shock Urchin', 6, 55, 'chase', sc(S.chase, 1.6), { w: 1, info: 'Shock bubbles zap anything that touches it.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_shock', 5, 0.6, 36); p('grinder', C, 0, true);
});
E('dronemother', 'Drone Mother', 6, 20, 'carrier', S.carrier, { spawn: 'ventdrone', w: 0.6, info: 'Launches Vent Drones from its bays.' }, 1.35, ({ o, f, p, C }) => {
  const arm = o('bub_l', 85, 1.1); const tip = f(arm, 'bub_s', 30, 0.7); p('drones', tip, 20); p('drones', arm, 100); p('thruster', C, 180, true);
});
E('ventdrone', 'Vent Drone', 12, 30, 'orbit', [14, 210, 11, 5, 2], { w: 0, noDrop: true, info: 'Launched by Drone Mothers.' }, 0.8, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('pea', C, 0, true);
});
E('hornet', 'Overdrive Hornet', 6, 40, 'orbit', S.orbit, { w: 1.1, info: 'Twin rapid guns; goes berserk when hurt.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 105, 0.62); const t = f(w, 'bub_mini', 120, 0.45); p('rapid', w, 5); p('overdrive', C, 180, true); p('fins', t, 120);
});
E('tender', 'Turret Tender', 6, 210, 'support', S.support, { escort: true, w: 0.6, info: 'Shields allies; deploys turrets.' }, 1.0, ({ o, p, C }) => {
  const s = o('bub_ballast', 120, 0.75); p('shield', C, 0, true); p('turretdrop', C, 180, true); p('autoturret', s, 90);
});
E('lavagrazer', 'Lava Grazer', 6, 15, 'graze', S.graze, { herd: [2, 3], info: 'Shock-skinned grazer of the vents.' }, 1.0, ({ o, p, C }) => {
  o('bub_shock', 180, 0.8); p('filter', C, 0, true); p('fins', C, 110);
});
E('emberswarm', 'Ember Swarmer', 6, 20, 'chase', S.swarm, { group: [5, 8], info: 'Glowing packs from the vents.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('thruster', C, 180, true);
});
E('magmaram', 'Magma Ram', 6, 5, 'charger', sc(S.charge, 1.7), { w: 0.9, info: 'Shock-plated battering ram.' }, 1.15, ({ o, p, C }) => {
  const sh = o('bub_shock', 75, 0.95); const r = o('bub_armor', 180, 0.95); p('spike', C, 0, true); p('spike', sh, 35); p('jet', r, 180, true);
});
E('cinder', 'Cinder Turret', 6, 15, 'turret', sc(S.turret, 1.5), { w: 0.7, info: 'Slow-turning massive cannon emplacement.' }, 1.4, ({ o, p, C }) => {
  o('bub_plate', 120, 1.0); o('bub_plate', 180, 1.0); p('massive', C, 0, true);
});
E('scorchwing', 'Scorchwing', 6, 30, 'orbit', sc(S.orbit, 1.3), { w: 1, info: 'Swept-wing burst fighter riding the vent heat.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_shock', 115, 0.62); const t = f(w, 'bub_s', 135, 0.5); p('burst', C, 0, true); p('thruster', t, 160); p('fins', w, 100);
});
E('furnace', 'Furnace', 6, 25, 'kite', sc(S.heavy, 1.1), { want: 340, w: 0.5, info: 'Massive cannon fortress with heavy flanks.' }, 1.45, ({ o, p, C }) => {
  const fr = o('bub_armor', 60, 1.0); const bk = o('bub_shock', 140, 0.95); p('massive', C, 0, true); p('heavy', fr, 10); p('thruster', bk, 160);
});

// =================================================================
// MAP 8 · GLACIER MELT — frost, beams, crystal, mirrors
// =================================================================
E('carrier', 'Carrier', 7, 240, 'carrier', S.carrier, { spawn: 'snowswarm', w: 0.8, info: 'U-shaped hangar ship launching Snow Swarmers.' }, 1.4, ({ o, f, p, C }) => {
  const arm = o('bub_l', 83, 1.25); const tip = f(arm, 'bub_m', 30, 0.85); const bk = o('bub_l', 180, 1.25);
  p('drones', tip, 10); p('drones', arm, 100); p('thruster', bk, 150);
});
E('juggernaut', 'Juggernaut', 7, 15, 'kite', sc(S.heavy, 1.4), { want: 260, w: 0.6, info: 'Armored fortress with one huge cannon.' }, 1.5, ({ o, p, C }) => {
  const fr = o('bub_armor', 62, 1.15); const bk = o('bub_armor', 123, 1.15); const t = o('bub_l', 180, 1.25);
  p('massive', C, 0, true); p('heavy', fr, 10); p('reflector', fr, 63); p('reflector', bk, 110); p('thruster', t, 155);
});
E('frostray', 'Frost Ray', 7, 190, 'orbit', S.orbit, { w: 1.3, info: 'Its icy shots slow you down.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_crystal', 100, 0.65); const t = f(w, 'bub_mini', 115, 0.45); p('frost', C, 0, true); p('frost', w, 15); p('fins', t, 120);
});
E('icicle', 'Icicle Sniper', 7, 200, 'kite', S.kite, { want: 620, w: 1, info: 'Long cannon that snipes from far away.' }, 0.9, ({ o, f, p, C }) => {
  const a = o('bub_crystal', 180, 0.62); const b2 = f(a, 'bub_crystal', 180, 0.55); p('longgun', C, 0, true); p('fins', b2, 145);
});
E('seal', 'Beam Seal', 7, 185, 'kite', sc(S.kite, 1.4), { want: 240, w: 1, info: 'Shows a warning line, then fires a beam.' }, 1.05, ({ o, p, C }) => {
  const fl = o('bub_s', 125, 0.7); p('beam', C, 0, true); p('fins', fl, 130); o('bub_m', 180, 0.8);
});
E('crystalurchin', 'Crystal Urchin', 7, 195, 'chase', sc(S.chase, 1.5), { w: 1, info: 'Crystal hull bounces your shots back.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_crystal', 6, 0.55, 30); p('grinder', C, 0, true);
});
E('freezejelly', 'Freeze Jelly', 7, 188, 'chase', sc(S.chase, 1.3), { w: 1, info: 'Its freeze pulse slows you when close.' }, 1.0, ({ o, f, p, C }) => {
  const t = o('bub_mini', 150, 0.5); f(t, 'bub_mini', 170, 0.45); p('freeze', C, 0, true); o('bub_s', 180, 0.6);
});
E('mirrorknight', 'Mirror Knight', 7, 300, 'support', sc(S.support, 1.3), { escort: true, w: 0.6, info: 'Shields allies; its mirror shell reflects your shots.' }, 1.05, ({ o, p, C }) => {
  const pr = o('bub_crystal', 64, 0.85); p('reflector', pr, 45); p('mirror', C, 180, true); p('shield', C, 0, true);
});
E('glaciergrazer', 'Glacier Grazer', 7, 175, 'graze', S.graze, { herd: [2, 3], info: 'Crystal-shelled grazer.' }, 1.0, ({ o, p, C }) => {
  o('bub_crystal', 180, 0.85); p('funnel', C, 0, true); p('fins', C, 105);
});
E('snowswarm', 'Snow Swarmer', 7, 190, 'chase', S.swarm, { group: [5, 7], info: 'Frosty packs.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('thruster', C, 180, true);
});
E('frostturret', 'Frost Turret', 7, 192, 'turret', S.turret, { spin: true, w: 0.7, info: 'Spinning frost sprinkler.' }, 1.3, ({ ring, p }) => {
  const r = ring('bub_crystal', 6, 0.62, 0); r.forEach((h, i) => p('frost', h, i * 60, h.length === 1));
});
E('iceram', 'Ice Ram', 7, 205, 'charger', sc(S.charge, 1.4), { w: 0.9, info: 'Crystal battering ram.' }, 1.1, ({ o, p, C }) => {
  const sh = o('bub_crystal', 80, 0.95); const r = o('bub_m', 180, 0.9); p('spike', C, 0, true); p('spike', sh, 35); p('jet', r, 180, true);
});
E('iceberg', 'Iceberg', 7, 200, 'kite', sc(S.heavy, 1.2), { want: 600, w: 0.5, info: 'Plated crystal fortress with a long cannon.' }, 1.4, ({ o, p, C }) => {
  const pl = o('bub_plate', 120, 1.15); const fr = o('bub_crystal', 60, 0.85); p('longgun', C, 0, true); p('frost', fr, 15);
});
E('floenest', 'Floe Nest', 7, 195, 'carrier', S.carrier, { spawn: 'snowswarm', w: 0.4, info: 'Floating ice nest.' }, 1.3, ({ ring, p, C }) => {
  ring('bub_crystal', 4, 0.8, 45); p('freeze', C, 0, true);
});
E('chillpopper', 'Chill Popper', 7, 180, 'kamikaze', S.boom, { w: 0.7, info: 'Icy kamikaze.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_crystal', 5, 0.42, 36); p('thruster', C, 180, true);
});
E('frostleech', 'Frost Leech', 7, 210, 'leech', sc(S.leech, 1.2), { w: 0.8, info: 'Latches on and chills you.' }, 0.8, ({ o, p, C }) => {
  const bd = o('bub_crystal', 180, 0.65); p('grinder', C, 0, true); p('freeze', C, 90, true); p('tentacle', bd, 160);
});

// =================================================================
// MAP 9 · CRYSTAL GROTTO — rails, wide beams, missile swarms
// =================================================================
E('prismlancer', 'Prism Lancer', 8, 270, 'kite', sc(S.kite, 1.3), { want: 640, w: 1.2, info: 'Rail spear that pierces everything in line.' }, 0.95, ({ o, f, p, C }) => {
  const a = o('bub_crystal', 180, 0.65); const w = o('bub_crystal', 100, 0.6); p('rail', C, 0, true); p('fins', w, 110);
});
E('fanmaw', 'Fan Maw', 8, 280, 'kite', sc(S.kite, 1.6), { want: 300, w: 1.1, info: 'Seven-pellet fan from a wide crystal maw.' }, 1.1, ({ o, p, C }) => {
  const h = o('bub_crystal', 65, 0.8); p('spread7', C, 0, true); o('bub_m', 180, 0.85); p('spike', h, 60);
});
E('wideeye', 'Wide Eye', 8, 260, 'kite', sc(S.kite, 1.8), { want: 260, w: 1, info: 'Fires a wide searing beam after a warning.' }, 1.2, ({ ring, p, C }) => {
  ring('bub_crystal', 4, 0.7, 45); p('widebeam', C, 0, true);
});
E('hive', 'Swarm Hive', 8, 45, 'kite', sc(S.kite, 1.6), { want: 480, w: 1, info: 'Launches packs of homing micro-missiles.' }, 1.1, ({ o, p, C }) => {
  const w = o('bub_m', 95, 0.85); p('swarm', C, 0, true); p('thruster', w, 160);
});
E('lanceknight', 'Lance Knight', 8, 320, 'chase', sc(S.chase, 1.8), { w: 1, info: 'Crystal knight that jousts with a laser lance.' }, 1.05, ({ o, p, C }) => {
  const sh = o('bub_crystal', 90, 0.85); p('lance', C, 0, true); p('spike', C, 25); p('jet', C, 180, true);
});
E('sonarbat', 'Sonar Bat', 8, 160, 'orbit', S.orbit, { w: 1, info: 'Circles with a rapid gun, pinging for you.' }, 0.85, ({ o, f, p, C }) => {
  const w = o('bub_s', 80, 0.62); const t = f(w, 'bub_s', 85, 0.5); p('rapid', C, 0, true); p('sonar', C, 180, true); p('fins', t, 100);
});
E('geode', 'Geode Grazer', 8, 265, 'graze', sc(S.grazeBig, 0.8), { defend: true, w: 0.9, info: 'Crystal-backed grazer. Defends itself.' }, 1.1, ({ ring, p, C }) => {
  ring('bub_crystal', 3, 0.75, 60); p('filter', C, 0, true);
});
E('shardswarm', 'Shard Swarmer', 8, 275, 'chase', S.swarm, { group: [5, 7], info: 'Glittering packs.' }, 0.72, ({ o, p, C }) => {
  o('bub_crystal', 180, 0.4); p('spike', C, 0, true);
});
E('prismturret', 'Prism Turret', 8, 270, 'turret', sc(S.turret, 1.2), { spin: true, w: 0.7, info: 'Spinning beam lattice. Watch the warning lines.' }, 1.3, ({ ring, p }) => {
  const r = ring('bub_crystal', 3, 0.72, 0); r.forEach((h, i) => p('beam', h, i * 120, h.length === 1));
});
E('crystalmedic', 'Crystal Medic', 8, 140, 'support', S.support, { heals: true, escort: true, w: 0.6, info: 'Heals allies behind crystal plates.' }, 1.0, ({ ring, p, C }) => {
  const r = ring('bub_crystal', 4, 0.7, 45); p('repair', r[1], 90); p('reflector', C, 0, true);
});
E('facet', 'Facet Charger', 8, 305, 'charger', sc(S.charge, 1.5), { w: 0.9, info: 'Diamond-shaped crystal ram.' }, 1.0, ({ o, p, C }) => {
  o('bub_crystal', 0, 0.7); const s = o('bub_crystal', 90, 0.7); o('bub_crystal', 180, 0.7); p('spike', s, 90); p('jet', C, 135);
});
E('gembouncer', 'Gem Bouncer', 8, 290, 'bounce', sc(S.bounce, 1.3), { w: 0.9, info: 'Ricocheting crystal ball.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_crystal', 4, 0.58, 45); p('spike', C, 0, true); p('spike', C, 90); p('spike', C, 180, true);
});
E('crystalnest', 'Crystal Nest', 8, 280, 'carrier', S.carrier, { spawn: 'shardswarm', w: 0.4, info: 'Crystal hive of Shard Swarmers.' }, 1.35, ({ ring, p, C }) => {
  ring('bub_crystal', 6, 0.7, 30); p('sonar', C, 0, true);
});
E('titan', 'Amethyst Titan', 8, 275, 'kite', sc(S.heavy, 1.4), { want: 300, w: 0.5, info: 'Plated titan with a wide beam and rail spears.' }, 1.45, ({ o, p, C }) => {
  const fr = o('bub_plate', 62, 1.1); const bk = o('bub_crystal', 140, 0.95); p('widebeam', C, 0, true); p('rail', fr, 10); p('thruster', bk, 160);
});
E('glimmer', 'Glimmer Popper', 8, 300, 'kamikaze', S.boom, { w: 0.7, info: 'Sparkling kamikaze.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_crystal', 6, 0.4, 0); p('thruster', C, 180, true);
});
E('quartzleech', 'Quartz Leech', 8, 285, 'leech', sc(S.leech, 1.3), { w: 0.8, info: 'Crystal-jawed leech.' }, 0.8, ({ o, p, C }) => {
  const bd = o('bub_crystal', 180, 0.65); p('grinder', C, 0, true); p('feeler', bd, 150); p('siphon', C, 75);
});

// =================================================================
// MAP 10 · MIDNIGHT TRENCH — vortexes, gravity, clones, giants
// =================================================================
E('vortexmaw', 'Vortex Maw', 9, 262, 'kite', sc(S.kite, 1.8), { want: 360, w: 1.1, info: 'Fires slow orbs that drag you in.' }, 1.15, ({ o, p, C }) => {
  const s = o('bub_m', 120, 0.85); p('vortex', C, 0, true); p('tentacle', s, 150);
});
E('gravityeye', 'Gravity Eye', 9, 245, 'chase', sc(S.chase, 1.8), { w: 1, info: 'Pulls you toward it when you get near.' }, 1.2, ({ ring, p, C }) => {
  ring('bub_s', 6, 0.55, 30); p('gravity', C, 0, true);
});
E('shadow', 'Shadow Blinker', 9, 235, 'orbit', sc(S.orbit, 1.3), { want: 400, w: 1.1, info: 'Blinks around you between needle shots.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 110, 0.6); p('lancer', C, 0, true); p('blink', C, 180, true); p('fins', w, 120);
});
E('mimicer', 'Mimic', 9, 250, 'kite', sc(S.kite, 1.5), { w: 1, info: 'Clones itself into a mirror tank.' }, 1.0, ({ o, p, C }) => {
  const w = o('bub_m', 90, 0.85); p('twin', C, 0, true); p('twin', w, 10); p('clone', C, 180, true);
});
E('whale', 'Abyss Whale', 9, 225, 'kite', sc(S.heavy, 1.6), { want: 360, w: 0.5, info: 'Giant-bubbled leviathan with a massive cannon.' }, 1.4, ({ o, p, C }) => {
  const g = o('bub_huge', 180, 1.7); p('massive', C, 0, true); p('tentacle', g, 150); p('tentacle', g, 180, true);
});
E('trenchgrazer', 'Trench Grazer', 9, 215, 'graze', S.grazeBig, { defend: true, w: 0.8, info: 'Huge, slow and gentle — until hit.' }, 1.1, ({ o, p, C }) => {
  const g = o('bub_huge', 180, 1.5); p('filter', C, 0, true); p('fins', g, 120);
});
E('lantern', 'Lantern Swarmer', 9, 55, 'chase', S.swarm, { group: [5, 7], info: 'Glowing lures in the dark.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('magnet', C, 0, true);
});
E('deepturret', 'Deep Turret', 9, 240, 'turret', sc(S.turret, 1.3), { spin: true, w: 0.7, info: 'Spinning launcher of homing orbs.' }, 1.35, ({ ring, p }) => {
  const r = ring('bub_s', 4, 0.7, 45); r.forEach((h, i) => p('seeker', h, 45 + i * 90, h.length === 1));
});
E('voidcharger', 'Void Charger', 9, 250, 'charger', sc(S.charge, 1.7), { w: 0.9, info: 'Heavy plated ram from the deep.' }, 1.15, ({ o, p, C }) => {
  const sh = o('bub_plate', 105, 1.0); p('spike', C, 0, true); p('spike', C, 35); p('jet', C, 180, true);
});
E('squid', 'Ink Squid', 9, 280, 'kite', sc(S.kite, 1.3), { want: 300, w: 1, info: 'Sprays acid ink and drops decoys.' }, 1.0, ({ o, f, p, C }) => {
  const m = o('bub_s', 180, 0.7); const t = f(m, 'bub_mini', 160, 0.45); p('acid', C, 0, true); p('decoy', C, 90, true); p('tentacle', t, 165); p('tentacle', m, 180, true);
});
E('trenchmedic', 'Trench Medic', 9, 140, 'support', S.support, { heals: true, escort: true, w: 0.6, info: 'Heals allies in the dark.' }, 1.0, ({ ring, p }) => {
  const r = ring('bub_regen', 4, 0.68, 0); p('repair', r[1], 90);
});
E('murksniper', 'Murk Sniper', 9, 230, 'kite', sc(S.kite, 1.3), { want: 660, w: 0.9, info: 'Long cannon hidden in the dark.' }, 0.9, ({ o, f, p, C }) => {
  const a = o('bub_s', 180, 0.62); const b2 = f(a, 'bub_mini', 180, 0.48); p('longgun', C, 0, true); p('sonar', a, 90, true); p('fins', b2, 145);
});
E('pressure', 'Pressure Brute', 9, 220, 'chase', sc(S.chase, 3), { w: 0.8, info: 'Plated deep-sea bruiser.' }, 1.2, ({ o, p, C }) => {
  const pl = o('bub_plate', 120, 1.1); o('bub_ballast', 180, 0.85); p('maw', C, 0, true); p('spike', C, 45);
});
E('trenchnest', 'Trench Nest', 9, 60, 'carrier', S.carrier, { spawn: 'lantern', w: 0.4, info: 'Releases Lantern Swarmers.' }, 1.35, ({ ring, p, C }) => {
  ring('bub_m', 3, 0.8, 60); p('gravity', C, 0, true);
});
E('deeppopper', 'Deep Popper', 9, 245, 'kamikaze', sc(S.boom, 1.3), { w: 0.7, info: 'Pressurized kamikaze.' }, 1.05, ({ ring, p, C }) => {
  ring('bub_s', 5, 0.42, 36); p('thruster', C, 180, true);
});
E('trenchleech', 'Trench Leech', 9, 250, 'leech', sc(S.leech, 1.3), { w: 0.8, info: 'Gravity-jawed leech.' }, 0.8, ({ o, p, C }) => {
  const bd = o('bub_s', 180, 0.65); p('grinder', C, 0, true); p('feeler', bd, 150); p('tentacle', bd, 180, true);
});

// =================================================================
// MAP 11 · BIOLUME ABYSS — lightning, colossi, pulsing glow
// =================================================================
E('biojelly', 'Biolume Jelly', 10, 170, 'chase', sc(S.chase, 1.8), { w: 1.1, info: 'Glowing jelly with a zap aura and pulses.' }, 1.1, ({ o, f, p, C }) => {
  const t = o('bub_mini', 140, 0.5); const t2 = f(t, 'bub_mini', 165, 0.45); p('zap', C, 0, true); p('pulse', C, 180, true); p('tentacle', t2, 165);
});
E('chaineel', 'Chain Eel', 10, 60, 'kite', sc(S.kite, 1.5), { w: 1, info: 'Long eel crackling with chain lightning.' }, 0.85, ({ o, f, p, C }) => {
  const a = o('bub_shock', 180, 0.65); const b2 = f(a, 'bub_shock', 180, 0.58); p('chain', C, 0, true); p('chain', a, 70); p('tentacle', b2, 180, true);
});
E('dronequeen', 'Drone Queen', 10, 175, 'carrier', sc(S.carrier, 1.3), { spawn: 'glowdrone', w: 0.6, info: 'Launches Glow Drones from bright bays.' }, 1.4, ({ o, f, p, C }) => {
  const arm = o('bub_l', 80, 1.15); const tip = f(arm, 'bub_s', 25, 0.7); p('drones', tip, 10); p('drones', arm, 95); p('pulse', C, 180, true);
});
E('glowdrone', 'Glow Drone', 12, 170, 'orbit', [16, 215, 11, 6, 2], { w: 0, noDrop: true, info: 'Launched by Drone Queens.' }, 0.8, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('rapid', C, 0, true);
});
E('colossus', 'Colossus Turtle', 10, 150, 'kite', sc(S.heavy, 1.8), { want: 420, w: 0.5, info: 'Slow giant firing a wrecking-ball cannon.' }, 1.5, ({ o, p, C }) => {
  const sh = o('bub_plate', 120, 1.2); const fr = o('bub_armor', 55, 0.95); p('colossus', C, 0, true); p('spike', fr, 40);
});
E('glimmerfin', 'Glimmerfin', 10, 185, 'graze', S.skit, { skittish: true, info: 'Darting glow-fish. Rich, if you can catch it.' }, 0.8, ({ o, f, p, C }) => {
  const t = o('bub_regen', 180, 0.6); p('funnel', C, 0, true); p('fins', C, 115); p('thruster', t, 180, true);
});
E('glowgrazer', 'Glow Grazer', 10, 165, 'graze', S.graze, { herd: [2, 4], info: 'Bioluminescent grazer.' }, 1.0, ({ o, p, C }) => {
  const t = o('bub_regen', 180, 0.8); p('filter', C, 0, true); p('tentacle', t, 160);
});
E('sparkswarm', 'Spark Swarmer', 10, 60, 'chase', S.swarm, { group: [6, 8], info: 'Crackling packs.' }, 0.72, ({ o, p, C }) => {
  o('bub_shock', 180, 0.4); p('spike', C, 0, true);
});
E('pulseturret', 'Pulse Turret', 10, 200, 'turret', sc(S.turret, 1.4), { spin: true, w: 0.7, info: 'Spinning chain-lightning node.' }, 1.35, ({ ring, p, C }) => {
  const r = ring('bub_shock', 3, 0.72, 0); r.forEach((h, i) => p('chain', h, i * 120, h.length === 1)); p('pulse', C, 60, true);
});
E('lumray', 'Luminous Ray', 10, 180, 'orbit', sc(S.orbit, 1.4), { w: 1, info: 'Gatling ray that sweeps around you.' }, 0.95, ({ o, f, p, C }) => {
  const w = o('bub_s', 95, 0.62); const w2 = f(w, 'bub_s', 95, 0.52); p('gatling', C, 0, true); p('fins', w2, 110);
});
E('flashblink', 'Flash Blinker', 10, 190, 'kite', sc(S.kite, 1.4), { w: 1, info: 'Blinks in and fills the air with flak.' }, 1.0, ({ o, p, C }) => {
  const w = o('bub_shock', 100, 0.65); p('flak', C, 0, true); p('blink', C, 180, true); p('flak', w, 15);
});
E('lanternmedic', 'Lantern Medic', 10, 140, 'support', S.support, { heals: true, escort: true, w: 0.6, info: 'Glowing healer.' }, 1.0, ({ ring, p, C }) => {
  const r = ring('bub_regen', 3, 0.7, 60); p('repairb', C, 0, true);
});
E('neoncharger', 'Neon Charger', 10, 175, 'charger', sc(S.charge, 1.8), { w: 0.9, info: 'Shock-plated charger.' }, 1.1, ({ o, p, C }) => {
  const sh = o('bub_shock', 80, 0.95); o('bub_shock', 180, 0.85); p('spike', C, 0, true); p('spike', sh, 30);
});
E('biosniper', 'Abyss Sniper', 10, 165, 'kite', sc(S.kite, 1.4), { want: 680, w: 0.9, info: 'Rail spear from the glowing dark.' }, 0.9, ({ o, f, p, C }) => {
  const a = o('bub_shock', 180, 0.62); const b2 = f(a, 'bub_mini', 180, 0.45); p('rail', C, 0, true); p('fins', b2, 145);
});
E('glowbouncer', 'Glow Bouncer', 10, 160, 'bounce', sc(S.bounce, 1.5), { w: 0.8, info: 'Shock-skinned ricochet ball.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_shock', 4, 0.58, 0); p('spike', C, 45); p('spike', C, 135);
});
E('abysspopper', 'Abyss Popper', 10, 170, 'kamikaze', sc(S.boom, 1.4), { w: 0.7, info: 'Glowing kamikaze.' }, 1.05, ({ ring, p, C }) => {
  ring('bub_shock', 5, 0.42, 36); p('thruster', C, 180, true);
});
E('siphonleech', 'Siphon Leech', 10, 155, 'leech', sc(S.leech, 1.5), { w: 0.8, info: 'Drains you and heals itself.' }, 0.85, ({ o, p, C }) => {
  const bd = o('bub_regen', 180, 0.68); p('grinder', C, 0, true); p('siphon', C, 70); p('tentacle', bd, 155);
});

// =================================================================
// MAP 12 · THE RIFT — everything at once
// =================================================================
E('riftwarden', 'Rift Warden', 11, 325, 'kite', sc(S.heavy, 2), { want: 320, w: 0.5, info: 'Fortress of colossus and wide-beam batteries.' }, 1.55, ({ o, f, p, C }) => {
  const fr = o('bub_plate', 60, 1.1); const bk = o('bub_plate', 125, 1.1); const t = o('bub_crystal', 180, 0.95);
  p('colossus', C, 0, true); p('widebeam', fr, 10); p('mirror', t, 180, true); p('reflector', bk, 100);
});
E('reaper', 'Rift Reaper', 11, 330, 'orbit', sc(S.orbit, 1.8), { want: 360, w: 1, info: 'Sweeps around you with rails and fans.' }, 1.0, ({ o, f, p, C }) => {
  const w = o('bub_s', 100, 0.65); const t = f(w, 'bub_s', 115, 0.55); p('rail', C, 0, true); p('spread7', w, 15); p('fins', t, 125);
});
E('voidhive', 'Void Hive', 11, 315, 'carrier', sc(S.carrier, 1.4), { spawn: 'riftmite', w: 0.5, info: 'Rift hive spawning Rift Mites.' }, 1.45, ({ ring, p, C }) => {
  ring('bub_l', 3, 0.9, 60); p('gravity', C, 0, true);
});
E('riftmite', 'Rift Mite', 11, 335, 'chase', S.swarm, { group: [5, 8], info: 'Tiny rift biters in swarms.' }, 0.72, ({ o, p, C }) => {
  o('bub_mini', 180, 0.4); p('grinder', C, 0, true);
});
E('riftgrazer', 'Rift Grazer', 11, 320, 'graze', S.grazeBig, { defend: true, w: 0.7, info: 'Strange grazer of the rift.' }, 1.15, ({ o, p, C }) => {
  const g = o('bub_huge', 180, 1.4); p('filter', C, 0, true); p('repair', C, 90, true);
});
E('riftcharger', 'Rift Charger', 11, 340, 'charger', sc(S.charge, 2.2), { w: 0.9, info: 'Spiked giant that charges through anything.' }, 1.2, ({ o, p, C }) => {
  const sh = o('bub_spiked', 75, 1.0); const r = o('bub_plate', 180, 1.0); p('spike', C, 0, true); p('spike', C, 30); p('jet', r, 180, true);
});
E('riftsniper', 'Rift Sniper', 11, 310, 'kite', sc(S.kite, 1.6), { want: 680, w: 0.9, info: 'Twin rail spears.' }, 0.95, ({ o, f, p, C }) => {
  const w = o('bub_s', 90, 0.62); const a = o('bub_s', 180, 0.62); p('rail', w, 0); p('fins', a, 140);
});
E('riftturret', 'Rift Turret', 11, 320, 'turret', sc(S.turret, 1.6), { spin: true, w: 0.7, info: 'Spinning cluster-mortar battery.' }, 1.4, ({ ring, p }) => {
  const r = ring('bub_plate', 4, 0.7, 45); r.forEach((h, i) => p('cluster', h, 45 + i * 90, h.length === 1));
});
E('riftvortex', 'Rift Vortex', 11, 300, 'kite', sc(S.kite, 2), { want: 380, w: 0.9, info: 'Twin vortex guns and a gravity core.' }, 1.2, ({ o, p, C }) => {
  const w = o('bub_m', 90, 0.85); p('vortex', w, 0); p('gravity', C, 0, true);
});
E('riftmedic', 'Rift Medic', 11, 140, 'support', sc(S.support, 1.4), { heals: true, escort: true, w: 0.6, info: 'Heals allies across the rift.' }, 1.0, ({ ring, p, C }) => {
  const r = ring('bub_regen', 4, 0.7, 45); p('repair', r[1], 90); p('repairb', C, 0, true);
});
E('riftshield', 'Rift Shielder', 11, 300, 'support', sc(S.support, 1.4), { escort: true, w: 0.6, info: 'Mirror-plated shield bearer.' }, 1.05, ({ o, p, C }) => {
  const pr = o('bub_crystal', 62, 0.85); const r = o('bub_s', 180, 0.75); p('reflector', pr, 45); p('shield', C, 0, true); p('mirror', r, 180, true);
});
E('riftblinker', 'Rift Blinker', 11, 290, 'orbit', sc(S.orbit, 1.6), { w: 1, info: 'Blinks and lashes out with chain lightning.' }, 0.95, ({ o, f, p, C }) => {
  const w = o('bub_shock', 105, 0.62); p('chain', C, 0, true); p('blink', C, 180, true); p('fins', w, 120);
});
E('riftpopper', 'Rift Popper', 11, 345, 'kamikaze', sc(S.boom, 1.6), { w: 0.7, info: 'Unstable rift kamikaze.' }, 1.1, ({ ring, p, C }) => {
  ring('bub_spiked', 5, 0.45, 36); p('thruster', C, 180, true);
});
E('riftleech', 'Rift Leech', 11, 330, 'leech', sc(S.leech, 1.6), { w: 0.8, info: 'Siphoning rift leech.' }, 0.85, ({ o, p, C }) => {
  const bd = o('bub_s', 180, 0.68); p('jaw', C, 0, true); p('siphon', C, 70); p('tentacle', bd, 150); p('tentacle', bd, 180, true);
});
E('riftbouncer', 'Rift Bouncer', 11, 310, 'bounce', sc(S.bounce, 1.6), { w: 0.8, info: 'Armored ricochet ball from the rift.' }, 1.05, ({ ring, p, C }) => {
  ring('bub_armor', 4, 0.58, 45); p('spike', C, 0, true); p('spike', C, 90); p('spike', C, 180, true);
});
E('rifttitan', 'Rift Titan', 11, 315, 'kite', sc(S.heavy, 2.2), { want: 360, w: 0.4, info: 'Dreadnought with massive guns, swarms and drones.' }, 1.55, ({ o, f, p, C }) => {
  const fr = o('bub_armor', 58, 1.1); const bk = o('bub_plate', 125, 1.1);
  p('massive', fr, 5); p('swarm', C, 0, true); p('drones', bk, 115); p('overdrive', C, 180, true);
});

// =================================================================
// FINAL ARENA · PRIMORDIAL CORE — the Mothership's escorts (summoned)
// =================================================================
E('coreguard', 'Core Guard', 12, 352, 'chase', sc(S.chase, 2.2), { w: 0, info: 'Mothership escort: armored rammer.' }, 1.1, ({ o, p, C }) => {
  const sh = o('bub_armor', 80, 0.95); p('spike', C, 0, true); p('maw', C, 35); p('thruster', sh, 150);
});
E('corelancer', 'Core Lancer', 12, 0, 'kite', sc(S.kite, 1.8), { want: 560, w: 0, info: 'Mothership escort: needle sniper.' }, 0.95, ({ o, f, p, C }) => {
  const a = o('bub_s', 180, 0.62); p('lancer', C, 0, true); p('fins', a, 140);
});
E('coredrone', 'Core Drone', 12, 10, 'orbit', sc(S.orbit, 1.3), { w: 0, info: 'Mothership escort: twin-gun drone.' }, 0.85, ({ o, p, C }) => {
  const w = o('bub_s', 110, 0.55); p('twin', C, 0, true); p('fins', w, 120);
});
E('corebulwark', 'Core Bulwark', 12, 345, 'support', sc(S.support, 1.6), { escort: true, w: 0, info: 'Mothership escort: shield bearer.' }, 1.1, ({ o, p, C }) => {
  const pr = o('bub_plate', 65, 0.9); p('reflector', pr, 40); p('shield', C, 0, true);
});
E('corewasp', 'Core Wasp', 12, 355, 'orbit', sc(S.orbit, 1.4), { w: 0, info: 'Mothership escort: gatling circler.' }, 0.9, ({ o, f, p, C }) => {
  const w = o('bub_s', 105, 0.6); const t = f(w, 'bub_mini', 120, 0.45); p('gatling', C, 0, true); p('fins', t, 120);
});
E('coremender', 'Core Mender', 12, 140, 'support', sc(S.support, 1.4), { heals: true, escort: true, w: 0, info: 'Mothership escort: healer.' }, 1.0, ({ ring, p }) => {
  const r = ring('bub_regen', 4, 0.68, 0); p('repair', r[1], 90);
});
E('corespinner', 'Core Spinner', 12, 350, 'bounce', sc(S.bounce, 1.6), { w: 0, info: 'Mothership escort: spiked ricochet ball.' }, 1.0, ({ ring, p, C }) => {
  ring('bub_spiked', 4, 0.58, 0); p('spike', C, 45); p('spike', C, 135);
});
E('corebomber', 'Core Bomber', 12, 5, 'kite', sc(S.kite, 1.8), { want: 440, w: 0, info: 'Mothership escort: cluster bomber.' }, 1.1, ({ o, f, p, C }) => {
  const w = o('bub_m', 95, 0.85); const tip = f(w, 'bub_s', 110, 0.55); p('cluster', C, 0, true); p('fins', tip, 135);
});

// =================================================================
// derived data: what each enemy drops, fires and does
// =================================================================
const PART_SOURCES = {};
(() => {
  const TG = new Set(['lancer', 'rail', 'longgun', 'beam', 'widebeam']);
  for (const id of ENEMY_ORDER) {
    const T = ENEMY_TYPES[id], d = ENEMY_DESIGNS[id];
    const all = d.nodes.filter(n => n.id !== 'core').map(n => n.id);
    const ids = [...new Set(all)].filter(x => PARTS[x]);
    const has = x => ids.includes(x), count = x => all.filter(y => y === x).length;
    T.parts = T.noDrop ? [] : ids;
    T.guns = ids.filter(x => PARTS[x].gun);
    T.fx = {
      telegraph: T.guns.some(g => TG.has(g)), shield: has('shield'), jet: has('jet'), blink: has('blink'), nova: has('nova'),
      freeze: has('freeze'), gravity: has('gravity'), overdrive: has('overdrive'), toxin: has('toxin'), zap: has('zap'),
      minedrop: has('minedrop'), autoturret: has('autoturret'), pulse: has('pulse'), spike: has('spike') || has('bub_spiked'),
      sticky: has('sticky'), siphon: has('siphon'), regen: has('repair') || has('bub_regen'), repairb: has('repairb'),
      reflect: Math.min(0.4, 0.08 * count('reflector') + 0.04 * count('bub_crystal') + (has('guardorb') ? 0.12 : 0) + (has('mirror') ? 0.1 : 0)),
    };
    T.usesShield = T.fx.shield;
    if (!T.fire) {
      const slow = T.guns.reduce((m, g) => Math.max(m, PARTS[g].gun.delay || 0.6), 0.4);
      T.fire = clampN(slow * 2.6, 1.0, 3.6) * (T.behavior === 'turret' ? 1.1 : 1);
    }
    for (const pid of T.parts) {
      (PART_SOURCES[pid] = PART_SOURCES[pid] || []);
      if (!PART_SOURCES[pid].includes(T.name)) PART_SOURCES[pid].push(T.name);
    }
  }
  function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
})();

// weighted spawn pool for a map: this map's new tanks dominate, older ones linger
function mapPool(m) {
  const pool = {};
  for (const id of ENEMY_ORDER) {
    const T = ENEMY_TYPES[id];
    if (!T.w || T.from > m || T.from >= 12) continue;
    const age = m - T.from;
    let w = T.w * (age === 0 ? 3 : age === 1 ? 1.1 : age <= 3 ? 0.45 : 0.12);
    if (T.herb) w *= Math.max(0.4, 1 - 0.05 * m);
    pool[id] = w;
  }
  return pool;
}
