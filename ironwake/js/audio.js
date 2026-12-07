'use strict';
/* Sound effects (WebAudio buffers from sfx/*.mp3) and shuffled background music. */
const SFX = (() => {
  const NAMES = ['boom_distant', 'boom_heavy', 'boom_heavy2', 'boom_rocket', 'boom_small1', 'boom_small2', 'build',
    'cannon_heavy1', 'cannon_heavy2', 'charge', 'click', 'coin', 'confirm', 'defeat', 'error', 'gun_light1', 'gun_light2',
    'gun_twin', 'heal', 'hit_metal', 'hit_metal2', 'hover', 'intercept', 'launch', 'notify', 'rocket_fire', 'splash',
    'splash2', 'tick', 'upgrade', 'victory', 'whoosh'];
  // aliases with random variants
  const GROUPS = {
    gun_light: ['gun_light1', 'gun_light2'], cannon_heavy: ['cannon_heavy1', 'cannon_heavy2'],
    boom_small: ['boom_small1', 'boom_small2'], hit: ['hit_metal', 'hit_metal2'], splash: ['splash', 'splash2'],
  };
  // [volume, min gap seconds]
  const MIX = {
    gun_light1: [0.18, 0.05], gun_light2: [0.18, 0.05], gun_twin: [0.2, 0.06], cannon_heavy1: [0.42, 0.08], cannon_heavy2: [0.42, 0.08],
    boom_small1: [0.35, 0.05], boom_small2: [0.35, 0.05], boom_heavy: [0.7, 0.1], boom_heavy2: [0.9, 0.2], boom_distant: [0.5, 0.1],
    boom_rocket: [0.45, 0.06], hit_metal: [0.16, 0.04], hit_metal2: [0.16, 0.04], splash: [0.2, 0.05], splash2: [0.2, 0.05],
    rocket_fire: [0.25, 0.08], whoosh: [0.4, 0.08], launch: [0.35, 0.1], intercept: [0.5, 0.05], heal: [0.12, 0.6],
    click: [0.4, 0.03], confirm: [0.45, 0.03], error: [0.4, 0.15], hover: [0.15, 0.03], notify: [0.5, 0.3],
    build: [0.5, 0.05], upgrade: [0.5, 0.05], coin: [0.3, 0.05], victory: [0.7, 1], defeat: [0.7, 1], charge: [0.5, 0.2], tick: [0.35, 0.1],
  };
  const UI_SFX = new Set(['click', 'confirm', 'error', 'hover', 'notify', 'upgrade', 'build', 'coin', 'tick']);
  let ac = null, master = null, vol = 0.8, muted = false;
  const buf = {}, last = {}, html = {};
  let voices = 0;
  try { const s = JSON.parse(localStorage.getItem('ironwake_audio') || '{}'); if (s.sfx != null) vol = s.sfx; if (s.muted) muted = true; } catch (e) { /* ignore */ }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = muted ? 0 : vol; master.connect(ac.destination);
      NAMES.forEach(n => {
        const get = k => fetch('sfx/' + n + '.mp3' + (k ? '?r=' + k : '')).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .catch(e => k < 3 ? new Promise(w => setTimeout(w, 400 * (k + 1))).then(() => get(k + 1)) : Promise.reject(e));   // retry a flaky host
        get(0).then(a => ac.decodeAudioData(a)).then(b => { buf[n] = b; })
          .catch(() => { html[n] = new Audio('sfx/' + n + '.mp3'); });
      });
    } catch (e) { ac = null; }
  }

  function play(name, opts) {
    if (!ac || muted) return;
    if (window.Game && Game.G && Game.G.cfg.demo && !UI_SFX.has(name)) return;
    if (GROUPS[name]) name = GROUPS[name][(Math.random() * GROUPS[name].length) | 0];
    const m = MIX[name] || [0.4, 0.05];
    const now = ac.currentTime;
    if (last[name] && now - last[name] < m[1]) return;
    if (voices > 28) return;
    last[name] = now;
    const v = m[0] * (opts && opts.vol != null ? opts.vol : 1);
    if (buf[name]) {
      const s = ac.createBufferSource(); s.buffer = buf[name];
      s.playbackRate.value = (opts && opts.rate) || (0.94 + Math.random() * 0.12);
      const g = ac.createGain(); g.gain.value = v;
      let node = g;
      if (opts && opts.x != null && ac.createStereoPanner) {
        const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, (opts.x / W) * 2 - 1)); g.connect(p); node = p;
      }
      s.connect(g); node.connect(master);
      voices++; s.onended = () => { voices--; };
      s.start();
    } else if (html[name]) {
      try { const a = html[name].cloneNode(); a.volume = Math.min(1, v * vol); a.play().catch(() => {}); } catch (e) { /* ignore */ }
    }
  }
  function save() { try { const s = JSON.parse(localStorage.getItem('ironwake_audio') || '{}'); s.sfx = vol; s.muted = muted; localStorage.setItem('ironwake_audio', JSON.stringify(s)); } catch (e) { /* ignore */ } }
  function setVol(v) { vol = v; if (master) master.gain.value = muted ? 0 : vol; save(); }
  function toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : vol; save(); MUSIC.refresh(); return muted; }
  // touchend/pointerup too: some iOS versions only unlock audio on those gestures
  ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, init, { capture: true }));
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });
  return { init, play, setVol, toggle, get muted() { return muted; }, get vol() { return vol; } };
})();

