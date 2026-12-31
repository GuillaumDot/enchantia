// www/src/anim_inert.js — Ce qui rend les passages d'une action à l'autre continus, quoi qu'il arrive, sur l'humain riggé (human_anim
// appelle ANIM_HOOKS.rigFirst juste après le mixer et ANIM_HOOKS.rigLast en dernier) :
//  - l'inertialisation (méthode des moteurs récents : Unreal « Inertialization », animation de Ghost of Tsushima) : quand la pose
//    saute (coup reçu pendant qu'on s'assoit, mort à genoux, geste qui coupe un autre, changement de détail), le nouveau geste part
//    tout de suite et l'écart avec l'ancienne pose est gardé puis effacé en douceur (courbe quintique : ni à-coup au départ, ni à
//    l'arrivée). anim_flow.js signale les coupes franches (F.pop) ; un saut inattendu de plus d'un demi-radian est rattrapé aussi ;
//  - les appuis plantés : une course arrêtée net freine sur la jambe d'avant (clip run_stop) ; l'inclinaison dans l'élan et dans
//    les virages est déjà dans loco.js (corps entier).
// Retouches posées sur la pose finale ; défaites à l'image suivante là où le mixer n'a pas réécrit l'os (même règle que anim_touch).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';

const NAMES = ['Hips', 'Spine', 'Chest', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R']; // ni cou ni tête : le regard y est posé (npc_life)
const qI = new THREE.Quaternion(), qA = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const INERT = { jump: 0.5, rate: 20, max: 0.45, stop: 1 }; // réglages : seuil de saut (rad + rad/s), durée max du rattrapage, appuis plantés

// Durée de rattrapage d'un écart de pose : plus le saut est grand, plus on prend le temps (0,12 à 0,45 s).
export function inertSpan(ang, ask) { return clamp(Math.max(ask || 0, 0.12 + ang * 0.12), 0.12, INERT.max); }
// Part de l'écart encore visible après la fraction s du rattrapage (1 au départ, 0 à la fin, pentes nulles aux deux bouts).
export function inertFade(s) { const x = clamp(s, 0, 1); return 1 - x * x * x * (x * (x * 6 - 15) + 10); }

function init(L) {
  const I = { b: [], prev: [], raw: [], off: [], q0: [], q1: [], on: [], pp: new THREE.Vector3(), op: new THREE.Vector3(), p0: new THREE.Vector3(), p1: new THREE.Vector3(), pm: false, t: 0, T: 0, ready: false, ls: 0, acc: 0, stopT: 0 };
  for (const n of NAMES) { const b = L.root.getObjectByName(n); I.b.push(b || null); I.prev.push(new THREE.Quaternion()); I.raw.push(new THREE.Quaternion()); I.off.push(new THREE.Quaternion()); I.q0.push(new THREE.Quaternion()); I.q1.push(new THREE.Quaternion()); }
  L.inert = I; return I;
}
function mark(I, i) { if (!I.on.includes(i)) { I.q0[i].copy(I.b[i].quaternion); I.on.push(i); } return I.b[i]; }

function rigFirst(R, L) { // juste après le mixer : nos retouches de l'image d'avant sont défaites là où l'os n'a pas été réécrit
  const I = L.inert; if (!I || (!I.on.length && !I.pm)) return;
  for (const i of I.on) { const b = I.b[i]; if (b.quaternion.equals(I.q1[i])) b.quaternion.copy(I.q0[i]); }
  const h = I.b[0]; if (h && I.pm && h.position.equals(I.p1)) h.position.copy(I.p0);
  I.on.length = 0; I.pm = false;
}

function capture(I, T) { // l'écart entre la pose montrée à l'image d'avant et la nouvelle : cur * off = prev
  for (let i = 0; i < I.b.length; i++) { const b = I.b[i]; if (b) I.off[i].copy(b.quaternion).invert().multiply(I.prev[i]); }
  const h = I.b[0]; if (h) I.op.copy(I.pp).sub(h.position); I.t = 0; I.T = T;
}

function jumpOf(I) { let mx = 0; for (let i = 0; i < I.b.length; i++) { const b = I.b[i]; if (b) { mx = Math.max(mx, b.quaternion.angleTo(I.raw[i])); I.raw[i].copy(b.quaternion); } } return mx; } // saut de la pose brute (avant rattrapage) d'une image à l'autre

function plant(I, R, u, dt, mesh) { // course arrêtée net : les appuis se plantent (l'inclinaison dans l'élan et les virages : loco.js)
  const spd = u.spd || 0, k = Math.min(1, dt * 6);
  I.acc += ((spd - I.ls) / dt - I.acc) * k; const fast = I.ls > 2.6; I.ls = spd;
  if (I.stopT > 0) { I.stopT -= dt; return; }
  if (fast && spd < 0.8 && I.acc < -5 && INERT.stop && R.busy === 0 && !R.fu && R.has && R.has('run_stop')) { I.stopT = 1.5; R.play(mesh, 'run_stop'); }
}

function rigLast(R, L, u, dt, mesh) {
  const I = L.inert || init(L), F = R.flow, h = I.b[0];
  if (F) F.inert = u.lodNear !== false; // de près : les coupes franches sont permises, le rattrapage les cache
  if (u.lodNear === false || dt <= 0) { I.ready = false; if (F) F.pop = 0; const cw = u.lodNear === false && F && F.lc && F.lc.w ? F.lc.w.walk || 0 : 0; if (cw > 0.05 && I.b[0] && I.b[1]) { const hy = -Math.cos(F.lc.ph * Math.PI * 2) * 0.2 * cw; mark(I, 0).quaternion.multiply(qA.setFromAxisAngle(Y, hy)); mark(I, 1).quaternion.multiply(qA.setFromAxisAngle(Y, -hy)); for (const i of I.on) I.q1[i].copy(I.b[i].quaternion); } return; }
  const ask = F ? F.pop || 0 : 0; if (F) F.pop = 0;
  if (!I.ready) { for (let i = 0; i < I.b.length; i++) if (I.b[i]) { I.prev[i].copy(I.b[i].quaternion); I.raw[i].copy(I.b[i].quaternion); } if (h) I.pp.copy(h.position); I.ready = true; return; }
  const jump = jumpOf(I);
  if (ask || jump > INERT.jump + INERT.rate * dt) capture(I, inertSpan(jump, ask));
  if (I.T > 0) {
    I.t += dt; const f = inertFade(I.t / I.T);
    if (f <= 0.001) I.T = 0;
    else {
      for (let i = 0; i < I.b.length; i++) { const b = I.b[i]; if (!b) continue; mark(I, i); qA.copy(qI.identity()).slerp(I.off[i], f); b.quaternion.multiply(qA); }
      if (h) { I.p0.copy(h.position); h.position.addScaledVector(I.op, f); I.p1.copy(h.position); I.pm = true; }
    }
  }
  for (let i = 0; i < I.b.length; i++) if (I.b[i]) I.prev[i].copy(I.b[i].quaternion); // la pose montrée
  if (h) I.pp.copy(h.position);
  plant(I, R, u, dt, mesh);
  for (const i of I.on) I.q1[i].copy(I.b[i].quaternion);
}

ANIM_HOOKS.rigFirst = rigFirst;
ANIM_HOOKS.rigLast = rigLast;
