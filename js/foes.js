'use strict';
// ---------- The taken: Choir soldiers built on the same real bodies as your own ----------
{
  const W = PRIM, P = (...a) => K.part(...a), col = (h, k = 1.15) => CX(h, U3.close ? k : k * 1.5), shard = (x, y, z, r, h, g, o) => K.p(W.CRY, x, y, z, r, h, r, g, { mat: 8, ...o });
  Object.assign(MOVES, { thrall: { spread: 1.15, lean: 0.34, run: 1.2, runLean: 0.3, fidget: 'none', tilt: 0.16 }, lurker: { spread: 0.85, rest: 'port', runLean: 0.2, fidget: 'scan', slow: 0.6 }, warden: { spread: 1.35, bounce: 1.4, roll: 0.1, run: 0.9, fidget: 'none', slow: 0.6 }, shrike: { spread: 1.1, rest: 'low', fidget: 'scan' }, templar: { spread: 1.2, lean: 0.03, run: 0.9, fidget: 'none', slow: 0.6 } });
  for (const k of ['thrall', 'lurker', 'warden', 'shrike', 'templar']) Art.HERO[k] = 1;
  const D = {
    thrall: { k: 1.0, arms: (u, a) => { const t = R.t + u.id, s = 1 - a.run, l = a.lunge; const f = q => { const w = q === '.L' ? 1 : -1; return [w * (0.23 - 0.05 * l), -0.40 + 0.03 * Math.sin(t * 1.9 + w) + 0.34 * l, 0.30 * s + 0.20 * a.run + Math.sin(a.ph + (w > 0 ? 0 : 3.1)) * 0.16 * a.run + 0.30 * l]; }; return { '.L': f('.L'), '.R': f('.R') }; } },
    lurker: { k: 1.0, fam: 'longrifle', gun() { const d = col('#1b2a30'), c = col('#3f6a74'), g = C3('#7ff0ff'); K.box(0, 0, 0.12, 0.016, 0.028, 0.22, d, { mat: 27, b: 0.01 }); K.box(0, -0.05, 0.0, 0.010, 0.035, 0.014, d, { mat: 27, b: 0.006, rx: 0.3 }); P(W.BLADE, 0, 0.005, 0.56, 0.018, 0.28, 0.022, c, 27, { rx: Math.PI / 2 }); shard(0, 0.012, 0.62, 0.013, 0.22, g, { rx: Math.PI / 2 }); return 0.86; } },
    warden: { k: 1.1, fam: 'cannon' },
    shrike: { k: 1.0, fam: 'rifle', gun() { const d = col('#2c1c1e'), b = col('#d9cfbd'), g = C3('#ff5a5a'); K.box(0, 0, 0.12, 0.019, 0.032, 0.2, d, { mat: 27, b: 0.01 }); K.box(0, -0.05, 0.0, 0.010, 0.035, 0.014, d, { mat: 27, b: 0.006, rx: 0.3 }); P(W.CLAW, 0, -0.012, 0.42, 0.022, 0.17, 0.022, b, 23, { rx: Math.PI / 2 }); shard(0, 0.042, 0.18, 0.011, 0.09, g, { rx: Math.PI / 2 }); return 0.58; } },
    templar: { k: 1.04, fam: 'blade', gun() { const d = col('#2a2430'), au = col('#c99a4a'), g = C3('#ffd27a'); K.bar([0, 0, -0.14], [0, 0, 0.06], 0.013, d, { mat: 24, b: 0 }, W.CYL); for (const s of [-1, 1]) P(W.BLADE, 0, 0, 0.09 + (s < 0 ? 0.0 : 0.0), 0.014, 0.11, 0.028, au, 23, { rz: s * Math.PI / 2 }); P(W.BLADE, 0, 0, 0.56, 0.013, 0.48, 0.2, col('#c8d0d8'), 23, { rx: Math.PI / 2 }); K.box(0, 0, 0.45, 0.004, 0.006, 0.30, g, { e: 2.2, b: 0.002 }); return 0.95; }, arms: (u, a) => ({ '.L': a.aim < 0.4 && a.run < 0.3 && a.lunge < 0.2 ? [0.10, -0.10, 0.42] : [0.34, -0.26, 0.22] }), extra(u, a, ps, k) { const G = ps.G['hand.L'], p = ps.P['hand.L'], gd = a.aim < 0.4 && a.run < 0.3 && a.lunge < 0.2; void G; const c = col('#d8cdb6', 1.05), gl = col('#c99a4a'), g = C3('#ffd27a'); K.push().t(p[0] * k, p[1] * k, p[2] * k + 0.035).ry(gd ? 0.1 : 0.7).rx(gd ? -0.06 : -0.15); P(W.PAULD, 0, 0, 0, 0.155, 0.045, 0.235, c, 23, { rx: Math.PI / 2 }); P(W.TOR, 0, 0, 0.012, 0.155, 0.05, 0.235, gl, 23, { rx: Math.PI / 2 }); K.p(W.CRY, 0, 0.01, 0.055, 0.022, 0.05, 0.014, g, { e: 1.8 }); K.pop(); } },
  };
  for (const k in D) {
    const old = U3[k], S = D[k]; U3[k] = function (u, a) {
      if (!Art.on) return old(u, a); const fam = S.fam, v = { ...u, npc: k, hero: null, sig: null, weapon: fam ? { fam, tier: 0, mods: {} } : null, arms: S.arms ? S.arms(u, a) : null, kk: S.k, fgun: S.gun, extra: S.extra, armorTier: 0, risen: u.risen }; if (Art.draw(v, a, { style: 0 }, { body: k })) return; Art.ghost(v, a, ENEMIES[k].color);
    };
  }
  const sb = startBattle; startBattle = function (...a) { const r = sb.apply(this, a); try { if (L3.wanted() && B && !window.SIM && !Title3.making) for (const k of new Set(B.units.map(u => u.kind))) if (D[k]) { if (!Art.m[k]) Art.load('q_' + k, 0); Art.load(k, 1); } } catch (e) { /* silhouettes stand in */ } return r; };
}
