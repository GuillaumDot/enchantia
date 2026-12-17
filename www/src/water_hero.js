// www/src/water_hero.js — L'eau sous la main (pur, 0 DOM/Three/aléa) : à la rivière, boire remplit aussi les gourdes (« Remplir la
// gourde » quand la gorge ne brûle pas) ; au puits d'un bourg, d'un coron ou d'un relais, on tire un seau pour boire et remplir, pris
// sur le niveau du puits (wells.js) comme pour les habitants : à sec, il ne donne rien ; condamné, son eau rend malade (on n'en remplit
// pas sa gourde). Même geste pour un habitant qui boit à l'eau vive (water_goals passe par useEnv 'drink').
//   waterMenu (useEnv.menu), waterAct (useEnv.more), findWell (findWorldAction.more), useWell (useWorld.more).
import { getNpc, setNpc } from './state.js';
import { wellsAll, levelOf, drawWater, fouled, wellLine } from './wells.js';
import { catchIll } from './body.js';
import { skinsIn } from './surv_items.js';
import { refillSkins, skinOf, ROAD } from './thirst_road.js';

const N = {}, cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const WATER = Object.freeze({ river: 120, dry: 30, draw: 0.1, reach: 1 }); // soif ôtée à la rivière ; soif sous laquelle on remplit d'abord ; seau tiré pour boire ; cases du puits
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
  if (o === 'fill') return g ? { ok: true, text: `Tu plonges ta gourde dans l'eau fraîche.${full(s, idx, g)}`, clip: 'loot_chest' } : { ok: false, text: skinOf(s, idx).n ? 'Ta gourde est déjà pleine.' : 'Tu n\'as pas de gourde.' };
  setNpc(s, idx, { thirst: Math.max(0, t0 - WATER.river) });
  return { ok: true, text: (t0 > WATER.dry ? 'L\'eau est froide. Ta soif s\'apaise.' : 'Tu bois une gorgée.') + full(s, idx, g), clip: 'loot_chest' };
}

// Le puits à un pas du héros p : { kind: 'world', sub: 'well', … } ou null.
export function findWell(s, p) {
  const w = wellsAll().find((q) => cheb(q.x, q.y, p.gridX, p.gridY) <= WATER.reach); if (!w) return null;
  const r = room(s, s.playerIdx), dry = p.thirst > WATER.dry, menu = [];
  if (dry || !r) menu.push({ k: 'drink', label: r ? 'Puiser, boire et remplir la gourde' : 'Puiser et boire' });
  if (r && !dry) menu.push({ k: 'fill', label: 'Remplir la gourde' }, { k: 'drink', label: 'Puiser et boire' });
  return { kind: 'world', sub: 'well', label: menu[0].label + (menu.length > 1 ? ' …' : ''), name: 'Puits', x: w.x, y: w.y, id: w.id, menu, text: wellLine(s, w.x, w.y) };
}
// Tirer un seau au puits it.id : opt 'drink' (boire tout son soûl, remplir) ou 'fill'. null si ce n'est pas un puits.
export function useWell(s, idx, it, opt) {
  if (it.sub !== 'well') return null;
  const w = wellsAll()[it.id], n = getNpc(s, idx, N), o = opt || (it.menu && it.menu[0] && it.menu[0].k) || 'drink';
  if (!w || cheb(w.x, w.y, n.gridX, n.gridY) > WATER.reach + 1) return { ok: false, text: 'Trop loin du puits.' };
  if (levelOf(s, w) < 0.5) return { ok: false, text: 'Le seau remonte vide : le puits est à sec.' };
  const bad = fouled(s, w), g = bad ? 0 : refillSkins(s, idx, n, s.ext[idx]);
  if (g) { drawWater(s, w, g * ROAD.well); s.events.push({ t: 'skin_fill', idx, n: g, well: w.id, tick: s.tick }); }
  if (o === 'fill') return g ? { ok: true, text: `La corde grince, le seau remonte : tu remplis ta gourde.${full(s, idx, g)}`, clip: 'loot_chest' }
    : { ok: false, text: bad ? 'L\'eau sent la charogne : pas dans ta gourde.' : skinOf(s, idx).n ? 'Ta gourde est déjà pleine.' : 'Tu n\'as pas de gourde.' };
  drawWater(s, w, WATER.draw); setNpc(s, idx, { thirst: 0 });
  s.events.push({ t: 'water_draw', idx, k: 'well', n: 0, well: w.id, x: w.x, y: w.y, tick: s.tick });
  if (bad) { catchIll(s, idx, 2, 2); return { ok: true, text: 'Tu bois… l\'eau a un goût de charogne. Le ventre se tord déjà.', clip: 'loot_chest' }; }
  return { ok: true, text: 'La corde grince, le seau remonte : tu bois tout ton soûl.' + full(s, idx, g), clip: 'loot_chest' };
}
