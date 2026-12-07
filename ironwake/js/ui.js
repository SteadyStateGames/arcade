'use strict';
/* Menus and screens (DOM overlay on the 1920x1080 stage). */

const Save = {
  key: 'ironwake_save_v1',
  data: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { d = null; }
    d = d || {};
    d.progress = d.progress || 0;
    d.stars = d.stars || {};
    d.fleets = d.fleets || {};
    if (d.campaignVer !== 2) { d.campaignVer = 2; d.progress = 0; d.stars = {}; d.fleets.campaign = null; }
    d.progress = Math.min(d.progress, CAMPAIGN.length - 1);
    d.merit = Math.max(0, d.merit | 0);   // Refit Yard currency (campaign wins)
    if (d.perks && d.perks.slots) { for (let k = 0; k < Math.min(3, d.perks.slots | 0); k++) d.merit += [6, 10, 16][k]; delete d.perks.slots; }   // Drafting Room removed: refund
    d.perks = d.perks && typeof d.perks === 'object' ? d.perks : {};
    if (!d.fleets.campaign) d.fleets.campaign = starterCampaignFleet();
    // one-time: fleets still on the old all-surface starter get the new mixed starter (boat, destroyer, heli, sub)
    if ((d.fleetVer || 1) < 5) {
      const olds = [['Picket', 'Brawler', 'Sub Chaser', 'Picket Flak'], ['Picket', 'Corsair', 'Gunship', 'Stinger'], ['Picket', 'Brawler', 'Sub Chaser', 'Corsair']];
      for (const k of ['p1', 'p2']) if (!d.fleets[k] || olds.some(old => d.fleets[k].slice(0, 4).every((f, i) => f && f.name === old[i]))) d.fleets[k] = null;
      d.fleetVer = 5;
    }
    if (!d.fleets.p1) d.fleets.p1 = defaultFleet();
    if (!d.fleets.p2) d.fleets.p2 = defaultFleet();
    for (const k of ['campaign', 'p1', 'p2']) {
      const def = k === 'campaign' ? starterCampaignFleet() : defaultFleet();
      const f = d.fleets[k].slice(0, FLEET_SLOTS);
      while (f.length < FLEET_SLOTS) f.push(def[f.length]);
      d.fleets[k] = f.map(sanitizeDesign);
    }
    // your designs: named rows of 10 (d.rows[i] owns library slots i*10 .. i*10+9)
    if (!Array.isArray(d.rows) || !d.rows.length) d.rows = [{ name: 'My designs' }, { name: 'More designs' }];
    d.rows = d.rows.map(r => ({ name: String((r && r.name) || 'Designs').slice(0, 24) }));
    d.library = (Array.isArray(d.library) ? d.library : []).slice(0, d.rows.length * 10).map(x => x ? sanitizeDesign(x) : null);
    while (d.library.length < d.rows.length * 10) d.library.push(null);
    d.hideTiers = [0, 1, 2, 3].map(t => !!(d.hideTiers && d.hideTiers[t]));   // premade tiers hidden in Settings
    // library row order ('u<i>' = your row i, 't<k>' = premade tier k): your first row above the premades, the rest below
    const toks = new Set(d.rows.map((r, i) => 'u' + i).concat(['t0', 't1', 't2', 't3']));
    let ord = Array.isArray(d.libOrder) ? d.libOrder.filter((t, i, a) => toks.has(t) && a.indexOf(t) === i) : ['u0', 't0', 't1', 't2', 't3'];
    for (const t of toks) if (!ord.includes(t)) ord.push(t);
    d.libOrder = ord;
    if (d.skirmish) delete d.skirmish.night;   // night mode removed
    d.skirmish = Object.assign({ rules: 'full', mode: '2p', lanes: 3, supply: 250, hq: 3200, mods: null, olMods: null, diff: 1, olMode: 'versus', coopDiff: 1.2 }, d.skirmish || {});
    this.data = d;
    if (typeof Game !== 'undefined') Game.noShake = !!d.noShake;
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* ignore */ } },
};

function campaignTech(upTo) {
  const t = new Set();
  for (let i = 0; i <= Math.min(upTo, CAMPAIGN.length - 1); i++) CAMPAIGN[i].unlock.forEach(k => t.add(k));
  return t;
}
const TECH_NAME = k => (RESEARCH[k] && RESEARCH[k].name + ' (research)') || (HULLS[k] && HULLS[k].name) || (WEAPONS[k] && WEAPONS[k].name) || (BUILDINGS[k] && BUILDINGS[k].name) || (MISSILES[k] && MISSILES[k].name) || (ENGINES[k] && ENGINES[k].name) || (ARMORS[k] && ARMORS[k].name) || k;
// Body picker: one row per kind (Ships / Subs / Aircraft / Super), each button with a little picture of the hull,
// its starting cost, and the Bunker level it needs when that is above yours (baseLvl given)
const HULL_GROUPS = [['Ships', h => h.domain === 'sea' && !h.super], ['Subs', h => h.domain === 'sub' && !h.super], ['Aircraft', h => h.domain === 'air' && !h.super], ['Super', h => h.super]];
function hullPicker(cur, tech, cls, baseLvl) {
  return '<div class="hpick">' + HULL_GROUPS.map(([label, f]) => {
    const ks = Object.keys(HULLS).filter(k => tech.has(k) && f(HULLS[k])); if (!ks.length) return '';
    return `<div class="hgroup"><span class="hglab">${label}</span><div class="hgrow">${ks.map(k => {
      const H = HULLS[k], need = H.super ? (H.base || 4) : 1, low = baseLvl != null && baseLvl < need;
      return `<button class="${cls} ${cur === k ? 'sel' : ''} ${low ? 'low' : ''}" data-hull="${k}" title="${esc(H.desc || '')}"><canvas width="64" height="40" data-hico="${k}"></canvas><span><b>${esc(H.name)}</b><small>${H.tiers[0].cost}${H.super ? '' : '+'}${need > 1 ? ' · B' + need : ''}</small></span></button>`;
    }).join('')}</div></div>`;
  }).join('') + '</div>';
}
function paintHullIcons(el) {
  el.querySelectorAll('[data-hico]').forEach(c => {
    const k = c.dataset.hico, h = HULLS[k], x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 64, 40);
    drawShipModel(x, { hull: k, tier: 1, w: h.tiers[0].mounts.map(() => 'none') }, 32, 20, h.super ? 0.3 : h.domain === 'air' ? 0.36 : 0.34, -Math.PI / 2, 1, null, null, { t: 1, alpha: h.domain === 'sub' ? 0.85 : 1 });
  });
}
const partButtons = (table, cur, attr, tech) => Object.keys(table).filter(k => tech.has(k)).map(k => `<button class="part ${cur === k ? 'sel' : ''}" data-${attr}="${k}" title="${table[k].desc}"><b>${table[k].flat != null ? (table[k].flat ? '+' + table[k].flat + ' spd' : 'Base') : table[k].armor ? '-' + table[k].armor + '/hit' : 'None'}</b><small>${table[k].name} · ${table[k].pct ? '+' + Math.round(table[k].pct * 100) + '%' : 'free'}</small></button>`).join('');
// switch a design to another hull/tier: weapons stay where they still fit, new mounts get sensible defaults
const MOUNT_DEFAULTS = { L: ['naval', 'lmg'], S: ['lmg'], U: ['torpedo'], A: ['gunpod', 'bombs', 'depth'] };
function refitDesign(d, hull, tier, tech) {
  const mounts = hullTier(hull, tier).mounts;
  return sanitizeDesign({ name: d.name, hull, tier, engine: d.engine, armor: d.armor, w: mounts.map((m, i) => {
    const ow = d.hull === hull || true ? d.w[i] : null;
    if (ow && ow !== 'none' && fits(ow, m.t, hull)) return ow;
    return MOUNT_DEFAULTS[m.t].find(x => tech.has(x) && fits(x, m.t, hull)) || 'none';
  }) });
}
const tierButtons = (d, attr, maxT = 3) => maxT <= 1 || HULLS[d.hull].super ? '' : HULLS[d.hull].tiers.slice(0, maxT).map((T, i) => `<button class="tier ${d.tier === i + 1 ? 'sel' : ''}" data-${attr}="${i + 1}"><b>${HULLS[d.hull].name} ${TIER_NAMES[i]}</b><small>${T.cost} · ${T.hp} hull · ${T.mounts.length} mounts · Bunker ${i + 1}</small></button>`).join('');
const weaponLabel = k => WEAPONS[k].name + (WEAPONS[k].cost ? ' (' + WEAPONS[k].cost + ')' : '') + (WEAPONS[k].base > 1 ? ' · Bunker ' + WEAPONS[k].base : '');
const hitTag = (w, k) => { const m = hitMul(w, k); return m ? `<span class="hit ${k} ${m > 1 ? 'crit' : ''}">${DOMAINS[k]}${m > 1 ? ' · super effective' : ''}</span>` : ''; };
// Design library sections: your named rows first, then the premade tiers you haven't hidden
function libSections() {
  const S = Save.data, out = [];
  for (const tok of S.libOrder) {
    const n = +tok.slice(1);
    if (tok[0] === 'u') { const r = S.rows[n]; if (r) out.push({ user: true, tok, ri: n, name: r.name, from: n * 10 }); }
    else if (!S.hideTiers[n]) out.push({ user: false, tok, t: n, designs: LIBRARY_ROWS[n] });
  }
  return out;
}
function rowEmpty(ri) { return !Save.data.library.slice(ri * 10, ri * 10 + 10).some(Boolean); }
function libRowHead(sec, cls) {
  const grip = `<span class="grip" draggable="true" data-drag="${sec.tok}" title="Drag to reorder">⠿</span>`;
  if (!sec.user) return `<div class="${cls} lsec" data-sec="${sec.tok}">${grip}Tier ${sec.t + 1} premades <small>Bunker ${sec.t + 1}</small></div>`;
  const empty = rowEmpty(sec.ri), only = Save.data.rows.length <= 1;
  return `<div class="${cls} urow lsec" data-sec="${sec.tok}">${grip}<input class="rowname" data-rn="${sec.ri}" maxlength="24" value="${esc(sec.name)}" title="Rename this row"><button class="rowbtn" data-rdel="${sec.ri}" ${empty && !only ? '' : 'disabled'} title="${only ? 'Keep at least one row' : empty ? 'Delete this row' : 'Empty the row to delete it'}">✕</button></div>`;
}
const libAddRow = cls => `<button class="${cls} addrow" data-addrow>+ New row</button>`;
function libRowHandlers(el, rerender) {
  const S = Save.data;
  el.querySelectorAll('[data-rn]').forEach(inp => {
    inp.addEventListener('click', e => e.stopPropagation());
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
    inp.addEventListener('change', () => { S.rows[+inp.dataset.rn].name = inp.value.trim().slice(0, 24) || 'Designs'; Save.save(); });
  });
  el.querySelectorAll('[data-rdel]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation(); const ri = +b.dataset.rdel; if (!rowEmpty(ri) || S.rows.length <= 1) return;
    S.rows.splice(ri, 1); S.library.splice(ri * 10, 10);
    S.libOrder = S.libOrder.filter(t => t !== 'u' + ri).map(t => t[0] === 'u' && +t.slice(1) > ri ? 'u' + (+t.slice(1) - 1) : t);
    Save.save(); rerender();
  }));
  el.querySelectorAll('[data-addrow]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation(); S.rows.push({ name: 'Row ' + (S.rows.length + 1) }); for (let k = 0; k < 10; k++) S.library.push(null); S.libOrder.push('u' + (S.rows.length - 1)); Save.save(); rerender();
  }));
  // drag a row's grip onto another row to move it there
  let drag = null;
  el.querySelectorAll('[data-drag]').forEach(g => {
    g.addEventListener('dragstart', e => { drag = g.dataset.drag; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (er) { /* ignore */ } g.closest('.lsec').classList.add('dragging'); });
    g.addEventListener('dragend', () => { drag = null; el.querySelectorAll('.lsec').forEach(x => x.classList.remove('dragging', 'dropto')); });
    g.addEventListener('click', e => e.stopPropagation());
  });
  el.querySelectorAll('[data-sec]').forEach(h => {
    h.addEventListener('dragover', e => { if (!drag || drag === h.dataset.sec) return; e.preventDefault(); h.classList.add('dropto'); });
    h.addEventListener('dragleave', () => h.classList.remove('dropto'));
    h.addEventListener('drop', e => {
      e.preventDefault(); const to = h.dataset.sec; if (!drag || drag === to) return;
      const o = S.libOrder, from = o.indexOf(drag), at0 = o.indexOf(to);
      o.splice(from, 1); o.splice(o.indexOf(to) + (from < at0 ? 1 : 0), 0, drag);
      drag = null; Save.save(); rerender();
    });
  });
}
// Skirmish modifiers (per side): income / unit hull / unit damage in %, bunker hull override, missiles on/off, banned parts
const MOD_DEFAULT = { inc: 100, hp: 100, dmg: 100, hq: null, missiles: true };
function skirmishMods(src) {
  const m = (src !== undefined ? src : Save.data.skirmish.mods) || {}, side = s => Object.assign({}, MOD_DEFAULT, m[s] || {});
  return { me: side('me'), foe: side('foe'), ban: { me: ((m.ban || {}).me || []).slice(), foe: ((m.ban || {}).foe || []).slice() } };
}
function modCount(M) {
  let n = M.ban.me.length + M.ban.foe.length;
  for (const s of ['me', 'foe']) for (const k in MOD_DEFAULT) if (M[s][k] !== MOD_DEFAULT[k]) n++;
  return n;
}
// tech left for a side after its bans (and with missiles off, no silo or missiles)
function modTech(base, M, s) { const out = new Set(base); for (const k of M.ban[s]) out.delete(k); if (!M[s].missiles) { out.delete('silo'); for (const k of MISSILE_ORDER) out.delete(k); } return [...out]; }
// a side's config after modifiers: income / unit hull / unit damage multipliers, bunker override, tech minus bans
function modSide(M, s, hq, baseTech) {
  return { incomeMul: M[s].inc / 100, hpMul: M[s].hp / 100, dmgMul: M[s].dmg / 100,
    hq: M[s].hq != null ? Math.max(1, Math.round(M[s].hq / BUNKER_HP_MUL)) : hq, tech: modTech(baseTech, M, s) };
}
// start supply + bunker hull rows: preset values plus a custom box (bunker hull shown as the real in-battle hull)
function valueRows(k, edit) {
  const hull = v => Math.round(v * BUNKER_HP_MUL), presetS = [150, 250, 600], presetH = [2000, 3200, 5000];
  const opt = (key, val, label) => `<button class="opt ${k[key] === val ? 'on' : ''}" data-k="${key}" data-v='${JSON.stringify(val)}' ${edit ? '' : 'disabled'}>${label}</button>`;
  return `<div class="srow"><label>Start supply</label>${presetS.map(v => opt('supply', v, String(v))).join('')}<input class="numin ${presetS.includes(k.supply) ? '' : 'on'}" id="csup" type="number" min="0" max="99999" value="${k.supply}" title="Custom start supply" ${edit ? '' : 'disabled'}></div>
    <div class="srow"><label>Bunker hull</label>${presetH.map(v => opt('hq', v, String(hull(v)))).join('')}<input class="numin ${presetH.includes(k.hq) ? '' : 'on'}" id="chq" type="number" min="1" max="99999" value="${hull(k.hq)}" title="Custom bunker hull" ${edit ? '' : 'disabled'}></div>`;
}
function valueRowHandlers(el, k, after) {
  const num = (id, fn) => { const i = el.querySelector(id); if (i) i.addEventListener('change', e => { const v = Math.round(+e.target.value); if (isFinite(v) && v >= 0) { fn(v); Save.save(); } after(); }); };
  num('#csup', v => { k.supply = Math.min(99999, v); });
  num('#chq', v => { k.hq = Math.max(1, Math.round(Math.min(99999, Math.max(1, v)) / BUNKER_HP_MUL)); });
}
const libraryAll = () => LIBRARY.map(d => Object.assign({ premade: true }, d)).concat(Save.data.library.filter(Boolean).map(d => Object.assign({ role: 'Custom' }, d)));
// controls table from the live key bindings (two columns, so it fits)
function keysTable() {
  const row = ([id, label]) => `<tr><td>${esc(label)}</td><td><kbd>${esc(keyName(keyCode(id)))}</kbd></td></tr>`;
  const half = Math.ceil(KEY_ACTIONS.length / 2);
  return `<div class="keys2"><table class="keys">${KEY_ACTIONS.slice(0, half).map(row).join('')}</table><table class="keys">${KEY_ACTIONS.slice(half).map(row).join('')}<tr><td>Refit a unit slot</td><td><kbd>Shift</kbd> + unit key</td></tr><tr><td>Pause / menu</td><td><kbd>Esc</kbd></td></tr></table></div>`;
}
// ---- weapon picker: rows by role (anti-air on top, anti-sub at the bottom), columns by bunker level ----
const PICK_ROWS = [
  ['air', 'Anti-Air', 'Flak, missiles and guns that are best against aircraft'],
  ['multi', 'Multi-role', 'Hit both ships and aircraft'],
  ['sea', 'Anti-Ship', 'Guns, missiles, rockets and bombs vs surface ships (and the base)'],
  ['sub', 'Anti-Sub', 'Depth charges and torpedoes — anything that can hit submarines'],
  ['sensor', 'Sensors', 'Radar sees aircraft and sonar sees subs out to full sight; both add sight'],
  ['support', 'Support', 'Armor, repairs, missile and torpedo defense, jammer, flares'],
];
function weaponRole(k) {
  const w = WEAPONS[k];
  if (w.sight || w.radar || w.sonar) return 'sensor';
  if (!w.dmg) return 'support';
  const a = hitMul(w, 'air'), s = hitMul(w, 'sea'), u = hitMul(w, 'sub');
  if (u && u >= s) return 'sub';
  if (a && (a > s || !s)) return 'air';
  if (a && s) return 'multi';
  return 'sea';
}
function weaponCard(k, cur, tech, fitsMount, size) {
  const w = WEAPONS[k], ok = tech.has(k), dps = w.dmg ? Math.round(w.dmg * (w.barrels || 1) * (w.salvo || 1) / w.reload) : 0;
  const tags = w.dmg ? DOMAIN_KEYS.map(dk => { const m = hitMul(w, dk); return m ? `<i class="ht ${dk} ${m > 1 ? 'sup' : ''}">${DOMAINS[dk]}${m > 1 ? ' ★' : ''}</i>` : ''; }).join('') : '';
  const what = w.dmg ? `<b class="dps">${dps}</b><small>dmg/s · range ${w.range}</small>`
    : w.sight ? `<b class="dps">+${w.sight}</b><small>sight${w.radar ? ' · radar' : ''}${w.sonar ? ' · sonar' : ''}</small>`
    : w.hpBonus ? `<b class="dps">+${w.hpBonus}</b><small>hull${w.armor ? ' · -' + w.armor + '/hit' : ''} · ${w.spd ? '-' + w.spd : '-' + Math.round(w.slow * 100) + '%'} speed</small>` : w.heal ? `<b class="dps">${w.heal}/s</b><small>repair</small>`
    : w.jam ? `<b class="dps">${w.jam}</b><small>radar jamming</small>` : w.flares ? `<b class="dps">${w.flares}</b><small>flare${w.flares > 1 ? 's' : ''} · one use</small>`
    : w.antitorp ? `<small>shoots down torpedoes</small>` : w.antimissile ? `<small>shoots down missiles</small>` : w.raid ? `<small>1 supply / 5 base dmg</small>` : w.stealth ? `<small>radar-stealth</small>` : '';
  return `<button class="wcard ${size || ''} ${fitsMount ? '' : 'nofit'} ${cur === k ? 'sel' : ''} ${ok ? '' : 'locked'}" data-pick="${k}" ${ok && fitsMount ? '' : 'disabled'} title="${esc(w.desc || '')}">
    <span class="wn">${esc(w.name)}</span><span class="wc">${w.cost}</span>${what}<span class="tags">${tags}</span>${ok ? '' : '<span class="lk">locked</span>'}</button>`;
}
// opens the picker over the current screen; onPick(weaponKey)
// what a part changes on the design: "vs Aircraft 0 → 46" for each stat that moves
function partDelta(design, mi, k) {
  if (!design) return '';
  const a = designStats(sanitizeDesign(design)), d2 = sanitizeDesign(Object.assign({}, design, { w: design.w.slice() })); d2.w[mi] = k;
  const b = designStats(d2), rows = [];
  const add = (label, x, y) => { x = Math.round(x || 0); y = Math.round(y || 0); if (x !== y) rows.push(`<span>${label} <b>${x} → <em class="${y > x ? 'up' : 'dn'}">${y}</em></b></span>`); };
  add('Health', a.hp, b.hp); add('Armor', a.armor, b.armor); add('vs Ships', a.vs.sea, b.vs.sea); add('vs Aircraft', a.vs.air, b.vs.air); add('vs Subs', a.vs.sub, b.vs.sub);
  add('vs Shore', a.vs.shore, b.vs.shore); add('Speed', a.speed, b.speed); add('Sight', a.vision, b.vision); add('Range', a.range, b.range); add('Cost', a.cost, b.cost);
  return rows.join('');
}
function openWeaponPicker(host, mountType, cur, tech, onPick, hull, design, mi) {
  // light and heavy mounts share one menu: heavy parts tinted orange, light blue; parts that don't fit are greyed out
  const deck = mountType === 'S' || mountType === 'L';
  const keys = Object.keys(WEAPONS).filter(k => k !== 'none' && (deck ? fits(k, 'S', hull) || fits(k, 'L', hull) : fits(k, mountType, hull)));
  const size = k => !deck ? '' : WEAPONS[k].slots.includes('S') ? 'light' : 'heavy';
  const cols = [1, 2, 3, 4];
  const rows = PICK_ROWS.map(([rk, label, tip]) => {
    const inRow = keys.filter(k => weaponRole(k) === rk);
    if (!inRow.length) return '';
    return `<div class="wrow"><div class="wlab" title="${esc(tip)}"><b>${label}</b></div>` + cols.map(c => `<div class="wcol">${inRow.filter(k => (WEAPONS[k].base || 1) === c).sort((a, b) => WEAPONS[a].cost - WEAPONS[b].cost).map(k => weaponCard(k, cur, tech, fits(k, mountType, hull), size(k))).join('')}</div>`).join('') + '</div>';
  }).join('');
  const ov = document.createElement('div');
  ov.className = 'wpick-wrap';
  ov.innerHTML = `<div class="wpick panel"><div class="whead"><h2>${SLOT_NAMES[mountType]} mount</h2><span class="dim">★ = super effective (2.5x) · cards sorted cheapest first</span>
    <button data-pick="none" class="${cur === 'none' ? 'sel' : ''}">Empty</button><button data-close class="primary">Close</button></div>
    ${design ? '<div class="wdemo"><canvas width="640" height="230"></canvas><div class="wdinfo"></div></div>' : ''}
    <div class="wgrid"><div class="wrow whdr"><div></div>${cols.map(c => `<div>Bunker Lv${c}</div>`).join('')}</div>${rows}</div></div>`;
  host.appendChild(ov);
  // live demo of the hovered part on your design (menus only: a match in progress keeps the engine to itself)
  const demoOk = design && typeof PartDemo !== 'undefined' && (!Game.G || Game.G.cfg.demo);
  if (demoOk) {
    const cv = ov.querySelector('.wdemo canvas'), info = ov.querySelector('.wdinfo');
    let shown = null;
    const demo = k => {
      if (!k || k === 'none' || k === shown || !fits(k, mountType, hull)) return;
      shown = k; const w = WEAPONS[k], d2 = sanitizeDesign(Object.assign({}, design, { w: design.w.slice() })); d2.w[mi] = k;
      PartDemo.show(cv, d2, k, mi);
      info.innerHTML = `<b class="wdn">${esc(w.name)}</b><span class="gold">${w.cost}</span><p>${esc(w.desc || '')}</p><div class="wdd">${partDelta(design, mi, k)}</div>`;
    };
    ov.addEventListener('mouseover', e => { const b = e.target.closest('.wcard'); if (b) demo(b.dataset.pick); });
    demo(cur);
  }
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-pick],[data-close]');
    if (e.target === ov || (b && b.hasAttribute('data-close'))) { ov.remove(); if (typeof PartDemo !== 'undefined') PartDemo.stop(); return; }
    if (b && !b.disabled) { SFX.play('build'); ov.remove(); if (typeof PartDemo !== 'undefined') PartDemo.stop(); onPick(b.dataset.pick); }
  });
}
const mountButton = (m, i, wk) => { const w = WEAPONS[wk || 'none']; return `<button class="mountbtn" data-mount="${i}"><span class="mt ${m.t}">${SLOT_NAMES[m.t]}</span><b>${esc(w.name)}</b><small>${w.cost ? w.cost : ''}</small></button>`; };
// power bars: hull / anti-air / anti-ship / anti-sub / sensors, scaled against the strongest premade (square-root so small units still read)
function powerBars(d, compact) {
  const L = designLevels(d);
  return `<div class="pbars ${compact ? 'mini' : ''}"><div class="pb tierrow"><span>Bunker</span><b class="tierb">${L.tier}</b></div>` + LEVEL_ROWS.map(([k, label, col]) =>
    `<div class="pb"><span>${label}</span><i>${[1, 2, 3, 4, 5, 6, 7].map(n => `<em style="${n <= L[k] ? 'background:' + col : ''}"></em>`).join('')}</i></div>`).join('') + '</div>';
}
// Shipwright stats: the number, then a bar against the best premade (square-root scale, so small values still show)
const STAT_ROWS = [['hp', 'Health', '#7fd08a'], ['armor', 'Armor', '#b7c6d1'], ['sea', 'vs Ships', '#9fd8ff'], ['air', 'vs Aircraft', '#ffe27a'],
  ['sub', 'vs Subs', '#7fe8dc'], ['shore', 'vs Shore', '#d8b87a'], ['speed', 'Speed', '#f2e7c9'], ['vision', 'Sight', '#c9a8ff']];
