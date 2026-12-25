// www/src/gfx_reach.js — Dégainer, rengainer : la main va à l'objet, et l'objet sort de là où il était rangé (rendu ; héros et habitants).
// Les gestes (clips du fil Équipement, clips_draw.js) donnent l'allure : le buste qui se tourne, le bras qui monte, l'autre main qui
// reçoit. Mais un geste seul brasse l'air à côté de la poignée : le fourreau n'est pas au même endroit sous un sac, la hampe passe
// derrière la nuque, la poignée de l'espadon dépasse de l'épaule. Autour de l'instant où l'objet change de place (événement « draw » /
// « sheathe » du clip) :
//  - la main est amenée (IK deux os de gfx_grip) sur l'objet rangé : la poignée de l'épée à la hanche, le manche de la hache sous son
//    fer, la hampe derrière la nuque, le bord du bouclier dans le dos — puis relâchée ;
//  - l'objet, une fois dans la main, part de la place exacte qu'il avait au fourreau et s'en dégage (position et orientation fondues) :
//    la lame sort du fourreau, la hache remonte de la ceinture en glissant dans la main, le bouclier quitte le dos ; l'inverse en rangeant.
// Une arme à deux mains est tenue d'une main le temps de la saisie ; le passage à deux mains est adouci (EASE).
// STOW reprend les places de gfx_carry.layout sans habit épais (os, position, angles) ; aim() y ajoute l'épaisseur de la tenue. Un test
// compare la saisie à ce que layout pose, place par place et habit par habit. Zéro allocation par image.
import * as THREE from '../vendor/three.module.min.js';
import { GEAR_DATA } from './gear_data.js';

