// www/src/door_leaf.js — Le battant d'une maison, tiré de son modèle (pur : ni rendu, ni page, ni aléa). Chaque bâtiment (scripts/decor)
// porte sa porte peinte, fermée, au milieu de la façade +Z : on y reconnaît ses triangles par leur place, on les détache du mur, et la
// même porte, avec ses planches, ses ferrures et sa couleur, tourne sur ses gonds (gfx_doors.js), toujours en s'éloignant de qui la pousse :
// vers le dedans quand on entre, vers la rue quand on sort. Elle ne balaie donc jamais un corps. L'atelier a deux battants.
// Repère du bâtiment : x le long de la façade, z vers la rue.
export const LEAF = Object.freeze({ Z0: 2.68, Z1: 2.76, OUT: 2.96, STEP: 0.115, open: 1.66, wide: 1.2, k: 74, c: 13.5, // m, rad ; épaisseur du battant, dessus du seuil qu'il rase ; k, c : ressort des gonds
  ONE: Object.freeze({ hw: 0.5, h: 2.05, z: 2.64, two: 0 }), TWO: Object.freeze({ hw: 0.95, h: 2.3, z: 2.64, two: 1 }) }); // demi-largeur et hauteur de la baie, z le plus reculé de ce qui s'y peint
const E = 0.006;

// Triangles de la porte D dans un maillage (rangs dans idx) : tout entiers dans la baie. Les joues des montants (à fleur de x = ±hw) restent au mur.
export function leafTris(pos, idx, D = LEAF.ONE) {
  const out = [], n = idx.length;
  for (let i = 0; i < n; i += 3) {
    let ok = true, side = 0, far = -9;
    for (let k = 0; k < 3 && ok; k++) {
      const q = idx[i + k] * 3, x = pos[q], y = pos[q + 1], z = pos[q + 2];
      if (Math.abs(x) > D.hw + E || y < -E || y > D.h + E || z < D.z || z > LEAF.OUT) ok = false;
      if (Math.abs(x) > D.hw - E) side += Math.sign(x); if (z > far) far = z;
    }
    if (ok && !(Math.abs(side) === 3 && far > LEAF.Z1 + E)) out.push(i);
  }
  return out;
}

// Un battant (sd -1 : gonds à gauche vu de la rue, 1 : à droite), l'axe des gonds en x = z = 0, large de w. Le revers, que le modèle n'a pas
// (il ne se voyait jamais), est ajouté : fond de planches, chant du haut, deux barres. col : couleurs (3 par point) ou null.
function leafOf(pos, nrm, col, idx, tris, D, sd, w) {
  const P = [], N = [], K = [], avg = [0, 0, 0], d = LEAF.Z1 - LEAF.Z0; let n = 0;
  for (const i of tris) for (let k = 0; k < 3; k++) {
    const q = idx[i + k] * 3, z = pos[q + 2] - LEAF.Z0;
    P.push(pos[q] - sd * D.hw, Math.max(LEAF.STEP, pos[q + 1]), Math.min(z, d + 0.06)); N.push(nrm[q], nrm[q + 1], nrm[q + 2]); // une barre posée loin devant (prison, caserne) se plaque au battant
    if (col) { K.push(col[q], col[q + 1], col[q + 2]); if (pos[q + 1] > D.h - 0.1) { n++; for (let c = 0; c < 3; c++) avg[c] += col[q + c]; } } // le haut des planches : du bois, sans ferrure
  }
  const quad = (a, b, c, e, m, k) => { for (const v of [a, b, c, a, c, e]) { P.push(...v); N.push(...m); if (col) for (let j = 0; j < 3; j++) K.push((n ? avg[j] / n : 0.2) * k); } };
  const x0 = sd < 0 ? 0 : -w, x1 = x0 + w, back = (a, b, y0, y1, z, k) => quad([b, y0, z], [a, y0, z], [a, y1, z], [b, y1, z], [0, 0, -1], k), top = (a, b, y, z0, z1, k) => quad([a, y, z0], [a, y, z1], [b, y, z1], [b, y, z0], [0, 1, 0], k);
  back(x0, x1, LEAF.STEP, D.h, 0, 0.8); top(x0, x1, D.h, 0, d, 0.9);
  for (const y of [0.38, D.h - 0.55]) { back(x0 + 0.07, x1 - 0.07, y, y + 0.14, -0.035, 0.62); top(x0 + 0.07, x1 - 0.07, y + 0.14, -0.035, 0, 0.72); }
  return { sd, pos: P, nrm: N, col: col ? K : null };
}

