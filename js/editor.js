'use strict';
// ---------- Map and scenario editor: draw a battlefield from above, place Choir groups, play it or share it by QR code ----------
const EDIT_OBJ = { '#': 'wall', w: 'window', p: 'thinwall', l: 'lowwall', s: 'sandbag', c: 'crate', b: 'barrel', k: 'container', v: 'car', t: 'tree', r: 'rock', o: 'stone', x: 'barricade', C: 'crystal', S: 'shard', h: 'hay', f: 'fence', q: 'console', '~': 'water' };
const EDIT_COL = { '#': '#1d2226', w: '#8fc7e0', p: '#c4ad7f', l: '#a9b0b3', s: '#9a8a63', c: '#8a6a40', b: '#b83a2a', k: '#2b6e74', v: '#2f4e7d', t: '#3a6b3a', r: '#6b6a66', o: '#8a877f', x: '#565f63', C: '#8a4fd0', S: '#a07ad8', h: '#c7a24e', f: '#7a5a3a', q: '#2e3940', '~': '#1e4a5c' };
const EDIT_TOOLS = [
  ['erase', 'Erase', '.'], ['wall', 'Wall', '#'], ['window', 'Window', 'w'], ['thinwall', 'Thin wall', 'p'], ['lowwall', 'Low wall', 'l'], ['sandbag', 'Sandbags', 's'],
  ['crate', 'Crate', 'c'], ['barrel', 'Fuel drum', 'b'], ['container', 'Container', 'k'], ['car', 'Vehicle', 'v'], ['tree', 'Tree', 't'], ['rock', 'Rock', 'r'],
  ['stone', 'Boulder', 'o'], ['crystal', 'Crystal', 'C'], ['water', 'Water', '~'],
  ['ground', 'Plain ground', 'T.'], ['indoor', 'Indoor floor', 'Ti'], ['raised', 'Raised ground', 'T^'], ['stairs', 'Stairs', 'T='], ['loft', 'Raised indoor', 'Tm'],
  ['pod', 'Choir group', 'P'], ['obj', 'Objective', 'O'], ['evac', 'Evac zone', 'E'],
];
const POD_PRESETS = [
  ['Thralls', ['thrall', 'thrall', 'thrall']], ['Drones', ['gnat', 'gnat']], ['Lurkers', ['lurker', 'lurker']], ['Mixed patrol', ['thrall', 'lurker', 'gnat']],
  ['Wardens', ['warden', 'warden', 'shardling']], ['Shrike team', ['shrike', 'lurker', 'weaver']], ['Choir priests', ['cantor', 'wraith']],
  ['Heavy', ['colossus', 'thrall', 'thrall']], ['Brood', ['matron', 'shardling', 'shardling']], ['Sirens', ['siren', 'ravager']],
];
const MAP_TYPES = ['purge', 'recover', 'sabotage', 'rescue', 'hunt'];
const MAPS_KEY = 'bulwark_maps';

function blankScenario(size = 32, biome = 'urban') { return { v: 1, id: Date.now().toString(36), name: 'New scenario', biome, size, type: 'purge', f: 5, night: false, weather: 'clear', squad: 6, objs: '.'.repeat(size * size), terr: '.'.repeat(size * size), pods: [], obj: null, evac: null }; }
function needsObjective(t) { return ['recover', 'sabotage', 'rescue', 'hunt'].includes(t); }
function needsEvac(t) { return ['recover', 'sabotage', 'rescue', 'hunt'].includes(t); }
function inSpawnZone(sc, x, y) { return x >= sc.size - 8 && y >= sc.size - 8; }

