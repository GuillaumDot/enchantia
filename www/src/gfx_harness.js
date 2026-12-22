// www/src/gfx_harness.js — Harnais et cordages (côté rendu). Un cheval attelé est tenu comme un vrai limonier : collier d'épaule au
// bas de l'encolure, dossière et sous-ventrière qui portent les brancards à son flanc, avaloire autour de la croupe, traits de corde
// du collier à la caisse (tendus quand il tire, mous à l'arrêt), guides du mors aux mains du roulier par les clés de la dossière ;
// personne sur le banc : elles sont nouées au montant de la ridelle. Un cheval monté a ses rênes dans les mains de son cavalier ;
// mené par la bride, une longe pend entre la main du héros et le licol, plus creuse quand il se rapproche. Tout est fait de brins
// (cylindres) d'un seul InstancedMesh : un appel de dessin pour l'île, rien d'alloué par image. Les points du cheval sont donnés dans
// le repère de son modèle et suivent ses os (dos : Spine, tête : Neck — beast_quad.js) ; ceux de la charrette, dans le sien.
// harnessTick : gfx_world.js, chaque image, après les charrettes. horsePt : cart_rig.js y lit où tenir les brancards.
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { cartsOf } from './caravan.js';
import { steedOf } from './steed.js';
import { mountOf } from './riders.js';

const CAP = 720, ROPE = 0x8a7a5c, HIDE = 0x35271b, UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _col = new THREE.Color(), _tl = new THREE.Vector3(), _tr = new THREE.Vector3();
// Repère du modèle de cheval (m) : sangle où tiennent les brancards, dossière, collier, mors, clés des guides, garrot, creux du dos (seat).
// Relevé sur beast_horse.glb (scripts/beings/species/horse.mjs) : à reprendre si ses mesures changent (un test le vérifie).
export const TACK = Object.freeze({ girth: [0.31, 1.2, 0.34], back: [0.19, 1.6, 0.33], belly: [0.17, 0.83, 0.33], collar: [0.265, 1.42, 0.63, 0.37, 0.36], hame: [0.27, 1.3, 0.66], bit: [0.07, 1.6, 1.17],
  neck: [0.14, 1.66, 0.64], key: [0.12, 1.63, 0.33], hip: [0.32, 1.2, -0.5], rump: [0.2, 1.2, -0.9], croup: [0, 1.61, -0.52], hand: [0.07, 1.86, 0.38], chin: [0, 1.52, 1.16], lead: 2.6, seat: 1.54 });

function bonesOf(hm) { // os du dos et de l'encolure, et leur matrice de repos (modèle -> os) ; bête pas encore riggée : on y revient
  const U = hm.userData; let H = U.hns;
  if (H && (H.spine || (H.n = (H.n + 1) % 40))) return H;
  H = U.hns = { spine: null, neck: null, si: null, ni: null, n: 1 };
  hm.traverse((o) => { if (H.spine || !o.isSkinnedMesh) return; const sk = o.skeleton; sk.bones.forEach((b, i) => { if (b.name === 'Spine') { H.spine = b; H.si = sk.boneInverses[i]; } else if (b.name === 'Neck') { H.neck = b; H.ni = sk.boneInverses[i]; } }); });
  return H;
}
// Point (x, y, z) du modèle de la bête hm, dans le monde, là où son dos (ou sa tête : neck) le porte à cette image.
export function horsePt(hm, x, y, z, out, neck) {
  const H = bonesOf(hm), b = neck ? H.neck : H.spine;
  if (!b) return out.set(x * 0.8, y * 0.8, z * 0.8).applyMatrix4(hm.matrixWorld); // modèle de repli, plus petit
  return out.set(x, y, z).applyMatrix4(neck ? H.ni : H.si).applyMatrix4(b.matrixWorld);
}

