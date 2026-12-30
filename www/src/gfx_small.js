// www/src/gfx_small.js — La petite faune autour du héros (rendu seul) : ce que porte chaque maille (small_life.smallAt) devient
// visible : lièvres qui broutent puis détalent en bonds quand on approche (blancs l'hiver), volées posées qui picorent et
// s'envolent, abeilles sur les prés en fleurs de jour à la belle saison, corbeaux qui tournoient au-dessus des charognes.
// Rien de cela n'est un être du monde : seul le prélèvement compte (small_life.js). Appelé chaque image par gfx_world ;
// deux InstancedMesh et un nuage de points (3 appels de dessin), rien d'alloué dans la boucle, aucun hasard (hash2D).
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { getCell } from './grid.js';
import { groundSmooth } from './loco.js';
import { smallAt } from './small_life.js';
import { floraSeason } from './pasture.js';

const FL = MATH_CAPS.FLAGS, N = {}, NH = 6, NB = 24, NE = 40, R = 13, FAR = 26, CROW = 30;
export const SMALL_GFX = { NH, NB, NE, R, flee: 9, fly: 8 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
const BIRD = new THREE.Color(0x6a5a48), CROWC = new THREE.Color(0x141416);
const u01 = (a, b, c) => hash2D(a, b, c) / 4294967296;

function merge(parts) { // géométries non indexées mises bout à bout (pas de BufferGeometryUtils dans vendor/)
  let n = 0; const all = parts.map(([g, m]) => { const q = g.toNonIndexed(); q.applyMatrix4(m); n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3); let o = 0; for (const q of all) { pos.set(q.attributes.position.array, o); o += q.attributes.position.array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const at = (x, y, z, sx, sy, sz, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));

function build(ctx) {
  const ball = new THREE.SphereGeometry(1, 7, 5), ear = new THREE.BoxGeometry(1, 1, 1);
  const hare = merge([[ball, at(0, 0.15, 0, 0.12, 0.12, 0.21)], [ball, at(0, 0.25, 0.17, 0.075, 0.075, 0.1)], [ball, at(0, 0.17, -0.2, 0.05, 0.05, 0.05)],
    [ear, at(0.03, 0.37, 0.13, 0.025, 0.15, 0.05, -0.35)], [ear, at(-0.03, 0.37, 0.13, 0.025, 0.15, 0.05, -0.35)]]);
  const wing = new Float32Array([0, 0, 0.1, 0, 0, -0.07, -0.26, 0.1, -0.03, 0, 0, -0.07, 0, 0, 0.1, 0.26, 0.1, -0.03, // ailes : le bout monte et descend avec l'échelle y
    0, 0.025, 0.15, 0, -0.035, 0, 0, 0.025, -0.12]); // corps en lame verticale
  const bird = new THREE.BufferGeometry(); bird.setAttribute('position', new THREE.BufferAttribute(wing, 3)); bird.computeVertexNormals();
  const H = new THREE.InstancedMesh(hare, new THREE.MeshLambertMaterial({ color: 0x8a7358 }), NH);
  const B = new THREE.InstancedMesh(bird, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), NB);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NE * 3), 3));
  const E = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0x5a4210, size: 0.07, sizeAttenuation: true }));
  for (const o of [H, B, E]) { o.frustumCulled = false; o.castShadow = false; o.name = 'small_life'; ctx.scene.add(o); }
  for (let i = 0; i < NH; i++) H.setMatrixAt(i, Z); for (let i = 0; i < NB; i++) { B.setMatrixAt(i, Z); B.setColorAt(i, BIRD); }
  // hares : x z yaw état(0 libre, 1 broute, 2 détale) minuterie phase ; birds : x y z yaw état(0, 1 posé, 2 envolé, 3 corbeau) phase cx cz
  return (ctx.small = { H, B, E, h: new Float32Array(NH * 6), b: new Float32Array(NB * 8), t: 0, f: 0, k: 0, crows: [], ey: new Float32Array(NE * 4) });
}