// turn a scenario into the same structure genMap returns
function buildCustomMap(sc) {
  const S = sc.size, W = S, H = S; const bio = BIOMES[sc.biome] || BIOMES.urban;
  const tiles = []; for (let i = 0; i < W * H; i++) tiles.push({ f: bio.base, v: ri(0, 2), o: null, hp: 0, inside: false, mark: 0, scorch: 0, rubble: null, e: 0, stair: false });
  const at = (x, y) => tiles[y * W + x], ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  for (let i = 0; i < W * H; i++) {
    const t = tiles[i], tc = sc.terr[i] || '.', oc = sc.objs[i] || '.';
    if (tc === 'i' || tc === 'm') { t.inside = true; t.f = bio.inside; }
    if (tc === '^' || tc === '=' || tc === 'm') t.e = 1; if (tc === '=') t.stair = true;
    if (EDIT_OBJ[oc]) { t.o = EDIT_OBJ[oc]; if (oc === '~') { t.f = 'dirt'; t.e = 0; t.stair = false; } }
  }
  const scx = W - 4, scy = H - 4;
  for (let y = H - 8; y < H; y++) for (let x = W - 8; x < W; x++) { const t = at(x, y); t.o = null; t.e = 0; t.stair = false; }
  for (const t of tiles) if (t.o) t.hp = OBJ[t.o].hp;
  // connectivity: carve a way through anything that walls off open ground from the squad
  const passable = (x, y) => { const o = at(x, y).o; return !o || OBJ[o].vault; };
  for (let iter = 0; iter < 60; iter++) {
    const seen = new Uint8Array(W * H); const q = [[scx, scy]]; seen[scy * W + scx] = 1;
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (ok(nx, ny) && !seen[ny * W + nx] && passable(nx, ny) && (at(nx, ny).e === at(x, y).e || at(nx, ny).stair || at(x, y).stair)) { seen[ny * W + nx] = 1; q.push([nx, ny]); } } }
    let ux = -1, uy = -1; for (let i = 0; i < W * H; i++) if (!seen[i] && !tiles[i].o) { ux = i % W; uy = (i / W) | 0; break; }
    if (ux < 0) break;
    let x = ux, y = uy;
    for (let s = 0; s < W + H; s++) {
      if (seen[y * W + x] && !(x === ux && y === uy)) break;
      const o = at(x, y).o; if (o && !OBJ[o].vault) { if (OBJ[o].water) { at(x, y).f = 'wood'; at(x, y).bridge = 3; } else at(x, y).rubble = 'wall'; at(x, y).o = null; }
      const dx = scx - x, dy = scy - y; let nx = x, ny = y; if (Math.abs(dx) >= Math.abs(dy)) nx += Math.sign(dx); else ny += Math.sign(dy);
      if (at(nx, ny).e !== at(x, y).e && !at(nx, ny).stair && !at(x, y).stair) { const hi = at(nx, ny).e > at(x, y).e ? at(nx, ny) : at(x, y); hi.stair = true; if (hi.o && !OBJ[hi.o].vault) hi.o = null; }
      x = nx; y = ny;
    }
  }
  const open = (x, y) => ok(x, y) && !at(x, y).o;
  const spawnTiles = []; for (let y = H - 7; y < H - 1; y++) for (let x = W - 7; x < W - 1; x++) if (open(x, y)) spawnTiles.push([x, y]);
  spawnTiles.sort((a, b) => dist(a[0], a[1], scx, scy) - dist(b[0], b[1], scx, scy));
  const farOpen = minD => { for (let k = 0; k < 400; k++) { const x = ri(1, W - 2), y = ri(1, H - 2); if (open(x, y) && dist(x, y, scx, scy) > minD) return { x, y }; } return { x: 3, y: 3 }; };
  let objective = needsObjective(sc.type) ? (sc.obj ? { ...sc.obj } : farOpen(S * 0.6)) : null;
  if (objective) at(objective.x, objective.y).o = null;
  let evac = needsEvac(sc.type) ? (sc.evac ? { ...sc.evac } : farOpen(S * 0.3)) : null;
  if (evac) for (let y = evac.y - 1; y <= evac.y + 1; y++) for (let x = evac.x - 1; x <= evac.x + 1; x++) if (ok(x, y)) { if (at(x, y).o && !OBJ[at(x, y).o].water) at(x, y).rubble = at(x, y).o; if (!at(x, y).o || !OBJ[at(x, y).o].water) at(x, y).o = null; }
  const pods = sc.pods.length ? sc.pods : [{ x: Math.floor(S * 0.3), y: Math.floor(S * 0.3), k: ['thrall', 'thrall'] }];
  return { W, H, tiles, spawnTiles, objective, evac, podSpots: pods.map(p => [p.x, p.y]), customPods: pods, heart: null, core: null, spawn: { x: scx, y: scy } };
}

