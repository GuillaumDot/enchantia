// www/src/layer_cut.js — Ce qui se voit du dehors (pur). Deux matières ne « se traversent » aux yeux du joueur que là où leur
// croisement se voit : sous une étoffe fermée, dans l'épaisseur d'une manche emboîtée dans le buste, la peau et les doublures se
// croisent forcément et personne ne le voit. cutGrid range tous les triangles dessinés d'un personnage dans une grille ; seenAt dit
// si un point se voit depuis la hauteur des yeux ou d'au-dessus (jamais d'en dessous : la caméra du jeu ne passe pas sous les gens) :
// un rayon au moins, sur 25, part sans rien toucher. capsOf marque les « bouts » des volumes fermés que sont les pièces : fond de
// col, bout de manche, dessous d'ourlet, faces qui regardent le long du membre. Un cou qui sort d'un col, un poignet d'une manche,
// une jambe d'une robe passent par ces bouts : ce n'est pas une traversée. layer_fit.js s'en sert au repos (seules les traversées
// visibles se corrigent), tools/pw/clip.mjs en mouvement (la mesure). Aucune dépendance.

const CELL = 0.04, FAR = 0.6, EPS = 1e-4;
const DIRS = (() => { // 1 zénith, puis 8 à 55°, 8 à 25° et 8 à l'horizontale
  const d = [0, 1, 0];
  for (const [el, off] of [[55, 22.5], [25, 0], [0, 22.5]]) for (let k = 0; k < 8; k++) {
    const a = ((k * 45 + off) * Math.PI) / 180, e = (el * Math.PI) / 180; d.push(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  }
  return new Float32Array(d);
})();
const keyOf = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512);

// lists : tableaux de triangles (9 nombres par triangle, positions posées, même repère). -> grille { T, G, box, seen, ray }.
export function cutGrid(lists) {
  let n = 0; for (const l of lists) n += l.length;
  const T = new Float32Array(n), G = new Map(), box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let o = 0;
  for (const l of lists) { T.set(l, o); o += l.length; }
  for (let t = 0; t < n / 9; t++) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let k = 0; k < 3; k++) { const x = T[t * 9 + k * 3], y = T[t * 9 + k * 3 + 1], z = T[t * 9 + k * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (x0 < box[0]) box[0] = x0; if (y0 < box[1]) box[1] = y0; if (z0 < box[2]) box[2] = z0; if (x1 > box[3]) box[3] = x1; if (y1 > box[4]) box[4] = y1; if (z1 > box[5]) box[5] = z1;
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(y0 / CELL); b <= Math.floor(y1 / CELL); b++) for (let c = Math.floor(z0 / CELL); c <= Math.floor(z1 / CELL); c++) {
      const k = keyOf(a, b, c); let l = G.get(k); if (!l) G.set(k, (l = [])); l.push(t);
    }
  }
  return { T, G, box, seen: new Int32Array(n / 9), ray: 0 };
}

