// www/src/ground_guard.js — Rien du corps ne rentre dans le sol (ni ne flotte au-dessus quand il s'y pose). Un clip est dessiné sur un sol
// plat : assis, à genoux, couché, mort, la moitié du corps passait sous une pente ou un rocher (12 à 38 cm à 21 %), et des gestes au ras
// du sol (cueillir, creuser) y plongeaient le pied ou la main même sur le plat. Après toutes les retouches du bas du corps (crochets
// feetPre / feetPost, enchaînés sur ceux de phys_rig.js et foot_plant.js), chaque humain proche est lu comme un jeu de boules et de
// capsules sur ses os (cloth_caps : cuisses, mollets, bras, buste ; plus bassin, tête, pieds jusqu'à la pointe, mains jusqu'aux doigts)
// et comparé au vrai sol sous chacune (foot_plant.groundUnder : relief et bosses). Posé au sol (couché, assis, à genoux, mort), le corps
// s'incline comme la pente sous lui puis descend ou monte jusqu'à ce que son point le plus bas touche (enfoncé d'un doigt : terre meuble).
// Debout ou accroupi, sur des pieds du clip (ni foot_plant en marche, ni jambes physiques), chaque pied garde sa hauteur dessinée
// au-dessus du vrai sol sous lui : le bassin descend jusqu'au pied le plus bas, l'autre genou plie, le pied se couche sur la pente ;
// puis le corps est relevé si un genou, une main ou le buste passait encore dessous. La montée est immédiate (jamais un instant dans
// le sol), la descente amortie (pas de saut quand la posture change).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { poseOf } from './anim_graph.js';
import { groundUnder } from './foot_plant.js';
import { groundSmooth } from './loco.js';
import { CAPS } from './cloth_caps.js';
import { boneSet, mark, markHips, undo, seal, twoBone, turnWorld } from './phys_ik.js';
import { contactPts } from './ground_pts.js';
import './phys_rig.js'; // ses crochets d'abord : on s'inscrit après lui (posé en dernier, défait en premier)

export const GGUARD = Object.freeze({
  tilt: { down: 1, lie: 1, prone: 1, sit: 0.85, kneel: 0.5, crouch: 0.3 }, rest: { down: 1, lie: 1, prone: 1, sit: 1, kneel: 1 }, // part de la pente prise par le corps ; postures posées au sol
  rate: 5, fall: 3, feet: 8, max: 0.5, low: 0.3, span: 0.55, steep: 0.6, soft: 0.015, float: 0.02, // fondus (1/s : inclinaison, descente, bassin des pieds), relevé et descente au plus (m), demi-écart pour lire la pente (m), inclinaison au plus (rad), enfoncement d'un corps posé, pied posé qui flotte (m)
  plant: 1.6, sole: 0.7, skin: 0.008, hips: 0.11, head: 0.12, hand: 0.035, finger: 0.17, tip: 0.022, toe: 0.16, toeR: 0.03, ank: 0.085 // pied posé sous plant x cheville ; part de la pente prise par la plante ; marge du plan du sol (shader) ; rayons et longueurs (m, corps de 1 m 80)
});
const CAPR = [0.085, 0.06, 0.085, 0.06, 0.055, 0.045, 0.055, 0.045, 0.05, 0.045, 0.05, 0.045, 0.045, 0.035, 0.045, 0.035, 0.13, 0.15]; // rayons par défaut (tenue pas encore ajustée)
const LEGS = [['UpperLeg_L', 'LowerLeg_L', 'Foot_L'], ['UpperLeg_R', 'LowerLeg_R', 'Foot_R']], ARMS = [['UpperArm_L', 'LowerArm_L', 'Hand_L'], ['UpperArm_R', 'LowerArm_R', 'Hand_R']];
const NAMES = [...new Set(['Hips', 'Neck', 'Head', 'LowerArm_L', 'LowerArm_R', 'Hand_L', 'Hand_R', ...LEGS.flat(), ...CAPS.flatMap((c) => [c[0], c[1]])])];
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vN = new THREE.Vector3(), vP = new THREE.Vector3(), vK = new THREE.Vector3(), vS = new THREE.Vector3(), vJ = new THREE.Vector3(), vT = new THREE.Vector3();
const qT = new THREE.Quaternion(), qI = new THREE.Quaternion(), qW = new THREE.Quaternion(), qP = new THREE.Quaternion(), mI = new THREE.Matrix4();
const AT = [{}, {}], FING = [0.35, 0.7, 1], PR = 0.004, pts = (b, F, at) => { for (let k = 0; k < F.length; k += 3) at(vC.set(F[k], F[k + 1], F[k + 2]).applyMatrix4(b.matrixWorld), PR); }, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wp = (b, v) => v.setFromMatrixPosition(b.matrixWorld); // positions lues sur les matrices à jour (pas de remontée des parents à chaque os)

