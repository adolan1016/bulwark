'use strict';
// ---------- Play by code: a two-player battle over distance. Each turn travels as a link or QR code; no server involved.
// The map itself is never sent: both devices rebuild it from the battle's seed, so only what changed travels.
const Remote = {
  KEY: 'bulwark_remote', lastCode: null,
  games() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { return {}; } },
  note(id, patch) { const g = this.games(); g[id] = { ...(g[id] || {}), ...patch, at: Date.now() }; const ids = Object.keys(g).sort((a, b) => g[b].at - g[a].at); for (const k of ids.slice(12)) delete g[k]; try { localStorage.setItem(this.KEY, JSON.stringify(g)); } catch (e) { /* ignore */ } },
  packTile(t) { return [t.f, t.v, t.o || 0, t.hp, (t.inside ? 1 : 0) | (t.stair ? 2 : 0) | (t.scorch ? 4 : 0), t.mark || 0, t.rubble || 0, t.e || 0, t.bridge || 0]; },
  baseTiles(b) { return withSeed(b.ctx.seed, () => (b.mission.custom ? buildCustomMap(b.mission.custom) : genMap(b.mapSpec))).tiles.map(t => this.packTile(t)); },
  bits(a) { return a ? Array.from(a).join('') : ''; },
  unbits(s, n) { const a = new Uint8Array(n); for (let i = 0; i < n && i < (s || '').length; i++) a[i] = s.charCodeAt(i) === 49 ? 1 : 0; return a; },
  // everything the other device needs to carry on from here
  state() {
    const base = this.baseTiles(B); const td = [];
    B.tiles.forEach((t, i) => { const p = this.packTile(t); if (JSON.stringify(p) !== JSON.stringify(base[i])) td.push([i, ...p]); });
    const b = {}; for (const k in B) if (!BATTLE_SKIP.has(k) && !['seenP', 'seenE', 'choirDone', 'tiles'].includes(k)) b[k] = B[k];
    const keep = new Set(['id', 'team', 'kind', 'x', 'y', 'hp', 'alive']);
    const empty = v => v === 0 || v === false || v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
    b.units = B.units.map(u => { const o = { ...u, perks: u.perks ? [...u.perks] : null }; for (const k of ['_vs', '_vk', 'hitT', 'kbT', 'kbx', 'kby', 'rx', 'ry', 'moving', 'deathT']) delete o[k]; for (const k in o) if (!keep.has(k) && empty(o[k])) delete o[k]; return o; });
    const sP = B.side === 'e' ? B.seenP : B.seen, sE = B.side === 'e' ? B.seen : B.seenE;
    b.seenP = this.bits(sP); b.seenE = this.bits(sE);
    b.met = [...B.met]; b.announced = [...B.announced]; for (const k of BATTLE_REFS) b[k] = B[k] ? B[k].id : null; b.logs = B.logs.slice(-6);
    return { app: 'bulwark', kind: 'turn', v: 1, version: VERSION, id: B.remoteId, name: B.mission.name, round: B.round, turn: B.turn, td, b };
  },
  async pack(obj) { const c = await SaveCode.pack(JSON.stringify(obj)); return 'BWTURN1:' + c.slice(c.indexOf(':') + 1); },
  async unpack(text) {
    const t = String(text || '').trim(); const k = t.indexOf('BWTURN1:'); if (k < 0) throw new Error('not a turn code');
    const st = JSON.parse(await SaveCode.unpack('BULWARK2:' + t.slice(k + 8).split(/[\s&#]/)[0]));
    if (!st || st.app !== 'bulwark' || !['turn', 'result'].includes(st.kind)) throw new Error('not a turn'); return st;
  },
  // the current player is done: wrap the battle into a code for the other side
  async handOff(next) {
    B.turn = next; const st = this.state(); const code = await this.pack(st); this.lastCode = code;
    const who = next === 'e' ? 'the Choir player' : 'the Bulwark player';
    this.note(st.id, { name: st.name, round: st.round, waiting: who, code });
    clearBattleSave('skirmish'); B = null; Game.menu();
    this.share(code, `Send this turn to ${who}`, 'They open it in Bulwark and take their turn. Then they send one back to you.');
  },
  share(code, title, sub) {
    const web = /^https?:$/.test(location.protocol) && window.self === window.top;
    const link = web ? `${location.origin}${location.pathname}#turn=${code}` : code;
    Game.modal(`<h2>${esc(title)}</h2><p class="mut">${esc(sub)}</p>
      <div class="qrBox"><canvas id="turnQR" aria-label="QR code of this turn"></canvas><p id="turnQRMsg" class="mut"></p></div>
      <details class="codeBox"><summary>Show the code</summary><textarea readonly rows="4" id="turnCode">${esc(code)}</textarea></details>
      <div class="row">${navigator.share ? '<button data-x="send">Share…</button>' : ''}<button data-x="copy">Copy ${web ? 'link' : 'code'}</button><button class="pri" data-x="close">Done</button></div>`, {
      close: () => Game.closeModal(),
      copy: () => { try { navigator.clipboard.writeText(link).then(() => Game.toast('Copied')); } catch (e) { $('.codeBox').open = true; $('#turnCode').select(); } },
      send: () => { try { navigator.share({ title: 'Bulwark turn', text: web ? 'Your turn in Bulwark' : code, url: web ? link : undefined }).catch(() => {}); } catch (e) { /* cancelled */ } },
    });
    const q = link.length <= 2900 ? QR.make(link, link.length < 1100 ? 'M' : 'L') : null;
    if (q) { QR.draw($('#turnQR'), q, 420); $('#turnQRMsg').textContent = 'Or scan this with the other phone’s camera.'; }
    else { $('#turnQR').remove(); $('#turnQRMsg').textContent = 'This turn is too big for one QR code: send the link instead.'; }
  },
  // ask before opening a turn
  offer(st) {
    if (st.kind === 'result') { Game.modal(`<h2>${esc(st.name)}</h2><p>${esc(st.reason)}</p><p class="mut">Finished after ${st.rounds} rounds.</p><div class="row"><button class="pri" data-x="ok">Close</button></div>`, { ok: () => Game.closeModal() }); if (st.id) this.note(st.id, { name: st.name, done: true, waiting: null }); return; }
    if (st.version && st.version !== VERSION) { Game.modal(`<h2>Different versions</h2><p>This turn was made with Bulwark ${esc(st.version)}, and this device has ${esc(VERSION)}. Both players need the same version, because each device rebuilds the map itself.</p><p class="mut">Update the older copy (reload it while connected, or use the newest offline file), then open the turn again.</p><div class="row"><button class="pri" data-x="ok">OK</button></div>`, { ok: () => Game.closeModal() }); return; }
    const who = st.turn === 'e' ? 'the Choir' : 'Bulwark';
    Game.modal(`<h2>${esc(st.name)}</h2><p>Round ${st.round}: it is ${who}'s turn.</p><p class="mut">Open it only if you are playing ${who} in this game.</p><div class="row"><button data-x="no">Not now</button><button class="pri" data-x="go">Play my turn</button></div>`,
      { no: () => Game.closeModal(), go: () => { Game.closeModal(); this.load(st); } });
  },
  async load(st) {
    const b = st.b; const base = this.baseTiles(b); for (const d of st.td) base[d[0]] = d.slice(1);
    for (const u of b.units) { u.st = u.st || {}; u.cd = u.cd || {}; u.charges = u.charges || {}; u.ap = u.ap || 0; u.face = u.face || 1; if (u.perks === undefined) u.perks = u.team === 'p' ? [] : null; }
    const n = b.mapSpec ? b.mapSpec.size * b.mapSpec.size : base.length;
    const mine = st.turn === 'e' ? b.seenE : b.seenP;
    Game.resumeBattle({ v: 1, skirmish: true, slot: -1, sel: null, name: st.name, round: st.round, b: { ...b, tiles: base, seen: mine } });
    if (!B) return;
    this.note(st.id, { name: st.name, round: st.round, waiting: null });
    if (st.turn === 'e') {
      B.turn = 'e'; B.side = 'e'; B.seenE = B.seen; B.seenP = this.unbits(b.seenP, n); B.busy = true;
      await choirStart(); if (!B || B.over) return;
      choirGiveAP(); computeVis(); R.fogDirty = true; B.busy = false;
      const first = sideUnits().find(u => u.ap > 0); if (first) UI.select(first, true);
      UI.banner('CHOIR PLAYER', `Round ${B.round}`, 'choir', 1300); UI.refresh();
    } else {
      B.turn = 'e'; B.side = 'p'; B.seenP = B.seen; B.seenE = this.unbits(b.seenE, n); computeVis();
      await startPlayerTurn(); UI.refresh();
    }
  },
  finished(res) { this.result = { id: res.mission.remoteId, name: res.mission.name, win: res.win, rounds: res.rounds, reason: (res.win ? 'Bulwark wins. ' : 'The Choir wins. ') + res.reason }; this.note(this.result.id, { name: res.mission.name, done: true, waiting: null }); },
  async sendResult() { if (!this.result) return; const code = await this.pack({ app: 'bulwark', kind: 'result', v: 1, ...this.result }); this.share(code, 'Send the result', 'Your friend opens it to see how the battle ended.'); },
  // the list on the Quick skirmish page
  box() {
    const g = this.games(); const ids = Object.keys(g).sort((a, b) => g[b].at - g[a].at).slice(0, 6);
    return `<div class="remoteBox"><b>Games by code</b><span class="mut">Got a turn from a friend? Open the link they sent, or paste the code here.</span>
      <div class="row left"><button type="button" id="rmOpen">Open a turn code</button></div>
      ${ids.length ? `<ul class="rmList">${ids.map(id => { const e = g[id]; return `<li><div><b>${esc(e.name || 'Game')}</b><span>${e.done ? 'Finished' : e.waiting ? `Round ${e.round || 1} · waiting for ${esc(e.waiting)}` : `Round ${e.round || 1} · in progress`}</span></div>${e.code && e.waiting && !e.done ? `<button type="button" data-rms="${id}">Send again</button>` : ''}</li>`; }).join('')}</ul>` : ''}</div>`;
  },
  bind(el, re) {
    const o = $('#rmOpen', el); if (o) o.onclick = () => Game.modal(`<h2>Open a turn</h2><textarea id="rmTxt" rows="5" placeholder="BWTURN1:… or a link" aria-label="Turn code"></textarea><p id="rmMsg" class="warnT"></p><div class="row"><button data-x="no">Cancel</button><button class="pri" data-x="go">Open</button></div>`, {
      no: () => Game.closeModal(),
      go: async () => { try { const st = await this.unpack($('#rmTxt').value); Game.closeModal(); Menu.view = null; this.offer(st); } catch (e) { $('#rmMsg').textContent = 'That isn’t a Bulwark turn code.'; } },
    });
    $$('[data-rms]', el).forEach(b => b.onclick = () => { const e = this.games()[b.dataset.rms]; if (e && e.code) this.share(e.code, `Send this turn to ${e.waiting}`, 'The same turn as before, in case it did not arrive.'); });
    void re;
  },
};
