// www/src/bark_spot.js — Où se pose à l'écran une parole dite hors dialogue (pur, 0 DOM/Three/aléa) : collée à la tête de celui qui parle.
//   barkSpots(L, w, h, B, m)   L : [{ hx, hy, hr, bw, bh, up, side }] = le haut de la tête et son rayon à l'écran (px), la taille de la bulle, up :
//     ce qu'il faut laisser au prénom déjà posé sur la tête, side : la place prise à l'image d'avant (elle ne change pas sans raison).
//     B : { x, y, bw, bh } une place déjà prise (l'étiquette de l'objet visé), une liste de places (au combat : bulle d'aperçu, ordre de jeu, portraits et journal), ou rien. Rend le même tableau, chaque bulle avec on (0 : rien à montrer), side ('up', 'r', 'l'), x, y = le milieu de son bas, et tl : la pointe
//     [x, y, longueur, angle] du bord de la bulle vers celui qui parle. barkSpots.tail(b) la refait pour une bulle qui glisse vers sa place.
// Au-dessus de la tête d'abord ; tête en haut de l'écran, ou place prise par la parole d'un voisin plus proche : à côté de SA tête, à la hauteur
// du visage. Jamais ailleurs : la parole qui ne tient ni au-dessus ni à côté se tait le temps que la place se libère. Un coin qui touche une place
// prise : elle monte un peu, tant que la pointe suffit. Une place marquée soft (un bouton) ne la fait jamais taire. m : [gauche, droite], ce que
// l'encoche du téléphone cache (px).
export const SPOT = Object.freeze({ top: 44, edge: 6, gap: 9, side: 12, foot: 60, tail: 26, off: 12 }); // bandeau du haut, bord d'écran, écarts (la pointe tient dans gap), bas de l'écran (pouces), pointe au plus, tête sortie de l'écran

const cross = (a, b) => Math.abs(a.x - b.x) * 2 < a.bw + b.bw && a.y > b.y - b.bh && a.y - a.bh < b.y;
function at(b, k, w, h, B, m) { // la bulle à la place k ; faux si elle n'y tient pas
  const e = m[0] + b.bw / 2, f = w - m[1] - b.bw / 2;
  if (k === 'up') { b.x = Math.max(e, Math.min(f, b.hx)); b.y = b.hy - SPOT.gap - b.up; return b.y - b.bh >= SPOT.top && Math.abs(b.x - b.hx) <= b.bw / 2 + m[b.hx < w / 2 ? 0 : 1] - SPOT.edge; } // une tête sous l'encoche : la bulle, elle, reste à découvert
  b.x = b.hx + (k === 'r' ? 1 : -1) * (b.hr + SPOT.side + b.bw / 2); b.y = Math.max(SPOT.top + b.bh, Math.min(h - SPOT.foot, b.hy + b.hr + b.bh / 2)); for (const o of B) if (cross(b, o) && (b.first || o.y < b.hy + b.hr)) b.y = Math.min(h - SPOT.foot, o.y + b.bh + 1); // sous l'étiquette, s'il y a de quoi
  return b.x >= e && b.x <= f && Math.abs(b.y - b.bh / 2 - b.hy - b.hr) <= b.bh / 2 + b.hr;
}
// La pointe de la bulle, telle qu'elle est posée (en plein glissement aussi) : du bord vers la bouche, ou vers la tête quand elle est au-dessus (sans barrer le prénom : up).
function tail(b) {
  const L = b.x - b.bw / 2, R = b.x + b.bw / 2;
  if (b.side === 'up') { const m = Math.min(14, b.bw / 2 - 5), x0 = Math.max(L + m, Math.min(R - m, b.hx)); return ray(x0, b.y - 1.5, b.up ? x0 : b.hx, b.up ? b.y + SPOT.gap - 2 : b.hy - 1); }
  const r = b.side === 'r' ? 1 : -1, my = b.hy + b.hr * 1.2, m = Math.min(13, b.bh / 2 - 2); return ray(r > 0 ? L + 1.5 : R - 1.5, Math.max(b.y - b.bh + m, Math.min(b.y - m, my)), b.hx + r * (b.hr + 1), my);
}
const ray = (x0, y0, x1, y1) => [x0, y0, Math.max(4, Math.min(SPOT.tail, Math.hypot(x1 - x0, y1 - y0))), Math.atan2(y1 - y0, x1 - x0)];
const free = (b, P, soft) => !P.some((o) => !(soft && o.soft) && cross(b, o));
function lift(b, P) { // au-dessus de ce qu'elle touche, si la pointe va encore jusqu'à la tête
  const y = b.y - SPOT.tail + SPOT.gap; if (b.up) return false; for (let n = 0; n < 3; n++) { const o = P.find((p) => cross(b, p)); if (!o) return b.y - b.bh >= SPOT.top; b.y = o.y - o.bh; if (b.y < y) return false; } return false;
}
export function barkSpots(L, w, h, taken, inset) {
  const m = [0, 1].map((i) => Math.max(SPOT.edge, inset ? inset[i] : 0)), B = taken ? [].concat(taken) : [], D = [...L].sort((a, b) => b.hy - a.hy), P = B.slice(); // du plus bas à l'écran (le plus proche) au plus haut : le plus proche garde sa place
  for (const b of D) {
    b.on = 0; b.tl = null; if (b.hx < -SPOT.off || b.hx > w + SPOT.off || b.hy < -SPOT.off || b.hy > h + SPOT.off) continue; // hors de l'écran : rien au bord
    const out = b.hx > w / 2 ? ['l', 'r'] : ['r', 'l'], T = b.first ? [...out, 'up'] : ['up', ...out]; if (b.side && b.side !== 'up') T.unshift(...T.splice(T.indexOf(b.side), 1)); // first : à côté d'abord (réplique du dialogue)
    if (!b.first && b.side && b.side !== 'up' && at(b, 'up', w, h, B, m) && b.y - b.bh >= SPOT.top + 14 && free(b, P)) { b.side = 'up'; b.on = 1; b.tl = tail(b); P.push(b); continue; } // la place est franchement revenue au-dessus
    const k = T.find((c) => at(b, c, w, h, B, m) && (free(b, P) || (c === 'up' && lift(b, P)))) || T.find((c) => at(b, c, w, h, B, m) && free(b, P, true)); // au pire, un coin sous un bouton
    if (k) { b.side = k; b.on = 1; b.tl = tail(b); P.push(b); }
  }
  return L;
}
barkSpots.tail = tail;
// La réplique du dialogue (dlg_spot.js) : une seule bulle, à côté du visage d'abord (elle y reste d'une réplique à l'autre), au-dessus sinon ; on = 0 : aucune place.
const SAY = barkSpots.SAY = Object.freeze({ min: 184, max: 300, step: 12, slack: 16 }); // largeur de la bulle (px), par crans : elle ne se remet pas en page à chaque image ; slack : de quoi suivre une tête qui bouge
barkSpots.say = (b, w, h, taken, inset) => { b.first = 1; b.up = 0; return barkSpots([b], w, h, taken, inset)[0]; };
barkSpots.room = (hx, hr, l, r) => Math.max(SAY.min, Math.min(SAY.max, Math.floor((Math.max(r - hx, hx - l) - hr - SPOT.side - SPOT.edge - SAY.slack) / SAY.step) * SAY.step)); // l, r : la bande libre (bord, colonne des réponses)
