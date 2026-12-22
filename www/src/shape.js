// www/src/shape.js — Ce que la forme d'un modèle permet (pur : ni rendu, ni page) : où l'on pose la main, jusqu'où l'on monte, d'où l'on
// aborde. Tout vient de shape_data.js, mesuré sur les triangles des .glb par tools/foot.mjs : la hauteur grimpée, la difficulté et le
// point d'abord d'un arbre, d'un mur, d'un puits ou d'une armoire sont ceux qu'on voit. Aucune table écrite à la main.
//   shapeOf(k)                  { mat, gaps: [+X, -X, +Z, -Z], perch, socks, rims (parapet par côté, ou null), roof, r (demi-largeur, m), top } ou null
//   shapeOf.gap(k, rot, dx, dy, sy)   plus grand écart entre deux prises (m) du côté d'où l'on vient (dx, dy : vers la chose, cases)
//   shapeOf.eave(f, lx, lz)     bâtiment : où l'on se tient [x, y, z] sur la case du toit la plus proche de (lx, lz) (m, repère du modèle), ou null
//   shapeOf.grade(gap)          0 échelle, 1 facile, 2 normal, 3 dur, 4 expert, 5 lisse (personne)
//   shapeOf.sock(k, nom, x, y, rot, sx, sy, sz, out)   point d'abord en m du monde { x, y, z, yaw } ou null (x, y en cases)
import { SHAPE_DATA, ROOF_DATA } from './shape_data.js';
import { FOOT_DATA } from './foot_data.js';

// Écart entre deux prises : on l'enjambe sans y penser, on s'étire, on se lance, on y laisse ses doigts ; au-delà, rien où se tenir.
export const REACH = Object.freeze({ step: 0.45, easy: 0.7, normal: 1.0, hard: 1.5, expert: 2.0 });
const DEC = new Map(), D2R = Math.PI / 180;

export function shapeOf(k) {
  if (DEC.has(k)) return DEC.get(k);
  const d = SHAPE_DATA[k], b = FOOT_DATA[k], f = d ? Object.freeze({ r: b ? Math.min(b[1] - b[0], b[3] - b[2]) / 2 : 0.3, mat: d[0], gaps: d[1], perch: d[2], socks: d[3], rims: d[4] || null, roof: ROOF_DATA[k] || null, top: (FOOT_DATA[k] && FOOT_DATA[k][4]) || d[2] }) : null;
  DEC.set(k, f); return f;
}
// Côté du modèle (0 +X, 1 -X, 2 +Z, 3 -Z) qu'on a devant soi en allant de (dx, dy) vers lui, tourné de rot comme rotation.y.
shapeOf.side = (rot, dx, dy) => { const c = Math.cos(rot), s = Math.sin(rot), lx = -dx * c + dy * s, lz = -dx * s - dy * c; return Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 0 : 1) : lz > 0 ? 2 : 3; };
shapeOf.gap = (k, rot, dx, dy, sy = 1) => { const f = shapeOf(k); return f ? f.gaps[shapeOf.side(rot, dx, dy)] * sy : 9; };
shapeOf.grade = (gap) => (gap <= REACH.step ? 0 : gap <= REACH.easy ? 1 : gap <= REACH.normal ? 2 : gap <= REACH.hard ? 3 : gap <= REACH.expert ? 4 : 5);
const near1 = (v) => Math.max(-1, Math.min(1, Math.round(v / 2))), E3 = [0, 0, 0];
shapeOf.eave = (f, lx, lz) => { const i = near1(lx) + 1 + (near1(lz) + 1) * 3; if (!f.roof || i === 4) return null; const j = (i > 4 ? i - 1 : i) * 3; E3[0] = f.roof[j]; E3[1] = f.roof[j + 1]; E3[2] = f.roof[j + 2]; return E3[1] > 0 ? E3 : null; };
// Hauteur où l'on arrive en haut (0 : rien où se tenir).
shapeOf.perch = (k, sy = 1) => { const f = shapeOf(k); return f ? f.perch * sy : 0; };
shapeOf.sock = (k, name, x, y, rot = 0, sx = 1, sy = 1, sz = sx, out = {}) => {
  const f = shapeOf(k), p = f && f.socks[name]; if (!p) return null;
  const c = Math.cos(rot), s = Math.sin(rot), lx = p[0] * sx, lz = p[2] * sz;
  out.x = x * 2 + lx * c + lz * s; out.z = y * 2 - lx * s + lz * c; out.y = p[1] * sy; out.yaw = rot + p[3] * D2R; return out;
};
