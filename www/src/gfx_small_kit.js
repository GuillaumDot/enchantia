// www/src/gfx_small_kit.js — Fabrique de la petite faune (rendu seul) : toutes les espèces d'un milieu dans UN InstancedMesh, donc un
// seul appel de dessin. Chaque sommet sait à quelle espèce et à quel membre il appartient (aP), chaque instance dit laquelle elle
// montre et sa pose (iA : espèce, battement, ailes ouvertes, vol) : le nuanceur replie les autres espèces en un point. Les couleurs
// sont peintes par sommet (bec, pattes, bout d'aile), la teinte de l'instance fait varier le plumage. Vers le nuanceur : begin, puis un
// put par bête vivante, puis end ; rien d'alloué par image. herd.u01, herd.ground, herd.water, herd.afloat : les lectures communes à
// gfx_small_water.js et gfx_small_open.js (sol lissé du rendu, relief hors du rendu, niveau de l'eau de la case, pieds ou flottaison).
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { getCell } from './grid.js';
import { groundSmooth } from './loco.js';
import { heightAt, reliefCell } from './relief.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), RC = {};
const BALL = new THREE.SphereGeometry(1, 7, 5).toNonIndexed(), DROP = new THREE.SphereGeometry(1, 5, 3).toNonIndexed(), CONE = new THREE.ConeGeometry(1, 1, 4, 1, true).toNonIndexed(), STICK = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).toNonIndexed();
const SAT = 0.6, LIT = 0.6; // teintes écrites comme on les voit : le plein soleil du jeu les brûle et les sature, on les éteint d'autant (vu sur planche)
const VERT = `if (aP.y > .5 && aP.y < 1.5) {
  float wx = max(0., abs(position.x) - aP.z);
  transformed.x = sign(position.x) * (aP.z + wx * iA.z);
  transformed.y += wx * iA.y;
} else if (aP.y > 1.5 && aP.y < 2.5) {
  float lg = aP.z - position.y;
  transformed.y += lg * max(iA.w, 0.) * .9;
  transformed.z -= lg * max(iA.w, 0.);
} else if (aP.y > 2.5) {
  float nk = position.y - aP.z;
  transformed.y = aP.z + nk * (1. - .7 * max(iA.w, 0.) + 1.6 * min(iA.w, 0.));
  transformed.z -= nk * .8 * min(iA.w, 0.);
}
transformed *= step(abs(aP.x - iA.x), .5);`;