// emplacement -> [os, x, y, z, rx, ry, rz, main, ox, oy, site, cap] ; z des objets du dos : compté depuis le dos (sac, bouclier : voir aim) ;
// (ox, oy) : où la main saisit, dans le repère de l'objet (m) — 0, 0 = sa prise. (site, cap) : port d'une longue arme hors de sa place,
// pointe levée de `site` rad et tournée de `cap` rad vers la gauche du corps : la hampe bascule par l'avant par-dessus l'épaule, la
// grande arme du dos se couche sur l'épaule, fer en arrière. Au poing replié derrière l'épaule, elles partaient pointe en arrière ou
// fer pendant, à travers le buste (mesuré sur planche) ; d'ici elles vont à la ligne des deux mains sans quitter le poing.
// Épée à la ceinture (hanche gauche, +X) : la chape du fourreau pendue au ceinturon (BELT y), la garde juste au-dessus, la poignée en avant,
// le fourreau couché vers l'arrière (back rad), plat contre la hanche et la garde dans l'axe du corps ; sur un habit épais (pad.h) il
// s'écarte (hx) et son bas sort de l'étoffe qui s'évase (out + ho·h rad). Rend [x, y, z, rx, ry, rz] de la prise (repère des hanches).
const BELT = { x: 0.205, y: 0.085, z: 0.03, back: 0.75, out: 0.05, hx: 0.9, ho: 0.6 }, MOUTH = (w) => { const d = GEAR_DATA[w]; return d && d.sh ? d.sh[0] : 0.09; }; // MOUTH : de la prise à la chape du fourreau
const qI = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, Math.PI / 2, 0)), qH = new THREE.Quaternion(), eH = new THREE.Euler(), vH = new THREE.Vector3();
function beltSlot(h, o, w = 'sword') {
  qH.setFromEuler(eH.set(BELT.back, 0, BELT.out + BELT.ho * h)).multiply(qI); eH.setFromQuaternion(qH); vH.set(0, MOUTH(w), 0).applyQuaternion(qH);
  o[0] = BELT.x + BELT.hx * h - vH.x; o[1] = BELT.y - vH.y; o[2] = BELT.z - vH.z; o[3] = eH.x; o[4] = eH.y; o[5] = eH.z; return o;
}
const HIP0 = beltSlot(0, []);
// Arme passée à la ceinture : le fer à 20 cm au-dessus du passant, quelle que soit sa longueur, et la main la prend sous le fer. Hampe du dos :
// le talon à 1,08 m sous la poitrine (il ne traîne pas), la main la prend derrière la nuque. Rend [y de la prise, où la main saisit].
function hangAt(at, w) {
  const d = GEAR_DATA[w] || GEAR_DATA.axe; if (at === 'belt') return [0.2 - d.box[4], Math.max(0.05, d.box[4] - 0.36)];
  const y = Math.max(-0.55, -1.08 - (GEAR_DATA[w] || GEAR_DATA.spear).butt); return [y, 0.35 - y];
}
const BELT0 = hangAt('belt', 'axe'), POLE0 = hangAt('shoulder', 'spear');
export const STOW = Object.freeze({
  hip: ['hips', ...HIP0, 'R', 0, 0], small: ['hips', -0.1, 0.12, 0.15, -2.89, 0, 0, 'R', 0, 0],
  belt: ['hips', -0.21, BELT0[0], 0.03, 0.1, -Math.PI / 2, 0, 'R', 0, BELT0[1]], back: ['chest', -0.24, 0.36, -0.04, 0, 0, -2.56, 'R', 0, 0, 0.47, 2.8],
  shoulder: ['chest', -0.1, POLE0[0], -0.02, 0, 0, -0.18, 'R', 0, POLE0[1], 0.5, 0.25], shield: ['chest', 0, 0, -0.03, 0, Math.PI, 0, 'L', -0.3, 0],
  buckler: ['hips', 0.22, -0.08, -0.12, 0, Math.PI / 2, 0, 'L', 0, 0]
});
export const REACH = Object.freeze({ in: 0.3, out: 0.22, ease: 0.18, catch: 0.3, back: -0.15, bag: [0, 0, GEAR_DATA.pack.box[5], GEAR_DATA.big.box[5], GEAR_DATA.basket.box[5], GEAR_DATA.hidebag.box[5]], over: 0.11, lane: 0.215, roll: GEAR_DATA.roll_long.box[5] }); // s de clip ; dos, sacs, arme par-dessus le bouclier, couloir du bras, couverture roulée sans sac (gfx_carry)
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eA = new THREE.Euler();
const sm = (x) => x * x * (3 - 2 * x), EV = (x) => x[1] === 'draw' || x[1] === 'sheathe';
let KIT = null; // { ik, placeWorld, wrap } de gfx_grip.js
export const reachKit = (k) => { KIT = k; };
const side = () => ({ w: 0, slot: null, P: new THREE.Vector3(), H: new THREE.Vector3(), Q: new THREE.Quaternion(), A: new THREE.Quaternion(), o: null, was: false, eT: 0, eA: 0, lA: 0, wa: 0, oy: 0, x: 0, eP: new THREE.Vector3(), eQ: new THREE.Quaternion(), lP: new THREE.Vector3(), lQ: new THREE.Quaternion() });

// Ce que la main `hand` va chercher pour ce que porte c (carry.carryOf) : l'arme à sa place, le bouclier du dos ou la bocle ; null sinon.
export function slotOf(c, hand) {
  if (!c) return null;
  if (hand === 'R') return c.wk && c.w !== 'crossbow' && c.w !== 'bow' ? STOW[c.at] || null : null;
  return c.sh && !(c.two || c.w === 'bow' || c.w === 'crossbow') && !c.lit ? STOW[c.shAt === 'belt' ? 'buckler' : 'shield'] : null;
}
slotOf.hip = beltSlot; slotOf.hang = hangAt; // la même place pour gfx_carry.layout (l'épée rangée) et pour la main qui va la chercher
const HS = [];
// Poids de la saisie à l'instant x (s de clip, 0 = l'objet change de place) : monte avant, retombe après.
export const reachW = (x) => { const k = x < 0 ? 1 + x / REACH.in : 1 - x / REACH.out; return k <= 0 ? 0 : sm(Math.min(1, k)); };

