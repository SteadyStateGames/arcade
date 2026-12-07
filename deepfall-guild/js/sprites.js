'use strict';
// ---------- Pixel-art sprites (authored 12x12, auto-outlined) ----------
const OUTLINE = '#120c18';

const SPR = {
  // ---- Heroes ----
  vanguard: [
    '....nmmn....',
    '...nmwwmn...',
    '...mwmmmm...',
    '...messem...',
    '...nmmmmn..w',
    '.gg.mccm..w.',
    'gccgmmmmmo..',
    'gccgmwwmm...',
    'gccgmmmmm...',
    '.gg.nmmn....',
    '....nn.nn...',
    '....ll.ll...',
  ],
  duelist: [
    '............',
    '....hhhh....',
    '...cccccc...',
    '..c.hssssh..',
    '...hsesesh..',
    '....ssss....',
    '...baaaab...',
    '..sbaccabs.w',
    '.w.baaaab.w.',
    'w..bbbbbb...',
    '....l..l....',
    '...ll..ll...',
  ],
  ranger: [
    '....aaaa....',
    '...aaaaaa...',
    '..aaaaaaaa..',
    '..abssssba..',
    '..asesessa..',
    '...assssa.o.',
    '...baaaab..o',
    '..sbaccabs.o',
    '...baaaab..o',
    '...bbbbbb.o.',
    '....l..l....',
    '...ll..ll...',
  ],
  arcanist: [
    '..........t.',
    '......a..tyt',
    '.....aaa..t.',
    '....acaa..o.',
    '..aaaaaaaao.',
    '...hseseh.o.',
    '...hssssh.o.',
    '...aaccaaso.',
    '..aaaccaaao.',
    '..abaccabao.',
    '..bbbbbbbbo.',
    '...l....l.o.',
  ],
  cleric: [
    '..........g.',
    '....hhhh.ggg',
    '...hhgghh.g.',
    '...hssssh.o.',
    '...hseseh.o.',
    '....ssss..o.',
    '...yyyyyy.o.',
    '..syyccyyso.',
    '..yyyccyyyo.',
    '..yyyccyyyo.',
    '..bbbbbbbbo.',
    '...l....l.o.',
  ],
  prowler: [
    '............',
    '....aaaa....',
    '...aaaaaa...',
    '..aabbbbaa..',
    '..abcbbcba..',
    '..aabbbbaa.w',
    '...aaaaaa.w.',
    '..saalgaas..',
    '...aaaaaa...',
    '...bbbbbb...',
    '....l..l....',
    '...ll..ll...',
  ],
  // ---- Monsters ----
  slime: [
    '............',
    '............',
    '............',
    '.....aa.....',
    '....aaaa....',
    '...ayaaaa...',
    '..ayaaaaaa..',
    '..aaeaaeaa..',
    '.aaaaccaaaa.',
    '.aaaaaaaaaa.',
    '.bbaaaaaabb.',
    '..bbbbbbbb..',
  ],
  bat: [
    '............',
    '............',
    'a....bb....a',
    'aa..baab..aa',
    'aaa.aaaa.aaa',
    'aaaaacaacaaa',
    'abaaaaaaaaba',
    'b.baayyaab.b',
    '...baaaab...',
    '....b..b....',
    '............',
    '............',
  ],
  skeleton: [
    '....aaaa....',
    '...aaaaaa...',
    '...acaaca...',
    '...aaaaaa...',
    '....abab....',
    '...b.aa.b..d',
    '..a.aaaa.a.d',
    '..a.abba.ad.',
    '....aaaa....',
    '....a..a....',
    '....a..a....',
    '...aa..aa...',
  ],
  spider: [
    '............',
    '............',
    '............',
    '....aaaa....',
    '...aaaaaa...',
    'b.aacaacaa.b',
    '.baaaaaaaab.',
    'b.baaddaab.b',
    '.b.bbaabb.b.',
    'b..b....b..b',
    '............',
    '............',
  ],
  eye: [
    '............',
    '....aaaa....',
    '..aaaaaaaa..',
    '.aayyyyyyaa.',
    '.ayyyccyyya.',
    'aayyceecyyaa',
    'aayyceecyyaa',
    '.ayyyccyyya.',
    '.aayyyyyyaa.',
    '..aaaaaaaa..',
    '...b.bb.b...',
    '..b..b..b...',
  ],
  golem: [
    '............',
    '...aaaaaa...',
    '..abaaaaba..',
    '..aacaacaa..',
    '..abaaaaba..',
    'aaaaaaaaaaaa',
    'aabaaddaabaa',
    'aab.adda.baa',
    'aa..aaaa..aa',
    '....abba....',
    '...aa..aa...',
    '..bbb..bbb..',
  ],
  imp: [
    '.b........b.',
    '..b.aaaa.b..',
    '...aaaaaa...',
    '..aacaacaa..',
    '..aaaaaaaa..',
    '...ayyyya...',
    'dd.aaaaaa.dd',
    'ddaabaabaadd',
    '.d.aaaaaa.d.',
    '...ab..ba...',
    '...a....a..b',
    '..aa....aab.',
  ],
  shroom: [
    '............',
    '....aaaa....',
    '..aaayaaaa..',
    '.aayaaaayaa.',
    'aaaaaayaaaaa',
    'bbbbbbbbbbbb',
    '...yyyyyy...',
    '...yeyyey...',
    '...yyccyy...',
    '..yyyyyyyy..',
    '..yyyyyyyy..',
    '...dddddd...',
  ],
  // ---- Objects ----
  chest: [
    '............',
    '............',
    '............',
    '..pppppppp..',
    '.poooooooop.',
    '.gggggggggg.',
    '.poooggooop.',
    '.poooggooop.',
    '.poooooooop.',
    '.pppppppppp.',
    '............',
    '............',
  ],
  chestOpen: [
    '............',
    '............',
    '..pppppppp..',
    '.peeeeeeeep.',
    '.peeeeeeeep.',
    '.gggggggggg.',
    '.poooggooop.',
    '.poooggooop.',
    '.poooooooop.',
    '.pppppppppp.',
    '............',
    '............',
  ],
  gold: [
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '......y.....',
    '.....gg.....',
    '...gggygg...',
    '..ggggggyg..',
    '..pggggggp..',
    '............',
  ],
  shrine: [
    '.....cc.....',
    '....cyyc....',
    '.....cc.....',
    '....nmmn....',
    '.....mm.....',
    '.....mm.....',
    '.....mn.....',
    '.....mn.....',
    '....nmmn....',
    '...nmmmmn...',
    '..nnnnnnnn..',
    '............',
  ],
  waystone: [
    '....nmmn....',
    '...nmmmmn...',
    '...mmccmm...',
    '...mcmmcm...',
    '...mmccmm...',
    '...mmmmmn...',
    '...mmcmmn...',
    '...mmcmmn...',
    '...mccmmn...',
    '..nmmmmmmn..',
    '.nnnnnnnnnn.',
    '............',
  ],
  trap: [
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '..w..w..w...',
    '..m..m..m...',
    '.wmwwmwwmw..',
    '.nnnnnnnnn..',
    '............',
    '............',
  ],
  potion: [
    '............',
    '....nn......',
    '....oo......',
    '...yaay.....',
    '..yaaaay....',
    '..aaaaaa....',
    '..abaaba....',
    '...aaaa.....',
    '............',
    '............',
    '............',
    '............',
  ],
  crown: [
    'g..g..g',
    'ggggggg',
    'gcgygcg',
  ],
};

