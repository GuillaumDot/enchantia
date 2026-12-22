// scripts/decor/halls.mjs — Les grandes salles bâties à leur vraie taille (2 m par case) : la taverne de 7 x 4 cases et ses trois portes
// (au milieu, à gauche, à droite), la taverne carrée de 5 x 5, l'église de 5 x 5 et la grande salle du château de 7 x 7. Même contrat que
// public.mjs (murs dans le nœud principal jusqu'à H, tout le reste dans roof_detachable, une seule matière de toit) ; ici la boîte des
// murs est un rectangle X x Z (demi-côtés), et chaque mur a sa demi-longueur L et sa distance D au centre : S4.
// Les tailles sont celles de room_fit.GREAT (demi-côté = cases - 0,12 m).
import { cyl, ball } from './kit.mjs';
import { face, bx, bar, pole, mk, stud, brace, win, pan, gableRoof, hipRoof, gable, rake, chimney, dormer, arch, drum, spire, tint, C, T, DW, DH, PI } from './house_kit.mjs';

const RN = ['roof_detachable'], SK = ['door', 'perch'], HALF = PI / 2, AMBER = 0x9a6420, LAMP = 0xa8641c, IRON = C.iron;
const S4 = (X, Z) => [[0, X, Z], [HALF, Z, X], [PI, X, Z], [-HALF, Z, X]]; // [lacet, demi-longueur, distance] : façade +Z, flanc +X, fond -Z, flanc -X

// Anneau de murs percé d'une porte en u = ud : soubassement saillant, mur, linteau ; vantail, pentures, montants, seuil.
function walls(K, X, Z, ud, o) {
  const { fh = 0.55, fp = 0.09, cf = C.stone, cw, oak = C.oak, fr = C.timber } = o, H = K.H;
  S4(X, Z).forEach(([yaw, L0, D], i) => {
    const L = i & 1 ? L0 : L0 - T, e = i & 1 ? fp : 0;
    for (const [a, b] of i ? [[-L, L]] : [[-L, ud - DW], [ud + DW, L]]) { K.P(bx(a - e, b + e, 0, fh, D - T, D + fp, 'D'), tint(cf, K.r(0.92, 1.08)), yaw, { jit: 0.08 }); K.P(bx(a, b, fh, H, D - T, D, 'D'), tint(cw, K.r(0.96, 1.04)), yaw, { jit: 0.025 }); }
  });
  K.P(bx(ud - DW, ud + DW, DH, H, Z - T, Z, ''), cw, 0, { jit: 0.025 });
  K.P(bx(ud - DW, ud + DW, 0, DH, Z - 0.2, Z - 0.12, 'BD'), oak, 0, { jit: 0.1 });
  for (const y of [0.42, 1.52]) K.P(bx(ud - DW + 0.03, ud + DW - 0.28, y, y + 0.08, Z - 0.12, Z - 0.1, 'B'), IRON);
  for (const s of [-1, 1]) K.P(bx(s < 0 ? ud - DW - 0.16 : ud + DW, s < 0 ? ud - DW : ud + DW + 0.16, 0, DH, Z - 0.12, Z + 0.07, 'BD'), tint(fr, K.r(0.9, 1.1)));
  K.P(bx(ud - DW - 0.22, ud + DW + 0.22, DH, DH + 0.17, Z - 0.12, Z + 0.11, 'B'), fr); K.P(bx(ud - 0.9, ud + 0.9, 0, 0.11, Z, Z + 0.42, 'BD'), tint(C.stone, 1.15)); K.m.sock('door', [ud, 0, Z], 180);
}
function belt(K, X, Z, y, h, d, col, o = {}) { // ceinture saillante des quatre côtés ; gap : [u0, u1] laissé libre en façade (porte)
  S4(X, Z).forEach(([yaw, L0, D], i) => { if (o.only && !o.only.includes(i)) return; const L = i & 1 ? L0 + d : L0; for (const [a, b] of !i && o.gap ? [[-L, o.gap[0]], [o.gap[1], L]] : [[-L, L]]) K.X(o.roof)(bx(a, b, y, y + h, D, D + d, 'B'), tint(col, K.r(0.92, 1.08)), yaw); });
}
const corners = (K, X, Z, y0, y1, w, d, col, roof) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.X(roof)(bx(sx * (X + d - w / 2) - w / 2, sx * (X + d - w / 2) + w / 2, y0, y1, sz * (Z + d - w / 2) - w / 2, sz * (Z + d - w / 2) + w / 2, 'D'), tint(col, K.r(0.9, 1.1))); };
const lamp = (K, u, y, Z) => { K.P(bx(u - 0.03, u + 0.03, y + 0.36, y + 0.42, Z, Z + 0.42, 'B'), IRON); K.P(bx(u - 0.09, u + 0.09, y, y + 0.26, Z + 0.24, Z + 0.42), LAMP, 0, { jit: 0 }); K.P(bx(u - 0.12, u + 0.12, y + 0.26, y + 0.35, Z + 0.21, Z + 0.45), IRON); };
const flag = (K, u, y0, y1, w, z, col, mark, roof) => { const X = K.X(roof), pt = (v, y, d) => [v, y, z + d]; X(face([pt(u - w / 2, y1, 0.05), pt(u + w / 2, y1, 0.05), pt(u + w / 2, y0 + 0.35, 0.07), pt(u, y0, 0.07), pt(u - w / 2, y0 + 0.35, 0.07)], [u, y1, z - 1]), col, 0, { jit: 0.04 }); X(bx(u - w / 2 - 0.1, u + w / 2 + 0.1, y1, y1 + 0.08, z, z + 0.12, 'B'), IRON);
  const m = (y0 + y1) / 2 + 0.2; X(face([pt(u - w * 0.22, m, 0.075), pt(u, m - w * 0.34, 0.075), pt(u + w * 0.22, m, 0.075), pt(u, m + w * 0.34, 0.075)], [u, m, z - 1]), mark, 0, { jit: 0 }); };

