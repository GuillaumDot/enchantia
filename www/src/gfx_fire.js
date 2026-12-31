// www/src/gfx_fire.js — Feux vivants : flammes procédurales, braises, fumée (2 draw calls, 0 allocation par frame).
// Émetteurs = feux de camp posés (ctx.fires, modèle campfire_01 à la place du cube) + décors allumés (campfire_01, torch_wall, brazier_ruin).
// Les décors allumés sont ajoutés à ctx.fires (après ctx.fireBase) : lumière vacillante (gfx_lighting), braises (gfx_atmos), crépitements (audio).
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { loadAsset } from './asset_manifest.js';
import { fireState } from './elem_phys.js';
import { fireLife } from './elem_look.js';
import { groundSmooth } from './loco.js';

const EM = 8, PER = [5, 16, 7, 1]; // émetteurs max ; flammes, braises, fumée, halo par émetteur
export const FIRE_ANCHORS = Object.freeze({ // point d'émission glTF (RAPPORT_ENV §9) + échelle de flamme
  campfire_01: [0, 0.3, 0, 1], torch_wall: [0, 0.64, 0.4, 0.42], brazier_ruin: [0.02, 1.35, 0, 0.8], prop_brazier: [0, 1.02, 0, 0.7],
  prop_lantern: [0, 0.8, 0, 0, 0.6], int_candelabra: [0, 1.7, 0, 0, 0.5] // 5e valeur : lueur calme, sans flamme dessinée (force, en part d'un feu) : lumière légère (flame_light.pickGlows)
}); // tout décor qui éclaire dans les règles (light.js STATIC) éclaire ici : un test l'impose