// Une pièce : { g (géométrie non indexée), m (matrice), hex, k (membre : 0 corps, 1 aile, 2 patte, 3 cou), h (charnière : demi-largeur
// du corps pour l'aile, hauteur de la hanche ou de l'épaule), col (couleur par triangle) }.
const piece = (g, m, hex, k, h, col) => ({ g, m, hex, k, h, col });
const place = (x, y, z, sx, sy, sz, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// herd(ctx, nom, espèces, n) : le maillage des n bêtes au plus ; espèces = [[pièces], …] dans l'ordre des numéros d'espèce.
export function herd(ctx, name, kinds, n) {
  let nv = 0; for (const K of kinds) for (const q of K) nv += q.g.attributes.position.count;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), ap = new Float32Array(nv * 3); let o = 0;
  kinds.forEach((K, v) => { for (const q of K) {
    const g = q.g.clone().applyMatrix4(q.m), c = g.attributes.position.count; if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    for (let i = 0; i < c; i++) { _c.setHex(q.col ? q.col[(i / 3) | 0] : q.hex); const j = (o + i) * 3, l = _c.r * 0.3 + _c.g * 0.55 + _c.b * 0.15; col[j] = (l + (_c.r - l) * SAT) * LIT; col[j + 1] = (l + (_c.g - l) * SAT) * LIT; col[j + 2] = (l + (_c.b - l) * SAT) * LIT; ap[j] = v; ap[j + 1] = q.k; ap[j + 2] = q.h; }
    o += c;
  } });
  const all = [['position', pos], ['normal', nor], ['color', col], ['aP', ap]], seen = new Map(), ix = new Uint16Array(nv); let u = 0; // sommets communs une seule fois : trois à quatre fois moins de calculs par bête
  for (let i = 0; i < nv; i++) { const key = all.map(([, a]) => Math.round(a[i * 3] * 1e4) + ',' + Math.round(a[i * 3 + 1] * 1e4) + ',' + Math.round(a[i * 3 + 2] * 1e4)).join(); let j = seen.get(key); if (j === undefined) { seen.set(key, j = u++); for (const [, a] of all) a.copyWithin(j * 3, i * 3, i * 3 + 3); } ix[i] = j; }
  const g = new THREE.BufferGeometry(); for (const [k, a] of all) g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, u * 3), 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec3 aP;\nattribute vec4 iA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT); };
  mat.customProgramCacheKey = () => 'small_kit';
  const M = new THREE.InstancedMesh(g, mat, n); M.name = name; M.frustumCulled = false; M.castShadow = false; M.setColorAt(0, _c.setHex(0xffffff)); M.count = 0; Object.assign(M.userData, { age: 0, sh: new Float32Array(n * 3), sn: 0 }); ctx.scene.add(M); (ctx.herds || (ctx.herds = [])).push(M);
  return M;
}
herd.ball = (hex, x, y, z, sx, sy, sz, rx = 0, k = 0, h = 0) => piece(BALL, place(x, y, z, sx, sy, sz, rx, 0, 0), hex, k, h);
herd.drop = (hex, x, y, z, sx, sy, sz, rx = 0, k = 0, h = 0) => piece(DROP, place(x, y, z, sx, sy, sz, rx, 0, 0), hex, k, h); // la même en moins de facettes : têtes, petits corps
herd.beak = (hex, x, y, z, w, l, dip = 0, k = 0, h = 0) => piece(CONE, place(x, y, z + l / 2, w, l, w, Math.PI / 2 + dip, 0, 0), hex, k, h); // pointe vers l'avant (z+)
herd.limb = (hex, r, a, b, k = 0, h = 0) => { // une tige de a à b : patte, cou, pince
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
  return piece(STICK, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.multiplyScalar(1 / l)), new THREE.Vector3(r, l, r)), hex, k, h);
};
const tris = (a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); g.computeVertexNormals(); return g; };
// Deux ailes à plat, repliables : charnière au flanc (h), hauteur y, demi-envergure span, corde c, recul du bout ; bras puis main (teinte tip).
herd.wings = (hex, tip, h, y, z, span, c, back = 0.4) => {
  const a = [], col = [], X = h + span, W = h + span * 0.52, z0 = z + c * 0.5, z1 = z - c * 0.5, zw = z0 + c * 0.12, tz = z - c * back;
  for (const s of [1, -1]) { a.push(s * h, y, z0, s * W, y, zw, s * h, y, z1, s * W, y, zw, s * W, y, z1, s * h, y, z1, s * W, y, zw, s * X, y, tz + c * 0.12, s * W, y, z1, s * X, y, tz + c * 0.12, s * X, y, tz - c * 0.12, s * W, y, z1); col.push(hex, hex, tip, tip); }
  return piece(tris(a), new THREE.Matrix4(), hex, 1, h, col);
};
herd.tail = (hex, y, z, l, w0, w1, dy = 0) => piece(tris([w0, y, z, -w0, y, z, w1, y + dy, z - l, -w0, y, z, -w1, y + dy, z - l, w1, y + dy, z - l]), new THREE.Matrix4(), hex, 0, 0); // éventail vers l'arrière

