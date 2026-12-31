'use strict';
// ---------- Battle engine: state, rules, actions ----------
let B = null;
const PERK_ACTIONS = ['scout_drone', 'uplink_strike', 'breach', 'double_tap', 'mark_target', 'deadeye', 'barricade', 'sentry', 'overclock', 'arc_pulse', 'combat_protocol', 'suppress', 'barrage', 'rupture'];

let _codex = null;
function codexLoad() { if (_codex) return _codex; try { _codex = JSON.parse(localStorage.getItem('bulwark_codex') || '{}'); } catch (e) { _codex = {}; } return _codex; }
function codexHas(k) { return !!codexLoad()[k]; }
function codexAdd(k) { const c = codexLoad(); if (c[k]) return; c[k] = true; try { localStorage.setItem('bulwark_codex', JSON.stringify(c)); } catch (e) { /* ignore */ } }
function I(x, y) { return y * B.W + x; }
function inb(x, y) { return x >= 0 && y >= 0 && x < B.W && y < B.H; }
function tile(x, y) { return B.tiles[y * B.W + x]; }
function obj(x, y) { const t = B.tiles[y * B.W + x]; return t.o ? OBJ[t.o] : null; }
function unitAt(x, y) { for (const u of B.units) if (u.alive && !u.gone && u.x === x && u.y === y) return u; return null; }
function byId(id) { return B.units.find(u => u.id === id); }
function players() { return B.units.filter(u => u.team === 'p' && u.alive && !u.gone && !u.captive); }
function enemies() { return B.units.filter(u => u.team === 'e' && u.alive && !u.gone); }
// pass and play: whose eyes the board shows, and whose turn the controls serve
function mySide() { return (B && B.pvp && B.side) || 'p'; }
function myTurn() { return !!B && (B.turn === 'p' || (!!B.pvp && B.side === 'e' && B.turn === 'e')); }
function sideUnits() { const s = mySide(); return B.units.filter(u => u.team === s && u.alive && !u.gone && !u.captive && !u.structure && u.kind !== 'core'); }
function rebuildLos() { const L = B.los; for (let i = 0; i < B.tiles.length; i++) { const o = B.tiles[i].o; L[i] = o && OBJ[o].los ? 1 : 0; } B.losVer++; B.ver++; }
function bLog(msg, cls) { B.logs.push({ msg, cls }); if (B.logs.length > 60) B.logs.shift(); if (typeof UI !== 'undefined') UI.logDirty = true; }
function floatText(u, txt, col) { R.text(u.x, u.y, txt, col || '#fff'); }
function faceTo(u, x, y) { const ix = (x - u.x) - (y - u.y); if (ix !== 0) u.face = ix > 0 ? 1 : -1; }

// ----- Line of sight -----
function lineClear(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0; const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3);
  const W = B.W, L = B.los;
  for (let i = 1; i < n; i++) {
    const t = i / n; const x = Math.floor(x0 + 0.5 + dx * t), y = Math.floor(y0 + 0.5 + dy * t);
    if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
    if (L[y * W + x]) return false;
  }
  return true;
}
function peeks(x, y) {
  const r = [[x, y]]; let full = false;
  for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (inb(nx, ny) && B.los[I(nx, ny)]) full = true; }
  if (!full) return r;
  for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (inb(nx, ny) && !B.los[I(nx, ny)]) r.push([nx, ny]); }
  return r;
}
function losTiles(ax, ay, bx, by) {
  if (lineClear(ax, ay, bx, by)) return true;
  const pa = peeks(ax, ay), pb = peeks(bx, by);
  if (pa.length === 1 && pb.length === 1) return false;
  for (let i = 0; i < pa.length; i++) for (let j = 0; j < pb.length; j++) {
    if (i === 0 && j === 0) continue;
    if (lineClear(pa[i][0], pa[i][1], pb[j][0], pb[j][1])) return true;
  }
  return false;
}
function elevSight(u) { return B.tiles[u.y * B.W + u.x].e ? 3 : 0; }
function canSee(a, b) {
  if (!a.alive || !b.alive || a.gone || b.gone) return false;
  if (dist(a.x, a.y, b.x, b.y) > sightOf(a)) return false;
  return losTiles(a.x, a.y, b.x, b.y);
}
function squadSees(e) { for (const p of B.units) if (p.team === 'p' && p.alive && !p.gone && !p.captive && canSee(p, e)) return true; return false; }
function sightOf(u) { return u.sight + elevSight(u) - (B.powerCut && B.tiles[u.y * B.W + u.x].inside ? 4 : 0); }
function unitVisSet(u) {
  const key = u.x + ',' + u.y + ',' + B.losVer + ',' + u.sight + (B.powerCut ? 'p' : '');
  if (u._vk === key) return u._vs;
  const out = []; const r = sightOf(u), r2 = r * r; const pk = peeks(u.x, u.y);
  for (let y = Math.max(0, u.y - r); y <= Math.min(B.H - 1, u.y + r); y++)
    for (let x = Math.max(0, u.x - r); x <= Math.min(B.W - 1, u.x + r); x++) {
      if ((x - u.x) ** 2 + (y - u.y) ** 2 > r2) continue;
      for (const p of pk) if (lineClear(p[0], p[1], x, y)) { out.push(y * B.W + x); break; }
    }
  u._vk = key; u._vs = out; return out;
}
function computeVis() { if (B && B.pvp && B.side === 'e') return computeVisE(); return computeVisP(); }
// the Choir player's view: what any Choir unit can see
function computeVisE() {
  B.vis.fill(0); B.visU = new Set();
  for (const u of B.units) if (u.team === 'e' && u.alive && !u.gone) for (const i of unitVisSet(u)) { B.vis[i] = 1; B.seen[i] = 1; }
  for (const p of B.units) if (p.team === 'p' && p.alive && !p.gone && B.units.some(e => e.team === 'e' && e.alive && !e.gone && canSee(e, p))) B.visU.add(p.id);
  R.fogDirty = true; R.miniDirty = true;
}
function computeVisP() {
  B.vis.fill(0);
  for (const u of B.units) if (u.team === 'p' && u.alive && !u.gone && !u.captive) for (const i of unitVisSet(u)) { B.vis[i] = 1; B.seen[i] = 1; }
  B.visU = new Set();
  for (const e of B.units) if (e.team === 'e' && e.alive && !e.gone && squadSees(e)) { B.visU.add(e.id); B.met.add(e.kind); }
  R.fogDirty = true; R.miniDirty = true;
}

// ----- Cover -----
function coverAt(x, y, ax, ay) {
  const own = B.tiles[y * B.W + x];
  let vx = ax - x, vy = ay - y; const L = Math.hypot(vx, vy); if (L < 0.01) return 0; vx /= L; vy /= L;
  let best = 0;
  for (const [dx, dy] of D4) {
    const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
    const t = B.tiles[ny * B.W + nx]; let c = t.o ? OBJ[t.o].cover : 0;
    if (t.e > own.e && c < 1) c = 1; // a raised ledge shelters whoever stands below it
    if (!c) continue;
    if (vx * dx + vy * dy >= 0.34 && c > best) best = c;
  }
  return best;
}
function hasAnyCover(x, y) { return coverDirs(x, y).length > 0; }
function coverDirs(x, y) { const out = []; const own = B.tiles[y * B.W + x]; for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const t = B.tiles[ny * B.W + nx]; let c = t.o ? OBJ[t.o].cover : 0; if (t.e > own.e && c < 1) c = 1; if (c) out.push([dx, dy, c]); } return out; }
function unitCover(t, ax, ay) { if (t.flying || t.structure) return 0; return coverAt(t.x, t.y, ax, ay); }

// ----- Pathfinding -----
function reach(u, maxCost) {
  const W = B.W, N = W * B.H;
  const cost = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), occ = new Int8Array(N);
  for (const o of B.units) if (o.alive && !o.gone && o !== u) occ[o.y * W + o.x] = o.team === u.team ? 1 : 2;
  if (u.st && u.st.snared > 0) maxCost = 0;
  const start = u.y * W + u.x; cost[start] = 0;
  const h = new Heap(); h.push(start, 0);
  const solidOrObj = (x, y) => !!B.tiles[y * W + x].o;
  while (h.size) {
    const i = h.pop(); const c = h.lastKey; if (c > cost[i]) continue;
    const x = i % W, y = (i / W) | 0;
    const fromVault = !!B.tiles[i].o;
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= B.H) continue;
      const ni = ny * W + nx;
      if (occ[ni] === 2) continue;
      const on = B.tiles[ni].o; const o = on ? OBJ[on] : null;
      if (o && !o.vault && !(u.flying && o.water)) continue;
      let step = (dx && dy) ? 1.5 : 1;
      if (dx && dy) { if (o || fromVault || solidOrObj(x + dx, y) || solidOrObj(x, y + dy)) continue; }
      if (o && o.vault && u.wheeled) continue;
      const ft = B.tiles[i], nt = B.tiles[ni];
      if (nt.e !== ft.e && !u.flying) { if (dx && dy) continue; if (u.wheeled || (!nt.stair && !ft.stair)) continue; step += 1; }
      if (o && o.vault && !u.flying) step += 1;
      const nc = c + step; if (nc > maxCost + 1e-6 || nc >= cost[ni]) continue;
      cost[ni] = nc; prev[ni] = i; h.push(ni, nc);
    }
  }
  return { cost, prev, occ };
}
function canStandR(R0, x, y) { const i = y * B.W + x; return !B.tiles[i].o && R0.occ[i] === 0; }
function buildPath(R0, i) { const out = []; const W = B.W; while (R0.prev[i] !== -1) { out.push([i % W, (i / W) | 0]); i = R0.prev[i]; } return out.reverse(); }
function freeTile(x, y) { return inb(x, y) && !B.tiles[I(x, y)].o && !unitAt(x, y); }

// ----- Hit chance -----
function shieldWallBonus(t) { if (t.team !== 'e') return 0; for (const o of B.units) if (o !== t && o.alive && o.kind === 'warden' && cheb(o.x, o.y, t.x, t.y) <= 1) return 15; return 0; }
function matrixBonus(t) { if (t.team !== 'p') return 0; for (const o of B.units) if (o !== t && o.alive && !o.gone && o.team === 'p' && o.perks && o.perks.has('defense_matrix') && dist(o.x, o.y, t.x, t.y) <= 2.01) return 10; return 0; }
function guardianBonus(a) { if (a.team !== 'p') return 0; for (const o of B.units) if (o.alive && !o.gone && o.team === 'p' && o.perks && o.perks.has('guardian_link') && dist(o.x, o.y, a.x, a.y) <= 4.01) return 10; return 0; }
function immuneShaken(u) { return !!(u.perks && (u.perks.has('juggernaut') || u.perks.has('iron_will'))) || u.psiward; }

function hitInfo(a, t, o = {}) {
  const ax = o.ax ?? a.x, ay = o.ay ?? a.y;
  const w = a.weapon; const d = dist(ax, ay, t.x, t.y);
  const pk = a.perks || EMPTY;
  const P = []; let hit = 0;
  const add = (l, v) => { if (v) { P.push([l, v]); hit += v; } };
  add('Aim', a.aim);
  if (w.melee) add('Melee', 10); else add('Range', rangeMod(w.range, d));
  if (a.st.shaken > 0) add('Shaken', -15);
  if (a.st.dazed > 0) add('Dazed', -20);
  if (a.st.poison > 0) add('Poisoned', -10);
  if (a.st.suppressed) add('Suppressed', -30);
  if (o.reaction && !pk.has('watchtower')) add('Reaction shot', -15);
  if (o.reaction && a.owAim) add('Bracing Stock', a.owAim);
  if (pk.has('steady_hands') && !a.moved && !o.ax) add('Steady Hands', 10);
  if (a.st.breach) add('Breach', 15);
  if (pk.has('executioner') && t.hp < t.maxHp / 2) add('Executioner', 25);
  if (w.static && a.moved && pk.has('quickscope') && !o.reaction) add('Quickscope', -10);
  if (o.spotter) add('Spotter Link', -10);
  if (o.aimMod) add(o.aimLabel || 'Ability', o.aimMod);
  if (t.st.marked > 0 && a.team === 'p') add('Marked', 15);
  add('Guardian Link', guardianBonus(a));
  if (a.ptraits && a.ptraits.includes('brawler') && d <= 4.01) add('Brawler', 10);
  if (a.bond && B) { const m = B.units.find(x => x.sid === a.bond.sid && x.alive && !x.gone); if (m && dist(m.x, m.y, ax, ay) <= 4.01) add('Bond: ' + m.short, 5 * a.bond.lv); }
  if (a.st && a.st.vengeance) add('Vengeance', 15);
  if (B && B.weather === 'sand' && d > 8 && !w.melee) add('Sandstorm', -10);
  if (B) for (const dr of B.units) {
    if (dr.kind !== 'drone' || !dr.alive || dr.gone) continue; const dp = dr.ownerPerks || [];
    if (a.team === 'p' && t.team === 'e' && a !== dr) { const sees = canSee(dr, t); if (sees && dp.includes('spotter_net')) add('Drone spotting', 10); if (sees && o.reaction && dp.includes('triangulate')) add('Triangulated', 15); }
    if (a.team === 'e' && dp.includes('jammer') && dist(dr.x, dr.y, ax, ay) <= 5.01) add('Jammed', -15);
    if (t.team === 'p' && t !== dr && dp.includes('guardian_drone') && cheb(dr.x, dr.y, t.x, t.y) <= 1) add('Drone guard', -15);
  }
  if (a.team === 'e' && B && B.herald && B.herald.alive && a !== B.herald && dist(B.herald.x, B.herald.y, ax, ay) <= 5.01) add('Herald\'s song', (B.ctx && B.ctx.fl >= 5) ? 10 : 5);
  if (!w.melee) { const ea = B.tiles[ay * B.W + ax].e, et = B.tiles[t.y * B.W + t.x].e; if (ea > et) add('High ground', 15); else if (ea < et) add('Firing uphill', -10); }
  if (a.team === 'e' && a.kind !== 'watcher' && B.spotted && B.spotted.has(t.id)) add('Watcher link', 10);
  let cov = 0; if (!w.melee) cov = unitCover(t, ax, ay);
  if (cov === 2) add('Full cover', -40); else if (cov === 1) add('Half cover', -20);
  if (t.st.hunker && cov > 0) add('Hunkered', -30);
  const def = t.def + shieldWallBonus(t) + matrixBonus(t);
  if (def) add('Defense', -def);
  hit = clamp(Math.round(hit), 0, 100);
  if (o.autoHit) hit = 100;
  const CP = []; let crit = 0; const cadd = (l, v) => { if (v) { CP.push([l, v]); crit += v; } };
  cadd('Weapon', w.crit || 0);
  const exposed = cov === 0 && !t.flying && !t.structure && !w.melee;
  if (exposed) cadd(hasAnyCover(t.x, t.y) ? 'Flanked' : 'In the open', 40);
  if (pk.has('point_blank') && d <= 4.01) cadd('Point Blank', 20);
  if (pk.has('hollow_point')) cadd('Hollow Point', 15);
  if (pk.has('steady_hands') && !a.moved) cadd('Steady Hands', 10);
  if (bmodsOn('lucky')) cadd('Lucky shots', 20);
  if (t.st.hunker || (o.reaction && !pk.has('watchtower')) || t.structure || o.noCrit || hasTrait(t, 'warded')) { crit = 0; }
  crit = clamp(crit, 0, 100);
  const bonus = (o.dmgBonus || 0) + (pk.has('ruthless') && exposed ? 3 : 0);
  const cdmg = (w.critDmg || 0) + (pk.has('hollow_point') ? 1 : 0) + (pk.has('vital_point') ? 3 : 0);
  return { hit, crit, P, CP, cov, exposed, dmin: w.dmg[0] + bonus, dmax: w.dmg[1] + bonus, cdmg, d };
}

