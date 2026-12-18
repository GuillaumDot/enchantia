// www/src/hit_body.js — Encaisser là où le coup porte (rendu ; règles dans hit_read.js). Une couche posée après le mixer, sur le
// clip de réaction qu'anim_graph a choisi (hit_head, hit_arm_*, hit_leg_*, stagger_*, flinch_*) :
//  - un ressort amorti PAR ZONE (ζ = 0,6, ω = 18) : la tête rejetée et détournée du coup (cou et buste à 40 %), le bras projeté en
//    arrière avec le buste qui tourne de ce côté, le genou qui cède et le bassin qui tombe de ce côté ; le torse reste le sursaut
//    d'anim_touch.joltBody (non doublé). Amplitude selon force, armure, casque, masse portée, zone déjà frappée ;
//  - la parade (deflect) : l'arme du défenseur recule le long du coup et il se penche en arrière ; celle de l'attaquant rebondit
//    (ζ = 0,3) et son buste s'ouvre ; le plus léger des deux recule 1,6 fois plus, la fatigue amplifie ;
//  - la chute lourde : au choc du sol (évènement « thud »), le tronc rebondit puis retombe, les bras suivent avec retard (ζ = 0,25),
//    jamais sous le sol ; moitié moins sous une armure lourde ; assommé (u.koV), les bras retombent plus mous ;
//  - se relever vite (get_up_fast) : la tête précède le corps.
// Seulement près de la caméra (rigPost, u.lodNear) ; loin, le clip seul.
import './strike_fx.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addLift, addDrop, addUndo } from './rig_add.js';
import { HIT, spring, kick, hitAmp, hitW, zoneOf, sideOf } from './hit_read.js';
import { guardOf } from './combat_guard.js';
import { loadedKg } from './heft.js';
import { stagger } from './stagger_fx.js';

const NAMES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'UpperLeg_R', 'LowerLeg_R'];
const C = { head: 0, armL: 1, armR: 2, legL: 3, legR: 4, rec: 5, reb: 6, open: 7, slump: 8, drop: 9, lean: 10 }, NC = 11;
const PAR = [[18, 0.6], [18, 0.6], [18, 0.6], [18, 0.6], [18, 0.6], [14, 0.6], [16, 0.3], [12, 0.3], [9, 0.25], [7, 0.25], [14, 0.6]];
const FALLS = /^(knock_down|knock_out|topple_)/, SIDE = ['_L', '_R'];
export const HB = { t: 0, on: 1 };
const ok = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);

function bodyOf(u) { return u.hb || (u.hb = { s: new Float32Array(NC * 2), w: Float32Array.from(PAR, (p) => p[0]), sd: new Int8Array(NC), q: [], on: false, f: -1, lz: -1, lt: -9 }); }
function push(u, c, a, sd, w, delay) { // impulsion telle que le premier pic vaille environ a (rad)
  if (!HB.on || !(a > 0)) return; const B = bodyOf(u), om = w || PAR[c][0];
  B.f = -1; // impulsion neuve : rien à oublier à la prochaine image
  if (delay > 0) { B.q.push([c, a, sd, om, delay]); B.on = true; return; }
  B.w[c] = om; B.sd[c] = sd; B.s[c * 2 + 1] += a * kick(om, PAR[c][1]); B.on = true;
}

// Réaction de la zone visée (part : 1 tête, 2-3 bras G/D, 4-5 jambe G/D) ; f force (combat_blow 0-3), kind cut|thrust|blunt ;
// o : { ar armure lourde, helm, kg, side (1 coup venu de la gauche, -1 de la droite) }. Rend l'amplitude.
export function hitBody(m, part, f, kind, o = {}) {
  if (!ok(m)) return 0; const z = zoneOf(part); if (!z) return 0;
  const u = m.userData, B = bodyOf(u), sd = sideOf(part), rep = B.lz === (part | 0) && HB.t - B.lt < HIT.hold; B.lz = part | 0; B.lt = HB.t;
  const a = hitAmp(z, f, kind, { ar: o.ar, helm: o.helm, kg: o.kg, rep }), W = hitW(kind);
  const c = z === 'head' ? C.head : z === 'arm' ? (sd > 0 ? C.armL : C.armR) : sd > 0 ? C.legL : C.legR;
  push(u, c, a, z === 'head' ? o.side | 0 : sd, W[0], W[1]); return a;
}
// Au contact d'un coup qui touche (anim_live, via fightLate) : la zone réagit ; un coup lourd fait tituber loin de l'attaquant.
export function takeHit(s, e, m, a, blow, k, dir) {
  if (!ok(m)) return;
  const g = guardOf(s, e.d), f = blow ? blow.f : 0.4 + (k | 0) * 0.9;
  hitBody(m, e.part, f, blow ? blow.kind : 'cut', { ar: blow && blow.ar, helm: !!g.helm, kg: loadedKg(s, e.d), side: dir > 0.3 ? 1 : dir < -0.3 ? -1 : 0 });
  if ((k | 0) >= 1 && !stagger.active(m)) stagger.from(m, a, k);
}
// Parade : m pare le coup de a. o : { k force 0-2, shield, dl défenseur plus léger, s sens de la taille (1, -1), lefty }.
export function deflect(m, a, o = {}) {
  const k = 1 + 0.5 * (o.k | 0);
  if (ok(m)) { const u = m.userData, l = o.dl ? HIT.light : 1, t = 1 + (u.tire || 0); push(u, C.rec, HIT.recoil * k * l * t, o.shield ? 1 : -1); push(u, C.lean, 0.06 * k * l * t, 0); }
  if (ok(a)) { const u = a.userData, l = o.dl ? 1 : HIT.light, t = 1 + (u.tire || 0); push(u, C.reb, HIT.rebound * k * l * t, o.lefty ? 1 : -1); push(u, C.open, HIT.open * l * t, o.s || 1); }
}
function slump(m) { // le corps touche le sol
  const u = m.userData; if (!u.rig || u.beast) return; const ar = u.hvy ? 0.5 : 1;
  push(u, C.slump, HIT.slump * ar, 0); push(u, C.drop, HIT.drop * ar * (u.koV ? 1.3 : 1), 0, 0, HIT.dropT);
}

