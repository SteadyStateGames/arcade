'use strict';
// ---------- Units, items, persistent guild state ----------
const RARITY = [
  { name: 'Common', color: '#c8c4bc', mult: 1.0, affixes: 0, value: 1.0 },
  { name: 'Fine', color: '#6fdc6a', mult: 1.18, affixes: 1, value: 1.8 },
  { name: 'Rare', color: '#5aa8ff', mult: 1.38, affixes: 2, value: 3.2 },
  { name: 'Epic', color: '#c37bff', mult: 1.62, affixes: 3, value: 5.5 },
];
const STAT_NAMES = { hp: 'HP', atk: 'ATK', mag: 'MAG', def: 'DEF', spd: 'SPD', crit: 'CRIT' };
const STAT_ORDER = ['hp', 'atk', 'mag', 'def', 'spd', 'crit'];
const WEAPON_KINDS = [
  { kind: 'Sword', main: { atk: 1 } }, { kind: 'Axe', main: { atk: 1.15 }, minus: { spd: 1 } }, { kind: 'Spear', main: { atk: 0.9, def: 0.2 } },
  { kind: 'Bow', main: { atk: 0.95 }, plus: { spd: 1 } }, { kind: 'Dagger', main: { atk: 0.8 }, plus: { crit: 4 } },
  { kind: 'Staff', main: { mag: 1.05 } }, { kind: 'Wand', main: { mag: 0.9 }, plus: { spd: 1 } }, { kind: 'Mace', main: { atk: 0.65, mag: 0.65 } },
];
const ARMOR_KINDS = [
  { kind: 'Plate', def: 1.3, hp: 1.0, minus: { spd: 1 } }, { kind: 'Mail', def: 1.0, hp: 1.0 },
  { kind: 'Leathers', def: 0.75, hp: 0.9, plus: { spd: 1 } }, { kind: 'Robes', def: 0.55, hp: 0.8, plus: { mag: 2 } },
];
const CHARM_KINDS = ['Ring', 'Amulet', 'Talisman', 'Band', 'Charm'];
const MATERIALS = ['Rusty', 'Iron', 'Steel', 'Silver', 'Mithril', 'Runic', 'Starforged', 'Abyssal'];
const AFFIX_WORD = { hp: 'Hale', atk: 'Mighty', mag: 'Mystic', def: 'Sturdy', spd: 'Swift', crit: 'Keen' };
const EPIC_SUFFIX = ['of the Deep', 'of Embers', 'of the Hollow', 'of Starlight', 'of Kings', 'of the Lost', 'of Thunder', 'of Echoes'];

