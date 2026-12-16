// www/src/gfx_grade.js — Étalonnage sans passe (CustomToneMapping : ACES + courbe + teintes) et fragments GLSL de détail : grain des modèles, bardeaux/assises des bâtiments, flancs de terre, relief du sol, rivage.
import * as THREE from '../vendor/three.module.min.js';

// ACES puis : saturation, ombres relevées et bleutées (lisibles sur iPhone), courbe en S douce (espace racine), hautes lumières chaudes.
const GRADE = /* glsl */`vec3 CustomToneMapping( vec3 color ) {
  color = ACESFilmicToneMapping( color );
  float l = dot( color, vec3( .2126, .7152, .0722 ) );
  color = max( mix( vec3( l ), color, 1.2 ), 0. );
  color += vec3( .010, .016, .028 ) * ( 1. - smoothstep( 0., .22, l ) );
  vec3 g = sqrt( color ); g = mix( g, g * g * ( 3. - 2. * g ), .3 ); color = g * g;
  color *= mix( vec3( 1. ), vec3( 1.05, 1., .93 ), smoothstep( .25, .85, l ) );
  return clamp( color, 0., 1. ); }`;
let done = false;

export function installGrade(renderer) { // une fois : tous les matériaux tone-mappés (et la passe finale du Tier 2) passent par GRADE
  if (!done) {
    done = true;
    const k = 'tonemapping_pars_fragment', src = THREE.ShaderChunk[k], out = src.replace(/vec3 CustomToneMapping\s*\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/, GRADE);
    if (out === src) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return false; } // build Three différent : ACES seul
    THREE.ShaderChunk[k] = out;
  }
  renderer.toneMapping = THREE.CustomToneMapping;
  return true;
}

export const DETAIL = Object.freeze({
  // Grain peint + teinte par bosquet : casse les aplats des modèles low-poly (couleurs de sommets, sans texture).
  grain: /* glsl */`
if (uDetail > .5) { float _dn = vn2(vWP.xz * 3.1 + vWP.y * 2.3), _dm = vn2(vWP.xz * .13 + 7.);
  diffuseColor.rgb *= (.8 + .4 * _dn) * mix(vec3(.92, 1., .9), vec3(1.12, 1.03, .88), _dm); }`,
  // Occlusion de pied : le bas des décors s'assombrit vers le sol (ancrage sans passe SSAO).
  foot: /* glsl */`diffuseColor.rgb *= mix(.58, 1., smoothstep(-.05, 1.4, vLY));`,
  // Bâtiments : rangs de bardeaux sur les pans de toit, assises et joints sur les murs (coordonnées monde, 0 texture).
  build: /* glsl */`
{ vec2 _f = abs(vWN.x) > abs(vWN.z) ? vWP.zy : vWP.xy; float _fade = 1. - smoothstep(30., 55., length(vWP - cameraPosition));
  if (vWN.y > .2 && vWN.y < .97) { vec2 _g = vec2(_f.x * 2.1 + floor(_f.y * 3.) * .5, _f.y * 3.); float _id = h21(floor(_g));
    float _k = (.7 + .5 * _id) * mix(.55, 1.08, smoothstep(0., .4, fract(_g.y))) * (1. - .3 * smoothstep(.44, .5, abs(fract(_g.x) - .5)));
    diffuseColor.rgb = mix(diffuseColor.rgb, (diffuseColor.rgb + .012) * _k * 1.25, _fade); }
  else if (abs(vWN.y) <= .2) { vec2 _g = vec2(_f.x * 1.2 + floor(_f.y * 2.4) * .37, _f.y * 2.4);
    float _j = max(smoothstep(.4, .5, abs(fract(_g.y) - .5)), smoothstep(.45, .5, abs(fract(_g.x) - .5)));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (.86 + .3 * h21(floor(_g))) * (1. - _j * .4), _fade); } }`,
  // Feuillage : lumière transmise sur les faces à contre-jour (les houppiers ne sont plus des masses noires).
  leaf: /* glsl */`outgoingLight += diffuseColor.rgb * uSunCol * (.07 + .2 * max(0., -dot(vWN, uSunDir)));\n`,
  // Sol : les pentes raides (au-delà de 30°, pleines à 45°) montrent la terre stratifiée et la roche, bord irrégulier ; l'herbe tient ailleurs.
  flank: /* glsl */`
{ float _cl = 1. - smoothstep(.7, .87, vWN.y + (vn2(vWP.xz * .9) - .5) * .1);
  if (_cl > 0.) { vec2 _s = vec2(vWP.x + vWP.z, vWP.y * 1.5) * 1.4; float _st = vn2(vec2(_s.x * .3, vWP.y * 6.)) * .6 + vn2(_s * 2.) * .4;
    vec3 _e = mix(atlasTex(uAtlas, 1., _s).rgb, atlasTex(uAtlas, 7., _s).rgb, smoothstep(.45, .7, vn2(_s * .21 + 9.))) * (.5 + .5 * _st);
    _al = mix(_al, _e, _cl); } }`,
  // Sol : relief dérivé de l'albédo par différences finies, 2 lectures de plus, seulement à moins de 44 m (pas d'atlas normal en mémoire) : cailloux, feuilles et pavés accrochent soleil et lanterne.
  bump: /* glsl */`
if (uDetail > .5 && length(vViewPosition) < 44.) { float _h0 = dot(_b0, vec3(1.)), _hx = dot(atlasTex(uAtlas, _k, _w + vec2(.045, 0.)).rgb, vec3(1.)), _hz = dot(atlasTex(uAtlas, _k, _w + vec2(0., .045)).rgb, vec3(1.));
  vec2 _g = clamp(vec2(_h0 - _hx, _h0 - _hz) * 2., -.5, .5) * (1. - smoothstep(22., 44., length(vViewPosition))) * (1. - _wet * .6);
  normal = normalize((viewMatrix * vec4(normalize(normalize(vWN) + vec3(_g.x, 0., _g.y)), 0.)).xyz); }`, // grain posé sur la pente réelle, plus sur un sol supposé plat
  // Eau : fond sarcelle le jour, hauts-fonds clairs le long des berges.
  shore: /* glsl */`diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .07, .08), (1. - uNightFactor) * .8) + vec3(.012, .04, .034) * _sh * (1. - uNightFactor * .8);`
});
