import { Generator } from './gen.js';
import { Run, GIANT } from './sim.js';
import { botStep, waypointStep } from './bot.js';
import { INK, WORLD_W } from './config.js';
import { makeView, drawWorld, drawSplat, drawCoin, plateFor, PLATE_EVERY } from './render.js';
import { UI, drawHUD, drawHints, drawTitle, drawResult, drawPause, drawCollection } from './ui.js';
import { Audio } from './audio.js';
import { cannonTiming, laserState } from './hazards.js';

const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const audio = new Audio(), ui = new UI();
const KEY = 'prism-line.print';
// best: most encounters cleared in one run; cleared: times each encounter (e.g. 'G2', 'prism3') was cleared.
const save = Object.assign({ best: 0, cleared: {}, coins: 0, runs: 0, sound: true, music: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })());
if (typeof save.seen === 'string') { for (const ch of save.seen) save.cleared[ch + '1'] ??= 1; delete save.seen; } // older saves: letters seen
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
audio.sound = save.sound; audio.music = save.music;

let v, state = 'title', browse = { f: null, v: 0 }, found = 0, run = null, gen = null, stateTime = 0, result = null, fx = freshFx();
let autoplay = false, script = null, botBudget = 0, pointer = null, grabX = 0, grabFinger = 0, fingerX = 0, grabOy = 0, grabFingerY = 0, fingerY = 0, keys = new Set(), shake = 0;
function freshFx() { return { plate: plateFor(0), plateT: 1, trail: [], trailT: 0, flies: [], coinBump: 0, shownCoins: 0, letterSlide: 0, splat: null, squash: 0, lastX: null, cannons: new Map() }; }

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const css = getComputedStyle(document.documentElement);
  v = makeView(w, h, dpr, parseFloat(css.getPropertyValue('--sat')) || 0, parseFloat(css.getPropertyValue('--sab')) || 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

/** A new run: a fresh shuffle of letters with freshly rolled hazards. */
function start(seed, keepRows = false, first = '') {
  gen = new Generator(seed, { keepRows, first }); for (let i = 0; i < 3; i++) gen.next();
  run = new Run(gen.course); fx = freshFx(); autoplay = false; script = null;
  state = 'ready'; stateTime = 0; result = null; found = 0; audio.restartMusic();
}
const actions = {
  play: () => { audio.unlock(); audio.play('tap'); start(); },
  again: () => { audio.play('tap'); start(); },
  menu: () => { audio.play('tap'); state = 'title'; run = null; },
  collection: () => { audio.unlock(); audio.play('tap'); state = 'collection'; browse = { f: null, v: 0 }; },
  back: () => { audio.play('tap'); if (state === 'collection' && browse.f !== null) browse.f = null; else state = 'title'; },
  pick: f => { audio.play('tap'); browse = { f, v: 0 }; },
  pickV: k => { audio.play('tap'); browse.v = k; },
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
  if (e.code === 'Escape' && state === 'collection') return actions.back();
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
      const id = run.course.letters[run.letter - 1].id; if (!save.cleared[id]) found++; save.cleared[id] = (save.cleared[id] ?? 0) + 1; persist();
      if (run.letter % PLATE_EVERY === 0) fx.plateT = 0;
    } else if (e === 'death') {
      audio.play('death'); navigator.vibrate?.(60); shake = 1;
      fx.splat = { x: run.x, y: run.y, c: run.held ? INK.orange : INK.blue, age: 0, lobes: Array.from({ length: 9 }, () => Math.random()), drops: Array.from({ length: 7 }, (_, i) => { const a = i * .9 + Math.random() * .5, d = 34 + Math.random() * 26; return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 2 + Math.random() * 4 }; }) };
      state = 'dying'; stateTime = 0;
    } else if (e.coin) {
      const c = e.coin; audio.play(c.big ? 'treasure' : 'coin');
      fx.flies.push({ x: v.ox + c.x * v.s, y: v.py - (c.y - run.scroll) * v.s, t: 0, n: c.big ? GIANT : 1 });
    } else if (e.pair) audio.play('pair');
    else if (e.gate) audio.play('gate', e.gate);
  }
}

