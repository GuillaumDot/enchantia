// www/src/gfx_fence.js — Rendu des clôtures tracées (fence_line.js), à la Tiny Glade : chaque poteau est planté à la hauteur du sol
// sous lui (relief.js), les deux lisses vont d'un poteau au suivant et suivent donc la pente d'elles-mêmes ; aux chemins, deux poteaux
// de barrière plus forts ; à l'entrée d'un enclos, le battant reste ouvert vers l'intérieur. Bois clair patiné, lisible de haut (les
// fines clôtures fence_wood se perdaient dans l'herbe sombre). Deux maillages instanciés par bourg (poteaux, lisses) ; les murets de
// pierre (run.k 'stone') rendent leurs pans à gfx_town (ruin_wall_01, une pièce par travée, longueur ajustée à la travée).
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './relief.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { FENCE } from './fence_line.js';
import { bumpReg, bumpAdd } from './bumps.js';

const C = 2, RAILS = [0.44, 0.9], POST = [0.17, 1.25], GATE = [0.25, 1.6], SINK = 0.18; // hauteurs des lisses (m) ; poteau, poteau de barrière [côté, hauteur]
const WOOD = [0x8a6b4b, 0x7d5f42, 0x947556, 0x735a40, 0x9a7b58], DARK = 0.78; // bois patiné ; poteaux plus sombres que les lisses
const _o = new THREE.Object3D(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
let BOX = null, POSTB = null, MAT = null;
const hv = (x, y, k) => { let h = Math.imul(Math.round(x * 8) | 0, 73856093) ^ Math.imul(Math.round(y * 8) | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

// Pièces d'un bourg ou d'un lieu : { g : groupe (poteaux, lisses) ou null, stones : [{ x, y, rot, sx }] pans de muret pour gfx_town }.
export function fenceMesh(ctx, t) {
  const P = [], R = [], stones = [], H = (x, y) => heightAt(ctx.grid, x, y);
  for (const run of t.fences || []) {
    const q = run.q; if (!q || !q.length) continue;
    const next = (i) => (i + 3 < q.length ? i + 3 : 0);
    if (run.k === 'stone') { // muret : un pan par travée, de poteau à poteau
      for (let i = 0; i < q.length; i += 3) if (q[i + 2] & 1) { const j = next(i), dx = q[j] - q[i], dy = q[j + 1] - q[i + 1]; stones.push({ x: (q[i] + q[j]) / 2, y: (q[i + 1] + q[j + 1]) / 2, rot: Math.atan2(-dy, dx), sx: (Math.hypot(dx, dy) * C + 0.25) / FENCE.LEN.ruin_wall_01 }); }
    }
    if (run.k !== 'wood') { // muret ou haie d'un jardin : le portillon reste de bois
      if (run.garden && run.leaf) { for (let i = 0; i < 4; i += 2) P.push(run.leaf[i], run.leaf[i + 1], H(run.leaf[i], run.leaf[i + 1]), 1); leaf(run, R, H); }
      continue;
    }
    for (let i = 0; i < q.length; i += 3) {
      const x = q[i], y = q[i + 1], h = H(x, y), g = q[i + 2] & 2; P.push(x, y, h, g ? 1 : 0);
      if (q[i + 2] & 1) { const j = next(i); R.push(x, y, h, q[j], q[j + 1], H(q[j], q[j + 1])); }
    }
    if (run.leaf) leaf(run, R, H);
  }
  if (ctx.hmap) { const B = ctx.bumps || (ctx.bumps = ctx.hmap.bumps = bumpReg()); for (let i = 0; i < R.length; i += 6) { const dx = R[i + 3] - R[i], dy = R[i + 4] - R[i + 1], e = bumpAdd(B, 'g', (R[i] + R[i + 3]), (R[i + 1] + R[i + 4]), Math.atan2(dx, dy), Math.hypot(dx, dy) + 0.08, 0.09, POST[1], 'box', -1); if (e) e.tw = t.id; } } // le corps s'arrête aux lisses (bumps.js), pas au bord de la case
  if (!P.length) return { g: null, stones };
  BOX = BOX || new THREE.BoxGeometry(1, 1, 1); POSTB = POSTB || new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  MAT = MAT || patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02 }));
  const posts = new THREE.InstancedMesh(POSTB, MAT, P.length >> 2), rails = new THREE.InstancedMesh(BOX, MAT, Math.max(1, (R.length / 6) * RAILS.length));
  for (let i = 0, k = 0; i < P.length; i += 4, k++) { // poteau : planté un peu de travers, enfoncé dans le sol
    const [w, ht] = P[i + 3] ? GATE : POST, r = hv(P[i], P[i + 1], 1);
    _o.position.set(P[i] * C, P[i + 2] - SINK, P[i + 1] * C); _o.rotation.set((r - 0.5) * 0.08, r * 6.3, (hv(P[i], P[i + 1], 2) - 0.5) * 0.08); _o.scale.set(w, ht * (0.94 + r * 0.1), w); _o.updateMatrix();
    posts.setMatrixAt(k, _o.matrix); posts.setColorAt(k, _c.setHex(WOOD[(r * 5) | 0]).multiplyScalar(DARK));
  }
  let n = 0;
  for (let i = 0; i < R.length; i += 6) for (const y0 of RAILS) { // lisse : du poteau au suivant, à la même hauteur au-dessus de chaque pied
    const r = hv(R[i] + R[i + 3], R[i + 1] + R[i + 4], y0 * 10);
    _a.set(R[i] * C, R[i + 2] + y0 + (r - 0.5) * 0.06, R[i + 1] * C); _b.set(R[i + 3] * C, R[i + 5] + y0 + (hv(R[i + 3], R[i + 4], y0 * 10) - 0.5) * 0.06, R[i + 4] * C);
    const l = _a.distanceTo(_b); _o.position.copy(_a).add(_b).multiplyScalar(0.5); _o.quaternion.setFromUnitVectors(X, _b.sub(_a).normalize()); _o.scale.set(l + 0.14, 0.1, 0.14); _o.updateMatrix();
    rails.setMatrixAt(n, _o.matrix); rails.setColorAt(n++, _c.setHex(WOOD[(r * 5) | 0]));
  }
  rails.count = n;
  const g = new THREE.Group();
  for (const im of [posts, rails]) { im.castShadow = im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); g.add(im); }
  g.userData = { town: t.id, t, key: 'fence' };
  return { g, stones };
}

function leaf(run, R, H) { // battant ouvert à 70° vers l'intérieur de l'enclos : deux traverses et une écharpe, accrochés au poteau
  const [hx, hy, ax, ay] = run.leaf, q = run.q, gx = ax - hx, gy = ay - hy, L = Math.hypot(gx, gy) * 0.92; if (L < 0.4) return;
  let cx = 0, cy = 0; for (let i = 0; i < q.length; i += 3) { cx += q[i]; cy += q[i + 1]; } cx /= q.length / 3; cy /= q.length / 3;
  const sd = gx * (cy - hy) - gy * (cx - hx) > 0 ? 1 : -1, a = Math.atan2(gy, gx) + sd * 1.22, ex = hx + Math.cos(a) * L, ey = hy + Math.sin(a) * L, h = H(hx, hy);
  R.push(hx, hy, h, ex, ey, h); // les deux lisses du battant (RAILS) ; l'écharpe : de bas en haut, en travers
  R.push(hx + Math.cos(a) * 0.1, hy + Math.sin(a) * 0.1, h - 0.3, ex, ey, h + 0.25);
}