const HERO_PAL_BASE = {
  s: '#f1c29c', e: '#1b1424', y: '#efeadf', m: '#9aa3b5', w: '#e3e9f2', n: '#5b6275',
  o: '#8a5a33', g: '#e8bf4f', l: '#4a3428', t: '#7fe6ff',
};
const HERO_CLASS_PAL = {
  vanguard: {},
  duelist: { a: '#8a5a3c', b: '#573427' },
  ranger: { a: '#3f7d3a', b: '#28522a' },
  arcanist: { a: '#5a3d8f', b: '#3a2763' },
  cleric: { b: '#b89d5e' },
  prowler: { a: '#3c4057', b: '#24263a' },
};
const ACCENTS = ['#d0473d', '#3d7fd0', '#3dbf6a', '#e0a83d', '#a64fd6', '#3dc4c9', '#e0713a', '#d04e9a'];
const HAIRS = ['#3b2a20', '#7a4a25', '#d9b46a', '#a13a28', '#2b2b33', '#cfcfd8', '#5a3b6e'];

const OBJ_PAL = {
  o: '#9a6638', p: '#5e3a20', g: '#f0c64e', y: '#fff5c0', e: '#24160e',
  n: '#4a4e5e', m: '#7d8496', w: '#d9dee8', c: '#7fe6ff', a: '#e0473d', b: '#a02a22',
};

