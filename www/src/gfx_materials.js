// www/src/gfx_materials.js — Matériaux Dark Diorama : uniforms globaux, splatting sol + berges, eau vivante/gel, patch humidité/neige/vent/rim, X-Ray.
import * as THREE from '../vendor/three.module.min.js';
import { getTerrainAtlas, makeRadialTexture, makeWaterNormal } from './gfx_textures.js';
import { DETAIL } from './gfx_grade.js';
import { SURFACE } from './gfx_surface.js';

export const SURF_MAP = 64; // fenêtre de cases encodée dans uSurfMap (≥ viewCells Tier 2)
const surfData = new Uint8Array(SURF_MAP * SURF_MAP * 4);
const surfTex = new THREE.DataTexture(surfData, SURF_MAP, SURF_MAP, THREE.RGBAFormat);
surfTex.magFilter = surfTex.minFilter = THREE.NearestFilter; surfTex.needsUpdate = true;
const depthData = new Uint8Array(SURF_MAP * SURF_MAP).fill(0), depthTex = new THREE.DataTexture(depthData, SURF_MAP, SURF_MAP, THREE.RedFormat); // profondeur d'eau au centre de chaque case (gfx_terrain), filtrée : rivage continu
depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter; depthTex.wrapS = depthTex.wrapT = THREE.RepeatWrapping; depthTex.needsUpdate = true;

export const GLOBAL_UNIFORMS = {
  uFocus: { value: new THREE.Vector3() }, // point regardé (caméra) : tramage du feuillage qui masque le héros
  uTime: { value: 0 }, uWindVec: { value: new THREE.Vector2(0.35, 0.12) }, uWinterFactor: { value: 0 },
  uMoisture: { value: 0 }, uNightFactor: { value: 0 }, uWindowGlow: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0) }, uDetail: { value: 1 }, // soleil (gfx_lighting) : feuillage translucide ; uDetail = 0 au Tier 0 (grain et relief coupés)
  uSurfMap: { value: surfTex }, uSurfOrigin: { value: new THREE.Vector2() }, uDepthMap: { value: depthTex },
  uTread: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4(0, 0, 1, 0)) } // êtres qui foulent l'herbe : x, z, rayon, force (gfx_decor.js)
};
// GridCell Surface (0..8) -> kind d'atlas : grass mud cobble basalt mud(berge) mud(ferme) stone snow wood
export const SURF_KIND = [2, 1, 0, 4, 1, 1, 7, 5, 6, 7]; // 9 = dalles de ville (pierre de taille)

export function writeSurfCell(lx, ly, kind, moist01, water, tint) { // appelé par syncChunks (zéro allocation)
  const i = (((ly & 63) * SURF_MAP) + (lx & 63)) * 4;
  surfData[i] = kind; surfData[i + 1] = moist01 * 255; surfData[i + 2] = water ? 255 : 0; surfData[i + 3] = tint;
}
export function commitSurfMap(ox, oy) { GLOBAL_UNIFORMS.uSurfOrigin.value.set(ox, oy); surfTex.needsUpdate = true; }
// Profondeur (m) sous la surface de l'eau au centre d'une case : > 0 dans l'eau, < 0 sous une berge (-2 au plus), codée sur un octet.
writeSurfCell.depth = (x, y, d) => { depthData[((y & 63) << 6) | (x & 63)] = d >= 2 ? 255 : d <= -2 ? 0 : 128 + d * 63.5; };
commitSurfMap.depth = () => { depthTex.needsUpdate = true; };

const GLSL_COMMON = /* glsl */`
uniform float uTime, uWinterFactor, uMoisture, uNightFactor, uWindowGlow, uDetail; uniform vec2 uWindVec, uSurfOrigin; uniform vec3 uFocus, uSunDir, uSunCol; uniform sampler2D uSurfMap, uDepthMap; uniform vec4 uTread[6];
varying vec3 vWP; varying vec3 vWN; varying float vLY;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
vec4 cellAt(vec2 wxz) { vec2 c = floor(wxz * .5 + .5); return texture2D(uSurfMap, (mod(c, 64.) + .5) / 64.); }
float depthAt(vec2 wxz) { return (texture2D(uDepthMap, (wxz * .5 + .5) / 64.).r * 255. - 128.) / 63.5; }`;

const V_WORLD = /* glsl */`
vec4 _wp = vec4(transformed, 1.); vec3 _wn = objectNormal;
#ifdef USE_INSTANCING
_wp = instanceMatrix * _wp; _wn = mat3(instanceMatrix) * _wn;
#endif
_wp = modelMatrix * _wp; vWP = _wp.xyz; vLY = position.y; vWN = normalize(mat3(modelMatrix) * _wn);`;

