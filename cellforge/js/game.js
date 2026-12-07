'use strict';
/* =========================================================
   Bubble Armada — core engine
   Bubbles = health. Levels go up (portal / paying bubbles) and down (running out).
   Parts are discovered by popping tanks that carry them (Spore-style).
   ========================================================= */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let VW = 0, VH = 0, DPR = 1;

// ---------- utils ----------
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function pickWeighted(obj) {
  let tot = 0; for (const k in obj) tot += obj[k];
  let r = Math.random() * tot;
  for (const k in obj) { r -= obj[k]; if (r <= 0) return k; }
  return Object.keys(obj)[0];
}
function fmt(n) { n = Math.floor(n); return n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n.toLocaleString('en-US'); }
const dmgScale = t => 1.0 * (1 + 0.7 * (t - 1));     // enemy damage grows with tier (bubble capacity grows with level)

// ---------- state ----------
const G = {
  state: 'menu', mode: null, time: 0,
  cam: { x: 3000, y: 3000, zoom: 1 }, shake: 0,
  enemies: [], pB: [], eB: [], pickups: [], parts: [], texts: [], timers: [], mines: [], clouds: [], plants: [], zaps: [], wells: [], blockers: [], decoy: null, pmines: [], pturrets: [], clone: null, bombs: [], ebeams: [],
  player: null, boss: null, portal: null, W: WORLD, H: WORLD,
  def: MAP_DEFS[0], map: 0, tierBonus: 0, final: false,
  L: 1, B: 100, design: null, disc: {}, ability: 'shield', stats: null, pity: {},
  total: 0, kills: 0, playTime: 0, deaths: 0, levelDowns: 0, discCount: 0,
  trialLeft: 0, mapTime: 0, mapCollected: 0,
};
let UID = 0;
const input = { keys: {}, mx: 0, my: 0, left: false, right: false, tap: false, sx: 0, sy: 0 };

// ---------- tank / stats ----------
const levelCost = () => 100 * G.L;

function abilityStats(id, s) {
  const k = s.abilScale;
  switch (id) {
    case 'shield':     return { dur: 3, cd: 10 };
    case 'buster':     return { soak: 8, dur: 4, cd: 4 };
    case 'jet':        return { dmg: 30 * k + s.ram * 0.5, cd: 3 };
    case 'blink':      return { dist: 320, cd: 5 };
    case 'nova':       return { radius: 270, dmg: 60 * k, cd: 8 };
    case 'seekpod':    return { count: 5, dmg: 22 * k, cd: 6 };
    case 'barrage':    return { count: 20, dmg: 9 * k, cd: 7 };
    case 'bomb':       return { radius: 170, dmg: 90 * k, cd: 6 };
    case 'lance':      return { dur: 1.2, dps: 170 * k, range: 650, cd: 9 };
    case 'tidal':      return { radius: 380, dmg: 30 * k, cd: 7 };
    case 'freeze':     return { radius: 380, dur: 3, cd: 11 };
    case 'minefield':  return { count: 6, dmg: 50 * k, cd: 9 };
    case 'turretdrop': return { dur: 8, dmg: 10 * k, cd: 14 };
    case 'clone':      return { dur: 6, dmg: 12 * k, cd: 16 };
    case 'decoy':      return { dur: 4, cd: 12 };
    case 'gravity':    return { radius: 320, dur: 2.5, dps: 15 * k, cd: 10 };
    case 'overdrive':  return { dur: 4, cd: 14 };
    case 'mirror':     return { dur: 2, cd: 12 };
    case 'magburst':   return { cd: 10 };
    case 'repairb':    return { frac: 0.25, cd: 25 };
  }
  return { cd: 5 };
}
function abilityDesc(id, s) {
  s = s || G.stats;
  const a = abilityStats(id, s), r = Math.round;
  switch (id) {
    case 'shield':     return `${a.dur}s immunity · ${a.cd}s cooldown`;
    case 'buster':     return `Blocks ${a.soak} shots · ${a.cd}s cooldown`;
    case 'jet':        return `${r(a.dmg)} ram dmg · ${a.cd}s cooldown`;
    case 'blink':      return `${a.dist}px teleport · ${a.cd}s cooldown`;
    case 'nova':       return `${r(a.dmg)} dmg in ${a.radius}px · ${a.cd}s cooldown`;
    case 'seekpod':    return `${a.count} missiles × ${r(a.dmg)} dmg · ${a.cd}s cooldown`;
    case 'barrage':    return `${a.count} shots × ${r(a.dmg)} dmg · ${a.cd}s cooldown`;
    case 'bomb':       return `${r(a.dmg)} dmg blast · ${a.cd}s cooldown`;
    case 'lance':      return `${r(a.dps)} dmg/s for ${a.dur}s · ${a.cd}s cooldown`;
    case 'tidal':      return `${r(a.dmg)} dmg cone · ${a.cd}s cooldown`;
    case 'freeze':     return `${a.dur}s freeze · ${a.cd}s cooldown`;
    case 'minefield':  return `${a.count} mines × ${r(a.dmg)} dmg · ${a.cd}s cooldown`;
    case 'turretdrop': return `${a.dur}s turret · ${a.cd}s cooldown`;
    case 'clone':      return `${a.dur}s clone · ${a.cd}s cooldown`;
    case 'decoy':      return `${a.dur}s decoy · ${a.cd}s cooldown`;
    case 'gravity':    return `${a.dur}s vortex · ${r(a.dps)} dmg/s · ${a.cd}s cooldown`;
    case 'overdrive':  return `${a.dur}s of 2× fire rate · ${a.cd}s cooldown`;
    case 'mirror':     return `${a.dur}s reflection · ${a.cd}s cooldown`;
    case 'magburst':   return `Pull all bubbles · ${a.cd}s cooldown`;
    case 'repairb':    return `+25% bubbles · ${a.cd}s cooldown`;
  }
  return '';
}

function refreshStats() {
  G.stats = computeStats(G.L, G.design);
  if (G.state !== 'shop') G.B = Math.min(G.B, G.stats.cap);   // in the editor you may try classes freely
  if (!G.stats.abilities.includes(G.ability)) G.ability = G.stats.abilities[0] || null;
  const p = G.player;
  if (p) { const old = p.gunCd || {}; p.gunCd = {}; for (const g of G.stats.guns) p.gunCd[g.uid] = old[g.uid] || 0; }
}
function canLevelUp() { return G.L < MAX_LEVEL && G.B > levelCost(); }
function payLevelUp() {
  if (!canLevelUp()) { SFX.play('deny'); return false; }
  G.B -= levelCost();
  G.L++;
  refreshStats();
  SFX.play('buy');
  const p = G.player;
  if (p) ringFx(p.x, p.y, 50, G.stats.R, G.stats.R * 3, 0.6, 5);
  return true;
}
function cycleAbility() {
  const ids = G.stats.abilities;
  if (ids.length < 2) { UI.toast('Attach another ability part in Modify Tank to swap', 1800); return; }
  G.ability = ids[(ids.indexOf(G.ability) + 1) % ids.length];
  SFX.play('click');
}

function newRunState(diet) {
  G.L = 1;
  G.design = newDesign(diet);
  G.disc = { bub_s: 1, bub_m: 1, pea: 1, shield: 1, [diet]: 1 };
  G.ability = 'shield';
  G.stats = computeStats(G.L, G.design);
  G.B = 120;
  G.total = 0; G.kills = 0; G.playTime = 0; G.deaths = 0; G.levelDowns = 0; G.tierBonus = 0; G.mapsCleared = 0;
  G.hinted = false; G.affordHinted = false; G.discCount = 0; G.pity = {};
}

// ---------- run / map management ----------
function startStory(save, diet) {
  G.mode = 'story';
  if (save) {
    G.L = save.L; G.B = save.B; G.design = designFromSave(save.design); G.disc = save.disc; G.ability = save.ability;
    G.total = save.total; G.kills = save.kills; G.playTime = save.playTime; G.deaths = save.deaths || 0; G.levelDowns = save.levelDowns || 0;
    G.tierBonus = 0; G.hinted = true; G.affordHinted = true; G.discCount = 0; G.pity = {}; G.mapsCleared = save.map;
    G.stats = computeStats(G.L, G.design);
    loadMap(save.map);
  } else {
    newRunState(diet);
    loadMap(0);
  }
}
function startTrial(diet) {
  G.mode = 'trial';
  newRunState(diet);
  G.trialLeft = TRIAL_SECONDS;
  loadMap(0);
}

function loadMap(i) {
  G.map = i; G.final = i >= 12;
  G.def = G.final ? FINAL_DEF : MAP_DEFS[i];
  G.pool = mapPool(Math.min(i, 11));
  G.enemies = []; G.pB = []; G.eB = []; G.pickups = []; G.parts = []; G.texts = []; G.timers = []; G.mines = []; G.clouds = []; G.plants = []; G.zaps = []; G.wells = []; G.blockers = []; G.decoy = null; G.pmines = []; G.pturrets = []; G.clone = null; G.ebeams = [];
  G.portal = null; G.mapTime = 0; G.mapCollected = 0; G.spawnClock = 0; G.healClock = 0; G.won = false;
  if (G.final) {
    G.W = G.H = 2800;
    G.spawn = { x: 1400, y: 2400 };
    G.bossHome = { x: 1400, y: 1150 };
  } else {
    G.W = G.H = WORLD;
    const m = 700, C = [[m, m], [WORLD - m, m], [WORLD - m, WORLD - m], [m, WORLD - m]];
    const c = randi(0, 3), o = C[(c + 2) % 4];
    G.spawn = { x: C[c][0], y: C[c][1] };
    G.bossHome = {
      x: o[0] + (o[0] < WORLD / 2 ? 1 : -1) * rand(100, 450),
      y: o[1] + (o[1] < WORLD / 2 ? 1 : -1) * rand(100, 450),
    };
  }
  G.routeLen = dist(G.spawn.x, G.spawn.y, G.bossHome.x, G.bossHome.y);
  G.player = makePlayer(G.spawn.x, G.spawn.y);
  refreshStats();
  G.entryL = G.L;
  G.boss = makeBoss(i);
  if (!G.final) {
    const guards = 5 + Math.floor(i / 2);
    const fighters = Object.keys(G.pool).filter(k => !ENEMY_TYPES[k].herb && !ENEMY_TYPES[k].escort && k !== 'swarm' && k !== 'turret');
    for (let k = 0; k < guards; k++) {
      const a = rand(0, TAU), d = rand(280, 560);
      spawnEnemy(fighters[randi(0, fighters.length - 1)], G.bossHome.x + Math.cos(a) * d, G.bossHome.y + Math.sin(a) * d, { guard: true });
    }
    for (let k = 0; k < 14; k++) spawnPlant(true);
    for (let k = 0; k < 80; k++) spawnFood(true);
    for (let k = 0; k < 14; k++) spawnAmbient(true);
  } else {
    for (let k = 0; k < 8; k++) spawnPlant(true);
    for (let k = 0; k < 40; k++) spawnFood(true);
  }
  G.cam.x = G.player.x; G.cam.y = G.player.y; G.cam.zoom = targetZoom();
  G.state = 'play';
  UI.mapStart();
  if (G.mode === 'story') saveStory();   // checkpoint at map entry only
}

function enterPortal() {
  SFX.play('portal');
  G.mapsCleared = (G.mapsCleared || 0) + 1;
  const before = G.L;
  if (G.L < MAX_LEVEL) { G.L++; refreshStats(); }   // jumping to the next map grants a level
  G.portalLevel = G.L > before;
  if (G.mode === 'trial') {
    if (G.map < 11) loadMap(G.map + 1);
    else { G.tierBonus++; loadMap(11); }
    UI.toast(`Entered ${G.def.name}${G.tierBonus ? ' +' + G.tierBonus : ''} — Level ${before} → ${G.L}!`, 2800);
    return;
  }
  G.state = 'clear';
  UI.showClear();
}
function continueStory() { loadMap(G.map + 1); }

function endTrial() {
  G.state = 'over';
  let best = 0;
  try { best = +localStorage.getItem('bubblearmada_trial_best') || 0; } catch (e) { /* ignore */ }
  G.newBest = G.total > best;
  if (G.newBest) { best = G.total; try { localStorage.setItem('bubblearmada_trial_best', String(best)); } catch (e) { /* ignore */ } }
  G.best = best;
  SFX.play('win');
  UI.showOver();
}
function winGame() {
  G.state = 'victory';
  clearSave();
  SFX.play('win');
  UI.showVictory();
}

// ---------- save (story checkpoint = your tank as it was when you entered the map) ----------
const SAVE_KEY = 'bubblearmada_story_v3';
function saveStory() {
  if (G.mode !== 'story') return;
  const data = { map: G.map, L: G.L, B: Math.max(1, Math.round(G.B)), design: designToSave(G.design), disc: G.disc, ability: G.ability,
    total: G.total, kills: G.kills, playTime: G.playTime, deaths: G.deaths, levelDowns: G.levelDowns };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}
// discoveries are kept forever, even if you quit mid-map
function saveDiscoveries() {
  if (G.mode !== 'story') return;
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d) return;
    for (const k in G.disc) d.disc[k] = Math.max(d.disc[k] || 0, G.disc[k]);
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch (e) { /* ignore */ }
}
function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (d && d.design && Array.isArray(d.design.nodes) && typeof d.map === 'number' && d.disc) return d;
  } catch (e) { /* ignore */ }
  return null;
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }

// ---------- entity factories ----------
function makePlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, aim: 0, heading: -Math.PI / 2, gunCd: [],
    cd: Object.fromEntries(ABILITY_IDS.map(id => [id, 0])),
    shieldT: 0, dashT: 0, dashDir: 0, dashId: 0, invulnT: 2, hurtT: 0, recoil: 0,
    alive: true, respawnT: 0, toxClock: 0, zapClock: 0, odT: 0, drones: [], beams: [], body: [],
    orbs: [], flareCd: 4, pulseCd: 3, mineCd: 1.2, turCd: {}, lanceT: 0, mirrorT: 0, slowT: 0,
  };
}

function tierAt(x, y) {
  const base = (G.final ? 13 : G.map + 1) + G.tierBonus;
  const prog = clamp(1 - dist(x, y, G.bossHome.x, G.bossHome.y) / G.routeLen, 0, 1);
  return base + 0.7 * prog;
}
const ELITE_EXTRAS = ['spike', 'bub_armor', 'thruster', 'tentacle', 'fins', 'magnet', 'repair', 'twin', 'rapid', 'heavy', 'spread3', 'lancer', 'toxin', 'zap', 'reflector', 'mortar'];
function spawnEnemy(type, x, y, opts = {}) {
  const T = ENEMY_TYPES[type];
  const tier = opts.tier || tierAt(x, y);
  const hpMul = 1 + 0.45 * (tier - 1) + 0.015 * (tier - 1) * (tier - 1);
  const parts = T.parts.slice();
  const elite = !opts.minion && !opts.noElite && G.map >= 1 && !T.group && !T.noDrop && Math.random() < 0.1;
  if (elite) {
    const extra = ELITE_EXTRAS.filter(p => !(G.map < 4 && (p === 'toxin' || p === 'zap')));
    parts.push(extra[randi(0, extra.length - 1)]);
  }
  const em = elite ? 1.6 : 1;
  const e = {
    id: ++UID, type, T, x, y, vx: 0, vy: 0, tier,
    r: T.r * (1 + 0.015 * (tier - 1)) * (elite ? 1.15 : 1),
    hp: T.hp * hpMul * em, maxHp: T.hp * hpMul * em,
    dmg: T.dmg * dmgScale(tier),
    speed: T.speed * (1 + 0.02 * (tier - 1)),
    drop: Math.max(1, Math.round(T.drop * tier * 1.25 * (elite ? 1.8 : 1))),
    parts, elite,
    fireCd: rand(0.6, (T.fire || 1) + 0.6), state: 'roam', st: 0, cd2: rand(1, 3),
    wander: rand(0, TAU), aggro: false, touchCd: 0, flash: 0, hurtT: 0, shieldT: 0, shieldCd: 0, stunT: 0,
    face: rand(0, TAU), strafe: Math.random() < 0.5 ? 1 : -1, seed: Math.random() * 100,
    guard: !!opts.guard, minion: !!opts.minion, owner: opts.owner || 0, home: opts.guard ? { x, y } : null, dashHit: -1,
    protectedT: 0, reflect: T.fx ? T.fx.reflect : 0,
  };
  if (T.behavior === 'bounce') { const a = rand(0, TAU); e.vx = Math.cos(a) * e.speed; e.vy = Math.sin(a) * e.speed; }
  G.enemies.push(e);
  return e;
}

