// www/src/mob_pack.js — Où se tient la bête qui menace ou chasse en meute (pur, ni rendu ni DOM ni aléa ; simulation).
//  - packCell : en combat, une meute de loups (au moins deux, même ext.grp) se répartit autour de sa cible : le premier harcèle de face,
//    les suivants prennent les flancs, puis le dos (combat_react.flankMods les récompense) ; combat_ai les y mène au lieu du plus court
//    chemin. Une seule attaque à la fois vient du tour par tour ; le suivant s'apprête pendant la récupération du précédent (mob_fx).
//  - circleStep : la bête qui se montre et tient sa place (threat.js, mode « stand ») tourne lentement autour de lui, à 4-6 m, au lieu
//    de rester plantée ; sens tiré de son indice, il s'inverse contre un obstacle.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { occupied } from './npc_path.js';
import { faceOf } from './combat_react.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, O = {};
export const PACK = Object.freeze({ lead: [0, 1, -1], side: [2, -2, 3, -3, 4], min: 2, max: 3, every: 1.1 }); // secteurs (huitièmes de tour depuis sa face) : le harceleur, les autres ; cercle en cases ; un pas toutes les 1,1 s
const DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]; // même ordre que combat_react
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const free = (s, x, y, i) => !(s.blocked && s.blocked(x, y)) && !occupied(s, x, y, i);

// Rang de idx dans sa meute en combat et nombre de loups debout : { r, n } dans out, ou null s'il chasse seul.
export function packRank(s, idx, out) {
  const cb = s.combat, e = s.ext[idx]; if (!cb || !e || e.grp === undefined) return null;
  const me = getNpc(s, idx, A); if (!(me.bitFlags & FL.BEAST) || (me.beastVar & 3) !== 0) return null; // les loups
  let r = -1, n = 0;
  for (let k = 0; k < cb.n; k++) {
    const j = cb.slots[k], g = j >= 0 && s.ext[j]; if (!g || g.grp !== e.grp) continue;
    const o = getNpc(s, j, O); if (!(o.bitFlags & FL.ALIVE) || o.bitFlags & FL.FLEE || (cb.out && cb.out.has(j))) continue;
    if (j === idx) r = n; n++;
  }
  if (n < 2 || r < 0) return null;
  out.r = r; out.n = n; return out;
}

// Case de son secteur autour de la cible t : le premier de la meute la prend de face, les autres le flanc ou le dos le plus proche d'eux
// (libre, ou la leur s'ils y sont déjà) ; out { x, y, r }, ou null (seul, ou tout est pris).
export function packCell(s, idx, t, out) {
  if (!packRank(s, idx, out)) return null;
  const q = getNpc(s, t, B), me = getNpc(s, idx, A), f = faceOf(s, t), lead = !out.r, L = lead ? PACK.lead : PACK.side; let bd = 1e9;
  for (let j = 0; j < L.length; j++) {
    const d = DIRS[(f + L[j]) & 7], x = q.gridX + d[0], y = q.gridY + d[1], own = x === me.gridX && y === me.gridY;
    if (!own && !free(s, x, y, idx)) continue;
    const c = own ? -1 : lead ? j : cheb(x, y, me.gridX, me.gridY) * 10 + j;
    if (c < bd) { bd = c; out.x = x; out.y = y; }
  }
  return bd < 1e9 ? out : null;
}

// Un pas de côté autour du héros p (cercle de 2-3 cases), toutes les PACK.every secondes ; t = son entrée de threat.js (t.cs, t.cw, t.d0).
export function circleStep(s, i, n, p, t, dt) {
  if (!(n.bitFlags & FL.BEAST) || n.bitFlags & FL.ASLEEP) return false;
  if ((t.cs = (t.cs === undefined ? PACK.every * 0.5 : t.cs) - dt) > 0) return false;
  t.cs = PACK.every; if (!t.cw) t.cw = (hash2D(i, 77, 5) >>> 0) & 1 ? 1 : -1;
  const x0 = n.gridX, y0 = n.gridY, dx = x0 - p.gridX, dy = y0 - p.gridY, d = cheb(x0, y0, p.gridX, p.gridY);
  const want = d < PACK.min ? PACK.min : d > PACK.max ? PACK.max : d, L = Math.hypot(dx, dy) || 1, tx = -dy / L * t.cw, ty = dx / L * t.cw;
  let bx = 0, by = 0, bs = 0.3;
  for (const [sx, sy] of D8) {
    const x = x0 + sx, y = y0 + sy, sc = (sx * tx + sy * ty) / Math.hypot(sx, sy) - Math.abs(cheb(x, y, p.gridX, p.gridY) - want) * 0.8;
    if (sc > bs && free(s, x, y, i)) { bs = sc; bx = x; by = y; }
  }
  if (bs <= 0.3) { t.cw = -t.cw; return false; } // acculé d'un côté : il repart de l'autre
  setNpc(s, i, { gridX: bx, gridY: by }); t.d0 = cheb(bx, by, p.gridX, p.gridY); // c'est lui qui bouge : l'épreuve de cran lit les pas du héros, pas les siens
  return true;
}
