// www/src/phys_rig.js — Le corps physique posé sur l'humain riggé (crochets physPre / physPost d'human_anim, avant les retouches
// des animations ; foot_plant.js sauté quand les jambes sont physiques). Hors combat, debout, de près : la pose ne vient plus du clip
// de marche ou d'attente mais du corps lui-même. Les pieds
// sont des points du monde posés sur le vrai sol (phys_gait.js) et les jambes s'y plient (cinématique inverse, genou au-dessus du pied) ;
// le bassin est porté par les jambes d'appui, s'enfonce quand un pied se pose et remonte (un ressort) ; le buste en trois blocs suit
// l'élan, la pente, le virage, se tord à l'opposé du bassin et respire ; les bras pendent et balancent comme des pendules, ou vont sur
// ce que la main doit toucher (phys_act.js) ; la tête reste droite quand le buste plonge. Chaque morceau (jambes, buste, bras gauche,
// bras droit) passe à la physique à proportion de ce que le clip lui laisse (anim_flow : tenue, geste, garde, posture) : un salut garde
// son bras dessiné sur des jambes physiques, s'asseoir rend tout au clip. Réglage « Corps des personnages » (PHYS.on).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { groundUnder } from './foot_plant.js'; // ses crochets d'abord : on saute le sien quand les jambes sont physiques
import { PHYS, SLOT, bodyParams, torsoStep, armStep, elbowOf, spring } from './phys_body.js';
import { gaitNew, gaitStep, hipHeight, ankleOf, heelFor, riseOf, kneeOf } from './phys_gait.js';
import { boneSet, mark, markHips, toRest, turnAxis, setWorld, placeHips, twoBone, undo, seal, blend } from './phys_ik.js';
import { wrapPlay, intentStep, intentDrop } from './phys_act.js';

const LEGS = [['UpperLeg_L', 'LowerLeg_L', 'Foot_L'], ['UpperLeg_R', 'LowerLeg_R', 'Foot_R']], ARMS = [['UpperArm_L', 'LowerArm_L', 'Hand_L'], ['UpperArm_R', 'LowerArm_R', 'Hand_R']];
const TORSO = ['Hips', 'Spine', 'Chest', 'Neck', 'Head'], NAMES = TORSO.concat(...LEGS, ...ARMS);
const PART = { Hips: 'lo', Spine: 'lo', Chest: 'to', Neck: 'to', Head: 'to' }; for (const n of [].concat(...LEGS)) PART[n] = 'lo'; for (const n of ARMS[0]) PART[n] = 'al'; for (const n of ARMS[1]) PART[n] = 'ar';
const MOOD = { fear: [0.3, 0.1], mourn: [0.12, 0.3], hurt: [0.2, 0.12], cold: [0.2, 0.06], engage: [0.08, 0.04], alert: [-0.05, -0.06] }; // [voûté, penché] : comme human_pose
export const PRIG = Object.freeze({ rate: 5, hipW: 20, slope: 0.9 }); // poids qui passent du clip à la physique (1/s) ; ressort du bassin (sans rebond : il n'efface que les cassures) ; part de la pente prise par le pied
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), vL = new THREE.Vector3(), vF = new THREE.Vector3(), vT = new THREE.Vector3(), vP = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qS = new THREE.Quaternion(), qM = new THREE.Quaternion(), HP = new THREE.Vector3(), W = {}, TI = {}, TO = {};
const TAU = Math.PI * 2, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function stateOf(R, u) {
  return R.phys || (R.phys = { G: gaitNew(), S: new Float32Array(SLOT.n), P: bodyParams(u.bear, u.gait, {}), w: { lo: 0, to: 0, al: 0, ar: 0 }, ok: false, f: -9, x: NaN, z: NaN, vx: 0, vz: 0, ax: 0, al: 0, yaw: 0, yr: 0, cyc: 1, pph: 0, go: 0, t: 0, py: NaN, B: {}, pk: 0, wr: new Float32Array(4) });
}

