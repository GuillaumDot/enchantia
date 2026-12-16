// www/src/gfx_camera.js — Caméra RPG mobile : orbite libre au doigt (rotation + inclinaison), pincer/tourner à 2 doigts, zoom continu,
// suivi lissé avec anticipation, anti-collision terrain, cadrage auto en combat (gfx_cam_follow) ; fondus 350 ms. Au repos, sans
// toucher l'écran, la caméra « respire » à peine (dérive lente de quelques dixièmes de degré, coupée avec les secousses).
import * as THREE from '../vendor/three.module.min.js';
import { stepFollow, clearTerrain } from './gfx_cam_follow.js';

export const ZOOM_TIERS = [0.6, 1.1, 1.8]; // tactique large / standard / gros plan (zoom continu entre 0.5 et 2.1)
const Z_MIN = 0.5, Z_MAX = 2.1, P_MIN = 0.42, P_MAX = 1.22, P0 = 0.72; // inclinaison 24°-70°, défaut ~41°
const MAX_PAN = 22, IDLE_RECENTER_S = 2.5, DRAG_PX = 14, BASE_DIST = 24, YAW_PX = 0.0065, PITCH_PX = 0.0042;
const _r = new THREE.Vector3(), _fw = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k, dt) => 1 - Math.exp(-k * dt);

