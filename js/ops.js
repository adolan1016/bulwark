'use strict';
// ---------- New operations, snow country, two-stage Heralds, sworn enemies and signature moves ----------
Object.assign(MISSION_TYPES, {
  uplink: { name: 'Uplink', obj: 'Hold a soldier beside each of the three terminals for one Choir turn', brief: 'Three coalition terminals are still warm. Get all of them talking at once and we own the airwaves here.' },
  holdout: { name: 'Signal Fire', obj: 'Hold the beacon for five rounds with no Choir inside the ring', brief: 'The beacon calls every survivor for miles, and every Choir unit too. Keep it lit.' },
  intercept: { name: 'Intercept', obj: 'Stop at least two of the three Carriers before they get away', brief: 'The Choir is moving harvested minds out on foot. The Carriers do not fight. They just never stop walking.' },
});
const NEW_OPS = ['uplink', 'holdout', 'intercept'];
BIOMES.snow = { base: 'snow', inside: 'wood', wall: '#8a949c', buildings: [2, 3], bsize: [4, 7], dens: 30, clusters: { tree: 5, rock: 3, stone: 2, log: 1, crate: 1, sandbag: 1 } };
FLOORS.snow = ['#a9b7c2', '#b1bfca', '#a1afba']; BIOME_NAMES.snow = 'Snowfield'; BIOME_WEATHER.snow = ['fog']; WEATHER.fog.name = 'Fog';
BIOME_LIGHT.snow = ['rgba(225,240,255,0.10)', 'rgba(10,20,40,0.2)'];
ENV3.snow = { sunC: [0.98, 0.9, 0.82], sky: [0.36, 0.44, 0.58], gnd: [0.2, 0.22, 0.3], top: [0.16, 0.3, 0.48], bot: [0.62, 0.7, 0.78], sat: 1.02, wall: '#8a6a56', trim: '#4e5a66', wm: 2, lift: [0.004, 0.008, 0.02], gain: [0.98, 1, 1.05] };
REGIONS.find(r => r.id === 'ural').biome = 'snow';
{
  const fi = FLOOR3.indexOf.bind(FLOOR3); FLOOR3.indexOf = f => fi(f === 'snow' ? 'sand' : f); const SNOW = [0.5, 0.58, 0.68], S2 = [0.41, 0.49, 0.61]; let c1 = null, c2 = null;
  const en = L3.env; L3.env = function () { const E = en.call(this); if (!B || B.mission.biome !== 'snow') return E; if (!c1) { c1 = FCOL3.slice(); c2 = FPAT3.slice(); for (let i = 0; i < 3; i++) { c1[6 + i] = SNOW[i]; c2[6 + i] = S2[i]; c1[i] = SNOW[i]; c2[i] = S2[i]; } } return { ...E, fl: c1, fp: c2 }; };
  const tr = O3.tree; O3.tree = function (t, x, y, w) { if (w.bio !== 'snow') return tr.call(this, t, x, y, w); const h = hash2(x, y, 11), h2 = hash2(x, y, 12), c = [C3('#2c6652'), C3('#35705a'), C3('#285a4c')][(t.v || 0) % 3], sn = C3('#eef4fb'); K.push().ry(h * 6).s(0.94 + h2 * 0.24); K.p(PRIM.CYL, 0, 0.2, 0, 0.07, 0.2, 0.07, C3('#5a4230'), { mat: 4 }); for (let i = 0; i < 4; i++) K.p(PRIM.CONE, 0, 0.5 + i * 0.29, 0, 0.47 - i * 0.1, 0.27, 0.47 - i * 0.1, c, { mat: 10, w: 0.008 * (i + 1), ry: i }).p(PRIM.CONE, 0, 0.6 + i * 0.29, 0, 0.32 - i * 0.075, 0.19, 0.32 - i * 0.075, sn, { mat: 10, w: 0.008 * (i + 1), ry: i }); K.pop(); };
  const dr = L3.newBattle; void dr;
}

