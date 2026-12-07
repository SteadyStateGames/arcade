// Canvas UI, in world units so it sits at the same scale as the game.
// Type is Archivo Black throughout. Buttons are ink slabs with a blue misprint under them.
import { INK, WORLD_W } from './config.js';
import { LETTERS } from './letters.js';
import { drawCoin } from './render.js';

export const CHECKPOINTS = [0, 5, 10, 15, 20];
export const font = px => `${Math.round(px)}px "Archivo Black", system-ui, sans-serif`;

export class UI {
  constructor() { this.buttons = []; this.pressed = null; }
  begin() { this.buttons = []; }
  /** Registers a button for this frame and draws it. */
  button(ctx, v, id, x, y, w, h, label, { kind = 'ink', size = 24, action } = {}) {
    const { s, ox } = v, X = ox + x * s, Y = y, W = w * s, H = h * s, down = this.pressed === id;
    this.buttons.push({ id, x: X, y: Y, w: W, h: H, action });
    ctx.save(); if (down) { ctx.translate(X + W / 2, Y + H / 2); ctx.scale(.97, .97); ctx.translate(-X - W / 2, -Y - H / 2); }
    if (kind === 'ink') {
      ctx.fillStyle = INK.blue; ctx.beginPath(); ctx.roundRect(X + 4 * s, Y + 5 * s, W, H, 12 * s); ctx.fill();
      ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.roundRect(X, Y, W, H, 12 * s); ctx.fill();
      ctx.fillStyle = INK.paper;
    } else if (kind === 'orange') {
      ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.roundRect(X + 4 * s, Y + 5 * s, W, H, 12 * s); ctx.fill();
      ctx.fillStyle = INK.orange; ctx.beginPath(); ctx.roundRect(X, Y, W, H, 12 * s); ctx.fill();
      ctx.fillStyle = INK.ink;
    } else { ctx.fillStyle = INK.ink; }
    ctx.font = font(size * s); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, X + W / 2, Y + H / 2 + size * s * .06);
    ctx.restore();
  }
  hit(px, py) { for (let i = this.buttons.length - 1; i >= 0; i--) { const b = this.buttons[i]; if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b; } return null; }
}

/** Two-ink overprint: blue plate slightly off register under an orange (or given) plate. */
export function misprint(ctx, text, x, y, px, top = INK.orange, under = INK.blue, off = .045) {
  ctx.font = font(px);
  ctx.fillStyle = under; ctx.fillText(text, x - px * off, y + px * Math.abs(off));
  ctx.fillStyle = top; ctx.fillText(text, x, y);
}

export function drawHUD(ctx, v, run, fx, ui, onPause) {
  const { s, ox } = v, top = v.safeTop + 12 * s;
  // Pause: two paper bars, generous hit area.
  ui.buttons.push({ id: 'pause', x: ox, y: 0, w: 64 * s, h: top + 48 * s, action: onPause });
  ctx.fillStyle = INK.paper; ctx.globalAlpha = .9;
  ctx.beginPath(); ctx.roundRect(ox + 20 * s, top + 8 * s, 6 * s, 22 * s, 2 * s); ctx.roundRect(ox + 32 * s, top + 8 * s, 6 * s, 22 * s, 2 * s); ctx.fill(); ctx.globalAlpha = 1;

  // Letter tray: previous, current (paper block), next. Slides when the letter changes.
  const cur = Math.min(run.letter, LETTERS.length - 1), slide = fx.letterSlide ?? 0, cx = ox + WORLD_W / 2 * s, cy = top + 19 * s;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = -2; k <= 2; k++) {
    const i = cur + k; if (i < 0 || i >= LETTERS.length) continue;
    const pos = k + slide, x = cx + pos * 40 * s, d = Math.min(1, Math.abs(pos));
    if (Math.abs(pos) > 2.4) continue;
    if (Math.abs(pos) < .5) {
      ctx.fillStyle = INK.paper; ctx.strokeStyle = INK.ink; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.roundRect(x - 19 * s, cy - 21 * s, 38 * s, 42 * s, 8 * s); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK.ink; ctx.font = font(27 * s); ctx.fillText(LETTERS[i].ch, x, cy + 1.5 * s);
    } else {
      ctx.globalAlpha = Math.max(0, .62 - (Math.abs(pos) - 1) * .4); ctx.fillStyle = INK.paper; ctx.font = font(19 * s); ctx.fillText(LETTERS[i].ch, x, cy + 1 * s); ctx.globalAlpha = 1;
    }
    void d;
  }
  if (run.lap > 1) { ctx.fillStyle = INK.orange; ctx.font = font(11 * s); ctx.fillText(`LAP ${run.lap}`, cx, cy + 32 * s); }

  // Coins.
  const bump = fx.coinBump ?? 0, right = ox + (WORLD_W - 16) * s;
  ctx.font = font(22 * s * (1 + bump * .18)); ctx.textAlign = 'right'; ctx.fillStyle = INK.paper; ctx.fillText(String(fx.shownCoins ?? run.coins), right, cy + 1.5 * s);
  const tw = ctx.measureText(String(fx.shownCoins ?? run.coins)).width;
  drawCoin(ctx, right - tw - 16 * s, cy, 11 * s, 0, '');
  fx.coinTarget = [right - tw - 16 * s, cy];
}