const statVals = st => ({ hp: st.hp, armor: st.armor, sea: st.vs.sea, air: st.vs.air, sub: st.vs.sub, shore: st.vs.shore, speed: Math.max(0, st.speed), vision: st.vision });
let STAT_CAP = null;
function statBars(d) {
  if (!STAT_CAP) { STAT_CAP = {}; for (const x of LIBRARY) { const v = statVals(designStats(sanitizeDesign(x))); for (const k in v) STAT_CAP[k] = Math.max(STAT_CAP[k] || 1, v[k]); } }
  const v = statVals(designStats(d));
  return `<div class="sbars">` + STAT_ROWS.map(([k, label, col]) => {
    const n = Math.round(v[k] || 0), f = n > 0 ? Math.max(0.04, Math.min(1, Math.sqrt(n / STAT_CAP[k]))) : 0;
    return `<div class="sb"><span>${label}</span><b class="${n ? '' : 'zero'}">${k === 'armor' && n ? '-' + n + '/hit' : n || '—'}</b><i><em style="width:${(f * 100).toFixed(1)}%;background:${col}"></em></i></div>`;
  }).join('') + '</div>';
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// small pixel icons for menus (no emoji): 16x16 grids of rects
const pxIcon = (rects, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects.map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`).join('')}</svg>`;
const ICONS = {
  medal: pxIcon([[4, 0, 3, 6, '#c84a3a'], [9, 0, 3, 6, '#3a6ac8'], [5, 6, 6, 1, '#8a6a20'], [4, 7, 8, 8, '#ffd36b'], [3, 8, 10, 6, '#ffd36b'], [6, 9, 4, 4, '#c9962e'], [7, 10, 2, 2, '#ffe9a8']]),
  coin: pxIcon([[3, 9, 10, 3, '#c9962e'], [3, 8, 10, 1, '#ffd36b'], [3, 5, 10, 3, '#c9962e'], [3, 4, 10, 1, '#ffd36b'], [4, 1, 8, 3, '#ffd36b'], [6, 2, 4, 1, '#fff1b8'], [3, 12, 10, 2, '#8a6a20']]),
  oil: pxIcon([[4, 1, 8, 2, '#3a3a3a'], [3, 3, 10, 11, '#d64535'], [3, 3, 2, 11, '#ff7a6a'], [3, 6, 10, 1, '#8a2a20'], [3, 10, 10, 1, '#8a2a20'], [4, 14, 8, 1, '#5a1a14'], [7, 7, 2, 3, '#ffd36b']]),
  shell: pxIcon([[6, 1, 4, 2, '#e8c23a'], [5, 3, 6, 3, '#e8c23a'], [5, 3, 2, 3, '#fff1b8'], [5, 6, 6, 7, '#c9a03a'], [5, 6, 2, 7, '#e8c23a'], [4, 13, 8, 2, '#8a6a20']]),
  prop: pxIcon([[7, 1, 2, 6, '#9fd8ff'], [7, 9, 2, 6, '#9fd8ff'], [1, 7, 6, 2, '#6fb0d8'], [9, 7, 6, 2, '#6fb0d8'], [6, 6, 4, 4, '#2a3a46'], [7, 7, 2, 2, '#e8f0f4']]),
  mast: pxIcon([[7, 4, 2, 11, '#9fb3c0'], [5, 14, 6, 1, '#6d8494'], [4, 2, 1, 4, '#c9a8ff'], [11, 2, 1, 4, '#c9a8ff'], [2, 1, 1, 6, '#8f6fd0'], [13, 1, 1, 6, '#8f6fd0'], [6, 2, 4, 3, '#e8f0f4']]),
  shield: pxIcon([[2, 1, 12, 2, '#9fb3c0'], [2, 3, 12, 6, '#6d8494'], [3, 9, 10, 3, '#6d8494'], [5, 12, 6, 2, '#6d8494'], [7, 14, 2, 1, '#6d8494'], [7, 3, 2, 9, '#cfe0ea'], [4, 5, 8, 2, '#cfe0ea']]),
};
// domain / sensor pixel icons for the How to Play cards and the counter chart
const DPIX = {
  sea: [[2, 8, 12, 3, '#9fd8ff'], [4, 11, 8, 2, '#9fd8ff'], [6, 5, 4, 3, '#9fd8ff'], [7, 2, 1, 3, '#cfe0ea']],
  sub: [[2, 9, 12, 4, '#7fe8dc'], [6, 5, 2, 4, '#7fe8dc'], [6, 5, 4, 1, '#7fe8dc'], [0, 10, 2, 2, '#7fe8dc']],
  air: [[7, 1, 2, 13, '#ffe27a'], [1, 6, 14, 3, '#ffe27a'], [5, 12, 6, 2, '#ffe27a']],
  shore: [[2, 7, 12, 7, '#c9b47a'], [4, 4, 8, 3, '#a08a6a'], [6, 8, 4, 3, '#3a2c20'], [0, 14, 16, 2, '#6a8a4a']],
  eye: [[2, 6, 12, 4, '#e6eef3'], [4, 5, 8, 6, '#e6eef3'], [6, 6, 4, 4, '#2c4252'], [7, 7, 2, 2, '#05080b']],
  radar: [[3, 3, 10, 2, '#ffd36b'], [2, 5, 2, 4, '#ffd36b'], [12, 5, 2, 4, '#ffd36b'], [7, 6, 2, 8, '#c9962e'], [4, 13, 8, 2, '#c9962e']],
  sonar: [[7, 7, 2, 2, '#7fe8dc'], [4, 4, 1, 8, '#7fe8dc'], [11, 4, 1, 8, '#7fe8dc'], [1, 2, 1, 12, '#4fa89c'], [14, 2, 1, 12, '#4fa89c']],
  lane: [[1, 3, 12, 2, '#4fd0ff'], [1, 7, 12, 2, '#4fd0ff'], [1, 11, 12, 2, '#4fd0ff'], [13, 2, 2, 4, '#4fd0ff'], [13, 6, 2, 4, '#4fd0ff'], [13, 10, 2, 4, '#4fd0ff']],
};
const DICONS = {}; for (const k in DPIX) DICONS[k] = pxIcon(DPIX[k], 'd');
const svgPix = (k, x, y, s) => `<g transform="translate(${x},${y}) scale(${s})">${DPIX[k].map(([a, b, w, h, c]) => `<rect x="${a}" y="${b}" width="${w}" height="${h}" fill="${c}"/>`).join('')}</g>`;
// lanes diagram: your shore, three lanes of arrows, the enemy bunker
const LANE_DIAGRAM = `<svg class="diag" viewBox="0 0 120 64" shape-rendering="crispEdges"><rect x="0" y="0" width="14" height="64" fill="#4f6a3a"/><rect x="106" y="0" width="14" height="64" fill="#4a3c3c"/>${[12, 30, 48].map(y => `<rect x="20" y="${y}" width="72" height="4" fill="#4fd0ff"/><rect x="90" y="${y - 3}" width="4" height="10" fill="#4fd0ff"/><rect x="94" y="${y - 1}" width="4" height="6" fill="#4fd0ff"/>`).join('')}${svgPix('shore', 104, 22, 1.1)}</svg>`;
// counter triangle: what each anti-weapon is super effective against
const COUNTER_TRIANGLE = `<svg class="diag" viewBox="0 0 120 70" shape-rendering="crispEdges">${svgPix('air', 52, 0, 1)}${svgPix('sub', 4, 50, 1)}${svgPix('sea', 100, 50, 1)}<path d="M50 14 L22 48 M70 14 L98 48 M24 58 L96 58" stroke="#ffb02a" stroke-width="2" stroke-dasharray="4 3"/><text x="60" y="44" fill="#ffb02a" font-size="13" text-anchor="middle" font-family="Rivet, sans-serif">x${CRIT}</text></svg>`;
// mission panel tag: the enemy's preset Merit perks (hover lists them)
function enemyMeritTag(i, vet) {
  const r = enemyPerkRanks(i, vet), ids = Object.keys(r); if (!ids.length) return '';
  const spent = ids.reduce((t, id) => t + MERIT.cost.slice(0, r[id]).reduce((a, b) => a + b, 0), 0);
  const list = ids.map(id => { const P = PERKS.find(x => x.id === id); return P.name + ' ' + P.fmt(P.vals[r[id] - 1]); }).join(', ');
  return `<span class="f eperks" title="${esc('Enemy Refit Yard: ' + list)}">${ICONS.medal}Enemy perks <b>${spent}</b></span>`;
}
function perkIcon(P) {
  const [kind, k] = P.icon.split(':');
  if (kind === 'svg') return ICONS[k];
  return `<img class="ico" src="assets/img/${kind === 'bld' ? 'Buildings/' + k + '_c1' : 'UI/' + k}.png" alt="">`;
}
// Merit for a campaign win: the base award, +1 per star, a first-clear bonus and a bonus for each new star
// (Veteran replays have their own stars and add MERIT.vet)
function meritFor(stars, prevStars, vet) {
  const g = { win: MERIT.win, stars, first: prevStars ? 0 : MERIT.first, fresh: Math.max(0, stars - prevStars) * MERIT.newStar, vet: vet ? MERIT.vet : 0 };
  g.total = g.win + g.stars + g.first + g.fresh + g.vet;
  return g;
}
const starKey = (m, vet) => m.id + (vet ? 'v' : '');
const missionBadge = (m, i) => m.enemy.boss ? 'boss' : i === CAMPAIGN.length - 1 ? 'final' : /^TWIST/.test(m.brief) ? 'twist' : m.tutorial ? 'tut' : null;
// Sea chart: an original archipelago between Tidewatch (home, bottom left) and the Obsidian holds (top right).
// Land, islands, grid, compass and route are painted once into an offscreen canvas; nodes are drawn on top per state.
const CHART = { w: 640, h: 600, nodes: [[92, 516], [214, 446], [140, 300], [292, 262], [385, 335], [465, 458], [485, 322], [577, 372], [574, 200], [586, 70]] };
function chartBase() {
  if (CHART.base) return CHART.base;
  const c = document.createElement('canvas'); c.width = CHART.w; c.height = CHART.h;
  const g = c.getContext('2d');
  if (IMG.chart && IMG.chart.naturalWidth) {   // the painted chart (tools/make_boss_art.py) + the route
    g.imageSmoothingEnabled = false; g.drawImage(IMG.chart, 0, 0, CHART.w, CHART.h);
    g.strokeStyle = 'rgba(242,231,201,0.45)'; g.lineWidth = 3; g.setLineDash([10, 9]);
    g.beginPath(); CHART.nodes.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]);
    return (CHART.base = c);
  }
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sea = g.createLinearGradient(0, 0, CHART.w, CHART.h); sea.addColorStop(0, '#16384a'); sea.addColorStop(1, '#0d2533');
  g.fillStyle = sea; g.fillRect(0, 0, CHART.w, CHART.h);
  g.strokeStyle = 'rgba(160,210,230,0.08)'; g.lineWidth = 1;
  for (let x = 0; x <= CHART.w; x += 40) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, CHART.h); g.stroke(); }
  for (let y = 0; y <= CHART.h; y += 40) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(CHART.w, y + 0.5); g.stroke(); }
  // a ragged landmass from anchor points: shallows ring, sand rim, then land
  const land = (pts, fill, rim) => {
    const P = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      for (let k = 0; k < 6; k++) { const u = k / 6; P.push([ax + (bx - ax) * u + (rnd() - 0.5) * 14, ay + (by - ay) * u + (rnd() - 0.5) * 14]); }
    }
    g.save(); g.beginPath(); P.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    g.strokeStyle = 'rgba(120,200,220,0.22)'; g.lineWidth = 16; g.lineJoin = 'round'; g.stroke();
    g.strokeStyle = rim; g.lineWidth = 6; g.stroke(); g.fillStyle = fill; g.fill(); g.restore();
  };
  land([[0, 470], [60, 500], [40, 560], [170, 580], [260, 600], [0, 600]], '#4f6a3a', '#c9b47a');     // Tidewatch coast
  land([[640, 0], [640, 170], [600, 130], [530, 60], [470, 0]], '#4a3c3c', '#a08a6a');                 // Obsidian holds
  for (const [x, y, r] of [[60, 250, 34], [250, 150, 26], [360, 470, 30], [520, 470, 40], [380, 110, 18], [210, 360, 14], [600, 330, 22]]) {
    const pts = [];
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; pts.push([x + Math.cos(a) * r * (0.7 + rnd() * 0.5), y + Math.sin(a) * r * (0.6 + rnd() * 0.4)]); }
    land(pts, '#56703e', '#c9b47a');
  }
  // compass rose
  g.save(); g.translate(560, 540); g.strokeStyle = 'rgba(242,231,201,0.5)'; g.fillStyle = 'rgba(242,231,201,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, -36); g.lineTo(6, 0); g.lineTo(-6, 0); g.closePath(); g.fill(); }
  g.restore();
  // route
  g.strokeStyle = 'rgba(242,231,201,0.35)'; g.lineWidth = 3; g.setLineDash([10, 9]);
  g.beginPath(); CHART.nodes.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]);
  return (CHART.base = c);
}
// Merit still on offer at a mission (best case, 3 stars): normal run, or the Veteran replay once cleared
function meritLeft(m) {
  const S = Save.data, st = S.stars[m.id] || 0, vs = S.stars[m.id + 'v'] || 0;
  const a = meritFor(3, st, false).total - (st ? MERIT.win + 3 : 0);
  const b = st ? meritFor(3, vs, true).total - (vs ? MERIT.win + 3 + MERIT.vet : 0) : 0;
  return Math.max(a, b);
}
function drawChart(cv, sel, vet) {
  const S = Save.data, g = cv.getContext('2d'), N = CHART.nodes;
  g.drawImage(chartBase(), 0, 0);
  g.strokeStyle = '#ffd36b'; g.lineWidth = 4;   // cleared legs of the route in gold
  for (let i = 0; i + 1 < N.length && i < S.progress; i++) { g.beginPath(); g.moveTo(N[i][0], N[i][1]); g.lineTo(N[i + 1][0], N[i + 1][1]); g.stroke(); }
  const icon = k => Game.icon(k);
  CAMPAIGN.forEach((m, i) => {
    const [x, y] = N[i], locked = i > S.progress, st = S.stars[m.id] || 0, vs = S.stars[m.id + 'v'] || 0;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(x + 3, y + 4, 24, 0, Math.PI * 2); g.fill();
    g.fillStyle = locked ? '#26323a' : st ? '#2a2a18' : '#173246'; g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.fill();
    g.lineWidth = i === sel ? 5 : 3; g.strokeStyle = i === sel ? (vet ? '#ff8a5a' : '#ffd36b') : locked ? '#44535e' : st ? '#c9962e' : '#4fd0ff'; g.stroke();
    if (locked) { const ic = icon('lock'); g.drawImage(ic, Math.round(x - ic.width / 2), Math.round(y - ic.height / 2)); return; }
    g.fillStyle = '#f2e7c9'; g.font = '26px Rivet, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x, y + 1);
    const b = missionBadge(m, i);
    if (b && b !== 'tut') { const ic = icon(b === 'twist' ? 'twist' : 'boss'); g.drawImage(ic, Math.round(x + 14), Math.round(y - 32)); }
    const star = icon('star'), off = icon('starOff'), vstar = icon('vstar');
    for (let k = 0; k < 3; k++) g.drawImage(k < st ? star : off, Math.round(x - 26 + k * 18), Math.round(y + 27));
    if (st) for (let k = 0; k < 3; k++) g.drawImage(k < vs ? vstar : off, Math.round(x - 26 + k * 18), Math.round(y + 43));
    const left = meritLeft(m);
    if (left > 0) { const md = icon('medal'); g.drawImage(md, Math.round(x - 50), Math.round(y - 36)); g.fillStyle = '#ffd36b'; g.font = 'bold 16px Relay, sans-serif'; g.textAlign = 'left'; g.fillText('+' + left, x - 50 + md.width + 1, y - 27); }
  });
}


