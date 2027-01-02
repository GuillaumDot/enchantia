// www/src/gfx_materials.js — Matériaux Dark Diorama : uniforms globaux, splatting sol + berges, eau vivante/gel, patch humidité/neige/vent/rim, X-Ray.
import * as THREE from '../vendor/three.module.min.js';
import { getTerrainAtlas, makeRadialTexture, makeWaterNormal } from './gfx_textures.js';
import { DETAIL } from './gfx_grade.js';
import { SURFACE } from './gfx_surface.js';
import { WATER22, loadWater22 } from './gfx_water22.js';
import { DECOR, decorUniforms } from './gfx_decor_tex.js';

export const SURF_MAP = 64; // fenêtre de cases encodée dans uSurfMap (≥ viewCells Tier 2)
const surfData = new Uint8Array(SURF_MAP * SURF_MAP * 4);
const surfTex = new THREE.DataTexture(surfData, SURF_MAP, SURF_MAP, THREE.RGBAFormat);
surfTex.magFilter = surfTex.minFilter = THREE.NearestFilter; surfTex.needsUpdate = true;
const depthData = new Uint8Array(SURF_MAP * SURF_MAP * 2).fill(0), depthTex = new THREE.DataTexture(depthData, SURF_MAP, SURF_MAP, THREE.RGFormat); // R : profondeur d'eau au centre de chaque case (gfx_terrain) ; G : chaussée (1 sur une case de route). Filtrés : rivage et bord de route continus, sans marche d'escalier
depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter; depthTex.wrapS = depthTex.wrapT = THREE.RepeatWrapping; depthTex.needsUpdate = true;

export const GLOBAL_UNIFORMS = {
  uFocus: { value: new THREE.Vector3() }, // point regardé (caméra) : la neige, la brume, les feuilles qui tombent autour de lui (gfx_atmos.js) ; plus aucun tramage, tout est opaque
  uTime: { value: 0 }, uWindVec: { value: new THREE.Vector2(0.35, 0.12) }, uWinterFactor: { value: 0 },
  uMoisture: { value: 0 }, uNightFactor: { value: 0 }, uWindowGlow: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0) }, uDetail: { value: 1 }, // soleil (gfx_lighting) : feuillage translucide ; uDetail = 0 au Tier 0 (grain et relief coupés)
  uLamp: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLampCol: { value: new THREE.Color(0) }, uLampN: { value: 0 }, // lumière légère des flammes sans lampe (flame_light.pickGlows, gfx_lighting)
  uSurfMap: { value: surfTex }, uSurfOrigin: { value: new THREE.Vector2() }, uDepthMap: { value: depthTex },
  uFight: { value: 0 }, // un combat de nuit : les corps se détachent du noir (gfx_lighting.js)
  uTread: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4(0, 0, 1, 0)) } // êtres qui foulent l'herbe : x, z, rayon, force (gfx_decor.js)
};
// GridCell Surface (0..8) -> kind d'atlas : grass mud cobble basalt mud(berge) mud(ferme) stone snow wood
export const SURF_KIND = [2, 1, 0, 4, 1, 1, 7, 5, 6, 7]; // 9 = dalles de ville (pierre de taille)
SURF_KIND.lane = 11; // terre battue d'un sentier : au-delà des 11 textures de l'atlas (gfx_textures.KINDS), le sol la lit à part (10.5 dans le shader) ; 10 = litière de feuilles
SURF_KIND.sand = 12; // sable d'une plage, gravier d'une grève : de même au-delà de l'atlas (11.5 dans le shader)

