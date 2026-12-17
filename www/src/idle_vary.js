// www/src/idle_vary.js — Le contrapposto de celui qui attend debout (rendu, retouche après le mixer, près de la caméra). Après 2 s d'arrêt,
// le poids passe d'une jambe sur l'autre toutes les 6 à 14 s (tirées de l'être : jamais deux voisins ensemble) en 0,9 s : c'est le BASSIN
// qui se déplace (3,5 cm vers la jambe d'appui, la hanche libre qui tombe), les jambes se redressent sous lui pour que les pieds restent
// où ils sont, le genou libre plie, la colonne compense pour garder les épaules droites. Toutes les 2 à 4 bascules, le pied libre se
// replace (foot_reset). Le soldat bouge à peine, le vieux reste longtemps sur une jambe ; le moindre geste du bas du corps ou le premier
// pas efface tout en 0,2 s.
import './gait_mods.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addMove, addUndo } from './rig_add.js';
import { hash2D } from './state.js';

export const IDLEV = Object.freeze({ wait: 2, every: [6, 14], swap: 0.9, hip: 0.035, roll: 0.05, knee: 0.15, leg: 0.84, reset: [2, 4], off: 5, on: 1.2 });
const NAMES = ['Hips', 'Spine', 'Chest', 'UpperLeg_L', 'UpperLeg_R', 'LowerLeg_L', 'LowerLeg_R'], SD = ['_L', '_R'];
const IDLE = /^(idle|idle_breath|talk|hold_lantern)$/, SOLDIER = /^(guard|soldier|knight|sergeant|captain)/;
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function stOf(u) { // état propre à l'être : côté d'appui, transition, prochaine bascule, bascules avant de replacer un pied
  if (u.ivS) return u.ivS; const h = hash2D(u.entityId | 0, 3, 0x1D1E) >>> 0;
  return (u.ivS = { idle: 0, w: 0, side: h & 1 ? 1 : -1, from: 0, t: IDLEV.swap, next: IDLEV.every[0] * 0.5 + (h % 70) / 10, n: 0, rs: IDLEV.reset[0] + (h % 3) });
}

// Une image (rigPost) : où en est le poids, puis la retouche.
function post(R, L, u, dt, mesh) {
  const F = R.flow; if (!F || u.beast || u.lodNear === false) return;
  const S = stOf(u), A = F.act, mine = A && /^foot_reset/.test(A.D.name), busy = (A && !mine && A.D.mask && A.D.mask.lo) || (F.stance && F.stance.D.mask && F.stance.D.mask.lo);
  const idle = !R.fu && IDLE.test(R.lo || '') && !(u.spd > 0.2) && !busy && !u.lift && !u.fight;
  S.idle = idle ? S.idle + dt : 0;
  S.w += ((S.idle > IDLEV.wait ? 1 : 0) - S.w) * Math.min(1, dt * (idle ? IDLEV.on : IDLEV.off));
  if (S.w < 0.01) return;
  const B = u.bear, old = u.look && u.look.old, amp = SOLDIER.test(u.role || '') || (B && B.chest > 0.06) ? 0.3 : 1;
  if ((S.next -= dt) <= 0 && S.idle > IDLEV.wait) { // la bascule : de l'autre côté
    S.n++; const h = hash2D(u.entityId | 0, S.n, 0x1D1F) >>> 0;
    S.next = (IDLEV.every[0] + (h % 1000) / 1000 * (IDLEV.every[1] - IDLEV.every[0])) * (old ? 1.5 : 1);
    S.from = S.side; S.side = -S.side; S.t = 0;
    if (--S.rs <= 0 && amp === 1) { S.rs = IDLEV.reset[0] + (h % (IDLEV.reset[1] - IDLEV.reset[0] + 1)); const c = S.side > 0 ? 'foot_reset@l' : 'foot_reset'; if (R.has(c)) R.play(mesh, c); } // le pied libre se replace
  }
  S.t = Math.min(IDLEV.swap, S.t + dt);
  const k = sm(S.t / IDLEV.swap), x = (S.from * (1 - k) + S.side * k) * S.w * amp; // -1 : sur la jambe gauche, 1 : sur la droite
  if (Math.abs(x) < 0.005) return;
  const T = addAxes(addOf(L, 'ivT', NAMES), mesh), sh = -x * IDLEV.hip, roll = -x * IDLEV.roll, leg = -(roll + sh / IDLEV.leg);
  addMove(T, 'Hips', T.ax.x * sh, 0, T.ax.z * sh); // le bassin passe au-dessus de la jambe d'appui
  addTurn(T, 'Hips', T.az, roll); // la hanche libre tombe
  addTurn(T, 'UpperLeg_L', T.az, leg); addTurn(T, 'UpperLeg_R', T.az, leg); // les jambes se redressent sous lui : les pieds ne glissent pas
  const fr = SD[x > 0 ? 0 : 1], kn = IDLEV.knee * Math.abs(x); addTurn(T, 'UpperLeg' + fr, T.ax, -kn / 2.05); addTurn(T, 'LowerLeg' + fr, T.ax, kn); // le genou libre plie vers l'avant, le pied reste où il est
  addTurn(T, 'Spine', T.az, -roll * 0.7); addTurn(T, 'Chest', T.az, -roll * 0.3); // les épaules restent droites
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.ivT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