// combat rolls come from the battle's own seeded sequence, saved with the battle
function croll() { if (!B || typeof B.rs !== 'number') return rnd(); B.rs = (B.rs + 0x6D2B79F5) >>> 0; let t = B.rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const hasTrait = (u, t) => !!(u && u.traits && u.traits.includes(t));
function traitStats(u, t) { if (t === 'armored') u.armor += 2; else if (t === 'swift') u.mob += 3; else if (t === 'deadeye') u.aim += 15; else if (t === 'shielded') u.shield = 4; }
function makeElite(e, t) { e.elite = true; e.traits = [t]; e.name = ELITE[t].name + ' ' + e.name; e.short = '★ ' + e.short; e.hp += 2; e.maxHp += 2; traitStats(e, t); }
function makeHerald(h, name, fl = 5) {
  const late = fl >= 5;
  const ts = shuffle(['armored', 'swift', 'deadeye', 'warded', 'shielded', 'regen', 'leech']).slice(0, late ? 2 : 1);
  h.herald = true; h.elite = false; h.traits = ts; h.name = name; h.short = name.startsWith('Herald') ? 'Herald' : name.replace(/^The /, '');
  h.hp = h.maxHp = Math.round(h.maxHp * (1.7 + fl * 0.13) + 2); h.armor += late ? 1 : 0; h.aim += late ? 10 : 4; ts.forEach(t => traitStats(h, t)); if (h.shield) h.shield = late ? 8 : 4;
}
function heraldKindFor(f) { return pick(f <= 3 ? ['warden', 'lurker'] : f <= 5 ? ['shrike', 'cantor', 'wraith'] : ['siren', 'ravager', 'colossus', 'matron']); }
function bmodsOn(k) { return !!(B && B.ctx && Array.isArray(B.ctx.bmods) && B.ctx.bmods.includes(k)); }

// ----- Damage -----
function applyDamage(u, dmg, src, o = {}) {
  if (!u.alive || dmg <= 0) return 0;
  if (u.st.ruptured) dmg += 2;
  if (u.shield > 0) { const sb = Math.min(u.shield, dmg); u.shield -= sb; dmg -= sb; floatText(u, `SHIELD −${sb}`, '#7fd6ff'); if (dmg <= 0) return 0; }
  if (o.melee && u.perks && u.perks.has('juggernaut')) dmg = Math.max(1, dmg - 2);
  if (!o.ignoreArmor && u.armor > 0) {
    const ab = Math.min(u.armor, dmg); dmg -= ab;
    if (dmg <= 0) { floatText(u, 'ARMOR ABSORBED', '#9fb6c9'); return 0; }
  }
  u.hp -= dmg; u.dmgTaken = (u.dmgTaken || 0) + dmg; u.hitT = performance.now();
  if (hasTrait(src, 'leech') && src.alive && src.hp < src.maxHp) { const lh = Math.min(src.maxHp - src.hp, Math.ceil(dmg / 2)); src.hp += lh; floatText(src, `+${lh} HP`, '#c88cff'); }
  if (u.team === 'p' && u.hp > 0 && u.hp <= 2) u.lowHp = true;
  floatText(u, (o.crit ? 'CRIT  −' : '−') + dmg, o.crit ? '#ffd24f' : (u.team === 'p' ? '#ff8f8f' : '#ffffff'));
  R.onHit(u, dmg, o.crit, src);
  if (u.kind === 'soldier' && u.hp > 0) Voice.say('hurt', u);
  if (u.hp <= 0) {
    if (u.perks && u.perks.has('second_wind') && !u.usedSW) { u.hp = 1; u.usedSW = true; floatText(u, 'SECOND WIND', '#5fd38a'); bLog(`${u.name} refuses to fall.`, 'good'); }
    else kill(u, src);
  } else if (u.team === 'e') activatePodSilently(u);
  return dmg;
}
function kill(u, src) {
  const primed = !!u.st.primed;
  if (hasTrait(u, 'volatile')) B.booms.push({ x: u.x, y: u.y, r: 1.5, dmg: [2, 3], src: u });
  if (u.elite) B.eliteKills = (B.eliteKills || 0) + 1;
  if (u.herald) { UI.banner('HERALD SLAIN', `${u.name} is dead`, 'good', 2000); bLog(`${u.name} is dead. Its choir falters.`, 'good'); if (typeof Ach !== 'undefined') Ach.unlock('herald'); }
  u.alive = false; u.hp = 0; u.deathT = performance.now(); u.st = {};
  if (u.kind === 'burster' && !u.detonated) { u.detonated = true; B.booms.push({ x: u.x, y: u.y, r: primed ? 1.6 : 1.2, dmg: primed ? [4, 6] : [2, 3], src: u }); }
  if (u.team === 'e') {
    B.kills++;
    bLog(`${u.name} destroyed${src && src.team === 'p' ? ' by ' + src.name : ''}.`, 'good');
    if (!ENEMIES[u.kind].structure && !u.noCorpse) B.corpses[u.kind] = (B.corpses[u.kind] || 0) + 1;
    if (src && src.team === 'p') {
      if (typeof Ach !== 'undefined') Ach.unlock('first_blood');
      src.kills = (src.kills || 0) + 1;
      if (u.kind === 'colossus' || u.kind === 'heart') src.kills += 2;
      if (src.perks && src.perks.has('momentum') && !src.momentumUsed && B.turn === 'p') { src.momentumUsed = true; src.ap += 1; floatText(src, 'MOMENTUM', '#5fd38a'); }
    }
    if (u.kind === 'relay') { B.relayDead = true; bLog('The relay collapses. Its broadcast is silenced.', 'good'); UI.banner('RELAY DESTROYED', 'Clear the area or evacuate', 'good'); }
  } else {
    bLog(`${u.name} is down.`, 'bad');
    if (u.kind === 'soldier') {
      for (const p of players()) if (p.bond && p.bond.sid === u.sid && p.alive) { p.st.vengeance = true; floatText(p, 'VENGEANCE', '#ff6a3d'); bLog(`${p.name} swears to avenge ${u.short}.`, 'bad'); }
      for (const p of players()) {
        if (p.kind !== 'soldier' || immuneShaken(p) || dist(p.x, p.y, u.x, u.y) > 10) continue;
        const ch = clamp(60 - p.will * 0.8, 5, 50);
        if (rnd() * 100 < ch) { p.st.shaken = 2; p.wasShaken = true; floatText(p, 'SHAKEN', '#f070d8'); bLog(`${p.name} is shaken by the loss.`, 'bad'); }
      }
    }
    if (u.carry) { u.carry = false; B.cache.taken = false; B.cache.carrier = null; B.cache.x = u.x; B.cache.y = u.y; bLog('The cache is dropped!', 'bad'); }
  }
  R.onKill(u);
  if (u.team === 'e' && src && src.team === 'p') Voice.say('kill', src, true);
  else if (u.kind === 'soldier') { const mate = players().find(p => p.kind === 'soldier'); if (mate) Voice.say('down', mate, true); }
}
function heal(u, n) { const before = u.hp; u.hp = Math.min(u.maxHp, u.hp + n); floatText(u, '+' + (u.hp - before) + ' HP', '#5fd38a'); SFX.play('heal'); return u.hp - before; }

// ----- Shooting -----
async function shoot(a, t, o = {}) {
  if (!a.alive || !t.alive) return null;
  const info = hitInfo(a, t, o);
  faceTo(a, t.x, t.y); faceTo(t, a.x, a.y);
  if (!o.reaction && a.team === 'p') R.focusBetween(a, t);
  if (a.maxAmmo < 90 && !a.weapon.melee && !o.noAmmo) a.ammo = Math.max(0, a.ammo - 1);
  const hit = croll() * 100 < info.hit; let crit = false, dmg = 0;
  if (hit) { crit = croll() * 100 < info.crit; dmg = info.dmin + Math.floor(croll() * (info.dmax - info.dmin + 1)) + (crit ? info.cdmg : 0); }
  await R.shotFx(a, t, hit);
  if (hit) {
    let est = dmg + (t.st.ruptured ? 2 : 0); if (a.weapon.melee && t.perks && t.perks.has('juggernaut')) est = Math.max(1, est - 2); est = Math.max(0, est - (t.armor || 0));
    bLog(`${a.name} ${a.weapon.melee ? 'strikes' : 'hits'} ${t.name}${crit ? ' (critical)' : ''} for ${est}. [${info.hit}%]`, a.team === 'p' ? 'good' : 'bad');
    applyDamage(t, dmg, a, { crit, melee: a.weapon.melee });
    if (!t.alive && t.team === 'e' && a.team === 'p') {
      const dd = dist(a.x, a.y, t.x, t.y); if (dd >= 12) a.longKill = true;
      if (dd >= 10) a.longKills = (a.longKills || 0) + 1; if (dd <= 4.01) a.closeKills = (a.closeKills || 0) + 1;
      if (typeof Ach !== 'undefined') { if (dd >= 15) Ach.unlock('long_shot'); if (B.tiles[I(a.x, a.y)].e) Ach.unlock('high_ground'); if (o.reaction) Ach.unlock('overwatch'); }
    }
    if (t.alive && a.perks) {
      if (a.perks.has('shell_shock') && a.weapon.fam === 'shotgun') { t.st.dazed = 1; floatText(t, 'DAZED', '#ffd24f'); }
      if (a.perks.has('shredder') && t.armor > 0) { t.armor--; floatText(t, 'SHREDDED', '#ffcc4d'); }
    }
    if (t.alive && a.weapon.poison && !t.mech && !t.structure) { t.st.poison = a.weapon.poison; floatText(t, 'POISONED', '#b8e05a'); }
    if (o.onHit && t.alive) o.onHit(t);
  } else {
    floatText(t, 'MISSED', '#c9d3d6');
    bLog(`${a.name} misses ${t.name}. [${info.hit}%]`, 'dim');
    if (info.cov > 0 && rnd() < 0.3) await damageCoverToward(t, a, ri(1, 3));
  }
  makeNoise(a.x, a.y);
  await wait(hit ? 380 : 260);
  await flushBooms();
  return { hit, crit, dmg };
}
async function damageCoverToward(t, a, n) {
  let vx = a.x - t.x, vy = a.y - t.y; const L = Math.hypot(vx, vy) || 1; vx /= L; vy /= L;
  let best = null, bd = 0.33;
  for (const [dx, dy] of D4) { const nx = t.x + dx, ny = t.y + dy; if (!inb(nx, ny)) continue; const tt = tile(nx, ny); if (!tt.o || !OBJ[tt.o].cover) continue; const d = vx * dx + vy * dy; if (d > bd) { bd = d; best = [nx, ny]; } }
  if (!best) return;
  const tt = tile(best[0], best[1]); tt.hp -= n;
  R.debris(best[0], best[1], '#9aa1a5', 5);
  if (tt.hp <= 0) { const q = []; destroyObj(best[0], best[1], q); rebuildLos(); computeVis(); for (const e of q) await explode(e.x, e.y, e.r, e.dmg, a, { obj: 6 }); }
}
function destroyObj(x, y, queue) {
  const t = tile(x, y); if (!t.o) return; const ob = OBJ[t.o];
  SFX.breakObj(t.o, x, y); t.rubble = t.o; t.o = null; t.hp = 0; R.floorDirty = true;
  R.debris(x, y, '#8d8f8a', 10);
  if (ob.explosive) queue.push({ x, y, r: ob.explosive.r, dmg: ob.explosive.dmg });
}
async function explode(cx, cy, r, dmg, src, o = {}) {
  R.boom(cx, cy, r, o.color); SFX.play(r > 1.8 ? 'bigboom' : 'boom', { x: cx, y: cy }); if (o.snare || o.stunMech) SFX.play('stun', { x: cx, y: cy }); R.shake(4 + r * 4);
  const queue = []; const power = o.obj ?? 8;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if (!inb(x, y) || dist(x, y, cx, cy) > r + 0.01) continue;
    const t = tile(x, y); if (power > 0 && !(t.o && OBJ[t.o].water)) t.scorch = 1;
    if (t.o && power > 0) { t.hp -= power; if (t.hp <= 0) destroyObj(x, y, queue); }
  }
  R.floorDirty = true;
  const killsBefore = B.kills;
  const hitU = B.units.filter(u => u.alive && !u.gone && u !== o.exclude && dist(u.x, u.y, cx, cy) <= r + 0.01);
  for (const u of hitU) {
    let d = ri(dmg[0], dmg[1]); if (o.mech && u.mech) d += o.mech;
    applyDamage(u, d, src, { ignoreArmor: o.ignoreArmor });
    if (u.alive) {
      if (o.shred && u.armor > 0) { u.armor = Math.max(0, u.armor - o.shred); floatText(u, 'SHREDDED', '#ffcc4d'); }
      if (o.burn && !u.mech && !u.structure) { u.st.burn = o.burn; floatText(u, 'BURNING', '#ff8a3d'); }
      if (o.stunMech && u.mech && !u.structure) { u.st.stunned = 1; floatText(u, 'STUNNED', '#7fd6ff'); SFX.play('stun'); }
      if (o.snare && !u.structure) { u.st.snared = 1; floatText(u, 'SNARED', '#6fe8d0'); }
      if (o.poison && !u.mech && !u.structure) { u.st.poison = o.poison; floatText(u, 'POISONED', '#b8e05a'); }
    }
  }
  if (src && src.team === 'p' && B.kills - killsBefore >= 3 && typeof Ach !== 'undefined') Ach.unlock('demolition');
  rebuildLos(); computeVis(); makeNoise(cx, cy, 14);
  await wait(480);
  for (const e of queue) await explode(e.x, e.y, e.r, e.dmg, src, { obj: 6 });
  await flushBooms();
}
async function flushBooms() {
  while (B && B.booms && B.booms.length) {
    const b = B.booms.shift();
    if (B.vis[I(b.x, b.y)]) { R.focus(b.x, b.y); bLog('A Burster bursts!', 'bad'); }
    await explode(b.x, b.y, b.r, b.dmg, b.src, { obj: 5, color: '#9dff6a' });
  }
}
function makeNoise(x, y, r = 12) { for (const p of B.pods) if (!p.active) { const l = p.ids.map(byId).find(u => u && u.alive); if (l && dist(l.x, l.y, x, y) <= r) p.alert = { x: Math.round(x), y: Math.round(y) }; } }

