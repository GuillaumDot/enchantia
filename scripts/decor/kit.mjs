// scripts/decor/kit.mjs — Atelier du décor : pièces, matières nommées, nœuds, points d'abord, écriture GLB (sans Blender).
// Un modèle = des pièces posées par put() (géométrie three, matière nommée, couleur par sommet), rangées par nœud. Conventions du
// jeu : 1 u = 1 m, Y en haut, pied à Y = 0, origine = point de pose, façade et porte vers +Z. Le nom d'une matière dit sa surface
// (gfx_surface : wood, stone, metal, cloth, straw, leather, bone) ; un nœud « leaves » ou « cloth » bouge au vent ; un nœud
// « roof_detachable » est le toit (une seule matière) ; les pivots (Pivot_Lid, Pivot_Hinge…) tournent autour de leur origine.
// Points d'abord : sock(nom, [x, y, z], lacet) écrit un nœud vide « sock_nom » que tools/foot.mjs relève (porte, place assise,
// côté d'usage, perchoir). Tout part de la forme : ce qui bloque, ce qui se grimpe, où l'on se tient se mesurent sur le modèle.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as THREE from '../../www/vendor/three.module.min.js';

export { THREE };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rTop, rBot, h, s = 8, open = false) => new THREE.CylinderGeometry(rTop, rBot, h, s, 1, open);
export const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
export const ball = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
export const lathe = (pts, s = 8) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), s); // profil [rayon, y] de bas en haut
export function tris(P) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat(2)), 3)); g.computeVertexNormals(); return g; } // triangles libres [[a, b, c]…], sens trigonométrique vu de dehors
export const quad = (a, b, c, d) => tris([[a, b, c], [a, c, d]]); // quatre coins dans le sens trigonométrique vu de dehors
export function prism(w, h, d) { // pignon : triangle (base w, hauteur h) dans le plan XY, long de d sur Z, base à Y = 0, centré
  const x = w / 2, z = d / 2, A = [-x, 0, z], B = [x, 0, z], C = [0, h, z], D = [-x, 0, -z], E = [x, 0, -z], F = [0, h, -z];
  return tris([[A, B, C], [E, D, F], [B, E, F], [B, F, C], [D, A, C], [D, C, F], [A, D, E], [A, E, B]]);
}
export function wedge(w, h, d) { // appentis : rampe qui monte de Z = +d/2 (0) à Z = -d/2 (h), base à Y = 0, centrée
  const x = w / 2, z = d / 2, A = [-x, 0, z], B = [x, 0, z], C = [x, 0, -z], D = [-x, 0, -z], E = [x, h, -z], F = [-x, h, -z];
  return tris([[A, B, E], [A, E, F], [B, C, E], [D, A, F], [C, D, F], [C, F, E], [A, D, C], [A, C, B]]);
}
export function slab(pts, h) { // dalle : polygone convexe [x, z] (sens trigonométrique vu de dessus), de Y = 0 à h
  const T = [], n = pts.length, up = (p) => [p[0], h, p[1]], dn = (p) => [p[0], 0, p[1]];
  for (let i = 1; i < n - 1; i++) { T.push([up(pts[0]), up(pts[i + 1]), up(pts[i])], [dn(pts[0]), dn(pts[i]), dn(pts[i + 1])]); }
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; T.push([dn(a), up(a), up(b)], [dn(a), up(b), dn(b)]); }
  return tris(T);
}
export function limb(pts, r0, r1, s = 6) { // membre courbe (branche, racine, corde) : points [x, y, z], rayon du départ à l'arrivée
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(2, pts.length * 2), g = new THREE.TubeGeometry(c, n, 1, s, false), P = g.attributes.position;
  for (let i = 0; i <= n; i++) { const q = c.getPointAt(i / n), r = r0 + (r1 - r0) * (i / n); for (let j = 0; j <= s; j++) { const k = i * (s + 1) + j; P.setXYZ(k, q.x + (P.getX(k) - q.x) * r, q.y + (P.getY(k) - q.y) * r, q.z + (P.getZ(k) - q.z) * r); } }
  g.computeVertexNormals(); return g;
}
const hashKey = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 2147483646) + 1; };
const sstep = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const LEAF = { name: 'leaves_mat', alphaMode: 'MASK', alphaCutoff: 0.5, doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 } };

