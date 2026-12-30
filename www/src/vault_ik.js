// www/src/vault_ik.js — Les mains et les pieds de qui franchit (humain riggé proche, après le clip : vault_fx.js tient le corps, u.vlt). La main
// se pose sur le vrai dessus de l'obstacle et n'en bouge plus tant que le corps passe ; le pied d'appui se cale où il doit ; l'autre reste au-dessus
// de ce qu'il survole, et ne s'enfonce pas dans le sol au départ ni à l'arrivée. Deux os par membre (climb_ik.twoBone), défaits à l'image suivante.
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { twoBone } from './climb_ik.js';
import { holdW } from './vault_path.js';
import { profOver as top } from './vault_prof.js';
import { groundSmooth } from './loco.js';

// palm : le poignet au-dessus de l'appui ; span : le bras tendu, en part de la hanche ; arm : de combien l'épaule passe la main (m) avant qu'elle lâche, et sur combien ; sole : la cheville au-dessus de ce qu'elle survole ; slope, round, reach : l'enveloppe qui fait lever le pied à l'avance (pente en m/m, au pas et en courant ; side : devant et derrière un mur qu'il longe (m) ; fast : ce qu'un membre tourne au plus, rad/s ; arrondi, portée en m).
export const VIK = Object.freeze({ palm: 0.075, span: 0.6, arm: [0.16, 0.24], sole: 0.105, gap: 0.05, slope: [2.2, 1.45], side: [0.13, 0.1], fast: 17, reach: 0.8, round: [0.1, 0.16] });
const SWING = [[0.6, 0.86], [0.12, 0.42]]; // à cheval : quand chaque jambe passe par-dessus (la gauche, la droite)
const vT = new THREE.Vector3(), vP = new THREE.Vector3(), vE = new THREE.Vector3();
const at = (V, s, c, y, out) => out.set(V.O.x + V.ux * s + V.nx * c, V.y0 + y, V.O.z + V.uz * s + V.nz * c);

function hand(C, V, h) {
  const side = V.mir ? 1 - h[0] : h[0], S = C.b[side ? 'UpperArm_R' : 'UpperArm_L'].getWorldPosition(vE), far = (S.x - V.O.x) * V.ux + (S.z - V.O.z) * V.uz - (V['h' + side] || [h[1]])[0], w = holdW(V.x, h[3], h[4]) * (far < VIK.arm[0] ? 1 : Math.max(0, 1 - (far - VIK.arm[0]) / VIK.arm[1])), o = V['w' + side] = w; if (o < 0.01) return; // l'épaule a passé la main : elle lâche avant de tirer dessus
  const g = side ? 1 : -1, c = V.c + g * h[2] * (V.P.hip / 0.95);
  const key = 'h' + side; let q = V[key]; if (!q) { q = V[key] = [h[1], 0]; let b = -1; for (let k = -2; k <= 2; k++) { const s = Math.max(0, Math.min(V.d, h[1] + k * 0.06)), t = top(V, s, c, 0.07); if (t > b + 0.015) { b = t; q[0] = s; } } q[1] = b > V.H - 0.45 ? b : V.H; } // le meilleur appui sous la paume, une fois pour toutes
  const o2 = V.mv === 'over' ? 0 : -0.25; vP.set(V.nx * g * 0.8 - V.ux * 0.5, o2, V.nz * g * 0.8 - V.uz * 0.5); at(V, q[0], c, q[1] + VIK.palm, vT); const k = V.x > (h[3] + h[4]) / 2 ? w * Math.max(0, Math.min(1, 1 - (S.distanceTo(vT) - VIK.span * V.P.hip) / 0.12)) : w; V['w' + side] = k; // le corps se redresse : la main lâche avant d'être tirée
  twoBone(C, side, vT, vP, k, k * 0.6); // hissé (over) : le coude passe par le côté
}

function foot(C, V, h, side) { // le pied qui prend appui
  const w = holdW(V.x, h[3], h[4], 0.1); if (w < 0.01) return 0; const c = V.c + (side ? 1 : -1) * h[2], y = h[5] >= 1 ? Math.max(top(V, h[1], c, 0.08), V.H - 0.3) + VIK.sole : V.H * h[5];
  vP.set(V.ux, 0.35, V.uz); twoBone(C, 2 + side, at(V, h[1] - (h[5] < 1 ? 0.12 : 0), c, y, vT), vP, w, w * 0.4); return w;
}

