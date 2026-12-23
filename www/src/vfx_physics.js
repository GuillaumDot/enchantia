// www/src/vfx_physics.js — Physique légère Zéro-GC : 24 projectiles paraboliques (plantés 10 s), 32 éclats + 16 membres, knockback, rubans d'armes.
import * as THREE from '../vendor/three.module.min.js';
import { spawnParticles, spawnDecal } from './vfx3d.js';
import { buildImageAtlas } from './gfx_textures.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief

const PROJ = 24, SHARDS = 32, LIMBS = 16, KNOCK = 8, TRAILS = 4, TSEG = 12, G = 9.81;
export const PROJECTILE_KINDS = Object.freeze({ arrow: 0, bolt: 1, vial: 2, fireball: 3 });
const TRAIL_COL = { steel: 0xd8dde6, fire: 0xff7a2a, frost: 0x9ad8ff, shadow: 0x6a4a9a, mace: 0xb8b0a4, dagger: 0xe8ecf2, arrow: 0xd8c8a8, claw: 0xc8b8a8 }; // + 4 rubans de la refonte v22 (atlas 1×8)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(1, 0, 0), _w = new THREE.Vector3(), _q2 = new THREE.Quaternion();

function pool(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.count = n; m.frustumCulled = false; m.castShadow = true; _m.makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, _m); return m; }

