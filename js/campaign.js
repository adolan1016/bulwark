'use strict';
// ---------- Campaign: time, missions, research, engineering, soldiers ----------
let C = null;
const SLOT_KEYS = ['bulwark_slot_1', 'bulwark_slot_2', 'bulwark_slot_3'];
let curSlot = 0;

function randName() { return pick(FIRST) + ' ' + pick(LAST); }
function uniqueNick(list) { const used = new Set((list || []).map(s => s.nick).filter(Boolean)); const free = NICKS.filter(n => !used.has(n)); return pick(free.length ? free : NICKS); }
function makeSoldier(cls) {
  const s = { id: C.nextSid++, name: randName(), nick: '', rank: 0, cls: 'recruit', xp: 0, kills: 0, missions: 0,
    hp: 6, aim: 63 + ri(-4, 6), will: 40 + ri(-6, 10), perks: [], items: ['frag', 'medkit'], wound: 0, skin: pick(SKINS), joined: C.day, pending: false };
  for (let k = 0; k < 12 && C.roster && C.roster.some(o => o.name.split(' ')[0] === s.name.split(' ')[0]); k++) s.name = randName();
  s.look = randomLook(s.skin); s.bio = randomBio(); s.mods = {};
  if (cls) { s.rank = 1; assignClass(s, cls); }
  return s;
}
function randomLook(skin) { const r = rnd(); return { skin: skin || pick(SKINS), head: r < 0.5 ? 0 : r < 0.72 ? 1 : r < 0.88 ? 3 : 2, hair: ri(0, LOOK.hair.length - 1), tint: 0, accent: 0 }; }
function randomBio() { return `${pick(BIO_JOB)} from ${pick(REGIONS).name}. ${pick(BIO_QUIRK)}`; }
// older saves: soldiers without a look, bio or attachment slots get them here
function soldierLook(s) { return s.look || { skin: s.skin || SKINS[0], head: 0, hair: ((s.id || 1) * 7) % LOOK.hair.length, tint: 0, accent: 0 }; }
function fixSoldier(s) { if (!s.look) s.look = soldierLook(s); if (typeof s.bio !== 'string') s.bio = randomBio(); if (!s.mods || typeof s.mods !== 'object') s.mods = {}; return s; }
function attachUnlocked(id) { const a = ATTACH[id]; return !!a && (!a.tech || C.research.done.includes(a.tech)); }
function attachStock(id) { return (C.astock && C.astock[id]) || 0; }
function attachFitted(id, except) { let n = 0; for (const s of C.roster) if (s !== except && s.mods) for (const k in s.mods) if (s.mods[k] === id) n++; return n; }
// bonds and traits
const bondKey = (a, b) => a < b ? a + '-' + b : b + '-' + a;
function bondLevel(n) { let lv = 0; for (let i = 1; i < BOND_LV.length; i++) if (n >= BOND_LV[i]) lv = i; return lv; }
function bestBond(s) {
  if (!C || !C.bonds || !Array.isArray(C.roster)) return null; let best = null;
  for (const o of C.roster) { if (o.id === s.id) continue; const n = C.bonds[bondKey(s.id, o.id)] || 0; if (n >= BOND_LV[1] && (!best || n > best.n)) best = { sid: o.id, n, lv: bondLevel(n), name: o.nick || o.name.split(' ')[0] }; }
  return best;
}
function grantTrait(s, t, got) { s.ptraits = s.ptraits || []; if (s.ptraits.includes(t) || s.ptraits.length >= 3) return; s.ptraits.push(t); got.push(t); }
function assignClass(s, cls) {
  const c = CLASSES[cls]; s.cls = cls;
  s.hp += c.hp || 0; s.aim += c.aim || 0; s.will += c.will || 0;
  if (c.base && !s.perks.includes(c.base)) s.perks.push(c.base);
}
function newCampaign(diff, o = {}) {
  const df = DIFFS[diff];
  curSlot = o.slot || 0;
  C = {
    commander: o.commander || 'Director', tips: o.tips !== false, tipsSeen: {}, slot: curSlot,
    ironman: !!o.ironman, bmods: Array.isArray(o.bmods) ? o.bmods.slice() : [], story: { i: 0, done: {} },
    v: 1, diff, day: 1, credits: df.credits, alloy: 15, cores: 1, intel: 20, chorus: 10,
    regions: REGIONS.map(r => ({ id: r.id, unrest: ri(0, 2), lost: false })),
    roster: [], nextSid: 1, research: { done: [], cur: null, prog: {} }, corpses: {}, stock: {}, astock: { reflex: 1, drum: 1 },
    weaponTier: 0, armorTier: 0, projects: [], facilities: [null, null, null, null, null, null], build: null,
    missions: [], seq: 1, nextMission: 4, log: [], stats: { missions: 0, wins: 0, kills: 0, lost: 0 }, memorial: [], flags: {},
    jamDay: -99, cacheDay: -99,
  };
  if (o.squad === 'recruits') { for (let i = 0; i < 6; i++) C.roster.push(makeSoldier()); C.credits += 60; }
  else { for (const c of CLASS_KEYS) C.roster.push(makeSoldier(c)); C.roster.push(makeSoldier()); }
  // first operation is a gentle purge close to home
  const m = makeMission('purge', 'gulf', { diff: 1, expires: 12, first: true });
  m.pods = 2; m.size = 34; C.missions.push(m);
  clog('Ironroot Command is online. The first Choir nest has been located on the Gulf Coast.');
  saveGame();
}
function clog(t) { C.log.unshift({ day: C.day, t }); if (C.log.length > 80) C.log.pop(); }
function migrateSaves() {
  try { const old = localStorage.getItem('bulwark_save_v1'); if (old) { if (!localStorage.getItem(SLOT_KEYS[0])) localStorage.setItem(SLOT_KEYS[0], old); localStorage.removeItem('bulwark_save_v1'); } } catch (e) { /* storage unavailable */ }
}
function readSlot(i) { try { const s = localStorage.getItem(SLOT_KEYS[i]); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function saveGame() { if (!C || !Array.isArray(C.roster)) return; if (!saveGame._p && typeof Backup !== 'undefined') { saveGame._p = true; Backup.protect(); } C.savedAt = Date.now(); C.slot = curSlot; try { localStorage.setItem(SLOT_KEYS[curSlot], JSON.stringify(C)); } catch (e) { /* storage unavailable */ } }
function loadGame(i) {
  const d = readSlot(i); if (!d) return false;
  C = d; curSlot = i; C.commander = C.commander || 'Director'; if (C.tips === undefined) C.tips = false; C.tipsSeen = C.tipsSeen || {};
  C.astock = C.astock || {}; if (Array.isArray(C.roster)) C.roster.forEach(fixSoldier);
  C.story = C.story || { i: 0, done: {} }; C.bmods = Array.isArray(C.bmods) ? C.bmods : []; C.flags = C.flags || {};
  return true;
}
function hasSave() { return latestSlot() >= 0; }
function latestSlot() { let best = -1, t = -1; for (let i = 0; i < SLOT_KEYS.length; i++) { const d = readSlot(i); if (d && (+d.savedAt || 0) >= t) { t = +d.savedAt || 0; best = i; } } return best; }
function deleteSave(i = curSlot) { try { localStorage.removeItem(SLOT_KEYS[i]); } catch (e) { /* ignore */ } }
function exportCode(i) { try { const s = localStorage.getItem(SLOT_KEYS[i]); return s ? 'BULWARK1:' + btoa(unescape(encodeURIComponent(s))) : ''; } catch (e) { return ''; } }
function importCode(txt, i) {
  txt = String(txt || '').trim();
  const json = txt.startsWith('BULWARK1:') ? decodeURIComponent(escape(atob(txt.slice(9).replace(/\s+/g, '')))) : txt;
  const d = JSON.parse(json);
  if (!d || typeof d !== 'object' || !Array.isArray(d.roster) || typeof d.day !== 'number' || !Array.isArray(d.regions)) throw new Error('Not a Bulwark save');
  localStorage.setItem(SLOT_KEYS[i], JSON.stringify(d));
  clearBattleSave(i);
}

function fl() { return clamp(1 + Math.floor(C.day / 14) + Math.floor(C.chorus / 34), 1, 10); }
function facCount(t) { return C.facilities.filter(f => f && f.type === t && f.done).length; }
function squadSize() { return Math.min(6, 4 + facCount('uplink')); }
function researchRate() { return (1 + 0.5 * facCount('lab')) * (C.flags && C.flags.fastResearch ? 1.15 : 1); }
function costMul() { return (facCount('foundry') ? 0.75 : 1) * (C.flags && C.flags.fabricator ? 0.85 : 1); }
function scaledCost(cost) { const m = costMul(); const o = {}; for (const k in cost) o[k] = k === 'intel' ? cost[k] : Math.ceil(cost[k] * m); return o; }
function canAfford(cost) { for (const k in cost) if ((C[k] || 0) < cost[k]) return false; return true; }
function pay(cost) { for (const k in cost) C[k] -= cost[k]; }
function costStr(cost) { return Object.entries(cost).map(([k, v]) => `${v} ${RES_NAMES[k]}`).join(' · '); }
function regionById(id) { return REGIONS.find(r => r.id === id); }
function regionName(id) { return id === 'spire' ? 'The Spire' : id === 'ironroot' ? 'Ironroot Command' : (regionById(id) || { name: 'Unknown region' }).name; }
// ----- monthly Choir plans -----
function activePlans() { return C && Array.isArray(C.plans) ? C.plans.filter(pl => !pl.countered).map(pl => pl.id) : []; }
function rollPlans() { return shuffle(Object.keys(PLANS)).slice(0, 2).map(id => ({ id, countered: false })); }
function counterPlan(id) {
  const pl = (C.plans || []).find(x => x.id === id && !x.countered); if (!pl) return false;
  const cost = PLANS[id].cost; if (C.intel < cost) return false;
  C.intel -= cost; pl.countered = true; clog(`Intel spent countering ${PLANS[id].name}.`); saveGame(); return true;
}
function regionState(id) { return C.regions.find(r => r.id === id); }
function heldRegions() { return C.regions.filter(r => !r.lost); }

function makeMission(type, region, o = {}) {
  const reg = regionById(region) || { name: 'Unknown', biome: 'urban' };
  const diff = o.diff || (rnd() < 0.5 ? 1 : rnd() < 0.7 ? 2 : 3);
  const f = C ? fl() : 1;
  const size = type === 'final' ? 48 : type === 'defense' ? 40 : 34 + diff * 4;
  const m = {
    id: C.seq++, type, region, biome: type === 'final' ? 'spire' : type === 'defense' ? 'base' : (rnd() < 0.7 ? reg.biome : pick(['urban', 'rural', 'forest', 'industrial', 'desert'])),
    name: 'Operation ' + pick(CODE_A) + ' ' + pick(CODE_B), diff, fl: f, size,
    pods: type === 'final' ? 6 : type === 'defense' ? 3 : 2 + diff + Math.floor((size - 36) / 8) + (f >= 6 ? 1 : 0),
    expires: o.expires ?? Math.max(2, ri(5, 8) + (facCount('relay') ? 2 : 0) + (C.flags && C.flags.maps ? 2 : 0) - (activePlans().includes('blackout') ? 2 : 0)), batch: o.batch || 0,
    vipName: type === 'rescue' ? randName() : null,
    night: !['final', 'defense'].includes(type) && !o.first && rnd() < 0.25,
  };
  const mult = [0, 1, 1.4, 1.9][diff];
  m.rewards = {
    credits: Math.round((type === 'recover' ? 50 : 35) * mult + f * 4),
    alloy: Math.round((type === 'purge' ? 10 : 6) * mult),
    cores: type === 'final' ? 0 : Math.round((f >= 3 ? 1 : 0) + (diff - 1) * 0.6 + (type === 'sabotage' ? 1 : 0)),
    intel: Math.round((type === 'recover' ? 25 : 10) * mult),
  };
  if (type === 'sabotage') m.rewards.chorus = 5 + diff;
  if (type === 'rescue') m.rewards.recruit = 1;
  if (type === 'escort') { m.rewards.credits = Math.round(m.rewards.credits * 1.4); m.rewards.alloy += 6; m.rewards.cores += 1; }
  if (type === 'defense') m.rewards = { credits: 60, alloy: 20, cores: 2 };
  if (m.night) { m.rewards.credits = Math.round(m.rewards.credits * 1.25); m.rewards.intel = Math.round((m.rewards.intel || 0) * 1.25); }
  if (type === 'final') m.rewards = {};
  return m;
}
// a Herald hunt: a named boss operation each month
function makeHunt() {
  const held = heldRegions(); if (!held.length) return null;
  const m = makeMission('hunt', pick(held).id, { diff: 2, expires: 10 });
  m.herald = 'Herald ' + pick(HERALD_TITLES); m.heraldKind = heraldKindFor(fl()); m.name = 'Hunt: ' + m.herald; m.pods = 2 + (fl() >= 6 ? 1 : 0);
  m.rewards = { credits: 80 + fl() * 6, alloy: 15, cores: 3, intel: 20, chorus: 4 };
  return m;
}
// the story moves on once the day comes and the last chapter is resolved
function storyTick(ev) {
  C.story = C.story || { i: 0, done: {} };
  if (C.missions.some(m => m.story)) return;
  const st = STORY[C.story.i]; if (!st || C.day < st.day) return;
  const held = heldRegions(); if (!held.length) return;
  const reg = held.find(r => r.id === st.region) || pick(held);
  const m = makeMission(st.type, reg.id, { diff: 2, expires: 999, first: true });
  m.story = st.id; m.name = st.name; m.brief = st.brief; m.speaker = st.speaker; m.prize = st.prize; m.rewards = { ...st.rewards }; m.night = !!st.night;
  if (st.vip) m.vipName = st.vip; if (st.herald) { m.herald = st.herald; m.heraldKind = st.heraldKind; m.pods = 3; }
  C.missions.push(m);
  ev.push({ title: `Story · ${st.name}`, text: `${st.speaker}: “${st.brief}”`, kind: 'story' });
  clog(`Story operation available: ${st.name}.`);
}
function applyStoryChoice(st, i) {
  const c = st.choices[i]; C.story.choice = C.story.choice || {}; C.story.choice[st.id] = i; C.story.pending = null; C.flags = C.flags || {};
  const calm = () => { for (const r of C.regions) if (!r.lost) r.unrest = Math.max(0, r.unrest - 1); };
  switch (c.fx) {
    case 'research': C.flags.fastResearch = true; break;
    case 'broadcast': calm(); C.chorus = Math.max(0, C.chorus - 3); C.intel += 20; break;
    case 'maps': C.flags.maps = true; for (const m of C.missions) if (!m.story && m.type !== 'final' && m.type !== 'defense') m.expires += 2; break;
    case 'vance': { const s = makeSoldier('marksman'); s.name = 'Teodor Vance'; s.rank = 2; s.aim += 3; s.will += 4; s.perks.push(pick(CLASSES.marksman.tree[0])); s.ptraits = ['eagle']; s.bio = 'Drew the coalition\'s evacuation maps. Now he marks Choir drop zones through a scope.'; C.roster.push(s); C.intel += 20; break; }
    case 'quiet': C.chorus = Math.max(0, C.chorus - 8); calm(); break;
    case 'salvage': C.cores += 3; C.alloy += 30; C.chorus = Math.max(0, C.chorus - 4); break;
    case 'fabricator': C.flags.fabricator = true; break;
    case 'aid': C.flags.regionAid = true; calm(); break;
    case 'trace': { C.chorus = Math.max(0, C.chorus - 10); const t = TECHS.find(x => x.id === 'decrypt'); if (t && !C.research.done.includes('decrypt')) C.research.prog.decrypt = Math.max(C.research.prog.decrypt || 0, t.cost * 0.5); break; }
    case 'silence': C.chorus = Math.max(0, C.chorus - 18); break;
  }
  clog(`${st.name}: ${c.t}.`); saveGame();
}
function storyEffect(id, deb) {
  C.flags = C.flags || {};
  if (id === 'firstlight') C.flags.fastResearch = true;
  if (id === 'cartographer') { C.flags.maps = true; for (const m of C.missions) if (!m.story && m.type !== 'final' && m.type !== 'defense') m.expires += 2; }
  if (id === 'quiet') { C.chorus = Math.max(0, C.chorus - 8); deb.chorus = (deb.chorus || 0) - 8; for (const r of C.regions) if (!r.lost) r.unrest = Math.max(0, r.unrest - 1); }
  if (id === 'lifeline') C.flags.fabricator = true;
  if (id === 'choirmaster') { C.chorus = Math.max(0, C.chorus - 10); deb.chorus = (deb.chorus || 0) - 10; const t = TECHS.find(x => x.id === 'decrypt'); if (t && !C.research.done.includes('decrypt')) C.research.prog.decrypt = Math.max(C.research.prog.decrypt || 0, t.cost * 0.5); }
}
function spawnMissionBatch() {
  const held = heldRegions(); if (!held.length) return [];
  const n = rnd() < 0.55 ? 1 : rnd() < 0.75 ? 2 : 3;
  const regs = shuffle(held.slice()).slice(0, n);
  const batch = C.seq;
  const out = [];
  for (const r of regs) {
    const w = { purge: 3, recover: 2.5, rescue: 2, sabotage: C.chorus >= 18 ? 3 : 1, escort: C.day >= 8 ? 2 : 0 };
    const m = makeMission(wpick(w), r.id, { batch: n > 1 ? batch : 0 });
    C.missions.push(m); out.push(m);
  }
  return out;
}

// returns list of events {title, text, kind, stop}
function tickDay() {
  const ev = [];
  C.day++;
  const df = DIFFS[C.diff];
  // research
  const r = C.research;
  if (r.cur) {
    r.prog[r.cur] = (r.prog[r.cur] || 0) + researchRate();
    const tech = TECHS.find(t => t.id === r.cur);
    if (r.prog[r.cur] >= tech.cost) {
      r.done.push(tech.id); r.cur = null;
      if (r.done.length >= 12 && typeof Ach !== 'undefined') Ach.unlock('researcher');
      ev.push({ title: 'Research complete', text: `${tech.name}. ${techUnlockText(tech)}`, kind: 'good', icon: techIcon(tech.id, { s: 56 }) });
      clog(`Research complete: ${tech.name}.`);
      if (tech.id === 'decrypt') {
        C.flags.spire = true;
        C.missions.push(makeMission('final', 'spire', { diff: 3, expires: 999 }));
        ev.push({ title: 'The Spire is found', text: 'Signal Decryption has traced the Chorus to a single structure. The final operation, Silence the Spire, is ready whenever you are.', kind: 'story' });
      }
    }
  }
  // construction
  if (C.build) {
    C.build.days--;
    if (C.build.days <= 0) {
      const f = C.facilities[C.build.slot]; f.done = true;
      ev.push({ title: 'Construction complete', text: `${FACILITIES[f.type].name}: ${FACILITIES[f.type].desc}`, kind: 'good', icon: facIcon(f.type, { s: 56 }) });
      clog(`Built ${FACILITIES[f.type].name}.`); C.build = null;
    }
  }
  // wounds
  const heal = facCount('infirmary') ? 2 : 1;
  for (const s of C.roster) if (s.wound > 0) { s.wound = Math.max(0, s.wound - heal); }
  // missions expire
  for (const m of C.missions.slice()) {
    if (m.type === 'final' || m.type === 'defense' || m.story) continue;
    m.expires--;
    if (m.expires <= 0) {
      C.missions.splice(C.missions.indexOf(m), 1);
      const rs = regionState(m.region); if (rs) rs.unrest = Math.min(5, rs.unrest + (m.type === 'hunt' ? 2 : 1));
      C.chorus = Math.min(100, C.chorus + (m.type === 'hunt' ? 5 : 1));
      ev.push({ title: m.type === 'hunt' ? 'The Herald rallies' : 'Operation missed', text: m.type === 'hunt' ? `${m.herald} was left to rally ${regionName(m.region)}. Unrest there and the Chorus both climb.` : `${m.name} in ${regionName(m.region)} went unanswered. Unrest rises there.`, kind: 'bad' });
      clog(`${m.name} expired in ${regionName(m.region)}.`);
    }
  }
  // the Chorus grows
  if (C.day % 5 === 0) C.chorus = Math.min(100, C.chorus + Math.max(1, Math.round(df.chorus)) * (activePlans().includes('quickened') ? 2 : 1));
  // the Choir finds Ironroot: first around day 42 (sooner if the Chorus is loud), then roughly every 50 days
  if (!C.missions.some(m => m.type === 'defense') && C.day >= (C.nextAssault || 42) - (C.nextAssault ? 0 : Math.max(0, C.chorus - 40) / 2)) {
    const m = makeMission('defense', 'ironroot', { diff: 2, expires: 999 }); m.name = 'Ironroot Breach'; C.missions.push(m);
    C.nextAssault = C.day + 50;
    ev.push({ title: 'Ironroot is under attack', text: 'The Choir has traced the coalition to Ironroot. Deploy a squad to defend the reactor chamber. Time is frozen until you do.', kind: 'bad' });
    clog('The Choir assaulted Ironroot Command.');
  }
  // new missions
  if (C.day >= C.nextMission) {
    const ms = spawnMissionBatch();
    C.nextMission = C.day + ri(3, 6);
    if (ms.length) {
      const choice = ms.length > 1 ? ` Only one can be answered: the others will go dark once you deploy.` : '';
      ev.push({ title: ms.length > 1 ? 'Multiple Choir operations detected' : 'Choir activity detected', text: ms.map(m => `${MISSION_TYPES[m.type].name} in ${regionById(m.region).name}`).join(', ') + '.' + choice, kind: 'mission' });
    }
  }
  storyTick(ev);
  if (C.flags.spire && !C.flags.victory && !C.missions.some(m => m.type === 'final') && C.finalRetry && C.day >= C.finalRetry) {
    C.finalRetry = 0; C.missions.push(makeMission('final', 'spire', { diff: 3, expires: 999 }));
    ev.push({ title: 'The Spire is exposed again', text: 'The squad has regrouped. Silence the Spire is ready for another attempt.', kind: 'story' });
  }
  // month end
  if ((C.day - 1) % 30 === 0) {
    const held = heldRegions().length;
    const funding = 60 + held * 30 + (C.flags && C.flags.regionAid ? 30 : 0); const intel = Math.round(10 * (facCount('relay') ? 1.5 : 1));
    C.credits += funding; C.intel += intel; C.chorus = Math.min(100, C.chorus + Math.round(2 * df.chorus));
    C.plans = rollPlans();
    const hunt = makeHunt(); if (hunt) C.missions.push(hunt);
    ev.push({ title: `Month ${Math.floor((C.day - 1) / 30)} report`, text: `The coalition sends ${funding} credits (${held} regions still standing) and ${intel} intel. The Choir is planning ${C.plans.map(pl => PLANS[pl.id].name).join(' and ')} this month: counter them with intel in Operations.${hunt ? ` A Herald has come down in ${regionName(hunt.region)}: hunt it within 10 days, or the region rallies to it.` : ''}`, kind: 'report' });
    clog(`Monthly funding: ${funding} credits.`);
  }
  // regions fall
  for (const rs of C.regions) if (!rs.lost && rs.unrest >= 5) {
    rs.lost = true; C.chorus = Math.min(100, C.chorus + 8);
    ev.push({ title: `${regionById(rs.id).name} has fallen`, text: 'The region stops answering. Its funding is gone and the Chorus surges.', kind: 'bad' });
    clog(`${regionById(rs.id).name} has fallen to the Choir.`);
    C.missions = C.missions.filter(m => m.region !== rs.id || m.type === 'final');
  }
  // defeat
  const lost = C.regions.filter(r => r.lost).length;
  if (C.chorus >= 100 || lost >= 4) ev.push({ title: 'Defeat', kind: 'defeat', text: C.chorus >= 100 ? 'The Chorus is complete. Every receiver on Earth sings.' : 'Too many regions have fallen. The coalition dissolves.' });
  return ev;
}
function techUnlockText(t) {
  const items = Object.entries(ITEMS).filter(([, it]) => it.tech === t.id).map(([, it]) => it.name);
  const projs = Object.values(PROJECTS).filter(p => p.tech === t.id).map(p => p.name);
  const all = items.concat(projs);
  return all.length ? 'Now available in Engineering: ' + all.join(', ') + '.' : '';
}
function techAvailable(t) {
  if (C.research.done.includes(t.id)) return false;
  if (!t.req.every(r => C.research.done.includes(r))) return false;
  if (t.corpse && !(C.corpses[t.corpse] > 0) && !(C.research.prog[t.id] > 0)) return false;
  return true;
}
function startResearch(id) {
  const t = TECHS.find(x => x.id === id); if (!t || !techAvailable(t)) return false;
  if (!(C.research.prog[id] > 0)) {
    if (t.intel) { if (C.intel < t.intel) return false; C.intel -= t.intel; }
    if (t.corpse) C.corpses[t.corpse]--;
    C.research.prog[id] = 0.0001;
  }
  C.research.cur = id; saveGame(); return true;
}
function itemUnlocked(id) { const it = ITEMS[id]; return it.free || (it.tech && C.research.done.includes(it.tech)); }
function itemStock(id) { return ITEMS[id].free ? Infinity : (C.stock[id] || 0); }
function itemEquipped(id, except) { let n = 0; for (const s of C.roster) if (s !== except) for (const i of s.items) if (i === id) n++; return n; }

function missionRewardsText(m) {
  const r = m.rewards; const p = [];
  if (r.credits) p.push(`${r.credits} credits`); if (r.alloy) p.push(`${r.alloy} alloy`); if (r.cores) p.push(`${r.cores} echo core${r.cores > 1 ? 's' : ''}`); if (r.intel) p.push(`${r.intel} intel`);
  if (r.chorus) p.push(`Chorus −${r.chorus}`); if (r.recruit) p.push('a new soldier');
  return p.join(' · ');
}
function soldierReady(s) { return s.wound <= 0; }
function xpMul() { return facCount('hall') ? 1.5 : 1; }
function canPromote(s) { return s.rank < 6 && s.xp >= XP_REQ[s.rank + 1] && !s.pending; }

// apply a finished battle to the campaign; returns debrief info
function applyResult(res) {
  const m = C.missions.find(x => x.id === res.mission.id) || res.mission;
  const deb = { win: res.win, reason: res.reason, mission: m, rewards: {}, soldiers: [], corpses: res.corpses, newRecruit: null, chorus: 0, unrest: 0, victory: false };
  C.missions = C.missions.filter(x => x.id !== m.id);
  // the other operations in the same batch go dark
  if (m.batch) {
    for (const o of C.missions.filter(x => x.batch === m.batch)) {
      C.missions.splice(C.missions.indexOf(o), 1);
      const rs = regionState(o.region); if (rs) rs.unrest = Math.min(5, rs.unrest + 1);
      clog(`${o.name} in ${regionById(o.region).name} went unanswered.`);
    }
  }
  C.stats.missions++;
  const rs = regionState(m.region);
  if (res.win) {
    C.stats.wins++;
    for (const k of ['credits', 'alloy', 'cores', 'intel']) if (m.rewards[k]) { C[k] += m.rewards[k]; deb.rewards[k] = m.rewards[k]; }
    if (res.civSaved) { C.intel += res.civSaved * 10; deb.rewards.intel = (deb.rewards.intel || 0) + res.civSaved * 10; if (res.civSaved >= 2 && rs) rs.unrest = Math.max(0, rs.unrest - 1); }
    if (res.eliteKills) { C.alloy += res.eliteKills * 3; deb.rewards.alloy = (deb.rewards.alloy || 0) + res.eliteKills * 3; }
    if (m.rewards.chorus) { C.chorus = Math.max(0, C.chorus - m.rewards.chorus); deb.chorus = -m.rewards.chorus; }
    if (rs) { rs.unrest = Math.max(0, rs.unrest - 1); deb.unrest = -1; }
    for (const k in res.corpses) C.corpses[k] = (C.corpses[k] || 0) + res.corpses[k];
    if (m.rewards.recruit && res.vipSaved) {
      const s = makeSoldier(pick(CLASS_KEYS)); s.name = m.vipName || s.name; C.roster.push(s); deb.newRecruit = s;
    }
    if (m.type === 'final') { deb.victory = true; C.flags.victory = true; }
    if (m.type === 'defense') clog('Ironroot held.');
    clog(`${m.name}: success.`);
  } else {
    const ch = (res.abort ? 4 : 3) + (m.type === 'defense' ? 8 : 0); C.chorus = Math.min(100, C.chorus + ch); deb.chorus = ch;
    if (m.type === 'final') { C.finalRetry = C.day + 10; clog('The assault on the Spire failed. Bulwark regroups for another attempt.'); }
    if (m.type === 'defense') { const lostCr = Math.round(C.credits * 0.25); C.credits -= lostCr; deb.rewards.credits = -lostCr; clog(`Ironroot was overrun: ${lostCr} credits of supplies lost.`); }
    if (rs) { rs.unrest = Math.min(5, rs.unrest + 1); deb.unrest = 1; }
    clog(`${m.name}: failed. ${res.reason}`);
  }
  if (m.story) {
    const st = STORY.find(x => x.id === m.story);
    if (st) {
      C.story = C.story || { i: 0, done: {} }; C.story.done[st.id] = res.win ? 'win' : 'lose'; C.story.i = Math.max(C.story.i, STORY.indexOf(st) + 1);
      if (res.win) C.story.pending = st.id; else if (st.id === 'quiet') { C.chorus = Math.min(100, C.chorus + 4); deb.chorus = (deb.chorus || 0) + 4; }
      deb.story = { title: st.name, text: res.win ? st.win : st.lose, win: res.win };
      clog(`Story: ${st.name} ${res.win ? 'won' : 'lost'}.`);
      if (STORY.every(x => C.story.done[x.id] === 'win') && typeof Ach !== 'undefined') Ach.unlock('story');
    }
  }
  // bonds: everyone who came home together grows closer; losing a bonded comrade leaves a grudge
  C.bonds = C.bonds || {}; deb.bondUps = [];
  const home = res.soldiers.filter(r => r.alive).map(r => C.roster.find(x => x.id === r.sid)).filter(Boolean);
  for (let i = 0; i < home.length; i++) for (let j = i + 1; j < home.length; j++) {
    const k = bondKey(home[i].id, home[j].id); const before = bondLevel(C.bonds[k] || 0); C.bonds[k] = (C.bonds[k] || 0) + 1; const after = bondLevel(C.bonds[k]);
    if (after > before) deb.bondUps.push(`${home[i].nick || home[i].name.split(' ')[0]} and ${home[j].nick || home[j].name.split(' ')[0]} are now ${BOND_NAMES[after]}.`);
  }
  const grudges = new Map();
  for (const r of res.soldiers) if (!r.alive) for (const h of home) if (bondLevel(C.bonds[bondKey(r.sid, h.id)] || 0) >= 1) grudges.set(h.id, true);
  for (const r of res.soldiers) {
    const s = C.roster.find(x => x.id === r.sid); if (!s) continue;
    if (!r.alive) {
      C.roster.splice(C.roster.indexOf(s), 1); C.stats.lost++;
      C.memorial.push({ name: s.name, nick: s.nick, rank: RANKS[s.rank], cls: CLASSES[s.cls].name, clsKey: s.cls, look: soldierLook(s), bio: s.bio || '', kills: s.kills + r.kills, missions: s.missions + 1, day: C.day, op: m.name, medals: s.medals || {} });
      if (s.mods) for (const k in s.mods) if (s.mods[k]) C.astock[s.mods[k]] = Math.max(0, attachStock(s.mods[k]) - 1); // attachments are lost with the soldier
      deb.soldiers.push({ s, dead: true, kills: r.kills });
      clog(`${RANKS[s.rank]} ${s.name} was killed during ${m.name}.`);
      continue;
    }
    const before = s.rank; void before;
    const gain = Math.round(((res.win ? 1 : 0) + r.kills) * xpMul());
    s.xp += gain; s.kills += r.kills; s.missions++; C.stats.kills += r.kills;
    s.wound = r.dmg > 0 ? Math.ceil(r.dmg * 2.2) + ri(0, 2) : 0;
    if (s.rank >= 3 && !s.nick) s.nick = uniqueNick(C.roster);
    s.medals = s.medals || {}; const got = [];
    if (r.kills >= 3) got.push('ace'); if (r.longKill) got.push('eagle'); if (r.lowHp) got.push('iron'); if ((r.heals || 0) >= 8) got.push('angel'); if (s.missions === 10) got.push('ribbon');
    for (const g of got) s.medals[g] = (s.medals[g] || 0) + 1;
    const rec = s.rec = s.rec || {}; const tg = [];
    rec.longK = (rec.longK || 0) + (r.longKills || 0); rec.closeK = (rec.closeK || 0) + (r.closeKills || 0); rec.healed = (rec.healed || 0) + (r.heals || 0);
    if (res.win && res.night) rec.nightW = (rec.nightW || 0) + 1; if ((r.dmg || 0) >= 5) rec.hard = (rec.hard || 0) + 1;
    if (r.lowHp) grantTrait(s, 'steady', tg); if (r.shaken) grantTrait(s, 'jumpy', tg);
    if (rec.longK >= 3) grantTrait(s, 'eagle', tg); if (rec.closeK >= 4) grantTrait(s, 'brawler', tg); if (rec.healed >= 15) grantTrait(s, 'caretaker', tg);
    if (rec.nightW >= 3) grantTrait(s, 'nightowl', tg); if (rec.hard >= 3) grantTrait(s, 'thick', tg); if (grudges.has(s.id)) grantTrait(s, 'grudge', tg);
    deb.soldiers.push({ s, dead: false, kills: r.kills, xp: gain, wound: s.wound, promo: canPromote(s), medals: got, traits: tg });
  }
  return deb;
}
function promote(s) {
  if (!canPromote(s)) return null;
  s.rank++;
  if (s.rank === 6 && typeof Ach !== 'undefined') Ach.unlock('major');
  s.aim += 3; s.will += 4; if (s.rank % 2 === 0) s.hp += 1;
  if (s.rank === 1) return 'class';
  if (s.rank >= 3 && !s.nick) s.nick = uniqueNick(C.roster);
  return 'perk';
}
function perkChoices(s) { const c = CLASSES[s.cls]; if (!c.tree.length || s.rank < 2) return null; return c.tree[s.rank - 2]; }
function needsPerkPick(s) { const ch = perkChoices(s); return !!(ch && !ch.some(p => s.perks.includes(p))); }
