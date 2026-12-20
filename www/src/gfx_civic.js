// www/src/gfx_civic.js — Rendu 3D instancié des routes pavées et chantiers en cours (0 alloc/frame, InstancedMesh).
import * as THREE from '../vendor/three.module.min.js';
import { groundSmooth } from './loco.js';

export const CIVIC_GFX = Object.freeze({
  roadCap: 128, siteCap: 32, far: 30, tileW: 1.94, tileH: 0.06,
});

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _c = new THREE.Color(), _eu = new THREE.Euler();
const ROAD_COL = new THREE.Color(0x8a8275), SITE_COL = new THREE.Color(0xb88b52), CORE_COL = new THREE.Color(0x9a9284);

function makeCobbleTex() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#6f695f'; g.fillRect(0, 0, 64, 64);
  const cols = ['#8f8779', '#827a6d', '#9b9385', '#777064'];
  for (let y = 0; y < 64; y += 16) {
    const off = (y & 16) ? 8 : 0;
    for (let x = -8; x < 64; x += 16) {
      g.fillStyle = cols[((x * 3 + y * 5) >>> 4) & 3];
      g.fillRect(x + off + 1, y + 1, 14, 14);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function groundY(ctx, x, y) {
  const h = groundSmooth.cell(ctx.hmap, x, y);
  return Number.isFinite(h) ? h : 0.1;
}

function initCivic(ctx) {
  const roadGeo = new THREE.BoxGeometry(CIVIC_GFX.tileW, CIVIC_GFX.tileH, CIVIC_GFX.tileW);
  const roadMat = new THREE.MeshStandardMaterial({ map: makeCobbleTex(), color: ROAD_COL, roughness: 0.92, metalness: 0.04 });
  const roads = new THREE.InstancedMesh(roadGeo, roadMat, CIVIC_GFX.roadCap);
  roads.count = 0; roads.receiveShadow = true; roads.frustumCulled = false;

  const postGeo = new THREE.BoxGeometry(0.14, 1.5, 0.14);
  const postMat = new THREE.MeshStandardMaterial({ color: SITE_COL, roughness: 0.88, metalness: 0.02 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, CIVIC_GFX.siteCap * 4);
  posts.count = 0; posts.castShadow = true; posts.frustumCulled = false;

  const coreGeo = new THREE.BoxGeometry(1.45, 1.6, 1.45);
  const coreMat = new THREE.MeshStandardMaterial({ color: CORE_COL, roughness: 0.85, metalness: 0.05 });
  const cores = new THREE.InstancedMesh(coreGeo, coreMat, CIVIC_GFX.siteCap);
  cores.count = 0; cores.castShadow = true; cores.receiveShadow = true; cores.frustumCulled = false;

  ctx.scene.add(roads, posts, cores);
  return (ctx.civicGfx = { roads, posts, cores });
}

const OFF = [[-0.82, -0.82], [0.82, -0.82], [-0.82, 0.82], [0.82, 0.82]];

export function stepCivicGfx(ctx, s, p) {
  if (!ctx || !ctx.scene || !s || !p) return 0;
  const G = ctx.civicGfx || initCivic(ctx);
  const far = CIVIC_GFX.far;
  let nRoad = 0, nPost = 0, nCore = 0;

  const sts = s.structures || [];
  for (let i = 0; i < sts.length && nRoad < CIVIC_GFX.roadCap; i++) {
    const st = sts[i];
    if (st.broken || st.kind !== 'road') continue;
    if (Math.abs(st.x - p.gridX) > far || Math.abs(st.y - p.gridY) > far) continue;
    const gy = groundY(ctx, st.x, st.y);
    _p.set(st.x * 2, gy + CIVIC_GFX.tileH * 0.5, st.y * 2);
    _q.identity(); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
    G.roads.setMatrixAt(nRoad++, _m);
  }
  G.roads.count = nRoad;
  G.roads.instanceMatrix.needsUpdate = true;

  const sites = s.w && s.w.bld && s.w.bld.sites ? s.w.bld.sites : null;
  if (sites) {
    for (let i = 0; i < sites.length && nCore < CIVIC_GFX.siteCap; i++) {
      const q = sites[i];
      if (Math.abs(q.x - p.gridX) > far || Math.abs(q.y - p.gridY) > far) continue;
      const gy = groundY(ctx, q.x, q.y), wx = q.x * 2, wz = q.y * 2;
      const frac = Math.max(0.15, Math.min(1, (q.p + 0.5) / Math.max(1, q.max)));
      for (let k = 0; k < 4; k++) {
        _p.set(wx + OFF[k][0], gy + 0.75, wz + OFF[k][1]);
        _eu.set(0, 0, 0); _q.setFromEuler(_eu); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
        G.posts.setMatrixAt(nPost++, _m);
      }
      _p.set(wx, gy + 0.8 * frac, wz);
      _q.identity(); _s.set(1, frac, 1); _m.compose(_p, _q, _s);
      G.cores.setMatrixAt(nCore, _m);
      _c.copy(CORE_COL).lerp(SITE_COL, 1 - frac);
      G.cores.setColorAt(nCore, _c);
      nCore++;
    }
  }
  G.posts.count = nPost; G.posts.instanceMatrix.needsUpdate = true;
  G.cores.count = nCore; G.cores.instanceMatrix.needsUpdate = true;
  if (G.cores.instanceColor) G.cores.instanceColor.needsUpdate = true;
  return nRoad + nCore;
}

export function disposeCivicGfx(ctx) {
  const G = ctx && ctx.civicGfx; if (!G) return;
  for (const im of [G.roads, G.posts, G.cores]) {
    ctx.scene.remove(im); im.geometry.dispose();
    if (im.material.map) im.material.map.dispose();
    im.material.dispose();
  }
  ctx.civicGfx = null;
}
