// www/src/gfx_hall.js — L'ambiance d'une grande salle ouverte (Three), pour gfx_interior.js : meubles et décors répétés réunis (une InstancedMesh
// par sous-maillage : trente bancs coûtent un banc), soubassement et corniche, tapis de l'allée, vitraux qui s'allument avec le jour et leurs
// rais de lumière colorés, du seul côté où se trouve le soleil. Aucune lumière ajoutée : l'âtre et les torches passent par gfx_fire.js.
import * as THREE from '../vendor/three.module.min.js';
import { loadAsset } from './asset_manifest.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { roomSpots } from './interiors.js';
import { hallDecor, hallKind } from './hall_deco.js';

const GLASS = new THREE.MeshBasicMaterial({ vertexColors: true }), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), SC = new THREE.Vector3();
const TINT = { holy: [[0.35, 0.5, 1], [1, 0.4, 0.42], [0.45, 0.9, 0.55], [1, 0.75, 0.3], [0.7, 0.45, 1]], king: [[1, 0.86, 0.6]], wood: [[1, 0.8, 0.5]], arms: [[0.8, 0.86, 1]], lord: [[1, 0.84, 0.58]] };
const RAY = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: new THREE.Vector4() }, uT: { value: 0 } },
  vertexShader: 'attribute vec3 aC; attribute vec2 aK; uniform vec4 uK; varying vec3 vC; varying vec3 vP; void main() { int i = int(aK.x + .5); float k = i == 0 ? uK.x : i == 1 ? uK.y : i == 2 ? uK.z : uK.w; vC = aC * aK.y * k; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform float uT; varying vec3 vC; varying vec3 vP; void main() { float d = .82 + .18 * sin(vP.x * 5. + vP.y * 3.1 + uT * .35) * sin(vP.z * 4.3 - uT * .27); gl_FragColor = vec4(vC * d, 1.); }' });

// Réunit les objets posés au même modèle ; ce qui pend à un mur se réunit par mur (il disparaît avec lui). Rend ceux qui restent seuls.
export function batchHall(A, L, y0, done) {
  const G = new Map(), one = [];
  for (const d of L) { const k = d.k + (d.wall ? '|' + d.rot.toFixed(2) : ''); (G.get(k) || G.set(k, []).get(k)).push(d); }
  for (const g of G.values()) {
    if (g.length < 2 || /hearth|torch/.test(g[0].k)) { one.push(...g); continue; }
    loadAsset(g[0].k).then((o) => {
      if (!o || A.dead) return; const d0 = g[0], root = new THREE.Group(); o.updateMatrixWorld(true);
      root.position.set(d0.x * 2, y0, d0.y * 2); root.rotation.y = d0.rot; root.updateMatrixWorld(true); M2.copy(root.matrixWorld).invert();
      o.traverse((m) => {
        if (!m.isMesh) return; const im = new THREE.InstancedMesh(m.geometry, m.material, g.length); im.castShadow = !d0.wall && d0.k !== 'int_chandelier'; im.receiveShadow = true;
        g.forEach((d, i) => im.setMatrixAt(i, M.compose(V.set(d.x * 2, y0 + 0.05 + (d.h || 0), d.y * 2), Q.setFromAxisAngle(UP, d.rot), SC.set(d.sc, d.sc * (d.sy || 1), d.sc)).premultiply(M2).multiply(m.matrixWorld)));
        root.add(im);
      });
      glaze(root); done(root, d0);
    });
  }
  return one;
}
export function glaze(o) { o.traverse((m) => { if (m.isMesh && m.material && m.material.name === 'glass_glow') { m.material = GLASS; m.castShadow = m.receiveShadow = false; } }); }

