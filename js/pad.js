'use strict';
// ---------- Game controller support (standard layout: Xbox, PlayStation and most PC pads) ----------
// Battle: left stick or d-pad moves the tile cursor, A acts on it, B cancels, X uses the highlighted ability,
// LT/RT pick the ability, LB/RB switch soldier or target, Y ends the turn, right stick pans, R3 zooms,
// View toggles the minimap, Menu pauses. Menus: stick or d-pad moves between buttons, A presses, B goes back.
const Pad = {
  on: false, prev: [], raf: 0, dir: '', dirT: 0,
  init() {
    window.addEventListener('gamepadconnected', e => { this.on = true; Game.toast(`Controller connected: ${String(e.gamepad && e.gamepad.id || 'gamepad').split('(')[0].trim().slice(0, 40)}`); this.loop(); if (B) UI.refresh(); });
    window.addEventListener('gamepaddisconnected', () => { if (!this.pad()) { this.on = false; UI.padCursor = false; document.documentElement.classList.remove('pad'); if (B) UI.refresh(); } });
    document.addEventListener('mousedown', () => document.documentElement.classList.remove('pad'), true);
  },
  pad() { const ps = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of ps) if (p && p.connected) return p; return null; },
  loop() { cancelAnimationFrame(this.raf); const step = now => { if (!this.on) return; try { this.poll(now); } catch (e) { console.error(e); } this.raf = requestAnimationFrame(step); }; this.raf = requestAnimationFrame(step); },
  poll(now) {
    const p = this.pad(); if (!p) return;
    const btn = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
    const down = i => btn(i) && !this.prev[i];
    const ax = i => { const v = p.axes[i] || 0; return Math.abs(v) > 0.35 ? v : 0; };
    // directional input with key repeat, from the d-pad or the left stick
    const dx = (btn(15) ? 1 : btn(14) ? -1 : 0) || Math.sign(ax(0)), dy = (btn(13) ? 1 : btn(12) ? -1 : 0) || Math.sign(ax(1));
    const dir = dx || dy ? dx + ',' + dy : '';
    let step = null;
    if (dir) { if (dir !== this.dir) { step = [dx, dy]; this.dirT = now + 300; } else if (now >= this.dirT) { step = [dx, dy]; this.dirT = now + 105; } }
    this.dir = dir;
    const any = p.buttons.some((b, i) => btn(i) && !this.prev[i]) || step;
    if (any) document.documentElement.classList.add('pad');
    if (Game.modalOpen() || Game.cur !== 'tac' || !B) this.menuInput(down, step);
    else this.battleInput(down, step, ax);
    this.prev = p.buttons.map((b, i) => btn(i));
  },

  // ----- menus, HQ, modals: move focus between controls -----
  menuInput(down, step) {
    if (step) this.moveFocus(step[0], step[1]);
    if (down(0)) { const a = document.activeElement; if (a && a !== document.body && this.focusables().includes(a)) { if (a.tagName === 'SELECT') this.cycleSelect(a); else if (a.type === 'checkbox') a.click(); else a.click(); } else this.moveFocus(0, 1); }
    if (down(1)) this.back();
    if (Game.cur === 'hq' && !Game.modalOpen() && (down(4) || down(5))) {
      const tabs = $$('#hqTabs button'); const i = tabs.findIndex(t => t.classList.contains('on'));
      const n = tabs[(i + (down(5) ? 1 : -1) + tabs.length) % tabs.length]; if (n) { n.click(); SFX.play('click'); }
    }
  },
  focusables() {
    const root = Game.modalOpen() ? $('#mBox') : (document.querySelector('.screen.on') || document.body);
    return [...root.querySelectorAll('button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea, [tabindex="0"]')].filter(el => { const r = el.getBoundingClientRect(); return el.offsetParent !== null && r.width > 0 && r.height > 0; });
  },
  moveFocus(dx, dy) {
    const list = this.focusables(); if (!list.length) return;
    const cur = document.activeElement;
    if (!list.includes(cur)) { list[0].focus(); list[0].scrollIntoView({ block: 'nearest' }); return; }
    const r0 = cur.getBoundingClientRect(); const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bs = 1e9;
    for (const el of list) {
      if (el === cur) continue; const r = el.getBoundingClientRect();
      const vx = r.left + r.width / 2 - cx, vy = r.top + r.height / 2 - cy;
      const along = dx ? vx * dx : vy * dy; if (along <= 4) continue;
      const sc = along + (dx ? Math.abs(vy) : Math.abs(vx)) * 2.2; if (sc < bs) { bs = sc; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); SFX.play('tick'); }
  },
  cycleSelect(sel) {
    const o = [...sel.options]; const i = sel.selectedIndex;
    for (let k = 1; k <= o.length; k++) { const j = (i + k) % o.length; if (!o[j].disabled) { sel.selectedIndex = j; break; } }
    sel.dispatchEvent(new Event('change'));
  },
  back() {
    if (Game.modalOpen()) { const no = $('#mBox [data-x="no"]') || $('#mBox [data-x="close"]'); if (no) no.click(); else Game.closeModal(); return; }
    if (Game.cur === 'menu') { if (Menu.view) Menu.close(); return; }
    if (Game.cur === 'squad') { const b = $('#sqBack'); if (b) b.click(); return; }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  },

  // ----- battle -----
  battleInput(down, step, ax) {
    UI.padCursor = true;
    if (!UI.hover) { const s = B.sel || players()[0]; if (s) UI.hover = [s.x, s.y]; }
    const px = ax(2), py = ax(3); if (px || py) R.pan(px * 16, py * 16);
    if (down(11)) { const zs = [0.65, 1, 1.45]; const i = zs.findIndex(z => z > R.cam.z + 0.01); R.zoomAt(R.w / 2, R.h / 2, (zs[i < 0 ? 0 : i]) / R.cam.z); }
    if (down(8)) $('#zMap').click();
    if (down(9)) { UI.menu(); return; }
    if (B.turn !== 'p' || B.busy || B.over) { if (B.turn === 'e' && (down(0) || down(2))) UI.toggleFF(); return; }
    if (UI.mode === 'target') {
      if (down(4) || (step && step[0] < 0)) UI.cycleTarget(-1);
      if (down(5) || (step && step[0] > 0)) UI.cycleTarget(1);
      if (down(0) || down(2)) UI.confirm();
      if (down(1)) UI.cancel();
      return;
    }
    if (step) {
      const [x, y] = UI.hover;
      const nx = clamp(x + Math.sign(step[0] + step[1]), 0, B.W - 1), ny = clamp(y + Math.sign(step[1] - step[0]), 0, B.H - 1);
      UI.hover = [nx, ny]; UI.hoverInfo(); R.follow(nx, ny);
    }
    if (down(0) && UI.hover) UI.click(UI.hover[0], UI.hover[1], false);
    if (down(1)) UI.cancel();
    const pickSoldier = d => { UI.cycleUnit(d); if (B.sel) { UI.hover = [B.sel.x, B.sel.y]; UI.hoverInfo(); } };
    if (down(4)) pickSoldier(-1);
    if (down(5)) pickSoldier(1);
    const n = UI.actList.length;
    if (n && (down(6) || down(7))) { UI.padAct = ((UI.padAct || 0) + (down(7) ? 1 : -1) + n) % n; SFX.play('tick'); UI.refresh(); }
    if (down(2) && n) UI.useAction(UI.actList[(UI.padAct || 0) % n], true);
    if (down(3)) UI.endTurn();
  },
};
