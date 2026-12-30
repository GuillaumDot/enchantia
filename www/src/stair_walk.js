// www/src/stair_walk.js — Le corps dans l'escalier ou à l'échelle : il fait vraiment le chemin, marche après marche, sans écran noir. On lui donne une
// ligne de points (au pied, en haut, à la sortie), la hauteur entre les deux sols, et ce qui change de niveau (swap) : cela se fait à mi-hauteur, quand il
// est entre les deux, et la caméra le suit de son ressort. Tant qu'il y est, lui seul place le corps (u.vlt, comme au-dessus d'une barrière :
// loco.stepLocomotion) et le stick attend. Pris dans un combat ou perdu de vue, il est posé où la simulation le dit. Escaliers : stairs_fx.js ; mines : mine_fx.js.
import { groundSmooth, stepLocomotion } from './loco.js';

const PACE = 2.3, RUNG = 1.75, SWAP = 0.5, LATE = 6, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // m/s le long de la volée, à l'échelle ; part de la montée où l'on change de niveau ; s au plus

// W : { pts: [[x, z, montée 0 à 1]], H, up, yaw (face à l'échelle, sinon il regarde où il va), flat (cave : les deux sols sont dessinés à la même hauteur) }
export function stairWalk(app, mesh, W, swap) {
  const u = mesh.userData, p = mesh.position, P = [[p.x, p.z, W.up ? 0 : 1], ...W.pts], cum = [0]; let sw = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * W.H); if (a[2] !== b[2]) sw = cum[i - 1] + l * (W.up ? SWAP : 1 - SWAP); cum.push(cum[i - 1] + l); }
  const V = { app, mesh, W, P, cum, sw, swap, d: 0, v: Math.min(PACE, u.spd || 0), t: 0, i: 0, ox: 0, hi: !W.up, want: false, done: false, end: false, air: false, ph: -1, step: body };
  stepLocomotion.mv(mesh); u.vlt = V; u.spot = null; app.stairV = V; app.move = null; return V;
}
stairWalk.busy = (app) => !!app.stairV;

function body(mesh, tx, tz, dt, hmap) { // à la place de la marche (loco.js), this = V
  const V = this, { W, P, cum } = V, u = mesh.userData, mv = u.mv, p = mesh.position; if (!(dt > 0) || !(dt < 1) || !hmap) return true;
  const rung = W.yaw !== undefined && P[V.i][2] !== (P[V.i + 1] || P[V.i])[2]; V.v += ((rung ? RUNG : PACE) - V.v) * Math.min(1, dt * 7);
  V.d += V.v * dt; if (!V.done && V.d >= V.sw) { V.d = V.sw; V.want = true; } const L = cum[cum.length - 1]; if (V.d >= L) { V.d = L; V.end = true; }
  while (V.i < P.length - 2 && V.d > cum[V.i + 1]) V.i++; const a = P[V.i], b = P[V.i + 1], k = Math.min(1, (V.d - cum[V.i]) / Math.max(1e-3, cum[V.i + 1] - cum[V.i])), h = a[2] + (b[2] - a[2]) * k;
  const dx = b[0] - a[0], dz = b[1] - a[1], x = a[0] + dx * k + V.ox, z = a[1] + dz * k, g = groundSmooth(hmap, x, z); mv.lift = V.hi ? (h - 1) * W.H : h * W.H; mv.bl = 0; p.set(x, g + mv.lift, z);
  const yaw = rung ? W.yaw : Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : mesh.rotation.y; mesh.rotation.y = wrap(mesh.rotation.y + wrap(yaw - mesh.rotation.y) * Math.min(1, dt * 10)); mesh.rotation.x *= 0.8; mesh.rotation.z *= 0.8;
  mv.yaw = mv.hd = mesh.rotation.y; mv.vx = mv.vz = 0; mv.tx = tx; mv.tz = tz; mv.lt = 0; mv.tw = 0; u.spd = V.v * 0.75; u.rate = 0.95; return true;
}

function leave(V) { const u = V.mesh.userData; if (u.vlt === V) u.vlt = null; V.app.stairV = null; }
// À chaque image (input_move.js, avant que la pièce et la galerie se redessinent) : change de niveau au bon moment, rend la main à l'arrivée.
stairWalk.step = (app, dt) => {
  const V = app.stairV; if (!V) return; V.t += dt; if (V.mesh.userData.vlt !== V) { app.stairV = null; return; }
  const s = app.state, late = V.t > LATE, stop = !!s.combat || app.dead; if (stop && !V.done) { leave(V); return; }
  if ((V.want || late) && !V.done) {
    V.done = true; const x0 = V.mesh.position.x, q = V.swap(); if (!q || !q.ok) { leave(V); return; } // refusé en chemin : il redescend sur son sol
    V.hi = !V.hi; V.ox += V.mesh.position.x - x0; if (V.W.flat) stairWalk.shift(app.ctx, V.W.up ? -V.W.H : V.W.H);
  }
  if (V.end || late || stop) leave(V);
};
stairWalk.shift = (ctx, dy) => { const c = ctx && ctx.cam; if (!c || c.tx === undefined) return; c.fy += dy; c.gy += dy; ctx.focus.y += dy; }; // la caméra change de repère avec lui
