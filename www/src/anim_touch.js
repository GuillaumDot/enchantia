// www/src/anim_touch.js — Ce qu'un clip ne peut pas savoir : où est exactement la chose qu'on touche, d'où vient le coup qu'on
// reçoit. Deux retouches posées après le mixer sur l'humain riggé (human_anim.js les appelle par ANIM_HOOKS.rigPre / rigPost) :
//  - la main sur la cible : pendant un geste (ramasser, caresser, donner, pousser), le bras est replié ou déplié et l'épaule tournée
//    pour que la main arrive sur le point visé, puis relâchée (cinématique inverse à deux os, dosée par une courbe douce) ;
//  - le sursaut : un coup donne une impulsion à un ressort amorti qui fait claquer le buste à l'opposé du coup.
// Chaque retouche est défaite à l'image suivante là où le mixer n'a pas réécrit l'os (il ne réécrit que ce qui change).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';

const NAMES = ['Spine', 'Chest', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R'];
const vS = new THREE.Vector3(), vE = new THREE.Vector3(), vH = new THREE.Vector3(), vT = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vN = new THREE.Vector3();
const vC = new THREE.Vector3(), vF = new THREE.Vector3(), vL = new THREE.Vector3(), vR = new THREE.Vector3(), GL = { hand: 'L', p: new THREE.Vector3() }, GR = { hand: 'R', p: new THREE.Vector3() };
const qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), qM = new THREE.Quaternion(), q0 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const sm = (x) => x * x * (3 - 2 * x), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ARM = { L: ['UpperArm_L', 'LowerArm_L', 'Hand_L'], R: ['UpperArm_R', 'LowerArm_R', 'Hand_R'] }, JOLT = ['Spine', 'Chest'], JOLT_K = [0.45, 0.55], SIDES = ['L', 'R']; // noms prêts : aucune chaîne ni tableau créé par image
export const TOUCH = { sound: null }; // sound(nom d'événement, mesh, clip) : branché par anim_live.js

function init(L) { const T = { b: {}, q0: {}, q1: {}, on: [] }; for (const n of NAMES) { T.b[n] = L.root.getObjectByName(n); T.q0[n] = new THREE.Quaternion(); T.q1[n] = new THREE.Quaternion(); } L.touch = T; return T; }
function mark(T, n) { if (!T.on.includes(n)) { T.q0[n].copy(T.b[n].quaternion); T.on.push(n); } return T.b[n]; }
function turnWorld(T, n, dq) { // rotation « dq » (repère monde) appliquée à l'os n
  const b = mark(T, n); b.parent.getWorldQuaternion(qP); q0.copy(qP).invert().multiply(dq).multiply(qP); b.quaternion.premultiply(q0);
}

function rigPre(R, L) { // avant les retouches de pose : on défait les nôtres
  const T = L.touch; if (!T || !T.on.length) return;
  for (const n of T.on) { const b = T.b[n]; if (b.quaternion.equals(T.q1[n])) b.quaternion.copy(T.q0[n]); }
  T.on.length = 0;
}

function reach(T, L, r, w) { // bras « r.hand » : la main va vers r.p (monde), dosé par w
  const A = r.hand === 'L' ? ARM.L : ARM.R, U = T.b[A[0]], F = T.b[A[1]], H = T.b[A[2]]; if (!U || !F || !H) return;
  U.getWorldPosition(vS); F.getWorldPosition(vE); H.getWorldPosition(vH); vT.copy(r.p);
  if (r.tip) H.localToWorld(vH.set(0, r.tip * 0.273, 0)); // r.tip : c'est le bout des doigts qui va sur la cible (la main fait 0,6 avant-bras le long de son os, où que le clip plie le poignet), le poignet reste en retrait : rien ne rentre dans ce qu'on touche
  const l1 = vS.distanceTo(vE), l2 = vE.distanceTo(vH);
  const d = clamp(vS.distanceTo(vT), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.01);
  vA.copy(vS).sub(vE).normalize(); vB.copy(vH).sub(vE).normalize();
  const cur = Math.acos(clamp(vA.dot(vB), -1, 1)), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  vN.crossVectors(vA, vB); if (vN.lengthSq() < 1e-6) vN.copy(X).applyQuaternion(L.root.getWorldQuaternion(qM)); vN.normalize();
  qD.setFromAxisAngle(vN, (want - cur) * w); turnWorld(T, A[1], qD); // le coude s'ouvre ou se ferme : la main est à la bonne distance de l'épaule
  vH.sub(vE).applyQuaternion(qD).add(vE);
  vA.copy(vH).sub(vS).normalize(); vB.copy(vT).sub(vS).normalize();
  qD.setFromUnitVectors(vA, vB); qM.identity().slerp(qD, w); turnWorld(T, A[0], qM); // l'épaule amène la main sur la cible
}

