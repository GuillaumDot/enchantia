// www/src/talk_more.js — Ce que deux corps se disent sans mots (rendu, près de la caméra). La dispute qui monte : quand deux rivaux se
// croisent et se parlent (npc_cross : évènement cross, npc_bonds.bondOf 'rival'), trois paliers de 3 à 6 s, poitrine gonflée et menton levé :
// les poings sur les hanches ou les bras croisés, puis le doigt pointé et un pas en avant (chacun 0,1 m par palier : 0,2 m de moins entre eux), puis le poing secoué ou le
// crachat ; l'autre répond en miroir 0,3 s après ; on se sépare d'un pas en arrière (back_off). Un enfant tape du pied puis pleure. Le
// moindre combat coupe tout. Consoler : celui qui veille un mort pose la main sur l'épaule d'un proche qui pleure le même mort à moins de
// 1,6 m (la main va sur l'épaule : anim_touch.reachFor), l'autre hoche la tête ; entre parents debout, on s'étreint (hug).
import './work_more.js'; // ses crochets d'abord : on s'y enchaîne
import { feedWork } from './work_more.js';
import { feedFear } from './idle_mood.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { reachFor } from './anim_touch.js';
import { holdLook } from './body_focus.js';
import { faceToward } from './loco.js';
import { bondOf } from './npc_bonds.js';
import { hash2D, getNpc } from './state.js';

export const TMORE = Object.freeze({ step: [3, 6], lag: 0.3, near: 0.1, far: 3.5, still: 0.6, off: 0.6, wait: 4, chest: -0.08, chin: -0.1, console: { r: 1.6, every: [20, 40], scan: 1 } });
const LV = [['hands_hips', 'arms_crossed'], ['point', 'point'], ['fist_shake', 'spit']], KID = ['tap_foot', 'tap_foot', 'weep'];
const NAMES = ['Chest', 'Head'], N = {}, G = { app: null };
const pick = (u, k, a, b) => a + ((hash2D(u.entityId | 0, k, 0x7A1) >>> 0) % 1000) / 1000 * (b - a);

function argue(u, R, dt, mesh, L) {
  const Q = u.agS, o = Q.o; if (!o || !o.parent) { stop(u); return; }
  const dd = Math.hypot(o.position.x - mesh.position.x, o.position.z - mesh.position.z), go = Math.max(u.spd || 0, o.userData.spd || 0);
  if (!Q.lv && (go > TMORE.still || dd > TMORE.far) && (Q.w = (Q.w || 0) + dt) < TMORE.wait) return; // ils finissent leur pas avant de se disputer
  Q.m = go > TMORE.still ? (Q.m || 0) + dt : 0; if (dd > TMORE.far || Q.m > TMORE.off) { stop(u); return; } // l'un s'en va : c'est fini (un petit pas de mise à distance ne compte pas)
  if ((Q.t += dt) < 0) return; // il répond en miroir, un peu après
  if (Q.t >= Q.next) {
    if (Q.lv >= 3) { if (R.has('back_off')) R.play(mesh, 'back_off'); stop(u); return; } // on se sépare
    const g = Q.kid ? KID[Q.lv] : LV[Q.lv][(hash2D(u.entityId | 0, Q.lv, 0x7A2) >>> 0) & 1]; faceToward(mesh, o.position.x, o.position.z);
    if (R.has(g)) R.play(mesh, g, undefined, Q.lv ? undefined : { for: TMORE.step[1] }); Q.lv++; Q.next = Q.t + pick(u, Q.lv, TMORE.step[0], TMORE.step[1]);
    holdLook(mesh, { m: o, sec: TMORE.step[1] + 1, pri: 2, face: true });
  }
  const d = TMORE.near * Math.min(2, Q.lv - 1); if (d > 0 && (!u.lng || u.lng === Q.lg)) { const dx = o.position.x - mesh.position.x + (u.lng ? u.lng[0] : 0), dz = o.position.z - mesh.position.z + (u.lng ? u.lng[1] : 0), l = Math.hypot(dx, dz) || 1; Q.lg[0] = dx / l * d; Q.lg[1] = dz / l * d; u.lng = Q.lg; } // un pas vers l'autre
  const w = Math.min(1, Q.t / 0.6), T = addAxes(addOf(L, 'tmT', NAMES), mesh); addTurn(T, 'Chest', T.ax, TMORE.chest * w); addTurn(T, 'Head', T.ax, TMORE.chin * w); // poitrine gonflée, menton levé
}
function stop(u) { const Q = u.agS; if (Q && u.lng === Q.lg) u.lng = null; u.agS = null; }