// Taverne : moellons au pied, colombages, grand toit de tuiles à faîte long, pignon d'entrée sur la porte avec son enseigne, lucarnes,
// deux cheminées (salle et cuisine), vitres ambrées, banc et tonneaux contre la façade. On monte par le soubassement, la lisse, la rive.
function tavern(m, X, Z, ud) {
  const H = 3.2, K = mk(m, 'wall_plaster', 'roof_tile', H), tb = C.timber, pl = 0x82745a, S = Z + 0.42, X0 = X + 0.36, tp = 0.88, ye = 2.96, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, gap = [ud - DW - 0.2, ud + DW + 0.2];
  walls(K, X, Z, ud, { cw: pl, fh: 0.8, oak: 0x5a2c1c }); corners(K, X, Z, 0.8, H, 0.26, 0.06, tb); belt(K, X, Z, 0.8, 0.13, 0.08, tb, { gap }); belt(K, X, Z, 2.32, 0.12, 0.07, tb, {}); belt(K, X, Z, H - 0.16, 0.16, 0.09, tb);
  S4(X, Z).forEach(([yaw, L, D], i) => { // travées : potelets tous les 1,9 m, une fenêtre une travée sur deux, écharpes dans les autres
    const n = Math.max(2, Math.round(2 * L / 1.95)), st = 2 * L / n;
    for (let j = 1; j < n; j++) { const u = -L + j * st; if (!i && Math.abs(u - ud) < 0.85) continue; stud(K, yaw, u, 0.93, H - 0.16, tb, { z: D }); }
    for (let j = 0; j < n; j++) { const u = -L + (j + 0.5) * st; if (!i && Math.abs(u - ud) < 1.3) continue; if (i ? (j + i) & 1 : Math.abs(u - ud) < 5.5 || j & 1) { arch(K, yaw, u, 1.2, 0.86, 0.98, { z: D, glass: AMBER, fr: tint(tb, 1.5), b: 0.09 }); } else brace(K, yaw, u - st * 0.36, 0.98, u + st * 0.36, 2.28, tb, { z: D }); }
  });
  gableRoof(K, C.tile, { ye, yr, S, X0, n: 8, st: 0.05, th: 0.12, rc: tint(C.tile, 1.25), rr: 0.13, seg: 7 });
  for (const yaw of [HALF, -HALF]) { gable(K, yaw, [[-Z, H], [Z, H], [Z, ys(Z) - 0.03], [0, yr - 0.06], [-Z, ys(Z) - 0.03]], X, tint(pl, 0.95)); stud(K, yaw, 0, H, yr - 0.3, tb, { z: X, roof: 1, w: 0.18 }); K.R(bx(-Z * 0.62, Z * 0.62, H + 1.5, H + 1.64, X, X + 0.07, 'B'), tb, yaw);
    for (const s of [-1, 1]) { rake(K, yaw, s * (S + 0.03), ye, 0, yr, X0 + 0.02, tb); brace(K, yaw, s * Z * 0.72, H + 0.1, s * Z * 0.3, H + 1.5, tb, { z: X, roof: 1 }); win(K, yaw, s * 1.0, { y: H + 0.55, w: 0.62, h: 0.72, z: X, roof: 1, sh: 0x3f4a2c, fr: tb }); } }
  dormer(K, 0, ud, Z + 0.02, ys, tp, { p: 1.05, w: 2.1, h: 1.35, cw: pl, cr: C.tile, fr: tb, ov: 0.22, wo: { w: 0.8 } }); // pignon d'entrée, au-dessus de la porte
  for (let u = -X + 1.7; u < X - 1.2; u += 2.6) if (Math.abs(u - ud) > 2.0) dormer(K, 0, u, Z - 0.9, ys, tp, { p: 0.9, w: 0.95, h: 0.66, cw: pl, cr: C.tile, fr: tb });
  for (let u = -X + 2.2; u < X - 1.6; u += 3.4) dormer(K, PI, u, Z - 0.9, ys, tp, { p: 0.9, w: 0.95, h: 0.66, cw: pl, cr: C.tile, fr: tb });
  const f = ud > 0.5 ? -1 : 1; chimney(K, f * (X - 1.1), -Z * 0.35, ys(Z * 0.35) - 0.5, yr + 0.7, 0.8, 0.7, C.stone, { pots: 2 }); chimney(K, -f * (X - 1.9), -Z * 0.55, ys(Z * 0.55) - 0.5, yr + 0.35, 0.62, 0.62, C.stone, { pots: 1 });
  K.P(bx(ud + 0.97, ud + 1.03, 2.95, 3.02, Z, Z + 1.0, 'B'), IRON); K.P(bx(ud + 0.965, ud + 1.035, 2.4, 2.92, Z + 0.22, Z + 0.92), 0x5a2c1c); K.P(bx(ud + 0.95, ud + 1.05, 2.54, 2.76, Z + 0.42, Z + 0.72), 0xb8963e, 0, { jit: 0 }); // enseigne : une chope
  for (const s of [-1, 1]) lamp(K, ud + s * 1.25, 1.95, Z);
  const b = f * (X - 2.1); K.P(bx(b - 0.85, b + 0.85, 0.4, 0.48, Z + 0.12, Z + 0.52), 0x6a5234); for (const u of [b - 0.7, b + 0.7]) K.P(bx(u - 0.05, u + 0.05, 0, 0.4, Z + 0.15, Z + 0.48, 'DU'), 0x4a3823); m.sock('sit', [b, 0.48, Z + 0.32], 0);
  const c = f * (X - 0.5); K.P(cyl(0.27, 0.27, 0.72, 9), 0x5a4022, 0, { at: [c, 0.36, Z + 0.34], jit: 0.12 }); for (const y of [0.14, 0.56]) K.P(cyl(0.285, 0.285, 0.05, 9, true), IRON, 0, { at: [c, y, Z + 0.34] });
  m.sock('perch', [b, ys(Z - 0.05) + 0.06, Z - 0.05], 0);
}

