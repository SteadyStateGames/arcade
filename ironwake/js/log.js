'use strict';
/* Match log: records every game with a human player (local, skirmish, campaign, online host) for bot training.
   Kept in localStorage (last MATCHLOG_KEEP games); Options → Export match logs saves them as JSON.
   Analyse with: node tools/log_report.mjs <export.json> */
const MATCHLOG_KEY = 'ironwake_logs', MATCHLOG_KEEP = 25, MATCHLOG_SNAP = 10;
const MatchLog = {
  cur: null,
  all() { try { return JSON.parse(localStorage.getItem(MATCHLOG_KEY) || '[]'); } catch (e) { return []; } },
  store(list) {
    for (let n = list.length; n > 0; n--) {
      try { localStorage.setItem(MATCHLOG_KEY, JSON.stringify(list.slice(-n))); return; } catch (e) { /* over quota: drop the oldest */ }
    }
  },
  download() {
    const blob = new Blob([JSON.stringify({ game: 'ironwake', exported: new Date().toISOString(), logs: this.all() })], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ironwake-match-logs.json'; document.body.appendChild(a); a.click(); a.remove();
  },
  key(d) { return d.name + '#' + AI.metaKey(d); },
  sideInfo(s) {
    const p = s.ai ? s.ai.p : null;
    return { name: s.name, human: !!s.human, diff: p ? p.diff : null, style: s.ai ? Object.keys(s.ai.st).filter(k => s.ai.st[k] !== AI.STYLE_BASE[k]).reduce((o, k) => (o[k] = s.ai.st[k], o), {}) : null, mods: { hp: s.hpMod, dmg: s.dmgMod, inc: s.incomeMul } };
  },
  force: false,   // tools: also log bot-only games (arena inspection)
  begin(G) {
    this.cur = null;
    if (!G || G.cfg.demo || Game.isGuest() || !(this.force || G.sides.some(s => s.human))) return;
    this.cur = { v: 1, date: new Date().toISOString(), mode: G.cfg.mode, mission: G.cfg.missionId || G.cfg.title || null, rules: G.cfg.rules || 'full', lanes: G.lanes, fog: G.cfg.fog !== false, online: !!Game.net,
      sides: G.sides.map(s => this.sideInfo(s)), designs: {}, orders: [], refits: [], builds: [], research: [], volleys: [], deaths: [], snaps: [], result: null };
    this.nextSnap = 0;
  },
  design(side, d) {
    const k = this.key(d), L = this.cur.designs;
    if (!L[k]) { const st = designStats(d); L[k] = { name: d.name, d: sanitizeDesign(d), cost: st.cost, sides: [0, 0], built: [0, 0], lost: [0, 0], dmg: [{ ship: 0, bldg: 0, hq: 0 }, { ship: 0, bldg: 0, hq: 0 }], taken: [0, 0], plunder: [0, 0] }; }
    return k;
  },
  snap(G) {
    const t = Math.round(G.time);
    this.cur.snaps.push({ t, s: G.sides.map(s => {
      const army = { sea: 0, sub: 0, air: 0 }; let n = 0;
      for (const u of G.ships) if (!u.dead && u.side === s.i && !u.boss) { army[u.domain] = (army[u.domain] || 0) + u.cost; n++; }
      return { sup: Math.round(s.supply), inc: +Game.income(s).toFixed(1), base: s.baseLvl, hq: Math.round(s.hq.hp), fwd: Game.forward(s) ? 1 : 0, units: n, army,
        b: s.buildings.filter(b => b.kind !== 'hq').map(b => b.kind + b.lvl + (b.build > 0 ? '*' : '')).sort().join(' '), res: Object.keys(s.research.done).length };
    }) });
  },
  end(G) {
    const L = this.cur; if (!L) return;
    this.snap(G);
    L.result = { winner: G.result ? G.result.winner : null, how: G.result ? G.result.how : null, t: Math.round(G.time), stats: G.sides.map(s => s.stats), hq: G.sides.map(s => +(Math.max(0, s.hq.hp) / s.hq.maxhp).toFixed(3)) };
    const list = this.all(); list.push(L); this.store(list.slice(-MATCHLOG_KEEP));
    this.cur = null;
  },
};
// hooks: wrap the game's own actions (no game logic changes)
(() => {
  const wrap = (name, fn) => { const orig = Game[name]; Game[name] = function (...a) { return fn.call(this, orig, a); }; };
  const T = () => Math.round(Game.G.time * 10) / 10;
  wrap('start', function (orig, a) { const r = orig.apply(this, a); try { MatchLog.begin(this.G); } catch (e) { MatchLog.cur = null; } return r; });
  wrap('update', function (orig, a) {
    const r = orig.apply(this, a), G = this.G, L = MatchLog.cur;
    if (L && G) { if (G.time >= MatchLog.nextSnap) { MatchLog.nextSnap = G.time + MATCHLOG_SNAP; MatchLog.snap(G); } if (G.over) MatchLog.end(G); }
    return r;
  });
  wrap('spawnShip', function (orig, a) {
    const s = orig.apply(this, a), L = MatchLog.cur, [side, d, lane, boss] = a;
    if (L && s && !boss) { const k = MatchLog.design(side.i, d); s.logK = k; s.logT = this.G.time; L.designs[k].built[side.i]++; L.designs[k].sides[side.i] = 1; L.orders.push([T(), side.i, k, lane]); }
    return s;
  });
  wrap('killShip', function (orig, a) {
    const [s, srcSide] = a, L = MatchLog.cur;
    if (L && s && s.logK && !s.dead) {
      const span = W - 2 * COAST, prog = s.side === 0 ? (s.x - COAST) / span : (W - COAST - s.x) / span;
      L.designs[s.logK].lost[s.side]++; L.deaths.push([T(), s.side, s.logK, Math.round(this.G.time - s.logT), +prog.toFixed(2)]);
    }
    return orig.apply(this, a);
  });
  // damage dealt per design (ships, buildings, bunker) and taken
  let curP = null;
  wrap('impactInner', function (orig, a) { curP = a[0]; try { return orig.apply(this, a); } finally { curP = null; } });
  wrap('damage', function (orig, a) {
    const L = MatchLog.cur; if (!L) return orig.apply(this, a);
    const e = a[0], at = a[3];
    const tgt = e.isB ? this.G.sides[e.side].hq : e;   // shore buildings can't fall: every hit on the shore comes off the bunker
    const h0 = tgt.hp, r = orig.apply(this, a), dealt = Math.max(0, h0 - Math.max(0, tgt.hp));
    if (dealt > 0) {
      const p = at || curP, src = p && p.src;
      if (src && src.logK && L.designs[src.logK]) { const D = L.designs[src.logK].dmg[src.side]; if (!e.isB) D.ship += dealt; else { D.hq += dealt; if (e.kind !== 'hq') D.bldg += dealt; } }
      if (!e.isB && e.logK && L.designs[e.logK]) L.designs[e.logK].taken[e.side] += dealt;
    }
    return r;
  });
  wrap('refitSlot', function (orig, a) { const r = orig.apply(this, a), L = MatchLog.cur; if (L && r) { const [side, arg] = a; L.refits.push([T(), side.i, arg.slot | 0, MatchLog.design(side.i, sanitizeDesign(arg.design))]); } return r; });
  for (const n of ['tryBuild', 'tryUpgrade', 'trySell']) wrap(n, function (orig, a) {
    const [side, pi, kind] = a, b0 = side.pads[pi] && side.pads[pi].b, k0 = b0 ? b0.kind : null, l0 = b0 ? b0.lvl : 0;
    const r = orig.apply(this, a), L = MatchLog.cur;
    if (L && r) { const b = side.pads[pi] && side.pads[pi].b; L.builds.push([T(), side.i, n === 'tryBuild' ? 'build' : n === 'tryUpgrade' ? 'up' : 'sell', b ? b.kind : k0 || kind || null, b ? b.lvl : l0, pi]); }
    return r;
  });
  wrap('baseUpgrade', function (orig, a) { const r = orig.apply(this, a), L = MatchLog.cur; if (L && r) L.builds.push([T(), a[0].i, 'bunker', 'hq', a[0].baseLvl + (a[0].baseUpT > 0 ? 1 : 0), null]); return r; });
  wrap('startResearch', function (orig, a) { const r = orig.apply(this, a), L = MatchLog.cur; if (L && r) L.research.push([T(), a[0].i, a[1]]); return r; });
  wrap('fireVolley', function (orig, a) { const r = orig.apply(this, a), L = MatchLog.cur; if (L && r) L.volleys.push([T(), a[0].i, a[1] || null]); return r; });
})();
