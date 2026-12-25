// www/src/foot.js — L'emprise vraie des objets posés (pur : ni rendu, ni page, ni aléa). La simulation range tout par cases de 2 m ;
// un objet, lui, a la taille de son modèle (foot_data.js, mesuré sur les triangles par tools/foot.mjs) : une lanterne de 24 cm ne
// ferme plus une case entière, un étal de 3,3 m ou une charrette de 3,2 m ferment ce qu'ils couvrent vraiment, à 20 cm près.
// Une case reste praticable s'il y reste où tenir debout près de son centre (le corps s'y écarte : bosses dures de bumps.js) ; un bord
// qu'aucun corps ne passe ferme la case qui porte le plus de l'objet. Lu par town_solid.js (cases du monde), movables.js (objet
// déplacé), gfx_town.js (bosses de rendu : footRects) et obj_use.js (assise). Bâtiments, murs, clôtures : par cases entières.
import { FOOT_DATA, FOOT_MASK } from './foot_data.js';

// body : rayon du corps (m) ; stand : écart au centre de la case où il peut encore se tenir ; rects : bosses de rendu par objet au plus.
export const FOOTR = Object.freeze({ body: 0.3, stand: 0.7, rects: 8 });
const OBJ = /^(prop_|int_|market_stall|forge_anvil|forge_master|brazier|log_fallen|stump|statue|pillar|signpost|torch_wall|tombstone|woodpile|rubble|ore_|campfire|shrine|notice_board|moot_|rock_large|boat_|mill$)/;
const XONLY = /castle_wall|wall_wood|watchtower|fence|market_stall|prop_well|tomb|haystack|woodpile|prop_barrel|prop_crate|laundry|signpost|prop_lantern|stump|log_fallen|pillar_broken|palisade|int_bench|prop_cart|ore_|boat_row|ruin_wall|rubble|bush_0|crop_stage|prop_fresh/; // décors répétés : instances étirées en x seulement (gfx_town.js lit la même liste)
const C = 2, DEC = new Map();

// Fiche décodée d'une clé de modèle : { x0, x1, z0, z1, top, fill, seat, cols, rows, bits } ou null (bâtiment, mur, inconnu).
export function footOf(k) { return OBJ.test(k) ? footOf.any(k) : null; }
// Toute clé mesurée : arbres (le tronc), bâtiments, murs, remparts compris.
footOf.any = (k) => {
  if (DEC.has(k)) return DEC.get(k);
  const d = FOOT_DATA[k]; let f = null;
  if (d && d[1] > d[0]) {
    const [x0, x1, z0, z1, top, fill, seat, m, deck] = d, cols = Math.max(1, Math.round((x1 - x0) / FOOT_MASK)), rows = Math.max(1, Math.round((z1 - z0) / FOOT_MASK)), bits = new Uint8Array(cols * rows);
    for (let i = 0; i < bits.length; i++) bits[i] = (parseInt(m[i >> 2] || '0', 16) >> (i & 3)) & 1;
    f = Object.freeze({ x0, x1, z0, z1, top, fill, seat, cols, rows, bits, deck: deck || null }); // deck : tablier bas où l'on marche [h, x0, x1, z0, z1]
  }
  DEC.set(k, f); return f;
};
// Échelle en profondeur d'un objet étiré : gfx_town n'étire les décors instanciés qu'en largeur (sz = 1).
footOf.sz = (k, sx = 1) => (XONLY.test(k) ? 1 : sx);
footOf.batch = (k) => XONLY.test(k);
// Dehors, ce qu'on foule au lieu de le contourner, et sa forme (bumps.js) ; null : dur.
const SOFT = { log_fallen_01: 'log', boat_row: 'log', stump_01: 'flat', rubble_pile: 'dome', rock_large: 'dome' };
footOf.soft = (k) => SOFT[k] || (/^(mushroom|corpse)/.test(k) ? 'dome' : null);

