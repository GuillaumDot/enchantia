// www/src/gfx_grip_heft.js — Le poids de ce qu'on tient, vu sur le corps (rendu ; même règle pour le héros et pour chaque habitant).
// arm_heft.handleOf dit ce que l'objet pèse à ce bras-là ; ici on le montre, sans effet ajouté : c'est l'objet lui-même qui bouge.
//  - Inertie (lagOne, lagAxis) : le fer d'une masse traîne derrière la main qui part, puis la rattrape ; une dague suit le poing sans
//    retard. Retard borné (jamais plus de 0,6 rad), coupé sur un saut de pose (dégainer, téléportation) : fluide, jamais mou.
//  - La pointe tombe (droop) quand l'arme pèse à ce bras ; le bouclier trop lourd se porte plus bas (shieldDrop).
//  - Torche (holdTorch) : la main la tient haute devant l'épaule, droite, flamme en l'air ; la flamme et la lumière de night_fx
//    partent de la vraie tête de la torche (u.lampAt). Pendant un geste de ce bras, elle suit simplement le poing.
//  - Lanterne (hang) : pendue à son anse, elle reste d'aplomb quel que soit le bras et se balance quand la main accélère.
//  - Arme longue hors de la garde (carryUp) : au poignet d'un bras ballant la lance piquait le sol, et la ligne des deux mains ballantes
//    ne voulait rien dire (hampe en travers des cuisses, retournée à chaque pas). Une arme d'hast se porte droite, d'une main, l'avant-bras
//    devant soi, le talon juste au-dessus du sol (la hampe file dans la main quand celle-ci descend) ; grande hache et maillet, sur l'épaule.
//  - Vitesse des gestes (heftRate) : frapper, dégainer et rengainer vont à la vitesse que ce poids permet à ce bras.
//  - zoneAt : où est, dans le monde, la zone de l'objet qui frappe (fil, pointe, tête, pommeau) — allonge et marques de coup.
import * as THREE from '../vendor/three.module.min.js';
import { handleOf } from './arm_heft.js';
import { partsOf, zoneOf } from './arm_parts.js';
import { libInfo } from './anim_lib.js';

const UP = new THREE.Vector3(0, 1, 0), qP = new THREE.Quaternion(), qT = new THREE.Quaternion(), qS = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vF = new THREE.Vector3(), vS = new THREE.Vector3();
const vP = new THREE.Vector3(), qO = new THREE.Quaternion(), sm = (x) => x * x * (3 - 2 * x);
const HV = {}, NONE = Object.freeze({ tau: 0, droop: 0, two: 0, rate: 1, h: 0 }), TIMED = new Map(), MAXLAG = 0.6;
const UPC = Object.freeze({ clear: 0.04, low: 0.45, max: 0.5, min: 0.3, // garde au sol, buste trop bas = à terre, bornes de la place du poing sur la hampe
  up: Object.freeze({ fwd: 0.22, side: 0.3, drop: 0.25, lean: 0.1 }), // droite : la main devant la hanche (m depuis le buste), à peine penchée
  shoulder: Object.freeze({ fwd: 0.24, side: 0.19, drop: 0.05, lean: -0.6, at: 0.3 }) }); // couchée sur l'épaule, fer derrière ; at : poing au-dessus du talon
let KIT = null; // { ik, placeWorld, basis, wrap } de gfx_grip.js (posés une fois : pas d'import croisé)
export const heftKit = (k) => { KIT = k; };

// Maniement de l'objet `key` tenu par i, pour la prise (relu ~2 fois par seconde) : { tau, droop, two, rate, h }.
export function heftGrip(s, i, key, u) {
  if (u && u.gripHeft) return u.gripHeft; // planches (tools/pw/grip.mjs) : poids imposé
  if (!s || !(i >= 0) || !key) return NONE;
  const h = handleOf(s, i, key, HV); return { tau: h.tau, droop: h.droop, two: h.two, rate: h.rate, h: h.h };
}

