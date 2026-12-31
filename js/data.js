'use strict';
// ---------- Game data: everything here is original to BULWARK ----------
const RANKS = ['Recruit', 'Private', 'Corporal', 'Sergeant', 'Lieutenant', 'Captain', 'Major'];
const RANK_SHORT = ['RCT', 'PVT', 'CPL', 'SGT', 'LT', 'CPT', 'MAJ'];
const XP_REQ = [0, 2, 5, 9, 14, 20, 27];
const RES_NAMES = { credits: 'credits', alloy: 'alloy', cores: 'echo cores', intel: 'intel' };

const WEAPON_FAM = {
  rifle: { names: ['Carbine', 'Coil Carbine', 'Arc Carbine'], dmg: [[3, 5], [5, 7], [7, 9]], crit: 5, critDmg: [2, 3, 4], ammo: 4, range: 'mid', snd: 'rifle' },
  shotgun: { names: ['Breaching Shotgun', 'Coil Scattergun', 'Arc Scattergun'], dmg: [[4, 6], [6, 8], [8, 10]], crit: 15, critDmg: [2, 3, 4], ammo: 4, range: 'short', snd: 'shotgun' },
  longrifle: { names: ['Long Rifle', 'Coil Lance', 'Arc Lance'], dmg: [[4, 6], [6, 8], [8, 10]], crit: 15, critDmg: [2, 3, 4], ammo: 3, range: 'long', static: true, snd: 'sniper' },
  pistol: { names: ['Sidearm', 'Coil Sidearm', 'Arc Sidearm'], dmg: [[2, 3], [3, 4], [4, 5]], crit: 5, critDmg: [1, 2, 2], ammo: 99, range: 'pistol', snd: 'pistol' },
  blade: { names: ['Combat Blade', 'Coil Blade', 'Arc Blade'], dmg: [[3, 5], [4, 6], [6, 8]], crit: 20, critDmg: [2, 3, 4], ammo: 99, range: 'short', snd: 'melee', melee: true },
  cannon: { names: ['Autocannon', 'Coil Cannon', 'Arc Cannon'], dmg: [[4, 6], [6, 8], [7, 10]], crit: 0, critDmg: [2, 3, 4], ammo: 3, range: 'heavy', snd: 'cannon' },
};
function makeWeapon(fam, tier) {
  const f = WEAPON_FAM[fam];
  return { fam, name: f.names[tier], dmg: f.dmg[tier].slice(), crit: f.crit, critDmg: f.critDmg[tier], ammo: f.ammo, range: f.range, static: !!f.static, snd: f.snd, tier, melee: !!f.melee };
}
function rangeMod(type, d) {
  d = Math.round(d);
  switch (type) {
    case 'short': return d <= 1 ? 40 : d <= 2 ? 32 : d <= 3 ? 24 : d <= 4 ? 16 : d <= 5 ? 8 : d <= 6 ? 0 : d <= 8 ? -10 : d <= 10 ? -22 : -36;
    case 'mid': return d <= 1 ? 20 : d <= 2 ? 15 : d <= 3 ? 10 : d <= 4 ? 6 : d <= 5 ? 3 : d <= 10 ? 0 : d <= 13 ? -5 : -10;
    case 'long': return d <= 2 ? -25 : d <= 5 ? -12 : d <= 8 ? -4 : d <= 14 ? 2 : 5;
    case 'heavy': return d <= 3 ? 6 : d <= 10 ? 0 : -8;
    case 'pistol': return d <= 2 ? 12 : d <= 4 ? 6 : d <= 6 ? 0 : d <= 8 ? -8 : d <= 10 ? -16 : -28;
    default: return 0;
  }
}

const ARMORS = [
  { name: 'Field Fatigues', hp: 0, armor: 0, def: 0, mob: 0, col: '#5d6b5c' },
  { name: 'Plated Rig', hp: 2, armor: 1, def: 0, mob: 0, col: '#56616e' },
  { name: 'Aegis Harness', hp: 4, armor: 1, def: 10, mob: 1, col: '#4b5a78' },
];

const ITEMS = {
  frag: { name: 'Frag Grenade', kind: 'grenade', dmg: [3, 4], radius: 1.5, range: 10, shred: 1, obj: 8, free: true, desc: '3–4 damage in a small blast. Shreds 1 armor and destroys most cover.' },
  medkit: { name: 'Medkit', kind: 'medkit', heal: 4, free: true, desc: 'Heal 4 HP on yourself or an adjacent ally.' },
  nanomed: { name: 'Nano Medkit', kind: 'medkit', heal: 7, cleanse: true, tech: 'triage', cost: { credits: 40, alloy: 5 }, desc: 'Heal 7 HP and clear burning, Shaken and stun.' },
  scope: { name: 'Tactical Scope', kind: 'gear', aim: 10, tech: 'alloys', cost: { credits: 35, alloy: 8 }, desc: '+10 aim.' },
  extmag: { name: 'Extended Magazine', kind: 'gear', ammo: 1, tech: 'alloys', cost: { credits: 30, alloy: 6 }, desc: '+1 ammo.' },
  dampener: { name: 'Resonance Dampener', kind: 'gear', will: 25, tech: 'aut_thrall', cost: { credits: 30, cores: 1 }, desc: '+25 will. Helps resist panic and Choir dirges.' },
  arcnade: { name: 'Arc Grenade', kind: 'grenade', dmg: [2, 3], radius: 1.5, range: 10, mech: 4, stunMech: true, obj: 0, tech: 'aut_gnat', cost: { credits: 30, alloy: 5 }, desc: '2–3 damage, +4 against machines and stuns them. Leaves cover intact.' },
  weave: { name: 'Ghost-Weave Vest', kind: 'gear', def: 15, tech: 'aut_lurker', cost: { credits: 45, alloy: 10, cores: 1 }, desc: '+15 defense.' },
  plates: { name: 'Bulwark Plates', kind: 'gear', armor: 1, hp: 1, tech: 'aut_warden', cost: { credits: 45, alloy: 15 }, desc: '+1 armor and +1 HP.' },
  incendiary: { name: 'Incendiary Grenade', kind: 'grenade', dmg: [2, 3], radius: 1.5, range: 10, burn: 2, obj: 2, tech: 'aut_shrike', cost: { credits: 35, alloy: 5 }, desc: '2–3 damage and sets targets burning: 2 damage a turn for 2 turns.' },
  psiward: { name: 'Psi Ward', kind: 'gear', will: 40, immune: true, tech: 'aut_cantor', cost: { credits: 50, cores: 3 }, desc: '+40 will and immunity to Shaken.' },
  chitin: { name: 'Chitin Mesh', kind: 'gear', hp: 1, def: 5, tech: 'aut_shardling', cost: { credits: 25, alloy: 5 }, desc: '+1 HP and +5 defense.' },
  gel: { name: 'Gel Charge', kind: 'grenade', dmg: [4, 6], radius: 1.2, range: 8, shred: 1, obj: 10, tech: 'aut_burster', cost: { credits: 35, alloy: 6 }, desc: '4–6 damage in a tight blast. Shreds 1 armor and destroys cover.' },
  snarenade: { name: 'Snare Grenade', kind: 'grenade', dmg: [1, 2], radius: 1.7, range: 10, snare: true, obj: 0, tech: 'aut_weaver', cost: { credits: 30, alloy: 5 }, desc: '1–2 damage, and everything caught cannot move on its next turn.' },
  optic: { name: 'Optic Relay', kind: 'gear', sight: 3, aim: 5, tech: 'aut_watcher', cost: { credits: 35, alloy: 6, cores: 1 }, desc: '+3 sight range and +5 aim.' },
  phase: { name: 'Phase Harness', kind: 'gear', mob: 2, def: 10, tech: 'aut_wraith', cost: { credits: 50, alloy: 10, cores: 2 }, desc: '+2 mobility and +10 defense.' },
  hush: { name: 'Hush Rounds', kind: 'gear', dmgB: 1, aim: 5, tech: 'aut_siren', cost: { credits: 45, alloy: 8, cores: 1 }, desc: '+1 weapon damage and +5 aim.' },
  ravplate: { name: 'Ravager Plate', kind: 'gear', armor: 2, mob: -1, tech: 'aut_ravager', cost: { credits: 50, alloy: 18 }, desc: '+2 armor, −1 mobility.' },
  toxin: { name: 'Brood Toxin', kind: 'grenade', dmg: [2, 3], radius: 1.7, range: 10, poison: 3, obj: 1, tech: 'aut_matron', cost: { credits: 35, alloy: 5 }, desc: '2–3 damage and poisons for 3 turns: −10 aim and 1 damage a turn.' },
  siege: { name: 'Siege Charge', kind: 'grenade', dmg: [5, 7], radius: 2.5, range: 8, shred: 2, obj: 20, tech: 'aut_colossus', cost: { credits: 60, alloy: 15, cores: 2 }, desc: '5–7 damage in a large blast. Shreds 2 armor and levels nearly anything.' },
};