/** What killed you, in a word or two, for the result card. */
function cause(run) {
  const k = run.killer, col = k?.c === 'o' ? 'ORANGE' : 'BLUE';
  return { wall: 'WALL', gate: `${col} BEAM`, cannon: `${col} SHOT`, saw: 'BLADE', spin: 'BLADE', crush: 'JAWS', piston: 'PISTON', laser: 'LASER',
    slider: 'SLIDING BLOCK', block: 'BLOCK', pendulum: 'PENDULUM', wiper: 'SWEEPER', dart: 'DART', doorway: 'DOORWAY' }[run.reason] ?? '';
}
function finish() {
  const newBest = run.letter > save.best;
  save.coins += run.coins; if (newBest) save.best = run.letter; persist();
  result = { score: run.letter, coins: run.coins, best: save.best, newBest, found, cause: cause(run) };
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
    // Keep three letters rolled ahead of you (about 10 ms each, at most one per frame).
    if (gen.course.letters.length < run.letter + 3) gen.next();
    if (script) { // developer capture: a scripted human-speed finger (tools/gplay.mjs)
      for (let k = 0; k < 4 && !run.dead; k++) waypointStep(run, script, dt / 4);
      handleEvents(); return finishFx(dt);
    }
    if (autoplay) { // developer playthrough: the proof bot plays, in its own 4-unit steps
      botBudget += run.speed * dt;
      while (botBudget >= 4 && !run.dead) { while (gen.course.letters.length < run.letter + 3) gen.next(); if (!botStep(run)) break; botBudget -= 4; }
      handleEvents(); return finishFx(dt);
    }
    // Follow the finger's path through the frame, not its end point first: a fast drag round a bend
    // must not cut across the wall.
    run.frame(dt, inp.held, Math.max(0, Math.min(WORLD_W, inp.x)), inp.oy);
    // A blue zone carries the dot along its rail; when it lets go, your finger picks up from there.
    if (run.carried && pointer !== null) { grabX = run.x; grabFinger = fingerX; grabOy = run.oy; grabFingerY = fingerY; }
    handleEvents();
    // Cannon shots make a sound when they fire on screen.
    for (const h of run.course.hazards) if (h.t === 'cannon' && Math.abs(h.wy - run.scroll) < 700) {
      const since = cannonTiming(h, run.clock).since, prev = fx.cannons.get(h); fx.cannons.set(h, since);
      if (prev !== undefined && since < prev && h.wy > run.y - 40) audio.play('shot');
    }
    // Lasers hum when they light up near you; darts click when they lock on and whoosh when they fire.
    for (const h of run.course.near(run.letter)) {
      if (h.t === 'laser' && Math.abs(h.wy - run.y) < 420) { const lit = laserState(h, run.clock).lit, prev = fx.cannons.get(h); fx.cannons.set(h, lit); if (lit && prev === false) audio.play('zap'); }
    }
    for (const [h, d] of run.darts) { const prev = fx.cannons.get(h); if (prev !== d.phase) { fx.cannons.set(h, d.phase); if (d.phase === 'lock') audio.play('lock'); else if (d.phase === 'fly') audio.play('shot'); } }
  }
  finishFx(dt);
}
function finishFx(dt) {
  if (state === 'dying') { fx.splat.age += dt; if (stateTime > .95) finish(); }
  // Effects.
  if (run && (state === 'play' || state === 'ready')) {
    fx.trailT += dt; if (fx.trailT > .028) { fx.trailT = 0; fx.trail.unshift({ x: run.x, y: run.y, c: run.held ? INK.orange : INK.blue }); fx.trail.length = Math.min(fx.trail.length, 9); }
    const vx = fx.lastX === null ? 0 : (run.x - fx.lastX) / Math.max(dt, 1e-3); fx.lastX = run.x;
    fx.squash += (Math.min(.22, Math.abs(vx) / 3200) - fx.squash) * Math.min(1, dt * 18);
  }
  fx.letterSlide = Math.max(0, fx.letterSlide - dt * 4.5);
  if (run) { fx.plateT = Math.min(1, fx.plateT + dt / 1.2); fx.plate = plateFor(run.letter, fx.plateT); }
  fx.coinBump = Math.max(0, fx.coinBump - dt * 5);
  for (const f of fx.flies) f.t += dt / .42;
  for (const f of fx.flies) if (f.t >= 1 && !f.done) { f.done = true; fx.shownCoins += f.n; fx.coinBump = 1; }
  fx.flies = fx.flies.filter(f => f.t < 1);
  shake = Math.max(0, shake - dt * 3);
  const progress = run ? Math.min(1, run.letter / 40) : 0;
  audio.setMusic(state === 'play' || state === 'dying', progress, state === 'dying' || state === 'result');
}

function render(t) {
  ui.begin();
  ctx.save();
  if (state === 'title') { drawTitle(ctx, v, ui, save, actions, t); ctx.restore(); return; }
  if (state === 'collection') { drawCollection(ctx, v, ui, save, browse, actions, t); ctx.restore(); return; }
  if (shake) ctx.translate((Math.random() - .5) * 14 * shake * v.s, (Math.random() - .5) * 14 * shake * v.s);
  drawWorld(ctx, v, run, fx, t);
  drawSplat(ctx, v, run, fx);
  ctx.restore();
  // Coins flying to the counter.
  for (const f of fx.flies) {
    const k = f.t * f.t * (3 - 2 * f.t), [tx, ty] = fx.coinTarget ?? [v.w - 40, 40];
    const x = f.x + (tx - f.x) * k, y = f.y + (ty - f.y) * k - Math.sin(f.t * Math.PI) * 60 * v.s;
    drawCoin(ctx, x, y, (f.n > 1 ? 21 - 10 * k : 11 - 3 * k) * v.s, t * 14, '');
  }
  if (state !== 'result') drawHUD(ctx, v, run, fx, ui, actions.pause);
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
// Developer hook: the proof bot plays a seeded run, for playthrough captures.
window.__prism = { get run() { return run; }, get state() { return state; }, get gen() { return gen; }, start, actions,
  autoplay(seed = 1, first = []) { start(seed, true, first); autoplay = true; botBudget = 0; state = 'play'; run.started = true; },
  script(first, plan) { start(1, false, first); script = { ...plan, k: 0 }; state = 'play'; run.started = true; } };
