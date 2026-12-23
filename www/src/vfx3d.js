// www/src/vfx3d.js — VfxEngine Zéro-GC : decals sang/narratifs, particules sorts (flipbook 4x4 ou octaèdre), pluie par Tier, buée hivernale.
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { buildImageAtlas } from './gfx_textures.js';
import { groundMatrix } from './gfx_terrain.js';

const DECALS = 96, BLOOD = 48, PARTS = 88, RAIN = [120, 180, 240];
export const DECAL_KINDS = Object.freeze({ blood: 0, scorch: 1, crack: 2, footprint_snow: 3, rune_ward: 4, rune_curse: 5, rune_fire: 6, footprint_mud: 7, leaves: 8 });
const DECAL_FILES = ['blood_1', 'blood_2', 'blood_3', 'blood_4', 'scorch', 'crack', 'footprint_snow', 'rune_fire', 'rune_frost', 'rune_shadow', 'footprint_mud', 'leaves'].map((k) => `./textures/decal_${k}.webp`);
const FLIP_EL = { fire: 0, frost: 1, shadow: 2, grisou: 3, blood: 4, sparks: 5, lightning: 6, wood_chips: 7, forge_sparks: 8, stone_chips: 9, work_dust: 10, cauldron_steam: 11, guard_break: 12, dodge_dust: 13, climb_dust: 14 }, FLIP_FILES = Object.keys(FLIP_EL).map((k) => `./textures/vfx_flip_${k}.webp`);
const SPELL_COL = { fire: 0xff6a20, frost: 0x80c8ff, storm: 0xd0d0ff, poison: 0x70c040, blood: 0xa01010, light: 0xfff0b0, shadow: 0x5a3a8a, grisou: 0xffd070, sparks: 0xffe6a0, lightning: 0xdde4ff, breath: 0xc8d0dc, impact: 0xffe0b0, dust: 0x8a7a64,
  wood_chips: 0x8a6a44, forge_sparks: 0xffb050, stone_chips: 0x8c8a86, work_dust: 0x9a8a6e, cauldron_steam: 0xd8dcdc, guard_break: 0xfff0c0, dodge_dust: 0x9a8a6e, climb_dust: 0x8e8478 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

const DECAL_VS = `attribute vec4 aP; varying vec4 vP; varying vec2 vUv; void main() { vP = aP; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
const DECAL_FS = `uniform float uTime, uMoisture; uniform sampler2D uDTex; uniform float uDMask[12]; varying vec4 vP; varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() { // vP = (âge s, kind, graine, opacité)
  vec2 d = vUv - .5; float a = atan(d.y, d.x), r = length(d) * 2., k = vP.y, sd = vP.z;
  float edge = .62 + .22 * sin(a * 5. + sd * 9.) + .12 * sin(a * 11. + sd * 3.); float shape = smoothstep(edge, edge - .12, r);
  vec3 col; float al = shape;
  if (k < .5) { float dry = clamp(vP.x / 90., 0., 1.); col = mix(vec3(.32, .02, .02), vec3(.12, .03, .02), dry); al *= .85 - dry * .3; al += step(.75, h(floor(vUv * 9.) + sd)) * smoothstep(1., .7, r) * .5 * (1. - shape); }
  else if (k < 1.5) { col = vec3(.03); al *= .8 * smoothstep(1., .2, r); }
  else if (k < 2.5) { float c = step(.93, abs(sin((d.x + d.y * .4) * 22. + sd * 7.)) + .2 * h(vUv * 40.)); col = vec3(.05); al = c * smoothstep(.95, .5, r); }
  else if (k < 3.5) { vec2 q = abs(d * vec2(2., 1.2)); col = vec3(.5, .55, .62); al = smoothstep(.45, .35, length(q - vec2(0., .12))) * .55; }
  else if (k > 6.5) { vec2 q = abs(d * vec2(2., 1.2)); col = k < 7.5 ? vec3(.16, .11, .07) : vec3(.3, .2, .08); al = k < 7.5 ? smoothstep(.45, .35, length(q - vec2(0., .12))) * .6 : step(.6, h(floor(vUv * 7.) + sd)) * smoothstep(1., .5, r) * .7; } // repli boue / feuilles
  else { float ring = smoothstep(.06, 0., abs(r - .7)) + smoothstep(.05, 0., abs(fract(a * 1.273 + sd) - .5) - .45) * step(r, .7); col = k < 4.5 ? vec3(.6, .8, 1.) : k < 5.5 ? vec3(.8, .2, .9) : vec3(1., .5, .15); al = ring * (.6 + .4 * sin(uTime * 3. + sd * 6.)); }
  int sl = k < .5 ? int(floor(sd * 3.99)) : k < 1.5 ? 4 : k < 2.5 ? 5 : k < 3.5 ? 6 : k < 4.5 ? 8 : k < 5.5 ? 9 : k < 6.5 ? 7 : k < 7.5 ? 10 : 11;
  if (uDMask[sl] > .5) { vec4 tx = texture2D(uDTex, (vec2(mod(float(sl), 6.), 1. - floor(float(sl) / 6.)) + vUv) / vec2(6., 2.)); // decal Grok 128² alpha
    col = tx.rgb * (k < .5 ? mix(1., .45, clamp(vP.x / 90., 0., 1.)) : 1.); al = tx.a * (k > 3.5 && k < 6.5 ? .6 + .4 * sin(uTime * 3. + sd * 6.) : 1.); }
  gl_FragColor = vec4(col, al * vP.w); }`;
const PART_VS = `attribute vec4 aP; attribute float aE; uniform float uTime; varying vec4 vP; varying vec2 vUv; varying float vE;
void main() { vP = aP; vUv = uv; vE = aE; vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[0].xyz);
  c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`; // billboard
const NB = [4, 7, 9, 10, 11, 13, 14]; // sang, copeaux, éclats, poussières, vapeur : matières sombres, en mélange normal (2e passe), sinon elles disparaissent sur fond sombre
const PART_FS = `uniform sampler2D uFlip, uFlipEl; uniform float uHasFlip, uElMask[15], uNB; varying vec4 vP; varying vec2 vUv; varying float vE;
void main() { // vP = (vie 0..1, r, g, b)
  float f = floor((1. - vP.x) * 15.99); vec2 fu = (vec2(mod(f, 4.), 3. - floor(f / 4.)) + vUv) / 4.;
  int e = int(vE + .5); float nb = vE > -.5 && (${NB.map((k) => 'e == ' + k).join(' || ')}) ? 1. : 0.; if (nb != uNB) discard; float has = uHasFlip; vec4 t = texture2D(uFlip, fu); float r = length(vUv - .5) * 2.;
  if (vE > -.5 && uElMask[e] > .5) { t = texture2D(uFlipEl, vec2((mod(float(e), 8.) + fu.x) / 8., (1. - floor(float(e) / 8.) + fu.y) / 2.)); t.rgb /= max(vP.yzw, vec3(.3)) * 1.6; has = 1.; } // flipbook par élément (couleurs propres)
  float glow = mix(smoothstep(1., 0., r) * (.6 + .4 * vP.x), t.a, has);
  if (nb > .5) { gl_FragColor = vec4(mix(vP.yzw, t.rgb * vP.yzw * 1.6, has), glow * vP.x); return; }
  gl_FragColor = vec4(mix(vP.yzw, t.rgb * vP.yzw * 1.6, has) * (1. + (1. - r) * .8), glow * vP.x); }`;

export function createVfxEngine(ctx) {
  const scene = ctx.scene, U = GLOBAL_UNIFORMS;
  const dAt = buildImageAtlas(DECAL_FILES, 6, 2, 128), fAt = buildImageAtlas(FLIP_FILES, 8, 2, 256);
  const dGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), dAttr = new THREE.InstancedBufferAttribute(new Float32Array(DECALS * 4), 4);
  dGeo.setAttribute('aP', dAttr); dAttr.setUsage(THREE.DynamicDrawUsage);
  const decals = new THREE.InstancedMesh(dGeo, new THREE.ShaderMaterial({ vertexShader: DECAL_VS, fragmentShader: DECAL_FS, uniforms: { uTime: U.uTime, uMoisture: U.uMoisture, uDTex: { value: dAt.tex }, uDMask: { value: dAt.mask } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), DECALS);
  decals.count = DECALS; decals.frustumCulled = false; decals.renderOrder = 1;
  const pGeo = new THREE.PlaneGeometry(1, 1), pAttr = new THREE.InstancedBufferAttribute(new Float32Array(PARTS * 4), 4);
  pGeo.setAttribute('aP', pAttr); pAttr.setUsage(THREE.DynamicDrawUsage);
  const eAttr = new THREE.InstancedBufferAttribute(new Float32Array(PARTS).fill(-1), 1); pGeo.setAttribute('aE', eAttr);
  const flip = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, hasFlip = { value: 0 }; flip.value.needsUpdate = true;
  const pMat = (nb) => new THREE.ShaderMaterial({ vertexShader: PART_VS, fragmentShader: PART_FS, uniforms: { uTime: U.uTime, uFlip: flip, uHasFlip: hasFlip, uFlipEl: { value: fAt.tex }, uElMask: { value: fAt.mask }, uNB: { value: nb } }, transparent: true, depthWrite: false, blending: nb ? THREE.NormalBlending : THREE.AdditiveBlending });
  const parts = new THREE.InstancedMesh(pGeo, pMat(0), PARTS), partsN = new THREE.InstancedMesh(pGeo, pMat(1), PARTS); partsN.instanceMatrix = parts.instanceMatrix; // même tampon, 2e passe en mélange normal
  parts.count = partsN.count = PARTS; parts.frustumCulled = partsN.frustumCulled = false; parts.renderOrder = 3; partsN.renderOrder = 2;
  const rain = rainLines(); scene.add(decals, parts, partsN, rain); decals.userData.below = parts.userData.below = partsN.userData.below = 1; rain.name = 'brume';
  _m.makeScale(0, 0, 0); for (let i = 0; i < DECALS; i++) decals.setMatrixAt(i, _m); for (let i = 0; i < PARTS; i++) parts.setMatrixAt(i, _m);
  const v = { ctx, decals, dAttr, parts, partsN, pAttr, eAttr, rain, flip, hasFlip, bloodCur: 0, narrCur: 0, partCur: 0,
    dAge: new Float32Array(DECALS).fill(-1), dLife: new Float32Array(DECALS), pLife: new Float32Array(PARTS), pMax: new Float32Array(PARTS), pPos: new Float32Array(PARTS * 3), pVel: new Float32Array(PARTS * 3), pSize: new Float32Array(PARTS), breathT: 0 };
  ctx.vfx = v;
  if (typeof Image !== 'undefined') { const img = new Image(); img.onload = () => { flip.value = new THREE.Texture(img); flip.value.colorSpace = THREE.SRGBColorSpace; flip.value.needsUpdate = true; hasFlip.value = 1; }; img.onerror = () => {}; img.src = './textures/vfx_spell_flipbook.webp'; }
  return v;
}

function rainLines() { // segments pluie animés GPU autour du focus ; count ajusté au Tier
  const n = RAIN[2], pos = new Float32Array(n * 6), sd = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = (i * 2654435761 >>> 0) / 4294967296, b = (i * 2246822519 >>> 0) / 4294967296;
    pos[i * 6] = pos[i * 6 + 3] = (a - 0.5) * 50; pos[i * 6 + 2] = pos[i * 6 + 5] = (b - 0.5) * 50; pos[i * 6 + 4] = -0.7; sd[i * 2] = sd[i * 2 + 1] = (i * 3266489917 >>> 0) / 4294967296;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: GLOBAL_UNIFORMS.uTime, uWind: GLOBAL_UNIFORMS.uWindVec, uK: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aSeed; uniform float uTime; uniform vec2 uWind; varying float vA; void main() { vec3 p = position; float f = mod(uTime * 16. + aSeed * 22., 22.); p.y += 22. - f; p.xz += uWind * (22. - f) * .12; vA = .22 + aSeed * .2; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: 'uniform float uK; varying float vA; void main() { gl_FragColor = vec4(.6, .66, .76, vA * uK); }' });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 4;
  return l;
}

// Les traces au sol d'un niveau quitté (sang, suie) s'effacent dans la boîte b { x0, x1, z0, z1 } : elles flotteraient au-dessus du rez-de-chaussée.
spawnDecal.sweep = (v, b) => {
  if (!v || !v.decals) return; const a = v.decals.instanceMatrix.array;
  for (let i = 0; i < DECALS; i++) { const o = i * 16; if (v.dAge[i] < 0 || a[o + 12] < b.x0 || a[o + 12] > b.x1 || a[o + 14] < b.z0 || a[o + 14] > b.z1) continue; v.dAge[i] = -1; _m.makeScale(0, 0, 0); v.decals.setMatrixAt(i, _m); v.decals.instanceMatrix.needsUpdate = true; }
};
export function spawnDecal(v, kind, x, z, size = 1, opts = {}) { // FIFO : 48 sang + 24 narratifs
  if (!v) return -1;
  const blood = kind === 0;
  if (blood && (opts.gore === 0 || opts.ageLife < 2)) return -1; // enfants (AgeLifeStage < 2) : jamais de sang
  const i = blood ? v.bloodCur++ % BLOOD : BLOOD + (v.narrCur++ % (DECALS - BLOOD)), y = (opts.y ?? 0) + 0.02;
  const seed = ((x * 12.9898 + z * 78.233) % 1 + 1) % 1;
  if (v.ctx && v.ctx.hmap) groundMatrix(v.ctx, _m, x, z, 0.03, seed * 6.28, size); // couché sur la pente, à la hauteur du sol (gfx_terrain)
  else { _q.setFromAxisAngle(_p.set(0, 1, 0), seed * 6.28); _m.compose(_p.set(x, y, z), _q, _s.set(size, 1, size)); }
  v.decals.setMatrixAt(i, _m);
  v.dAge[i] = 0; v.dLife[i] = opts.life ?? (kind === 3 || kind === 7 ? 40 : kind === 8 ? 600 : blood ? 240 : 120);
  v.dAttr.setXYZW(i, 0, kind, seed, 1); v.decals.instanceMatrix.needsUpdate = v.dAttr.needsUpdate = true;
  return i;
}

export function spawnParticles(v, kind, x, y, z, n = 8, spread = 1, up = 1.5, opts = {}) { // sorts, grisou, impacts, buée
  if (!v) return 0;
  _c.setHex(SPELL_COL[kind] || 0xffffff);
  for (let k = 0; k < n; k++) {
    const i = v.partCur++ % PARTS, a = (v.partCur * 2.399) % 6.283, r = ((v.partCur * 0.618) % 1) * spread;
    v.pPos[i * 3] = x; v.pPos[i * 3 + 1] = y; v.pPos[i * 3 + 2] = z;
    v.pVel[i * 3] = Math.cos(a) * r * 2; v.pVel[i * 3 + 1] = up * (0.5 + ((v.partCur * 0.37) % 1)); v.pVel[i * 3 + 2] = Math.sin(a) * r * 2; if (opts.dir) { v.pVel[i * 3] += opts.dir[0]; v.pVel[i * 3 + 2] += opts.dir[1]; } // gerbe dans le sens du coup (hit_mark.js)
    v.pMax[i] = v.pLife[i] = kind === 'breath' ? 1.2 : 0.7 + (k % 3) * 0.15; v.pSize[i] = opts.size ?? (kind === 'breath' ? 0.35 : 0.5); if (opts.life) v.pMax[i] = v.pLife[i] = opts.life;
    v.pAttr.setXYZW(i, 1, _c.r, _c.g, _c.b); v.eAttr.setX(i, FLIP_EL[kind] ?? -1);
  }
  v.eAttr.needsUpdate = true;
  return n;
}

export function stepVfx(v, dt, tier, weather, winter) {
  if (!v) return;
  const f = v.ctx.focus, wet = GLOBAL_UNIFORMS.uMoisture.value;
  for (let i = 0; i < DECALS; i++) { // séchage + lavage par la pluie
    if (v.dAge[i] < 0) continue;
    v.dAge[i] += dt * (1 + wet * 2);
    const op = Math.max(0, 1 - Math.max(0, v.dAge[i] - v.dLife[i] * 0.7) / (v.dLife[i] * 0.3));
    v.dAttr.setX(i, v.dAge[i]); v.dAttr.setW(i, op);
    if (op <= 0) { v.dAge[i] = -1; _m.makeScale(0, 0, 0); v.decals.setMatrixAt(i, _m); v.decals.instanceMatrix.needsUpdate = true; }
  }
  v.dAttr.needsUpdate = true;
  for (let i = 0; i < PARTS; i++) {
    if (v.pLife[i] <= 0) continue;
    v.pLife[i] -= dt; const o = i * 3;
    v.pVel[o + 1] -= dt * 0.8; v.pPos[o] += v.pVel[o] * dt; v.pPos[o + 1] += v.pVel[o + 1] * dt; v.pPos[o + 2] += v.pVel[o + 2] * dt;
    const l = Math.max(0, v.pLife[i] / v.pMax[i]), s = l > 0 ? v.pSize[i] * (1.4 - l * 0.6) : 0;
    _m.compose(_p.set(v.pPos[o], v.pPos[o + 1], v.pPos[o + 2]), _q.identity(), _s.set(s, s, s)); v.parts.setMatrixAt(i, _m); v.pAttr.setX(i, l);
  }
  v.parts.instanceMatrix.needsUpdate = v.pAttr.needsUpdate = true;
  const raining = weather === 2 || weather === 3, rm = v.rain.material.uniforms.uK;
  rm.value += ((raining ? 1 : 0) - rm.value) * Math.min(1, dt * 0.8);
  v.rain.visible = rm.value > 0.01; v.rain.position.set(f.x, f.y - 0.9, f.z); v.rain.geometry.setDrawRange(0, RAIN[tier] * 2);
  if (winter > 0.5 && (v.breathT += dt) > 1.6) { // buée hivernale : 24 bouffées max autour du joueur
    v.breathT = 0; let n = 0;
    v.ctx.entityMeshes.forEach((m) => { if (n < 24 && m.visible && !m.userData.beast && Math.abs(m.position.x - f.x) + Math.abs(m.position.z - f.z) < 16) { n++; spawnParticles(v, 'breath', m.position.x + Math.sin(m.rotation.y) * 0.3, m.position.y + 1.8, m.position.z + Math.cos(m.rotation.y) * 0.3, 1, 0.1, 0.3); } });
  }
}