let _uid = 1;
const Items = {
  affixVal(stat, ilvl) {
    switch (stat) {
      case 'hp': return Math.round(5 + ilvl * 3.2);
      case 'atk': case 'mag': return Math.round(1 + ilvl * 0.75);
      case 'def': return Math.round(1 + ilvl * 0.6);
      case 'spd': return Math.max(1, Math.round(1 + ilvl * 0.15));
      case 'crit': return Math.round(2 + ilvl * 0.2);
    }
    return 1;
  },
  rollRarity(floor, bonus) {
    bonus = bonus || 0;
    return U.weighted([[0, Math.max(5, 58 - floor * 1.5 - bonus * 20)], [1, 28 + floor * 0.6], [2, 10 + floor * 0.8 + bonus * 12], [3, 1.5 + floor * 0.35 + bonus * 6]]);
  },
  make(slot, ilvl, rarity) {
    if (!slot) slot = U.pick(['weapon', 'weapon', 'armor', 'armor', 'charm']);
    const R = RARITY[rarity];
    const it = { uid: Date.now().toString(36) + (_uid++) + Math.floor(Math.random() * 1e4), slot, ilvl, rarity, stats: {}, kind: '' };
    const add = (k, v) => { if (!v) return; it.stats[k] = (it.stats[k] || 0) + v; };
    if (slot === 'weapon') {
      const K = U.pick(WEAPON_KINDS); it.kind = K.kind;
      const base = (3 + ilvl * 1.7) * R.mult;
      for (const k in K.main) add(k, Math.max(1, Math.round(base * K.main[k])));
      if (K.plus) for (const k in K.plus) add(k, K.plus[k] + (k === 'spd' ? Math.floor(ilvl / 6) : 0));
      if (K.minus) for (const k in K.minus) add(k, -K.minus[k]);
    } else if (slot === 'armor') {
      const K = U.pick(ARMOR_KINDS); it.kind = K.kind;
      add('def', Math.max(1, Math.round((2 + ilvl * 1.1) * R.mult * K.def)));
      add('hp', Math.round((6 + ilvl * 3.8) * R.mult * K.hp));
      if (K.plus) for (const k in K.plus) add(k, K.plus[k] + (k === 'mag' ? Math.floor(ilvl / 3) : 0));
      if (K.minus) for (const k in K.minus) add(k, -K.minus[k]);
    } else {
      it.kind = U.pick(CHARM_KINDS);
      const st = U.pick(['spd', 'crit', 'hp', 'atk', 'mag', 'def']);
      add(st, Math.round(this.affixVal(st, ilvl) * 1.5 * R.mult));
    }
    let prefix = '';
    const pool = ['hp', 'atk', 'mag', 'def', 'spd', 'crit'];
    for (let i = 0; i < R.affixes; i++) {
      const st = U.pick(pool);
      add(st, this.affixVal(st, ilvl));
      if (!prefix) prefix = AFFIX_WORD[st];
    }
    // clean zero/negative stats that went <= 0 except intended minus
    for (const k in it.stats) if (it.stats[k] === 0) delete it.stats[k];
    const mat = slot === 'charm' ? ['Copper', 'Bronze', 'Silver', 'Gold', 'Moonstone', 'Ruby', 'Starsteel', 'Voidglass'][Math.min(7, Math.floor(ilvl / 3))] : MATERIALS[Math.min(7, Math.floor(ilvl / 3))];
    it.name = (prefix ? prefix + ' ' : '') + mat + ' ' + it.kind + (rarity === 3 ? ' ' + U.pick(EPIC_SUFFIX) : '');
    it.value = Math.round((10 + ilvl * 8) * R.value);
    return it;
  },
  random(floor, bonus) { return this.make(null, Math.max(1, floor + U.randi(-1, 1)), this.rollRarity(floor, bonus)); },
  // effective stats including forge upgrades (+1 = +12% of every positive stat)
  eff(it) {
    if (!it.plus) return it.stats;
    const o = {};
    for (const k in it.stats) { const v = it.stats[k]; o[k] = v > 0 ? Math.round(v * (1 + 0.12 * it.plus)) + (k === 'spd' || k === 'crit' ? 0 : Math.ceil(it.plus / 2)) : v; }
    return o;
  },
  title(it) { return (it.plus ? '+' + it.plus + ' ' : '') + it.name; },
  forgeCost(it) { return Math.round((20 + it.ilvl * 9) * RARITY[it.rarity].value * 0.5 * Math.pow((it.plus || 0) + 1, 1.45)); },
  statLine(it, sep) {
    const st = this.eff(it);
    return STAT_ORDER.filter(k => st[k]).map(k => `${STAT_NAMES[k]} ${st[k] > 0 ? '+' : ''}${st[k]}${k === 'crit' ? '%' : ''}`).join(sep || ' · ');
  },
  score(it) { // rough power for sorting
    const s = this.eff(it); return (s.hp || 0) * 0.25 + (s.atk || 0) + (s.mag || 0) + (s.def || 0) * 1.1 + (s.spd || 0) * 1.6 + (s.crit || 0) * 0.6;
  },
  slotIcon(slot) { return slot === 'weapon' ? '⚔' : slot === 'armor' ? '🛡' : '💍'; },
};

