'use strict';
// ---------- Audio engine: sample playback, positioning, reverb and mixing. Sounds come from synth.js ----------
const LEVEL = { blip: 0.13, hover: 0.05, tab: 0.26, open: 0.2, tally: 0.13, stamp: 0.4, rankup: 0.42, card: 0.26, relic: 0.42, deploy: 0.3, scan: 0.16, rifle: 0.5, rifle1: 0.52, rifle2: 0.55, pistol: 0.5, shotgun: 0.85, pump: 0.3, longrifle: 0.85, cannon: 0.6, laser: 0.42, heavy: 0.7, psi: 0.45, slash: 0.6, boom: 0.95, bigboom: 1.05, gore: 0.5, flesh: 0.55, metal: 0.4, stone: 0.5, whiz: 0.4, casing: 0.1, crash: 0.6, glass: 0.45, crystal: 0.42, wood: 0.5, stGrass: 0.2, stDirt: 0.22, stHard: 0.22, stMetal: 0.2, stWood: 0.24, gear: 0.09, reload: 0.45, pin: 0.4, bounce: 0.35, heal: 0.34, stun: 0.45, shield: 0.45, pulse: 0.65, mortar: 0.5, build: 0.42, evac: 0.4, drone: 0.25, click: 0.2, tick: 0.09, sel: 0.2, lock: 0.24, deny: 0.24, undo: 0.24, whoosh: 0.22, squelch: 0.13, ow: 0.38, mark: 0.3, crit: 0.42, killc: 0.5, combo: 0.5, resolve: 0.24, power: 0.6, turn: 0.36, eturn: 0.42, alert: 0.62, win: 0.6, lose: 0.55, fall: 0.6, medal: 0.34, heart: 0.5, vSmall: 0.3, vMid: 0.42, vBig: 0.6, vSing: 0.36, vDie: 0.4, servo: 0.35, hurtM: 0.34, thunder: 0.6, distant: 0.3 };
const DRY = new Set(['blip', 'hover', 'tab', 'open', 'tally', 'stamp', 'rankup', 'card', 'relic', 'scan', 'click', 'tick', 'sel', 'lock', 'deny', 'undo', 'whoosh', 'squelch', 'crit', 'killc', 'combo', 'resolve', 'turn', 'medal', 'heart', 'win', 'lose', 'mark']);
const OLD = { sniper: 'longrifle', melee: 'slash', hit: 'gore', miss: 'whiz' }; // names older parts of the game still use
const SFX = {
  ctx: null, out: null, bank: {}, inst: {}, bed: {}, ir: {}, lastV: {}, lastT: {}, live: 0,
  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = this.ctx = new AC({ latencyHint: 'interactive' }), G = v => { const g = c.createGain(); g.gain.value = v; return g; };
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12; lim.connect(c.destination);
      const glue = c.createDynamicsCompressor(); glue.threshold.value = -16; glue.knee.value = 12; glue.ratio.value = 3; glue.attack.value = 0.008; glue.release.value = 0.2; glue.connect(lim);
      this.master = lim; this.out = G(Settings.vol); this.out.connect(glue); this.duck = G(1); this.duck.connect(lim); this.nb = null;
      this.rev = c.createConvolver(); this.rev.normalize = false; this.revIn = G(1); this.revIn.connect(this.rev); this.rev.connect(this.out);
      this.mrev = c.createConvolver(); this.mrev.normalize = false;
      this.build();
    } catch (e) { console.warn(e); this.ctx = null; return; }
    Music.start();
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else this.resume(); });
  },
  // sounds are computed in a worker; where workers aren't allowed (opened as a local file) they are made in small slices instead
  build() {
    DS.sr = 44100; const take = m => {
      if (m.done) { this.ready = true; if (this.wk) { this.wk.terminate(); this.wk = null; } return; }
      // the reverb only accepts echoes made at the device's own rate (48000 on most phones), so those are converted first
      const sr = this.ctx.sampleRate, ir = m.kind !== 'sfx' && m.kind !== 'inst' && m.kind !== 'bed' && sr !== 44100; if (ir) m.ch = m.ch.map(x => SFX.fit(x, 44100, sr));
      const b = this.ctx.createBuffer(m.ch.length, m.ch[0].length, ir ? sr : 44100); m.ch.forEach((x, i) => b.copyToChannel(x, i)); b.lp = m.loop;
      if (m.kind === 'sfx') (this.bank[m.name] = this.bank[m.name] || []).push(b); else if (m.kind === 'inst') this.inst[m.name] = b; else if (m.kind === 'bed') { this.bed[m.name] = b; Ambience.bedReady(); } else { this.ir[m.name] = b; try { if (m.name === 'music') this.mrev.buffer = b; else if (m.name === (this.space || 'open')) this.rev.buffer = b; } catch (e) { console.warn(e); } }
    };
    const slice = () => { const J = synthJobs(); const go = () => { const t = performance.now(); while (J.length && performance.now() - t < 10) { const [kind, name, make] = J.shift(); try { const b = make(); take({ kind, name, ch: Array.isArray(b) ? [...b] : [b], loop: !!b.loop }); } catch (e) { /* skip one sound */ } } if (J.length) setTimeout(go, 24); else take({ done: true }); }; go(); };
    let ok = false; try { if (location.protocol === 'file:') throw 0; const w = this.wk = new Worker('js/synth.js'); w.onmessage = e => { ok = true; take(e.data); }; w.onerror = () => { if (!ok) { this.wk = null; slice(); } }; w.postMessage({ sr: 44100 }); } catch (e) { this.wk = null; slice(); }
  },
  // same sound at another sample rate, kept at the same loudness through the reverb
  fit(x, a, b) { const k = a / b, n = Math.max(1, Math.round(x.length / k)), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), u = x[j] || 0; o[i] = (u + ((x[j + 1] || 0) - u) * (p - j)) * k; } return o; },
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
  setVol(v) { Settings.vol = v; if (this.out) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); },
  setSpace(k) { this.space = k; if (this.ctx && this.ir[k]) try { this.rev.buffer = this.ir[k]; } catch (e) { console.warn(e); } },
  duckMusic(to, hold = 0.25, rel = 0.6) { if (!this.ctx) return; const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.02); g.setTargetAtTime(1, t + hold, rel); },
  // o: x, y tile it comes from · vol · rate · delay in seconds · wet reverb amount
  play(n, o = {}) {
    if (!Settings.sound || !this.ctx || this.ctx.state === 'closed') return; n = OLD[n] || n; const L = this.bank[n]; if (!L) return;
    const c = this.ctx, t = c.currentTime + 0.002 + (o.delay || 0); const now = performance.now(); if (this.lastT[n] && now - this.lastT[n] < 22 && !o.delay) return; this.lastT[n] = now; if (this.live > 44) return;
    try {
      let k = Math.floor(Math.random() * L.length); if (L.length > 1 && k === this.lastV[n]) k = (k + 1) % L.length; this.lastV[n] = k;
      const s = c.createBufferSource(); s.buffer = L[k]; const dry = DRY.has(n); s.playbackRate.value = (o.rate || 1) * (dry ? 1 : 0.95 + Math.random() * 0.1);
      const g = c.createGain(); let v = (LEVEL[n] || 0.4) * (o.vol === undefined ? 1 : o.vol), tail = s, wet = o.wet === undefined ? (dry ? 0 : 0.16) : o.wet;
      if (o.x !== undefined && typeof B !== 'undefined' && B) {
        const [sx] = R.toScreen(o.x, o.y), cam = typeof L3 !== 'undefined' && L3.live() ? L3.target() : [B.sel ? B.sel.x : o.x, B.sel ? B.sel.y : o.y]; const d = Math.hypot(o.x - cam[0], o.y - cam[1]); v *= 1 / (1 + Math.pow(d / 15, 2)); wet += Math.min(0.3, d * 0.012);
        if (d > 8) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 16000 * Math.exp(-(d - 8) * 0.13)); s.connect(f); tail = f; }
        if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp((sx / (R.w || 1) * 2 - 1) * 0.65, -0.85, 0.85); tail.connect(p); tail = p; }
      }
      g.gain.value = v; tail.connect(g); g.connect(this.out); if (wet > 0.01) { const w = c.createGain(); w.gain.value = wet * 1.6; g.connect(w); w.connect(this.revIn); }
      this.live++; s.onended = () => { this.live--; }; s.start(t);
      if (n === 'boom' || n === 'bigboom') this.duckMusic(0.35, 0.35, 0.7); else if (n === 'alert' || n === 'power') this.duckMusic(0.45, 0.8, 0.7); else if (n === 'win' || n === 'lose') this.duckMusic(0.0001, 3.4, 1.2); else if (n === 'longrifle' || n === 'fall') this.duckMusic(0.6, 0.15, 0.4);
    } catch (e) { /* audio is optional */ }
  },
  // ----- game sounds built from several samples -----
  // one shot of a burst, with its shell casing
  shot(a) { const w = a.weapon, o = { x: a.rx, y: a.ry }; const f = w.fam; if (w.snd === 'laser' || w.snd === 'heavy' || w.snd === 'psi') { this.play(w.snd, o); return; } const n = f === 'shotgun' ? 'shotgun' : f === 'longrifle' ? 'longrifle' : f === 'cannon' ? 'cannon' : f === 'pistol' ? 'pistol' : w.tier === 2 ? 'rifle2' : w.tier === 1 ? 'rifle1' : 'rifle'; this.play(n, o); if (w.tier && f !== 'rifle' && f !== 'pistol') this.play('laser', { ...o, vol: 0.35, rate: w.tier === 2 ? 0.6 : 0.8 }); if (!w.tier || f === 'shotgun') this.play('casing', { ...o, delay: 0.32 + Math.random() * 0.15 }); if (f === 'shotgun') this.play('pump', { ...o, delay: 0.42 }); },
  impact(u) { const o = { x: u.x, y: u.y }; if (u.shield > 0) this.play('shield', o); else if (u.mech || u.structure || u.kind === 'truck' || u.kind === 'turret') { this.play('metal', o); } else this.play(u.team === 'e' ? 'gore' : 'flesh', o); },
  foot(u, x, y, i) { if (u.flying || u.structure) { if (u.kind === 'drone' && i === 0) this.play('drone', { x, y }); return; } const t = tile(x, y), s = t.bridge ? 'stWood' : { grass: 'stGrass', dirt: 'stDirt', sand: 'stDirt', gravel: 'stDirt', wood: 'stWood', metal: 'stMetal', spire: 'stHard' }[t.f] || 'stHard'; const big = u.big; this.play(s, { x, y, vol: big ? 2.4 : u.team === 'e' ? 1 : 1.15, rate: big ? 0.6 : 1 }); if (big) this.play('servo', { x, y, vol: 0.4 }); else if (u.kind === 'soldier' && i % 2 === 0) this.play('gear', { x, y }); },
  VOX: { shardling: 'vSmall', gnat: 'vSmall', drone: null, thrall: 'vMid', lurker: 'vMid', shrike: 'vMid', weaver: 'vSmall', burster: 'vMid', warden: 'vBig', ravager: 'vBig', matron: 'vBig', cantor: 'vSing', siren: 'vSing', wraith: 'vSing', watcher: 'vSing', colossus: 'servo' },
  growl(u, vol = 1) { const n = this.VOX[u.kind]; if (n) this.play(n, { x: u.x, y: u.y, vol, rate: u.herald ? 0.72 : 1 }); },
  breakObj(o, x, y) { const n = { glass: ['window'], crystal: ['crystal', 'shard'], wood: ['crate', 'fence', 'log', 'thinwall', 'tree', 'hay'], metal: ['car', 'container', 'barrel', 'console', 'barricade', 'barricade2'] }; for (const k in n) if (n[k].includes(o)) { this.play(k, { x, y }); if (k === 'metal') this.play('crash', { x, y, vol: 0.6 }); return; } this.play('crash', { x, y }); this.play('stone', { x, y, delay: 0.1 }); },
};

