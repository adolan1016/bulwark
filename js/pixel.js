'use strict';
// ---------- Pixel look: Phaser draws the battlefield as detailed isometric pixel art ----------
// The classic canvas (#cv) stays on top with a clear background, so move ranges, aim lines, rings, bars,
// effects and every control work exactly as before. Phaser draws the ground, cover, units, fog, glow and night light.
// The art is rebuilt from the classic drawings as pixel art: hard edges, one fixed palette, ordered dithering, outlines.

// ~100 colours in ramps: slate greys, warm browns, greens, blues, Bulwark rust/orange, reds, golds, Choir violets, teal, skin
const PX_PAL = [
  '#07090b', '#0f1417', '#182024', '#222c31', '#2d393f', '#3a474e', '#48565d', '#58666d', '#6a777d', '#7e8a8f', '#939ea2', '#aab3b6', '#c3cacc', '#dde2e2', '#f4f6f2',
  '#1e1712', '#2e231a', '#3f3024', '#523f2f', '#67503b', '#7d6448', '#957a57', '#ad9269', '#c5ab80', '#dcc69c', '#efe0bd',
  '#132016', '#1b2e1e', '#243d27', '#2f4f31', '#3b623b', '#4a7646', '#5d8b50', '#76a05d', '#93b56d', '#4a4a2a', '#646238', '#7e7a48', '#9a9460',
  '#0c1d28', '#132c3b', '#1b3e51', '#255267', '#33697f', '#4a8399', '#6aa0b4', '#93c0cf', '#3a8fd6', '#4fb3ff', '#8fd0ff',
  '#2e110b', '#4d1b10', '#702814', '#96361a', '#bd4a22', '#e2622e', '#ff8a4a', '#ffb37a',
  '#3f0d12', '#6a1820', '#992530', '#c8363f', '#ef5560', '#ff8d94',
  '#5c4512', '#8a6a1e', '#b8902c', '#dfb442', '#ffd86a', '#fff0a8',
  '#150b22', '#24123a', '#361b57', '#4b2677', '#633399', '#7d42b8', '#9a58d4', '#b97aee', '#d6a6ff', '#efd4ff', '#7a2a6a', '#b8449a', '#e070c8',
  '#0f3a34', '#1d5e54', '#2f8a7a', '#4cb8a3', '#7fe0c8', '#5a8a22', '#86c23a', '#b8f070',
  '#3c2418', '#5e3a26', '#8a5a3c', '#b07a54', '#d6a07a', '#f0c8a0',
];
const PXQ = {
  pal: null, cache: null,
  BAYER: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  init() {
    if (this.pal) return;
    this.pal = PX_PAL.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    this.cache = new Uint8Array(32768 * 16).fill(255);
  },
  nearest(r, g, b) {
    const P = this.pal; let best = 0, bd = 1e12;
    for (let i = 0; i < P.length; i++) { const p = P[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b; const d = dr * dr * 3 + dg * dg * 4 + db * db * 2; if (d < bd) { bd = d; best = i; } }
    return best;
  },
};
// turn a smooth drawing into pixel art, in place: hard alpha, palette colours with ordered dithering, optional dark outline
function pxPixelize(cv, o = {}) {
  PXQ.init();
  const x0 = Math.max(0, Math.floor(o.x || 0)), y0 = Math.max(0, Math.floor(o.y || 0));
  const W = Math.min(cv.width - x0, Math.ceil(o.w || cv.width)), H = Math.min(cv.height - y0, Math.ceil(o.h || cv.height));
  if (W <= 0 || H <= 0) return;
  const g = cv.getContext('2d'); const img = g.getImageData(x0, y0, W, H), d = img.data;
  const P = PXQ.pal, cache = PXQ.cache, BY = PXQ.BAYER, S = o.dither ?? 26, cut = o.cut ?? 120;
  for (let y = 0; y < H; y++) {
    const row = ((y + y0) & 3) * 4;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < cut) { d[i + 3] = 0; continue; }
      const lv = BY[row + ((x + x0) & 3)];
      const r5 = d[i] >> 3, g5 = d[i + 1] >> 3, b5 = d[i + 2] >> 3;
      const key = ((r5 << 10) | (g5 << 5) | b5) * 16 + lv;
      let p = cache[key];
      if (p === 255) { const off = ((lv + 0.5) / 16 - 0.5) * S; p = cache[key] = PXQ.nearest((r5 << 3) + 4 + off, (g5 << 3) + 4 + off, (b5 << 3) + 4 + off); }
      const c = P[p]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  if (o.outline) {
    const a = new Uint8Array(W * H); for (let k = 0; k < W * H; k++) a[k] = d[k * 4 + 3] ? 1 : 0;
    const oc = P[0];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x; if (a[k]) continue;
      if ((x > 0 && a[k - 1]) || (x < W - 1 && a[k + 1]) || (y > 0 && a[k - W]) || (y < H - 1 && a[k + W])) { const i = k * 4; d[i] = oc[0]; d[i + 1] = oc[1]; d[i + 2] = oc[2]; d[i + 3] = 255; }
    }
  }
  g.putImageData(img, x0, y0);
}
// a canvas texture drawn by fn(g, w, h), pixel by pixel when fn returns per-pixel colours
function pxCanvas(w, h, fn) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d'), w, h); return cv; }