export function drawHints(ctx, v, run) {
  const { s, ox } = v, y = v.py - 92 * s, cx = ox + WORLD_W / 2 * s;
  const chip = (x, colour, label) => {
    ctx.font = font(13 * s); const w = ctx.measureText(label).width + 40 * s;
    ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 16 * s, w, 32 * s, 16 * s); ctx.fill();
    ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x - w / 2 + 16 * s, y, 7 * s, 0, 7); ctx.fill();
    ctx.fillStyle = INK.paper; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, x - w / 2 + 29 * s, y + 1 * s);
  };
  chip(cx - 70 * s, INK.orange, 'HOLD'); chip(cx + 70 * s, INK.blue, 'LET GO');
}

export function drawTitle(ctx, v, ui, save, sel, actions, t) {
  const { s, ox, w, h } = v, content = 640 * s, top = Math.max(v.safeTop + 8 * s, (h - v.safeBottom - 70 * s - content) / 2);
  ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const L = ox + 26 * s;
  misprint(ctx, 'PRISM', L, top + 104 * s, 82 * s, INK.blue, INK.orange, -.035);
  misprint(ctx, 'LINE', L, top + 176 * s, 82 * s, INK.orange, INK.blue, .035);

  // The alphabet. Letters you have reached are printed; checkpoints can be started from.
  const reached = save.bestLetter, cols = 7, cell = 50, gx = (WORLD_W - cols * cell) / 2, gy = top / s + 214;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  LETTERS.forEach((Lt, i) => {
    const cx = ox + (gx + (i % cols + .5) * cell) * s, cy = (gy + Math.floor(i / cols) * cell + cell / 2) * s;
    const isCp = CHECKPOINTS.includes(i), open = isCp && i <= reached, chosen = i === sel;
    if (chosen) { ctx.fillStyle = INK.orange; ctx.beginPath(); ctx.arc(cx, cy, 21 * s, 0, 7); ctx.fill(); }
    else if (open && i > 0) { ctx.strokeStyle = INK.orange; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.arc(cx, cy, 20 * s, 0, 7); ctx.stroke(); }
    ctx.fillStyle = chosen ? INK.paper : i <= reached ? INK.ink : '#d6cab2';
    ctx.font = font(26 * s); ctx.fillText(Lt.ch, cx, cy + 1.5 * s);
    if (open) ui.buttons.push({ id: 'cp' + i, x: cx - 24 * s, y: cy - 24 * s, w: 48 * s, h: 48 * s, action: () => actions.select(i) });
  });

  const rows = Math.ceil(LETTERS.length / cols), by = (gy + rows * cell + 26) * s;
  ui.button(ctx, v, 'play', 24, by, WORLD_W - 52, 64, sel ? `PLAY FROM ${LETTERS[sel].ch}` : 'PLAY', { size: 26, action: actions.play });

  // Best run and coins.
  ctx.fillStyle = INK.ink; ctx.font = font(14 * s); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const iy = by + 98 * s;
  const best = save.bestLap > 1 ? `BEST  LAP ${save.bestLap} · ${LETTERS[save.bestLetter].ch}` : `BEST  ${LETTERS[Math.max(0, save.bestLetter)].ch}`;
  ctx.fillText(save.runs ? best : '', L, iy);
  ctx.textAlign = 'right'; ctx.fillText(String(save.coins), ox + (WORLD_W - 26) * s, iy);
  const cw = ctx.measureText(String(save.coins)).width; drawCoin(ctx, ox + (WORLD_W - 26) * s - cw - 14 * s, iy, 9 * s, 0, '');

  toggles(ctx, v, ui, save, actions, h - v.safeBottom - 54 * s);
}