// Église : nef de pierre claire sous un grand toit d'ardoise, contreforts, lancettes de verre peint, portail en arc brisé et rosace, clocher
// carré à cheval sur la façade avec ses abat-sons et sa flèche, abside plate à trois baies. On monte par les cordons et les ressauts.
function church(m) {
  const X = 4.88, Z = 4.88, H = 5.4, K = mk(m, 'wall_stone', 'roof_slate', H), st = 0x86806f, ln = 0xa39b86, S = X + 0.34, tp = 1.12, ye = 5.2, yr = ye + S * tp, ys = (x) => ye + (S - Math.abs(x)) * tp, gl = [0x2f4a7a, 0x7a3040, 0x3a6a4a, 0x7a5a26];
  walls(K, X, Z, 0, { cw: st, cf: 0x5f5a4e, fh: 0.6, oak: 0x3d2716, fr: ln }); belt(K, X, Z, 1.15, 0.13, 0.1, ln, { gap: [-1.5, 1.5] }); for (const y of [2.05, 3.0, 3.95]) belt(K, X, Z, y, 0.1, 0.09, ln, { only: [1, 2, 3] }); belt(K, X, Z, 5.06, 0.2, 0.15, ln);
  for (const yaw of [HALF, -HALF]) { for (const u of [-Z + 0.3, -1.63, 1.63, Z - 0.3]) for (const [y0, y1, d] of [[0, 2.05, 0.12], [2.05, 3.6, 0.1], [3.6, 5.0, 0.07]]) K.P(bx(u - 0.3, u + 0.3, y0, y1, X, X + d, 'BD'), tint(ln, K.r(0.82, 1)), yaw);
    [-3.1, 0, 3.1].forEach((u, i) => { arch(K, yaw, u, 1.75, 1.05, 2.75, { z: X, kind: 2, glass: gl[(i + (yaw > 0 ? 0 : 2)) % 4], fr: ln, d: 0.08 }); }); }
  for (const u of [-2.6, 0, 2.6]) arch(K, PI, u, 1.75, u ? 1.0 : 1.3, u ? 2.4 : 3.1, { z: Z, kind: 2, glass: gl[u ? 0 : 1], fr: ln }); // baies du chevet, derrière l'autel
  for (const s of [-1, 1]) { arch(K, 0, s * 3.2, 1.75, 0.9, 2.3, { z: Z, kind: 2, glass: gl[2], fr: ln }); K.P(pole([s * 0.86, 0, Z + 0.08], [s * 0.86, 2.2, Z + 0.08], 0.11, 0.1, 6), ln); K.P(bx(s * 0.86 - 0.16, s * 0.86 + 0.16, 2.2, 2.34, Z, Z + 0.3, 'B'), tint(ln, 1.1)); K.P(bar([s * 0.92, 2.34, Z + 0.14], [0, 3.75, Z + 0.14], 0.2, 0.2), ln); }
  const ros = (r, z, c) => K.P(cyl(r, r, 0.04, 14).rotateX(HALF), c, 0, { at: [0, 4.35, z], jit: 0.05 }); ros(0.62, Z + 0.06, ln); ros(0.48, Z + 0.09, gl[1]);
  gableRoof(K, C.slate, { ye, yr, S, X0: Z + 0.2, n: 9, st: 0.05, th: 0.12, yaw: HALF, rc: 0x4a4e56, rr: 0.13 }); for (const yaw of [0, PI]) { gable(K, yaw, [[-X, H], [X, H], [X, ys(X) - 0.03], [0, yr - 0.06], [-X, ys(X) - 0.03]], Z, tint(st, 0.96)); for (const s of [-1, 1]) rake(K, yaw, s * (S + 0.03), ye, 0, yr, Z + 0.24, ln); }
  arch(K, PI, 0, 7.0, 0.9, 1.5, { z: Z, kind: 2, roof: 1, glass: gl[3], fr: ln });
  const b = 1.55, zc = Z - b + 0.04; // clocher : son mur avant est celui du pignon
  K.R(bx(-b, b, H + 0.3, 13.2, zc - b, zc + b, 'D'), st, 0, { jit: 0.05 }); for (const y of [7.6, 10.2, 13.05]) K.R(bx(-b - 0.12, b + 0.12, y, y + 0.18, zc - b - 0.12, zc + b + 0.12), ln);
  for (const s of [-1, 1]) for (const t of [-1, 1]) { K.R(bx(s * b - 0.2, s * b + 0.2, H + 0.3, 13.1, zc + t * b - 0.2, zc + t * b + 0.2, 'D'), tint(ln, 0.92)); K.R(cyl(0.02, 0.26, 1.3, 4), C.slate, 0, { at: [s * b, 13.85, zc + t * b], rot: [0, PI / 4, 0] }); }
  for (const u of [-0.62, 0.62]) for (const f of [1, -1]) { const z = zc + f * b; K.R(bx(u - 0.34, u + 0.34, 10.7, 12.6, z - (f < 0 ? 0.04 : 0), z + (f > 0 ? 0.04 : 0)), 0x1a1712, 0, { jit: 0 }); for (let i = 0; i < 4; i++) K.R(bx(u - 0.38, u + 0.38, 10.8 + i * 0.46, 10.9 + i * 0.46, z - (f < 0 ? 0.14 : 0), z + (f > 0 ? 0.14 : 0)), ln); }
  for (const f of [1, -1]) for (const u of [-0.62, 0.62]) { const x = f * b; K.R(bx(x - (f < 0 ? 0.04 : 0), x + (f > 0 ? 0.04 : 0), 10.7, 12.6, zc + u - 0.34, zc + u + 0.34), 0x1a1712, 0, { jit: 0 }); for (let i = 0; i < 4; i++) K.R(bx(x - (f < 0 ? 0.14 : 0), x + (f > 0 ? 0.14 : 0), 10.8 + i * 0.46, 10.9 + i * 0.46, zc + u - 0.38, zc + u + 0.38), ln); }
  spire(K, 0, zc, 1.95, 13.2, 18.6, 4, C.slate, { rot: [0, PI / 4, 0] }); K.R(bx(-0.05, 0.05, 18.4, 19.5, zc - 0.05, zc + 0.05), 0xa8863a); K.R(cyl(0.24, 0.24, 0.06, 12).rotateX(HALF), 0xa8863a, 0, { at: [0, 19.35, zc], jit: 0 }); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; K.R(bar([Math.cos(a) * 0.22, 19.35 + Math.sin(a) * 0.22, zc], [Math.cos(a) * 0.42, 19.35 + Math.sin(a) * 0.42, zc], 0.04), 0xa8863a); } // le soleil d'or, comme sur l'autel
  m.sock('perch', [S - 0.4, ys(S - 0.4) + 0.06, 0], 90);
}

