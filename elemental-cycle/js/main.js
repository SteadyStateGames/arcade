import { CARDS, ELEMENTS, FORMS, EL_COLOR, TEAM_COLOR } from './data.js';
import { createBattle, step, play, hand, canDeploy, DT } from './sim.js';
import { createAI, OPPONENTS } from './ai.js';
import { loadAll } from './assets.js';
import { createView } from './view.js';
import { layout, drawBattle, button, inside, bigCard, crowns, font, rr, C } from './hud.js';
import { audio } from './audio.js';

const gl = document.getElementById('gl'), ui = document.getElementById('ui'), g = ui.getContext('2d');
const SAVE = 'elemental-cycle.v2';
const save = (() => { try { return { beaten: 0, sound: true, ...JSON.parse(localStorage.getItem(SAVE) || '{}') }; } catch { return { beaten: 0, sound: true }; } })();
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch {} };

let L, view, art = {}, screen = 'loading', progress = 0, s = null, ai = null, level = Math.min(save.beaten, OPPONENTS.length - 1);
let paused = false, banner = null, buttons = {}, acc = 0, last = performance.now(), result = null, endT = 0;
const input = { drag: null };

function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  ui.width = w * dpr; ui.height = h * dpr; ui.style.width = w + 'px'; ui.style.height = h + 'px';
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  L = layout(w, h);
  view?.resize(w, h, screen === 'battle' ? L.top + 4 : 70, screen === 'battle' ? L.bottom + 4 : 150);
}
addEventListener('resize', resize);

async function boot() {
  view = createView(gl);
  resize();
  requestAnimationFrame(frame);
  await loadAll(p => { progress = p; });
  view.buildWorld();
  art = view.portraits(Object.keys(CARDS));
  s = createBattle(); view.sync(s, 0);
  screen = 'title'; resize();
}

function startBattle() {
  view.reset();
  s = createBattle();
  s.manaRate = [1, OPPONENTS[level].mana];
  ai = createAI(1, level);
  screen = 'battle'; paused = false; result = null; banner = null; resize();
  audio.music('battle');
}

function finish() {
  const won = s.winner === 0;
  if (won && level >= save.beaten) { save.beaten = Math.min(OPPONENTS.length, level + 1); store(); }
  result = { won, draw: s.winner === -1, crowns: [...s.crowns] };
  audio.play(won ? 'win' : 'lose');
  audio.music(null);
  screen = 'result';
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (screen === 'battle' && !paused) {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      ai(s, DT);
      step(s, DT);
      for (const e of s.events) {
        if (e.type === 'overtime') banner = { text: 'OVERTIME', t: 2 };
        if (e.type === 'fall') banner = { text: e.building.side === 0 ? 'TOWER LOST' : 'TOWER DOWN', t: 1.4, color: TEAM_COLOR[1 - e.building.side] };
        audio.event(e);
      }
      if (s.time <= 60 && s.time > 60 - DT && !s.overtime) banner = { text: 'DOUBLE MANA', t: 1.6 };
      view.onEvents(s.events); s.events.length = 0;
      if (s.over) { endT += DT; if (endT > 2.2) { endT = 0; finish(); break; } }
    }
  }
  if (view) {
    if (s && screen !== 'loading') view.sync(s, screen === 'battle' && paused ? 0 : dt);
    view.render();
  }
  draw(dt);
  requestAnimationFrame(frame);
}

