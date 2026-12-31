'use strict';
// ---------- Report a problem: everything needed to reproduce a moment, packed into one code ----------
// The player copies the code and sends it on; opening it (Report.open, or a #report= link) loads that exact moment.
const Report = {
  async make(note, withCampaign) {
    const r = {
      app: 'bulwark', kind: 'report', v: 1, version: VERSION, at: new Date().toISOString(), note: String(note || '').slice(0, 800),
      device: { ua: navigator.userAgent, w: innerWidth, h: innerHeight, dpr: +(window.devicePixelRatio || 1).toFixed(2), standalone: isStandalone(), offline: offlineState().t, pad: typeof Pad !== 'undefined' && Pad.pad() ? Pad.pad().id : null, lang: navigator.language, fps: R.fps || null },
      settings: { ...Settings }, screen: Game.cur, skirmish: !!Game.skirmish, slot: curSlot, errors: ERRLOG.slice(-15),
      campaign: withCampaign && C && Array.isArray(C.roster) ? { ...C, log: (C.log || []).slice(0, 12) } : null,
      battle: B ? battlePayload() : null, log: B ? B.logs.slice(-20).map(l => l.msg) : null,
    };
    const c = await SaveCode.pack(JSON.stringify(r)); return 'BWBUG1:' + c.slice(c.indexOf(':') + 1);
  },
  async unpack(text) {
    const t = String(text || '').trim(); const k = t.indexOf('BWBUG1:'); if (k < 0) throw new Error('not a report');
    const r = JSON.parse(await SaveCode.unpack('BULWARK2:' + decodeURIComponent(t.slice(k + 7)).split(/[\s&#]/)[0]));
    if (!r || r.kind !== 'report') throw new Error('not a report'); return r;
  },
  dialog() {
    const inBattle = !!B, inCampaign = !!(C && Array.isArray(C.roster));
    Game.modal(`<h2>Report a problem</h2><p class="mut">Describe what went wrong. Bulwark adds your device, settings, recent errors${inBattle ? ' and this battle' : ''} to one code you can send on.</p>
      <textarea id="rpNote" rows="4" maxlength="800" placeholder="What happened, and what did you expect?" aria-label="What happened"></textarea>
      ${inCampaign ? '<label class="tog"><input type="checkbox" id="rpCamp" checked><span>Include my campaign<small>Lets the exact moment be loaded and replayed. Nothing leaves this device unless you send the code.</small></span></label>' : ''}
      <div id="rpOut"></div>
      <div class="row"><button data-x="no">Cancel</button><button class="pri" data-x="go">Make the report code</button></div>`, {
      no: () => Game.closeModal(),
      go: async () => {
        const code = await this.make($('#rpNote').value, !!($('#rpCamp') && $('#rpCamp').checked)); this.last = code;
        $('#rpOut').innerHTML = `<p class="good">Report ready: ${Math.round(code.length / 1024 * 10) / 10} KB. Copy it, share it or save it as a file, then send it to whoever is fixing the game.</p><textarea readonly rows="4" id="rpCode">${esc(code)}</textarea>
          <div class="row left">${navigator.share ? '<button type="button" id="rpShare">Share…</button>' : ''}<button type="button" id="rpCopy">Copy</button><button type="button" id="rpSave">Save as file</button></div>`;
        $('#rpCopy').onclick = () => { try { navigator.clipboard.writeText(code).then(() => Game.toast('Report copied')); } catch (e) { $('#rpCode').select(); } };
        $('#rpSave').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' })); a.download = `bulwark-report-${Date.now().toString(36)}.txt`; document.body.appendChild(a); a.click(); a.remove(); };
        const sh = $('#rpShare'); if (sh) sh.onclick = () => { try { navigator.share({ title: 'Bulwark problem report', text: code }).catch(() => {}); } catch (e) { /* cancelled */ } };
        const go = $('#mBox [data-x="go"]'); if (go) go.textContent = 'Make it again';
      },
    });
  },
  // load a report: the battle (or the HQ) exactly as it was. Uses slot 3 for the campaign.
  async open(text) {
    const r = await this.unpack(text);
    const head = `<h2>Problem report</h2><p class="mut">Version ${esc(r.version)} · ${esc(r.at)} · ${esc(r.screen)} · ${r.device.w}×${r.device.h} at ${r.device.dpr}× · ${esc(r.device.offline)}${r.device.standalone ? ' · installed app' : ''}</p>
      ${r.note ? `<p><b>Note:</b> ${esc(r.note)}</p>` : ''}${r.errors.length ? `<h3>Errors</h3><ul class="dlist">${r.errors.map(e => `<li><code>${esc(e.m)}</code></li>`).join('')}</ul>` : '<p class="good">No errors were recorded.</p>'}`;
    // a campaign goes into the first empty slot; if every slot is used, the last one is replaced (and the button says so)
    let slot = SLOT_KEYS.findIndex((k, i) => !readSlot(i)); const full = slot < 0; if (full) slot = SLOT_KEYS.length - 1;
    const asSkirmish = !!r.battle && (r.skirmish || !r.campaign);
    const warn = r.campaign ? (full ? `Loading replaces save slot ${slot + 1} (${esc(readSlot(slot).commander || 'Director')}, day ${readSlot(slot).day}).` : `The campaign goes into empty save slot ${slot + 1}.`)
      : (asSkirmish && readBattleSave('skirmish') ? 'Loading replaces the skirmish you have in progress.' : '');
    Game.modal(head + (warn ? `<p class="${full ? 'warnT' : 'mut'}">${warn}</p>` : '') + `<div class="row">${r.campaign || r.battle ? `<button class="pri" data-x="load">${full && r.campaign ? `Replace slot ${slot + 1} and load` : 'Load this moment'}</button>` : ''}<button data-x="no">Close</button></div>`, {
      no: () => Game.closeModal(),
      load: () => {
        Game.closeModal(); Object.assign(Settings, r.settings, { sound: Settings.sound }); applySettings();
        if (r.campaign) { C = r.campaign; curSlot = slot; saveGame(); }
        if (r.battle) Game.resumeBattle({ ...r.battle, skirmish: asSkirmish, slot: asSkirmish ? -1 : slot });
        else if (r.campaign) HQ.show('ops');
      },
    });
    return r;
  },
};

// the play-testing build: a badge with the frame rate and a one-tap report button
const Playtest = {
  on: /[?&]playtest\b/.test(location.search || ''),
  init() {
    if (!this.on) return;
    document.documentElement.classList.add('playtest');
    const el = document.createElement('div'); el.id = 'ptBadge';
    el.innerHTML = `<b>PLAYTEST ${esc(VERSION)}</b><span id="ptFps">–</span><button type="button" id="ptRep">Report</button>`;
    document.body.appendChild(el); $('#ptRep').onclick = () => Report.dialog();
    setInterval(() => { el.classList.toggle('tac', Game.cur === 'tac'); const f = $('#ptFps'); if (f) f.textContent = Game.cur === 'tac' && R.fps ? `${R.fps} fps${ERRLOG.length ? ' · ' + ERRLOG.length + ' errors' : ''}` : (ERRLOG.length ? ERRLOG.length + ' errors' : 'ok'); }, 700);
  },
};
