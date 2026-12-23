// www/src/knock_fx.js — Celui qui toque (knock.js, événement knock) vient devant la porte, lui fait face et frappe (clip knock), puis attend
// tourné vers elle qu'on lui réponde ; dès qu'il repart (on lui a ouvert, ou il s'en va), la marche reprend. Rendu seul.
// État du corps : u.knS = { sp : où il se tient, yaw : le cap de la porte, t, f, p (a frappé) }.
import './anim_inert.js'; // il pose rigLast : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';

const CM = 2, KN = Object.freeze({ gap: 0.55, far: 2.9, near: 0.15, late: 1.7, turn: 0.3, face: 0.6, keep: 5 }); // gap : m devant le battant ; late : s au plus pour y venir ; keep : s tourné vers la porte
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function knockFx(mesh, r, clk = null) { // clk : l'horloge du rendu (ctx.time) ; r : la pièce (r.in, la case derrière la porte ; r.out, le seuil)
  const u = mesh.userData; if (!r || !r.in || !u.rig || u.sitS) return false;
  const dx = r.in[0] - r.out[0], dz = r.in[1] - r.out[1], l = Math.hypot(dx, dz) || 1, x = (r.in[0] + r.out[0]) / 2 * CM, z = (r.in[1] + r.out[1]) / 2 * CM;
  u.knS = { sp: { x: x - (dx / l) * KN.gap, z: z - (dz / l) * KN.gap }, yaw: Math.atan2(dx, dz), t: 0, f: 0, p: 0, clk, t0: clk ? clk.time : 0 }; return true;
}

export function stepKnock(u, R, dt, mesh) {
  const Q = u.knS; if (!Q) return; Q.t += dt;
  const p = mesh.position, d = Math.hypot(Q.sp.x - p.x, Q.sp.z - p.z);
  if (Q.t > KN.keep || (Q.clk && Q.clk.time - Q.t0 > KN.keep) || u.fight || u.seat || (Q.p && (u.spd || 0) > 0.4) || (!Q.p && d > KN.far && Q.t > KN.late)) { if (u.spot === Q.sp) u.spot = null; u.knS = null; return; }
  if (!Q.p && Q.t < KN.late && !(d < KN.near && u.spd < 0.2) && !Q.f) { if (d < KN.far) { Q.sp.tx = undefined; u.spot = Q.sp; } return; } // il finit de venir
  u.faceT = Q.yaw; if (Q.p) return;
  Q.f += dt; if (Math.abs(wrap(Q.yaw - mesh.rotation.y)) < KN.turn || Q.f > KN.face) { Q.p = 1; if (R.has('knock')) R.play(mesh, 'knock'); }
}

const last = ANIM_HOOKS.rigLast; // rigLast, pas rigPost : il toque aussi au-delà de 15 m (u.lodNear)
ANIM_HOOKS.rigLast = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); if (u.knS && dt > 0) stepKnock(u, R, dt, mesh); };