// ---------------- drawing ----------------
function draw(dt) {
  g.clearRect(0, 0, L.w, L.h);
  buttons = {};
  if (screen === 'loading') {
    g.fillStyle = C.bg; g.fillRect(0, 0, L.w, L.h);
    title(L.h * 0.38);
    g.fillStyle = C.line; rr(g, L.w / 2 - 90, L.h * 0.5, 180, 8, 4); g.fill();
    g.fillStyle = C.accent; rr(g, L.w / 2 - 90, L.h * 0.5, 180 * progress, 8, 4); g.fill();
    return;
  }
  if (screen === 'battle' || screen === 'result') {
    drawBattle(g, L, s, view, art, input);
    if (banner) {
      banner.t -= dt; if (banner.t <= 0) banner = null;
      else { g.globalAlpha = Math.min(1, banner.t * 3); g.fillStyle = 'rgba(21,23,22,.8)'; rr(g, 0, L.h * 0.42, L.w, 54, 0); g.fill();
        g.fillStyle = banner.color || C.accent; g.font = font(30, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(banner.text, L.w / 2, L.h * 0.42 + 28); g.globalAlpha = 1; }
    }
    if (screen === 'battle') buttons.pause = L.pause;
  }
  if (screen === 'battle' && paused) drawPause();
  if (screen === 'result') drawResult();
  if (screen === 'title') drawTitle();
  if (screen === 'chart') drawChart();
}

function title(y) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font(Math.min(44, L.w / 8.5), 900);
  g.lineWidth = 8; g.strokeStyle = C.bg; g.lineJoin = 'round';
  const t1 = 'ELEMENTAL', t2 = 'CYCLE';
  g.strokeText(t1, L.w / 2, y); g.strokeText(t2, L.w / 2, y + 44);
  const grd = g.createLinearGradient(L.w / 2 - 120, 0, L.w / 2 + 120, 0);
  grd.addColorStop(0, EL_COLOR.fire); grd.addColorStop(0.5, EL_COLOR.plant); grd.addColorStop(1, EL_COLOR.water);
  g.fillStyle = grd; g.fillText(t1, L.w / 2, y); g.fillStyle = C.text; g.fillText(t2, L.w / 2, y + 44);
}

function drawTitle() {
  g.fillStyle = 'rgba(21,23,22,.35)'; g.fillRect(0, 0, L.w, L.h);
  title(Math.max(70, L.h * 0.13));
  // the ladder
  const n = OPPONENTS.length, r = Math.min(26, (L.w - 60) / n / 2 - 4), gap = (L.w - 40) / n, y = L.h - 210;
  g.strokeStyle = 'rgba(244,245,239,.35)'; g.lineWidth = 4; g.beginPath(); g.moveTo(20 + gap / 2, y); g.lineTo(20 + gap * (n - 0.5), y); g.stroke();
  for (let i = 0; i < n; i++) {
    const x = 20 + gap * (i + 0.5), open = i <= save.beaten, beaten = i < save.beaten, sel = i === level;
    g.fillStyle = sel ? C.accent : beaten ? '#ffd04a' : open ? C.surface : '#2a2d2b';
    g.beginPath(); g.arc(x, y, sel ? r + 4 : r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = C.bg; g.lineWidth = 3; g.stroke();
    g.fillStyle = sel || beaten ? C.bg : open ? C.text : '#5b605a'; g.font = font(sel ? 22 : 18, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), x, y + 1);
    if (open) buttons['lvl' + i] = { x: x - r - 4, y: y - r - 4, w: 2 * r + 8, h: 2 * r + 8 };
  }
  const B = { x: L.w / 2 - 110, y: L.h - 150, w: 220, h: 62 };
  button(g, B, 'BATTLE', { primary: true, size: 26 }); buttons.battle = B;
  const Q = { x: 14, y: L.h - 64, w: 48, h: 48 }; button(g, Q, '?'); buttons.chart = Q;
  const S = { x: L.w - 62, y: L.h - 64, w: 48, h: 48 }; soundIcon(S); buttons.sound = S;
}