// Place monde de l'objet rangé (rs.P, rs.Q) et du point que la main saisit (rs.H). pad : ce que l'habit ajoute (gfx_carry.carryPad, gardé
// dans carryS par mount) — même règle que gfx_carry.layout (un test compare les deux sur chaque habit) : le dos recule de pad.b ; aux
// hanches l'objet s'écarte de pad.h sans entrer dans le couloir du bras ; l'épée de la ceinture suit beltSlot.
function aim(rs, c, L, pad) {
  const s = rs.slot, A = L.reachA || (L.reachA = { chest: L.root.getObjectByName('Chest'), hips: L.root.getObjectByName('Hips') }), b = A[s[0]]; if (!b) return false;
  let x = s[1], y = s[2], z = s[3], rx = s[4], ry = s[5], rz = s[6]; const h = (pad && pad.h) || 0;
  rs.oy = s[9]; if (s === STOW.belt || s === STOW.shoulder) { const q = hangAt(s === STOW.belt ? 'belt' : 'shoulder', c.w); y = q[0]; rs.oy = q[1]; }
  if (s === STOW.hip) { beltSlot(h, HS, c.w); x = HS[0]; y = HS[1]; z = HS[2]; rx = HS[3]; ry = HS[4]; rz = HS[5]; }
  else if (s[0] === 'chest') z += REACH.back - ((pad && pad.b) || 0) - (REACH.bag[c.bag] || 0) - (c.roll && c.bag < 2 ? REACH.roll : 0) - (s[7] === 'R' && c.sh && c.shAt !== 'belt' ? REACH.over : 0);
  else if (h) { const r = Math.hypot(x, z) || 1; x += (x / r) * h; z += (z / r) * h; const e = Math.abs(x) - REACH.lane; if (e > 0) { x = Math.sign(x) * REACH.lane; z += (z < 0 ? -1.5 : 1.5) * e; } }
  qA.setFromEuler(eA.set(rx, ry, rz, 'XYZ')); b.updateWorldMatrix(true, false);
  rs.P.set(x, y, z); rs.H.set(s[8], rs.oy, 0).applyQuaternion(qA).add(rs.P); b.localToWorld(rs.P); b.localToWorld(rs.H);
  b.getWorldQuaternion(rs.Q).multiply(qA); if (s[10] !== undefined) L.root.getWorldQuaternion(rs.A).multiply(qA.setFromEuler(eA.set(Math.PI / 2 - s[10], s[11], 0, 'YXZ'))); return true;
}

// Par image, avant les prises (gfx_grip.rigLast) : amène les mains sur ce qu'elles vont saisir. Rend 1 (droite) | 2 (gauche) tant qu'une
// main est à la saisie. Un geste en miroir (« nom@l ») se joue seul ; ample ou retenu (« @a », « @r » : seul le buste change), la main y va.
export function reachStep(u, R, L, B, dt) {
  const F = R.flow, e = F && F.act, S = u.carryS, c = S && S.c; let x = 1e9, rs = u.reachS, bits = 0;
  if (e && c && KIT && e.dirn > 0) { const D = e.D, ev = D.rk !== undefined ? D.rk : (D.rk = /@\w*l|^stow_/.test(D.name) ? null : D.ev.find(EV) || null); if (ev) x = e.t - ev[0]; }
  const live = x < 1e8; if (!live && !rs) return 0;
  if (!rs) rs = u.reachS = { R: side(), L: side(), live: false }; rs.live = live;
  for (let k = 0; k < 2; k++) {
    const hd = k ? 'L' : 'R', r = rs[hd], w0 = live ? reachW(x) * Math.min(1, e.w * 2) : 0; r.x = x;
    if (w0 > 0) r.slot = slotOf(c, hd);
    r.w = r.slot ? (w0 >= r.w ? w0 : Math.max(w0, r.w - dt * 7)) : 0; if (!(r.w > 0.005)) { r.w = 0; continue; }
    const sock = L.sock['Socket_Hand' + hd]; if (!sock || !c || !aim(r, c, L, S.pad)) { r.w = 0; continue; }
    KIT.ik(B, L, hd, vA.copy(r.H), sock, r.w); bits |= k + 1;
  }
  return bits;
}

// La saisie est finie mais le geste qui l'a faite dure encore (le bras redescend) : la tenue de repos peut déjà reprendre — `late` : une fois
// l'autre main venue recevoir le manche (arme à deux mains), tant que les deux mains sont encore posées par le geste.
reachStep.tail = (u, late) => { const S = u.reachS; return !!S && S.live && S.R.x > REACH.out + (late ? REACH.catch : 0); };

