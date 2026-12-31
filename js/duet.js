'use strict';
// ---------- Duets: two soldiers, one move. The first opens, the second finishes. Six openings and six finishers make 36 pairings ----------
const DUO = {
  open: {
    breacher: { n: 'Kick the Door', d: 'smashes the target’s cover and hits for 2', async f(a, t) { await damageCoverToward(t, a, 12); if (t.alive) applyDamage(t, 2, a, { ignoreArmor: true }); R.shake(6); SFX.play('boom', { x: t.x, y: t.y, vol: 0.6 }); } },
    marksman: { n: 'Mark the Heart', d: 'marks the target, so the finisher always lands a critical hit', async f(a, t) { t.st.marked = Math.max(t.st.marked || 0, 1); this.crit = 1; floatText(t, 'MARKED', '#ffd24f'); SFX.play('scan'); } },
    engineer: { n: 'Cut the Power', d: 'strips every point of shield and armor', async f(a, t) { t.shield = 0; t.armor = 0; floatText(t, 'STRIPPED', '#7fd6ff'); SFX.play('stun', { x: t.x, y: t.y }); } },
    signaller: { n: 'Dead Air', d: 'stuns the target, or jams it if it is too big to stun', async f(a, t) { if (t.big || t.structure || t.herald) { t.st.suppressed = 1; floatText(t, 'JAMMED', '#c88cff'); } else { t.st.stunned = 1; floatText(t, 'STUNNED', '#7fd6ff'); } t.st.overwatch = 0; SFX.play('stun', { x: t.x, y: t.y }); } },
    demolitions: { n: 'Shake the Floor', d: 'a blast for 2 to every enemy within 2 tiles', async f(a, t) { R.boom(t.x, t.y, 1.8, '#ffb14a'); SFX.play('bigboom', { x: t.x, y: t.y }); R.shake(9); for (const e of foes(t, 2.01)) applyDamage(e, 2, a, {}); } },
    recruit: { n: 'Over Here', d: 'draws every enemy nearby off guard: overwatch broken, aim down', async f(a, t) { for (const e of foes(t, 4.01)) { e.st.overwatch = 0; e.st.suppressed = 1; floatText(e, 'DISTRACTED', '#ffe08a'); } SFX.play('scan'); } },
  },
  end: {
    breacher: { n: 'Break It Down', d: 'a sure shot for 3 extra damage', x: 3 },
    marksman: { n: 'Last Breath', d: 'a sure critical hit', x: 1, crit: 1 },
    engineer: { n: 'Patch and Fire', d: 'a sure shot, and both of them heal 3', x: 0, async f(a, b) { for (const p of [a, b]) if (p.hp < p.maxHp) heal(p, 3); } },
    signaller: { n: 'Feedback', d: 'a sure shot that jumps to 2 more enemies for 3', x: 0, async f(a, b, t) { const L = foes(t, 6.01).filter(e => e !== t).sort((p, q) => dist(p.x, p.y, t.x, t.y) - dist(q.x, q.y, t.x, t.y)).slice(0, 2); for (const e of L) { R.addFx({ k: 'tracer', x: t.x, y: t.y, tx: e.x, ty: e.y, col: '#c88cff', t: 0, d: 0.2 }); applyDamage(e, 3, b, { ignoreArmor: true }); } if (L.length) SFX.play('stun', { x: t.x, y: t.y }); } },
    demolitions: { n: 'Bring the House Down', d: 'a sure shot, then a blast for 3 around the target', x: 0, async f(a, b, t) { await explode(t.x, t.y, 1.5, [3, 3], b, { obj: 10, friendly: 1 }); } },
    recruit: { n: 'Never Late', d: 'two shots, the first one sure', x: 0, twice: 1 },
  },
  // the first six have their own names for it
  names: { 'dash+granite': 'Fast and Heavy', 'dash+patch': 'House Call', 'dash+static': 'Special Delivery', 'dash+torch': 'Running Into It', 'dash+wren': 'The Long and the Short', 'granite+patch': 'Load-Bearing', 'granite+static': 'Bass and Treble', 'granite+torch': 'Controlled Burn', 'granite+wren': 'Old Stone, Old Pine', 'patch+static': 'Bedside Radio', 'patch+torch': 'No One Left Twice', 'patch+wren': 'Steady Hands', 'static+torch': 'Fire on the Line', 'static+wren': 'Quiet on Air', 'torch+wren': 'Ash and Snow' },
  R: 6,
};
const foes = (t, r) => B.units.filter(e => e.team === 'e' && e.alive && !e.gone && dist(e.x, e.y, t.x, t.y) <= r);
const Duet = {
  bond(a, b) { try { return !Game.skirmish && C && C.bonds ? bondLevel(C.bonds[bondKey(a.sid, b.sid)] || 0) : 0; } catch (e) { return 0; } },
  cost(a, b) { return this.bond(a, b) >= 2 ? 3 : 4; },
  name(a, b) { const k = [a.hero, b.hero].sort().join('+'); return DUO.names[k] || DUO.open[a.cls].n; },
  ready: u => u.kind === 'soldier' && u.alive && !u.gone && !u.st.stunned && DUO.open[u.cls] && !u.duet && u.weapon,
  mates(a) { return this.ready(a) ? B.units.filter(b => b !== a && b.team === a.team && this.ready(b) && dist(a.x, a.y, b.x, b.y) <= DUO.R) : []; },
  sees: (b, t) => t.alive && !t.gone && B.visU.has(t.id) && canSee(b, t),
  targets(b) { return B.units.filter(t => t.team === 'e' && this.sees(b, t)); },
  options(a) { return this.mates(a).map(b => ({ b, T: this.targets(b), cost: this.cost(a, b) })).filter(o => o.T.length); },
  why(a) { if (a.kind !== 'soldier') return 'Pick a soldier'; if (a.duet) return 'Already used this battle'; if (!this.mates(a).length) return `Needs a partner within ${DUO.R} tiles`; if (!this.options(a).length) return 'No partner can see an enemy'; return null; },
  est(a, b, t) { const E = DUO.end[b.cls], O = DUO.open[a.cls], w = hitInfo(b, t, {}); let ar = a.cls === 'engineer' ? 0 : t.armor || 0, sh = a.cls === 'engineer' ? 0 : t.shield || 0; const cr = E.crit || a.cls === 'marksman'; let lo = Math.max(0, w.dmin + E.x + (cr ? w.cdmg : 0) - ar), hi = Math.max(0, w.dmax + E.x + (cr ? w.cdmg : 0) - ar); const p = (a.cls === 'breacher' ? 2 : a.cls === 'demolitions' ? Math.max(0, 2 - ar) : 0) + (b.cls === 'demolitions' ? Math.max(0, 3 - ar) : 0); void O; return [Math.max(0, lo + p - sh), Math.max(0, hi + p - sh)]; },
  // choose partner and target on one card
  pick(a) {
    const L = this.options(a); if (!L.length) return; let i = 0, j = 0; const cur = UI.mode === 'target' ? UI.targets[UI.ti] : null; const best = o => { let k = 0, v = -1; o.T.forEach((t, n) => { const [lo] = this.est(a, o.b, t); const s = (t === cur ? 100 : 0) + (lo >= t.hp ? 40 : 0) + (t.herald || t.elite || t.big ? 8 : 0) + Math.min(lo, t.hp); if (s > v) { v = s; k = n; } }); return k; }; j = best(L[0]); SFX.play('open');
    const pic = u => bustSVG({ ...u.look, skin: u.skin || u.look.skin }, { cls: u.cls, hero: u.hero, tier: u.armorTier, bg: 0, sig: u.sig ? 1 : 0, ex: 'grim' });
    const draw = () => { const o = L[i], b = o.b, t = o.T[j], [lo, hi] = this.est(a, b, t), n = B.resolve || 0, sure = lo >= t.hp, may = hi >= t.hp; R.focus(t.x, t.y);
      Game.modal(`<div class="duo"><p class="duoK">Duet</p><h2>${esc(this.name(a, b))}</h2><div class="duoP"><figure>${pic(a)}<figcaption><b>${esc(a.short)}</b> ${esc(DUO.open[a.cls].d)}.</figcaption></figure><i aria-hidden="true"></i><figure>${pic(b)}<figcaption><b>${esc(b.short)}</b> finishes with ${esc(DUO.end[b.cls].d)}.</figcaption></figure></div>
        ${L.length > 1 ? `<div class="duoR"><span>Partner</span>${L.map((q, k) => `<button type="button" data-p="${k}" class="${k === i ? 'on' : ''}" aria-pressed="${k === i}">${esc(q.b.short)}${q.cost < 4 ? ' <em>bonded</em>' : ''}</button>`).join('')}</div>` : ''}
        <div class="duoR"><span>Target</span>${o.T.slice(0, 8).map((q, k) => `<button type="button" data-t="${k}" class="${k === j ? 'on' : ''}" aria-pressed="${k === j}">${esc(q.name)} <em>${q.hp} HP</em></button>`).join('')}</div>
        <p class="duoE">${lo === hi ? lo : `${lo} to ${hi}`} damage. <b class="${sure ? 'good' : ''}">${sure ? 'This kills it.' : may ? 'This can kill it.' : `Leaves it on ${Math.max(0, t.hp - hi)} to ${Math.max(0, t.hp - lo)}.`}</b> <span class="mut">Uses no actions. Each soldier can join one Duet a battle.</span></p>
        <div class="row"><button data-x="no">Cancel</button><button class="pri" data-x="go" ${n < o.cost ? 'disabled' : ''}>${n < o.cost ? `Needs ${o.cost} Resolve, you have ${n}` : `Go together (${o.cost} Resolve)`}</button></div></div>`, { no: () => Game.closeModal(), go: () => { Game.closeModal(); this.go(a, b, t); } });
      $$('#mBox [data-p]').forEach(q => q.onclick = () => { i = +q.dataset.p; j = best(L[i]); SFX.play('sel'); draw(); }); $$('#mBox [data-t]').forEach(q => q.onclick = () => { j = +q.dataset.t; SFX.play('sel'); draw(); }); };
    draw();
  },
  async go(a, b, t) {
    const cost = this.cost(a, b); if (!B || B.busy || B.over || !myTurn() || (B.resolve || 0) < cost || !this.ready(a) || !this.ready(b) || !this.sees(b, t)) return; B.busy = true; B.undo = null; B.resolve -= cost; if (typeof Cmd !== 'undefined') Cmd.tally().spent += cost; a.duet = b.duet = 1; B.duets = (B.duets || 0) + 1; UI.cancel(true); UI.refresh(); const O = DUO.open[a.cls], E = DUO.end[b.cls], nm = this.name(a, b);
    faceTo(a, t.x, t.y); faceTo(b, t.x, t.y); SFX.play('power'); this.card(a, b, nm); bLog(`Duet: ${a.short} and ${b.short}, ${nm}.`, 'good'); await wait(Settings.reduceMotion || window.SIM ? 200 : 1250); R.focusBetween(a, t); R.flash('#ffd24f', 0.1); R.ring(a.x, a.y, '#ffd24f', 1); R.ring(b.x, b.y, '#ffd24f', 1); const ctx = {}; await O.f.call(ctx, a, t); await wait(420); await flushBooms();
    for (let k = 0; k < (E.twice ? 2 : 1); k++) { let q = t; if (!q.alive) q = this.targets(b).sort((p, r) => p.hp - r.hp)[0]; if (!q || B.over || !b.alive) break; const wp = b.weapon, w2 = { ...wp }; b.weapon = w2; const cr = (E.crit || ctx.crit) && q === t; w2.dmg = Array.isArray(wp.dmg) ? wp.dmg.map(v => v + E.x) : wp.dmg; if (!k) b.st.sure = true; b.duoCrit = cr ? 1 : 0; try { await shoot(b, q, { noAmmo: true }); } finally { b.weapon = wp; b.duoCrit = 0; b.st.sure = false; } if (E.f && !k) await E.f(a, b, q); }
    if (!B) return; await afterAction(b); if (B && !B.over) { if (a.alive) UI.select(a); saveBattle(); }
  },
  card(a, b, nm) {
    if (Settings.reduceMotion || Settings.cutins === false || window.SIM) { UI.banner(nm, `${a.short} and ${b.short}`, 'good', 1200); return; } let el = $('#duocard'); if (!el) { el = document.createElement('div'); el.id = 'duocard'; el.setAttribute('aria-hidden', 'true'); document.body.append(el); } const pic = u => bustSVG({ ...u.look, skin: u.skin || u.look.skin }, { cls: u.cls, hero: u.hero, tier: u.armorTier, bg: 0, shot: 'half', sig: u.sig ? 1 : 0, ex: 'angry' }), c = u => (CLASSES[u.cls] || CLASSES.recruit).color;
    el.innerHTML = `<div class="dcH l" style="--c:${c(a)}">${pic(a)}</div><div class="dcH r" style="--c:${c(b)}">${pic(b)}</div><div class="dcT"><span>${esc(a.short)} and ${esc(b.short)}</span><b>${esc(nm)}</b></div>`; el.className = ''; void el.offsetWidth; el.className = 'on'; SFX.play('stamp', { vol: 0.8 }); clearTimeout(this.k); this.k = setTimeout(() => { el.className = ''; }, 1300);
  },
};
{
  RESOLVE.POW.duet = { name: 'Duet', cost: 4, key: 'B', glyph: 'pp-duet', desc: 'Two soldiers strike together: this one opens, a partner within 6 tiles finishes. Costs no actions. Close friends pay 3.', check: u => Duet.why(u), run() {} };
  const us = RESOLVE.use; RESOLVE.use = function (id) { if (id !== 'duet') return us.call(this, id); const u = B && B.sel; if (!this.on() || B.busy || B.over || !myTurn() || !u || !u.alive || u.gone) return; const w = Duet.why(u); if (w) { SFX.play('deny'); UI.hint(w); return; } Duet.pick(u); };
  const hi = hitInfo; hitInfo = function (a, t, o) { const r = hi(a, t, o); if (a.duoCrit && r) r.crit = 100; return r; };
}