// ----- Pods -----
function podOf(u) { return B.pods.find(p => p.ids.includes(u.id)); }
function activatePodSilently(u) { const p = podOf(u); if (p && !p.active) { p.active = true; for (const id of p.ids) { const m = byId(id); if (m) m.active = true; } B.contact = true; } }
async function revealCheck() {
  for (const p of B.pods) {
    if (p.active) continue;
    const mem = p.ids.map(byId).filter(u => u && u.alive);
    if (!mem.length) { p.active = true; continue; }
    if (mem.some(e => B.visU.has(e.id))) await scamper(p);
    if (B.over) return;
  }
}
async function scamper(p) {
  if (!B.contact) { const sp = players().find(q => q.kind === 'soldier'); if (sp) Voice.say('contact', sp, true); }
  p.active = true; B.contact = true;
  const mem = p.ids.map(byId).filter(u => u && u.alive);
  mem.forEach(e => { e.active = true; if (B.turn === 'e') e.skipTurn = true; });
  const counts = {}; for (const e of mem) counts[e.name] = (counts[e.name] || 0) + 1;
  const txt = Object.entries(counts).map(([n, c]) => (c > 1 ? c + '× ' : '') + n).join(', ');
  const fresh = mem.find(e => !codexHas(e.kind) && !B.announced.has(e.kind));
  SFX.play('alert'); mem.slice(0, 3).forEach((e, i) => setTimeout(() => { if (B && e.alive) SFX.growl(e); }, 260 + i * 330));
  if (fresh) { B.announced.add(fresh.kind); UI.banner('NEW CHOIR TYPE: ' + fresh.name.toUpperCase(), ENEMIES[fresh.kind].desc, 'choir', 4200); bLog(`New contact — ${fresh.name}: ${ENEMIES[fresh.kind].desc}`, 'bad'); }
  else UI.banner('CONTACT', txt, 'choir');
  bLog('Contact: ' + txt, 'bad');
  mem.forEach(e => codexAdd(e.kind));
  if (typeof Ach !== 'undefined' && Object.keys(ENEMIES).filter(k => !ENEMIES[k].structure).every(codexHas)) Ach.unlock('scholar');
  if (typeof tip === 'function') tip('contact', 'Contact', 'They spotted you and scrambled for cover. Flank them: a target with no cover facing you gives +40% critical chance. Grenades blow cover away.');
  const cx = mem.reduce((s, e) => s + e.x, 0) / mem.length, cy = mem.reduce((s, e) => s + e.y, 0) / mem.length;
  R.focus(cx, cy); await wait(650);
  const known = players().filter(s => dist(s.x, s.y, cx, cy) < 22);
  for (const e of mem) {
    if (!e.alive || e.structure || e.mob === 0) continue;
    const plan = aiBestTile(e, known, e.mob);
    if (plan.path.length && plan.score > plan.here) await moveUnit(e, plan.path, { noReact: true });
  }
  computeVis();
}

// ----- Movement -----
function animStep(u, fx, fy, tx, ty, dur) {
  return new Promise(res => {
    const t0 = performance.now(); const D = dur / gameSpeed();
    // timer-driven (not requestAnimationFrame) so turns never stall in a throttled or hidden tab
    const f = () => { const k = Math.min(1, (performance.now() - t0) / D); u.rx = fx + (tx - fx) * k; u.ry = fy + (ty - fy) * k; if (k < 1) setTimeout(f, 14); else res(); };
    f();
  });
}
async function moveUnit(u, path, o = {}) {
  u.moving = true; let stepN = 0;
  for (const [nx, ny] of path) {
    if (!u.alive) break;
    const fx = u.x, fy = u.y; faceTo(u, nx, ny);
    u.x = nx; u.y = ny;
    let show = true;
    if (u.team === 'p') { if (mySide() === 'p') computeVis(); }
    else if (mySide() === 'e') { /* the Choir player watches their own units move */ }
    else { const was = B.visU.has(u.id); const now = squadSees(u); if (now) B.visU.add(u.id); else B.visU.delete(u.id); show = was || now; }
    if (show) { SFX.foot(u, nx, ny, stepN++); if (u.team === 'e' && Settings.followCam) R.follow(u.x, u.y); await animStep(u, fx, fy, nx, ny, tile(nx, ny).o ? 300 : 150); }
    else { u.rx = nx; u.ry = ny; }
    if (!o.noReact) await reactions(u);
    if (B.over) break;
  }
  u.moving = false; u.rx = u.x; u.ry = u.y; u.moved = true;
  B.ver++;
  if (u.team === 'p' && u.alive) { computeVis(); checkVip(u); }
}
async function reactions(m) {
  if (!m.alive) return;
  if (m.st.suppressed) {
    const s = byId(m.st.suppressed); m.st.suppressed = 0;
    if (s && s.alive && !s.gone && s.ammo > 0) { floatText(s, 'SUPPRESSION', '#ffcc4d'); await shoot(s, m, { reaction: true }); if (!m.alive) return; }
  }
  for (const o of B.units) {
    if (!m.alive || B.over) return;
    if (!o.alive || o.gone || o.team === m.team || o.captive || !o.weapon || o.weapon.melee) continue;
    if (o.team === 'e' && !o.active) continue;
    if (o.st.overwatch > 0 && o.ammo > 0 && canSee(o, m)) {
      o.st.overwatch--; floatText(o, 'OVERWATCH', o.team === 'p' ? '#4fb3ff' : '#c88cff'); SFX.play('ow');
      await shoot(o, m, { reaction: true });
    } else if (o.perks && o.perks.has('close_fire') && !o.cfUsed && o.ammo > 0 && dist(o.x, o.y, m.x, m.y) <= 4.01 && canSee(o, m)) {
      o.cfUsed = true; floatText(o, 'CLOSE QUARTERS', '#ff6a3d');
      await shoot(o, m, { reaction: true });
    }
  }
}
function checkVip(u) {
  const v = B.vip; if (!v || !v.captive || !v.alive) return;
  if (u.kind === 'soldier' && cheb(u.x, u.y, v.x, v.y) <= 1) {
    v.captive = false; v.ap = 0; floatText(v, 'RESCUED', '#5fd38a');
    UI.banner('CONTACT SECURED', 'Get them to the evac zone', 'good'); bLog(`${v.name} is free and under your command.`, 'good');
    computeVis();
  }
}
function inEvac(u) { return B.evac && Math.abs(u.x - B.evac.x) <= 1 && Math.abs(u.y - B.evac.y) <= 1 && (B.mission.type !== 'sabotage' || B.relayDead); }

// ----- Units -----
function soldierUnit(s, ctx) {
  const cls = CLASSES[s.cls]; const arm = ARMORS[ctx.armorTier];
  const perks = new Set(s.perks);
  const w = makeWeapon(cls.weapon, ctx.weaponTier);
  let hp = s.hp + arm.hp, armor = arm.armor, def = arm.def, aim = s.aim, mob = 6 + (cls.mob || 0) + arm.mob, will = s.will, sight = (B && B.night) ? 9 : 14, ammoB = 0, psiward = false, dmgB = 0, owAim = 0;
  const mods = s.mods || {}; w.mods = {};
  for (const slot in ATTACH_SLOTS) {
    const a = ATTACH[mods[slot]]; if (!a || a.slot !== slot) continue; w.mods[slot] = mods[slot];
    aim += a.aim || 0; ammoB += a.ammo || 0; mob += a.mob || 0; owAim += a.owAim || 0; dmgB += a.dmg || 0;
    if (a.crit) w.crit += a.crit; if (a.critDmg) w.critDmg += a.critDmg;
  }
  const charges = {};
  for (const id of s.items) {
    const it = ITEMS[id]; if (!it) continue;
    if (it.kind === 'grenade') charges['g:' + id] = (charges['g:' + id] || 0) + 1;
    else if (it.kind === 'medkit') charges[id] = (charges[id] || 0) + 1;
    else { aim += it.aim || 0; def += it.def || 0; will += it.will || 0; armor += it.armor || 0; hp += it.hp || 0; ammoB += it.ammo || 0; mob += it.mob || 0; sight += it.sight || 0; dmgB += it.dmgB || 0; if (it.immune) psiward = true; }
  }
  if (dmgB) { w.dmg[0] += dmgB; w.dmg[1] += dmgB; }
  if (perks.has('lightfoot')) mob += 2;
  if (perks.has('blast_plating')) { armor += 1; hp += 2; }
  if (perks.has('heavy_frame')) { armor += 1; hp += 3; }
  if (perks.has('phantom_sight')) { sight += 4; def += 10; }
  if (perks.has('iron_will')) will += 30;
  if (ctx.mods && ctx.mods.includes('lure')) will -= 15;
  if (s.cls === 'engineer') charges.medkit = (charges.medkit || 0) + 1;
  if (perks.has('field_medic')) charges.medkit = (charges.medkit || 0) + 2;
  for (const k in charges) if (k.startsWith('g:')) {
    if (s.cls === 'demolitions') charges[k]++;
    if (perks.has('restock')) charges[k]++;
    if (perks.has('bombardier')) charges[k]++;
  }
  if (perks.has('restock')) charges.medkit = (charges.medkit || 0) + 1;
  if (perks.has('barricade')) charges.barricade = 2 + (perks.has('hardened') ? 1 : 0);
  if (perks.has('sentry')) charges.sentry = 1;
  if (perks.has('scout_drone')) charges.drone = 1 + (perks.has('second_drone') ? 1 : 0);
  if (perks.has('uplink_strike')) charges.strike = 1;
  const pt = s.ptraits || [];
  if (pt.includes('steady')) will += 10; if (pt.includes('jumpy')) { aim -= 5; mob += 1; } if (pt.includes('eagle')) aim += 5;
  if (pt.includes('grudge')) { aim += 5; will -= 10; } if (pt.includes('thick')) hp += 1; if (pt.includes('nightowl') && B && B.night) sight += 2;
  const bond = typeof bestBond === 'function' && !Game.skirmish ? bestBond(s) : null;
  const bm = ctx.bmods || []; let ammoTot = w.ammo + ammoB;
  if (B && B.weather && WEATHER[B.weather]) sight = Math.max(5, sight + WEATHER[B.weather].sight);
  if (bm.includes('tough')) hp *= 2; if (bm.includes('glass')) hp = Math.ceil(hp / 2);
  if (bm.includes('fog')) sight = Math.max(5, sight - 4);
  if (bm.includes('lowammo')) ammoTot = Math.max(1, Math.ceil(ammoTot / 2));
  if (bm.includes('nomeds')) for (const k in charges) if (k === 'medkit' || (ITEMS[k] && ITEMS[k].kind === 'medkit')) delete charges[k];
  return {
    id: uid(), team: 'p', kind: 'soldier', sid: s.id, name: s.nick ? `${s.name.split(' ')[0]} “${s.nick}”` : s.name, short: s.nick || s.name.split(' ')[0],
    cls: s.cls, rank: s.rank, skin: soldierLook(s).skin, look: { ...soldierLook(s) }, armorTier: ctx.armorTier, owAim, ptraits: pt.slice(), bond,
    hp, maxHp: hp, armor, def, aim, mob, will, sight, weapon: w, ammo: ammoTot, maxAmmo: ammoTot,
    ap: 0, perks, charges, cd: {}, st: {}, alive: true, x: 0, y: 0, rx: 0, ry: 0, face: -1, kills: 0, dmgTaken: 0, psiward,
  };
}
function enemyUnit(kind, ctx) {
  const d = ENEMIES[kind]; const df = DIFFS[ctx.diff] || DIFFS.normal; const fl = ctx.fl || 1;
  const hpScale = d.structure ? 0 : Math.floor((fl - 1) / 3) * (d.big ? 3 : 1);
  const mods = ctx.mods || [];
  const hp = Math.max(2, d.hp + hpScale + (d.structure ? 0 : df.hp));
  const e = {
    id: uid(), team: 'e', kind, name: d.name, short: d.name, hp, maxHp: hp, armor: d.armor + (fl >= 7 && d.armor > 0 ? 1 : 0) + (mods.includes('carapace') && !d.structure ? 1 : 0), def: d.def,
    aim: d.aim + df.aim + Math.floor((fl - 1) * 1.2) + (mods.includes('veteran') && !d.structure ? 5 : 0), mob: d.mob, sight: d.structure ? d.sight : Math.max(6, d.sight - (B && B.night ? 5 : 0)), will: 50,
    weapon: d.weapon ? { ...d.weapon, dmg: [d.weapon.dmg[0] + Math.floor((fl - 1) / 4), d.weapon.dmg[1] + Math.floor((fl - 1) / 4)] } : null,
    ammo: d.weapon && d.weapon.ammo ? d.weapon.ammo : 99, maxAmmo: d.weapon && d.weapon.ammo ? d.weapon.ammo : 99,
    flying: !!d.flying, mech: !!d.mech, big: !!d.big, structure: !!d.structure,
    ap: 0, perks: null, charges: {}, cd: {}, st: {}, alive: true, active: !!d.structure, x: 0, y: 0, rx: 0, ry: 0, face: 1,
  };
  const bm = ctx.bmods || [];
  if (!d.structure) {
    if (bm.includes('tough')) { e.hp *= 2; e.maxHp = e.hp; } if (bm.includes('glass')) { e.hp = Math.ceil(e.hp / 2); e.maxHp = e.hp; }
    if (bm.includes('swift')) e.mob += 2; if (bm.includes('fog')) e.sight = Math.max(5, e.sight - 4);
    if (B && B.weather && WEATHER[B.weather]) e.sight = Math.max(5, e.sight + WEATHER[B.weather].sight);
    if (bm.includes('lowammo') && e.maxAmmo < 99) { e.maxAmmo = Math.max(1, Math.ceil(e.maxAmmo / 2)); e.ammo = e.maxAmmo; }
    const ch = bm.includes('elites') ? 1 : (ctx.eliteChance ?? clamp((fl - 2) * 0.04, 0, 0.3));
    if (ch > 0 && rnd() < ch) makeElite(e, pick(Object.keys(ELITE)));
  }
  return e;
}
function podKinds(fl, n) {
  const w = {
    thrall: fl <= 4 ? 4 : 2, shardling: fl <= 5 ? 2.5 : 1.5, gnat: 3, lurker: fl >= 2 ? 3 : 1, burster: fl >= 2 ? 1.5 : 0,
    weaver: fl >= 3 ? 1.5 : 0, warden: fl >= 3 ? 2 + (fl >= 6 ? 1 : 0) : 0, watcher: fl >= 4 ? 1.2 : 0, shrike: fl >= 4 ? 2 : 0,
    wraith: fl >= 5 ? 1.5 : 0, cantor: fl >= 5 ? 1.5 : 0, siren: fl >= 6 ? 1.2 : 0, ravager: fl >= 6 ? 1.5 : 0,
    colossus: fl >= 7 ? 0.7 : 0, matron: fl >= 7 ? 0.7 : 0,
  };
  const solo = ['cantor', 'colossus', 'siren', 'matron', 'watcher'];
  const out = [];
  for (let i = 0; i < n; i++) {
    let k = wpick(w);
    if (solo.includes(k) && out.includes(k)) k = fl >= 2 ? 'lurker' : 'thrall';
    out.push(k);
  }
  if ((out.includes('colossus') || out.includes('matron')) && out.length > 2) out.length = 2;
  if (out.includes('shardling') && out.length < 4) out.push('shardling');
  return out;
}
function placeNear(x, y, rad = 3) {
  for (let r = 0; r <= rad; r++) {
    const c = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (cheb(0, 0, dx, dy) === r && freeTile(x + dx, y + dy)) c.push([x + dx, y + dy]);
    if (c.length) return pick(c);
  }
  return null;
}

