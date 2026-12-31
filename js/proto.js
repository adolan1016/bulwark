'use strict';
// ---------- Character prototype: Torch in the new art direction. Everyone else keeps their current model ----------
// a captain fights with her teeth out: her resting face in battle is not the same as at the base
const a0 = (u, com) => com.ex === 'grim' && u.id !== undefined && !u.still ? 'angry' : com.ex === 'smile' && u.vicT ? 'smirk' : com.ex;
const Proto = {
  on: () => Settings.torch === 'proto',
  CELL: { calm: 0, smile: 1, grim: 2, angry: 3, sad: 4, shock: 5, blink: 6, talk: 7, half: 8, smirk: 9, shout: 10, wince: 11 },
  pick(u, L, id) { return this.on() && Kit.WHO[id] ? Kit.assemble(id, Kit.worn || Kit.WHO[id]) : null; },
  srgb: h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255),
  look(P, M, com, own, L, u, hi) { const c = P.col; const t = R.t * 0.55 + u.id * 1.7, a = Math.floor(t), r = n => (Math.sin(n * 127.1) * 43758.5453) % 1, e = Math.min(1, (t - a) * 9), g = i => (r(a + i) * e + r(a - 1 + i) * (1 - e)); return { toon: 3, look: u.still ? [0, 0] : [g(0) * 0.012, g(9) * 0.006], cell: this.CELL[a0(u, com)] || 0, hair: C3(c[0]), hair2: C3(c[1]), eye: this.srgb(c[2]), skA: C3(c[3]).map(v => v * (hi ? 1 : 1.18)), gain: hi ? 1.0 : 1.02, rim: com.rim, hide: 0, clip: 0, mk: 0 }; },
};
