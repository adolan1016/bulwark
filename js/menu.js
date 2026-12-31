'use strict';
// ---------- Title menu, setup screens, save slots, settings, guides, tips ----------
const VERSION = '8.8.3';
const TITLES = { new: 'New campaign', load: 'Load game', skirmish: 'Quick skirmish', guide: 'Field guide', help: 'How to play', settings: 'Settings', install: 'Play offline', about: 'Records and medals', daily: 'Daily challenge', editor: 'Map editor' };
const NAV = [
  { v: 'continue', t: 'Continue' },
  { v: 'new', t: 'New campaign', d: 'Start a fresh war on one of three save slots' },
  { v: 'load', t: 'Load game', d: 'Your saves, plus export and import between devices' },
  { v: 'skirmish', t: 'Quick skirmish', d: 'One battle on your terms. Nothing is saved' },
  { v: 'training', t: 'Basic training', d: 'A short guided battle that teaches the basics' },
  { v: 'daily', t: 'Daily challenge', d: 'Today’s operation: the same map and squad for everyone' },
  { v: 'editor', t: 'Map editor', d: 'Build your own battles and share them by QR code' },
  { v: 'guide', t: 'Field guide', d: 'The Choir, Bulwark classes and gear' },
  { v: 'help', t: 'How to play', d: 'Every system explained, controls and what’s new' },
  { v: 'settings', t: 'Settings', d: 'Speed, sound, display and touch' },
  { v: 'install', t: 'Play offline', d: 'Install on your PC or iPhone' },
  { v: 'about', t: 'Records', d: 'Achievements, lifetime stats and credits' },
];
const FIELD_TIER = { thrall: 1, gnat: 1, shardling: 1, lurker: 2, burster: 2, weaver: 3, warden: 3, watcher: 4, shrike: 4, wraith: 5, cantor: 5, siren: 6, ravager: 6, colossus: 7, matron: 7 };
const warLabel = f => f <= 2 ? 'Early war' : f <= 5 ? 'Mid war' : 'Late war';