const ground = (ctx, x, z) => { const v = ctx.hmap ? groundSmooth(ctx.hmap, x, z) : 0; return v === v ? v : 0; };
function open(s, x, y) { const v = getCell(s.grid, x, y), surf = v & 15; return (surf === 0 || surf === 1 || surf === 5) && ((v >> 10) & 3) < 2 && !(v & (1 << 20)); }

function spawn(ctx, S, s, p, night, fs) { // un essai par demi-seconde : une case du pays autour du héros, hors de sa portée immédiate
  const k = S.k++, a = u01(k, 1, s.seed) * 6.283, d = 7 + u01(k, 2, s.seed) * (R - 7), x = Math.round(p.gridX + Math.cos(a) * d), y = Math.round(p.gridY + Math.sin(a) * d);
  if (!open(s, x, y)) return; const sm = smallAt(s, x, y), r = u01(k, 3, s.seed), dusk = s.minute < 480 || s.minute > 1140;
  if (r < sm.hare * (dusk ? 0.9 : 0.45)) { const i = free(S.h, 6, NH); if (i >= 0) { const o = i * 6; S.h.set([x * 2, y * 2, u01(k, 4, s.seed) * 6.283, 1, 1 + u01(k, 5, s.seed) * 2, 0], o); } return; }
  if (!night && r < sm.bird * 0.5) { const c = 3 + (hash2D(k, 6, s.seed) % 4); for (let j = 0; j < c; j++) { const i = free(S.b, 8, NB); if (i < 0) break; const o = i * 8;
    S.b.set([x * 2 + (u01(k, 10 + j, s.seed) - 0.5) * 2.4, 0, y * 2 + (u01(k, 20 + j, s.seed) - 0.5) * 2.4, u01(k, 30 + j, s.seed) * 6.283, 1, j, 0, 0], o); } }
}
function free(a, w, n) { for (let i = 0; i < n; i++) if (!a[i * w + 3]) return i; return -1; }