// Grande salle du château : bloc de pierre de taille, chemin de ronde crénelé, quatre tourelles d'angle à poivrière, haut comble d'ardoise,
// grandes baies de la salle du trône, portail à deux bannières. Pierre difficile : cordons espacés, l'expert seul y monte.
function castle(m) {
  const X = 6.88, Z = 6.88, H = 6.6, K = mk(m, 'wall_stone', 'roof_slate', H), st = 0x67625a, ln = 0x827b6e, red = 0x5a1a1e, gold = 0xa8863a;
  walls(K, X, Z, 0, { cw: st, cf: 0x4e4a43, fh: 1.0, fp: 0.14, oak: 0x33210f, fr: ln }); belt(K, X, Z, 1.95, 0.14, 0.1, ln, { gap: [-1.6, 1.6] }); belt(K, X, Z, 4.55, 0.16, 0.12, ln); belt(K, X, Z, H - 0.24, 0.24, 0.22, ln);
  S4(X, Z).forEach(([yaw, , D], i) => { for (const u of i ? [-3.6, 0, 3.6] : [-4.3, 4.3]) { arch(K, yaw, u, 2.35, 1.15, 2.0, { z: D, kind: 2, glass: i === 2 && !u ? 0x7a3040 : 0x3c4a5a, fr: ln, d: 0.08 }); } for (const u of i ? [-1.8, 1.8] : [-2.4, 2.4]) K.P(bx(u - 0.34, u + 0.34, 0, 4.55, D, D + 0.16, 'BD'), tint(ln, K.r(0.8, 0.95)), yaw); // contreforts
    for (let u = -5.4; u < 5.5; u += 1.35) K.R(bx(u - 0.38, u + 0.38, H + 0.55, H + 1.25, D - 0.2, D + 0.2, 'D'), tint(st, K.r(0.92, 1.1)), yaw, { jit: 0.06 }); K.R(bx(-X, X, H, H + 0.55, D - 0.2, D + 0.2, 'D'), st, yaw, { jit: 0.04 }); });
  for (const s of [-1, 1]) { K.P(pole([s * 0.92, 0, Z + 0.1], [s * 0.92, 2.25, Z + 0.1], 0.13, 0.12, 6), ln); K.P(bx(s * 0.92 - 0.2, s * 0.92 + 0.2, 2.25, 2.42, Z, Z + 0.36, 'B'), tint(ln, 1.1)); K.P(bar([s * 0.98, 2.42, Z + 0.16], [0, 3.7, Z + 0.16], 0.24, 0.24), ln); flag(K, s * 1.75, 2.35, 4.5, 0.8, Z + 0.16, red, gold); lamp(K, s * 1.28, 2.3, Z); }
  K.P(cyl(0.42, 0.42, 0.06, 6).rotateX(HALF), gold, 0, { at: [0, 4.05, Z + 0.06], jit: 0 }); K.P(cyl(0.3, 0.3, 0.06, 6).rotateX(HALF), red, 0, { at: [0, 4.05, Z + 0.1], jit: 0 }); // l'écu au-dessus du portail
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (X - 0.5), z = sz * (Z - 0.5), r = 1.25; drum(K, x, z, r * 0.5, H - 1.5, r, H - 0.2, 8, ln); drum(K, x, z, r, H - 0.2, r, 9.4, 8, st, { roof: 1 }); drum(K, x, z, r + 0.14, 9.3, r + 0.14, 9.55, 8, ln, { roof: 1 }); spire(K, x, z, r + 0.36, 9.5, 12.6, 8, C.slate); K.R(pole([x, 12.4, z], [x, 13.5, z], 0.04, 0.03, 4), IRON);
    K.R(face([[x, 13.45, z], [x + 0.75, 13.25, z], [x, 13.0, z]], [x, 13.2, z - 1]), red); K.R(face([[x, 13.45, z], [x + 0.75, 13.25, z], [x, 13.0, z]], [x, 13.2, z + 1]), red); for (const a of [0, 1, 2, 3]) K.R(bx(-0.09, 0.09, 7.6, 8.5, r * 0.924, r * 0.924 + 0.03, 'B'), C.pane, a * HALF, { at: [x, 0, z] }); }
  const S = X - 1.55, xr = 2.6, yr = H + 0.35 + S * 0.98; K.R(bx(-S + 0.15, S - 0.15, H, H + 0.4, -S + 0.15, S - 0.15, 'DU'), ln); hipRoof(K, C.slate, { ye: H + 0.35, yr, S, xr, n: 8, st: 0.05, rc: 0x4a4e56, rr: 0.13 });
  for (const u of [-1.6, 1.6]) dormer(K, 0, u, S - 1.0, (z) => H + 0.35 + (S - Math.abs(z)) * 0.98, 0.98, { p: 1.1, w: 0.95, h: 0.7, cw: st, cr: C.slate, fr: ln, wo: { bars: 0 } }); for (const s of [-1, 1]) { chimney(K, s * (S - 1.2), -1.4, H + 0.8, yr - 0.4, 0.8, 0.8, ln, { pots: 2, pc: C.stone }); K.R(ball(0.13, 6, 4), gold, 0, { at: [s * xr, yr + 0.22, 0] }); }
  m.sock('perch', [3.0, H + 0.62, Z], 0);
}

const T7 = { fit: [14, 9.4], h: [6.4, 8.6], tris: 3400, nodes: RN, socks: [...SK, 'sit'] };
export const MODELS = {
  hall_tavern: { spec: T7, build(m) { tavern(m, 6.88, 3.88, 0); } },
  hall_tavern_l: { spec: T7, build(m) { tavern(m, 6.88, 3.88, -4); } },
  hall_tavern_r: { spec: T7, build(m) { tavern(m, 6.88, 3.88, 4); } },
  hall_tavern_sq: { spec: { ...T7, fit: [10.2, 11.4], h: [6.8, 9.2] }, build(m) { tavern(m, 4.88, 4.88, 0); } },
  hall_church: { spec: { fit: [10.4, 10.8], h: [17, 20], tris: 3000, nodes: RN, socks: SK }, build: church },
  hall_castle: { spec: { fit: [14.2, 14.8], h: [12, 14.5], tris: 4200, nodes: RN, socks: SK }, build: castle }
};
