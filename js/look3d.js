'use strict';
// ---------- 3D look: the battlefield as real geometry, cel shaded. The rules and the HUD are the same as in the other looks ----------
const PXU = 1 / 39.2, E3 = EH * PXU, PPU = HW * Math.SQRT2; // picture pixels to world units, height of raised ground, pixels per tile at zoom 1
const lin = v => Math.pow(v / 255, 2.2);
const colM = new Map();
function C3(h) { let c = colM.get(h); if (!c) { const n = parseInt(h.slice(1), 16); c = [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255)]; colM.set(h, c); } return c; }
function pop3(h, s = 1.25, l = 1.25) { const k = h + s + l; let c = colM.get(k); if (c) return c; const n = parseInt(h.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const m = (r + g + b) / 3; const f = v => lin(clamp((m + (v - m) * s) * l, 0, 255)); c = [f(r), f(g), f(b)]; colM.set(k, c); return c; }
const ang = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ----- a small modelling kit: a transform stack that writes instances -----
const K = {
  m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], st: [], b: null, id: 5, flash: 0, diss: 0, alpha: 1, rim: 0,
  reset(b, id = 5) { this.b = b; this.id = id; this.flash = this.diss = 0; this.alpha = 1; this.rim = 0; this.st.length = 0; this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; return this; },
  push() { this.st.push(this.m.slice()); return this; }, pop() { this.m = this.st.pop(); return this; },
  t(x, y, z) { const m = this.m; m[3] += m[0] * x + m[1] * y + m[2] * z; m[7] += m[4] * x + m[5] * y + m[6] * z; m[11] += m[8] * x + m[9] * y + m[10] * z; return this; },
  s(k) { const m = this.m; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m[i] *= k; return this; },
  _r(i, j, a) { const m = this.m, c = Math.cos(a), s = Math.sin(a); for (let r = 0; r < 12; r += 4) { const p = m[r + i], q = m[r + j]; m[r + i] = p * c + q * s; m[r + j] = q * c - p * s; } return this; },
  rx(a) { return a ? this._r(1, 2, a) : this; }, ry(a) { return a ? this._r(2, 0, a) : this; }, rz(a) { return a ? this._r(0, 1, a) : this; },
  pt(x, y, z) { const m = this.m; return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]; },
  // one part: centre, half sizes, colour. o: e glow, mat surface, b bevel, w wind, rx/ry/rz tilt
  p(pr, x, y, z, sx, sy, sz, c, o) {
    const keep = o && (o.rx || o.ry || o.rz) ? this.m.slice() : null; let m = this.m; let tx, ty, tz;
    if (keep) { this.t(x, y, z); if (o.ry) this.ry(o.ry); if (o.rx) this.rx(o.rx); if (o.rz) this.rz(o.rz); m = this.m; tx = m[3]; ty = m[7]; tz = m[11]; }
    else { tx = m[0] * x + m[1] * y + m[2] * z + m[3]; ty = m[4] * x + m[5] * y + m[6] * z + m[7]; tz = m[8] * x + m[9] * y + m[10] * z + m[11]; }
    const a = this.b.slot(pr), i = this.b.o;
    a[i] = m[0] * sx; a[i + 1] = m[1] * sy; a[i + 2] = m[2] * sz; a[i + 3] = tx; a[i + 4] = m[4] * sx; a[i + 5] = m[5] * sy; a[i + 6] = m[6] * sz; a[i + 7] = ty; a[i + 8] = m[8] * sx; a[i + 9] = m[9] * sy; a[i + 10] = m[10] * sz; a[i + 11] = tz;
    a[i + 12] = c[0]; a[i + 13] = c[1]; a[i + 14] = c[2]; a[i + 15] = (o && o.e) || 0; a[i + 16] = this.id; a[i + 17] = this.flash; a[i + 18] = this.diss; a[i + 19] = this.alpha;
    a[i + 20] = o && o.b !== undefined ? o.b : 0.025; a[i + 21] = (o && o.mat) || 0; a[i + 22] = this.rim; a[i + 23] = (o && o.w) || 0;
    if (keep) this.m = keep; return this;
  },
  box(x, y, z, sx, sy, sz, c, o) { return this.p(PRIM.BOX, x, y, z, sx, sy, sz, c, o); },
  sph(x, y, z, r, c, o) { return this.p(PRIM.SPH, x, y, z, r, r, r, c, o); },
  // a rounded bar between two local points: limbs, legs, struts
  bar(a, b, r, c, o, pr = PRIM.BOX) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-4; const yx = dx / L, yy = dy / L, yz = dz / L;
    let xx = 1 - yx * yx, xy = -yx * yy, xz = -yx * yz, l = Math.hypot(xx, xy, xz); if (l < 0.05) { xx = -yz * yx; xy = -yz * yy; xz = 1 - yz * yz; l = Math.hypot(xx, xy, xz); } xx /= l; xy /= l; xz /= l;
    const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx; const k = this.m, m = k.slice();
    for (let q = 0; q < 12; q += 4) { const A = k[q], D = k[q + 1], F = k[q + 2]; m[q] = A * xx + D * xy + F * xz; m[q + 1] = A * yx + D * yy + F * yz; m[q + 2] = A * zx + D * zy + F * zz; m[q + 3] = A * (a[0] + b[0]) / 2 + D * (a[1] + b[1]) / 2 + F * (a[2] + b[2]) / 2 + k[q + 3]; }
    this.m = m; this.p(pr, 0, 0, 0, r, L / 2 + (pr === PRIM.BOX ? r * 0.55 : 0), r, c, { b: r * 0.75, ...o }); this.m = k; return this;
  },
  // two-bone inverse kinematics: where the knee or elbow goes, bending toward the pole
  ik(a, b, l1, l2, pole) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; let L = Math.hypot(dx, dy, dz) || 1e-4; const mx = (l1 + l2) * 0.999; if (L > mx) { const k = mx / L; b = [a[0] + dx * k, a[1] + dy * k, a[2] + dz * k]; dx *= k; dy *= k; dz *= k; L = mx; }
    const q = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)); const d = (pole[0] * dx + pole[1] * dy + pole[2] * dz) / (L * L); let px = pole[0] - dx * d, py = pole[1] - dy * d, pz = pole[2] - dz * d; const pl = Math.hypot(px, py, pz) || 1;
    return [[a[0] + dx * q / L + px / pl * h, a[1] + dy * q / L + py / pl * h, a[2] + dz * q / L + pz / pl * h], b];
  },
  limb(a, b, l1, l2, pole, r1, r2, c1, c2) { const [k, e] = this.ik(a, b, l1, l2, pole); this.bar(a, k, r1, c1); this.bar(k, e, r2, c2); return [k, e]; },
};