export function createCameraRig(ctx) {
  const y0 = (ctx.rot | 0) * Math.PI / 2 + Math.PI / 4;
  const cam = ctx.cam = {
    panX: 0, panZ: 0, velX: 0, velZ: 0, zoomT: ZOOM_TIERS[1], zoomV: ZOOM_TIERS[1], tier: 1, idle: 99,
    yaw: y0, yawT: y0, yawV: 0, pitch: P0, pitchT: P0, rot0: ctx.rot | 0, colP: 0,
    ptrs: [{ id: -1, x: 0, y: 0 }, { id: -1, x: 0, y: 0 }], n: 0, sx: 0, sy: 0, moved: false, pinch0: 0, ang0: 0, cx0: 0, cy0: 0,
    focusX: 0, focusZ: 0, fy: 0, recX: 0, recZ: 0, recT: 0, zone: 0, interior: -1, fading: false
  };
  ctx.rotA = y0;
  const c = ctx.canvas;
  const find = (id) => (cam.ptrs[0].id === id ? cam.ptrs[0] : cam.ptrs[1].id === id ? cam.ptrs[1] : null);
  const two = () => { const a = cam.ptrs[0], b = cam.ptrs[1]; return [Math.hypot(a.x - b.x, a.y - b.y), Math.atan2(b.y - a.y, b.x - a.x), (a.x + b.x) / 2, (a.y + b.y) / 2]; };
  c.addEventListener('pointerdown', (e) => {
    const p = cam.ptrs[0].id < 0 ? cam.ptrs[0] : cam.ptrs[1].id < 0 ? cam.ptrs[1] : null;
    if (!p) return;
    p.id = e.pointerId; p.x = e.clientX; p.y = e.clientY; cam.n++; cam.lastTs = e.timeStamp;
    if (cam.n === 1) { cam.sx = e.clientX; cam.sy = e.clientY; cam.moved = false; cam.velX = cam.velZ = cam.yawV = 0; }
    else { [cam.pinch0, cam.ang0, cam.cx0, cam.cy0] = two(); cam.moved = true; cam.yawV = 0; }
  });
  c.addEventListener('pointermove', (e) => {
    const p = find(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    const dt = clamp((e.timeStamp - (cam.lastTs || e.timeStamp - 16)) / 1000, 0.008, 0.05); cam.lastTs = e.timeStamp;
    cam.idle = 0;
    if (cam.n >= 2) { // 2 doigts : pincer = zoom continu, tourner = rotation, glisser = panoramique
      const [d, a, cx, cy] = two();
      if (cam.pinch0 > 0) cam.zoomT = clamp(cam.zoomT * d / cam.pinch0, Z_MIN, Z_MAX);
      let da = a - cam.ang0; da = Math.atan2(Math.sin(da), Math.cos(da)); cam.yawT -= da;
      dragBy(ctx, cx - cam.cx0, cy - cam.cy0, dt);
      cam.pinch0 = d; cam.ang0 = a; cam.cx0 = cx; cam.cy0 = cy; cam.tier = nearestTier(cam.zoomT);
      return;
    }
    if (!cam.moved && Math.hypot(e.clientX - cam.sx, e.clientY - cam.sy) < DRAG_PX) return;
    cam.moved = true; // 1 doigt : orbite autour du héros (glisser à droite = regarder à droite)
    cam.yawT -= dx * YAW_PX; cam.yawV = -dx * YAW_PX / dt;
    cam.pitchT = clamp(cam.pitchT + dy * PITCH_PX, P_MIN, P_MAX);
  });
  const up = (e) => { const p = find(e.pointerId); if (!p) return; p.id = -1; cam.n = Math.max(0, cam.n - 1); if (cam.n === 1) cam.yawV = 0; };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', (e) => { e.preventDefault(); cam.idle = 0; cam.zoomT = clamp(cam.zoomT * Math.exp(-e.deltaY * 0.0015), Z_MIN, Z_MAX); cam.tier = nearestTier(cam.zoomT); }, { passive: false });
  return cam;
}

const nearestTier = (z) => (z < 0.85 ? 0 : z < 1.45 ? 1 : 2);

function dragBy(ctx, dx, dy, dt) { // le monde suit le doigt (projection écran -> sol)
  const cam = ctx.cam, k = 2 * camDist(ctx) * Math.tan(ctx.camera.fov * Math.PI / 360) / Math.max(1, ctx.canvas.clientHeight);
  _r.setFromMatrixColumn(ctx.camera.matrixWorld, 0); _r.y = 0; _r.normalize();
  _fw.setFromMatrixColumn(ctx.camera.matrixWorld, 2); _fw.y = 0; _fw.normalize(); // +Z caméra = vers le spectateur
  const ground = 1 / Math.sin(cam.pitch);
  const mx = (-_r.x * dx - _fw.x * dy * ground) * k, mz = (-_r.z * dx - _fw.z * dy * ground) * k;
  cam.panX += mx; cam.panZ += mz; cam.velX = mx / dt; cam.velZ = mz / dt;
}

const camDist = (ctx) => (BASE_DIST / (ctx.cam ? ctx.cam.zoomV : ZOOM_TIERS[1])) * ((ctx.cam && ctx.cam.dK) || 1); // dK : léger recul en course (gfx_cam_follow)
// Position caméra perspective (FOV 30°) : orbite yaw/pitch, recul de combat, anti-collision. Hors liste d'exports figée.
updateCamera.place = (ctx, rotA) => {
  const cam = ctx.cam, yaw = cam ? cam.yaw : rotA;
  let d = camDist(ctx), el = cam ? cam.pitch : P0;
  let by = 0;
  if (cam) {
    d = Math.max(d, cam.fitD || 0); if (cam.interior > 0) d = Math.min(d, 15); // intérieur : rapproché, plongée (murs coupés)
    el = clamp(Math.max(el, cam.pMin || 0) + cam.colP, P_MIN, 1.35);
    if (cam.br > 0.001) { const t = ctx.time || 0; by = cam.br * (Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.17 + 1.3) * 0.4) * 0.0045; el += cam.br * Math.sin(t * 0.23 + 0.7) * 0.003; } // respiration
  }
  ctx.camDist = d;
  const hz = Math.cos(el) * d;
  ctx.camera.position.set(ctx.focus.x + Math.sin(yaw + by) * hz, ctx.focus.y + Math.sin(el) * d, ctx.focus.z + Math.cos(yaw + by) * hz);
  ctx.camera.lookAt(ctx.focus);
  if (cam && cam.cine) cam.cine(ctx, yaw, el, d); // plans de caméra (gfx_shots.js) : prennent la main puis la rendent en douceur
};

export function consumeDrag(ctx) { // true si le geste était un glissement (le tap est alors ignoré)
  const c = ctx.cam; if (!c) return false;
  const m = c.moved; c.moved = false; return m;
}

export function setZoomTier(ctx, tier) {
  const cam = ctx.cam; cam.tier = clamp(tier | 0, 0, 2); cam.zoomT = ZOOM_TIERS[cam.tier]; cam.idle = 0;
  return cam.tier;
}

export function recenterOn(ctx, wx, wz, seconds = 1.4) { // action ennemie majeure : regard doux vers la cible
  const cam = ctx.cam; if (!cam) return;
  cam.recX = wx - cam.focusX; cam.recZ = wz - cam.focusZ; cam.recT = seconds;
}

