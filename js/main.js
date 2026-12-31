'use strict';
// ---------- Game shell: screens, dialogs, flow between HQ and battle ----------
const Game = {
  cur: 'menu', skirmish: false, _modalClose: null, squadPick: [],

  screen(id) {
    this.cur = id;
    if (typeof Music !== 'undefined' && id !== 'tac') Music.set('calm');
    if (id !== 'tac' && typeof Ambience !== 'undefined') Ambience.stop();
    $$('.screen').forEach(s => s.classList.toggle('on', s.id === 'scr-' + id));
    hideTip();
  },
  modalOpen() { return !$('#modal').classList.contains('hidden'); },
  modal(html, actions = {}, onClose) {
    const m = $('#modal'), box = $('#mBox');
    box.innerHTML = html; m.classList.remove('hidden');
    this._modalClose = onClose || null;
    $$('[data-x]', box).forEach(b => b.onclick = () => { SFX.play('click'); const f = actions[b.dataset.x]; if (f) f(); });
    const first = $('button.pri', box) || $('button', box); if (first) first.focus();
  },
  closeModal() { $('#modal').classList.add('hidden'); $('#mBox').innerHTML = ''; $('#mBox').className = 'mBox'; const f = this._modalClose; this._modalClose = null; if (f) f(); },
  confirm(text, yes) {
    this.modal(`<h2>Confirm</h2><p>${esc(text)}</p><div class="row"><button data-x="no">Cancel</button><button class="pri dangerBtn" data-x="yes">Yes</button></div>`, { no: () => this.closeModal(), yes });
  },
  prompt(title, val, done) {
    this.modal(`<h2>${esc(title)}</h2><form id="pf"><input id="pin" maxlength="28" value="${esc(val)}" autocomplete="off"><div class="row"><button type="button" data-x="no">Cancel</button><button class="pri" type="submit">Save</button></div></form>`, { no: () => this.closeModal() });
    const inp = $('#pin'); inp.focus(); inp.select();
    $('#pf').onsubmit = e => { e.preventDefault(); const v = inp.value; this.closeModal(); done(v); };
  },
  help() { this.viewModal('help'); },
  settings() { this.viewModal('settings'); },
  viewModal(v) {
    this.modal(`<div class="mvHead"><h2>${esc(TITLES[v])}</h2><button data-x="close">Close</button></div><div id="mvBody" class="mvBody"></div>`, { close: () => this.closeModal() });
    $('#mBox').classList.add('wide'); Menu.renderView(v, $('#mvBody'), { modal: true });
  },
  toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('on'), 1900); },
  hqMenu() {
    this.modal(`<h2>Ironroot Command</h2><p class="mut">${esc(C.commander || 'Director')} · slot ${curSlot + 1} · day ${C.day} · ${esc(DIFFS[C.diff].name)}</p>
      <div class="col"><button class="pri" data-x="close">Resume</button><button data-x="save">Save now</button>
        <div class="col2"><button data-x="load">Save slots</button><button data-x="guide">Field guide</button><button data-x="help">How to play</button><button data-x="settings">Settings</button></div>
        <div class="col2"><button data-x="fs">Fullscreen</button><button data-x="report">Report a problem</button></div><button data-x="fb">Send feedback</button><button data-x="title">Save and quit to title</button></div>`, {
      report: () => Report.dialog(), fb: () => Feed.form(),
      close: () => this.closeModal(),
      save: () => { saveGame(); this.closeModal(); this.toast(`Saved to slot ${curSlot + 1}`); },
      load: () => { saveGame(); this.viewModal('load'); },
      guide: () => this.viewModal('guide'), help: () => this.viewModal('help'), settings: () => this.viewModal('settings'),
      fs: () => { this.fullscreen(); this.closeModal(); },
      title: () => { saveGame(); this.closeModal(); this.menu(); },
    });
  },

  fullscreen() {
    const d = document, el = d.documentElement;
    try {
      if (!(d.fullscreenElement || d.webkitFullscreenElement)) { const f = el.requestFullscreen || el.webkitRequestFullscreen; const r = f && f.call(el); if (r && r.catch) r.catch(() => {}); }
      else { const f = d.exitFullscreen || d.webkitExitFullscreen; if (f) f.call(d); }
    } catch (e) { /* not allowed here */ }
  },
  // ----- menu -----
  menu() {
    this.screen('menu'); this.skirmish = false;
    Menu.showMain();
  },
  newCampaign() { Menu.open('new'); },
  intro() {
    HQ.show('ops');
    this.modal(`<h2>Ironroot Command</h2>
      <p>The sky began to sing fourteen months ago. The <b>Choir</b> answered from beyond the planets: crystal spires, drones, and people turned into Thralls by a song only they could hear.</p>
      <p>Bulwark is what remains of the coalition's army: six soldiers, a command post buried under a dam, and you. Every month the regions send what they can. Every day the <b>Chorus</b> grows louder.</p>
      <p>A nest has been found on the Gulf Coast. Select the operation and prepare your squad.</p>
      <div class="row"><button data-x="help">How to play</button><button class="pri" data-x="go">Begin</button></div>`, { go: () => this.closeModal(), help: () => this.help() });
    $('#mBox h2').textContent = `Ironroot Command, ${C.commander || 'Director'}`;
  },
  continueGame() {
    const i = latestSlot(); if (i < 0 || !loadGame(i)) return;
    _uid = 1000; Menu.view = null;
    const bs = readBattleSave(i);
    if (bs && !bs.skirmish) this.resumeBattle(bs); else HQ.show('ops');
  },
  resumeBattle(bs) {
    if (!bs) return;
    try {
      SFX.init(); this.skirmish = !!bs.skirmish; Menu.view = null;
      restoreBattle(bs);
      this.screen('tac'); R.resize(); R.newBattle(); UI.cancel(true); UI.hover = null; $('#tHover').classList.add('hidden'); UI.logDirty = true;
      const miniOn = Settings.mini === 'on' || (Settings.mini === 'auto' && window.innerWidth >= 700);
      Mini.on = miniOn; $('#tMini').classList.toggle('hidden', !miniOn); $('#zMap').classList.toggle('on', miniOn); applySettings();
      Ambience.start(B.mission.biome, B.night, B.weather);
      if (B.sel) UI.select(B.sel, true);
      UI.refresh(); if (B.round < 1) startPlayerTurn().then(() => revealCheck()).then(() => UI.refresh()).catch(e => console.error(e)); // saved before its first round began
      else UI.banner('MISSION RESUMED', `${B.mission.name} · round ${B.round}`, 'p', 1600);
    } catch (e) { console.error(e); clearBattleSave(bs.skirmish ? 'skirmish' : bs.slot); B = null; this.toast('That battle could not be resumed'); this.menu(); }
  },

  // ----- skirmish -----
  skirmishMenu() { Menu.open('skirmish'); },
  // a ranked, kitted squad for skirmishes and daily challenges
  skirmishSquad(f, n) {
    const saveC = C; C = { nextSid: 1, day: 1 };
    try {
      const rank = f >= 8 ? 5 : f >= 5 ? 3 : 1; const squad = [];
      for (const cls of ['breacher', 'marksman', 'engineer', 'demolitions', pick(CLASS_KEYS), pick(CLASS_KEYS)]) {
        const s = makeSoldier(cls);
        for (let r = 2; r <= rank; r++) { s.rank = r; s.aim += 3; s.will += 4; if (r % 2 === 0) s.hp++; const ch = CLASSES[cls].tree[r - 2]; s.perks.push(pick(ch)); }
        if (rank >= 3) s.nick = uniqueNick(squad);
        s.items = [pick(['frag', 'frag', 'medkit']), f >= 5 ? pick(['scope', 'plates', 'arcnade', 'nanomed', 'incendiary']) : 'medkit'];
        if (f >= 3) s.mods = { optic: pick(f >= 8 ? ['holo', 'seeker'] : ['reflex', 'holo']), mag: f >= 5 ? pick(['drum', 'twin', 'shred']) : null, stock: f >= 8 ? pick(['brace', 'trigger', 'skeleton']) : null };
        squad.push(s);
      }
      squad.length = clamp(n, 1, 6); return squad;
    } finally { C = saveC; }
  },
  startSkirmish(type, biome, f, diff, size = 44, squadN = 6, night = false, bmods = [], pvp = false) {
    const remote = pvp === 'remote';
    this.skirmish = true;
    const tier = f >= 8 ? 2 : f >= 5 ? 1 : 0;
    const squad = this.skirmishSquad(f, squadN);
    const m = { id: 0, type, region: 'gulf', biome, name: 'Skirmish · ' + pick(CODE_A) + ' ' + pick(CODE_B), diff: 2, fl: f, size, pods: type === 'final' ? 5 : type === 'defense' ? 3 : type === 'uplink' || type === 'holdout' ? 2 : type === 'intercept' ? 3 : type === 'hunt' ? Math.max(2, Math.round(size * size / 420) - 1) : Math.round(size * size / 420), rewards: {}, vipName: randName(), night: !!night, herald: type === 'hunt' ? 'Herald ' + pick(HERALD_TITLES) : null, pvp: !!pvp, remote, remoteId: remote ? Date.now().toString(36) : null };
    if (pvp) m.name = (remote ? 'By code · ' : 'Pass and play · ') + m.name.replace('Skirmish · ', '');
    this.launch(m, squad, { diff, weaponTier: tier, armorTier: tier, fl: f, bmods: bmods || [], seed: remote ? (Math.random() * 4294967296) >>> 0 : undefined });
  },

  // ----- custom scenarios from the map editor -----
  startCustom(sc) {
    this.skirmish = true;
    const tier = sc.f >= 8 ? 2 : sc.f >= 5 ? 1 : 0; const squad = this.skirmishSquad(sc.f, sc.squad || 6);
    const m = { id: 0, type: sc.type, region: 'gulf', biome: sc.biome, name: sc.name || 'Custom scenario', diff: 2, fl: sc.f, size: sc.size, pods: sc.pods.length, rewards: {}, vipName: randName(), night: !!sc.night, weather: sc.weather || 'clear', custom: sc, herald: sc.type === 'hunt' ? 'Herald ' + pick(HERALD_TITLES) : null };
    this.launch(m, squad, { diff: 'normal', weaponTier: tier, armorTier: tier, fl: sc.f, bmods: [] });
  },

  // ----- daily challenge: one seeded operation per calendar day -----
  today() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; },
  dailyConfig(day) {
    const seed = hashStr('bulwark-daily-' + day);
    return withSeed(seed, () => {
      const type = pick(['purge', 'recover', 'sabotage', 'rescue', 'escort', 'hunt', 'uplink', 'holdout', 'intercept']);
      const biome = pick(['urban', 'rural', 'forest', 'industrial', 'desert']);
      const size = pick([36, 40, 44]); const f = ri(3, 7); const night = rnd() < 0.3;
      const want = rnd() < 0.5 ? 1 : 2; const bmods = [];
      for (const k of shuffle(Object.keys(BMODS))) { if (bmods.length >= want) break; if (bmods.some(x => BMODS[x].not === k)) continue; bmods.push(k); }
      const name = 'Operation ' + pick(CODE_A) + ' ' + pick(CODE_B); const herald = 'Herald ' + pick(HERALD_TITLES); const vip = randName();
      const squad = this.skirmishSquad(f, 5);
      return { seed, day, type, biome, size, f, night, bmods, name, herald: type === 'hunt' ? herald : null, vip, squad };
    });
  },
  startDaily() {
    const d = this.dailyConfig(this.today()); this.skirmish = true;
    const tier = d.f >= 8 ? 2 : d.f >= 5 ? 1 : 0;
    const m = { id: 0, type: d.type, region: 'gulf', biome: d.biome, name: `Daily · ${d.name}`, diff: 2, fl: d.f, size: d.size, pods: Math.round(d.size * d.size / 420), rewards: {}, vipName: d.vip, night: d.night, daily: d.day, herald: d.herald };
    this.launch(m, d.squad, { diff: 'normal', weaponTier: tier, armorTier: tier, fl: d.f, bmods: d.bmods, seed: d.seed });
  },

  // ----- basic training -----
  startTraining() {
    this.skirmish = true;
    const saveC = C; C = { nextSid: 1, day: 1 };
    const squad = [];
    for (const cls of ['breacher', 'marksman', 'engineer', 'demolitions']) { let s = makeSoldier(cls); for (let k = 0; k < 20 && squad.some(o => o.name.split(' ')[0] === s.name.split(' ')[0]); k++) s = makeSoldier(cls); s.items = cls === 'demolitions' ? ['frag', 'frag'] : ['frag', 'medkit']; squad.push(s); }
    C = saveC;
    const m = { id: 0, type: 'purge', region: 'gulf', biome: 'urban', name: 'Basic training', diff: 1, fl: 1, size: 28, pods: 2, rewards: {}, night: false, training: true };
    this.launch(m, squad, { diff: 'easy', weaponTier: 0, armorTier: 0, fl: 1 });
    Tut.start();
  },

  // ----- squad select -----
  squadSelect(m) {
    this.screen('squad');
    const ready = C.roster.filter(soldierReady);
    const size = squadSize();
    if (!this.squadPick.length || this.squadPick.some(id => !ready.find(s => s.id === id))) {
      this.squadPick = ready.slice().sort((a, b) => b.rank - a.rank || b.xp - a.xp).slice(0, size).map(s => s.id);
    }
    this.squadPick = this.squadPick.slice(0, size);
    const draw = () => {
      const t = MISSION_TYPES[m.type];
      $('#squadBox').innerHTML = `<div class="sqWrap"><div class="sqBrief">
        <span class="tag t-${m.type}">${t.name}</span><h1>${esc(m.name)}</h1>
        <p class="mut">${esc(regionName(m.region))} · ${BIOME_NAMES[m.biome]}${m.night ? ' · Night' : ''} · ${['', 'Moderate', 'Hard', 'Severe'][m.diff]} · Threat level ${fl()}</p>
        ${m.speaker ? `<p class="spk">${esc(m.speaker)}</p>` : ''}<p>${esc(m.brief || t.brief)}</p><div class="mo"><span>Objective</span>${esc(m.herald ? 'Kill ' + m.herald : t.obj)}</div>
        ${m.type !== 'final' ? `<div class="mo"><span>Rewards</span>${esc(missionRewardsText(m))}${m.prize ? ' · ' + esc(m.prize) : ''}</div>` : ''}
        ${C.ironman || (C.bmods || []).length ? `<div class="mo"><span>Rules</span>${esc([C.ironman ? 'Ironman: no aborting' : '', ...(C.bmods || []).map(k => BMODS[k] ? BMODS[k].name : '')].filter(Boolean).join(' · '))}</div>` : ''}
        <div class="mo"><span>Kit</span>${['Ballistic', 'Coil', 'Arc'][C.weaponTier]} weapons · ${ARMORS[C.armorTier].name}</div>
        ${(() => { const ps = []; const sq = this.squadPick.map(id => C.roster.find(s => s.id === id)).filter(Boolean); for (let i = 0; i < sq.length; i++) for (let j = i + 1; j < sq.length; j++) { const n = (C.bonds || {})[bondKey(sq[i].id, sq[j].id)] || 0; if (bondLevel(n) >= 1) ps.push(`${sq[i].nick || sq[i].name.split(' ')[0]} & ${sq[j].nick || sq[j].name.split(' ')[0]} (+${5 * bondLevel(n)} aim)`); } return ps.length ? `<div class="mo"><span>Bonds</span>${esc(ps.join(' · '))}</div>` : ''; })()}
        <div class="row left"><button id="sqBack">Back</button><button id="sqGo" class="pri big">Launch · ${this.squadPick.length}/${size}</button></div>
      </div><div class="sqList"><h3>Choose up to ${size} soldiers</h3>
        ${C.roster.slice().sort((a, b) => soldierReady(b) - soldierReady(a) || b.rank - a.rank).map(s => {
          const c = CLASSES[s.cls]; const on = this.squadPick.includes(s.id); const ok = soldierReady(s);
          return `<button class="sqPick ${on ? 'on' : ''}" data-s="${s.id}" ${ok ? '' : 'disabled'} style="--cc:${c.color}">
            <span class="rk">${RANK_SHORT[s.rank]}</span><span class="rn">${esc(s.name)}${s.nick ? ` <em>“${esc(s.nick)}”</em>` : ''}</span>
            <span class="rc">${c.name}</span><span class="ri">${s.items.map(i => itemIcon(i, { cls: 'mini' }) + esc(ITEMS[i].name)).join(' &nbsp;')}</span>
            <span class="rst">${ok ? (on ? 'Deploying' : 'Ready') : `Wounded ${s.wound}d`}</span></button>`;
        }).join('')}</div></div>`;
      $('#sqBack').onclick = () => HQ.show('ops');
      $('#sqGo').disabled = !this.squadPick.length;
      $('#sqGo').onclick = () => { const squad = this.squadPick.map(id => C.roster.find(s => s.id === id)).filter(Boolean); this.launch(m, squad, { diff: C.diff, weaponTier: C.weaponTier, armorTier: C.armorTier, fl: fl(), mods: activePlans(), bmods: C.bmods || [] }); };
      $$('.sqPick').forEach(b => b.onclick = () => {
        const id = +b.dataset.s; const i = this.squadPick.indexOf(id);
        if (i >= 0) this.squadPick.splice(i, 1); else if (this.squadPick.length < size) this.squadPick.push(id); else return;
        SFX.play('click'); draw();
      });
    };
    draw();
  },
  launch(m, squad, ctx) {
    SFX.init(); Tut.stop();
    startBattle(m, squad, ctx);
    this.screen('tac');
    R.resize(); R.newBattle(); UI.cancel(true); UI.hover = null; $('#tHover').classList.add('hidden');
    UI.logDirty = true; B.logs = [];
    bLog(`${m.name}: ${MISSION_TYPES[m.type].obj}.`);
    const miniOn = Settings.mini === 'on' || (Settings.mini === 'auto' && window.innerWidth >= 700);
    Mini.on = miniOn; $('#tMini').classList.toggle('hidden', !miniOn); $('#zMap').classList.toggle('on', miniOn); applySettings();
    Ambience.start(m.biome, m.night, B.weather);
    const tipLater = () => { if (m.night) tip('night', 'Night operation', 'Everyone sees 5 tiles less tonight, Choir included. Soldiers carry lights; enemies only show up when they are close or your squad spots them.'); if (B && B.tiles.some(t => t.e)) tip('high', 'High ground', 'Raised ground gives +15 aim when shooting down at enemies, +3 sight, and a ledge shelters anyone standing below it. Climb up at the striped stairs.'); };
    startPlayerTurn().then(() => revealCheck()).then(() => { UI.refresh(); if (C && C.tipsSeen && C.tipsSeen.battle) tipLater(); else tip('battle', 'Your first operation', UI.touchy() ? "Tap a marked tile, then Move here. Blue costs one action, yellow costs two. The card shows its cover: full is best, half helps. Firing usually ends a soldier's turn, so move first." : "Blue tiles cost one action and yellow tiles cost two. Hover or tap a tile to see its cover: a tall blue shield is full cover, a short one is half. Firing usually ends a soldier's turn, so move first."); });
  },
  onBattleEnd(res) {
    const b = B; B = null;
    if (res.mission.pvp) {
      if (res.mission.remote) Remote.finished(res);
      this.debrief({ win: res.win, reason: (res.win ? 'Bulwark wins. ' : 'The Choir wins. ') + res.reason, mission: res.mission, rewards: {}, soldiers: res.soldiers.map(r => ({ s: { name: r.name, rank: r.rank, cls: r.cls }, dead: !r.alive, kills: r.kills, xp: 0, wound: 0 })), corpses: {}, skirmish: true, pvp: true, remote: !!res.mission.remote, kills: res.kills, rounds: res.rounds });
      void b; return;
    }
    if (res.mission.training) {
      Tut.stop(); if (res.win) Life.add('trained');
      this.debrief({ win: res.win, reason: res.win ? 'Training complete. You are ready for the war.' : res.reason, mission: res.mission, rewards: {}, soldiers: res.soldiers.map(r => ({ s: { name: r.name, rank: r.rank, cls: r.cls }, dead: !r.alive, kills: r.kills, xp: 0, wound: 0 })), corpses: {}, skirmish: true, training: true, kills: res.kills, rounds: res.rounds });
      return;
    }
    if (res.win) {
      if (res.soldiers.length && res.soldiers.every(r => r.alive && !r.dmg)) Ach.unlock('flawless');
      if (res.night) Ach.unlock('night');
      if (res.mission.type === 'escort') Ach.unlock('convoy');
      if (res.mission.type === 'defense') Ach.unlock('defense');
    }
    if (res.win && !res.soldiers.some(r => !r.alive)) { Life.add('streak'); if ((+Life.get().streak || 0) >= 5) Ach.unlock('streak'); }
    else Life.add('streak', -(+Life.get().streak || 0));
    Life.add('battles'); if ((+Life.get().battles || 0) >= 50) Ach.unlock('veteran'); if (res.win) Life.add('wins'); Life.add('kills', res.kills || 0); Life.add('lost', res.soldiers.filter(r => !r.alive).length); if (this.skirmish) Life.add('skirmishes');
    if (this.skirmish) { const daily = res.mission.daily ? Daily.record(res) : null; if (daily && res.win) Ach.unlock('daily'); this.debrief({ win: res.win, reason: res.reason, mission: res.mission, rewards: {}, soldiers: res.soldiers.map(r => ({ s: { name: r.name, rank: r.rank, cls: r.cls }, dead: !r.alive, kills: r.kills, xp: 0, wound: 0 })), corpses: {}, skirmish: true, daily, kills: res.kills, rounds: res.rounds }); void b; return; }
    const deb = applyResult(res); deb.kills = res.kills; deb.rounds = res.rounds;
    saveGame();
    this.debrief(deb);
  },
  debrief(d) {
    this.screen('debrief');
    const rw = Object.entries(d.rewards).map(([k, v]) => `<li><span>${RES_NAMES[k]}</span><b>+${v}</b></li>`).join('');
    const corps = Object.entries(d.corpses || {}).map(([k, v]) => `<li><span>${esc(ENEMIES[k].name)} specimen</span><b>+${v}</b></li>`).join('');
    $('#debriefBox').innerHTML = `<div class="deb ${d.win ? 'win' : 'lose'}">
      <span class="tag">${d.training ? (d.win ? 'Training complete' : 'Training ended') : d.daily ? `Daily challenge · ${d.win ? 'won' : 'lost'}` : d.pvp ? `Pass and play · ${d.win ? 'Bulwark wins' : 'Choir wins'}` : d.win ? 'Operation successful' : 'Operation failed'}</span>
      <h1>${esc(d.mission.name)}</h1><p class="mut">${esc(d.reason)} · ${d.rounds} round${d.rounds === 1 ? '' : 's'} · ${d.kills} Choir killed</p>
      ${d.story ? `<div class="storyOut ${d.story.win ? 'win' : 'lose'}"><span>Story · ${esc(d.story.title)}</span><p>${esc(d.story.text)}</p></div>` : ''}
      ${d.daily ? `<div class="dailyOut"><div><span>Score</span><b>${d.daily.total.toLocaleString()}</b>${d.daily.newBest ? '<em>New best today</em>' : `<em class="mut">Best today ${d.daily.best.toLocaleString()}</em>`}</div><ul>${d.daily.parts.filter(p => p[1]).map(([l, v]) => `<li><span>${esc(l)}</span><b class="${v < 0 ? 'warnT' : ''}">${v < 0 ? '−' : '+'}${Math.abs(v)}</b></li>`).join('')}</ul></div>` : ''}
      <div class="debGrid"><section><h3>Squad</h3><ul class="dsq">${d.soldiers.map(r => {
        const s = r.s; const c = CLASSES[s.cls] || CLASSES.recruit;
        return `<li class="${r.dead ? 'dead' : ''} ${s.look ? 'hasPic' : ''}" style="--cc:${c.color}">${s.look ? soldierPic(s, { s: 40 }) : ''}<div><b>${esc(s.name)}</b><span>${r.dead ? 'Killed in action' : `${r.kills} kill${r.kills === 1 ? '' : 's'}${d.skirmish ? '' : ` · +${r.xp} XP`}${r.wound ? ` · wounded ${r.wound} days` : ''}`}</span>${r.promo ? '<em>Promotion ready</em>' : ''}${r.traits && r.traits.length ? `<em class="ptNew">New trait: ${r.traits.map(t => esc(PTRAITS[t].name)).join(', ')}</em>` : ''}${r.medals && r.medals.length ? `<div class="ribbons">${medalRibbons(Object.fromEntries(r.medals.map(k => [k, 1])), 22)}<em>New medal${r.medals.length > 1 ? 's' : ''}: ${r.medals.map(k => esc(MEDALS[k].name)).join(', ')}</em></div>` : ''}</div></li>`;
      }).join('')}</ul>${(d.bondUps || []).map(t => `<p class="good">${esc(t)}</p>`).join('')}${d.newRecruit ? `<p class="good">${esc(d.newRecruit.name)} joins Bulwark as a ${CLASSES[d.newRecruit.cls].name}.</p>` : ''}</section>
      ${d.skirmish ? '' : `<section><h3>Results</h3><ul class="drw">${rw}${corps}${d.chorus ? `<li><span>Chorus</span><b class="${d.chorus < 0 ? 'good' : 'warnT'}">${d.chorus > 0 ? '+' : ''}${d.chorus}%</b></li>` : ''}${d.unrest ? `<li><span>${esc(regionById(d.mission.region) ? regionById(d.mission.region).name : 'Region')} unrest</span><b class="${d.unrest < 0 ? 'good' : 'warnT'}">${d.unrest > 0 ? '+' : ''}${d.unrest}</b></li>` : ''}</ul>${!rw && !corps && !d.chorus ? '<p class="mut">Nothing recovered.</p>' : ''}</section>`}</div>
      <div class="row">${d.training ? '<button class="big" id="debRetry">Train again</button><button class="big" id="debMenu">Back to title</button><button class="pri big" id="debOk">Start a campaign</button>' : `${d.daily ? '<button class="big" id="debRetry">Try again</button>' : ''}${d.remote ? '<button class="big" id="debSend">Send the result</button>' : ''}<button class="pri big" id="debOk">${d.skirmish ? 'Back to title' : d.victory ? 'Continue' : 'Return to Ironroot'}</button>`}</div></div>`;
    if (d.training) { $('#debRetry').onclick = () => this.startTraining(); $('#debMenu').onclick = () => this.menu(); $('#debOk').onclick = () => { this.menu(); Menu.open('new'); }; return; }
    if (d.daily) $('#debRetry').onclick = () => this.startDaily();
    if (d.remote) $('#debSend').onclick = () => Remote.sendResult();
    $('#debOk').onclick = () => {
      if (d.skirmish) { this.menu(); return; }
      if (d.victory) { deleteSave(); this.ending(true); return; }
      if (C.roster.length === 0) { C.roster.push(makeSoldier(), makeSoldier(), makeSoldier(), makeSoldier()); clog('The coalition sends four recruits to rebuild Bulwark.'); saveGame(); }
      HQ.show('ops');
      if (C.chorus >= 100 || C.regions.filter(r => r.lost).length >= 4) { deleteSave(); this.ending(false, 'The war is lost.'); }
    };
  },
  ending(win, text) {
    if (win) { Life.add('victories'); Ach.unlock('spire'); if (C && C.diff === 'hard') Ach.unlock('legend'); if (C && C.ironman) Ach.unlock('ironman'); }
    this.menu();
    this.modal(win
      ? `<h2 class="ev-good">The Spire falls silent</h2><p>The Heart shatters and the song stops mid-note. Across the world, Thralls collapse and wake up crying. It will take years to rebuild, but there will be years.</p><p class="mut">Campaign complete on ${esc(DIFFS[C.diff].name)} in ${C.day} days · ${C.stats.wins} operations won · ${C.stats.lost} soldiers lost.</p><div class="row"><button class="pri" data-x="ok">Back to title</button></div>`
      : `<h2 class="ev-bad">Bulwark has fallen</h2><p>${esc(text || '')}</p><p class="mut">The campaign is over. Start a new one from the title screen.</p><div class="row"><button class="pri" data-x="ok">Back to title</button></div>`,
      { ok: () => { this.closeModal(); this.menu(); } });
  },
};

