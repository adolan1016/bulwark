'use strict';
// ---------- Basic training: a guided first battle ----------
const TUT_STEPS = [
  { t: 'Your squad', d: 'These four soldiers are yours. Select one by tapping their card or the soldier on the map. On a keyboard, Tab cycles through them.', ok: s => s.picked || s.cover },
  { t: 'Move into cover', d: 'Blue tiles cost 1 action, yellow tiles cost both. Shields on a tile show cover: tall blue is full cover (−40 to be hit), short white is half cover (−20). Move a soldier next to a wall, crate or car.', ok: s => s.cover },
  { t: 'Find the Choir', d: 'Keep advancing from cover to cover. The Choir hides until your squad sees it. Check a tile before you move: red lines mean an enemy could flank you there.', ok: () => B.units.some(e => e.team === 'e' && e.alive && B.visU.has(e.id)) },
  { t: 'Take a shot', d: 'Tap an enemy or press Fire. The panel lists everything that changes your hit chance. A target with no cover toward you is flanked and easy to crit. Firing ends that soldier’s turn.', ok: s => s.shot },
  { t: 'Overwatch', d: 'A soldier on Overwatch fires at the first enemy that moves in their sight. Use it on a soldier who has no good shot this turn.', ok: s => s.ow },
  { t: 'The Choir’s turn', d: 'End your turn when you are done. While the Choir moves, press Fast-forward (or Space) to speed it up.', ok: s => s.ended },
  { t: 'Abilities and grenades', d: 'Each class has its own actions in the bar. A grenade hits everything in its blast and destroys cover. Try a grenade or a class ability.', ok: s => s.ability },
  { t: 'Finish the fight', d: 'Eliminate every Choir unit to complete training. Red tiles on a path mark enemies on overwatch: walking through draws fire. Striped tiles are stairs to high ground, +15 aim shooting down. Medkits heal.', ok: () => false },
];
const Tut = {
  on: false, i: 0, s: null,
  start() { this.on = true; this.i = 0; this.s = { picked: false, cover: false, shot: false, ow: false, ended: false, ability: false }; this.render(true); },
  stop() { this.on = false; const el = $('#tCoach'); if (el) { el.classList.add('hidden'); el.innerHTML = ''; } },
  ev(type, id, u) {
    if (!this.on || !B) return; const s = this.s;
    if (type === 'act') { if (id === 'fire') s.shot = true; else if (id === 'overwatch') s.ow = true; else if (!['reload', 'hunker', 'evac', 'recover'].includes(id)) s.ability = true; }
    else if (type === 'end') s.ended = true;
    else if (type === 'sel') s.picked = true;
    else if (type === 'move' && u) { if (id === 'breach') s.ability = true; if (hasAnyCover(u.x, u.y)) s.cover = true; }
    this.check();
  },
  check() {
    if (!this.on || !B) return;
    const i0 = this.i;
    while (this.i < TUT_STEPS.length - 1 && TUT_STEPS[this.i].ok(this.s)) this.i++;
    if (this.i !== i0) { SFX.play('sel'); this.render(true); }
  },
  render(pulse) {
    const el = $('#tCoach'); if (!el) return; const st = TUT_STEPS[this.i]; const last = this.i === TUT_STEPS.length - 1;
    el.innerHTML = `<div class="cH"><span>Basic training · ${this.i + 1} of ${TUT_STEPS.length}</span><button type="button" data-c="min" aria-label="Hide or show the tip">${el.classList.contains('min') ? 'Show' : 'Hide'}</button></div><b>${esc(st.t)}</b><p>${esc(st.d)}${this.i === 1 && UI.touchy() ? ' Tap a marked tile, then Move here.' : ''}</p><div class="cB">${last ? '' : '<button type="button" data-c="skip">Next tip</button>'}<button type="button" data-c="quit">Leave training</button></div>`;
    el.classList.remove('hidden');
    if (pulse) { el.classList.remove('min', 'pulse'); void el.offsetWidth; el.classList.add('pulse'); $('[data-c=min]', el).textContent = 'Hide'; }
    $$('[data-c]', el).forEach(b => b.onclick = e => {
      e.stopPropagation(); SFX.play('click'); const c = b.dataset.c;
      if (c === 'skip') { this.i = Math.min(TUT_STEPS.length - 1, this.i + 1); this.render(true); }
      else if (c === 'min') { el.classList.toggle('min'); b.textContent = el.classList.contains('min') ? 'Show' : 'Hide'; }
      else Game.confirm('Leave Basic training?', () => { Game.closeModal(); if (B && !B.over) endBattle(false, 'Training ended early.', { abort: true }); });
    });
  },
};
