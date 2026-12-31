'use strict';
// ---------- Map objects, floors and procedural generation ----------
// cover: 1 half, 2 full. los: blocks line of sight. vault: can be climbed over (costs extra, cannot stand on).
const OBJ = {
  wall: { name: 'Wall', cover: 2, los: true, hp: 6, h: 46 },
  window: { name: 'Window', cover: 1, vault: true, hp: 2, h: 46 },
  lowwall: { name: 'Low wall', cover: 1, vault: true, hp: 4, h: 14 },
  sandbag: { name: 'Sandbags', cover: 1, vault: true, hp: 5, h: 15 },
  fence: { name: 'Fence', cover: 1, vault: true, hp: 2, h: 16 },
  log: { name: 'Fallen log', cover: 1, vault: true, hp: 4, h: 12 },
  crate: { name: 'Crate', cover: 1, hp: 3, h: 22 },
  hay: { name: 'Hay bale', cover: 1, hp: 2, h: 20 },
  console: { name: 'Terminal', cover: 1, hp: 3, h: 22 },
  car: { name: 'Vehicle', cover: 2, hp: 6, h: 26, explosive: { r: 1.5, dmg: [3, 4] } },
  barrel: { name: 'Fuel drum', cover: 1, hp: 1, h: 20, explosive: { r: 1.6, dmg: [3, 5] } },
  container: { name: 'Cargo container', cover: 2, los: true, hp: 14, h: 44 },
  tree: { name: 'Tree', cover: 2, hp: 5, h: 62 },
  rock: { name: 'Rock', cover: 2, los: true, hp: 14, h: 32 },
  stone: { name: 'Boulder', cover: 1, hp: 10, h: 16 },
  crystal: { name: 'Choir crystal', cover: 2, los: true, hp: 10, h: 58 },
  shard: { name: 'Crystal shard', cover: 1, hp: 4, h: 22 },
  barricade: { name: 'Barricade', cover: 1, hp: 4, h: 18 },
  barricade2: { name: 'Hardened barricade', cover: 2, hp: 7, h: 28 },
  thinwall: { name: 'Thin wall', cover: 2, los: true, hp: 2, h: 40 },
  water: { name: 'Water', cover: 0, hp: 99999, h: 0, water: true, flat: true },
};

// hand-made set pieces stamped into generated maps (rotated at random). Legend:
// # wall, w window, p thin wall (breaks easily), l low wall, s sandbags, c crate, b barrel, h hay, f fence, k container,
// o boulder, x barricade, q terminal, C crystal, S shard, i indoor floor, m raised indoor floor (a loft or upper floor),
// ^ raised ground, = stairs, L raised ground with a parapet, R rubble, . open ground
const PREFABS = [
  { id: 'checkpoint', biomes: ['urban', 'industrial', 'desert', 'base'], rows: ['.s.........s.', '.s.x.....x.s.', '####p...p####', '..^^.....^^..', '..=^.....^=..', '.....c.c.....'] },
  { id: 'barn', biomes: ['rural', 'forest'], rows: ['fff.....fff', '...........', '.###w.w###.', '.#mmm=iih#.', '.#mmmiiii#.', '.#iiiiihc#.', '.###w.w###.', '..h.....o..'] },
  { id: 'townhouse', biomes: ['urban', 'base'], rows: ['###w.w###', '#mmmm=ii#', '#mmmmiic#', 'wiiiqiiiw', '#iiiiiii#', '###w.w###', '..l...l..'] },
  { id: 'chapel', biomes: ['forest', 'rural'], rows: ['..#p#p#..', '.#R...R#.', '#.......#', 'p..o....p', '#...^...#', 'p..=^^..p', '#.......#', '.#R...R#.', '..#p.p#..'] },
  { id: 'depot', biomes: ['industrial', 'base', 'urban'], rows: ['kk..kkk..kk..', 'kk..kkk..kk..', '.............', '..s..^^^..s..', '..s..=^^..s..', '.............', '.kkk..b..kkk.', '.kkk.....kkk.'] },
  { id: 'overpass', biomes: ['urban', 'industrial'], rows: ['..............', '..LLL^LL^LLL..', '.=^^^^^^^^^^=.', '.=^^^^^^^^^^=.', '..LLL^LL^LLL..', '..............'] },
  { id: 'bunker', biomes: ['desert', 'base', 'rural'], rows: ['...sss...', '.ss...ss.', '.s.....s.', 's..^^^..s', 's..^^^..s', 's..^=^..s', '.s.....s.', '.ss...ss.', '...s.s...'] },
  { id: 'grove', biomes: ['spire'], rows: ['...C.C...', '.C.....C.', '..S...S..', 'C..^^^..C', '...^^^...', 'C..^=^..C', '..S...S..', '.C.....C.', '...C.C...'] },
];
const PF_OBJ = { '#': 'wall', w: 'window', p: 'thinwall', l: 'lowwall', s: 'sandbag', c: 'crate', b: 'barrel', h: 'hay', f: 'fence', k: 'container', o: 'stone', x: 'barricade', q: 'console', C: 'crystal', S: 'shard' };
function rotRows(rows, n) { let g = rows.map(r => r.split('')); for (let k = 0; k < n; k++) { const h = g.length, w = g[0].length; const o = []; for (let x = 0; x < w; x++) { const row = []; for (let y = h - 1; y >= 0; y--) row.push(g[y][x]); o.push(row); } g = o; } return g; }