const Ops = {
  is() { return !!B && NEW_OPS.includes(B.mission.type); },
  near(tx, ty, ok) { let b = null, bd = 1e9; for (let y = 2; y < B.H - 2; y++) for (let x = 2; x < B.W - 2; x++) { const d = dist(x, y, tx, ty); if (d < bd && ok(x, y)) { bd = d; b = [x, y]; } } return b; },
  open(x, y, r = 1) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!inb(x + i, y + j)) return false; else { const t = tile(x + i, y + j); if (t.o || t.e || t.bridge || unitAt(x + i, y + j)) return false; } return true; },
  put(x, y, o) { const t = tile(x, y); t.o = o; t.hp = OBJ[o].hp; t.v = 0; },
  setup() {
    const T = B.mission.type, W = B.W, H = B.H, f = (B.ctx.fl || 1);
    if (T === 'uplink') { B.ups = []; for (const [a, b] of [[0.26, 0.74], [0.74, 0.26], [0.3, 0.3]]) { const p = this.near(W * a + ri(-2, 2), H * b + ri(-2, 2), (x, y) => this.open(x, y) && !B.ups.some(u => dist(u.x, u.y, x, y) < 8)) || this.near(W * a, H * b, (x, y) => !tile(x, y).o && !unitAt(x, y)); this.put(p[0], p[1], 'console'); B.ups.push({ x: p[0], y: p[1], done: false }); } }
    if (T === 'holdout') { const p = this.near(W * 0.44, H * 0.44, (x, y) => this.open(x, y, 2)) || this.near(W * 0.44, H * 0.44, (x, y) => this.open(x, y)); B.zone = { x: p[0], y: p[1], r: 2, need: 5, got: 0, last: 18 }; this.put(p[0], p[1], 'console'); for (const [i, j] of [[-2, -1], [-1, -2], [-2, 1], [1, -2], [2, -1], [-1, 2]]) { const t = inb(p[0] + i, p[1] + j) && tile(p[0] + i, p[1] + j); if (t && !t.o && !unitAt(p[0] + i, p[1] + j)) this.put(p[0] + i, p[1] + j, 'sandbag'); } }
    if (T === 'intercept') {
      const ex = this.near(4, H - 5, (x, y) => this.open(x, y)) || [3, H - 4]; B.exit = { x: ex[0], y: ex[1] }; B.esc = 0; B.stopped = 0;
      const F = this.flow(); const pod = { id: uid(), ids: [], active: true };
      for (let i = 0; i < 3; i++) { const p = this.near(W * (0.5 + i * 0.13), 4 + i * 3, (x, y) => !tile(x, y).o && !unitAt(x, y) && F[y * W + x] < 9000 && dist(x, y, B.spawn.x, B.spawn.y) > 13); if (!p) continue; const e = enemyUnit('thrall', { ...B.ctx, eliteChance: 0, bmods: (B.ctx.bmods || []).filter(k => k !== 'elites') }); Object.assign(e, { name: 'Carrier', short: 'Carrier', courier: true, hp: 7 + Math.floor(f * 1.1), mob: 5, armor: f >= 5 ? 1 : 0, weapon: null, x: p[0], y: p[1], rx: p[0], ry: p[1], active: true }); e.maxHp = e.hp; B.units.push(e); pod.ids.push(e.id); }
      B.pods.push(pod);
    }
    B.ver++; rebuildLos(); computeVis();
  },
  // walking distance to the way out, ignoring people
  flow() { const W = B.W, N = W * B.H, D = new Float32Array(N).fill(9999), q = [B.exit.y * W + B.exit.x]; D[q[0]] = 0; for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0; for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const n = ny * W + nx, t = B.tiles[n], c = B.tiles[i]; if (t.o || D[n] < 9000 || (t.e !== c.e && !t.stair && !c.stair)) continue; D[n] = D[i] + 1; q.push(n); } } return D; },
  async walk(e) {
    if (B.round < 2) return; if (B.visU.has(e.id) && Settings.followCam) { R.focus(e.x, e.y); await wait(200); } const F = this.flow(), R0 = reach(e, e.mob + 1), W = B.W; let bi = -1, bd = F[e.y * W + e.x]; for (let i = 0; i < F.length; i++) if (R0.cost[i] <= e.mob + 1 && F[i] < bd && canStandR(R0, i % W, (i / W) | 0)) { bd = F[i]; bi = i; }
    if (bi >= 0) await moveUnit(e, buildPath(R0, bi)); if (!e.alive || B.over) return; if (dist(e.x, e.y, B.exit.x, B.exit.y) <= 1.6) { e.gone = true; B.esc++; bLog('A Carrier slips away into the static.', 'bad'); UI.banner('CARRIER ESCAPED', `${B.esc} of 3 got away`, 'choir', 1300); await wait(700); } computeVis();
  },
  async wave(n, txt) {
    const c = players()[0] || B.spawn; let s = null; for (let k = 0; k < 400 && !s; k++) { const e = ri(0, 3), x = e === 0 ? ri(1, 3) : e === 1 ? B.W - ri(2, 4) : ri(1, B.W - 2), y = e === 2 ? ri(1, 3) : e === 3 ? B.H - ri(2, 4) : ri(1, B.H - 2); if (freeTile(x, y) && !B.vis[I(x, y)] && dist(x, y, c.x, c.y) >= 11) s = [x, y]; } if (!s) return;
    const pod = { id: uid(), ids: [], active: true }; for (const k of podKinds(B.ctx.fl || 1, n)) { const p = placeNear(s[0], s[1], 3); if (!p) continue; const e = enemyUnit(k, B.ctx); e.x = e.rx = p[0]; e.y = e.ry = p[1]; e.active = true; B.units.push(e); pod.ids.push(e.id); } B.pods.push(pod); B.contact = true; bLog(txt, 'bad'); SFX.play('pulse'); UI.banner('THEY HEARD THAT', txt, 'choir', 1300); computeVis(); await wait(700);
  },
  async round() {
    const S = players().filter(u => u.kind === 'soldier');
    if (B.ups) { for (const u of B.ups) if (!u.done && B.round > 1 && S.some(s => dist(s.x, s.y, u.x, u.y) < 1.6)) { u.done = true; const n = B.ups.filter(q => q.done).length; SFX.play('win'); R.ring(u.x, u.y, '#5fd38a', 2); UI.banner('TERMINAL ONLINE', `${n} of 3`, 'good', 1300); bLog(`Terminal online: ${n} of 3.`, 'good'); await wait(600); if (n < 3) await this.wave(2, 'The broadcast draws a hunting party.'); } }
    if (B.zone) { const z = B.zone, foe = enemies().some(e => dist(e.x, e.y, z.x, z.y) <= z.r + 0.9), us = S.some(s => dist(s.x, s.y, z.x, z.y) <= z.r + 0.9); if (B.round > 1 && us) { if (!foe) { z.got++; SFX.play('scan'); R.ring(z.x, z.y, '#5fd38a', 2.5); bLog(`Beacon held: ${z.got} of ${z.need}.`, 'good'); floatText({ x: z.x, y: z.y }, `HELD ${z.got}/${z.need}`, '#5fd38a'); } else floatText({ x: z.x, y: z.y }, 'CONTESTED', '#ffcc4d'); if (z.got < z.need && (z.w = (z.w || 0) + 1) % 2 === 1) await this.wave(z.got >= 3 ? 3 : 2, 'More of them are climbing toward the light.'); } if (z.got < z.need && B.round > z.last) return endBattle(false, 'The beacon burned out before help could find it.'); }
    checkMission();
  },
  check() {
    const T = B.mission.type; if (T === 'uplink' && B.ups && B.ups.every(u => u.done)) return endBattle(true, 'All three terminals are online.'); if (T === 'holdout' && B.zone && B.zone.got >= B.zone.need) return endBattle(true, 'The beacon held. They are coming home.');
    if (T === 'intercept' && B.exit) { const live = B.units.filter(u => u.courier && u.alive && !u.gone).length; if (B.esc >= 2) return endBattle(false, 'Too many Carriers got away.'); if (!live) return endBattle(true, B.esc ? 'Two Carriers stopped. One got away.' : 'Not one Carrier got through.'); }
  },
  lines() {
    if (B.ups) return [{ t: `Terminals online (${B.ups.filter(u => u.done).length}/3)`, done: false }, { t: 'End your turn beside one and hold it through the Choir turn', done: false, dim: true }];
    if (B.zone) return [{ t: `Beacon held (${B.zone.got}/${B.zone.need} rounds)`, done: false }, { t: `Keep a soldier in the ring and the Choir out · burns out after round ${B.zone.last}`, done: false, dim: true }];
    if (B.exit) return [{ t: `Carriers stopped (${B.units.filter(u => u.courier && !u.alive).length}/2 needed)`, done: false }, { t: `Escaped: ${B.esc} of 3 · they start walking in round 2`, done: false, dim: true }]; return [];
  },
};
// tinted ground shared by every look
function goalCells() { const o = []; if (!B) return o; const sq = (x, y, r, c) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inb(x + i, y + j) && Math.hypot(i, j) <= r + 0.9) o.push([x + i, y + j, c]); }; if (B.ups) for (const u of B.ups) sq(u.x, u.y, 1, u.done ? '#5fd38a' : '#ffcc4d'); if (B.zone) sq(B.zone.x, B.zone.y, B.zone.r, '#ffcc4d'); if (B.exit) sq(B.exit.x, B.exit.y, 1, '#ff4d5e'); return o; }
function goalMarks() {
  if (!B || B.over) return []; const o = []; if (B.ups) B.ups.forEach((u, i) => { if (!u.done) o.push([u.x, u.y, 'Terminal ' + 'ABC'[i], '#ffcc4d']); }); if (B.zone) o.push([B.zone.x, B.zone.y, 'Beacon', '#ffcc4d']); if (B.exit) { o.push([B.exit.x, B.exit.y, 'Their way out', '#ff6a6a']); for (const u of B.units) if (u.courier && u.alive && !u.gone) o.push([u.rx, u.ry, 'Carrier', '#e08cff']); }
  if (B.cache && !B.cache.taken) o.push([B.cache.x, B.cache.y, 'Cache', '#ffcc4d']); if (B.relay && B.relay.alive) o.push([B.relay.x, B.relay.y, 'Relay', '#c88cff']); if (B.vip && B.vip.alive && B.vip.captive) o.push([B.vip.x, B.vip.y, B.vip.short || 'Contact', '#ffcc4d']); if (B.evac && ((B.cache && B.cache.taken) || (B.vip && !B.vip.captive && !B.vip.gone) || B.truck || (B.relayDead && B.mission.type === 'sabotage'))) o.push([B.evac.x, B.evac.y, 'Evac', '#5fd38a']); return o.slice(0, 5);
}
const Goals = { step() { const h = $('#tGoals'); if (!h) return; const L = B && Game.cur === 'tac' && B.turn === 'p' && !B.busy && UI.mode !== 'target' && !L3.shot ? goalMarks() : []; while (h.children.length < L.length) h.append(document.createElement('div')); while (h.children.length > L.length) h.lastChild.remove(); const m = R.w < 700; L.forEach((g, i) => { const el = h.children[i]; let [x, y] = R.toScreen(g[0], g[1], 26); if (x < -9000) { x = R.w / 2; y = R.h; } let X = clamp(x, m ? 44 : 250, R.w - (m ? 44 : 90)), Y = clamp(y, m ? 170 : 96, R.h - (m ? 250 : 190)); if (!m && Y < 130) X = Math.max(X, 500); const off = Math.hypot(X - x, Y - y) > 6, s = B.sel || players()[0], d = s ? Math.round(dist(s.x, s.y, g[0], g[1])) : 0; const k = g[2] + d + off; if (el._k !== k) { el._k = k; el.className = off ? 'edge' : ''; el.style.setProperty('--gc', g[3]); el.innerHTML = `<i></i><b>${esc(g[2])}</b><span>${d} tiles</span>`; } el.style.transform = `translate(${Math.round(X)}px, ${Math.round(Y)}px) translate(-50%, -100%)`; }); } };