function consoler(u, R, dt, mesh) { // le veilleur cherche un proche qui pleure le même mort
  const C = TMORE.console, A = G.app; if (u.mood !== 'mourn' || !A || (u.csT = (u.csT || 0) - dt) > 0) return;
  u.csT = C.scan; const st = R.flow.stance ? R.flow.stance.D.name : ''; if (st === 'crouch' || (R.flow.act && !R.flow.act.out)) return;
  let best = null, bd = C.r * C.r;
  for (const m of A.ctx.entityMeshes.values()) { if (m === mesh || m.userData.mood !== 'mourn' || !m.userData.rig) continue; const d = (m.position.x - mesh.position.x) ** 2 + (m.position.z - mesh.position.z) ** 2; if (d < bd) { bd = d; best = m; } }
  if (!best) return; const bond = bondOf(A.state, (u.entityId | 0) - 1, (best.userData.entityId | 0) - 1); if (bond !== 'kin' && bond !== 'friend') return;
  u.csT = pick(u, (u.csK = (u.csK || 0) + 1), C.every[0], C.every[1]); faceToward(mesh, best.position.x, best.position.z);
  const down = (best.userData.rig.flow.stance || {}).D, low = !!(down && /^(crouch|kneel|mourn)/.test(down.name));
  if (bond === 'kin' && !low && R.has('hug')) { R.play(mesh, 'hug'); holdLook(best, { m: mesh, sec: 3, pri: 2 }); return; }
  const k = best.scale ? best.scale.y || 1 : 1, dx = mesh.position.x - best.position.x, dz = mesh.position.z - best.position.z, l = Math.hypot(dx, dz) || 1;
  if (R.has('hand_shoulder')) R.play(mesh, 'hand_shoulder');
  reachFor(mesh, best.position.x + (-dz / l) * 0.18 + dx / l * 0.05, best.position.y + (low ? 0.95 : 1.4) * k, best.position.z + (dx / l) * 0.18 + dz / l * 0.05, { hand: 'R', in: 0.6, hold: 2.4, out: 0.5 });
  holdLook(mesh, { m: best, sec: 3.5, pri: 2 }); holdLook(best, { m: mesh, sec: 3, pri: 2, nod: 1, nodAt: 0.7 }); // la main posée, il hoche la tête
}

function post(R, L, u, dt, mesh) {
  if (!R.flow || u.beast || !(dt > 0)) return;
  if (u.agS) argue(u, R, dt, mesh, L);
  if (u.mood === 'mourn') consoler(u, R, dt, mesh);
}

// Évènements du cœur (anim_sim.feedSimAnim) : peur, ouvrage, dispute ; un combat coupe les disputes.
export function feedP2(app, ev) {
  G.app = app; feedFear(app, ev); feedWork(app, ev);
  const s = app.state, M = app.ctx && app.ctx.entityMeshes; if (!M) return;
  for (const e of ev) {
    if (e.t === 'combat_start') { for (const m of M.values()) if (m.userData.agS) stop(m.userData); continue; }
    if (e.t !== 'cross' || bondOf(s, e.a, e.b) !== 'rival') continue;
    const a = M.get(e.a + 1), b = M.get(e.b + 1); if (!a || !b || !a.userData.rig || !b.userData.rig || a.userData.agS || b.userData.agS) continue;
    const kid = (i) => (getNpc(s, i, N).ageLife & 7) < 2;
    a.userData.agS = { o: b, t: 0, lv: 0, next: 0, kid: kid(e.a), lg: [0, 0] }; b.userData.agS = { o: a, t: -TMORE.lag, lv: 0, next: 0, kid: kid(e.b), lg: [0, 0] };
  }
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.tmT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