const FLOORS = {
  grass: ['#3a4a32', '#40513a', '#36452f'],
  dirt: ['#4e4435', '#554a3a', '#493f31'],
  sand: ['#86734e', '#8f7b55', '#7f6c49'],
  asphalt: ['#2c3135', '#2f3539', '#292e32'],
  concrete: ['#50575a', '#565d60', '#4b5255'],
  wood: ['#5a4531', '#614e39', '#54412e'],
  tile: ['#676c6b', '#6d7271', '#626766'],
  metal: ['#3d464c', '#434c52', '#384147'],
  gravel: ['#4a4b47', '#50514c', '#454641'],
  spire: ['#211829', '#261c2f', '#1d1524'],
};

const BIOMES = {
  urban: { base: 'concrete', inside: 'tile', wall: '#6f767c', buildings: [4, 6], bsize: [5, 9], dens: 30,
    clusters: { lowwall: 3, car: 3, crate: 2, barrel: 1, tree: 1, sandbag: 1, container: 1 } },
  rural: { base: 'grass', inside: 'wood', wall: '#8a7a62', buildings: [2, 3], bsize: [5, 7], dens: 34,
    clusters: { fence: 3, hay: 2, tree: 3, stone: 1, crate: 1, car: 1, log: 1 } },
  forest: { base: 'grass', inside: 'wood', wall: '#7a6a52', buildings: [1, 2], bsize: [4, 6], dens: 26,
    clusters: { tree: 6, rock: 2, log: 2, stone: 2 } },
  industrial: { base: 'concrete', inside: 'metal', wall: '#5f6870', buildings: [2, 3], bsize: [7, 10], dens: 30,
    clusters: { container: 4, crate: 3, barrel: 2, sandbag: 2, lowwall: 1, car: 1 } },
  desert: { base: 'sand', inside: 'dirt', wall: '#a58a64', buildings: [3, 4], bsize: [4, 6], dens: 34,
    clusters: { rock: 3, stone: 2, sandbag: 2, car: 1, crate: 1, lowwall: 2 } },
  base: { base: 'metal', inside: 'tile', wall: '#5a646c', buildings: [4, 6], bsize: [5, 8], dens: 26,
    clusters: { console: 3, crate: 3, container: 2, sandbag: 2, lowwall: 2, barrel: 1 } },
  spire: { base: 'spire', inside: 'metal', wall: '#4a3d58', buildings: [0, 0], bsize: [5, 7], dens: 28,
    clusters: { crystal: 4, shard: 4, rock: 1 } },
};

