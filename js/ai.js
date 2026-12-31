'use strict';
// ---------- Choir AI ----------
function knownTargets() {
  const ps = players();
  const es = B.units.filter(e => e.team === 'e' && e.alive && e.active && !e.structure);
  return ps.filter(p => es.some(e => canSee(e, p)));
}
function centroidOf(list) { return { x: list.reduce((s, u) => s + u.x, 0) / list.length, y: list.reduce((s, u) => s + u.y, 0) / list.length }; }
function squadCentroid() { const ps = players(); return ps.length ? centroidOf(ps) : B.spawn; }
const AI_PREF = { melee: 1, skirmish: 6, flank: 5, tank: 6, artillery: 9, support: 8, bomber: 1, sentry: 9 };

function tileScore(e, x, y, known, cost) {
  const d = ENEMIES[e.kind]; let s = 0, bestHit = 0, flank = 0, minD = 99, watchers = 0;
  for (const p of known) {
    const dd = dist(x, y, p.x, p.y); if (dd < minD) minD = dd;
    const seen = dd <= p.sight && losTiles(p.x, p.y, x, y);
    const cov = d.flying ? 0 : coverAt(x, y, p.x, p.y);
    if (seen) s += cov === 2 ? 9 : cov === 1 ? 4 : -12;
    if (seen && p.st.overwatch > 0) watchers++;
    if (dd <= e.sight && seen && e.weapon && !e.weapon.melee) {
      const h = hitInfo(e, p, { ax: x, ay: y }).hit; if (h > bestHit) bestHit = h;
      if (!p.flying && coverAt(p.x, p.y, x, y) === 0) flank++;
    }
  }
  s += bestHit * 0.2 + Math.min(2, flank) * (d.ai === 'flank' || d.ai === 'skirmish' ? 13 : 8) - watchers * 7;
  if (known.length) s -= Math.abs(minD - (AI_PREF[d.ai] || 7)) * 0.8;
  for (const o of B.units) if (o !== e && o.team === 'e' && o.alive && cheb(o.x, o.y, x, y) <= 1) s -= 3;
  for (const [dx, dy] of D8) { const nx = x + dx, ny = y + dy; if (inb(nx, ny)) { const ob = obj(nx, ny); if (ob && ob.explosive) s -= 4; } }
  for (const m of B.mortars) if (dist(m.x, m.y, x, y) <= 1.6) s -= 30;
  if (B.tiles[I(x, y)].e) s += 3;
  for (const b of B.units) if (b !== e && b.kind === 'burster' && b.alive && b.st.primed && dist(b.x, b.y, x, y) <= 1.7) s -= 25;
  return s - (cost || 0) * 0.12 + rnd() * 2;
}
function aiBestTile(e, known, maxCost) {
  const R0 = reach(e, maxCost); const W = B.W; let cands = [];
  for (let i = 0; i < R0.cost.length; i++) {
    if (R0.cost[i] > maxCost + 1e-6) continue;
    const x = i % W, y = (i / W) | 0;
    if (x === e.x && y === e.y) continue;
    if (!canStandR(R0, x, y)) continue;
    cands.push(i);
  }
  if (cands.length > 140) cands = shuffle(cands).slice(0, 140);
  const here = known.length ? tileScore(e, e.x, e.y, known, 0) : 0;
  let best = -1, bs = -1e9;
  for (const i of cands) { const sc = tileScore(e, i % W, (i / W) | 0, known, R0.cost[i]); if (sc > bs) { bs = sc; best = i; } }
  if (best < 0) return { here, score: -1e9, path: [] };
  return { here, score: bs, path: buildPath(R0, best) };
}
async function aiAdvance(e, goal, maxCost, o = {}) {
  if (maxCost <= 0) return;
  const R0 = reach(e, maxCost); const W = B.W;
  let best = -1, bs = 1e9;
  const here = dist(e.x, e.y, goal.x, goal.y);
  for (let i = 0; i < R0.cost.length; i++) {
    if (R0.cost[i] > maxCost + 1e-6) continue;
    const x = i % W, y = (i / W) | 0;
    if (!(x === e.x && y === e.y) && !canStandR(R0, x, y)) continue;
    let s = dist(x, y, goal.x, goal.y);
    if (o.near && s < o.near) s = o.near + 0.5;
    if (!o.patrol && hasAnyCover(x, y)) s -= 1.5;
    for (const m of B.mortars) if (dist(m.x, m.y, x, y) <= 1.6) s += 20;
    s += rnd() * 0.6;
    if (s < bs) { bs = s; best = i; }
  }
  if (best < 0 || (best === e.y * W + e.x) || bs >= here - 0.3) return;
  await moveUnit(e, buildPath(R0, best), { noReact: !!o.noReact });
}
// chance that one hit from this shot drops the target
function killChance(info, p) {
  const need = p.hp + (p.armor || 0) + (p.shield || 0); let n = 0, k = 0;
  for (let d = info.dmin; d <= info.dmax; d++) { n++; const c = info.crit / 100; k += (d >= need ? 1 : 0) * (1 - c) + (d + info.cdmg >= need ? 1 : 0) * c; }
  return n ? k / n : 0;
}
function bestShot(e, known) {
  let best = null;
  for (const p of known) {
    if (!canSee(e, p)) continue;
    const info = hitInfo(e, p); const avg = (info.dmin + info.dmax) / 2; const pk = killChance(info, p);
    const sc = info.hit * avg * 0.9 + info.hit * pk * 1.1 + (1 - p.hp / p.maxHp) * 25 + (info.exposed ? 15 : 0) - (p.st.hunker ? 10 : 0) + (p.kind === 'vip' || p.kind === 'truck' ? 25 : p.kind === 'core' ? 35 : 0);
    if (!best || sc > best.score) best = { t: p, hit: info.hit, kill: info.hit * pk / 100, score: sc };
  }
  return best;
}
// badly hurt Choir pull back to the safest reachable tile and brace
async function aiRetreat(e, known) {
  const R0 = reach(e, e.mob); let best = -1, bs = -1e9;
  for (let i = 0; i < R0.cost.length; i++) {
    if (R0.cost[i] > e.mob + 1e-6) continue; const x = i % B.W, y = (i / B.W) | 0;
    if (!(x === e.x && y === e.y) && !canStandR(R0, x, y)) continue;
    let s = 0, near = 99;
    for (const p of known) { const dd = dist(x, y, p.x, p.y); near = Math.min(near, dd); if (dd <= p.sight + 1 && losTiles(p.x, p.y, x, y)) { const cv = coverAt(x, y, p.x, p.y); s -= cv === 2 ? 6 : cv === 1 ? 14 : 30; } }
    s += Math.min(near, 14) * 1.5 - R0.cost[i] * 0.1 + rnd();
    if (s > bs) { bs = s; best = i; }
  }
  if (best >= 0 && best !== I(e.x, e.y)) { if (B.visU.has(e.id)) floatText(e, 'RETREATING', '#c88cff'); await moveUnit(e, buildPath(R0, best)); }
  if (e.alive && hasAnyCover(e.x, e.y)) { e.st.hunker = true; floatText(e, 'HUNKERED', '#c88cff'); }
  e.ap = 0; await wait(200); return 'end';
}
// a Herald calls its guard once it is badly hurt, and blasts grouped soldiers
async function heraldAct(e, known) {
  const hfl = (B.ctx && B.ctx.fl) || 1;
  if (!e.summoned && hfl >= 4 && e.hp <= e.maxHp * 0.5) {
    e.summoned = true; const pod = { id: uid(), ids: [], active: true };
    for (const k of podKinds((B.ctx.fl || 1) + 1, 2)) { const p = placeNear(e.x, e.y, 3); if (!p) continue; const n = enemyUnit(k, B.ctx); n.x = p[0]; n.y = p[1]; n.rx = n.x; n.ry = n.y; n.active = true; n.skipTurn = true; B.units.push(n); pod.ids.push(n.id); }
    if (pod.ids.length) { B.pods.push(pod); computeVis(); if (B.visU.has(e.id)) { R.ring(e.x, e.y, '#ffd24f', 2); floatText(e, 'CALLS ITS GUARD', '#ffd24f'); bLog(`${e.name} calls its guard to its side.`, 'bad'); } SFX.play('pulse'); await wait(500); }
  }
  if (!(e.cd.burst > 0) && e.ap >= 1 && known.length) {
    let best = null, bc = 1;
    for (const p of known) { if (dist(e.x, e.y, p.x, p.y) > 12 || !canSee(e, p)) continue; let c = 0; for (const q of known) if (dist(q.x, q.y, p.x, p.y) <= 1.6) c++; if (c > bc) { bc = c; best = p; } }
    if (best) {
      e.cd.burst = hfl >= 5 ? 3 : 4; faceTo(e, best.x, best.y); floatText(e, 'RESONANT BURST', '#ffd24f'); bLog(`${e.name} unleashes a resonant burst.`, 'bad');
      await R.zapFx(e, best, '#ffd24f'); await explode(best.x, best.y, 1.5, hfl >= 5 ? [3, 4] : [2, 3], e, { obj: 4, color: '#ffd24f' });
      e.ap--; return 'end';
    }
  }
  return null;
}
async function aiTurn(e) {
  if (e.structure) { if (e.kind === 'heart') await heartAct(e); return; }
  e.ap = 2;
  B.spotted = new Set(players().filter(p => B.units.some(w => w.kind === 'watcher' && w.alive && w.active && canSee(w, p))).map(p => p.id));
  if (B.visU.has(e.id) && Settings.followCam) { R.focus(e.x, e.y); await wait(260); }
  for (let guard = 0; guard < 5 && e.ap > 0 && e.alive && !B.over; guard++) {
    const known = knownTargets();
    if (known.length) B.lastKnown = centroidOf(known);
    const ai = ENEMIES[e.kind].ai;
    const r = ai === 'melee' ? await aiMelee(e, known) : ai === 'bomber' ? await aiBomber(e, known) : await aiRanged(e, known);
    computeVis();
    if (r === 'end') break;
  }
  e.ap = 0;
}
async function aiRanged(e, known) {
  if (e.herald) { const hr = await heraldAct(e, known); if (hr) return hr; if (!e.alive || B.over) return 'end'; }
  const sp = await aiSpecial(e, known); if (sp) return sp;
  if (known.length && !e.herald && e.hp <= e.maxHp * 0.35 && !['thrall', 'shardling', 'burster', 'gnat'].includes(e.kind)) {
    const ks = bestShot(e, known); if (!(ks && ks.kill >= 0.45) && rnd() < 0.75) return aiRetreat(e, known);
  }
  if (e.kind === 'watcher') {
    if (e.ap >= 2 && known.length) { const plan = aiBestTile(e, known, e.mob); if (plan.path.length && plan.score > plan.here + 1) { await moveUnit(e, plan.path); e.ap--; return; } }
    else if (e.ap >= 2) { const before = e.x + ',' + e.y; await aiAdvance(e, B.lastKnown || squadCentroid(), e.mob); e.ap--; if (before !== e.x + ',' + e.y) return; }
    e.st.overwatch = 1; floatText(e, 'WATCHING', '#ffd27a'); e.ap = 0; await wait(200); return 'end';
  }
  if (e.ammo <= 0) {
    if (e.ap >= 2 && known.length) { const plan = aiBestTile(e, known, e.mob); if (plan.path.length && plan.score > plan.here + 1) { await moveUnit(e, plan.path); e.ap--; return; } }
    floatText(e, 'RELOADING', '#c88cff'); e.ammo = e.maxAmmo; e.ap--; await wait(300); return;
  }
  if (!known.length) {
    const civ = B.units.find(c => c.team === 'n' && c.alive && !c.gone && canSee(e, c));
    if (civ && e.ammo > 0 && rnd() < 0.5) { await shoot(e, civ); e.ap = 0; return 'end'; }
    const goal = B.lastKnown || squadCentroid();
    const before = e.x + ',' + e.y;
    await aiAdvance(e, goal, e.mob); e.ap--;
    if (before === e.x + ',' + e.y) { e.ap = 0; return 'end'; }
    return;
  }
  const shot = bestShot(e, known);
  if (e.ap >= 2) {
    const plan = aiBestTile(e, known, e.mob);
    const stay = plan.here + (shot ? shot.hit * 0.12 : -6);
    if (plan.path.length && plan.score > stay + 2) { await moveUnit(e, plan.path); e.ap--; return; }
  }
  if (shot && (shot.hit >= 20 || shot.kill >= 0.15)) { await shoot(e, shot.t); e.ap = 0; return 'end'; }
  if (e.ap >= 2) { const before = e.x + ',' + e.y; await aiAdvance(e, centroidOf(known), e.mob); e.ap--; if (before !== e.x + ',' + e.y) return; }
  if (e.ammo > 0 && rnd() < 0.65) { e.st.overwatch = 1; floatText(e, 'OVERWATCH', '#c88cff'); }
  else if (hasAnyCover(e.x, e.y)) { e.st.hunker = true; floatText(e, 'HUNKERED', '#c88cff'); }
  e.ap = 0; await wait(200); return 'end';
}
async function aiMelee(e, known) {
  if (e.herald) { const hr = await heraldAct(e, known); if (hr) return hr; if (!e.alive || B.over) return 'end'; }
  if (!known.length) {
    const goal = B.lastKnown || squadCentroid();
    const before = e.x + ',' + e.y;
    await aiAdvance(e, goal, e.mob); e.ap--;
    if (before === e.x + ',' + e.y) { e.ap = 0; return 'end'; }
    return;
  }
  const adj = known.filter(p => cheb(p.x, p.y, e.x, e.y) <= 1);
  if (adj.length) { adj.sort((a, b) => a.hp - b.hp); await shoot(e, adj[0]); e.ap = 0; return 'end'; }
  if (e.ap >= 2) {
    const R0 = reach(e, e.mob); let best = -1, bs = -1e9;
    for (const p of known) for (const [dx, dy] of D8) {
      const x = p.x + dx, y = p.y + dy; if (!inb(x, y)) continue;
      const i = I(x, y); if (R0.cost[i] > e.mob + 1e-6 || !canStandR(R0, x, y)) continue;
      const sc = 20 - p.hp * 2 - R0.cost[i] * 0.3 + (p.st.overwatch ? -4 : 0) + (p.kind === 'vip' || p.kind === 'truck' || p.kind === 'core' ? 6 : 0) + rnd() * 2;
      if (sc > bs) { bs = sc; best = i; }
    }
    if (best >= 0) { await moveUnit(e, buildPath(R0, best)); e.ap--; return; }
    if (e.kind === 'ravager') {
      const R1 = reach(e, e.mob * 2); let b2 = -1, s2 = -1e9;
      for (const p of known) for (const [dx, dy] of D8) {
        const x = p.x + dx, y = p.y + dy; if (!inb(x, y)) continue;
        const i = I(x, y); if (R1.cost[i] > e.mob * 2 + 1e-6 || !canStandR(R1, x, y)) continue;
        const sc = 20 - p.hp * 2 - R1.cost[i] * 0.2 + rnd() * 2; if (sc > s2) { s2 = sc; b2 = i; }
      }
      if (b2 >= 0) { floatText(e, 'CHARGE', '#ff7a45'); SFX.play('heavy'); await moveUnit(e, buildPath(R1, b2)); e.ap = 1; return; }
    }
  }
  let near = known[0]; for (const p of known) if (dist(p.x, p.y, e.x, e.y) < dist(near.x, near.y, e.x, e.y)) near = p;
  await aiAdvance(e, { x: near.x, y: near.y }, e.mob * e.ap, { near: 1 });
  e.ap = 0; return 'end';
}
async function aiSpecial(e, known) {
  const k = e.kind;
  if (k === 'shrike' && !(e.cd.mortar > 0) && known.length && e.ap >= 1) {
    let best = null, bc = 0;
    for (const p of known) {
      if (dist(e.x, e.y, p.x, p.y) > 16) continue;
      let c = 0; for (const q of known) if (dist(q.x, q.y, p.x, p.y) <= 1.6) c++;
      if (hasAnyCover(p.x, p.y)) c += 0.5;
      if (c > bc) { bc = c; best = p; }
    }
    if (best && (bc >= 2 || rnd() < 0.2)) {
      B.mortars.push({ x: best.x, y: best.y, by: e.id }); e.cd.mortar = 3;
      faceTo(e, best.x, best.y); floatText(e, 'MORTAR CALLED', '#ff6b6b'); SFX.play('mortar');
      bLog('A Shrike marks a mortar strike. Move out of the red zone!', 'bad'); R.focus(best.x, best.y); B.ver++;
      await wait(700); e.ap = 0; return 'end';
    }
  }
  if (k === 'cantor' && e.ap >= 1) {
    if (!(e.cd.hymn > 0)) {
      const hurt = B.units.filter(o => o.team === 'e' && o.alive && o.active && !o.structure && o.hp <= o.maxHp * 0.6 && dist(o.x, o.y, e.x, e.y) <= 7);
      if (hurt.length) {
        hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp); const t = hurt[0];
        e.cd.hymn = 2; R.ring(t.x, t.y, '#f070d8', 1); heal(t, 4); bLog('A Cantor sings its kin back together.', 'bad');
        e.ap--; await wait(500); return;
      }
    }
    if (!(e.cd.dirge > 0)) {
      const tg = known.filter(p => p.kind === 'soldier' && !(p.st.shaken > 0) && !immuneShaken(p) && canSee(e, p));
      if (tg.length) {
        tg.sort((a, b) => a.will - b.will); const t = tg[0];
        e.cd.dirge = 3; faceTo(e, t.x, t.y); await R.zapFx(e, t, '#f070d8'); SFX.play('psi');
        const chance = clamp(80 - t.will * 0.8, 10, 70);
        if (rnd() * 100 < chance) { t.st.shaken = 2; t.wasShaken = true; floatText(t, 'SHAKEN', '#f070d8'); bLog(`${t.name} is shaken by the dirge (−15 aim).`, 'bad'); }
        else { floatText(t, 'RESISTED', '#c9d3d6'); bLog(`${t.name} resists the dirge.`, 'good'); }
        e.ap--; await wait(400); return;
      }
    }
  }
  if (k === 'weaver' && !(e.cd.snare > 0) && e.ap >= 1) {
    const tg = known.filter(p => canSee(e, p) && !(p.st.snared > 0) && p.kind !== 'turret');
    if (tg.length) {
      const exposed = p => B.units.some(o => o.team === 'e' && o.alive && o.active && !o.structure && coverAt(p.x, p.y, o.x, o.y) === 0 && canSee(o, p));
      tg.sort((a, b) => exposed(b) - exposed(a) || b.aim - a.aim); const t = tg[0];
      e.cd.snare = 3; faceTo(e, t.x, t.y); await R.zapFx(e, t, '#6fe8d0'); SFX.play('stun');
      t.st.snared = 1; floatText(t, 'SNARED', '#6fe8d0'); bLog(`${t.name} is snared and cannot move next turn.`, 'bad');
      e.ap--; await wait(350); return;
    }
  }
  if (k === 'wraith' && !(e.cd.blink > 0) && e.ap >= 2 && known.length) {
    const here = tileScore(e, e.x, e.y, known, 0); let best = null, bs = -1e9;
    for (let n = 0; n < 140; n++) {
      const x = e.x + ri(-9, 9), y = e.y + ri(-9, 9);
      if (!freeTile(x, y) || dist(x, y, e.x, e.y) > 9.5) continue;
      const sc = tileScore(e, x, y, known, 0); if (sc > bs) { bs = sc; best = [x, y]; }
    }
    if (best && bs > here + 4) {
      e.cd.blink = 2; const seen = B.visU.has(e.id);
      if (seen) { R.ring(e.x, e.y, '#7fb8ff', 0.9); SFX.play('stun'); await wait(250); }
      e.x = best[0]; e.y = best[1]; e.rx = e.x; e.ry = e.y; B.ver++;
      if (squadSees(e)) { B.visU.add(e.id); R.focus(e.x, e.y); R.ring(e.x, e.y, '#7fb8ff', 0.9); floatText(e, 'BLINK', '#7fb8ff'); bLog('A Wraith blinks into a flanking position.', 'bad'); }
      computeVis(); e.ap--; await wait(400); return;
    }
  }
  if (k === 'siren' && !(e.cd.lure > 0) && e.ap >= 1) {
    const tg = known.filter(p => p.kind !== 'turret' && canSee(e, p) && dist(p.x, p.y, e.x, e.y) <= 11 && hasAnyCover(p.x, p.y));
    if (tg.length) {
      tg.sort((a, b) => a.will - b.will); const t = tg[0];
      e.cd.lure = 3; faceTo(e, t.x, t.y); await R.zapFx(e, t, '#ff9ad8'); SFX.play('psi');
      if (rnd() * 100 < clamp(t.will * 0.6, 10, 60)) { floatText(t, 'RESISTED', '#c9d3d6'); bLog(`${t.name} resists the Siren's song.`, 'good'); }
      else {
        const path = []; let cx = t.x, cy = t.y;
        for (let n = 0; n < 3; n++) {
          let bx = null, bd = dist(cx, cy, e.x, e.y) - 0.3;
          for (const [dx, dy] of D8) { const nx = cx + dx, ny = cy + dy; if (!freeTile(nx, ny) || path.some(q => q[0] === nx && q[1] === ny)) continue; if (dx && dy && (tile(cx + dx, cy).o || tile(cx, cy + dy).o)) continue; const d = dist(nx, ny, e.x, e.y); if (d < bd) { bd = d; bx = [nx, ny]; } }
          if (!bx) break; path.push(bx); cx = bx[0]; cy = bx[1];
        }
        if (path.length) { t.st.hunker = false; t.st.overwatch = 0; floatText(t, 'LURED', '#ff9ad8'); bLog(`A Siren drags ${t.name} out of position.`, 'bad'); await moveUnit(t, path, { noReact: true }); t.moved = true; }
      }
      e.ap--; await wait(350); return;
    }
  }
  if (k === 'matron' && !(e.cd.brood > 0) && e.ap >= 1 && B.units.filter(u => u.kind === 'shardling' && u.alive).length < 8) {
    e.cd.brood = 2; const pod = { id: uid(), ids: [], active: true };
    for (let n = 0; n < 2; n++) { const p = placeNear(e.x, e.y, 2); if (!p) continue; const sl = enemyUnit('shardling', B.ctx); sl.x = p[0]; sl.y = p[1]; sl.rx = sl.x; sl.ry = sl.y; sl.active = true; sl.skipTurn = true; B.units.push(sl); pod.ids.push(sl.id); }
    if (pod.ids.length) { B.pods.push(pod); if (B.visU.has(e.id)) { R.ring(e.x, e.y, '#b8e05a', 1.4); floatText(e, 'BROOD', '#b8e05a'); bLog('The Brood Matron births Shardlings.', 'bad'); } computeVis(); }
    e.ap--; await wait(400); return;
  }
  if (k === 'colossus' && !(e.cd.stomp > 0) && e.ap >= 1) {
    const adj = known.filter(p => dist(p.x, p.y, e.x, e.y) <= 1.5);
    if (adj.length) { e.cd.stomp = 2; floatText(e, 'STOMP', '#ff6b6b'); await explode(e.x, e.y, 1.6, [4, 5], e, { obj: 5, exclude: e }); e.ap = 0; return 'end'; }
  }
  return null;
}
async function aiBomber(e, known) {
  if (e.st.primed) { e.ap = 0; return 'end'; }
  const prime = async () => {
    e.st.primed = true; e.ap = 0; B.ver++;
    floatText(e, 'PRIMED', '#9dff6a'); SFX.play('mortar');
    if (B.visU.has(e.id)) bLog('A Burster swells: it detonates at the start of the next Choir turn!', 'bad');
    await wait(450); return 'end';
  };
  const count = (x, y) => known.filter(p => dist(p.x, p.y, x, y) <= 1.6).length;
  if (known.length && count(e.x, e.y) > 0) return prime();
  if (!known.length) { const before = e.x + ',' + e.y; await aiAdvance(e, B.lastKnown || squadCentroid(), e.mob); e.ap--; if (before === e.x + ',' + e.y) { e.ap = 0; return 'end'; } return; }
  if (e.ap >= 2) {
    const R0 = reach(e, e.mob); let best = -1, bs = 0;
    for (let i = 0; i < R0.cost.length; i++) {
      if (R0.cost[i] > e.mob + 1e-6) continue; const x = i % B.W, y = (i / B.W) | 0;
      if (!canStandR(R0, x, y)) continue; const c = count(x, y); if (!c) continue;
      const sc = c * 10 - R0.cost[i] * 0.2 + rnd(); if (sc > bs) { bs = sc; best = i; }
    }
    if (best >= 0) { await moveUnit(e, buildPath(R0, best)); e.ap--; if (e.alive) return prime(); return 'end'; }
  }
  let near = known[0]; for (const p of known) if (dist(p.x, p.y, e.x, e.y) < dist(near.x, near.y, e.x, e.y)) near = p;
  await aiAdvance(e, { x: near.x, y: near.y }, e.mob * e.ap, { near: 1 });
  e.ap = 0; return 'end';
}
async function heartAct(e) {
  e.turnCount = (e.turnCount || 0) + 1;
  if (!B.contact && !B.seen[I(e.x, e.y)]) return;
  R.focus(e.x, e.y); await wait(300);
  R.ring(e.x, e.y, '#ff4dc4', 5); SFX.play('pulse');
  const hit = players().filter(p => dist(p.x, p.y, e.x, e.y) <= 5.01);
  for (const p of hit) applyDamage(p, 2, e, { ignoreArmor: true });
  if (hit.length) bLog('The Spire Heart pulses.', 'bad');
  await wait(500); checkMission(); if (B.over) return;
  if (e.turnCount % 3 === 0) {
    const pod = { id: uid(), ids: [], active: true };
    for (let i = 0; i < 2; i++) { const p = placeNear(e.x, e.y, 3); if (!p) continue; const t = enemyUnit('thrall', B.ctx); t.x = p[0]; t.y = p[1]; t.rx = t.x; t.ry = t.y; t.active = true; t.skipTurn = true; B.units.push(t); pod.ids.push(t.id); }
    B.pods.push(pod); R.boom(e.x, e.y, 2, '#ff4dc4'); bLog('The Heart births new Thralls.', 'bad'); computeVis(); await wait(600);
  }
}
function randomPatrolGoal(l) {
  for (let k = 0; k < 30; k++) {
    const x = clamp(l.x + ri(-9, 9), 1, B.W - 2), y = clamp(l.y + ri(-9, 9), 1, B.H - 2);
    if (freeTile(x, y) && dist(x, y, B.spawn.x, B.spawn.y) > 9) return { x, y };
  }
  return { x: l.x, y: l.y };
}
function huntGoal(l) {
  const c = squadCentroid();
  for (let k = 0; k < 30; k++) { const x = clamp(Math.round(c.x) + ri(-7, 7), 1, B.W - 2), y = clamp(Math.round(c.y) + ri(-7, 7), 1, B.H - 2); if (freeTile(x, y)) return { x, y }; }
  return randomPatrolGoal(l);
}
async function patrolPods() {
  for (const p of B.pods) {
    if (p.active || B.over) continue;
    const mem = p.ids.map(byId).filter(u => u && u.alive); if (!mem.length) continue;
    const lead = mem[0];
    let goal, range = 3;
    if (p.alert) { goal = p.alert; range = lead.mob; p.goal = p.alert; p.alert = null; }
    else { if (!p.goal || dist(lead.x, lead.y, p.goal.x, p.goal.y) < 2) p.goal = (B.round >= 5 && rnd() < 0.55) ? huntGoal(lead) : randomPatrolGoal(lead); goal = p.goal; range = B.W >= 40 ? 4 : 3; }
    await aiAdvance(lead, goal, range, { noReact: true, patrol: true });
    for (const f of mem.slice(1)) await aiAdvance(f, { x: lead.x, y: lead.y }, Math.max(range, 4), { noReact: true, near: 1.4, patrol: true });
    computeVis();
    const seen = mem.some(u => B.visU.has(u.id));
    const sees = !seen && mem.some(u => players().some(s => canSee(u, s)));
    if (seen || sees) { await scamper(p); for (const u of mem) u.skipTurn = true; }
  }
}