const MUSIC = (() => {
  let VOL = 0.4;
  try { const s = JSON.parse(localStorage.getItem('ironwake_audio') || '{}'); if (s.music != null) VOL = s.music; } catch (e) { /* ignore */ }
  const FADE = 1.4;
  let mood = null, cur = null, unlocked = false, fading = null, hiddenPause = false;
  const bags = {};
  function tracks(m) { const T = window.MUSIC_TRACKS || {}; return (T[m] && T[m].length) ? T[m] : (T.battle || []); }
  function nextFile(m) {
    const list = tracks(m); if (!list.length) return null;
    if (!bags[m] || !bags[m].length) bags[m] = list.slice().sort(() => Math.random() - 0.5);
    return bags[m].pop();
  }
  function target() { return SFX.muted ? 0 : VOL; }
  function fadeTo(a, v, done) {
    const start = a.volume, t0 = performance.now();
    a._fade = (a._fade || 0) + 1; const id = a._fade;
    (function tick() {
      if (a._fade !== id) return;
      const u = Math.min(1, (performance.now() - t0) / (FADE * 1000));
      a.volume = Math.max(0, Math.min(1, start + (v - start) * u));
      if (u < 1) requestAnimationFrame(tick); else if (done) done();
    })();
  }
  function startTrack() {
    const file = nextFile(mood); if (!file) return;
    const a = new Audio('music/' + file);
    a.volume = 0; a.muted = SFX.muted;   // iOS ignores .volume, so mute must also set .muted
    a.addEventListener('ended', () => { if (cur === a) startTrack(); });
    const old = cur; cur = a;
    if (old) { fading = old; fadeTo(old, 0, () => old.pause()); }
    a.play().then(() => fadeTo(a, target())).catch(e => { if (e && e.name === 'NotAllowedError' && cur === a) unlocked = false; });   // retry on the next gesture
  }
  function set(m) { if (m === mood && cur && !cur.paused) return; mood = m; if (unlocked) startTrack(); }
  function unlock() { if (unlocked) return; unlocked = true; if (mood) startTrack(); }
  function refresh() { if (cur) { cur.volume = target(); cur.muted = SFX.muted; } }
  function setVol(v) {
    VOL = v; refresh();
    try { const s = JSON.parse(localStorage.getItem('ironwake_audio') || '{}'); s.music = v; localStorage.setItem('ironwake_audio', JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { capture: true }));
  // no music from a hidden tab
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (fading) fading.pause(); if (cur && !cur.paused) { cur.pause(); hiddenPause = true; } }
    else if (hiddenPause) { hiddenPause = false; if (cur) cur.play().catch(() => {}); }
  });
  function next() { if (unlocked && mood) startTrack(); }   // a fresh track in the same mood (boss phase 2)
  return { set, next, refresh, setVol, get vol() { return VOL; } };
})();