const quads = () => { const P = [], C = [], K = [], I = []; return { P, C, K, I, q(v, c, k, f) { const i = P.length / 3; v.forEach((p, j) => { P.push(...p); C.push(...c); K.push(k, f[j]); }); I.push(i, i + 1, i + 2, i, i + 2, i + 3); } }; };
// Ce que la coque (gfx_interior.shell) ajoute pour une grande salle : soubassement, corniche, tapis. Repère local de la pièce, normales vers le centre.
export function trimHall(r, X, Z0, R, stone) {
  const P = [], C = [], I = [], H = r.h, dc = (r.col | 0) * 2, col = stone ? [0.2, 0.19, 0.17] : [0.1, 0.066, 0.04], top = stone ? [0.26, 0.24, 0.2] : [0.13, 0.085, 0.05];
  const q = (a, b, c, d, k) => { const i = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let j = 0; j < 4; j++) C.push(...k); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const band = (x0, z0, x1, z1, y0, y1, e, k) => { const L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L * e, nz = (x1 - x0) / L * e; const a = [x0 + nx, y0, z0 + nz], b = [x1 + nx, y0, z1 + nz]; q(a, b, [b[0], y1, b[2]], [a[0], y1, a[2]], k); }; // pas de dessus : un mur escamoté ne laisse aucun trait en l'air
  const S = [[-X, Z0, X, Z0], [X, Z0, X, R], [-X, R, -X, Z0], [X, R, dc + 0.8, R], [dc - 0.8, R, -X, R]];
  for (const s of S) { band(...s, 0, stone ? 0.55 : 0.9, stone ? 0.09 : 0.04, col); band(...s, H - 0.34, H, 0.14, top); if (stone) band(...s, H * 0.42, H * 0.42 + 0.12, 0.06, top); }
  const n = hallDecor.runner(r);
  if (n) { const x = n[0] * 2, z0 = n[1] * 2, z1 = n[2] * 2, w = n[3] * 2, red = r.type === 'castle' ? [0.085, 0.006, 0.008] : [0.06, 0.008, 0.016], gold = [0.2, 0.11, 0.025], y = 0.062, s = (a, b, c) => q([x + a, y, z0], [x + b, y, z0], [x + b, y, z1], [x + a, y, z1], c); s(-w, -w + 0.07, red); s(-w + 0.07, -w + 0.15, gold); s(-w + 0.15, w - 0.15, red); s(w - 0.15, w - 0.07, gold); s(w - 0.07, w, red); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, trimHall.mat || (trimHall.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, emissive: 0x1a120a, emissiveIntensity: 0.25 }))); m.receiveShadow = true; return m;
}

// Rais de lumière : du vitrail au dallage, et sa tache de couleurs au sol ; un seul maillage pour toute la salle.
export function raysHall(r, deco, y0) {
  const kind = hallKind(r), T = TINT[kind], W = deco.filter((d) => /^int_window/.test(d.k)); if (!T || !W.length) return null;
  const B = quads(), hw = ((r.w || 3) - 1) >> 1, mid = roomSpots.local(r, 0, (3 - (r.dp || 3)) / 2);
  for (const d of W) {
    const nx = Math.sin(d.rot), nz = Math.cos(d.rot), side = Math.abs(nx) > 0.7 ? (nx > 0 ? 0 : 1) : nz > 0 ? 2 : 3, gl = d.k === 'int_window_glass', hh = (gl ? 2.5 : 1.1) * d.sc, ww = (gl ? 0.5 : 0.42) * d.sc, n = gl ? 3 : 2, x = d.x * 2, z = d.y * 2, tx = nz, tz = -nx;
    const room = 2 * Math.abs((mid.x - d.x) * nx + (mid.y - d.y) * nz) * 2, k = Math.min(1, (room - 0.8) / (d.h + hh)), at = (u, v, out) => { const Y = d.h + v * hh, D = out * k * (d.h + v * hh); return [x + tx * u * ww + nx * (0.08 + D), y0 + 0.07 + Y * (1 - out), z + tz * u * ww + nz * (0.08 + D)]; };
    for (let i = 0; i < n; i++) {
      const u0 = -1 + (2 * i) / n, u1 = u0 + 1.86 / n, um = (u0 + u1) / 2;
      for (let j = 0; j < (gl ? 5 : 2); j++) { const m = gl ? 5 : 2, v0 = j / m, v1 = v0 + 0.9 / m, c = T[(i * 2 + j * 3 + ((d.x * 7) & 3)) % T.length]; B.q([at(u0, v0, 1), at(u1, v0, 1), at(u1, v1, 1), at(u0, v1, 1)], c, side, [0.34, 0.34, 0.34, 0.34]); } // la tache au sol
      const c = T[(i + (gl ? 3 : 0)) % T.length].map((v) => v * 0.6 + 0.4); B.q([at(um, 0.04, 0), at(um, 0.96, 0), at(um, 0.96, 0.97), at(um, 0.04, 0.97)], c, side, [0.16, 0.16, 0.02, 0.02]); // le rai
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(B.C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(B.K, 2)); g.setIndex(B.I);
  const m = new THREE.Mesh(g, RAY); m.renderOrder = 4; m.userData.hw = hw; return m;
}
// Le jour qui passe : éclat des baies, rais du côté du soleil (rien la nuit ni sous l'orage).
export function stepHall(ctx, dt) {
  const U = GLOBAL_UNIFORMS, night = U.uNightFactor.value, S = U.uSunDir.value, c = U.uSunCol.value, sun = Math.min(1, (c.r + c.g + c.b) * 0.6) * (1 - night), K = RAY.uniforms.uK.value, h = Math.hypot(S.x, S.z) || 1, f = (x, z) => sun * (0.16 + 0.84 * Math.max(0, -(x * S.x + z * S.z) / h));
  K.set(f(1, 0), f(-1, 0), f(0, 1), f(0, -1)); RAY.uniforms.uT.value += dt; const g = 0.05 + 0.3 * (1 - night) + 1.25 * sun; GLASS.color.setRGB(g, g * (0.98 - night * 0.1), g * (0.95 + night * 0.5));
}