const VS = `uniform float uTime; uniform vec4 uEm[${EM}]; uniform float uLife[${EM}]; uniform vec2 uWindVec; attribute vec2 aC; attribute vec3 aD;
varying vec2 vUv; varying float vK, vT, vS, vL;
float h(float n) { return fract(sin(n * 91.7) * 43758.5453); }
void main() {
  vec4 em = uEm[int(aD.x)]; float sd = aD.y, k = aD.z, sc = em.w, t = 0., lf = uLife[int(aD.x)]; vUv = aC * .5 + .5; vK = k; vS = sd; vL = lf;
  if (sc <= 0. || (k < .5 && lf < .08) || (k > .5 && k < 1.5 && sd > smoothstep(.02, .6, lf)) || (k > 1.5 && lf <= .01)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 c = em.xyz; vec2 sz;
  if (k < .5) { // langue de flamme : base fixe, hauteur qui respire
    float fl = .82 + .1 * sin(uTime * (7. + sd * 6.) + sd * 30.) + .08 * sin(uTime * 17.3 + sd * 11.);
    c.x += (sd - .5) * .34 * sc; c.z += (h(sd * 3.) - .5) * .3 * sc;
    sz = vec2(.58 + h(sd * 5.) * .28, .92 + sd * .75) * sc * vec2(pow(lf, .45), fl * pow(lf, .65)); c.y += sz.y * .5 - .1 * sc;
  } else if (k < 1.5) { // braise : monte en spirale, dérive au vent
    t = fract(uTime * (.22 + sd * .3) + h(sd * 7.)); float a = sd * 40. + t * 5.;
    c += vec3(sin(a) * .3 * t + uWindVec.x * t * 1.8 + (h(sd * 5.) - .5) * .35, .15 + t * 2.8, cos(a * 1.3) * .3 * t + uWindVec.y * t * 1.8 + (h(sd * 9.) - .5) * .35) * sc;
    sz = vec2(.06 * (1. - t * .5)) * max(sc, .6);
  } else if (k > 2.5) { // halo : l'air éclairé autour de la flamme (pluie, brume, fumée), tiré vers l'œil pour ne pas se couper au sol
    c.y += .35 * sc; sz = vec2(4.2 * sc * (.6 + .4 * lf) * (1. + .05 * sin(uTime * 6.1 + sd * 9.)));
  } else { // fumée : grossit, ralentit, part avec le vent
    t = fract(uTime * (.06 + sd * .05) + h(sd * 11.));
    c += vec3(uWindVec.x * t * 5. + sin(t * 3. + sd * 9.) * .3, .7 + t * 3.6, uWindVec.y * t * 5. + cos(t * 2. + sd * 5.) * .3) * sc;
    sz = vec2(.45 + t * 1.7) * sc;
  }
  vT = t; vec4 v = viewMatrix * vec4(c, 1.); v.xy += aC * sz * .5; if (k > 2.5) v.z += min(sz.x * .3, -v.z * .5); gl_Position = projectionMatrix * v;
}`;
const NOISE = `float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return vn(p) * .55 + vn(p * 2.1 + 3.7) * .3 + vn(p * 4.3 + 7.1) * .15; }`;
const FS_ADD = `uniform float uTime, uFireOn, uNightFactor; uniform sampler2D uFireAtlas; varying vec2 vUv; varying float vK, vT, vS, vL; ${NOISE}
void main() {
  if (vK < .5) {
    vec2 p = vec2(vUv.x * 2. - 1., vUv.y);
    float n = fbm(vec2(p.x * 2.2 + vS * 13., p.y * 2.6 - uTime * 3.4 - vS * 5.));
    float w = mix(.8, .04, pow(p.y, .75)), x = abs(p.x + (n - .5) * .8 * p.y);
    float body = smoothstep(w, w * .3, x) * smoothstep(1., .4, p.y + (n - .5) * .55) * smoothstep(0., .1, p.y);
    float heat = body * (1. - p.y * .75) * (.75 + n * .5);
    vec3 col = mix(vec3(.55, .07, .01), vec3(1., .42, .07), smoothstep(.05, .45, heat));
    col = mix(col, vec3(1., .86, .5), smoothstep(.5, .9, heat));
    vec3 fc = col * body * 1.25;
    if (uFireOn > .5) { float idx = mod(floor(mod(uTime * mix(2.5, 9., vL) + vS * 6., 4.)) + floor((1. - vL) * 2.), 6.); vec2 cl = vec2(mod(idx, 4.), 3. - floor(idx / 4.));
      vec4 tx = texture2D(uFireAtlas, (cl + .03125 + vUv * .9375) * .25); fc = mix(fc, tx.rgb * tx.a * 1.35 * (.86 + .14 * sin(uTime * 11. + vS * 29.)), .5); }
    gl_FragColor = vec4(fc, 1.);
  } else if (vK > 2.5) {
    float d = length(vUv - .5) * 2., g = exp(-d * d * 5.5) * smoothstep(1., .55, d);
    gl_FragColor = vec4(vec3(1., .5, .17) * g * (.05 + .13 * uNightFactor) * vL * (.92 + .08 * sin(uTime * 9.3 + vS * 31.)), 1.);
  } else {
    float d = length(vUv - .5) * 2., a = smoothstep(1., 0., d) * (1. - vT) * (.55 + .45 * sin(uTime * 19. + vS * 50.));
    gl_FragColor = vec4(mix(vec3(1., .75, .35), vec3(.9, .2, .04), vT) * a * 1.6, 1.);
  }
}`;
const FS_SMOKE = `uniform float uTime, uNightFactor; varying vec2 vUv; varying float vK, vT, vS, vL; ${NOISE}
void main() {
  float d = length(vUv - .5) * 2., n = fbm(vUv * 3. + vS * 7. + uTime * .15);
  float a = smoothstep(1., .15, d + (n - .5) * .6) * smoothstep(0., .18, vT) * (1. - vT) * .26 * (vL < .35 ? .24 + .34 * sin(3.14159 * vL / .35) : .24 + .18 * vL) / .42;
  vec3 col = mix(vec3(.2, .18, .16), vec3(.36, .34, .32), vT) * mix(1., .4, uNightFactor);
  gl_FragColor = vec4(col, a);
}`;

function quads(kinds) { // une géométrie fusionnée : 4 sommets par particule, attributs (coin, [émetteur, graine, type])
  let n = 0; for (const [, c] of kinds) n += c * EM;
  const C = new Float32Array(n * 8), D = new Float32Array(n * 12), I = new Uint16Array(n * 6), P = new Float32Array(n * 12);
  let q = 0;
  for (let e = 0; e < EM; e++) for (const [k, cnt] of kinds) for (let j = 0; j < cnt; j++, q++) {
    const sd = ((j * 0.618034 + e * 0.29 + k * 0.13) % 1), cs = [-1, -1, 1, -1, 1, 1, -1, 1];
    for (let v = 0; v < 4; v++) { C[q * 8 + v * 2] = cs[v * 2]; C[q * 8 + v * 2 + 1] = cs[v * 2 + 1]; D.set([e, sd, k], q * 12 + v * 3); }
    I.set([0, 1, 2, 0, 2, 3].map((i) => i + q * 4), q * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 2));
  g.setAttribute('aD', new THREE.BufferAttribute(D, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
function layer(geo, fs, U, add, order) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: U, transparent: true, depthWrite: false,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.frustumCulled = false; m.renderOrder = order; m.name = add ? 'FireFlames' : 'FireSmoke';
  return m;
}
function procLogs() { // repli si campfire_01.glb absent : 3 bûches croisées + cercle de pierres
  const o = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.9 }), rock = new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.95 });
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 6), wood); l.rotation.set(Math.PI / 2 - 0.35, i * 2.09, 0, 'YXZ'); l.position.y = 0.16; o.add(l); }
  for (let i = 0; i < 8; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rock); r.position.set(Math.cos(i * 0.785) * 0.55, 0.06, Math.sin(i * 0.785) * 0.55); o.add(r); }
  return o;
}

