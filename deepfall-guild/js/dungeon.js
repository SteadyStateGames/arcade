'use strict';
// ---------- Dungeon exploration scene ----------
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] };

const Tilesets = {
  cache: {},
  get(ti) {
    if (this.cache[ti]) return this.cache[ti];
    const T = THEMES[ti], r = U.rng(1234 + ti * 77);
    const mk = (fn) => { const c = document.createElement('canvas'); c.width = 12; c.height = 12; fn(c.getContext('2d')); return c; };
    const px = (x, cx, cy, col) => { x.fillStyle = col; x.fillRect(cx, cy, 1, 1); };
    const floors = [];
    for (let v = 0; v < 4; v++) floors.push(mk(x => {
      x.fillStyle = T.floor; x.fillRect(0, 0, 12, 12);
      for (let i = 0; i < 14; i++) px(x, U.ri(r, 0, 11), U.ri(r, 0, 11), T.floor2);
      for (let i = 0; i < 4; i++) px(x, U.ri(r, 0, 11), U.ri(r, 0, 11), T.speck);
      if (v === 3) { let cx = U.ri(r, 2, 9), cy = U.ri(r, 2, 9); for (let i = 0; i < 5; i++) { px(x, cx, cy, T.wall); cx += U.ri(r, -1, 1); cy += 1; } }
      // subtle tile edge
      x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, 11, 12, 1); x.fillRect(11, 0, 1, 12);
    }));
    const faces = [];
    for (let v = 0; v < 2; v++) faces.push(mk(x => {
      x.fillStyle = T.wallTop; x.fillRect(0, 0, 12, 12);
      x.fillStyle = T.wallHi; x.fillRect(0, 0, 12, 2);
      x.fillStyle = T.wall;
      for (const yy of [5, 9]) x.fillRect(0, yy, 12, 1);
      const off = v ? 3 : 0;
      for (const [yy, h, xs] of [[2, 3, [2 + off, 8 + off]], [6, 3, [5 - off, 11 - off]], [10, 2, [2 + off, 8 + off]]]) for (const xx of xs) x.fillRect(xx % 12, yy, 1, h);
      for (let i = 0; i < 5; i++) px(x, U.ri(r, 0, 11), U.ri(r, 2, 11), T.wallHi);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 11, 12, 1);
    }));
    const tops = [];
    for (let v = 0; v < 2; v++) tops.push(mk(x => {
      x.fillStyle = T.wallTop; x.fillRect(0, 0, 12, 12);
      x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, 0, 12, 12);
      for (let i = 0; i < 7; i++) px(x, U.ri(r, 0, 11), U.ri(r, 0, 11), T.wall);
      for (let i = 0; i < 3; i++) px(x, U.ri(r, 0, 11), U.ri(r, 0, 11), T.wallTop);
    }));
    const decos = {};
    decos.moss = mk(x => { for (const [a, b] of [[3, 8], [4, 7], [5, 8], [7, 9], [8, 8], [9, 9], [4, 9]]) px(x, a, b, '#6fa04a'); px(x, 4, 6, '#9ad070'); px(x, 8, 7, '#9ad070'); });
    decos.pebble = mk(x => { px(x, 3, 8, '#8a8a8a'); px(x, 4, 8, '#6a6a6a'); px(x, 8, 5, '#7a7a7a'); px(x, 7, 9, '#5a5a5a'); });
    decos.crystal = mk(x => { for (let i = 0; i < 4; i++) { px(x, 5, 9 - i, '#7fe6ff'); px(x, 6, 9 - i, '#3fa8d0'); } px(x, 5, 5, '#d0f8ff'); for (let i = 0; i < 2; i++) { px(x, 8, 9 - i, '#a07fff'); } px(x, 3, 9, '#7fe6ff'); });
    decos.ember = mk(x => { px(x, 4, 8, '#ff7a2a'); px(x, 5, 8, '#ffb03a'); px(x, 8, 6, '#ff5a1a'); px(x, 7, 9, '#c03a10'); });
    decos.bones = mk(x => { for (let i = 3; i < 8; i++) px(x, i, 8, '#d8d0c0'); px(x, 3, 7, '#d8d0c0'); px(x, 3, 9, '#d8d0c0'); px(x, 7, 7, '#d8d0c0'); px(x, 7, 9, '#d8d0c0'); });
    decos.rune = mk(x => { for (const [a, b] of [[4, 5], [5, 5], [6, 5], [7, 5], [5, 6], [6, 7], [5, 8], [4, 8], [7, 8]]) px(x, a, b, '#7a4ac0'); });
    return (this.cache[ti] = { floors, faces, tops, decos });
  },
};

// Raised stone walls in the CraftPix roguelike-kit palette, tinted per theme
const WallTiles = {
  cache: {},
  get(ti, mask) {
    const key = ti + ':' + mask;
    if (this.cache[key]) return this.cache[key];
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const x = c.getContext('2d');
    const top = '#c3cddd', top2 = '#aab6ca', lip = '#8b97ae', lip2 = '#6f7b93', ol = '#1b1826';
    x.fillStyle = top; x.fillRect(0, 0, 16, 16);
    x.fillStyle = top2;
    for (const [a, b, w] of [[2, 4, 5], [9, 9, 4], [4, 12, 3]]) x.fillRect(a, b, w, 1);
    x.fillRect(7, 1, 1, 3); x.fillRect(12, 5, 1, 3);
    if (mask & 4) {
      x.fillStyle = lip; x.fillRect(0, 9, 16, 7);
      x.fillStyle = lip2; x.fillRect(0, 9, 16, 1); x.fillRect(5, 10, 1, 3); x.fillRect(11, 13, 1, 2); x.fillRect(0, 12, 16, 1);
      x.fillStyle = ol; x.fillRect(0, 15, 16, 1);
    }
    x.fillStyle = ol;
    if (mask & 1) x.fillRect(0, 0, 16, 1);
    if (mask & 2) x.fillRect(15, 0, 1, 16);
    if (mask & 8) x.fillRect(0, 0, 1, 16);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = THEMES[ti].tint; x.fillRect(0, 0, 16, 16);
    return (this.cache[key] = c);
  },
};

// 3/4-view walls: brick faces (CraftPix pixel dungeon pack) where a wall meets floor below, dark stone tops elsewhere
const BrickWalls = {
  cache: {},
  get(ti, mask) {
    const key = ti + ':' + mask;
    if (this.cache[key]) return this.cache[key];
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const x = c.getContext('2d');
    const T = THEMES[ti];
    if (mask & 4) {
      const im = Art.img['w:wall_ledge'];
      if (im && im.width) x.drawImage(im, 0, 0); else { x.fillStyle = '#3a3448'; x.fillRect(0, 0, 16, 16); }
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 15, 16, 1);
    } else {
      x.fillStyle = '#17141f'; x.fillRect(0, 0, 16, 16);
      x.fillStyle = '#211d2b';
      for (const [a, b] of [[3, 4], [10, 2], [6, 11], [13, 9]]) x.fillRect(a, b, 2, 1);
    }
    // rims where the wall top meets open floor
    x.fillStyle = '#5e5672';
    if (mask & 1) x.fillRect(0, 0, 16, 2);
    if (mask & 2) x.fillRect(14, 0, 2, mask & 4 ? 3 : 16);
    if (mask & 8) x.fillRect(0, 0, 2, mask & 4 ? 3 : 16);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = T.tint; x.fillRect(0, 0, 16, 16);
    return (this.cache[key] = c);
  },
};

