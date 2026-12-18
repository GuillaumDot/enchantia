// www/src/climb_tired.js — Pendu au faîte, à bout de souffle (rendu, LOD0, dernier des crochets de grimpe ; P3 climb_hang_tired). Suspendu
// sans appui (climb_grip : u.grip.hang, la boucle climb_hang) et le souffle sous 40 % (u.cbR, climb_fx.js), le corps se balance en
// pendule sous les mains (bassin ±0,05 rad de côté sur la période de la boucle, 2,2 s, et un peu d'avant en arrière) ; les jambes cherchent la paroi :
// toutes les 0,9 à 1,6 s, une jambe puis l'autre monte le genou et pousse le pied contre la pierre 0,3 s, sans y trouver de prise.
// Les avant-bras tremblent déjà (climb_cog.js). Tout s'installe et s'efface en 1 s.
import './climb_look_fx.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { hash2D } from './state.js';

export const HANGT = Object.freeze({ ratio: 0.4, sway: 0.05, nod: 0.025, T: 2.2, ramp: 1, kick: 0.3, gap: [0.9, 1.6], thigh: -0.55, knee: 0.85, foot: 0.25 });
const NAMES = ['Hips', 'Spine', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'], SD = ['_L', '_R'], TAU = Math.PI * 2;
const gap = (u, k) => HANGT.gap[0] + (((hash2D(u.entityId | 0, k | 0, 0x7A6) >>> 0) % 1000) / 1000) * (HANGT.gap[1] - HANGT.gap[0]);

function post(R, L, u, dt, mesh) {
  const G = u.grip, on = !!G && !!G.hang && !u.beast && (u.cbR ?? 1) < HANGT.ratio && !(u.rig && u.rig.cur > 0), H = u.hgS;
  if (!on && !(H && H.w > 0)) return; const S = H || (u.hgS = { t: 0, w: 0, k: -1, j: 0, n: 0.4, c: 0 }), d = dt || 0;
  S.w = Math.max(0, Math.min(1, S.w + (on ? d : -d) / HANGT.ramp)); if (S.w <= 0) { S.k = -1; return; }
  S.t += d; const T = addAxes(addOf(L, 'hgT', NAMES), mesh), w = S.w, ph = (S.t / HANGT.T) * TAU;
  const a = HANGT.sway * w * Math.sin(ph), b0 = HANGT.nod * w * Math.sin(ph * 2 + 1); // le pendule : de côté, et d'avant en arrière deux fois plus vite
  addTurn(T, 'Hips', T.az, a); addTurn(T, 'Hips', T.ax, b0); addTurn(T, 'Spine', T.az, -a); addTurn(T, 'Spine', T.ax, -b0); // le buste reste aux prises : seuls le bassin et les jambes balancent
  if (S.k < 0 && on && S.t >= S.n) { S.k = 0; S.j ^= 1; S.c++; S.n = S.t + HANGT.kick + gap(u, S.c); }
  if (S.k < 0) return; S.k += d; const b = (S.k < HANGT.kick ? Math.sin((S.k / HANGT.kick) * Math.PI) : 0) * w, sd = SD[S.j];
  addTurn(T, 'UpperLeg' + sd, T.ax, HANGT.thigh * b); addTurn(T, 'LowerLeg' + sd, T.ax, HANGT.knee * b); addTurn(T, 'Foot' + sd, T.ax, HANGT.foot * b); // le genou monte, le pied pousse vers la paroi
  if (S.k >= HANGT.kick) S.k = -1;
}
export const hangTired = post; // pour la suite de tests

const pre = ANIM_HOOKS.climbPre, last = ANIM_HOOKS.climbPost;
ANIM_HOOKS.climbPre = (R, L) => { addUndo(L.hgT); if (pre) pre(R, L); };
ANIM_HOOKS.climbPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