const Units = {
  xpNeed(l) { return Math.floor(18 + 10 * l + 2.5 * l * l); },
  make(cls, level, talent) {
    const u = {
      id: G.nextId++, name: this.freshName(), cls, level: 1, xp: 0, hp: 1,
      equip: { weapon: null, armor: null, charm: null }, look: U.randi(0, 55), ko: false,
      talent: talent || U.weighted([[1, 55], [2, 35], [3, 10]]), kills: 0, dives: 0,
    };
    u.level = Math.max(1, level || 1);
    u.hp = this.stats(u).maxhp;
    return u;
  },
  freshName() {
    const used = new Set((G.roster || []).map(u => u.name).concat((G.tavern || []).map(u => u.name)));
    const free = NAMES.filter(n => !used.has(n));
    return U.pick(free.length ? free : NAMES);
  },
  talentMult(u) { return [1, 0.92, 1.0, 1.1][u.talent || 2]; },
  stats(u, blessings) {
    const C = CLASSES[u.cls], L = u.level - 1, tm = this.talentMult(u);
    const s = {
      maxhp: C.base.hp + C.grow.hp * L * tm,
      atk: C.base.atk + C.grow.atk * L * tm,
      def: C.base.def + C.grow.def * L * tm,
      mag: C.base.mag + C.grow.mag * L * tm,
      spd: C.base.spd + C.grow.spd * L * tm,
      crit: C.crit,
    };
    for (const sl in u.equip) {
      const it = u.equip[sl]; if (!it) continue;
      const st = Items.eff(it);
      for (const k in st) { if (k === 'hp') s.maxhp += st[k]; else s[k] += st[k]; }
    }
    if (blessings) for (const b of blessings) {
      if (b === 'might') { s.atk *= 1.15; s.mag *= 1.15; }
      if (b === 'ward') s.def *= 1.25;
      if (b === 'haste') s.spd *= 1.15;
      if (b === 'vigor') s.maxhp *= 1.15;
      if (b === 'fortune') s.crit += 10;
    }
    s.maxhp = Math.round(s.maxhp); s.atk = Math.round(s.atk); s.def = Math.round(s.def); s.mag = Math.round(s.mag);
    s.spd = Math.max(1, Math.round(s.spd)); s.crit = Math.min(75, Math.round(s.crit));
    return s;
  },
  power(u) { const s = this.stats(u); return Math.round(s.maxhp * 0.25 + s.atk + s.mag + s.def * 1.1 + s.spd * 1.5); },
  // returns number of levels gained
  gainXp(u, xp, blessings) {
    if (u.level >= 50) return 0;
    u.xp += xp; let n = 0;
    while (u.xp >= this.xpNeed(u.level) && u.level < 50) {
      const before = this.stats(u, blessings).maxhp;
      u.xp -= this.xpNeed(u.level); u.level++; n++;
      const after = this.stats(u, blessings).maxhp;
      if (!u.ko) u.hp = Math.min(after, u.hp + (after - before) + Math.round(after * 0.25));
    }
    return n;
  },
  hireCost(u) { return Math.round(70 + u.level * 42 + (u.talent - 1) * 60 + Math.pow(u.level, 1.6) * 3); },
  trainCost(u) { return Math.round(25 + 9 * Math.pow(u.level, 1.6)); },
  sprite(u, white) { return Sprites.hero(u, white); },
  stars(u) { return '★'.repeat(u.talent) + '<span class="dim">' + '★'.repeat(3 - u.talent) + '</span>'; },
};

// ---------- Guild (persistent) state ----------
let G = null;
const SAVE_KEY = 'deepfall_guild_v2';