// ----- Battle setup -----
function startBattle(mission, roster, ctx) { return ctx.seed ? withSeed(ctx.seed, () => startBattleInner(mission, roster, ctx)) : startBattleInner(mission, roster, ctx); }
function startBattleInner(mission, roster, ctx) {
  const df = DIFFS[ctx.diff] || DIFFS.normal;
  const mods = ctx.mods || [];
  const nPods = mission.pods + df.pods + (mods.includes('swarms') ? 1 : 0);
  const map = mission.custom ? buildCustomMap(mission.custom) : (mission.plan && Places.build(mission, nPods)) || genMap({ size: mission.size, biome: mission.biome, type: mission.type, pods: nPods });
  B = {
    W: map.W, H: map.H, tiles: map.tiles, units: [], pods: [], mission, ctx, round: 0, turn: 'p', sel: null,
    los: new Uint8Array(map.W * map.H), vis: new Uint8Array(map.W * map.H), seen: new Uint8Array(map.W * map.H), visU: new Set(),
    ver: 1, losVer: 1, busy: false, over: false, logs: [], corpses: {}, mortars: [], res: 0, resMax: mission.type === 'final' ? 5 : df.res,
    drop: null, contact: false, cache: null, evac: map.evac, relay: null, vip: null, heart: null, kills: 0, lastKnown: null,
    timer: mission.type === 'sabotage' ? 12 + df.timer : 0, spawn: map.spawn, booms: [], met: new Set(), spotted: new Set(), announced: new Set(),
    night: !!mission.night, hold: mission.type === 'defense' ? 8 : 0, waves: mission.type === 'defense' ? 4 : 0, truck: null, core: null,
  };
  if (mods.includes('rapid')) B.resMax = Math.max(3, B.resMax - 2);
  B.weather = pickWeather(mission); B.mapSpec = { size: mission.size, biome: mission.biome, type: mission.type, pods: nPods }; if (mission.remote) B.remoteId = mission.remoteId;
  B.rs = ctx.seed ? (ctx.seed ^ 0x5bd1e995) >>> 0 : (Math.random() * 4294967296) >>> 0; B.eliteKills = 0; B.herald = null;
  rebuildLos();
  // squad
  const st = map.spawnTiles.slice();
  for (const s of roster) { const u = soldierUnit(s, ctx); const p = st.shift() || placeNear(map.spawn.x, map.spawn.y, 6); u.x = p[0]; u.y = p[1]; u.rx = u.x; u.ry = u.y; B.units.push(u); }
  // pods
  const fl = ctx.fl || 1;
  for (let pi = 0; pi < map.podSpots.length; pi++) {
    const spot = map.podSpots[pi]; const custom = map.customPods && map.customPods[pi];
    const n = 2 + (rnd() < 0.12 * fl ? 1 : 0) + (fl >= 8 && rnd() < 0.3 ? 1 : 0);
    const kinds = custom ? custom.k.filter(k => ENEMIES[k] && !ENEMIES[k].structure).slice(0, 6) : podKinds(fl, Math.min(n, 4));
    const pod = { id: uid(), ids: [], active: false, goal: null, alert: null };
    for (const k of kinds) { const p = placeNear(spot[0], spot[1], 3); if (!p) continue; const e = enemyUnit(k, ctx); e.x = p[0]; e.y = p[1]; e.rx = e.x; e.ry = e.y; B.units.push(e); pod.ids.push(e.id); }
    if (pod.ids.length) B.pods.push(pod);
  }
  if (B.units.some(u => u.team === 'p' && u.perks && u.perks.has('signal_boost'))) for (const u of B.units) if (u.kind === 'soldier') u.sight += 2;
  // objectives
  const ob = map.objective;
  if (mission.type === 'recover') B.cache = { x: ob.x, y: ob.y, taken: false, carrier: null };
  if (mission.type === 'sabotage') { const r = enemyUnit('relay', ctx); r.x = ob.x; r.y = ob.y; r.rx = r.x; r.ry = r.y; B.units.push(r); B.relay = r; }
  if (mission.type === 'rescue') {
    const vh = 6 + Math.floor(fl / 3) * 2;
    const v = { id: uid(), team: 'p', kind: 'vip', name: mission.vipName || 'Contact', short: 'Contact', hp: vh, maxHp: vh, armor: 0, def: 0, aim: 55, mob: 6, will: 40, sight: 12,
      weapon: { fam: 'rifle', name: 'Sidearm', dmg: [2, 3], crit: 0, critDmg: 1, range: 'mid', snd: 'rifle' }, ammo: 3, maxAmmo: 3,
      ap: 0, perks: new Set(), charges: {}, cd: {}, st: {}, alive: true, captive: true, x: ob.x, y: ob.y, rx: ob.x, ry: ob.y, face: 1, skin: pick(SKINS) };
    B.units.push(v); B.vip = v;
    // a guard pod near the contact
    const pod = { id: uid(), ids: [], active: false };
    for (const k of podKinds(fl, 2)) { const p = placeNear(ob.x, ob.y, 4); if (!p) continue; const e = enemyUnit(k, ctx); e.x = p[0]; e.y = p[1]; e.rx = e.x; e.ry = e.y; B.units.push(e); pod.ids.push(e.id); }
    if (pod.ids.length) B.pods.push(pod);
  }
  if (mission.type === 'escort') {
    const p = st.shift() || placeNear(map.spawn.x, map.spawn.y, 6);
    const t = { id: uid(), team: 'p', kind: 'truck', name: 'Supply truck', short: 'Truck', hp: 14, maxHp: 14, armor: 1, def: 0, aim: 0, mob: 6, will: 100, sight: B.night ? 7 : 10,
      weapon: null, ammo: 0, maxAmmo: 0, ap: 0, perks: new Set(), charges: {}, cd: {}, st: {}, alive: true, wheeled: true, big: true, x: p[0], y: p[1], rx: p[0], ry: p[1], face: -1 };
    B.units.push(t); B.truck = t;
  }
  if (mission.type === 'defense' && map.core) {
    const c = { id: uid(), team: 'p', kind: 'core', name: 'Reactor core', short: 'Reactor', hp: 24, maxHp: 24, armor: 2, def: 0, aim: 0, mob: 0, will: 100, sight: 7,
      weapon: null, ammo: 0, maxAmmo: 0, ap: 0, perks: new Set(), charges: {}, cd: {}, st: {}, alive: true, structure: true, x: map.core.x, y: map.core.y, rx: map.core.x, ry: map.core.y, face: 1 };
    B.units.push(c); B.core = c;
    // the assault is already under way: two groups are awake and closing in
    B.pods.slice(0, 2).forEach(pd => { pd.active = true; pd.ids.forEach(id => { const e = byId(id); if (e) e.active = true; }); });
    B.contact = true;
  }
  if (mission.type === 'hunt') {
    const ob = map.objective || { x: B.W - 6, y: B.H - 6 };
    const h = enemyUnit(mission.heraldKind || heraldKindFor(fl), { ...ctx, eliteChance: 0, bmods: (ctx.bmods || []).filter(k => k !== 'elites') });
    makeHerald(h, mission.herald || 'Herald ' + pick(HERALD_TITLES), fl);
    const p0 = placeNear(ob.x, ob.y, 3) || [ob.x, ob.y]; h.x = p0[0]; h.y = p0[1]; h.rx = h.x; h.ry = h.y; B.units.push(h); B.herald = h;
    const pod = { id: uid(), ids: [h.id], active: false };
    for (const k of podKinds(fl, 2)) { const p = placeNear(h.x, h.y, 3); if (!p) continue; const e = enemyUnit(k, ctx); e.x = p[0]; e.y = p[1]; e.rx = e.x; e.ry = e.y; B.units.push(e); pod.ids.push(e.id); }
    B.pods.push(pod);
  }
  if (mission.type === 'final' && map.heart) {
    const h = enemyUnit('heart', ctx); h.x = map.heart.x; h.y = map.heart.y; h.rx = h.x; h.ry = h.y; B.units.push(h); B.heart = h;
    const pod = { id: uid(), ids: [], active: false };
    for (const k of ['colossus', 'cantor', 'warden']) { const p = placeNear(h.x, h.y, 4); if (!p) continue; const e = enemyUnit(k, ctx); e.x = p[0]; e.y = p[1]; e.rx = e.x; e.ry = e.y; B.units.push(e); pod.ids.push(e.id); }
    B.pods.push(pod);
  }
  // pass and play: the whole Choir force is awake and under the second player's command
  if (mission.pvp) { B.pvp = true; B.side = 'p'; B.contact = true; for (const pd of B.pods) pd.active = true; for (const e of B.units) if (e.team === 'e') e.active = true; }
  computeVis();
  // no dormant pod should be in sight on turn one: move it somewhere hidden
  for (const pod of B.pods) {
    if (pod.active) continue;
    const mem = pod.ids.map(byId).filter(Boolean);
    if (!mem.some(e => B.visU.has(e.id))) continue;
    for (let k = 0; k < 300; k++) {
      const x = ri(1, B.W - 2), y = ri(1, B.H - 2);
      if (!freeTile(x, y) || B.vis[I(x, y)] || dist(x, y, B.spawn.x, B.spawn.y) < 15) continue;
      let ok = true; const orig = mem.map(e => [e.x, e.y]);
      for (const e of mem) { const p = placeNear(x, y, 2); if (!p || B.vis[I(p[0], p[1])]) { ok = false; break; } e.x = p[0]; e.y = p[1]; }
      if (!ok) { mem.forEach((e, i) => { e.x = orig[i][0]; e.y = orig[i][1]; }); continue; }
      mem.forEach(e => { e.rx = e.x; e.ry = e.y; });
      break;
    }
  }
  computeVis();
}

