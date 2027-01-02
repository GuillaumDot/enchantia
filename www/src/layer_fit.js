// www/src/layer_fit.js — Couches d'habits sans traversée (pur). Au repos, chaque sommet d'une couche est rangé par rapport aux couches
// qui la couvrent : 1. chaque pièce passe par-dessus celles qu'elle couvre (tabard sur la cuirasse, cape sur tout) ; 2. ce qui perce
// encore rentre dessous, la peau en dernier ; 3. (sauf quick) ce qui est couvert ET invisible du dehors (layer_cut.seenAt) se retire
// vers l'os, puis un solveur corrige les traversées qui se voient encore, du pas mesuré. Rayons le long du dehors contre les
// triangles de l'autre couche (grille) : écart, marge, plafond par zone. Les pièces sont à double paroi (8-30 mm) : le « dehors »
// d'un sommet est la direction depuis l'axe de l'os le plus proche (D, distance R) ; la poussée d'une pièce est lissée sur 2 cm.
// Entrée : parts [{ key, P, D, R, I, Z, G }] (positions de repos, dehors, distance à l'axe, index, zone du corps et groupe d'os par
// sommet) ; sortie : un Float32Array par part (poussée vers l'axe, négative = dehors), .rim, .cov, .left. layer_job.js appelle.
import { cutGrid, seenAt, deepOf } from './layer_cut.js';

const GAP = 0.006, CELL = 0.04, IN = 0.05, COVER = 0.12;
const SOFT_CLOSED = /^(mail|gambeson|tunic|vest|robe|gown|surcot|doublet|smock|habit|rags|leather|hide|scale|brigandine)$/, RIGID = /^(plate|pauldrons_leather|pauldrons_plate|greaves|kettle|nasal|horned|bascinet|greathelm|skullcap)$/;
const LAYER = { body: 0, mail: 1, gambeson: 1, plate: 1, leather: 1, hide: 1, scale: 1, brigandine: 1, greaves: 1.5, gloves: 1.5, pauldrons_leather: 2.5, pauldrons_plate: 2.5,
  tunic: 2, vest: 2, robe: 2, rags: 2, gown: 2, surcot: 2, coat: 2, doublet: 2, smock: 2, habit: 2, apron: 2.2, tabard: 2, cloak: 3, cloak_fur: 3, shawl: 3, capelet: 3, hood: 3.5, cowl: 3.5, bandana: 3.5, cap: 3.5,
  skullcap: 3.5, straw: 3.5, fur: 3.5, kettle: 3.5, nasal: 3.5, horned: 3.5, coif: 3.5, bascinet: 3.5, greathelm: 3.5, veil: 3.5, biggin: 3.5, chaperon: 3.5, felt: 3.5, tuque: 3.5 };
// zones du corps : 0 torse, 1 tête, 2 bras, 3 jambe, 4 main — [marge de mouvement, profondeur cachée sous une pièce fermée, plafond]
// puis portée de la couverture : au-delà, la pièce ne cache pas (jambes : la jupe d'une robe pend loin du mollet ; main : le gantelet)
export const ZONES = Object.freeze([[0.006, 0.03, 0.05, 0.12], [0.004, 0, 0.03, 0], [0.012, 0.02, 0.03, 0.12], [0.02, 0.04, 0.06, 0.3], [0.003, 0, 0.012, 0.05]]);
const PIECE = [0.004, 0, 0.04, 0.05], OUTCAP = 0.06, STEP = 0.006, LEAP = 0.012, ITER = 6, PANEL = 0.012, SHRINK = 0.5; // PANEL : marge d'un pan ouvert ou d'une plaque posés sur une pièce (leurs grandes facettes coupent la courbe du dessous)

export function layerOf(key) { // 'hm_robe_f' -> { l, rigid, closed, cloak } | null (barbe, outils : hors des couches)
  const k = String(key || '').replace(/^hm_/, '').replace(/_f$/, ''), l = /^hair_/.test(k) ? 3.4 : LAYER[k]; // cheveux : sur les habits et la cape, sous la coiffe
  return l === undefined ? null : { k, l, rigid: RIGID.test(k), closed: SOFT_CLOSED.test(k) || k === 'plate', cloak: l === 3 };
}