function clear(C, V, side) { // le pied au-dessus de ce qu'il survole
  const E = C.b[side ? 'Foot_R' : 'Foot_L']; E.getWorldPosition(vE); const dx = vE.x - V.O.x, dz = vE.z - V.O.z, s = dx * V.ux + dz * V.uz, c = dx * V.nx + dz * V.nz; const a = VIK.slope[V.P.v0 > 2.5 ? 1 : 0], r = VIK.round[V.P.v0 > 2.5 ? 1 : 0]; let f = groundSmooth(V.h, vE.x, vE.z) - V.y0 + VIK.sole - 0.02;
  if (s > -VIK.reach - 0.2 && s < V.d + VIK.reach + 0.2) for (let k = -VIK.reach; k <= VIK.reach + 1e-6; k += 0.1) { const t = top(V, s + 0.06 + k, c, 0.09); if (t > 0.05) f = Math.max(f, t + VIK.sole + VIK.gap - (Math.hypot(k, r) - r) * a); }
  const y = vE.y - V.y0; if (y >= f) return; vT.copy(vE); vT.y = V.y0 + f; vP.set(V.ux, 0.5, V.uz); twoBone(C, 2 + side, vT, vP, 1, 0);
}

// Par-dessus un mur, ou assis dessus, le pied qui pend ne monte pas en l'air : il est repoussé de la pierre, par devant, par derrière ou par le dessus, au plus court.
function skirt(C, V, side, w) {
  C.b[side ? 'Foot_R' : 'Foot_L'].getWorldPosition(vE); const dx = vE.x - V.O.x, dz = vE.z - V.O.z, s = dx * V.ux + dz * V.uz, c = dx * V.nx + dz * V.nz, y = vE.y - V.y0, [f, b] = VIK.side, hs = V.o.s; if (s <= -f || s >= V.d + b) return;
  const up = top(V, Math.max(0, Math.min(V.d, s)), c, 0.09) + VIK.sole - y; if (up <= 0) return; let q = s, r = up; if (hs < V.d / 2 && s + f < r) { q = -f; r = s + f; } if (hs > V.d / 2 && V.d + b - s < r) { q = V.d + b; r = 0; }
  at(V, q, c, y + (q === s ? up : 0), vT); vP.set(V.ux, 0.5, V.uz); twoBone(C, 2 + side, vT, vP, w, 0);
}

// Aucun membre ne claque : ce que les appuis demandent d'une image à l'autre est tenu à VIK.fast, et encore un instant après avoir touché le sol.
function calm(C, dt, on) {
  if (on) C.vt = 0.25; else if (!(C.vt > 0)) return; else C.vt -= dt; const Q = C.vq || (C.vq = {}), m = VIK.fast * dt; if (!on && C.vt <= 0) { C.vq = null; return; }
  for (const n in C.b) { if (n === 'Hips') continue; const b = C.b[n], p = Q[n]; if (!p) { Q[n] = b.quaternion.clone(); continue; } const a = p.angleTo(b.quaternion); if (a > m) { twoBone.mark(C, n); b.quaternion.copy(p.slerp(b.quaternion, m / a)); } p.copy(b.quaternion); }
}

const post = ANIM_HOOKS.climbPost;
ANIM_HOOKS.climbPost = (R, L, u, dt, mesh) => {
  if (post) post(R, L, u, dt, mesh); const V = u.vlt, on = !!V && V.ph === 1 && V.near; if (!on && !(L.climb && L.climb.vt > 0)) return;
  const C = twoBone.of(L); if (!C.ok) return; mesh.updateWorldMatrix(true, true);
  if (on) {
    for (const h of V.P.hands) hand(C, V, h);
    for (let side = 0; side < 2; side++) { let w = 0; const F = V.P.feet.filter((q) => (V.mir ? 1 - q[0] : q[0]) === side); for (const h of F) if (h[5] < 1) w = Math.max(w, holdW(V.x, h[3], h[4], 0.1)); const sw = SWING[(V.mir ? 1 - side : side)]; if (V.mv === 'over' || (V.mv === 'strad' && !(V.x > sw[0] && V.x < sw[1]))) skirt(C, V, side, 1 - w); else clear(C, V, side); for (const h of F) foot(C, V, h, side); } // d'abord au-dessus de ce qu'il survole, puis sur son appui : le pied n'y monte jamais au travers
  }
  calm(C, dt, on); for (const n of C.on) C.q1[n].copy(C.b[n].quaternion);
};
ANIM_HOOKS.climbPost.base = post; // la chaîne sans ce maillon (tools/pw/vault.mjs --live le remplace)
