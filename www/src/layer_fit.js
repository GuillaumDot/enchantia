// www/src/layer_fit.js — Couches d'habits sans traversée (pur). Au repos, chaque sommet d'une couche est rangé par rapport aux couches
// qui la couvrent : chaque pièce passe d'abord par-dessus celles qu'elle couvre (tabard sur la cuirasse, cape sur tout), puis ce qui
// perce encore rentre dessous (maille sous le tabard, gilet sous la cape) ; la peau rentre en dernier, cachée sous une pièce fermée. Rayons le long de la normale de
// repos contre les triangles de l'autre couche (grille) : écart, marge de mouvement, plafond par zone. gfx_layers.js applique.
// Les pièces sont à double paroi (8-30 mm) : le « dehors » d'un sommet n'est pas sa normale mais la direction depuis l'axe de l'os
// le plus proche (D, distance R) ; la poussée d'une pièce est lissée (max sur 2 cm) pour que ses deux parois bougent ensemble.
// Entrée : parts [{ key, P, D, R, I, Z }] (positions de repos, dehors, distance à l'axe, index, zone par sommet pour le corps) ;
// sortie : un Float32Array par part, la poussée vers l'axe (négative = vers le dehors).

const GAP = 0.006, CELL = 0.04, IN = 0.05, COVER = 0.12, RHO = 0.02;
const SOFT_CLOSED = /^(mail|gambeson|tunic|vest|robe|rags)$/, RIGID = /^(plate|pauldrons_leather|pauldrons_plate|greaves|kettle|nasal|horned)$/;
const LAYER = { body: 0, mail: 1, gambeson: 1, plate: 1, greaves: 1.5, gloves: 1.5, pauldrons_leather: 2.5, pauldrons_plate: 2.5,
  tunic: 2, vest: 2, robe: 2, rags: 2, apron: 2, tabard: 2, cloak: 3, cloak_fur: 3, hood: 3.5, cowl: 3.5, bandana: 3.5, cap: 3.5,
  skullcap: 3.5, straw: 3.5, fur: 3.5, kettle: 3.5, nasal: 3.5, horned: 3.5 };
// zones du corps : 0 torse, 1 tête, 2 bras, 3 jambe, 4 main — [marge de mouvement, profondeur cachée sous une pièce fermée, plafond]
export const ZONES = Object.freeze([[0.006, 0.03, 0.05], [0.004, 0, 0.03], [0.012, 0.02, 0.03], [0.02, 0.04, 0.06], [0.003, 0, 0.012]]);
const PIECE = [0.004, 0, 0.04], OUTCAP = 0.06;

export function layerOf(key) { // 'hm_robe_f' -> { l, rigid, closed, cloak } | null (cheveux, barbe, outils : hors des couches)
  const k = String(key || '').replace(/^hm_/, '').replace(/_f$/, ''), l = LAYER[k];
  return l === undefined ? null : { k, l, rigid: RIGID.test(k), closed: SOFT_CLOSED.test(k) || k === 'plate', cloak: l === 3 };
}

// S : segments du squelette (6 nombres chacun), SG : groupe de chaque segment, G : groupe de l'os dominant de chaque sommet (tronc,
// tête, bras G/D, jambe G/D) : le flanc sous un bras pendant se range sur le tronc, pas sur le bras. -> { D dehors unitaire, R }.
export function axisOf(P, S, SG, G) {
  const n = P.length / 3, D = new Float32Array(n * 3), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let best = 1e9, bx = 0, by = 0, bz = 0;
    for (let s = 0; s < S.length; s += 6) {
      if (G && SG[s / 6] !== G[i]) continue;
      const ax = S[s], ay = S[s + 1], az = S[s + 2], ux = S[s + 3] - ax, uy = S[s + 4] - ay, uz = S[s + 5] - az, l2 = ux * ux + uy * uy + uz * uz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / l2)) : 0, cx = ax + ux * t, cy = ay + uy * t, cz = az + uz * t, d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
      if (d < best) { best = d; bx = cx; by = cy; bz = cz; }
    }
    const r = Math.sqrt(best) || 1e-6; R[i] = r; D[i * 3] = (x - bx) / r; D[i * 3 + 1] = (y - by) / r; D[i * 3 + 2] = (z - bz) / r;
  }
  return { D, R };
}

function gridOf(P, I) { // triangles de la part (positions courantes) et grille de cellules
  const n = I ? I.length / 3 : P.length / 9, T = new Float32Array(n * 9), G = new Map();
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) { const i = I ? I[t * 3 + k] : t * 3 + k; T[t * 9 + k * 3] = P[i * 3]; T[t * 9 + k * 3 + 1] = P[i * 3 + 1]; T[t * 9 + k * 3 + 2] = P[i * 3 + 2]; }
    const o = t * 9; let a0 = 1e9, b0 = 1e9, c0 = 1e9, a1 = -1e9, b1 = -1e9, c1 = -1e9;
    for (let k = 0; k < 3; k++) { const x = T[o + k * 3] / CELL, y = T[o + k * 3 + 1] / CELL, z = T[o + k * 3 + 2] / CELL; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); c0 = Math.min(c0, z); c1 = Math.max(c1, z); }
    for (let a = Math.floor(a0); a <= Math.floor(a1); a++) for (let b = Math.floor(b0); b <= Math.floor(b1); b++) for (let c = Math.floor(c0); c <= Math.floor(c1); c++) {
      const key = (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512); let l = G.get(key); if (!l) G.set(key, (l = [])); l.push(t);
    }
  }
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  return { T, G, box: [x0, y0, z0, x1, y1, z1], seen: new Int32Array(n), ray: 0 };
}

