import { buildCourse } from './course.js';
import { Run } from './sim.js';
import { LETTERS } from './letters.js';
import { INK, WORLD_W, DOT_R } from './config.js';
import { makeView, drawWorld, drawSplat, drawCoin } from './render.js';
import { UI, CHECKPOINTS, drawHUD, drawHints, drawTitle, drawResult, drawPause } from './ui.js';
import { Audio } from './audio.js';
import { cannonTiming } from './hazards.js';

const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const audio = new Audio(), ui = new UI();
const KEY = 'prism-line-v2';
const save = Object.assign({ bestLetter: 0, bestLap: 1, coins: 0, runs: 0, sound: true, music: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })());
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
audio.sound = save.sound; audio.music = save.music;

const courses = new Map(), courseFrom = i => { if (!courses.has(i)) courses.set(i, buildCourse(i)); return courses.get(i); };
let v, state = 'title', run = null, sel = 0, lap = 1, stateTime = 0, result = null, fx = freshFx();
let autoplay = null, pointer = null, grabX = 0, grabFinger = 0, fingerX = 0, grabOy = 0, grabFingerY = 0, fingerY = 0, keys = new Set(), shake = 0;
function freshFx() { return { trail: [], trailT: 0, flies: [], coinBump: 0, shownCoins: 0, letterSlide: 0, splat: null, squash: 0, lastX: null, cannons: new Map() }; }

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const css = getComputedStyle(document.documentElement);
  v = makeView(w, h, dpr, parseFloat(css.getPropertyValue('--sat')) || 0, parseFloat(css.getPropertyValue('--sab')) || 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

function start(from, newLap = 1) {
  lap = newLap; run = new Run(courseFrom(from), lap); run.coins = 0; fx = freshFx();
  state = 'ready'; stateTime = 0; result = null; audio.restartMusic();
}
const checkpointFor = i => [...CHECKPOINTS].reverse().find(c => c <= i) ?? 0;
const actions = {
  select: i => { sel = i; audio.play('tap'); },
  play: () => { audio.unlock(); audio.play('tap'); start(sel); },
  again: () => { audio.play('tap'); if (result?.complete) start(0, result.lap + 1); else start(result?.from ?? 0, lap); },
  menu: () => { audio.play('tap'); state = 'title'; sel = checkpointFor(Math.min(save.bestLetter, sel || 0)); run = null; },
  resume: () => { audio.play('tap'); state = run.started ? 'play' : 'ready'; },
  sound: () => { save.sound = audio.sound = !save.sound; persist(); audio.play('tap'); },
  music: () => { save.music = audio.music = !save.music; persist(); },
  pause: () => { if (state === 'play' || state === 'ready') { state = 'paused'; release(); } },
};

/** How far the dot may be dragged ahead of / behind the scroll line on this screen. */
function limits() { const lo = -Math.min(110, (v.h - v.py) / v.s - 40), hi = Math.min(300, (v.py - v.safeTop) / v.s - 130); return [lo, hi]; }
function release() { pointer = null; keys.clear(); }
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); audio.unlock();
  const b = ui.hit(e.clientX, e.clientY);
  if (b && (state !== 'play' || b.id === 'pause')) { ui.pressed = b.id; canvas.setPointerCapture(e.pointerId); return; }
  if ((state === 'play' || state === 'ready') && pointer === null) {
    pointer = e.pointerId; grabX = run.x; grabFinger = fingerX = e.clientX; grabOy = run.oy; grabFingerY = fingerY = e.clientY; canvas.setPointerCapture(e.pointerId);
    if (state === 'ready') { state = 'play'; run.started = true; save.runs++; persist(); }
  }
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === pointer) { fingerX = e.clientX; fingerY = e.clientY; } });
const up = e => {
  if (ui.pressed) { const b = ui.hit(e.clientX, e.clientY), id = ui.pressed; ui.pressed = null; if (b && b.id === id) b.action?.(); }
  if (e.pointerId === pointer) pointer = null;
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { ui.pressed = null; if (e.pointerId === pointer) pointer = null; });
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') return actions.pause();
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
    e.preventDefault(); audio.unlock();
    if (state === 'ready') { state = 'play'; run.started = true; }
    keys.add(e.code);
  }
  if (e.code === 'Enter' && state === 'title') actions.play();
});
window.addEventListener('keyup', e => keys.delete(e.code));
document.addEventListener('visibilitychange', () => { if (document.hidden) { actions.pause(); audio.setMusic(false); } });
window.addEventListener('blur', () => actions.pause());

