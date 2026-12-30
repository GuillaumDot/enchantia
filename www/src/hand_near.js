// www/src/hand_near.js — La main qui va vers les choses en passant (rendu ; le héros et ceux qui sont tout près de lui). Le vieillard, l'ivrogne,
// le blessé longent le mur une main dessus, à qui la nuit est noire avance à tâtons, l'enfant laisse traîner ses doigts sur la barrière, le
// transi tend la main au brasero en passant, l'étourdi s'y brûle et la retire d'un coup. affords.js décide (qui, quelle chose), decor_field.js
// dit où est la vraie surface, anim_touch.reachFor y mène la main ; body_clear.js empêche d'y entrer. Le corps se rapproche de 72 cm au plus, dans sa case
// (u.clr, un pas de côté par-dessus la route) ; le héros, lui, ne dévie jamais : seule sa main bouge, et rien ne dure s'il court ou agit.
import { getNpc, hash2D } from './state.js';
import { fieldAt } from './decor_field.js';
import { reachFor } from './anim_touch.js';
import { handsOf } from './hands_free.js';
import { touchAt, handPlan, walkerOf } from './affords.js';

export const HANDN = Object.freeze({ on: 1, side: 0.2, ahead: 0.1, palm: 0.1, arm: 0.58, see: 1.3, every: 0.4, v0: 0.3, v1: 2.35, shift: 0.72, rate: 0.85, back: 1.2, max: 6, mark: 99.5, lost: 0.3 }); // m, m/s, s ; mark : la prise est la nôtre
const o = { d: 0, gx: 0, gz: 0, bot: 0, top: 0, sx: 0, sz: 0 }, C = { x: 0, y: 0, z: 0, d: 0, gx: 0, gz: 0, a: null }, W = {}, N = {}, HOLD = { lean: [3, 7], feel: [4, 9], trail: [1.2, 3.2], warm: [0.7, 1.4], burn: [0.05, 0.05] };
let T = 0, live = 0;

// La surface à toucher du côté sd (+1 gauche, -1 droite), à hauteur de main : remplit C, ou rend faux.
function surface(s, F, m, u, sd) {
  const y = m.rotation.y, lx = Math.cos(y) * sd, lz = -Math.sin(y) * sd, qx = m.position.x + lx * HANDN.side + Math.sin(y) * HANDN.ahead, qz = m.position.z + lz * HANDN.side + Math.cos(y) * HANDN.ahead;
  if (!fieldAt(F, qx, qz, o)) return false; if (o.d > HANDN.see) return false; if (o.d < 0.05) return false; if (-(o.gx * lx + o.gz * lz) < 0.55) return false;
  const x = qx - o.gx * o.d, z = qz - o.gz * o.d, a = touchAt(s, Math.round((x - o.gx * 0.2) / 2), Math.round((z - o.gz * 0.2) / 2)); if (!a) return false;
  const k = m.scale.y || 1, feet = m.position.y - ((u.mv && u.mv.lift) || 0); let h = feet + a.h * k; const top = o.top - feet;
  if (top < 0.6 * k || o.bot > h + 0.05) return false; if (o.top < h) h = o.top + 0.03; // plus bas que la main : elle se pose dessus
  C.d = o.d; C.gx = o.gx; C.gz = o.gz; const g = a.hot ? 0.32 : HANDN.palm; C.x = x + o.gx * g; C.y = a.hot ? feet + 1.15 * k : h; C.z = z + o.gz * g; C.a = a; return true;
}
const free = (u, R) => !u.beast && R && R.flow && !R.flow.act && !u.hold && !u.tote && !u.seat && !u.lift && !u.off && !u.duo && !u.vlt && !u.pint && !u.push && !(u.strain > 0.05) && u.spd > HANDN.v0 && u.spd < HANDN.v1 && handsOf(u.act || '') < 2;
function drop(u) { const r = u.reach, S = u.hnS; if (r && r.h === HANDN.mark) { r.h = Math.max(0, r.t - r.a); } S.how = ''; S.t = T + 1.2; }

