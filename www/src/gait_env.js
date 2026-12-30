// www/src/gait_env.js — La marche selon le terrain et l'état du corps (rendu, retouche après le mixer, près de la caméra ; profil dans
// body_k.js). En montée, le buste se penche dans la pente (0,25 × la pente) ; en descente il se retient (0,12) et le bassin descend : les
// genoux plient (foot_plant lit le bassin baissé) ; la foulée raccourcit d'un tiers de la pente (u.slMul, lu par anim_flow). Épuisé dans
// une côte raide : les mains sur les genoux (hands_knees). Ivre : le bassin roule et vire sur deux sinus de fréquences sans commune mesure,
// le buste suit avec retard sur un ressort mou, la tête compense (les yeux restent fixes quand le corps tangue), les bras s'écartent pour
// l'équilibre, le pas dérive vraiment de côté (u.lng : les pieds suivent), et passé 0,8 il trébuche toutes les 8 à 15 s. Gelé : les bras
// serrés, les avant-bras pliés, les épaules montées, des frissons à 8 Hz par rafales ; un geste des bras suspend tout en 0,15 s. Charge à
// bras en marche : la charge ballotte sur un ressort (ω 7, ζ 0,25) secoué par le bassin ; le buste roule, les bras la retiennent, et un trop
// fort à-coup se rattrape d'un coup de reins (heave_up).
import './work_fx.js'; // ses crochets d'abord : on s'y enchaîne
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addMove, addUndo } from './rig_add.js';
import { groundSmooth } from './loco.js';
import { spring } from './hit_read.js';
import { hash2D } from './state.js';

export const GENV = Object.freeze({ slope: { min: 0.12, up: 0.25, down: 0.12, lo: -0.2, hi: 0.3, drop: 0.04, stride: 0.3, knees: [0.35, 0.5], rate: 5 },
  drunk: { hip: 0.08, yaw: 0.05, arm: 0.2, f: [0.21, 0.37], w: 5.6, z: 0.3, weave: 0.25, fall: 0.8, every: [8, 15] },
  cold: { arm: 0.15, fore: 0.35, chest: 0.04, neck: 0.1, hz: 8, amp: 0.01, burst: 0.6, win: 1.5, off: 7 },
  carry: { w: 7, z: 0.25, chest: 0.04, side: 0.03, arm: 0.35, heave: 0.08, spd: 0.5, cd: 3 } });
const NAMES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R'];
const CARRY = /^(carry|tote)/, TAU = Math.PI * 2, vA = new THREE.Vector3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const armsBusy = (D) => !!(D && D.mask && (D.mask.al || D.mask.ar));

function stOf(u) {
  if (u.geS) return u.geS; const h = hash2D(u.entityId | 0, 5, 0x6E7) >>> 0;
  return (u.geS = { sl: 0, dr: 0, co: 0, t: 0, p1: (h & 1023) / 163, p2: ((h >>> 10) & 1023) / 163, sp: new Float32Array(2), pt: 0, st: 4 + (h % 7), n: 0, lg: [0, 0], own: 0,
    cb: new Float32Array(4), hy: NaN, hx: 0, hv: 0, cd: 0, hk: 0 });
}

function slope(T, S, u, K, walk, dt, mesh) { // la pente sous le corps, dans le sens de la marche
  const hm = u.gh, G = GENV.slope; let g = 0;
  if (u.tread) g = u.tread.g; else if (hm && walk > 0.05 && !u.seat) { const ax = Math.sin(mesh.rotation.y) * 0.3, az = Math.cos(mesh.rotation.y) * 0.3, x = mesh.position.x, z = mesh.position.z; g = (groundSmooth(hm, x + ax, z + az) - groundSmooth(hm, x - ax, z - az)) / 0.6; }
  S.sl += ((Math.abs(g) > G.min ? clamp(g, -1, 1) * walk : 0) - S.sl) * Math.min(1, dt * G.rate);
  u.slMul = 1 - G.stride * Math.min(1, Math.abs(S.sl));
  if (Math.abs(S.sl) < 0.01) return 0;
  const lean = clamp((S.sl > 0 ? G.up : G.down) * S.sl * (1 + (K.load || 0)), G.lo, G.hi);
  addTurn(T, 'Spine', T.ax, lean * 0.4); addTurn(T, 'Chest', T.ax, lean * 0.6); addTurn(T, 'Neck', T.ax, -lean * 0.5); // le regard reste sur le chemin
  return S.sl < 0 ? -G.drop * Math.min(1, -S.sl / G.knees[0]) : 0; // en descente le bassin descend : les genoux plient
}

function drunk(T, S, u, R, walk, dt, mesh) {
  const D = GENV.drunk, w = S.dr; S.t += dt;
  const n = (Math.sin(TAU * D.f[0] * S.t + S.p1) + 0.6 * Math.sin(TAU * D.f[1] * S.t + S.p2)) / 1.6, roll = D.hip * w * n;
  S.sp[0] -= -roll - S.pt; S.pt = -roll; const sr = S.pt + spring(S.sp, D.w, D.z, dt); // le buste suit le bassin à l'opposé, en retard
  addTurn(T, 'Hips', T.az, roll); addTurn(T, 'Hips', addAxes.UP, D.yaw * w * Math.sin(TAU * D.f[1] * S.t + S.p1));
  addTurn(T, 'Spine', T.az, sr * 0.6); addTurn(T, 'Chest', T.az, sr * 0.4);
  addTurn(T, 'Neck', T.az, -(roll + sr) * 0.5); addTurn(T, 'Head', T.az, -(roll + sr) * 0.5); // la tête reste droite
  addTurn(T, 'UpperArm_L', T.az, D.arm * w); addTurn(T, 'UpperArm_R', T.az, -D.arm * w); // bras écartés
  const off = !u.fight && !u.lgo && walk > 0.05, lat = off ? D.weave * w * walk * Math.sin(TAU * D.f[0] * 0.8 * S.t + S.p2) : 0; // le pas dérive de côté
  if (off || S.own) { S.lg[0] = T.ax.x * lat; S.lg[1] = T.ax.z * lat; if (!u.lng || u.lng === S.lg) { u.lng = Math.abs(lat) > 1e-3 ? S.lg : null; S.own = u.lng ? 1 : 0; } }
  if (w > D.fall && walk > 0.3 && (S.st -= dt) <= 0) { S.n++; S.st = D.every[0] + ((hash2D(u.entityId | 0, S.n, 0x57B) >>> 0) % (D.every[1] - D.every[0] + 1)); if (R.has('stumble')) R.play(mesh, 'stumble'); }
}

