// www/src/sf_swap.js — Le Souffle, 17 : changer d'arme en plein combat (pur, 0 DOM/Three). Ce qu'on porte sur soi se prend en main pour un
// temps du souffle : l'arc tant qu'ils sont loin, la lame dès qu'ils sont là, l'arme de rechange quand la première est tombée. La main
// exercée dégaine et frappe du même geste. Mêmes règles pour le héros et pour les gens ; les bêtes n'ont que leurs crocs.
//   armsOf(s, i)  [{ k, fr, w, off, on }] ce qu'il peut prendre en main     drawArms(s, i, k)  { ok, why }     armPick(s, i, t, d)  le choix d'un PNJ ('' : garder)
//   LINK (gear_sets.js, inventaire façon Diablo) : setsOf, drawSet remplacent la lecture du sac ci-dessous, même forme.
import { MATH_CAPS } from './data_world.js'; import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { itemInfo, equipItem, unequipSlot, listInventory } from './inventory.js';
import { armOf } from './combat_body.js'; import { setsOf, drawSet } from './gear_sets.js';

export const LINK = { gear_sets: { setsOf, drawSet } }; // les trois jeux d'armes que le héros compose à l'inventaire ; un PNJ, ceux qu'il porte
export const SWAP = Object.freeze({ far: 4, bow: 0.5, close: 0.7, wait: 3, max: 3, skill: 2 }); // cases où l'arc vaut mieux ; chances de changer ; rondes entre deux changements ; armes montrées au héros ; rang qui dégaine et frappe d'un geste
const FL = MATH_CAPS.FLAGS, N = {}, SHIELD = /^shield/;
const hand = (key) => (WEAPON_MATRIX[key] ? key : '');
export function armsOf(s, i) {
  const e = s.ext[i]; if (!e || !e.gear || (getNpc(s, i, N).bitFlags & FL.BEAST)) return []; if (LINK.gear_sets) return LINK.gear_sets.setsOf(s, i); const g = e.gear, K = new Set(), L = []; if (g.weapon && g.weapon !== 'fists') K.add(g.weapon);
  for (const k in e.inv || {}) if (e.inv[k] > 0 && k !== 'fists' && hand(k)) K.add(k); if (s.items) for (const it of s.items) if (it.owner === i && hand(it.key)) K.add(it.key);
  let off = g.off || ''; if (!off) for (const k in e.inv || {}) if (e.inv[k] > 0 && SHIELD.test(k)) off = k;
  for (const k of K) { const o = itemInfo(k), two = !!o.two || !!(WEAPON_MATRIX[k] || {}).ammo; L.push({ k, fr: o.label, w: k, off: two ? '' : off, on: g.weapon === k }); } return L;
}
export function drawArms(s, i, k) {
  if (LINK.gear_sets) return LINK.gear_sets.drawSet(s, i, k); const a = armsOf(s, i).find((x) => x.k === k); if (!a) return { ok: false, why: 'missing' }; const e = s.ext[i], was = e.gear.weapon;
  if (!listInventory.owned(s, i, k)) { if (was !== k) return { ok: false, why: 'missing' }; return { ok: true, why: '' }; } if (was && was !== 'fists' && !listInventory.owned(s, i, was)) (e.inv || (e.inv = {}))[was] = 1; // l'arme d'origine d'un habitant n'est pas dans son sac : elle y va, elle ne s'efface pas
  const r = equipItem(s, i, k); if (r.ok && !a.off && e.gear.off) unequipSlot(s, i, 'off'); else if (r.ok && a.off && a.off !== e.gear.off) equipItem(s, i, a.off); return { ok: !!r.ok, why: r.reason || '' };
}
const shot = (k) => !!(WEAPON_MATRIX[k] && WEAPON_MATRIX[k].ammo), arrows = (s, i, k) => { const am = WEAPON_MATRIX[k].ammo; return (listInventory.owned(s, i, am) | 0) > 0; };
export function armPick(s, i, t, d) {
  const cb = s.combat, e = s.ext[i]; if (!e || !e.gear || !cb || (getNpc(s, i, N).bitFlags & FL.BEAST) || !e.inv) return ''; const last = cb.swp && cb.swp[i]; if (last !== undefined && cb.round - last < SWAP.wait) return '';
  const now = armOf(s, i), bare = !e.gear.weapon || e.gear.weapon === 'fists', dry = now.ammo && !arrows(s, i, e.gear.weapon); if (!bare && !dry && !(now.ammo ? d <= 1 : d >= SWAP.far)) return ''; let best = '', bv = 0;
  for (const a of armsOf(s, i)) { if (a.on || !WEAPON_MATRIX[a.w]) continue; const bow = shot(a.w); if (bow ? d < 2 || !arrows(s, i, a.w) : !bare && !dry && !now.ammo) continue; const v = WEAPON_MATRIX[a.w].dmg + (bow && d >= SWAP.far ? 6 : 0); if (v > bv) { bv = v; best = a.k; } }
  return best && (bare || dry || s.rng() < (now.ammo ? SWAP.close : SWAP.bow)) ? best : '';
}
