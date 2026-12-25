// www/src/odd_place.js — Ce qu'est un endroit, et ce qui n'y a pas sa place (pur, 0 DOM/Three/aléa). placeOf(s, x, y) dit où l'on est :
// dans une pièce (temple, taverne, maison, forge, écurie ou moulin pleins de foin, caserne, étuves, boutique), ou dehors (marché,
// rue d'un bourg, route, repaire, camp, autel, campagne). Puis les gravités : une lame tirée inquiète peu sur la route, beaucoup
// au marché, à la taverne, chez quelqu'un ou au temple ; un cercle tracé fait peur partout où il y a du monde ; une torche allumée
// en plein jour fait sourire, au temple elle offense (les cierges y suffisent), près du foin elle fait crier. Lu par unease.js.
import { getCell } from './grid.js';
import { roomAt } from './interiors.js';
import { placeAt } from './repute.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { daylight } from './light.js';

export const PLACE_FR = Object.freeze({ temple: 'au temple', shrine: 'à l\'autel', tavern: 'à la taverne', house: 'chez quelqu\'un', forge: 'à la forge', barn: 'près du foin',
  barracks: 'à la caserne', baths: 'aux étuves', shop: 'dans une boutique', court: 'à la cour', market: 'au marché', street: 'en pleine rue', road: 'sur la route', wild: 'dans la campagne', lair: 'au repaire', camp: 'au camp' });
const ROOM_K = { house: 'house', cottage: 'house', shack: 'house', manor: 'house', cabin: 'house', farm: 'barn', mill: 'barn', stable: 'barn', tavern: 'tavern', tavern_port: 'tavern', inn: 'tavern',
  smithy: 'forge', temple: 'temple', barracks: 'barracks', prison: 'barracks', bathhouse: 'baths', herbalist: 'shop', black_market: 'shop', chapel: 'temple', castle: 'court', keep: 'barracks' };
// Gravité d'une lame tirée (0 : personne ne s'en étonne), d'un cercle tracé, selon le lieu.
export const BLADE = Object.freeze({ wild: 0, lair: 0, road: 1, camp: 1, forge: 1, barracks: 1, street: 2, barn: 2, market: 3, tavern: 3, temple: 3, shrine: 3, house: 3, shop: 3, baths: 3, court: 3 });
export const RITE_LVL = Object.freeze({ wild: 1, lair: 1, road: 2, camp: 2, street: 2, forge: 2, barracks: 3, barn: 3, market: 3, tavern: 3, temple: 3, shrine: 3, house: 3, shop: 3, baths: 3, court: 3 });
// Une torche allumée qui n'a rien à faire là : [lieu, seulement de jour, gravité, réplique]. La nuit, une torche dehors est normale.
export const ODD = Object.freeze([
  ['barn', 0, 3, 'torch_hay'], ['temple', 0, 2, 'torch_temple'], ['shrine', 1, 1, 'torch_day'], ['baths', 1, 1, 'torch_in'], ['house', 1, 1, 'torch_in'],
  ['tavern', 1, 1, 'torch_in'], ['shop', 1, 1, 'torch_in'], ['forge', 1, 1, 'torch_in'], ['barracks', 1, 1, 'torch_in'], ['court', 1, 1, 'torch_in'],
  ['street', 1, 1, 'torch_day'], ['market', 1, 1, 'torch_day'], ['road', 1, 1, 'torch_day'], ['camp', 1, 1, 'torch_day'], ['wild', 1, 1, 'torch_day']
]);
const SACRED = /^(temple|shrine)$/;
export const isSacred = (k) => SACRED.test(k || '');

// Où est la case (x, y) : { k, town, inside, room } (objet out réutilisable). room = la pièce (interiors.js) ou null.
export function placeOf(s, x, y, out = {}) {
  const r = roomAt(x, y);
  out.room = r; out.inside = r ? 1 : 0; out.town = r && r.town !== undefined ? r.town : placeAt(x, y);
  if (r) { out.k = ROOM_K[r.type] || 'house'; return out; }
  for (const t of SITES) if (t.x !== undefined && Math.hypot(t.x - x, t.y - y) <= t.r) { out.k = t.kind === 'bandit' ? 'lair' : t.kind === 'shrine' ? 'shrine' : 'camp'; return out; }
  const T = out.town >= 0 && out.town < 100 ? SETTLEMENTS[out.town] : null;
  if (T) { const m = T.market; out.k = m && Math.hypot(m[0] - x, m[1] - y) <= 5 ? 'market' : Math.hypot(T.x - x, T.y - y) <= T.r ? 'street' : 'road'; return out; }
  const v = s.grid ? getCell(s.grid, x, y) : 0;
  out.k = (v & 15) === 2 ? 'road' : 'wild';
  return out;
}

// Une torche allumée en (x, y) maintenant : { lvl, why } ou null. Le jour, c'est passé 8 h et avant 18 h (pleine lumière).
export function oddTorch(s, x, y, P = placeOf(s, x, y, {})) {
  if (x < -1024) return null; // sous terre, il fait toujours nuit
  const day = daylight(s) >= 1 && s.weather !== 3;
  for (const r of ODD) if (r[0] === P.k && (!r[1] || day)) return { lvl: r[2], why: r[3] };
  return null;
}