function state(ctx) {
  if (ctx.harness) return ctx.harness;
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff }), { rimLight: true }), CAP);
  im.count = 0; im.frustumCulled = false; im.name = 'Harness'; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); ctx.scene.add(im);
  return (ctx.harness = { im, n: 0, px: 0, pz: 0 });
}
function seg(R, a, b, r, hex) { // un brin de a à b
  if (R.n >= CAP) return; _d.subVectors(b, a); const l = _d.length(); if (l < 1e-4) return;
  _q.setFromUnitVectors(UP, _d.multiplyScalar(1 / l)); _p.addVectors(a, b).multiplyScalar(0.5); R.im.setMatrixAt(R.n, _m.compose(_p, _q, _s.set(r, l, r))); R.im.setColorAt(R.n, _col.setHex(hex)); R.n++;
}
function rope(R, a, b, len, r, hex, n = 5) { // corde de longueur len pendue de a à b : droite si elle est tendue, en creux sinon
  const d = a.distanceTo(b), sag = len > d ? Math.sqrt(3 * d * (len - d) / 8) : 0;
  if (sag < 0.02) return seg(R, a, b, r, hex);
  _u.copy(a); for (let i = 1; i <= n; i++) { const t = i / n; _w.lerpVectors(a, b, t); _w.y -= sag * 4 * t * (1 - t); seg(R, _u, _w, r, hex); _u.copy(_w); }
}
const hp = (R, hm, P, sg, out, neck) => { horsePt(hm, P[0] * sg, P[1], P[2], out, neck); out.x += R.px; out.z += R.pz; return out; }; // la bête avance après nous dans l'image : on devance son pas
function hands(ctx, i, sg, out) { // la main (gauche : -1, droite : 1) de l'être i, s'il a un modèle riggé à l'écran
  const m = i >= 0 ? ctx.entityMeshes.get(i + 1) : null, R = m && m.visible && m.userData.rig, L = R && R.lods && R.lods[R.cur], k = L && L.sock && L.sock[sg < 0 ? 'Socket_HandL' : 'Socket_HandR'];
  return k ? out.setFromMatrixPosition(k.matrixWorld) : null;
}

function collar(R, hm) { // l'anneau de cuir rembourré, penché comme l'épaule
  const C = TACK.collar, n = 10, cs = Math.cos(C[4]), sn = Math.sin(C[4]);
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2, y = Math.cos(t) * C[3]; horsePt(hm, Math.sin(t) * C[0] * (1 - 0.28 * Math.cos(t)), C[1] + y * cs, C[2] - y * sn, _b); _b.x += R.px; _b.z += R.pz;
    if (i) seg(R, _a, _b, 0.055, HIDE); _a.copy(_b);
  }
}
function straps(R, hm, tl, tr) { // dossière et sous-ventrière d'un brancard à l'autre, avaloire autour de la croupe, sa courroie sur les reins
  for (const P of [TACK.back, TACK.belly]) { hp(R, hm, P, -1, _a); hp(R, hm, P, 1, _b); seg(R, tl, _a, 0.022, HIDE); seg(R, _a, _b, 0.022, HIDE); seg(R, _b, tr, 0.022, HIDE); }
  hp(R, hm, TACK.hip, -1, _a); hp(R, hm, TACK.rump, -1, _b); seg(R, tl, _a, 0.02, HIDE); seg(R, _a, _b, 0.02, HIDE); hp(R, hm, TACK.croup, 1, _c); seg(R, _a, _c, 0.016, HIDE);
  hp(R, hm, TACK.rump, 1, _e); seg(R, _b, _e, 0.02, HIDE); hp(R, hm, TACK.hip, 1, _a); seg(R, _e, _a, 0.02, HIDE); seg(R, _a, tr, 0.02, HIDE); seg(R, _a, _c, 0.016, HIDE);
}
function reins(R, hm, to, sg, slack) { // du mors à `to` (main, clé, montant), le long de l'encolure
  hp(R, hm, TACK.bit, sg, _a, 1); hp(R, hm, TACK.neck, sg, _b); seg(R, _a, _b, 0.011, HIDE);
  rope(R, _b, to, _b.distanceTo(to) * slack, 0.011, HIDE, 4);
}

