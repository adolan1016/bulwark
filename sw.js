// Bulwark offline cache: everything the game needs is stored on first visit.
const CACHE = 'bulwark-web-9ead37dc', ART = 'bulwark-art-29c4b9fe';
const FILES = [
  './', './css/style.css', './img/title.webp', './art/ghost.js', './css/hub.css', './css/saga.css', './manifest.json',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './js/phaser.js', './js/web.js', './fonts/barlow-400-latin-ext.woff2', './fonts/barlow-400-latin.woff2', './fonts/barlow-500-latin-ext.woff2', './fonts/barlow-500-latin.woff2', './fonts/barlow-600-latin-ext.woff2', './fonts/barlow-600-latin.woff2', './fonts/chakra-petch-500-latin-ext.woff2', './fonts/chakra-petch-500-latin.woff2', './fonts/chakra-petch-600-latin-ext.woff2', './fonts/chakra-petch-600-latin.woff2', './fonts/chakra-petch-700-latin-ext.woff2', './fonts/chakra-petch-700-latin.woff2', './fonts/fonts.css', './js/util.js', './js/data.js', './js/synth.js', './js/audio.js', './js/map.js', './js/battle.js', './js/ai.js',
  './js/render.js', './js/pixel.js', './js/gl3.js', './js/look3d.js', './js/icons.js', './js/meta.js', './js/qr.js', './js/tacui.js', './js/tutorial.js', './js/pad.js', './js/editor.js', './js/remote.js', './js/report.js', './js/campaign.js', './js/hq.js', './js/menu.js', './js/main.js', './js/cast.js', './js/figure.js', './js/wardrobe.js', './js/choir.js', './js/places.js', './js/booth.js', './js/arcs.js', './js/play.js', './js/stage.js', './js/cmd.js', './js/run.js', './js/hub.js', './js/flow.js', './js/ops.js', './js/saga.js', './js/scenes.js', './js/skin.js', './js/foes.js', './js/duet.js', './js/share.js', './js/kit.js', './js/proto.js', './js/review.js',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bulwark') && k !== CACHE && k !== ART).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== self.location.origin && !font) return;
  if (font) { // fonts rarely change: cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(resp => { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return resp; })));
    return;
  }
  if (/\/art\/[^/]+\.js$/.test(url.pathname)) { // models: stored once, then read from this device
    e.respondWith(caches.open(ART).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; })))); return;
  }
  // game files: network first so updates arrive, cache when offline
  // pages: never hand the browser a redirected response (some static servers send /index.html -> /)
  const clean = r => (r && r.redirected) ? r.blob().then(b => new Response(b, { status: 200, headers: r.headers })) : r;
  const nav = req.mode === 'navigate';
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(resp => {
    if (resp && resp.ok && !resp.redirected) { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(nav ? './' : req, cp)); }
    return resp;
  }).catch(() => caches.match(nav ? './' : req).then(hit => hit || caches.match('./')).then(clean)));
});