// L'objet o (quaternion local = cible déjà posée) suit la main avec le retard de son poids.
export function lagOne(hv, o, dt) {
  const tau = hv ? hv.tau : 0, U = o.userData; if (!(tau > 0)) { U.hq = null; return; }
  o.parent.getWorldQuaternion(qP); qT.copy(qP).multiply(o.quaternion);
  if (!U.hq) { U.hq = qT.clone(); return; }
  if (!(dt > 0) || U.hq.angleTo(qT) > 1.9) { U.hq.copy(qT); return; } // saut de pose : pas de traîne
  U.hq.slerp(qT, 1 - Math.exp(-dt / tau)); const a = U.hq.angleTo(qT); if (a > MAXLAG) U.hq.slerp(qT, 1 - MAXLAG / a);
  o.quaternion.copy(qP.invert()).multiply(U.hq);
}
// L'axe ax (monde, unitaire) d'un objet tenu à deux mains suit ses mains avec le même retard ; modifie ax.
export function lagAxis(hv, o, ax, dt) {
  const tau = hv ? hv.tau : 0, U = o.userData; if (!(tau > 0)) { U.hax = null; return ax; }
  if (!U.hax) { U.hax = ax.clone(); return ax; }
  if (!(dt > 0) || U.hax.dot(ax) < -0.3) { U.hax.copy(ax); return ax; }
  U.hax.lerp(ax, 1 - Math.exp(-dt / tau)).normalize(); const a = U.hax.angleTo(ax); if (a > MAXLAG) U.hax.lerp(ax, 1 - MAXLAG / a).normalize();
  return ax.copy(U.hax);
}
// Ce que le bouclier descend (m) quand il pèse à ce bras.
export const shieldDrop = (hv) => (hv ? hv.droop * 0.5 : 0);

// Torche dans la main `side` ('L' | 'R') : main devant l'épaule, torche droite un peu penchée vers l'avant. busy : ce bras fait un geste.
export function holdTorch(e, G, B, L, mesh, u, dt, busy) {
  const o = e.obj, U = o.userData, side = e.torch, sock = L.sock['Socket_Hand' + side], ch = B.b.Chest; if (!sock || !ch || !KIT) return false;
  U.tw = (U.tw ?? 1) + ((busy ? 0 : 1) - (U.tw ?? 1)) * Math.min(1, (dt || 1) * 5); const w = U.tw;
  if (w < 0.02) { u.lampAt = null; return false; }
  const fw = vF.set(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(qS)), sc = ch.getWorldScale(vS).x, sd = side === 'L' ? -1 : 1;
  ch.getWorldPosition(vA).addScaledVector(fw, 0.3 * sc).addScaledVector(vB.crossVectors(fw, UP), sd * 0.27 * sc).addScaledVector(UP, 0.03 * sc);
  KIT.ik(B, L, side, vA, sock, w);
  const ax = vB.copy(UP).addScaledVector(fw, 0.3).addScaledVector(vA.crossVectors(fw, UP), sd * 0.12).normalize();
  KIT.placeWorld(o, sock.getWorldPosition(vA), KIT.basis(ax, fw, qT));
  const t = partsOf.tool('torch'), z = t && partsOf.zone(t, 'flame'), y = z ? (z[1] + z[2]) / 2 : 0.3;
  o.updateWorldMatrix(false, false); o.localToWorld(vA.set(0, y, 0)); const P = u.lampAt || (u.lampAt = [0, 0, 0]); P[0] = vA.x; P[1] = vA.y; P[2] = vA.z;
  return true;
}

