// www/src/gfx_mine_kit.js — Le mobilier du fond (Three), pour gfx_mine.js : cadres de bois et chapeaux, rails et traverses, filons dans la paroi, berlines,
// caisses, tonneaux, éboulis, vieux os, trou et échelle de la descenderie, lanternes pendues aux cadres, jour à la bouche. Tout ce qui se répète
// est instancié : une galerie entière tient en une dizaine d'appels de dessin.
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { loadAsset } from './asset_manifest.js';
import { groundSmooth } from './loco.js';
import { oreAt, ugOf } from './mine_map.js';
import { decode } from './mine_props.js';
import { planCell, planAt } from './mine_plan.js';
import { depthOf, underX, surfX } from './under.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), box = new THREE.BoxGeometry(1, 1, 1), nug = new THREE.DodecahedronGeometry(1, 0), MAT = {};
// Une pépite dans la paroi : seulement les faces tournées vers la galerie (+z), pour s'effacer avec la paroi vue de dos.
const bump = (() => { const p = nug.attributes.position.array, o = []; for (let i = 0; i < p.length; i += 9) { const a = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], b = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (n[2] / Math.hypot(...n) > 0.3) o.push(...p.slice(i, i + 9)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); g.computeVertexNormals(); return g; })();
const std = (k, o) => MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial(o)), rnd = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296;
const wood = () => std('wood', { color: 0x4a3420, roughness: 0.95, emissive: 0x1c120a, emissiveIntensity: 0.6 }), iron = () => std('iron', { color: 0x5a5550, roughness: 0.5, metalness: 0.55, emissive: 0x12100e, emissiveIntensity: 0.7 });
// Matière d'une pépite prise dans la paroi : elle s'efface avec elle, quand la paroi tourne le dos à la caméra.
const onWall = (k, o) => { if (MAT[k]) return MAT[k]; const m = std(k, o); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 wallM = modelMatrix * instanceMatrix; if (dot((wallM * vec4(0.0, 0.0, 1.0, 0.0)).xyz, cameraPosition - wallM[3].xyz) < 0.0) transformed *= 0.0;'); }; return m; };
const VEIN = { iron: [0x8a4a2c, 0x2a120a], copper: [0x3f8a6a, 0x0e2a20], coal: [0x121216, 0x050507], silver: [0xc4ccd6, 0x2a2e34], gold: [0xd8a53a, 0x4a3208], starsteel: [0x7fa0ff, 0x24368a] };
const HB = 2.3; // hauteur sous chapeau (m)

function inst(G, geo, mat, L, shadow) { // L : [x, y, z, rx, ry, rz, sx, sy, sz]
  if (!L.length) return; const im = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((q, i) => im.setMatrixAt(i, M.compose(V.set(q[0], q[1], q[2]), Q.setFromEuler(E.set(q[3], q[4], q[5], 'YXZ')), S.set(q[6], q[7], q[8]))));
  im.frustumCulled = false; im.castShadow = !!shadow; im.receiveShadow = true; G.o.add(im);
}

let DAY = null;
function dayTex() { // le dehors vu du fond : ciel clair, lisière, terre du seuil, et des bords mangés par le contre-jour
  if (DAY) return DAY; const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'), G = g.createLinearGradient(0, 0, 0, 64); for (const [a, k] of [[0, '#dfeaf4'], [0.45, '#f4f6ee'], [0.62, '#b9c4a0'], [0.72, '#7d8a5e'], [1, '#8a7858']]) G.addColorStop(a, k); g.fillStyle = G; g.fillRect(0, 0, 96, 64);
  g.fillStyle = 'rgba(70,86,60,.55)'; for (let i = 0; i < 16; i++) { const h = 6 + rnd(i, 4, 8) * 12; g.beginPath(); g.moveTo(i * 6.4 - 5, 44); g.lineTo(i * 6.4, 44 - h); g.lineTo(i * 6.4 + 5, 44); g.fill(); }
  const I = g.getImageData(0, 0, 96, 64); for (let i = 0; i < 96 * 64; i++) { const u = Math.abs((i % 96) / 47.5 - 1), v = 1 - ((i / 96) | 0) / 63, a = Math.min(1, (1 - u) * 5) * Math.min(1, (1 - v * v * 0.98) * 3.2 * (1.25 - u * u * v)); I.data[i * 4 + 3] = Math.max(0, Math.min(255, a * 255)); } g.putImageData(I, 0, 0); // arrondi en haut, fondu aux bords
  DAY = new THREE.CanvasTexture(c); DAY.colorSpace = THREE.SRGBColorSpace; return DAY;
}

// Ajoute au groupe G (gfx_mine.js) le mobilier de l'étage G.k. pr : mine_props.propsOf ; cx, cz : origine du groupe (m).
export function mineKit(ctx, G, pr, cx, cz) {
  const { U, k } = G, h = ctx.hmap, y = (x, z) => groundSmooth(h, x, z), beams = [], irons = [], glow = [], P = (l, x, yy, z, rx, ry, rz, a, b, c) => l.push([x - cx, yy, z - cz, rx, ry, rz, a, b, c]);
  const fire = (x, yy, z, size) => { if (!ctx.fireFx) return; const a = new THREE.Object3D(), q = { a, an: [0, 0, 0, size] }; a.position.set(x, yy, z); ctx.fireFx.sp.push(q); G.fires.add(q); };
  for (const [fx, fy, dx, dy, w, lamp] of pr.frames) {
    if (depthOf(fx) !== k) continue; const X = fx * 2, Z = fy * 2, sx = -dy, sz = dx, half = Math.max(w - 0.36, 0.6), g = y(X, Z), yaw = Math.atan2(sz, -sx) - Math.PI / 2, j = rnd(Math.round(X), Math.round(Z), 11); // sx, sz : en travers
    if (lamp !== 2) {
      for (const e of [-1, 1]) { const px = X + sx * half * e, pz = Z + sz * half * e, gy = y(px, pz) - 0.1; P(beams, px, gy + (HB + 0.1) / 2, pz, (j - 0.5) * 0.05, yaw, e * 0.05, 0.2, HB + 0.1, 0.22); }
      P(beams, X, g + HB + 0.08, Z, 0, yaw, U.wild ? (j - 0.5) * 0.14 : (j - 0.5) * 0.03, 0.24, 0.22, half * 2 + 0.5);
    }
    if (!lamp) continue; const lx = lamp === 2 ? X : X + sx * (half - 0.32), lz = lamp === 2 ? Z : Z + sz * (half - 0.32), ly = g + (lamp === 2 ? 2.45 : 1.72);
    P(irons, lx, ly + 0.3, lz, 0, 0, 0, 0.02, 0.45, 0.02); P(irons, lx, ly + 0.12, lz, 0, 0.4, 0, 0.17, 0.05, 0.17); P(irons, lx, ly - 0.13, lz, 0, 0.4, 0, 0.17, 0.04, 0.17); P(glow, lx, ly, lz, 0, 0.4, 0, 0.12, 0.2, 0.12); fire(lx, ly - 0.06, lz, 0.13);
  }
  if (k === 1) for (const [rx, ry, dx, dy, n] of pr.rails) for (let i = 0; i < n; i++) { // rails et traverses, posés sur le relief
    const ax = (rx + dx * i) * 2, az = (ry + dy * i) * 2, bx = ax + dx * 2, bz = az + dy * 2, ga = y(ax - dx, az - dy), gb = y(bx - dx, bz - dy), yaw = Math.atan2(dx, dy), pitch = -Math.atan2(gb - ga, 2), mx = ax, mz = az, my = (ga + gb) / 2;
    for (const e of [-0.42, 0.42]) P(irons, mx - dy * e, my + 0.11, mz + dx * e, pitch, yaw, 0, 0.055, 0.07, 2.03);
    for (const e of [-0.6, 0, 0.6]) P(beams, mx + dx * e, y(mx + dx * e, mz + dy * e) + 0.035, mz + dy * e, 0, yaw + (rnd(i, e * 10, 4) - 0.5) * 0.12, 0, 1.25, 0.09, 0.2);
  }
  if (k === 1) { const T = 1.9, c = planCell(U.m, 0, 0.5), ix = U.m.in[0], iy = U.m.in[1], X = underX(c[0], 1) * 2 - ix * 1.02, Z = c[1] * 2 - iy * 1.02, d = new THREE.Mesh(new THREE.PlaneGeometry(T * 2, 2.6), (G.day = new THREE.MeshBasicMaterial({ color: 0xcfdcf0, map: dayTex(), transparent: true, depthWrite: false, fog: false }))); d.geometry.translate(0, 1.25, 0); d.userData.own = true; d.position.set(X - cx, y(X, Z) - 0.05, Z - cz); d.rotation.y = Math.atan2(ix, iy); G.o.add(d); }
  veins(G, U, k, y, cx, cz); shaft(G, U, k, y, cx, cz, P, beams); props(ctx, G, pr, k, y, cx, cz, P, beams, irons);
  inst(G, box, wood(), beams, true); inst(G, box, iron(), irons); inst(G, box, std('glow', { color: 0xffc06a, emissive: 0xffa040, emissiveIntensity: 2.4 }), glow);
}

function veins(G, U, k, y, cx, cz) { // le minerai affleure là où une case de filon borde une galerie
  const by = new Map();
  for (const key of U.at.keys()) {
    const [x, z] = decode(key); if (depthOf(x) !== k) continue;
    for (const [dx, dy] of ugOf.dirs) {
      const ox = x + dx, oz = z + dy; if (U.at.has(ugOf.K(ox, oz)) || !ugOf.vein(ox, oz) || planAt(U.m, surfX(ox), oz)[0] < 0) continue; // au jour, pas de filon
      const o = oreAt(U, ox, oz), L = by.get(o) || by.set(o, []).get(o), X = x * 2 + dx * 0.98, Z = z * 2 + dy * 0.98, g = y(X, Z);
      for (let i = 0; i < 7; i++) { const u = rnd(ox * 9 + i, oz, 21) * 1.7 - 0.85, v = 0.25 + rnd(ox, oz * 9 + i, 22) * 1.75, r = 0.09 + rnd(ox + i, oz - i, 23) * 0.15; L.push([X - dy * u + dx * v * 0.05 - cx, g + v, Z + dx * u + dy * v * 0.05 - cz, 0, Math.atan2(-dx, -dy), i, r * 1.25, r, r * 0.8]); }
    }
  }
  for (const [o, L] of by) { const c = VEIN[o] || VEIN.iron; inst(G, bump, onWall('w' + o, { color: c[0], emissive: c[1], emissiveIntensity: 1.1, roughness: o === 'coal' ? 0.35 : 0.42, metalness: /gold|silver|starsteel|copper/.test(o) ? 0.6 : 0.15, flatShading: true }), L); }
}

function shaft(G, U, k, y, cx, cz, P, beams) { // la descenderie : en haut un trou cerclé de bois et le bout de l'échelle ; en bas, l'échelle qui monte dans le noir
  const c = planCell(U.m, U.plan.shaft[0], U.plan.shaft[1]), x = underX(c[0], k), X = x * 2, Z = c[1] * 2, g = y(X, Z); if (!U.at.has(ugOf.K(x, c[1]))) return;
  if (k === 1) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.72, 12).rotateX(-Math.PI / 2), std('hole', { color: 0x000000, roughness: 1 })); m.userData.own = true; m.position.set(X - cx, g + 0.05, Z - cz); G.o.add(m);
    for (const [a, b, w, d] of [[0, 0.8, 1.8, 0.2], [0, -0.8, 1.8, 0.2], [0.8, 0, 0.2, 1.8], [-0.8, 0, 0.2, 1.8]]) P(beams, X + a, g + 0.1, Z + b, 0, 0, 0, w, 0.2, d);
  }
  const top = k === 1 ? 1.05 : 3.1, w = Math.atan2(U.m.in[0], U.m.in[1]), sx = Math.cos(w), sz = -Math.sin(w), lx = X + U.m.in[0] * 0.55, lz = Z + U.m.in[1] * 0.55; for (const e of [-0.27, 0.27]) P(beams, lx + sx * e, g + top / 2, lz + sz * e, 0, w, 0, 0.08, top, 0.08); for (let i = 0.25; i < top; i += 0.33) P(beams, lx, g + i, lz, 0, w, 0, 0.56, 0.05, 0.06);
}

