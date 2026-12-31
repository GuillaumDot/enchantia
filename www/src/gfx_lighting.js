// www/src/gfx_lighting.js — Air de chaque pays interpolé (zone_air.js : une ligne par variante), cycle 24 h à 4 clés, ACES + PMREM ciel, budget lumières fixe (1 Dir + 1 Hemi + pool 4/6 Point).
import { FLAME, SLOT, flicker, pickFlames, pickGlows } from './flame_light.js';
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { stepWater22 } from './gfx_water22.js';
import { stepAtmos } from './gfx_atmos.js';
import { mistAt } from './strait.js';
import { skyAt } from './air_lanes.js';
import { installGrade } from './gfx_grade.js';
import { moonLight, litOf } from './light.js';
import { airOf } from './zone_air.js';
import { installShadowKinds } from './gfx_shadow.js';

// Soleil x2 (PR ambiance) : vraie lumière de jour contrastée, ombres franches ; nuits inchangées. Clés : h = heure centrale, sun = teinte, si = intensité soleil/lune, hi = hémisphère, sky/gnd, fog = luminosité du brouillard, env
import { winterLook, windOf } from './climate.js';
const KEYS = [ // haze = teinte de la brume lointaine (perspective atmosphérique : le fond s'éclaircit au lieu de virer au noir)
  { h: 1, sun: 0xa4bcf0, si: 0.62, hi: 0.78, sky: 0x30446e, gnd: 0x0e121c, fog: 0.42, env: 'night', elev: 0.9, haze: 0x101a2e },
  { h: 6.5, sun: 0xffc090, si: 2.3, hi: 0.8, sky: 0x8e9cc0, gnd: 0x32282a, fog: 0.85, env: 'dawn', elev: 0.35, haze: 0x9a8c98 },
  { h: 12.5, sun: 0xfff1de, si: 3.1, hi: 0.95, sky: 0xb2c6e2, gnd: 0x4a4032, fog: 1.0, env: 'day', elev: 1.1, haze: 0x8da2b6 },
  { h: 19, sun: 0xffb888, si: 2.3, hi: 0.85, sky: 0x6a78b4, gnd: 0x2a2228, fog: 0.7, env: 'dusk', elev: 0.3, haze: 0x5c5674 }
];
const SHADOW_MAP = [512, 1024, 2048], POINTS = [4, 4, 6];
const _a = new THREE.Color(), _b = new THREE.Color(), _z = new THREE.Color(), _f = new THREE.Color(), _v = new THREE.Vector3();

function skyCanvas(top, mid, bottom) { // ciel équirectangulaire procédural 512x256
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(0.48, mid); gr.addColorStop(0.52, bottom); gr.addColorStop(1, '#0a0a0c');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  return c;
}
const SKY = { dawn: ['#3c4a6a', '#d89a74', '#3a2e26'], day: ['#5a7394', '#b8c4cc', '#4a4236'], dusk: ['#2a2440', '#c0683a', '#2a1e18'], night: ['#05070d', '#1a2236', '#0a0b0e'] };

function envFor(L, key) {
  if (L.env[key] !== undefined) return L.env[key];
  const t = new THREE.CanvasTexture(skyCanvas(...SKY[key])); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  L.env[key] = L.pmrem.fromEquirectangular(t).texture; t.dispose();
  if (typeof Image !== 'undefined') { // ciel Grok si déposé (fallback silencieux)
    const img = new Image();
    img.onload = () => { const tt = new THREE.Texture(img); tt.mapping = THREE.EquirectangularReflectionMapping; tt.colorSpace = THREE.SRGBColorSpace; tt.needsUpdate = true; L.env[key] = L.pmrem.fromEquirectangular(tt).texture; tt.dispose(); };
    img.onerror = () => {}; img.src = `./textures/sky_${key}.webp`;
  }
  return L.env[key];
}

export function createLighting(ctx) {
  const { renderer, scene } = ctx;
  installGrade(renderer); renderer.toneMappingExposure = 1.3; // ACES + étalonnage (gfx_grade)
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; installShadowKinds(renderer);
  const hemi = new THREE.HemisphereLight(0x9aa8c0, 0x2a1e14, 0.8);
  const sun = new THREE.DirectionalLight(0xffe2c0, 1.2);
  sun.castShadow = true; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera; sc.left = sc.bottom = -15; sc.right = sc.top = 15; sc.near = 1; sc.far = 120;
  scene.add(hemi, sun, sun.target);
  const points = [];
  for (let i = 0; i < 6; i++) { const p = new THREE.PointLight(i ? FLAME.fire : FLAME.hand, 0, FLAME.reach, FLAME.decay); p.visible = false; scene.add(p); points.push(p); }
  scene.fog = new THREE.Fog(0x26303d, 60, 140);
  const L = { hemi, sun, points, pmrem: new THREE.PMREMGenerator(renderer), env: {}, zone: 1, zt: null, zw: 0.35, zl: 1, zs: new THREE.Color(0xffe6c2), zd: 0.014, moist: 0, mist: 0, t: 0, frame: 0, tier: 1 };
  ctx.lighting = L; ctx.sun = sun; ctx.lantern = points[0];
  return L;
}