// Un rayon parti de o vers d (unitaire) touche-t-il un triangle avant FAR ? Parcours de la grille cellule par cellule.
function blocked(g, ox, oy, oz, dx, dy, dz) {
  const T = g.T, bx = g.box, id = ++g.ray, sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  let ix = Math.floor(ox / CELL), iy = Math.floor(oy / CELL), iz = Math.floor(oz / CELL), t = 0;
  const ax = dx !== 0 ? CELL / Math.abs(dx) : Infinity, ay = dy !== 0 ? CELL / Math.abs(dy) : Infinity, az = dz !== 0 ? CELL / Math.abs(dz) : Infinity;
  let tx = dx !== 0 ? ((ix + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : Infinity, ty = dy !== 0 ? ((iy + (dy > 0 ? 1 : 0)) * CELL - oy) / dy : Infinity, tz = dz !== 0 ? ((iz + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : Infinity;
  while (t < FAR) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    if ((dx > 0 ? x > bx[3] : x < bx[0]) || (dy > 0 ? y > bx[4] : y < bx[1]) || (dz > 0 ? z > bx[5] : z < bx[2])) return 0; // sorti de la boîte : plus rien devant
    const l = g.G.get(keyOf(ix, iy, iz));
    if (l) for (let q = 0; q < l.length; q++) {
      const tr = l[q]; if (g.seen[tr] === id) continue; g.seen[tr] = id;
      const o = tr * 9, px = T[o], py = T[o + 1], pz = T[o + 2], e1x = T[o + 3] - px, e1y = T[o + 4] - py, e1z = T[o + 5] - pz, e2x = T[o + 6] - px, e2y = T[o + 7] - py, e2z = T[o + 8] - pz;
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-14 && det < 1e-14) continue;
      const inv = 1 / det, rx = ox - px, ry = oy - py, rz = oz - pz, u = (rx * hx + ry * hy + rz * hz) * inv; if (u < 0 || u > 1) continue;
      const qx = ry * e1z - rz * e1y, qy = rz * e1x - rx * e1z, qz = rx * e1y - ry * e1x, w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) * inv; if (d > EPS && d < FAR) return 1;
    }
    if (tx <= ty && tx <= tz) { ix += sx; t = tx; tx += ax; } else if (ty <= tz) { iy += sy; t = ty; ty += ay; } else { iz += sz; t = tz; tz += az; }
  }
  return 0;
}

// 1 si le point (x, y, z) se voit du dehors : un rayon au moins s'échappe. Un point posé sur deux surfaces qui se croisent se voit
// par le coin laissé libre ; un point sous une étoffe, dans un volume ou entre deux couches jointives ne se voit pas.
export function seenAt(g, x, y, z, nx, ny, nz) { // (nx, ny, nz) : dehors d'un sommet de surface : les rayons qui rentrent dans son propre volume ne s'échappent pas
  for (let k = 0; k < DIRS.length; k += 3) if ((nx === undefined || DIRS[k] * nx + DIRS[k + 1] * ny + DIRS[k + 2] * nz > -0.2) && !blocked(g, x, y, z, DIRS[k], DIRS[k + 1], DIRS[k + 2])) return 1;
  return 0;
}
seenAt.dirs = DIRS.length / 3;

// T : triangles (9 par triangle) ; gr : groupe par triangle (tronc 0, tête 1, bras 2-3, jambes 4-5 ; -1 = objet sans os, jamais de
// bout) ; S : segments du squelette (6 nombres), SG : leur groupe. -> Uint8Array, 1 = bout : normale à moins de 45° de l'axe du
// segment le plus proche de son groupe.
export function capsOf(T, gr, S, SG) {
  const n = T.length / 9, C = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    const g = gr ? gr[t] : -1; if (g < 0) continue;
    const o = t * 9, cx = (T[o] + T[o + 3] + T[o + 6]) / 3, cy = (T[o + 1] + T[o + 4] + T[o + 7]) / 3, cz = (T[o + 2] + T[o + 5] + T[o + 8]) / 3;
    const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, nl = Math.hypot(nx, ny, nz); if (!nl) continue;
    let best = 1e9, dot = 0;
    for (let s = 0; s < S.length; s += 6) {
      if (SG[s / 6] !== g) continue;
      const ax = S[s], ay = S[s + 1], az = S[s + 2], ux = S[s + 3] - ax, uy = S[s + 4] - ay, uz = S[s + 5] - az, l2 = ux * ux + uy * uy + uz * uz; if (!l2) continue;
      const k = Math.max(0, Math.min(1, ((cx - ax) * ux + (cy - ay) * uy + (cz - az) * uz) / l2)), dx = cx - ax - ux * k, dy = cy - ay - uy * k, dz = cz - az - uz * k, d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; dot = Math.abs(nx * ux + ny * uy + nz * uz) / (nl * Math.sqrt(l2)); }
    }
    if (dot > 0.7) C[t] = 1;
  }
  return C;
}

