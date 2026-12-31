'use strict';
// ---------- Isometric battlefield renderer ----------
const HW = 32, HH = 16;
const EH = 16; // pixel height of one level of raised ground
function elevPx(x, y) { if (!B || !B.tiles) return 0; const xi = Math.round(x), yi = Math.round(y); if (xi < 0 || yi < 0 || xi >= B.W || yi >= B.H) return 0; return B.tiles[yi * B.W + xi].e ? EH : 0; }
function iso(x, y) { return [(x - y) * HW, (x + y) * HH - elevPx(x, y)]; }
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); }
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
function diamond(c, cx, cy, hw = HW, hh = HH) { c.beginPath(); c.moveTo(cx, cy - hh); c.lineTo(cx + hw, cy); c.lineTo(cx, cy + hh); c.lineTo(cx - hw, cy); c.closePath(); }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); }
function hash2(x, y, s) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((s | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return lerp(lerp(hash2(xi, yi, 9), hash2(xi + 1, yi, 9), sx), lerp(hash2(xi, yi + 1, 9), hash2(xi + 1, yi + 1, 9), sx), sy); }
function mixHex(a, b, k) { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16); const m = s => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k); return '#' + ((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1); }
// footprint half-width (px) and standing height of each object, for cast shadows; the light falls from the upper left
const SHADOW = { thinwall: [HW - 7, 40], wall: [HW, 46], window: [HW, 46], lowwall: [HW - 2, 14], sandbag: [HW - 4, 15], fence: [HW - 6, 9], log: [HW - 6, 12], crate: [19, 22], hay: [20, 20], console: [17, 22], car: [HW - 3, 22], container: [HW - 1, 44], rock: [24, 30], stone: [16, 14], crystal: [13, 50], shard: [9, 20], barricade: [HW - 5, 18], barricade2: [HW - 5, 28] };
// worn patches blended into each ground type, and each biome's light (top-left tint, bottom-right shade)
const PATCH = { grass: '#5b5136', dirt: '#3d382c', sand: '#a08a62', asphalt: '#24282b', concrete: '#43494c', gravel: '#3c3d39', metal: '#343c41', wood: '#4c3a29', tile: '#5c605f', spire: '#2e1f3b' };
const BIOME_LIGHT = { urban: ['rgba(255,236,205,0.09)', 'rgba(6,14,26,0.22)'], rural: ['rgba(255,226,170,0.11)', 'rgba(10,18,12,0.20)'], forest: ['rgba(210,255,190,0.08)', 'rgba(4,16,10,0.26)'], industrial: ['rgba(220,236,255,0.08)', 'rgba(6,10,20,0.24)'], desert: ['rgba(255,214,150,0.14)', 'rgba(40,18,6,0.18)'], base: ['rgba(190,225,255,0.09)', 'rgba(4,10,22,0.24)'], spire: ['rgba(220,160,255,0.11)', 'rgba(16,4,26,0.28)'] };
const SPLAT = [null, 'rgba(120,16,18,0.55)', 'rgba(118,40,170,0.5)', 'rgba(22,22,22,0.55)'];

