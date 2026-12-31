'use strict';
// ---------- First visit, playtest feedback and passing the game on ----------
const Feed = {
  KEY: 'bulwark_playtest', Q: [['fun', 'How much fun was it?'], ['hard', 'How hard was it?'], ['clear', 'Did you know what to do?']],
  ENDS: { fun: ['Not fun', 'Loved it'], hard: ['Too easy', 'Too hard'], clear: ['Lost', 'Always'] },
  get() { try { return JSON.parse(localStorage.getItem(this.KEY) || 'null') || { t: 0, asked: 0, list: [] }; } catch (e) { return { t: 0, asked: 0, list: [] }; } }, put(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch (e) { /* storage unavailable */ } },
  tick() { if (document.hidden) return; const d = this.get(); d.t += 1; this.put(d); },
  where() { if (B && B.mission) return `${B.mission.name || 'Battle'}, round ${B.round}`; if (C && Array.isArray(C.roster)) return `Headquarters, day ${C.day}, act ${C.act || 1}`; return 'Main menu'; },
  text(list) {
    const d = this.get(), st = typeof Life !== 'undefined' ? Life.get() : {}, dev = /iPhone|iPad|Android|Mobile/.test(navigator.userAgent) ? 'phone or tablet' : 'computer'; const row = f => [`[${f.at}] ${f.where}`, this.Q.filter(([k]) => f[k]).map(([k]) => `${{ fun: 'Fun', hard: 'Difficulty', clear: 'Clear' }[k]} ${f[k]}/5`).join(', '), f.best ? `Best part: ${f.best}` : '', f.worst ? `Worst part: ${f.worst}` : '', f.more ? `Would keep playing: ${f.more}` : ''].filter(Boolean).join('\n');
    return `Bulwark ${VERSION} playtest${list[0] && list[0].who ? ' from ' + list[0].who : ''}\nPlayed ${d.t} minutes, ${+st.battles || 0} battles, on a ${dev} (${innerWidth}×${innerHeight}${R.fps ? ', ' + Math.round(R.fps) + ' fps' : ''}, ${Settings.look || '3d'} look)\n\n${list.map(row).join('\n\n')}${ERRLOG.length ? `\n\nErrors seen: ${ERRLOG.slice(-3).join(' | ').slice(0, 400)}` : ''}`;
  },
  form(why) {
    const f = { }; const d = this.get(); SFX.play('open');
    Game.modal(`<div class="ptF"><h2>${why === 'auto' ? 'How was that?' : 'Your feedback'}</h2><p class="mut">Answer as much or as little as you like. It makes a short message for you to send to whoever shared the game.</p>
      ${this.Q.map(([k, t]) => `<div class="ptQ" role="group" aria-label="${t}"><b>${t}</b><div><small>${this.ENDS[k][0]}</small>${[1, 2, 3, 4, 5].map(n => `<button type="button" data-q="${k}" data-n="${n}" aria-pressed="false" aria-label="${n} of 5">${n}</button>`).join('')}<small>${this.ENDS[k][1]}</small></div></div>`).join('')}
      <label class="fld"><span>Best moment</span><input id="ptBest" maxlength="240" autocomplete="off" placeholder="The shot that saved Wren"></label><label class="fld"><span>Where were you stuck, bored or confused?</span><textarea id="ptWorst" rows="3" maxlength="600"></textarea></label>
      <div class="ptQ" role="group" aria-label="Would you keep playing?"><b>Would you keep playing?</b><div>${['Yes', 'Maybe', 'No'].map(n => `<button type="button" class="w" data-q="more" data-n="${n}" aria-pressed="false">${n}</button>`).join('')}</div></div><label class="fld"><span>Your name <small>Optional</small></span><input id="ptWho" maxlength="40" value="${esc(d.who || '')}" autocomplete="off"></label>
      <div class="row"><button data-x="no">${why === 'auto' ? 'Not now' : 'Cancel'}</button><button class="pri" data-x="go">Make my message</button></div></div>`, { no: () => Game.closeModal(), go: () => {
      const v = s => ($(s).value || '').trim(); Object.assign(f, { best: v('#ptBest'), worst: v('#ptWorst'), who: v('#ptWho'), where: this.where(), at: new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }); if (!f.fun && !f.hard && !f.clear && !f.best && !f.worst && !f.more) { Game.toast('Pick a score or write a line first'); return; } const q = this.get(); q.who = f.who; q.list = [...(q.list || []), f].slice(-12); this.put(q); this.send(q.list); } });
    $$('#mBox [data-q]').forEach(b => b.onclick = () => { const n = b.dataset.n; f[b.dataset.q] = /\d/.test(n) ? +n : n; $$(`#mBox [data-q="${b.dataset.q}"]`).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); SFX.play('sel'); });
  },
  send(list) {
    const t = this.text(list); Game.modal(`<h2>Thank you</h2><p>Send this to whoever shared the game with you. Nothing leaves this device until you do.</p><textarea id="ptOut" rows="10" readonly aria-label="Your feedback">${esc(t)}</textarea><div class="row"><button data-x="ok">Done</button>${navigator.share ? '<button data-x="sh">Send…</button>' : ''}<button class="pri" data-x="cp">Copy message</button></div>`, { ok: () => Game.closeModal(), sh: () => { try { navigator.share({ title: 'Bulwark playtest', text: t }).catch(() => {}); } catch (e) { /* cancelled */ } }, cp: () => { const x = $('#ptOut'); const done = () => Game.toast('Copied. Paste it into a message'); const old = () => { x.focus(); x.select(); try { if (document.execCommand('copy')) done(); } catch (e) { /* selected for a manual copy */ } }; try { navigator.clipboard.writeText(t).then(done, old); } catch (e) { old(); } } });
  },
  // ask once after the second battle and once after the tenth, never twice in one sitting
  maybe() { if (Settings.askFb === false || window.SIM || this.sat) return; const n = +Life.get().battles || 0, d = this.get(); const due = (n >= 2 && d.asked < 1) || (n >= 10 && d.asked < 2); if (!due || Game.modalOpen() || Game.cur === 'tac') return; d.asked++; this.put(d); this.sat = 1; this.form('auto'); },
  welcome() {
    let v; try { v = localStorage.getItem('bulwark_welcome'); } catch (e) { return; } if (v || hasSave() || +Life.get().battles || Game.modalOpen() || Game.cur !== 'menu' || window.SIM || location.hash.length > 1) return; try { localStorage.setItem('bulwark_welcome', '1'); } catch (e) { /* fine */ }
    Game.modal(`<div class="wel"><p class="duoK">A turn-based squad tactics game</p><h2>The sky started singing. Six people sang back.</h2><p>Lead the first six against the Choir: position them, pick your shots and bring them home. The first battle teaches you as you go and takes about ten minutes. The whole war runs about eight hours, and it saves itself.</p>${window.OWNTAB || ''}<div class="row"><button data-x="look">Look around first</button><button class="pri big" data-x="go">Start playing</button></div></div>`, { look: () => Game.closeModal(), go: () => { Game.closeModal(); newCampaign('normal', { commander: 'Director', slot: 0, squad: 'heroes', tips: true, ironman: false, bmods: [] }); if (Menu.nc !== undefined) Menu.nc = null; Menu.view = null; Game.intro(); } });
  },
};
{
  setInterval(() => Feed.tick(), 60000); const sh = Game.screen; { Game.screen = function (...a) { const r = sh.apply(this, a); setTimeout(() => { if (Game.cur === 'menu') Feed.welcome(); }, 900); return r; }; } addEventListener('load', () => setTimeout(() => { if (Game.cur === 'menu') Feed.welcome(); }, 1600));
  const hs = HQ.show; HQ.show = function (...a) { const r = hs.apply(this, a); setTimeout(() => { if (Game.cur === 'hq' && !Game.modalOpen()) Feed.maybe(); }, 2600); return r; };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-feedback]')) { e.preventDefault(); Feed.form(); } });
}
