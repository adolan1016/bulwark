'use strict';
// Extras for the stand-alone web copy, where the game may sit inside another site's page
{
  const framed = window.self !== window.top;
  // some browsers refuse storage to a framed game: keep the session playable in memory instead of failing
  try { localStorage.setItem('bulwark_t', '1'); localStorage.removeItem('bulwark_t'); } catch (e) {
    const m = new Map(); const mem = { getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } };
    try { Object.defineProperty(window, 'localStorage', { configurable: true, value: mem }); } catch (x) { /* nothing more to try */ } window.NOSAVE = true;
  }
  // a framed page may not write to the clipboard directly: fall back to the older copy command
  const c = navigator.clipboard, w = c && c.writeText ? c.writeText.bind(c) : null;
  const old = t => new Promise((ok, no) => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.append(a); a.select(); let r = false; try { r = document.execCommand('copy'); } catch (e) { /* refused */ } a.remove(); r ? ok() : no(new Error('copy refused')); });
  const copy = t => framed || !w ? old(t).catch(e => { if (w) return w(t); throw e; }) : w(t);
  try { if (c) Object.defineProperty(c, 'writeText', { configurable: true, value: copy }); else Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } }); } catch (e) { /* keep the browser's own */ }
  // iPhones and iPads can drop the saves of a framed game, so offer the game in its own tab
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (framed && (ios || window.NOSAVE)) {
    const u = location.href.split('#')[0].replace(/"/g, '%22');
    window.OWNTAB = `<p class="ownNote">Your progress may not be kept on this page. <a class="ownTab" href="${u}" target="_blank" rel="noopener">Open the game in its own tab</a> to keep it.</p>`;
    addEventListener('load', () => { const n = document.getElementById('menuNav'); if (n) n.insertAdjacentHTML('beforebegin', window.OWNTAB); });
  }
  // the whole game, stored for playing with no connection: only when the game has the page to itself
  const A = window.WEBART = {"cache":"bulwark-art-29c4b9fe","files":["adeyemi.js","b_breacher_f.js","b_breacher_m.js","b_demolitions_f.js","b_demolitions_m.js","b_engineer_f.js","b_engineer_m.js","b_marksman_f.js","b_marksman_m.js","b_recruit_f.js","b_recruit_m.js","b_signaller_f.js","b_signaller_m.js","dash.js","dell.js","g_bandana_f.js","g_bandana_m.js","g_beanie_f.js","g_beanie_m.js","g_beret_f.js","g_beret_m.js","g_cap_f.js","g_cap_m.js","g_gas_f.js","g_gas_m.js","g_glasses_f.js","g_glasses_m.js","g_goggles_f.js","g_goggles_m.js","g_headset_f.js","g_headset_m.js","g_helmet_f.js","g_helmet_m.js","g_hood_f.js","g_hood_m.js","g_patch_f.js","g_patch_m.js","g_shades_f.js","g_shades_m.js","ghost.js","granite.js","h_f0.js","h_f1.js","h_f2.js","h_f3.js","h_f4.js","h_f5.js","h_m0.js","h_m1.js","h_m2.js","h_m3.js","h_m4.js","h_m5.js","hale.js","ines.js","kowal.js","lurker.js","okafor.js","p_torch.js","p_torch_g.js","p_torch_h.js","p_torch_s.js","patch.js","q_adeyemi.js","q_b_breacher_f.js","q_b_breacher_m.js","q_b_demolitions_f.js","q_b_demolitions_m.js","q_b_engineer_f.js","q_b_engineer_m.js","q_b_marksman_f.js","q_b_marksman_m.js","q_b_recruit_f.js","q_b_recruit_m.js","q_b_signaller_f.js","q_b_signaller_m.js","q_dash.js","q_dell.js","q_granite.js","q_hale.js","q_ines.js","q_kowal.js","q_lurker.js","q_okafor.js","q_p_torch.js","q_p_torch_g.js","q_p_torch_h.js","q_p_torch_s.js","q_patch.js","q_shrike.js","q_static.js","q_templar.js","q_thrall.js","q_torch.js","q_vance.js","q_warden.js","q_wren.js","s_beard1.js","s_beard2.js","s_f0.js","s_f2.js","s_f3.js","s_f4.js","s_f5.js","s_f6.js","s_f7.js","s_f9.js","s_m0.js","s_m2.js","s_m3.js","s_m4.js","s_m5.js","s_m6.js","s_m7.js","s_m9.js","shrike.js","static.js","t_boots.js","t_cap.js","t_face.js","t_gas.js","t_head.js","t_headset.js","t_helmet.js","t_pack.js","t_poncho.js","t_pouch.js","t_shirt.js","t_trousers.js","t_vest.js","templar.js","thrall.js","torch.js","vance.js","warden.js","wren.js"]};
  const app = () => { try { return matchMedia('(display-mode: standalone)').matches || !!navigator.standalone; } catch (e) { return false; } };
  const Web = window.Web = {
    can: !framed && 'caches' in window && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.NOSAVE, n: 0, all: A.files.length, busy: false, full: false, bad: '',
    async check() { const c = await caches.open(A.cache), have = new Set((await c.keys()).map(r => new URL(r.url).pathname)); this.miss = A.files.filter(f => !have.has(new URL('art/' + f, location.href).pathname)); this.n = this.all - this.miss.length; this.full = !this.miss.length && !!(await caches.match('./js/web.js')); return this.full; },
    async store() {
      if (this.busy || this.full) return; this.busy = true; this.bad = ''; this.show();
      try {
        try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* the browser decides */ }
        await navigator.serviceWorker.ready; await this.check(); const c = await caches.open(A.cache), q = this.miss.slice();
        const one = async () => { while (q.length) { const f = q.shift(), u = 'art/' + f; let r; for (let k = 0; k < 3; k++) { try { r = await fetch(u); if (r.ok) break; } catch (e) { r = null; } await new Promise(d => setTimeout(d, 800 * (k + 1))); } if (!r || !r.ok) throw new Error('The connection dropped'); await c.put(u, r); this.n++; this.show(); } };
        await Promise.all([one(), one(), one()]); await this.check(); if (!this.full) throw new Error('Some files are missing');
      } catch (e) { this.bad = /quota/i.test(e.name + e.message) ? 'This device is out of space for it' : (e.message || 'It stopped'); }
      this.busy = false; this.show();
    },
    chip() { const p = Math.floor(this.n / this.all * 100); return this.full ? { k: app() ? 'app' : 'ready', t: 'Offline ready', m: 'The whole game is stored on this device and plays with no connection.' } : this.busy ? { k: 'online', t: `Storing for offline ${p}%`, m: 'Storing the whole game. Keep it open and stay connected until this says Offline ready.' } : { k: 'online', t: this.bad ? 'Offline: try again' : 'Not stored for offline yet', m: this.bad ? `${this.bad}. What was stored is kept, so trying again carries on from there.` : 'The game needs a connection until the whole of it is stored on this device.' }; },
    panel() { const e = document.getElementById('webOff'); if (!e) return; e.innerHTML = this.full ? '' : `<div class="row left"><button class="pri big" id="webGo" type="button" ${this.busy ? 'disabled' : ''}>${this.busy ? `Storing ${this.n} of ${this.all}` : 'Store the whole game (about 70 MB)'}</button></div>`; const b = document.getElementById('webGo'); if (b) b.onclick = () => this.store(); const s = this.chip(), i = document.querySelector('.istat'); if (i) { i.className = 'istat st-' + s.k; i.innerHTML = `<b>${s.t}</b><span>${s.m}</span>`; } },
    show() { try { Menu.foot(); this.panel(); } catch (e) { /* the menu is not up yet */ } },
  };
  // an installed game stores itself the first time it is opened
  if (Web.can) addEventListener('load', () => setTimeout(async () => { try { await Web.check(); Web.show(); if (app() && !Web.full) Web.store(); } catch (e) { /* storage unavailable */ } }, 2500));
}
