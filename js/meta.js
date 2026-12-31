'use strict';
// ---------- Achievements (shared by every campaign and skirmish on this device) and soldier medals ----------
const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Blood', desc: 'Kill your first Choir unit.', glyph: 'ac-fire' },
  { id: 'overwatch', name: 'Watchful', desc: 'Kill an enemy with a reaction shot.', glyph: 'ac-ow' },
  { id: 'long_shot', name: 'Long Shot', desc: 'Kill an enemy from 15 or more tiles away.', glyph: 'p-deadeye' },
  { id: 'high_ground', name: 'High Ground', desc: 'Kill an enemy while standing on high ground.', glyph: 'pp-tower' },
  { id: 'demolition', name: 'Demolition Crew', desc: 'Kill three enemies with one explosion.', glyph: 'g-frag' },
  { id: 'medic', name: 'Medic!', desc: 'Heal 30 HP in total with medkits.', glyph: 'm-kit' },
  { id: 'flawless', name: 'Flawless', desc: 'Win an operation without anyone taking damage.', glyph: 'pp-guard' },
  { id: 'streak', name: 'Everyone Comes Home', desc: 'Win five operations in a row without losing a soldier.', glyph: 'pp-heart' },
  { id: 'night', name: 'Night Owl', desc: 'Win a night operation.', glyph: 'x-optic' },
  { id: 'convoy', name: 'Delivered', desc: 'Get a convoy truck to safety.', glyph: 'ac-recover' },
  { id: 'defense', name: 'Hold the Line', desc: 'Defend Ironroot from an assault.', glyph: 'ac-hunker' },
  { id: 'major', name: 'Old Guard', desc: 'Promote a soldier to Major.', glyph: 'a-aegis' },
  { id: 'researcher', name: 'Lab Rat', desc: 'Complete 12 research projects in one campaign.', glyph: 'f-lab' },
  { id: 'arc', name: 'Arms Race', desc: 'Build the Arc Weapon Program.', glyph: 't-arc' },
  { id: 'scholar', name: 'Choir Scholar', desc: 'Meet all 15 Choir types.', glyph: 't-echo' },
  { id: 'veteran', name: 'Veteran Commander', desc: 'Fight 50 battles.', glyph: 'p-barrage' },
  { id: 'herald', name: 'Herald Slayer', desc: 'Kill a Herald of the Choir.', glyph: 'pp-exec' },
  { id: 'story', name: 'The Whole Story', desc: 'Win all five story operations in one campaign.', glyph: 'x-psi' },
  { id: 'daily', name: 'Daily Duty', desc: 'Win a daily challenge.', glyph: 'ac-recover' },
  { id: 'ironman', name: 'Iron Director', desc: 'Win a campaign in Ironman mode.', glyph: 'x-plates' },
  { id: 'spire', name: 'Spire Breaker', desc: 'Win a campaign.', glyph: 't-decrypt' },
  { id: 'legend', name: 'Legend', desc: 'Win a campaign on Legend difficulty.', glyph: 'pp-fang' },
];
const MEDALS = {
  ace: { name: 'Ace', desc: 'Three or more kills in one operation.', color: '#ffcc4d', glyph: 'pp-fang' },
  eagle: { name: 'Eagle Eye', desc: 'A kill from 12 or more tiles away.', color: '#4fb3ff', glyph: 'p-deadeye' },
  iron: { name: 'Iron Heart', desc: 'Finished an operation after dropping to 2 HP or less.', color: '#ff6a3d', glyph: 'pp-heart' },
  angel: { name: 'Guardian Angel', desc: 'Healed 8 or more HP in one operation.', color: '#5fd38a', glyph: 'm-kit' },
  ribbon: { name: 'Campaign Ribbon', desc: 'Survived ten operations.', color: '#c88cff', glyph: 'pp-salvo' },
};
const Ach = {
  get() { try { return JSON.parse(localStorage.getItem('bulwark_ach') || '{}') || {}; } catch (e) { return {}; } },
  has(id) { return !!this.get()[id]; },
  count() { const a = this.get(); return ACHIEVEMENTS.filter(x => a[x.id]).length; },
  unlock(id) {
    const a = this.get(); if (a[id]) return;
    const def = ACHIEVEMENTS.find(x => x.id === id); if (!def) return;
    a[id] = Date.now();
    try { localStorage.setItem('bulwark_ach', JSON.stringify(a)); } catch (e) { /* storage unavailable */ }
    SFX.play('medal');
    if (typeof Game !== 'undefined') Game.toast(`Achievement earned: ${def.name}`);
  },
  reset() { try { localStorage.removeItem('bulwark_ach'); } catch (e) { /* ignore */ } },
};
// small medal ribbons for a soldier: { ace: 2, eagle: 1 }
function medalRibbons(medals, size = 22) {
  const m = medals || {};
  return Object.keys(MEDALS).filter(k => m[k]).map(k => `<span class="medal" data-tip="${esc(MEDALS[k].name)}: ${esc(MEDALS[k].desc)}${m[k] > 1 ? ' (×' + m[k] + ')' : ''}">${ico(MEDALS[k].glyph, 'medal', { s: size, color: MEDALS[k].color, badge: m[k] > 1 ? '×' + m[k] : '' })}</span>`).join('');
}