export function updateCamera(ctx, px, pz, dt, shake = 0) {
  const cam = ctx.cam;
  dt = Math.min(dt, 0.1); cam.idle += dt;
  if (((ctx.rot | 0) & 3) !== cam.rot0) { // compat rotate90 : quart de tour animé
    const q = (((ctx.rot | 0) - cam.rot0) + 4) & 3; cam.yawT += q === 1 ? Math.PI / 2 : q === 3 ? -Math.PI / 2 : Math.PI; cam.rot0 = (ctx.rot | 0) & 3;
  }
  if (cam.n === 0 && Math.abs(cam.yawV) > 1e-3) { cam.yawT += cam.yawV * dt; cam.yawV *= Math.exp(-6 * dt); } // inertie de rotation
  cam.yaw += (cam.yawT - cam.yaw) * ease(16, dt); cam.pitch += (cam.pitchT - cam.pitch) * ease(14, dt);
  ctx.rotA = cam.yaw; // le joystick se lit dans le repère caméra
  stepFollow(ctx, px, pz, dt); // cam.focusX/Z/fy lissés + anticipation ; cam.offX/offZ/fitD/pMin en combat
  if (cam.n === 0) { // inertie (damping) du panoramique après le lâcher
    const d = Math.exp(-5 * dt); cam.panX += cam.velX * dt; cam.panZ += cam.velZ * dt; cam.velX *= d; cam.velZ *= d;
  }
  if (cam.recT > 0) { cam.recT -= dt; const k = ease(3, dt); cam.panX += (cam.recX * 0.6 - cam.panX) * k; cam.panZ += (cam.recZ * 0.6 - cam.panZ) * k; }
  else if (cam.idle > IDLE_RECENTER_S && cam.n === 0) { const k = ease(1.2 * Math.min(1, (cam.idle - IDLE_RECENTER_S) / 1.2), dt); cam.panX -= cam.panX * k; cam.panZ -= cam.panZ * k; } // le recentrage s'amorce en douceur
  const len = Math.hypot(cam.panX, cam.panZ); // bornes : ressort doux au-delà de MAX_PAN (fenêtre de chunks chargés)
  if (len > MAX_PAN) { const k = (MAX_PAN + (len - MAX_PAN) * Math.exp(-10 * dt)) / len; cam.panX *= k; cam.panZ *= k; cam.velX *= 0.5; cam.velZ *= 0.5; }
  const sh = Math.sin(ctx.time * 47) * shake; // secousse directionnelle (axe attaquant -> cible)
  ctx.focus.set(cam.focusX + cam.offX + cam.panX + (cam.sdx ?? 1) * sh, cam.fy, cam.focusZ + cam.offZ + cam.panZ + (cam.sdz ?? 0.6) * sh);
  cam.zoomV += (cam.zoomT - cam.zoomV) * ease(8, dt);
  cam.colP = clearTerrain(ctx, cam.yaw, clamp(Math.max(cam.pitch, cam.pMin || 0), P_MIN, 1.35), Math.max(camDist(ctx), cam.fitD || 0), cam.colP, dt);
  return false; // zoom = distance : plus de resize par frame
}

// Hook par frame (render3d renderFrame.world) : héros lissé (mesh) + cadrage combat. Hors liste d'exports figée.
updateCamera.frame = (ctx, s, p) => { if (ctx.cam) { ctx.cam.s = s; ctx.cam.p = p; } };

let fadeEl = null;
export function fadeTransition(onMid, color = '#000', ms = 350) { // noir ou parchemin : masque le recyclage des InstancedMesh
  if (typeof document === 'undefined') { if (onMid) onMid(); return; }
  if (!fadeEl) {
    fadeEl = document.createElement('div');
    fadeEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:45;opacity:0;transition:opacity ease-in-out';
    document.body.appendChild(fadeEl);
  }
  fadeEl.style.background = color === 'parchment' ? 'radial-gradient(#d9c9a3,#8f7c58)' : color;
  fadeEl.style.transitionDuration = ms + 'ms'; fadeEl.style.opacity = '1';
  setTimeout(() => { if (onMid) onMid(); setTimeout(() => { fadeEl.style.opacity = '0'; }, 60); }, ms);
}

export function trackTransitions(ctx, zone, interior) { // fondu aux frontières Z1-Z5 et aux entrées intérieures
  const cam = ctx.cam; if (!cam) return;
  if (cam.interior < 0) { cam.zone = zone; cam.interior = interior; return; }
  if (zone === cam.zone && interior === cam.interior) return;
  const parchment = zone !== cam.zone;
  cam.zone = zone; cam.interior = interior;
  fadeTransition(() => { ctx.needsResync = true; }, parchment ? 'parchment' : '#000');
}
