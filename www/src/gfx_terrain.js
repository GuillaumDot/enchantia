// www/src/gfx_terrain.js — Sol et eau en surfaces continues : remplace les blocs de 2 m (un cube par case) de render3d.
// Le relief vient de relief.js (hauteur par centre de case) ; ici on le lisse (Catmull-Rom, 2 sommets par case) en un seul maillage
// de sol aux normales douces : collines, pentes, berges et talus sans marche ni flanc vertical. L'eau est une nappe à part, posée
// au niveau de chaque case d'eau et prolongée sous la berge : le rivage est la ligne où le sol sort de l'eau, plus un bord de case.
// Trois fenêtres de 64 x 64 cases (indices repliés) : ctx.hmap = là où l'on marche, ctx.gmap = sol nu, ctx.wmap = niveau d'eau ou NaN.
import * as THREE from '../vendor/three.module.min.js';
import { reliefCell, cubic } from './relief.js';
import { groundSmooth } from './loco.js'; import { iceAt } from './climate.js'; import { getCell } from './grid.js';
import { createTerrainMaterial, createWaterMaterial, writeSurfCell, commitSurfMap } from './gfx_materials.js';

const MAXN = 44, MAXV = MAXN * 2 + 1, MARGIN = 2, C = 2;
const ROWS = new Float32Array((MAXN + 4) * MAXV), HH = new Float32Array(MAXV * MAXV), R = {};
const dyn = (n, size) => { const a = new THREE.BufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; };

export function createTerrain(ctx) {
  const tg = new THREE.BufferGeometry(), nv = MAXV * MAXV, nw = (MAXN + 1) * (MAXN + 1);
  tg.setAttribute('position', dyn(nv, 3)); tg.setAttribute('normal', dyn(nv, 3));
  tg.setIndex(new THREE.BufferAttribute(new Uint16Array((MAXV - 1) * (MAXV - 1) * 6), 1));
  const terrain = new THREE.Mesh(tg, createTerrainMaterial());
  const wg = new THREE.BufferGeometry(), up = new Float32Array(nw * 3), uv = new Float32Array(nw * 2);
  for (let i = 0; i < nw; i++) { up[i * 3 + 1] = 1; uv[i * 2] = i % (MAXN + 1); uv[i * 2 + 1] = (i / (MAXN + 1)) | 0; }
  wg.setAttribute('position', dyn(nw, 3)); wg.setAttribute('normal', new THREE.BufferAttribute(up, 3)); wg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const wi = new THREE.BufferAttribute(new Uint16Array(MAXN * MAXN * 6), 1); wi.setUsage(THREE.DynamicDrawUsage); wg.setIndex(wi);
  const water = new THREE.Mesh(wg, createWaterMaterial());
  for (const m of [terrain, water]) { m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; }
  ctx.terrain = terrain; ctx.water = water; ctx.gmap = new Float32Array(64 * 64); ctx.wmap = new Float32Array(64 * 64).fill(NaN); ctx.terrainKey = '';
  ctx.scene.add(terrain, water);
  return terrain;
}

// Où posent les pieds : dans l'eau, sur le lit (on s'y enfonce) ; sur la glace, sur un pont et au sec, sur la surface.
function footY(h, x, y, r) { const v = getCell(h.grid, x, y); return (v & 15) === 4 && !(h.st && iceAt(h.st, x, y, v)) ? r.ground : r.walk; }

// Relief de la fenêtre (vue + marge pour le lissage) : hmap, gmap, wmap. À appeler avant de poser quoi que ce soit sur le sol.
export function fillRelief(ctx, cache, cx, cy, half) {
  const h = ctx.hmap, g = ctx.gmap, w = ctx.wmap; h.grid = cache; h.st = ctx.state; h.foot = footY;
  for (let y = cy - half - MARGIN; y <= cy + half + MARGIN; y++) for (let x = cx - half - MARGIN; x <= cx + half + MARGIN; x++) {
    const i = ((y & 63) << 6) | (x & 63); reliefCell(cache, x, y, R);
    h[i] = footY(h, x, y, R); g[i] = R.ground; w[i] = R.water;
  }
  const W = h.win || new Int32Array(4); W[0] = cx - half - MARGIN; W[1] = cy - half - MARGIN; W[2] = cx + half + MARGIN; W[3] = cy + half + MARGIN; // ce que la fenêtre tient vraiment (loco.groundSmooth.cell)
  for (const [a, k] of [[h, 'walk'], [g, 'ground'], [w, 'water']]) { a.win = W; a.grid = cache; a.pick = k; }
}

// Hauteur lissée du sol nu en un point monde (m) : herbes, cailloux et décors décalés du centre de leur case s'y posent.
export const terrainY = (ctx, wx, wz) => groundSmooth(ctx.gmap, wx, wz);

// Matrice d'un objet plat (ombre de contact, case tactique, empreinte, tache) couché sur la pente en un point monde, à `lift` m
// au-dessus de la surface où l'on marche : sur un versant il épouse le sol au lieu de s'y enfoncer d'un côté.
const _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _tq = new THREE.Quaternion(), _yq = new THREE.Quaternion(), _tp = new THREE.Vector3(), _ts = new THREE.Vector3();
export function groundMatrix(ctx, m, wx, wz, lift = 0.03, yaw = 0, sx = 1, sz = sx) {
  const h = ctx.hmap, y = groundSmooth(h, wx, wz);
  _n.set(groundSmooth(h, wx - 0.5, wz) - groundSmooth(h, wx + 0.5, wz), 1, groundSmooth(h, wx, wz - 0.5) - groundSmooth(h, wx, wz + 0.5)).normalize();
  _tq.setFromUnitVectors(_up, _n); if (yaw) _tq.multiply(_yq.setFromAxisAngle(_up, yaw));
  return m.compose(_tp.set(wx, (y === y ? y : 0) + lift, wz), _tq, _ts.set(sx, 1, sz));
}