function init(L) { // os ; sens de la pointe et du dessus du pied, des doigts, dans le repère de l'os (pris sur la pose de liaison)
  const B = boneSet(L.root, NAMES), G = { B, b: B.b, ok: B.ok, kt: 0, dy: 0, df: 0, toe: [null, null], up: [null, null], fin: [null, null] };
  let sk = null; L.root.traverse((c) => { if (!sk && c.isSkinnedMesh && c.skeleton) sk = c; });
  const inv = (n) => { const i = sk ? sk.skeleton.bones.indexOf(B.b[n]) : -1; return i >= 0 ? sk.skeleton.boneInverses[i] : null; };
  for (let i = 0; i < 2; i++) {
    const sd = i ? '_R' : '_L', F = inv('Foot' + sd), H = inv('Hand' + sd), E = inv('LowerArm' + sd);
    if (F) { G.toe[i] = Z.clone().transformDirection(F); G.up[i] = Y.clone().transformDirection(F); }
    if (H && E) G.fin[i] = vA.setFromMatrixPosition(mI.copy(H).invert()).sub(vB.setFromMatrixPosition(mI.copy(E).invert())).transformDirection(H).clone(); // le long de l'avant-bras, dans la main
  }
  L.gg = G; return G;
}
function ptsOf(G, L) { const k = L.root.userData.fitKey || 0; if (!G.pts || G.fk !== k) { G.pts = contactPts(L.root); G.fk = k; } return G.pts; } // sommets d'appui de la tenue portée

function poseNow(R) { // posture du corps : mort, tenue du bas du corps, geste en cours
  const F = R.flow; if (!F) return 'stand'; if (F.dead) return 'down';
  const p = poseOf(F.fu), q = F.act ? poseOf(F.act.D.name) : 'stand';
  return p !== 'stand' ? p : q !== 'stand' ? q : F.lc && F.lc.post === 2 ? 'prone' : F.lc && F.lc.post === 1 ? 'crouch' : 'stand';
}

// Point le plus bas du corps par rapport au sol (m, négatif : dedans), matrices du monde à jour. feet : compter mollets et pieds ; arms :
// compter bras et mains (sinon ils sont sortis du sol à part, clearLimb : un bras ne soulève pas le corps).
function lowest(G, hm, s, R, feet, arms) {
  let lo = Infinity; const b = G.b, cap = R && R.length >= 18 ? R : CAPR;
  const at = (p, r) => { const g = p.y - r - groundUnder(hm, p.x, p.z); if (g < lo) lo = g; };
  for (let j = 0; j < CAPS.length; j++) {
    if ((!feet && j > 1 && j < 4) || (!arms && j > 3 && j < 8)) continue; // mollets : avec les pieds ; bras : avec les mains
    const c = CAPS[j], A = wp(b[c[0]], vA), B = wp(b[c[1]], vB), r0 = (cap[j * 2] || CAPR[j * 2]) * s, r1 = (cap[j * 2 + 1] || CAPR[j * 2 + 1]) * s;
    for (let k = 0; k <= 2; k++) { const t = c[2] + ((c[3] - c[2]) * k) / 2; at(vC.copy(A).lerp(B, t), r0 + ((r1 - r0) * k) / 2); }
  }
  at(wp(b.Hips, vA), GGUARD.hips * s);
  const P = G.pts || {};
  if (P.Head) pts(b.Head, P.Head, at); else { const H = wp(b.Head, vA), N = wp(b.Neck, vB); at(vC.subVectors(H, N).setLength(0.08 * s).add(H), GGUARD.head * s); }
  if (arms) for (let i = 0; i < 2; i++) { // la main : poignet, paume, bout des doigts (dans le sens de la main, poignet plié compris)
    const h = b[ARMS[i][2]], W = wp(h, vA); if (P[ARMS[i][2]]) { pts(h, P[ARMS[i][2]], at); continue; } at(W, GGUARD.hand * s);
    if (G.fin[i]) vN.copy(G.fin[i]).transformDirection(h.matrixWorld); else vN.subVectors(W, wp(b[i ? 'LowerArm_R' : 'LowerArm_L'], vB)).normalize();
    for (const t of FING) at(vC.copy(W).addScaledVector(vN, GGUARD.finger * s * t), GGUARD.tip * s * (1.6 - 0.6 * t));
  }
  if (feet) for (let i = 0; i < 2; i++) {
    const f = b[LEGS[i][2]], A = wp(f, vA); if (P[LEGS[i][2]]) { pts(f, P[LEGS[i][2]], at); continue; } at(A, GGUARD.ank * s);
    if (G.toe[i]) { vN.copy(G.toe[i]).transformDirection(f.matrixWorld); vC.copy(A).addScaledVector(vN, GGUARD.toe * s); vN.copy(G.up[i]).transformDirection(f.matrixWorld); at(vC.addScaledVector(vN, -GGUARD.ank * s * 0.6), GGUARD.toeR * s); }
  }
  return lo;
}

