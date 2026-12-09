// www/src/render3d.js — IRenderEngine Three.js r170 « Dark Diorama » (InstancedMeshPool fixe, Zéro-GC).
import * as THREE from '../vendor/three.module.min.js';
import { QUALITY_TIERS, MATH_CAPS } from './data_world.js';
import { getCell } from './grid.js';

const MAX_VIEW = 44, POOL = MAX_VIEW * MAX_VIEW, PROPS = 900;
const SURF_COL = [0x2c3a22, 0x4a3a28, 0x5d5545, 0x4d4b48, 0x0e1f2b, 0x3f3121, 0x6b5b38, 0xc7cdd4, 0x3a2e25];
const ZOOMS = [0.55, 0.75, 1, 1.35, 1.8];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _off = new THREE.Vector3();

export function initRenderer(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x07080b, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x07080b, 38, 92);
  const camera = new THREE.OrthographicCamera(-20, 20, 12, -12, 0.1, 400);
  scene.add(new THREE.HemisphereLight(0x9aa8c0, 0x2a1e14, 1.1));
  const sun = new THREE.DirectionalLight(0xffe2c0, 1.1);
  sun.position.set(30, 60, 20); scene.add(sun); scene.add(sun.target);
  const lantern = new THREE.PointLight(0xffa850, 2.2, 18, 1.6);
  scene.add(lantern);
  const terrain = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 1, 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), POOL);
  terrain.instanceMatrix.setUsage(THREE.DynamicDrawUsage); terrain.count = 0; terrain.frustumCulled = false;
  terrain.setColorAt(0, _c.set(0xffffff));
  const props = new THREE.InstancedMesh(new THREE.ConeGeometry(0.9, 2.6, 6), new THREE.MeshLambertMaterial({ color: 0x1d2b1a }), PROPS);
  props.instanceMatrix.setUsage(THREE.DynamicDrawUsage); props.count = 0; props.frustumCulled = false;
  const structs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 1, 1.8), new THREE.MeshLambertMaterial({ color: 0xffffff }), 256);
  structs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); structs.count = 0; structs.frustumCulled = false; structs.setColorAt(0, _c.set(0xffffff));
  scene.add(terrain, props, structs);
  const ctx = {
    renderer, scene, camera, sun, lantern, terrain, props, structs, canvas, zoom: 3, rot: 0, tier: 1, postFx: null, lost: false,
    focus: new THREE.Vector3(), entityMeshes: new Map(), view: 36, center: { x: 1e9, y: 1e9 }, needsResync: true, time: 0
  };
  ctx.onResize = () => resize(ctx);
  window.addEventListener('resize', ctx.onResize);
  setQualityTier(ctx, opts.tier ?? 1);
  resize(ctx);
  return ctx;
}

function resize(ctx) {
  const w = ctx.canvas.clientWidth || innerWidth, h = ctx.canvas.clientHeight || innerHeight;
  ctx.renderer.setSize(w, h, false);
  const a = w / Math.max(1, h), z = ZOOMS[ctx.zoom], hh = 14 / z;
  ctx.camera.left = -hh * a; ctx.camera.right = hh * a; ctx.camera.top = hh; ctx.camera.bottom = -hh;
  ctx.camera.updateProjectionMatrix();
}

export function setZoomStep(ctx, step) {
  ctx.zoom = Math.max(0, Math.min(ZOOMS.length - 1, step | 0));
  resize(ctx);
  return ctx.zoom;
}

export function rotate90(ctx, dir = 1) { ctx.rot = (ctx.rot + (dir < 0 ? 3 : 1)) & 3; return ctx.rot; }

export function setQualityTier(ctx, tier) {
  const q = QUALITY_TIERS[Math.max(0, Math.min(2, tier | 0))];
  ctx.tier = q.id; ctx.view = q.viewCells;
  ctx.renderer.setPixelRatio(Math.min(q.pixelRatio, window.devicePixelRatio || 1));
  ctx.renderer.shadowMap.enabled = q.shadows;
  ctx.needsResync = true;
  resize(ctx);
  return q;
}

export function setPostFxHook(ctx, fn) { ctx.postFx = typeof fn === 'function' ? fn : null; }

export function bindContextRecovery(ctx, onRestore) {
  ctx.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ctx.lost = true; }, false);
  ctx.canvas.addEventListener('webglcontextrestored', () => {
    ctx.lost = false; ctx.needsResync = true;
    if (onRestore) onRestore(ctx);
  }, false);
}