// Atlas du décor (www/textures/decor/atlas_decor.webp) : 16 matières, 4 x 4. _SURF par sommet = [case + 1, u, v, usure], u et v en
// mètres (32768 + m x 512). La case vient de o.surf ; sinon du nom de la matière ; sinon, dans un bâtiment (une matière pour tous les
// murs, une pour tout le toit), de la forme et de la teinte de la pièce. 16 = vitre, 17 = braise, -1 = rien (0, 0, 0, 0).
// Le jeu ignore un sommet dont u vaut 0 : attribut absent (0, 0, 0, 1). Vitre et braise portent donc 32768 aussi.
export const CELL = { planks: 0, beam: 1, tile: 2, slate: 3, shingle: 4, thatch: 5, plaster: 6, rubble: 7, ashlar: 8, dressed: 9, rock: 10, iron: 11, bark: 12, paving: 13, cloth: 14, moss: 15, glass: 16, ember: 17, none: -1 };
const BUILD = { wall_stone: 8, wall_plaster: 6, wall_wood: 0, roof_tile: 2, roof_slate: 3, roof_shingle: 4, roof_thatch: 5, roof_plank: 0, tower_wall: 7, tower_roof: 4 };
const NAMES = [[/^(coals|embers|flame)/, 17], [/^glass_glow$/, 16], [/^(leaves_|water|lily|wax|paper|linen_paper|leather|bone|cheese|bread|veg_|grain|glass|crystal|clay|mushroom|dark_|soil|ash_|charcoal|herb|straw_(goods|rope|flour)|rope|gold|brass|pewter|metal_(brass|vein)|wood_(cut|heart))/, -1],
  [/^(iron|steel|metal)/, 11], [/^(bark|wood_log)/, 12], [/^(cloth|drape|sack|wool|linen|blanket|burlap)/, 14], [/^straw/, 5], [/^slate_roof/, 3], [/^wood_roof/, 4], [/^earth_bank/, 15], [/^(stone_rock|coal|stone$)/, 10], [/^stone_(hearth|forge|soot)/, 7], [/^stone/, 9], [/^(gate_wood|wood_(hull|stall|vat|door|planks|board))/, 0], [/^(wood|beam|mantel)/, 1]];
