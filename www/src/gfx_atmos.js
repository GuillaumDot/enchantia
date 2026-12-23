// www/src/gfx_atmos.js — Atmosphère par zone : poussière/feuilles/flocons + lucioles/braises/spores (GPU, 0 calcul CPU par particule),
// nappes de brume au sol, puits de lumière (Tier 2). 4 draw calls max, aucune allocation par frame.
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';

const COUNT = [110, 180, 260], MIST = 18, RAYS = 6, R = 22, H = 11;
// Par zone : [poussière couleur, taille, chute m/s, tourbillon, densité, forme 0 rond / 1 feuille] [lueur couleur, taille, montée, densité jour, densité nuit] brume, rayons
export const ATMOS_PROFILES = Object.freeze([
  null,
  { d: [0xd8cdb4, 0.13, 0.12, 0.6, 0.55, 0], g: [0xffd27a, 0.42, 0.12, 0.0, 0.55], mist: 0.35, rays: 0.8 }, // Z1 village : pollen doré, lucioles
  { d: [0xb07a3a, 0.55, 0.55, 1.4, 0.5, 1], g: [0xffc070, 0.36, 0.1, 0.0, 0.3], mist: 0.45, rays: 0.7 }, // Z2 marches : feuilles mortes, poussière ocre
  { d: [0xa8b89a, 0.12, -0.05, 0.4, 0.6, 0], g: [0x9ef07a, 0.4, 0.06, 0.35, 0.8], mist: 1.0, rays: 0.4 }, // Z3 marais : spores, feux follets
  { d: [0x6a6460, 0.14, 0.25, 0.8, 0.6, 0], g: [0xff7a2a, 0.4, 0.9, 0.35, 0.6], mist: 0.5, rays: 0.6 }, // Z4 ruines : cendres, braises
  { d: [0xc8d4e6, 0.11, 0.6, 2.2, 0.65, 0], g: [0xbcd8ff, 0.26, 0.05, 0.0, 0.15], mist: 0.7, rays: 0.5 } // Z5 cimes : cristaux de givre au vent
]);

const PVS = `#include <fog_pars_vertex>
attribute vec4 aSeed; uniform float uH, uScale, uTime, uSize, uFall, uSwirl, uDens, uGlow, uLeaf; uniform vec3 uFocus, uFires[4]; uniform vec2 uWind;
varying float vA, vRot, vSd; varying vec3 vWP;
void main() {
  vec4 s = aSeed; float on = step(s.w, uDens); vec3 p;
  if (uGlow > .5 && s.w < .22) { // braises / étincelles autour des 4 feux les plus proches
    vec3 f = uFires[int(mod(s.x * 37., 4.))]; float t = fract(s.z + uTime * (.35 + s.y * .4));
    p = f + vec3((s.x - .5) * .7 + sin(uTime * 3. + s.y * 9.) * .25 * t, t * 3.2, (s.y - .5) * .7 + cos(uTime * 2.6 + s.x * 7.) * .25 * t);
    on = step(.5, f.y + 50.) * (1. - t); }
  else {
    p = vec3(s.x * 2. * ${R}. - ${R}., 0., s.y * 2. * ${R}. - ${R}.);
    p.y = mod(s.z * uH - uTime * uFall, uH);
    float ph = uTime * (.4 + s.w) + s.z * 6.283;
    p.x += sin(ph) * uSwirl + uWind.x * (1. + s.w); p.z += cos(ph * .8) * uSwirl + uWind.y * (1. + s.w);
    p.xz = uFocus.xz + mod(p.xz - uFocus.xz + ${R}., ${R * 2}.) - ${R}.; p.y += uFocus.y - 1.;
    if (uGlow > .5) on *= .55 + .45 * sin(uTime * (1.5 + s.x * 2.) + s.y * 20.); // pulsation des lucioles
    float edge = length(p.xz - uFocus.xz) / ${R}.; on *= smoothstep(1., .7, edge) * smoothstep(0., 1.2, p.y - uFocus.y + 1.);
  }
  vA = max(on, 0.); vRot = uTime * (1. + s.x * 2.) * uLeaf + s.y * 6.28; vSd = s.x; vWP = p;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = uSize * (.6 + s.y * .8) * uScale / -mvPosition.z;
  #include <fog_vertex>
}`;
const PFS = `uniform vec3 uCol; uniform float uGlow, uLeaf, uLit, uOpacity; varying float vA, vRot, vSd; varying vec3 vWP;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 d = gl_PointCoord - .5; float a;
  if (uLeaf > .5) { float c = cos(vRot), sn = sin(vRot); d = mat2(c, -sn, sn, c) * d; d.y *= 1. + .8 * abs(sin(vRot * .7)); a = smoothstep(.4, .28, length(d * vec2(1.9, 1.))); }
  else a = smoothstep(.5, 0., length(d)); a = uGlow > .5 ? a * a * a + a * .3 : a;
  vec3 col = uCol * (uGlow > .5 ? 4. : uLit) * (.8 + .4 * vSd);
  gl_FragColor = vec4(col, a * vA * uOpacity);
  #include <fog_fragment>
}`;

