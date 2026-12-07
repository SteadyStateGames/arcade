// The 3D arena: hex ground, towers, animated units, shots and effects, driven by the sim.
import * as THREE from 'three';
import { W, H, BRIDGES, CARDS, EL_COLOR, FORM_STATS } from './data.js';
import { lib, worldPiece, makeCharacter, sizeOf } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// sim (x, y) -> world (X, Z): the player's side is near the camera
export const toWorld = (x, y) => [x - W / 2, H / 2 - y];
const HEIGHT = { brute: 3.4, horde: 1.75, blast: 2.25 };
const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fd3e6');
  scene.fog = new THREE.Fog('#9fd3e6', 75, 140);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 200);
  scene.add(new THREE.HemisphereLight('#fff7e8', '#6d8a52', 1.5));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(-9, 22, 12); sun.target.position.set(0, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 22, bottom: -22, near: 1, far: 70 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const arena = new THREE.Group(); scene.add(arena);
  const fx = new THREE.Group(); scene.add(fx);

  // ---------- buildings ----------
  const buildingViews = new Map();
  function addBuilding(b) {
    const team = b.side === 0 ? 'yellow' : 'red';
    const m = worldPiece(b.key === 'keep' ? `building_castle_${team}` : `building_tower_A_${team}`);
    const k = b.key === 'keep' ? 1.85 : 2.3;
    m.scale.setScalar(k);
    const [X, Z] = toWorld(b.x, b.y);
    m.position.set(X, 0, Z);
    if (b.side === 1) m.rotation.y = Math.PI;
    arena.add(m);
    const flag = worldPiece(`flag_${team}`); flag.scale.setScalar(1.6);
    flag.position.set(X + (b.key === 'keep' ? 2.2 : 1.5) * (b.side ? -1 : 1), 0, Z + (b.side ? -1 : 1) * 0.6);
    arena.add(flag);
    buildingViews.set(b.id, { mesh: m, flag, b, top: b.key === 'keep' ? 7.5 : 5.6, fallen: false });
  }

  // ---------- units ----------
  const unitViews = new Map();
  const ringGeo = new THREE.RingGeometry(0.78, 1, 40); ringGeo.rotateX(-Math.PI / 2);
  const ringMats = {}; for (const el in EL_COLOR) ringMats[el] = new THREE.MeshBasicMaterial({ color: EL_COLOR[el], transparent: true, opacity: 0.9, depthWrite: false });
  const baseScale = {};
  function scaleFor(cardId) {
    if (baseScale[cardId]) return baseScale[cardId];
    const c = CARDS[cardId], h = sizeOf(lib.chars[c.model]).y;
    return (baseScale[cardId] = HEIGHT[c.form] / h);
  }
  function addUnit(u) {
    const ch = makeCharacter(u.card);
    ch.root.scale.setScalar(scaleFor(u.card));
    const g = new THREE.Group(); g.add(ch.root);
    const ring = new THREE.Mesh(ringGeo, ringMats[u.el]); ring.scale.setScalar(u.r * 1.05); ring.position.y = 0.03; g.add(ring);
    const [X, Z] = toWorld(u.x, u.y); g.position.set(X, 0, Z);
    g.rotation.y = faceToYaw(u.face);
    scene.add(g);
    const v = { g, ch, u, state: '', dead: 0, form: u.form, height: HEIGHT[u.form] };
    if (ch.actions.spawn) { play(v, 'spawn'); } else play(v, 'idle');
    unitViews.set(u.id, v);
    burst(X, 0.2, Z, EL_COLOR[u.el], 10, 2.2);
  }
  function play(v, name, { fade = 0.15, speed = 1 } = {}) {
    const a = v.ch.actions[name]; if (!a) return;
    if (v.state === name && name !== 'attack' && name !== 'hit') return;
    const prev = v.ch.actions[v.state];
    a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (prev && prev !== a) prev.crossFadeTo(a, fade, false);
    v.state = name;
  }
  const faceToYaw = f => Math.atan2(Math.sin(f), -Math.cos(f)) * 1;

  // ---------- shots and effects ----------
  const shotViews = new Map();
  const orbGeo = new THREE.IcosahedronGeometry(0.22, 1), ballGeo = new THREE.IcosahedronGeometry(0.2, 1);
  const ballMat = new THREE.MeshStandardMaterial({ color: '#3b3f46', roughness: 0.5 });
  const sparkGeo = new THREE.TetrahedronGeometry(0.12);
  const sparks = [];
  function burst(x, y, z, color, n, spd = 3, size = 1) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sparkGeo, mat); m.position.set(x, y, z); m.scale.setScalar(size * (0.6 + rand() * 0.8));
      const a = rand() * Math.PI * 2, up = 1.5 + rand() * 2.5;
      m.userData = { vx: Math.cos(a) * spd * (0.4 + rand()), vy: up, vz: Math.sin(a) * spd * (0.4 + rand()), life: 0.45 + rand() * 0.35 };
      fx.add(m); sparks.push(m);
    }
  }
  const rings = [];
  function groundRing(x, z, r, color, life = 0.45) {
    const geo = new THREE.RingGeometry(0.85, 1, 48); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.set(x, 0.05, z); m.scale.setScalar(r * 0.3); m.userData = { r, life, t: 0 };
    fx.add(m); rings.push(m);
  }
  let shake = 0;

  function onEvents(events) {
    for (const e of events) {
      if (e.type === 'spawn') addUnit(e.unit);
      else if (e.type === 'swing') {
        const v = unitViews.get(e.unit.id);
        if (v) { const d = v.ch.actions.attack?.getClip().duration || 1; play(v, 'attack', { speed: Math.max(1, d / Math.max(0.5, e.unit.rate * 0.9)) }); }
      } else if (e.type === 'hit') {
        const t = e.target, [X, Z] = toWorld(t.x, t.y);
        const strong = e.mult > 1, weak = e.mult < 1;
        const y = t.building ? 2.5 : (unitViews.get(t.id)?.height || 1) * 0.6;
        burst(X, y, Z, weak ? '#9aa0a6' : e.el ? EL_COLOR[e.el] : '#fff3c4', strong ? 12 : 5, strong ? 3.6 : 2.2, strong ? 1.5 : 0.9);
        const v = unitViews.get(t.id);
        if (v && t.hp > 0 && v.state !== 'attack') { v.flash = 0.12; }
        if (t.building) { const bv = buildingViews.get(t.id); if (bv) bv.kick = 0.12; }
      } else if (e.type === 'die') {
        const v = unitViews.get(e.unit.id);
        if (v) { v.dead = 0.001; play(v, 'die', { fade: 0.08 }); v.g.children[1].visible = false; }
      } else if (e.type === 'splash') {
        const [X, Z] = toWorld(e.x, e.y);
        groundRing(X, Z, e.r * 1.1, EL_COLOR[e.el]); burst(X, 0.4, Z, EL_COLOR[e.el], 14, 3);
      } else if (e.type === 'fall') {
        const bv = buildingViews.get(e.building.id);
        if (bv) {
          const p = bv.mesh.position.clone();
          arena.remove(bv.mesh); arena.remove(bv.flag);
          const rub = worldPiece('building_destroyed'); rub.scale.setScalar(e.building.key === 'keep' ? 2.2 : 1.8); rub.position.copy(p); arena.add(rub);
          bv.mesh = rub; bv.fallen = true;
          burst(p.x, 2, p.z, '#cfc6b4', 40, 6, 2.4); groundRing(p.x, p.z, 5, '#ffffff', 0.7);
          shake = 0.5;
        }
      } else if (e.type === 'play') {
        const [X, Z] = toWorld(e.x, e.y); groundRing(X, Z, 2.2, e.side === 0 ? '#ffd04a' : '#e0457b', 0.4);
      }
    }
  }

  const tmp = new THREE.Vector3();
  function sync(s, dt) {
    for (const b of s.buildings) if (!buildingViews.has(b.id)) addBuilding(b);
    for (const bv of buildingViews.values()) {
      if (bv.kick > 0) { bv.kick -= dt; bv.mesh.scale.y = bv.mesh.scale.x * (1 - Math.max(0, bv.kick) * 0.25); }
      else if (!bv.fallen) bv.mesh.scale.y = bv.mesh.scale.x;
    }
    const alive = new Set(s.units.map(u => u.id));
    for (const [id, v] of unitViews) {
      const u = v.u;
      if (!alive.has(id) && !v.dead) { v.dead = 0.001; play(v, 'die'); }
      if (v.dead) {
        v.dead += dt;
        if (v.dead > 1.4) v.g.position.y -= dt * 1.5;
        if (v.dead > 2.2) { scene.remove(v.g); unitViews.delete(id); continue; }
      } else {
        const [X, Z] = toWorld(u.x, u.y);
        v.g.position.x += (X - v.g.position.x) * Math.min(1, dt * 18);
        v.g.position.z += (Z - v.g.position.z) * Math.min(1, dt * 18);
        const yaw = faceToYaw(u.face);
        let d = yaw - v.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        v.g.rotation.y += d * Math.min(1, dt * 10);
        const busy = (v.state === 'attack' || v.state === 'spawn' || v.state === 'hit') && v.ch.actions[v.state].isRunning();
        if (!busy) play(v, u.deploy > 0 ? 'idle' : u.moving ? 'walk' : 'idle', { speed: u.moving ? (u.form === 'brute' ? 1.0 : 1.15) : 1 });
      }
      if (v.flash > 0) { v.flash -= dt; v.g.children[0].scale.setScalar(scaleFor(u.card) * (1 + Math.max(0, v.flash) * 0.6)); }
      else v.g.children[0].scale.setScalar(scaleFor(u.card));
      v.ch.mixer.update(dt);
    }
    // shots
    const live = new Set();
    for (const p of s.shots) {
      live.add(p);
      let m = shotViews.get(p);
      if (!m) {
        m = p.from === 'building' ? new THREE.Mesh(ballGeo, ballMat)
          : new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: EL_COLOR[p.el] }));
        m.userData.start = Math.hypot(p.tx - p.x, p.ty - p.y);
        m.userData.h0 = p.from === 'building' ? 5 : 1.2;
        shotViews.set(p, m); fx.add(m);
      }
      const [X, Z] = toWorld(p.x, p.y);
      const left = Math.hypot(p.tx - p.x, p.ty - p.y), f = 1 - left / Math.max(0.01, m.userData.start);
      const arc = p.from === 'building' ? Math.sin(f * Math.PI) * 1.5 : 0;
      m.position.set(X, m.userData.h0 * (1 - f) + 0.8 * f + arc, Z);
      if (p.from !== 'building' && rand() < 0.6) burst(X, m.position.y, Z, EL_COLOR[p.el], 1, 0.3, 0.6);
    }
    for (const [p, m] of shotViews) if (!live.has(p)) { fx.remove(m); shotViews.delete(p); }
    // sparks and rings
    for (let i = sparks.length - 1; i >= 0; i--) {
      const m = sparks[i], d = m.userData; d.life -= dt;
      if (d.life <= 0) { fx.remove(m); sparks.splice(i, 1); continue; }
      d.vy -= 9 * dt; m.position.x += d.vx * dt; m.position.y = Math.max(0.05, m.position.y + d.vy * dt); m.position.z += d.vz * dt;
      m.rotation.x += dt * 8; m.rotation.y += dt * 6; m.scale.multiplyScalar(1 - dt * 1.6);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const m = rings[i], d = m.userData; d.t += dt;
      const f = d.t / d.life; if (f >= 1) { fx.remove(m); rings.splice(i, 1); continue; }
      m.scale.setScalar(d.r * (0.3 + 0.7 * (1 - (1 - f) ** 3))); m.material.opacity = 0.9 * (1 - f);
    }
    if (shake > 0) shake -= dt;
  }

  // ---------- camera fit: whole arena between the top bar and the hand ----------
  let viewTop = 0, viewBottom = 0, size = { w: 1, h: 1 };
  const look = new THREE.Vector3(0, 0, 0.6);
  function resize(w, h, topPx, bottomPx) {
    size = { w, h }; viewTop = topPx; viewBottom = bottomPx;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const pitch = 56 * Math.PI / 180;
    const corners = [[-W / 2 - 0.3, H / 2 + 0.4], [W / 2 + 0.3, H / 2 + 0.4], [-W / 2 - 0.3, -H / 2 - 0.5], [W / 2 + 0.3, -H / 2 - 0.5]];
    const fits = d => {
      camera.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d).add(look);
      camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      return corners.every(([x, z]) => {
        const p = new THREE.Vector3(x, 0, z).project(camera);
        const sx = (p.x + 1) / 2 * w, sy = (1 - p.y) / 2 * h;
        return sx >= 2 && sx <= w - 2 && sy >= topPx && sy <= h - bottomPx;
      });
    };
    // shift the look point so the arena sits centred in the free band
    let lo = 10, hi = 160;
    for (let k = 0; k < 3; k++) {
      lo = 10; hi = 160;
      for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
      fits(hi);
      const top = new THREE.Vector3(0, 0, -H / 2).project(camera), bot = new THREE.Vector3(0, 0, H / 2).project(camera);
      const tY = (1 - top.y) / 2 * h, bY = (1 - bot.y) / 2 * h;
      const want = (topPx + (h - bottomPx)) / 2, have = (tY + bY) / 2;
      look.z += (have - want) / h * 20;
    }
  }

  function render() {
    if (shake > 0) { const k = shake * 0.25; camera.position.x += (rand() - 0.5) * k; camera.position.y += (rand() - 0.5) * k; }
    renderer.render(scene, camera);
    if (shake > 0) camera.position.x = 0;
  }

  // world -> screen pixels, for the HUD
  function project(x, y, height = 0) {
    const [X, Z] = toWorld(x, y);
    const p = tmp.set(X, height, Z).project(camera);
    return [(p.x + 1) / 2 * size.w, (1 - p.y) / 2 * size.h];
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function pick(px, py) {
    ray.setFromCamera(new THREE.Vector2(px / size.w * 2 - 1, -(py / size.h) * 2 + 1), camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return [hit.x + W / 2, H / 2 - hit.z];
  }

  // ghost of the card being placed
  let ghost = null, ghostId = '';
  function showGhost(cardId, x, y, ok) {
    if (!cardId) { if (ghost) { scene.remove(ghost); ghost = null; ghostId = ''; } return; }
    if (ghostId !== cardId) {
      if (ghost) scene.remove(ghost);
      const c = CARDS[cardId];
      ghost = new THREE.Group();
      const spots = c.count === 1 ? [[0, 0]] : [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.45], [0.55, 0.45]];
      for (const [dx, dy] of spots) {
        const ch = makeCharacter(cardId); ch.root.scale.setScalar(scaleFor(cardId));
        ch.actions.idle?.play(); ch.mixer.update(0.3);
        ch.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } });
        ch.root.position.set(dx, 0, -dy); ghost.add(ch.root);
      }
      if (c.form === 'blast') {
        const r = new THREE.Mesh(new THREE.RingGeometry(c.range + c.r - 0.06, c.range + c.r, 64).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
        r.position.y = 0.04; ghost.add(r);
      }
      scene.add(ghost); ghostId = cardId;
    }
    const [X, Z] = toWorld(x, y); ghost.position.set(X, 0, Z); ghost.visible = true;
    ghost.traverse(o => { if (o.isMesh && o.material.color && o.geometry.type !== 'RingGeometry') o.material.color.set(ok ? '#ffffff' : '#ff8080'); });
  }

  // card art: each character rendered once, facing the camera
  function portraits(ids, px = 320) {
    const out = {};
    const rt = new THREE.WebGLRenderTarget(px, px);
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#ffffff', '#88997a', 2.2));
    const d = new THREE.DirectionalLight('#ffffff', 2); d.position.set(2, 4, 5); sc.add(d);
    const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    const buf = new Uint8Array(px * px * 4);
    for (const id of ids) {
      const ch = makeCharacter(id); ch.actions.idle?.play(); ch.mixer.update(0.5);
      sc.add(ch.root); ch.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(ch.root), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      const dist = Math.max(s.y * 0.62, s.x * 0.8) / Math.tan(13 * Math.PI / 180);
      cam.position.set(c.x + dist * 0.28, c.y + s.y * 0.12 + dist * 0.12, c.z + dist); cam.lookAt(c.x, c.y + s.y * 0.1, c.z);
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, px, px, buf);
      const cv = document.createElement('canvas'); cv.width = cv.height = px;
      const g = cv.getContext('2d'), img = g.createImageData(px, px);
      for (let y = 0; y < px; y++) img.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);
      g.putImageData(img, 0, 0); out[id] = cv;
      sc.remove(ch.root);
    }
    renderer.setRenderTarget(null); rt.dispose();
    return out;
  }

  function reset() {
    for (const v of unitViews.values()) scene.remove(v.g); unitViews.clear();
    for (const m of shotViews.values()) fx.remove(m); shotViews.clear();
    for (const bv of buildingViews.values()) { arena.remove(bv.mesh); arena.remove(bv.flag); } buildingViews.clear();
    showGhost(null);
  }

  return { buildWorld: () => { const g = new THREE.Group(); buildGround(g); arena.add(mergeStatic(g)); }, renderer, scene, camera, sync, onEvents, render, resize, project, pick, showGhost, portraits, reset, unitViews, buildingViews };
}