function texOf(url, onload) { // flipbook du feu, lit de braises (rien sous Node)
  const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (typeof Image !== 'undefined') { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; if (onload) onload(); }; img.onerror = () => {}; img.src = url; }
  return t;
}
function emberize(o, tex) { // foyer v22.2 : les braises du modèle prennent la texture braises -> cendres, leur lueur suit la vie du feu
  o.traverse((c) => { if (c.isMesh) { c.castShadow = true; if (c.material && /ember/.test(c.material.name || '')) { c.material = c.material.clone(); c.material.map = c.material.emissiveMap = tex; c.material.needsUpdate = true; o.userData.ember = c.material; } } });
  return o;
}

export function createFire(ctx) {
  const em = Array.from({ length: EM }, () => new THREE.Vector4(0, -99, 0, 0)), G = GLOBAL_UNIFORMS, on = { value: 0 };
  const U = { uTime: G.uTime, uWindVec: G.uWindVec, uNightFactor: G.uNightFactor, uEm: { value: em }, uLife: { value: new Float32Array(EM).fill(1) }, uFireOn: on,
    uFireAtlas: { value: texOf('./textures/vfx_fire_lifecycle_4x4.webp', () => { on.value = 1; }) } };
  const flames = layer(quads([[3, PER[3]], [0, PER[0]], [1, PER[1]]]), FS_ADD, U, true, 3), smoke = layer(quads([[2, PER[2]]]), FS_SMOKE, U, false, 2);
  ctx.scene.add(smoke, flames); smoke.userData.below = flames.userData.below = 1;
  const sp = []; for (const a of ctx.setPieces || []) { const k = a.userData.key, an = FIRE_ANCHORS[k]; if (an) sp.push({ a, an }); }
  const F = { em, life: U.uLife.value, flames, smoke, sp, pool: [], cand: new Float32Array(64 * 6), used: new Uint8Array(64), nc: 0, ember: texOf('./textures/tex_ember_ash_albedo.webp') };
  const fill = (m) => { for (let i = 0; i < EM; i++) { const o = m && !m.userData.procedural ? (i ? m.clone(true) : m) : procLogs(); o.visible = false; emberize(o, F.ember); ctx.scene.add(o); F.pool.push(o); } };
  loadAsset('prop_firepit_active').then((m) => (m && !m.userData.procedural ? fill(m) : loadAsset('campfire_01').then(fill))); // foyer v22.2, sinon l'ancien modèle, sinon les bûches
  ctx.fireFx = F; F.anchors = FIRE_ANCHORS;
  return F;
}

const lifeAt = (s, wx, wz) => { const f = s ? fireState(s, Math.round(wx / 2), Math.round(wz / 2)) : null; return f ? fireLife(f) : 1; }; // feu de camp : vif, sauf si le moteur (elem_phys) y tient un feu qui baisse
const ELEM = { F: null, f: null, h: null, n: 0, base: 0 };
function elemOne(f) { // feux du moteur hors des feux de camp (herbe, broussailles) : flammes seules, à leur vie
  const E = ELEM, C = E.F.cand, x = f.x * 2, z = f.y * 2; if (E.n >= 64 || f.fuel <= 0) return;
  for (let j = 0; j < E.base; j++) if (Math.abs(C[j * 6] - x) < 1 && Math.abs(C[j * 6 + 2] - z) < 1) return;
  const dx = x - E.f.x, dz = z - E.f.z; if (dx * dx + dz * dz > 3025) return;
  const o = E.n++ * 6; C[o] = x; C[o + 1] = (E.h ? groundSmooth.cell(E.h, f.x, f.y) : E.f.y - 0.9) + 0.25; C[o + 2] = z; C[o + 3] = 0.8; C[o + 4] = 0; C[o + 5] = fireLife(f);
}