function one(s, F, i, m, dt, hero) {
  const u = m.userData, R = u.rig, S = u.hnS || (u.hnS = { how: '', t: T + ((i * 13) % 10) / 20, sd: 0, end: 0, lost: 0, x: 0, y: 0, z: 0, cd: 0 });
  if (!free(u, R)) { if (S.how) drop(u); return; }
  if (!S.how) {
    if (T < S.t || live >= HANDN.max || (u.reach && u.reach.h !== HANDN.mark)) return; S.t = T + HANDN.every;
    const sd = (hash2D(i, 3, s.day) & 1) && handsOf(u.act || '') === 0 ? -1 : 1, on = surface(s, F, m, u, sd) ? sd : handsOf(u.act || '') === 0 && surface(s, F, m, u, -sd) ? -sd : 0; if (!on) return;
    if (hero && C.d > HANDN.arm) return;
    const h = ((hash2D(i * 31 + (Math.round(C.x / 6) | 0), Math.round(C.z / 6) * 7 + Math.floor(s.minute / 20), s.seed ^ 0x4a9d) >>> 0) % 1000) / 1000, how = handPlan(walkerOf(s, i, W), C.a, h);
    if (!how || (how === 'burn' && T < S.cd)) { S.t = T + 1.5; return; }
    const H = HOLD[how]; S.how = how; S.sd = on; S.end = T + H[0] + h * (H[1] - H[0]) + 0.4; S.lost = 0; S.x = C.x; S.y = C.y; S.z = C.z; S.near = 0;
  } else if (!surface(s, F, m, u, S.sd)) { if ((S.lost += dt) > HANDN.lost) drop(u); return; }
  live++; S.lost = 0;
  if (!hero && S.how !== 'warm' && S.how !== 'burn') { const c = u.clr || (u.clr = [0, 0]), n = -(c[0] * C.gx + c[1] * C.gz), q = (Math.max(0, Math.min(HANDN.rate, (C.d - HANDN.arm + 0.14) * 3)) + (n > 0 ? n * HANDN.back : 0)) * dt; if (n < HANDN.shift) { c[0] -= C.gx * q; c[1] -= C.gz * q; } } // il se rapproche du mur, et y reste (back : ce que body_clear.js rend)
  const k = Math.min(1, dt * 14); S.x += (C.x - S.x) * k; S.y += (C.y - S.y) * k; S.z += (C.z - S.z) * k;
  if (!S.near) { if (C.d > HANDN.arm) { if (T > S.end) drop(u); return; } S.near = 1; S.x = C.x; S.y = C.y; S.z = C.z; const r = reachFor(m, S.x, S.y, S.z, { hand: S.sd > 0 ? 'L' : 'R', in: S.how === 'burn' ? 0.16 : 0.38, hold: HANDN.mark, out: 0.45, k: S.how === 'lean' ? 1 : 0.94 }); if (!r) return drop(u); }
  const r = u.reach; if (!r || r.h !== HANDN.mark) { S.how = ''; S.t = T + 3; return; } // un autre geste a pris la main
  r.p.set(S.x, S.y, S.z);
  if (S.how === 'burn' && r.t > 0.18) { drop(u); u.reach = null; S.cd = T + 90; if (R.has('hot_hand')) R.play(m, 'hot_hand'); return; }
  if (T > S.end || C.d > HANDN.arm + 0.12) drop(u);
}

// Chaque image (anim_sim.stepSimAnim). L.near : êtres visibles autour du héros ; la carte du décor (ctx.obst.F) couvre 6 m autour de lui.
export function stepHandNear(ctx, s, dt) {
  const F = ctx.obst && ctx.obst.F, L = ctx.npcLife; if (!HANDN.on || !F || !L || s.combat) return; T += dt; live = 0;
  const pm = ctx.entityMeshes.get(s.playerIdx + 1), P = getNpc(s, s.playerIdx, N); if (pm && P.bitFlags) one(s, F, s.playerIdx, pm, dt, true);
  for (const it of L.near) { const u = it.mesh.userData; if (it.d2 < 42) one(s, F, it.i, it.mesh, dt, false); else if (u.hnS && u.hnS.how) drop(u); }
}
