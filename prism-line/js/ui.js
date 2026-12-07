// Canvas UI, in world units so it sits at the same scale as the game.
// Type is Archivo Black throughout. Buttons are ink slabs with a blue misprint under them.
import { INK, WORLD_W, GRID, GRID_Y, TRACK_W } from './config.js';
import { FAMILIES, ENCOUNTERS, VARIANT_FROM, isStub } from './encounters.js';
import { drawCoin, drawWorld, PLATES } from './render.js';
import { makeCourse } from './course.js';

const FAINT = '#d3c7ae';
/** An encounter's shape drawn as a solid silhouette, centred on (cx, cy), fitting a size box. */
export function drawGlyph(ctx, F, cx, cy, size, colour, weight = .62) {
  const wW = 10 * GRID, wH = F.h * GRID_Y, k = size / Math.max(wW, wH);
  ctx.save(); ctx.translate(cx - 5 * GRID * k, cy + wH / 2 * k);
  ctx.strokeStyle = colour; ctx.lineWidth = TRACK_W * k * weight; ctx.lineCap = ctx.lineJoin = 'round';
  for (const st of F.strokes) { if (isStub(st, F)) continue; ctx.beginPath(); st.forEach(([x, y], i) => i ? ctx.lineTo(x * GRID * k, -y * GRID_Y * k) : ctx.moveTo(x * GRID * k, -y * GRID_Y * k)); ctx.stroke(); }
  ctx.restore();
}
const family = rec => FAMILIES[rec.alpha] ?? FAMILIES[0];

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

  // Tray: the run's encounters as small silhouettes, the one you are on in a paper block.
  const seq = run.course.letters, cur = run.letter, slide = fx.letterSlide ?? 0, cx = ox + WORLD_W / 2 * s, cy = top + 19 * s;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = -2; k <= 2; k++) {
    const i = cur + k; if (i < 0 || i >= seq.length) continue;
    const pos = k + slide, x = cx + pos * 40 * s;
    if (Math.abs(pos) > 2.4) continue;
    if (Math.abs(pos) < .5) {
      ctx.fillStyle = INK.paper; ctx.strokeStyle = INK.ink; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.roundRect(x - 19 * s, cy - 21 * s, 38 * s, 42 * s, 8 * s); ctx.fill(); ctx.stroke();
      drawGlyph(ctx, family(seq[i]), x, cy, 30 * s, INK.ink);
    } else {
      ctx.globalAlpha = Math.max(0, .62 - (Math.abs(pos) - 1) * .4); drawGlyph(ctx, family(seq[i]), x, cy, 22 * s, INK.paper); ctx.globalAlpha = 1;
    }
  }
  // Encounters cleared this run.
  ctx.fillStyle = INK.paper; ctx.font = font(15 * s); ctx.fillText(String(run.letter), cx, cy + 38 * s);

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

/** How many encounters (family + recipe) you have ever cleared. */
export const collected = save => ENCOUNTERS.filter(E => save.cleared[E.id]).length;

export function drawTitle(ctx, v, ui, save, actions, t) {
  const { s, ox, w, h } = v, content = 600 * s, top = Math.max(v.safeTop + 8 * s, (h - v.safeBottom - 70 * s - content) / 2);
  ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const L = ox + 26 * s;
  misprint(ctx, 'PRISM', L, top + 104 * s, 82 * s, INK.blue, INK.orange, -.035);
  misprint(ctx, 'LINE', L, top + 176 * s, 82 * s, INK.orange, INK.blue, .035);
  prismArt(ctx, ox, top + 196 * s, s);

  const by = top + 352 * s;
  ui.button(ctx, v, 'play', 24, by, WORLD_W - 52, 64, 'PLAY', { size: 26, action: actions.play });
  ui.button(ctx, v, 'collection', 24, by + 82 * s, WORLD_W - 52, 50, `ENCOUNTERS  ${collected(save)}/${ENCOUNTERS.length}`, { kind: 'orange', size: 17, action: actions.collection });

  // Best run and coins.
  ctx.fillStyle = INK.ink; ctx.font = font(14 * s); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const iy = by + 168 * s;
  ctx.fillText(save.runs ? `BEST  ${save.best}` : '', L, iy);
  ctx.textAlign = 'right'; ctx.fillText(String(save.coins), ox + (WORLD_W - 26) * s, iy);
  const cw = ctx.measureText(String(save.coins)).width; drawCoin(ctx, ox + (WORLD_W - 26) * s - cw - 14 * s, iy, 9 * s, 0, '');

  toggles(ctx, v, ui, save, actions, h - v.safeBottom - 54 * s);
}