function cold(T, S, dt) {
  const C = GENV.cold, w = S.co;
  addTurn(T, 'UpperArm_L', T.az, -C.arm * w); addTurn(T, 'UpperArm_R', T.az, C.arm * w); // bras serrés
  addTurn(T, 'LowerArm_L', T.ax, -C.fore * w); addTurn(T, 'LowerArm_R', T.ax, -C.fore * w);
  addTurn(T, 'Chest', T.ax, -C.chest * w); addTurn(T, 'Neck', T.ax, C.neck * w); // les épaules montent, la tête rentre
  const k = Math.floor(S.t / C.win), ph = S.t / C.win - k, on = ((hash2D(k, 9, 0xC01D) >>> 0) & 3) !== 0 && ph * C.win < C.burst;
  if (on) { const tr = C.amp * w * Math.sin(Math.PI * ph * C.win / C.burst) * Math.sin(TAU * C.hz * S.t); addTurn(T, 'Chest', T.az, tr); addTurn(T, 'UpperArm_L', T.az, tr); addTurn(T, 'UpperArm_R', T.az, -tr); }
}

function carry(T, S, u, K, R, dt, mesh) { // la charge ballotte : ressort secoué par le bassin
  const C = GENV.carry, h = T.b.Hips; if (!h) return; h.getWorldPosition(vA);
  const y = vA.y, x = vA.x * T.ax.x + vA.z * T.ax.z;
  if (Number.isNaN(S.hy) || Math.abs(y - S.hy) + Math.abs(x - S.hx) > 0.6) { S.hy = y; S.hx = x; return; } // départ, ou corps déplacé d'un bond
  S.cb[0] = clamp(S.cb[0] - (y - S.hy), -0.2, 0.2); S.cb[2] = clamp(S.cb[2] - (x - S.hx), -0.2, 0.2); S.hy = y; S.hx = x; // la charge reste où elle était, le ressort la ramène
  const dy = spring(S.cb, C.w, C.z, dt, 0), dx = spring(S.cb, C.w, C.z, dt, 2), k = 0.5 + 0.5 * clamp(K.load || 0.5, 0, 1);
  addTurn(T, 'Chest', T.az, C.chest * k * clamp(dx / C.side, -1.5, 1.5)); // le buste roule avec la charge
  const a = clamp(dy / C.arm, -0.12, 0.12) * k; addTurn(T, 'UpperArm_L', T.ax, a); addTurn(T, 'UpperArm_R', T.ax, a); // les bras la retiennent
  if ((S.cd -= dt) <= 0 && Math.abs(dy) > C.heave && R.has('heave_up')) { S.cd = C.cd; R.play(mesh, 'heave_up'); } // un coup de reins
}

function post(R, L, u, dt, mesh) {
  const K = u.bodyK, F = R.flow; if (!K || !F || u.beast || u.lift > 0.05 || u.grip || !(dt > 0)) return;
  const S = stOf(u), lc = F.lc, walk = (lc.m || 0) * (lc.p ? lc.p[0] : 1), A = F.act, st = F.stance ? F.stance.D.name : '';
  S.dr += ((K.drunk || 0) - S.dr) * Math.min(1, dt * 1.5);
  const ct = armsBusy(A && A.D) || (st && armsBusy(F.stance.D) && !/^(idle|talk)/.test(st)) ? 0 : Math.max(K.cold || 0, u.mood === 'cold' ? 0.5 : 0);
  S.co += (ct - S.co) * Math.min(1, dt * (ct < S.co ? GENV.cold.off : 1));
  const car = CARRY.test(st) && (u.spd || 0) > GENV.carry.spd; if (!car) S.hy = NaN;
  const T = addAxes(addOf(L, 'geT', NAMES), mesh); let dy = slope(T, S, u, K, walk, dt, mesh);
  if (S.dr > 0.01) drunk(T, S, u, R, walk, dt, mesh); else if (S.own) { if (u.lng === S.lg) u.lng = null; S.own = 0; }
  if (S.co > 0.01) { if (S.dr <= 0.01) S.t += dt; cold(T, S, dt); }
  if (car) carry(T, S, u, K, R, dt, mesh);
  const tired = S.sl > GENV.slope.knees[0] && (K.tire || 0) > GENV.slope.knees[1] && walk > 0.3 && (!st || st === 'hands_knees'); // épuisé dans la côte
  if (tired && !S.hk && R.has('hands_knees')) { S.hk = 1; R.play(mesh, 'hands_knees'); } else if (!tired && S.hk) { S.hk = 0; if (st === 'hands_knees') R.play(mesh, walk > 0.2 ? 'walk' : 'idle'); }
  if (dy) addMove(T, 'Hips', 0, dy, 0);
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.geT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
