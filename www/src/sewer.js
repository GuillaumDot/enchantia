// www/src/sewer.js — Les bouches d'égout (pur, 0 DOM/Three ni aléa). En ville, au village, dans un coron, le réseau souterrain (under_road.js) ne s'ouvre pas
// par une grotte : on y descend par une bouche d'égout, un avaloir de pierre collé au mur d'une maison, sa grille au ras de la rue. Hors des bourgs, les
// ruines et les friches gardent leur entrée de grotte, les mines la leur.
//   livedIn(t)                    le lieu habité où tombe t ({ x, y, town? } : une mine compte pour son bourg), ou null
//   drainSpot(s, T, x, y, ok)     la place de la bouche dans T, au plus près de (x, y) : { x, y case, px, py place du modèle (cases), rot, gx, gy case d'à côté, où se tient
//                                 qui la garde } ; null si rien ne va
//   sewerWords(q)                 les mots de la bouche q de mouthsOf : { map, icon, label, go, shut, dig, … } selon qu'elle est un égout ou une galerie
import { getCell, createChunkCache } from './grid.js'; import { solidAt } from './collide.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { thingAt } from './thing_at.js';
import { footOf } from './foot.js';
import { roomAt } from './interiors.js';
import { placeOf } from './causes.js';

// reach : cases autour du lieu visé ; back : du mur au milieu du modèle (m) ; half : demi-largeur de l'avaloir (m) ; door : cases libres devant une porte ;
// prop : écart aux objets posés (cases) ; off : écart au milieu de la case (m) ; en cases de détour, dirt : un sol qui n'est pas une rue, hid : le côté nord d'une
// maison, que son toit cache à la vue de jeu, side : un flanc
export const SEWER = Object.freeze({ reach: 16, back: 0.8, half: 0.7, door: 2, prop: 1.4, off: 0.75, dirt: 5, hid: 9, side: 5 });
const D4 = [[0, 1], [1, 0], [0, -1], [-1, 0]], PAVED = { 2: 1, 9: 1 };

export function livedIn(t) {
  if (t.town >= 0 && SETTLEMENTS[t.town]) return SETTLEMENTS[t.town];
  const on = (p) => p.r > 0 && Math.hypot(p.x - t.x, p.y - t.y) <= p.r + 1; return SETTLEMENTS.find(on) || SITES.find((p) => p.kind === 'coron' && on(p)) || null;
}

// La face de la maison h contre laquelle se tient la case (x, y) : { px, py, rot } du modèle, dos au mur ; null si elle n'est devant aucun pan plein.
function against(h, x, y) {
  const f = footOf.any(h.k); if (!f) return null; const c = Math.cos(h.rot), n = Math.sin(h.rot), wx = (x - h.x) * 2, wz = (y - h.y) * 2, lx = wx * c - wz * n, lz = wx * n + wz * c; // repère de la maison, en mètres
  const X0 = f.x0 * h.sx, X1 = f.x1 * h.sx, Z0 = f.z0 * h.sz, Z1 = f.z1 * h.sz, S = SEWER, m = S.half, inX = lx > X0 + m - 0.6 && lx < X1 - m + 0.6, inZ = lz > Z0 + m - 0.6 && lz < Z1 - m + 0.6, cx = Math.max(X0 + m, Math.min(X1 - m, lx)), cz = Math.max(Z0 + m, Math.min(Z1 - m, lz));
  const P = lz > Z1 && inX ? [cx, Z1 + S.back, 0, 1] : lz < Z0 && inX ? [cx, Z0 - S.back, 0, -1] : lx > X1 && inZ ? [X1 + S.back, cz, 1, 0] : lx < X0 && inZ ? [X0 - S.back, cz, -1, 0] : null; if (!P) return null;
  for (const d of [-m, 0, m]) { // le pan est plein sur toute la largeur de l'avaloir : ni renfoncement, ni perron
    const i = Math.min(f.cols - 1, Math.max(0, Math.floor(((P[2] ? (P[2] > 0 ? X1 - 0.1 : X0 + 0.1) : P[0] + d * 0.95) / h.sx - f.x0) / (f.x1 - f.x0) * f.cols))), j = Math.min(f.rows - 1, Math.max(0, Math.floor(((P[3] ? (P[3] > 0 ? Z1 - 0.1 : Z0 + 0.1) : P[1] + d * 0.95) / h.sz - f.z0) / (f.z1 - f.z0) * f.rows)));
    if (!f.bits[j * f.cols + i]) return null;
  }
  return { px: h.x + (P[0] * c + P[1] * n) / 2, py: h.y + (P[1] * c - P[0] * n) / 2, rot: h.rot + Math.atan2(P[2], P[3]) };
}

