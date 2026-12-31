'use strict';
// ---------- Playability layer: Resolve, undo, side orders, streaks, explosives, grades and squad radio lines ----------
let SLOWMO = 1; // slows a decisive moment
{ const g = gameSpeed; gameSpeed = function () { return g() * SLOWMO; }; }
BATTLE_SKIP.add('undo');

// ----- Resolve: earned by fighting well, spent on turning points -----
const RESOLVE = {
  max: 6, POW: {
    aim: { name: 'Dead Aim', cost: 2, key: 'Z', glyph: 'p-deadeye', desc: 'This soldier’s next shot this turn cannot miss.', check: u => !u.weapon || u.kind !== 'soldier' ? 'Pick a soldier' : u.st.sure ? 'Already aimed' : u.ap < 1 ? 'No actions left' : null, run(u) { u.st.sure = true; floatText(u, 'DEAD AIM', '#ffd24f'); } },
    rush: { name: 'Adrenaline', cost: 3, key: 'X', glyph: 'p-breach', desc: 'This soldier gains 1 action. Once per soldier each turn.', check: u => u.kind !== 'soldier' ? 'Pick a soldier' : u.adr === B.round ? 'Already used this turn' : null, run(u) { u.adr = B.round; u.ap = Math.min(3, u.ap + 1); floatText(u, '+1 ACTION', '#ffd24f'); } },
    rally: { name: 'Rally', cost: 4, key: 'V', glyph: 'pp-heart', desc: 'Every soldier heals 2, shakes off fear, fire and poison, and gets +15 defense until your next turn.', check: () => null, run() { for (const p of players()) if (p.kind === 'soldier') { p.st.shaken = 0; p.st.burn = 0; p.st.poison = 0; p.st.rally = true; const h = Math.min(2, p.maxHp - p.hp); p.hp += h; floatText(p, h ? `RALLIED +${h} HP` : 'RALLIED', '#ffd24f'); R.ring(p.x, p.y, '#ffd24f', 0.9); } } },
  },
  on() { return !!B && !B.pvp && !B.mission.training && !B.mission.remote; },
  add(n, why) { if (!this.on() || B.over) return; const b = B.resolve || 0; B.resolve = Math.min(this.max, b + n); if (B.resolve > b) { SFX.play('resolve', { rate: 1 + B.resolve * 0.06, delay: 0.18 }); this.pulse = why || ''; } },
  use(id) {
    const u = B && B.sel, P = this.POW[id]; if (!P || !this.on() || B.busy || B.over || !myTurn() || !u || !u.alive || u.gone) return; const why = P.check(u); if (why) { SFX.play('deny'); UI.hint(why); return; } if ((B.resolve || 0) < P.cost) { SFX.play('deny'); UI.hint(`${P.name} needs ${P.cost} Resolve. Kills earn it.`); return; }
    B.resolve -= P.cost; B.undo = null; P.run(u); SFX.play('power'); R.flash('#ffd24f', 0.12); R.ring(u.x, u.y, '#ffd24f', 1.3); Voice.say('resolve', u, true); bLog(`${u.name}: ${P.name}.`, 'good'); B.ver++; UI.rkey = ''; if (UI.mode === 'target') UI.setTarget(UI.ti); UI.refresh(); saveBattle();
  },
  html() {
    if (!this.on() || !myTurn() || B.over || !B.sel) return ''; const n = B.resolve || 0, p = this.pulse !== undefined ? ' pop' : ''; this.pulse = undefined;
    return `<div class="rsN" data-tip="Resolve: earned by kills (more for elites, big targets and several in one turn), finished side orders and losses. Spend it on the powers to the right."><span>Resolve</span><div class="rsP${p}">${Array.from({ length: this.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div></div>${Object.entries(this.POW).map(([k, P]) => { const w = P.check(B.sel), ok = n >= P.cost && !w; return `<button class="rsB ${ok ? 'ok' : ''}" data-pow="${k}" data-tip="${esc(P.name)} (${P.cost} Resolve): ${esc(P.desc)}${w ? ' — ' + esc(w) : ''}">${ico(P.glyph, 'medal', { s: 24, color: ok ? '#ffd24f' : '#6d7d83' })}<b>${P.name}</b><em>${P.cost}</em><kbd>${P.key}</kbd></button>`; }).join('')}`;
  },
};