// Pieds du clip, debout : hauteur dessinée de chaque cheville au-dessus du plan du corps (repère du mesh) ; cible = vrai sol + cette hauteur.
function feetAim(G, hm, s, mesh) {
  let dF = Infinity; const ms = mesh.getWorldScale(vS).y;
  for (let i = 0; i < 2; i++) {
    const f = G.b[LEGS[i][2]], A = wp(f, vA), T = AT[i], h = mesh.worldToLocal(vB.copy(A)).y * ms, g = groundUnder(hm, A.x, A.z);
    T.on = h < GGUARD.plant * GGUARD.ank * s; T.y = T.on ? g + h : Math.max(A.y, g + GGUARD.ank * s); // pied levé : seulement sorti du sol
    if (T.on) { dF = Math.min(dF, T.y - A.y); const e = 0.2 * s; T.gx = (groundUnder(hm, A.x + e, A.z) - groundUnder(hm, A.x - e, A.z)) / (2 * e); T.gz = (groundUnder(hm, A.x, A.z + e) - groundUnder(hm, A.x, A.z - e)) / (2 * e); }
  }
  return Number.isFinite(dF) ? dF : 0;
}

function feetSet(G, kf, mesh) { // chevilles à leur cible (genou vers l'avant du clip), plante couchée sur la pente
  const B = G.B;
  for (let i = 0; i < 2; i++) {
    const [nu, nl, ne] = LEGS[i], T = AT[i], A = wp(B.b[ne], vA), want = A.y + (T.y - A.y) * kf;
    if (Math.abs(want - A.y) > 1e-3) {
      wp(B.b[nu], vB); wp(B.b[nl], vK); vP.copy(vK).multiplyScalar(2).sub(vB).sub(A); // le genou s'écarte de la ligne hanche-cheville par là
      if (vP.lengthSq() < 1e-6) vP.set(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y));
      twoBone(B, nu, nl, ne, vC.set(A.x, want, A.z), vP, 1);
    }
    if (T.on) { vN.set(-T.gx, 1, -T.gz).normalize(); qT.setFromUnitVectors(Y, vN).slerp(qI.identity(), 1 - kf * GGUARD.sole); turnWorld(B, ne, qT); }
  }
}

