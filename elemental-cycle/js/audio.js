// Sound: short effects through WebAudio buffers, music streamed through a gain node (iOS honours that volume).
const SFX = ['swing_light', 'swing_heavy', 'hit_light', 'hit_heavy', 'hit_strong', 'hit_stone', 'cast_fire', 'cast_water', 'cast_plant',
  'splash', 'tower_shot', 'fall', 'deploy', 'die', 'nope', 'tap', 'win', 'lose', 'banner'];
const VOL = { swing_light: 0.35, swing_heavy: 0.5, hit_light: 0.35, hit_heavy: 0.5, hit_strong: 0.55, hit_stone: 0.4, cast_fire: 0.35,
  cast_water: 0.35, cast_plant: 0.35, splash: 0.45, tower_shot: 0.3, fall: 0.8, deploy: 0.5, die: 0.35, nope: 0.4, tap: 0.4, win: 0.7, lose: 0.6, banner: 0.4 };

let ctx = null, master = null, musicGain = null, on = true, buffers = {}, lastAt = {}, musicEl = null, musicName = null, wanted = 'menu';

export const audio = {
  unlock(enabled) {
    on = enabled;
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
      for (const n of SFX) fetch(`assets/sfx/${n}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => { buffers[n] = buf; }).catch(() => {});
      this.music(wanted);
    } catch { ctx = null; }
  },
  enable(v) { on = v; if (master) master.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, 0.05); },
  suspend(hidden) { if (!ctx) return; if (hidden) ctx.suspend(); else ctx.resume(); if (musicEl) hidden ? musicEl.pause() : musicEl.play().catch(() => {}); },
  play(name, { vol = 1, rate = 1, gap = 0.06 } = {}) {
    if (!ctx || !on || !buffers[name]) return;
    const t = ctx.currentTime;
    if (lastAt[name] && t - lastAt[name] < gap) return;
    lastAt[name] = t;
    const src = ctx.createBufferSource(); src.buffer = buffers[name];
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const gn = ctx.createGain(); gn.gain.value = (VOL[name] ?? 0.5) * vol;
    src.connect(gn).connect(master); src.start();
  },
  music(name) {
    wanted = name;
    if (!ctx) return;
    if (name === musicName) return;
    musicName = name;
    if (musicEl) { const old = musicEl; fadeOut(old); musicEl = null; }
    if (!name) return;
    const el = new Audio(`assets/music/${name}.mp3`); el.loop = true; el.crossOrigin = 'anonymous';
    try { ctx.createMediaElementSource(el).connect(musicGain); } catch {}
    el.play().catch(() => {}); musicEl = el;
  },
  event(e) {
    switch (e.type) {
      case 'swing': {
        const u = e.unit;
        if (u.form === 'blast') this.play('cast_' + u.el, { gap: 0.1 });
        else this.play(u.form === 'brute' ? 'swing_heavy' : 'swing_light', { gap: 0.09 });
        break;
      }
      case 'hit':
        if (e.target.building) this.play('hit_stone', { gap: 0.12 });
        else if (e.mult > 1) this.play('hit_strong', { gap: 0.1 });
        else this.play(e.amount > 150 ? 'hit_heavy' : 'hit_light', { gap: 0.07 });
        break;
      case 'shoot': if (e.from.building) this.play('tower_shot', { gap: 0.15 }); break;
      case 'splash': this.play('splash', { gap: 0.1 }); break;
      case 'die': this.play('die', { gap: 0.12 }); break;
      case 'fall': this.play('fall', { gap: 0.3 }); break;
      case 'play': if (e.side === 1) this.play('deploy', { vol: 0.6 }); break;
      case 'overtime': this.play('banner'); break;
    }
  },
};
function fadeOut(el) {
  let v = 1; const id = setInterval(() => { v -= 0.1; el.volume = Math.max(0, v); if (v <= 0) { clearInterval(id); el.pause(); } }, 50);
}
