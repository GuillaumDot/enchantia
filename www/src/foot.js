// www/src/foot.js — L'emprise vraie des objets posés (pur : ni rendu, ni page, ni aléa). La simulation range tout par cases de 2 m ;
// un objet, lui, a la taille de son modèle (foot_data.js, mesuré sur les triangles par tools/foot.mjs) : une lanterne de 24 cm ne
// ferme plus une case entière, un étal de 3,3 m ou une charrette de 3,2 m ferment ce qu'ils couvrent vraiment, à 20 cm près.
// Une case reste praticable s'il y reste où tenir debout près de son centre (le corps s'y écarte : bosses dures de bumps.js) ; un bord
// qu'aucun corps ne passe ferme la case qui porte le plus de l'objet. Lu par town_solid.js (cases du monde), movables.js (objet
// déplacé), gfx_town.js (bosses de rendu : footRects) et obj_use.js (assise). Bâtiments, murs, clôtures : par cases entières.
import { FOOT_DATA, FOOT_MASK } from './foot_data.js';

// body : rayon du corps (m) ; stand : écart au centre de la case où il peut encore se tenir ; step : pas des essais ; edge : pas sur un bord.
export const FOOTR = Object.freeze({ body: 0.3, stand: 0.7, step: 0.14, edge: 0.1, rects: 6 });
const OBJ = /^(prop_|int_|market_stall|forge_anvil|forge_master|brazier|log_fallen|stump|statue|pillar|signpost|torch_wall|tombstone|woodpile|rubble|ore_|campfire|shrine|notice_board|rock_large|boat_|mill$)/;
const XONLY = /market_stall|prop_well|tomb|woodpile|prop_barrel|prop_crate|signpost|prop_lantern|stump|log_fallen|pillar_broken|int_bench|prop_cart|ore_|boat_row|rubble/; // gfx_town BATCH : instances étirées en x seulement
const C = 2, DEC = new Map();

// Fiche décodée d'une clé de modèle : { x0, x1, z0, z1, top, fill, seat, cols, rows, bits } ou null (bâtiment, mur, inconnu).
export function footOf(k) {
  if (DEC.has(k)) return DEC.get(k);
  const d = OBJ.test(k) && FOOT_DATA[k]; let f = null;
  if (d && d[1] > d[0]) {
    const [x0, x1, z0, z1, top, fill, seat, m] = d, cols = Math.max(1, Math.round((x1 - x0) / FOOT_MASK)), rows = Math.max(1, Math.round((z1 - z0) / FOOT_MASK)), bits = new Uint8Array(cols * rows);
    for (let i = 0; i < bits.length; i++) bits[i] = (parseInt(m[i >> 2] || '0', 16) >> (i & 3)) & 1;
    f = Object.freeze({ x0, x1, z0, z1, top, fill, seat, cols, rows, bits });
  }
  DEC.set(k, f); return f;
}
// Échelle en profondeur d'un objet étiré : gfx_town n'étire les décors instanciés qu'en largeur (sz = 1).
footOf.sz = (k, sx = 1) => (XONLY.test(k) ? 1 : sx);

// Ce qui est plein, en disques monde (m) [x, z, r, …] : l'objet k posé en (x, y) cases, tourné de rot (comme rotation.y), étiré sx, sz.
export function footDiscs(k, x, y, rot = 0, sx = 1, sz = footOf.sz(k, sx), out = []) {
  const f = footOf(k); if (!f) return out;
  const cw = (f.x1 - f.x0) / f.cols, ch = (f.z1 - f.z0) / f.rows, c = Math.cos(rot), s = Math.sin(rot), r = 0.5 * Math.hypot(cw * sx, ch * sz);
  for (let j = 0; j < f.rows; j++) for (let i = 0; i < f.cols; i++) {
    if (!f.bits[j * f.cols + i]) continue;
    const lx = (f.x0 + (i + 0.5) * cw) * sx, lz = (f.z0 + (j + 0.5) * ch) * sz;
    out.push(x * C + lx * c + lz * s, y * C - lx * s + lz * c, r);
  }
  return out;
}

