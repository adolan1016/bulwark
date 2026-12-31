'use strict';
// ---------- The Gauntlet: a run of seven battles with one squad, choosing the route and drafting upgrades between fights ----------
const RELICS = {
  barrels: { name: 'Match Barrels', g: 'w-rifle', c: '#4fb3ff', d: '+8 aim for everyone.', st: 1, u: u => { u.aim += 8; } },
  vests: { name: 'Layered Vests', g: 'a-vest', c: '#5fd38a', d: '+2 HP for everyone.', st: 1, u: u => { u.maxHp += 2; u.hp += 2; } },
  boots: { name: 'Light Boots', g: 'p-breach', c: '#9fe870', d: '+1 mobility for everyone.', st: 1, u: u => { u.mob += 1; } },
  hot: { name: 'Hot Loads', g: 'pp-bullet', c: '#ff9a5c', d: '+1 damage on every weapon hit.', st: 1, r: 1, u: u => { if (u.weapon) { u.weapon.dmg[0]++; u.weapon.dmg[1]++; } } },
  springs: { name: 'Hair Springs', g: 'm-trigger', c: '#ffd24f', d: '+12% critical chance for everyone.', st: 1, u: u => { if (u.weapon) u.weapon.crit += 12; } },
  drums: { name: 'Deep Drums', g: 'm-drum', c: '#c9d3d6', d: '+2 ammo in every weapon.', u: u => { u.ammo += 2; u.maxAmmo += 2; } },
  inserts: { name: 'Ceramic Inserts', g: 'x-plates', c: '#c9d3d6', d: '+1 armor for everyone.', r: 1, u: u => { u.armor += 1; } },
  crate: { name: 'Grenade Crate', g: 'g-frag', c: '#ff6a3d', d: '+1 frag grenade each.', st: 1, u: u => { u.charges['g:frag'] = (u.charges['g:frag'] || 0) + 1; } },
  keg: { name: 'Powder Keg', g: 'p-barrage', c: '#ff6a3d', d: 'Grenades hit harder (+1) and wider for everyone.', lv: 3, u: u => { u.perks.add('shrapnel'); } },
  kits: { name: 'Field Kits', g: 'm-kit', c: '#5fd38a', d: '+1 medkit each.', u: u => { u.charges.medkit = (u.charges.medkit || 0) + 1; } },
  eyes: { name: 'Long Eyes', g: 'x-optic', c: '#4fb3ff', d: 'Everyone sees 3 tiles further.', u: u => { u.sight += 3; } },
  watch: { name: 'Standing Watch', g: 'pp-tower', c: '#4fb3ff', d: 'Overwatch shots have no aim penalty and can land critical hits.', u: u => { u.perks.add('watchtower'); } },
  close: { name: 'Knife Range', g: 'pp-close', c: '#ff6a3d', d: 'Once per Choir turn, everyone fires at the first enemy to move within 4 tiles.', lv: 6, u: u => { u.perks.add('close_fire'); } },
  tide: { name: 'Red Tide', g: 'pp-heart', c: '#ff5a6b', d: 'A kill heals the shooter 2 HP.', kill: s => { const h = Math.min(2, s.maxHp - s.hp); if (h > 0) { s.hp += h; floatText(s, `+${h} HP`, '#5fd38a'); } } },
  echo: { name: 'Arc Echo', g: 'pp-arc', c: '#8fe3ff', d: 'A kill sends 2 damage into the nearest enemy within 4 tiles.', r: 1, kill: (s, u) => { const t = B.units.filter(e => e.team === 'e' && e.alive && !e.gone && e !== u && dist(e.x, e.y, u.x, u.y) <= 4.01).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y))[0]; if (t) { const b = B; setTimeout(() => { if (B !== b || B.over || !t.alive) return; R.addFx({ k: 'zap', x0: u.x, y0: u.y, h0: 20, f: 1, x1: t.x, y1: t.y, col: '#8fe3ff', dur: 260 }); SFX.play('stun', { x: t.x, y: t.y }); applyDamage(t, 2, s, {}); B.ver++; }, 180); } } },
  vulture: { name: 'Vulture Rig', g: 'ac-reload', c: '#ffd24f', d: 'A kill reloads the shooter’s weapon.', kill: s => { if (s.maxAmmo && s.ammo < s.maxAmmo) { s.ammo = s.maxAmmo; floatText(s, 'RELOADED', '#c9d3d6'); } } },
  hands: { name: 'Quick Hands', g: 'pp-loop', c: '#ffd24f', d: 'Every weapon is full at the start of your turn.', lv: 4, r: 1, turn: u => { if (u.maxAmmo) u.ammo = u.maxAmmo; } },
  mist: { name: 'Nanite Mist', g: 'm-nano', c: '#5fd38a', d: 'Everyone heals 1 HP at the start of your turn.', r: 1, turn: u => { if (u.hp < u.maxHp) { u.hp++; floatText(u, '+1 HP', '#5fd38a'); } } },
  open: { name: 'Opening Move', g: 'pp-level', c: '#ffb199', d: 'Everyone has an extra action in round 1.', r: 1, turn: u => { if (B.round <= 1) u.ap++; } },
  nerve: { name: 'Cold Nerve', g: 'pp-hexshield', c: '#ffd24f', d: 'Start every battle with 4 Resolve.', start: () => { B.resolve = Math.max(B.resolve || 0, 4); } },
  wards: { name: 'Ward Emitters', g: 'pp-guard', c: '#7fd6ff', d: 'Everyone starts each battle with a 3-point shield.', lv: 9, r: 1, u: u => { u.shield = (u.shield || 0) + 3; } },
  dawn: { name: 'Second Dawn', g: 'pp-aid', c: '#ffe9a8', d: 'Once per battle, each soldier survives a lethal hit with 1 HP.', r: 2, u: u => { u.perks.add('second_wind'); } },
  tempo: { name: 'War Tempo', g: 'pp-burst', c: '#ff9a5c', d: 'Each soldier’s first kill of a turn refunds an action.', r: 2, u: u => { u.perks.add('momentum'); } },
  cruel: { name: 'Cruel Angles', g: 'pp-exec', c: '#ff5a4d', d: '+3 damage against enemies without cover.', r: 2, lv: 12, u: u => { u.perks.add('ruthless'); } },
};
const KITS = {
  van: { name: 'Vanguard', d: 'Fast and close. Kick the door in.', cls: ['breacher', 'breacher', 'engineer', 'signaller'], rel: 'boots' },
  long: { name: 'Long Guns', d: 'See first, shoot first, stay far away.', cls: ['marksman', 'marksman', 'demolitions', 'engineer'], rel: 'eyes' },
  mix: { name: 'Line Squad', d: 'One of each specialist. No bad days.', cls: ['breacher', 'marksman', 'engineer', 'demolitions'], rel: 'vests' },
  sap: { name: 'Sappers', d: 'Cover is a suggestion. Remove it.', cls: ['demolitions', 'demolitions', 'breacher', 'engineer'], rel: 'crate', lv: 3 },
  ghost: { name: 'Ghost Cell', d: 'Drones up, rifles waiting.', cls: ['signaller', 'signaller', 'marksman', 'breacher'], rel: 'watch', lv: 7 },
};
const HEAT = ['Standard rules', 'Choir aim +5', 'Choir armor +1 on armored units', 'The Choir moves 2 tiles further', 'Every group is larger', 'Every Choir unit is an elite'];
const BONUS = { heal: { n: 'Aid station', g: 'm-kit', c: '#5fd38a', d: 'The whole squad is patched up to full health.' }, train: { n: 'Drill yard', g: 'f-hall', c: '#ffb199', d: 'Everyone gains a rank and a new ability.' }, relic: { n: 'Black locker', g: 'pp-box', c: '#ffd24f', d: 'Draft a second upgrade, from the rare shelf.' }, recruit: { n: 'Stragglers', g: 'f-uplink', c: '#4fb3ff', d: 'A soldier joins the squad (up to six).' } };
const RUN_FL = [1, 3, 4, 5, 6, 8, 7], RUN_LAST = 7;
const Run = {
  KEY: 'bulwark_run', S: null,
  load() { if (this.S) return this.S; try { const d = JSON.parse(localStorage.getItem(this.KEY) || 'null'); if (d && d.v === 1 && Array.isArray(d.squad) && Array.isArray(d.relics)) this.S = d; } catch (e) { /* no run */ } return this.S; },
  save() { try { if (this.S) localStorage.setItem(this.KEY, JSON.stringify(this.S)); else localStorage.removeItem(this.KEY); } catch (e) { /* storage unavailable */ } },
  rec() { try { return JSON.parse(localStorage.getItem('bulwark_run_rec') || '{}') || {}; } catch (e) { return {}; } },
  setRec(r) { try { localStorage.setItem('bulwark_run_rec', JSON.stringify(r)); } catch (e) { /* ignore */ } },
  tier(st) { return st >= 6 ? 2 : st >= 3 ? 1 : 0; },
  mk(cls, rank, used) { const keep = C; C = { nextSid: 1 + Math.floor(Math.random() * 1e6), day: 1 }; try { const s = makeSoldier(cls); for (let r = 2; r <= rank; r++) this.rankUp(s, r); if (!s.nick) s.nick = uniqueNick(used || []); const p = PAINTS[Settings.paint]; if (p && p.i) s.look.tint = p.i; s.hurt = 0; s.kills = 0; return s; } finally { C = keep; } },
  rankUp(s, r) { r = r || s.rank + 1; if (r > 6) return; s.rank = r; s.aim += 3; s.will += 4; if (r % 2 === 0) s.hp++; const ch = CLASSES[s.cls].tree[r - 2]; if (ch) s.perks.push(pick(ch)); },
  begin(kit, heat) { const K = KITS[kit], q = []; K.cls.forEach(c => q.push(this.mk(c, 1, q))); q.forEach((s, i) => { s.id = i + 1; }); this.S = { v: 1, kit, heat, stop: 1, squad: q, nid: 5, relics: [K.rel], score: 0, kills: 0, fallen: [], phase: 'route', draft: null, routes: null, extra: 0, rr: 2 }; this.roll(); this.save(); const r = this.rec(); r.runs = (r.runs || 0) + 1; this.setRec(r); Music.set('hq'); this.show(); },
  boss(st) { return st % 7 === 4 ? 'hunt' : st % 7 === 0 ? 'final' : null; },
  // the choices for the next stop
  roll() {
    const S = this.S, st = S.stop, boss = this.boss(st), f = st <= 7 ? RUN_FL[st - 1] : Math.min(10, st); const one = (type, bonus) => ({ type, biome: type === 'final' ? 'spire' : ['urban', 'rural', 'forest', 'industrial', 'desert', 'snow'][Math.floor(Math.random() * 6)], night: type !== 'final' && Math.random() < 0.22, name: 'Operation ' + pick(CODE_A) + ' ' + pick(CODE_B), bonus, f });
    if (boss) S.routes = [one(boss, st < RUN_LAST ? 'relic' : null)]; else { const T = shuffle(['purge', 'recover', 'sabotage', 'rescue', 'escort', 'uplink', 'holdout', 'intercept'].filter(t => st > 1 || !['escort', 'holdout', 'uplink', 'intercept'].includes(t))), hurt = S.squad.some(s => s.hurt > 0), Bn = shuffle(['train', 'relic', ...(S.squad.length < 6 ? ['recruit'] : []), ...(hurt || st > 1 ? ['heal'] : [])]); S.routes = [0, 1, 2].slice(0, 2 + (st > 1 ? 1 : 0)).map(i => one(T[i], Bn[i % Bn.length])); }
  },
  shelf(rare) { const S = this.S, l = Cmd.level(Cmd.get().xp), have = k => S.relics.filter(x => x === k).length; const pool = Object.keys(RELICS).filter(k => (RELICS[k].lv || 1) <= l && (RELICS[k].st ? have(k) < 3 : !have(k))), out = []; while (out.length < 3 && pool.length) { const w = k => { const r = RELICS[k].r || 0; return rare ? [0.4, 2.2, 1.6][r] : [1.5, 0.9, 0.35][r]; }; let r = Math.random() * pool.reduce((s, k) => s + w(k), 0), i = 0; while (i < pool.length - 1 && (r -= w(pool[i])) > 0) i++; out.push(pool.splice(i, 1)[0]); } return out; },
  go(i) {
    const S = this.S, r = S.routes[i]; if (!r) return; S.pick = i; S.phase = 'battle'; this.save(); const st = S.stop, h = S.heat; Game.skirmish = true;
    const size = r.type === 'final' ? 38 : 30 + Math.min(6, Math.floor(st / 2) * 2), m = { id: 0, type: r.type, region: 'gulf', biome: r.biome, name: `${r.name}`, diff: 2, fl: r.f, size, pods: (r.type === 'final' ? 3 : r.type === 'hunt' ? 1 : ['uplink', 'holdout'].includes(r.type) ? 2 : st < 2 ? 2 : 3 + (st > 7 ? 1 : 0)) + (h >= 4 ? 1 : 0), rewards: {}, vipName: randName(), night: r.night, run: st, herald: r.type === 'hunt' ? 'Herald ' + pick(HERALD_TITLES) : null };
    if (r.type === 'hunt') m.heraldKind = heraldKindFor(r.f); const mods = []; if (h >= 1) mods.push('veteran'); if (h >= 2) mods.push('carapace'); const bm = []; if (h >= 3) bm.push('swift'); if (h >= 5) bm.push('elites');
    Game.launch(m, S.squad, { diff: 'normal', weaponTier: this.tier(st), armorTier: this.tier(st), fl: r.f, mods, bmods: bm });
  },
  // a run battle has ended
  finish(res) {
    const S = this.load(); if (!S) return null; const st = S.stop, units = B ? B.units.filter(u => u.kind === 'soldier') : []; S.kills += res.kills || 0; const G = Play.last, add = res.win ? st * 100 + (res.kills || 0) * 10 + ({ S: 150, A: 90, B: 40 }[G && G.g] || 0) : (res.kills || 0) * 10, pts = Math.round(add * (1 + S.heat * 0.25)); S.score += pts;
    for (const s of S.squad.slice()) { const u = units.find(x => x.sid === s.id); if (!u) continue; s.kills = (s.kills || 0) + (u.kills || 0); if (!u.alive) { S.squad.splice(S.squad.indexOf(s), 1); S.fallen.push(s.nick || s.name); } else s.hurt = Math.floor((u.maxHp - u.hp) * 0.5); }
    const out = { win: res.win, pts, stop: st, over: false, best: false, bonus: null }; const rec = this.rec();
    if (!res.win || !S.squad.length) { out.over = true; S.phase = 'over'; S.won = false; }
    else { const b = S.routes[S.pick || 0].bonus; out.bonus = b; if (b === 'heal') S.squad.forEach(s => { s.hurt = 0; }); if (b === 'train') S.squad.forEach(s => this.rankUp(s)); if (b === 'recruit' && S.squad.length < 6) { const n = this.mk(pick(CLASS_KEYS), Math.max(1, Math.min(6, Math.round(S.squad.reduce((a, s) => a + s.rank, 0) / S.squad.length))), S.squad); n.id = S.nid++; S.squad.push(n); out.rec = n; } S.extra = b === 'relic' ? 1 : 0; if (st === RUN_LAST && !S.beat) { S.beat = true; out.clear = true; if ((rec.heat || 0) < HEAT.length - 1 && S.heat >= (rec.heat || 0)) rec.heat = (rec.heat || 0) + 1; rec.wins = (rec.wins || 0) + 1; } if (st % 2 === 0) S.squad.forEach(s => this.rankUp(s)); S.stop++; S.phase = 'draft'; S.draft = this.shelf(false); S.rr = Math.max(S.rr, 1); this.roll(); }
    if (S.score > (rec.best || 0)) { rec.best = S.score; out.best = true; } rec.far = Math.max(rec.far || 0, res.win ? st : st - 1); this.setRec(rec); this.save(); return out;
  },
  take(k) { const S = this.S; S.relics.push(k); SFX.play('relic'); if (S.extra) { S.extra = 0; S.draft = this.shelf(true); S.rare = true; } else { S.draft = null; S.rare = false; S.phase = 'route'; } this.save(); this.show(true); },
  end() { this.S = null; this.save(); clearBattleSave('skirmish'); Game.menu(); },
  // ----- the screen between battles -----
  unit(s) { const S = this.S, t = this.tier(S.stop), b = B; B = null; const sk = Game.skirmish; Game.skirmish = true; try { const u = soldierUnit(s, { armorTier: t, weaponTier: t, diff: 'normal' }); this.apply(u); return u; } finally { B = b; Game.skirmish = sk; } },
  apply(u) { const S = this.S; for (const k of S.relics) { const R0 = RELICS[k]; if (R0 && R0.u) R0.u(u); } const s = S.squad.find(x => x.id === u.sid); if (s && s.hurt) u.hp = Math.max(1, u.maxHp - s.hurt); },
  strip(L) { const n = {}; L.forEach(k => { n[k] = (n[k] || 0) + 1; }); return Object.keys(n).filter(k => RELICS[k]).map(k => { const r = RELICS[k]; return `<span class="rl" style="--pc:${r.c}" data-tip="${esc(r.name)}: ${esc(r.d)}">${ico(r.g, 'medal', { s: 30, color: r.c, badge: n[k] > 1 ? '×' + n[k] : '' })}</span>`; }).join(''); },
  show(soft) {
    const S = this.load(); if (!S) { Menu.open('run'); return; } if (Game.cur !== 'run') Game.screen('run'); Music.set('hq'); if (Ambience.args === null || Game.cur !== 'run') Ambience.start('base', false, 'clear'); const box = $('#runBox'), st = S.stop, U = S.squad.map(s => this.unit(s));
    const track = Array.from({ length: Math.max(RUN_LAST, st) }, (_, i) => i + 1).slice(-9).map(n => `<li class="${n < st ? 'done' : n === st ? 'now' : ''} ${this.boss(n) ? 'boss' : ''}"><i>${n < st ? '✓' : this.boss(n) === 'final' ? ico('t-decrypt', 'medal', { s: 22, color: '#ff8ee0' }) : this.boss(n) ? ico('pp-fang', 'medal', { s: 22, color: '#ff9a5c' }) : n}</i></li>`).join('');
    let mid = ''; if (S.phase === 'draft' && S.draft && S.draft.length) mid = `<div class="runQ"><h1>${S.rare ? 'From the black locker' : 'Choose an upgrade'}</h1><p>It lasts for the rest of the run and works on the whole squad.</p></div><div class="cards">${S.draft.map((k, i) => { const r = RELICS[k]; return `<button type="button" class="pcard tall r${r.r || 0}" data-relic="${k}" style="--pc:${r.c};--i:${i}">${ico(r.g, 'medal', { s: 58, color: r.c })}<b>${esc(r.name)}</b><span>${esc(r.d)}</span><em>${['Common', 'Rare', 'Legendary'][r.r || 0]}</em></button>`; }).join('')}</div>${S.rr > 0 ? `<button type="button" class="reroll" id="runRR">Swap these three · ${S.rr} left</button>` : ''}`;
    else mid = `<div class="runQ"><h1>${this.boss(st) === 'final' ? 'The Spire is ahead' : this.boss(st) ? 'A Herald blocks the road' : 'Choose the next stop'}</h1><p>${this.boss(st) ? 'There is no way around this one.' : 'Win it to collect what is there, then draft an upgrade.'}</p></div><div class="cards">${S.routes.map((r, i) => { const b = BONUS[r.bonus], T = MISSION_TYPES[r.type]; return `<button type="button" class="pcard route ${this.boss(st) ? 'boss' : ''}" data-route="${i}" style="--pc:${b ? b.c : '#ff8ee0'};--i:${i}"><span class="rtB bi-${r.biome}"></span><span class="tag t-${r.type}">${T.name}</span><b>${esc(r.type === 'final' ? 'Silence the Spire' : r.name)}</b><span>${BIOME_NAMES[r.biome]}${r.night ? ' · Night' : ''} · Threat ${r.f}</span><span class="obj">${esc(T.obj)}</span>${b ? `<div class="bon">${ico(b.g, 'medal', { s: 34, color: b.c })}<div><b>${b.n}</b><small>${b.d}</small></div></div>` : '<div class="bon"><div><b>End of the road</b><small>Win here and the run is beaten. You can keep going after it.</small></div></div>'}</button>`; }).join('')}</div>`;
    const live = Stage.show('run', U, { mode: 'line', cx: 0.5, biome: 'base', tag: '#runTags', dist: 1.34, up: -0.86, low: true });
    box.className = live ? 'live' : ''; box.innerHTML = `<header class="runTop"><button type="button" id="runX">Save and leave</button><div class="runN"><b>The Gauntlet</b><small>${esc(KITS[S.kit].name)}${S.heat ? ` · Heat ${S.heat}` : ''}</small></div><ol class="track">${track}</ol><div class="runS"><small>Score</small><b>${S.score.toLocaleString()}</b></div></header>
      <main class="runM ${soft ? 'soft' : ''}">${mid}</main><div class="runR"><small>Upgrades</small>${this.strip(S.relics)}</div>
      <div id="runTags">${U.map((u, i) => { const s = S.squad[i], c = CLASSES[s.cls]; return `<div class="sTag" data-tag="${u.sid}" style="--cc:${c.color}">${live ? '' : soldierPic(s, { s: 46 })}<b>${esc(s.nick || s.name)}</b><span>${RANK_SHORT[s.rank]} ${c.name}${s.kills ? ` · ${s.kills} kill${s.kills === 1 ? '' : 's'}` : ''}</span><i class="${u.hp < u.maxHp * 0.5 ? 'low' : ''}"><u style="width:${u.hp / u.maxHp * 100}%"></u></i><small>${u.hp}/${u.maxHp} HP</small></div>`; }).join('')}</div>`;
    $('#runX').onclick = () => { this.save(); Game.menu(); }; $$('[data-relic]', box).forEach(b => b.onclick = () => this.take(b.dataset.relic)); $$('[data-route]', box).forEach(b => b.onclick = () => this.go(+b.dataset.route)); if ($('#runRR')) $('#runRR').onclick = () => { S.rr--; S.draft = this.shelf(!!S.rare); this.save(); SFX.play('card'); this.show(); };
    if (!soft) $$('.pcard', box).forEach((b, i) => SFX.play('card', { delay: 0.12 + i * 0.09, rate: 1 + i * 0.05 }));
  },
  // ----- the setup page in the title menu -----
  setup(el) {
    const S = this.load(), r = this.rec(), l = Cmd.level(Cmd.get().xp); this.pk = this.pk && (KITS[this.pk].lv || 1) <= l ? this.pk : 'mix'; this.ph = Math.min(this.ph === undefined ? 0 : this.ph, r.heat || 0);
    if (S && S.phase === 'over') { this.S = null; this.save(); this.setup(el); return; }
    el.innerHTML = `${S ? `<div class="runHold"><div><b>Run in progress</b><span>Stop ${S.stop} · ${S.squad.length} soldiers · ${S.relics.length} upgrades · ${S.score.toLocaleString()} points</span></div><button class="pri" id="rnGo" type="button">Continue the run</button><button id="rnEnd" type="button">Give it up</button></div>` : ''}
      <p class="lead">Seven battles, one squad. Wounds carry over and the dead stay dead, but every win lets you draft an upgrade for the whole squad and pick the road ahead. A Herald waits at stop four, the Spire at stop seven.</p>
      ${r.runs ? `<div class="stats wide">${[['Best score', (r.best || 0).toLocaleString()], ['Furthest stop', r.far || 0], ['Runs', r.runs || 0], ['Runs beaten', r.wins || 0]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>` : ''}
      <h3>Squad</h3><div class="kits">${Object.entries(KITS).map(([k, K]) => { const lk = (K.lv || 1) > l, R0 = RELICS[K.rel]; return `<button type="button" class="kitC ${this.pk === k ? 'on' : ''}" data-kit="${k}" ${lk ? 'disabled' : ''}><b>${K.name}</b><span>${lk ? `Reach commander level ${K.lv}` : K.d}</span><small>${K.cls.map(c => `<i style="--cc:${CLASSES[c].color}">${CLASSES[c].name}</i>`).join('')}</small><small>Starts with ${R0.name}: ${R0.d}</small></button>`; }).join('')}</div>
      <h3>Heat</h3><div class="heatR">${HEAT.map((t, i) => `<button type="button" data-heat="${i}" class="${this.ph === i ? 'on' : ''}" ${i > (r.heat || 0) ? 'disabled' : ''} data-tip="${esc(t)}">${i}</button>`).join('')}<span class="mut">${this.ph ? HEAT.slice(1, this.ph + 1).join('. ') + `. Score +${this.ph * 25}%.` : r.heat ? 'Standard rules.' : 'Beat a run to unlock tougher rules and higher scores.'}</span></div>
      <div class="row"><button class="pri big" id="rnNew" type="button">${S ? 'Start a new run' : 'Start the run'}</button></div>`;
    $$('[data-kit]', el).forEach(b => b.onclick = () => { this.pk = b.dataset.kit; SFX.play('sel'); this.setup(el); }); $$('[data-heat]', el).forEach(b => b.onclick = () => { this.ph = +b.dataset.heat; SFX.play('sel'); this.setup(el); });
    const start = () => { SFX.init(); clearBattleSave('skirmish'); this.begin(this.pk, this.ph); }; $('#rnNew').onclick = () => S ? Game.confirm('Start over? The run in progress will be lost.', () => { Game.closeModal(); start(); }) : start();
    if ($('#rnGo')) $('#rnGo').onclick = () => this.resume(); if ($('#rnEnd')) $('#rnEnd').onclick = () => Game.confirm('Give up this run?', () => { Game.closeModal(); this.S = null; this.save(); const b = readBattleSave('skirmish'); if (b && b.b && b.b.mission && b.b.mission.run) clearBattleSave('skirmish'); this.setup(el); Menu.renderNav(); });
  },
  resume() { SFX.init(); const S = this.load(); if (!S) return; const b = S.phase === 'battle' ? readBattleSave('skirmish') : null; if (b && b.b && b.b.mission && b.b.mission.run) { Game.resumeBattle(b); return; } if (S.phase === 'battle') { S.phase = 'route'; this.save(); } this.show(); },
};
{
  const sb = startBattle, sp = startPlayerTurn, kl = kill, be = Game.onBattleEnd;
  startBattle = function (m, roster, ctx) { const r = sb(m, roster, ctx); if (B && m.run && Run.S) { B.relics = Run.S.relics.slice(); for (const u of B.units) if (u.kind === 'soldier') Run.apply(u); for (const k of B.relics) if (RELICS[k] && RELICS[k].start) RELICS[k].start(); computeVis(); } return r; };
  startPlayerTurn = async function () { const r = await sp(); if (B && B.relics && !B.over) { for (const k of B.relics) { const D = RELICS[k]; if (D && D.turn) for (const u of B.units) if (u.kind === 'soldier' && u.alive && !u.gone) D.turn(u); } B.ver++; if (Game.cur === 'tac') UI.refresh(); saveBattle(); } return r; };
  kill = function (u, src) { const was = !!B && u.alive; kl(u, src); if (!was || !B || !B.relics || u.team !== 'e' || !src || src.team !== 'p' || src.kind !== 'soldier' || !src.alive) return; for (const k of B.relics) if (RELICS[k] && RELICS[k].kill) RELICS[k].kill(src, u); };
  Game.onBattleEnd = function (res) { if (res.mission.run) Run.load(); return be.call(this, res); };
}