export function createPhysicsFx(ctx) {
  const arrowGeo = new THREE.BoxGeometry(0.03, 0.03, 0.8).translate(0, 0, -0.25);
  const proj = pool(arrowGeo, new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 }), PROJ);
  const shards = pool(new THREE.BoxGeometry(0.28, 0.05, 0.1), new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 }), SHARDS);
  const limbs = pool(new THREE.BoxGeometry(0.22, 0.7, 0.22), new THREE.MeshLambertMaterial({ color: 0xb08a6e }), LIMBS);
  const tPos = new Float32Array(TRAILS * TSEG * 2 * 3), tAlpha = new Float32Array(TRAILS * TSEG * 2), idx = [];
  for (let t = 0; t < TRAILS; t++) for (let i = 0; i < TSEG - 1; i++) { const a = (t * TSEG + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); tg.setAttribute('aA', new THREE.BufferAttribute(tAlpha, 1)); tg.setIndex(idx);
  tg.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const tCol = new Float32Array(TRAILS * 3);
  const tAt = buildImageAtlas(Object.keys(TRAIL_COL).map((k) => `./textures/vfx_trail_${k}.webp`), 1, 8, 128, 32); // rubans Grok (tête opaque à gauche)
  const trailMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uTex: { value: tAt.tex }, uMask: { value: tAt.mask }, uKind: { value: new Float32Array(4) } },
    vertexShader: 'attribute float aA; varying float vA; varying float vT; varying vec2 vUv; void main() { vA = aA; vT = floor(float(gl_VertexID) / 24.); float l = mod(float(gl_VertexID), 24.); vUv = vec2(floor(l / 2.) / 11., mod(l, 2.)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uCol[4]; uniform sampler2D uTex; uniform float uMask[8], uKind[4]; varying float vA; varying float vT; varying vec2 vUv;
      void main() { int t = int(vT + .5); vec3 c = t == 0 ? uCol[0] : t == 1 ? uCol[1] : t == 2 ? uCol[2] : uCol[3]; int k = int(uKind[t] + .5); float a = vA * .7;
        if (uMask[k] > .5) { vec4 tx = texture2D(uTex, vec2(vUv.x, 1. - (float(k) + vUv.y) / 8.)); c = tx.rgb; a = tx.a * vA; }
        gl_FragColor = vec4(c, a); }` });
  const trails = new THREE.Mesh(tg, trailMat); trails.frustumCulled = false; trails.renderOrder = 2;
  ctx.scene.add(proj, shards, limbs, trails); for (const m of [proj, shards, limbs, trails]) m.userData.below = 1;
  const ph = ctx.phys = { ctx, proj, shards, limbs, trails, tPos, tAlpha, tCol,
    pState: new Float32Array(PROJ * 10), pT: new Float32Array(PROJ), pCur: 0, // x y z vx vy vz kind live(1 vol / 2 planté) stuckT seed
    sState: new Float32Array((SHARDS + LIMBS) * 9), sCur: 0, lCur: 0, // x y z vx vy vz rx ry life
    knock: Array.from({ length: KNOCK }, () => ({ mesh: null, vx: 0, vz: 0, t: 0 })), kCur: 0,
    trail: Array.from({ length: TRAILS }, () => ({ obj: null, t: 0, head: 0 })), trCur: 0, onImpact: null };
  return ph;
}

const ground = (ctx, x, z) => (ctx.hmap ? groundSmooth.cell(ctx.hmap, Math.round(x / 2), Math.round(z / 2)) : 0);

export function spawnProjectile(ph, kind, fx, fy, fz, tx, ty, tz, speed = 18) { // trajectoire gravitaire réelle
  if (!ph) return -1;
  const i = ph.pCur++ % PROJ, o = i * 10, dx = tx - fx, dz = tz - fz, dist = Math.hypot(dx, dz), T = Math.max(0.15, dist / speed);
  ph.pState.set([fx, fy, fz, dx / T, (ty - fy) / T + 0.5 * G * T, dz / T, kind, 1, 0, i], o); ph.pT[i] = T;
  return i;
}

export function spawnDebris(ph, x, y, z, n = 10, power = 4, color = 0x5a4030) { // tonneaux, caisses, chaises, barricades
  if (!ph) return 0;
  ph.shards.material.color.setHex(color);
  for (let k = 0; k < n; k++) {
    const i = ph.sCur++ % SHARDS, o = i * 9, a = k * 2.399 + ph.sCur;
    ph.sState.set([x, y + 0.4, z, Math.cos(a) * power * (0.4 + (k % 3) * 0.3), power * (0.8 + (k % 4) * 0.25), Math.sin(a) * power * (0.4 + (k % 3) * 0.3), a, a * 0.7, 6], o);
  }
  return n;
}

export function spawnSeveredLimb(ph, x, y, z, dirX, dirZ, gore = 1, ageLife = 3) { // désactivé : gore modéré ou enfant
  if (!ph || gore < 2 || ageLife < 2) return -1;
  const i = SHARDS + (ph.lCur++ % LIMBS), o = i * 9;
  ph.sState.set([x, y + 1, z, dirX * 3, 3.5, dirZ * 3, 0.5, 1.2, 30], o);
  return i;
}

export function applyKnockback(ph, mesh, dirX, dirZ, force = 3) { // recul physique fluide (le lissage de render3d ramène l'entité)
  if (!ph || !mesh) return;
  const k = ph.knock[ph.kCur++ % KNOCK], l = Math.hypot(dirX, dirZ) || 1;
  k.mesh = mesh; k.vx = dirX / l * force; k.vz = dirZ / l * force; k.t = 0.35;
}

export function startWeaponTrail(ph, socketObj, kind = 'steel') { // ruban de traînée sur 0.3 s
  if (!ph || !socketObj) return;
  const i = ph.trCur++ % TRAILS, tr = ph.trail[i];
  tr.obj = socketObj; tr.t = 0.3; tr.head = 0; ph.trails.material.uniforms.uCol.value[i].setHex(TRAIL_COL[kind] || TRAIL_COL.steel); ph.trails.material.uniforms.uKind.value[i] = Math.max(0, Object.keys(TRAIL_COL).indexOf(kind));
  socketObj.getWorldPosition(_w);
  for (let s = 0; s < TSEG * 2; s++) ph.tPos.set([_w.x, _w.y, _w.z], (i * TSEG * 2 + s) * 3);
}

export function stepPhysicsFx(ph, dt, isBlocked) {
  if (!ph) return;
  const ctx = ph.ctx, P = ph.pState, S = ph.sState, v = ctx.vfx;
  for (let i = 0; i < PROJ; i++) {
    const o = i * 10; if (!P[o + 7]) continue;
    if (P[o + 7] === 2) { if ((P[o + 8] += dt) > 10) { P[o + 7] = 0; _m.makeScale(0, 0, 0); ph.proj.setMatrixAt(i, _m); } continue; }
    P[o + 4] -= G * dt; P[o] += P[o + 3] * dt; P[o + 1] += P[o + 4] * dt; P[o + 2] += P[o + 5] * dt;
    const gy = ground(ctx, P[o], P[o + 2]) + 0.05; ph.pT[i] -= dt;
    _d.set(P[o + 3], P[o + 4], P[o + 5]).normalize(); _q.setFromUnitVectors(_s.set(0, 0, 1), _d);
    if (P[o + 6] >= 2 && v) spawnParticles(v, P[o + 6] === 3 ? 'fire' : 'poison', P[o], P[o + 1], P[o + 2], 1, 0.1, 0.2);
    if (P[o + 1] <= gy || ph.pT[i] < -0.05) { // impact
      P[o + 1] = Math.max(P[o + 1], gy);
      if (P[o + 6] <= 1) P[o + 7] = 2; else { P[o + 7] = 0; if (v) { spawnParticles(v, P[o + 6] === 3 ? 'fire' : 'poison', P[o], P[o + 1], P[o + 2], 14, 1, 2); spawnDecal(v, 1, P[o], P[o + 2], 1.4, { y: gy }); } }
      if (ph.onImpact) ph.onImpact(P[o + 6], P[o], P[o + 1], P[o + 2]);
    }
    _m.compose(_p.set(P[o], P[o + 1], P[o + 2]), _q, _s.setScalar(P[o + 7] ? (P[o + 6] >= 2 ? 0.01 : 1) : 0)); ph.proj.setMatrixAt(i, _m);
  }
  for (let i = 0; i < SHARDS + LIMBS; i++) {
    const o = i * 9; if (S[o + 8] <= 0) continue;
    S[o + 8] -= dt; S[o + 4] -= G * dt; S[o] += S[o + 3] * dt; S[o + 1] += S[o + 4] * dt; S[o + 2] += S[o + 5] * dt;
    const gy = ground(ctx, S[o], S[o + 2]) + 0.04, rest = S[o + 1] <= gy;
    if (rest) { S[o + 1] = gy; S[o + 4] = Math.abs(S[o + 4]) > 1.2 ? -S[o + 4] * 0.35 : 0; S[o + 3] *= 0.6; S[o + 5] *= 0.6; } // rebond amorti
    else { S[o + 6] += dt * 7; S[o + 7] += dt * 5; }
    const sc = S[o + 8] > 0 ? Math.min(1, S[o + 8]) : 0;
    _q.setFromAxisAngle(_up, S[o + 7]).multiply(_q2.setFromAxisAngle(_x, S[o + 6]));
    _m.compose(_p.set(S[o], S[o + 1], S[o + 2]), _q, _s.setScalar(sc));
    (i < SHARDS ? ph.shards : ph.limbs).setMatrixAt(i < SHARDS ? i : i - SHARDS, _m);
  }
  for (const k of ph.knock) {
    if (k.t <= 0 || !k.mesh) continue;
    k.t -= dt; const nx = k.mesh.position.x + k.vx * dt, nz = k.mesh.position.z + k.vz * dt;
    if (isBlocked && isBlocked(Math.round(nx / 2), Math.round(nz / 2))) { // collision : flash d'impact
      if (v) spawnParticles(v, 'impact', nx, k.mesh.position.y + 1, nz, 10, 0.8, 1.5); k.t = 0; continue;
    }
    k.mesh.position.x = nx; k.mesh.position.z = nz; k.vx *= 0.86; k.vz *= 0.86;
  }
  stepTrails(ph, dt);
  ph.proj.instanceMatrix.needsUpdate = ph.shards.instanceMatrix.needsUpdate = ph.limbs.instanceMatrix.needsUpdate = true;
}

function stepTrails(ph, dt) {
  const pos = ph.tPos, al = ph.tAlpha;
  for (let i = 0; i < TRAILS; i++) {
    const tr = ph.trail[i], base = i * TSEG * 2;
    tr.t -= dt;
    if (tr.obj && tr.t > 0) {
      for (let s = TSEG - 1; s > 0; s--) for (let e = 0; e < 2; e++) { const a = (base + s * 2 + e) * 3, b = (base + (s - 1) * 2 + e) * 3; pos[a] = pos[b]; pos[a + 1] = pos[b + 1]; pos[a + 2] = pos[b + 2]; }
      tr.obj.getWorldPosition(_w); const h = base * 3; pos[h] = pos[h + 3] = _w.x; pos[h + 1] = _w.y; pos[h + 4] = _w.y + 0.55; pos[h + 2] = pos[h + 5] = _w.z;
    }
    for (let s = 0; s < TSEG * 2; s++) al[base + s] = Math.max(0, tr.t / 0.3) * (1 - (s >> 1) / TSEG);
  }
  ph.trails.geometry.attributes.position.needsUpdate = ph.trails.geometry.attributes.aA.needsUpdate = true;
}