const Dungeon = {
  enter(arg) {
    arg = arg || {};
    this.fx = []; this.texts = []; this.path = null; this.held = []; this.moveCd = 0; this.busy = false; this.bigMap = false;
    this.flash = 0;
    if (!arg.returning) this.fade = null;
    if (arg.returning && this.map) {
      this.banner = null;
      this.buildHud();
      this.afterBattle(arg.result);
    } else {
      this.loadFloor();
    }
    Sound.music(curDungeon().music);
  },
  exit() { this.held = []; clearTimeout(this._engageTimer); this._engageTimer = null; this.busy = false; },
  // ---------- dive lifecycle ----------
  startDive(dungeonId, floor) {
    G.dive = { dungeon: dungeonId, floor, startFloor: floor, seed: 0, blessings: [], loot: { gold: 0, items: [] }, kills: 0, floorsDone: 0 };
    G.lastDungeon = dungeonId;
    G.stats.dives++;
    for (const u of Guild.partyUnits()) if (u) u.dives = (u.dives || 0) + 1;
    Game.setScene(Dungeon, { fresh: true });
  },
  loadFloor() {
    const D = G.dive;
    if (!D.seed) D.seed = Math.floor(Math.random() * 1e9);
    const dg = curDungeon(); this.dg = dg;
    this.map = genFloor(dg, D.floor, D.seed);
    this.map.ents.forEach((e, i) => { e.id = i; });
    this.theme = themeFor(); this.ti = THEMES.indexOf(this.theme);
    this.tiles = Tilesets.get(this.ti);
    this.px = this.map.start.x; this.py = this.map.start.y;
    this.pos = []; for (let i = 0; i < 6; i++) this.pos.push({ fx: this.px, fy: this.py, x: this.px, y: this.py });
    this.animT = 1;
    this.explored = new Uint8Array(this.map.w * this.map.h);
    this.visible = new Uint8Array(this.map.w * this.map.h);
    this.steps = 0; this.log = [];
    const prog = G.dungeons[dg.id];
    if (D.floor > prog.best) { if (prog.best > 0 && D.floor > 1) Guild.addFame(3 * (dg.theme + 1), `new depth in ${dg.name}`); prog.best = D.floor; }
    G.bestLevel = Math.max(G.bestLevel || 1, effLevel(dg, D.floor));
    this.restoreFloorState();
    // passives
    if (this.has('ranger')) for (const e of this.map.ents) if (e.type === 'trap') e.hidden = false;
    this.computeFOV();
    this.cam = { x: this.px, y: this.py };
    this.buildHud();
    this.banner = { title: this.map.boss ? `${dg.name} · Boss Lair` : `${dg.name} · Floor ${D.floor}/${dg.floors}`, sub: `Monster level ${effLevel(dg, D.floor)}`, t: 0 };
    const notes = [];
    if (this.has('arcanist') && !this.map.boss) notes.push('Arcane Sense reveals the stairs.');
    if (this.has('prowler') && !this.map.boss) notes.push('Treasure Nose sniffs out the chests.');
    if (this.map.boss) this.addLog(`A powerful presence waits to the north…`, '#ff8a7a');
    else this.addLog(`You descend into ${dg.name}, floor ${D.floor}.`);
    for (const n of notes) this.addLog(n, '#a8e8ff');
    this.saveFloor();
    const pending = D.fs.battle && this.map.ents.find(e => e.id === D.fs.battle.id);
    if (pending) { this.addLog('You are still locked in battle!', '#ff8a7a'); setTimeout(() => { if (Game.scene === Dungeon && !this.busy) this.engage(pending, D.fs.battle.ambush); }, 700); }
    else D.fs.battle = null;
    if (!G.tutorial) {
      G.tutorial = true; Guild.save();
      setTimeout(() => UI.modal({
        title: 'Into the Deep', body: `<p>Move with <b>WASD / arrow keys</b> or <b>click a tile</b>. Monsters only move when you do.</p>
          <p>Walk into a monster pack to fight it. Your squad battles on its own. Find the <b>stairs</b> to go deeper, and smash pots for gold.</p>
          <p>Loot only counts once you get home: drink a <b>Homeward Tonic</b> from your bag (B) when the party is hurt.</p>`,
        buttons: [{ label: 'Let\'s dive', cls: 'primary' }],
      }), 600);
    }
  },
  partyAlive() { return Guild.partyUnits().filter(u => u && !u.ko); },
  has(cls) { return this.partyAlive().some(u => u.cls === cls); },
  sight() { return 6 + (this.has('ranger') ? 2 : 0); },
  idx(x, y) { return x + y * this.map.w; },
  isFloor(x, y) { return x >= 0 && y >= 0 && x < this.map.w && y < this.map.h && this.map.tiles[x + y * this.map.w] === 1; },
  entsAt(x, y) { return this.map.ents.filter(e => e.x === x && e.y === y); },
  monsterAt(x, y) { return this.map.ents.find(e => e.type === 'monster' && e.x === x && e.y === y); },
  computeFOV() {
    const R = this.sight(), m = this.map;
    this.visible.fill(0);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > R * R + R) continue;
      const tx = this.px + dx, ty = this.py + dy;
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) continue;
      if (this.los(this.px, this.py, tx, ty)) { const i = tx + ty * m.w; this.visible[i] = 1; this.explored[i] = 1; }
    }
    if (this.has('arcanist')) {
      const st = m.ents.find(e => e.type === 'stairs');
      if (st) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.isFloor(st.x + dx, st.y + dy) || true) {
        const x = st.x + dx, y = st.y + dy; if (x >= 0 && y >= 0 && x < m.w && y < m.h) this.explored[x + y * m.w] = 1;
      }
    }
  },
  los(x0, y0, x1, y1) {
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
    let x = x0, y = y0;
    while (!(x === x1 && y === y1)) {
      if ((x !== x0 || y !== y0) && !this.isFloor(x, y)) return false;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    return true;
  },
  // ---------- turns ----------
  step(dx, dy) {
    if (this.busy || UI.modalOpen() || this.animT < 1) return false;
    const tx = this.px + dx, ty = this.py + dy;
    if (!this.isFloor(tx, ty)) { Sound.play('bump'); this.path = null; return false; }
    const mon = this.monsterAt(tx, ty);
    if (mon) { this.engage(mon, false); return false; }
    const pot = this.map.ents.find(e => e.type === 'pot' && e.x === tx && e.y === ty);
    if (pot) { this.smash(pot); this.monstersTurn(); this.computeFOV(); this.updateHud(); this.saveFloor(); return true; }
    const mer = this.map.ents.find(e => e.type === 'merchant' && e.x === tx && e.y === ty);
    if (mer) { this.path = null; this.openMerchant(); return false; }
    // shift party positions
    for (let i = 5; i >= 0; i--) {
      const p = this.pos[i];
      p.fx = p.x; p.fy = p.y;
      if (i === 0) { p.x = tx; p.y = ty; } else { p.x = this.pos[i - 1].x; p.y = this.pos[i - 1].y; }
    }
    this.animT = 0; this.walkT = 0.25;
    if (dx) this.lastDx = dx;
    this.px = tx; this.py = ty; this.steps++;
    Sound.play('step');
    // mending
    if (this.has('cleric') && this.steps % 4 === 0) for (const u of this.partyAlive()) { const mx = Units.stats(u, G.dive.blessings).maxhp; u.hp = Math.min(mx, u.hp + Math.max(1, Math.round(mx * 0.025))); }
    const stop = this.onEnterTile();
    if (this.busy) return true;
    const visBefore = this.visibleMonsters();
    this.monstersTurn();
    this.computeFOV();
    if (this.visibleMonsters() > visBefore && this.path) this.path = null;
    this.updateHud();
    if (stop) this.path = null;
    if (!this.busy) this.saveFloor();
    return true;
  },
  visibleMonsters() { return this.map.ents.filter(e => e.type === 'monster' && this.visible[this.idx(e.x, e.y)]).length; },
  onEnterTile() {
    const D = G.dive;
    let stop = false;
    for (const e of this.entsAt(this.px, this.py)) {
      const wx = (this.px + 0.5), wy = this.py;
      switch (e.type) {
        case 'gold': {
          const amt = Math.round(e.amt * (this.has('prowler') ? 1.25 : 1));
          D.loot.gold += amt; this.remove(e); Sound.play('coin');
          this.float(wx, wy, `+${amt}g`, '#f0c64e'); this.sparkle(wx, wy + 0.5, '#f0c64e', 10);
          break;
        }
        case 'item': {
          G.bag[e.item] = (G.bag[e.item] || 0) + 1; this.remove(e); Sound.play('coin');
          this.float(wx, wy, CONSUMABLES[e.item].name, CONSUMABLES[e.item].color);
          this.addLog(`Found a ${CONSUMABLES[e.item].name}.`, CONSUMABLES[e.item].color);
          break;
        }
        case 'chest': if (!e.opened) { this.openChest(e); stop = true; } break;
        case 'trap': if (!e.sprung) {
          e.sprung = true; e.hidden = false; this.mark('sprung', e);
          const half = this.has('vanguard');
          for (const u of this.partyAlive()) { const mx = Units.stats(u, D.blessings).maxhp; u.hp = Math.max(1, u.hp - Math.round(mx * (half ? 0.05 : 0.1))); }
          Sound.play('trap'); Game.shake = 8; this.flash = 0.4;
          this.float(wx, wy, half ? 'Trap! (blocked)' : 'Spike trap!', '#ff6a5a');
          this.addLog(half ? 'A spike trap springs, but your Vanguard takes the brunt.' : 'A spike trap springs! The party is wounded.', '#ff6a5a');
          stop = true;
        } break;
        case 'spring': if (!e.used) {
          e.used = true; this.mark('used', e);
          for (const u of this.partyAlive()) { const mx = Units.stats(u, D.blessings).maxhp; u.hp = Math.min(mx, u.hp + Math.round(mx * 0.6)); }
          Sound.play('spring'); this.sparkle(wx, wy + 0.5, '#7fe6ff', 24);
          this.float(wx, wy, 'Refreshed!', '#7fe6ff'); this.addLog('The spring\'s cool water restores the party.', '#7fe6ff');
          stop = true;
        } break;
        case 'shrine': if (!e.used) {
          e.used = true; this.mark('used', e);
          const B = BLESSINGS[e.blessing];
          if (!D.blessings.includes(e.blessing)) D.blessings.push(e.blessing);
          for (const u of this.partyAlive()) { const mx = Units.stats(u, D.blessings).maxhp; if (u.hp > mx) u.hp = mx; }
          Sound.play('rare'); this.sparkle(wx, wy + 0.5, '#d0a8ff', 24);
          this.float(wx, wy, B.name, '#d0a8ff'); this.addLog(`The shrine grants ${B.name}: ${B.desc} (this dive)`, '#d0a8ff');
          stop = true;
        } break;
        case 'recruit': this.recruitEvent(e); stop = true; break;
        case 'stairs': this.stairsPrompt(); stop = true; break;
        case 'waystone': this.waystonePrompt(); stop = true; break;
      }
    }
    return stop;
  },
  remove(e) { const i = this.map.ents.indexOf(e); if (i >= 0) this.map.ents.splice(i, 1); this.mark('gone', e); },
  // ---------- per-floor persistence (so resuming a dive keeps opened chests, dead bosses, position) ----------
  mark(kind, e) { const fs = G.dive && G.dive.fs; if (!fs || e.id == null) return; if (!fs[kind].includes(e.id)) fs[kind].push(e.id); },
  saveFloor() { if (G.dive && G.dive.fs) G.dive.fs.pos = [this.px, this.py]; Guild.save(); },
  restoreFloorState() {
    const D = G.dive;
    if (!D.fs || D.fs.seed !== D.seed || D.fs.floor !== D.floor) { D.fs = { seed: D.seed, floor: D.floor, gone: [], opened: [], used: [], sprung: [], boss: false, pos: null, battle: null }; return; }
    const fs = D.fs;
    this.map.ents = this.map.ents.filter(e => !fs.gone.includes(e.id));
    if (fs.boss) this.spawnBossExits();
    for (const e of this.map.ents) {
      if (fs.opened.includes(e.id)) e.opened = true;
      if (fs.used.includes(e.id)) e.used = true;
      if (fs.sprung.includes(e.id)) { e.sprung = true; e.hidden = false; }
    }
    if (fs.pos && this.isFloor(fs.pos[0], fs.pos[1])) {
      this.px = fs.pos[0]; this.py = fs.pos[1];
      for (const p of this.pos) { p.fx = p.x = this.px; p.fy = p.y = this.py; }
      // keep monsters from sitting on top of the party after a reload
      for (const e of this.map.ents) if (e.type === 'monster' && !e.boss && Math.abs(e.x - this.px) + Math.abs(e.y - this.py) <= 1 && !(fs.battle && fs.battle.id === e.id)) e.stun = 2;
    }
  },
  spawnBossExits() {
    const arena = this.map.rooms[1];
    if (this.map.ents.some(e => e.type === 'waystone')) return;
    const gone = (G.dive.fs && G.dive.fs.gone) || [];
    this.map.ents.push({ id: 'bx_way', type: 'waystone', x: arena.cx, y: arena.cy });
    for (const [id, dx] of [['bx_c1', -2], ['bx_c2', 2]]) if (!gone.includes(id)) this.map.ents.push({ id, type: 'chest', x: arena.cx + dx, y: arena.y + 1, opened: false, bonus: 2 });
  },
  openChest(e) {
    const D = G.dive;
    e.opened = true; this.mark('opened', e);
    const roll = Math.random();
    const wx = this.px + 0.5, wy = this.py;
    if (roll < 0.68) {
      const it = Items.random(effLevel(this.dg, D.floor), e.bonus); it.found = true;
      D.loot.items.push(it);
      const R = RARITY[it.rarity];
      Sound.play(it.rarity >= 2 ? 'rare' : 'chest');
      this.sparkle(wx, wy + 0.5, R.color, it.rarity >= 2 ? 30 : 14);
      this.float(wx, wy, it.name, R.color);
      this.addLog(`Chest: <span style="color:${R.color}">${U.esc(it.name)}</span> (${Items.statLine(it)})`);
    } else if (roll < 0.86) {
      const amt = Math.round((25 + effLevel(this.dg, D.floor) * 14) * (0.8 + Math.random() * 0.6) * (this.has('prowler') ? 1.25 : 1));
      D.loot.gold += amt; Sound.play('chest'); Sound.play('coin');
      this.float(wx, wy, `+${amt}g`, '#f0c64e'); this.sparkle(wx, wy + 0.5, '#f0c64e', 16);
      this.addLog(`Chest: ${amt} gold!`, '#f0c64e');
    } else {
      const id = U.weighted([['potion', 40], ['elixir', 20], ['feather', 20], ['scroll', 20]]);
      G.bag[id] = (G.bag[id] || 0) + 1; Sound.play('chest');
      this.float(wx, wy, CONSUMABLES[id].name, CONSUMABLES[id].color);
      this.addLog(`Chest: ${CONSUMABLES[id].name}.`, CONSUMABLES[id].color);
    }
  },
  recruitEvent(e) {
    const lvl = Math.max(1, effLevel(this.dg, G.dive.floor) + U.randi(-2, 0));
    if (!e.unit) { e.unit = Units.make(e.cls, lvl); e.unit.look = e.look; }
    const u = e.unit;
    const C = CLASSES[u.cls];
    const full = G.roster.length >= ROSTER_CAP;
    UI.modal({
      title: 'A Lost Diver', dismissable: false,
      body: `<div class="center">${UI.portrait(u, 5)}</div><p><b>${U.esc(u.name)}</b>, a Lv ${u.level} <span style="color:${C.color}">${C.name}</span> <span class="stars">${Units.stars(u)}</span>, was separated from another expedition and asks to join your guild.</p>
        ${full ? '<p class="warn">Your roster is full (${ROSTER_CAP}). You must leave them be.</p>' : `<p class="dim">${C.blurb}</p>`}`,
      buttons: full ? [{ label: 'Wish them luck', cls: 'primary', onClick: () => this.remove(e) }] : [
        { label: 'Not now', cls: 'ghost' },
        {
          label: 'Welcome aboard', cls: 'primary', onClick: () => {
            this.remove(e);
            G.roster.push(u);
            const slot = GuildScene.freeSlotFor(u);
            if (slot != null) { G.party[slot] = u.id; this.addLog(`${u.name} joins the party!`, '#6fdc6a'); }
            else this.addLog(`${u.name} will head back to the guild and wait for you.`, '#6fdc6a');
            Sound.play('level'); this.updateHud(); Guild.save();
          },
        }],
    });
  },
  smash(e) {
    this.remove(e);
    Sound.play('bump'); Sound.play('hit');
    const wx = e.x + 0.5, wy = e.y;
    this.sparkle(wx, wy + 0.4, '#b08a5a', 14);
    const roll = Math.random(), D = G.dive;
    if (roll < 0.45) {
      const amt = Math.round((4 + effLevel(this.dg, D.floor) * 3) * U.rand(0.6, 1.4) * (this.has('prowler') ? 1.25 : 1));
      D.loot.gold += amt; Sound.play('coin'); this.float(wx, wy, `+${amt}g`, '#f0c64e');
    } else if (roll < 0.55) {
      G.bag.potion = (G.bag.potion || 0) + 1; this.float(wx, wy, 'Healing Draught', CONSUMABLES.potion.color); this.addLog('Found a Healing Draught in the rubble.', CONSUMABLES.potion.color);
    } else this.float(wx, wy, '*smash*', '#9a8fae');
  },
  openMerchant() {
    const D = G.dive, lvl = effLevel(this.dg, D.floor);
    const stock = [['potion', 25 + lvl * 2], ['elixir', 70 + lvl * 5], ['feather', 100 + lvl * 6], ['scroll', 60 + lvl * 4]];
    const body = U.el('div');
    let m;
    const render = () => {
      body.innerHTML = `<p class="dim">A travelling peddler, deep where no peddler should be. Pays only in dive gold (you have <b class="gold">${D.loot.gold}g</b> unbanked).</p>`;
      const list = U.el('div', 'cons-list');
      for (const [id, price] of stock) {
        const C = CONSUMABLES[id];
        const row = U.el('div', 'cons-row', `${Icons.html(id, 36)}<div class="cons-info"><b>${C.name}</b> <span class="dim">×${G.bag[id] || 0}</span><div class="small dim">${C.desc}</div></div>`);
        const b = U.el('button', 'btn small primary', `${price}g`);
        b.disabled = D.loot.gold < price;
        b.onclick = () => { if (D.loot.gold < price) return; D.loot.gold -= price; G.bag[id] = (G.bag[id] || 0) + 1; Sound.play('buy'); render(); this.updateHud(); this.saveFloor(); };
        row.appendChild(b); list.appendChild(row);
      }
      body.appendChild(list);
    };
    render();
    m = UI.modal({ title: 'Wandering Merchant', body });
  },
  stairsPrompt() {
    if (this.busy) return;
    const n = G.dive.floor + 1;
    UI.modal({
      title: 'Stairs Down', body: `<p>Descend to <b>floor ${n}</b>${n >= this.dg.floors ? ' — <span class="warn">the boss lair</span>' : ''}? There is no way back up.</p>`,
      buttons: [{ label: 'Stay', cls: 'ghost' }, { label: 'Descend', cls: 'primary', onClick: () => this.descend() }],
    });
  },
  descend() {
    if (this.busy || !G.dive) return;
    Sound.play('stairs');
    this.busy = true; this.fade = { t: 0, dir: 1, done: () => { G.dive.floor++; G.dive.seed = 0; G.dive.floorsDone++; this.busy = false; this.loadFloor(); this.fade = { t: 0, dir: -1 }; Sound.music(curDungeon().music); } };
  },
  waystonePrompt() {
    if (this.busy) return;
    UI.modal({
      title: 'Waystone', body: '<p>The waystone hums with a homeward pull. Return to the guild with everything you\'ve found?</p>',
      buttons: [{ label: 'Keep diving', cls: 'ghost' }, { label: 'Return home', cls: 'primary', onClick: () => this.returnHome('waystone') }],
    });
  },
  monstersTurn() {
    const m = this.map;
    // BFS distance from player (limit)
    const dist = new Int16Array(m.w * m.h).fill(-1);
    const q = [this.idx(this.px, this.py)]; dist[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const p = q[h], x = p % m.w, y = (p / m.w) | 0;
      if (dist[p] >= 14) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!this.isFloor(nx, ny)) continue;
        const np = nx + ny * m.w; if (dist[np] >= 0) continue;
        dist[np] = dist[p] + 1; q.push(np);
      }
    }
    const blocked = (x, y) => this.map.ents.some(e => e.x === x && e.y === y && e.type !== 'trap' && e.type !== 'gold' && e.type !== 'decor');
    for (const e of m.ents.slice()) {
      if (e.type !== 'monster' || e.boss) continue;
      if (e.stun > 0) { e.stun--; continue; }
      const def = MONSTERS[e.pack[0]];
      if (def.slow) { e.wait = (e.wait || 0) ^ 1; if (e.wait) continue; }
      const d = dist[this.idx(e.x, e.y)];
      const sees = this.visible[this.idx(e.x, e.y)] && d >= 0 && d <= 8;
      e.alert = sees;
      let opts = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = e.x + dx, ny = e.y + dy;
        if (!this.isFloor(nx, ny)) continue;
        if (nx === this.px && ny === this.py) { if (sees) { e.fx = e.x; e.fy = e.y; this.engage(e, true); return; } continue; }
        if (blocked(nx, ny)) continue;
        opts.push([nx, ny]);
      }
      if (sees) {
        opts = opts.filter(([nx, ny]) => { const nd = dist[this.idx(nx, ny)]; return nd >= 0 && nd < d; });
        if (opts.length) { const [nx, ny] = U.pick(opts); e.fx = e.x; e.fy = e.y; e.x = nx; e.y = ny; e.mt = 0; }
      } else if (opts.length && Math.random() < 0.35) {
        const [nx, ny] = U.pick(opts); e.fx = e.x; e.fy = e.y; e.x = nx; e.y = ny; e.mt = 0;
      }
    }
  },
  engage(ent, ambush) {
    if (this.busy) return;
    this.busy = true; this.path = null; this.held = [];
    Sound.play('encounter');
    this.flash = 0.6;
    this.addLog(ambush ? 'Ambushed!' : 'Battle!', '#ff8a7a');
    UI.closeAll();
    if (G.dive.fs) { G.dive.fs.battle = { id: ent.id, ambush: !!ambush }; this.saveFloor(); }
    clearTimeout(this._engageTimer);
    this._engageTimer = setTimeout(() => {
      this._engageTimer = null;
      if (Game.scene !== Dungeon || !G.dive) { this.busy = false; return; }
      this.busy = false;
      const dg = curDungeon();
      Game.setScene(Battle, { ent, ambush, level: effLevel(dg, G.dive.floor), boss: !!ent.boss, final: !!dg.final });
    }, 420);
  },
  afterBattle(res) {
    const ent = res.ent;
    if (G.dive.fs) G.dive.fs.battle = null;
    if (res.outcome === 'win') {
      this.remove(ent);
      if (ent.boss) {
        const dg = this.dg, prog = G.dungeons[dg.id];
        this.spawnBossExits();
        if (G.dive.fs) G.dive.fs.boss = true;
        G.stats.bosses++;
        const first = !prog.cleared;
        prog.cleared = true; prog.clears = (prog.clears || 0) + 1;
        const fame = [70, 160, 300, 600][dg.theme] * (first ? 1 : 0.15);
        Guild.addFame(fame, `${first ? 'conquered' : 'cleared'} ${dg.name}`);
        G.dive.fameGain = (G.dive.fameGain || 0) + fame;
        this.addLog(`${dg.name} is conquered! +${Math.round(fame)} fame. Touch the waystone to head home.`, '#f0c64e');
        const next = DUNGEONS[DUNGEONS.indexOf(dg) + 1];
        if (first && next) this.addLog(`New dungeon on the world map: ${next.name}${next.fame > G.fame ? ` (needs ${next.fame} fame)` : ''}.`, '#7fe6ff');
        if (dg.final && !G.won) { G.won = true; Guild.save(); setTimeout(() => showVictory(), 800); }
      }
    } else if (res.outcome === 'fled') {
      ent.stun = 3;
      this.addLog('You slip away… the monsters are dazed for a moment.', '#9aa3b5');
    }
    this.computeFOV();
    this.updateHud();
    this.saveFloor();
  },
  // ---------- going home ----------
  returnHome(how) {
    if (!G.dive) return;
    const D = G.dive;
    const items = D.loot.items.length;
    G.gold += D.loot.gold; G.stats.goldEarned += D.loot.gold; G.stats.returns++;
    const fame = Math.round(D.loot.gold / 60 + D.floorsDone * 2 * (this.dg ? this.dg.theme + 1 : 1));
    Guild.addFame(fame, 'returned with loot');
    for (const it of D.loot.items) { delete it.found; G.vault.push(it); }
    for (const u of G.roster) for (const sl in u.equip) if (u.equip[sl]) delete u.equip[sl].found;
    const summary = { kind: 'return', gold: D.loot.gold, items, floor: D.floor, start: D.startFloor, kills: D.kills, how, fame: fame + Math.round(D.fameGain || 0), dungeon: curDungeon().name };
    this.endDive(summary);
  },
  wipe() { this.endDive(this.wipeCore(), true); },
  // bookkeeping for a total wipe; saves immediately so a reload can't undo it
  wipeCore() {
    const D = G.dive;
    let lostItems = 0;
    for (const u of G.roster) for (const sl in u.equip) { const it = u.equip[sl]; if (it && it.found) { u.equip[sl] = null; lostItems++; } }
    for (const it of D.loot.items) { if (it.found) lostItems++; else G.vault.push(it); }
    G.stats.wipes++;
    const summary = { kind: 'wipe', gold: D.loot.gold, items: lostItems, floor: D.floor, start: D.startFloor, kills: D.kills, dungeon: curDungeon().name };
    G.dive = null; G.day++;
    Guild.healAll(); Guild.refreshDaily(); Guild.save();
    return summary;
  },
  endDive(summary, done) {
    if (!done) { G.dive = null; G.day++; Guild.healAll(); Guild.refreshDaily(); Guild.save(); }
    this.map = null;
    Game.setScene(GuildScene, { summary });
  },
  // ---------- items ----------
  useConsumable(id, target) {
    const C = CONSUMABLES[id];
    if (!G.bag[id]) return false;
    const bl = G.dive ? G.dive.blessings : null;
    if (id === 'potion') { const mx = Units.stats(target, bl).maxhp; target.hp = Math.min(mx, target.hp + 40 + Math.round(mx * 0.3)); }
    else if (id === 'elixir') { for (const u of this.partyAlive()) { const mx = Units.stats(u, bl).maxhp; u.hp = Math.min(mx, u.hp + Math.round(mx * 0.35)); } }
    else if (id === 'feather') { const mx = Units.stats(target, bl).maxhp; target.ko = false; target.hp = Math.round(mx * 0.5); }
    else if (id === 'scroll') { G.bag[id]--; Sound.play('stairs'); UI.closeAll(); this.returnHome('scroll'); return true; }
    G.bag[id]--;
    Sound.play('heal');
    this.updateHud(); Guild.save();
    return true;
  },
  openBag() {
    if (this.busy) return;
    const body = U.el('div', 'bag');
    const render = () => {
      body.innerHTML = '<div class="section-title">Supplies</div>';
      const list = U.el('div', 'cons-list');
      for (const id of CONSUMABLE_IDS) {
        const C = CONSUMABLES[id], n = G.bag[id] || 0;
        const row = U.el('div', 'cons-row' + (n ? '' : ' empty'), `${Icons.html(id, 36)}<div class="cons-info"><b>${C.name}</b> <span class="dim">×${n}</span><div class="small dim">${C.desc}</div></div>`);
        if (n && C.use !== 'battle') {
          const b = U.el('button', 'btn small', id === 'scroll' ? 'Drink' : 'Use');
          b.onclick = () => {
            Sound.play('click');
            if (C.target === 'ally' || C.target === 'fallen') {
              const pool = Guild.partyUnits().filter(u => u && (C.target === 'fallen' ? u.ko : !u.ko));
              if (!pool.length) { UI.toast(C.target === 'fallen' ? 'Nobody has fallen.' : 'No one can use that.'); return; }
              this.pickTarget(pool, u => { this.useConsumable(id, u); render(); });
            } else if (id === 'scroll') {
              UI.confirm('Homeward Tonic', `Return to the guild now with <b>${G.dive.loot.gold} gold</b> and <b>${G.dive.loot.items.length} items</b>?`, 'Drink the tonic', () => this.useConsumable('scroll'));
            } else { this.useConsumable(id); render(); }
          };
          row.appendChild(b);
        }
        list.appendChild(row);
      }
      body.appendChild(list);
      body.appendChild(U.el('div', 'section-title', `Dive loot · <span style="color:#f0c64e">${G.dive.loot.gold}g</span> (unbanked)`));
      if (!G.dive.loot.items.length) body.appendChild(U.el('div', 'dim small', 'No gear found yet. Open chests!'));
      for (const it of G.dive.loot.items) body.appendChild(U.el('div', 'item-card', UI.itemHtml(it)));
      if (G.dive.loot.items.length) body.appendChild(U.el('div', 'dim small', 'Equip found gear from the Party screen (P).'));
    };
    render();
    UI.modal({ title: 'Bag', body, wide: false });
  },
  pickTarget(pool, cb) {
    const body = U.el('div', 'pick-list');
    let m;
    for (const u of pool) {
      const s = Units.stats(u, G.dive && G.dive.blessings);
      const b = U.el('button', 'pick-row', `${UI.portrait(u, 2)}<div><b>${U.esc(u.name)}</b> <span class="dim">${u.ko ? 'Fallen' : Math.round(u.hp) + '/' + s.maxhp}</span>${UI.hpBar(u.ko ? 0 : u.hp, s.maxhp)}</div>`);
      b.onclick = () => { UI.close(m); cb(u); };
      body.appendChild(b);
    }
    m = UI.modal({ title: 'Choose a diver', body });
  },
  openParty(focusId) {
    if (this.busy) return;
    const body = U.el('div', 'party-sheet');
    const units = Guild.partyUnits().filter(Boolean);
    let cur = units.find(u => u.id === focusId) || units[0];
    const render = () => {
      body.innerHTML = '';
      const tabs = U.el('div', 'unit-tabs');
      for (const u of units) {
        const t = U.el('button', 'unit-tab' + (u === cur ? ' on' : ''), `${UI.portrait(u, 2)}<span>${U.esc(u.name)}</span>`);
        t.onclick = () => { cur = u; render(); };
        tabs.appendChild(t);
      }
      body.appendChild(tabs);
      body.appendChild(UI.unitSheet(cur, { source: G.dive.loot.items, sourceName: 'Dive loot', blessings: G.dive.blessings, onChange: () => this.updateHud() }));
    };
    render();
    UI.modal({ title: 'Party', body, wide: true, onClose: () => this.updateHud() });
  },
  openMenu() {
    if (this.busy) return;
    UI.settingsModal([
      { label: 'How to play', cls: 'ghost', close: false, onClick: () => showHowTo() },
      { label: 'Save & quit to title', cls: 'ghost', onClick: () => { if (this.busy) return; this.saveFloor(); Game.setScene(Title); } },
    ]);
  },
  // ---------- HUD ----------
  buildHud() {
    UI.root.innerHTML = '';
    const h = U.el('div', 'hud');
    h.innerHTML = `
      <div class="hud-top">
        <div class="badge floor-badge"></div>
        <div class="badge loot-badge"></div>
        <div class="badge bless-badge"></div>
      </div>
      <div class="hud-party"></div>
      <div class="hud-log"></div>
      <div class="hud-buttons">
        <button class="btn hud-btn" data-a="bag"><img class="pix uiglyph" src="assets/icons/ui_bag.png" alt=""><span>Bag</span><kbd>B</kbd></button>
        <button class="btn hud-btn" data-a="party"><img class="pix uiglyph" src="assets/icons/ui_party.png" alt=""><span>Party</span><kbd>P</kbd></button>
        <button class="btn hud-btn" data-a="map"><img class="pix uiglyph" src="assets/icons/ui_map.png" alt=""><span>Map</span><kbd>M</kbd></button>
        <button class="btn hud-btn" data-a="menu"><img class="pix uiglyph" src="assets/icons/ui_menu.png" alt=""><span>Menu</span><kbd>Esc</kbd></button>
      </div>`;
    h.querySelectorAll('.hud-btn').forEach(b => b.onclick = () => {
      Sound.play('click');
      const a = b.dataset.a;
      if (a === 'bag') this.openBag(); else if (a === 'party') this.openParty(); else if (a === 'map') this.bigMap = !this.bigMap; else this.openMenu();
    });
    UI.root.appendChild(h);
    this.hud = h;
    this.updateHud();
    this.renderLog();
  },
  updateHud() {
    if (!this.hud || !G.dive) return;
    const D = G.dive;
    this.hud.querySelector('.floor-badge').innerHTML = `<b>${this.dg.name}</b> <span class="dim">B${D.floor}/${this.dg.floors} · Lv ${effLevel(this.dg, D.floor)}</span>`;
    this.hud.querySelector('.loot-badge').innerHTML = `<span class="gold"><img class="pix uiglyph" src="assets/icons/ui_coin.png" alt=""> ${D.loot.gold}</span> <span class="dim">·</span> ${D.loot.items.length} gear <span class="dim small">unbanked</span>`;
    const bb = this.hud.querySelector('.bless-badge');
    bb.style.display = D.blessings.length ? '' : 'none';
    bb.innerHTML = D.blessings.map(b => `<span title="${BLESSINGS[b].desc}">✦ ${BLESSINGS[b].name}</span>`).join(' ');
    const p = this.hud.querySelector('.hud-party');
    p.innerHTML = '';
    Guild.partyUnits().forEach((u, i) => {
      if (!u) return;
      const s = Units.stats(u, D.blessings);
      const card = U.el('div', 'hud-unit' + (u.ko ? ' ko' : ''), `${UI.portrait(u, 2)}<div class="hu-info"><div class="hu-name">${U.esc(u.name)} <span class="dim">Lv${u.level}</span></div>${UI.hpBar(u.ko ? 0 : u.hp, s.maxhp)}<div class="hu-hp">${u.ko ? 'FALLEN' : Math.round(u.hp) + ' / ' + s.maxhp}</div></div><div class="hu-row">${i < 3 ? 'F' : 'B'}</div>`);
      card.onclick = () => { Sound.play('click'); this.openParty(u.id); };
      p.appendChild(card);
    });
  },
  addLog(msg, color) {
    this.log.push({ msg, color, t: Game.time });
    if (this.log.length > 30) this.log.shift();
    this.renderLog();
  },
  renderLog() {
    if (!this.hud) return;
    const el = this.hud.querySelector('.hud-log');
    el.innerHTML = this.log.slice(-4).map(l => `<div style="${l.color ? 'color:' + l.color : ''}">${l.msg}</div>`).join('');
  },
  // ---------- input ----------
  onKey(k, down) {
    if (!G.dive || !this.map) return;
    if (UI.modalOpen()) { if (!down) this.held = this.held.filter(h => h !== k); return; }
    if (DIRS[k]) {
      if (down) { if (!this.held.includes(k)) { this.held.push(k); this.moveCd = 0; } this.path = null; }
      else this.held = this.held.filter(h => h !== k);
      return;
    }
    if (!down) return;
    if (k === 'b' || k === 'B' || k === 'i' || k === 'I') this.openBag();
    else if (k === 'p' || k === 'P') this.openParty();
    else if (k === 'm' || k === 'M') this.bigMap = !this.bigMap;
    else if (k === 'Escape') { if (this.bigMap) this.bigMap = false; else this.openMenu(); }
    else if (k === 'Enter' || k === ' ' || k === '>') {
      const here = this.entsAt(this.px, this.py);
      if (here.some(e => e.type === 'stairs')) this.stairsPrompt();
      else if (here.some(e => e.type === 'waystone')) this.waystonePrompt();
    }
  },
  onBlur() { this.held = []; },
  onPointer(x, y) {
    if (!this.map || this.busy) return;
    if (this.bigMap) { this.bigMap = false; return; }
    const v = this.view();
    const tx = Math.floor((x - v.ox) / v.ts), ty = Math.floor((y - v.oy) / v.ts);
    if (tx === this.px && ty === this.py) {
      const here = this.entsAt(this.px, this.py);
      if (here.some(e => e.type === 'stairs')) this.stairsPrompt();
      else if (here.some(e => e.type === 'waystone')) this.waystonePrompt();
      return;
    }
    if (!this.isFloor(tx, ty) || !this.explored[this.idx(tx, ty)]) return;
    this.path = this.findPath(tx, ty);
    this.moveCd = 0;
  },
  findPath(tx, ty) {
    const m = this.map, prev = new Int32Array(m.w * m.h).fill(-1);
    const s = this.idx(this.px, this.py), goal = this.idx(tx, ty);
    const q = [s]; prev[s] = s;
    for (let h = 0; h < q.length; h++) {
      const p = q[h]; if (p === goal) break;
      const x = p % m.w, y = (p / m.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!this.isFloor(nx, ny)) continue;
        const np = nx + ny * m.w;
        if (prev[np] >= 0 || !this.explored[np]) continue;
        prev[np] = p; q.push(np);
      }
    }
    if (prev[goal] < 0) return null;
    const path = [];
    for (let p = goal; p !== s; p = prev[p]) path.unshift([p % m.w, (p / m.w) | 0]);
    return path;
  },
  // ---------- update/render ----------
  update(dt) {
    if (!this.map) return;
    if (this.animT < 1) this.animT = Math.min(1, this.animT + dt / 0.13);
    if (this.walkT > 0) this.walkT -= dt;
    for (const e of this.map.ents) if (e.mt != null && e.mt < 1) e.mt = Math.min(1, e.mt + dt / 0.11);
    if (this.fade) {
      this.fade.t += dt / 0.35;
      if (this.fade.t >= 1) { const f = this.fade; this.fade = null; if (f.done) f.done(); }
    }
    this.moveCd -= dt;
    if (!this.busy && !UI.modalOpen() && this.animT >= 1 && this.moveCd <= 0) {
      if (this.held.length) {
        const d = DIRS[this.held[this.held.length - 1]];
        this.step(d[0], d[1]); this.moveCd = 0.13;
      } else if (this.path && this.path.length) {
        const [nx, ny] = this.path.shift();
        if (Math.abs(nx - this.px) + Math.abs(ny - this.py) !== 1) this.path = null;
        else { this.step(nx - this.px, ny - this.py); this.moveCd = 0.1; }
        if (this.path && !this.path.length) this.path = null;
      }
    }
    // camera
    const lp = this.leaderDraw();
    this.cam.x = U.lerp(this.cam.x, lp.x, Math.min(1, dt * 10));
    this.cam.y = U.lerp(this.cam.y, lp.y, Math.min(1, dt * 10));
    for (let i = this.fx.length - 1; i >= 0; i--) { const p = this.fx[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2 * dt; if (p.t > p.life) this.fx.splice(i, 1); }
    for (let i = this.texts.length - 1; i >= 0; i--) { const p = this.texts[i]; p.t += dt; if (p.t > 1.4) this.texts.splice(i, 1); }
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 3) this.banner = null; }
    if (this.flash > 0) this.flash -= dt;
  },
  leaderDraw() {
    const p = this.pos[0], t = U.easeOut(this.animT);
    return { x: U.lerp(p.fx, p.x, t), y: U.lerp(p.fy, p.y, t) };
  },
  view() {
    const s = Game.mapScale(), ts = 16 * s;
    return { s, ts, ox: Math.round(Game.W / 2 - (this.cam.x + 0.5) * ts), oy: Math.round(Game.H / 2 - (this.cam.y + 0.5) * ts) };
  },
  float(x, y, text, color) { this.texts.push({ x, y, text, color, t: 0 }); },
  sparkle(x, y, color, n) {
    for (let i = 0; i < n; i++) this.fx.push({ x, y, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3 - 0.5, t: 0, life: 0.5 + Math.random() * 0.6, color });
  },
  render(c) {
    const W = Game.W, H = Game.H;
    c.fillStyle = '#07050b'; c.fillRect(0, 0, W, H);
    if (!this.map) return;
    const m = this.map, v = this.view(), ts = v.ts, s = v.s, T = this.tiles, th = this.theme, t = Game.time, FL = Art.floors(this.ti), cs = s / 3;
    const x0 = Math.max(0, Math.floor(-v.ox / ts)), y0 = Math.max(0, Math.floor(-v.oy / ts));
    const x1 = Math.min(m.w - 1, Math.ceil((W - v.ox) / ts)), y1 = Math.min(m.h - 1, Math.ceil((H - v.oy) / ts));
    // tiles
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = x + y * m.w;
      if (!this.explored[i]) continue;
      const sx = v.ox + x * ts, sy = v.oy + y * ts;
      if (m.tiles[i] === 1) {
        const h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
        const hh = h >>> 0;
        const fv = hh % 100 < 72 ? hh % 3 : 3 + ((hh >>> 7) % 7);
        c.drawImage(FL[fv], sx, sy, ts, ts);
        if (!this.isFloor(x, y - 1)) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(sx, sy, ts, s * 3); }
        const dd = m.decor[i];
        if (dd) c.drawImage(T.decos[th.deco[(dd - 1) % th.deco.length]], sx, sy + s * 2, ts, ts);
      } else {
        const wm = this.wallMask(x, y);
        if (wm >= 0) c.drawImage(BrickWalls.get(this.ti, wm), sx, sy, ts, ts);
      }
    }
    // entities (non-monster)
    const lp = this.leaderDraw();
    const drawList = [];
    for (const e of m.ents) {
      const i = this.idx(e.x, e.y);
      const known = this.explored[i] || (e.type === 'chest' && this.has('prowler')) || (e.type === 'stairs' && this.has('arcanist'));
      if (!known) continue;
      if (e.type === 'monster' && !this.visible[i]) continue;
      if (e.type === 'trap' && e.hidden) continue;
      let ex = e.x, ey = e.y;
      if (e.type === 'monster' && e.mt != null && e.mt < 1) { ex = U.lerp(e.fx, e.x, U.easeOut(e.mt)); ey = U.lerp(e.fy, e.y, U.easeOut(e.mt)); }
      drawList.push({ y: ey + (e.type === 'monster' || e.type === 'recruit' ? 0.02 : -0.5), fn: () => this.drawEnt(c, e, v.ox + ex * ts, v.oy + ey * ts, ts, s, t, !this.visible[i]) });
    }
    // squad: up to six heroes follow the leader's trail, walking when moving
    const alive = this.partyAlive();
    const moving = this.animT < 1;
    for (let i = alive.length - 1; i >= 0; i--) {
      const p = this.pos[i], tt = U.easeOut(this.animT);
      const px = U.lerp(p.fx, p.x, tt), py = U.lerp(p.fy, p.y, tt);
      if (i > 0 && p.x === this.pos[0].x && p.y === this.pos[0].y && p.fx === p.x && p.fy === p.y) continue;
      const u = alive[i];
      const flip = i === 0 ? (this.lastDx || 1) < 0 : p.x < p.fx || (p.x === p.fx && (this.lastDx || 1) < 0);
      drawList.push({ y: py + 0.01 * (6 - i), fn: () => {
        const cx = v.ox + px * ts + ts / 2, cy = v.oy + py * ts + ts - s * 2;
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(cx, cy, ts * 0.3, s * 2, 0, 0, Math.PI * 2); c.fill();
        const key = Art.heroKey(u);
        Art.drawChar(c, key, moving || this.walkT > 0 ? (Art.has(key, 'walk') ? 'walk' : 'run') : 'idle', t + i * 0.37, cx, cy, cs * 0.9, flip);
      } });
    }
    drawList.sort((a, b) => a.y - b.y);
    for (const d of drawList) d.fn();
    // fog for remembered-but-not-visible tiles
    c.fillStyle = 'rgba(5,3,10,0.55)';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = x + y * m.w;
      if (this.explored[i] && !this.visible[i]) c.fillRect(v.ox + x * ts, v.oy + y * ts, ts, ts);
    }
    // dynamic lighting: a darkness layer with holes punched by the lantern, torches and braziers
    const lx = v.ox + (lp.x + 0.5) * ts, ly = v.oy + (lp.y + 0.5) * ts;
    this.drawLighting(c, v, lx, ly, t);
    // particles & texts
    for (const p of this.fx) {
      c.globalAlpha = 1 - p.t / p.life; c.fillStyle = p.color;
      c.fillRect(v.ox + p.x * ts - s / 2, v.oy + p.y * ts - s / 2, s, s);
    }
    c.globalAlpha = 1;
    c.textAlign = 'center'; c.font = `bold ${Math.max(13, s * 5)}px "Pixelify Sans", monospace`;
    for (const p of this.texts) {
      const a = p.t < 1 ? 1 : 1 - (p.t - 1) / 0.4;
      c.globalAlpha = Math.max(0, a);
      const yy = v.oy + p.y * ts - p.t * ts * 0.8;
      c.fillStyle = '#000'; c.fillText(p.text, v.ox + p.x * ts + 1, yy + 1);
      c.fillStyle = p.color; c.fillText(p.text, v.ox + p.x * ts, yy);
    }
    c.globalAlpha = 1;
    this.drawMinimap(c);
    if (this.banner) {
      const bt = this.banner.t, a = bt < 0.4 ? bt / 0.4 : bt > 2.3 ? Math.max(0, 1 - (bt - 2.3) / 0.7) : 1;
      c.globalAlpha = a;
      c.fillStyle = 'rgba(8,5,14,0.7)'; c.fillRect(0, H * 0.28 - 44, W, 88);
      c.textAlign = 'center';
      c.font = `bold ${Math.max(26, s * 11)}px "Pixelify Sans", monospace`; c.fillStyle = '#f0e6d0';
      c.fillText(this.banner.title, W / 2, H * 0.28 + 2);
      c.font = `${Math.max(15, s * 6)}px "Pixelify Sans", monospace`; c.fillStyle = th.light;
      c.fillText(this.banner.sub, W / 2, H * 0.28 + 30);
      c.globalAlpha = 1;
    }
    if (this.flash > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(0.5, this.flash)})`; c.fillRect(0, 0, W, H); }
    if (this.fade) {
      const a = this.fade.dir > 0 ? this.fade.t : 1 - this.fade.t;
      c.fillStyle = `rgba(0,0,0,${U.clamp(a, 0, 1)})`; c.fillRect(0, 0, W, H);
    }
  },
  drawLighting(c, v, lx, ly, t) {
    const W = Game.W, H = Game.H, ts = v.ts;
    if (!this.lightCv || this.lightCv.width !== W || this.lightCv.height !== H) { this.lightCv = document.createElement('canvas'); this.lightCv.width = W; this.lightCv.height = H; }
    const L = this.lightCv.getContext('2d');
    L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, W, H);
    L.fillStyle = 'rgba(3,2,8,0.8)'; L.fillRect(0, 0, W, H);
    L.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => { const g = L.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); g.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = g; L.fillRect(x - r, y - r, r * 2, r * 2); };
    const fl = 1 + Math.sin(t * 7) * 0.02 + Math.sin(t * 13) * 0.015;
    hole(lx, ly, (this.sight() + 2) * ts * fl, 1);
    const warm = [];
    for (const e of this.map.ents) {
      if (e.type !== 'torch' && e.type !== 'brazier' && e.type !== 'waystone' && e.type !== 'shrine') continue;
      if (!this.explored[this.idx(e.x, e.y)] && !this.explored[this.idx(e.x, Math.min(this.map.h - 1, e.y + 1))]) continue;
      const x = v.ox + (e.x + 0.5) * ts, y = v.oy + (e.y + (e.type === 'torch' ? 0.9 : 0.5)) * ts;
      if (x < -ts * 5 || y < -ts * 5 || x > W + ts * 5 || y > H + ts * 5) continue;
      const r = (e.type === 'brazier' ? 3.6 : e.type === 'torch' ? 3.0 : 2.4) * ts * (1 + Math.sin(t * 9 + e.x * 3) * 0.04);
      hole(x, y, r, 0.85);
      if (e.type === 'torch' || e.type === 'brazier') warm.push([x, y, r]);
    }
    c.drawImage(this.lightCv, 0, 0);
    // warm additive glow from fires
    c.globalCompositeOperation = 'lighter';
    for (const [x, y, r] of warm) { const g = c.createRadialGradient(x, y, 0, x, y, r * 0.8); g.addColorStop(0, 'rgba(255,150,60,0.16)'); g.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    const g2 = c.createRadialGradient(lx, ly, 0, lx, ly, ts * 3); g2.addColorStop(0, 'rgba(255,200,130,0.10)'); g2.addColorStop(1, 'rgba(255,200,130,0)');
    c.fillStyle = g2; c.fillRect(lx - ts * 3, ly - ts * 3, ts * 6, ts * 6);
    c.globalCompositeOperation = 'source-over';
  },
  drawEnt(c, e, sx, sy, ts, s, t, remembered) {
    const cx = sx + ts / 2, by = sy + ts, cs = s / 3;
    switch (e.type) {
      case 'torch': {
        const im = Art.img['f:torch'], fr = Math.floor(t * 10 + e.x) % 6;
        if (im && im.width) c.drawImage(im, fr * 48, 0, 48, 48, Math.round(cx - ts * 0.75), Math.round(sy - ts * 0.15), Math.round(ts * 1.5), Math.round(ts * 1.5));
        break;
      }
      case 'brazier': {
        const im = Art.img['f:brazier'], fr = Math.floor(t * 10 + e.y) % 6;
        if (im && im.width) c.drawImage(im, fr * 48, 0, 48, 48, Math.round(cx - ts * 0.9), Math.round(by - ts * 1.6), Math.round(ts * 1.8), Math.round(ts * 1.8));
        break;
      }
      case 'pot': Art.drawProp(c, e.kind, cx, by - s * 2, e.kind === 'barrel2' || e.kind === 'crate' || e.kind === 'barrel' ? s * 0.8 : s * 1.1); break;
      case 'decor': Art.drawProp(c, e.kind, cx, by - s, s * 0.9, 0.95); break;
      case 'merchant': {
        Art.drawProp(c, 'table', cx + ts * 0.15, by, s * 0.75);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(cx - ts * 0.2, by - s * 2, ts * 0.3, s * 2, 0, 0, 7); c.fill();
        Art.drawChar(c, 'wanderer', 'idle', t, cx - ts * 0.25, by - s * 2, s / 3 * 0.9, false);
        c.fillStyle = '#f0c64e'; c.font = `bold ${s * 6}px "Pixelify Sans", monospace`; c.textAlign = 'center';
        c.fillText('$', cx - ts * 0.25, by - s * 2 - Art.height('wanderer') * s / 3 * 0.9 - s * 2 + Math.sin(t * 4) * s);
        break;
      }
      case 'stairs': {
        Art.drawProp(c, 'hatch', cx, by - s, ts / 24);
        c.strokeStyle = this.theme.light; c.lineWidth = Math.max(2, s * 0.7); c.globalAlpha = 0.35 + Math.sin(t * 3) * 0.3;
        c.strokeRect(sx + s * 2, sy + s * 2, ts - 4 * s, ts - 4 * s); c.globalAlpha = 1;
        break;
      }
      case 'chest':
        if (e.bonus && !e.opened) { c.globalAlpha = 0.25 + Math.sin(t * 3) * 0.15; c.fillStyle = '#7fb8ff'; c.beginPath(); c.arc(cx, by - s * 8, ts * 0.45, 0, 7); c.fill(); c.globalAlpha = 1; }
        Art.drawProp(c, e.opened ? 'chest_open' : 'chest', cx, by - s * 2, s * 0.8);
        if (!e.opened && !this.explored[this.idx(e.x, e.y)]) { c.globalAlpha = 0.5 + Math.sin(t * 4) * 0.4; c.fillStyle = '#f0c64e'; c.fillRect(cx - s / 2, sy - s * 2, s, s); c.globalAlpha = 1; }
        break;
      case 'gold':
        Art.drawProp(c, e.amt > 60 ? 'gold_big' : 'gold', cx, by - s * 2, s * 0.75);
        if (Math.sin(t * 3 + e.x) > 0.9) { c.fillStyle = '#fff'; c.fillRect(cx + s, by - s * 9, s, s); }
        break;
      case 'item': {
        const ic = Icons.img(e.item);
        const bob = Math.sin(t * 3) * s;
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(cx, by - s * 3, ts * 0.25, s * 1.2, 0, 0, 7); c.fill();
        if (ic) c.drawImage(ic, Math.round(cx - ts * 0.35), Math.round(by - s * 4 - ts * 0.7 + bob), Math.round(ts * 0.7), Math.round(ts * 0.7));
        break;
      }
      case 'trap': Sprites.draw(c, Sprites.obj('trap', e.sprung ? { w: '#8a3a3a', m: '#5a2a2a' } : null), cx, by, Math.round(s * 1.33)); break;
      case 'shrine':
        Art.drawProp(c, 'shrine', cx, by - s, ts / 32, e.used ? 0.5 : 1);
        if (!e.used) {
          c.globalAlpha = 0.3 + Math.sin(t * 3) * 0.2; c.fillStyle = '#c08aff'; c.beginPath(); c.arc(cx, by - ts * 0.6, ts * 0.35, 0, 7); c.fill(); c.globalAlpha = 1;
          c.fillStyle = '#f0e0ff'; c.fillRect(cx - s, by - ts * 0.6 - s - Math.sin(t * 2) * s * 2, s * 2, s * 2);
        }
        break;
      case 'waystone':
        Art.drawProp(c, 'waystone', cx, by - s, ts / 32);
        c.globalAlpha = 0.25 + Math.sin(t * 2.5) * 0.15; c.fillStyle = '#7fe6ff'; c.beginPath(); c.arc(cx, sy + ts / 2, ts * 0.6, 0, 7); c.fill();
        for (let k = 0; k < 3; k++) { const ph = (t * 0.7 + k / 3) % 1; c.globalAlpha = 1 - ph; c.fillStyle = '#c8f6ff'; c.fillRect(cx - ts * 0.3 + k * ts * 0.3, by - s * 4 - ph * ts, s, s); }
        c.globalAlpha = 1; break;
      case 'spring': {
        c.fillStyle = e.used ? '#2a3a4a' : '#2a6a9a'; c.beginPath(); c.ellipse(cx, sy + ts * 0.62, ts * 0.42, ts * 0.26, 0, 0, 7); c.fill();
        c.fillStyle = e.used ? '#3a4a5a' : '#5ac0f0'; c.beginPath(); c.ellipse(cx, sy + ts * 0.6, ts * 0.32, ts * 0.17, 0, 0, 7); c.fill();
        if (!e.used) { c.fillStyle = '#e0f8ff'; const k = (t * 2 + e.x) % 1; c.globalAlpha = 1 - k; c.fillRect(cx - s * 2 + k * s * 4, sy + ts * 0.55 - k * s * 3, s, s); c.globalAlpha = 1; }
        break;
      }
      case 'recruit': {
        const key = HERO_ART[e.cls][e.look % HERO_ART[e.cls].length];
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(cx, by - s * 2, ts * 0.3, s * 2, 0, 0, 7); c.fill();
        Art.drawChar(c, key, 'idle', t, cx, by - s * 2, cs, true);
        c.fillStyle = '#f0c64e'; c.font = `bold ${s * 7}px "Pixelify Sans", monospace`; c.textAlign = 'center';
        c.fillText('?', cx, by - s * 2 - Art.height(key) * cs - s * 2 + Math.sin(t * 4) * s);
        break;
      }
      case 'monster': {
        const def = MONSTERS[e.pack[0]];
        const sc = cs * (e.boss ? 1.5 : 1);
        if (e.elite) { c.globalAlpha = 0.35 + Math.sin(t * 5) * 0.15; c.fillStyle = '#f0c64e'; c.beginPath(); c.ellipse(cx, by - s * 2, ts * 0.55, s * 4, 0, 0, 7); c.fill(); c.globalAlpha = 1; }
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(cx, by - s * 2, ts * 0.32 * (e.boss ? 1.8 : 1), s * 2, 0, 0, 7); c.fill();
        Art.drawChar(c, def.art, 'idle', t + e.x * 0.31, cx, by - s * 2, sc, true);
        const top = by - s * 2 - Art.height(def.art) * sc;
        if (e.pack.length > 1) {
          const bx = cx + ts * 0.42, byy = top + s * 3;
          c.fillStyle = '#1a1020'; c.beginPath(); c.arc(bx, byy, s * 3, 0, 7); c.fill();
          c.fillStyle = '#e0473d'; c.beginPath(); c.arc(bx, byy, s * 2.4, 0, 7); c.fill();
          c.fillStyle = '#fff'; c.font = `bold ${s * 4}px "Pixelify Sans", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(e.pack.length, bx, byy + 0.5); c.textBaseline = 'alphabetic';
        }
        if (e.stun > 0) { c.fillStyle = '#9ad0ff'; c.font = `bold ${s * 5}px "Pixelify Sans", monospace`; c.textAlign = 'center'; c.fillText('z', cx - ts * 0.3, top - Math.sin(t * 3) * s); }
        else if (e.alert && !e.boss) { c.fillStyle = '#ff5a4a'; c.font = `bold ${s * 6}px "Pixelify Sans", monospace`; c.textAlign = 'center'; c.fillText('!', cx, top - s); }
        break;
      }
    }
  },
  // -1 = solid rock (not drawn); otherwise bitmask of exposed edges: 1 N, 2 E, 4 S (front lip), 8 W
  wallMask(x, y) {
    const nearFloor = (xx, yy) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.isFloor(xx + dx, yy + dy)) return true; return false; };
    if (!nearFloor(x, y)) return -1;
    const blk = (xx, yy) => xx >= 0 && yy >= 0 && xx < this.map.w && yy < this.map.h && !this.isFloor(xx, yy) && nearFloor(xx, yy);
    return (blk(x, y - 1) ? 0 : 1) | (blk(x + 1, y) ? 0 : 2) | (this.isFloor(x, y + 1) ? 4 : 0) | (blk(x - 1, y) ? 0 : 8);
  },
  drawMinimap(c) {
    const m = this.map;
    const big = this.bigMap;
    const k = big ? Math.max(4, Math.floor(Math.min(Game.W * 0.8 / m.w, Game.H * 0.7 / m.h))) : (Game.W < 700 ? 2 : 3);
    const mw = m.w * k, mh = m.h * k;
    const ox = big ? Math.round((Game.W - mw) / 2) : Game.W - mw - 12, oy = big ? Math.round((Game.H - mh) / 2) : 12;
    if (big) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 0, Game.W, Game.H); }
    c.fillStyle = 'rgba(10,7,16,0.82)'; c.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
    c.strokeStyle = '#3a2f4f'; c.lineWidth = 2; c.strokeRect(ox - 4, oy - 4, mw + 8, mh + 8);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const i = x + y * m.w;
      if (!this.explored[i] || m.tiles[i] !== 1) continue;
      c.fillStyle = this.visible[i] ? '#8a8098' : '#4a4258';
      c.fillRect(ox + x * k, oy + y * k, k, k);
    }
    for (const e of m.ents) {
      const i = this.idx(e.x, e.y);
      let col = null;
      if (e.type === 'stairs' && (this.explored[i] || this.has('arcanist'))) col = '#7fe6ff';
      else if (e.type === 'waystone' && this.explored[i]) col = '#7fe6ff';
      else if (e.type === 'chest' && !e.opened && (this.explored[i] || this.has('prowler'))) col = '#f0c64e';
      else if (e.type === 'monster' && this.visible[i]) col = '#ff4a4a';
      else if ((e.type === 'spring' && !e.used || e.type === 'shrine' && !e.used || e.type === 'recruit') && this.explored[i]) col = '#c08aff';
      if (col) { c.fillStyle = col; c.fillRect(ox + e.x * k - (k > 2 ? 1 : 0), oy + e.y * k - (k > 2 ? 1 : 0), k + (k > 2 ? 2 : 0), k + (k > 2 ? 2 : 0)); }
    }
    c.fillStyle = Math.sin(Game.time * 8) > 0 ? '#ffffff' : '#6fdc6a';
    c.fillRect(ox + this.px * k - 1, oy + this.py * k - 1, k + 2, k + 2);
    if (big) {
      c.fillStyle = '#f0e6d0'; c.font = '16px "Pixelify Sans", monospace'; c.textAlign = 'center';
      c.fillText(`${this.dg.name} · Floor ${G.dive.floor}/${this.dg.floors}   (M or click to close)`, Game.W / 2, oy - 14);
    }
  },
};

