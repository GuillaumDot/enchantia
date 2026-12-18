// www/src/herd_run.js — La harde qui détale ensemble sans partir d'un bloc (pur, 0 DOM/Three/aléa ; lu par eco_hunt.js). La première
// bête qui voit la menace part aussitôt ; ses voisines du même groupe la suivent avec un retard de 0,15 à 0,6 s selon la distance (et
// leur indice), le temps de lever la tête (life_anim : elles sont en alerte jusque-là). En courant, chacune prend la case qui l'éloigne
// de la menace en gardant le cap moyen de ses trois plus proches voisines déjà lancées (alignement des oiseaux, simplifié) : la harde
// file dans le même sens au lieu de s'égailler. Côté chasseur : à moins de 12 cases, le loup qui approche avance au pas lent et se fige
// tant que sa proie relève la tête (beast_phase.watchUp, le même instant que le rendu).
import { getNpc, setNpc, hash2D } from './state.js';
import { watchUp } from './beast_phase.js';

export const HRUN = Object.freeze({ lag: [2, 6], mates: 3, align: 0.8, near: 12, slow: 14 }); // lag en pas de 100 ms ; slow : un pas toutes les 1,4 s
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], M = {}, Q = {}, BEST = [0, 0, 0, 0, 0, 0];

// Retard (pas de simulation) de la bête j qui voit fuir sa voisine i à d cases : plus loin, plus tard ; jamais deux au même pas.
export function fleeLag(s, i, j, d) {
  const L = HRUN.lag, h = (hash2D(i, j, s.seed | 0) >>> 0) % 100 / 100;
  return Math.round(L[0] + (L[1] - L[0]) * Math.min(1, (d + h * 2) / 7));
}

// Cap moyen (dx, dy) des 3 plus proches voisines du même groupe déjà en fuite et lancées : écrit dans out ; false s'il n'y en a pas.
function mates(s, eco, i, n, out) {
  const g = s.ext[i] && s.ext[i].grp; if (g === undefined) return false;
  let k = 0; BEST.fill(99);
  for (const key in eco) {
    const j = +key, o = eco[j]; if (j === i || o.st !== 'flee' || !(o.dx || o.dy) || !s.ext[j] || s.ext[j].grp !== g) continue;
    const q = getNpc(s, j, Q), d = Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY));
    for (let m = 0; m < HRUN.mates; m++) if (d < BEST[m * 2]) { for (let z = HRUN.mates - 1; z > m; z--) { BEST[z * 2] = BEST[z * 2 - 2]; BEST[z * 2 + 1] = BEST[z * 2 - 1]; } BEST[m * 2] = d; BEST[m * 2 + 1] = j; break; }
  }
  let ax = 0, ay = 0;
  for (let m = 0; m < HRUN.mates; m++) { if (BEST[m * 2] >= 99) break; const o = eco[BEST[m * 2 + 1]]; ax += o.dx; ay += o.dy; k++; }
  if (!k) return false; out.x = ax / k; out.y = ay / k; return true;
}

// Un pas de fuite de la bête i (eco[i] = o, menace en o.x, o.y) : la case libre qui l'éloigne, au plus près du cap de la harde.
// free(s, x, y, i) : la case est libre (eco_hunt). Note le pas pris (o.dx, o.dy) pour ses voisines. Retourne false si coincée.
export function fleeStep(s, eco, i, n, o, free) {
  const tx = n.gridX - o.x, ty = n.gridY - o.y, l = Math.hypot(tx, ty) || 1, d0 = Math.hypot(tx, ty);
  let wx = tx / l, wy = ty / l;
  if (mates(s, eco, i, n, M)) { wx += M.x * HRUN.align; wy += M.y * HRUN.align; }
  let bx = 0, by = 0, bs = -9;
  for (const [ax, ay] of D8) {
    const xx = n.gridX + ax, yy = n.gridY + ay, d = Math.hypot(xx - o.x, yy - o.y);
    if (d <= d0 + 0.2 || !free(s, xx, yy, i)) continue; // elle s'éloigne toujours de la menace
    const sc = (ax * wx + ay * wy) / Math.hypot(ax, ay) + (d - d0) * 0.05;
    if (sc > bs) { bs = sc; bx = ax; by = ay; }
  }
  if (!bx && !by) return false;
  o.dx = bx; o.dy = by; setNpc(s, i, { gridX: n.gridX + bx, gridY: n.gridY + by }); return true;
}

// Le chasseur en approche (eco st 'stalk', proie o.tg à d cases) : true s'il doit rester figé ce pas-ci (proie qui guette, à portée).
export function stalkHold(s, o, d) { return d <= HRUN.near && watchUp(o.tg, s.tick); }
// Période (pas de simulation) entre deux pas d'approche : lente près de la proie.
stalkHold.period = (d) => (d <= HRUN.near ? HRUN.slow : 8);