function hares(ctx, S, s, px, pz, dt, white) {
  S.H.material.color.setHex(white ? 0xd8d4cc : 0x8a7358);
  for (let i = 0; i < NH; i++) {
    const o = i * 6, h = S.h; if (!h[o + 3]) continue;
    const dx = h[o] - px, dz = h[o + 1] - pz, d = Math.hypot(dx, dz);
    if (d > FAR * 2 || (h[o + 3] === 2 && d > 38)) { h[o + 3] = 0; S.H.setMatrixAt(i, Z); continue; } // parti : la maille le garde
    if (h[o + 3] === 1 && d < SMALL_GFX.flee) { h[o + 3] = 2; h[o + 5] = 0; } // l'homme approche : il détale
    let lift = 0; h[o + 4] -= dt;
    if (h[o + 3] === 2) { // bonds de 1,4 m en zigzag, dos au héros
      h[o + 5] += dt * 3.4; const zig = Math.sin(h[o + 5] * 0.9) * 0.5, yaw = Math.atan2(dx, dz) + zig; h[o + 2] = yaw;
      h[o] += Math.sin(yaw) * 7 * dt; h[o + 1] += Math.cos(yaw) * 7 * dt; lift = Math.abs(Math.sin(h[o + 5] * Math.PI)) * 0.35;
    } else if (h[o + 4] < 0) { h[o + 4] = 1.2 + u01(i, S.f, 77) * 2.5; h[o + 2] += (u01(i, S.f, 78) - 0.5) * 2; h[o + 5] = 1; } // il broute, puis un petit bond
    else if (h[o + 5] > 0) { h[o + 5] -= dt * 3; h[o] += Math.sin(h[o + 2]) * 1.2 * dt; h[o + 1] += Math.cos(h[o + 2]) * 1.2 * dt; lift = Math.sin(Math.max(0, h[o + 5]) * Math.PI) * 0.15; }
    const pitch = h[o + 3] === 1 && h[o + 5] <= 0 ? 0.25 : -lift * 0.6; // museau dans l'herbe
    _e.set(pitch, h[o + 2], 0, 'YXZ'); _q.setFromEuler(_e); _p.set(h[o], ground(ctx, h[o], h[o + 1]) + lift, h[o + 1]); _s.setScalar(1);
    S.H.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  S.H.instanceMatrix.needsUpdate = true;
}

function birds(ctx, S, s, px, pz, dt) {
  for (let i = 0; i < NB; i++) {
    const o = i * 8, b = S.b, st = b[o + 4]; if (!st) continue;
    const dx = b[o] - px, dz = b[o + 2] - pz, d = Math.hypot(dx, dz); b[o + 5] += dt;
    if (st === 2 && d > 45) { b[o + 4] = 0; S.B.setMatrixAt(i, Z); continue; }
    if (st === 1 && d > FAR * 2) { b[o + 4] = 0; S.B.setMatrixAt(i, Z); continue; }
    let flap = 0.2, fold = 0.4, y;
    if (st === 1) { // posé : il picore
      if (d < SMALL_GFX.fly * (s.combat ? 3 : 1)) for (let j = 0; j < NB; j++) if (S.b[j * 8 + 4] === 1 && Math.hypot(S.b[j * 8] - b[o], S.b[j * 8 + 2] - b[o + 2]) < 4) { S.b[j * 8 + 4] = 2; S.b[j * 8 + 6] = 0; } // toute la volée part
      y = ground(ctx, b[o], b[o + 2]) + 0.04; flap = 0.8; fold = 0.45;
    } else if (st === 2) { // envol : loin du héros, en montant
      b[o + 6] += dt; const yaw = Math.atan2(dx, dz) + Math.sin(i) * 0.4; b[o + 3] = yaw; b[o] += Math.sin(yaw) * 7 * dt; b[o + 2] += Math.cos(yaw) * 7 * dt;
      y = ground(ctx, b[o], b[o + 2]) + 0.2 + Math.min(12, b[o + 6] * 4); fold = 1; flap = Math.sin(b[o + 5] * 22) * 1.6;
    } else { // corbeau : grands cercles lents au-dessus de la charogne
      const a = b[o + 5] * (0.35 + (i % 3) * 0.06) + i * 2.1, r = 4 + (i % 3) * 1.3; b[o] = b[o + 6] + Math.cos(a) * r; b[o + 2] = b[o + 7] + Math.sin(a) * r; b[o + 3] = -a;
      y = ground(ctx, b[o + 6], b[o + 7]) + 7 + (i % 3) * 1.5 + Math.sin(b[o + 5] * 0.7 + i) * 0.6; fold = 1.25; flap = Math.sin(b[o + 5] * 6) > 0.7 ? Math.sin(b[o + 5] * 14) * 1.2 : 0.15;
    }
    const peck = st === 1 && Math.sin(b[o + 5] * 3 + i) > 0.6 ? 0.6 : 0;
    _e.set(peck, b[o + 3], 0, 'YXZ'); _q.setFromEuler(_e); _p.set(b[o], y, b[o + 2]); _s.set(fold, flap, 1);
    S.B.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  S.B.instanceMatrix.needsUpdate = true;
}

function crows(S, s, p) { // charognes à moins de CROW cases : 3 corbeaux chacune, deux au plus
  let c = 0; const keep = S.crows; keep.length = 0;
  for (let i = 0; i < s.npcCount && c < 2; i++) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.DEAD) || n.bitFlags & FL.ALIVE) continue;
    if (Math.abs(n.gridX - p.gridX) > CROW || Math.abs(n.gridY - p.gridY) > CROW || !(n.gridX | n.gridY)) continue;
    keep.push(n.gridX * 2, n.gridY * 2); c++;
  }
  for (let i = 0; i < NB; i++) if (S.b[i * 8 + 4] === 3) { const k = NB - 1 - i, j = Math.floor(k / 3); if (k > 5 || j * 2 >= keep.length) { S.b[i * 8 + 4] = 0; S.B.setMatrixAt(i, Z); S.B.setColorAt(i, BIRD); } }
  for (let j = 0; j * 2 < keep.length; j++) for (let q = 0; q < 3; q++) {
    const i = NB - 1 - (j * 3 + q), o = i * 8; if (S.b[o + 4] === 3 && S.b[o + 6] === keep[j * 2] && S.b[o + 7] === keep[j * 2 + 1]) continue;
    S.b.set([keep[j * 2], 0, keep[j * 2 + 1], 0, 3, q * 3, keep[j * 2], keep[j * 2 + 1]], o); S.B.setColorAt(i, CROWC);
  }
  if (S.B.instanceColor) S.B.instanceColor.needsUpdate = true;
}

