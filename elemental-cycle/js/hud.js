// 2D layer over the arena: hand, mana, timer, health bars, counter hints and the menus.
import { W, H, RIVER, CARDS, EL_COLOR, TEAM_COLOR, ELEMENTS, FORMS, MANA } from './data.js';
import { hand, nextHand, canDeploy } from './sim.js';
import { counterScore } from './ai.js';

export const C = { bg: '#151716', surface: '#1c1f1d', text: '#f4f5ef', muted: '#a7aca5', line: '#343832', accent: '#d6f675' };
const FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif';
export const font = (px, w = 800) => `${w} ${px}px ${FONT}`;

export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// layout in CSS pixels
export function layout(w, h) {
  const pad = 10, top = 54;
  const cardW = Math.min(118, (w - pad * 2 - 16) / 3), cardH = cardW * 1.25;
  const manaH = 22, nextH = 26;
  const bottom = cardH + manaH + nextH + 30;
  const x0 = (w - (cardW * 3 + 16)) / 2;
  const cards = [0, 1, 2].map(i => ({ x: x0 + i * (cardW + 8), y: h - bottom + nextH + 8, w: cardW, h: cardH }));
  return { w, h, top, bottom, cards, mana: { x: x0, y: h - manaH - 12, w: cardW * 3 + 16, h: manaH }, nextH, pause: { x: 10, y: 8, w: 40, h: 38 } };
}

export function drawBattle(g, L, s, view, art, ui) {
  const side = 0;
  // ---- health bars ----
  for (const b of s.buildings) {
    if (b.hp <= 0) continue;
    const bv = view.buildingViews.get(b.id); if (!bv) continue;
    const [x, y] = view.project(b.x, b.y, bv.top);
    const bw = b.key === 'keep' ? 64 : 50;
    bar(g, x - bw / 2, y - 8, bw, 9, b.hp / b.max, TEAM_COLOR[b.side]);
    if (b.key === 'keep' && !b.active) { g.fillStyle = 'rgba(21,23,22,.75)'; g.font = font(11); g.textAlign = 'center'; }
  }
  for (const u of s.units) {
    if (u.hp >= u.max && u.deploy <= 0) continue;
    const v = view.unitViews.get(u.id); if (!v) continue;
    const [x, y] = view.project(u.x, u.y, v.height + 0.35);
    const bw = u.form === 'brute' ? 34 : u.form === 'blast' ? 24 : 16;
    if (u.deploy > 0) { ring(g, x, y + 2, 7, 1 - u.deploy / 0.8, TEAM_COLOR[u.side]); continue; }
    bar(g, x - bw / 2, y - 3, bw, 5, u.hp / u.max, TEAM_COLOR[u.side]);
  }

  // ---- placing a card: forbidden ground, counter hints ----
  if (ui.drag?.card) {
    const card = ui.drag.card;
    g.fillStyle = 'rgba(224,69,123,.16)';
    const lanes = [[0, W / 2], [W / 2, W]];
    for (const [a, b] of lanes) {
      const open = canDeploy(s, side, (a + b) / 2, RIVER[1] + 1);
      quad(g, view, a, RIVER[0] - 0.4, b, open ? RIVER[1] + 0.4 : H);
      if (open) quad(g, view, a, H - 10, b, H);
    }
    for (const u of s.units) {
      if (u.side === side) continue;
      const v = view.unitViews.get(u.id); if (!v) continue;
      const sc = counterScore(card, u); if (!sc) continue;
      const [x, y] = view.project(u.x, u.y, v.height + 0.9);
      chevrons(g, x, y, sc);
    }
  }

  // ---- top bar ----
  g.fillStyle = 'rgba(21,23,22,.82)'; rr(g, 0, 0, L.w, L.top, 0); g.fill();
  button(g, L.pause, 'pause');
  const t = Math.max(0, Math.ceil(s.time)), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
  g.textAlign = 'right'; g.textBaseline = 'middle';
  g.fillStyle = s.overtime ? '#ffb347' : (s.time <= 60 ? C.accent : C.text);
  g.font = font(24); g.fillText(`${mm}:${ss}`, L.w - 14, 27);
  // crowns: theirs on top, yours below
  crowns(g, L.w - 170, 17, s.crowns[1], TEAM_COLOR[1]);
  crowns(g, L.w - 170, 37, s.crowns[0], TEAM_COLOR[0]);
  // their hand, face up
  const eh = hand(s, 1), mw = 34;
  for (let i = 0; i < 3; i++) miniCard(g, art, eh[i], 62 + i * (mw + 6), 8, mw, 38);

  // ---- hand ----
  const mine = hand(s, side), next = nextHand(s, side), mana = s.mana[side];
  g.fillStyle = 'rgba(21,23,22,.88)'; rr(g, 0, L.h - L.bottom, L.w, L.bottom, 0); g.fill();
  for (let i = 0; i < 3; i++) {
    const R = L.cards[i], c = mine[i];
    const lifted = ui.drag?.slot === i;
    // what this slot becomes after you play it
    const nx = R.x + R.w / 2 - 34, ny = R.y - L.nextH - 4;
    g.globalAlpha = 0.85;
    g.fillStyle = C.surface; rr(g, nx, ny, 68, L.nextH, 8); g.fill();
    g.strokeStyle = EL_COLOR[next[i].el]; g.lineWidth = 1.5; g.stroke();
    if (art[next[i].id]) g.drawImage(art[next[i].id], nx + 2, ny - 4, L.nextH + 4, L.nextH + 4);
    g.fillStyle = C.muted; g.font = font(11, 700); g.textAlign = 'left'; g.fillText(next[i].name, nx + L.nextH + 6, ny + L.nextH / 2 + 1, 68 - L.nextH - 8);
    g.globalAlpha = 1;
    bigCard(g, art, c, R.x, R.y - (lifted ? 10 : 0), R.w, R.h, mana >= c.cost, lifted);
  }
  // mana
  const M = L.mana;
  g.fillStyle = '#0b0c0b'; rr(g, M.x, M.y, M.w, M.h, M.h / 2); g.fill();
  const seg = (M.w - 34) / MANA.max;
  for (let i = 0; i < MANA.max; i++) {
    const f = Math.max(0, Math.min(1, mana - i));
    if (f <= 0) continue;
    g.fillStyle = f >= 1 ? '#c86bff' : 'rgba(200,107,255,.45)';
    rr(g, M.x + 32 + i * seg + 1, M.y + 3, (seg - 2) * f, M.h - 6, 5); g.fill();
  }
  g.fillStyle = C.text; g.font = font(17); g.textAlign = 'center'; g.fillText(Math.floor(mana), M.x + 16, M.y + M.h / 2 + 1);
}