// Lanterne pendue à la main : d'aplomb (l'axe `up` local reste vers le ciel), balancée par les accélérations de la main.
export function hang(e, G, mesh, dt, u) {
  const o = e.obj, U = o.userData, P = U.pn || (U.pn = { x: 0, z: 0, vx: 0, vz: 0, px: NaN, py: 0, pz: 0, hx: 0, hz: 0 }); if (!KIT) return;
  o.parent.getWorldPosition(vA); const h = Math.min(0.05, dt || 0);
  if (h > 0 && Number.isFinite(P.px)) {
    const hx = (vA.x - P.px) / h, hz = (vA.z - P.pz) / h, ax = Math.max(-30, Math.min(30, (hx - P.hx) / h)), az = Math.max(-30, Math.min(30, (hz - P.hz) / h)); P.hx = hx; P.hz = hz;
    P.vx += (-39 * P.x - 3.2 * P.vx - ax * 4) * h; P.vz += (-39 * P.z - 3.2 * P.vz - az * 4) * h; // pendule de 25 cm, amorti
    P.x = Math.max(-0.6, Math.min(0.6, P.x + P.vx * h)); P.z = Math.max(-0.6, Math.min(0.6, P.z + P.vz * h));
  }
  P.px = vA.x; P.py = vA.y; P.pz = vA.z;
  const fw = vF.set(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(qS)), ax = vB.set(P.x, 1, P.z).normalize();
  KIT.placeWorld(o, vA, KIT.basis(ax, fw, qT)); const L = u.lampAt || (u.lampAt = [0, 0, 0]); L[0] = vA.x - ax.x * 0.2; L[1] = vA.y - ax.y * 0.2; L[2] = vA.z - ax.z * 0.2;
}

// Arme longue (e.key ; carryUp.how dit lesquelles et comment) hors de la garde (rest) : portée d'une main, droite ou sur l'épaule. Rend vrai
// tant qu'elle pose l'objet. Le poing reste sur le manche d'un bout à l'autre : l'orientation est fondue, la place de la main glisse (G.upG).
export function carryUp(e, G, B, mesh, sock, dt, rest, L) {
  const o = e.obj, ch = B.b && B.b.Chest, y0 = mesh.matrixWorld.elements[13], W = UPC[carryUp.how(e.g.kind) || carryUp.tool(e.g.kind)] || UPC.up; if (!KIT || !sock || !o) return false;
  const sc = sock.getWorldScale(vS).x, down = !!ch && ch.getWorldPosition(vA).y - y0 < UPC.low * sc; // assis au sol, à terre : pas de port
  const rise = rest && !down; G.up = (G.up || 0) + ((rise ? 1 : 0) - (G.up || 0)) * Math.min(1, (dt || 1) * 5); if (!(G.up >= 0.01)) { G.up = 0; G.upG = undefined; G.upL = 0; return false; }
  const k = sm(G.up), fw = vF.set(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(qS));
  o.updateWorldMatrix(true, false); o.getWorldPosition(vP); o.getWorldQuaternion(qO); // la tenue de garde ou au poignet, d'où l'on part
  let h0 = vB.subVectors(sock.getWorldPosition(vB), vP).dot(vA.set(0, 1, 0).applyQuaternion(qO)) / sc;
  if (!rise) G.upL = 0; // on retourne à la garde : vers la tenue du moment
  else { if (!G.upL) { G.upL = 1; (G.upQ || (G.upQ = new THREE.Quaternion())).copy(qS).invert().multiply(qO); G.upH = h0;
    qT.setFromUnitVectors(vA.set(0, 1, 0).applyQuaternion(qO), vB.copy(UP).multiplyScalar(Math.cos(W.lean)).addScaledVector(fw, Math.sin(W.lean))).multiply(qO); G.upE = vA.set(0, 0, 1).applyQuaternion(qT).dot(fw) < 0 ? -1 : 1; } // le tranchant reste du côté où il est : l'arme bascule, elle ne vrille pas (vrillée, elle passait par le travers du buste)
    qO.copy(qS).multiply(G.upQ); h0 = G.upH; } // on part de la tenue qu'on quitte, gardée dans le repère du corps : les bras qui retombent ne la défont pas
  if (ch && L) { ch.getWorldPosition(vA).addScaledVector(fw, W.fwd * sc).addScaledVector(vB.crossVectors(fw, UP), W.side * sc).addScaledVector(UP, -W.drop * sc); KIT.ik(B, L, 'R', vA, sock, k); }
  const an = W.at === undefined ? W.lean + (e.hv ? e.hv.droop * 0.5 : 0) : W.lean * sm(Math.max(0, (k - 0.85) / 0.15)), ax = vB.copy(UP).multiplyScalar(Math.cos(an)).addScaledVector(fw, Math.sin(an)); // trop lourde : elle penche ; sur l'épaule : dressée d'abord, couchée une fois la main montée (sinon le manche traverse le buste)
  qO.slerp(KIT.basis(ax, vA.copy(fw).multiplyScalar(G.upE || 1), qT), k); ax.set(0, 1, 0).applyQuaternion(qO);
  if (KIT.wrap) KIT.wrap(B, 'R', sock, ax, G, e.g.one ? k : 1); // à deux mains le poing était déjà fermé dans l'axe
  const P = partsOf(e.key), z = P && partsOf.zone(P, 'butt'), own = o.userData.butt, butt = own !== undefined ? own : z ? z[1] : -0.6, top = W.at !== undefined ? 9 : butt + (sock.getWorldPosition(vA).y - y0) / (sc * Math.max(0.3, ax.y)); // place du poing qui pose le talon au sol
  const want = W.at !== undefined ? butt + W.at : Math.max(butt + UPC.min, Math.min(own !== undefined ? 9 : UPC.max, top - UPC.clear)); G.upG = G.upG === undefined ? want : G.upG + (want - G.upG) * Math.min(1, (dt || 1) * 2);
  KIT.placeWorld(o, sock.getWorldPosition(vA).addScaledVector(ax, -(h0 + (Math.min(G.upG, top) - h0) * k) * sc), qO); return true;
}
// Prises (grip.js) portées au repos : 'up' = arme d'hast droite, talon près du sol ; 'shoulder' = long manche lourd couché sur l'épaule ; '' = aucune.
carryUp.how = (kind) => (kind === 'haft2' ? 'shoulder' : kind === 'pole1' || kind === 'pole2' || kind === 'pike' || kind === 'staff' || kind === 'walk' ? 'up' : '');