// ----- Undo: take back the last move, unless it showed you something new or drew fire -----
const Undo = {
  snap(u) { return { id: u.id, x: u.x, y: u.y, ap: u.ap, moved: u.moved, cd: { ...u.cd }, br: u.st.breach, hp: u.hp, vis: new Set(B.visU), pods: B.pods.filter(p => p.active).length, shots: B.shots || 0, n: B.units.length, sup: !!B.supply, vip: B.vip && B.vip.captive, face: u.face }; },
  ok(s, u) { return u.alive && !u.gone && u.hp === s.hp && !B.over && [...B.visU].every(i => s.vis.has(i)) && B.pods.filter(p => p.active).length === s.pods && (B.shots || 0) === s.shots && B.units.length === s.n && !!B.supply === s.sup && (B.vip && B.vip.captive) === s.vip; },
  can() { return !!(B && B.undo && !B.busy && !B.over && B.turn === 'p' && !B.pvp && !B.mission.training); },
  run() { if (!this.can()) return; const s = B.undo, u = byId(s.id); B.undo = null; clearTimeout(UI.autoT); if (!u) return; u.x = u.rx = s.x; u.y = u.ry = s.y; u.ap = s.ap; u.moved = s.moved; u.cd = s.cd; u.st.breach = s.br; u.face = s.face; B.ver++; computeVis(); R.ring(u.x, u.y, '#8fe3ff', 0.7); SFX.play('undo'); UI.select(u); saveBattle(); },
};
{
  const mv = playerMove, ra = runAction, kl = kill, sh = shoot, ex = explode, sb = startBattle, ol = objectiveLines, sp = startPlayerTurn, eb = endBattle, ap = applyDamage, hi = hitInfo, af = actionsFor;
  playerMove = async function (u, x, y, b) { const s = B && !B.pvp && u.team === 'p' ? Undo.snap(u) : null; const r = await mv(u, x, y, b); if (B && s && r) { B.undo = Undo.ok(s, u) ? s : null; if (typeof UI !== 'undefined') UI.refresh(); } return r; };
  runAction = async function (u, id, t) { if (B) B.undo = null; return ra(u, id, t); };
  // aim help that is shown in the odds: a soldier who keeps missing the mark corrects, and Dead Aim never misses
  hitInfo = function (a, t, o) { const r = hi(a, t, o); if (!B || a.team !== 'p' || B.pvp) { if (B && t.st && t.st.rally && a.team === 'e') { r.P.push(['Rallied', -15]); r.hit = clamp(r.hit - 15, 0, 100); } return r; } const z = Math.min(20, (a.missN || 0) * 10); if (z && !a.weapon.melee && r.hit < 100) { r.P.splice(1, 0, ['Zeroing in', z]); r.hit = clamp(r.hit + z, 0, 100); } if (a.st.sure && !(o && o.reaction)) { r.P.push(['Dead Aim', 100 - r.hit]); r.hit = 100; } return r; };
  shoot = async function (a, t, o = {}) {
    if (B) B.shots = (B.shots || 0) + 1; const info = B && a.alive && t.alive ? hitInfo(a, t, o) : null; const b = B; Play.shooter = a; Play.react = !!o.reaction; const r = await sh(a, t, o); Play.shooter = null; Play.react = false; if (!r || B !== b || !B) return r; if (a.team === 'p' && !o.reaction) a.st.sure = false;
    if (a.team === 'p' && a.kind === 'soldier') { a.missN = r.hit ? 0 : (a.missN || 0) + 1; a.shotsN = (a.shotsN || 0) + 1; if (r.hit) a.hitsN = (a.hitsN || 0) + 1; if (r.hit && info && info.exposed) { B.flanks = (B.flanks || 0) + 1; Orders.bump('flank'); } if (!r.hit) Voice.say('miss', a); } return r;
  };
  explode = async function (cx, cy, r, dmg, src, o) { const p = Play.blast; Play.blast = src || true; try { return await ex(cx, cy, r, dmg, src, o); } finally { Play.blast = p; } };
  applyDamage = function (u, d, src, o = {}) { if (!u.alive) return 0; const lowB = u.hp > 2; if (d > 0) SFX.impact(u); if (o.crit && d > 0) SFX.play('crit', { delay: 0.03 }); const r = ap(u, d, src, o); if (r && src && src.team === 'p') src.dealt = (src.dealt || 0) + r; if (r && u.kind === 'soldier' && u.alive && lowB && u.hp <= 2) { SFX.play('heart', { delay: 0.35 }); SFX.play('heart', { delay: 1.15 }); Voice.last = 0; Voice.say('low', u, true); } else if (r && u.kind === 'soldier' && u.alive) SFX.play('hurtM', { x: u.x, y: u.y, delay: 0.05 }); if (r && (o.crit || !u.alive) && typeof L3 !== 'undefined') L3.freeze = performance.now() + (Settings.reduceMotion ? 0 : u.alive ? 55 : 85); return r; };
  kill = function (u, src) {
    const wasIn = !!B && u.alive; kl(u, src); if (!B || !wasIn) return; const mine = src && src.team === 'p';
    if (u.team === 'e') {
      SFX.play(u.mech || u.structure ? 'servo' : 'vDie', { x: u.x, y: u.y, rate: u.big ? 0.6 : 1, vol: u.big ? 1.6 : 1 }); if (u.structure) SFX.play('crystal', { x: u.x, y: u.y, vol: 1.6 }); if (mine) SFX.play('killc');
      if (mine && !B.pvp) { const base = u.herald || u.structure ? 3 : u.big || u.elite ? 2 : 1; B.tk = B.turn === 'p' ? (B.tk || 0) + 1 : 1; B.bestTk = Math.max(B.bestTk || 0, B.tk); RESOLVE.add(base + (B.tk === 2 ? 1 : 0)); if (B.tk >= 2) Play.streak(B.tk, src); if (Play.blast) Orders.bump('blast'); if (Play.react) Orders.bump('watch'); if (B.tk >= 2) Orders.bump('multi', B.tk); if (inb(src.x, src.y) && tile(src.x, src.y).e) Orders.bump('high'); }
      const left = B.units.filter(e => e.team === 'e' && e.alive && !e.gone && !e.structure).length; if (!left || u.herald || u.kind === 'heart') Play.slow(u.herald || u.kind === 'heart' ? 1500 : 1000);
    } else if (u.kind === 'soldier') { SFX.play('fall'); B.fell = (B.fell || 0) + 1; Orders.fail('clean'); RESOLVE.add(2); }
  };
  startBattle = function (m, roster, ctx) { const r = sb(m, roster, ctx); if (B) { B.resolve = 1; B.shots = 0; Orders.choose(ctx); } return r; };
  objectiveLines = function () { const L = ol(); if (B.order && !B.pvp) { const o = B.order, d = Orders.L[o.id]; L.splice(Math.max(1, L.findIndex(l => l.dim) < 0 ? L.length : L.findIndex(l => l.dim)), 0, { t: `Side order: ${o.t}${o.n > 1 && !o.done && !o.failed ? ` (${o.k || 0}/${o.n})` : ''}${o.failed ? ' · missed' : ''}`, done: !!o.done, dim: !!o.failed, bonus: true }); void d; } return L; };
  startPlayerTurn = async function () { if (B) { B.tk = 0; B.undo = null; for (const u of B.units) if (u.st) { u.st.rally = false; u.st.sure = false; } if (B.order && B.order.id === 'swift' && B.round + 1 > B.order.lim) Orders.fail('swift'); } return sp(); };
  endBattle = async function (win, reason, o) { if (B && !B.over) { Music.sting(); if (win && B.order && !B.order.failed && (B.order.id === 'swift' || B.order.id === 'clean')) Orders.finish(); B.undo = null; } return eb(win, reason, o); };
  // shooting fuel drums and vehicles
  ACT.detonate = { name: 'Shoot Explosive', type: 'tile', ap: 1, ends: true, sub: 'Fuel drum or car', flat: true, radiusFor() { const h = UI.hover, t = h && inb(h[0], h[1]) && tile(h[0], h[1]); return t && t.o && OBJ[t.o].explosive ? OBJ[t.o].explosive.r : 0; }, rangeFor() { return 0; }, dmgFor(u, x, y) { const t = tile(x, y); return t.o && OBJ[t.o].explosive ? OBJ[t.o].explosive.dmg : [0, 0]; },
    check(u) { if (u.ammo <= 0) return 'Out of ammo: reload first'; if (staticBlocked(u)) return 'Long rifles cannot fire after moving'; if (!Play.drums(u).length) return 'No fuel drum or vehicle in sight'; },
    validTile(u, x, y) { if (!inb(x, y)) return false; const t = tile(x, y); return !!(t.o && OBJ[t.o].explosive) && !!B.vis[I(x, y)] && dist(u.x, u.y, x, y) <= sightOf(u) && losTiles(u.x, u.y, x, y); },
    async exec(u, p) { u.ammo--; B.shots = (B.shots || 0) + 1; faceTo(u, p.x, p.y); const T = { x: p.x, y: p.y, rx: p.x, ry: p.y, team: 'x', id: -1, st: {}, hp: 1 }; await R.shotFx(u, T, true); const q = [], t = tile(p.x, p.y), e = OBJ[t.o].explosive; bLog(`${u.name} shoots the ${OBJ[t.o].name.toLowerCase()}.`, 'good'); destroyObj(p.x, p.y, q); rebuildLos(); await explode(p.x, p.y, e.r, e.dmg, u, { obj: 6 }); u.st.breach = false; } };
  actionsFor = function (u) { const L = af(u); if (u.kind === 'soldier' && u.weapon && Play.drums(u).length) L.push('detonate'); return L; };
}

