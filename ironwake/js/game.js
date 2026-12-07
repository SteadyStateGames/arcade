'use strict';
/* IRONWAKE — core simulation and world rendering. */

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const TEAM = [
  { name: 'Tidewatch', color: '#4fd0ff', dark: '#1d6f94', hullColor: 1, roof: '#5f6b33', roof2: '#7b8a3f', flag: '#3fb6ff' },
  { name: 'Armada', color: '#ff5d4f', dark: '#8f2a22', hullColor: 3, roof: '#5b6268', roof2: '#7a838b', flag: '#ff4a3d' },
];

/* ---------- design helpers ---------- */
// mounts of a design = its hull's mounts at the design's tier
function designMounts(d) { return hullTier(d.hull, d.tier === 'auto' ? 1 : d.tier).mounts; }
function designValid(d, tech) {
  const h = HULLS[d.hull]; if (!h) return false;
  if (designStats(d).speed <= 0) return false;   // too much armor for the engine
  if (tech && !tech.has(d.hull)) return false;
  if (tech && (!tech.has(d.engine || 'diesel') || !tech.has(d.armor || 'none'))) return false;
  return designMounts(d).every((mt, i) => {
    const wk = d.w[i] || 'none';
    if (!WEAPONS[wk] || !fits(wk, mt.t, d.hull)) return false;
    if (tech && wk !== 'none' && !tech.has(wk)) return false;
    return true;
  });
}
const DOMAIN_KEYS = ['sea', 'sub', 'air', 'shore'];
function designStats(d) {
  const h = HULLS[d.hull] || HULLS.corvette, tier = Math.min(d.tier === 'auto' ? 1 : clampTier(d.tier), h.tiers.length), T = h.tiers[tier - 1];
  const E = ENGINES[d.engine] || ENGINES.diesel, A = ARMORS[d.armor] || ARMORS.none;
  let hp = T.hp, cost = Math.round(T.cost * (1 + E.pct + A.pct)), range = 0, heal = 0, sight = BASE_SIGHT, stealth = false;
  let radar = false, sonar = h.domain === 'sub';   // subs carry their own hydrophones
  let plateArmor = 0, slow = 1, spdLoss = 0, jam = 0, flares = 0;
  const vs = { sea: 0, sub: 0, air: 0, shore: 0 }, rng = { sea: 0, sub: 0, air: 0, shore: 0 };
  T.mounts.forEach((mt, i) => {
    const w = WEAPONS[d.w[i] || 'none'] || WEAPONS.none;
    cost += w.cost;
    if (w.hpBonus) hp += w.hpBonus;
    if (w.heal) heal += w.heal;
    if (w.sight) sight += w.sight;
    if (w.radar) radar = true;
    if (w.sonar) sonar = true;
    if (w.stealth) stealth = true;
    if (w.armor) plateArmor += w.armor;
    if (w.slow) slow *= 1 - w.slow;
    if (w.spd) spdLoss += w.spd;
    if (w.jam) jam = Math.max(jam, w.jam);
    if (w.flares) flares += w.flares;
    if (w.dmg) {
      const v = w.dmg * (w.barrels || 1) * (w.salvo || 1) / w.reload;
      const wr = Math.round(w.range);
      for (const k of DOMAIN_KEYS) if (hitMul(w, k)) { vs[k] += v * hitMul(w, k); rng[k] = Math.max(rng[k], wr); }
      range = Math.max(range, wr);
    }
  });
  for (const k of DOMAIN_KEYS) vs[k] = Math.round(vs[k]);
  if (A.hpPct) hp = Math.round(hp * (1 + A.hpPct));
  const build = Math.round(((T.build + cost / 40) * 0.5 + 1) * 10) / 10;   // 50% shorter + 1s
  const blind = DOMAIN_KEYS.filter(k => !vs[k]);
  const baseReq = Math.max(tier, h.base || 1, E.base || 1, A.base || 1, ...T.mounts.map((mt, i) => (WEAPONS[d.w[i] || 'none'] || WEAPONS.none).base || 1));
  let raid = 0; for (let i = 0; i < T.mounts.length; i++) { const w2 = WEAPONS[d.w[i] || 'none']; if (w2 && w2.raid) raid += w2.raid; }
  return { raid, hp, cost, dps: vs.sea, bdps: vs.shore, vs, rng, range, speed: Math.round((T.speed * SPEED_MUL + E.flat) * slow) - spdLoss, heal, build, blind, domain: h.domain, vision: sight, armor: A.armor + plateArmor, jam, flares, baseReq, tier, radar, sonar, stealth, mounts: T.mounts };
}
// Stat bars as whole numbers 0-7, the same everywhere (hover cards, Shipwright, Library).
//  power: overall strength. Parts are priced per supply, so cost is the fair measure: log scale, ~60 -> 1 bar, ~1800 -> 7.
//  ship / air / sub: what share of the design's damage goes at each target, so a flak boat is 7 Air
//    while a battleship splits its bars (its Power and Bunker tier show it is far stronger).
//  sense: sight above the base, plus 1 each for radar and sonar.
function designLevels(d) {
  const st = designStats(d);
  const ship = st.vs.sea + st.vs.shore * 0.25, air = st.vs.air, sub = st.vs.sub, tot = ship + air + sub;
  const share = v => v > 0 ? clamp(Math.round(7 * v / tot), 1, 7) : 0;
  return {
    power: clamp(1 + Math.round(6 * Math.log(Math.max(60, st.cost) / 60) / Math.log(30)), 1, 7),
    ship: share(ship), air: share(air), sub: share(sub),
    sense: clamp(1 + Math.round((st.vision - BASE_SIGHT) / 40) + (st.radar ? 1 : 0) + (st.sonar && st.domain !== 'sub' ? 1 : 0), 1, 7),
    tier: st.baseReq,
  };
}
const LEVEL_ROWS = [['power', 'Power', '#ffd36b'], ['ship', 'Ship', '#9fd8ff'], ['air', 'Air', '#ffe27a'], ['sub', 'Sub', '#7fe8dc'], ['sense', 'Sense', '#c9a8ff']];
function sanitizeDesign(d) {
  d = d || {};
  if (d.hull === 'bomber') d = Object.assign({}, d, { hull: 'carpet' });
  const h = HULLS[d.hull] || HULLS.corvette;
  const auto = d.tier === 'auto';
  const out = { name: String(d.name || h.name).slice(0, 18), hull: HULLS[d.hull] ? d.hull : 'corvette', tier: auto ? 'auto' : clampTier(d.tier || 1), engine: ENGINES[d.engine] ? d.engine : 'diesel', armor: ARMORS[d.armor] ? d.armor : 'none', w: [] };
  const legacy = k => (k in LEGACY_PARTS ? LEGACY_PARTS[k] : k);
  if (auto) out.wAll = (d.wAll || d.w || []).map(legacy).filter(k => WEAPONS[k] && k !== 'none');
  designMounts(out).forEach((mt, i) => {
    let w = auto ? fitFrom(out.wAll, mt.t, i, null, out.hull) : d.w && legacy(d.w[i]); if (!WEAPONS[w] || !fits(w, mt.t, out.hull)) w = 'none';
    out.w.push(w);
  });
  return out;
}
// pick the i-th fitting for a mount from a wish list (falls back to the first that fits)
function fitFrom(list, t, i, ok, hull) { ok = ok || list; if (list[i] && fits(list[i], t, hull) && ok.includes(list[i])) return list[i]; return ok.find(k => fits(k, t, hull)) || 'none'; }
// an AI "auto" design resolved to a concrete tier: extra mounts are filled from its wish list
function resolveTier(d, tier) {
  const list = d.wAll || d.w; tier = clampTier(tier);
  const mounts = hullTier(d.hull, tier).mounts, used = {};
  const ok = list.filter(k => (WEAPONS[k].base || 1) <= tier);
  const w = mounts.map((mt, i) => fitFrom(list, mt.t, i, ok));
  return sanitizeDesign({ name: d.name + (tier > 1 ? ' ' + TIER_NAMES[tier - 1] : ''), hull: d.hull, tier, engine: d.engine, armor: d.armor, w });
}
const artTier = d => d.tier === 'auto' ? 1 : clampTier(d.tier || 1);
function hullArt(h, colorIdx, key, tier) {
  const a = key && IMG.hullArt && IMG.hullArt[key], im = a && a[tier] && a[tier][colorIdx];
  if (im && im.naturalWidth) return im;
  return h.art ? IMG.air[h.art] && IMG.air[h.art][colorIdx] : IMG.hull[colorIdx][h.sprite];
}
function hullShadow(h, key, tier) {
  const a = key && IMG.hullShadow && IMG.hullShadow[key], im = a && a[tier];
  if (im && im.naturalWidth) return im;
  return h.art ? IMG.airShadow[h.art] : IMG.shadow[h.sprite];
}

