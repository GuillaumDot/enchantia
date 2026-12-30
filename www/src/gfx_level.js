// www/src/gfx_level.js — Un étage ou une cave ouvert en coupe (Three), pour gfx_interior.js. Les cloisons entre les pièces se dressent derrière le héros
// et s'abaissent à hauteur de genou entre lui et la caméra : on voit où l'on est, jamais ce qu'il y a derrière un mur. Encadrements de porte, grilles
// des cachots. Sous un étage, les façades des niveaux d'en dessous, avec leurs fenêtres. Une cave : rien du dehors ne se dessine (gfx_passes.js).
import * as THREE from '../vendor/three.module.min.js';
import { bumpAdd } from './bumps.js';
import { getNpc } from './state.js';

const T = 0.12, LOW = 0.62, GAP = 1.12, DH = 2.05, N = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
const H0 = (r) => r.h || 2.7;
// Hauteur du plancher du niveau k au-dessus du rez-de-chaussée (m) ; une cave garde celle de la maison : le dehors disparaît, on ne voit pas la différence.
export function levelRise(r, k) { let y = 0; for (let j = 0; j < k; j++) y += (j ? r.levels.get(j) || { h: 2.6 } : { h: H0(r) }).h + 0.3; return y; }
export const levelBox = (r, y) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of r.cells) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0: x0 * 2 - 1.01, x1: x1 * 2 + 1.01, z0: z0 * 2 - 1.01, z1: z1 * 2 + 1.01, y }; };

const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), MAT = {};
const wood = () => MAT.wood || (MAT.wood = new THREE.MeshStandardMaterial({ color: 0x3a2918, roughness: 0.9, emissive: 0x140d07, emissiveIntensity: 0.5 }));
const iron = () => MAT.iron || (MAT.iron = new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.55, metalness: 0.4, emissive: 0x0c0c10, emissiveIntensity: 0.6 }));
function grille() { // barreaux d'une travée : largeur et hauteur 1
  if (grille.g) return grille.g; const P = [], I = [], box = (x0, x1, y0, y1, d) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, d).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), n = P.length / 3; P.push(...g.attributes.position.array); I.push(...Array.from(g.index.array, (i) => i + n)); };
  for (let i = 0; i <= 12; i++) box(-0.5 + i / 12 - 0.009, -0.5 + i / 12 + 0.009, 0, 1, 0.035); for (const y of [0.02, 0.5, 0.96]) box(-0.5, 0.5, y, y + 0.02, 0.05);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); return (grille.g = f);
}

// Les cloisons du niveau : [genre 0 mur | 1 barreaux | 2 bois, x, z, lacet, largeur, épaisseur, bas, hauteur, hauteur abaissée]
function pieces(r, L) {
  const out = [], hall = L.rooms[0] && L.rooms[0].at, land = (x, y) => hall && x >= Math.min(hall[0][0], hall[1][0]) && x <= Math.max(hall[0][0], hall[1][0]) && y >= Math.min(hall[0][1], hall[1][1]) && y <= Math.max(hall[0][1], hall[1][1]);
  const at = ([x0, y0, x1, y1]) => ({ x: x0 + x1, z: y0 + y1, yaw: x0 !== x1 ? Math.PI / 2 : 0, cell: L.bars && land(x0, y0) !== land(x1, y1) });
  for (const e of L.walls) { const p = at(e); out.push([p.cell ? 1 : 0, p.x, p.z, p.yaw, 2 + (p.cell ? 0 : T), p.cell ? 1 : T, 0, L.h, p.cell ? L.h : LOW]); }
  for (const e of L.doors) {
    const p = at(e), c = Math.cos(p.yaw), s = -Math.sin(p.yaw), side = (2 - GAP) / 2, k = p.cell ? 1 : 0, bit = (g, u, w, t, y, h, low) => out.push([g, p.x + c * u, p.z + s * u, p.yaw, w, t, y, h, low]);
    for (const q of [-1, 1]) { bit(k, q * (GAP + side) / 2, side + (k ? 0 : T / 2), k || T, 0, L.h, k ? L.h : LOW); if (!k) bit(2, q * (GAP / 2 - 0.03), 0.1, T + 0.07, 0, DH, LOW + 0.05); }
    if (!k) { bit(0, 0, GAP, T, DH, L.h - DH, 0); bit(2, 0, GAP + 0.14, T + 0.07, DH - 0.06, 0.13, 0); } else out.push([1, p.x - c * GAP / 2 + s * GAP / 2, p.z - s * GAP / 2 - c * GAP / 2, p.yaw + Math.PI / 2, GAP - 0.06, 1, 0, L.h - 0.1, L.h - 0.1]); // la grille reste ouverte, repliée vers la cellule ou le couloir
  }
  return out;
}