function ringPoint(minD, maxD) {
  const p = G.player;
  for (let k = 0; k < 12; k++) {
    const a = rand(0, TAU), d = rand(minD, maxD);
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (x > 80 && y > 80 && x < G.W - 80 && y < G.H - 80) return { x, y };
  }
  return null;
}

function spawnAmbient(initial) {
  const pt = ringPoint(initial ? 650 : 1150, 1850);
  if (!pt) return;
  if (!initial && dist(pt.x, pt.y, G.bossHome.x, G.bossHome.y) < 550) return;
  const type = pickWeighted(G.pool);
  const T = ENEMY_TYPES[type];
  const jit = s => rand(-s, s);
  if (T.group) {
    const n = randi(T.group[0], T.group[1]);
    for (let i = 0; i < n; i++) spawnEnemy(type, pt.x + jit(70), pt.y + jit(70));
  } else if (T.herd) {
    const n = randi(T.herd[0], T.herd[1]);
    for (let i = 0; i < n; i++) spawnEnemy(type, pt.x + jit(90), pt.y + jit(90));
    if (Math.random() < 0.5) spawnPlantAt(pt.x + jit(60), pt.y + jit(60));
  } else if (T.escort) {
    spawnEnemy(type, pt.x, pt.y);
    const fighters = Object.keys(G.pool).filter(k => !ENEMY_TYPES[k].herb && !ENEMY_TYPES[k].escort && k !== 'turret' && k !== 'swarm');
    const n = randi(2, 3);
    for (let i = 0; i < n; i++) spawnEnemy(fighters[randi(0, fighters.length - 1)], pt.x + jit(110), pt.y + jit(110));
  } else spawnEnemy(type, pt.x, pt.y);
}

function spawnFood(initial) {
  const pt = ringPoint(initial ? 120 : 1000, 1800);
  if (!pt) return;
  const tier = Math.floor(tierAt(pt.x, pt.y));
  const big = Math.random() < 0.08;
  G.pickups.push({ x: pt.x, y: pt.y, vx: 0, vy: 0, v: tier * (big ? 6 : 1), r: big ? 11 : rand(5, 7.5), kind: 'plant', food: true, life: Infinity, t: rand(0, 10) });
}
function spawnPlantAt(x, y) {
  if (x < 100 || y < 100 || x > G.W - 100 || y > G.H - 100) return;
  const tier = Math.floor(tierAt(x, y));
  G.plants.push({ x, y, r: rand(24, 34), amount: 10, max: 10, tier, seed: Math.random() * 100, grazeCd: 0 });
}
function spawnPlant(initial) {
  const pt = ringPoint(initial ? 300 : 1200, 2000);
  if (pt) spawnPlantAt(pt.x, pt.y);
}
function nearestPlant(x, y, maxD) {
  let best = null, bd = maxD;
  for (const pl of G.plants) {
    if (pl.amount < 1) continue;
    const d = dist(x, y, pl.x, pl.y);
    if (d < bd) { bd = d; best = pl; }
  }
  return best;
}

function dropBubbles(x, y, total, tier, kind = 'tank', maxPieces = 8) {
  const pieces = clamp(Math.round(total / (tier * 3)), 1, maxPieces);
  const each = Math.floor(total / pieces);
  let rem = total - each * pieces;
  for (let i = 0; i < pieces; i++) {
    const v = each + (rem > 0 ? 1 : 0); if (rem > 0) rem--;
    const a = rand(0, TAU), sp = rand(60, 260);
    G.pickups.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, v, kind,
      r: clamp(4 + Math.log2(v / Math.max(1, tier) + 1) * 2.4, 5, 16), life: 30, t: 0 });
  }
}
function dropCapsule(x, y, id) {
  const a = rand(0, TAU);
  G.pickups.push({ x, y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, v: 0, kind: 'part', part: id, r: 15, life: 45, t: 0 });
}

function makeBoss(i) {
  const final = i >= 12;
  const D = final ? FINAL_BOSS : BOSSES[i];
  const tier = (final ? 13 : i + 1) + G.tierBonus;
  const hp = final ? 42000 : Math.round(900 * (1 + 0.75 * (tier - 1)) * (1 + 0.05 * (tier - 1)));
  return {
    x: G.bossHome.x, y: G.bossHome.y, vx: 0, vy: 0,
    r: final ? 190 : 70 + 4 * Math.min(i, 11) + 3 * G.tierBonus,
    hp, maxHp: hp, tier, D, name: D.name + (G.tierBonus && !final ? ' +' + G.tierBonus : ''), hue: D.hue,
    atkCd: 2.2, engaged: false, alive: true, flash: 0, spin: 0, wind: 0, chargeT: 0, cdir: 0,
    touchCd: 0, bdmg: 9 * dmgScale(tier) * 0.85, cdmg: 22 * dmgScale(tier) * 0.85,
    phase: 1, checkpoint: hp, final, lastAtk: '', dashHit: -1,
  };
}

// ---------- timers ----------
function after(delay, fn) { G.timers.push({ t: G.time + delay, fn }); }
function runTimers() {
  if (!G.timers.length) return;
  const due = [];
  G.timers = G.timers.filter(tm => { if (tm.t <= G.time) { due.push(tm); return false; } return true; });
  for (const tm of due) tm.fn();
}

// ---------- particles ----------
function burst(x, y, hue, n, speed, size, light = 70) {
  for (let i = 0; i < n; i++) {
    if (G.parts.length > 700) break;
    const a = rand(0, TAU), sp = rand(speed * 0.3, speed);
    G.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.35, 0.8), max: 0.8, r: rand(size * 0.4, size), hue, light, kind: 'dot' });
  }
}
function ringFx(x, y, hue, r0, r1, life = 0.45, width = 3) {
  G.parts.push({ x, y, vx: 0, vy: 0, life, max: life, r: r0, r1, hue, light: 75, kind: 'ring', width });
}
function floatText(x, y, txt, color, size = 16) {
  if (G.texts.length > 40) G.texts.shift();
  G.texts.push({ x, y, txt, color, life: 1.4, size });
}

// ---------- combat helpers ----------
function hurtPlayer(amount, quiet) {
  const p = G.player;
  if (!p.alive || G.won) return;
  if (p.shieldT > 0) { if (!quiet) SFX.play('shieldHit'); return; }
  if (p.invulnT > 0) return;
  G.B -= amount;
  if (!quiet) {
    p.hurtT = 0.18;
    G.shake = Math.min(14, G.shake + 3 + Math.min(10, amount / G.stats.cap * 60));
    SFX.play('hurt');
    burst(p.x, p.y, 192, Math.min(8, 2 + Math.round(amount / G.stats.cap * 40)), 160, 4);
  }
  if (G.B <= 0) bubblesDepleted();
}
const damagePlayer = hurtPlayer;   // alias

// you can shrink at most 2 levels below the level you entered this map with
function levelFloor() { return Math.max(1, (G.entryL || 1) - 2); }

function bubblesDepleted() {
  const p = G.player;
  for (const e of G.enemies) if (e.attached) { e.attached = false; e.stunT = 1; e.vx = rand(-200, 200); e.vy = rand(-200, 200); }
  if (G.L > levelFloor()) {
    G.L--; G.levelDowns++;
    refreshStats();
    G.B = Math.round(G.stats.cap * 0.5);
    p.invulnT = 2.2;
    G.shake = 18;
    burst(p.x, p.y, 192, 40, 380, 8);
    ringFx(p.x, p.y, 0, G.stats.r, G.stats.r * 4, 0.7, 6);
    SFX.play('death');
    UI.toast(`Out of bubbles! Shrunk to Level ${G.L}.`, 2600);
    UI.flashLevel(-1);
    return;
  }
  playerPop();
}

function playerPop() {
  const p = G.player;
  p.alive = false; p.respawnT = 3; G.deaths++; G.B = 0;
  burst(p.x, p.y, 192, 50, 420, 9);
  ringFx(p.x, p.y, 192, G.stats.r, G.stats.r * 5, 0.8, 6);
  G.shake = 20;
  SFX.play('death');
  UI.showDeath();
}
function respawn() {
  const p = G.player;
  Object.assign(p, makePlayer(G.spawn.x, G.spawn.y));
  refreshStats();
  G.B = Math.round(G.stats.cap * 0.6);
  G.eB = []; G.mines = []; G.timers = []; G.clouds = G.clouds.filter(c => c.team === 'p');
  G.enemies = G.enemies.filter(e => e.guard || dist(e.x, e.y, G.spawn.x, G.spawn.y) > 950);
  const b = G.boss;
  if (b && b.alive) {
    b.hp = b.final ? Math.max(b.hp, b.checkpoint - 1) : b.maxHp;
    b.engaged = false; b.wind = 0; b.chargeT = 0;
    if (!b.final) { b.x = G.bossHome.x; b.y = G.bossHome.y; }
    if (b.final) G.enemies = G.enemies.filter(e => !e.minion);
    UI.bossGone();
  }
  G.cam.x = p.x; G.cam.y = p.y;
  UI.hideDeath();
}

function damageEnemy(e, amt) {
  if (e.dead) return;
  if (e.shieldT > 0) { e.flash = 0.04; return; }
  if (e.protectedT > 0) amt *= 0.4;
  e.hp -= amt; e.flash = 0.08; e.aggro = true; e.hurtT = 2.5;
  if (G.stats && G.stats.siphon && G.player && G.player.alive) G.B = Math.min(G.stats.cap, G.B + amt * G.stats.siphon);
  if (e.T.usesShield && e.shieldCd <= 0 && e.hp < e.maxHp * 0.7) { e.shieldT = 2.2; e.shieldCd = 9; }
  if (e.hp <= 0) killEnemy(e);
}

function tryDiscovery(e) {
  const cands = [...new Set(e.parts)].filter(id => !G.disc[id] && !G.pickups.some(k => k.kind === 'part' && k.part === id));
  if (!cands.length) return;
  const id = cands[randi(0, cands.length - 1)];
  G.pity[id] = (G.pity[id] || 0) + 1;
  if (e.elite || Math.random() < 0.4 || G.pity[id] >= 3) { G.pity[id] = 0; dropCapsule(e.x, e.y, id); }
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true; G.kills++;
  e.attached = false;
  dropBubbles(e.x, e.y, e.drop, Math.max(1, Math.floor(e.tier)), 'tank');
  tryDiscovery(e);
  burst(e.x, e.y, e.T.hue, 10 + Math.round(e.r * 0.4), 220, e.r * 0.35);
  ringFx(e.x, e.y, e.T.hue, e.r * 0.6, e.r * 2.2);
  SFX.play('pop');
  if (e.T.split) {
    for (let k = 0; k < 2; k++) {
      const c = spawnEnemy(e.T.split, e.x + rand(-12, 12), e.y + rand(-12, 12), { tier: e.tier, minion: e.minion, noElite: true });
      c.aggro = true; c.vx = rand(-200, 200); c.vy = rand(-200, 200);
    }
  }
}
function damageBoss(b, amt) {
  if (!b.alive) return;
  b.hp -= amt; b.flash = 0.06;
  if (G.stats && G.stats.siphon && G.player && G.player.alive) G.B = Math.min(G.stats.cap, G.B + amt * G.stats.siphon);
  if (!b.engaged) { b.engaged = true; UI.bossEngaged(b); }
  if (b.hp <= 0) killBoss(b);
}
function killBoss(b) {
  b.alive = false; G.kills++;
  G.eB = []; G.mines = []; G.timers = [];
  G.shake = 22;
  for (let k = 0; k < 4; k++) burst(b.x + rand(-b.r, b.r) * 0.5, b.y + rand(-b.r, b.r) * 0.5, b.hue, 40, 520, 10);
  ringFx(b.x, b.y, b.hue, b.r, b.r * 4, 0.9, 8);
  ringFx(b.x, b.y, 50, b.r * 0.5, b.r * 3, 0.7, 5);
  SFX.play('bosspop');
  UI.bossGone();
  if (b.final) {
    G.won = true;
    for (const e of G.enemies) if (!e.dead) killEnemy(e);
    after(3, winGame);
    UI.toast('THE MOTHERSHIP HAS BEEN POPPED!', 3000);
    return;
  }
  const total = Math.round(350 * b.tier + 150);
  dropBubbles(b.x, b.y, Math.round(total / 2), b.tier, 'tank', 16);
  dropBubbles(b.x, b.y, Math.round(total / 2), b.tier, 'plant', 16);
  if (!G.disc[b.D.drop]) dropCapsule(b.x, b.y, b.D.drop);
  G.portal = { x: clamp(b.x, 150, G.W - 150), y: clamp(b.y, 150, G.H - 150), r: 64, t: 0 };
  const where = G.mode === 'story' && G.map === 11 ? 'Leave the Rift through the portal…' : 'Jump through its portal to reach the next map and level up!';
  UI.toast(`${b.name} popped! ${where}`, 3600);
}

function shootEnemy(x, y, a, spd, dmg, r = 7, hue = 12, opts) {
  const b = { x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r, dmg, life: 4, hue };
  if (opts) Object.assign(b, opts);
  G.eB.push(b);
  return b;
}

// ---------- player ----------
function gunAngles(n) { const step = n > 1 ? Math.min(0.42, 1.6 / (n - 1)) : 0; return i => (i - (n - 1) / 2) * step; }

