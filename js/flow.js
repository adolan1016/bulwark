'use strict';
// ---------- Battle flow: a signal marker when nobody is in sight, and a last stand instead of a long search ----------
const Ping = {
  at: null, key: '',
  // the nearest unseen group, blurred by a couple of tiles; the reading firms up as you close in
  read() {
    if (!B || B.over || B.turn !== 'p' || B.pvp || B.mission.training) return null; const foe = B.units.filter(e => e.team === 'e' && e.alive && !e.gone && !e.structure); if (!foe.length || foe.some(e => B.visU.has(e.id))) return null;
    const S = B.units.filter(u => u.kind === 'soldier' && u.alive && !u.gone); if (!S.length) return null; let b = null, bd = 1e9; for (const e of foe) for (const s of S) { const d = dist(e.x, e.y, s.x, s.y); if (d < bd) { bd = d; b = e; } } const j = bd > 18 ? 3 : bd > 11 ? 2 : 1, q = n => ((b.id * 7 + B.round * 13 + n * 31) % (j * 2 + 1)) - j; return { x: clamp(b.x + q(1), 1, B.W - 2), y: clamp(b.y + q(2), 1, B.H - 2), d: Math.round(bd), n: foe.length };
  },
  step() {
    const el = $('#tPing'); if (!el) return; const k = B ? B.round + ':' + B.turn + ':' + B.ver + ':' + B.visU.size : ''; if (k !== this.key) { this.key = k; const was = this.at; this.at = B && Game.cur === 'tac' ? this.read() : null; if (this.at) { el.innerHTML = `<i></i><b>Signal</b><span>${this.at.d} tiles</span>`; if (!was) SFX.play('scan'); } }
    if (!this.at || !B || B.busy || (typeof L3 !== 'undefined' && L3.shot) || UI.mode === 'target') { el.className = 'off'; return; } let [x, y] = R.toScreen(this.at.x, this.at.y, 30); const back = x < -9000, L = R.w < 700 ? 40 : 250, r = R.w - (R.w < 700 ? (R.h < 741 || Settings.textSize > 1.2 ? 136 : 90) : 90), t = R.w < 700 ? 170 : 96, b = R.h - (R.w < 700 ? 250 : 190); if (back) { x = R.w / 2; y = b; } const cx = clamp(x, L, r), cy = clamp(y, t, b), off = Math.hypot(cx - x, cy - y) > 6; el.className = off ? 'on edge' : 'on'; el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px) translate(-50%, -50%)`; el.style.setProperty('--a', Math.atan2(y - cy, x - cx) + 'rad');
  },
};
BATTLE_SKIP.add('_quiet');
{
  const sp = startPlayerTurn, bs = Bark.step; Bark.step = function () { bs.call(this); Ping.step(); };
  startPlayerTurn = async function () {
    const r = await sp(); if (!B || B.over || B.pvp || B.mission.training || B.mission.custom || !['purge', 'hunt', 'recover', 'rescue', 'sabotage', 'escort'].includes(B.mission.type)) return r;
    const foe = B.units.filter(e => e.team === 'e' && e.alive && !e.gone && !e.structure); if (!foe.length || !B.kills) return r;
    if (!B.stand && foe.length <= 3 && B.mission.type === 'purge') { B.stand = true; for (const p of B.pods) p.active = true; for (const e of foe) e.active = true; bLog('The last of the Choir turn on your squad.', 'bad'); if (Game.cur === 'tac') setTimeout(() => { if (B && !B.over) { UI.banner('Last stand', 'The survivors are coming for you', 'e', 1500); SFX.play('vBig'); } }, 1300); }
    return r;
  };
}
