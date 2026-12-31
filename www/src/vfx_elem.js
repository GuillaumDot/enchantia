// www/src/vfx_elem.js — Les éléments v22.2 à l'écran : vapeur, fumée et poussière (flipbook vfx_steam_dust_4x4, mélange NORMAL : lisibles
// sur fond sombre), gouttes et ronds dans l'eau où l'on patauge, traînées de vent (vfx_wind_streak) quand le vent forcit, cendres d'un feu
// éteint ou levé (prop_firepit_embers_ash, LOOK.ashMin minutes). Le travail montre son impact à l'instant où l'étape aboutit (elem_look.cueOf) :
// copeaux, éclats, étincelles de vfx3d + poussière d'ici. Pools fixes, 0 allocation par image, 0 aléa (suites de Weyl).
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { spawnParticles } from './vfx3d.js';
import { loadAsset } from './asset_manifest.js';
import { groundSmooth } from './loco.js';
import { windVec } from './elem_phys.js';
import { windLevel, wadeDepth, cueOf, LOOK } from './elem_look.js';
import { getNpc } from './state.js';

const PUFF = 48, RING = 24, WIND = [16, 28, 40], ASH = 4, N = {};
// type -> [image de départ, images, teinte, vie (s), taille (m), montée (m/s), gravité]
const PK = { smoke: [0, 8, 0, 3.2, 0.9, 0.5, 0], dust: [8, 4, 1, 1.4, 0.7, 0.25, 0], steam: [12, 4, 2, 1.1, 0.85, 2.0, 0], drop: [12, 4, 3, 0.7, 0.14, 2.2, 9.8] };
const CHIPS = { wood_chips: 'wood_chips', stone_chips: 'stone_chips', ore_sparks: 'forge_sparks' }; // éclats de vfx3d ; soil_clods, leaf_shreds, ash : poussière d'ici
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const PUFF_VS = `attribute vec4 aQ; varying vec4 vQ; varying vec2 vUv;
void main() { vQ = aQ; vUv = uv; vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * c; }`;
const PUFF_FS = `uniform sampler2D uAtlas; uniform float uNightFactor, uOn; uniform vec3 uTint[4]; varying vec4 vQ; varying vec2 vUv;
void main() { float idx = clamp(floor(vQ.x), 0., 15.); vec2 cell = vec2(mod(idx, 4.), 3. - floor(idx / 4.));
  vec4 t = texture2D(uAtlas, (cell + .03125 + vUv * .9375) * .25); float r = length(vUv - .5) * 2.;
  vec3 tint = vQ.z < .5 ? uTint[0] : vQ.z < 1.5 ? uTint[1] : vQ.z < 2.5 ? uTint[2] : uTint[3];
  float a = mix(smoothstep(1., .2, r) * .45, t.a, uOn) * vQ.y; if (a < .01) discard;
  gl_FragColor = vec4(mix(tint, t.rgb * mix(vec3(1.), tint * 1.3, step(2.5, vQ.z)), uOn) * mix(1., .48, uNightFactor), a); }`;
const RING_VS = `attribute vec2 aR; varying vec2 vR; varying vec2 vUv; void main() { vR = aR; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
const RING_FS = `uniform float uNightFactor; varying vec2 vR; varying vec2 vUv;
void main() { float r = length(vUv - .5) * 2., a = (smoothstep(.09, 0., abs(r - vR.x)) + smoothstep(.06, 0., abs(r - vR.x * .55)) * .5) * (1. - vR.x) * vR.y;
  if (a < .01) discard; gl_FragColor = vec4(vec3(.78, .84, .86) * mix(1., .5, uNightFactor), a * .55); }`;
const WIND_VS = `attribute vec4 aW; uniform float uTime, uWk; uniform vec2 uWindVec; varying vec2 vUv; varying float vF;
void main() { float life = fract(uTime * (.28 + aW.w * .22) + aW.w * 7.31), spd = length(uWindVec); vec2 dir = normalize(uWindVec + vec2(1e-4, 0.));
  float run = life * (4. + spd * 6.), len = (1.4 + spd * 1.6) * (.6 + .4 * sin(life * 3.14159));
  vec3 p = vec3(aW.x + dir.x * run, aW.y + sin(life * 6.2831 + aW.w * 12.) * .18, aW.z + dir.y * run) - vec3(dir.x, 0., dir.y) * position.x * len + vec3(-dir.y, 0., dir.x) * position.y * .22;
  vUv = uv; vF = sin(life * 3.14159) * uWk; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const WIND_FS = `uniform sampler2D uWindTex; uniform float uNightFactor; varying vec2 vUv; varying float vF;
void main() { vec4 t = texture2D(uWindTex, vUv); float a = t.a * vF * .52; if (a < .01) discard; gl_FragColor = vec4(t.rgb * mix(.88, .46, uNightFactor), a); }`;

function tex(url, srgb, onload) { // rien sous Node ; uOn passe à 1 au chargement
  const t = new THREE.Texture(); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (typeof Image !== 'undefined') { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; if (onload) onload(); }; img.onerror = () => {}; img.src = url; }
  return t;
}
function pool(geo, attr, size, vs, fs, U, n, order) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(attr, a);
  const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: U, transparent: true, depthWrite: false, blending: THREE.NormalBlending }), n);
  m.frustumCulled = false; m.renderOrder = order; _m.makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, _m);
  return [m, a];
}