function updatePlayer(dt) {
  const p = G.player, s = G.stats;
  if (!p.alive) {
    p.respawnT -= dt;
    if (p.respawnT <= 0) respawn();
    return;
  }
  p.recoil = Math.max(0, p.recoil - dt * 8);
  for (const k in p.cd) p.cd[k] = Math.max(0, p.cd[k] - dt);
  p.shieldT = Math.max(0, p.shieldT - dt);
  p.dashT = Math.max(0, p.dashT - dt);
  p.invulnT = Math.max(0, p.invulnT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);

  const K = input.keys;
  let ix = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
  let iy = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0);
  const il = Math.hypot(ix, iy); if (il > 0) { ix /= il; iy /= il; }
  else {   // touch stick: small dead zone, full speed from ~70% deflection
    const sl = Math.hypot(input.sx, input.sy);
    if (sl > 0.15) { const k = Math.min(1, sl / 0.7) / sl; ix = input.sx * k; iy = input.sy * k; }
  }
  p.inX = ix; p.inY = iy;

  let leeches = 0; for (const e of G.enemies) if (e.attached) leeches++;
  const slow = Math.max(0.45, 1 - 0.12 * leeches) * (p.slowT > 0 ? 0.6 : 1);
  let dvx, dvy, maxChange;
  if (p.dashT > 0) {
    dvx = Math.cos(p.dashDir) * s.speed * 3.6 - p.vx; dvy = Math.sin(p.dashDir) * s.speed * 3.6 - p.vy; maxChange = 1e9;
  } else {
    const od = p.odT > 0 ? 1.3 : 1;
    dvx = ix * s.speed * slow * od - p.vx; dvy = iy * s.speed * slow * od - p.vy; maxChange = s.accel * dt;
  }
  const dl = Math.hypot(dvx, dvy);
  if (dl > maxChange) { dvx *= maxChange / dl; dvy *= maxChange / dl; }
  p.vx += dvx; p.vy += dvy;
  p.x += p.vx * dt; p.y += p.vy * dt;
  const r = s.r;
  if (p.x < r) { p.x = r; p.vx = Math.max(0, p.vx); }
  if (p.y < r) { p.y = r; p.vy = Math.max(0, p.vy); }
  if (p.x > G.W - r) { p.x = G.W - r; p.vx = Math.min(0, p.vx); }
  if (p.y > G.H - r) { p.y = G.H - r; p.vy = Math.min(0, p.vy); }

  const wx = G.cam.x + (input.mx - VW / 2) / G.cam.zoom;
  const wy = G.cam.y + (input.my - VH / 2) / G.cam.zoom;
  p.aim = Math.atan2(wy - p.y, wx - p.x);
  const sp = Math.hypot(p.vx, p.vy);
  if (G.design.faceMouse) p.heading += angDiff(p.heading, p.aim) * Math.min(1, dt * 7);   // tank turns toward the mouse
  else if (sp > 20) p.heading += angDiff(p.heading, Math.atan2(p.vy, p.vx)) * Math.min(1, dt * 6);

  // slow natural regrowth (+ Repair Bubbles) while under half full
  if (G.B < s.cap * 0.5) G.B = Math.min(s.cap * 0.5, G.B + (s.regen + s.cap * 0.004) * dt);

  // toxin vent trail
  if (s.toxin > 0 && sp > 40) {
    p.toxClock -= dt;
    if (p.toxClock <= 0) {
      p.toxClock = 0.16;
      const a = p.heading + Math.PI;
      G.clouds.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, r: 26 + r * 0.4, life: 1.8, max: 1.8, dps: s.toxin, team: 'p' });
    }
  }
  // zap coil
  if (s.zap > 0) {
    p.zapClock -= dt;
    if (p.zapClock <= 0) {
      p.zapClock = 0.2;
      const tg = G.enemies.filter(e => !e.dead && dist(e.x, e.y, p.x, p.y) < s.zapR + e.r)
        .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y)).slice(0, 3);
      for (const e of tg) { G.zaps.push({ x1: p.x, y1: p.y, x2: e.x, y2: e.y, life: 0.12 }); damageEnemy(e, s.zap * 0.2); }
      const b = G.boss;
      if (tg.length < 3 && b && b.alive && dist(b.x, b.y, p.x, p.y) < s.zapR + b.r) { G.zaps.push({ x1: p.x, y1: p.y, x2: b.x, y2: b.y, life: 0.12 }); damageBoss(b, s.zap * 0.2); }
      if (tg.length) SFX.play('zap');
    }
  }
  // mouths and feeding tentacles in world space
  {
    const ch = Math.cos(p.heading), sh = Math.sin(p.heading);
    const W = o => ({ x: p.x + o.mx * ch - o.my * sh, y: p.y + o.mx * sh + o.my * ch, a: p.heading + o.f });
    p.mouths = s.mouths.map(m => Object.assign(W(m), { uid: m.uid, plant: m.plant, meat: m.meat, bite: m.bite, cone: m.cone }));
    p.feelW = s.feelers.map(f => Object.assign(W(f), { uid: f.uid, reach: f.reach }));
  }
  // grazing kelp: nose a plant-eating mouth into a bloom
  for (const m of p.mouths) {
    if (!m.plant) continue;
    for (const pl of G.plants) {
      if (pl.amount < 1 || dist(pl.x, pl.y, m.x, m.y) > pl.r + m.bite + 26) continue;
      pl.grazeCd -= dt;
      if (pl.grazeCd <= 0) {
        pl.grazeCd = 0.12; pl.amount -= 1;
        const a = Math.atan2(m.y - pl.y, m.x - pl.x) + rand(-0.4, 0.4);
        G.pickups.push({ x: pl.x + Math.cos(a) * pl.r * 0.5, y: pl.y + Math.sin(a) * pl.r * 0.5, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, v: 2 * pl.tier, kind: 'plant', r: 7, life: 20, t: 0.2 });
      }
    }
  }

  // world positions of every powered body bubble (for hit tests)
  {
    const geo = geometry(G.design), on = s.info.on, ch = Math.cos(p.heading), sh = Math.sin(p.heading);
    p.body = [];
    for (const b of geo.bubbles) if (on.has(b.n.uid)) p.body.push({ x: p.x + (b.x * ch - b.y * sh) * U, y: p.y + (b.x * sh + b.y * ch) * U, r: b.r * U });
  }
  p.odT = Math.max(0, p.odT - dt);
  const rate = p.odT > 0 ? 2 : 1;
  // guns: every gun is a turret firing from where you attached it
  const firing = input.left || input.tap || input.keys.KeyF;
  let fired = false, lanced = false;
  p.beams = [];
  for (const g of s.guns) {
    const { x: ox, y: oy, a: ma } = gunMountWorld(g);
    if (g.beam) {
      if (firing) fireBeam(g, ox, oy, ma, dt * rate);
      continue;
    }
    p.gunCd[g.uid] = (p.gunCd[g.uid] || 0) - dt * rate;
    if (firing && p.gunCd[g.uid] <= 0) {
      p.gunCd[g.uid] = g.delay;
      fireGun(g, ox, oy, ma);
      fired = true; if (g.lance || g.id === 'massive') lanced = true;
    }
    if (p.gunCd[g.uid] < -0.1) p.gunCd[g.uid] = -0.1;
  }
  if (fired) { input.tap = false; p.recoil = 1; SFX.play(lanced ? 'lancer' : 'shoot'); }
  if (!s.guns.length) input.tap = false;
  // drones orbit and shoot the nearest enemy
  const nd = s.drones;
  while (p.drones.length < nd) p.drones.push({ x: p.x, y: p.y, aim: 0, cd: rand(0, 0.4) });
  p.drones.length = nd;
  p.drones.forEach((dr, i) => {
    const a = G.time * 1.3 + i * TAU / Math.max(1, nd);
    dr.x = p.x + Math.cos(a) * (s.R + 26); dr.y = p.y + Math.sin(a) * (s.R + 26);
    dr.cd -= dt * rate;
    const tg = nearestTarget(dr.x, dr.y, 450);
    if (tg) {
      dr.aim = Math.atan2(tg.y - dr.y, tg.x - dr.x);
      if (dr.cd <= 0) { dr.cd = 0.45; G.pB.push({ x: dr.x, y: dr.y, vx: Math.cos(dr.aim) * 650, vy: Math.sin(dr.aim) * 650, r: 3.5, dmg: 6, life: 0.7, pierce: 0, hits: null }); }
    }
  });
  updateSpecials(dt, rate);
}

function updateSpecials(dt, rate) {
  const p = G.player, s = G.stats;
  // guard orbs
  while (p.orbs.length < s.guardorbs) p.orbs.push({ cd: 0, x: p.x, y: p.y });
  p.orbs.length = s.guardorbs;
  p.orbs.forEach((o, i) => { o.cd -= dt; const a = G.time * 2.2 + i * TAU / p.orbs.length; o.x = p.x + Math.cos(a) * (s.R + 20); o.y = p.y + Math.sin(a) * (s.R + 20); });
  // flare tube: wipe homing shots
  if (s.flare) {
    p.flareCd -= dt;
    if (p.flareCd <= 0 && G.eB.some(b => b.homing && dist(b.x, b.y, p.x, p.y) < 340)) {
      p.flareCd = 4 / s.flare;
      for (const b of G.eB) if (b.homing && dist(b.x, b.y, p.x, p.y) < 340) { b.dead = true; burst(b.x, b.y, 40, 6, 160, 4); }
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; burst(p.x + Math.cos(a) * 60, p.y + Math.sin(a) * 60, 40, 3, 120, 4); }
      SFX.play('missile');
    }
  }
  // pulse emitter
  if (s.pulse) {
    p.pulseCd -= dt;
    if (p.pulseCd <= 0) {
      p.pulseCd = 3;
      const R = s.R + 95, dmg = 15 * s.pulse;
      for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, p.x, p.y) < R + e.r) { damageEnemy(e, dmg); const a = Math.atan2(e.y - p.y, e.x - p.x); e.vx += Math.cos(a) * 320; e.vy += Math.sin(a) * 320; }
      if (G.boss && G.boss.alive && dist(G.boss.x, G.boss.y, p.x, p.y) < R + G.boss.r) damageBoss(G.boss, dmg);
      ringFx(p.x, p.y, 200, s.R, R, 0.35, 4);
    }
  }
  // mine dropper
  if (s.minedrop && Math.hypot(p.vx, p.vy) > 40) {
    p.mineCd -= dt;
    if (p.mineCd <= 0) { p.mineCd = 1.2 / s.minedrop; const a = p.heading + Math.PI; G.pmines.push({ x: p.x + Math.cos(a) * s.R, y: p.y + Math.sin(a) * s.R, t: 8, arm: 0.6, dmg: 40, splash: 65 }); }
  }
  // auto turrets
  if (s.turrets.length) {
    const ch = Math.cos(p.heading), sh = Math.sin(p.heading);
    for (const tu of s.turrets) {
      p.turCd[tu.uid] = (p.turCd[tu.uid] || 0) - dt * rate;
      const x = p.x + tu.mx * ch - tu.my * sh, y = p.y + tu.mx * sh + tu.my * ch;
      const tg = nearestTarget(x, y, 520);
      tu.aim = tg ? Math.atan2(tg.y - y, tg.x - x) : p.aim;
      if (tg && p.turCd[tu.uid] <= 0) { p.turCd[tu.uid] = 0.6; G.pB.push({ x, y, vx: Math.cos(tu.aim) * 640, vy: Math.sin(tu.aim) * 640, r: 4, dmg: 8, life: 0.8, pierce: 0, hits: null }); }
    }
  }
  // laser lance (secondary)
  if (p.lanceT > 0) {
    p.lanceT -= dt;
    const A = abilityStats('lance', s);
    fireBeam({ dps: A.dps, range: A.range, width: 18 }, p.x + Math.cos(p.aim) * s.R, p.y + Math.sin(p.aim) * s.R, p.aim, dt);
  }
  p.mirrorT = Math.max(0, p.mirrorT - dt);
  p.slowT = Math.max(0, (p.slowT || 0) - dt);
}

function gunMountWorld(g) {
  const p = G.player, ch = Math.cos(p.heading), sh = Math.sin(p.heading);
  const mx = p.x + g.mx * ch - g.my * sh, my = p.y + g.mx * sh + g.my * ch;
  // a gun fires along the angle you set it to, unless you told it to track the mouse
  const a = g.aimMouse ? Math.atan2(G.cam.y + (input.my - VH / 2) / G.cam.zoom - my, G.cam.x + (input.mx - VW / 2) / G.cam.zoom - mx) : p.heading + (g.f || 0);
  const muz = gunMuzzle(g.id) * U * (g.sc || 1);
  return { x: mx + Math.cos(a) * muz, y: my + Math.sin(a) * muz, a };
}

function fireGun(g, x, y, a) {
  if (g.chain) { fireChain(g, x, y, a); return; }
  emitShots(g, x, y, a);
  for (let b = 1; b < (g.burst || 1); b++) after(b * g.gap, () => { if (G.player.alive) { const m = gunMountWorld(g); emitShots(g, m.x, m.y, m.a); } });
}

function emitShots(g, x, y, a) {
  const p = G.player;
  const n = g.pellets || 1, par = g.par || 1;
  for (let q = 0; q < par; q++) {
    const off = (q - (par - 1) / 2) * 7, ox = Math.cos(a + Math.PI / 2) * off, oy = Math.sin(a + Math.PI / 2) * off;
    for (let k = 0; k < n; k++) {
      const dir = a + (n > 1 ? (k - (n - 1) / 2) * g.spread : 0) + rand(-(g.jitter || 0.02), g.jitter || 0.02);
      const spd = g.speed * (n > 1 ? rand(0.92, 1.08) : 1);
      const carry = g.mine || g.vortex ? 0.1 : 0.3;
      G.pB.push({ x: x + ox, y: y + oy, vx: Math.cos(dir) * spd + p.vx * carry, vy: Math.sin(dir) * spd + p.vy * carry,
        r: g.br, dmg: g.dmg, life: g.life, maxLife: g.life, pierce: g.pierce || 0, hits: null, lance: !!g.lance, gid: g.id,
        mortar: !!g.mortar, splash: g.splash || 0, cluster: g.cluster || 0, flak: g.flak || 0, missile: !!g.homing, age: 0, target: null,
        bounce: g.bounce || 0, wave: g.wave || 0, boomerang: !!g.boomerang, slow: g.slow || 0, acid: g.acid || 0, knock: g.knock || 0,
        vortex: !!g.vortex, pull: g.pull || 0, vr: g.radius || 0, mine: !!g.mine, big: g.dmg >= 30 });
    }
  }
}

function fireChain(g, x, y, a) {
  const hits = [];
  const cands = G.enemies.filter(e => !e.dead).map(e => ({ e, x: e.x, y: e.y, r: e.r }));
  if (G.boss && G.boss.alive) cands.push({ e: G.boss, boss: true, x: G.boss.x, y: G.boss.y, r: G.boss.r });
  let best = null, bd = g.range;
  for (const c of cands) {
    const d = dist(x, y, c.x, c.y) - c.r;
    if (d < bd && Math.abs(angDiff(a, Math.atan2(c.y - y, c.x - x))) < 0.55) { bd = d; best = c; }
  }
  let px = x, py = y;
  if (!best) { G.zaps.push({ x1: x, y1: y, x2: x + Math.cos(a) * g.range * 0.6, y2: y + Math.sin(a) * g.range * 0.6, life: 0.1 }); return; }
  for (let i = 0; i < g.chain && best; i++) {
    hits.push(best);
    G.zaps.push({ x1: px, y1: py, x2: best.x, y2: best.y, life: 0.14 });
    if (best.boss) damageBoss(best.e, g.dmg); else damageEnemy(best.e, g.dmg);
    px = best.x; py = best.y;
    let nb = null, nd = g.jump;
    for (const c of cands) { if (hits.includes(c) || c.e.dead) continue; const d = dist(px, py, c.x, c.y); if (d < nd) { nd = d; nb = c; } }
    best = nb;
  }
  SFX.play('zap');
}

function fireBeam(g, x, y, a, dt) {
  const ex = x + Math.cos(a) * g.range, ey = y + Math.sin(a) * g.range;
  let endD = g.range;
  const hitOn = (tx, ty, tr) => {      // distance along the beam if it touches this circle
    const vx = tx - x, vy = ty - y, along = vx * Math.cos(a) + vy * Math.sin(a);
    if (along < 0 || along > g.range) return -1;
    const perp = Math.abs(-vx * Math.sin(a) + vy * Math.cos(a));
    return perp < tr + (g.width || 6) ? along : -1;
  };
  for (const e of G.enemies) { if (e.dead) continue; const d = hitOn(e.x, e.y, e.r); if (d >= 0) damageEnemy(e, g.dps * dt); }
  const b = G.boss;
  if (b && b.alive) { const d = hitOn(b.x, b.y, b.r); if (d >= 0) { damageBoss(b, g.dps * dt); endD = Math.min(endD, Math.max(0, d - b.r * 0.6)); } }
  G.player.beams.push({ x1: x, y1: y, x2: x + Math.cos(a) * endD, y2: y + Math.sin(a) * endD, w: g.width || 6 });
  if (Math.random() < dt * 8) SFX.play('zap');
}