const PERKS = {
  // Signaller
  scout_drone: { name: 'Scout Drone', act: true, desc: 'Put a scout drone on a tile next to you. It flies, moves 8 tiles and spots for the squad. 1 charge.' },
  drone_armor: { name: 'Hardened Drone', desc: 'Your drone has +3 HP and 1 armor.' },
  quick_deploy: { name: 'Quick Launch', desc: 'Deploying your drone costs no action.' },
  spotter_net: { name: 'Spotter Net', desc: 'Squadmates get +10 aim against enemies your drone can see.' },
  drone_shock: { name: 'Shock Prongs', desc: 'Your drone can stun an enemy next to it. Once per mission.' },
  second_drone: { name: 'Spare Drone', desc: '+1 drone charge.' },
  signal_boost: { name: 'Signal Boost', desc: 'The whole squad sees 2 tiles further.' },
  jammer: { name: 'Jammer', desc: 'Enemies within 5 tiles of your drone get −15 aim.' },
  triangulate: { name: 'Triangulate', desc: 'Reaction shots get +15 aim against enemies your drone can see.' },
  uplink_strike: { name: 'Uplink Strike', act: true, desc: 'Call a coalition strike on a tile your drone can see: 4–6 damage in a small blast. Once per mission.' },
  guardian_drone: { name: 'Guardian Drone', desc: 'Soldiers next to your drone get +15 defense.' },
  // Breacher
  breach: { name: 'Breach', act: true, desc: 'Dash anywhere in your full movement range for a single action. Your next shot this turn gets +15 aim. Cooldown 3.' },
  point_blank: { name: 'Point Blank', desc: '+20 critical chance against targets within 4 tiles.' },
  shell_shock: { name: 'Shell Shock', desc: 'Shotgun hits leave the target Dazed: −20 aim on its next turn.' },
  lightfoot: { name: 'Lightfoot', desc: '+2 mobility.' },
  momentum: { name: 'Momentum', desc: 'Your first kill each turn refunds an action.' },
  close_fire: { name: 'Close Quarters', desc: 'Once per Choir turn, fire automatically at the first enemy that moves within 4 tiles of you.' },
  blast_plating: { name: 'Blast Plating', desc: '+1 armor and +2 HP.' },
  double_tap: { name: 'Double Tap', act: true, desc: 'Fire twice at one target. Ends turn. Cooldown 4.' },
  second_wind: { name: 'Second Wind', desc: 'Once per mission, survive a lethal hit with 1 HP.' },
  ruthless: { name: 'Ruthless', desc: '+3 damage against flanked or exposed targets.' },
  juggernaut: { name: 'Juggernaut', desc: 'Immune to Shaken. Melee attacks deal 2 less damage to you.' },
  // Marksman
  spotter_link: { name: 'Spotter Link', desc: 'Fire at any enemy a squadmate can see (−10 aim when you cannot see it yourself). Long rifles cannot fire after moving.' },
  quickscope: { name: 'Quickscope', desc: 'You can fire after moving, at −10 aim.' },
  hollow_point: { name: 'Hollow Point', desc: '+15 critical chance and +1 critical damage.' },
  mark_target: { name: 'Mark Target', act: true, desc: 'Mark an enemy for 2 turns: the squad gets +15 aim against it. Does not end your turn. Cooldown 3.' },
  watchtower: { name: 'Watchtower', desc: 'Overwatch shots have no aim penalty and can critically hit.' },
  deadeye: { name: 'Deadeye', act: true, desc: 'A precise shot at −15 aim for +3 damage. Ends turn. Cooldown 3.' },
  steady_hands: { name: 'Steady Hands', desc: '+10 aim and +10 critical chance if you have not moved this turn.' },
  executioner: { name: 'Executioner', desc: '+25 aim against targets below half health.' },
  vital_point: { name: 'Vital Point', desc: 'Critical hits deal +3 damage.' },
  sentinel: { name: 'Sentinel', desc: 'Overwatch can fire up to two shots.' },
  phantom_sight: { name: 'Phantom Sight', desc: '+4 sight range and +10 defense.' },
  // Engineer
  barricade: { name: 'Field Barricade', act: true, desc: 'Deploy a half-cover barricade on an empty tile within 4 tiles. 2 charges per mission. Does not end your turn. Engineers also carry an extra medkit charge.' },
  field_medic: { name: 'Field Medic', desc: '+2 medkit charges, and medkits heal 2 more.' },
  sentry: { name: 'Sentry Turret', act: true, desc: 'Deploy an automated turret on a tile next to you. You control it from the next turn. 1 charge.' },
  overclock: { name: 'Overclock', act: true, desc: 'Give an ally within 8 tiles an extra action this turn. Cooldown 4.' },
  arc_pulse: { name: 'Arc Pulse', act: true, desc: 'Deal 4 damage that ignores cover and armor to a visible enemy within 10 tiles. Stuns machines. Cooldown 3.' },
  hardened: { name: 'Hardened Barricades', desc: 'Barricades give full cover. +1 barricade charge.' },
  restock: { name: 'Restock', desc: '+1 charge on every grenade you carry and +1 medkit charge.' },
  aid_protocol: { name: 'Aid Protocol', desc: 'Use medkits on allies up to 6 tiles away.' },
  defense_matrix: { name: 'Defense Matrix', desc: 'Allies within 2 tiles of you get +10 defense.' },
  combat_protocol: { name: 'Combat Protocol', act: true, desc: 'Deal 5 damage to a visible enemy within 10 tiles. Never misses and ignores cover. Double damage to machines. Cooldown 3.' },
  guardian_link: { name: 'Guardian Link', desc: 'Allies within 4 tiles of you get +10 aim.' },
  // Demolitions
  suppress: { name: 'Suppress', act: true, desc: 'Pin an enemy: −30 aim until your next turn, and if it moves you fire at it. Uses 1 ammo. Ends turn. Demolitions also carry +1 charge on every grenade.' },
  shrapnel: { name: 'Shrapnel', desc: 'Grenades deal +1 damage and have a larger blast.' },
  long_arm: { name: 'Long Arm', desc: '+4 grenade throw range.' },
  quick_toss: { name: 'Quick Toss', desc: 'Throwing a grenade does not end your turn.' },
  shredder: { name: 'Shredder', desc: 'Your weapon hits strip 1 armor from the target.' },
  barrage: { name: 'Barrage', act: true, desc: 'Saturate a 3×3 area: weapon damage to every unit inside, and the cover there is destroyed. Uses 2 ammo. Ends turn. Cooldown 4.' },
  heavy_frame: { name: 'Heavy Frame', desc: '+3 HP and +1 armor.' },
  salvo: { name: 'Salvo', desc: 'Barrage no longer ends your turn.' },
  rupture: { name: 'Rupture', act: true, desc: 'A shot that deals +2 damage and leaves the target Ruptured: +2 damage from every hit for the rest of the mission. Ends turn. Cooldown 4.' },
  bombardier: { name: 'Bombardier', desc: '+1 charge on every grenade, and grenades deal +1 damage.' },
  iron_will: { name: 'Iron Will', desc: '+30 will and immunity to Shaken.' },
};