export function syncChunks(ctx, cache, cx, cy, force = false) {
  if (!force && !ctx.needsResync && Math.abs(cx - ctx.center.x) < 4 && Math.abs(cy - ctx.center.y) < 4) return false;
  ctx.center.x = cx; ctx.center.y = cy; ctx.needsResync = false;
  const half = ctx.view >> 1, C = MATH_CAPS.CELL_M, winter = cache.winter;
  let n = 0, p = 0, st = 0;
  _q.identity();
  for (let y = cy - half; y < cy + half; y++) for (let x = cx - half; x < cx + half; x++) {
    const v = getCell(cache, x, y);
    let surf = v & 15;
    const h = (v >> 12) & 3, light = (v >> 14) & 7, el = (v >> 4) & 7, water = surf === 4;
    if (winter && (surf === 0 || surf === 1)) surf = 7;
    const hy = water ? 0.25 : 0.6 + h * 0.9;
    _p.set(x * C, hy / 2 - 0.5, y * C); _s.set(1, hy, 1);
    _m.compose(_p, _q, _s); ctx.terrain.setMatrixAt(n, _m);
    _c.setHex(el === 2 ? 0x8a3a14 : el === 5 ? 0x4a0d0d : SURF_COL[surf]).multiplyScalar(0.82 + light * 0.035);
    ctx.terrain.setColorAt(n, _c);
    n++;
    if (v >>> 24 && ((v >> 20) & 3) && st < 256) { // structures (murs, portes, feu de camp, meubles)
      const fire = ((v >> 21) & 1) && !((v >> 20) & 1), tall = (v >> 20) & 1;
      _p.set(x * C, hy + (tall ? 1.5 : 0.25), y * C); _s.set(fire ? 0.4 : 1, tall ? 3 : 0.5, fire ? 0.4 : 1);
      _m.compose(_p, _q, _s); ctx.structs.setMatrixAt(st, _m); ctx.structs.setColorAt(st++, _c.setHex(fire ? 0xff7a20 : 0x6a5a48));
    } else if (((v >> 10) & 3) === 2 && p < PROPS && !water) {
      _p.set(x * C, hy + 0.8, y * C); _s.set(1, 1 + (light & 3) * 0.15, 1);
      _m.compose(_p, _q, _s); ctx.props.setMatrixAt(p++, _m);
    }
  }
  ctx.terrain.count = n; ctx.props.count = p; ctx.structs.count = st; ctx.structs.instanceMatrix.needsUpdate = true;
  if (ctx.structs.instanceColor) ctx.structs.instanceColor.needsUpdate = true;
  ctx.terrain.instanceMatrix.needsUpdate = true; ctx.props.instanceMatrix.needsUpdate = true;
  if (ctx.terrain.instanceColor) ctx.terrain.instanceColor.needsUpdate = true;
  return true;
}

export function renderFrame(ctx, snap, dt) {
  if (ctx.lost) return;
  ctx.time += dt;
  if (snap) {
    for (let i = 0; i < snap.count; i++) {
      const mesh = ctx.entityMeshes.get(snap.meta[i * 2]);
      if (!mesh) continue;
      const tx = snap.pos[i * 3], tz = snap.pos[i * 3 + 2], k = Math.min(1, dt * 10);
      const dx = tx - mesh.position.x, dz = tz - mesh.position.z;
      if (dx * dx + dz * dz > 0.0004) mesh.rotation.y = Math.atan2(dx, dz);
      mesh.position.x += dx * k; mesh.position.z += dz * k;
      mesh.visible = ((snap.meta[i * 2 + 1] >>> 24) & 1) === 1 || mesh.userData.keepVisible === true;
      if (mesh.userData.tick) mesh.userData.tick(dt, mesh);
    }
  }
  const rotA = ctx.rot * Math.PI / 2 + Math.PI / 4;
  _off.set(Math.sin(rotA) * 40, 46, Math.cos(rotA) * 40);
  ctx.camera.position.copy(ctx.focus).add(_off);
  ctx.camera.lookAt(ctx.focus);
  ctx.lantern.position.set(ctx.focus.x, 3.2, ctx.focus.z);
  ctx.lantern.intensity = 2.0 + Math.sin(ctx.time * 9) * 0.12 + Math.sin(ctx.time * 23) * 0.06;
  ctx.sun.target.position.copy(ctx.focus);
  if (ctx.postFx) ctx.postFx(ctx.renderer, ctx.scene, ctx.camera, dt);
  else ctx.renderer.render(ctx.scene, ctx.camera);
}