let keyX = null;
function input(dt) {
  if (pointer !== null) { keyX = null; return { held: true, x: grabX + (fingerX - grabFinger) / v.s, oy: grabOy - (fingerY - grabFingerY) / v.s }; }
  if (keys.size) {
    keyX ??= run.x; const dir = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    keyX = Math.max(0, Math.min(WORLD_W, keyX + dir * 520 * dt));
    const vdir = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
    return { held: true, x: keyX, oy: run.oy + vdir * 420 * dt };
  }
  keyX = null; return { held: false, x: run.x, oy: run.oy };
}

function handleEvents() {
  for (const e of run.events.splice(0)) {
    if (e === 'hold' || e === 'release') audio.play(e);
    else if (e === 'letter') {
      audio.play('letter', run.letter); fx.letterSlide = 1;
      if (lap === save.bestLap ? run.letter > save.bestLetter : lap > save.bestLap) { save.bestLetter = Math.min(run.letter, LETTERS.length - 1); save.bestLap = lap; persist(); }
    } else if (e === 'death') {
      audio.play('death'); navigator.vibrate?.(60); shake = 1;
      fx.splat = { x: run.x, y: run.y, c: run.held ? INK.orange : INK.blue, age: 0, lobes: Array.from({ length: 9 }, () => Math.random()), drops: Array.from({ length: 7 }, (_, i) => { const a = i * .9 + Math.random() * .5, d = 34 + Math.random() * 26; return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 2 + Math.random() * 4 }; }) };
      state = 'dying'; stateTime = 0;
    } else if (e === 'alphabet') { audio.play('alphabet'); }
    else if (e.coin !== undefined) {
      audio.play('coin'); const c = run.course.coins[e.coin];
      fx.flies.push({ x: v.ox + c.x * v.s, y: v.py - (c.y - run.scroll) * v.s, t: 0 });
    } else if (e.gate) audio.play('gate', e.gate);
  }
}

function finish(complete) {
  save.coins += run.coins; persist();
  const from = complete ? 0 : checkpointFor(run.letter);
  const bestLabel = (save.bestLap > 1 ? `LAP ${save.bestLap} · ` : '') + LETTERS[save.bestLetter].ch;
  result = { letter: Math.min(run.letter, LETTERS.length - 1), coins: run.coins, from, complete, lap, bestLabel, newBest: false };
  if (complete && lap >= save.bestLap) { save.bestLap = lap + 1; save.bestLetter = 0; persist(); }
  state = 'result'; stateTime = 0;
}