const ASSET = { prop_crate: 1, prop_barrel: 1, int_sacks: 1, rubble_pile: 1.15, bones: 1 };
function props(ctx, G, pr, k, y, cx, cz, P, beams, irons) {
  for (const t of pr.things) {
    if (t.k !== k) continue; const X = t.x * 2, Z = t.y * 2, g = y(X, Z), c = Math.cos(t.rot), s = Math.sin(t.rot);
    if (t.kind === 'wagon') { // berline : caisse de planches sur quatre roues, chargée de minerai
      const at = (u, v) => [X + c * u + s * v, Z - s * u + c * v]; for (const [u, v, w, d, rz, hh] of [[-0.46, 0, 0.07, 1.36, 0, 0.62], [0.46, 0, 0.07, 1.36, 0, 0.62], [0, -0.68, 0.96, 0.07, 0, 0.62], [0, 0.68, 0.96, 0.07, 0, 0.62]]) { const q = at(u, v); P(beams, q[0], g + 0.72, q[1], 0, t.rot, rz, w, hh, d); }
      P(beams, X, g + 0.42, Z, 0, t.rot, 0, 0.98, 0.07, 1.4); for (const [u, v] of [[-0.42, -0.45], [0.42, -0.45], [-0.42, 0.45], [0.42, 0.45]]) { const q = at(u, v); P(irons, q[0], g + 0.2, q[1], 0.6, t.rot, 0, 0.07, 0.34, 0.34); P(irons, q[0], g + 0.2, q[1], 0.6 + Math.PI / 4, t.rot, 0, 0.07, 0.34, 0.34); }
      const L = []; for (let i = 0; i < 9; i++) { const q = at(rnd(i, t.x, 5) * 0.7 - 0.35, rnd(i, t.y, 6) * 1.1 - 0.55); L.push([q[0] - cx, g + 0.95, q[1] - cz, i, i, 0, 0.2, 0.17, 0.2]); } const o = VEIN[G.U.ore] || VEIN.iron; inst(G, nug, std('v' + G.U.ore, { color: o[0], emissive: o[1], roughness: 0.5, flatShading: true }), L); continue;
    }
    loadAsset(t.kind === 'bones' ? 'corpse_stage3' : t.kind).then((o) => { if (!o || G.dead) return; o.position.set(X - cx, g, Z - cz); o.rotation.y = t.rot; const q = ASSET[t.kind] || 1; o.scale.multiplyScalar(q); G.o.add(o); });
  }
}