// ---------- The score: composed parts in D minor whose layers follow the fight ----------
const CH = { Dm: [0, [0, 3, 7]], Bb: [-4, [-4, 0, 3]], F: [-9, [-2, 3, 7]], C: [-2, [-2, 2, 5]], Gm: [-7, [-4, 0, 5]], A: [-5, [-5, -1, 2]], Eb: [1, [-4, 1, 5]], Am: [-5, [-5, -2, 2]] };
CH.F = [-9, [-5, -2, 3]];
// Bulwark's theme: [bar, sixteenth, length, semitones above D]
const THEME = [[0, 0, 6, 0], [0, 6, 2, 3], [0, 8, 8, 7], [1, 0, 6, 8], [1, 6, 2, 7], [1, 8, 8, 3], [2, 0, 6, 7], [2, 6, 2, 10], [2, 8, 8, 12], [3, 0, 8, 10], [3, 8, 4, 7], [3, 12, 4, 5], [4, 0, 6, 8], [4, 6, 2, 7], [4, 8, 8, 5], [5, 0, 6, 3], [5, 6, 2, 5], [5, 8, 8, 8], [6, 0, 12, 7], [6, 12, 4, 8], [7, 0, 8, 2], [7, 8, 8, -1]];
const TH_PROG = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'A', 'A'];
const SONGS = {
  menu: { bpm: 84, prog: [...TH_PROG, 'Dm', 'Bb', 'F', 'C', 'Bb', 'C', 'Dm', 'Dm'], play(M, s, b, t, c) {
    const full = b >= 8; if (s === 0) { M.pad(t, c, 1, full ? 0.17 : 0.13); M.low(t, c, 1, 0.2); if (b % 4 === 0) M.hit('taiko', t, 0.35); if (full) { M.choir(t, c, 1, 0.075); M.hit('taiko', t, 0.42); } if (b === 7 || b === 15) M.hit('swell', t + M.bar - 2, 0.16); if (b === 8) M.hit('crash', t, 0.16); }
    if (full && (s === 6 || s === 10 || (b % 2 && s === 14))) M.hit('taiko', t, 0.24, 0, 1.12);
    if (s % 2 === 0) { const T = c[1], i = s / 2, seq = [0, 1, 2, 3, 4, 3, 2, 1][i]; M.n('harp', t, T[seq % 3] + (seq >= 3 ? 12 : 0), full ? 0.12 : 0.17, 1.6, { lay: 'pluck', pan: i % 2 ? 0.35 : -0.35, wet: 0.5 }); }
    for (const [tb, ts, l, n] of THEME) if (tb === b % 8 && ts === s) { if (b < 8) M.n('bell', t, n - 12, 0.05, l * M.st * 1.6, { lay: 'lead', wet: 0.7 }); else if (b < 14) { M.n('horn', t, n, 0.2, l * M.st, { lay: 'lead', a: 0.05, wet: 0.5 }); M.n('strings', t, n + 12, 0.06, l * M.st, { lay: 'lead', a: 0.08, wet: 0.6 }); } } } },
  hq: { bpm: 72, prog: ['Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'Dm', 'Dm'], play(M, s, b, t, c) {
    if (s === 0) { M.pad(t, c, 1, 0.12); M.low(t, c, 1, 0.13); } if (s % 8 === 0) M.n('pulse', t, c[0] + 12, 0.08, 0.3, { lay: 'bass', wet: 0.2 });
    if (s % 2 === 0 && Math.random() < 0.42) M.n('harp', t, c[1][(Math.random() * 3) | 0] + (Math.random() < 0.4 ? 12 : 0), 0.13, 2, { lay: 'pluck', pan: Math.random() - 0.5, wet: 0.7 }); if (s === 8 && b % 2 && Math.random() < 0.7) M.n('bell', t, c[1][2], 0.035, 2.4, { lay: 'lead', wet: 0.9 }); } },
  tense: { bpm: 100, prog: ['Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'A', 'A'], play(M, s, b, t, c) {
    if (s === 0 && b % 2 === 0) { M.pad(t, c, 2, 0.085, 0.8); M.low(t, c, 2, 0.17); } if (s % 2 === 0) M.n('pulse', t, c[0] + (s === 14 ? 12 : 0), s % 8 === 0 ? 0.17 : 0.1, 0.24, { lay: 'bass', wet: 0.12 });
    if (s % 4 === 2) M.hit('shake', t, 0.05, 0.3); if (b % 4 === 3 && [10, 13].includes(s)) M.hit('tom', t, 0.16, -0.3, 0.8); if (s === 0 && b % 4 === 0) M.hit('taiko', t, 0.24);
    if ([0, 3, 6, 11].includes(s) && Math.random() < 0.55) M.n('harp', t, c[1][(s + b) % 3] - (s === 0 ? 12 : 0), 0.11, 1.8, { lay: 'pluck', pan: s / 16 - 0.4, wet: 0.7 }); if (s === 8 && b % 4 === 1 && Math.random() < 0.7) M.choirWatch(t); } },
  combat: { bpm: 124, prog: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'F', 'Gm', 'A', 'Dm', 'Dm', 'Bb', 'C', 'Gm', 'Bb', 'A', 'A', ...TH_PROG], play(M, s, b, t, c, I) {
    const th = b >= 16, fill = b % 8 === 7; const O = [0, 0, 2, 0, 1, 0, 2, 0, 3, 0, 2, 0, 1, 2, 1, 0][s], on = c[1][O % 3] + (O === 3 ? 12 : 0); M.n('spic', t, O ? on : c[1][0] - (c[1][0] > 0 ? 12 : 0), (s % 4 === 0 ? 0.17 : s % 2 ? 0.075 : 0.11), 0.3, { lay: 'ost', pan: s % 2 ? 0.3 : -0.3, wet: 0.16 });
    if (s === 0) { M.pad(t, c, 1, 0.075, 0.1); if (I > 0.72 && b % 4 === 0) M.n('braam', t, c[0] + 0, 0.2, 3, { lay: 'brass', wet: 0.3 }); if (b % 8 === 0) M.hit('crash', t, 0.15); if (fill && M.bar > 1.9) M.hit('swell', t + M.bar - 1.95, 0.11); }
    if ([0, 3, 6, 8, 11, 14].includes(s)) M.n('bass', t, c[0], s === 0 || s === 8 ? 0.36 : 0.24, 0.26, { lay: 'bass' });
    if (s === 0 || s === 7 || s === 10 || (b % 2 && s === 13)) M.hit('kick', t, 0.42); if (s === 4 || s === 12) M.hit('snare', t, 0.23, 0.05); if (I > 0.5 && (s % 2 === 0 || I > 0.75)) M.hit('hat', t, s % 4 === 2 ? 0.075 : 0.04, 0.25);
    if ([0, 3, 6, 10, 12].includes(s)) M.hit('taiko', t, s === 0 ? 0.34 : 0.2, s % 4 ? 0.35 : -0.35, s % 4 ? 1.15 : 1, 'perc'); if (fill && s >= 8) M.hit(s % 2 ? 'tom' : 'snare', t, 0.12 + (s - 8) * 0.017, (s - 12) / 8, 1.5 - (s - 8) * 0.09);
    if (!th && b % 8 >= 4 && [0, 6, 12].includes(s)) c[1].forEach(q => M.n('horn', t, q, 0.075, M.st * (s === 0 ? 5 : 3.4), { lay: 'brass', a: 0.015, wet: 0.25 }));
    if (th) for (const [tb, ts, l, n] of THEME) if (tb === b - 16 && ts === s) { M.n('horn', t, n, 0.2, l * M.st * 0.96, { lay: 'lead', a: 0.02, wet: 0.3 }); M.n('horn', t, n - 12, 0.13, l * M.st * 0.96, { lay: 'lead', a: 0.02, wet: 0.2 }); M.n('strings', t, n + 12, 0.075, l * M.st, { lay: 'lead', a: 0.04, wet: 0.4 }); }
    if (s === 0 && (th || I > 0.65)) M.choir(t, c, 1, 0.06); } },
  boss: { bpm: 138, prog: ['Dm', 'Eb', 'Dm', 'Eb', 'Bb', 'Gm', 'Eb', 'A', 'Dm', 'Eb', 'Dm', 'C', 'Gm', 'Bb', 'A', 'A'], play(M, s, b, t, c, I) {
    M.n('spic', t, [0, 0, 1, 0, 0, 3, 0, 1, 0, 0, 1, 0, 7, 5, 3, 1][s] + (b % 4 === 3 ? 12 : 0) - (c[0] === 0 ? 0 : c[0] === 1 ? -1 : 2), s % 4 === 0 ? 0.18 : 0.09, 0.28, { lay: 'ost', pan: s % 2 ? 0.35 : -0.35, wet: 0.16 });
    if (s === 0) { M.pad(t, c, 1, 0.07, 0.06); if (b % 4 === 0) { M.n('braam', t, c[0], 0.27, 3.2, { lay: 'brass', wet: 0.35 }); M.hit('crash', t, 0.17); } if (b % 8 === 7 && M.bar > 1.6) M.hit('swell', t + Math.max(0, M.bar - 2), 0.12); }
    if ([0, 3, 6, 10].includes(s)) c[1].forEach((q, i) => M.n('aah', t, q + (i ? 0 : 12), 0.075, M.st * 2.1, { lay: 'choir', a: 0.02, wet: 0.45, pan: (i - 1) * 0.5 }));
    if (s % 2 === 0) M.n('bass', t, c[0], s % 8 === 0 ? 0.38 : 0.24, 0.2, { lay: 'bass' }); if ([0, 2, 6, 8, 11].includes(s)) M.hit('kick', t, 0.42); if (s === 4 || s === 12) { M.hit('snare', t, 0.26); M.hit('anvil', t, 0.07, 0.4); } if (s % 2 === 0) M.hit('hat', t, 0.05, 0.25); if ([0, 3, 6, 9, 12, 14].includes(s)) M.hit('taiko', t, 0.24, s % 4 ? 0.4 : -0.4, s % 4 ? 1.2 : 0.95, 'perc');
    if (b >= 8) for (const [tb, ts, l, n] of THEME) if (tb === b - 8 && ts === s && b < 14 && [0, 8].includes(ts)) M.n('horn', t, n, 0.16, l * M.st, { lay: 'lead', a: 0.02, wet: 0.35 }); void I; } },
};
const Music = {
  mode: 'menu', want: 'menu', started: false, step: 0, nextT: 0, I: 0.5, It: 0.5, enemy: false, lay: {}, voices: 0,
  LAYERS: ['drums', 'perc', 'bass', 'ost', 'pad', 'choir', 'brass', 'lead', 'pluck'],
  start() {
    if (this.started || !SFX.ctx) return; const c = SFX.ctx; this.started = true;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(SFX.duck); this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; const eq = (type, f, g, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = g; if (q) b.Q.value = q; return b; }; const e = [eq('lowshelf', 95, -5.5), eq('peaking', 230, -2, 0.8), eq('peaking', 2400, 4.5, 0.6), eq('highshelf', 5200, 8)]; this.eqIn = e[0]; e.forEach((b, i) => b.connect(e[i + 1] || this.out)); this.tone.connect(this.eqIn);
    this.wetIn = c.createGain(); this.wetIn.gain.value = 1.5; this.wetIn.connect(SFX.mrev); SFX.mrev.connect(this.eqIn);
    for (const l of this.LAYERS) { const g = this.lay[l] = c.createGain(); g.connect(this.tone); }
    this.nextT = c.currentTime + 0.3; this.timer = setInterval(() => this.tick(), 60); this.applyLevel(); this.mix(0.01);
  },
  applyLevel() { if (!this.out) return; const v = Settings.sound ? (+Settings.music || 0) : 0; this.out.gain.setTargetAtTime(v * 1.15, SFX.ctx.currentTime, 0.4); },
  // older callers say 'calm'; which calm depends on the screen
  set(m, force) { if (m === 'calm') m = typeof Game !== 'undefined' && Game.cur !== 'menu' ? 'hq' : 'menu'; if (this.want === m && !force) return; this.want = m; },
  // how hot is the fight? more enemies in view, hurt soldiers and a running clock add layers
  feel() {
    if (typeof B === 'undefined' || !B || !B.units) return; const m = B.mission.type, boss = (B.herald && B.herald.alive && B.heraldSeen) || (m === 'final' && B.contact);
    this.set(B.over ? this.want : boss ? 'boss' : B.contact || m === 'defense' || m === 'final' ? (B.units.some(e => e.team === 'e' && e.alive && !e.gone && e.active && !e.structure) ? 'combat' : 'tense') : 'tense');
    const sq = B.units.filter(u => u.kind === 'soldier'), hurt = sq.length ? sq.filter(u => !u.alive || u.hp <= u.maxHp * 0.4).length / sq.length : 0; this.It = clamp(0.42 + B.visU.size * 0.085 + hurt * 0.45 + (B.drop ? 0.12 : 0) + (B.timer && B.timer - B.round < 3 ? 0.2 : 0), 0.3, 1); const e = B.turn === 'e' && !B.pvp; if (e !== this.enemy) { this.enemy = e; } this.mix(0.5);
  },
  mix(tc) {
    if (!this.started) return; const t = SFX.ctx.currentTime, I = this.It, C = this.mode === 'combat', X = this.mode === 'boss', E = this.enemy && (C || X || this.mode === 'tense'); this.I = I;
    const up = (a, b) => clamp((I - a) / (b - a), 0, 1), g = { drums: C ? 0.55 + 0.45 * up(0.45, 0.65) : 1, perc: C ? 0.5 + 0.5 * up(0.55, 0.85) : 1, bass: 1, ost: C ? 0.75 + 0.25 * up(0.4, 0.7) : 1, pad: 1, choir: C ? up(0.55, 0.85) : 1, brass: C ? 0.35 + 0.65 * up(0.5, 0.75) : 1, lead: C ? 0.7 + 0.3 * up(0.4, 0.7) : 1, pluck: 1 };
    if (E) { g.drums *= 0.35; g.lead *= 0.15; g.brass *= 0.5; g.ost *= 0.55; g.choir = 1.7; g.perc *= 1.2; g.pluck = 0.4; } for (const l of this.LAYERS) this.lay[l].gain.setTargetAtTime(g[l], t, tc); this.tone.frequency.setTargetAtTime(E ? 3600 : 18000, t, tc);
  },
  tick() {
    if (!this.started) return; const c = SFX.ctx; if (c.state !== 'running' || !Settings.sound || !(+Settings.music > 0)) { this.nextT = c.currentTime + 0.12; return; } if (!SFX.inst.harp) { this.nextT = c.currentTime + 0.1; return; }
    if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.24) {
      if (this.want !== this.mode) { const q = this.step % 4 === 0, hot = this.want === 'combat' || this.want === 'boss'; if (this.step % 16 === 0 || (hot && q) || this.mode === 'none') { const from = this.mode; this.mode = this.want; this.step = 0; this.mix(hot ? 0.05 : 0.8); if (hot && from !== 'none') { this.hit('crash', this.nextT, 0.2); this.hit('taiko', this.nextT, 0.5); } } }
      const S = SONGS[this.mode]; this.gainK = { hq: 1.45, tense: 1.3, menu: 1.1 }[this.mode] || 1.08; if (!S) { this.nextT += 0.1; continue; } this.st = 60 / S.bpm / 4; this.bar = this.st * 16; const b = Math.floor(this.step / 16) % S.prog.length;
      S.play(this, this.step % 16, b, this.nextT + (this.step % 2 ? 0 : 0) + Math.random() * 0.004, CH[S.prog[b]], this.I); this.nextT += this.st; this.step++;
    }
  },
  // play a pitched instrument for dur seconds
  n(name, t, semi, vol, dur, o = {}) {
    const b = SFX.inst[name]; if (!b || this.voices > 90) return; const c = SFX.ctx, s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = Math.pow(2, semi / 12); vol *= this.gainK || 1; const g = c.createGain(), a = o.a || 0.002, end = t + dur, rel = o.rel || (b.lp ? Math.max(0.09, Math.min(0.9, dur * 0.35)) : 0.08);
    if (b.lp) { s.loop = true; s.loopStart = 0; s.loopEnd = b.duration; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, Math.max(t + a, end)); g.gain.setTargetAtTime(0.0001, Math.max(t + a, end), rel / 3); s.start(t, Math.random() * b.duration * 0.8); s.stop(end + rel * 2); } else { g.gain.setValueAtTime(vol, t); const L = b.duration / s.playbackRate.value; if (L > dur + 0.1) g.gain.setTargetAtTime(0.0001, end, rel / 2); s.start(t); s.stop(t + Math.min(L, dur + rel * 4)); }
    s.connect(g); let tail = g; if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); tail = p; } const L = this.lay[o.lay || 'pluck']; tail.connect(L); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet * (this.wetOf(o.lay) || 1); tail.connect(w); w.connect(this.wetIn); } this.voices++; s.onended = () => { this.voices--; };
  },
  wetOf(l) { return l && this.lay[l] ? Math.min(1, this.lay[l].gain.value) : 1; },
  hit(name, t, vol, pan = 0, rate = 1, lay = 'drums') { this.n(name, t, 12 * Math.log2(rate), vol, 6, { lay, pan, wet: name === 'kick' || name === 'hat' ? 0.03 : 0.2 }); },
  pad(t, c, bars, v, a = 0.5) { c[1].forEach((s, i) => this.n('strings', t, s + (i === 2 ? 0 : 0), v * 0.62, bars * this.bar, { lay: 'pad', a: Math.min(a, this.bar * 0.4), rel: 0.9, wet: 0.4, pan: (i - 1) * 0.45 })); },
  low(t, c, bars, v) { this.n('low', t, c[0], v, bars * this.bar, { lay: 'pad', a: 0.25, rel: 0.8, wet: 0.15 }); },
  choir(t, c, bars, v) { c[1].forEach((s, i) => this.n('aah', t, s, v, bars * this.bar, { lay: 'choir', a: 0.35, rel: 0.9, wet: 0.7, pan: (i - 1) * 0.6 })); },
  // the Choir's own motif: two voices a semitone apart, far away
  choirWatch(t) { this.n('aah', t, 0, 0.04, 2.2, { lay: 'choir', a: 0.8, rel: 1.6, wet: 1.2, pan: -0.6 }); this.n('aah', t + 0.5, 1, 0.032, 1.9, { lay: 'choir', a: 0.8, rel: 1.6, wet: 1.2, pan: 0.6 }); },
  // clear the stage for a win or loss sting
  sting() { this.want = 'none'; if (this.started) for (const l of this.LAYERS) this.lay[l].gain.setTargetAtTime(0.0001, SFX.ctx.currentTime, 0.12); },
};
SONGS.none = null;

