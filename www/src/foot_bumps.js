// www/src/foot_bumps.js — Les objets, bâtiments et murs dans le registre des bosses (pur : ni rendu, ni page, ni aléa).
// Une seule règle : ce qui arrête le corps est la forme du modèle, telle que tools/foot.mjs l'a mesurée (foot_data.js). Aucune boîte
// écrite à la main. Objets ronds (puits, tonneaux, braseros, colonnes, souches, rochers, troncs) : cylindre ou ellipse dur ('cyl') ;
// tout le reste (bancs, étals, piles d'une arche, murs, remparts, tours, montants d'un ponton) : ses pleins en rectangles ('box').
// Bâtiment visitable : ses quatre murs, percés à la porte. Tablier bas (ponton) : on marche dessus ('deck').
import { footOf, footRects } from './foot.js';
import { bumpAdd } from './bumps.js';
import { BLDG, FIT } from './room_fit.js';
import { roomAt } from './interiors.js';

const ROUND = /^(prop_well|prop_barrel$|prop_brazier|prop_lantern|brazier_ruin|int_candelabra|pillar_broken|stump_|rock_large|rubble_pile|ore_|haystack|tree_|dead_tree_swamp|prop_firepit|prop_stump)/;
const WT = 0.28, OUT = 0.12; // épaisseur d'un mur de maison ; ce que soubassement, poteaux et appuis débordent du mur (m)

function addOne(B, wx, wz, c, s, rot, mx, mz, ax, az, h, sh, id, tw) {
  const e = bumpAdd(B, 'g', wx + mx * c + mz * s, wz - mx * s + mz * c, rot, ax, az, h, sh, id);
  if (e) { e.tw = tw; return 1; }
  return 0;
}

// Inscrit dans B (registre g) les formes dures de k posé au point monde (wx, wz), tourné de rot (rotation.y), étiré sx, sz ;
// id : l'objet déplaçable (movables.js) ou -1 ; tw : son bourg (bumpReset.town). Retourne le nombre de formes inscrites.
export function footBumps(B, k, wx, wz, rot = 0, sx = 1, sz = sx, id = -1, tw = -1) {
  if (!B || (tw >= 0 && k === 'prop_portcullis')) return 0; // herse d'un portail de bourg : levée ou baissée, c'est la porte de la simulation qui arrête (doors.js) ; inscrite, elle retenait le corps sous une voûte ouverte
  const c = Math.cos(rot), s = Math.sin(rot);
  const bd = BLDG[k];
  if (bd) { // 4 murs extérieurs du bâtiment à son gabarit exact, façade +Z percée à la porte
    const x0 = bd[0] * sx - OUT, x1 = bd[1] * sx + OUT, z0 = bd[2] * sz - OUT, z1 = bd[3] * sz + OUT, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2, t = WT / 2;
    const r = roomAt(Math.round(wx / 2), Math.round(wz / 2)), dc = r && r.in ? (r.col | 0) * 2 : 0, DW = r && r.in && !r.lv ? FIT.door * sx + 0.22 : 0; // porte du modèle, embrasure comprise ; bâtiment qui ne se visite pas : plein
    if (!DW) return addOne(B, wx, wz, c, s, rot, xm, zm, hd, hw, 3.2, 'box', id, tw);
    let n = addOne(B, wx, wz, c, s, rot, xm, z0 + t, t, hw, 3.2, 'box', id, tw); // fond
    n += addOne(B, wx, wz, c, s, rot, x0 + t, zm, hd, t, 3.2, 'box', id, tw); // gauche
    n += addOne(B, wx, wz, c, s, rot, x1 - t, zm, hd, t, 3.2, 'box', id, tw); // droite
    const dl = dc - DW, dr = dc + DW; // façade +Z de part et d'autre de la porte
    if (dl > x0 + 0.1) n += addOne(B, wx, wz, c, s, rot, (x0 + dl) / 2, z1 - t, t, (dl - x0) / 2, 3.2, 'box', id, tw);
    if (dr < x1 - 0.1) n += addOne(B, wx, wz, c, s, rot, (dr + x1) / 2, z1 - t, t, (x1 - dr) / 2, 3.2, 'box', id, tw);
    return n;
  }
  const f = footOf.any(k); if (!f) return 0;
  const soft = tw === footBumps.WILD ? footOf.soft(k) : null;
  if (soft) { // au dehors : tronc, barque, gravats, rocher se foulent (dôme, rondin, plateau), l'axe long le long du cap
    const ex = (f.x1 - f.x0) / 2 * sx, ez = (f.z1 - f.z0) / 2 * sz, along = ex >= ez;
    return addOne(B, wx, wz, c, s, along ? rot + Math.PI / 2 : rot, (f.x0 + f.x1) / 2 * sx, (f.z0 + f.z1) / 2 * sz, along ? ex : ez, along ? ez : ex, f.top * sx - 0.04, soft, id, tw);
  }
  let n = 0;
  if (f.deck) { const [h, a, b, d, e] = f.deck, el = bumpAdd(B, 'g', wx + (a + b) / 2 * sx * c + (d + e) / 2 * sz * s, wz - (a + b) / 2 * sx * s + (d + e) / 2 * sz * c, rot, (e - d) / 2 * sz, (b - a) / 2 * sx, h, 'deck', id); if (el) { el.tw = tw; n++; } }
  if (ROUND.test(k)) return n + addOne(B, wx, wz, c, s, rot, (f.x0 + f.x1) / 2 * sx, (f.z0 + f.z1) / 2 * sz, (f.z1 - f.z0) / 2 * sz, (f.x1 - f.x0) / 2 * sx, f.top, 'cyl', id, tw);
  const R = footRects.any(k);
  for (let i = 0; i < R.length; i += 4) {
    const mx = (R[i] + R[i + 1]) / 2 * sx, mz = (R[i + 2] + R[i + 3]) / 2 * sz;
    n += addOne(B, wx, wz, c, s, rot, mx, mz, (R[i + 3] - R[i + 2]) / 2 * sz, (R[i + 1] - R[i]) / 2 * sx, f.top, 'box', id, tw);
  }
  return n;
}
footBumps.WILD = -3; // tw d'une curiosité du dehors (gfx_feat.js)