// Ce qu'il faut au sommet o (dehors n, à r de l'axe) face à la part B : dir = +1 B est dehors (on rentre), -1 B est dedans (on sort).
// Le rayon va de l'autre côté jusqu'à IN (jamais au-delà de l'axe : la paroi d'en face d'un manchon n'est pas une traversée).
// Retour { need, hit } : need = poussée (m) ; hit = distance de B du bon côté (couverture), Infinity sinon.
const R = { need: 0, hit: Infinity };
function probe(B, ox, oy, oz, nx, ny, nz, r, dir, m, out) {
  R.need = 0; R.hit = Infinity;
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
      if (d >= 0) { R.need = Math.max(R.need, GAP + m - d); R.hit = Math.min(R.hit, d); } else R.need = Math.max(R.need, -d + GAP + m); // du bon côté : l'écart ; de l'autre : la traverser
    }
  }
  return R;
}

function spread(P, need) { // max sur RHO autour de chaque sommet : les deux parois d'une pièce bougent d'un bloc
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

// parts : [{ key, P, D, R, I, Z }] ; Z (corps) : zone par sommet (0-4). Retour : Float32Array de poussée par part (même ordre).
export function fitLayers(parts) {
  const L = parts.map((p) => (p.key === 'body' ? { k: 'body', l: 0, rigid: false, closed: false, cloak: false } : layerOf(p.key)));
  const cur = parts.map((p) => Float32Array.from(p.P)), push = parts.map((p) => new Float32Array(p.P.length / 3)), grids = [];
  const grid = (j) => grids[j] || (grids[j] = gridOf(cur[j], parts[j].I));
  const move = (j, need, sgn) => { // applique (sgn +1 : vers l'axe), lissé sur une pièce, et invalide la grille de la part
    const N = parts[j].D, C = cur[j], Pu = push[j];
    if (L[j].k !== 'body') need = spread(C, need);
    for (let i = 0; i < need.length; i++) if (need[i] > 0) { const a = need[i] * sgn; Pu[i] += a; C[i * 3] -= N[i * 3] * a; C[i * 3 + 1] -= N[i * 3 + 1] * a; C[i * 3 + 2] -= N[i * 3 + 2] * a; }
    grids[j] = null;
  };
  const order = parts.map((_, j) => j).filter((j) => L[j]).sort((a, b) => L[a].l - L[b].l);
  for (const j of order) { // 1. vers le dehors, de l'intérieur vers l'extérieur : par-dessus une pièce rigide ; pièce rigide ou ouverte (tabard,
    if (L[j].k === 'body') continue; // tablier, cape) par-dessus tout. Une pièce fermée sur une étoffe ne gonfle pas : son flanc irait dans le bras
    const under = order.filter((a) => L[a].l < L[j].l && L[a].k !== 'body' && (L[a].rigid || L[j].rigid || !L[j].closed)); if (!under.length) continue;
    const P = cur[j], N = parts[j].D, Rr = parts[j].R, need = new Float32Array(P.length / 3);
    for (const a of under) { const B = grid(a); for (let i = 0; i < need.length; i++) need[i] = Math.max(need[i], probe(B, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Rr[i], -1, PIECE[0], 0).need); }
    for (let i = 0; i < need.length; i++) need[i] = Math.min(need[i], OUTCAP);
    move(j, need, -1);
  }
  for (const j of [...order].reverse()) { // 2. vers le dedans : chaque couche sous celles qui la couvrent, le corps en dernier
    const me = L[j], body = me.k === 'body', over = order.filter((b) => L[b].l > me.l); if (!over.length) continue; // les pointes qui percent encore les faces du dessus
    const P = cur[j], N = parts[j].D, Rr = parts[j].R, Z = parts[j].Z, need = new Float32Array(P.length / 3);
    for (let i = 0; i < need.length; i++) {
      const z = body ? ZONES[Z ? Z[i] : 0] || ZONES[0] : PIECE; let v = 0;
      for (const b of over) {
        const r = probe(grid(b), P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Rr[i], 1, z[0], z[1] && L[b].closed ? COVER : 0);
        v = Math.max(v, r.need, z[1] && L[b].closed && r.hit <= COVER ? z[1] : 0);
      }
      need[i] = Math.min(v, z[2]);
    }
    move(j, need, 1);
  }
  return push;
}