const MVS = `attribute vec4 aSeed; uniform float uTime; uniform vec3 uFocus; uniform vec2 uWind; varying vec2 vUv; varying float vA, vSd;
void main() { vUv = uv; vSd = aSeed.z;
  vec3 c = vec3(aSeed.x * 44. - 22., 0., aSeed.y * 44. - 22.) + vec3(uWind.x, 0., uWind.y) * .5;
  c.xz = uFocus.xz + mod(c.xz - uFocus.xz + 22., 44.) - 22.; c.y = uFocus.y + .7 + aSeed.w * 1.1;
  vA = smoothstep(22., 12., length(c.xz - uFocus.xz)) * smoothstep(2.5, 7., length(c.xz - uFocus.xz)); // dégagé autour du héros
  float rot = aSeed.z * 6.283, sz = 11. * (.7 + aSeed.z * .6); vec2 q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * position.xy * vec2(1.6, 1.) * sz;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + vec3(q.x, 0., q.y), 1.); }`;
const MFS = `uniform float uTime, uMist; uniform vec3 uCol; varying vec2 vUv; varying float vA, vSd;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() { vec2 d = vUv - .5; float r = length(d) * 2.;
  float w = n(vUv * vec2(3., 1.5) + vec2(uTime * .05 + vSd * 9., vSd * 4.)) * .6 + n(vUv * 7. - uTime * .08) * .4;
  gl_FragColor = vec4(uCol, smoothstep(1., .1, r) * smoothstep(.25, .75, w) * vA * uMist * .7); }`;

const RVS = `attribute vec4 aSeed; uniform vec3 uFocus, uSunDir; uniform float uTime; varying vec2 vUv; varying float vSd;
void main() { vUv = uv; vSd = aSeed.x;
  vec3 base = uFocus + vec3(aSeed.x * 30. - 15., 0., aSeed.y * 30. - 15.), ax = normalize(uSunDir);
  vec3 vd = normalize(cameraPosition - base), rt = normalize(cross(ax, vd));
  vec3 p = base + rt * position.x * (1.6 + aSeed.z * 2.2) + ax * (position.y + .5) * 26.;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const RFS = `uniform float uTime, uRay; uniform vec3 uCol; varying vec2 vUv; varying float vSd;
