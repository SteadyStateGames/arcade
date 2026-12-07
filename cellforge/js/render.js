'use strict';
/* Bubble Armada — rendering */
function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }

function bubble(c, x, y, r, fill, stroke, lw = 1.5) {
  circle(c, x, y, r);
  c.fillStyle = fill; c.fill();
  c.lineWidth = lw; c.strokeStyle = stroke; c.stroke();
  c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.4, r * 0.32, r * 0.18, -0.6, 0, TAU);
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
}

function drawBackground() {
  const h = G.def.hue, s = G.def.sat;
  const g = ctx.createRadialGradient(VW / 2, VH * 0.45, 0, VW / 2, VH / 2, Math.max(VW, VH) * 0.8);
  g.addColorStop(0, `hsl(${h},${s}%,16%)`);
  g.addColorStop(1, `hsl(${h},${s}%,5%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  drawLayer(0.3, 900, 3, 11, 0.06, 1.0);
  drawLayer(0.55, 700, 2, 23, 0.08, 0.8);
}
function drawLayer(f, T, per, seed, alpha, sc) {
  const z = G.cam.zoom * sc, h = G.def.hue;
  const cx = G.cam.x * f, cy = G.cam.y * f;
  const x0 = Math.floor((cx - VW / 2 / z - 200) / T), x1 = Math.floor((cx + VW / 2 / z + 200) / T);
  const y0 = Math.floor((cy - VH / 2 / z - 200) / T), y1 = Math.floor((cy + VH / 2 / z + 200) / T);
  for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
    for (let k = 0; k < per; k++) {
      const wx = (tx + hash(tx, ty, seed + k * 7)) * T, wy = (ty + hash(tx, ty, seed + k * 7 + 3)) * T;
      const r = (40 + hash(tx, ty, seed + k * 7 + 5) * 150) * z;
      const sx = VW / 2 + (wx - cx) * z + Math.sin(G.time * 0.2 + k + tx) * 6, sy = VH / 2 + (wy - cy) * z;
      if (sx < -r || sy < -r || sx > VW + r || sy > VH + r) continue;
      const hh = h + (hash(tx, ty, seed + k) - 0.5) * 50;
      const gg = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r);
      gg.addColorStop(0, `hsla(${hh},70%,60%,${alpha})`);
      gg.addColorStop(0.7, `hsla(${hh},70%,50%,${alpha * 0.6})`);
      gg.addColorStop(1, `hsla(${hh},70%,50%,0)`);
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
      // soft bubble rim + shine
      ctx.strokeStyle = `hsla(${hh},80%,75%,${alpha * 1.4})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, r * 0.8, 0, TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 1.6})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, sy, r * 0.62, 3.6, 4.4); ctx.stroke();
    }
  }
}

function drawPlankton(view) {
  const T = 320, h = G.def.hue;
  const x0 = Math.floor(view.x0 / T), x1 = Math.floor(view.x1 / T), y0 = Math.floor(view.y0 / T), y1 = Math.floor(view.y1 / T);
  ctx.fillStyle = `hsla(${h},60%,80%,0.22)`;
  ctx.beginPath();
  for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
    for (let k = 0; k < 4; k++) {
      const x = (tx + hash(tx, ty, 50 + k)) * T + Math.sin(G.time * 0.6 + k * 2 + tx) * 12;
      const y = (ty + hash(tx, ty, 60 + k)) * T + Math.cos(G.time * 0.5 + k + ty) * 12;
      const r = 1 + hash(tx, ty, 70 + k) * 2.4;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
    }
  }
  ctx.fill();
}

function drawBounds() {
  const h = G.def.hue, W = G.W, H = G.H, pad = 3000;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(-pad, -pad, W + pad * 2, pad);
  ctx.fillRect(-pad, H, W + pad * 2, pad);
  ctx.fillRect(-pad, 0, pad, H);
  ctx.fillRect(W, 0, pad, H);
  ctx.strokeStyle = `hsla(${h},80%,65%,0.35)`; ctx.lineWidth = 18;
  ctx.strokeRect(-9, -9, W + 18, H + 18);
  ctx.strokeStyle = `hsla(${h},90%,80%,0.7)`; ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, W, H);
}

// ---- Bubble Tanks style rendering helpers ----
// Player part opacity (Tank Editor slider). 1 = solid, 0.3 = see-through glass.
let PART_OPACITY = 1;
try { const v = parseFloat(localStorage.getItem('ba_opacity')); if (v >= 0.3 && v <= 1) PART_OPACITY = v; } catch (e) {}
let GLASS_OP = 0;   // floor for bubble fill alpha while drawing the player's tank
function glassBubble(c, x, y, r, hue, sat, light, alpha, lw) {
  if (r < 9) { // cheap path for small bubbles
    circle(c, x, y, r);
    c.fillStyle = `hsla(${hue},${sat}%,${light}%,${Math.max(alpha * 0.4, GLASS_OP)})`; c.fill();
    c.lineWidth = lw || 1.3; c.strokeStyle = `hsla(${hue},${sat}%,${Math.min(92, light + 28)}%,0.95)`; c.stroke();
    circle(c, x - r * 0.35, y - r * 0.38, r * 0.25); c.fillStyle = 'rgba(255,255,255,0.65)'; c.fill();
    return;
  }
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.05, x, y, r);
  const q = GLASS_OP;
  g.addColorStop(0, `hsla(${hue},${sat}%,${Math.min(96, light + 32)}%,${Math.max(alpha * 0.75, q)})`);
  g.addColorStop(0.65, `hsla(${hue},${sat}%,${light - q * 8}%,${Math.max(alpha * 0.28, q)})`);
  g.addColorStop(1, `hsla(${hue},${sat}%,${light - q * 16}%,${Math.max(alpha * 0.7, q)})`);
  circle(c, x, y, r); c.fillStyle = g; c.fill();
  c.lineWidth = lw || Math.max(1.4, r * 0.075); c.strokeStyle = `hsla(${hue},${sat}%,${Math.min(92, light + 28)}%,0.95)`; c.stroke();
  c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.3, r * 0.15, -0.6, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill();
  c.beginPath(); c.arc(x, y, r * 0.82, 0.4, 1.3); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, r * 0.05); c.stroke();
}
// glossy thorn pointing along +x from x0 (used by Ram Spikes and Spiked Bubbles)
function drawThorn(c, x0, len, w, hue, sat, light, under) {
  const path = () => { c.beginPath(); c.moveTo(x0, -w / 2); c.quadraticCurveTo(x0 + len * 0.5, -w * 0.4, x0 + len, 0); c.quadraticCurveTo(x0 + len * 0.5, w * 0.4, x0, w / 2); c.closePath(); };
  if (under) { path(); c.strokeStyle = 'rgba(3,8,14,0.6)'; c.lineWidth = Math.max(3, w * 0.32); c.stroke(); }
  path();
  const g = c.createLinearGradient(0, -w / 2, 0, w / 2);
  g.addColorStop(0, `hsla(${hue},${sat}%,${Math.min(97, light + 22)}%,0.97)`);
  g.addColorStop(0.5, `hsla(${hue},${sat}%,${light}%,0.8)`);
  g.addColorStop(1, `hsla(${hue},${sat}%,${light - 22}%,0.92)`);
  c.fillStyle = g; c.fill();
  c.strokeStyle = `hsla(${hue},${sat}%,${Math.min(97, light + 28)}%,1)`; c.lineWidth = Math.max(1.2, w * 0.09); c.stroke();
  c.beginPath(); c.moveTo(x0 + len * 0.1, -w * 0.22); c.quadraticCurveTo(x0 + len * 0.5, -w * 0.2, x0 + len * 0.86, -w * 0.03);
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = Math.max(1, w * 0.08); c.stroke();
}
function drawBarrel(c, a, len, w, hue, sat, light, flare) {
  c.save(); c.rotate(a);
  c.fillStyle = `hsla(${hue},${sat}%,${light}%,0.55)`; c.strokeStyle = `hsla(${hue},${sat}%,${Math.min(92, light + 25)}%,0.95)`; c.lineWidth = 1.8;
  c.beginPath();
  if (flare) { c.moveTo(0, -w / 2); c.lineTo(len, -w * 0.78); c.lineTo(len, w * 0.78); c.lineTo(0, w / 2); }
  else c.rect(0, -w / 2, len, w);
  c.closePath(); c.fill(); c.stroke();
  circle(c, len, 0, w * (flare ? 0.8 : 0.62)); c.stroke(); // muzzle bubble ring
  c.restore();
}


// ---- boss bubble fortresses ----
function drawBoss(c, b, t) {
  const r = b.r, h = b.hue, p = G.player;
  const look = Math.atan2(p.y - b.y, p.x - b.x);
  c.save(); c.translate(b.x, b.y);
  if (b.wind > 0) c.translate(rand(-4, 4), rand(-4, 4));
  const ag = c.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.7);
  ag.addColorStop(0, `hsla(${h},90%,60%,0.22)`); ag.addColorStop(1, `hsla(${h},90%,60%,0)`);
  circle(c, 0, 0, r * 1.7); c.fillStyle = ag; c.fill();
  c.lineCap = 'round';
  const deco = b.D.deco, sp = b.spin, n = b.final ? 16 : 10;
  // outer ring modules
  for (let i = 0; i < n; i++) {
    const a = sp + (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    switch (deco) {
      case 'spikes': case 'final': {
        c.save(); c.translate(ca * r, sa * r); c.rotate(a);
        c.fillStyle = `hsla(${h + 20},80%,72%,0.55)`; c.strokeStyle = `hsla(${h + 20},90%,85%,0.95)`; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-r * 0.08, -r * 0.12); c.lineTo(r * (deco === 'final' ? 0.34 : 0.28), 0); c.lineTo(-r * 0.08, r * 0.12); c.closePath(); c.fill(); c.stroke();
        c.restore(); break;
      }
      case 'chains':
        for (let j = 1; j <= 4; j++) {
          const u = j / 4, w = Math.sin(t * 4 + i + u * 4) * r * 0.1 * u;
          glassBubble(c, ca * (r + u * r * 0.5) - sa * w, sa * (r + u * r * 0.5) + ca * w, r * 0.09 * (1.2 - u * 0.5), h, 75, 60, 0.9, 1.2);
        }
        break;
      case 'armor': glassBubble(c, ca * r, sa * r, r * 0.2, h, 60, 60, 0.95); break;
      case 'hangars':
        glassBubble(c, ca * r * 1.02, sa * r * 1.02, r * 0.16, h + 30, 70, 55, 0.95);
        circle(c, ca * r * 1.02, sa * r * 1.02, r * 0.07); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fill();
        break;
      case 'mines': glassBubble(c, ca * r * 1.1, sa * r * 1.1, r * 0.12 * (1 + Math.sin(t * 5 + i) * 0.15), h + 40, 90, 60, 0.95); break;
      case 'shards': {
        c.save(); c.translate(ca * r, sa * r); c.rotate(a);
        c.fillStyle = `hsla(${h},90%,82%,0.5)`; c.strokeStyle = `hsla(${h},90%,88%,0.95)`; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(-r * 0.05, 0); c.lineTo(r * 0.12, -r * 0.1); c.lineTo(r * 0.36, 0); c.lineTo(r * 0.12, r * 0.1); c.closePath(); c.fill(); c.stroke();
        c.restore(); break;
      }
      case 'radar':
        c.beginPath(); c.arc(0, 0, r * 1.18, a, a + 0.25); c.strokeStyle = `hsla(${h},90%,80%,0.6)`; c.lineWidth = r * 0.05; c.stroke();
        break;
    }
  }
  // turrets aimed at the player
  const tur = b.final ? 7 : 2 + (b.D.turrets || 0);
  const heavy = deco === 'cannon';
  for (let k = 0; k < tur; k++) {
    const a = look + (k - (tur - 1) / 2) * (heavy ? 0.5 : 0.32);
    const big = heavy && k === Math.floor(tur / 2);
    drawBarrel(c, a, r * (big ? 1.5 : 1.25), r * (big ? 0.34 : 0.16), h, 60, 62, false);
  }
  // hull
  glassBubble(c, 0, 0, r, h, 75, 55, 0.95, 4);
  const m = b.final ? 12 : 8;
  for (let i = 0; i < m; i++) { const a = -sp * 1.3 + (i / m) * TAU; glassBubble(c, Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, r * 0.15, h, 70, 60, 0.85, 1.6); }
  // core
  const cr = r * (b.final ? 0.36 : 0.28) * (1 + Math.sin(t * 4) * 0.05);
  glassBubble(c, 0, 0, cr * 1.4, h, 60, 70, 0.9, 2);
  circle(c, 0, 0, cr); c.fillStyle = `hsla(${(h + 20) % 360},100%,62%,0.95)`; c.fill();
  circle(c, -cr * 0.3, -cr * 0.3, cr * 0.3); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill();
  if (b.final) { c.setLineDash([r * 0.08, r * 0.06]); circle(c, 0, 0, cr * 1.8); c.strokeStyle = `hsla(${h},100%,80%,0.5)`; c.lineWidth = 3; c.stroke(); c.setLineDash([]); }
  if (b.flash > 0) { circle(c, 0, 0, r); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fill(); }
  if (b.wind > 0) { circle(c, 0, 0, r + 8); c.strokeStyle = `rgba(255,60,60,${0.5 + 0.5 * Math.sin(t * 30)})`; c.lineWidth = 6; c.stroke(); }
  c.restore();
}