// Un membre sorti du sol par lui-même : coude ou genou relevé (l'os du haut tourne à l'épaule, à la hanche), puis le poignet ou la cheville
// relevé (deux os) de ce qui manque aux sommets proches du joint (paume, talon), la main ou le pied tourné au joint jusqu'à ce que les
// sommets du bout (doigts repliés, pointe de la botte) affleurent, et le reste relevé encore. j : 0-1 jambes, 2-3 bras.
function deep(E, F, hm, tol, A, near, o) { // sommet le plus enfoncé (o : sa position) ; near : seulement les proches du joint A (> 0) ou les loin (< 0)
  let d = -Infinity, far = 0; for (let k = 0; k < F.length; k += 3) far = Math.max(far, vS.set(F[k], F[k + 1], F[k + 2]).applyMatrix4(E.matrixWorld).distanceTo(A));
  for (let k = 0; k < F.length; k += 3) {
    vS.set(F[k], F[k + 1], F[k + 2]).applyMatrix4(E.matrixWorld); const r = vS.distanceTo(A); if ((near > 0 && r > far * 0.5) || (near < 0 && r <= far * 0.5)) continue;
    const e = groundUnder(hm, vS.x, vS.z) + PR - vS.y - tol; if (e > d) { d = e; o.copy(vS); }
  }
  return d;
}
function lift(B, nu, nl, ne, d) { // le joint du milieu garde son côté ; vers le haut seulement quand le membre est tendu (ajouté d'office, un genou à peine plié se retournait une image)
  const U = B.b[nu]; wp(B.b[ne], vA); wp(B.b[nl], vK); wp(U, vB); vC.subVectors(vA, vB).normalize(); vP.subVectors(vK, vB); vP.addScaledVector(vC, -vP.dot(vC)); vP.addScaledVector(Y, Math.max(0, 0.005 - vP.length()));
  twoBone(B, nu, nl, ne, vC.set(vA.x, vA.y + d, vA.z), vP, 1); U.updateWorldMatrix(false, true);
}
function tip(B, ne, A, T, d) { // tourne l'os ne au joint A pour monter le point T de d (descendre si d < 0)
  vN.subVectors(T, A); const L2 = vN.lengthSq(), hz = Math.hypot(vN.x, vN.z), y = clamp(vN.y + d, -Math.sqrt(L2) * 0.98, Math.sqrt(L2) * 0.98), k = hz > 1e-5 ? Math.sqrt(Math.max(0, L2 - y * y)) / hz : 0;
  vC.set(vN.x * k, y, vN.z * k); turnWorld(B, ne, qT.setFromUnitVectors(vN.normalize(), vC.normalize())); B.b[ne].updateWorldMatrix(false, true);
}
function clearLimb(G, j, hm, s, tol) {
  const B = G.B, arm = j > 1, i = j & 1, [nu, nl, ne] = (arm ? ARMS : LEGS)[i], U = B.b[nu], K = B.b[nl], E = B.b[ne], F = G.pts && G.pts[ne];
  const rK = (arm ? 0.05 : 0.06) * s;
  let d = groundUnder(hm, wp(K, vK).x, vK.z) + rK - vK.y - tol;
  if (d > 1e-3) { wp(U, vB); vC.subVectors(vK, vB); const l = vC.length(); vN.crossVectors(vC, Y); if (l > 1e-4 && vN.lengthSq() > 1e-8) { turnWorld(B, nu, qT.setFromAxisAngle(vN.normalize(), Math.asin(clamp(d / l, 0, 1)))); U.updateWorldMatrix(false, true); } }
  if (!F) { const A = wp(E, vA); d = groundUnder(hm, A.x, A.z) + (arm ? GGUARD.hand : GGUARD.ank) * s - A.y - tol; if (d > 1e-3) lift(B, nu, nl, ne, d); return; } // modèle sans sommets lus : une boule au joint
  const A = vJ, T = vT;
  d = deep(E, F, hm, tol, wp(E, A), 1, T); if (d > 1e-3) { lift(B, nu, nl, ne, d); wp(E, A); }
  d = deep(E, F, hm, tol, A, -1, T); if (d > 1e-3) tip(B, ne, A, T, d);
  d = deep(E, F, hm, tol, A, 0, T); if (d > 1e-3) lift(B, nu, nl, ne, d);
}

function settle(G, i, hm, tol) { // à genoux, assis : le pied qui flotte au-dessus d'une pente qui descend redescend (le tibia tourne au genou)
  const B = G.B, [, nl, ne] = LEGS[i], E = B.b[ne], F = G.pts && G.pts[ne]; if (!F) return;
  const d = deep(E, F, hm, tol, wp(E, vJ), 0, vT); if (d < -GGUARD.float) tip(B, nl, wp(B.b[nl], vK), vT, Math.max(d + 0.005, -GGUARD.low));
}

// Le plan du sol sous le corps (relief seul : un rocher est au-dessus), pour le shader de la peau et des habits (cloth_caps, gfx_caps :
// uCap[2 N]) : aucun sommet dessous, ourlet de robe, cape traînée, pied d'un clip. Éteint en selle, en grimpe, levé, ou hors du sol.
function plane(L, u, hm, mesh, mv) {
  const ud = L.root.userData, P = ud.gnd || (ud.gnd = new Float32Array(4)), x = mesh.position.x, z = mesh.position.z, g = groundSmooth(hm, x, z);
  if (u.ride || u.mount || u.climb || u.fly || u.held || mv.lift > 0.05 || Math.abs(mesh.position.y - (mv.bl || 0) - g) > 0.08) { P[3] = 0; return; }
  const e = 0.5, gx = (groundSmooth(hm, x + e, z) - groundSmooth(hm, x - e, z)) / (2 * e), gz = (groundSmooth(hm, x, z + e) - groundSmooth(hm, x, z - e)) / (2 * e);
  P[0] = gx; P[1] = gz; P[2] = g - gx * x - gz * z; P[3] = GGUARD.skin;
}