// ----- Side orders: one optional goal per battle -----
const Orders = {
  L: { swift: {}, flank: { t: 'land 2 hits on enemies without cover', n: 2 }, blast: { t: 'kill 2 enemies with explosions', n: 2 }, clean: { t: 'nobody gets left behind' }, watch: { t: 'kill an enemy with a reaction shot', n: 1 }, multi: { t: 'kill 2 enemies in one turn', n: 1 }, high: { t: 'kill an enemy from high ground', n: 1 } },
  choose(ctx) { B.order = null; if (!RESOLVE.on() || B.mission.custom) return; const rg = ctx && ctx.seed ? mulberry32(ctx.seed ^ 0x33aa) : Math.random; const ids = ['flank', 'watch', 'multi', 'clean', 'blast']; if (!['defense', 'sabotage'].includes(B.mission.type)) ids.push('swift'); if (B.tiles.filter(t => t.e).length > 14) ids.push('high'); const id = ids[Math.floor(rg() * ids.length)], d = this.L[id]; B.order = { id, t: d.t, n: d.n || 1, k: 0 }; if (id === 'swift') { B.order.lim = Math.round(5 + B.W / 9 + B.mission.pods * 0.7); B.order.t = `finish by the end of round ${B.order.lim}`; } },
  bump(id) { const o = B && B.order; if (!o || o.id !== id || o.done || o.failed) return; o.k = (o.k || 0) + 1; if (o.k >= o.n) this.finish(); }, fail(id) { const o = B && B.order; if (o && o.id === id && !o.done) o.failed = true; },
  finish() { const o = B.order; if (!o || o.done) return; o.done = true; SFX.play('medal', { delay: 0.4 }); if (typeof Game !== 'undefined') Game.toast(`Side order complete: ${o.t}`); bLog(`Side order complete: ${o.t}.`, 'good'); if (!B.over) RESOLVE.add(2); },
};