// ----- hooks -----
{
  const sb = startBattle, sp = startPlayerTurn, cm = checkMission, ol = objectiveLines, at = aiTurn, ad = applyDamage, kl = kill, hi = hitInfo, sh = shoot, ex = explode, st = Bark.step, pr = Ping.read;
  startBattle = function (m, r, ctx) {
    const v = sb(m, r, ctx); if (!B) return v; if (Ops.is() && !m.custom) ctx.seed ? withSeed(ctx.seed ^ 0x5f5f, () => Ops.setup()) : Ops.setup();
    if (!B.pvp && !m.training) { const S = B.units.filter(u => u.kind === 'soldier'); if (S.some(u => u.per === 'devout')) B.resolve = (B.resolve || 0) + 1; if (S.some(u => u.sig === 'static')) { B.resolve = (B.resolve || 0) + 2; for (const u of S) u.will += 10; } }
    if (m.nem && C && Array.isArray(C.nem)) { const N = C.nem.find(n => n.id === m.nem), pd = B.pods.filter(p => !p.active && p.ids.length).pop() || B.pods[B.pods.length - 1]; const a = N && pd && byId(pd.ids[0]); if (a) { const p = placeNear(a.x, a.y, 3); if (p) { const e = enemyUnit(N.kind, { ...B.ctx, eliteChance: 0 }); makeElite(e, ELITE[N.trait] ? N.trait : 'armored'); e.name = N.name; e.short = N.name; e.nem = N.id; e.hp = e.maxHp = Math.round(e.maxHp * 1.35) + 3 + N.lv * 3; e.aim += 5 + N.lv * 3; e.x = e.rx = p[0]; e.y = e.ry = p[1]; e.active = pd.active; B.units.push(e); pd.ids.push(e.id); computeVis(); } } }
    return v;
  };
  startPlayerTurn = async function () { const r = await sp(); if (!B || B.over) return r; for (const u of B.units) if (u.sigAP && u.alive) { u.sigAP = false; u.ap++; floatText(u, 'NOT TODAY', '#ff9a5c'); } if (Ops.is() && !B.mission.custom) { const b = B; b.busy = true; try { await Ops.round(); } finally { b.busy = false; } if (B && !B.over) { UI.refresh(); saveBattle(); } } return r; };
  checkMission = function () { if (!B || B.over) return; cm(); if (B && !B.over && Ops.is()) return Ops.check(); };
  objectiveLines = function () { const L = ol(); return Ops.is() ? Ops.lines().concat(L) : L; };
  aiTurn = async function (e) { return e.courier ? Ops.walk(e) : at(e); };
  Ping.read = function () { return goalMarks().length ? null : pr.call(this); }; Bark.step = function () { st.call(this); Goals.step(); };
  hitInfo = function (a, t, o) { const r = hi(a, t, o); if (a && a.sig === 'wren' && !a.sigU && r && !(o && o.reaction)) { r.hit = Math.min(100, r.hit + 30); r.crit = Math.min(100, r.crit + 25); if (r.P) r.P.push(['One Breath', 30]); } return r; };
  shoot = async function (a, t, o) { const r = await sh(a, t, o); if (a && a.sig === 'wren') a.sigU = true; return r; };
  explode = async function (x, y, r, dmg, src, o) { if (src && src.sig === 'granite' && Array.isArray(dmg)) dmg = [dmg[0] + 2, dmg[1] + 2]; return ex(x, y, r, dmg, src, o); };
  applyDamage = function (u, d, src, o) {
    if (!u.alive) return 0; if (src && src.sig === 'granite' && u.team === 'p') return 0; if (src && src.per === 'bitter' && src.hb && src.hb.includes(u.id)) d++; const r = ad(u, d, src, o); if (!B || !r) return r;
    if (u.kind === 'soldier' && src && src.team === 'e') { u.hb = u.hb || []; if (!u.hb.includes(src.id)) u.hb.push(src.id); }
    if (u.sig === 'torch' && u.alive && !u.sigU && u.hp <= u.maxHp / 2) { u.sigU = true; u.sigAP = true; u.shield = (u.shield || 0) + 4; floatText(u, 'NOT TODAY', '#ff9a5c'); R.ring(u.x, u.y, '#ff6a3d', 1.6); }
    if (u.herald && u.alive && !u.ph2 && u.hp <= u.maxHp / 2 && !B.pvp) { u.ph2 = true; u.shield = (u.shield || 0) + 4; u.aim += 5; R.ring(u.x, u.y, '#ff7ae2', 3); R.flash('#b45cff', 0.18); SFX.play('vBig', { x: u.x, y: u.y }); UI.banner('THE SECOND VERSE', `${u.name} calls its choir`, 'choir', 1600); const f = B.ctx.fl || 1; for (const k of podKinds(f, f >= 6 ? 3 : 2)) { const p = placeNear(u.x, u.y, 4); if (!p) continue; const e = enemyUnit(k, B.ctx); e.x = e.rx = p[0]; e.y = e.ry = p[1]; e.active = true; e.skipTurn = true; B.units.push(e); if (B.pods[0]) (podOf(u) || B.pods[0]).ids.push(e.id); } B.ver++; computeVis(); }
    return r;
  };
  kill = function (u, src) {
    if (B && u.kind === 'soldier' && !B.pvp && !B.patchU) { const p = B.units.find(q => q.sig === 'patch' && q !== u && q.alive && !q.gone && dist(q.x, q.y, u.x, u.y) <= 8); if (p) { B.patchU = true; u.hp = 1; u.alive = true; floatText(u, 'NO ONE LEFT', '#5fd38a'); bLog(`${p.name} reaches ${u.name} in time.`, 'good'); R.ring(u.x, u.y, '#5fd38a', 1.6); SFX.play('heal'); return; } }
    const was = u.alive; kl(u, src); if (!was || !B || B.pvp) return;
    if (u.kind === 'soldier' && src && src.team === 'e' && !src.structure && !src.courier) { B.slay = B.slay || []; B.slay.push({ by: src.id, nem: src.nem || null, kind: src.kind, who: u.short, sid: u.sid }); if (src.alive) floatText(src, 'REMEMBERS THIS', '#ff7ae2'); }
    if (u.nem) { B.nemDead = u.nem; B.nemBy = src && src.sid; UI.banner('SCORE SETTLED', `${u.name} is dead`, 'good', 1800); SFX.play('rankup'); }
  };
}