// ----- Objectives -----
function objectiveLines() {
  const m = B.mission; const L = [];
  const left = enemies().filter(e => !e.structure).length;
  switch (m.type) {
    case 'purge': L.push({ t: 'Eliminate all Choir forces', done: false }); break;
    case 'recover': L.push({ t: 'Recover the data cache', done: !!(B.cache && B.cache.taken) || B.cacheEvac }); L.push({ t: 'Evacuate the carrier or clear the area', done: false }); break;
    case 'sabotage': L.push({ t: 'Destroy the resonance relay', done: !!B.relayDead }); L.push({ t: B.relayDead ? 'Evacuate or clear the area' : 'Evac opens once the relay falls', done: false }); break;
    case 'rescue': L.push({ t: 'Reach the captive contact', done: !!(B.vip && !B.vip.captive) }); L.push({ t: 'Evacuate the contact (or clear the area)', done: !!B.vipEvac }); break;
    case 'escort': L.push({ t: 'Get the supply truck to the evac zone', done: !!B.truckEvac }); break;
    case 'defense': L.push({ t: `Protect the reactor (${B.core ? Math.max(0, B.core.hp) : 0}/${B.core ? B.core.maxHp : 0})`, done: false }); L.push({ t: `Hold ${Math.max(0, B.hold - B.round + 1)} more round${B.hold - B.round === 0 ? '' : 's'} · ${B.waves} wave${B.waves === 1 ? '' : 's'} to come`, done: false }); break;
    case 'final': L.push({ t: 'Destroy the Spire Heart', done: !!(B.heart && !B.heart.alive) }); break;
    case 'hunt': L.push({ t: `Kill ${B.herald ? B.herald.name : 'the Herald'}`, done: !!(B.herald && !B.herald.alive) }); L.push({ t: 'Or withdraw at the evac zone (the hunt fails)', done: false, dim: true }); break;
  }
  if (B.contact && m.type !== 'final') L.push({ t: `${left} hostile${left === 1 ? '' : 's'} known or remaining`, done: false, dim: true });
  if (B.civ) { const run = B.units.filter(u => u.team === 'n' && u.alive && !u.gone).length; L.push({ t: `Civilians: ${B.civSaved || 0} safe, ${run} running`, done: false, dim: true }); }

  return L;
}
function checkMission() {
  if (B.over) return;
  const m = B.mission;
  const sol = B.units.filter(u => u.kind === 'soldier');
  const onMap = sol.filter(u => u.alive && !u.gone), out = sol.filter(u => u.alive && u.gone);
  const left = enemies().filter(e => !e.structure).length;
  if (onMap.length === 0 && out.length === 0) return endBattle(false, 'The squad has been wiped out.');
  let win = false;
  if (m.type === 'purge' && left === 0) win = true;
  if (m.type === 'recover' && ((B.cacheEvac) || (B.cache && B.cache.taken && left === 0))) win = true;
  if (m.type === 'sabotage' && B.relayDead && (left === 0 || onMap.length === 0)) win = true;
  if (m.type === 'rescue') {
    if (B.vip && !B.vip.alive) return endBattle(false, 'The contact was killed.');
    if (B.vipEvac && (left === 0 || onMap.length === 0)) win = true;
    if (B.vip && B.vip.alive && !B.vip.captive && left === 0) win = true;
  }
  if (m.type === 'escort') { if (B.truck && !B.truck.alive) return endBattle(false, 'The supply truck was destroyed.'); if (B.truckEvac) win = true; }
  if (m.type === 'defense') { if (B.core && !B.core.alive) return endBattle(false, 'The reactor was destroyed.'); if (left === 0 && B.waves <= 0) win = true; }
  if (m.type === 'final' && B.heart && !B.heart.alive) win = true;
  if (m.type === 'hunt' && B.herald && !B.herald.alive) win = true;
  if (win) return endBattle(true, { final: 'The Spire falls silent.', hunt: 'The Herald is dead and its choir scatters.', escort: 'The convoy got through.', defense: 'The assault breaks. Ironroot holds.' }[m.type] || 'Objective complete.');
  if (onMap.length === 0 && out.length > 0) return endBattle(false, 'The squad withdrew before the objective was complete.');
}
async function endBattle(win, reason, o = {}) {
  if (B.over) return; B.over = true; B.result = { win, reason, abort: !!o.abort };
  if (!B.mission.training) clearBattleSave(); // training is never saved, so it leaves any saved battle alone
  UI.cancel();
  SFX.play(win ? 'win' : 'lose'); if (win) { const sp = players().find(q => q.kind === 'soldier'); if (sp) setTimeout(() => Voice.say('win', sp, true), 700); }
  UI.banner(win ? 'MISSION COMPLETE' : 'MISSION FAILED', reason, win ? 'good' : 'bad', 2600);
  await wait(2600);
  const res = {
    win, reason, abort: !!o.abort, mission: B.mission, rounds: B.round, kills: B.kills, corpses: win ? { ...B.corpses } : {}, eliteKills: B.eliteKills || 0,
    soldiers: B.units.filter(u => u.kind === 'soldier').map(u => ({ sid: u.sid, name: u.name, cls: u.cls, rank: u.rank, alive: u.alive, dmg: u.dmgTaken || 0, kills: u.kills || 0, longKill: !!u.longKill, heals: u.healsGiven || 0, lowHp: !!u.lowHp, longKills: u.longKills || 0, closeKills: u.closeKills || 0, shaken: !!u.wasShaken })),
    night: !!B.night,
    vipSaved: !!(B.vip && B.vip.alive && !B.vip.captive && win), civSaved: B.civSaved || 0,
  };
  Game.onBattleEnd(res);
}

// ----- Weather and battle events -----
function pickWeather(m) {
  if (m.weather) return m.weather; if (m.training || m.type === 'defense' || m.type === 'final') return 'clear';
  const opts = BIOME_WEATHER[m.biome] || []; return opts.length && rnd() < 0.3 ? pick(opts) : 'clear';
}
function setWeather(w) {
  const d = (WEATHER[w].sight || 0) - (WEATHER[B.weather || 'clear'].sight || 0); B.weather = w;
  if (d) for (const u of B.units) if (u.alive && !u.structure) u.sight = Math.max(5, u.sight + d);
  computeVis(); if (typeof Ambience !== 'undefined') Ambience.start(B.mission.biome, B.night, w);
}
function newCivilian(x, y) {
  return { id: uid(), team: 'n', kind: 'civ', name: randName(), short: 'Civilian', hp: 3, maxHp: 3, armor: 0, def: 0, aim: 0, mob: 5, will: 30, sight: 8,
    weapon: null, ammo: 0, maxAmmo: 0, ap: 0, perks: null, charges: {}, cd: {}, st: {}, alive: true, x, y, rx: x, ry: y, face: 1, skin: pick(SKINS) };
}
// once per battle, between rounds 3 and 8, something may change
async function battleEvent() {
  if (window.__noEvents || B.eventDone || B.mission.training || B.pvp || B.mission.daily || B.mission.custom || ['final', 'defense'].includes(B.mission.type) || B.round < 3 || B.round > 8) return;
  if (rnd() > 0.11) return; // about half of battles that reach round 8 (it was 0.3: nearly 9 in 10)
  const sq = players().filter(p => p.kind === 'soldier'); if (!sq.length) return;
  const c = centroidOf(sq); const opts = [];
  const wx = (BIOME_WEATHER[B.mission.biome] || [])[0];
  if (wx) opts.push('weather'); if (B.contact && !B.drop) opts.push('drop'); opts.push('supply', 'civilians');
  if (B.tiles.filter(t => t.inside).length >= 16 && !B.night) opts.push('power');
  const ev = pick(opts); B.eventDone = true; B.eventKind = ev;
  const spotNear = (lo, hi, visible) => { for (let k = 0; k < 300; k++) { const x = ri(1, B.W - 2), y = ri(1, B.H - 2); const d = dist(x, y, c.x, c.y); if (d < lo || d > hi || !freeTile(x, y) || (visible && !B.vis[I(x, y)])) continue; return { x, y }; } return null; };
  if (ev === 'weather') {
    if (B.weather === 'clear') { setWeather(wx); UI.banner('THE WEATHER TURNS', `${WEATHER[wx].name}: ${WEATHER[wx].desc}`, 'bad', 2000); bLog(`${WEATHER[wx].name} rolls in. ${WEATHER[wx].desc}`, 'bad'); }
    else { setWeather('clear'); UI.banner('THE WEATHER CLEARS', 'Sight returns to normal', 'good', 1800); bLog('The weather clears.', 'good'); }
  } else if (ev === 'drop') {
    const d = planDrop(); if (!d) return; B.drop = d; UI.banner('DROP SHIP INBOUND', 'Choir reinforcements land at the marked site next turn', 'choir', 2000); bLog('A Choir drop ship is inbound.', 'bad'); R.focus(d.x, d.y);
  } else if (ev === 'supply') {
    const s = spotNear(3, 8, true) || spotNear(3, 10, false); if (!s) return; B.supply = s;
    UI.banner('SUPPLY DROP', 'Move a soldier next to the crate for grenades and medkits', 'good', 2000); bLog('The coalition drops a supply crate nearby.', 'good'); R.focus(s.x, s.y); R.ring(s.x, s.y, '#4fb3ff', 1.2);
  } else if (ev === 'power') {
    B.powerCut = true; computeVis(); R.fogDirty = true; UI.banner('POWER CUT', 'Indoor areas go dark: anyone inside sees 4 tiles less', 'bad', 2000); bLog('The power fails. Buildings go dark.', 'bad');
  } else if (ev === 'civilians') {
    const s = spotNear(8, 14, false); if (!s) return; const n = ri(2, 3); let made = 0;
    for (let i = 0; i < n; i++) { const p = placeNear(s.x, s.y, 2); if (!p) continue; B.units.push(newCivilian(p[0], p[1])); made++; }
    if (!made) return; B.civ = (B.civ || 0) + made; computeVis();
    UI.banner('CIVILIANS IN THE OPEN', `${made} survivors are running for your lines: keep them alive`, 'good', 2200); bLog(`${made} civilians break cover and run for the squad's lines.`, 'good'); R.focus(s.x, s.y);
  }
  await wait(900);
}
function civSafe(c) { c.gone = true; B.civSaved = (B.civSaved || 0) + 1; floatText(c, 'SAFE', '#5fd38a'); bLog(`${c.name} reaches safety.`, 'good'); }
// civilians run for the squad's starting corner, keeping out of Choir sight where they can
async function civTurn() {
  for (const c of B.units.filter(u => u.team === 'n' && u.alive && !u.gone)) {
    if (dist(c.x, c.y, B.spawn.x, B.spawn.y) <= 2.5) { civSafe(c); continue; }
    const R0 = reach(c, c.mob); let best = -1, bs = 1e9;
    for (let i = 0; i < R0.cost.length; i++) {
      if (R0.cost[i] > c.mob + 1e-6) continue; const x = i % B.W, y = (i / B.W) | 0; if (!canStandR(R0, x, y)) continue;
      let s = dist(x, y, B.spawn.x, B.spawn.y); for (const e of enemies()) if (e.active && dist(e.x, e.y, x, y) <= e.sight && losTiles(e.x, e.y, x, y)) s += 1.5;
      if (s < bs) { bs = s; best = i; }
    }
    if (best >= 0 && best !== I(c.x, c.y)) await moveUnit(c, buildPath(R0, best), { noReact: true });
    if (c.alive && dist(c.x, c.y, B.spawn.x, B.spawn.y) <= 2.5) civSafe(c);
  }
}
function collectSupply() {
  if (!B.supply) return; const s = players().find(p => p.kind === 'soldier' && cheb(p.x, p.y, B.supply.x, B.supply.y) <= 1); if (!s) return;
  s.charges['g:frag'] = (s.charges['g:frag'] || 0) + 1; s.charges.medkit = (s.charges.medkit || 0) + 1;
  floatText(s, 'SUPPLIES +1 FRAG +1 MEDKIT', '#4fb3ff'); SFX.play('heal'); bLog(`${s.name} takes the supply crate.`, 'good'); B.supply = null;
}