// Après les prises : l'objet o tenu par la main `hd` part de sa place au fourreau (ou y retourne). two : faux, ou la prise à deux mains
// (grip.gripOf : a = place de la main droite sur le manche). B, sock, G (gfx_grip) : os, douille et état de la prise — pour une hampe
// portée (STOW site, cap) le poing se referme dans son axe et elle y glisse, de sa place à deux mains jusqu'à l'endroit saisi : jamais
// hors de la main, d'un bout à l'autre du geste.
export function reachPose(u, hd, o, two, dt, B, sock, G) {
  const S = u.reachS, r = S && S[hd]; if (!r || !o || !KIT) return;
  const on = r.w > 0, long = hd === 'R' && !!sock && !!r.slot && r.slot[10] !== undefined; // hampe portée
  let hold = two ? (two.line && G && G.rear === false ? two.f : two.a) || 0 : 0; const E = long && !on ? REACH.catch : REACH.ease; // où la main droite tient le manche à deux mains ; temps du passage (plus long quand l'autre main doit le recevoir)
  if (r.o !== o) { r.o = o; r.was = on; r.eT = 0; }
  if (!on && !r.was && !(r.eT > 0) && !(two && S.live)) return;
  o.updateWorldMatrix(true, false); o.getWorldPosition(vA); o.getWorldQuaternion(qB);
  if (long && !two) hold = vC.subVectors(sock.getWorldPosition(vC), vA).dot(vB.set(0, 1, 0).applyQuaternion(qB)) / vB.setFromMatrixScale(o.matrixWorld).x; // d'une main : là où le poing la tient vraiment (poignet, port droit)
  if (on && long) qB.copy(r.A).slerp(r.Q, r.w); // de la sangle (pointe au ciel) au port devant soi : par l'avant
  else if (on && hd === 'L') { vA.lerp(r.P, r.w); qB.slerp(r.Q, r.w); } // le bouclier quitte le dos pour l'avant-bras
  else if (on) { const s = r.slot, k = r.w * vB.setFromMatrixScale(o.matrixWorld).x; qB.slerp(r.Q, r.w); vA.sub(vB.set(s[8] * k, r.oy * k, 0).applyQuaternion(qB)); } // l'arme reste dans la main : elle y glisse de l'endroit saisi jusqu'à sa prise
  if ((two || long) && on !== r.was) { r.eT = E; r.eP.copy(r.lP); r.eQ.copy(r.lQ); r.eA = on ? hold : r.lA; } // d'une main à deux mains (ou l'inverse) : sans saut
  r.was = on; const ke = r.eT > 0 ? sm(Math.min(1, r.eT / E)) : 0;
  if (ke > 0) { vA.lerp(r.eP, ke); qB.slerp(r.eQ, ke); r.eT -= dt; }
  if (long && (on || ke > 0)) { // le poing d'abord (à l'instant de la saisie, l'objet est exactement à sa place), puis la hampe qui y passe
    const s = r.slot, sc = vB.setFromMatrixScale(o.matrixWorld).x, a = on && two ? two.a || 0 : hold, t = on && S.live && r.x > 0 ? sm(Math.max(0, 1 - r.x / (REACH.out + REACH.catch))) : r.w;
    r.wa = t >= r.wa ? t : Math.max(t, r.wa - dt * 7); const al = a + (r.oy - a) * r.wa; r.lA = al + (r.eA - al) * ke; // la hampe file dans le poing jusqu'à ce que l'autre main l'ait reçue
    sock.getWorldPosition(vA); if (KIT.wrap) { KIT.wrap(B, hd, sock, vC.set(0, 1, 0).applyQuaternion(qB), G); vA.lerp(sock.getWorldPosition(vC), 1 - r.w); }
    vA.sub(vB.set(s[8] * r.w * sc, r.lA * sc, 0).applyQuaternion(qB));
  }
  KIT.placeWorld(o, vA, qB); r.lP.copy(vA); r.lQ.copy(qB);
}
