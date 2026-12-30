// www/src/gfx_twin.js — La mine n'est pas un lieu à part : le dehors reste là quand on y entre (Three). Les galeries vivent sur des cases repliées
// (under.js), à 4096 m de leur vraie place ; ici, deux dessins de la même image se rejoignent. D'abord le dehors, vu d'une caméra décalée d'autant,
// avec sa lumière ; puis la galerie par-dessus, comme une colline ouverte en coupe, qui se découvre en rond autour du héros quand il entre. Plus il
// s'enfonce, plus le dehors s'éteint ; au loin il ne se dessine plus. Au passage, le corps, les siens et la caméra glissent d'un repère à
// l'autre sans qu'on le voie, et la différence de hauteur se rattrape en marchant (mv.lift, comme on monte sur un siège).
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { groundSmooth, stepLocomotion } from './loco.js';
import { GLOBAL_UNIFORMS as U0 } from './gfx_materials.js';
import { depthOf, surfX, underX } from './under.js';
import { mouthOf } from './mine_walk.js';
import { mineAt } from './mine_map.js';

const W = 4096, ON = 15, OFF = 18, NEAR = 2.5, FAR = 13, RUNG = 3.6, IRIS = 0.6, N = {}, P = {}, HID = [], A = new Float64Array(23); // cases ; RUNG : ce qu'on descend à l'échelle (m)
const ease = (k, dt) => 1 - Math.exp(-k * dt), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LEVEL = [0, 0, 0]; // hauteur vraie du zéro de chaque repère : le jour, l'étage 1, l'étage 2 (m)

// Hauteur du dehors au pas de la bouche, comptée depuis le sol de la galerie : c'est là que les deux repères se touchent.
function rise(ctx, s, U) {
  const c = mouthOf(s, U), h = ctx.hmap; LEVEL[1] = groundSmooth(h, c[0] * 2, c[1] * 2) - groundSmooth(h, underX(c[0], 1) * 2, c[1] * 2); LEVEL[2] = LEVEL[1] - RUNG; return LEVEL[1];
}

// À chaque image où le héros est dans la mine U, étage k (gfx_mine.stepMineGfx) : ce qu'on voit du dehors.
export function stepTwin(ctx, s, p, U, k, dt) {
  let T = ctx.twin; if (!T || T.key !== U.key) { T = ctx.twin = { key: U.key, p: {}, on: false, k: 0, d: 1, ir: 1, dx: 0, dy: 0, light: stepTwin.light, draw: stepTwin.draw, o: new Float64Array(23), a: new Float64Array(23), hero: null }; rise(ctx, s, U); T.fresh = true; }
  Object.assign(T.p, p); T.p.gridX = surfX(p.gridX); T.dx = W * k; T.dy = LEVEL[k]; const m = T.hero = ctx.entityMeshes.get(p.entityId) || null, c = U.m.cave;
  const x = m ? (m.position.x + T.dx) / 2 : T.p.gridX, y = m ? m.position.z / 2 : p.gridY, far = Math.hypot(x - c[0], y - c[1]); T.on = k === 1 && far < (T.on ? OFF : ON);
  const to = 1 - sm(NEAR, FAR, far), dark = 0.5 + 0.5 * sm(0.5, 5, far); if (T.fresh) { T.k = to; T.fresh = false; } T.k += (to - T.k) * ease(4, dt); T.d += (dark - T.d) * ease(2.6, dt); if (T.ir < 1) T.ir = Math.min(1, T.ir + dt / IRIS); return T;
}
stepTwin.rung = RUNG;
stepTwin.x = (s, p) => (depthOf(p.gridX) && mineAt(s, p.gridX, p.gridY) ? surfX(p.gridX) : p.gridX); // le terrain chargé reste celui du dessus

// Un corps change de repère : même endroit, même hauteur à l'œil ; ce qui manque pour toucher le sol se rattrape en marchant.
function band(mesh, mv, tx, h) {
  const p = mesh.position, k0 = depthOf(p.x / 2), k1 = depthOf(tx / 2), dx = (k0 - k1) * W; if (k0 === k1 || k0 > 2 || k1 > 2 || !h) return 0;
  const y0 = groundSmooth(h, p.x, p.z) + LEVEL[k0]; p.x += dx; if (mv.tx !== undefined) mv.tx += dx; if (mv.sx !== undefined) mv.sx += dx;
  const off = y0 - LEVEL[k1] - groundSmooth(h, p.x, p.z); if (Math.abs(off) < 6) { mv.lift = (mv.lift || 0) + off; p.y += LEVEL[k0] - LEVEL[k1]; } return dx;
}
stepLocomotion.band = band;

// Le passage : go() fait passer la simulation (mine_walk.useMine) ; les corps et la caméra suivent dans la même image.
stepTwin.cross = (app, U, go) => {
  const ctx = app.ctx, s = app.state, h = ctx.hmap, hm = ctx.entityMeshes.get(getNpc(s, s.playerIdx, P).entityId), from = depthOf(P.gridX); if (h && !from) rise(ctx, s, U);
  const q = go(); if (!q.ok || !h) return q; const to = depthOf(getNpc(s, s.playerIdx, P).gridX), dx = (from - to) * W, dy = LEVEL[from] - LEVEL[to], cam = ctx.cam;
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N), m = ctx.entityMeshes.get(n.entityId); if (m && Math.abs(n.gridX * 2 - m.position.x) > W / 2) band(m, stepLocomotion.mv(m), n.gridX * 2, h); }
  if (cam && cam.tx !== undefined && hm) { for (const k of ['tx', 'focusX', 'gx']) cam[k] += dx; cam.fy += dy; cam.gy += dy; ctx.focus.x += dx; ctx.focus.y += dy; }
  if (!from) { stepTwin(ctx, s, P, U, 1, 0); ctx.twin.ir = 0; ctx.twin.d = 0; ctx.twin.k = 1; } return q;
};