function feetPost(R, L, u, dt, mesh) {
  const hm = u.gh, mv = u.mv || {}, G = L.gg || init(L); if (!G.ok || !hm || !(dt > 0)) return;
  plane(L, u, hm, mesh, mv);
  const pose = poseNow(R), F = R.flow || {}, off = u.lift || u.seat || u.ride || u.mount || u.climb || u.held || u.off || u.fly || u.beast || mv.lift > 0.05 || pose === 'chair' || pose === 'bed';
  const kt = off ? 0 : GGUARD.tilt[pose] || 0, rest = !off && !!GGUARD.rest[pose], k = Math.min(1, dt * GGUARD.rate); G.kt += (kt - G.kt) * k;
  const wl = R.phys && R.phys.w ? R.phys.w.lo : 0, fp = L.feet ? L.feet.w : 0, kf = off || rest ? 0 : clamp(1 - wl, 0, 1) * clamp(1 - fp, 0, 1); // pieds du clip : ni jambes physiques, ni marche
  const busy = rest || pose !== 'stand' || F.act || u.pint || u.reach; // debout, les bras ballants : rien ne descend si bas
  if (off || (!busy && kf < 0.02 && G.dy < 1e-3 && G.kt < 1e-3 && Math.abs(G.df) < 1e-3)) { G.dy = 0; G.df = 0; return; }
  const B = G.B, h = mark(B, 'Hips'), par = h.parent, s = L.root.getWorldScale(vP).y; markHips(B);
  if (G.kt > 1e-3) { // le corps couché, assis, à genoux prend la pente sous lui
    h.getWorldPosition(vA); const e = GGUARD.span, gx = (groundUnder(hm, vA.x + e, vA.z) - groundUnder(hm, vA.x - e, vA.z)) / (2 * e), gz = (groundUnder(hm, vA.x, vA.z + e) - groundUnder(hm, vA.x, vA.z - e)) / (2 * e);
    vN.set(-gx, 1, -gz).normalize(); qT.setFromUnitVectors(Y, vN); const a = 2 * Math.acos(clamp(qT.w, -1, 1)); qT.slerp(qI.identity(), 1 - (G.kt * Math.min(1, GGUARD.steep / Math.max(1e-6, a))));
    vP.set(vA.x, groundUnder(hm, vA.x, vA.z), vA.z); h.getWorldQuaternion(qW); par.getWorldQuaternion(qP);
    h.quaternion.copy(qP.invert().multiply(qT.clone().multiply(qW))); vA.sub(vP).applyQuaternion(qT).add(vP); h.position.copy(par.worldToLocal(vA));
  }
  h.updateWorldMatrix(true, true);
  const dF = kf > 0.02 ? feetAim(G, hm, s, mesh) * kf : 0; G.df += (clamp(dF, -GGUARD.low, GGUARD.max) - G.df) * Math.min(1, dt * GGUARD.feet); // le bassin suit le pied le plus bas
  if (Math.abs(G.df) > 1e-4) { h.getWorldPosition(vA); vA.y += G.df; h.position.copy(par.worldToLocal(vA)); h.updateWorldMatrix(false, true); }
  ptsOf(G, L); const lo = lowest(G, hm, s, L.root.userData.capR, rest, false), need = clamp(rest ? -lo - GGUARD.soft * s : Math.max(0, -lo), -GGUARD.low, GGUARD.max);
  G.dy = need > G.dy ? need : G.dy + (need - G.dy) * Math.min(1, dt * GGUARD.fall); // monter d'un coup, descendre en douceur
  if (Math.abs(G.dy) > 1e-4) { h.getWorldPosition(vA); vA.y += G.dy; h.position.copy(par.worldToLocal(vA)); h.updateWorldMatrix(false, true); }
  if (kf > 0.02) feetSet(G, kf, mesh);
  if (pose === 'kneel' || pose === 'sit') for (let i = 0; i < 2; i++) settle(G, i, hm, GGUARD.soft * s);
  for (let j = kf > 0.02 ? 0 : 2; j < 4; j++) clearLimb(G, j, hm, s, rest ? GGUARD.soft * s : 0.003); // pieds du clip, bras et mains : chacun hors du sol (posé : enfoncé d'un doigt au plus)
  seal(B);
}
feetPost.lowest = (L, hm, s = L.root.getWorldScale(vP).y, feet = true, arms = true) => { const G = L.gg || init(L); if (!G.ok) return NaN; ptsOf(G, L); L.root.updateWorldMatrix(true, true); return lowest(G, hm, s, L.root.userData.capR, feet, arms); }; // outils et tests

const prevPre = ANIM_HOOKS.feetPre, prevPost = ANIM_HOOKS.feetPost;
ANIM_HOOKS.feetPre = (R, L) => { if (L.gg) undo(L.gg.B); if (prevPre) prevPre(R, L); };
ANIM_HOOKS.feetPost = (R, L, u, dt, mesh) => { if (prevPost) prevPost(R, L, u, dt, mesh); feetPost(R, L, u, dt, mesh); };
export const groundGuard = feetPost;