// S : segments du squelette (6 nombres chacun), SG : groupe de chaque segment, G : groupe de l'os dominant de chaque sommet (tronc,
// tête, bras G/D, jambe G/D) : le flanc sous un bras pendant se range sur le tronc, pas sur le bras. -> { D dehors unitaire, R }.
export function axisOf(P, S, SG, G) {
  const n = P.length / 3, D = new Float32Array(n * 3), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { // dehors = moyenne des directions depuis chaque segment du groupe, pondérée en 1/d⁴ : continue au creux
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let best = 1e9, sx = 0, sy = 0, sz = 0; // du cou, entre l'axe du tronc et celui de l'épaule
    for (let s = 0; s < S.length; s += 6) {
      if (G && SG[s / 6] !== G[i]) continue;
      const ax = S[s], ay = S[s + 1], az = S[s + 2], ux = S[s + 3] - ax, uy = S[s + 4] - ay, uz = S[s + 5] - az, l2 = ux * ux + uy * uy + uz * uz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / l2)) : 0, cx = x - ax - ux * t, cy = y - ay - uy * t, cz = z - az - uz * t, d = cx * cx + cy * cy + cz * cz, w = 1 / ((d + 1e-6) * (d + 1e-6) * Math.sqrt(d + 1e-6));
      if (d < best) best = d; sx += cx * w; sy += cy * w; sz += cz * w;
    }
    const r = Math.sqrt(best) || 1e-6, l = Math.hypot(sx, sy, sz) || 1; R[i] = r; D[i * 3] = sx / l; D[i * 3 + 1] = sy / l; D[i * 3 + 2] = sz / l;
  }
  return { D, R };
}

function gridOf(P, I, VG) { // triangles de la part (positions courantes), leur groupe d'os et grille de cellules
  const n = I ? I.length / 3 : P.length / 9, T = new Float32Array(n * 9), G = new Map(), TG = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    if (VG) TG[t] = VG[I ? I[t * 3] : t * 3];
    for (let k = 0; k < 3; k++) { const i = I ? I[t * 3 + k] : t * 3 + k; T[t * 9 + k * 3] = P[i * 3]; T[t * 9 + k * 3 + 1] = P[i * 3 + 1]; T[t * 9 + k * 3 + 2] = P[i * 3 + 2]; }
    const o = t * 9; let a0 = 1e9, b0 = 1e9, c0 = 1e9, a1 = -1e9, b1 = -1e9, c1 = -1e9;
    for (let k = 0; k < 3; k++) { const x = T[o + k * 3] / CELL, y = T[o + k * 3 + 1] / CELL, z = T[o + k * 3 + 2] / CELL; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); c0 = Math.min(c0, z); c1 = Math.max(c1, z); }
    for (let a = Math.floor(a0); a <= Math.floor(a1); a++) for (let b = Math.floor(b0); b <= Math.floor(b1); b++) for (let c = Math.floor(c0); c <= Math.floor(c1); c++) {
      const key = (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512); let l = G.get(key); if (!l) G.set(key, (l = [])); l.push(t);
    }
  }
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  return { T, G, I, TG, box: [x0, y0, z0, x1, y1, z1], seen: new Int32Array(n), ray: 0 };
}

// Ce qu'il faut au sommet o (dehors n, à r de l'axe) face à la part B : dir = +1 B est dehors (on rentre), -1 B est dedans (on sort).
// Le rayon va de l'autre côté jusqu'à IN (jamais au-delà de l'axe : la paroi d'en face d'un manchon n'est pas une traversée).
// Retour { need, hit, cut } : need = poussée (m) ; hit = distance de B du bon côté (couverture), Infinity sinon ; cut = B est de
// l'autre côté (le sommet la perce). gm : groupes d'os de B qui comptent pour hit et cut (bits ; 0 = tous) : un bras ne se cache
// pas derrière le flanc, il s'en écartera.
const R = { need: 0, hit: Infinity, cut: 0 };
function probe(B, ox, oy, oz, nx, ny, nz, r, dir, m, out, gm) {
  R.need = 0; R.hit = Infinity; R.cut = 0;
  const dx = nx * dir, dy = ny * dir, dz = nz * dir, lo = dir > 0 ? -Math.min(IN, r * 0.85) : -IN, hi = dir > 0 ? Math.max(GAP + m, out) : Math.min(Math.max(GAP + m, out), r * 0.85), bx = B.box, pad = Math.max(IN, hi);
  if (ox < bx[0] - pad || ox > bx[3] + pad || oy < bx[1] - pad || oy > bx[4] + pad || oz < bx[2] - pad || oz > bx[5] + pad) return R;
  const id = ++B.ray, T = B.T, steps = Math.ceil((hi - lo) / (CELL * 0.5));
  for (let s = 0; s <= steps; s++) {
    const t = lo + ((hi - lo) * s) / steps, key = (Math.floor((ox + dx * t) / CELL) + 512) * 1048576 + (Math.floor((oy + dy * t) / CELL) + 512) * 1024 + (Math.floor((oz + dz * t) / CELL) + 512);
    const l = B.G.get(key); if (!l) continue;
    for (const tr of l) {
      if (B.seen[tr] === id) continue; B.seen[tr] = id;
      const o = tr * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], e1x = T[o + 3] - ax, e1y = T[o + 4] - ay, e1z = T[o + 5] - az, e2x = T[o + 6] - ax, e2y = T[o + 7] - ay, e2z = T[o + 8] - az;
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) * inv; if (d < lo || d > hi) continue;
      const ok = !gm || (gm >> B.TG[tr]) & 1;
      if (d >= 0) { R.need = Math.max(R.need, GAP + m - d); if (ok) R.hit = Math.min(R.hit, d); } else { R.need = Math.max(R.need, -d + GAP + m); if (ok) R.cut = 1; } // du bon côté : l'écart ; de l'autre : la traverser
    }
  }
  return R;
}