const Guild = {
  newGame() {
    G = {
      v: 2, day: 1, gold: 300, fame: 0, roster: [], party: [null, null, null, null, null, null], vault: [],
      bag: { potion: 4, elixir: 0, feather: 1, scroll: 1 }, tavern: [], shop: [],
      dungeons: {}, bestLevel: 1, lastDungeon: 'mossy',
      stats: { dives: 0, wipes: 0, kills: 0, bosses: 0, goldEarned: 0, returns: 0 }, won: false, nextId: 1, tutorial: false,
      guildName: 'The Lantern Guild', dive: null, log: [],
    };
    for (const d of DUNGEONS) G.dungeons[d.id] = { best: 0, cleared: false, clears: 0 };
    const a = Units.make('vanguard', 1, 2); G.roster.push(a);
    const b = Units.make('ranger', 1, 2); G.roster.push(b);
    const c = Units.make('cleric', 1, 2); G.roster.push(c);
    G.party = [a.id, null, null, b.id, c.id, null];
    a.equip.weapon = Items.make('weapon', 1, 0); a.equip.weapon.name = 'Rusty Sword'; a.equip.weapon.kind = 'Sword'; a.equip.weapon.stats = { atk: 4 };
    this.refreshDaily();
    this.save();
  },
  rank() { let r = FAME_RANKS[0]; for (const k of FAME_RANKS) if (G.fame >= k.fame) r = k; return r; },
  rankIndex() { return FAME_RANKS.indexOf(this.rank()); },
  nextRank() { return FAME_RANKS[this.rankIndex() + 1] || null; },
  // formation: 0-2 front row, 3-5 back row. Slots unlock with fame.
  openSlots() { const n = this.rank().slots; return n >= 6 ? [0, 1, 2, 3, 4, 5] : n === 5 ? [0, 1, 2, 3, 4] : [0, 1, 3, 4]; },
  addFame(n, why) {
    if (n <= 0) return;
    const before = this.rankIndex();
    G.fame += Math.round(n);
    const after = this.rankIndex();
    if (after > before) G.pendingRankUp = FAME_RANKS[after].name;
    (G.fameLog = G.fameLog || []).unshift(`+${Math.round(n)} ${why}`);
    if (G.fameLog.length > 8) G.fameLog.length = 8;
  },
  dungeonUnlocked(d) {
    if (!d.unlock) return true;
    return G.dungeons[d.unlock] && G.dungeons[d.unlock].cleared && G.fame >= d.fame;
  },
  refreshDaily() {
    const lv = this.squadLevel();
    const ri = this.rankIndex();
    G.tavern = [];
    const classes = U.shuffle(CLASS_IDS.slice());
    for (let i = 0; i < 4; i++) {
      const lvl = Math.max(1, lv - U.randi(0, 3));
      const talent = U.weighted([[1, Math.max(5, 50 - ri * 10)], [2, 38], [3, 10 + ri * 7]]);
      G.tavern.push(Units.make(classes[i % classes.length], lvl, talent));
    }
    G.shop = [];
    const f = Math.max(1, G.bestLevel || 1);
    for (let i = 0; i < 5; i++) {
      const it = Items.make(['weapon', 'armor', 'charm', 'weapon', 'armor'][i], Math.max(1, f - 1 + U.randi(0, 1)), U.weighted([[0, 30], [1, 45], [2, 22], [3, 3 + ri]]));
      G.shop.push(it);
    }
  },
  squadLevel() { const p = this.partyUnits().filter(Boolean); const a = p.length ? p : G.roster; return a.length ? Math.round(a.reduce((s, u) => s + u.level, 0) / a.length) : 1; },
  topLevel() { return G.roster.length ? Math.max(...G.roster.map(u => u.level)) : 1; },
  unit(id) { return G.roster.find(u => u.id === id) || null; },
  partyUnits() { return G.party.map(id => id == null ? null : this.unit(id)); },
  healAll() { for (const u of G.roster) { u.ko = false; u.hp = Units.stats(u).maxhp; } },
  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch (e) { /* storage unavailable */ }
  },
  load() {
    try {
      const s = localStorage.getItem(SAVE_KEY); if (!s) return false;
      const g = JSON.parse(s); if (!g || g.v !== 2) return false;
      G = g;
      G.fame = G.fame || 0; G.dungeons = G.dungeons || {}; G.lastDungeon = G.lastDungeon || 'mossy'; G.bestLevel = G.bestLevel || 1;
      for (const d of DUNGEONS) if (!G.dungeons[d.id]) G.dungeons[d.id] = { best: 0, cleared: false, clears: 0 };
      while (G.party.length < 6) G.party.push(null);
      const open = this.openSlots();
      for (let i = 0; i < 6; i++) if (G.party[i] != null && (!open.includes(i) || !this.unit(G.party[i]))) { const id = G.party[i]; G.party[i] = null; const f = open.find(j => G.party[j] == null); if (f != null && this.unit(id)) G.party[f] = id; }
      if (G.dive && !G.dive.dungeon) G.dive = null;
      return true;
    } catch (e) { return false; }
  },
  hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } },
  wipeSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } },
};