function drawPortal(c, pt, t) {
  c.save(); c.translate(pt.x, pt.y);
  const s = Math.min(1, pt.t * 1.5);
  c.scale(s, s);
  for (let i = 0; i < 4; i++) {
    c.beginPath(); c.arc(0, 0, pt.r * (1.3 - i * 0.25), t * (1 + i * 0.5), t * (1 + i * 0.5) + Math.PI * 1.4);
    c.strokeStyle = `hsla(${160 + i * 30},90%,70%,${0.8 - i * 0.12})`; c.lineWidth = 6 - i; c.stroke();
  }
  const g = c.createRadialGradient(0, 0, 0, 0, 0, pt.r);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'hsla(170,100%,70%,0.5)'); g.addColorStop(1, 'hsla(200,100%,50%,0)');
  circle(c, 0, 0, pt.r); c.fillStyle = g; c.fill();
  c.restore();
}

function drawIndicators() {
  const p = G.player, z = G.cam.zoom;
  let tgt = null, label = '', hue = 0;
  if (G.portal) { tgt = G.portal; label = 'PORTAL'; hue = 160; }
  else if (G.boss && G.boss.alive) { tgt = G.boss; label = 'BOSS'; hue = 0; }
  if (!tgt) return;
  const d = dist(p.x, p.y, tgt.x, tgt.y);
  const a = Math.atan2(tgt.y - p.y, tgt.x - p.x);
  const color = hue === 0 ? '255,70,70' : '90,255,200';
  const t = G.time;
  // arrow near the player
  if (d > (tgt.r || 60) + 160) {
    const px = VW / 2 + (p.x - G.cam.x) * z, py = VH / 2 + (p.y - G.cam.y) * z;
    const rr = G.stats.r * z + 34 + Math.sin(t * 6) * 3;
    ctx.save(); ctx.translate(px + Math.cos(a) * rr, py + Math.sin(a) * rr); ctx.rotate(a);
    ctx.fillStyle = `rgba(${color},0.9)`; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -11); ctx.lineTo(-2, 0); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // edge-of-screen marker
  const sx = VW / 2 + (tgt.x - G.cam.x) * z, sy = VH / 2 + (tgt.y - G.cam.y) * z;
  const m = 46, top = 120, bot = 110;
  const onScreen = sx > m && sx < VW - m && sy > top && sy < VH - bot;
  if (!onScreen) {
    const cx = VW / 2, cy = (top + VH - bot) / 2, dx = sx - cx, dy = sy - cy;
    const s = Math.min((VW / 2 - m) / Math.abs(dx || 1e-6), (dy < 0 ? cy - top : VH - bot - cy) / Math.abs(dy || 1e-6));
    const ex = cx + dx * s, ey = cy + dy * s;
    ctx.save(); ctx.translate(ex, ey);
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = `rgba(${color},0.95)`; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-8, -16); ctx.lineTo(-2, 0); ctx.lineTo(-8, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = 'bold 13px Fredoka, system-ui, sans-serif'; ctx.textAlign = 'center';
    const ly = ey < cy ? 32 : -26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const txt = `${label} · ${Math.round(d / 10)}m`;
    const w = ctx.measureText(txt).width + 14;
    const lx = clamp(0, -ex + w / 2 + 4, VW - ex - w / 2 - 4);
    ctx.fillRect(lx - w / 2, ly - 13, w, 19);
    ctx.fillStyle = `rgba(${color},1)`; ctx.fillText(txt, lx, ly + 1);
    ctx.restore();
  }
}


// =========================================================
//   Drawing tanks from their placed parts (player, enemies, editor, gallery)
// =========================================================
const POD_HUE = { shield: 190, buster: 215, jet: 205, blink: 290, nova: 50, seekpod: 30, barrage: 175, bomb: 15, lance: 320, tidal: 200, freeze: 188, minefield: 0, turretdrop: 210, clone: 192, decoy: 285, gravity: 262, overdrive: 0, mirror: 300, magburst: 48, repairb: 130 };
// gun turrets: dome radius, barrel length/width (tank units)
// gun turrets: dome radius, barrel length/width (tank units), barrels, muzzle style, player color
const GUN_SHAPE = {
  // len/w: barrel; body: the weapon's housing shape; bl/bw: housing length/width (tank units / × barrel width)
  pea:      { len: 1.15, w: 0.3,  body: 'breech', bl: 0.5,  bw: 1.6, hue: 192 },
  twin:     { len: 1.15, w: 0.22, body: 'twinmount', bl: 0.55, barrels: 2, hue: 185 },
  triple:   { len: 1.15, w: 0.2,  body: 'twinmount', bl: 0.6, barrels: 3, hue: 178 },
  burst:    { len: 1.25, w: 0.28, body: 'breech', bl: 0.65, bw: 1.8, bands: 3, hue: 200 },
  rapid:    { len: 1.35, w: 0.2,  body: 'cooler', bl: 0.8, bw: 2.2, hue: 170 },
  gatling:  { len: 1.4,  w: 0.15, body: 'drum', bl: 0.6, bw: 3.4, barrels: 3, tip: 'ring', hue: 160 },
  heavy:    { len: 1.3,  w: 0.46, body: 'block', bl: 0.7, bw: 1.6, hue: 205 },
  massive:  { len: 1.7,  w: 0.66, body: 'block', bl: 0.95, bw: 1.55, bands: 1, hue: 212 },
  colossus: { len: 2.1,  w: 0.9,  body: 'block', bl: 1.2, bw: 1.5, tip: 'ring', bands: 2, hue: 222 },
  spread3:  { len: 1.0,  w: 0.38, body: 'none', flare: 1.8, hue: 30 },
  spread5:  { len: 1.05, w: 0.42, body: 'none', flare: 2.3, hue: 22 },
  spread7:  { len: 1.1,  w: 0.46, body: 'none', flare: 2.8, hue: 14 },
  shotgun:  { len: 0.95, w: 0.42, body: 'pump', bl: 0.7, bw: 2.6, barrels: 2, tip: 'ring', hue: 38 },
  lancer:   { len: 1.9,  w: 0.18, body: 'stock', bl: 1.1, hue: 320 },
  rail:     { len: 2.3,  w: 0.22, body: 'rails', bl: 2.0, tip: 'prongs', hue: 300 },
  longgun:  { len: 2.2,  w: 0.26, body: 'stock', bl: 1.0, tip: 'scope', hue: 240 },
  beam:     { len: 1.15, w: 0.24, body: 'prism', bl: 0.75, bw: 2.8, tip: 'lens', hue: 280 },
  widebeam: { len: 1.3,  w: 0.44, body: 'prism', bl: 0.95, bw: 2.2, tip: 'lens', hue: 270 },
  mortar:   { len: 0.95, w: 0.6,  body: 'tube', bl: 0.5, bw: 1.35, tip: 'bulb', hue: 15 },
  cluster:  { len: 1.0,  w: 0.66, body: 'tube', bl: 0.55, bw: 1.4, tip: 'bulb', bands: 1, hue: 5 },
  flak:     { len: 1.15, w: 0.38, body: 'fins', bl: 0.75, bw: 2.4, tip: 'ring', bands: 2, hue: 45 },
  seeker:   { len: 0.25, w: 0.3,  body: 'pod', bl: 1.0, bw: 2.6, tip: 'box', hue: 35 },
  swarm:    { len: 0.25, w: 0.3,  body: 'pod', bl: 1.1, bw: 3.6, tip: 'box4', hue: 28 },
  chain:    { len: 1.25, w: 0.22, body: 'coil', bl: 0.8, bw: 2.4, tip: 'coil', hue: 55 },
  ricochet: { len: 1.15, w: 0.28, body: 'fins', bl: 0.65, bw: 2.6, tip: 'angled', hue: 150 },
  wave:     { len: 1.15, w: 0.26, body: 'dish', bl: 0.55, bw: 3.4, tip: 'wave', hue: 190 },
  boomer:   { len: 0.5,  w: 0.3,  body: 'claw', bl: 0.9, bw: 3.2, tip: 'crescent', hue: 48 },
  frost:    { len: 1.1,  w: 0.3,  body: 'shard', bl: 0.85, bw: 2.4, tip: 'crystal', hue: 195 },
  acid:     { len: 1.0,  w: 0.36, body: 'canister', bl: 0.7, bw: 1.6, tip: 'nozzle', hue: 95 },
  vortex:   { len: 0.9,  w: 0.46, body: 'torus', bl: 0.8, bw: 2.2, tip: 'swirl', hue: 265 },
  minelaunch:{ len: 0.75, w: 0.52, body: 'hopper', bl: 0.85, bw: 2.0, tip: 'mine', hue: 0 },
};
const gunMuzzle = id => (GUN_SHAPE[id] ? GUN_SHAPE[id].len : 1);