export function stepFire(ctx) { // après updateSetPieces (Y des décors résolu) ; 8 feux les plus proches de la caméra
  const F = ctx.fireFx; if (!F) return 0;
  const f = ctx.focus, fires = ctx.fires, base = ctx.fireBase | 0, C = F.cand, s = ctx.state;
  const W = ctx.twin && ctx.twin.on ? null : ctx.below, off = (x, z) => W && !(x > W.x0 && x < W.x1 && z > W.z0 && z < W.z1); let n = 0, fc = base, gc = 0; const G = ctx.glows || (ctx.glows = new Float32Array(128 * 4)); // à la cave : aucun feu du dehors
  for (let j = 0; j < base && n < 64; j++, n++) { C[n * 6] = fires[j * 3]; C[n * 6 + 1] = fires[j * 3 + 1] - 0.2; C[n * 6 + 2] = fires[j * 3 + 2]; C[n * 6 + 3] = 1; C[n * 6 + 4] = 1; C[n * 6 + 5] = lifeAt(s, fires[j * 3], fires[j * 3 + 2]); if (off(fires[j * 3], fires[j * 3 + 2])) C[n * 6 + 1] = -99; }
  const wf = s && s.wt && s.wt.fires; if (wf && wf.size) { ELEM.F = F; ELEM.f = f; ELEM.h = ctx.hmap; ELEM.n = n; ELEM.base = n; wf.forEach(elemOne); n = ELEM.n; }
  for (const q of F.sp) { // q.life : un feu qu'on a laissé mourir (foyer détruit : gfx_foyer.js) ; absent : plein feu
    if (n >= 64) break; const a = q.a, an = q.an, lf = q.life ?? 1;
    const r = a.rotation.y, cs = Math.cos(r), sn = Math.sin(r), x = a.position.x + an[0] * cs + an[2] * sn, z = a.position.z - an[0] * sn + an[2] * cs, y = a.position.y + an[1];
    if (off(x, z)) continue; if (an[4]) { const dx = x - f.x, dz = z - f.z; if (gc < 128 && y > -40 && dx * dx + dz * dz < (an[5] || 1024)) { G[gc * 4] = x; G[gc * 4 + 1] = y; G[gc * 4 + 2] = z; G[gc * 4 + 3] = an[4] * lf; gc++; } continue; }
    C[n * 6] = x; C[n * 6 + 1] = y; C[n * 6 + 2] = z; C[n * 6 + 3] = an[3]; C[n * 6 + 4] = 0; C[n * 6 + 5] = lf; n++;
    const dx = x - f.x, dz = z - f.z; // décors allumés proches -> lumière / braises / son
    if (lf > 0.2 && fc < 32 && dx * dx + dz * dz < 1600) { fires[fc * 3] = x; fires[fc * 3 + 1] = y + 0.2; fires[fc * 3 + 2] = z; fc++; }
  }
  const lp = ctx.lamps, lc = ctx.lampCount | 0; // torches portées, lanternes du guet, braseros des postes (night_fx.js) : flamme + lumière (sauf la torche du héros : gfx_lighting)
  for (let j = 0; j < lc && n < 64; j++, n++) {
    if (off(lp[j * 4], lp[j * 4 + 2])) { n--; continue; } C[n * 6] = lp[j * 4]; C[n * 6 + 1] = lp[j * 4 + 1]; C[n * 6 + 2] = lp[j * 4 + 2]; C[n * 6 + 3] = lp[j * 4 + 3]; C[n * 6 + 4] = 0; C[n * 6 + 5] = 1;
    if ((j || !ctx.lampHero) && fc < 32) { fires[fc * 3] = lp[j * 4]; fires[fc * 3 + 1] = lp[j * 4 + 1]; fires[fc * 3 + 2] = lp[j * 4 + 2]; fc++; }
  }
  ctx.fireCount = fc; ctx.glowCount = gc; F.nc = n;
  let pi = 0; F.used.fill(0); // sélection des EM plus proches (< 55 m)
  for (let i = 0; i < EM; i++) {
    let best = -1, bd = 3025;
    for (let j = 0; j < n; j++) { if (F.used[j]) continue; const dx = C[j * 6] - f.x, dz = C[j * 6 + 2] - f.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } }
    const e = F.em[i];
    if (best < 0) { e.set(0, -99, 0, 0); continue; }
    F.used[best] = 1; e.set(C[best * 6], C[best * 6 + 1], C[best * 6 + 2], C[best * 6 + 3]); F.life[i] = C[best * 6 + 5];
    if (C[best * 6 + 4] && pi < F.pool.length) { const o = F.pool[pi++], m = o.userData.ember; o.position.set(e.x, e.y - 0.3, e.z); o.visible = true; if (m) m.emissiveIntensity = 0.2 + 0.7 * F.life[i]; }
  }
  for (let i = pi; i < F.pool.length; i++) F.pool[i].visible = false;
  return n;
}
stepFire.anchors = FIRE_ANCHORS;
