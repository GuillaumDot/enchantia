// www/src/idle_mood.js — Ce que l'immobile laisse voir (rendu, retouche après le mixer, près de la caméra ; profil dans body_k.js). Debout
// depuis 5 s : gelé, il se réchauffe les mains (warm_hands) ou souffle dedans (blow_hands) 3 à 8 s, puis attend 4 à 10 s avant d'y revenir
// (choix tiré de l'être et du rang de la tenue : jamais deux voisins ensemble) ; le moral bas tombe des épaules, la tête vers le sol.
// L'assise qui tombe : au contact du siège le bassin rebondit sur un ressort (ζ 0,5 ; lourd × 1,5) et le buste s'affaisse (fatigué × 2).
// Le dormeur respire lentement (0,2 Hz, malade 0,6 Hz) et, sur un lit, se tourne à demi toutes les 40 à 90 minutes de jeu (sleep_turn ;
// blessé, jamais). Sidéré (u.frzT, posé par feedFear : la tête d'un des siens tombe, une intimidation le brise) : tenue raide « freeze »,
// mains qui tremblent à 10 Hz, puis il se relâche quand le temps est passé (la simulation le fait fuir ou combattre).
import './gait_env.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addMove, addUndo } from './rig_add.js';
import { spring, kick } from './hit_read.js';
import { holdLook } from './body_focus.js';
import { poseOf } from './anim_graph.js';
import { hash2D, getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';

export const IMOOD = Object.freeze({ wait: 5, hold: [3, 8], rest: [4, 10], low: [0.08, 0.2], sit: { w: 9, z: 0.5, dip: 0.02, slump: 0.06, heavy: 1.3 },
  sleep: { f: 0.2, sick: 0.6, ill: 4, amp: 0.03, turn: [40, 90] }, freeze: { t: [1.5, 4], hz: 10, amp: 0.008, near: 8 } });
const NAMES = ['Hips', 'Chest', 'Neck', 'Head', 'LowerArm_L', 'LowerArm_R', 'Hand_L', 'Hand_R'], TAU = Math.PI * 2;
const SLEEP = /^(sleep_bed|sleep_curled|lie_hurt|lie_ko)$/, KS = kick(IMOOD.sit.w, IMOOD.sit.z), CM = MATH_CAPS.CELL_M, FLEE = MATH_CAPS.FLAGS.FLEE, N = {}, V = {};
const pick = (u, k, a, b) => a + ((hash2D(u.entityId | 0, k, 0x1D3) >>> 0) % 1000) / 1000 * (b - a);

function stOf(u) { return u.imS || (u.imS = { k: 0, gap: pick(u, 0, 0, IMOOD.rest[1]), lw: 0, sp: '', ss: new Float32Array(2), sl: 0, br: 0, tn: pick(u, 1, IMOOD.sleep.turn[0], IMOOD.sleep.turn[1]), fz: 0 }); }

function hands(S, u, K, R, dt, mesh) { // debout depuis 5 s : mains au froid
  const iv = u.ivS, idle = iv ? iv.idle : 0, A = R.flow.act;
  if (idle < IMOOD.wait || (A && !A.out) || !(K.cold > 0 || u.mood === 'cold')) return;
  if ((S.gap -= dt) > 0) return;
  S.k++; const c = (hash2D(u.entityId | 0, S.k, 0x1D4) >>> 0) & 1 ? 'blow_hands' : 'warm_hands', t = pick(u, S.k * 2, IMOOD.hold[0], IMOOD.hold[1]);
  S.gap = t + pick(u, S.k * 2 + 1, IMOOD.rest[0], IMOOD.rest[1]); if (R.has(c)) R.play(mesh, c, undefined, { for: t });
}

function post(R, L, u, dt, mesh) {
  const K = u.bodyK, F = R.flow; if (!K || !F || u.beast || !(dt > 0)) return;
  const S = stOf(u), st = F.stance ? F.stance.D.name : '', pose = poseOf(st); let T = null; const tk = () => T || (T = addAxes(addOf(L, 'imT', NAMES), mesh));
  hands(S, u, K, R, dt, mesh);
  const iv = u.ivS, lt = K.low && iv && iv.idle > IMOOD.wait && !(F.act && !F.act.out) ? 1 : 0; S.lw += (lt - S.lw) * Math.min(1, dt * 1.5);
  if (S.lw > 0.01) { tk(); addTurn(T, 'Chest', T.ax, IMOOD.low[0] * S.lw); addTurn(T, 'Head', T.ax, IMOOD.low[1] * S.lw); } // épaules basses, regard au sol
  const seat = pose === 'sit' || pose === 'chair', Z = IMOOD.sit;
  if (seat && S.sp !== 'sit' && S.sp !== 'chair') S.ss[1] -= KS * Z.dip * (u.gait && u.gait.m > Z.heavy ? 1.5 : 1); // il tombe sur le siège
  S.sp = pose; S.sl += ((seat ? Z.slump * (1 + (K.tire || 0)) : 0) - S.sl) * Math.min(1, dt * 2);
  const dip = spring(S.ss, Z.w, Z.z, dt); if (Math.abs(dip) > 1e-4 || S.sl > 0.002) { tk(); addMove(T, 'Hips', 0, dip, 0); addTurn(T, 'Chest', T.ax, S.sl); }
  if (SLEEP.test(st)) { // respiration du dormeur
    const Q = IMOOD.sleep; S.br = (S.br + dt * ((K.ill | 0) >= Q.ill ? Q.sick : Q.f)) % 1; tk(); addTurn(T, 'Chest', T.ax, Q.amp * Math.sin(S.br * TAU));
    if (st === 'sleep_bed' && (S.tn -= dt) <= 0) { S.k++; S.tn = pick(u, S.k, Q.turn[0], Q.turn[1]); if (R.has('sleep_turn')) R.play(mesh, 'sleep_turn'); }
  }
  if (u.frzT > 0) { // sidéré
    u.frzT -= dt; if (!S.fz && R.has('freeze')) { S.fz = 1; R.play(mesh, 'freeze'); }
    const Z2 = IMOOD.freeze, tr = Z2.amp * Math.sin(TAU * Z2.hz * (S.ft = (S.ft || 0) + dt)); tk();
    addTurn(T, 'LowerArm_L', T.ax, tr); addTurn(T, 'LowerArm_R', T.ax, -tr); addTurn(T, 'Hand_L', T.az, tr); addTurn(T, 'Hand_R', T.az, -tr);
  } else if (S.fz) { S.fz = 0; if (st === 'freeze') R.play(mesh, 'idle'); }
}

// Évènements du cœur : la tête d'un des siens tombe (combat_body.terror : ceux qui restent sont sidérés), une intimidation le brise (shaken).
export function feedFear(app, ev) {
  const s = app.state, M = app.ctx && app.ctx.entityMeshes, cb = s.combat; if (!M) return;
  for (const e of ev) {
    if (e.t === 'shaken') freeze(M.get(e.idx + 1), M.get(e.by + 1), 2.2);
    if (e.t !== 'terror' || !cb || !cb.env) continue;
    const v = getNpc(s, e.of, V), vm = M.get(e.of + 1);
    for (let k = 0; k < cb.n; k++) {
      const i = cb.slots[k]; if (i === e.by || i === e.of || !cb.env.stun[k]) continue;
      const n = getNpc(s, i, N); if (n.bitFlags & FLEE || Math.max(Math.abs(n.gridX - v.gridX), Math.abs(n.gridY - v.gridY)) > IMOOD.freeze.near) continue;
      const m = M.get(i + 1); if (m) freeze(m, vm, pick(m.userData, i, IMOOD.freeze.t[0], IMOOD.freeze.t[1]), v.gridX * CM, v.gridY * CM);
    }
  }
}
function freeze(m, src, t, x, z) {
  if (!m || !m.userData.rig || m.userData.beast) return; m.userData.frzT = Math.max(m.userData.frzT || 0, t);
  holdLook(m, src ? { m: src, sec: t, pri: 2 } : { x, z, sec: t, pri: 2 }); // le regard verrouillé sur ce qui l'effraie
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.imT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