// ---------- Squad radio: short lines on screen with a click of static. The device's own voice can read them too (off by default) ----------
const Voice = {
  last: 0, voices: null,
  LINES: {
    move: ['Moving.', 'On it.', 'Relocating.', 'Repositioning.', 'Going.', 'Copy, moving.'], dash: ['Sprinting!', 'Moving fast!', 'Covering ground!', 'Go, go, go!'], ow: ['Overwatch.', 'Watching.', 'I have this lane.', 'Nothing gets past me.'], reload: ['Reloading.', 'Changing mag.', 'Swapping out.'],
    kill: ['Target down.', 'Got one.', 'Hostile down.', 'Confirmed kill.', 'One less voice.', 'Dropped it.'], multi: ['They keep lining up!', 'Who is next?', 'On a roll!'], hurt: ['I\'m hit!', 'Taking fire!', 'Hit. Still up!', 'That got through!'], low: ['I can\'t take another!', 'Need a medic here!', 'Bleeding bad!'], miss: ['Missed!', 'Shot went wide.', 'Come on, hold still!'],
    down: ['Soldier down!', 'We lost one!', 'No! Man down!'], nade: ['Frag out!', 'Grenade!', 'Fire in the hole!'], heal: ['Patching up.', 'Hold still.', 'Stay with me.'], hunker: ['Getting down.', 'Bracing.', 'Head down.'], contact: ['Contact!', 'Hostiles spotted!', 'Choir, eyes up!'], herald: ['Herald sighted!', 'That one is a Herald!'], resolve: ['We finish this.', 'Not today.', 'With me, Bulwark!'], win: ['Area secure.', 'That is the job done.', 'All clear.'],
  },
  pickVoices() { if (this.voices && this.voices.length) return this.voices; try { const all = speechSynthesis.getVoices() || []; this.voices = all.filter(v => /^en/i.test(v.lang)).slice(0, 8); } catch (e) { this.voices = []; } return this.voices; },
  say(kind, u, force) {
    if (Settings.barks === false && !Settings.voice) return; if (typeof B !== 'undefined' && B && B.turn === 'e' && typeof FFW !== 'undefined' && FFW > 1 && !force) return;
    const now = performance.now(); if (now - this.last < (force ? 650 : 1900)) return; const L = this.LINES[kind]; if (!L) return; this.last = now; const line = L[Math.floor(Math.random() * L.length)];
    if (Settings.barks !== false && u && typeof Bark !== 'undefined') Bark.show(u, line); SFX.play('squelch'); if (!Settings.sound || !Settings.voice || !('speechSynthesis' in window) || document.hidden) return;
    try { const sp = window.speechSynthesis; if (sp.speaking) { if (!force) return; sp.cancel(); } const ut = new SpeechSynthesisUtterance(line); const vs = this.pickVoices(); const id = (u && (u.sid || u.id)) || 0; if (vs.length) ut.voice = vs[id % vs.length]; ut.rate = 1.1; ut.pitch = 0.85 + ((id * 37) % 30) / 100; ut.volume = Math.min(1, (+Settings.vol || 0.5) * 1.6); sp.speak(ut); } catch (e) { /* voices are optional */ }
  },
};
try { if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { Voice.voices = null; }; } catch (e) { /* ignore */ }

