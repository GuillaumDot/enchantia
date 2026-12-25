// www/src/bark_spot.js — Où se pose à l'écran une parole dite hors dialogue (pur, 0 DOM/Three/aléa) : collée à la tête de celui qui parle.
//   barkSpots(L, w, h, B)   L : [{ hx, hy, hr, bw, bh, up, side }] = le haut de la tête et son rayon à l'écran (px), la taille de la bulle, up :
//     ce qu'il faut laisser au prénom déjà posé sur la tête, side : la place prise à l'image d'avant (elle ne change pas sans raison).
//     B : { x, y, bw, bh } une place déjà prise (l'étiquette de l'objet visé), une liste de places (au combat : bulle d'aperçu, ordre de jeu, portraits et journal), ou rien. Rend le même tableau, chaque bulle avec on (0 : rien à montrer), side ('up', 'r', 'l'), x, y = le milieu de son bas, et tl : la pointe
//     [x, y, longueur, angle] du bord de la bulle vers celui qui parle. barkSpots.tail(b) la refait pour une bulle qui glisse vers sa place.
// Au-dessus de la tête d'abord ; tête en haut de l'écran, ou place prise par la parole d'un voisin plus proche : à côté de SA tête, à la hauteur
// du visage. Jamais ailleurs : la parole qui ne tient ni au-dessus ni à côté se tait le temps que la place se libère.
export const SPOT = Object.freeze({ top: 44, edge: 6, gap: 9, side: 12, foot: 60, tail: 26, off: 12 }); // bandeau du haut, bord d'écran, écarts (la pointe tient dans gap), bas de l'écran (pouces), pointe au plus, tête sortie de l'écran

const cross = (a, b) => Math.abs(a.x - b.x) * 2 < a.bw + b.bw && a.y > b.y - b.bh && a.y - a.bh < b.y;
function at(b, k, w, h, B) { // la bulle à la place k ; faux si elle n'y tient pas
  const e = SPOT.edge + b.bw / 2;
  if (k === 'up') { b.x = Math.max(e, Math.min(w - e, b.hx)); b.y = b.hy - SPOT.gap - b.up; return b.y - b.bh >= SPOT.top && Math.abs(b.x - b.hx) <= b.bw / 2; }
  b.x = b.hx + (k === 'r' ? 1 : -1) * (b.hr + SPOT.side + b.bw / 2); b.y = Math.max(SPOT.top + b.bh, Math.min(h - SPOT.foot, b.hy + b.hr + b.bh / 2)); for (const o of B) if (cross(b, o) && o.y < b.hy + b.hr) b.y = Math.min(h - SPOT.foot, o.y + b.bh + 1); // sous l'étiquette, s'il y a de quoi
  return b.x >= e && b.x <= w - e && Math.abs(b.y - b.bh / 2 - b.hy - b.hr) <= b.bh / 2 + b.hr;
}
// La pointe de la bulle, telle qu'elle est posée (en plein glissement aussi) : du bord vers la bouche, ou vers la tête quand elle est au-dessus (sans barrer le prénom : up).
function tail(b) {
  const L = b.x - b.bw / 2, R = b.x + b.bw / 2;
  if (b.side === 'up') { const m = Math.min(14, b.bw / 2 - 5), x0 = Math.max(L + m, Math.min(R - m, b.hx)); return ray(x0, b.y - 1.5, b.up ? x0 : b.hx, b.up ? b.y + SPOT.gap - 2 : b.hy - 1); }
  const r = b.side === 'r' ? 1 : -1, my = b.hy + b.hr * 1.2, m = Math.min(13, b.bh / 2 - 2); return ray(r > 0 ? L + 1.5 : R - 1.5, Math.max(b.y - b.bh + m, Math.min(b.y - m, my)), b.hx + r * (b.hr + 1), my);
}
const ray = (x0, y0, x1, y1) => [x0, y0, Math.max(4, Math.min(SPOT.tail, Math.hypot(x1 - x0, y1 - y0))), Math.atan2(y1 - y0, x1 - x0)];
export function barkSpots(L, w, h, taken) {
  const B = taken ? [].concat(taken) : [], D = [...L].sort((a, b) => b.hy - a.hy), P = B.slice(); // du plus bas à l'écran (le plus proche) au plus haut : le plus proche garde sa place
  for (const b of D) {
    b.on = 0; b.tl = null; if (b.hx < -SPOT.off || b.hx > w + SPOT.off || b.hy < -SPOT.off || b.hy > h + SPOT.off) continue; // hors de l'écran : rien au bord
    const out = b.hx > w / 2 ? ['l', 'r'] : ['r', 'l'], T = ['up', ...out]; if (b.side && b.side !== 'up') T.unshift(...T.splice(T.indexOf(b.side), 1));
    if (b.side && b.side !== 'up' && at(b, 'up', w, h, B) && b.y - b.bh >= SPOT.top + 14 && !P.some((o) => cross(b, o))) { b.side = 'up'; b.on = 1; b.tl = tail(b); P.push(b); continue; } // la place est franchement revenue au-dessus
    for (const k of T) if (at(b, k, w, h, B) && !P.some((o) => cross(b, o))) { b.side = k; b.on = 1; b.tl = tail(b); P.push(b); break; }
  }
  return L;
}
barkSpots.tail = tail;
