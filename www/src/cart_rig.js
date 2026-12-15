// www/src/cart_rig.js — La charrette attelée (côté rendu). Le modèle est un seul bloc sans pièces mobiles : on y repère les roues
// (pièces connexes en disque mince de part et d'autre de la caisse, avec leurs rayons, leur moyeu et leur bandage), on les détache
// sur un essieu qui tourne de la distance parcourue divisée par le rayon. Attelée, elle ne glisse plus de case en case : le bout du
// timon reste à la croupe du cheval et l'essieu suit (cinématique de remorque), elle coupe donc les virages comme une vraie, épouse
// la pente entre elle et sa bête et cahote sur ses roues. Le cheval, lui, tire : u.pull lu par beast_gait.js. Une épave garde le
// modèle à la roue brisée, penché sur le bas-côté ; une charrette traînée sur sa roue cassée aussi, de guingois ; une roue de fortune
// la fait boiter ; renversée, elle est couchée sur le flanc, dételée. Les géométries découpées sont partagées par toutes les charrettes.
import * as THREE from '../vendor/three.module.min.js';
import { getAssetSync } from './asset_manifest.js';
import { groundSmooth } from './loco.js';

const SPLIT = new Map(), _i = new THREE.Matrix4(), _v = new THREE.Vector3();
export const cartKey = (c) => (c.st === 2 || c.wh === 2 ? 'prop_cart_02' : 'prop_cart'); // épave ou roue cassée : la charrette à la roue tombée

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

function split(geo, vid, wheel) { // deux géométries sur les mêmes sommets : la caisse, les roues
  const ix = geo.index ? geo.index.array : null, n = ix ? ix.length : geo.attributes.position.count, B = [], W = [];
  for (let t = 0; t < n; t += 3) { const a = ix ? ix[t] : t, b = ix ? ix[t + 1] : t + 1, c = ix ? ix[t + 2] : t + 2; (wheel[vid[a]] ? W : B).push(a, b, c); }
  const mk = (arr) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(arr); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; return g; };
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  return { body: mk(B), wheel: mk(W) };
}

