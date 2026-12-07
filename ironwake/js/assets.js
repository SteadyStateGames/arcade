'use strict';
/* Image loading. Military Boats pixel art from the CraftPix library. */
const IMG = { hullArt: {}, hullShadow: {}, hull: {}, cannon: {}, wake: {}, wreck: [], wreckWater: [], fire: {}, shadow: {}, cshadow: {}, water: [], air: {}, airShadow: {}, rotor: null };

function loadAssets(done) {
  const jobs = [];
  // Unit sprites come from assets/px (pixelated by tools/pixelate_units.py); tiles and buildings from assets/img.
  const PX = /^(Boats_|Cannon|Broken_asset|Boats_only_water|Fire|Shadows|Aircraft|Hulls)/;
  function img(src) {
    const i = new Image(), url = (PX.test(src) ? 'assets/px/' : 'assets/img/') + src;
    // web hosts (itch's CDN) sometimes fail a request for a moment: retry before giving up, or the sprite stays blank all game
    let tries = 0;
    jobs.push(new Promise(res => { i.onload = res; i.onerror = () => { if (++tries <= 4) setTimeout(() => { i.src = url + '?r=' + tries; }, 300 * tries); else { console.warn('missing', src); res(); } }; }));
    i.src = url;
    return i;
  }
  for (const c of [1, 2, 3]) {
    IMG.hull[c] = {};
    for (let n = 1; n <= 4; n++) IMG.hull[c][n] = img(`Boats_color${c}/Boat_color${c}_${n}.png`);
    IMG.cannon[c] = {};
    for (const a of [1, 2, 3, 4]) {
      IMG.cannon[c][a] = [];
      for (let f = 1; f <= CANNON_ART[a].frames; f++) IMG.cannon[c][a].push(img(`Cannon${a}_color${c}/Cannon${a}_color${c}_${f}.png`));
    }
  }
  for (let n = 1; n <= 4; n++) {
    IMG.wake[n] = [];
    for (let f = 1; f <= 4; f++) IMG.wake[n].push(img(`Boats_only_water${n}_animation/Boats_only_water${n}_frame${f}.png`));
    IMG.shadow[n] = img(`Shadows/Boat_color1_${n}.png`);
  }
  for (let n = 1; n <= 8; n++) { IMG.wreck.push(img(`Broken_asset/Broken_asset${n}.png`)); IMG.wreckWater.push(img(`Broken_asset_water/Broken_asset_water${n}.png`)); }
  for (let n = 1; n <= 4; n++) { IMG.fire[n] = []; for (let f = 1; f <= 3; f++) IMG.fire[n].push(img(`Fire${n}/Fire${n}_${f}.png`)); }
  for (const t of [74, 79, 88, 95, 101]) {
    const names = { 74: 'water1', 79: 'water6', 88: 'water15', 95: 'water22', 101: 'water28' };
    IMG.water.push(img(`Tileset/tile_${String(t).padStart(4, "0")}_${names[t]}.png`));
  }
  for (const a of ['fighter', 'heli', 'bomber', 'sub', 'dive']) {
    IMG.air[a] = {};
    for (const c of [1, 2, 3]) IMG.air[a][c] = img(`Aircraft/${a}_c${c}.png`);
    IMG.airShadow[a] = img(`Aircraft/${a}_shadow.png`);
  }
  IMG.rotor = img('Aircraft/rotor.png');
  // per-tier hull art from tools/make_hull_art.py (tier I surface boats keep their CraftPix sprite)
  for (const k in HULL_ART) {
    IMG.hullArt[k] = {}; IMG.hullShadow[k] = {};
    for (const t of HULL_ART[k]) {
      IMG.hullArt[k][t] = {};
      for (const c of [1, 2, 3]) IMG.hullArt[k][t][c] = img(`Hulls/${k}_t${t}_c${c}.png`);
      IMG.hullShadow[k][t] = img(`Hulls/${k}_t${t}_shadow.png`);
    }
  }
  IMG.bld = {};
  for (const c of [1, 3]) {
    IMG.bld[c] = {};
    for (const k of ['rig', 'gun', 'flak', 'silo', 'silo_open', 'dock', 'airfield', 'command', 'hq', 'factory', 'subpen', 'radarst', 'arty', 'sonarst', 'lab', 'bureau', 'repair', 'scrapper', 'spy']) IMG.bld[c][k] = img(`Buildings/${k}_c${c}.png`);
  }
  for (const k of ['pump', 'crane', 'radar']) IMG.bld[k] = img(`Buildings/${k}.png`);
  IMG.ui = { refit: img('UI/refit.png'), research: img('UI/research.png') };
  IMG.chart = img('UI/campaign_map.png');   // painted campaign chart (tools/make_boss_art.py)
  // boss flagships: their own hull art + shadow (BOSSES[k].art)
  IMG.boss = { leviathan: img('Hulls/boss_leviathan.png'), leviathanShadow: img('Hulls/boss_leviathan_shadow.png'), stormcrow: img('Aircraft/boss_stormcrow.png'), stormcrowShadow: img('Aircraft/boss_stormcrow_shadow.png') };
  IMG.parts = {};   // pixel-art mount sprites (tools/make_part_art.py), drawn at half their pixel size in mount units
  for (const k of PART_ART) IMG.parts[k] = img(`Parts/${k}.png`);
  for (const k of MISSILE_ORDER) IMG.ui['m_' + k] = img(`UI/m_${k}.png`);
  IMG.mfly = {};   // strategic missiles in flight (nose +x; the white band is tinted per team)
  for (const k of MISSILE_ORDER) IMG.mfly[k] = img(`Missiles/${k}_fly.png`);
  Promise.all(jobs).then(done);
}
// Hit-flash silhouettes: a white copy of a loaded sprite, built once per image on first use and cached.
const WHITE_SIL = new Map();
function whiteSil(im) {
  if (!im || !im.naturalWidth) return null;
  let c = WHITE_SIL.get(im);
  if (c) return c;
  c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  WHITE_SIL.set(im, c);
  return c;
}
// Soft round glow sprites (muzzle/blast flashes, night lights), one cached canvas per colour ramp; drawn scaled.
const GLOW_SPR = {};
function glowSprite(key) {
  if (GLOW_SPR[key]) return GLOW_SPR[key];
  const stops = {
    flash: [[0, 'rgba(255,250,220,0.95)'], [0.4, 'rgba(255,190,90,0.6)'], [1, 'rgba(255,120,40,0)']],
    fire: [[0, 'rgba(255,160,60,0.25)'], [1, 'rgba(0,0,0,0)']],
    blue: [[0, 'rgba(80,200,255,0.13)'], [1, 'rgba(0,0,0,0)']],
    red: [[0, 'rgba(255,80,60,0.13)'], [1, 'rgba(0,0,0,0)']],
    scorch: [[0, '#120c08'], [1, 'rgba(18,12,8,0)']],
  }[key];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (GLOW_SPR[key] = c);
}
// Veterancy chevrons (1-3 stacked gold chevrons), pre-rendered once per rank.
const CHEVRON_SPR = [];
function chevronSprite(rank) {
  if (CHEVRON_SPR[rank]) return CHEVRON_SPR[rank];
  const c = document.createElement('canvas'); c.width = 11; c.height = 4 + 4 * rank;
  const x = c.getContext('2d');
  for (let i = 0; i < rank; i++) {
    const y = c.height - 5 - i * 4;
    x.fillStyle = '#2a1a00'; x.beginPath(); x.moveTo(0, y + 1); x.lineTo(5.5, y - 3); x.lineTo(11, y + 1); x.lineTo(11, y + 4); x.lineTo(5.5, y); x.lineTo(0, y + 4); x.closePath(); x.fill();
    x.fillStyle = '#ffd34a'; x.beginPath(); x.moveTo(1, y + 1.5); x.lineTo(5.5, y - 1.8); x.lineTo(10, y + 1.5); x.lineTo(10, y + 3); x.lineTo(5.5, y - 0.3); x.lineTo(1, y + 3); x.closePath(); x.fill();
  }
  return (CHEVRON_SPR[rank] = c);
}
// Solid round particle sprites (smoke, fire, bubbles), one cached 32px canvas per colour; drawn scaled with drawImage.
const DOT_SPR = {};
function dotSprite(color) {
  let c = DOT_SPR[color];
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'); x.fillStyle = color; x.beginPath(); x.arc(16, 16, 15.5, 0, Math.PI * 2); x.fill();
  return (DOT_SPR[color] = c);
}