export function createElemFx(ctx) {
  const G = GLOBAL_UNIFORMS, on = { value: 0 }, E = { ctx, t: 0, wk: 0, wadeT: 0, puffCur: 0, ringCur: 0, ashes: [], ashPool: [], ashCur: 0 };
  [E.puff, E.pA] = pool(new THREE.PlaneGeometry(1, 1), 'aQ', 4, PUFF_VS, PUFF_FS, { uAtlas: { value: tex('./textures/vfx_steam_dust_4x4.webp', true, () => { on.value = 1; }) }, uNightFactor: G.uNightFactor, uOn: on,
    uTint: { value: [0x3a3632, 0x8a7a64, 0xcfd6d8, 0xb8c8d0].map((c) => new THREE.Color(c)) } }, PUFF, 2);
  [E.ring, E.rA] = pool(new THREE.PlaneGeometry(1, 1), 'aR', 2, RING_VS, RING_FS, { uNightFactor: G.uNightFactor }, RING, 1);
  const wg = new THREE.PlaneGeometry(1, 1), wk = { value: 0 }, wa = new Float32Array(WIND[2] * 4);
  for (let i = 0; i < WIND[2]; i++) { const a = (i * 0.618034) % 1, b = (i * 0.754878) % 1; wa[i * 4] = (a - 0.5) * 36; wa[i * 4 + 1] = 0.4 + ((i * 0.5698) % 1) * 1.2; wa[i * 4 + 2] = (b - 0.5) * 36; wa[i * 4 + 3] = (i * 0.38197) % 1; }
  const ig = new THREE.InstancedBufferGeometry().copy(wg); ig.setAttribute('aW', new THREE.InstancedBufferAttribute(wa, 4)); ig.instanceCount = 0;
  E.wind = new THREE.Mesh(ig, new THREE.ShaderMaterial({ vertexShader: WIND_VS, fragmentShader: WIND_FS, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    uniforms: { uTime: G.uTime, uWindVec: G.uWindVec, uNightFactor: G.uNightFactor, uWk: wk, uWindTex: { value: tex('./textures/vfx_wind_streak.webp', true) } } }));
  E.wind.frustumCulled = false; E.wind.renderOrder = 2; E.wind.visible = false; E.wk = wk;
  E.pLife = new Float32Array(PUFF); E.pMax = new Float32Array(PUFF); E.pPos = new Float32Array(PUFF * 3); E.pVel = new Float32Array(PUFF * 4); E.pK = new Uint8Array(PUFF);
  E.rLife = new Float32Array(RING); E.rPos = new Float32Array(RING * 4);
  ctx.scene.add(E.puff, E.ring, E.wind); E.puff.userData.below = E.ring.userData.below = 1;
  loadAsset('prop_firepit_embers_ash').then((m) => { if (!m || m.userData.procedural) return; for (let i = 0; i < ASH; i++) { const o = i ? m.clone(true) : m; o.visible = false; ctx.scene.add(o); E.ashPool.push(o); } });
  ctx.elemFx = E;
  return E;
}