const CLASSES = {
  recruit: { name: 'Recruit', weapon: 'rifle', color: '#a9b4b8', desc: 'Untested. Earns a specialization at the first promotion.', tree: [] },
  breacher: { name: 'Breacher', weapon: 'shotgun', color: '#ff6a3d', hp: 1, mob: 1, desc: 'Close assault. Shotgun, fast feet and brutal flanking shots.', base: 'breach',
    tree: [['point_blank', 'shell_shock'], ['lightfoot', 'momentum'], ['close_fire', 'blast_plating'], ['double_tap', 'second_wind'], ['ruthless', 'juggernaut']] },
  marksman: { name: 'Marksman', weapon: 'longrifle', color: '#4fb3ff', aim: 6, desc: 'Long rifle specialist who shoots whatever the squad can see.', base: 'spotter_link',
    tree: [['quickscope', 'hollow_point'], ['mark_target', 'watchtower'], ['deadeye', 'steady_hands'], ['executioner', 'vital_point'], ['sentinel', 'phantom_sight']] },
  engineer: { name: 'Engineer', weapon: 'rifle', color: '#3fd0c0', will: 8, desc: 'Field support: barricades, medkits and battlefield tech.', base: 'barricade',
    tree: [['field_medic', 'sentry'], ['overclock', 'arc_pulse'], ['hardened', 'restock'], ['aid_protocol', 'defense_matrix'], ['combat_protocol', 'guardian_link']] },
  signaller: { name: 'Signaller', weapon: 'rifle', color: '#9fe870', aim: 2, will: 6, desc: 'Recon and coordination. Flies a scout drone and turns what it sees into an edge for the squad.', base: 'scout_drone',
    tree: [['drone_armor', 'quick_deploy'], ['spotter_net', 'drone_shock'], ['second_drone', 'signal_boost'], ['jammer', 'triangulate'], ['uplink_strike', 'guardian_drone']] },
  demolitions: { name: 'Demolitions', weapon: 'cannon', color: '#ffcc4d', hp: 1, desc: 'Heavy weapons, suppression and grenades. Cover is a suggestion.', base: 'suppress',
    tree: [['shrapnel', 'long_arm'], ['quick_toss', 'shredder'], ['barrage', 'heavy_frame'], ['salvo', 'rupture'], ['bombardier', 'iron_will']] },
};
const CLASS_KEYS = ['breacher', 'marksman', 'engineer', 'demolitions', 'signaller'];