export function writeSurfCell(lx, ly, kind, moist01, water, tint) { // appelé par syncChunks (zéro allocation)
  const i = (((ly & 63) * SURF_MAP) + (lx & 63)) * 4;
  surfData[i] = kind; surfData[i + 1] = moist01 * 255; surfData[i + 2] = water ? 255 : 0; surfData[i + 3] = tint;
}
export function commitSurfMap(ox, oy) { GLOBAL_UNIFORMS.uSurfOrigin.value.set(ox, oy); surfTex.needsUpdate = true; }
// Profondeur (m) sous la surface de l'eau au centre d'une case : > 0 dans l'eau, < 0 sous une berge (-2 au plus), codée sur un octet.
writeSurfCell.depth = (x, y, d) => { depthData[(((y & 63) << 6) | (x & 63)) * 2] = d >= 2 ? 255 : d <= -2 ? 0 : 128 + d * 63.5; };
writeSurfCell.hard = (x, y, on) => { depthData[(((y & 63) << 6) | (x & 63)) * 2 + 1] = on ? 255 : 0; }; // chaussée : lue filtrée par le sol (hardAt)
commitSurfMap.depth = () => { depthTex.needsUpdate = true; };

const GLSL_COMMON = /* glsl */`
uniform float uTime, uWinterFactor, uMoisture, uNightFactor, uWindowGlow, uDetail, uFight; uniform vec2 uWindVec, uSurfOrigin; uniform vec3 uFocus, uSunDir, uSunCol; uniform sampler2D uSurfMap, uDepthMap; uniform vec4 uTread[6];
varying vec3 vWP; varying vec3 vWN; varying float vLY;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
uniform vec4 uLamp[8]; uniform vec3 uLampCol; uniform float uLampN;
vec3 lampLight(vec3 p, vec3 n) { float a = 0.; for (int i = 0; i < 8; i++) { if (float(i) >= uLampN) break; vec3 d = uLamp[i].xyz - p; float q = dot(d, d), w = clamp(1. - q * .0051, 0., 1.);
  a += uLamp[i].w * w * w * (max(dot(n, d) * inversesqrt(q), 0.) * .8 + .2) / (q + .5); } return uLampCol * a; }
float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
vec4 cellAt(vec2 wxz) { vec2 c = floor(wxz * .5 + .5); return texture2D(uSurfMap, (mod(c, 64.) + .5) / 64.); }
float depthAt(vec2 wxz) { return (texture2D(uDepthMap, (wxz * .5 + .5) / 64.).r * 255. - 128.) / 63.5; }
float hardAt(vec2 wxz) { return texture2D(uDepthMap, (wxz * .5 + .5) / 64.).g; }`;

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
// BEING (gfx_cloth.js) : un être ne prend que la pluie ; la case mouillée sous ses pieds lui tachait le front.
const F_WEATHER = /* glsl */`
#ifdef BEING
float _wet = clamp(uMoisture, 0., 1.);
#else
float _wet = clamp(max(uMoisture, cellAt(vWP.xz).g * .6), 0., 1.);
#endif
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

const LAMP = 'if (uLampN > 0.) outgoingLight += diffuseColor.rgb * lampLight(vWP, vWN);\n'; // lanternes, braseros, feux sans lampe : une lumière diffuse, sans reflet, à coût nul le jour
export function patchDarkDioramaMaterial(material, opts = {}) {
  const { sway = false, rimLight = false, windows = false, dither = sway, build = false, grain = true, surf = null, decor = false } = opts; // dither=false : herbes basses jamais tramées ; grain=false : habits (gfx_cloth) ; surf : matière d'un .glb (gfx_surface)
  material.onBeforeCompile = (shader) => {
    hook(shader, surf || decor ? { ...(surf ? { uSurf: { value: surf }, ...SURFACE.mk } : null), ...(decor ? decorUniforms() : null) } : null);
    let vs = (decor ? DECOR.vpars : '') + (surf ? SURFACE.pars : '') + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + V_WORLD + (surf ? SURFACE.vert : '') + (decor ? DECOR.vert : ''));
    if (sway) vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + V_SWAY);
    shader.vertexShader = vs;
    let fs = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + (decor ? DECOR.albedo : '') + (surf ? (decor ? SURFACE.albedo.replace('if (uDetail > .5) {', 'if (uDetail > .5 && !d_tx) {') : SURFACE.albedo) : grain ? DETAIL.grain : '') + (rimLight || sway ? '' : DETAIL.foot) + (build ? (decor ? '\nif (!d_on)' : '') + DETAIL.build : '') + F_WEATHER); // après vColor : neige visible sur les glb à couleurs de sommets
    if (fs.includes('#include <roughnessmap_fragment>')) {
      fs = fs.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${surf ? SURFACE.rough : ''}roughnessFactor = mix(roughnessFactor, ${rimLight ? '.62' : '.36'}, _wet) * (1. - _snow * .3);`); // personnages : mouillés mais jamais vitreux
    }
    // Opacité : tout reste plein, toits, murs, feuillage, mobilier (choix de Guigui, 2026-12-16) : plus de lucarne tramée autour du
    // héros. Celui qui passe derrière se voit en silhouette (gfx_passes.js, X-ray). L'option dither est gardée pour les appelants, sans effet.
    let tail = LAMP + (sway ? DETAIL.leaf : '');
    if (rimLight) tail += 'outgoingLight += (diffuseColor.rgb * .7 + vec3(.03, .045, .06)) * pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 4.) * (.14 + uNightFactor * .3) + uFight * (diffuseColor.rgb * .16 + (diffuseColor.rgb * .5 + vec3(.07, .09, .12)) * pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.2));\n'; // rim teinté par l\'albédo : contour lisible sans halo bleu « fantôme »
    if (windows) tail += `{ vec2 _f = abs(vWN.x) > .5 ? vWP.zy : vWP.xy; vec2 _g = fract(_f * vec2(.5, .6));
      float _win = step(.38, _g.x) * step(_g.x, .62) * step(.35, _g.y) * step(_g.y, .7) * step(.3, abs(vWN.x) + abs(vWN.z));
      float _wh = h21(floor(_f * .5) + floor(vWP.xz)); vec2 _q = (_g - vec2(.5, .525)) / vec2(.12, .175);
      outgoingLight += mix(vec3(1., .5, .15), vec3(1., .68, .32), fract(_wh * 7.31)) * _win * (1. - .3 * dot(_q, _q)) * step(.1, abs(_q.x)) * step(.08, abs(_q.y)) * (.8 + .06 * sin(uTime * 4.7 + _wh * 50.)) * uWindowGlow * step(.55, _wh);
    }\n`;
    if (decor) { tail += DECOR.glow(build); fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + DECOR.normal); }
    if (surf) tail += (rimLight ? SURFACE.actor : '') + SURFACE.eye;
    if (tail) fs = fs.replace('#include <opaque_fragment>', tail + '#include <opaque_fragment>');
    shader.fragmentShader = (decor ? DECOR.fpars : '') + (surf ? SURFACE.pars : '') + fs;
  };
  material.customProgramCacheKey = () => `dL${+sway}${+rimLight}${+windows}${dither === 'hole' ? 2 : +dither}${+build}${grain ? '' : 'g'}${surf ? 's' : ''}${decor ? 't' : ''}`;
  material.userData.darkDiorama = true;
  return material;
}

