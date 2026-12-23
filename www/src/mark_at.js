// www/src/mark_at.js — Où est vraiment ce que vise le bouton du contexte (pur, 0 DOM/Three/aléa). Une caisse, un étal, un arbre, un lit ne
// sont pas dessinés au centre de leur case : le modèle est décalé, tourné, étiré. Le marqueur au sol (gfx_mark.js), l'étiquette et le
// regard du héros se posent sur l'emprise du modèle (thing_at.js, foot.js), plus sur le centre de la case.
//   markAt(s, it, from)   { x, z, hx, hz, rot, top } en mètres du monde (demi-tailles, cap, hauteur), ou null : rien de dessiné là que l'on
//                         sache mesurer (l'appelant garde le centre de la case). from { x, y } : la case du héros (dedans, on vise le meuble)
//   markAt.box(k, x, z, rot, sx, sy, sz)   l'emprise d'un modèle posé là   markAt.round, markAt.lying : un rond, un corps couché
//   markAt.body(kind, k, x, z, yaw)   l'emprise d'une bête (body_data.js), k = son échelle ; sans fiche : un rond d'homme
//   markAt.path(M, off, n)   le contour, à off mètres du modèle : [x, z, …] autour du centre, coins arrondis
import { thingAt } from './thing_at.js'; import { objById } from './movables.js';
import { footOf } from './foot.js';
import { treeHash } from './tree_pose.js';
import { BODY_DATA } from './body_data.js';
import { MATH_CAPS } from './data_world.js';

const CM = MATH_CAPS.CELL_M;
export const MARK = Object.freeze({ man: 0.5, cell: 0.52, min: 0.3, max: 3.2, bush: 0.6, corner: 0.24, tag: 0.35, low: 0.9, high: 2.4 }); // rond d'un homme, d'une case ; demi-taille au moins, au plus (m) ; coin arrondi, sans rogner l'angle du modèle ; étiquette : au-dessus du modèle, entre low et high
const NOT = /^(door|pickup|search|climb|ward|mine|way|site|halt|fray|job|nap)$/, HOUSE = /^(roof|wall|tower|built)$/; // une porte, un tas, un pan de mur : la case, pas l'emprise du bâtiment

export function markAt(s, it, from) {
  if (!it || it.idx !== undefined || !Number.isFinite(it.x) || NOT.test(it.kind) || it.door || it.sub === 'door') return null;
  const o = it.id >= 0 && (it.kind === 'use' || it.kind === 'heft') ? objById(s, it.id) : null, c = o && o.cat; // caisse contre un mur, enclume sous un rempart : la case est à un autre, le marqueur entoure bien celle qu'on vise
  if (c && Math.max(Math.abs(o.x - it.x), Math.abs(o.y - it.y)) <= 1) { const M = markAt.box(c.k, (o.x + c.fx - c.hx) * CM, (o.y + c.fy - c.hy) * CM, c.rot, c.sx, c.sz ? c.sx : 1, footOf.sz(c.k, c.sx)); if (M) return M; }
  const T = thingAt(s, it.x, it.y, from && from.x, from && from.y), f = T && !HOUSE.test(T.sort) ? footOf.any(T.k) : null;
  if (f) { const M = markAt.box(T.k, T.x * CM, T.y * CM, T.rot, T.sx || 1, T.sy || 1, T.sz || 1); if (/^(tree|dead|rock)$/.test(T.sort)) M.round = 1; if (Math.hypot(M.x - it.x * CM, M.z - it.y * CM) < MARK.max * 1.5) return M; }
  if (it.kind === 'env' && (it.sub === 'bush' || it.sub === 'rock') && it.x > -1024) { // buisson, pierre affleurante : le même décalage que gfx_flora
    return { x: it.x * CM + (treeHash(it.x, it.y, 12) - 0.5) * 1.1, z: it.y * CM + (treeHash(it.x, it.y, 13) - 0.5) * 1.1, hx: MARK.bush, hz: MARK.bush, rot: 0, top: 0.9, round: 1 };
  }
  return null;
}
// L'emprise du modèle k posé en (x, z) mètres, cap rot, étiré ; null : modèle sans mesure.
markAt.box = (k, x, z, rot, sx = 1, sy = 1, sz = 1) => {
  const f = footOf.any(k); if (!f) return null;
  const cx = (f.x0 + f.x1) / 2 * sx, cz = (f.z0 + f.z1) / 2 * sz, c = Math.cos(rot), n = Math.sin(rot), lim = (v) => Math.max(MARK.min, Math.min(MARK.max, v));
  return { x: x + cx * c + cz * n, z: z - cx * n + cz * c, hx: lim((f.x1 - f.x0) / 2 * sx), hz: lim((f.z1 - f.z0) / 2 * sz), rot, top: f.top * sy, round: f.fill <= 0.9 && Math.abs(f.x1 - f.x0 - f.z1 + f.z0) < 0.25 * (f.x1 - f.x0) ? 1 : 0 }; // round : un tonneau, un puits, un tronc
};
markAt.round = (x, z, r = MARK.cell) => ({ x, z, hx: r, hz: r, rot: 0, top: 0, round: 1 });
// Un corps couché (endormi, mort) : de ses pieds (x, z) à sa tête (hx, hz).
markAt.lying = (x, z, hx, hz) => ({ x: (x + hx) / 2, z: (z + hz) / 2, hx: 0.34, hz: Math.max(0.5, Math.hypot(hx - x, hz - z) / 2 + 0.1), rot: Math.atan2(hx - x, hz - z), top: 0, round: 1 });
markAt.body = (kind, k, x, z, yaw) => {
  const B = BODY_DATA[kind]; if (!B || !(B.zf > 0) || /^human/.test(kind)) return markAt.round(x, z, MARK.man * k);
  const d = (B.zf - B.zb) / 2 * k; return { x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, hx: Math.max(MARK.min, B.r * k), hz: Math.max(MARK.min, (B.zf + B.zb) / 2 * k), rot: yaw, top: 0, round: 1 };
};
// Hauteur de l'étiquette au-dessus du sol : juste au-dessus du modèle, jamais dans l'herbe ni à la cime d'un arbre.
markAt.tag = (M) => Math.max(MARK.low, Math.min(MARK.high, M.top + MARK.tag));
markAt.path = (M, off, n = 6, out = []) => {
  const a = M.hx + off, b = M.hz + off, r = M.round ? Math.min(a, b) : Math.min(a, b, MARK.corner + off), c = Math.cos(M.rot), s = Math.sin(M.rot); let k = 0;
  const put = (x, z) => { out[k++] = x * c + z * s; out[k++] = -x * s + z * c; };
  for (let q = 0; q < 4; q++) { // un quart de rond, puis le bord droit jusqu'au quart suivant (des points sur le bord : le contour épouse la pente)
    const X = (q === 0 || q === 3 ? 1 : -1) * (a - r), Z = (q < 2 ? 1 : -1) * (b - r), q1 = (q + 1) & 3, X1 = (q1 === 0 || q1 === 3 ? 1 : -1) * (a - r), Z1 = (q1 < 2 ? 1 : -1) * (b - r);
    for (let i = 0; i <= n; i++) { const t = (q + i / n) * Math.PI / 2; put(X + Math.cos(t) * r, Z + Math.sin(t) * r); }
    const e = (q + 1) * Math.PI / 2, ex = Math.cos(e) * r, ez = Math.sin(e) * r; for (let i = 1; i < 4; i++) put(X + ex + (X1 - X) * i / 4, Z + ez + (Z1 - Z) * i / 4);
  }
  out.length = k; return out;
};
