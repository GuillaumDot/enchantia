// www/src/vfx_weather.js — Météo visible du Bloc 5 : nappes de brume couchées (vfx_fog_mist, atlas 2x2) par temps de brouillard,
// éclairs d'orage (vfx_flip_lightning, flipbook 4x4 additif) à 60-150 m avec bouffée de lumière, puis tonnerre retardé selon la
// distance (variante 1 proche … 4 lointaine, sans éclair visible), étincelles de parade (vfx_flip_sparks via vfx3d).
// Tirages déterministes (hash du compteur d'éclairs), 0 allocation par frame.
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { spawnParticles } from './vfx3d.js';

const MIST = 8, R = 26, FLASH = [2.4, 1.5, 0.7, 0], DELAY = [[0.12, 0.3], [0.8, 1.2], [3, 5], [6, 10]];
const hs = (i, k) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(k | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BOLT_VS = 'varying vec2 vUv; void main() { vUv = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * c; }';
const BOLT_FS = 'uniform sampler2D uMap; uniform float uF, uA; varying vec2 vUv; void main() { float f = floor(uF); vec4 t = texture2D(uMap, (vec2(mod(f, 4.), 3. - floor(f / 4.)) + vUv) / 4.); gl_FragColor = vec4(t.rgb * 1.6, t.a * uA); }';

function tex(url, onLoad) { const t = new THREE.TextureLoader().load(url, onLoad, undefined, () => {}); t.colorSpace = THREE.SRGBColorSpace; return t; }

function create(ctx) {
  const W = { mist: [], k: 0, n: 0, next: 6, bolt: null, boltT: -1, flash: null, ready: false, boltOk: false, queue: [] };
  if (typeof document === 'undefined') return (ctx.wfx = W);
  const base = tex('./textures/vfx_fog_mist.webp', () => { W.ready = true; }), geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (let i = 0; i < MIST; i++) { // quads couchés (vue plongeante) : une cellule de l'atlas par nappe
    const t = base.clone(); t.repeat.set(0.5, 0.5); t.offset.set((i & 1) * 0.5, ((i >> 1) & 1) * 0.5); t.needsUpdate = true;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0, fog: true, color: 0xcfd6dc }));
    m.renderOrder = 2; m.visible = false; m.frustumCulled = false;
    m.userData = { ox: (hs(i, 1) - 0.5) * 2 * R, oz: (hs(i, 2) - 0.5) * 2 * R, y: 0.7 + hs(i, 3) * 1.3, s: 14 + hs(i, 4) * 10, a: hs(i, 5) * 6.28, op: 0.25 + hs(i, 6) * 0.25, v: 0.25 + hs(i, 7) * 0.35 };
    m.scale.set(m.userData.s, 1, m.userData.s * 0.7); m.rotation.y = m.userData.a; m.name = 'brume'; ctx.scene.add(m); W.mist.push(m);
  }
  const bm = new THREE.ShaderMaterial({ vertexShader: BOLT_VS, fragmentShader: BOLT_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: tex('./textures/vfx_flip_lightning.webp', () => { W.boltOk = true; }) }, uF: { value: 0 }, uA: { value: 0 } } });
  W.bolt = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bm); W.bolt.visible = false; W.bolt.frustumCulled = false; W.bolt.renderOrder = 5; ctx.scene.add(W.bolt);
  W.flash = new THREE.AmbientLight(0xcfd8ff, 0); ctx.scene.add(W.flash); // lumière ambiante : aucun nouveau programme de shader
  return (ctx.wfx = W);
}