function indexGrid(geo, n) { // deux triangles par maille, diagonale alternée (pas de sens privilégié sur les pentes)
  const ix = geo.index.array, s = n + 1; let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * s + i, b = a + 1, c = a + s, d = c + 1;
    if ((i + j) & 1) { ix[k++] = a; ix[k++] = c; ix[k++] = b; ix[k++] = b; ix[k++] = c; ix[k++] = d; }
    else { ix[k++] = a; ix[k++] = c; ix[k++] = d; ix[k++] = a; ix[k++] = d; ix[k++] = b; }
  }
  geo.index.needsUpdate = true; geo.setDrawRange(0, k);
}

export function buildTerrain(ctx, cx, cy, half) {
  const N = Math.min(MAXN, half * 2), k = ctx.tier === 0 ? 1 : 2, n = N * k, s = n + 1, x0 = cx - half, y0 = cy - half, g = ctx.gmap;
  const geo = ctx.terrain.geometry, pos = geo.attributes.position.array, nor = geo.attributes.normal.array, key = N + ':' + k;
  if (ctx.terrainKey !== key) { ctx.terrainKey = key; indexGrid(geo, n); }
  for (let r = 0; r < N + 4; r++) { // 1) lissage le long de x, pour chaque rangée de centres de cases (une de marge avant, deux après)
    const y = y0 + r - 1, row = (y & 63) << 6, o = r * s;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((i / k) | 0), b = g[row | (x & 63)];
      ROWS[o + i] = k === 1 || !(i & 1) ? b : cubic(g[row | ((x - 1) & 63)], b, g[row | ((x + 1) & 63)], g[row | ((x + 2) & 63)], 0.5);
    }
  }
  for (let j = 0; j <= n; j++) { // 2) lissage le long de y -> hauteur de chaque sommet
    const r = ((j / k) | 0) + 1, o = r * s, mid = k === 2 && (j & 1), wz = (y0 + j / k) * C;
    for (let i = 0; i <= n; i++) {
      const h = mid ? cubic(ROWS[o - s + i], ROWS[o + i], ROWS[o + s + i], ROWS[o + 2 * s + i], 0.5) : ROWS[o + i], v = (j * s + i) * 3;
      HH[j * s + i] = h; pos[v] = (x0 + i / k) * C; pos[v + 1] = h; pos[v + 2] = wz;
    }
  }
  const inv = k / (2 * C); // 3) normales douces par différences centrées (pas de 2 / k mètres)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const q = j * s + i, il = i > 0 ? q - 1 : q, ir = i < n ? q + 1 : q, ju = j > 0 ? q - s : q, jd = j < n ? q + s : q;
    const nx = -(HH[ir] - HH[il]) * inv * (il === q || ir === q ? 2 : 1), nz = -(HH[jd] - HH[ju]) * inv * (ju === q || jd === q ? 2 : 1), l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    nor[q * 3] = nx * l; nor[q * 3 + 1] = l; nor[q * 3 + 2] = nz * l;
  }
  geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  buildWater(ctx, x0, y0, N);
}

function buildWater(ctx, x0, y0, N) { // nappe : un sommet par centre de case ; mailles posées là où un coin au moins est en eau
  const w = ctx.wmap, g = ctx.gmap, geo = ctx.water.geometry, pos = geo.attributes.position.array, ix = geo.index.array, s = MAXN + 1;
  let k = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = x0 + i, y = y0 + j, v = (j * s + i) * 3; let lv = w[((y & 63) << 6) | (x & 63)];
    if (lv !== lv) { // berge : moyenne des eaux voisines, la nappe passe sous le sol (relief.js garantit la berge plus haute)
      let sum = 0, c = 0;
      for (let q = 0; q < 9; q++) { const nv = w[(((y + ((q / 3) | 0) - 1) & 63) << 6) | ((x + (q % 3) - 1) & 63)]; if (nv === nv) { sum += nv; c++; } }
      lv = c ? sum / c : -50;
    }
    pos[v] = x * C; pos[v + 1] = lv; pos[v + 2] = y * C; writeSurfCell.depth(x, y, lv - g[((y & 63) << 6) | (x & 63)]); // profondeur pour l'écume et la vase des rives
  }
  commitSurfMap.depth();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + i, y = y0 + j, r0 = (y & 63) << 6, r1 = ((y + 1) & 63) << 6, a0 = w[r0 | (x & 63)], a1 = w[r0 | ((x + 1) & 63)], a2 = w[r1 | (x & 63)], a3 = w[r1 | ((x + 1) & 63)];
    if (a0 !== a0 && a1 !== a1 && a2 !== a2 && a3 !== a3) continue;
    const a = j * s + i, b = a + 1, c = a + s, d = c + 1;
    ix[k++] = a; ix[k++] = c; ix[k++] = d; ix[k++] = a; ix[k++] = d; ix[k++] = b;
  }
  geo.attributes.position.needsUpdate = true; geo.index.needsUpdate = true; geo.setDrawRange(0, k);
  ctx.water.visible = k > 0;
}