function detachLeeches(force) {
  const p = G.player;
  for (const e of G.enemies) if (e.attached) {
    e.attached = false; e.stunT = 1.2;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    e.vx = Math.cos(a) * force; e.vy = Math.sin(a) * force;
  }
}

function useAbility() {
  const p = G.player, s = G.stats;
  if (!p || !p.alive || G.state !== 'play') return;
  const id = G.ability;
  if (!id || !s.C[id]) return;
  if (p.cd[id] > 0) { SFX.play('deny'); return; }
  const A = abilityStats(id, s);
  switch (id) {
    case 'shield':
      p.shieldT = A.dur; SFX.play('shield');
      ringFx(p.x, p.y, 190, s.R, s.R + 40, 0.35, 4);
      detachLeeches(300);
      break;
    case 'buster': {
      const a = p.aim;
      G.blockers.push({ x: p.x + Math.cos(a) * (s.R + 30), y: p.y + Math.sin(a) * (s.R + 30), vx: Math.cos(a) * 160 + p.vx * 0.5, vy: Math.sin(a) * 160 + p.vy * 0.5, r: 30, hp: A.soak, t: A.dur });
      SFX.play('shield');
      break;
    }
    case 'seekpod':
      for (let i = 0; i < A.count; i++) {
        const a = p.aim + Math.PI + (i - (A.count - 1) / 2) * 0.45 + rand(-0.1, 0.1);
        G.pB.push({ x: p.x + Math.cos(a) * s.R, y: p.y + Math.sin(a) * s.R, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260,
          r: 6, dmg: A.dmg, life: 3.2, pierce: 0, hits: null, missile: true, target: null, age: 0 });
      }
      SFX.play('missile');
      break;
    case 'jet': {
      const moving = Math.hypot(p.inX || 0, p.inY || 0) > 0.1;
      p.dashDir = moving ? Math.atan2(p.inY, p.inX) : p.aim;
      p.dashT = 0.26; p.dashId++; p.invulnT = Math.max(p.invulnT, 0.36);
      p.dashDmg = A.dmg;
      detachLeeches(420);
      SFX.play('dash');
      burst(p.x, p.y, 190, 14, 200, 6);
      break;
    }
    case 'nova': {
      const R = A.radius;
      detachLeeches(500);
      for (const e of G.enemies) {
        if (e.dead) continue;
        if (dist(p.x, p.y, e.x, e.y) < R + e.r) {
          damageEnemy(e, A.dmg);
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          e.vx += Math.cos(a) * 500; e.vy += Math.sin(a) * 500;
        }
      }
      const b = G.boss;
      if (b && b.alive && dist(p.x, p.y, b.x, b.y) < R + b.r) damageBoss(b, A.dmg);
      G.eB = G.eB.filter(eb => dist(eb.x, eb.y, p.x, p.y) > R);
      G.clouds = G.clouds.filter(c => c.team === 'p' || dist(c.x, c.y, p.x, p.y) > R);
      ringFx(p.x, p.y, 190, s.R, R, 0.45, 8);
      ringFx(p.x, p.y, 50, s.R, R * 0.8, 0.35, 4);
      G.shake = Math.min(16, G.shake + 7);
      SFX.play('nova');
      break;
    }
    case 'decoy':
      G.decoy = { x: p.x - Math.cos(p.heading) * s.R, y: p.y - Math.sin(p.heading) * s.R, t: A.dur, max: A.dur, r: s.R * 0.8 };
      SFX.play('shield');
      break;
    case 'gravity': {
      const wx = G.cam.x + (input.mx - VW / 2) / G.cam.zoom, wy = G.cam.y + (input.my - VH / 2) / G.cam.zoom;
      const d = Math.min(420, dist(p.x, p.y, wx, wy)), a = Math.atan2(wy - p.y, wx - p.x);
      G.wells.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, t: A.dur, max: A.dur, R: A.radius, dps: A.dps });
      SFX.play('nova');
      break;
    }
    case 'overdrive':
      p.odT = A.dur; SFX.play('afford');
      ringFx(p.x, p.y, 0, s.R, s.R * 2, 0.4, 4);
      break;
    case 'blink': {
      const w = mouseWorld(), d = Math.min(A.dist, dist(p.x, p.y, w.x, w.y)), a = Math.atan2(w.y - p.y, w.x - p.x);
      ringFx(p.x, p.y, 280, s.R, s.R * 0.2, 0.3, 4);
      p.x = clamp(p.x + Math.cos(a) * d, s.r, G.W - s.r); p.y = clamp(p.y + Math.sin(a) * d, s.r, G.H - s.r);
      p.invulnT = Math.max(p.invulnT, 0.3); detachLeeches(250);
      ringFx(p.x, p.y, 280, s.R * 0.2, s.R * 1.6, 0.35, 4); SFX.play('dash');
      break;
    }
    case 'barrage':
      for (let i = 0; i < A.count; i++) after(i * 0.05, () => {
        if (!G.player.alive) return;
        const a = G.player.aim + rand(-0.12, 0.12);
        G.pB.push({ x: p.x + Math.cos(a) * s.R, y: p.y + Math.sin(a) * s.R, vx: Math.cos(a) * 720, vy: Math.sin(a) * 720, r: 5, dmg: A.dmg, life: 0.8, pierce: 0, hits: null });
        SFX.play('shoot');
      });
      break;
    case 'bomb': {
      const w = mouseWorld(), d = Math.min(700, dist(p.x, p.y, w.x, w.y)), a = Math.atan2(w.y - p.y, w.x - p.x);
      G.pB.push({ x: p.x, y: p.y, vx: Math.cos(a) * 650, vy: Math.sin(a) * 650, r: 11, dmg: A.dmg, life: d / 650, maxLife: d / 650, pierce: 0, hits: null, bomb: true, splash: A.radius, age: 0 });
      SFX.play('missile');
      break;
    }
    case 'lance': p.lanceT = A.dur; SFX.play('lancer'); break;
    case 'tidal': {
      for (const e of G.enemies) {
        if (e.dead) continue;
        const d = dist(p.x, p.y, e.x, e.y), a = Math.atan2(e.y - p.y, e.x - p.x);
        if (d < A.radius && Math.abs(angDiff(p.aim, a)) < 0.8) { damageEnemy(e, A.dmg); e.vx += Math.cos(a) * 750; e.vy += Math.sin(a) * 750; e.stunT = 0.6; }
      }
      G.eB = G.eB.filter(b => !(dist(b.x, b.y, p.x, p.y) < A.radius && Math.abs(angDiff(p.aim, Math.atan2(b.y - p.y, b.x - p.x))) < 0.8));
      for (let i = -3; i <= 3; i++) { const a = p.aim + i * 0.25; burst(p.x + Math.cos(a) * 140, p.y + Math.sin(a) * 140, 195, 4, 420, 6); }
      SFX.play('dash');
      break;
    }
    case 'freeze':
      for (const e of G.enemies) if (!e.dead && dist(p.x, p.y, e.x, e.y) < A.radius + e.r) { e.slowT = A.dur; e.frozenT = A.dur; }
      for (const b of G.eB) if (dist(p.x, p.y, b.x, b.y) < A.radius && !b.chilled) { b.vx *= 0.35; b.vy *= 0.35; b.chilled = true; }
      ringFx(p.x, p.y, 190, s.R, A.radius, 0.5, 6); SFX.play('shield');
      break;
    case 'minefield':
      for (let i = 0; i < A.count; i++) { const a = i * TAU / A.count; G.pmines.push({ x: p.x + Math.cos(a) * (s.R + 70), y: p.y + Math.sin(a) * (s.R + 70), t: 12, arm: 0.5, dmg: A.dmg, splash: 75 }); }
      SFX.play('click');
      break;
    case 'turretdrop':
      G.pturrets.push({ x: p.x + Math.cos(p.aim) * (s.R + 30), y: p.y + Math.sin(p.aim) * (s.R + 30), t: A.dur, max: A.dur, cd: 0, aim: p.aim, dmg: A.dmg });
      SFX.play('buy');
      break;
    case 'clone':
      G.clone = { x: p.x, y: p.y, t: A.dur, max: A.dur, cd: 0, aim: p.aim, dmg: A.dmg, heading: p.heading };
      SFX.play('shield');
      break;
    case 'mirror': p.mirrorT = A.dur; SFX.play('shield'); ringFx(p.x, p.y, 300, s.R, s.R + 30, 0.4, 5); break;
    case 'magburst':
      for (const k of G.pickups) if (canEat(k) && dist(k.x, k.y, p.x, p.y) < 1600) k.mag = true;
      ringFx(p.x, p.y, 48, s.R, 600, 0.5, 4); SFX.play('afford');
      break;
    case 'repairb':
      G.B = Math.min(s.cap, G.B + s.cap * A.frac);
      ringFx(p.x, p.y, 130, s.R, s.R * 2.5, 0.5, 5); burst(p.x, p.y, 130, 16, 200, 5); SFX.play('heal');
      break;
  }
  p.cd[id] = A.cd;
}
function mouseWorld() { return { x: G.cam.x + (input.mx - VW / 2) / G.cam.zoom, y: G.cam.y + (input.my - VH / 2) / G.cam.zoom }; }

function updateAbilityFx(dt) {
  const d = G.decoy;
  if (d) { d.t -= dt; if (d.t <= 0) G.decoy = null; }
  for (const w of G.wells) {
    w.t -= dt;
    for (const e of G.enemies) {
      if (e.dead || e.attached) continue;
      const dd = dist(e.x, e.y, w.x, w.y);
      if (dd < w.R) {
        const a = Math.atan2(w.y - e.y, w.x - e.x), f = 520 * (1 - dd / w.R) + 80;
        e.vx += Math.cos(a) * f * dt * 4; e.vy += Math.sin(a) * f * dt * 4;
        damageEnemy(e, w.dps * dt);
      }
    }
    for (const k of G.pickups) {
      const dd = dist(k.x, k.y, w.x, w.y);
      if (dd < w.R) { const a = Math.atan2(G.player.y - k.y, G.player.x - k.x); k.vx += Math.cos(a) * 900 * dt; k.vy += Math.sin(a) * 900 * dt; }
    }
  }
  G.wells = G.wells.filter(w => w.t > 0);
  for (const bl of G.blockers) {
    bl.t -= dt; bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.vx *= Math.pow(0.3, dt); bl.vy *= Math.pow(0.3, dt);
    for (const eb of G.eB) {
      if (eb.dead || bl.hp <= 0) continue;
      if (dist(eb.x, eb.y, bl.x, bl.y) < bl.r + eb.r) { eb.dead = true; bl.hp--; burst(eb.x, eb.y, 215, 4, 120, 3); SFX.play('shieldHit'); }
    }
  }
  G.blockers = G.blockers.filter(bl => bl.t > 0 && bl.hp > 0);
  // player mines
  for (const m of G.pmines) {
    m.t -= dt; m.arm -= dt;
    if (m.arm > 0) continue;
    let boom = m.t <= 0;
    for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, m.x, m.y) < e.r + 34) { boom = true; break; }
    if (G.boss && G.boss.alive && dist(G.boss.x, G.boss.y, m.x, m.y) < G.boss.r + 34) boom = true;
    if (boom) { m.t = -1; splashAt(m.x, m.y, m.splash, m.dmg); }
  }
  G.pmines = G.pmines.filter(m => m.t > 0);
  if (G.pmines.length > 40) G.pmines.splice(0, G.pmines.length - 40);
  // dropped turrets
  for (const tu of G.pturrets) {
    tu.t -= dt; tu.cd -= dt;
    const tg = nearestTarget(tu.x, tu.y, 560);
    if (tg) { tu.aim = Math.atan2(tg.y - tu.y, tg.x - tu.x); if (tu.cd <= 0) { tu.cd = 0.3; G.pB.push({ x: tu.x + Math.cos(tu.aim) * 18, y: tu.y + Math.sin(tu.aim) * 18, vx: Math.cos(tu.aim) * 680, vy: Math.sin(tu.aim) * 680, r: 4.5, dmg: tu.dmg, life: 0.85, pierce: 0, hits: null }); SFX.play('shoot'); } }
  }
  G.pturrets = G.pturrets.filter(tu => tu.t > 0);
  // mirror clone: flies beside you and fights
  const cl = G.clone, p = G.player;
  if (cl) {
    cl.t -= dt; cl.cd -= dt;
    const side = p.heading + Math.PI / 2, gx = p.x + Math.cos(side) * (G.stats.R * 2.4 + 30), gy = p.y + Math.sin(side) * (G.stats.R * 2.4 + 30);
    cl.x = lerp(cl.x, gx, Math.min(1, dt * 5)); cl.y = lerp(cl.y, gy, Math.min(1, dt * 5)); cl.heading = p.heading;
    const tg = nearestTarget(cl.x, cl.y, 600);
    cl.aim = tg ? Math.atan2(tg.y - cl.y, tg.x - cl.x) : p.aim;
    if (tg && cl.cd <= 0) { cl.cd = 0.22; G.pB.push({ x: cl.x, y: cl.y, vx: Math.cos(cl.aim) * 700, vy: Math.sin(cl.aim) * 700, r: 5, dmg: cl.dmg, life: 0.85, pierce: 0, hits: null }); }
    if (cl.t <= 0) { burst(cl.x, cl.y, 192, 16, 220, 5); G.clone = null; }
  }
}

