// www/src/cart_link.js — Où passe vraiment une route là où son tracé a un trou (pur). Une route qui en rejoint une autre, ou une rue, n'a
// plus de cases à elle sur ce bout : le fil des attelages le comblait tout droit, à travers maisons, remparts et lacs, et la charrette
// attendait trente minutes devant chaque mur avant de le traverser. linkPath prend le chemin le moins coûteux : la chaussée d'abord,
// puis l'herbe ; un mur, un arbre ou l'eau seulement si rien d'autre n'y mène.
import { TC, townCell } from './settlement.js';
import { townSolid } from './town_solid.js';
import { createChunkCache, getCell } from './grid.js';

export const LINKC = Object.freeze({ road: 1, tight: 3, grass: 4, hard: 900, pad: 14, wide: 22, far: 14 }); // coût d'une case : chaussée, chaussée encombrée, herbe, mur ou eau ; marge autour du trou (cases) ; second essai : marge en plus, coût de l'herbe
let G = null; const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export function shutAt(x, y) { // mur, maison, arbre ou eau, dans le monde tel qu'il naît
  const c = townCell(x, y); if (c === TC.WALL || c === TC.LOT) return true;
  const v = getCell(G || (G = createChunkCache(townCell.seed, 24)), x, y); return !!((v >> 20) & 1) || (v & 15) === 4;
}
const cost = (x, y, grass) => (shutAt(x, y) ? LINKC.hard : townCell(x, y) >= TC.ROAD ? (townSolid(x, y) ? LINKC.tight : LINKC.road) : grass);
const onWay = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (townCell(x + i, y + j) >= TC.ROAD) return true; return false; }, astray = (P) => { let n = 0; for (let k = 0; k < P.length; k += 2) if (!onWay(P[k], P[k + 1])) n++; return n; }; // la chaussée ou son bord ; cases d'un bout qui n'y sont pas
// Tout droit, case à case.
function straight(x, y, gx, gy) { const o = []; while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); o.push(x, y); } return o; }

// Cases de (x0, y0), non comprise, à (gx, gy), comprise ; avoid : cases à laisser libres (baies d'un relais), clé y + 2048 + (x + 2048) * 4096.
export function linkPath(x0, y0, gx, gy, pad = LINKC.pad, avoid = null) {
  const S = straight(x0, y0, gx, gy), far = Math.max(Math.abs(gx - x0), Math.abs(gy - y0)); let ok = far < 3; for (let k = 0; k < S.length - 2 && ok; k += 2) ok = !shutAt(S[k], S[k + 1]);
  if (ok) return S;
  const P = seek(x0, y0, gx, gy, pad, avoid, LINKC.grass), off = astray(P); if (!off) return P;
  const Q = seek(x0, y0, gx, gy, pad + LINKC.wide, avoid, LINKC.far); return astray(Q) < off ? Q : P; // à travers champs : la chaussée fait peut-être un plus grand tour (une ville close en travers du chemin se passe par ses portes)
}
function seek(x0, y0, gx, gy, pad, avoid, grass) {
  const ax = Math.min(x0, gx) - pad, ay = Math.min(y0, gy) - pad, W = Math.abs(gx - x0) + 2 * pad + 1, H = Math.abs(gy - y0) + 2 * pad + 1, n = W * H;
  const C = new Int16Array(n), D = new Int32Array(n).fill(1e9), F = new Int32Array(n).fill(-1), at = (x, y) => (y - ay) * W + x - ax, goal = at(gx, gy), Q = [[at(x0, y0)]]; D[at(x0, y0)] = 0;
  const of = (i) => { if (!C[i]) { const x = ax + (i % W), y = ay + ((i / W) | 0); C[i] = avoid && avoid.has((x + 2048) * 4096 + y + 2048) ? LINKC.hard : cost(x, y, grass); } return C[i]; };
  for (let d = 0; d < Q.length; d++) for (const i of Q[d] || []) { // une file par coût : le moins cher d'abord
    if (D[i] !== d) continue; if (i === goal) { d = 1e9; break; }
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of D8) {
      const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= W || v >= H) continue; const j = v * W + u;
      let c = of(j) * (dx && dy ? 14 : 10); if (dx && dy) c += LINKC.hard * [0, 1, 14][(of(y * W + u) >= LINKC.hard) + (of(v * W + x) >= LINKC.hard)]; // un coin de mur ne se coupe pas ; entre deux coins, c'est traverser le mur
      if (d + c < D[j]) { D[j] = d + c; F[j] = i; (Q[d + c] || (Q[d + c] = [])).push(j); }
    }
  }
  const out = []; for (let i = goal; F[i] >= 0; i = F[i]) out.unshift(ax + (i % W), ay + ((i / W) | 0)); return out;
}