function spread(P, need, RHO = 0.02) { // max sur RHO autour de chaque sommet : les deux parois d'une pièce bougent d'un bloc
  const G = new Map(), k = (x, y, z) => (Math.floor(x / RHO) + 512) * 1048576 + (Math.floor(y / RHO) + 512) * 1024 + (Math.floor(z / RHO) + 512), out = Float32Array.from(need);
  for (let i = 0; i < need.length; i++) if (need[i] > 0) { const c = k(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let l = G.get(c); if (!l) G.set(c, (l = [])); l.push(i); }
  if (!G.size) return out;
  for (let i = 0; i < need.length; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = G.get(k(x + a * RHO, y + b * RHO, z + c * RHO)); if (l) for (const j of l) if (need[j] > out[i] && (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2 < RHO * RHO) out[i] = need[j];
    }
  }
  return out;
}

// Arêtes de la part A (positions PA, index IA) qui percent un triangle de la grille B : fn(i1, i2, triangle de B, x, y, z du point).
function pierce(PA, IA, B, fn) {
  const seen = new Set(), n = PA.length / 3, bx = B.box, T = B.T;
  for (let t = 0; t < IA.length; t += 3) for (let e = 0; e < 3; e++) {
    const i1 = IA[t + e], i2 = IA[t + ((e + 1) % 3)], k = i1 < i2 ? i1 * n + i2 : i2 * n + i1; if (seen.has(k)) continue; seen.add(k);
    const px = PA[i1 * 3], py = PA[i1 * 3 + 1], pz = PA[i1 * 3 + 2], dx = PA[i2 * 3] - px, dy = PA[i2 * 3 + 1] - py, dz = PA[i2 * 3 + 2] - pz;
    const x0 = Math.min(px, px + dx), x1 = Math.max(px, px + dx), y0 = Math.min(py, py + dy), y1 = Math.max(py, py + dy), z0 = Math.min(pz, pz + dz), z1 = Math.max(pz, pz + dz);
    if (x1 < bx[0] || x0 > bx[3] || y1 < bx[1] || y0 > bx[4] || z1 < bx[2] || z0 > bx[5]) continue;
    const id = ++B.ray;
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(y0 / CELL); b <= Math.floor(y1 / CELL); b++) for (let c = Math.floor(z0 / CELL); c <= Math.floor(z1 / CELL); c++) {
      const l = B.G.get((a + 512) * 1048576 + (b + 512) * 1024 + (c + 512)); if (!l) continue;
      for (const tr of l) {
        if (B.seen[tr] === id) continue; B.seen[tr] = id;
        const o = tr * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], e1x = T[o + 3] - ax, e1y = T[o + 4] - ay, e1z = T[o + 5] - az, e2x = T[o + 6] - ax, e2y = T[o + 7] - ay, e2z = T[o + 8] - az;
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-14 && det < 1e-14) continue;
        const inv = 1 / det, sx = px - ax, sy = py - ay, sz = pz - az, u = (sx * hx + sy * hy + sz * hz) * inv; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv; if (d > 0.002 && d < 0.998) fn(i1, i2, tr, px + dx * d, py + dy * d, pz + dz * d);
      }
    }
  }
}