export function setLightingTier(ctx, tier) {
  const L = ctx.lighting; if (!L) return;
  L.tier = tier; GLOBAL_UNIFORMS.uDetail.value = tier > 0 ? 1 : 0; // Tier 0 : ni grain ni relief (coût d'avant)
  const s = SHADOW_MAP[tier] || 1024;
  if (L.sun.shadow.mapSize.x !== s) { L.sun.shadow.mapSize.set(s, s); if (L.sun.shadow.map) { L.sun.shadow.map.dispose(); L.sun.shadow.map = null; } }
  ctx.renderer.shadowMap.enabled = true;
  for (let i = 0; i < 6; i++) L.points[i].visible = i < POINTS[tier]; // nombre constant par Tier : pas de recompilation en jeu
}

function keyBlend(hour) { // renvoie i0, i1, t (cycle circulaire)
  for (let i = 0; i < 4; i++) {
    const a = KEYS[i], b = KEYS[(i + 1) & 3], hb = b.h < a.h ? b.h + 24 : b.h, h = hour < a.h ? hour + 24 : hour;
    if (h >= a.h && h < hb) { const t = (h - a.h) / (hb - a.h); return [i, (i + 1) & 3, t * t * (3 - 2 * t)]; }
  }
  return [0, 1, 0];
}

export function updateWorldUniforms(s, dt) { // horloge/saison/météo -> uniforms globaux (0 allocation)
  const U = GLOBAL_UNIFORMS, dy = (s.day - 1) % 30, dayK = s.minute / 1440;
  U.uTime.value += dt;
  U.uWinterFactor.value = s.w ? winterLook(s) : dy >= 20 ? Math.min(1, (dy - 20 + dayK) * 1.5) : dy === 0 && s.day > 1 ? Math.max(0, 1 - dayK * 1.5) : 0;
  const w = s.weather, target = w === 3 ? 1 : w === 2 ? 0.8 : w === 1 ? 0.35 : w === 4 ? 0.3 : 0.04;
  U.uMoisture.value += (target - U.uMoisture.value) * Math.min(1, dt * (target > U.uMoisture.value ? 0.25 : 0.02));
  const wind = w === 3 ? 1.3 : w === 4 ? 1.1 : w === 2 ? 0.6 : 0.3, W = windOf(s), k = wind / (Math.hypot(W.dx, W.dy) || 1), V = U.uWindVec.value, q = Math.min(1, dt * 0.3);
  V.x += (W.dx * k - V.x) * q; V.y += (W.dy * k - V.y) * q; // le vent de l'almanach (climate.js) : herbe, fumée, pluie et rides vont où il souffle
  stepWater22(dt, U.uWindVec.value); // rides et écume poussées par ce vent
}

const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const tinted = (c, L, k) => c.lerp(_z.copy(L.zt).multiplyScalar(lum(c) / Math.max(0.02, lum(L.zt))), L.zw * k); // la couleur du pays, à la clarté de l'heure

