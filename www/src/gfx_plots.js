// www/src/gfx_plots.js — Rendu 3D des carrés de terre labourée façon Minecraft et blé en 4 stades (InstancedMesh, zéro alloc par frame).
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { groundSmooth } from './loco.js';
import { moistureAt } from './elem_water.js';
import { fieldStage4 } from './job_world.js';

export const PLOTS_CFG = Object.freeze({ cap: 256, far: 24, tileW: 1.28, tileH: 0.14, sway: 0.045 });

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _eu = new THREE.Euler(), _c = new THREE.Color();
const DRY = new THREE.Color(0x8c643f), WET = new THREE.Color(0x472d18);
const C_SPROUT = new THREE.Color(0x4ea832), C_GROW = new THREE.Color(0x9ab838), C_RIPE = new THREE.Color(0xe3b83a);

function makeSoilTex() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d'); if (!g) return null;
  g.fillStyle = '#7a5636'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4) {
    const furrow = ((y >> 2) & 1) === 0;
    for (let x = 0; x < 64; x += 4) {
      const h = (hash2D(x, y, 0x5011) >>> 0) % 24 - 12;
      const base = furrow ? 88 : 118;
      const r = Math.max(30, Math.min(220, base + h)), gr = Math.max(20, Math.min(180, (base * 0.72 + h) | 0)), b = Math.max(12, Math.min(140, (base * 0.45 + h) | 0));
      g.fillStyle = 'rgb(' + r + ',' + gr + ',' + b + ')';
      g.fillRect(x, y, 4, 4);
    }
  }
  g.strokeStyle = '#3b2412'; g.lineWidth = 4; g.strokeRect(2, 2, 60, 60);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter;
  return tex;
}

// Fusionne une liste de boîtes [cx, cy, cz, sx, sy, sz] en un seul BufferGeometry statique (initialisé une seule fois).
function mergeBoxes(list) {
  const n = list.length, pos = new Float32Array(n * 24 * 3), nrm = new Float32Array(n * 24 * 3), idx = new Uint16Array(n * 36);
  const tmp = new THREE.BoxGeometry(1, 1, 1), tp = tmp.attributes.position.array, tn = tmp.attributes.normal.array, ti = tmp.index.array;
  for (let k = 0; k < n; k++) {
    const [cx, cy, cz, sx, sy, sz] = list[k], vp = k * 72, ip = k * 36, vo = k * 24;
    for (let j = 0; j < 72; j += 3) {
      pos[vp + j] = tp[j] * sx + cx; pos[vp + j + 1] = tp[j + 1] * sy + cy; pos[vp + j + 2] = tp[j + 2] * sz + cz;
      nrm[vp + j] = tn[j]; nrm[vp + j + 1] = tn[j + 1]; nrm[vp + j + 2] = tn[j + 2];
    }
    for (let j = 0; j < 36; j++) idx[ip + j] = ti[j] + vo;
  }
  tmp.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

function buildCropGeos() {
  const sp = [], gr = [], rp = [];
  const off = [-0.38, 0, 0.38];
  for (let iz = 0; iz < 3; iz++) for (let ix = 0; ix < 3; ix++) {
    const x = off[ix], z = off[iz], jx = (((ix * 7 + iz * 13) % 5) - 2) * 0.03, jz = (((ix * 11 + iz * 5) % 5) - 2) * 0.03;
    sp.push([x + jx, 0.14, z + jz, 0.07, 0.22, 0.07]);
    gr.push([x + jx, 0.28, z + jz, 0.08, 0.50, 0.08]);
    rp.push([x + jx, 0.42, z + jz, 0.09, 0.78, 0.09]);
    rp.push([x + jx + 0.02, 0.84, z + jz, 0.14, 0.20, 0.14]);
  }
  rp.push([-0.19, 0.40, -0.19, 0.09, 0.74, 0.09], [0.19, 0.40, 0.19, 0.09, 0.74, 0.09], [-0.19, 0.40, 0.19, 0.09, 0.74, 0.09], [0.19, 0.40, -0.19, 0.09, 0.74, 0.09]);
  return { sprout: mergeBoxes(sp), grow: mergeBoxes(gr), ripe: mergeBoxes(rp) };
}

function makeIM(ctx, geo, mat, cap, shadow) {
  const im = new THREE.InstancedMesh(geo, mat, cap);
  im.count = 0; im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false;
  ctx.scene.add(im);
  return im;
}

function initPlots(ctx) {
  const cap = PLOTS_CFG.cap, tex = makeSoilTex(), cg = buildCropGeos();
  const soilGeo = new THREE.BoxGeometry(PLOTS_CFG.tileW, PLOTS_CFG.tileH, PLOTS_CFG.tileW);
  const soilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex || null, roughness: 0.96, metalness: 0 });
  const spMat = new THREE.MeshStandardMaterial({ color: C_SPROUT, roughness: 0.85, metalness: 0 });
  const grMat = new THREE.MeshStandardMaterial({ color: C_GROW, roughness: 0.82, metalness: 0 });
  const rpMat = new THREE.MeshStandardMaterial({ color: C_RIPE, roughness: 0.78, metalness: 0.04 });
  const P = {
    soil: makeIM(ctx, soilGeo, soilMat, cap, false),
    sprout: makeIM(ctx, cg.sprout, spMat, cap, false),
    grow: makeIM(ctx, cg.grow, grMat, cap, true),
    ripe: makeIM(ctx, cg.ripe, rpMat, cap, true),
    t: 0, syncT: 9,
  };
  ctx.plots = P;
  return P;
}