// Le pays tel que la graine l'a fait, sans une caisse poussée ni un chemin construit : une bouche, et tout l'égout tracé dessous, reste au même endroit d'une partie rechargée à l'autre.
let BARE = null; const land = (s) => { // un monde sans rien dessus : ce qu'on lui demande ne dépend que de la graine
  if (!BARE || BARE.seed !== s.grid.seed) { const o = BARE = { seed: s.grid.seed, grid: createChunkCache(s.grid.seed, 24), structures: [], ext: [], npcCount: 0, cellAt: (x, y) => getCell(o.grid, x, y), blocked: (x, y) => solidAt(o, x, y) }; } return BARE;
};
export function drainSpot(s, T, x0, y0, ok) {
  s = land(s); const S = SEWER, at = s.cellAt, free = (v) => ((v & 15) < 3 || (v & 15) > 6) && !(v >>> 24) && !(v & (1 << 20)) && ((v >> 10) & 3) === 0, gates = T.gates || [], props = T.props || []; let best = null, bc = 1e9;
  const far = Math.hypot(x0 - T.x, y0 - T.y), k = far > T.r * 0.5 ? T.r * 0.5 / far : 1; x0 = T.x + (x0 - T.x) * k; y0 = T.y + (y0 - T.y) * k; const X = Math.round(x0), Y = Math.round(y0); // une mine est dehors : la bouche, elle, est dans le bourg
  for (let y = Y - S.reach; y <= Y + S.reach; y++) for (let x = X - S.reach; x <= X + S.reach; x++) {
    const d = Math.hypot(x - x0, y - y0); if (d >= bc || Math.hypot(x - T.x, y - T.y) > T.r) continue; const v = at(x, y); if (!free(v) || roomAt(x, y)) continue;
    const c0 = d + (PAVED[v & 15] ? 0 : S.dirt); if (c0 >= bc) continue;
    if (T.lots.some((l) => l.door && Math.max(Math.abs(l.door[0] - x), Math.abs(l.door[1] - y)) < S.door) || gates.some((g) => Math.hypot(g.x - x, g.y - y) < 4) || props.some((p) => Math.hypot(p.x - x, p.y - y) < S.prop) || (ok && !ok(x, y))) continue;
    for (const [dx, dy] of D4) {
      const cost = c0 + (dy < 0 ? S.hid : dx ? S.side : 0); if (cost >= bc) continue;
      if (free(at(x - dx, y - dy)) || !free(at(x + dx, y + dy)) || (!free(at(x + dy, y + dx)) && !free(at(x - dy, y - dx)))) continue; // un mur derrière, la rue devant, un côté au moins où passer
      const h = thingAt(s, x - dx, y - dy); if (!h || h.sort !== 'roof') continue; const q = against(h, x, y); if (!q || Math.hypot(q.px - x, q.py - y) * 2 > S.off) continue; const l = free(at(x + dy, y + dx)); best = { x, y, gx: l ? x + dy : x - dy, gy: l ? y + dx : y - dx, ...q }; bc = cost;
    }
  }
  return best;
}
drainSpot.land = land;

const CAVE = { map: 'Passage souterrain', icon: '∩', label: 'Passage', in: 'Entrer dans la galerie', go: 'Traverser d\'une traite', shut: 'Boucher le passage', dig: 'Déblayer le passage', done: 'La bouche est comblée. Plus personne ne passera par là avant un moment.', open: 'Un souffle froid\u00a0: le passage est rouvert.', low: 'Descends de cheval d\'abord\u00a0: la galerie est basse.', way: 'dans le noir', cleared: 'On déblaie l\'entrée d\'un passage\u00a0: des galeries s\'ouvrent dessous.', filled: 'On a comblé l\'entrée du passage.' };
const DRAIN = { map: 'Bouche d\'égout', icon: '▦', label: 'Égout', in: 'Descendre dans l\'égout', go: 'Traverser d\'une traite', shut: 'Condamner l\'égout', dig: 'Dégager l\'égout', done: 'Des pierres plein la grille\u00a0: plus personne ne passera par là avant un moment.', open: 'La grille joue de nouveau. L\'air qui monte sent la vase.', low: 'Descends de cheval d\'abord\u00a0: on n\'entre là qu\'à pied.', way: 'dans l\'eau noire et les vieilles galeries', cleared: 'On dégage une bouche d\'égout\u00a0: on descend de nouveau dessous.', filled: 'On a condamné une bouche d\'égout.' };
export const sewerWords = (q) => (q.sew ? DRAIN : CAVE);
sewerWords.title = (T) => 'Égouts ' + placeOf(T.name); // « Égouts de Brumeval », « Égouts des Étançons »
