'use strict';
// ---------- Small shared helpers ----------
// the last few errors, kept for problem reports
const ERRLOG = [];
(function () {
  const push = m => { ERRLOG.push({ t: Date.now(), m: String(m).slice(0, 500) }); if (ERRLOG.length > 20) ERRLOG.shift(); };
  try {
    window.addEventListener('error', e => push((e.message || 'error') + ' @ ' + String(e.filename || '').split('/').pop() + ':' + e.lineno));
    window.addEventListener('unhandledrejection', e => push('promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
    const ce = console.error.bind(console); console.error = (...a) => { push(a.map(x => (x && x.stack) || String(x)).join(' ')); ce(...a); };
  } catch (e) { /* not available */ }
})();
const TAU = Math.PI * 2;
let _rng = Math.random;
function rnd() { return _rng(); }
// small seeded generator: the same seed always gives the same sequence
function mulberry32(a) { a = a >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function withSeed(seed, fn) { const prev = _rng; _rng = mulberry32(seed); try { return fn(); } finally { _rng = prev; } }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
function pick(a) { return a[Math.floor(rnd() * a.length)]; }
function wpick(o) {
  let t = 0; for (const k in o) t += o[k];
  let r = rnd() * t;
  for (const k in o) { r -= o[k]; if (r <= 0) return k; }
  return Object.keys(o)[0];
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function signed(n) { return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n); }
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const EMPTY = new Set();

const DEFAULT_SETTINGS = { speed: 1, sound: true, vol: 0.55, music: 0.4, autoEnd: true, confirmTouch: true, followCam: true, showLog: true, shake: true, reduceMotion: false, mini: 'auto', adapt: true, cutins: true, eSpeed: 1, cb: 'off', textSize: 1, battery: false, voice: false, barks: true, ambience: 0.5, look: '3d', gfx: 'auto', actionCam: true };
const Settings = { ...DEFAULT_SETTINGS };
try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) Settings.reduceMotion = true; } catch (e) { /* ignore */ }
function loadSettings() { try { Object.assign(Settings, JSON.parse(localStorage.getItem('bulwark_settings') || '{}')); if (!Settings.seen3d) { Settings.seen3d = true; Settings.look = '3d'; } if (!Settings.seen4) { Settings.seen4 = true; Settings.voice = false; } } catch (e) { /* storage unavailable */ } }
function saveSettings() { try { localStorage.setItem('bulwark_settings', JSON.stringify(Settings)); } catch (e) { /* ignore */ } }
let FFW = 1; // fast-forward multiplier for the Choir's turn
function gameSpeed() { return Settings.speed * (typeof B !== 'undefined' && B && B.turn === 'e' && !B.pvp ? (+Settings.eSpeed || 1) * FFW : 1); }
function wait(ms) { return new Promise(r => setTimeout(r, ms / gameSpeed())); }
let _uid = 1;
function uid() { return _uid++; }

// Binary min-heap keyed by number
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(v, k) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v; const rv = V[0]; this.lastKey = K[0];
    const lk = K.pop(), lv = V.pop(); const n = K.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i, mk = lk;
        if (l < n && K[l] < mk) { m = l; mk = K[l]; }
        if (r < n && K[r] < mk) { m = r; mk = K[r]; }
        if (m === i) break;
        K[i] = K[m]; V[i] = V[m]; i = m;
      }
      K[i] = lk; V[i] = lv;
    }
    return rv;
  }
}

// colour shading with cache: sh('#aabbcc', 0.7) -> darker rgb()
const _shc = new Map();
function sh(hex, k = 1) {
  if (k === 1 && hex[0] !== '#') return hex;
  const key = hex + k.toFixed(2);
  let v = _shc.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
    const b = Math.min(255, Math.round((n & 255) * k));
    v = `rgb(${r},${g},${b})`; _shc.set(key, v);
  }
  return v;
}
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
