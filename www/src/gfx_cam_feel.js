// www/src/gfx_cam_feel.js — Le poids de la caméra en jeu (loi : cam_feel.js) : lit le héros et ce qui arrive, puis pose l'effet après la
// vue de jeu ou le plan en cours, par une petite rotation de la caméra sur elle-même : le point visé (lumière, ombres, lucarne du
// feuillage) ne tremble pas avec l'image. Chocs : app.shake (coups), chute du héros, foudre et éboulement tout proches.
import { feelState, kickFeel, stepFeel } from './cam_feel.js';

const I = { shake: 0, dx: 0, dz: 0, vx: 0, vz: 0, rx: 1, rz: 0, hurt: 0, drunk: 0, fight: false, on: true };
const BOOM = { lightning: [0.5, 26], roof_fall: [0.45, 16], cave_in: [0.5, 20], collapse: [0.3, 12], work_fall: [0.28, 14] }; // force, portée (m) : plus c'est loin, moins ça secoue

// Par image (updateCamera), après stepFollow : vitesse filtrée du héros, sens du choc, état du corps.
export function feelIn(ctx, dt, shake) {
  const cam = ctx.cam, s = cam.s, p = cam.p, F = cam.fl || (cam.fl = feelState());
  I.on = !(s && s.settings && s.settings.shake === false); I.shake = shake || 0; I.dx = cam.sdx ?? 0.7; I.dz = cam.sdz ?? 0.7;
  I.vx = cam.hvx || 0; I.vz = cam.hvz || 0; I.rx = Math.cos(cam.yaw); I.rz = -Math.sin(cam.yaw); I.fight = !!(s && s.combat);
  const hp = p && p.maxHp > 0 ? p.hp / p.maxHp : 1; I.hurt = hp > 0 && hp < 0.3 ? 1 - hp / 0.3 : 0; I.drunk = p && p.intox > 90 ? Math.min(1, (p.intox - 90) / 110) : 0; // body.js : ivre à 90, ivre mort à 200
  return stepFeel(F, I, dt);
}

// Après la pose (jeu ou plan) : rotation locale, recul du choc ; hors plan, la focale de jeu s'ouvre un peu avec la vitesse.
export function applyFeel(ctx, live, fov0) {
  const F = ctx.cam && ctx.cam.fl, c = ctx.camera; if (!F) return;
  if (F.x || F.y || F.z) { const k = live ? 0.45 : 1; c.position.x += F.x * k; c.position.y += F.y * k; c.position.z += F.z * k; } // de près, le même recul se verrait deux fois plus
  if (F.yaw) c.rotateY(F.yaw); if (F.el) c.rotateX(F.el); if (F.roll) c.rotateZ(F.roll);
  if (!live) { const f = fov0 + F.fov; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } }
}

// Lot d'événements (fx_router, par feedShots) : ce qui ébranle sans passer par app.shake.
export function feedFeel(app, ev) {
  const ctx = app.ctx, s = app.state, cam = ctx && ctx.cam; if (!cam || !cam.fl || (s.settings && s.settings.shake === false)) return;
  for (const e of ev) {
    if (e.t === 'climb_fall' && e.idx === s.playerIdx) kickFeel(cam.fl, 0.12, 0, 0, e.h || 1); // reçu au sol : la caméra se tasse avec lui
    const b = BOOM[e.t]; if (!b || e.x === undefined) continue;
    const d = Math.hypot(e.x * 2 - cam.focusX, e.y * 2 - cam.focusZ), k = b[0] * (1 - d / b[1]); if (k > 0.04) kickFeel(cam.fl, k, 0.3, 0.3);
  }
}