// La lumière de l'image, en nombres : intensités, nuit, exposition, brouillard, couleurs.
const cols = (ctx) => { const L = ctx.lighting; return [L.sun.color, L.hemi.color, L.hemi.groundColor, ctx.scene.fog.color, U0.uSunCol.value]; };
function read(ctx, o) {
  const L = ctx.lighting, S = ctx.scene; o[0] = L.sun.intensity; o[1] = L.hemi.intensity; o[2] = S.environmentIntensity; o[3] = U0.uNightFactor.value; o[4] = ctx.renderer.toneMappingExposure; o[5] = S.fog.near; o[6] = S.fog.far; o[22] = L.dk || 0; cols(ctx).forEach((c, i) => c.toArray(o, 7 + i * 3));
}
function write(ctx, o) {
  const L = ctx.lighting, S = ctx.scene; L.sun.intensity = o[0]; L.hemi.intensity = o[1]; S.environmentIntensity = o[2]; U0.uNightFactor.value = o[3]; ctx.renderer.toneMappingExposure = o[4]; S.fog.near = o[5]; S.fog.far = o[6]; L.dk = o[22]; cols(ctx).forEach((c, i) => c.fromArray(o, 7 + i * 3)); ctx.renderer.setClearColor(S.fog.color, 1);
}
// gfx_lighting.updateLighting : le jour vient d'être posé, dark pose la nuit du fond ; près de la bouche on est entre les deux.
stepTwin.light = (ctx, dark, L, U) => { const T = ctx.twin; if (!T || !T.on) { dark(ctx, L, U); return; } read(ctx, T.o); dark(ctx, L, U); read(ctx, T.a); for (let i = 0; i < 23; i++) T.a[i] = T.o[i] + (T.a[i] - T.o[i]) * T.d; write(ctx, T.a); };

const quad = (frag, un, more) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: un, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, -1., 1.); }', fragmentShader: frag, depthFunc: THREE.AlwaysDepth, fog: false, toneMapped: false, ...more })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s; };
let VEIL = null, HOLE = null, EYE = null; const uV = { uK: { value: 0 } }, uH = { uC: { value: new THREE.Vector2() }, uA: { value: 1 }, uR: { value: 0 } }, C = new THREE.Vector3();
function screens() {
  if (EYE) return; EYE = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); VEIL = quad('uniform float uK; void main() { gl_FragColor = vec4(0., 0., 0., uK); }', uV, { transparent: true, depthWrite: false });
  HOLE = quad('uniform vec2 uC; uniform float uA, uR; varying vec2 vP; void main() { float d = length((vP - uC) * vec2(uA, 1.)), n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (d < uR + (n - .5) * .22) discard; gl_FragColor = vec4(0.); }', uH, { colorWrite: false, depthWrite: true });
}

// gfx_passes.drawPasses, avant la galerie : le dehors, à sa place et sous sa lumière, puis le voile d'ombre et le rond qui s'ouvre. Vrai si c'est dessiné.
stepTwin.draw = (ctx, kids, B) => {
  const T = ctx.twin; if (!T || !T.on || T.k < 0.015 || !B) return false; screens(); const r = ctx.renderer, sc = ctx.scene, cam = ctx.camera, L = ctx.lighting, q = T.o[4] / Math.max(0.1, T.a[4]);
  HID.length = 0; for (const o of kids) { if (!o.visible || o.isLight) continue; const p = o.position; if (p.x < B.x1 + 1 && p.x > B.x0 - 1 && p.z > B.z0 - 1 && p.z < B.z1 + 1 && (p.x || p.z)) { o.visible = false; HID.push(o); } }
  A.set(T.o); A[4] = T.a[4]; for (const i of ctx.post ? [0, 1, 2, 16, 17, 18, 19, 20, 21] : [0, 1, 2, 19, 20, 21]) A[i] *= q; write(ctx, A); // une seule exposition pour les deux dessins : la lumière du dehors la compense
  const go = (d) => { for (const v of [cam.position, L.sun.position, L.sun.target.position, L.points[0].position, U0.uFocus.value]) { v.x += T.dx * d; v.y += T.dy * d; } L.sun.target.updateMatrixWorld(); };
  go(1); cam.layers.mask = 1; r.clear(); r.render(sc, cam); go(-1); for (const o of HID) o.visible = true; write(ctx, T.a);
  if (T.k < 0.995) { uV.uK.value = 1 - T.k; r.render(VEIL, EYE); } r.clearDepth(); r.clearStencil();
  if (T.ir < 1 && T.hero) { cam.updateMatrixWorld(); C.copy(T.hero.position); C.y += 1; C.project(cam); uH.uC.value.set(C.x, C.y); uH.uA.value = cam.aspect; uH.uR.value = 0.14 + T.ir * T.ir * (1 + cam.aspect) * 1.2; r.render(HOLE, EYE); } return true;
};
