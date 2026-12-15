// www/src/render3d.js — IRenderEngine Three.js r170 « Dark Diorama » (InstancedMeshPool fixe, Zéro-GC, X-Ray, caméra cinématique).
import * as THREE from '../vendor/three.module.min.js';
import { QUALITY_TIERS, MATH_CAPS, LOCATIONS } from './data_world.js';
import { getCell } from './grid.js';
import { GLOBAL_UNIFORMS, createTerrainMaterial, createWaterMaterial, patchDarkDioramaMaterial, createContactShadowMaterial, createXRaySilhouetteMaterial, writeSurfCell, commitSurfMap, SURF_KIND } from './gfx_materials.js';
import { createLighting, setLightingTier, updateLighting, updateWorldUniforms } from './gfx_lighting.js';
import { createPostFx } from './gfx_postfx.js';
import { createCameraRig, updateCamera, setZoomTier, trackTransitions } from './gfx_camera.js';
import { createVfxEngine, stepVfx } from './vfx3d.js';
import { createPhysicsFx, stepPhysicsFx } from './vfx_physics.js';
import { createFloatingTexts, stepFloatingTexts } from './vfx_text.js';
import { createPerfMonitor, stepPerf } from './gfx_perf.js';
import { createFire, stepFire } from './gfx_fire.js';
import { playAction } from './anim3d.js';
import { upgradeHuman } from './human_anim.js';
import { updateNpcLife } from './npc_life.js'; import { stepDecor } from './gfx_decor.js';
import { createFlora, beginFlora, addFloraCell, commitFlora, upgradeFlora } from './gfx_flora.js';
import { preloadZone, placeLocationSets, updateSetPieces, attachGear, upgradeBeast } from './asset_manifest.js';
import { stepLocomotion } from './loco.js';
import { stepBuild } from './gfx_build.js'; import { stepWeatherFx } from './vfx_weather.js';

import { stepWorldGfx } from './gfx_world.js';
const MAX_VIEW = 44, POOL = MAX_VIEW * MAX_VIEW, SHADOWS = 64, XRAY_MAX = 16, BUBBLE2 = 15 * 15;
const ZOOMS = [0.6, 0.85, 1.1, 1.4, 1.8];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const XRAY_DEF = { xray_ally: [0x6fb3ff, 0.75], xray_enemy: [0xff4a3a, 0.78], xray_interactive: [0xf0c060, 0.7] }, XRAY_MIN = 0.7; // silhouettes presque pleines : jamais « fantômes »

function inst(geo, mat, n, cast, recv) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

function xrayMat(hex, op) { // silhouette tirée de 1 m vers la caméra : ni auto-occlusion ni herbes aux pieds (effet fantôme)
  const m = createXRaySilhouetteMaterial(hex, op);
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.z += 1.; gl_Position = projectionMatrix * mvPosition;'); };
  return m;
}

function loadXrayStyles(ctx) { // combat_text_styles.json (Grok) : xray_ally / xray_enemy / xray_interactive, sinon défauts
  if (typeof fetch === 'undefined') return;
  fetch('./assets/combat_text_styles.json').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j) return;
    ['xray_ally', 'xray_enemy', 'xray_interactive'].forEach((k, i) => {
      const v = j[k]; if (!v) return;
      const mat = ctx.xray[i]; mat.color.set(typeof v === 'string' ? v : v.color || mat.color);
      if (typeof v === 'object' && v.opacity != null) mat.opacity = Math.max(XRAY_MIN, +v.opacity);
    });
  }).catch(() => {});
}