const ENEMIES = {
  thrall: { name: 'Thrall', hp: 4, armor: 0, aim: 60, def: 0, mob: 7, sight: 13, ai: 'melee', color: '#9b7bd0',
    weapon: { name: 'Claws', dmg: [3, 4], crit: 10, critDmg: 2, melee: true, range: 'mid', snd: 'melee' },
    desc: 'A person remade by the song. Rushes the nearest soldier and tears at them.' },
  gnat: { name: 'Gnat Drone', hp: 3, armor: 0, aim: 60, def: 15, mob: 8, sight: 14, flying: true, mech: true, ai: 'skirmish', color: '#c88cff',
    weapon: { name: 'Needle Laser', dmg: [2, 3], crit: 5, critDmg: 1, range: 'mid', snd: 'laser' },
    desc: 'Fast flying drone. Fragile, never in cover, always looking for an open flank.' },
  lurker: { name: 'Lurker', hp: 5, armor: 0, aim: 65, def: 10, mob: 7, sight: 14, ai: 'flank', color: '#7fd6e6',
    weapon: { name: 'Spine Rifle', dmg: [3, 5], crit: 10, critDmg: 2, ammo: 3, range: 'mid', snd: 'laser' },
    desc: 'Agile skirmisher that circles around to flank exposed soldiers.' },
  warden: { name: 'Warden', hp: 9, armor: 2, aim: 60, def: 0, mob: 5, sight: 14, ai: 'tank', color: '#d8a24a',
    weapon: { name: 'Hymn Cannon', dmg: [4, 6], crit: 5, critDmg: 2, ammo: 3, range: 'heavy', snd: 'heavy' },
    desc: 'Armored line-holder. Allies next to it get +15 defense from its shield.' },
  shrike: { name: 'Shrike', hp: 6, armor: 1, aim: 60, def: 5, mob: 6, sight: 14, ai: 'artillery', color: '#e86a6a',
    weapon: { name: 'Spine Rifle', dmg: [3, 5], crit: 10, critDmg: 2, ammo: 3, range: 'mid', snd: 'laser' },
    desc: 'Artillery caste. Calls a resonance mortar that lands at the start of the next Choir turn: move out of the marked zone.' },
  cantor: { name: 'Cantor', hp: 8, armor: 0, aim: 70, def: 15, mob: 6, sight: 15, ai: 'support', color: '#f070d8',
    weapon: { name: 'Psi Lance', dmg: [4, 6], crit: 10, critDmg: 2, range: 'mid', snd: 'psi' },
    desc: 'Choir priest. Heals its kin and sings dirges that leave soldiers Shaken.' },
  colossus: { name: 'Colossus', hp: 22, armor: 3, aim: 65, def: 0, mob: 5, sight: 15, mech: true, big: true, ai: 'tank', color: '#a0a6bb',
    weapon: { name: 'Siege Array', dmg: [6, 8], crit: 5, critDmg: 3, ammo: 4, range: 'heavy', snd: 'heavy' },
    desc: 'Walking war engine. Stomps anything standing next to it.' },
  shardling: { name: 'Shardling', hp: 2, armor: 0, aim: 60, def: 10, mob: 9, sight: 12, ai: 'melee', color: '#c9a0ff', small: true,
    weapon: { name: 'Glass Mandibles', dmg: [2, 3], crit: 10, critDmg: 1, melee: true, range: 'mid', snd: 'melee' },
    desc: 'A crystal crawler the size of a dog. Weak alone, fast, and it never comes alone.' },
  burster: { name: 'Burster', hp: 5, armor: 0, aim: 0, def: 0, mob: 6, sight: 12, ai: 'bomber', color: '#9dff6a',
    desc: 'A swollen host that walks up to soldiers and primes itself. It detonates at the start of the next Choir turn: kill it or get clear. Even a dead Burster pops.' },
  weaver: { name: 'Weaver', hp: 6, armor: 0, aim: 65, def: 10, mob: 6, sight: 14, ai: 'support', color: '#6fe8d0',
    weapon: { name: 'Silk Needler', dmg: [3, 4], crit: 10, critDmg: 2, ammo: 3, range: 'mid', snd: 'laser' },
    desc: 'Spins resonance thread. Snares a soldier so they cannot move on their next turn: it prefers targets caught in the open.' },
  watcher: { name: 'Watcher', hp: 5, armor: 1, aim: 70, def: 10, mob: 6, sight: 18, flying: true, mech: true, ai: 'sentry', color: '#ffd27a',
    weapon: { name: 'Lens Beam', dmg: [3, 4], crit: 5, critDmg: 2, range: 'mid', snd: 'laser' },
    desc: 'A floating eye that always ends its turn on overwatch. Choir units get +10 aim against anyone a Watcher can see.' },
  wraith: { name: 'Wraith', hp: 5, armor: 0, aim: 70, def: 25, mob: 7, sight: 15, ai: 'flank', color: '#7fb8ff',
    weapon: { name: 'Void Pistol', dmg: [3, 5], crit: 15, critDmg: 2, ammo: 3, range: 'mid', snd: 'psi' },
    desc: 'Hard to hit and harder to pin down. Blinks up to 9 tiles to a flanking spot without walking past your overwatch.' },
  siren: { name: 'Siren', hp: 7, armor: 0, aim: 70, def: 15, mob: 6, sight: 15, ai: 'support', color: '#ff9ad8',
    weapon: { name: 'Psi Lance', dmg: [3, 5], crit: 10, critDmg: 2, range: 'mid', snd: 'psi' },
    desc: 'Sings a soldier out of cover, dragging them up to 3 tiles toward her. High will helps resist.' },
  ravager: { name: 'Ravager', hp: 12, armor: 2, aim: 70, def: 0, mob: 6, sight: 14, ai: 'melee', color: '#ff7a45',
    weapon: { name: 'Rending Claws', dmg: [5, 7], crit: 15, critDmg: 2, melee: true, range: 'mid', snd: 'melee' },
    desc: 'Armored brute that charges: it can sprint its full range and still strike in the same turn.' },
  matron: { name: 'Brood Matron', hp: 16, armor: 1, aim: 55, def: 0, mob: 4, sight: 14, big: true, ai: 'artillery', color: '#b8e05a',
    weapon: { name: 'Spore Spit', dmg: [3, 4], crit: 5, critDmg: 1, range: 'mid', snd: 'heavy', poison: 2 },
    desc: 'Slow and huge. Births two Shardlings every other turn, and its spit poisons (−10 aim, 1 damage a turn).' },
  relay: { name: 'Resonance Relay', hp: 12, armor: 1, aim: 0, def: 0, mob: 0, sight: 0, structure: true, mech: true, color: '#b45cff', desc: 'Broadcasts the Choir signal. While it stands, reinforcements come faster.' },
  heart: { name: 'Spire Heart', hp: 40, armor: 2, aim: 0, def: 0, mob: 0, sight: 0, structure: true, color: '#ff4dc4', desc: 'The Choir’s anchor on Earth. Pulses damage at anyone within 5 tiles and births Thralls.' },
};