// ---------- Battlefield ambience: wind with gusts, weather, wildlife, distant war or the Spire's hum ----------
const Ambience = {
  on: false, nodes: [], timer: 0, kind: '', night: false, out: null, args: null,
  // sound is optional: whatever goes wrong in here must never stop a battle from starting
  start(...a) { try { this.begin(...a); } catch (e) { console.warn(e); } },
  begin(biome, night, weather) {
    this.args = [biome, night, weather]; if (!SFX.ctx) return; SFX.setSpace(biome === 'spire' ? 'hall' : biome === 'base' ? 'room' : 'open'); this.stop(true); if (!SFX.bed.pink || !SFX.bed.white) return;
    const c = SFX.ctx; this.kind = biome; this.night = !!night; this.wx = weather; this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(SFX.duck);
    const bed = (buf, type, f, q, v, gust, rate = 1) => { const s = c.createBufferSource(); s.buffer = SFX.bed[buf]; s.loop = true; s.playbackRate.value = rate; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = v; s.connect(fl); fl.connect(g); g.connect(this.out); s.start(0, Math.random() * 4); this.nodes.push(s); if (gust) for (const [hz, k] of [[0.071, 0.5], [0.173, 0.28]]) { const l = c.createOscillator(), lg = c.createGain(), lf = c.createGain(); l.frequency.value = hz * (0.8 + Math.random() * 0.4); lg.gain.value = v * k * gust; lf.gain.value = f * 0.3 * k * gust; l.connect(lg); lg.connect(g.gain); l.connect(lf); lf.connect(fl.frequency); l.start(); this.nodes.push(l); } };
    const W = { desert: [650, 0.9, 1], rural: [520, 0.55, 0.8], forest: [900, 0.6, 0.9], urban: [320, 0.6, 0.6], industrial: [240, 0.7, 0.4], base: [170, 0.6, 0.1], spire: [380, 0.5, 0.7] }[biome] || [400, 0.6, 0.6]; bed('pink', 'lowpass', W[0], 0.6, W[1], W[2]); if (biome === 'forest' || biome === 'rural') bed('white', 'bandpass', 3400, 0.5, 0.016, 1); if (biome === 'desert') bed('white', 'bandpass', 1900, 1.1, 0.022, 1.2);
    const hum = (f, type, v, lp) => { const o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = lp; g.gain.value = v; o.connect(fl); fl.connect(g); g.connect(this.out); o.start(); this.nodes.push(o); }; if (biome === 'industrial' || biome === 'base') { hum(50, 'sawtooth', 0.05, 210); hum(100.4, 'sawtooth', 0.018, 300); } if (biome === 'spire') { hum(73.4, 'sawtooth', 0.05, 190); hum(77.8, 'sine', 0.05, 400); hum(146.8, 'sine', 0.02, 400); }
    if (weather === 'rain') { bed('white', 'highpass', 2600, 0.5, 0.05, 0.25); bed('white', 'bandpass', 900, 0.6, 0.05, 0.2, 0.7); } if (weather === 'sand') bed('white', 'bandpass', 1100, 0.9, 0.12, 1.3); if (weather === 'fog') bed('pink', 'lowpass', 140, 0.8, 0.5, 0.3);
    this.on = true; this.timer = setInterval(() => this.tick(), 500); this.level();
  },
  bedReady() { if (this.args && !this.on && typeof Game !== 'undefined' && ['tac', 'hq', 'squad', 'run'].includes(Game.cur)) this.start(...this.args); },
  level() { if (!this.out || !SFX.ctx) return; const v = Settings.sound ? (+Settings.ambience || 0) : 0; this.out.gain.setTargetAtTime(typeof Game !== 'undefined' && !['tac', 'hq', 'squad', 'run'].includes(Game.cur) ? 0 : v * (Game.cur === 'tac' ? 0.75 : 0.5), SFX.ctx.currentTime, 0.8); },
  tick() {
    if (!this.on || document.hidden || !Settings.sound || !(+Settings.ambience > 0)) return; const b = this.kind, r = Math.random(), a = +Settings.ambience, wild = b === 'rural' || b === 'forest';
    if (this.wx === 'rain' && r < 0.022) { SFX.play('thunder', { vol: a, wet: 0.5 }); return; } const t = SFX.ctx.currentTime + 0.05;
    if (this.night && ['rural', 'forest', 'desert', 'urban'].includes(b)) { if (r < 0.6) this.cricket(t); } else if (wild && this.wx !== 'rain') { if (r < 0.11) this.bird(t); }
    if (['urban', 'industrial', 'desert', 'base'].includes(b) && Math.random() < 0.035) SFX.play('distant', { vol: a * (b === 'base' ? 1.5 : 1), wet: 0.6 }); if (b === 'industrial' && Math.random() < 0.03) SFX.play('metal', { vol: a * 0.25, rate: 0.5, wet: 0.8 }); if (b === 'spire' && Math.random() < 0.05) SFX.play('vSing', { vol: a * 0.5, rate: 0.5 + Math.random() * 0.25, wet: 1 });
  },
  env(t, dur, vol, pan) { const c = SFX.ctx, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let tail = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p; } tail.connect(this.out); return g; },
  bird(t) { const c = SFX.ctx, n = 2 + Math.floor(Math.random() * 5), base = 2100 + Math.random() * 2200, pan = Math.random() * 1.6 - 0.8, up = Math.random() < 0.5, gap = 0.08 + Math.random() * 0.09; for (let i = 0; i < n; i++) { const o = c.createOscillator(), s = t + i * gap, f = base * (1 + (i % 2) * 0.12); o.frequency.setValueAtTime(f * (up ? 0.85 : 1.25), s); o.frequency.exponentialRampToValueAtTime(f, s + 0.03); o.frequency.exponentialRampToValueAtTime(f * (up ? 1.3 : 0.8), s + gap * 0.8); o.connect(this.env(s, gap * 0.9, 0.022, pan)); o.start(s); o.stop(s + gap + 0.02); } },
  cricket(t) { const c = SFX.ctx, f = 4100 + Math.random() * 700, pan = Math.random() * 1.8 - 0.9; for (let i = 0; i < 4; i++) { const o = c.createOscillator(); o.frequency.value = f; const s = t + i * 0.055; o.connect(this.env(s, 0.04, 0.014, pan)); o.start(s); o.stop(s + 0.05); } },
  stop(keep) { clearInterval(this.timer); this.on = false; if (!keep) this.args = null; const out = this.out, ns = this.nodes; this.nodes = []; this.out = null; if (out && SFX.ctx) { out.gain.setTargetAtTime(0, SFX.ctx.currentTime, 0.15); setTimeout(() => { for (const n of ns) { try { n.stop(); } catch (e) { /* already stopped */ } } try { out.disconnect(); } catch (e) { /* ignore */ } }, 900); } },
};