// ----- Turns -----
async function startPlayerTurn() {
  if (B.over) return;
  B.turn = 'p'; B.round++;
  for (const e of B.units) if (e.team === 'e') e.st.suppressed = 0;
  for (const u of B.units) {
    if (u.team !== 'p' || !u.alive || u.gone) continue;
    u.st.overwatch = 0; u.st.hunker = false; u.moved = false; u.momentumUsed = false; u.st.breach = false;
    for (const k in u.cd) u.cd[k] = Math.max(0, u.cd[k] - 1);
    if (u.st.burn > 0) { u.st.burn--; applyDamage(u, 2, null, { ignoreArmor: true }); }
    if (u.st.poison > 0) { u.st.poison--; applyDamage(u, 1, null, { ignoreArmor: true }); }
    if (!u.alive) continue;
    if (u.captive || u.kind === 'core') { u.ap = 0; continue; }
    if (u.st.stunned > 0) { u.st.stunned--; u.ap = 0; floatText(u, 'STUNNED', '#7fd6ff'); }
    else u.ap = 2;
  }
  await flushBooms();
  checkMission(); if (B.over) return;
  if (B.timer && B.round > B.timer && !B.relayDead) { bLog('The relay completes its broadcast.', 'bad'); return endBattle(false, 'The relay finished its broadcast. The squad extracts.'); }
  if (B.hold && B.round > B.hold) { bLog('The assault breaks.', 'good'); return endBattle(true, 'The assault breaks. Ironroot holds.'); }
  await civTurn(); if (B.over) return;
  await battleEvent(); if (B.over) return;
  SFX.play('turn');
  const tl = B.timer && !B.relayDead ? ` · ${B.timer - B.round + 1} turns left` : B.hold ? ` · hold ${B.hold - B.round + 1} more` : '';
  UI.banner('YOUR TURN', `Round ${B.round}${tl}`, 'p', 1100);
  const first = players().find(u => u.ap > 0);
  if (first) { UI.select(first, B.round === 1); if (B.round === 1 && typeof L3 !== 'undefined') L3.openView(); }
  UI.refresh();
  saveBattle();
}
async function endPlayerTurn() {
  if (B.busy || B.over || B.turn !== 'p') return;
  B.busy = true; UI.cancel(); Tut.ev('end');
  for (const u of B.units) if (u.team === 'p' && u.alive) {
    if (u.st.shaken > 0) u.st.shaken--;
    if (u.st.dazed > 0) u.st.dazed--;
    if (u.st.snared > 0) u.st.snared--;
    u.ap = 0; u.st.breach = false;
  }
  UI.refresh();
  if (B.mission.remote) { B.busy = false; await Remote.handOff('e'); return; }
  try { if (B.pvp) await choirPlayerTurn(); else await enemyTurn(); } catch (e) { console.error(e); }
  if (!B) return; // the battle ended during the Choir's turn
  B.busy = false;
  if (!B.over) await startPlayerTurn();
  UI.refresh();
}
async function enemyTurn() {
  B.turn = 'e'; SFX.play('eturn'); UI.banner('CHOIR ACTIVITY', '', 'choir', 900); UI.refresh();
  await wait(500);
  for (const p of B.units) if (p.team === 'p') p.cfUsed = false;
  for (const e of B.units) {
    if (e.team !== 'e' || !e.alive) continue;
    e.st.overwatch = 0; e.st.hunker = false; e.moved = false;
    for (const k in e.cd) e.cd[k] = Math.max(0, e.cd[k] - 1);
    if (e.st.burn > 0) { e.st.burn--; applyDamage(e, 2, null, { ignoreArmor: true }); }
    if (e.alive && e.st.poison > 0) { e.st.poison--; applyDamage(e, 1, null, { ignoreArmor: true }); }
    if (e.alive && hasTrait(e, 'regen') && e.hp < e.maxHp) { const rh = Math.min(2, e.maxHp - e.hp); e.hp += rh; if (B.visU.has(e.id)) floatText(e, `+${rh} HP`, '#c88cff'); }
  }
  await flushBooms();
  checkMission(); if (B.over) return;
  // primed Bursters detonate
  for (const e of B.units.filter(x => x.alive && x.kind === 'burster' && x.st.primed)) {
    if (B.vis[I(e.x, e.y)] || B.visU.has(e.id)) { R.focus(e.x, e.y); await wait(300); }
    bLog('A Burster detonates!', 'bad'); e.detonated = true; e.noCorpse = true; kill(e, null);
    await explode(e.x, e.y, 1.6, [4, 6], e, { obj: 6, color: '#9dff6a', exclude: e });
    checkMission(); if (B.over) return;
  }
  // mortars land
  if (B.mortars.length) {
    const ms = B.mortars; B.mortars = [];
    for (const m of ms) { if (!Undertow.live(m)) continue; R.focus(m.x, m.y); await wait(250); await explode(m.x, m.y, 1.5, m.erupt ? [4, 6] : [3, 5], byId(m.by), { obj: m.erupt ? 8 : 4, exclude: m.erupt ? byId(m.by) : null, color: '#ff4d6d' }); Undertow.land(m); checkMission(); if (B.over) return; }
  }
  // reinforcements
  if (B.drop) { await dropReinforcements(); }
  if (B.mission.type === 'defense' && B.waves > 0 && B.round % 2 === 0) await defenseWave();
  // active enemies act
  const act = B.units.filter(e => e.team === 'e' && e.alive && e.active);
  act.sort((a, b) => (a.kind === 'cantor') - (b.kind === 'cantor'));
  for (const e of act) {
    if (!e.alive || B.over) continue;
    if (e.skipTurn) { e.skipTurn = false; continue; }
    if (e.st.stunned > 0) { e.st.stunned--; floatText(e, 'STUNNED', '#7fd6ff'); continue; }
    await aiTurn(e);
    await flushBooms();
    computeVis(); checkMission(); if (B.over) return;
    await revealCheck(); if (B.over) return;
  }
  await patrolPods(); if (B.over) return;
  for (const e of B.units) if (e.team === 'e' && e.alive) { if (e.st.dazed > 0) e.st.dazed--; if (e.st.marked > 0) e.st.marked--; if (e.st.snared > 0) e.st.snared--; e.skipTurn = false; }
  // resonance & reinforcements
  if ((B.contact || B.mission.type === 'final') && B.mission.type !== 'defense') {
    B.res += 1 + (B.relay && B.relay.alive ? 1 : 0);
    if (B.res >= B.resMax - 1 && !B.drop) { B.drop = planDrop(); bLog('Choir resonance peaks — reinforcements inbound.', 'bad'); UI.banner('REINFORCEMENTS INBOUND', 'They arrive next Choir turn at the marked site', 'choir', 1500); await wait(900); }
  }
  checkMission();
}
function planDrop() {
  const ps = players(); const c = ps.length ? { x: ps.reduce((s, u) => s + u.x, 0) / ps.length, y: ps.reduce((s, u) => s + u.y, 0) / ps.length } : B.spawn;
  for (let k = 0; k < 200; k++) {
    const x = ri(1, B.W - 2), y = ri(1, B.H - 2); const d = dist(x, y, c.x, c.y);
    if (d < 10 || d > 20 || !freeTile(x, y)) continue;
    return { x, y };
  }
  return { x: 2, y: 2 };
}
async function defenseWave() {
  const c = B.core || B.spawn; let spot = null;
  for (let k = 0; k < 300 && !spot; k++) {
    const edge = ri(0, 1); const x = edge ? ri(1, B.W - 2) : ri(1, 3), y = edge ? ri(1, 3) : ri(1, B.H - 2);
    if (freeTile(x, y) && dist(x, y, c.x, c.y) >= 14) spot = { x, y };
  }
  if (!spot) return;
  B.waves--;
  const pod = { id: uid(), ids: [], active: true };
  for (const k of podKinds((B.ctx.fl || 1) + 1, 3)) { const p = placeNear(spot.x, spot.y, 3); if (!p) continue; const e = enemyUnit(k, B.ctx); e.x = p[0]; e.y = p[1]; e.rx = e.x; e.ry = e.y; e.active = true; e.skipTurn = true; B.units.push(e); pod.ids.push(e.id); }
  B.pods.push(pod);
  R.boom(spot.x, spot.y, 2, '#b45cff'); SFX.play('pulse');
  UI.banner('ASSAULT WAVE', `${pod.ids.length} Choir units breach the tunnels · ${B.waves} wave${B.waves === 1 ? '' : 's'} left`, 'choir', 1500);
  computeVis(); await wait(900);
}
async function dropReinforcements() {
  const z = B.drop; B.drop = null; B.res = 0;
  const kinds = podKinds((B.ctx.fl || 1) + 1, B.mission.type === 'final' ? 3 : ri(2, 3));
  const pod = { id: uid(), ids: [], active: true };
  for (const k of kinds) { const p = placeNear(z.x, z.y, 3); if (!p) continue; const e = enemyUnit(k, B.ctx); e.x = p[0]; e.y = p[1]; e.rx = e.x; e.ry = e.y; e.active = true; e.skipTurn = true; B.units.push(e); pod.ids.push(e.id); }
  B.pods.push(pod);
  R.boom(z.x, z.y, 2, '#b45cff'); SFX.play('pulse'); R.focus(z.x, z.y);
  UI.banner('REINFORCEMENTS', `${pod.ids.length} Choir units arrive`, 'choir', 1300);
  computeVis(); await wait(1000);
}

// ----- Action definitions -----
function medCharges(u) { return (u.charges.medkit || 0) + (u.charges.nanomed || 0); }
function fireTargets(u, opts = {}) {
  const out = [];
  for (const e of B.units) {
    if (e.team === u.team || !e.alive || e.gone || e.captive) continue;
    if (u.team === 'p' && !B.visU.has(e.id)) continue;
    if (opts.range && dist(u.x, u.y, e.x, e.y) > opts.range) continue;
    if (canSee(u, e)) out.push(e);
    else if (!opts.direct && u.perks && u.perks.has('spotter_link')) out.push(e);
  }
  out.sort((a, b) => hitInfo(u, b, { spotter: !canSee(u, b) }).hit - hitInfo(u, a, { spotter: !canSee(u, a) }).hit);
  return out;
}
function shotOpts(u, t) { return { spotter: !canSee(u, t) }; }
const staticBlocked = u => u.weapon && u.weapon.static && u.moved && !u.perks.has('quickscope');

