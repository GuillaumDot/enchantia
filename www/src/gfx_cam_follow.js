// www/src/gfx_cam_follow.js — Suivi caméra : héros lissé (position du mesh, pas la case), anticipation dans le sens de marche,
// hauteur du sol lissée, cadrage automatique du combat (tous les combattants à l'écran, acteur du tour mis en avant), anti-collision terrain.
import { getNpc } from './state.js';
import { groundSmooth } from './loco.js';

const LEAD_S = 0.35, LEAD_MAX = 2.6, FOLLOW_K = 7, SNAP_M = 18, EYE_Y = 0.9, CB_R = 22, CLEAR_M = 1.1;
const _n = {}, ease = (k, dt) => 1 - Math.exp(-k * dt);

function hAt(ctx, wx, wz) { // sol lissé sous un point monde (fenêtre 64x64 cases de 2 m, même surface que les pieds : loco.groundSmooth)
  const h = ctx.hmap; if (!h) return 0;
  const v = groundSmooth(h, wx, wz);
  return v === v ? v : 0;
}

function meshOf(ctx, s, idx) {
  if (!s || idx < 0) return null;
  const m = ctx.entityMeshes && ctx.entityMeshes.get(getNpc(s, idx, _n).entityId);
  return m && m.visible ? m : null;
}

// Met à jour cam.focusX/Z (lissés + anticipation), cam.fy, et en combat cam.offX/offZ (décalage), cam.fitD (recul), cam.pMin (plongée).
export function stepFollow(ctx, px, pz, dt) {
  const cam = ctx.cam, s = cam.s, p = cam.p;
  const pm = p && ctx.entityMeshes ? ctx.entityMeshes.get(p.entityId) : null;
  const tx = pm ? pm.position.x : px, tz = pm ? pm.position.z : pz;
  if (cam.tx === undefined || Math.hypot(tx - cam.tx, tz - cam.tz) > SNAP_M) { // 1re frame ou téléportation : coupe franche
    cam.tx = cam.focusX = tx; cam.tz = cam.focusZ = tz; cam.leadX = cam.leadZ = 0; cam.fy = hAt(ctx, tx, tz) + EYE_Y + (ctx.camLift || 0);
    cam.offX = cam.offZ = cam.fitD = cam.pMin = cam.cw = 0;
  }
  const vx = (tx - cam.tx) / Math.max(dt, 1e-3), vz = (tz - cam.tz) / Math.max(dt, 1e-3); cam.tx = tx; cam.tz = tz;
  let lx = vx * LEAD_S, lz = vz * LEAD_S; const ll = Math.hypot(lx, lz);
  if (ll > LEAD_MAX) { lx *= LEAD_MAX / ll; lz *= LEAD_MAX / ll; }
  const inCb = !!(s && s.combat);
  if (inCb) lx = lz = 0; // pas d'anticipation en combat (tour par tour)
  const kl = ease(ll > 0.05 ? 2.5 : 1.2, dt); cam.leadX += (lx - cam.leadX) * kl; cam.leadZ += (lz - cam.leadZ) * kl;
  const kf = ease(FOLLOW_K, dt);
  cam.focusX += (tx + cam.leadX - cam.focusX) * kf; cam.focusZ += (tz + cam.leadZ - cam.focusZ) * kf;
  cam.fy += (hAt(ctx, cam.focusX, cam.focusZ) + EYE_Y + (ctx.camLift || 0) - cam.fy) * ease(4, dt); // camLift : héros sur le rempart (ward_fx.js)
  frameCombat(ctx, cam, s, tx, tz, inCb, dt);
}

function frameCombat(ctx, cam, s, tx, tz, inCb, dt) {
  let ox = 0, oz = 0, fit = 0, pmin = 0;
  if (inCb) {
    const cb = s.combat; let x0 = tx, x1 = tx, z0 = tz, z1 = tz, ax = tx, az = tz;
    for (let i = 0; i < cb.n; i++) {
      const m = meshOf(ctx, s, cb.slots[i]); if (!m || m.userData.anim === 'die') continue;
      const mx = m.position.x, mz = m.position.z; if (Math.hypot(mx - tx, mz - tz) > CB_R) continue;
      if (mx < x0) x0 = mx; if (mx > x1) x1 = mx; if (mz < z0) z0 = mz; if (mz > z1) z1 = mz;
      if (i === cb.turn) { ax = mx; az = mz; }
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2 + 3;
    ox = (cx - tx) * 0.7 + (ax - cx) * 0.25; oz = (cz - tz) * 0.7 + (az - cz) * 0.25; // centre du combat, penché vers l'acteur du tour
    const half = Math.tan((ctx.camera.fov || 30) * Math.PI / 360) * Math.min(1, ctx.camera.aspect || 1);
    fit = Math.min(52, r / Math.max(0.1, half)); pmin = 0.86; // plongée tactique ~50° : on lit qui est où
  }
  const k = ease(inCb ? 3 : 2, dt);
  cam.offX += (ox - cam.offX) * k; cam.offZ += (oz - cam.offZ) * k;
  cam.fitD += (fit - cam.fitD) * k; cam.pMin += (pmin - cam.pMin) * k;
}

// Anti-collision : si une colline coupe le segment héros -> caméra, on relève l'inclinaison (montée rapide, retour lent).
export function clearTerrain(ctx, yaw, pitch, dist, colP, dt) {
  const f = ctx.focus, sy = Math.sin(yaw), cy = Math.cos(yaw);
  let need = 0;
  for (let i = 2; i <= 10; i++) {
    const t = i / 10, hz = Math.cos(pitch) * dist * t, x = f.x + sy * hz, z = f.z + cy * hz;
    const h = hAt(ctx, x, z) + CLEAR_M - f.y, req = Math.atan2(h, Math.max(0.5, hz));
    if (req - pitch > need) need = req - pitch;
  }
  return colP + (Math.min(0.6, need) - colP) * ease(need > colP ? 10 : 1.5, dt);
}