const V_SWAY = /* glsl */`
{ vec3 _o = vec3(0.);
#ifdef USE_INSTANCING
_o = instanceMatrix[3].xyz;
#endif
float _k = smoothstep(0., 1.6, position.y + .5) * max(0., position.y + .5) * .16, _ph = uTime * (1.6 + length(uWindVec)) + _o.x * .37 + _o.z * .21;
transformed.xz += uWindVec * _k * (sin(_ph) * .6 + sin(_ph * 2.3) * .25 + .5);
#ifdef USE_INSTANCING
vec3 _w = (instanceMatrix * vec4(transformed, 1.)).xyz; float _hy = _w.y - _o.y, _hk = smoothstep(.05, .7, _hy) * (1. - smoothstep(1.8, 3., _hy)); // herbes, fougères, buissons, branches basses
if (_hk > 0.) for (int _i = 0; _i < 6; _i++) { vec4 _t = uTread[_i]; vec2 _d = _w.xz - _t.xy; float _l = length(_d) + .001, _f = (1. - smoothstep(_t.z * .3, _t.z, _l)) * _t.w * _hk;
  if (_f > 0.) { transformed += normalize(vec3(_d.x, 0., _d.y) * mat3(instanceMatrix) + vec3(1e-5, 0., 0.)) * _f * (.5 + .07 * sin(uTime * 14. + _w.x * 5.)); transformed.y -= _f * .3 * max(0., position.y); } } // s'écarte et se couche sous le pas, frémit
#endif
}`;

// Humidité + neige d'orientation + fenêtres + rim : appliqué à la couleur diffuse et à la rugosité.
const F_WEATHER = /* glsl */`
float _wet = clamp(max(uMoisture, cellAt(vWP.xz).g * .6), 0., 1.);
diffuseColor.rgb *= mix(1., .72, _wet);
float _snow = smoothstep(.35, .85, vWN.y) * uWinterFactor * (.85 + .15 * vn2(vWP.xz * 3.));
#ifdef USE_COLOR
_snow *= .45 + .3 * vn2(vWP.xz * 1.7 + vWP.y); // feuillage (couleurs de sommets) : neige en plaques, le vert reste lisible
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60, .64, .71), _snow);`;

function hook(shader, extra) {
  Object.assign(shader.uniforms, GLOBAL_UNIFORMS, extra || {});
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL_COMMON);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_COMMON);
}

export function patchDarkDioramaMaterial(material, opts = {}) {
  const { sway = false, rimLight = false, windows = false, dither = sway, build = false, grain = true, surf = null } = opts; // dither=false : herbes basses jamais tramées ; grain=false : habits (gfx_cloth) ; surf : matière d'un .glb (gfx_surface)
  material.onBeforeCompile = (shader) => {
    hook(shader, surf ? { uSurf: { value: surf }, ...SURFACE.mk } : null);
    let vs = (surf ? SURFACE.pars : '') + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + V_WORLD + (surf ? SURFACE.vert : ''));
    if (sway) vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + V_SWAY);
    shader.vertexShader = vs;
    let fs = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + (surf ? SURFACE.albedo : grain ? DETAIL.grain : '') + (rimLight || sway ? '' : DETAIL.foot) + (build ? DETAIL.build : '') + F_WEATHER); // après vColor : neige visible sur les glb à couleurs de sommets
    if (fs.includes('#include <roughnessmap_fragment>')) {
      fs = fs.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${surf ? SURFACE.rough : ''}roughnessFactor = mix(roughnessFactor, ${rimLight ? '.62' : '.22'}, _wet) * (1. - _snow * .3);`); // personnages : mouillés mais jamais vitreux
    }
    // Opacité : le décor reste plein partout, sauf une lucarne nette autour du héros quand il passe derrière (trame ordonnée 4x4, stable,
    // au lieu du bruit qui fourmillait) et ce qui frôle la caméra. Feuillage : lucarne large ; murs, toits, mobilier ('hole') : serrée.
    if (dither) fs = fs.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{ vec3 _a = vWP - cameraPosition, _b = uFocus + vec3(0., 1., 0.) - cameraPosition; float _t = dot(_a, _b) / dot(_b, _b);
  float _d = length(_a - _b * clamp(_t, 0., 1.)), _o = (1. - smoothstep(${dither === 'hole' ? '.8, 1.5' : '1.3, 2.4'}, _d)) * step(_t, .93) * smoothstep(.05, .3, _t)${dither === 'hole' ? '' : ' + (1. - smoothstep(.22, .34, _t)) * (1. - smoothstep(5., 9., _d))'};
  vec2 _g = floor(gl_FragCoord.xy), _h = floor(_g * .5); float _y = fract(_h.x * .5 + _h.y * _h.y * .75) * .25 + fract(_g.x * .5 + _g.y * _g.y * .75);
  if (_y < min(_o, 1.) * ${dither === 'hole' ? '.8' : '.86'}) discard; }`);
    let tail = sway ? DETAIL.leaf : '';
    if (rimLight) tail += 'outgoingLight += (diffuseColor.rgb * .7 + vec3(.03, .045, .06)) * pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 4.) * (.14 + uNightFactor * .3);\n'; // rim teinté par l\'albédo : contour lisible sans halo bleu « fantôme »
    if (windows) tail += `{ vec2 _f = abs(vWN.x) > .5 ? vWP.zy : vWP.xy; vec2 _g = fract(_f * vec2(.5, .6));
      float _win = step(.38, _g.x) * step(_g.x, .62) * step(.35, _g.y) * step(_g.y, .7) * step(.3, abs(vWN.x) + abs(vWN.z));
      outgoingLight += vec3(1., .61, .23) * _win * uWindowGlow * step(.55, h21(floor(_f * .5) + floor(vWP.xz)));
    }\n`;
    if (surf) tail += (rimLight ? SURFACE.actor : '') + SURFACE.eye;
    if (tail) fs = fs.replace('#include <opaque_fragment>', tail + '#include <opaque_fragment>');
    shader.fragmentShader = (surf ? SURFACE.pars : '') + fs;
  };
  material.customProgramCacheKey = () => `dd${+sway}${+rimLight}${+windows}${dither === 'hole' ? 2 : +dither}${+build}${grain ? '' : 'g'}${surf ? 's' : ''}`;
  material.userData.darkDiorama = true;
  return material;
}

