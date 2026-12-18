// www/src/brag_fx.js — Intimider avant le combat, l'arme lourde qui pèse en garde (rendu, retouche après heed_fx ; règles dans brag.js) :
//  - intimider : au début du combat (les deux premiers hostiles, comme le cri d'anim_live), quand on tente d'intimider (talk bluff),
//    quand on enrage (enrage) et quand on tient tête hors combat (standoff stand) : le torse se gonfle, un pas vers l'autre (u.lng,
//    l'allure par u.spdX ; jamais à moins de 1,2 m, jamais le héros), les yeux dans les siens (pri 2) ; l'arme en main, il la lève
//    (raise_blade, joué une image après le cri d'anim_live, qu'il remplace ; au début du combat, la lame encore au fourreau : il dégaine) ;
//  - l'arme qui pèse : au combat, l'arme lourde pour ce bras (arm_heft, h < HEFT.tired) tenue en garde (pas de côté compris) depuis 3 s : toutes les 4 à 8 s
//    la pointe tombe et remonte d'un effort, l'épaule roule ; les deux bras si l'arme se tient à deux mains ; un geste l'efface (0,15 s).
import './heed_fx.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { holdLook } from './body_focus.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { HEFT } from './arm_heft.js';
import { foesNear } from './fight_ring.js';
import { BRAG, bragGap, showAt, weightAt } from './brag.js';

const FL = MATH_CAPS.FLAGS, N = {}, SH = {}, WT = {}, FO = [], BR = [], S = { t: 0 };
const NAMES = ['Chest', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperArm_L', 'LowerArm_L', 'Hand_L'];
const STEPS = /^(circle_[lr]|step_back|step_in|bob_weave)(@|$)/; // le jeu de jambes (fight_fx.footwork) reste « en garde »
const human = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);

// Évènements du cœur (anim_sim.feedSimAnim, avant anim_live) : qui intimide qui.
export function feedBrag(app, ev) {
  const s = app && app.state, M = app && app.ctx && app.ctx.entityMeshes; if (!s || !M) return;
  for (const e of ev) {
    const t = e.t;
    if (t === 'combat_start' && s.combat) {
      let k = 0; for (const i of s.combat.slots || []) { if (k >= 2) break; const m = i >= 0 && i !== s.playerIdx && getNpc(s, i, N).bitFlags & FL.HOSTILE ? M.get(i + 1) : null; if (human(m)) { start(s, M, i, m, null); k++; } }
    } else if (t === 'talk' && e.k === 'bluff' && e.fx !== 'backfire') start(s, M, e.a, M.get(e.a + 1), M.get(e.d + 1));
    else if (t === 'enrage') start(s, M, e.idx, M.get(e.idx + 1), M.get(e.d + 1));
    else if (t === 'standoff' && e.k === 'stand' && !s.combat) start(s, M, e.idx, M.get(e.idx + 1), M.get(s.playerIdx + 1));
  }
}

function start(s, M, i, m, o) {
  if (!(i >= 0) || !human(m)) return; const u = m.userData, P = BRAG.show;
  if (!o) { foesNear(s, M, i, m, 12, FO); o = FO[0] || M.get(s.playerIdx + 1); }
  if (!o || o === m) return;
  const dx = o.position.x - m.position.x, dz = o.position.z - m.position.z, d = Math.hypot(dx, dz) || 1;
  const free = i !== s.playerIdx && !u.lgo && (!u.lng || u.lng === u.brL), st = free ? Math.min(P.step, Math.max(0, d - 1.2)) : 0;
  if (u.brS && u.lng === u.brL) endShow(u);
  u.brS = { o, t: 0, x: (dx / d) * st, z: (dz / d) * st, f: 0, rb: 1 }; if (st > 0) { u.brL = u.brL || [0, 0]; u.lng = u.brL; }
  holdLook(m, { m: o, sec: P.T, pri: 2, face: true }); if (BR.indexOf(m) < 0) BR.push(m);
}
function endShow(u) { if (u.lng === u.brL) { u.lng = null; u.spdX = 0; } if (u.brL) u.brL[0] = u.brL[1] = 0; u.brS = null; u.brW = 0; }