function rig(o) { // repère les roues, les monte sur un essieu ; sans roue trouvée (modèle de repli) : la charrette suit quand même
  const C = (o.userData.cart = { axle: null, r: 0.47, D: 2.2, ang: 0, dist: 0, x: o.position.x, z: o.position.z });
  if (o.userData.procedural) return C;
  o.updateMatrixWorld(true); _i.copy(o.matrixWorld).invert();
  const prims = []; let best = null, zmax = 0;
  o.traverse((m) => {
    if (!m.isMesh || !m.geometry.attributes.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(_i, m.matrixWorld), P = comps(m.geometry, rel); prims.push({ m, rel, P });
    for (const c of P.list) { zmax = Math.max(zmax, c.max[2]); if (c.s[1] > 0.4 && c.s[0] < c.s[1] * 0.35 && Math.abs(c.s[1] - c.s[2]) < c.s[1] * 0.12 && Math.abs(c.c[0]) > 0.25 && (!best || c.s[1] > best.s[1])) best = c; }
  });
  if (!best) return C;
  C.r = best.s[1] / 2; C.D = Math.max(1.6, zmax);
  const piv = new THREE.Object3D(); piv.name = 'CartAxle'; piv.position.set(0, best.c[1], best.c[2]); piv.updateMatrix(); o.add(piv); C.axle = piv;
  for (const { m, rel, P } of prims) {
    const wheel = P.list.map((c) => Math.abs(c.c[1] - best.c[1]) < 0.08 && Math.abs(c.c[2] - best.c[2]) < 0.08 && Math.abs(c.c[0]) > 0.3 && c.s[1] <= best.s[1] + 0.12 && c.s[0] < 0.4);
    if (!wheel.some(Boolean)) continue;
    let S = SPLIT.get(m.geometry.uuid); if (!S) { S = split(m.geometry, P.vid, wheel); SPLIT.set(m.geometry.uuid, S); SPLIT.set(S.body.uuid, S); }
    const w = new THREE.Mesh(S.wheel, m.material); w.name = 'CartWheel'; w.castShadow = m.castShadow; w.receiveShadow = m.receiveShadow; w.layers.mask = m.layers.mask;
    w.matrix.copy(piv.matrix).invert().multiply(rel); w.matrix.decompose(w.position, w.quaternion, w.scale); piv.add(w);
    m.geometry = S.body;
  }
  return C;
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
export function stepCart(ctx, o, c, dt, gy) {
  const U = o.userData, C = U.cart || rig(o), wreck = c.st === 2, tip = !wreck && c.tip > 0, p = o.position, k = Math.min(1, dt * 2.2);
  const hm = c.h >= 0 ? ctx.entityMeshes.get(c.h + 1) : null, tied = !!(!wreck && !tip && hm && hm.visible && Math.hypot(hm.position.x - p.x, hm.position.z - p.z) < C.D + 2.6);
  if (o.rotation.order !== 'YXZ') o.rotation.order = 'YXZ';
  if (!Number.isFinite(U.yaw)) U.yaw = 0;
  if (hm) hm.userData.pull = tied ? 3 : 0; // elle tire : redit à chaque image, oublié en trois (beast_gait.js)
  if (tied) { // le timon reste à la croupe du cheval, l'essieu suit
    const mv = hm.userData.mv, hx = hm.position.x + (mv ? mv.vx * dt : 0), hz = hm.position.z + (mv ? mv.vz * dt : 0), dx = hx - p.x, dz = hz - p.z, d = Math.hypot(dx, dz); // le cheval n'avance qu'après elle dans l'image : on devance son pas
    if (d > 0.05) { let a = Math.atan2(dx, dz) - U.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const lim = dt * (d > C.D * 0.6 ? 12 : 3.5); U.yaw += Math.max(-lim, Math.min(lim, a)); } // l'essieu ne glisse pas de côté ; demi-tour du cheval sur elle : elle pivote sans à-coup
    const f = (C.tie = Math.min(1, (C.tie || 0) + dt * 2.5)); // elle rejoint son cheval en douceur, puis le timon est rigide
    p.x += (hx - Math.sin(U.yaw) * C.D - p.x) * f; p.z += (hz - Math.cos(U.yaw) * C.D - p.z) * f;
  } else { // dételée, épave, ou cheval hors de vue : elle rejoint sa case
    C.tie = 0; const lx = tip ? 0.55 : 0; // couchée : la caisse déborde du côté où elle a versé
    p.x += (c.cx * 2 + Math.cos(U.yaw) * lx - p.x) * k; p.z += (c.cy * 2 - Math.sin(U.yaw) * lx - p.z) * k;
    if (!wreck && !tip && (c.x !== c.cx || c.y !== c.cy)) { let a = Math.atan2(c.x - c.cx, c.y - c.cy) - U.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); U.yaw += a * k; }
  }
  const fwd = (p.x - C.x) * Math.sin(U.yaw) + (p.z - C.z) * Math.cos(U.yaw), v = dt > 0 ? Math.min(1, Math.abs(fwd) / dt) : 0; C.x = p.x; C.z = p.z;
  if (Math.abs(fwd) < 3) { C.ang += fwd / C.r; C.dist += Math.abs(fwd); } // au-delà : apparition, pas un trajet
  if (C.axle && !wreck) C.axle.rotation.x = C.ang; // la roue tourne de ce qu'elle a roulé
  const g = tied && ctx.hmap ? groundSmooth(ctx.hmap, p.x, p.z) : gy;
  p.y += (g - (wreck ? Math.min(0.5, (c.rot | 0) * 0.06) : c.bog > 0 ? 0.24 : tip ? -0.6 : c.wh === 2 ? 0.12 : 0) + Math.abs(Math.sin(C.dist * 5.3)) * 0.012 * v - p.y) * Math.min(1, dt * (tied ? 9 : 2.2));
  const pitch = tied ? Math.max(-0.22, Math.min(0.22, Math.atan2(p.y - hm.position.y, C.D))) : 0; // les brancards montent ou descendent vers la bête
  const lean = wreck ? 0.34 : tip ? 1.38 : c.bog > 0 ? 0.06 : c.wh === 2 ? 0.2 + Math.sin(C.dist * 3.7) * 0.03 * v : Math.sin(C.dist * (c.wh === 1 ? 2.1 : 6.3)) * (c.wh === 1 ? 0.035 : 0.012) * v; // enlisée : enfoncée de guingois ; roue cassée : sur le moyeu ; roue de fortune : elle boite
  o.rotation.set(wreck ? 0.1 : tip ? 0 : pitch + Math.sin(C.dist * 4.1 + 1) * 0.007 * v + (c.bog > 0 ? 0.05 : 0), U.yaw, lean);
  return tied;
}
