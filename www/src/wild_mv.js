// www/src/wild_mv.js — Les objets du dehors (pur, headless, 0 aléa). Ce que les curiosités de biome_feat.js posent loin des bourgs
// (tronc couché d'une clairière, barque d'étang, fût de colonne, statue brisée, caisses, tonneaux et chariots des ruines…) entre au
// catalogue de movables.js comme les objets des bourgs : une place (sa case d'origine), un poids (heft.js), et personne n'y tient
// (haul.keeperOf : à personne, nul ne vient le ranger). Ce qui est maçonné, planté, enraciné ou en tas reste hors catalogue.
// Identifiant stable WILD.base + curiosité * WILD.per + rang dans featProps ; catalogue fait à la demande, curiosité par curiosité.
// own : il ferme sa case d'origine (pierre levée, caisse : wild_solid.js) ; elle se libère quand il en part.
import { featAt, featsIn, featProps } from './biome_feat.js';
import { wildShut } from './wild_solid.js';
import { objInfo } from './heft.js';

export const WILD = Object.freeze({ base: 1 << 24, per: 64, maille: 36 });
const FEATS = new Map(), BYID = new Map(), NONE = Object.freeze([]), tmp = [];
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const code = (k) => { let h = 11; for (let i = 0; i < k.length; i++) h = (h * 37 + k.charCodeAt(i)) & 0xfff; return h; };
let seed0 = -1;

function entries(seed, f) { // objets déplaçables d'une curiosité, rangés par case d'origine
  if (seed !== seed0) { FEATS.clear(); BYID.clear(); seed0 = seed; }
  let C = FEATS.get(f.id); if (C) return C;
  const cells = new Map(); C = new Map();
  featProps(f, []).forEach((p, i) => { if (i >= WILD.per) return; const x = Math.round(p.x), y = Math.round(p.y), k = K(x, y); (cells.get(k) || cells.set(k, []).get(k)).push([p, i]); });
  for (const [k, l] of cells) {
    const x = Math.round(l[0][0].x), y = Math.round(l[0][0].y), out = [];
    for (const [p, i] of l) {
      if (objInfo(p.k).fixed) continue;
      const cells = wildShut.cells(f, i), o = Object.freeze({ id: WILD.base + f.id * WILD.per + i, k: p.k, hx: x, hy: y, t: -2, pi: i, kc: code(p.k), own: cells.includes(k), cells, fx: p.x, fy: p.y, rot: p.rot, sx: p.sx, sz: p.sx, n: l.length, fid: f.id });
      out.push(o); BYID.set(o.id, o);
    }
    if (out.length) C.set(k, out);
  }
  FEATS.set(f.id, C); return C;
}

// Objets du dehors dont (x, y) est la place (tableau vide s'il n'y en a pas).
export function wildAt(seed, x, y) {
  const f = featAt(seed >>> 0, x, y); if (!f) return NONE;
  return entries(seed >>> 0, f).get(K(x, y)) || NONE;
}
// L'objet du dehors d'identifiant id, ou null (identifiant hors plage, curiosité disparue, rang qui ne porte rien de mobile).
export function wildById(seed, id) {
  if (!(id >= WILD.base)) return null;
  seed >>>= 0; if (seed === seed0 && BYID.has(id)) return BYID.get(id);
  const fid = Math.floor((id - WILD.base) / WILD.per), gx = Math.floor(fid / 128) - 64, gy = (fid % 128) - 64, M = WILD.maille;
  const f = featsIn(seed, gx * M, gy * M, gx * M + M - 1, gy * M + M - 1, tmp).find((q) => q.id === fid); if (!f) return null;
  entries(seed, f); return BYID.get(id) || null;
}
// Tous les objets du dehors d'une curiosité (gfx_feat : poignées de rendu ; tests).
export function wildOf(seed, f) { const out = []; for (const l of entries(seed >>> 0, f).values()) out.push(...l); return out; }
// La case (x, y) reste-t-elle fermée quand les objets d'identifiant id tels que gone(id) sont partis ? (un pan de mur, un puits, un voisin)
export function wildLeft(seed, x, y, gone) { const f = featAt(seed >>> 0, x, y); return !!f && wildShut.left(f, x, y, (i) => gone(WILD.base + f.id * WILD.per + i)); }