function bar(g, x, y, w, h, f, color) {
  g.fillStyle = 'rgba(12,13,12,.78)'; rr(g, x - 1.5, y - 1.5, w + 3, h + 3, (h + 3) / 2); g.fill();
  g.fillStyle = color; rr(g, x, y, Math.max(h, w * Math.max(0, f)), h, h / 2); g.fill();
}
function ring(g, x, y, r, f, color) {
  g.strokeStyle = 'rgba(12,13,12,.6)'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = color; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); g.stroke();
}
function quad(g, view, x0, y0, x1, y1) {
  const p = [view.project(x0, y0), view.project(x1, y0), view.project(x1, y1), view.project(x0, y1)];
  g.beginPath(); g.moveTo(...p[0]); for (const q of p.slice(1)) g.lineTo(...q); g.closePath(); g.fill();
}
function chevrons(g, x, y, score) {
  const up = score > 0, n = Math.abs(score) >= 3 ? 2 : 1;
  g.fillStyle = up ? '#7cf06b' : '#ff5a6e'; g.strokeStyle = 'rgba(12,13,12,.85)'; g.lineWidth = 3; g.lineJoin = 'round';
  for (let k = 0; k < n; k++) {
    const yy = y - k * 9 * (up ? 1 : -1);
    g.beginPath();
    if (up) { g.moveTo(x - 9, yy + 4); g.lineTo(x, yy - 5); g.lineTo(x + 9, yy + 4); g.lineTo(x + 5, yy + 6); g.lineTo(x, yy + 1); g.lineTo(x - 5, yy + 6); }
    else { g.moveTo(x - 9, yy - 4); g.lineTo(x, yy + 5); g.lineTo(x + 9, yy - 4); g.lineTo(x + 5, yy - 6); g.lineTo(x, yy - 1); g.lineTo(x - 5, yy - 6); }
    g.closePath(); g.stroke(); g.fill();
  }
}
export function crowns(g, x, y, n, color) {
  for (let i = 0; i < 3; i++) {
    const cx = x + i * 22;
    g.fillStyle = i < n ? color : 'rgba(244,245,239,.16)';
    g.beginPath(); g.moveTo(cx - 8, y + 6); g.lineTo(cx - 9, y - 4); g.lineTo(cx - 4, y); g.lineTo(cx, y - 7); g.lineTo(cx + 4, y); g.lineTo(cx + 9, y - 4); g.lineTo(cx + 8, y + 6); g.closePath(); g.fill();
  }
}
export function bigCard(g, art, c, x, y, w, h, ok, lifted) {
  g.save();
  g.fillStyle = C.surface; rr(g, x, y, w, h, 12); g.fill();
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, EL_COLOR[c.el] + '55'); grad.addColorStop(1, EL_COLOR[c.el] + '10');
  g.fillStyle = grad; rr(g, x, y, w, h, 12); g.fill();
  g.save(); rr(g, x, y, w, h, 12); g.clip();
  if (art[c.id]) g.drawImage(art[c.id], x + w / 2 - h * 0.48, y - h * 0.02, h * 0.96, h * 0.96);
  g.restore();
  g.lineWidth = lifted ? 4 : 3; g.strokeStyle = EL_COLOR[c.el]; rr(g, x + 1.5, y + 1.5, w - 3, h - 3, 11); g.stroke();
  g.fillStyle = 'rgba(12,13,12,.72)'; rr(g, x + 4, y + h - 24, w - 8, 20, 7); g.fill();
  g.fillStyle = C.text; g.font = font(13); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(c.name, x + w / 2, y + h - 14, w - 12);
  // cost
  g.fillStyle = '#c86bff'; g.beginPath(); g.arc(x + 15, y + 15, 12, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(12,13,12,.8)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#fff'; g.font = font(15); g.fillText(c.cost, x + 15, y + 16);
  if (!ok) { g.fillStyle = 'rgba(21,23,22,.55)'; rr(g, x, y, w, h, 12); g.fill(); }
  g.restore();
}
function miniCard(g, art, c, x, y, w, h) {
  g.fillStyle = C.surface; rr(g, x, y, w, h, 6); g.fill();
  g.save(); rr(g, x, y, w, h, 6); g.clip();
  if (art[c.id]) g.drawImage(art[c.id], x + w / 2 - h * 0.5, y, h, h);
  g.restore();
  g.strokeStyle = EL_COLOR[c.el]; g.lineWidth = 2; rr(g, x + 1, y + 1, w - 2, h - 2, 5); g.stroke();
  g.fillStyle = '#c86bff'; g.beginPath(); g.arc(x + w - 4, y + h - 4, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = font(10); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.cost, x + w - 4, y + h - 3.5);
}

export function button(g, R, label, { primary = false, size = 18 } = {}) {
  g.fillStyle = primary ? C.accent : 'rgba(28,31,29,.92)'; rr(g, R.x, R.y, R.w, R.h, 12); g.fill();
  g.strokeStyle = primary ? C.accent : C.line; g.lineWidth = 2; g.stroke();
  g.fillStyle = primary ? C.bg : C.text;
  if (label === 'pause') { g.fillRect(R.x + R.w / 2 - 7, R.y + 11, 5, R.h - 22); g.fillRect(R.x + R.w / 2 + 2, R.y + 11, 5, R.h - 22); return; }
  if (label === '?') { g.font = font(20); } else g.font = font(size);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, R.x + R.w / 2, R.y + R.h / 2 + 1);
}

export const inside = (R, x, y) => R && x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h;
export { ELEMENTS, FORMS };