// Partage un maillage indexé en mur percé (wall : index) et battants (leaves). null : pas de porte dans ce maillage.
// at = [x, z] : où est la porte dans le modèle (splitLeaf.at) ; les battants sont rendus dans le repère de cette porte.
export function splitLeaf(pos, nrm, col, idx, at = null) {
  if (at && (at[0] || at[1])) pos = Float32Array.from(pos, (v, i) => v - (i % 3 === 0 ? at[0] : i % 3 === 2 ? at[1] : 0));
  for (const D of [LEAF.ONE, LEAF.TWO]) {
    const L = leafTris(pos, idx, D); if (L.length < 12) continue;
    const S = new Set(L), wall = [], mid = (i) => [0, 1, 2].map((k) => pos[idx[i + k] * 3]), of = (sd) => L.filter((i) => mid(i).every((x) => x * sd > -0.03)); // ce qui court d'un battant à l'autre (fond peint) s'en va
    for (let i = 0; i < idx.length; i += 3) if (!S.has(i)) wall.push(idx[i], idx[i + 1], idx[i + 2]);
    return { D, wall, n: L.length, leaves: D.two ? [-1, 1].map((sd) => leafOf(pos, nrm, col, idx, of(sd), D, sd, D.hw)) : [leafOf(pos, nrm, col, idx, L, D, -1, D.hw * 2)] };
  }
  return null;
}

// Une grande salle (room_fit.GREAT : [largeur, profondeur, colonne de la porte], 2 m par case) porte la même porte, décalée le long de sa façade et vers la rue.
splitLeaf.at = (g) => (g ? [g[2] * 2, g[1] - 3] : null);

// Un pas des gonds : d = { a, v } angle et vitesse, vers le grand ouvert (on) ou le clos. Poussée, la porte part vite et dépasse à peine ;
// refermée, elle bute sur son montant sans le traverser. Rend vrai tant qu'elle bouge.
export function swing(d, on, dt) {
  const to = on ? LEAF.open : 0; let t = Math.min(dt, 0.25);
  for (; t > 1e-6; t -= 0.02) { const h = Math.min(0.02, t); d.v += ((to - d.a) * LEAF.k * (on ? 1 : 0.55) - d.v * LEAF.c * (on ? 1 : 0.8)) * h; d.a += d.v * h; if (d.a < 0) { d.a = 0; d.v = 0; } }
  if (Math.abs(to - d.a) < 0.004 && Math.abs(d.v) < 0.02) { d.a = to; d.v = 0; return false; }
  return true;
}
// Place d'un battant : rotation.y et origine (x, z) dans le repère du bâtiment. way 1 : vers le dedans, gonds à sa face arrière ; -1 : vers
// la rue, gonds à sa face avant (il ne mord pas le montant).
swing.at = (a, way, D = LEAF.ONE, sd = -1) => {
  const rot = -a * way * sd, z0 = way < 0 ? LEAF.Z1 - LEAF.Z0 : 0;
  return { rot, x: sd * D.hw - Math.sin(rot) * z0, z: LEAF.Z0 + z0 - Math.cos(rot) * z0 };
};

// Le dedans vu par la porte ouverte : un vestibule sans fond (plancher qui s'assombrit, murs et fond noirs), repère du bâtiment.
// lit (0-1) : quelqu'un y veille, la lueur du foyer gagne le seuil. Rend { pos, col } (triangles).
export function hall(lit = 0, D = LEAF.ONE) {
  const P = [], K = [], x1 = D.hw + 0.65, z1 = 2.61, z0 = 0.75, h = D.h + 0.07, y = 0.06;
  const c = (k, f) => [(0.02 + 0.04 * f + lit * 0.5 * f) * k, (0.014 + 0.028 * f + lit * 0.27 * f) * k, (0.01 + 0.018 * f + lit * 0.1 * f) * k];
  const quad = (a, b, e, d, ca, cb) => { for (const [v, q] of [[a, ca], [b, ca], [e, cb], [a, ca], [e, cb], [d, cb]]) { P.push(...v); K.push(...q); } };
  quad([-x1, y, z1], [x1, y, z1], [x1, y, z0], [-x1, y, z0], c(1, 1), c(1, 0.25)); // plancher
  quad([-x1, y, z0], [x1, y, z0], [x1, h, z0], [-x1, h, z0], c(1, 0.35), c(0.7, 0.1)); // fond
  quad([-x1, y, z1], [-x1, y, z0], [-x1, h, z0], [-x1, h, z1], c(0.8, 0.5), c(0.6, 0.1)); quad([x1, y, z0], [x1, y, z1], [x1, h, z1], [x1, h, z0], c(0.8, 0.5), c(0.6, 0.1)); // joues
  quad([-x1, h, z0], [x1, h, z0], [x1, h, z1], [-x1, h, z1], c(0.4, 0.1), c(0.4, 0.1)); // plafond
  return { pos: P, col: K };
}