// Bouffées : kind = smoke | dust | steam | drop ; n bouffées réparties sur spread (m) autour de (x, y, z).
export function spawnPuff(E, kind, x, y, z, n = 6, spread = 0.4) {
  const P = PK[kind]; if (!E || !P) return 0;
  for (let k = 0; k < n; k++) {
    const i = E.puffCur++ % PUFF, a = (E.puffCur * 2.399) % 6.283, r = ((E.puffCur * 0.618) % 1) * spread, o = i * 3;
    E.pPos[o] = x + Math.cos(a) * r; E.pPos[o + 1] = y; E.pPos[o + 2] = z + Math.sin(a) * r;
    E.pVel[i * 4] = Math.cos(a) * (P[6] ? 1.4 : 0.25); E.pVel[i * 4 + 1] = P[5] * (0.6 + ((E.puffCur * 0.37) % 1) * 0.8); E.pVel[i * 4 + 2] = Math.sin(a) * (P[6] ? 1.4 : 0.25); E.pVel[i * 4 + 3] = P[6];
    E.pMax[i] = E.pLife[i] = P[3] * (0.8 + (k % 3) * 0.15); E.pK[i] = kind === 'smoke' ? 0 : kind === 'dust' ? 1 : kind === 'steam' ? 2 : 3;
  }
  return n;
}
spawnPuff.ring = (E, x, y, z, size = 1.2) => { // rond qui s'élargit à la surface de l'eau
  if (!E) return; const i = E.ringCur++ % RING; E.rLife[i] = 1; E.rPos[i * 4] = x; E.rPos[i * 4 + 1] = y + 0.02; E.rPos[i * 4 + 2] = z; E.rPos[i * 4 + 3] = size;
};

function ashAt(E, x, y, z) { // cendres d'un feu mort : restent LOOK.ashMin minutes de jeu (secondes réelles), 4 au plus
  const i = E.ashCur++ % ASH; E.ashes[i] = [x, y, z, LOOK.ashMin];
}

const cell = (ctx, x, y) => (ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0);
export function feedElemFx(app, ev) {
  const ctx = app.ctx, E = ctx && ctx.elemFx, s = app.state; if (!E || !ev) return 0;
  let k = 0;
  for (const e of ev) {
    if (e.t === 'camp_take') { ashAt(E, e.x * 2, cell(ctx, e.x, e.y), e.y * 2); spawnPuff(E, 'smoke', e.x * 2, cell(ctx, e.x, e.y) + 0.3, e.y * 2, 4, 0.3); k++; continue; }
    if (e.t === 'hearth') { const x = e.x * 2, z = e.y * 2, y = cell(ctx, e.x, e.y); if (e.k === 'feed') spawnParticles(ctx.vfx, 'forge_sparks', x, y + 0.5, z, 10, 0.35, 1.5); else spawnPuff(E, 'smoke', x, y + 0.4, z, 5, 0.3); k++; continue; } // bois remis : gerbe d'étincelles ; rallumé : première fumée
    if (e.t !== 'fire_out' && e.t !== 'work_stage' && e.t !== 'work_stop') continue;
    const c = cueOf(e, s, e.t === 'work_stop' ? E.last && E.last[e.idx] : ''); if (e.t === 'work_stage') (E.last || (E.last = {}))[e.idx] = e.stage;
    if (!c || !c.fx) continue;
    const x = e.x * 2, z = e.y * 2, y = cell(ctx, e.x, e.y) + c.y;
    if (e.t === 'fire_out') { if (!e.camp) ashAt(E, x, y - c.y, z); spawnPuff(E, c.fx === 'steam' ? 'steam' : 'smoke', x, y, z, c.n, 0.35); }
    else { if (CHIPS[c.fx]) spawnParticles(ctx.vfx, CHIPS[c.fx], x, y, z, c.n, 0.6, 1.6); spawnPuff(E, 'dust', x, y - c.y + 0.15, z, c.fx === 'ore_sparks' ? 2 : 4, 0.5); }
    k++;
  }
  return k;
}

function wadeOne(m, id) { // un être qui avance dans l'eau : rond + gouttes à chaque pas (0,3 s)
  const E = wadeOne.E, s = wadeOne.s, f = E.ctx.focus, u = m.userData;
  if (!m.visible || Math.abs(m.position.x - f.x) + Math.abs(m.position.z - f.z) > 22) return;
  const dx = m.position.x - (u.wadeX ?? m.position.x), dz = m.position.z - (u.wadeZ ?? m.position.z); u.wadeX = m.position.x; u.wadeZ = m.position.z;
  if (dx * dx + dz * dz < 0.01) return;
  const d = wadeDepth(s, id - 1); if (!d) return;
  const w = E.ctx.wmap && m.position.x > -2048 ? groundSmooth.cell(E.ctx.wmap, Math.round(m.position.x / 2), Math.round(m.position.z / 2)) : NaN, y = w === w ? w : m.position.y + Math.min(d, 1); // à la surface (sous terre, l'eau des égouts : les pieds au fond, drain_water.js)
  spawnPuff.ring(E, m.position.x, y, m.position.z, 0.9 + d * 1.2); spawnPuff(E, 'drop', m.position.x, y, m.position.z, d >= LOOK.wadeStep ? 3 : 2, 0.25);
}