function drawGun(c, id, x, y, aimL, k, hue, t, recoil, metal, scl = 1) {
  const G0 = GUN_SHAPE[id] || GUN_SHAPE.pea, kk = k * scl;
  const len = G0.len * kk - (recoil || 0) * 3 * scl, w = G0.w * kk;
  const bl = (G0.bl || 0.5) * kk, bw = w * (G0.bw || 1.6), nb = G0.barrels || 1;
  c.save(); c.translate(x, y); c.rotate(aimL);
  const op = Math.max(0.72, GLASS_OP);
  const fill = metal ? `hsla(${hue},12%,80%,0.95)` : `hsla(${hue},72%,62%,${op})`, line = metal ? `hsla(${hue},25%,97%,0.98)` : `hsla(${hue},80%,90%,0.97)`;
  const hl = metal ? `hsla(${hue},15%,97%,0.97)` : `hsla(${hue},80%,86%,${Math.max(0.92, GLASS_OP)})`, dk = metal ? `hsla(${hue},14%,50%,0.97)` : `hsla(${hue},70%,36%,${Math.max(0.85, GLASS_OP)})`;
  const acc = metal ? `hsla(${hue},40%,92%,0.95)` : `hsla(${hue},100%,80%,0.95)`;
  const lw0 = Math.max(1.2, Math.min(2.6, kk * 0.075));
  const rr = (x0, y0, ww, hh, rad) => { c.beginPath(); if (c.roundRect) c.roundRect(x0, y0, ww, hh, Math.max(0, Math.min(rad, hh / 2, ww / 2))); else c.rect(x0, y0, ww, hh); };
  // shade any closed path like a glossy bubble-tank part
  const shade = (path, top, bot) => {
    if (metal) { path(); c.strokeStyle = 'rgba(3,8,14,0.55)'; c.lineWidth = lw0 + 3; c.stroke(); }
    const g = c.createLinearGradient(0, top, 0, bot); g.addColorStop(0, hl); g.addColorStop(0.42, fill); g.addColorStop(1, dk);
    path(); c.fillStyle = g; c.fill(); c.strokeStyle = line; c.lineWidth = lw0; c.stroke();
  };
  const tube = (y0, ww, x0, x1, rad = 0.4) => shade(() => rr(x0, y0 - ww / 2, x1 - x0, ww, ww * rad), y0 - ww / 2, y0 + ww / 2);
  const shine = (x0, x1, y0) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = Math.max(1, w * 0.13); c.stroke(); };
  const dot = (xx, yy, r) => { circle(c, xx, yy, r); c.fillStyle = hl; c.fill(); c.strokeStyle = dk; c.lineWidth = 1; c.stroke(); };
  const poly = pts => () => { c.beginPath(); pts.forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](px, py)); c.closePath(); };
  const x0 = -0.12 * kk;   // housings start just inside the bubble rim
  // ---- barrels (drawn first so the housing caps them) ----
  const barrelX = G0.body === 'none' ? x0 : bl * 0.55;
  if (G0.flare) {
    const fp = () => { c.beginPath(); c.moveTo(x0, -w * 0.7); c.lineTo(len, -w * G0.flare / 2); c.quadraticCurveTo(len + w * 0.35, 0, len, w * G0.flare / 2); c.lineTo(x0, w * 0.7); c.closePath(); };
    shade(fp, -w * G0.flare / 2, w * G0.flare / 2);
    const lines = id === 'spread7' ? 3 : id === 'spread5' ? 2 : 1;
    for (let q = 0; q < lines; q++) { const yy = (q - (lines - 1) / 2) * w * 0.6; c.beginPath(); c.moveTo(len * 0.35, yy * 0.5); c.lineTo(len * 0.95, yy); c.strokeStyle = dk; c.lineWidth = Math.max(1, lw0 * 0.8); c.stroke(); }
    tube(0, w * 1.5, x0, len * 0.3, 0.3);   // clamp ring
  } else if (G0.body !== 'pod') {
    for (let q = 0; q < nb; q++) {
      const yy = nb === 1 ? 0 : (q - (nb - 1) / 2) * w * 1.3;
      tube(yy, w, barrelX, len);
      if (!G0.tip) tube(yy, w * 1.3, len - Math.min(len * 0.25, w * 0.8), len + w * 0.06);   // muzzle collar
      shine(barrelX + w * 0.3, len * 0.85, yy - w * 0.2);
    }
    for (let q = 1; q <= (G0.bands || 0); q++) { const xx = barrelX + (len - barrelX) * (0.25 + 0.5 * q / (G0.bands + 1)); const hh = nb > 1 ? nb * w * 1.3 : w * 1.35; tube(0, hh, xx - w * 0.18, xx + w * 0.18, 0.2); }
  }
  // ---- housing ----
  switch (G0.body) {
    case 'breech': tube(0, bw, x0, bl, 0.35); shine(x0 + bl * 0.15, bl * 0.8, -bw * 0.25); break;
    case 'twinmount': { const hh = nb * w * 1.3 + w * 0.4; tube(0, hh, x0, bl, 0.3); for (let q = 0; q < nb; q++) dot(bl * 0.45, (q - (nb - 1) / 2) * w * 1.3, w * 0.22); break; }
    case 'cooler': tube(0, bw, x0, bl, 0.3); for (let q = 1; q <= 4; q++) { const xx = x0 + (bl - x0) * q / 5; c.beginPath(); c.moveTo(xx, -bw * 0.42); c.lineTo(xx, bw * 0.42); c.strokeStyle = dk; c.lineWidth = Math.max(1, lw0 * 0.8); c.stroke(); } break;
    case 'drum': { tube(0, bw, x0, bl, 0.25); const sp = t * 14; for (let q = 0; q < 3; q++) { const yy = Math.sin(sp + q * 2.1) * bw * 0.33; c.beginPath(); c.moveTo(x0 + bl * 0.15, yy); c.lineTo(bl * 0.9, yy); c.strokeStyle = dk; c.lineWidth = Math.max(1, lw0); c.stroke(); } break; }
    case 'block': tube(0, bw, x0, bl, 0.18); for (const sx of [0.2, 0.75]) for (const sy of [-1, 1]) dot(x0 + (bl - x0) * sx, sy * bw * 0.3, w * 0.12); shine(x0 + bl * 0.1, bl * 0.9, -bw * 0.32); break;
    case 'pump': tube(0, bw, x0, bl, 0.3); tube(bw * 0.62, w * 0.55, bl * 0.2, len * 0.75, 0.5); break;
    case 'stock': tube(0, w * 1.9, x0, bl, 0.5); tube(-w * 1.1, w * 0.5, x0 + bl * 0.2, bl * 0.95, 0.5); break;
    case 'rails': for (const sy of [-1, 1]) tube(sy * w * 1.0, w * 0.55, x0, bl, 0.5); tube(0, w * 2.6, x0, bl * 0.3, 0.3); for (let q = 1; q <= 3; q++) tube(0, w * 2.3, bl * (0.3 + q * 0.17), bl * (0.3 + q * 0.17) + w * 0.4, 0.2); break;
    case 'prism': { const r = bw / 2, cx = bl * 0.5; shade(poly([[x0, -r * 0.55], [cx * 0.6, -r], [bl, -r * 0.55], [bl, r * 0.55], [cx * 0.6, r], [x0, r * 0.55]]), -r, r); c.beginPath(); c.moveTo(cx * 0.6, -r); c.lineTo(cx * 0.6, r); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.stroke(); break; }
    case 'tube': tube(0, bw, x0, bl, 0.25); tube(0, bw * 1.12, bl * 0.55, bl * 0.8, 0.15); break;
    case 'fins': { const h = bw / 2; shade(poly([[x0, -w * 0.6], [bl * 0.3, -h], [bl, -h * 0.55], [bl, h * 0.55], [bl * 0.3, h], [x0, w * 0.6]]), -h, h); break; }
    case 'pod': {
      shade(() => rr(x0, -bw / 2, bl - x0, bw, kk * 0.12), -bw / 2, bw / 2);
      const n = id === 'swarm' ? 4 : 3;
      for (let q = 0; q < n; q++) { const yy = (q - (n - 1) / 2) * bw / n; circle(c, bl - w * 0.1, yy, Math.min(w * 0.45, bw / n * 0.35)); c.fillStyle = 'rgba(20,10,4,0.7)'; c.fill(); c.strokeStyle = line; c.lineWidth = 1; c.stroke(); }
      break;
    }
    case 'coil': tube(0, w * 1.6, x0, bl, 0.5); for (let q = 0; q < 4; q++) { const xx = x0 + bl * 0.15 + q * bl * 0.22; c.beginPath(); c.ellipse(xx, 0, w * 0.35, bw * 0.45, 0, 0, TAU); c.strokeStyle = acc; c.lineWidth = Math.max(1.4, lw0); c.stroke(); } break;
    case 'dish': { const h = bw / 2; shade(() => { c.beginPath(); c.moveTo(x0, -h); c.quadraticCurveTo(bl * 1.1, 0, x0, h); c.quadraticCurveTo(bl * 0.4, 0, x0, -h); c.closePath(); }, -h, h); tube(0, w * 1.2, x0, bl * 0.9, 0.5); break; }
    case 'claw': { const h = bw / 2; for (const sd of [-1, 1]) shade(() => { c.beginPath(); c.moveTo(x0, sd * w * 0.4); c.quadraticCurveTo(bl * 0.4, sd * h * 1.05, bl, sd * h * 0.35); c.lineTo(bl * 0.75, sd * h * 0.25); c.quadraticCurveTo(bl * 0.3, sd * h * 0.6, x0, sd * w * 0.05); c.closePath(); }, -h, h); tube(0, w * 1.4, x0, bl * 0.45, 0.4); break; }
    case 'shard': { const h = bw / 2; shade(poly([[x0, 0], [bl * 0.35, -h], [bl, -h * 0.3], [bl * 1.05, 0], [bl, h * 0.3], [bl * 0.35, h]]), -h, h); c.beginPath(); c.moveTo(bl * 0.35, -h); c.lineTo(bl * 0.55, 0); c.lineTo(bl * 0.35, h); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.stroke(); break; }
    case 'canister': tube(0, bw, x0, bl, 0.35); { const gy = -bw * 0.85; const g = c.createLinearGradient(0, gy - w * 0.4, 0, gy + w * 0.4); g.addColorStop(0, 'hsla(95,90%,75%,0.95)'); g.addColorStop(1, 'hsla(95,80%,35%,0.95)'); rr(x0 + bl * 0.05, gy - w * 0.4, bl * 0.9, w * 0.8, w * 0.4); c.fillStyle = g; c.fill(); c.strokeStyle = line; c.lineWidth = 1.2; c.stroke(); } break;
    case 'torus': tube(0, w * 1.3, x0, bl, 0.5); for (const xx of [bl * 0.3, bl * 0.75]) { c.beginPath(); c.ellipse(xx, 0, kk * 0.13, bw * 0.5, 0, 0, TAU); c.strokeStyle = dk; c.lineWidth = kk * 0.14 + 2; c.stroke(); c.strokeStyle = acc; c.lineWidth = kk * 0.1; c.stroke(); } break;
    case 'hopper': { const h = bw / 2; shade(poly([[x0, -h], [bl, -h * 0.55], [bl, h * 0.55], [x0, h]]), -h, h); c.beginPath(); c.moveTo(x0 + bl * 0.2, -h * 0.5); c.lineTo(bl * 0.8, -h * 0.35); c.strokeStyle = dk; c.lineWidth = 1.2; c.stroke(); break; }
  }
  // ---- muzzle details ----
  const tip = G0.tip;
  c.fillStyle = acc; c.strokeStyle = line; c.lineWidth = lw0;
  const ring = (xx, y0, rr2) => { circle(c, xx, y0, rr2); c.stroke(); };
  if (tip === 'ring') { const hh = nb > 1 ? nb * w * 1.3 : w * 1.5; tube(0, hh, len - w * 0.35, len + w * 0.1, 0.3); }
  else if (tip === 'bulb') { tube(0, w * 1.35, len - w * 0.5, len + w * 0.15, 0.5); }
  else if (tip === 'lens') { c.beginPath(); c.ellipse(len, 0, w * 0.35, w * 0.8, 0, 0, TAU); c.fillStyle = `hsla(${hue},100%,78%,${0.6 + 0.3 * Math.sin(t * 12)})`; c.fill(); c.stroke(); }
  else if (tip === 'prongs') { for (const sd of [-1, 1]) tube(sd * w * 0.75, w * 0.45, len * 0.55, len + w * 0.9, 0.5); }
  else if (tip === 'scope') { tube(-w * 1.2, w * 0.7, len * 0.25, len * 0.6, 0.5); }
  else if (tip === 'box') { for (const yy of [-bw * 0.3, 0, bw * 0.3]) { c.beginPath(); c.moveTo(bl, yy - w * 0.22); c.lineTo(bl + w * 0.7, yy); c.lineTo(bl, yy + w * 0.22); c.closePath(); c.fillStyle = acc; c.fill(); } }
  else if (tip === 'box4') { for (const yy of [-bw * 0.36, -bw * 0.12, bw * 0.12, bw * 0.36]) { c.beginPath(); c.moveTo(bl, yy - w * 0.2); c.lineTo(bl + w * 0.6, yy); c.lineTo(bl, yy + w * 0.2); c.closePath(); c.fillStyle = acc; c.fill(); } }
  else if (tip === 'coil') { circle(c, len, 0, w * 0.55); c.fill(); c.stroke(); }
  else if (tip === 'angled') { shade(poly([[len, -w * 0.5], [len + w * 0.8, -w * 1.1], [len + w * 0.8, w * 0.2], [len, w * 0.5]]), -w, w); }
  else if (tip === 'wave') { c.beginPath(); for (let q = 0; q <= 10; q++) { const xx = len * 0.55 + q * len * 0.06; c.lineTo(xx, Math.sin(q * 1.6 + t * 6) * w * 0.9); } c.strokeStyle = acc; c.lineWidth = Math.max(1.4, lw0); c.stroke(); }
  else if (tip === 'crescent') { c.beginPath(); c.arc(bl + w * 0.3, 0, w * 1.6, -1.2, 1.2); c.lineWidth = w * 0.7; c.strokeStyle = dk; c.stroke(); c.lineWidth = w * 0.45; c.strokeStyle = acc; c.stroke(); }
  else if (tip === 'crystal') { c.beginPath(); c.moveTo(len - w * 0.2, -w * 0.8); c.lineTo(len + w * 0.9, 0); c.lineTo(len - w * 0.2, w * 0.8); c.lineTo(len + w * 0.15, 0); c.closePath(); c.fillStyle = 'hsla(190,100%,90%,0.95)'; c.fill(); c.stroke(); }
  else if (tip === 'nozzle') { shade(poly([[len, -w * 0.5], [len + w * 0.7, -w * 0.28], [len + w * 0.7, w * 0.28], [len, w * 0.5]]), -w * 0.5, w * 0.5); }
  else if (tip === 'swirl') { c.beginPath(); for (let q = 0; q < 12; q++) { const u = q / 11, aa = t * 5 + u * 8; c.lineTo(len + Math.cos(aa) * w * 0.8 * u, Math.sin(aa) * w * 0.8 * u); } c.strokeStyle = acc; c.lineWidth = Math.max(1.4, lw0); c.stroke(); }
  else if (tip === 'mine') { const mx = len + w * 0.35; circle(c, mx, 0, w * 0.55); c.fillStyle = 'hsla(0,80%,58%,0.95)'; c.fill(); c.stroke(); for (let q = 0; q < 4; q++) { const aa = q * Math.PI / 2 + 0.78; c.beginPath(); c.moveTo(mx + Math.cos(aa) * w * 0.55, Math.sin(aa) * w * 0.55); c.lineTo(mx + Math.cos(aa) * w * 0.85, Math.sin(aa) * w * 0.85); c.stroke(); } }
  c.restore();
}

