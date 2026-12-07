'use strict';
// ---------- Core loop, scene switching, title screen ----------
const Game = {
  canvas: null, ctx: null, W: 0, H: 0, dpr: 1, scene: null, time: 0, last: 0, shake: 0,
  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    UI.init(); loadSettings();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    window.addEventListener('keydown', e => this.onKey(e, true));
    window.addEventListener('keyup', e => this.onKey(e, false));
    this.canvas.addEventListener('pointerdown', e => {
      Sound.init();
      if (UI.modalOpen()) return;
      const r = this.canvas.getBoundingClientRect();
      this.scene && this.scene.onPointer && this.scene.onPointer(e.clientX - r.left, e.clientY - r.top, e);
    });
    ['pointerdown', 'touchend', 'click'].forEach(ev => window.addEventListener(ev, () => Sound.init(), { capture: true }));
    // stop music and sound while the tab is hidden
    document.addEventListener('visibilitychange', () => {
      if (!Sound.ctx) return;
      if (document.hidden) { Sound.ctx.suspend(); if (Sound.bgm.el) Sound.bgm.el.pause(); }
      else Sound.init();
    });
    // buttons should not keep focus (Enter/Space are game keys)
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && !b.closest('.modal')) b.blur(); });
    window.addEventListener('blur', () => { if (this.scene && this.scene.onBlur) this.scene.onBlur(); });
    this.setScene(Loading);
    requestAnimationFrame(t => this.loop(t));
    Art.load(() => { if (this.scene === Loading) this.setScene(Title); }, p => { Loading.p = p; });
  },
  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.canvas.width = Math.floor(this.W * this.dpr); this.canvas.height = Math.floor(this.H * this.dpr);
    this.canvas.style.width = this.W + 'px'; this.canvas.style.height = this.H + 'px';
    if (this.scene && this.scene.onResize) this.scene.onResize();
  },
  setScene(s, arg) {
    if (this.scene && this.scene.exit) this.scene.exit();
    UI.clear();
    this.scene = s;
    s.enter(arg);
  },
  onKey(e, down) {
    if (down) Sound.init();
    const k = e.key;
    if (down && k === 'Escape' && UI.modalOpen()) { UI.escape(); e.preventDefault(); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k) && document.activeElement && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'SELECT') e.preventDefault();
    if (this.scene && this.scene.onKey) this.scene.onKey(k, down, e);
  },
  loop(t) {
    const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
    this.last = t; this.time += dt;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    requestAnimationFrame(tt => this.loop(tt));
    if (this.scene) try {
      this.scene.update && this.scene.update(dt);
      c.save();
      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 30);
        c.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }
      this.scene.render(c);
      c.restore();
    } catch (err) { c.restore(); if (!this._errLogged) { this._errLogged = true; console.error(err); } }
  },
  pixelScale() { return U.clamp(Math.round(Math.min(this.W / 330, this.H / 230)), 2, 4); },
  mapScale() { return this.W < 700 || this.H < 520 ? 2 : 3; },
};

// ---------- Loading Scene ----------
const Loading = {
  p: 0,
  enter() { },
  render(c) {
    const W = Game.W, H = Game.H;
    c.fillStyle = '#0d0912'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#f0c64e'; c.font = 'bold 28px "Pixelify Sans", monospace'; c.textAlign = 'center';
    c.fillText('DEEPFALL GUILD', W / 2, H / 2 - 24);
    c.fillStyle = '#2d2340'; c.fillRect(W / 2 - 150, H / 2, 300, 12);
    c.fillStyle = '#f0c64e'; c.fillRect(W / 2 - 150, H / 2, 300 * this.p, 12);
    c.fillStyle = '#9a8fae'; c.font = '15px "Pixelify Sans", monospace'; c.fillText('Loading…', W / 2, H / 2 + 40);
  },
};