// colour palettes: default, red-green safe, blue-yellow safe
const PALS = {
  off: { ally: '#5fd38a', enemy: '#ff4d5e', ring: '79,179,255', ering: '255,77,94', flank: '#ff4d5e', flankT: '#ff6b78', half: '#ffcc4d', full: '#4fb3ff', fullT: '#8fd0ff', m1: '#4fb3ff', m1f: '79,179,255', m2: '#ffd24f', m2f: '255,210,79', danger: '255,60,80', dangerT: '#ff7a86', mini: '#ff6a3d', emini: '#ff3b4e' },
  deut: { ally: '#4fb3ff', enemy: '#ff9f1a', ring: '79,179,255', ering: '255,159,26', flank: '#ff9f1a', flankT: '#ffb04d', half: '#f2f2f2', full: '#4fb3ff', fullT: '#8fd0ff', m1: '#4fb3ff', m1f: '79,179,255', m2: '#f2f2f2', m2f: '242,242,242', danger: '255,159,26', dangerT: '#ffb04d', mini: '#4fb3ff', emini: '#ff9f1a' },
  trit: { ally: '#19c9c9', enemy: '#ff3b6b', ring: '25,201,201', ering: '255,59,107', flank: '#ff3b6b', flankT: '#ff7097', half: '#f2f2f2', full: '#19c9c9', fullT: '#7fe6e6', m1: '#19c9c9', m1f: '25,201,201', m2: '#ff9ccf', m2f: '255,156,207', danger: '255,59,107', dangerT: '#ff7097', mini: '#19c9c9', emini: '#ff3b6b' },
};
let PAL = PALS.off;
const UNIT_H = { drone: 42, civ: 50, truck: 42, core: 70, colossus: 84, heart: 108, relay: 82, gnat: 46, cantor: 64, turret: 32, shardling: 30, burster: 48, weaver: 52, watcher: 52, wraith: 56, siren: 66, ravager: 52, matron: 64 };
function unitH(u) { return (UNIT_H[u.kind] || 52) * (u.herald ? 1.3 : 1) + (u.hero && typeof Proto !== 'undefined' && Proto.on() && Kit.WHO[u.hero] ? 7 : 0); }
const R = {
  cv: null, ctx: null, w: 0, h: 0, dpr: 1, t: 0,
  cam: { x: 0, y: 0, z: 1, tx: null, ty: null, shake: 0 },
  fx: [], floorCv: null, fogCv: null, floorDirty: true, fogDirty: true, ox: 0, oy: 0,
  init() {
    this.cv = $('#cv'); this.ctx = this.cv.getContext('2d');
    this.resize(); window.addEventListener('resize', () => this.resize());
  },
  resize() {
    this.dpr = Settings.battery ? 1 : Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.cv.style.width = this.w + 'px'; this.cv.style.height = this.h + 'px';
    this.spriteReset(); if (typeof PX !== 'undefined') PX.resize();
  },
  newBattle() {
    this.spriteReset();
    this.fx = []; this.floorDirty = true; this.fogDirty = true;
    this.ox = B.H * HW + HW; this.oy = HH * 2;
    const W = (B.W + B.H) * HW + HW * 2, H = (B.W + B.H) * HH + HH * 4;
    this.floorCv = document.createElement('canvas'); this.floorCv.width = W; this.floorCv.height = H;
    this.fogCv = document.createElement('canvas'); this.fogCv.width = W; this.fogCv.height = H;
    this.cam.z = this.w < 500 ? 0.8 : this.w < 700 ? 0.85 : this.w < 1300 ? 0.9 : 1.05; this.miniDirty = true;
    const s = B.units.find(u => u.team === mySide()); if (s) this.focus(s.x, s.y, true);
    if (typeof PX !== 'undefined') PX.newBattle();
  },
  focus(x, y, instant) { const [ix, iy] = iso(x, y); this.cam.tx = ix; this.cam.ty = iy - 10; if (instant) { this.cam.x = ix; this.cam.y = iy - 10; } },
  follow(x, y) {
    const [ix, iy] = iso(x, y); const z = this.cam.z;
    const sx = (ix - this.cam.x) * z, sy = (iy - this.cam.y) * z;
    if (Math.abs(sx) > this.w * 0.3 || Math.abs(sy) > this.h * 0.3) this.focus(x, y);
  },
  focusBetween(a, b) { this.focus((a.x + b.x) / 2, (a.y + b.y) / 2); },
  zoomAt(sx, sy, f) {
    const z0 = this.cam.z, z1 = clamp(z0 * f, 0.42, 1.9); if (z1 === z0) return;
    const wx = (sx - this.w / 2) / z0 + this.cam.x, wy = (sy - this.h / 2) / z0 + this.cam.y;
    this.cam.z = z1; this.cam.x = wx - (sx - this.w / 2) / z1; this.cam.y = wy - (sy - this.h / 2) / z1;
    this.cam.tx = null;
  },
  pan(dx, dy) { this.cam.x += dx / this.cam.z; this.cam.y += dy / this.cam.z; this.cam.tx = null; },
  toTile(sx, sy) {
    const f = (px, py) => { const ix = (px - this.w / 2) / this.cam.z + this.cam.x, iy = (py - this.h / 2) / this.cam.z + this.cam.y; return [Math.round((ix / HW + iy / HH) / 2), Math.round((iy / HH - ix / HW) / 2)]; };
    // a raised tile is drawn higher than its footprint: check the spot just below the pointer first
    const up = f(sx, sy + EH * this.cam.z);
    if (B && up[0] >= 0 && up[1] >= 0 && up[0] < B.W && up[1] < B.H && B.tiles[up[1] * B.W + up[0]].e) return up;
    return f(sx, sy);
  },
  toScreen(x, y, h = 0) { const [ix, iy] = iso(x, y); const z = this.zf || this.cam.z; return [(ix - this.cam.x) * z + this.w / 2, (iy - h - this.cam.y) * z + this.h / 2]; },
  shake(n) { if (!Settings.shake || Settings.reduceMotion) return; this.cam.shake = Math.max(this.cam.shake, n); },
  unitAtScreen(sx, sy) {
    if (!B) return null; let best = null, bd = 1e9; const z = this.cam.z;
    for (const u of B.units) {
      if (!u.alive || u.gone) continue; if (u.team !== mySide() && !B.visU.has(u.id)) continue;
      const [fx, fy] = this.toScreen(u.rx, u.ry, 0); const h = (unitH(u) - 8) * z, w = (u.big ? 22 : 14) * z;
      if (sx >= fx - w && sx <= fx + w && sy >= fy - h && sy <= fy + 8 * z) { const d = Math.abs(sx - fx) + Math.abs(sy - (fy - h / 2)) * 0.6; if (d < bd) { bd = d; best = u; } }
    }
    return best;
  },
  addFx(o) { o.t0 = performance.now(); this.fx.push(o); return o; },

  // ----- FX API -----
  text(x, y, txt, col) { const n = this.fx.filter(f => f.k === 'text' && f.x === x && f.y === y && performance.now() - f.t0 < 500).length; this.addFx({ k: 'text', x, y, txt, col, dur: 1500, off: n * 16 }); },
  boom(x, y, r, col) {
    this.addFx({ k: 'boom', x, y, r, col: col || '#ffb347', dur: 700 });
    for (let i = 0; i < 7; i++) this.addFx({ k: 'smoke', x: x + (rnd() - 0.5) * r * 1.4, y: y + (rnd() - 0.5) * r * 1.4, r0: 9 + rnd() * 9 * r, vh: 16 + rnd() * 22, dur: 1500 + rnd() * 900 });
    this.flash(col || '#ffb347', Math.min(0.16, 0.06 * r));
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, s = 40 + rnd() * 120 * r; this.addFx({ k: 'part', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5, h: 6, vh: 80 + rnd() * 160, col: pick(['#3a3a3a', '#6b6b6b', col || '#ffb347', '#ffdd88']), dur: 700 + rnd() * 500, sz: 1.5 + rnd() * 2.5 }); }
  },
  debris(x, y, col, n = 8) { for (let i = 0; i < n; i++) { const a = rnd() * TAU, s = 20 + rnd() * 60; this.addFx({ k: 'part', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5, h: 14, vh: 60 + rnd() * 90, col, dur: 600 + rnd() * 300, sz: 1.5 + rnd() * 2 }); } },
  ring(x, y, col, r = 1) { this.addFx({ k: 'ring', x, y, col, r, dur: 800 }); },
  async shotFx(a, t, hit) {
    const w = a.weapon;
    if (w.melee) {
      const fx = a.rx, fy = a.ry;
      await animStep(a, fx, fy, fx + (t.x - fx) * 0.45, fy + (t.y - fy) * 0.45, 130);
      SFX.play('slash', { x: t.x, y: t.y }); if (a.team === 'e') SFX.growl(a); if (hit) this.debris(t.x, t.y, '#c0392b', 7);
      await animStep(a, a.rx, a.ry, fx, fy, 160); return;
    }
    const n = { rifle: 3, shotgun: 1, longrifle: 1, cannon: 4 }[w.fam] || (w.snd === 'laser' ? 2 : w.snd === 'heavy' ? 2 : 1);
    const col = a.team === 'p' ? (w.tier === 2 ? '#ff9a5c' : w.tier === 1 ? '#8fe3ff' : '#ffe9a8') : (w.snd === 'psi' ? '#ff7ae2' : w.snd === 'heavy' ? '#ffb24d' : '#d08cff');
    const big = a.big ? 34 : 22;
    for (let i = 0; i < n; i++) {
      SFX.shot(a); if (!hit) { SFX.play('whiz', { x: t.x, y: t.y, delay: 0.07 }); if (i === 0) SFX.play('stone', { x: t.x, y: t.y, delay: 0.16, vol: 0.6 }); }
      const miss = !hit;
      const ox = miss ? (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.6) : (rnd() - 0.5) * 0.25;
      const oy = miss ? (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.6) : (rnd() - 0.5) * 0.25;
      const tw = w.fam === 'cannon' || w.snd === 'heavy' ? 3.2 : w.fam === 'longrifle' ? 2.6 : 2;
      this.addFx({ k: 'tracer', x0: a.x, y0: a.y, h0: big, f: a.face, x1: t.x + ox, y1: t.y + oy, h1: miss ? 8 + rnd() * 26 : 18, col, dur: w.fam === 'longrifle' ? 260 : 170, w: tw });
      if (w.fam === 'shotgun') for (let p = 0; p < 5; p++) this.addFx({ k: 'tracer', x0: a.x, y0: a.y, h0: big, f: a.face, x1: t.x + ox + (rnd() - 0.5) * 0.9, y1: t.y + oy + (rnd() - 0.5) * 0.9, h1: 10 + rnd() * 20, col, dur: 140, w: 1.2 });
      this.addFx({ k: 'flash', x: a.x, y: a.y, h: big, f: a.face, col, dur: 90 });
      await wait(w.fam === 'cannon' ? 105 : 85);
    }
    await wait(110);
    if (hit) this.debris(t.x, t.y, t.team === 'e' ? '#c58cff' : '#d65a5a', 6);
  },
  async zapFx(a, t, col) { this.addFx({ k: 'zap', x0: a.x, y0: a.y, x1: t.x, y1: t.y, col, dur: 420 }); await wait(380); },
  async lobFx(u, x, y) { this.addFx({ k: 'lob', x0: u.x, y0: u.y, x1: x, y1: y, dur: 520 }); await wait(520); },
  async suppressFx(a, t) {
    for (let i = 0; i < 7; i++) { SFX.shot(a); SFX.play('stone', { x: t.x, y: t.y, delay: 0.12, vol: 0.4 }); this.addFx({ k: 'tracer', x0: a.x, y0: a.y, h0: 22, f: a.face, x1: t.x + (rnd() - 0.5) * 1.6, y1: t.y + (rnd() - 0.5) * 1.6, h1: 6 + rnd() * 30, col: '#ffe9a8', dur: 150, w: 2.2 }); await wait(70); }
    await wait(200);
  },
  async barrageFx(a, p) {
    for (let i = 0; i < 9; i++) { SFX.shot(a); this.addFx({ k: 'tracer', x0: a.x, y0: a.y, h0: 22, f: a.face, x1: p.x + (rnd() - 0.5) * 3, y1: p.y + (rnd() - 0.5) * 3, h1: 4, col: '#ffcc4d', dur: 150, w: 2.6 }); await wait(55); }
  },

  // ----- caches -----
  buildFloor() {
    this.floorDirty = false;
    const c = this.floorCv.getContext('2d'); c.clearRect(0, 0, this.floorCv.width, this.floorCv.height);
    const W = B.W, H = B.H, at = (x, y) => B.tiles[y * W + x];
    const isE = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && at(xx, yy).e;
    const pos = (x, y) => [(x - y) * HW + this.ox, (x + y) * HH + this.oy];
    const diag = fn => { for (let sum = 0; sum <= W + H - 2; sum++) for (let x = Math.max(0, sum - H + 1); x <= Math.min(W - 1, sum); x++) fn(x, sum - x); };
    this.water = [];
    // the slab's front edges, so the battlefield sits like a diorama
    const SK = 22;
    for (let x = 0; x < W; x++) { const [cx, cy] = pos(x, H - 1); c.fillStyle = sh(FLOORS[at(x, H - 1).f][0], 0.4); poly(c, [cx - HW, cy, cx, cy + HH, cx, cy + HH + SK, cx - HW, cy + SK]); c.fill(); }
    for (let y = 0; y < H; y++) { const [cx, cy] = pos(W - 1, y); c.fillStyle = sh(FLOORS[at(W - 1, y).f][0], 0.56); poly(c, [cx, cy + HH, cx + HW, cy, cx + HW, cy + SK, cx, cy + HH + SK]); c.fill(); }
    // pass 1: ground level
    diag((x, y) => { const t = at(x, y); if (t.e) return; const [cx, cy] = pos(x, y); this.floorTile(c, t, x, y, cx, cy); });
    // shadows on the ground from objects and raised blocks, as one shape so overlaps don't double up
    c.beginPath();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = at(x, y); const [cx, cy] = pos(x, y);
      if (t.e) this.shadowPath(c, cx, cy, HW, EH * 1.5); else if (t.o) this.objShadow(c, t, cx, cy);
    }
    c.fillStyle = 'rgba(0,0,0,0.24)'; c.fill();
    // pass 2: raised ground
    const strata = ['rural', 'forest', 'desert'].includes(B.mission.biome);
    diag((x, y) => {
      const t = at(x, y); if (!t.e) return; const [cx, cy0] = pos(x, y); const cy = cy0 - EH;
      const base = FLOORS[t.f][t.v % 3];
      const lowL = !isE(x, y + 1), lowR = !isE(x + 1, y);
      if (lowL) {
        c.fillStyle = sh(base, 0.5); poly(c, [cx - HW, cy0, cx, cy0 + HH, cx, cy0 + HH - EH, cx - HW, cy0 - EH]); c.fill();
        if (strata) { c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - HW, cy0 - EH * 0.45); c.lineTo(cx, cy0 + HH - EH * 0.45); c.stroke(); }
      }
      if (lowR) {
        c.fillStyle = sh(base, 0.68); poly(c, [cx, cy0 + HH, cx + HW, cy0, cx + HW, cy0 - EH, cx, cy0 + HH - EH]); c.fill();
        if (strata) { c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, cy0 + HH - EH * 0.55); c.lineTo(cx + HW, cy0 - EH * 0.55); c.stroke(); }
      }
      if (lowL || lowR) { c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 3; c.beginPath(); if (lowL) { c.moveTo(cx - HW, cy0); c.lineTo(cx, cy0 + HH); } if (lowR) { c.moveTo(cx, cy0 + HH); c.lineTo(cx + HW, cy0); } c.stroke(); }
      this.floorTile(c, t, x, y, cx, cy);
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1.5; c.beginPath();
      if (!isE(x, y - 1)) { c.moveTo(cx, cy - HH); c.lineTo(cx + HW, cy); }
      if (!isE(x - 1, y)) { c.moveTo(cx, cy - HH); c.lineTo(cx - HW, cy); }
      if (lowR) { c.moveTo(cx + HW, cy); c.lineTo(cx, cy + HH); }
      if (lowL) { c.moveTo(cx - HW, cy); c.lineTo(cx, cy + HH); }
      c.stroke();
      if (t.stair) { c.strokeStyle = 'rgba(255,214,120,0.8)'; c.lineWidth = 2; c.beginPath(); for (const f of [-0.3, 0, 0.3]) { c.moveTo(cx - HW * 0.5 + f * HW, cy - HH * 0.25 + f * HH); c.lineTo(cx + HW * 0.5 + f * HW, cy + HH * 0.25 + f * HH); } c.stroke(); }
    });
    // shadows of objects standing on raised ground
    c.beginPath();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = at(x, y); if (t.e && t.o) { const [cx, cy] = pos(x, y); this.objShadow(c, t, cx, cy - EH); } }
    c.fillStyle = 'rgba(0,0,0,0.24)'; c.fill();
    // the biome's light: warm from the upper left, shade toward the lower right
    const L = BIOME_LIGHT[B.mission.biome] || BIOME_LIGHT.urban;
    const g = c.createLinearGradient(0, 0, this.floorCv.width, this.floorCv.height);
    g.addColorStop(0, L[0]); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(1, L[1]);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, this.floorCv.width, this.floorCv.height); c.globalCompositeOperation = 'source-over';
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2; c.beginPath();
    const corner = (x, y) => [(x - y) * HW + this.ox, (x + y) * HH + this.oy];
    let p = corner(-0.5, -0.5); c.moveTo(p[0], p[1]); p = corner(W - 0.5, -0.5); c.lineTo(p[0], p[1]); p = corner(W - 0.5, H - 0.5); c.lineTo(p[0], p[1]); p = corner(-0.5, H - 0.5); c.lineTo(p[0], p[1]); c.closePath(); c.stroke();
  },
  // one tile's surface: colour with soft variation, texture, markings, water, scorch, rubble, splatter
  floorTile(c, t, x, y, cx, cy) {
    const f = t.f; let col = FLOORS[f][t.v % 3];
    const n = vnoise(x * 0.21, y * 0.21), n2 = vnoise(x * 0.09 + 31, y * 0.09 + 17);
    if (n2 > 0.62 && PATCH[f] && !t.inside) col = mixHex(col, PATCH[f], Math.min(0.75, (n2 - 0.62) * 2.4));
    diamond(c, cx, cy, HW + 0.6, HH + 0.4); c.fillStyle = sh(col, 0.9 + n * 0.2); c.fill();
    if (!(t.o && OBJ[t.o].water)) this.floorTex(c, f, x, y, cx, cy, t);
    c.strokeStyle = t.inside ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.13)'; c.lineWidth = 1; diamond(c, cx, cy); c.stroke();
    if (t.mark === 1) { c.strokeStyle = 'rgba(232,212,140,0.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx - 12, cy - 6); c.lineTo(cx + 12, cy + 6); c.stroke(); }
    else if (t.mark === 2) { c.strokeStyle = 'rgba(232,212,140,0.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + 12, cy - 6); c.lineTo(cx - 12, cy + 6); c.stroke(); }
    else if (t.mark === 3) { c.strokeStyle = 'rgba(200,110,255,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 18, cy + 2); c.lineTo(cx - 4, cy - 4); c.lineTo(cx + 6, cy + 3); c.lineTo(cx + 18, cy - 2); c.stroke(); }
    if (t.o && OBJ[t.o].water) {
      this.water.push(y * B.W + x);
      diamond(c, cx, cy, HW + 0.6, HH + 0.4); c.fillStyle = ['#1b4556', '#1e4a5c', '#194051'][t.v % 3]; c.fill();
      const isW = (xx, yy) => xx >= 0 && yy >= 0 && xx < B.W && yy < B.H && B.tiles[yy * B.W + xx].o === 'water';
      c.strokeStyle = 'rgba(150,130,95,0.6)'; c.lineWidth = 2; c.beginPath();
      if (!isW(x + 1, y)) { c.moveTo(cx + HW, cy); c.lineTo(cx, cy + HH); } if (!isW(x - 1, y)) { c.moveTo(cx, cy - HH); c.lineTo(cx - HW, cy); }
      if (!isW(x, y + 1)) { c.moveTo(cx - HW, cy); c.lineTo(cx, cy + HH); } if (!isW(x, y - 1)) { c.moveTo(cx, cy - HH); c.lineTo(cx + HW, cy); }
      c.stroke();
    }
    if (t.bridge) {
      c.strokeStyle = 'rgba(35,24,14,0.6)'; c.lineWidth = 1.5; c.beginPath();
      for (const f2 of [-0.3, -0.1, 0.1, 0.3]) {
        if (t.bridge === 2) { const bx = cx - f2 * HW, by = cy + f2 * HH; c.moveTo(bx - HW / 2, by - HH / 2); c.lineTo(bx + HW / 2, by + HH / 2); }
        else { const bx = cx + f2 * HW, by = cy + f2 * HH; c.moveTo(bx + HW / 2, by - HH / 2); c.lineTo(bx - HW / 2, by + HH / 2); }
      }
      c.stroke();
    }
    if (t.scorch) { const g = c.createRadialGradient(cx, cy, 2, cx, cy, 26); g.addColorStop(0, 'rgba(10,8,6,0.55)'); g.addColorStop(1, 'rgba(10,8,6,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, 28, 14, 0, 0, TAU); c.fill(); }
    if (t.rubble) { c.fillStyle = 'rgba(120,118,110,0.85)'; for (let i = 0; i < 5; i++) { const px = cx + ((i * 37 + x * 13) % 30) - 15, py = cy + ((i * 23 + y * 7) % 14) - 7; poly(c, [px, py - 3, px + 4, py, px + 1, py + 3, px - 4, py + 1]); c.fill(); } }
    if (t.splat) this.splatAt(c, t, x, y, cx, cy);
  },
  splatAt(c, t, x, y, cx, cy) {
    c.fillStyle = SPLAT[t.splat] || SPLAT[1];
    for (let i = 0; i < 5; i++) { const px = cx + (hash2(x, y, 500 + i) - 0.5) * 30, py = cy + (hash2(x, y, 520 + i) - 0.5) * 14; c.beginPath(); c.ellipse(px, py, 1.5 + hash2(x, y, 540 + i) * 5, 1 + hash2(x, y, 560 + i) * 2.4, 0, 0, TAU); c.fill(); }
  },
  // paint a new splatter straight onto the cached floor (no full rebuild)
  paintSplat(x, y) {
    if (this.floorDirty || !this.floorCv || !B) return; const t = B.tiles[y * B.W + x];
    const cx = (x - y) * HW + this.ox, cy = (x + y) * HH + this.oy - (t.e ? EH : 0);
    this.splatAt(this.floorCv.getContext('2d'), t, x, y, cx, cy);
    if (typeof PX !== 'undefined') PX.patchFloor(cx, cy);
  },
  floorTex(c, f, x, y, cx, cy, t) {
    const r = s => hash2(x, y, s);
    const at = (u, v) => [cx + (u - v) * HW * 0.86, cy + (u + v) * HH * 0.86];
    const dots = (n, lite, dark, sz) => { for (let i = 0; i < n; i++) { const [px, py] = at(r(i) - 0.5, r(i + 50) - 0.5); c.fillStyle = r(i + 100) < 0.5 ? lite : dark; c.fillRect(px, py, sz, sz * 0.7); } };
    const line = (u0, v0, u1, v1) => { const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v1); c.moveTo(ax, ay); c.lineTo(bx, by); };
    const crack = (s0, w, col) => { c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); let [px, py] = at(r(s0) - 0.5, r(s0 + 1) - 0.5); c.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r(s0 + 10 + k) - 0.35) * w; py += (r(s0 + 20 + k) - 0.5) * w * 0.5; c.lineTo(px, py); } c.stroke(); };
    switch (f) {
      case 'grass': {
        c.lineWidth = 1;
        for (let i = 0; i < 6; i++) { const [px, py] = at(r(i) - 0.5, r(i + 50) - 0.5); c.strokeStyle = r(i + 100) < 0.55 ? 'rgba(150,190,100,0.30)' : 'rgba(15,30,10,0.35)'; c.beginPath(); c.moveTo(px - 2, py); c.lineTo(px - 3, py - 4); c.moveTo(px, py); c.lineTo(px, py - 5); c.moveTo(px + 2, py); c.lineTo(px + 3.5, py - 3.5); c.stroke(); }
        if (r(200) < 0.06 && !t.inside) { const [px, py] = at(r(201) - 0.5, r(202) - 0.5); c.fillStyle = r(203) < 0.5 ? '#e8d27a' : '#d8e0e8'; for (let k = 0; k < 3; k++) c.fillRect(px + k * 3 - 3, py + (k % 2) * 2, 2, 2); }
        break;
      }
      case 'dirt': dots(9, 'rgba(160,140,110,0.25)', 'rgba(20,15,10,0.30)', 2); break;
      case 'gravel': for (let i = 0; i < 9; i++) { const [px, py] = at(r(i) - 0.5, r(i + 50) - 0.5); c.fillStyle = r(i + 100) < 0.5 ? 'rgba(170,170,160,0.30)' : 'rgba(10,10,10,0.30)'; c.beginPath(); c.ellipse(px, py, 1.6 + r(i + 150) * 1.6, 1 + r(i + 160), 0, 0, TAU); c.fill(); } break;
      case 'sand': {
        c.strokeStyle = 'rgba(255,235,190,0.16)'; c.lineWidth = 1.2; c.beginPath();
        for (let k = 0; k < 2; k++) { const v = (k - 0.5) * 0.45 + (r(k) - 0.5) * 0.15; const [ax, ay] = at(-0.45, v), [bx, by] = at(0.45, v); c.moveTo(ax, ay); c.quadraticCurveTo((ax + bx) / 2 + 4, (ay + by) / 2 - 3, bx, by); }
        c.stroke(); dots(4, 'rgba(255,240,200,0.20)', 'rgba(60,40,20,0.20)', 1.6); break;
      }
      case 'asphalt': dots(8, 'rgba(200,200,200,0.10)', 'rgba(0,0,0,0.30)', 1.6); if (r(300) < 0.14) crack(301, 12, 'rgba(0,0,0,0.38)'); break;
      case 'concrete': {
        if (r(300) < 0.22) { const [px, py] = at(r(301) - 0.5, r(302) - 0.5); c.fillStyle = 'rgba(0,0,0,0.10)'; c.beginPath(); c.ellipse(px, py, 8 + r(303) * 8, 4 + r(304) * 4, 0, 0, TAU); c.fill(); }
        dots(5, 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0.16)', 1.6);
        if ((x + y) % 2 === 0 && !t.inside) { c.strokeStyle = 'rgba(0,0,0,0.10)'; c.lineWidth = 1; c.beginPath(); line(-0.5, 0, 0.5, 0); c.stroke(); }
        if (r(400) < 0.06) crack(401, 10, 'rgba(0,0,0,0.28)');
        break;
      }
      case 'wood': {
        c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1; c.beginPath(); for (const v of [-0.25, 0, 0.25]) line(-0.5, v, 0.5, v); c.stroke();
        c.strokeStyle = 'rgba(255,220,170,0.08)'; c.beginPath(); for (const v of [-0.37, -0.12, 0.13, 0.38]) line(-0.5, v, 0.5, v); c.stroke();
        if (r(300) < 0.3) { const [px, py] = at(r(301) - 0.5, r(302) - 0.5); c.fillStyle = 'rgba(30,18,8,0.35)'; c.beginPath(); c.ellipse(px, py, 2, 1.2, 0, 0, TAU); c.fill(); }
        break;
      }
      case 'tile': {
        c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 1; c.beginPath(); line(-0.58, 0, 0.58, 0); line(0, -0.58, 0, 0.58); c.stroke();
        if ((x + y) % 2) { c.fillStyle = 'rgba(255,255,255,0.05)'; diamond(c, cx, cy, HW * 0.42, HH * 0.42); c.fill(); }
        break;
      }
      case 'metal': {
        c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1.2; c.beginPath();
        for (let u = -0.3; u <= 0.31; u += 0.2) for (let v = -0.3; v <= 0.31; v += 0.2) { const [px, py] = at(u, v); const o = (Math.round((u + v) * 5) & 1) ? 1 : -1; c.moveTo(px - 2.5, py - o * 1.2); c.lineTo(px + 2.5, py + o * 1.2); }
        c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.28)'; for (const [u, v] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) { const [px, py] = at(u, v); c.fillRect(px - 1, py - 0.6, 2, 1.4); }
        break;
      }
      case 'spire': {
        if (r(300) < 0.45) crack(302, 16, `rgba(190,110,255,${(0.18 + r(301) * 0.2).toFixed(2)})`);
        dots(4, 'rgba(200,140,255,0.16)', 'rgba(0,0,0,0.3)', 1.6);
        break;
      }
    }
  },
  // a shadow shape: the footprint stretched away from the light by the object's height
  shadowPath(c, cx, cy, hw, h) { const hh = hw / 2, vx = h * 0.62, vy = h * 0.31; c.moveTo(cx - hw, cy); c.lineTo(cx, cy - hh); c.lineTo(cx + hw + vx, cy + vy); c.lineTo(cx + vx, cy + hh + vy); c.closePath(); },
  objShadow(c, t, cx, cy) {
    const o = t.o; if (!o || OBJ[o].water) return;
    if (o === 'tree') { this.shadowPath(c, cx, cy, 3, 26); const ox = cx + 27, oy = cy + 13.5; c.moveTo(ox + 19, oy); c.ellipse(ox, oy, 19, 9.5, 0, 0, TAU); return; }
    if (o === 'barrel') { const ox = cx + 6, oy = cy + 3; c.moveTo(ox + 13 * Math.cos(0.46), oy + 13 * Math.sin(0.46)); c.ellipse(ox, oy, 13, 6.5, 0.46, 0, TAU); return; }
    const s = SHADOW[o]; if (s) this.shadowPath(c, cx, cy, s[0], s[1]);
  },
  buildFog() {
    this.fogDirty = false;
    const c = this.fogCv.getContext('2d'); c.clearRect(0, 0, this.fogCv.width, this.fogCv.height);
    for (let sum = 0; sum <= B.W + B.H - 2; sum++) for (let x = Math.max(0, sum - B.H + 1); x <= Math.min(B.W - 1, sum); x++) {
      const y = sum - x; const i = y * B.W + x; const t = B.tiles[i];
      const cx = (x - y) * HW + this.ox, cy = (x + y) * HH + this.oy;
      const shape = () => { if (t.e) { c.beginPath(); c.moveTo(cx - HW - 0.7, cy - EH); c.lineTo(cx, cy - EH - HH - 0.5); c.lineTo(cx + HW + 0.7, cy - EH); c.lineTo(cx + HW + 0.7, cy); c.lineTo(cx, cy + HH + 0.5); c.lineTo(cx - HW - 0.7, cy); c.closePath(); } else diamond(c, cx, cy, HW + 0.7, HH + 0.5); };
      // raised tiles cover whatever fog was drawn behind them, then take their own
      if (t.e) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; shape(); c.fill(); c.globalCompositeOperation = 'source-over'; }
      if (B.vis[i]) continue;
      shape(); c.fillStyle = B.seen[i] ? 'rgba(6,10,14,0.46)' : 'rgba(6,10,14,0.68)'; c.fill();
    }
  },

  // ----- frame -----
  frame(now) {
    if (!B) return;
    const c = this.ctx; this.t = now / 1000;
    const cam = this.cam; const dt = Math.min(0.05, (now - (this._last || now)) / 1000); this._last = now;
    // keyboard pan
    const k = UI.keys; const sp = 900 * dt;
    let px = 0, py = 0;
    if (k.a || k.arrowleft) px -= sp; if (k.d || k.arrowright) px += sp; if (k.w || k.arrowup) py -= sp; if (k.s || k.arrowdown) py += sp;
    if (UI.mode === 'target' && (k.arrowleft || k.arrowright)) px = 0;
    if (px || py) this.pan(px, py);
    if (cam.tx !== null) { const ck = 1 - Math.exp(-dt * (B.turn === 'e' ? 4.2 : 6)); cam.x += (cam.tx - cam.x) * ck; cam.y += (cam.ty - cam.y) * ck; if (Math.abs(cam.tx - cam.x) < 0.5 && Math.abs(cam.ty - cam.y) < 0.5) cam.tx = null; }
    const minx = -B.H * HW, maxx = B.W * HW, miny = 0, maxy = (B.W + B.H) * HH;
    cam.x = clamp(cam.x, minx, maxx); cam.y = clamp(cam.y, miny, maxy);
    cam.shake *= Math.pow(0.02, dt);
    const shx = (rnd() - 0.5) * cam.shake, shy = (rnd() - 0.5) * cam.shake;
    this.punch = (this.punch || 0) * Math.pow(0.0004, dt); if (this.punch < 0.002) this.punch = 0;
    const d = this.dpr, z = cam.z * (1 + this.punch); this.zf = z; this.shx = shx; this.shy = shy;
    // 3D and Pixel looks draw the world underneath; this canvas keeps only overlays, effects and labels
    const g3 = typeof L3 !== 'undefined' && L3.live(); if (g3) L3.camera(dt);
    const pxl = g3 || (typeof PX !== 'undefined' && PX.live());
    c.setTransform(d, 0, 0, d, 0, 0);
    if (pxl) c.clearRect(0, 0, this.w, this.h);
    else { const bg = c.createRadialGradient(this.w / 2, this.h / 2, 50, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75); bg.addColorStop(0, '#141e22'); bg.addColorStop(1, '#070b0d'); c.fillStyle = bg; c.fillRect(0, 0, this.w, this.h); }
    c.setTransform(d * z, 0, 0, d * z, d * (this.w / 2 - cam.x * z + shx), d * (this.h / 2 - cam.y * z + shy));
    if (g3) this.floorDirty = this.fogDirty = false;
    if (this.floorDirty) { this.buildFloor(); if (pxl) PX.need.floor = true; }
    if (this.fogDirty) { if (pxl) { this.fogDirty = false; PX.need.fog = true; } else this.buildFog(); }
    this.view = { x0: cam.x - this.w / 2 / z - 80, x1: cam.x + this.w / 2 / z + 80, y0: cam.y - this.h / 2 / z - 40, y1: cam.y + this.h / 2 / z + 120 };
    if (!pxl) {
      c.drawImage(this.floorCv, -this.ox, -this.oy);
      this.drawWater(c);
      this.drawClouds(c);
      c.drawImage(this.fogCv, -this.ox, -this.oy);
    }
    if (!pxl) { this.drawOverlays(c); this.drawScene(c); }
    if (!g3) this.drawFx(c, now);
    c.setTransform(d, 0, 0, d, 0, 0);
    if (B.night && !pxl) this.drawNight(c);
    this.drawAmbient(c, dt);
    if (B.weather && B.weather !== 'clear') { c.fillStyle = { rain: 'rgba(20,30,46,0.14)', fog: 'rgba(196,206,212,0.17)', sand: 'rgba(196,146,74,0.15)' }[B.weather] || 'transparent'; c.fillRect(0, 0, this.w, this.h); }
    if (!g3) this.drawVignette(c);
    this.drawFlash(c);
    this.drawScreen(c, now);
  },
  inView(ix, iy) { const v = this.view; return ix > v.x0 && ix < v.x1 && iy > v.y0 && iy < v.y1; },
  drawWater(c) {
    if (!this.water || !this.water.length || Settings.battery) return; const t = this.t;
    c.strokeStyle = 'rgba(170,225,240,0.22)'; c.lineWidth = 1.2; c.beginPath();
    for (const i of this.water) {
      if (!B.seen[i]) continue;
      const x = i % B.W, y = (i / B.W) | 0; const [cx, cy] = iso(x, y); if (!this.inView(cx, cy)) continue;
      const o = Math.sin(t * 1.6 + hash2(x, y, 7) * TAU) * 5;
      c.moveTo(cx - 13 + o, cy + 3); c.lineTo(cx - 4 + o, cy + 1.5); c.moveTo(cx + 3 - o, cy - 4); c.lineTo(cx + 12 - o, cy - 5.5);
    }
    c.stroke();
  },
  // slow cloud shadows drifting over the battlefield by day
  drawClouds(c) {
    if (B.night || Settings.reduceMotion || Settings.battery) return;
    if (!this.cloudCv) {
      const k = document.createElement('canvas'); k.width = 256; k.height = 128; const g = k.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.setTransform(2, 0, 0, 1, 0, 0); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); this.cloudCv = k;
    }
    const x0 = -B.H * HW - 700, span = (B.W + B.H) * HW + 1400, Hh = (B.W + B.H) * HH;
    c.globalAlpha = 0.1;
    for (let i = 0; i < 5; i++) { const s = 2.2 + (i % 3) * 0.8; const x = x0 + ((this.t * (5 + i * 1.7) + i * 613) % span); const y = Hh * ((i * 0.37 + 0.12) % 1); c.drawImage(this.cloudCv, x - 128 * s, y - 64 * s, 256 * s, 128 * s); }
    c.globalAlpha = 1;
  },
  // drifting motes in screen space: dust, pollen, fireflies, embers, blowing sand or Choir spores
  newMote(kind, anywhere) {
    const r = rnd; const p = { x: r() * this.w, y: r() * this.h, life: 3 + r() * 5, depth: 0.4 + r() * 0.8, ph: r() * TAU };
    p.max = p.life;
    if (kind === 'rain') { p.vx = -55 - r() * 25; p.vy = 650 + r() * 260; p.s = 9 + r() * 8; p.a = 0.2 + r() * 0.14; p.life = 1.5 + r(); p.max = p.life; if (!anywhere) p.y = -20 - r() * 80; }
    else if (kind === 'sand') { p.vx = 120 + r() * 140; p.vy = 10 + r() * 20; p.s = 8 + r() * 10; p.a = 0.14 + r() * 0.12; if (!anywhere) p.x = -20; }
    else if (kind === 'fly') { p.vx = (r() - 0.5) * 16; p.vy = (r() - 0.5) * 12; p.s = 1.6; p.a = 0.9; }
    else if (kind === 'ember') { p.vx = 6 + r() * 14; p.vy = -(14 + r() * 22); p.s = 1.2 + r(); p.a = 0.7; if (!anywhere) p.y = this.h + 10; }
    else if (kind === 'spore') { p.vx = (r() - 0.5) * 10; p.vy = -(6 + r() * 12); p.s = 1.4 + r() * 1.4; p.a = 0.55; if (!anywhere) p.y = this.h + 10; }
    else if (kind === 'pollen') { p.vx = 8 + r() * 14; p.vy = (r() - 0.5) * 6; p.s = 1.2 + r(); p.a = 0.42; }
    else { p.vx = 4 + r() * 10; p.vy = -(1 + r() * 5); p.s = 0.9 + r() * 1.1; p.a = 0.3; }
    return p;
  },
  drawAmbient(c, dt) {
    if (Settings.reduceMotion || Settings.battery) return;
    const bio = B.mission.biome, night = B.night;
    const kind = B.weather === 'rain' ? 'rain' : B.weather === 'sand' ? 'sand' : bio === 'spire' ? 'spore' : bio === 'desert' ? 'sand' : (bio === 'forest' || bio === 'rural') ? (night ? 'fly' : 'pollen') : night ? 'ember' : 'dust';
    const N = kind === 'rain' ? (this.w < 700 ? 40 : 80) : kind === 'sand' ? (this.w < 700 ? (B.weather === 'sand' ? 30 : 14) : (B.weather === 'sand' ? 56 : 26)) : (this.w < 700 ? 22 : 40);
    if (!this.amb || this.amb.kind !== kind || this.amb.p.length !== N) this.amb = { kind, p: Array.from({ length: N }, () => this.newMote(kind, true)), cx: this.cam.x, cy: this.cam.y };
    const z = this.zf || this.cam.z; const dx = (this.cam.x - this.amb.cx) * z, dy = (this.cam.y - this.amb.cy) * z; this.amb.cx = this.cam.x; this.amb.cy = this.cam.y;
    const drag = Math.abs(dx) + Math.abs(dy) < 300;
    const col = kind === 'fly' ? '210,255,120' : kind === 'ember' ? '255,150,70' : kind === 'spore' ? '200,120,255' : kind === 'pollen' ? '255,245,190' : '255,240,215';
    const t = this.t; c.save(); c.globalCompositeOperation = 'lighter';
    for (const p of this.amb.p) {
      p.life -= dt; p.x += p.vx * dt - (drag ? dx * p.depth : 0); p.y += p.vy * dt - (drag ? dy * p.depth : 0);
      if (kind === 'fly' || kind === 'pollen' || kind === 'spore') { p.x += Math.sin(t * 1.3 + p.ph) * 8 * dt; p.y += Math.cos(t * 1.7 + p.ph) * 6 * dt; }
      if (p.life <= 0 || p.x < -40 || p.x > this.w + 40 || p.y < -40 || p.y > this.h + 40) { Object.assign(p, this.newMote(kind, p.life > 0)); continue; }
      let a = p.a * Math.min(1, p.life / 0.8, (p.max - p.life) / 0.8);
      if (kind === 'fly') a *= 0.3 + 0.7 * Math.max(0, Math.sin(t * 2.2 + p.ph));
      if (kind === 'rain') { c.strokeStyle = `rgba(170,200,235,${a.toFixed(3)})`; c.lineWidth = 1; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.vx * 0.02, p.y + p.s); c.stroke(); continue; }
      if (kind === 'sand') { c.strokeStyle = `rgba(255,230,180,${a.toFixed(3)})`; c.lineWidth = 1; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.s, p.y - p.s * 0.12); c.stroke(); continue; }
      if (kind !== 'dust' && kind !== 'pollen') { c.fillStyle = `rgba(${col},${(a * 0.22).toFixed(3)})`; c.beginPath(); c.arc(p.x, p.y, p.s * 4, 0, TAU); c.fill(); }
      c.fillStyle = `rgba(${col},${a.toFixed(3)})`; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill();
    }
    c.restore();
  },
  drawVignette(c) {
    const key = this.w + 'x' + this.h;
    if (this._vigK !== key) {
      this._vigK = key; const v = this._vig || (this._vig = document.createElement('canvas')); v.width = Math.ceil(this.w / 2); v.height = Math.ceil(this.h / 2);
      const g = v.getContext('2d'); const gr = g.createRadialGradient(v.width / 2, v.height / 2, Math.min(v.width, v.height) * 0.32, v.width / 2, v.height / 2, Math.hypot(v.width, v.height) * 0.56);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.42)'); g.fillStyle = gr; g.fillRect(0, 0, v.width, v.height);
    }
    c.drawImage(this._vig, 0, 0, this.w, this.h);
  },
  flash(col, a) { if (Settings.reduceMotion) a *= 0.4; if (this.fl && this.fl.a > a && performance.now() - this.fl.t0 < 200) return; this.fl = { col, a, t0: performance.now() }; },
  drawFlash(c) {
    const f = this.fl; if (!f) return; const k = (performance.now() - f.t0) / 420; if (k >= 1) { this.fl = null; return; }
    if (f.col === 'hurt') { const gr = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.28, this.w / 2, this.h / 2, Math.hypot(this.w, this.h) * 0.55); gr.addColorStop(0, 'rgba(255,30,40,0)'); gr.addColorStop(1, `rgba(255,30,40,${(f.a * (1 - k)).toFixed(3)})`); c.fillStyle = gr; }
    else c.fillStyle = rgba(f.col, (f.a * (1 - k)).toFixed(3));
    c.fillRect(0, 0, this.w, this.h);
  },
  // hit and kill feedback, called by the battle engine
  onHit(u, dmg, crit, src) {
    if (!B) return;
    if (src && src !== u) { const dx = u.x - src.x, dy = u.y - src.y; const sx = dx - dy, sy = (dx + dy) * 0.5; const L = Math.hypot(sx, sy) || 1; u.kbx = sx / L; u.kby = sy / L; u.kbT = performance.now(); }
    const col = u.team === 'e' ? (u.mech || u.structure ? '#ffd27a' : '#b46cff') : (u.kind === 'truck' || u.kind === 'core' || u.kind === 'turret') ? '#ffd27a' : '#d0453b';
    this.debris(u.x, u.y, col, crit ? 16 : 8);
    if (!u.structure && u.kind !== 'truck' && u.kind !== 'turret') { const t = B.tiles[I(u.x, u.y)]; if (!t.splat && !(t.o && OBJ[t.o].water)) { t.splat = u.team === 'e' ? (u.mech ? 3 : 2) : 1; this.paintSplat(u.x, u.y); } }
    if (crit) { this.punch = Math.max(this.punch || 0, 0.045); this.shake(5); this.flash('#ffffff', 0.1); }
    if (u.team === 'p' && u.kind !== 'turret') this.flash('hurt', Math.min(0.55, 0.22 + dmg * 0.06));
  },
  onKill(u) {
    if (!B) return;
    if (u.team === 'e') {
      const col = ENEMIES[u.kind] ? ENEMIES[u.kind].color : '#b46cff'; const big = u.big || u.structure;
      this.ring(u.x, u.y, col, big ? 1.6 : 0.9); this.debris(u.x, u.y, col, big ? 26 : 14);
      this.punch = Math.max(this.punch || 0, big ? 0.07 : 0.035); this.shake(big ? 9 : 4);
      if (big) this.flash(col, 0.16);
    } else this.shake(6);
  },

  drawOverlays(c) {
    UI.thShown = null; UI.owShown = null;
    const t = this.t;
    if (B.powerCut) { c.fillStyle = 'rgba(2,4,14,0.4)'; for (let i = 0; i < B.tiles.length; i++) { if (!B.tiles[i].inside) continue; const [ix, iy] = iso(i % B.W, (i / B.W) | 0); if (!this.inView(ix, iy)) continue; diamond(c, ix, iy, HW + 0.5, HH + 0.3); c.fill(); } }
    if (UI.padCursor && UI.hover && myTurn() && typeof Pad !== 'undefined' && Pad.on) { const [cx, cy] = iso(UI.hover[0], UI.hover[1]); diamond(c, cx, cy, HW - 2, HH - 1); c.strokeStyle = `rgba(255,255,255,${0.6 + Math.sin(t * 6) * 0.3})`; c.lineWidth = 2.5; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]); }
    if (typeof goalCells === 'function') for (const g of goalCells()) { const [ix, iy] = iso(g[0], g[1]); diamond(c, ix, iy, HW - 2, HH - 1); c.globalAlpha = 0.2; c.fillStyle = g[2]; c.fill(); c.globalAlpha = 0.55; c.strokeStyle = g[2]; c.lineWidth = 1.2; c.stroke(); c.globalAlpha = 1; }
    // evac zone
    if (B.evac && (B.mission.type !== 'sabotage' || B.relayDead)) {
      for (let y = B.evac.y - 1; y <= B.evac.y + 1; y++) for (let x = B.evac.x - 1; x <= B.evac.x + 1; x++) {
        if (!inb(x, y)) continue; const [ix, iy] = iso(x, y);
        diamond(c, ix, iy, HW - 2, HH - 1); c.fillStyle = `rgba(95,211,138,${0.16 + Math.sin(t * 3) * 0.05})`; c.fill();
        c.strokeStyle = 'rgba(95,211,138,0.55)'; c.lineWidth = 1.2; c.stroke();
      }
    }
    // mortar zones
    for (const m of B.mortars) for (let y = m.y - 2; y <= m.y + 2; y++) for (let x = m.x - 2; x <= m.x + 2; x++) {
      if (!inb(x, y) || dist(x, y, m.x, m.y) > 1.51) continue; const [ix, iy] = iso(x, y);
      diamond(c, ix, iy, HW - 1, HH - 0.5); c.fillStyle = `rgba(255,60,80,${0.22 + Math.sin(t * 6) * 0.1})`; c.fill();
      c.strokeStyle = 'rgba(255,80,100,0.8)'; c.lineWidth = 1.5; c.stroke();
    }
    for (const b of B.units) if (b.kind === 'burster' && b.alive && b.st.primed && B.visU.has(b.id)) for (let y = b.y - 2; y <= b.y + 2; y++) for (let x = b.x - 2; x <= b.x + 2; x++) {
      if (!inb(x, y) || dist(x, y, b.x, b.y) > 1.61) continue; const [ix, iy] = iso(x, y);
      diamond(c, ix, iy, HW - 1, HH - 0.5); c.fillStyle = `rgba(157,255,106,${0.18 + Math.sin(t * 8) * 0.1})`; c.fill(); c.strokeStyle = 'rgba(190,255,120,0.8)'; c.lineWidth = 1.5; c.stroke();
    }
    if (B.drop) { const [ix, iy] = iso(B.drop.x, B.drop.y); c.strokeStyle = `rgba(180,92,255,${0.6 + Math.sin(t * 5) * 0.3})`; c.lineWidth = 3; for (let r = 1; r <= 2; r++) { c.beginPath(); c.ellipse(ix, iy, HW * r * 1.3, HH * r * 1.3, 0, 0, TAU); c.stroke(); } }
    if (!B || !myTurn() || B.busy || B.over) return;
    const u = B.sel;
    // movement range
    if (u && u.ap > 0 && u.mob > 0 && (UI.mode === 'move' || UI.mode === 'breach')) {
      const RG = UI.getReach();
      if (RG) {
        const band = RG.band;
        for (const i of RG.tiles) {
          const x = i % B.W, y = (i / B.W) | 0; const [ix, iy] = iso(x, y); if (!this.inView(ix, iy)) continue;
          const b = band[i];
          diamond(c, ix, iy, HW - 1, HH - 0.5);
          c.fillStyle = b === 1 ? (UI.mode === 'breach' ? 'rgba(255,106,61,0.16)' : `rgba(${PAL.m1f},0.15)`) : `rgba(${PAL.m2f},0.11)`; c.fill();
          const edge = (dx, dy, x0, y0, x1, y1, col) => { c.strokeStyle = col; c.beginPath(); c.moveTo(ix + x0, iy + y0); c.lineTo(ix + x1, iy + y1); c.stroke(); };
          c.lineWidth = 2;
          const nb = (dx, dy) => inb(x + dx, y + dy) ? band[(y + dy) * B.W + x + dx] : 0;
          const col = b === 1 ? (UI.mode === 'breach' ? '#ff6a3d' : PAL.m1) : PAL.m2;
          if (nb(1, 0) !== b) edge(1, 0, HW, 0, 0, HH, col);
          if (nb(-1, 0) !== b) edge(-1, 0, 0, -HH, -HW, 0, col);
          if (nb(0, 1) !== b) edge(0, 1, -HW, 0, 0, HH, col);
          if (nb(0, -1) !== b) edge(0, -1, 0, -HH, HW, 0, col);
        }
        // hover path
        const h = UI.hover;
        if (h && inb(h[0], h[1])) {
          const hi = I(h[0], h[1]);
          if (band[hi]) {
            const path = buildPath(RG.R0, hi);
            c.strokeStyle = band[hi] === 1 ? (UI.mode === 'breach' ? '#ff9a7a' : '#8fd0ff') : '#ffe08a'; c.lineWidth = 3; c.setLineDash([6, 6]); c.lineDashOffset = -t * 30;
            c.beginPath(); let p = iso(u.x, u.y); c.moveTo(p[0], p[1]); for (const [x, y] of path) { p = iso(x, y); c.lineTo(p[0], p[1]); } c.stroke(); c.setLineDash([]);
            const [ix, iy] = iso(h[0], h[1]);
            diamond(c, ix, iy, HW - 4, HH - 2); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
            this.drawShields(c, h[0], h[1]);
            this.drawThreats(c, h[0], h[1]);
            const ow = UI.owRisk(path); UI.owShown = ow.length ? ow : null;
            for (const w of ow) {
              const [ox, oy] = iso(w.x, w.y); diamond(c, ox, oy, HW - 6, HH - 3); c.fillStyle = `rgba(${PAL.danger},${0.3 + Math.sin(t * 6) * 0.1})`; c.fill(); c.strokeStyle = `rgb(${PAL.danger})`; c.lineWidth = 2; c.stroke();
              const [ex, ey] = iso(w.o.rx, w.o.ry); c.strokeStyle = `rgba(${PAL.danger},0.9)`; c.lineWidth = 2; c.setLineDash([2, 4]); c.beginPath(); c.moveTo(ex, ey - 26); c.lineTo(ox, oy - 12); c.stroke(); c.setLineDash([]);
            }
          }
        }
      }
    }
    // tile targeting
    if (UI.mode === 'tile' && u && UI.hover) {
      const A = getAction(UI.act); const [hx, hy] = UI.hover;
      if (inb(hx, hy)) {
        const ok = A.validTile(u, hx, hy);
        const r = A.radiusFor ? A.radiusFor(u) : (A.radius || 0);
        for (let y = Math.floor(hy - r); y <= Math.ceil(hy + r); y++) for (let x = Math.floor(hx - r); x <= Math.ceil(hx + r); x++) {
          if (!inb(x, y) || dist(x, y, hx, hy) > r + 0.01) continue; const [ix, iy] = iso(x, y);
          diamond(c, ix, iy, HW - 1, HH - 0.5); c.fillStyle = ok ? 'rgba(255,140,60,0.30)' : 'rgba(255,60,60,0.22)'; c.fill();
          c.strokeStyle = ok ? 'rgba(255,170,90,0.9)' : 'rgba(255,80,80,0.7)'; c.lineWidth = 1.5; c.stroke();
        }
        const [ux, uy] = iso(u.x, u.y), [tx, ty] = iso(hx, hy);
        c.strokeStyle = ok ? 'rgba(255,200,140,0.7)' : 'rgba(255,90,90,0.5)'; c.setLineDash([4, 6]); c.lineWidth = 2;
        c.beginPath(); c.moveTo(ux, uy - 24); c.quadraticCurveTo((ux + tx) / 2, Math.min(uy, ty) - 80, tx, ty); c.stroke(); c.setLineDash([]);
      }
      const range = A.rangeFor ? A.rangeFor(u) : (UI.act === 'barrage' ? 14 : 4);
      const [ux, uy] = iso(u.x, u.y);
      c.strokeStyle = 'rgba(255,200,140,0.25)'; c.lineWidth = 2; c.beginPath(); c.ellipse(ux, uy, range * HW * 1.414, range * HH * 1.414, 0, 0, TAU); c.stroke();
    }
    // targeting line
    if (UI.mode === 'target' && u && UI.targets[UI.ti]) {
      const tg = UI.targets[UI.ti]; const [ux, uy] = iso(u.rx, u.ry), [tx, ty] = iso(tg.rx, tg.ry);
      const ally = tg.team === 'p';
      c.strokeStyle = ally ? 'rgba(95,211,138,0.7)' : 'rgba(255,80,90,0.75)'; c.lineWidth = 2; c.setLineDash([8, 6]); c.lineDashOffset = -t * 40;
      c.beginPath(); c.moveTo(ux, uy - 22); c.lineTo(tx, ty - 22); c.stroke(); c.setLineDash([]);
    }
  },
  drawThreats(c, x, y) {
    const th = UI.threats(x, y); UI.thShown = th; if (!th.length) return;
    const [tx, ty] = iso(x, y);
    for (const t of th) {
      const [ex, ey] = iso(t.e.rx, t.e.ry);
      const col = t.melee ? '#c88cff' : t.cov === 0 ? PAL.flank : t.cov === 1 ? PAL.half : PAL.full;
      c.strokeStyle = col; c.globalAlpha = t.cov === 2 && !t.melee ? 0.45 : 0.9; c.lineWidth = t.cov === 0 && !t.melee ? 2.6 : 1.6;
      c.setLineDash(t.melee ? [3, 5] : t.cov === 0 ? [] : [7, 5]);
      c.beginPath(); c.moveTo(ex, ey - 26); c.lineTo(tx, ty - 18); c.stroke();
    }
    c.globalAlpha = 1; c.setLineDash([]);
  },
  drawNight(c) {
    if (!this.nightCv) this.nightCv = document.createElement('canvas');
    const n = this.nightCv; if (n.width !== this.cv.width || n.height !== this.cv.height) { n.width = this.cv.width; n.height = this.cv.height; }
    const g = n.getContext('2d'); const d = this.dpr, z = this.cam.z;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, n.width, n.height);
    g.fillStyle = 'rgba(4,8,26,0.62)'; g.fillRect(0, 0, n.width, n.height);
    g.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a) => {
      const [sx, sy] = this.toScreen(x, y, 10); const rad = r * HW * z * d;
      const gr = g.createRadialGradient(sx * d, sy * d, 0, sx * d, sy * d, rad); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(sx * d, sy * d, rad, 0, TAU); g.fill();
    };
    for (const u of B.units) { if (!u.alive || u.gone) continue; if (u.team === mySide()) light(u.rx, u.ry, 4.5, 0.85); else if (B.visU.has(u.id)) light(u.rx, u.ry, 1.6, 0.5); }
    for (const f of this.fx) if (f.k === 'boom' || f.k === 'flash') light(f.x, f.y, f.k === 'boom' ? 3 : 1.4, 0.9);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(n, 0, 0); c.restore();
  },
  drawShields(c, x, y) {
    for (const [dx, dy, cov] of coverDirs(x, y)) {
      const [ix, iy] = iso(x + dx * 0.42, y + dy * 0.42);
      const hgt = cov === 2 ? 22 : 13;
      c.fillStyle = cov === 2 ? '#4fb3ff' : '#d6e4ea'; c.strokeStyle = '#0b1114'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(ix - 6, iy - hgt - 14); c.lineTo(ix + 6, iy - hgt - 14); c.lineTo(ix + 6, iy - hgt - 6); c.lineTo(ix, iy - hgt); c.lineTo(ix - 6, iy - hgt - 6); c.closePath(); c.fill(); c.stroke();
      if (cov === 1) { c.fillStyle = '#0b1114'; c.fillRect(ix - 6, iy - hgt - 14, 12, 4); }
    }
  },

  // Pixel look: only the parts of the scene that are interface (rings, shields, objective markers)
  drawSceneUI(c) {
    const t = this.t;
    for (const u of B.units) {
      if (u.gone || !u.alive) continue;
      const vis = u.team === mySide() || B.visU.has(u.id) || (u.team === 'n' && B.vis[I(u.x, u.y)]) || (u.structure && B.seen[I(u.x, u.y)]);
      if (!vis) continue; const [ix, iy] = iso(u.rx, u.ry); if (!this.inView(ix, iy)) continue;
      c.save(); c.translate(ix, iy);
      if (B.sel === u && myTurn()) { c.strokeStyle = `rgba(255,106,61,${0.7 + Math.sin(t * 5) * 0.3})`; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 0, 18, 9, 0, 0, TAU); c.stroke(); }
      else { c.strokeStyle = u.team === 'n' ? 'rgba(214,201,176,0.45)' : u.team === 'p' ? `rgba(${PAL.ring},0.45)` : `rgba(${PAL.ering},0.5)`; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, 0, u.big ? 21 : 14, u.big ? 10.5 : 7, 0, 0, TAU); c.stroke(); }
      if (UI.mode === 'target' && UI.targets[UI.ti] === u) { c.strokeStyle = u.team === 'p' ? '#5fd38a' : '#ff4d5e'; c.lineWidth = 2.5; c.setLineDash([5, 4]); c.lineDashOffset = t * 20; c.beginPath(); c.ellipse(0, 0, 21, 10.5, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
      if (u.elite || u.herald) { c.strokeStyle = `rgba(255,210,79,${(0.55 + Math.sin(t * 4 + u.id) * 0.25).toFixed(3)})`; c.lineWidth = u.herald ? 3 : 2; c.beginPath(); c.ellipse(0, 0, u.big || u.herald ? 27 : 17, u.big || u.herald ? 13.5 : 8.5, 0, 0, TAU); c.stroke(); }
      if (u.shield > 0) { c.strokeStyle = 'rgba(127,214,255,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -unitH(u) * 0.36, u.big ? 24 : 16, unitH(u) * 0.46, 0, 0, TAU); c.stroke(); }
      c.restore();
    }
    if (B.supply && B.seen[I(B.supply.x, B.supply.y)]) this.drawSupply(c, B.supply.x, B.supply.y);
    if (B.cache && !B.cache.taken && !B.cacheEvac) this.drawCache(c, B.cache.x, B.cache.y);
    if (B.evac && (B.mission.type !== 'sabotage' || B.relayDead)) this.drawBeacon(c, B.evac.x + 1, B.evac.y + 1);
  },
  drawScene(c) {
    const items = [];
    const focus = [];
    for (const u of B.units) if (u.team === mySide() && u.alive && !u.gone) focus.push([u.x, u.y]);
    if (UI.hover && (UI.mode === 'move' || UI.mode === 'breach' || UI.mode === 'tile')) focus.push(UI.hover);
    if (UI.mode === 'target' && UI.targets[UI.ti]) focus.push([UI.targets[UI.ti].x, UI.targets[UI.ti].y]);
    for (let y = 0; y < B.H; y++) for (let x = 0; x < B.W; x++) {
      const t = B.tiles[y * B.W + x]; if (!t.o || OBJ[t.o].flat) continue;
      const [ix, iy] = iso(x, y); if (!this.inView(ix, iy)) continue;
      items.push({ d: x + y, k: 0, x, y, t });
    }
    for (const u of B.units) {
      if (u.gone) continue;
      const vis = u.team === mySide() || B.visU.has(u.id) || (u.team === 'n' && B.vis[I(u.x, u.y)]) || (!u.alive && B.seen[I(u.x, u.y)]) || (u.structure && B.seen[I(u.x, u.y)]);
      if (!vis) continue;
      const [ix, iy] = iso(u.rx, u.ry); if (!this.inView(ix, iy)) continue;
      items.push({ d: u.rx + u.ry + 0.02 + (u.alive ? 0.01 : 0), k: 1, u });
    }
    if (B.supply && B.seen[I(B.supply.x, B.supply.y)]) items.push({ d: B.supply.x + B.supply.y + 0.015, k: 4, x: B.supply.x, y: B.supply.y });
    if (B.cache && !B.cache.taken && !B.cacheEvac) items.push({ d: B.cache.x + B.cache.y + 0.015, k: 2, x: B.cache.x, y: B.cache.y });
    if (B.evac && (B.mission.type !== 'sabotage' || B.relayDead)) items.push({ d: B.evac.x + B.evac.y + 1.5, k: 3, x: B.evac.x + 1, y: B.evac.y + 1 });
    items.sort((a, b) => a.d - b.d || a.k - b.k);
    for (const it of items) {
      if (it.k === 0) {
        const i = it.y * B.W + it.x; const kk = B.vis[i] ? 1 : B.seen[i] ? 0.62 : 0.45;
        const ob = OBJ[it.t.o]; let alpha = 1;
        if (ob.h >= 26) for (const f of focus) { const dd = (it.x + it.y) - (f[0] + f[1]); if (dd >= 1 && dd <= 3 && Math.abs((it.x - it.y) - (f[0] - f[1])) <= 1) { alpha = 0.32; break; } }
        this.drawObjCached(c, it.t, it.x, it.y, kk, alpha);
      } else if (it.k === 1) this.drawUnit(c, it.u);
      else if (it.k === 2) this.drawCache(c, it.x, it.y);
      else if (it.k === 4) this.drawSupply(c, it.x, it.y);
      else this.drawBeacon(c, it.x, it.y);
    }
  },

  // ----- pre-drawn images (sprites): each object or idle unit is drawn once and then copied every frame -----
  spriteReset() { this.objCache = new Map(); this.unitCache = new Map(); this.spriteScale = Math.min(2.5, (this.dpr || 1) * 1.25); },
  makeSprite(w, h, ox, oy, draw) {
    const S = this.spriteScale || 1.25; const cv = document.createElement('canvas'); cv.width = Math.ceil(w * S); cv.height = Math.ceil(h * S);
    const g = cv.getContext('2d'); g.scale(S, S); g.translate(ox, oy); draw(g); return { cv, w, h, ox, oy };
  },
  drawObjCached(c, t, x, y, k, alpha) {
    const o = t.o; const live = o === 'console' || o === 'crystal' || o === 'shard' || o === 'water';
    if (live || !this.objCache) { c.globalAlpha = alpha; this.drawObj(c, t, x, y, k); c.globalAlpha = 1; return; }
    const key = o + '|' + (t.v || 0) + '|' + k.toFixed(2) + '|' + (t.hp < OBJ[o].hp ? 1 : 0);
    let sp = this.objCache.get(key);
    const [cx, cy] = iso(x, y);
    if (!sp) {
      if (this.objCache.size > 260) this.objCache.clear();
      sp = this.makeSprite(HW * 2 + 24, 124, HW + 12, 104, g => { g.translate(-cx, -cy); this.drawObj(g, t, x, y, k); });
      this.objCache.set(key, sp);
    }
    c.globalAlpha = alpha; c.drawImage(sp.cv, cx - sp.ox, cy - sp.oy, sp.w, sp.h); c.globalAlpha = 1;
  },
  // idle units: four poses of their breathing loop, drawn once per look
  unitKey(u, k) {
    const w = u.weapon || {}, L = u.look || {}, m = w.mods || {};
    return [u.kind, u.cls || '', u.armorTier || 0, u.skin || '', L.head, L.hair, L.tint, L.accent, w.fam || '', w.tier || 0, m.optic || '', m.mag || '', u.carry ? 1 : 0, u.st.hunker ? 1 : 0, u.st.primed ? 1 : 0, k.toFixed(2)].join('|');
  },
  drawBodyCached(c, u, k) {
    const now = performance.now();
    const live = !this.unitCache || u.moving || (u.hitT && now - u.hitT < 220) || ['heart', 'relay', 'core', 'truck', 'drone'].includes(u.kind) || Settings.reduceMotion === 'x';
    if (live) return this.drawBody(c, u, k);
    const ph = Math.floor(((this.t * 2 + u.id) / TAU) * 4) & 3;
    const key = this.unitKey(u, k) + '|' + ph;
    let sp = this.unitCache.get(key);
    if (!sp) {
      if (this.unitCache.size > 300) this.unitCache.clear();
      const keepT = this.t; this.t = (ph * TAU / 4 + TAU * 8 - u.id) / 2;
      sp = this.makeSprite(150, 190, 75, 160, g => this.drawBody(g, u, k));
      this.t = keepT; this.unitCache.set(key, sp);
    }
    c.drawImage(sp.cv, -sp.ox, -sp.oy, sp.w, sp.h);
  },

  // ----- objects -----
  box(c, cx, cy, hw, hh, h, top, left, right, b = 0) {
    cy -= b;
    c.fillStyle = left; c.beginPath(); c.moveTo(cx - hw, cy); c.lineTo(cx, cy + hh); c.lineTo(cx, cy + hh - h); c.lineTo(cx - hw, cy - h); c.closePath(); c.fill();
    c.fillStyle = right; c.beginPath(); c.moveTo(cx, cy + hh); c.lineTo(cx + hw, cy); c.lineTo(cx + hw, cy - h); c.lineTo(cx, cy + hh - h); c.closePath(); c.fill();
    c.fillStyle = top; diamond(c, cx, cy - h, hw, hh); c.fill();
    if (hw > 8 && h > 5) {
      c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.11)'; c.beginPath(); c.moveTo(cx - hw, cy - h); c.lineTo(cx, cy - h - hh); c.lineTo(cx + hw, cy - h); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.24)'; c.beginPath(); c.moveTo(cx, cy + hh); c.lineTo(cx, cy + hh - h); if (!b) { c.moveTo(cx - hw, cy); c.lineTo(cx, cy + hh); c.lineTo(cx + hw, cy); } c.stroke();
    }
  },
  drawObj(c, t, x, y, k) {
    const [cx, cy] = iso(x, y); const v = t.v || 0;
    const bio = BIOMES[B.mission.biome] || BIOMES.urban;
    const B3 = (col, hw, hh, h, b = 0) => this.box(c, cx, cy, hw, hh, h, sh(col, k * 1.18), sh(col, k * 0.78), sh(col, k * 0.95), b);
    const dmg = t.hp < OBJ[t.o].hp;
    switch (t.o) {
      case 'wall': { B3(bio.wall, HW, HH, 46); const ga = c.globalAlpha; c.globalAlpha = ga * 0.18; c.fillStyle = '#ffffff'; diamond(c, cx, cy - 46, HW - 4, HH - 2); c.fill(); c.globalAlpha = ga; break; }
      case 'window': {
        B3(bio.wall, HW, HH, 14);
        const ga = c.globalAlpha;
        c.globalAlpha = ga * 0.38; c.fillStyle = sh('#8fc7e0', k);
        c.beginPath(); c.moveTo(cx - HW, cy - 14); c.lineTo(cx, cy + HH - 14); c.lineTo(cx, cy + HH - 40); c.lineTo(cx - HW, cy - 40); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(cx, cy + HH - 14); c.lineTo(cx + HW, cy - 14); c.lineTo(cx + HW, cy - 40); c.lineTo(cx, cy + HH - 40); c.closePath(); c.fill();
        c.globalAlpha = ga; B3(bio.wall, HW, HH, 6, 40);
        c.strokeStyle = sh('#1c2327', k); c.lineWidth = 2; c.beginPath(); c.moveTo(cx - HW / 2, cy + HH / 2 - 14); c.lineTo(cx - HW / 2, cy + HH / 2 - 40); c.moveTo(cx + HW / 2, cy + HH / 2 - 14); c.lineTo(cx + HW / 2, cy + HH / 2 - 40); c.stroke();
        break;
      }
      case 'lowwall': B3('#7b8184', HW - 2, HH - 1, 14); break;
      case 'thinwall': { B3('#9a8a6a', HW - 7, HH - 3.5, 40); c.strokeStyle = sh('#5e5240', k); c.lineWidth = 1; c.beginPath(); for (const f of [0.25, 0.5, 0.75]) { c.moveTo(cx - (HW - 7) + f * (HW - 7), cy + f * (HH - 3.5)); c.lineTo(cx - (HW - 7) + f * (HW - 7), cy + f * (HH - 3.5) - 40); c.moveTo(cx + f * (HW - 7), cy + (HH - 3.5) - f * (HH - 3.5)); c.lineTo(cx + f * (HW - 7), cy + (HH - 3.5) - f * (HH - 3.5) - 40); } c.stroke(); break; }
      case 'sandbag': B3('#9a8a63', HW - 4, HH - 2, 15); c.strokeStyle = sh('#5e5238', k); c.lineWidth = 1; c.beginPath(); c.moveTo(cx - HW + 6, cy - 8); c.lineTo(cx, cy + HH - 10); c.lineTo(cx + HW - 6, cy - 8); c.stroke(); break;
      case 'fence': {
        const col = '#7a5a3a';
        for (const [px, py] of [[-HW + 7, 0], [HW - 7, 0], [0, HH - 3], [0, -HH + 3]]) this.box(c, cx + px, cy + py, 2.6, 1.3, 18, sh(col, k * 1.1), sh(col, k * 0.7), sh(col, k * 0.9));
        B3(col, HW - 5, HH - 2.5, 3, 6); B3(col, HW - 5, HH - 2.5, 3, 13); break;
      }
      case 'log': B3('#5e4630', HW - 6, HH - 3, 12); c.fillStyle = sh('#b08a5a', k); c.beginPath(); c.ellipse(cx + HW - 8, cy - 4, 4, 6, 0, 0, TAU); c.fill(); break;
      case 'crate': B3('#8a6a40', 19, 9.5, 22); c.strokeStyle = sh('#4a3820', k); c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 19, cy - 22); c.lineTo(cx, cy + 9.5); c.moveTo(cx - 19, cy); c.lineTo(cx, cy + 9.5 - 22); c.stroke(); break;
      case 'hay': B3('#c7a24e', 20, 10, 20); break;
      case 'console': B3('#2e3940', 17, 8.5, 22); c.fillStyle = `rgba(80,220,255,${0.55 * k + Math.sin(this.t * 3 + x) * 0.1})`; diamond(c, cx, cy - 22, 12, 6); c.fill(); break;
      case 'car': { const cols = ['#7d2f2f', '#2f4e7d', '#6b6b62']; const col = cols[v % 3]; B3(col, HW - 3, HH - 1.5, 14); B3('#22292e', 19, 9.5, 11, 14); c.fillStyle = sh('#ffd27a', k * 0.8); c.fillRect(cx + HW - 10, cy - 6, 4, 3); if (dmg) { c.fillStyle = 'rgba(30,30,30,0.6)'; circ(c, cx, cy - 34, 7); } break; }
      case 'barrel': { const col = '#b83a2a'; c.fillStyle = sh(col, k * 0.8); c.fillRect(cx - 9, cy - 20, 18, 20); c.beginPath(); c.ellipse(cx, cy, 9, 4.5, 0, 0, Math.PI); c.fill(); c.fillStyle = sh(col, k * 1.15); c.beginPath(); c.ellipse(cx, cy - 20, 9, 4.5, 0, 0, TAU); c.fill(); c.fillStyle = sh('#ffcc4d', k); c.fillRect(cx - 9, cy - 13, 18, 3); break; }
      case 'container': { const cols = ['#8e3b2b', '#2b6e74', '#a67c2e']; const col = cols[v % 3]; B3(col, HW - 1, HH - 0.5, 44); c.strokeStyle = sh(col, k * 0.6); c.lineWidth = 1.2; c.beginPath(); for (let i = 1; i < 6; i++) { const f = i / 6; c.moveTo(cx - HW + 1 + f * (HW - 1), cy + f * (HH - 0.5)); c.lineTo(cx - HW + 1 + f * (HW - 1), cy + f * (HH - 0.5) - 44); c.moveTo(cx + f * (HW - 1), cy + HH - 0.5 - f * (HH - 0.5)); c.lineTo(cx + f * (HW - 1), cy + HH - 0.5 - f * (HH - 0.5) - 44); } c.stroke(); break; }
      case 'tree': {
        c.fillStyle = sh('#4a3626', k); c.fillRect(cx - 3, cy - 26, 6, 26);
        const g = ['#2f5a32', '#3a6b3a', '#294d2c'][v % 3];
        if (B.mission.biome === 'desert') { c.fillStyle = sh('#6b7a3a', k); }
        c.fillStyle = sh(g, k * 0.85); circ(c, cx - 7, cy - 34, 15); c.fillStyle = sh(g, k); circ(c, cx + 6, cy - 40, 14); c.fillStyle = sh(g, k * 1.2); circ(c, cx - 1, cy - 52, 12);
        break;
      }
      case 'rock': { const col = '#6b6a66'; c.fillStyle = sh(col, k * 0.75); poly(c, [cx - 26, cy, cx - 18, cy - 26, cx - 2, cy - 33, cx, cy + 12]); c.fill(); c.fillStyle = sh(col, k * 0.95); poly(c, [cx, cy + 12, cx - 2, cy - 33, cx + 16, cy - 28, cx + 26, cy - 2]); c.fill(); c.fillStyle = sh(col, k * 1.2); poly(c, [cx - 18, cy - 26, cx - 6, cy - 36, cx + 10, cy - 34, cx + 16, cy - 28, cx - 2, cy - 33]); c.fill(); break; }
      case 'stone': { const col = '#76736c'; c.fillStyle = sh(col, k * 0.8); poly(c, [cx - 18, cy, cx - 12, cy - 13, cx, cy - 16, cx, cy + 8]); c.fill(); c.fillStyle = sh(col, k * 1.05); poly(c, [cx, cy + 8, cx, cy - 16, cx + 13, cy - 12, cx + 18, cy]); c.fill(); break; }
      case 'crystal': case 'shard': {
        const big = t.o === 'crystal'; const hh = big ? 58 : 24; const col = ['#7b3fb8', '#a04fd0', '#5d35a8'][v % 3];
        c.fillStyle = sh(col, k * 0.7); poly(c, [cx - 12, cy, cx - 4, cy - hh, cx + 2, cy + 4]); c.fill();
        c.fillStyle = sh(col, k * 1.1); poly(c, [cx + 2, cy + 4, cx - 4, cy - hh, cx + 12, cy - 2]); c.fill();
        c.fillStyle = sh(col, k * 0.9); poly(c, [cx + 6, cy, cx + 14, cy - hh * 0.55, cx + 18, cy - 2]); c.fill();
        c.fillStyle = sh(col, k * 1.3); poly(c, [cx - 16, cy - 2, cx - 18, cy - hh * 0.45, cx - 9, cy - 1]); c.fill();
        if (k > 0.9) { c.fillStyle = `rgba(230,170,255,${0.25 + Math.sin(this.t * 2 + x + y) * 0.12})`; circ(c, cx - 3, cy - hh * 0.6, big ? 6 : 3); }
        break;
      }
      case 'barricade': case 'barricade2': {
        const h2 = t.o === 'barricade2' ? 28 : 18; B3('#3d4448', HW - 5, HH - 2.5, h2);
        c.strokeStyle = sh('#ffcc4d', k); c.lineWidth = 3; c.beginPath();
        for (let i = 0; i < 3; i++) { const f = 0.2 + i * 0.3; c.moveTo(cx - (HW - 5) + f * (HW - 5), cy + f * (HH - 2.5) - 3); c.lineTo(cx - (HW - 5) + (f + 0.12) * (HW - 5), cy + (f + 0.12) * (HH - 2.5) - h2 + 3); }
        c.stroke(); if (t.o === 'barricade2') { c.fillStyle = sh('#3fd0c0', k); diamond(c, cx, cy - h2, 8, 4); c.fill(); }
        break;
      }
      default: B3('#777777', HW - 4, HH - 2, 16);
    }
    if (dmg && t.o !== 'car') { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 6, cy - 6); c.lineTo(cx, cy - 12); c.lineTo(cx + 4, cy - 8); c.lineTo(cx + 9, cy - 15); c.stroke(); }
  },
  drawCache(c, x, y) {
    const [cx, cy] = iso(x, y); const k = B.vis[I(x, y)] ? 1 : 0.6;
    const g = 0.5 + Math.sin(this.t * 4) * 0.25;
    c.fillStyle = `rgba(95,211,138,${0.25 * g})`; c.beginPath(); c.ellipse(cx, cy, 22, 11, 0, 0, TAU); c.fill();
    this.box(c, cx, cy, 11, 5.5, 12, sh('#5c6a70', k * 1.2), sh('#3a454a', k), sh('#4a565c', k));
    c.fillStyle = `rgba(120,255,170,${g})`; c.fillRect(cx - 4, cy - 10, 8, 2);
    c.strokeStyle = `rgba(95,211,138,${g})`; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy - 14); c.lineTo(cx, cy - 34 - Math.sin(this.t * 3) * 3); c.stroke();
  },
  drawSupply(c, x, y) {
    const [cx, cy] = iso(x, y); const g = 0.5 + Math.sin(this.t * 4) * 0.25;
    c.fillStyle = `rgba(79,179,255,${(0.22 * g).toFixed(3)})`; c.beginPath(); c.ellipse(cx, cy, 22, 11, 0, 0, TAU); c.fill();
    this.box(c, cx, cy, 12, 6, 13, sh('#3a6ea0', 1.15), sh('#24486c', 1), sh('#2e5a86', 1));
    c.fillStyle = '#f2f2f2'; c.fillRect(cx - 2, cy - 12, 4, 7); c.fillRect(cx - 5, cy - 10, 10, 3);
    c.strokeStyle = `rgba(79,179,255,${g.toFixed(3)})`; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy - 15); c.lineTo(cx, cy - 36 - Math.sin(this.t * 3) * 3); c.stroke();
  },
  drawBeacon(c, x, y) {
    const [cx, cy] = iso(x - 1, y - 1);
    c.fillStyle = '#2b3236'; c.fillRect(cx - 2, cy - 60, 4, 60);
    const g = 0.6 + Math.sin(this.t * 5) * 0.4;
    c.fillStyle = `rgba(95,211,138,${g})`; circ(c, cx, cy - 62, 5);
    c.fillStyle = '#5fd38a'; poly(c, [cx + 2, cy - 58, cx + 22, cy - 52, cx + 2, cy - 46]); c.fill();
  },

  // ----- units -----
  drawUnit(c, u) {
    const [ix, iy] = iso(u.rx, u.ry); const t = this.t;
    const k = u.alive ? 1 : 0.55;
    c.save(); c.translate(ix, iy);
    // selection / target rings
    if (u.alive && B.sel === u && myTurn()) { c.strokeStyle = `rgba(255,106,61,${0.7 + Math.sin(t * 5) * 0.3})`; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 0, 18, 9, 0, 0, TAU); c.stroke(); }
    if (u.alive && UI.mode === 'target' && UI.targets[UI.ti] === u) { c.strokeStyle = u.team === 'p' ? '#5fd38a' : '#ff4d5e'; c.lineWidth = 2.5; c.setLineDash([5, 4]); c.lineDashOffset = t * 20; c.beginPath(); c.ellipse(0, 0, 21, 10.5, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
    // shadow
    c.fillStyle = 'rgba(0,0,0,0.32)'; c.beginPath(); c.ellipse(4, 2, u.big ? 24 : 13, u.big ? 11 : 6.5, 0.2, 0, TAU); c.fill();
    if (!u.alive) {
      const age = u.deathT ? (performance.now() - u.deathT) * gameSpeed() : 1e9;
      if (age < 700 && !Settings.reduceMotion && !u.structure) {
        const k = age / 700, e = u.team === 'e'; c.save(); c.globalAlpha = 1 - k * (e ? 0.9 : 0.35);
        c.translate(0, k * (e ? 6 : 2)); c.rotate((u.face || 1) * k * k * (e ? 0.35 : 1.25)); c.scale(u.face || 1, 1 - k * (e ? 0.5 : 0.15));
        this.drawBody(c, u, 1 - k * 0.4); c.restore();
        if (k > 0.5) { c.globalAlpha = (k - 0.5) * 2; this.drawCorpse(c, u); c.globalAlpha = 1; }
        c.restore(); return;
      }
      this.drawCorpse(c, u); c.restore(); return;
    }
    if (u.elite || u.herald) { c.strokeStyle = `rgba(255,210,79,${(0.55 + Math.sin(this.t * 4 + u.id) * 0.25).toFixed(3)})`; c.lineWidth = u.herald ? 3 : 2; c.beginPath(); c.ellipse(0, 0, u.big || u.herald ? 27 : 17, u.big || u.herald ? 13.5 : 8.5, 0, 0, TAU); c.stroke(); }
    if (B.sel !== u || !myTurn()) { c.strokeStyle = u.team === 'n' ? 'rgba(214,201,176,0.6)' : u.team === 'p' ? `rgba(${PAL.ring},0.55)` : `rgba(${PAL.ering},0.6)`; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, 0, u.big ? 21 : 14, u.big ? 10.5 : 7, 0, 0, TAU); c.stroke(); }
    if (u.kbT) { const a = (performance.now() - u.kbT) / 220; if (a < 1) c.translate(u.kbx * (1 - a) * 5, u.kby * (1 - a) * 2.5); else u.kbT = 0; }
    const hitFlash = u.hitT && performance.now() - u.hitT < 160;
    c.scale(u.face || 1, 1);
    if (u.herald) c.scale(1.3, 1.3);
    this.drawBodyCached(c, u, k);
    if (u.shield > 0) { c.strokeStyle = 'rgba(127,214,255,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -unitH(u) * 0.36, u.big ? 24 : 16, unitH(u) * 0.46, 0, 0, TAU); c.stroke(); }
    if (hitFlash) { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(0, -22, 14, 24, 0, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
    c.restore();
  },
  drawBody(c, u, k) {
    const kind = u.kind;
    if (kind === 'soldier' || kind === 'vip' || kind === 'civ') this.drawSoldier(c, u, k);
    else if (kind === 'turret') this.drawTurret(c, u, k);
    else if (kind === 'thrall') this.drawThrall(c, u, k);
    else if (kind === 'gnat') this.drawGnat(c, u, k);
    else if (kind === 'lurker') this.drawLurker(c, u, k);
    else if (kind === 'warden') this.drawWarden(c, u, k);
    else if (kind === 'shrike') this.drawShrike(c, u, k);
    else if (kind === 'cantor') this.drawCantor(c, u, k);
    else if (kind === 'colossus') this.drawColossus(c, u, k);
    else if (kind === 'shardling') this.drawShardling(c, u, k);
    else if (kind === 'burster') this.drawBurster(c, u, k);
    else if (kind === 'weaver') this.drawWeaver(c, u, k);
    else if (kind === 'watcher') this.drawWatcher(c, u, k);
    else if (kind === 'wraith') this.drawWraith(c, u, k);
    else if (kind === 'siren') this.drawSiren(c, u, k);
    else if (kind === 'ravager') this.drawRavager(c, u, k);
    else if (kind === 'matron') this.drawMatron(c, u, k);
    else if (kind === 'relay') this.drawRelay(c, u, k);
    else if (kind === 'truck') this.drawTruck(c, u, k);
    else if (kind === 'core') this.drawCore(c, u, k);
    else if (kind === 'heart') this.drawHeart(c, u, k);
    else if (kind === 'drone') this.drawDrone(c, u, k);
  },
  drawCorpse(c, u) {
    const col = u.team === 'p' ? (u.kind === 'vip' ? '#3b6ea8' : ARMORS[u.armorTier || 0].col) : (ENEMIES[u.kind] ? ENEMIES[u.kind].color : '#777');
    if (u.structure || u.kind === 'truck') { c.fillStyle = sh(col, 0.35); poly(c, [-20, 0, -8, -10, 10, -6, 20, 2, 4, 8]); c.fill(); return; }
    c.fillStyle = u.team === 'e' ? 'rgba(70,20,80,0.45)' : 'rgba(90,15,15,0.45)'; c.beginPath(); c.ellipse(3, 1, 14, 6, 0, 0, TAU); c.fill();
    c.fillStyle = sh(col, 0.45); c.beginPath(); c.ellipse(0, -3, 13, 5, -0.2, 0, TAU); c.fill();
    c.fillStyle = sh(u.skin || col, 0.45); circ(c, 12, -5, 4);
  },
  drawGun(c, w, by, k) {
    const f = w.fam; c.fillStyle = sh('#1b1f22', k);
    if (f === 'pistol') { rr(c, 2, -24 + by, 9, 3.2, 1); rr(c, 3, -22 + by, 2.6, 4, 1); return; }
    if (f === 'blade') { c.fillStyle = sh('#c9d3d6', k); poly(c, [2, -24 + by, 22, -27 + by, 23, -25.5 + by, 2, -22 + by]); c.fill(); c.fillStyle = sh('#2a3036', k); rr(c, -2, -24.5 + by, 5, 3, 1); return; }
    if (f === 'shotgun') { rr(c, 0, -25 + by, 17, 4.5, 1.5); c.fillStyle = sh('#5a4330', k); rr(c, -4, -24 + by, 6, 4, 1.5); }
    else if (f === 'longrifle') { rr(c, -4, -25 + by, 31, 3, 1); rr(c, 6, -28.5 + by, 9, 2.6, 1); }
    else if (f === 'cannon') { rr(c, -4, -28 + by, 25, 7, 2.5); c.fillStyle = sh('#3a3f44', k); rr(c, 2, -22 + by, 7, 6, 1.5); }
    else { rr(c, -1, -25 + by, 20, 3.5, 1); rr(c, 4, -22.5 + by, 3, 4, 1); }
    if (w.tier > 0) { c.fillStyle = w.tier === 2 ? '#ff8a4d' : '#79dcff'; c.fillRect(2, -24.6 + by + (f === 'cannon' ? -1 : 0), f === 'longrifle' ? 22 : 13, 1.3); }
    const md = w.mods || {};
    if (md.optic && f !== 'longrifle') { const top = f === 'cannon' ? -30.5 : -28.4; c.fillStyle = sh('#2a3036', k); rr(c, 4, top + by, 8, 3.4, 1); c.fillStyle = md.optic === 'seeker' ? '#c88cff' : '#79dcff'; c.fillRect(11, top + 0.9 + by, 1.4, 1.6); }
    if (md.mag) { c.fillStyle = sh('#2a3036', k); if (md.mag === 'drum') circ(c, 9, -20.3 + by, 2.8); else rr(c, 7, -22 + by, 4, md.mag === 'twin' ? 6 : 4.5, 1); }
  },
  drawSoldier(c, u, k) {
    const t = this.t; const vip = u.kind === 'vip' || u.kind === 'civ'; const civ = u.kind === 'civ';
    const cls = vip ? null : (CLASSES[u.cls] || CLASSES.recruit);
    const L = u.look || null; const base = ARMORS[u.armorTier || 0].col;
    const acc = civ ? '#d6c9b0' : vip ? '#ffd24f' : (L && LOOK.accents[L.accent]) || cls.color; const arm = civ ? ['#7d6e60', '#5e6b7a', '#7a5a5a'][u.id % 3] : vip ? '#3b6ea8' : (L && LOOK.tints[L.tint]) ? mixHex(base, LOOK.tints[L.tint], 0.75) : base;
    const walk = u.moving ? Math.sin(t * 16 + u.id) : 0;
    const bob = u.moving ? Math.abs(walk) * 1.3 : Math.sin(t * 2 + u.id) * 0.5;
    const hn = u.st.hunker ? 5 : 0; c.translate(0, hn);
    c.fillStyle = sh('#262b2e', k); rr(c, -6 + walk * 2.5, -15, 5, 15, 2); rr(c, 1 - walk * 2.5, -15, 5, 15, 2);
    c.fillStyle = sh('#15181a', k); rr(c, -7 + walk * 2.5, -3, 7, 3, 1); rr(c, 0 - walk * 2.5, -3, 7, 3, 1);
    if (!vip) { c.fillStyle = sh('#3a4232', k); rr(c, -13, -31 - bob, 6, 14, 2); }
    c.fillStyle = sh(arm, k); rr(c, -8, -32 - bob, 16, 19, 4);
    c.fillStyle = sh(acc, k); c.fillRect(-8, -27 - bob, 16, vip ? 1.5 : 3);
    if (!vip) { c.fillStyle = sh(arm, k * 1.25); rr(c, -9.5, -33 - bob, 7, 6, 2); }
    c.fillStyle = sh(u.skin || '#d49a6a', k); circ(c, 1, -37 - bob, 5.2);
    if (vip) { c.fillStyle = sh('#2a1d14', k); c.beginPath(); c.arc(1, -38.5 - bob, 5.4, Math.PI, 0); c.fill(); }
    else {
      const head = L ? (typeof HEAD2D !== "undefined" ? HEAD2D[L.head] || 0 : L.head) : 0; const hairC = LOOK.hair[(L ? L.hair : u.id || 0) % LOOK.hair.length];
      if (head === 1) { // field cap
        c.fillStyle = sh(hairC, k); c.beginPath(); c.arc(1, -37.2 - bob, 5.4, Math.PI * 0.85, Math.PI * 1.3); c.fill();
        c.fillStyle = sh(arm, k * 0.8); c.beginPath(); c.arc(1, -39 - bob, 5.7, Math.PI, 0); c.fill(); c.fillRect(1, -39.6 - bob, 8.6, 1.9);
        c.fillStyle = sh(acc, k); c.fillRect(-2.5, -43.2 - bob, 3.4, 1.5);
      } else if (head === 2) { // hood and mask
        c.fillStyle = sh('#262b2f', k); circ(c, 0.5, -37.6 - bob, 6.6);
        c.fillStyle = sh(u.skin || '#d49a6a', k); c.fillRect(2.4, -39.6 - bob, 4.4, 3.4);
        c.fillStyle = sh(acc, k); c.fillRect(2.4, -40 - bob, 4.4, 1.2);
      } else if (head === 3) { // bare head
        c.fillStyle = sh(hairC, k); c.beginPath(); c.arc(1, -38.3 - bob, 5.5, Math.PI * 1.0, Math.PI * 1.97); c.fill(); c.fillRect(-4.6, -38.8 - bob, 3.4, 4.6);
      } else { // helmet with visor
        c.fillStyle = sh(mixHex('#2d3833', arm, 0.3), k); c.beginPath(); c.arc(1, -38 - bob, 6, Math.PI * 1.02, Math.PI * 1.98); c.fill(); c.fillRect(-5, -39 - bob, 12, 2.2);
        c.fillStyle = sh(acc, k); c.fillRect(3, -37.5 - bob, 4.5, 1.8);
      }
    }
    if (u.carry) { c.fillStyle = sh('#5c6a70', k); rr(c, -15, -24 - bob, 7, 9, 1.5); c.fillStyle = '#7dffb0'; c.fillRect(-14, -21 - bob, 5, 1.5); }
    if (u.weapon) this.drawGun(c, u.weapon, -bob, k);
    c.fillStyle = sh(arm, k * 0.9); rr(c, -1, -26 - bob, 9, 4, 2);
  },
  drawDrone(c, u, k) {
    const t = this.t; const h = -26 + Math.sin(t * 3 + u.id) * 1.5;
    c.strokeStyle = sh('#3a444a', k); c.lineWidth = 2; c.beginPath(); c.moveTo(-11, h - 2); c.lineTo(11, h - 2); c.moveTo(-11, h - 2); c.lineTo(-11, h - 5); c.moveTo(11, h - 2); c.lineTo(11, h - 5); c.stroke();
    c.fillStyle = sh('#4a565c', k); rr(c, -6, h - 5, 12, 7, 2.5); c.fillStyle = sh('#2a3136', k); rr(c, -3, h + 1, 6, 3, 1);
    c.fillStyle = '#9fe870'; c.fillRect(2, h - 3, 3, 2);
    for (const rx of [-11, 11]) { c.fillStyle = `rgba(200,225,235,${(0.32 + Math.sin(t * 40 + rx) * 0.14).toFixed(3)})`; c.beginPath(); c.ellipse(rx, h - 6, 7, 1.7, 0, 0, TAU); c.fill(); }
  },
  drawTurret(c, u, k) {
    c.strokeStyle = sh('#2a3236', k); c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(-9, 0); c.moveTo(0, -12); c.lineTo(9, 0); c.moveTo(0, -12); c.lineTo(2, 3); c.stroke();
    c.fillStyle = sh('#4a5a5e', k); rr(c, -8, -24, 16, 12, 3);
    c.fillStyle = sh('#1b1f22', k); rr(c, 4, -21, 16, 4, 1.5);
    c.fillStyle = `rgba(63,208,192,${0.6 + Math.sin(this.t * 4) * 0.3})`; circ(c, -2, -18, 2.4);
  },
  drawThrall(c, u, k) {
    const t = this.t; const col = '#8f78b5'; const walk = u.moving ? Math.sin(t * 14 + u.id) : 0; const br = Math.sin(t * 3 + u.id) * 0.8;
    c.fillStyle = sh('#3d3150', k); rr(c, -6 + walk * 3, -14, 4, 14, 2); rr(c, 1 - walk * 3, -14, 4, 14, 2);
    c.save(); c.translate(1, -20 + br); c.rotate(0.45); c.fillStyle = sh(col, k * 0.9); c.beginPath(); c.ellipse(0, 0, 7, 11, 0, 0, TAU); c.fill(); c.restore();
    c.fillStyle = sh('#6e5a8e', k); c.beginPath(); c.ellipse(-2, -24 + br, 5, 3, 0.4, 0, TAU); c.fill();
    c.fillStyle = sh(col, k * 1.1); circ(c, 9, -27 + br, 4.6);
    c.fillStyle = `rgba(240,200,255,${0.8 * k})`; c.fillRect(10, -28.5 + br, 3, 1.4);
    c.strokeStyle = sh(col, k * 0.8); c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(5, -24 + br); c.lineTo(13, -16 + br + walk * 2); c.lineTo(17, -9); c.stroke();
    c.strokeStyle = sh('#e9dcff', k); c.lineWidth = 1.2; c.beginPath(); c.moveTo(17, -9); c.lineTo(21, -7); c.moveTo(17, -9); c.lineTo(20, -4); c.stroke(); c.lineCap = 'butt';
  },
  drawGnat(c, u, k) {
    const t = this.t; const hgt = 26 + Math.sin(t * 4 + u.id) * 3;
    c.fillStyle = sh('#2a2433', k); poly(c, [-13, -hgt, 0, -hgt - 7, 13, -hgt, 0, -hgt + 7]); c.fill();
    c.fillStyle = sh('#463a58', k); poly(c, [-13, -hgt, 0, -hgt - 7, 0, -hgt + 1]); c.fill();
    const fl = Math.sin(t * 40 + u.id) * 0.5 + 0.5;
    c.strokeStyle = `rgba(200,140,255,${0.3 + fl * 0.4})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-8, -hgt - 3); c.lineTo(-18, -hgt - 9 - fl * 3); c.moveTo(8, -hgt - 3); c.lineTo(18, -hgt - 9 - fl * 3); c.stroke();
    c.fillStyle = `rgba(210,150,255,${0.8 * k})`; circ(c, 3, -hgt, 3.2);
    c.fillStyle = 'rgba(210,150,255,0.18)'; circ(c, 3, -hgt, 7);
  },
  drawLurker(c, u, k) {
    const t = this.t; const col = '#3e5d66'; const walk = u.moving ? Math.sin(t * 16 + u.id) : 0;
    c.fillStyle = sh('#22343a', k); rr(c, -5 + walk * 3, -20, 3.5, 20, 1.5); rr(c, 1 - walk * 3, -20, 3.5, 20, 1.5);
    c.fillStyle = sh(col, k); rr(c, -5.5, -40, 11, 22, 4);
    c.fillStyle = sh('#5f8c96', k); c.beginPath(); c.ellipse(2, -46, 4.5, 6.5, 0.3, 0, TAU); c.fill();
    c.fillStyle = `rgba(127,240,255,${0.9 * k})`; c.fillRect(3, -47, 4, 1.4);
    c.fillStyle = sh('#7fd6e6', k * 0.6); c.fillRect(-5.5, -33, 11, 1.5);
    c.fillStyle = sh('#1c2a2e', k); rr(c, -2, -31, 26, 3, 1); c.fillStyle = `rgba(127,240,255,${0.5 * k})`; c.fillRect(12, -30.5, 9, 1);
  },
  drawWarden(c, u, k) {
    const t = this.t; const col = '#6e5f45'; const walk = u.moving ? Math.sin(t * 12 + u.id) : 0;
    c.fillStyle = sh('#2e2a22', k); rr(c, -9 + walk * 2, -16, 7, 16, 2); rr(c, 2 - walk * 2, -16, 7, 16, 2);
    c.fillStyle = sh(col, k); rr(c, -12, -36, 24, 22, 5);
    c.fillStyle = sh(col, k * 1.25); rr(c, -14, -38, 9, 8, 3); rr(c, 5, -38, 9, 8, 3);
    c.fillStyle = sh('#2e2a22', k); circ(c, 0, -41, 5);
    c.fillStyle = `rgba(255,178,77,${0.7 + Math.sin(t * 3) * 0.2})`; circ(c, 0, -26, 3.5); c.fillStyle = 'rgba(255,178,77,0.2)'; circ(c, 0, -26, 8);
    c.fillStyle = `rgba(255,178,77,${0.9 * k})`; c.fillRect(1, -42, 4, 1.6);
    c.fillStyle = sh('#4a4030', k); poly(c, [10, -38, 18, -34, 18, -12, 10, -8]); c.fill();
    c.fillStyle = sh('#1b1a17', k); rr(c, 0, -27, 24, 6, 2);
  },
  drawShrike(c, u, k) {
    const t = this.t; const col = '#6a3434'; const walk = u.moving ? Math.sin(t * 14 + u.id) : 0;
    c.fillStyle = sh('#2c1d1d', k); rr(c, -6 + walk * 3, -15, 5, 15, 2); rr(c, 1 - walk * 3, -15, 5, 15, 2);
    c.save(); c.translate(-8, -30); c.rotate(-0.7); c.fillStyle = sh('#3a2a2a', k); rr(c, -3, -16, 7, 22, 2.5); c.fillStyle = `rgba(255,100,100,${0.6 * k})`; c.fillRect(-2, -16, 5, 2); c.restore();
    c.fillStyle = sh(col, k); rr(c, -8, -33, 16, 19, 4);
    c.fillStyle = sh('#8a4444', k); circ(c, 1, -38, 5);
    c.fillStyle = `rgba(255,107,107,${0.9 * k})`; c.fillRect(2, -39, 5, 1.8);
    c.fillStyle = sh('#1c1414', k); rr(c, -1, -26, 21, 3.5, 1);
  },
  drawCantor(c, u, k) {
    const t = this.t; const fl = Math.sin(t * 2 + u.id) * 2 - 3;
    c.fillStyle = sh('#4a2546', k); poly(c, [-9, -36 + fl, 9, -36 + fl, 13, 0, -13, 0]); c.fill();
    c.fillStyle = sh('#f070d8', k * 0.8); poly(c, [-2, -36 + fl, 2, -36 + fl, 3, 0, -3, 0]); c.fill();
    c.fillStyle = sh('#c9a8c4', k); circ(c, 0, -41 + fl, 5);
    c.fillStyle = `rgba(255,150,240,${0.9 * k})`; c.fillRect(1, -42 + fl, 4, 1.5);
    c.strokeStyle = `rgba(240,112,216,${0.75 * k})`; c.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) { c.beginPath(); c.ellipse(0, -50 + fl - i * 5, 11 - i * 3, 3.5 - i, Math.sin(t * 1.5 + i) * 0.3, 0, TAU); c.stroke(); }
    c.strokeStyle = sh('#2a1428', k); c.lineWidth = 2; c.beginPath(); c.moveTo(11, -40 + fl); c.lineTo(13, 2); c.stroke();
    c.fillStyle = `rgba(255,150,240,${0.8 * k})`; circ(c, 11, -42 + fl, 3);
  },
  drawColossus(c, u, k) {
    const t = this.t; const walk = u.moving ? Math.sin(t * 9 + u.id) : 0; c.scale(1.45, 1.45);
    c.fillStyle = sh('#3c4049', k); rr(c, -11 + walk * 2, -18, 8, 18, 2); rr(c, 3 - walk * 2, -18, 8, 18, 2);
    c.fillStyle = sh('#5a6070', k); rr(c, -14, -40, 28, 24, 5);
    c.fillStyle = sh('#7a8296', k); rr(c, -16, -43, 12, 9, 3);
    c.fillStyle = sh('#2a2d35', k); rr(c, -6, -48, 12, 9, 3);
    c.fillStyle = `rgba(255,80,90,${0.8 + Math.sin(t * 4) * 0.2})`; c.fillRect(0, -45, 5, 2.2);
    c.fillStyle = sh('#2a2d35', k); rr(c, 4, -33, 26, 9, 3); c.fillStyle = sh('#17191e', k); rr(c, 22, -31, 10, 5, 1.5);
    c.fillStyle = 'rgba(255,80,90,0.25)'; circ(c, 0, -28, 7);
  },
  drawShardling(c, u, k) {
    const t = this.t; const w = u.moving ? Math.sin(t * 22 + u.id) : 0; c.scale(0.85, 0.85);
    c.strokeStyle = sh('#4b3a66', k); c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i < 3; i++) { const lx = -6 + i * 6, off = (i % 2 ? w : -w) * 2; c.moveTo(lx, -6); c.lineTo(lx - 4 + off, 0); c.moveTo(lx, -6); c.lineTo(lx + 4 - off, 0); }
    c.stroke();
    c.fillStyle = sh('#7a5fa8', k); c.beginPath(); c.ellipse(0, -8, 11, 5, 0, 0, TAU); c.fill();
    c.fillStyle = sh('#c9a0ff', k); poly(c, [-6, -11, -3, -22, 0, -11]); c.fill(); poly(c, [0, -11, 4, -19, 7, -10]); c.fill();
    c.fillStyle = sh('#e6d0ff', k); poly(c, [-9, -10, -8, -16, -5, -10]); c.fill();
    c.fillStyle = sh('#5e4785', k); circ(c, 10, -8, 3.6); c.fillStyle = `rgba(240,210,255,${0.9 * k})`; circ(c, 11.5, -8.5, 1.3);
  },
  drawBurster(c, u, k) {
    const t = this.t; const walk = u.moving ? Math.sin(t * 12 + u.id) : 0; const pr = u.st.primed;
    const pulse = pr ? Math.sin(t * 14) * 0.5 + 0.5 : Math.sin(t * 3 + u.id) * 0.5 + 0.5;
    c.fillStyle = sh('#3f4a2c', k); rr(c, -6 + walk * 2, -12, 4, 12, 2); rr(c, 2 - walk * 2, -12, 4, 12, 2);
    const r = 12 + pulse * (pr ? 3 : 1);
    c.fillStyle = sh('#6f8f3a', k); circ(c, 0, -22, r);
    c.fillStyle = pr ? `rgba(255,90,60,${0.35 + pulse * 0.45})` : `rgba(157,255,106,${0.3 + pulse * 0.3})`; circ(c, 0, -22, r * 0.6);
    c.strokeStyle = `rgba(210,255,160,${0.5 * k})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-8, -26); c.quadraticCurveTo(-2, -18, 4, -30); c.moveTo(-4, -14); c.quadraticCurveTo(4, -20, 9, -16); c.stroke();
    c.fillStyle = sh('#55692e', k); circ(c, 7, -33 - r * 0.2, 4.5); c.fillStyle = 'rgba(255,255,200,0.9)'; c.fillRect(8, -34 - r * 0.2, 2.5, 1.4);
  },
  drawWeaver(c, u, k) {
    const t = this.t; const w = u.moving ? Math.sin(t * 14 + u.id) : 0;
    c.strokeStyle = sh('#2f5c55', k); c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-3, -18); c.lineTo(-7 + w * 3, 0); c.moveTo(3, -18); c.lineTo(7 - w * 3, 0); c.stroke();
    c.fillStyle = sh('#3e7a70', k); rr(c, -4, -36, 8, 20, 3);
    c.strokeStyle = sh('#6fe8d0', k * 0.8); c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6 + Math.sin(t * 3 + i) * 0.15; c.moveTo(0, -30); c.lineTo(Math.cos(a) * 16, -30 + Math.sin(a) * 12); }
    c.stroke(); c.lineCap = 'butt';
    c.strokeStyle = `rgba(111,232,208,${0.35 * k})`; c.lineWidth = 0.8; c.beginPath(); c.moveTo(14, -36); c.quadraticCurveTo(20, -24 + Math.sin(t * 2) * 4, 12, -14); c.stroke();
    c.fillStyle = sh('#8ff5e0', k); circ(c, 2, -40, 4.5); c.fillStyle = `rgba(220,255,248,${0.9 * k})`; c.fillRect(3, -41, 3, 1.3); c.fillRect(3, -38.5, 2, 1.1);
  },
  drawWatcher(c, u, k) {
    const t = this.t; const hgt = 30 + Math.sin(t * 2.5 + u.id) * 3;
    c.fillStyle = sh('#3a3326', k); circ(c, 0, -hgt, 10);
    c.fillStyle = sh('#5c5238', k); c.beginPath(); c.arc(0, -hgt, 10, Math.PI * 1.1, Math.PI * 1.9); c.fill();
    c.strokeStyle = `rgba(255,210,122,${0.6 * k})`; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -hgt, 16, 5, Math.sin(t) * 0.2, 0, TAU); c.stroke();
    c.fillStyle = `rgba(255,240,200,${0.95 * k})`; circ(c, 4, -hgt, 4.5); c.fillStyle = sh('#ffb020', k); circ(c, 5, -hgt, 2.4); c.fillStyle = '#1a1206'; circ(c, 5.5, -hgt, 1.1);
    if (u.st.overwatch > 0) { c.strokeStyle = 'rgba(255,210,122,0.3)'; c.beginPath(); c.moveTo(8, -hgt); c.lineTo(42, -hgt - 9); c.moveTo(8, -hgt); c.lineTo(42, -hgt + 9); c.stroke(); }
  },
  drawWraith(c, u, k) {
    const t = this.t; const fl = Math.sin(t * 2 + u.id) * 2 - 4; const flick = 0.6 + Math.sin(t * 9 + u.id * 3) * 0.15;
    const ga = c.globalAlpha; c.globalAlpha = ga * flick;
    c.fillStyle = sh('#1d2540', k); poly(c, [-8, -38 + fl, 8, -38 + fl, 11, -6 + fl, 6, -2 + fl + Math.sin(t * 4) * 2, 0, -5 + fl, -6, -1 + fl, -11, -6 + fl]); c.fill();
    c.fillStyle = sh('#2c3a66', k); c.beginPath(); c.arc(0, -40 + fl, 7, Math.PI, 0); c.fill(); c.fillRect(-7, -40 + fl, 14, 6);
    c.globalAlpha = ga; c.fillStyle = `rgba(140,210,255,${0.95 * k})`; c.fillRect(1, -40 + fl, 5, 1.6);
    c.fillStyle = sh('#10162a', k); rr(c, 2, -28 + fl, 16, 3, 1); c.fillStyle = 'rgba(127,184,255,0.6)'; c.fillRect(12, -27.5 + fl, 5, 1);
  },
  drawSiren(c, u, k) {
    const t = this.t; const fl = Math.sin(t * 1.8 + u.id) * 1.5;
    c.strokeStyle = sh('#b05a90', k); c.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const x0 = -6 + i * 4; c.beginPath(); c.moveTo(x0, -14); c.quadraticCurveTo(x0 + Math.sin(t * 3 + i) * 5, -6, x0 + Math.sin(t * 2 + i) * 3, 0); c.stroke(); }
    c.fillStyle = sh('#7a3a68', k); poly(c, [-7, -14, 7, -14, 5, -36 + fl, -5, -36 + fl]); c.fill();
    c.fillStyle = sh('#e8b0d8', k); circ(c, 1, -41 + fl, 4.8);
    c.fillStyle = sh('#ff9ad8', k); poly(c, [-3, -44 + fl, -10, -57 + fl, 2, -46 + fl]); c.fill(); poly(c, [1, -45 + fl, 6, -56 + fl, 5, -43 + fl]); c.fill();
    c.fillStyle = `rgba(140,255,240,${0.9 * k})`; c.fillRect(2, -42 + fl, 3.5, 1.4);
    c.strokeStyle = `rgba(255,154,216,${0.35 + Math.sin(t * 4) * 0.2})`; c.lineWidth = 1.2; c.beginPath(); c.arc(6, -40 + fl, Math.max(0.1, 6 + ((t * 10) % 8)), -0.6, 0.6); c.stroke();
  },
  drawRavager(c, u, k) {
    const t = this.t; const w = u.moving ? Math.sin(t * 12 + u.id) : 0; c.scale(1.15, 1.15);
    c.fillStyle = sh('#3a2218', k); rr(c, -10 + w * 3, -14, 6, 14, 2); rr(c, -2 - w * 3, -14, 6, 14, 2); rr(c, 6 + w * 2, -12, 5, 12, 2);
    c.fillStyle = sh('#7a3a22', k); c.beginPath(); c.ellipse(0, -20, 15, 9, 0.15, 0, TAU); c.fill();
    c.fillStyle = sh('#a8502c', k); poly(c, [-12, -24, -4, -34, 6, -30, 12, -22, 0, -20]); c.fill();
    c.fillStyle = sh('#5a2a18', k); circ(c, 14, -22, 5.5);
    c.fillStyle = sh('#e8d0b0', k); poly(c, [13, -27, 10, -34, 16, -28]); c.fill(); poly(c, [17, -26, 19, -33, 19, -25]); c.fill();
    c.fillStyle = `rgba(255,200,80,${0.9 * k})`; c.fillRect(16, -23, 3, 1.5);
    c.strokeStyle = sh('#e8d0b0', k); c.lineWidth = 1.5; c.beginPath(); c.moveTo(14, -14); c.lineTo(22, -10); c.moveTo(14, -13); c.lineTo(21, -6); c.stroke();
  },
  drawMatron(c, u, k) {
    const t = this.t; const w = u.moving ? Math.sin(t * 8 + u.id) : 0; const p = Math.sin(t * 2 + u.id) * 0.5 + 0.5;
    c.strokeStyle = sh('#3e4a22', k); c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
    for (const [a, b] of [[-16, -6], [-8, -2], [8, -2], [16, -6]]) { c.moveTo(a * 0.6, -14); c.lineTo(a + w * 2, b + 6); }
    c.stroke(); c.lineCap = 'butt';
    c.fillStyle = sh('#5f7a2e', k); c.beginPath(); c.ellipse(-4, -28, 20, 15, 0, 0, TAU); c.fill();
    for (const [x, y, r] of [[-14, -30, 5], [-6, -38, 4.5], [2, -26, 5.5], [-10, -20, 4]]) { c.fillStyle = `rgba(184,224,90,${0.45 + p * 0.35})`; circ(c, x, y, r); c.fillStyle = `rgba(255,255,200,${0.3 * k})`; circ(c, x - 1, y - 1, r * 0.35); }
    c.fillStyle = sh('#4a5c24', k); circ(c, 14, -24, 6.5); c.fillStyle = `rgba(230,255,150,${0.9 * k})`; c.fillRect(16, -26, 4, 1.6);
  },
  drawTruck(c, u, k) {
    c.scale(1.25, 1.25);
    c.fillStyle = sh('#1c2023', k); circ(c, -10, -3, 4); circ(c, 9, -3, 4);
    c.fillStyle = sh('#59636b', k); rr(c, -17, -20, 24, 15, 2);
    c.fillStyle = sh('#6d7880', k); rr(c, 7, -16, 11, 11, 2);
    c.fillStyle = sh('#8fc7e0', k * 0.8); rr(c, 10, -14, 6, 4, 1);
    c.fillStyle = sh('#ff6a3d', k); c.fillRect(-17, -13, 24, 2.5);
    c.fillStyle = sh('#3a4247', k); rr(c, -15, -24, 20, 4, 1);
    c.fillStyle = `rgba(255,214,120,${0.85 * k})`; c.fillRect(17, -9, 2, 2);
  },
  drawCore(c, u, k) {
    const t = this.t; const p = 0.5 + Math.sin(t * 2.2) * 0.5;
    c.fillStyle = sh('#2c3438', k); poly(c, [-18, 0, 0, 9, 18, 0, 0, -9]); c.fill();
    c.fillStyle = sh('#3d474d', k); rr(c, -9, -50, 18, 50, 4);
    c.fillStyle = `rgba(95,220,255,${0.45 + p * 0.4})`; rr(c, -5, -46, 10, 40, 3);
    c.strokeStyle = `rgba(95,220,255,${0.5 + p * 0.3})`; c.lineWidth = 2;
    for (let i = 0; i < 2; i++) { c.beginPath(); c.ellipse(0, -18 - i * 18, 15, 5, 0, 0, TAU); c.stroke(); }
    c.fillStyle = sh('#ff6a3d', k); c.fillRect(-9, -52, 18, 3);
  },
  drawRelay(c, u, k) {
    const t = this.t; const p = 0.5 + Math.sin(t * 3) * 0.5;
    c.fillStyle = sh('#2a1f35', k); poly(c, [-16, 0, 0, 8, 16, 0, 0, -8]); c.fill();
    c.fillStyle = sh('#5d2f8f', k); poly(c, [-8, -4, 0, -66, 0, 4]); c.fill();
    c.fillStyle = sh('#8c4fd0', k); poly(c, [0, 4, 0, -66, 8, -4]); c.fill();
    c.strokeStyle = `rgba(200,140,255,${0.4 + p * 0.5})`; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const yy = -20 - i * 16 - ((t * 12) % 16); c.beginPath(); c.ellipse(0, yy, 14 - i * 2, 5 - i * 0.8, 0, 0, TAU); c.stroke(); }
    c.fillStyle = `rgba(230,180,255,${0.5 + p * 0.5})`; circ(c, 0, -70, 4);
  },
  drawHeart(c, u, k) {
    const t = this.t; const p = 0.5 + Math.sin(t * 2.4) * 0.5;
    c.fillStyle = `rgba(255,77,196,${0.12 + p * 0.1})`; c.beginPath(); c.ellipse(0, 0, 60, 30, 0, 0, TAU); c.fill();
    const spikes = [[-26, 0, -16, -70, -8, 0], [-10, 4, 0, -96, 12, 4], [6, 2, 18, -64, 26, 2], [-34, 2, -32, -40, -20, 4], [20, 4, 34, -38, 36, 2]];
    spikes.forEach((s, i) => { c.fillStyle = sh(['#7b2f8f', '#a8399c', '#5c2a80', '#8f3bb0', '#6a2e8a'][i], k); poly(c, [s[0], s[1], s[2], s[3], s[4], s[5]]); c.fill(); });
    c.fillStyle = `rgba(255,120,220,${0.6 + p * 0.4})`; c.beginPath(); c.ellipse(0, -40, 10 + p * 3, 14 + p * 4, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,220,245,0.9)'; circ(c, 0, -42, 3 + p * 2);
  },

  // ----- FX -----
  drawFx(c, now) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const keep = [];
    for (const f of this.fx) {
      const age = now - f.t0, k = age / (f.dur / gameSpeed());
      if (k >= 1) continue; keep.push(f);
      if (f.k === 'text') continue;
      if (f.k === 'tracer') {
        const [x0, y0] = iso(f.x0, f.y0), [x1, y1] = iso(f.x1, f.y1);
        const ax = x0 + (f.f || 1) * 14, ay = y0 - f.h0 + 3, bx = x1, by = y1 - f.h1;
        const head = Math.min(1, k * 1.6), tail = Math.max(0, head - 0.4);
        c.strokeStyle = rgba(f.col, 1 - k * 0.6); c.lineWidth = f.w; c.lineCap = 'round';
        c.beginPath(); c.moveTo(lerp(ax, bx, tail), lerp(ay, by, tail)); c.lineTo(lerp(ax, bx, head), lerp(ay, by, head)); c.stroke();
        c.strokeStyle = rgba(f.col, 0.25 * (1 - k)); c.lineWidth = f.w * 3; c.stroke();
      } else if (f.k === 'flash') {
        const [x, y] = iso(f.x, f.y); c.fillStyle = rgba(f.col, 0.9 * (1 - k)); circ(c, x + (f.f || 1) * 18, y - f.h + 3, 6 + k * 6);
        c.fillStyle = rgba(f.col, 0.22 * (1 - k)); c.beginPath(); c.ellipse(x + (f.f || 1) * 10, y, 30, 15, 0, 0, TAU); c.fill();
      } else if (f.k === 'boom') {
        const [x, y] = iso(f.x, f.y); const r = f.r * (0.4 + k * 0.8);
        const g = c.createRadialGradient(x, y - 10, 2, x, y - 10, r * HW * 1.3);
        g.addColorStop(0, rgba('#fff3c4', 0.9 * (1 - k))); g.addColorStop(0.4, rgba(f.col, 0.7 * (1 - k))); g.addColorStop(1, rgba(f.col, 0));
        c.fillStyle = g; c.beginPath(); c.ellipse(x, y - 10, r * HW * 1.4, r * HH * 1.6 + 10, 0, 0, TAU); c.fill();
        c.strokeStyle = rgba(f.col, 0.6 * (1 - k)); c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, f.r * HW * 1.45 * (0.5 + k), f.r * HH * 1.45 * (0.5 + k), 0, 0, TAU); c.stroke();
      } else if (f.k === 'part') {
        const s = age / 1000 * gameSpeed(); const [x, y] = iso(f.x, f.y);
        const hh = Math.max(0, f.h + f.vh * s - 300 * s * s);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = rgba(f.col, 1 - k); c.fillRect(x + f.vx * s, y + f.vy * s - hh, f.sz, f.sz);
        c.globalCompositeOperation = 'lighter';
      } else if (f.k === 'smoke') {
        const [x, y] = iso(f.x, f.y); c.globalCompositeOperation = 'source-over';
        c.fillStyle = `rgba(42,42,46,${(0.3 * (1 - k)).toFixed(3)})`; circ(c, x, y - 12 - f.vh * k * 2, f.r0 * (1 + k * 1.6));
        c.globalCompositeOperation = 'lighter';
      } else if (f.k === 'ring') {
        const [x, y] = iso(f.x, f.y); c.strokeStyle = rgba(f.col, 1 - k); c.lineWidth = 3;
        c.beginPath(); c.ellipse(x, y, f.r * HW * 1.4 * (0.3 + k), f.r * HH * 1.4 * (0.3 + k), 0, 0, TAU); c.stroke();
      } else if (f.k === 'lob') {
        const [x0, y0] = iso(f.x0, f.y0), [x1, y1] = iso(f.x1, f.y1); const x = lerp(x0, x1, k), y = lerp(y0, y1, k) - 26 - Math.sin(k * Math.PI) * 90;
        c.globalCompositeOperation = 'source-over'; c.fillStyle = '#2b3236'; circ(c, x, y, 4); c.globalCompositeOperation = 'lighter';
        c.fillStyle = 'rgba(255,200,120,0.6)'; circ(c, x, y, 2);
      } else if (f.k === 'zap') {
        const [x0, y0] = iso(f.x0, f.y0), [x1, y1] = iso(f.x1, f.y1);
        c.strokeStyle = rgba(f.col, 1 - k); c.lineWidth = 2.5; c.beginPath(); c.moveTo(x0, y0 - 26);
        for (let i = 1; i < 8; i++) { const q = i / 8; c.lineTo(lerp(x0, x1, q) + (rnd() - 0.5) * 14, lerp(y0 - 26, y1 - 22, q) + (rnd() - 0.5) * 14); }
        c.lineTo(x1, y1 - 22); c.stroke();
        c.fillStyle = rgba(f.col, 0.5 * (1 - k)); circ(c, x1, y1 - 22, 10 + k * 10);
      }
    }
    this.fx = keep; c.restore();
  },

  // ----- screen space: health bars, labels, floating text -----
  // touch screens: every tile in reach also gets a dot, and the chosen tile its route and ring, drawn above the 3D picture
  drawReach(c) {
    if (!(typeof L3 !== 'undefined' && L3.live()) || !UI.touchy() || !myTurn() || B.busy || B.over) return; const u = B.sel; if (!u || u.ap <= 0 || u.mob <= 0 || (UI.mode !== 'move' && UI.mode !== 'breach')) return;
    const G = UI.getReach(); if (!G) return; const col = b => b === 1 ? (UI.mode === 'breach' ? '#ff8a5c' : '#8fd6ff') : PAL.m2, r = clamp(3.1 * this.cam.z, 2.4, 6);
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(4,12,18,0.6)';
    for (const i of G.tiles) { const x = i % B.W, y = (i / B.W) | 0; if (unitAt(x, y)) continue; const [sx, sy] = this.toScreen(x, y); if (sx < -9 || sy < 40 || sx > this.w + 9 || sy > this.h) continue; c.fillStyle = col(G.band[i]); c.beginPath(); c.ellipse(sx, sy, r, r * 0.72, 0, 0, TAU); c.fill(); c.stroke(); }
    const h = UI.hover; if (!h || !inb(h[0], h[1]) || !G.band[I(h[0], h[1])]) return; const P = [[u.x, u.y], ...buildPath(G.R0, I(h[0], h[1]))].map(p => this.toScreen(p[0], p[1])), e = P[P.length - 1];
    c.lineJoin = c.lineCap = 'round'; for (const [w, s] of [[7, 'rgba(4,12,18,0.55)'], [3.5, '#ffffff']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.beginPath(); c.ellipse(e[0], e[1], 15 * this.cam.z, 10 * this.cam.z, 0, 0, TAU); c.stroke(); } c.lineCap = 'butt';
  },
  drawScreen(c, now) {
    this.drawReach(c);
    const z = this.cam.z; const TS = +Settings.textSize || 1;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const u of B.units) {
      if (!u.alive || u.gone) continue;
      if (u.team !== mySide() && !B.visU.has(u.id) && !(u.structure && B.seen[I(u.x, u.y)]) && !(u.team === 'n' && B.vis[I(u.x, u.y)])) continue;
      const hgt = unitH(u);
      const [sx, sy] = this.toScreen(u.rx, u.ry, hgt);
      if (sx < -60 || sx > this.w + 60 || sy < -40 || sy > this.h + 40) continue;
      const n = u.maxHp; const pw = n > 20 ? 2.4 : n > 12 ? 3.6 : 5; const gap = 1;
      const armorN = u.armor || 0;
      const tw = n * (pw + gap) + (armorN ? armorN * (pw + gap) + 3 : 0);
      let x = sx - tw / 2; const y = sy - 3;
      c.fillStyle = 'rgba(6,10,12,0.8)'; c.fillRect(x - 2, y - 2, tw + 3, 8);
      for (let i = 0; i < n; i++) { c.fillStyle = i < u.hp ? (u.team === 'n' ? '#d6c9b0' : u.team === 'p' ? PAL.ally : PAL.enemy) : 'rgba(255,255,255,0.12)'; c.fillRect(x, y, pw, 4); if (UI._pv && UI._pv.id === u.id && UI.mode === 'target' && i < u.hp && i >= u.hp - UI._pv.max) { c.fillStyle = i >= u.hp - UI._pv.min ? `rgba(255,255,255,${0.55 + Math.sin(now / 110) * 0.4})` : `rgba(255,210,79,${0.45 + Math.sin(now / 110) * 0.3})`; c.fillRect(x, y - 1, pw, 6); } x += pw + gap; }
      if (armorN) { x += 3; for (let i = 0; i < armorN; i++) { c.fillStyle = '#a9c2d6'; c.fillRect(x, y, pw, 4); x += pw + gap; } }
      // status tags
      const tags = [];
      if (u.herald) tags.push(['HERALD', '#ffd24f']); else if (u.elite) tags.push(['ELITE', '#ffd24f']);
      if (u.shield > 0) tags.push(['SHD ' + u.shield, '#7fd6ff']);
      if (u.st.overwatch > 0) tags.push(['OW', '#4fb3ff']);
      if (u.st.hunker) tags.push(['HD', '#9fb6c9']);
      if (u.st.shaken > 0) tags.push(['SHK', '#f070d8']);
      if (u.st.marked > 0) tags.push(['MRK', '#ff6a3d']);
      if (u.st.suppressed) tags.push(['SUP', '#ffcc4d']);
      if (u.st.stunned > 0) tags.push(['STN', '#7fd6ff']);
      if (u.st.burn > 0) tags.push(['BRN', '#ff8a3d']);
      if (u.st.dazed > 0) tags.push(['DZD', '#ffd24f']);
      if (u.st.ruptured) tags.push(['RUP', '#ff6a3d']);
      if (u.st.snared > 0) tags.push(['SNR', '#6fe8d0']);
      if (u.st.poison > 0) tags.push(['PSN', '#b8e05a']);
      if (u.st.primed) tags.push(['PRIMED', '#9dff6a']);
      if (u.captive) tags.push(['CAPTIVE', '#ffd24f']);
      if (u.carry) tags.push(['CACHE', '#5fd38a']);
      if (tags.length) {
        c.font = `600 ${Math.round(10 * TS)}px "Chakra Petch", sans-serif`;
        let tx = sx - tags.length * 15 + 15;
        for (const [s, col] of tags) { const w = c.measureText(s).width + 6; c.fillStyle = 'rgba(6,10,12,0.85)'; c.fillRect(tx - w / 2, y - 15, w, 12); c.fillStyle = col; c.fillText(s, tx, y - 9); tx += w + 3; }
      }
      if (u.team === mySide() && u.kind !== 'turret' && myTurn() && u.ap > 0 && !u.captive && !u.structure) {
        for (let i = 0; i < u.ap; i++) { c.fillStyle = '#ffd24f'; c.beginPath(); c.arc(sx + tw / 2 + 6 + i * 7, y + 2, 2.6, 0, TAU); c.fill(); }
      }
    }
    // floating text
    for (const f of this.fx) {
      if (f.k !== 'text') continue;
      const k = (now - f.t0) / (f.dur / gameSpeed()); if (k >= 1) continue;
      const [sx, sy] = this.toScreen(f.x, f.y, 62);
      const y = sy - f.off - k * 34;
      const crit = f.txt.startsWith('CRIT'), dmg = crit || f.txt[0] === '−';
      const pop = Settings.reduceMotion ? 1 : k < 0.1 ? 1 + (0.1 - k) * 6 : 1;
      c.font = `700 ${Math.round((crit ? 21 : dmg ? 18 : 14) * pop * TS)}px "Chakra Petch", sans-serif`;
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(f.txt, sx, y); c.fillStyle = f.col; c.fillText(f.txt, sx, y);
      c.globalAlpha = 1;
    }
    // mortar warning label
    for (const m of B.mortars) { const [sx, sy] = this.toScreen(m.x, m.y, 30); c.font = `700 ${Math.round(12 * TS)}px "Chakra Petch", sans-serif`; c.fillStyle = '#ff6b7d'; c.fillText('MORTAR INBOUND', sx, sy); }
    if (UI.thShown) {
      c.font = `700 ${Math.round(12 * TS)}px "Chakra Petch", sans-serif`;
      for (const t of UI.thShown) {
        const [sx, sy] = this.toScreen(t.e.rx, t.e.ry, unitH(t.e) + 20);
        const txt = t.melee ? 'CAN REACH YOU' : (t.cov === 0 ? 'FLANKS · ' : '') + t.hit + '%';
        const w = c.measureText(txt).width + 10;
        c.fillStyle = 'rgba(6,10,12,0.9)'; c.fillRect(sx - w / 2, sy - 8, w, 16);
        c.fillStyle = t.melee ? '#c88cff' : t.cov === 0 ? PAL.flankT : t.cov === 1 ? PAL.half : PAL.fullT; c.fillText(txt, sx, sy);
      }
    }
    if (UI.owShown) {
      c.font = `700 ${Math.round(11 * TS)}px "Chakra Petch", sans-serif`;
      for (const w of UI.owShown) {
        const [sx, sy] = this.toScreen(w.x, w.y, 34); const txt = (w.sup ? 'SUPPRESSED' : 'OVERWATCH') + ' · ' + w.hit + '%'; const tw = c.measureText(txt).width + 10;
        c.fillStyle = 'rgba(40,6,10,0.92)'; c.fillRect(sx - tw / 2, sy - 8 * TS, tw, 16 * TS); c.fillStyle = PAL.dangerT; c.fillText(txt, sx, sy);
      }
    }
    if (B.drop) { const [sx, sy] = this.toScreen(B.drop.x, B.drop.y, 40); c.font = '700 12px "Chakra Petch", sans-serif'; c.fillStyle = '#c88cff'; c.fillText('CHOIR DROP SITE', sx, sy); }
    void z;
  },
};