export function updateLighting(ctx, s, zone, dt) {
  const L = ctx.lighting, U = GLOBAL_UNIFORMS, f = ctx.focus;
  L.t += dt; L.frame++;
  const hour = (s.minute + (s.sub | 0) / 10) / 60, [i0, i1, t] = keyBlend(hour), A = KEYS[i0], B = KEYS[i1];
  const zp = L.air = ctx.airDebug || airOf(s.seed, zone, s.pvp), k = L.zt ? Math.min(1, dt * 0.6) : 1; if (!L.zt) L.zt = new THREE.Color(); // transition douce aux frontières ; à l'arrivée en jeu, tout de suite
  L.zt.lerp(_z.setHex(zp.tint), k); L.zs.lerp(_z.setHex(zp.sun), k); L.zd += (zp.fog - L.zd) * k; L.zw += (zp.w - L.zw) * k; L.zl += (zp.l - L.zl) * k;
  const night = (A.env === 'night' ? 1 - t : B.env === 'night' ? t : 0) + (A.env === 'dusk' || A.env === 'dawn' ? 0.35 * (1 - t) : 0);
  U.uNightFactor.value = Math.min(1, night);
  const dk = U.uNightFactor.value * (1 - Math.min(1, 0.15 + 0.85 * moonLight(s))); L.dk = dk; L.torch = s.playerIdx >= 0 && litOf(s, s.playerIdx); // nuit noire (light.js) : 0 en plein jour ou sous la pleine lune, ~0.85 sans lune
  U.uFight.value += ((s.combat ? U.uNightFactor.value * (0.6 + 0.4 * dk) : 0) - U.uFight.value) * Math.min(1, dt * 2.5); // on ne se bat pas contre du noir : liseré et plancher de lumière sur les corps (gfx_materials.js)
  U.uWindowGlow.value = hour >= 17 ? Math.min(1, (hour - 17) / 1.5) : hour < 7 ? Math.min(1, (7 - hour) / 1.5) : 0; // fenêtres #ff9c3b
  const storm = s.weather === 3 ? 0.55 : s.weather === 2 || s.weather === 1 ? 0.75 : 1;
  L.sun.color.copy(_a.setHex(A.sun).lerp(_b.setHex(B.sun), t)).multiply(L.zs);
  L.sun.intensity = (A.si + (B.si - A.si) * t) * storm * (1 - 0.85 * dk);
  L.hemi.color.copy(_a.setHex(A.sky).lerp(_b.setHex(B.sky), t)); L.hemi.groundColor.copy(_a.setHex(A.gnd).lerp(_b.setHex(B.gnd), t));
  L.hemi.intensity = (A.hi + (B.hi - A.hi) * t) * 1.25 * (1 - 0.8 * dk);
  tinted(L.hemi.color, L, 0.45); // l'ombre prend la couleur de l'air : sol et corps en portent la marque
  const wf = U.uWinterFactor.value * 0.6; L.sun.color.lerp(_z.setHex(0xc8d4ea), wf); L.hemi.color.lerp(_z.setHex(0x8a96aa), wf); // hiver : lumière froide et grise
  const elev = A.elev + (B.elev - A.elev) * t, az = hour / 24 * Math.PI * 2;
  _v.set(Math.cos(az) * 30, 18 + elev * 30, Math.sin(az) * 30 + 10);
  U.uSunDir.value.copy(_v).normalize(); U.uSunCol.value.copy(L.sun.color).multiplyScalar(L.sun.intensity * 0.3);
  L.sun.position.copy(f).add(_v); L.sun.target.position.copy(f); L.sun.target.updateMatrixWorld();
  tinted(_f.setHex(A.haze).lerp(_b.setHex(B.haze), t).multiplyScalar(0.7), L, 1).multiplyScalar(L.zl * (storm * 0.4 + 0.6)).lerp(_z.setHex(0x7d8898).multiplyScalar(0.25 + 0.75 * (A.fog + (B.fog - A.fog) * t)), U.uWinterFactor.value * 0.7); // hiver : brume neigeuse claire
  const camDist = ctx.camDist || 27; // caméra perspective rapprochée : brouillard dense dès l'arrière-plan (forêt qui s'efface)
  _f.multiplyScalar(1 - 0.65 * dk);
  L.mist += ((s.grid && !ctx.below ? Math.max(mistAt(s.grid.seed, f.x / 2, f.z / 2), 1 - skyAt.veil(s, f.x / 2, f.z / 2)) : 0) - L.mist) * Math.min(1, dt); // brume d'un débouché de l'île PvP (strait.js), fumée et cendre au vent (air_lanes.js)
  if (L.mist > 0.01) _f.lerp(_z.setHex(0x8a949e).multiplyScalar((0.2 + 0.8 * (1 - night)) * (1 - 0.65 * dk)), L.mist * 0.7);
  ctx.scene.fog.color.copy(_f); ctx.scene.fog.near = camDist * (0.85 - 0.1 * L.mist); ctx.scene.fog.far = camDist + 0.62 / L.zd * (1 - L.mist) + 13 * L.mist;
  ctx.renderer.setClearColor(_f, 1);
  ctx.renderer.toneMappingExposure = (1.3 + 0.75 * (1 - U.uNightFactor.value) * (0.5 + 0.5 * storm)) * (1 - 0.3 * dk); // albédos sombres (Dark Diorama) : le jour s'expose plus fort, la nuit garde ses noirs
  const env = t < 0.5 ? A.env : B.env;
  ctx.scene.environment = envFor(L, env); ctx.scene.environmentIntensity = (0.25 + 0.35 * (1 - U.uNightFactor.value)) * (env === 'dusk' || env === 'dawn' ? 0.4 : 1) * (1 - 0.8 * dk); // ciel orangé : sinon l'ambiance vire au rouge uniforme
  if (ctx.below) { if (ctx.twin) ctx.twin.light(ctx, underground, L, U); else underground(ctx, L, U); } // à la bouche d'une mine, le jour entre encore (gfx_twin.js)
  const every = (L.tier > 0 ? 1 : 2) + (ctx.lean ? 1 : 0); L.sh = (L.sh | 0) + 1; // Tier 0 : une image sur deux ; appareil à la peine (gfx_perf.js) : une de moins encore
  const due = L.sh >= every && (L.sh > every || !ctx.ticked); if (due) L.sh = 0; ctx.renderer.shadowMap.needsUpdate = due; // jamais dans l'image qui porte déjà un pas du monde (main.js) : l'ombre y a une image de retard, le mouvement n'a pas d'à-coup
  stepPointLights(ctx, L, dt);
  stepAtmos(ctx, s, zone, dt); // particules, brume au sol, puits de lumière
}