export function createTerrainMaterial() { // splatting : atlas 3x4, jitter bruité aux bordures, berges auto
  const at = getTerrainAtlas();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0, vertexColors: false });
  const uGrid = m.userData.uGrid = { value: new THREE.Vector4(0, 0, 9, 0) }; // grille tactique : centre xz, rayon (m), opacité
  m.onBeforeCompile = (shader) => {
    hook(shader, { uAtlas: { value: at.map }, uAtlasR: { value: at.rough }, uGrid });
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + V_WORLD);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uAtlas, uAtlasR; uniform vec4 uGrid;\n' + /* glsl */`
const vec2 ATL = vec2(3., 4.); // colonnes, lignes (gfx_textures COLS/ROWS)
vec2 atlasUv(float k, vec2 w) { vec2 t = vec2(mod(k, 3.), 3. - floor(k / 3.)); return (t + .03 + fract(w * .25) * .94) / ATL; }
vec4 atlasTex(sampler2D s, float k, vec2 w) { vec2 g = w * (.25 * .94) / ATL; return textureGrad(s, atlasUv(k, w), dFdx(g), dFdy(g)); } // pas de couture de mip`)
      .replace('#include <map_fragment>', /* glsl */`
vec2 _w = vWP.xz, _j = (vec2(vn2(_w * 1.3), vn2(_w * 1.3 + 17.)) - .5) * .95;
vec4 _c = cellAt(_w + _j), _c2 = cellAt(_w - _j * .6);
float _k = floor(_c.r * 255. + .5), _k2 = floor(_c2.r * 255. + .5);
vec3 _b0 = atlasTex(uAtlas, _k, _w).rgb, _al = mix(_b0, atlasTex(uAtlas, _k2, _w).rgb, .35 * step(.5, abs(_k - _k2)));
_al = mix(_al, atlasTex(uAtlas, _k, _w.yx * 1.37 + 11.).rgb, smoothstep(.35, .65, vn2(_w * .15 + 3.)) * .5); // anti-répétition : 2e échantillon tourné
_al *= mix(.8, 1.16, vn2(_w * .07) * .6 + vn2(_w * .23 + 5.) * .4); _al *= mix(vec3(1.), vec3(1.07, 1., .84), smoothstep(.55, .8, vn2(_w * .11 + 31.)) * .6); // macro-variation (taches sèches)
if (_k < 2.5 && _k > 1.5) _al = mix(_al, atlasTex(uAtlas, 3., _w).rgb, smoothstep(.5, .9, _c.g) * .7);
float _rs = (step(_k, .5) + step(_k2, .5) + step(cellAt(_w + vec2(.7, -.5)).r, .002) + step(cellAt(_w - vec2(.5, -.7)).r, .002)) * .25; // routes (kind 0)
float _rm = smoothstep(.3, .7, _rs), _lip = smoothstep(.02, .3, _rs) * (1. - _rm); // chaussée claire + liseré sombre d'herbe foulée
_al = mix(_al * (1. - _lip * .38), _al * vec3(1.42, 1.32, 1.14) + vec3(.075, .06, .04), _rm * (.8 + .2 * vn2(_w * .6)));
float _dp = depthAt(_w + _j * .25), _bank = smoothstep(-.7, -.06, _dp) * (1. - _c.b); // berge : vase sur la vraie ligne d'eau (profondeur filtrée), plus sur le bord des cases
_al = mix(_al, atlasTex(uAtlas, 1., _w).rgb * .7, _bank * .8); _al *= 1. - smoothstep(-.3, -.02, _dp) * .3; // frange mouillée juste au-dessus de l'eau
if (_c.a > .5) _al *= _c.a > .9 ? vec3(.9, .25, .2) : vec3(1.3, .7, .4);
${DETAIL.flank}
diffuseColor.rgb *= _al;
${F_WEATHER}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4, .37, .34) * mix(1., .75, _wet), _rm * _snow * .7); // neige tassée : la route reste lisible l'hiver
if (uGrid.w > .01 && vWN.y > .5) { vec2 _g = abs(fract((_w + 1.) * .5) - .5) * 2.; float _ln = smoothstep(.93, .975, max(_g.x, _g.y));
  float _fd = 1. - smoothstep(uGrid.z * .55, uGrid.z, length(_w - uGrid.xy)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .55, .18), _ln * _fd * uGrid.w * .35); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(atlasTex(uAtlasR, _k, _w).g, .62 - uMoisture * .3), .46 + (1. - vWN.y) * 1.4, max(max(uMoisture, _wet * .35), _bank * .5)) * (1. - _snow * .3);') // luisant sous la pluie et au bord de l'eau ; par temps sec la boue (rugosité 0,07 par endroits) ne fait plus miroir au soleil sur les pentes douces
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + DETAIL.bump);
  };
  m.customProgramCacheKey = () => 'ddTerrain6';
  return m;
}

export function createWaterMaterial() { // eau vivante (double défilement, écume, pluie) -> gel brillant hivernal
  const m = new THREE.MeshStandardMaterial({ color: 0x081620, roughness: 0.12, metalness: 0, envMapIntensity: 0.55, normalMap: makeWaterNormal() });
  m.onBeforeCompile = (shader) => {
    hook(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + V_WORLD);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */`
vec2 _u = vWP.xz * .16;
vec3 _n1 = texture2D(normalMap, _u + vec2(uTime * .021, uTime * .013)).xyz * 2. - 1.;
vec3 _n2 = texture2D(normalMap, _u * 1.7 - vec2(uTime * .017, -uTime * .026)).xyz * 2. - 1.;
vec2 _d = (_n1.xy + _n2.xy) * .45 * (1. - uWinterFactor * .9) + _r * _ring * 1.5;
normal = normalize((viewMatrix * vec4(normalize(vec3(_d.x, 1., _d.y)), 0.)).xyz);`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec2 _cell = floor(vWP.xz * 1.25), _r = fract(vWP.xz * 1.25) - .5; float _t = fract(uTime * .8 + h21(_cell));
float _ring = smoothstep(.07, 0., abs(length(_r) - _t * .45)) * (1. - _t) * uMoisture * (1. - uWinterFactor) * step(.45, h21(_cell + 3.));
float _dp = depthAt(vWP.xz) + (vn2(vWP.xz * 1.6 + uTime * .06) - .5) * .1; // profondeur réelle : écume sur la ligne du rivage, fond deviné en eau basse
float _foam = 1. - smoothstep(.03, .2, _dp), _sh = 1. - smoothstep(.02, 1.1, _dp);
_foam *= (.6 + .4 * sin(uTime * 1.7 + vn2(vWP.xz * 2.) * 6.)) * (.5 + .5 * vn2(vWP.xz * 3.1 - uTime * .1)) * (1. - uWinterFactor);
float _ice = smoothstep(.6, .95, uWinterFactor);
${DETAIL.shore}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .09, .055), _sh * _sh * .6 * (1. - uNightFactor * .6));
diffuseColor.rgb = mix(diffuseColor.rgb + _foam * vec3(.15, .17, .16) + _ring * .12, vec3(.36, .43, .5), _ice);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.12 + _foam * .5, .18, _ice);');
  };
  m.customProgramCacheKey = () => 'ddWater';
  return m;
}

export function createContactShadowMaterial() { // disque radial sombre (Tier 0+)
  return new THREE.MeshBasicMaterial({ map: makeRadialTexture(64, 0.05, 0.75), transparent: true, depthWrite: false, color: 0x000000, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

export function createXRaySilhouetteMaterial(colorHex = 0x7fb0ff, opacity = 0.42) { // unités derrière toits/murs/arbres
  return new THREE.MeshBasicMaterial({ color: colorHex, opacity, transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false });
}