export function createTerrainMaterial() { // splatting : atlas 3x4, jitter bruité aux bordures, berges auto
  const at = getTerrainAtlas();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0, vertexColors: false });
  const uGrid = m.userData.uGrid = { value: new THREE.Vector4(0, 0, 9, 0) }; // grille tactique : centre xz, rayon (m), opacité
  m.onBeforeCompile = (shader) => {
    hook(shader, { uAtlas: { value: at.map }, uAtlasR: { value: at.rough }, uGrid, ...loadWater22() });
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + V_WORLD);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uAtlas, uAtlasR; uniform vec4 uGrid;\n' + WATER22.pars + /* glsl */`
const vec2 ATL = vec2(3., 4.); // colonnes, lignes (gfx_textures COLS/ROWS)
vec2 atlasUv(float k, vec2 w) { vec2 t = vec2(mod(k, 3.), 3. - floor(k / 3.)); return (t + .03 + fract(w * .25) * .94) / ATL; }
vec4 atlasTex(sampler2D s, float k, vec2 w) { vec2 g = w * (.25 * .94) / ATL; return textureGrad(s, atlasUv(k, w), dFdx(g), dFdy(g)); } // pas de couture de mip`)
      .replace('#include <map_fragment>', /* glsl */`
vec2 _w = vWP.xz, _j = (vec2(vn2(_w * 1.3), vn2(_w * 1.3 + 17.)) - .5) * .95;
vec4 _c = cellAt(_w + _j), _c2 = cellAt(_w - _j * .6);
float _k = floor(_c.r * 255. + .5), _k2 = floor(_c2.r * 255. + .5), _sa = step(11.5, _k), _sb = step(11.5, _k2); _k -= _sa * 11.; _k2 -= _sb * 11.; // sable (12) : la terre de l'atlas, blondie plus bas
float _hc = hardAt(_w + _j * .3) + (vn2(_w * .45 + 9.) - .5) * .16, _rm = smoothstep(.43, .57, _hc), _lip = smoothstep(.14, .43, _hc) * (1. - _rm); // chaussée : couverture filtrée, bord continu et coins arrondis ; liseré d'herbe foulée
float _pt = step(10.5, _k), _in = max(_pt, step(_k, .5)); // case de chemin : pavé (0) ou terre battue d'un sentier (11)
if (_hc > .1 && _hc < 1.02) { vec2 _hg = vec2(hardAt(_w + vec2(.9, 0.)) - hardAt(_w - vec2(.9, 0.)), hardAt(_w + vec2(0., .9)) - hardAt(_w - vec2(0., .9)));
  _hg = normalize(_hg + vec2(1e-4, 0.)) * 1.9; vec4 _co = cellAt(_in > .5 ? _w - _hg : _w + _hg); float _ko = floor(_co.r * 255. + .5), _so = step(11.5, _ko); _ko -= _so * 11.; float _io = max(step(10.5, _ko), step(_ko, .5));
  if (_in > .5) { if (_io < .5) { _c = _co; _k = _ko; _sa = _so; _in = 0.; } } else if (_io > .5) _pt = step(10.5, _ko); } // bord : le sol d'à côté sous le liseré, et le genre du chemin qui déborde
if (_k > 10.5) _k = 1.; if (_k2 > 10.5) _k2 = 1.;
vec3 _b0 = atlasTex(uAtlas, _k, _w).rgb, _al = mix(_b0, atlasTex(uAtlas, _k2, _w).rgb, .35 * step(.5, abs(_k - _k2)));
_al = mix(_al, atlasTex(uAtlas, _k, _w.yx * 1.37 + 11.).rgb, smoothstep(.35, .65, vn2(_w * .15 + 3.)) * .5); // anti-répétition : 2e échantillon tourné
_al *= mix(.8, 1.16, vn2(_w * .07) * .6 + vn2(_w * .23 + 5.) * .4); _al *= mix(vec3(1.), vec3(1.07, 1., .84), smoothstep(.55, .8, vn2(_w * .11 + 31.)) * .6); // macro-variation (taches sèches)
if (_k < 2.5 && _k > 1.5) _al = mix(_al, atlasTex(uAtlas, 3., _w).rgb, smoothstep(.5, .9, _c.g) * .7);
_al = mix(_al, _al * vec3(1.5, 1.38, 1.14) + vec3(.1, .086, .06), mix(_sa, _sb, .35));
vec3 _ro = mix(atlasTex(uAtlas, _pt, _w).rgb * mix(.8, 1.16, vn2(_w * .07) * .6 + vn2(_w * .23 + 5.) * .4), _al, _in);
_ro = mix(_ro * vec3(1.42, 1.32, 1.14) + vec3(.075, .06, .04), _ro * vec3(1.36, 1.25, 1.06) + vec3(.07, .058, .04) * (.7 + .6 * vn2(_w * 2.1)), _pt); // pavé clair, ou terre battue sèche
_al = mix(_al * (1. - _lip * .38), _ro, _rm * (.8 + .2 * vn2(_w * .6)));
float _dp = depthAt(_w + _j * .25), _bank = smoothstep(-.7, -.06, _dp) * (1. - _c.b); // berge : vase sur la vraie ligne d'eau (profondeur filtrée), plus sur le bord des cases
_al = mix(_al, atlasTex(uAtlas, 1., _w).rgb * .7, _bank * .8); _al *= 1. - smoothstep(-.3, -.02, _dp) * .3; // frange mouillée juste au-dessus de l'eau
${WATER22.terrain}
if (_c.a > .5) _al *= _c.a > .9 ? vec3(.9, .25, .2) : vec3(1.3, .7, .4);
${DETAIL.flank}
diffuseColor.rgb *= _al;
${F_WEATHER}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4, .37, .34) * mix(1., .75, _wet), _rm * _snow * .7); // neige tassée : la route reste lisible l'hiver
if (uGrid.w > .01 && vWN.y > .5) { vec2 _g = abs(fract((_w + 1.) * .5) - .5) * 2.; float _ln = smoothstep(.93, .975, max(_g.x, _g.y));
  float _fd = 1. - smoothstep(uGrid.z * .55, uGrid.z, length(_w - uGrid.xy)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .55, .18), _ln * _fd * uGrid.w * .35); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(atlasTex(uAtlasR, _k, _w).g, .62 - uMoisture * .3), .46 + (1. - vWN.y) * 1.4, max(max(uMoisture, _wet * .35), _bank * .5)) * (1. - _snow * .3);\n' + WATER22.terrainRough) // luisant sous la pluie et au bord de l'eau ; par temps sec la boue (rugosité 0,07 par endroits) ne fait plus miroir au soleil sur les pentes douces
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + DETAIL.bump).replace('#include <opaque_fragment>', LAMP + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'ddTerrain10'; // 9 : bord de route continu (couverture filtrée), sable des plages
  return m;
}

export function createWaterMaterial() { // eau vivante (double défilement, écume, pluie) -> gel brillant hivernal
  const m = new THREE.MeshStandardMaterial({ color: 0x081620, roughness: 0.12, metalness: 0, envMapIntensity: 0.55, normalMap: makeWaterNormal() });
  m.onBeforeCompile = (shader) => {
    hook(shader, loadWater22());
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + V_WORLD);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + WATER22.pars)
      .replace('#include <normal_fragment_maps>', WATER22.normal) // rides au vent (gfx_water22 : défilement intégré)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec2 _cell = floor(vWP.xz * 1.25), _r = fract(vWP.xz * 1.25) - .5; float _t = fract(uTime * .8 + h21(_cell));
float _ring = smoothstep(.07, 0., abs(length(_r) - _t * .45)) * (1. - _t) * uMoisture * (1. - uWinterFactor) * step(.45, h21(_cell + 3.));
float _dp = depthAt(vWP.xz) + (vn2(vWP.xz * 1.6 + uTime * .06) - .5) * .1; // profondeur réelle : écume sur la ligne du rivage, fond deviné en eau basse
float _foam = 1. - smoothstep(.03, .2, _dp), _sh = 1. - smoothstep(.02, 1.1, _dp);
_foam *= (.6 + .4 * sin(uTime * 1.7 + vn2(vWP.xz * 2.) * 6.)) * (.5 + .5 * vn2(vWP.xz * 3.1 - uTime * .1)) * (1. - uWinterFactor);
float _ice = smoothstep(.6, .95, uWinterFactor);
${DETAIL.shore}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .09, .055), _sh * _sh * .6 * (1. - uNightFactor * .6));
vec3 _old = diffuseColor.rgb + _foam * vec3(.15, .17, .16) + _ring * .12;
${WATER22.water}
diffuseColor.rgb = mix(mix(_old, _wc, uV22), vec3(.36, .43, .5), _ice);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + WATER22.waterRough); // v22.2 : gué clair, lac sombre, écume texturée
  };
  m.customProgramCacheKey = () => 'ddWater2';
  return m;
}

export function createContactShadowMaterial() { // disque radial sombre (Tier 0+)
  return new THREE.MeshBasicMaterial({ map: makeRadialTexture(64, 0.05, 0.75), transparent: true, depthWrite: false, color: 0x000000, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

export function createXRaySilhouetteMaterial(colorHex = 0x7fb0ff, opacity = 0.42) { // unités derrière toits/murs/arbres
  return new THREE.MeshBasicMaterial({ color: colorHex, opacity, transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false });
}