/** A light ray entering an ink prism and leaving as the game's two inks. */
function prismArt(ctx, ox, y, s) {
  const X = x => ox + x * s, Y = yy => y + yy * s, ax = 200, ay = 8, bx = 140, by = 136, cx = 260, cy = 136;
  // Incoming ray, hitting the left face.
  ctx.strokeStyle = INK.ink; ctx.lineWidth = 6 * s; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(X(-10), Y(104)); ctx.lineTo(X(172), Y(76)); ctx.stroke();
  // Two bands fanning out of the right face, then the prism printed over them.
  const band = (c, y0, y1, e0, e1, dx) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(X(226 + dx), Y(y0)); ctx.lineTo(X(410), Y(e0)); ctx.lineTo(X(410), Y(e1)); ctx.lineTo(X(232 + dx), Y(y1)); ctx.closePath(); ctx.fill(); };
  band(INK.orange, 66, 82, 36, 78, 0); band(INK.yellow, 82, 92, 78, 100, 2); band(INK.blue, 92, 106, 100, 146, 4);
  ctx.fillStyle = INK.blue; ctx.beginPath(); ctx.moveTo(X(ax - 5), Y(ay + 5)); ctx.lineTo(X(bx - 5), Y(by + 5)); ctx.lineTo(X(cx - 5), Y(cy + 5)); ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK.ink; ctx.beginPath(); ctx.moveTo(X(ax), Y(ay)); ctx.lineTo(X(bx), Y(by)); ctx.lineTo(X(cx), Y(cy)); ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK.paper; ctx.beginPath(); ctx.moveTo(X(172), Y(76)); ctx.lineTo(X(229), Y(86)); ctx.lineTo(X(229), Y(80)); ctx.closePath(); ctx.fill();
}