function update(dt) {
  stateTime += dt;
  if (state === 'play' && run) {
    const inp = input(dt);
    if (pointer !== null) {
      // Past an edge, re-anchor the grab so moving back responds at once.
      const cx = Math.max(0, Math.min(WORLD_W, inp.x)); if (inp.x !== cx) grabFinger += (inp.x - cx) * v.s;
      const lim = limits(), cy = Math.max(lim[0], Math.min(lim[1], inp.oy)); if (inp.oy !== cy) { grabFingerY -= (inp.oy - cy) * v.s; inp.oy = cy; }
    }
    if (autoplay) { // developer playthrough: follow a solver route in its own 4-unit steps
      let budget = run.speed * dt;
      while (budget > 0 && !run.dead && !run.done) {
        const st = autoplay.find(r => r.y > run.y + .01); if (!st) break;
        const d = Math.min(st.y - run.y, budget); run.step(d / run.speed, st.held, st.held ? run.x + (st.x - run.x) * Math.min(1, d / Math.max(1e-6, st.y - run.y)) : run.x); budget -= d;
      }
      handleEvents(); if (run.done && state === 'play') { state = 'complete'; stateTime = 0; }
      return finishFx(dt);
    }
    const fixed = 1 / 240; let left = dt;
    while (left > 1e-6 && state === 'play') { const d = Math.min(fixed, left); run.step(d, inp.held, Math.max(0, Math.min(WORLD_W, inp.x)), inp.oy); left -= d; if (run.dead || run.done) break; }
    handleEvents();
    if (run.done && state === 'play') { state = 'complete'; stateTime = 0; }
    // Cannon shots make a sound when they fire on screen.
    for (const h of run.course.hazards) if (h.t === 'cannon' && Math.abs(h.wy - run.scroll) < 700) {
      const since = cannonTiming(h, run.clock).since, prev = fx.cannons.get(h); fx.cannons.set(h, since);
      if (prev !== undefined && since < prev && h.wy > run.y - 40) audio.play('shot');
    }
  }
  finishFx(dt);
}
function finishFx(dt) {
  if (state === 'dying') { fx.splat.age += dt; if (stateTime > .95) finish(false); }
  if (state === 'complete') { run.scroll += run.speed * dt; if (stateTime > 1.4) finish(true); }
  // Effects.
  if (run && (state === 'play' || state === 'ready')) {
    fx.trailT += dt; if (fx.trailT > .028) { fx.trailT = 0; fx.trail.unshift({ x: run.x, y: run.y, c: run.held ? INK.orange : INK.blue }); fx.trail.length = Math.min(fx.trail.length, 9); }
    const vx = fx.lastX === null ? 0 : (run.x - fx.lastX) / Math.max(dt, 1e-3); fx.lastX = run.x;
    fx.squash += (Math.min(.22, Math.abs(vx) / 3200) - fx.squash) * Math.min(1, dt * 18);
  }
  fx.letterSlide = Math.max(0, fx.letterSlide - dt * 4.5);
  fx.coinBump = Math.max(0, fx.coinBump - dt * 5);
  for (const f of fx.flies) f.t += dt / .42;
  for (const f of fx.flies) if (f.t >= 1 && !f.done) { f.done = true; fx.shownCoins++; fx.coinBump = 1; }
  fx.flies = fx.flies.filter(f => f.t < 1);
  shake = Math.max(0, shake - dt * 3);
  const progress = run ? Math.min(1, (run.letter + (lap - 1) * 26) / 26) : 0;
  audio.setMusic(state === 'play' || state === 'dying', progress, state === 'dying' || state === 'result');
}

function render(t) {
  ui.begin();
  ctx.save();
  if (state === 'title') { drawTitle(ctx, v, ui, save, sel, actions, t); ctx.restore(); return; }
  if (shake) ctx.translate((Math.random() - .5) * 14 * shake * v.s, (Math.random() - .5) * 14 * shake * v.s);
  drawWorld(ctx, v, run, fx, t);
  drawSplat(ctx, v, run, fx);
  ctx.restore();
  // Coins flying to the counter.
  for (const f of fx.flies) {
    const k = f.t * f.t * (3 - 2 * f.t), [tx, ty] = fx.coinTarget ?? [v.w - 40, 40];
    const x = f.x + (tx - f.x) * k, y = f.y + (ty - f.y) * k - Math.sin(f.t * Math.PI) * 60 * v.s;
    drawCoin(ctx, x, y, (11 - 3 * k) * v.s, t * 14, '');
  }
  if (state !== 'result' && state !== 'complete') drawHUD(ctx, v, run, fx, ui, actions.pause);
  if (state === 'ready') drawHints(ctx, v, run);
  if (state === 'paused') drawPause(ctx, v, ui, save, actions);
  if (state === 'result') drawResult(ctx, v, ui, result, actions, Math.min(1, stateTime / .35));
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  update(dt); render(now / 1000);
  requestAnimationFrame(frame);
}
document.fonts.load('20px "Archivo Black"').finally(() => requestAnimationFrame(t => { last = t; frame(t); }));
// Developer hook for screenshots: freeze a frame partway through a letter.
window.__prism = { get run() { return run; }, get state() { return state; }, start, actions,
  peek(i, frac, held = true) { start(i); const L = run.course.letters[0]; run.scroll = L.start + (L.top - L.start) * frac; const sp = run.course.spans(run.y); run.x = sp.length ? (sp[0][0] + sp[0][1]) / 2 : 200; run.held = held; state = 'peek'; },
  shot(i, frac) { this.peek(i, frac); state = 'play'; run.started = true; },
  autoplay(route, from = 0) { start(from); autoplay = route; state = 'play'; run.started = true; } };
void DOT_R;
