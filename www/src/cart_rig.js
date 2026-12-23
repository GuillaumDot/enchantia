// www/src/cart_rig.js — La charrette attelée (côté rendu). Le modèle est un seul bloc sans pièces mobiles : on y repère les roues
// (pièces connexes en disque mince de part et d'autre de la caisse, avec leurs rayons, leur moyeu et leur bandage), on les détache
// sur un essieu qui tourne de la distance parcourue divisée par le rayon. Attelée, elle ne glisse plus de case en case : le bout du
// timon reste à la croupe du cheval et l'essieu suit (cinématique de remorque), elle coupe donc les virages comme une vraie, épouse
// la pente entre elle et sa bête et cahote sur ses roues. Le cheval, lui, tire : u.pull lu par beast_gait.js. L'essieu rompu, ou en
// épave, elle prend le modèle à terre, une roue tombée à côté ; ce que la route lui a fait d'autre (roue cassée, roue de fortune, planches
// perdues, rapiéçages) : gfx_cartwear.js. Renversée, elle est couchée sur le flanc, dételée. Géométries découpées partagées par toutes.
import * as THREE from '../vendor/three.module.min.js';
import { getAssetSync } from './asset_manifest.js';
import { groundSmooth } from './loco.js';
import { horsePt, TACK } from './gfx_harness.js';
import { lead } from './cart_drive.js';
import { sway } from './cart_sway.js';
import { dressCart, workOf, LOOK } from './gfx_cartwear.js';

const SPLIT = new Map(), _i = new THREE.Matrix4(), _t = new THREE.Matrix4(), _v = new THREE.Vector3();
const SHAFT = { wide: 1.14, free: 0.3, swing: 2.6 }; // brancards écartés autour de la bête ; écart toléré entre le pas du cheval et l'attelage (rad) ; la caisse le rattrape (rad/s)
const down = (c) => (c.st === 2 ? !c.ok : c.bk > 0); // l'essieu à terre
export const cartKey = (c) => (down(c) ? 'prop_cart_02' : 'prop_cart'); // épave ou essieu rompu : la charrette à la roue tombée