const TECHS = [
  { id: 'triage', name: 'Field Triage', cost: 5, req: [], desc: 'Combat medicine for a war against something that sings. Unlocks the Nano Medkit.' },
  { id: 'alloys', name: 'Alloy Fabrication', cost: 6, req: [], desc: 'Work recovered Choir alloy. Unlocks the Tactical Scope and Extended Magazine, and leads to Plated Armor.' },
  { id: 'echo', name: 'Echo Core Theory', cost: 7, req: [], desc: 'The crystals that power Choir machines hold a standing wave. Leads to Coil Weapons.' },
  { id: 'aut_thrall', name: 'Thrall Pathology', cost: 4, req: [], corpse: 'thrall', desc: 'What the song does to a human brain. Unlocks the Resonance Dampener.' },
  { id: 'aut_gnat', name: 'Gnat Teardown', cost: 4, req: [], corpse: 'gnat', desc: 'Strip a drone down to its emitters. Unlocks the Arc Grenade.' },
  { id: 'aut_lurker', name: 'Lurker Dissection', cost: 5, req: [], corpse: 'lurker', desc: 'Its skin bends light. Unlocks the Ghost-Weave Vest.' },
  { id: 'aut_warden', name: 'Warden Dissection', cost: 6, req: [], corpse: 'warden', desc: 'Layered carapace plates. Unlocks Bulwark Plates and leads to Aegis Armor.' },
  { id: 'aut_shrike', name: 'Shrike Dissection', cost: 6, req: [], corpse: 'shrike', desc: 'An organic mortar fed by a thermal gland. Unlocks the Incendiary Grenade and leads to Arc Weapons.' },
  { id: 'aut_cantor', name: 'Cantor Dissection', cost: 8, req: [], corpse: 'cantor', desc: 'A living transmitter. Unlocks the Psi Ward and lets us study the signal itself.' },
  { id: 'aut_colossus', name: 'Colossus Teardown', cost: 9, req: [], corpse: 'colossus', desc: 'Its reactor makes an excellent bomb. Unlocks the Siege Charge.' },
  { id: 'aut_shardling', name: 'Shardling Biology', cost: 3, req: [], corpse: 'shardling', desc: 'Grown, not born. Unlocks Chitin Mesh.' },
  { id: 'aut_burster', name: 'Burster Glands', cost: 4, req: [], corpse: 'burster', desc: 'Its volatile gel can be bottled. Unlocks the Gel Charge.' },
  { id: 'aut_weaver', name: 'Weaver Silk', cost: 5, req: [], corpse: 'weaver', desc: 'Thread that hardens on contact with resonance. Unlocks the Snare Grenade.' },
  { id: 'aut_watcher', name: 'Watcher Optics', cost: 5, req: [], corpse: 'watcher', desc: 'A lens that sees heat through smoke. Unlocks the Optic Relay.' },
  { id: 'aut_wraith', name: 'Wraith Phase Study', cost: 8, req: [], corpse: 'wraith', desc: 'How it slips between two places. Unlocks the Phase Harness.' },
  { id: 'aut_siren', name: 'Siren Neural Map', cost: 8, req: [], corpse: 'siren', desc: 'The song, mapped to a nervous system. Unlocks Hush Rounds.' },
  { id: 'aut_ravager', name: 'Ravager Carapace', cost: 7, req: [], corpse: 'ravager', desc: 'Plate that stops a claw stops a bullet. Unlocks Ravager Plate.' },
  { id: 'aut_matron', name: 'Brood Matron Autopsy', cost: 9, req: [], corpse: 'matron', desc: 'Its spores are a weapon in their own right. Unlocks Brood Toxin.' },
  { id: 'coil', name: 'Coil Weapons', cost: 10, req: ['echo'], desc: 'Magnetic accelerators fed by echo cores. Unlocks the Coil Weapon Program in Engineering.' },
  { id: 'plated', name: 'Plated Armor', cost: 9, req: ['alloys'], desc: 'Body armor laminated with Choir alloy. Unlocks the Plated Rig program.' },
  { id: 'arc', name: 'Arc Weapons', cost: 16, req: ['coil', 'aut_shrike'], desc: 'Weapons that fire contained resonance. Unlocks the Arc Weapon Program.' },
  { id: 'aegis', name: 'Aegis Armor', cost: 14, req: ['plated', 'aut_warden'], desc: 'Powered harness with a reactive shield layer. Unlocks the Aegis Harness program.' },
  { id: 'decrypt', name: 'Signal Decryption', cost: 14, req: ['aut_cantor'], intel: 50, desc: 'Trace the song to its source. Reveals the Spire and unlocks the final operation. Costs 50 intel to begin.' },
];

const PROJECTS = {
  coil: { name: 'Coil Weapon Program', tech: 'coil', cost: { credits: 150, alloy: 25, cores: 4 }, desc: 'Refit every soldier with coil weapons: a full damage tier up.' },
  plated: { name: 'Plated Rig Program', tech: 'plated', cost: { credits: 120, alloy: 30, cores: 2 }, desc: 'Every soldier gets Plated Rigs: +2 HP and +1 armor.' },
  arc: { name: 'Arc Weapon Program', tech: 'arc', req: 'coil', cost: { credits: 240, alloy: 45, cores: 10 }, desc: 'Refit every soldier with arc weapons: the strongest arms we can make.' },
  aegis: { name: 'Aegis Harness Program', tech: 'aegis', req: 'plated', cost: { credits: 220, alloy: 50, cores: 8 }, desc: 'Every soldier gets Aegis Harnesses: +4 HP, +1 armor, +10 defense, +1 mobility.' },
};

const FACILITIES = {
  lab: { name: 'Research Lab', cost: { credits: 100, alloy: 10 }, days: 8, max: 2, desc: '+50% research speed.' },
  infirmary: { name: 'Infirmary', cost: { credits: 80 }, days: 6, max: 1, desc: 'Wounded soldiers heal twice as fast.' },
  uplink: { name: 'Command Uplink', cost: { credits: 120, alloy: 15 }, days: 10, max: 2, desc: '+1 squad size per uplink (up to 6).' },
  relay: { name: 'Signal Relay', cost: { credits: 90, cores: 2 }, days: 8, max: 1, desc: '+50% intel, and operations stay open 2 days longer.' },
  foundry: { name: 'Foundry', cost: { credits: 110, alloy: 10 }, days: 8, max: 1, desc: 'Engineering and item costs −25%.' },
  hall: { name: 'Training Hall', cost: { credits: 90 }, days: 6, max: 1, desc: 'Soldiers earn +50% XP and recruits cost 20 credits.' },
};