// ----- tooltips for anything with data-tip -----
const tipEl = () => $('#tip');
function hideTip() { const t = tipEl(); if (t) t.classList.add('hidden'); }
document.addEventListener('mouseover', e => {
  const el = e.target.closest && e.target.closest('[data-tip]'); const t = tipEl();
  if (!el || !t) { hideTip(); return; }
  t.textContent = el.dataset.tip; t.classList.remove('hidden'); clearTimeout(t._h); if (matchMedia('(hover: none)').matches) t._h = setTimeout(hideTip, 2200);
  const r = el.getBoundingClientRect();
  const tw = Math.min(320, window.innerWidth - 20);
  t.style.maxWidth = tw + 'px';
  let x = r.left + r.width / 2 - t.offsetWidth / 2; x = clamp(x, 8, window.innerWidth - t.offsetWidth - 8);
  let y = r.top - t.offsetHeight - 8; if (y < 8) y = r.bottom + 8;
  t.style.left = x + 'px'; t.style.top = y + 'px';
});

// ----- boot -----
function boot() {
  loadSettings(); migrateSaves(); applySettings(); Pad.init(); Playtest.init();
  if (Backup.hasCampaign()) Backup.protect();
  R.init(); UI.init(); Mini.init(); Menu.init();
  $('#hqMenu').onclick = () => Game.hqMenu();
  $$('#hqTabs button').forEach(b => b.onclick = () => { SFX.init(); SFX.play('click'); HQ.tab = b.dataset.tab; HQ.render(); });
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !$('#mBox .cpick') && !$('#mBox textarea')) Game.closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && Game.modalOpen()) { e.stopPropagation(); Game.closeModal(); } }, true);
  // save straight away when the page is hidden: phones can close a backgrounded tab without warning
  document.addEventListener('visibilitychange', () => { if (!document.hidden) return; if (B && Game.cur === 'tac') saveBattle(); else if (C && Array.isArray(C.roster) && !Game.skirmish && Game.cur !== 'menu') saveGame(); });
  Game.menu();
  Menu.checkHashImport(); Menu.checkWhatsNew();
  let lastDraw = 0, fpsT = 0, fpsN = 0;
  const loop = now => { fpsN++; if (now - fpsT >= 1000) { R.fps = Math.round(fpsN * 1000 / (now - fpsT || 1)); fpsN = 0; fpsT = now; } if (Settings.battery && now - lastDraw < 31) { requestAnimationFrame(loop); return; } lastDraw = now; if (Game.cur === 'tac' && B) { try { R.frame(now); PX.step(now); L3.step(now); Mini.draw(now); if (UI.logDirty) UI.refresh(true); } catch (err) { console.error(err); } } if (typeof Title3 !== 'undefined' && Game.cur === 'menu') { try { Title3.frame(now); } catch (err) { console.error(err); Title3.stop(); } } else if (typeof Bark !== 'undefined') Bark.step(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // installable, offline-capable app when served over http(s) at top level (not inside a sandboxed frame)
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && window.self === window.top) navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (e) { /* not available here */ }
}
boot();
