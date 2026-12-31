'use strict';
// ---------- Tactical HUD and input ----------
const UI = {
  mode: 'move', act: null, targets: [], ti: 0, hover: null, rkey: '', rg: null, keys: {}, actList: [], endArm: 0, logDirty: true, ptr: null, autoT: null,

  init() {
    const cv = $('#cv');
    this.pts = new Map();
    document.addEventListener('pointerdown', e => { this.lastPtr = e.pointerType; }, true);
    cv.addEventListener('pointerdown', e => {
      SFX.init();
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, type: e.pointerType });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.pts.size === 2) { this.pinch = this.pinchState(); this.gestured = true; }
      else if (this.pts.size === 1) { this.gestured = false; this.moved = false; }
    });
    cv.addEventListener('pointermove', e => {
      const p = this.pts.get(e.pointerId);
      if (p) {
        if (this.pts.size >= 2 && this.pinch) {
          p.x = e.clientX; p.y = e.clientY;
          const n = this.pinchState();
          R.zoomAt(n.mx, n.my, n.d / this.pinch.d); R.pan(this.pinch.mx - n.mx, this.pinch.my - n.my);
          this.pinch = n; return;
        }
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (!this.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > (p.type === 'mouse' ? 6 : 11)) this.moved = true;
        if (this.moved) { if (p.b === 2 && L3.live()) L3.orbit(-dx, dy); else R.pan(-dx, -dy); }
        p.x = e.clientX; p.y = e.clientY;
      }
      if (e.pointerType === 'mouse' && !this.moved) this.setHover(e.clientX, e.clientY);
    });
    const up = e => {
      const p = this.pts.get(e.pointerId); this.pts.delete(e.pointerId);
      if (this.pts.size < 2) this.pinch = null;
      if (!p || e.type === 'pointercancel') { if (!this.pts.size) { this.moved = false; this.gestured = false; } return; }
      if (this.moved || this.gestured) { if (!this.pts.size) { this.moved = false; this.gestured = false; } return; }
      if (p.b === 2) { this.cancel(); return; }
      if (p.b !== 0) return;
      const hu = R.unitAtScreen(e.clientX, e.clientY);
      const [x, y] = hu ? [hu.x, hu.y] : R.toTile(e.clientX, e.clientY);
      if (B && inb(x, y)) { this.hover = [x, y]; this.hoverInfo(); this.click(x, y, p.type !== 'mouse'); if (this.pending && B) { $('#tipCard').classList.add('hidden'); this.hoverInfo(); } }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); R.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    $('#zRotL').onclick = () => L3.turn(1); $('#zRotR').onclick = () => L3.turn(-1);
    $('#tEnd').onclick = () => this.endTurn(); $('#tUndo').onclick = () => Undo.run(); $('#tOwAll').onclick = () => Play.overwatchAll();
    $('#tMenuBtn').onclick = () => this.menu();
    $('#zIn').onclick = () => R.zoomAt(R.w / 2, R.h / 2, 1.2);
    $('#zOut').onclick = () => R.zoomAt(R.w / 2, R.h / 2, 1 / 1.2);
    $('#zMap').onclick = () => { Mini.on = !Mini.on; $('#tMini').classList.toggle('hidden', !Mini.on); $('#zMap').classList.toggle('on', Mini.on); };
    if (window.innerWidth < 700) { Mini.on = false; $('#tMini').classList.add('hidden'); } else $('#zMap').classList.add('on');
    $('#tTop .tmL').onclick = () => $('#tTop').classList.toggle('open');
    $('#tFF').onclick = () => this.toggleFF();
    $('#zNext').onclick = () => { if (B && myTurn() && !B.busy) this.cycleUnit(1); };
    $('#zFind').onclick = () => { if (B && B.sel) R.focus(B.sel.x, B.sel.y); };
    document.addEventListener('keydown', e => this.key(e));
    document.addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
  },
  active() { return B && Game.cur === 'tac'; },
  pinchState() { const a = [...this.pts.values()]; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2 }; },
  setHover(sx, sy) { if (!B) return; const hu = R.unitAtScreen(sx, sy); const [x, y] = hu ? [hu.x, hu.y] : R.toTile(sx, sy); const h = inb(x, y) ? [x, y] : null; if (!h || !this.hover || h[0] !== this.hover[0] || h[1] !== this.hover[1]) { this.hover = h; this.hoverInfo(); } },
  // touch screens get a confirm button on the tile card, bigger range marks, and a prompt until the first move
  touchy() { return this.lastPtr ? this.lastPtr !== 'mouse' : matchMedia('(hover: none)').matches; },
  goText() { return this.mode === 'tile' ? 'Use it here' : this.mode === 'breach' ? 'Breach here' : 'Move here'; },
  go() { const h = this.hover; if (!h || this.pending !== h[0] + ',' + h[1]) return; SFX.play('click'); this.click(h[0], h[1], true); },
  noGo() { const el = $('#tHover'); if (el.classList.contains('go') || el.classList.contains('ask')) { this.hover = null; this.hoverInfo(); } },
  hoverInfo() {
    const h = this.hover; const el = $('#tHover'); el.classList.remove('go', 'ask');
    if (!h || !B) {
      const s = B && B.sel; if (s && !this.movedOnce && !Tut.on && this.mode === 'move' && this.touchy() && myTurn() && !B.busy && !B.over && s.ap > 0 && s.mob > 0) { el.innerHTML = `<b>Move ${esc(s.short || s.name)}</b> <span>Tap any marked tile</span>`; el.classList.remove('hidden'); el.classList.add('ask'); return; }
      if (s && this.mode === 'tile' && this.touchy() && myTurn() && !B.busy) { el.innerHTML = `<b>${esc(getAction(this.act).name)}</b> <span>Tap a tile to aim</span><div class="goR"><button type="button" id="tNo">Cancel</button></div>`; el.classList.remove('hidden'); el.classList.add('go'); $('#tNo').onclick = () => { SFX.play('click'); this.cancel(); }; return; }
      el.classList.add('hidden'); return;
    }
    const u = unitAt(h[0], h[1]);
    let html = this.mode === 'tile' && B.sel && myTurn() ? Play.blastInfo(B.sel, this.act, h[0], h[1]) : '';
    if (html) { /* the blast card replaces the rest */ } else if (u && (u.team === mySide() || B.visU.has(u.id))) {
      if (u.team === 'e') {
        const d = ENEMIES[u.kind];
        html = `<b class="ec">${esc(u.name)}</b> <span>${u.hp}/${u.maxHp} HP${u.armor ? ` · ${u.armor} armor` : ''}${u.def ? ` · ${u.def} def` : ''}${u.shield > 0 ? ` · shield ${u.shield}` : ''}</span>${u.traits ? `<br><span class="warnT">${u.traits.map(t => `${ELITE[t].name}: ${ELITE[t].desc}`).join(' ')}</span>` : ''}<p>${esc(d.desc)}</p>`;
      } else html = `<b>${esc(u.name)}</b> <span>${u.hp}/${u.maxHp} HP</span>`;
    } else {
      const t = tile(h[0], h[1]);
      if (t.o) { const o = OBJ[t.o]; html = o.water ? '<b>Water</b> <span>Impassable · flyers cross it</span>' : `<b>${o.name}</b> <span>${o.cover === 2 ? 'Full cover' : 'Half cover'}${o.vault ? ' · can vault' : ''}${o.explosive ? ' · explosive' : ''}${o.los ? ' · blocks sight' : ''}${o.hp <= 2 ? ' · breaks easily' : ''}</span>`; }
      else if (t.bridge) html = '<b>Bridge</b> <span>No cover</span>';
      if (t.e) html += (html ? '<br>' : '') + `<b>${t.stair ? 'Stairs' : 'High ground'}</b> <span>+15 aim shooting down · +3 sight${t.stair ? ' · climb here' : ''}</span>`;
      if (this.mode === 'move' || this.mode === 'breach') {
        const RG = this.getReach(); const b = RG && RG.band[I(h[0], h[1])];
        if (b) {
          const th = this.threats(h[0], h[1]); const fl = th.filter(x => !x.melee && x.cov === 0).length, see = th.filter(x => !x.melee).length, reach = th.filter(x => x.melee).length;
          const risk = !th.length ? '<span class="good">No visible enemy can hit you here</span>' : `<span class="${fl ? 'ec' : 'warnT'}">${see ? `${see} can shoot you${fl ? ` · ${fl} flank${fl === 1 ? 's' : ''} you` : ''}` : ''}${see && reach ? ' · ' : ''}${reach ? `${reach} can reach you` : ''}</span>`;
          const ow = this.owRisk(buildPath(RG.R0, I(h[0], h[1])));
          const owT = ow.length ? `<br><span class="ec">Walks into ${ow.length} reaction shot${ow.length > 1 ? 's' : ''} on the way (${ow.map(w => w.hit + '%').join(', ')})</span>` : '';
          html = `<b>${this.mode === 'breach' ? 'Breach' : b === 1 ? 'Move' : 'Dash'}</b> <span>${this.mode === 'breach' || b === 1 ? '1 action' : '2 actions'}</span><br>${risk}${owT}` + (html ? '<br>' + html : '');
        }
      }
    }
    if (!html) { el.classList.add('hidden'); return; }
    const go = this.pending === h[0] + ',' + h[1] && this.touchy();
    el.innerHTML = html + (go ? `<div class="goR"><button type="button" class="pri" id="tGo">${this.goText()}</button><button type="button" id="tNo">Cancel</button></div>` : ''); el.classList.toggle('go', go); el.classList.remove('hidden');
    if (go) { $('#tGo').onclick = () => this.go(); $('#tNo').onclick = () => { SFX.play('click'); const m = this.mode; this.pending = null; if (m === 'move') { this.hover = null; this.hoverInfo(); } else this.cancel(); }; }
  },
  // which visible enemies could shoot (and at what odds) or reach the selected soldier if it stood on (x, y)
  threats(x, y) {
    const u = B && B.sel; if (!u || mySide() === 'e') return [];
    const key = x + ',' + y + ':' + B.ver + ':' + u.id; if (this._thk === key) return this._th;
    const ghost = { ...u, x, y, st: {} }; const out = [];
    for (const e of B.units) {
      if (e.team !== 'e' || !e.alive || e.gone || e.structure || !e.weapon || !B.visU.has(e.id)) continue;
      const d = dist(e.x, e.y, x, y);
      if (e.weapon.melee) { if (d <= e.mob * (e.kind === 'ravager' ? 2 : 1) + 1.5) out.push({ e, melee: true, cov: 0, hit: 0 }); continue; }
      if (d > sightOf(e) || !losTiles(e.x, e.y, x, y)) continue;
      out.push({ e, cov: coverAt(x, y, e.x, e.y), hit: hitInfo(e, ghost).hit });
    }
    out.sort((a, b) => b.hit - a.hit);
    this._thk = key; this._th = out; return out;
  },
  // visible enemies on overwatch (and any suppressor) that would fire as the selected soldier walks this path
  owRisk(path) {
    const u = B && B.sel; if (!u || !path || !path.length || mySide() === 'e') return [];
    const key = path.map(p => p[0] + ',' + p[1]).join(';') + ':' + B.ver + ':' + u.id; if (this._owk === key) return this._ow;
    const out = []; const done = new Set();
    if (u.st.suppressed) { const s = byId(u.st.suppressed); if (s && s.alive && !s.gone && s.ammo > 0) { const g = { ...u, x: path[0][0], y: path[0][1], st: {} }; done.add(s.id); out.push({ o: s, x: g.x, y: g.y, s: 0, sup: true, hit: hitInfo(s, g, { reaction: true }).hit }); } }
    const ows = B.units.filter(o => o.team === 'e' && o.alive && !o.gone && o.active && o.st.overwatch > 0 && o.ammo > 0 && o.weapon && !o.weapon.melee && B.visU.has(o.id) && !done.has(o.id));
    for (let s = 0; s < path.length && ows.some(o => !done.has(o.id)); s++) {
      const [x, y] = path[s]; const g = { ...u, x, y, st: {} };
      for (const o of ows) { if (done.has(o.id) || !canSee(o, g)) continue; done.add(o.id); out.push({ o, x, y, s, hit: hitInfo(o, g, { reaction: true }).hit }); }
    }
    this._owk = key; this._ow = out; return out;
  },
  toggleFF() {
    FFW = FFW > 1 ? 1 : 3; SFX.play('click');
    const b = $('#tFF'); if (b) { b.classList.toggle('on', FFW > 1); b.innerHTML = (FFW > 1 ? 'Fast-forward on' : 'Fast-forward') + ' <kbd>Space</kbd>'; }
  },
  getReach() {
    const u = B.sel; if (!u || u.ap <= 0 || u.mob <= 0 || u.captive || u.st.snared > 0) return null;
    const breach = this.mode === 'breach';
    const key = u.id + ':' + u.x + ',' + u.y + ':' + u.ap + ':' + B.ver + ':' + breach;
    if (this.rkey === key) return this.rg;
    const lim1 = breach ? u.mob * 2 : u.mob, lim2 = breach ? u.mob * 2 : u.mob * Math.min(2, u.ap);
    const R0 = reach(u, lim2); const band = new Int8Array(B.W * B.H); const tiles = [];
    for (let i = 0; i < band.length; i++) {
      const c = R0.cost[i]; if (!isFinite(c) || c <= 0) continue;
      const x = i % B.W, y = (i / B.W) | 0; if (!canStandR(R0, x, y)) continue;
      band[i] = c <= lim1 + 1e-6 ? 1 : 2; tiles.push(i);
    }
    this.rg = { R0, band, tiles }; this.rkey = key; return this.rg;
  },
  // phones: the turn buttons ride just above the panels, however tall those are
  hudLift() { requestAnimationFrame(() => { const b = $('#tBottom'), t = $('#scr-tac'), h = b.offsetHeight; if (h) t.style.setProperty('--hud', h + 14 + 'px'); }); },
  select(u, instant) {
    if (!u) return;
    B.sel = u; this.mode = 'move'; this.act = null; this.targets = []; this.rkey = ''; this.pending = null; this.armed = null; if (this.touchy()) { this.hover = null; this.hoverInfo(); }
    R.focus(u.x, u.y, instant); this.refresh();
  },
  cycleUnit(d) {
    const ps = sideUnits().filter(p => p.ap > 0); if (!ps.length) return;
    let i = ps.indexOf(B.sel); i = (i + d + ps.length) % ps.length; this.select(ps[i]); SFX.play('sel'); Tut.ev('sel');
  },
  cancel(silent) {
    this.mode = 'move'; this.act = null; this.targets = []; this.pending = null; this.armed = null; $('#tTarget').classList.add('hidden'); this.noGo();
    if (!silent && B) this.refresh();
  },
  click(x, y, touch) {
    if (!B || B.busy || B.over || !myTurn()) return;
    const key = x + ',' + y; const confirmTap = () => { if (!touch || !Settings.confirmTouch) return true; if (this.pending === key) { this.pending = null; return true; } this.pending = key; return false; };
    const u = unitAt(x, y); const visible = u && (u.team === mySide() || B.visU.has(u.id));
    if (this.mode === 'target') {
      if (visible) {
        const k = this.targets.indexOf(u);
        if (k >= 0) { if (k === this.ti) this.confirm(); else this.setTarget(k); return; }
        if (u.team === mySide() && !u.captive && !u.structure) { this.select(u); return; }
      }
      return;
    }
    if (this.mode === 'tile') { const A = getAction(this.act); if (A.validTile(B.sel, x, y)) { if (confirmTap()) runAction(B.sel, this.act, { x, y }); else if (!this.touchy()) this.hint('Tap the same tile again to confirm'); } else { this.pending = null; this.hint('Can’t target that tile'); } return; }
    if (visible && u.team === mySide() && !u.captive && !u.structure) { if (u !== B.sel) { this.select(u); SFX.play('sel'); Tut.ev('sel'); } return; }
    if (visible && u.team !== mySide()) {
      const s = B.sel; const fid = this.fireId(s); const FA = getAction(fid);
      if (s && s.ap > 0 && s.weapon) { const why = FA.check.call(FA, s); if (!why && FA.targets.call(FA, s).includes(u)) this.beginTarget(fid, u); else if (why) this.hint(why); else this.hint('No line of sight to that target'); }
      return;
    }
    const s = B.sel; if (!s || s.ap <= 0) return;
    if (inb(x, y) && tile(x, y).o && OBJ[tile(x, y).o].explosive && s.kind === 'soldier' && !ACT.detonate.check(s) && ACT.detonate.validTile(s, x, y)) { this.useAction('detonate'); this.hint('Click it again to shoot it'); this.hoverInfo(); return; }
    if (s.st.snared > 0) { this.hint('Snared: this soldier cannot move this turn'); return; }
    const RG = this.getReach(); if (!RG || !RG.band[I(x, y)]) { this.pending = null; return; }
    if (!confirmTap()) { if (this.touchy()) return; const b = RG.band[I(x, y)]; const ow = this.owRisk(buildPath(RG.R0, I(x, y))); const warn = ow.length ? `${ow.length} reaction shot${ow.length > 1 ? 's' : ''} on this path! ` : ''; this.hint(warn + (this.mode === 'breach' ? 'Tap again to Breach here' : b === 1 ? 'Tap again to move here (1 action)' : 'Tap again to dash here (2 actions)')); return; }
    this.movedOnce = true; playerMove(s, x, y, this.mode === 'breach');
  },
  fireId(s) { return mySide() === 'e' ? (s && s.weapon && s.weapon.melee ? 'c:strike' : 'c:fire') : 'fire'; },
  useAction(id, fromKey) {
    const s = B.sel; if (!s || B.busy || B.over || !myTurn()) return;
    const A = getAction(id); if (!A) return;
    const why = A.check ? A.check.call(A, s) : null;
    if (why) { SFX.play('deny'); this.hint(why); return; }
    if (s.ap < (A.ap || 1)) { this.hint('Not enough actions'); return; }
    if (A.cd && s.cd[id] > 0) { this.hint(`Cooling down: ${s.cd[id]} turn${s.cd[id] > 1 ? 's' : ''}`); return; }
    SFX.play('click');
    if (A.type === 'self' && A.ends && Settings.confirmTouch && this.lastPtr && this.lastPtr !== 'mouse' && !fromKey && this.armed !== id) { this.armed = id; this.hint(`${A.name}: ${actionDesc(id, s)} Tap again to confirm.`); this.refresh(); return; }
    this.armed = null;
    if (A.type === 'self') runAction(s, id, null);
    else if (A.type === 'enemy' || A.type === 'ally') this.beginTarget(id);
    else if (A.type === 'tile') { this.mode = 'tile'; this.act = id; if (this.touchy()) { this.hover = null; this.pending = null; $('#tipCard').classList.add('hidden'); } else this.hint('Choose a tile · right-click or Esc to cancel'); this.refresh(); }
    else if (A.type === 'move') { this.mode = this.mode === 'breach' ? 'move' : 'breach'; this.act = id; this.rkey = ''; this.hint('Breach: pick any tile in range for one action'); this.refresh(); }
  },
  beginTarget(id, pref) {
    const s = B.sel; const A = getAction(id);
    const ts = A.targets.call(A, s); if (!ts.length) return;
    this.mode = 'target'; this.act = id; this.targets = ts; this.ti = Math.max(0, pref ? ts.indexOf(pref) : 0);
    this.setTarget(this.ti);
  },
  setTarget(k) {
    this.ti = k; const t = this.targets[k]; if (!t) return;
    SFX.play('lock'); R.focusBetween(B.sel, t); this.renderTarget(); this.refresh(true);
  },
  cycleTarget(d) { if (!this.targets.length) return; this.setTarget((this.ti + d + this.targets.length) % this.targets.length); },
  confirm() { if (this.mode !== 'target') return; const t = this.targets[this.ti]; if (!t) return; runAction(B.sel, this.act, t); },
  renderTarget() {
    this._pv = null; const el = $('#tTarget'); const s = B.sel, t = this.targets[this.ti]; const A = getAction(this.act);
    if (!t) { el.classList.add('hidden'); return; }
    const p = A.preview ? A.preview.call(A, s, t) : {};
    let html = `<div class="tgTop">${actionIcon(this.act, s, { s: 38 })}<div class="tgHead"><span>${esc(A.name)}</span><b class="${t.team === 'e' ? 'ec' : 'pc'}">${esc(t.name)}</b><small>${t.hp}/${t.maxHp} HP${t.armor ? ' · ' + t.armor + ' armor' : ''}</small></div></div>`;
    if (p.hit !== undefined) {
      const mn = Play.eff(t, p.dmin), mx = Play.eff(t, p.dmax), kc = t.team !== s.team ? Math.round(p.hit * killChance({ cdmg: 0, crit: 0, ...p }, t)) : 0; this._pv = { id: t.id, min: mn, max: mx };
      if (t.team !== s.team) html += `<div class="tgKill ${kc >= 90 ? 'sure' : kc > 0 ? 'some' : ''}">${kc >= 100 ? 'Certain kill' : kc > 0 ? `${kc}% chance to kill` : `Leaves it at ${Math.max(1, t.hp - mx)}–${Math.max(1, t.hp - mn)} HP on a hit`}</div>`;
      html += `<div class="tgBig"><div><b>${p.hit}%</b><span>to hit</span></div><div><b>${p.crit || 0}%</b><span>critical</span></div><div><b>${p.dmin}${p.dmax !== p.dmin ? '–' + p.dmax : ''}</b><span>damage</span></div></div>`;
      if (p.P) html += `<ul class="tgList">${p.P.map(([l, v]) => `<li><span>${esc(l)}</span><b class="${v >= 0 ? 'pos' : 'neg'}">${l === 'Aim' ? v : signed(v)}</b></li>`).join('')}</ul>`;
      if (p.CP && p.CP.length && p.crit > 0) html += `<div class="tgCrit">Crit: ${p.CP.map(([l, v]) => `${esc(l)} ${signed(v)}`).join(' · ')}</div>`;
    }
    if (p.note) html += `<p class="tgNote">${esc(p.note)}</p>`;
    html += `<div class="tgBtns"><button id="tgPrev" title="Previous target">‹</button><button id="tgOk" class="pri">Confirm <kbd>Enter</kbd></button><button id="tgNext" title="Next target">›</button><button id="tgNo">Cancel</button></div>`;
    el.innerHTML = html; el.classList.remove('hidden');
    $('#tgOk').onclick = () => this.confirm(); $('#tgNo').onclick = () => this.cancel();
    $('#tgPrev').onclick = () => this.cycleTarget(-1); $('#tgNext').onclick = () => this.cycleTarget(1);
  },
  key(e) {
    if (!this.active()) return;
    if (Game.modalOpen()) return;
    const k = e.key.toLowerCase();
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    this.keys[k] = true;
    if ((k === ' ' || k === 'f') && B.turn === 'e') { e.preventDefault(); if (!e.repeat) this.toggleFF(); return; }
    if (k === 'escape') { if (this.mode !== 'move') this.cancel(); else this.menu(); }
    else if (k === 'tab') { e.preventDefault(); if (this.mode === 'target') this.cycleTarget(e.shiftKey ? -1 : 1); else this.cycleUnit(e.shiftKey ? -1 : 1); }
    else if (k === 'enter' || k === ' ') { if (this.mode === 'target') { e.preventDefault(); this.confirm(); } }
    else if (this.mode === 'target' && (k === 'arrowleft' || k === 'arrowright')) { e.preventDefault(); this.cycleTarget(k === 'arrowleft' ? -1 : 1); }
    else if (k === 'e' && !e.repeat) this.endTurn();
    else if ((k === 'q' || k === 'r') && L3.live()) { if (!e.repeat) L3.turn(k === 'q' ? 1 : -1); }
    else if (k === 'c' && B.sel) R.focus(B.sel.x, B.sel.y);
    else if (k === 'h' || k === '?') Game.help();
    else if (/^[0-9]$/.test(k) && !e.repeat) { const n = k === '0' ? 9 : +k - 1; const b = this.actList[n]; if (b) this.useAction(b, true); }
    else if (k === '=' || k === '+') R.zoomAt(R.w / 2, R.h / 2, 1.15);
    else if (k === '-') R.zoomAt(R.w / 2, R.h / 2, 1 / 1.15);
  },
  endTurn() {
    if (!B || B.busy || B.over || !myTurn()) return;
    const left = sideUnits().some(p => p.ap > 0);
    if (left && performance.now() - this.endArm > 2500) { this.endArm = performance.now(); this.hint('Some units can still act. Press End turn again to confirm.'); return; }
    this.endArm = 0; if (B.turn === 'e' && B.mission.remote) { this.cancel(true); choirEnd(); checkMission(); if (!B.over) Remote.handOff('p'); } else if (B.turn === 'e' && B.choirDone) { this.cancel(true); B.choirDone(); } else endPlayerTurn();
  },
  maybeAutoEnd() {
    if (!Settings.autoEnd || !B || B.over || B.turn !== 'p' || B.busy) return;
    if (players().some(p => p.ap > 0)) return;
    clearTimeout(this.autoT);
    this.autoT = setTimeout(() => { if (B && !B.busy && !B.over && B.turn === 'p' && !players().some(p => p.ap > 0)) endPlayerTurn(); }, typeof Undo !== 'undefined' && Undo.can() ? 1700 : 650);
  },
  hint(t) { const el = $('#tHint'), hv = $('#tHover'); el.textContent = t; el.style.marginBottom = innerWidth < 701 && hv.offsetHeight ? hv.offsetHeight + 10 + 'px' : ''; el.classList.add('on'); clearTimeout(this._ht); this._ht = setTimeout(() => el.classList.remove('on'), 2400); },
  banner(title, sub, cls = '', dur = 1500) {
    const el = $('#tBanner'); el.className = 'on ' + cls; SFX.play('whoosh', { vol: 0.7 }); $('.bT', el).textContent = title; $('.bS', el).textContent = sub || '';
    clearTimeout(this._bt); this._bt = setTimeout(() => { el.className = cls; }, dur / gameSpeed());
  },
  menu() {
    if (!B) return;
    const sq = B.units.filter(u => u.kind === 'soldier'); const alive = sq.filter(u => u.alive && !u.gone).length;
    Game.modal(`<h2>Mission paused</h2><p class="mut">${esc(B.mission.name)} · ${MISSION_TYPES[B.mission.type].name} · ${BIOME_NAMES[B.mission.biome]} · round ${B.round}</p>
      <div class="pstats"><div><span>Squad standing</span><b>${alive}/${sq.length}</b></div><div><span>Choir killed</span><b>${B.kills}</b></div><div><span>Map</span><b>${B.W}×${B.H}</b></div></div>
      <h3>Objectives</h3><ul class="pobj">${objectiveLines().map(l => `<li class="${l.done ? 'done' : ''}">${esc(l.t)}</li>`).join('')}</ul>
      <div class="col"><button class="pri" data-x="close">Resume</button>
        <div class="col2"><button data-x="guide">Field guide</button><button data-x="help">How to play</button><button data-x="settings">Settings</button><button data-x="fs">Fullscreen</button></div>
        <div class="col2"><button data-x="fb">Send feedback</button><button data-x="report">Report a problem</button></div>
        ${!Game.skirmish && C && C.ironman ? '<button class="dangerBtn" disabled>Ironman: missions can’t be aborted</button>' : `<button data-x="abort" class="dangerBtn">${Game.skirmish ? 'Quit skirmish' : 'Abort mission'}</button>`}</div>`, {
      close: () => Game.closeModal(),
      guide: () => Game.viewModal('guide'), help: () => Game.viewModal('help'), settings: () => Game.viewModal('settings'),
      report: () => Report.dialog(), fb: () => Feed.form(),
      fs: () => { Game.fullscreen(); Game.closeModal(); },
      abort: () => Game.confirm(Game.skirmish ? 'Quit this skirmish?' : 'Abort the mission? The squad extracts, but the operation fails and the Chorus grows.', () => { Game.closeModal(); endBattle(false, 'Mission aborted.', { abort: true }); }),
    });
  },

  // ----- HUD rendering -----
  refresh(keepTarget) {
    if (!B) return;
    const m = B.mission;
    $('#tmName').textContent = m.name;
    $('#tmObj').innerHTML = (mySide() === 'e' ? [{ t: 'Wipe out the Bulwark squad', done: false }, { t: `${players().filter(p => p.kind === 'soldier').length} soldiers left`, done: false, dim: true }] : objectiveLines()).map(l => `<div class="ob ${l.done ? 'done' : ''} ${l.dim ? 'dim' : ''}"><i></i>${esc(l.t)}</div>`).join('');
    const tl = B.timer && !B.relayDead ? Math.max(0, B.timer - B.round + 1) : 0;
    $('#tmTurn').textContent = B.over ? 'Mission over' : B.turn === 'p' ? `Round ${B.round} · ${B.pvp ? 'Bulwark player' : 'Your turn'}` : `Round ${B.round} · ${B.pvp ? 'Choir player' : 'Choir turn'}`;
    const wxT = [B.weather && B.weather !== 'clear' ? `${WEATHER[B.weather].name} · sight −${Math.abs(WEATHER[B.weather].sight)}` : '', B.powerCut ? 'Power cut indoors' : ''].filter(Boolean).join(' · ');
    $('#tmTimer').textContent = tl ? `${tl} turn${tl === 1 ? '' : 's'} until broadcast${wxT ? ' · ' + wxT : ''}` : wxT;
    if (innerWidth >= 701) { const th = $('#tTop').offsetHeight || 0; if (th) { $('#tSquad').style.top = (th + 8) + 'px'; $('#tZoom').style.top = (th + 20) + 'px'; $('#tSquad').style.maxHeight = Math.max(140, innerHeight - th - 8 - ($('#tBottom').offsetHeight || 150) - 28) + 'px'; } }
    $('#tmTimer').className = tl && tl <= 3 ? 'warnT' : '';
    const resPct = B.contact || m.type === 'final' ? Math.min(100, (B.res / B.resMax) * 100) : 0;
    $('#tmRes').style.width = (B.drop ? 100 : resPct) + '%';
    $('#tmResN').textContent = B.drop ? 'Drop incoming' : B.contact || m.type === 'final' ? `${B.res}/${B.resMax}` : 'Dormant';
    // squad cards
    const sq = mySide() === 'e' ? B.units.filter(u => u.team === 'e' && !u.structure && (u.alive || u.deathT)) : B.units.filter(u => u.team === 'p' && u.kind !== 'core' && (u.kind !== 'vip' || !u.captive));
    $('#tSquad').innerHTML = sq.map(u => {
      const cls = u.kind === 'soldier' ? CLASSES[u.cls] : null;
      const st = !u.alive ? 'KIA' : u.gone ? 'Evacuated' : '';
      return `<button class="sqc ${B.sel === u ? 'sel' : ''} ${!u.alive ? 'dead' : ''} ${u.gone ? 'gone' : ''}" data-id="${u.id}" style="--cc:${cls ? cls.color : u.team === 'e' ? (ENEMIES[u.kind] || {}).color || '#c88cff' : u.kind === 'vip' ? '#ffd24f' : '#3fd0c0'}">
        <span class="sqn">${esc(u.short)}</span><span class="sqr">${cls ? RANK_SHORT[u.rank] + ' ' + cls.name : u.team === 'e' ? (u.herald ? 'Herald' : u.elite ? 'Elite' : 'Choir') : u.kind === 'vip' ? 'Contact' : u.kind === 'truck' ? 'Convoy' : u.kind === 'drone' ? 'Drone' : 'Turret'}</span>
        ${st ? `<span class="sqs">${st}</span>` : `<span class="hpb"><i style="width:${(u.hp / u.maxHp) * 100}%"></i></span><span class="aps">${'<b></b>'.repeat(Math.max(0, myTurn() ? u.ap : 0))}</span>`}
      </button>`;
    }).join('');
    $$('#tSquad .sqc').forEach(b => b.onclick = () => { const u = byId(+b.dataset.id); if (u && u.alive && !u.gone && myTurn() && !B.busy) { this.select(u); SFX.play('sel'); Tut.ev('sel'); } });
    // selected unit panel
    const u = B.sel; const up = $('#tUnit'), ap = $('#tActs');
    if (u && u.alive && !u.gone && myTurn() && !B.over) {
      const cls = u.kind === 'soldier' ? CLASSES[u.cls] : null;
      const sts = [];
      if (u.st.shaken > 0) sts.push('Shaken −15 aim'); if (u.st.burn > 0) sts.push('Burning'); if (u.st.overwatch) sts.push('Overwatch'); if (u.st.hunker) sts.push('Hunkered'); if (u.carry) sts.push('Carrying cache'); if (u.st.breach) sts.push('Breach +15 aim'); if (u.st.snared > 0) sts.push('Snared: cannot move'); if (u.st.poison > 0) sts.push('Poisoned −10 aim');
      up.innerHTML = `<div class="un" style="--cc:${cls ? cls.color : '#3fd0c0'}"><b>${esc(u.name)}</b><span>${cls ? RANKS[u.rank] + ' · ' + cls.name : u.team === 'e' ? esc(ENEMIES[u.kind] ? ENEMIES[u.kind].name : 'Choir') + (u.traits ? ' · ' + u.traits.map(t => ELITE[t].name).join(', ') : '') : u.kind === 'vip' ? 'Resistance contact' : u.kind === 'truck' ? 'Supply truck · reach the evac zone' : u.kind === 'drone' ? 'Scout drone · flies and spots for the squad' : 'Sentry turret'}</span></div>
        <div class="ust"><span>HP <b>${u.hp}/${u.maxHp}</b></span>${u.armor ? `<span>Armor <b>${u.armor}</b></span>` : ''}<span>Aim <b>${u.aim}</b></span><span>Move <b>${u.mob}</b></span>${u.weapon && u.maxAmmo < 90 ? `<span>Ammo <b>${u.ammo}/${u.maxAmmo}</b></span>` : ''}</div>
        <div class="uw">${esc(u.weapon ? u.weapon.name : '')}${sts.length ? ' · <em>' + sts.join(' · ') + '</em>' : ''}</div>`;
      const ids = u.team === 'e' ? choirActionsFor(u) : actionsFor(u); this.actList = ids;
      ap.innerHTML = ids.map((id, i) => {
        const A = getAction(id); const why = A.check ? A.check.call(A, u) : null; const cdv = A.cd && u.cd[id] > 0 ? u.cd[id] : 0;
        const ch = A.charge ? u.charges[A.charge] : id === 'medkit' ? medCharges(u) : null;
        const dis = !!why || cdv > 0 || u.ap < (A.ap || 1) || B.busy;
        const sub = cdv ? `Cooldown ${cdv}` : ch !== null && ch !== undefined ? `${ch} left` : A.sub || '';
        const on = (this.act === id && this.mode !== 'move') || (id === 'breach' && this.mode === 'breach') || this.armed === id;
        const ends = A.ends && !(A.noEnd && A.noEnd(u));
        return `<button class="ab ${dis ? 'dis' : ''} ${on ? 'on' : ''} ${typeof Pad !== 'undefined' && Pad.on && i === (this.padAct || 0) % ids.length ? 'padSel' : ''}" data-id="${id}" data-tip="${esc((why ? why + ' — ' : '') + actionDesc(id, u))}"><kbd>${i < 9 ? i + 1 : i === 9 ? 0 : ''}</kbd>${actionIcon(id, u, { s: 32 })}<span class="an">${esc(A.name)}</span><span class="as">${esc(sub)}${ends && !cdv && !/turn/i.test(sub) ? ' · ends turn' : ''}</span></button>`;
      }).join('');
      $$('#tActs .ab').forEach(b => { b.onclick = () => this.useAction(b.dataset.id); });
      up.classList.remove('hidden'); ap.classList.remove('hidden');
    } else { up.classList.add('hidden'); ap.classList.add('hidden'); this.actList = []; }
    // enemy heads
    const vis = B.units.filter(e => e.team !== mySide() && e.alive && !e.gone && B.visU.has(e.id));
    const fid = this.fireId(u); const FA = getAction(fid);
    const canFire = u && u.alive && myTurn() && u.weapon && !FA.check.call(FA, u);
    const ft = canFire ? FA.targets.call(FA, u) : [];
    $('#tHeads').innerHTML = vis.map(e => {
      const can = ft.includes(e); const h = can ? hitInfo(u, e, shotOpts(u, e)).hit : null;
      const sel = this.mode === 'target' && this.targets[this.ti] === e;
      return `<button class="hd ${can ? '' : 'no'} ${sel ? 'sel' : ''}" data-id="${e.id}" style="--ec:${ENEMIES[e.kind] ? ENEMIES[e.kind].color : '#4fb3ff'}"><span class="hn">${can && Play.lethal(e, hitInfo(u, e, shotOpts(u, e))) ? '<i class="lethal" title="A hit kills"></i>' : ''}${esc(e.short)}</span><span class="hh">${h !== null ? h + '%' : '—'}</span></button>`;
    }).join('');
    $$('#tHeads .hd').forEach(b => b.onclick = () => {
      const e = byId(+b.dataset.id); if (!e) return;
      if (this.mode === 'target' && this.targets.includes(e)) { this.setTarget(this.targets.indexOf(e)); return; }
      if (ft.includes(e)) this.beginTarget(fid, e); else R.focus(e.x, e.y);
    });
    if (this.mode === 'target' && !keepTarget) this.renderTarget();
    if (this.mode !== 'target') $('#tTarget').classList.add('hidden');
    $('#tEnd').disabled = !myTurn() || B.busy || B.over;
    $('#scr-tac').classList.toggle('eturn', B.turn === 'e' && !myTurn());
    $('#scr-tac').classList.toggle('choirSide', mySide() === 'e');
    $('#scr-tac').classList.toggle('targeting', this.mode === 'target');
    $('#scr-tac').classList.toggle('night', !!B.night);
    $('#tFF').classList.toggle('on', FFW > 1);
    const mini = $('#tMini'); if (mini && innerWidth >= 701) { mini.style.bottom = ''; if (!mini.classList.contains('hidden')) { const mb = mini.getBoundingClientRect(), tb = $('#tBottom').getBoundingClientRect(); if (tb.height && mb.bottom > tb.top && mb.left < tb.right && mb.right > tb.left) mini.style.bottom = Math.round(innerHeight - tb.top + 8) + 'px'; } }
    if (innerWidth < 701) this.hudLift(); if (!this.hover || $('#tHover').classList.contains('ask')) this.hoverInfo();
    const hb = $('#tBoss'), hh = B.herald;
    if (hh && hh.alive && B.visU.has(hh.id) && !B.heraldSeen) { B.heraldSeen = true; Voice.say('herald', B.sel, true); }
    if (hh && hh.alive && (B.visU.has(hh.id) || B.contact)) { hb.innerHTML = `<div class="bbN"><b>${esc(hh.name)}</b><span>${(hh.traits || []).map(t => ELITE[t].name).join(' · ')}${hh.shield > 0 ? ` · shield ${hh.shield}` : ''}</span></div><div class="bbM"><i style="width:${Math.max(0, hh.hp) / hh.maxHp * 100}%"></i></div><small>${Math.max(0, hh.hp)} / ${hh.maxHp}${hh.armor ? ` · ${hh.armor} armor` : ''}</small>`; hb.classList.remove('hidden'); }
    else hb.classList.add('hidden');
    if (Tut.on) Tut.check();
    Music.feel(); if (typeof RESOLVE !== 'undefined') { const rs = $('#tResolve'); rs.innerHTML = RESOLVE.html(); rs.classList.toggle('hidden', !rs.innerHTML); $$('[data-pow]', rs).forEach(b => b.onclick = () => RESOLVE.use(b.dataset.pow)); $('#tUndo').classList.toggle('hidden', !Undo.can()); $('#tOwAll').classList.toggle('hidden', !(B.turn === 'p' && !B.pvp && !B.busy && !B.over && !B.mission.training && this.mode === 'move' && sideUnits().some(p => p.ap > 0 && p.weapon))); }
    if (this.logDirty) { this.logDirty = false; $('#tLog').innerHTML = B.logs.slice(-6).map(l => `<div class="${l.cls || ''}">${esc(l.msg)}</div>`).join(''); }
  },
};
function actionDesc(id, u) {
  if (id.startsWith('g:')) return ITEMS[id.slice(2)].desc;
  const base = {
    fire: 'Shoot a visible enemy. Hit chance depends on aim, range, cover and defense.',
    overwatch: 'Watch the area and fire at the first enemy that moves in your sight (−15 aim).',
    hunker: 'Brace behind cover: +30 defense and immune to critical hits until your next turn.',
    reload: 'Refill your magazine.',
    medkit: u.perks && u.perks.has('aid_protocol') ? 'Heal an ally up to 6 tiles away.' : 'Heal yourself or an adjacent ally.',
    recover: 'Take the data cache. Evacuate with it or clear the area.',
    sidearm: 'Fire your pistol. Weaker than your main weapon, but it uses no ammo and does not end your turn.', blade: 'Strike an enemy next to you with your blade. Ignores cover.', shock: 'Stun an enemy next to the drone: it loses its next turn. Once per mission.',
    'c:fire': 'Shoot a soldier this unit can see.', 'c:strike': 'Attack a soldier next to this unit.', 'c:ow': 'Fire at the first soldier that moves in sight.',
    'c:reload': 'Refill this unit\'s ammo.', 'c:hunker': 'Brace behind cover: +30 defense until the next Choir turn.', 'c:auto': 'Let this unit act on its own, using its special abilities. Only before it has acted.',
    evac: 'Leave the battlefield. Evacuated soldiers are safe.',
  };
  if (base[id]) return base[id];
  return PERKS[id] ? PERKS[id].desc : '';
}