const REGIONS = [
  { id: 'cascadia', name: 'Cascadia', x: 0.13, y: 0.30, biome: 'forest' },
  { id: 'gulf', name: 'Gulf Coast', x: 0.25, y: 0.47, biome: 'urban' },
  { id: 'andes', name: 'Andes Corridor', x: 0.31, y: 0.76, biome: 'rural' },
  { id: 'rhine', name: 'Rhine Valley', x: 0.48, y: 0.26, biome: 'urban' },
  { id: 'sahel', name: 'Sahel', x: 0.50, y: 0.56, biome: 'desert' },
  { id: 'ural', name: 'Ural Basin', x: 0.65, y: 0.24, biome: 'industrial' },
  { id: 'mekong', name: 'Mekong Delta', x: 0.77, y: 0.50, biome: 'forest' },
  { id: 'outback', name: 'Outback', x: 0.86, y: 0.78, biome: 'desert' },
];
const REGION_LINKS = [['cascadia', 'gulf'], ['gulf', 'andes'], ['gulf', 'rhine'], ['rhine', 'ural'], ['rhine', 'sahel'], ['sahel', 'andes'], ['ural', 'mekong'], ['sahel', 'mekong'], ['mekong', 'outback'], ['cascadia', 'rhine']];
const BIOME_NAMES = { urban: 'City ruins', rural: 'Farmland', forest: 'Forest', industrial: 'Industrial yard', desert: 'Badlands', spire: 'Spire grounds', base: 'Ironroot' };
// monthly Choir plans: each lasts until the next monthly report unless countered with intel
const PLANS = {
  carapace: { name: 'Hardened Carapace', desc: 'Choir units have +1 armor.', cost: 35 },
  swarms: { name: 'Hunter Swarms', desc: 'Every operation has one more Choir group.', cost: 35 },
  quickened: { name: 'Quickened Song', desc: 'The Chorus grows twice as fast.', cost: 40 },
  rapid: { name: 'Rapid Response', desc: 'Choir reinforcements arrive two turns sooner.', cost: 30 },
  blackout: { name: 'Signal Blackout', desc: 'New operations expire two days sooner.', cost: 25 },
  lure: { name: 'Lure of the Song', desc: 'Soldiers have −15 will.', cost: 25 },
  veteran: { name: 'Veteran Choir', desc: 'Choir units have +5 aim.', cost: 35 },
};

const MISSION_TYPES = {
  purge: { name: 'Purge', obj: 'Eliminate all Choir forces', brief: 'A Choir nest is converting survivors. Clear the area.' },
  recover: { name: 'Recovery', obj: 'Recover the data cache, then evacuate or clear the area', brief: 'A resistance courier went dark carrying intel. Their cache is still out there.' },
  sabotage: { name: 'Sabotage', obj: 'Destroy the resonance relay before its broadcast completes', brief: 'A relay is amplifying the Chorus. Destroy it and the signal weakens.' },
  rescue: { name: 'Extraction', obj: 'Reach the captive contact and get them to evac', brief: 'A resistance engineer is held for conversion. Bring them home.' },
  escort: { name: 'Convoy', obj: 'Get the supply truck to the evac zone', brief: 'A truck of recovered Choir tech has to cross hostile ground. Keep it alive and get it out.' },
  defense: { name: 'Ironroot Breach', obj: 'Protect the reactor until the assault breaks', brief: 'The Choir has found Ironroot. Hold the reactor chamber until the assault breaks.' },
  hunt: { name: 'Herald Hunt', obj: 'Kill the Herald', brief: 'A Herald of the Choir has come down to lead its forces in person. Kill it and the rest scatter.' },
  final: { name: 'Silence the Spire', obj: 'Destroy the Spire Heart', brief: 'We know where the song comes from. End it.' },
};

