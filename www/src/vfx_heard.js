// www/src/vfx_heard.js — Ce que le héros entend se voit (idée et shader de Grok, adaptés) : une onde discrète au sol à la source du bruit,
// en pointillés quand le son traverse un mur, et un arc aux pieds du héros, tourné vers la source, quand elle est cachée (derrière un mur,
// hors de l'écran). Teinte selon la famille (heard.js) : ivoire pour les pas et les gestes, rouge sombre pour le danger, or pâle pour les
// voix. Branché sur audio_space.spatialIn (spatialIn.heard) : distance, murs et vent sont ceux du son réellement joué. Zéro allocation par
// image : 24 ondes en deux InstancedMesh (le second voit à travers les murs), masqués quand rien ne sonne. Seulement accroupi ou allongé
// (Guigui, 01/01) ; debout, même traqué, rien ne se montre, le son seul dit le monde. Réglage « Ondes sonores » (s.settings.waves).
import * as THREE from '../vendor/three.module.min.js';
import { groundMatrix } from './gfx_terrain.js';
import { spatialIn } from './audio_space.js';
import { HEARD, heardRange, heardStrength, heardShown } from './heard.js';
import { getNpc } from './state.js';

const POOL = 24, WALL = 8, NA = POOL - WALL, KEYS = 32, ARC = 4, N = {}; // ARC : diamètre de l'arc (m), au-delà de l'anneau du héros
// Cases 0..15 : ondes et arcs, cachés par le décor ; 16..23 : ondes derrière un mur, vues au travers (comme les silhouettes X-Ray).
const COLS = [[0.86, 0.8, 0.66], [0.9, 0.26, 0.18], [0.98, 0.84, 0.46]]; // pas et gestes, danger, voix
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// aP = (t 0..1, mode 0 onde au sol / 1 arc aux pieds du héros, occlusion 0..1, force). Aucun commentaire dans le texte des shaders.
const VS = `attribute vec4 aP; attribute vec4 aC; varying vec4 vP; varying vec4 vC; varying vec2 vUv;
void main() { vP = aP; vC = aC; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
const FS = `varying vec4 vP; varying vec4 vC; varying vec2 vUv;
float band(float x, float w) { return 1. - smoothstep(0., w, abs(x)); }
void main() {
  float t = vP.x; if (t <= 0. || t >= 1.) discard;
  vec2 d = (vUv - .5) * 2.; float r = length(d); if (r > 1.) discard;
  float fade = (1. - t) * sqrt(1. - t) * (.45 + .55 * vP.w), a;
  if (vP.y < .5) {
    float r1 = .16 + t * .78, r2 = max(.05, .16 + (t - .2) * .78);
    float w1 = band(r - r1, .05) + .35 * band(r - r1, .16), w2 = (band(r - r2, .04) + .25 * band(r - r2, .12)) * step(.2, t) * .6;
    float dash = vP.z > ${HEARD.occ.toFixed(2)} ? .1 + .9 * step(0., sin(atan(d.y, d.x) * 12.)) : 1.;
    a = (w1 + w2) * dash * fade;
  } else {
    float ang = atan(d.x, -d.y), ra = .7 + t * .2;
    a = (1. - smoothstep(.22, .5, abs(ang))) * (band(r - ra, .06) + .4 * band(r - ra, .16)) * fade * (1. + .5 * vP.z);
  }
  a = min(a, .9); if (a < .01) discard;
  gl_FragColor = vec4(vC.rgb * 1.15, a);
}`;

function mkSet(ctx, n, xray) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const pA = mk(), cA = mk(); geo.setAttribute('aP', pA); geo.setAttribute('aC', cA);
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: !xray, polygonOffset: true, polygonOffsetFactor: -5 });
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.name = xray ? 'heard_wall' : 'heard';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = xray ? 3 : 2; mesh.visible = false;
  _m.makeScale(0, 0, 0); for (let i = 0; i < n; i++) mesh.setMatrixAt(i, _m);
  mesh.userData.below = 1; if (ctx.scene) ctx.scene.add(mesh);
  return { mesh, pA, cA, live: 0 };
}
const setOf = (e, i) => e.sets[i < NA ? 0 : 1], li = (i) => (i < NA ? i : i - NA);

export function createHeardVfx(ctx) {
  const A = mkSet(ctx, NA, false), B = mkSet(ctx, WALL, true);
  const e = ctx.heardVfx = { ctx, sets: [A, B], mesh: A.mesh, pA: A.pA, cA: A.cA, on: true, set: true, ts: 0, cur: 0, curW: 0, live: 0, now: 0, t: 0, range: HEARD.far, budget: HEARD.rate, hero: false, hx: 0, hy: 0, hz: 0,
    age: new Float32Array(POOL).fill(-1), dur: new Float32Array(POOL), mode: new Uint8Array(POOL), kind: new Uint8Array(POOL), occ: new Float32Array(POOL), str: new Float32Array(POOL),
    sx: new Float32Array(POOL), sz: new Float32Array(POOL), size: new Float32Array(POOL), key: new Int32Array(KEYS).fill(-1), at: new Float64Array(KEYS), kc: 0 };
  spatialIn.heard = (x, z, lx, lz, vol, occ, kind) => onSoundHeard(e, x, z, lx, lz, vol, occ, kind);
  return e;
}

const yawTo = (e, i) => Math.atan2(e.sx[i] - e.hx, e.sz[i] - e.hz);
function place(e, i) { // onde : couchée sur le sol à la source ; arc : aux pieds du héros, pointe vers la source
  const arc = e.mode[i] === 1, x = arc ? e.hx : e.sx[i], z = arc ? e.hz : e.sz[i], yaw = arc ? yawTo(e, i) : 0;
  if (e.ctx.hmap) groundMatrix(e.ctx, _m, x, z, 0.06, yaw, e.size[i]);
  else _m.compose(_p.set(x, 0.06, z), _q.setFromAxisAngle(_up, yaw), _s.set(e.size[i], 1, e.size[i]));
  setOf(e, i).mesh.setMatrixAt(li(i), _m);
}

function push(e, mode, x, z, size, dur, occ, str, kind) {
  const wall = mode === 0 && occ >= HEARD.occ, i = wall ? NA + e.curW : e.cur, c = COLS[kind], S = setOf(e, i), j = li(i);
  if (wall) e.curW = (e.curW + 1) % WALL; else e.cur = (i + 1) % NA;
  if (e.age[i] < 0) { e.live++; S.live++; }
  e.age[i] = 0; e.dur[i] = dur; e.mode[i] = mode; e.kind[i] = kind; e.occ[i] = occ; e.str[i] = str; e.sx[i] = x; e.sz[i] = z; e.size[i] = size;
  place(e, i); S.pA.setXYZW(j, 0.001, mode, occ, str); S.cA.setXYZW(j, c[0], c[1], c[2], 1);
  S.mesh.instanceMatrix.needsUpdate = S.pA.needsUpdate = S.cA.needsUpdate = true; S.mesh.visible = true;
}

// La source est-elle cachée au joueur ? Derrière un mur, ou hors de l'écran (sans caméra : au-delà de HEARD.arc mètres).
function hidden(e, x, z, d, occ) {
  if (occ >= HEARD.occ) return true;
  const cam = e.ctx.camera; if (!cam || !cam.isCamera) return d >= HEARD.arc;
  _p.set(x, e.hy, z).project(cam); return _p.z > 1 || Math.abs(_p.x) > 0.92 || Math.abs(_p.y) > 0.9;
}

// Un son spatialisé vient d'être joué en (x, z) : vol = volume effectif (murs, vent), occ = murs traversés 0..1, kind = famille (heard.js).
// (lx, lz) : l'oreille du moteur son, seulement si le corps du héros n'est pas encore dessiné. Rend le nombre d'ondes posées (0, 1 ou 2).
export function onSoundHeard(e, x, z, lx, lz, vol, occ = 0, kind = 0) {
  if (!e || !e.on || !(kind >= 0 && kind <= 2) || (e.budget < 1 && kind !== 1)) return 0;
  if (!e.hero) { e.hx = lx; e.hz = lz; }
  const d = Math.hypot(x - e.hx, z - e.hz), str = heardStrength(vol, d, e.range);
  if (!str) return 0;
  const key = ((Math.round(x * 0.25) & 0x3ff) << 12) | ((Math.round(z * 0.25) & 0x3ff) << 2) | kind; // même source à 4 m près
  let j = -1; for (let k = 0; k < KEYS; k++) if (e.key[k] === key) { j = k; break; }
  if (j >= 0 && e.now - e.at[j] < HEARD.gap[kind]) return 0;
  if (j < 0) { j = e.kc; e.kc = (j + 1) % KEYS; e.key[j] = key; }
  e.at[j] = e.now; e.budget = Math.max(-2, e.budget - 1);
  push(e, 0, x, z, Math.min(4.8, 1.6 + vol * 2.2 + (kind === 1 ? 0.9 : 0)), kind === 1 ? 0.95 : kind === 2 ? 0.8 : 0.72, occ, str, kind);
  if ((kind === 0 && d >= HEARD.arc) || !hidden(e, x, z, d, occ)) return 1; // un pas lointain et caché ne dit rien ; une source en vue a son onde
  const yaw = Math.atan2(x - e.hx, z - e.hz);
  for (let i = 0; i < POOL; i++) if (e.age[i] >= 0 && e.mode[i] === 1 && e.kind[i] === kind) { // même direction, même famille : l'arc déjà là se ravive
    let da = Math.abs(yawTo(e, i) - yaw); if (da > Math.PI) da = 2 * Math.PI - da;
    if (da < 0.4) { e.age[i] = 0; e.sx[i] = x; e.sz[i] = z; e.str[i] = Math.max(e.str[i], str); e.pA.setW(i, e.str[i]); return 1; } // un arc est toujours dans le premier lot
  }
  push(e, 1, x, z, ARC, 0.85, occ, Math.min(0.9, str * 1.25), kind);
  return 2;
}

// Chaque image : âge des ondes, arcs qui suivent le héros, portée de son oreille (1 fois par seconde), posture (4 fois), réglage « Ondes sonores »
// (coupé : tout s'efface ; le héros se relève : plus d'onde nouvelle, les dernières finissent de s'étendre).
export function stepHeardVfx(e, dt, s) {
  if (!e) return;
  e.now += dt; e.budget = Math.min(HEARD.rate, e.budget + dt * HEARD.rate);
  if (s) {
    e.set = !s.settings || s.settings.waves !== false;
    if ((e.t -= dt) <= 0) { e.t = 1; e.range = heardRange(s); }
    if ((e.ts -= dt) <= 0) { e.ts = 0.25; e.shown = heardShown(s) && (getNpc(s, s.playerIdx, N).posture | 0) % 3 > 0; }
    e.on = e.set && e.shown;
    const m = s.playerIdx >= 0 && e.ctx.entityMeshes ? e.ctx.entityMeshes.get(getNpc(s, s.playerIdx, N).entityId) : null;
    e.hero = !!m; if (m) { e.hx = m.position.x; e.hy = m.position.y; e.hz = m.position.z; }
  }
  if (!e.live) return;
  for (let i = 0; i < POOL; i++) {
    if (e.age[i] < 0) continue;
    const t = (e.age[i] += dt) / e.dur[i], S = setOf(e, i), j = li(i);
    if (t >= 1 || !e.set) { e.age[i] = -1; e.live--; S.live--; S.pA.setXYZW(j, 0, 0, 0, 0); _m.makeScale(0, 0, 0); S.mesh.setMatrixAt(j, _m); S.mesh.instanceMatrix.needsUpdate = true; }
    else { S.pA.setX(j, t); if (e.mode[i] === 1 && e.hero) { place(e, i); S.mesh.instanceMatrix.needsUpdate = true; } }
    S.pA.needsUpdate = true;
  }
  for (const S of e.sets) S.mesh.visible = S.live > 0;
}
