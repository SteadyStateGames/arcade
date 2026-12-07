'use strict';
// ---------- Synthesized audio: SFX + tiny procedural music ----------
const Sound = {
  ctx: null, master: null, sfxGain: null, musicGain: null,
  sfxOn: true, musicOn: true, track: null, _timer: null,
  init() {
    if (this.ctx) {
      if (document.hidden) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      // iOS can refuse play() on pointerdown; retry on later gestures (touchend / click)
      if (this.bgm.el && this.bgm.el.paused && this.musicOn) this.bgm.el.play().catch(() => { });
      return;
    }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
    this.sfxGain = c.createGain(); this.sfxGain.gain.value = this.sfxOn ? 0.4 : 0; this.sfxGain.connect(this.master);
    this.musicGain = c.createGain(); this.musicGain.gain.value = this.musicOn ? 0.22 : 0; this.musicGain.connect(this.master);
    this._noise = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = this._noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this._timer = setInterval(() => this._schedule(), 60);
    if (this.bgm.el && this.bgm.el.paused && this.musicOn) this.bgm.el.play().catch(() => { });
  },
  setSfx(on) { this.sfxOn = on; if (this.sfxGain) this.sfxGain.gain.value = on ? 0.4 : 0; },
  setMusic(on) {
    this.musicOn = on;
    if (this.bgm.el) { if (on) { this.bgm.el.volume = this.MUSIC_VOL; this.bgm.el.play().catch(() => { }); } else this.bgm.el.pause(); }
  },
  // ---- streamed soundtrack (Suno library tracks in assets/music) ----
  MUSIC_VOL: 0.42, bgm: { key: null, el: null },
  music(key) {
    if (this.bgm.key === key) { if (this.bgm.el && this.bgm.el.paused && this.musicOn && this.ctx) this.bgm.el.play().catch(() => { }); return; }
    const old = this.bgm.el;
    const el = new Audio('assets/music/' + key + '.mp3');
    el.loop = true; el.preload = 'auto'; el.volume = 0;
    this.bgm = { key, el };
    if (this.musicOn) el.play().catch(() => { /* waits for first user gesture; init() retries */ });
    const start = performance.now();
    const fade = () => {
      const k = Math.min(1, (performance.now() - start) / 900);
      if (this.bgm.el === el) el.volume = this.musicOn ? this.MUSIC_VOL * k : 0;
      if (old) old.volume = Math.max(0, (old._v != null ? old._v : this.MUSIC_VOL) * (1 - k));
      if (k < 1) requestAnimationFrame(fade); else if (old) { old.pause(); old.src = ''; }
    };
    if (old) old._v = old.volume;
    requestAnimationFrame(fade);
  },
  tone(freq, dur, type, vol, slideTo, delay, dest) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol, freq, delay, dest, q) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + (delay || 0);
    const s = c.createBufferSource(); s.buffer = this._noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = q || 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
    s.start(t); s.stop(t + dur + 0.02);
  },
  play(name) {
    if (!this.ctx || !this.sfxOn) return;
    switch (name) {
      case 'step': this.noise(0.05, 0.05, 500 + Math.random() * 200); break;
      case 'bump': this.tone(110, 0.08, 'square', 0.08, 70); break;
      case 'hit': this.noise(0.12, 0.35, 900); this.tone(180, 0.1, 'square', 0.12, 80); break;
      case 'crit': this.noise(0.18, 0.45, 1400); this.tone(420, 0.16, 'sawtooth', 0.15, 90); break;
      case 'magic': this.tone(600, 0.25, 'sine', 0.15, 1200); this.tone(900, 0.2, 'triangle', 0.08, 1800, 0.05); break;
      case 'shoot': this.noise(0.08, 0.2, 2600, 0, null, 2); this.tone(900, 0.07, 'triangle', 0.06, 500); break;
      case 'heal': [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.12, null, i * 0.06)); break;
      case 'coin': this.tone(988, 0.07, 'square', 0.08); this.tone(1319, 0.18, 'square', 0.08, null, 0.06); break;
      case 'chest': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.14, null, i * 0.07)); break;
      case 'rare': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.14, null, i * 0.07)); break;
      case 'level': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', 0.07, null, i * 0.08)); break;
      case 'stairs': [440, 370, 311, 262, 220].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.12, null, i * 0.09)); break;
      case 'encounter': this.tone(220, 0.12, 'sawtooth', 0.12); this.tone(330, 0.12, 'sawtooth', 0.12, null, 0.1); this.tone(440, 0.3, 'sawtooth', 0.12, null, 0.2); break;
      case 'skill': this.tone(300, 0.35, 'sawtooth', 0.12, 1200); this.noise(0.3, 0.2, 3000, 0.05); break;
      case 'ko': this.tone(300, 0.4, 'square', 0.12, 60); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i === 3 ? 0.5 : 0.14, 'square', 0.09, null, i * 0.12)); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.14, null, i * 0.22)); break;
      case 'click': this.tone(700, 0.04, 'square', 0.05); break;
      case 'buy': this.tone(880, 0.06, 'square', 0.07); this.tone(1175, 0.12, 'square', 0.07, null, 0.05); break;
      case 'deny': this.tone(160, 0.15, 'square', 0.08, 120); break;
      case 'trap': this.noise(0.2, 0.4, 600); this.tone(140, 0.2, 'sawtooth', 0.12, 60); break;
      case 'spring': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.1, null, i * 0.1)); break;
      case 'flee': this.noise(0.4, 0.25, 800); this.tone(500, 0.3, 'triangle', 0.08, 200); break;
      case 'shield': this.tone(200, 0.4, 'triangle', 0.15, 400); this.tone(300, 0.4, 'sine', 0.1, 600, 0.05); break;
      case 'boom': this.noise(0.5, 0.6, 300); this.tone(90, 0.5, 'sawtooth', 0.2, 30); break;
    }
  },
  // ---- music ----
  TRACKS: {
    title: { root: 110, step: 0.26, prob: 0.6, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]], hats: false, pad: true },
    guild: { root: 130.81, step: 0.22, prob: 0.7, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], hats: false, pad: true },
    dungeon: { root: 110, step: 0.3, prob: 0.42, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], hats: false, pad: true },
    battle: { root: 110, step: 0.15, prob: 0.9, chords: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [10, 14, 17]], hats: true },
    boss: { root: 98, step: 0.14, prob: 0.95, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [11, 14, 17]], hats: true },
  },
  synthMusic(key, rootShift) {
    if (!this.ctx) return;
    const id = key + ':' + (rootShift || 0);
    if (this.track && this.track.id === id) return;
    const T = this.TRACKS[key];
    this.track = { id, T, rootMul: Math.pow(2, (rootShift || 0) / 12), step: 0, next: this.ctx.currentTime + 0.15, seed: Math.floor(Math.random() * 1e9) };
  },
  stopMusic() { this.track = null; },
  _schedule() {
    const c = this.ctx, tr = this.track; if (!c || !tr) return;
    while (tr.next < c.currentTime + 0.25) {
      this._playStep(tr, tr.step, tr.next);
      tr.next += tr.T.step; tr.step++;
    }
  },
  _note(freq, t, dur, type, vol) {
    const c = this.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicGain);
    o.start(t); o.stop(t + dur + 0.05);
  },
  _playStep(tr, step, t) {
    const T = tr.T, bar = Math.floor(step / 8) % 4, s = step % 8;
    const chord = T.chords[bar];
    const root = T.root * tr.rootMul;
    const hz = semi => root * Math.pow(2, semi / 12);
    // deterministic pseudo-random per step so the loop repeats every 4 bars
    const r = U.rng(tr.seed + (step % 32) * 7919)();
    if (s === 0) {
      this._note(hz(chord[0]) / 2, t, T.step * 7.5, 'sine', 0.5);
      if (T.pad) { for (const n of chord) this._note(hz(n), t, T.step * 8, 'triangle', 0.06); }
    }
    if (s === 4 && !T.pad) this._note(hz(chord[0]) / 2, t, T.step * 3.5, 'sine', 0.4);
    if (r < T.prob) {
      const idx = Math.floor(U.rng(tr.seed * 3 + (step % 32))() * 4);
      const n = idx === 3 ? chord[0] + 12 : chord[idx];
      this._note(hz(n) * 2, t, T.step * 1.6, T.hats ? 'square' : 'triangle', T.hats ? 0.05 : 0.11);
    }
    if (T.hats && (s % 2 === 1)) {
      const src = c => c;
      const s2 = this.ctx.createBufferSource(); s2.buffer = this._noise;
      const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      s2.connect(f); f.connect(g); g.connect(this.musicGain); s2.start(t); s2.stop(t + 0.06);
    }
    if (T.hats && (s === 0 || s === 4)) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.16);
    }
  },
};
