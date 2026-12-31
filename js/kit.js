'use strict';
// ---------- The character kit: a character is a list of parts, each in a slot, all on one skeleton ----------
// Nothing here touches rules or saves. It only decides which pieces of which model files are drawn, and refuses combinations that would leave a hole.
const Kit = {
  RIG: 31,
  // slot: [name, what it belongs to, must be filled]
  SLOT: { body: ['Hands and arms', 'Body', 1], head: ['Head', 'Heads', 1], face: ['Face', 'Facial features', 1], hair: ['Hair', 'Hair'], top: ['Shirt', 'Clothing', 1], legs: ['Trousers', 'Clothing', 1], coat: ['Coat', 'Clothing'], hands: ['Wrist wraps', 'Clothing'], chest: ['Chest armor', 'Armor'], shoulder: ['Shoulder', 'Armor'], knees: ['Knees', 'Armor'], feet: ['Boots', 'Footwear', 1], hat: ['Headwear', 'Headwear'], eyes: ['Goggles', 'Headwear'], back: ['Back', 'Back equipment'], tool: ['Tool', 'Back equipment'], belt: ['Belt', 'Belts and accessories'], gear: ['Radio', 'Belts and accessories'], neck: ['Mask', 'Belts and accessories'], weapon: ['Weapon', 'Weapons'] },
  HEAD: { head: 1, face: 1, hair: 1, hat: 1, eyes: 1 }, // these grow a little at battle distance, together
  // where loose equipment may be fixed: the joint it follows, and the point on the resting body, in model units (x left, y up from the floor, z forward)
  SOCKET: { 'chest.right': ['chest', [-0.186, 1.537, 0.121]], 'back.middle': ['chest', [0, 1.41, -0.17]], 'back.right': ['chest', [0.0, 1.44, -0.21]], 'hip.left': ['skL', [0.275, 0.99, 0.03]], 'hip.right': ['pelvis', [-0.215, 1.10, 0.02]], 'thigh.left': ['thigh.L', [0.262, 0.80, 0.06]], 'thigh.right': ['thigh.R', [-0.262, 0.80, 0.06]], 'shoulder.left': ['uarm.L', [0.24, 1.63, 0.03]], 'shoulder.right': ['uarm.R', [-0.24, 1.63, 0.03]] },
  // part: slot, name, pieces [file, group, tag]. covers: tags it hides on other parts. hat: hair above this line (height, lean) is tucked away. needs: slots that must hold exactly this part. test: only for the fitting room.
  PART: {
    'torch.body': { slot: 'body', name: 'Torch', p: [['p_torch', 'hands']] },
    'torch.head': { slot: 'head', name: 'Torch', p: [['p_torch_h', '*']] },
    'torch.face': { slot: 'face', name: 'Torch', eye: '#e8761f', skin: '#d99a74' },
    'torch.hair': { slot: 'hair', name: 'High ponytail', col: ['#b8241f', '#ff8436'], p: [['p_torch_s', 'crown', 'crown'], ['p_torch_s', 'fringe', 'fringe'], ['p_torch_s', 'sides', 'sides'], ['p_torch_s', 'tail', 'tail']], fill: { eyes: 'torch.band' } },
    'torch.shirt': { slot: 'top', name: 'Black shirt', p: [['p_torch', 'collar'], ['p_torch', 'shirt']], needs: { coat: 'torch.coat', chest: 'torch.plate' }, else: 'test.shirt' }, // trimmed to what shows between coat and plate
    'torch.trousers': { slot: 'legs', name: 'Turnout trousers', p: [['p_torch', 'trousers']], needs: { coat: 'torch.coat' }, else: 'test.trousers' }, // open at the back and hips, where the coat hides it
    'test.trousers': { slot: 'legs', name: 'Field trousers', test: 1, p: [['t_trousers', '*']] },
    'torch.coat': { slot: 'coat', name: 'Turnout coat', p: [['p_torch', 'coat']], covers: ['arms'] },
    'torch.wraps': { slot: 'hands', name: 'Wraps', p: [['p_torch', 'wraps']] },
    'torch.plate': { slot: 'chest', name: 'E9 breastplate', p: [['p_torch', 'plate']] },
    'torch.pauldron': { slot: 'shoulder', name: 'Engine 9', p: [['p_torch', 'pauldron']] },
    'torch.kneepads': { slot: 'knees', name: 'Hard pads', p: [['p_torch', 'kneepads']] },
    'torch.boots': { slot: 'feet', name: 'Fire boots', p: [['p_torch', 'boots']] },
    'torch.goggles': { slot: 'eyes', name: 'Goggles', p: [['p_torch_s', 'goggles', 'brow']] },
    'torch.band': { slot: 'eyes', name: 'Headband', p: [['p_torch_s', 'band', 'brow']] }, // the hair is trimmed under the goggles strap; this covers the same strip
    'torch.bottle': { slot: 'back', name: 'Air bottle', p: [['p_torch', 'bottle']] },
    'torch.axe': { slot: 'tool', name: 'Rescue axe', p: [['p_torch', 'axe']] },
    'torch.belt': { slot: 'belt', name: 'Buckle', p: [['p_torch', 'belt']], needs: { coat: 'torch.coat' } },
    'torch.radio': { slot: 'gear', name: 'On the chest', p: [['p_torch', 'radio']] },
    'torch.mask': { slot: 'neck', name: 'Mask and harness', p: [['p_torch', 'mask']] },
    'torch.shotgun': { slot: 'weapon', name: 'Her shotgun', gun: 'p_torch_g', fam: 'shotgun' },
    // fitting-room parts: recruit kit already in the game, refitted to these proportions. They prove the system; they are not new designs.
    'test.shirt': { slot: 'top', name: 'Base shirt', test: 1, p: [['t_shirt', 'body'], ['t_shirt', 'sleeves', 'arms'], ['p_torch', 'collar']] },
    'test.vest': { slot: 'chest', name: 'Breacher plate', test: 1, p: [['t_vest', '*']] },
    'test.poncho': { slot: 'coat', name: 'Marksman cloak', test: 1, p: [['t_poncho', '*']], clash: ['back', 'tool', 'shoulder', 'neck'] },
    'test.boots': { slot: 'feet', name: 'Field boots', test: 1, p: [['t_boots', '*']] },
    'test.pack': { slot: 'back', name: 'Engineer pack', test: 1, p: [['t_pack', '*']], clash: ['tool', 'neck'] },
    'test.pouches': { slot: 'belt', name: 'Pouches', test: 1, p: [['t_pouch', '*']] },
    'test.helmet': { slot: 'hat', name: 'Helmet', test: 1, p: [['t_helmet', '*']], covers: ['tail', 'brow'], hat: [0.882, -0.37] },
    'test.cap': { slot: 'hat', name: 'Cap', test: 1, p: [['t_cap', '*']], covers: ['tail', 'brow'], hat: [0.93, -0.25] },
    'test.headset': { slot: 'hat', name: 'Headset', test: 1, p: [['t_headset', '*']] },
    'test.gas': { slot: 'neck', name: 'Gas mask', test: 1, top: 1, p: [['t_gas', '*']] },
    'test.crop': { slot: 'hair', name: 'Cropped', test: 1, col: ['#2a2530', '#5b5f86'], p: [['p_torch_s', 'crown', 'crown'], ['p_torch_s', 'fringe', 'fringe'], ['p_torch_s', 'sides', 'sides'], ['p_torch_s', 'under']], fill: { eyes: 'torch.band' } },
    'test.face': { slot: 'face', name: 'Mirrored, blue eyes', test: 1, tex: 't_face', eye: '#3f8fd0', skin: '#e3b08c' },
    'test.head': { slot: 'head', name: 'Narrow jaw', test: 1, p: [['t_head', '*']] },
    'test.hipradio': { slot: 'gear', name: 'On the hip', test: 1, p: [['p_torch', 'radio']], from: 'chest.right', to: 'hip.left' },
    'test.rifle': { slot: 'weapon', name: 'Rifle', test: 1, fam: 'rifle' }, 'test.longrifle': { slot: 'weapon', name: 'Long rifle', test: 1, fam: 'longrifle' }, 'test.pistol': { slot: 'weapon', name: 'Pistol', test: 1, fam: 'pistol' }, 'test.cannon': { slot: 'weapon', name: 'Cannon', test: 1, fam: 'cannon' }, 'test.blade': { slot: 'weapon', name: 'Blade', test: 1, fam: 'blade' },
  },
  // a character is this and nothing more
  WHO: { torch: { body: 'torch.body', head: 'torch.head', face: 'torch.face', hair: 'torch.hair', top: 'torch.shirt', legs: 'torch.trousers', coat: 'torch.coat', hands: 'torch.wraps', chest: 'torch.plate', shoulder: 'torch.pauldron', knees: 'torch.kneepads', feet: 'torch.boots', eyes: 'torch.goggles', back: 'torch.bottle', tool: 'torch.axe', belt: 'torch.belt', gear: 'torch.radio', neck: 'torch.mask', weapon: 'torch.shotgun' } },
  worn: null, // the fitting room's trial outfit. Battles never read it.
  // make a list of parts legal: fill what must be filled, drop what clashes, swap what would leave a hole. Says what it changed.
  check(who, rec) {
    const base = this.WHO[who], out = {}, notes = []; const nm = id => this.PART[id].name;
    for (const s in this.SLOT) { let id = rec[s]; if (id && (!this.PART[id] || this.PART[id].slot !== s)) { notes.push(`${id} is not a ${this.SLOT[s][0].toLowerCase()} part`); id = null; } if (!id && this.SLOT[s][2]) { id = base[s]; if (rec[s] !== undefined) notes.push(`${this.SLOT[s][0]} cannot be empty: ${nm(id)} kept`); } if (id) out[s] = id; }
    for (const s in out) for (const c of this.PART[out[s]].clash || []) if (out[c]) { notes.push(`${nm(out[c])} does not fit with ${nm(out[s])}`); delete out[c]; }
    for (const s in out) { const p = this.PART[out[s]]; if (p.needs && Object.keys(p.needs).some(q => out[q] !== p.needs[q])) { notes.push(`${nm(out[s])}: made to go under the ${Object.values(p.needs).map(nm).join(' and ')}, so ${p.else ? nm(p.else) + ' is worn instead' : 'it is left off'}`); if (p.else) out[s] = p.else; else delete out[s]; } }
    for (const s in out) for (const [q, id] of Object.entries(this.PART[out[s]].fill || {})) if (!out[q]) { out[q] = id; notes.push(`${nm(out[s])} needs something on the brow: ${nm(id)} added`); }
    return { parts: out, notes };
  },
  memo: new Map(),
  // what to draw: one entry per file, with the groups to show
  assemble(who, rec) {
    const key = who + JSON.stringify(rec), hit = this.memo.get(key); if (hit) return hit; const { parts, notes } = this.check(who, rec); const hide = new Set(), by = new Map(); for (const s in parts) for (const t of this.PART[parts[s]].covers || []) hide.add(t);
    for (const s in parts) { const p = this.PART[parts[s]]; for (const [f, g, tag] of p.p || []) { if (tag && hide.has(tag)) continue; const k = f + (p.to ? '@' + p.to : '') + (this.HEAD[s] || p.top ? '^' : ''); let e = by.get(k); if (!e) by.set(k, e = { n: f, g: new Set(), top: !!(this.HEAD[s] || p.top), from: p.from, to: p.to, id: '' }); e.g.add(g); } }
    const list = [...by.values()]; list.forEach(e => { e.id = [...e.g].sort().join('+'); }); const face = this.PART[parts.face], hair = this.PART[parts.hair] || this.PART[this.WHO[who].hair], w = this.PART[parts.weapon] || {};
    const files = [...new Set(list.map(e => e.n))]; for (const n of [face.tex, 'p_' + who + '_h']) if (n && !files.includes(n)) files.push(n); if (w.gun) files.push(w.gun); const r = { proto: 1, who, body: 'p_' + who, list, files, gun: w.gun || null, face: [face.tex, 'p_' + who + '_h'].filter(Boolean), hat: (this.PART[parts.hat] || {}).hat || null, col: [...hair.col, face.eye, face.skin], parts, notes }; if (this.memo.size > 200) this.memo.clear(); this.memo.set(key, r); return r;
  },
  // index ranges of the chosen groups at each detail level, joined where they touch, so a full outfit is still one draw
  sel(M, e) {
    const c = M.sel || (M.sel = {}); if (c[e.id] !== undefined) return c[e.id]; if (e.g.has('*') || !M.meta.lod[0].g) return (c[e.id] = null);
    return (c[e.id] = M.meta.lod.map(L => { const o = []; for (const r of Object.entries(L.g).filter(([n]) => e.g.has(n)).map(x => x[1]).filter(r => r[1]).sort((a, b) => a[0] - b[0])) { const l = o[o.length - 1]; if (l && l[0] + l[1] === r[0]) l[1] += r[1]; else o.push([...r]); } return o; }));
  },
  // the same model, with every joint replaced by one attachment point
  moved(ps, M, e) { const A = this.SOCKET[e.from], T = this.SOCKET[e.to], b = T[0], G = ps.G[b], d = [0, 1, 2].map(i => T[1][i] - ps.J[b][i]), P = [0, 1, 2].map(r => ps.P[b][r] + G[r * 3] * d[0] + G[r * 3 + 1] * d[1] + G[r * 3 + 2] * d[2]), one = { G, P, J: A[1] }; return { ...M, sw: Object.fromEntries(Pose.BN.map(n => [n, one])) }; },
  tris(who, rec, lod) { const a = this.assemble(who, rec); let n = 0; for (const e of a.list) { const M = Art.m[e.n]; if (!M) continue; const s = this.sel(M, e), L = M.meta.lod, l = Math.min(lod, L.length - 1); n += s ? s[l].reduce((x, r) => x + r[1] / 3, 0) : L[l].ni / 3; } const g = a.gun && Art.m[a.gun]; return n + (g ? g.meta.lod[Math.min(lod, g.meta.lod.length - 1)].ni / 3 : 0); },
};