const groundY = (ctx, x, y) => { const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0.1; return Number.isFinite(h) ? h : 0.1; };

// Met à jour les 4 InstancedMesh des parcelles Minecraft autour du joueur (zéro allocation).
export function stepPlots(ctx, s, p, dt = 0.016) {
  if (!ctx || !ctx.scene || !s || !s.fields) return 0;
  const P = ctx.plots || initPlots(ctx);
  P.t += dt; P.syncT += dt;
  if (P.syncT < 0.25) return P.soil.count;
  P.syncT = 0;
  const fields = s.fields, cap = PLOTS_CFG.cap, far = PLOTS_CFG.far;
  const rain = s.weather === 2 || s.weather === 3;
  let nSoil = 0, nSp = 0, nGr = 0, nRp = 0;
  for (let i = 0; i < fields.length && nSoil < cap; i++) {
    const f = fields[i];
    if (Math.abs(f.x - p.gridX) > far || Math.abs(f.y - p.gridY) > far) continue;
    const wx = f.x * 2, wz = f.y * 2, gy = groundY(ctx, f.x, f.y);
    const wet = rain || f.water > 0 || moistureAt(s, f.x, f.y) >= 0.35;
    _p.set(wx, gy + PLOTS_CFG.tileH * 0.3, wz); _q.identity(); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    P.soil.setMatrixAt(nSoil, _m);
    _c.copy(wet ? WET : DRY);
    P.soil.setColorAt(nSoil, _c);
    nSoil++;
    const st4 = fieldStage4(f);
    if (st4 === 0) continue;
    const rotY = ((hash2D(f.x, f.y, 7) >>> 0) & 3) * (Math.PI * 0.5);
    const sway = st4 === 3 ? Math.sin(P.t * 2.1 + f.x * 0.7 + f.y * 0.5) * PLOTS_CFG.sway : 0;
    _eu.set(sway, rotY, sway * 0.5); _q.setFromEuler(_eu);
    _p.set(wx, gy + PLOTS_CFG.tileH * 0.75, wz);
    if (st4 === 1 && nSp < cap) { _s.set(1, 0.8 + f.stage * 1.1, 1); _m.compose(_p, _q, _s); P.sprout.setMatrixAt(nSp++, _m); }
    else if (st4 === 2 && nGr < cap) { _s.set(1, 0.85 + f.stage * 0.35, 1); _m.compose(_p, _q, _s); P.grow.setMatrixAt(nGr++, _m); }
    else if (st4 === 3 && nRp < cap) { _s.set(1, 1, 1); _m.compose(_p, _q, _s); P.ripe.setMatrixAt(nRp++, _m); }
  }
  P.soil.count = nSoil; P.soil.instanceMatrix.needsUpdate = true;
  if (P.soil.instanceColor) P.soil.instanceColor.needsUpdate = true;
  P.sprout.count = nSp; P.sprout.instanceMatrix.needsUpdate = true;
  P.grow.count = nGr; P.grow.instanceMatrix.needsUpdate = true;
  P.ripe.count = nRp; P.ripe.instanceMatrix.needsUpdate = true;
  return nSoil;
}

export function disposePlots(ctx) {
  const P = ctx && ctx.plots; if (!P) return;
  for (const im of [P.soil, P.sprout, P.grow, P.ripe]) {
    ctx.scene.remove(im); im.geometry.dispose();
    if (im.material.map) im.material.map.dispose();
    im.material.dispose();
  }
  ctx.plots = null;
}
