// www/src/mind_go.js — Aller quelque part, au niveau de détail qui convient (pur, 0 DOM/Three/aléa). Près du héros (la bulle de la
// routine, 24 cases), l'habitant marche case par case avec la routine (npc_routine, npc_path : chemins, foule, portes) : on ne lui donne
// qu'une étape visible à moins de 12 cases. Au loin, personne ne le voit : il avance à la vitesse d'un marcheur (0,8 case par
// minute de jeu) en ligne droite, contourne ce qui est solide, et franchit au besoin un gué ou un pont (saut de 6 cases au plus).
// Sa position est vraie à chaque minute : le héros croise sur la route celui qui y est vraiment. Lecture clairsemée de la grille
// (grid.getCell.sparse) : une case lointaine ne coûte pas un chunk entier.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js'; import { roomAt } from './interiors.js'; import { realX, levelOf } from './fold.js';
import { getCell } from './grid.js';
import { solidAt, occupantAt } from './collide.js'; import { downOf } from './balance.js';

const N = {}, P = {}, D8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], WAY = new Float64Array(8);
export const GO = Object.freeze({ spd: 0.8, hop: 10, stuck: 45, lost: 90, bubble: MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, way: 12 });
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// Lecture clairsemée le temps de fn (sans couper celle du peuplement si elle est déjà ouverte).
export function sparse(s, fn) {
  const g = s.grid, was = !!(g && g.sparse); if (g && !was) getCell.sparse(g, true);
  try { return fn(); } finally { if (g && !was) getCell.sparse(g, false); }
}

// L'être est-il dans la bulle du héros (simulation fine, rendu) ?
export function inBubble(s, n) {
  if (s.playerIdx < 0) return false;
  const p = getNpc(s, s.playerIdx, P); return cheb(realX(n.gridX), n.gridY, p.gridX, p.gridY) <= GO.bubble;
}

// Case libre (décor) la plus proche de (x, y), à r cases au plus ; null si aucune.
export function freeNear(s, x, y, r = 3, ox = x, oy = y) {
  if (!solidAt(s, x, y)) return [x, y];
  let best = null, bd = 1e9;
  for (let k = 1; k <= r && !best; k++) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== k || solidAt(s, x + dx, y + dy)) continue;
    const d = Math.hypot(x + dx - ox, y + dy - oy); if (d < bd) { bd = d; best = [x + dx, y + dy]; }
  }
  return best;
}
// La même, mais où personne d'autre que i ne se tient ; null s'il n'y en a pas.
freeNear.open = (s, x, y, r, ox, oy, i) => {
  let best = null, bd = 1e9;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = Math.hypot(x + dx - ox, y + dy - oy) + Math.max(Math.abs(dx), Math.abs(dy)) * 2; if (d < bd && !solidAt(s, x + dx, y + dy) && occupantAt(s, x + dx, y + dy, i) < 0) { bd = d; best = [x + dx, y + dy]; } }
  return best;
};

// Étape visible vers (tx, ty) pour la routine : la cible si elle est à moins de 12 cases, sinon une case libre sur la ligne.
export function waypoint(s, n, tx, ty) {
  const gx = realX(n.gridX), d = cheb(gx, n.gridY, tx, ty); // d'un étage : comme du rez-de-chaussée
  if (d <= GO.way) return freeNear(s, tx, ty, 2, gx, n.gridY) || [tx, ty];
  const k = GO.way / d, x = Math.round(gx + (tx - gx) * k), y = Math.round(n.gridY + (ty - n.gridY) * k);
  return freeNear(s, x, y, 4, gx, n.gridY) || [x, y];
}

// Une minute de marche hors de la bulle. m garde la fraction de pas (m.f), la case quittée (m.px, m.py) et l'enlisement (m.stk).
// -> 1 arrivé à r cases, 0 en route, -1 coincé depuis trop longtemps. farStep.rise(s, i, n) : remonter au jour (posé par drain_crew.js).
export function farStep(s, i, m, tx, ty, r = 1) {
  if (downOf(s, i)) return 0; // tombé : le temps de se relever
  let n = getNpc(s, i, N); if (levelOf(n.gridX) !== null) { const q = roomAt(n.gridX, n.gridY), c = (q && q.out) || [realX(n.gridX), n.gridY], rt = s.rt && s.rt[i]; setNpc(s, i, { gridX: c[0], gridY: c[1] }); if (rt) { rt.in = 0; rt.rw = null; } n = getNpc(s, i, N); } // il descend et sort, personne ne le voit
  if (n.gridX < -1024 && tx >= -1024 && farStep.rise) { farStep.rise(s, i, n); n = getNpc(s, i, N); } // du fond d'une mine ou d'un égout : par la bouche, jamais tout droit dans la roche
  if (cheb(n.gridX, n.gridY, tx, ty) <= r) { m.stk = 0; return 1; }
  m.f = (m.f || 0) + GO.spd;
  return sparse(s, () => {
    let x = n.gridX, y = n.gridY;
    while (m.f >= 1) {
      m.f -= 1;
      let bx = 0, by = 0, bd = 1e9; const here = Math.hypot(tx - x, ty - y);
      for (let k = 0; k < 8; k++) WAY[k] = x + D8[k][0] === m.px && y + D8[k][1] === m.py ? 1e9 : Math.hypot(tx - (x + D8[k][0]), ty - (y + D8[k][1]));
      for (;;) { // de la case qui rapproche le plus à celle qui éloigne : la première libre est la bonne, les autres ne se lisent pas
        let b = 0; for (let k = 1; k < 8; k++) if (WAY[k] < WAY[b]) b = k; if (!(WAY[b] < here + 0.5)) break;
        const [dx, dy] = D8[b], nx = x + dx, ny = y + dy; if (!solidAt(s, nx, ny) && !(dx && dy && (solidAt(s, x + dx, y) || solidAt(s, x, y + dy)))) { bd = WAY[b]; bx = dx; by = dy; break; } // pas de coin coupé
        WAY[b] = 1e9;
      }
      if ((bx || by) && bd < here + 0.5) { m.px = x; m.py = y; x += bx; y += by; m.stk = Math.max(0, (m.stk | 0) - 1); }
      else if (++m.stk > 4) { // buté : gué, pont ou trouée plus loin sur la ligne
        const L = Math.max(1, here); let hop = null;
        for (let k = 2; k <= GO.hop && !hop; k++) { const hx = Math.round(x + (tx - x) * k / L), hy = Math.round(y + (ty - y) * k / L); if (!solidAt(s, hx, hy)) hop = [hx, hy]; }
        if (hop) { m.px = x; m.py = y; x = hop[0]; y = hop[1]; m.stk = 0; }
        else if (m.stk > GO.stuck) { setNpc(s, i, { gridX: x, gridY: y }); return -1; }
      }
      if (cheb(x, y, tx, ty) <= r) break;
    }
    setNpc(s, i, { gridX: x, gridY: y });
    const d = cheb(x, y, tx, ty); if (d <= r) return 1;
    if (!(d >= (m.bd ?? 1e9))) { m.bd = d; m.bt = 0; } else if (++m.bt > GO.lost) return -1; // il tourne en rond (lac, falaise) : il renonce
    return 0;
  });
}

// Minutes de marche pour d cases (estimation pour les plans et les dialogues).
export const walkMin = (d) => Math.ceil(d / GO.spd);