const PANES = /^(14110d|111418|8a5a1e|9a6420|3a4430|2f4a7a|7a3040|3a6a4a|7a5a26|2f4a6a|5a3a6a|3a5a44|3a5a7a|6a3a4a|2f5e58|6a4a2a|6a3a18|5a3216|7a3c16|3c4a5a)$/, HOTS = /^(ff7a22|ffb648|b5621c|b8561c|a8641c|e08a34)$/;
function cellOf(mat, col, ny, wide, hi) { // ny : pente de la plus grande face non horizontale ; wide : 2e dimension de la pièce (m) ; hi : son plus haut point
  const d = BUILD[mat]; if (d === undefined) { const n = (NAMES.find((r) => r[0].test(mat)) || [0, -1])[1]; return n === 0 && wide < 0.45 ? 1 : n; }
  const h = col.getHexString(), [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), top = Math.max(r, g, b, 1), warm = (r - b) / top, wood = d === 0, stone = d === 8 || d === 3;
  if (PANES.test(h)) return 16; if (HOTS.test(h)) return 17; if (/^(roof|tower_r)/.test(mat) && ny > 0.2 && ny < 0.985) return d; // vitre, feu, pan de toit
  if (top < 30) return -1; if (h === '38421f') return 15; if (b >= r && d === 3 && wide > 0.3) return 3; if (b >= r && (top - Math.min(r, g, b) < top * 0.25 || wide > 1.3)) return 11; // suie ; C.moss ; ardoise ; fer, ou dôme de cuivre
  if (g > r) return wide > 1.3 ? d : wide > 0.45 ? 0 : 1; // enduit vert ; porte ou volet peint : du bois
  if (warm < 0.235 && (!wood || hi < 1.1)) return stone ? 8 : 7; if (warm < 0.37 && !wood) return stone ? 9 : 6; // pierre (soubassement, souche) ; enduit, ou pierre pâle
  return wide > 0.45 ? 0 : 1; // bois : large = planches, étroit = poutre
}
// UV d'une pièce, en mètres. Pans, murs : v monte le long de la face. Bois, fer, écorce, pierre dressée d'une pièce longue : v suit son fil (axe principal). Pièce ronde : u = angle x rayon.
function surfUV(P, q, round, cell, id, sx) {
  const n = P.length / 3, V = (a, i) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]), F = (v) => (cell >= 2 && cell <= 5 ? v : v.applyQuaternion(q)), X = [], seen = new Map(), c = new THREE.Vector3(), out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const v = F(V(P, i)); v.x *= sx; X.push(v); seen.set(v.toArray().map((t) => Math.round(t * 1e4)).join(), v); }
  const U = [...seen.values()]; for (const v of U) c.addScaledVector(v, 1 / U.length);
  let L = new THREE.Vector3(0, 1, 0), wide = 0; const w = (a) => Math.max(...U.map((v) => v.dot(a))) - Math.min(...U.map((v) => v.dot(a)));
  if (cell < 2 || cell >= 9 && cell <= 12) { let a = new THREE.Vector3(1, 0.9, 0.8); for (let k = 0; k < 40; k++) { const s = new THREE.Vector3(); for (const v of U) s.addScaledVector(v.clone().sub(c), v.clone().sub(c).dot(a)); if (s.lengthSq() < 1e-16) break; a = s.normalize(); }
    const p = new THREE.Vector3(1, 0, 0).cross(a); if (p.lengthSq() < 0.1) p.set(0, 0, 1).cross(a); p.normalize(); wide = Math.max(w(p), w(p.clone().cross(a))); if (w(a) > wide * 1.7 && wide < 0.6) L = a; }
  const o = cell === 1 || cell >= 9 && cell <= 12 || cell >= 14 ? [(id * 0.377) % 2, (id * 0.619) % 2] : [0, 0], e1 = new THREE.Vector3(L.y, L.z, L.x).cross(L).normalize(), e2 = L.clone().cross(e1); let R = 0; for (const v of U) R += Math.hypot(v.clone().sub(c).dot(e1), v.clone().sub(c).dot(e2)) / U.length;
  for (let i = 0; i < n; i += 3) {
    const f = X[i + 1].clone().sub(X[i]).cross(X[i + 2].clone().sub(X[i])).normalize(), up = Math.abs(f.dot(L)) < 0.99 ? L : Math.abs(f.y) > 0.7 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0), t = up.clone().cross(f).normalize(), b = f.clone().cross(t);
    const m = X[i].clone().add(X[i + 1]).add(X[i + 2]).divideScalar(3).sub(c), a0 = Math.atan2(m.dot(e2), m.dot(e1)), body = round && (cell < 2 || cell > 5) && Math.abs(f.dot(L)) < 0.8;
    for (let j = i; j < i + 3; j++) { const d = X[j].clone().sub(c), a = Math.atan2(d.dot(e2), d.dot(e1)) - a0; out[j * 2] = o[0] + (body ? (a0 + a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI) * R : X[j].dot(t)); out[j * 2 + 1] = o[1] + X[j].dot(b); }
  }
  return out;
}