const Scenarios = {
  all() { try { const a = JSON.parse(localStorage.getItem(MAPS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
  save(sc) { const a = this.all().filter(x => x.id !== sc.id); a.unshift(sc); try { localStorage.setItem(MAPS_KEY, JSON.stringify(a.slice(0, 16))); } catch (e) { Game.toast('Storage is full: delete an old scenario'); } },
  remove(id) { try { localStorage.setItem(MAPS_KEY, JSON.stringify(this.all().filter(x => x.id !== id))); } catch (e) { /* ignore */ } },
  valid(sc) { return sc && sc.v === 1 && typeof sc.objs === 'string' && typeof sc.terr === 'string' && sc.objs.length === sc.size * sc.size && sc.terr.length === sc.size * sc.size && Array.isArray(sc.pods) && BIOMES[sc.biome] && MAP_TYPES.includes(sc.type); },
  async pack(sc) { const c = await SaveCode.pack(JSON.stringify(sc)); return 'BWMAP1:' + c.slice(c.indexOf(':') + 1); },
  async unpack(text) {
    const t = String(text || '').trim(); const k = t.indexOf('BWMAP1:'); if (k < 0) throw new Error('not a map code');
    const code = decodeURIComponent(t.slice(k + 7)).split(/[\s&#]/)[0];
    const sc = JSON.parse(await SaveCode.unpack('BULWARK2:' + code)); if (!this.valid(sc)) throw new Error('bad map'); sc.id = Date.now().toString(36); return sc;
  },
  async share(sc) {
    const code = await this.pack(sc); const web = /^https?:$/.test(location.protocol) && window.self === window.top;
    const link = web ? `${location.origin}${location.pathname}#map=${code}` : code;
    Game.modal(`<h2>Share “${esc(sc.name)}”</h2><p class="mut">Scan the QR code with the other device, or copy the code and paste it into Map editor → Import there.</p>
      <div class="qrBox"><canvas id="mapQR" aria-label="QR code of this scenario"></canvas><p id="mapQRMsg" class="mut"></p></div>
      <details class="codeBox"><summary>Show the code</summary><textarea readonly rows="4" id="mapCode">${esc(code)}</textarea></details>
      <div class="row"><button data-x="copy">Copy code</button><button class="pri" data-x="close">Done</button></div>`, {
      close: () => Game.closeModal(),
      copy: () => { try { navigator.clipboard.writeText(code).then(() => Game.toast('Code copied')); } catch (e) { $('.codeBox').open = true; $('#mapCode').select(); } },
    });
    const q = QR.make(link, link.length < 1100 ? 'M' : 'L');
    if (q) { QR.draw($('#mapQR'), q, 420); $('#mapQRMsg').textContent = web ? 'The camera opens a link that adds this scenario to Bulwark.' : 'Scanning copies the code.'; }
    else { $('#mapQR').remove(); $('#mapQRMsg').textContent = 'Too big for one QR code: copy the code instead.'; }
  },
};

const Editor = {
  sc: null, tool: 'wall', preset: 3, cell: 14, painting: false,
  open(sc) {
    this.sc = JSON.parse(JSON.stringify(sc || blankScenario())); Game.screen('edit');
    const cv = $('#edCv'); this.cv = cv;
    if (!this._bound) {
      this._bound = true;
      cv.addEventListener('pointerdown', e => { e.preventDefault(); this.painting = true; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } this.at(e, true); });
      cv.addEventListener('pointermove', e => { if (this.painting) this.at(e, false); });
      const stop = () => { if (this.painting) { this.painting = false; this.autosave(); this.check(); } };
      cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);
      $('#edBack').onclick = () => { this.autosave(); Game.menu(); Menu.open('editor'); };
      $('#edPlay').onclick = () => { this.autosave(); Game.startCustom(this.sc); };
      $('#edShare').onclick = () => { this.autosave(); Scenarios.share(this.sc); };
      $('#edRand').onclick = () => Game.confirm('Replace this map with a random one for its terrain and size? You can edit it afterwards.', () => { Game.closeModal(); this.randomize(); });
      $('#edClear').onclick = () => Game.confirm('Clear the whole map?', () => { Game.closeModal(); const n = this.sc.size * this.sc.size; Object.assign(this.sc, { objs: '.'.repeat(n), terr: '.'.repeat(n), pods: [], obj: null, evac: null }); this.draw(); this.autosave(); this.check(); });
      $('#edName').oninput = e => { this.sc.name = e.target.value.slice(0, 40) || 'Scenario'; };
      $('#edZin').onclick = () => { this.cell = Math.min(30, this.cell + 3); this.draw(); };
      $('#edZout').onclick = () => { this.cell = Math.max(6, this.cell - 3); this.draw(); };
      window.addEventListener('resize', () => { if (Game.cur === 'edit') this.fit(); });
    }
    $('#edName').value = this.sc.name; this.fit(); this.palette(); this.props(); this.check();
  },
  fit() { const wrap = $('#edWrap'); const room = Math.min(wrap.clientWidth || 600, (wrap.clientHeight || 600)) - 8; this.cell = clamp(Math.floor(room / this.sc.size), 6, 30); this.draw(); },
  palette() {
    $('#edPal').innerHTML = EDIT_TOOLS.map(([id, name, code]) => `<button type="button" class="edTool ${this.tool === id ? 'on' : ''}" data-tool="${id}"><i style="--c:${EDIT_COL[code] || (code === 'T^' ? '#8a9a7a' : code === 'T=' ? '#ffd27a' : code === 'Ti' ? '#676c6b' : code === 'Tm' ? '#8a7a62' : code === 'P' ? '#ff4d5e' : code === 'O' ? '#ffd24f' : code === 'E' ? '#5fd38a' : '#3a4a44')}"></i>${esc(name)}</button>`).join('')
      + `<label class="edPreset">Choir group<select id="edPreset">${POD_PRESETS.map(([n, ks], i) => `<option value="${i}" ${i === this.preset ? 'selected' : ''}>${esc(n)} (${ks.length})</option>`).join('')}</select></label>`;
    $$('[data-tool]', $('#edPal')).forEach(b => b.onclick = () => { this.tool = b.dataset.tool; this.palette(); });
    $('#edPreset').onchange = e => { this.preset = +e.target.value; this.tool = 'pod'; this.palette(); };
  },
  props() {
    const sc = this.sc; const segE = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-ek="${k}" data-ev="${v}" class="${String(sc[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    $('#edProps').innerHTML = `<div class="fld"><span>Operation</span>${segE('type', MAP_TYPES.map(t => [t, MISSION_TYPES[t].name]))}</div>
      <div class="fld"><span>Terrain</span>${segE('biome', Object.entries(BIOME_NAMES).filter(([b]) => b !== 'spire'))}</div>
      <div class="fld"><span>Size</span>${segE('size', [[24, '24'], [32, '32'], [40, '40'], [48, '48']])}</div>
      <div class="fld"><span>Threat</span>${segE('f', [[2, 'Early war'], [5, 'Mid war'], [8, 'Late war']])}</div>
      <div class="fld"><span>Time and weather</span>${segE('night', [['false', 'Day'], ['true', 'Night']])}${segE('weather', [['clear', 'Clear'], ['rain', 'Rain'], ['fog', 'Fog'], ['sand', 'Sandstorm']])}</div>
      <div class="fld"><span>Squad</span>${segE('squad', [[4, '4'], [5, '5'], [6, '6']])}</div>`;
    $$('[data-ek]', $('#edProps')).forEach(b => b.onclick = () => {
      const k = b.dataset.ek; let v = b.dataset.ev; if (['size', 'f', 'squad'].includes(k)) v = +v; if (k === 'night') v = v === 'true';
      if (k === 'size' && v !== sc.size) { Game.confirm('Changing the size clears the map. Go ahead?', () => { Game.closeModal(); const n = v * v; Object.assign(sc, { size: v, objs: '.'.repeat(n), terr: '.'.repeat(n), pods: [], obj: null, evac: null }); this.props(); this.fit(); this.autosave(); this.check(); }); return; }
      sc[k] = v; this.props(); this.draw(); this.autosave(); this.check();
    });
  },
  at(e, first) {
    const r = this.cv.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / this.cell), y = Math.floor((e.clientY - r.top) / this.cell);
    const sc = this.sc, S = sc.size; if (x < 0 || y < 0 || x >= S || y >= S) return;
    const t = EDIT_TOOLS.find(q => q[0] === this.tool); const code = t[2]; const i = y * S + x;
    if (inSpawnZone(sc, x, y) && code !== 'E') { if (first) this.msg('The bottom-right corner is where the squad starts. Keep it clear.'); return; }
    const setAt = (str, ch) => str.slice(0, i) + ch + str.slice(i + 1);
    if (code === 'P') { if (!first) return; const k = sc.pods.findIndex(p => p.x === x && p.y === y); if (k >= 0) sc.pods.splice(k, 1); else if (sc.pods.length < 12) sc.pods.push({ x, y, k: POD_PRESETS[this.preset][1].slice() }); else this.msg('Twelve Choir groups at most.'); }
    else if (code === 'O') { if (!first) return; sc.obj = sc.obj && sc.obj.x === x && sc.obj.y === y ? null : { x, y }; sc.objs = setAt(sc.objs, '.'); }
    else if (code === 'E') { if (!first) return; sc.evac = sc.evac && sc.evac.x === x && sc.evac.y === y ? null : { x: clamp(x, 1, S - 2), y: clamp(y, 1, S - 2) }; }
    else if (code[0] === 'T') { sc.terr = setAt(sc.terr, code[1]); if (code[1] === '.' && sc.objs[i] === '~') sc.objs = setAt(sc.objs, '.'); }
    else { sc.objs = setAt(sc.objs, code); if (code === '~') sc.terr = setAt(sc.terr, '.'); }
    this.draw();
  },
  draw() {
    const sc = this.sc, S = sc.size, cs = this.cell, d = Math.min(2, window.devicePixelRatio || 1), cv = this.cv;
    cv.width = S * cs * d; cv.height = S * cs * d; cv.style.width = S * cs + 'px'; cv.style.height = S * cs + 'px';
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    const bio = BIOMES[sc.biome] || BIOMES.urban; const base = FLOORS[bio.base][0], inside = FLOORS[bio.inside][0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, tc = sc.terr[i], oc = sc.objs[i];
      c.fillStyle = tc === 'i' || tc === 'm' ? inside : base; c.fillRect(x * cs, y * cs, cs, cs);
      if (tc === '^' || tc === '=' || tc === 'm') { c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x * cs, y * cs, cs, cs); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.strokeRect(x * cs + 0.5, y * cs + 0.5, cs - 1, cs - 1); }
      if (tc === '=') { c.strokeStyle = '#ffd27a'; c.lineWidth = 1.5; c.beginPath(); for (let k = 1; k < 4; k++) { c.moveTo(x * cs + 2, y * cs + k * cs / 4); c.lineTo(x * cs + cs - 2, y * cs + k * cs / 4); } c.stroke(); }
      if (EDIT_OBJ[oc]) { c.fillStyle = EDIT_COL[oc]; const round = 'tbrocCS'.includes(oc); if (round) { c.beginPath(); c.arc(x * cs + cs / 2, y * cs + cs / 2, cs * 0.4, 0, TAU); c.fill(); } else c.fillRect(x * cs + 1, y * cs + 1, cs - 2, cs - 2); }
    }
    c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 1; c.beginPath(); for (let k = 0; k <= S; k++) { c.moveTo(k * cs + 0.5, 0); c.lineTo(k * cs + 0.5, S * cs); c.moveTo(0, k * cs + 0.5); c.lineTo(S * cs, k * cs + 0.5); } c.stroke();
    c.fillStyle = 'rgba(255,106,61,0.22)'; c.fillRect((S - 8) * cs, (S - 8) * cs, 8 * cs, 8 * cs); c.strokeStyle = '#ff6a3d'; c.lineWidth = 2; c.strokeRect((S - 8) * cs + 1, (S - 8) * cs + 1, 8 * cs - 2, 8 * cs - 2);
    c.font = `700 ${Math.max(9, cs * 0.75)}px "Chakra Petch", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffb199'; c.fillText('SQUAD', (S - 4) * cs, (S - 4) * cs);
    if (sc.evac) { c.strokeStyle = '#5fd38a'; c.lineWidth = 2.5; c.strokeRect((sc.evac.x - 1) * cs + 1, (sc.evac.y - 1) * cs + 1, 3 * cs - 2, 3 * cs - 2); c.fillStyle = 'rgba(95,211,138,0.18)'; c.fillRect((sc.evac.x - 1) * cs, (sc.evac.y - 1) * cs, 3 * cs, 3 * cs); }
    if (sc.obj) { c.fillStyle = '#ffd24f'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr2 = (k % 2 ? 0.2 : 0.48) * cs; c.lineTo(sc.obj.x * cs + cs / 2 + Math.cos(a) * rr2, sc.obj.y * cs + cs / 2 + Math.sin(a) * rr2); } c.closePath(); c.fill(); }
    for (const p of sc.pods) { c.fillStyle = '#ff4d5e'; c.beginPath(); c.arc(p.x * cs + cs / 2, p.y * cs + cs / 2, cs * 0.48, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.fillText(String(p.k.length), p.x * cs + cs / 2, p.y * cs + cs / 2 + 1); }
  },
  msg(t) { const m = $('#edMsg'); m.textContent = t; m.classList.add('on'); clearTimeout(this._mt); this._mt = setTimeout(() => m.classList.remove('on'), 2600); },
  check() {
    const sc = this.sc; const notes = [];
    if (!sc.pods.length) notes.push('No Choir groups yet: one will be added for you.');
    if (needsObjective(sc.type) && !sc.obj) notes.push(`${MISSION_TYPES[sc.type].name} needs an objective: one will be placed far from the squad.`);
    if (needsEvac(sc.type) && !sc.evac) notes.push('No evac zone: one will be placed for you.');
    const m = buildCustomMap(sc); let cut = 0; for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i].rubble === 'wall' && (sc.objs[i] !== '.' && sc.objs[i] !== undefined) && EDIT_OBJ[sc.objs[i]] && !OBJ[EDIT_OBJ[sc.objs[i]]].vault) cut++;
    if (cut) notes.push(`${cut} blocking tile${cut > 1 ? 's' : ''} will be opened so every open tile can be reached.`);
    $('#edNotes').innerHTML = notes.map(n => `<li>${esc(n)}</li>`).join('') || '<li class="good">Ready to play.</li>';
  },
  autosave() { if (this.sc) Scenarios.save(this.sc); },
  randomize() {
    const sc = this.sc; const m = genMap({ size: sc.size, biome: sc.biome, type: sc.type, pods: Math.max(2, Math.round(sc.size * sc.size / 420)) });
    const inv = {}; for (const k in EDIT_OBJ) inv[EDIT_OBJ[k]] = k;
    let objs = '', terr = '';
    for (const t of m.tiles) { objs += t.o && inv[t.o] ? inv[t.o] : '.'; terr += t.e ? (t.stair ? '=' : t.inside ? 'm' : '^') : t.inside ? 'i' : '.'; }
    Object.assign(sc, { objs, terr, pods: m.podSpots.map(([x, y]) => ({ x, y, k: pick(POD_PRESETS.slice(0, sc.f >= 8 ? 10 : sc.f >= 5 ? 7 : 4))[1].slice() })), obj: m.objective, evac: m.evac });
    this.draw(); this.autosave(); this.check();
  },
};