export function initRenderer(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 260);
  const box = new THREE.BoxGeometry(2, 1, 2);
  const terrain = inst(box, createTerrainMaterial(), POOL, false, true);
  const water = inst(box, createWaterMaterial(), POOL, false, true);
  const structs = inst(new THREE.BoxGeometry(1.8, 1, 1.8), patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 }), { windows: true, dither: 'hole' }), 256, true, true);
  const contact = inst(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), createContactShadowMaterial(), SHADOWS, false, false);
  terrain.setColorAt(0, _c.set(0xffffff)); structs.setColorAt(0, _c.set(0xffffff));
  scene.add(terrain, water, structs, contact);
  const ctx = {
    renderer, scene, camera, terrain, water, structs, contact, canvas, zoom: 2, rot: 0, tier: 1, postFx: null, post: null, lost: false,
    focus: new THREE.Vector3(), entityMeshes: new Map(), view: 36, center: { x: 1e9, y: 1e9 }, needsResync: true, time: 0,
    fires: new Float32Array(32 * 3), fireCount: 0, hmap: new Float32Array(64 * 64), grid: null,
    xray: [xrayMat(...XRAY_DEF.xray_ally), xrayMat(...XRAY_DEF.xray_enemy), xrayMat(...XRAY_DEF.xray_interactive)]
  };
  createLighting(ctx); createCameraRig(ctx); loadXrayStyles(ctx); preloadZone(1); placeLocationSets(ctx, LOCATIONS); createFire(ctx);
  createFlora(ctx); createVfxEngine(ctx); createPhysicsFx(ctx); createPerfMonitor(ctx); createFloatingTexts(ctx, typeof document !== 'undefined' ? document.getElementById('hud') : null);
  ctx.onResize = () => resize(ctx);
  window.addEventListener('resize', ctx.onResize);
  setQualityTier(ctx, opts.tier ?? 1);
  resize(ctx);
  return ctx;
}

function resize(ctx) {
  const w = ctx.canvas.clientWidth || innerWidth, h = ctx.canvas.clientHeight || innerHeight;
  ctx.renderer.setSize(w, h, false);
  ctx.camera.aspect = w / Math.max(1, h); ctx.camera.updateProjectionMatrix(); // zoom = distance (gfx_camera)
}

export function setZoomStep(ctx, step) { // compat : 5 crans -> 3 paliers cinématiques
  ctx.zoom = Math.max(0, Math.min(ZOOMS.length - 1, step | 0));
  if (ctx.cam) setZoomTier(ctx, Math.round(ctx.zoom / 2)); else resize(ctx);
  return ctx.zoom;
}

export function rotate90(ctx, dir = 1) { ctx.rot = (ctx.rot + (dir < 0 ? 3 : 1)) & 3; return ctx.rot; }

export function setQualityTier(ctx, tier) {
  const q = QUALITY_TIERS[Math.max(0, Math.min(2, tier | 0))];
  ctx.tier = q.id; ctx.view = q.viewCells;
  ctx.renderer.setPixelRatio(Math.min(q.pixelRatio, window.devicePixelRatio || 1));
  setLightingTier(ctx, q.id);
  createPostFx(ctx, q.id);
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
  ctx.center.x = cx; ctx.center.y = cy; ctx.needsResync = false; ctx.grid = cache; // gfx_town lit les ponts
  const half = ctx.view >> 1, C = MATH_CAPS.CELL_M;
  let n = 0, w = 0, st = 0, fc = 0;
  _q.identity(); beginFlora(ctx);
  for (let y = cy - half; y < cy + half; y++) for (let x = cx - half; x < cx + half; x++) {
    const v = getCell(cache, x, y), surf = v & 15;
    const h = (v >> 12) & 3, light = (v >> 14) & 7, el = (v >> 4) & 7, isWater = surf === 4, moist = (v >> 7) & 7;
    const hy = isWater ? 0.25 : 0.6 + h * 0.9 + addFloraCell(ctx, cache.seed, x, y, v, 0.1 + h * 0.9); // + micro-relief, décor du biome
    _p.set(x * C, hy / 2 - 0.5, y * C); _s.set(1, hy, 1); _m.compose(_p, _q, _s);
    writeSurfCell(x, y, ctx.floraKind >= 0 ? ctx.floraKind : SURF_KIND[surf] ?? 2, moist / 7, isWater, el === 5 ? 255 : el === 2 ? 160 : 0);
    ctx.hmap[((y & 63) << 6) | (x & 63)] = hy - 0.5;
    if (isWater) { ctx.water.setMatrixAt(w++, _m); continue; }
    ctx.terrain.setMatrixAt(n, _m); ctx.terrain.setColorAt(n++, _c.setScalar(0.9 + light * 0.02));
    if (v >>> 24 && ((v >> 20) & 3) && st < 256 && !(ctx.structSkip && ctx.structSkip(v >>> 24))) { // structures (murs, portes, feu de camp, meubles)
      const fire = ((v >> 21) & 1) && !((v >> 20) & 1), tall = (v >> 20) & 1;
      if (fire) { if (fc < 32) { ctx.fires[fc * 3] = x * C; ctx.fires[fc * 3 + 1] = hy; ctx.fires[fc * 3 + 2] = y * C; fc++; } continue; } // feu : modèle + flammes (gfx_fire), plus de cube
      _p.set(x * C, hy - 0.5 + (tall ? 1.5 : 0.25), y * C); _s.set(1, tall ? 3 : 0.5, 1);
      _m.compose(_p, _q, _s); ctx.structs.setMatrixAt(st, _m); ctx.structs.setColorAt(st++, _c.setHex(0x6a5a48));
    }
  }
  commitSurfMap(cx - half, cy - half); commitFlora(ctx);
  ctx.fireCount = ctx.fireBase = fc;
  ctx.terrain.count = n; ctx.water.count = w; ctx.structs.count = st;
  for (const im of [ctx.terrain, ctx.water, ctx.structs]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  return true;
}


function prepEntity(mesh) { // une seule fois par entité : ombres portées + liste des pièces pour les calques X-Ray
  const parts = [], u = mesh.userData;
  if (!u.beast && u.look) { if (u.look.weapon) attachGear(mesh, u.look.weapon); if (u.look.off) attachGear(mesh, u.look.off); } // arme selon rôle/équipement
  else if (!u.beast && mesh.getObjectByName('Socket_HandR')) attachGear(mesh, u.hostile ? 'wpn_axe' : 'wpn_sword');
  if (!u.glbTried) { u.glbTried = true; if (u.beast) upgradeBeast(mesh, u.kind || 'wolf'); else if (u.look) upgradeHuman(mesh); } // .glb riggés, procédural en repli
  mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; parts.push(o); } });
  u.parts = parts;
  u.xrayBit = u.faction === 0 ? 2 : u.hostile ? 4 : 16;
  return parts;
}