// ---------- Minimap ----------
const Mini = {
  cv: null, base: null, last: 0, drag: false, on: true,
  init() {
    this.cv = $('#tMini'); if (!this.cv) return;
    const jump = e => { const r = this.cv.getBoundingClientRect(); const g = this.geom(); if (!g) return; const mx = e.clientX - r.left, my = e.clientY - r.top; const dx = (mx - g.cx0) / g.a, dy = (my - g.cy0) / (g.a / 2); R.focus((dx + dy) / 2, (dy - dx) / 2); };
    this.cv.addEventListener('pointerdown', e => { e.stopPropagation(); this.drag = true; this.cv.setPointerCapture(e.pointerId); jump(e); });
    this.cv.addEventListener('pointermove', e => { if (this.drag) jump(e); });
    this.cv.addEventListener('pointerup', () => { this.drag = false; });
    this.cv.addEventListener('pointercancel', () => { this.drag = false; });
  },
  geom() {
    if (!B || !this.cv) return null; const cw = this.cv.clientWidth, ch = this.cv.clientHeight; if (!cw || !ch) return null;
    const a = Math.min(cw / (B.W + B.H), (2 * ch) / (B.W + B.H));
    return { a, cw, ch, cx0: cw / 2 - (B.W - B.H) / 2 * a, cy0: ch / 2 - (B.W + B.H - 2) / 4 * a };
  },
  pt(g, x, y) { return [g.cx0 + (x - y) * g.a, g.cy0 + (x + y) * g.a / 2]; },
  draw(now) {
    if (!this.cv || !B || !this.on || this.cv.offsetParent === null) return;
    if (now - this.last < 120) return; this.last = now;
    const g = this.geom(); if (!g) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (this.cv.width !== Math.round(g.cw * d)) { this.cv.width = Math.round(g.cw * d); this.cv.height = Math.round(g.ch * d); R.miniDirty = true; }
    if (R.miniDirty || !this.base) {
      R.miniDirty = false;
      if (!this.base) this.base = document.createElement('canvas');
      this.base.width = this.cv.width; this.base.height = this.cv.height;
      const b = this.base.getContext('2d'); b.setTransform(d, 0, 0, d, 0, 0); b.clearRect(0, 0, g.cw, g.ch);
      const s = g.a;
      for (let y = 0; y < B.H; y++) for (let x = 0; x < B.W; x++) {
        const i = y * B.W + x; if (!B.seen[i]) continue;
        const t = B.tiles[i]; const v = B.vis[i];
        let col = t.o ? (OBJ[t.o].water ? '#24566a' : OBJ[t.o].cover === 2 ? '#79828a' : '#525b60') : (t.inside ? '#3d4446' : t.e ? '#46525a' : '#2b3337');
        if (!v) col = t.o && OBJ[t.o].water ? '#183844' : t.o ? '#3f474b' : '#1d2427';
        const [px, py] = this.pt(g, x, y); b.fillStyle = col; b.fillRect(px - s / 2, py - s / 4, s + 0.5, s / 2 + 0.5);
      }
    }
    const c = this.cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.fillStyle = 'rgba(6,10,12,0.82)'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.drawImage(this.base, 0, 0); c.setTransform(d, 0, 0, d, 0, 0);
    const dot = (x, y, col, r) => { const [px, py] = this.pt(g, x, y); c.fillStyle = col; c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill(); };
    if (B.evac && (B.mission.type !== 'sabotage' || B.relayDead)) dot(B.evac.x, B.evac.y, '#5fd38a', 4); if (typeof goalMarks === 'function') for (const g of goalMarks()) if (g[2] !== 'Evac') dot(g[0], g[1], g[3], 3.6);
    if (B.cache && !B.cache.taken && B.seen[I(B.cache.x, B.cache.y)]) dot(B.cache.x, B.cache.y, '#ffd24f', 3.5);
    for (const m of B.mortars) dot(m.x, m.y, '#ff4d6d', 3.5);
    if (B.drop) dot(B.drop.x, B.drop.y, '#c88cff', 4);
    if (B.supply) dot(B.supply.x, B.supply.y, '#4fb3ff', 3.5);
    for (const u of B.units) {
      if (!u.alive || u.gone) continue;
      if (u.team !== mySide() && !B.visU.has(u.id) && !(u.structure && B.seen[I(u.x, u.y)])) continue;
      if (u.team === 'p') dot(u.x, u.y, u === B.sel ? '#ffffff' : u.kind === 'vip' ? '#ffd24f' : PAL.mini, u === B.sel ? 3.2 : 2.6);
      else dot(u.x, u.y, u === B.sel ? '#ffffff' : u.herald ? '#ffd24f' : u.structure ? '#ff4dc4' : PAL.emini, u.big || u.structure || u.herald ? 3.4 : 2.4);
    }
    // camera footprint
    const z = R.cam.z; const corners = [[0, 0], [R.w, 0], [R.w, R.h], [0, R.h]].map(([sx, sy]) => { if (L3.live() && L3.cam) { const q = L3.ray(sx, sy); return this.pt(g, clamp(q[0], -20, B.W + 20), clamp(q[1], -20, B.H + 20)); } const ix = (sx - R.w / 2) / z + R.cam.x, iy = (sy - R.h / 2) / z + R.cam.y; return this.pt(g, (ix / HW + iy / HH) / 2, (iy / HH - ix / HW) / 2); });
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.beginPath(); corners.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke();
  },
};
