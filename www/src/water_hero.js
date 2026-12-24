// www/src/water_hero.js — L'eau vive sous la main (pur, 0 DOM/Three/aléa) : à la rivière, boire remplit aussi les gourdes (« Remplir
// la gourde » quand la gorge ne brûle pas). Même geste pour un habitant qui boit à l'eau vive (water_goals passe par useEnv 'drink').
// Le puits (seau tiré sur son niveau, condamné, à sec) est à well_use.js, qui reprend la même règle : WATER.dry, waterAct.full.
//   waterMenu (useEnv.menu), waterAct (useEnv.more).
import { getNpc, setNpc } from './state.js';
import { skinsIn } from './surv_items.js';
import { refillSkins, skinOf } from './thirst_road.js';
import { waterNear } from './wells.js';

const N = {};
export const WATER = Object.freeze({ river: 120, dry: 30 }); // soif ôtée à la rivière ; soif sous laquelle on remplit d'abord
const room = (s, i) => skinsIn((s.ext[i] || {}).inv).room;
const full = (s, i, g, n = skinsIn((s.ext[i] || {}).inv).n) => (!g ? '' : n > 1 ? ` Tes ${n} gourdes sont pleines (+${g} gorgées).` : ' Ta gourde est pleine.');

// Menu de l'eau vive : remplir la gourde quand elle n'est pas pleine (en tête si l'on n'a pas soif ; sinon boire la remplit aussi).
export function waterMenu(s, idx, k, m) {
  if (k !== 'water' || !room(s, idx)) return;
  const d = m.findIndex((o) => o.k === 'drink');
  if (getNpc(s, idx, N).thirst > WATER.dry) { if (d >= 0) m[d] = { k: 'drink', label: 'Boire et remplir la gourde' }; }
  else m.splice(0, 0, { k: 'fill', label: 'Remplir la gourde' });
}
// À l'eau vive : boire (et remplir ses gourdes), ou remplir seulement. null : ce geste n'est pas le nôtre.
export function waterAct(s, idx, it, o) {
  if (o !== 'drink' && o !== 'fill') return null;
  const n = getNpc(s, idx, N), t0 = n.thirst, g = refillSkins(s, idx);
  if (g) s.events.push({ t: 'skin_fill', idx, n: g, well: -1, tick: s.tick });
  const foul = !!(waterNear.sip && (g || o === 'drink') && waterNear.sip(s, idx, it.x, it.y)); // fleuve souillé (artery_river.js) : à la gourde comme à la main, il en a dans le ventre
  if (o === 'fill') return g && foul ? { ok: true, text: 'Tu remplis ta gourde et tu goûtes : l\'eau est trouble, elle sent la charogne.', clip: 'loot_chest' } : g ? { ok: true, text: `Tu plonges ta gourde dans l'eau fraîche.${full(s, idx, g)}`, clip: 'loot_chest' } : { ok: false, text: skinOf(s, idx).n ? 'Ta gourde est déjà pleine.' : 'Tu n\'as pas de gourde.' };
  setNpc(s, idx, { thirst: Math.max(0, t0 - WATER.river) }); if (foul) return { ok: true, text: 'L\'eau est trouble, elle sent la charogne. Ton ventre se tord.', clip: 'loot_chest' };
  return { ok: true, text: (t0 > WATER.dry ? 'L\'eau est froide. Ta soif s\'apaise.' : 'Tu bois une gorgée.') + full(s, idx, g), clip: 'loot_chest' };
}
waterAct.full = full; // « Ta gourde est pleine. » : le même mot au puits (well_use.js)