/* ---------- drawing a ship model (world + UI previews) ---------- */
function mountScale(hullKey, mt, wkey, base) {
  const w = WEAPONS[wkey] || SHORE_GUNS[wkey];
  if (mt === 'A' || mt === 'U') return base * 0.8;
  if (w.size === 'L') return base * (hullKey === 'dreadnought' ? 0.8 : 0.66);
  return base * (mt === 'L' ? 1.15 : 1);
}
const FIXED_WEAPONS = new Set(['vls', 'rockets', 'torpedo', 'sam', 'depth', 'heavytorp', 'subcruise', 'gunpod', 'aam', 'bombs', 'airtorp', 'hedgehog', 'cruise', 'wakehoming', 'hetorp', 'hunter', 'subsam', 'hebomb', 'sam2', 'heavydepth', 'swarmtorp', 'hehtorp', 'subsam2', 'heavygun', 'heavyrockets', 'heavybomb']);
// guns that only shore buildings use (not fittable)
const SHORE_GUNS = { twinnaval: { name: 'Twin Naval Gun', slots: ['L'], size: 'L', art: 2 } };
function drawWeapon(ctx, wkey, colorIdx, x, y, ang, s, frame, t) {
  const w = WEAPONS[wkey] || SHORE_GUNS[wkey]; if (!w || wkey === 'none') return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  if (w.art) {
    const art = CANNON_ART[w.art];
    const im = IMG.cannon[colorIdx][w.art][Math.min(frame | 0, art.frames - 1)];
    if (im && im.naturalWidth) ctx.drawImage(im, -art.px * s, -art.py * s, art.size * s, art.size * s);
    if (wkey === 'railgun') { const k2 = s / 0.62; ctx.fillStyle = '#5fd0ff'; ctx.fillRect(-3.5 * k2, 2 * k2, 1.5 * k2, 16 * k2); ctx.fillRect(2 * k2, 2 * k2, 1.5 * k2, 16 * k2); }
    if (wkey === 'lmg') { const k2 = s / 0.62; ctx.fillStyle = '#20251c'; ctx.fillRect(-1 * k2, 2 * k2, 2 * k2, 10 * k2); }
    if (wkey === 'rotary') { const k2 = s / 0.62; ctx.fillStyle = '#20251c'; ctx.beginPath(); ctx.arc(0, 0, 3.4 * k2, 0, TAU); ctx.fill(); ctx.fillStyle = '#e8c23a'; ctx.beginPath(); ctx.arc(0, 0, 1.4 * k2, 0, TAU); ctx.fill(); }
    if (wkey === 'heavyflak') { const k2 = s / 0.62; ctx.fillStyle = '#e8c23a'; ctx.fillRect(-3 * k2, -3 * k2, 6 * k2, 6 * k2); ctx.fillStyle = '#20251c'; ctx.fillRect(-1.5 * k2, -1.5 * k2, 3 * k2, 3 * k2); }
    if (wkey === 'howitzer') { const k2 = s / 0.62; ctx.fillStyle = '#e8c23a'; ctx.fillRect(-4 * k2, 10 * k2, 8 * k2, 2.5 * k2); ctx.fillRect(-4 * k2, 18 * k2, 8 * k2, 2.5 * k2); }
    if (wkey === 'flakgun') { ctx.fillStyle = '#e8c23a'; ctx.fillRect(-2 * s / 0.62, -2 * s / 0.62, 4 * s / 0.62, 4 * s / 0.62); }
  } else if (IMG.parts && IMG.parts[wkey] && IMG.parts[wkey].naturalWidth) {
    // pixel-art part sprite: authored at 2px per mount unit, forward = +y; radar arrays turn slowly
    const im = IMG.parts[wkey], k = s / 0.62;
    if (WEAPONS[wkey] && WEAPONS[wkey].radar) ctx.rotate((t || 0) * 1.6);
    ctx.drawImage(im, -im.width / 4 * k, -im.height / 4 * k, im.width / 2 * k, im.height / 2 * k);
    if (wkey === 'jammer') { ctx.fillStyle = '#b38cff'; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(0, 0, (2 + 1.5 * Math.abs(Math.sin((t || 0) * 3))) * k, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  } else {
    const k = s / 0.62;
    ctx.scale(k, k);
    const body = colorIdx === 3 ? '#59616a' : colorIdx === 2 ? '#56603a' : '#6f7d35';
    const edge = '#1b2018';
    if (wkey === 'torpedo' || wkey === 'heavytorp' || wkey === 'hetorp' || wkey === 'hunter' || wkey === 'swarmtorp' || wkey === 'hehtorp') {
      const L = wkey === 'heavytorp' || wkey === 'hehtorp' ? 20 : 16;
      if (wkey === 'swarmtorp') { ctx.fillStyle = edge; ctx.fillRect(-9, -6, 18, L + 2); ctx.fillStyle = body; for (let q = 0; q < 4; q++) ctx.fillRect(-8 + q * 4, -5, 3, L); }
      ctx.fillStyle = edge; ctx.fillRect(-6, -6, 12, L + 2);
      ctx.fillStyle = body; ctx.fillRect(-5, -5, 4, L); ctx.fillRect(1, -5, 4, L);
      ctx.fillStyle = wkey === 'hetorp' || wkey === 'hehtorp' ? '#d64535' : wkey === 'hunter' ? '#5fd0ff' : '#c9b25a'; ctx.fillRect(-4.5, L - 7, 3, 2); ctx.fillRect(1.5, L - 7, 3, 2);
    } else if (wkey === 'rockets' || wkey === 'heavyrockets') {
      ctx.fillStyle = edge; ctx.fillRect(-7, -6, 14, 13);
      ctx.fillStyle = body; ctx.fillRect(-6, -5, 12, 11);
      ctx.fillStyle = '#d64535';
      for (const [a, b] of [[-3, -2], [3, -2], [-3, 3], [3, 3]]) { ctx.beginPath(); ctx.arc(a, b, 1.7, 0, TAU); ctx.fill(); }
    } else if (wkey === 'crane') {
      ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e0b030'; ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, TAU); ctx.fill();
      ctx.rotate(Math.sin((t || 0) * 0.8) * 0.9);
      ctx.fillStyle = '#e0b030'; ctx.fillRect(-1.5, 0, 3, 15);
      ctx.fillStyle = '#222'; ctx.fillRect(-1, 15, 2, 3);
    } else if (/^lightar/.test(wkey) || wkey === 'airL' || wkey === 'subL') {
      ctx.fillStyle = edge; ctx.fillRect(-8, -5, 16, 10);
      ctx.fillStyle = '#7d858c'; ctx.fillRect(-7, -4, 14, 8);
      ctx.fillStyle = '#9aa3a9'; ctx.fillRect(-7, -4, 14, 2);
    } else if (wkey === 'vls' || wkey === 'sam' || wkey === 'sam2') {
      ctx.fillStyle = edge; ctx.fillRect(-11, -9, 22, 18);
      ctx.fillStyle = body; ctx.fillRect(-10, -8, 20, 16);
      ctx.fillStyle = wkey !== 'vls' ? '#d8dcd6' : '#20251c';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) ctx.fillRect(-8 + i * 6, -6 + j * 7, 4, 5);
      if (wkey !== 'vls') { ctx.fillStyle = wkey === 'sam2' ? '#e8c23a' : '#d64535'; for (let i = 0; i < 3; i++) ctx.fillRect(-7 + i * 6, -5, 2, 2); }
    } else if (wkey === 'cruise') {
      ctx.fillStyle = edge; ctx.fillRect(-12, -10, 24, 20);
      ctx.fillStyle = body; ctx.fillRect(-11, -9, 22, 18);
      ctx.fillStyle = '#d8dcd6'; ctx.fillRect(-9, -7, 7, 14); ctx.fillRect(2, -7, 7, 14);
      ctx.fillStyle = '#d64535'; ctx.fillRect(-9, -7, 7, 3); ctx.fillRect(2, -7, 7, 3);
    } else if (wkey === 'jammer') {
      ctx.fillStyle = edge; ctx.fillRect(-10, -8, 20, 16);
      ctx.fillStyle = '#4f5a63'; ctx.fillRect(-9, -7, 18, 14);
      ctx.fillStyle = '#7fb0c8'; for (let i = 0; i < 3; i++) ctx.fillRect(-7 + i * 5, -5, 3, 10);
      ctx.fillStyle = '#b38cff'; ctx.beginPath(); ctx.arc(0, 0, 2 + 1.5 * Math.abs(Math.sin((t || 0) * 3)), 0, TAU); ctx.fill();
    } else if (wkey === 'tordef' || wkey === 'ciws' || wkey === 'twinciws') {
      if (wkey === 'twinciws') { ctx.translate(-5, 0); for (let q = 0; q < 2; q++) { ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(q * 10, 0, 5.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#d8dcd6'; ctx.beginPath(); ctx.arc(q * 10, 0, 4.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#20251c'; ctx.fillRect(q * 10 - 1.2, 0, 2.4, 8); } ctx.restore(); return; }
      ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d8dcd6'; ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, TAU); ctx.fill();
      ctx.fillStyle = wkey === 'tordef' ? '#3f7fb8' : '#20251c'; ctx.fillRect(-1.5, 0, 3, 9);
    } else if (wkey === 'flares' || wkey === 'flares2') {
      ctx.fillStyle = edge; ctx.fillRect(-3.5, -6, 7, 12);
      ctx.fillStyle = '#e07a2a'; ctx.fillRect(-2.5, -5, 5, 10);
      ctx.fillStyle = '#ffd36b'; ctx.fillRect(-1, -4, 2, 2); ctx.fillRect(-1, 0, 2, 2);
    } else if (wkey === 'hedgehog') {
      ctx.fillStyle = edge; ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = '#3d4246'; ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = '#c9b25a'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) ctx.fillRect(-5.5 + i * 4.5, -5.5 + j * 4.5, 2, 2);
    } else if (wkey === 'wakehoming') {
      ctx.fillStyle = edge; ctx.fillRect(-6, -6, 12, 24);
      ctx.fillStyle = '#2b3036'; ctx.fillRect(-5, -5, 4, 22); ctx.fillRect(1, -5, 4, 22);
      ctx.fillStyle = '#5fd0ff'; ctx.fillRect(-4.5, 13, 3, 2); ctx.fillRect(1.5, 13, 3, 2);
    } else if (wkey === 'hebomb' || wkey === 'heavybomb') {
      ctx.fillStyle = edge; ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 9.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5a6068'; ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 8.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8c23a'; ctx.fillRect(-5, -8, 10, 1.6); ctx.fillStyle = '#d64535'; ctx.fillRect(-1, 7, 2, 2);
    } else if (/^heavyar/.test(wkey) || wkey === 'airH' || wkey === 'subH') {
      ctx.fillStyle = edge; ctx.fillRect(-12, -9, 24, 18);
      ctx.fillStyle = '#6f777e'; ctx.fillRect(-11, -8, 22, 16);
      ctx.fillStyle = '#8f989f'; ctx.fillRect(-11, -8, 22, 3); ctx.fillRect(-11, -1, 22, 2);
    } else if (wkey === 'depth' || wkey === 'heavydepth') {
      ctx.fillStyle = edge; ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = '#3d4246';
      for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { ctx.beginPath(); ctx.arc(a, b, 2.6, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#e8c23a'; ctx.fillRect(-1, -1, 2, 2);
    } else if (wkey === 'subcruise' || wkey === 'subsam' || wkey === 'subsam2') {
      ctx.fillStyle = edge; ctx.fillRect(-6, -8, 12, 16);
      ctx.fillStyle = wkey === 'subcruise' ? '#3d4246' : '#d8dcd6'; ctx.fillRect(-5, -7, 4, 6); ctx.fillRect(1, -7, 4, 6); ctx.fillRect(-5, 1, 4, 6); ctx.fillRect(1, 1, 4, 6);
    } else if (wkey === 'gunpod' || wkey === 'heavygun') {
      ctx.fillStyle = edge; ctx.fillRect(-2.5, -6, 5, 14);
      ctx.fillStyle = '#3d4246'; ctx.fillRect(-1.5, -5, 3, 12);
      ctx.fillStyle = '#e8c23a'; ctx.fillRect(-1, 7, 2, 2);
    } else if (wkey === 'aam') {
      ctx.fillStyle = '#e9ece6'; ctx.fillRect(-1.6, -7, 3.2, 15);
      ctx.fillStyle = '#d64535'; ctx.fillRect(-1.6, 6, 3.2, 3);
    } else if (wkey === 'bombs') {
      ctx.fillStyle = edge; ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4a4f3a'; ctx.beginPath(); ctx.ellipse(0, 0, 3.2, 7, 0, 0, TAU); ctx.fill();
    } else if (wkey === 'airtorp') {
      ctx.fillStyle = edge; ctx.fillRect(-2.5, -9, 5, 18);
      ctx.fillStyle = body; ctx.fillRect(-1.5, -8, 3, 16);
      ctx.fillStyle = '#c9b25a'; ctx.fillRect(-1.5, 6, 3, 2);
    }
  }
  ctx.restore();
}
// Draw full unit (body + mounts). ang = heading (sprite space). turretAngs optional (absolute).
function drawShipModel(ctx, design, x, y, scale, ang, colorIdx, turretAngs, frames, opts) {
  const h = HULLS[design.hull];
  const mounts = (opts && opts.mounts) || designMounts(design);
  const tier = artTier(design), im = opts && opts.art && opts.art.naturalWidth ? opts.art : hullArt(h, colorIdx, design.hull, tier);
  const baseA = opts && opts.alpha != null ? opts.alpha : 1;
  const air = h.domain === 'air';
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  if (opts && opts.shadow) {
    const sh = opts.artShadow && opts.artShadow.naturalWidth ? opts.artShadow : hullShadow(h, design.hull, tier);
    const off = air ? 16 : 4;
    if (sh && sh.naturalWidth) {
      ctx.save(); ctx.rotate(-ang); ctx.translate(off * 0.7, off); ctx.rotate(ang);
      ctx.globalAlpha = (air ? 0.22 : 0.35) * baseA; ctx.drawImage(sh, -64 * scale, -64 * scale, 128 * scale, 128 * scale);
      ctx.restore();
    }
  }
  ctx.globalAlpha = baseA;
  if (im && im.naturalWidth) ctx.drawImage(im, -64 * scale, -64 * scale, 128 * scale, 128 * scale);
  if (opts && opts.flash > 0) {   // hit flash: the cached white silhouette, strong for ~60ms then fading
    const wi = whiteSil(im);
    if (wi) { ctx.globalAlpha = Math.min(1, opts.flash / 0.06) * 0.75 * baseA; ctx.drawImage(wi, -64 * scale, -64 * scale, 128 * scale, 128 * scale); }
  }
  ctx.restore();
  const c = Math.cos(ang), s = Math.sin(ang);
  ctx.save(); ctx.globalAlpha = baseA;
  for (let i = 0; i < mounts.length; i++) {
    const m = mounts[i], wk = design.w[i] || 'none'; if (wk === 'none') continue;
    const lx = (m.x - 64) * scale, ly = (m.y - 64) * scale;
    const wx = x + lx * c - ly * s, wy = y + lx * s + ly * c;
    // turretAngs / frames: plain arrays, or a unit's live mount list (read .ang / .frame directly, no per-frame copies)
    const tv = turretAngs ? turretAngs[i] : null, ta = tv == null ? ang : typeof tv === 'number' ? tv : tv.ang;
    const fv = frames ? frames[i] : 0, fr = typeof fv === 'number' ? fv : fv ? fv.frame : 0;
    const fixed = WEAPONS[wk].passive || FIXED_WEAPONS.has(wk) || m.t === 'A' || m.t === 'U';
    drawWeapon(ctx, wk, colorIdx, wx, wy, fixed ? ang : ta, mountScale(design.hull, m.t, wk, scale / SHIP_SCALE * 0.62), fr, opts && opts.t);
  }
  if (h.art === 'heli' && IMG.rotor && IMG.rotor.naturalWidth) {
    const rx = x + 0 * c - (64 - 64) * s, ry = y;
    ctx.translate(rx + (-2 * scale) * -s, ry + (-2 * scale) * c);
    ctx.rotate(((opts && opts.t) || 0) * 22);
    ctx.drawImage(IMG.rotor, -64 * scale * 1.05, -64 * scale * 1.05, 128 * scale * 1.05, 128 * scale * 1.05);
  }
  ctx.restore();
}

const FX_CAP = 600, SOFT_FX = { smoke: 1, puff: 1, dust: 1, water: 1, debris: 1, spark: 1, bubble: 1, fire: 1 };
// in-place list compaction (keeps the same array: no new arrays every frame)
function keepLive(a) { let n = 0; for (let i = 0; i < a.length; i++) if (a[i].t > 0) a[n++] = a[i]; a.length = n; return a; }
function keepAlive(a) { let n = 0; for (let i = 0; i < a.length; i++) if (!a[i].dead) a[n++] = a[i]; a.length = n; return a; }

/* ---------- Game ---------- */
// pixel icon maps for Game.icon(): '#' = main colour, 'o' = accent
const PIXEL_ICONS = {
  sub: { color: '#7fd0e8', alt: '#d8f6ff', map: ['...##....', '...#.....', '...#.....', '...#.....', '.#######.', '##o##o###', '#########', '.#######.'] },
  air: { color: '#ffe27a', alt: '#fff6c8', map: ['.....#.....', '....#o#....', '###########', '.####o####.', '.....#.....', '....###....'] },
  hold: { color: '#ffd36b', alt: '#fff1b8', map: ['...###...', '...#.#...', '...###...', '....#....', '.#######.', '....#....', '#...#...#', '##..#..##', '.##.#.##.', '..#####..'] },
  crit: { color: '#ffb02a', map: ['....###...###', '......#...#..', '#.#.###...###', '.#..#.......#', '#.#.###.#.###'] },   // x2.5
  // campaign chart
  lock: { color: '#8fa4b2', alt: '#26323a', map: ['..###..', '.#...#.', '.#...#.', '#######', '###o###', '###o###', '#######'] },
  boss: { color: '#ff5d4f', alt: '#ffd36b', map: ['#.o.o.#', '#######', '#.###.#', '#######', '.#####.', '.#.#.#.'] },
  twist: { color: '#ffb02a', alt: '#fff1b8', map: ['...##', '..##.', '.##..', '#####', '..##.', '.##..', '##...'] },
  star: { color: '#ffd36b', alt: '#fff1b8', map: ['...#...', '..#o#..', '#######', '.#####.', '..###..', '.##.##.', '##...##'] },
  starOff: { color: '#3a4650', map: ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '##...##'] },
  vstar: { color: '#ff8a5a', alt: '#ffd0b8', map: ['...#...', '..#o#..', '#######', '.#####.', '..###..', '.##.##.', '##...##'] },
  medal: { color: '#ffd36b', alt: '#c84a3a', map: ['.o...o.', '..o.o..', '..###..', '.#####.', '.#####.', '..###..'] },
  stun: { color: '#9fb4ff', alt: '#e8eeff', map: ['#....##..', '.#..##...', '..#oo....', '..oo#....', '.##o.#...', '##....#..', '#......#.'] },   // blackout (Hammerfall)
  tide: { color: '#ff6a5a', alt: '#ffd0c8', map: ['...##.....##..', '..#oo#...#oo#.', '.#...#..#...##', '#.....##......', '..##.....##...', '.#oo#...#oo#..', '#....###....##'] },   // Rising Tide (overtime)
};
const Game = {
  running: false, paused: false, G: null, onEnd: null,

  start(cfg) {
    const lanes = cfg.lanes || LANES;
    const laneY = [];
    for (let i = 0; i < lanes; i++) laneY.push(FIELD_TOP + (i + 0.5) * (FIELD_BOT - FIELD_TOP) / lanes);
    const G = this.G = {
      cfg, lanes, laneY, laneH: (FIELD_BOT - FIELD_TOP) / lanes,
      time: 0, ships: [], projs: [], missiles: [], fx: [], wrecks: [], texts: [], tracers: [], sinkers: [], bossStrike: null,
      shake: 0, over: false, overT: 0, result: null, tipT: 0, tipI: 0, banner: null,
      bossT: cfg.bossFirst || 0, bossAlive: false, flash: 0, uid: 1, ev: [], vis: [{ src: [], surf: [], air: [], airStealth: [], sub: [] }, { src: [], surf: [], air: [], airStealth: [], sub: [] }],
    };
    // Full rules (Full skirmish and online): faster sailing + building so fleets meet sooner (FULL_PACE)
    const fullPace = cfg.rules === 'full' || (cfg.mode === 'online' && cfg.rules !== 'classic');
    G.paceSpeed = fullPace ? FULL_PACE.speed : 1; G.paceBuild = fullPace ? FULL_PACE.build : 1;
    G.specialOn = cfg.special != null ? !!cfg.special : false;   // Barrage removed (user's call); only on when a config asks
    G.barrages = [];
    G.sides = [0, 1].map(i => this.makeSide(i, cfg.sides[i]));
    G.sides.forEach(side => side.crew.forEach(c => { c.slotsOpen = this.slotCount(side); }));   // slots open at the start are ready at once
    // every side starts with a General Factory; then mission prebuilt structures
    G.sides.forEach(side => {
      if (side.coop) side.crew.forEach((c, ci) => {
        const own = side.pads.map((p, k) => k).filter(k => side.pads[k].owner === ci);
        this.placeBuilding(side, own[own.length - 1], 'factory', true);
        c.cursor = own[0];
      });
      else this.placeBuilding(side, 12, 'factory', true);
      if (side.aiProfile) this.retier(side);
    });
    cfg.sides.forEach((sc, i) => (sc.prebuilt || []).forEach(([kind, lvl, pad]) => {
      const side = G.sides[i];
      if (!BUILDINGS[kind]) return;
      const order = kind === 'gun' || kind === 'flak' ? [2, 3, 1, 4, 0, 5, 6, 7, 8, 9] : [10, 11, 13, 14, 15, 6, 7, 8, 9, 0, 5];
      const pi = pad != null && side.pads[pad] && !side.pads[pad].b ? pad : order.find(p => !side.pads[p].b);
      if (pi != null) { const b = this.placeBuilding(side, pi, kind, true); b.lvl = lvl; }
    }));
    G.sides.forEach((s, i) => { if (s.aiProfile) s.ai = new AI(this, s, s.aiProfile); });
    this.bg = makeBackground(G);
    this.running = true; this.paused = false;
    G.tips = cfg.tutorial ? [] : cfg.tips || [];
    if (G.tips.length) G.banner = { text: G.tips[0], t: 11 };
    G.bossDef = BOSSES[cfg.boss || 'leviathan'] || BOSS;
    G.sides.forEach(s => { s.hq.noArty = !!s.aiProfile; });
    G.tut = cfg.tutorial ? { i: 0 } : null;
    if (G.tut) G.sides[0].tutLane0 = G.sides[0].lane;
    G.ot = this.overtimeRule(cfg); G.otMul = 1; G.otInc = 1; G.otOn = false;
    MUSIC.set(cfg.music || 'battle');
  },

  // Rising Tide: which overtime rule this match uses (null = none). Same rule for both sides.
  overtimeRule(cfg) {
    let ot = cfg.overtime;
    if (ot === undefined) ot = cfg.objective === 'survive' ? null : cfg.mode === 'campaign' ? (CAMPAIGN[cfg.mission] || {}).overtime : cfg.rules === 'classic' ? OVERTIME.classic : null;   // Full rules: no overtime (user's call)
    if (ot == null || ot === false) return null;
    return typeof ot === 'number' ? Object.assign({}, cfg.rules === 'classic' ? OVERTIME.classic : OVERTIME.full, { at: ot }) : ot;
  },
  // both bunkers sunk on the same frame (the Rising Tide floods both alike): the less-sunk bunker wins,
  // then the side that sank more, then the side that lost fewer
  tieWinner(f0, f1) {
    if (Math.abs(f0 - f1) > 1e-6) return f0 > f1 ? 0 : 1;
    const [a, b] = this.G.sides.map(s => s.stats);
    if (a.sunk !== b.sunk) return a.sunk > b.sunk ? 0 : 1;
    return a.lost <= b.lost ? 0 : 1;
  },
  updateOvertime(dt) {
    const G = this.G, ot = G.ot;
    if (!ot || G.over || G.time <= ot.at) return;
    const min = (G.time - ot.at) / 60;
    if (!G.otOn) { G.otOn = true; G.alert = { text: 'RISING TIDE — BUNKERS FLOODING', t: 3.5 }; this.sfx('notify'); this.sfx('charge'); }
    G.otMul = 1 + ot.dmgPerMin * min;
    G.otInc = 1 + ot.incomePerMin * min;
    for (const side of G.sides) if (side.hq.hp > 0) side.hq.hp -= side.hq.maxhp * ot.drain * (1 + min) * dt;
  },

  makeSide(i, sc) {   // (side.special: Barrage charge, filled by damage dealt)
    const dir = i === 0 ? 1 : -1;
    const mx = x => i === 0 ? x : W - x;
    const rows = []; for (let r = 0; r < 6; r++) rows.push(FIELD_TOP + (r + 0.5) * (FIELD_BOT - FIELD_TOP) / 6);
    const pads = [];
    if (sc.coopDesigns) {
      // co-op: 4 columns x 6 rows with the bunker in a gap in the middle; top half = player 1 (12 pads), bottom half = player 2 (12 pads)
      const cols = [mx(300), mx(240), mx(100), mx(40)];
      rows.forEach((y, r) => cols.forEach((x, c) => pads.push({ x, y, b: null, coastal: c === 0, owner: r < 3 ? 0 : 1 })));
    } else {
      rows.forEach(y => pads.push({ x: mx(282), y, b: null, coastal: true }));
      [0, 1, 4, 5].forEach(r => pads.push({ x: mx(180), y: rows[r], b: null }));
      rows.forEach(y => pads.push({ x: mx(76), y, b: null }));
    }
    const side = {
      i, dir, human: !!sc.human, name: sc.name || TEAM[i].name, supply: sc.supply ?? START_SUPPLY, pads,
      lane: 0, cursor: 0, designs: sc.designs.slice(0, FLEET_SLOTS).map(sanitizeDesign), designCd: new Array(FLEET_SLOTS).fill(0), refit: new Array(FLEET_SLOTS).fill(0), slotsOpen: START_SLOTS,
      tech: new Set(sc.tech || ALL_TECH), missileCd: {},
      incomeMul: sc.incomeMul || 1, hpMod: sc.hpMul || 1, dmgMod: sc.dmgMul || 1, aiProfile: sc.ai || null, ai: null, buildings: [], queue: [],
      baseLvl: sc.baseLvl || 1, maxBase: sc.maxBase || BASE.hp.length, baseUpT: 0, research: { done: {}, cur: null }, coop: !!sc.coopDesigns, hqBase: Math.round((sc.hq || HQ.hp) * BUNKER_HP_MUL * BASE.hp[0] / BASE.hp[(sc.baseLvl || 1) - 1]), airLine: null,
      stats: { launched: 0, sunk: 0, lost: 0, missiles: 0, built: 0, earned: 0 }, color: TEAM[i],
      perks: sc.perks || null,   // campaign Refit Yard perks (player only): {id: value}
    };
    // Each player commanding this side is a "crew" with its own designs, refits, lane and pad cursor.
    // side.designs / side.lane / ... read and write the active crew (side.ac); co-op adds a second crew.
    const mid = Math.floor((this.G.lanes - 1) / 2);
    const mkCrew = (designs, lane) => ({ designs: designs.slice(0, FLEET_SLOTS).map(sanitizeDesign), designCd: new Array(FLEET_SLOTS).fill(0), refit: new Array(FLEET_SLOTS).fill(0), slotsOpen: START_SLOTS, lane, cursor: 0, airLine: null });
    const crew = [mkCrew(sc.designs, mid)];
    if (sc.coopDesigns) crew.push(mkCrew(sc.coopDesigns, Math.min(this.G.lanes - 1, mid + 2)));
    for (const k of CREW_KEYS) delete side[k];
    side.crew = crew; side.ac = 0;
    for (const k of CREW_KEYS) Object.defineProperty(side, k, { get() { return this.crew[this.ac][k]; }, set(v) { this.crew[this.ac][k] = v; }, enumerable: true, configurable: true });
    side.dlib = [].concat(...crew.map(c => c.designs));   // every design this side has used (stable indices for online sync)
    const hqHp = Math.round((sc.hq || HQ.hp) * BUNKER_HP_MUL);
    side.hq = { kind: 'hq', side: i, aang: i === 0 ? -Math.PI / 2 : Math.PI / 2, acd: 0, aim: null, x: mx(sc.coopDesigns ? 170 : 180), y: (FIELD_TOP + FIELD_BOT) / 2, r: 64, hp: hqHp, maxhp: hqHp, lvl: side.baseLvl, cds: [0, 0], angs: [0, 0], tgt: [null, null], build: 0, isB: true, flash: 0, id: this.G.uid++ };
    side.buildings.push(side.hq);
    return side;
  },

  // run fn with a side's crew c active (co-op: each player has their own designs/lane)
  withCrew(side, c, fn) { const old = side.ac; side.ac = clamp(c | 0, 0, side.crew.length - 1); try { return fn(); } finally { side.ac = old; } },
  localCrew: 0,
  // --- queries ---
  enemyOf(side) { return this.G.sides[1 - side.i]; },
  siloLevel(side) { let l = 0; for (const b of side.buildings) if (b.kind === 'silo' && b.build <= 0) l = Math.max(l, b.lvl); return l; },
  siloCount(side) { return side.buildings.filter(b => b.kind === 'silo' && b.build <= 0).length; },
  income(side) {
    let inc = HQ.income;
    let rigs = 0; for (const b of side.buildings) if (b.kind === 'rig' && b.build <= 0) rigs += BUILDINGS.rig.income[b.lvl - 1];
    inc += rigs * (1 + this.perk(side, 'oil'));
    return inc * side.incomeMul * (this.G.cfg.incomeMul || 1) * (this.G.otInc || 1) + (this.forward(side) ? FORWARD_BONUS : 0);   // Classic rules (and the Rising Tide) pay both sides more
  },
  // a unit of yours past the middle of the map pays the forward bonus
  forward(side) { const G = this.G, mid = W / 2; for (const u of G.ships) if (!u.dead && u.side === side.i && (u.x - mid) * side.dir + (u.len || 0) * 0.5 > 0) return true; return false; },   // the bow counts
  ownsPad(side, p) { return !side.coop || p.owner == null || p.owner === side.ac; },
  perk(side, id) { return (side.perks && side.perks[id]) || 0; },
  slotCount(side) {
    let l = 0;
    for (const b of side.buildings) if (b.kind === 'bureau' && this.ownsPad(side, side.pads[b.pad])) l = Math.max(l, b.build <= 0 ? b.lvl : b.lvl - 1);
    return Math.min(FLEET_SLOTS, START_SLOTS + this.perk(side, 'slots') + (l ? BUILDINGS.bureau.slots[l - 1] : 0));
  },
  // AI "auto" designs follow the bunker level: tier = base level (max 3)
  retier(side) {
    const tier = Math.min(3, side.baseLvl);
    side.designs = side.designs.map(d => {
      const src = d.src || d;
      if (src.tier !== 'auto') return d;
      if (d.src && d.tier === tier) return d;
      const nd = resolveTier(src, tier); nd.src = src;
      side.dlib.push(nd); this.emit(['dz', side.i, side.dlib.length - 1, nd]);
      return nd;
    });
  },
  hasTech(side, id) { return !!side.research.done[id]; },
  labRate(side) { let r = 0; for (const b of side.buildings) if (b.kind === 'lab' && b.build <= 0) r += BUILDINGS.lab.rate[b.lvl - 1]; return r * (1 + this.perk(side, 'research')); },
  // the weapon as this side fields it (research can turn normal hits into CRITs, speed reloads, extend flak)
  sideWeapon(side, wk) {
    const base = WEAPONS[wk] || WEAPONS.none;
    const w = Object.assign({}, base, { hits: Object.assign({}, base.hits) });
    for (const id in side.research.done) {
      const R2 = RESEARCH[id];
      if (R2.weapon && R2.weapon.includes(wk)) w.hits[R2.hit[0]] = R2.hit[1];
      if (R2.reloadMul && w.reload) w.reload *= R2.reloadMul;
      if (R2.flakRange && (wk === 'flakgun' || wk === 'heavyflak')) w.range *= R2.flakRange;
    }
    return w;
  },
  factories(side) { return side.buildings.filter(b => FACTORY_KINDS.includes(b.kind)); },
  shipCount(side) { let n = 0; for (const s of this.G.ships) if (s.side === side.i && !s.dead) n++; return n; },
  pending(side) { return side.queue.length + this.factories(side).filter(b => b.job).length; },
  // can this side build designs of this domain at all?
  canMake(side, domain) { return this.factories(side).some(b => !BUILDINGS[b.kind].makes || BUILDINGS[b.kind].makes === domain); },
  canOrder(side, di) {
    const d = side.designs[di]; if (!d) return 'none';
    if (di >= this.slotCount(side)) return 'slot';
    if (side.refit[di] > 0) return 'refit';
    if (d && designStats(d).speed <= 0) return 'engine';
    if (!designValid(d, side.tech)) return 'locked';
    if (designStats(d).baseReq > side.baseLvl) return 'base';
    if (!this.canMake(side, HULLS[d.hull].domain)) return 'factory';
    if (side.queue.length >= 6) return 'queue';
    if (side.supply < designStats(d).cost) return 'money';
    return 'ok';
  },
  canLaunch(side, di) { return this.canOrder(side, di); },
  /* ---------- Missile Silos: build, store, fire ---------- */
  silos(side) { return side.buildings.filter(b => b.kind === 'silo' && b.build <= 0); },
  siloStock(b) { if (!b.store) b.store = []; if (!b.craft) b.craft = []; return b; },
  siloCap(b) { return SILO.cap[Math.min(SILO.cap.length, b.lvl) - 1]; },
  siloFree(b) { this.siloStock(b); return this.siloCap(b) - b.store.length - b.craft.length; },
  loadedCount(side, key) { let n = 0; for (const b of this.silos(side)) { this.siloStock(b); for (const k of b.store) if (k === key) n++; } return n; },
  craftingCount(side, key) { let n = 0; for (const b of this.silos(side)) { this.siloStock(b); for (const c of b.craft) if (c.key === key) n++; } return n; },
  // progress (0-1) of the furthest-along missile of this type being built, or -1
  craftProgress(side, key) { let f = -1; for (const b of this.silos(side)) { this.siloStock(b); const c = b.craft[0]; if (c && c.key === key) f = Math.max(f, c.t / c.total); } return f; },
  // fire: locked / base / silo (none built) / empty (none loaded) / ok
  canMissile(side, key) {
    const m = MISSILES[key]; if (!m) return 'locked';
    if (!side.tech.has(key)) return 'locked';
    if ((m.hq || m.base) && side.baseLvl < (m.hq || m.base)) return 'base';
    if (!this.silos(side).length) return 'silo';
    if (this.loadedCount(side, key) <= 0) return 'empty';
    return 'ok';
  },
  // build one: locked / base / silo / full (every silo full) / money / ok
  canCraft(side, key) {
    const m = MISSILES[key]; if (!m || !side.tech.has(key)) return 'locked';
    if ((m.hq || m.base) && side.baseLvl < (m.hq || m.base)) return 'base';
    const s = this.silos(side); if (!s.length) return 'silo';
    if (!s.some(b => this.siloFree(b) > 0)) return 'full';
    if (side.supply < m.cost) return 'money';
    return 'ok';
  },
  craftMissile(side, key) {
    const r = this.canCraft(side, key), m = MISSILES[key] || { name: 'Missile', cost: 0 };
    if (r !== 'ok') return this.deny(side, { locked: m.name + ' not yet available', base: 'Needs Command Bunker Lv' + (m.hq || m.base), silo: 'Build a Missile Silo first', full: 'Silos are full — fire or upgrade', money: 'Need ' + m.cost + ' supply' }[r] || 'Unknown missile');
    // the silo that will finish it soonest
    const eta = b => b.craft.reduce((t, c) => t + (c.total - c.t), 0) / SILO.speed[b.lvl - 1];
    const silo = this.silos(side).filter(b => this.siloFree(b) > 0).sort((a, b) => eta(a) - eta(b))[0];
    side.supply -= m.cost;
    silo.craft.push({ key, t: 0, total: m.craft * (1 - this.perk(side, 'missile')) });
    this.sfxFor(side, 'click');
    return true;
  },
  // where the artillery is aimed (bunker gun first, then any battery), or null
  artyAimPoint(side) { const g = this.artyGuns(side).find(b => b.aim); return g ? g.aim : null; },
  // Volley: the chosen missiles (sel = { key: count }, capped at what is loaded; no sel = everything loaded) all at once
  // toward the artillery aim. Hammerfalls go for the bunker as always; Interceptors never fly in a volley.
  volleyCount(side, sel) { let n = 0; for (const k of MISSILE_ORDER) if (!MISSILES[k].intercept && this.canMissile(side, k) === 'ok') n += sel ? Math.min(sel[k] | 0, this.loadedCount(side, k)) : this.loadedCount(side, k); return n; },
  fireVolley(side, sel, point) {
    const at = point && isFinite(+point.x) && isFinite(+point.y) ? { x: +point.x, y: +point.y } : this.artyAimPoint(side);
    if (!at) return this.deny(side, 'Point at the target and press Space');
    const keys = [];
    for (const k of MISSILE_ORDER) if (!MISSILES[k].intercept && this.canMissile(side, k) === 'ok') { const n = sel ? Math.min(sel[k] | 0, this.loadedCount(side, k)) : this.loadedCount(side, k); for (let i = 0; i < n; i++) keys.push(k); }
    if (!keys.length) return this.deny(side, sel ? 'Pick missiles with + or MAX' : 'No missiles loaded');
    let n = 0;
    for (const k of keys) if (this.canMissile(side, k) === 'ok' && this.fireMissile(side, k, { x: at.x + rand(-24, 24), y: at.y + rand(-24, 24) })) n++;
    if (n && side.human) this.toast(side, 'Volley: ' + n + ' missile' + (n > 1 ? 's' : '') + ' away');
    return n > 0;
  },
  // Interceptors on/off: while on, stored ones launch at every incoming enemy missile until they run out
  toggleIntercept(side) { side.icptOff = !side.icptOff; if (side.human) this.toast(side, 'Interceptors ' + (side.icptOff ? 'OFF — holding fire' : 'ON — will shoot down incoming missiles')); return true; },
  updateSilo(b, side, dt) {
    this.siloStock(b); const c = b.craft[0]; if (!c) return;
    c.t += dt * SILO.speed[Math.min(SILO.speed.length, b.lvl) - 1];
    if (c.t >= c.total) { b.craft.shift(); b.store.push(c.key); if (this.isLocal(side.i)) this.sfxFor(side, 'notify'); }
  },
  // stored missiles as pips under the silo (own side only), with the build in progress as a ring
  drawSiloPips(ctx, b, x, y) {
    this.siloStock(b); const cap = this.siloCap(b), w = cap * 10;
    for (let k = 0; k < cap; k++) {
      const key = b.store[k], px = x - w / 2 + k * 10 + 1, py = y + 30;
      ctx.fillStyle = '#05090c'; ctx.fillRect(px - 1, py - 1, 10, 10);
      ctx.fillStyle = !key ? '#2a333a' : key === 'interceptor' ? '#7fd0e8' : key === 'hammer' ? '#ff6a4a' : '#ffd36b'; ctx.fillRect(px, py, 8, 8);
    }
    const c = b.craft[0];
    if (c) { ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(c.t / c.total, 0, 1)); ctx.stroke(); }
  },
  carrierOf(side) { return this.G.ships.find(x => !x.dead && x.side === side.i && x.hull === 'carrier'); },
  needsLine(d) { const b = HULLS[d.hull].behavior; return b === 'fighter' || b === 'dive'; },

  // --- fog of war ---
  // One sight range per source. Ships are seen anywhere inside it; aircraft need radar (and no Anti-Radar Coating)
  // and subs need sonar to be seen out to the full range — otherwise only inside BLIND_DETECT (40%) of it.
  // Anything with radar or sonar gets the Long-Range Sensors bonus.
  // Jammer: friendly ships and aircraft (not subs) inside a jammer's field are only seen at BLIND_DETECT of sight, radar or not
  markJammed() {
    const G = this.G; let any = false;
    for (const s of G.ships) { s.jammed = false; if (s.jam && !s.dead) any = true; }
    if (!any) return;
    for (const j of G.ships) {
      if (!j.jam || j.dead) continue;
      const r2 = j.jam * j.jam;
      for (const o of G.ships) if (!o.dead && o.side === j.side && o.domain !== 'sub' && dist2(o.x, o.y, j.x, j.y) < r2) o.jammed = true;
    }
  },
  computeVision(side) {
    const G = this.G, src = [];   // [x, y, sight, radar, sonar]
    if (side.i === 0 || this.isGuest()) this.markJammed();
    const dm = side.research.done.longsensors ? RESEARCH.longsensors.detectMul : 1;
    const hq = side.hq, L = side.baseLvl - 1;
    src.push([hq.x, hq.y, BASE.vision[L] * dm, false, false]);   // sight
    src.push([hq.x, hq.y, BASE.vision[L] * BASE.detect * dm, true, true]);   // its own radar and sonar reach a bit less
    for (const b of side.buildings) {
      if (b.kind === 'hq') continue;
      const done = b.build <= 0;
      if (b.kind === 'radar' && done) src.push([b.x, b.y, BUILDINGS.radar.vision[b.lvl - 1] * dm, true, false]);
      else if (b.kind === 'sonarst' && done) src.push([b.x, b.y, BUILDINGS.sonarst.sonar[b.lvl - 1] * dm, false, true]);
      else src.push([b.x, b.y, 170, false, false]);
    }
    for (const s of G.ships) {
      if (s.dead || s.side !== side.i) continue;
      const r = s.vision || 300;
      src.push([s.x, s.y, s.radar || s.sonar ? r * dm : r, !!s.radar, !!s.sonar]);
    }
    const surf = [], air = [], airStealth = [], sub = [];
    for (const v of src) {
      surf.push([v[0], v[1], v[2]]);
      air.push([v[0], v[1], v[3] ? v[2] : v[2] * BLIND_DETECT]);
      airStealth.push([v[0], v[1], v[2] * BLIND_DETECT]);
      sub.push([v[0], v[1], v[4] ? v[2] : v[2] * BLIND_DETECT]);
    }
    G.vis[side.i] = { src, surf, air, airStealth, sub, stamp: (this._vstamp = (this._vstamp || 0) + 1) };   // stamp: visibleTo answers are cached until vision is recomputed
    // scouting: an enemy building seen once stays on your map
    for (const b of this.enemyOf(side).buildings) if (!(b.seen && b.seen[side.i]) && this.inCircles(surf, b)) (b.seen || (b.seen = []))[side.i] = 1;
  },
  // Spy Office level (0 = none)
  spyLevel(side) { let l = 0; for (const b of side.buildings) if (b.kind === 'spy' && b.build <= 0) l = Math.max(l, b.lvl); return l; },
  // does this side know about that building? its own, the bunkers, anything scouted, or everything with a Spy Office
  knowsBuilding(sideIdx, b) {
    const G = this.G; if (!G || b.side === sideIdx || b.kind === 'hq' || (b.seen && b.seen[sideIdx]) || G.cfg.demo || G.cfg.fog === false) return true;
    const own = G.sides.find(s => s.buildings.includes(b)); if (own && own.i === sideIdx) return true;
    return !!(b.seen && b.seen[sideIdx]) || this.spyLevel(G.sides[sideIdx]) >= 1;
  },
  knownBuildings(sideIdx, foe) { return foe.buildings.filter(b => this.knowsBuilding(sideIdx, b)); },
  inCircles(list, e, k) {
    for (let i = 0; i < list.length; i++) { const c = list[i], r = c[2] * (k || 1), dx = e.x - c[0], dy = e.y - c[1]; if (dx * dx + dy * dy < r * r) return true; }
    return false;
  },
  // ships: inside any sight circle. aircraft / subs: inside full sight with radar / sonar, else 40% of it.
  // Firing never gives a sub or plane away: it is only seen inside detection range.
  visibleTo(sideIdx, e) {
    if (!e || e.isB || e.side === sideIdx || e.boss) return true;   // a boss is the mission's main event: always on the map
    const G = this.G;
    if (G.cfg.demo || G.cfg.fog === false) return true;   // Classic rules: no fog of war
    const v = G.vis[sideIdx]; if (!v || !v.surf) return false;
    if (e._vs && e._vs[sideIdx] === v.stamp) return e._vr[sideIdx];   // already answered since vision was last computed
    let r;
    if (e.domain === 'air') r = this.inCircles(e.stealth || e.jammed ? v.airStealth : v.air, e);
    else if (e.domain === 'sub') r = this.inCircles(v.sub, e);   // firing never reveals a sub outside detection
    else r = this.inCircles(v.surf, e, e.jammed ? BLIND_DETECT : 1);
    (e._vs || (e._vs = [0, 0]))[sideIdx] = v.stamp; (e._vr || (e._vr = [false, false]))[sideIdx] = r;
    return r;
  },

  // --- locality / networking helpers ---
  net: null,  // null | { role: 'host' | 'guest' }
  localSides() { const G = this.G; if (!G) return []; if (G.cfg.local) return G.cfg.local; return G.sides.filter(s => s.human).map(s => s.i); },
  isLocal(i) { return this.localSides().includes(i); },
  isGuest() { return !!(this.net && this.net.role === 'guest'); },
  emit(e) { if (this.net && this.net.role === 'host' && this.G) this.G.ev.push(e); },
  sfx(name, opts) { SFX.play(name, opts); this.emit(['sfx', name, opts && opts.x != null ? Math.round(opts.x) : null, opts && opts.vol != null ? opts.vol : null]); },
  sfxFor(side, name, opts) {
    if (!side.human) return;
    if (this.isLocal(side.i)) SFX.play(name, opts);
    else this.emit(['sfx', name, opts && opts.x != null ? Math.round(opts.x) : null, opts && opts.vol != null ? opts.vol : null, side.i]);
  },

  // --- commands (from input / AI) ---
  cmd(sideIdx, action, arg, crew) {
    const G = this.G; if (!G || G.over || this.paused) return false;
    const side = G.sides[sideIdx];
    if (crew == null) crew = this.isLocal(sideIdx) ? this.localCrew : 0;
    return this.withCrew(side, crew, () => this.doCmd(side, action, arg));
  },
  doCmd(side, action, arg) {
    const G = this.G;
    if (this.isGuest()) return Online.guestCmd(side, action, arg);
    switch (action) {
      case 'lane': side.lane = clamp(arg, 0, G.lanes - 1); return true;
      case 'laneUp': side.lane = (side.lane + G.lanes - 1) % G.lanes; this.sfxFor(side, 'tick'); return true;
      case 'laneDown': side.lane = (side.lane + 1) % G.lanes; this.sfxFor(side, 'tick'); return true;
      case 'padPrev': case 'padNext': {
        const own = side.pads.map((p, k) => k).filter(k => this.ownsPad(side, side.pads[k]));
        const at = Math.max(0, own.indexOf(side.cursor)), step = action === 'padNext' ? 1 : own.length - 1;
        side.cursor = own[(at + step) % own.length]; this.sfxFor(side, 'tick'); return true;
      }
      case 'pad': side.cursor = arg; return true;
      case 'launch': return this.order(side, arg, {});
      case 'order': return arg && typeof arg === 'object' ? this.order(side, arg.slot | 0, arg) : false;
      case 'build': return this.tryBuild(side, side.cursor, arg);
      case 'buildAt': return this.tryBuild(side, arg.pad, arg.kind);
      case 'upgrade': return this.tryUpgrade(side, arg != null ? arg : side.cursor);
      case 'sell': return this.trySell(side, arg != null ? arg : side.cursor);
      case 'missile': return arg && typeof arg === 'object' ? this.fireMissile(side, arg.key, arg) : this.deny(side, 'Click the map to aim the missile');
      case 'craft': return this.craftMissile(side, arg);
      case 'volley': return arg && arg.sel ? this.fireVolley(side, arg.sel, arg.at) : this.fireVolley(side, arg && typeof arg === 'object' ? arg : null);
      case 'icpt': return this.toggleIntercept(side);
      case 'research': return this.startResearch(side, arg);
      case 'refit': return this.refitSlot(side, arg);
      case 'baseUp': return this.baseUpgrade(side);
      case 'hold': return this.toggleHold(side, arg);
      case 'patrol': return this.movePatrol(side, arg);
      case 'aim': return this.aimArty(side, arg);
      case 'aimAll': return this.aimAllArty(side, arg);
      case 'cancel': return this.cancelJob(side, arg);
      case 'holdLane': return this.holdLane(side, side.lane);
      case 'special': return this.fireSpecial(side, arg != null ? arg : side.lane);
    }
    return false;
  },
  refitSlot(side, arg) {
    if (!arg || typeof arg !== 'object') return false;
    const slot = arg.slot | 0;
    if (slot < 0 || slot >= this.slotCount(side)) return this.deny(side, 'That slot is not open yet');
    const d = sanitizeDesign(arg.design);
    if (!designValid(d, side.tech)) return this.deny(side, 'Design uses locked parts');
    if (side.supply < REFIT_COST) return this.deny(side, 'Refit needs ' + REFIT_COST + ' supply');
    side.supply -= REFIT_COST;
    side.designs[slot] = d;
    side.dlib.push(d);
    this.emit(['dz', side.i, side.dlib.length - 1, d]);
    side.refit[slot] = 0;
    this.sfxFor(side, 'upgrade');
    if (side.human) this.toast(side, 'Slot ' + (slot + 1) + ' refitted: ' + d.name + ' (−' + REFIT_COST + ')');
    return true;
  },
  baseUpgrade(side) {
    if (side.baseLvl >= BASE.hp.length) return this.deny(side, 'Base at max level');
    if (side.baseLvl >= side.maxBase) return this.deny(side, 'Command Bunker capped at Lv' + side.maxBase + ' this mission');
    if (side.baseUpT > 0) return this.deny(side, 'Base upgrade in progress');
    const cost = BASE.cost[side.baseLvl - 1];
    if (side.supply < cost) return this.deny(side, 'Base upgrade needs ' + cost);
    side.supply -= cost;
    // skirmish and online: bunker upgrades take 40% less time than in the campaign
    side.baseUpT = side.baseUpTot = BASE.time[side.baseLvl - 1] * (this.G.cfg.mode === 'campaign' ? 1 : BASE.fastTime) * (1 - this.perk(side, 'tooling'));
    this.sfxFor(side, 'upgrade');
    return true;
  },
  // move a fighter / dive bomber patrol line (every plane flying that same line moves with it)
  movePatrol(side, arg) {
    if (!arg || typeof arg !== 'object') return false;
    const s = this.G.ships.find(x => x.id === arg.id && x.side === side.i && !x.dead);
    if (!s || (s.behavior !== 'fighter' && s.behavior !== 'dive')) return false;
    const nx = clamp(+arg.x, COAST + 40, W - COAST - 40), old = s.px;
    for (const o of this.G.ships) if (!o.dead && o.side === side.i && (o === s || (o.behavior === s.behavior && Math.abs(o.px - old) < 2))) o.px = nx;
    side.airLine = nx;
    this.sfxFor(side, 'confirm');
    return true;
  },
  toggleHold(side, id) {
    const s = this.G.ships.find(x => x.id === id && x.side === side.i && !x.dead);
    if (!s || (s.domain === 'air' && HULLS[s.hull].behavior !== 'lane')) return false;
    s.hold = !s.hold; side.didHold = true;
    this.sfxFor(side, s.hold ? 'click' : 'tick');
    return true;
  },
  startResearch(side, id) {
    const R2 = RESEARCH[id];
    if (!R2) return false;
    if (!side.tech.has(id)) return this.deny(side, R2.name + ' not yet available');
    if (side.research.done[id]) return this.deny(side, 'Already researched');
    if (side.research.cur) return this.deny(side, 'Already researching ' + RESEARCH[side.research.cur.id].name);
    if (!this.labRate(side)) return this.deny(side, 'Build a Research Lab first');
    if (side.supply < R2.cost) return this.deny(side, 'Research needs ' + R2.cost);
    side.supply -= R2.cost;
    side.research.cur = { id, t: 0, total: R2.time };
    this.sfxFor(side, 'confirm');
    return true;
  },
  finishResearch(side, id) {
    const R2 = RESEARCH[id];
    side.research.done[id] = true;
    // upgrade units already afloat
    for (const s of this.G.ships) {
      if (s.dead || s.side !== side.i) continue;
      if (R2.hpMul) { s.maxhp *= R2.hpMul; s.hp *= R2.hpMul; }
      if (R2.speedMul) s.speed *= R2.speedMul;
      if (R2.sight) s.vision += R2.sight;
      if (R2.weapon || R2.reloadMul || R2.flakRange) this.refreshMounts(s, side);
    }
    this.sfxFor(side, 'upgrade');
    if (side.human) { this.G.alert = { text: 'RESEARCH COMPLETE · ' + R2.name.toUpperCase(), t: 2.5, side: side.i }; }
  },
  refreshMounts(s, side) {
    s.rangeVs = { sea: 0, sub: 0, air: 0, shore: 0 }; s.range = 0;
    for (const mt of s.mounts) {
      mt.w = this.sideWeapon(side, mt.wk);
      mt.range = (mt.w.range || 0) * s.rangeMul;
      if (mt.w.dmg && !mt.w.support) {
        s.range = Math.max(s.range, mt.range);
        for (const k of DOMAIN_KEYS) if (hitMul(mt.w, k)) s.rangeVs[k] = Math.max(s.rangeVs[k], mt.range);
      }
    }
    s.stopRange = s.range ? s.range * 0.82 : 150;
  },
  cancelJob(side, pad) {
    const b = side.pads[pad | 0] && side.pads[pad | 0].b;
    if (!b || !b.job) return false;
    side.supply += b.job.cost || designStats(b.job.d).cost;
    b.job = null;
    this.sfxFor(side, 'coin');
    return true;
  },
  holdLane(side, lane) {
    const G = this.G, y = G.laneY[lane];
    const mine = G.ships.filter(s => !s.dead && s.side === side.i && (s.domain !== 'air' || s.behavior === 'lane') && Math.abs(s.y - y) < G.laneH / 2);
    if (!mine.length) return false;
    const hold = mine.some(s => !s.hold);
    for (const s of mine) s.hold = hold;
    this.sfxFor(side, hold ? 'click' : 'tick');
    if (side.human) this.toast(side, (hold ? 'Holding ' : 'Releasing ') + mine.length + ' in lane ' + (lane + 1));
    return true;
  },
  aimArty(side, arg) {
    if (!arg) return false;
    const b = side.pads[arg.pad | 0] && side.pads[arg.pad | 0].b;
    if (!b || b.kind !== 'arty') return false;
    let x = +arg.x, y = clamp(+arg.y, FIELD_TOP, FIELD_BOT);
    const d = Math.hypot(x - b.x, y - b.y);
    const R = this.artyRange(side); if (d > R) { x = b.x + (x - b.x) / d * R; y = b.y + (y - b.y) / d * R; }
    b.aim = { x: Math.round(x), y: Math.round(y) };
    this.sfxFor(side, 'confirm');
    return true;
  },
  hqArtyX(side) { return side.hq.x - side.dir * 26; },
  artyRange(side) { return ARTY_RANGE * (side && side.research && side.research.done.longbarrels ? RESEARCH.longbarrels.artyRange : 1); },
  artyGuns(side) { const g = side.buildings.filter(b => b.kind === 'arty'); return side.hq.noArty ? g : g.concat([side.hq]); },
  artyPos(side, b) { return b.kind === 'hq' ? { x: this.hqArtyX(side), y: b.y } : b; },
  // aim one gun (a battery or the bunker gun) at a spot, clamped to range
  aimArtyAt(side, b, x, y) {
    const o = this.artyPos(side, b);
    y = clamp(y, FIELD_TOP, FIELD_BOT);
    const d = Math.hypot(x - o.x, y - o.y);
    const R = this.artyRange(side); if (d > R) { x = o.x + (x - o.x) / d * R; y = o.y + (y - o.y) / d * R; }
    b.aim = { x: Math.round(x), y: Math.round(y) };
  },
  // right-click the map: every artillery that can reach the spot aims there
  aimAllArty(side, arg) {
    if (!arg) return false;
    const x = +arg.x, y = clamp(+arg.y, FIELD_TOP, FIELD_BOT);
    const arts = this.artyGuns(side).filter(b => b.kind === 'hq' || b.build <= 0);
    if (!arts.length) return false;
    for (const b of arts) this.aimArtyAt(side, b, x, y);   // out of range: as close to the spot as each gun reaches
    this.fx('aimMark', x, y);
    this.sfxFor(side, 'confirm');
    return true;
  },
  deny(side, msg) {
    if (side.human) { this.sfxFor(side, 'error'); this.toast(side, msg); }
    return false;
  },
  toast(side, msg) {
    const G = this.G;
    G.texts.push({ side: side.i, x: side.i === 0 ? 480 : 1440, y: FIELD_BOT - 30, text: msg, t: 1.6, max: 1.6, color: '#ffd36b', size: 22, ui: true });
  },

  // --- production ---
  order(side, di, opts) {
    const r = this.canOrder(side, di);
    if (r !== 'ok') {
      const d = side.designs[di];
      const msg = { none: 'No design in that slot', locked: 'Design uses locked parts', engine: 'Ship requires a stronger engine', base: 'Needs base Lv' + (d ? designStats(d).baseReq : 2) + ' (U to upgrade)', slot: 'Upgrade your base for more slots', refit: 'Slot is refitting', factory: d ? 'Needs a General Factory or ' + { sea: 'Shipyard', sub: 'Sub Pen', air: 'Air Base' }[HULLS[d.hull].domain] : '', cap: 'Fleet limit reached', queue: 'Build queue full', money: 'Not enough supply' }[r];
      return this.deny(side, msg);
    }
    const d = side.designs[di], st = designStats(d);
    side.supply -= st.cost;
    const lane = opts.lane != null ? clamp(opts.lane | 0, 0, this.G.lanes - 1) : side.lane;
    const px = opts.px != null ? clamp(+opts.px, COAST + 40, W - COAST - 40) : (side.airLine != null ? side.airLine : (side.i === 0 ? COAST + 260 : W - COAST - 260));
    side.queue.push({ slot: di, d, lane, px, cost: st.cost, crew: side.ac });
    this.assignJobs(side);
    this.sfxFor(side, 'confirm');
    return true;
  },
  factoryFor(side, domain) {
    const idle = this.factories(side).filter(b => !b.job && b.build <= 0);
    return idle.find(b => BUILDINGS[b.kind].makes === domain) || idle.find(b => !BUILDINGS[b.kind].makes);
  },
  assignJobs(side) {
    for (let i = 0; i < side.queue.length; i++) {
      const q = side.queue[i];
      const f = this.factoryFor(side, HULLS[q.d.hull].domain);
      if (!f) continue;
      const speed = BUILDINGS[f.kind].speed[f.lvl - 1] * (1 + this.perk(side, 'build'));
      f.job = { slot: q.slot, d: q.d, lane: q.lane, px: q.px, t: 0, total: designStats(q.d).build * BUILD_TIME_MUL / speed * (this.G.paceBuild || 1), crew: q.crew || 0, cost: q.cost };
      side.queue.splice(i, 1); i--;
    }
  },
  updateProduction(side, dt) {
    for (const f of this.factories(side)) {
      if (!f.job || f.build > 0) continue;
      f.job.t += dt;
      if (f.job.t >= f.job.total) {
        const j = f.job; f.job = null;
        const s = this.spawnShip(side, j.d, j.lane, false, f);
        s.px = j.px;
        this.G.fx.push({ type: 'launchTrail', x: f.x, y: f.y, x2: s.domain === 'air' ? s.home.x : s.x, y2: s.domain === 'air' ? s.home.y : s.y, side: side.i, t: 0.9, max: 0.9, high: true });
        side.stats.launched++;
      }
    }
    if (side.queue.length) this.assignJobs(side);
  },

  spawnShip(side, d, lane, boss, from) {
    const G = this.G, h = HULLS[d.hull];
    const st = designStats(d);
    const BD = boss ? (this.G.bossDef || BOSS) : null, bhm = boss ? this.G.cfg.bossHpMul || 1 : 1;   // Veteran missions: tougher bosses
    const simScale = SHIP_SCALE * (boss ? BD.scale : (h.scale || 1) * (1 + 0.08 * (clampTier(d.tier === 'auto' ? 1 : d.tier) - 1)));
    // drawn bigger than the sim size (UNIT_SCALE), but never wider than 80% of a lane; collision keeps the sim size
    const vis = boss ? 1 : clamp(G.laneH * 0.8 / (h.width * simScale), 1, UNIT_SCALE[h.domain || 'sea'] || 1);
    const scale = simScale * vis;
    const mounts = boss ? (BD.mounts || designMounts(d)) : designMounts(d);
    const rd = side.research.done;
    const band = G.laneH * 0.3;
    const sh = {
      id: G.uid++, side: side.i, design: d, hull: d.hull, boss: !!boss, scale,
      x: side.i === 0 ? COAST + 10 : W - COAST - 10, y: G.laneY[lane] + rand(-band, band) * (boss ? 0.2 : 1), lane,
      hp: (boss ? BD.hp * bhm : Math.max(1, st.hp * (1 + this.perk(side, 'plating')) * side.hpMod)) * (rd.hulls ? RESEARCH.hulls.hpMul : 1), maxhp: (boss ? BD.hp * bhm : Math.max(1, st.hp * (1 + this.perk(side, 'plating')) * side.hpMod)) * (rd.hulls ? RESEARCH.hulls.hpMul : 1), dmgMul: (1 + (boss ? 0 : this.perk(side, 'gunnery'))) * (boss ? 1 : side.dmgMod),
      speed: (boss ? (BD.speed ? BD.speed * SPEED_MUL : st.speed) : st.speed * (1 + this.perk(side, 'engines'))) * rand(0.96, 1.04) * (rd.turbo ? RESEARCH.turbo.speedMul : 1) * (G.paceSpeed || 1),
      radar: st.radar, sonar: boss ? true : st.sonar, stealth: st.stealth, raid: boss ? 0 : st.raid, v: 0, r: h.width * simScale * 0.5, len: h.len * simScale, dr: h.width * scale * 0.5, xp: 0, rank: 0,
      cost: boss ? 1200 : st.cost, mounts: [], range: 0, engaged: false, flash: 0, smokeT: 0, wakeF: 0, dead: false, ang: side.i === 0 ? -Math.PI / 2 : Math.PI / 2,
      offT: null, color: boss ? 2 : TEAM[side.i].hullColor, domain: h.domain || 'sea', orbit: rand(0, TAU),
      behavior: h.behavior || 'lane', vision: st.vision * (h.sightMul || 1) * (boss ? 1.3 : 1) + (rd.lookouts ? RESEARCH.lookouts.sight : 0) + (boss ? 0 : this.perk(side, 'signals')), rangeMul: 1, armor: boss ? 4 : st.armor, jam: boss ? 0 : st.jam, jammed: false, flares: boss ? 0 : st.flares, flareCd: 0,
      hold: false, state: 'out', patrolDir: Math.random() < 0.5 ? 1 : -1, ammo: 0, maxAmmo: 0,
    };
    sh.offT = sh.y;
    if (sh.domain === 'air') {
      // planes start in their lane at the coast like ships (or on a Carrier's deck while one is afloat)
      const car = this.carrierOf(side);
      if (car) { sh.x = car.x; sh.y = car.y; } else { sh.y = G.laneY[lane]; }
      sh.v = sh.speed * 0.6;
      sh.home = { x: side.i === 0 ? COAST - 60 : W - COAST + 60, y: G.laneY[lane] };
      if (sh.behavior === 'lane') sh.offT = G.laneY[lane];
    }
    sh.rangeVs = { sea: 0, sub: 0, air: 0, shore: 0 };
    mounts.forEach((m, i) => {
      const wk = d.w[i] || 'none', w = this.sideWeapon(side, wk);
      const range = (w.range || 0) * sh.rangeMul;
      sh.mounts.push({ m, wk, w, range, cd: rand(0, 0.8), ang: sh.ang, tgt: null, rt: 0, frame: 0, ft: 0, ammo: 0 });
      if (w.dmg && !w.support) {
        sh.range = Math.max(sh.range, range);
        for (const k of DOMAIN_KEYS) if (hitMul(w, k)) sh.rangeVs[k] = Math.max(sh.rangeVs[k], range);
      }
    });
    if (sh.behavior === 'carpet') { for (const mt of sh.mounts) if (mt.w.dmg) { mt.ammo = 3; sh.maxAmmo += 3; } sh.ammo = sh.maxAmmo; }
    if (boss && BD.parts) {   // multi-part boss: modules with their own HP at mount positions
      sh.parts = BD.parts.map((P, k) => {
        const m0 = mounts[P.mounts[0]] || { x: 64, y: 64 };
        return { k, kind: P.kind, mounts: P.mounts, x: P.x != null ? P.x : m0.x, y: P.y != null ? P.y : m0.y, hp: P.hp * bhm, maxhp: P.hp * bhm, r: 16 * scale, slow: P.slow || 1, dead: false };
      });
      sh.phase = 1; sh.specT = 0;
    }
    sh.stopRange = sh.range ? sh.range * 0.82 : 150;
    G.ships.push(sh);
    if (sh.domain !== 'air') this.fx('splashBig', sh.x, sh.y);
    return sh;
  },

  placeBuilding(side, pi, kind, instant) {
    const p = side.pads[pi], B = BUILDINGS[kind];
    const b = {
      id: this.G.uid++, kind, side: side.i, x: p.x, y: p.y, r: 34, pad: pi, lvl: 1, hp: 1, maxhp: 1, job: null, aim: null,
      build: instant ? 0 : 2, buildMax: 2, cd: rand(0, 1), ang: side.i === 0 ? -Math.PI / 2 : Math.PI / 2, tgt: null, rt: 0, frame: 0, ft: 0,
      icd: 0, invested: B.cost, isB: true, flash: 0, anim: rand(0, 10),
    };
    p.b = b; side.buildings.push(b);
    return b;
  },
  hasUnique(side, kind) { return !!BUILDINGS[kind].unique && side.buildings.some(b => b.kind === kind && b.pad != null && this.ownsPad(side, side.pads[b.pad])); },
  tryBuild(side, pi, kind) {
    const p = side.pads[pi]; if (!p) return false;
    if (!this.ownsPad(side, p)) return this.deny(side, "That pad belongs to your ally");
    if (BUILDINGS[kind] && this.hasUnique(side, kind)) return this.deny(side, 'Only one ' + BUILDINGS[kind].name + ' — upgrade it instead');
    if (BUILDINGS[kind] && BUILDINGS[kind].base > side.baseLvl) return this.deny(side, BUILDINGS[kind].name + ' needs Command Bunker Lv' + BUILDINGS[kind].base);
    if (p.b) return this.tryUpgrade(side, pi, kind);
    const B = BUILDINGS[kind];
    if (!side.tech.has(kind)) return this.deny(side, B.name + ' not yet available');

    if (side.supply < B.cost) return this.deny(side, 'Need ' + B.cost + ' supply');
    side.supply -= B.cost;
    this.placeBuilding(side, pi, kind);
    side.stats.built++;
    this.sfxFor(side, 'build', { x: p.x });
    return true;
  },
  tryUpgrade(side, pi, wantKind) {
    const p = side.pads[pi]; if (!p || !p.b) return this.deny(side, 'Nothing to upgrade');
    if (!this.ownsPad(side, p)) return this.deny(side, "That pad belongs to your ally");
    const b = p.b, B = BUILDINGS[b.kind];
    if (wantKind && wantKind !== b.kind) return this.deny(side, 'Pad occupied by ' + B.name);
    if (b.build > 0) return this.deny(side, 'Under construction');
    if (b.lvl >= (B.maxLvl || 5)) return this.deny(side, B.name + ' at max level');
    if (BLD_LVL_BASE[b.lvl] > side.baseLvl) return this.deny(side, 'Lv' + (b.lvl + 1) + ' needs Command Bunker Lv' + BLD_LVL_BASE[b.lvl]);
    const cost = B.up[b.lvl - 1];
    if (side.supply < cost) return this.deny(side, 'Upgrade needs ' + cost);
    side.supply -= cost; b.invested += cost;
    b.lvl++; b.build = b.buildMax = 1.5;
    this.sfxFor(side, 'upgrade', { x: b.x });
    return true;
  },
  trySell(side, pi) {
    const p = side.pads[pi]; if (!p || !p.b) return this.deny(side, 'Nothing to scrap');
    if (!this.ownsPad(side, p)) return this.deny(side, "That pad belongs to your ally");
    const b = p.b;
    if (b.job) side.queue.unshift({ slot: b.job.slot, d: b.job.d, lane: b.job.lane, px: b.job.px, crew: b.job.crew || 0 });
    side.supply += Math.floor(b.invested * 0.5);
    this.removeBuilding(b);
    this.fx('dust', b.x, b.y);
    this.sfxFor(side, 'coin');
    return true;
  },
  removeBuilding(b) {
    const side = this.G.sides[b.side];
    if (b.pad != null) side.pads[b.pad].b = null;
    side.buildings = side.buildings.filter(x => x !== b);
    b.dead = true;
  },

  /* ---------- strategic missiles ---------- */
  // every strategic missile is aimed by hand: pass the spot to hit (Harpoons lock onto the nearest visible ship there)
  fireMissile(side, key, at) {
    const r = this.canMissile(side, key), m = MISSILES[key] || { name: 'Missile' };
    if (m.intercept) return this.deny(side, 'Interceptors launch on their own');
    if (r !== 'ok') return this.deny(side, { locked: m.name + ' not yet available', base: 'Needs Command Bunker Lv' + (m.hq || m.base || 4), silo: 'Build a Missile Silo first', empty: 'No ' + m.name + ' loaded — build one first' }[r] || 'Unknown missile');
    const G = this.G, foe = this.enemyOf(side);
    if (m.hq) at = { x: foe.hq.x, y: foe.hq.y };
    if (!at || !isFinite(+at.x) || !isFinite(+at.y)) return this.deny(side, 'Click the map to aim the missile');
    let tx = clamp(+at.x, 0, W), ty = clamp(+at.y, FIELD_TOP, FIELD_BOT), tgt = null;
    const silos = this.silos(side).filter(b => b.store.includes(key));
    const silo = silos.reduce((a2, b2) => (Math.hypot(b2.x - tx, b2.y - ty) < Math.hypot(a2.x - tx, a2.y - ty) ? b2 : a2), silos[0]);
    if (m.lock) {   // homing missiles lock onto the nearest visible enemy of their type
      let bd = MISSILE_LOCK;
      for (const s2 of G.ships) {
        if (s2.dead || s2.side !== foe.i || s2.domain !== m.lock || !this.visibleTo(side.i, s2)) continue;
        const dd = Math.hypot(s2.x - tx, s2.y - ty); if (dd < bd) { bd = dd; tgt = s2; }
      }
      if (tgt) { tx = tgt.x; ty = tgt.y; }
    }
    silo.store.splice(silo.store.indexOf(key), 1);
    const T = 1.6 + Math.hypot(tx - silo.x, ty - silo.y) / 700;
    G.missiles.push({ key, side: side.i, sx: silo.x, sy: silo.y, tx, ty, tgt, t: 0, T, hp: m.hp, x: silo.x, y: silo.y, h: 0, trail: 0 });
    silo.launchT = 1.2;
    side.stats.missiles++;
    this.sfx('whoosh', { x: silo.x }); this.sfx('launch', { x: silo.x });
    if (foe.human) { G.alert = { text: 'ENEMY ' + m.name.toUpperCase() + ' INBOUND', t: 2.4, side: foe.i }; this.sfxFor(foe, 'notify'); }
    this.fx('launch', silo.x, silo.y);
    return true;
  },

  /* ---------- update ---------- */
  update(dt) {
    const G = this.G; if (!G) return;
    if (this.isGuest()) { Online.guestTick(dt); return; }
    G.time += dt;
    this.updateOvertime(dt);
    for (const side of G.sides) {
      const inc = this.income(side) * dt;
      side.supply += inc; side.stats.earned += inc;
      side.crew.forEach((c, ci) => {
        const open = this.withCrew(side, ci, () => this.slotCount(side));
        for (let i = 0; i < c.refit.length; i++) if (c.refit[i] > 0) { c.refit[i] = Math.max(0, c.refit[i] - dt); if (c.refit[i] === 0 && this.isLocal(side.i) && ci === this.localCrew) SFX.play('notify'); }
        if (open > c.slotsOpen) { for (let i = c.slotsOpen; i < open; i++) c.refit[i] = Math.max(c.refit[i], TOOLING_TIME); }
        c.slotsOpen = open;
      });
      if (side.baseUpT > 0) {
        side.baseUpT -= dt;
        if (side.baseUpT <= 0) {
          side.baseUpT = 0; side.baseLvl++;
          const nm = Math.round(side.hqBase * BASE.hp[side.baseLvl - 1] / BASE.hp[0]);
          side.hq.hp += nm - side.hq.maxhp; side.hq.maxhp = nm; side.hq.lvl = side.baseLvl;
          this.sfxFor(side, 'upgrade');
          if (side.human) this.toast(side, 'Base Lv' + side.baseLvl + ': ' + BASE.unlocks[side.baseLvl - 1]);
        }
      }
      this.updateProduction(side, dt);
      const rs = side.research.cur;
      if (rs) { rs.t += dt * this.labRate(side); if (rs.t >= rs.total) { side.research.cur = null; this.finishResearch(side, rs.id); } }
      if (side.aiProfile && side.lastTier !== side.baseLvl) { side.lastTier = side.baseLvl; this.retier(side); }
      if (side.ai && !G.over) side.ai.update(dt);
    }
    if (G.tut) { this.updateTutorial(); if (G.tut.flash > 0) G.tut.flash -= dt; }
    // scripted boss
    if (G.cfg.bossEvery && !G.over) {
      G.bossT -= dt;
      if (G.bossT <= 0 && !G.ships.some(s => s.boss && !s.dead)) {
        const s1 = G.sides[1];
        const lane = Math.floor(Math.random() * G.lanes);
        const BD = G.bossDef;
        this.spawnShip(s1, this.bossDesign(), lane, true);
        G.bossT = G.cfg.bossEvery;
        G.alert = { text: 'THE ' + BD.name + ' HAS ENTERED LANE ' + (lane + 1), t: 6, side: 0 };
        G.shake = Math.max(G.shake, 14); G.flash = Math.max(G.flash || 0, 0.25);
        this.sfx('charge'); this.sfx('notify');
        MUSIC.set('boss');
      }
    }
    for (const side of G.sides) this.computeVision(side);
    // bunker damage numbers: summed over half a second (orange when siege fire landed), pooled through G.texts
    for (const side of G.sides) {
      const hq = side.hq; hq.numT = (hq.numT || 0) - dt; if (hq.siegeT > 0) hq.siegeT -= dt;
      if (hq.numT <= 0 && hq.dmgAcc >= 1) { G.texts.push({ x: hq.x + rand(-30, 30), y: hq.y - 74, text: '-' + Math.round(hq.dmgAcc), t: 1, max: 1, color: hq.siegeT > 0 ? '#ffb02a' : '#ff8a7a', size: hq.dmgAcc >= 200 ? 26 : 20 }); hq.dmgAcc = 0; hq.numT = 0.5; }
    }
    for (const s of G.ships) if (!s.dead) this.updateShip(s, dt);
    for (const side of G.sides) for (const b of side.buildings) if (!b.dead) this.updateBuilding(b, side, dt);
    this.updateProjs(dt);
    this.updateMissiles(dt);
    if (G.barrages.length) this.updateBarrages(dt);
    // cleanup
    keepAlive(G.ships);
    for (const f of G.fx) { f.t -= dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; if (f.drag) { f.vx *= 1 - f.drag * dt; f.vy *= 1 - f.drag * dt; } }
    keepLive(G.fx);
    for (const w of G.wrecks) w.t -= dt;
    keepLive(G.wrecks);
    for (const t of G.texts) { t.t -= dt; if (!t.ui) t.y -= 22 * dt; }
    keepLive(G.texts);
    for (const t of G.tracers) t.t -= dt;
    keepLive(G.tracers);
    if (this.net && this.net.role === 'host') Online.hostTick(dt);
    G.shake = Math.max(0, G.shake - dt * 18);
    G.flash = Math.max(0, G.flash - dt * 1.5);
    if (G.alert) { G.alert.t -= dt; if (G.alert.t <= 0) G.alert = null; }
    if (G.banner) {
      G.banner.t -= dt;
      if (G.banner.t <= 0) { G.tipI++; G.banner = G.tipI < G.tips.length ? { text: G.tips[G.tipI], t: 11 } : null; }
    }
    // objectives
    if (!G.over) {
      if (G.cfg.objective === 'survive' && G.time >= G.cfg.survive) this.finish(0, 'survived');
      const f0 = G.sides[0].hq.hp / G.sides[0].hq.maxhp, f1 = G.sides[1].hq.hp / G.sides[1].hq.maxhp;
      if (f0 <= 0 || f1 <= 0) this.finish(f0 <= 0 && f1 <= 0 ? this.tieWinner(f0, f1) : f0 <= 0 ? 1 : 0, 'hq');
    } else {
      G.overT -= dt;
      if (G.overT <= 0 && this.running) { this.running = false; if (this.onEnd) this.onEnd(G.result); }
    }
  },

  /* ---------- Barrage (charged by damage dealt) ---------- */
  canSpecial(side) {
    const G = this.G;
    if (!G.specialOn) return 'off';
    if ((side.special || 0) < SPECIALS.barrage.charge) return 'charge';
    if (G.barrages.some(b => b.side === side.i)) return 'busy';
    return 'ok';
  },
  fireSpecial(side, lane) {
    const G = this.G, r = this.canSpecial(side);
    if (r !== 'ok') return r === 'charge' ? this.deny(side, 'Barrage charging') : false;
    lane = clamp(lane | 0, 0, G.lanes - 1);
    side.special = 0;
    G.barrages.push({ side: side.i, lane, x0: COAST + 10, x1: W - COAST - 10, dir: side.dir, t: SPECIALS.barrage.warn, max: SPECIALS.barrage.warn });
    side.stats.barrages = (side.stats.barrages || 0) + 1;
    this.sfx('charge');
    return true;
  },
  updateBarrages(dt) {
    const G = this.G, SP = SPECIALS.barrage;
    for (const B of G.barrages) {
      B.t -= dt;
      if (B.t > 0) continue;
      const y = G.laneY[B.lane], hh = G.laneH * 0.5;
      this.noCharge = true;
      try {
        for (const o of G.ships) {
          if (o.dead || o.side === B.side || o.domain === 'air' || Math.abs(o.y - y) > hh) continue;
          this.damage(o, SP.dmg, B.side, { x: o.x, y: o.y });
        }
      } finally { this.noCharge = false; }
      for (let k = 0; k < 9; k++) {
        const x = B.x0 + (B.x1 - B.x0) * (k + rand(0.2, 0.8)) / 9;
        this.fx(k % 3 ? 'splash' : 'boom', x, y + rand(-hh * 0.7, hh * 0.7));
      }
      G.shake = Math.max(G.shake, 6);
      this.sfx('boom_heavy', { vol: 0.8 }); this.sfx('cannon_heavy1', { vol: 0.6 });
    }
    keepLive(G.barrages);
  },
  bossDesign() { const BD = this.G.bossDef || BOSS; return { name: BD.name, hull: BD.hull, tier: BD.tier || 1, engine: 'diesel', armor: 'medium', w: BD.w.slice() }; },
  /* ---------- multi-part bosses ---------- */
  partPos(s, P, out) {
    const c = Math.cos(s.ang), sn = Math.sin(s.ang), lx = (P.x - 64) * s.scale, ly = (P.y - 64) * s.scale;
    out.x = s.x + lx * c - ly * sn; out.y = s.y + lx * sn + ly * c;
    return out;
  },
  bossTotal(s) { let t = Math.max(0, s.hp); if (s.parts) for (const P of s.parts) t += Math.max(0, P.hp); return t; },
  bossMax(s) { let t = s.maxhp; if (s.parts) for (const P of s.parts) t += P.maxhp; return t; },
  // the live part nearest a point (within reach), or null
  partAt(s, x, y, reach) {
    let best = null, bd = 1e9; const q = this._pq || (this._pq = { x: 0, y: 0 });
    for (const P of s.parts) {
      if (P.dead) continue;
      this.partPos(s, P, q);
      const d = Math.hypot(q.x - x, q.y - y) - P.r * (reach || 1.5);
      if (d < 0 && d < bd) { bd = d; best = P; }
    }
    return best;
  },
  // shots at a boss lock onto its nearest live part (strip the guns, then the hull)
  bossAim(t, x, y) {
    let best = null, bd = 1e9; const q = this._pq || (this._pq = { x: 0, y: 0 });
    for (const P of t.parts) {
      if (P.dead) continue;
      this.partPos(t, P, q);
      const d = dist2(q.x, q.y, x, y);
      if (d < bd) { bd = d; best = P; }
    }
    if (!best) return t;
    this.partPos(t, best, q);
    return { x: q.x, y: q.y, v: t.v, side: t.side, domain: t.domain, id: t.id, r: best.r, dead: false, boss: true };
  },
  breakPart(s, P, quiet) {
    if (P.dead) return;
    const G = this.G;
    P.dead = true; P.hp = 0;
    for (const i of P.mounts) {
      const mt = s.mounts[i]; if (!mt) continue;
      if (s.behavior === 'carpet' && mt.w.dmg) { s.ammo = Math.max(0, s.ammo - mt.ammo); s.maxAmmo = Math.max(0, s.maxAmmo - 3); mt.ammo = 0; }
      mt.wk = 'none'; mt.w = WEAPONS.none; mt.tgt = null; s.design.w[i] = 'none';
    }
    if (P.slow < 1) s.speed *= P.slow;
    if (quiet) return;
    const q = this.partPos(s, P, {});
    this.fx('boomBig', q.x, q.y);
    for (let i = 0; i < 2; i++) G.wrecks.push({ x: q.x + rand(-12, 12), y: q.y + rand(-12, 12), ang: rand(0, TAU), img: IMG.wreck[4 + ((P.k + i) % 4)], water: IMG.wreckWater[4 + ((P.k + i) % 4)], scale: s.scale * 0.45, t: rand(2.5, 3.5), max: 3.5 });
    G.shake = Math.max(G.shake, 7);
    this.sfx('boom_heavy', { x: q.x });
  },
  // phase 2 at phase2At of total HP: faster, and the telegraphed special unlocks
  bossPhase(s) {
    const G = this.G, BD = G.bossDef || BOSS;
    if (s.phase !== 1 || this.bossTotal(s) > this.bossMax(s) * (BD.phase2At || 0.5)) return;
    s.phase = 2; s.speed *= BD.phase2Speed || 1; s.specT = 3;
    G.alert = { text: BD.name + ' - PHASE 2', t: 3 };
    G.shake = Math.max(G.shake, 10);
    this.sfx('charge'); this.sfx('boom_distant');
    if (MUSIC.next) MUSIC.next();
  },
  updateBoss(s, dt) {
    const G = this.G, BD = G.bossDef || BOSS, sp = BD.special;
    if (s.phase >= 2 && G.fx.length < FX_CAP && Math.random() < dt * 14) {   // phase 2: fires and smoke across the hull
      const a = rand(0, TAU), r = rand(0, s.r * 0.8);
      G.fx.push({ type: Math.random() < 0.6 ? 'fire' : 'smoke', x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r * 0.6, vx: rand(-10, 10), vy: rand(-28, -10), t: rand(0.5, 1.1), max: 1.1, size: rand(7, 13), high: s.domain === 'air' });
    }
    if (s.phase < 2 || !sp) return;
    const B = G.bossStrike;
    if (B && B.id === s.id) {
      B.t -= dt;
      if (B.t <= 0) { this.bossFire(s, B, sp); G.bossStrike = null; s.specT = sp.cd; }
      return;
    }
    s.specT -= dt;
    if (s.specT > 0) return;
    // telegraph: a red band down the lane ahead of the boss
    const hx = Math.cos(s.ang + Math.PI / 2) < 0 ? -1 : 1;
    const a = clamp(s.x + hx * 40, COAST + 10, W - COAST - 10), b = clamp(s.x + hx * sp.reach, COAST + 10, W - COAST - 10);
    const lane = clamp(Math.floor((s.y - FIELD_TOP) / G.laneH), 0, G.lanes - 1);
    G.bossStrike = { id: s.id, lane, x0: Math.min(a, b), x1: Math.max(a, b), dir: hx, t: sp.warn, max: sp.warn, kind: sp.kind };
    this.sfx('charge', { x: s.x });
  },
  bossFire(s, B, sp) {
    const G = this.G, y = G.laneY[B.lane], hh = G.laneH * 0.42;
    for (let k = 0; k < sp.shots; k++) {
      const u = (k + rand(0.15, 0.85)) / sp.shots, tx = B.dir > 0 ? B.x0 + (B.x1 - B.x0) * u : B.x1 - (B.x1 - B.x0) * u, ty = y + rand(-hh, hh);
      if (sp.kind === 'broadside') G.projs.push({ kind: 'arty', side: s.side, x: s.x, y: s.y, sx: s.x, sy: s.y, tx, ty, sp: 560, dmg: sp.dmg, splash: sp.splash, delay: k * 0.05, hits: { sea: 1 }, h: 0 });
      else G.projs.push({ kind: 'bomb', side: s.side, x: tx - B.dir * 40, y: ty, sx: tx - B.dir * 40, sy: ty, tx, ty, sp: 170, dmg: sp.dmg, splash: sp.splash, delay: k * 0.07, hits: { sea: 1, sub: 1 }, h: 26 });
    }
    this.sfx(sp.kind === 'broadside' ? 'cannon_heavy1' : 'whoosh', { x: s.x });
  },
  // mission 1 tutorial: advance when the current order is done
  updateTutorial() {
    const G = this.G, T = G.tut, s = G.sides[0];
    if (!T || T.i >= TUTORIAL.length) return;
    if (TUTORIAL[T.i].done(G, s)) {
      T.i++; T.flash = 1;
      if (T.i === TUTORIAL.length - 1) G.tutDoneT = G.time + 10;
      if (T.i < TUTORIAL.length) SFX.play('confirm');
    }
  },
  finish(winner, how) {
    const G = this.G; if (G.over) return;
    G.over = true; G.overT = 3.2;
    const loser = G.sides[1 - winner];
    if (how === 'hq') {
      for (let i = 0; i < 9; i++) setTimeout(() => this.fx('bigboom', loser.hq.x + rand(-60, 60), loser.hq.y + rand(-60, 60)), i * 180);
      G.shake = 22;
      this.sfx('boom_heavy2');
    }
    G.result = { winner, how, time: G.time, sides: G.sides.map(s => ({ name: s.name, human: s.human, stats: s.stats, hq: Math.max(0, s.hq.hp) / s.hq.maxhp })) };
    const loc = this.localSides();
    setTimeout(() => SFX.play(loc.length === 1 && loc[0] !== winner ? 'defeat' : 'victory'), 1200);
  },

  /* ---------- ships ---------- */
  updateShip(s, dt) {
    const G = this.G, side = G.sides[s.side], foe = G.sides[1 - s.side], dir = side.dir;
    s.flash = Math.max(0, s.flash - dt);
    if (s.critT > 0) s.critT -= dt;
    if (s.exposed > 0) s.exposed -= dt;
    if (s.domain === 'air' && s.behavior !== 'lane') this.updatePlane(s, dt);
    else this.updateLaneUnit(s, dt);
    if (s.hull === 'carrier') {
      s.healT = (s.healT || 0) - dt;
      const pulse = s.healT <= 0; if (pulse) s.healT = 0.6;
      for (const o of G.ships) if (!o.dead && o.side === s.side && o.domain === 'air' && o.hp < o.maxhp && Math.hypot(o.x - s.x, o.y - s.y) < 240) {
        o.hp = Math.min(o.maxhp, o.hp + 14 * dt);
        if (pulse) G.fx.push({ type: 'heal', x: o.x, y: o.y - 8, vy: -20, t: 0.7, max: 0.7 });
      }
    }
    this.updateMounts(s, dt);
    if (s.parts) this.updateBoss(s, dt);
  },
  updateLaneUnit(s, dt) {
    const G = this.G, side = G.sides[s.side], foe = G.sides[1 - s.side], dir = side.dir;
    // engagement check: stop only for visible things this unit can actually hurt
    let engaged = false;
    const laneTol = G.laneH * 0.55;
    const air = s.domain === 'air';
    for (const o of G.ships) {   // cheap position tests first, the vision test last
      if (o.dead || o.side === s.side) continue;
      const dx = (o.x - s.x) * dir;
      if (dx < -40 || Math.abs(o.y - s.y) > laneTol) continue;
      const rv = o.domain === 'sub' && o.exposed > 0 ? Math.max(s.rangeVs.sub, s.rangeVs.sea) : s.rangeVs[o.domain]; if (!rv) continue;
      if (Math.hypot(o.x - s.x, o.y - s.y) - o.r >= rv * 0.82 || !this.visibleTo(s.side, o)) continue;
      engaged = true; break;
    }
    if (!engaged && s.rangeVs.shore) {
      for (const b of foe.buildings) {
        if (b.dead || !this.knowsBuilding(s.side, b)) continue;   // unscouted buildings don't stop the ship either
        if (Math.hypot(b.x - s.x, b.y - s.y) - b.r < s.rangeVs.shore * 0.82) { engaged = true; break; }
      }
    }
    const limit = air ? foe.hq.x - dir * 30 : s.side === 0 ? W - COAST - s.len * 0.5 - 6 : COAST + s.len * 0.5 + 6;
    if ((limit - s.x) * dir <= 0) engaged = true;
    // blocking: surface ships block surface ships; subs only queue behind friendly subs; aircraft never block
    let blocked = null;
    if (!air) for (const o of G.ships) {
      if (o === s || o.dead || o.domain !== s.domain) continue;
      if (s.domain === 'sub' && o.side !== s.side) continue;
      const dx = (o.x - s.x) * dir;
      if (dx <= 0 || dx > (s.len + o.len) * 0.5 + 6) continue;
      if (Math.abs(o.y - s.y) < (s.r + o.r) * 0.95) { blocked = o; break; }
    }
    s.engaged = engaged;
    let slide = false;
    if (blocked && blocked.side === s.side) {
      const band = G.laneH * 0.45, ly = G.laneY[s.lane];
      const up = blocked.y - s.r - blocked.r - 4, dn = blocked.y + s.r + blocked.r + 4;
      const canUp = up > ly - band, canDn = dn < ly + band;
      if (canUp || canDn) {
        slide = true;
        if (Math.abs(s.offT - s.y) < 1 || s.slideOf !== blocked.id) { s.offT = canUp && (!canDn || Math.abs(up - s.y) < Math.abs(dn - s.y)) ? up : dn; s.slideOf = blocked.id; }
      }
    }
    const atLimit = (limit - s.x) * dir <= 0;
    const want = s.hold || atLimit ? 0 : blocked ? (slide ? s.speed * 0.3 : 0) : s.speed;
    s.v += clamp(want - s.v, -60 * dt, (air ? 90 : 30) * dt);
    if (air) s.orbit += dt * (1.2 + 1.6 * (1 - s.v / s.speed));
    if (!s.hold && Math.abs(s.offT - s.y) > 0.5) s.y += clamp(s.offT - s.y, -(air ? 30 : 13) * dt, (air ? 30 : 13) * dt);
    s.x += s.v * dir * dt;
    s.x = s.side === 0 ? Math.min(s.x, limit + 1) : Math.max(s.x, limit - 1);
    s.wakeF += dt * (2 + s.v / 12);
  },
  // fighters & dive bombers patrol a vertical line; carpet bombers sweep a lane and fly home to reload
  updatePlane(s, dt) {
    const G = this.G, side = G.sides[s.side], foe = G.sides[1 - s.side], dir = side.dir;
    let tx, ty, speed = s.speed;
    s.pull = Math.max(0, (s.pull || 0) - dt);
    if (s.behavior === 'carpet') {
      const turnX = s.side === 0 ? W - COAST - 30 : COAST + 30;
      const ly = G.laneY[s.lane];
      if (s.state === 'out') {
        tx = turnX; ty = ly;
        if ((turnX - s.x) * dir < 30 || s.ammo <= 0) s.state = 'back';
      } else if (s.state === 'back') {
        const car = this.carrierOf(side);
        tx = car ? car.x : s.home.x; ty = car ? car.y : ly;
        if (car ? Math.hypot(s.x - car.x, s.y - car.y) < 40 : Math.abs(s.x - s.home.x) < 30) { s.state = 'reload'; s.reloadT = car ? 2 : 3; }
      } else {
        const car = this.carrierOf(side);
        tx = (car ? car.x : s.home.x) + dir * 20; ty = car ? car.y : ly; speed = s.speed * 0.3;
        s.reloadT -= dt;
        if (s.reloadT <= 0) { for (const mt of s.mounts) if (mt.w.dmg) mt.ammo = 3; s.ammo = s.maxAmmo; s.state = 'out'; }
      }
    } else {
      const want = s.behavior === 'fighter' ? 'air' : 'surface';
      let best = null, bd = s.vision;
      for (const o of G.ships) {
        if (o.dead || o.side === s.side) continue;
        if (want === 'air' ? o.domain !== 'air' : o.domain === 'air') continue;
        if (!this.visibleTo(s.side, o)) continue;
        const d = Math.hypot(o.x - s.x, o.y - s.y);
        if (d < bd && Math.abs(o.x - s.px) < s.vision * 1.2) { bd = d; best = o; }
      }
      s.target = best;
      if (best && s.pull <= 0) { tx = best.x; ty = best.y; }
      else if (best) { tx = s.x + Math.cos(s.ang + Math.PI / 2) * 200; ty = s.y + Math.sin(s.ang + Math.PI / 2) * 200; }
      else {
        tx = s.px;
        ty = s.patrolDir > 0 ? FIELD_BOT - 50 : FIELD_TOP + 50;
        if (Math.abs(s.x - s.px) < 60 && (ty - s.y) * s.patrolDir < 30) s.patrolDir *= -1;
      }
    }
    // steer toward (tx, ty)
    const want = Math.atan2(ty - s.y, tx - s.x) - Math.PI / 2;
    const turn = (s.behavior === 'carpet' ? 1.4 : 2.6) * dt;
    s.ang += clamp(angDiff(s.ang, want), -turn, turn);
    s.v += clamp(speed - s.v, -80 * dt, 80 * dt);
    s.x += Math.cos(s.ang + Math.PI / 2) * s.v * dt;
    s.y += Math.sin(s.ang + Math.PI / 2) * s.v * dt;
    s.x = clamp(s.x, 40, W - 40); s.y = clamp(s.y, FIELD_TOP + 10, FIELD_BOT - 10);
  },
  updateMounts(s, dt) {
    const G = this.G;
    if (s.flareCd > 0) s.flareCd -= dt;
    if (G.sides[s.side].research.done.damagectl && s.hp < s.maxhp) s.hp = Math.min(s.maxhp, s.hp + RESEARCH.damagectl.regen * dt);
    if (s.hp < s.maxhp * 0.45 && s.domain !== 'sub') {
      s.smokeT -= dt;
      if (s.smokeT <= 0 && G.fx.length < FX_CAP) { s.smokeT = 0.12; G.fx.push({ type: 'smoke', x: s.x + rand(-6, 6), y: s.y + rand(-6, 6), vx: rand(-8, 8), vy: rand(-20, -10), t: 1.2, max: 1.2, size: rand(5, 9) * s.scale / SHIP_SCALE }); }
    }
    // weapons
    const c = Math.cos(s.ang), sn = Math.sin(s.ang);
    for (const mt of s.mounts) {
      const w = mt.w; if (mt.wk === 'none' || w.passive) continue;
      const lx = (mt.m.x - 64) * s.scale, ly = (mt.m.y - 64) * s.scale;
      const wx = s.x + lx * c - ly * sn, wy = s.y + lx * sn + ly * c;
      mt.cd -= dt;
      if (mt.ft > 0) { mt.ft -= dt; mt.frame = mt.ft > 0 ? 1 + Math.floor((1 - mt.ft / 0.3) * 3) : 0; }
      if (w.antitorp) {
        if (mt.cd <= 0) {
          let tgt = null, bd = mt.range;
          for (const p of G.projs) {
            if (p.dead || p.side === s.side || p.kind !== 'torpedo' || p.delay > 0) continue;
            const d = Math.hypot(p.x - wx, p.y - wy); if (d < bd) { bd = d; tgt = p; }
          }
          if (tgt) {
            mt.cd = w.reload; tgt.dead = true;
            G.tracers.push({ x1: wx, y1: wy, x2: tgt.x, y2: tgt.y, t: 0.25, max: 0.25, color: '#8fd7ff', w: 2 });
            this.fx('torpHit', tgt.x, tgt.y); this.sfx('splash', { x: wx, vol: 0.5 });
          }
        }
        continue;
      }
      if (w.antimissile) {
        // silo missiles: smShots charges, one back every CIWS_SM_CD seconds (so a ship can't stop an endless stream)
        if (mt.smc == null) { mt.smc = w.smShots || 1; mt.smt = 0; }
        if (mt.smc < (w.smShots || 1)) { mt.smt -= dt; if (mt.smt <= 0) { mt.smc++; mt.smt = CIWS_SM_CD; } }
        let sm = null;
        if (mt.smc > 0) for (const m of G.missiles) { if (m.dead || m.side === s.side || m.t < 0.55 * m.T || MISSILES[m.key].noIntercept || MISSILES[m.key].intercept) continue; if (Math.hypot(m.x - wx, m.y - m.h - wy) < mt.range) { sm = m; break; } }
        if (sm) {
          mt.smc--; if (mt.smt <= 0) mt.smt = CIWS_SM_CD;
          const ex = sm.x, ey = sm.y - sm.h;
          for (let i = 0; i < 4; i++) G.tracers.push({ x1: wx, y1: wy, x2: ex + rand(-5, 5), y2: ey + rand(-5, 5), t: 0.08 + i * 0.03, max: 0.2, color: '#ffe27a', w: 1.2 });
          sm.dead = true; this.fx('airburst', ex, ey); G.texts.push({ x: ex, y: ey - 20, text: 'INTERCEPTED', t: 1.2, max: 1.2, color: '#ffe27a', size: 16 });
          this.sfx('intercept', { x: wx, vol: 0.4 });
        } else if (mt.cd <= 0) {   // ordinary missiles and rockets at the gun's reload
          let tgt = null, bd = mt.range;
          for (const p of G.projs) {
            if (p.dead || p.side === s.side || (p.kind !== 'missile' && p.kind !== 'rocket') || p.delay > 0) continue;
            const d = Math.hypot(p.x - wx, p.y - (p.h || 0) - wy); if (d < bd) { bd = d; tgt = p; }
          }
          if (tgt) {
            mt.cd = w.reload;
            const ex = tgt.x, ey = tgt.y - (tgt.h || 0);
            for (let i = 0; i < 4; i++) G.tracers.push({ x1: wx, y1: wy, x2: ex + rand(-5, 5), y2: ey + rand(-5, 5), t: 0.08 + i * 0.03, max: 0.2, color: '#ffe27a', w: 1.2 });
            tgt.dead = true; this.fx('flakPop', ex, ey);
            this.sfx('intercept', { x: wx, vol: 0.4 });
          }
        }
        continue;
      }
      if (w.support) {
        if (mt.cd <= 0) {
          mt.cd = 1;
          let best = null, bv = 0.98;
          for (const o of G.ships) {
            if (o.dead || o.side !== s.side) continue;
            const f = o.hp / o.maxhp;
            if (f < bv && dist2(o.x, o.y, wx, wy) < w.range * w.range) { bv = f; best = o; }
          }
          if (best) {
            best.hp = Math.min(best.maxhp, best.hp + w.heal);
            G.tracers.push({ x1: wx, y1: wy, x2: best.x, y2: best.y, t: 0.35, max: 0.35, color: '#7dffa8', w: 2 });
            G.fx.push({ type: 'heal', x: best.x, y: best.y - 10, vx: 0, vy: -20, t: 0.8, max: 0.8, size: 4 });
          }
        }
        continue;
      }
      mt.rt -= dt;
      if (s.behavior === 'carpet' && mt.ammo <= 0) continue;
      const wr = { hits: w.hits, range: mt.range };
      // re-pick every 0.35s, or at once when the target is lost; with nothing in range, look again every 0.2s (not every frame)
      if (mt.rt <= 0 || (mt.tgt && !this.validTarget(mt.tgt, s.side, wx, wy, wr))) { mt.tgt = this.findTarget(s.side, wx, wy, mt.range, w.hits); mt.rt = mt.tgt ? 0.35 : 0.2; }
      if (s.raid && w.hits && w.hits.shore) { const fh = G.sides[1 - s.side].hq; if (fh.hp > 0 && Math.hypot(fh.x - wx, fh.y - wy) - fh.r <= mt.range) mt.tgt = fh; }
      const t = mt.tgt;
      let aimOk = true;
      const rotates = !!w.art;
      if (t) {
        const want = Math.atan2(t.y - wy, t.x - wx) - Math.PI / 2;
        if (rotates) {
          const d = angDiff(mt.ang, want), turn = (w.size === 'L' ? 2.0 : 4.5) * dt;
          mt.ang += clamp(d, -turn, turn);
          aimOk = Math.abs(d) < 0.2;
        }
      } else if (rotates) {
        const d = angDiff(mt.ang, s.ang); mt.ang += clamp(d, -1.5 * dt, 1.5 * dt);
      }
      if (t && mt.cd <= 0 && aimOk) {
        mt.cd = w.reload * rand(0.9, 1.1);
        const n0 = G.projs.length;
        this.fireWeapon(s, mt, w, wx, wy, t, s.dmgMul * (1 + VETERANCY.dmg * (s.rank || 0)), s.scale);
        if (s.raid) for (let k = n0; k < G.projs.length; k++) G.projs[k].raid = s.raid;
        if (this.inSiege(s)) for (let k = n0; k < G.projs.length; k++) G.projs[k].siege = 1;
        if (s.behavior === 'carpet') { mt.ammo--; s.ammo--; }
        if (s.behavior === 'dive' && (w.proj === 'bomb' || w.proj === 'torpedo')) s.pull = 1.4;
      }
    }
  },
  // siege zone: within SIEGE.zone of the map of the enemy coast (unit shots from here hit bunkers harder)
  inSiege(s) { return SIEGE.on && (s.side === 0 ? s.x - (W - COAST) : COAST - s.x) > -SIEGE.zone * W; },
  validTarget(t, sideIdx, x, y, w) {
    if (!t || t.dead || t.side === sideIdx || t.hp <= 0) return false;
    if (!effMul(w.hits, t) || !this.visibleTo(sideIdx, t)) return false;
    return Math.hypot(t.x - x, t.y - y) - t.r <= w.range;
  },
  // hits: domain multipliers; picks the closest unit it can damage (best multiplier wins ties), else a shore building
  findTarget(sideIdx, x, y, range, hits) {
    const G = this.G;
    let best = null, bd = Infinity;
    for (const o of G.ships) {
      if (o.dead || o.side === sideIdx) continue;
      const d = Math.hypot(o.x - x, o.y - y) - o.r;   // cheap distance test first
      if (d > range || d >= bd) continue;
      if (!effMul(hits, o) || !this.visibleTo(sideIdx, o)) continue;
      bd = d; best = o;
    }
    if (!(hits && hits.shore)) return best;
    const foe = G.sides[1 - sideIdx];
    for (const b of foe.buildings) {
      if (b.dead || !this.knowsBuilding(sideIdx, b)) continue;   // only buildings this side has scouted (or the bunker)
      const d = Math.hypot(b.x - x, b.y - y) - b.r;
      if (d <= range && d < bd) { bd = d; best = b; }
    }
    return best;
  },
  fireWeapon(src, mt, w, wx, wy, t, mul, scale) {
    const G = this.G, a = mt.ang + Math.PI / 2;
    const by = src.design ? src : null;   // the firing unit (kill credit for veterancy); shore guns get none
    if (t.parts) t = this.bossAim(t, wx, wy);
    const barrels = w.barrels || 1, salvo = w.salvo || 1, hits = w.hits;
    const leadPos = (from, sp) => {
      const lead = Math.hypot(t.x - from.x, t.y - from.y) / sp;
      const vx = t.v ? t.v * G.sides[t.side].dir : 0;
      return { x: t.x + vx * lead, y: t.y };
    };
    if (w.proj === 'shell') {
      let reach = 0, ms = scale;
      if (w.art) {
        const art = CANNON_ART[w.art];
        ms = mountScale(src.hull || 'gunboat', mt.m ? mt.m.t : 'L', mt.wk, scale / SHIP_SCALE * 0.62);
        reach = (art.tip - art.py) * ms;
        mt.ft = 0.3;
      }
      const fa = w.art ? a : Math.atan2(t.y - wy, t.x - wx);
      for (let b = 0; b < barrels; b++) {
        const off = barrels > 1 ? (b ? 1 : -1) * (w.art === 2 ? 7 : 4) * ms : 0;
        const mx = wx + Math.cos(fa) * reach - Math.sin(fa) * off, my = wy + Math.sin(fa) * reach + Math.cos(fa) * off;
        const lp = leadPos({ x: mx, y: my }, w.pspeed);
        const spread = t.domain === 'air' ? 10 : 6;
        G.projs.push({ src: by, kind: 'shell', side: src.side, x: mx, y: my, sx: mx, sy: my, tx: lp.x + rand(-spread, spread), ty: lp.y + rand(-spread, spread), sp: w.pspeed, dmg: w.dmg * mul, splash: w.splash || 0, heavy: w.size === 'L' && !!w.art && w.art <= 2, rail: mt.wk === 'railgun', delay: b * 0.07, hits, flak: mt.wk === 'flakgun' || hits.air > 1 });
        if (w.art) G.fx.push({ type: 'muzzle', x: mx, y: my, a: fa - Math.PI / 2, t: 0.12, max: 0.12, size: w.art <= 2 ? ms * 1.4 : ms * 1.6, big: w.art <= 2 });
      }
      this.sfx(w.sfx, { x: wx, vol: w.art && w.art <= 2 ? 1 : 0.7 });
    } else if (w.proj === 'torpedo' && t.isB) {
      // torpedoes can't swim up the beach: launch as a pop-up missile against shore targets
      G.projs.push({ src: by, kind: 'missile', side: src.side, x: wx, y: wy, sx: wx, sy: wy, tgt: t, tx: t.x, ty: t.y, sp: 360, dmg: w.dmg * mul, splash: 26, delay: 0, t: 0, trail: 0, hits: { shore: hitMul(w, 'shore') } });
      this.sfx('whoosh', { x: wx, vol: 0.6 });
    } else if (w.proj === 'arc') {
      // a high lob at the spot the target is on now: anything that keeps moving sails out of it
      mt.ft = 0.3;
      G.projs.push({ src: by, kind: 'arty', side: src.side, x: wx, y: wy, sx: wx, sy: wy, tx: t.x + rand(-8, 8), ty: t.y + rand(-8, 8), sp: w.pspeed, dmg: w.dmg * mul, splash: w.splash, hits, h: 0 });
      G.fx.push({ type: 'muzzle', x: wx, y: wy, a: a - Math.PI / 2, t: 0.12, max: 0.12, size: scale * 1.2, big: true });
      this.sfx(w.sfx, { x: wx, vol: 0.8 });
    } else if (w.proj === 'torpedo') {
      G.projs.push({ src: by, kind: 'torpedo', side: src.side, x: wx, y: wy, a: Math.atan2(t.y - wy, t.x - wx), sp: w.pspeed, dmg: w.dmg * mul, tgt: t, life: (w.range * 1.5) / w.pspeed, trail: 0, hits, turn: w.turn || 1.4, splash: w.splash || 0 });
      this.sfx('launch', { x: wx, vol: 0.6 });
    } else if (w.proj === 'rocket') {
      for (let i = 0; i < salvo; i++) {
        G.projs.push({ src: by, kind: 'rocket', side: src.side, x: wx, y: wy, sx: wx, sy: wy, tx: t.x + rand(-28, 28), ty: t.y + rand(-28, 28), sp: w.pspeed * rand(0.9, 1.1), dmg: w.dmg * mul, splash: w.splash, delay: i * 0.12, trail: 0, hits });
      }
      this.sfx('rocket_fire', { x: wx });
    } else if (w.proj === 'missile') {
      for (let i = 0; i < salvo; i++) {
        G.projs.push({ src: by, kind: 'missile', side: src.side, x: wx, y: wy, sx: wx, sy: wy, tgt: t, tx: t.x, ty: t.y, sp: w.pspeed, dmg: w.dmg * mul, splash: w.splash || 12, delay: i * 0.25, t: 0, trail: 0, hits, aa: !!hits.air && !hits.sea });
      }
      this.sfx('whoosh', { x: wx, vol: 0.6 });
    } else if (w.proj === 'depth' || w.proj === 'bomb') {
      const n = w.salvo || (w.proj === 'depth' ? 2 : 1), per = w.salvo ? w.dmg * mul : w.dmg * mul / n, sp = w.salvo ? 26 : 14;
      for (let i = 0; i < n; i++) {
        const tx = t.x + rand(-sp, sp), ty = t.y + rand(-sp, sp);
        G.projs.push({ src: by, kind: w.proj, side: src.side, x: wx, y: wy, sx: wx, sy: wy, tx, ty, sp: w.pspeed, dmg: per, splash: w.splash, delay: i * (w.salvo ? 0.1 : 0.18), hits, h: 0 });
      }
      this.sfx(w.proj === 'bomb' ? 'whoosh' : 'launch', { x: wx, vol: 0.5 });
    }
  },

  /* ---------- buildings ---------- */
  updateBuilding(b, side, dt) {
    const G = this.G;
    b.flash = Math.max(0, (b.flash || 0) - dt);
    b.anim = (b.anim || 0) + dt;
    if (b.launchT) b.launchT = Math.max(0, b.launchT - dt);
    if (b.build > 0) { b.build -= dt; if (b.build <= 0) this.sfxFor(side, 'build', { x: b.x, vol: 0.5 }); return; }
    if (b.kind === 'silo') this.updateSilo(b, side, dt);
    if (b.hp < b.maxhp * 0.4 && Math.random() < dt * 6) G.fx.push({ type: 'smoke', x: b.x + rand(-20, 20), y: b.y + rand(-20, 20), vx: rand(-6, 6), vy: rand(-26, -14), t: 1.4, max: 1.4, size: rand(6, 11) });
    if (b.kind === 'hq') {
      // built-in bunker artillery (level follows the bunker)
      if (b.aim && !b.noArty) {
        const B2 = BUILDINGS.arty, L = Math.min(5, side.baseLvl), gx = this.hqArtyX(side), gy = b.y;
        b.acd -= dt;
        const want = Math.atan2(b.aim.y - gy, b.aim.x - gx) - Math.PI / 2;
        b.aang += clamp(angDiff(b.aang, want), -1.6 * dt, 1.6 * dt);
        if (b.aft > 0) { b.aft -= dt; b.aframe = b.aft > 0 ? 1 + Math.floor((1 - b.aft / 0.3) * 3) : 0; }
        if (b.acd <= 0 && Math.abs(angDiff(b.aang, want)) < 0.1) {
          b.acd = B2.reload[L - 1]; b.aft = 0.3;
          const sc = 46, tx = b.aim.x + rand(-sc, sc), ty = b.aim.y + rand(-sc, sc);
          const a = b.aang + Math.PI / 2, mx = gx + Math.cos(a) * 34, my = gy + Math.sin(a) * 34;
          G.projs.push({ kind: 'arty', side: side.i, x: mx, y: my, sx: mx, sy: my, tx, ty, sp: 520, dmg: B2.dmg[L - 1], splash: B2.splash, hits: side.research.done.depthshells ? { sea: 1, sub: 1 } : { sea: 1 }, h: 0 });
          G.fx.push({ type: 'muzzle', x: mx, y: my, a: b.aang, t: 0.14, max: 0.14, size: 1.1, big: true });
          this.sfx('cannon_heavy', { x: gx, vol: 0.8 });
        }
      }
      // the bunker's own guns: one flak gun (aircraft) and one depth-charge rack (subs)
      for (let k = 0; k < HQ_GUNS.length; k++) {
        const HG = HQ_GUNS[k], W2 = WEAPONS[HG.wk];
        const gx = b.x + (side.i === 0 ? 40 : -40), gy = b.y + (k ? 40 : -40);
        b.cds[k] -= dt;
        const w = { range: HG.range, hits: W2.hits };
        if (!this.validTarget(b.tgt[k], side.i, gx, gy, w)) b.tgt[k] = this.findTarget(side.i, gx, gy, HG.range, W2.hits);
        const t = b.tgt[k];
        if (t && !t.isB) {
          const want = Math.atan2(t.y - gy, t.x - gx) - Math.PI / 2;
          b.angs[k] += clamp(angDiff(b.angs[k], want), -4 * dt, 4 * dt);
          if (b.cds[k] <= 0) {
            b.cds[k] = W2.reload;
            this.fireWeapon({ side: side.i, hull: 'gunboat' }, { ang: b.angs[k], wk: HG.wk, m: { t: 'S' } }, { ...W2, range: HG.range }, gx, gy, t, 1, 0.75);
          }
        }
      }
      return;
    }
    const B = BUILDINGS[b.kind];
    if (b.kind === 'radar') { b.ang = (b.ang || 0) + dt * 1.6; return; }
    if (b.kind === 'repair') {
      const B = BUILDINGS.repair, L = b.lvl - 1, hq = side.hq;
      b.rt = (b.rt || 0) - dt;
      const pulse = b.rt <= 0; if (pulse) b.rt = 0.6;
      // contested: enemy ships inside the dock's range halve the bunker patching
      b.ct = (b.ct || 0) - dt;
      if (b.ct <= 0) { b.ct = 0.5; const r2 = B.range[L] * B.range[L]; b.contested = G.ships.some(o => !o.dead && o.side !== side.i && o.domain !== 'air' && dist2(o.x, o.y, b.x, b.y) < r2); }
      // HQ Repair: patches the bunker only (ships are not repaired)
      b.busy = hq.hp > 0 && hq.hp < hq.maxhp;
      if (b.busy) hq.hp = Math.min(hq.maxhp, hq.hp + B.bunker[L] * (b.contested ? B.contested : 1) * dt);
      return;
    }
    if (b.kind === 'scrapper') return;
    if (b.kind === 'arty') {
      b.cd -= dt;
      if (b.aim) {
        const want = Math.atan2(b.aim.y - b.y, b.aim.x - b.x) - Math.PI / 2;
        b.ang += clamp(angDiff(b.ang, want), -1.6 * dt, 1.6 * dt);
        if (b.ft > 0) { b.ft -= dt; b.frame = b.ft > 0 ? 1 + Math.floor((1 - b.ft / 0.3) * 3) : 0; }
        if (b.cd <= 0 && Math.abs(angDiff(b.ang, want)) < 0.1) {
          b.cd = B.reload[b.lvl - 1]; b.ft = 0.3;
          const sc = 46, tx = b.aim.x + rand(-sc, sc), ty = b.aim.y + rand(-sc, sc);
          const a = b.ang + Math.PI / 2, mx = b.x + Math.cos(a) * 40, my = b.y + Math.sin(a) * 40;
          G.projs.push({ kind: 'arty', side: side.i, x: mx, y: my, sx: mx, sy: my, tx, ty, sp: 520, dmg: B.dmg[b.lvl - 1], splash: B.splash, hits: side.research.done.depthshells ? { sea: 1, sub: 1 } : { sea: 1 }, h: 0 });
          G.fx.push({ type: 'muzzle', x: mx, y: my, a: b.ang, t: 0.14, max: 0.14, size: 1.3, big: true });
          G.fx.push({ type: 'smoke', x: mx, y: my, vx: rand(-10, 10), vy: rand(-20, -5), t: 1.2, max: 1.2, size: 10 });
          this.sfx('cannon_heavy', { x: b.x });
          G.shake = Math.max(G.shake, 2);
        }
      }
      return;
    }
    if (b.kind === 'gun') {
      const range = B.range[b.lvl - 1];
      b.cd -= dt; b.rt -= dt;
      if (b.ft > 0) { b.ft -= dt; b.frame = b.ft > 0 ? 1 + Math.floor((1 - b.ft / 0.3) * 3) : 0; }
      const bh = { sea: 1, sub: 1 };
      if (b.rt <= 0 || !this.validTarget(b.tgt, side.i, b.x, b.y, { range, hits: bh })) { b.tgt = this.findTarget(side.i, b.x, b.y, range, bh); b.rt = 0.4; }
      if (b.tgt) {
        const want = Math.atan2(b.tgt.y - b.y, b.tgt.x - b.x) - Math.PI / 2;
        const d = angDiff(b.ang, want); b.ang += clamp(d, -2.2 * dt, 2.2 * dt);
        if (b.cd <= 0 && Math.abs(d) < 0.15) {
          b.cd = B.reload[b.lvl - 1];
          const w = { ...WEAPONS.naval, ...(b.lvl > 1 ? { art: 2 } : {}), dmg: B.dmg[b.lvl - 1], range, barrels: B.barrels[b.lvl - 1], hits: bh };
          this.fireWeapon({ side: side.i, hull: 'dreadnought' }, { ang: b.ang, wk: w.art === 2 ? 'twinnaval' : 'naval', m: { t: 'L' }, set ft(v) { b.ft = v; } }, w, b.x, b.y, b.tgt, 1, SHIP_SCALE * 1.25);
        }
      }
    } else if (b.kind === 'flak') {
      const range = B.range[b.lvl - 1] * (side.research.done.proxfuse ? RESEARCH.proxfuse.flakRange : 1);
      b.cd -= dt; b.icd -= dt; b.rt -= dt;
      // flak can't touch strategic missiles any more: only CIWS shoots them down
      const fh = { air: CRIT, sea: 1 };
      if (b.rt <= 0 || !this.validTarget(b.tgt, side.i, b.x, b.y, { range, hits: fh })) { b.tgt = this.findTarget(side.i, b.x, b.y, range, { air: 1 }) || this.findTarget(side.i, b.x, b.y, range * 0.8, { sea: 1 }); b.rt = 0.4; }
      if (b.tgt) {
        const want = Math.atan2(b.tgt.y - b.y, b.tgt.x - b.x) - Math.PI / 2;
        b.ang += clamp(angDiff(b.ang, want), -6 * dt, 6 * dt);
        if (b.cd <= 0) {
          b.cd = B.reload;
          this.fireWeapon({ side: side.i, hull: 'gunboat' }, { ang: b.ang, wk: 'flakgun', m: { t: 'S' } }, { ...WEAPONS.flakgun, dmg: B.dmg[b.lvl - 1], range, hits: fh }, b.x, b.y, b.tgt, 1, SHIP_SCALE * 1.3);
        }
      }
    }
  },

  /* ---------- projectiles ---------- */
  updateProjs(dt) {
    const G = this.G;
    for (const p of G.projs) {
      if (p.dead) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      if (p.kind === 'shell' || p.kind === 'rocket') {
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), step = p.sp * dt;
        if (p.kind === 'rocket') { p.trail -= dt; if (p.trail <= 0) { p.trail = 0.03; if (G.fx.length < FX_CAP) G.fx.push({ type: 'puff', x: p.x, y: p.y, vx: 0, vy: 0, t: 0.4, max: 0.4, size: 3 }); } }
        if (d <= step) { p.x = p.tx; p.y = p.ty; p.dead = true; this.impact(p); }
        else { p.x += dx / d * step; p.y += dy / d * step; p.a = Math.atan2(dy, dx); }
      } else if (p.kind === 'torpedo') {
        p.life -= dt;
        if (p.tgt && !p.tgt.dead) {
          const want = Math.atan2(p.tgt.y - p.y, p.tgt.x - p.x);
          p.a += clamp(angDiff(p.a, want), -(p.turn || 1.4) * dt, (p.turn || 1.4) * dt);
        }
        p.x += Math.cos(p.a) * p.sp * dt; p.y += Math.sin(p.a) * p.sp * dt;
        p.trail -= dt;
        if (p.trail <= 0) { p.trail = 0.05; if (G.fx.length < FX_CAP) G.fx.push({ type: 'bubble', x: p.x, y: p.y, vx: 0, vy: 0, t: 0.9, max: 0.9, size: rand(1.5, 3) }); }
        for (const o of G.ships) {
          if (o.dead || o.side === p.side || !effMul(p.hits, o)) continue;
          if (dist2(o.x, o.y, p.x, p.y) < (o.r + 3) * (o.r + 3) || (Math.abs(o.y - p.y) < o.r && Math.abs(o.x - p.x) < o.len * 0.45)) {
            p.dead = true; if (this.isGuest()) break;
            if (p.splash) { for (const o2 of G.ships) { if (o2.dead || o2.side === p.side) continue; const m2 = effMul(p.hits, o2); if (m2 && Math.hypot(o2.x - p.x, o2.y - p.y) - o2.r < p.splash) this.damage(o2, p.dmg, p.side, p, m2); } this.fx('boom', p.x, p.y); }
            else this.damage(o, p.dmg, p.side, p, effMul(p.hits, o));
            this.fx(o.domain === 'sub' ? 'depthBlast' : 'torpHit', p.x, p.y); this.sfx('boom_heavy', { x: p.x, vol: 0.6 }); break;
          }
        }
        if (!p.dead && (p.life <= 0 || p.x < COAST - 10 || p.x > W - COAST + 10)) { p.dead = true; if (!this.isGuest()) this.fx('splash', p.x, p.y); }
      } else if (p.kind === 'depth' || p.kind === 'bomb' || p.kind === 'arty') {
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), step = p.sp * dt;
        const total = Math.hypot(p.tx - p.sx, p.ty - p.sy) + 1;
        p.h = p.kind === 'arty' ? Math.sin(clamp(1 - d / total, 0, 1) * Math.PI) * Math.min(240, total * 0.25) : p.kind === 'depth' ? Math.sin(clamp(1 - d / total, 0, 1) * Math.PI) * Math.min(40, total * 0.3) : 26 * clamp(d / total, 0, 1);
        if (d <= step) { p.x = p.tx; p.y = p.ty; p.dead = true; this.impact(p); }
        else { p.x += dx / d * step; p.y += dy / d * step; p.a = Math.atan2(dy, dx); }
      } else if (p.kind === 'missile') {
        const pt = p.tgt;
        if (p.aa && pt && pt.flares > 0 && !pt.dead && pt.flareCd <= 0 && dist2(pt.x, pt.y, p.x, p.y) < 150 * 150) {
          pt.flares--; pt.flareCd = 0.4; p.tgt = null; p.tx = pt.x + rand(-90, 90); p.ty = pt.y + rand(-90, 90);
          this.fx('flakPop', pt.x, pt.y); this.fx('flakPop', p.tx, p.ty);
        }
        if (p.tgt && !p.tgt.dead) { p.tx = p.tgt.x; p.ty = p.tgt.y; }
        p.t += dt;
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), step = p.sp * dt;
        p.trail -= dt; if (p.trail <= 0) { p.trail = 0.025; if (G.fx.length < FX_CAP) G.fx.push({ type: 'puff', x: p.x, y: p.y - (p.h || 0), vx: rand(-5, 5), vy: rand(-5, 5), t: 0.6, max: 0.6, size: 3.5 }); }
        const total = Math.hypot(p.tx - p.sx, p.ty - p.sy) + 1;
        p.h = Math.sin(clamp(1 - d / total, 0, 1) * Math.PI) * Math.min(60, total * 0.15);
        if (d <= step || p.t > 6) { p.dead = true; this.impact(p); }
        else { p.x += dx / d * step; p.y += dy / d * step; p.a = Math.atan2(dy, dx); }
      }
    }
    keepAlive(G.projs);
  },
  impact(p) {
    this.raidP = p.raid ? p : null;
    try { return this.impactInner(p); } finally { this.raidP = null; }
  },
  impactInner(p) {
    const G = this.G;
    if (this.isGuest()) return;
    let hit = false;
    const foe = G.sides[1 - p.side];
    const onLand = p.x < COAST || p.x > W - COAST;
    const hits = p.hits || { sea: 1, shore: 1 };
    if (p.splash) {
      for (const o of G.ships) {
        if (o.dead || o.side === p.side) continue;
        const m = effMul(hits, o); if (!m) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y) - o.r;
        if (d < p.splash) { this.damage(o, p.dmg, p.side, p, m); hit = true; if (m >= CRIT) this.critHit(o); }
      }
      if (hits.shore) {  // the base takes one hit per blast, however many buildings it covers
        let bb = null, bf = 0;
        for (const b of foe.buildings) {
          if (b.dead) continue;
          const d = Math.hypot(b.x - p.x, b.y - p.y) - b.r;
          if (d < p.splash) { bf = 1; bb = b; break; }
        }
        if (bb) { if (p.siege) foe.hq.siegeT = 1; this.damage(bb, p.dmg * hits.shore * bf * (p.siege ? SIEGE.mul : 1), p.side); hit = true; }
      }
    } else {
      let best = null, bd = 1e9, bm = 0;
      for (const o of G.ships) {
        if (o.dead || o.side === p.side) continue;
        const m = effMul(hits, o); if (!m) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y) - o.r;
        if (d < (o.domain === 'air' ? 9 : 5) && d < bd) { bd = d; best = o; bm = m; }
      }
      if (!best && hits.shore) for (const b of foe.buildings) {
        if (b.dead) continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y) - b.r;
        if (d < 5 && d < bd) { bd = d; best = b; bm = hits.shore; }
      }
      if (best && best.isB && p.siege) foe.hq.siegeT = 1;
      if (best) { this.damage(best, p.dmg * (best.isB && p.siege ? SIEGE.mul : 1), p.side, p, bm); hit = true; if (bm >= CRIT && !best.isB) this.critHit(best); }
    }
    if (p.kind === 'depth') { this.fx(hit ? 'depthBlast' : 'splash', p.x, p.y); this.sfx(hit ? 'boom_heavy' : 'splash', { x: p.x, vol: 0.5 }); return; }
    if (p.kind === 'arty') { this.fx(hit || onLand ? 'boomBig' : 'torpHit', p.x, p.y); this.sfx('boom_heavy', { x: p.x, vol: 0.7 }); return; }
    if (p.kind === 'shell' && p.flak) { this.fx('flakPop', p.x, p.y); if (hit) this.sfx('hit', { x: p.x, vol: 0.5 }); return; }
    if (p.kind === 'missile' && p.aa) { this.fx(hit ? 'airburst' : 'flakPop', p.x, p.y); this.sfx('boom_small', { x: p.x, vol: 0.4 }); return; }
    if (p.kind === 'shell' && !p.heavy) {
      if (hit) { this.fx('spark', p.x, p.y); this.sfx('hit', { x: p.x, vol: 0.6 }); }
      else this.fx(onLand ? 'dustSmall' : 'splashSmall', p.x, p.y);
    } else if (p.kind === 'shell') {
      this.fx(hit ? 'boom' : onLand ? 'dust' : 'splash', p.x, p.y);
      this.sfx(hit ? 'boom_small' : 'splash', { x: p.x, vol: 0.7 });
    } else {
      this.fx(hit || onLand ? 'boom' : 'splash', p.x, p.y);
      this.sfx('boom_rocket', { x: p.x, vol: 0.5 });
    }
  },

  // super effective hit: a starburst + 2.5x tag over the target (at most one per target every 0.8s) and a yellow hp flash
  critHit(o) {
    const G = this.G;
    o.critT = 0.35;
    if ((o.critFxT || 0) > G.time) return;
    o.critFxT = G.time + 0.8;
    this.fx('crit', o.x, o.y - (o.r || 10) * 0.6);
    this.sfx('hit', { x: o.x, vol: 0.55, rate: 1.6 });
  },
  // mul: the weapon's multiplier vs this target (2.5 = super effective), applied after armor: (damage - armor) x mul
  damage(e, amt, srcSide, at, mul) {
    const G = this.G;
    if (e.dead || (!e.isB && e.hp <= 0)) return;
    if (!e.isB && e.armor) amt = Math.max(1, amt - e.armor);
    if (mul != null) amt *= mul;
    // Barrage charge: only damage dealt to the enemy (units or bunker) fills it; a Barrage never charges the next one
    if (G.specialOn && !this.noCharge && srcSide != null && srcSide !== e.side && G.sides[srcSide]) {
      const sd = G.sides[srcSide]; sd.special = Math.min(SPECIALS.barrage.charge, (sd.special || 0) + amt);
    }
    if (e.parts) {   // multi-part boss: a hit near a live part damages that part first
      const P = at ? this.partAt(e, at.x, at.y) : null;
      if (P) { P.hp -= amt; e.flash = 0.12; if (P.hp <= 0) this.breakPart(e, P); this.bossPhase(e); return; }
      e.hp -= amt; e.flash = 0.12;
      if (e.hp <= 0) this.killShip(e, srcSide, at); else this.bossPhase(e);
      return;
    }
    if (e.isB) {
      // buildings are indestructible: every hit on the shore comes off the base's HP
      e.flash = 0.12;
      const hq = G.sides[e.side].hq, owner = G.sides[e.side];
      if (hq.hp <= 0) return;
      amt *= G.otMul || 1;   // Rising Tide: both bunkers take the same extra damage
      hq.hp -= amt; hq.flash = 0.12; hq.dmgAcc = (hq.dmgAcc || 0) + amt;
      if (amt >= 60) G.shake = Math.max(G.shake, Math.min(5, amt / 30));
      // raiders plunder supply from the damage they deal to the enemy base
      const rp = this.raidP;
      if (rp && rp.side !== e.side) {
        const rs = G.sides[rp.side], gain = amt * rp.raid;
        rs.supply += gain; rs.raidAcc = (rs.raidAcc || 0) + gain; rs.stats.raided = (rs.stats.raided || 0) + gain;
        if (rs.raidAcc >= 8) { if (rs.human) G.texts.push({ x: e.x, y: e.y - 30, text: '+' + Math.round(rs.raidAcc) + ' plunder', t: 1.2, max: 1.2, color: '#ffb03c', size: 16 }); rs.raidAcc = 0; }
      }
      if (hq.hp <= 0) this.killBuilding(hq, srcSide);
      return;
    }
    e.hp -= amt; e.flash = 0.12;
    if (e.hp <= 0) {
      if (e.isB) this.killBuilding(e, srcSide); else this.killShip(e, srcSide, at);
    }
  },
  // survivor veterancy: the unit whose shot sank an enemy banks its cost as XP; ranks at VETERANCY.at x its own cost
  gainXp(u, xp) {
    if (!VETERANCY.on) return;   // veterancy removed (user's call)
    if (!u || u.dead || u.boss || !(u.cost > 0)) return;
    u.xp = (u.xp || 0) + xp;
    while ((u.rank || 0) < VETERANCY.at.length && u.xp >= VETERANCY.at[u.rank || 0] * u.cost) {
      const base = u.maxhp / (1 + VETERANCY.hp * (u.rank || 0));
      u.rank = (u.rank || 0) + 1;
      u.maxhp += base * VETERANCY.hp;
      u.hp = Math.min(u.maxhp, u.hp + base * VETERANCY.hp + u.maxhp * VETERANCY.heal);
      this.fx('rankUp', u.x, u.y);
    }
  },
  killShip(s, srcSide, at) {
    const G = this.G;
    s.dead = true;
    if (at && at.src && at.src.side !== s.side) this.gainXp(at.src, s.cost);
    if (G.bossStrike && G.bossStrike.id === s.id) G.bossStrike = null;
    const killer = G.sides[srcSide], owner = G.sides[s.side];
    let yardLv = 0;
    if (killer) for (const b of killer.buildings) if (b.kind === 'scrapper' && b.build <= 0) { yardLv = Math.max(yardLv, b.lvl); b.haul = 1; }
    const bounty = Math.round(s.cost * (BOUNTY + (yardLv ? BUILDINGS.scrapper.salvage[yardLv - 1] : 0) + (killer ? this.perk(killer, 'salvage') : 0)));
    if (killer) { killer.supply += bounty; killer.stats.sunk++; }
    owner.stats.lost++; owner.lastLoss = { x: s.x, y: s.y, t: G.time };
    let shown = bounty;
    if (killer && killer.human) G.texts.push({ x: s.x, y: s.y - 20, text: '+' + shown, t: 1.2, max: 1.2, color: '#ffb03c', size: 18 });
    const sp = HULLS[s.hull].sprite;
    if (s.domain === 'sub') { this.fx('subSink', s.x, s.y); this.sfx('boom_heavy', { x: s.x, vol: 0.6 }); return; }
    if (s.domain === 'air') {
      this.fx(s.boss ? 'bigboom' : 'planeDown', s.x, s.y); this.sfx(s.boss ? 'boom_heavy2' : 'boom_small', { x: s.x });
      if (s.boss) { G.shake = Math.max(G.shake, 14); G.alert = { text: (G.bossDef || BOSS).name + ' SHOT DOWN!', t: 3, side: 0 }; MUSIC.set('battle'); }
      return;
    }
    this.addSinker(s);
    this.fx('sink', s.x, s.y);
    this.fx('hullBlast', s.x, s.y);
    if (s.cost >= 300) G.shake = Math.max(G.shake, 9);
    G.wrecks.push({ x: s.x, y: s.y, ang: s.ang, img: IMG.wreck[sp - 1], water: IMG.wreckWater[sp - 1], scale: s.scale, t: 4, max: 4 });
    this.fx(s.boss ? 'bigboom' : s.hull === 'dreadnought' || s.hull === 'destroyer' ? 'boomBig' : 'boom', s.x, s.y);
    for (let i = 0; i < (s.boss ? 10 : 3); i++) G.wrecks.push({ x: s.x + rand(-s.len * 0.4, s.len * 0.4), y: s.y + rand(-14, 14), ang: rand(0, TAU), img: IMG.wreck[4 + (i % 4)], water: IMG.wreckWater[4 + (i % 4)], scale: s.scale * 0.6, t: rand(2, 3.5), max: 3.5 });
    G.shake = Math.max(G.shake, s.boss ? 18 : s.hull === 'dreadnought' ? 8 : 3);
    this.sfx(s.boss ? 'boom_heavy2' : s.cost > 120 ? 'boom_heavy' : 'boom_small', { x: s.x });
    if (s.boss) {
      G.alert = { text: (G.bossDef || BOSS).name + (s.domain === 'air' ? ' SHOT DOWN!' : ' SUNK!'), t: 3, side: 0 };
      MUSIC.set('battle');
    }
  },
  // render-only sinking hull (the ship itself is already dead for targeting, AI and sync); slots are reused
  addSinker(s) {
    const G = this.G, L = G.sinkers;
    let k = L.find(o => G.time - o.t0 > o.max || G.time < o.t0);
    if (!k) { if (L.length >= 24) return; k = {}; L.push(k); }
    k.x = s.x; k.y = s.y; k.ang = s.ang; k.design = s.design; k.scale = s.scale; k.color = s.color; k.t0 = G.time; k.max = 2.2; k.roll = s.id % 2 ? 1 : -1;
  },
  killBuilding(b, srcSide) {
    const G = this.G;
    if (b.kind === 'hq') { b.hp = 0; this.fx('bigboom', b.x, b.y); return; }
    const owner = G.sides[b.side];
    this.removeBuilding(b);
    this.fx('boomBig', b.x, b.y);
    G.fx.push({ type: 'scorch', x: b.x, y: b.y, t: 14, max: 14, size: 36 });
    G.shake = Math.max(G.shake, 6);
    this.sfx('boom_heavy', { x: b.x });
    if (owner.human) G.alert = { text: BUILDINGS[b.kind].name.toUpperCase() + ' DESTROYED', t: 1.8, side: owner.i };
  },

  /* ---------- strategic missiles in flight ---------- */
  // each side's stored Interceptors launch at incoming enemy missiles (one per missile, never Hammerfall)
  launchInterceptors() {
    const G = this.G;
    for (const side of G.sides) {
      if (side.icptOff || !this.loadedCount(side, 'interceptor')) continue;
      for (const m of G.missiles) {
        if (m.dead || m.side === side.i || m.icpt || MISSILES[m.key].noIntercept || MISSILES[m.key].intercept || m.t < 0.2 * m.T) continue;
        const silos = this.silos(side).filter(b => b.store.includes('interceptor')); if (!silos.length) break;
        const silo = silos.reduce((a, b) => Math.hypot(b.x - m.x, b.y - m.y) < Math.hypot(a.x - m.x, a.y - m.y) ? b : a, silos[0]);
        // meet it where it will be: flight time from the silo, capped so it lands before impact
        const left = m.T - m.t; let Ti = Math.min(left * 0.85, 0.6 + Math.hypot(m.x - silo.x, m.y - silo.y) / 1500);
        if (Ti < 0.25) continue;
        const u = clamp((m.t + Ti) / m.T, 0, 1), e = u * u * (3 - 2 * u);
        const px = m.sx + (m.tx - m.sx) * e, py = m.sy + (m.ty - m.sy) * e, ph = Math.sin(u * Math.PI) * (m.peak || 200);
        silo.store.splice(silo.store.indexOf('interceptor'), 1); silo.launchT = 0.8; m.icpt = true;
        G.missiles.push({ key: 'interceptor', side: side.i, sx: silo.x, sy: silo.y, tx: px, ty: py, hEnd: ph, tgtM: m, t: 0, T: Ti, hp: 1, x: silo.x, y: silo.y, h: 0, trail: 0 });
        this.sfx('whoosh', { x: silo.x, vol: 0.6 });
      }
    }
  },

  updateMissiles(dt) {
    const G = this.G;
    this.launchInterceptors();
    for (const m of G.missiles) {
      if (m.dead) continue;
      m.t += dt;
      if (m.key === 'interceptor') {   // short climb to where its target will be, then both go
        const u = clamp(m.t / m.T, 0, 1), e = u * (2 - u);
        m.x = m.sx + (m.tx - m.sx) * e; m.y = m.sy + (m.ty - m.sy) * e; m.h = m.hEnd * e + Math.sin(u * Math.PI) * 30;
        m.trail -= dt; if (m.trail <= 0) { m.trail = 0.02; G.fx.push({ type: 'puff', x: m.x, y: m.y - m.h, vx: rand(-4, 4), vy: rand(-3, 3), t: 0.7, max: 0.7, size: 3, high: true }); }
        if (u >= 1) {
          m.dead = true; const tg = m.tgtM;
          if (tg && !tg.dead) { tg.dead = true; this.fx('airburst', tg.x, tg.y - tg.h); this.sfx('boom_small', { x: tg.x }); G.texts.push({ x: tg.x, y: tg.y - tg.h - 20, text: 'INTERCEPTED', t: 1.2, max: 1.2, color: '#7fd0e8', size: 16 }); }
          else this.fx('flakPop', m.x, m.y - m.h);
        }
        continue;
      }
      if (m.tgt && !m.tgt.dead) { m.tx = m.tgt.x; m.ty = m.tgt.y; }
      const u = clamp(m.t / m.T, 0, 1);
      const e = u * u * (3 - 2 * u);
      m.x = m.sx + (m.tx - m.sx) * e; m.y = m.sy + (m.ty - m.sy) * e;
      const peak = Math.max(70, Math.min(m.key === 'hammer' ? 420 : 300, Math.min(m.sy, m.ty) - FIELD_TOP - 16));
      m.peak = peak;
      m.h = Math.sin(u * Math.PI) * peak;
      m.trail -= dt;
      if (m.trail <= 0) { m.trail = 0.02; G.fx.push({ type: 'puff', x: m.x + rand(-2, 2), y: m.y - m.h + rand(-2, 2), vx: rand(-6, 6), vy: rand(-4, 4), t: 1.1, max: 1.1, size: m.key === 'hammer' ? 7 : 5, high: true }); }
      if (u >= 1) {
        m.dead = true;
        const M = MISSILES[m.key];
        const foe = G.sides[1 - m.side];
        for (const o of G.ships) {
          if (o.dead || o.side === m.side || !M.hits[o.domain]) continue;
          const d = Math.hypot(o.x - m.tx, o.y - m.ty) - o.r;
          if (d < M.radius) this.damage(o, M.dmg, m.side, m, M.hits[o.domain]);
        }
        // only Hammerfall hurts the bunker (and no missile hits other buildings)
        if (M.hits.shore && Math.hypot(foe.hq.x - m.tx, foe.hq.y - m.ty) - foe.hq.r < M.radius) this.damage(foe.hq, M.dmg * M.hits.shore, m.side);
        if (m.key === 'hammer') { this.fx('nuke', m.tx, m.ty); G.shake = 22; G.flash = 0.6; this.sfx('boom_heavy2'); this.sfx('boom_distant'); }
        else if (M.hits.air) { this.fx('airburst', m.tx, m.ty - 30); this.fx('flakPop', m.tx, m.ty); this.sfx('boom_small', { x: m.tx }); }
        else if (M.hits.sub) { this.fx('torpHit', m.tx, m.ty); this.fx('boomBig', m.tx, m.ty); this.sfx('splash', { x: m.tx }); }
        else { this.fx('boomBig', m.tx, m.ty); G.shake = Math.max(G.shake, M.radius > 100 ? 9 : 5); this.sfx('boom_heavy', { x: m.tx }); }
      }
    }
    G.missiles = G.missiles.filter(m => !m.dead);
  },

  /* ---------- effects ---------- */
  fx(type, x, y) {
    const G = this.G, F = G.fx;
    if (!this.fxDepth) this.emit(['fx', type, Math.round(x), Math.round(y)]);
    this.fxDepth = (this.fxDepth || 0) + 1;
    try { this.fxInner(type, x, y, F); } finally { this.fxDepth--; }
  },
  fxInner(type, x, y, F) {
    const G = this.G;
    // particle budget: past FX_CAP live effects, purely cosmetic particles are skipped (rings, flashes, columns still show)
    const P = (o) => { if (F.length < FX_CAP || !SOFT_FX[o.type]) F.push(o); };
    switch (type) {
      case 'aimMark': P({ type: 'aimRing', x, y, t: 0.9, max: 0.9, high: true }); break;
      case 'rankUp':   // veterancy: a gold ring and sparks
        P({ type: 'ring', x, y, t: 0.7, max: 0.7, size: 34, gold: true, high: true });
        for (let i = 0; i < 6; i++) { const a = i * TAU / 6; P({ type: 'spark', x, y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, t: 0.45, max: 0.45, size: 3, drag: 3, gold: true, high: true }); }
        break;
      case 'hullBlast':   // a ship going down: white-hot flash, shockwave and hot hull chunks thrown wide
        P({ type: 'flash', x, y, t: 0.3, max: 0.3, size: 80 });
        P({ type: 'ring', x, y, t: 0.55, max: 0.55, size: 70, fireRing: true });
        for (let i = 0; i < 12; i++) { const a = rand(0, TAU), sp = rand(90, 220); P({ type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.6, 1), max: 1, size: rand(3, 5), drag: 2.2, hot: true }); }
        break;
      case 'crit':
        P({ type: 'critBurst', x, y, t: 0.4, max: 0.4, size: 26, high: true });
        P({ type: 'critTag', x, y: y - 14, vy: -28, t: 0.9, max: 0.9, high: true });
        break;
      case 'spark':
        for (let i = 0; i < 4; i++) P({ type: 'spark', x, y, vx: rand(-90, 90), vy: rand(-90, 90), t: 0.25, max: 0.25, size: 2, drag: 4 });
        break;
      case 'splashSmall':
        P({ type: 'ring', x, y, t: 0.5, max: 0.5, size: 8 });
        for (let i = 0; i < 3; i++) P({ type: 'water', x, y, vx: rand(-30, 30), vy: rand(-60, -20), t: 0.4, max: 0.4, size: 2.5, drag: 2 });
        break;
      case 'splash':
        P({ type: 'ring', x, y, t: 0.8, max: 0.8, size: 18 });
        P({ type: 'column', x, y, t: 0.6, max: 0.6, size: 10 });
        for (let i = 0; i < 7; i++) P({ type: 'water', x, y, vx: rand(-50, 50), vy: rand(-110, -30), t: 0.6, max: 0.6, size: rand(2, 4), drag: 2 });
        break;
      case 'sink':   // bubbles + smoke over a sinking hull
        P({ type: 'ring', x, y, t: 1.4, max: 1.4, size: 26 });
        for (let i = 0; i < 3; i++) P({ type: 'smoke', x: x + rand(-10, 10), y: y + rand(-6, 6), vx: rand(-8, 8), vy: rand(-22, -12), t: 1.6, max: 1.6, size: rand(7, 11) });
        for (let i = 0; i < 6; i++) P({ type: 'bubble', x: x + rand(-18, 18), y: y + rand(-8, 8), vx: 0, vy: 0, t: rand(0.8, 1.6), max: 1.6, size: rand(1.5, 3) });
        break;
      case 'splashBig':
        P({ type: 'ring', x, y, t: 0.9, max: 0.9, size: 30 });
        for (let i = 0; i < 8; i++) P({ type: 'water', x, y, vx: rand(-70, 70), vy: rand(-90, -20), t: 0.6, max: 0.6, size: rand(2, 4), drag: 2 });
        break;
      case 'dustSmall':
        for (let i = 0; i < 3; i++) P({ type: 'dust', x, y, vx: rand(-30, 30), vy: rand(-30, 30), t: 0.5, max: 0.5, size: 4, drag: 3 });
        break;
      case 'dust':
        for (let i = 0; i < 8; i++) P({ type: 'dust', x, y, vx: rand(-60, 60), vy: rand(-60, 60), t: 0.8, max: 0.8, size: rand(5, 9), drag: 3 });
        break;
      case 'torpHit':
        P({ type: 'column', x, y, t: 0.9, max: 0.9, size: 22 });
        P({ type: 'ring', x, y, t: 1, max: 1, size: 40 });
        for (let i = 0; i < 12; i++) P({ type: 'water', x, y, vx: rand(-90, 90), vy: rand(-160, -40), t: 0.9, max: 0.9, size: rand(3, 5), drag: 1.5 });
        this.fx('boom', x, y);
        break;
      case 'boom':
        P({ type: 'flash', x, y, t: 0.15, max: 0.15, size: 26 });
        for (let i = 0; i < 7; i++) P({ type: 'fire', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-40, 40), vy: rand(-40, 40), t: rand(0.3, 0.6), max: 0.6, size: rand(6, 11), drag: 3 });
        for (let i = 0; i < 4; i++) P({ type: 'smoke', x, y, vx: rand(-20, 20), vy: rand(-30, -5), t: 1.1, max: 1.1, size: rand(6, 10), drag: 1 });
        break;
      case 'boomBig':
        P({ type: 'flash', x, y, t: 0.22, max: 0.22, size: 60 });
        P({ type: 'ring', x, y, t: 0.7, max: 0.7, size: 50, fireRing: true });
        for (let i = 0; i < 16; i++) P({ type: 'fire', x: x + rand(-12, 12), y: y + rand(-12, 12), vx: rand(-90, 90), vy: rand(-90, 90), t: rand(0.4, 0.9), max: 0.9, size: rand(8, 16), drag: 3 });
        for (let i = 0; i < 9; i++) P({ type: 'smoke', x, y, vx: rand(-40, 40), vy: rand(-50, -5), t: 1.8, max: 1.8, size: rand(9, 15), drag: 1 });
        for (let i = 0; i < 8; i++) P({ type: 'debris', x, y, vx: rand(-160, 160), vy: rand(-160, 160), t: 0.7, max: 0.7, size: 2.5, drag: 2.5 });
        break;
      case 'bigboom':
        this.fx('boomBig', x, y);
        for (let i = 0; i < 5; i++) this.fx('boom', x + rand(-50, 50), y + rand(-50, 50));
        P({ type: 'ring', x, y, t: 1.1, max: 1.1, size: 120, fireRing: true });
        break;
      case 'nuke':
        P({ type: 'flash', x, y, t: 0.6, max: 0.6, size: 300 });
        P({ type: 'ring', x, y, t: 1.4, max: 1.4, size: 260, fireRing: true });
        P({ type: 'ring', x, y, t: 2.2, max: 2.2, size: 340 });
        for (let i = 0; i < 40; i++) { const a = rand(0, TAU), sp = rand(40, 260); P({ type: 'fire', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.6, 1.4), max: 1.4, size: rand(12, 26), drag: 2 }); }
        for (let i = 0; i < 26; i++) { const a = rand(0, TAU), sp = rand(20, 160); P({ type: 'smoke', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, t: 3, max: 3, size: rand(16, 28), drag: 1 }); }
        P({ type: 'scorch', x, y, t: 20, max: 20, size: 150 });
        break;
      case 'airburst':
        P({ type: 'flash', x, y, t: 0.2, max: 0.2, size: 40, high: true });
        for (let i = 0; i < 10; i++) P({ type: 'fire', x, y, vx: rand(-80, 80), vy: rand(-80, 80), t: rand(0.3, 0.6), max: 0.6, size: rand(5, 9), drag: 3, high: true });
        for (let i = 0; i < 5; i++) P({ type: 'smoke', x, y, vx: rand(-30, 30), vy: rand(-30, 30), t: 1.4, max: 1.4, size: rand(7, 11), drag: 1, high: true });
        break;
      case 'depthBlast':
        P({ type: 'column', x, y, t: 1.0, max: 1.0, size: 26 });
        P({ type: 'ring', x, y, t: 1.2, max: 1.2, size: 54 });
        for (let i = 0; i < 14; i++) P({ type: 'water', x, y, vx: rand(-80, 80), vy: rand(-170, -40), t: 1, max: 1, size: rand(3, 5), drag: 1.5 });
        break;
      case 'subSink':
        this.fxInner('depthBlast', x, y, F);
        for (let i = 0; i < 18; i++) P({ type: 'bubble', x: x + rand(-30, 30), y: y + rand(-10, 10), vx: rand(-6, 6), vy: rand(-16, -4), t: rand(1, 2.4), max: 2.4, size: rand(2, 4) });
        P({ type: 'oil', x, y, t: 8, max: 8, size: 34 });
        break;
      case 'planeDown':
        P({ type: 'flash', x, y, t: 0.18, max: 0.18, size: 36, high: true });
        for (let i = 0; i < 9; i++) P({ type: 'fire', x, y, vx: rand(-70, 70), vy: rand(-70, 70), t: rand(0.3, 0.7), max: 0.7, size: rand(5, 10), drag: 3, high: true });
        for (let i = 0; i < 6; i++) P({ type: 'smoke', x, y, vx: rand(-30, 30), vy: rand(-30, 10), t: 1.6, max: 1.6, size: rand(7, 12), drag: 1, high: true });
        for (let i = 0; i < 6; i++) P({ type: 'debris', x, y, vx: rand(-120, 120), vy: rand(-120, 120), t: 0.7, max: 0.7, size: 2.5, drag: 2.5, high: true });
        P({ type: 'ring', x: x + 10, y: y + 14, t: 0.9, max: 0.9, size: 24 });
        break;
      case 'flakPop':
        P({ type: 'smoke', x, y, vx: rand(-8, 8), vy: rand(-8, 8), t: 0.7, max: 0.7, size: rand(4, 7), drag: 2, high: true, dark: true });
        P({ type: 'flash', x, y, t: 0.08, max: 0.08, size: 12, high: true });
        break;
      case 'depthBlast':
        P({ type: 'column', x, y, t: 1.0, max: 1.0, size: 26 });
        P({ type: 'ring', x, y, t: 1.2, max: 1.2, size: 54 });
        for (let i = 0; i < 14; i++) P({ type: 'water', x, y, vx: rand(-80, 80), vy: rand(-170, -40), t: 1, max: 1, size: rand(3, 5), drag: 1.5 });
        break;
      case 'subSink':
        this.fxInner('depthBlast', x, y, F);
        for (let i = 0; i < 18; i++) P({ type: 'bubble', x: x + rand(-30, 30), y: y + rand(-10, 10), vx: rand(-6, 6), vy: rand(-16, -4), t: rand(1, 2.4), max: 2.4, size: rand(2, 4) });
        P({ type: 'oil', x, y, t: 8, max: 8, size: 34 });
        break;
      case 'planeDown':
        P({ type: 'flash', x, y, t: 0.18, max: 0.18, size: 36, high: true });
        for (let i = 0; i < 9; i++) P({ type: 'fire', x, y, vx: rand(-70, 70), vy: rand(-70, 70), t: rand(0.3, 0.7), max: 0.7, size: rand(5, 10), drag: 3, high: true });
        for (let i = 0; i < 6; i++) P({ type: 'smoke', x, y, vx: rand(-30, 30), vy: rand(-30, 10), t: 1.6, max: 1.6, size: rand(7, 12), drag: 1, high: true });
        for (let i = 0; i < 6; i++) P({ type: 'debris', x, y, vx: rand(-120, 120), vy: rand(-120, 120), t: 0.7, max: 0.7, size: 2.5, drag: 2.5, high: true });
        P({ type: 'ring', x: x + 10, y: y + 14, t: 0.9, max: 0.9, size: 24 });
        break;
      case 'flakPop':
        P({ type: 'smoke', x, y, vx: rand(-8, 8), vy: rand(-8, 8), t: 0.7, max: 0.7, size: rand(4, 7), drag: 2, high: true, dark: true });
        P({ type: 'flash', x, y, t: 0.08, max: 0.08, size: 12, high: true });
        break;
      case 'launch':
        for (let i = 0; i < 12; i++) P({ type: 'smoke', x, y, vx: rand(-70, 70), vy: rand(-70, 70), t: 1.4, max: 1.4, size: rand(8, 13), drag: 2 });
        P({ type: 'flash', x, y, t: 0.25, max: 0.25, size: 40 });
        break;
    }
  },

  /* ---------- rendering ---------- */
  draw(ctx) {
    const G = this.G; if (!G) return;
    ctx.save();
    if (G.shake > 0 && !this.noShake) { const k = Math.min(G.shake, 14) * 0.5; ctx.translate(rand(-k, k), rand(-k, k)); }   // capped; Options can turn it off
    ctx.drawImage(this.bg, 0, 0);
    this.drawWater(ctx);
    // scorch marks
    const scs = glowSprite('scorch');
    for (const f of G.fx) if (f.type === 'scorch') {
      ctx.globalAlpha = 0.45 * Math.min(1, f.t / 3);
      ctx.drawImage(scs, f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
    }
    ctx.globalAlpha = 1;
    this.drawLaneMarkers(ctx);
    for (const side of G.sides) this.drawPads(ctx, side);
    { const vw = this.viewer(); for (const side of G.sides) for (const b of side.buildings) if (vw == null || side.i === vw || this.knowsBuilding(vw, b)) this.drawBuilding(ctx, b, side); }
    // fog of war: what this player can see of the open sea (sinking hulls, torpedoes and shots out in the fog stay hidden)
    const viewer = this.viewer();
    if (viewer != null && this.isGuest()) this.computeVision(G.sides[viewer]);
    const seen = s => viewer == null || this.visibleTo(viewer, s);
    const fogVis = viewer != null && G.cfg.fog !== false && G.vis[viewer] ? G.vis[viewer].surf : null;
    const inView = p => !fogVis || p.x < COAST || p.x > W - COAST || this.inCircles(fogVis, p);
    // wrecks
    for (const w of G.wrecks) {
      const a = Math.min(1, w.t / 1.5);
      ctx.save(); ctx.translate(w.x, w.y + (1 - a) * 4); ctx.rotate(w.ang); ctx.globalAlpha = a;
      if (w.water && w.water.naturalWidth) ctx.drawImage(w.water, -64 * w.scale, -64 * w.scale, 128 * w.scale, 128 * w.scale);
      if (w.img && w.img.naturalWidth) ctx.drawImage(w.img, -64 * w.scale, -64 * w.scale, 128 * w.scale, 128 * w.scale);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // sinking hulls: tilt, settle and fade below the waterline
    for (const k of G.sinkers) {
      const u = (G.time - k.t0) / k.max; if (u < 0 || u >= 1 || !inView(k)) continue;
      drawShipModel(ctx, k.design, k.x, k.y + u * 6, k.scale * (1 - 0.22 * u), k.ang + k.roll * 0.35 * u, k.color, null, null, { alpha: 0.9 * (1 - u) * (1 - u) });
    }
    if (G.bossStrike) this.drawBossStrike(ctx, G.bossStrike);
    for (const B of G.barrages) this.drawBossStrike(ctx, B);
    // torpedoes (under ships)
    for (const p of G.projs) if (p.kind === 'torpedo' && !(p.delay > 0) && inView(p)) {
      const sp = this.projSprite(p.splash ? 'torpHE' : (p.turn || 1.4) > 1.5 ? 'torpHome' : 'torp');
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.drawImage(sp, -sp.width + 6, -sp.height / 2);
      ctx.restore();
    }
    for (const s of G.ships) if (s.domain === 'sub' && seen(s)) this.drawShip(ctx, s);
    for (const s of G.ships) if (s.domain === 'sea' && seen(s)) this.drawShip(ctx, s);
    this._fogVis = fogVis;
    // shell tracers: three batched passes (heavy glow tail, heavy core, light streak), no per-shell allocations
    this.drawTracerPass(ctx, true, 'rgba(255,170,70,0.32)', 6, 14);
    this.drawTracerPass(ctx, true, '#ffe2a0', 3, 8);
    this.drawTracerPass(ctx, false, '#fff1b0', 2, 9);
    this.drawTracerPass(ctx, 'rail', 'rgba(95,208,255,0.35)', 7, 46);
    this.drawTracerPass(ctx, 'rail', '#e6fbff', 2.5, 40);
    // other projectiles
    for (const p of G.projs) {
      if (p.delay > 0 || p.kind === 'torpedo' || p.kind === 'shell' || !inView(p)) continue;
      const hy = p.h || 0, sh = this.projSprite('shadow');
      if (p.kind === 'arty') {   // shell arcing high: the shadow shrinks and the shell grows toward the peak
        const k = clamp(hy / 120, 0, 1), ss = 10 - k * 4;
        ctx.globalAlpha = 0.35; ctx.drawImage(sh, p.x - ss, p.y - ss / 2, ss * 2, ss); ctx.globalAlpha = 1;
        const sp = this.projSprite('shell'), z = 1 + k * 0.5;
        ctx.drawImage(sp, p.x - sp.width * z / 2, p.y - hy - sp.height * z / 2, sp.width * z, sp.height * z);
      } else if (p.kind === 'bomb') {
        ctx.globalAlpha = 0.3; ctx.drawImage(sh, p.x - 6, p.y - 3, 12, 6); ctx.globalAlpha = 1;
        const sp = this.projSprite('bomb');
        ctx.save(); ctx.translate(p.x, p.y - hy); ctx.rotate((p.a || 0) - Math.PI / 2); ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
      } else if (p.kind === 'depth') {   // tumbling barrel
        ctx.globalAlpha = 0.3; ctx.drawImage(sh, p.x - 5, p.y - 2.5, 10, 5); ctx.globalAlpha = 1;
        const sp = this.projSprite('depth');
        ctx.save(); ctx.translate(p.x, p.y - hy); ctx.rotate(G.time * 9 + (p.sx || 0)); ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
      } else if (p.kind === 'rocket' || p.kind === 'missile') {
        const sp = this.projSprite(p.kind === 'rocket' ? 'rocket' : p.aa ? 'aam' : (p.splash || 0) >= 40 ? 'missileBig' : 'missile');
        ctx.save(); ctx.translate(p.x, p.y - hy); ctx.rotate(p.a || 0);
        const gl = dotSprite('#ffb03c'), fl = 3 + Math.sin(G.time * 40 + p.x) * 1.2;
        ctx.globalAlpha = 0.85; ctx.drawImage(gl, -sp.width / 2 - fl * 2, -fl, fl * 2, fl * 2); ctx.globalAlpha = 1;
        ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
        ctx.restore();
      }
    }
    for (const t of G.tracers) {
      ctx.globalAlpha = clamp(t.t / t.max, 0, 1); ctx.strokeStyle = t.color; ctx.lineWidth = t.w;
      ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.drawFx(ctx, false);
    for (const s of G.ships) if (s.domain === 'air' && seen(s)) this.drawShip(ctx, s);
    // strategic missiles
    for (const m of G.missiles) this.drawMissile(ctx, m);
    this.drawFx(ctx, true);
    if (viewer != null) this.drawFog(ctx, viewer);
    if (viewer != null) this.drawIntelMap(ctx, viewer);
    this.drawCenterLine(ctx, viewer);
    this.drawArtyRanges(ctx, viewer, typeof HUD !== 'undefined' && HUD.aim ? HUD.aim.side : -1);
    // texts
    for (const t of G.texts) {
      if (t.ui) continue;
      ctx.globalAlpha = clamp(t.t / t.max * 2, 0, 1);
      ctx.font = `bold ${t.size}px Rivet, sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = '#000'; ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    if (G.flash > 0) { ctx.fillStyle = `rgba(255,240,210,${G.flash * 0.6})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  },

  // strategic missile sprite with its white team band tinted blue / red (made once per side)
  missileSprite(key, side) {
    const im = IMG.mfly && IMG.mfly[key]; if (!im || !im.naturalWidth) return null;
    this._ms = this._ms || {}; const id = key + side;
    if (this._ms[id]) return this._ms[id];
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    try {
      const d = g.getImageData(0, 0, c.width, c.height), px = d.data, tint = side === 0 ? [79, 208, 255] : [255, 93, 79];
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200 && px[i] > 245 && px[i + 1] > 245 && px[i + 2] > 245) { px[i] = tint[0]; px[i + 1] = tint[1]; px[i + 2] = tint[2]; }
      g.putImageData(d, 0, 0);
    } catch (e) { /* tainted canvas: keep the untinted sprite */ }
    return (this._ms[id] = c);
  },
  // small projectile sprites, drawn once (pointing +x; the caller rotates)
  projSprite(name) {
    this._ps = this._ps || {};
    if (this._ps[name]) return this._ps[name];
    const dims = { torp: [22, 7], torpHE: [22, 7], torpHome: [22, 7], shell: [8, 8], bomb: [9, 15], depth: [8, 10], rocket: [12, 5], aam: [13, 5], missile: [15, 6], missileBig: [20, 8], shadow: [16, 8] }[name];
    const c = document.createElement('canvas'); c.width = dims[0]; c.height = dims[1];
    const g = c.getContext('2d'), O = '#141a14';
    const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    if (name === 'shadow') { g.fillStyle = '#000'; g.beginPath(); g.ellipse(8, 4, 8, 4, 0, 0, TAU); g.fill(); }
    else if (name.startsWith('torp')) {   // wake (left) + dark body + coloured nose
      const tip = name === 'torpHE' ? '#e0503a' : name === 'torpHome' ? '#5fd0ff' : '#c9b25a';
      g.fillStyle = 'rgba(220,245,255,0.55)'; g.beginPath(); g.moveTo(0, 1); g.lineTo(11, 3); g.lineTo(11, 4); g.lineTo(0, 6); g.closePath(); g.fill();
      R(9, 2, 12, 3, O); R(10, 2.5, 10, 2, '#4a5560'); R(10, 2.5, 10, 0.8, '#6d7a84'); R(19, 2.5, 2, 2, tip); R(8, 1, 2, 5, O);
    } else if (name === 'shell') {
      g.fillStyle = 'rgba(255,190,90,0.45)'; g.beginPath(); g.arc(4, 4, 4, 0, TAU); g.fill();
      g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(4, 4, 2.4, 0, TAU); g.fill(); R(3, 3, 2, 2, '#fff4c8');
    } else if (name === 'bomb') {   // nose down (+y): teardrop body with fins
      R(1, 0, 7, 2, O); R(2, 0.5, 5, 1, '#3d4433'); R(4, 1, 1, 3, O);
      g.fillStyle = O; g.beginPath(); g.ellipse(4.5, 9, 3.6, 5.6, 0, 0, TAU); g.fill();
      g.fillStyle = '#5a6145'; g.beginPath(); g.ellipse(4.5, 9, 2.6, 4.6, 0, 0, TAU); g.fill();
      R(3, 6, 1, 5, '#7d8662'); R(2, 11, 5, 1, '#c9b25a');
    } else if (name === 'depth') {   // barrel with a yellow band
      R(0, 0, 8, 10, O); R(1, 1, 6, 8, '#3a4248'); R(1, 1, 2, 8, '#56606a'); R(1, 4, 6, 2, '#e8c23a');
    } else {   // rockets and missiles: body, nose, fins (nose at +x)
      const [w, h] = dims, big = name === 'missileBig', aa = name === 'aam';
      const body = name === 'rocket' ? '#8a8f7a' : aa ? '#e9ece6' : '#d8dcd4', nose = name === 'rocket' ? '#d64535' : aa ? '#d64535' : big ? '#e8c23a' : '#4a7ab0';
      const cy = h / 2, bh = big ? 4 : aa || name === 'missile' ? 3 : 3;
      R(2, cy - bh / 2 - 0.5, w - 4, bh + 1, O); R(3, cy - bh / 2, w - 6, bh, body); R(3, cy - bh / 2, w - 6, 1, '#ffffff');
      g.fillStyle = nose; g.beginPath(); g.moveTo(w - 4, cy - bh / 2); g.lineTo(w, cy); g.lineTo(w - 4, cy + bh / 2); g.closePath(); g.fill();
      g.fillStyle = O; g.beginPath(); g.moveTo(1, 0); g.lineTo(5, cy - 1); g.lineTo(5, cy + 1); g.lineTo(1, h); g.closePath(); g.fill();
      if (big) { g.fillStyle = O; g.beginPath(); g.moveTo(w / 2, 0.5); g.lineTo(w / 2 + 3, cy - 1); g.lineTo(w / 2 - 1, cy - 1); g.closePath(); g.fill(); g.beginPath(); g.moveTo(w / 2, h - 0.5); g.lineTo(w / 2 + 3, cy + 1); g.lineTo(w / 2 - 1, cy + 1); g.closePath(); g.fill(); }
    }
    return (this._ps[name] = c);
  },
  // one stroke for every in-flight shell of a weight class; the streak never reaches back past the muzzle
  drawTracerPass(ctx, heavy, color, width, len) {
    const G = this.G; let any = false;
    for (const p of G.projs) {
      if (p.kind !== 'shell' || p.delay > 0 || !p.heavy !== !heavy || (heavy === 'rail') !== !!p.rail) continue;
      if (this._fogVis && p.x > COAST && p.x < W - COAST && !this.inCircles(this._fogVis, p)) continue;
      if (p.ux == null) { const dx = p.tx - p.sx, dy = p.ty - p.sy, d = Math.hypot(dx, dy) || 1; p.ux = dx / d; p.uy = dy / d; }
      const L = Math.min(len, Math.hypot(p.x - p.sx, p.y - p.sy) + 2);
      if (!any) { any = true; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); }
      ctx.moveTo(p.x - p.ux * L, p.y - p.uy * L); ctx.lineTo(p.x, p.y);
    }
    if (any) { ctx.stroke(); ctx.lineCap = 'butt'; }
  },
  viewer() {
    const G = this.G; if (!G || G.cfg.demo) return null;
    const l = this.localSides(); return l.length === 1 ? l[0] : null;
  },
  drawFog(ctx, sideIdx) {
    const G = this.G, fh = FIELD_BOT - FIELD_TOP;
    if (G.cfg.fog === false) { this.drawAimMarks(ctx, sideIdx); return; }
    if (!this.fogC) { this.fogC = document.createElement('canvas'); this.fogC.width = W / 2; this.fogC.height = fh / 2; }
    const c = this.fogC, f = c.getContext('2d');
    const V = G.vis[sideIdx] || {}, list = V.surf || [];
    // the fog layer is rebuilt at most 30 times a second (vision moves a pixel or two in between)
    const fresh = this.fogT != null && this.fogSide === sideIdx && G.time >= this.fogT && G.time - this.fogT < 1 / 30;
    if (!fresh) { this.fogT = G.time; this.fogSide = sideIdx;
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, c.width, c.height);
    // one fog: what any of our eyes can see
    f.fillStyle = 'rgba(8,14,24,0.6)';
    f.fillRect(0, 0, c.width, c.height);
    f.globalCompositeOperation = 'destination-out';
    // fog fades from 87.5% to 112.5% of the vision radius: one cached soft hole, stretched per eye (no gradient per circle)
    if (!this.fogHole) {
      const h = this.fogHole = document.createElement('canvas'); h.width = h.height = 128;
      const hx = h.getContext('2d'), g = hx.createRadialGradient(64, 64, 64 * 0.875 / 1.125, 64, 64, 64);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      hx.fillStyle = g; hx.fillRect(0, 0, 128, 128);
    }
    for (const v of list) {
      const x = v[0] / 2, y = (v[1] - FIELD_TOP) / 2, R = v[2] / 2 * 1.125;
      f.drawImage(this.fogHole, x - R, y - R, R * 2, R * 2);
    }
    }
    ctx.save(); ctx.imageSmoothingEnabled = true;
    ctx.drawImage(c, 0, FIELD_TOP, W, fh);
    ctx.drawImage(this.detectRings(V.src || [], fh), 0, FIELD_TOP);
    ctx.restore();
    this.drawAimMarks(ctx, sideIdx);
  },
  // Orange = radar (sees aircraft to full sight), blue = sonar (sees subs to full sight): the outline of each union
  // of circles, so overlapping sources read as one coverage edge. Redrawn 10 times a second into a cached canvas.
  detectRings(src, fh) {
    const G = this.G;
    if (!this.ringC) { this.ringC = document.createElement('canvas'); this.ringC.width = W; this.ringC.height = fh; this.ringT = -1; }
    if (this.ringT >= 0 && G.time - this.ringT < 0.1 && G.time >= this.ringT) return this.ringC;
    this.ringT = G.time;
    const c = this.ringC, f = c.getContext('2d');
    f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, c.width, c.height);
    if (!this.ringL) { this.ringL = document.createElement('canvas'); this.ringL.width = W; this.ringL.height = fh; }
    const L = this.ringL, g = L.getContext('2d');
    for (const [k, col] of [[3, 'rgba(255,138,24,0.95)'], [4, 'rgba(64,156,255,0.95)']]) {
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, L.width, L.height);
      g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([14, 8]);
      g.beginPath();
      for (const v of src) if (v[k]) { const y = v[1] - FIELD_TOP; g.moveTo(v[0] + v[2], y); g.arc(v[0], y, v[2], 0, TAU); }
      g.stroke(); g.setLineDash([]);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      g.beginPath();
      for (const v of src) if (v[k] && v[2] > 2) { const y = v[1] - FIELD_TOP; g.moveTo(v[0] + v[2] - 2, y); g.arc(v[0], y, v[2] - 2, 0, TAU); }
      g.fill();
      f.drawImage(L, 0, 0);
    }
    return c;
  },
  // the forward-bonus line down the middle: green with +5/s while one of your units is past it, red otherwise
  drawCenterLine(ctx, viewer) {
    const G = this.G; if (viewer == null) return;
    const on = this.forward(G.sides[viewer]), x = W / 2;
    ctx.globalAlpha = on ? 0.85 : 0.55; ctx.fillStyle = on ? '#5fe08a' : '#ff5a4a';
    ctx.fillRect(x - 1, FIELD_TOP, 2, FIELD_BOT - FIELD_TOP); ctx.globalAlpha = 1;
    if (!on) return;
    ctx.font = 'bold 15px Rivet, sans-serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText('+' + FORWARD_BONUS + '$/s').width + 14, ty = FIELD_BOT - 26;
    ctx.fillStyle = 'rgba(4,8,12,0.75)'; ctx.fillRect(x - tw / 2, ty - 15, tw, 22);
    ctx.fillStyle = '#5fe08a'; ctx.fillText('+' + FORWARD_BONUS + '$/s', x, ty + 1);
  },
  // Spy Office Lv4: the enemy's builds (unit + lane) at their coast
  drawIntelMap(ctx, viewer) {
    const G = this.G, me = G.sides[viewer], foe = this.enemyOf(me);
    if (this.spyLevel(me) < 4) return;
    const x = foe.i === 1 ? W - COAST - 64 : COAST + 64;
    const byLane = {};
    for (const f of this.factories(foe)) if (f.job) (byLane[f.job.lane] || (byLane[f.job.lane] = [])).push(f.job);
    for (const l in byLane) {
      const y = G.laneY[l], jobs = byLane[l];
      ctx.font = 'bold 13px Relay, sans-serif'; ctx.textAlign = 'center';
      const txt = jobs.map(j => j.d.name + ' ' + Math.max(0, Math.ceil(j.total - j.t)) + 's').join(' · ');
      const tw = ctx.measureText(txt).width + 16;
      ctx.fillStyle = 'rgba(40,8,6,0.85)'; ctx.fillRect(x - tw / 2, y - 12, tw, 22);
      ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 1; ctx.strokeRect(x - tw / 2 + 0.5, y - 11.5, tw - 1, 21);
      ctx.fillStyle = '#ffb3a8'; ctx.fillText(txt, x, y + 4);
    }
  },
  // own artillery aim markers
  drawAimMarks(ctx, sideIdx) {
    for (const b of this.artyGuns(this.G.sides[sideIdx])) if (b.aim) {
      // cached sight; a slow breathing pulse so it reads as live without per-frame path work
      const sp = this.sightSprite(), s = 64;
      ctx.globalAlpha = 0.92; ctx.drawImage(sp, b.aim.x - s / 2, b.aim.y - s / 2, s, s); ctx.globalAlpha = 1;
    }
  },
  drawWater(ctx) {
    const G = this.G, t = G.time;
    // animated sparkles
    ctx.fillStyle = 'rgba(190,230,255,0.10)';
    for (let i = 0; i < 70; i++) {
      const x = COAST + ((i * 197.3 + t * 9 * (1 + (i % 3))) % (W - COAST * 2));
      const y = FIELD_TOP + ((i * 131.7) % (FIELD_BOT - FIELD_TOP));
      const a = Math.sin(t * 1.4 + i) * 0.5 + 0.5;
      ctx.globalAlpha = a * 0.6;
      ctx.fillRect(x, y, 10 + (i % 4) * 4, 2);
    }
    ctx.globalAlpha = 1;
  },
  drawLaneMarkers(ctx) {
    const G = this.G;
    // selected lane highlight per human side
    for (const side of G.sides) {
      if (!this.isLocal(side.i)) continue;
      for (let ci = side.crew.length - 1; ci >= 0; ci--) {
      const ally = ci !== this.localCrew;
      const y = G.laneY[side.crew[ci].lane], h = G.laneH;
      const x0 = side.i === 0 ? COAST : W / 2, x1 = side.i === 0 ? W / 2 : W - COAST;
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      const c = ally ? '255,226,122' : side.i === 0 ? '79,208,255' : '255,93,79';
      if (side.i === 0) { g.addColorStop(0, `rgba(${c},0.16)`); g.addColorStop(1, `rgba(${c},0)`); }
      else { g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(1, `rgba(${c},0.16)`); }
      ctx.fillStyle = g; ctx.fillRect(x0, y - h / 2 + 4, x1 - x0, h - 8);
      // chevrons
      ctx.fillStyle = `rgba(${c},0.55)`;
      const t = (G.time * 60) % 60;
      for (let k = 0; k < 4; k++) {
        const cx = side.i === 0 ? COAST + 30 + k * 60 + t : W - COAST - 30 - k * 60 - t;
        const d = side.dir;
        ctx.globalAlpha = 0.6 * (1 - k / 4);
        ctx.beginPath(); ctx.moveTo(cx, y - 12); ctx.lineTo(cx + 12 * d, y); ctx.lineTo(cx, y + 12); ctx.lineTo(cx + 5 * d, y); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (side.crew.length > 1) {
        ctx.font = 'bold 13px Relay, sans-serif'; ctx.textAlign = side.i === 0 ? 'left' : 'right';
        ctx.fillStyle = `rgba(${c},0.9)`; ctx.fillText(ally ? 'ALLY' : 'YOU', side.i === 0 ? COAST + 30 : W - COAST - 30, y - h / 2 + 40);
      }
      }
    }
    // buoys between lanes
    for (let i = 1; i < G.lanes; i++) {
      const y = FIELD_TOP + i * G.laneH;
      for (let x = COAST + 70; x < W - COAST - 40; x += 120) {
        const bob = Math.sin(G.time * 2 + x * 0.05) * 1.5;
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x + 2, y + 3, 5, 0, TAU); ctx.fill();
        ctx.fillStyle = x < W / 2 ? '#d9e3e8' : '#d9e3e8'; ctx.beginPath(); ctx.arc(x, y + bob, 5, 0, TAU); ctx.fill();
        ctx.fillStyle = (x / 120 | 0) % 2 ? '#e04a3a' : '#e8c23a'; ctx.beginPath(); ctx.arc(x, y + bob, 3, 0, TAU); ctx.fill();
      }
    }
    // lane numbers at both ends
    ctx.font = 'bold 16px Rivet, sans-serif'; ctx.textAlign = 'center';
    G.laneY.forEach((y, i) => {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillText('L' + (i + 1), COAST + 22, y - G.laneH / 2 + 22);
      ctx.fillText('L' + (i + 1), W - COAST - 22, y - G.laneH / 2 + 22);
    });
  },
  drawPads(ctx, side) {
    const G = this.G, vw = this.viewer();
    side.pads.forEach((p, i) => {
      if (!p.b || (vw != null && vw !== side.i && !this.knowsBuilding(vw, p.b))) {   // fog: an unscouted building looks like an empty pad
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(p.x - 34, p.y - 34, 68, 68);
        ctx.strokeStyle = 'rgba(230,200,90,0.45)'; ctx.lineWidth = 2;
        const s = 34, k = 10;
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(p.x + sx * s, p.y + sy * (s - k)); ctx.lineTo(p.x + sx * s, p.y + sy * s); ctx.lineTo(p.x + sx * (s - k), p.y + sy * s);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(230,200,90,0.25)'; ctx.font = 'bold 22px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('+', p.x, p.y + 8);
      }
      if (this.isLocal(side.i) && side.crew[this.localCrew].cursor === i) {
        const pulse = 0.6 + Math.sin(G.time * 6) * 0.25;
        ctx.strokeStyle = side.color.color; ctx.globalAlpha = pulse; ctx.lineWidth = 3;
        ctx.strokeRect(p.x - 40, p.y - 40, 80, 80); ctx.globalAlpha = 1;
      }
    });
  },
  drawBuilding(ctx, b, side) {
    const G = this.G, T = TEAM[side.i];
    const x = b.x, y = b.y, col = T.hullColor, t = b.anim || 0, now = G ? G.time : 0;
    const spr = k => IMG.bld && IMG.bld[col] && IMG.bld[col][k];
    const put = (im, cx, cy, size, ang) => {
      if (!im || !im.naturalWidth) return;
      if (ang) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.drawImage(im, -size / 2, -size / 2, size, size); ctx.restore(); }
      else ctx.drawImage(im, Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
    };
    ctx.save();
    const building = b.build > 0;
    if (building) ctx.globalAlpha = 0.55;
    if (b.kind === 'hq') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; this.oct(ctx, x + 5, y + 6, 62); ctx.fill();
      put(spr('hq'), x, y, 128);
      put(IMG.bld.radar, x, y, 50, now * 1.2);
      // flag (pixel steps)
      const fx = Math.round(x - side.dir * 46), fy = Math.round(y - 52), wave = Math.round(Math.sin(now * 5) * 2);
      ctx.fillStyle = '#121315'; ctx.fillRect(fx - 1, fy - 1, 4, 30);
      ctx.fillStyle = '#c8cfd3'; ctx.fillRect(fx, fy, 2, 28);
      ctx.fillStyle = T.flag;
      for (let k = 0; k < 6; k++) ctx.fillRect(fx + 2 + k * 3, fy + (k % 2 ? wave : 0), 3, 10 - k);
      for (let k = 0; k < HQ_GUNS.length; k++) drawWeapon(ctx, HQ_GUNS[k].wk, col, x + (side.i === 0 ? 40 : -40), y + (k ? 40 : -40), b.angs[k], 0.75, 0, now);
      if (!b.fake && !b.noArty) drawWeapon(ctx, 'naval', col, x - side.dir * 26, y, b.aang != null ? b.aang : -Math.PI / 2 * side.dir, SHIP_SCALE * 1.0, b.aframe || 0, t);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 31, y - 29, 68, 68);
      const S = 68;
      if (b.kind === 'rig') {
        put(spr('rig'), x, y, S);
        const bob = building ? 0 : Math.sin(t * 3) * 0.35;
        put(IMG.bld.pump, x - 12, y - 18, 40, bob);
        if (!building && !b.fake && Math.random() < 0.02) G.fx.push({ type: 'smoke', x: x + 9, y: y - 14, vx: 4, vy: -12, t: 1.2, max: 1.2, size: 4 });
      } else if (b.kind === 'flak') {
        put(spr('flak'), x, y, S);
        drawWeapon(ctx, 'flakgun', col, x, y, b.ang || 0, SHIP_SCALE * 1.15, b.frame || 0, t);
      } else if (b.kind === 'gun') {
        put(spr('gun'), x, y, S);
        drawWeapon(ctx, b.lvl > 1 ? 'twinnaval' : 'naval', col, x, y, b.ang, SHIP_SCALE * 1.25 * 0.8, b.frame, t);
      } else if (b.kind === 'silo') {
        const open = b.launchT > 0;   // hatch opens only while launching
        put(spr(open ? 'silo_open' : 'silo'), x, y, S);
      } else if (b.kind === 'shipyard' || b.kind === 'subpen' || b.kind === 'factory' || b.kind === 'airbase') {
        put(spr(b.kind === 'shipyard' ? 'dock' : b.kind === 'airbase' ? 'airfield' : b.kind), x, y, S);
        if (b.kind === 'shipyard') put(IMG.bld.crane, x + 20 * side.dir, y - 22, 46, Math.sin(t * 0.7) * 0.6 + (side.i ? Math.PI : 0));
        if (b.kind === 'airbase') { const pl = IMG.air.fighter && IMG.air.fighter[col]; if (pl && pl.naturalWidth) { ctx.save(); ctx.translate(Math.round(x + 8), Math.round(y + 16)); ctx.rotate(-Math.PI / 2 * side.dir); ctx.drawImage(pl, -21, -21, 42, 42); ctx.restore(); } }
        if (b.job && !b.fake && this.isLocal(side.i) && G.laneY) {
          // animated route from the factory to the lane the unit will launch into
          const ex = side.i === 0 ? COAST + 14 : W - COAST - 14, ey = G.laneY[b.job.lane];
          const len = Math.hypot(ex - x, ey - y), ux = (ex - x) / len, uy = (ey - y) / len;
          ctx.save(); ctx.globalAlpha = 0.75; ctx.strokeStyle = side.i === 0 ? '#4fd0ff' : '#ff6a5a'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -now * 30;
          ctx.beginPath(); ctx.moveTo(x + ux * 30, y + uy * 30); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
          const ang = Math.atan2(uy, ux);
          ctx.translate(ex, ey); ctx.rotate(ang); ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
          ctx.restore();
          // the unit taking shape on the slipway
          ctx.save(); ctx.globalAlpha = 0.35 + 0.5 * clamp(b.job.t / b.job.total, 0, 1);
          drawShipModel(ctx, b.job.d, x, y + 6, 0.28, -Math.PI / 2 * side.dir, TEAM[side.i].hullColor);
          ctx.restore();
          if (Math.random() < 0.08) G.fx.push({ type: 'spark', x: x + rand(-12, 12), y: y + rand(-8, 12), vx: rand(-30, 30), vy: rand(-50, -20), t: 0.35, max: 0.35, size: 2 });
        }
        if (b.job && !b.fake) {
          const u = clamp(b.job.t / b.job.total, 0, 1);
          ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(x - 30, y - 38, 60, 7);
          ctx.fillStyle = '#7fd0e8'; ctx.fillRect(x - 29, y - 37, 58 * u, 5);
          if (b.kind === 'factory' && Math.random() < 0.05) G.fx.push({ type: 'smoke', x: x - 12, y: y - 22, vx: 3, vy: -14, t: 1.4, max: 1.4, size: 5 });
        }
      } else if (b.kind === 'radar') {
        put(spr('radarst'), x, y, S);
        put(IMG.bld.radar, x, y - 4, 54, b.ang || 0);
      } else if (b.kind === 'repair' || b.kind === 'scrapper') {
        put(spr(b.kind), x, y, S);
        if (b.kind === 'repair' && b.busy && !b.fake) { const u = (now * 0.8) % 1; ctx.strokeStyle = `rgba(125,255,168,${(1 - u) * 0.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 10 + u * 36, 0, TAU); ctx.stroke(); }
        if (b.kind === 'scrapper') { put(IMG.bld.crane, x - 12 * side.dir, y - 10, 40, Math.sin(t * 0.9) * 0.7 + (side.i ? Math.PI : 0)); if (b.haul > 0 && !b.fake) { b.haul -= 0.02; ctx.fillStyle = `rgba(201,178,90,${b.haul})`; ctx.font = 'bold 16px Rivet, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('$', x, y - 30 - (1 - b.haul) * 20); } }
      } else if (b.kind === 'sonarst' || b.kind === 'lab' || b.kind === 'bureau' || b.kind === 'spy') {
        put(spr(b.kind), x, y, S);
        if (b.kind === 'sonarst' && !building) { const u = (now * 0.6 + (b.pad || 0) * 0.13) % 1; ctx.strokeStyle = `rgba(127,208,232,${(1 - u) * 0.7})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 8 + u * 30, 0, TAU); ctx.stroke(); }
        if (b.kind === 'lab' && !building && !b.fake && side.research.cur && Math.random() < 0.04) G.fx.push({ type: 'smoke', x: x + 4, y: y - 24, vx: 2, vy: -10, t: 1, max: 1, size: 3 });
      } else if (b.kind === 'arty') {
        put(spr('arty'), x, y, S);
        drawWeapon(ctx, 'naval', col, x, y, b.ang, SHIP_SCALE * 1.15, b.frame, t);
      }
      // level pips
      for (let k = 0; k < b.lvl; k++) { ctx.fillStyle = '#111'; ctx.fillRect(x - 31 + k * 9, y + 23, 7, 7); ctx.fillStyle = k >= 3 ? '#ff9a3c' : '#ffd36b'; ctx.fillRect(x - 30 + k * 9, y + 24, 5, 5); }
    }
    ctx.restore();
    if (building) {
      const u = 1 - b.build / b.buildMax;
      ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + u * TAU); ctx.stroke();
    }
    if (b.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${b.flash * 2})`; ctx.fillRect(x - 30, y - 30, 60, 60); }
    if (b.kind === 'silo' && !b.fake && b.build <= 0 && this.isLocal(side.i)) this.drawSiloPips(ctx, b, x, y);
    if (b.hp < b.maxhp) this.hpBar(ctx, x, y - (b.kind === 'hq' ? 72 : 42), b.kind === 'hq' ? 110 : 56, b.hp / b.maxhp, side.i);
  },
  readyMissile(side) { return MISSILE_ORDER.some(k => !MISSILES[k].intercept && this.loadedCount(side, k) > 0); },
  oct(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    ctx.closePath();
  },
  // small cached pixel icons (drawn once to an offscreen canvas): sub periscope, aircraft wing, hold anchor, 2.5x crit tag
  icon(name) {
    this.icons = this.icons || {};
    if (this.icons[name]) return this.icons[name];
    if (name === 'sub' || name === 'air') return (this.icons[name] = this.domainBadge(name));
    const A = PIXEL_ICONS[name], sc = 2, c = document.createElement('canvas');
    c.width = (A.map[0].length + 2) * sc; c.height = (A.map.length + 2) * sc;
    const g = c.getContext('2d');
    for (const [dx, dy, col] of [[-1, 0, '#05090c'], [1, 0, '#05090c'], [0, -1, '#05090c'], [0, 1, '#05090c'], [0, 0, A.color]]) {
      g.fillStyle = col;
      A.map.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') { if (!dx && !dy && row[x] === 'o') g.fillStyle = A.alt || A.color; g.fillRect((x + 1 + dx) * sc, (y + 1 + dy) * sc, sc, sc); if (!dx && !dy) g.fillStyle = col; } });
    }
    return (this.icons[name] = c);
  },
  // 26x18 badge: submarine (conning tower + periscope) or jet silhouette, outlined so it reads on any background
  domainBadge(name) {
    const c = document.createElement('canvas'); c.width = 26; c.height = 18;
    const g = c.getContext('2d'), sub = name === 'sub';
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    rr(0.5, 0.5, 25, 17, 4); g.fillStyle = 'rgba(5,9,12,0.85)'; g.fill(); g.strokeStyle = sub ? '#3f8fb0' : '#a88a2a'; g.lineWidth = 1; g.stroke();
    const shape = () => {
      g.beginPath();
      if (sub) {   // hull with rounded bow, tail fin, conning tower and periscope
        g.ellipse(13, 11, 9.5, 3.2, 0, 0, TAU);
        g.rect(9, 5.5, 5, 3.5);
        g.rect(11, 2.5, 1.2, 3);
        g.moveTo(2.5, 8.5); g.lineTo(4.5, 11); g.lineTo(2.5, 13.5); g.closePath();
      } else {     // jet seen from above: fuselage, swept wings, tail plane
        g.moveTo(13, 1.5); g.lineTo(14.3, 5); g.lineTo(23, 10); g.lineTo(23, 11.5); g.lineTo(14.3, 9.5); g.lineTo(14, 13.5);
        g.lineTo(17, 15.5); g.lineTo(17, 16.5); g.lineTo(13, 15.5); g.lineTo(9, 16.5); g.lineTo(9, 15.5); g.lineTo(12, 13.5);
        g.lineTo(11.7, 9.5); g.lineTo(3, 11.5); g.lineTo(3, 10); g.lineTo(11.7, 5); g.closePath();
      }
    };
    shape(); g.lineWidth = 2; g.strokeStyle = '#05090c'; g.stroke();
    g.fillStyle = sub ? '#7fd0e8' : '#ffe27a'; g.fill();
    // highlight
    g.fillStyle = sub ? '#d8f6ff' : '#fff6c8';
    if (sub) { g.fillRect(6, 9, 12, 1); g.fillRect(9, 5.5, 5, 1); } else { g.fillRect(12.5, 3, 1, 9); }
    return c;
  },
  // artillery gun-sight, drawn once: a thin ring, four short gapped ticks and a centre dot
  sightSprite() {
    if (this._sight) return this._sight;
    const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), m = S / 2;
    const both = fn => { g.lineCap = 'round'; g.strokeStyle = 'rgba(10,6,4,0.6)'; g.lineWidth = 3.5; fn(); g.strokeStyle = '#ff9a6a'; g.lineWidth = 1.5; fn(); };
    both(() => { g.beginPath(); g.arc(m, m, 18, 0, TAU); g.stroke(); });
    both(() => { g.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(m + dx * 12, m + dy * 12); g.lineTo(m + dx * 26, m + dy * 26); } g.stroke(); });
    g.fillStyle = 'rgba(10,6,4,0.6)'; g.beginPath(); g.arc(m, m, 3, 0, TAU); g.fill(); g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(m, m, 1.8, 0, TAU); g.fill();
    return (this._sight = c);
  },
  // thin line where each side's artillery reach ends (the outer edge of all its guns' circles), both sides
  drawArtyRanges(ctx, viewer, aimSide) {
    const G = this.G;
    for (const side of G.sides) {
      const guns = this.artyGuns(side).filter(b => b.kind === 'hq' || b.build <= 0); if (!guns.length) continue;
      const R = this.artyRange(side), pos = guns.map(b => this.artyPos(side, b));
      ctx.beginPath(); let pen = false;
      for (let y = FIELD_TOP; y <= FIELD_BOT; y += 6) {
        let best = null;
        for (const o of pos) { const dy = y - o.y; if (Math.abs(dy) > R) continue; const x = o.x + side.dir * Math.sqrt(R * R - dy * dy); if (best == null || x * side.dir > best * side.dir) best = x; }
        if (best == null) { pen = false; continue; }
        if (pen) ctx.lineTo(best, y); else { ctx.moveTo(best, y); pen = true; }
      }
      const mine = side.i === viewer, hot = side.i === aimSide;
      // pale and solid so it never reads as the dashed radar (orange) / sonar (blue) edges
      // yours pale blue, the enemy's red (with no viewer, each side in its own colour)
      const own = viewer != null ? mine : side.i === 0;
      ctx.strokeStyle = own ? '#d6f2ff' : '#ff4a3a'; ctx.globalAlpha = hot ? 0.9 : own ? 0.55 : 0.7; ctx.lineWidth = hot ? 2 : 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  hpBar(ctx, x, y, w, f, sideIdx, crit) {
    ctx.fillStyle = crit ? '#fff27a' : 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    ctx.fillStyle = crit ? '#ffb02a' : f > 0.5 ? (sideIdx === 0 ? '#4fd0ff' : '#ff6a5a') : f > 0.25 ? '#ffc23a' : '#ff3a2a';
    ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 4);
  },
  airPose(s, out) {
    const k = clamp(1 - s.v / s.speed, 0, 1), R = 16 * k;
    const x = s.x + Math.cos(s.orbit) * R, y = s.y + Math.sin(s.orbit) * R * 0.8;
    const tang = Math.atan2(Math.cos(s.orbit) * 0.8, -Math.sin(s.orbit)) - Math.PI / 2;
    const ang = s.hull === 'heli' ? s.ang + Math.sin(s.orbit) * 0.4 * k : k > 0.35 ? tang : s.ang;
    if (!out) return { x, y, ang };
    out.x = x; out.y = y; out.ang = ang; return out;
  },
  drawShip(ctx, s) {
    const G = this.G, sp = HULLS[s.hull].sprite;
    let x = s.x, y = s.y, ang = s.ang, alpha = 1;
    if (s.domain === 'air') { const p = this.airPose(s, this._pose || (this._pose = {})); x = p.x; y = p.y; ang = p.ang; }
    else if (s.domain === 'sub') {
      alpha = s.exposed > 0 ? 0.9 : 0.55;
      // periscope foam
      ctx.fillStyle = 'rgba(220,245,255,0.35)';
      const fx = s.x + Math.cos(s.ang + Math.PI / 2) * s.len * 0.12, fy = s.y + Math.sin(s.ang + Math.PI / 2) * s.len * 0.12;
      ctx.beginPath(); ctx.ellipse(fx, fy, 6 + Math.sin(G.time * 5) * 1.5, 3, s.ang + Math.PI / 2, 0, TAU); ctx.fill();
      if (s.v > 4) { ctx.strokeStyle = 'rgba(220,245,255,0.18)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx - G.sides[s.side].dir * 30, fy - 8); ctx.moveTo(fx, fy); ctx.lineTo(fx - G.sides[s.side].dir * 30, fy + 8); ctx.stroke(); }
    } else {
      const wk = IMG.wake[sp][Math.floor(s.wakeF) % 4];
      if (wk && wk.naturalWidth) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.ang); ctx.globalAlpha = 0.4 + Math.min(0.5, s.v / s.speed * 0.5);
        ctx.drawImage(wk, -64 * s.scale, -64 * s.scale, 128 * s.scale, 128 * s.scale); ctx.restore(); ctx.globalAlpha = 1;
      }
    }
    const o = this._shipOpts || (this._shipOpts = {});   // reused every call: no per-ship allocations per frame
    o.shadow = s.domain !== 'sub'; o.flash = s.flash; o.mounts = s.boss ? (G.bossDef || BOSS).mounts || null : null; o.t = G.time + s.id; o.alpha = alpha;
    const bk = s.boss ? (G.bossDef || BOSS).art : null; o.art = bk ? IMG.boss[bk] : null; o.artShadow = bk ? IMG.boss[bk + 'Shadow'] : null;
    if (s.boss) {   // menace glow under the flagship
      const gr = glowSprite('red'), R2 = 64 * s.scale * (s.phase === 2 ? 1.15 + 0.08 * Math.sin(G.time * 5) : 1);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = s.phase === 2 ? 0.55 : 0.28; ctx.drawImage(gr, x - R2, y - R2, R2 * 2, R2 * 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    drawShipModel(ctx, s.design, x, y, s.scale, ang, bk && o.art && o.art.naturalWidth ? 3 : s.color, s.mounts, s.mounts, o);   // boss guns in gunmetal to match its hull
    // team marker + hp (placed from the drawn size)
    const f = s.parts ? this.bossTotal(s) / this.bossMax(s) : s.hp / s.maxhp;
    const sr = s.dr || s.r;
    const bw = s.boss ? 140 : Math.max(30, s.len * (sr / s.r) * 0.5);
    if (s.parts) {   // wrecked modules: scorch over the hull; live modules: one small bar each under the boss bar
      const sc = this.scorchSprite(), q = this._dq || (this._dq = { x: 0, y: 0 }), dx = x - s.x, dy = y - s.y;
      const n = s.parts.length, pw = (bw - (n - 1) * 4) / n;
      s.parts.forEach((P, k) => {
        const px = x - bw / 2 + k * (pw + 4), py = y - sr - 4;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(px, py, pw, 4);
        if (P.dead) {
          this.partPos(s, P, q); const r = P.r * 1.4;
          ctx.drawImage(sc, q.x + dx - r, q.y + dy - r, r * 2, r * 2);
          ctx.fillStyle = '#5a2a20'; ctx.fillRect(px, py + 1, pw, 2);
        } else { ctx.fillStyle = P.kind === 'engine' ? '#7fd0e8' : '#ffb03c'; ctx.fillRect(px, py, pw * clamp(P.hp / P.maxhp, 0, 1), 4); }
      });
    }
    this.hpBar(ctx, x, y - sr - 12, bw, f, s.side, s.critT > 0);
    if (s.rank > 0) ctx.drawImage(chevronSprite(s.rank), Math.round(x + bw / 2 + 3), Math.round(y - sr - 11 - 4 * s.rank));   // veterancy chevrons
    ctx.fillStyle = TEAM[s.side].color; ctx.fillRect(x - bw / 2 - 5, y - sr - 13, 3, 6);
    if (s.domain !== 'sea') {  // domain badge: periscope (sub) / wing (aircraft)
      const ic = this.icon(s.domain);
      ctx.drawImage(ic, Math.round(x - bw / 2 - 8 - ic.width), Math.round(y - sr - 10 - ic.height / 2));
    }
    if (s.hold && !this.G.cfg.partDemo) {   // anchor: holding position (not in the Shipwright part demos)
      const ic = this.icon('hold');
      ctx.drawImage(ic, Math.round(x - ic.width / 2), Math.round(y + sr + 3));
    }
    if (s.behavior === 'carpet' && this.isLocal(s.side)) {
      const f2 = s.maxAmmo ? s.ammo / s.maxAmmo : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 16, y - sr - 6, 32, 3);
      ctx.fillStyle = '#ffd36b'; ctx.fillRect(x - 16, y - sr - 6, 32 * f2, 3);
    }
  },
  // boss special telegraph: a pulsing red band (one cached gradient strip, stretched) that fills as the shot nears
  drawBossStrike(ctx, B) {
    const G = this.G, y = G.laneY[B.lane], hh = G.laneH * 0.46, w = B.x1 - B.x0;
    if (!this.strikeC) {
      const c = this.strikeC = document.createElement('canvas'); c.width = 4; c.height = 64;
      const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(255,60,40,0.75)'); gr.addColorStop(0.18, 'rgba(255,60,40,0.22)'); gr.addColorStop(0.5, 'rgba(255,60,40,0.12)');
      gr.addColorStop(0.82, 'rgba(255,60,40,0.22)'); gr.addColorStop(1, 'rgba(255,60,40,0.75)');
      g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    }
    const u = clamp(1 - B.t / (B.max || 1), 0, 1);
    ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(G.time * (6 + 10 * u)));
    ctx.drawImage(this.strikeC, B.x0, y - hh, w, hh * 2);
    // fill sweeps from the boss end as the countdown runs
    ctx.fillStyle = 'rgba(255,90,60,0.28)';
    if (B.dir > 0) ctx.fillRect(B.x0, y - hh, w * u, hh * 2); else ctx.fillRect(B.x1 - w * u, y - hh, w * u, hh * 2);
    ctx.globalAlpha = 1;
  },
  // scorched socket left where a boss part was destroyed (cached once)
  scorchSprite() {
    if (this.scorchC) return this.scorchC;
    const c = this.scorchC = document.createElement('canvas'); c.width = c.height = 48;
    const g = c.getContext('2d'), gr = g.createRadialGradient(24, 24, 2, 24, 24, 24);
    gr.addColorStop(0, 'rgba(10,6,4,0.95)'); gr.addColorStop(0.55, 'rgba(40,22,12,0.7)'); gr.addColorStop(1, 'rgba(40,22,12,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    g.fillStyle = 'rgba(255,140,50,0.8)'; g.fillRect(20, 22, 3, 3); g.fillRect(27, 26, 2, 2);
    return c;
  },
  drawMissile(ctx, m) {
    const x = m.x, y = m.y - m.h;
    // ground shadow + target reticle
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(m.x, m.y, 8, 4, 0, 0, TAU); ctx.fill();
    const R = MISSILES[m.key].radius;
    ctx.strokeStyle = m.side === 0 ? 'rgba(79,208,255,0.7)' : 'rgba(255,93,79,0.8)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]); ctx.lineDashOffset = -this.G.time * 30;
    ctx.beginPath(); ctx.arc(m.tx, m.ty, Math.max(30, R), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // body
    const u = m.t / m.T;
    const vy = Math.cos(u * Math.PI) * (m.peak || 200) * Math.PI / m.T;
    const vx = (m.tx - m.sx) / m.T;
    const a = Math.atan2(-vy, vx);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    const sp = this.missileSprite(m.key, m.side);
    const L = sp ? sp.width : 20, Hh = sp ? sp.height : 6;
    // exhaust: hot core + glow, flickering
    const fl = 10 + Math.sin(this.G.time * 47 + m.sx) * 3 + (m.key === 'hammer' ? 8 : 0);
    ctx.globalAlpha = 0.8; ctx.drawImage(dotSprite('#ffb03c'), -L / 2 - fl * 1.2, -fl * 0.45, fl * 1.4, fl * 0.9); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.moveTo(-L / 2, -Hh * 0.22); ctx.lineTo(-L / 2 - fl * 0.8, 0); ctx.lineTo(-L / 2, Hh * 0.22); ctx.fill();
    if (sp) { ctx.imageSmoothingEnabled = false; ctx.drawImage(sp, -L / 2, -Hh / 2); }
    else { ctx.fillStyle = '#e9ece6'; ctx.fillRect(-L / 2, -3, L, 6); }
    ctx.restore();
  },
  drawFx(ctx, high) {
    const G = this.G;
    // fog of war: effects out in fogged water (smoke, flashes, blasts) stay hidden, and so do the enemy's launch lines
    const viewer = G.cfg.fog === false ? null : this.viewer(), vs = viewer != null && G.vis[viewer] ? G.vis[viewer].surf : null;
    const pt = this._fxPt || (this._fxPt = { x: 0, y: 0 });
    for (const f of G.fx) {
      if (!!f.high !== high || f.type === 'scorch') continue;
      if (vs) {
        if (f.type === 'launchTrail' && f.side !== viewer) continue;
        if (f.x > COAST && f.x < W - COAST) { pt.x = f.x; pt.y = f.y; if (!this.inCircles(vs, pt)) continue; }
      }
      const u = clamp(f.t / f.max, 0, 1);
      switch (f.type) {
        case 'fire': {   // cached round sprites instead of a path per particle
          const s = f.size * (0.6 + (1 - u) * 0.6);
          ctx.globalAlpha = Math.min(1, u * 2); ctx.drawImage(dotSprite(u > 0.6 ? '#fff2a8' : u > 0.35 ? '#ffae3c' : '#d4502a'), f.x - s, f.y - s, s * 2, s * 2);
          break;
        }
        case 'smoke': case 'puff': case 'dust': {
          const s = f.size * (1 + (1 - u) * 1.2);
          ctx.globalAlpha = u * (f.type === 'puff' ? 0.5 : 0.55);
          ctx.drawImage(dotSprite(f.type === 'dust' ? '#8f8270' : f.type === 'puff' ? '#d8d8d4' : f.dark ? '#24272a' : '#3b3d40'), f.x - s, f.y - s, s * 2, s * 2);
          break;
        }
        case 'spark': case 'debris':
          ctx.fillStyle = f.type === 'spark' ? (f.gold ? '#ffd34a' : '#ffe69a') : f.hot && u > 0.55 ? '#ff8a3a' : '#2a2a2a'; ctx.globalAlpha = u;
          ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
          break;
        case 'water':
          ctx.fillStyle = '#e4f6ff'; ctx.globalAlpha = u; ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
          break;
        case 'bubble':
          ctx.globalAlpha = u * 0.49; ctx.drawImage(dotSprite('#dcf5ff'), f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
          break;
        case 'critBurst': {   // 8-ray orange starburst
          const r = f.size * (0.45 + (1 - u) * 0.75);
          ctx.strokeStyle = u > 0.5 ? '#fff2a8' : '#ff9a2a'; ctx.lineWidth = 3; ctx.globalAlpha = Math.min(1, u * 2.2);
          ctx.beginPath();
          for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + 0.2, c = Math.cos(a), s2 = Math.sin(a); ctx.moveTo(f.x + c * r * 0.35, f.y + s2 * r * 0.35); ctx.lineTo(f.x + c * r, f.y + s2 * r); }
          ctx.stroke();
          break;
        }
        case 'critTag': {
          const ic = this.icon('crit');
          ctx.globalAlpha = Math.min(1, u * 2.5); ctx.drawImage(ic, Math.round(f.x - ic.width / 2), Math.round(f.y - ic.height / 2));
          break;
        }
        case 'ring':
          ctx.strokeStyle = f.gold ? '#ffd34a' : f.fireRing ? '#ffcf7a' : '#dff4ff'; ctx.lineWidth = f.fireRing || f.gold ? 4 : 2; ctx.globalAlpha = u * 0.8;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1 - u) + 3, 0, TAU); ctx.stroke();
          break;
        case 'column':
          ctx.fillStyle = '#eaf8ff'; ctx.globalAlpha = u * 0.85;
          ctx.beginPath(); ctx.ellipse(f.x, f.y - f.size * (1 - u) * 1.2, f.size * 0.6, f.size * (0.6 + (1 - u) * 1.4), 0, 0, TAU); ctx.fill();
          break;
        case 'flash':
          ctx.globalAlpha = u; ctx.drawImage(glowSprite('flash'), f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
          break;
        case 'muzzle': {
          const im = IMG.fire[f.big ? 2 : 1][Math.min(2, Math.floor((1 - u) * 3))];
          if (im && im.naturalWidth) {
            ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.globalAlpha = 1;
            const s = f.size; ctx.drawImage(im, -32 * s, -(f.big ? 14 : 26) * s, 64 * s, 64 * s); ctx.restore();
          }
          break;
        }
        case 'oil':
          ctx.fillStyle = 'rgba(20,24,20,0.35)'; ctx.globalAlpha = Math.min(1, u * 3);
          ctx.beginPath(); ctx.ellipse(f.x, f.y, f.size * (1.4 - u * 0.4), f.size * 0.6 * (1.4 - u * 0.4), 0, 0, TAU); ctx.fill();
          break;
        case 'blackout': {
          ctx.globalAlpha = u * 0.8; ctx.strokeStyle = '#9fb4ff'; ctx.lineWidth = 3;
          ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1.1 - 0.3 * u), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(60,70,110,0.18)'; ctx.fill();
          break;
        }
        case 'aimRing': {
          const sz = 150 * (1 + u * 0.8);
          ctx.globalAlpha = u * 0.9; ctx.drawImage(this.sightSprite(), f.x - sz / 2, f.y - sz / 2, sz, sz);
          break;
        }
        case 'launchTrail': {
          const col = f.side === 0 ? '79,208,255' : '255,93,79';
          ctx.globalAlpha = u; ctx.strokeStyle = `rgba(${col},0.9)`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2, f.y2); ctx.stroke();
          ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x2, f.y2, 10 + (1 - u) * 34, 0, TAU); ctx.stroke();
          ctx.beginPath(); ctx.arc(f.x, f.y, 8 + (1 - u) * 26, 0, TAU); ctx.stroke();
          break;
        }
        case 'heal':
          ctx.fillStyle = '#7dffa8'; ctx.globalAlpha = u; ctx.fillRect(f.x - 1.5, f.y - 5, 3, 10); ctx.fillRect(f.x - 5, f.y - 1.5, 10, 3);
          break;
      }
    }
    ctx.globalAlpha = 1;
  },
};

/* ---------- static background (land, coasts, water base) ---------- */
function makeBackground(G) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // deep water gradient
  const g = ctx.createLinearGradient(0, FIELD_TOP, 0, FIELD_BOT);
  g.addColorStop(0, '#1f5d82'); g.addColorStop(0.5, '#24688f'); g.addColorStop(1, '#1d5577');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // soft current patches + wave strokes
  for (let i = 0; i < 40; i++) {
    const x = rand(COAST, W - COAST), y = rand(FIELD_TOP, FIELD_BOT), r = rand(80, 220);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = Math.random() < 0.5 ? '255,255,255' : '0,20,40';
    rg.addColorStop(0, `rgba(${c},0.035)`); rg.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    const x = rand(COAST - 20, W - COAST + 20), y = rand(FIELD_TOP, FIELD_BOT);
    ctx.fillStyle = Math.random() < 0.55 ? 'rgba(200,235,255,0.05)' : 'rgba(0,15,30,0.07)';
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(rand(6, 22)), 2);
  }
  // lane bands
  for (let i = 0; i < G.lanes; i++) {
    const y = FIELD_TOP + i * G.laneH;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(COAST, y, W - COAST * 2, G.laneH);
  }
  // land
  for (const side of [0, 1]) {
    ctx.save();
    if (side === 1) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    // shallows
    const sg = ctx.createLinearGradient(COAST - 10, 0, COAST + 60, 0);
    sg.addColorStop(0, 'rgba(120,200,210,0.55)'); sg.addColorStop(1, 'rgba(120,200,210,0)');
    ctx.fillStyle = sg; ctx.fillRect(COAST - 10, FIELD_TOP, 70, FIELD_BOT - FIELD_TOP);
    // sand with wavy edge
    ctx.fillStyle = '#cdb784';
    ctx.beginPath(); ctx.moveTo(0, FIELD_TOP);
    for (let y = FIELD_TOP; y <= FIELD_BOT; y += 8) ctx.lineTo(COAST + Math.sin(y * 0.05) * 5 + Math.sin(y * 0.013) * 6, y);
    ctx.lineTo(0, FIELD_BOT); ctx.closePath(); ctx.fill();
    // ground
    ctx.fillStyle = '#5d6b4a';
    ctx.beginPath(); ctx.moveTo(0, FIELD_TOP);
    for (let y = FIELD_TOP; y <= FIELD_BOT; y += 8) ctx.lineTo(COAST - 22 + Math.sin(y * 0.04) * 4, y);
    ctx.lineTo(0, FIELD_BOT); ctx.closePath(); ctx.fill();
    // concrete apron grid
    ctx.fillStyle = '#6c7266';
    ctx.fillRect(20, FIELD_TOP + 14, COAST - 52, FIELD_BOT - FIELD_TOP - 28);
    ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 1;
    for (let x = 20; x < COAST - 32; x += 32) { ctx.beginPath(); ctx.moveTo(x, FIELD_TOP + 14); ctx.lineTo(x, FIELD_BOT - 14); ctx.stroke(); }
    for (let y = FIELD_TOP + 14; y < FIELD_BOT - 14; y += 32) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(COAST - 32, y); ctx.stroke(); }
    // noise specks
    for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; ctx.fillRect(Math.random() * (COAST - 30), FIELD_TOP + Math.random() * (FIELD_BOT - FIELD_TOP), 2, 2); }
    // piers into each lane
    for (let i = 0; i < G.lanes; i++) {
      const y = G.laneY[i];
      ctx.fillStyle = '#5a4630'; ctx.fillRect(COAST - 24, y - 52, 40, 8); ctx.fillRect(COAST - 24, y + 44, 40, 8);
      ctx.fillStyle = '#6e5639'; for (let k = 0; k < 5; k++) { ctx.fillRect(COAST - 24 + k * 8, y - 52, 6, 8); ctx.fillRect(COAST - 24 + k * 8, y + 44, 6, 8); }
    }
    // road from pads to HQ
    ctx.restore();
  }
  // HUD backdrop
  ctx.fillStyle = '#0d151c'; ctx.fillRect(0, 0, W, FIELD_TOP); ctx.fillRect(0, FIELD_BOT, W, H - FIELD_BOT);
  ctx.fillStyle = '#26333d'; ctx.fillRect(0, FIELD_TOP - 2, W, 2); ctx.fillRect(0, FIELD_BOT, W, 2);
  return c;
}