// Hex ground, river, bridges and the woods around the arena.
function buildGround(group) {
  const R = 1.732, rows = 12, colsHalf = 8;
  const inArena = (X, Z) => Math.abs(X) < W / 2 + 0.6 && Math.abs(Z) < H / 2 + 0.6;
  const deco = ['trees_A_large', 'trees_B_large', 'trees_A_medium', 'trees_B_medium', 'hills_A_trees', 'hills_B_trees', 'hills_C_trees',
    'mountain_A_grass_trees', 'mountain_B_grass_trees', 'mountain_C_grass_trees', 'rock_single_A', 'trees_A_small', 'trees_B_small'];
  for (let r = -rows; r <= rows; r++) {
    for (let c = -colsHalf; c <= colsHalf; c++) {
      const X = c * 2 + (Math.abs(r) % 2 ? 1 : 0), Z = r * R;
      const water = r === 0;
      const t = worldPiece(water ? 'hex_water' : 'hex_grass');
      t.position.set(X, water ? -0.08 : 0, Z);
      group.add(t);
      if (water) {
        if (inArena(X, Z) && rand() < 0.25 && Math.abs(X - (BRIDGES[0] - W / 2)) > 2 && Math.abs(X - (BRIDGES[1] - W / 2)) > 2) {
          const lily = worldPiece(rand() < 0.5 ? 'waterlily_A' : 'waterplant_B'); lily.position.set(X + (rand() - 0.5), 0, Z + (rand() - 0.5) * 0.6);
          lily.rotation.y = rand() * 6; group.add(lily);
        }
        continue;
      }
      if (inArena(X, Z)) continue;
      // outside the arena: woods, hills and mountains, taller further out
      const edge = Math.max(Math.abs(X) - W / 2, Math.abs(Z) - H / 2);
      if (rand() < 0.2 && edge < 3) continue;
      const pool = edge > 5 ? deco.slice(4, 10) : edge > 2.5 ? deco.slice(0, 7) : [...deco.slice(0, 4), ...deco.slice(10)];
      const d = worldPiece(pool[Math.floor(rand() * pool.length)]);
      d.position.set(X, 0, Z); d.rotation.y = Math.floor(rand() * 6) * Math.PI / 3;
      group.add(d);
    }
  }
  for (const bx of BRIDGES) {
    const inner = worldPiece('building_bridge_A'); inner.rotation.y = -Math.PI / 6;
    const b = new THREE.Group(); b.add(inner); b.scale.set(1.9, 1, 1.45); b.position.set(bx - W / 2, 0.02, 0); group.add(b);
  }
  // a few props near each back line
  const props = [['barrel', -7.5, 14.5], ['haybale', 7.2, 14.8], ['crate_A_small', -6.6, 15.1], ['barrel', 7.5, -14.5], ['haybale', -7.2, -14.8], ['crate_A_small', 6.6, -15.1]];
  for (const [n, X, Z] of props) { const p = worldPiece(n); p.position.set(X, 0, Z); p.scale.setScalar(1.1); p.rotation.y = rand() * 6; group.add(p); }
  for (let i = 0; i < 5; i++) {
    const cl = worldPiece(i % 2 ? 'cloud_big' : 'cloud_small');
    cl.position.set(-24 + i * 12, 9 + rand() * 3, -32 - rand() * 8); cl.scale.setScalar(3 + rand() * 2);
    cl.traverse(o => { if (o.isMesh) o.castShadow = false; });
    group.add(cl);
  }
}

// The scenery never moves: bake it into one mesh per material and shadow role, so phones draw a handful of calls.
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse(o => {
    if (!o.isMesh) return;
    const key = o.material.uuid + (o.castShadow ? 'c' : 'n');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    buckets.get(key).geos.push(g);
  });
  const out = new THREE.Group();
  for (const b of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(b.geos, false), b.mat);
    m.castShadow = b.cast; m.receiveShadow = true; m.matrixAutoUpdate = false;
    out.add(m);
  }
  return out;
}
