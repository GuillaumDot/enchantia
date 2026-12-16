// www/src/board_spot.js — Où se dresse le panneau d'affichage de chaque bourg (pur, 0 DOM/Three/aléa) : sur la place, près du puits, sur
// la première case libre (ni maison, ni mur, ni porte, ni étal ou brasero à moins de 1,6 case), face au puits. Un par bourg habité (pas
// les carrefours). Calculé une fois : les bourgs sont déterministes. Lu par boards.js (lecture, primes) et gfx_town.js (le modèle 3D),
// hors de t.props : les rangs des objets déplaçables (movables.js) ne bougent pas.
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { townSolid } from './town_solid.js';

let LIST = null;

// Tous les panneaux de l'île : { place, x, y, rot }.
export function boards() {
  if (LIST) return LIST;
  LIST = [];
  for (const t of SETTLEMENTS) if (t.r > 0 && t.kind !== 'cross') LIST.push(spot(t));
  return LIST;
}
function spot(t) { // première case libre de la place en tournant autour du puits, loin des étals et des braseros
  for (let r = 2; r <= 6; r++) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + 0.4, x = Math.round(t.x + Math.cos(a) * r), y = Math.round(t.y + Math.sin(a) * r), c = townCell(x, y);
    if (townSolid(x, y) || c === TC.LOT || c === TC.WALL || c === TC.GATE || c === TC.NONE || t.props.some((p) => Math.hypot(p.x - x, p.y - y) < 1.6)) continue;
    return { place: t.id, x, y, rot: Math.atan2(t.x - x, t.y - y) }; // face au puits
  }
  return { place: t.id, x: Math.round(t.x) + 2, y: Math.round(t.y) + 2, rot: 0 };
}
export const boardAt = (place) => boards().find((b) => b.place === place) || null;
