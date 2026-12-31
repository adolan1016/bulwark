'use strict';
// ---------- HQ screens: operations map, research, engineering, barracks, facilities, archive ----------
const HQ = {
  tab: 'ops', sel: null, busy: false, selMission: null, geoHover: null, raf: 0,

  show(tab) { if (tab) this.tab = tab; Game.screen('hq'); this.render(); if (C.story && C.story.pending) setTimeout(() => this.storyChoice(), 350); if (!this._bkNag && Backup.due()) { this._bkNag = true; setTimeout(() => Game.toast(Backup.last() ? `Last backup ${ago(Backup.last())}. Download a new one from Load game.` : 'Your campaigns live only on this device. Download a backup from Load game.'), 900); } },
  render() {
    this.bar();
    $$('#hqTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
    const promo = C.roster.some(s => canPromote(s) || needsPerkPick(s));
    $('#hqTabs [data-tab=barracks]').classList.toggle('dot', promo);
    $('#hqTabs [data-tab=research]').classList.toggle('dot', !C.research.cur && TECHS.some(techAvailable));
    cancelAnimationFrame(this.raf);
    if (promo) tip('promo', 'Promotion ready', 'A soldier has earned a promotion. Open the Barracks: recruits choose a class at their first promotion, and every rank after that offers a choice of two abilities.');
    else if (C.stats.missions >= 1 && !C.research.cur && TECHS.some(techAvailable)) tip('research', 'Put the labs to work', 'Research is idle. Specimens from your operations can be dissected for new gear, and the Spire can only be found through research.');
    const main = $('#hqMain');
    if (this.tab === 'ops') this.ops(main);
    else if (this.tab === 'research') this.researchTab(main);
    else if (this.tab === 'eng') this.engTab(main);
    else if (this.tab === 'barracks') this.barracks(main);
    else if (this.tab === 'fac') this.facTab(main);
    else this.archive(main);
  },
  bar() {
    const res = [['credits', 'Credits'], ['alloy', 'Alloy'], ['cores', 'Echo cores'], ['intel', 'Intel']];
    $('#hqRes').innerHTML = res.map(([k, l]) => `<div class="rs rs-${k}"><span>${l}</span><b>${C[k]}</b></div>`).join('');
    const month = Math.floor((C.day - 1) / 30) + 1, dom = ((C.day - 1) % 30) + 1;
    $('#hqDate').innerHTML = `<span>Month ${month}, day ${dom}</span><b>Day ${C.day}</b>`;
    $('#hqChorus').style.width = C.chorus + '%';
    $('#hqChorusN').textContent = C.chorus + '%';
    $('#hqChorus').parentElement.classList.toggle('hot', C.chorus >= 70);
  },

  // ===== Operations =====
  ops(main) {
    const ms = C.missions.slice().sort((a, b) => (a.type === 'final') - (b.type === 'final') || a.expires - b.expires);
    if (!this.selMission || !C.missions.find(m => m.id === this.selMission)) this.selMission = ms.length ? ms[0].id : null;
    const r = C.research.cur ? TECHS.find(t => t.id === C.research.cur) : null;
    const rDays = r ? Math.ceil((r.cost - (C.research.prog[r.id] || 0)) / researchRate()) : 0;
    const b = C.build ? FACILITIES[C.facilities[C.build.slot].type] : null;
    const wounded = C.roster.filter(s => s.wound > 0).length;
    const canJam = C.day - C.jamDay >= 20, canHunt = C.day - C.cacheDay >= 15;
    main.innerHTML = `<div class="ops">
      <div class="mapWrap"><canvas id="geo"></canvas><div id="geoTip" class="hidden"></div>
        <div class="legend"><span><i class="lg-ok"></i>Holding</span><span><i class="lg-hot"></i>Unrest</span><span><i class="lg-lost"></i>Fallen</span><span><i class="lg-op"></i>Operation</span></div></div>
      <aside class="opsSide">
        ${this.adviceHTML()}
        <div class="stat">
          <div><span>Research</span><b>${r ? esc(r.name) + ` · ${rDays} day${rDays === 1 ? '' : 's'}` : '<em class="warnT">Idle — pick a project</em>'}</b></div>
          <div><span>Construction</span><b>${b ? esc(b.name) + ` · ${C.build.days} days` : 'None'}</b></div>
          <div><span>Squad</span><b>${C.roster.filter(soldierReady).length} ready · ${wounded} wounded · size ${squadSize()}</b></div>
          ${C.ironman || (C.bmods || []).length ? `<div><span>Rules</span><b>${[C.ironman ? 'Ironman' : '', ...(C.bmods || []).map(k => BMODS[k] ? BMODS[k].name : '')].filter(Boolean).join(' · ')}</b></div>` : ''}
        </div>
        <h3>Operations</h3>
        <div class="mlist">${ms.length ? ms.map(m => this.mCard(m)).join('') : '<p class="mut empty">No active operations. Scan to find Choir activity.</p>'}</div>
        ${(C.plans || []).length ? `<h3>Choir plans this month</h3><div class="plans">${C.plans.map(pl => { const P = PLANS[pl.id]; return `<div class="plan ${pl.countered ? 'done' : ''}"><div><b>${esc(P.name)}</b><span>${esc(P.desc)}</span></div>${pl.countered ? '<em class="good">Countered</em>' : `<button data-plan="${pl.id}" ${C.intel >= P.cost ? '' : 'disabled'}>Counter · ${P.cost} intel</button>`}</div>`; }).join('')}</div>` : ''}
        <div class="intel">
          <button id="opJam" ${C.intel >= 35 && canJam ? '' : 'disabled'} data-tip="Spend 35 intel to lower the Chorus by 5. Once every 20 days.">Jam the Chorus <small>35 intel</small></button>
          <button id="opHunt" ${C.intel >= 25 && canHunt && heldRegions().length ? '' : 'disabled'} data-tip="Spend 25 intel to locate a Choir supply cache: a Recovery operation with extra credits. Once every 15 days.">Locate a cache <small>25 intel</small></button>
        </div>
        ${C.missions.some(m => m.type === 'defense') ? '<button id="opScan" class="pri big" disabled>Ironroot is under attack: deploy first</button>' : '<button id="opScan" class="pri big">Scan for activity</button>'}
      </aside></div>`;
    $$('.mcard').forEach(el => el.onclick = e => { if (e.target.closest('button')) return; this.selMission = +el.dataset.id; this.render(); });
    $$('.mcard [data-deploy]').forEach(el => el.onclick = () => Game.squadSelect(C.missions.find(m => m.id === +el.dataset.deploy)));
    $('#opScan').onclick = () => this.scan();
    $$('[data-plan]').forEach(b => b.onclick = () => { if (counterPlan(b.dataset.plan)) { SFX.play('build'); Game.toast(`${PLANS[b.dataset.plan].name} countered`); this.render(); } });
    $('#opJam').onclick = () => { C.intel -= 35; C.chorus = Math.max(0, C.chorus - 5); C.jamDay = C.day; clog('Intel spent jamming the Chorus (−5).'); saveGame(); SFX.play('build'); this.render(); };
    $('#opHunt').onclick = () => { C.intel -= 25; C.cacheDay = C.day; const m = makeMission('recover', pick(heldRegions()).id, { diff: 2 }); m.rewards.credits = Math.round(m.rewards.credits * 1.5); C.missions.push(m); this.selMission = m.id; clog(`Intel located a supply cache: ${m.name}.`); saveGame(); SFX.play('alert'); this.render(); };
    $$('[data-adv]').forEach(b => b.onclick = () => { const a = this._adv[+b.dataset.adv]; if (a && a.go) { SFX.play('click'); a.go(); } });
    this.geoInit();
  },
  // the advisor: the few things that most need the Director's attention right now
  advice() {
    const A = []; const view = m => () => { this.selMission = m.id; this.render(); };
    const def = C.missions.find(m => m.type === 'defense'); if (def) A.push({ t: 'Ironroot is under attack', d: 'Deploy a squad to the reactor before anything else.', btn: 'Prepare squad', go: () => Game.squadSelect(def), lvl: 'bad' });
    const st = C.missions.find(m => m.story); if (st) A.push({ t: `Story: ${st.name}`, d: st.speaker, btn: 'View', go: view(st), lvl: 'story' });
    const hunt = C.missions.find(m => m.type === 'hunt'); if (hunt) A.push({ t: `${hunt.herald} is loose`, d: `${hunt.expires} day${hunt.expires === 1 ? '' : 's'} left in ${regionName(hunt.region)}`, btn: 'View', go: view(hunt), lvl: hunt.expires <= 3 ? 'bad' : 'warn' });
    for (const r of C.regions.filter(r => !r.lost && r.unrest >= 4)) { const op = C.missions.find(m => m.region === r.id); A.push({ t: `${regionName(r.id)} is close to falling`, d: op ? `Answer ${op.name} to calm it.` : 'No operation there yet: scan, or use intel to locate a cache.', btn: op ? 'View' : null, go: op ? view(op) : null, lvl: 'bad' }); }
    if (!C.research.cur && TECHS.some(techAvailable)) A.push({ t: 'Research is idle', d: 'Pick a project to keep the labs busy.', btn: 'Research', go: () => this.show('research'), lvl: 'warn' });
    const promo = C.roster.filter(s => canPromote(s) || needsPerkPick(s)); if (promo.length) A.push({ t: `${promo.length} promotion${promo.length > 1 ? 's' : ''} waiting`, d: promo.slice(0, 3).map(s => s.nick || s.name.split(' ')[0]).join(', '), btn: 'Barracks', go: () => { this.sel = promo[0].id; this.show('barracks'); } });
    const ready = C.roster.filter(soldierReady).length; if (ready < squadSize()) A.push({ t: `Only ${ready} soldier${ready === 1 ? '' : 's'} ready`, d: 'Hire recruits in Engineering, or wait for the wounded.', btn: 'Engineering', go: () => this.show('eng'), lvl: ready < 3 ? 'bad' : 'warn' });
    if (!C.build && C.facilities.some(f => !f) && Object.entries(FACILITIES).some(([id, F]) => canAfford(scaledCost(F.cost)) && C.facilities.filter(f => f && f.type === id).length < F.max)) A.push({ t: 'A bay is free', d: 'You can afford a new facility.', btn: 'Facilities', go: () => this.show('fac') });
    const spare = Object.keys(ATTACH).filter(id => attachStock(id) - attachFitted(id) > 0); if (spare.length) A.push({ t: 'Attachments in storage', d: spare.slice(0, 2).map(id => ATTACH[id].name).join(', ') + ' waiting to be fitted.', btn: 'Barracks', go: () => this.show('barracks') });
    const pl = (C.plans || []).find(p => !p.countered && C.intel >= PLANS[p.id].cost); if (pl) A.push({ t: `Counter ${PLANS[pl.id].name}`, d: `You have the intel (${PLANS[pl.id].cost}).`, btn: 'Counter', go: () => { if (counterPlan(pl.id)) { SFX.play('build'); this.render(); } } });
    if (C.intel >= 35 && C.day - C.jamDay >= 20 && C.chorus >= 30) A.push({ t: 'Jam the Chorus', d: 'You have the intel to lower it by 5.', btn: 'Jam', go: () => { const b = $('#opJam'); if (b && !b.disabled) b.click(); } });
    if (Backup.due()) A.push({ t: 'Backup due', d: Backup.last() ? `Last one ${ago(Backup.last())}.` : 'Your campaigns live only on this device.', btn: 'Back up', go: async () => { await Backup.download(); Game.toast('Backup saved'); this.render(); } });
    if (!A.length) A.push({ t: C.missions.length ? 'Choose an operation' : 'All quiet', d: C.missions.length ? 'Pick one below and prepare a squad.' : 'Scan for Choir activity.', lvl: 'good' });
    return A.slice(0, 6);
  },
  adviceHTML() {
    const A = this._adv = this.advice();
    return `<div class="advisor"><h3>What next</h3><ul>${A.map((a, i) => `<li class="${a.lvl || ''}"><div><b>${esc(a.t)}</b><span>${esc(a.d || '')}</span></div>${a.btn ? `<button type="button" data-adv="${i}">${esc(a.btn)}</button>` : ''}</li>`).join('')}</ul></div>`;
  },
  // a won story chapter ends with the Director's decision
  storyChoice() {
    const id = C.story && C.story.pending; if (!id || Game.modalOpen()) return; const st = STORY.find(x => x.id === id); if (!st) { C.story.pending = null; return; }
    Game.modal(`<h2>${esc(st.name)}: your decision</h2><p class="spk">${esc(st.speaker)}</p><p>${esc(st.ask)}</p>
      <div class="col choices">${st.choices.map((c, i) => `<button class="choice" data-x="c${i}"><b>${esc(c.t)}</b><span>${esc(c.d)}</span></button>`).join('')}</div>`,
      Object.fromEntries(st.choices.map((c, i) => ['c' + i, () => { applyStoryChoice(st, i); Game.closeModal(); SFX.play('win'); this.render(); }])));
  },
  mCard(m) {
    const t = MISSION_TYPES[m.type]; const reg = regionName(m.region);
    const sel = this.selMission === m.id;
    const diffN = ['', 'Moderate', 'Hard', 'Severe'][m.diff];
    const batch = m.batch && C.missions.filter(x => x.batch === m.batch).length > 1;
    return `<div class="mcard ${sel ? 'sel' : ''} ${m.type === 'final' ? 'final' : ''} ${m.story ? 'story' : ''} ${m.type === 'hunt' ? 'hunt' : ''}" data-id="${m.id}" tabindex="0">
      <div class="mh"><b>${esc(m.name)}</b><span class="tags">${m.story ? '<span class="tag t-story">Story</span>' : ''}${m.night ? '<span class="tag t-night">Night</span>' : ''}<span class="tag t-${m.type}">${t.name}</span></span></div>
      <div class="mm">${esc(reg)} · ${BIOME_NAMES[m.biome]} · <span class="d${m.diff}">${diffN}</span>${m.type === 'final' || m.story ? '' : ` · <span class="${m.expires <= 2 ? 'warnT' : ''}">${m.expires} day${m.expires === 1 ? '' : 's'} left</span>`}</div>
      ${sel ? `${m.speaker ? `<p class="spk">${esc(m.speaker)}</p>` : ''}<p>${esc(m.brief || t.brief)}</p><div class="mo"><span>Objective</span>${esc(m.herald ? 'Kill ' + m.herald : t.obj)}</div>
        ${m.type === 'final' ? '' : `<div class="mo"><span>Rewards</span>${esc(missionRewardsText(m))}${m.prize ? ' · ' + esc(m.prize) : ''}</div>`}
        ${batch ? '<div class="mo warnT">Choosing this lets the other linked operations go dark.</div>' : ''}
        <button class="pri" data-deploy="${m.id}">Prepare squad</button>` : ''}
    </div>`;
  },
  async scan() {
    if (this.busy) return; this.busy = true; $('#opScan').disabled = true; $('#opScan').textContent = 'Scanning…';
    for (let i = 0; i < 40; i++) {
      const ev = tickDay(); SFX.play('tick'); this.bar();
      if (ev.length) { saveGame(); this.busy = false; this.render(); await this.events(ev); return; }
      await wait(90);
    }
    saveGame(); this.busy = false; this.render();
  },
  async events(ev) {
    for (const e of ev) {
      if (e.kind === 'defeat') { deleteSave(); Game.ending(false, e.text); return; }
      await new Promise(res => Game.modal(`<div class="evHead">${e.icon || ''}<h2 class="ev-${e.kind}">${esc(e.title)}</h2></div><p>${esc(e.text)}</p><div class="row"><button class="pri" data-x="ok">Continue</button></div>`, { ok: () => { Game.closeModal(); res(); } }, res));
    }
    this.render();
  },
  geoInit() {
    const cv = $('#geo'); if (!cv) return;
    const wrap = cv.parentElement;
    const resize = () => { const d = Math.min(2, devicePixelRatio || 1); cv.width = wrap.clientWidth * d; cv.height = wrap.clientHeight * d; cv.style.width = wrap.clientWidth + 'px'; cv.style.height = wrap.clientHeight + 'px'; };
    resize(); new ResizeObserver(resize).observe(wrap);
    const nodes = () => { const pts = REGIONS.map(r => ({ id: r.id, x: r.x * wrap.clientWidth, y: r.y * wrap.clientHeight })); if (C.flags.spire) pts.push({ id: 'spire', x: 0.6 * wrap.clientWidth, y: 0.4 * wrap.clientHeight }); return pts; };
    cv.onmousemove = e => {
      const rc = cv.getBoundingClientRect(); const mx = e.clientX - rc.left, my = e.clientY - rc.top;
      const n = nodes().find(p => Math.hypot(p.x - mx, p.y - my) < 26);
      const tip = $('#geoTip');
      if (n) {
        if (n.id === 'spire') tip.innerHTML = '<b>The Spire</b><span>Source of the Chorus</span>';
        else { const rs = regionState(n.id); const reg = regionById(n.id); tip.innerHTML = `<b>${esc(reg.name)}</b><span>${rs.lost ? 'Fallen to the Choir' : `Unrest ${rs.unrest}/5 · ${BIOME_NAMES[reg.biome]}`}</span>`; }
        tip.style.left = (n.x + 18) + 'px'; tip.style.top = (n.y - 10) + 'px'; tip.classList.remove('hidden');
      } else tip.classList.add('hidden');
      cv.style.cursor = n && C.missions.some(m => m.region === n.id) ? 'pointer' : 'default';
    };
    cv.onclick = e => {
      const rc = cv.getBoundingClientRect(); const mx = e.clientX - rc.left, my = e.clientY - rc.top;
      const n = nodes().find(p => Math.hypot(p.x - mx, p.y - my) < 26); if (!n) return;
      const m = C.missions.find(mm => mm.region === n.id); if (m) { this.selMission = m.id; this.render(); }
    };
    const draw = now => {
      if (!document.body.contains(cv) || Game.cur !== 'hq') return;
      const c = cv.getContext('2d'); const d = cv.width / wrap.clientWidth; const W = wrap.clientWidth, H = wrap.clientHeight; const t = now / 1000;
      c.setTransform(d, 0, 0, d, 0, 0);
      const g = c.createRadialGradient(W * 0.6, H * 0.4, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
      g.addColorStop(0, '#16242a'); g.addColorStop(1, '#0a1215'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      // survey grid
      c.strokeStyle = 'rgba(140,180,190,0.06)'; c.lineWidth = 1;
      for (let x = 0; x < W; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      for (let y = 0; y < H; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      // the Chorus: rings from the spire site
      const sx = 0.6 * W, sy = 0.4 * H;
      for (let i = 0; i < 5; i++) { const k = ((t * 0.15 + i / 5) % 1); c.strokeStyle = `rgba(180,92,255,${(1 - k) * (0.12 + C.chorus / 400)})`; c.lineWidth = 2; c.beginPath(); c.arc(sx, sy, k * Math.max(W, H) * 0.7, 0, TAU); c.stroke(); }
      const N = nodes(); const pos = id => N.find(p => p.id === id);
      c.lineWidth = 1.5;
      for (const [a, b] of REGION_LINKS) { const A = pos(a), Bp = pos(b); const lost = regionState(a).lost || regionState(b).lost; c.strokeStyle = lost ? 'rgba(180,92,255,0.25)' : 'rgba(120,200,210,0.22)'; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(Bp.x, Bp.y); c.stroke(); }
      c.setLineDash([]);
      for (const n of N) {
        if (n.id === 'spire') {
          const p = 0.5 + Math.sin(t * 3) * 0.5; c.fillStyle = `rgba(255,77,196,${0.3 + p * 0.3})`; c.beginPath(); c.arc(n.x, n.y, 18 + p * 6, 0, TAU); c.fill();
          c.fillStyle = '#ff4dc4'; c.beginPath(); c.moveTo(n.x, n.y - 22); c.lineTo(n.x + 9, n.y + 8); c.lineTo(n.x - 9, n.y + 8); c.closePath(); c.fill();
          c.font = '600 13px "Chakra Petch", sans-serif'; c.fillStyle = '#ffc2ea'; c.textAlign = 'center'; c.fillText('THE SPIRE', n.x, n.y + 28);
          continue;
        }
        const rs = regionState(n.id); const reg = regionById(n.id);
        const col = rs.lost ? '#b45cff' : rs.unrest >= 4 ? '#ff4d5e' : rs.unrest >= 2 ? '#ffcc4d' : '#5fd38a';
        c.fillStyle = 'rgba(10,18,21,0.9)'; c.strokeStyle = col; c.lineWidth = 2;
        c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; c.lineTo(n.x + Math.cos(a) * 14, n.y + Math.sin(a) * 14); } c.closePath(); c.fill(); c.stroke();
        c.fillStyle = col; c.beginPath(); c.arc(n.x, n.y, rs.lost ? 6 : 4, 0, TAU); c.fill();
        c.font = '600 13px "Chakra Petch", sans-serif'; c.fillStyle = rs.lost ? '#b9a3cc' : '#dce6e8'; c.textAlign = 'center'; c.fillText(reg.name, n.x, n.y + 30);
        if (!rs.lost) for (let i = 0; i < 5; i++) { c.fillStyle = i < rs.unrest ? col : 'rgba(255,255,255,0.14)'; c.fillRect(n.x - 15 + i * 6.4, n.y + 37, 5, 3); }
        const ms = C.missions.filter(m => m.region === n.id);
        if (ms.length) {
          const sel = ms.some(m => m.id === this.selMission); const k = (t * 1.2) % 1;
          c.strokeStyle = `rgba(255,106,61,${1 - k})`; c.lineWidth = 2.5; c.beginPath(); c.arc(n.x, n.y, 16 + k * 22, 0, TAU); c.stroke();
          c.fillStyle = sel ? '#ff6a3d' : '#ff9a7a'; c.beginPath(); c.moveTo(n.x, n.y - 34); c.lineTo(n.x + 7, n.y - 22); c.lineTo(n.x - 7, n.y - 22); c.closePath(); c.fill();
        }
      }
      this.raf = requestAnimationFrame(draw);
    };
    this.raf = requestAnimationFrame(draw);
  },

  // ===== Research =====
  researchTab(main) {
    const r = C.research; const rate = researchRate();
    const avail = TECHS.filter(techAvailable), done = TECHS.filter(t => r.done.includes(t.id));
    const locked = TECHS.filter(t => !r.done.includes(t.id) && !techAvailable(t));
    const card = t => {
      const prog = r.prog[t.id] || 0; const pct = Math.min(100, prog / t.cost * 100); const days = Math.ceil((t.cost - prog) / rate);
      const cur = r.cur === t.id;
      const started = prog > 0;
      const need = [];
      if (t.corpse && !started) need.push(`1 ${ENEMIES[t.corpse].name} specimen (have ${C.corpses[t.corpse] || 0})`);
      if (t.intel && !started) need.push(`${t.intel} intel`);
      return `<div class="tcard ${cur ? 'cur' : ''}"><div class="th">${techIcon(t.id)}<b>${esc(t.name)}</b><span>${days} day${days === 1 ? '' : 's'}</span></div><p>${esc(t.desc)}</p>
        ${need.length ? `<div class="tn">Requires ${esc(need.join(' and '))}</div>` : ''}
        ${started ? `<div class="pbar"><i style="width:${pct}%"></i></div>` : ''}
        ${cur ? '<div class="tn good">In progress</div>' : `<button data-r="${t.id}" ${t.intel && !started && C.intel < t.intel ? 'disabled' : ''}>${started ? 'Resume' : 'Begin research'}</button>`}</div>`;
    };
    const corpses = Object.entries(C.corpses).filter(([, n]) => n > 0);
    main.innerHTML = `<div class="pane2"><section>
      <h2>Research</h2><p class="mut">Rate: ${rate.toFixed(1)} points a day${facCount('lab') ? ` (${facCount('lab')} lab${facCount('lab') > 1 ? 's' : ''})` : ' · build Research Labs to speed this up'}. Dissections consume one specimen.</p>
      <div class="tgrid">${avail.map(card).join('') || '<p class="mut empty">Nothing available. Bring back Choir specimens or finish prerequisites.</p>'}</div>
      ${locked.length ? `<h3>Locked</h3><div class="locked">${locked.map(t => `<div>${techIcon(t.id, { s: 30, cls: 'dim' })}<b>${esc(t.name)}</b><span>${t.req.filter(x => !r.done.includes(x)).map(x => TECHS.find(y => y.id === x).name).concat(t.corpse && !(C.corpses[t.corpse] > 0) ? [`a ${ENEMIES[t.corpse].name} specimen`] : []).join(', ')}</span></div>`).join('')}</div>` : ''}
      </section><aside>
      <h3>Specimens</h3>${corpses.length ? `<ul class="clist">${corpses.map(([k, n]) => `<li>${portraitIcon(k, { s: 34 })}<span>${esc(ENEMIES[k].name)}</span><b>${n}</b><button data-sell="${k}" data-tip="Sell one specimen to coalition labs for 12 credits">Sell</button></li>`).join('')}</ul>` : '<p class="mut">None. Win missions to recover Choir bodies and wrecks.</p>'}
      <h3>Completed</h3>${done.length ? `<ul class="dlist">${done.map(t => `<li class="dl-i">${techIcon(t.id, { s: 26 })}${esc(t.name)}</li>`).join('')}</ul>` : '<p class="mut">Nothing yet.</p>'}
      </aside></div>`;
    $$('[data-r]').forEach(b => b.onclick = () => { if (startResearch(b.dataset.r)) { SFX.play('build'); this.render(); } });
    $$('[data-sell]').forEach(b => b.onclick = () => { const k = b.dataset.sell; if (C.corpses[k] > 0) { C.corpses[k]--; C.credits += 12; saveGame(); SFX.play('click'); this.render(); } });
  },

  // ===== Engineering =====
  engTab(main) {
    const projs = Object.entries(PROJECTS);
    const items = Object.entries(ITEMS).filter(([, it]) => !it.free);
    const hire = facCount('hall') ? 20 : 30;
    main.innerHTML = `<div class="pane2"><section>
      <h2>Engineering</h2><p class="mut">Programs upgrade the whole squad at once. Gear is equipped in the Barracks; each unit you build can be worn by one soldier.${costMul() < 1 ? ' Foundry discount applied.' : ''}</p>
      <h3>Programs</h3><div class="tgrid">${projs.map(([id, p]) => {
        const done = C.projects.includes(id); const unlocked = C.research.done.includes(p.tech) && (!p.req || C.projects.includes(p.req)); const cost = scaledCost(p.cost);
        return `<div class="tcard ${done ? 'done' : ''}"><div class="th">${projectIcon(id)}<b>${esc(p.name)}</b></div><p>${esc(p.desc)}</p>
          ${done ? '<div class="tn good">Complete</div>' : unlocked ? `<div class="tn">${esc(costStr(cost))}</div><button data-p="${id}" ${canAfford(cost) ? '' : 'disabled'}>Build</button>` : `<div class="tn">Needs ${esc(TECHS.find(t => t.id === p.tech).name)}${p.req ? ' and ' + PROJECTS[p.req].name : ''}</div>`}</div>`;
      }).join('')}</div>
      <h3>Gear</h3><div class="tgrid">${items.map(([id, it]) => {
        const un = itemUnlocked(id); const cost = scaledCost(it.cost);
        return `<div class="tcard ${un ? '' : 'lock'}"><div class="th">${itemIcon(id, un ? {} : { cls: 'dim' })}<b>${esc(it.name)}</b><span>${un ? `Owned ${C.stock[id] || 0}` : 'Locked'}</span></div><p>${esc(it.desc)}</p>
          ${un ? `<div class="tn">${esc(costStr(cost))}</div><button data-i="${id}" ${canAfford(cost) ? '' : 'disabled'}>Build one</button>` : `<div class="tn">Research ${esc(TECHS.find(t => t.id === it.tech).name)}</div>`}</div>`;
      }).join('')}</div>
      <h3>Weapon attachments</h3><p class="mut">Each soldier's weapon has an optic, magazine and stock slot. Every unit you build can be fitted to one soldier in the Barracks.</p>
      <div class="tgrid">${Object.entries(ATTACH).map(([id, a]) => {
        const un = attachUnlocked(id); const cost = scaledCost(a.cost); const own = attachStock(id); const fit = attachFitted(id);
        return `<div class="tcard ${un ? '' : 'lock'}"><div class="th">${attachIcon(id, un ? {} : { cls: 'dim' })}<b>${esc(a.name)}</b><span>${un ? `${ATTACH_SLOTS[a.slot]} · owned ${own}${own ? `, ${Math.max(0, own - fit)} spare` : ''}` : 'Locked'}</span></div><p>${esc(a.desc)}</p>
          ${un ? `<div class="tn">${esc(costStr(cost))}</div><button data-a="${id}" ${canAfford(cost) ? '' : 'disabled'}>Build one</button>` : `<div class="tn">Research ${esc(TECHS.find(t => t.id === a.tech).name)}</div>`}</div>`;
      }).join('')}</div>
      </section><aside>
      <h3>Current kit</h3><ul class="dlist"><li class="dl-i">${weaponIcon('rifle', C.weaponTier, { s: 30 })}Weapons: ${['Ballistic', 'Coil', 'Arc'][C.weaponTier]}</li><li class="dl-i">${armorIcon(C.armorTier, { s: 30 })}Armor: ${ARMORS[C.armorTier].name}</li><li>Frag grenades and medkits are standard issue.</li></ul>
      <h3>Recruitment</h3><p class="mut">${C.roster.length} soldiers on the roster.</p><button id="hire" ${C.credits >= hire ? '' : 'disabled'}>Hire a recruit · ${hire} credits</button>
      </aside></div>`;
    $$('[data-p]').forEach(b => b.onclick = () => {
      const id = b.dataset.p; const cost = scaledCost(PROJECTS[id].cost); if (!canAfford(cost)) return;
      pay(cost); C.projects.push(id);
      if (id === 'arc' && typeof Ach !== 'undefined') Ach.unlock('arc');
      if (id === 'coil') C.weaponTier = Math.max(C.weaponTier, 1); if (id === 'arc') C.weaponTier = 2;
      if (id === 'plated') C.armorTier = Math.max(C.armorTier, 1); if (id === 'aegis') C.armorTier = 2;
      clog(`${PROJECTS[id].name} complete.`); saveGame(); SFX.play('build'); this.render();
    });
    $$('[data-a]').forEach(b => b.onclick = () => { const id = b.dataset.a; const cost = scaledCost(ATTACH[id].cost); if (!canAfford(cost)) return; pay(cost); C.astock = C.astock || {}; C.astock[id] = attachStock(id) + 1; saveGame(); SFX.play('build'); this.render(); });
    $$('[data-i]').forEach(b => b.onclick = () => { const id = b.dataset.i; const cost = scaledCost(ITEMS[id].cost); if (!canAfford(cost)) return; pay(cost); C.stock[id] = (C.stock[id] || 0) + 1; saveGame(); SFX.play('build'); this.render(); });
    $('#hire').onclick = () => { if (C.credits < hire) return; C.credits -= hire; const s = makeSoldier(); C.roster.push(s); clog(`Hired ${s.name}.`); saveGame(); SFX.play('build'); this.sel = s.id; this.tab = 'barracks'; this.render(); };
  },

  // ===== Barracks =====
  barracks(main) {
    const ro = C.roster.slice().sort((a, b) => b.rank - a.rank || b.xp - a.xp);
    if (!this.sel || !C.roster.find(s => s.id === this.sel)) this.sel = ro.length ? ro[0].id : null;
    const s = C.roster.find(x => x.id === this.sel);
    main.innerHTML = `<div class="barr"><div class="rlist">${ro.map(x => {
      const c = CLASSES[x.cls]; const flag = canPromote(x) || needsPerkPick(x);
      return `<button class="rrow ${x.id === this.sel ? 'sel' : ''}" data-s="${x.id}" style="--cc:${c.color}"><span class="rk">${RANK_SHORT[x.rank]}</span><span class="rn">${esc(x.name)}${x.nick ? ` <em>“${esc(x.nick)}”</em>` : ''}</span><span class="rc">${c.name}</span><span class="rst ${x.wound ? 'warnT' : 'good'}">${x.wound ? `Wounded ${x.wound}d` : 'Ready'}</span>${flag ? '<span class="pdot" title="Promotion ready"></span>' : ''}</button>`;
    }).join('')}</div><div class="sdet">${s ? this.soldierDetail(s) : '<p class="mut">No soldiers.</p>'}</div></div>`;
    $$('.rrow').forEach(b => b.onclick = () => { this.sel = +b.dataset.s; this.render(); });
    if (!s) return;
    const pb = $('#promo'); if (pb) pb.onclick = () => { const r = promote(s); if (r === 'class') this.pickClass(s); else { SFX.play('rankup'); saveGame(); this.render(); } };
    $$('[data-perk]').forEach(b => b.onclick = () => { const ch = perkChoices(s); if (!ch || ch.some(p => s.perks.includes(p))) return; s.perks.push(b.dataset.perk); SFX.play('heal'); saveGame(); this.render(); });
    $$('.slot select').forEach(sel => sel.onchange = () => { s.items[+sel.dataset.slot] = sel.value; saveGame(); this.render(); });
    $$('.mslot select').forEach(sel => sel.onchange = () => { s.mods = s.mods || {}; s.mods[sel.dataset.mod] = sel.value || null; saveGame(); SFX.play('click'); this.render(); });
    $('#relook').onclick = () => this.lookEditor(s);
    $('#rebio').onclick = () => (this.dossier || this.bioEditor).call(this, s); if (DOSSIER[s.hero]) { const b = $('#rebio'); b.textContent = 'Dossier'; if (dossierLevel(s) > (s.dosN || 0)) b.classList.add('isNew'); }
    $('#rename').onclick = () => Game.prompt('Rename soldier', s.name, v => { if (v.trim()) { s.name = v.trim().slice(0, 28); saveGame(); this.render(); } });
    $('#renick').onclick = () => Game.prompt('Callsign', s.nick || '', v => { s.nick = v.trim().slice(0, 16); saveGame(); this.render(); });
    $('#dismiss').onclick = () => Game.confirm(`Dismiss ${s.name}? They leave Bulwark for good.`, () => { C.roster.splice(C.roster.indexOf(s), 1); saveGame(); Game.closeModal(); this.render(); });
    const cs = $('#classPick'); if (cs) cs.onclick = () => this.pickClass(s);
  },
  lookEditor(s) {
    const L = { ...soldierLook(s) }; const c = CLASSES[s.cls] || CLASSES.recruit;
    const sw = (key, list, label, names) => `<div class="fld"><span>${label}</span><div class="swatches">${list.map((col, i) => {
      const v = key === 'skin' ? col : i; const on = L[key] === v;
      const shown = col || (key === 'tint' ? ARMORS[C.armorTier].col : c.color);
      return `<button type="button" class="sw ${on ? 'on' : ''} ${col ? '' : 'def'}" data-lk="${key}" data-lv="${v}" style="--sw:${shown}" aria-pressed="${on}" title="${esc(names ? names[i] : col ? label + ' ' + (i + 1) : 'Default')}" aria-label="${esc(names ? names[i] : col ? label + ' ' + (i + 1) : 'Default')}"></button>`;
    }).join('')}</div></div>`;
    const draw = () => {
      Game.modal(`<h2>Appearance</h2><p class="mut">${esc(s.name)} · how they look in the field and in their portrait.</p>
        <div class="lookEd"><div class="lookPrev">${soldierPic({ ...s, look: L }, { s: 132 })}</div><div class="form">
          ${sw('skin', SKINS, 'Skin tone')}
          <div class="fld"><span>Headgear</span>${seg('head', LOOK.heads.map((n, i) => [i, n]), L.head)}</div>
          ${sw('hair', LOOK.hair, 'Hair')}
          ${sw('tint', LOOK.tints, 'Armour colour', LOOK.tintNames)}
          ${sw('accent', LOOK.accents, 'Accent colour', ['Class colour', 'Coral', 'Gold', 'Green', 'Blue', 'Violet', 'White'])}
        </div></div>
        <div class="row"><button data-x="rand">Randomise</button><button data-x="no">Cancel</button><button class="pri" data-x="ok">Save</button></div>`, {
        rand: () => { Object.assign(L, randomLook(), { tint: ri(0, LOOK.tints.length - 1), accent: ri(0, LOOK.accents.length - 1) }); draw(); },
        no: () => Game.closeModal(),
        ok: () => { s.look = { ...L }; s.skin = L.skin; saveGame(); Game.closeModal(); this.render(); },
      });
      $$('#mBox [data-lk]').forEach(b => b.onclick = () => { SFX.play('click'); const k = b.dataset.lk; L[k] = k === 'skin' ? b.dataset.lv : +b.dataset.lv; draw(); });
      $$('#mBox [data-k="head"]').forEach(b => b.onclick = () => { SFX.play('click'); L.head = +b.dataset.v; draw(); });
    };
    draw();
  },
  bioEditor(s) {
    Game.modal(`<h2>Biography</h2><p class="mut">A few lines about ${esc(s.name)}. It stays with them, and on the memorial if they fall.</p>
      <textarea id="bioTxt" class="bioTxt" maxlength="240" rows="4">${esc(s.bio || '')}</textarea><small class="mut" id="bioN"></small>
      <div class="row"><button data-x="gen">Write one for me</button><button data-x="no">Cancel</button><button class="pri" data-x="ok">Save</button></div>`, {
      gen: () => { $('#bioTxt').value = randomBio(); cnt(); },
      no: () => Game.closeModal(),
      ok: () => { s.bio = $('#bioTxt').value.replace(/\s+/g, ' ').trim().slice(0, 240); saveGame(); Game.closeModal(); this.render(); },
    });
    const cnt = () => { $('#bioN').textContent = `${$('#bioTxt').value.length}/240`; };
    $('#bioTxt').oninput = cnt; cnt(); $('#bioTxt').focus();
  },
  pickClass(s) {
    Game.modal(`<h2>Choose a specialization</h2><p class="mut">${esc(s.name)} has earned a class. This choice is permanent.</p>
      <div class="cpick">${CLASS_KEYS.map(k => { const c = CLASSES[k]; return `<button data-x="c_${k}" style="--cc:${c.color}"><b>${c.name}</b><span>${esc(c.desc)}</span><em>${esc(PERKS[c.base].name)}: ${esc(PERKS[c.base].desc)}</em></button>`; }).join('')}</div>`,
      Object.fromEntries(CLASS_KEYS.map(k => ['c_' + k, () => { assignClass(s, k); SFX.play('win'); saveGame(); Game.closeModal(); this.render(); }])), () => { saveGame(); this.render(); });
  },
  soldierDetail(s) {
    const c = CLASSES[s.cls]; const arm = ARMORS[C.armorTier];
    const u = soldierUnitPreview(s); const w = u.weapon;
    const mopts = slot => {
      const cur = (s.mods || {})[slot] || '';
      const list = Object.keys(ATTACH).filter(id => ATTACH[id].slot === slot && attachUnlocked(id));
      return `<select data-mod="${slot}" aria-label="${ATTACH_SLOTS[slot]}"><option value="">None</option>${list.map(id => { const spare = attachStock(id) - attachFitted(id, s); return `<option value="${id}" ${cur === id ? 'selected' : ''} ${spare > 0 || cur === id ? '' : 'disabled'}>${esc(ATTACH[id].name)} (${Math.max(0, attachStock(id) - attachFitted(id))} spare)</option>`; }).join('')}</select>`;
    };
    const next = s.rank < 6 ? XP_REQ[s.rank + 1] : null;
    const xpPct = next ? clamp((s.xp - XP_REQ[s.rank]) / (next - XP_REQ[s.rank]) * 100, 0, 100) : 100;
    const opts = slot => {
      const cur = s.items[slot];
      const list = Object.keys(ITEMS).filter(id => itemUnlocked(id));
      return `<select data-slot="${slot}">${list.map(id => { const free = itemStock(id) - itemEquipped(id, s) + (s.items.filter(x => x === id).length - (cur === id ? 1 : 0)) * 0; const avail = ITEMS[id].free || itemStock(id) - itemEquipped(id, s) - (s.items[1 - slot] === id ? 1 : 0) > 0 || cur === id; void free; return `<option value="${id}" ${cur === id ? 'selected' : ''} ${avail ? '' : 'disabled'}>${esc(ITEMS[id].name)}${ITEMS[id].free ? '' : ` (${Math.max(0, itemStock(id) - itemEquipped(id))} spare)`}</option>`; }).join('')}</select>`;
    };
    const tree = c.tree.map((pair, i) => {
      const rank = i + 2; const chosen = pair.find(p => s.perks.includes(p)); const open = s.rank >= rank && !chosen;
      return `<div class="trow"><span class="trk">${RANK_SHORT[rank]}</span>${pair.map(p => `<button class="perk ${chosen === p ? 'got' : chosen ? 'no' : open ? 'open' : 'lock'}" ${open ? `data-perk="${p}"` : 'disabled'} data-tip="${esc(PERKS[p].desc)}">${perkIcon(p, c.color, { s: 38 })}<b>${esc(PERKS[p].name)}</b><span>${esc(PERKS[p].desc)}</span></button>`).join('')}</div>`;
    }).join('');
    return `<div class="sh" style="--cc:${c.color}"><div class="shp">${soldierPic(s, { s: 84 })}<div><h2>${esc(s.name)}${s.nick ? ` <em>“${esc(s.nick)}”</em>` : ''}</h2><p>${RANKS[s.rank]} · ${c.name} · ${s.missions} mission${s.missions === 1 ? '' : 's'} · ${s.kills} kill${s.kills === 1 ? '' : 's'}</p>${s.medals && Object.keys(s.medals).length ? `<div class="ribbons">${medalRibbons(s.medals, 26)}</div>` : ''}</div></div>
        <div class="shb"><button id="relook">Appearance</button><button id="rebio">Bio</button><button id="rename">Rename</button><button id="renick">Callsign</button><button id="dismiss" class="dangerBtn">Dismiss</button></div></div>
      ${s.bio ? `<p class="bio">${esc(s.bio)}</p>` : ''}
      <div class="ptraits">${(s.ptraits || []).map(t => `<span class="pt ${PTRAITS[t].good ? 'good' : 'bad'}" data-tip="${esc(PTRAITS[t].desc + ' ' + PTRAITS[t].how)}"><b>${esc(PTRAITS[t].name)}</b> ${esc(PTRAITS[t].desc)}</span>`).join('')}${(() => { const bb = bestBond(s); return bb ? `<span class="pt bond" data-tip="+${5 * bb.lv} aim within 4 tiles of each other, and vengeance if one falls."><b>${BOND_NAMES[bb.lv]}</b> with ${esc(bb.name)} · ${bb.n} operations together</span>` : '<span class="pt none">No bonds yet: three operations survived together makes two soldiers Comrades.</span>'; })()}</div>
      <div class="xp"><span>XP ${s.xp}${next ? ' / ' + next : ''}</span><div class="pbar"><i style="width:${xpPct}%"></i></div>
        ${canPromote(s) ? `<button id="promo" class="pri">Promote to ${RANKS[s.rank + 1]}</button>` : ''}
        ${s.cls === 'recruit' && s.rank >= 1 ? '<button id="classPick" class="pri">Choose class</button>' : ''}</div>
      <div class="stats">${[['HP', u.hp], ['Aim', u.aim], ['Will', u.will], ['Mobility', u.mob], ['Defense', u.def], ['Armor', u.armor]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      <div class="kit"><div class="kw">${weaponIcon(c.weapon, C.weaponTier, { s: 44 })}<div><span>Weapon</span><b>${esc(w.name)}</b><small>${w.dmg[0]}–${w.dmg[1]} damage · ${u.maxAmmo} ammo${w.crit ? ` · ${w.crit}% crit` : ''}</small></div></div><div class="kw">${armorIcon(C.armorTier, { s: 44 })}<div><span>Armor</span><b>${esc(arm.name)}</b><small>${arm.hp ? '+' + arm.hp + ' HP · ' : ''}${arm.armor ? '+' + arm.armor + ' armor' : 'No armor'}${arm.def ? ' · +' + arm.def + ' defense' : ''}</small></div></div>
        <div class="slot kw">${itemIcon(s.items[0], { s: 44 })}<div><span>Utility 1</span>${opts(0)}</div></div><div class="slot kw">${itemIcon(s.items[1], { s: 44 })}<div><span>Utility 2</span>${opts(1)}</div></div></div>
      <h3>Weapon attachments</h3><div class="kit">${Object.keys(ATTACH_SLOTS).map(slot => { const id = (s.mods || {})[slot]; return `<div class="mslot kw">${attachIcon(id, { s: 40, slot })}<div><span>${ATTACH_SLOTS[slot]}${id ? ' · ' + esc(ATTACH[id].desc) : ''}</span>${mopts(slot)}</div></div>`; }).join('')}</div>
      ${c.base ? `<h3>Abilities</h3><div class="trow base"><span class="trk">${RANK_SHORT[1]}</span><button class="perk got" disabled>${perkIcon(c.base, c.color, { s: 38 })}<b>${esc(PERKS[c.base].name)}</b><span>${esc(PERKS[c.base].desc)}</span></button></div>${tree}` : '<p class="mut">Recruits earn a specialization at their first promotion (2 XP: survive a mission and land a kill).</p>'}
      ${s.wound ? `<p class="warnT">Recovering: ${s.wound} day${s.wound === 1 ? '' : 's'}.</p>` : ''}`;
  },

  // ===== Facilities =====
  facTab(main) {
    main.innerHTML = `<div class="pane2"><section><h2>Facilities</h2><p class="mut">Ironroot has six excavated bays. One construction at a time.</p>
      <div class="fgrid">${C.facilities.map((f, i) => {
        if (!f) return `<div class="bay empty"><span>Bay ${i + 1}</span><b>Empty</b>${C.build ? '<p class="mut">Crew busy</p>' : `<button data-bay="${i}">Build here</button>`}</div>`;
        const F = FACILITIES[f.type];
        return `<div class="bay ${f.done ? 'built' : 'wip'}">${facIcon(f.type, { s: 46, cls: f.done ? '' : 'dim' })}<span>Bay ${i + 1}</span><b>${esc(F.name)}</b><p>${esc(F.desc)}</p>${f.done ? '' : `<div class="tn">${C.build.days} days left</div>`}</div>`;
      }).join('')}</div></section>
      <aside><h3>Available</h3><ul class="dlist">${Object.entries(FACILITIES).map(([id, F]) => `<li class="dl-i">${facIcon(id, { s: 32 })}<span><b>${esc(F.name)}</b> — ${esc(F.desc)} <small>${esc(costStr(scaledCost(F.cost)))} · ${F.days} days · ${C.facilities.filter(f => f && f.type === id).length}/${F.max}</small></span></li>`).join('')}</ul></aside></div>`;
    $$('[data-bay]').forEach(b => b.onclick = () => {
      const slot = +b.dataset.bay;
      const opts = Object.entries(FACILITIES).filter(([id, F]) => C.facilities.filter(f => f && f.type === id).length < F.max);
      Game.modal(`<h2>Build in bay ${slot + 1}</h2><div class="col">${opts.map(([id, F]) => { const cost = scaledCost(F.cost); return `<button class="fopt" data-x="f_${id}" ${canAfford(cost) ? '' : 'disabled'}>${facIcon(id, { s: 42 })}<span><b>${esc(F.name)}</b> <small>${esc(costStr(cost))} · ${F.days} days</small><br><span class="mut">${esc(F.desc)}</span></span></button>`; }).join('')}<button data-x="close">Cancel</button></div>`,
        Object.assign({ close: () => Game.closeModal() }, Object.fromEntries(opts.map(([id, F]) => ['f_' + id, () => { const cost = scaledCost(F.cost); if (!canAfford(cost)) return; pay(cost); C.facilities[slot] = { type: id, done: false }; C.build = { slot, days: F.days }; clog(`Construction started: ${F.name}.`); saveGame(); SFX.play('build'); Game.closeModal(); this.render(); }]))));
    });
  },

  // ===== Archive =====
  archive(main) {
    const st = C.stats;
    main.innerHTML = `<div class="pane2"><section><h2>Archive</h2>
      <div class="stats wide">${[['Operations', st.missions], ['Successful', st.wins], ['Choir killed', st.kills], ['Soldiers lost', st.lost], ['Regions held', heldRegions().length + '/8'], ['Difficulty', DIFFS[C.diff].name]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      <h3>Choir field guide</h3><p class="mut">Every Choir type you have met, in any campaign or skirmish.</p>
      <div class="guide">${Object.entries(ENEMIES).filter(([, d]) => !d.structure).map(([k, d]) => codexHas(k)
        ? `<div class="gi" style="--ec:${d.color}"><b>${esc(d.name)}</b><span>${d.hp} HP${d.armor ? ' · ' + d.armor + ' armor' : ''}${d.def ? ' · ' + d.def + ' defense' : ''} · move ${d.mob}${d.flying ? ' · flies' : ''}${d.mech ? ' · machine' : ''}</span><p>${esc(d.desc)}</p></div>`
        : '<div class="gi unk"><b>Unknown signal</b><span>Not yet encountered</span></div>').join('')}</div>
      <h3>The story so far</h3><ol class="story">${STORY.map((st, i) => { const r = C.story && C.story.done[st.id]; const cur = C.missions.some(m => m.story === st.id); return `<li class="${r || (cur ? 'now' : 'lock')}"><b>${r || cur ? esc(st.name) : 'Chapter ' + (i + 1)}</b><span>${r === 'win' ? 'Won' + ((C.story.choice || {})[st.id] !== undefined ? ': ' + esc(st.choices[C.story.choice[st.id]].t) : ': decision waiting') : r === 'lose' ? 'Lost' : cur ? 'Waiting in Operations' : 'Not yet'}</span></li>`; }).join('')}</ol>
      <h3>Command log</h3><ul class="loglist">${C.log.map(l => `<li><span>Day ${l.day}</span>${esc(l.t)}</li>`).join('')}</ul></section>
      <aside><h3>Memorial</h3>${C.memorial.length ? `<ul class="mem">${C.memorial.slice().reverse().map(m => `<li class="hasPic">${soldierPic({ cls: m.clsKey || CLASS_KEYS.find(k => CLASSES[k].name === m.cls) || 'recruit', look: m.look, skin: m.look ? m.look.skin : SKINS[(m.name || '').length % SKINS.length], id: (m.name || '').length }, { s: 46 })}<div><b>${esc(m.rank)} ${esc(m.name)}${m.nick ? ` “${esc(m.nick)}”` : ''}</b><span>${esc(m.cls)} · ${m.missions} missions · ${m.kills} kills</span>${m.bio ? `<p class="bio">${esc(m.bio)}</p>` : ''}${m.medals && Object.keys(m.medals).length ? `<div class="ribbons">${medalRibbons(m.medals, 20)}</div>` : ''}<small>Fell on day ${m.day}, ${esc(m.op)}</small></div></li>`).join('')}</ul>` : '<p class="mut">No one has fallen yet. Keep it that way.</p>'}</aside></div>`;
  },
};
function soldierUnitPreview(s) {
  const prevB = B;
  const u = soldierUnit(s, { armorTier: C.armorTier, weaponTier: C.weaponTier, diff: C.diff });
  B = prevB; return u;
}