export function stepElemFx(E, dt, s) {
  if (!E) return;
  const ctx = E.ctx, f = ctx.focus;
  for (let i = 0; i < PUFF; i++) { // bouffées
    if (E.pLife[i] <= 0) continue;
    E.pLife[i] -= dt; const o = i * 3, v = i * 4, P = E.pK[i], l = Math.max(0, E.pLife[i] / E.pMax[i]);
    E.pVel[v + 1] -= E.pVel[v + 3] * dt; if (!E.pVel[v + 3]) { E.pVel[v] *= 1 - dt * 0.6; E.pVel[v + 2] *= 1 - dt * 0.6; }
    E.pPos[o] += (E.pVel[v] + GLOBAL_UNIFORMS.uWindVec.value.x * (P < 3 ? 0.6 : 0)) * dt; E.pPos[o + 1] += E.pVel[v + 1] * dt; E.pPos[o + 2] += (E.pVel[v + 2] + GLOBAL_UNIFORMS.uWindVec.value.y * (P < 3 ? 0.6 : 0)) * dt;
    const K = P === 0 ? PK.smoke : P === 1 ? PK.dust : P === 2 ? PK.steam : PK.drop, sz = l > 0 ? K[4] * (P === 3 ? 1 : 0.6 + (1 - l) * 1.1) : 0;
    _m.compose(_p.set(E.pPos[o], E.pPos[o + 1], E.pPos[o + 2]), _q.identity(), _s.set(sz, sz, sz)); E.puff.setMatrixAt(i, _m);
    E.pA.setXYZW(i, K[0] + Math.min(K[1] - 1, Math.floor((1 - l) * K[1])), Math.min(1, l * 3) * (P === 0 ? 0.75 : 0.85), P, 0);
  }
  E.puff.instanceMatrix.needsUpdate = E.pA.needsUpdate = true;
  for (let i = 0; i < RING; i++) { // ronds
    if (E.rLife[i] <= 0) continue;
    E.rLife[i] -= dt * 1.1; const o = i * 4, t = 1 - Math.max(0, E.rLife[i]), sz = E.rLife[i] > 0 ? E.rPos[o + 3] : 0;
    _m.compose(_p.set(E.rPos[o], E.rPos[o + 1], E.rPos[o + 2]), _flat, _s.set(sz, sz, sz)); E.ring.setMatrixAt(i, _m); E.rA.setXY(i, t, 1);
  }
  E.ring.instanceMatrix.needsUpdate = E.rA.needsUpdate = true;
  if (s && s.grid && s.playerIdx >= 0) { // vent du moteur à la case du héros : traînées dès 0,18, plus nombreuses quand il forcit
    const p = getNpc(s, s.playerIdx, N), lv = windLevel(windVec(s, p.gridX, p.gridY).speed);
    E.wk.value += (Math.min(1, Math.max(0, (lv - 0.18) / 0.4)) - E.wk.value) * Math.min(1, dt * 0.8);
    E.wind.visible = E.wk.value > 0.01; E.wind.geometry.instanceCount = WIND[Math.min(ctx.tier | 0, lv < 0.4 ? 0 : lv < 0.7 ? 1 : 2)];
    E.wind.position.set(f.x, f.y - 0.9, f.z);
    if ((E.wadeT += dt) > 0.3 && ctx.entityMeshes) { E.wadeT = 0; wadeOne.E = E; wadeOne.s = s; ctx.entityMeshes.forEach(wadeOne); }
  }
  const na = Math.min(ctx.ashCount | 0, E.ashPool.length), A = ctx.ashes; // feux de camp morts (hearth.js, render3d) : leurs cendres restent
  for (let i = 0; i < E.ashPool.length; i++) { // cendres
    const o = E.ashPool[i]; if (i < na) { o.visible = true; o.position.set(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); o.scale.setScalar(1); continue; }
    const a = E.ashes[i - na]; if (!a || a[3] <= 0) { o.visible = false; continue; }
    a[3] -= dt; o.visible = true; o.position.set(a[0], a[1], a[2]); const k = Math.min(1, a[3] / 30); o.scale.setScalar(0.6 + 0.4 * k);
  }
}