function soundIcon(R) {
  button(g, R, '');
  const x = R.x + R.w / 2 - 6, y = R.y + R.h / 2;
  g.fillStyle = C.text; g.beginPath(); g.moveTo(x - 7, y - 5); g.lineTo(x - 2, y - 5); g.lineTo(x + 5, y - 11); g.lineTo(x + 5, y + 11); g.lineTo(x - 2, y + 5); g.lineTo(x - 7, y + 5); g.closePath(); g.fill();
  g.strokeStyle = C.text; g.lineWidth = 2.5;
  if (save.sound) { g.beginPath(); g.arc(x + 6, y, 8, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(x + 6, y, 13, -0.8, 0.8); g.stroke(); }
  else { g.beginPath(); g.moveTo(x + 10, y - 6); g.lineTo(x + 20, y + 6); g.moveTo(x + 20, y - 6); g.lineTo(x + 10, y + 6); g.stroke(); }
}

function drawChart() {
  g.fillStyle = 'rgba(21,23,22,.94)'; g.fillRect(0, 0, L.w, L.h);
  const pad = 14, top = 70;
  // the two triangles: element (colour) and form (shape)
  const tri = (cx, cy, rad, nodes, drawNode) => {
    const pts = nodes.map((_, i) => [cx + Math.cos(-Math.PI / 2 + i * 2 * Math.PI / 3) * rad, cy + Math.sin(-Math.PI / 2 + i * 2 * Math.PI / 3) * rad]);
    g.strokeStyle = C.text; g.fillStyle = C.text; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const a = pts[i], b = pts[(i + 1) % 3]; arrow(a, b, rad * 0.42); }
    pts.forEach((p, i) => drawNode(p, nodes[i]));
  };
  const arrow = (a, b, cut) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
    const s0 = [a[0] + ux * cut, a[1] + uy * cut], s1 = [b[0] - ux * cut, b[1] - uy * cut];
    g.beginPath(); g.moveTo(...s0); g.lineTo(...s1); g.stroke();
    g.beginPath(); g.moveTo(s1[0] + ux * 4, s1[1] + uy * 4); g.lineTo(s1[0] - ux * 9 - uy * 7, s1[1] - uy * 9 + ux * 7); g.lineTo(s1[0] - ux * 9 + uy * 7, s1[1] - uy * 9 - ux * 7); g.closePath(); g.fill();
  };
  const tr = Math.min(62, L.w / 7);
  tri(L.w * 0.27, top + tr + 6, tr, ELEMENTS, (p, el) => { g.fillStyle = EL_COLOR[el]; g.beginPath(); g.arc(p[0], p[1], tr * 0.34, 0, Math.PI * 2); g.fill(); });
  tri(L.w * 0.73, top + tr + 6, tr, ['horde', 'brute', 'blast'], (p, f) => { const id = `water-${f}`, sz = tr * 1.35; g.fillStyle = C.surface; g.beginPath(); g.arc(p[0], p[1], tr * 0.4, 0, Math.PI * 2); g.fill(); g.drawImage(art[id], p[0] - sz / 2, p[1] - sz / 2, sz, sz); });
  // the grid
  const gy = top + tr * 2.3 + 20, cw = (L.w - pad * 2 - 16) / 3, ch = Math.min(cw * 1.25, (L.h - gy - 90) / 3 - 8);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const card = CARDS[`${ELEMENTS[r]}-${FORMS[c]}`];
    bigCard(g, art, card, pad + c * (cw + 8), gy + r * (ch + 8), cw, ch, true, false);
  }
  const B = { x: L.w / 2 - 80, y: L.h - 72, w: 160, h: 52 }; button(g, B, 'BACK', { size: 20 }); buttons.back = B;
}

function drawPause() {
  g.fillStyle = 'rgba(21,23,22,.8)'; g.fillRect(0, 0, L.w, L.h);
  const R = { x: L.w / 2 - 110, y: L.h * 0.38, w: 220, h: 58 }; button(g, R, 'RESUME', { primary: true, size: 22 }); buttons.resume = R;
  const Q = { x: L.w / 2 - 110, y: L.h * 0.38 + 74, w: 220, h: 54 }; button(g, Q, 'QUIT', { size: 20 }); buttons.quit = Q;
  const S = { x: L.w / 2 - 24, y: L.h * 0.38 + 146, w: 48, h: 48 }; soundIcon(S); buttons.sound = S;
}