function comps(geo, M) { // pièces connexes d'une primitive, boîtes dans le repère de la charrette (positions quantifiées : getX dénormalise)
  const p = geo.attributes.position, n = p.count, par = new Int32Array(n), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let i = 0; i < n; i++) par[i] = i;
  const seen = new Map();
  for (let i = 0; i < n; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`, j = seen.get(k); if (j === undefined) seen.set(k, i); else par[f(i)] = f(j); }
  const ix = geo.index ? geo.index.array : null;
  if (ix) for (let t = 0; t < ix.length; t += 3) { const a = f(ix[t]); par[f(ix[t + 1])] = a; par[f(ix[t + 2])] = a; }
  const out = new Map(), vid = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const r = f(i); let c = out.get(r);
    if (!c) out.set(r, (c = { id: out.size, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }));
    vid[i] = c.id; _v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(M);
    for (let a = 0; a < 3; a++) { const v = _v.getComponent(a); if (v < c.min[a]) c.min[a] = v; if (v > c.max[a]) c.max[a] = v; }
  }
  const list = [...out.values()];
  for (const c of list) { c.c = [0, 1, 2].map((a) => (c.min[a] + c.max[a]) / 2); c.s = [0, 1, 2].map((a) => c.max[a] - c.min[a]); }
  return { list, vid };
}

function split(geo, vid, tag) { // trois géométries sur les mêmes sommets : la caisse (0), les roues (1), les brancards (2)
  const ix = geo.index ? geo.index.array : null, n = ix ? ix.length : geo.attributes.position.count, P = [[], [], []];
  for (let t = 0; t < n; t += 3) { const a = ix ? ix[t] : t, b = ix ? ix[t + 1] : t + 1, c = ix ? ix[t + 2] : t + 2; P[tag[vid[a]] | 0].push(a, b, c); }
  const mk = (arr) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(arr); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; return g; };
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  return { body: mk(P[0]), wheel: mk(P[1]), shaft: mk(P[2]) };
}
const part = (m, geo, name) => { const w = new THREE.Mesh(geo, m.material); w.name = name; w.castShadow = m.castShadow; w.receiveShadow = m.receiveShadow; w.layers.mask = m.layers.mask; w.matrixAutoUpdate = false; return w; };

function rig(o) { // repère les roues et les brancards, les monte sur un essieu et sur une charnière ; rien trouvé (modèle de repli) : elle suit quand même
  const C = (o.userData.cart = { axle: null, shaft: null, r: 0.47, D: 2.2, tx: 0.7, az: 0, yc: 0, ty: 0, tz: 2.2, ang: 0, dist: 0, x: o.position.x, z: o.position.z }); // repère du modèle : tx demi-voie, az essieu, yc bas des roues, ty/tz bout des brancards posés
  if (o.userData.procedural) return C;
  o.updateMatrixWorld(true); _i.copy(o.matrixWorld).invert();
  const prims = []; let best = null, zmax = 0;
  o.traverse((m) => {
    if (!m.isMesh || !m.geometry.attributes.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(_i, m.matrixWorld), P = comps(m.geometry, rel); prims.push({ m, rel, P });
    for (const c of P.list) { zmax = Math.max(zmax, c.max[2]); if (c.s[1] > 0.4 && c.s[0] < c.s[1] * 0.35 && Math.abs(c.s[1] - c.s[2]) < c.s[1] * 0.12 && Math.abs(c.c[0]) > 0.25 && (!best || c.s[1] > best.s[1])) best = c; }
  });
  if (!best) return C;
  C.flat = prims.some((q) => q.P.list.some((c) => c.s[0] > 0.8 && c.s[2] > 0.8 && c.s[1] < 0.4 && c.max[1] < 0.4)); // une roue déjà couchée à côté : le modèle penche de lui-même, tout est posé au sol
  C.r = best.s[1] / 2; C.D = Math.max(1.6, zmax); C.tx = Math.abs(best.c[0]); C.az = best.c[2]; C.yc = best.min[1]; C.ty = C.yc; C.tz = C.D;
  const piv = new THREE.Object3D(); piv.name = 'CartAxle'; piv.position.set(0, best.c[1], best.c[2]); piv.updateMatrix(); o.add(piv); C.axle = piv;
  const bar = (c) => c.s[2] > 0.9 && c.s[0] < 0.22 && c.s[1] > 0.2 && c.max[2] > zmax - 0.08 && Math.abs(c.c[0]) > 0.12, B = prims.flatMap((q) => q.P.list.filter(bar)); // les deux brancards : longs, minces, jusqu'au bout
  let hinge = null, mid = null;
  if (B.length === 2) { // charnière au ras de la caisse : relevés jusqu'au flanc du cheval, allongés jusqu'à son épaule (stepCart)
    const hy = (B[0].max[1] + B[1].max[1]) / 2 - 0.03, hz = Math.min(B[0].min[2], B[1].min[2]), dy = (B[0].s[1] + B[1].s[1]) / 2 - 0.06, dz = (B[0].s[2] + B[1].s[2]) / 2;
    hinge = new THREE.Object3D(); hinge.name = 'CartShafts'; hinge.position.set(0, hy, hz); o.add(hinge); mid = new THREE.Object3D(); hinge.add(mid);
    C.shaft = { hinge, mid, a0: Math.atan2(dy, dz), L: Math.hypot(dy, dz), y: hy, z: hz, x: (Math.abs(B[0].c[0]) + Math.abs(B[1].c[0])) / 2, th: NaN, k: 1 }; C.ty = Math.min(B[0].min[1], B[1].min[1]);
  }
  for (const q of prims) {
    const { m, rel, P } = q; q.geo = q.body = m.geometry;
    const tag = P.list.map((c) => (hinge && bar(c) ? 2 : Math.abs(c.c[1] - best.c[1]) < 0.08 && Math.abs(c.c[2] - best.c[2]) < 0.08 && Math.abs(c.c[0]) > 0.3 && c.s[1] <= best.s[1] + 0.12 && c.s[0] < 0.4 ? 1 : 0)); q.tag = tag;
    if (!tag.some(Boolean)) continue;
    let S = SPLIT.get(m.geometry.uuid); if (!S) { S = split(m.geometry, P.vid, tag); SPLIT.set(m.geometry.uuid, S); SPLIT.set(S.body.uuid, S); }
    if (tag.includes(1)) { const w = part(m, S.wheel, 'CartWheel'); w.matrix.copy(piv.matrix).invert().multiply(rel); piv.add(w); q.W = w; }
    if (tag.includes(2)) { const w = part(m, S.shaft, 'CartShaft'), sh = C.shaft; w.matrix.makeRotationX(-sh.a0).multiply(_t.makeTranslation(0, -sh.y, -sh.z)).multiply(rel); mid.add(w); } // couché à l'horizontale autour de la charnière
    m.geometry = q.body = S.body;
  }
  C.prims = prims; return C;
}

// Les brancards de la charrette o : attelée, ils montent de la caisse au flanc de la bête (ty, tz : la sangle, dans le repère de la
// charrette) et vont jusqu'à son épaule ; dételée, ils retombent le bout à terre, comme le modèle. Retourne l'angle tenu.
function shafts(C, tied, ty, tz, dt) {
  const S = C.shaft; if (!S) return 0;
  const th = tied ? Math.max(-0.2, Math.min(0.75, Math.atan2(ty - S.y, tz - S.z))) : -S.a0, k = tied ? Math.max(1, Math.min(1.5, (Math.hypot(ty - S.y, tz - S.z) + 0.3) / S.L)) : 1, f = Number.isFinite(S.th) ? Math.min(1, dt * 3) : 1;
  S.th = Number.isFinite(S.th) ? S.th + (th - S.th) * f : th; S.k += (k - S.k) * f; if (tied) S.tug = Math.hypot(ty - S.y, tz - S.z);
  S.hinge.rotation.x = -S.th; S.mid.scale.set(tied ? 1 + (SHAFT.wide - 1) * Math.min(1, (S.th + S.a0) * 2) : 1, 1, S.k); // un peu plus écartés autour de la bête
  return S.th;
}

// Modèle à poser pour la charrette c : à sa première vue, quand elle devient une épave, ou quand le .glb arrive à la place du repli.
// Retourne le nouvel objet (position et cap repris de l'ancien « o »), ou null s'il n'y a rien à changer.
export function swapCart(o, c, dt) {
  const key = cartKey(c);
  if (o && o.userData.key === key) { if (!o.userData.procedural || (o.userData.probe = (o.userData.probe || 0) + dt) < 2) return null; o.userData.probe = 0; }
  const n = getAssetSync(key); if (!n || (o && o.userData.key === key && n.userData.procedural)) return null;
  if (o) { n.position.copy(o.position); n.userData.yaw = o.userData.yaw; }
  return n;
}

// Une image pour la charrette c (caravan.js) : gy = hauteur du sol de sa case. Pose position, cap, pente, cahots, roues.
export function stepCart(ctx, o, c, dt, gy, s = null) {
  const U = o.userData, C = U.cart || rig(o), wreck = c.st === 2 && !c.ok, bk = !wreck && down(c), tip = !wreck && c.tip > 0, p = o.position, k = Math.min(1, dt * 2.2);
  const hm = c.h >= 0 ? ctx.entityMeshes.get(c.h + 1) : null, tied = !!(c.st < 2 && !tip && hm && hm.visible && Math.hypot(hm.position.x - p.x, hm.position.z - p.z) < C.D + 2.6);
  let dr = null; if (o.rotation.order !== 'YXZ') o.rotation.order = 'YXZ';
  if (!Number.isFinite(U.yaw)) U.yaw = 0;
  if (hm) { hm.userData.pull = tied ? 3 : 0; hm.userData.pullK = 1 + Math.min(1, (c.tw | 0) / 100) * 0.9; } // elle tire : redit à chaque image, oublié en trois (beast_gait.js) ; à bout de souffle, l'encolure tombe
  if (tied) { // le bout des brancards reste au flanc du cheval, l'essieu suit
    if (s) dr = lead(s, c, hm, U.yaw, dt); // le roulier mène : ligne lissée, virages anticipés (cart_drive.js)
    const mv = hm.userData.mv, hx = hm.position.x + (mv ? mv.vx * dt : 0), hz = hm.position.z + (mv ? mv.vz * dt : 0), dx = hx - p.x, dz = hz - p.z, d = Math.hypot(dx, dz); // le cheval n'avance qu'après elle dans l'image : on devance son pas
    if (d > 0.05 && !(dr && dr.v < -0.02)) { let a = Math.atan2(dx, dz) - U.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const lim = dt * (d > C.D * 0.6 ? 12 : 3.5); U.yaw += Math.max(-lim, Math.min(lim, a)); } // l'essieu ne glisse pas de côté ; demi-tour du cheval sur elle : elle pivote sans à-coup ; à reculons, c'est le conducteur qui la tient droite (elle se mettrait en travers)
    if (mv && (dr ? Math.abs(dr.v) > 0.02 : Math.hypot(mv.vx, mv.vz) > 0.3)) { let b = (dr ? dr.yaw : Math.atan2(mv.vx, mv.vz)) - U.yaw; b = Math.atan2(Math.sin(b), Math.cos(b)); const ex = Math.abs(b) - SHAFT.free; if (ex > 0 && (dr || Math.abs(b) < 2.3)) U.yaw += Math.sign(b) * Math.min(ex, dt * Math.min(SHAFT.swing, 0.8 + ex * 2.2)); } // il tourne plus court que les brancards ne le laissent : la caisse pivote derrière lui ; sans conducteur, à reculons, elle garde son cap ; mené, c'est lui qui dit où elle va (un demi-tour part aussi vers l'arrière)
    const sh = hm.userData.shaft || (hm.userData.shaft = [0, 0]); sh[0] = U.yaw; sh[1] = 3; // tenu entre les brancards : son corps garde le cap de l'attelage (loco.js), il ne passe jamais à travers
    const f = (C.tie = Math.min(1, (C.tie || 0) + dt * 2.5)); // elle rejoint son cheval en douceur, puis les brancards sont rigides
    p.x += (hx - Math.sin(U.yaw) * C.D - p.x) * f; p.z += (hz - Math.cos(U.yaw) * C.D - p.z) * f;
  } else { // dételée, épave, ou cheval hors de vue : elle rejoint sa case
    C.tie = 0; const lx = tip ? 0.55 : 0; // couchée : la caisse déborde du côté où elle a versé
    p.x += (c.cx * 2 + Math.cos(U.yaw) * lx - p.x) * k; p.z += (c.cy * 2 - Math.sin(U.yaw) * lx - p.z) * k;
    if (!wreck && !tip && (c.x !== c.cx || c.y !== c.cy)) { let a = Math.atan2(c.x - c.cx, c.y - c.cy) - U.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); U.yaw += a * k; }
  }
  const fwd = (p.x - C.x) * Math.sin(U.yaw) + (p.z - C.z) * Math.cos(U.yaw), v = dt > 0 ? Math.min(1, Math.abs(fwd) / dt) : 0; C.x = p.x; C.z = p.z;
  if (Math.abs(fwd) < 3) { C.ang += fwd / C.r; C.dist += Math.abs(fwd); } // au-delà : apparition, pas un trajet
  const W = C.sw || (C.sw = { r: 0, rv: 0, p: 0, pv: 0, y: 0, yv: 0, yaw: U.yaw, v: 0, l: 0, next: 0, n: 0 }); if (dt > 0) sway(W, c.id, Math.abs(fwd) < 3 ? fwd / dt : 0, U.yaw, dr ? dr.sim.kg : 300, dr ? dr.sim.rough : 0.9, dt); // les ressorts de la caisse (cart_sway.js)
  if (C.axle && !wreck && !bk) C.axle.rotation.x = C.ang; // la roue tourne de ce qu'elle a roulé
  const up = wreck || bk ? false : dressCart(o, C, c, workOf(s, c)), ws = c.ws || 1, lame = c.wh === 2 && !up && !bk; // l'état des roues et de la caisse ; calée sur un billot le temps de l'ouvrage
  const sy = Math.sin(U.yaw), cy = Math.cos(U.yaw), ax = p.x + sy * C.az, az = p.z + cy * C.az, gr = (x, z) => (ctx.hmap ? groundSmooth(ctx.hmap, x, z) : gy); // chaque roue sur son propre sol, pas la caisse sur celui de sa case
  const gP = gr(ax + cy * C.tx, az - sy * C.tx), gM = gr(ax - cy * C.tx, az + sy * C.tx), g = (gP + gM) / 2, roll = tip ? 0 : Math.max(-0.35, Math.min(0.35, Math.atan2(gP - gM, 2 * C.tx))); // en travers d'une pente : la caisse penche, aucune roue dans le sol
  const tA = C.ty - C.yc, tB = Math.max(0.5, C.tz - C.az), tR = Math.hypot(tA, tB), gF = gr(ax + sy * tB, az + cy * tB); // dételée : roues ET bout des brancards sur le sol (A cos a - B sin a = gF - g)
  const slope = tied || tip ? 0 : Math.max(-0.35, Math.min(0.35, Math.acos(Math.max(-1, Math.min(1, (gF - g) / tR))) - Math.atan2(tB, tA)));
  const pitch = tied ? Math.max(-0.22, Math.min(0.22, Math.atan2(p.y - hm.position.y, C.D))) : slope; // attelée : les brancards montent ou descendent vers la bête
  p.y += (g - (tip ? 0 : C.yc * Math.cos(pitch) - C.az * Math.sin(pitch)) - (wreck ? Math.min(0.5, (c.rot | 0) * 0.06) : c.bog > 0 ? 0.24 : tip ? -0.6 : lame ? LOOK.drop : 0) + W.y - p.y) * Math.min(1, dt * (tied ? 9 : 2.2));
  const lean = wreck ? (C.flat ? 0 : 0.34) : tip ? 1.38 : c.bog > 0 ? 0.06 : up || bk ? 0 : lame ? -ws * (LOOK.lean + Math.sin(C.dist * 3.7) * 0.03 * v) : (c.wh === 1 ? -ws * (0.02 + Math.sin(C.ang) * 0.035 * v) : 0) + W.r; // enlisée : enfoncée de guingois ; roue cassée : sur ce qui en reste, de ce côté ; roue de fortune : elle boite
  o.rotation.set(wreck ? (C.flat ? 0 : 0.1) + slope : tip ? 0 : pitch + W.p + (c.bog > 0 ? 0.05 : 0), U.yaw, lean + roll);
  if (C.shaft) { // les brancards montent jusqu'à la sangle du cheval, dans le repère de la caisse (gfx_harness.TACK)
    let ty = 0, tz = 0;
    if (tied) { horsePt(hm, 0, TACK.girth[1], TACK.girth[2], _v); const mv = hm.userData.mv, a = o.rotation.x, wy = _v.y - p.y, wz = (_v.x + (mv ? mv.vx * dt : 0) - p.x) * Math.sin(U.yaw) + (_v.z + (mv ? mv.vz * dt : 0) - p.z) * Math.cos(U.yaw); ty = wy * Math.cos(a) + wz * Math.sin(a); tz = wz * Math.cos(a) - wy * Math.sin(a); }
    shafts(C, tied && C.tie > 0.6, ty, tz, dt);
  }
  return tied;
}
