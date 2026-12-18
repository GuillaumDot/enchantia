// www/src/climb_look_fx.js — Le regard par-dessus l'épaule d'un grimpeur (rendu, LOOK0 seul ; la règle : climb_look.js). Les yeux vont
// vers la source (body_focus.holdLook, priorité 2) ; quand elle est dans le dos, la tête tourne autant qu'elle peut du côté où elle est
// (droite ou gauche) et s'abaisse vers le sol. Avant les membres sur les prises (climb_ik.js, sous climb_cog.js) : le bassin s'écarte de la
// paroi (7 cm) et le buste s'ouvre du même côté (11° de plus que ce que le regard prend déjà, 25° en tout), si bien que l'IK tend le bras
// opposé ; aucune prise n'est lâchée. Le geste se fond en 0,2 s, à l'aller comme au retour.
import './climb_cog.js'; // ses crochets d'abord : on se pose avant lui (le bassin et le buste), l'IK suit
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { MATH_CAPS } from './data_world.js';
import { holdLook } from './body_focus.js';
import { addOf, addTurn, addUndo } from './rig_add.js';

const CM = MATH_CAPS.CELL_M, ON = new Set(), NAMES = ['Hips', 'Spine', 'Chest'], UP = new THREE.Vector3(0, 1, 0), vP = new THREE.Vector3();
export const CLOOK = Object.freeze({ fade: 5, chest: 0.19, out: 0.07, side: 1.35, h: 0.9, far: 2 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Chaque image (climb_fx.stepClimbFx) : qui regarde, vers où ; le poids du geste monte et redescend.
export function stepLookFx(s, M, dt) {
  const U = s.up && s.up.on; if (!U) return 0;
  for (const key in U) {
    const c = U[key]; if (!(c.lk > 0) || c.lkW > 0) continue;
    const m = M.get(+key + 1), u = m && m.userData; if (!u || !u.rig || u.lodNear === false || u.beast) continue;
    const S = u.clkS || (u.clkS = { w: 0, on: 0, sd: 1, n: -1, i: -1 });
    S.on = 1; S.i = +key; ON.add(m); if (S.n === c.lkN) continue; S.n = c.lkN; // un nouveau regard
    const x = c.lkx * CM, z = c.lky * CM, a = wrap(Math.atan2(x - m.position.x, z - m.position.z) - m.rotation.y);
    S.sd = a > 0.05 ? 1 : a < -0.05 ? -1 : ((+key) & 1 ? 1 : -1); // le côté où est la source (droit devant ou derrière : selon l'être)
    const b = m.rotation.y + S.sd * Math.min(Math.abs(a), CLOOK.side), d = Math.max(CLOOK.far, Math.hypot(x - m.position.x, z - m.position.z));
    holdLook(m, { x: m.position.x + Math.sin(b) * d, z: m.position.z + Math.cos(b) * d, h: CLOOK.h - (u.lift || 0), sec: c.lk / 10, pri: 2 });
  }
  for (const m of ON) {
    const u = m.userData, S = u.clkS, k = s.up.on[S.i], live = !!k && k.lk > 0 && !(k.lkW > 0) && m.parent !== null;
    if (!live) S.on = 0;
    S.w += (S.on - S.w) * Math.min(1, dt * CLOOK.fade);
    if (!S.on && S.w < 0.01) { S.w = 0; ON.delete(m); }
  }
  return ON.size;
}

// Avant climb_cog (donc avant l'IK) : bassin écarté de la paroi, buste ouvert du côté du regard.
function before(L, u, G) {
  const S = u.clkS, w = S.w * (G.w[0] > 0.5 ? 1 : G.w[0] * 2); if (w < 0.01) return;
  const T = addOf(L, 'clkT', NAMES), H = T.b.Hips; if (!H) return;
  H.getWorldPosition(vP).addScaledVector(G.n, CLOOK.out * w);
  if (!T.pOn) { T.p0 = (T.p0 || new THREE.Vector3()).copy(H.position); T.pOn = true; } H.parent.worldToLocal(vP); H.position.copy(vP); T.p1 = (T.p1 || new THREE.Vector3()).copy(H.position);
  H.updateWorldMatrix(true, true);
  addTurn(T, 'Spine', UP, S.sd * CLOOK.chest * 0.4 * w); addTurn(T, 'Chest', UP, S.sd * CLOOK.chest * 0.6 * w); H.updateWorldMatrix(false, true);
}
function undo(T) { addUndo(T); if (!T || !T.pOn) return; const H = T.b.Hips; if (H.position.equals(T.p1)) H.position.copy(T.p0); T.pOn = false; }

const pre = ANIM_HOOKS.climbPre, post = ANIM_HOOKS.climbPost;
ANIM_HOOKS.climbPre = (R, L) => { if (pre) pre(R, L); undo(L.clkT); }; // défait après climb_cog : posé avant lui
ANIM_HOOKS.climbPost = (R, L, u, dt, mesh) => {
  const G = u.grip; if (u.clkS && u.clkS.w > 0 && G && G.n && G.w && !u.beast) before(L, u, G);
  if (post) post(R, L, u, dt, mesh);
};
