// www/src/gfx_camera.js — Caméra cinématique tactile : inertie, 3 paliers de zoom, recentrage doux, bornes ; fondus 350 ms.
import * as THREE from '../vendor/three.module.min.js';

export const ZOOM_TIERS = [0.6, 1.1, 1.8]; // tactique large / standard / gros plan
const MAX_PAN = 22, IDLE_RECENTER_S = 3, DRAG_PX = 9, BASE_DIST = 24, ELEV = 0.72; // perspective : distance = 24 / zoom, élévation ~41°
const _r = new THREE.Vector3(), _fw = new THREE.Vector3();

export function createCameraRig(ctx) {
  const cam = ctx.cam = {
    panX: 0, panZ: 0, velX: 0, velZ: 0, zoomT: ZOOM_TIERS[1], zoomV: ZOOM_TIERS[1], tier: 1, idle: 99,
    ptrs: [{ id: -1, x: 0, y: 0 }, { id: -1, x: 0, y: 0 }], n: 0, sx: 0, sy: 0, moved: false, pinch0: 0,
    focusX: 0, focusZ: 0, recX: 0, recZ: 0, recT: 0, zone: 0, interior: -1, fading: false
  };
  const c = ctx.canvas;
  const find = (id) => (cam.ptrs[0].id === id ? cam.ptrs[0] : cam.ptrs[1].id === id ? cam.ptrs[1] : null);
  c.addEventListener('pointerdown', (e) => {
    const p = cam.ptrs[0].id < 0 ? cam.ptrs[0] : cam.ptrs[1].id < 0 ? cam.ptrs[1] : null;
    if (!p) return;
    p.id = e.pointerId; p.x = e.clientX; p.y = e.clientY; cam.n++;
    if (cam.n === 1) { cam.sx = e.clientX; cam.sy = e.clientY; cam.moved = false; cam.velX = cam.velZ = 0; }
    else cam.pinch0 = Math.hypot(cam.ptrs[0].x - cam.ptrs[1].x, cam.ptrs[0].y - cam.ptrs[1].y), cam.moved = true;
  });
  c.addEventListener('pointermove', (e) => {
    const p = find(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (cam.n >= 2) {
      const d = Math.hypot(cam.ptrs[0].x - cam.ptrs[1].x, cam.ptrs[0].y - cam.ptrs[1].y);
      if (cam.pinch0 > 0 && d / cam.pinch0 > 1.3) { setZoomTier(ctx, cam.tier + 1); cam.pinch0 = d; }
      else if (cam.pinch0 > 0 && d / cam.pinch0 < 0.77) { setZoomTier(ctx, cam.tier - 1); cam.pinch0 = d; }
      return;
    }
    if (!cam.moved && Math.hypot(e.clientX - cam.sx, e.clientY - cam.sy) < DRAG_PX) return;
    cam.moved = true; cam.idle = 0;
    dragBy(ctx, dx, dy, e.timeStamp);
  });
  const up = (e) => { const p = find(e.pointerId); if (!p) return; p.id = -1; cam.n = Math.max(0, cam.n - 1); };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', (e) => { e.preventDefault(); setZoomTier(ctx, cam.tier + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  return cam;
}

function dragBy(ctx, dx, dy, ts) { // le monde suit le doigt (projection écran -> sol iso)
  const cam = ctx.cam, k = 2 * camDist(ctx) * Math.tan(ctx.camera.fov * Math.PI / 360) / Math.max(1, ctx.canvas.clientHeight);
  _r.setFromMatrixColumn(ctx.camera.matrixWorld, 0); _r.y = 0; _r.normalize();
  _fw.setFromMatrixColumn(ctx.camera.matrixWorld, 2); _fw.y = 0; _fw.normalize(); // +Z caméra = vers le spectateur
  const ground = 1 / Math.sin(ELEV);
  const mx = (-_r.x * dx - _fw.x * dy * ground) * k, mz = (-_r.z * dx - _fw.z * dy * ground) * k;
  cam.panX += mx; cam.panZ += mz;
  const dt = Math.max(0.008, Math.min(0.05, (ts - (cam.lastTs || ts - 16)) / 1000)); cam.lastTs = ts;
  cam.velX = mx / dt; cam.velZ = mz / dt;
}

const camDist = (ctx) => BASE_DIST / (ctx.cam ? ctx.cam.zoomV : ZOOM_TIERS[1]);
// Position caméra perspective (FOV 30°, rapprochée, regard plongeant ~50°) : hors liste d'exports figée.
updateCamera.place = (ctx, rotA) => {
  const d = ctx.camDist = camDist(ctx), hz = Math.cos(ELEV) * d;
  ctx.camera.position.set(ctx.focus.x + Math.sin(rotA) * hz, ctx.focus.y + Math.sin(ELEV) * d, ctx.focus.z + Math.cos(rotA) * hz);
  ctx.camera.lookAt(ctx.focus);
};

export function consumeDrag(ctx) { // true si le geste était un glissement (le tap est alors ignoré)
  const c = ctx.cam; if (!c) return false;
  const m = c.moved; c.moved = false; return m;
}

export function setZoomTier(ctx, tier) {
  const cam = ctx.cam; cam.tier = Math.max(0, Math.min(2, tier | 0)); cam.zoomT = ZOOM_TIERS[cam.tier]; cam.idle = 0;
  return cam.tier;
}

export function recenterOn(ctx, wx, wz, seconds = 1.4) { // action ennemie majeure : regard doux vers la cible
  const cam = ctx.cam; if (!cam) return;
  cam.recX = wx - cam.focusX; cam.recZ = wz - cam.focusZ; cam.recT = seconds;
}

export function updateCamera(ctx, px, pz, dt, shake = 0) {
  const cam = ctx.cam;
  cam.focusX = px; cam.focusZ = pz; cam.idle += dt;
  if (cam.n === 0) { // inertie (damping) après le lâcher
    const d = Math.exp(-5 * dt); cam.panX += cam.velX * dt; cam.panZ += cam.velZ * dt; cam.velX *= d; cam.velZ *= d;
  }
  if (cam.recT > 0) { cam.recT -= dt; const k = 1 - Math.exp(-3 * dt); cam.panX += (cam.recX * 0.6 - cam.panX) * k; cam.panZ += (cam.recZ * 0.6 - cam.panZ) * k; }
  else if (cam.idle > IDLE_RECENTER_S && cam.n === 0) { const k = 1 - Math.exp(-1.2 * dt); cam.panX -= cam.panX * k; cam.panZ -= cam.panZ * k; }
  const len = Math.hypot(cam.panX, cam.panZ); // bornes : ressort doux au-delà de MAX_PAN (fenêtre de chunks chargés)
  if (len > MAX_PAN) { const k = (MAX_PAN + (len - MAX_PAN) * Math.exp(-10 * dt)) / len; cam.panX *= k; cam.panZ *= k; cam.velX *= 0.5; cam.velZ *= 0.5; }
  const sh = Math.sin(ctx.time * 47) * shake; // secousse directionnelle (axe attaquant -> cible)
  ctx.focus.set(px + cam.panX + (cam.sdx ?? 1) * sh, 0, pz + cam.panZ + (cam.sdz ?? 0.6) * sh);
  if (Math.abs(cam.zoomT - cam.zoomV) > 1e-3) { cam.zoomV += (cam.zoomT - cam.zoomV) * (1 - Math.exp(-7 * dt)); return true; }
  return false;
}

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