// Qui peut cacher un sommet du groupe g (dehors dx, position x) : tronc et tête l'un l'autre ; un bras lui-même, et le tronc sauf
// du côté qui regarde le flanc ; une jambe le tronc et les jambes (la jupe). Bits des groupes de gfx_layers.
const maskOf = (g, dx, x) => (g < 2 ? 3 : g < 4 ? (1 << g) | (dx * (x < 0 ? -1 : 1) > -0.3 ? 1 : 0) : 49);
const ARMPIT = 0.16; // sous l'épaule, le dedans du bras passe l'emmanchure : couture (jamais ôté : le bras se lèvera)

// parts : [{ key, P, D, R, I, Z, G }] ; Z (corps) : zone par sommet (0-4). Retour : Float32Array de poussée par part (même ordre) ;
// .rim : Uint8Array par part, sommets sous une pièce fermée ou rigide (le bord de ce qu'elle couvre est une couture) ; .cov : ceux
// qu'on ne voit pas du tout (leur cœur est retiré vers l'os) ; .left : traversées visibles qui restent au repos.
export function fitLayers(parts, yArm = 9, quick = 0) {
  const L = parts.map((p) => (p.key === 'body' ? { k: 'body', l: 0, rigid: false, closed: false, cloak: false } : layerOf(p.key)));
  const cur = parts.map((p) => Float32Array.from(p.P)), push = parts.map((p) => new Float32Array(p.P.length / 3)), cov = parts.map((p) => new Uint8Array(p.P.length / 3)), grids = [];
  const IX = parts.map((p) => p.I), grid = (j) => grids[j] || (grids[j] = gridOf(cur[j], IX[j], parts[j].G));
  const move = (j, need, sgn, raw) => { // applique (sgn +1 : vers l'axe), lissé sur une pièce (sauf raw), et invalide la grille de la part
    const N = parts[j].D, C = cur[j], Pu = push[j];
    if (L[j].k !== 'body' && !raw) need = spread(C, need, L[j].k === 'hair_braid' ? 0.045 : 0.02); // la tresse : d'un bloc sur toute son épaisseur
    for (let i = 0; i < need.length; i++) if (need[i] > 0) { const a = need[i] * sgn; Pu[i] += a; C[i * 3] -= N[i * 3] * a; C[i * 3 + 1] -= N[i * 3 + 1] * a; C[i * 3 + 2] -= N[i * 3 + 2] * a; }
    grids[j] = null;
  };
  const order = parts.map((_, j) => j).filter((j) => L[j]).sort((a, b) => L[a].l - L[b].l);
  for (const j of order) { // 1. vers le dehors, de l'intérieur vers l'extérieur : par-dessus une pièce rigide ; pièce rigide ou ouverte (tabard,
    if (L[j].k === 'body') continue; // tablier, cape) par-dessus tout. Une pièce fermée sur une étoffe ne gonfle pas : son flanc irait dans le bras
    const under = order.filter((a) => L[a].l < L[j].l && L[a].k !== 'body' && (L[a].rigid || L[j].rigid || !L[j].closed)); if (!under.length) continue;
    const P = cur[j], N = parts[j].D, Rr = parts[j].R, need = new Float32Array(P.length / 3);
    for (const a of under) { const B = grid(a), m = L[j].closed ? PIECE[0] : PANEL; for (let i = 0; i < need.length; i++) need[i] = Math.max(need[i], probe(B, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Rr[i], -1, m, 0).need); }
    for (let i = 0; i < need.length; i++) need[i] = Math.min(need[i], OUTCAP);
    move(j, need, -1);
  }
  for (const j of [...order].reverse()) { // 2. vers le dedans : chaque couche sous celles qui la couvrent, le corps en dernier
    const me = L[j], body = me.k === 'body', over = order.filter((b) => L[b].l > me.l); if (!over.length) continue; // les pointes qui percent encore les faces du dessus
    const P = cur[j], N = parts[j].D, Rr = parts[j].R, Z = parts[j].Z, need = new Float32Array(P.length / 3);
    for (let i = 0; i < need.length; i++) {
      const z = body ? ZONES[Z ? Z[i] : 0] || ZONES[0] : PIECE, gm = parts[j].G ? maskOf(parts[j].G[i], N[i * 3], P[i * 3]) : 0; let v = 0;
      for (const b of over) {
        const hides = z[3] > 0 && (L[b].closed || L[b].rigid), r = probe(grid(b), P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Rr[i], 1, z[0], hides ? z[3] : 0, gm);
        v = Math.max(v, r.need, z[1] && L[b].closed && r.hit <= COVER ? z[1] : 0);
        if (hides) { if (body && Z && Z[i] === 4) { if (r.cut || r.hit <= z[3]) cov[j][i] = 3; } else if (r.cut) cov[j][i] = 2; else if (r.hit <= z[3] && !cov[j][i]) cov[j][i] = 1; } // 1 : sous une pièce fermée ou rigide ; 2 : pointe qui la perce ; 3 : couture seule (une main ne s'ôte jamais)
        if (hides && !cov[j][i] && gm && gm < 16 && P[i * 3 + 1] > yArm - ARMPIT) { const q = probe(grid(b), P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Rr[i], 1, z[0], z[3], gm | 13); if (q.cut || q.hit <= z[3]) cov[j][i] = 3; }
      }
      need[i] = Math.min(v, z[2]);
    }
    move(j, need, 1);
  }
  // 3. au repos, plus une arête ne perce un triangle d'une autre couche là où ça se voit (layer_cut.seenAt ; ce qui est caché n'existe
  // plus, son bord est une couture) : tant qu'il en reste, le dessous rentre d'un cran — ou le dessus sort, si c'est un pan ouvert
  // ou une cape, si le dessous est rigide ou déjà au plafond.
  const rim = cov.map((C) => Uint8Array.from(C)); // sous la pièce, vu ou non : le bord de ce qu'elle couvre est une couture, pas une traversée
  if (quick) { push.cov = cov.map((C) => new Uint8Array(C.length)); push.rim = rim; push.left = -1; return push; } // rangement rapide : le reste se calcule hors du fil du jeu (layer_job.js)
  let see = cutGrid(order.map((j) => grid(j).T)); // caché pour de bon : dessous ET invisible du dehors (une cuirasse sous une spalière se voit par en bas)
  for (const j of order) { // les rayons ne partent que du bord de ce qui se voit, de proche en proche (et d'un sommet sur 6, pour une trouée isolée)
    const C = cov[j], P = cur[j], N = parts[j].D, I = IX[j], n = C.length; if (!C.some((v) => v)) continue;
    const st = Uint8Array.from(C, (v) => (v === 1 ? 0 : v === 2 ? 2 : 1)), ray = (i) => (st[i] = seenAt(see, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) ? 1 : 2) === 1; // 0 à voir, 1 se voit, 2 caché
    for (let i = 0; i < n; i += I ? 6 : 1) if (!st[i]) ray(i);
    for (let ch = I ? 1 : 0; ch;) { ch = 0; for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (st[a] === 1 || st[b] === 1 || st[c] === 1) { if (!st[a] && ray(a)) ch = 1; if (!st[b] && ray(b)) ch = 1; if (!st[c] && ray(c)) ch = 1; } } }
    for (let i = 0; i < n; i++) if (C[i]) C[i] = st[i] !== 1 ? 1 : 0;
  }
  for (const j of order) { // ce qui est caché se retire vers l'os, d'autant plus qu'il est loin du bord (à mi-chemin au cœur) : il ne percera plus l'étoffe, dans aucune pose, et rien ne manque si elle glisse
    const C = cov[j]; if (C.indexOf(1) < 0) continue; const dp = deepOf(IX[j], C, C.length), Rr = parts[j].R, need = new Float32Array(C.length); let any = 0;
    for (let i = 0; i < C.length; i++) if (dp[i] > 1) { const t = Math.min(SHRINK * Rr[i], Rr[i] - 0.01) * (dp[i] - 1) * 0.5 - push[j][i]; if (t > 0) { need[i] = t; any = 1; } }
    if (any) move(j, need, 1, 1);
  }
  const cap = (j, i) => (L[j].k === 'body' ? (ZONES[parts[j].Z ? parts[j].Z[i] : 0] || ZONES[0])[2] : PIECE[2]), tri = (G, t) => [G.I[t * 3], G.I[t * 3 + 1], G.I[t * 3 + 2]];
  let left = 0, best = null, dirty = null; const cnt = new Map(); // dirty : parts bougées à la passe d'avant (les autres paires gardent leur compte)
  const over = (pe, e, pt, t) => { // ce dont chaque sommet e (part pe) dépasse le plan du triangle t (part pt) le long de son dehors (> 0 : dehors ; NaN : rasant)
    const C = cur[pt], P = cur[pe], D = parts[pe].D, a = t[0] * 3, b = t[1] * 3, c = t[2] * 3, ux = C[b] - C[a], uy = C[b + 1] - C[a + 1], uz = C[b + 2] - C[a + 2], vx = C[c] - C[a], vy = C[c + 1] - C[a + 1], vz = C[c + 2] - C[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    return e.map((i) => { const dn = D[i * 3] * nx + D[i * 3 + 1] * ny + D[i * 3 + 2] * nz, h = (P[i * 3] - C[a]) * nx + (P[i * 3 + 1] - C[a + 1]) * ny + (P[i * 3 + 2] - C[a + 2]) * nz; return Math.abs(dn) < 0.25 * Math.hypot(nx, ny, nz) ? NaN : h / dn; });
  };
  const amt = (v) => Math.min(LEAP, Math.max(STEP, (v !== v ? 0 : v) + GAP));
  for (let it = 0; it <= ITER; it++) {
    const inn = [], out = []; left = 0; see = cutGrid(order.map((j) => grid(j).T));
    const fix = (a, lo, b, up, x, y, z) => { // a dessous (sommets lo), b dessus (sommets up), point du croisement : l'arête de l'un perce un triangle de l'autre
      for (const i of lo) if (rim[a][i]) return; for (const i of up) if (rim[b][i]) return; if (!seenAt(see, x, y, z)) return;
      left++; if (it === ITER) return;
      const first = L[a].rigid || (L[a].k !== 'body' && (L[b].rigid || !L[b].closed)), I = inn[a] || (inn[a] = new Float32Array(push[a].length)), O = out[b] || (out[b] = new Float32Array(push[b].length));
      const el = lo.length === 2, s = el ? over(a, lo, b, up) : over(b, up, a, lo), worst = amt(Math.max(...s.map((v) => (v !== v ? 0 : el ? v : -v)))); // du pas qu'il faut, pas d'un cran fixe
      const down = () => { let n = 0; if (!L[a].rigid) lo.forEach((i, k) => { const d = el ? (s[k] !== s[k] || s[k] > -GAP ? amt(s[k]) : 0) : worst, room = cap(a, i) - push[a][i]; if (d > 0 && room >= STEP) { I[i] = Math.max(I[i], Math.min(d, room)); n++; } }); return n; };
      const up2 = () => { let n = 0; up.forEach((i, k) => { const d = el ? worst : s[k] !== s[k] || s[k] < GAP ? amt(-s[k]) : 0, room = OUTCAP + push[b][i]; if (d > 0 && room >= STEP) { O[i] = Math.max(O[i], Math.min(d, room)); n++; } }); return n; };
      if (first ? !up2() : !down()) first ? down() : up2();
    };
    for (const a of order) for (const b of order) {
      if (L[b].l <= L[a].l) continue; const k = a * 64 + b, l0 = left; if (dirty && !dirty.has(a) && !dirty.has(b)) { left += cnt.get(k) || 0; continue; }
      cnt.set(k, 0); const A = grid(a), B = grid(b), p = A.box, q = B.box; if (p[0] > q[3] || q[0] > p[3] || p[1] > q[4] || q[1] > p[4] || p[2] > q[5] || q[2] > p[5]) continue;
      pierce(cur[a], IX[a], B, (i1, i2, t, x, y, z) => fix(a, [i1, i2], b, tri(B, t), x, y, z)); pierce(cur[b], IX[b], A, (i1, i2, t, x, y, z) => fix(a, tri(A, t), b, [i1, i2], x, y, z)); cnt.set(k, left - l0);
    }
    const worse = best && left >= best.left; if (!worse) best = { left, push: push.map((u) => Float32Array.from(u)) }; // le meilleur état est gardé ; on s'arrête dès qu'une passe n'avance plus
    if (!left || it === ITER || worse) break;
    dirty = new Set(); for (const j of order) { if (inn[j]) { move(j, inn[j], 1); dirty.add(j); } if (out[j]) { move(j, out[j], -1); dirty.add(j); } }
  }
  if (best && best.left < left) { push.forEach((u, j) => u.set(best.push[j])); left = best.left; }
  push.cov = cov; push.rim = rim; push.left = left; return push;
}