// Profondeur de ce qui est caché : 0 = se voit, 1 = caché au bord (un voisin se voit), 2 = un rang plus loin, … jusqu'à `max`.
// Le bord reste en place sous l'étoffe ; plus un sommet est profond, plus il peut se retirer vers l'os (layer_fit) sans que rien
// ne se voie quand l'étoffe glisse. I : index des triangles (absent : triangles à la file) ; C : caché par sommet. -> Uint8Array.
export function deepOf(I, C, n, max = 3) {
  const lv = Uint8Array.from(C, (v) => (v ? 1 : 0)); if (lv.indexOf(1) < 0) return lv;
  if (!I) { I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; }
  for (let r = 1; r < max; r++) {
    const up = Uint8Array.from(lv, (v) => (v === r ? 1 : 0)); // monte d'un rang si aucun voisin n'est moins profond
    for (let t = 0; t < I.length; t += 3) if (lv[I[t]] < r || lv[I[t + 1]] < r || lv[I[t + 2]] < r) up[I[t]] = up[I[t + 1]] = up[I[t + 2]] = 0;
    for (let i = 0; i < n; i++) if (up[i]) lv[i] = r + 1;
  }
  return lv;
}

// Couloir des bras. Au repos le bras pend le long du flanc, et un habit large (haillons, gilet sur gambison, hanches d'une robe,
// tassettes) l'englobe : bras et main sortent du flanc de l'étoffe, et le balancement de la marche le laboure. Par tranche de
// hauteur et par côté, le bord intérieur du bras (peau et manches : plus petit |x| des sommets des groupes bras) ; tout sommet
// de tronc ou de jambe d'une pièce qui le dépasse est ramené en deçà, le flanc tassé sur 5 cm plutôt que coupé. Sous la main
// la jupe reprend son ampleur, sous l'aisselle rien ne bouge. parts : [{ key, P, G }] (P modifié) ; yArm : hauteur de l'épaule.
// -> par part, le déplacement en x de chaque sommet (Float32Array) ou null.
const BAND = 0.05, MARGIN = 0.015, ZONE = 0.05;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function armLane(parts, yArm) {
  const top = yArm - 0.14, nb = Math.ceil(top / BAND) + 2, E = [new Float32Array(nb).fill(9), new Float32Array(nb).fill(9)], W = [new Float32Array(nb), new Float32Array(nb)];
  for (const p of parts) for (let i = 0; i < p.P.length / 3; i++) {
    const b = Math.floor(p.P[i * 3 + 1] / BAND), x = p.P[i * 3], s = x > 0 ? 0 : 1, arm = p.G[i] === 2 || p.G[i] === 3; if (b < 0 || b >= nb) continue;
    if (arm) { if (Math.abs(x) < E[s][b]) E[s][b] = Math.abs(x); } else if (p.key === 'body' && Math.abs(x) > W[s][b]) W[s][b] = Math.abs(x); // W : largeur de la peau (un gros ventre dépasse le couloir : ses bras s'écartent, human_rig armOut)
  }
  return parts.map((p) => {
    if (p.key === 'body' || /cloak/.test(p.key)) return null; let D = null; // la cape tombe derrière les bras, pas à côté
    for (let i = 0; i < p.P.length / 3; i++) {
      const y = p.P[i * 3 + 1], x = p.P[i * 3], ax = Math.abs(x); if (p.G[i] === 2 || p.G[i] === 3 || y >= top || y <= 0.64) continue;
      const b = Math.floor(y / BAND), s = x > 0 ? 0 : 1, e = E[s], lim = Math.max(Math.min(e[b], b > 0 ? e[b - 1] : 9, b + 1 < nb ? e[b + 1] : 9) - MARGIN, W[s][b] + 0.01), x0 = lim - ZONE; if (lim > 1 || ax <= x0) continue;
      const d = (x0 + ZONE * (1 - Math.exp(-(ax - x0) / ZONE)) - ax) * sstep(0.64, 0.74, y) * sstep(top, top - 0.06, y) * (x > 0 ? 1 : -1); if (!d) continue;
      (D || (D = new Float32Array(p.P.length / 3)))[i] = d; p.P[i * 3] += d;
    }
    return D;
  });
}