// ----- characters. Local space: +Z is forward, Y is up, feet at 0. `a` is the animation state kept per unit -----
const U3 = {
  gun(w, k = 1) {
    const f = w.fam, T = w.tier || 0, d = C3('#23282d'), d2 = C3('#3b434a'), wood = C3('#6e4a2c'), g = T === 2 ? C3('#ff8a3d') : C3('#5fd4ff'), e = { e: 1.6, b: 0.004 }; let tip = 0.5;
    if (f === 'pistol') { K.box(0, 0.02, 0.1, 0.022, 0.028, 0.11, d).box(0, -0.04, 0.02, 0.018, 0.05, 0.024, d2); tip = 0.22; }
    else if (f === 'blade') { K.box(0, 0, 0.36, 0.008, 0.032, 0.32, C3('#d8e4ea'), { e: T ? 0.5 : 0, b: 0.006 }).box(0, 0, 0.02, 0.05, 0.02, 0.02, d).box(0, 0, -0.05, 0.018, 0.022, 0.06, d2); tip = 0.68; }
    else if (f === 'shotgun') { K.box(0, 0.015, 0.14, 0.036, 0.042, 0.2, d).p(PRIM.CYL, 0, 0.03, 0.38, 0.02, 0.17, 0.02, d2, { rx: Math.PI / 2 }).p(PRIM.CYL, 0, -0.01, 0.36, 0.022, 0.12, 0.022, wood, { rx: Math.PI / 2 }).box(0, -0.02, -0.12, 0.024, 0.045, 0.1, wood); tip = 0.56; }
    else if (f === 'longrifle') { K.box(0, 0.01, 0.12, 0.028, 0.036, 0.22, d).p(PRIM.CYL, 0, 0.02, 0.56, 0.014, 0.28, 0.014, d2, { rx: Math.PI / 2 }).box(0, 0.02, 0.86, 0.022, 0.022, 0.04, d).box(0, -0.02, -0.16, 0.022, 0.05, 0.1, d2).p(PRIM.CYL, 0, 0.09, 0.14, 0.024, 0.11, 0.024, d2, { rx: Math.PI / 2 }).sph(0, 0.09, 0.25, 0.018, C3('#8fe3ff'), { e: 1.2 }); tip = 0.9; }
    else if (f === 'cannon') { K.box(0, 0, 0.12, 0.062, 0.07, 0.22, d2).p(PRIM.CYL, 0, 0.01, 0.46, 0.042, 0.18, 0.042, d, { rx: Math.PI / 2 }).p(PRIM.CYL, 0, 0.01, 0.64, 0.054, 0.03, 0.054, d2, { rx: Math.PI / 2 }).p(PRIM.CYL, 0.02, -0.09, 0.1, 0.07, 0.045, 0.07, d, { rz: Math.PI / 2 }); tip = 0.68; }
    else { K.box(0, 0.01, 0.14, 0.028, 0.038, 0.2, d).box(0, 0.015, 0.4, 0.014, 0.014, 0.12, d2).box(0, -0.055, 0.14, 0.018, 0.055, 0.03, d2, { rx: 0.2 }).box(0, -0.01, -0.12, 0.02, 0.04, 0.08, d2); tip = 0.54; }
    if (T && f !== 'blade') K.box(0, 0.052 + (f === 'cannon' ? 0.03 : 0), 0.18, 0.01, 0.006, f === 'longrifle' ? 0.1 : 0.15, g, e);
    const m = w.mods || {}; if (m.optic && f !== 'longrifle') K.box(0, 0.085, 0.1, 0.018, 0.024, 0.045, d2).box(0, 0.088, 0.148, 0.012, 0.014, 0.004, m.optic === 'seeker' ? C3('#c88cff') : C3('#79dcff'), e);
    if (m.mag) K.p(m.mag === 'drum' ? PRIM.CYL : PRIM.BOX, 0, -0.1, 0.16, 0.03, m.mag === 'twin' ? 0.07 : 0.05, 0.035, d); return tip;
  },
  // shared body for people and people-shaped Choir
  human(u, a, S) {
    const t = R.t, cr = a.crouch, run = a.run, ph = a.ph, aim = a.aim, H = S.h || 1; K.s(H);
    const br = Math.sin(t * 2.1 + u.id) * 0.008 * (1 - run); const bob = Math.abs(Math.sin(ph)) * 0.045 * run; const hip = 0.47 - cr * 0.19 + bob - run * 0.03; const lean = (S.lean || 0) + run * 0.32 + cr * 0.22 + a.rec * -0.12 + a.lunge * 0.4;
    const leg = S.leg, boot = S.boot, w = S.w || 1;
    for (const s of [-1, 1]) {
      const p = ph + (s > 0 ? Math.PI : 0); const fz = lerp(s * -0.07 - cr * s * 0.1, Math.sin(p) * 0.25, run) + a.lunge * s * -0.16, fy = 0.05 + Math.max(0, Math.cos(p)) * 0.17 * run, fx = s * (0.095 + cr * 0.05) * w;
      const [kn, ft] = K.limb([s * 0.085 * w, hip, 0], [fx, fy + 0.03, fz], 0.235, 0.235, [s * 0.15, 0, 1], 0.062 * w, 0.052 * w, leg, leg); if (S.pad) K.box(kn[0], kn[1], kn[2] + 0.045, 0.045, 0.05, 0.022, S.pad);
      K.box(ft[0], ft[1] - 0.035, ft[2] + 0.035, 0.055 * w, 0.04, 0.1, boot, { rx: run * Math.max(0, -Math.sin(p)) * 0.6, b: 0.02 });
    }
    K.push().t(0, hip, 0).ry(aim * -0.12 + Math.sin(ph) * 0.12 * run).rx(lean); const tw = 0.155 * w;
    K.box(0, 0.015, 0, tw * 0.82, 0.06, 0.09, leg, { b: 0.03 }).box(0, 0.05, 0, tw * 0.88, 0.022, 0.1, boot, { b: 0.01 });
    K.p(PRIM.BOX, 0, 0.2 + br, 0, tw, 0.15, 0.1 * (S.d || 1), S.body, { b: 0.05 }); if (S.torso) S.torso(br);
    const sy = 0.29 + br, hd = [0, 0.43 + br, 0.015];
    K.push().t(hd[0], hd[1], hd[2]).rx(-lean * 0.8 + (S.nod || 0)).ry(a.look || 0).s(1.12); S.head(); K.pop();
    // arms hold the weapon with inverse kinematics; without one they swing
    const c1 = S.arm || S.body, c2 = S.fore || S.body, hand = S.hand || S.boot, al = S.al || 1;
    if (S.gun) {
      const g = S.gun; const two = g.fam !== 'pistol' && g.fam !== 'blade'; const gx = -0.075 * w, gy = lerp(0.1, 0.27, aim) + br, gz = 0.17 - a.rec * 0.07;
      K.push().t(gx, gy, gz).rx(-lean + lerp(0.42, 0, aim) - a.rec * 0.12 + (g.fam === 'blade' ? -0.7 + a.lunge * 1.2 : 0)).ry(lerp(0.55, 0, aim) * (two ? 1 : 0.2)); if (S.gs) K.s(S.gs); const grip = K.m.slice(); const tip = S.drawGun ? S.drawGun() : U3.gun(g); a.muz = K.pt(0, 0.02, tip); K.pop();
      const loc = (x, y, z) => { const p = grip, wx = p[0] * x + p[1] * y + p[2] * z + p[3], wy = p[4] * x + p[5] * y + p[6] * z + p[7], wz = p[8] * x + p[9] * y + p[10] * z + p[11]; const m = K.m, k = m[0] * m[0] + m[4] * m[4] + m[8] * m[8], ex = wx - m[3], ey = wy - m[7], ez = wz - m[11]; return [(m[0] * ex + m[4] * ey + m[8] * ez) / k, (m[1] * ex + m[5] * ey + m[9] * ez) / k, (m[2] * ex + m[6] * ey + m[10] * ez) / k]; };
      const rh = loc(0, -0.04, 0.0), lh = two ? loc(0, -0.02, g.fam === 'longrifle' ? 0.3 : 0.27) : [0.2 * w, 0.02 + Math.sin(ph) * 0.05 * run, 0.05 + Math.sin(ph) * 0.18 * run];
      for (const [s, h] of [[-1, rh], [1, lh]]) { const [, e] = K.limb([s * (tw + 0.035), sy, 0], h, 0.17 * al, 0.175 * al, [s * 0.9, -1, -0.35], 0.046 * w, 0.04 * w, c1, c2); K.box(e[0], e[1], e[2], 0.034, 0.034, 0.038, hand, { b: 0.02 }); }
    } else for (const s of [-1, 1]) {
      const sw = Math.sin(ph + (s > 0 ? 0 : Math.PI)); const e0 = S.reach ? [s * 0.17, 0.06 + br * 2 + a.lunge * 0.25, 0.27 + sw * 0.1 * run + a.lunge * 0.22 + Math.sin(t * 2.2 + u.id + s) * 0.015] : [s * (tw + 0.07), -0.03 + br, 0.03 + sw * 0.2 * run];
      const [, e] = K.limb([s * (tw + 0.03), sy, 0], e0, 0.17 * al, 0.175 * al, [s, -0.6, -0.8], 0.045 * w, 0.038 * w, c1, c2); K.sph(e[0], e[1], e[2], 0.04, hand); if (S.claw) for (const q of [-1, 0, 1]) K.p(PRIM.CONE, e[0] + q * 0.022, e[1] - 0.02, e[2] + 0.06, 0.012, 0.06, 0.012, S.claw, { rx: 1.75, e: 0.3 });
    }
    K.pop(); a.top = hip + 0.62;
  },
  soldier(u, a) {
    const civ = u.kind === 'civ', vip = u.kind === 'vip' || civ; const cls = vip ? null : (CLASSES[u.cls] || CLASSES.recruit), L = u.look || null, base = ARMORS[u.armorTier || 0].col;
    const acc = pop3(civ ? '#d6c9b0' : vip ? '#ffd24f' : (L && LOOK.accents[L.accent]) || cls.color, 1.2, 1.05), ah = civ ? ['#7d6e60', '#5e6b7a', '#7a5a5a'][u.id % 3] : vip ? '#3b6ea8' : (L && LOOK.tints[L.tint]) ? mixHex(base, LOOK.tints[L.tint], 0.75) : base;
    const arm = pop3(ah, 1.45, 1.5), armD = pop3(ah, 1.4, 1.05), skin = C3(u.skin || '#d49a6a'), dark = C3('#2b3138'), tier = u.armorTier || 0, web = C3('#4a5240');
    const hair = C3(LOOK.hair[(L ? L.hair : u.id || 0) % LOOK.hair.length]), hd = L ? L.head : 0;
    U3.human(u, a, {
      body: arm, leg: vip ? pop3(ah, 1, 0.7) : pop3(mixHex('#59636b', ah, 0.35), 1.1, 0.95), boot: C3('#20252a'), arm: vip ? arm : pop3(ah, 1.3, 1.25), fore: vip ? skin : pop3(mixHex('#59636b', ah, 0.35), 1.1, 0.95), hand: vip ? skin : dark, pad: vip ? null : armD, gun: u.weapon || null, w: vip ? 0.88 : 1 + tier * 0.05,
      torso: br => {
        if (vip) { K.box(0, 0.2 + br, 0.1, 0.02, 0.13, 0.006, acc, { b: 0.004 }); return; }
        K.box(0, 0.22 + br, 0.085, 0.12, 0.095, 0.035, armD, { b: 0.025 }).box(0, 0.24 + br, 0.12, 0.085, 0.018, 0.008, acc, { b: 0.006, e: 0.25 }).box(0, 0.19 + br, -0.15, 0.105, 0.13, 0.055, web, { b: 0.03 }).box(0, 0.33 + br, -0.15, 0.11, 0.032, 0.05, armD, { b: 0.025 });
        for (const s of [-1, 1]) K.box(s * 0.215, 0.3 + br, 0, 0.062 + tier * 0.008, 0.055, 0.075 + tier * 0.006, s < 0 ? acc : arm, { b: 0.035, rz: s * -0.25 }).box(s * 0.09, 0.06, 0.09, 0.032, 0.04, 0.03, web);
        if (tier === 2) K.box(0, 0.12 + br, 0.115, 0.022, 0.03, 0.008, C3('#79dcff'), { e: 1.4, b: 0.006 });
        if (u.carry) K.box(0, 0.2, -0.28, 0.11, 0.09, 0.07, C3('#6c7a80')).box(0, 0.2, -0.355, 0.07, 0.014, 0.006, C3('#7dffb0'), { e: 2.2 });
      },
      head: () => {
        K.box(0, -0.075, -0.01, 0.045, 0.04, 0.045, skin); K.p(PRIM.SPH, 0, 0.045, 0, 0.1, 0.115, 0.105, skin); for (const s of [-1, 1]) if (hd !== 2 || vip) K.box(s * 0.038, 0.05, 0.1, 0.012, 0.017, 0.006, C3('#14181c'), { b: 0.004 });
        if (vip || hd === 3) { K.p(PRIM.DOME, 0, 0.055, -0.012, 0.112, 0.105, 0.115, vip ? C3('#3a2618') : hair).box(0, 0.05, -0.085, 0.09, 0.07, 0.035, vip ? C3('#3a2618') : hair, { b: 0.03 }); if (vip) K.box(0, 0.052, 0.104, 0.075, 0.02, 0.006, C3('#20262c'), { b: 0.004 }); }
        else if (hd === 1) { K.box(0, 0.03, -0.075, 0.085, 0.06, 0.03, hair, { b: 0.02 }).p(PRIM.CYL, 0, 0.1, 0, 0.118, 0.045, 0.12, armD).p(PRIM.DOME, 0, 0.14, 0, 0.118, 0.045, 0.12, armD).box(0, 0.075, 0.135, 0.085, 0.012, 0.06, arm).box(0, 0.115, 0.118, 0.03, 0.02, 0.008, acc, { e: 0.3 }); }
        else if (hd === 2) { K.p(PRIM.SPH, 0, 0.04, -0.018, 0.128, 0.138, 0.12, dark).box(0, 0.052, 0.088, 0.078, 0.026, 0.03, acc, { e: 0.9, b: 0.02 }).box(0, -0.02, 0.08, 0.06, 0.035, 0.035, C3('#3b434a'), { b: 0.02 }); }
        else { K.p(PRIM.DOME, 0, 0.045, -0.005, 0.135, 0.128, 0.14, armD).box(0, 0.045, 0.01, 0.138, 0.018, 0.14, arm, { b: 0.015 }).box(0, 0.05, 0.12, 0.08, 0.026, 0.025, acc, { e: 0.9, b: 0.02 }).box(0.125, 0.03, -0.01, 0.02, 0.05, 0.04, dark); if (tier) K.box(0, 0.16, -0.01, 0.022, 0.02, 0.09, acc); }
      },
    });
  },
  thrall(u, a) { const c = pop3('#8f78b5', 1.4, 1.15), d = pop3('#4c3d66', 1.3, 1.1), cr = C3('#d9a0ff');
    U3.human(u, a, { body: c, leg: d, boot: d, arm: c, fore: pop3('#6e5a8e', 1.4, 1.1), hand: d, reach: 1, claw: C3('#f0e2ff'), lean: 0.42, al: 1.18, w: 0.86, nod: 0.1,
      torso: () => { K.p(PRIM.CRY, 0.05, 0.36, -0.11, 0.045, 0.14, 0.045, cr, { mat: 8, rx: -0.5, rz: -0.2 }).p(PRIM.CRY, -0.07, 0.3, -0.12, 0.035, 0.1, 0.035, cr, { mat: 8, rx: -0.7, rz: 0.3 }).p(PRIM.CRY, 0.0, 0.2, -0.12, 0.03, 0.08, 0.03, cr, { mat: 8, rx: -0.9 }); },
      head: () => { K.p(PRIM.SPH, 0, 0.03, 0.01, 0.092, 0.115, 0.1, c).box(0, -0.055, 0.05, 0.05, 0.03, 0.045, d); for (const s of [-1, 1]) K.box(s * 0.038, 0.045, 0.095, 0.022, 0.012, 0.012, C3('#ffd9ff'), { e: 2.4, b: 0.006, rz: s * 0.35 }); K.p(PRIM.CRY, 0.05, 0.13, -0.03, 0.025, 0.07, 0.025, cr, { mat: 8, rz: -0.4 }); } }); },
  lurker(u, a) { const c = pop3('#3e5d66', 1.6, 1.35), d = pop3('#22343a', 1.4, 1.4), g = C3('#7ff0ff');
    U3.human(u, a, { h: 1.1, body: c, leg: d, boot: d, arm: d, fore: c, hand: d, w: 0.78, al: 1.12, gun: { fam: 'longrifle', tier: 0 }, gs: 0.8, lean: 0.1,
      drawGun: () => { K.box(0, 0, 0.2, 0.03, 0.04, 0.3, d).p(PRIM.CRY, 0, 0.02, 0.66, 0.03, 0.2, 0.03, g, { mat: 8, rx: Math.PI / 2 }); return 0.85; },
      torso: () => { K.box(0, 0.22, 0.09, 0.08, 0.014, 0.012, g, { e: 1.7, b: 0.006 }); for (const s of [-1, 1]) K.p(PRIM.CONE, s * 0.17, 0.36, -0.03, 0.045, 0.14, 0.045, c, { rz: s * -0.7 }); },
      head: () => { K.p(PRIM.SPH, 0, 0.05, -0.03, 0.082, 0.12, 0.15, c, { rx: -0.35 }).box(0, 0.045, 0.1, 0.07, 0.012, 0.016, g, { e: 2.4, b: 0.006 }); } }); },
  warden(u, a) { const c = pop3('#8a744e', 1.5, 1.25), d = pop3('#3a352a', 1.2, 1.3), g = C3('#ffb24d'), t = R.t;
    U3.human(u, a, { h: 1.06, body: c, leg: d, boot: d, arm: c, fore: d, hand: d, pad: c, w: 1.42, d: 1.45, gun: { fam: 'cannon' }, gs: 1.05,
      torso: () => { K.sph(0, 0.21, 0.13, 0.055 + Math.sin(t * 3) * 0.006, g, { e: 2.4 }).p(PRIM.TOR, 0, 0.21, 0.14, 0.085, 0.085, 0.085, d, { rx: Math.PI / 2 }); for (const s of [-1, 1]) K.box(s * 0.3, 0.34, 0, 0.11, 0.09, 0.12, c, { b: 0.05, rz: s * -0.2 }).p(PRIM.CONE, s * 0.32, 0.47, 0, 0.04, 0.08, 0.04, g, { rz: s * -0.3 }); K.box(0.37, 0.05, 0.14, 0.03, 0.33, 0.2, c, { b: 0.03, ry: 0.35, mat: 9 }).box(0.395, 0.05, 0.16, 0.012, 0.22, 0.03, g, { e: 1.1, ry: 0.35 }); },
      head: () => { K.box(0, 0.02, 0, 0.1, 0.09, 0.1, d, { b: 0.04 }).box(0, 0.03, 0.1, 0.075, 0.014, 0.012, g, { e: 2.6, b: 0.006 }).box(0, 0.11, -0.01, 0.03, 0.035, 0.1, c); } }); },
  shrike(u, a) { const c = pop3('#7c3636', 1.5, 1.4), d = pop3('#3a2424', 1.3, 1.3), g = C3('#ff5a5a');
    U3.human(u, a, { body: c, leg: d, boot: d, arm: d, fore: c, hand: d, pad: c, gun: { fam: 'rifle' }, w: 1.05,
      torso: () => { K.push().t(0.08, 0.33, -0.17).rx(-0.35); K.p(PRIM.CYL, 0, 0.1, 0, 0.075, 0.25, 0.075, d).p(PRIM.CYL, 0, 0.33, 0, 0.09, 0.03, 0.09, c).p(PRIM.CYL, 0, 0.355, 0, 0.055, 0.012, 0.055, g, { e: 2.2 }); K.pop(); K.box(0, 0.22, 0.09, 0.07, 0.07, 0.03, d).box(0, 0.22, 0.122, 0.03, 0.03, 0.006, g, { e: 1.8, b: 0.006 }); },
      head: () => { K.p(PRIM.SPH, 0, 0.03, 0, 0.095, 0.1, 0.105, c).p(PRIM.CONE, 0, 0.02, 0.14, 0.045, 0.09, 0.045, d, { rx: 1.7 }); for (const s of [-1, 1]) K.box(s * 0.06, 0.055, 0.085, 0.025, 0.012, 0.02, g, { e: 2.4, b: 0.006, rz: s * 0.4 }).p(PRIM.CONE, s * 0.06, 0.13, -0.05, 0.022, 0.09, 0.022, c, { rx: -0.7, rz: s * -0.3 }); } }); },
  robe(u, a, o) { // floating priests: a gown that sways instead of legs
    const t = R.t, fl = 0.07 + Math.sin(t * 2 + u.id) * 0.03; K.t(0, fl, 0).rx(a.run * 0.22); const n = 7; for (let i = 0; i < n; i++) { const q = i / n * TAU; const sw = Math.sin(t * 2.4 + i * 1.7 + u.id) * 0.06 - a.run * 0.2 * Math.max(0, Math.cos(q)); K.push().t(0, 0.78, 0).ry(q).rx(-0.2 + sw); K.box(0, -0.35, 0.085, 0.072, 0.36, 0.016, i % 2 ? o.c : o.d, { b: 0.014 }); K.pop(); }
    K.p(PRIM.FRU, 0, 0.42, 0, 0.17, 0.36, 0.15, o.d).box(0, 0.86, 0, 0.13, 0.14, 0.085, o.c, { b: 0.05 }).box(0, 0.86, 0.088, 0.026, 0.13, 0.008, o.g, { e: 1.5, b: 0.006 });
    for (const s of [-1, 1]) { const h = [s * (0.24 - a.aim * 0.14), 0.78 + a.aim * 0.18 + Math.sin(t * 1.7 + s) * 0.03, 0.14 + a.aim * 0.2 + a.rec * 0.08]; K.limb([s * 0.15, 0.95, 0], h, 0.17, 0.17, [s, -1, -0.3], 0.042, 0.055, o.c, o.d); K.sph(h[0], h[1], h[2] + 0.02, 0.036, o.skin); } a.muz = K.pt(0, 1.0, 0.42); },
  cantor(u, a) { const t = R.t, g = C3('#ff7ae2'), c = pop3('#6b3566', 1.5, 1.25), d = pop3('#4a2546', 1.5, 1.2), sk = C3('#d9bfd6'); U3.robe(u, a, { c, d, g, skin: sk });
    K.p(PRIM.SPH, 0, 1.13, 0.01, 0.085, 0.12, 0.095, sk).box(0, 1.15, 0.095, 0.055, 0.011, 0.01, g, { e: 2.6, b: 0.005 }); for (let i = 0; i < 2; i++) K.p(PRIM.TOR, 0, 1.32 + i * 0.1, -0.02, 0.2 - i * 0.06, 0.12, 0.2 - i * 0.06, g, { e: 1.9, rx: Math.sin(t * 1.5 + i) * 0.25, rz: Math.cos(t * 1.2 + i) * 0.25 });
    K.p(PRIM.CYL, -0.32, 0.65, 0.12, 0.016, 0.62, 0.016, C3('#3a2038')).p(PRIM.CRY, -0.32, 1.36, 0.12, 0.05, 0.13, 0.05, g, { mat: 8, ry: t }); },
  siren(u, a) { const t = R.t, g = C3('#8cfff0'), c = pop3('#a04a86', 1.5, 1.3), d = pop3('#7a3a68', 1.5, 1.2), sk = C3('#f2c6e6'), h = C3('#ff9ad8'); U3.robe(u, a, { c, d, g, skin: sk });
    K.p(PRIM.SPH, 0, 1.13, 0.01, 0.088, 0.115, 0.095, sk); for (const s of [-1, 1]) K.box(s * 0.035, 1.14, 0.095, 0.018, 0.012, 0.01, g, { e: 2.6, b: 0.005 }).p(PRIM.CONE, s * 0.09, 1.34, -0.06, 0.05, 0.22, 0.05, h, { rx: -0.35 + Math.sin(t * 2 + s) * 0.08, rz: s * -0.45 }); for (let i = 0; i < 5; i++) K.box((i - 2) * 0.035, 0.98 - Math.abs(i - 2) * 0.02, -0.12, 0.018, 0.2, 0.014, h, { rx: 0.2 + Math.sin(t * 2.3 + i) * 0.12 }); },
  wraith(u, a) { const t = R.t, g = C3('#8cd2ff'), c = pop3('#2c3a66', 1.6, 1.5), d = pop3('#1d2540', 1.5, 1.5); const f = 0.12 + Math.sin(t * 2 + u.id) * 0.04; K.t(0, f, 0).rx(0.1 + a.run * 0.3);
    for (let i = 0; i < 8; i++) { const q = i / 8 * TAU; K.push().t(0, 0.72, 0).ry(q).rx(-0.16 - Math.sin(t * 3 + i * 2.1) * 0.1); K.p(PRIM.CONE, 0, -0.32, 0.07, 0.07, 0.34 + (i % 3) * 0.05, 0.02, i % 2 ? c : d, { rx: Math.PI }); K.pop(); }
    K.box(0, 0.86, 0, 0.14, 0.15, 0.09, c, { b: 0.06 }).p(PRIM.SPH, 0, 1.12, -0.02, 0.125, 0.15, 0.13, c).p(PRIM.SPH, 0, 1.1, 0.03, 0.095, 0.11, 0.09, C3('#060a14')).box(0, 1.12, 0.115, 0.05, 0.012, 0.014, g, { e: 3, b: 0.005 });
    K.push().t(-0.12, 0.93, 0.26 - a.rec * 0.08); K.box(0, 0, 0.08, 0.02, 0.03, 0.13, d).p(PRIM.CRY, 0, 0.0, 0.27, 0.022, 0.08, 0.022, g, { mat: 8, rx: Math.PI / 2 }); a.muz = K.pt(0, 0, 0.36); K.pop(); K.limb([-0.17, 0.95, 0], [-0.12, 0.9, 0.24], 0.17, 0.17, [-1, -1, 0], 0.04, 0.035, c, d); K.limb([0.17, 0.95, 0], [0.2, 0.68, 0.14], 0.17, 0.17, [1, -0.5, -1], 0.04, 0.035, c, d); },
  weaver(u, a) { const t = R.t, c = pop3('#3e7a70', 1.5, 1.3), d = pop3('#2f5c55', 1.4, 1.2), g = C3('#6fe8d0');
    U3.human(u, a, { h: 1.05, body: c, leg: d, boot: d, arm: c, fore: d, hand: d, w: 0.74, al: 1.1, gun: { fam: 'pistol' }, torso: () => { for (let i = 0; i < 4; i++) { const s = i < 2 ? -1 : 1, j = i & 1; const e = [s * (0.4 + j * 0.06), 0.52 - j * 0.42 + Math.sin(t * 3 + i * 1.6) * 0.05, -0.12 + Math.cos(t * 2 + i) * 0.05]; const [, p] = K.limb([s * 0.06, 0.26, -0.08], e, 0.26, 0.28, [s * 0.3, 1, -0.6], 0.022, 0.016, d, g); K.sph(p[0], p[1], p[2], 0.022, g, { e: 1.8 }); } K.box(0, 0.2, 0.09, 0.03, 0.1, 0.01, g, { e: 1.1 }); },
      head: () => { K.p(PRIM.SPH, 0, 0.04, 0, 0.09, 0.11, 0.1, C3('#8ff5e0')); for (const [x, y, r] of [[-0.035, 0.07, 0.02], [0.035, 0.07, 0.02], [-0.06, 0.03, 0.014], [0.06, 0.03, 0.014], [0, 0.03, 0.016]]) K.sph(x, y, 0.088, r, C3('#0d2a26')); } }); },
  gnat(u, a) { const t = R.t, y = 0.72 + Math.sin(t * 4 + u.id) * 0.07, c = pop3('#463a58', 1.5, 1.5), d = pop3('#2a2433', 1.4, 1.5), g = C3('#d296ff'); K.t(0, y, 0).rx(0.12 + a.run * 0.35); K.p(PRIM.CRY, 0, 0, 0, 0.15, 0.26, 0.09, c, { rx: Math.PI / 2 }).sph(0, 0.0, 0.17, 0.062, g, { e: 2.6 }).p(PRIM.TOR, 0, 0, 0.13, 0.09, 0.09, 0.09, d, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) { K.box(s * 0.2, 0.05, -0.04, 0.12, 0.012, 0.06, c, { rz: s * (0.35 + Math.sin(t * 38 + u.id) * 0.3), ry: s * 0.3 }).box(s * 0.33, 0.1, -0.06, 0.1, 0.005, 0.04, g, { e: 1.3, rz: s * (0.45 + Math.sin(t * 38 + u.id) * 0.45), b: 0.003 }); } K.p(PRIM.CONE, 0, -0.03, -0.27, 0.05, 0.13, 0.05, d, { rx: -1.7 }); a.muz = K.pt(0, 0, 0.26); },
  drone(u, a) { const t = R.t, y = 0.68 + Math.sin(t * 3 + u.id) * 0.04, c = C3('#7b8a92'), d = C3('#333c43'); K.t(0, y, 0).rx(a.run * 0.3); K.box(0, 0, 0, 0.13, 0.06, 0.15, c, { b: 0.04 }).box(0, -0.07, 0.06, 0.05, 0.03, 0.05, d).sph(0, -0.02, 0.15, 0.032, C3('#9fe870'), { e: 2.4 }); for (const x of [-1, 1]) for (const z of [-1, 1]) { K.bar([x * 0.1, 0.02, z * 0.1], [x * 0.24, 0.05, z * 0.22], 0.014, d); K.p(PRIM.TOR, x * 0.24, 0.07, z * 0.22, 0.1, 0.1, 0.1, d).box(x * 0.24, 0.08, z * 0.22, 0.085, 0.004, 0.012, C3('#dce8ee'), { ry: t * 30 * x }); } },
  watcher(u, a) { const t = R.t, y = 0.82 + Math.sin(t * 2.5 + u.id) * 0.07, c = pop3('#5c5238', 1.4, 1.5), d = pop3('#3a3326', 1.2, 1.5), g = C3('#ffcf6a'); K.t(0, y, 0); K.sph(0, 0, 0, 0.23, c, { mat: 9 }).p(PRIM.SPH, 0, 0, 0.115, 0.165, 0.165, 0.14, C3('#fff3d2'), { e: 0.35 }).p(PRIM.SPH, 0, 0, 0.2, 0.09, 0.09, 0.07, C3('#ffa820'), { e: 1.6 }).p(PRIM.SPH, 0, 0, 0.25, 0.04, 0.055, 0.03, C3('#150d04')); K.p(PRIM.TOR, 0, 0, 0, 0.36, 0.3, 0.36, g, { e: 1.2, rz: 0.3 + Math.sin(t) * 0.2, rx: Math.cos(t * 0.8) * 0.2 }); for (let i = 0; i < 3; i++) { const q = i / 3 * TAU + t * 0.7; K.p(PRIM.CONE, Math.cos(q) * 0.14, -0.27, Math.sin(q) * 0.14, 0.03, 0.12, 0.03, d, { rx: Math.PI }); } K.box(0, 0.2, 0.05, 0.18, 0.035, 0.18, d, { rx: 0.25 - (u.st && u.st.overwatch > 0 ? 0.3 : 0), b: 0.03 }); a.muz = K.pt(0, 0, 0.32); },
  shardling(u, a) { const t = R.t, c = pop3('#7a5fa8', 1.5, 1.3), d = pop3('#4b3a66', 1.3, 1.2), g = C3('#cfa6ff'), y = 0.2 + a.lunge * 0.12; for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, j = (i >> 1) - 1, p = a.ph * 1.4 + i * Math.PI; const f = [s * 0.27, Math.max(0, Math.cos(p)) * 0.08 * a.run + 0.01, j * 0.16 + Math.sin(p) * 0.08 * a.run]; K.limb([s * 0.08, y, j * 0.09], f, 0.17, 0.2, [s * 0.4, 1, 0], 0.02, 0.013, d, d); }
    K.p(PRIM.SPH, 0, y + 0.02, -0.03, 0.14, 0.09, 0.2, c).p(PRIM.SPH, 0, y + 0.01, 0.19, 0.075, 0.065, 0.085, d); for (const s of [-1, 1]) K.sph(s * 0.035, y + 0.035, 0.25, 0.018, C3('#f4dcff'), { e: 2.6 }).p(PRIM.CONE, s * 0.045, y - 0.03, 0.29, 0.014, 0.06, 0.014, g, { rx: 1.7, ry: s * -0.4 }); for (const [x, z, h, r] of [[-0.06, -0.02, 0.15, -0.35], [0.05, 0.02, 0.18, 0.2], [0, -0.13, 0.13, 0], [0.08, -0.12, 0.1, 0.5]]) K.p(PRIM.CRY, x, y + 0.1 + h * 0.5, z, 0.035, h, 0.035, g, { mat: 8, rz: -r, rx: -0.3 }); void t; },
  burster(u, a) { const t = R.t, pr = u.st && u.st.primed; const pu = pr ? Math.sin(t * 14) * 0.5 + 0.5 : Math.sin(t * 3 + u.id) * 0.5 + 0.5, r = 0.27 + pu * (pr ? 0.06 : 0.015), c = pop3('#6f8f3a', 1.5, 1.25), d = pop3('#3f4a2c', 1.3, 1.4), g = pr ? C3('#ff6a3c') : C3('#b6ff6a');
    for (const s of [-1, 1]) { const p = a.ph + (s > 0 ? Math.PI : 0); const [, f] = K.limb([s * 0.12, 0.32, 0], [s * 0.15, 0.04 + Math.max(0, Math.cos(p)) * 0.1 * a.run, Math.sin(p) * 0.16 * a.run], 0.16, 0.17, [s * 0.3, 0, 1], 0.055, 0.05, d, d); K.box(f[0], 0.03 + f[1] * 0.6, f[2] + 0.04, 0.06, 0.03, 0.09, d); }
    K.p(PRIM.LEAF, 0, 0.58, 0, r, r * 1.02, r, c, { ry: u.id }).p(PRIM.SPH, 0, 0.55, 0.1, r * 0.72, r * 0.7, r * 0.74, g, { e: 0.12 + pu * (pr ? 2.2 : 0.3) }); for (const [x, y, z] of [[-0.18, 0.72, 0.08], [0.2, 0.6, 0.06], [0.08, 0.8, -0.1], [-0.12, 0.48, -0.2]]) K.sph(x, y, z, 0.07 + pu * 0.02, g, { e: 0.45 + pu * 0.4 }); K.sph(0, 0.88 + pu * 0.02, 0.12, 0.095, d).box(0, 0.895, 0.205, 0.05, 0.014, 0.012, C3('#ffffc8'), { e: 2.2, b: 0.005 }); for (const s of [-1, 1]) K.bar([s * 0.22, 0.68, 0.05], [s * 0.34, 0.42, 0.16], 0.035, d); },
  ravager(u, a) { const c = pop3('#a8502c', 1.4, 1.15), d = pop3('#5a2a18', 1.4, 1.35), b = C3('#f0dcc0'), g = C3('#ffc850'), y = 0.5 - a.run * 0.04; K.s(1.08); for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, fr = i < 2; const p = a.ph + (i === 0 || i === 3 ? 0 : Math.PI); const [, f] = K.limb([s * 0.2, y, fr ? 0.22 : -0.22], [s * 0.25, 0.04 + Math.max(0, Math.cos(p)) * 0.13 * a.run, (fr ? 0.28 + a.lunge * 0.15 : -0.26) + Math.sin(p) * 0.2 * a.run], 0.26, 0.27, [s * 0.3, 0, fr ? -1 : 1], fr ? 0.09 : 0.075, 0.06, d, d); K.box(f[0], f[1], f[2] + 0.05, 0.075, 0.04, 0.1, d); for (const q of [-1, 0, 1]) K.p(PRIM.CONE, f[0] + q * 0.04, f[1] - 0.01, f[2] + 0.17, 0.018, 0.05, 0.018, b, { rx: 1.6 }); }
    K.push().t(0, y, 0).rx(-0.14); K.p(PRIM.SPH, 0, 0.08, -0.02, 0.26, 0.23, 0.4, d); for (let i = 0; i < 4; i++) K.box(0, 0.27 - Math.abs(i - 1.4) * 0.035, 0.24 - i * 0.17, 0.21 - i * 0.022, 0.055, 0.115, c, { rx: -0.25, b: 0.04 }).p(PRIM.CONE, 0, 0.38 - Math.abs(i - 1.2) * 0.04, 0.2 - i * 0.17, 0.035, 0.09, 0.035, b, { rx: -0.5 }); K.pop();
    K.push().t(0, y + 0.06, 0.42).rx(0.1 - a.lunge * 0.3); K.box(0, 0, 0.04, 0.12, 0.1, 0.14, c, { b: 0.05 }).box(0, -0.09, 0.07, 0.09, 0.03, 0.12, d, { rx: 0.2 + a.lunge * 0.5 }); for (const s of [-1, 1]) K.p(PRIM.CONE, s * 0.13, 0.12, 0.02, 0.04, 0.17, 0.04, b, { rx: 0.7, rz: s * -0.6 }).box(s * 0.075, 0.03, 0.165, 0.022, 0.014, 0.016, g, { e: 2.6, b: 0.006, rz: s * 0.4 }).p(PRIM.CONE, s * 0.05, -0.06, 0.19, 0.016, 0.045, 0.016, b); K.pop(); },
  matron(u, a) { const t = R.t, p = Math.sin(t * 2 + u.id) * 0.5 + 0.5, c = pop3('#5f7a2e', 1.4, 1.25), d = pop3('#3e4a22', 1.3, 1.4), g = C3('#d2f56a'); for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, j = (i >> 1) - 1, q = a.ph * 0.8 + i * Math.PI; K.limb([s * 0.22, 0.42, j * 0.2], [s * 0.56, 0.02 + Math.max(0, Math.cos(q)) * 0.12 * a.run, j * 0.36 + Math.sin(q) * 0.14 * a.run], 0.36, 0.46, [s * 0.35, 1, 0], 0.055, 0.035, d, c); }
    K.p(PRIM.LEAF, 0, 0.78, -0.26, 0.46 + p * 0.02, 0.44, 0.52, c, { rx: -0.25 }).p(PRIM.SPH, 0, 0.55, 0.22, 0.26, 0.22, 0.28, d); for (const [x, y, z, r] of [[-0.28, 0.95, -0.12, 0.13], [0.26, 0.9, -0.2, 0.14], [0.02, 1.12, -0.32, 0.15], [-0.2, 0.7, -0.56, 0.12], [0.22, 0.66, -0.52, 0.11], [0.3, 0.62, 0, 0.09]]) K.sph(x, y, z, r * (0.95 + p * 0.1), g, { e: 0.15 + p * 0.35 });
    K.p(PRIM.SPH, 0, 0.58, 0.5, 0.15, 0.13, 0.16, c); for (const s of [-1, 1]) K.sph(s * 0.06, 0.62, 0.62, 0.028, C3('#f4ffb8'), { e: 2.4 }).sph(s * 0.11, 0.57, 0.59, 0.018, C3('#f4ffb8'), { e: 2.4 }).p(PRIM.CONE, s * 0.06, 0.48, 0.66, 0.025, 0.08, 0.025, d, { rx: 2.4 }); a.muz = K.pt(0, 0.56, 0.7); },
  colossus(u, a) { const t = R.t, c = pop3('#7a8296', 1.3, 1.2), d = C3('#3c424c'), k = C3('#23272d'), g = C3('#ff4a55'), bob = Math.abs(Math.sin(a.ph * 0.6)) * 0.05 * a.run, hip = 0.92 + bob; for (const s of [-1, 1]) { const p = a.ph * 0.6 + (s > 0 ? Math.PI : 0); const [kn, f] = K.limb([s * 0.24, hip, 0], [s * 0.32, 0.12 + Math.max(0, Math.cos(p)) * 0.2 * a.run, Math.sin(p) * 0.32 * a.run + s * -0.06], 0.46, 0.5, [0, 0, -1], 0.11, 0.09, c, d); K.sph(kn[0], kn[1], kn[2], 0.12, k).box(f[0], f[1] - 0.06, f[2] + 0.06, 0.17, 0.06, 0.25, c, { b: 0.04 }).box(f[0], f[1] - 0.04, f[2] + 0.33, 0.13, 0.035, 0.06, d); }
    K.push().t(0, hip, 0).ry(Math.sin(a.ph * 0.6) * 0.08 * a.run).rx(-a.rec * 0.06); K.p(PRIM.CYL, 0, 0.05, 0, 0.22, 0.08, 0.22, k).box(0, 0.42, 0, 0.4, 0.3, 0.32, c, { b: 0.08, mat: 9 }).box(0, 0.3, 0.3, 0.26, 0.14, 0.06, d).box(0, 0.3, 0.365, 0.13, 0.045, 0.01, g, { e: 1.6 + Math.sin(t * 4) * 0.4 }).box(0, 0.78, 0.08, 0.15, 0.09, 0.18, d, { b: 0.04 }).box(0, 0.79, 0.265, 0.1, 0.022, 0.01, g, { e: 3 }).box(0, 0.42, -0.36, 0.24, 0.22, 0.08, d); for (const s of [-1, 1]) K.p(PRIM.CYL, s * 0.13, 0.7, -0.38, 0.055, 0.16, 0.055, k).box(s * 0.47, 0.6, 0, 0.16, 0.15, 0.22, c, { b: 0.06 });
    K.push().t(-0.5, 0.3, 0.12 - a.rec * 0.12); K.box(0, 0, 0.1, 0.13, 0.14, 0.28, d).p(PRIM.CYL, 0, 0, 0.55, 0.09, 0.22, 0.09, k, { rx: Math.PI / 2 }).p(PRIM.CYL, 0, 0, 0.76, 0.115, 0.04, 0.115, c, { rx: Math.PI / 2 }).p(PRIM.CYL, 0, 0, 0.802, 0.065, 0.006, 0.065, g, { rx: Math.PI / 2, e: 1.6 }); a.muz = K.pt(0, 0, 0.84); K.pop();
    K.bar([0.5, 0.52, 0], [0.56, 0.12, 0.16], 0.1, d).box(0.57, 0.0, 0.22, 0.13, 0.12, 0.15, c, { b: 0.05 }); for (const q of [-1, 0, 1]) K.bar([0.57 + q * 0.07, -0.08, 0.32], [0.57 + q * 0.06, -0.2, 0.36], 0.026, k); K.pop(); },
  turret(u, a) { const g = C3('#3fd0c0'), c = C3('#7c8f94'), d = C3('#2e373c'); for (let i = 0; i < 3; i++) { const q = i / 3 * TAU + 0.5; K.bar([0, 0.36, 0], [Math.cos(q) * 0.27, 0.02, Math.sin(q) * 0.27], 0.024, d); K.sph(Math.cos(q) * 0.27, 0.025, Math.sin(q) * 0.27, 0.04, d); } K.p(PRIM.CYL, 0, 0.38, 0, 0.07, 0.05, 0.07, d); K.push().t(0, 0.5, -a.rec * 0.05).ry(Math.sin(R.t * 0.8 + u.id) * 0.25 * (1 - a.aim)); K.box(0, 0.03, 0, 0.15, 0.11, 0.17, c, { b: 0.04, mat: 9 }); for (const s of [-1, 1]) K.p(PRIM.CYL, s * 0.055, 0.02, 0.32, 0.022, 0.17, 0.022, d, { rx: Math.PI / 2 }); K.sph(0, 0.1, 0.16, 0.03, g, { e: 2.4 }).box(0.17, 0.03, -0.04, 0.03, 0.07, 0.09, d); a.muz = K.pt(0, 0.02, 0.5); K.pop(); },
  truck(u, a) { const c = C3('#7f8c94'), d = C3('#2a3036'), o = C3('#ff6a3d'); for (const x of [-1, 1]) for (const z of [-0.36, 0.1, 0.42]) K.p(PRIM.CYL, x * 0.27, 0.13, z, 0.13, 0.055, 0.13, C3('#1b1f22'), { rz: Math.PI / 2 }).p(PRIM.CYL, x * 0.32, 0.13, z, 0.06, 0.012, 0.06, c, { rz: Math.PI / 2 }); K.push().t(0, Math.sin(a.ph) * 0.012 * a.run, 0); K.box(0, 0.2, 0, 0.26, 0.05, 0.6, d).box(0, 0.46, -0.2, 0.29, 0.22, 0.38, c, { b: 0.04, mat: 9 }).box(0, 0.44, -0.2, 0.296, 0.035, 0.385, o, { e: 0.15 }).box(0, 0.4, 0.38, 0.26, 0.17, 0.2, C3('#97a5ad'), { b: 0.06 }).box(0, 0.49, 0.53, 0.21, 0.07, 0.06, C3('#8fd4f0'), { mat: 9, rx: -0.35 }).box(0, 0.26, 0.58, 0.27, 0.05, 0.03, d).box(0, 0.7, -0.2, 0.2, 0.03, 0.26, d); for (const s of [-1, 1]) K.box(s * 0.18, 0.33, 0.59, 0.045, 0.03, 0.012, C3('#ffe2a0'), { e: 2.4 }); K.pop(); },
  core(u) { const t = R.t, p = 0.5 + Math.sin(t * 2.2) * 0.5, g = C3('#5fdcff'), d = C3('#3d474d'); K.p(PRIM.CYL, 0, 0.08, 0, 0.44, 0.08, 0.44, d).p(PRIM.CYL, 0, 0.2, 0, 0.32, 0.05, 0.32, C3('#6b7a82')).p(PRIM.CYL, 0, 0.75, 0, 0.13, 0.52, 0.13, g, { e: 0.35 + p * 0.5 }); for (let i = 0; i < 4; i++) { const q = i / 4 * TAU + 0.78; K.box(Math.cos(q) * 0.22, 0.78, Math.sin(q) * 0.22, 0.04, 0.58, 0.04, d); } K.p(PRIM.CYL, 0, 1.34, 0, 0.29, 0.07, 0.29, C3('#ff6a3d')).p(PRIM.CYL, 0, 1.43, 0, 0.18, 0.04, 0.18, d); for (let i = 0; i < 3; i++) K.p(PRIM.TOR, 0, 0.42 + ((t * 0.25 + i / 3) % 1) * 0.8, 0, 0.36, 0.3, 0.36, g, { e: 1 }); },
  relay(u) { const t = R.t, p = 0.5 + Math.sin(t * 3) * 0.5, c = pop3('#7b3fb8', 1.3, 1.2), g = C3('#d6a0ff'); K.p(PRIM.CYL, 0, 0.06, 0, 0.42, 0.06, 0.42, pop3('#2a1f35', 1.3, 1.5)); K.p(PRIM.CRY, 0, 0.92, 0, 0.2, 0.88, 0.2, c, { mat: 8 }); for (let i = 0; i < 4; i++) { const q = i / 4 * TAU + 0.4; K.p(PRIM.CRY, Math.cos(q) * 0.27, 0.32, Math.sin(q) * 0.27, 0.09, 0.32, 0.09, c, { mat: 8, rz: -Math.cos(q) * 0.3, rx: Math.sin(q) * 0.3 }); } for (let i = 0; i < 3; i++) { const y = 0.5 + ((t * 0.3 + i / 3) % 1) * 1.1; K.p(PRIM.TOR, 0, y, 0, 0.46 - y * 0.14, 0.3, 0.46 - y * 0.14, g, { e: 0.8 + p * 0.5 }); } K.sph(0, 1.9 + p * 0.03, 0, 0.09, g, { e: 3 }); },
  heart(u) { const t = R.t, p = 0.5 + Math.sin(t * 2.4) * 0.5; const cs = ['#7b2f8f', '#a8399c', '#5c2a80', '#8f3bb0', '#6a2e8a']; for (let i = 0; i < 9; i++) { const q = i / 9 * TAU, r = i % 2 ? 0.62 : 0.42, h = i % 2 ? 0.55 : 1.0 + (i % 3) * 0.14; K.p(PRIM.CRY, Math.cos(q) * r, h * 0.85, Math.sin(q) * r, 0.17, h, 0.17, pop3(cs[i % 5], 1.4, 1.25), { mat: 8, rz: -Math.cos(q) * 0.22, rx: Math.sin(q) * 0.22, ry: i }); } const s = 0.27 + p * 0.05; K.p(PRIM.LEAF, 0, 1.18, 0, s, s * 1.3, s, C3('#ff5ac8'), { e: 0.7 + p * 0.9, ry: t * 0.4 }).sph(0, 1.18, 0, s * 0.7, C3('#ffe0f6'), { e: 3 }); for (let i = 0; i < 2; i++) K.p(PRIM.TOR, 0, 1.18, 0, 0.75 + i * 0.16, 0.4, 0.75 + i * 0.16, C3('#ff6ad2'), { e: 0.7, rx: t * (0.5 + i * 0.3), rz: i + t * 0.3 }); },
  corpse(u) { const e = u.team === 'e'; const col = pop3(e ? (ENEMIES[u.kind] ? ENEMIES[u.kind].color : '#777777') : '#6b7079', 1, 0.6); const n = u.structure || u.kind === 'truck' ? 9 : u.big ? 7 : 4; for (let i = 0; i < n; i++) { const q = hash2(u.id, i, 3) * TAU, r = hash2(u.id, i, 7) * (n > 5 ? 0.4 : 0.24), s = 0.04 + hash2(u.id, i, 9) * (n > 5 ? 0.12 : 0.06); K.p(u.mech || u.kind === 'truck' ? PRIM.ROCK : PRIM.CRY, Math.cos(q) * r, s * 0.6, Math.sin(q) * r, s, s * 1.3, s, col, { rx: q, rz: q * 1.7 }); } },
};
U3.vip = U3.civ = U3.soldier;

