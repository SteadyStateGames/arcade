'use strict';
// ---------- CraftPix art: loading, animation and portraits ----------
const HERO_ART = {
  vanguard: ['knight1', 'knight2', 'knight3'],
  duelist: ['samurai', 'commander', 'warrior2'],
  ranger: ['archer'],
  arcanist: ['firewiz', 'lightmage'],
  cleric: ['wanderer'],
  prowler: ['kunoichi', 'monk', 'peasant'],
};
const PROPS = ['chest', 'chest_open', 'gold', 'gold_big', 'hatch', 'barrel', 'vase', 'vase2', 'crate', 'shrine', 'waystone', 'spring', 'spring_used', 'roots', 'roots2', 'flask', 'flask2', 'shelf', 'table', 'pod', 'pot', 'pot2', 'barrel2'];
const FLOOR_TILES = [20, 21, 22, 45, 46, 73, 74, 94, 95, 107];
const ICON_KEYS = ['potion', 'elixir', 'feather', 'bomb', 'smoke', 'scroll', 'Sword', 'Axe', 'Spear', 'Dagger', 'Mace', 'Bow', 'Staff', 'Wand', 'Plate', 'Mail', 'Leathers', 'Robes', 'Ring', 'Amulet', 'Talisman', 'Band', 'Charm'];
const ANIM_FPS = { idle: 8, attack: 14, attack2: 14, attack3: 14, hurt: 12, dead: 10, skill: 14, walk: 10, run: 13 };