// A stand-in for a 2D canvas context that draws into a Phaser Graphics object, so the classic overlay code
// (move ranges, paths, aim lines, rings, markers) can draw inside the Phaser world, under cover and units.
const pxColors = new Map();
function pxColor(v) {
  if (typeof v !== 'string') return v && v.mid ? pxColor(v.mid) : [0xffffff, 1];
  let c = pxColors.get(v); if (c) return c;
  let m;
  if (v[0] === '#') { const h = v.length === 4 ? v.slice(1).split('').map(x => x + x).join('') : v.slice(1, 7); c = [parseInt(h, 16), 1]; }
  else if ((m = v.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)/))) c = [((+m[1] & 255) << 16) | ((+m[2] & 255) << 8) | (+m[3] & 255), m[4] === undefined ? 1 : +m[4]];
  else c = [0xffffff, 1];
  if (pxColors.size > 2000) pxColors.clear(); pxColors.set(v, c); return c;
}
const PXCtx = {
  g: null, ox: 0, oy: 0, stack: [], subs: [], cur: null, _fs: [0xffffff, 1], _ss: [0xffffff, 1], lineWidth: 1, dash: null, lineDashOffset: 0, globalAlpha: 1, globalCompositeOperation: 'source-over',
  begin(g) { this.g = g; this.ox = this.oy = 0; this.stack.length = 0; this.subs = []; this.cur = null; this.globalAlpha = 1; this.lineWidth = 1; this.dash = null; this.lineDashOffset = 0; return this; },
  set fillStyle(v) { this._fs = pxColor(v); }, get fillStyle() { return '#ffffff'; },
  set strokeStyle(v) { this._ss = pxColor(v); }, get strokeStyle() { return '#ffffff'; },
  save() { this.stack.push([this.ox, this.oy, this.globalAlpha, this.lineWidth, this.dash, this.lineDashOffset, this._fs, this._ss]); },
  restore() { const s = this.stack.pop(); if (s) [this.ox, this.oy, this.globalAlpha, this.lineWidth, this.dash, this.lineDashOffset, this._fs, this._ss] = s; },
  translate(x, y) { this.ox += x; this.oy += y; },
  setTransform() {}, scale() {}, rotate() {}, setLineDash(a) { this.dash = a && a.length ? a : null; },
  createRadialGradient() { return { stops: [], addColorStop(o, c) { this.stops.push(c); this.mid = this.stops[0]; } }; },
  createLinearGradient() { return this.createRadialGradient(); },
  beginPath() { this.subs = []; this.cur = null; },
  moveTo(x, y) { this.cur = [{ x: x + this.ox, y: y + this.oy }]; this.subs.push(this.cur); },
  lineTo(x, y) { if (!this.cur) return this.moveTo(x, y); this.cur.push({ x: x + this.ox, y: y + this.oy }); },
  closePath() { if (this.cur) this.cur.closed = true; },
  quadraticCurveTo(cx, cy, x, y) {
    if (!this.cur) this.moveTo(cx, cy); const p = this.cur[this.cur.length - 1], ax = p.x - this.ox, ay = p.y - this.oy;
    for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; this.lineTo(u * u * ax + 2 * u * t * cx + t * t * x, u * u * ay + 2 * u * t * cy + t * t * y); }
  },
  ellipse(x, y, rx, ry, rot = 0, a0 = 0, a1 = TAU) {
    const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / TAU * 28)), cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry; const px = x + ex * cr - ey * sr, py = y + ex * sr + ey * cr; if (i === 0 && !this.cur) this.moveTo(px, py); else this.lineTo(px, py); }
  },
  arc(x, y, r, a0, a1) { this.ellipse(x, y, r, r, 0, a0, a1); },
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); },
  fill() { const [c, a] = this._fs; this.g.fillStyle(c, a * this.globalAlpha); for (const s of this.subs) if (s.length >= 3) this.g.fillPoints(s, true); },
  fillRect(x, y, w, h) { const [c, a] = this._fs; this.g.fillStyle(c, a * this.globalAlpha); this.g.fillRect(x + this.ox, y + this.oy, w, h); },
  stroke() {
    const [c, a] = this._ss; this.g.lineStyle(this.lineWidth, c, a * this.globalAlpha);
    for (const s of this.subs) {
      if (s.length < 2) continue; const pts = s.closed ? [...s, s[0]] : s;
      if (!this.dash) { this.g.strokePoints(pts, false); continue; }
      // dashes: walk the line, drawing every other stretch of the pattern
      const D = this.dash, tot = D.reduce((p, q) => p + q, 0); let pos = ((-this.lineDashOffset % tot) + tot) % tot;
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i], len = Math.hypot(q.x - p.x, q.y - p.y); let d = 0;
        while (d < len) {
          let acc = 0, k = 0; while (acc + D[k % D.length] <= pos) { acc += D[k % D.length]; k++; }
          const left = acc + D[k % D.length] - pos, step = Math.min(left, len - d);
          if (!(k & 1)) { const t0 = d / len, t1 = (d + step) / len; this.g.lineBetween(p.x + (q.x - p.x) * t0, p.y + (q.y - p.y) * t0, p.x + (q.x - p.x) * t1, p.y + (q.y - p.y) * t1); }
          d += step; pos = (pos + step) % tot;
        }
      }
    }
  },
};

