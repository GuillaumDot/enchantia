// www/src/react_fx.js — Le corps qui réagit (rendu, retouche après le mixer, près de la caméra ; règles dans body_lang.noticeOf.startle).
// Sursaut : un coup, une mort, une chute tout près, et 0,1 s après (0,35 s pour l'ivrogne) le buste recule, les bras s'écartent, la tête
// rentre dans les épaules, le bassin plie : un ressort (pic à 0,12 s, retour en 0,6 s) dont la force baisse avec la distance et monte avec
// la peur ; le soldat sursaute à peine et porte la main à la garde ; l'enfant sursaute plus fort. Le regard part vers le bruit ensuite
// (body_fx : u.ntc). Fuite : celui qui court de peur jette un coup d'œil en arrière toutes les 1,5 à 3 s (0,5 s), le buste se vrille avec
// la tête (jusqu'à 1,9 rad à eux deux), les jambes gardent leur course.
import './idle_vary.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addMove, addUndo } from './rig_add.js';
import { spring, kick } from './hit_read.js';
import { holdLook } from './body_focus.js';
import { hash2D } from './state.js';

export const STARTLE = Object.freeze({ lag: 0.1, drunk: 0.25, w: 10.3, z: 0.45, chest: 0.12, arm: 0.25, head: 0.1, hip: 0.02, big: 0.6, child: 1.5,
  look: [1.5, 3], glance: 0.5, twist: 0.8, run: 2.2 });
const NAMES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'UpperArm_R'], KICK = kick(STARTLE.w, STARTLE.z);
const stOf = (u) => u.rxS || (u.rxS = { s: new Float32Array(2), q: -1, k: 0, side: 1, fl: 0, ft: 0, fn: 0 });

// Un bruit perçu par le corps m, de force k (body_lang.noticeOf.startle) : le sursaut part après le temps du réflexe.
export function startle(m, k, guard) {
  const u = m && m.userData; if (!u || !u.rig || u.beast || !(k > 0.05)) return false;
  const S = stOf(u), c = u.look && u.look.age === 1 ? STARTLE.child : 1;
  if (S.q >= 0 && S.k >= k * c) return false; // un sursaut plus fort est déjà en route
  S.q = STARTLE.lag + ((u.bodyK && u.bodyK.drunk > 0.3) ? STARTLE.drunk : 0); S.k = k * c;
  if (guard && u.rig.has && u.rig.has('hand_on_hilt') && !(u.spd > 0.4)) S.hilt = 1; // le soldat : la main à la garde
  return true;
}

function post(R, L, u, dt, mesh) {
  const S = u.rxS, fear = u.mood === 'fear' && (u.spd || 0) > STARTLE.run; if (!S && !fear) return;
  const st = stOf(u);
  if (st.q >= 0 && (st.q -= dt) < 0) { st.s[1] += KICK * st.k; st.k = 0; st.q = -1; if (st.hilt) { st.hilt = 0; u.rig.play(mesh, 'hand_on_hilt', undefined, { for: 2.5 }); } else if (st.s[1] > KICK * STARTLE.big && R.has('startle') && !(u.spd > 0.4)) R.play(mesh, 'startle'); }
  const x = spring(st.s, STARTLE.w, STARTLE.z, dt);
  // coup d'œil en arrière dans la fuite : toutes les 1,5-3 s, 0,5 s
  let g = 0;
  if (fear) {
    if ((st.fn -= dt) <= 0) { st.ft = STARTLE.glance; st.fn = STARTLE.look[0] + ((hash2D(u.entityId | 0, (st.fl = st.fl + 1), 0xF1EE) >>> 0) % 1000) / 1000 * (STARTLE.look[1] - STARTLE.look[0]); st.side = st.fl & 1 ? 1 : -1;
      const mv = u.mv, vx = mv ? mv.vx || 0 : 0, vz = mv ? mv.vz || 0 : 0, v = Math.hypot(vx, vz) || 1; holdLook(mesh, { x: mesh.position.x - (vx / v) * 6 + st.side * (vz / v) * 2, z: mesh.position.z - (vz / v) * 6 - st.side * (vx / v) * 2, h: 1.5, sec: STARTLE.glance, pri: 2 }); }
    if (st.ft > 0) { st.ft -= dt; g = Math.sin(Math.PI * Math.max(0, st.ft) / STARTLE.glance); }
  } else st.fn = Math.min(st.fn, 0.6);
  if (Math.abs(x) < 0.01 && g < 0.01) return;
  const T = addAxes(addOf(L, 'rxT', NAMES), mesh);
  if (Math.abs(x) >= 0.01) {
    addTurn(T, 'Chest', T.ax, -STARTLE.chest * x); addTurn(T, 'Neck', T.ax, STARTLE.head * x); addTurn(T, 'Head', T.ax, STARTLE.head * 0.5 * x); // le buste recule, la tête rentre
    addTurn(T, 'UpperArm_L', T.az, STARTLE.arm * x); addTurn(T, 'UpperArm_R', T.az, -STARTLE.arm * x); // les bras s'écartent
    addMove(T, 'Hips', 0, -STARTLE.hip * x, 0);
  }
  if (g > 0.01) { const a = st.side * STARTLE.twist * g; addTurn(T, 'Spine', addAxes.UP, a * 0.4); addTurn(T, 'Chest', addAxes.UP, a * 0.6); } // le buste se vrille avec la tête
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.rxT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