function measure(L, B, mesh) { // longueurs prises sur le squelette au repos (à l'échelle du corps), puis la pose du clip rendue
  for (const n of NAMES) mark(B, n); markHips(B);
  for (const n of NAMES) B.b[n].quaternion.copy(B.rest[n]); B.b.Hips.position.copy(B.hp); L.root.updateWorldMatrix(true, true);
  const p = (n, v) => B.b[n].getWorldPosition(v), o = mesh.getWorldPosition(new THREE.Vector3()), a = p('UpperLeg_L', new THREE.Vector3()), k = p('LowerLeg_L', new THREE.Vector3()), f = p('Foot_L', new THREE.Vector3());
  const r = p('UpperLeg_R', new THREE.Vector3()), h = p('Hips', new THREE.Vector3()), s = p('UpperArm_L', new THREE.Vector3()), e = p('LowerArm_L', new THREE.Vector3()), w = p('Hand_L', new THREE.Vector3());
  const D = { thigh: a.distanceTo(k), shin: k.distanceTo(f), hw: a.distanceTo(r) / 2, ank: f.y - o.y, hipOff: h.y - a.y, hipH: h.y - o.y, torso: s.y - h.y, arm: s.distanceTo(e) + e.distanceTo(w) * 1.3, sc: B.b.Hips.parent.getWorldScale(vA).y, qf: [] };
  D.leg = D.thigh + D.shin; mesh.getWorldQuaternion(qM).invert();
  for (const l of LEGS) D.qf.push(qM.clone().multiply(B.b[l[2]].getWorldQuaternion(new THREE.Quaternion()))); // pied à plat, dans le repère du corps
  for (const n of B.on) B.b[n].quaternion.copy(B.q0[n]); B.b.Hips.position.copy(B.p0); B.on.length = 0; B.pm = false;
  B.D = D; return D;
}
function bonesOf(L, R, mesh) { if (L.phys) return L.phys; const B = boneSet(L.root, NAMES); boneSet.rest(B, R.flow && R.flow.rest); L.phys = B; if (B.ok) measure(L, B, mesh); return B; }

function feetPre(R, L) { if (L.phys) undo(L.phys); }

function wants(R, u, ph) { // ce que le clip laisse à la physique, morceau par morceau (la course aussi : elle a son temps en l'air)
  const F = R.flow, lc = F && F.lc, mv = u.mv;
  ph.ok = !!(PHYS.on && lc && u.gh && mv && !F.dead && !u.beast && !u.lift && !u.seat && !u.off && !u.fight && !u.lock && !u.vlt && !lc.post && !(mv.lift > 0.05) && !((mv.bl || 0) > 0.2));
  const w = lc ? lc.w : null, st = ph.ok ? clamp((w.idle + w.shuf + w.walk + w.run) * (1 - lc.fight), 0, 1) : 0, A = F.A, S = F.S, own = (p) => st * (1 - Math.min(1, S[p])) * (1 - Math.min(1, A[p]));
  const q = u.pint, foreign = !!u.hold || (!!u.reach && !q); // une main déjà posée ou une charge tenue (anim_touch) : buste et bras lui restent, les jambes marchent
  TI.lo = own('lo'); TI.to = foreign ? 0 : own('to'); TI.al = foreign ? 0 : q && q.hand !== 'R' ? st : own('al'); TI.ar = foreign ? 0 : q && q.hand !== 'L' ? st : own('ar');
  return TI;
}