const PX = {
  game: null, scene: null, ready: false, on: false, failed: false,
  need: { floor: true, fog: true }, used: new Map(), frameN: 0,
  wanted() { if (Settings.look !== 'pixel' || this.failed) return false; if (typeof Phaser !== 'undefined') return true; this.fetch(); return false; },
  // the pixel engine is a big download, so only players who choose this look get it; Classic stands in until it arrives
  getting: false,
  fetch() {
    if (this.getting) return; this.getting = true; const s = document.createElement('script'); s.src = 'js/phaser.js';
    s.onload = () => { this.getting = false; if (Settings.look === 'pixel') this.settingChanged(); };
    s.onerror = () => { this.getting = false; s.remove(); if (typeof Game !== 'undefined') Game.toast('The Pixel look did not download. Showing Classic for now.'); };
    document.head.append(s);
  },
  // drawing through Phaser right now (the classic canvas then draws only overlays)
  live() { return this.on && this.ready && !!this.floorImg; },

  boot() {
    if (this.game || typeof Phaser === 'undefined' || this.failed) return;
    try {
      const d = R.dpr;
      this.game = new Phaser.Game({
        type: Phaser.AUTO, parent: 'pxWrap', backgroundColor: '#070b0d', pixelArt: true, antialias: false, roundPixels: true,
        banner: false, audio: { noAudio: true }, input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scale: { mode: Phaser.Scale.NONE, width: Math.round(R.w * d), height: Math.round(R.h * d), zoom: 1 / d },
        render: { powerPreference: 'high-performance' },
        scene: { key: 'px', create() { PX.onCreate(this); } },
      });
      // Bulwark's own loop steps Phaser right after the overlay is drawn, so the two never drift apart
      const stop = () => setTimeout(() => { try { this.game.loop.stop(); } catch (e) { /* ignore */ } }, 0);
      this.game.events.once('ready', stop); this.game.events.on('visible', stop);
    } catch (e) { console.error(e); this.failed = true; }
  },
  onCreate(s) {
    this.scene = s;
    this.world = s.add.layer(); this.ui = s.add.layer();
    this.uiCam = s.cameras.add(0, 0, s.scale.width, s.scale.height); this.uiCam.ignore(this.world); s.cameras.main.ignore(this.ui);
    this.makeBase();
    this.night = s.add.renderTexture(0, 0, s.scale.width, s.scale.height).setOrigin(0).setVisible(false); this.ui.add(this.night);
    this.lightImg = s.make.image({ key: 'pxLight', add: false });
    this.ready = true;
    if (this.on && B) this.build();
  },
  resize() {
    if (!this.game || !this.ready) return;
    const d = R.dpr, w = Math.round(R.w * d), h = Math.round(R.h * d);
    try { this.game.scale.resize(w, h); this.game.scale.setZoom(1 / d); this.uiCam.setSize(w, h); this.night.resize(w, h); } catch (e) { console.error(e); }
  },
  // called when a battle starts, and when the Look setting changes mid-battle
  newBattle() {
    this.on = this.wanted();
    const wrap = $('#pxWrap'); if (wrap) wrap.classList.toggle('hidden', !this.on);
    if (!this.on) { if (this.ready) this.clear(); return; }
    this.boot(); if (this.ready) this.build();
  },
  settingChanged() {
    if (!B || Game.cur !== 'tac') { this.on = this.wanted(); return; }
    const was = this.live(); this.newBattle();
    if (was && !this.live()) { R.floorDirty = true; R.fogDirty = true; }
  },
  clear() {
    if (!this.world) return;
    for (const c of this.world.getChildren().slice()) c.destroy();
    this.floorImg = null; this.gfx = null; this.objImgs = new Map(); this.unitObjs = new Map(); this.fogImgs = []; this.clouds = [];
    if (this.night) this.night.setVisible(false);
  },
  tex(key, make) {
    const T = this.scene.textures; this.used.set(key, this.frameN);
    if (!T.exists(key)) T.addCanvas(key, make());
    return key;
  },

  // ----- shared textures: glow, night light, unit shadow, fog, cloud shadow -----
  makeBase() {
    const T = this.scene.textures, BY = PXQ.BAYER;
    const radial = (n, steps) => pxCanvas(n, n, (g) => {
      const id = g.createImageData(n, n), d = id.data, c = n / 2;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const r = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c; const th = (BY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        let a = 0; for (const [rr, aa] of steps) if (r < rr + (th - 0.5) * 0.08) { a = aa; break; }
        const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a;
      }
      g.putImageData(id, 0, 0);
    });
    T.addCanvas('pxGlow', radial(64, [[0.3, 150], [0.55, 95], [0.78, 50], [1, 18]]));
    T.addCanvas('pxLight', radial(128, [[0.42, 255], [0.62, 200], [0.8, 130], [0.93, 60]]));
    const ell = (w, h, a) => pxCanvas(w, h, g => {
      const id = g.createImageData(w, h), d = id.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2); if (dx * dx + dy * dy > 1 || (x + y) & 1) continue; const i = (y * w + x) * 4; d[i + 3] = a; }
      g.putImageData(id, 0, 0);
    });
    T.addCanvas('pxShadow', ell(28, 14, 150)); T.addCanvas('pxShadowBig', ell(50, 24, 150));
    // fog: a checker of dark pixels (seen before) or three in four (never seen), on flat and raised tiles
    const fog = (raised, dense) => pxCanvas(HW * 2, HH * 2 + (raised ? EH : 0), g => {
      const w = HW * 2, h = HH * 2 + (raised ? EH : 0), id = g.createImageData(w, h), d = id.data;
      const inside = (x, y) => {
        const px = x + 0.5 - HW;
        if (!raised) { const py = y + 0.5 - HH; return Math.abs(px) / HW + Math.abs(py) / HH <= 1.02; }
        const top = y + 0.5 - HH, base = y + 0.5 - HH - EH; // diamond around (HW, HH) for the top, (HW, HH+EH) for the base
        return Math.abs(px) / HW + Math.abs(top) / HH <= 1.02 || Math.abs(px) / HW + Math.abs(base) / HH <= 1.02 || (Math.abs(px) <= HW && top >= 0 && base <= 0);
      };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!inside(x, y)) continue; const on = dense ? !((x & 1) && (y & 1)) : ((x + y) & 1) === 0; if (!on) continue;
        const i = (y * w + x) * 4; d[i] = 6; d[i + 1] = 10; d[i + 2] = 14; d[i + 3] = dense ? 225 : 200;
      }
      g.putImageData(id, 0, 0);
    });
    T.addCanvas('pxFogS', fog(false, false)); T.addCanvas('pxFogU', fog(false, true)); T.addCanvas('pxFogSe', fog(true, false)); T.addCanvas('pxFogUe', fog(true, true));
    T.addCanvas('pxCloud', pxCanvas(192, 96, g => {
      const id = g.createImageData(192, 96), d = id.data;
      for (let y = 0; y < 96; y++) for (let x = 0; x < 192; x++) { const r = Math.hypot((x - 96) / 96, (y - 48) / 48); const th = (BY[(y & 3) * 4 + (x & 3)] + 0.5) / 16; if (r > 0.95 || th > (1 - r) * 1.3) continue; const i = (y * 192 + x) * 4; d[i + 3] = 255; }
      g.putImageData(id, 0, 0);
    }));
  },

  // ----- a battle -----
  build() {
    const s = this.scene; this.clear();
    const W = R.floorCv.width, H = R.floorCv.height;
    if (s.textures.exists('pxFloor')) s.textures.remove('pxFloor');
    this.floorTex = s.textures.createCanvas('pxFloor', W, H);
    this.floorImg = s.add.image(-R.ox, -R.oy, 'pxFloor').setOrigin(0).setDepth(0); this.world.add(this.floorImg);
    this.fogImgs = new Array(B.tiles.length);
    for (let i = 0; i < B.tiles.length; i++) {
      const x = i % B.W, y = (i / B.W) | 0, t = B.tiles[i];
      const im = s.add.image((x - y) * HW, (x + y) * HH, 'pxFogS').setOrigin(0.5, t.e ? (HH + EH) / (HH * 2 + EH) : 0.5).setDepth(2 + (x + y) * 1e-4).setVisible(false);
      this.world.add(im); this.fogImgs[i] = im;
    }
    this.gfx = s.add.graphics().setDepth(5); this.world.add(this.gfx);
    if (!B.night) for (let i = 0; i < 4; i++) { const c = s.add.image(0, 0, 'pxCloud').setScale(3 + (i % 2)).setAlpha(0.09).setDepth(1).setTint(0x000000); this.world.add(c); this.clouds.push(c); }
    this.need.floor = true; this.need.fog = true;
  },
  patchFloor(cx, cy) {
    if (!this.live() || this.need.floor) return;
    const x = Math.round(cx - 40), y = Math.round(cy - 28), ctx = this.floorTex.getContext();
    ctx.clearRect(x, y, 80, 56); ctx.drawImage(R.floorCv, x, y, 80, 56, x, y, 80, 56);
    pxPixelize(this.floorTex.canvas, { x, y, w: 80, h: 56 }); this.floorTex.refresh();
  },
  objTex(t, x, y) {
    const o = t.o, v = t.v || 0, dmg = t.hp < OBJ[o].hp ? 1 : 0;
    return this.tex(`o|${o}|${v}|${dmg}|${B.mission.biome}`, () => pxCanvas(HW * 2 + 24, 124, g => {
      const [cx, cy] = iso(x, y); const keepT = R.t; R.t = 0;
      g.translate(HW + 12, 104); g.translate(-cx, -cy); R.drawObj(g, t, x, y, 1); R.t = keepT;
      pxPixelize(g.canvas, { outline: true });
    }));
  },
  unitTex(u, k, now) {
    const big = u.herald ? 1.3 : 1; let ph, tt, tag;
    if (u.moving) { ph = Math.floor(now / 110) & 3; tt = (ph * TAU / 4 - u.id) / 16; tag = 'm' + ph; }
    else if (['heart', 'relay', 'core', 'drone'].includes(u.kind)) { ph = Math.floor(now / 250) & 3; tt = ph * 0.4; tag = 's' + ph; }
    else { ph = Math.floor(((R.t * 2 + u.id) / TAU) * 2) & 1; tt = (ph * TAU / 2 + TAU * 8 - u.id) / 2; tag = 'i' + ph; }
    return this.tex('u|' + R.unitKey(u, k) + '|' + tag + '|' + big, () => pxCanvas(150, 190, g => {
      const keepT = R.t; R.t = tt; g.translate(75, 160); if (big !== 1) g.scale(big, big); R.drawBody(g, u, k); R.t = keepT;
      pxPixelize(g.canvas, { outline: true });
    }));
  },
  corpseTex(u) {
    return this.tex(`c|${u.kind}|${u.team}|${u.armorTier || 0}|${u.skin || ''}|${u.structure ? 1 : 0}`, () => pxCanvas(60, 30, g => { g.translate(30, 18); R.drawCorpse(g, u); pxPixelize(g.canvas, { cut: 70 }); }));
  },

  // ----- every frame -----
  step(now) {
    if (!this.on || !this.game || !this.ready || !B || Game.cur !== 'tac') return;
    if (!this.floorImg) this.build();
    try { this.update(now); this.game.step(now, Math.min(50, now - (this._last || now))); } catch (e) { console.error(e); this.failed = true; this.newBattle(); R.floorDirty = R.fogDirty = true; }
    this._last = now;
  },
  update(now) {
    const s = this.scene; this.frameN++;
    // the camera follows the classic one exactly (zoom, pan, shake)
    const d = R.dpr, z = R.zf || R.cam.z, cam = s.cameras.main;
    cam.setZoom(z * d); cam.centerOn(R.cam.x - (R.shx || 0) / z, R.cam.y - (R.shy || 0) / z);
    if (this.need.floor) {
      this.need.floor = false; const ctx = this.floorTex.getContext();
      ctx.clearRect(0, 0, this.floorTex.width, this.floorTex.height); ctx.drawImage(R.floorCv, 0, 0); pxPixelize(this.floorTex.canvas); this.floorTex.refresh();
    }
    if (this.need.fog) {
      this.need.fog = false;
      for (let i = 0; i < B.tiles.length; i++) { const im = this.fogImgs[i]; if (B.vis[i]) { im.setVisible(false); continue; } const e = B.tiles[i].e ? 'e' : ''; im.setTexture((B.seen[i] ? 'pxFogS' : 'pxFogU') + e).setVisible(true); }
    }
    this.syncObjects(); this.syncUnits(now); this.syncClouds(); this.syncNight();
    // move ranges, paths, aim lines, rings and markers: the classic overlay code, drawn under cover and units
    this.gfx.clear(); const cx = PXCtx.begin(this.gfx); R.drawWater(cx); R.drawOverlays(cx); R.drawSceneUI(cx);
    if (this.frameN % 240 === 0) this.purge();
  },
  gray(k) { const v = Math.max(0, Math.min(255, Math.round(k * 255))); return (v << 16) | (v << 8) | v; },
  syncObjects() {
    const s = this.scene, glowT = 0.5 + Math.sin(R.t * 2) * 0.15;
    const focus = []; for (const u of B.units) if (u.team === mySide() && u.alive && !u.gone) focus.push([u.x, u.y]);
    if (UI.hover && (UI.mode === 'move' || UI.mode === 'breach' || UI.mode === 'tile')) focus.push(UI.hover);
    for (let i = 0; i < B.tiles.length; i++) {
      const t = B.tiles[i]; let im = this.objImgs.get(i);
      if (!t.o || OBJ[t.o].flat) { if (im) { im.destroy(); if (im.glow) im.glow.destroy(); this.objImgs.delete(i); } continue; }
      const x = i % B.W, y = (i / B.W) | 0; const key = this.objTex(t, x, y);
      if (!im) { im = s.add.image(0, 0, key).setOrigin((HW + 12) / (HW * 2 + 24), 104 / 124); this.world.add(im); this.objImgs.set(i, im); }
      else if (im.texture.key !== key) im.setTexture(key);
      const [ix, iy] = iso(x, y); if (im.x !== ix || im.y !== iy) { im.setPosition(ix, iy); im.setDepth(10 + (x + y) * 10); }
      const k = B.vis[i] ? 1 : B.seen[i] ? 0.62 : 0.45; im.setTint(this.gray(k));
      let alpha = 1; const ob = OBJ[t.o];
      if (ob.h >= 26) for (const f of focus) { const dd = (x + y) - (f[0] + f[1]); if (dd >= 1 && dd <= 3 && Math.abs((x - y) - (f[0] - f[1])) <= 1) { alpha = 0.32; break; } }
      im.setAlpha(alpha);
      const glows = t.o === 'crystal' || t.o === 'shard' ? 0xb26cf0 : t.o === 'console' ? 0x50dcff : 0;
      if (glows && B.seen[i]) {
        if (!im.glow) { im.glow = s.add.image(ix, iy - (t.o === 'crystal' ? 34 : 18), 'pxGlow').setBlendMode(Phaser.BlendModes.ADD).setTint(glows).setDepth(10 + (x + y) * 10 - 1).setScale(t.o === 'crystal' ? 1.8 : 1); this.world.add(im.glow); }
        im.glow.setAlpha((B.vis[i] ? 0.55 : 0.25) * glowT * (B.night ? 1.6 : 1));
      } else if (im.glow) im.glow.setVisible(false);
    }
  },
  unitObj(u) {
    let o = this.unitObjs.get(u.id); if (o) return o;
    const s = this.scene;
    o = { img: s.add.image(0, 0, 'pxGlow').setOrigin(0.5, 160 / 190), sh: s.add.image(0, 0, u.big ? 'pxShadowBig' : 'pxShadow').setTint(0x000000), gl: null };
    this.world.add(o.sh); this.world.add(o.img);
    const glow = u.team === 'e' ? (ENEMIES[u.kind] && ENEMIES[u.kind].color) || '#b26cf0' : u.kind === 'heart' ? '#c070ff' : u.kind === 'relay' ? '#b26cf0' : u.kind === 'core' ? '#4fb3ff' : u.kind === 'drone' ? '#9fe870' : null;
    if (glow) { o.gl = s.add.image(0, 0, 'pxGlow').setBlendMode(Phaser.BlendModes.ADD).setTint(parseInt(glow.slice(1), 16)); this.world.add(o.gl); }
    this.unitObjs.set(u.id, o); return o;
  },
  syncUnits(now) {
    const seen = new Set();
    for (const u of B.units) {
      if (u.gone) continue;
      const vis = u.team === mySide() || B.visU.has(u.id) || (u.team === 'n' && B.vis[I(u.x, u.y)]) || (!u.alive && B.seen[I(u.x, u.y)]) || (u.structure && B.seen[I(u.x, u.y)]);
      if (!vis) continue;
      seen.add(u.id); const o = this.unitObj(u);
      let [ix, iy] = iso(u.rx, u.ry); const depth = 10 + (u.rx + u.ry) * 10 + (u.alive ? 3 : 1);
      if (u.kbT) { const a = (performance.now() - u.kbT) / 220; if (a < 1) { ix += u.kbx * (1 - a) * 5; iy += u.kby * (1 - a) * 2.5; } }
      o.img.setVisible(true).setPosition(ix, iy).setDepth(depth).setFlipX((u.face || 1) < 0).setRotation(0).setScale(1).setAlpha(1);
      if (!u.alive) {
        o.sh.setVisible(false); if (o.gl) o.gl.setVisible(false);
        const age = u.deathT ? (performance.now() - u.deathT) * gameSpeed() : 1e9;
        if (age < 700 && !Settings.reduceMotion && !u.structure) {
          const k = age / 700, e = u.team === 'e';
          o.img.setTexture(this.unitTex(u, 1, now)).setOrigin(0.5, 160 / 190).setAlpha(1 - k * (e ? 0.9 : 0.35)).setRotation((u.face || 1) * k * k * (e ? 0.35 : 1.25)).setScale(1, 1 - k * (e ? 0.5 : 0.15)).setPosition(ix, iy + k * (e ? 6 : 2));
          o.img.setTint(this.gray(1 - k * 0.4));
        } else { o.img.setTexture(this.corpseTex(u)).setOrigin(0.5, 0.6).setTint(this.gray(B.vis[I(u.x, u.y)] ? 1 : 0.6)); }
        continue;
      }
      o.img.setTexture(this.unitTex(u, 1, now)).setOrigin(0.5, 160 / 190);
      const hit = u.hitT && performance.now() - u.hitT < 160;
      if (hit) o.img.setTintFill(0xffffff); else o.img.setTint(0xffffff);
      o.sh.setVisible(true).setPosition(ix + 4, iy + 2).setDepth(depth - 0.5).setAlpha(0.9);
      if (o.gl) { const H = unitH(u); o.gl.setVisible(true).setPosition(ix, iy - H * 0.45).setDepth(depth - 0.4).setScale((u.big ? 2.2 : 1.3) * (u.herald ? 1.4 : 1)).setAlpha((0.32 + Math.sin(R.t * 3 + u.id) * 0.06) * (B.night ? 1.7 : 1)); }
    }
    for (const [id, o] of this.unitObjs) if (!seen.has(id)) { o.img.setVisible(false); o.sh.setVisible(false); if (o.gl) o.gl.setVisible(false); }
  },
  syncClouds() {
    if (!this.clouds.length) return; const off = Settings.reduceMotion || Settings.battery;
    const x0 = -B.H * HW - 700, span = (B.W + B.H) * HW + 1400, Hh = (B.W + B.H) * HH;
    this.clouds.forEach((c, i) => { c.setVisible(!off); c.setPosition(x0 + ((R.t * (5 + i * 1.7) + i * 613) % span), Hh * ((i * 0.37 + 0.12) % 1)); });
  },
  // night: a dark layer with lights cut out around the squad, seen Choir and explosions
  syncNight() {
    const n = this.night; if (!B.night) { n.setVisible(false); return; }
    const d = R.dpr, z = R.zf || R.cam.z; n.setVisible(true); n.clear(); n.fill(0x04081a, 0.6);
    const L = this.lightImg;
    const light = (x, y, r, a) => { const [sx, sy] = R.toScreen(x, y, 10); L.setPosition(sx * d, sy * d).setScale(r * HW * z * d / 64).setAlpha(a); n.erase(L); };
    for (const u of B.units) { if (!u.alive || u.gone) continue; if (u.team === mySide()) light(u.rx, u.ry, 4.5, 0.9); else if (B.visU.has(u.id)) light(u.rx, u.ry, 1.6, 0.55); }
    for (const f of R.fx) if (f.k === 'boom' || f.k === 'flash') light(f.x, f.y, f.k === 'boom' ? 3 : 1.4, 0.95);
  },
  // forget unit poses not drawn for a while, so long battles don't pile up textures
  purge() {
    const T = this.scene.textures, live = new Set();
    for (const o of this.unitObjs.values()) live.add(o.img.texture.key);
    for (const [k, f] of this.used) if (this.frameN - f > 600 && k[0] === 'u' && !live.has(k)) { if (T.exists(k)) T.remove(k); this.used.delete(k); }
  },
};
