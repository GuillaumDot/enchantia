// www/src/gfx_lgd.js — Les bêtes légendaires à l'écran (rendu seul). Leurs signes au sol, qu'on voit à TRAIL.see cases et qu'on examine :
// empreintes, souille, tronc lacéré, plumes, os, couche, pierres ; une proie, du sang, un manteau déchiré, un gîte vide selon ce qui s'est
// passé (lgd_life.SIGN). Une géométrie par forme, bâtie au premier usage, couleurs par sommet, un seul matériau ; six signes au plus à la
// fois, chacun drapé sur le relief point par point (drape) : une empreinte ne s'enfonce pas dans une bosse. lgdTint : la robe d'une bête légendaire (gfx_wounds.js la pose sur son matériau, même programme que les autres).
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { groundSmooth } from './loco.js';
import { legendsOf, SIGN } from './lgd_life.js';
import { LEGENDS, lgdSheet } from './lgd_data.js';
import { TRAIL } from './lgd_trail.js';

const MAX = 6, GEO = {}, _c = new THREE.Color(), _t = new THREE.Vector4();
const DISC = () => new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), BALL = () => new THREE.IcosahedronGeometry(1, 1), STICK = () => new THREE.CylinderGeometry(1, 1, 1, 6), BOX = () => new THREE.BoxGeometry(1, 1, 1);
function PATCH() { // une tache au bord irrégulier : terre retournée, souille
  const g = new THREE.RingGeometry(0.001, 1, 17, 3).rotateX(-Math.PI / 2), a = g.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) { const k = Math.round(Math.atan2(a[i + 2], a[i]) * 17 / (2 * Math.PI) + 17) % 17, d = 0.78 + (hash2D(k, 5, 91) >>> 0) % 100 / 300; a[i] *= d; a[i + 2] *= d; }
  return g;
}
const MUD = 0x1d150e, EARTH = 0x2b2015, TURNED = 0x453d33, BONE = 0xb9ad93, BLOOD = 0x3a0806, WOOD = 0x3b2a1c, SAP = 0xa9834f, GRASS = 0x4a4a22, STONE = 0x5d5a55;
// p(forme, couleur, x, y, z, sx, sy, sz, rotation autour de y, penché en x, en z)
const p = (g, hex, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => ({ g, hex, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)) });
const print = (x, z, r, a = 0) => [p(DISC, MUD, x, 0.012, z, 0.13 * r, 1, 0.12 * r, a), ...[-0.13, -0.045, 0.045, 0.13].map((d) => p(DISC, MUD, x + (d * Math.cos(a) + 0.17 * Math.sin(a)) * r, 0.013, z + (0.17 * Math.cos(a) - d * Math.sin(a)) * r - Math.abs(d) * 0.3 * r, 0.04 * r, 1, 0.055 * r, a))];
const bone = (x, z, l, a) => [p(STICK, BONE, x, 0.05, z, 0.025, l, 0.025, a, Math.PI / 2), ...[-1, 1].map((k) => p(BALL, BONE, x + Math.sin(a) * l * 0.5 * k, 0.05, z + Math.cos(a) * l * 0.5 * k, 0.05, 0.045, 0.05))];
const stain = (r) => [p(DISC, BLOOD, 0.1, 0.015, 0, 0.45 * r, 1, 0.34 * r, 0.6), p(DISC, BLOOD, -0.4 * r, 0.016, 0.3, 0.16, 1, 0.12), p(DISC, BLOOD, 0.55 * r, 0.016, -0.35, 0.1, 1, 0.14)];
const lair = (r, hex) => [p(PATCH, EARTH, 0, 0.014, 0, r, 1, r * 0.8), ...Array.from({ length: 13 }, (_, k) => { const a = k * 0.483; return p(STICK, hex, Math.cos(a) * r, 0.07, Math.sin(a) * r * 0.8, 0.05, 0.55, 0.05, -a, Math.PI / 2, 0.2); })];
const trunk = () => [p(STICK, WOOD, 0, 0.21, 0, 0.21, 2.3, 0.21, 0.4, Math.PI / 2), p(STICK, WOOD, 0.45, 0.4, 0.5, 0.05, 0.6, 0.05, 0.2, 0.9), ...[-0.09, 0, 0.09].map((d) => p(BOX, SAP, 0.075 + d * 1.2, 0.405 - Math.abs(d) * 0.35, 0.05 + d * 0.3, 0.032, 0.03, 0.95, 0.4))];
const SHAPE = {
  paw: () => [p(PATCH, TURNED, 0, 0.004, 0.1, 0.95, 1, 1.6, 0.05), ...print(-0.38, -0.85, 2.3, 0.1), ...print(0.36, -0.2, 2.3, -0.05), ...print(-0.34, 0.5, 2.3, 0.12), ...print(0.38, 1.15, 2.3, 0)],
  wallow: () => [p(PATCH, MUD, 0, 0.016, 0, 1.15, 1, 0.8, 0.3), ...Array.from({ length: 11 }, (_, k) => { const a = k * 0.571; return p(BALL, EARTH, Math.cos(a) * 1.2, 0.03, Math.sin(a) * 0.85, 0.24, 0.1, 0.2, a); }), ...print(0.3, 1.25, 1.3, 0.2)],
  claw: trunk,
  feather: () => [...Array.from({ length: 9 }, (_, k) => p(BOX, k % 3 ? 0x8f8672 : 0xc9c2b2, Math.cos(k * 2.4) * (0.15 + k * 0.07), 0.03, Math.sin(k * 2.4) * (0.15 + k * 0.07), 0.05, 0.012, 0.22, k * 1.7, 0.12)), ...print(0.6, 0.6, 0.8, 2.6)],
  bones: () => [...bone(0, 0, 0.6, 0.4), ...bone(0.3, 0.25, 0.42, 1.7), ...bone(-0.35, 0.2, 0.35, 2.6), p(BALL, BONE, -0.25, 0.1, -0.3, 0.13, 0.1, 0.19, 0.5), p(BALL, BONE, -0.32, 0.07, -0.47, 0.07, 0.06, 0.1, 0.5)],
  bed: () => lair(0.75, GRASS),
  stones: () => [[0, 0.16, 0, 0.3], [0.34, 0.1, 0.12, 0.2], [-0.3, 0.12, 0.16, 0.22], [0.02, 0.44, 0.02, 0.2], [0.05, 0.64, 0, 0.13]].map(([x, y, z, r], k) => p(BALL, STONE, x, y, z, r, r * 0.72, r * 0.9, k)),
  kill: () => [...stain(1.2), ...bone(0.1, 0.1, 0.5, 1.1), p(BALL, 0x57402c, -0.1, 0.12, -0.15, 0.42, 0.16, 0.24, 0.7)],
  raid: () => [...stain(1), ...Array.from({ length: 6 }, (_, k) => p(BOX, 0xb9b2a4, 0.5 + k * 0.17, 0.02, 0.1 * (k % 2), 0.1, 0.02, 0.06, k))],
  man: () => [...stain(1.3), p(BOX, 0x4b3a30, 0.1, 0.04, 0.35, 0.75, 0.04, 0.5, 0.5), p(BOX, 0x3c2e27, -0.22, 0.07, 0.42, 0.3, 0.05, 0.32, 1.2), p(STICK, WOOD, -0.5, 0.05, -0.1, 0.025, 1.1, 0.025, 0.9, Math.PI / 2)],
  den: () => lair(1.35, WOOD)
};
const OF = { [SIGN.raid]: 'raid', [SIGN.man]: 'man', [SIGN.den]: 'den' };
export function shapeOf(k) { // toutes les pièces d'une forme en une géométrie, couleurs par sommet
  if (GEO[k]) return GEO[k]; const P = [], C = [], Q = [];
  for (const { g, hex, m } of SHAPE[k]()) {
    let q = g(); if (q.index) q = q.toNonIndexed(); q.applyMatrix4(m); q.computeVertexNormals(); _c.setHex(hex); const a = q.attributes.position.array, b = q.attributes.normal.array;
    for (let i = 0; i < a.length; i++) { P.push(a[i]); Q.push(b[i]); C.push(i % 3 ? (i % 3 === 1 ? _c.g : _c.b) : _c.r); }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return (GEO[k] = G);
}
// La forme du signe r = [x, y, heure, ce qui s'est passé] de la bête d'espèce k.
export const signShape = (k, r) => (r[3] === SIGN.kill ? 'kill' : OF[r[3]] || LEGENDS[k].sh);

// Une copie de la forme G tournée de yaw et posée point par point sur le sol autour de (wx, wz) m.
function drape(h, G, wx, wz, yaw) {
  const D = G.clone().rotateY(yaw), a = D.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) { const y = groundSmooth(h, wx + a[i], wz + a[i + 2]); a[i + 1] += (y === y ? y : 0) + 0.025; }
  D.computeBoundingSphere(); return D;
}