const ACT = {
  fire: { name: 'Fire', type: 'enemy', ap: 1, ends: true, sub: 'Shoot',
    check(u) { if (u.ammo <= 0) return 'Out of ammo: reload first'; if (staticBlocked(u)) return 'Long rifles cannot fire after moving'; if (!fireTargets(u).length) return 'No enemies in sight'; },
    targets(u) { return fireTargets(u); }, preview(u, t) { return hitInfo(u, t, shotOpts(u, t)); },
    async exec(u, t) { await shoot(u, t, shotOpts(u, t)); u.st.breach = false; } },
  overwatch: { name: 'Overwatch', type: 'self', ap: 1, ends: true, sub: 'Reaction fire',
    check(u) { if (u.ammo <= 0) return 'Out of ammo'; },
    async exec(u) { u.st.overwatch = u.perks.has('sentinel') ? 2 : 1; floatText(u, 'OVERWATCH', '#4fb3ff'); SFX.play('ow'); bLog(`${u.name} is on overwatch.`); } },
  hunker: { name: 'Hunker Down', type: 'self', ap: 1, ends: true, sub: '+30 defense',
    check(u) { if (!hasAnyCover(u.x, u.y)) return 'Needs cover'; },
    async exec(u) { u.st.hunker = true; floatText(u, 'HUNKERED', '#9fb6c9'); } },
  reload: { name: 'Reload', type: 'self', ap: 1, sub: '1 action',
    check(u) { if (u.ammo >= u.maxAmmo) return 'Magazine is full'; },
    async exec(u) { u.ammo = u.maxAmmo; floatText(u, 'RELOADED', '#c9d3d6'); SFX.play('reload'); } },
  medkit: { name: 'Medkit', type: 'ally', ap: 1, sub: '1 action',
    check(u) { if (!medCharges(u)) return 'No medkit charges left'; if (!this.targets(u).length) return 'No wounded ally in reach'; },
    targets(u) { const r = u.perks.has('aid_protocol') ? 6 : 1.5; return players().filter(p => dist(p.x, p.y, u.x, u.y) <= r && (p.hp < p.maxHp || p.st.burn || p.st.poison || p.st.shaken || p.st.stunned || p.st.snared) && p.kind !== 'turret'); },
    preview(u, t) { const nano = u.charges.nanomed > 0; const h = (nano ? 7 : 4) + (u.perks.has('field_medic') ? 2 : 0); return { note: `Heal ${h} HP${nano ? ' and clear burning, Shaken and stun' : ' and put out fire'}` }; },
    async exec(u, t) {
      const nano = u.charges.nanomed > 0; if (nano) u.charges.nanomed--; else u.charges.medkit--;
      const amt = heal(t, (nano ? 7 : 4) + (u.perks.has('field_medic') ? 2 : 0) + (u.ptraits && u.ptraits.includes('caretaker') ? 1 : 0)); u.healsGiven = (u.healsGiven || 0) + amt; t.st.burn = 0; t.st.poison = 0;
      if (typeof Life !== 'undefined') { Life.add('healed', amt); if ((+Life.get().healed || 0) >= 30 && typeof Ach !== 'undefined') Ach.unlock('medic'); }
      if (nano) { t.st.shaken = 0; t.st.stunned = 0; t.st.snared = 0; }
      R.ring(t.x, t.y, '#5fd38a', 1); bLog(`${u.name} patches up ${t.name}.`, 'good');
    } },
  recover: { name: 'Recover cache', type: 'self', ap: 1, sub: 'Pick up',
    avail(u) { return B.cache && !B.cache.taken && !B.cacheEvac && cheb(u.x, u.y, B.cache.x, B.cache.y) <= 1 && u.kind === 'soldier'; },
    async exec(u) { B.cache.taken = true; B.cache.carrier = u.id; u.carry = true; floatText(u, 'CACHE SECURED', '#5fd38a'); SFX.play('heal'); bLog(`${u.name} has the cache.`, 'good'); UI.banner('CACHE SECURED', 'Reach the evac zone or clear the area', 'good'); } },
  evac: { name: 'Evacuate', type: 'self', ap: 1, sub: 'Leave the map',
    avail(u) { return inEvac(u) && u.kind !== 'turret'; },
    async exec(u) {
      u.gone = true; SFX.play('evac'); R.ring(u.x, u.y, '#5fd38a', 1.2); bLog(`${u.name} evacuated.`, 'good');
      if (u.carry) { B.cacheEvac = true; }
      if (u.kind === 'vip') B.vipEvac = true;
      if (u.kind === 'truck') B.truckEvac = true;
      computeVis();
    } },
  breach: { name: 'Breach', type: 'move', ap: 1, cd: 3, sub: 'Dash for 1 action',
    check(u) { if (u.ap < 1) return 'No actions'; if (u.st.snared > 0) return 'Snared: cannot move this turn'; } },
  double_tap: { name: 'Double Tap', type: 'enemy', ap: 1, ends: true, cd: 4, sub: 'Two shots',
    check(u) { if (u.ammo <= 0) return 'Out of ammo'; if (!fireTargets(u).length) return 'No enemies in sight'; },
    targets(u) { return fireTargets(u); }, preview(u, t) { return { ...hitInfo(u, t, shotOpts(u, t)), note: 'Fires two shots' }; },
    async exec(u, t) { await shoot(u, t, shotOpts(u, t)); if (u.ammo > 0) { let tt = t; if (!tt.alive) tt = fireTargets(u)[0]; if (tt) await shoot(u, tt, shotOpts(u, tt)); } u.st.breach = false; } },
  mark_target: { name: 'Mark Target', type: 'enemy', ap: 1, cd: 3, sub: 'Free-ish: +15 aim',
    check(u) { if (!this.targets(u).length) return 'No enemies in sight'; },
    targets(u) { return enemies().filter(e => B.visU.has(e.id) && !e.structure); },
    preview() { return { note: 'Squad gets +15 aim against this target for 2 turns' }; },
    async exec(u, t) { t.st.marked = 2; floatText(t, 'MARKED', '#ff6a3d'); SFX.play('ow'); R.ring(t.x, t.y, '#ff6a3d', 0.8); } },
  deadeye: { name: 'Deadeye', type: 'enemy', ap: 1, ends: true, cd: 3, sub: '−15 aim, +3 dmg',
    check(u) { if (u.ammo <= 0) return 'Out of ammo'; if (staticBlocked(u)) return 'Cannot fire after moving'; if (!fireTargets(u).length) return 'No enemies in sight'; },
    targets(u) { return fireTargets(u); }, preview(u, t) { return hitInfo(u, t, { ...shotOpts(u, t), aimMod: -15, aimLabel: 'Deadeye', dmgBonus: 3 }); },
    async exec(u, t) { await shoot(u, t, { ...shotOpts(u, t), aimMod: -15, aimLabel: 'Deadeye', dmgBonus: 3 }); } },
  barricade: { name: 'Barricade', type: 'tile', ap: 1, charge: 'barricade', sub: 'Deploy cover', radius: 0,
    check(u) { if (!(u.charges.barricade > 0)) return 'No barricades left'; },
    validTile(u, x, y) { return freeTile(x, y) && dist(u.x, u.y, x, y) <= 4.01 && lineClear(u.x, u.y, x, y); },
    async exec(u, p) { const t = tile(p.x, p.y); t.o = u.perks.has('hardened') ? 'barricade2' : 'barricade'; t.hp = OBJ[t.o].hp; rebuildLos(); computeVis(); SFX.play('build'); R.debris(p.x, p.y, '#ffcc4d', 6); bLog(`${u.name} deploys a barricade.`); } },
  scout_drone: { name: 'Deploy Drone', type: 'tile', ap: 1, charge: 'drone', sub: 'Scout drone', radius: 0,
    check(u) { if (!(u.charges.drone > 0)) return 'No drone left'; if (B.units.some(d => d.kind === 'drone' && d.alive && d.owner === u.id)) return 'Your drone is already up'; },
    validTile(u, x, y) { return freeTile(x, y) && cheb(u.x, u.y, x, y) <= 1; },
    async exec(u, p) {
      const hard = u.perks.has('drone_armor'); const own = [...u.perks].filter(k => ['spotter_net', 'drone_shock', 'jammer', 'triangulate', 'guardian_drone'].includes(k));
      const d = { id: uid(), team: 'p', kind: 'drone', name: 'Scout drone', short: 'Drone', hp: hard ? 7 : 4, maxHp: hard ? 7 : 4, armor: hard ? 1 : 0, def: 10, aim: 0, mob: 8, will: 100,
        sight: Math.max(6, (B.night ? 9 : 13) + (B.weather && WEATHER[B.weather] ? WEATHER[B.weather].sight : 0)), weapon: null, ammo: 0, maxAmmo: 0, ap: 0, perks: new Set(), ownerPerks: own, owner: u.id,
        charges: own.includes('drone_shock') ? { shock: 1 } : {}, cd: {}, st: {}, alive: true, flying: true, x: p.x, y: p.y, rx: p.x, ry: p.y, face: u.face };
      B.units.push(d); SFX.play('build'); floatText(d, 'DRONE UP', '#9fe870'); computeVis(); bLog(`${u.name} launches a scout drone.`);
      if (u.perks.has('quick_deploy')) u.ap += 1;
    } },
  uplink_strike: { name: 'Uplink Strike', type: 'tile', ap: 1, ends: true, charge: 'strike', sub: 'Coalition strike', radius: 1.5,
    check(u) { if (!(u.charges.strike > 0)) return 'Already used'; if (!B.units.some(d => d.kind === 'drone' && d.alive && d.owner === u.id)) return 'Needs your drone in the air'; },
    validTile(u, x, y) { const d = B.units.find(d => d.kind === 'drone' && d.alive && d.owner === u.id); return !!d && inb(x, y) && dist(d.x, d.y, x, y) <= d.sight && losTiles(d.x, d.y, x, y); },
    rangeFor() { return 0; },
    async exec(u, p) { SFX.play('mortar'); bLog(`${u.name} calls an uplink strike.`); await wait(450); await explode(p.x, p.y, 1.5, [4, 6], u, { obj: 6, color: '#4fb3ff' }); } },
  shock: { name: 'Shock', type: 'enemy', ap: 1, ends: true, charge: 'shock', sub: 'Stun next to the drone',
    check(u) { if (!(u.charges.shock > 0)) return 'Already used'; if (!this.targets(u).length) return 'No enemy next to the drone'; },
    targets(u) { return enemies().filter(e => !e.structure && cheb(e.x, e.y, u.x, u.y) <= 1 && B.visU.has(e.id)); },
    preview() { return { note: 'Stuns the target: it loses its next turn.' }; },
    async exec(u, t) { await R.zapFx(u, t, '#7fd6ff'); t.st.stunned = 1; floatText(t, 'STUNNED', '#7fd6ff'); SFX.play('stun'); bLog(`The drone shocks ${t.name}.`, 'good'); } },
  sidearm: { name: 'Sidearm', type: 'enemy', ap: 1, sub: 'Pistol · keeps your turn',
    check(u) { if (!this.targets(u).length) return 'No enemies in sight'; },
    targets(u) { return enemies().filter(e => B.visU.has(e.id) && canSee(u, e) && dist(u.x, u.y, e.x, e.y) <= 12.01); },
    preview(u, t) { return withWeapon(u, makeWeapon('pistol', (B.ctx && B.ctx.weaponTier) || 0), () => hitInfo(u, t)); },
    async exec(u, t) { await withWeaponAsync(u, makeWeapon('pistol', (B.ctx && B.ctx.weaponTier) || 0), () => shoot(u, t, { noAmmo: true })); } },
  blade: { name: 'Blade', type: 'enemy', ap: 1, ends: true, sub: 'Strike next to you',
    check(u) { if (!this.targets(u).length) return 'No enemy next to you'; },
    targets(u) { return enemies().filter(e => !e.structure && cheb(e.x, e.y, u.x, u.y) <= 1 && B.visU.has(e.id)); },
    preview(u, t) { return withWeapon(u, makeWeapon('blade', (B.ctx && B.ctx.weaponTier) || 0), () => hitInfo(u, t)); },
    async exec(u, t) { await withWeaponAsync(u, makeWeapon('blade', (B.ctx && B.ctx.weaponTier) || 0), () => shoot(u, t, { noAmmo: true })); } },
  sentry: { name: 'Sentry Turret', type: 'tile', ap: 1, charge: 'sentry', sub: 'Deploy turret', radius: 0,
    check(u) { if (!(u.charges.sentry > 0)) return 'Turret already deployed'; },
    validTile(u, x, y) { return freeTile(x, y) && cheb(u.x, u.y, x, y) <= 1; },
    async exec(u, p) {
      const w = makeWeapon('rifle', B.ctx.weaponTier);
      const t = { id: uid(), team: 'p', kind: 'turret', name: 'Sentry', short: 'Sentry', hp: 5, maxHp: 5, armor: 1, def: 0, aim: 65, mob: 0, will: 100, sight: B.night ? 9 : 13, weapon: w, ammo: 99, maxAmmo: 99,
        ap: 0, perks: new Set(), charges: {}, cd: {}, st: {}, alive: true, x: p.x, y: p.y, rx: p.x, ry: p.y, face: u.face, structure: false };
      B.units.push(t); SFX.play('build'); floatText(t, 'TURRET ONLINE', '#3fd0c0'); computeVis(); bLog(`${u.name} deploys a sentry turret.`);
    } },
  overclock: { name: 'Overclock', type: 'ally', ap: 1, cd: 4, sub: 'Ally +1 action',
    check(u) { if (!this.targets(u).length) return 'No ally in range'; },
    targets(u) { return players().filter(p => p !== u && dist(p.x, p.y, u.x, u.y) <= 8.01 && p.ap < 3); },
    preview() { return { note: 'Target gains an extra action this turn' }; },
    async exec(u, t) { t.ap = Math.min(3, t.ap + 1); floatText(t, '+1 ACTION', '#3fd0c0'); R.ring(t.x, t.y, '#3fd0c0', 0.8); SFX.play('heal'); } },
  arc_pulse: { name: 'Arc Pulse', type: 'enemy', ap: 1, cd: 3, sub: '4 dmg, sure hit',
    check(u) { if (!this.targets(u).length) return 'No enemy within 10 tiles in sight'; },
    targets(u) { return fireTargets(u, { range: 10, direct: true }); },
    preview(u, t) { return { hit: 100, crit: 0, dmin: 4, dmax: 4, note: 'Ignores cover and armor' + (t.mech ? ' · stuns this machine' : '') }; },
    async exec(u, t) { faceTo(u, t.x, t.y); await R.zapFx(u, t, '#7fd6ff'); SFX.play('stun'); applyDamage(t, 4, u, { ignoreArmor: true }); if (t.alive && t.mech && !t.structure) { t.st.stunned = 1; floatText(t, 'STUNNED', '#7fd6ff'); } await wait(300); } },
  combat_protocol: { name: 'Combat Protocol', type: 'enemy', ap: 1, cd: 3, sub: '5 dmg, sure hit',
    check(u) { if (!this.targets(u).length) return 'No enemy within 10 tiles in sight'; },
    targets(u) { return fireTargets(u, { range: 10, direct: true }); },
    preview(u, t) { const d = t.mech ? 10 : 5; return { hit: 100, crit: 0, dmin: d, dmax: d, note: 'Never misses, ignores cover' }; },
    async exec(u, t) { faceTo(u, t.x, t.y); await R.zapFx(u, t, '#3fd0c0'); SFX.play('stun'); applyDamage(t, t.mech ? 10 : 5, u, {}); await wait(300); } },
  suppress: { name: 'Suppress', type: 'enemy', ap: 1, ends: true, sub: '−30 aim, reaction',
    check(u) { if (u.ammo <= 0) return 'Out of ammo'; if (!fireTargets(u, { direct: true }).length) return 'No enemies in sight'; },
    targets(u) { return fireTargets(u, { direct: true }).filter(e => !e.structure); },
    preview() { return { note: 'Target gets −30 aim until your next turn. If it moves, you fire at it.' }; },
    async exec(u, t) { u.ammo--; faceTo(u, t.x, t.y); await R.suppressFx(u, t); t.st.suppressed = u.id; floatText(t, 'SUPPRESSED', '#ffcc4d'); makeNoise(u.x, u.y); bLog(`${u.name} pins down ${t.name}.`); } },
  barrage: { name: 'Barrage', type: 'tile', ap: 1, ends: true, cd: 4, sub: '3×3 area', radius: 1.5,
    check(u) { if (u.ammo < 2) return 'Needs 2 ammo'; },
    validTile(u, x, y) { return inb(x, y) && B.vis[I(x, y)] && dist(u.x, u.y, x, y) <= 14 && dist(u.x, u.y, x, y) >= 2; },
    noEnd(u) { return u.perks.has('salvo'); },
    async exec(u, p) { u.ammo -= 2; faceTo(u, p.x, p.y); await R.barrageFx(u, p); await explode(p.x, p.y, 1.5, u.weapon.dmg, u, { obj: 8, color: '#ffcc4d' }); } },
  rupture: { name: 'Rupture', type: 'enemy', ap: 1, ends: true, cd: 4, sub: '+2 dmg, ruptures',
    check(u) { if (u.ammo <= 0) return 'Out of ammo'; if (!fireTargets(u).length) return 'No enemies in sight'; },
    targets(u) { return fireTargets(u); }, preview(u, t) { return { ...hitInfo(u, t, { dmgBonus: 2 }), note: 'On hit: target takes +2 damage from every hit' }; },
    async exec(u, t) { await shoot(u, t, { dmgBonus: 2, onHit: tt => { tt.st.ruptured = true; floatText(tt, 'RUPTURED', '#ff6a3d'); } }); } },
};
const _gren = {};
function getAction(id) {
  if (CHOIR_ACT[id]) return CHOIR_ACT[id];
  if (id.startsWith('g:')) {
    if (_gren[id]) return _gren[id];
    const it = ITEMS[id.slice(2)];
    _gren[id] = {
      name: it.name, type: 'tile', ap: 1, ends: true, charge: id, grenade: it, sub: 'Throw',
      radiusFor(u) { return it.radius + (u.perks.has('shrapnel') ? 0.6 : 0); },
      rangeFor(u) { return it.range + (u.perks.has('long_arm') ? 4 : 0); },
      check(u) { if (!(u.charges[id] > 0)) return 'None left'; },
      validTile(u, x, y) { return inb(x, y) && (B.vis[I(x, y)] === 1) && dist(u.x, u.y, x, y) <= this.rangeFor(u) + 0.01; },
      noEnd(u) { return u.perks.has('quick_toss'); },
      async exec(u, p) {
        faceTo(u, p.x, p.y); SFX.play('pin', { x: u.x, y: u.y }); SFX.play('bounce', { x: p.x, y: p.y, delay: 0.5 }); await R.lobFx(u, p.x, p.y);
        const bonus = (u.perks.has('shrapnel') ? 1 : 0) + (u.perks.has('bombardier') ? 1 : 0);
        bLog(`${u.name} throws a ${it.name.toLowerCase()}.`);
        await explode(p.x, p.y, this.radiusFor(u), [it.dmg[0] + bonus, it.dmg[1] + bonus], u, { obj: it.obj, shred: it.shred, burn: it.burn, mech: it.mech, stunMech: it.stunMech, snare: it.snare, poison: it.poison, color: it.burn ? '#ff8a3d' : it.stunMech ? '#7fd6ff' : it.snare ? '#6fe8d0' : it.poison ? '#b8e05a' : null });
      },
    };
    return _gren[id];
  }
  return ACT[id];
}
// the Choir player's orders
const CHOIR_ACT = {
  'c:fire': { name: 'Fire', type: 'enemy', ap: 1, ends: true, sub: 'Shoot',
    check(u) { if (!u.weapon || u.weapon.melee) return 'No ranged weapon'; if (u.ammo <= 0) return 'Out of ammo: reload first'; if (!this.targets(u).length) return 'No soldiers in sight'; },
    targets(u) { return players().filter(p => canSee(u, p)); }, preview(u, t) { return hitInfo(u, t); }, async exec(u, t) { await shoot(u, t); } },
  'c:strike': { name: 'Strike', type: 'enemy', ap: 1, ends: true, sub: 'Melee attack',
    check(u) { if (!u.weapon || !u.weapon.melee) return 'No melee weapon'; if (!this.targets(u).length) return 'Move next to a soldier first'; },
    targets(u) { return players().filter(p => cheb(p.x, p.y, u.x, u.y) <= 1); }, preview(u, t) { return hitInfo(u, t); }, async exec(u, t) { await shoot(u, t); } },
  'c:ow': { name: 'Overwatch', type: 'self', ap: 1, ends: true, sub: 'Reaction fire',
    check(u) { if (!u.weapon || u.weapon.melee) return 'No ranged weapon'; if (u.ammo <= 0) return 'Out of ammo'; },
    async exec(u) { u.st.overwatch = 1; floatText(u, 'OVERWATCH', '#c88cff'); SFX.play('ow'); } },
  'c:reload': { name: 'Reload', type: 'self', ap: 1, sub: '1 action',
    check(u) { if (!u.weapon || u.maxAmmo >= 90) return 'Nothing to reload'; if (u.ammo >= u.maxAmmo) return 'Already full'; },
    async exec(u) { u.ammo = u.maxAmmo; floatText(u, 'RELOADED', '#c88cff'); SFX.play('reload'); } },
  'c:hunker': { name: 'Hunker Down', type: 'self', ap: 1, ends: true, sub: '+30 defense',
    check(u) { if (!hasAnyCover(u.x, u.y)) return 'Needs cover'; }, async exec(u) { u.st.hunker = true; floatText(u, 'HUNKERED', '#c88cff'); } },
  'c:auto': { name: 'Choir instinct', type: 'self', ap: 0, sub: 'It acts on its own, specials included',
    check(u) { if (u.ap < 2) return 'Only before this unit has acted'; }, async exec(u) { await aiTurn(u); u.ap = 0; } },
};
function choirActionsFor(u) { const L = []; if (u.weapon && u.weapon.melee) L.push('c:strike'); else if (u.weapon) L.push('c:fire', 'c:ow', 'c:reload'); L.push('c:hunker', 'c:auto'); return L; }
function handover(title, text, btn) {
  return new Promise(res => { $('#scr-tac').classList.add('handover'); Game.modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="pri" data-x="ok">${esc(btn)}</button></div>`, { ok: () => Game.closeModal() }, () => { $('#scr-tac').classList.remove('handover'); res(); }); });
}
// the start of the Choir's turn: wounds tick, cooldowns fall, primed Bursters and called mortars go off
async function choirStart() {
  for (const p of B.units) if (p.team === 'p') p.cfUsed = false;
  for (const e of B.units) {
    if (e.team !== 'e' || !e.alive) continue;
    e.st.overwatch = 0; e.st.hunker = false; e.moved = false;
    for (const k in e.cd) e.cd[k] = Math.max(0, e.cd[k] - 1);
    if (e.st.burn > 0) { e.st.burn--; applyDamage(e, 2, null, { ignoreArmor: true }); }
    if (e.alive && e.st.poison > 0) { e.st.poison--; applyDamage(e, 1, null, { ignoreArmor: true }); }
    if (e.alive && hasTrait(e, 'regen') && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + 2);
  }
  await flushBooms(); checkMission(); if (B.over) return;
  for (const e of B.units.filter(x => x.alive && x.kind === 'burster' && x.st.primed)) { bLog('A Burster detonates!', 'bad'); e.detonated = true; e.noCorpse = true; kill(e, null); await explode(e.x, e.y, 1.6, [4, 6], e, { obj: 6, color: '#9dff6a', exclude: e }); checkMission(); if (B.over) return; }
  if (B.mortars.length) { const ms = B.mortars; B.mortars = []; for (const m of ms) { if (!Undertow.live(m)) continue; await explode(m.x, m.y, 1.5, m.erupt ? [4, 6] : [3, 5], byId(m.by), { obj: m.erupt ? 8 : 4, exclude: m.erupt ? byId(m.by) : null, color: '#ff4d6d' }); Undertow.land(m); checkMission(); if (B.over) return; } }
}
function choirGiveAP() { for (const e of B.units) if (e.team === 'e' && e.alive) { if (e.structure) e.ap = 0; else if (e.st.stunned > 0) { e.st.stunned--; e.ap = 0; floatText(e, 'STUNNED', '#7fd6ff'); } else e.ap = 2; } }
function choirEnd() { for (const e of B.units) if (e.team === 'e') { e.ap = 0; if (e.alive) { if (e.st.dazed > 0) e.st.dazed--; if (e.st.marked > 0) e.st.marked--; if (e.st.snared > 0) e.st.snared--; } } }
async function choirPlayerTurn() {
  B.turn = 'e'; UI.cancel(true); UI.refresh();
  await choirStart(); if (B.over) return;
  await handover('Choir player’s turn', 'Pass the device to the Choir player. Bulwark player, look away!', 'I’m the Choir: start my turn');
  B.side = 'e'; B.seenP = B.seen; B.seen = B.seenE || (B.seenE = new Uint8Array(B.W * B.H));
  choirGiveAP(); computeVis(); R.fogDirty = true;
  const first = sideUnits().find(u => u.ap > 0); if (first) UI.select(first, true);
  B.busy = false; UI.banner('CHOIR PLAYER', `Round ${B.round}`, 'choir', 1100); UI.refresh();
  await new Promise(res => { B.choirDone = res; });
  B.choirDone = null; B.busy = true;
  choirEnd(); checkMission(); if (B.over) return;
  B.side = 'p'; B.seenE = B.seen; B.seen = B.seenP || new Uint8Array(B.W * B.H); UI.cancel(true);
  await handover('Bulwark player’s turn', 'Pass the device back to the Bulwark player. Choir player, look away!', 'I’m Bulwark: start my turn');
  computeVis(); R.fogDirty = true;
}
// fight with another weapon for one action, then put the main weapon back
function withWeapon(u, w, fn) { const keep = u.weapon; u.weapon = w; try { return fn(); } finally { u.weapon = keep; } }
async function withWeaponAsync(u, w, fn) { const keep = u.weapon; u.weapon = w; try { return await fn(); } finally { u.weapon = keep; } }
function actionsFor(u) {
  const L = [];
  if (u.kind === 'truck') return ACT.evac.avail(u) ? ['evac'] : [];
  if (u.kind === 'drone') return u.charges.shock > 0 ? ['shock'] : [];
  if (u.kind === 'turret') { L.push('fire', 'overwatch'); return L; }
  if (u.weapon) L.push('fire', 'overwatch');
  L.push('hunker');
  if (u.weapon && u.maxAmmo < 90) L.push('reload');
  if (u.kind === 'soldier') { L.push('sidearm'); if (u.cls === 'breacher') L.push('blade'); }
  for (const id of PERK_ACTIONS) if (u.perks.has(id)) L.push(id);
  for (const k in u.charges) if (k.startsWith('g:')) L.push(k);
  if (u.kind === 'soldier' && (medCharges(u) > 0)) L.push('medkit');
  if (ACT.recover.avail(u)) L.push('recover');
  if (ACT.evac.avail(u)) L.push('evac');
  return L;
}
async function runAction(u, id, target) {
  const A = getAction(id); if (!A) return;
  B.busy = true; UI.cancel(true); UI.refresh();
  u.ap -= (A.ap ?? 1);
  if (A.ends && !(A.noEnd && A.noEnd(u))) u.ap = 0;
  if (A.cd) u.cd[id] = A.cd + 1;
  if (A.charge) u.charges[A.charge] = Math.max(0, (u.charges[A.charge] || 0) - 1);
  if (u.team === 'p') { const vk = id.startsWith('g:') ? 'nade' : { overwatch: 'ow', reload: 'reload', medkit: 'heal', hunker: 'hunker' }[id]; if (vk) Voice.say(vk, u); }
  try { await A.exec.call(A, u, target); } catch (e) { console.error(e); }
  await afterAction(u);
  Tut.ev('act', id, u);
}
async function playerMove(u, x, y, breach) {
  const R0 = reach(u, u.mob * (breach ? 2 : Math.min(2, u.ap)));
  const i = I(x, y); const c = R0.cost[i];
  if (!isFinite(c) || !canStandR(R0, x, y)) return false;
  const apCost = breach ? 1 : (c <= u.mob + 1e-6 ? 1 : 2);
  if (apCost > u.ap) return false;
  B.busy = true; UI.cancel(true); UI.refresh();
  u.ap -= apCost;
  if (breach) { u.cd.breach = 4; u.st.breach = true; }
  SFX.play('click'); if (u.kind === 'soldier') Voice.say(breach || apCost === 2 ? 'dash' : 'move', u);
  await moveUnit(u, buildPath(R0, i));
  await afterAction(u);
  Tut.ev('move', breach ? 'breach' : null, u);
  return true;
}
async function afterAction(u) {
  await flushBooms();
  computeVis(); collectSupply();
  await revealCheck();
  checkMission();
  B.busy = false; B.ver++;
  if (B.over) return;
  if (!u.alive || u.ap <= 0 || u.gone) { const n = sideUnits().find(p => p.ap > 0); if (n) UI.select(n); }
  UI.refresh();
  saveBattle();
  UI.maybeAutoEnd();
}

// ----- Save and resume a battle in progress (saved at the start of each of your turns and after every action) -----
const BATTLE_KEY = 'bulwark_battle'; // the single save older versions used; moved to its own key on first read
const battleKeyFor = w => w === 'skirmish' ? 'bulwark_battle_sk' : 'bulwark_battle_c' + (+w || 0);
function battleWhich() { return Game.skirmish ? 'skirmish' : curSlot; }
function migrateBattleSave() {
  try { const s = localStorage.getItem(BATTLE_KEY); if (!s) return; const d = JSON.parse(s); const k = battleKeyFor(d.skirmish ? 'skirmish' : d.slot); if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.removeItem(BATTLE_KEY); } catch (e) { /* ignore */ }
}
const BATTLE_REFS = ['relay', 'vip', 'heart', 'core', 'truck', 'herald'];
const BATTLE_SKIP = new Set(['los', 'vis', 'visU', 'spotted', 'booms', 'sel', 'busy', 'over', 'result', 'tiles', 'units', 'seen', 'met', 'announced', ...BATTLE_REFS]);
function saveBattle() {
  if (!B || B.over || B.busy || B.turn !== 'p' || B.mission.training) return;
  try { localStorage.setItem(battleKeyFor(battleWhich()), JSON.stringify(battlePayload())); } catch (e) { /* storage full or unavailable: this battle just won't resume */ }
}
// the whole battle as plain data (saves and problem reports)
function battlePayload() {
  {
    const b = {};
    for (const k in B) if (!BATTLE_SKIP.has(k)) b[k] = B[k];
    b.tiles = B.tiles.map(t => [t.f, t.v, t.o || 0, t.hp, (t.inside ? 1 : 0) | (t.stair ? 2 : 0) | (t.scorch ? 4 : 0), t.mark || 0, t.rubble || 0, t.e || 0, t.bridge || 0]);
    b.units = B.units.map(u => { const o = { ...u, perks: u.perks ? [...u.perks] : null }; delete o._vs; delete o._vk; delete o.hitT; return o; });
    b.seen = Array.from(B.seen).join('');
    b.met = [...B.met]; b.announced = [...B.announced];
    for (const k of BATTLE_REFS) b[k] = B[k] ? B[k].id : null;
    b.logs = B.logs.slice(-30);
    return { v: 1, savedAt: Date.now(), skirmish: !!Game.skirmish, slot: Game.skirmish ? -1 : curSlot, sel: B.sel ? B.sel.id : null, name: B.mission.name, round: B.round, b };
  }
}
// which: 'skirmish' or a campaign slot number
function readBattleSave(which) { migrateBattleSave(); try { const s = localStorage.getItem(battleKeyFor(which)); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function clearBattleSave(which) { try { localStorage.removeItem(battleKeyFor(which === undefined ? battleWhich() : which)); } catch (e) { /* ignore */ } }
function restoreBattle(d) {
  const b = d.b;
  B = { ...b };
  B.tiles = b.tiles.map(a => ({ f: a[0], v: a[1], o: a[2] || null, hp: a[3], inside: !!(a[4] & 1), stair: !!(a[4] & 2), scorch: (a[4] & 4) ? 1 : 0, mark: a[5] || 0, rubble: a[6] || null, e: a[7] || 0, bridge: a[8] || 0 }));
  B.units = b.units.map(u => ({ ...u, perks: Array.isArray(u.perks) ? new Set(u.perks) : null, moving: false, rx: u.x, ry: u.y }));
  const N = B.W * B.H;
  B.los = new Uint8Array(N); B.vis = new Uint8Array(N); B.seen = new Uint8Array(N);
  const sn = b.seen || ''; for (let i = 0; i < N && i < sn.length; i++) B.seen[i] = sn.charCodeAt(i) === 49 ? 1 : 0;
  B.visU = new Set(); B.spotted = new Set(); B.booms = []; B.met = new Set(b.met || []); B.announced = new Set(b.announced || []);
  B.busy = false; B.over = false; B.turn = 'p'; B.mortars = B.mortars || [];
  for (const k of BATTLE_REFS) B[k] = b[k] ? (B.units.find(u => u.id === b[k]) || null) : null;
  _uid = Math.max(_uid, ...B.units.map(u => u.id), ...B.pods.map(pd => pd.id || 0)) + 1;
  rebuildLos(); computeVis();
  B.sel = B.units.find(u => u.id === d.sel && u.alive && !u.gone) || players().find(pl => pl.ap > 0) || null;
}