const Play = {
  shooter: null, react: false, blast: null, last: null,
  drums(u) { const k = u.id + ':' + u.x + ',' + u.y + ':' + B.ver + ':' + B.losVer; if (this._dk === k) return this._d; const out = [], A = ACT.detonate; for (let i = 0; i < B.tiles.length; i++) { const o = B.tiles[i].o; if (o && OBJ[o].explosive && A.validTile(u, i % B.W, (i / B.W) | 0)) out.push(i); } this._dk = k; return this._d = out; },
  slow(ms) { if (Settings.reduceMotion || (B && B.pvp) || FFW > 1) return; SLOWMO = 0.3; clearTimeout(this._s); this._s = setTimeout(() => { SLOWMO = 1; }, ms); },
  streak(n, u) { const t = n >= 5 ? 'Unstoppable' : ['', '', 'Double kill', 'Triple kill', 'Rampage'][n], el = $('#tStreak'); if (!el) return; el.innerHTML = `<b>${t}</b><span>${esc(u.short || u.name)}</span>`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(this._k); this._k = setTimeout(() => el.classList.remove('on'), 1900); SFX.play('combo', { rate: 1 + (n - 2) * 0.122, delay: 0.12 }); if (n >= 3) { Voice.last = 0; Voice.say('multi', u, true); } },
  // what a hit would really take off after shield and armor
  eff(t, d) { return Math.max(0, d + (t.st.ruptured ? 2 : 0) - (t.shield || 0) - (t.armor || 0)); },
  lethal(t, p) { return p.dmin !== undefined && this.eff(t, p.dmin) >= t.hp; },
  // everyone inside a blast, for the hover card
  blastInfo(u, id, x, y) { const A = getAction(id); if (!A || A.type !== 'tile' || !A.validTile(u, x, y)) return ''; const r = A.radiusFor ? A.radiusFor(u) : A.radius || 0; if (!r) return ''; const g = A.grenade, b = g ? (u.perks.has('shrapnel') ? 1 : 0) + (u.perks.has('bombardier') ? 1 : 0) : 0, d = A.dmgFor ? A.dmgFor(u, x, y) : g ? [g.dmg[0] + b, g.dmg[1] + b] : id === 'barrage' ? u.weapon.dmg : id === 'uplink_strike' ? [4, 6] : null; if (!d) return ''; const L = B.units.filter(e => e.alive && !e.gone && (e.team === 'p' || B.visU.has(e.id) || e.team === 'n') && dist(e.x, e.y, x, y) <= r + 0.01); if (!L.length) return `<b>${esc(A.name)}</b> <span>${d[0]}–${d[1]} damage · nobody in the blast</span>`; return `<b>${esc(A.name)}</b> <span>${d[0]}–${d[1]} damage</span><br>${L.map(e => { const k = this.eff(e, d[0]) >= e.hp; return `<span class="${e.team === 'e' ? 'good' : 'ec'}">${e.team === 'e' ? '' : '⚠ '}${esc(e.short || e.name)} ${e.hp} HP${k ? ' · dies' : ''}</span>`; }).join('<br>')}`; },
  async overwatchAll() {
    if (!B || B.busy || B.over || B.turn !== 'p' || B.pvp) return; const L = sideUnits().filter(u => u.ap > 0 && u.weapon); B.undo = null; if (L.length) { B.busy = true; UI.cancel(true); for (const u of L) { if (u.ammo <= 0) { if (u.ap >= 2) { u.ammo = u.maxAmmo; u.ap--; SFX.play('reload', { x: u.x, y: u.y }); } else { u.ammo = u.maxAmmo; u.ap = 0; floatText(u, 'RELOADED', '#c9d3d6'); continue; } } u.ap = 0; await ACT.overwatch.exec(u); await wait(110); } Voice.say('ow', L[0], true); B.busy = false; } if (B && !B.over) endPlayerTurn();
  },
  // ----- the grade on the results screen -----
  grade(res) {
    const S = B.units.filter(u => u.kind === 'soldier'), hp = S.reduce((s, u) => s + u.maxHp, 0) || 1, dmg = S.reduce((s, u) => s + (u.dmgTaken || 0), 0), lost = S.filter(u => !u.alive).length, par = Math.round(5 + B.W / 8 + (B.mission.pods || 3)); const shots = S.reduce((s, u) => s + (u.shotsN || 0), 0), hits = S.reduce((s, u) => s + (u.hitsN || 0), 0);
    const parts = [['Objective', res.win ? 40 : 0, 40], ['Everyone home', Math.max(0, 25 - lost * 12), 25], ['Damage avoided', Math.round(15 * clamp(1 - dmg / hp * 1.3, 0, 1)), 15], ['Speed', B.mission.type === 'defense' ? 10 : Math.round(10 * clamp(1 - (B.round - par) / par, 0, 1)), 10], ['Side order', B.order && B.order.done ? 10 : !B.order ? 10 : 0, 10]]; const tot = parts.reduce((s, p) => s + p[1], 0);
    const mvp = S.slice().sort((a, b) => (b.kills || 0) * 6 + (b.dealt || 0) + (b.healsGiven || 0) - (a.kills || 0) * 6 - (a.dealt || 0) - (a.healsGiven || 0))[0];
    return { win: res.win, g: !res.win ? 'D' : tot >= 92 ? 'S' : tot >= 78 ? 'A' : tot >= 62 ? 'B' : 'C', tot, parts, acc: shots ? Math.round(hits / shots * 100) : null, tk: B.bestTk || 0, mvp: mvp && ((mvp.kills || 0) || mvp.dealt) ? { name: mvp.name, kills: mvp.kills || 0, dealt: mvp.dealt || 0 } : null, order: B.order };
  },
};