const UI = {
  root: null, current: null, lastMatch: null,

  init() {
    this.root = document.getElementById('ui');
    this.root.addEventListener('pointerover', e => { if (e.target.closest('button:not([disabled])')) SFX.play('hover'); });
    this.root.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) SFX.play('click'); });
    Game.onEnd = r => this.result(r);
    this.title();
  },
  show(html, cls) {
    this.root.innerHTML = `<div class="screen ${cls || ''}">${html}</div>`;
    this.root.style.pointerEvents = 'auto';
    return this.root.firstElementChild;
  },
  hide() { this.root.innerHTML = ''; this.root.style.pointerEvents = 'none'; },
  on(sel, fn, scope) { (scope || this.root).querySelectorAll(sel).forEach(el => el.addEventListener('click', fn)); },

  demo() {
    const designs = defaultFleet();
    Game.start({
      demo: true, lanes: 3, title: '', music: 'menu',
      sides: [0, 1].map(i => ({ human: false, designs, supply: 500, hq: 2600, ai: { diff: 1.2, builds: BUILD_ORDER, maxGuns: 3, maxRigs: 5, missiles: MISSILE_ORDER, missileRate: 1.4 } })),
    });
    Game.onEnd = () => this.demo();
  },
  ensureDemo() { if (!Game.G || !Game.G.cfg.demo) this.demo(); Game.onEnd = (r) => { if (Game.G && Game.G.cfg.demo) this.demo(); else this.result(r); }; },

  /* ---------- title ---------- */
  title() {
    this.screen = 'title'; Online.stop();
    this.ensureDemo(); MUSIC.set('menu');
    const el = this.show(`
      <div class="title-wrap">
        <div class="logo"><span class="logo-main">IRONWAKE</span></div>
        <div class="menu">
          <button data-a="campaign" class="big">Campaign</button>
          <button data-a="online" class="big">Online Battle</button>
          <button data-a="skirmish">Skirmish vs CPU</button>
          <button data-a="yard">Shipwright</button>
          <button data-a="codex">Fleet Codex</button>
          <button data-a="help">How to Play</button>
          <button data-a="options">Options</button>
        </div>
      </div>`, 'title');
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'campaign') this.campaign();
      if (a === 'skirmish') this.skirmish();
      if (a === 'online') this.online();
      if (a === 'yard') this.shipwright('p1', () => this.title());
      if (a === 'help') this.help(() => this.title());
      if (a === 'codex') this.codex(() => this.title());
      if (a === 'options') this.options(() => this.title());
    }, el);
  },

  /* ---------- campaign ---------- */
  campaign(sel, vet) {
    this.ensureDemo(); MUSIC.set('menu');
    const S = Save.data;
    if (sel == null) sel = Math.min(S.progress, CAMPAIGN.length - 1);
    const m = CAMPAIGN[sel], cleared = (S.stars[m.id] || 0) > 0;
    vet = !!vet && cleared;
    const nodes = CAMPAIGN.map((c, i) => {
      const locked = i > S.progress, [x, y] = CHART.nodes[i];
      return `<button class="cnode ${i === sel ? 'sel' : ''} ${i === S.progress && i < CAMPAIGN.length ? 'cur' : ''}" style="left:${x}px;top:${y}px" data-m="${i}" ${locked ? 'disabled' : ''} title="${locked ? 'Locked' : esc((i + 1) + ' · ' + c.name)}"></button>`;
    }).join('');
    // new tech, grouped: ships, parts, engines + hull armor, buildings + missiles, research (long rows fold into "+N more")
    const groups = [['Ships', k => HULLS[k]], ['Parts', k => WEAPONS[k] && k !== 'none'], ['Engines & hull armor', k => ENGINES[k] || ARMORS[k]],
      ['Buildings & missiles', k => BUILDINGS[k] || MISSILES[k]], ['Research', k => RESEARCH[k]]];
    const plain = k => (RESEARCH[k] && RESEARCH[k].name) || (HULLS[k] && HULLS[k].name) || (WEAPONS[k] && WEAPONS[k].name) || (BUILDINGS[k] && BUILDINGS[k].name) || (MISSILES[k] && MISSILES[k].name) || (ENGINES[k] && ENGINES[k].name) || (ARMORS[k] && ARMORS[k].name) || k;
    const unlocks = !m.unlock.length ? '<div class="ugroup"><span class="chip dim">Everything you have unlocked</span></div>' : groups.map(([label, test]) => {
      const ks = m.unlock.filter(k => test(k) && k !== 'none'); if (!ks.length) return '';
      const shown = ks.slice(0, 7), more = ks.length - shown.length;
      return `<div class="ugroup"><span class="ulabel">${label}<b>${ks.length}</b></span><div class="uchips">${shown.map(k => `<span class="chip">${esc(plain(k))}</span>`).join('')}${more > 0 ? `<span class="chip more" title="${esc(ks.slice(7).map(plain).join(', '))}">+${more} more</span>` : ''}</div></div>`;
    }).join('');
    // the enemy you will face: their premade ships, and the boss
    const foes = (m.enemy.designs || []).filter((k, i, a) => ENEMY_DESIGNS[k] && a.indexOf(k) === i).slice(0, 6);
    const bossDef = m.enemy.boss ? BOSSES[m.enemy.boss] : null;
    const foeCards = foes.map((k, i) => `<div class="foe"><canvas width="120" height="60" data-foe="${i}"></canvas><span>${esc(ENEMY_DESIGNS[k].name)}</span></div>`).join('')
      + (bossDef ? `<div class="foe boss"><canvas width="160" height="60" data-boss="1"></canvas><span>${esc(bossDef.name)}</span></div>` : '');
    const best = S.stars[m.id] || 0, bestV = S.stars[m.id + 'v'] || 0;
    const story = esc(m.brief.split(/\n\nNew:/)[0]).replace(/\n/g, '<br>');
    const obj = m.objective === 'survive' ? `Survive ${Math.floor(m.survive / 60)}:${String(m.survive % 60).padStart(2, '0')}` : 'Destroy the enemy Command Bunker';
    const sk = starKey(m, vet), gain = meritFor(3, S.stars[sk] || 0, vet);
    const vetChips = vet ? `<span class="chip vet">CPU ${m.enemy.diff.toFixed(2)} → ${veteranDiff(m.enemy.diff).toFixed(2)}</span><span class="chip vet">Battery +${VETERAN.maxGuns}</span>${m.enemy.boss ? `<span class="chip vet">Boss HP x${VETERAN.bossHp}</span>` : ''}<span class="chip vet">${ICONS.medal}+${MERIT.vet}</span>` : '';
    const el = this.show(`
      <div class="panel campaign">
        <div class="col-left">
          <h1>Campaign</h1>
          <div class="cmap"><canvas width="${CHART.w}" height="${CHART.h}"></canvas>${nodes}</div>
          <div class="row"><button data-a="refit" class="yardbtn">${ICONS.medal}<b>${S.merit}</b> Refit Yard</button><button data-a="back">Back</button><button data-a="reset" class="ghost">Reset progress</button></div>
        </div>
        <div class="col-right brief">
          <div class="mhead"><div><div class="mnum">Mission ${sel + 1}${vet ? ' <span class="vtag">VETERAN</span>' : ''}</div><div class="mtitle">${esc(m.name)}</div></div>
            <div class="beststars" title="Best result">${[0, 1, 2].map(k => `<i class="${k < (vet ? bestV : best) ? 'on' : ''}">★</i>`).join('')}</div></div>
          <div class="facts">${m.tutorial ? '<span class="f tut">Tutorial</span>' : ''}<span class="f obj ${m.objective === 'survive' ? 'surv' : 'dest'}">${obj}</span>${bossDef ? `<span class="f bossf">Boss · ${esc(bossDef.name)}</span>` : ''}<span class="f bunk">Bunker max Lv${m.maxBase || 4}</span>${enemyMeritTag(sel, vet)}</div>
          <p class="btext">${story}</p>
          <div class="foes"><div class="slabel">Enemy fleet</div><div class="foerow">${foeCards}</div></div>
          <div class="unl"><div class="slabel">New tech</div>${unlocks}</div>
          <div class="vetrow"><button data-a="vet" class="opt ${vet ? 'on' : ''}" ${cleared ? '' : 'disabled'} title="${cleared ? 'Veteran replay: its own stars and Merit' : 'Clear the mission to unlock Veteran'}">Veteran <span class="stars">${[0, 1, 2].map(k => `<i class="v ${k < (S.stars[m.id + 'v'] || 0) ? 'on' : ''}">★</i>`).join('')}</span></button>${vetChips}</div>
          <div class="merit-row" title="Merit for winning (up to)">${ICONS.medal}<b>+${gain.total}</b>${S.stars[sk] ? `<span class="chip dim">${'★'.repeat(S.stars[sk])} replay</span>` : `<span class="chip">1st +${MERIT.first}</span>`}</div>
          <div class="row end"><button data-a="yard">Shipwright</button><button data-a="go" class="primary">Launch Mission</button></div>
        </div>
      </div>`);
    const cv = el.querySelector('.cmap canvas');
    if (cv && cv.getContext) drawChart(cv, sel, vet);
    el.querySelectorAll('[data-foe]').forEach(c => {
      const d = sanitizeDesign(ENEMY_DESIGNS[foes[+c.dataset.foe]]), hh = HULLS[d.hull], g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      drawShipModel(g, d, 60, 30, hh.width > 70 ? 0.4 : hh.len > 110 ? 0.4 : 0.46, -Math.PI / 2, 3);
    });
    const bc = el.querySelector('[data-boss]');
    if (bc && bossDef) { const g = bc.getContext('2d'); g.imageSmoothingEnabled = false; drawShipModel(g, { name: bossDef.name, hull: bossDef.hull, tier: bossDef.tier || 1, engine: 'diesel', armor: 'none', w: bossDef.w.slice() }, 80, 30, HULLS[bossDef.hull].domain === 'air' ? 0.5 : 0.62, -Math.PI / 2, 2, null, null, { mounts: bossDef.mounts || null }); }
    this.on('[data-m]', e => this.campaign(+e.currentTarget.dataset.m, vet), el);
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'back') this.title();
      if (a === 'go') this.startMission(sel, vet);
      if (a === 'vet') this.campaign(sel, !vet);
      if (a === 'yard') this.shipwright('campaign', () => this.campaign(sel, vet), sel);
      if (a === 'refit') this.refitYard(() => this.campaign(sel, vet));
      if (a === 'reset') { if (confirm('Reset campaign progress, stars, Merit and Refit Yard perks?')) { S.progress = 0; S.stars = {}; S.merit = 0; S.perks = {}; S.fleets.campaign = starterCampaignFleet(); Save.save(); this.campaign(0); } }
    }, el);
  },

  /* ---------- Refit Yard: spend Merit on permanent campaign perks ---------- */
  refitYard(back) {
    this.ensureDemo();
    const S = Save.data;
    let spent = 0;
    for (const P of PERKS) for (let k = 0; k < Math.min(P.vals.length, S.perks[P.id] | 0); k++) spent += MERIT.cost[k];
    const card = P => {
      const N = P.vals.length, r = Math.min(N, S.perks[P.id] | 0), cost = r < N ? MERIT.cost[r] : 0, can = r < N && S.merit >= cost;
      const now = r ? P.fmt(P.vals[r - 1]) : '—', next = r < N ? P.fmt(P.vals[r]) : null;
      return `<div class="perk ${r ? 'own' : ''} ${r >= N ? 'max' : ''} ${can ? 'can' : ''}" title="${esc(P.tip)}">
        <div class="pico">${perkIcon(P)}</div>
        <div class="pbody"><b>${esc(P.name)}</b><small>${esc(P.tip)}</small>
          <div class="prank">${P.vals.map((_, k) => `<i class="${k < r ? 'on' : ''}"></i>`).join('')}<span class="pnow">${now}</span>${next ? `<span class="pnext">→ ${next}</span>` : ''}</div></div>
        <button class="pbuy" data-p="${P.id}" ${can ? '' : 'disabled'}>${r >= N ? 'MAX' : ICONS.medal + '<b>' + cost + '</b>'}</button></div>`;
    };
    const SECTIONS = [['Economy', ['warchest', 'rig', 'oil', 'salvage']], ['Shore', ['battery', 'sonar', 'radar', 'bunker']], ['Fleet', ['plating', 'build', 'gunnery', 'engines']], ['Command', ['tooling', 'missile', 'research', 'signals']]];
    const listed = new Set(SECTIONS.flatMap(x => x[1]));
    const extra = PERKS.filter(P => !listed.has(P.id)).map(P => P.id);
    if (extra.length) SECTIONS.push(['More', extra]);
    const body = SECTIONS.map(([title, ids]) => `<div class="psec"><div class="slabel">${title}</div><div class="perkgrid">${ids.map(id => PERKS.find(P => P.id === id)).filter(Boolean).map(card).join('')}</div></div>`).join('');
    const earn = [['Win', '+' + MERIT.win], ['Each ★', '+1'], ['First clear', '+' + MERIT.first], ['New best ★', '+' + MERIT.newStar + ' each'], ['Veteran win', '+' + MERIT.vet]]
      .map(([k, v]) => `<span class="earn"><small>${k}</small><b>${v}</b></span>`).join('');
    const el = this.show(`
      <div class="panel ryard">
        <div class="ryhead"><h1>Refit Yard</h1><div class="earnrow">${ICONS.medal}<span class="dim">Earn Merit</span>${earn}</div><span class="merit-bal">${ICONS.medal}<b>${S.merit}</b></span></div>
        <div class="psecs">${body}</div>
        <div class="row end"><span class="dim pnote">Campaign enemies bring their own preset perks (more on Veteran) — check the mission card.</span><button data-a="refund" class="ghost" ${spent ? '' : 'disabled'}>Refund all ${ICONS.medal}${spent}</button><button data-a="back" class="primary">Done</button></div>
      </div>`);
    this.on('[data-p]', e => {
      const id = e.currentTarget.dataset.p, N = (PERKS.find(P => P.id === id) || { vals: [] }).vals.length, r = Math.min(N, S.perks[id] | 0);
      if (r >= N || S.merit < MERIT.cost[r]) return;
      S.merit -= MERIT.cost[r]; S.perks[id] = r + 1; Save.save(); SFX.play('upgrade');
      this.refitYard(back);
    }, el);
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'back') back();
      if (a === 'refund') { S.merit += spent; S.perks = {}; Save.save(); this.refitYard(back); }
    }, el);
  },

  startMission(i, vet) {
    const m = CAMPAIGN[i], S = Save.data;
    vet = !!vet;
    const tech = campaignTech(i);
    // gift premade designs for the mission's new threat (into spare / invalid slots)
    for (const g of m.gift || []) {
      const F = S.fleets.campaign;
      if (F.some(f => f.name === g)) continue;
      const lib = LIBRARY.find(x => x.name === g); if (!lib) continue;
      // replace the look-alike starter boats first, so the gift lands in one of the 4 open slots
      let at = F.findIndex((f, k) => k >= 1 && ['Escort', 'Raider', 'Guardian'].includes(f.name));
      if (at < 0) at = F.findIndex((f, k) => k >= 2 && /^Spare/.test(f.name));
      if (at < 0) at = F.findIndex(f => !designValid(f, tech));
      if (at < 0) at = Math.min(F.length - 1, 3);
      F[at] = sanitizeDesign(lib);
    }
    Save.save();
    // Refit Yard perks: only the player's own starting kit and crews change
    const P = perkValues(S.perks), pre = (m.playerPrebuilt || []).map(x => x.slice());
    for (const [id, kind] of [['rig', 'rig'], ['sonar', 'sonarst'], ['radar', 'radar']]) {
      if (!P[id] || !tech.has(kind)) continue;
      const e = pre.find(x => x[0] === kind); if (e) e[1] = Math.max(e[1], P[id]); else pre.push([kind, P[id]]);
    }
    for (const e of pre) if (PERK_PADS[e[0]] != null && !Array.isArray(PERK_PADS[e[0]])) e[2] = PERK_PADS[e[0]];   // radar / sonar: right in front of the bunker
    if (P.battery && tech.has('gun')) for (let k = 0; k < P.battery; k++) pre.push(['gun', 1, PERK_PADS.gun[k]]);
    const enemyDesigns = m.enemy.designs.map(k => ENEMY_DESIGNS[k]).slice(0, 6);
    const EP = perkValues(enemyPerkRanks(i, vet));   // the enemy's own preset Refit Yard perks
    const cfg = {
      mode: 'campaign', mission: i, veteran: vet, bossHpMul: vet && m.enemy.boss ? VETERAN.bossHp : 1, title: 'MISSION ' + (i + 1) + ' · ' + m.name.toUpperCase() + (vet ? ' · VETERAN' : ''), lanes: m.lanes,
      objective: m.objective, survive: m.survive, bossEvery: m.enemy.bossEvery, bossFirst: m.enemy.bossFirst, boss: m.enemy.boss, tips: m.tips, tutorial: !!m.tutorial, music: 'battle',
      sides: [
        { human: true, name: 'Tidewatch', designs: S.fleets.campaign, tech: [...tech], supply: m.player.supply + P.warchest, baseLvl: 1, maxBase: m.maxBase || 4, hq: Math.round(HQ.hp * (1 + P.bunker)), prebuilt: pre, perks: P },
        { human: false, name: i === CAMPAIGN.length - 1 ? 'Admiral Vorne' : 'Obsidian Armada', designs: enemyDesigns, tech: ALL_TECH, supply: m.player.supply + EP.warchest, hq: Math.round((m.enemy.hq || HQ.hp) * (1 + EP.bunker)), baseLvl: 1, maxBase: m.enemy.maxBase, prebuilt: m.enemy.prebuilt, perks: EP,
          ai: { diff: vet ? veteranDiff(m.enemy.diff) : m.enemy.diff, builds: m.enemy.builds, maxGuns: m.enemy.maxGuns + (vet ? VETERAN.maxGuns : 0), maxRigs: m.enemy.maxRigs, missiles: m.enemy.missiles || [], missileRate: m.enemy.missileRate || 1, calm: (m.enemy.calm != null ? m.enemy.calm : 30) * (vet ? VETERAN.calm : 1), slow: vet ? null : m.enemy.slow } },
      ],
    };
    this.launch(cfg);
  },

  launch(cfg) {
    if (cfg.mode !== 'online') Online.stop();
    this.screen = 'game';
    this.lastMatch = cfg;
    this.hide();
    Game.onEnd = r => this.result(r);
    HUD.popup = null;
    Game.start(cfg);
  },

  /* ---------- skirmish ---------- */
  skirmish() {
    this.ensureDemo(); MUSIC.set('menu');
    const k = Save.data.skirmish, M = skirmishMods();
    const opt = (key, val, label) => `<button class="opt ${k[key] === val ? 'on' : ''}" data-k="${key}" data-v='${JSON.stringify(val)}'>${label}</button>`;
    const active = modCount(M);
    const el = this.show(`
      <div class="panel skirm">
        <h1>Skirmish</h1>
        <div class="srow"><label>CPU skill</label>${opt('diff', 0.6, 'Easy')}${opt('diff', 0.95, 'Normal')}${opt('diff', 1.2, 'Hard')}${opt('diff', 1.45, 'Brutal')}${opt('diff', 1.8, 'Admiral')}</div>
        ${valueRows(k, true)}
        <div class="srow"><label>Modifiers</label><button class="opt ${active ? 'on' : ''}" data-a="mods">${active ? active + ' active' : 'None'}</button></div>
        <div class="row end">
          <button data-a="back">Back</button>
          <button data-a="f1">Edit my fleet</button>
          <button data-a="f2">Edit CPU fleet</button>
          <button data-a="go" class="primary">Start Battle</button>
        </div>
      </div>`);
    this.on('[data-k]', e => { const b = e.currentTarget; k[b.dataset.k] = JSON.parse(b.dataset.v); Save.save(); this.skirmish(); }, el);
    valueRowHandlers(el, k, () => this.skirmish());
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'back') this.title();
      if (a === 'mods') this.modifiers(() => this.skirmish());
      if (a === 'f1') this.shipwright('p1', () => this.skirmish());
      if (a === 'f2') this.shipwright('p2', () => this.skirmish());
      if (a === 'go') this.startSkirmish();
    }, el);
  },
  // Modifiers: boost or nerf either side, ban parts or missiles for either side (skirmish vs CPU)
  modifiers(back, o) {
    o = o || {}; const key = o.key || 'mods', ro = !!o.readOnly, src = o.src !== undefined ? o.src : Save.data.skirmish[key];
    const M = skirmishMods(src), S2 = [['me', (o.labels || ['You', 'CPU'])[0]], ['foe', (o.labels || ['You', 'CPU'])[1]]];
    const num = (sk, key, label, unit, min, max) => `<div class="mrow"><span>${label}</span>${S2.map(([s]) => `<input class="numin ${M[s][key] !== MOD_DEFAULT[key] ? 'on' : ''}" type="number" data-mn="${s}.${key}" min="${min}" max="${max}" value="${M[s][key] == null ? '' : M[s][key]}" placeholder="${key === 'hq' ? 'default' : ''}" ${ro ? 'disabled' : ''}>`).join('')}<small class="dim">${unit}</small></div>`;
    const tog = (key, label) => `<div class="mrow"><span>${label}</span>${S2.map(([s]) => `<button class="opt ${M[s][key] ? 'on' : ''}" data-mt="${s}.${key}" ${ro ? 'disabled' : ''}>${M[s][key] ? 'On' : 'Off'}</button>`).join('')}<small></small></div>`;
    const banGroups = PICK_ROWS.map(([role, name]) => [name, Object.keys(WEAPONS).filter(k => k !== 'none' && weaponRole(k) === role).map(k => [k, WEAPONS[k].name])])
      .concat([['Missiles', MISSILE_ORDER.map(k => [k, MISSILES[k].name])]]);
    const banRow = ([k, name]) => `<div class="brow"><span>${esc(name)}</span>${S2.map(([s, lab]) => `<button class="bban ${M.ban[s].includes(k) ? 'on' : ''}" data-ban="${s}.${k}" title="Ban for ${lab}" ${ro ? 'disabled' : ''}>${lab}</button>`).join('')}</div>`;
    const el = this.show(`<div class="panel mods"><h1>Modifiers</h1>
      <div class="mtop"><div class="mrow mhdr"><span></span><b class="p1">${S2[0][1]}</b><b class="p2">${S2[1][1]}</b><small></small></div>
        ${num('', 'inc', 'Income', '%', 0, 1000)}${num('', 'hp', 'Unit hull', '%', 1, 1000)}${num('', 'dmg', 'Unit damage', '%', 0, 1000)}${num('', 'hq', 'Bunker hull', 'HP', 1, 99999)}${tog('missiles', 'Missiles')}</div>
      <h3>Banned parts ${ro ? '<small class="dim">set by the host</small>' : '<small class="dim">click to ban for that side</small>'}</h3>
      <div class="bans">${banGroups.map(([g, ks]) => `<div class="bgroup"><h4>${g}</h4>${ks.map(banRow).join('')}</div>`).join('')}</div>
      <div class="row end">${ro ? '' : '<button data-a="reset">Reset all</button>'}<button data-a="back" class="primary">Done</button></div></div>`);
    const again = () => this.modifiers(back, o);
    const save = () => { Save.data.skirmish[key] = M; Save.save(); if (o.onChange) o.onChange(); };
    el.querySelectorAll('[data-mn]').forEach(inp => inp.addEventListener('change', () => {
      const [s, key] = inp.dataset.mn.split('.'), v = inp.value === '' ? null : Math.max(+inp.min, Math.min(+inp.max, Math.round(+inp.value)));
      M[s][key] = v == null || !isFinite(v) ? MOD_DEFAULT[key] : v; save(); again();
    }));
    this.on('[data-mt]', e => { const [s, key] = e.currentTarget.dataset.mt.split('.'); M[s][key] = !M[s][key]; save(); again(); }, el);
    this.on('[data-ban]', e => { const [s, k] = e.currentTarget.dataset.ban.split('.'), L = M.ban[s], i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else L.push(k); save(); again(); }, el);
    this.on('[data-a]', e => { if (e.currentTarget.dataset.a === 'reset') { Save.data.skirmish[key] = null; Save.save(); if (o.onChange) o.onChange(); again(); return; } back(); }, el);
  },
  startSkirmish() { this.launch(this.skirmishCfg(false, false)); },
  // Missile playtest: you at Bunker 4 with two Lv3 silos (one stocked), lots of supply and your artillery aimed mid-sea;
  // the CPU at Bunker 3 with two silos and its own missiles, so its strikes test your CIWS / Interceptors
  missileSandbox() {
    this.startSkirmish();
    const G = Game.G, me = G.sides[0], foe = G.sides[1];
    const silos = (s, pads, lvl) => pads.map(p => { if (s.pads[p].b) Game.removeBuilding(s.pads[p].b); const b = Game.placeBuilding(s, p, 'silo', true); b.lvl = lvl; return Game.siloStock(b); });
    me.baseLvl = 4; me.hq.lvl = 4; me.supply = 4000;
    const mine = silos(me, [10, 11], 3);
    mine[0].store.push('harpoon', 'skyhunter', 'asroc', 'interceptor'); mine[1].store.push('cluster', 'skyburst', 'depthstorm', 'hammer');
    me.hq.aim = { x: W * 0.6, y: (FIELD_TOP + FIELD_BOT) / 2 };
    foe.baseLvl = 3; foe.hq.lvl = 3; foe.supply = 2500;
    const theirs = silos(foe, [10, 11], 2); theirs[0].store.push('harpoon', 'cluster', 'interceptor');
    if (foe.ai) { foe.ai.missileT = 20; foe.ai.p.missiles = MISSILE_ORDER.slice(); foe.ai.p.missileRate = 1.5; }
    Game.toast(me, 'Missile sandbox: silos stocked, artillery aimed mid-sea — try − / +, MAX, VOLLEY, the Interceptor switch');
  },
  // Quick Battle: Classic rules, the Classic fleet on both sides, day, short bunker
  startQuick() { this.launch(this.skirmishCfg(true, true)); },
  skirmishCfg(classic, quick) {
    const k = Save.data.skirmish, F = Save.data.fleets;
    const rules = classic ? { tech: CLASSIC.tech, maxBase: CLASSIC.maxBase } : {};
    const supply = quick ? CLASSIC.supply : k.supply, hq = quick ? CLASSIC.hq : classic ? Math.round(k.hq * CLASSIC.hq / 3200) : k.hq;
    // skirmish modifiers (not Quick Battle)
    const M = quick ? { me: MOD_DEFAULT, foe: MOD_DEFAULT, ban: { me: [], foe: [] } } : skirmishMods();
    const mod = (s, base) => modSide(M, s, base, classic ? CLASSIC.tech : ALL_TECH);
    return {
      mode: 'skirmish', quick, rules: classic ? 'classic' : 'full', fog: classic ? false : undefined, incomeMul: classic ? CLASSIC.incomeMul : undefined,
      title: quick ? 'QUICK BATTLE · VS CPU' : 'SKIRMISH · VS CPU' + (classic ? ' · CLASSIC' : ''), lanes: classic ? CLASSIC.lanes : LANES, music: 'battle',
      sides: [
        Object.assign({ human: true, name: 'Tidewatch', designs: classic ? classicFleet(quick ? null : F.p1) : F.p1, supply, hq }, rules, mod('me', hq)),
        Object.assign({ human: false, name: 'CPU Armada', designs: classic ? classicFleet(quick ? null : F.p2) : F.p2, supply, hq,
          ai: { diff: k.diff, builds: BUILD_ORDER, maxGuns: 4, maxRigs: 6, missiles: MISSILE_ORDER, missileRate: 0.7 + k.diff * 0.4 } }, rules, mod('foe', hq)),
      ],
    };
  },

  /* ---------- in-match refit ---------- */
  refitOpen: false,
  refitPanel(sideIdx, slot) {
    const G = Game.G; if (!G || G.over || !Game.isLocal(sideIdx)) return;
    const side = G.sides[sideIdx];
    if (slot >= Game.slotCount(side)) return;
    let d = sanitizeDesign(side.crew[Game.localCrew].designs[slot] || { hull: 'corvette', w: ['lmg'] });
    let saving = false, tab = 'pre';   // opens on the premade list; 'build' is the full designer
    this.refitOpen = true;
    const tech = side.tech;
    const render = () => {
      const h = HULLS[d.hull], st = designStats(d), valid = designValid(d, tech);
      // design list: your saved designs (10), the Tier 1-4 premades (10 each), your saved designs (10 more)
      const lib = [], saved = Save.data.library;
      const card = (f, si) => {
        const i = lib.push({ d: f ? sanitizeDesign(f) : null, si }) - 1;
        if (!f) return `<button class="rlib empty ${saving ? 'target' : ''}" data-lib="${i}" ${saving ? '' : 'disabled'}><span>${saving ? 'Save here' : 'Empty'}</span></button>`;
        const sf = lib[i].d, st2 = designStats(sf), ok = designValid(sf, tech) && st2.baseReq <= side.baseLvl;
        return `<button class="rlib ${ok ? '' : 'bad'} ${saving && si >= 0 ? 'target' : ''}" data-lib="${i}" ${saving && si < 0 ? 'disabled' : ''}><canvas width="96" height="44" data-lp="${i}"></canvas><span>${esc(sf.name)}</span><small>${st2.cost} · B${st2.baseReq}</small></button>`;
      };
      const secs = libSections();
      const libHtml = LIBRARY_ROLES.map(r => `<div class="rolehead">${r}</div>`).join('') + secs.map((sec, k) => libRowHead(sec, 'rlhead')
        + (sec.user ? saved.slice(sec.from, sec.from + 10).map((f, j) => card(f, sec.from + j)).join('') : sec.designs.map(f => card(f, -1)).join(''))
        + (k === secs.length - 1 ? libAddRow('rlhead') : '')).join('') + (secs.length ? '' : libAddRow('rlhead'));
      const hulls = hullPicker(d.hull, tech, 'rhull', side.baseLvl);
      const mounts = '<div class="mountbtns">' + designMounts(d).map((m, i) => mountButton(m, i, d.w[i])).join('') + '</div>';
      const blind = st.blind;
      const el = this.show(`
        <div class="panel refit">
          <div class="rhead"><h2>Refit slot ${slot + 1}</h2><span class="dim">Instant — ${REFIT_COST} supply</span>
            <span class="rtabs"><button class="opt ${tab === 'pre' ? 'on' : ''}" data-tab="pre">Premades</button><button class="opt ${tab === 'build' ? 'on' : ''}" data-tab="build">Build a design</button></span></div>
          <div class="rbody ${tab === 'pre' ? 'pre' : ''}">
            ${tab === 'pre' ? `<div class="rlibs big">${libHtml}</div>` : ''}
            <div class="rmid" ${tab === 'pre' ? 'hidden' : ''}>
              <label class="lbl">Body</label>${hulls}<div class="tiers">${tierButtons(d, 'rtier', Math.min(3, side.maxBase || 3))}</div>
              <div class="rparts"><select data-eng>${Object.keys(ENGINES).filter(k => tech.has(k)).map(k => `<option value="${k}" ${d.engine === k ? 'selected' : ''} ${tech.has(k) ? '' : 'disabled'}>${ENGINES[k].name}${ENGINES[k].cost ? ' (+' + ENGINES[k].cost + ')' : ''}</option>`).join('')}</select>
              <select data-sen>${Object.keys(ARMORS).filter(k => tech.has(k)).map(k => `<option value="${k}" ${d.armor === k ? 'selected' : ''}>${ARMORS[k].name}${ARMORS[k].pct ? ' (+' + Math.round(ARMORS[k].pct * 100) + '% hull)' : ''}</option>`).join('')}</select></div>
              <label class="lbl">Weapons</label>${mounts}
              <div class="rname"><label class="lbl">Name</label><input id="rname" maxlength="14" value="${esc(d.name)}"></div>
            </div>
            <div class="rright">
              <canvas id="rprev" width="300" height="150"></canvas>
              ${powerBars(d)}
              <div class="rstats">Cost <b>${st.cost}</b> · Hull <b>${st.hp}</b> · Speed <b>${st.speed}</b> · Sight <b>${st.vision}</b> · Bunker <b>${st.baseReq}</b>${st.baseReq > side.baseLvl ? ' <span class="warn">(you have ' + side.baseLvl + ')</span>' : ''}<br>
                Ships <b>${st.vs.sea || '—'}</b> · Subs <b>${st.vs.sub || '—'}</b> · Air <b>${st.vs.air || '—'}</b> · Shore <b>${st.vs.shore || '—'}</b></div>
              ${blind.length ? `<p class="blind">Can't hurt: ${blind.map(k => DOMAINS[k]).join(', ')}</p>` : ''}
              ${valid ? '' : st.speed <= 0 ? '<p class="warn">Ship requires a stronger engine.</p>' : '<p class="warn">Uses parts you have not unlocked.</p>'}
            </div>
          </div>
          <div class="row end"><button data-a="save" class="${saving ? 'sel' : ''}">${saving ? 'Pick a slot to save “' + esc(d.name) + '”' : 'Save to a slot…'}</button><button data-a="cancel">Cancel (Esc)</button><button data-a="ok" class="primary" ${valid ? '' : 'disabled'}>Refit now — ${REFIT_COST} supply</button></div>
        </div>`, 'refit-wrap');
      paintHullIcons(el); libRowHandlers(el, render);
      el.querySelectorAll('[data-lp]').forEach(c => {
        const f = lib[+c.dataset.lp].d, hh = HULLS[f.hull], cx = c.getContext('2d'); cx.imageSmoothingEnabled = false;
        drawShipModel(cx, f, 48, 22, hh.width > 70 ? 0.32 : hh.len > 110 ? 0.32 : 0.36, -Math.PI / 2, TEAM[sideIdx].hullColor);
      });
      const pv = el.querySelector('#rprev').getContext('2d'); pv.imageSmoothingEnabled = false;
      pv.fillStyle = '#1d5577'; pv.fillRect(0, 0, 300, 150);
      drawShipModel(pv, d, 150, 75, h.width > 100 ? 0.95 : h.len > 110 ? 1.0 : 1.1, -Math.PI / 2, TEAM[sideIdx].hullColor, null, null, { shadow: true, t: 1, alpha: h.domain === 'sub' ? 0.8 : 1 });
      this.on('[data-lib]', e => {
        const it = lib[+e.currentTarget.dataset.lib];
        if (saving) { if (it.si >= 0) { saved[it.si] = sanitizeDesign(d); Save.save(); saving = false; render(); } return; }
        if (it.d) { d = sanitizeDesign(it.d); render(); }
      }, el);
      this.on('[data-hull]', e => {
        d = refitDesign(d, e.currentTarget.dataset.hull, Math.min(d.tier, side.baseLvl, 3) || 1, tech); render();
      }, el);
      this.on('[data-tab]', e => { tab = e.currentTarget.dataset.tab; render(); }, el);
      this.on('[data-rtier]', e => { d = refitDesign(d, d.hull, +e.currentTarget.dataset.rtier, tech); render(); }, el);
      el.querySelectorAll('[data-mount]').forEach(b => b.addEventListener('click', e => {
        const i = +e.currentTarget.dataset.mount;
        openWeaponPicker(el, designMounts(d)[i].t, d.w[i] || 'none', tech, k => { d.w[i] = k; render(); }, d.hull);
      }));
      el.querySelector('[data-eng]').addEventListener('change', e => { d.engine = e.target.value; render(); });
      el.querySelector('[data-sen]').addEventListener('change', e => { d.armor = e.target.value; render(); });
      el.querySelector('#rname').addEventListener('input', e => { d.name = e.target.value.slice(0, 14) || 'Unnamed'; });
      this.on('[data-a]', e => {
        if (e.currentTarget.dataset.a === 'save') { saving = !saving; render(); return; }
        if (e.currentTarget.dataset.a === 'ok') Game.cmd(sideIdx, 'refit', { slot, design: d });
        this.closeRefit();
      }, el);
    };
    render();
  },
  // full card for one of the enemy's designs (right-click it in the enemy panel)
  enemyDesign(sideIdx, k) {
    const G = Game.G; if (!G || G.over) return;
    const side = G.sides[sideIdx], d = side.designs[k]; if (!d) return;
    const st = designStats(d), h = HULLS[d.hull];
    const mark = m => m ? (m > 1 ? '<b class="hm star">★</b>' : '<b class="hm yes">✓</b>') : '<b class="hm no">✗</b>';
    const parts = d.w.map((wk, i) => ({ wk, w: WEAPONS[wk] || WEAPONS.none, t: designMounts(d)[i].t })).filter(p => p.wk !== 'none');
    const rows = parts.map(({ w, t }) => `<tr><td><span class="mt ${t}">${SLOT_NAMES[t]}</span> ${esc(w.name)}</td><td>${w.dmg ? Math.round(w.dmg * (w.barrels || 1) * (w.salvo || 1) / w.reload) + '/s' : ''}</td><td>${w.range || ''}</td>${DOMAIN_KEYS.map(dk => `<td>${w.dmg ? mark(hitMul(w, dk)) : ''}</td>`).join('')}</tr>`).join('');
    this.refitOpen = true;
    const el = this.show(`<div class="panel refit edesign">
      <div class="rhead"><h2>${esc(d.name)}</h2><span class="dim">${esc(side.name || 'Enemy')} design · ${h.name}${h.super ? '' : ' ' + TIER_NAMES[st.tier - 1]} · Bunker ${st.baseReq}</span></div>
      <div class="rbody">
        <div class="rmid">
          <table class="cx-table"><tr><th>Part</th><th>DPS</th><th>Range</th><th>Ships</th><th>Subs</th><th>Air</th><th>Base</th></tr>${rows || '<tr><td colspan="7">Unarmed</td></tr>'}</table>
          <p class="dim">${this.edLines(d).join('<br>')}</p>
        </div>
        <div class="rright"><canvas id="eprev" width="300" height="150"></canvas>${powerBars(d)}
          <div class="rstats">Cost <b>${st.cost}</b> · Hull <b>${st.hp}</b> · Speed <b>${st.speed}</b> · Sight <b>${st.vision}</b>${st.armor ? ' · Armor <b>-' + st.armor + '/hit</b>' : ''}<br>
          Ships <b>${st.vs.sea || '—'}</b> · Subs <b>${st.vs.sub || '—'}</b> · Air <b>${st.vs.air || '—'}</b> · Base <b>${st.vs.shore || '—'}</b></div></div>
      </div>
      <div class="row end"><button data-a="close" class="primary">Close (Esc)</button></div></div>`, 'refit-wrap');
    const pv = el.querySelector('#eprev').getContext('2d'); pv.imageSmoothingEnabled = false;
    pv.fillStyle = '#1d5577'; pv.fillRect(0, 0, 300, 150);
    drawShipModel(pv, d, 150, 75, h.width > 100 ? 0.95 : h.len > 110 ? 1.0 : 1.1, -Math.PI / 2, TEAM[sideIdx].hullColor, null, null, { shadow: true, t: 1 });
    this.on('[data-a]', () => this.closeRefit(), el);
  },
  edLines(d) {
    const st = designStats(d);
    return [(ENGINES[d.engine] || ENGINES.diesel).name + ' · ' + (ARMORS[d.armor] || ARMORS.none).name,
      st.radar ? 'Radar: sees aircraft to full sight' : '', st.sonar ? 'Sonar: sees subs to full sight' : '', st.stealth ? 'Radar-stealth' : '',
      st.jam ? 'Jammer: hides nearby ships and aircraft from radar' : '', st.flares ? st.flares + ' flare' + (st.flares > 1 ? 's' : '') : '',
      st.heal ? 'Repairs ' + st.heal + '/s' : '', st.raid ? 'Raider: earns supply from base hits' : ''].filter(Boolean);
  },
  closeRefit() { this.refitOpen = false; clearInterval(this.resTimer); this.resTimer = null; this.hide(); if (Game.G && !Game.net && !Game.G.over && this.root.dataset) Game.paused = false; },
  researchPanel(sideIdx) {
    const G = Game.G; if (!G || G.over || !Game.isLocal(sideIdx)) return;
    const side = G.sides[sideIdx];
    this.refitOpen = true;
    const render = () => {
      if (!Game.G || Game.G.over) return this.closeRefit();
      const rate = Game.labRate(side), cur = side.research.cur;
      const items = RESEARCH_ORDER.map(k => {
        const R2 = RESEARCH[k], done = side.research.done[k], avail = side.tech.has(k), active = cur && cur.id === k;
        const can = avail && !done && !cur && rate > 0 && side.supply >= R2.cost;
        const state = done ? '<b class="ok">DONE</b>' : active ? `<b class="act">${Math.ceil((cur.total - cur.t) / Math.max(rate, 0.01))}s</b>` : !avail ? '<span class="dim">locked</span>' : `<span class="gold">${R2.cost}</span> · ${Math.ceil(R2.time / Math.max(rate, 1))}s`;
        return `<button class="resitem ${done ? 'done' : ''} ${active ? 'active' : ''}" data-res="${k}" ${can ? '' : 'disabled'}><b>${R2.name}</b><small>${R2.desc}</small><span class="rstate">${state}</span>${active ? `<i style="width:${Math.round(100 * cur.t / cur.total)}%"></i>` : ''}</button>`;
      }).join('');
      const el = this.show(`<div class="panel research"><div class="rhead"><h2>Research</h2><span class="dim">${rate ? 'Labs: ' + rate + 'x speed' : 'Build a Research Lab (K) to research'} · supply <b class="gold">${Math.floor(side.supply)}</b></span></div>
        <div class="resgrid">${items}</div><div class="row end"><button data-a="close" class="primary">Close (Esc)</button></div></div>`, 'refit-wrap');
      this.on('[data-res]', e => { Game.cmd(sideIdx, 'research', e.currentTarget.dataset.res); render(); }, el);
      this.on('[data-a]', () => this.closeRefit(), el);
    };
    render();
    clearInterval(this.resTimer); this.resTimer = setInterval(() => { if (this.refitOpen && this.root.querySelector('.research')) render(); else { clearInterval(this.resTimer); this.resTimer = null; } }, 500);
  },

  /* ---------- online ---------- */
  ol: { opp: null, settings: null, err: '', joinCode: '' },
  online() {
    this.ensureDemo(); MUSIC.set('menu');
    Online.stop();
    if (!this.olInit) {
      this.olInit = true;
      Net.onStatus = (st, d) => {
        if (st === 'error') this.ol.err = d || 'Connection failed.';
        if (st === 'connected') { this.ol.err = ''; this.sendHello(); if (Net.role === 'host') this.sendSettings(); }
        if (st === 'waiting' || st === 'idle') this.ol.opp = null;
        if (this.screen === 'online') this.online();
      };
      Net.onMessage = m => Online.lobbyMsg(m);
      Net.onPeerLeft = () => this.peerLeft();
    }
    this.screen = 'online';
    const k = Save.data.skirmish, st = Net.state || 'idle', host = Net.role === 'host', ol = this.ol;
    const settings = host || !ol.settings ? k : ol.settings;
    const opt = (key, val, label) => `<button class="opt ${settings[key] === val ? 'on' : ''}" data-k="${key}" data-v='${JSON.stringify(val)}' ${host ? '' : 'disabled'}>${label}</button>`;
    let body;
    if (!Net.role || st === 'idle' || (st === 'error' && !Net.connected)) {
      body = `
        <p class="lead">Play against a friend over the internet. One of you hosts and shares the 6-digit room code; the other joins with it. Each player brings the fleet saved in the Shipwright.</p>
        ${ol.err ? `<p class="warn">${esc(ol.err)}</p>` : ''}
        <div class="online-choices">
          <div class="ochoice"><h3>Host a room</h3><p class="dim">You'll get a code to send to your opponent. You command the left shore.</p><button data-a="host" class="primary">Create room</button></div>
          <div class="ochoice"><h3>Join a room</h3><p class="dim">Enter the code your friend gave you. You'll command the right shore.</p>
            <div class="joinrow"><input id="code" maxlength="6" inputmode="numeric" placeholder="000000" value="${esc(ol.joinCode)}"><button data-a="join" class="primary">Join</button></div></div>
        </div>`;
    } else if (!Net.connected) {
      body = host && Net.room
        ? `<div class="roomcode"><span class="dim">ROOM CODE</span><b>${esc(Net.room)}</b><span class="dim">Send this code to your opponent. Waiting for them to join…</span></div>`
        : `<div class="roomcode"><span class="dim">${st === 'pairing' ? 'Connecting to the other player…' : 'Contacting the room server…'}</span></div>`;
      if (ol.err) body += `<p class="warn">${esc(ol.err)}</p>`;
    } else {
      body = `
        <div class="connected"><span class="dot"></span> Connected · Room ${esc(Net.room)} · You are <b class="${host ? 'p1' : 'p2'}">${host ? 'HOST' : 'GUEST'}</b>${Online.rtt != null ? ` · ${Online.rtt} ms` : ''}</div>
        <div class="srow"><label>Mode</label>${opt('olMode', 'versus', '1v1 Versus')}${opt('olMode', 'coop', 'Co-op vs CPU')}</div>
        <p class="dim modehint">${settings.olMode === 'coop' ? 'You share one base, its supply, buildings and factories. Each player launches from their own 10 design slots. Win together by sinking the CPU bunker.' : 'Host commands the left shore, guest the right. Sink the other bunker to win.'}</p>
        ${settings.olMode === 'coop' ? `<div class="srow"><label>CPU skill</label>${opt('coopDiff', 0.9, 'Normal')}${opt('coopDiff', 1.2, 'Hard')}${opt('coopDiff', 1.45, 'Brutal')}</div>` : ''}
        <div class="dim" style="margin:8px 0 14px">${ol.opp ? (settings.olMode === 'coop' ? 'Ally' : 'Opponent') + ' fleet: ' + ol.opp.fleet.map(d => esc(d.name)).join(', ') : 'Waiting for the other player&rsquo;s fleet…'}</div>
        ${valueRows(settings, host)}
        <div class="srow"><label>Modifiers</label><button class="opt ${modCount(skirmishMods(settings.olMods)) ? 'on' : ''}" data-a="mods">${modCount(skirmishMods(settings.olMods)) ? modCount(skirmishMods(settings.olMods)) + ' active' : 'None'}</button></div>
        ${host ? '' : '<p class="dim">The host picks the battle settings and starts the match.</p>'}`;
    }
    const el = this.show(`
      <div class="panel skirm online">
        <h1>Online Battle</h1>
        ${body}
        <div class="row end">
          <button data-a="leave">${Net.role ? 'Leave room' : 'Back'}</button>
          <button data-a="fleet">Edit my fleet</button>
          ${Net.connected && host ? `<button data-a="start" class="primary" ${ol.opp ? '' : 'disabled'}>Start Battle</button>` : ''}
        </div>
      </div>`);
    const codeIn = el.querySelector('#code');
    if (codeIn) {
      codeIn.addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); ol.joinCode = e.target.value; });
      codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('[data-a="join"]').click(); });
      setTimeout(() => codeIn.focus(), 30);
    }
    this.on('[data-k]', e => { const b = e.currentTarget; k[b.dataset.k] = JSON.parse(b.dataset.v); Save.save(); this.sendSettings(); this.online(); }, el);
    if (host) valueRowHandlers(el, k, () => { this.sendSettings(); this.online(); });
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'host') { ol.err = ''; Net.host(); }
      if (a === 'join') {
        if (!/^\d{6}$/.test(ol.joinCode)) { ol.err = 'Enter the 6-digit room code.'; this.online(); return; }
        ol.err = ''; Net.join(ol.joinCode);
      }
      if (a === 'leave') { Net.close(true); ol.opp = null; ol.settings = null; ol.err = ''; this.title(); }
      if (a === 'fleet') { this.screen = 'yard'; this.shipwright('p1', () => { this.sendHello(); this.online(); }); }
      if (a === 'start') this.startOnline();
      if (a === 'mods') {   // per player: Host / Guest in versus, Players / CPU in co-op; only the host edits
        const coop = settings.olMode === 'coop';
        this.screen = 'mods';
        this.modifiers(() => this.online(), { key: 'olMods', src: host ? undefined : (settings.olMods || null), readOnly: !host, labels: coop ? ['Players', 'CPU'] : ['Host', 'Guest'], onChange: () => this.sendSettings() });
      }
    }, el);
  },
  sendHello() { Net.send({ t: 'hello', fleet: Save.data.fleets.p1 }); },
  sendSettings() { if (Net.role === 'host') Net.send({ t: 'settings', s: Save.data.skirmish }); },
  onlineMsg(m) {
    const ol = this.ol;
    if (m.t === 'hello' && Array.isArray(m.fleet)) { ol.opp = { fleet: m.fleet.slice(0, FLEET_SLOTS).map(sanitizeDesign) }; if (this.screen === 'online') this.online(); }
    if (m.t === 'settings' && Net.role === 'join') { ol.settings = m.s; if (this.screen === 'online') this.online(); }
    if (m.t === 'start' && Net.role === 'join') { Online.startGuest(m.cfg); }
  },
  startOnline() {
    const k = Save.data.skirmish, ol = this.ol;
    if (!ol.opp) return;
    const M = skirmishMods(k.olMods), mod = s => modSide(M, s, k.hq, ALL_TECH);
    if (k.olMode === 'coop') {
      // both players share side 0; the CPU gets a bigger economy and bunker to make up for two commanders
      const d = k.coopDiff || 1.2;
      Online.startHost({
        mode: 'online', coop: true, title: 'CO-OP · ROOM ' + Net.room, lanes: LANES, music: 'battle', local: [0],
        sides: [
          Object.assign({ human: true, name: 'Tidewatch', designs: Save.data.fleets.p1, coopDesigns: ol.opp.fleet, supply: k.supply, hq: k.hq }, mod('me')),
          Object.assign({ human: false, name: 'CPU Armada', designs: Save.data.fleets.p2, supply: k.supply, hq: k.hq,
            ai: { diff: d + 0.25, builds: BUILD_ORDER, maxGuns: 5, maxRigs: 6, missiles: MISSILE_ORDER, missileRate: 0.9 + d * 0.4 } }, mod('foe')),
        ],
      });
      return;
    }
    Online.startHost({
      mode: 'online', title: 'ONLINE · ROOM ' + Net.room, lanes: LANES, music: 'battle', local: [0],
      sides: [
        Object.assign({ human: true, name: 'Tidewatch', designs: Save.data.fleets.p1, supply: k.supply, hq: k.hq }, mod('me')),
        Object.assign({ human: true, name: 'Armada', designs: ol.opp.fleet, supply: k.supply, hq: k.hq }, mod('foe')),
      ],
    });
  },
  peerLeft() {
    this.ol.opp = null;
    if (Game.G && Game.net && Game.running && !Game.G.over) {
      const coopHost = Game.G.cfg.coop && Net.role === 'host';
      Game.running = false;
      const el = this.show(`<div class="panel result"><h1 class="win">${Game.G.cfg.coop ? 'Ally left' : 'Opponent left'}</h1><p class="big-note">${Game.G.cfg.coop ? 'Your ally disconnected.' + (coopHost ? ' You can keep fighting alone.' : '') : 'Your opponent disconnected from the match.'}</p>
        <div class="row end">${coopHost ? '<button data-a="solo" class="primary">Keep fighting</button>' : ''}<button data-a="lobby" ${coopHost ? '' : 'class="primary"'}>${Net.role === 'host' ? 'Back to room' : 'Online menu'}</button></div></div>`, 'dim-bg');
      this.screen = 'left';
      this.on('[data-a]', e => {
        if (e.currentTarget.dataset.a === 'solo') { Game.net = null; Game.running = true; this.screen = 'game'; this.hide(); return; }
        if (Net.role !== 'host') Net.close(true); this.online();
      }, el);
      return;
    }
    if (Net.role !== 'host') { this.ol.err = 'The host left the room.'; Net.close(true); }
    if (this.screen === 'online') this.online();
  },

  /* ---------- shipwright ---------- */
  shipwright(fleetKey, back, missionIdx) {
    this.ensureDemo(); MUSIC.set('yard');
    const S = Save.data;
    const tech = fleetKey === 'campaign' ? campaignTech(missionIdx != null ? missionIdx : Math.min(S.progress, CAMPAIGN.length - 1)) : new Set(ALL_TECH);
    let slot = 0, libMode = false;
    const maxT = fleetKey === 'campaign' ? Math.min(3, CAMPAIGN[missionIdx != null ? missionIdx : Math.min(S.progress, CAMPAIGN.length - 1)].maxBase || 3) : 3;
    const colorIdx = fleetKey === 'p2' ? 3 : 1;
    // Design Library: your saved designs (10 slots) on top, the Tier 1-4 premades in rows of 10, then 10 more saved slots.
    // libMode 'pick' loads a design into the current fleet slot; 'save' stores the current design in one of your slots.
    const renderLib = () => {
      const saving = libMode === 'save', lib = Save.data.library;
      const items = [];   // index -> { d, saved: slot index or -1 }
      const card = (f, saved) => {
        const i = items.push({ d: f, saved }) - 1;
        if (!f) return `<button class="libcard empty ${saving ? 'target' : ''}" data-pick="${i}" ${saving ? '' : 'disabled'}><span class="libempty">${saving ? 'Save here' : 'Empty'}</span></button>`;
        const sf = sanitizeDesign(f), st = designStats(sf), ok = designValid(sf, tech) && (fleetKey !== 'campaign' || st.baseReq <= maxT);
        const off = saving && saved < 0;
        return `<button class="libcard ${ok ? '' : 'bad'} ${saving && saved >= 0 ? 'target' : ''}" data-pick="${i}" ${off ? 'disabled' : ''}><canvas width="150" height="64" data-lc="${i}"></canvas><b>${esc(f.name)}</b><small>${esc(f.role || HULLS[sf.hull].name)}</small><small><span class="gold">${st.cost}</span> · Bunker ${st.baseReq}</small>${saved >= 0 && !saving ? `<span class="libdel" data-del="${saved}" title="Delete">✕</span>` : ''}</button>`;
      };
      const row = (title, cards) => `<div class="libhead">${title}</div>${cards}`;
      const secs = libSections();
      const html = LIBRARY_ROLES.map(r => `<div class="rolehead">${r}</div>`).join('') + secs.map((sec, k) => libRowHead(sec, 'libhead')
        + (sec.user ? lib.slice(sec.from, sec.from + 10).map((f, j) => card(f, sec.from + j)).join('') : sec.designs.map(d => card(Object.assign({ premade: true }, d), -1)).join(''))
        + (k === secs.length - 1 ? libAddRow('libhead') : '')).join('') + (secs.length ? '' : libAddRow('libhead'));
      const cur = S.fleets[fleetKey][slot];
      const el = this.show(`<div class="panel yard library"><h1>Design Library <small>${saving ? 'pick one of your slots to save “' + esc(cur.name) + '”' : 'pick a design for slot ' + (slot + 1)}</small></h1>
        <div class="libgrid">${html}</div>
        <div class="row end"><button data-a="back" class="primary">Back</button></div></div>`);
      libRowHandlers(el, renderLib);
      el.querySelectorAll('[data-lc]').forEach(c => {
        const f = sanitizeDesign(items[+c.dataset.lc].d), hh = HULLS[f.hull], cx = c.getContext('2d'); cx.imageSmoothingEnabled = false;
        drawShipModel(cx, f, 75, 32, hh.width > 70 ? 0.42 : hh.len > 110 ? 0.42 : 0.5, -Math.PI / 2, colorIdx);
      });
      this.on('[data-pick]', e => {
        if (e.target.dataset.del != null) { lib[+e.target.dataset.del] = null; Save.save(); renderLib(); return; }
        const it = items[+e.currentTarget.dataset.pick];
        if (saving) { if (it.saved < 0) return; lib[it.saved] = sanitizeDesign(cur); Save.save(); libMode = false; render(); return; }
        if (!it.d) return;
        S.fleets[fleetKey][slot] = sanitizeDesign(it.d); Save.save(); libMode = false; render();
      }, el);
      this.on('[data-a]', () => { libMode = false; render(); }, el);
    };
    const render = () => {
      if (libMode) return renderLib();
      const fleet = S.fleets[fleetKey];
      const d = fleet[slot], h = HULLS[d.hull], st = designStats(d);
      const valid = designValid(d, tech);
      const tabs = fleet.map((f, i) => `<button class="slot ${i === slot ? 'sel' : ''} ${designValid(f, tech) ? '' : 'bad'} ${i >= START_SLOTS ? 'later' : ''}" data-slot="${i}"><canvas width="120" height="56" data-prev="${i}"></canvas><span>${i + 1}. ${esc(f.name)}</span></button>`).join('');
      const hulls = hullPicker(d.hull, tech, 'hull', null);
      const hitsLine = w => w.dmg ? DOMAIN_KEYS.map(k => hitTag(w, k)).join('') : '';
      const mounts = designMounts(d).map((m, i) => mountButton(m, i, d.w[i])).join('');
      const blind = st.blind.filter(k => !(k === 'shore' && h.domain === 'air' && false));
      const el = this.show(`
        <div class="panel yard">
          <h1>Shipwright <small>${fleetKey === 'campaign' ? 'Campaign fleet' : fleetKey === 'p1' ? 'Your skirmish & online fleet' : 'CPU opponent fleet'}</small></h1>
          <div class="slots">${tabs}</div>
          <div class="dim slotnote">Slots 1–4 are open from the start; a Design Bureau opens more (up to 10). Tier II / III hulls and advanced weapons need a higher Command Bunker. Any slot can be refitted mid-battle.</div>
          <div class="yard-body">
            <div class="yleft">
              <label class="lbl">Design name</label><input id="dname" maxlength="14" value="${esc(d.name)}">
              <label class="lbl">Body</label>${hulls}
              ${maxT > 1 ? `<label class="lbl">Tier</label><div class="tiers">${tierButtons(d, 'tier', maxT)}</div>` : ''}
              <div class="parts2"><div><label class="lbl">Engine</label><div class="parts">${partButtons(ENGINES, d.engine, 'engine', tech)}</div></div>
              <div><label class="lbl">Armor</label><div class="parts">${partButtons(ARMORS, d.armor, 'armor', tech)}</div></div></div>
            </div>
            <div class="yright">
              <canvas id="ybig" width="560" height="300" class="short"></canvas>
              ${statBars(d)}
              <div class="stats">
                <div><span>Cost</span><b>${st.cost}</b></div><div><span>Build time</span><b>${st.build}s</b></div>
                <div><span>Range</span><b>${st.range || '—'}</b></div>
                <div><span>Needs</span><b>Bunker ${st.baseReq}</b></div><div><span>Repair</span><b>${st.heal ? st.heal + '/s' : '—'}</b></div>
                <div><span>Aircraft seen</span><b class="${st.radar ? '' : 'zero'}">${st.radar ? Math.round(st.vision) : Math.round(st.vision * BLIND_DETECT)}${st.stealth ? ' · stealth' : ''}</b></div><div><span>Subs seen</span><b class="${st.sonar ? '' : 'zero'}">${st.sonar ? Math.round(st.vision) : Math.round(st.vision * BLIND_DETECT)}</b></div>
              </div>
              <label class="lbl">Weapons &amp; fittings <span class="dim">— click a mount to choose</span></label><div class="mountbtns">${mounts}</div>
              <p class="hdesc"><span class="dom ${h.domain}">${DOMAINS[h.domain]}</span> ${esc(h.desc)}</p>
              ${blind.length ? `<p class="blind">Blind spot: can't hurt <b>${blind.map(k => DOMAINS[k]).join(', ')}</b>. Damage figures are per second.</p>` : '<p class="dim">Hits every target type. Damage figures are per second.</p>'}
              ${valid ? '' : st.speed <= 0 ? '<p class="warn">Ship requires a stronger engine: the armor plates slow it to a stop.</p>' : '<p class="warn">This design uses parts you have not unlocked yet — it can\'t launch.</p>'}
            </div>
          </div>
          <div class="row end"><button data-a="reset" class="ghost">Reset fleet to default</button><button data-a="lib">Library…</button><button data-a="save">Save to library…</button><button data-a="done" class="primary">Done</button></div>
        </div>`);
      // previews
      paintHullIcons(el);
      el.querySelectorAll('[data-prev]').forEach(c => {
        const i = +c.dataset.prev, cx = c.getContext('2d'); cx.imageSmoothingEnabled = false;
        const hh = HULLS[fleet[i].hull];
        drawShipModel(cx, fleet[i], 60, 28, hh.width > 70 ? 0.4 : hh.len > 110 ? 0.4 : 0.46, -Math.PI / 2, colorIdx);
      });
      const big = el.querySelector('#ybig');
      this.yardAnim = { canvas: big, design: d, colorIdx };
      // hovering an engine or armor option: the preview shows all six side by side on this design (engines race, armor takes fire)
      if (typeof PartDemo !== 'undefined' && (!Game.G || Game.G.cfg.demo)) for (const kind of ['engine', 'armor']) {
        const btns = el.querySelectorAll(`[data-${kind}]`);
        btns.forEach(b => b.addEventListener('mouseenter', () => { big.classList.remove('short'); PartDemo.showCompare(big, kind, fleet[slot], b.dataset[kind]); }));   // full height: six rows
        if (btns[0]) btns[0].parentElement.addEventListener('mouseleave', () => { big.classList.add('short'); if (PartDemo.canvas === big) PartDemo.stop(); });   // the whole row of options
      }
      this.on('[data-slot]', e => { slot = +e.currentTarget.dataset.slot; render(); }, el);
      this.on('[data-hull]', e => {
        fleet[slot] = refitDesign(fleet[slot], e.currentTarget.dataset.hull, Math.min(fleet[slot].tier, maxT), tech); Save.save(); render();
      }, el);
      this.on('[data-tier]', e => { fleet[slot] = refitDesign(fleet[slot], fleet[slot].hull, +e.currentTarget.dataset.tier, tech); Save.save(); render(); }, el);
      el.querySelectorAll('[data-mount]').forEach(b => b.addEventListener('click', e => {
        const i = +e.currentTarget.dataset.mount;
        openWeaponPicker(el, designMounts(fleet[slot])[i].t, fleet[slot].w[i] || 'none', tech, k => { fleet[slot].w[i] = k; Save.save(); render(); }, fleet[slot].hull, fleet[slot], i);
      }));
      this.on('[data-engine]', e => { fleet[slot].engine = e.currentTarget.dataset.engine; Save.save(); render(); }, el);
      this.on('[data-armor]', e => { fleet[slot].armor = e.currentTarget.dataset.armor; Save.save(); render(); }, el);
      el.querySelector('#dname').addEventListener('input', e => { fleet[slot].name = e.target.value.slice(0, 14) || 'Unnamed'; Save.save(); el.querySelector(`[data-slot="${slot}"] span`).textContent = (slot + 1) + '. ' + fleet[slot].name; });
      this.on('[data-a]', e => {
        const a = e.currentTarget.dataset.a;
        if (a === 'done') { this.yardAnim = null; back(); }
        if (a === 'lib') { libMode = 'pick'; render(); }
        if (a === 'save') { libMode = 'save'; render(); }
        if (a === 'reset') { S.fleets[fleetKey] = fleetKey === 'campaign' ? starterCampaignFleet() : defaultFleet(); Save.save(); render(); }
      }, el);
    };
    render();
  },
  tickYard(t) {
    const y = this.yardAnim; if (!y || !y.canvas.isConnected) return;
    if (typeof PartDemo !== 'undefined' && PartDemo.canvas === y.canvas) return;   // an engine / armor comparison is showing
    const cx = y.canvas.getContext('2d'); cx.imageSmoothingEnabled = false;
    cx.clearRect(0, 0, 560, 300);
    const g = cx.createRadialGradient(280, 150, 20, 280, 150, 300); g.addColorStop(0, '#24688f'); g.addColorStop(1, '#123048');
    cx.fillStyle = g; cx.fillRect(0, 0, 560, 300);
    const h = HULLS[y.design.hull], sc = h.width > 100 ? 1.9 : h.len > 110 ? 1.75 : h.width > 60 ? 1.9 : 2.1;
    const angs = designMounts(y.design).map((m, i) => -Math.PI / 2 + Math.sin(t * 0.8 + i) * 0.7);
    const wk = h.domain === 'sea' ? IMG.wake[h.sprite][Math.floor(t * 6) % 4] : null;
    if (wk && wk.naturalWidth) { cx.save(); cx.translate(280, 150); cx.rotate(-Math.PI / 2); cx.globalAlpha = 0.6; cx.drawImage(wk, -64 * sc, -64 * sc, 128 * sc, 128 * sc); cx.restore(); }
    drawShipModel(cx, y.design, 280, 150, sc, -Math.PI / 2, y.colorIdx, angs, null, { shadow: true, t, alpha: h.domain === 'sub' ? 0.75 : 1 });
  },

  /* ---------- fleet codex ---------- */
  // Tabs: Ships (cards with a tier table), Parts (grouped by role, ✗ ✓ ★ per target), Missiles, Engine & Armor, Research
  codex(back, tab) {
    this.ensureDemo();
    tab = tab || 'ships';
    const mark = (w, d) => { const m = hitMul(w, d); return m > 1 ? '<td class="crit">★</td>' : m ? '<td class="yes">✓</td>' : '<td class="no">✗</td>'; };
    const pills = ts => ts.map(t => `<span class="mt ${t}">${SLOT_NAMES[t]}</span>`).join('');
    const bunker = n => n > 1 ? `<span class="cx-b">B${n}</span>` : '<span class="cx-b one">B1</span>';
    let body = '';
    if (tab === 'ships') {
      body = ['sea', 'sub', 'air'].map(dom => `<h3>${{ sea: 'Ships', sub: 'Submarines', air: 'Aircraft' }[dom]}</h3><div class="cx-grid">` + Object.keys(HULLS).filter(k => HULLS[k].domain === dom).map(k => {
        const h = HULLS[k], tiers = h.super ? h.tiers.slice(0, 1) : h.tiers;
        const rows = tiers.map((T, i) => `<tr><td>${h.super ? '' : TIER_NAMES[i]}</td><td class="num">${T.cost}</td><td>${T.hp}</td><td>${T.speed}</td><td>${T.mounts.map(m => `<span class="mt ${m.t}">${m.t}</span>`).join('')}</td><td>${bunker(h.super ? (h.base || 4) : i + 1)}</td></tr>`).join('');
        return `<div class="cx-card"><canvas width="180" height="96" data-cx="${k}"></canvas><b>${esc(h.name)}</b><span class="dim">${esc(h.desc || '')}</span>
          <table class="cx-tier"><tr><th></th><th>Cost</th><th>Hull</th><th>Spd</th><th>Slots</th><th></th></tr>${rows}</table></div>`;
      }).join('') + '</div>').join('');
    } else if (tab === 'parts') {
      const keys = Object.keys(WEAPONS).filter(k => k !== 'none');
      body = PICK_ROWS.map(([role, name, words]) => {
        const ks = keys.filter(k => weaponRole(k) === role); if (!ks.length) return '';
        const dmg = ks.some(k => WEAPONS[k].dmg);
        const rows = ks.map(k => {
          const w = WEAPONS[k];
          const note = w.dmg ? (w.air ? w.air.map(f => ({ heli: 'Helicopter', bomber: 'Bomber', fighter: 'Fighter' }[f] || f)).join(', ') + ' only' : '')
            : w.heal ? 'Repairs ' + w.heal + '/s' : w.hpBonus ? '+' + w.hpBonus + ' hull' + (w.armor ? ' · −' + w.armor + '/hit' : '') + ' · ' + (w.spd ? '−' + w.spd : '−' + Math.round(w.slow * 100) + '%') + ' speed'
            : w.jam ? 'Jams radar near it' : w.flares ? w.flares + ' flare' + (w.flares > 1 ? 's' : '') + ', one use' : w.antitorp ? 'Stops torpedoes' : w.antimissile ? 'Stops ' + (w.smShots || 1) + ' silo missile' + ((w.smShots || 1) > 1 ? 's' : '') + ' / 3s'
            : w.sight ? '+' + w.sight + ' sight' + (w.radar ? ' · radar' : '') + (w.sonar ? ' · sonar' : '') : w.stealth ? 'Radar stealth' : w.raid ? 'Steals supply' : '';
          return `<tr><td><b>${esc(w.name)}</b></td><td>${pills(w.slots)}</td><td class="num">${w.cost}</td><td>${w.dmg ? Math.round(w.dmg * (w.barrels || 1) * (w.salvo || 1) / w.reload) : ''}</td><td>${w.dmg ? w.range : ''}</td>${w.dmg ? mark(w, 'sea') + mark(w, 'sub') + mark(w, 'air') : '<td></td><td></td><td></td>'}<td class="dim">${note}</td><td>${bunker(w.base || 1)}</td></tr>`;
        }).join('');
        // every group shares one column layout so the tables line up
        return `<h3>${name} <small class="dim">${words}</small></h3><table class="cx-table cx-parts"><colgroup><col style="width:20%"><col style="width:16%"><col style="width:6%"><col style="width:6%"><col style="width:7%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:21%"><col style="width:6%"></colgroup><tr><th>Part</th><th>Fits</th><th>Cost</th><th>${dmg ? 'DPS' : ''}</th><th>${dmg ? 'Range' : ''}</th><th>${dmg ? 'Ships' : ''}</th><th>${dmg ? 'Subs' : ''}</th><th>${dmg ? 'Air' : ''}</th><th></th><th>Bunker</th></tr>${rows}</table>`;
      }).join('');
    } else if (tab === 'missiles') {
      body = `<table class="cx-table"><tr><th></th><th>Missile</th><th>Does</th><th>Damage</th><th>Cost</th><th>Build</th><th>Bunker</th></tr>${MISSILE_ORDER.map(k => { const M = MISSILES[k]; return `<tr><td><img class="cx-mi" src="assets/img/UI/m_${k}.png" alt=""></td><td><b>${M.name}</b></td><td>${M.desc}</td><td>${M.dmg || ''}</td><td class="num">${M.cost}</td><td>${M.craft}s</td><td>${bunker(M.hq || M.base)}</td></tr>`; }).join('')}</table>
        <p class="dim">Built and stored in Missile Silos (2 / 4 / 6 per silo). Space or Enter fires your volley at the mouse. A CIWS stops 1 silo missile every 3s, a Twin CIWS 2. Only Hammerfall hits the bunker.</p>`;
    } else if (tab === 'engine') {
      body = `<table class="cx-table"><tr><th>Level</th><th>Engine</th><th>Armor</th><th>Extra cost</th><th>Bunker</th></tr>${Object.keys(ENGINES).map((k, i) => { const A = ARMORS[Object.keys(ARMORS)[i]]; return `<tr><td class="num">${i}</td><td><b>${ENGINES[k].name}</b> ${ENGINES[k].flat ? '· +' + ENGINES[k].flat + ' speed' : ''}</td><td><b>${A.name}</b> ${A.armor ? '· −' + A.armor + '/hit · +' + Math.round(A.hpPct * 100) + '% hull' : ''}</td><td>+${i * 10}% of hull</td><td>${bunker(Math.max(ENGINES[k].base, A.base))}</td></tr>`; }).join('')}</table>`;
    } else {
      body = `<table class="cx-table"><tr><th>Project</th><th>Effect</th><th>Cost</th><th>Time</th></tr>${RESEARCH_ORDER.map(k => `<tr><td><b>${RESEARCH[k].name}</b></td><td>${RESEARCH[k].desc}</td><td class="num">${RESEARCH[k].cost}</td><td>${RESEARCH[k].time}s</td></tr>`).join('')}</table>`;
    }
    const TABS = [['ships', 'Ships'], ['parts', 'Parts'], ['missiles', 'Missiles'], ['engine', 'Engine & Armor'], ['research', 'Research']];
    const el = this.show(`
      <div class="panel codex">
        <h1>Fleet Codex <span class="htabs">${TABS.map(([t, n]) => `<button data-t="${t}" class="opt ${tab === t ? 'on' : ''}">${n}</button>`).join('')}</span></h1>
        <div class="cx-body">${body}</div>
        ${tab === 'parts' ? '<p class="dim cx-key">✓ normal hit · ★ 2.5x damage · ✗ can\'t hit. The enemy bunker takes normal hits from anything that hits ships or subs.</p>' : ''}
        <div class="row end"><button data-a="back" class="primary">Back</button></div>
      </div>`);
    el.querySelectorAll('[data-cx]').forEach(c => {
      const k = c.dataset.cx, h = HULLS[k], cx = c.getContext('2d'); cx.imageSmoothingEnabled = false;
      cx.fillStyle = '#1d5577'; cx.fillRect(0, 0, 180, 96);
      const d = { hull: k, tier: 1, w: h.tiers[0].mounts.map(() => 'none') };
      drawShipModel(cx, d, 90, 48, h.width > 100 ? 0.85 : h.len > 110 ? 0.85 : 0.95, -Math.PI / 2, 1, null, null, { shadow: true, t: 1, alpha: h.domain === 'sub' ? 0.8 : 1 });
    });
    this.on('[data-t]', e => this.codex(back, e.currentTarget.dataset.t), el);
    this.on('[data-a]', () => back(), el);
  },

  /* ---------- help / options ---------- */
  // How to Play: icon cards with numbers (Basics) and the hotkey table (Controls). The counter chart is generated from WEAPONS.
  help(back, tab) {
    tab = tab || 'basics';
    const img = (src, cls) => `<img class="hico ${cls || ''}" src="assets/img/${src}.png" alt="">`;
    const D = DICONS;
    const card = (icon, title, nums, words) => `<div class="hcard"><div class="hci">${icon}</div><b>${title}</b><div class="hnums">${nums.map(n => `<span>${n}</span>`).join('')}</div><small>${words}</small></div>`;
    const rig = BUILDINGS.rig.income;
    const cards = [
      card(ICONS.coin, 'Supply', ['+' + HQ.income + '/s', img('Buildings/rig_c1') + '+' + rig[0] + '…' + rig[rig.length - 1] + '/s', D.sea + '+' + Math.round(BOUNTY * 100) + '%'], 'Rigs raise income'),
      card(LANE_DIAGRAM, 'Lanes', [LANES + ' lanes', '<kbd>W</kbd><kbd>S</kbd>'], 'Units push to the bunker'),
      card(img('Buildings/factory_c1') + '<span class="harr">→</span>' + D.lane, 'Build', [FACTORY_KINDS.length + ' factories', '1x / 1.6x', '<kbd>1</kbd>…<kbd>0</kbd>'], 'Factory to lane'),
      card(COUNTER_TRIANGLE, 'Counters', ['x' + CRIT, '1', '—'], 'Super effective, normal, none'),
      card(D.eye + D.radar + D.sonar, 'Vision', [D.eye + '100%', D.radar + '100% / ' + Math.round(BLIND_DETECT * 100) + '%', D.sonar + '100% / ' + Math.round(BLIND_DETECT * 100) + '%'], 'Ships in sight · planes need radar · subs need sonar'),
      card(img('UI/m_harpoon') + img('UI/m_interceptor') + img('UI/m_hammer'), 'Missiles', ['<kbd>R</kbd><kbd>F</kbd><kbd>G</kbd> · <kbd>Shift</kbd> area', '<kbd>I</kbd> interceptor · <kbd>Y</kbd>'], 'Built and stored in silos · Interceptors and CIWS stop them · only Hammerfall hits the bunker'),
    ].join('');
    const cols = ['sea', 'sub', 'air', 'shore'];
    const rows = Object.keys(WEAPONS).filter(k => WEAPONS[k].dmg).map(k => {
      const w = WEAPONS[k];
      return `<tr><td>${esc(w.name)}</td>${cols.map(c => { const m = hitMul(w, c); return `<td class="${m > 1 ? 'crit' : m ? 'hit' : 'no'}">${m > 1 ? 'x' + m : m ? '1' : '—'}</td>`; }).join('')}</tr>`;
    }).join('');
    const chart = `<table class="counter"><tr><th></th>${cols.map(c => `<th>${D[c]}</th>`).join('')}</tr>${rows}</table>`;
    const controls = `${keysTable()}
      <table class="keys"><tr><td>Mouse</td><td>water = lane · pad = build · right-click water = artillery · unit = hold</td></tr>
      <tr><td>Gamepad</td><td>D-pad lane/pad · A B X Y RB ships · LB + button build · LT + A/B/X missiles · RT upgrade · Start pause</td></tr></table>`;
    const el = this.show(`
      <div class="panel help">
        <h1>How to Play <span class="htabs"><button data-t="basics" class="opt ${tab === 'basics' ? 'on' : ''}">Basics</button><button data-t="controls" class="opt ${tab === 'controls' ? 'on' : ''}">Controls</button></span></h1>
        ${tab === 'basics' ? `<div class="hbasics"><div class="hcards">${cards}</div><div class="hchart">${chart}</div></div>` : controls}
        <div class="row end"><button data-a="back" class="primary">Back</button></div>
      </div>`);
    this.on('[data-t]', e => this.help(back, e.currentTarget.dataset.t), el);
    this.on('[data-a]', () => back(), el);
  },
  // Key bindings: three columns of actions; click a key, press the new one (a key already in use swaps over)
  keyBindings(back, listen) {
    const groups = [['Units & lanes', KEY_ACTIONS.filter(a => /^(lane|pad|unit)/.test(a[0]))], ['Buildings', KEY_ACTIONS.filter(a => /^b_/.test(a[0]))],
      ['Commands & missiles', KEY_ACTIONS.filter(a => !/^(lane|pad|unit|b_)/.test(a[0]))]];
    const el = this.show(`<div class="panel keybinds"><h1>Key bindings</h1>
      <div class="kbcols">${groups.map(([t, acts]) => `<div class="kbcol"><h3>${t}</h3>${acts.map(([id, label]) => `<div class="kbrow"><span>${esc(label)}</span><button class="kbkey ${listen === id ? 'listen' : ''}" data-kb="${id}">${listen === id ? 'Press a key…' : esc(keyName(keyCode(id)))}</button></div>`).join('')}</div>`).join('')}</div>
      <div class="row end"><button data-a="reset">Reset to defaults</button><button data-a="back" class="primary">Done</button></div></div>`, 'dim-bg');
    this.refitOpen = true;
    if (this._kbListen) { window.removeEventListener('keydown', this._kbListen, true); this._kbListen = null; }
    if (listen) {
      this._kbListen = e => {
        e.preventDefault(); e.stopImmediatePropagation();
        window.removeEventListener('keydown', this._kbListen, true); this._kbListen = null;
        if (e.code === 'Escape' || /^(Shift|Control|Alt|Meta|Tab)/.test(e.code)) { this.keyBindings(back); return; }
        const keys = Save.data.keys || (Save.data.keys = {}), old = keyCode(listen);
        const clash = KEY_ACTIONS.find(a => a[0] !== listen && keyCode(a[0]) === e.code);
        if (clash) keys[clash[0]] = old;   // swap with whatever had that key
        keys[listen] = e.code; Save.save(); rebuildKeys(); this.keyBindings(back);
      };
      window.addEventListener('keydown', this._kbListen, true);
    }
    this.on('[data-kb]', e => this.keyBindings(back, e.currentTarget.dataset.kb), el);
    this.on('[data-a]', e => {
      if (e.currentTarget.dataset.a === 'reset') { Save.data.keys = {}; Save.save(); rebuildKeys(); this.keyBindings(back); return; }
      this.refitOpen = false; back();
    }, el);
  },
  options(back) {
    const el = this.show(`
      <div class="panel opts">
        <h1>Options</h1>
        <div class="srow"><label>Music</label><input type="range" min="0" max="1" step="0.05" value="${MUSIC.vol}" id="mv"></div>
        <div class="srow"><label>Effects</label><input type="range" min="0" max="1" step="0.05" value="${SFX.vol}" id="sv"></div>
        <div class="srow"><label>Mute all</label><button class="opt ${SFX.muted ? 'on' : ''}" id="mute">${SFX.muted ? 'Muted' : 'Sound on'}</button></div>
        <div class="srow"><label>Screen shake</label><button class="opt ${Game.noShake ? '' : 'on'}" id="shake">${Game.noShake ? 'Off' : 'On'}</button></div>
        <div class="srow"><label>Controls</label><button class="opt" id="keys">Key bindings</button></div>
        <div class="srow"><label>Premades shown</label>${[0, 1, 2, 3].map(t => `<button class="opt ${Save.data.hideTiers[t] ? '' : 'on'}" data-tier="${t}">Tier ${t + 1}</button>`).join('')}</div>
        <div class="srow"><label>Match logs</label><button class="opt" id="mlogs" ${typeof MatchLog !== 'undefined' && MatchLog.all().length ? '' : 'disabled'}>Export ${typeof MatchLog !== 'undefined' ? MatchLog.all().length : 0} games</button></div>
        <p class="dim">Credits: ship, cannon and effect sprites from the CraftPix "Top Down Military Boats" pack. Music: Ocean &amp; Sailing collection from your Suno library. Fonts: SSG Rivet &amp; SSG Relay (OFL).</p>
        <div class="row end"><button data-a="back" class="primary">Back</button></div>
      </div>`);
    el.querySelector('#mv').addEventListener('input', e => MUSIC.setVol(+e.target.value));
    el.querySelector('#sv').addEventListener('input', e => { SFX.setVol(+e.target.value); SFX.play('gun_light'); });
    el.querySelector('#mute').addEventListener('click', () => { SFX.toggle(); this.options(back); });
    el.querySelector('#shake').addEventListener('click', () => { Save.data.noShake = Game.noShake = !Game.noShake; Save.save(); this.options(back); });
    el.querySelector('#keys').addEventListener('click', () => this.keyBindings(() => this.options(back)));
    const ml = el.querySelector('#mlogs'); if (ml) ml.addEventListener('click', () => MatchLog.download());
    el.querySelectorAll('[data-tier]').forEach(b => b.addEventListener('click', () => { const t = +b.dataset.tier; Save.data.hideTiers[t] = !Save.data.hideTiers[t]; Save.save(); this.options(back); }));
    this.on('[data-a]', () => back(), el);
  },

  /* ---------- pause ---------- */
  togglePause() { if (Game.net) return this.onlineMenu(); if (Game.paused) this.resume(); else this.pause(); },
  pause() {
    if (!Game.G || Game.G.cfg.demo || Game.G.over) return;
    if (Game.net) return this.onlineMenu();
    Game.paused = true;
    const el = this.show(`
      <div class="panel pause">
        <h1>Paused</h1>
        <div class="menu">
          <button data-a="resume" class="primary">Resume</button>
          <button data-a="help">How to play</button>
          <button data-a="keys">Key bindings</button>
          <button data-a="restart">Restart</button>
          <button data-a="quit">Quit to menu</button>
        </div>
      </div>`, 'dim-bg');
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'resume') this.resume();
      if (a === 'help') this.help(() => this.pause());
      if (a === 'keys') this.keyBindings(() => this.pause());
      if (a === 'restart') { Game.paused = false; this.launch(this.lastMatch); }
      if (a === 'quit') { Game.paused = false; Game.G = null; this.lastMatch && this.lastMatch.mode === 'campaign' ? this.campaign(this.lastMatch.mission) : this.title(); }
    }, el);
  },
  resume() { Game.paused = false; this.hide(); },
  // in-match key binds (the "?" button)
  keysHelp() {
    if (!Game.G || Game.G.cfg.demo) return;
    const wasPaused = Game.paused; if (!Game.net) Game.paused = true;
    const el = this.show(`<div class="panel help keyshelp"><h1>Key binds</h1>${keysTable()}
      <p class="dim">Mouse: click water = lane · click pad = build/upgrade · right-click water = aim artillery · click a unit = hold/go · click a fighter = move its patrol line.</p>
      <div class="row end"><button data-a="close" class="primary">Close (Esc)</button></div></div>`, 'dim-bg');
    this.refitOpen = true;
    this.on('[data-a]', () => { this.refitOpen = false; this.hide(); if (!Game.net) Game.paused = wasPaused; }, el);
  },
  onlineMenu() {
    if (this.root.innerHTML) { this.hide(); return; }
    const el = this.show(`
      <div class="panel pause">
        <h1>Battle Menu</h1>
        <p class="dim">Online matches keep running while this menu is open.</p>
        <div class="menu">
          <button data-a="resume" class="primary">Back to battle</button>
          <button data-a="help">How to play</button>
          <button data-a="keys">Key bindings</button>
          <button data-a="quit">Leave match</button>
        </div>
      </div>`, 'dim-bg');
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'resume') this.hide();
      if (a === 'help') this.help(() => { this.hide(); this.onlineMenu(); });
      if (a === 'keys') this.keyBindings(() => { this.hide(); this.onlineMenu(); });
      if (a === 'quit') { Game.running = false; Game.G = null; Online.stop(); Net.close(true); this.ol.opp = null; this.title(); }
    }, el);
  },

  /* ---------- results ---------- */
  result(r) {
    const cfg = this.lastMatch;
    if (!cfg) return;
    const S = Save.data;
    const human = r.sides.map((s, i) => s.human ? i : -1).filter(i => i >= 0);
    let head, stars = 0, extra = '';
    if (cfg.mode === 'campaign') {
      const won = r.winner === 0;
      const m = CAMPAIGN[cfg.mission];
      head = won ? 'VICTORY' : 'DEFEAT';
      if (won) {
        stars = 1 + (r.sides[0].hq >= 0.5 ? 1 : 0) + (m.objective === 'survive' ? (r.sides[0].hq >= 0.8 ? 1 : 0) : (r.time <= m.par ? 1 : 0));
        const sk = starKey(m, cfg.veteran), gain = meritFor(stars, S.stars[sk] || 0, cfg.veteran);
        S.merit += gain.total;
        S.stars[sk] = Math.max(S.stars[sk] || 0, stars);
        S.progress = Math.max(S.progress, Math.min(CAMPAIGN.length - 1, cfg.mission + 1));
        if (cfg.mission === CAMPAIGN.length - 1) S.done = true;
        Save.save();
        const next = CAMPAIGN[cfg.mission + 1];
        extra = cfg.mission === CAMPAIGN.length - 1
          ? '<p class="big-note">The Obsidian Armada is broken. Saltmarch is safe — campaign complete!</p>'
          : `<p class="big-note">Unlocked: Mission ${cfg.mission + 2} · ${esc(next.name)}${next.unlock.length ? ' — new tech: ' + next.unlock.map(k => esc(TECH_NAME(k))).join(', ') : ''}</p>`;
        extra += `<p class="dim">★ Win · ★ Bunker above 50% · ★ ${m.objective === 'survive' ? 'Bunker above 80%' : 'Under ' + Math.floor(m.par / 60) + ' minutes'}</p>`;
        extra += `<div class="merit-row big">${ICONS.medal}<b>+${gain.total}</b><span class="chip">WIN +${gain.win}</span><span class="chip">★ +${gain.stars}</span>${gain.first ? `<span class="chip">1ST +${gain.first}</span>` : ''}${gain.fresh ? `<span class="chip">NEW ★ +${gain.fresh}</span>` : ''}${gain.vet ? `<span class="chip vet">VETERAN +${gain.vet}</span>` : ''}<span class="chip dim">${ICONS.medal}${S.merit}</span></div>`;
      }
    } else if (cfg.mode === 'online') {
      const me = cfg.coop ? 0 : (cfg.local || [0])[0];
      head = r.winner === me ? (cfg.coop ? 'VICTORY TOGETHER' : 'VICTORY') : 'DEFEAT';
    } else {
      head = r.winner === human[0] ? 'VICTORY' : 'DEFEAT';
    }
    MUSIC.set('menu');
    const mm = Math.floor(r.time / 60), ss = Math.floor(r.time % 60);
    const rows = [['Ships launched', 'launched'], ['Enemy ships sunk', 'sunk'], ['Ships lost', 'lost'], ['Buildings built', 'built'], ['Missiles fired', 'missiles']];
    const table = `<table class="rtable"><tr><th></th>${r.sides.map((s, i) => `<th class="${i ? 'p2' : 'p1'}">${esc(s.name)}</th>`).join('')}</tr>
      ${rows.map(([l, k]) => `<tr><td>${l}</td>${r.sides.map(s => `<td>${s.stats[k]}</td>`).join('')}</tr>`).join('')}
      <tr><td>Supply earned</td>${r.sides.map(s => `<td>${Math.floor(s.stats.earned)}</td>`).join('')}</tr>
      <tr><td>Bunker remaining</td>${r.sides.map(s => `<td>${Math.round(s.hq * 100)}%</td>`).join('')}</tr></table>`;
    const canNext = cfg.mode === 'campaign' && r.winner === 0 && cfg.mission < CAMPAIGN.length - 1;
    const el = this.show(`
      <div class="panel result">
        <h1 class="${head === 'DEFEAT' ? 'lose' : 'win'}">${head}</h1>
        ${cfg.mode === 'campaign' && stars ? `<div class="bigstars">${[0, 1, 2].map(k => `<i class="${k < stars ? 'on' : ''}">★</i>`).join('')}</div>` : ''}
        <div class="dim">Battle time ${mm}:${String(ss).padStart(2, '0')}</div>
        ${table}${extra}
        <div class="row end">
          ${cfg.mode === 'online' ? `<button data-a="leave">Leave room</button><button data-a="lobby" class="primary">${Net.connected ? 'Back to room (rematch)' : 'Online menu'}</button>` : `
          <button data-a="menu">${cfg.mode === 'campaign' ? 'Campaign map' : 'Main menu'}</button>
          <button data-a="retry">${cfg.mode === 'campaign' && r.winner !== 0 ? 'Retry mission' : 'Play again'}</button>`}
          ${cfg.mode === 'skirmish' ? '<button data-a="setup">Skirmish setup</button>' : ''}
          ${cfg.mode === 'campaign' ? `<button data-a="refit" class="yardbtn">${ICONS.medal}<b>${S.merit}</b></button>` : ''}
          ${canNext ? '<button data-a="next" class="primary">Next mission</button>' : ''}
        </div>
      </div>`, 'dim-bg');
    this.on('[data-a]', e => {
      const a = e.currentTarget.dataset.a;
      if (a === 'menu') cfg.mode === 'campaign' ? this.campaign(canNext ? cfg.mission + 1 : cfg.mission) : this.title();
      if (a === 'retry') cfg.mode === 'campaign' ? this.startMission(cfg.mission, cfg.veteran) : this.startSkirmish();
      if (a === 'setup') this.skirmish();
      if (a === 'refit') this.refitYard(() => this.campaign(canNext ? cfg.mission + 1 : cfg.mission));
      if (a === 'next') this.campaign(cfg.mission + 1);
      if (a === 'lobby') { Online.stop(); this.online(); }
      if (a === 'leave') { Online.stop(); Net.close(true); this.ol.opp = null; this.title(); }
    }, el);
  },
};

window.addEventListener('load', () => {
  Save.load();
  Stage.init();
  const fontsReady = document.fonts ? Promise.all([document.fonts.load('bold 20px Rivet'), document.fonts.load('20px Relay'), document.fonts.load('bold 20px Relay')]).catch(() => {}) : Promise.resolve();
  loadAssets(() => fontsReady.then(() => {
    document.getElementById('loading').remove();
    UI.init(); rebuildKeys();
    (function yardLoop(t) { UI.tickYard(t / 1000); if (typeof PartDemo !== 'undefined') PartDemo.tick(); requestAnimationFrame(yardLoop); })(0);
    // playtest sandbox: ?sandbox=missiles drops you into a skirmish with missiles ready on both sides
    try { if (new URLSearchParams(location.search).get('sandbox') === 'missiles') UI.missileSandbox(); } catch (e) { console.error(e); }
  }));
});