// ----- scenery -----
const O3 = {
  wall(t, x, y, w) { const c = w.wall, tr = w.trim, H = 46 * PXU; K.box(0, H / 2, 0, 0.5, H / 2, 0.5, c, { mat: w.wm, b: 0.012 }).box(0, H + 0.02, 0, 0.515, 0.035, 0.515, tr, { b: 0.015 }).box(0, 0.05, 0, 0.512, 0.05, 0.512, tr, { b: 0.01 }); if (t.hp < OBJ.wall.hp) O3.cracks(H); },
  window(t, x, y, w) { const H = 46 * PXU, c = w.wall, tr = w.trim; K.box(0, 0.18, 0, 0.5, 0.18, 0.5, c, { mat: w.wm, b: 0.012 }).box(0, 0.375, 0, 0.52, 0.025, 0.52, tr).box(0, H - 0.07, 0, 0.5, 0.07, 0.5, c, { b: 0.012 }).box(0, H + 0.02, 0, 0.515, 0.035, 0.515, tr); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(a * 0.45, 0.7, b * 0.45, 0.05, 0.32, 0.05, tr); for (const a of [-1, 1]) K.box(a * 0.45, 0.7, 0, 0.022, 0.32, 0.022, tr).box(0, 0.7, a * 0.45, 0.022, 0.32, 0.022, tr); if (t.hp >= 2) { const g = K.b, al = K.alpha; K.b = L3.eng.glass; L3.glassN = 1; for (const a of [-1, 1]) K.box(a * 0.45, 0.7, 0, 0.008, 0.3, 0.42, C3('#9fe0ff'), { b: 0.002 }).box(0, 0.7, a * 0.45, 0.42, 0.3, 0.008, C3('#9fe0ff'), { b: 0.002 }); K.b = g; K.alpha = al; } },
  lowwall(t, x, y, w) { K.box(0, 0.16, 0, 0.47, 0.16, 0.47, C3('#a3a9ab'), { mat: 1, b: 0.02 }).box(0, 0.345, 0, 0.495, 0.03, 0.495, C3('#c4c9ca')); },
  thinwall() { K.box(0, 0.5, 0, 0.4, 0.5, 0.4, C3('#c2a878'), { mat: 2, b: 0.01 }).box(0, 1.01, 0, 0.42, 0.025, 0.42, C3('#8a7048')).box(0, 0.5, 0, 0.415, 0.03, 0.415, C3('#8a7048')); },
  sandbag(t, x, y) { const c = [C3('#c9b27c'), C3('#b89f68'), C3('#d6c290')]; for (let l = 0; l < 3; l++) for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2 + (l % 2 ? 0.12 : -0.1); const h = hash2(x * 5 + i, y, l); K.push().ry(q).t((l % 2 ? 0.12 : -0.12), 0.07 + l * 0.125, 0.3); K.box(0, 0, 0, 0.27 - l * 0.02, 0.068, 0.13, c[(h * 3) | 0], { b: 0.062, ry: (h - 0.5) * 0.25, rz: (h - 0.5) * 0.1 }); K.pop(); } },
  fence() { const c = C3('#9a7248'), d = C3('#7a5734'); for (const a of [-1, 1]) { for (const b of [-1, 1]) K.box(a * 0.4, 0.25, b * 0.4, 0.04, 0.25, 0.04, d).p(PRIM.CONE, a * 0.4, 0.53, b * 0.4, 0.05, 0.035, 0.05, d); for (const h of [0.18, 0.37]) K.box(a * 0.4, h, 0, 0.016, 0.035, 0.42, c, { rx: a * 0.02 }).box(0, h, a * 0.4, 0.42, 0.035, 0.016, c, { rz: a * 0.02 }); } },
  log(t, x, y) { K.push().ry(hash2(x, y, 4) * 0.5 - 0.25); K.p(PRIM.CYL, 0, 0.17, 0, 0.17, 0.5, 0.17, C3('#7a5636'), { rz: Math.PI / 2, mat: 4 }); for (const s of [-1, 1]) K.p(PRIM.CYL, s * 0.505, 0.17, 0, 0.13, 0.01, 0.13, C3('#d9b27a'), { rz: Math.PI / 2 }).p(PRIM.CYL, s * 0.512, 0.17, 0, 0.06, 0.01, 0.06, C3('#a87c46'), { rz: Math.PI / 2 }); K.p(PRIM.CONE, 0.15, 0.36, 0.05, 0.045, 0.1, 0.045, C3('#7a5636'), { rz: -0.5 }).p(PRIM.LEAF, -0.2, 0.33, 0.02, 0.14, 0.05, 0.11, C3('#6f9a3e')); K.pop(); },
  crate(t, x, y) { const q = (hash2(x, y, 5) - 0.5) * 0.5, c = C3('#b98a50'), d = C3('#8a6236'); K.push().ry(q); K.box(0, 0.28, 0, 0.3, 0.28, 0.3, c, { mat: 2, b: 0.015 }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(a * 0.285, 0.28, b * 0.285, 0.04, 0.295, 0.04, d).box(a * 0.285, b > 0 ? 0.535 : 0.035, 0, 0.038, 0.038, 0.29, d).box(0, b > 0 ? 0.535 : 0.035, a * 0.285, 0.29, 0.038, 0.038, d); if (hash2(x, y, 6) > 0.6) K.box(0.06, 0.68, 0.03, 0.17, 0.12, 0.17, c, { mat: 2, ry: 0.5 }); K.pop(); },
  hay(t, x, y) { K.push().ry(hash2(x, y, 5) * 3); K.p(PRIM.CYL, 0, 0.29, 0, 0.29, 0.31, 0.29, C3('#e0bb58'), { rz: Math.PI / 2, mat: 4 }); for (const s of [-1, 1]) K.p(PRIM.TOR, s * 0.16, 0.29, 0, 0.3, 0.18, 0.3, C3('#a87f30'), { rz: Math.PI / 2 }).p(PRIM.CYL, s * 0.316, 0.29, 0, 0.17, 0.006, 0.17, C3('#c99c3e'), { rz: Math.PI / 2 }); K.pop(); },
  console(t, x, y) { K.push().ry([0, 1, 2, 3][(hash2(x, y, 2) * 4) | 0] * Math.PI / 2); K.box(0, 0.2, 0, 0.3, 0.2, 0.2, C3('#5b6972'), { b: 0.03, mat: 9 }).box(0, 0.43, 0.07, 0.3, 0.02, 0.15, C3('#3a464e'), { rx: 0.35 }).box(0, 0.45, 0.075, 0.24, 0.012, 0.1, C3('#48d8ff'), { rx: 0.35, e: 1.1, b: 0.004 }).box(0, 0.62, -0.13, 0.26, 0.17, 0.025, C3('#2b353c')).box(0, 0.62, -0.1, 0.23, 0.14, 0.006, C3('#36c8f2'), { e: 1.3, b: 0.004 }); for (let i = 0; i < 4; i++) K.box(-0.12 + i * 0.05, 0.6 + (i % 3) * 0.03, -0.092, 0.018, 0.02 + (i % 3) * 0.03, 0.004, C3('#e8fbff'), { e: 1.5, b: 0.002 }); K.pop(); },
  car(t, x, y) { const c = [C3('#c0443c'), C3('#3f78c2'), C3('#d9c58a')][(t.v || 0) % 3], d = C3('#262c31'), gl = C3('#7fc4de'); const br = t.hp < OBJ.car.hp; K.push().ry(hash2(x, y, 3) > 0.5 ? 0 : Math.PI / 2); for (const a of [-1, 1]) for (const z of [-0.29, 0.29]) K.p(PRIM.CYL, a * 0.29, 0.11, z, 0.11, 0.05, 0.11, C3('#1b1f22'), { rz: Math.PI / 2 }).p(PRIM.CYL, a * 0.338, 0.11, z, 0.055, 0.008, 0.055, C3('#b8c2c8'), { rz: Math.PI / 2 }); K.box(0, 0.2, 0, 0.32, 0.1, 0.5, c, { b: 0.05, mat: 9 }).box(0, 0.37, -0.05, 0.26, 0.1, 0.26, c, { b: 0.05, mat: 9 }).box(0, 0.37, -0.05, 0.268, 0.065, 0.2, gl, { mat: 9, b: 0.02 }).box(0, 0.36, -0.05, 0.21, 0.07, 0.268, gl, { mat: 9, b: 0.02 }); for (const s of [-1, 1]) K.box(s * 0.22, 0.22, 0.5, 0.05, 0.03, 0.01, C3('#ffe9b0'), { e: br ? 0 : 1.2 }).box(s * 0.22, 0.22, -0.5, 0.05, 0.03, 0.01, C3('#ff3b30'), { e: 0.7 }).box(0, 0.12, s * 0.5, 0.3, 0.03, 0.025, d); if (br) K.box(0.05, 0.33, 0.33, 0.2, 0.012, 0.15, d, { rx: -0.5 }); K.pop(); },
  barrel(t, x, y) { K.push().ry(hash2(x, y, 1) * 6); K.p(PRIM.CYL, 0, 0.26, 0, 0.2, 0.26, 0.2, C3('#d8452f')); for (const h of [0.04, 0.26, 0.48]) K.p(PRIM.CYL, 0, h, 0, 0.215, 0.02, 0.215, C3('#a3301f')); K.p(PRIM.CYL, 0, 0.37, 0, 0.206, 0.045, 0.206, C3('#ffcc4d')).p(PRIM.CYL, 0.08, 0.53, 0, 0.035, 0.015, 0.035, C3('#33393e')); K.pop(); },
  container(t, x, y, w) { const c = [C3('#c25238'), C3('#3a9aa2'), C3('#d9a43c')][(t.v || 0) % 3], H = 44 * PXU / 2, d = c.map(v => v * 0.6); K.box(0, H, 0, 0.485, H, 0.485, c, { mat: 3, b: 0.01 }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(a * 0.46, H, b * 0.46, 0.045, H + 0.01, 0.045, d); for (const a of [-1, 1]) for (const h of [0.04, H * 2 - 0.02]) K.box(a * 0.46, h, 0, 0.04, 0.035, 0.46, d).box(0, h, a * 0.46, 0.46, 0.035, 0.04, d); void w; },
  tree(t, x, y, w) { const h = hash2(x, y, 11), h2 = hash2(x, y, 12), v = (t.v || 0) % 3; K.push().ry(h * 6).s(0.94 + h2 * 0.22);
    if (w.bio === 'desert') { const c = C3('#6f9a4a'); K.p(PRIM.CYL, 0, 0.5, 0, 0.13, 0.5, 0.13, c, { mat: 4 }).sph(0, 1, 0, 0.13, c); for (const s of [-1, 1]) K.bar([s * 0.1, 0.5 + s * 0.1, 0], [s * 0.32, 0.55 + s * 0.1, 0], 0.08, c).bar([s * 0.32, 0.55 + s * 0.1, 0], [s * 0.32, 0.85 + s * 0.1, 0], 0.08, c); }
    else if ((w.bio === 'forest' ? h2 > 0.4 : h2 > 0.82)) { const c = [C3('#2f7a4a'), C3('#3b8a4e'), C3('#27694a')][v]; K.p(PRIM.CYL, 0, 0.2, 0, 0.07, 0.2, 0.07, C3('#6b4a30'), { mat: 4 }); for (let i = 0; i < 4; i++) K.p(PRIM.CONE, 0, 0.5 + i * 0.29, 0, 0.47 - i * 0.1, 0.27, 0.47 - i * 0.1, i % 2 ? c : c.map(q => q * 1.25), { mat: 10, w: 0.008 * (i + 1), ry: i }); }
    else { const c = [C3('#5a9a3c'), C3('#74aa3e'), C3('#4a8a44')][v]; K.p(PRIM.FRU, 0, 0.36, 0, 0.1, 0.36, 0.1, C3('#7a5636'), { mat: 4 }).bar([0, 0.55, 0], [0.18, 0.85, 0.05], 0.035, C3('#7a5636')); for (const [a, b, d, r, k] of [[-0.18, 0.92, 0.1, 0.31, 0.9], [0.21, 0.98, -0.06, 0.3, 1], [0, 1.27, 0, 0.33, 1.2], [0.02, 0.92, -0.22, 0.27, 0.85]]) K.p(PRIM.LEAF, a, b, d, r, r * 0.86, r, c.map(q => q * k), { mat: 10, w: 0.02, ry: a * 9 }); }
    K.pop(); },
  rock(t, x, y, w) { const c = w.bio === 'desert' ? C3('#c08a5a') : w.bio === 'spire' ? C3('#5a4470') : C3('#9a9c9c'); K.push().ry(hash2(x, y, 2) * 6); K.p(PRIM.ROCK, -0.04, 0.32, 0, 0.45, 0.5, 0.42, c, { mat: 7 }).p(PRIM.ROCK, 0.26, 0.14, 0.2, 0.2, 0.22, 0.2, c, { mat: 7, ry: 2 }).p(PRIM.ROCK, -0.28, 0.1, 0.24, 0.14, 0.14, 0.15, c, { mat: 7, ry: 4 }); if (w.bio !== 'desert' && w.bio !== 'spire') K.p(PRIM.LEAF, -0.08, 0.74, 0, 0.24, 0.06, 0.2, C3('#7aa648')); K.pop(); },
  stone(t, x, y, w) { const c = w.bio === 'desert' ? C3('#cfa06c') : C3('#a8a69e'); K.push().ry(hash2(x, y, 2) * 6); K.p(PRIM.ROCK, 0, 0.16, 0, 0.36, 0.25, 0.3, c, { mat: 7 }).p(PRIM.ROCK, 0.27, 0.07, 0.12, 0.12, 0.1, 0.12, c, { mat: 7 }); K.pop(); },
  crystal(t, x, y) { const c = [pop3('#9a4fe0', 1.3, 1.1), pop3('#c060f0', 1.2, 1.05), pop3('#6d44d0', 1.3, 1.15)][(t.v || 0) % 3]; K.push().ry(hash2(x, y, 2) * 6); K.p(PRIM.CRY, 0, 0.72, 0, 0.2, 0.74, 0.2, c, { mat: 8, rz: 0.08 }); for (const [a, b, h, r] of [[0.22, 0.1, 0.42, -0.35], [-0.22, 0.08, 0.34, 0.45], [0.02, -0.24, 0.3, -0.1], [-0.08, 0.26, 0.24, 0.15]]) K.p(PRIM.CRY, a, h * 0.8, b, 0.1, h, 0.1, c, { mat: 8, rz: r, rx: b * 1.6 }); K.p(PRIM.ROCK, 0, 0.03, 0, 0.38, 0.1, 0.36, C3('#3a2c4a'), { mat: 7 }); K.pop(); },
  shard(t, x, y) { const c = [pop3('#9a4fe0', 1.3, 1.1), pop3('#c060f0', 1.2, 1.05), pop3('#6d44d0', 1.3, 1.15)][(t.v || 0) % 3]; K.push().ry(hash2(x, y, 2) * 6); for (const [a, b, h, r] of [[0, 0, 0.32, 0.1], [0.18, 0.06, 0.22, -0.4], [-0.17, 0.06, 0.2, 0.5], [0.03, -0.18, 0.17, 0]]) K.p(PRIM.CRY, a, h * 0.8, b, 0.095, h, 0.095, c, { mat: 8, rz: r, rx: b * 2 }); K.pop(); },
  barricade(t) { const b2 = t.o === 'barricade2', h = b2 ? 0.36 : 0.23; K.box(0, h, 0, 0.42, h, 0.2, C3('#66737a'), { b: 0.03, mat: 9 }).box(0, h, 0.205, 0.4, h * 0.42, 0.012, C3('#2b3238'), { mat: 5, b: 0.004 }).box(0, h, -0.205, 0.4, h * 0.42, 0.012, C3('#2b3238'), { mat: 5, b: 0.004 }).box(0, 0.04, 0, 0.44, 0.04, 0.34, C3('#424c53')); for (const s of [-1, 1]) K.box(s * 0.44, h, 0, 0.03, h + 0.03, 0.24, C3('#424c53')); if (b2) K.box(0, h * 2 + 0.01, 0, 0.36, 0.02, 0.05, C3('#3fd0c0'), { e: 1.5 }); },
  cracks(H) { K.box(0.2, H * 0.6, 0.5, 0.14, 0.02, 0.006, C3('#2a2c30'), { rz: 0.7, b: 0.002 }).box(0.06, H * 0.72, 0.5, 0.1, 0.016, 0.006, C3('#2a2c30'), { rz: -0.5, b: 0.002 }).box(0.5, H * 0.5, -0.1, 0.006, 0.02, 0.15, C3('#2a2c30'), { rx: 0.7, b: 0.002 }); },
  rubble(t, x, y) { const o = t.rubble, wood = ['crate', 'fence', 'log', 'thinwall', 'tree', 'hay'].includes(o), met = ['car', 'container', 'barrel', 'console'].includes(o), cr = o === 'crystal' || o === 'shard'; const c = cr ? pop3('#8a4fd0', 1.2, 1) : wood ? C3('#8a6440') : met ? C3('#5a636a') : C3('#a29f96'); for (let i = 0; i < 6; i++) { const a = hash2(x, y, 60 + i) * TAU, r = 0.12 + hash2(x, y, 70 + i) * 0.3, s = 0.035 + hash2(x, y, 80 + i) * 0.055; K.p(wood ? PRIM.BOX : cr ? PRIM.CRY : PRIM.ROCK, Math.cos(a) * r, s * 0.6, Math.sin(a) * r, s * (wood ? 2 : 1), s * (wood ? 0.35 : 0.8), s, c, { ry: a * 3, mat: wood ? 2 : cr ? 8 : 0, b: 0.01 }); } },
};
O3.barricade2 = O3.barricade;
const HULL_DEBRIS = { wall: 14, container: 16, car: 16, rock: 12, crystal: 14, thinwall: 12, window: 12, tree: 12 };

// each biome's light, sky and film look. Colours are linear light
const ENV3 = {
  urban: { sunC: [1.35, 1.12, 0.86], sky: [0.34, 0.42, 0.58], gnd: [0.17, 0.17, 0.24], top: [0.10, 0.26, 0.46], bot: [0.40, 0.50, 0.56], wall: '#c08a72', trim: '#e0d6c4', wm: 1, lift: [0, 0.006, 0.016], gain: [1.02, 1, 0.97] },
  rural: { sunC: [1.45, 1.16, 0.78], sky: [0.34, 0.45, 0.56], gnd: [0.20, 0.17, 0.19], top: [0.10, 0.32, 0.55], bot: [0.62, 0.58, 0.46], sat: 1.04, wall: '#c98f5f', trim: '#7a5238', wm: 2, lift: [0.006, 0.004, 0.012], gain: [1.04, 1, 0.94] },
  forest: { sunC: [1.28, 1.14, 0.74], sky: [0.28, 0.43, 0.46], gnd: [0.13, 0.17, 0.18], top: [0.08, 0.28, 0.34], bot: [0.34, 0.46, 0.40], sat: 1.0, wall: '#a8764a', trim: '#5f4430', wm: 2, lift: [0, 0.01, 0.012], gain: [1.01, 1.02, 0.95] },
  industrial: { sunC: [1.28, 1.10, 0.90], sky: [0.32, 0.41, 0.56], gnd: [0.16, 0.17, 0.23], top: [0.16, 0.24, 0.36], bot: [0.58, 0.50, 0.42], wall: '#8f9ca6', trim: '#55616b', wm: 3, lift: [0.004, 0.006, 0.016], gain: [1.02, 1, 0.97] },
  desert: { sunC: [1.60, 1.22, 0.76], sky: [0.40, 0.45, 0.56], gnd: [0.28, 0.19, 0.19], top: [0.12, 0.36, 0.60], bot: [0.80, 0.60, 0.40], sat: 0.98, wall: '#dcb27c', trim: '#a87848', wm: 1, lift: [0.012, 0.004, 0.012], gain: [1.04, 0.99, 0.92] },
  base: { sunC: [1.18, 1.14, 1.06], sky: [0.34, 0.44, 0.60], gnd: [0.15, 0.17, 0.25], top: [0.07, 0.15, 0.28], bot: [0.24, 0.34, 0.46], wall: '#94a2ae', trim: '#4d5a66', wm: 0, lift: [0, 0.008, 0.02], gain: [0.98, 1, 1.03] },
  spire: { sunC: [1.10, 0.78, 1.18], sky: [0.38, 0.28, 0.58], gnd: [0.16, 0.09, 0.26], top: [0.10, 0.03, 0.22], bot: [0.46, 0.13, 0.48], wall: '#7a5c96', trim: '#463258', wm: 7, lift: [0.012, 0, 0.026], gain: [1.02, 0.97, 1.05] },
};
const FLOOR3 = ['grass', 'dirt', 'sand', 'asphalt', 'concrete', 'wood', 'tile', 'metal', 'gravel', 'spire'];
const FCOL3 = [].concat(...['#648c48', '#9c7648', '#dcb97a', '#4b5464', '#808880', '#a97a48', '#b6bdb8', '#74818b', '#8b867b', '#43305a'].map(C3)), FPAT3 = [].concat(...['#7d8c4a', '#83603c', '#c79f62', '#414957', '#727d78', '#98693c', '#a3aba6', '#66737d', '#7a756b', '#362648'].map(C3));

const L3 = {
  eng: null, on: false, failed: false, yaw: 0, yawT: 0, az: Math.PI / 4, an: new Map(), parts: [], puffs: [], fade: new Map(), vis: null, q: 1, slow: 0, act: 0, actT: 0, shot: null, time: 0,
  wanted() { return (Settings.look || '3d') === '3d' && !this.failed; },
  live() { return this.on && !!this.eng && !!B && !!this.vis; },
  boot() {
    if (this.eng || this.failed) return;
    try {
      const cv = this.cv = document.createElement('canvas'); $('#gl3Wrap').appendChild(cv); this.eng = new Engine3(cv);
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.fail('context lost'); });
    } catch (e) { this.fail(e); }
  },
  // no WebGL2, or the graphics driver gave up: carry on in the Classic look instead of a black screen
  fail(e) { console.error(e); this.failed = true; this.eng = null; this.on = false; const w = $('#gl3Wrap'); if (w) { w.innerHTML = ''; w.classList.add('hidden'); } if (B) { R.floorDirty = R.fogDirty = true; } if (typeof Game !== 'undefined') Game.toast('3D graphics are not available here, so the Classic look is on'); },
  newBattle() {
    this.on = this.wanted(); if (this.on) this.boot(); this.on = this.on && !!this.eng;
    $('#gl3Wrap').classList.toggle('hidden', !this.on); $('#scr-tac').classList.toggle('look3d', this.on); if (!this.on || !B) { this.vis = null; return; }
    this.an.clear(); this.parts = []; this.puffs = []; this.fade.clear(); this.shot = null; this.act = 0; this.yaw = this.yawT; this.q = 1; this.slow = 0; this.slowN = 0;
    const N = B.tiles.length; this.po = B.tiles.map(t => t.o); this.ph = B.tiles.map(t => t.hp); this.vis = new Float32Array(N); for (let i = 0; i < N; i++) this.vis[i] = B.vis[i] ? 1 : B.seen[i] ? 0.5 : 0;
    this.vb = new Uint8Array(N * 2); this.oa = new Uint8Array(N * 4); this.ob = new Uint8Array(N * 4); this.buildGround(); this.dirty = true; this.tileDirty = true; R.cam.z = (R.w < 700 ? 1.3 : 1.5) * (Settings.cam === 'near' ? 7 / 6 : Settings.cam === 'wide' ? 0.78 : 1); this.keepFocus();
  },
  settingChanged() { const z = R.cam.z; if (!B || Game.cur !== 'tac') { this.on = false; if (Game.cur === 'menu' && typeof Title3 !== 'undefined') { Title3.stop(); Title3.start(); } return; } const tgt = this.live() ? this.target() : null; this.newBattle(); R.cam.z = clamp(z, 0.42, this.on ? 2.6 : 1.9); if (!this.on) { R.floorDirty = R.fogDirty = true; } if (tgt) { const [x, y] = iso(tgt[0], tgt[1]); R.cam.x = x; R.cam.y = y; R.cam.tx = null; } },
  // the first look at a battle: the whole squad, a little of the ground ahead, and clear of the panels
  openView() {
    if (!this.live()) return; const s = B.units.filter(u => u.team === mySide() && u.alive && !u.gone && !u.captive && !u.structure); if (!s.length) return;
    const x = s.reduce((a, u) => a + u.x, 0) / s.length, y = s.reduce((a, u) => a + u.y, 0) / s.length, dx = (B.W - 1) / 2 - x, dy = (B.H - 1) / 2 - y, d = Math.hypot(dx, dy) || 1, n = Math.min(d, R.w < 700 ? 1 : 1.8);
    R.focus(x + dx / d * n, y + dy / d * n, true);
  },
  keepFocus() { const s = B.sel || B.units.find(u => u.team === mySide() && u.alive); if (s) R.focus(s.x, s.y, true); },

  // ----- camera: a perspective lens that keeps the classic camera's position and zoom, plus free rotation -----
  rot(x, y, a) { const cx = (B.W - 1) / 2, cy = (B.H - 1) / 2, c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; },
  iso(x, y) { const [a, b] = this.rot(x, y, this.yaw); return [(a - b) * HW, (a + b) * HH]; },
  unIso(ix, iy) { return this.rot((ix / HW + iy / HH) / 2, (iy / HH - ix / HW) / 2, -this.yaw); },
  target() { return this.unIso(R.cam.x, R.cam.y); },
  setYaw(y) { const c = R.cam, t = this.target(), q = c.tx !== null ? this.unIso(c.tx, c.ty) : null; this.yaw = y; [c.x, c.y] = this.iso(t[0], t[1]); if (q) [c.tx, c.ty] = this.iso(q[0], q[1]); },
  turn(n) { this.yawT = Math.round((this.yawT + n * Math.PI / 4) / (Math.PI / 4)) * Math.PI / 4; if (Settings.reduceMotion) this.setYaw(this.yawT); },
  orbit(dx, dy) { this.yawT += dx * 0.006; this.setYaw(this.yawT); this.tilt = clamp((this.tilt || 0) + dy * 0.004, -0.22, 0.42); },
  camera(dt) {
    if (Math.abs(this.yawT - this.yaw) > 0.0005) this.setYaw(ease(this.yaw, this.yawT, 9, dt));
    const e = this.eng, z = R.zf || R.cam.z, [tx, tz] = this.target(), h = R.h; const pit = clamp(0.93 - (z - 0.42) * 0.27 + (this.tilt || 0), 0.38, 1.35); this.pit = pit;
    let fov = 0.44, D = h / (2 * Math.tan(fov / 2) * PPU * z); const az = Math.PI / 4 - this.yaw; // ground direction from the target toward the camera
    const g = [Math.sin(az), Math.cos(az)]; this.g = g; let t = [tx, 0.35, tz], eye = [tx + g[0] * Math.cos(pit) * D, 0.35 + Math.sin(pit) * D, tz + g[1] * Math.cos(pit) * D];
    this.act = ease(this.act, this.shot ? 1 : 0, this.shot ? 7 : 6, dt); if (this.act < 0.003) this.act = 0;
    if (this.act && this.last) { const k = this.act * this.act * (3 - 2 * this.act), s = this.last; eye = eye.map((v, i) => lerp(v, s.eye[i], k)); t = t.map((v, i) => lerp(v, s.at[i], k)); fov = lerp(fov, 0.92, k); D = Math.hypot(eye[0] - t[0], eye[1] - t[1], eye[2] - t[2]); }
    const mc = this.menuOn && this.menuCam; if (mc) { eye = mc.eye; t = mc.at; fov = 0.62; D = Math.hypot(eye[0] - t[0], eye[1] - t[1], eye[2] - t[2]); }
    const n = Math.max(0.08, D * 0.12), fr = D + 90, v = M4.look(eye, t), p = M4.persp(fov, R.w / R.h, n, fr);
    if (mc) p[8] -= mc.sh; else if (R.shx || R.shy) { const sx = 2 * R.shx / R.w, sy = -2 * R.shy / R.h; p[8] -= sx; p[9] -= sy; }
    this.cam = { eye, t: mc || this.act > 0.5 ? [t[0], 0, t[2]] : [tx, 0, tz], vp: M4.mul(p, v.m), p, n, fr, D, r: v.r, u: v.u, f: v.f, shR: clamp(Math.hypot(R.w, R.h * 1.5) / (PPU * z) * 0.62, 9, 46) + this.act * 4 }; if (mc) this.cam.shR = 13; void e;
  },
  screen(x, h, y) { const m = this.cam.vp, w = m[3] * x + m[7] * h + m[11] * y + m[15]; if (w < 0.01) return [-9999, -9999, 0]; return [((m[0] * x + m[4] * h + m[8] * y + m[12]) / w * 0.5 + 0.5) * R.w, (0.5 - (m[1] * x + m[5] * h + m[9] * y + m[13]) / w * 0.5) * R.h, w]; },
  ray(sx, sy, h = 0) { const m = M4.inv(this.cam.vp), x = sx / R.w * 2 - 1, y = 1 - sy / R.h * 2, w = m[3] * x + m[7] * y + m[11] + m[15]; const p = [0, 1, 2].map(i => (m[i] * x + m[4 + i] * y + m[8 + i] + m[12 + i]) / w), e = this.cam.eye; let dy = p[1] - e[1]; if (dy > -1e-4) dy = -1e-4; const k = Math.min((h - e[1]) / dy, 400); return [e[0] + (p[0] - e[0]) * k, e[2] + (p[2] - e[2]) * k]; },
  pan(dx, dy) { if (!this.cam) return; const z = R.cam.z * PPU, s = Math.sin(this.pit || 0.8), g = this.g, a = dx / z, b = dy / (z * s), t = this.target(); [R.cam.x, R.cam.y] = this.iso(t[0] + g[1] * a + g[0] * b, t[1] - g[0] * a + g[1] * b); R.cam.tx = null; },
  zoomAt(sx, sy, f) { const c = R.cam, z1 = clamp(c.z * f, 0.42, 2.6); if (z1 === c.z || !this.cam) return; const p = this.ray(sx, sy), t = this.target(), k = 1 - c.z / z1; c.z = z1; [c.x, c.y] = this.iso(t[0] + (p[0] - t[0]) * k, t[1] + (p[1] - t[1]) * k); c.tx = null; },
  // over-the-shoulder camera for a shot
  frameShot(a, t) { const dx = t.x - a.rx, dy = t.y - a.ry, L = Math.hypot(dx, dy) || 1, fx = dx / L, fy = dy / L, h = this.lift(a), h2 = this.lift(t), s = 0.62, tall = unitH(a) * PXU; const back = 1.75 + (a.big ? 1 : 0); this.last = { eye: [a.rx - fx * back + fy * s, h + Math.max(1.5, tall + 0.35), a.ry - fy * back - fx * s], at: [lerp(a.rx, t.x, Math.min(1, 3.5 / L)) - fy * 0.12, lerp(h, h2, Math.min(1, 3.5 / L)) + 0.72, lerp(a.ry, t.y, Math.min(1, 3.5 / L)) + fx * 0.12] }; this.shot = this.last; },
  lift(u) { const s = this.an.get(u.id); return s ? s.y : elevPx(u.rx, u.ry) * PXU; },

  // ----- ground mesh and per-tile data -----
  buildGround() {
    const W = B.W, H = B.H, v = []; const T = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? null : B.tiles[y * W + x]; const wat = t => t && t.o === 'water'; const ht = t => !t ? -0.62 : wat(t) ? -0.17 : t.e ? E3 : 0;
    const q = (a, b, c, d, n) => { for (const p of [a, b, c, a, c, d]) v.push(...p, ...n); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = T(x, y), h = ht(t), l = x - 0.5, r = x + 0.5, u = y - 0.5, d = y + 0.5; q([l, h, u], [l, h, d], [r, h, d], [r, h, u], [0, 1, 0]);
      let o = ht(T(x + 1, y)); if (o < h) q([r, h, d], [r, o, d], [r, o, u], [r, h, u], [1, 0, 0]); o = ht(T(x - 1, y)); if (o < h) q([l, h, u], [l, o, u], [l, o, d], [l, h, d], [-1, 0, 0]);
      o = ht(T(x, y + 1)); if (o < h) q([l, h, d], [l, o, d], [r, o, d], [r, h, d], [0, 0, 1]); o = ht(T(x, y - 1)); if (o < h) q([r, h, u], [r, o, u], [l, o, u], [l, h, u], [0, 0, -1]); }
    this.eng.ground(v);
    // grass, flowers and pebbles
    const g = this.eng.grass; g.reset(); K.reset(g, 0); const bio = B.mission.biome; K.id = 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = T(x, y); if (t.f !== 'grass' && !(bio === 'desert' && t.f === 'sand' && hash2(x, y, 90) > 0.8) || wat(t) || t.inside || t.bridge) continue; const n = bio === 'desert' ? 2 : 3 + (vnoise(x * 0.4, y * 0.4) * 7 | 0); for (let i = 0; i < n; i++) { const a = x + hash2(x, y, 100 + i) - 0.5, b = y + hash2(x, y, 120 + i) - 0.5, s = 0.07 + hash2(x, y, 140 + i) * 0.09, k = 0.8 + hash2(x, y, 160 + i) * 0.5; K.p(PRIM.TUFT, a, ht(t), b, s, s * 1.5, s, bio === 'desert' ? C3('#b79a52') : C3('#7aa24c').map(c => c * k), { ry: i * 2.1, w: 0.03 }); if (bio !== 'desert' && hash2(x, y, 180 + i) > 0.955) K.sph(a, ht(t) + s * 1.6, b, 0.028, [C3('#fff0c0'), C3('#ff9ac0'), C3('#ffd24f')][i % 3], { w: 0.03 }); } }
    g.upload(true);
  },
  tileData() {
    const N = B.tiles.length, d = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { const t = B.tiles[i]; d[i * 4] = Math.max(0, FLOOR3.indexOf(t.f)); d[i * 4 + 1] = ((t.v || 0) & 3) | ((t.mark || 0) & 3) << 2 | (t.inside ? 16 : 0); d[i * 4 + 2] = (t.scorch ? 1 : 0) | ((t.splat || 0) & 3) << 1 | (t.o === 'water' ? 8 : 0) | ((t.bridge ? (t.bridge === 2 ? 1 : 2) : 0) & 3) << 4 | (t.stair ? 64 : 0); d[i * 4 + 3] = t.e ? 1 : 0; } this.eng.data('tile', B.W, B.H, d, 4, false); this.tileDirty = false;
  },
  drawObj(i, b, al) { const t = B.tiles[i], x = i % B.W, y = (i / B.W) | 0; const w = this.envW; K.reset(b, 6 + (i * 37) % 190); K.alpha = al; K.t(x, t.e ? E3 : 0, y); const joined = t.o === 'wall' || t.o === 'window' || t.o === 'container'; if (joined) K.id = 5 + ({ wall: 0, window: 0, container: 1 + (t.v || 0) % 3 })[t.o]; if (O3[t.o]) O3[t.o](t, x, y, w); else K.box(0, 0.2, 0, 0.42, 0.2, 0.42, C3('#8a8a8a')); },
  buildStatic(fd) {
    const b = this.eng.stat; b.reset(); this.dirty = false; this.fdKey = fd.key; this.eng.glassS = [];
    for (let i = 0; i < B.tiles.length; i++) { const t = B.tiles[i], x = i % B.W, y = (i / B.W) | 0;
      if (t.o && !OBJ[t.o].flat && !this.fade.has(i) && t.o !== 'window') this.drawObj(i, b, 1);
      if (t.rubble && !t.o) { K.reset(b, 4); K.id = 6 + (i * 11) % 200; K.t(x, t.e ? E3 : 0, y); O3.rubble(t, x, y); }
      if (t.stair) for (const [dx, dy] of D4) { const n = x + dx, m = y + dy; if (!inb(n, m)) continue; const q = B.tiles[m * B.W + n]; if (q.e || (q.o && !OBJ[q.o].vault)) continue; K.reset(b, 197); K.t(x, 0, y).ry(Math.atan2(dx, dy)); for (let s = 0; s < 2; s++) K.box(0, E3 * (0.66 - s * 0.33) / 2, 0.57 + s * 0.14, 0.4, E3 * (0.66 - s * 0.33) / 2, 0.075, C3(s ? '#a9a294' : '#bdb6a6'), { b: 0.012 }); }
      if (t.bridge) { const wx = x, hz = t.bridge === 2; for (const s of [-1, 1]) { const q = hz ? [x, y + s] : [x + s, y]; if (inb(q[0], q[1]) && B.tiles[q[1] * B.W + q[0]].o === 'water') { K.reset(b, 198); K.t(wx, 0, y).ry(hz ? 0 : Math.PI / 2); const z = hz ? s * 0.47 : s * 0.47; K.box(0, 0.05, z, 0.5, 0.05, 0.035, C3('#7a5636'), { mat: 2 }).box(0.3, 0.12, z, 0.04, 0.12, 0.04, C3('#6b4a30')); } } } }
    b.upload(false);
  },
  // tall cover standing between the camera and the squad turns see-through with a dither
  occluders(dt) {
    const f = [], g = this.g; for (const u of B.units) if (u.team === mySide() && u.alive && !u.gone) f.push([u.rx, u.ry]); if (UI.hover && ['move', 'breach', 'tile'].includes(UI.mode) && myTurn()) f.push(UI.hover); const tg = UI.mode === 'target' && UI.targets[UI.ti]; if (tg) f.push([tg.x, tg.y]); if (this.shot) { const s = this.last; for (let k = 0; k < 1; k += 0.12) f.push([lerp(s.eye[0], s.at[0], k), lerp(s.eye[2], s.at[2], k), 1]); }
    const want = new Set(), reach = 1.55 / Math.tan(this.pit); for (const [x, y, near] of f) { const r = 3; for (let ty = Math.round(y) - r; ty <= y + r; ty++) for (let tx = Math.round(x) - r; tx <= x + r; tx++) { if (!inb(tx, ty)) continue; const t = B.tiles[ty * B.W + tx]; if (!t.o || OBJ[t.o].h < 26) continue; const dx = tx - x, dy = ty - y; if (near) { if (Math.hypot(dx, dy) < 1) want.add(ty * B.W + tx); continue; } const al = dx * g[0] + dy * g[1], la = Math.abs(dx * g[1] - dy * g[0]); if (al > 0.45 && al < reach + 0.5 && la < 0.78) want.add(ty * B.W + tx); } }
    let ch = false; for (const i of want) if (!this.fade.has(i)) { this.fade.set(i, 1); ch = true; } for (const [i, a] of this.fade) { const n = ease(a, want.has(i) ? 0.3 : 1, 9, dt); if (!want.has(i) && n > 0.985) { this.fade.delete(i); ch = true; } else this.fade.set(i, n); } if (ch) this.dirty = true;
  },

  // ----- effects -----
  puff(x, y, z, r, o) { if (this.puffs.length > 220) this.puffs.shift(); this.puffs.push({ x, y, z, r, t: 0, d: 0.8, vy: 0.4, vx: 0, vz: 0, col: '#4a4a50', e: 0, ...o }); },
  chunk(x, y, z, s, col, o = {}) { if (this.parts.length > 260) this.parts.shift(); const a = Math.random() * TAU, v = (o.v || 1.6) * (0.35 + Math.random()); this.parts.push({ x, y, z, vx: Math.cos(a) * v, vy: (o.up || 2.4) * (0.5 + Math.random()), vz: Math.sin(a) * v, s, col, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, t: 0, d: 1.1 + Math.random() * 0.8, pr: PRIM.ROCK, e: 0, ...o.p }); },
  // the game's effect calls pass through here so smoke and debris become real, bouncing 3D pieces
  onFx(o) {
    if (!this.live()) return false; const h = elevPx(o.x === undefined ? o.x0 : o.x, o.y === undefined ? o.y0 : o.y) * PXU;
    if (o.k === 'part') { const wx = (o.vx / HW + o.vy / HH) / 2, wy = (o.vy / HH - o.vx / HW) / 2; if (this.parts.length > 260) this.parts.shift(); const hot = o.col === '#ffdd88' || o.col === '#ffb347' || (o.col[1] === 'f' && o.col[2] >= '0'); this.parts.push({ x: o.x + wx * 0.06, y: h + 0.35, z: o.y + wy * 0.06, vx: wx * 1.1, vy: o.vh * PXU * 0.95, vz: wy * 1.1, s: o.sz * 0.011 + 0.008, col: o.col, rx: 0, ry: 0, wx: 9, wy: 7, t: 0, d: o.dur / 1000 + 0.4, pr: PRIM.BOX, e: hot ? 1.4 : 0.15 }); return true; }
    if (o.k === 'smoke') { this.puff(o.x, h + 0.25, o.y, o.r0 * PXU * 0.75, { d: o.dur / 1000, vy: o.vh * PXU * 0.9, t: -Math.random() * 0.12, fire: 1 }); return true; }
    const at = (x, y) => B.units.find(u => u.x === x && u.y === y && !u.gone);
    if (o.k === 'flash') { const u = at(o.x, o.y), s = u && this.an.get(u.id); if (s) { s.rec = 1; s.aimT = this.time + 0.7; } o.u = u; }
    if (o.k === 'tracer' || o.k === 'zap' || o.k === 'lob') { const u = at(o.x0, o.y0), s = u && this.an.get(u.id); if (s) s.aimT = this.time + 0.8; o.u = u; o.m = s && s.muz ? s.muz.slice() : [o.x0, h + (o.h0 || 26) * PXU, o.y0]; }
    if (o.k === 'boom') { for (let i = 0; i < 9; i++) { const a = Math.random() * TAU, q = Math.random() * o.r * 0.55; this.puff(o.x + Math.cos(a) * q, h + 0.2 + Math.random() * 0.35, o.y + Math.sin(a) * q, 0.24 + Math.random() * 0.2 * o.r, { d: 0.55 + Math.random() * 0.35, vy: 0.9, vx: Math.cos(a) * 1.3, vz: Math.sin(a) * 1.3, fire: 2, t: -i * 0.012 }); } for (let i = 0; i < 14; i++) this.chunk(o.x, h + 0.3, o.y, 0.03, '#ffcf6a', { v: 4.2, up: 3.6, p: { e: 2.6, spark: 1, d: 0.5 + Math.random() * 0.4 } }); this.ab = 0.007; }
    return false;
  },
  shatter(i, o) { const x = i % B.W, y = (i / B.W) | 0, h = B.tiles[i].e ? E3 : 0, H = OBJ[o].h * PXU; const cr = o === 'crystal' || o === 'shard', wood = ['crate', 'fence', 'log', 'thinwall', 'tree', 'hay'].includes(o); const col = cr ? '#c07af0' : o === 'wall' ? this.envW.wallH : wood ? '#a87c4c' : ['car', 'container', 'barrel', 'console'].includes(o) ? '#7a858c' : o === 'window' ? '#aee6ff' : '#a29f96'; const n = HULL_DEBRIS[o] || 9; for (let k = 0; k < n; k++) this.chunk(x + (Math.random() - 0.5) * 0.7, h + Math.random() * H, y + (Math.random() - 0.5) * 0.7, 0.05 + Math.random() * 0.075, col, { v: 1.5, up: 2.1, p: { pr: cr ? PRIM.CRY : wood ? PRIM.BOX : PRIM.ROCK, e: cr ? 0.6 : 0 } }); for (let k = 0; k < 4; k++) this.puff(x + (Math.random() - 0.5) * 0.6, h + 0.2, y + (Math.random() - 0.5) * 0.6, 0.18 + Math.random() * 0.12, { col: '#9a958a', d: 0.9, vy: 0.35 }); },
  particles(dt) {
    const d = this.eng.dyn; K.reset(d, 0); const G = 9.5; this.parts = this.parts.filter(p => (p.t += dt) < p.d);
    for (const p of this.parts) { p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const X = Math.round(p.x), Y = Math.round(p.z), g = inb(X, Y) ? (B.tiles[Y * B.W + X].o === 'water' ? -0.6 : B.tiles[Y * B.W + X].e ? E3 : 0) : -9; if (p.y < g + p.s * 0.6 && p.vy < 0 && p.y > g - 0.4) { p.y = g + p.s * 0.6; p.vy *= -0.38; p.vx *= 0.55; p.vz *= 0.55; p.wx *= 0.5; p.wy *= 0.5; } p.rx += p.wx * dt; p.ry += p.wy * dt; const k = p.d - p.t < 0.3 ? (p.d - p.t) / 0.3 : 1;
      if (p.spark) this.eng.fx(0, 1, p.x - p.vx * 0.035, p.y - p.vy * 0.035, p.z - p.vz * 0.035, p.x, p.y, p.z, 0.022, C3(p.col).map(c => c * 3), k, 1, 0, 0, 0); else { K.id = 255; K.p(p.pr, p.x, p.y, p.z, p.s * k, p.s * k * (p.pr === PRIM.BOX ? 0.6 : 1), p.s * k, C3(p.col), { rx: p.rx, ry: p.ry, e: p.e, b: p.s * 0.2 }); } }
    this.puffs = this.puffs.filter(p => (p.t += dt * gameSpeed()) < p.d); const F = [C3('#fff0a8'), C3('#ffb43a'), C3('#f2602a'), C3('#4a3f42')];
    for (const p of this.puffs) { if (p.t < 0) continue; const k = p.t / p.d; p.x += p.vx * dt * (1 - k); p.z += p.vz * dt * (1 - k); p.y += p.vy * dt * (1 - k * 0.6); let c, e = 0; if (p.fire === 2) { const s = Math.min(2.99, k * 3.6), i = s | 0, q = s - i; c = F[i].map((v, j) => lerp(v, F[Math.min(3, i + 1)][j], q)); e = Math.max(0, 1.6 - k * 2.6); } else c = p.fire ? C3('#4d4a50') : C3(p.col); const r = p.r * (0.45 + 0.75 * (1 - Math.pow(1 - k, 3))); K.id = 255; K.diss = clamp((k - 0.35) / 0.65, 0, 1); K.p(PRIM.LEAF, p.x, p.y, p.z, r, r * 0.9, r, c, { e, ry: p.x * 9 + k }); K.diss = 0; }
  },
  effects(now) {
    const e = this.eng, keep = [];
    for (const f of R.fx) { const k = (now - f.t0) / (f.dur / gameSpeed()); if (k >= 1) continue; keep.push(f); if (f.k === 'text' || k < 0) continue; const c = f.col ? C3(f.col) : [1, 1, 1], hot = c.map(v => v * 3.2);
      if (f.k === 'tracer') { const h1 = elevPx(f.x1, f.y1) * PXU + f.h1 * PXU, a = f.m, q = [f.x1, h1, f.y1], hd = Math.min(1, k * 1.6), tl = Math.max(0, hd - 0.4), P = s => [lerp(a[0], q[0], s), lerp(a[1], q[1], s), lerp(a[2], q[2], s)], A = P(tl), Z = P(hd); e.fx(0, 1, ...A, ...Z, f.w * 0.022, hot, 1 - k * 0.6, 1, 0, 0, 1); e.fx(0, 1, ...A, ...Z, f.w * 0.075, c, 0.35 * (1 - k), 1, 0, 0, 1); if (hd >= 1) e.fx(0, 0, ...q, ...q, 0.3, hot, 1 - k, 1, 1); }
      else if (f.k === 'flash') { const s = f.u && this.an.get(f.u.id), m = (s && s.muz) || [f.x, 0.6, f.y]; e.fx(0, 4, ...m, ...m, 0.26 + k * 0.1, hot, 1 - k, 1, f.t0 % 6); e.fx(0, 0, ...m, ...m, 0.6, c, 0.7 * (1 - k), 1, 1); e.light(m[0], m[1] + 0.1, m[2], 3.2, c.map(v => v * 1.6 * (1 - k))); }
      else if (f.k === 'boom') { const h = elevPx(f.x, f.y) * PXU, a = 1 - k; e.light(f.x, h + 0.8, f.y, 3.2 + f.r * 2.2, [3.4 * a * a, 1.8 * a * a, 0.6 * a * a]); e.fx(0, 2, f.x, h + 0.04, f.y, 0, 0, 0, f.r * (0.4 + 1.25 * Math.sqrt(k)), hot, a, 1, 0.14 * a + 0.02, 0, 0.35); if (k < 0.3) { const q = 1 - k / 0.3; e.fx(0, 0, f.x, h + 0.4, f.y, 0, 0, 0, f.r * 1.7, C3('#ffd890').map(v => v * 2.4), q, 1, 0.6); e.fx(0, 4, f.x, h + 0.5, f.y, 0, 0, 0, f.r * 1.15, [4, 3.2, 1.8], q * 0.9, 1, f.t0 % 6); } }
      else if (f.k === 'ring') { const h = elevPx(f.x, f.y) * PXU; e.fx(0, 2, f.x, h + 0.05, f.y, 0, 0, 0, f.r * 1.3 * (0.25 + k), hot, 1 - k, 1, 0.1 * (1 - k) + 0.02, 0, 0.3); e.light(f.x, h + 0.6, f.y, 2.6, c.map(v => v * 1.4 * (1 - k))); }
      else if (f.k === 'lob') { const y1 = elevPx(f.x1, f.y1) * PXU + 0.05, P = s => [lerp(f.m[0], f.x1, s), lerp(f.m[1], y1, s) + Math.sin(s * Math.PI) * 1.9, lerp(f.m[2], f.y1, s)], p = P(k); K.reset(e.dyn, 9); K.p(PRIM.CYL, ...p, 0.055, 0.075, 0.055, C3('#5c6a4a'), { rx: k * 14, rz: k * 9 }).sph(p[0], p[1] + 0.06, p[2], 0.03, C3('#ff5a3c'), { e: 2.5 }); const q = P(Math.max(0, k - 0.14)); e.fx(0, 1, ...q, ...p, 0.05, C3('#ffd090'), 0.5, 1, 0, 0, 1); }
      else if (f.k === 'zap') { const y1 = elevPx(f.x1, f.y1) * PXU + 0.6; let p = f.m; const s = Math.floor(now / 32); for (let i = 1; i <= 9; i++) { const q = i / 9, j = i === 9 ? 0 : 0.42, n = [lerp(f.m[0], f.x1, q) + (hash2(s, i, 1) - 0.5) * j, lerp(f.m[1], y1, q) + (hash2(s, i, 2) - 0.5) * j, lerp(f.m[2], f.y1, q) + (hash2(s, i, 3) - 0.5) * j]; e.fx(0, 1, ...p, ...n, 0.05, hot, 1 - k * 0.7, 1); e.fx(0, 1, ...p, ...n, 0.16, c, 0.35 * (1 - k), 1); p = n; } e.fx(0, 0, f.x1, y1, f.y1, 0, 0, 0, 0.5 + k * 0.4, hot, 1 - k, 1, 1); e.light(f.x1, y1, f.y1, 3, c.map(v => v * 2 * (1 - k))); }
    }
    R.fx = keep;
  },

  // ----- units -----
  size(u) { return u.structure || u.big || u.kind === 'truck' || u.kind === 'core' ? 1 : 1.13; },
  seenUnit(u) { return u.team === mySide() || B.visU.has(u.id) || (u.team === 'n' && B.vis[I(u.x, u.y)]) || (!u.alive && B.seen[I(u.x, u.y)]) || (u.structure && B.seen[I(u.x, u.y)]); },
  state(u) { let s = this.an.get(u.id); if (!s) { s = { hd: u.team === 'e' ? Math.PI / 4 : Math.PI * 1.25, ph: u.id * 1.3, run: 0, aim: 0, crouch: 0, rec: 0, lunge: 0, y: elevPx(u.rx, u.ry) * PXU, px: u.rx, py: u.ry, aimT: 0, muz: null, ver: -1, cov: 0 }; if (u.face3 !== undefined) s.hd = u.face3; else if ((u.face || 1) < 0) s.hd += 0; s.hdT = s.hd; this.an.set(u.id, s); } return s; },
  units(dt) {
    const e = this.eng, b = e.units, now = performance.now(), mt = myTurn(); const tg = UI.mode === 'target' && mt ? UI.targets[UI.ti] : null, sp = Math.min(3, gameSpeed());
    for (const u of B.units) {
      if (u.gone) continue; const s = this.state(u), mx = u.rx - s.px, my = u.ry - s.py, mv = Math.hypot(mx, my); s.px = u.rx; s.py = u.ry; if (!this.seenUnit(u)) continue;
      const jump = mv > 1.6; if (!u.structure) { if (u.moving && mv > 0.0005 && !jump) { s.hdT = Math.atan2(mx, my); s.ph += mv * (u.big ? 5 : 7.2); } else if (tg && B.sel === u && tg !== u) s.hdT = Math.atan2(tg.rx - u.rx, tg.ry - u.ry); s.hd += ang(s.hd, s.hdT) * (1 - Math.exp(-dt * 13 * sp)); }
      const xi = Math.round(u.rx), yi = Math.round(u.ry), T = inb(xi, yi) ? B.tiles[yi * B.W + xi] : null; let gy = T && T.e ? E3 : 0; if (T && u.moving && T.o && OBJ[T.o].vault && !u.flying) gy += OBJ[T.o].h > 30 ? 0.42 : OBJ[T.o].h * PXU; s.y = jump ? gy : ease(s.y, gy, 13 * sp, dt);
      if (s.ver !== B.ver) { s.ver = B.ver; s.cov = 0; if (u.alive && !u.flying && !u.structure) for (const q of coverDirs(u.x, u.y)) s.cov = Math.max(s.cov, q[2]); }
      const aiming = this.time < s.aimT || (tg && B.sel === u) || (this.shot && this.shot.a === u); s.run = ease(s.run, u.moving ? 1 : 0, 14, dt); s.aim = ease(s.aim, aiming ? 1 : u.st && u.st.overwatch > 0 ? 0.8 : u.moving ? 0.25 : 0, 11, dt); s.crouch = ease(s.crouch, u.moving || aiming ? 0 : u.st && u.st.hunker ? 1 : s.cov === 1 ? 0.55 : 0, 9, dt); s.rec *= Math.exp(-dt * 13); const lg = !u.moving && mv > 0.002 && !jump ? 1 : 0; s.lunge = ease(s.lunge, lg, lg ? 24 : 9, dt);
      K.reset(b, 200 + (u.id * 7) % 54); K.rim = u.team === mySide() ? 0.85 : 1;  let x = u.rx, z = u.ry; if (u.kbT) { const a = (now - u.kbT) / 260; if (a < 1) { const wx = (u.kbx + u.kby) / 2, wz = (u.kby - u.kbx) / 2, q = Math.sin((1 - a) * Math.PI * 0.5) * 0.22; x += wx * q; z += wz * q; } }
      const f = U3[u.kind], age = u.alive ? 0 : u.deathT ? (now - u.deathT) * gameSpeed() / 1000 : 99;
      if (!u.alive) {
        K.push().t(x, s.y, z).ry(s.hd).s(this.size(u));
        if (u.team === 'e' || u.structure || u.mech) { if (age > 0.55 || Settings.reduceMotion) U3.corpse(u); if (age < 1.15 && !Settings.reduceMotion && f) { K.diss = clamp(age / 1.1, 0.01, 1); K.rx(-Math.min(1, age * 1.6) * 0.5).t(0, -age * 0.12, 0); if (u.herald) K.s(1.3); f(u, s); } }
        else if (f && u.kind !== 'turret' && u.kind !== 'truck' && u.kind !== 'core') { const q = Math.min(1, age / 0.6), k = 1 - Math.pow(1 - q, 2), bn = q >= 1 ? 0 : Math.sin(q * Math.PI) * 0.06; K.t(0, 0.09 * k + bn, 0).rx(-k * 1.45); s.run = s.aim = 0; s.crouch = 0; K.rim = 0; f({ ...u, weapon: age > 0.4 ? null : u.weapon }, s); } else U3.corpse(u);
        K.pop(); continue;
      }
      if (u.hitT && now - u.hitT < 130) K.flash = 0.85; if (Settings.reduceMotion) K.flash *= 0.4;
      if (this.shot && this.shot.a !== u && this.shot.b !== u && this.act > 0.35) { const q = this.last.eye; if (Math.hypot(x - q[0], z - q[2]) < 2.6) K.alpha = 0.12; }
      K.push().t(x, s.y, z).ry(s.hd); K.s(u.herald ? 1.38 : this.size(u)); if (f) f(u, s); K.pop(); K.alpha = 1; const flash = K.flash; K.flash = 0; void flash;
      if (this.menuOn) { if (B.night && u.team === 'p') e.light(x, s.y + 1.15, z, 4.6, [1.5, 1.12, 0.7]); continue; }
      // rings, shields, status effects
      const y = s.y + 0.03, sel = B.sel === u && mt, hx = h => C3(h), rgb = t => t.split(',').map(v => lin(+v)); if (sel) { const p = 1 + Math.sin(R.t * 5) * 0.05; e.fx(0, 2, x, y, z, 0, 0, 0, (u.big ? 0.62 : 0.46) * p, [2.6, 0.55, 0.12], 1, 1, 0.13, 0, 0.5); e.fx(0, 2, x, y, z, 0, 0, 0, (u.big ? 0.74 : 0.57) * p, [2, 0.5, 0.15], 0.8, 1, 0.05, 6); }
      else e.fx(0, 2, x, y, z, 0, 0, 0, u.big ? 0.56 : 0.39, u.team === 'n' ? hx('#d6c9b0') : rgb(u.team === 'p' ? PAL.ring : PAL.ering), 0.75, 0, 0.13, 0, 0.35);
      if (tg === u) { e.fx(0, 2, x, y + 0.01, z, 0, 0, 0, 0.6 + Math.sin(R.t * 6) * 0.03, u.team === 'p' ? [0.5, 2, 0.8] : [3, 0.25, 0.3], 1, 1, 0.12, 4); const h = this.lift(u) + unitH(u) * PXU + 0.42 + Math.sin(R.t * 4) * 0.05; K.reset(e.dyn, 9); K.p(PRIM.CONE, x, h, z, 0.09, 0.1, 0.09, u.team === 'p' ? C3('#5fd38a') : C3('#ff4d5e'), { rx: Math.PI, e: 1.6, ry: R.t * 2 }); K.reset(b, 6); }
      if (u.elite || u.herald) e.fx(0, 2, x, y + 0.005, z, 0, 0, 0, u.big || u.herald ? 0.72 : 0.5, [2.2, 1.5, 0.35], 0.55 + Math.sin(R.t * 4 + u.id) * 0.2, 1, 0.07, 10);
      if (u.shield > 0) { K.reset(e.glass, 0); const h = unitH(u) * PXU; K.p(PRIM.SPH, x, s.y + h * 0.5, z, u.big ? 0.62 : 0.42, h * 0.62, u.big ? 0.62 : 0.42, C3('#7fd6ff'), { mat: 11 }); }
      if (u.st && u.st.burn > 0 && Math.random() < dt * 14) this.puff(x + (Math.random() - 0.5) * 0.3, s.y + 0.3 + Math.random() * 0.6, z + (Math.random() - 0.5) * 0.3, 0.09, { fire: 2, d: 0.5, vy: 1 }); if (u.st && u.st.poison > 0 && Math.random() < dt * 6) this.puff(x + (Math.random() - 0.5) * 0.3, s.y + 0.6, z + (Math.random() - 0.5) * 0.3, 0.05, { col: '#b8e05a', d: 0.8, vy: 0.5 }); if (u.st && u.st.stunned > 0) for (let i = 0; i < 3; i++) { const a = R.t * 4 + i * TAU / 3; e.fx(0, 4, x + Math.cos(a) * 0.22, s.y + unitH(u) * PXU, z + Math.sin(a) * 0.22, 0, 0, 0, 0.07, [1, 2.4, 3], 1, 1, a); }
      if (u.moving && s.run > 0.6 && !u.flying && Math.random() < dt * 7 && T && !T.inside) this.puff(x, s.y + 0.05, z, 0.055, { col: '#b8ab92', d: 0.45, vy: 0.3 });
      const gl = u.team === 'e' && ENEMIES[u.kind] ? ENEMIES[u.kind].color : u.kind === 'core' ? '#4fb3ff' : null; if (gl && (u.structure || u.big || B.night || u.kind === 'cantor' || u.kind === 'watcher')) { e.fx(0, 6, x, y, z, 0, 0, 0, u.structure ? 1.8 : 0.9, C3(gl), u.structure ? 0.5 : 0.28, 1); if (u.structure || B.night) e.light(x, s.y + 0.9, z, u.structure ? 3.4 : 1.8, C3(gl).map(v => v * 0.75)); }
      if (B.night && u.team === mySide() && !u.structure) e.light(x, s.y + 1.15, z, 4.6, [1.5, 1.12, 0.7]);
    }
  },

  // ----- ground overlays: the same information as the classic look, painted into the floor -----
  cell(A, x, y, c, a) { if (!inb(x, y)) return; const i = (y * B.W + x) * 4; A[i] = c[0]; A[i + 1] = c[1]; A[i + 2] = c[2]; A[i + 3] = a; },
  overlays() {
    UI.thShown = null; UI.owShown = null; const e = this.eng, A = this.oa.fill(0), Z = this.ob.fill(0), t = R.t; const L = h => C3(h).map(v => Math.round(Math.min(1, v) * 255)), LR = s => s.split(',').map(v => Math.round(lin(+v) * 255)); if (this.menuOn) { e.data('ovA', B.W, B.H, A, 4, false); e.data('ovB', B.W, B.H, Z, 4, false); return; } const Y = (x, y) => elevPx(x, y) * PXU, area = (cx, cy, r, c, a) => { for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if (inb(x, y) && dist(x, y, cx, cy) <= r + 0.01) this.cell(Z, x, y, c, a); };
    const evac = B.evac && (B.mission.type !== 'sabotage' || B.relayDead); if (evac) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) this.cell(Z, B.evac.x + x, B.evac.y + y, L('#5fd38a'), 120); if (typeof goalCells === 'function') for (const g of goalCells()) this.cell(Z, g[0], g[1], L(g[2]), 105);
    for (const m of B.mortars) area(m.x, m.y, 1.5, L('#ff3c50'), 190); for (const b of B.units) if (b.kind === 'burster' && b.alive && b.st.primed && B.visU.has(b.id)) area(b.x, b.y, 1.6, L('#9dff6a'), 170);
    if (B.drop) for (let r = 1; r <= 2; r++) e.fx(0, 2, B.drop.x, 0.05, B.drop.y, 0, 0, 0, r * (0.95 + Math.sin(t * 5) * 0.05), [1.6, 0.6, 3], 0.8, 1, 0.08, r * 8);
    const u = B.sel, vis = myTurn() && !B.busy && !B.over; const line = (a, b, w, c, al, ds, sp, add = 1) => e.fx(1, 1, ...a, ...b, w, c, al, add, ds, sp);
    if (UI.padCursor && UI.hover && myTurn() && typeof Pad !== 'undefined' && Pad.on) e.fx(1, 2, UI.hover[0], Y(...UI.hover) + 0.04, UI.hover[1], 0, 0, 0, 0.5, [2, 2, 2], 0.9, 1, 0.1, 8);
    if (vis && u && u.ap > 0 && u.mob > 0 && (UI.mode === 'move' || UI.mode === 'breach')) { const G = UI.getReach();
      if (G) { const br = UI.mode === 'breach', c1 = L(br ? '#ff6a3d' : PAL.m1), c2 = L(PAL.m2); for (const i of G.tiles) this.cell(A, i % B.W, (i / B.W) | 0, G.band[i] === 1 ? c1 : c2, (G.band[i] === 1 ? 62 : 44) * (UI.touchy() ? 1.7 : 1));
        const h = UI.hover; if (h && inb(h[0], h[1])) { const hi = I(h[0], h[1]); if (G.band[hi]) { const path = buildPath(G.R0, hi), pc = G.band[hi] === 1 ? (br ? [2.4, 1, 0.5] : [0.7, 1.7, 2.8]) : [2.6, 1.8, 0.5]; let p = [u.x, Y(u.x, u.y) + 0.06, u.y]; for (const [x, y] of path) { const n = [x, Y(x, y) + 0.06, y]; e.fx(0, 3, ...p, ...n, 0.055, pc, 0.95, 0, 2.2, 2.2); p = n; }
          e.fx(0, 2, h[0], Y(...h) + 0.05, h[1], 0, 0, 0, 0.44 + Math.sin(t * 6) * 0.015, [2, 2, 2], 0.9, 1, 0.1, 4); for (const [dx, dy, cv] of coverDirs(h[0], h[1])) e.fx(1, 5, h[0] + dx * 0.44, Y(...h) + (cv === 2 ? 0.72 : 0.5) + Math.sin(t * 3 + dx) * 0.02, h[1] + dy * 0.44, 0, 0, 0, 0.15, cv === 2 ? [0.16, 0.62, 1.25] : [0.85, 0.92, 0.95], 1, 0, cv === 2 ? 1 : 0);
          const th = UI.threats(h[0], h[1]); UI.thShown = th; for (const q of th) line([q.e.rx, this.lift(q.e) + 0.65, q.e.ry], [h[0], Y(...h) + 0.5, h[1]], q.cov === 0 && !q.melee ? 0.03 : 0.02, C3(q.melee ? '#c88cff' : q.cov === 0 ? PAL.flank : q.cov === 1 ? PAL.half : PAL.full).map(v => v * 1.8), q.cov === 2 && !q.melee ? 0.45 : 0.9, q.melee || q.cov ? 3 : 0, 0);
          const ow = UI.owRisk(path); UI.owShown = ow.length ? ow : null; for (const w of ow) { this.cell(Z, w.x, w.y, LR(PAL.danger), 200); line([w.o.rx, this.lift(w.o) + 0.65, w.o.ry], [w.x, Y(w.x, w.y) + 0.3, w.y], 0.022, LR(PAL.danger).map(v => v / 110), 0.9, 4, 1); } } } } }
    if (vis && UI.mode === 'tile' && u && UI.act === 'detonate') for (const i of Play.drums(u)) { const x = i % B.W, y = (i / B.W) | 0; e.fx(1, 2, x, Y(x, y) + 0.05, y, 0, 0, 0, 0.62 + Math.sin(t * 5) * 0.04, [3, 1.2, 0.3], 0.95, 1, 0.12, 6); }
    if (vis && UI.mode === 'tile' && u && UI.hover) { const Q = getAction(UI.act), [hx, hy] = UI.hover; if (inb(hx, hy)) { const ok = Q.validTile(u, hx, hy), r = Q.radiusFor ? Q.radiusFor(u) : (Q.radius || 0); area(hx, hy, r, L(ok ? '#ff8c3c' : '#ff3c3c'), 190); const a = [u.x, Y(u.x, u.y) + 0.8, u.y], b = [hx, Y(hx, hy) + 0.08, hy]; let p = a; for (let i = 1; i <= 16; i++) { const q = i / 16, n = [lerp(a[0], b[0], q), lerp(a[1], b[1], q) + Math.sin(q * Math.PI) * (Q.flat ? 0 : 1.9), lerp(a[2], b[2], q)]; if (i % 2 === Math.floor(t * 6) % 2 || !ok) line(p, n, 0.03, ok ? [2.6, 1.5, 0.6] : [2.2, 0.3, 0.3], 0.9, 0, 0); p = n; } } const rg = Q.rangeFor ? Q.rangeFor(u) : (UI.act === 'barrage' ? 14 : 4); e.fx(1, 2, u.x, Y(u.x, u.y) + 0.04, u.y, 0, 0, 0, rg, [1.4, 0.9, 0.5], 0.4, 1, 0.06 / Math.max(1, rg), rg * 6); }
    if (vis && UI.mode === 'target' && u && UI.targets[UI.ti] && !this.shot) { const g = UI.targets[UI.ti], s = this.an.get(u.id), a = (s && s.muz) || [u.rx, 0.6, u.ry]; line(a, [g.rx, this.lift(g) + unitH(g) * PXU * 0.5, g.ry], 0.02, g.team === 'p' ? [0.4, 2, 0.8] : [3, 0.3, 0.35], 0.85, 3, 3); }
    // things to pick up and reach
    const box = (x, y, c, gl) => { const h = Y(x, y); K.reset(e.dyn, 11); K.t(x, h, y).ry(0.4); K.box(0, 0.16, 0, 0.23, 0.16, 0.17, c, { mat: 9 }).box(0, 0.2, 0, 0.236, 0.02, 0.176, gl, { e: 2 }).box(0, 0.335, 0, 0.1, 0.02, 0.03, C3('#2b3238')); e.fx(0, 1, x, h + 0.3, y, x, h + 2.4, y, 0.12, gl, 0.45, 1); e.fx(0, 6, x, h + 0.03, y, 0, 0, 0, 0.7 + Math.sin(t * 4) * 0.06, gl, 0.8, 1); };
    if (B.supply && B.seen[I(B.supply.x, B.supply.y)]) box(B.supply.x, B.supply.y, C3('#4a86bf'), C3('#5fc0ff')); if (B.cache && !B.cache.taken && !B.cacheEvac) box(B.cache.x, B.cache.y, C3('#7a8a90'), C3('#62f0a0'));
    if (evac) { const x = B.evac.x + 1.35, y = B.evac.y + 1.35; K.reset(e.dyn, 12); K.t(x, 0, y); K.p(PRIM.CYL, 0, 0.8, 0, 0.03, 0.8, 0.03, C3('#cfd8dc')); for (let i = 0; i < 6; i++) K.box(0.07 + i * 0.075, 1.42 + Math.sin(t * 5 - i * 0.8) * 0.018 * i, Math.sin(t * 5 - i * 0.8) * 0.03 * i, 0.042, 0.13 - i * 0.008, 0.008, C3('#3fd07c'), { e: 0.35, b: 0.004 }); K.sph(0, 1.64, 0, 0.05, C3('#8affb8'), { e: 2 + Math.sin(t * 5) }); e.fx(0, 1, B.evac.x, 0, B.evac.y, B.evac.x, 5, B.evac.y, 0.5, C3('#5fd38a'), 0.13, 1); }
    e.data('ovA', B.W, B.H, A, 4, false); e.data('ovB', B.W, B.H, Z, 4, false);
  },
  env() {
    const m = B.mission, V = ENV3[m.biome] || ENV3.urban; if (this.envB !== B) { this.envB = B; this.envW = { bio: m.biome, wall: C3(V.wall), wallH: V.wall, trim: C3(V.trim), wm: V.wm }; }
    let { sunC, sky, gnd, top, bot, lift, gain } = V, exp = 1.0, sat = V.sat || 1.16, cloud = Settings.reduceMotion || Settings.battery ? 0 : 0.3; const mul = (a, k) => a.map((v, i) => v * (k.length ? k[i] : k));
    if (B.night) { sunC = [0.13, 0.2, 0.38]; sky = [0.085, 0.115, 0.22]; gnd = [0.045, 0.045, 0.1]; top = [0.006, 0.012, 0.04]; bot = mul(bot, [0.07, 0.09, 0.17]); cloud = 0; exp = 1.12; lift = [0, 0.004, 0.02]; } if (B.weather === 'rain') { sunC = mul(sunC, 0.62); sky = mul(sky, [0.82, 0.92, 1.05]); top = mul(top, 0.45); bot = mul(bot, 0.5); sat = 0.95; cloud *= 1.4; } else if (B.weather === 'fog') { sunC = mul(sunC, 0.7); bot = [0.55, 0.6, 0.62].map(v => v * (B.night ? 0.12 : 1)); sat = 0.92; } else if (B.weather === 'sand') { sunC = mul(sunC, [0.9, 0.75, 0.55]); bot = [0.72, 0.48, 0.26]; }
    const l = Math.hypot(-0.62, 0.86, 0.34); this.ab = (this.ab || 0) * 0.86; return { map: [B.W, B.H], sun: [-0.62 / l, 0.86 / l, 0.34 / l], sunC, sky, gnd, top, bot, lift, gain, exp, sat, cloud, time: this.time % 3600, stars: B.night ? 0.9 : 0, fl: FCOL3, fp: FPAT3, ab: Settings.reduceMotion ? 0 : this.ab };
  },
  // on ordinary screens, draw a little larger than shown and shrink it: small figures keep clean edges
  ss() { const d = R.dpr || 1; return Settings.battery || Settings.gfx === 'low' || d >= 1.5 ? 1 : Settings.gfx === 'high' ? Math.min(1.6, 2 / d) : this.slow ? 1 : 1.25; },
  quality() { const lo = Settings.gfx === 'low' || Settings.battery || (this.slow > 1 && Settings.gfx !== 'high'); const px = this.q * R.dpr * this.ss(); return { shadow: lo ? 1024 : 2048, lights: lo ? 4 : 10, ao: !lo && !(this.slow > 0 && Settings.gfx !== 'high'), grass: !lo, bloom: !Settings.battery, hull: Math.max(1.2, 1.55 * px), ink: Math.max(1, 0.95 * px) }; },
  // dynamic resolution: drop detail when the device can't hold the frame rate
  pace(dt) { if (Settings.gfx === 'high' || Settings.battery || document.hidden || dt > 0.4) return; this.avg = ease(this.avg || dt, dt, 1.2, dt); this.slowN = this.avg > 0.026 ? (this.slowN || 0) + dt : 0; if (this.slowN > 1.6) { this.slowN = 0; this.avg = 0.016; if (this.q > 0.6) this.q -= 0.15; this.slow = Math.min(2, this.slow + 1); } },
  syncTiles() { const T = B.tiles; let n = 0; for (let i = 0; i < T.length; i++) { const t = T[i]; if (t.o !== this.po[i]) { const was = this.po[i]; this.po[i] = t.o; this.ph[i] = t.hp; if (was && !t.o && was !== 'water' && n++ < 14) this.shatter(i, was); this.dirty = this.tileDirty = true; } else if (t.hp !== this.ph[i]) { this.ph[i] = t.hp; this.dirty = true; } const sg = (t.scorch ? 1 : 0) + (t.splat || 0) * 2; if (t._s3 === undefined) Object.defineProperty(t, '_s3', { value: sg, writable: true, enumerable: false }); else if (t._s3 !== sg) { t._s3 = sg; this.tileDirty = true; } } },
  step(now) {
    if (!this.on || !this.eng || !B || (Game.cur !== 'tac' && !this.menuOn)) return; if (!this.vis) this.newBattle(); if (!this.live()) return;
    const raw = Math.min(1, (now - (this._l || now)) / 1000), dt = this.freeze > now ? 0 : Math.min(0.05, raw) * (SLOWMO < 1 ? 0.45 : 1); this._l = now; this.time += dt; if (this.menuOn) this.camera(dt); else this.pace(raw);
    try {
      const e = this.eng, E = this.env(), Q = this.quality(), sf = this.ss(), k = Math.min(sf, Math.sqrt((Settings.gfx === 'high' ? 6e6 : 3.2e6) / (R.w * R.h * R.dpr * R.dpr || 1))) * this.q; e.resize(Math.max(16, Math.round(R.w * R.dpr * k)), Math.max(16, Math.round(R.h * R.dpr * k))); if (!this.cam) this.camera(dt);
      const N = B.tiles.length; for (let i = 0; i < N; i++) { const w = B.vis[i] ? 1 : B.seen[i] ? 0.5 : 0; if (this.vis[i] !== w) { const v = ease(this.vis[i], w, 7, dt); this.vis[i] = Math.abs(v - w) < 0.004 ? w : v; } this.vb[i * 2] = this.vis[i] * 255; this.vb[i * 2 + 1] = B.powerCut && B.tiles[i].inside ? 255 : 0; } e.data('vis', B.W, B.H, this.vb, 2, true);
      this.syncTiles(); if (this.tileDirty) this.tileData(); e.begin(); this.occluders(dt); if (this.dirty) this.buildStatic({}); for (const [i, a] of this.fade) if (B.tiles[i].o && B.tiles[i].o !== 'window') this.drawObj(i, e.dyn, a); for (let i = 0; i < N; i++) if (B.tiles[i].o === 'window') this.drawObj(i, e.dyn, this.fade.has(i) ? this.fade.get(i) : 1);
      const [tx, tz] = this.target(); for (let i = 0; i < N; i++) { const t = B.tiles[i]; if (t.o !== 'crystal' && t.o !== 'shard' && t.o !== 'console') continue; if (!B.seen[i]) continue; const x = i % B.W, y = (i / B.W) | 0, big = t.o === 'crystal'; const c = t.o === 'console' ? C3('#48d8ff') : C3('#b860ff'); e.fx(0, 6, x, (t.e ? E3 : 0) + 0.03, y, 0, 0, 0, big ? 1.25 : 0.8, c, (B.vis[i] ? 0.5 : 0.18) * (0.85 + Math.sin(R.t * 2 + x + y) * 0.15), 1); if (big && Math.hypot(x - tx, y - tz) < 7) e.light(x, 1, y, 2.3, c.map(v => v * 0.55)); }
      this.units(dt); this.overlays(); this.effects(now); this.particles(dt); e.render(this.cam, E, Q); this.stats = e.calls;
    } catch (err) { this.fail(err); }
  },
};

