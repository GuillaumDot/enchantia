// www/src/frame_geo.js — Le corps d'un bâtiment sous sa peau (pur, 0 DOM/Three/aléa) : piquets et cordeau, tranchée et déblais, pierres du pied, poteaux,
// sablières, fermes, pannes, épaisseur des murs, échafaudage, et les tas au pied du mur. Tout se voit monter : un poteau se dresse, une ferme se relève,
// une assise gagne pierre à pierre. Mêmes attributs que les bâtiments (position, normale, couleur, atlas du décor), repère local de frame.js, en mètres.
import { frameOf, nextPieces, PIECE } from './frame.js';

const WOOD = [0.06, 0.04, 0.026], FRESH = [0.16, 0.125, 0.078], STONE = [0.2, 0.18, 0.15], DAUB = [0.13, 0.1, 0.066], EARTH = [0.05, 0.034, 0.02], DARK = [0.018, 0.012, 0.008], HEMP = [0.2, 0.15, 0.085], COVER = { wood: [0.09, 0.055, 0.025], stone: [0.05, 0.053, 0.062] };
const AT = { wood: 2, plank: 1, stone: 8, daub: 7, none: 0 }; // case de l'atlas + 1 (gfx_decor_tex.js)
const h01 = (i, k) => { let h = Math.imul(i + 11, 73856093) ^ Math.imul(k + 7, 19349663); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

export function Clay() { return { p: [], n: [], c: [], s: [] }; } // tampon : sommets ajoutés pièce à pièce
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function quad(G, a, b, c, d, n, col, cell, u, v) { const P = [a, b, c, a, c, d], U = [0, u, u, 0, u, 0], V = [0, 0, v, 0, v, v]; for (let i = 0; i < 6; i++) { G.p.push(P[i][0], P[i][1], P[i][2]); G.n.push(n[0], n[1], n[2]); G.c.push(col[0], col[1], col[2], 1); G.s.push(cell, cell ? 32768 + U[i] * 512 : 0, cell ? 32768 + V[i] * 512 : 0, 0); } }
// Une pièce droite de A à B, de section w (en travers) x t (debout) : poutre, pierre, planche. k : nuance (0 à 1).
export function bar(G, A, B, w, t, col, cell = AT.wood, k = 0.5) {
  const d = sub(B, A), l = Math.hypot(d[0], d[1], d[2]); if (l < 0.01) return; const D = unit(d), S = unit(cross(D, Math.abs(D[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0])), T = cross(S, D), q = 0.8 + 0.4 * k, C = [col[0] * q, col[1] * q, col[2] * q];
  const at = (o, a, b) => [o[0] + S[0] * a * w / 2 + T[0] * b * t / 2, o[1] + S[1] * a * w / 2 + T[1] * b * t / 2, o[2] + S[2] * a * w / 2 + T[2] * b * t / 2], neg = (v) => [-v[0], -v[1], -v[2]];
  quad(G, at(A, -1, 1), at(A, 1, 1), at(B, 1, 1), at(B, -1, 1), T, C, cell, w, l); quad(G, at(A, 1, -1), at(A, -1, -1), at(B, -1, -1), at(B, 1, -1), neg(T), C, cell, w, l);
  quad(G, at(A, 1, 1), at(A, 1, -1), at(B, 1, -1), at(B, 1, 1), S, C, cell, t, l); quad(G, at(A, -1, -1), at(A, -1, 1), at(B, -1, 1), at(B, -1, -1), neg(S), C, cell, t, l);
  quad(G, at(A, -1, -1), at(A, 1, -1), at(A, 1, 1), at(A, -1, 1), neg(D), C, cell, w, t); quad(G, at(B, 1, -1), at(B, -1, -1), at(B, -1, 1), at(B, 1, 1), D, C, cell, w, t);
}
const block = (G, x, y, z, a, b, c, col, cell, k) => bar(G, [x - a / 2, y, z], [x + a / 2, y, z], c, b, col, cell, k); // pavé droit aligné : a en x, b en hauteur, c en z

// Point du mur (m) : tronçon s, avancée e le long (0 à 2), retrait r vers le dedans.
function onWall(F, s, e, r) { const a = frameOf.corner(F, s), b = frameOf.corner(F, s + 1), k = e / 2, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, n = side(F, s); return [n[0] ? n[0] * (F.hx - r) : x * F.hx / F.w * (1 - r / F.hx), n[1] ? n[1] * (F.hz - r) : z * F.hz / F.dp * (1 - r / F.hz)]; }
const side = (F, s) => (s < F.w ? [0, 1] : s < F.w + F.dp ? [1, 0] : s < 2 * F.w + F.dp ? [0, -1] : [-1, 0]);
function slab(G, F, s, e0, e1, y0, y1, th, r, col, cell, k) { if (y1 - y0 < 0.03) return; const a = onWall(F, s, e0, r + th / 2), b = onWall(F, s, e1, r + th / 2), y = (y0 + y1) / 2; bar(G, [a[0], y, a[1]], [b[0], y, b[1]], th, y1 - y0, col, cell, k); }
function mass(G, F, s, y0, y1, th, r, col, cell) { // l'épaisseur du mur, percée de la porte
  if (s !== F.door) return slab(G, F, s, 0, 2, y0, y1, th, r, col, cell, h01(s, 1)); const H = 2.2, m = Math.min(y1, H); slab(G, F, s, 0, 0.38, y0, m, th, r, col, cell, 0.5); slab(G, F, s, 1.62, 2, y0, m, th, r, col, cell, 0.5); slab(G, F, s, 0, 2, Math.max(y0, H), y1, th, r, col, cell, 0.4);
}

// Ce qui se voit d'un ouvrage. o : { fresh (maison neuve), g (tronçons creusés), prog (pièce -> part faite, 0 à 1), open (chantier ouvert), soot (pièce -> noirci) }.
export function carcass(F, a, o = {}) {
  const G = Clay(), { off, n } = F, on = (p, j) => a[off[p] + j] | 0, part = (p, j) => (o.prog && o.prog(off[p] + j)) || 0, tint = (p, j, c) => { const k = o.soot ? 1 - 0.8 * (o.soot(off[p] + j) || 0) : 1; return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k]; }, eave = F.eave, wood = !F.stone, W = o.fresh ? FRESH : WOOD;
  const bare = o.fresh && !a.some((v) => v);
  for (let s = 0; s < n; s++) {
    const b = on('base', s), w = on('wall', s), low = on('post', s), k = h01(s, 3), up = wood ? w : low;
    if (!b && o.fresh && s < (o.g | 0)) { const p0 = onWall(F, s, 0, 0.1), p1 = onWall(F, s, 2, 0.1), q0 = onWall(F, s, 0.1, -0.62), q1 = onWall(F, s, 1.9, -0.62); bar(G, [p0[0], 0.02, p0[1]], [p1[0], 0.02, p1[1]], 0.62, 0.06, DARK, AT.none, 0.5); bar(G, [q0[0], 0.06, q0[1]], [q1[0], 0.08 + 0.06 * k, q1[1]], 0.5, 0.3 + 0.12 * k, EARTH, AT.none, k); }
    const nb = b ? 4 : Math.floor(part('base', s) * 4); if (!up && nb) for (let j = 0; j < nb; j++) slab(G, F, s, j * 0.5 + 0.02, j * 0.5 + 0.48, -0.1, 0.27 + 0.07 * h01(s * 4 + j, 5), 0.5 + 0.1 * h01(s * 4 + j, 6), -0.06, tint('base', s, STONE), AT.stone, h01(s * 4 + j, 7));
    if (wood) { const f = w ? 1 : part('wall', s); if (f) mass(G, F, s, 0.1, 0.1 + (eave - 0.2) * f * (w === 1 ? 0.5 : 1), 0.12, w ? 0.05 : 0.02, tint('wall', s, DAUB), AT.daub); }
    else for (const [p, y0] of [['post', 0], ['wall', eave / 2]]) { const v = on(p, s), f = v ? 1 : part(p, s); if (f) mass(G, F, s, y0, y0 + (eave / 2) * f * (v === 1 ? 0.55 : 1), 0.42, 0.04, tint(p, s, STONE), AT.stone); }
  }
  if (wood) for (let v = 0; v < n; v++) { // poteaux : dressés du bout du pied
    const st = on('post', v), f = st ? 1 : part('post', v); if (!f || (on('wall', v) && on('wall', (v + n - 1) % n))) continue; const c = frameOf.corner(F, v), x = c[0] * (F.hx - 0.14) / F.w, z = c[1] * (F.hz - 0.14) / F.dp, m = side(F, v), lean = st === 1 ? 0.2 : (1 - f) * 1.35, H = eave - 0.1;
    bar(G, [x, 0.12, z], [x + m[0] * Math.sin(lean) * H, 0.12 + Math.cos(lean) * (H - 0.12), z + m[1] * Math.sin(lean) * H], 0.2, 0.2, tint('post', v, W), AT.wood, h01(v, 9));
  }
  for (let j = 0; j < 2 * F.L; j++) { // sablières et liens
    const st = on('plate', j), s = F.under(j); if (!st || (on('wall', s) && wood && roofed(F, a, j % F.L))) continue; const p = onWall(F, s, 0, 0.14), q = onWall(F, s, 2, 0.14), y = eave - 0.06, d = st === 1 ? 0.35 : 0;
    bar(G, [p[0], y, p[1]], [q[0], y - d, q[1]], 0.2, 0.2, tint('plate', j, W), AT.wood, h01(j, 13)); if (wood && !on('wall', s) && s !== F.door) { const e = onWall(F, s, 0.6, 0.14); bar(G, [p[0], y - 0.75, p[1]], [e[0], y - 0.08, e[1]], 0.12, 0.12, tint('plate', j, W), AT.wood, 0.4); }
  }
  for (let t = 0; t <= F.L; t++) truss(G, F, a, t, on('truss', t), part('truss', t), tint('truss', t, W));
  for (let t = 0; t < F.L; t++) if (on('truss', t) && on('truss', t + 1) && !roofed(F, a, t)) for (const u of [-0.72, -0.4, 0, 0.4, 0.72]) { const y = eave + (F.ridge - eave - 0.3) * (1 - Math.abs(u)), A = pt(F, t * 2 + 0, u, y + 0.06), B = pt(F, t * 2 + 2, u, y + 0.06); bar(G, A, B, 0.12, 0.12, tint('truss', t, W), AT.wood, h01(t, 20)); } // pannes : la couverture s'y accroche
  for (let i = 0; i < F.w * F.dp; i++) { const f = part('roof', i); if (!on('roof', i) && f) { const t = (i / F.A) | 0, b = i % F.A, u0 = 2 * b / F.A - 1, u1 = u0 + 2 / F.A; for (let j = 0; j < Math.ceil(f * 5); j++) { const u = u0 + (u1 - u0) * (j + 0.5) / 5, y = eave + (F.ridge - eave - 0.3) * (1 - Math.abs(u)) + 0.16; bar(G, pt(F, t * 2 + 0.05, u, y), pt(F, t * 2 + 1.95, u, y), 0.34 , 0.04, COVER[F.mat], AT.none, h01(i, j)); } } } // rangs posés
  if (bare) stakes(G, F); if (o.open) scaffold(G, F, a, o.phase); return G;
}
const roofed = (F, a, t) => { for (let b = 0; b < F.A; b++) if (!a[F.off.roof + t * F.A + b]) return false; return true; };
// Point de la charpente : l le long du faîte (m depuis la première ferme), u en travers (-1 à 1), y hauteur.
const pt = (F, l, u, y) => { const c = (l - F.L) * (F.axis ? F.hz / F.dp : F.hx / F.w), q = u * ((F.axis ? F.hx : F.hz) - 0.1); return F.axis ? [q, y, -c] : [c, y, q]; };
function truss(G, F, a, t, st, f, col) {
  if (!st && !f) return; if ((t === 0 || roofed(F, a, t - 1)) && (t === F.L || roofed(F, a, t)) && st > 1) return; const y = F.eave + 0.06, H = F.ridge - F.eave - 0.3, k = st ? (st === 1 ? 0.9 : 1) : f, c = Math.sin(k * Math.PI / 2), s = Math.cos(k * Math.PI / 2) * (t === F.L ? -1 : 1), l = 2 * t + (t === 0 ? 0.15 : t === F.L ? -0.15 : 0), P = (u, v) => pt(F, l + s * v, u, y + c * v), n = h01(t, 17); // la ferme, assemblée à plat, se relève
  bar(G, P(-1, 0), P(1, 0), 0.18, 0.2, col, AT.wood, n); if (st !== 1) bar(G, P(-1, 0), P(0, H), 0.16, 0.18, col, AT.wood, n); bar(G, P(1, 0), P(0, H), 0.16, 0.18, col, AT.wood, n); bar(G, P(0, 0), P(0, H), 0.14, 0.14, col, AT.wood, 0.4); if (H > 1.4) { bar(G, P(-0.5, H * 0.5), P(0, H * 0.12), 0.1, 0.1, col, AT.wood, 0.3); bar(G, P(0.5, H * 0.5), P(0, H * 0.12), 0.1, 0.1, col, AT.wood, 0.3); }
}
function stakes(G, F) { // le maître d'ouvrage trace la maison au cordeau
  const C = [[-F.w, F.dp], [F.w, F.dp], [F.w, -F.dp], [-F.w, -F.dp]]; C.forEach(([x, z], i) => { bar(G, [x, -0.1, z], [x, 0.55, z], 0.07, 0.07, FRESH, AT.wood, 0.6); const [p, q] = C[(i + 1) % 4]; bar(G, [x, 0.42, z], [p, 0.42, q], 0.018, 0.018, HEMP, AT.none, 0.6); });
}
// Échafaudage : perches, boulins et plancher à la hauteur où l'on travaille, sur les côtés qu'il faut ; une échelle au bout.
export function scaffold(G, F, a, phase = nextPieces.phase(F, a)) {
  const y = frameOf.deck(F, phase); if (y < 0.7) return; const all = phase === 'wall', sides = [0, 1, 2, 3].filter((k) => all || (F.axis ? k & 1 : !(k & 1)));
  for (const k of sides) {
    const len = k & 1 ? F.dp : F.w, D = k & 1 ? F.w : F.dp, sg = k === 0 || k === 1 ? 1 : -1, P = (l, o, h) => (k & 1 ? [sg * (D + o), h, l] : [l, h, sg * (D + o)]), T = y + 0.95;
    for (let i = 0; i <= len; i++) { const l = 2 * i - len; bar(G, P(l, 1.55, -0.1), P(l, 1.55, T), 0.09, 0.09, WOOD, AT.wood, h01(i, k)); bar(G, P(l, 0.05, y - 0.12), P(l, 1.7, y - 0.12), 0.08, 0.08, WOOD, AT.wood, h01(i, k + 4)); }
    for (let j = 0; j < 4; j++) bar(G, P(-len - 0.12 * h01(j, k), 0.34 + j * 0.33, y - 0.05), P(len + 0.15 * h01(j, k + 9), 0.34 + j * 0.33, y - 0.05), 0.29, 0.05, FRESH, AT.plank, h01(j, k + 2));
    bar(G, P(-len, 1.58, T - 0.05), P(len, 1.58, T - 0.05), 0.06, 0.06, WOOD, AT.wood, 0.5); for (const q of [0, 0.45]) bar(G, P(len - 0.5 + q, 2.25, 0), P(len - 0.5 + q, 1.62, y + 0.5), 0.06, 0.06, FRESH, AT.wood, 0.4); for (let r = 0.3; r < y + 0.3; r += 0.34) { const e = 2.25 - 0.63 * r / (y + 0.5); bar(G, P(len - 0.5, e, r), P(len - 0.05, e, r), 0.04, 0.04, FRESH, AT.wood, 0.7); }
  }
}
// Les tas : ce qui est au pied du mur, pièce par pièce (m : [poutres, planches, pierres, couverture]), autour de (x, z).
export function heaps(G, F, m, x, z, y = 0) {
  const N = (j, c) => Math.min(c, Math.ceil(m[j] || 0)); // au-delà, le tas est simplement grand
  for (let i = 0, n = N(0, 18); i < n; i++) { const r = (i / 5) | 0, c = i % 5; bar(G, [x - 1.05, y + 0.12 + r * 0.2, z - 0.95 + c * 0.22 + (r & 1) * 0.1], [x + 1.0 + 0.12 * h01(i, 1), y + 0.12 + r * 0.2, z - 0.95 + c * 0.22 + (r & 1) * 0.1], 0.19, 0.19, FRESH, AT.wood, h01(i, 2)); }
  for (let i = 0, n = N(1, 32); i < n; i++) { const r = (i / 4) | 0, c = i % 4; bar(G, [x - 0.9, y + 0.05 + r * 0.055, z + 0.22 + c * 0.24], [x + 0.95 + 0.1 * h01(i, 3), y + 0.05 + r * 0.055, z + 0.22 + c * 0.24], 0.22, 0.045, FRESH, AT.plank, h01(i, 4)); }
  for (let i = 0, n = N(2, 36); i < n; i++) { const r = (i / 12) | 0, c = i % 12; block(G, x + 1.35 + (c % 3) * 0.36 + r * 0.08, y + 0.13 + r * 0.25, z - 0.75 + ((c / 3) | 0) * 0.36 + 0.06 * h01(i, 5), 0.33, 0.25, 0.31, STONE, AT.stone, h01(i, 6)); }
  for (let i = 0, n = N(3, 24); i < n; i++) { const r = (i / 6) | 0, c = i % 6; block(G, x - 1.9 + (c % 2) * 0.46, y + 0.11 + r * 0.2, z - 0.4 + ((c / 2) | 0) * 0.42, 0.42, 0.19, 0.38, COVER[F.mat], AT.none, h01(i, 7)); }
  return G;
}
// Les gravats, dans l'emprise et contre ses murs : poutres rompues, planches, pierres, couverture (z : ce qu'il en reste à trier, même ordre que m). gone(s) : le mur du tronçon s est tombé.
heaps.debris = (G, F, z, seed, burnt, gone) => {
  const at = (i, k) => { let s = Math.floor(h01(i + seed, k) * F.n); for (let g = 0; g < 4 && !gone(s); g++) s = Math.floor(h01(i + seed + g * 97, k + 1) * F.n); const r = h01(i + seed, k + 2), p = onWall(F, s, h01(i, k + 3) * 2, (r < 0.3 ? -0.9 : 0.4) + r * Math.min(F.w, F.dp) * 0.9); return [p[0], p[1]]; };
  const W = burnt ? [0.012, 0.011, 0.011] : WOOD, S = burnt ? [0.07, 0.065, 0.06] : STONE, n = (j, k, c) => Math.min(c, Math.ceil(z[j] * k)), all = z[0] + z[1] + z[2] + z[3];
  for (let i = 0, m = Math.min(14, Math.ceil(all * 0.8)); i < m; i++) { const [x, y] = at(i, 40), w = 0.7 + h01(i, 41) * 0.9; bar(G, [x - w / 2, 0.02, y], [x + w / 2, 0.05, y + 0.3], w * 0.8, 0.12 + 0.16 * h01(i, 42), burnt ? DARK : DAUB, AT.none, h01(i, 43)); }
  for (let i = 0, m = n(0, 1.3, 16); i < m; i++) { const [x, y] = at(i, 50), a = h01(i, 51) * 6.28, l = 0.7 + h01(i, 52) * 1.1, t = h01(i, 53) * 0.7; bar(G, [x - Math.cos(a) * l, 0.12, y - Math.sin(a) * l], [x + Math.cos(a) * l, 0.14 + t, y + Math.sin(a) * l], 0.17, 0.17, W, AT.wood, h01(i, 54)); }
  for (let i = 0, m = n(1, 1.4, 24); i < m; i++) { const [x, y] = at(i, 60), a = h01(i, 61) * 6.28, l = 0.3 + h01(i, 62) * 0.6; bar(G, [x - Math.cos(a) * l, 0.1, y - Math.sin(a) * l], [x + Math.cos(a) * l, 0.12 + h01(i, 63) * 0.35, y + Math.sin(a) * l], 0.2, 0.04, W, AT.plank, h01(i, 64)); }
  for (let i = 0, m = n(2, 1.6, 40); i < m; i++) { const [x, y] = at(i, 70), k = 0.2 + h01(i, 71) * 0.18; block(G, x, k * 0.4 + 0.14 * (i % 3 === 0), y, k * 1.3, k, k, S, AT.stone, h01(i, 72)); }
  for (let i = 0, m = n(3, 2.2, 26); i < m; i++) { const [x, y] = at(i, 80), a = h01(i, 81) * 6.28; bar(G, [x, 0.1, y], [x + Math.cos(a) * 0.5, 0.16 + 0.2 * h01(i, 82), y + Math.sin(a) * 0.5], 0.42, 0.09, burnt ? DARK : COVER[F.mat], AT.none, h01(i, 83)); }
  return G;
};
carcass.share = (F, i, min) => Math.min(0.98, min / (PIECE[F.mat][F.part[i]].min * PIECE[F.mat][F.part[i]].hands)); // minutes d'ouvrage -> part faite