function toggles(ctx, v, ui, save, actions, y) {
  const { s, ox } = v, cx = ox + WORLD_W / 2 * s;
  const icon = (x, kind, on) => {
    ctx.save(); ctx.translate(x, y + 20 * s); ctx.strokeStyle = ctx.fillStyle = INK.ink; ctx.lineWidth = 3 * s; ctx.lineCap = ctx.lineJoin = 'round';
    if (kind === 'sound') {
      ctx.beginPath(); ctx.moveTo(-10 * s, -5 * s); ctx.lineTo(-4 * s, -5 * s); ctx.lineTo(4 * s, -12 * s); ctx.lineTo(4 * s, 12 * s); ctx.lineTo(-4 * s, 5 * s); ctx.lineTo(-10 * s, 5 * s); ctx.closePath(); ctx.fill();
      if (on) { ctx.beginPath(); ctx.arc(6 * s, 0, 9 * s, -.8, .8); ctx.stroke(); }
    } else {
      ctx.beginPath(); ctx.arc(-5 * s, 8 * s, 5 * s, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, 8 * s); ctx.lineTo(0, -12 * s); ctx.lineTo(10 * s, -8 * s); ctx.stroke();
    }
    if (!on) { ctx.strokeStyle = INK.pink; ctx.beginPath(); ctx.moveTo(-13 * s, -13 * s); ctx.lineTo(13 * s, 13 * s); ctx.stroke(); }
    ctx.restore();
  };
  icon(cx - 30 * s, 'sound', save.sound); icon(cx + 30 * s, 'music', save.music);
  ui.buttons.push({ id: 'sound', x: cx - 54 * s, y, w: 48 * s, h: 44 * s, action: actions.sound });
  ui.buttons.push({ id: 'music', x: cx + 6 * s, y, w: 48 * s, h: 44 * s, action: actions.music });
}

/** Paper card rising from the bottom. k is 0..1 for the entrance. */
function card(ctx, v, height, k) {
  const { s, ox, h } = v, ease = 1 - (1 - k) ** 3, y = h - (height * s + v.safeBottom) * ease;
  ctx.fillStyle = `rgba(21,27,46,${.55 * ease})`; ctx.fillRect(0, 0, v.w, h);
  ctx.fillStyle = INK.paper; ctx.beginPath(); ctx.roundRect(ox + 8 * s, y, (WORLD_W - 16) * s, h - y + 30 * s, 22 * s); ctx.fill();
  return y;
}

export function drawResult(ctx, v, ui, r, actions, k) {
  const { s, ox } = v, y = card(ctx, v, 300, k), L = ox + 32 * s;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK.ink; ctx.font = font(13 * s); ctx.fillText(r.complete ? 'ALPHABET DONE' : 'REACHED', L, y + 40 * s);
  misprint(ctx, r.complete ? 'A–Z' : LETTERS[r.letter].ch, L - 4 * s, y + 140 * s, 104 * s);
  const rx = ox + (WORLD_W - 32) * s; ctx.textAlign = 'right'; ctx.fillStyle = INK.ink;
  ctx.font = font(30 * s); ctx.fillText(`+${r.coins}`, rx, y + 92 * s);
  const cw = ctx.measureText(`+${r.coins}`).width; drawCoin(ctx, rx - cw - 18 * s, y + 81 * s, 12 * s, 0, '');
  ctx.fillStyle = INK.ink; ctx.font = font(13 * s); ctx.fillText(`BEST  ${r.bestLabel}`, rx, y + 126 * s);
  ui.button(ctx, v, 'again', 24, y + 170 * s, WORLD_W - 52, 62, r.complete ? `LAP ${r.lap + 1}` : r.from ? `AGAIN FROM ${LETTERS[r.from].ch}` : 'AGAIN', { size: 24, action: actions.again });
  ui.button(ctx, v, 'menu', 24, y + 244 * s, WORLD_W - 52, 40, 'MENU', { kind: 'text', size: 15, action: actions.menu });
}

export function drawPause(ctx, v, ui, save, actions) {
  const { s } = v, y = card(ctx, v, 300, 1);
  ui.button(ctx, v, 'resume', 24, y + 34 * s, WORLD_W - 52, 62, 'RESUME', { size: 24, action: actions.resume });
  ui.button(ctx, v, 'menu', 24, y + 112 * s, WORLD_W - 52, 40, 'MENU', { kind: 'text', size: 15, action: actions.menu });
  toggles(ctx, v, ui, save, actions, y + 178 * s);
}