// Façades des niveaux d'en dessous : murs du matériau de la maison, bandeau de plancher, porte et fenêtres peintes. Repère de la coque (+z = façade).
function under(r, k, X, Z0, R, mat, kind) {
  const dy = levelRise(r, k), O = 0.16, x = X + O, z0 = Z0 - O, z1 = R + O, y0 = -dy - 1.4, W = [[-x, z1, x, z1], [x, z1, x, z0], [x, z0, -x, z0], [-x, z0, -x, z1]], P = [], U = [], I = [], P2 = [], C2 = [], I2 = [];
  W.forEach(([a, b, c, d]) => { const i = P.length / 3, w = Math.hypot(c - a, d - b) / 6; P.push(a, y0, b, c, y0, d, c, 0.02, d, a, 0.02, b); U.push(0, 0, w, 0, w, -y0 / 2.7, 0, -y0 / 2.7); I.push(i, i + 1, i + 2, i, i + 2, i + 3); });
  const plate = ([a, b, c, d], u, w, y, h, out, col) => { const L = Math.hypot(c - a, d - b), tx = (c - a) / L, tz = (d - b) / L, nx = -tz, nz = tx, p = (v) => [a + tx * v + nx * out, b + tz * v + nz * out], A = p(u - w / 2), B = p(u + w / 2), i = P2.length / 3; P2.push(A[0], y, A[1], B[0], y, B[1], B[0], y + h, B[1], A[0], y + h, A[1]); for (let j = 0; j < 4; j++) C2.push(...col); I2.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const DK = [0.045, 0.03, 0.018], PANE = [0.012, 0.011, 0.014], stone = kind === 'rock', FR = stone ? [0.13, 0.12, 0.1] : DK;
  W.forEach((w, f) => {
    const len = Math.hypot(w[2] - w[0], w[3] - w[1]), n = Math.round((len - 2 * O) / 2), dc = f ? -9 : (r.col | 0) + (n - 1) / 2;
    for (let j = 0; j < k; j++) {
      const y = levelRise(r, j) - dy; plate(w, len / 2, len, y + levelRise(r, j + 1) - levelRise(r, j) - 0.27, 0.27, 0.05, stone ? [0.16, 0.15, 0.13] : DK);
      for (let i = 0; i < n; i++) { const u = O + 1 + i * 2; if (!j && Math.abs(i - dc) < 0.1) { plate(w, u, 1.5, y, 2.3, 0.04, FR); plate(w, u, 1.22, y, 2.15, 0.06, [0.1, 0.062, 0.034]); } else if ((i + f + j) % 2 === 0) { plate(w, u, 0.96, y + 0.95, 1.02, 0.04, FR); plate(w, u, 0.74, y + 1.04, 0.84, 0.06, PANE); plate(w, u, 0.05, y + 1.04, 0.84, 0.07, FR); } }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); g2.setIndex(I2); g2.computeVertexNormals();
  const o = new THREE.Group(), a = new THREE.Mesh(g, mat(kind, 3, 1, 0.4)), b = new THREE.Mesh(g2, MAT.trim || (MAT.trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }))); a.receiveShadow = b.receiveShadow = true; o.add(a, b); return o;
}

// Ajoute à la pièce ouverte A (gfx_interior.open) ce que son niveau a de plus : cloisons, encadrements, grilles, façades du dessous.
export function levelParts(ctx, A, r, k, mat, kinds, X, Z0, R) {
  const L = r.levels.get(k), PC = pieces(r, L), G = [[], [], []], put = (o) => { ctx.scene.add(o); A.objs.push(o); }; PC.forEach((p) => G[p[0]].push(p));
  A.part = []; [[unit, () => mat(kinds.part, 1, 1, r.light || 1)], [grille(), iron], [unit, wood]].forEach(([g, m], i) => {
    if (!G[i].length) return; const im = new THREE.InstancedMesh(g, m(), G[i].length); im.receiveShadow = true; im.frustumCulled = false; im.position.set(r.x * 2, 0, r.y * 2); put(im); A.part.push({ im, L: G[i], c: new Float32Array(G[i].length).fill(1), t: new Float32Array(G[i].length).fill(1), live: 1 });
  });
  const B = ctx.bumps; if (B) for (const p of PC) if (p[0] < 2 && !p[6]) { const e = bumpAdd(B, 'g', p[1], p[2], p[3], 0.07, p[4] / 2, L.h, 'box', -1); if (e) e.tw = -2; }
  if (k > 0) { const u = under(r, k, X, Z0, R, mat, kinds.out); u.position.set(r.x * 2, A.y0, r.y * 2); u.rotation.y = Math.atan2(r.d[0], r.d[1]); put(u); A.under = u; }
  A.scanL = 0;
}

// À chaque image : les cloisons entre le héros et la caméra s'abaissent, les autres se relèvent ; une volée d'escalier aussi, si elle le cache.
export function stepLevel(ctx, A, s, dt) {
  const e = Math.min(1, dt * 9), me = ctx.entityMeshes && s.playerIdx >= 0 ? ctx.entityMeshes.get(getNpc(s, s.playerIdx, N).entityId) : null, on = !!(me && me.userData.vlt); // il est dans l'escalier : la volée reste entière sous ses pieds
  if (!((A.scanL -= dt) > 0)) {
    A.scanL = 0.12; const p = getNpc(s, s.playerIdx, N), hx = p.gridX * 2, hz = p.gridY * 2, cx = ctx.camera.position.x - hx, cz = ctx.camera.position.z - hz, l = Math.hypot(cx, cz) || 1;
    for (const o of A.stairs) { const x = o[0].position.x - hx, z = o[0].position.z - hz, d = (x * cx + z * cz) / l, f = o[0].rotation.y; o[2] = Math.hypot(x, z) < 4.5 && (d > 0.6 || (d > -0.6 && Math.sin(f) * cx + Math.cos(f) * cz < 0)) ? 0.3 : 1; } // devant lui, ou dos à la caméra quand il est dessus
    for (const g of A.part || []) g.L.forEach((q, i) => { const d = ((q[1] - hx) * cx + (q[2] - hz) * cz) / l, t = d > (g.t[i] ? -0.25 : -0.55) ? 0 : 1; if (t !== g.t[i]) { g.t[i] = t; g.live = 1; } });
  }
  for (const o of A.stairs) o[0].scale.y = on ? o[1] : o[0].scale.y + (o[1] * o[2] - o[0].scale.y) * e;
  for (const g of A.part || []) {
    if (!g.live) continue; let on = 0;
    g.L.forEach((q, i) => { const c = (g.c[i] += (g.t[i] - g.c[i]) * e); if (Math.abs(g.t[i] - c) > 0.004) on = 1; else g.c[i] = g.t[i]; const h = Math.max(0.001, q[8] + (q[7] - q[8]) * g.c[i]); g.im.setMatrixAt(i, M.compose(V.set(q[1] - A.r.x * 2, A.y0 + 0.04 + q[6] * (q[8] ? 1 : g.c[i]), q[2] - A.r.y * 2), Q.setFromAxisAngle(UP, q[3]), S.set(q[4], h, q[5]))); });
    g.im.instanceMatrix.needsUpdate = true; g.live = on;
  }
}
