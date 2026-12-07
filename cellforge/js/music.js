'use strict';
/* Background music: shuffled playlists per mood with crossfades. Tracks come from music/playlist.js */
const MUSIC = (() => {
  const VOL = 0.45, FADE = 1.2;
  let mood = null, cur = null, unlocked = false, duck = 1;
  const bags = {};

  function tracks(m) {
    const T = window.MUSIC_TRACKS || {};
    return (T[m] && T[m].length) ? T[m] : (T.explore || []);
  }
  function nextFile(m) {
    const list = tracks(m);
    if (!list.length) return null;
    if (!bags[m] || !bags[m].length) bags[m] = list.slice().sort(() => Math.random() - 0.5);
    return bags[m].pop();
  }
  function target() { return SFX.muted ? 0 : VOL * duck; }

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
    const file = nextFile(mood);
    if (!file) return;
    const a = new Audio('music/' + encodeURIComponent(file).replace(/%2F/g, '/'));
    a.volume = 0; a.loop = false;
    a.addEventListener('ended', () => { if (cur === a) startTrack(); });
    a.addEventListener('error', () => { if (cur === a) { cur = null; } });
    const old = cur; cur = a;
    if (old) fadeTo(old, 0, () => old.pause());
    a.play().then(() => fadeTo(a, target())).catch(() => { /* blocked until a user gesture */ });
  }

  function set(m) {
    if (m === mood && cur && !cur.paused) return;
    mood = m;
    if (unlocked) startTrack();
  }
  function unlock() {
    if (!unlocked) { unlocked = true; if (mood) startTrack(); return; }
    // iOS can refuse play() on pointerdown; retry on the next gesture (touchend / click count there)
    if (cur && cur.paused && !document.hidden) { const a = cur; a.play().then(() => fadeTo(a, target())).catch(() => {}); }
  }
  function setDuck(d) { duck = d; if (cur) fadeTo(cur, target()); }
  function refresh() { if (cur) cur.volume = target(); }

  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { once: false, capture: true }));
  // stop the music while the tab is hidden; pick it back up when it returns
  document.addEventListener('visibilitychange', () => {
    if (!cur) return;
    if (document.hidden) cur.pause();
    else if (unlocked) { const a = cur; a.play().then(() => fadeTo(a, target())).catch(() => {}); }
  });
  return { set, setDuck, refresh, unlock };
})();