void main() { float x = abs(vUv.x - .5) * 2., s = .6 + .4 * sin(vUv.x * 9. + vSd * 20. + uTime * .3);
  gl_FragColor = vec4(uCol * uRay * s * smoothstep(1., 0., x) * smoothstep(0., .25, vUv.y) * smoothstep(1., .35, vUv.y) * (.6 + .4 * sin(uTime * .4 + vSd * 30.)), 1.); }`;

const DRIFT = { value: new THREE.Vector2() }; // dérive cumulée du vent (m) : pas de saut quand le vent tourne
function seeds(n, k) { // graines déterministes (pas d'aléa runtime)
  const a = new Float32Array(n * 4);
  for (let i = 0; i < a.length; i++) { let h = Math.imul(i + 1, 2654435761) ^ Math.imul(k, 40503); h = Math.imul(h ^ (h >>> 15), 2246822519); a[i] = ((h ^ (h >>> 13)) >>> 0) / 4294967296; }
  return new THREE.BufferAttribute(a, 4);
}

function points(n, glow, U, fires) {
  const g = new THREE.BufferGeometry(), sd = seeds(n, glow ? 7 : 3);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSeed', sd);
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uH: { value: H }, uScale: { value: 1000 }, uSize: { value: 0.1 }, uFall: { value: 0.1 }, uSwirl: { value: 0.5 }, uDens: { value: 0 }, uGlow: { value: glow ? 1 : 0 }, uLeaf: { value: 0 }, uCol: { value: new THREE.Color() }, uLit: { value: 1 }, uOpacity: { value: 0.8 } }]);
  Object.assign(u, { uTime: U.uTime, uWind: DRIFT, uFocus: U.uFocus, uFires: { value: fires } });
  const m = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: u, transparent: true, depthWrite: false, fog: true, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4;
  return p;
}

function quads(n, vs, fs, k, uni, additive) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); g.instanceCount = n;
  const sd = seeds(n, k); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd.array, 4));
  const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 2;
  return q;
}

export function createAtmos(ctx) {
  const U = GLOBAL_UNIFORMS, fires = [0, 1, 2, 3].map(() => new THREE.Vector3(0, -99, 0));
  const dust = points(COUNT[2], false, U, fires), glow = points(COUNT[2], true, U, fires);
  const mist = quads(MIST, MVS, MFS, 11, { uTime: U.uTime, uFocus: U.uFocus, uWind: DRIFT, uMist: { value: 0 }, uCol: { value: new THREE.Color() } }, false);
  const rays = quads(RAYS, RVS, RFS, 13, { uTime: U.uTime, uFocus: U.uFocus, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uRay: { value: 0 }, uCol: { value: new THREE.Color() } }, true);
  ctx.scene.add(dust, glow, mist, rays);
  const A = { dust, glow, mist, rays, fires, k: { dD: 0, gD: 0, mist: 0, ray: 0 }, cd: new THREE.Color(), cg: new THREE.Color(), zone: 1 };
  ctx.atmos = A;
  return A;
}

const _c = new THREE.Color(), _sz = new THREE.Vector2();
export function stepAtmos(ctx, s, zone, dt) { // appelé par updateLighting (0 allocation)
  const first = !ctx.atmos, A = ctx.atmos || createAtmos(ctx), U = GLOBAL_UNIFORMS, L = ctx.lighting, zp = ATMOS_PROFILES[Math.max(1, Math.min(5, zone | 0))];
  const night = U.uNightFactor.value, winter = U.uWinterFactor.value, tier = ctx.tier | 0, k = first ? 1 : Math.min(1, dt * 0.5), w = s.weather | 0;
  const hour = s.minute / 60, dawn = Math.max(0, 1 - Math.abs(hour - 6.5) / 2), wet = w === 2 || w === 3, indoor = ctx.indoor ? 0 : 1;
  const du = A.dust.material.uniforms, gu = A.glow.material.uniforms, cnt = COUNT[tier] || COUNT[1];
  A.dust.geometry.setDrawRange(0, cnt); A.glow.geometry.setDrawRange(0, cnt);
  ctx.renderer.getDrawingBufferSize(_sz); du.uScale.value = gu.uScale.value = _sz.y / (2 * Math.tan(ctx.camera.fov * Math.PI / 360));
  // poussière / feuilles -> flocons en hiver ; la pluie rabat tout
  DRIFT.value.x += U.uWindVec.value.x * dt * 0.8; DRIFT.value.y += U.uWindVec.value.y * dt * 0.8;
  const D = zp.d, snowK = winter * 0.9;
  A.cd.lerp(_c.setHex(D[0]).lerp(_c.setHex(0xe8eef6), snowK), k);
  du.uCol.value.copy(A.cd); du.uSize.value += (D[1] + (0.14 - D[1]) * snowK - du.uSize.value) * k;
  du.uFall.value += (D[2] + (0.9 - D[2]) * snowK - du.uFall.value) * k; du.uSwirl.value += (D[3] - du.uSwirl.value) * k;
  du.uLeaf.value = D[5] && snowK < 0.5 ? 1 : 0;
  A.k.dD += ((wet ? 0.1 : D[4] * (1 - night * 0.5) + snowK * 0.3) * indoor - A.k.dD) * k; du.uDens.value = A.k.dD;
  du.uLit.value = 0.35 + 0.9 * (1 - night) * (wet ? 0.6 : 1); du.uOpacity.value = 0.55 + snowK * 0.35;
  // lucioles / feux follets / braises : surtout la nuit
  const G = zp.g, gTarget = (G[3] + (G[4] - G[3]) * night) * (wet ? 0.3 : 1) * (1 - winter * 0.7) * indoor;
  A.k.gD += (gTarget - A.k.gD) * k; gu.uDens.value = Math.max(A.k.gD, ctx.fireCount ? 0.24 : 0); // braises des feux toujours actives
  A.cg.lerp(_c.setHex(G[0]), k); gu.uCol.value.copy(A.cg); gu.uSize.value = G[1]; gu.uFall.value = -G[2]; gu.uH.value = G[2] > 0.5 ? 8 : 3.5; gu.uSwirl.value = 0.8; // lucioles basses, braises hautes
  for (let i = 0; i < 4; i++) { const p = L && L.points[i + 1]; if (p && p.intensity > 0 && p.visible) A.fires[i].set(p.position.x, p.position.y - 1, p.position.z); else A.fires[i].set(0, -99, 0); }
  // brume au sol : marais, aube, nuit, pluie
  A.k.mist += ((zp.mist * (0.55 + dawn * 0.8 + night * 0.4) + (wet ? 0.35 : 0)) * indoor + ((L && L.mist) || 0) * 1.4 - A.k.mist) * k;
  const mu = A.mist.material.uniforms; mu.uMist.value = A.k.mist; mu.uCol.value.copy(ctx.scene.fog.color).multiplyScalar(1.3).lerp(_c.setRGB(0.55, 0.6, 0.66), 0.2 + 0.2 * night); // brume éclairée (lune la nuit)
  A.mist.visible = A.k.mist > 0.02;
  // puits de lumière (Tier 2) : soleil bas, temps clair
  const sunUp = L ? L.sun.intensity * (1 - night) : 0, low = 1 - Math.min(1, Math.abs(hour - 12.5) / 6.5) * 0.3;
  A.k.ray += ((tier >= 2 && !wet && w !== 1 ? zp.rays * sunUp * low * 0.05 : 0) * indoor - A.k.ray) * k;
  const ru = A.rays.material.uniforms; ru.uRay.value = A.k.ray; A.rays.visible = A.k.ray > 0.002;
  if (L) { ru.uSunDir.value.copy(L.sun.position).sub(L.sun.target.position).normalize(); ru.uCol.value.copy(L.sun.color); }
  return A;
}