// Les pleins regroupés en quelques rectangles (repère du modèle, non étiré) : [x0, x1, z0, z1, …], au plus FOOTR.rects (bosses de rendu).
export function footRects(k) {
  const f = footOf(k); if (!f) return [];
  const cw = (f.x1 - f.x0) / f.cols, ch = (f.z1 - f.z0) / f.rows, R = [];
  let prev = null;
  for (let j = 0; j < f.rows; j++) { // une bande par ligne (du premier au dernier plein), fondue avec la précédente si elle est pareille
    let a = -1, b = -1; for (let i = 0; i < f.cols; i++) if (f.bits[j * f.cols + i]) { if (a < 0) a = i; b = i; }
    if (a < 0) { prev = null; continue; }
    if (prev && Math.abs(prev[4] - a) <= 1 && Math.abs(prev[5] - b) <= 1) { prev[3] = j; prev[4] = Math.min(prev[4], a); prev[5] = Math.max(prev[5], b); continue; }
    prev = [0, 0, j, j, a, b]; R.push(prev);
  }
  while (R.length > FOOTR.rects) { // trop de bandes : on fond les deux voisines les plus étroites
    let best = 0, bw = 1e9; for (let i = 0; i + 1 < R.length; i++) { const w = (R[i][3] - R[i][2]) + (R[i + 1][3] - R[i + 1][2]); if (w < bw) { bw = w; best = i; } }
    const q = R[best], n = R.splice(best + 1, 1)[0]; q[3] = n[3]; q[4] = Math.min(q[4], n[4]); q[5] = Math.max(q[5], n[5]);
  }
  const out = []; for (const q of R) out.push(f.x0 + q[4] * cw, f.x0 + (q[5] + 1) * cw, f.z0 + q[2] * ch, f.z0 + (q[3] + 1) * ch);
  return out;
}

const free = (D, x, z) => { const b = FOOTR.body; for (let i = 0; i < D.length; i += 3) { const dx = x - D[i], dz = z - D[i + 1], m = b + D[i + 2]; if (dx * dx + dz * dz < m * m) return false; } return true; };
// La case (cx, cy) avec ces pleins D : 0 libre ; 1 plus où se tenir debout ; sinon les bords qu'aucun corps ne passe (2 : +x, 4 : -x,
// 8 : +y, 16 : -y). On se tient debout s'il reste une place à moins de FOOTR.stand du centre.
export function cellShut(D, cx, cy) {
  if (!D.length) return 0;
  const X = cx * C, Z = cy * C, st = FOOTR.stand, sp = FOOTR.step;
  let stand = free(D, X, Z);
  for (let r = sp; !stand && r <= st + 1e-6; r += sp) { const n = Math.max(6, Math.round(6.283 * r / sp)); for (let k = 0; k < n && !stand; k++) stand = free(D, X + r * Math.cos(6.283 * k / n), Z + r * Math.sin(6.283 * k / n)); }
  if (!stand) return 1;
  let shut = 0; const e = FOOTR.edge;
  for (let b = 0; b < 4; b++) {
    const ax = b < 2, sg = b & 1 ? -1 : 1; let run = 0, open = false;
    for (let t = -1 + e / 2; t < 1 && !open; t += e) { const x = ax ? X + sg : X + t * C / 2, z = ax ? Z + t * C / 2 : Z + sg; run = free(D, x, z) ? run + 1 : 0; open = run >= 2; }
    if (!open) shut |= 2 << b;
  }
  return shut;
}
// Combien de pleins de D ont leur centre dans la case (cx, cy) : la part de l'objet qui y loge.
cellShut.share = (D, cx, cy) => { let n = 0; for (let i = 0; i < D.length; i += 3) if (Math.round(D[i] / C) === cx && Math.round(D[i + 1] / C) === cy) n++; return n; };
// Ferme-t-elle la case ? Plus où se tenir debout, ou un bord fermé dont elle loge plus de pleins que la case d'en face (à égalité, la case
// du côté + ferme) ; there(nx, ny) : la part d'en face (par défaut, celle de D).
cellShut.close = (D, cx, cy, there) => {
  const sh = cellShut(D, cx, cy); if (sh <= 1) return sh === 1;
  const here = cellShut.share(D, cx, cy); if (!here) return false;
  for (let b = 0; b < 4; b++) if (sh & (2 << b)) { const nx = cx + (b === 0 ? 1 : b === 1 ? -1 : 0), ny = cy + (b === 2 ? 1 : b === 3 ? -1 : 0), t = there ? there(nx, ny) : cellShut.share(D, nx, ny); if (t >= 0 && (here > t || (here === t && !(b & 1)))) return true; }
  return false;
};