// Une charge tenue à bras (u.hold, gfx_tote.js) : { l, r : où vont les mains, Vector3 du monde (ou [gauche, haut, devant] en m dans le
// repère du buste), null : la main suit le clip ; w : 1 tenue, 0 lâchée ; k : dosage courant (rate : sa vitesse, 7 par défaut) ; tip : longueur de la main (0,6 avant-bras) :
// c'est alors le bout des doigts, et non le poignet, qui va sur la cible ; put(c, f, hand, mesh) : pose la
// charge d'après le buste c, le devant f et la main droite hand (monde), et met à jour l et r avant que les bras s'y plient }.
function hold(T, L, u, h, dt, mesh) {
  h.k = (h.k || 0) + ((h.w || 0) - (h.k || 0)) * Math.min(1, dt * (h.rate || 7));
  if (!h.w && h.k < 0.02) { u.hold = null; return; }
  const C = T.b.Chest; if (!C) return;
  L.root.updateWorldMatrix(true, true); C.getWorldPosition(vC); mesh.getWorldQuaternion(qM); vF.set(0, 0, 1).applyQuaternion(qM); vL.set(1, 0, 0).applyQuaternion(qM);
  if (h.put && T.b.Hand_R) { T.b.Hand_R.getWorldPosition(vR); h.put(vC, vF, vR, mesh); }
  for (let i = 0; i < 2; i++) {
    const s = SIDES[i], q = s === 'L' ? h.l : h.r; if (!q || h.k < 0.01) continue;
    const g = s === 'L' ? GL : GR; g.tip = h.tip || 0;
    if (q.isVector3) g.p.copy(q); else { g.p.copy(vC).addScaledVector(vL, q[0]).addScaledVector(vF, q[2]); g.p.y += q[1]; }
    reach(T, L, g, h.k);
  }
}

// Le buste en avant, des reins et de la poitrine, juste assez pour que la main arrive (r.lean : au plus, rad) : par-dessus un comptoir.
function lean(T, L, mesh, r, w) {
  const A = r.hand === 'L' ? ARM.L : ARM.R, U = T.b[A[0]], F = T.b[A[1]], H = T.b[A[2]], Sp = T.b[JOLT[0]], Ch = T.b[JOLT[1]]; if (!U || !F || !H || !Sp || !Ch) return;
  L.root.updateWorldMatrix(true, true); U.getWorldPosition(vS); F.getWorldPosition(vE); H.getWorldPosition(vH);
  const arm = vS.distanceTo(vE) + vE.distanceTo(vH) - 0.02, dy = r.p.y - vS.y, can = Math.sqrt(Math.max(0, arm * arm - dy * dy)), short = Math.hypot(r.p.x - vS.x, r.p.z - vS.z) - can; if (short <= 0) return;
  const lever = JOLT_K[0] * (vS.y - Sp.getWorldPosition(vA).y) + JOLT_K[1] * (vS.y - Ch.getWorldPosition(vB).y), a = Math.min(r.lean, short / Math.max(0.1, lever)) * w;
  mesh.getWorldQuaternion(qM); vF.copy(X).applyQuaternion(qM); for (let i = 0; i < 2; i++) { qD.setFromAxisAngle(vF, a * JOLT_K[i]); turnWorld(T, JOLT[i], qD); }
}