function feetPost(R, L, u, dt, mesh) {
  const ph = stateOf(R, u), F = R.flow; wrapPlay(R);
  const T = wants(R, u, ph), k = Math.min(1, dt * PRIG.rate), gap = !F || F.frame !== ph.f + 1; ph.f = F ? F.frame : 0;
  let any = 0; for (const p in ph.w) { ph.w[p] = gap ? 0 : ph.w[p] + (T[p] - ph.w[p]) * k; any = Math.max(any, ph.w[p]); }
  if (gap) { ph.G.on = false; ph.py = NaN; ph.x = NaN; for (let k = 1; k < SLOT.n; k += 2) ph.S[k] = 0; ph.wr.fill(0); }
  if (any < 0.01 || !(dt > 0)) { ph.G.on = false; ph.py = NaN; ph.x = NaN; if (F && F.lc) ph.pph = F.lc.ph; if (u.pint && !ph.ok) intentDrop(u, mesh); return; }
  const B = bonesOf(L, R, mesh); if (!B.ok) return;
  let D = B.D; if (Math.abs(B.b.Hips.parent.getWorldScale(vA).y - D.sc) > 1e-3) D = measure(L, B, mesh);
  ph.P = bodyParams(u.bear, u.gait, ph.P);
  for (const n of NAMES) mark(B, n); markHips(B); // la pose du clip est gardée : défaite et mélange
  const hm = u.gh, ground = (x, z) => groundUnder(hm, x, z), p = mesh.position, yaw = mesh.rotation.y, lc = F.lc;
  // le corps : vitesse, élan, virage (mesurés sur la position montrée)
  if (Number.isFinite(ph.x) && Math.hypot(p.x - ph.x, p.z - ph.z) > 3) { ph.x = NaN; ph.G.on = false; } // téléporté : tout repart d'ici
  if (!Number.isFinite(ph.x)) { ph.x = p.x; ph.z = p.z; ph.vx = (u.mv && u.mv.vx) || 0; ph.vz = (u.mv && u.mv.vz) || 0; ph.x -= ph.vx * dt; ph.z -= ph.vz * dt; ph.yaw = yaw; } // il reprend la main (après un saut, un siège) : à la vitesse du corps, pas à celle d'un bond depuis sa dernière place
  const ix = (p.x - ph.x) / dt, iz = (p.z - ph.z) / dt, kv = Math.min(1, dt * 12); ph.x = p.x; ph.z = p.z;
  const vx = ph.vx + (ix - ph.vx) * kv, vz = ph.vz + (iz - ph.vz) * kv, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const ka = Math.min(1, dt * 6); ph.ax += (((vx - ph.vx) * fx + (vz - ph.vz) * fz) / dt - ph.ax) * ka; ph.vx = vx; ph.vz = vz;
  const yr = Math.atan2(Math.sin(yaw - ph.yaw), Math.cos(yaw - ph.yaw)) / dt; ph.yaw = yaw; ph.yr += (yr - ph.yr) * ka;
  const spd = Math.hypot(vx, vz), dph = ((lc.ph - ph.pph + 1) % 1) / dt; ph.pph = lc.ph; if (lc.cyc && spd > 0.3) ph.cyc += (lc.cyc - ph.cyc) * Math.min(1, dt * 20); else if (ph.ok && dph > 0.05 && dph < 4) ph.cyc += (Math.min(2.4, 1 / dph) - ph.cyc) * ka; ph.t += dt;
  if (lc.m < 0.05 && spd < 0.1) ph.go = 0; else if (!ph.go && spd > 0.12) { ph.go = 1; if (lc.m < 0.3 && ph.G.on) ph.pph = lc.ph = gaitStep.first(ph.G, p, vx, vz); } // premier pas
  vL.set(fz, 0, -fx); vF.set(fx, 0, fz); // gauche et devant du corps (horizontaux)
  const P = ph.P, Bd = ph.B, gy = ground(p.x, p.z);
  Bd.x = p.x; Bd.z = p.z; Bd.vx = vx; Bd.vz = vz; Bd.yaw = yaw; Bd.ph = lc.ph; Bd.cyc = ph.cyc; Bd.mov = lc.m; Bd.run = lc.run; Bd.hw = D.hw; Bd.leg = D.leg; Bd.lift = P.lift; Bd.err = P.err; Bd.idleT = P.idleT; Bd.yr = (u.mv && u.mv.tw) || ph.yr || 0;
  const seated = ph.G.on, G = gaitStep(ph.G, Bd, dt, ground), I = intentStep(u, mesh, D, gy, dt);
  if (u.pint) R.busy = Math.max(R.busy || 0, u.pint.d - u.pint.t); // la marche automatique attend la fin du geste (anim3d)
  // le bassin : porté par les jambes, poids sur la jambe d'appui, enfoncé quand un pied se pose
  const sh = (lc.m * Math.sin((lc.ph - 0.05) * TAU) * 0.026 * (1 - 0.6 * lc.run) + (1 - lc.m) * Math.sin(ph.t * 0.31 + P.sd * 6) * 0.012 * P.shift) * D.leg + (I ? -0.02 * I.twist : 0); // le bassin va au-dessus du pied qui porte, au plus loin à mi-appui
  HP.set(p.x + vL.x * sh, 0, p.z + vL.z * sh);
  let hy = hipHeight(G, Bd, HP.x, HP.z, D.ank); hy = Number.isFinite(hy) ? hy + D.hipOff : (Number.isFinite(ph.py) ? ph.py : gy + D.hipH);
  hy = clamp(hy - (I ? I.drop : 0), gy + D.hipH * 0.45, gy + D.hipH - 0.004 * D.sc);
  ph.hy = hy; if (!Number.isFinite(ph.py) || !seated) { ph.py = hy; ph.S[SLOT.hip] = hy; ph.S[SLOT.hip + 1] = 0; }
  HP.y = ph.py = Math.min(hy + 0.01 * D.sc, spring(ph.S, SLOT.hip, hy, PRIG.hipW, 1, dt));
  for (const n of TORSO) toRest(B, n); placeHips(B, HP, [1, 1, 1]);
  // le buste en trois blocs
  const ti = TI; ti.spd = spd; ti.acc = clamp(ph.ax, -4, 4); ti.lat = clamp(spd * ph.yr, -9, 9); ti.ph = lc.ph; ti.cyc = ph.cyc; ti.mov = lc.m; ti.run = lc.run; ti.mood = MOOD[u.mood];
  ti.slope = (ground(p.x + fx * 0.6, p.z + fz * 0.6) - ground(p.x - fx * 0.6, p.z - fz * 0.6)) / 1.2; ti.bend = I ? I.bend : 0;
  const o = torsoStep(ph.S, P, ti, ph.t, dt, TO), j = u.jolt, pitch = o.pitch - mesh.rotation.x, roll = o.roll + mesh.rotation.z;
  const yL = clamp(ph.yr * 0.05, -0.24, 0.24) * (1 - lc.run); // virage : la tête, puis les épaules, puis le bassin
  turnAxis(B, 'Hips', Y, o.hipYaw - yL * 0.15); turnAxis(B, 'Hips', vF, -o.hipRoll); turnAxis(B, 'Hips', vL, pitch * 0.15);
  turnAxis(B, 'Spine', vL, pitch * 0.4 + (j ? j.x * 0.45 : 0)); turnAxis(B, 'Spine', vF, -roll * 0.5 + o.hipRoll * 1.2 + (j ? j.z * 0.45 : 0));
  turnAxis(B, 'Chest', Y, o.chestYaw - o.hipYaw + yL * 0.35 + (u.gzC || 0) + (I ? I.twist : 0)); turnAxis(B, 'Chest', vL, pitch * 0.45 + o.breath + P.chest + (j ? j.x * 0.55 : 0)); turnAxis(B, 'Chest', vF, -roll * 0.5 + (j ? j.z * 0.55 : 0));
  const lean = o.pitch - (I ? I.bend : 0); turnAxis(B, 'Neck', Y, -o.chestYaw * 0.85 + yL * 0.55); turnAxis(B, 'Neck', vL, -lean * 0.45 + P.chin * 0.5 - P.stoop * 0.35); turnAxis(B, 'Neck', vF, roll * 0.5); // la tête reste droite et mène le virage
  turnAxis(B, 'Head', Y, -o.chestYaw * 0.15); turnAxis(B, 'Head', vL, -lean * 0.25 + P.chin * 0.5); turnAxis(B, 'Head', vF, roll * 0.4);
  if (ph.w.lo > 0.01) legs(B, D, G, Bd, ground, dt);
  for (let i = 0; i < 2; i++) { TI.one = 1 - ph.w[i ? 'al' : 'ar']; if (ph.w[i ? 'ar' : 'al'] > 0.01) arm(B, D, ph, i, I, L, dt); else armStep(ph.S, i, P, TI, dt); }
  for (const n of NAMES) W[n] = ph.w[PART[n]]; blend(B, W, ph.w.lo); seal(B);
}