function genMap(spec) {
  const S = spec.size, W = S, H = S;
  const bio = BIOMES[spec.biome] || BIOMES.urban;
  const tiles = [];
  for (let i = 0; i < W * H; i++) tiles.push({ f: bio.base, v: ri(0, 2), o: null, hp: 0, inside: false, mark: 0, scorch: 0, rubble: null, e: 0, stair: false });
  const at = (x, y) => tiles[y * W + x];
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const reserved = new Uint8Array(W * H);
  const res = (x, y) => { if (ok(x, y)) reserved[y * W + x] = 1; };
  const isRes = (x, y) => reserved[y * W + x] === 1;

  // spawn zone: bottom of the screen (high x, high y)
  const scx = W - 4, scy = H - 4;
  for (let y = H - 8; y < H; y++) for (let x = W - 8; x < W; x++) res(x, y);

  // ground patterns
  const blob = (f, n, len) => {
    for (let k = 0; k < n; k++) {
      let x = ri(0, W - 1), y = ri(0, H - 1);
      for (let s = 0; s < len; s++) { if (ok(x, y)) at(x, y).f = f; x += ri(-1, 1); y += ri(-1, 1); }
    }
  };
  if (spec.biome === 'urban' || spec.biome === 'industrial') {
    const roads = [];
    const ry = ri(Math.floor(H * 0.3), Math.floor(H * 0.55)), rx = ri(Math.floor(W * 0.3), Math.floor(W * 0.55));
    for (let x = 0; x < W; x++) for (let d = 0; d < 3; d++) { const t = at(x, ry + d); t.f = 'asphalt'; if (d === 1 && x % 3 !== 0) t.mark = 1; }
    for (let y = 0; y < H; y++) for (let d = 0; d < 3; d++) { const t = at(rx + d, y); t.f = 'asphalt'; if (d === 1 && y % 3 !== 0) t.mark = 2; }
    roads.push(ry, rx);
    if (spec.biome === 'industrial') blob('metal', 6, 30);
    blob('gravel', 4, 20);
  } else if (spec.biome === 'rural') { blob('dirt', 8, 40); for (let y = 0; y < H; y++) { const x = Math.floor(W * 0.5 + Math.sin(y / 5) * 3); for (let d = 0; d < 2; d++) if (ok(x + d, y)) at(x + d, y).f = 'dirt'; } }
  else if (spec.biome === 'forest') blob('dirt', 7, 30);
  else if (spec.biome === 'desert') { blob('dirt', 6, 40); blob('gravel', 4, 20); }
  else if (spec.biome === 'spire') { for (let i = 0; i < W * H; i++) if (rnd() < 0.06) tiles[i].mark = 3; }

  // rivers and ponds
  if (S >= 34 && spec.type !== 'final' && ['forest', 'rural', 'urban', 'industrial'].includes(spec.biome) && rnd() < 0.6) {
    const horiz = rnd() < 0.5, w = ri(2, 3);
    let c = ri(Math.floor(S * 0.25), Math.floor(S * 0.5));
    const bridges = []; const nbr = ri(2, 3) + (S >= 44 ? 1 : 0);
    for (let i = 0; i < nbr; i++) bridges.push(Math.floor((i + 0.5) * S / nbr) + ri(-2, 2));
    const urbanCanal = spec.biome === 'urban' || spec.biome === 'industrial';
    for (let t = 0; t < S; t++) {
      if (!urbanCanal && rnd() < 0.35) c = clamp(c + ri(-1, 1), 4, S - 12 - w);
      const onBridge = bridges.some(b => Math.abs(b - t) <= 1);
      for (let d = 0; d < w; d++) {
        const x = horiz ? t : c + d, y = horiz ? c + d : t;
        if (!ok(x, y) || isRes(x, y)) continue;
        const tt = at(x, y); tt.mark = 0;
        if (onBridge) { tt.f = 'wood'; tt.bridge = horiz ? 2 : 1; tt.o = null; }
        else { tt.o = 'water'; tt.f = 'dirt'; }
      }
    }
  }
  if (S >= 34 && (spec.biome === 'forest' || spec.biome === 'rural') && rnd() < 0.7) {
    for (let k = 0, n = ri(1, 2) + (S >= 44 ? 1 : 0); k < n; k++) {
      const px = ri(4, S - 12), py = ri(4, S - 12), rx = ri(2, 3) + rnd(), ry = ri(2, 3) + rnd();
      for (let y = py - 4; y <= py + 4; y++) for (let x = px - 4; x <= px + 4; x++) if (ok(x, y) && !isRes(x, y) && ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2 <= 1) { at(x, y).o = 'water'; at(x, y).f = 'dirt'; at(x, y).mark = 0; }
    }
  }
  // raised ground: ridges and mesas outdoors, rooftop decks in built-up areas, always reached by stairs
  {
    const organic = !['urban', 'industrial', 'base'].includes(spec.biome);
    const nPlat = Math.max(1, Math.round(ri(1, 3) * (W * H) / 1100));
    for (let k = 0, tries = 0; k < nPlat && tries < 120; tries++) {
      const pw = ri(3, 6), ph = ri(3, 6), x0 = ri(2, W - pw - 3), y0 = ri(2, H - ph - 3);
      let bad = false;
      for (let y = y0 - 1; y <= y0 + ph && !bad; y++) for (let x = x0 - 1; x <= x0 + pw; x++) { const t = at(x, y); if (!ok(x, y) || isRes(x, y) || t.o || t.bridge || t.e) { bad = true; break; } }
      if (bad) continue;
      k++;
      const cells = [];
      for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) {
        if (organic && (x === x0 || x === x0 + pw - 1) && (y === y0 || y === y0 + ph - 1) && rnd() < 0.7) continue;
        const t = at(x, y); t.e = 1; cells.push([x, y]);
        if (!organic) { t.f = spec.biome === 'urban' ? 'concrete' : 'metal'; t.mark = 0; }
        else if (spec.biome !== 'spire') t.f = rnd() < 0.5 ? 'gravel' : t.f;
      }
      const rim = cells.filter(([x, y]) => D4.some(([dx, dy]) => ok(x + dx, y + dy) && !at(x + dx, y + dy).e));
      const stairs = shuffle(rim.filter(([x, y]) => D4.some(([dx, dy]) => ok(x + dx, y + dy) && !at(x + dx, y + dy).e && !at(x + dx, y + dy).o))).slice(0, 2);
      stairs.forEach(([x, y]) => { at(x, y).stair = true; });
      for (const [x, y] of rim) {
        if (at(x, y).stair) continue;
        if (!organic && rnd() < 0.35) at(x, y).o = pick(['lowwall', 'sandbag', 'crate']);
        else if (organic && rnd() < 0.15) at(x, y).o = spec.biome === 'spire' ? 'shard' : pick(['stone', 'tree']);
      }
    }
  }
  // hand-made set pieces: checkpoints, barns with haylofts, townhouses with an upper floor, ruins, depots, overpasses, bunkers
  {
    const pieces = PREFABS.filter(p => p.biomes.includes(spec.biome));
    const want = !pieces.length || spec.type === 'final' ? 0 : (S >= 40 ? 2 : 1) - (rnd() < 0.2 ? 1 : 0);
    for (let k = 0, tries = 0; k < want && tries < 80; tries++) {
      const P = pick(pieces); const g = rotRows(P.rows, ri(0, 3)); const ph = g.length, pw = g[0].length;
      const x0 = ri(2, W - pw - 3), y0 = ri(2, H - ph - 3);
      if (dist(x0 + pw / 2, y0 + ph / 2, scx, scy) < 12) continue;
      let bad = false;
      for (let y = y0 - 1; y <= y0 + ph && !bad; y++) for (let x = x0 - 1; x <= x0 + pw; x++) { if (!ok(x, y)) continue; const t = at(x, y); if (isRes(x, y) || t.o || t.bridge || t.e || t.pre) { bad = true; break; } }
      if (bad) continue;
      k++;
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
        const ch = g[y][x], t = at(x0 + x, y0 + y); t.pre = true; t.mark = 0;
        if (PF_OBJ[ch]) { t.o = PF_OBJ[ch]; t.v = ri(0, 2); if (ch === '#' || ch === 'w') t.inside = true; }
        else if (ch === 'i') { t.f = bio.inside; t.inside = true; }
        else if (ch === 'm') { t.f = bio.inside; t.inside = true; t.e = 1; }
        else if (ch === '^' || ch === '=' || ch === 'L') { t.e = 1; if (ch === '=') t.stair = true; if (ch === 'L') t.o = 'lowwall'; if (!['rural', 'forest', 'desert', 'spire'].includes(spec.biome)) t.f = spec.biome === 'urban' ? 'concrete' : 'metal'; }
        else if (ch === 'R') t.rubble = 'wall';
      }
    }
  }
  // buildings (count scales with map area)
  const buildings = [];
  const areaK = (W * H) / 900;
  const nb = Math.round(ri(bio.buildings[0], bio.buildings[1]) * areaK);
  for (let k = 0, tries = 0; k < nb && tries < 160 + nb * 40; tries++) {
    const bw = ri(bio.bsize[0], bio.bsize[1]), bh = ri(bio.bsize[0], bio.bsize[1]);
    const x0 = ri(1, W - bw - 2), y0 = ri(1, H - bh - 2);
    let bad = false;
    for (let y = y0 - 2; y < y0 + bh + 2 && !bad; y++) for (let x = x0 - 2; x < x0 + bw + 2; x++) {
      if (!ok(x, y)) continue;
      if (isRes(x, y) || at(x, y).inside || at(x, y).o || at(x, y).bridge || at(x, y).e || at(x, y).pre) { bad = true; break; }
      if ((spec.biome === 'urban' || spec.biome === 'industrial') && at(x, y).f === 'asphalt' && x >= x0 && x < x0 + bw && y >= y0 && y < y0 + bh) { bad = true; break; }
    }
    if (bad) continue;
    k++;
    buildings.push({ x0, y0, w: bw, h: bh });
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) {
      const t = at(x, y); t.f = bio.inside; t.inside = true;
      const edge = x === x0 || y === y0 || x === x0 + bw - 1 || y === y0 + bh - 1;
      if (edge) { const corner = (x === x0 || x === x0 + bw - 1) && (y === y0 || y === y0 + bh - 1); t.o = (!corner && rnd() < 0.28) ? 'window' : 'wall'; }
    }
    // doors: at least two on different sides
    const sides = shuffle([0, 1, 2, 3]).slice(0, ri(2, 3));
    for (const s of sides) {
      let dx, dy;
      if (s === 0) { dx = ri(x0 + 1, x0 + bw - 2); dy = y0; }
      else if (s === 1) { dx = ri(x0 + 1, x0 + bw - 2); dy = y0 + bh - 1; }
      else if (s === 2) { dx = x0; dy = ri(y0 + 1, y0 + bh - 2); }
      else { dx = x0 + bw - 1; dy = ri(y0 + 1, y0 + bh - 2); }
      at(dx, dy).o = null;
      // keep the outside of each door clear
      for (const [ox, oy] of D4) res(dx + ox, dy + oy);
    }
    // interior partition for large buildings
    if (bw >= 7 && rnd() < 0.6) {
      const px = x0 + Math.floor(bw / 2); const gap = ri(y0 + 1, y0 + bh - 2);
      for (let y = y0 + 1; y < y0 + bh - 1; y++) if (y !== gap) at(px, y).o = 'wall';
      res(px - 1, gap); res(px + 1, gap);
    }
    // interior cover
    const nIn = Math.floor((bw * bh) / 18);
    for (let n = 0; n < nIn; n++) {
      const x = ri(x0 + 1, x0 + bw - 2), y = ri(y0 + 1, y0 + bh - 2);
      if (!at(x, y).o && !isRes(x, y)) at(x, y).o = pick(spec.biome === 'industrial' || spec.biome === 'urban' ? ['crate', 'console', 'crate'] : ['crate', 'crate', 'barrel']);
    }
  }

  // scatter clusters
  const free = (x, y) => ok(x, y) && !at(x, y).o && !isRes(x, y) && !at(x, y).inside && !at(x, y).bridge && !at(x, y).stair && !at(x, y).pre;
  const nClusters = Math.floor((W * H) / bio.dens);
  for (let c = 0; c < nClusters; c++) {
    const type = wpick(bio.clusters);
    let x = ri(1, W - 2), y = ri(1, H - 2);
    if (type === 'car' && (spec.biome === 'urban' || spec.biome === 'industrial')) {
      for (let t = 0; t < 10 && at(x, y).f !== 'asphalt'; t++) { x = ri(1, W - 2); y = ri(1, H - 2); }
    }
    if (!free(x, y)) continue;
    if (['lowwall', 'fence', 'sandbag', 'log', 'container'].includes(type)) {
      const horiz = rnd() < 0.5, len = type === 'container' ? ri(1, 3) : ri(2, 4);
      for (let k = 0; k < len; k++) { const xx = horiz ? x + k : x, yy = horiz ? y : y + k; if (free(xx, yy)) { at(xx, yy).o = type; at(xx, yy).v = ri(0, 2); } }
      if (type === 'sandbag' && rnd() < 0.5) { const xx = horiz ? x : x + 1, yy = horiz ? y + 1 : y; if (free(xx, yy)) at(xx, yy).o = 'sandbag'; }
    } else if (['crate', 'hay', 'stone', 'barrel'].includes(type)) {
      const n = ri(1, 3); let xx = x, yy = y;
      for (let k = 0; k < n; k++) { if (free(xx, yy)) at(xx, yy).o = (type === 'crate' && rnd() < 0.25) ? 'barrel' : type; const d = pick(D4); xx += d[0]; yy += d[1]; }
    } else if (['tree', 'crystal', 'shard'].includes(type)) {
      const n = ri(2, 5); let xx = x, yy = y;
      for (let k = 0; k < n; k++) { if (free(xx, yy)) { at(xx, yy).o = (type === 'crystal' && rnd() < 0.4) ? 'shard' : type; at(xx, yy).v = ri(0, 2); } const d = pick(D8); xx += d[0] * ri(1, 2); yy += d[1] * ri(1, 2); }
    } else { at(x, y).o = type; at(x, y).v = ri(0, 2); }
  }

  // final: spire heart arena
  let heart = null;
  if (spec.type === 'final') {
    heart = { x: Math.floor(W * 0.28), y: Math.floor(H * 0.28) };
    for (let y = heart.y - 3; y <= heart.y + 3; y++) for (let x = heart.x - 3; x <= heart.x + 3; x++) if (ok(x, y)) { at(x, y).o = null; at(x, y).f = 'metal'; at(x, y).e = 0; at(x, y).stair = false; }
    for (let a = 0; a < 14; a++) { const ang = a / 14 * TAU; const x = Math.round(heart.x + Math.cos(ang) * 5), y = Math.round(heart.y + Math.sin(ang) * 5); if (ok(x, y) && rnd() < 0.7) at(x, y).o = rnd() < 0.5 ? 'crystal' : 'shard'; }
  }

  for (const t of tiles) delete t.pre;
  // set object hp
  for (const t of tiles) if (t.o) t.hp = OBJ[t.o].hp;

  // connectivity: every open tile must be reachable from spawn
  const passable = (x, y) => { const o = at(x, y).o; return !o || OBJ[o].vault; };
  for (let iter = 0; iter < 60; iter++) {
    const seen = new Uint8Array(W * H); const q = [[scx, scy]]; seen[scy * W + scx] = 1;
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (ok(nx, ny) && !seen[ny * W + nx] && passable(nx, ny) && (at(nx, ny).e === at(x, y).e || at(nx, ny).stair || at(x, y).stair)) { seen[ny * W + nx] = 1; q.push([nx, ny]); } } }
    let ux = -1, uy = -1;
    for (let i = 0; i < W * H; i++) if (!seen[i] && !tiles[i].o) { ux = i % W; uy = (i / W) | 0; break; }
    if (ux < 0) break;
    let x = ux, y = uy;
    for (let s = 0; s < W + H; s++) {
      if (seen[y * W + x] && !(x === ux && y === uy)) break;
      const o = at(x, y).o; if (o && !OBJ[o].vault) { if (OBJ[o].water) { at(x, y).f = 'wood'; at(x, y).bridge = 3; } else at(x, y).rubble = 'wall'; at(x, y).o = null; }
      const dx = scx - x, dy = scy - y; let nx = x, ny = y;
      if (Math.abs(dx) >= Math.abs(dy)) nx += Math.sign(dx); else ny += Math.sign(dy);
      if (at(nx, ny).e !== at(x, y).e && !at(nx, ny).stair && !at(x, y).stair) { const hi = at(nx, ny).e > at(x, y).e ? at(nx, ny) : at(x, y); hi.stair = true; if (hi.o && !OBJ[hi.o].vault) hi.o = null; }
      x = nx; y = ny;
    }
  }

  const openTile = (x, y) => ok(x, y) && !at(x, y).o;
  const spawnTiles = [];
  for (let y = H - 7; y < H - 1; y++) for (let x = W - 7; x < W - 1; x++) if (openTile(x, y)) spawnTiles.push([x, y]);
  spawnTiles.sort((a, b) => dist(a[0], a[1], scx, scy) - dist(b[0], b[1], scx, scy));

  // objective location: far from spawn, prefer inside a building
  let objective = null;
  if (!['purge', 'final', 'escort', 'defense'].includes(spec.type)) {
    const cands = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (openTile(x, y) && dist(x, y, scx, scy) > S * 0.62) cands.push([x, y, at(x, y).inside ? 2 : 0]);
    shuffle(cands); cands.sort((a, b) => b[2] - a[2]);
    if (cands.length) objective = { x: cands[0][0], y: cands[0][1] };
    else objective = { x: 3, y: 3 };
    at(objective.x, objective.y).o = null;
  }

  // evac zone
  let evac = null;
  if (['recover', 'rescue', 'sabotage', 'escort', 'hunt'].includes(spec.type)) {
    let best = null, bs = -1e9;
    for (let k = 0; k < 120; k++) {
      const x = ri(2, W - 3), y = ri(2, H - 3);
      const dObj = objective ? dist(x, y, objective.x, objective.y) : 10, dSp = dist(x, y, scx, scy);
      let s = spec.type === 'sabotage' ? -Math.abs(dSp - S * 0.25) : spec.type === 'escort' ? dSp + rnd() * 4 : -Math.abs(dObj - S * 0.5) + Math.min(dSp, S * 0.4) * 0.5;
      if (dSp < 6) s -= 20;
      for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) if (ok(xx, yy) && (at(xx, yy).e || at(xx, yy).inside)) s -= 50;
      if (s > bs) { bs = s; best = { x, y }; }
    }
    evac = best;
    for (let y = evac.y - 1; y <= evac.y + 1; y++) for (let x = evac.x - 1; x <= evac.x + 1; x++) if (ok(x, y)) { if (at(x, y).o) at(x, y).rubble = at(x, y).o; at(x, y).o = null; }
  }

  // pod locations
  const podSpots = [];
  const want = spec.pods;
  for (let minD = Math.max(7, Math.floor(S * 0.24)); podSpots.length < want && minD >= 3; minD -= 2) {
    for (let k = 0; k < 400 && podSpots.length < want; k++) {
      const x = ri(1, W - 2), y = ri(1, H - 2);
      if (!openTile(x, y)) continue;
      if (dist(x, y, scx, scy) < Math.max(15.5, S * 0.5) - (minD < 5 ? 3 : 0)) continue;
      if (evac && dist(x, y, evac.x, evac.y) < 4) continue;
      if (podSpots.some(p => dist(p[0], p[1], x, y) < minD)) continue;
      podSpots.push([x, y]);
    }
  }
  // base defense: the reactor sits just outside the squad's start, in a cleared chamber
  let core = null;
  if (spec.type === 'defense') {
    core = { x: scx - 6, y: scy - 6 };
    for (let y = core.y - 1; y <= core.y + 1; y++) for (let x = core.x - 1; x <= core.x + 1; x++) if (ok(x, y)) { const t = at(x, y); if (t.o) t.rubble = t.o; t.o = null; t.e = 0; t.stair = false; t.f = 'metal'; }
  }
  return { W, H, tiles, spawnTiles, objective, evac, podSpots, heart, core, spawn: { x: scx, y: scy } };
}