function underground(ctx, L, U) { // cave, crypte, cachots : ni soleil ni ciel, les torches et l'œil qui s'habitue
  L.sun.intensity = 0; U.uSunCol.value.setRGB(0, 0, 0); U.uNightFactor.value = 1; L.dk = 0.3; L.hemi.color.setHex(0x6a6058); L.hemi.groundColor.setHex(0x2a241e); L.hemi.intensity = 0.55;
  ctx.scene.environmentIntensity = 0.12; ctx.scene.fog.color.setRGB(0, 0, 0); ctx.renderer.setClearColor(0x000000, 1); ctx.renderer.toneMappingExposure = 1.45;
}

function stepPointLights(ctx, L, dt) { // la flamme du héros + les feux les plus proches : teinte, portée, vacillement et fondus de flame_light.js
  const P = L.points, f = ctx.focus, n = POINTS[L.tier], night = GLOBAL_UNIFORMS.uNightFactor.value, S = L.slots || (L.slots = new Float32Array(5 * SLOT)), t = L.t;
  const lp = ctx.lamps, hand = L.torch && ctx.lampHero && lp; // torche au poing (night_fx.js) : la lumière part de la main et vacille ; sinon une lueur faible (l'œil qui s'habitue)
  if (hand) P[0].position.set(lp[0] + Math.sin(t * 5.1) * 0.04, lp[1] + 0.25, lp[2] + Math.cos(t * 4.3) * 0.04); else P[0].position.set(f.x, f.y + 3.6, f.z); // sans torche : 4,5 m au-dessus du sol, large et douce, jamais une tache sous les pieds
  P[0].color.setHex(FLAME.hand); if (!hand) P[0].color.lerp(_z.setHex(0x8ea6d8), night); // la lueur froide de la nuit, pas une lanterne
  P[0].intensity = hand ? (FLAME.held[0] + night * FLAME.held[1]) * flicker(t, 0.4) : (FLAME.dim[0] + night * FLAME.dim[1]) * (1 - 0.6 * (L.dk || 0));
  pickFlames(S, n - 1, ctx.fires, ctx.fireCount | 0, f.x, f.z, dt);
  for (let i = 1; i < n; i++) {
    const p = P[i], o = (i - 1) * SLOT, k = S[o + 3] * S[o + 5], sd = i * 1.7; p.color.setHex(FLAME.fire);
    if (k <= 0.002) { p.intensity = 0; continue; }
    p.position.set(S[o] + Math.sin(t * 5.1 + sd) * 0.05, S[o + 1] + FLAME.rise + Math.sin(t * 6.7 + sd * 2.1) * 0.04, S[o + 2] + Math.cos(t * 4.3 + sd) * 0.05); // la flamme danse : les ombres propres bougent avec elle
    p.intensity = (FLAME.lit[0] + night * FLAME.lit[1]) * S[o + 5] * S[o + 3] * S[o + 3] * flicker(t, sd);
  }
  const U = GLOBAL_UNIFORMS, Q = U.uLamp.value, O = L.glow || (L.glow = new Float32Array(8 * 4)), cd = (FLAME.lit[0] + night * FLAME.lit[1]) / Math.PI; // toutes les autres sources proches : lumière légère (gfx_materials lampLight)
  const gn = pickGlows(O, L.tier > 0 ? FLAME.soft : FLAME.soft - 2, ctx.glows, ctx.glowCount | 0, ctx.fires, ctx.fireCount | 0, S, n - 1, f.x, f.z, U.uWindowGlow.value);
  for (let i = 0; i < gn; i++) Q[i].set(O[i * 4], O[i * 4 + 1] + FLAME.rise * 0.4, O[i * 4 + 2], O[i * 4 + 3] * cd * flicker(t, O[i * 4] * 1.3 + O[i * 4 + 2] * 0.7, 0.07));
  U.uLampN.value = gn; U.uLampCol.value.setHex(FLAME.fire);
  const F = ctx.flash; if (F && F.t > 0) { F.t -= dt; const p = P[n - 1], k = Math.max(0, F.t / F.d); p.position.set(F.x, F.y, F.z); p.color.setHex(F.hex); p.intensity = F.k * k * k; } // éclat bref (coup décisif, sort) : la dernière lampe, prêtée (sf_stage.flashAt)
}