function legs(B, D, G, Bd, ground, dt) { // chaque jambe sur son pied : cheville au-dessus du point posé (le pied resté derrière lève le talon), genou vers la pointe, pied à plat sur la pente
  const top = riseOf(Bd);
  for (let i = 0; i < 2; i++) {
    const f = G.f[i], [nu, nl, nf] = LEGS[i]; toRest(B, nu); toRest(B, nl); toRest(B, nf);
    if (!f.sw) { B.b[nu].getWorldPosition(vA); JP[0] = vA.x; JP[1] = vA.y; JP[2] = vA.z; const hf = heelFor(f, Bd, D.ank, JP, D.leg * 0.995, top); f.pit += clamp(hf - f.pit, -dt * 10, dt * 14); }
    ankleOf(f, Bd, D.ank, JP); vT.set(JP[0], JP[1], JP[2]); softReach(f, B.b[nu], vT, D.leg); vP.set(Math.sin(f.yaw), 0.15, Math.cos(f.yaw));
    twoBone(B, nu, nl, nf, vT, vP);
    const e = 0.15, gx = (ground(f.x + e, f.z) - ground(f.x - e, f.z)) / (2 * e), gz = (ground(f.x, f.z + e) - ground(f.x, f.z - e)) / (2 * e), lift = f.sw ? Math.sin(Math.PI * f.s) : 0;
    vA.set(-gx, 1, -gz).normalize().lerp(Y, 1 - PRIG.slope * (1 - lift)).normalize(); qS.setFromUnitVectors(Y, vA);
    qA.setFromAxisAngle(Y, f.yaw); qB.setFromAxisAngle(X, f.pit); setWorld(B, nf, qS.multiply(qA).multiply(qB).multiply(D.qf[i]));
  }
}
const JP = [0, 0, 0];
function softReach(f, hip, T, L) { hip.getWorldPosition(vA); const d = vA.distanceTo(T), r = kneeOf.soft(d, L, f); if (r < d) T.sub(vA).multiplyScalar(r / d).add(vA); }