function strike(ctx, W, f) { // un éclair : variante = distance ; 4 = trop loin pour être vu
  const n = ++W.n, r = hs(n, 11), v = r < 0.2 ? 1 : r < 0.5 ? 2 : r < 0.8 ? 3 : 4, d = DELAY[v - 1], delay = d[0] + hs(n, 12) * (d[1] - d[0]);
  if (v < 4 && W.bolt && W.boltOk) {
    const a = hs(n, 13) * 6.28, dist = 60 + hs(n, 14) * 90, h = 46 + hs(n, 15) * 30;
    W.bolt.position.set(f.x + Math.cos(a) * dist, h * 0.5 - 2, f.z + Math.sin(a) * dist); W.bolt.scale.set(h * 0.55 * (hs(n, 16) < 0.5 ? -1 : 1), h, 1);
    W.bolt.visible = true; W.boltT = 0;
  }
  W.flashV = FLASH[v - 1]; W.flashT = 0;
  W.queue.push(v, delay); // tonnerre : le son arrive après la lumière (distance / 343 m/s)
  return v;
}

export function stepWeatherFx(ctx, s, dt) { // par frame (render3d renderFrame.world)
  const W = ctx.wfx || create(ctx), f = ctx.focus, w = s.weather | 0;
  if (!W.mist.length) return W;
  W.k += ((w === 1 ? 1 : 0) - W.k) * Math.min(1, dt * 0.4); // brume : fondu lent à l'arrivée / au départ du brouillard
  const on = W.ready && W.k > 0.02, wind = GLOBAL_UNIFORMS.uWindVec.value, night = GLOBAL_UNIFORMS.uNightFactor.value;
  for (let i = 0; i < MIST; i++) {
    const m = W.mist[i], u = m.userData; m.visible = on; if (!on) continue;
    u.ox += (wind.x * 0.5 + Math.cos(u.a) * 0.2) * u.v * dt; u.oz += (wind.y * 0.5 + Math.sin(u.a) * 0.2) * u.v * dt;
    if (u.ox > R) u.ox -= 2 * R; else if (u.ox < -R) u.ox += 2 * R; if (u.oz > R) u.oz -= 2 * R; else if (u.oz < -R) u.oz += 2 * R; // tapis roulant autour du joueur
    const edge = Math.max(0, 1 - Math.max(Math.abs(u.ox), Math.abs(u.oz)) / R) * 4;
    m.position.set(f.x + u.ox, f.y + u.y, f.z + u.oz); m.material.opacity = u.op * W.k * Math.min(1, edge) * (1 - night * 0.45);
  }
  if (w === 3) { if ((W.next -= dt) <= 0) { strike(ctx, W, f); W.next = 8 + hs(W.n, 17) * 17; } } else W.next = Math.min(W.next, 6); // orage : toutes les 8 à 25 s
  if (W.boltT >= 0) { // flipbook 16 images en 0,4 s
    W.boltT += dt; const k = W.boltT / 0.4, bu = W.bolt.material.uniforms;
    if (k >= 1) { W.boltT = -1; W.bolt.visible = false; } else { bu.uF.value = Math.min(15, k * 16); bu.uA.value = 1 - k * k; }
  }
  if (W.flashV > 0) { W.flashT += dt; const k = W.flashT / 0.45; W.flash.intensity = k >= 1 || ctx.below ? 0 : W.flashV * (1 - k) * (0.6 + 0.4 * Math.sin(W.flashT * 60)); if (k >= 1) W.flashV = 0; }
  for (let i = 0; i < W.queue.length; i += 2) { // tonnerres en attente
    if ((W.queue[i + 1] -= dt) > 0) continue;
    if (ctx.onThunder) ctx.onThunder(W.queue[i], f.x, f.z); W.queue.splice(i, 2); i -= 2;
  }
  return W;
}

export function spawnSparks(ctx, x, y, z) { // parade / blocage : gerbe d'étincelles au point de contact (0,6-0,9 m, 0,4 s)
  const n = (ctx.wfx && ++ctx.wfx.n) | 0;
  return spawnParticles(ctx.vfx, 'sparks', x, y, z, 1, 0, 0, { size: 0.6 + hs(n, 21) * 0.3, life: 0.4 });
}
stepWeatherFx.strike = strike;