// elite Choir: one trait each (Heralds get two)
const ELITE = {
  armored: { name: 'Armored', desc: '+2 armor.' },
  swift: { name: 'Swift', desc: '+3 movement.' },
  deadeye: { name: 'Deadeye', desc: '+15 aim.' },
  warded: { name: 'Warded', desc: 'Immune to critical hits.' },
  shielded: { name: 'Shielded', desc: 'A 4-point shield soaks damage first.' },
  regen: { name: 'Regenerating', desc: 'Heals 2 HP at the start of each Choir turn.' },
  leech: { name: 'Leeching', desc: 'Heals for half the damage it deals.' },
  volatile: { name: 'Volatile', desc: 'Explodes when it dies, hurting everything next to it.' },
};
const HERALD_TITLES = ['of Glass', 'of Ash', 'of the Low Note', 'of Thorns', 'of Static', 'of the Last Hymn', 'of Hollow Bells', 'of Cinders'];
// battle modifiers for skirmishes, daily challenges and whole campaigns
const BMODS = {
  lowammo: { name: 'Short supply', desc: 'Everyone carries half their usual ammo.' },
  tough: { name: 'Hardened', desc: 'Everyone has double health.', not: 'glass' },
  glass: { name: 'Glass cannons', desc: 'Everyone has half health.', not: 'tough' },
  lucky: { name: 'Lucky shots', desc: '+20% critical chance for everyone.' },
  elites: { name: 'Elite Choir', desc: 'Every Choir unit is an elite with a special trait.' },
  swift: { name: 'Quickened Choir', desc: 'Choir units move 2 tiles further.' },
  fog: { name: 'Thick fog', desc: 'Everyone sees 4 tiles less.' },
  nomeds: { name: 'No medics', desc: 'Nobody carries medkits.' },
};
// the story: five written operations that move the war along
const STORY = [
  { id: 'firstlight', day: 6, type: 'recover', region: 'gulf', name: 'First Light', speaker: 'Dr. Imani Okafor, Head of Research',
    brief: 'A coalition survey drone was recording when the sky first sang. It went down near the old relay station, and its black box may still hold the first seconds of the broadcast. Get it back before the Choir buries it.',
    prize: 'research faster, or calm the regions', rewards: { intel: 30, credits: 30 },
    win: 'The black box holds three seconds of the first broadcast. Dr. Okafor has played them four hundred times. "It is not noise," she says. "It is a key."',
    ask: 'What do we do with the recording?', choices: [{ t: 'Study it at Ironroot', d: 'Research is 15% faster for the rest of the war.', fx: 'research' }, { t: 'Broadcast it to the regions', d: 'Proof the Choir can be understood: unrest −1 everywhere, Chorus −3 and 20 intel.', fx: 'broadcast' }],
    lose: 'The drone is gone. Dr. Okafor takes the news quietly and goes back to the old recordings.' },
  { id: 'cartographer', day: 18, type: 'rescue', region: 'andes', name: 'The Cartographer', speaker: 'Quartermaster Ruth Adeyemi, Operations', vip: 'Teodor Vance',
    brief: 'Teodor Vance drew the coalition\'s evacuation maps before the Choir took his town. They are holding him alive at a river crossing, and he has spent months watching where their drop ships land. Bring him home.',
    prize: 'longer deadlines, or a new marksman', rewards: { intel: 25 },
    win: 'Vance spreads his notebooks across the map table and starts drawing Choir drop routes from memory.',
    ask: 'Vance wants to be useful. Where?', choices: [{ t: 'Keep him on the map table', d: 'Every operation stays open 2 days longer.', fx: 'maps' }, { t: 'Let him fight', d: 'He joins the squad as a Marksman sergeant, Eagle-eyed, and brings 20 intel.', fx: 'vance' }],
    lose: 'Vance did not make it out. His notebooks burned with the crossing.' },
  { id: 'quiet', day: 32, type: 'sabotage', night: true, region: 'rhine', name: 'Quiet Hours', speaker: 'Major Lin Hale, Ironroot Command',
    brief: 'A relay tower is pushing the Chorus into three regions at once. Hit it at night, while the Choir sees least, and those regions get a few quiet hours to breathe.',
    prize: 'a quiet Chorus, or salvage', rewards: { cores: 2 },
    win: 'The tower falls and the static stops. For the first time in months, whole cities sleep through the night.',
    ask: 'The tower\'s wreck is still humming with Choir technology.', choices: [{ t: 'Let the regions rest', d: 'Chorus −8 and unrest −1 everywhere.', fx: 'quiet' }, { t: 'Strip it for parts', d: '3 echo cores, 30 alloy and Chorus −4.', fx: 'salvage' }],
    lose: 'The tower finished its broadcast. The Chorus grows louder across the regions.' },
  { id: 'lifeline', day: 46, type: 'escort', region: 'sahel', name: 'Lifeline', speaker: 'Chief Engineer Bram Kowal, Engineering',
    brief: 'The coalition\'s last mobile fabricator is crossing open country on a single truck. If it reaches Ironroot, my workshop can build anything for less. If it does not, we go back to scavenging.',
    prize: 'cheaper building, or aid to the regions', rewards: { alloy: 25 },
    win: 'The fabricator rolls into the hangar to a crowd of cheering mechanics.',
    ask: 'The regions are asking for the fabricator too.', choices: [{ t: 'Install it at Ironroot', d: 'Engineering and Facilities cost 15% less.', fx: 'fabricator' }, { t: 'Lend it to the regions', d: 'Monthly funding +30 credits and unrest −1 everywhere.', fx: 'aid' }],
    lose: 'The fabricator burned on the road. Kowal says nothing for a long time.' },
  { id: 'choirmaster', day: 60, type: 'hunt', region: 'ural', name: 'The Choirmaster', speaker: 'Dr. Imani Okafor, Head of Research', herald: 'The Choirmaster', heraldKind: 'cantor',
    brief: 'Those three seconds from First Light finally make sense: one voice conducts all the others. We call it the Choirmaster, and it has come down in person. Kill it and we can follow its last signal home.',
    prize: 'find the Spire faster, or silence the Chorus', rewards: { cores: 3, intel: 30 },
    win: 'The Choirmaster falls, and its final note echoes all the way back to its source.',
    ask: 'Its last signal is fading fast.', choices: [{ t: 'Trace its last signal', d: 'Half of Signal Decryption done and Chorus −10.', fx: 'trace' }, { t: 'Silence the echo', d: 'Chorus −18, but no lead on the Spire.', fx: 'silence' }],
    lose: 'The Choirmaster withdrew into the static. We will have to find the source the slow way.' },
];
// bonds: soldiers who survive operations together fight better side by side
const BOND_LV = [0, 3, 6, 10];
const BOND_NAMES = ['', 'Comrades', 'Battle buddies', 'Inseparable'];
// personality traits, earned from what happens to a soldier (three at most)
const PTRAITS = {
  steady: { name: 'Steady', good: true, desc: '+10 will.', how: 'Finished an operation on 2 HP or less.' },
  jumpy: { name: 'Jumpy', good: false, desc: '−5 aim, +1 mobility.', how: 'Was Shaken in battle.' },
  eagle: { name: 'Eagle-eyed', good: true, desc: '+5 aim.', how: 'Three kills from 10 or more tiles away.' },
  brawler: { name: 'Brawler', good: true, desc: '+10 aim within 4 tiles.', how: 'Four kills from 4 tiles or less.' },
  caretaker: { name: 'Caretaker', good: true, desc: 'Medkits heal 1 more.', how: 'Healed 15 HP in total.' },
  nightowl: { name: 'Night owl', good: true, desc: '+2 sight at night.', how: 'Won three night operations.' },
  grudge: { name: 'Grudge', good: false, desc: '+5 aim, −10 will.', how: 'Lost a bonded comrade.' },
  thick: { name: 'Thick-skinned', good: true, desc: '+1 HP.', how: 'Survived taking 5 or more damage in three operations.' },
};
// weather: rolled per battle from what the biome allows
const WEATHER = {
  clear: { name: 'Clear', sight: 0, desc: '' },
  rain: { name: 'Rain', sight: -2, desc: 'Everyone sees 2 tiles less.' },
  fog: { name: 'Fog', sight: -3, desc: 'Everyone sees 3 tiles less.' },
  sand: { name: 'Sandstorm', sight: -4, desc: 'Everyone sees 4 tiles less, and shots past 8 tiles are −10 aim.' },
};
const BIOME_WEATHER = { urban: ['rain', 'fog'], industrial: ['rain', 'fog'], rural: ['rain', 'fog'], forest: ['rain', 'fog'], desert: ['sand'], spire: ['fog'], base: [] };
const DIFFS = {
  easy: { name: 'Recruit', aim: -8, hp: -1, pods: 0, chorus: 0.7, credits: 240, res: 10, timer: 2, desc: 'Gentler aim and health for the Choir. Good for learning the ropes.' },
  normal: { name: 'Veteran', aim: 0, hp: 0, pods: 0, chorus: 1, credits: 180, res: 8, timer: 0, desc: 'The intended experience.' },
  hard: { name: 'Legend', aim: 6, hp: 1, pods: 1, chorus: 1.3, credits: 140, res: 7, timer: -1, desc: 'More Choir, sharper aim, a faster Chorus. Mistakes are permanent.' },
};