function arm(B, D, ph, i, I, L, dt) { // bras i : la main sur la cible du geste, ou un pendule qui balance
  const [nu, nl, nh] = ARMS[i], side = i ? -1 : 1, P = ph.P, mine = I && I.w > 0.01 && (I.two || (I.hand === 'L') === !i);
  toRest(B, nu); toRest(B, nl); toRest(B, nh);
  const a = armStep(ph.S, i, P, TI, dt), av = ph.S[(i ? SLOT.armR : SLOT.armL) + 1], base = L.root.userData.armOut || 0;
  const dn = 0.5 * (-TI.slope + Math.sqrt(TI.slope * TI.slope + 0.04)), ao = Math.max(base + 0.02, base + 0.06 - a * (0.09 + 0.05 * TI.run) + dn * 0.18);
  turnAxis(B, nu, vF, side * ao); // main rentre un peu devant, s'écarte derrière et en descente, sans traverser le ventre
  const sp = 0.5 * (TO.pitch + Math.sqrt(TO.pitch * TO.pitch + 0.01));
  const wm = clamp(TI.mov, 0, 1), wi = i * 2;
  spring(ph.wr, wi, -wm * (0.132 + 0.028 * Math.tanh((a + 0.06) / 0.25)), 16, 1, dt); // le poignet suit l'avant-bras avec retard
  turnAxis(B, nu, vL, -a - sp + 0.042 * wm * (1 - TI.run)); turnAxis(B, nl, vL, -elbowOf(a, TI.run, av, TI.mov)); turnAxis(B, nh, vL, clamp(ph.wr[wi], -0.17, 0.17)); // poignet détendu de 5 à 10° en marche
  if (!mine) return;
  vT.copy(I.T); if (I.two) vT.addScaledVector(vL, side * 0.09); // à deux mains : côte à côte
  B.b[nu].getWorldPosition(vA); vA.subVectors(vT, vA).normalize(); vT.addScaledVector(vA, -0.075 * D.sc); // c'est la paume, pas le poignet, qui touche
  vP.set(0, -0.7, 0).addScaledVector(vL, side * 0.55).addScaledVector(vF, -0.25);
  twoBone(B, nu, nl, nh, vT, vP, I.w);
}

// Posé juste après human_pose et avant les retouches des animations (rig_add : regard, humeur, gestes par-dessus le corps physique), défait
// après elles (human_anim : physPre / physPost). L.phLo = part des jambes physiques : rig_add y lâche le bassin et les jambes.
ANIM_HOOKS.physPre = feetPre;
ANIM_HOOKS.physPost = (R, L, u, dt, mesh) => { feetPost(R, L, u, dt, mesh); L.phLo = R.phys ? R.phys.w.lo : 0; };
const prevPost = ANIM_HOOKS.feetPost;
ANIM_HOOKS.feetPost = (R, L, u, dt, mesh) => { if (prevPost && !(L.phLo >= 0.99)) prevPost(R, L, u, dt, mesh); }; // jambes physiques : foot_plant n'a plus rien à faire
