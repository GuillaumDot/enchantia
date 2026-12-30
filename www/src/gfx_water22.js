// www/src/gfx_water22.js — Eau et sol humide v22.2 : albédo ardoise, écume de rive et de gué, masque d'humidité du sol ; défilement des
// rides intégré au vent (un vent qui tourne ne fait plus glisser toute la surface). uV22 passe à 1 quand les 3 textures sont chargées :
// avant, l'eau et le sol restent ceux de la v22.1. Extraits GLSL sans commentaire (règle du navigateur), lus par gfx_materials.
import * as THREE from '../vendor/three.module.min.js';

export const W22 = {
  uV22: { value: 0 }, uWaterAlbedo: { value: null }, uWaterFoam: { value: null }, uWetMask: { value: null },
  uWaterFlow: { value: new THREE.Vector4() }, uWaterFlow2: { value: new THREE.Vector4() } // rides 1 et 2 ; albédo, écume
};
const FILES = [['uWaterAlbedo', 'tex_water_surface_albedo', true], ['uWaterFoam', 'tex_water_foam_edge', true], ['uWetMask', 'tex_wet_ground_mask', false]];
let asked = false;

export function loadWater22() { // une fois, au premier matériau eau ou sol (rien sous Node)
  if (asked || typeof Image === 'undefined') return W22;
  asked = true; let n = 0;
  for (const [k, f, srgb] of FILES) {
    const t = new THREE.Texture(), img = new Image();
    t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    img.onload = () => { t.image = img; t.needsUpdate = true; if (++n === FILES.length) W22.uV22.value = 1; };
    img.onerror = () => {}; img.src = './textures/' + f + '.webp';
    W22[k].value = t;
  }
  return W22;
}

const wrap = (v) => v - Math.floor(v); // textures répétées : décalage modulo 1, exact et sans perte de précision au fil des heures
export function stepWater22(dt, wind) { // 0 allocation ; vitesses de la spec v22.1 (0,032 / 0,021 dans le vent, 0,008 / 0,014 en travers)
  const l = Math.hypot(wind.x, wind.y), sp = Math.min(2.5, Math.max(0.15, l)), dx = l > 1e-4 ? wind.x / l : 1, dz = l > 1e-4 ? wind.y / l : 0;
  const a = W22.uWaterFlow.value, b = W22.uWaterFlow2.value;
  a.x = wrap(a.x + (dx * 0.032 * sp - dz * 0.008) * dt); a.y = wrap(a.y + (dz * 0.032 * sp + dx * 0.008) * dt);
  a.z = wrap(a.z - (dx * 0.021 + dz * 0.014) * sp * dt); a.w = wrap(a.w - (dz * 0.021 - dx * 0.014) * sp * dt);
  b.x = wrap(b.x + dx * 0.015 * sp * dt); b.y = wrap(b.y + dz * 0.015 * sp * dt);
  b.z = wrap(b.z - dx * 0.025 * sp * dt); b.w = wrap(b.w - dz * 0.025 * sp * dt);
}

export const WATER22 = {
  pars: 'uniform float uV22; uniform sampler2D uWaterAlbedo, uWaterFoam, uWetMask; uniform vec4 uWaterFlow, uWaterFlow2;\n',
  normal: /* glsl */`
vec2 _u = vWP.xz * .18;
vec3 _n1 = texture2D(normalMap, _u + uWaterFlow.xy).xyz * 2. - 1.;
vec3 _n2 = texture2D(normalMap, _u * 1.65 + uWaterFlow.zw).xyz * 2. - 1.;
float _amp = mix(.45, .38 + .22 * min(clamp(length(uWindVec), .15, 2.5), 1.5), uV22) * (1. - uWinterFactor * .9);
vec2 _d = (_n1.xy + _n2.xy) * _amp + _r * _ring * 1.5;
normal = normalize((viewMatrix * vec4(normalize(vec3(_d.x, 1., _d.y)), 0.)).xyz);`,
  water: /* glsl */`
float _bh = clamp(_dp / 1.72, 0., 1.5), _wade = 1. - smoothstep(.04, .55, _bh), _deep = smoothstep(.5, 1.05, _bh);
vec3 _sf = texture2D(uWaterAlbedo, vWP.xz * .14 + uWaterFlow2.xy).rgb; vec4 _ft = texture2D(uWaterFoam, vWP.xz * .34 + uWaterFlow2.zw);
float _sb = (1. - smoothstep(.02, .16, _dp)) * step(-.08, _dp), _fe = exp(-pow((_bh - .55) / .09, 2.)) * .24;
float _fv = clamp(_sb * _ft.a * (.65 + .35 * sin(uTime * 1.8 + vn2(vWP.xz * 2.1) * 6.)) + _fe * _ft.a, 0., 1.) * (1. - uWinterFactor);
vec3 _sc = vec3(.16, .19, .15), _wc = mix(_sf * .85 + _sc * .45, vec3(.045, .075, .095) + _sf * .32, _deep);
_wc = mix(_wc, _sc * 1.12, _wade * .25 * (1. - uNightFactor * .55)) * mix(.5, .28, uNightFactor) + vec3(0., .018, .022) + _fv * _ft.rgb * .3 + _ring * .12;
_foam = mix(_foam, _fv, uV22);`,
  waterRough: 'roughnessFactor = mix(mix(.12 + _foam * .5, .10 + _foam * .48 + _wade * .06, uV22), .18, _ice);',
  terrain: /* glsl */`
vec3 _wm = texture2D(uWetMask, _w * .22).rgb; float _bw = smoothstep(-.95, -.02, _dp) * (1. - _c.b);
float _wa = clamp(max(uMoisture * _wm.g, _bw * (.65 + .35 * _wm.r)), 0., 1.) * uV22;
float _pud = smoothstep(.45, .82, _wm.r * _wa) * smoothstep(.88, .98, vWN.y) * (1. - uWinterFactor);
_al *= mix(1., .84, _wa); _al = mix(_al, _al * .55 + vec3(.03, .04, .045), _pud * .55);`,
  terrainRough: 'roughnessFactor = mix(roughnessFactor, mix(mix(.52, .38, _wm.r), .2, _pud), _wa * (1. - _snow * .85));' // sol mouillé : un luisant large et inégal ; à .28 et .09 chaque flamme y posait une tache ovale et nette
};