const at = (o, x, y, z, out) => out.set(x, y, z).applyMatrix4(o.matrixWorld); // point de la charrette o, dans le monde
function cart(ctx, R, o, c, hm, dt) { // l'attelage de c : du collier à la caisse, des brancards au dos, du mors aux mains
  const C = o.userData.cart, S = C && C.shaft, mv = hm.userData.mv, sp = mv ? Math.hypot(mv.vx, mv.vz) : 0, tl = _tl, tr = _tr;
  R.px = mv ? mv.vx * dt : 0; R.pz = mv ? mv.vz * dt : 0; o.updateMatrixWorld(true);
  if (S) { const t = S.tug || 1.5, sx = S.x * S.mid.scale.x, y = S.y + Math.sin(S.th) * t, z = S.z + Math.cos(S.th) * t; at(o, -sx, y, z, tl); at(o, sx, y, z, tr); } // où la dossière prend le brancard
  else { hp(R, hm, TACK.girth, -1, tl); hp(R, hm, TACK.girth, 1, tr); }
  collar(R, hm); straps(R, hm, tl, tr);
  for (const sg of [-1, 1]) { hp(R, hm, TACK.hame, sg, _a); at(o, sg * 0.45, 0.6, 1, _b); rope(R, _a, _b, _a.distanceTo(_b) + (sp > 0.3 ? 0 : 0.012), 0.017, ROPE, 3); } // les traits
  const B = o.userData.bench, d = c.drv, dm = d >= 0 ? ctx.entityMeshes.get(d + 1) : null, up = !!(B && dm && dm.userData.seat && dm.userData.act === 'sit_tavern'); // le meneur est sur son banc
  for (const sg of [-1, 1]) {
    hp(R, hm, TACK.key, sg, _c); reins(R, hm, _c, sg, 1);
    if (!up) at(o, 0.55, 1.08, 0.9, _e); // personne aux guides : nouées au montant de la ridelle
    else if (hands(ctx, d, sg, _e)) { _e.x += R.px; _e.z += R.pz; } else at(o, sg * 0.09, B.seat + 0.4, B.z + 0.3, _e); // dans ses mains (sans modèle riggé : sur ses genoux)
    rope(R, _c, _e, _c.distanceTo(_e) * (up ? 1.03 : 1.06), 0.011, HIDE, 4);
  }
}
function ridden(ctx, R, hm, i, dt) { // rênes d'un cheval monté : du mors aux mains du cavalier (ou au garrot s'il n'a pas de modèle)
  const mv = hm.userData.mv; R.px = mv ? mv.vx * dt : 0; R.pz = mv ? mv.vz * dt : 0;
  for (const sg of [-1, 1]) { if (!hands(ctx, i, sg, _c)) hp(R, hm, TACK.hand, sg, _c); else { _c.x += R.px; _c.z += R.pz; } reins(R, hm, _c, sg, 1.04); }
}
function led(ctx, R, hm, i) { // longe du licol à la main de celui qui mène
  if (!hands(ctx, i, 1, _c)) return; R.px = R.pz = 0; hp(R, hm, TACK.chin, 1, _a, 1);
  if (_a.distanceTo(_c) < TACK.lead + 1.5) rope(R, _c, _a, TACK.lead, 0.013, ROPE, 6);
}

// Une image : G = état de gfx_world (G.carts : id -> modèle posé à cette image). Retourne le nombre de brins dessinés.
export function harnessTick(ctx, s, G, dt) {
  const R = state(ctx); R.n = 0;
  for (const c of cartsOf(s)) {
    const o = G.carts.get(c.id), hm = o && o.userData.tied && c.h >= 0 ? ctx.entityMeshes.get(c.h + 1) : null;
    if (hm && hm.visible) cart(ctx, R, o, c, hm, dt);
  }
  const h = steedOf(s), he = h >= 0 ? s.ext[h] : null, hm = he ? ctx.entityMeshes.get(h + 1) : null; // le cheval pris par le héros (steed.js)
  if (hm && hm.visible) { if (he.order === 'ride') ridden(ctx, R, hm, s.playerIdx, dt); else if (he.order !== 'hold') led(ctx, R, hm, s.playerIdx); }
  const hour = s.minute / 60, L = (s.w && s.w.rid) || [];
  if (hour >= 6 && hour < 19) for (const i of L) { const m = mountOf(s, i), mm = m >= 0 ? ctx.entityMeshes.get(m + 1) : null, rm = mm && mm.visible ? ctx.entityMeshes.get(i + 1) : null; if (rm && rm.userData.seat) ridden(ctx, R, mm, i, dt); } // cavaliers en selle (cart_fx.seatRiders)
  R.im.count = R.n; R.im.instanceMatrix.needsUpdate = true; R.im.instanceColor.needsUpdate = true;
  return R.n;
}
