// www/src/foot_bumps.js — Les objets, bâtiments et murs dans le registre des bosses (pur : ni rendu, ni page, ni aléa).
// Objets ronds (puits, tonneaux, braseros, colonnes, souches, rochers, minerais, moulins) : cylindre/ellipse dur ('cyl').
// Objets rectangulaires (bancs, lits, tables, chaises, coffres, panneaux, autels, étals, charrettes) : boîtes exactes ('box').
// Bâtiments (BLDG) et murs/clôtures/tours : parois au gabarit mesuré, avec ouverture de porte libre pour les maisons visitables.
import { footOf, footRects } from './foot.js';
import { bumpAdd } from './bumps.js';
import { BLDG } from './room_fit.js';
import { roomAt } from './interiors.js';

const ROUND = /^(prop_well|prop_barrel|prop_brazier|prop_lantern|brazier_ruin|campfire_|int_candelabra|pillar_broken|stump_|rock_large|rubble_pile|ore_|mill|haystack|dead_tree_swamp)/;
const WALL_BOX = { wall_stone: [-1.03, 1.05, -0.34, 0.38, 3.0], wall_wood: [-1.02, 1.02, -0.15, 0.21, 3.0], fence_wood: [-1.04, 1.04, -0.07, 0.13, 1.1], ruin_wall_01: [-1.01, 1.15, -0.28, 0.64, 2.3], palisade_burnt: [-1.08, 1.44, -0.45, 0.45, 3.1], castle_wall_z5: [-1.01, 1.03, -0.5, 0.66, 3.4] };
const WT = 0.28, DW = 0.72; // épaisseur d'un mur de maison, demi-largeur libre de l'ouverture de porte (m)

function addOne(B, wx, wz, c, s, rot, mx, mz, ax, az, h, sh, id, tw) {
  const e = bumpAdd(B, 'g', wx + mx * c + mz * s, wz - mx * s + mz * c, rot, ax, az, h, sh, id);
  if (e) { e.tw = tw; return 1; }
  return 0;
}

// Inscrit dans B (registre g) les formes dures de k posé au point monde (wx, wz), tourné de rot (rotation.y), étiré sx, sz ;
// id : l'objet déplaçable (movables.js) ou -1 ; tw : son bourg (bumpReset.town). Retourne le nombre de formes inscrites.
export function footBumps(B, k, wx, wz, rot = 0, sx = 1, sz = sx, id = -1, tw = -1) {
  if (!B) return 0;
  const c = Math.cos(rot), s = Math.sin(rot);
  if (k === 'watchtower_z2') return addOne(B, wx, wz, c, s, rot, -0.3 * sx, 0.2 * sz, 1.4 * sz, 1.45 * sx, 7.9, 'cyl', id, tw);
  const wb = WALL_BOX[k];
  if (wb) return addOne(B, wx, wz, c, s, rot, (wb[0] + wb[1]) / 2 * sx, (wb[2] + wb[3]) / 2 * sz, (wb[3] - wb[2]) / 2 * sz, (wb[1] - wb[0]) / 2 * sx, wb[4], 'box', id, tw);
  const bd = BLDG[k];
  if (bd) { // 4 murs extérieurs du bâtiment à son gabarit exact, façade +Z percée à la porte
    const x0 = bd[0] * sx, x1 = bd[1] * sx, z0 = bd[2] * sz, z1 = bd[3] * sz, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2, t = WT / 2;
    const r = roomAt(Math.round(wx / 2), Math.round(wz / 2)), dc = r && r.in ? (r.col | 0) * 2 : 0;
    let n = addOne(B, wx, wz, c, s, rot, xm, z0 + t, t, hw, 3.2, 'box', id, tw); // fond
    n += addOne(B, wx, wz, c, s, rot, x0 + t, zm, hd, t, 3.2, 'box', id, tw); // gauche
    n += addOne(B, wx, wz, c, s, rot, x1 - t, zm, hd, t, 3.2, 'box', id, tw); // droite
    const dl = dc - DW, dr = dc + DW; // façade +Z de part et d'autre de la porte
    if (dl > x0 + 0.1) n += addOne(B, wx, wz, c, s, rot, (x0 + dl) / 2, z1 - t, t, (dl - x0) / 2, 3.2, 'box', id, tw);
    if (dr < x1 - 0.1) n += addOne(B, wx, wz, c, s, rot, (dr + x1) / 2, z1 - t, t, (x1 - dr) / 2, 3.2, 'box', id, tw);
    return n;
  }
  const f = footOf(k); if (!f) return 0;
  if (ROUND.test(k)) return addOne(B, wx, wz, c, s, rot, (f.x0 + f.x1) / 2 * sx, (f.z0 + f.z1) / 2 * sz, (f.z1 - f.z0) / 2 * sz, (f.x1 - f.x0) / 2 * sx, f.top, 'cyl', id, tw);
  const R = footRects(k); let n = 0;
  for (let i = 0; i < R.length; i += 4) {
    const mx = (R[i] + R[i + 1]) / 2 * sx, mz = (R[i + 2] + R[i + 3]) / 2 * sz;
    n += addOne(B, wx, wz, c, s, rot, mx, mz, (R[i + 3] - R[i + 2]) / 2 * sz, (R[i + 1] - R[i]) / 2 * sx, f.top, 'box', id, tw);
  }
  return n;
}