// À la cadence du décor (gfx_world.stepWorldGfx) : pose les signes à portée du héros. -> signes montrés
export function stepLgdGfx(ctx, s, me) {
  let L = null, n = 0; const see = TRAIL.see;
  for (const q of legendsOf(s)) for (const r of q.g) if (Math.abs(r[0] - me.gridX) <= see && Math.abs(r[1] - me.gridY) <= see) (L || (L = [])).push([q, r]);
  const M = ctx.lgdSigns; if (!L && !M) return 0;
  const B = M || (ctx.lgdSigns = { mat: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), at: [] });
  for (; L && n < L.length && n < MAX; n++) {
    let o = B.at[n]; if (!o) { o = new THREE.Mesh(undefined, B.mat); o.name = 'SigneLegende'; o.matrixAutoUpdate = false; o.receiveShadow = true; ctx.scene.add(o); B.at.push(o); }
    const [q, r] = L[n], id = q.k + r.join(); o.visible = true; if (o.userData.id === id && o.userData.h === ctx.hmap) continue;
    o.geometry.dispose(); o.geometry = drape(ctx.hmap, shapeOf(signShape(q.k, r)), r[0] * 2, r[1] * 2, ((hash2D(r[0], r[1], 77) >>> 0) % 628) / 100); o.matrix.makeTranslation(r[0] * 2, 0, r[1] * 2); o.matrixWorldNeedsUpdate = true; o.userData.id = id; o.userData.h = ctx.hmap;
  }
  for (let k = n; k < B.at.length; k++) B.at[k].visible = false;
  return n;
}

// Teinte [r, v, b, part] de la robe d'une bête, ou null si elle n'a rien de légendaire.
export function lgdTint(n, e) { const T = lgdSheet(n, e); return T ? _t.set(T.tint[0], T.tint[1], T.tint[2], T.tint[3]) : null; }