// Ce qui est plein, en disques monde (m) [x, z, r, …] : l'objet k posé en (x, y) cases, tourné de rot (comme rotation.y), étiré sx, sz.
export function footDiscs(k, x, y, rot = 0, sx = 1, sz = footOf.sz(k, sx), out = []) { return discs(footOf(k), x, y, rot, sx, sz, out); }
footDiscs.any = (k, x, y, rot = 0, sx = 1, sz = sx, out = []) => discs(footOf.any(k), x, y, rot, sx, sz, out);
function discs(f, x, y, rot, sx, sz, out) {
  if (!f) return out;
  const cw = (f.x1 - f.x0) / f.cols, ch = (f.z1 - f.z0) / f.rows, c = Math.cos(rot), s = Math.sin(rot), r = 0.5 * Math.hypot(cw * sx, ch * sz);
  for (let j = 0; j < f.rows; j++) for (let i = 0; i < f.cols; i++) {
    if (!f.bits[j * f.cols + i]) continue;
    const lx = (f.x0 + (i + 0.5) * cw) * sx, lz = (f.z0 + (j + 0.5) * ch) * sz;
    out.push(x * C + lx * c + lz * s, y * C - lx * s + lz * c, r);
  }
  return out;
}

// Les pleins regroupés en quelques rectangles (repère du modèle, non étiré) : [x0, x1, z0, z1, …], au plus FOOTR.rects (bosses de rendu).
export function footRects(k) { return rects(footOf(k)); }
footRects.any = (k) => rects(footOf.any(k));
function rects(f) {
  if (!f) return [];
  const cw = (f.x1 - f.x0) / f.cols, ch = (f.z1 - f.z0) / f.rows, R = [];
  let prev = [];
  for (let j = 0; j < f.rows; j++) { // les plages pleines de chaque ligne (une arche en a deux : ses piles), fondues avec celles d'au-dessus quand elles sont pareilles
    const now = [];
    for (let i = 0; i < f.cols; i++) if (f.bits[j * f.cols + i]) {
      const a = i; while (i + 1 < f.cols && (f.bits[j * f.cols + i + 1] || (i + 2 < f.cols && f.bits[j * f.cols + i + 2]))) i++;
      const q = prev.find((r) => Math.abs(r[4] - a) <= 1 && Math.abs(r[5] - i) <= 1);
      if (q) { q[3] = j; q[4] = Math.min(q[4], a); q[5] = Math.max(q[5], i); now.push(q); } else { const r = [0, 0, j, j, a, i]; R.push(r); now.push(r); }
    }
    prev = now;
  }
  const area = (r) => (r[3] - r[2] + 1) * (r[5] - r[4] + 1), join = (p, q) => [0, 0, Math.min(p[2], q[2]), Math.max(p[3], q[3]), Math.min(p[4], q[4]), Math.max(p[5], q[5])];
  while (R.length > FOOTR.rects) { // trop de morceaux : on réunit les deux qui ajoutent le moins de vide
    let bi = 0, bj = 1, bw = 1e9; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const w = area(join(R[i], R[j])) - area(R[i]) - area(R[j]); if (w < bw) { bw = w; bi = i; bj = j; } }
    R[bi] = join(R[bi], R[bj]); R.splice(bj, 1);
  }
  const out = []; for (const q of R) out.push(f.x0 + q[4] * cw, f.x0 + (q[5] + 1) * cw, f.z0 + q[2] * ch, f.z0 + (q[3] + 1) * ch);
  return out;
}

