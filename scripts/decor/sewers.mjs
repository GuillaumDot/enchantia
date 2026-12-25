// scripts/decor/sewers.mjs — Les bouches d'égout des bourgs (sewer.js, gfx_sewer.js) : dos au mur d'une maison (Z = -0,8), un avaloir de pierre à arc
// bas, sa rigole, et une grille de fer au ras de la rue où l'on passe à pied. sewer_mouth : ouverte au passage, la grille tourne sur Pivot_Grate
// (gonds côté mur) ; sous elle, le puits et le haut de l'échelle s'enfoncent dans le noir. sewer_shut : la même, condamnée, l'arc muré, des pierres dessus.
// Rien ne creuse le sol du jeu : le puits est peint, ses parois et ses barreaux s'assombrissent vers le fond.
import { CELL, box, quad, slab, THREE } from './kit.mjs';

const H = Math.PI / 2, STONE = 0x948e82, PALE = 0xb3ac9e, WET = 0x4d524b, MOSS = 0x47522c, IRON = 0x7d8186, RUST = 0x8a6448, BLACK = 0x050607, WOOD = 0x54402c;
const S = 'stone_sewer', I = 'iron_grate', V = 'dark_shaft';
const tint = (c, k) => [16, 8, 0].reduce((v, s) => v | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0);
const Q = (m) => (x0, x1, y0, y1, z0, z1, mat, col, o = {}) => m.put(box(x1 - x0, y1 - y0, z1 - z0), mat, col, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], ...o });
const X = 0.44, Z0 = -0.32, Z1 = 0.46, BACK = -0.8, FRONT = -0.46, R = 0.3, Y = 0.05; // le puits, l'avaloir (du mur à sa face), le rayon de son arc, le dessus de la grille