const Sprites = {
  cache: new Map(),
  // Build a canvas (14x14 for 12x12 art: 1px outline padding) from rows + palette.
  build(rows, pal, opt) {
    opt = opt || {};
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w + 2; c.height = h + 2;
    const x = c.getContext('2d');
    const solid = [];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const ch = rows[j][i];
        if (ch === '.' || ch === undefined) continue;
        const col = pal[ch];
        if (!col) continue;
        solid.push([i, j]);
        x.fillStyle = opt.white ? '#ffffff' : col;
        x.fillRect(i + 1, j + 1, 1, 1);
      }
    }
    if (!opt.noOutline) {
      const d = x.getImageData(0, 0, c.width, c.height);
      const a = (i, j) => (i < 0 || j < 0 || i >= c.width || j >= c.height) ? 0 : d.data[(j * c.width + i) * 4 + 3];
      x.fillStyle = opt.white ? '#ffffff' : OUTLINE;
      for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
        if (a(i, j)) continue;
        if (a(i - 1, j) || a(i + 1, j) || a(i, j - 1) || a(i, j + 1)) x.fillRect(i, j, 1, 1);
      }
    }
    return c;
  },
  get(key, rowsKey, pal, opt) {
    let c = this.cache.get(key);
    if (!c) { c = this.build(SPR[rowsKey], pal, opt); this.cache.set(key, c); }
    return c;
  },
  heroPal(unit) {
    const accent = ACCENTS[unit.look % ACCENTS.length];
    const hair = HAIRS[(unit.look * 7 + 3) % HAIRS.length];
    return Object.assign({}, HERO_PAL_BASE, { c: accent, h: hair }, HERO_CLASS_PAL[unit.cls]);
  },
  hero(unit, white) {
    const key = 'h:' + unit.cls + ':' + unit.look + (white ? ':w' : '');
    return this.get(key, unit.cls, this.heroPal(unit), { white });
  },
  monster(def, white) {
    const key = 'm:' + def.id + (white ? ':w' : '');
    let c = this.cache.get(key);
    if (!c) {
      const pal = Object.assign({ y: '#f2efe6', e: '#140c18' }, def.pal);
      c = this.build(SPR[def.spr], pal, { white });
      if (def.boss && !white) { // add crown
        const cr = this.build(SPR.crown, { g: '#f0c64e', c: '#e0473d', y: '#ffffff' });
        const big = document.createElement('canvas');
        big.width = c.width; big.height = c.height + 3;
        const bx = big.getContext('2d');
        bx.drawImage(c, 0, 3);
        bx.drawImage(cr, Math.floor((c.width - cr.width) / 2), 0);
        c = big;
      } else if (def.boss && white) {
        const big = document.createElement('canvas');
        big.width = c.width; big.height = c.height + 3;
        big.getContext('2d').drawImage(c, 0, 3);
        c = big;
      }
      this.cache.set(key, c);
    }
    return c;
  },
  obj(name, palOverride) {
    const key = 'o:' + name + (palOverride ? JSON.stringify(palOverride) : '');
    return this.get(key, name, Object.assign({}, OBJ_PAL, palOverride || {}));
  },
  // draw a sprite canvas centered-bottom at (x,y) with integer scale
  draw(ctx, spr, x, y, scale, flip, alpha) {
    const w = spr.width * scale, h = spr.height * scale;
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    if (flip) {
      ctx.translate(Math.round(x), 0); ctx.scale(-1, 1);
      ctx.drawImage(spr, Math.round(-w / 2), Math.round(y - h), w, h);
    } else {
      ctx.drawImage(spr, Math.round(x - w / 2), Math.round(y - h), w, h);
    }
    ctx.restore();
  },
  // data URL portrait for DOM usage
  url(spr, scale) {
    const key = spr; // canvas identity
    if (!this._urls) this._urls = new WeakMap();
    let m = this._urls.get(spr);
    if (!m) { m = {}; this._urls.set(spr, m); }
    if (!m[scale]) {
      const c = document.createElement('canvas');
      c.width = spr.width * scale; c.height = spr.height * scale;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(spr, 0, 0, c.width, c.height);
      m[scale] = c.toDataURL();
    }
    return m[scale];
  },
};
