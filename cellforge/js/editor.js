'use strict';
/* =========================================================
   Bubble Armada — drag-and-drop Tank Editor
   Drag parts from the palette onto your tank. Body bubbles must touch another
   bubble; everything else snaps onto a bubble's rim. Drag placed parts to move
   them, drag them off the tank (or right-click) to remove them.
   ========================================================= */
const EDITOR = (() => {
  let cv = null, c = null, size = 440, k = 26, t = 0;
  let drag = null;          // { id, moveUid?, x, y (screen), over:bool, place:{...} }
  let hoverUid = null;
  let undo = [];
  let mirror = true;
  let sel = null;           // selected node uid (inspector)
  let pending = null, listPend = null;       // pointer down on a placed node: click selects, drag moves
  let msg = '', msgT = 0;
  const icons = {};         // id -> dataURL thumbnail

  // ---------- thumbnails ----------
  function thumb(id) {
    if (icons[id]) return icons[id];
    const s = 64, cvs = document.createElement('canvas');
    cvs.width = s * 2; cvs.height = s * 2;
    const g = cvs.getContext('2d'); g.scale(2, 2);
    const d = { coreR: 0.95, nodes: [{ uid: 0, id: 'core', x: 0, y: 0 }], _ver: 1 };
    let kk = 13;
    if (isBubbleId(id)) { d.nodes = [{ uid: 0, id, x: 0, y: 0 }]; d.coreR = PARTS[id].br; kk = 22 / Math.max(1, PARTS[id].br); d.nodes[0].id = 'core'; }
    else d.nodes.push({ uid: 1, id, host: 0, a: PARTS[id].gun ? 0 : (PARTS[id].sub === 'Movement' || id === 'toxin' ? Math.PI : -Math.PI / 4) });
    const off = isBubbleId(id) ? 0 : (PARTS[id].gun ? -10 : PARTS[id].sub === 'Movement' ? 14 : 4);
    if (isBubbleId(id)) {
      const P = PARTS[id], r = P.br * kk;
      glassBubble(g, s / 2, s / 2, r, 192, 88, 62, 0.9, 2);
      if (id === 'bub_armor') { circle(g, s / 2, s / 2, r * 0.8); g.strokeStyle = 'hsla(192,40%,85%,0.85)'; g.lineWidth = r * 0.16; g.stroke(); }
    } else drawDesign(g, d, { x: s / 2 + off, y: s / 2 + (PARTS[id].gun ? 0 : 0), heading: 0, aim: 0, t: 0.4, hue: 192, player: true, scale: kk });
    icons[id] = cvs.toDataURL();
    return icons[id];
  }

  // ---------- coordinate helpers ----------
  function toUnits(clientX, clientY) {
    const rc = cv.getBoundingClientRect(), sz = cv.clientWidth || size, kk = (sz / 2 - 8) / (DESIGN_RADIUS + 0.6);
    return { x: (clientX - rc.left - sz / 2) / kk, y: (clientY - rc.top - sz / 2) / kk, inside: clientX >= rc.left && clientX <= rc.right && clientY >= rc.top && clientY <= rc.bottom };
  }
  function nodeAt(ux, uy) {
    const geo = geometry(G.design);
    for (const at of geo.atts) if (Math.hypot(at.x - ux, at.y - uy) < 0.6) return at.n;
    let best = null, bd = 1e9;
    for (const b of geo.bubbles) { const dd = Math.hypot(b.x - ux, b.y - uy); if (dd < b.r && dd < bd) { bd = dd; best = b.n; } }
    return best;
  }
  function say(m) { msg = m; msgT = 2.5; }
  // touch has no hover: a tap on a part in the list shows its description
  let tipTimer = 0;
  function showTip(text) {
    const el = $('ed-tip');
    if (!el || !text) return;
    el.textContent = text; el.classList.remove('hidden');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => el.classList.add('hidden'), 5000);
  }
  const ROT_STEP = 15 * Math.PI / 180;
  const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const canRotate = id => !isBubbleId(id) && id !== 'reflector';
  const toDeg = a => Math.round(((a * 180 / Math.PI) % 360 + 360) % 360) % 360;
  const SC_RANGE = id => (isBubbleId(id) ? [0.6, 1.6] : [0.5, 2.0]);
  // the mirror-image partner of a node (across the front-back axis), if there is one
  function findTwin(d, n) {
    if (!n || n.uid === 0) return null;
    const geo = geometry(d);
    if (isBubbleId(n.id)) {
      if (Math.abs(n.y) < 0.05) return null;
      return d.nodes.find(q => q !== n && q.id === n.id && Math.abs(q.x - n.x) < 0.06 && Math.abs(q.y + n.y) < 0.06) || null;
    }
    const at = geo.atts.find(q => q.n === n);
    if (!at || Math.abs(at.y) < 0.05) return null;
    const tw = geo.atts.find(q => q.n !== n && q.n.id === n.id && Math.abs(q.x - at.x) < 0.06 && Math.abs(q.y + at.y) < 0.06);
    return tw ? tw.n : null;
  }
  function mirrorHost(d, hostUid) {
    const geo = geometry(d), hb = geo.bub.get(hostUid);
    if (!hb) return null;
    const mh = geo.bubbles.find(b => b.n.id === hb.n.id && Math.abs(b.x - hb.x) < 0.06 && Math.abs(b.y + hb.y) < 0.06);
    return mh ? mh.n.uid : null;
  }
  function rotateNode(uid, dir) {
    const d = G.design, n = d.nodes.find(q => q.uid === uid);
    if (!n || !canRotate(n.id)) { say('Only parts can be turned (guns aim themselves)'); return; }
    const tw = mirror ? findTwin(d, n) : null;
    undo.push(cloneDesign(d)); if (undo.length > 40) undo.shift();
    n.rot = wrapA((n.rot || 0) + dir * ROT_STEP);
    if (Math.abs(n.rot) < 1e-3) n.rot = 0;
    if (tw) tw.rot = -n.rot;
    d._ver = (d._ver || 0) + 1;
    SFX.play('click'); refreshStats(); UI.renderShop();
    if (sel === uid || (tw && sel === tw.uid)) inspector();
  }

  // ---------- inspector: rotation 0-360, size, aim ----------
  const selNode = () => (sel ? G.design.nodes.find(q => q.uid === sel) : null);
  function select(uid) { sel = uid || null; inspector(); }
  function setRotation(n, deg) {
    const d = G.design, tw = mirror ? findTwin(d, n) : null;
    n.rot = wrapA(deg * Math.PI / 180 - n.a); if (Math.abs(n.rot) < 1e-3) n.rot = 0;
    if (tw) tw.rot = -n.rot;
    d._ver++;
  }
  // returns '' when it worked, otherwise why not
  function setScale(n, sc) {
    const d = G.design, tw = mirror ? findTwin(d, n) : null;
    const old = n.sc || 1, oldT = tw ? (tw.sc || 1) : 1;
    n.sc = sc; if (tw) tw.sc = sc; d._ver++;
    if (isBubbleId(n.id)) {
      const test = cloneDesign(d); test._ver = 1;
      const before = test.nodes.length; pruneDesign(test);
      let why = '';
      if (test.nodes.length !== before) why = 'Shrinking it would cut parts loose';
      for (const q of tw ? [n, tw] : [n]) { const chk = checkBubble(d, q.id, q.x, q.y, q.uid, PARTS[q.id].br * sc); if (!chk.ok) why = why || chk.why; }
      const info = activeInfo(d, G.L); if (info.bpAll > info.bpMax && sc > old) why = why || 'Not enough Bubble Points';
      if (why) { n.sc = old; if (tw) tw.sc = oldT; d._ver++; return why; }
    }
    if (n.sc === 1) delete n.sc; if (tw && tw.sc === 1) delete tw.sc;
    return '';
  }
  function setAim(n, on) {
    const d = G.design, tw = mirror ? findTwin(d, n) : null;
    if (on) n.aim = true; else delete n.aim;
    if (tw) { if (on) tw.aim = true; else delete tw.aim; }
    d._ver++;
  }
  function inspector() {
    const box = $('ed-insp'); if (!box) return;
    const n = selNode();
    if (!n) { sel = null; box.innerHTML = '<span class="sub small">Click a placed part to turn it, resize it, or set how it aims.</span>'; return; }
    const P = PARTS[n.id], geo = geometry(G.design), at = geo.atts.find(q => q.n === n);
    const [s0, s1] = SC_RANGE(n.id), sc = n.sc || 1;
    let h = `<div class="insp-head"><b>${P.icon} ${P.name}</b><button class="btn tiny ghost" id="insp-close">✕</button></div>`;
    if (at && canRotate(n.id)) h += `<label class="insp-row"><span>Angle</span><input type="range" id="insp-rot" min="0" max="359" step="1" value="${toDeg(at.f)}"><b id="insp-rot-v">${toDeg(at.f)}°</b></label>`;
    h += `<label class="insp-row"><span>Size</span><input type="range" id="insp-sc" min="${s0 * 100}" max="${s1 * 100}" step="5" value="${Math.round(sc * 100)}"><b id="insp-sc-v">${Math.round(sc * 100)}%</b></label>`;
    if (isBubbleId(n.id)) h += `<div class="sub small">Bigger bubbles hold more and cost more BP (by area).</div>`;
    if (P.gun) h += `<label class="insp-row chk"><input type="checkbox" id="insp-aim" ${n.aim ? 'checked' : ''}> Aim at mouse <span class="sub small">(off = fires along its angle)</span></label>`;
    if (mirror && findTwin(G.design, n)) h += `<div class="sub small">Symmetry on: its mirror twin changes too.</div>`;
    box.innerHTML = h;
    const live = () => { refreshStats(); UI.previewEditor(null); };
    const done = () => { refreshStats(); UI.renderShop(); };
    const snap = () => { undo.push(cloneDesign(G.design)); if (undo.length > 40) undo.shift(); };
    $('insp-close').onclick = () => select(null);
    const rot = $('insp-rot');
    if (rot) { rot.onpointerdown = snap; rot.oninput = () => { setRotation(n, +rot.value); $('insp-rot-v').textContent = rot.value + '°'; live(); }; rot.onchange = done; }
    const scI = $('insp-sc');
    scI.onpointerdown = snap;
    scI.oninput = () => { const why = setScale(n, +scI.value / 100); if (why) { say(why); scI.value = Math.round((n.sc || 1) * 100); } $('insp-sc-v').textContent = scI.value + '%'; live(); };
    scI.onchange = done;
    const aim = $('insp-aim'); if (aim) aim.onchange = () => { snap(); setAim(n, aim.checked); done(); SFX.play('click'); };
  }

  // ---------- placement ----------
  function planPlacement(id, ux, uy, moveUid) {
    const d = G.design;
    const add = checkAdd(d, id, G.L, moveUid);
    let main;
    if (isBubbleId(id)) {
      const mvn = moveUid && d.nodes.find(q => q.uid === moveUid), chk = checkBubble(d, id, ux, uy, moveUid, mvn && mvn.sc ? PARTS[id].br * mvn.sc : 0);
      main = { kind: 'bubble', x: ux, y: uy, ok: chk.ok && add.ok, why: !add.ok ? add.why : chk.why };
    } else {
      const sn = snapAttachment(d, ux, uy, moveUid);
      const rot = drag ? (PARTS[id].gun ? wrapA((drag.face || 0) - (sn.a || 0)) : (drag.rot || 0)) : 0;
      main = { kind: 'att', host: sn.host, a: sn.a, x: sn.x, y: sn.y, rot, ok: sn.ok && add.ok, why: !add.ok ? add.why : sn.why };
      if (sn.host === moveUid) main.ok = false;
    }
    // mirrored twin (across the front–back axis)
    let twin = null;
    if (mirror && main.ok && !moveUid && !PARTS[id].unique) {
      if (main.kind === 'bubble' && Math.abs(main.y) > 0.4) twin = { kind: 'bubble', x: main.x, y: -main.y };
      if (main.kind === 'att' && Math.abs(main.y) > 0.4) {
        const host = d.nodes.find(n => n.uid === main.host);
        const geo = geometry(d), hb = geo.bub.get(main.host);
        const mh = geo.bubbles.find(b => b.n.id === host.id && Math.abs(b.x - hb.x) < 0.05 && Math.abs(b.y + hb.y) < 0.05);
        if (mh) twin = { kind: 'att', host: mh.n.uid, a: -main.a, x: main.x, y: -main.y, rot: -(main.rot || 0) };
      }
    }
    return { main, twin };
  }
  function commit(id, plan, moveUid) {
    const d = G.design;
    undo.push(cloneDesign(d)); if (undo.length > 40) undo.shift();
    if (moveUid) {
      const n = d.nodes.find(q => q.uid === moveUid);
      const tw = mirror ? findTwin(d, n) : null;
      if (plan.main.kind === 'bubble') { n.x = plan.main.x; n.y = plan.main.y; }
      else { n.host = plan.main.host; n.a = plan.main.a; n.rot = plan.main.rot || 0; }
      d._ver = (d._ver || 0) + 1;
      // symmetry: the partner follows to the mirrored spot when it can
      if (tw) {
        if (plan.main.kind === 'bubble') {
          if (Math.abs(n.y) > 0.4 && checkBubble(d, tw.id, n.x, -n.y, tw.uid, PARTS[tw.id].br * (tw.sc || 1)).ok) { tw.x = n.x; tw.y = -n.y; d._ver++; }
        } else {
          const mh = mirrorHost(d, n.host);
          if (mh !== null && mh !== n.host) { tw.host = mh; tw.a = -n.a; tw.rot = -(n.rot || 0); d._ver++; }
        }
      }
      pruneDesign(d);
    } else {
      const mk = p => (p.kind === 'bubble' ? { id, x: p.x, y: p.y } : Object.assign({ id, host: p.host, a: p.a }, p.rot ? { rot: p.rot } : {}));
      addNode(d, mk(plan.main));
      if (plan.twin) {
        const ok = isBubbleId(id) ? checkBubble(d, id, plan.twin.x, plan.twin.y).ok : snapAttachment(d, plan.twin.x * 1.0, plan.twin.y * 1.0).ok;
        if (ok && checkAdd(d, id, G.L).ok) addNode(d, mk(plan.twin));
      }
    }
    if (ABILITY_IDS.includes(id) && !G.ability) G.ability = id;
    SFX.play('click');
    refreshStats();
    UI.renderShop();
    if (moveUid) select(moveUid); else { const last = G.design.nodes.filter(q => q.id === id).pop(); select(last && last.uid); }
  }
  function remove(uid) {
    if (!uid) return;
    undo.push(cloneDesign(G.design));
    const tw = mirror ? findTwin(G.design, G.design.nodes.find(q => q.uid === uid)) : null;
    removeNode(G.design, uid);
    if (tw && G.design.nodes.some(q => q.uid === tw.uid)) removeNode(G.design, tw.uid);
    if (sel && !G.design.nodes.some(q => q.uid === sel)) select(null);
    SFX.play('pop');
    refreshStats();
    UI.renderShop();
  }

  // ---------- pointer handling ----------
  function startDrag(id, e, moveUid) {
    if (!G.disc[id]) return;
    const mv = moveUid && G.design.nodes.find(q => q.uid === moveUid);
    drag = { id, moveUid, x: e.clientX, y: e.clientY, place: null, rot: mv && mv.rot || 0, face: mv && !isBubbleId(mv.id) ? wrapA(mv.a + (mv.rot || 0)) : 0 };
    const gh = $('ed-ghost');
    gh.src = thumb(id); gh.classList.remove('hidden');
    moveGhost(e);
    e.preventDefault();
  }
  function moveGhost(e) {
    if (!drag) return;
    drag.x = e.clientX; drag.y = e.clientY;
    const u = toUnits(e.clientX, e.clientY);
    drag.over = u.inside;
    drag.place = u.inside ? planPlacement(drag.id, u.x, u.y, drag.moveUid) : null;
    const gh = $('ed-ghost');
    gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px';
    gh.style.opacity = u.inside ? '0' : '0.85';
    UI.previewEditor(drag);
  }
  function endDrag(e) {
    if (!drag) return;
    const dd = drag; drag = null;
    $('ed-ghost').classList.add('hidden');
    if (dd.place && dd.over) {
      if (dd.place.main.ok) commit(dd.id, dd.place, dd.moveUid);
      else { say(dd.place.main.why || 'Can\'t place it there'); SFX.play('deny'); }
    } else if (dd.moveUid && !dd.over) remove(dd.moveUid);
    UI.previewEditor(null);
  }

  function init() {
    cv = $('ed-canvas'); c = cv.getContext('2d');
    $('ed-mirror').onchange = e => { mirror = e.target.checked; };
    $('ed-undo').onclick = () => { if (!undo.length) return; G.design = undo.pop(); G.design._ver = (G.design._ver || 0) + 100; refreshStats(); UI.renderShop(); inspector(); SFX.play('click'); };
    $('ed-clear').onclick = () => {
      undo.push(cloneDesign(G.design));
      G.design.nodes = G.design.nodes.filter(n => n.uid === 0); G.design._ver++;
      select(null); refreshStats(); UI.renderShop(); SFX.play('pop');
    };
    $('shop-list').addEventListener('pointerdown', e => {
      const tile = e.target.closest('.ptile');
      if (!tile) return;
      if (e.pointerType === 'touch') {   // touch: a quick vertical swipe scrolls the list; hold or sideways drag picks the part up
        const sc = [$('shop-list'), document.querySelector('#scr-shop .shop-body')].find(el => el && el.scrollHeight > el.clientHeight + 1);
        listPend = { id: tile.dataset.id, tip: tile.title, locked: tile.classList.contains('locked') || !tile.dataset.id, x: e.clientX, y: e.clientY, t: performance.now(), sc, top: sc ? sc.scrollTop : 0, scrolling: false };
        return;
      }
      if (tile.classList.contains('locked') || !tile.dataset.id) return;
      startDrag(tile.dataset.id, e);
    });
    cv.addEventListener('pointerdown', e => {
      const u = toUnits(e.clientX, e.clientY);
      const n = nodeAt(u.x, u.y);
      if (e.button === 2) { if (n && n.uid) remove(n.uid); e.preventDefault(); return; }
      if (n && n.uid) { pending = { uid: n.uid, id: n.id, x: e.clientX, y: e.clientY }; e.preventDefault(); }
      else select(null);
    });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointermove', e => {
      if (drag) return;
      const u = toUnits(e.clientX, e.clientY);
      const n = nodeAt(u.x, u.y);
      const h = n && n.uid ? n.uid : null;
      if (h !== hoverUid) { hoverUid = h; UI.previewEditor(h ? { removeUid: h } : null); }
      cv.style.cursor = h ? 'grab' : 'default';
    });
    cv.addEventListener('pointerleave', () => { if (!drag && hoverUid) { hoverUid = null; UI.previewEditor(null); } });
    const turn = (dir, fine) => {
      const st = fine ? 1 / 3 : 1;
      if (drag) {
        if (!canRotate(drag.id)) return;
        if (PARTS[drag.id].gun) drag.face = wrapA((drag.face || 0) + dir * st * ROT_STEP);
        else drag.rot = wrapA((drag.rot || 0) + dir * st * ROT_STEP);
        if (drag.place) { const u = toUnits(drag.x, drag.y); drag.place = planPlacement(drag.id, u.x, u.y, drag.moveUid); }
        SFX.play('click');
      } else if (hoverUid || sel) rotateNode(hoverUid || sel, dir * st);
    };
    cv.addEventListener('wheel', e => { if (!drag && !hoverUid) return; e.preventDefault(); turn(e.deltaY > 0 ? 1 : -1, e.shiftKey); }, { passive: false });
    window.addEventListener('keydown', e => {
      if (G.state !== 'shop' || e.repeat || (e.target && e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox')) return;
      if (e.code === 'KeyE') turn(1, e.shiftKey); else if (e.code === 'KeyQ') turn(-1, e.shiftKey);
      else if ((e.code === 'Delete' || e.code === 'Backspace') && sel) remove(sel);
    });
    window.addEventListener('pointermove', e => {
      if (listPend) {
        const lp = listPend, dx = e.clientX - lp.x, dy = e.clientY - lp.y;
        if (lp.scrolling) { if (lp.sc) lp.sc.scrollTop = lp.top - dy; return; }
        if (Math.hypot(dx, dy) < 8) return;
        if (!lp.locked && (performance.now() - lp.t > 220 || Math.abs(dx) > Math.abs(dy) || !lp.sc)) { listPend = null; startDrag(lp.id, e); }
        else { lp.scrolling = true; return; }
      }
      if (pending && !drag && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 5) { const pd = pending; pending = null; startDrag(pd.id, e, pd.uid); }
      moveGhost(e);
    });
    window.addEventListener('pointercancel', () => {
      listPend = null; pending = null;
      if (drag) { drag = null; $('ed-ghost').classList.add('hidden'); UI.previewEditor(null); }
    });
    window.addEventListener('pointerup', e => {
      if (listPend) { const lp = listPend; listPend = null; if (!lp.scrolling) showTip(lp.tip); return; }
      if (pending) { const pd = pending; pending = null; select(pd.uid); SFX.play('click'); return; }
      endDrag(e);
    });
    // tank-wide options
    const op = $('ed-opacity');
    if (op) { op.value = Math.round(PART_OPACITY * 100); op.oninput = () => { PART_OPACITY = +op.value / 100; $('ed-opacity-v').textContent = op.value + '%'; try { localStorage.setItem('ba_opacity', PART_OPACITY); } catch (e) {} for (const k2 in icons) delete icons[k2]; }; op.onchange = () => UI.renderShop(); $('ed-opacity-v').textContent = op.value + '%'; }
    const fm = $('ed-face');
    if (fm) fm.onchange = () => { undo.push(cloneDesign(G.design)); G.design.faceMouse = fm.checked || undefined; if (!fm.checked) delete G.design.faceMouse; SFX.play('click'); };
    const allAim = on => { undo.push(cloneDesign(G.design)); for (const n of G.design.nodes) if (PARTS[n.id] && PARTS[n.id].gun) { if (on) n.aim = true; else delete n.aim; } G.design._ver++; refreshStats(); UI.renderShop(); inspector(); SFX.play('click'); };
    if ($('ed-aim-all')) $('ed-aim-all').onclick = () => allAim(true);
    if ($('ed-aim-none')) $('ed-aim-none').onclick = () => allAim(false);
  }
  function opened() {
    undo = []; hoverUid = null; sel = null; pending = null; inspector();
    if ($('ed-face')) $('ed-face').checked = !!G.design.faceMouse;
  }

  // ---------- drawing ----------
  function draw(dt) {
    if (!cv) return;
    t += dt; msgT -= dt;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = cv.clientWidth || 440;
    if (cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size, size);
    k = (size / 2 - 8) / (DESIGN_RADIUS + 0.6);
    const cx = size / 2, cy = size / 2;
    // build area
    circle(c, cx, cy, DESIGN_RADIUS * k); c.fillStyle = 'rgba(95,227,255,0.04)'; c.fill();
    c.save(); c.setLineDash([4, 6]); c.strokeStyle = 'rgba(95,227,255,0.25)'; c.lineWidth = 1.5; c.stroke(); c.restore();
    for (let r = 2; r < DESIGN_RADIUS; r += 2) { circle(c, cx, cy, r * k); c.strokeStyle = 'rgba(95,227,255,0.06)'; c.lineWidth = 1; c.stroke(); }
    if (mirror) { c.beginPath(); c.moveTo(cx - DESIGN_RADIUS * k, cy); c.lineTo(cx + DESIGN_RADIUS * k, cy); c.strokeStyle = 'rgba(255,210,87,0.15)'; c.setLineDash([3, 5]); c.stroke(); c.setLineDash([]); }
    c.fillStyle = 'rgba(255,210,87,0.7)'; c.font = 'bold 12px Fredoka, system-ui, sans-serif'; c.textAlign = 'right';
    c.fillText('FRONT ▶', size - 10, cy - 8);
    // the tank
    const info = G.stats.info;
    const dim = new Set(G.design.nodes.filter(n => !info.on.has(n.uid)).map(n => n.uid));
    const moving = drag && drag.moveUid;
    const on = new Set(info.on); if (moving) on.delete(drag.moveUid);
    if (moving) dim.delete(drag.moveUid);
    drawDesign(c, G.design, { x: cx, y: cy, heading: 0, aim: Math.sin(t * 0.8) * 0.25, t, hue: 192, player: true, scale: k, on, dim });
    // unpowered labels
    if (dim.size) {
      const geo = geometry(G.design);
      c.fillStyle = 'rgba(255,120,130,0.9)'; c.font = '10px Fredoka, system-ui'; c.textAlign = 'center';
      for (const b of geo.bubbles) if (dim.has(b.n.uid)) c.fillText('unpowered', cx + b.x * k, cy + b.y * k);
      for (const at of geo.atts) if (dim.has(at.n.uid)) c.fillText('unpowered', cx + at.x * k, cy + at.y * k - 10);
    }
    // selection
    if (sel && !drag) {
      const geo = geometry(G.design), b = geo.bub.get(sel), at = geo.atts.find(q => q.n.uid === sel);
      if (b || at) {
        const hx = b ? b.x : at.x, hy = b ? b.y : at.y, hr = b ? b.r : 0.7 * (at.sc || 1);
        c.save(); c.setLineDash([5, 4]); c.lineDashOffset = -t * 20; circle(c, cx + hx * k, cy + hy * k, hr * k + 5); c.strokeStyle = 'rgba(255,220,110,0.95)'; c.lineWidth = 2; c.stroke(); c.restore();
        if (at && PARTS[at.n.id].gun) { const L = (gunMuzzle(at.n.id) * (at.sc || 1) + 1.2) * k; c.beginPath(); c.moveTo(cx + at.x * k, cy + at.y * k); c.lineTo(cx + at.x * k + Math.cos(at.f) * L, cy + at.y * k + Math.sin(at.f) * L); c.strokeStyle = at.n.aim ? 'rgba(255,220,110,0.35)' : 'rgba(255,220,110,0.8)'; c.setLineDash([4, 4]); c.stroke(); c.setLineDash([]); }
      }
    }
    // hover highlight
    if (hoverUid && !drag) {
      const geo = geometry(G.design), b = geo.bub.get(hoverUid), at = geo.atts.find(q => q.n.uid === hoverUid);
      const hx = b ? b.x : at.x, hy = b ? b.y : at.y, hr = b ? b.r : 0.6;
      circle(c, cx + hx * k, cy + hy * k, hr * k + 3); c.strokeStyle = 'rgba(255,93,108,0.85)'; c.lineWidth = 2; c.stroke();
      const hn = G.design.nodes.find(q => q.uid === hoverUid);
      if (hn && msgT <= 0) { const hat = geometry(G.design).atts.find(q => q.n === hn); c.fillStyle = 'rgba(255,230,160,0.9)'; c.font = '12px Fredoka, system-ui'; c.textAlign = 'center'; c.fillText(hat && canRotate(hn.id) ? `Click to edit · scroll or Q/E to turn (Shift = fine) · ${toDeg(hat.f)}°` : 'Click to resize · drag to move', cx, size - 12); }
    }
    // ghost placement
    if (drag && drag.place) {
      for (const pl of [drag.place.main, drag.place.twin]) {
        if (!pl) continue;
        const ok = drag.place.main.ok, col = ok ? 'rgba(125,255,168,0.9)' : 'rgba(255,93,108,0.9)';
        c.globalAlpha = 0.75;
        if (pl.kind === 'bubble') {
          const r = PARTS[drag.id].br * k;
          glassBubble(c, cx + pl.x * k, cy + pl.y * k, r, ok ? 140 : 0, 80, 60, 0.8, 2);
          circle(c, cx + pl.x * k, cy + pl.y * k, r + 2); c.strokeStyle = col; c.lineWidth = 2; c.stroke();
        } else if (pl.host !== undefined) {
          const geo = geometry(G.design), host = geo.bub.get(pl.host);
          if (host) {
            c.save(); c.translate(cx, cy);
            const at = { n: { id: drag.id, uid: 999 }, host, a: pl.a, f: pl.a + (pl.rot || 0), x: pl.x, y: pl.y };
            if (PARTS[drag.id].gun) drawGun(c, drag.id, pl.x * k, pl.y * k, pl.a + (pl.rot || 0), k, (GUN_SHAPE[drag.id] || {}).hue ?? 192, t, 0, false, (drag.moveUid && (G.design.nodes.find(q => q.uid === drag.moveUid) || {}).sc) || 1);
            else drawAttachment(c, at, k, { t, hue: 192, player: true, heading: 0 });
            c.restore();
            circle(c, cx + pl.x * k, cy + pl.y * k, 7); c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();
          }
        }
        c.globalAlpha = 1;
      }
      if (!drag.place.main.ok && drag.place.main.why) { c.fillStyle = 'rgba(255,140,150,0.95)'; c.font = '13px Fredoka, system-ui'; c.textAlign = 'center'; c.fillText(drag.place.main.why, cx, size - 12); }
    } else if (msgT > 0) { c.fillStyle = 'rgba(255,140,150,0.95)'; c.font = '13px Fredoka, system-ui'; c.textAlign = 'center'; c.fillText(msg, cx, size - 12); }
  }

  return { init, draw, thumb, opened, inspector, select, get dragging() { return drag; }, get hovered() { return hoverUid; }, get selected() { return sel; }, get message() { return msg; } };
})();