function post(R, L, u, dt, mesh) {
  const B = u.hb, F = R.flow, a = F && F.act, up = a && !a.out && a.D.name === 'get_up_fast' ? a.w * (1 - a.t / a.D.d) : 0;
  if (!(B && B.on) && !up) return;
  const T = addAxes(addOf(L, 'hbT', NAMES), mesh), X = T.ax, Y = addAxes.UP;
  if (up) addTurn(T, 'Head', X, -0.2 * up); // relevé urgent : la tête devant, l'œil déjà sur l'ennemi
  if (!B || !B.on) return;
  if (F && B.f >= 0 && F.frame - B.f > 3) { B.s.fill(0); B.q.length = 0; } // revenu près de la caméra : rien de vieux ne rejoue
  B.f = F ? F.frame : 0;
  for (let i = B.q.length - 1; i >= 0; i--) { const p = B.q[i]; if ((p[4] -= dt) > 0) continue; B.q.splice(i, 1); B.w[p[0]] = p[3]; B.sd[p[0]] = p[2]; B.s[p[0] * 2 + 1] += p[1] * kick(p[3], PAR[p[0]][1]); }
  let any = B.q.length > 0; const s = B.s, sd = B.sd;
  for (let c = 0; c < NC; c++) {
    const i = c * 2; if (s[i] === 0 && s[i + 1] === 0) continue;
    spring(s, B.w[c], PAR[c][1], dt, i);
    if (Math.abs(s[i]) < 1e-3 && Math.abs(s[i + 1]) < 0.02) s[i] = s[i + 1] = 0; else any = true;
  }
  B.on = any;
  const h = s[0]; if (h) { addTurn(T, 'Head', X, -0.7 * h); addTurn(T, 'Neck', X, -0.3 * h); addTurn(T, 'Chest', X, -0.16 * h); addTurn(T, 'Head', Y, -0.5 * h * sd[0]); } // tête rejetée, détournée du coup
  for (let k = 0; k < 2; k++) { const v = s[(1 + k) * 2]; if (v) { addTurn(T, 'UpperArm' + SIDE[k], X, v); addTurn(T, 'LowerArm' + SIDE[k], X, 0.4 * v); addTurn(T, 'Chest', Y, (k ? -0.4 : 0.4) * v); } } // bras projeté en arrière, le buste suit
  for (let k = 0; k < 2; k++) { const v = s[(3 + k) * 2]; if (v) { addTurn(T, 'LowerLeg' + SIDE[k], X, v); addTurn(T, 'UpperLeg' + SIDE[k], X, -0.4 * v); addTurn(T, 'Hips', T.az, (k ? 0.2 : -0.2) * v); addDrop(T, 'Hips', -0.16 * v * (F && F.rest ? F.rest.k : 1)); } } // le genou cède
  const rc = s[10]; if (rc) { const S = sd[5] > 0 ? '_L' : '_R'; addTurn(T, 'UpperArm' + S, X, rc); addTurn(T, 'LowerArm' + S, X, -0.6 * rc); } // parade : l'arme recule vers lui
  if (s[20]) addTurn(T, 'Chest', X, -s[20]);
  const rb = s[12]; if (rb) { const S = sd[6] > 0 ? '_L' : '_R'; addTurn(T, 'UpperArm' + S, X, 0.5 * rb); addTurn(T, 'LowerArm' + S, X, -rb); addTurn(T, 'Hand' + S, X, -0.5 * rb); } // l'arme rebondit
  if (s[14]) addTurn(T, 'Chest', Y, -s[14] * sd[7]); // le buste s'ouvre
  if (s[16] > 0) { addLift(T, 'Spine', 'Chest', 0.6 * s[16]); addLift(T, 'Chest', 'Neck', 0.4 * s[16]); } // au sol : rebond du tronc, jamais dessous
  if (s[18] > 0) { addLift(T, 'UpperArm_L', 'LowerArm_L', s[18]); addLift(T, 'UpperArm_R', 'LowerArm_R', s[18]); }
}

// Chaque image (fight_fx.stepFight) : l'horloge des zones déjà frappées.
export function stepHitBody(dt) { HB.t += dt; }

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost, ce = ANIM_HOOKS.clipEvent;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.hbT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
ANIM_HOOKS.clipEvent = (name, e, mesh) => { if (ce) ce(name, e, mesh); if (name === 'thud' && FALLS.test(e.D.name)) slump(mesh); };