// Longs outils tenus d'une main le temps d'un souffle ou d'une phrase (tool_hold.js) : debout, le talon près du sol ; pioche et cognée sur l'épaule.
carryUp.tool = (kind) => (/^(pick|felling)$/.test(kind) ? 'shoulder' : /^(spade|shovel|hoe|fork|scythe|broom)$/.test(kind) ? 'up' : '');

// Vitesse du geste `n` pour celui dont u.hvRate dit le maniement : seuls les coups, dégainer et rengainer en dépendent.
export function heftRate(u, n) {
  const r = u && u.hvRate; if (!r || r === 1) return 1;
  let t = TIMED.get(n); if (t === undefined) { const I = libInfo(n); t = !!(I && I.ev && I.ev.some((e) => e[1] === 'hit' || e[1] === 'draw' || e[1] === 'sheathe')); TIMED.set(n, t); }
  return t ? r : 1;
}

// Délai (s) entre le début du geste `n` et l'instant où l'objet change de place (événement « draw » / « sheathe ») ; 0 si le clip n'en a pas.
export function drawHold(u, n) {
  const I = libInfo(n), e = I && I.ev && I.ev.find((x) => x[1] === 'draw' || x[1] === 'sheathe'), a = u && u.rig && u.rig.flow && u.rig.flow.act; if (!e) return 0;
  return e[0] / Math.max(0.5, a && a.D.name === n ? a.rate : heftRate(u, n) * ((I.src && I.src.rate) || 1)); // la vitesse réelle du geste lancé (maîtrise, port, poids)
}

// Position monde de la zone `name` ('' = celle du geste `clip`) de l'arme que tient mesh dans sa main droite ; null si rien en main.
export function zoneAt(mesh, key, clip, out) {
  const G = mesh && mesh.userData.gripS, e = G && G.R, o = e && e.obj; if (!o || !o.parent) return null;
  const z = zoneOf(key, clip); if (!z) return null;
  o.updateWorldMatrix(true, false); return o.localToWorld(out.set(0, zoneOf.mid(z), 0));
}
// Allonge de la zone (m depuis la main) : jusqu'où porte le geste `clip` avec l'arme `key`.
zoneAt.reach = (key, clip) => { const z = zoneOf(key, clip); return z ? Math.max(0, zoneOf.mid(z)) : 0; };