// ---------- enemies ----------
function nearestAlly(e, maxD) {
  let best = null, bd = maxD;
  for (const o of G.enemies) {
    if (o === e || o.dead || o.T.escort || o.T.herb) continue;
    const d = dist(e.x, e.y, o.x, o.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// how each gun behaves when an ENEMY fires it (fixed facing; aims by turning the whole tank)
const ENEMY_GUN = {
  pea:      { n: 1, dm: 1 },
  twin:     { par: 2, dm: 0.8 },
  triple:   { par: 3, dm: 0.7 },
  burst:    { burst: 3, gap: 0.1, dm: 0.8 },
  rapid:    { burst: 4, gap: 0.08, dm: 0.45, r: 5 },
  gatling:  { burst: 6, gap: 0.06, dm: 0.35, r: 5 },
  heavy:    { dm: 2.2, r: 10, sm: 0.8 },
  massive:  { dm: 3.5, r: 14, sm: 0.7 },
  colossus: { dm: 6, r: 20, sm: 0.6 },
  spread3:  { fan: 3, spread: 0.2, dm: 0.8 },
  spread5:  { fan: 5, spread: 0.17, dm: 0.7 },
  spread7:  { fan: 7, spread: 0.15, dm: 0.6 },
  shotgun:  { fan: 8, spread: 0.1, dm: 0.55, life: 0.9 },
  lancer:   { lance: true, dm: 2.4, sp: 950 },
  rail:     { lance: true, dm: 3.5, sp: 1300 },
  longgun:  { lance: true, dm: 3, sp: 1100, r: 8 },
  beam:     { beam: true, dps: 2.2, w: 6, range: 330 },
  widebeam: { beam: true, dps: 3.5, w: 14, range: 360 },
  chain:    { chain: true, dm: 1.4, range: 330 },
  mortar:   { lob: 8, dm: 1, r: 9 },
  cluster:  { lob: 12, dm: 0.9, r: 10 },
  flak:     { flak: 8, dm: 0.7, r: 7 },
  seeker:   { homing: 2, dm: 1.3 },
  swarm:    { homing: 4, dm: 0.8 },
  ricochet: { bounce: 3, dm: 1 },
  wave:     { wave: 30, dm: 0.9 },
  boomer:   { boomer: true, dm: 1.1, r: 8 },
  frost:    { slowP: 2, dm: 0.8 },
  acid:     { acid: true, dm: 0.5, burst: 3, gap: 0.08 },
  vortex:   { vortex: true, dm: 0.5, r: 12 },
  minelaunch:{ mine: true, dm: 1.2 },
};
const TELEGRAPH_GUNS = new Set(['lancer', 'rail', 'longgun', 'beam', 'widebeam']);

function enemyGunMounts(e) {
  const ed = enemyDesign(e.type, e.parts), geo = geometry(ed), ek = e.r * 1.3 / geo.R;
  const out = [];
  for (const at of geo.atts) if (PARTS[at.n.id].gun) out.push({ id: at.n.id, lx: at.x * ek, ly: at.y * ek, a: at.a, muz: gunMuzzle(at.n.id) * ek * 1.3 });
  return out;
}

function fireVolley(e, faceA) {
  const p = G.player;
  if (!e.mounts) e.mounts = enemyGunMounts(e);
  const cf = Math.cos(faceA), sf = Math.sin(faceA);
  for (const m of e.mounts) {
    const a = faceA + m.a;
    const x = e.x + m.lx * cf - m.ly * sf + Math.cos(a) * m.muz, y = e.y + m.lx * sf + m.ly * cf + Math.sin(a) * m.muz;
    const gd = ENEMY_GUN[m.id] || ENEMY_GUN.pea;
    const shots = gd.burst || 1;
    for (let k = 0; k < shots; k++) {
      const go = () => { if (!e.dead) enemyGunShot(e, gd, m.id, x, y, a); };
      if (k === 0) go(); else after(k * gd.gap, go);
    }
  }
  SFX.play('eshoot');
}

function enemyGunShot(e, gd, id, x, y, a) {
  const p = G.player, hue = e.T.hue, D = e.dmg * gd.dm, sp = (gd.sp || (300 + e.tier * 6)) * (gd.sm || 1), r = gd.r || 6.5;
  if (gd.beam) { G.ebeams.push({ x1: x, y1: y, x2: x + Math.cos(a) * gd.range, y2: y + Math.sin(a) * gd.range, warn: 0, t: 0.6, dps: e.dmg * gd.dps, w: gd.w, hue }); return; }
  if (gd.chain) {
    if (dist(x, y, p.x, p.y) < gd.range && p.alive) { hurtPlayer(D); G.zaps.push({ x1: x, y1: y, x2: p.x, y2: p.y, life: 0.15 }); SFX.play('zap'); }
    return;
  }
  if (gd.mine) { G.mines.push({ x, y, t: 1.8, max: 1.8, dmg: D, n: 6, hue, spd: 200 + e.tier * 4, small: true }); return; }
  if (gd.lob) {
    const tx = p.x + rand(-40, 40), ty = p.y + rand(-40, 40), d = dist(x, y, tx, ty), la = Math.atan2(ty - y, tx - x);
    shootEnemy(x, y, la, 340, D, r, hue, { life: Math.min(1.6, d / 340), lob: gd.lob });
    return;
  }
  if (gd.homing) {
    for (let k = 0; k < gd.homing; k++) { const ha = a + (k - (gd.homing - 1) / 2) * 0.9; shootEnemy(x, y, ha, 180 + e.tier * 3, D, 9, 285, { homing: true, turn: 1.7, life: 5, shootable: true }); }
    return;
  }
  if (gd.vortex) { shootEnemy(x, y, a, 120, D, r, 265, { life: 3.5, vortexE: true, shootable: true }); return; }
  const fan = gd.fan || 1, par = gd.par || 1;
  for (let q = 0; q < par; q++) {
    const off = (q - (par - 1) / 2) * 7;
    for (let k = 0; k < fan; k++) {
      const fa = a + (fan > 1 ? (k - (fan - 1) / 2) * gd.spread : 0) + rand(-0.03, 0.03);
      shootEnemy(x + Math.cos(a + Math.PI / 2) * off, y + Math.sin(a + Math.PI / 2) * off, fa, sp, D, r, gd.slowP ? 190 : gd.acid ? 95 : hue, {
        life: gd.life || (gd.flak ? 0.55 : gd.acid ? 0.7 : 4), lance: !!gd.lance, flak: gd.flak || 0, bounceE: gd.bounce || 0, waveE: gd.wave || 0, boomer: !!gd.boomer, slowP: gd.slowP || 0, acidE: !!gd.acid, age: 0, ox: x, oy: y });
    }
  }
}

function updateEnemies(dt) {
  const p = G.player, alive = p.alive && !G.won, s = G.stats;
  const E = G.enemies;
  for (const e of E) e.protectedT = Math.max(0, e.protectedT - dt);
  for (const sup of E) {
    if (sup.dead || sup.T.behavior !== 'support') continue;
    for (const o of E) {
      if (o === sup || o.dead || dist(o.x, o.y, sup.x, sup.y) > 230) continue;
      if (sup.T.heals) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.07 * dt);
      else o.protectedT = 0.3;
    }
  }
  const frame = Math.floor(G.time * 60);
  for (const e of E) {
    if (e.dead) continue;
    const T = e.T, fx = T.fx;
    if (e.slowT > 0) e.slowT -= dt;
    if (e.frozenT > 0) e.frozenT -= dt;
    const slowF = e.slowT > 0 ? 0.45 : 1;
    e.flash -= dt; e.touchCd -= dt; e.fireCd -= dt * slowF; e.hurtT -= dt; e.cd2 -= dt; e.cd3 = (e.cd3 || rand(2, 5)) - dt;
    e.shieldT = Math.max(0, e.shieldT - dt); e.shieldCd -= dt;
    if (e.stunT > 0) e.stunT -= dt;
    const tgt = G.decoy && dist(G.decoy.x, G.decoy.y, e.x, e.y) < 900 ? G.decoy : (G.clone && dist(G.clone.x, G.clone.y, e.x, e.y) < dist(p.x, p.y, e.x, e.y) ? G.clone : p);
    const dx = tgt.x - e.x, dy = tgt.y - e.y, dd = Math.hypot(dx, dy) || 1;
    const toP = Math.atan2(dy, dx);
    const pdd = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (alive && T.aggroR > 0 && dd < (e.aggro ? 950 : T.aggroR)) e.aggro = true;
    else if (!alive || dd > 1150) e.aggro = false;
    if (e.minion && alive) e.aggro = true;

    let tx = 0, ty = 0, spd = e.speed, steer = 3;
    const wanderStep = (slowF2 = 0.45) => {
      e.wander += rand(-1.5, 1.5) * dt;
      tx = Math.cos(e.wander); ty = Math.sin(e.wander);
      spd = e.speed * slowF2;
      if (e.home && dist(e.x, e.y, e.home.x, e.home.y) > 320) {
        const a = Math.atan2(e.home.y - e.y, e.home.x - e.x); tx = Math.cos(a); ty = Math.sin(a); e.wander = a;
      }
      const m = 200;
      if (e.x < m || e.x > G.W - m || e.y < m || e.y > G.H - m) {
        const a = Math.atan2(G.H / 2 - e.y, G.W / 2 - e.x); tx = Math.cos(a); ty = Math.sin(a); e.wander = a;
      }
    };
    const keepAt = (want, band, orbitF) => {
      const radial = dd > want + band ? 1 : dd < want - band ? -1 : 0;
      const px = -dy / dd * e.strafe, py = dx / dd * e.strafe;
      tx = dx / dd * radial + px * orbitF; ty = dy / dd * radial + py * orbitF;
      if (Math.random() < dt * 0.3) e.strafe *= -1;
    };

    if (e.stunT > 0 || e.frozenT > 0) { spd = 0; steer = 1.5; }
    else if (e.attached) { steer = 0; }
    else switch (T.behavior) {
      case 'graze': {
        const threatened = alive && ((T.skittish && dd < 380) || (e.hurtT > 0 && dd < 560));
        if (T.defend && e.hurtT > 0 && alive && dd < 700) { tx = dx / dd; ty = dy / dd; spd = e.speed * 2.2; }
        else if (threatened) { tx = -dx / dd; ty = -dy / dd; spd = e.speed * (T.skittish ? 1 : 1.7); }
        else {
          if (!e.plant || e.plant.amount < 1 || (frame + e.id) % 90 === 0) e.plant = nearestPlant(e.x, e.y, 650);
          if (e.plant) {
            const pd = dist(e.x, e.y, e.plant.x, e.plant.y) || 1;
            if (pd > e.plant.r + e.r + 6) { tx = (e.plant.x - e.x) / pd; ty = (e.plant.y - e.y) / pd; spd = e.speed * 0.5; }
            else { spd = 0; e.plant.amount = Math.max(0, e.plant.amount - dt * 0.25); }
          } else wanderStep();
        }
        break;
      }
      case 'chase':
        if (e.aggro) {
          tx = dx / dd; ty = dy / dd;
          if (T.guns.length && dd < 160) { tx = -tx * 0.3; ty = -ty * 0.3; }
        } else wanderStep();
        break;
      case 'kite':
        if (e.aggro) keepAt(T.want || 360, 60, 0.7); else wanderStep();
        break;
      case 'orbit':
        if (e.aggro) {
          const R = T.want || 270, ang = Math.atan2(e.y - tgt.y, e.x - tgt.x) + e.strafe * 0.9;
          const gx = tgt.x + Math.cos(ang) * R, gy = tgt.y + Math.sin(ang) * R;
          const gdd = dist(gx, gy, e.x, e.y) || 1;
          tx = (gx - e.x) / gdd; ty = (gy - e.y) / gdd;
        } else wanderStep();
        break;
      case 'charger':
        if (e.state === 'wind') {
          e.st -= dt; spd = 0; e.face = toP;
          if (e.st <= 0) { e.state = 'dash'; e.st = 0.55; e.cdir = toP; }
        } else if (e.state === 'dash') {
          e.st -= dt;
          e.vx = Math.cos(e.cdir) * e.speed * 4.6 * slowF; e.vy = Math.sin(e.cdir) * e.speed * 4.6 * slowF; steer = 0;
          if (e.st <= 0) { e.state = 'rest'; e.st = 0.9; }
        } else if (e.state === 'rest') {
          e.st -= dt; spd = e.speed * 0.3; tx = dx / dd; ty = dy / dd;
          if (e.st <= 0) e.state = 'roam';
        } else if (e.aggro) {
          tx = dx / dd; ty = dy / dd;
          if (dd < 380) { e.state = 'wind'; e.st = 0.65; }
        } else wanderStep();
        break;
      case 'turret':
        spd = 0;
        if (T.spin) e.face += dt * 0.6;
        else if (e.aggro) e.face += angDiff(e.face, toP) * Math.min(1, dt * 1.6);
        break;
      case 'kamikaze':
        if (e.state === 'fuse') {
          e.st -= dt; spd = e.speed * 0.25; tx = dx / dd; ty = dy / dd;
          if (e.st <= 0) {
            const R = 120 + e.r;
            if (alive && pdd < R + s.r) hurtPlayer(e.dmg);
            ringFx(e.x, e.y, 20, e.r, R, 0.4, 6); burst(e.x, e.y, 20, 18, 300, 6);
            G.shake = Math.min(16, G.shake + 6); SFX.play('nova');
            e.hp = 0; killEnemy(e);
          }
        } else if (e.aggro) {
          tx = dx / dd; ty = dy / dd;
          if (dd < 115 + e.r + s.r * 0.5) { e.state = 'fuse'; e.st = 0.6; SFX.play('charge'); }
        } else wanderStep();
        break;
      case 'leech':
        if (e.aggro && alive) {
          tx = dx / dd; ty = dy / dd;
          if (pdd < e.r + s.r + 2 && p.shieldT <= 0 && p.dashT <= 0 && p.invulnT <= 0) {
            e.attached = true; e.attachA = Math.atan2(e.y - p.y, e.x - p.x) - p.heading;
            SFX.play('hurt');
          }
        } else wanderStep();
        break;
      case 'bounce': {
        steer = 0;
        const v = Math.hypot(e.vx, e.vy) || 1;
        if (v < e.speed * 0.9) { e.vx = e.vx / v * e.speed; e.vy = e.vy / v * e.speed; }
        if (e.x <= e.r + 2 || e.x >= G.W - e.r - 2) e.vx *= -1;
        if (e.y <= e.r + 2 || e.y >= G.H - e.r - 2) e.vy *= -1;
        if (e.cd2 <= 0) { e.cd2 = rand(2.5, 4.5); if (alive && dd < 700 && Math.random() < 0.6) { e.vx = dx / dd * e.speed; e.vy = dy / dd * e.speed; } }
        break;
      }
      case 'support': {
        const ally = nearestAlly(e, 900);
        if (alive && dd < 320) { tx = -dx / dd; ty = -dy / dd; }
        else if (ally) { const ad = dist(e.x, e.y, ally.x, ally.y) || 1; if (ad > 110) { tx = (ally.x - e.x) / ad; ty = (ally.y - e.y) / ad; } else spd = 0; }
        else wanderStep();
        break;
      }
      case 'carrier':
        if (e.aggro) {
          keepAt(T.want || 520, 80, 0.3);
          if (e.cd2 <= 0) {
            e.cd2 = 5;
            let kids = 0; for (const o of E) if (o.owner === e.id && !o.dead) kids++;
            for (let k = 0; k < Math.min(2, 6 - kids); k++) {
              const a = rand(0, TAU);
              const c = spawnEnemy(T.spawn || 'swarm', e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, { tier: e.tier, owner: e.id, noElite: true });
              c.aggro = true; c.vx = Math.cos(a) * 250; c.vy = Math.sin(a) * 250;
            }
          }
        } else wanderStep(0.3);
        break;
    }

    // ---- weapons: fire the guns this tank actually carries ----
    if (T.guns.length && !e.attached && e.stunT <= 0 && !(e.frozenT > 0)) {
      if (e.state === 'aim') {
        e.st -= dt; spd = 0;
        e.aimA += angDiff(e.aimA, toP) * Math.min(1, dt * 2.5);
        e.face = e.aimA;
        if (e.st <= 0) { e.state = 'roam'; fireVolley(e, e.aimA); }
      } else if (e.aggro && alive && e.fireCd <= 0 && e.state !== 'wind' && e.state !== 'dash' && e.state !== 'fuse') {
        const range = fx.telegraph ? 900 : T.behavior === 'chase' ? 520 : 700;
        const facing = T.spin || Math.abs(angDiff(e.face, toP)) < 0.5;
        if (dd < range && facing) {
          const od = fx.overdrive && e.hp < e.maxHp * 0.5 ? 0.5 : 1;
          e.fireCd = T.fire * rand(0.85, 1.15) * od;
          if (fx.telegraph) { e.state = 'aim'; e.st = 0.8; e.aimA = toP; }
          else fireVolley(e, e.face);
        }
      }
    }
    // ---- part abilities ----
    if (e.aggro && alive && !e.attached) {
      if (fx.toxin && e.cd2 <= 0 && Math.hypot(e.vx, e.vy) > 15 && T.behavior !== 'carrier') { e.cd2 = 0.3; G.clouds.push({ x: e.x, y: e.y, r: 28 + e.r * 0.5, life: 2.4, max: 2.4, dps: e.dmg * 0.8, team: 'e' }); }
      if (fx.zap) { e.zapping = pdd < e.r + s.r + 80; if (e.zapping) hurtPlayer(e.dmg * 0.9 * dt, true); }
      if (fx.nova && e.cd3 <= 0 && pdd < 200) {
        e.cd3 = 3.5; const R = 180;
        after(0.7, () => { if (e.dead) return; if (G.player.alive && dist(G.player.x, G.player.y, e.x, e.y) < R + G.stats.r) hurtPlayer(e.dmg * 1.4); ringFx(e.x, e.y, T.hue, e.r, R, 0.4, 7); SFX.play('nova'); });
        e.chargeFx = 0.7; SFX.play('charge');
      }
      if (fx.blink && e.cd3 <= 0 && pdd < 700) {
        e.cd3 = 6; const a = rand(0, TAU);
        ringFx(e.x, e.y, 280, e.r, e.r * 0.2, 0.3, 3);
        e.x = clamp(p.x + Math.cos(a) * 260, e.r, G.W - e.r); e.y = clamp(p.y + Math.sin(a) * 260, e.r, G.H - e.r);
        ringFx(e.x, e.y, 280, e.r * 0.2, e.r * 1.6, 0.35, 3);
      }
      if (fx.freeze && e.cd3 <= 0 && pdd < 280) { e.cd3 = 5; p.slowT = Math.max(p.slowT, 2); ringFx(e.x, e.y, 190, e.r, 280, 0.4, 4); }
      if (fx.gravity && pdd < 420 && pdd > e.r + s.r) { const a = Math.atan2(e.y - p.y, e.x - p.x); p.vx += Math.cos(a) * 160 * dt; p.vy += Math.sin(a) * 160 * dt; }
      if (fx.jet && T.behavior !== 'charger' && e.cd3 <= 0 && dd < 450) { e.cd3 = 4; e.vx = dx / dd * e.speed * 3.5; e.vy = dy / dd * e.speed * 3.5; burst(e.x, e.y, T.hue, 6, 120, 4); }
      if (fx.minedrop && e.cd2 <= 0) { e.cd2 = 2.4; G.mines.push({ x: e.x, y: e.y, t: 1.8, max: 1.8, dmg: e.dmg, n: 5, hue: T.hue, spd: 200 + e.tier * 4, small: true }); }
      if (fx.autoturret && (e.cd4 = (e.cd4 || 1) - dt) <= 0) { e.cd4 = 1.3; const a = Math.atan2(p.y - e.y, p.x - e.x); shootEnemy(e.x, e.y, a, 300 + e.tier * 5, e.dmg * 0.6, 5, T.hue); }
      if (fx.pulse && (e.cd5 = (e.cd5 || 2) - dt) <= 0) { e.cd5 = 3; if (pdd < e.r + 110) hurtPlayer(e.dmg * 0.8); ringFx(e.x, e.y, T.hue, e.r, e.r + 110, 0.35, 3); }
    }
    if (fx.regen && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.025 * dt);
    if (fx.repairb && !e.repaired && e.hp < e.maxHp * 0.4) { e.repaired = true; e.hp += e.maxHp * 0.35; burst(e.x, e.y, 130, 12, 160, 4); }
    if (e.chargeFx > 0) e.chargeFx -= dt;

    if (e.attached) {
      if (!alive) e.attached = false;
      else {
        const a = p.heading + e.attachA;
        e.x = p.x + Math.cos(a) * (s.r + e.r * 0.55); e.y = p.y + Math.sin(a) * (s.r + e.r * 0.55);
        e.vx = p.vx; e.vy = p.vy; e.face = a + Math.PI;
        hurtPlayer(e.dmg * dt, true);
        if (Math.random() < dt * 6) G.parts.push({ x: e.x, y: e.y, vx: rand(-30, 30), vy: rand(-30, 30), life: 0.4, max: 0.4, r: 3, hue: 192, light: 75, kind: 'dot' });
        continue;
      }
    }
    if (steer) {
      const k = Math.min(1, steer * dt);
      spd *= slowF;
      e.vx += (tx * spd - e.vx) * k; e.vy += (ty * spd - e.vy) * k;
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
    e.x = clamp(e.x, e.r, G.W - e.r); e.y = clamp(e.y, e.r, G.H - e.r);
    if (T.behavior !== 'turret' && e.state !== 'wind' && e.state !== 'aim') {
      const vs = Math.hypot(e.vx, e.vy);
      const want = e.aggro && T.behavior !== 'support' && T.behavior !== 'graze' ? toP : (vs > 5 ? Math.atan2(e.vy, e.vx) : e.face);
      e.face += angDiff(e.face, want) * Math.min(1, dt * 6);
    }

    // contact with player
    if (alive && T.behavior !== 'leech') {
      const rr = e.r + s.r;
      if (pdd < rr) {
        const nx = (p.x - e.x) / pdd, ny = (p.y - e.y) / pdd, ov = rr - pdd;
        const pm = s.r * s.r, em = e.r * e.r, pShare = em / (pm + em);
        p.x += nx * ov * pShare; p.y += ny * ov * pShare;
        e.x -= nx * ov * (1 - pShare); e.y -= ny * ov * (1 - pShare);
        damageEnemy(e, s.ram * dt);
        if (p.dashT > 0 && e.dashHit !== p.dashId) { e.dashHit = p.dashId; damageEnemy(e, p.dashDmg); burst(e.x, e.y, 190, 6, 160, 4); }
        const harmless = T.herb && !(T.defend && e.hurtT > 0);
        if (!e.dead && !harmless && e.touchCd <= 0 && p.dashT <= 0 && T.behavior !== 'kamikaze') {
          e.touchCd = 0.7;
          hurtPlayer(e.dmg * (fx.spike ? 1.35 : 1) * s.contactTaken);
          if (fx.sticky) p.slowT = Math.max(p.slowT, 2);
          if (fx.siphon) e.hp = Math.min(e.maxHp, e.hp + e.dmg);
          if (s.retaliate) damageEnemy(e, s.retaliate);
          if (s.sticky) e.slowT = 2;
          const kb = 260 * clamp(e.r / s.r, 0.4, 1.5) * (1 - s.knockRes);
          p.vx += nx * kb; p.vy += ny * kb;
          e.vx -= nx * 160; e.vy -= ny * 160;
          if (e.state === 'dash') { e.state = 'rest'; e.st = 0.9; }
        }
      }
    }
  }
  // separation
  for (let i = 0; i < E.length; i++) {
    const a = E[i]; if (a.dead || a.attached) continue;
    for (let j = i + 1; j < E.length; j++) {
      const b = E[j]; if (b.dead || b.attached) continue;
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
      if (Math.abs(dx) > rr || Math.abs(dy) > rr) continue;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < rr) {
        const push = (rr - d) * 0.5, nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      }
    }
  }
  G.enemies = E.filter(e => !e.dead);
}

function updateEnemyBeams(dt) {
  const p = G.player;
  for (const bm of G.ebeams) {
    if (bm.warn > 0) { bm.warn -= dt; continue; }
    bm.t -= dt;
    if (p.alive && p.shieldT <= 0) {
      const vx = bm.x2 - bm.x1, vy = bm.y2 - bm.y1, L2 = vx * vx + vy * vy || 1;
      const u = clamp(((p.x - bm.x1) * vx + (p.y - bm.y1) * vy) / L2, 0, 1);
      if (dist(p.x, p.y, bm.x1 + vx * u, bm.y1 + vy * u) < G.stats.r * 0.8 + bm.w) hurtPlayer(bm.dps * dt, true);
    }
  }
  G.ebeams = G.ebeams.filter(bm => bm.warn > 0 || bm.t > 0);
}

// ---------- boss ----------
function bossAttackPool(b) {
  if (!b.final) return b.D.attacks;
  if (b.phase === 1) return ['ring', 'aimed', 'spiral'];
  if (b.phase === 2) return ['ring', 'aimed', 'spiral', 'seekers', 'summon', 'charge'];
  return b.D.attacks;
}

function bossAttack(b, kind) {
  const p = G.player;
  const enr = b.final ? b.phase >= 2 : b.hp < b.maxHp * 0.5;
  const lv = b.tier, F = b.final ? 1.25 : 1;
  const bs = b.bdmg;
  const alive = () => b.alive && G.boss === b;
  switch (kind) {
    case 'aimed': {
      const volleys = (enr ? 4 : 3) + (b.final ? 1 : 0);
      const n = 3 + Math.floor(lv / 4) + (b.final ? 2 : 0);
      for (let v = 0; v < volleys; v++) after(v * 0.3, () => {
        if (!alive()) return;
        const a0 = Math.atan2(p.y - b.y, p.x - b.x);
        for (let k = 0; k < n; k++) {
          const a = a0 + (k - (n - 1) / 2) * 0.17;
          shootEnemy(b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, a, 320 + lv * 8, bs, 8, b.hue);
        }
        SFX.play('eshoot');
      });
      break;
    }
    case 'ring': {
      const n = Math.round((12 + lv * 0.75) * F);
      const waves = enr ? 3 : 2;
      for (let w = 0; w < waves; w++) after(w * 0.45, () => {
        if (!alive()) return;
        const off = w * Math.PI / n + b.spin;
        for (let k = 0; k < n; k++) {
          const a = off + (k / n) * TAU;
          shootEnemy(b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, a, 230 + lv * 5, bs, 9, b.hue);
        }
        SFX.play('eshoot');
      });
      break;
    }
    case 'spiral': {
      const arms = (enr ? 3 : 2) + (b.final ? 1 : 0);
      const steps = 24, dir = Math.random() < 0.5 ? 1 : -1;
      const base = rand(0, TAU);
      for (let st = 0; st < steps; st++) after(st * 0.085, () => {
        if (!alive()) return;
        for (let k = 0; k < arms; k++) {
          const a = base + dir * st * 0.3 + (k / arms) * TAU;
          shootEnemy(b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, a, 210 + lv * 5, bs * 0.85, 7.5, b.hue);
        }
        if (st % 3 === 0) SFX.play('eshoot');
      });
      break;
    }
    case 'charge':
      b.wind = b.final ? 1.0 : 0.8;
      SFX.play('charge');
      break;
    case 'summon': {
      let cur = 0; for (const e of G.enemies) if (e.minion) cur++;
      const n = Math.min(3 + Math.floor(lv / 3), 14 - cur);
      const pool = b.final ? ['coreguard', 'corelancer', 'coredrone', 'corebulwark', 'corewasp', 'coremender', 'corespinner', 'corebomber'] : (lv >= 7 ? ['chaser', 'swarm', 'rammer', 'popper', 'raider'] : ['chaser', 'swarm', 'nipper']);
      for (let k = 0; k < n; k++) {
        const a = rand(0, TAU);
        const e = spawnEnemy(pool[randi(0, pool.length - 1)], b.x + Math.cos(a) * (b.r + 30), b.y + Math.sin(a) * (b.r + 30), { minion: true, tier: b.tier });
        e.vx = Math.cos(a) * 300; e.vy = Math.sin(a) * 300; e.aggro = true;
        burst(e.x, e.y, b.hue, 6, 120, 5);
      }
      ringFx(b.x, b.y, b.hue, b.r, b.r * 1.6, 0.5, 5);
      break;
    }
    case 'seekers': {
      const n = 3 + Math.floor(lv / 4) + (b.final ? 2 : 0);
      for (let k = 0; k < n; k++) after(k * 0.18, () => {
        if (!alive()) return;
        const a = rand(0, TAU);
        shootEnemy(b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, a, 190 + lv * 3, bs * 1.3, 11, 285,
          { homing: true, turn: 1.9, life: 5.5, shootable: true });
      });
      SFX.play('missile');
      break;
    }
    case 'mines': {
      const n = 4 + Math.floor(lv / 4) + (b.final ? 3 : 0);
      for (let k = 0; k < n; k++) {
        const a = rand(0, TAU), d = k === 0 ? 0 : rand(110, 360);
        G.mines.push({ x: clamp(p.x + Math.cos(a) * d, 30, G.W - 30), y: clamp(p.y + Math.sin(a) * d, 30, G.H - 30),
          t: 1.5 + k * 0.08, max: 1.5 + k * 0.08, dmg: bs, n: 8 + Math.floor(lv / 4), hue: b.hue, spd: 220 + lv * 4 });
      }
      break;
    }
  }
}

function updateBoss(dt) {
  const b = G.boss, p = G.player;
  if (!b || !b.alive) return;
  b.flash -= dt; b.touchCd -= dt; b.spin += dt * (b.final ? 0.35 : 0.7);
  const pAlive = p.alive && !G.won;
  const dd = pAlive ? dist(p.x, p.y, b.x, b.y) : 1e9;
  if (!b.engaged && pAlive && dd < (b.final ? 2200 : 950)) { b.engaged = true; UI.bossEngaged(b); SFX.play('boss'); }
  if (b.engaged && (!pAlive || (!b.final && dd > 1700))) { b.engaged = false; b.calmT = 0; UI.bossGone(); }

  let tx = 0, ty = 0, spd = 0;
  if (!b.engaged) {
    b.calmT = (b.calmT || 0) + dt;
    if (b.calmT > 5) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.02 * dt);   // slowly repairs once you've left
    const hx = G.bossHome.x + Math.cos(G.time * 0.3) * 120, hy = G.bossHome.y + Math.sin(G.time * 0.4) * 120;
    const d = dist(b.x, b.y, hx, hy) || 1;
    tx = (hx - b.x) / d; ty = (hy - b.y) / d; spd = Math.min(90, d);
  } else {
    if (b.final) {
      const frac = b.hp / b.maxHp;
      const ph = Math.max(b.phase, frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3);
      if (ph !== b.phase) {
        b.phase = ph; b.checkpoint = b.maxHp * (ph === 2 ? 0.66 : 0.33);
        UI.toast(ph === 2 ? 'The Mothership deploys its reserves! (checkpoint saved)' : 'The Mothership overloads its core! (checkpoint saved)', 2600);
        G.shake = 18; ringFx(b.x, b.y, b.hue, b.r, b.r * 3, 0.8, 8);
        bossAttack(b, 'summon');
        b.atkCd = 1.5;
      }
    }
    const toP = Math.atan2(p.y - b.y, p.x - b.x);
    if (b.wind > 0) {
      b.wind -= dt;
      b.cdir = toP;
      if (b.wind <= 0) { b.chargeT = b.final ? 0.9 : 0.7; b.dashHit = -1; }
    } else if (b.chargeT > 0) {
      b.chargeT -= dt;
      const cs = b.final ? 620 : 680 + b.tier * 10;
      b.vx = Math.cos(b.cdir) * cs; b.vy = Math.sin(b.cdir) * cs;
    } else {
      const want = b.final ? 420 : 320;
      const radial = dd > want + 80 ? 1 : dd < want - 80 ? -0.7 : 0;
      tx = Math.cos(toP) * radial + Math.cos(toP + Math.PI / 2) * 0.5;
      ty = Math.sin(toP) * radial + Math.sin(toP + Math.PI / 2) * 0.5;
      spd = b.final ? 70 : 100 + b.tier * 4;
      const leash = b.final ? 1100 : 1000;
      const dh = dist(b.x, b.y, G.bossHome.x, G.bossHome.y);
      if (dh > leash) { const a = Math.atan2(G.bossHome.y - b.y, G.bossHome.x - b.x); tx = Math.cos(a); ty = Math.sin(a); spd = 160; }
    }
    b.atkCd -= dt;
    if (b.atkCd <= 0 && b.wind <= 0 && b.chargeT <= 0) {
      const full = bossAttackPool(b);
      const pool = full.filter(k => k !== b.lastAtk || full.length === 1);
      const k = pool[randi(0, pool.length - 1)];
      b.lastAtk = k;
      bossAttack(b, k);
      if (b.final && b.phase === 3 && Math.random() < 0.3) {
        const second = pool.filter(x => x !== k && x !== 'charge');
        if (second.length) bossAttack(b, second[randi(0, second.length - 1)]);
      }
      const enr = b.final ? false : b.hp < b.maxHp * 0.5;
      b.atkCd = b.final ? [0, 2.2, 1.8, 1.45][b.phase] : Math.max(1.1, (enr ? 1.6 : 2.3) - b.tier * 0.04);
    }
  }
  if (b.chargeT <= 0) {
    const k = Math.min(1, 2.5 * dt);
    b.vx += (tx * spd - b.vx) * k; b.vy += (ty * spd - b.vy) * k;
  }
  b.x = clamp(b.x + b.vx * dt, b.r, G.W - b.r);
  b.y = clamp(b.y + b.vy * dt, b.r, G.H - b.r);

  if (pAlive) {
    const rr = b.r + G.stats.r;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (d < rr) {
      const nx = dx / d, ny = dy / d;
      p.x = b.x + nx * rr; p.y = b.y + ny * rr;
      damageBoss(b, G.stats.ram * dt);
      if (p.dashT > 0 && b.dashHit !== p.dashId) { b.dashHit = p.dashId; damageBoss(b, p.dashDmg); }
      if (b.touchCd <= 0) {
        b.touchCd = 0.8;
        hurtPlayer(b.cdmg * G.stats.contactTaken);
        p.vx += nx * 480 * (1 - G.stats.knockRes); p.vy += ny * 480 * (1 - G.stats.knockRes);
      }
    }
  }
}

function updateMines(dt) {
  for (const m of G.mines) {
    m.t -= dt;
    if (m.t <= 0) {
      const R = m.small ? 45 : 60, p = G.player;
      if (p.alive && dist(p.x, p.y, m.x, m.y) < R + G.stats.r * 0.6) hurtPlayer(m.dmg * 1.5);   // one blast hit, not the whole ring
      for (let k = 0; k < m.n; k++) {
        const a = (k / m.n) * TAU + rand(0, 0.4);
        shootEnemy(m.x + Math.cos(a) * R, m.y + Math.sin(a) * R, a, m.spd, m.dmg, 7, m.hue);
      }
      ringFx(m.x, m.y, m.hue, 10, 70, 0.35, 4);
      SFX.play('eshoot');
    }
  }
  G.mines = G.mines.filter(m => m.t > 0);
}

function updateClouds(dt) {
  const p = G.player;
  for (const c of G.clouds) {
    c.life -= dt;
    if (c.team === 'p') {
      for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, c.x, c.y) < c.r + e.r) damageEnemy(e, c.dps * dt);
      const b = G.boss;
      if (b && b.alive && dist(b.x, b.y, c.x, c.y) < c.r + b.r) damageBoss(b, c.dps * dt * 0.5);
    } else if (p.alive && dist(p.x, p.y, c.x, c.y) < c.r + G.stats.r * 0.8) {
      hurtPlayer(c.dps * dt, true);
    }
  }
  G.clouds = G.clouds.filter(c => c.life > 0);
  if (G.clouds.length > 260) G.clouds.splice(0, G.clouds.length - 260);
  for (const z of G.zaps) z.life -= dt;
  G.zaps = G.zaps.filter(z => z.life > 0);
}