function drawPasses(ctx) { // 1) scène  2) silhouettes X-Ray alliés / ennemis / interactifs (GreaterDepth)
  const r = ctx.renderer, sc = ctx.scene, cam = ctx.camera;
  r.info.reset(); r.clear();
  cam.layers.mask = 1; r.render(sc, cam);
  if (ctx.xrayCount) {
    for (let i = 0; i < 3; i++) { cam.layers.mask = i === 0 ? 2 : i === 1 ? 4 : 16; sc.overrideMaterial = ctx.xray[i]; r.render(sc, cam); }
    sc.overrideMaterial = null; cam.layers.mask = 1;
  }
}

export function renderFrame(ctx, snap, dt) {
  if (ctx.lost) return;
  ctx.time += dt; ctx.frame = (ctx.frame | 0) + 1;
  let cs = 0, xr = 0;
  const fx = ctx.cam ? ctx.cam.focusX : ctx.focus.x, fz = ctx.cam ? ctx.cam.focusZ : ctx.focus.z;
  const cull = (26 + 24 / ((ctx.cam && ctx.cam.zoomV) || 1.1)) * (ctx.tier === 0 ? 0.8 : 1), cull2 = cull * cull; // ~48 m en vue standard
  if (snap) {
    for (let i = 0; i < snap.count; i++) {
      const mesh = ctx.entityMeshes.get(snap.meta[i * 2]);
      if (!mesh) continue;
      const u = mesh.userData, parts = u.parts || prepEntity(mesh);
      stepLocomotion(mesh, snap.pos[i * 3], snap.pos[i * 3 + 2], dt, ctx.hmap); // vitesse réelle, inertie, rotation lissée, pieds au sol
      const ex = mesh.position.x - fx, ez = mesh.position.z - fz, d2 = ex * ex + ez * ez; // au-delà de la vue (zoom) ou rentré chez soi (npc_life u.hide) : pas dessiné
      mesh.visible = u.keepVisible === true || (((snap.meta[i * 2 + 1] >>> 24) & 1) === 1 && !u.hide && d2 < cull2);
      const post = (snap.meta[i * 2 + 1] >> 8) & 3, near = mesh.visible && d2 < BUBBLE2; // posture : couché -> prone, accroupi -> crouch (clips du prompt)
      if (u.post !== post) { if (u.post !== undefined && u.anim !== 'die') playAction(mesh, post === 2 ? 'prone' : post === 1 ? 'crouch' : 'idle'); u.post = post; }
      u.lodNear = d2 < 225; // LOD anim : < 15 m 60 Hz + pas, 15-22 m 1 frame/2, > 22 m statique (translation seule)
      if (u.tick && (u.lodNear || (d2 < 484 && ((ctx.frame + i) & 1) === 0))) u.tick(u.lodNear ? dt : dt * 2, mesh);
      const mask = near && xr < XRAY_MAX ? 1 | u.xrayBit : 1;
      if (mask !== 1) xr++;
      if (u.mask !== mask) { u.mask = mask; for (let j = 0; j < parts.length; j++) parts[j].layers.mask = mask; }
      if (mesh.visible && cs < SHADOWS && ex * ex + ez * ez < 900) {
        _p.set(mesh.position.x, mesh.position.y + 0.03, mesh.position.z); _s.setScalar(mesh.scale.x);
        _m.compose(_p, _q.identity(), _s); ctx.contact.setMatrixAt(cs++, _m);
      }
    }
  }
  ctx.contact.count = cs; ctx.contact.instanceMatrix.needsUpdate = true; ctx.xrayCount = xr;
  const rotA = ctx.rot * Math.PI / 2 + Math.PI / 4;
  updateCamera.place(ctx, rotA);
  if (ctx.postFx) ctx.postFx(ctx.renderer, ctx.scene, ctx.camera, dt);
  else if (ctx.post) ctx.post.render(() => drawPasses(ctx));
  else drawPasses(ctx);
}