function rigPost(R, L, u, dt, mesh) {
  const r = u.reach, j = u.jolt, h = u.hold, pb = u.pbS && Math.abs(u.pbS.q) > 0.012 ? u.pbS.q : 0; if (!r && !j && !h && !pb) return;
  const T = L.touch || init(L);
  if (pb && T.b.Spine) for (let i = 0; i < 2; i++) if (T.b[JOLT[i]]) { qD.setFromAxisAngle(Y, pb * JOLT_K[i]); turnWorld(T, JOLT[i], qD); } // il passe de profil : l'épaule du côté de l'autre en retrait (pass_by.js)
  if (j) { // ressort amorti : raideur 130, amortissement 15
    j.vx += (-130 * j.x - 15 * j.vx) * dt; j.vz += (-130 * j.z - 15 * j.vz) * dt; j.x += j.vx * dt; j.z += j.vz * dt; j.t += dt;
    if (j.t > 1.4 || !T.b.Spine) u.jolt = null;
    else {
      mesh.getWorldQuaternion(qM);
      for (let i = 0; i < 2; i++) { // pas la tête : npc_life.js y pose déjà le regard
        const n = JOLT[i], k = JOLT_K[i]; if (!T.b[n]) continue;
        vA.copy(X).applyQuaternion(qM); qD.setFromAxisAngle(vA, j.x * k); vA.copy(Z).applyQuaternion(qM); q0.setFromAxisAngle(vA, j.z * k); qD.multiply(q0);
        const b = mark(T, n); b.parent.getWorldQuaternion(qP); q0.copy(qP).invert().multiply(qD).multiply(qP); b.quaternion.premultiply(q0);
      }
    }
  }
  if (r) {
    r.t += dt;
    const w = r.t < r.a ? sm(r.t / r.a) : r.t < r.a + r.h ? 1 : 1 - sm(Math.min(1, (r.t - r.a - r.h) / r.r));
    if (r.t >= r.a + r.h + r.r) u.reach = null;
    else if (w > 0.01) { if (r.lean) lean(T, L, mesh, r, w); L.root.updateWorldMatrix(true, true); reach(T, L, r, w * r.k); }
  }
  if (h) hold(T, L, u, h, dt, mesh); // les mains restent sur la charge portée, la charge suit le buste
  for (const n of T.on) T.q1[n].copy(T.b[n].quaternion);
}

// Le coup vient de l'angle « dir » (0 = de face, + = de la gauche), force k (0,5 léger, 1 franc, 2 lourd) : le buste part à l'opposé.
export function joltBody(mesh, dir, k = 1) {
  const u = mesh.userData, j = u.jolt || (u.jolt = { x: 0, z: 0, vx: 0, vz: 0, t: 0 }), d = dir === undefined ? 0 : dir;
  j.vx -= Math.cos(d) * 2.2 * k; j.vz -= Math.sin(d) * 2.2 * k; j.t = 0;
  return j;
}

// La main ira sur le point (x, y, z) du monde : elle y arrive en opt.in s (l'instant « ev » du clip), y reste opt.hold, repart en opt.out.
export function reachFor(mesh, x, y, z, opt = {}) {
  const u = mesh.userData; if (!u.rig) return null;
  const r = u.reachB || (u.reachB = { p: new THREE.Vector3() }); // un seul objet par corps, réécrit
  r.p.set(x, y, z); r.hand = opt.hand || 'R'; r.t = 0; r.a = opt.in || 0.5; r.h = opt.hold ?? 0.15; r.r = opt.out || 0.35; r.k = opt.k ?? 1; r.lean = opt.lean || 0; // lean : le buste se penche au plus d'autant (rad) vers ce qu'il tend, par-dessus un comptoir
  u.reach = r; return r;
}

ANIM_HOOKS.rigPre = rigPre;
ANIM_HOOKS.rigPost = rigPost;
ANIM_HOOKS.clipEvent = (name, e, mesh) => { // l'instant où la main touche, où l'outil frappe
  const u = mesh.userData, f = u.onTouch;
  if (f && /^(grab|give|feed|touch|release|use)$/.test(name)) { u.onTouch = null; f(name, mesh); }
  if (TOUCH.sound) TOUCH.sound(name, mesh, e.D.name);
  if (TOUCH.train && u.trnA) TOUCH.train(name, mesh); // un coup au mannequin, une flèche à la cible (train_fx.js)
  if (TOUCH.strike) TOUCH.strike(name, mesh); // l'ouvrage du héros avance au coup porté (hero_work_fx.js)
};