// ---------- bullets ----------
function nearestTarget(x, y, maxD) {
  let best = null, bd = maxD;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = dist(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  const b = G.boss;
  if (b && b.alive && dist(x, y, b.x, b.y) - b.r < bd) best = b;
  return best;
}

function hitsPlayerBody(x, y, r) {
  const p = G.player;
  if (dist(x, y, p.x, p.y) > G.stats.R + r + 4) return false;
  for (const b of p.body) if (dist(x, y, b.x, b.y) < b.r * 0.85 + r * 0.8) return true;
  return false;
}
function splashAt(x, y, R, dmg) {
  for (const e of G.enemies) if (!e.dead && dist(x, y, e.x, e.y) < R + e.r) damageEnemy(e, dmg);
  const b = G.boss;
  if (b && b.alive && dist(x, y, b.x, b.y) < R + b.r) damageBoss(b, dmg);
  ringFx(x, y, 25, 10, R, 0.35, 5); burst(x, y, 25, 10, 220, 5);
  SFX.play('pop');
}

function bulletEnd(s) {
  if (s.mortar || s.bomb) {
    splashAt(s.x, s.y, s.splash, s.dmg);
    for (let i = 0; i < (s.cluster || 0); i++) {
      const a = i * TAU / s.cluster + rand(-0.2, 0.2), sp = rand(160, 240);
      G.pB.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 5, dmg: s.dmg * 0.6, life: 0.4, maxLife: 0.4, pierce: 0, hits: null, mortar: true, splash: 45, age: 0 });
    }
  }
  if (s.flak) {
    for (let i = 0; i < s.flak; i++) { const a = i * TAU / s.flak; G.pB.push({ x: s.x, y: s.y, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, r: 3, dmg: s.dmg * 0.75, life: 0.28, pierce: 0, hits: null, age: 0 }); }
    burst(s.x, s.y, 30, 5, 160, 4);
  }
  if (s.acid && Math.random() < 0.35) G.clouds.push({ x: s.x, y: s.y, r: 30, life: 2.2, max: 2.2, dps: s.acid, team: 'p', acid: true });
}