// ----- radio lines above the squad's heads -----
const Bark = { cur: null, show(u, line) { const el = $('#tBark'); if (!el || typeof Game === 'undefined' || Game.cur !== 'tac') return; this.cur = { u, t: performance.now() }; const c = u.kind === 'soldier' ? (CLASSES[u.cls] || CLASSES.recruit).color : '#ffd24f'; el.style.setProperty('--cc', c); el.innerHTML = `<b>${esc(u.short || u.name)}</b>${esc(line)}`; el.classList.add('on'); this.step(); }, step() { const c = this.cur, el = $('#tBark'); if (!c || !el) return; if (!B || performance.now() - c.t > 1900 || !B.units.includes(c.u)) { el.classList.remove('on'); this.cur = null; return; } const [x, y] = R.toScreen(c.u.rx, c.u.ry, unitH(c.u) + 20); el.style.transform = `translate(${Math.round(clamp(x, 90, R.w - 90))}px, ${Math.round(clamp(y, 90, R.h - 200))}px) translate(-50%, -100%)`; } };

// ----- a living 3D scene behind the title screen -----
const Title3 = {
  B: null, making: false, last: 0, fire: 0, t: 0, wait: 0,
  want() { return Game.cur === 'menu' && L3.wanted() && !Settings.battery && Settings.gfx !== 'low' && !Settings.reduceMotion; },
  start() {
    if (this.B || !this.want()) return; const keepC = C, uid0 = _uid, sq = Game.squadPick;
    try {
      R.resize(); const bi = ['urban', 'forest', 'rural', 'desert', 'industrial'][(Math.random() * 5) | 0], night = Math.random() < 0.25; const squad = Game.skirmishSquad(8, 4); const m = { id: 0, type: 'purge', region: 'gulf', biome: bi, name: 't', diff: 2, fl: 8, size: 26, pods: 1, rewards: {}, night, weather: 'clear' };
      this.making = true; startBattle(m, squad, { diff: 'normal', weaponTier: Math.random() < 0.5 ? 1 : 2, armorTier: 1 + ((Math.random() * 2) | 0), fl: 8, bmods: [] }); const cx = 13, cy = 13; B.evac = null; B.order = null; B.sel = null; B.vis.fill(1); B.seen.fill(1); B.contact = true; B.night = night;
      for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) { const t = tile(x, y); if (!t.o || !OBJ[t.o].water) { t.e = 0; t.stair = false; t.o = null; t.rubble = null; if (t.f === 'spire') t.f = 'concrete'; } else t.o = null; }
      const cov = (x, y, o) => { const t = tile(x, y); t.o = o; t.hp = OBJ[o].hp; t.v = (x + y) % 3; }; [[cx + 2, cy, 'sandbag'], [cx + 2, cy + 1, 'sandbag'], [cx + 1, cy + 3, 'crate'], [cx + 4, cy - 1, 'lowwall'], [cx - 3, cy - 1, 'crystal'], [cx - 3, cy + 1, 'shard'], [cx - 1, cy - 3, 'crystal'], [cx + 1, cy - 4, 'shard'], [cx - 4, cy + 3, 'car']].forEach(a => cov(...a));
      const P = [[cx + 3, cy], [cx + 2, cy + 3], [cx + 3, cy + 1], [cx + 5, cy - 1]]; B.units = B.units.filter(u => u.kind === 'soldier').slice(0, 4); ['torch', 'granite', 'wren', 'static'].forEach((h, i) => { const u = B.units[i], c = CAST[h]; if (!u || !c) return; u.hero = h; u.cls = c.cls; u.skin = c.skin; u.look = fillLook({ ...c.look }, 9); u.armorTier = 0; u.weapon = { ...u.weapon, fam: ['shotgun', 'cannon', 'longrifle', 'rifle'][i], mods: {} }; }); B.units.forEach((u, i) => { [u.x, u.y] = P[i]; u.rx = u.x; u.ry = u.y; }); [['warden', cx - 2, cy], ['cantor', cx - 3, cy - 3], ['thrall', cx - 1, cy + 1], ['shrike', cx, cy - 3], ['colossus', cx - 5, cy - 1]].forEach(([k, x, y]) => { const e = enemyUnit(k, { diff: 'normal', fl: 1, eliteChance: 0 }); e.x = e.rx = x; e.y = e.ry = y; e.active = true; if (tile(x, y).o) tile(x, y).o = null; B.units.push(e); B.visU.add(e.id); });
      rebuildLos(); this.B = B; $('#scr-menu').insertBefore($('#gl3Wrap'), $('#scr-menu .menuWrap')); L3.menuOn = true; R.fx = []; L3.newBattle(); if (!L3.on) { this.stop(); return; } L3.vis.fill(1); for (const u of B.units) L3.state(u).hd = L3.state(u).hdT = Math.atan2((u.team === 'p' ? cx - 3 : cx + 3) - u.x, (u.team === 'p' ? cy - 1 : cy + 1) - u.y); this.c = [cx, cy]; this.t = Math.random() * 60; this.wait = performance.now();
    } catch (e) { console.warn(e); this.stop(); } finally { this.making = false; B = null; C = keepC; _uid = Math.max(uid0, 1000); Game.squadPick = sq; }
  },
  stop() { if (!L3.menuOn && !this.B) return; this.B = null; L3.menuOn = false; L3.vis = null; L3.on = false; L3.shot = null; L3.act = 0; R.fx = []; $('#scr-menu').classList.remove('live3d'); const w = $('#gl3Wrap'); $('#scr-tac').insertBefore(w, $('#cv')); w.classList.add('hidden'); },
  frame(now) {
    if (!this.B) return; if (!this.want()) { this.stop(); return; } if (document.hidden || now - this.last < 30 || (R.w < 1000 && Menu.view)) return; const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.t += dt; const m = B; B = this.B;
    try {
      R.t = now / 1000; if (this.wait && (now - this.wait > 12000 || (typeof Art === 'undefined' || !Art.on || this.B.units.every(u => (u.kind === 'soldier' ? Art.names(u) : Art.HERO[u.kind] ? [u.kind] : []).every(n => Art.get(n) || Art.bad[n]))) && now - this.wait > 350)) { this.wait = 0; $('#scr-menu').classList.add('live3d'); } const [cx, cy] = this.c, a = 0.62 + Math.sin(this.t * 0.07) * 0.5, D = 7.0 + Math.sin(this.t * 0.11) * 1.1; L3.menuCam = { eye: [cx + 0.6 + Math.sin(a) * D, 2.1 + Math.sin(this.t * 0.09) * 0.6, cy + 0.4 + Math.cos(a) * D], at: [cx - 0.2, 0.75, cy - 0.3], sh: R.w > 1000 ? 0.34 : 0 };
      if (now > this.fire) { this.fire = now + 260 + Math.random() * 900; const s = B.units, f = s[(Math.random() * s.length) | 0], o = s.filter(u => u.team !== f.team), t = o[(Math.random() * o.length) | 0]; if (f.weapon && !f.weapon.melee) { L3.state(f).hdT = Math.atan2(t.x - f.x, t.y - f.y); const col = f.team === 'p' ? (f.weapon.tier === 2 ? '#ff9a5c' : '#8fe3ff') : f.kind === 'cantor' ? '#ff7ae2' : '#d08cff'; const n = f.weapon.fam === 'rifle' || f.weapon.fam === 'cannon' ? 3 : 1; for (let i = 0; i < n; i++) setTimeout(() => { if (!Title3.B) return; const k = B; B = Title3.B; try { R.addFx({ k: 'tracer', x0: f.x, y0: f.y, h0: 24, f: 1, x1: t.x + (Math.random() - 0.5) * 1.3, y1: t.y + (Math.random() - 0.5) * 1.3, h1: 8 + Math.random() * 30, col, dur: 190, w: 2.2 }); R.addFx({ k: 'flash', x: f.x, y: f.y, h: 22, f: 1, col, dur: 90 }); } finally { B = k; } }, i * 95); } if (Math.random() < 0.06) R.addFx({ k: 'boom', x: cx + Math.random() * 2 - 1, y: cy + Math.random() * 2 - 1, r: 1, col: '#ffb347', dur: 700 }); }
      L3.step(now); if (!L3.eng) this.stop();
    } finally { B = m; }
  },
};
{
  const sc = Game.screen, be = Game.onBattleEnd, db = Game.debrief, sk = Game.startSkirmish, go = Game.toast;
  Game.screen = function (id) { if (id !== 'menu') Title3.stop(); sc.call(this, id); SLOWMO = 1; if (id === 'menu') setTimeout(() => Title3.start(), 60); };
  Game.startSkirmish = function (...a) { this.lastSk = a; return sk.apply(this, a); };
  Game.onBattleEnd = function (res) {
    Play.last = null; if (B && !B.pvp && !res.mission.training && !res.abort) { Play.last = Play.grade(res); if (!this.skirmish && res.win && B.order && B.order.done) { const m = (C && C.missions.find(x => x.id === res.mission.id)) || res.mission; m.rewards = { ...m.rewards, credits: (m.rewards.credits || 0) + 20, intel: (m.rewards.intel || 0) + 5 }; Play.last.pay = '+20 credits, +5 intel (included below)'; } if (Play.last.g === 'S') Life.add('gradeS'); } return be.call(this, res);
  };
  Game.debrief = function (d) {
    db.call(this, d); const G = Play.last, h = $('#debriefBox .deb .debGrid'); if (G && h) { const el = document.createElement('div'); el.className = 'grade g' + G.g; el.innerHTML = `<div class="gL"><b>${G.g}</b><span>${G.tot} / 100</span></div><ul>${G.parts.map(([l, v, m]) => `<li><span>${l}</span><i><u style="width:${v / m * 100}%"></u></i><b>${v}</b></li>`).join('')}</ul><div class="gX">${G.mvp ? `<div><span>Most valuable</span><b>${esc(G.mvp.name)}</b><small>${G.mvp.kills} kill${G.mvp.kills === 1 ? '' : 's'}, ${G.mvp.dealt} damage</small></div>` : ''}${G.acc !== null ? `<div><span>Accuracy</span><b>${G.acc}%</b></div>` : ''}${G.tk > 1 ? `<div><span>Best turn</span><b>${G.tk} kills</b></div>` : ''}${G.order ? `<div><span>Side order</span><b class="${G.order.done ? 'good' : 'mut'}">${G.order.done ? 'Complete' : 'Missed'}</b>${G.pay ? `<small>${G.pay}</small>` : ''}</div>` : ''}</div>`; h.before(el); setTimeout(() => SFX.play('combo', { rate: { S: 1.35, A: 1.12, B: 1, C: 0.9, D: 0.75 }[G.g] }), 420); }
    const row = $('#debriefBox .row'); if (row && d.skirmish && !d.training && !d.daily && !d.pvp && this.lastSk) { const b = document.createElement('button'); b.className = 'pri big'; b.textContent = 'Play again'; b.onclick = () => { SFX.play('sel'); this.startSkirmish(...this.lastSk); }; const ok = $('#debOk'); if (ok) ok.classList.remove('pri'); row.append(b); } Play.last = null;
  };
  void go;
}
ACT_GLYPH.detonate = 'g-frag'; if (Game.cur === 'menu') setTimeout(() => Title3.start(), 200);
// the first touch or key anywhere wakes the audio
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => SFX.init(), { capture: true });
document.addEventListener('keydown', e => { if (!UI.active() || Game.modalOpen() || e.repeat || e.ctrlKey || e.metaKey || (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) return; const k = e.key.toLowerCase(); if (k === 'z') RESOLVE.use('aim'); else if (k === 'x') RESOLVE.use('rush'); else if (k === 'v') RESOLVE.use('rally'); else if (k === 'b') RESOLVE.use('duet'); else if (k === 'u' || k === 'backspace') Undo.run(); else if (k === 'o') Play.overwatchAll(); });