// Chaque image (anim_sim.stepSimAnim).
export function stepBrag(ctx, s, dt) {
  S.t += dt; const M = ctx && ctx.entityMeshes; if (!M) return;
  for (let k = BR.length - 1; k >= 0; k--) {
    const m = BR[k], u = m.userData, B = u.brS; if (!B || !m.parent) { if (B) endShow(u); BR.splice(k, 1); continue; }
    if (B.rb) { B.rb = 0; const G = u.gripS; if (G && G.armed && G.R && u.rig.has('raise_blade')) u.rig.play(m, 'raise_blade', undefined, { rate: BRAG.show.rate }); }
    B.t += dt; showAt(B.t, SH); const own = !!u.brL && u.lng === u.brL;
    if (own) { u.brL[0] = B.x * SH.f; u.brL[1] = B.z * SH.f; u.spdX = dt > 0 ? (Math.abs(SH.f - B.f) * Math.hypot(B.x, B.z)) / dt : 0; }
    B.f = SH.f; u.brW = SH.w; if (SH.done) { endShow(u); BR.splice(k, 1); }
  }
  if (s && s.combat) heavy(s, M, dt);
}

function heavy(s, M, dt) {
  const P = BRAG.heavy;
  for (const i of s.combat.slots || []) {
    const m = i >= 0 ? M.get(i + 1) : null; if (!human(m)) continue; const u = m.userData, G = u.gripS, F = u.rig.flow;
    const A = F.act, hv = G && G.armed && G.R && G.R.hv, busy = (A && !A.out && !STEPS.test((A.D && A.D.name) || '')) || u.brS || u.lodNear === false || u.rig.cur > 0;
    if (!hv || !(hv.h < HEFT.tired) || busy) { u.wwG = 0; u.wwN = 0; if (u.wwS) u.wwS.fade = 1; continue; }
    u.wwG = (u.wwG || 0) + dt; if (u.wwS || u.wwG < P.guard) continue;
    if (!u.wwN) { u.wwN = S.t + bragGap(u.entityId | 0, (u.wwK | 0) + 97, 0, 1.5); continue; } // la première, un peu après les 3 s
    if (S.t < u.wwN) continue;
    const k = (u.wwK = (u.wwK | 0) + 1), c = u.carryS && u.carryS.c;
    u.wwS = { t: 0, k: 1, fade: 0, two: !!(hv.two || (c && c.two)) }; u.wwN = S.t + bragGap(u.entityId | 0, k, P.gap[0], P.gap[1]);
  }
}

function post(R, L, u, dt, mesh) {
  const w = u.brW || 0, W = u.wwS; if (!(w > 1e-3) && !W) return;
  const T = addAxes(addOf(L, 'brT', NAMES), mesh);
  if (w > 1e-3) addTurn(T, 'Chest', T.ax, BRAG.show.puff * w); // torse bombé : le buste en arrière
  if (!W) return; const P = BRAG.heavy; W.t += dt || 0; weightAt(W.t, WT); if (W.fade) W.k -= (dt || 0) / P.fade;
  if (WT.done || W.k <= 0) { u.wwS = null; return; }
  const d = P.drop * WT.d * W.k * 0.5, r = WT.roll * W.k; // la pointe : moitié avant-bras, moitié poignet
  addTurn(T, 'LowerArm_R', T.ax, d); addTurn(T, 'Hand_R', T.ax, d); addTurn(T, 'UpperArm_R', T.az, r);
  if (W.two) { addTurn(T, 'LowerArm_L', T.ax, d); addTurn(T, 'Hand_L', T.ax, d); addTurn(T, 'UpperArm_L', T.az, -r); }
}
stepBrag.post = post; // pour la suite de tests

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.brT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); if (R.flow && !u.beast) post(R, L, u, dt, mesh); };