function bulletHitEnemy(s, e, isBoss) {
  if (isBoss) damageBoss(e, s.dmg); else damageEnemy(e, s.dmg);
  if (!isBoss) {
    if (s.slow) { e.slowT = Math.max(e.slowT || 0, s.slow); e.frozenT = 0.3; }
    if (s.knock && !e.attached) { const sp = Math.hypot(s.vx, s.vy) || 1; e.vx += s.vx / sp * s.knock; e.vy += s.vy / sp * s.knock; }
    else if (!e.attached) { e.vx += s.vx * 0.04; e.vy += s.vy * 0.04; }
  }
  burst(s.x, s.y, isBoss ? e.hue : 190, 3, 120, 3);
  SFX.play('hit');
  if (s.mortar || s.flak || s.acid) { bulletEnd(s); s.dead = true; return; }
  if (s.bounce > 0) {           // ricochet to the next enemy
    s.bounce--; (s.hits || (s.hits = [])).push(e.id || 'boss');
    let nb = null, nd = 340;
    for (const o of G.enemies) { if (o.dead || o === e || s.hits.includes(o.id)) continue; const d = dist(s.x, s.y, o.x, o.y); if (d < nd) { nd = d; nb = o; } }
    const sp = Math.hypot(s.vx, s.vy);
    if (nb) { const a = Math.atan2(nb.y - s.y, nb.x - s.x); s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp; s.life = Math.max(s.life, 0.5); }
    else { s.vx = -s.vx; s.vy = -s.vy; }
    return;
  }
  if (s.pierce > 0) { s.pierce--; (s.hits || (s.hits = [])).push(e.id || 'boss'); }
  else s.dead = true;
}

function enemyBulletEnd(s) {
  if (s.lob) { for (let k = 0; k < s.lob; k++) { const a = k * TAU / s.lob + rand(0, 0.3); shootEnemy(s.x, s.y, a, 220, s.dmg * 0.8, 6, s.hue, { life: 1.4 }); } ringFx(s.x, s.y, s.hue, 10, 70, 0.35, 4); SFX.play('eshoot'); }
  if (s.flak) { for (let k = 0; k < s.flak; k++) { const a = k * TAU / s.flak; shootEnemy(s.x, s.y, a, 260, s.dmg * 0.7, 4.5, s.hue, { life: 0.5 }); } }
  if (s.acidE) G.clouds.push({ x: s.x, y: s.y, r: 28, life: 2.2, max: 2.2, dps: s.dmg * 1.2, team: 'e', acid: true });
}

function updateBullets(dt) {
  const p = G.player, b = G.boss;
  for (const s of G.pB) {
    if (s.dead) continue;
    s.age = (s.age || 0) + dt;
    if (s.missile) {
      if (!s.target || s.target.dead || (s.target === b && !b.alive)) s.target = nearestTarget(s.x, s.y, 950);
      const sp = Math.min(560, 260 + s.age * 900);
      let a = Math.atan2(s.vy, s.vx);
      if (s.target && s.age > 0.12) a += clamp(angDiff(a, Math.atan2(s.target.y - s.y, s.target.x - s.x)), -7 * dt, 7 * dt);
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
      if (Math.random() < 0.6) G.parts.push({ x: s.x, y: s.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.3, max: 0.3, r: 3, hue: 30, light: 70, kind: 'dot' });
    }
    if (s.wave) {
      const sp = Math.hypot(s.vx, s.vy) || 1, w = Math.cos(s.age * 14) * s.wave * 14 * dt;
      s.x += -s.vy / sp * w; s.y += s.vx / sp * w;
    }
    if (s.boomerang && s.age > s.maxLife * 0.45) {
      const sp = Math.hypot(s.vx, s.vy), want = Math.atan2(p.y - s.y, p.x - s.x);
      let a = Math.atan2(s.vy, s.vx); a += clamp(angDiff(a, want), -7 * dt, 7 * dt);
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
      if (!s.returning) { s.returning = true; s.hits = null; }
      if (dist(s.x, s.y, p.x, p.y) < G.stats.R) { s.dead = true; continue; }
      s.life = Math.max(s.life, 0.2);
    }
    if (s.vortex) {
      const f = Math.pow(0.35, dt); s.vx *= f; s.vy *= f;
      for (const e of G.enemies) {
        if (e.dead || e.attached) continue;
        const d = dist(e.x, e.y, s.x, s.y);
        if (d < s.vr) { const a = Math.atan2(s.y - e.y, s.x - e.x); e.vx += Math.cos(a) * s.pull * dt * 4; e.vy += Math.sin(a) * s.pull * dt * 4; damageEnemy(e, s.dmg * dt); }
      }
      if (b && b.alive && dist(b.x, b.y, s.x, s.y) < s.vr + b.r) damageBoss(b, s.dmg * dt);
    }
    if (s.mine) {
      const f = Math.pow(0.04, dt); s.vx *= f; s.vy *= f;
      if (s.age > 0.4) {
        let boom = false;
        for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, s.x, s.y) < e.r + 30) { boom = true; break; }
        if (b && b.alive && dist(b.x, b.y, s.x, s.y) < b.r + 30) boom = true;
        if (boom) { splashAt(s.x, s.y, s.splash, s.dmg); s.dead = true; continue; }
      }
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    if (s.life <= 0 || s.x < 0 || s.y < 0 || s.x > G.W || s.y > G.H) {
      if (s.bounce > 0 && s.life > 0) { if (s.x < 0 || s.x > G.W) s.vx *= -1; if (s.y < 0 || s.y > G.H) s.vy *= -1; s.bounce--; continue; }
      if (!s.mine || s.life <= 0) bulletEnd(s);
      if (s.mine && s.life <= 0) splashAt(s.x, s.y, s.splash * 0.6, s.dmg * 0.5);
      s.dead = true; continue;
    }
    if (s.vortex || s.mine || s.bomb) continue;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const rr = e.r + s.r, dx = e.x - s.x, dy = e.y - s.y;
      if (dx * dx + dy * dy < rr * rr) {
        if (s.hits && s.hits.includes(e.id)) continue;
        // enemy reflector plates can bounce your shots back
        if (e.reflect && Math.random() < e.reflect) { const a = Math.atan2(-s.vy, -s.vx), sp = Math.hypot(s.vx, s.vy); shootEnemy(s.x, s.y, a, sp * 0.9, e.dmg * 0.6, s.r, 210); s.dead = true; break; }
        bulletHitEnemy(s, e, false);
        if (s.dead) break;
      }
    }
    if (s.dead) continue;
    if (b && b.alive) {
      const rr = b.r + s.r, dx = b.x - s.x, dy = b.y - s.y;
      if (dx * dx + dy * dy < rr * rr && !(s.hits && s.hits.includes('boss'))) { bulletHitEnemy(s, b, true); if (s.dead) continue; }
    }
    for (const eb of G.eB) {
      if (!eb.shootable || eb.dead) continue;
      const rr = eb.r + s.r;
      if (Math.abs(eb.x - s.x) < rr && Math.abs(eb.y - s.y) < rr) {
        eb.dead = true; s.dead = true; burst(eb.x, eb.y, 285, 6, 140, 4); SFX.play('pop'); break;
      }
    }
  }
  G.pB = G.pB.filter(s => !s.dead);

  const pAlive = p.alive && !G.won;
  const shieldR = G.stats.r + 16;
  for (const s of G.eB) {
    if (s.dead) continue;
    if (s.homing && pAlive) {
      let a = Math.atan2(s.vy, s.vx);
      a += clamp(angDiff(a, Math.atan2(p.y - s.y, p.x - s.x)), -s.turn * dt, s.turn * dt);
      const sp = Math.hypot(s.vx, s.vy);
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
    }
    if (s.waveE) { s.age += dt; const sp = Math.hypot(s.vx, s.vy) || 1, w = Math.cos(s.age * 12) * s.waveE * 12 * dt; s.x += -s.vy / sp * w; s.y += s.vx / sp * w; }
    if (s.boomer) { s.age += dt; if (s.age > 0.9 && !s.back) { s.back = true; s.vx *= -1; s.vy *= -1; } }
    if (s.vortexE && pAlive) {
      const d = dist(s.x, s.y, p.x, p.y);
      if (d < 230) { const a = Math.atan2(s.y - p.y, s.x - p.x); p.vx += Math.cos(a) * 240 * dt; p.vy += Math.sin(a) * 240 * dt; if (d < G.stats.r + 30) hurtPlayer(s.dmg * dt * 3, true); }
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    const out = s.x < -50 || s.y < -50 || s.x > G.W + 50 || s.y > G.H + 50;
    if (s.bounceE > 0 && (s.x < 0 || s.x > G.W || s.y < 0 || s.y > G.H)) { if (s.x < 0 || s.x > G.W) s.vx *= -1; if (s.y < 0 || s.y > G.H) s.vy *= -1; s.bounceE--; }
    else if (s.life <= 0 || out) { enemyBulletEnd(s); s.dead = true; continue; }
    if (s.lob) continue;      // lobbed shells fly over you and burst where they land
    if (pAlive) {
      const dx = p.x - s.x, dy = p.y - s.y, d2 = dx * dx + dy * dy;
      if (p.shieldT > 0) {
        const rr = shieldR + s.r;
        if (d2 < rr * rr) { s.dead = true; burst(s.x, s.y, 190, 4, 120, 3); SFX.play('shieldHit'); continue; }
      }
      let blocked = false;
      for (const o of p.orbs) if (o.cd <= 0 && dist(o.x, o.y, s.x, s.y) < 9 + s.r) { o.cd = 1.5; blocked = true; burst(s.x, s.y, 200, 5, 120, 3); SFX.play('shieldHit'); break; }
      if (blocked) { s.dead = true; continue; }
      if (hitsPlayerBody(s.x, s.y, s.r)) {
        s.dead = true;
        if (p.mirrorT > 0) {
          const a = Math.atan2(-s.vy, -s.vx), sp = Math.hypot(s.vx, s.vy) * 1.3;
          G.pB.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: s.r, dmg: s.dmg * 2, life: 1.2, pierce: 0, hits: null });
          burst(s.x, s.y, 300, 5, 140, 3); SFX.play('shieldHit');
          continue;
        }
        if (s.slowP) p.slowT = Math.max(p.slowT, s.slowP);
        if (G.stats.reflect > 0 && Math.random() < G.stats.reflect) {
          const a = Math.atan2(-s.vy, -s.vx), sp = Math.hypot(s.vx, s.vy) * 1.2;
          G.pB.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: s.r, dmg: s.dmg * 1.5, life: 1.2, pierce: 0, hits: null });
          burst(s.x, s.y, 210, 5, 140, 3); SFX.play('shieldHit');
          continue;
        }
        hurtPlayer(s.dmg);
        burst(s.x, s.y, s.hue, 5, 140, 3);
      }
    }
  }
  G.eB = G.eB.filter(s => !s.dead);
  if (G.eB.length > 900) G.eB.splice(0, G.eB.length - 900);
}