function drawResult() {
  g.fillStyle = 'rgba(21,23,22,.72)'; g.fillRect(0, 0, L.w, L.h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font(48, 900);
  g.fillStyle = result.draw ? C.text : result.won ? TEAM_COLOR[0] : TEAM_COLOR[1];
  g.fillText(result.draw ? 'DRAW' : result.won ? 'VICTORY' : 'DEFEAT', L.w / 2, L.h * 0.34);
  g.save(); g.translate(L.w / 2 - 50, L.h * 0.34 + 56); g.scale(1.6, 1.6); crowns(g, 0, 0, result.crowns[0], TEAM_COLOR[0]); g.restore();
  g.font = font(20); g.fillStyle = C.muted; g.fillText(`${result.crowns[0]} – ${result.crowns[1]}`, L.w / 2, L.h * 0.34 + 96);
  const B = { x: L.w / 2 - 110, y: L.h * 0.6, w: 220, h: 58 }; button(g, B, 'CONTINUE', { primary: true, size: 22 }); buttons.cont = B;
}

// ---------------- input ----------------
const pt = e => [e.clientX, e.clientY];
ui.addEventListener('pointerdown', e => {
  audio.unlock(save.sound);
  const [x, y] = pt(e);
  for (const k in buttons) if (inside(buttons[k], x, y)) return press(k);
  if (screen !== 'battle' || paused || s.over) return;
  const i = L.cards.findIndex(R => inside(R, x, y));
  if (i >= 0) {
    const card = hand(s, 0)[i];
    input.drag = { slot: i, card, x, y, moved: false, sticky: input.drag?.slot === i && input.drag.sticky };
    ui.setPointerCapture(e.pointerId);
    return;
  }
  if (input.drag?.sticky) tryPlay(x, y);
});
ui.addEventListener('pointermove', e => {
  if (!input.drag) return;
  const [x, y] = pt(e);
  if (Math.hypot(x - input.drag.x, y - input.drag.y) > 10) input.drag.moved = true;
  if (input.drag.moved) ghostAt(x, y);
});
ui.addEventListener('pointerup', e => {
  if (!input.drag) return;
  const [x, y] = pt(e);
  if (!input.drag.moved) { input.drag.sticky = true; return; }  // tap a card, then tap the ground
  tryPlay(x, y);
});
function ghostAt(x, y) {
  const p = y < L.h - L.bottom ? view.pick(x, y - 30) : null;
  input.drag.at = p;
  if (!p) return view.showGhost(null);
  view.showGhost(input.drag.card.id, p[0], p[1], canDeploy(s, 0, p[0], p[1]) && s.mana[0] >= input.drag.card.cost);
}
function tryPlay(x, y) {
  const d = input.drag; input.drag = null; view.showGhost(null);
  if (y >= L.h - L.bottom) return;
  const p = view.pick(x, y - (d.moved ? 30 : 0)); if (!p) return;
  if (play(s, 0, d.slot, p[0], p[1])) { view.onEvents(s.events.filter(e => e.type !== 'end')); s.events.length = 0; audio.play('deploy'); }
  else audio.play('nope');
}
function press(k) {
  audio.play('tap');
  if (k === 'battle') startBattle();
  else if (k.startsWith('lvl')) level = +k.slice(3);
  else if (k === 'chart') screen = 'chart';
  else if (k === 'back') screen = 'title';
  else if (k === 'sound') { save.sound = !save.sound; store(); audio.enable(save.sound); }
  else if (k === 'pause') { paused = true; input.drag = null; view.showGhost(null); }
  else if (k === 'resume') paused = false;
  else if (k === 'quit') { paused = false; toTitle(); }
  else if (k === 'cont') toTitle();
}
function toTitle() {
  view.reset(); s = createBattle(); screen = 'title'; resize(); audio.music('menu');
  level = Math.min(save.beaten, OPPONENTS.length - 1);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'battle') paused = true; audio.suspend(document.hidden); });

window.__ec = { get s() { return s; }, layout: () => L, win: () => { s.crowns = [3, 0]; s.over = true; s.winner = 0; }, start: l => { level = l; startBattle(); }, play: (i, x, y) => play(s, 0, i, x, y), view: () => view, screen: () => screen, setScreen: v => { screen = v; } };
boot();