const Art = {
  img: {}, white: {}, ready: false,
  load(onDone, onProgress) {
    const list = [];
    for (const k in CHAR_ART) for (const a in CHAR_ART[k].anims) list.push([`c:${k}:${a}`, `assets/chars/${k}/${a}.png`]);
    for (const p of PROPS) list.push([`p:${p}`, `assets/props/${p}.png`]);
    for (const n of FLOOR_TILES) list.push([`t:${n}`, `assets/tiles/floor_${n}.png`]);
    for (const n of ICON_KEYS) list.push([`i:${n}`, `assets/icons/${n}.png`]);
    for (const n of ['mossy', 'crystal', 'ember', 'abyss']) list.push([`b:${n}`, `assets/bg/${n}.png`]);
    list.push(['b:throne', 'assets/bg/throne.jpg']);
    for (const k of ARENA_KEYS) list.push([`a:${k}`, `assets/arenas/${k}.jpg`]);
    for (const k in FX_ART) list.push([`f:${k}`, `assets/fx/${k}.png`]);
    for (const k of ['wall_ledge', 'wall_brick', 'wall_brick2', 'wall_top']) list.push([`w:${k}`, `assets/tiles/${k}.png`]);
    let left = list.length;
    const done = () => { left--; onProgress && onProgress(1 - left / list.length); if (left === 0) { this.ready = true; onDone(); } };
    for (const [key, src] of list) {
      const im = new Image();
      let tries = 0;
      im.onload = done;
      im.onerror = () => { if (++tries <= 3) setTimeout(() => { im.src = src + '?r=' + tries; }, 250 * tries); else { console.warn('missing art', src); done(); } };
      im.src = src; this.img[key] = im;
    }
  },
  heroKey(u) { const l = HERO_ART[u.cls]; return l[(u.look || 0) % l.length]; },
  has(key, anim) { return !!(CHAR_ART[key] && CHAR_ART[key].anims[anim]); },
  frames(key, anim) { return CHAR_ART[key].anims[anim].n; },
  dur(key, anim) { return this.has(key, anim) ? this.frames(key, anim) / (ANIM_FPS[anim] || 10) : 0; },
  height(key) { const b = CHAR_ART[key].box; return b[3] - b[1]; },
  width(key) { const b = CHAR_ART[key].box; return b[2] - b[0]; },
  whiteSheet(id) {
    if (this.white[id]) return this.white[id];
    const im = this.img[id]; if (!im || !im.width) return im;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return (this.white[id] = c);
  },
  // draw character: x = center of body, foot = ground y. t = seconds into anim. loop=false clamps to last frame.
  drawChar(ctx, key, anim, t, x, foot, scale, flip, opt) {
    opt = opt || {};
    const C = CHAR_ART[key]; if (!C) return;
    if (!C.anims[anim]) anim = anim === 'skill' || anim === 'attack2' || anim === 'attack3' ? 'attack' : anim === 'run' ? (C.anims.walk ? 'walk' : 'idle') : anim === 'walk' ? (C.anims.run ? 'run' : 'idle') : 'idle';
    const n = C.anims[anim].n;
    let i = Math.floor(t * (ANIM_FPS[anim] || 10));
    i = opt.loop === false ? Math.min(n - 1, Math.max(0, i)) : ((i % n) + n) % n;
    const id = `c:${key}:${anim}`;
    const im = opt.white ? this.whiteSheet(id) : this.img[id];
    if (!im || !(im.naturalWidth || im.width)) return;
    const S = C.size, b = C.box, cx = (b[0] + b[2]) / 2;
    const w = S * scale;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    ctx.translate(Math.round(x), Math.round(foot));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, i * S, 0, S, S, Math.round(-cx * scale), Math.round(-b[3] * scale), w, w);
    ctx.restore();
  },
  prop(name) { return this.img['p:' + name]; },
  _bgs: {},
  bg(name, tint) {
    const key = name + (tint || '');
    if (this._bgs[key]) return this._bgs[key];
    const im = this.img['b:' + name]; if (!im || !im.width) return null;
    if (!tint) return (this._bgs[key] = im);
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, c.width, c.height);
    return (this._bgs[key] = c);
  },
  drawProp(ctx, name, x, foot, scale, alpha) {
    const im = this.prop(name); if (!im || !im.width) return;
    ctx.save(); if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.drawImage(im, Math.round(x - im.width * scale / 2), Math.round(foot - im.height * scale), im.width * scale, im.height * scale);
    ctx.restore();
  },
  // CSS-cropped portrait (works from file:// too, no canvas readback)
  portraitHtml(key, px) {
    const C = CHAR_ART[key]; if (!C) return '';
    const [x, y, side] = C.portrait, k = px / side, n = C.anims.idle.n;
    return `<span class="portrait" style="width:${px}px;height:${px}px;background-image:url(assets/chars/${key}/idle.png);background-size:${Math.round(n * C.size * k)}px ${Math.round(C.size * k)}px;background-position:${-Math.round(x * k)}px ${-Math.round(y * k)}px"></span>`;
  },
  // portrait data URL: head-and-shoulders crop of idle frame 0
  _portraits: {},
  portrait(key) {
    if (this._portraits[key]) return this._portraits[key];
    const C = CHAR_ART[key], im = this.img[`c:${key}:idle`];
    if (!C || !im || !im.width) return '';
    const b = C.box, h = b[3] - b[1], w = b[2] - b[0];
    const side = Math.max(24, Math.min(Math.round(h * 0.62), 56));
    // find visual center of the top part of the sprite
    const tmp = document.createElement('canvas'); tmp.width = C.size; tmp.height = C.size;
    const tx = tmp.getContext('2d'); tx.drawImage(im, 0, 0, C.size, C.size, 0, 0, C.size, C.size);
    const data = tx.getImageData(0, b[1], C.size, side).data;
    let sx = 0, cnt = 0;
    for (let y = 0; y < side; y++) for (let x = 0; x < C.size; x++) if (data[(y * C.size + x) * 4 + 3] > 20) { sx += x; cnt++; }
    const cx = cnt ? sx / cnt : (b[0] + b[2]) / 2;
    const c = document.createElement('canvas'); c.width = side * 4; c.height = side * 4;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(im, Math.round(cx - side / 2), Math.max(0, b[1] - 2), side, side, 0, 0, side * 4, side * 4);
    return (this._portraits[key] = c.toDataURL());
  },
  // tinted floor tiles per theme (cached)
  _floors: {},
  floors(ti) {
    if (this._floors[ti]) return this._floors[ti];
    const tint = THEMES[ti].tint;
    const out = FLOOR_TILES.map(n => {
      const im = this.img['t:' + n];
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      const x = c.getContext('2d');
      if (!im || !im.naturalWidth) { x.fillStyle = '#5a6684'; x.fillRect(0, 0, 16, 16); x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, 16, 16); return c; }
      x.drawImage(im, 0, 0);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, 16, 16);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
      return c;
    });
    return (this._floors[ti] = out);
  },
};

const Icons = {
  img(key) { const im = Art.img['i:' + key]; return im && im.width ? im : null; },
  html(key, size, cls) { return `<img class="pix icon ${cls || ''}" src="assets/icons/${key}.png" width="${size || 24}" height="${size || 24}" alt="">`; },
  item(it, size) { return this.html(it.kind, size, 'r' + it.rarity); },
};