function drawAttachment(c, at, k, o) {
  const id = at.n.id, t = o.t, hue = o.player ? 192 : o.hue, seed = (o.seed || 0) + at.n.uid * 1.3;
  const x = at.x * k, y = at.y * k, a = at.f ?? at.a;
  if (id === 'reflector') {   // a curved plate hugging the host bubble
    const hx = at.host.x * k, hy = at.host.y * k, hr = at.host.r * k + k * 0.24, span = Math.min(0.75, 0.55 / Math.max(0.6, at.host.r)), a = at.a;
    c.beginPath(); c.arc(hx, hy, hr, a - span, a + span); c.strokeStyle = 'rgba(3,8,14,0.6)'; c.lineWidth = k * 0.5; c.stroke();
    c.beginPath(); c.arc(hx, hy, hr, a - span, a + span); c.strokeStyle = 'hsla(210,25%,92%,0.97)'; c.lineWidth = k * 0.36; c.stroke();
    c.beginPath(); c.arc(hx, hy, hr, a - span * 0.85, a - span * 0.2); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = k * 0.1; c.stroke();
    return;
  }
  c.save(); c.translate(x, y); c.rotate(a);
  const asc = at.sc || (at.n && at.n.sc) || 1; if (asc !== 1) c.scale(asc, asc);
  const ph = o.player ? ({ tentacle: 172, thruster: 160, fins: 175 }[id] || 192) : hue;
  const joint = () => { circle(c, 0, 0, k * 0.22); c.fillStyle = `hsla(${hue},60%,30%,0.55)`; c.fill(); c.strokeStyle = `hsla(${hue},90%,82%,0.85)`; c.lineWidth = 1.1; c.stroke(); };
  switch (id) {
    case 'spike':
      drawThorn(c, -k * 0.12, k * 1.35, k * 0.78, hue, o.player ? 55 : 14, o.player ? 70 : 78, true);
      glassBubble(c, 0, 0, k * 0.24, hue, o.player ? 60 : 20, o.player ? 70 : 72, 0.95, 1.1);
      break;
    case 'tentacle': {
      const beads = 7, L = k * 2.6;
      for (let j = beads; j >= 1; j--) {
        const u = j / beads, w = Math.sin(t * 8 - u * 5 + seed) * u * k * 0.55;
        glassBubble(c, u * L, w, k * 0.34 * (1 - u * 0.55), ph, 85, 62, 0.85, 1.1);
      }
      joint();
      break;
    }
    case 'thruster':
      for (let q = 0; q < 3; q++) {
        const u = (t * 2.6 + q / 3 + seed * 0.1) % 1;
        circle(c, k * (0.5 + u * 1.4), 0, k * 0.22 * (1 - u * 0.6)); c.strokeStyle = `hsla(${ph},90%,80%,${0.8 * (1 - u)})`; c.lineWidth = 1.3; c.stroke();
      }
      glassBubble(c, k * 0.15, 0, k * 0.42, ph, 80, 60, 0.95);
      circle(c, k * 0.42, 0, k * 0.16); c.fillStyle = 'rgba(255,240,200,0.85)'; c.fill();
      break;
    case 'fins': {
      const sway = Math.sin(t * 3 + seed) * 0.12;
      c.rotate(sway);
      c.beginPath(); c.moveTo(0, -k * 0.35); c.quadraticCurveTo(k * 1.1, -k * 0.9, k * 1.7, -k * 0.2); c.quadraticCurveTo(k * 1.0, k * 0.15, 0, k * 0.35); c.closePath();
      c.fillStyle = `hsla(${ph},85%,70%,0.32)`; c.fill(); c.strokeStyle = `hsla(${ph},95%,85%,0.9)`; c.lineWidth = 1.5; c.stroke();
      c.beginPath(); c.moveTo(k * 0.1, 0); c.lineTo(k * 1.4, -k * 0.3); c.strokeStyle = `hsla(${ph},95%,90%,0.45)`; c.lineWidth = 1; c.stroke();
      break;
    }
    case 'magnet':
      c.beginPath(); c.arc(k * 0.45, 0, k * 0.42, Math.PI * 0.55, Math.PI * 1.45, true); c.strokeStyle = `hsla(${o.player ? 45 : hue},90%,72%,0.95)`; c.lineWidth = k * 0.2; c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.9)'; circle(c, k * 0.3, -k * 0.4, k * 0.09); c.fill(); circle(c, k * 0.3, k * 0.4, k * 0.09); c.fill();
      break;
    case 'repair':
      glassBubble(c, k * 0.25, 0, k * 0.45, 130, 85, 58, 0.95);
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.fillRect(k * 0.18, -k * 0.27, k * 0.14, k * 0.54); c.fillRect(k * -0.02, -k * 0.07, k * 0.54, k * 0.14);
      break;
    case 'toxin':
      for (let q = 0; q < 3; q++) { const u = (t * 1.6 + q / 3 + seed * 0.1) % 1; circle(c, k * (0.6 + u * 1.6), 0, k * (0.25 + u * 0.4)); c.fillStyle = `hsla(95,90%,55%,${0.35 * (1 - u)})`; c.fill(); }
      glassBubble(c, k * 0.2, 0, k * 0.4, 95, 85, 52, 0.95);
      break;
    case 'zap':
      glassBubble(c, k * 0.2, 0, k * 0.42, 55, 95, 60, 0.95);
      c.strokeStyle = 'rgba(255,255,170,0.95)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(k * 0.05, -k * 0.2); c.lineTo(k * 0.3, -k * 0.02); c.lineTo(k * 0.1, k * 0.05); c.lineTo(k * 0.35, k * 0.22); c.stroke();
      if (Math.random() < 0.3) { c.beginPath(); c.moveTo(k * 0.55, 0); c.lineTo(k * 0.9 + rand(-3, 3), rand(-6, 6)); c.stroke(); }
      break;
    case 'drones':
      glassBubble(c, k * 0.25, 0, k * 0.5, hue, 70, 55, 0.95);
      circle(c, k * 0.35, 0, k * 0.22); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fill();
      break;
    case 'sonar': {
      c.beginPath(); c.arc(k * 0.6, 0, k * 0.5, Math.PI * 0.6, Math.PI * 1.4); c.strokeStyle = 'hsla(150,90%,75%,0.95)'; c.lineWidth = k * 0.16; c.stroke();
      c.beginPath(); c.moveTo(0, 0); c.lineTo(k * 0.3, 0); c.stroke();
      circle(c, k * 0.3, 0, k * 0.1); c.fillStyle = 'hsla(150,100%,80%,1)'; c.fill();
      break;
    }
    case 'filter':
      { const cols = { filter: [112], grinder: [28], jaw: [112, 28], funnel: [112], maw: [28] }[id] || [112]; c.lineWidth = Math.max(1.4, k * 0.1);
        cols.forEach((h, i) => { c.beginPath(); if (cols.length > 1) c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, i ? 0 : Math.PI, i ? Math.PI : TAU); else c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, 0, TAU); c.strokeStyle = `hsla(${h},100%,62%,0.95)`; c.stroke(); }); }
      c.strokeStyle = 'hsla(110,90%,75%,0.95)'; c.lineWidth = 1.5;
      for (let i = -3; i <= 3; i++) {
        const yy = i * k * 0.16, w = Math.sin(t * 6 + i) * k * 0.05;
        c.beginPath(); c.moveTo(0, yy); c.lineTo(k * 0.9, yy * 1.4 + w); c.stroke();
        circle(c, k * 0.92, yy * 1.4 + w, k * 0.07); c.fillStyle = 'hsla(110,90%,80%,0.95)'; c.fill();
      }
      break;
    case 'grinder': {
      { const cols = { filter: [112], grinder: [28], jaw: [112, 28], funnel: [112], maw: [28] }[id] || [112]; c.lineWidth = Math.max(1.4, k * 0.1);
        cols.forEach((h, i) => { c.beginPath(); if (cols.length > 1) c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, i ? 0 : Math.PI, i ? Math.PI : TAU); else c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, 0, TAU); c.strokeStyle = `hsla(${h},100%,62%,0.95)`; c.stroke(); }); }
      const gs = t * 6;
      c.fillStyle = 'hsla(0,0%,92%,0.9)'; c.strokeStyle = 'hsla(0,70%,45%,0.95)'; c.lineWidth = 1.2;
      for (let i = -2; i <= 2; i++) {
        const yy = i * k * 0.24, L = k * (0.7 + 0.12 * Math.sin(gs + i * 1.3));
        c.beginPath(); c.moveTo(0, yy - k * 0.1); c.lineTo(L, yy); c.lineTo(0, yy + k * 0.1); c.closePath(); c.fill(); c.stroke();
      }
      break;
    }
    case 'jaw': {
      const op = 0.25 + 0.2 * Math.abs(Math.sin(t * 3 + seed));
      for (const sd of [-1, 1]) {
        c.save(); c.rotate(sd * op);
        c.beginPath(); c.moveTo(0, sd * k * 0.08); c.quadraticCurveTo(k * 0.55, sd * k * 0.55, k * 1.0, sd * k * 0.12); c.lineTo(k * 0.15, sd * k * 0.05); c.closePath();
        c.fillStyle = `hsla(${o.player ? 40 : hue},40%,82%,0.9)`; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1.3; c.stroke();
        for (let q = 1; q <= 3; q++) { const xx = k * 0.22 * q; c.beginPath(); c.moveTo(xx, sd * k * 0.14); c.lineTo(xx + k * 0.08, sd * k * 0.02); c.lineTo(xx + k * 0.16, sd * k * 0.16); c.fillStyle = '#fff'; c.fill(); }
        c.restore();
      }
      { const cols = { filter: [112], grinder: [28], jaw: [112, 28], funnel: [112], maw: [28] }[id] || [112]; c.lineWidth = Math.max(1.4, k * 0.1);
        cols.forEach((h, i) => { c.beginPath(); if (cols.length > 1) c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, i ? 0 : Math.PI, i ? Math.PI : TAU); else c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, 0, TAU); c.strokeStyle = `hsla(${h},100%,62%,0.95)`; c.stroke(); }); }
      break;
    }
    case 'funnel': {
      const g = c.createLinearGradient(0, 0, k * 1.1, 0); g.addColorStop(0, 'hsla(112,70%,40%,0.85)'); g.addColorStop(1, 'hsla(112,80%,70%,0.5)');
      c.beginPath(); c.moveTo(0, -k * 0.25); c.lineTo(k * 1.05, -k * 0.62); c.quadraticCurveTo(k * 1.2, 0, k * 1.05, k * 0.62); c.lineTo(0, k * 0.25); c.closePath();
      c.fillStyle = g; c.fill(); c.strokeStyle = 'hsla(112,90%,82%,0.95)'; c.lineWidth = 1.5; c.stroke();
      for (let q = 0; q < 3; q++) { const u = 1 - ((t * 1.4 + q / 3) % 1); c.beginPath(); c.ellipse(k * (0.15 + u * 0.9), 0, k * 0.06, k * (0.27 + u * 0.33), 0, 0, TAU); c.strokeStyle = `hsla(112,100%,85%,${0.7 * (1 - u)})`; c.lineWidth = 1.2; c.stroke(); }
      { const cols = { filter: [112], grinder: [28], jaw: [112, 28], funnel: [112], maw: [28] }[id] || [112]; c.lineWidth = Math.max(1.4, k * 0.1);
        cols.forEach((h, i) => { c.beginPath(); if (cols.length > 1) c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, i ? 0 : Math.PI, i ? Math.PI : TAU); else c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, 0, TAU); c.strokeStyle = `hsla(${h},100%,62%,0.95)`; c.stroke(); }); }
      break;
    }
    case 'maw': {
      glassBubble(c, k * 0.45, 0, k * 0.6, o.player ? 25 : hue, 70, 45, 0.95, 1.6);
      circle(c, k * 0.5, 0, k * 0.38); c.fillStyle = 'rgba(20,4,2,0.85)'; c.fill();
      const sp = t * 2;
      for (let q = 0; q < 8; q++) {
        const aa = q * TAU / 8 + sp, cx0 = k * 0.5 + Math.cos(aa) * k * 0.38, cy0 = Math.sin(aa) * k * 0.38;
        c.beginPath(); c.moveTo(cx0 + Math.cos(aa + 1.57) * k * 0.08, cy0 + Math.sin(aa + 1.57) * k * 0.08); c.lineTo(k * 0.5 + Math.cos(aa) * k * 0.18, Math.sin(aa) * k * 0.18); c.lineTo(cx0 - Math.cos(aa + 1.57) * k * 0.08, cy0 - Math.sin(aa + 1.57) * k * 0.08); c.closePath(); c.fillStyle = '#fff6e8'; c.fill();
      }
      { const cols = { filter: [112], grinder: [28], jaw: [112, 28], funnel: [112], maw: [28] }[id] || [112]; c.lineWidth = Math.max(1.4, k * 0.1);
        cols.forEach((h, i) => { c.beginPath(); if (cols.length > 1) c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, i ? 0 : Math.PI, i ? Math.PI : TAU); else c.ellipse(k * 0.05, 0, k * 0.16, k * 0.42, 0, 0, TAU); c.strokeStyle = `hsla(${h},100%,62%,0.95)`; c.stroke(); }); }
      break;
    }
    case 'feeler': {
      const tg = o.feelT && o.feelT[at.n.uid];
      let ex, ey, cx1, cy1;
      if (tg) {   // reach for the bubble it is hauling in
        const ang = -(o.heading + a), sc = k / U;
        ex = (tg.dx * Math.cos(ang) - tg.dy * Math.sin(ang)) * sc / asc; ey = (tg.dx * Math.sin(ang) + tg.dy * Math.cos(ang)) * sc / asc;
        cx1 = ex * 0.5 - ey * 0.25; cy1 = ey * 0.5 + ex * 0.25;
      } else { ex = k * 2.2; ey = Math.sin(t * 2.2 + seed) * k * 0.9; cx1 = k * 1.1; cy1 = -ey * 0.8; }
      const n = 9;
      for (let j = n; j >= 1; j--) {
        const u = j / n, iu = 1 - u, bx = 2 * iu * u * cx1 + u * u * ex, by = 2 * iu * u * cy1 + u * u * ey;
        glassBubble(c, bx, by, k * 0.3 * (1 - u * 0.5), o.player ? 330 : hue, 80, 66, 0.9, 1.1);
      }
      circle(c, ex, ey, k * 0.2); c.fillStyle = 'hsla(330,90%,80%,0.95)'; c.fill();
      joint();
      break;
    }
    case 'guardorb':
      glassBubble(c, k * 0.3, 0, k * 0.42, 200, 80, 60, 0.95);
      c.beginPath(); c.arc(k * 0.3, 0, k * 0.62, t * 2, t * 2 + 4); c.strokeStyle = 'hsla(200,100%,85%,0.9)'; c.lineWidth = 1.3; c.stroke();
      circle(c, k * 0.3 + Math.cos(t * 2) * k * 0.62, Math.sin(t * 2) * k * 0.62, k * 0.1); c.fillStyle = '#fff'; c.fill();
      break;
    case 'flare':
      c.beginPath(); c.rect(0, -k * 0.2, k * 0.85, k * 0.4); c.fillStyle = 'hsla(40,80%,60%,0.85)'; c.fill(); c.strokeStyle = 'hsla(40,100%,85%,1)'; c.lineWidth = 1.3; c.stroke();
      circle(c, k * 0.9, 0, k * 0.16); c.fillStyle = `hsla(30,100%,${65 + 15 * Math.sin(t * 9)}%,1)`; c.fill();
      break;
    case 'siphon':
      c.fillStyle = 'hsla(340,70%,85%,0.95)'; c.strokeStyle = 'hsla(340,80%,40%,1)'; c.lineWidth = 1.2;
      for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(0, sd * k * 0.3); c.quadraticCurveTo(k * 0.7, sd * k * 0.35, k * 0.95, sd * k * 0.05); c.lineTo(k * 0.25, sd * k * 0.05); c.closePath(); c.fill(); c.stroke(); }
      break;
    case 'sticky':
      glassBubble(c, k * 0.25, 0, k * 0.4, 75, 80, 55, 0.95);
      for (let q = 0; q < 3; q++) { const yy = (q - 1) * k * 0.25, L = k * (0.5 + 0.15 * Math.sin(t * 3 + q)); c.beginPath(); c.moveTo(k * 0.4, yy); c.lineTo(k * 0.4 + L, yy); c.strokeStyle = 'hsla(75,90%,70%,0.8)'; c.lineWidth = k * 0.12; c.stroke(); circle(c, k * 0.4 + L, yy, k * 0.1); c.fillStyle = 'hsla(75,90%,75%,0.95)'; c.fill(); }
      break;
    case 'autoturret': {
      const tg = o.turretAims && o.turretAims[at.n.uid] !== undefined ? o.turretAims[at.n.uid] - o.heading - a : Math.sin(t + seed) * 0.8;
      c.save(); c.rotate(tg); c.beginPath(); c.rect(0, -k * 0.12, k * 0.85, k * 0.24); c.fillStyle = 'hsla(200,20%,82%,0.95)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.1; c.stroke(); c.restore();
      circle(c, 0, 0, k * 0.36); c.fillStyle = 'hsla(200,25%,70%,0.97)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke();
      break;
    }
    case 'pulse': {
      glassBubble(c, k * 0.25, 0, k * 0.42, 210, 85, 62, 0.95);
      const u = (t * 0.8 + seed * 0.1) % 1;
      c.beginPath(); c.arc(k * 0.25, 0, k * (0.5 + u * 0.6), -1.1, 1.1); c.strokeStyle = `hsla(210,100%,80%,${0.8 * (1 - u)})`; c.lineWidth = 1.5; c.stroke();
      break;
    }
    case 'minedrop':
      c.beginPath(); c.rect(0, -k * 0.3, k * 0.6, k * 0.6); c.fillStyle = 'hsla(0,30%,50%,0.85)'; c.fill(); c.strokeStyle = 'hsla(0,40%,85%,1)'; c.lineWidth = 1.2; c.stroke();
      circle(c, k * 0.3, 0, k * 0.17); c.fillStyle = 'hsla(0,90%,62%,0.95)'; c.fill();
      break;
    default: {   // ability pods
      const hh = POD_HUE[id] ?? 50, pr = k * 0.5;
      joint();
      glassBubble(c, k * 0.35, 0, pr, hh, 85, 62, 0.95);
      c.save(); c.translate(k * 0.35, 0); c.rotate(-a - o.heading + (o.headingFix || 0));
      c.fillStyle = `hsla(${hh},100%,88%,0.95)`; c.strokeStyle = c.fillStyle; c.lineWidth = 1.4;
      if (id === 'shield') { circle(c, 0, 0, pr * 0.55); c.stroke(); }
      else if (id === 'buster') { circle(c, 0, 0, pr * 0.5); c.stroke(); c.beginPath(); c.arc(0, 0, pr * 0.5, -1.2, 1.2); c.lineWidth = pr * 0.3; c.stroke(); }
      else if (id === 'jet') { c.beginPath(); c.moveTo(-pr * 0.4, -pr * 0.35); c.lineTo(0, 0); c.lineTo(-pr * 0.4, pr * 0.35); c.moveTo(0, -pr * 0.35); c.lineTo(pr * 0.4, 0); c.lineTo(0, pr * 0.35); c.stroke(); }
      else if (id === 'nova') { circle(c, 0, 0, pr * (0.35 + 0.1 * Math.sin(t * 8))); c.fill(); }
      else if (id === 'seekpod') { for (let q = -1; q <= 1; q++) { circle(c, q * pr * 0.38, 0, pr * 0.17); c.fill(); } }
      else if (id === 'decoy') { c.save(); c.setLineDash([2, 2]); circle(c, 0, 0, pr * 0.55); c.stroke(); c.restore(); }
      else if (id === 'gravity') { c.beginPath(); for (let q = 0; q < 14; q++) { const u = q / 13, aa = t * 4 + u * 9; c[q ? 'lineTo' : 'moveTo'](Math.cos(aa) * pr * 0.6 * u, Math.sin(aa) * pr * 0.6 * u); } c.stroke(); }
      else if (id === 'overdrive') { c.beginPath(); c.moveTo(-pr * 0.1, -pr * 0.5); c.lineTo(pr * 0.15, -pr * 0.05); c.lineTo(-pr * 0.12, pr * 0.05); c.lineTo(pr * 0.12, pr * 0.5); c.stroke(); }
      else if (PARTS[id]) { c.font = `bold ${Math.round(pr * 1.15)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(PARTS[id].icon, 0, pr * 0.05); }
      c.restore();
    }
  }
  c.restore();
}

function drawBodyBubble(c, b, k, o) {
  const hue = o.player ? 192 : o.hue, x = b.x * k, y = b.y * k, r = b.r * k;
  if (!o.player) { circle(c, x, y, r); c.fillStyle = `hsla(${hue},55%,${b.n.id === 'core' ? 34 : 28}%,0.92)`; c.fill(); }
  if (b.n.id === 'core') {
    glassBubble(c, x, y, r, hue, o.player ? 90 : 80, o.player ? 60 : 55, 0.95, Math.max(2.2, r * 0.1));
    circle(c, x, y, r * 0.86); c.strokeStyle = `hsla(${hue},70%,28%,0.35)`; c.lineWidth = r * 0.08; c.stroke();
    const coreHue = o.player ? 46 : (hue + 15) % 360, cr = r * 0.36 * (1 + Math.sin(o.t * 4 + (o.seed || 0)) * 0.05);
    circle(c, x, y, cr * 1.7); c.fillStyle = `hsla(${coreHue},100%,70%,0.16)`; c.fill();
    circle(c, x, y, cr); c.fillStyle = `hsla(${coreHue},100%,66%,0.95)`; c.fill();
    circle(c, x - cr * 0.3, y - cr * 0.3, cr * 0.33); c.fillStyle = 'rgba(255,255,240,0.85)'; c.fill();
    return;
  }
  const id = b.n.id, t = o.t;
  const hh = { bub_regen: 130, bub_crystal: 195, bub_magnet: 48, bub_shock: 55, bub_foam: 175 }[id];
  const bh = o.player && hh !== undefined ? hh : hue;
  if (id === 'bub_foam') {   // light froth: cluster of little bubbles inside a thin skin
    circle(c, x, y, r); c.fillStyle = `hsla(${bh},60%,70%,0.12)`; c.fill(); c.strokeStyle = `hsla(${bh},90%,88%,0.85)`; c.lineWidth = Math.max(1.2, r * 0.05); c.stroke();
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, d = r * (0.25 + (i % 3) * 0.22); glassBubble(c, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.16 + (i % 2) * 0.06), bh, 80, 70, 0.8, 1); }
    return;
  }
  glassBubble(c, x, y, r, bh, o.player ? 88 : 78, o.player ? 62 : 56, 0.9, Math.max(1.8, r * 0.09));
  const ln = (rr, col, lw) => { circle(c, x, y, rr); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
  switch (id) {
    case 'bub_armor':
      ln(r * 0.8, `hsla(${bh},40%,85%,0.85)`, r * 0.16);
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; circle(c, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, r * 0.07); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill(); }
      break;
    case 'bub_plate':
      c.strokeStyle = `hsla(${bh},35%,88%,0.9)`; c.lineWidth = Math.max(1.4, r * 0.06);
      c.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * TAU / 6; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82); } c.stroke();
      c.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * TAU / 6; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42); } c.stroke();
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42); c.lineTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82); c.stroke(); }
      break;
    case 'bub_huge':
      ln(r * 0.86, `hsla(${bh},70%,28%,0.35)`, r * 0.06); ln(r * 0.6, `hsla(${bh},90%,85%,0.25)`, r * 0.03);
      break;
    case 'bub_regen':
      for (let i = 0; i < 4; i++) { const a = t * 0.9 + i * TAU / 4; glassBubble(c, x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.18, 130, 85, 60, 1, 1); }
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(x - r * 0.07, y - r * 0.22, r * 0.14, r * 0.44); c.fillRect(x - r * 0.22, y - r * 0.07, r * 0.44, r * 0.14);
      break;
    case 'bub_spiked':
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2; c.save(); c.translate(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88); c.rotate(a); drawThorn(c, 0, r * 0.5, r * 0.36, bh, o.player ? 55 : 14, o.player ? 70 : 78, true); c.restore(); }
      break;
    case 'bub_crystal':
      c.strokeStyle = 'rgba(235,255,255,0.75)'; c.lineWidth = Math.max(1, r * 0.04);
      c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.5; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); } c.stroke();
      c.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * TAU / 6 + 0.5; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); } c.stroke();
      break;
    case 'bub_magnet':
      c.beginPath(); c.arc(x, y, r * 0.55, Math.PI * 0.25, Math.PI * 1.75); c.strokeStyle = 'hsla(5,85%,62%,0.95)'; c.lineWidth = r * 0.22; c.stroke();
      c.beginPath(); c.arc(x, y, r * 0.55, -Math.PI * 0.25, Math.PI * 0.25); c.strokeStyle = 'rgba(240,240,255,0.95)'; c.stroke();
      break;
    case 'bub_shock':
      c.strokeStyle = `hsla(55,100%,${70 + 15 * Math.sin(t * 15)}%,0.95)`; c.lineWidth = Math.max(1.4, r * 0.08);
      c.beginPath(); c.moveTo(x - r * 0.15, y - r * 0.6); c.lineTo(x + r * 0.12, y - r * 0.08); c.lineTo(x - r * 0.12, y + r * 0.05); c.lineTo(x + r * 0.15, y + r * 0.6); c.stroke();
      break;
    case 'bub_ballast':
      c.save(); circle(c, x, y, r * 0.9); c.clip(); c.fillStyle = `hsla(${bh},40%,22%,0.75)`; c.fillRect(x - r, y + r * 0.15, r * 2, r); c.restore();
      ln(r * 0.84, `hsla(${bh},70%,28%,0.3)`, r * 0.07);
      break;
    case 'bub_mini': break;
    default:
      ln(r * 0.84, `hsla(${bh},70%,28%,0.3)`, r * 0.07);
  }
}

// o: { x, y, heading, aim, t, hue, player, on (Set of powered uids, or null = all), scale, recoil, seed, dim (Set of uids to draw faded) }
function drawDesign(c, d, o) {
  const geo = geometry(d), k = o.scale || U;
  const on = o.on, show = uid => !on || on.has(uid) || (o.dim && o.dim.has(uid));
  const faded = uid => o.dim && o.dim.has(uid);
  c.save(); c.translate(o.x, o.y); c.rotate(o.heading);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const prevOp = GLASS_OP; GLASS_OP = o.player ? (o.opacity ?? PART_OPACITY) : 0;
  const aimL = o.aim - o.heading;
  for (const at of geo.atts) {
    if (PARTS[at.n.id].gun || !show(at.n.uid)) continue;
    if (faded(at.n.uid)) c.globalAlpha = 0.3;
    drawAttachment(c, at, k, o);
    c.globalAlpha = 1;
  }
  if (!o.player) {   // bold dark silhouette so the shape reads at a glance
    c.fillStyle = 'rgba(3,8,14,0.6)';
    for (const b of geo.bubbles) { if (!show(b.n.uid)) continue; circle(c, b.x * k, b.y * k, b.r * k + Math.max(2.5, k * 0.2)); c.fill(); }
  }
  for (const b of geo.bubbles) {
    if (b.n.id === 'core' || !show(b.n.uid)) continue;
    if (faded(b.n.uid)) c.globalAlpha = 0.3;
    drawBodyBubble(c, b, k, o);
    c.globalAlpha = 1;
  }
  drawBodyBubble(c, geo.bub.get(0), k, o);
  for (const at of geo.atts) {
    if (!PARTS[at.n.id].gun || !show(at.n.uid)) continue;
    if (faded(at.n.uid)) c.globalAlpha = 0.3;
    const gh = o.player ? ((GUN_SHAPE[at.n.id] || {}).hue ?? 192) : o.hue;
    drawGun(c, at.n.id, at.x * k, at.y * k, (o.fixedGuns || !at.n.aim) ? (at.f ?? at.a) : aimL, k, gh, o.t, o.recoil, !o.player, o.player ? (at.sc || 1) : ({ massive: 1.05, colossus: 0.9, heavy: 1.2, mortar: 1.2, cluster: 1.1, spread5: 1.25, spread7: 1.1, seeker: 1.25, swarm: 1.1, widebeam: 1.15, rail: 1.1, longgun: 1.15 }[at.n.id] || 1.45));
    c.globalAlpha = 1;
  }
  GLASS_OP = prevOp;
  c.restore();
}

function drawPlayer(c, p, t) {
  const s = G.stats;
  const turretAims = {}; for (const tu of s.turrets || []) if (tu.aim !== undefined) turretAims[tu.uid] = tu.aim;
  const feelT = {}; for (const f of p.feelW || []) if (f.target) feelT[f.uid] = { dx: f.target.x - f.x, dy: f.target.y - f.y };
  drawDesign(c, G.design, { x: p.x, y: p.y, heading: p.heading, aim: p.aim, t, hue: 192, player: true, on: s.info.on, recoil: p.recoil, turretAims, feelT });
  for (const m of p.mouths || []) {   // show where you eat, and what
    const h = m.plant && m.meat ? 70 : m.plant ? 112 : 28;
    circle(c, m.x, m.y, m.bite + s.suck * (0.5 + 0.5 * Math.sin(t * 3))); c.strokeStyle = `hsla(${h},100%,65%,0.16)`; c.lineWidth = 2; c.stroke();
    if (m.cone) { c.beginPath(); c.moveTo(m.x, m.y); c.arc(m.x, m.y, m.cone, m.a - 0.5, m.a + 0.5); c.closePath(); c.fillStyle = 'hsla(112,100%,60%,0.05)'; c.fill(); }
  }
  for (const ob of p.orbs || []) { glassBubble(c, ob.x, ob.y, 8, 200, 90, ob.cd > 0 ? 35 : 65, ob.cd > 0 ? 0.4 : 0.95, 1.5); }
  if (p.mirrorT > 0) { circle(c, p.x, p.y, s.R + 12); c.strokeStyle = `hsla(${(t * 300) % 360},100%,80%,0.85)`; c.lineWidth = 3; c.stroke(); }
  // drones
  for (const dr of p.drones || []) {
    c.save(); c.translate(dr.x, dr.y);
    drawBarrel(c, dr.aim, 12, 4, 192, 70, 66, false);
    c.restore();
    glassBubble(c, dr.x, dr.y, 6, 192, 85, 62, 0.95);
  }
  c.save(); c.translate(p.x, p.y);
  const r = s.R;
  if (p.hurtT > 0) { circle(c, 0, 0, r * 0.9); c.fillStyle = `rgba(255,80,80,${p.hurtT * 2.5})`; c.fill(); }
  if (p.invulnT > 0 && p.shieldT <= 0 && p.dashT <= 0) { c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 30); circle(c, 0, 0, r + 4); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1; }
  if (p.shieldT > 0) {
    const sr = r + 14;
    circle(c, 0, 0, sr); c.fillStyle = 'hsla(190,100%,80%,0.13)'; c.fill();
    c.strokeStyle = `hsla(190,100%,85%,${0.65 + 0.25 * Math.sin(t * 12)})`; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.arc(0, 0, sr - 5, -2.4 + t, -1.6 + t); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3; c.stroke();
  }
  if (p.odT > 0) { circle(c, 0, 0, r + 8); c.strokeStyle = `hsla(${(t * 400) % 360},100%,70%,0.7)`; c.lineWidth = 2.5; c.stroke(); }
  if (s.zap > 0) { circle(c, 0, 0, s.zapR); c.strokeStyle = 'hsla(55,100%,70%,0.08)'; c.lineWidth = 2; c.stroke(); }
  c.restore();
}

function drawEnemy(c, e, t) {
  const r = e.r, h = e.T.hue, type = e.type, p = G.player;
  const toP = Math.atan2(p.y - e.y, p.x - e.x);
  let x = e.x, y = e.y;
  if (e.state === 'wind' || e.state === 'fuse' || e.state === 'charge') { x += rand(-2.5, 2.5); y += rand(-2.5, 2.5); }
  if (e.state === 'aim') {
    c.save(); c.strokeStyle = `rgba(255,60,60,${0.35 + 0.4 * (1 - e.st / 0.9)})`; c.lineWidth = 2; c.setLineDash([10, 8]);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(e.aimA) * 950, y + Math.sin(e.aimA) * 950); c.stroke(); c.restore();
  }
  if (e.state === 'charge') { const u = 1 - e.st; circle(c, x, y, 175 * u); c.strokeStyle = `hsla(${h},100%,75%,0.8)`; c.lineWidth = 3; c.stroke(); circle(c, x, y, 175); c.strokeStyle = `hsla(${h},100%,70%,0.25)`; c.lineWidth = 2; c.stroke(); }
  if (e.state === 'fuse') { circle(c, x, y, 120 + r); c.fillStyle = `rgba(255,80,40,${0.12 + 0.12 * Math.sin(t * 40)})`; c.fill(); }
  if (e.T.behavior === 'support') { circle(c, x, y, 230); c.strokeStyle = e.T.heals ? 'hsla(140,90%,65%,0.18)' : 'hsla(200,90%,70%,0.18)'; c.lineWidth = 2; c.stroke(); }
  if (e.zapping) {
    c.strokeStyle = 'rgba(255,255,160,0.9)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y);
    for (let q = 1; q <= 5; q++) { const u = q / 5; c.lineTo(lerp(x, p.x, u) + rand(-8, 8), lerp(y, p.y, u) + rand(-8, 8)); }
    c.stroke();
  }
  const aim = type === 'turret' ? e.face : (e.aggro ? (e.state === 'aim' ? e.aimA : toP) : e.face);
  const ed = enemyDesign(type, e.parts), ek = r * 1.3 / geometry(ed).R;
  drawDesign(c, ed, { x, y, heading: e.face, aim, t, hue: h, seed: e.seed, scale: ek, fixedGuns: true });
  c.save(); c.translate(x, y);
  if (type === 'popper') { circle(c, 0, 0, r * 0.3); c.fillStyle = `rgba(255,${e.state === 'fuse' && Math.sin(t * 40) > 0 ? 255 : 120},60,0.95)`; c.fill(); }
  if (type === 'bouncer') { const a = Math.atan2(e.vy, e.vx); c.strokeStyle = `hsla(${h},100%,80%,0.4)`; c.lineWidth = r * 0.5; c.beginPath(); c.moveTo(-Math.cos(a) * r, -Math.sin(a) * r); c.lineTo(-Math.cos(a) * r * 2.4, -Math.sin(a) * r * 2.4); c.stroke(); }
  if (e.elite) { c.save(); c.setLineDash([6, 5]); c.lineDashOffset = t * 20; circle(c, 0, 0, r + 11); c.strokeStyle = 'hsla(48,100%,65%,0.9)'; c.lineWidth = 2.5; c.stroke(); c.restore(); }
  if (e.shieldT > 0 || e.protectedT > 0) { circle(c, 0, 0, r + 9); c.fillStyle = 'hsla(195,100%,80%,0.12)'; c.fill(); c.strokeStyle = `hsla(195,100%,85%,${e.shieldT > 0 ? 0.85 : 0.45})`; c.lineWidth = e.shieldT > 0 ? 3 : 1.5; c.stroke(); }
  if (e.flash > 0) { circle(c, 0, 0, r); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fill(); }
  if (e.state === 'wind') { circle(c, 0, 0, r + 4); c.strokeStyle = 'rgba(255,60,60,0.8)'; c.lineWidth = 3; c.stroke(); }
  if (e.hp < e.maxHp) {
    c.beginPath(); c.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(e.hp / e.maxHp, 0, 1));
    c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 2.5; c.stroke();
  }
  // sonar: mark tanks carrying parts you haven't discovered
  if (G.stats && G.stats.sonar && e.parts.some(id => !G.disc[id])) {
    const bob = Math.sin(t * 4) * 3;
    c.fillStyle = 'hsla(48,100%,62%,0.95)'; c.font = 'bold 15px Fredoka, system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('?', 0, -r - 14 + bob);
  }
  c.restore();
}

function drawPlant(c, pl, t) {
  const frac = pl.amount / pl.max;
  c.save(); c.translate(pl.x, pl.y);
  circle(c, 0, 0, pl.r * 1.6); c.fillStyle = `hsla(110,80%,50%,${0.06 + frac * 0.08})`; c.fill();
  const stalks = 5;
  for (let i = 0; i < stalks; i++) {
    const a = (i / stalks) * TAU + pl.seed;
    const len = pl.r * (0.9 + 0.3 * Math.sin(pl.seed + i));
    for (let j = 1; j <= 4; j++) {
      const u = j / 4, w = Math.sin(t * 1.5 + i + u * 3 + pl.seed) * pl.r * 0.15 * u;
      const bx = Math.cos(a) * len * u - Math.sin(a) * w, by = Math.sin(a) * len * u + Math.cos(a) * w;
      const br = pl.r * (0.1 + (j === 4 ? 0.12 * frac + 0.04 : 0.02));
      glassBubble(c, bx, by, br, 110 + i * 6, 80, 55 + j * 3, 0.5 + frac * 0.5, 1.1);
    }
  }
  glassBubble(c, 0, 0, pl.r * (0.25 + 0.15 * frac), 105, 85, 55, 0.6 + frac * 0.4, 1.4);
  c.restore();
}

function drawCapsule(c, k, t) {
  const P = PARTS[k.part];
  c.save(); c.translate(k.x, k.y + Math.sin(k.t * 3) * 2);
  const r = k.r;
  circle(c, 0, 0, r * 1.9); c.fillStyle = `hsla(48,100%,60%,${0.14 + 0.08 * Math.sin(t * 5)})`; c.fill();
  c.save(); c.rotate(t * 0.8);
  c.beginPath();
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); }
  c.closePath(); c.strokeStyle = 'hsla(48,100%,72%,0.95)'; c.lineWidth = 2.5; c.stroke();
  c.restore();
  glassBubble(c, 0, 0, r, 48, 90, 60, 0.95, 2);
  c.fillStyle = '#fff8d8'; c.font = `bold ${Math.round(r * 1.05)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(P.icon, 0, 1);
  c.restore();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawBackground();
  const inGame = G.state !== 'menu' && G.player && G.stats;
  const z = G.cam.zoom;
  const sx = G.shake > 0 ? rand(-G.shake, G.shake) * 0.5 : 0, sy = G.shake > 0 ? rand(-G.shake, G.shake) * 0.5 : 0;
  ctx.save();
  ctx.translate(VW / 2 + sx, VH / 2 + sy); ctx.scale(z, z); ctx.translate(-G.cam.x, -G.cam.y);
  const view = { x0: G.cam.x - VW / 2 / z - 60, x1: G.cam.x + VW / 2 / z + 60, y0: G.cam.y - VH / 2 / z - 60, y1: G.cam.y + VH / 2 / z + 60 };
  const vis = (x, y, r) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;
  drawPlankton(view);
  if (inGame) {
    drawBounds();
    const t = G.time, s = G.stats;
    for (const pl of G.plants) if (vis(pl.x, pl.y, pl.r * 2)) drawPlant(ctx, pl, t);
    for (const cl of G.clouds) {
      if (!vis(cl.x, cl.y, cl.r)) continue;
      const u = cl.life / cl.max;
      circle(ctx, cl.x, cl.y, cl.r * (0.7 + 0.3 * (1 - u)));
      ctx.fillStyle = cl.team === 'p' ? `hsla(150,90%,55%,${0.13 * u})` : `hsla(80,100%,50%,${0.28 * u})`; ctx.fill();
    }
    // pickups
    for (const k of G.pickups) {
      if (!vis(k.x, k.y, k.r * 2)) continue;
      if (k.life < 4 && Math.sin(G.time * 20) > 0) continue;
      if (k.kind === 'part') { drawCapsule(ctx, k, t); continue; }
      const bob = Math.sin(k.t * 3) * 1.5;
      const edible = k.kind === 'tank' ? s.carn : s.herb;
      const hh = k.kind === 'tank' ? 28 : 112;   // green = plant, orange = meat
      if (edible) glassBubble(ctx, k.x, k.y + bob, k.r, hh, 95, 56, 0.95, 1.6);
      else { circle(ctx, k.x, k.y + bob, k.r); ctx.fillStyle = `hsla(${hh},60%,45%,0.12)`; ctx.fill(); ctx.strokeStyle = `hsla(${hh},70%,65%,0.35)`; ctx.lineWidth = 1; ctx.stroke(); }
    }
    if (G.portal) drawPortal(ctx, G.portal, t);
    for (const m of G.mines) {
      const u = 1 - m.t / m.max, R = m.small ? 45 : 60;
      circle(ctx, m.x, m.y, R); ctx.fillStyle = `hsla(${m.hue},90%,60%,${0.08 + u * 0.15})`; ctx.fill();
      ctx.strokeStyle = `hsla(${m.hue},90%,70%,${0.4 + u * 0.5})`; ctx.lineWidth = 2; ctx.stroke();
      circle(ctx, m.x, m.y, R * u); ctx.stroke();
      circle(ctx, m.x, m.y, 8 + Math.sin(G.time * 25) * 2); ctx.fillStyle = `hsla(${m.hue},100%,75%,0.95)`; ctx.fill();
    }
    for (const e of G.enemies) if (vis(e.x, e.y, e.r * 2.5)) drawEnemy(ctx, e, t);
    if (G.boss && G.boss.alive && vis(G.boss.x, G.boss.y, G.boss.r * 1.8)) drawBoss(ctx, G.boss, t);
    // player mines, dropped turrets, decoy, wells, blockers, clone
    for (const m of G.pmines) { circle(ctx, m.x, m.y, 9); ctx.fillStyle = m.arm > 0 ? 'hsla(190,60%,50%,0.7)' : `hsla(190,100%,${60 + 20 * Math.sin(G.time * 10)}%,0.95)`; ctx.fill(); ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1.5; ctx.stroke(); for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + 0.78; ctx.beginPath(); ctx.moveTo(m.x + Math.cos(a) * 9, m.y + Math.sin(a) * 9); ctx.lineTo(m.x + Math.cos(a) * 13, m.y + Math.sin(a) * 13); ctx.stroke(); } }
    for (const tu of G.pturrets) { ctx.save(); ctx.translate(tu.x, tu.y); drawBarrel(ctx, tu.aim, 22, 7, 192, 70, 66, false); ctx.restore(); glassBubble(ctx, tu.x, tu.y, 13, 192, 85, 62, 0.95, 2); ctx.beginPath(); ctx.arc(tu.x, tu.y, 17, -Math.PI / 2, -Math.PI / 2 + TAU * tu.t / tu.max); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke(); }
    if (G.decoy) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.time * 10); drawDesign(ctx, G.design, { x: G.decoy.x, y: G.decoy.y, heading: G.player.heading, aim: G.player.aim, t, hue: 285, player: true }); ctx.globalAlpha = 1; }
    if (G.clone) { ctx.globalAlpha = 0.75; drawDesign(ctx, G.design, { x: G.clone.x, y: G.clone.y, heading: G.clone.heading, aim: G.clone.aim, t, hue: 192, player: true, on: s.info.on, scale: U * 0.8 }); ctx.globalAlpha = 1; }
    for (const w of G.wells) { const u = 1 - w.t / w.max; for (let q = 0; q < 3; q++) { circle(ctx, w.x, w.y, w.R * (1 - ((u * 2 + q / 3) % 1))); ctx.strokeStyle = 'hsla(262,90%,70%,0.35)'; ctx.lineWidth = 2; ctx.stroke(); } glassBubble(ctx, w.x, w.y, 16, 262, 80, 40, 0.95, 2); }
    for (const bl of G.blockers) { glassBubble(ctx, bl.x, bl.y, bl.r, 215, 85, 65, 0.6, 3); }
    // beams (player beam guns + laser lance, enemy beams)
    for (const bm of (G.player.beams || [])) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'hsla(280,100%,70%,0.35)'; ctx.lineWidth = bm.w * 2.6; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
      ctx.strokeStyle = 'hsla(290,100%,88%,0.95)'; ctx.lineWidth = bm.w; ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, bm.w * 0.35); ctx.stroke();
    }
    for (const bm of G.ebeams) {
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2);
      if (bm.warn > 0) { ctx.setLineDash([8, 7]); ctx.strokeStyle = `hsla(${bm.hue},100%,70%,0.6)`; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.strokeStyle = `hsla(${bm.hue},100%,62%,0.4)`; ctx.lineWidth = bm.w * 2.4; ctx.stroke(); ctx.strokeStyle = `hsla(${bm.hue},100%,88%,0.95)`; ctx.lineWidth = bm.w; ctx.stroke(); }
    }
    // zaps
    ctx.strokeStyle = 'rgba(255,255,170,0.95)'; ctx.lineWidth = 2;
    for (const zp of G.zaps) {
      ctx.beginPath(); ctx.moveTo(zp.x1, zp.y1);
      for (let k = 1; k <= 5; k++) { const u = k / 5; ctx.lineTo(lerp(zp.x1, zp.x2, u) + (k < 5 ? rand(-9, 9) : 0), lerp(zp.y1, zp.y2, u) + (k < 5 ? rand(-9, 9) : 0)); }
      ctx.stroke();
    }
    // player bullets
    for (const b of G.pB) {
      if (!vis(b.x, b.y, 20)) continue;
      if (b.missile) {
        const a = Math.atan2(b.vy, b.vx);
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
        ctx.fillStyle = 'hsla(30,100%,70%,0.95)';
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -5); ctx.lineTo(-4, 0); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (b.vortex) {
        circle(ctx, b.x, b.y, b.vr); ctx.fillStyle = 'hsla(265,80%,50%,0.08)'; ctx.fill();
        ctx.beginPath(); for (let q = 0; q < 18; q++) { const u = q / 17, aa = G.time * 6 + u * 10; ctx.lineTo(b.x + Math.cos(aa) * b.r * 1.6 * u, b.y + Math.sin(aa) * b.r * 1.6 * u); } ctx.strokeStyle = 'hsla(265,100%,80%,0.9)'; ctx.lineWidth = 2.5; ctx.stroke();
      } else if (b.mine || b.bomb) {
        circle(ctx, b.x, b.y, b.r); ctx.fillStyle = b.bomb ? 'hsla(15,90%,55%,0.95)' : `hsla(0,90%,${55 + 15 * Math.sin(G.time * 12)}%,0.95)`; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        if (b.bomb) { circle(ctx, b.x, b.y, b.splash * (1 - b.life / b.maxLife)); ctx.strokeStyle = 'rgba(255,140,60,0.3)'; ctx.stroke(); }
      } else if (b.boomerang) {
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.age * 18); ctx.beginPath(); ctx.arc(0, 0, b.r, -1.4, 1.4); ctx.strokeStyle = 'hsla(48,100%,72%,0.95)'; ctx.lineWidth = b.r * 0.6; ctx.stroke(); ctx.restore();
      } else if (b.slow || b.acid || b.mortar || b.flak || b.wave || b.bounce) {
        const hh = b.slow ? 190 : b.acid ? 95 : b.mortar ? 15 : b.flak ? 45 : b.wave ? 190 : 150;
        circle(ctx, b.x, b.y, b.r * 1.8); ctx.fillStyle = `hsla(${hh},100%,65%,0.3)`; ctx.fill();
        circle(ctx, b.x, b.y, b.r); ctx.fillStyle = `hsla(${hh},100%,${b.slow ? 90 : 75}%,1)`; ctx.fill();
        if (b.slow) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.x - b.r, b.y); ctx.lineTo(b.x + b.r, b.y); ctx.moveTo(b.x, b.y - b.r); ctx.lineTo(b.x, b.y + b.r); ctx.stroke(); }
      } else if (b.lance) {
        const sp = Math.hypot(b.vx, b.vy) || 1;
        ctx.strokeStyle = 'hsla(320,100%,75%,0.5)'; ctx.lineWidth = b.r * 2.2;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx / sp * 26, b.y - b.vy / sp * 26); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = b.r * 0.9; ctx.stroke();
      } else {
        circle(ctx, b.x, b.y, b.r * 1.8); ctx.fillStyle = 'hsla(185,100%,70%,0.3)'; ctx.fill();
        circle(ctx, b.x, b.y, b.r); ctx.fillStyle = 'hsla(185,100%,90%,1)'; ctx.fill();
      }
    }
    // enemy bullets
    for (const b of G.eB) {
      if (!vis(b.x, b.y, b.r * 2)) continue;
      if (b.lance) {
        const sp = Math.hypot(b.vx, b.vy) || 1;
        ctx.strokeStyle = `hsla(${b.hue},100%,65%,0.6)`; ctx.lineWidth = b.r * 2;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx / sp * 30, b.y - b.vy / sp * 30); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = b.r * 0.8; ctx.stroke();
        continue;
      }
      circle(ctx, b.x, b.y, b.r * 1.7); ctx.fillStyle = `hsla(${b.hue},100%,58%,0.3)`; ctx.fill();
      circle(ctx, b.x, b.y, b.r); ctx.fillStyle = `hsla(${b.hue},100%,68%,1)`; ctx.fill();
      circle(ctx, b.x, b.y, b.r * 0.45); ctx.fillStyle = b.homing ? '#ffd6ff' : '#fff3e0'; ctx.fill();
    }
    const p = G.player;
    if (p.alive) {
      if (p.dashT > 0) for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = 0.18 * (4 - i);
        circle(ctx, p.x - p.vx * 0.02 * i, p.y - p.vy * 0.02 * i, s.r); ctx.fillStyle = 'hsla(190,100%,75%,1)'; ctx.fill();
        ctx.globalAlpha = 1;
      }
      drawPlayer(ctx, p, t);
    }
    for (const q of G.parts) {
      if (!vis(q.x, q.y, q.r1 || q.r)) continue;
      const u = q.life / q.max;
      if (q.kind === 'ring') {
        circle(ctx, q.x, q.y, lerp(q.r1, q.r, u));
        ctx.strokeStyle = `hsla(${q.hue},90%,${q.light}%,${u * 0.8})`; ctx.lineWidth = q.width * u + 0.5; ctx.stroke();
      } else {
        circle(ctx, q.x, q.y, q.r * (0.4 + u * 0.6));
        ctx.fillStyle = `hsla(${q.hue},90%,${q.light}%,${u})`; ctx.fill();
      }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const tx of G.texts) {
      ctx.font = `bold ${tx.size || 16}px Fredoka, system-ui, sans-serif`;
      ctx.globalAlpha = clamp(tx.life, 0, 1);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.strokeText(tx.txt, tx.x, tx.y);
      ctx.fillStyle = tx.color; ctx.fillText(tx.txt, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (inGame && G.player.alive && !G.won) { drawCapsuleMarkers(); drawIndicators(); }
  if (inGame && G.mode === 'trial' && G.trialLeft < 30 && G.state === 'play') {
    const a = 0.15 + 0.1 * Math.sin(G.time * 6);
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.4, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,30,30,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  if (inGame && G.player.alive && G.B < G.stats.cap * 0.25) {
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(200,0,30,${0.25 + 0.1 * Math.sin(G.time * 5)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
}

// gold markers at the screen edge for part capsules you haven't grabbed
function drawCapsuleMarkers() {
  const z = G.cam.zoom, p = G.player, m = 30;
  for (const k of G.pickups) {
    if (k.kind !== 'part') continue;
    const d = dist(p.x, p.y, k.x, k.y);
    if (d > 1600) continue;
    const sx = VW / 2 + (k.x - G.cam.x) * z, sy = VH / 2 + (k.y - G.cam.y) * z;
    if (sx > m && sx < VW - m && sy > m && sy < VH - m) continue;
    const ex = clamp(sx, m, VW - m), ey = clamp(sy, m + 70, VH - m - 70);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(sy - VH / 2, sx - VW / 2));
    ctx.fillStyle = 'hsla(48,100%,62%,0.95)'; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -9); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe27a'; ctx.fillText(PARTS[k.part].icon, ex - (sx > VW / 2 ? 18 : -18), ey + 5);
  }
}
