'use strict';
// ---------- The live 3D stage behind the barracks, squad select, results and Gauntlet screens ----------
const Stage = {
  B: null, last: 0, t: 0, mode: '', key: '', spin: 0, drag: null, sh: 0, shT: 0, z: 1, labels: null, hero: 0,
  want() { return L3.wanted() && !Settings.battery && Settings.gfx !== 'low' && innerWidth >= 1000 && innerHeight >= 560; },
  // units: ready-made unit records. o: mode 'solo' | 'line', biome, night, cx: where on screen (0..1) the middle of the group sits
  show(scr, units, o = {}) {
    if (!this.want() || !units.length) { this.stop(); return false; }
    const key = [scr, o.mode, o.biome, !!o.night].join('|'); this.o = o; this.shT = (o.cx === undefined ? 0.5 : o.cx) * 2 - 1; const fresh = !this.B || this.key !== key;
    if (fresh) { this.stop(); if (!this.build(scr, o)) return false; this.key = key; this.sh = this.shT; this.t = 0; }
    this.place(units, fresh); return true;
  },
  build(scr, o) {
    const keepB = B, keepC = C, uid0 = _uid, sq = Game.squadPick; const el = $('#scr-' + scr);
    try {
      R.resize(); const bi = o.biome || 'base';
      startBattle({ id: 0, type: 'purge', region: 'gulf', biome: bi, name: 's', diff: 1, fl: 1, size: 26, pods: 1, rewards: {}, night: !!o.night, weather: 'clear' }, Game.skirmishSquad(1, 1), { diff: 'normal', weaponTier: 0, armorTier: 0, fl: 1, bmods: [] });
      const c = 13; B.evac = null; B.order = null; B.sel = null; B.units = []; B.pods = []; B.night = !!o.night; B.vis.fill(1); B.seen.fill(1); B.contact = true;
      const base = bi === 'base'; const P = (x, y, k, v) => { const t = tile(c + x, c + y); if (!t) return; t.o = k; t.hp = OBJ[k].hp; t.v = v === undefined ? Math.abs(x * 3 + y) % 3 : v; };
      for (let y = -9; y <= 12; y++) for (let x = -9; x <= 9; x++) { const t = inb(c + x, c + y) && tile(c + x, c + y); if (!t) continue; const far = Math.max(Math.abs(x), Math.abs(y)); if (!base && !(far <= 5 || (Math.abs(x) < 9 && y > -4))) continue; if (t.o && OBJ[t.o].water) t.f = 'grass'; t.e = 0; t.stair = false; t.bridge = 0; t.o = null; t.rubble = null; t.mark = 0; t.inside = false; if (base) { t.f = far < 5 ? 'metal' : 'concrete'; t.v = Math.abs(x + y) % 3; } }
      if (base) { for (let x = -8; x <= 8; x++) P(x, -6, 'wall'); [[-6, -4, 'container', 1], [-5, -4, 'container', 1], [5, -4, 'container', 2], [6, -4, 'container', 2], [-3, -5, 'console'], [-2, -5, 'console'], [3, -5, 'crate'], [4, -5, 'crate'], [4, -4, 'crate'], [-7, -2, 'barrel'], [-6, -2, 'barrel'], [7, -2, 'crate'], [0, -5, 'console'], [-7, 1, 'crate'], [7, 1, 'barrel']].forEach(a => P(...a)); }
      else [[-4, -3, 'sandbag'], [-3, -3, 'sandbag'], [4, -3, 'crate'], [3, -4, 'lowwall'], [5, -1, 'shard'], [-5, 0, 'crystal']].forEach(a => OBJ[a[2]] && P(...a));
      B.ver++; rebuildLos(); this.B = B; el.insertBefore($('#gl3Wrap'), el.firstChild); L3.menuOn = true; R.fx = []; L3.newBattle(); if (!L3.on) { this.stop(); return false; }
      L3.vis.fill(1); el.classList.add('stage3d'); this.scr = scr; const tc = $('#tipCard'); if (tc) tc.classList.add('hidden'); return true;
    } catch (e) { console.warn(e); this.stop(); return false; } finally { B = keepB; C = keepC; _uid = Math.max(uid0, 1000); Game.squadPick = sq; }
  },
  SPOTS: { 1: [[0, 0]], 2: [[-0.75, 0], [0.75, 0]], 3: [[0, 0.35], [-1.35, -0.2], [1.35, -0.2]], 4: [[-0.7, 0.35], [0.7, 0.35], [-2, -0.35], [2, -0.35]], 5: [[0, 0.5], [-1.3, 0.1], [1.3, 0.1], [-2.55, -0.5], [2.55, -0.5]], 6: [[-0.68, 0.5], [0.68, 0.5], [-2, 0], [2, 0], [-3.25, -0.6], [3.25, -0.6]] },
  place(units, fresh) {
    const sp = this.SPOTS[Math.min(6, units.length)], old = new Map(this.B.units.map(u => [u.sid, u])); this.B.units = units.slice(0, 6).map((u, i) => {
      const o = old.get(u.sid), n = { ...u, id: 700 + (u.sid === undefined ? i : u.sid % 200), alive: true, gone: false, moving: false, st: {}, x: 13 + Math.round(sp[i][0]), y: 13 + Math.round(sp[i][1]), tx: 13 + sp[i][0], ty: 13 + sp[i][1], hitT: 0, kbT: 0 };
      n.rx = o ? o.rx : n.tx; n.ry = o ? o.ry : n.ty; n.inT = o && !fresh ? o.inT : performance.now() + (fresh ? i * 70 : 0); return n;
    });
    const b = B; B = this.B; try { for (const u of this.B.units) { const s = L3.state(u); if (!old.has(u.sid)) { s.hd = s.hdT = 0.35; } } } finally { B = b; }
    if (this.o.mode === 'solo') this.spin = 0;
  },
  stop() {
    if (!this.B) return; this.B = null; this.key = ''; L3.menuOn = false; L3.vis = null; L3.on = false; L3.shot = null; L3.act = 0; R.fx = []; const el = $('#scr-' + this.scr); if (el) el.classList.remove('stage3d');
    const w = $('#gl3Wrap'); $('#scr-tac').insertBefore(w, $('#cv')); w.classList.add('hidden');
  },
  fire(u) { if (!this.B || !u) return; const s = L3.an.get(u.id); if (s) s.aimT = L3.time + 1.4; },
  frame(now) {
    if (!this.B) return; if (!this.want()) { this.stop(); return; } if (document.hidden || now - this.last < 30) return; const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.t += dt; const m = B; B = this.B;
    try {
      R.t = now / 1000; const solo = this.o.mode === 'solo', n = this.B.units.length, wide = R.w / R.h; this.sh = lerp(this.sh, this.shT, 1 - Math.exp(-dt * 6));
      const D = solo ? 4.5 : (3.9 + n * 0.72) * Math.max(1, 1.55 / wide) * (this.o.dist || 1), sway = Settings.reduceMotion ? 0 : Math.sin(this.t * 0.32) * 0.07; const a = sway + (solo ? 0.12 : 0), k = Settings.reduceMotion ? 1 : 1 - Math.pow(1 - Math.min(1, this.t / 1.1), 3); const h = solo ? 1.15 : 1.5; const lift = this.o.up || 0;
      L3.menuCam = { eye: [13 + Math.sin(a) * D * (1.25 - 0.25 * k), h + (1 - k) * 0.7, 13 + Math.cos(a) * D * (1.25 - 0.25 * k)], at: [13, (solo ? 0.7 : 0.66) - lift, 13], sh: this.sh };
      for (const u of this.B.units) { const s = L3.state(u); u.rx = lerp(u.rx, u.tx, 1 - Math.exp(-dt * 9)); u.ry = lerp(u.ry, u.ty, 1 - Math.exp(-dt * 9)); s.hdT = solo ? this.spin + 0.28 : (u.tx - 13) * 0.07 + Math.sin(this.t * 0.4 + u.id) * 0.05; }
      L3.step(now); if (!L3.eng) { this.stop(); return; } this.tags();
    } finally { B = m; }
  },
  // name plates that follow the soldiers
  tags() { if (!this.o.tag || !L3.cam) return; const h = $(this.o.tag); if (!h) return; const r = h.getBoundingClientRect(); for (const u of this.B.units) { const el = h.querySelector(`[data-tag="${u.sid}"]`); if (!el) continue; const low = this.o.low, [x, y] = L3.screen(u.rx, low ? 0 : unitH(u) * PXU + 0.3, u.ry + (low ? 0.35 : 0)); el.style.transform = `translate(${Math.round(x - r.left)}px, ${Math.round(y - r.top)}px) translate(-50%, ${low ? 0 : -100}%)`; el.style.opacity = 1; } },
  // a campaign soldier as a unit wearing today's kit
  unit(s) { const b = B; B = null; try { const u = soldierUnit(s, { armorTier: C.armorTier, weaponTier: C.weaponTier, diff: C.diff }); u.sid = s.id; return u; } finally { B = b; } },
  bindDrag(el) { if (!el) return; el.onpointerdown = e => { if (e.target.closest('button,select,input,a')) return; this.drag = e.clientX; el.setPointerCapture(e.pointerId); }; el.onpointermove = e => { if (this.drag === null) return; this.spin += (e.clientX - this.drag) * 0.012; this.drag = e.clientX; }; el.onpointerup = el.onpointercancel = () => { this.drag = null; }; },
};
{
  const bs = Bark.step, sc = Game.screen; Bark.step = function () { bs.call(this); if (Stage.B) try { Stage.frame(performance.now()); } catch (e) { console.error(e); Stage.stop(); } };
  Game.screen = function (id) { Stage.stop(); if (id !== 'tac') { const tc = $('#tipCard'); if (tc) tc.classList.add('hidden'); } sc.call(this, id); };
  // bunker light: a dark hall with a warm key lamp over the squad and coloured rim lights behind them
  const en = L3.env, un = L3.units; L3.env = function () { const E = en.call(this); if (!Stage.B || Stage.B.mission.biome !== 'base') return E; return { ...E, sunC: [0.66, 0.58, 0.48], sky: [0.1, 0.15, 0.21], gnd: [0.06, 0.07, 0.1], top: [0.004, 0.009, 0.013], bot: [0.012, 0.028, 0.036], cloud: 0, exp: 1.08, lift: [0, 0.004, 0.012] }; };
  L3.units = function (dt) { un.call(this, dt); if (!Stage.B) return; const e = this.eng, n = Stage.B.units.length, w = Math.max(1.4, n * 0.62), b = Stage.B.mission.biome === 'base'; if (b || Stage.B.night) { e.light(13 - w * 0.45, 2.5, 14.6, 6, [0.8, 0.64, 0.46]); e.light(13 + w * 0.45, 2.5, 14.6, 6, [0.74, 0.6, 0.46]); } if (b) { e.light(13 - w - 0.8, 1.5, 11.4, 4.6, [1.9, 0.62, 0.3]); e.light(13 + w + 0.8, 1.5, 11.4, 4.6, [0.3, 1.1, 1.6]); } };
  const ch = L3.settingChanged; L3.settingChanged = function () { Stage.stop(); return ch.call(this); };
}
