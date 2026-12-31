'use strict';
// ---------- Commander record: experience, standing goals and unlocks that carry over between every kind of battle ----------
const TRACERS = { std: { name: 'Standard', col: null }, gold: { name: 'Gold', col: '#ffd24f', lv: 2 }, ice: { name: 'Ice', col: '#bff4ff', lv: 5 }, lime: { name: 'Lime', col: '#b6ff5c', lv: 8 }, violet: { name: 'Violet', col: '#e08cff', lv: 11 }, crimson: { name: 'Crimson', col: '#ff5a4d', lv: 15 } };
const PAINTS = { std: { name: 'Standard issue', lv: 1, i: 0 }, p1: { lv: 4, i: 1 }, p2: { lv: 7, i: 2 }, p3: { lv: 10, i: 3 }, p4: { lv: 13, i: 4 } };
const CMD_TITLES = [[1, 'Officer Cadet'], [3, 'Section Leader'], [5, 'Field Commander'], [8, 'Veteran Commander'], [11, 'War Leader'], [15, 'Spirebreaker'], [20, 'Voice of Ironroot']];
const GOALS = {
  blast: { t: 'Kill {n} enemies with explosions', n: 4, g: 'g-frag', f: s => s.blast }, react: { t: 'Kill {n} enemies with reaction shots', n: 3, g: 'ac-ow', f: s => s.react },
  high: { t: 'Kill {n} enemies from high ground', n: 3, g: 'pp-tower', f: s => s.high }, flank: { t: 'Land {n} hits on enemies without cover', n: 8, g: 'pp-exec', f: s => s.flanks },
  multi: { t: 'Kill two in one turn, {n} times', n: 3, g: 'pp-burst', f: s => s.multi }, elite: { t: 'Take down {n} elites, giants or Heralds', n: 3, g: 'pp-fang', f: s => s.elite },
  long: { t: 'Kill {n} enemies from 10 or more tiles away', n: 3, g: 'p-deadeye', f: s => s.long }, wins: { t: 'Win {n} battles', n: 3, g: 'ac-evac', f: s => s.win }, grade: { t: 'Earn {n} grades of A or better', n: 2, g: 'pp-level', f: s => s.top },
  clean: { t: 'Win {n} battles with everyone alive', n: 2, g: 'pp-guard', f: s => s.clean }, order: { t: 'Finish {n} side orders', n: 2, g: 'p-mark', f: s => s.order }, night: { t: 'Win a night battle', n: 1, g: 'x-optic', f: s => s.night },
  resolve: { t: 'Spend {n} Resolve', n: 12, g: 'pp-heart', f: s => s.spent }, breacher: { t: 'Get {n} kills with Breachers', n: 4, g: 'p-breach', f: s => s.cls.breacher || 0 }, marksman: { t: 'Get {n} kills with Marksmen', n: 4, g: 'p-deadeye', f: s => s.cls.marksman || 0 },
  engineer: { t: 'Get {n} kills with Engineers', n: 3, g: 'p-protocol', f: s => s.cls.engineer || 0 }, signaller: { t: 'Get {n} kills with Signallers', n: 3, g: 'ac-drone', f: s => s.cls.signaller || 0 }, demolitions: { t: 'Get {n} kills with Demolitions', n: 4, g: 'p-barrage', f: s => s.cls.demolitions || 0 },
  gaunt: { t: 'Clear {n} Gauntlet stops', n: 3, g: 't-echo', f: s => s.run },
};
const Cmd = {
  get() { let d; try { d = JSON.parse(localStorage.getItem('bulwark_cmd') || 'null'); } catch (e) { d = null; } if (!d || typeof d !== 'object') d = { xp: 0, goals: [], n: 0 }; d.xp = +d.xp || 0; d.goals = (Array.isArray(d.goals) ? d.goals : []).filter(g => g && GOALS[g.id]); while (d.goals.length < 3) d.goals.push(this.draw(d.goals.map(g => g.id))); return d; },
  put(d) { try { localStorage.setItem('bulwark_cmd', JSON.stringify(d)); } catch (e) { /* storage unavailable */ } },
  draw(not) { const L = Object.keys(GOALS).filter(k => !not.includes(k)); return { id: L[Math.floor(Math.random() * L.length)], k: 0 }; },
  base(l) { return Math.round((l - 1) * (90 + (l - 2) * 17)); }, // total experience needed to reach a level
  level(xp) { let l = 1; while (l < 50 && xp >= this.base(l + 1)) l++; return l; },
  title(l) { let t = ''; for (const [n, s] of CMD_TITLES) if (l >= n) t = s; return t; },
  pct(xp) { const l = this.level(xp), a = this.base(l), b = this.base(l + 1); return clamp((xp - a) / (b - a) * 100, 0, 100); },
  unlocks(l) { const L = []; for (const t of Object.values(TRACERS)) if (t.lv === l) L.push(`${t.name} tracers`); for (const p of Object.values(PAINTS)) if (p.lv === l && l > 1) L.push(`${LOOK.tintNames[p.i] || 'New'} armour for skirmish and Gauntlet squads`); if (typeof RELICS !== 'undefined') for (const r of Object.values(RELICS)) if (r.lv === l) L.push(`Gauntlet upgrade: ${r.name}`); if (typeof KITS !== 'undefined') for (const k of Object.values(KITS)) if (k.lv === l) L.push(`Gauntlet squad: ${k.name}`); for (const [n, t] of CMD_TITLES) if (n === l && l > 1) L.push(`Title: ${t}`); return L; },
  next(l) { for (let i = l + 1; i < l + 12; i++) { const u = this.unlocks(i); if (u.length) return { l: i, u }; } return null; },
  tally() { return B.tally || (B.tally = { blast: 0, react: 0, high: 0, elite: 0, long: 0, multi: 0, spent: 0, cls: {} }); },
  // called while the finished battle is still in memory
  award(res, G) {
    const t = this.tally(), d = this.get(), S = { ...t, flanks: B.flanks || 0, win: res.win ? 1 : 0, top: G && /[SA]/.test(G.g) ? 1 : 0, clean: res.win && res.soldiers.every(r => r.alive) ? 1 : 0, order: B.order && B.order.done ? 1 : 0, night: res.win && res.night ? 1 : 0, run: res.win && res.mission.run ? 1 : 0 };
    const parts = [[res.win ? 'Victory' : 'Battle fought', res.win ? 40 : 15]]; if (res.kills) parts.push([`${res.kills} kill${res.kills === 1 ? '' : 's'}`, Math.min(60, res.kills * 3)]); if (G && res.win) { const g = { S: 30, A: 18, B: 8 }[G.g]; if (g) parts.push([`Grade ${G.g}`, g]); } if (S.order) parts.push(['Side order', 10]);
    const goals = d.goals.map(g => { const D = GOALS[g.id], a = g.k, b = Math.min(D.n, a + (D.f(S) || 0)); return { id: g.id, a, b, n: D.n, done: b >= D.n }; }); for (const g of goals) if (g.done) parts.push(['Goal complete', 35]);
    const before = d.xp, add = parts.reduce((s, p) => s + p[1], 0); d.xp += add; const keep = goals.filter(g => !g.done).map(g => ({ id: g.id, k: g.b })), was = goals.map(g => g.id); d.goals = keep; while (d.goals.length < 3) d.goals.push(this.draw([...d.goals.map(g => g.id), ...was])); this.put(d);
    const l0 = this.level(before), l1 = this.level(d.xp), un = []; for (let l = l0 + 1; l <= l1; l++) un.push(...this.unlocks(l)); return { parts, add, before, after: d.xp, l0, l1, un, goals };
  },
  badge(o = {}) { const d = this.get(), l = this.level(d.xp); return `<button type="button" class="cmdB ${o.cls || ''}" data-cmd aria-label="Commander level ${l}. Open your record"><span class="cmdR" style="--p:${this.pct(d.xp)}"><b>${l}</b></span><span class="cmdT"><b>${esc(o.name || 'Commander')}</b><small>${this.title(l)}</small></span></button>`; },
  goalRows(L) { return L.map(g => { const D = GOALS[g.id], b = g.b === undefined ? g.k : g.b, a = g.a === undefined ? b : g.a; return `<li class="goal ${g.done ? 'done' : ''} ${b > a ? 'up' : ''}">${ico(D.g, 'medal', { s: 30, color: g.done ? '#5fd38a' : '#ffd24f' })}<div><b>${esc(D.t.replace('{n}', D.n))}</b><i><u style="--a:${a / D.n * 100}%;--b:${b / D.n * 100}%"></u></i></div><em>${g.done ? 'Done' : `${b}/${D.n}`}</em></li>`; }).join(''); },
  // the record sheet: goals, what is next, and colours to pick
  sheet() {
    const d = this.get(), l = this.level(d.xp), nx = this.next(l); SFX.play('open'); const tr = Settings.tracer || 'std', pt = Settings.paint || 'std';
    Game.modal(`<div class="cmdS"><div class="cmdTop"><span class="cmdR big" style="--p:${this.pct(d.xp)}"><b>${l}</b></span><div><h2>${this.title(l)}</h2><p class="mut">${d.xp.toLocaleString()} experience · ${(this.base(l + 1) - d.xp).toLocaleString()} to level ${l + 1}. Every battle counts: campaign, skirmish, daily and Gauntlet.</p></div></div>
      <h3>Standing goals</h3><ul class="goals">${this.goalRows(d.goals)}</ul><p class="mut">Each one is worth 35 experience. They have no time limit, and a new one replaces it when it is done.</p>${nx ? `<h3>At level ${nx.l}</h3><ul class="unl">${nx.u.map(u => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}
      <h3>Tracer colour</h3><div class="swR">${Object.entries(TRACERS).map(([k, t]) => `<button type="button" data-tr="${k}" class="${tr === k ? 'on' : ''}" ${t.lv > l ? 'disabled' : ''} style="--sw:${t.col || '#8fe3ff'}"><i></i>${t.lv > l ? 'Level ' + t.lv : t.name}</button>`).join('')}</div>
      <h3>Skirmish and Gauntlet armour</h3><div class="swR">${Object.entries(PAINTS).map(([k, p]) => `<button type="button" data-pt="${k}" class="${pt === k ? 'on' : ''}" ${p.lv > l ? 'disabled' : ''} style="--sw:${LOOK.tints[p.i] || ARMORS[1].col}"><i></i>${p.lv > l ? 'Level ' + p.lv : p.name || LOOK.tintNames[p.i]}</button>`).join('')}</div>
      <div class="row"><button class="pri" data-x="ok">Close</button></div></div>`, { ok: () => Game.closeModal() });
    $$('#mBox [data-tr]').forEach(b => b.onclick = () => { Settings.tracer = b.dataset.tr; saveSettings(); SFX.play('sel'); $$('#mBox [data-tr]').forEach(x => x.classList.toggle('on', x === b)); }); $$('#mBox [data-pt]').forEach(b => b.onclick = () => { Settings.paint = b.dataset.pt; saveSettings(); SFX.play('sel'); $$('#mBox [data-pt]').forEach(x => x.classList.toggle('on', x === b)); });
  },
};
{
  const kl = kill, us = RESOLVE.use, af = R.addFx, ss = Game.skirmishSquad;
  kill = function (u, src) {
    const was = !!B && u.alive, live = was && !B.pvp && !B.mission.training && u.team === 'e' && src && src.team === 'p', d = live ? dist(u.x, u.y, src.x, src.y) : 0, tk0 = live && B.turn === 'p' ? B.tk || 0 : 0; kl(u, src); if (!live || !B) return; const t = Cmd.tally();
    if (Play.blast) t.blast++; if (Play.react) t.react++; if (inb(src.x, src.y) && tile(src.x, src.y).e) t.high++; if (u.elite || u.big || u.herald || u.structure) t.elite++; if (d >= 10) t.long++; if (tk0 === 1) t.multi++; if (src.cls) t.cls[src.cls] = (t.cls[src.cls] || 0) + 1;
  };
  RESOLVE.use = function (id) { const a = (B && B.resolve) || 0; us.call(this, id); if (B && (B.resolve || 0) < a) Cmd.tally().spent += a - B.resolve; };
  // your chosen tracer colour
  R.addFx = function (f) { const c = TRACERS[Settings.tracer]; if (c && c.col && f && (f.k === 'tracer' || f.k === 'flash') && typeof Play !== 'undefined' && Play.shooter && Play.shooter.team === 'p' && !(B && B.pvp)) f.col = c.col; return af.call(this, f); };
  Game.skirmishSquad = function (f, n) { const q = ss.call(this, f, n), p = PAINTS[Settings.paint]; if (p && p.i) q.forEach(s => { if (s.look) s.look.tint = p.i; }); return q; };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-cmd]')) Cmd.sheet(); });
}

// ---------- Salvage: after a won operation the squad brings back one thing of your choice ----------
const SALVAGE = {
  cash: { n: 'Coalition stores', g: 't-coil', c: '#ffcc4d', d: v => `+${v} credits`, v: () => 30 + fl() * 4, run(v) { C.credits += v; } }, alloy: { n: 'Hull plating', g: 't-alloy', c: '#c9d3d6', d: v => `+${v} alloy`, v: () => 8 + fl(), run(v) { C.alloy += v; } },
  core: { n: 'Live echo core', g: 't-echo', c: '#c88cff', ok: () => fl() >= 2, w: 0.7, d: () => '+1 echo core', v: () => 1, run(v) { C.cores += v; } }, intel: { n: 'Choir signal log', g: 't-decrypt', c: '#4fb3ff', d: v => `+${v} intel`, v: () => 15 + fl(), run(v) { C.intel += v; } },
  doc: { n: 'Field surgeon', g: 'm-kit', c: '#5fd38a', w: 1.6, ok: () => C.roster.some(s => s.wound > 2), d: v => `Every wounded soldier heals ${v} days sooner`, v: () => 5, run(v) { for (const s of C.roster) s.wound = Math.max(0, s.wound - v); } },
  drill: { n: 'Lessons learned', g: 'f-hall', c: '#ffb199', d: () => 'Everyone who came home gains 1 XP', v: () => 1, run(v, S) { for (const s of C.roster) if (S.home.includes(s.id)) s.xp += v; } },
  mod: { n: 'Gunsmith’s case', g: 'm-holo', c: '#ff9a5c', w: 1.1, ok: () => true, d: v => `${ATTACH[v].name}: ${ATTACH[v].desc}`, v: () => { const L = Object.keys(ATTACH).filter(attachUnlocked); return L[Math.floor(Math.random() * L.length)]; }, run(v) { C.astock = C.astock || {}; C.astock[v] = attachStock(v) + 1; } },
  calm: { n: 'Relief convoy', g: 'pp-heart', c: '#5fd38a', ok: () => C.regions.some(r => !r.lost && r.unrest >= 2), d: () => 'Unrest falls by 1 in the most troubled region', v: () => 1, run() { const r = C.regions.filter(r => !r.lost).sort((a, b) => b.unrest - a.unrest)[0]; if (r) r.unrest = Math.max(0, r.unrest - 1); } },
  hush: { n: 'Shattered resonator', g: 'x-hush', c: '#b45cff', ok: () => C.chorus >= 12, w: 0.8, d: () => 'The Chorus falls by 2%', v: () => 2, run(v) { C.chorus = Math.max(0, C.chorus - v); } },
};
const Salvage = {
  offer(home, top) { const pool = Object.keys(SALVAGE).filter(k => !SALVAGE[k].ok || SALVAGE[k].ok()), out = []; while (out.length < (top ? 4 : 3) && pool.length) { const t = pool.reduce((s, k) => s + (SALVAGE[k].w || 1), 0); let r = Math.random() * t, i = 0; while (i < pool.length - 1 && (r -= SALVAGE[pool[i]].w || 1) > 0) i++; const k = pool.splice(i, 1)[0]; out.push({ k, v: SALVAGE[k].v() }); } C.salv = { o: out, home, top: !!top }; saveGame(); },
  html() { const S = C.salv; if (!S) return ''; return `<div class="salv" id="salv"><h3>Salvage: take one${S.top ? ' <em>S grade: one extra choice</em>' : ''}</h3><div class="cards">${S.o.map((o, i) => { const D = SALVAGE[o.k]; return D ? `<button type="button" class="pcard" data-salv="${i}" style="--pc:${D.c};--i:${i}">${ico(D.g, 'medal', { s: 46, color: D.c })}<b>${esc(D.n)}</b><span>${esc(D.d(o.v))}</span></button>` : ''; }).join('')}</div></div>`; },
  take(i) { const S = C && C.salv; if (!S || !S.o[i]) return null; const o = S.o[i], D = SALVAGE[o.k]; D.run(o.v, S); clog(`Salvage: ${D.n} (${D.d(o.v)}).`); C.salv = null; saveGame(); SFX.play('relic'); return D; },
};