// La case (cx, cy) avec ces pleins D : 0 libre ; 1 plus où se tenir debout ; sinon les bords qu'on n'atteint pas (2 : +x, 4 : -x, 8 : +y,
// 16 : -y). On se tient debout s'il reste une place à moins de FOOTR.stand du centre, et l'on part de là : un étal qui coupe la case en
// deux ferme le bord d'en face, même si ce bord est dégagé (on ne passe pas à travers).
const N = 21, SP = C / (N - 1), OK = new Uint8Array(N * N), Q = new Int16Array(N * N);
export function cellShut(D, cx, cy) {
  if (!D.length) return 0;
  const X = cx * C - 1, Z = cy * C - 1, st2 = FOOTR.stand * FOOTR.stand + 1e-6; OK.fill(1);
  for (let i = 0; i < D.length; i += 3) { // chaque plein efface les places trop proches pour un corps
    const x = D[i] - X, z = D[i + 1] - Z, m = FOOTR.body + D[i + 2], a = Math.max(0, Math.ceil((x - m) / SP)), b = Math.min(N - 1, Math.floor((x + m) / SP)), c = Math.max(0, Math.ceil((z - m) / SP)), d = Math.min(N - 1, Math.floor((z + m) / SP));
    for (let r = c; r <= d; r++) for (let q = a; q <= b; q++) { const dx = q * SP - x, dz = r * SP - z; if (dx * dx + dz * dz < m * m) OK[r * N + q] = 0; }
  }
  let s0 = -1, bd = 9; for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) if (OK[r * N + q]) { const dx = q * SP - 1, dz = r * SP - 1, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; s0 = r * N + q; } }
  if (s0 < 0 || bd > st2) return 1;
  let h = 0, t = 0, px = 0, nx = 0, pz = 0, nz = 0; Q[t++] = s0; OK[s0] = 2;
  while (h < t) { // de proche en proche, sans quitter la case
    const k = Q[h++], q = k % N, r = (k - q) / N, mid = (v) => v > 1 && v < N - 2;
    if (mid(r)) { if (q === N - 1) px++; else if (q === 0) nx++; } if (mid(q)) { if (r === N - 1) pz++; else if (r === 0) nz++; }
    if (q < N - 1 && OK[k + 1] === 1) { OK[k + 1] = 2; Q[t++] = k + 1; } if (q > 0 && OK[k - 1] === 1) { OK[k - 1] = 2; Q[t++] = k - 1; }
    if (r < N - 1 && OK[k + N] === 1) { OK[k + N] = 2; Q[t++] = k + N; } if (r > 0 && OK[k - N] === 1) { OK[k - N] = 2; Q[t++] = k - N; }
  }
  return (px ? 0 : 2) | (nx ? 0 : 4) | (pz ? 0 : 8) | (nz ? 0 : 16);
}
// Combien de pleins de D ont leur centre dans la case (cx, cy) : la part de l'objet qui y loge.
cellShut.share = (D, cx, cy) => { let n = 0; for (let i = 0; i < D.length; i += 3) if (Math.round(D[i] / C) === cx && Math.round(D[i + 1] / C) === cy) n++; return n; };
const gateway = (sh) => sh === 6 || sh === 24; // deux bords opposés fermés, les deux autres libres : une arche, une ruelle
// Ferme-t-elle la case ? Plus où se tenir debout, ou un bord fermé dont elle loge plus de pleins que la case d'en face (à égalité, la case
// du côté + ferme) ; there(nx, ny) : la part d'en face (par défaut, celle de D).
cellShut.close = (D, cx, cy, there) => {
  const sh = cellShut(D, cx, cy); if (sh <= 1) return sh === 1;
  const here = cellShut.share(D, cx, cy); if (!here || gateway(sh)) return false; // entre deux piles : c'est par là qu'on passe
  for (let b = 0; b < 4; b++) if (sh & (2 << b)) { const nx = cx + (b === 0 ? 1 : b === 1 ? -1 : 0), ny = cy + (b === 2 ? 1 : b === 3 ? -1 : 0), t = there ? there(nx, ny) : cellShut.share(D, nx, ny); if (t >= 0 && (here > t || (here === t && !(b & 1)) || gateway(cellShut(D, nx, ny)))) return true; }
  return false;
};
