// Synth effects on one compressed bus, plus the music track routed through a low-pass
// that opens as you get further into a run. Everything starts on the first touch.
export class Audio {
  constructor() { this.sound = true; this.music = true; this.streak = 0; this.lastCoin = 0; }
  unlock() {
    try {
      const session = navigator.audioSession; if (session && session.type !== 'playback') try { session.type = 'playback'; } catch { }
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext();
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
        this.bus = ctx.createGain(); this.bus.gain.value = .9; this.bus.connect(comp);
        const el = this.el = new window.Audio('./assets/music.mp3'); el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
        try {
          const src = ctx.createMediaElementSource(el);
          this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900;
          this.mg = ctx.createGain(); this.mg.gain.value = 0; src.connect(this.lp); this.lp.connect(this.mg); this.mg.connect(ctx.destination);
        } catch { this.lp = null; }
        const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    } catch { }
  }
  /** Music level: progress 0..1 opens the filter; playing false fades out. */
  setMusic(playing, progress = 0, duck = false) {
    if (!this.el) return;
    const on = playing && this.music;
    if (on && this.el.paused) this.el.play().catch(() => { });
    if (!on && !this.el.paused && (!this.mg || this.mg.gain.value < .01)) this.el.pause();
    if (this.mg && this.ctx) {
      const now = this.ctx.currentTime;
      this.mg.gain.setTargetAtTime(on ? (duck ? .05 : .2 + .1 * progress) : 0, now, on ? .4 : .15);
      this.lp.frequency.setTargetAtTime(duck ? 400 : 900 * Math.pow(20, Math.min(1, progress * 1.6)), now, .5);
    } else this.el.volume = on ? .35 : 0;
  }
  restartMusic() { if (this.el) this.el.currentTime = 0; }
  tone(f0, f1, dur, type = 'triangle', vol = .2, delay = 0, cutoff = 0) {
    const ctx = this.ctx, at = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .005); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    let out = g; if (cutoff) { const f = ctx.createBiquadFilter(); f.frequency.value = cutoff; g.connect(f); out = f; }
    o.connect(g); out.connect(this.bus); o.start(at); o.stop(at + dur + .05);
  }
  noise(dur, vol, freq, type = 'bandpass', delay = 0) {
    const ctx = this.ctx, at = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(at); src.stop(at + dur + .05);
  }
  play(name, arg) {
    if (!this.sound || !this.ctx || this.ctx.state !== 'running') return;
    const n = k => 440 * 2 ** (k / 12);
    try {
      switch (name) {
        case 'coin': {
          const now = performance.now(); this.streak = now - this.lastCoin < 650 ? Math.min(this.streak + 1, 12) : 0; this.lastCoin = now;
          const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28], k = 12 + scale[this.streak];
          this.tone(n(k), n(k), .08, 'square', .06, 0, 3500); this.tone(n(k + 7), n(k + 7), .22, 'triangle', .14, .05); break;
        }
        case 'hold': this.tone(n(7), n(10), .04, 'triangle', .05); break;
        case 'release': this.tone(n(5), n(2), .04, 'triangle', .05); break;
        case 'gate': this.tone(arg === 'o' ? n(14) : n(9), arg === 'o' ? n(19) : n(14), .09, 'sine', .08); break;
        case 'letter': [0, 4, 7].forEach((k, i) => this.tone(n(3 + k + (arg % 5)), n(3 + k + (arg % 5)), .3, 'triangle', .09, i * .05)); break;
        case 'shot': this.noise(.08, .14, 1800); this.tone(220, 90, .09, 'sine', .14); break;
        case 'death': this.noise(.4, .3, 900, 'lowpass'); this.tone(180, 50, .45, 'sawtooth', .1, 0, 700); break;
        case 'pair': [0, 7, 12].forEach((k, i) => this.tone(n(15 + k), n(15 + k), .16, 'triangle', .07, i * .05)); break;
        case 'treasure': [0, 4, 7, 12, 16, 19, 24].forEach((k, i) => this.tone(n(3 + k), n(3 + k), .4, 'triangle', .1, i * .07)); break;
        case 'zap': this.tone(n(-14), n(-12), .18, 'sawtooth', .05, 0, 1400); break;
        case 'lock': this.tone(n(19), n(19), .05, 'square', .05, 0, 3000); this.tone(n(19), n(19), .05, 'square', .05, .09, 3000); break;
        case 'tap': this.tone(n(12), n(12), .05, 'triangle', .07); break;
      }
    } catch { }
  }
}