// Environnement par frame (appelé par main) : uniforms globaux, caméra cinématique, lumière Z1-Z5, fondus. Hors liste d'exports figée.
renderFrame.world = (ctx, s, p, dt, shake = 0) => {
  ctx.grid = s.grid; ctx.combatOn = !!s.combat;
  stepPerf(ctx, dt, (t) => { setQualityTier(ctx, t); s.settings.tier = t; }); // garde 60 FPS : baisse auto du Tier
  updateWorldUniforms(s, dt);
  updateCamera.frame(ctx, s, p); if (updateCamera(ctx, p.gridX * 2, p.gridY * 2, dt, shake)) resize(ctx);
  updateLighting(ctx, s, p.zone || 1, dt);
  if ((p.zone | 0) !== ctx.lastZone) { ctx.lastZone = p.zone | 0; preloadZone(ctx.lastZone || 1); } // décors .glb de la nouvelle région
  const g = ctx.terrain.material.userData.uGrid.value; g.w += ((s.combat ? 1 : 0) - g.w) * Math.min(1, dt * 4); g.x = p.gridX * 2; g.y = p.gridY * 2; GLOBAL_UNIFORMS.uFocus.value.copy(ctx.focus); // grille orange en combat
  trackTransitions(ctx, p.zone || 1, (getCell(s.grid, p.gridX, p.gridY) >> 23) & 1);
  updateSetPieces(ctx, p.gridX * 2, p.gridY * 2, dt, ctx.onIndoor); stepFire(ctx); // feux vivants : flammes, braises, fumée
  if (ctx.onAudioFrame) ctx.onAudioFrame(s, dt, p.gridX * 2, p.gridY * 2);
  stepVfx(ctx.vfx, dt, ctx.tier, s.weather, GLOBAL_UNIFORMS.uWinterFactor.value); stepPhysicsFx(ctx.phys, dt, s.blocked); stepFloatingTexts(ctx.floatText, dt);
  updateNpcLife(ctx, s, p, dt); // PNJ : routines -> clips, regard, barks
  stepWeatherFx(ctx, s, dt); stepBuild(ctx, s, p, dt); stepWorldGfx(ctx, s, p, dt); stepDecor(ctx, dt); // modèles Bloc 5 : construction, cultures, filons, cadavres, port (gfx_build.js)
  upgradeFlora(ctx); // .glb Grok arrivés : remplacent les replis procéduraux de la végétation
};