const BLESSINGS = {
  might: { name: 'Blessing of Might', desc: '+15% ATK and MAG' },
  ward: { name: 'Blessing of Warding', desc: '+25% DEF' },
  haste: { name: 'Blessing of Haste', desc: '+15% SPD' },
  vigor: { name: 'Blessing of Vigor', desc: '+15% max HP' },
  fortune: { name: 'Blessing of Fortune', desc: '+10% crit chance' },
};

function showVictory() {
  Sound.play('win');
  UI.modal({
    title: '★ The Deep is Conquered ★', dismissable: false, body: `
      <p>With the Pale Countess destroyed, ${U.esc(G.guildName)} becomes legend. Bards will sing of this dive for generations.</p>
      <div class="stat-grid">
        <div class="st"><span>Days</span><b>${G.day}</b></div><div class="st"><span>Dives</span><b>${G.stats.dives}</b></div>
        <div class="st"><span>Monsters</span><b>${G.stats.kills}</b></div><div class="st"><span>Bosses</span><b>${G.stats.bosses}</b></div>
        <div class="st"><span>Gold earned</span><b>${G.stats.goldEarned}</b></div><div class="st"><span>Wipes</span><b>${G.stats.wipes}</b></div>
      </div>
      <p class="dim">Every dungeon stays open for loot runs. Keep pushing your squad, forge legendary gear, and chase Legendary fame.</p>`,
    buttons: [{ label: 'Onward!', cls: 'primary' }],
  });
}