// ---------- Title Scene ----------
const Title = {
  enter() {
    Sound.music('title');
    this.parts = [];
    for (let i = 0; i < 70; i++) this.parts.push({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 0.5, v: Math.random() * 0.04 + 0.01 });
    this.walkers = [];
    const cls = CLASS_IDS;
    for (let i = 0; i < 6; i++) this.walkers.push({ cls: cls[i], look: i * 9 + 2 });
    const box = U.el('div', 'title-screen');
    const has = Guild.hasSave() && Guild.load();
    box.innerHTML = `
      <div class="logo"><div class="logo-top">DEEPFALL</div><div class="logo-bot">GUILD</div></div>
      <div class="title-buttons"></div>`;
    const bb = box.querySelector('.title-buttons');
    if (has) {
      const c = U.el('button', 'btn primary big', 'Continue');
      c.onclick = () => { Sound.play('click'); Game.setScene(G.dive ? Dungeon : GuildScene, G.dive ? { resume: true } : null); };
      bb.appendChild(c);
    }
    const n = U.el('button', 'btn big' + (has ? ' ghost' : ' primary'), 'New Guild');
    n.onclick = () => {
      Sound.play('click');
      const go = () => { Guild.newGame(); Game.setScene(GuildScene, { intro: true }); };
      if (has) UI.confirm('Start over?', 'This will erase your current guild and all progress.', 'Erase & start', go);
      else go();
    };
    bb.appendChild(n);
    const h = U.el('button', 'btn ghost big', 'How to Play');
    h.onclick = () => { Sound.play('click'); showHowTo(); };
    bb.appendChild(h);
    UI.root.appendChild(box);
  },
  update(dt) {
    for (const p of this.parts) { p.y -= p.v * dt * 3; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); } }
  },
  render(c) {
    const W = Game.W, H = Game.H, t = Game.time;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120d1e'); g.addColorStop(0.6, '#1d1430'); g.addColorStop(1, '#2a1830');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // cave silhouettes
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = ['#1a1328', '#150f22', '#0e0a18'][layer];
      c.beginPath(); c.moveTo(0, H);
      const amp = 40 + layer * 30, base = H * (0.62 + layer * 0.12);
      for (let x = 0; x <= W + 20; x += 20) {
        const y = base + Math.sin(x * 0.011 + layer * 2 + t * 0.05 * (layer + 1)) * amp * 0.4 + Math.sin(x * 0.037 + layer) * amp * 0.3;
        c.lineTo(x, y);
      }
      c.lineTo(W, H); c.closePath(); c.fill();
      // stalactites
      c.beginPath();
      for (let x = -20; x <= W + 40; x += 46 + layer * 20) {
        const len = 30 + ((x * 7 + layer * 13) % 60) + layer * 20;
        c.moveTo(x, 0); c.lineTo(x + 14 + layer * 4, len); c.lineTo(x + 28 + layer * 8, 0);
      }
      c.fill();
    }
    // motes
    for (const p of this.parts) {
      c.fillStyle = `rgba(255,${200 + p.s * 20 | 0},140,${0.25 + p.s * 0.2})`;
      c.fillRect(p.x * W, p.y * H, p.s * 1.5, p.s * 1.5);
    }
    // the guild's heroes on one side, a monster pack on the other
    const y = H * 0.93, sc = H > 640 && W > 900 ? 2 : 1;
    const heroes = ['knight1', 'samurai', 'archer', 'firewiz', 'wanderer', 'kunoichi'];
    const gap = Math.min(W * 0.075, 110) * (sc === 2 ? 1 : 0.8);
    heroes.forEach((k, i) => Art.drawChar(c, k, 'idle', t + i * 0.3, W * 0.06 + i * gap + 40, y, sc, false));
    const mons = ['orcwar', 'gslime', 'skelwar', 'mino1'];
    mons.forEach((k, i) => Art.drawChar(c, k, 'idle', t + i * 0.45, W * 0.94 - i * gap - 40, y, sc, true));
    // lantern glow on the party
    const lx = W * 0.2;
    const rg = c.createRadialGradient(lx, y - 30, 10, lx, y - 30, 320);
    rg.addColorStop(0, 'rgba(255,200,120,0.18)'); rg.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, H);
  },
};

function showHowTo() {
  UI.modal({
    title: 'How to Play', wide: true, body: `
    <div class="howto">
      <p><b>Build a squad.</b> Hire divers at the Tavern (up to 10 on the roster) and field 4 of them, rising to 5 and 6 as your fame grows. The front row charges in; the back row shoots and casts from safety.</p>
      <p><b>Dive.</b> Pick a dungeon on the World Map. Explore one step at a time (WASD / arrows, or tap a tile); monsters move when you move. Smash pots, open chests, find the stairs. Every class has a <b>map passive</b>: Prowlers sniff out chests, Arcanists sense the stairs, Rangers see further, Clerics heal on the move.</p>
      <p><b>Battles fight themselves.</b> Walk into a pack and your squad charges, shoots and casts skills automatically. Speed it up or skip it. You win battles <i>before</i> they start: levels, gear and formation.</p>
      <p><b>Two loops of power.</b> Gear found on a dive makes you stronger right away, but it's <b>only yours once you get home</b> (Homeward Tonic or a waystone). Back at the guild, gold buys <b>Training</b> levels and <b>Forge</b> upgrades that last forever.</p>
      <p><b>Get famous.</b> Each dungeon ends in a boss. Conquering one earns fame and opens the next dungeon. Fame ranks unlock squad slots, higher training caps and forge levels. Defeat the Pale Countess at the bottom of the Abyss to win.</p>
    </div>`, buttons: [{ label: 'Got it', cls: 'primary' }],
  });
}

window.addEventListener('load', () => Game.init());