function bees(ctx, S, s, p, dt, on) { // abeilles : une poussière dorée qui butine à hauteur de fleurs, près du héros
  const pos = S.E.geometry.attributes.position, a = pos.array; S.E.visible = on; if (!on) return; let tries = 2; // deux fleurs cherchées par image au plus
  for (let i = 0; i < NE; i++) {
    const e = S.ey, o = i * 4;
    if (!e[o + 3] || Math.abs(e[o] / 2 - p.gridX) > 9 || Math.abs(e[o + 1] / 2 - p.gridY) > 9) { // nouvelle fleur visitée
      if (tries-- <= 0) { e[o + 3] = 0; a[i * 3 + 1] = -999; continue; }
      const x = p.gridX + ((hash2D(i, S.f, 91) % 15) - 7), y = p.gridY + ((hash2D(i, S.f, 92) % 15) - 7), sm = open(s, x, y) ? smallAt(s, x, y).bee : 0;
      e[o + 3] = sm > 0.35 && u01(i, S.f, 93) < sm ? 1 : 0; e[o] = x * 2 + (u01(i, S.f, 94) - 0.5) * 1.6; e[o + 1] = y * 2 + (u01(i, S.f, 95) - 0.5) * 1.6; e[o + 2] = u01(i, S.f, 96) * 6.283;
      if (!e[o + 3]) { a[i * 3 + 1] = -999; continue; }
    }
    e[o + 2] += dt * (2 + (i % 5)); const t = e[o + 2];
    a[i * 3] = e[o] + Math.cos(t) * 0.35 + Math.sin(t * 3.1) * 0.08; a[i * 3 + 2] = e[o + 1] + Math.sin(t * 1.3) * 0.35; a[i * 3 + 1] = ground(ctx, e[o], e[o + 1]) + 0.35 + Math.sin(t * 2.3) * 0.15;
  }
  pos.needsUpdate = true;
}

// Chaque image : p = héros. Rend { hares, birds } vivants (pour les tests et le Diorama).
export function stepSmallGfx(ctx, s, p, dt) {
  if (!ctx.scene || !s.grid) return null;
  const S = ctx.small || build(ctx), night = s.minute < 330 || s.minute >= 1270, fs = floraSeason(s), px = p.gridX * 2, pz = p.gridY * 2, indoor = (getCell(s.grid, p.gridX, p.gridY) & 15) === 8;
  S.t += dt; S.f++;
  if (S.t > 0.5) { S.t = 0; if (!indoor) spawn(ctx, S, s, p, night, fs); if (S.f % 4 === 0 || !S.crowT) { S.crowT = 1; crows(S, s, p); } }
  hares(ctx, S, s, px, pz, dt, fs === 3); birds(ctx, S, s, px, pz, dt);
  bees(ctx, S, s, p, dt, !night && !indoor && (fs === 0 || fs === 1) && (ctx.tier | 0) > 0 && s.weather < 2);
  let h = 0, b = 0; for (let i = 0; i < NH; i++) if (S.h[i * 6 + 3]) h++; for (let i = 0; i < NB; i++) if (S.b[i * 8 + 4]) b++;
  return { hares: h, birds: b };
}