// the device checklist on the Play offline page
const DEVICE_CHECKS = [
  'With Wi-Fi and mobile data off, Bulwark opens from the home screen (or the installed app on the PC) and reaches the title screen.',
  'Basic training: tap a soldier, then tap a tile twice to move there.',
  'In battle, pinch to zoom and drag with one finger to pan.',
  'Turn the phone sideways: the battle screen rearranges and stays usable.',
  'Leave the app mid-battle and come back later: the battle continues where you left it.',
  'Export a campaign as a QR code and import it on your other device.',
  'Download a backup and check that the file shows up in Files (or Downloads on the PC).',
  'Sound and music start after your first tap, and voice callouts can be heard.',
  'With Battery saver on, battles still feel smooth enough.',
  'Controller (PC): connect it, press a button, move the cursor, press A to move and Y to end the turn.',
];
function devChecks() { try { return JSON.parse(localStorage.getItem('bulwark_devcheck') || '{}') || {}; } catch (e) { return {}; } }
async function runDeviceCheck(out) {
  if (!out) return; out.innerHTML = '<li>Checking…</li>';
  const rows = [];
  const add = (ok, label, detail) => rows.push(`<li class="${ok === true ? 'ok' : ok === false ? 'bad' : 'meh'}"><b>${ok === true ? 'OK' : ok === false ? 'Check' : 'Info'}</b><span>${esc(label)}${detail ? ' · ' + esc(detail) : ''}</span></li>`);
  const st = offlineState();
  add(st.k === 'app' || st.k === 'file' || st.k === 'ready', 'Plays offline', st.t);
  add(isStandalone() ? true : null, 'Installed app', isStandalone() ? 'Running from the home screen or app window' : 'Running in a browser tab');
  const prot = await Backup.status(); add(prot === 'protected' ? true : prot === 'unknown' ? null : false, 'Storage protected from clean-up', prot);
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); add(null, 'Storage', `${Math.round((e.usage || 0) / 1024)} KB used of ${Math.round((e.quota || 0) / 1048576)} MB available`); } } catch (e) { /* ignore */ }
  add(Backup.last() ? (Backup.due() ? false : true) : (Backup.hasCampaign() ? false : null), 'Backup', Backup.last() ? `last one ${ago(Backup.last())}` : 'none yet');
  add(!!(SFX.ctx && SFX.ctx.state === 'running'), 'Sound', SFX.ctx ? SFX.ctx.state : 'starts after your first tap');
  add('speechSynthesis' in window ? true : null, 'Voice callouts', 'speechSynthesis' in window ? 'supported' : 'not supported here');
  add(typeof Pad !== 'undefined' && Pad.pad() ? true : null, 'Controller', typeof Pad !== 'undefined' && Pad.pad() ? Pad.pad().id.slice(0, 40) : 'none detected (press a button on it first)');
  const fps = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = t => { n++; if (t - t0 < 1000) requestAnimationFrame(f); else res(Math.round(n * 1000 / (t - t0))); }; requestAnimationFrame(f); });
  add(fps >= 50 ? true : fps >= 28 ? null : false, 'Screen refresh', `${fps} frames a second${fps < 50 ? ' · try Battery saver if battles feel slow' : ''}`);
  add(null, 'Screen', `${innerWidth} × ${innerHeight} at ${(window.devicePixelRatio || 1).toFixed(1)}× pixel density`);
  out.innerHTML = rows.join('');
}
// what changed in each version, newest first
const WHATS_NEW = [
  { v: '8.8.3', items: ['Fixed flat grey patches on characters and white glows on soldiers on iPhones and iPads.'] },
  { v: '8.8.2', items: ['Fixed battles that stayed on Round 0 with nobody able to move, and saved battles that would not resume. A sound error on many phones and some computers caused both.', 'The title screen opens much faster: it now downloads only what it shows. Full character detail arrives once you start playing.', 'Phones: End turn, Overwatch all and Undo have their own row, five actions fit on screen instead of two, and tips no longer cover the squad or the controls.', 'Touch screens: every tile a soldier can reach is marked, and tapping one shows the route with a Move here button.', 'Battles open closer to your squad, with the ground ahead in view. Prefer the old view? Choose Wide under Settings, Display.'] },
  { v: '8.7', items: ['The Torch prototype bends properly: her knees and elbows keep their shape, and her knee pads stay on her knees when she kneels and runs.', 'New in the Torch prototype view: swap her hair, hat, armor, coat, boots, backpack and weapon to see how parts fit together. Battles always use her standard outfit.'] },
  { v: '8.6', items: ['The Torch prototype is lighter: a quarter fewer polygons and a smaller download, with the same hair, face and outfit.', 'Cleaner detail on her: rounder coat shoulders, crisp reflective bands, and no pale line along the jaw.', 'She is still optional. Turn her on from Torch prototype on the title screen, or in Settings.'] },
  { v: '8.5', items: ['Torch prototype: the first character in the new art direction. Look at her from every side from the title screen, then switch her into your battles there or in Settings, Display. Everyone else is unchanged.', 'Characters arrive much faster. Your squad downloads first, starting with a small version, and a dropped download is tried again by itself.', 'The old blocky figures are gone. If a character is still on the way you see a silhouette, and if one cannot be downloaded the game says so and offers to try again.', 'Cleaner outlines on small figures, and Patch no longer flares white in the distance.', 'A closer starting camera is available in Settings, Display. The standard view has not changed.', 'The old title picture no longer flashes up while the game loads.'] },
  { v: '8.0', items: ['Everyone is a real person now. All new characters with true proportions, real faces that blink and react, hair, tailored coats, worn armor and hands that hold their weapons.', 'New movement: soldiers shoulder their weapons, kneel behind cover, run with weight and shift from foot to foot while they wait.', 'The Thrall, Lurker, Warden, Shrike and Templar have been rebuilt the same way. They used to be people.', 'Softer, more natural light and worn surfaces across every battlefield.', 'Duets: for 4 Resolve, two soldiers strike as one. The first opens, the second finishes, and every pairing of classes does something different. Close friends pay 3.', 'Send feedback: a short form in the title screen and pause menus that makes a message you can send.', 'New players start with one button.'] },
  { v: '7.0', items: ['Everyone has been remade: sculpted faces, layered hair, cloth that moves, worn armor and real weapon parts. Portraits are now photographs of the actual character.', 'The first six and the staff of Ironroot each have a costume of their own. Winning a personal operation changes how that soldier looks for the rest of the war.', 'Each of them stands, runs, idles, fires and celebrates in their own way.', 'Dossiers: four chapters for each of the six, opened by playing. Twelve new evening scenes carry their stories past the personal operations, and there is a last night before the Spire.', 'Portrait cut-ins when a signature ability or a remarkable kill happens. Turn them off in Settings, Display.', 'The Choir has been redesigned from the Thrall to the Colossus, and four new types arrive late in the war: Templar, Gravetender, Refrain and Undertow.', 'All 13 story operations and the Spire now have hand-built battlefields.', 'Adaptive challenge: a small nudge to enemy aim and health after a run of losses or clean wins. Turn it off in Settings, Gameplay. The Spire has been rebalanced.'] },
  { v: '6.0', items: ['The Long War: the campaign now has three acts and 13 story operations, with briefings, decisions and an ending built from what you did. The Spire opens at the end of act three.', 'The first six: new campaigns start with Torch, Wren, Patch, Granite, Static and Dash. Each has a personal operation that earns a signature ability.', 'Everyone is someone: 12 personalities with their own lines and strengths, illustrated portraits, new builds, hair, faces and kit, and a personal goal that teaches an extra ability. Edit it all under Appearance.', 'Evenings at Ironroot: conversations between operations, with choices that matter.', 'Three new operations (Uplink, Signal Fire, Intercept) and snowfields. Markers now point to every objective.', 'Sworn enemies: a Choir unit that kills one of yours and survives gets a name, grows stronger and comes back. Settle the score for a reward.', 'Heralds fight in two stages. Doctrines in Engineering give the whole squad lasting upgrades. Majors keep learning through cross-training.', 'The Chorus now rises faster in each act.'] },
  { v: '5.0', items: ['The Gauntlet: seven battles with one squad. Pick your route, draft an upgrade after every win, and beat a Herald and the Spire. Beating a run unlocks tougher Heat levels.', 'Commander levels: every battle earns experience and moves three standing goals along. Levels unlock tracer colours, armour, squads and Gauntlet upgrades.', 'Salvage: after a won campaign operation, choose one of three finds to bring home. An S grade adds a fourth.', 'Headquarters rebuilt: a living world map that shows how far the Chorus has spread, a cutaway of Ironroot with its rooms at work, and your soldiers in 3D in the barracks, at squad select and after battles.', 'A signal marker points to the nearest Choir group when nobody is in sight, and the last few enemies now come to you.', 'New menu, reward and headquarters sounds.'] },
  { v: '4.0', items: ['New sound from the ground up: layered weapons, footsteps on every surface, impacts, creature voices, positioned left and right with echo that fits the place.', 'A new score with a Bulwark theme. It builds as the fight heats up, thins out on the Choir\'s turn and changes for Heralds.', 'Resolve: kills earn it, and you spend it on Dead Aim (a shot that cannot miss), Adrenaline (one more action) or Rally (heal and steady the whole squad).', 'Undo a move (U) if it revealed no enemies. Overwatch all (O) sets everyone on watch and ends the turn.', 'Shoot fuel drums and vehicles to blow them up. Grenades now list who is in the blast.', 'The target card shows your chance to kill, and health bars show what a hit will take.', 'Side orders in every battle, kill streaks, a grade from S to D, and Play again after a skirmish.', 'Missed shots help the next one: +10 aim for each miss in a row, up to +20.', 'Spoken voice lines are now short radio captions. You can turn the spoken ones back on in Settings › Audio.'] },
  { v: '3.0', items: ['A new 3D look: real geometry with cel shading, ink outlines, live shadows, glow and a camera you can turn. Every soldier and Choir creature is a fully animated 3D character.', 'Turn the camera with Q and R, the round-arrow buttons, or by dragging with the right mouse button. Zoom in for a lower, closer view.', 'Action camera: an over-the-shoulder view when your soldiers fire. Turn it off in Settings › Display.', 'Classic and Pixel are still there in Settings › Display. Saves work in every look.'] },
  { v: '2.0', items: ['A new Pixel look: detailed isometric pixel art drawn with the Phaser engine, with dithered fog, glowing Choir, pools of light at night and drifting cloud shadows. Switch between Classic and Pixel in Settings › Display, even in the middle of a battle.', 'Problem reports and the playtest badge work in both looks.'] },
  { v: '1.9', items: ['Report a problem: one code that captures your device, settings, recent errors and the current battle, so a bug can be replayed exactly.', 'This What’s new screen, and a How to play guide that covers every system.', 'A balance pass: battle events now turn up in about half of battles instead of nearly all of them. The Signaller and the pistol were measured over hundreds of simulated battles and stay as they are.'] },
  { v: '1.8', items: ['Map editor: draw your own battlefields, place Choir groups, play them and share them by QR code.', 'Play by code: fight a friend over distance, one link or code per turn.', 'The Signaller class with a scout drone, a pistol sidearm for everyone, and a blade for Breachers.', 'Weather and battle events: rain, fog, sandstorms, drop ships, supply crates, power cuts and civilians.', 'Story choices at the end of every won chapter.', 'What next: Ironroot lists what needs your attention.', 'Faster drawing on big maps.'] },
  { v: '1.7', items: ['Backup files and reminders, plus protected storage.', 'Battery saver and a Device check.', 'Voice callouts, battlefield ambience and death animations.', 'Bonds between soldiers, and personality traits.', 'Hand-made map pieces and thin walls.', 'A smarter Choir, and Heralds that call their guard.', 'Pass and play against a second player.'] },
  { v: '1.6', items: ['Story operations, elite Choir and monthly Herald hunts.', 'Ironman mode and battle modifiers.', 'The daily challenge.', 'Colour-blind modes, larger text and controller support.'] },
  { v: '1.5', items: ['Separate battle saves for each campaign and for skirmishes.', 'Soldier looks, bios and portraits.', 'Weapon attachments built in Engineering.'] },
  { v: '1.4', items: ['A new look for the battlefield.', 'Basic training, fast-forward for the Choir turn and overwatch warnings.'] },
];
const verNum = v => String(v || '0').split('.').reduce((a, n) => a * 100 + (+n || 0), 0);
// battle modifier buttons, shared by new campaign and skirmish setup
function bmodButtons(sel) { return `<div class="mods">${Object.entries(BMODS).map(([k, b]) => `<button type="button" class="modB ${sel.includes(k) ? 'on' : ''}" data-bm="${k}" aria-pressed="${sel.includes(k)}"><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></button>`).join('')}</div>`; }
function toggleBmod(list, k) { if (list.includes(k)) return list.filter(x => x !== k); return [...list.filter(x => x !== BMODS[k].not), k]; }
// full backups: every campaign slot, battles in progress, achievements, records and daily scores in one file
const Backup = {
  KEY: 'bulwark_backup_at',
  last() { return +localStorage.getItem(this.KEY) || 0; },
  hasCampaign() { try { return SLOT_KEYS.some(k => localStorage.getItem(k)); } catch (e) { return false; } },
  due() { return this.hasCampaign() && Date.now() - this.last() > 7 * 864e5; },
  mark() { try { localStorage.setItem(this.KEY, String(Date.now())); } catch (e) { /* ignore */ } },
  collect() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('bulwark_') && k !== this.KEY) data[k] = localStorage.getItem(k); }
    return { app: 'bulwark', v: 1, version: VERSION, at: Date.now(), data };
  },
  fileName() { const d = new Date(); return `bulwark-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; },
  async download() {
    const txt = JSON.stringify(this.collect()); const name = this.fileName();
    // on an iPhone the share sheet can save straight to Files or iCloud Drive
    try {
      const file = new File([txt], name, { type: 'application/json' });
      if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Bulwark backup' }); this.mark(); return true; }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    this.mark(); return true;
  },
  parse(txt) { const b = JSON.parse(txt); if (!b || b.app !== 'bulwark' || !b.data || typeof b.data !== 'object') throw new Error('not a backup'); return b; },
  slotsIn(b) { return SLOT_KEYS.map((k, i) => { try { const d = b.data[k] ? JSON.parse(b.data[k]) : null; return d ? `Slot ${i + 1}: ${d.commander || 'Director'}, day ${+d.day || 1}` : `Slot ${i + 1}: empty`; } catch (e) { return `Slot ${i + 1}: unreadable`; } }); },
  restore(b) {
    const drop = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith('bulwark_battle') || SLOT_KEYS.includes(k))) drop.push(k); }
    drop.forEach(k => localStorage.removeItem(k));
    for (const k in b.data) if (k.startsWith('bulwark_') && typeof b.data[k] === 'string') localStorage.setItem(k, b.data[k]);
    this.mark();
  },
  // ask the browser not to clear this game's storage when space runs low
  async protect() { try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* not supported */ } },
  async status() { try { if (navigator.storage && navigator.storage.persisted) return (await navigator.storage.persisted()) ? 'protected' : 'not protected'; } catch (e) { /* ignore */ } return 'unknown'; },
  box() {
    const l = this.last(); const due = this.due();
    return `<div class="bkBox ${due ? 'due' : ''}"><div><b>Backups</b><span>${l ? `Last backup ${ago(l)}` : 'No backup yet'}${due ? ' · one is due' : ''}. A backup file holds every slot, battles in progress, achievements and records. Keep it somewhere safe, like Files or iCloud Drive.</span></div>
      <div class="row left"><button type="button" class="pri" data-bk="save">Download backup</button><button type="button" data-bk="load">Restore from backup</button></div></div>`;
  },
  bind(el, after) {
    const s = $('[data-bk="save"]', el), r = $('[data-bk="load"]', el);
    if (s) s.onclick = async () => { await this.download(); Game.toast('Backup saved'); if (after) after(); };
    if (r) r.onclick = () => this.restoreDialog(after);
  },
  restoreDialog(after) {
    Game.modal(`<h2>Restore from backup</h2><p class="mut">Choose a backup file made with Download backup. Restoring replaces every campaign on this device with the ones in the file.</p>
      <label class="fileBtn"><input type="file" id="bkFile" accept=".json,application/json,text/plain"><span>Choose a backup file</span></label>
      <div id="bkInfo"></div><p id="bkMsg" class="warnT"></p>
      <div class="row"><button data-x="no">Cancel</button><button class="pri" data-x="go" disabled id="bkGo">Restore</button></div>`, {
      no: () => Game.closeModal(),
      go: () => { if (!this._pending) return; this.restore(this._pending); this._pending = null; Game.closeModal(); Game.toast('Backup restored'); C = null; B = null; Game.menu(); if (after) after(); },
    });
    $('#bkFile').onchange = e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      f.text().then(t => { const b = this.parse(t); this._pending = b; $('#bkInfo').innerHTML = `<ul class="dlist">${this.slotsIn(b).map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="mut">Made ${new Date(b.at).toLocaleString()} with version ${esc(b.version || '?')}.</p>`; $('#bkMsg').textContent = 'Everything on this device will be replaced by this backup.'; $('#bkGo').disabled = false; })
        .catch(() => { this._pending = null; $('#bkMsg').textContent = 'That file isn’t a Bulwark backup.'; $('#bkGo').disabled = true; });
    };
  },
};

// daily challenge scores, kept on this device
const Daily = {
  KEY: 'bulwark_daily',
  all() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { return {}; } },
  get(day) { return this.all()[day] || null; },
  score(res) {
    const lost = res.soldiers.filter(r => !r.alive).length, home = res.soldiers.length - lost, dmg = res.soldiers.reduce((a, r) => a + (r.dmg || 0), 0);
    const parts = [['Victory', res.win ? 1000 : 0], ['Choir killed', res.kills * 60], ['Elites killed', (res.eliteKills || 0) * 80], ['Soldiers home', res.win ? home * 120 : 0], ['Soldiers lost', -lost * 150], ['Rounds taken', -res.rounds * 15], ['Damage taken', -dmg * 4]];
    return { total: Math.max(0, parts.reduce((a, p) => a + p[1], 0)), parts };
  },
  record(res) {
    const all = this.all(); const day = res.mission.daily; const sc = this.score(res);
    const e = all[day] || { best: 0, tries: 0, won: false };
    e.tries++; const newBest = e.tries === 1 || sc.total > e.best;
    if (newBest) { e.best = sc.total; e.rounds = res.rounds; e.kills = res.kills; }
    e.won = e.won || res.win; all[day] = e;
    const keys = Object.keys(all).sort(); while (keys.length > 60) delete all[keys.shift()];
    try { localStorage.setItem(this.KEY, JSON.stringify(all)); } catch (err) { /* storage unavailable */ }
    return { ...sc, best: e.best, newBest, tries: e.tries };
  },
};

// lifetime records, kept apart from campaign saves
const Life = {
  get() { try { return JSON.parse(localStorage.getItem('bulwark_life') || '{}') || {}; } catch (e) { return {}; } },
  add(k, n = 1) { const s = this.get(); s[k] = (+s[k] || 0) + n; try { localStorage.setItem('bulwark_life', JSON.stringify(s)); } catch (e) { /* ignore */ } },
  reset() { try { localStorage.removeItem('bulwark_life'); } catch (e) { /* ignore */ } },
};

// install / offline state
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; Menu.foot(); if (Menu.view === 'install') Menu.open('install'); });
window.addEventListener('appinstalled', () => { deferredInstall = null; Menu.foot(); });
// an installed app reports 'standalone'; a browser in F11 fullscreen does not
function isStandalone() { try { return matchMedia('(display-mode: standalone)').matches || !!navigator.standalone; } catch (e) { return false; } }
function offlineState() {
  if (window.Web && Web.can) return Web.chip();
  if (isStandalone()) return { k: 'app', t: 'Installed app' };
  if (location.protocol === 'file:') return { k: 'file', t: 'Offline copy' };
  if (navigator.serviceWorker && navigator.serviceWorker.controller) return { k: 'ready', t: 'Offline ready' };
  return { k: 'online', t: 'Needs a connection' };
}
function ago(t) {
  if (!t) return 'some time ago';
  const s = (Date.now() - t) / 1000; const f = (n, u) => `${n} ${u}${n === 1 ? '' : 's'} ago`;
  if (s < 90) return 'just now'; if (s < 3600) return f(Math.round(s / 60), 'minute'); if (s < 129600) return f(Math.round(s / 3600), 'hour'); return f(Math.round(s / 86400), 'day');
}
function applySettings() {
  const hr = document.documentElement;
  hr.classList.toggle('cb-deut', Settings.cb === 'deut'); hr.classList.toggle('cb-trit', Settings.cb === 'trit');
  hr.classList.toggle('tx-l', +Settings.textSize === 1.15); hr.classList.toggle('tx-xl', +Settings.textSize === 1.3);
  if (typeof PALS !== 'undefined') PAL = PALS[Settings.cb] || PALS.off;
  if (typeof R !== 'undefined') { R.miniDirty = true; if (R.cv && B) R.resize(); }
  document.documentElement.classList.toggle('rm', !!Settings.reduceMotion);
  const t = $('#scr-tac'); if (t) t.classList.toggle('nolog', !Settings.showLog);
  if (SFX.out) SFX.out.gain.value = Settings.vol;
  if (typeof Ambience !== 'undefined') Ambience.level();
  if (typeof Music !== 'undefined') Music.applyLevel();
}
// one-time field tips during a campaign
function tip(key, title, text) {
  if (!C || Game.skirmish || C.tips === false) return;
  C.tipsSeen = C.tipsSeen || {}; if (C.tipsSeen[key]) return;
  C.tipsSeen[key] = true; saveGame();
  const el = $('#tipCard');
  el.innerHTML = `<b>${esc(title)}</b><p>${esc(text)}</p><div class="row"><button data-t="off">Turn off tips</button><button class="pri" data-t="ok">Got it</button></div>`;
  el.classList.remove('hidden');
  $('[data-t=ok]', el).onclick = () => el.classList.add('hidden');
  $('[data-t=off]', el).onclick = () => { C.tips = false; saveGame(); el.classList.add('hidden'); };
}

const seg = (key, opts, cur) => `<div class="seg" role="group">${opts.map(([v, l]) => { const on = String(v) === String(cur); return `<button type="button" data-k="${key}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}">${l}</button>`; }).join('')}</div>`;
const tabsHTML = (key, opts, cur) => `<div class="ptabs" role="tablist">${opts.map(([v, l]) => `<button type="button" role="tab" data-tab-k="${key}" data-tab-v="${v}" class="${v === cur ? 'on' : ''}" aria-selected="${v === cur}">${l}</button>`).join('')}</div>`;

const Menu = {
  view: null, raf: 0, nc: null,
  sk: { type: 'purge', biome: 'urban', size: 44, fl: 5, diff: 'normal', squad: 6, bmods: [], pvp: 'ai' },
  tabs: { guide: 'choir', help: 'basics', settings: 'game' },

  init() {
    $('#menuNav').addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      SFX.init(); SFX.play('click');
      if (b.dataset.v === 'continue') Game.continueGame(); else if (b.dataset.v === 'resume') Game.resumeBattle(readBattleSave('skirmish')); else if (b.dataset.v === 'training') Game.startTraining(); else this.open(b.dataset.v);
    });
    document.addEventListener('keydown', e => {
      if (Game.cur !== 'menu' || Game.modalOpen()) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Escape' && this.view) { e.preventDefault(); this.close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const inPanel = this.view && $('#menuPanel').contains(document.activeElement);
        const list = $$('button:not([disabled])', inPanel ? $('#menuPanel') : $('#menuNav')).filter(b => b.offsetParent !== null);
        if (!list.length) return; e.preventDefault();
        let i = list.indexOf(document.activeElement);
        i = i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; list[i].focus();
      }
    });
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', () => this.foot());
  },
  showMain() { this.close(); this.foot(); },
  renderNav() {
    const i = latestSlot(); const d = i >= 0 ? readSlot(i) : null; const bs = readBattleSave('skirmish'); const cb = i >= 0 ? readBattleSave(i) : null;
    const resume = bs && bs.skirmish ? `<button class="navBtn cont" data-v="resume"><b>Resume skirmish</b><span>${esc(bs.name || 'Skirmish')} · round ${+bs.round || 1}</span></button>` : '';
    $('#menuNav').innerHTML = resume + NAV.filter(n => n.v !== 'continue' || d).map(n => {
      if (n.v === 'continue') {
        const day = +d.day || 1; const mid = !!cb;
        return `<button class="navBtn ${resume ? '' : 'cont'}" data-v="continue"><b>Continue</b><span>${esc(d.commander || 'Director')} · slot ${i + 1} · ${mid ? `mid-mission: ${esc(cb.name || 'operation')}, round ${+cb.round || 1}` : `month ${Math.floor((day - 1) / 30) + 1}, day ${((day - 1) % 30) + 1} · ${esc((DIFFS[d.diff] || DIFFS.normal).name)}`}</span><span class="cbar" title="Chorus ${clamp(+d.chorus || 0, 0, 100)}%"><i style="width:${clamp(+d.chorus || 0, 0, 100)}%"></i></span></button>`;
      }
      const fresh = !d && !(+Life.get().trained) && !(+Life.get().battles);
      const pri = fresh ? n.v === 'training' : !d && n.v === 'new';
      let sub = fresh && n.v === 'training' ? 'New here? Start with this five-minute guided battle' : n.d;
      if (n.v === 'daily') { const td = Daily.get(Game.today()); if (td) sub = `Best today ${td.best.toLocaleString()} · ${td.tries} attempt${td.tries === 1 ? '' : 's'}`; }
      return `<button class="navBtn ${this.view === n.v ? 'on' : ''} ${pri ? 'pri' : ''}" data-v="${n.v}"><b>${n.t}</b><span>${sub}</span></button>`;
    }).join('');
  },
  foot() {
    const el = $('#menuFoot'); if (!el) return;
    const s = offlineState();
    el.innerHTML = `<button class="chip ch-${s.k}" data-v="install" type="button">${s.t}</button>${Backup.due() ? '<button class="chip ch-warn" data-v="load" type="button">Backup due</button>' : ''}<button class="chip" data-feedback type="button">Send feedback</button><span>Version ${VERSION}</span><span class="kh">Arrow keys and Enter work here</span>`;
    $$('button[data-v]', el).forEach(b => b.onclick = () => this.open(b.dataset.v));
  },
  open(v) {
    this.view = v; cancelAnimationFrame(this.raf);
    const p = $('#menuPanel'); p.classList.remove('hidden', 'in'); void p.offsetWidth; p.classList.add('in');
    $('#scr-menu').classList.add('panelOpen');
    p.innerHTML = `<div class="mpHead"><button class="back" id="mpBack" type="button">Back</button><h2>${esc(TITLES[v])}</h2></div><div class="mpBody" id="mpBody"></div>`;
    $('#mpBack').onclick = () => { SFX.play('click'); this.close(); };
    this.renderView(v, $('#mpBody'), {});
    p.scrollTop = 0; this.renderNav();
    $('#mpBack').focus({ preventScroll: true });
  },
  close() {
    const wasOpen = this.view; this.view = null; cancelAnimationFrame(this.raf);
    const p = $('#menuPanel'); if (p) { p.classList.add('hidden'); p.innerHTML = ''; }
    $('#scr-menu').classList.remove('panelOpen'); this.renderNav();
    if (wasOpen) { const b = $(`#menuNav [data-v="${wasOpen}"]`); if (b) b.focus({ preventScroll: true }); }
  },
  renderView(v, el, o) {
    const f = { new: this.vNew, load: this.vLoad, skirmish: this.vSkirmish, guide: this.vGuide, help: this.vHelp, settings: this.vSettings, install: this.vInstall, about: this.vAbout, daily: this.vDaily, editor: this.vEditor }[v];
    if (f) f.call(this, el, o || {});
  },
  // after an update, show what changed since the version this device last saw
  whatsNew(since) {
    const list = WHATS_NEW.filter(w => verNum(w.v) > verNum(since)).slice(0, 3); if (!list.length || Game.modalOpen()) return;
    Game.modal(`<h2>What’s new in Bulwark ${esc(VERSION)}</h2>${list.map(w => `<h3>${w.v === VERSION ? 'This update' : 'Version ' + esc(w.v)}</h3><ul class="wn">${w.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}
      <div class="row"><button data-x="guide">Open the guide</button><button class="pri" data-x="ok">Got it</button></div>`, { ok: () => Game.closeModal(), guide: () => { Game.closeModal(); this.tabs.help = 'new'; this.open('help'); } });
  },
  checkWhatsNew() {
    let seen = null; try { seen = localStorage.getItem('bulwark_seen_version'); localStorage.setItem('bulwark_seen_version', VERSION); } catch (e) { return; }
    if (seen === VERSION) return;
    if (seen || hasSave() || +Life.get().battles) setTimeout(() => this.whatsNew(seen || '1.3'), 700);
  },
  bindSeg(el, fn) { $$('[data-k]', el).forEach(b => b.onclick = () => { SFX.play('click'); fn(b.dataset.k, b.dataset.v); }); },
  bindTabs(el, key, re) {
    $$('[data-tab-k]', el).forEach(b => b.onclick = () => { this.tabs[key] = b.dataset.tabV; SFX.play('click'); re(); });
    const on = $('.ptabs button.on', el), bar = on && on.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, on.offsetLeft - bar.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2);
  },

  // ===== New campaign =====
  vNew(el) {
    if (!this.nc) { const empty = [0, 1, 2].find(i => !readSlot(i)); this.nc = { name: 'Director', slot: empty === undefined ? 0 : empty, diff: 'normal', squad: 'heroes', tips: true, ironman: false, bmods: [] }; }
    const n = this.nc; const occ = readSlot(n.slot);
    el.innerHTML = `<div class="form">
      <label class="fld"><span>Commander callsign</span><input id="ncName" maxlength="20" value="${esc(n.name)}" autocomplete="off"></label>
      <div class="fld"><span>Save slot</span>${seg('slot', [0, 1, 2].map(i => { const d = readSlot(i); return [i, `Slot ${i + 1}<small>${d ? esc(d.commander || 'Director') + ' · day ' + (+d.day || 1) : 'Empty'}</small>`]; }), n.slot)}
        ${occ ? `<small class="warnT">Starting here replaces the campaign in slot ${n.slot + 1}.</small>` : ''}</div>
      <div class="fld"><span>Difficulty</span><div class="dcards">${Object.entries(DIFFS).map(([k, d]) => `<button type="button" class="dcard ${n.diff === k ? 'on' : ''}" data-k="diff" data-v="${k}" aria-pressed="${n.diff === k}"><b>${d.name}</b><span>${esc(d.desc)}</span><ul><li>Choir aim ${signed(d.aim)}</li><li>Choir health ${signed(d.hp)}</li><li>Chorus speed ×${d.chorus}</li><li>${d.credits} starting credits</li></ul></button>`).join('')}</div></div>
      <div class="fld"><span>Starting squad</span>${seg('squad', [['heroes', 'The first six<small>Named soldiers, each with a story and a personal operation</small>'], ['balanced', 'Balanced<small>One of each class and two recruits</small>'], ['recruits', 'Raw recruits<small>Six recruits and 60 extra credits</small>']], n.squad)}</div>
      <label class="tog"><input type="checkbox" id="ncTips" ${n.tips ? 'checked' : ''}><span>Field tips<small>Short pointers the first time something new happens</small></span></label>
      <label class="tog"><input type="checkbox" id="ncIron" ${n.ironman ? 'checked' : ''}><span>Ironman<small>Missions can’t be aborted and reloading the game can’t change a shot. If the war is lost, the campaign is gone.</small></span></label>
      <div class="fld"><span>Battle modifiers <small>Optional. They apply to every battle in this campaign.</small></span>${bmodButtons(n.bmods)}</div>
      <div class="row left"><button class="pri big" id="ncGo" type="button">Begin campaign</button></div></div>`;
    $('#ncName', el).oninput = e => { n.name = e.target.value; };
    $('#ncTips', el).onchange = e => { n.tips = e.target.checked; };
    $('#ncIron', el).onchange = e => { n.ironman = e.target.checked; };
    $$('[data-bm]', el).forEach(b => b.onclick = () => { SFX.play('click'); n.bmods = toggleBmod(n.bmods, b.dataset.bm); this.vNew(el); });
    this.bindSeg(el, (k, v) => { n[k] = k === 'slot' ? +v : v; this.vNew(el); });
    $('#ncGo', el).onclick = () => {
      const go = () => {
        Game.closeModal();
        clearBattleSave(n.slot);
        newCampaign(n.diff, { commander: (n.name || '').trim().slice(0, 20) || 'Director', slot: n.slot, squad: n.squad, tips: n.tips, ironman: n.ironman, bmods: n.bmods });
        this.nc = null; this.view = null; Game.intro();
      };
      if (readSlot(n.slot)) Game.confirm(`Replace the campaign in slot ${n.slot + 1}? It can't be recovered unless you exported it.`, go); else go();
    };
  },

  // ===== Load / save slots =====
  vLoad(el, o) {
    el.innerHTML = `<div class="slots3">${[0, 1, 2].map(i => {
      const d = readSlot(i); const bs = readBattleSave(i);
      if (!d) return `<div class="slotC empty"><div class="sh2"><b>Slot ${i + 1}</b><span>Empty</span></div><div class="row left"><button type="button" data-imp="${i}">Import a save</button>${o.modal ? '' : `<button type="button" data-newin="${i}">New campaign here</button>`}</div></div>`;
      const day = +d.day || 1; const held = Array.isArray(d.regions) ? d.regions.filter(r => !r.lost).length : 0; const st = d.stats || {};
      const cur = C && !Game.skirmish && curSlot === i && Game.cur !== 'menu';
      return `<div class="slotC ${cur ? 'cur' : ''}"><div class="sh2"><b>Slot ${i + 1} · ${esc(d.commander || 'Director')}</b><span>${esc((DIFFS[d.diff] || DIFFS.normal).name)}${d.ironman ? ' · Ironman' : ''}${cur ? ' · playing now' : ''}</span></div>
        <div class="sm">Month ${Math.floor((day - 1) / 30) + 1}, day ${((day - 1) % 30) + 1} · ${Array.isArray(d.roster) ? d.roster.length : 0} soldiers · ${held}/8 regions · ${+st.wins || 0} of ${+st.missions || 0} operations won</div>
        <div class="meter"><i style="width:${clamp(+d.chorus || 0, 0, 100)}%"></i></div>
        ${bs ? `<small class="warnT">Mid-mission: ${esc(bs.name || 'operation')}, round ${+bs.round || 1}. Loading resumes the battle.</small>` : ''}
        <small class="mut">Chorus ${clamp(+d.chorus || 0, 0, 100)}% · saved ${ago(+d.savedAt)}</small>
        <div class="row left">${cur ? '' : `<button type="button" class="pri" data-load="${i}">Load</button>`}<button type="button" data-exp="${i}">Export</button>${cur ? '' : `<button type="button" class="dangerBtn" data-del="${i}">Delete</button>`}</div></div>`;
    }).join('')}</div>
      <p class="mut">Saves live in this browser on this device. To move a campaign between your PC and your iPhone, export it here and import it on the other device.</p>${Backup.box()}`;
    const re = () => this.vLoad(el, o);
    Backup.bind(el, () => { if (!o.modal) { this.renderNav(); re(); this.foot(); } });
    $$('[data-load]', el).forEach(b => b.onclick = () => { const i = +b.dataset.load; if (loadGame(i)) { Game.closeModal(); _uid = 1000; this.view = null; const b2 = readBattleSave(i); if (b2) Game.resumeBattle(b2); else HQ.show('ops'); } });
    $$('[data-del]', el).forEach(b => b.onclick = () => { const i = +b.dataset.del; Game.confirm(`Delete the campaign in slot ${i + 1}? This can't be undone unless you exported it.`, () => { deleteSave(i); clearBattleSave(i); Game.closeModal(); if (!o.modal) { this.renderNav(); re(); } }); });
    $$('[data-newin]', el).forEach(b => b.onclick = () => { this.nc = null; this.vNewSlot = +b.dataset.newin; this.open('new'); this.nc.slot = this.vNewSlot; this.vNew($('#mpBody')); });
    $$('[data-exp]', el).forEach(b => b.onclick = () => this.exportSlot(+b.dataset.exp));
    $$('[data-imp]', el).forEach(b => b.onclick = () => this.importSlot(+b.dataset.imp, () => { if (!o.modal) { this.renderNav(); re(); } }));
  },
  async exportSlot(i) {
    const plain = exportCode(i); if (!plain) return;
    const d = readSlot(i) || {};
    const code = () => ($('#expTxt') ? $('#expTxt').value : plain);
    Game.modal(`<h2>Export slot ${i + 1}</h2><p class="mut">Scan the QR code with your other device, or copy the code or download the file and choose Import there.</p>
      <div class="qrBox"><canvas id="expQR" aria-label="QR code of this save"></canvas><p id="qrMsg" class="mut">Making a QR code…</p></div>
      <details class="codeBox"><summary>Show the save code</summary><textarea id="expTxt" readonly rows="5" aria-label="Save code">${esc(plain)}</textarea></details>
      <p id="expMsg" class="mut"></p>
      <div class="row"><button data-x="dl">Download file</button><button data-x="copy" class="pri">Copy code</button><button data-x="close">Done</button></div>`, {
      close: () => Game.closeModal(),
      copy: () => {
        const ta = $('#expTxt'); const ok = () => { $('#expMsg').textContent = 'Copied. Paste it into Import on the other device.'; };
        try { navigator.clipboard.writeText(code()).then(ok).catch(() => { $('.codeBox').open = true; ta.select(); $('#expMsg').textContent = 'Select the code and copy it.'; }); }
        catch (e) { $('.codeBox').open = true; ta.select(); $('#expMsg').textContent = 'Select the code and copy it.'; }
      },
      dl: () => {
        try {
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code()], { type: 'text/plain' }));
          a.download = `bulwark-slot${i + 1}-day${+d.day || 1}.txt`; document.body.appendChild(a); a.click(); a.remove();
          $('#expMsg').textContent = 'If nothing downloaded, copy the code instead.';
        } catch (e) { $('#expMsg').textContent = 'Downloads are blocked here. Copy the code instead.'; }
      },
    });
    // a compact code (compressed, without the long command log) fits in one QR code
    let short = plain;
    try { const c2 = await SaveCode.pack(JSON.stringify({ ...d, log: (d.log || []).slice(0, 8) })); if (c2) short = c2; } catch (e) { /* keep the plain code */ }
    const ta = $('#expTxt'), cv = $('#expQR'); if (!ta || !cv) return;
    ta.value = short;
    const web = /^https?:$/.test(location.protocol) && window.self === window.top;
    const payload = web ? `${location.origin}${location.pathname}#import=${short}` : short;
    const q = QR.make(payload, payload.length < 1100 ? 'M' : 'L');
    if (q) {
      QR.draw(cv, q, 440);
      $('#qrMsg').textContent = web ? 'On the other device, scan this with the camera and open the link. If you play the installed app, long-press the link instead, copy it, and paste it into Load game → Import inside the app.' : 'Scan this to copy the code, then paste it into Import on the other device.';
    } else { cv.remove(); $('#qrMsg').textContent = 'This campaign is too big for one QR code. Copy the code or download the file instead.'; }
  },
  importSlot(i, done) {
    Game.modal(`<h2>Import into slot ${i + 1}</h2><p class="mut">Paste a save code or an import link, or choose a save file exported from another device.</p>
      <textarea id="impTxt" rows="6" placeholder="BULWARK2:… or a link" aria-label="Save code"></textarea>
      <label class="fileBtn"><input type="file" id="impFile" accept=".txt,.json,text/plain,application/json"><span>Choose a save file</span></label>
      <p id="impMsg" class="warnT"></p>
      <div class="row"><button data-x="close">Cancel</button><button class="pri" data-x="go">Import</button></div>`, {
      close: () => Game.closeModal(),
      go: async () => {
        try { const json = await SaveCode.unpack($('#impTxt').value); importCode(json, i); Game.closeModal(); Game.toast(`Imported into slot ${i + 1}`); if (done) done(); }
        catch (e) { $('#impMsg').textContent = 'That isn’t a Bulwark save code.'; }
      },
    });
    $('#impFile').onchange = e => { const f = e.target.files && e.target.files[0]; if (!f) return; f.text().then(t => { $('#impTxt').value = t.trim(); }).catch(() => { $('#impMsg').textContent = 'Couldn’t read that file.'; }); };
  },
  // opening a link made by Export (…#import=BULWARK2:…) offers to import that campaign here
  async checkHashImport() {
    const h = location.hash || '';
    if (h.indexOf('report=') >= 0) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
      try { await Report.open(decodeURIComponent(h.slice(h.indexOf('report=') + 7))); } catch (e) { Game.toast('That report is damaged'); }
      return;
    }
    if (h.indexOf('turn=') >= 0) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
      try { Remote.offer(await Remote.unpack(decodeURIComponent(h.slice(h.indexOf('turn=') + 5)))); } catch (e) { Game.toast('That turn link is damaged'); }
      return;
    }
    if (h.indexOf('map=') >= 0) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
      try { const sc = await Scenarios.unpack(decodeURIComponent(h.slice(h.indexOf('map=') + 4))); Scenarios.save(sc); Game.toast(`“${sc.name}” added to the Map editor`); this.open('editor'); } catch (e) { Game.toast('That map link is damaged'); }
      return;
    }
    const k = h.indexOf('import='); if (k < 0) return;
    const raw = decodeURIComponent(h.slice(k + 7));
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    let json, d;
    try { json = await SaveCode.unpack(raw); d = JSON.parse(json); if (!Array.isArray(d.roster)) throw new Error('bad'); }
    catch (e) { Game.toast('That import link is damaged'); return; }
    Game.modal(`<h2>Import a campaign</h2><p>${esc(d.commander || 'Director')} · day ${+d.day || 1} · ${esc((DIFFS[d.diff] || DIFFS.normal).name)}. Choose a save slot for it.</p>
      <div class="col">${[0, 1, 2].map(i => { const sl = readSlot(i); return `<button data-x="s${i}">Slot ${i + 1} · ${sl ? 'replace ' + esc(sl.commander || 'Director') + ', day ' + (+sl.day || 1) : 'empty'}</button>`; }).join('')}<button data-x="close">Cancel</button></div>`,
      Object.assign({ close: () => Game.closeModal() }, Object.fromEntries([0, 1, 2].map(i => ['s' + i, () => { try { importCode(json, i); Game.closeModal(); Game.toast(`Imported into slot ${i + 1}`); this.renderNav(); } catch (e) { Game.toast('That isn’t a Bulwark save'); } }]))));
  },

  // ===== Skirmish =====
  vSkirmish(el) {
    const k = this.sk; const fin = k.type === 'final', def = k.type === 'defense';
    const types = ['purge', 'recover', 'sabotage', 'rescue', 'escort', 'hunt', 'uplink', 'holdout', 'intercept', 'defense', 'final'];
    k.bmods = k.bmods || [];
    el.innerHTML = `<div class="form">
      <div class="fld"><span>Operation</span><div class="dcards five">${types.map(t => `<button type="button" class="dcard ${k.type === t ? 'on' : ''}" data-k="type" data-v="${t}" aria-pressed="${k.type === t}"><b>${MISSION_TYPES[t].name}</b><span>${esc(MISSION_TYPES[t].obj)}</span></button>`).join('')}</div></div>
      <div class="fld"><span>Terrain</span>${def ? '<p class="mut">The defense always takes place inside Ironroot.</p>' : fin ? '<p class="mut">The Spire assault always takes place on the Spire grounds.</p>' : seg('biome', Object.entries(BIOME_NAMES).filter(([b]) => b !== 'spire'), k.biome)}</div>
      <div class="fld"><span>Map size</span>${fin ? '<p class="mut">48 × 48</p>' : seg('size', [[36, 'Standard<small>36 × 36</small>'], [44, 'Large<small>44 × 44</small>'], [52, 'Huge<small>52 × 52</small>']], k.size)}</div>
      <div class="fld"><span>Threat</span>${seg('fl', [[2, 'Early war<small>Thralls, drones, Lurkers</small>'], [5, 'Mid war<small>Wardens, Wraiths, Cantors</small>'], [8, 'Late war<small>Colossi, Matrons, Sirens</small>']], k.fl)}</div>
      <div class="fld"><span>Time</span>${seg('night', [['day', 'Day'], ['night', 'Night<small>Everyone sees 5 tiles less</small>']], k.night || 'day')}</div>
      <div class="fld"><span>Difficulty</span>${seg('diff', Object.entries(DIFFS).map(([d, v]) => [d, v.name]), k.diff)}</div>
      <div class="fld"><span>Squad size</span>${seg('squad', [[4, '4'], [5, '5'], [6, '6']], k.squad)}</div>
      <div class="fld"><span>The Choir is played by</span>${seg('pvp', [['ai', 'The computer'], ['pvp', 'A second player<small>Pass and play on this device</small>'], ['remote', 'A friend, by code<small>Send each turn as a link or QR code</small>']], k.pvp || 'ai')}</div>
      <div class="fld"><span>Battle modifiers <small>Optional</small></span>${bmodButtons(k.bmods)}</div>
      <p class="mut">Your squad's rank and gear match the threat: privates with ballistics early, captains with arc weapons late. Games against a second player are Purge or Herald Hunt.</p>
      ${Remote.box()}
      <div class="row left"><button type="button" id="skRand">Randomize</button><button type="button" class="pri big" id="skGo">Deploy</button></div></div>`;
    this.bindSeg(el, (key, v) => { k[key] = ['size', 'fl', 'squad'].includes(key) ? +v : v; this.vSkirmish(el); });
    $('#skRand', el).onclick = () => { k.type = pick(types.slice(0, 5)); k.night = rnd() < 0.3 ? 'night' : 'day'; k.biome = pick(Object.keys(BIOME_NAMES).filter(b => b !== 'spire')); k.size = pick([36, 44, 52]); k.fl = pick([2, 5, 8]); SFX.play('click'); this.vSkirmish(el); };
    $$('[data-bm]', el).forEach(b => b.onclick = () => { SFX.play('click'); k.bmods = toggleBmod(k.bmods, b.dataset.bm); this.vSkirmish(el); });
    Remote.bind(el, () => this.vSkirmish(el));
    $('#skGo', el).onclick = () => { this.view = null; const pvp = k.pvp === 'pvp' ? true : k.pvp === 'remote' ? 'remote' : false; const ty = pvp && !['purge', 'hunt'].includes(k.type) ? 'purge' : k.type; Game.startSkirmish(ty, ty === 'final' ? 'spire' : ty === 'defense' ? 'base' : k.biome, k.fl, k.diff, ty === 'final' ? 48 : ty === 'defense' ? 40 : k.size, k.squad, k.night === 'night' && ty !== 'final', k.bmods, pvp); };
  },

  // ===== Map editor: saved scenarios =====
  vEditor(el) {
    const list = Scenarios.all();
    el.innerHTML = `<p class="mut">Draw a battlefield from above, place Choir groups and an objective, then play it or share it by QR code.</p>
      <div class="row left"><button class="pri" id="mapNew" type="button">New scenario</button><button id="mapImp" type="button">Import a code</button></div>
      <div class="maplist">${list.length ? list.map(sc => `<div class="mapC"><div><b>${esc(sc.name)}</b><span>${MISSION_TYPES[sc.type].name} · ${BIOME_NAMES[sc.biome]} · ${sc.size} × ${sc.size} · ${sc.pods.length} Choir group${sc.pods.length === 1 ? '' : 's'}</span></div><div class="row left"><button type="button" class="pri" data-mp="${sc.id}">Play</button><button type="button" data-me="${sc.id}">Edit</button><button type="button" data-ms="${sc.id}">Share</button><button type="button" class="dangerBtn" data-md="${sc.id}">Delete</button></div></div>`).join('') : '<p class="mut">No scenarios yet. Start one, or import a code from a friend.</p>'}</div>`;
    const get = id => Scenarios.all().find(s => s.id === id);
    $('#mapNew', el).onclick = () => { this.view = null; Editor.open(blankScenario()); };
    $('#mapImp', el).onclick = () => Game.modal(`<h2>Import a scenario</h2><p class="mut">Paste a map code or link made with Share.</p><textarea id="mapImpTxt" rows="5" placeholder="BWMAP1:… or a link" aria-label="Map code"></textarea><p id="mapImpMsg" class="warnT"></p><div class="row"><button data-x="no">Cancel</button><button class="pri" data-x="go">Import</button></div>`, {
      no: () => Game.closeModal(),
      go: async () => { try { const sc = await Scenarios.unpack($('#mapImpTxt').value); Scenarios.save(sc); Game.closeModal(); Game.toast(`Imported “${sc.name}”`); this.vEditor(el); } catch (e) { $('#mapImpMsg').textContent = 'That isn’t a Bulwark map code.'; } },
    });
    $$('[data-mp]', el).forEach(b => b.onclick = () => { const sc = get(b.dataset.mp); if (sc) { this.view = null; Game.startCustom(sc); } });
    $$('[data-me]', el).forEach(b => b.onclick = () => { const sc = get(b.dataset.me); if (sc) { this.view = null; Editor.open(sc); } });
    $$('[data-ms]', el).forEach(b => b.onclick = () => { const sc = get(b.dataset.ms); if (sc) Scenarios.share(sc); });
    $$('[data-md]', el).forEach(b => b.onclick = () => Game.confirm('Delete this scenario?', () => { Scenarios.remove(b.dataset.md); Game.closeModal(); this.vEditor(el); }));
  },

  // ===== Daily challenge =====
  vDaily(el) {
    const day = Game.today(); const d = Game.dailyConfig(day); const T = MISSION_TYPES[d.type]; const rec = Daily.get(day); const all = Daily.all();
    const hist = Object.entries(all).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
    const best = Object.values(all).reduce((mx, e) => Math.max(mx, e.best || 0), 0);
    el.innerHTML = `<div class="daily">
      <div class="dHead"><span class="tag t-${d.type}">${T.name}</span>${d.night ? ' <span class="tag t-night">Night</span>' : ''}<h3>${esc(d.name)}</h3>
        <p class="mut">${esc(day)} · ${BIOME_NAMES[d.biome]} · ${d.size} × ${d.size} · ${warLabel(d.f)}</p></div>
      <div class="mo"><span>Objective</span>${esc(d.herald ? 'Kill ' + d.herald : T.obj)}</div>
      <div class="mo"><span>Modifiers</span>${d.bmods.map(k => `<b>${esc(BMODS[k].name)}</b> · ${esc(BMODS[k].desc)}`).join('<br>')}</div>
      <h3>Today's squad</h3><div class="dsquad">${d.squad.map(s => `<div>${soldierPic(s, { s: 44 })}<span><b>${esc(s.nick || s.name.split(' ')[0])}</b><small>${RANKS[s.rank]} · ${CLASSES[s.cls].name}</small></span></div>`).join('')}</div>
      <div class="row left"><button type="button" class="pri big" id="dGo">${rec ? 'Try again' : 'Deploy'}</button></div>
      <h3>Scores on this device</h3>
      <div class="stats wide">${[['Best today', rec ? rec.best.toLocaleString() : '—'], ['Attempts today', rec ? rec.tries : 0], ['All-time best', best ? best.toLocaleString() : '—']].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      ${hist.length ? `<ul class="dhist">${hist.map(([k2, e]) => `<li class="${k2 === day ? 'today' : ''}"><span>${esc(k2)}</span><b>${(e.best || 0).toLocaleString()}</b><em class="${e.won ? 'good' : 'mut'}">${e.won ? 'Won' : 'Not won yet'} · ${e.tries} attempt${e.tries === 1 ? '' : 's'}</em></li>`).join('')}</ul>` : '<p class="mut">No scores yet. Your first finished attempt sets today’s best.</p>'}
      <p class="mut">Everyone on Bulwark ${VERSION} gets this same map, squad and modifiers today, and a new operation arrives at midnight. Winning is worth 1,000 points; kills, survivors and speed add the rest. Scores stay on this device.</p>
    </div>`;
    $('#dGo', el).onclick = () => { this.view = null; Game.startDaily(); };
  },

  // ===== Field guide =====
  vGuide(el) {
    const tab = this.tabs.guide; let body = '';
    if (tab === 'choir') {
      const list = Object.entries(ENEMIES).filter(([, d]) => !d.structure).sort((a, b) => FIELD_TIER[a[0]] - FIELD_TIER[b[0]]);
      const known = list.filter(([k]) => codexHas(k)).length;
      body = `<p class="mut">${known} of ${list.length} Choir types encountered. New types show up as the war goes on.</p><div class="ggrid">${list.map(([k, d]) => {
        const kn = codexHas(k);
        return `<article class="gcard ${kn ? '' : 'unk'}" style="--ec:${d.color}"><canvas class="gp" data-kind="${k}" data-known="${kn ? 1 : 0}" width="120" height="100" aria-hidden="true"></canvas><div>
          <b>${kn ? esc(d.name) : 'Unknown signal'}</b><span class="gt">${warLabel(FIELD_TIER[k])}${kn ? ` · ${d.hp} HP${d.armor ? ' · ' + d.armor + ' armor' : ''}${d.def ? ' · ' + d.def + ' defense' : ''} · move ${d.mob}${d.flying ? ' · flies' : ''}` : ''}</span>
          ${kn ? `<p>${esc(d.desc)}</p>${d.weapon ? `<small>${esc(d.weapon.name)} · ${d.weapon.dmg[0]}–${d.weapon.dmg[1]} damage${d.weapon.melee ? ' · melee' : ''}</small>` : '<small>No weapon. It is the weapon.</small>'}` : '<p>Not yet encountered. Survive one contact to learn what it does.</p>'}</div></article>`;
      }).join('')}</div>`;
    } else if (tab === 'classes') {
      body = `<div class="ggrid wide">${['recruit', ...CLASS_KEYS].map(k => {
        const c = CLASSES[k]; const w = makeWeapon(c.weapon, 0);
        return `<article class="gcard" style="--ec:${c.color}"><canvas class="gp" data-cls="${k}" width="120" height="100" aria-hidden="true"></canvas><div>
          <b>${c.name}</b><span class="gt">${weaponIcon(c.weapon, 0, { cls: 'mini', badge: false })}${esc(w.name)} · ${w.dmg[0]}–${w.dmg[1]} damage · ${w.ammo} ammo</span><p>${esc(c.desc)}</p>
          ${c.base ? `<p class="gb"><em>${esc(PERKS[c.base].name)}.</em> ${esc(PERKS[c.base].desc)}</p><ol class="tree">${c.tree.map((pair, i) => `<li><span>${RANK_SHORT[i + 2]}</span>${pair.map(p => `<b data-tip="${esc(PERKS[p].desc)}">${perkIcon(p, c.color, { cls: 'mini' })}${esc(PERKS[p].name)}</b>`).join(' or ')}</li>`).join('')}</ol>` : '<p class="mut">Chooses a class at the first promotion.</p>'}</div></article>`;
      }).join('')}</div>`;
    } else {
      body = [['grenade', 'Grenades'], ['medkit', 'Medical'], ['gear', 'Gear']].map(([kind, label]) => `<h3>${label}</h3><div class="glist">${Object.entries(ITEMS).filter(([, it]) => it.kind === kind).map(([iid, it]) => `<div class="gi2">${itemIcon(iid, { s: 40 })}<div><b>${esc(it.name)}</b><span>${it.free ? 'Standard issue' : 'Unlocked by ' + esc((TECHS.find(t => t.id === it.tech) || {}).name || 'research')}</span><p>${esc(it.desc)}</p></div></div>`).join('')}</div>`).join('');
    }
    el.innerHTML = tabsHTML('guide', [['choir', 'The Choir'], ['classes', 'Bulwark classes'], ['gear', 'Gear']], tab) + `<div class="tabBody">${body}</div>`;
    this.bindTabs(el, 'guide', () => this.vGuide(el));
    this.animPortraits(el);
  },
  animPortraits(el) {
    cancelAnimationFrame(this.raf);
    const cvs = $$('canvas.gp', el); if (!cvs.length) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    cvs.forEach(cv => { cv.width = 120 * d; cv.height = 100 * d; });
    const fake = new Map();
    const loop = now => {
      if (!document.body.contains(cvs[0])) return;
      R.t = now / 1000;
      for (const cv of cvs) {
        const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, 120, 100);
        const kind = cv.dataset.kind, cls = cv.dataset.cls;
        let u = fake.get(cv);
        if (!u) {
          u = kind ? { id: ri(1, 999), kind, st: {}, alive: true, face: 1 }
            : { id: ri(1, 999), kind: 'soldier', cls, rank: 1, armorTier: 0, skin: pick(SKINS), weapon: makeWeapon(CLASSES[cls].weapon, 0), st: {}, alive: true, face: 1 };
          fake.set(cv, u);
        }
        const big = kind === 'colossus' || kind === 'matron';
        c.save(); c.translate(60, 92);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0, big ? 28 : 16, big ? 9 : 6, 0, 0, TAU); c.fill();
        const sc = kind === 'colossus' ? 1 : kind === 'matron' ? 1.3 : kind === 'shardling' ? 2.1 : 1.5; c.scale(sc, sc);
        try { R.drawBody(c, u, 1); } catch (e) { /* portrait only */ }
        c.restore();
        if (cv.dataset.known === '0') { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#0c1417'; c.fillRect(0, 0, 120, 100); c.restore(); }
      }
      if (!Settings.reduceMotion) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },

  // ===== How to play =====
  vHelp(el) {
    const tab = this.tabs.help;
    const T = {
      basics: `<p>You are the commander of <b>Bulwark</b>, the last coalition squad. The war has two halves: <b>battles</b>, where you move soldiers turn by turn on an isometric map, and <b>Ironroot Command</b>, where you research, build, recruit and choose where to fight next.</p>
        <h3>A turn</h3><p>Each soldier gets two actions. Moving inside the <b class="blue">blue</b> area costs one action and dashing into the <b class="yel">yellow</b> area costs both. Firing, overwatch, hunkering and most grenades end that soldier's turn. When everyone has acted, the Choir moves.</p>
        <h3>Resolve and Duets</h3><p>Kills earn <b>Resolve</b>. Spend it on Dead Aim (2), Adrenaline (3), Rally (4) or a <b>Duet</b> (4). In a Duet, the selected soldier opens and a partner within 6 tiles finishes with a shot that cannot miss. It costs no actions. What happens depends on both classes: a Marksman who opens guarantees a critical hit, a Signaller stuns, an Engineer strips armor, a Demolitions finisher blows up everything around the target. Each soldier can join one Duet per battle, and soldiers who are close friends pay 3.</p><h3>Winning and losing</h3><p>Complete operations to earn credits, alloy, echo cores and intel, and bring back Choir specimens to study. If the <b>Chorus</b> meter reaches 100%, or four regions fall, the war is lost. Research Signal Decryption to find the Spire, then destroy its Heart.</p>`,
      combat: `<h3>Cover</h3><p>Hover or tap a tile to see its cover shields: a tall blue shield is full cover (−40 to hit), a short one is half cover (−20). Cover only counts against shots from the side it faces. Low walls, fences and windows can be vaulted.</p>
        <h3>Flanking</h3><p>A target with no cover between you and it is flanked or in the open: +40% critical chance. Move around the side of enemies in cover.</p>
        <h3>The shot</h3><p>Hit chance is the shooter's aim plus range, abilities and status, minus the target's cover and defense. The targeting panel lists every modifier. Misses can chip away at the cover a target is hiding behind.</p>
        <h3>Reactions</h3><p><b>Overwatch</b> fires at the first enemy that moves in sight (−15 aim). <b>Hunker down</b> doubles down on cover and blocks critical hits. <b>Suppress</b> pins one enemy with −30 aim.</p>
        <h3>Explosives</h3><p>Grenades destroy most cover and strip armor. Fuel drums and vehicles explode when destroyed, and so do Bursters.</p>
        <h3>Status effects</h3><ul class="glossary"><li><b>Shaken</b> −15 aim</li><li><b>Snared</b> can't move next turn</li><li><b>Poisoned</b> −10 aim, 1 damage a turn</li><li><b>Burning</b> 2 damage a turn</li><li><b>Stunned</b> loses its turn</li><li><b>Dazed</b> −20 aim</li><li><b>Marked</b> squad gets +15 aim</li><li><b>Ruptured</b> takes +2 from every hit</li></ul>`,
      choir: `<p>The Choir waits in groups that patrol the map. When you spot one, it scrambles for cover. On large maps, groups you haven't found start hunting your squad after a few turns.</p>
        <h3>Resonance</h3><p>After first contact the Choir's resonance builds every turn. When it peaks, a drop site is marked and reinforcements arrive on the next Choir turn. A standing resonance relay makes it build faster.</p>
        <h3>Telegraphed attacks</h3><p>Shrike mortars and primed Bursters both mark the ground where they will hit. They land at the start of the next Choir turn, so step out of the coloured zone or kill the Burster first.</p>
        <h3>Elites and Heralds</h3><p>Some Choir are <b>elites</b> with a gold ring and one trait: Armored, Swift, Deadeye, Warded (no crits), Shielded, Regenerating, Leeching or Volatile (explodes when it dies). <b>Heralds</b> are bosses with a health bar at the top of the screen. They call their guard when hurt, blast groups of soldiers, and make nearby Choir aim better.</p>
        <p>Every type you meet is recorded in the Field guide, with its stats and tricks.</p>`,
      campaign: `<h3>Operations</h3><p>Scan for activity to move time forward. Operations appear in regions and expire if ignored, which raises unrest there. When several appear at once you can answer only one. A region at 5 unrest falls.</p>
        <h3>Research and engineering</h3><p>Dissecting a specimen uses one corpse and unlocks gear. Programs such as Coil Weapons upgrade the whole squad at once. Each gear item you build can be worn by one soldier.</p>
        <h3>Soldiers</h3><p>Soldiers earn XP from kills and finished operations. Recruits pick a class at their first promotion, then choose one of two abilities at every rank after that. Wounded soldiers sit out until they heal, and the dead stay dead.</p>
        <h3>Facilities and intel</h3><p>Labs speed research, uplinks grow the squad to six, an infirmary halves recovery time. Spend intel to jam the Chorus or locate supply caches.</p>
        <h3>The story</h3><p>Five story operations arrive over the war and never expire. Win one and you choose how it ends, for example keeping a rescued mapmaker at Ironroot or letting him join the squad. The Archive records your choices.</p>
        <h3>The Choir's moves</h3><p>Each month the Choir plans two moves, which you can counter with intel, and a <b>Herald</b> comes down somewhere. Hunt it within 10 days or the region rallies to it. The Choir also finds Ironroot itself from time to time: defend the reactor.</p>
        <h3>What next</h3><p>The top of Operations lists what needs your attention, each with a button that takes you there.</p>
        <h3>Your saves</h3><p>Saves live on the device you play on. Export a campaign by code or QR to move it to another device, and download a backup file now and then from Load game.</p>`,
      new: WHATS_NEW.map(w => `<h3>Version ${esc(w.v)}${w.v === VERSION ? ' (this one)' : ''}</h3><ul class="wn">${w.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join(''),
      soldiers: `<h3>Classes</h3><ul class="glossary"><li><b>Breacher</b> shotgun and blade, fast and brutal up close</li><li><b>Marksman</b> long rifle, shoots whatever the squad can see</li><li><b>Engineer</b> barricades, medkits and a sentry turret</li><li><b>Demolitions</b> cannon, suppression and extra grenades</li><li><b>Signaller</b> flies a scout drone that spots for the squad, jams the Choir and can call an uplink strike</li></ul>
        <p>Recruits choose a class at their first promotion, then pick one of two abilities at every rank.</p>
        <h3>Sidearms and blades</h3><p>Every soldier carries a <b>pistol</b>: weaker than the main weapon, but it uses no ammo and does not end the turn. <b>Breachers</b> also carry a <b>blade</b> for an enemy right next to them: it ignores cover.</p>
        <h3>Bonds</h3><p>Soldiers who come home from the same operations grow close: 3 together makes them <b>Comrades</b>, then <b>Battle buddies</b> at 6 and <b>Inseparable</b> at 10. Within 4 tiles of each other they get +5, +10 or +15 aim. If one falls, the other gets <b>Vengeance</b> (+15 aim) for the rest of the battle.</p>
        <h3>Traits</h3><p>Soldiers earn up to three traits from what happens to them: Steady, Jumpy, Eagle-eyed, Brawler, Caretaker, Night owl, Grudge and Thick-skinned. The Barracks shows each one and how it was earned.</p>
        <h3>Kit and looks</h3><p>Each soldier carries two utility items and up to three weapon attachments (optic, magazine, stock). Build both in Engineering and fit them in the Barracks. <b>Appearance</b> and <b>Bio</b> are there too, and the soldier's portrait follows them onto the memorial.</p>`,
      field: `<h3>High ground</h3><p>Raised ground gives +15 aim when shooting down and +3 sight. Shooting uphill is −10. Climb up on the striped stairs; a ledge also shelters anyone standing below it.</p>
        <h3>Cover and terrain</h3><p>Walls, containers, cars, trees and rocks are full cover. Low walls, sandbags, crates and fences are half cover. <b>Thin walls</b> block sight like a wall but break after a hit or two. Many maps include hand-made pieces: checkpoints, barns with haylofts, two-storey townhouses, ruined chapels, depots, overpasses and bunkers.</p>
        <h3>Night and weather</h3><p>At night everyone sees 5 tiles less and your soldiers carry lights. <b>Rain</b> cuts sight by 2 and <b>fog</b> by 3. A <b>sandstorm</b> cuts it by 4 and gives −10 aim to shots past 8 tiles. The current weather shows under the round number.</p>
        <h3>Battle events</h3><p>In about half of battles, something happens between rounds 3 and 8: the weather turns, a Choir <b>drop ship</b> lands reinforcements, the coalition drops a <b>supply crate</b> (step next to it for a grenade and a medkit), the <b>power fails</b> (anyone indoors sees 4 tiles less), or <b>civilians</b> break cover and run for your lines (each one that reaches safety is worth intel).</p>`,
      modes: `<h3>Basic training</h3><p>A short guided battle for new players.</p>
        <h3>Quick skirmish</h3><p>One battle on your terms: operation, terrain, size, threat, day or night, squad size and optional <b>battle modifiers</b> such as Short supply, Hardened or Elite Choir.</p>
        <h3>Daily challenge</h3><p>One operation a day, the same map, squad and modifiers for everyone on the same version. Scores stay on your device.</p>
        <h3>Against a friend</h3><p><b>Pass and play</b>: hand one device between two players; a screen hides the board between turns. <b>Play by code</b>: after your turn, send the link or code it makes; your friend opens it, plays the Choir and sends one back. Both need the same version.</p>
        <h3>Map editor</h3><p>Draw a battlefield from above, place Choir groups, an objective and an evac zone, then play it or share it by QR code. The orange corner is where the squad starts.</p>
        <h3>The Gauntlet</h3><p>A separate mode from the title screen. One squad fights seven battles. Half of each wound heals between stops, and the dead do not return. After each win you draft one upgrade for the whole squad and choose the next stop. You can leave at any time and continue later.</p>
        <h3>Commander level and salvage</h3><p>Every battle except training, pass-and-play and custom maps earns experience and moves your standing goals along. Tap your level on the title screen or at headquarters to see them. After a won campaign operation you also choose one piece of salvage.</p>
        <h3>The long war</h3><p>The story runs through three acts. Story and personal operations never expire. A personal operation needs the soldier who asked for it in the squad. The Spire can only be attacked after Signal Decryption is researched and the last story operation, Threshold, is over, won or lost.</p>
        <h3>Uplink, Signal Fire and Intercept</h3><p>Uplink: end your turn beside a terminal and still be there when your next turn starts. Signal Fire: keep a soldier inside the ring with no Choir in it for five rounds. Intercept: Carriers do not fight, they walk to their way out from round 2. Stop two of the three.</p>
        <h3>Late arrivals</h3><p>Templar: 3 less damage from the front, shown by the gold arc on the ground. Refrain: copies flicker and fall when the solid one dies. Gravetender: raises fallen Choir as Thralls every other turn. Undertow: marks the ground, dives, and comes up there at the start of the next Choir turn.</p>
        <h3>Sworn enemies</h3><p>If a Choir unit kills a soldier and lives, it may return in later operations with a name and more health. The operation card shows when one is waiting.</p>
        <h3>Ironman</h3><p>A campaign option: missions can't be aborted, reloading can't change a shot, and if the war is lost the campaign is gone.</p>`,
      controls: `<h3>Mouse and keyboard</h3><ul class="keys"><li><kbd>Click</kbd> select, move, target</li><li><kbd>1</kbd>–<kbd>0</kbd> abilities</li><li><kbd>Tab</kbd> next soldier or target</li><li><kbd>Enter</kbd> confirm a shot</li><li><kbd>Esc</kbd> or right-click: cancel</li><li><kbd>B</kbd> Duet</li><li><kbd>E</kbd> end turn</li><li><kbd>W A S D</kbd> or drag: pan</li><li><kbd>Wheel</kbd> or <kbd>+ −</kbd>: zoom</li><li><kbd>C</kbd> centre on soldier</li><li><kbd>H</kbd> help</li></ul>
        <h3>Touch</h3><ul class="keys"><li>Tap a soldier or tile to select or preview</li><li>Tap the same tile again to move or throw</li><li>Drag with one finger to pan</li><li>Pinch to zoom</li><li>Tap an enemy chip to aim at it</li><li>Map button, then tap the minimap to jump</li></ul>`,
    };
    el.innerHTML = tabsHTML('help', [['basics', 'Basics'], ['combat', 'Combat'], ['field', 'Battlefield'], ['soldiers', 'Soldiers'], ['choir', 'The Choir'], ['campaign', 'Campaign'], ['modes', 'Modes'], ['controls', 'Controls'], ['new', 'What’s new']], tab) + `<div class="tabBody help">${T[tab]}</div>`;
    this.bindTabs(el, 'help', () => this.vHelp(el));
  },

  // ===== Settings =====
  vSettings(el) {
    const t = this.tabs.settings; const S = Settings;
    const tog = (k, label, sub) => `<label class="tog"><input type="checkbox" data-set="${k}" ${S[k] ? 'checked' : ''}><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    let body = '';
    if (t === 'game') body = `<div class="fld"><span>Animation speed</span>${seg('speed', [[1, 'Normal'], [1.6, 'Fast'], [2.5, 'Very fast']], S.speed)}</div>
      <div class="fld"><span>Choir turn speed</span>${seg('eSpeed', [[1, 'Same'], [1.6, 'Faster'], [2.5, 'Much faster']], S.eSpeed || 1)}</div>
      ${tog('autoEnd', 'Auto end turn', 'When no soldier has an action left')}
      ${tog('confirmTouch', 'Tap twice to confirm', 'On touch screens, moves, grenades and turn-ending actions need a second tap')}
      ${tog('followCam', 'Camera follows the Choir', 'Pan to each enemy as it acts')}
      ${tog('adapt', 'Adaptive challenge', 'In the campaign, the Choir gets a little easier after a run of losses and a little harder after a run of clean wins. Never in Ironman')}
      ${tog('showLog', 'Combat log', 'Recent events in the corner of the battlefield')}`;
    else if (t === 'audio') body = `${tog('sound', 'Sound')}${tog('barks', 'Squad radio captions', 'Short lines over your soldiers\' heads')}${tog('voice', 'Spoken callouts', 'Also read them aloud with your device\'s built-in voices')}<div class="fld"><span>Battlefield ambience</span><div class="rangeRow"><input type="range" id="sAmb" min="0" max="1" step="0.05" value="${S.ambience ?? 0.5}" aria-label="Ambience volume"></div></div><div class="fld"><span>Music</span><div class="rangeRow"><input type="range" id="sMusic" min="0" max="1" step="0.05" value="${S.music}" aria-label="Music volume"></div></div><div class="fld"><span>Effects volume</span><div class="rangeRow"><input type="range" id="sVol" min="0" max="1" step="0.05" value="${S.vol}" aria-label="Volume"><button type="button" id="sTest">Test</button></div></div>`;
    else if (t === 'display') body = `<div class="fld"><span>Look</span>${seg('look', [['3d', '3D<small>Cel-shaded, with a camera you can turn</small>'], ['classic', 'Classic<small>Smooth drawn style</small>'], ['pixel', 'Pixel<small>Detailed isometric pixel art</small>']], S.look || '3d')}</div>
      ${(S.look || '3d') === '3d' ? `<div class="fld"><span>3D detail</span>${seg('gfx', [['auto', 'Automatic<small>Adjusts to keep it smooth</small>'], ['high', 'High'], ['low', 'Low<small>For older phones and laptops</small>']], S.gfx || 'auto')}</div>${tog('actionCam', 'Action camera', 'Over-the-shoulder view when your soldiers fire')}` : ''}
      <div class="fld"><span>Colour-blind mode</span>${seg('cb', [['off', 'Off'], ['deut', 'Red–green<small>Deuteranopia, protanopia</small>'], ['trit', 'Blue–yellow<small>Tritanopia</small>']], S.cb || 'off')}</div>
      <div class="fld"><span>Text size</span>${seg('textSize', [[1, 'Normal'], [1.15, 'Large'], [1.3, 'Larger']], S.textSize || 1)}</div>
      <div class="fld"><span>Minimap when a battle starts</span>${seg('mini', [['auto', 'Automatic<small>On for wide screens</small>'], ['on', 'Always'], ['off', 'Never']], S.mini)}</div>
      ${tog('cutins', 'Portrait cut-ins', 'A brief close-up when a soldier does something remarkable')}
      ${tog('shake', 'Screen shake', 'Explosions shake the camera')}
      ${tog('reduceMotion', 'Reduce motion', 'Calmer menus and no camera shake')}
      ${tog('battery', 'Battery saver', '30 frames a second, lower resolution, no weather or drifting particles. Good for older phones.')}
      <div class="fld"><span>Fullscreen</span><div><button type="button" id="sFull">Toggle fullscreen</button></div></div>`;
    else body = this.controlsList();
    if (t !== 'controls') body += '<div class="row left"><button type="button" id="sReport">Report a problem</button><button type="button" id="sReset" class="dangerBtn">Reset all settings</button></div>';
    el.innerHTML = tabsHTML('settings', [['game', 'Gameplay'], ['audio', 'Audio'], ['display', 'Display'], ['controls', 'Controls']], t) + `<div class="tabBody form">${body}</div>`;
    this.bindTabs(el, 'settings', () => this.vSettings(el));
    $$('[data-set]', el).forEach(i => i.onchange = () => { S[i.dataset.set] = i.checked; saveSettings(); applySettings(); });
    this.bindSeg(el, (k, v) => { S[k] = ['speed', 'eSpeed', 'textSize'].includes(k) ? +v : v; saveSettings(); applySettings(); if (k === 'look') { PX.settingChanged(); L3.settingChanged(); } this.vSettings(el); });
    const vol = $('#sVol', el); if (vol) vol.oninput = e => { SFX.setVol(+e.target.value); saveSettings(); };
    const am = $('#sAmb', el); if (am) am.oninput = e => { S.ambience = +e.target.value; saveSettings(); Ambience.level(); };
    const mu = $('#sMusic', el); if (mu) mu.oninput = e => { S.music = +e.target.value; saveSettings(); SFX.init(); Music.applyLevel(); };
    const test = $('#sTest', el); if (test) test.onclick = () => { SFX.init(); ['rifle', 'rifle', 'rifle', 'shotgun', 'boom'].forEach((n, i) => SFX.play(n, { delay: [0, 0.09, 0.18, 0.7, 1.5][i] })); };
    const fs = $('#sFull', el); if (fs) fs.onclick = () => Game.fullscreen();
    const rp = $('#sReport', el); if (rp) rp.onclick = () => Report.dialog();
    const rs = $('#sReset', el); if (rs) rs.onclick = () => { Object.assign(Settings, DEFAULT_SETTINGS); saveSettings(); applySettings(); SFX.setVol(Settings.vol); this.vSettings(el); Game.toast('Settings reset'); };
  },
  controlsList() {
    return `<h3>Mouse and keyboard</h3><ul class="keys"><li><kbd>1</kbd>–<kbd>0</kbd> abilities</li><li><kbd>Tab</kbd> next soldier or target</li><li><kbd>Enter</kbd> confirm</li><li><kbd>Esc</kbd> cancel or pause</li><li><kbd>E</kbd> end turn</li><li><kbd>W A S D</kbd> pan</li><li><kbd>+ −</kbd> zoom</li><li><kbd>Q</kbd> <kbd>R</kbd> turn the camera (3D)</li><li><kbd>U</kbd> undo the last move</li><li><kbd>O</kbd> overwatch all and end turn</li><li><kbd>Z</kbd> <kbd>X</kbd> <kbd>V</kbd> Resolve powers</li><li>Right-drag to orbit (3D)</li><li><kbd>C</kbd> centre camera</li><li><kbd>Space</kbd> fast-forward the Choir turn</li><li><kbd>H</kbd> help</li></ul>
      <h3>Touch</h3><ul class="keys"><li>Tap to select or preview</li><li>Tap again to confirm</li><li>Drag to pan, pinch to zoom</li><li>Map button for the minimap</li><li>Next and Find buttons pick the next soldier and find the selected one</li><li>Fast-forward button during the Choir turn</li></ul>
      <h3>Controller</h3><p class="mut">${typeof Pad !== 'undefined' && Pad.on ? 'A controller is connected.' : 'Plug in or pair a controller and press any button.'}</p><ul class="keys"><li><kbd>Stick</kbd> / <kbd>D-pad</kbd> move the cursor or menu focus</li><li><kbd>A</kbd> select, move, confirm</li><li><kbd>B</kbd> cancel or back</li><li><kbd>LT</kbd> <kbd>RT</kbd> pick an ability, <kbd>X</kbd> use it</li><li><kbd>LB</kbd> <kbd>RB</kbd> switch soldier or target</li><li><kbd>Y</kbd> end turn</li><li><kbd>Right stick</kbd> pan, <kbd>R3</kbd> zoom</li><li><kbd>View</kbd> minimap, <kbd>Menu</kbd> pause</li><li>In the HQ, <kbd>LB</kbd> <kbd>RB</kbd> switch tabs</li></ul>`;
  },

  // ===== Play offline =====
  vInstall(el) {
    const s = offlineState(); const framed = window.self !== window.top;
    let msg = {
      app: 'You are playing the installed app. It runs with no connection.',
      file: 'This is the single-file copy. It runs from disk with no connection.',
      ready: 'This page is stored on this device and opens with no connection.',
      online: framed ? 'The game is running inside another page and needs a connection. Open it in its own tab to play offline.' : 'This page is still storing itself. Reload once it has finished loading and it will open offline.',
    }[s.k];
    if (s.m) msg = s.m;
    el.innerHTML = `<div class="istat st-${s.k}"><b>${s.t}</b><span>${msg}</span></div>
      ${deferredInstall ? '<div class="row left"><button class="pri big" id="inst" type="button">Install Bulwark on this device</button></div>' : ''}
      ${framed ? `<p><a class="ownTab" href="${esc(location.href.split('#')[0])}" target="_blank" rel="noopener">Open the game in its own tab</a></p>` : ''}
      ${window.Web && Web.can ? '<div id="webOff"></div>' : ''}
      <h3>On an iPhone or iPad</h3><ol class="steps"><li>Open the game's page in Safari${framed ? ', in its own tab' : ''}.</li><li>Tap Share, then Add to Home Screen.</li><li>Open Bulwark from the home screen while you still have Wi-Fi. It stores the whole game by itself, about 70 MB. Wait for the title screen to say Offline ready.</li><li>After that it plays with no connection. Start your campaign there: the home screen game keeps its own saves, apart from the ones in Safari.</li></ol>
      <h3>On Android</h3><ol class="steps"><li>Open the page in Chrome, then choose Install app or Add to Home screen from the menu.</li><li>Open Bulwark from the home screen on Wi-Fi and wait for Offline ready.</li></ol>
      <h3>On a computer, with Chrome or Edge</h3><ol class="steps"><li>Open the page and choose the install icon at the right end of the address bar.</li><li>Open Bulwark from its new icon and wait for Offline ready.</li></ol>
      <h3>Moving a campaign</h3><p>Saves stay on the device you play on. Use Load game, Export on one device, then Import on the other.</p>
      ${Backup.box()}
      <h3>Device check</h3><p class="mut">Run this on each device you play on, such as a phone and a computer.</p>
      <div class="row left"><button type="button" id="dcRun">Run automatic checks</button></div><ul class="dcAuto" id="dcAuto"></ul>
      <ol class="dcList">${DEVICE_CHECKS.map((t, i) => `<li><label class="tog"><input type="checkbox" data-dc="${i}" ${devChecks()[i] ? 'checked' : ''}><span>${esc(t)}</span></label></li>`).join('')}</ol>`;
    if (window.Web) Web.panel();
    Backup.bind(el, () => this.vInstall(el));
    $('#dcRun', el).onclick = () => runDeviceCheck($('#dcAuto', el));
    $$('[data-dc]', el).forEach(c => c.onchange = () => { const d = devChecks(); d[+c.dataset.dc] = c.checked; try { localStorage.setItem('bulwark_devcheck', JSON.stringify(d)); } catch (e) { /* ignore */ } });
    const b = $('#inst', el);
    if (b) b.onclick = async () => { try { deferredInstall.prompt(); await deferredInstall.userChoice; } catch (e) { /* dismissed */ } deferredInstall = null; this.vInstall(el); this.foot(); };
  },

  // ===== About and records =====
  vAbout(el) {
    const L = Life.get(); const n = k => +L[k] || 0; const A = Ach.get();
    el.innerHTML = `<h3 class="h-first">Achievements · ${Ach.count()} of ${ACHIEVEMENTS.length}</h3>
      <div class="achGrid">${ACHIEVEMENTS.map(a => `<div class="ach ${A[a.id] ? 'got' : ''}">${ico(a.glyph, 'medal', { s: 44, cls: A[a.id] ? '' : 'dim' })}<div><b>${esc(a.name)}</b><span>${esc(a.desc)}</span>${A[a.id] ? `<small>Earned ${new Date(A[a.id]).toLocaleDateString()}</small>` : ''}</div></div>`).join('')}</div>
      <h3>Soldier medals</h3><p class="mut">Soldiers earn these during operations. They show in the Barracks and on the memorial.</p>
      <div class="achGrid">${Object.values(MEDALS).map(m => `<div class="ach got">${ico(m.glyph, 'medal', { s: 40, color: m.color })}<div><b>${esc(m.name)}</b><span>${esc(m.desc)}</span></div></div>`).join('')}</div>
      <h3>Lifetime records</h3><div class="stats wide">${[['Battles fought', n('battles')], ['Battles won', n('wins')], ['Choir killed', n('kills')], ['Soldiers lost', n('lost')], ['HP healed', n('healed')], ['Skirmishes', n('skirmishes')], ['Campaigns won', n('victories')]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      <h3>Credits</h3><p>Bulwark: The Choir War is an original turn-based tactics game: its world, enemies, classes, art, music and sound were all made for it, with Claude. Character bodies start from the MakeHuman base mesh and shapes, which are public domain (CC0). Typefaces: Chakra Petch and Barlow, both under the SIL Open Font License.</p>
      <p class="mut">Version ${VERSION}</p>
      <div class="row left"><button type="button" id="rsAch" class="dangerBtn">Reset achievements</button><button type="button" id="rsLife" class="dangerBtn">Reset records</button><button type="button" id="rsCodex" class="dangerBtn">Forget the field guide</button></div>`;
    $('#rsAch', el).onclick = () => Game.confirm('Reset every achievement?', () => { Ach.reset(); Game.closeModal(); this.vAbout(el); });
    $('#rsLife', el).onclick = () => Game.confirm('Reset all lifetime records?', () => { Life.reset(); Game.closeModal(); this.vAbout(el); });
    $('#rsCodex', el).onclick = () => Game.confirm('Forget every Choir type you have met? The field guide goes back to unknown signals.', () => { try { localStorage.removeItem('bulwark_codex'); } catch (e) { /* ignore */ } _codex = null; Game.closeModal(); this.vAbout(el); });
  },
};
