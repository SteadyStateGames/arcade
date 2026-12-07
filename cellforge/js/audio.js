'use strict';
/* Tiny WebAudio synth for sound effects (no asset files needed) */
const SFX = (() => {
  let ac = null, master = null, noiseBuf = null, muted = false;
  const last = {};
  try { muted = localStorage.getItem('cellforge_muted') === '1'; } catch (e) { /* ignore */ }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  }

  function tone(type, f0, f1, dur, vol, delay = 0) {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noise(dur, vol, freq = 1200, delay = 0) {
    const t = ac.currentTime + delay;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.03);
  }

  // [min seconds between plays, player]
  const defs = {
    shoot:   [0.06, () => tone('triangle', 560 + Math.random() * 80, 280, 0.07, 0.06)],
    lancer:  [0.08, () => tone('sawtooth', 900, 200, 0.12, 0.05)],
    hit:     [0.04, () => noise(0.05, 0.08, 2600)],
    pop:     [0.035, () => tone('sine', 280 + Math.random() * 60, 950, 0.09, 0.16)],
    pickup:  [0.03, () => tone('sine', 1000 + Math.random() * 500, 1700, 0.05, 0.045)],
    heal:    [0.2, () => { tone('sine', 500, 900, 0.18, 0.12); tone('sine', 750, 1300, 0.18, 0.08, 0.08); }],
    hurt:    [0.12, () => tone('sawtooth', 220, 70, 0.2, 0.13)],
    shieldHit: [0.06, () => tone('sine', 1400, 900, 0.06, 0.06)],
    buy:     [0.05, () => [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.12, 0.1, i * 0.055))],
    deny:    [0.15, () => tone('square', 170, 120, 0.12, 0.05)],
    shield:  [0.2, () => tone('sine', 300, 760, 0.35, 0.14)],
    missile: [0.1, () => { noise(0.25, 0.09, 900); tone('sawtooth', 300, 640, 0.2, 0.04); }],
    dash:    [0.1, () => noise(0.22, 0.2, 650)],
    nova:    [0.2, () => { tone('sine', 140, 40, 0.5, 0.3); noise(0.4, 0.18, 500); }],
    eshoot:  [0.07, () => tone('square', 320, 180, 0.06, 0.02)],
    charge:  [0.3, () => tone('sawtooth', 80, 220, 0.6, 0.1)],
    boss:    [1.5, () => { tone('sawtooth', 95, 45, 1.0, 0.14); tone('sine', 60, 40, 1.2, 0.22); }],
    bosspop: [1, () => { noise(1.0, 0.32, 300); tone('sine', 220, 30, 1.2, 0.3); }],
    portal:  [0.5, () => [392, 523, 659, 784, 1046].forEach((f, i) => tone('sine', f, f * 1.01, 0.25, 0.1, i * 0.07))],
    death:   [0.5, () => { tone('triangle', 500, 60, 0.8, 0.22); noise(0.5, 0.18, 800); }],
    win:     [1, () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone('triangle', f, f, 0.3, 0.1, i * 0.1))],
    click:   [0.03, () => tone('sine', 700, 900, 0.04, 0.05)],
    zap:     [0.09, () => { noise(0.06, 0.05, 3200); tone('square', 1200, 600, 0.05, 0.02); }],
    discover:[0.3, () => [659, 880, 1175, 1568].forEach((f, i) => tone('triangle', f, f * 1.01, 0.2, 0.11, i * 0.07))],
    afford:  [1, () => { tone('sine', 880, 880, 0.1, 0.07); tone('sine', 1320, 1320, 0.14, 0.07, 0.09); }],
  };

  function play(name) {
    if (!ac || muted) return;
    const d = defs[name];
    if (!d) return;
    const now = performance.now() / 1000;
    if (last[name] && now - last[name] < d[0]) return;
    last[name] = now;
    try { d[1](); } catch (e) { /* ignore */ }
  }

  function toggle() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.32;
    try { localStorage.setItem('cellforge_muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    return muted;
  }

  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else ac.resume();
  });
  ['touchend', 'click'].forEach(ev => window.addEventListener(ev, () => { if (ac && ac.state === 'suspended' && !document.hidden) ac.resume(); }, { capture: true }));

  return { init, play, toggle, get muted() { return muted; } };
})();