/** The atlas: every letter and shape you can meet, then each one's recipes with a live preview. */
const previews = new Map();
function preview(fi, v, open) {
  const key = `${fi}:${v}:${open}`;
  if (!previews.has(key)) {
    const F = FAMILIES[fi], E = ENCOUNTERS.find(e => e.family === fi && e.v === v), c = makeCourse();
    const rec = c.addLetter(open ? E : { ...E, hazards: [], coins: [], big: [], pairs: [] }, fi);
    // The drawn shape's own bounds (no lead-in track), so the preview frames exactly the shape.
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const st of c.strokes) if (!st.link && !st.stub) for (const [x, y] of st.pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    const m = TRACK_W / 2 + 14;
    previews.set(key, { course: c, rec, F, box: [x0 - m, y0 - m, x1 + m, y1 + m] });
  }
  return previews.get(key);
}
const GROUPS = [['LETTERS', F => F.kind !== 'shape' && F.kind !== 'field'], ['SHAPES', F => F.kind === 'shape'], ['FIELDS', F => F.kind === 'field']];
export function drawCollection(ctx, v, ui, save, browse, actions, t) {
  const { s, ox, w, h } = v, top = v.safeTop + 14 * s, bottom = h - v.safeBottom - 14 * s;
  ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);
  ui.button(ctx, v, 'back', 10, top, 92, 40, 'BACK', { kind: 'text', size: 15, action: actions.back });
  ctx.textBaseline = 'middle';
  if (browse.f === null) {
    ctx.textAlign = 'right'; ctx.fillStyle = INK.ink; ctx.font = font(15 * s);
    ctx.fillText(`${collected(save)}/${ENCOUNTERS.length}`, ox + (WORLD_W - 20) * s, top + 20 * s);
    ctx.textAlign = 'left'; misprint(ctx, 'ENCOUNTERS', ox + 20 * s, top + 74 * s, 34 * s, INK.blue, INK.orange, -.03);
    const cols = 6, tw = (WORLD_W - 28) / cols, gy = top + 98 * s, LH = 26;
    const groups = GROUPS.map(([name, f]) => [name, FAMILIES.map((F, i) => [F, i]).filter(([F]) => f(F))]).filter(g => g[1].length);
    const rows = groups.reduce((n, g) => n + Math.ceil(g[1].length / cols), 0);
    const th = Math.min(92, ((bottom - gy) / s - groups.length * LH) / rows);
    let y = gy;
    for (const [name, list] of groups) {
      ctx.textAlign = 'left'; ctx.fillStyle = INK.ink; ctx.font = font(12 * s); ctx.fillText(name, ox + 20 * s, y + 12 * s);
      y += LH * s;
      list.forEach(([F, i], n) => {
        const x = ox + (14 + (n % cols) * tw) * s, ty = y + Math.floor(n / cols) * th * s, ids = ENCOUNTERS.filter(E => E.family === i), got = ids.filter(E => save.cleared[E.id]).length;
        ctx.fillStyle = INK.paperShade; ctx.beginPath(); ctx.roundRect(x + 3 * s, ty + 3 * s, (tw - 6) * s, (th - 6) * s, 8 * s); ctx.fill();
        drawGlyph(ctx, F, x + tw / 2 * s, ty + (th / 2 - 6) * s, Math.min(tw * .78, th - 26) * s, got ? INK.ink : FAINT, .8);
        const pw = 10 * s, px = x + tw / 2 * s - (ids.length - 1) * pw / 2, py = ty + (th - 13) * s;
        ids.forEach((E, k) => { ctx.beginPath(); ctx.arc(px + k * pw, py, 3.2 * s, 0, 7); if (save.cleared[E.id]) { ctx.fillStyle = INK.orange; ctx.fill(); } else { ctx.strokeStyle = FAINT; ctx.lineWidth = 1.5 * s; ctx.stroke(); } });
        ui.buttons.push({ id: 'fam' + i, x, y: ty, w: tw * s, h: th * s, action: () => actions.pick(i) });
      });
      y += Math.ceil(list.length / cols) * th * s;
    }
    return;
  }
  // One letter or shape: its name, a live preview of the chosen recipe, and the list of its recipes.
  const F = FAMILIES[browse.f], list = ENCOUNTERS.filter(E => E.family === browse.f), E = list[browse.v] ?? list[0], open = !!save.cleared[E.id];
  ctx.textAlign = 'right'; ctx.fillStyle = INK.ink; ctx.font = font(15 * s);
  ctx.fillText(`${list.filter(e => save.cleared[e.id]).length}/${list.length}`, ox + (WORLD_W - 20) * s, top + 20 * s);
  ctx.textAlign = 'left'; misprint(ctx, F.title.toUpperCase(), ox + 20 * s, top + 74 * s, 34 * s, INK.blue, INK.orange, -.03);
  const rowsH = list.length * 50 + 8, py0 = top + 98 * s, ph = Math.max(160, (bottom - py0) / s - rowsH - 14), px0 = ox + 14 * s, pw = (WORLD_W - 28) * s;
  const P = preview(browse.f, E.v, open), [bx0, by0, bx1, by1] = P.box, ps = Math.min(pw / Math.max(WORLD_W, bx1 - bx0), ph * s / (by1 - by0));
  const mid = (by0 + by1) / 2;
  ctx.save(); ctx.beginPath(); ctx.roundRect(px0, py0, pw, ph * s, 14 * s); ctx.clip();
  const pv = { s: ps, ox: px0 + pw / 2 - (bx0 + bx1) / 2 * ps, py: py0 + ph * s / 2, w: pw, h: ph * s, x0: px0, y0: py0, dpr: v.dpr };
  const fake = { course: P.course, scroll: mid, clock: t * 2.4, collected: new Set(), darts: new Map(), riding: null, held: Math.floor(t / 1.6) % 2 === 0 };
  drawWorld(ctx, pv, fake, { plate: PLATES[browse.f % PLATES.length] }, t, { noPlayer: true, shapeOnly: true });
  ctx.restore();
  const y = py0 + (ph + 14) * s;
  list.forEach((e, k) => {
    const sel = e === E, got = save.cleared[e.id] ?? 0, ry = y + k * 50 * s;
    if (sel) { ctx.fillStyle = INK.paperShade; ctx.strokeStyle = INK.ink; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.roundRect(ox + 14 * s, ry, (WORLD_W - 28) * s, 44 * s, 10 * s); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = got ? INK.orange : FAINT; ctx.beginPath(); ctx.arc(ox + 36 * s, ry + 22 * s, 11 * s, 0, 7); ctx.fill();
    ctx.fillStyle = INK.ink; ctx.textAlign = 'center'; ctx.font = font(12 * s); ctx.fillText(String(k + 1), ox + 36 * s, ry + 23 * s);
    ctx.textAlign = 'left'; ctx.font = font(15 * s); ctx.fillStyle = got ? INK.ink : '#9d927d';
    ctx.fillText(got ? e.name : VARIANT_FROM[e.v] ? `FROM ENCOUNTER ${VARIANT_FROM[e.v] + 1}` : 'NOT CLEARED YET', ox + 56 * s, ry + 23 * s);
    if (got) { ctx.textAlign = 'right'; ctx.font = font(12 * s); ctx.fillStyle = INK.ink; ctx.fillText(`×${got}`, ox + (WORLD_W - 28) * s, ry + 23 * s); }
    ui.buttons.push({ id: 'rec' + k, x: ox + 14 * s, y: ry, w: (WORLD_W - 28) * s, h: 44 * s, action: () => actions.pickV(k) });
  });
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
  ctx.fillStyle = INK.ink; ctx.font = font(13 * s); ctx.fillText(r.newBest ? 'NEW BEST' : 'CLEARED', L, y + 40 * s);
  if (r.cause) { ctx.textAlign = 'right'; ctx.fillStyle = INK.pink; ctx.fillText(r.cause, ox + (WORLD_W - 32) * s, y + 40 * s); ctx.textAlign = 'left'; }
  misprint(ctx, String(r.score), L - 4 * s, y + 140 * s, 104 * s);
  const rx = ox + (WORLD_W - 32) * s; ctx.textAlign = 'right'; ctx.fillStyle = INK.ink;
  ctx.font = font(30 * s); ctx.fillText(`+${r.coins}`, rx, y + 92 * s);
  const cw = ctx.measureText(`+${r.coins}`).width; drawCoin(ctx, rx - cw - 18 * s, y + 81 * s, 12 * s, 0, '');
  ctx.fillStyle = INK.ink; ctx.font = font(13 * s); ctx.fillText(`BEST  ${r.best}`, rx, y + 122 * s);
  if (r.found) ctx.fillText(`ENCOUNTERS  +${r.found}`, rx, y + 146 * s);
  ui.button(ctx, v, 'again', 24, y + 170 * s, WORLD_W - 52, 62, 'AGAIN', { size: 24, action: actions.again });
  ui.button(ctx, v, 'menu', 24, y + 244 * s, WORLD_W - 52, 40, 'MENU', { kind: 'text', size: 15, action: actions.menu });
}

export function drawPause(ctx, v, ui, save, actions) {
  const { s } = v, y = card(ctx, v, 300, 1);
  ui.button(ctx, v, 'resume', 24, y + 34 * s, WORLD_W - 52, 62, 'RESUME', { size: 24, action: actions.resume });
  ui.button(ctx, v, 'menu', 24, y + 112 * s, WORLD_W - 52, 40, 'MENU', { kind: 'text', size: 15, action: actions.menu });
  toggles(ctx, v, ui, save, actions, y + 178 * s);
}