const FIRST = ['Ana', 'Kofi', 'Mei', 'Ravi', 'Sofia', 'Tomas', 'Yara', 'Idris', 'Lena', 'Mateo', 'Noor', 'Ilya', 'Amara', 'Jonas', 'Priya', 'Diego', 'Hana', 'Emeka', 'Freya', 'Kenji', 'Zara', 'Luca', 'Aiyana', 'Omar', 'Ingrid', 'Tariq', 'Nadia', 'Felix', 'Leilani', 'Bastian', 'Chioma', 'Arjun', 'Elif', 'Marek', 'Saoirse', 'Thabo', 'Rosa', 'Viktor', 'Mina', 'Caleb', 'Inez', 'Dmitri', 'Wren', 'Yusuf', 'Paloma', 'Soren'];
const LAST = ['Okafor', 'Lindqvist', 'Tanaka', 'Reyes', 'Haddad', 'Novak', 'Mensah', 'Kowalski', 'Silva', 'Nakamura', 'Abara', 'Petrov', 'Moreau', 'Osei', 'Vance', 'Castillo', 'Kaur', 'Dubois', 'Achebe', 'Sato', 'Brennan', 'Farouk', 'Halloran', 'Ivanova', 'Jensen', 'Kimura', 'Lazaro', 'Mbeki', 'Nilsen', 'Ortega', 'Quist', 'Rahman', 'Sorensen', 'Takeda', 'Umarov', 'Varga', 'Wolfe', 'Yilmaz', 'Zhou', 'Adeyemi', 'Calloway', 'Duarte'];
const NICKS = ['Ghost', 'Anvil', 'Hammer', 'Echo', 'Flint', 'Vesper', 'Rook', 'Cinder', 'Lark', 'Bastion', 'Sable', 'Mako', 'Rivet', 'Spindle', 'Quill', 'Jackal', 'Halo', 'Ember', 'Gauge', 'Kestrel', 'Brick', 'Fable', 'Tinder', 'Volt', 'Drift', 'Saint', 'Hush', 'Bishop', 'Marrow', 'Teacup', 'Domino', 'Moth', 'Sparrow', 'Pepper', 'Ledger', 'Tin', 'Harrow'];
// soldier appearance: headgear styles, hair colours, armour tints and accent colours ('' = the default)
const LOOK = {
  heads: ['Helmet', 'Field cap', 'Hood', 'Bare head'],
  hair: ['#1c1410', '#3b2414', '#6b4423', '#a8743a', '#d8b878', '#8a8a8a', '#b33a2a'],
  tints: ['', '#3f4d3a', '#7a6a4e', '#454c56', '#25282d', '#6a3030', '#2f5560', '#7c8186'],
  tintNames: ['Standard issue', 'Woodland', 'Desert', 'Urban grey', 'Night black', 'Crimson', 'Teal', 'Arctic'],
  accents: ['', '#ff6a3d', '#ffd24f', '#5fd38a', '#4fb3ff', '#c88cff', '#f2f2f2'],
};
const BIO_JOB = ['Former bridge engineer', 'Ex-paramedic', 'Former long-haul trucker', 'Ex-schoolteacher', 'Former mountain guide', 'Ex-police dispatcher', 'Former trawler hand', 'Ex-electrician', 'Former line cook', 'Former university sprinter', 'Ex-mine surveyor', 'Former radio host', 'Ex-firefighter', 'Former orchard farmer', 'Ex-courier pilot', 'Former museum restorer'];
const BIO_QUIRK = ['Hums when nervous.', 'Keeps a tally of every Thrall freed.', 'Writes letters home they never send.', 'Carries a Choir shard as a charm.', 'Never misses morning drills.', 'Distrusts anyone who sleeps in.', 'Swears the Choir sounds like an old hymn.', 'Still carries a dead phone full of family photos.', 'Can fix anything with tape and wire.', 'Volunteers for every night patrol.', 'Talks to their rifle before every shot.', 'Shares rations with whoever looks hungriest.', 'Has not laughed since the sky first sang.', 'Knows every word of a song nobody else remembers.'];
// weapon attachments: one per slot, built in Engineering, each unit fitted to one soldier's weapon
const ATTACH_SLOTS = { optic: 'Optic', mag: 'Magazine', stock: 'Stock and trigger' };
const ATTACH = {
  reflex: { slot: 'optic', name: 'Reflex Sight', aim: 5, cost: { credits: 25, alloy: 4 }, desc: '+5 aim.' },
  holo: { slot: 'optic', name: 'Holo Optic', aim: 8, crit: 5, tech: 'alloys', cost: { credits: 40, alloy: 8 }, desc: '+8 aim and +5% critical chance.' },
  seeker: { slot: 'optic', name: 'Seeker Optic', aim: 12, crit: 10, tech: 'aut_watcher', cost: { credits: 60, alloy: 10, cores: 1 }, desc: '+12 aim and +10% critical chance. Grown from Watcher lenses.' },
  drum: { slot: 'mag', name: 'Drum Magazine', ammo: 1, cost: { credits: 20, alloy: 4 }, desc: '+1 ammo.' },
  twin: { slot: 'mag', name: 'Twin Feed', ammo: 2, tech: 'alloys', cost: { credits: 35, alloy: 8 }, desc: '+2 ammo.' },
  shred: { slot: 'mag', name: 'Shredder Rounds', dmg: 1, tech: 'echo', cost: { credits: 45, alloy: 8, cores: 1 }, desc: '+1 damage on every hit.' },
  brace: { slot: 'stock', name: 'Bracing Stock', owAim: 10, cost: { credits: 25, alloy: 5 }, desc: '+10 aim on reaction shots, Overwatch included.' },
  trigger: { slot: 'stock', name: 'Hair Trigger', crit: 10, critDmg: 1, tech: 'alloys', cost: { credits: 35, alloy: 6 }, desc: '+10% critical chance and +1 critical damage.' },
  skeleton: { slot: 'stock', name: 'Skeleton Stock', mob: 1, tech: 'aut_gnat', cost: { credits: 40, alloy: 8 }, desc: '+1 mobility. Light frame copied from Gnat drones.' },
};
const SKINS = ['#f1c9a5', '#e0ac7e', '#c68a5c', '#a86c45', '#8a5634', '#6a3f24', '#f3d2b8', '#d49a6a'];
const CODE_A = ['Ashen', 'Silent', 'Broken', 'Iron', 'Hollow', 'Pale', 'Burning', 'Crimson', 'Last', 'Cold', 'Shattered', 'Quiet', 'Black', 'Grey', 'Sunken', 'Bitter', 'Long', 'Lantern', 'Salt', 'Glass'];
const CODE_B = ['Lantern', 'Anthem', 'Harbor', 'Spindle', 'Meridian', 'Orchard', 'Furnace', 'Lullaby', 'Bastion', 'Cradle', 'Tide', 'Requiem', 'Signal', 'Ember', 'Vigil', 'Chorus', 'Hymn', 'Gate', 'Thread', 'Bell'];