herd.begin = (M) => { M.count = 0; M.userData.sn = 0; };
herd.shade = (M, x, z, k) => { const U = M.userData, o = U.sn * 3; if (o < U.sh.length) { U.sh[o] = x; U.sh[o + 1] = z; U.sh[o + 2] = k; U.sn++; } }; // ombre au sol (part d'un disque de 1,5 m) : dessinée avec celles des êtres, sans appel de plus (render3d)
// Une bête à l'écran : espèce v, place, cap, tangage, roulis, taille ; flap : bout d'aile levé (m par m), fold : 0 repliée à 1 ouverte, fly : 1 en vol (pattes en arrière, cou rentré), 0 debout, -1 le bec au sol.
herd.put = (M, v, x, y, z, yaw, pitch, roll, sc, flap, fold, fly, hex) => {
  const i = M.count++, a = M.geometry.attributes.iA.array, o = i * 4; a[o] = v; a[o + 1] = flap; a[o + 2] = fold; a[o + 3] = fly;
  _e.set(pitch, yaw, roll, 'YXZ'); M.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.setScalar(sc))); M.setColorAt(i, _c.setHex(hex));
};
herd.end = (M) => { // rien à montrer : pas d'appel de dessin (sauf aux premières images, sans instance : le programme se compile au chargement, jamais en pleine balade)
  M.visible = M.count > 0 || M.userData.age++ < 4; if (!M.count) return;
  M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; M.geometry.attributes.iA.needsUpdate = true;
};

herd.u01 = (a, b, c) => hash2D(a, b, c) / 4294967296;
// Sol sous les pieds (m) : la surface du rendu ; sans rendu (Node), le relief lui-même.
herd.ground = (ctx, s, x, z) => { const v = ctx.hmap ? groundSmooth(ctx.hmap, x, z) : heightAt(s.grid, x / 2, z / 2); return v === v ? v : 0; };
herd.wet = (s, x, z) => { const v = getCell(s.grid, Math.round(x / 2), Math.round(z / 2)); return (v & 15) === 4 && ((v >> 10) & 3) !== 3; }; // en eau, pas sous un pont
herd.water = (s, x, z, d) => { reliefCell(s.grid, Math.round(x / 2), Math.round(z / 2), RC); return RC.water === RC.water ? RC.water : d; }; // niveau de l'eau (m), d à sec
// Où tient une petite bête du bord : le sol ou, s'il plonge sous la nappe (le sol du rendu est le lit de l'eau, et la berge s'y enfonce dès
// son dernier demi-mètre), l'eau elle-même, enfoncée de dip (m).
herd.afloat = (ctx, s, x, z, dip) => {
  let l = herd.water(s, x, z, -99); if (l < -98) for (let i = 0; i < 4; i++) l = Math.max(l, herd.water(s, x + (i & 1 ? 0.95 : -0.95), z + (i & 2 ? 0.95 : -0.95), -99));
  return Math.max(herd.ground(ctx, s, x, z), l - dip);
};
// Arriver par les airs et se poser en (a, b), hauteur y, sur une pente slope (m de haut par m restant) : la bête descend, freine et
// reste ; rend la distance qui reste (m). Colonnes communes aux deux modules : x y z en 2 à 4, cap 5, but 8 et 9. Ce qui se pose dans la vue du héros y vient ainsi, jamais d'un coup.
herd.land = (q, o, y, v, dt, slope = 0.34) => {
  const ex = q[o + 8] - q[o + 2], ez = q[o + 9] - q[o + 4], l = Math.hypot(ex, ez), m = Math.min(l, v * Math.min(1, 0.25 + l / 8) * dt) / Math.max(l, 1e-3);
  q[o + 2] += ex * m; q[o + 4] += ez * m; q[o + 3] += (y + Math.min(8, l * slope) - q[o + 3]) * Math.min(1, dt * 4); if (l > 0.05) q[o + 5] = Math.atan2(ex, ez); return l * (1 - m);
};
herd.bare = (v) => { const f = v & 15; return f !== 4 && f !== 8 && f !== 2 && f !== 9 && ((v >> 10) & 3) < 2 && !(v & (1 << 20)); }; // case où une bête se pose : ni eau, ni toit, ni route, ni tronc, ni mur