// ----- plug into the game: every hook falls back to the classic code when this look is off -----
{
  const o = { iso, faceTo, focus: R.focus, pan: R.pan, zoomAt: R.zoomAt, toTile: R.toTile, toScreen: R.toScreen, unitAt: R.unitAtScreen, addFx: R.addFx, shot: R.shotFx, nb: R.newBattle };
  iso = function (x, y) { return L3.live() ? L3.iso(x, y) : o.iso(x, y); };
  faceTo = function (u, x, y) { o.faceTo(u, x, y); if (L3.live() && (x !== u.x || y !== u.y)) L3.state(u).hdT = Math.atan2(x - u.x, y - u.y); };
  R.newBattle = function () { L3.vis = null; o.nb.call(this); L3.newBattle(); };
  R.pan = function (dx, dy) { if (L3.live()) L3.pan(dx, dy); else o.pan.call(this, dx, dy); };
  R.zoomAt = function (x, y, f) { if (L3.live()) L3.zoomAt(x, y, f); else o.zoomAt.call(this, x, y, f); };
  R.toScreen = function (x, y, h = 0) { if (!L3.live() || !L3.cam) return o.toScreen.call(this, x, y, h); return L3.screen(x, (elevPx(x, y) + h) * PXU, y); };
  R.toTile = function (sx, sy) { if (!L3.live() || !L3.cam) return o.toTile.call(this, sx, sy); const up = L3.ray(sx, sy, E3).map(Math.round); if (inb(up[0], up[1]) && B.tiles[up[1] * B.W + up[0]].e) return up; return L3.ray(sx, sy, 0).map(Math.round); };
  R.unitAtScreen = function (sx, sy) {
    if (!L3.live() || !L3.cam) return o.unitAt.call(this, sx, sy); let best = null, bd = 1e9;
    for (const u of B.units) { if (!u.alive || u.gone || (u.team !== mySide() && !B.visU.has(u.id))) continue; const h = L3.lift(u), a = L3.screen(u.rx, h, u.ry), b = L3.screen(u.rx, h + (unitH(u) - 6) * PXU, u.ry); const H = Math.max(8, a[1] - b[1]), w = Math.max(9, H * (u.big ? 0.36 : 0.27)); const mx = (a[0] + b[0]) / 2; if (sx >= mx - w && sx <= mx + w && sy >= b[1] - 2 && sy <= a[1] + H * 0.12) { const d = Math.abs(sx - mx) + Math.abs(sy - (a[1] + b[1]) / 2) * 0.6 + a[2] * 0.5; if (d < bd) { bd = d; best = u; } } } return best;
  };
  R.addFx = function (f) { f.t0 = performance.now(); if (L3.onFx(f)) return f; this.fx.push(f); return f; };
  // the action camera: a short over-the-shoulder view when one of your soldiers fires
  R.shotFx = async function (a, t, hit) {
    const mine = B && myTurn() && a.team === mySide() && !a.structure && a.kind !== 'turret' && !a.weapon.melee && Math.hypot(t.x - a.x, t.y - a.y) > 1.5;
    if (!L3.live() || !mine || !Settings.actionCam || Settings.reduceMotion) return o.shot.call(this, a, t, hit);
    try { L3.frameShot(a, t); L3.shot.a = a; L3.shot.b = t; $('#scr-tac').classList.add('shotcam'); await wait(480); await o.shot.call(this, a, t, hit); await wait(hit ? 420 : 260); } finally { L3.shot = null; $('#scr-tac').classList.remove('shotcam'); }
  };
}