export class Model {
  constructor(key, spec = {}) { this.key = key; this.spec = spec; this.seed = hashKey(key); this.nodes = new Map([[key, { at: [0, 0, 0], parts: [] }]]); this.socks = []; this.mats = new Map(); this.cur = key; }
  rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; } // aléa fixe par clé : modèle reproductible
  r(a, b) { return a + (b - a) * this.rnd(); }
  // Nœud à part (pivot, toit, feuillage) : son origine `at` est le point autour duquel le jeu le fait tourner.
  node(name, at = [0, 0, 0]) { if (!this.nodes.has(name)) this.nodes.set(name, { at, parts: [] }); return this; }
  in(name, fn, at) { this.node(name, at); const c = this.cur; this.cur = name; fn(); this.cur = c; return this; }
  mat(name, o) { this.mats.set(name, { ...(this.mats.get(name) || {}), ...o }); return this; } // { double, rough, metal, emissive: [r, g, b] }
  // Une pièce. o : at [x, y, z], sc [x, y, z], rot [x, y, z] (rad, X puis Y puis Z), jit (variation de teinte par face), smooth (normales
  // lissées), ao (assombri près du sol, 0 = aucun), shade(x, y, z) -> facteur, uv(x, y, z) -> [u, v], node.
  put(g, mat, col, o = {}) {
    const { at = [0, 0, 0], sc = [1, 1, 1], rot = [0, 0, 0], jit = 0.06, smooth = false, ao = 0.28, shade = null, uv = null, node = this.cur, surf = null, wear = 0 } = o, round = /^(Cyl|Cone|Lathe|Sph)/.test(g.type) && (g.parameters.radialSegments || g.parameters.segments || g.parameters.widthSegments) > 4;
    g = g.index ? g.toNonIndexed() : g.clone();
    const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'ZYX')), new THREE.Vector3(...sc));
    g.applyMatrix4(M); const P = g.attributes.position, n = P.count;
    if (M.determinant() < 0) for (const a of Object.values(g.attributes)) for (let v = 0; v < n; v += 3) for (let j = 0; j < a.itemSize; j++) { const t = a.array[(v + 1) * a.itemSize + j]; a.array[(v + 1) * a.itemSize + j] = a.array[(v + 2) * a.itemSize + j]; a.array[(v + 2) * a.itemSize + j] = t; }
    if (!smooth || !g.attributes.normal) g.computeVertexNormals();
    const c = new THREE.Color(col), C = new Float32Array(n * 3), U = uv || g.userData.uv ? new Float32Array(n * 2) : null, N = g.attributes.normal, gu = g.attributes.uv;
    for (let v = 0; v < n; v += 3) {
      const k = 1 + (this.rnd() - 0.5) * jit * 2;
      for (let j = v; j < v + 3; j++) {
        const x = P.getX(j), y = P.getY(j), z = P.getZ(j), a = (1 - ao * (1 - sstep(y / 0.7))) * (shade ? shade(x, y, z) : 1) * k;
        C[j * 3] = Math.min(1, c.r * a); C[j * 3 + 1] = Math.min(1, c.g * a); C[j * 3 + 2] = Math.min(1, c.b * a);
        if (U) { const q = uv ? uv(x, y, z) : [gu.getX(j), gu.getY(j)]; U[j * 2] = q[0]; U[j * 2 + 1] = q[1]; }
      }
    }
    if (!this.nodes.has(node)) this.node(node);
    this.nodes.get(node).parts.push({ mat, P: P.array, N: N.array, C, U, S: this.surf(P.array, mat, c, surf, wear, new THREE.Quaternion().setFromRotationMatrix(M).invert(), round) }); return this;
  }
  surf(P, mat, col, surf, wear, q, round) { // [case + 1, u, v, usure] par sommet
    let A = 0, ny = 0; const e = new THREE.Vector3(), f = new THREE.Vector3(), b = new THREE.Box3().setFromArray(P).getSize(new THREE.Vector3()).toArray().sort((x, y) => y - x);
    for (let i = 0; i < P.length; i += 9) { e.set(P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]).cross(f.set(P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2])); const a = e.length(), y = Math.abs(e.y) / a; if (a > A && y < 0.985) { A = a; ny = y; } } // plus grande face, dessus et dessous à plat exclus
    const cell = surf ?? this.mats.get(mat)?.surf ?? cellOf(mat, col, ny, b[1], Math.max(...P.filter((_, i) => i % 3 === 1))), S = new Uint16Array((P.length / 3) * 4); this.pieces = (this.pieces || 0) + 1; if (cell < 0) return S;
    const uv = cell > 15 ? null : surfUV(P, q, round, cell, this.pieces, this.spec.sx || (/^castle_wall/.test(this.key) ? 2.05 : 1));
    for (let i = 0; i < P.length / 3; i++) S.set([cell + 1, 32768 + (uv ? Math.round(uv[i * 2] * 512) : 0), 32768 + (uv ? Math.round(uv[i * 2 + 1] * 512) : 0), Math.round(wear * 65535)], i * 4);
    return S;
  }
  // Carte de feuillage de l'atlas veg_leaf_atlas (4 x 4 cases : 0 feuillu vert, 1 roux, 2 vert clair, 3 houx, 4 vert sombre, 5 aiguilles,
  // 6 orangé ; 8 lianes, 9 fougère, 10 herbe verte, 11 herbe sèche : hautes de 2 cases). at = centre, size [l, h], rot, centre du houppier c.
  leaf(cell, at, size, rot = [0, 0, 0], col = 0xffffff, c = null, node = 'leaves') {
    const tall = cell >= 8, cx = cell % 4, cy = tall ? 2 : cell >> 2, u0 = cx / 4, u1 = u0 + 0.25, v0 = cy / 4, v1 = v0 + (tall ? 0.5 : 0.25), w = size[0] / 2, h = size[1] / 2;
    const g = quad([-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([u0, v1, u1, v1, u1, v0, u0, v1, u1, v0, u0, v0]), 2)); g.userData.uv = true;
    this.mats.set('leaves_mat', { leaf: true }); this.put(g, 'leaves_mat', col, { at, rot, node, ao: 0, jit: 0.1 });
    if (c) { const p = this.nodes.get(node).parts.at(-1); for (let v = 0; v < 6; v++) { const d = new THREE.Vector3(p.P[v * 3] - c[0], p.P[v * 3 + 1] - c[1] + 0.6, p.P[v * 3 + 2] - c[2]).normalize(); p.N.set([d.x, d.y, d.z], v * 3); } } // normales en boule : houppier éclairé comme un volume
    return this;
  }
  sock(name, at, yaw = 0) { this.socks.push({ name: 'sock_' + name, at, yaw }); return this; } // point d'abord : lacet en degrés, 0 = regarde vers +Z
  measure() { // boîte entière, boîte de la tranche qui bloque un corps (0,12 à 1,8 m), triangles
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], s = [1e9, 1e9, -1e9, -1e9]; let t = 0; const LO = 0.12, HI = 1.8;
    for (const [, nd] of this.nodes) for (const p of nd.parts) {
      const soft = !!this.mats.get(p.mat)?.leaf; // les cartes de feuilles comptent dans la taille, pas dans ce qui bloque
      for (let i = 0; i < p.P.length; i += 9) {
        t++; const T = [0, 3, 6].map((k) => [p.P[i + k], p.P[i + k + 1], p.P[i + k + 2]]);
        for (const q of T) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], q[j]); b[j + 3] = Math.max(b[j + 3], q[j]); }
        if (soft || Math.max(T[0][1], T[1][1], T[2][1]) < LO || Math.min(T[0][1], T[1][1], T[2][1]) > HI) continue;
        for (let e = 0; e < 3; e++) { const A = T[e], B = T[(e + 1) % 3]; for (const y of [LO, HI]) if ((A[1] - y) * (B[1] - y) < 0) { const f = (y - A[1]) / (B[1] - A[1]); T.push([A[0] + (B[0] - A[0]) * f, y, A[2] + (B[2] - A[2]) * f]); } }
        for (const q of T) if (q[1] >= LO - 1e-6 && q[1] <= HI + 1e-6) { s[0] = Math.min(s[0], q[0]); s[1] = Math.min(s[1], q[2]); s[2] = Math.max(s[2], q[0]); s[3] = Math.max(s[3], q[2]); }
      }
    }
    return { box: b, size: [b[3] - b[0], b[4] - b[1], b[5] - b[2]], slice: s[0] > s[2] ? null : s, tris: t };
  }
  check() { // contrat du modèle : spec { fit [l, p] (emprise au plus, tranche 0,12-1,8 m), h [min, max], tris, nodes, socks, minY }
    const m = this.measure(), sp = this.spec, bad = [], r2 = (v) => Math.round(v * 100) / 100;
    if (Math.abs(m.box[1] - (sp.minY || 0)) > 0.02) bad.push(`pied à Y = ${r2(m.box[1])} (attendu ${sp.minY || 0})`);
    if (sp.fit && m.slice) { const s = m.slice; if (Math.max(-s[0], s[2]) > sp.fit[0] / 2 + 0.01 || Math.max(-s[1], s[3]) > sp.fit[1] / 2 + 0.01) bad.push(`emprise ${r2(s[0])}..${r2(s[2])} x ${r2(s[1])}..${r2(s[3])} hors de ${sp.fit.join(' x ')} m centré`); }
    if (sp.h && (m.size[1] < sp.h[0] || m.size[1] > sp.h[1])) bad.push(`hauteur ${r2(m.size[1])} hors de ${sp.h.join('..')} m`);
    if (m.tris > (sp.tris || 1500)) bad.push(`${m.tris} triangles (> ${sp.tris || 1500})`);
    for (const n of sp.nodes || []) if (!this.nodes.has(n) || !this.nodes.get(n).parts.length) bad.push(`nœud ${n} absent ou vide`);
    for (const n of sp.socks || []) if (!this.socks.some((q) => q.name === 'sock_' + n)) bad.push(`point d'abord sock_${n} absent`);
    const roof = this.nodes.get('roof_detachable'); if (roof && new Set(roof.parts.map((p) => p.mat)).size > 1) bad.push('roof_detachable : une seule matière');
    return { ...m, bad };
  }
  write(dir = path.join(ROOT, 'www/models')) {
    const chunks = [], acc = [], views = [], meshes = [], nodes = [], materials = [], mi = new Map(); let off = 0, leaf = false;
    const matOf = (name) => { if (mi.has(name)) return mi.get(name); const o = this.mats.get(name) || {}; mi.set(name, materials.length);
      materials.push(o.leaf ? ((leaf = true), LEAF) : { name, doubleSided: !!o.double, pbrMetallicRoughness: { roughnessFactor: o.rough ?? 0.9, metallicFactor: o.metal ?? 0 }, ...(o.emissive ? { emissiveFactor: o.emissive } : {}) }); return mi.get(name); };
    const push = (buf, view) => { const p = Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4)]); views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...view }); chunks.push(p); off += p.length; return views.length - 1; };
    for (const [name, nd] of this.nodes) {
      const by = new Map(); for (const p of nd.parts) { const k = p.mat + (p.U ? '|uv' : ''); (by.get(k) || by.set(k, []).get(k)).push(p); }
      const prims = [];
      for (const [, parts] of by) {
        const uv = !!parts[0].U, st = uv ? 48 : 40, V = [], I = [], mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const p of parts) { // soudure dans la pièce seulement : deux pièces qui se touchent restent deux composantes (roues de charrette)
          const seen = new Map();
          for (let v = 0; v < p.P.length / 3; v++) {
            const q = [p.P[v * 3] - nd.at[0], p.P[v * 3 + 1] - nd.at[1], p.P[v * 3 + 2] - nd.at[2], p.N[v * 3], p.N[v * 3 + 1], p.N[v * 3 + 2], p.C[v * 3], p.C[v * 3 + 1], p.C[v * 3 + 2], uv ? p.U[v * 2] : 0, uv ? p.U[v * 2 + 1] : 0];
            const k = q.map((x, j) => Math.round(x * (j < 3 ? 1e4 : j < 6 ? 100 : j < 9 ? 255 : 2048))).join(','); if (!seen.has(k)) seen.set(k, [q, new Map()]); const [q0, ids] = seen.get(k), sf = p.S.subarray(v * 4, v * 4 + 4), ks = sf.join(); let id = ids.get(ks); // même sommet, autre _SURF : dédoublé, aux valeurs déjà soudées
            if (id === undefined) { id = V.length; ids.set(ks, id); V.push([...q0, ...sf]); for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], q0[j]); mx[j] = Math.max(mx[j], q0[j]); } }
            I.push(id);
          }
        }
        if (V.length > 65535) throw new Error(`${this.key} : trop de sommets (${V.length}) dans ${name}/${parts[0].mat}`);
        const vb = Buffer.alloc(V.length * st);
        V.forEach((q, v) => { const o = v * st; for (let j = 0; j < 6; j++) vb.writeFloatLE(q[j], o + j * 4); if (uv) { vb.writeFloatLE(q[9], o + 24); vb.writeFloatLE(q[10], o + 28); } for (let j = 0; j < 3; j++) vb.writeUInt16LE(Math.round(q[6 + j] * 65535), o + st - 16 + j * 2); vb.writeUInt16LE(65535, o + st - 10); for (let j = 0; j < 4; j++) vb.writeUInt16LE(q[11 + j], o + st - 8 + j * 2); });
        const bv = push(vb, { byteStride: st, target: 34962 }), ib = push(Buffer.from(Uint16Array.from(I).buffer), { target: 34963 }), a = acc.length;
        acc.push({ type: 'VEC3', componentType: 5126, count: V.length, min: mn, max: mx, bufferView: bv, byteOffset: 0 }, { type: 'VEC3', componentType: 5126, count: V.length, bufferView: bv, byteOffset: 12 });
        if (uv) acc.push({ type: 'VEC2', componentType: 5126, count: V.length, bufferView: bv, byteOffset: 24 });
        acc.push({ type: 'VEC4', componentType: 5123, count: V.length, normalized: true, bufferView: bv, byteOffset: st - 16 }, { type: 'VEC4', componentType: 5123, count: V.length, bufferView: bv, byteOffset: st - 8 }, { type: 'SCALAR', componentType: 5123, count: I.length, bufferView: ib, byteOffset: 0 });
        prims.push({ attributes: { POSITION: a, NORMAL: a + 1, ...(uv ? { TEXCOORD_0: a + 2 } : {}), COLOR_0: a + (uv ? 3 : 2), _SURF: a + (uv ? 4 : 3) }, indices: a + (uv ? 5 : 4), mode: 4, material: matOf(parts[0].mat) });
      }
      const n = { name, ...(nd.at.some((v) => v) ? { translation: nd.at } : {}) }; if (prims.length) { n.mesh = meshes.length; meshes.push({ name, primitives: prims }); } nodes.push(n);
    }
    for (const s of this.socks) { const h = (s.yaw * Math.PI) / 360; nodes.push({ name: s.name, translation: s.at, ...(s.yaw ? { rotation: [0, Math.sin(h), 0, Math.cos(h)] } : {}) }); }
    const pad = (b, c = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]), bin = Buffer.concat(chunks);
    const json = { asset: { generator: 'enchantia scripts/make_decor.mjs', version: '2.0' }, scene: 0, scenes: [{ name: 'Scene', nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors: acc, bufferViews: views, buffers: [{ byteLength: bin.length }],
      ...(leaf ? { textures: [{ name: 'veg_leaf_atlas', sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } }], images: [{ name: 'veg_leaf_atlas', uri: '../textures/veg_leaf_atlas.webp', mimeType: 'image/webp' }],
        samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], extensionsUsed: ['EXT_texture_webp'], extensionsRequired: ['EXT_texture_webp'] } : {}) };
    const jb = pad(Buffer.from(JSON.stringify(json)), 0x20), head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
    head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + jb.length + bin.length, 8);
    jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    fs.mkdirSync(dir, { recursive: true }); const out = path.join(dir, this.key + '.glb'); fs.writeFileSync(out, Buffer.concat([head, jh, jb, bh, bin]));
    return { out, kb: fs.statSync(out).size / 1024 };
  }
}
