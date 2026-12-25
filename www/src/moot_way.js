// www/src/moot_way.js — Le chemin de la place (pur, 0 DOM/Three/aléa). Un seul parcours, depuis la place, dit à chacun par où venir et combien de
// temps il lui faut : portes, ruelles et remparts compris (npc_path.js ne voit qu'à 18 cases ; le roi, dont le château est hors les murs, butait
// contre le rempart). Même carte pour ceux que l'on mène à la geôle ou aux portes. Transitoire : bookMoot.tr(s).F.
import { bookMoot } from './moot.js';

export const WAY = Object.freeze({ r: 44, ahead: 6, per: 1.25, wait: 90, keep: 6 }); // rayon du parcours (cases), étape visible, minutes par case, pas de simulation avant de revoir l'étape, cartes gardées
const W = 2 * WAY.r + 1, DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// La carte des distances (en pas) autour de (x, y).
function flood(s, x, y) {
  const D = new Int16Array(W * W).fill(-1), S = new Uint8Array(W * W), Q = new Int32Array(W * W), c0 = WAY.r * W + WAY.r; let h = 0, t = 0;
  const bar = (k, a, b) => (S[k] || (S[k] = s.blocked && s.blocked(a, b) ? 2 : 1)) === 2; D[c0] = 0; Q[t++] = c0;
  while (h < t) {
    const k = Q[h++], c = k % W, l = (k / W) | 0, a = c - WAY.r + x, b = l - WAY.r + y;
    for (let d = 0; d < 8; d++) {
      const dx = DX[d], dy = DY[d]; if (c + dx < 0 || c + dx >= W || l + dy < 0 || l + dy >= W) continue; const n = k + dy * W + dx; if (D[n] >= 0 || bar(n, a + dx, b + dy)) continue;
      if (dx && dy && (bar(k + dx, a + dx, b) || bar(k + dy * W, a, b + dy))) continue; D[n] = D[k] + 1; Q[t++] = n;
    }
  }
  return { x, y, D };
}
function fieldTo(s, x, y) {
  const T = bookMoot.tr(s), F = T.F || (T.F = []), q = F.find((f) => f.x === x && f.y === y); if (q) return q;
  const f = flood(s, x, y); F.push(f); if (F.length > WAY.keep) F.shift(); return f;
}
const at = (f, x, y) => { const c = x - f.x + WAY.r, l = y - f.y + WAY.r; return c < 0 || c >= W || l < 0 || l >= W ? -1 : f.D[l * W + c]; };

// Combien de pas de (x, y) à (gx, gy), détours compris ; -1 : on ne sait pas (dans une maison, trop loin).
export const mootFar = (s, x, y, gx, gy) => at(fieldTo(s, gx, gy), x, y);
// La prochaine étape visible de i, en (x, y), vers la place q { x, y, cx, cy : centre du parcours } ; q garde l'étape en cours.
export function mootNext(s, n, q) {
  if (cheb(n.gridX, n.gridY, q.x, q.y) <= WAY.ahead) return [q.x, q.y];
  if (q.w && s.tick < q.wt && cheb(n.gridX, n.gridY, q.w[0], q.w[1]) > 1) return q.w;
  const f = fieldTo(s, q.cx ?? q.x, q.cy ?? q.y); let x = n.gridX, y = n.gridY, d = at(f, x, y); if (d < 0) return [q.x, q.y];
  for (let k = 0; k < WAY.ahead && d > 0; k++) { // on descend la pente ; à égalité, vers la place
    let bx = x, by = y, bd = d, bh = 1e9; for (let e = 0; e < 8; e++) { const a = x + DX[e], b = y + DY[e], v = at(f, a, b); if (v < 0 || v >= d) continue; if (DX[e] && DY[e] && (at(f, x + DX[e], y) < 0 || at(f, x, y + DY[e]) < 0)) continue; const h = Math.hypot(a - q.x, b - q.y); if (v < bd || h < bh) { bd = v; bh = h; bx = a; by = b; } }
    if (bx === x && by === y) break; x = bx; y = by; d = bd;
  }
  q.w = [x, y]; q.wt = s.tick + WAY.wait; return q.w;
}