// ---------- pickups ----------
function canEat(k) { return k.kind === 'part' || (k.kind === 'tank' ? G.stats.carn : G.stats.herb); }

function discoverPart(id) {
  if (G.disc[id]) return;
  G.disc[id] = 1;
  G.discCount++;
  saveDiscoveries();
  UI.discovered(id);
  SFX.play('discover');
  const p = G.player;
  floatText(p.x, p.y - G.stats.R - 24, `NEW PART: ${PARTS[id].name}`, '#ffe27a', 18);
  ringFx(p.x, p.y, 48, G.stats.R, G.stats.R * 3.5, 0.6, 5);
}

function collectBubbles(v) {
  const s = G.stats;
  const before = G.B;
  G.B = Math.min(s.cap, G.B + v);
  G.total += v; G.mapCollected += v;
  if (G.B >= s.cap && before < s.cap) UI.toast('Bubbles full! Open Modify Tank (B) to level up.', 2200);
  if (!G.affordHinted && canLevelUp()) {
    G.affordHinted = true; SFX.play('afford');
    UI.toast('You can afford a level up! Open MODIFY TANK', 3200);
  }
}

const mouthEats = (m, k) => (k.kind === 'tank' ? m.meat : m.plant);
function nearestMouth(k) {
  let best = null, bd = 1e9;
  for (const m of G.player.mouths || []) if (mouthEats(m, k)) { const d = dist(m.x, m.y, k.x, k.y); if (d < bd) { bd = d; best = m; } }
  return best && { m: best, d: bd };
}
function eatFood(k) {
  k.dead = true;
  collectBubbles(k.v);
  if (k.v >= 25 * Math.max(1, G.map + 1)) floatText(k.x, k.y - 10, '+' + k.v, k.kind === 'plant' ? '#b6ffb0' : '#ffc890');
  burst(k.x, k.y, k.kind === 'plant' ? 112 : 28, 3, 60, 2);
  SFX.play('pickup');
}

function updatePickups(dt) {
  const p = G.player, s = G.stats;
  const pAlive = p.alive;
  // feeding tentacles grab food your mouths can eat and haul it in
  p.grab = p.grab || {};
  if (pAlive) for (const f of p.feelW || []) {
    let g = p.grab[f.uid];
    if (g && (g.dead || dist(g.x, g.y, f.x, f.y) > f.reach * 1.7 || !G.pickups.includes(g))) { g.grab = null; g = null; }
    if (!g) {
      let bd = f.reach;
      for (const k of G.pickups) {
        if (k.kind === 'part' || k.grab || k.dead || !canEat(k)) continue;
        const d = dist(k.x, k.y, f.x, f.y); if (d < bd) { bd = d; g = k; }
      }
      if (g) g.grab = f.uid;
    }
    p.grab[f.uid] = g || null;
    f.target = g ? { x: g.x, y: g.y } : null;
  }
  for (const k of G.pickups) {
    k.t += dt;
    if (k.life !== Infinity) { k.life -= dt; if (k.life <= 0) { k.dead = true; continue; } }
    const f = Math.pow(0.08, dt);
    k.vx *= f; k.vy *= f;
    if (pAlive && k.kind === 'part') {   // part capsules are picked up by touching your tank
      const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) || 1, mag = s.R + 70 + k.r;
      if (d < mag && k.t > 0.25) { const pull = 380 + (1 - d / mag) * 900; k.vx = lerp(k.vx, dx / d * pull, Math.min(1, dt * 10)); k.vy = lerp(k.vy, dy / d * pull, Math.min(1, dt * 10)); }
      if (d < s.r + k.r && k.t > 0.15) { k.dead = true; discoverPart(k.part); continue; }
    } else if (pAlive && canEat(k)) {   // food only goes in through a mouth
      const nm = nearestMouth(k);
      if (nm) {
        const m = nm.m, d = nm.d || 1, zone = s.suck + m.bite + k.r;
        let pull = 0;
        if (k.mag || k.grab) pull = 950;
        else if (d < zone) pull = 240 + (1 - d / zone) * 520;
        else if (m.cone && d < m.cone + m.bite && Math.abs(angDiff(m.a, Math.atan2(k.y - m.y, k.x - m.x))) < 0.5) pull = 330;
        if (pull && k.t > 0.25) {
          const dx = m.x - k.x, dy = m.y - k.y;
          k.vx = lerp(k.vx, dx / d * pull, Math.min(1, dt * 10));
          k.vy = lerp(k.vy, dy / d * pull, Math.min(1, dt * 10));
        }
        if (d < m.bite + k.r && k.t > 0.15) { eatFood(k); continue; }
      }
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
  }
  G.pickups = G.pickups.filter(k => !k.dead);
  for (const pl of G.plants) pl.amount = Math.min(pl.max, pl.amount + dt * 0.3);   // kelp regrows
}

function updateParticles(dt) {
  for (const q of G.parts) {
    q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
    const f = Math.pow(0.1, dt); q.vx *= f; q.vy *= f;
  }
  G.parts = G.parts.filter(q => q.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y -= 40 * dt; }
  G.texts = G.texts.filter(t => t.life > 0);
}

function updatePortal(dt) {
  const pt = G.portal, p = G.player;
  if (!pt) return;
  pt.t += dt;
  if (Math.random() < dt * 20) {
    const a = rand(0, TAU);
    G.parts.push({ x: pt.x + Math.cos(a) * pt.r * 1.4, y: pt.y + Math.sin(a) * pt.r * 1.4, vx: -Math.cos(a) * 80, vy: -Math.sin(a) * 80, life: 0.8, max: 0.8, r: 3, hue: 160, light: 75, kind: 'dot' });
  }
  if (p.alive && pt.t > 0.8 && dist(p.x, p.y, pt.x, pt.y) < pt.r + G.stats.r * 0.4) enterPortal();
}

function manageSpawns(dt) {
  G.spawnClock -= dt;
  if (G.spawnClock > 0) return;
  G.spawnClock = 0.4;
  const p = G.player;
  if (G.final) {
    G.healClock += 0.4;
    if (G.healClock > 6) {
      G.healClock = 0;
      let food = 0; for (const k of G.pickups) if (k.food) food++;
      if (food < 60) for (let i = 0; i < 6; i++) spawnFood(false);
      dropBubbles(rand(300, G.W - 300), rand(300, G.H - 300), 160, 13, Math.random() < 0.5 ? 'tank' : 'plant', 6);
    }
    return;
  }
  G.enemies = G.enemies.filter(e => e.guard || e.minion || e.attached || dist(e.x, e.y, p.x, p.y) < 2700);
  G.pickups = G.pickups.filter(k => !k.food || dist(k.x, k.y, p.x, p.y) < 2600);
  G.plants = G.plants.filter(pl => dist(pl.x, pl.y, p.x, p.y) < 2900);
  let ambient = 0; for (const e of G.enemies) if (!e.guard && !e.minion) ambient++;
  const target = 30 + G.map * 2 + Math.min(10, Math.floor(G.mapTime / 30));
  const bossFight = G.boss && G.boss.alive && G.boss.engaged;
  if (!bossFight) {
    if (ambient < target) spawnAmbient(false);
    if (ambient < target - 10) spawnAmbient(false);
  }
  let food = 0; for (const k of G.pickups) if (k.food) food++;
  for (let i = 0; i < 3 && food < 100; i++, food++) spawnFood(false);
  if (G.plants.length < 16) spawnPlant(false);
}

function targetZoom() {
  const base = clamp(Math.min(VW, VH) / 900, 0.5, 1.35);
  const sizeF = clamp(1 - ((G.stats ? G.stats.R : 25) - 25) / 50 * 0.3, 0.62, 1);
  return base * sizeF * (G.final ? 0.82 : 1);
}

function updateCamera(dt) {
  const p = G.player;
  const k = 1 - Math.exp(-7 * dt);
  G.cam.x = lerp(G.cam.x, p.x, k); G.cam.y = lerp(G.cam.y, p.y, k);
  G.cam.zoom = lerp(G.cam.zoom, targetZoom(), 1 - Math.exp(-2 * dt));
  G.shake = Math.max(0, G.shake - dt * 30);
}

const HINTS = [
  [1, () => document.body.classList.contains('touch') ? 'Drag on the left half to swim · Hold on the right half to aim and fire. Your BUBBLES are your health!' : 'WASD to swim · Mouse to aim · Hold LEFT CLICK to fire. Your BUBBLES are your health!'],
  [8, () => G.stats.herb ? 'Herbivore: nose your mouth into green kelp blooms, then steer the green bubbles into your mouth.' : 'Carnivore: pop enemy tanks, then steer your mouth into the orange meat bubbles.'],
  [16, 'Pop tanks carrying parts you lack to DISCOVER them, then install them in Modify Tank.'],
  [24, 'Spend bubbles to level up (more slots & capacity). Run out of bubbles and you shrink a level!'],
  [32, 'Follow the red arrow to the boss. Its portal takes you to the next map AND levels you up.'],
];
function updateHints() {
  if (G.hinted || G.map !== 0) return;
  for (const h of HINTS) {
    if (!h.done && G.mapTime >= h[0]) { h.done = true; UI.toast(typeof h[1] === 'function' ? h[1]() : h[1], 5600); }
  }
  if (HINTS.every(h => h.done)) { G.hinted = true; HINTS.forEach(h => { h.done = false; }); }
}

function update(dt) {
  G.time += dt; G.mapTime += dt; G.playTime += dt;
  if (G.mode === 'trial') {
    G.trialLeft -= dt;
    if (G.trialLeft <= 0) { G.trialLeft = 0; endTrial(); return; }
  }
  runTimers();
  updatePlayer(dt);
  updateEnemies(dt);
  updateBoss(dt);
  updateBullets(dt);
  updateMines(dt);
  updateClouds(dt);
  updateEnemyBeams(dt);
  updateAbilityFx(dt);
  updatePickups(dt);
  updateParticles(dt);
  updatePortal(dt);
  manageSpawns(dt);
  updateCamera(dt);
  updateHints();
}

// =========================================================
//                       INPUT & LOOP
// =========================================================
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  VW = window.innerWidth; VH = window.innerHeight;
  canvas.width = Math.floor(VW * DPR); canvas.height = Math.floor(VH * DPR);
  canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
}
window.addEventListener('resize', resize);
window.addEventListener('keydown', e => {
  if (e.repeat && ['KeyB', 'Tab', 'Escape', 'KeyQ', 'Space', 'KeyL'].includes(e.code)) { if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); return; }
  input.keys[e.code] = true;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  UI.onKey(e.code);
});
window.addEventListener('keyup', e => { input.keys[e.code] = false; });
// ---- touch: drag on the left half = swim stick, hold on the right half = aim & fire ----
const TOUCH = { move: null, aim: null, last: 0 };
const isTouchPtr = e => e.pointerType === 'touch' || e.pointerType === 'pen';
function stickShow(x, y, kx, ky) {
  const el = document.getElementById('tstick');
  if (x == null) { el.classList.remove('on'); return; }
  el.classList.add('on'); el.style.left = x + 'px'; el.style.top = y + 'px';
  el.firstChild.style.transform = `translate(${kx}px, ${ky}px)`;
}
function touchReset() { TOUCH.move = null; TOUCH.aim = null; input.sx = 0; input.sy = 0; input.left = false; stickShow(null); }
window.addEventListener('pointerdown', e => { document.body.classList.toggle('touch', isTouchPtr(e)); if (isTouchPtr(e)) TOUCH.last = performance.now(); }, { capture: true });
canvas.addEventListener('pointerdown', e => {
  if (!isTouchPtr(e)) return;
  SFX.init();
  if (G.state !== 'play') return;
  e.preventDefault();
  if (e.clientX < VW * 0.5) {
    if (TOUCH.move) return;
    TOUCH.move = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    input.sx = 0; input.sy = 0; stickShow(e.clientX, e.clientY, 0, 0);
  } else {
    if (TOUCH.aim) return;
    TOUCH.aim = { id: e.pointerId };
    input.mx = e.clientX; input.my = e.clientY; input.left = true; input.tap = true;
  }
});
window.addEventListener('pointermove', e => {
  if (!isTouchPtr(e)) return;
  if (TOUCH.move && e.pointerId === TOUCH.move.id) {
    const R = 55; let dx = e.clientX - TOUCH.move.x0, dy = e.clientY - TOUCH.move.y0;
    const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
    input.sx = dx / R; input.sy = dy / R;
    stickShow(TOUCH.move.x0, TOUCH.move.y0, dx, dy);
  } else if (TOUCH.aim && e.pointerId === TOUCH.aim.id) { input.mx = e.clientX; input.my = e.clientY; }
});
function touchEnd(e) {
  if (TOUCH.move && e.pointerId === TOUCH.move.id) { TOUCH.move = null; input.sx = 0; input.sy = 0; stickShow(null); }
  if (TOUCH.aim && e.pointerId === TOUCH.aim.id) { TOUCH.aim = null; input.left = false; }
}
window.addEventListener('pointerup', touchEnd);
window.addEventListener('pointercancel', touchEnd);

window.addEventListener('blur', () => { input.keys = {}; input.left = false; input.right = false; touchReset(); if (G.state === 'play') UI.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { touchReset(); if (G.state === 'play') UI.pause(); } });
window.addEventListener('mousemove', e => { if (performance.now() - TOUCH.last < 1000) return; input.mx = e.clientX; input.my = e.clientY; });
canvas.addEventListener('mousedown', e => {
  if (performance.now() - TOUCH.last < 1000) return;   // compatibility mouse events after a touch
  SFX.init();
  if (e.button === 0) { input.left = true; input.tap = true; }
  if (e.button === 2) { input.right = true; if (G.state === 'play') useAbility(); }
});
window.addEventListener('mouseup', e => { if (e.button === 0) input.left = false; if (e.button === 2) input.right = false; });
window.addEventListener('contextmenu', e => e.preventDefault());

let lastT = performance.now();
function frame(now) {
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.05) dt = 0.05; if (dt < 0) dt = 0;
  try {
    if (G.state === 'play') update(dt);
    else if (G.state === 'menu') { G.time += dt; G.cam.x += 40 * dt; G.cam.y += 16 * dt; G.cam.zoom = targetZoom(); }
    render();
    UI.frame(dt);
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
}

resize();
UI.init();
requestAnimationFrame(frame);