function hood(m, shut) { // l'avaloir : deux piédroits, cinq claveaux, un bandeau ; au fond de l'arc, le noir et trois barreaux, ou des briques
  const q = Q(m), dr = { surf: CELL.dressed }, y0 = 0.14, r1 = R + 0.17;
  for (const s of [-1, 1]) for (const [a, b, w] of [[0, 0.2, 0.7], [0.2, 0.4, 0.66]]) q(s < 0 ? -w : R, s < 0 ? -R : w, a, b, BACK, FRONT + (a ? 0 : 0.03), S, tint(STONE, m.r(0.86, 1.12)), dr);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI + 0.012, b = ((i + 1) / 5) * Math.PI - 0.012, p = (t, r) => [Math.cos(t) * r, y0 + Math.sin(t) * r], g = i === 2 ? 0.045 : 0.02, k = slab([p(b, R), p(b, r1), p(a, r1), p(a, R)].map(([x, y]) => [x, -y]), FRONT + g - BACK); m.put(k, S, tint(i === 2 ? PALE : STONE, m.r(0.95, 1.18)), { rot: [H, 0, 0], at: [0, 0, BACK], ...dr }); }
  for (const s of [-1, 1]) q(s < 0 ? -0.64 : 0.3, s < 0 ? -0.3 : 0.64, 0.4, 0.62, BACK, FRONT - 0.015, S, tint(STONE, m.r(0.84, 1)), dr);
  q(-0.76, 0.76, 0.6, 0.69, BACK, FRONT + 0.06, S, tint(PALE, 1.05), dr); // bandeau
  m.put(quad([-R - 0.03, 0.02, 0], [R + 0.03, 0.02, 0], [R + 0.03, 0.46, 0], [-R - 0.03, 0.46, 0]), V, BLACK, { at: [0, 0, FRONT - (shut ? 0.16 : 0.13)], ao: 0, jit: 0 });
  if (shut) for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const w = 0.17, x = (i - 1.5) * w + (r & 1 ? 0.05 : -0.03), y = 0.03 + r * 0.105; if (Math.abs(x) < R - (r > 2 ? 0.14 : 0)) q(x - w / 2 + 0.006, x + w / 2 - 0.006, y, y + 0.097, FRONT - 0.14, FRONT - m.r(0.02, 0.05), S, tint(0x74604c, m.r(0.8, 1.15)), { surf: CELL.rubble }); }
  else for (const x of [-0.15, 0, 0.15]) q(x - 0.014, x + 0.014, 0.02, y0 + Math.sqrt(R * R - x * x) + 0.01, FRONT - 0.075, FRONT - 0.047, I, tint(IRON, 0.9), { ao: 0 });
  for (const [x, w, y, h] of [[-0.6, 0.1, 0.02, 0.2], [0.52, 0.14, 0.02, 0.13], [-0.36, 0.09, 0.62, 0.075], [0.2, 0.16, 0.655, 0.04]]) q(x, x + w, y, y + h, FRONT - 0.01, FRONT + (y > 0.5 ? 0.075 : 0.045), S, tint(MOSS, m.r(0.85, 1.15)), { surf: CELL.moss, ao: 0 });
}
function kerb(m) { // la margelle au ras de la rue : des dalles usées, la rigole mouillée qui vient de l'arc
  const q = Q(m), dr = { surf: CELL.dressed, ao: 0 }, W = 0.17;
  for (const s of [-1, 1]) { let z = Z0 - 0.12; for (const l of [0.34, 0.3, 0.26 + W]) { const e = Math.min(z + l, Z1 + W); q(s < 0 ? -X - W : X, s < 0 ? -X : X + W, 0, Y + m.r(0.004, 0.016), z + 0.005, e - 0.005, S, tint(PALE, m.r(0.8, 1.08)), dr); z = e; } }
  for (const [a, b] of [[-X, -0.14], [-0.14, 0.17], [0.17, X]]) q(a + 0.005, b - 0.005, 0, Y + m.r(0.004, 0.014), Z1, Z1 + W, S, tint(PALE, m.r(0.8, 1.08)), dr);
  q(-X, X, 0, Y - 0.008, FRONT - 0.12, Z0, S, WET, { ...dr, jit: 0.02 }); // le seuil mouillé, de l'arc à la grille
  for (const x of [-X + 0.05, X - 0.1]) q(x, x + 0.05, 0, Y + 0.004, FRONT + 0.03, Z0, S, tint(WET, 1.35), dr);
}
function shaft(m) { // le puits peint : quatre parois en biais qui se perdent dans le noir, l'échelle appuyée au bord du mur
  const y = 0.012, f = (a, b, c, d, mat, col, k0, k1, dir) => m.put(quad(a, b, c, d), mat, col, { ao: 0, jit: 0.02, shade: (x, _, z) => { const t = dir === 'x' ? Math.min(1, (X - Math.abs(x)) / 0.13) : dir === 'n' ? Math.min(1, (z - Z0) / 0.13) : Math.min(1, (Z1 - z) / 0.13); return k0 + (k1 - k0) * t; } });
  m.put(quad([-X, y - 0.004, Z1], [X, y - 0.004, Z1], [X, y - 0.004, Z0], [-X, y - 0.004, Z0]), V, BLACK, { ao: 0, jit: 0 });
  const o = [[-X, Z1], [X, Z1], [X, Z0], [-X, Z0]], n = o.map(([x, z]) => [x > 0 ? x - 0.13 : x + 0.13, z > 0 ? z - 0.13 : z + 0.13]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, P = (p) => [p[0], y, p[1]]; f(P(o[i]), P(o[j]), P(n[j]), P(n[i]), V, [0x2c2c28, 0x34342f, 0x3a3a34, 0x34342f][i], 0.85, 0.06, i === 0 ? 's' : i === 2 ? 'n' : 'x'); }
  for (const s of [-1, 1]) m.put(quad([s * 0.17 - 0.025, y + 0.003, 0.22], [s * 0.17 + 0.025, y + 0.003, 0.22], [s * 0.2 + 0.03, y + 0.003, Z0], [s * 0.2 - 0.03, y + 0.003, Z0]), V, WOOD, { ao: 0, jit: 0, shade: (x, _, z) => Math.max(0.03, 1 - (z - Z0) / 0.5) });
  for (let i = 0; i < 5; i++) { const z = Z0 + 0.05 + i * 0.1 - i * i * 0.004, k = Math.pow(1 - i / 5.4, 1.5); m.put(quad([-0.19, y + 0.005, z + 0.026], [0.19, y + 0.005, z + 0.026], [0.19, y + 0.005, z], [-0.19, y + 0.005, z]), V, tint(WOOD, 1.2 * k), { ao: 0, jit: 0.03 }); }
}
function grate(m) { // la grille : cadre, sept barreaux, deux traverses, un anneau pour la lever ; gonds côté mur
  const q = Q(m), o = { ao: 0, jit: 0.05 }, y0 = Y - 0.026, x = X - 0.012, a = Z0 + 0.012, b = Z1 - 0.012;
  for (const s of [-1, 1]) { q(s < 0 ? -x : x - 0.045, s < 0 ? -x + 0.045 : x, y0, Y, a, b, I, IRON, o); q(s * 0.27 - 0.045, s * 0.27 + 0.045, y0 - 0.004, Y + 0.008, Z0 - 0.05, a + 0.06, I, RUST, o); }
  q(-x, x, y0, Y, a, a + 0.045, I, IRON, o); q(-x, x, y0, Y, b - 0.045, b, I, tint(IRON, 1.1), o);
  for (let i = 1; i < 8; i++) { const u = -x + 0.02 + (i / 8) * (2 * x - 0.04); q(u - 0.0145, u + 0.0145, y0 + 0.002, Y - 0.002, a + 0.03, b - 0.03, I, tint(i % 3 ? IRON : RUST, m.r(0.85, 1.12)), o); }
  for (const z of [a + (b - a) * 0.36, a + (b - a) * 0.7]) q(-x + 0.03, x - 0.03, y0 - 0.004, Y - 0.008, z - 0.018, z + 0.018, I, tint(IRON, 0.85), o);
  for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4, c = [Math.cos(t + 0.39) * 0.062, Y + 0.008, b - 0.1 + Math.sin(t + 0.39) * 0.062]; m.put(box(0.052, 0.014, 0.016), I, tint(IRON, 1.35), { at: c, rot: [0, -t - 0.39 - H, 0], ao: 0 }); }
}
const base = (m, shut) => { m.mat(S, { rough: 0.92 }); m.mat(I, { metal: 0.35, rough: 0.62 }); m.mat(V, { rough: 1 }); hood(m, shut); kerb(m); shaft(m); m.sock('use', [0, 0, 0.95], 180); };

export const MODELS = {
  sewer_mouth: { spec: { fit: [1.56, 1.62], h: [0.66, 0.74], tris: 1150, nodes: ['Pivot_Grate'], socks: ['use'] }, build(m) { base(m, false); m.in('Pivot_Grate', () => grate(m), [0, Y, Z0]); } },
  sewer_shut: { spec: { fit: [1.56, 1.62], h: [0.66, 0.74], tris: 1500, socks: ['use'] }, build(m) {
    base(m, true); grate(m);
    for (const [x, z, r, y] of [[-0.22, 0.16, 0.19, 0.13], [0.17, 0.24, 0.21, 0.14], [0.02, -0.1, 0.2, 0.14], [0.3, -0.08, 0.14, 0.12], [-0.29, -0.14, 0.15, 0.12], [-0.02, 0.1, 0.17, 0.32], [0.2, 0.05, 0.12, 0.3]])
      m.put(new THREE.IcosahedronGeometry(r, 0), S, tint(STONE, m.r(0.85, 1.2)), { at: [x, y + 0.05, z], rot: [m.r(0, 3), m.r(0, 3), m.r(0, 3)], sc: [0.86, 0.75, 0.86], jit: 0.12, surf: CELL.rock });
  } }
};
