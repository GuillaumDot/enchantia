// www/src/gfx_decor_tex.js — Atlas du décor : une image 1024², 16 matières (R clarté, G et B normale), posée par l'attribut _SURF
// des .glb (scripts/decor/kit.mjs) : x = case + 1 (17 vitre, 18 braise, 0 rien), y et z = u et v en mètres, w = usure. Une lecture par
// pixel, à la place du motif calculé (gfx_grade DETAIL.build, gfx_surface) ; les toits (cases 2 à 5) gardent la clarté que ce motif leur donnait. Tant que l'image n'est pas là, uDecorOn = 0 : rendu d'avant.
import * as THREE from '../vendor/three.module.min.js';
import { FLAME, pickGlows } from './flame_light.js';

export const DECOR_TILE = [1.6, 1.2, 2, 2, 2, 2, 2.4, 1.6, 2, 1.2, 2.4, 0.8, 1, 2, 0.5, 2]; // taille (m) d'une tuile par case
const U = { uDecor: { value: null }, uDecorOn: { value: 0 }, uDecorT: { value: DECOR_TILE }, uDecorN: { value: 1 } };
let asked = false;
export function decorUniforms() {
  if (!asked && typeof document !== 'undefined') {
    asked = true; const t = U.uDecor.value = new THREE.TextureLoader().load('./textures/decor/atlas_decor.webp', () => { U.uDecorOn.value = 1; }, undefined, () => {});
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  }
  return U;
}
export const DECOR = Object.freeze({
  vpars: 'attribute vec4 _surf;\nflat varying float vDc; flat varying vec2 vDo; varying vec3 vDt;\n',
  vert: '\nvDc = _surf.y > 2. ? _surf.x : 0.; vDt = vec3((_surf.yz - 32768.) / 512., _surf.w / 65535.);\n#ifdef USE_INSTANCING\nvDo = (modelMatrix * instanceMatrix[3]).xz;\n#else\nvDo = modelMatrix[3].xz;\n#endif\n', // vDo : pied du bâtiment
  fpars: /* glsl */`
uniform sampler2D uDecor; uniform float uDecorOn, uDecorN, uDecorT[16]; flat varying float vDc; flat varying vec2 vDo; varying vec3 vDt;
vec3 decorTap(int c, vec2 m, vec2 gx, vec2 gy) {
  const float A = 1024., Z = 208. / 1024.;
  float s = Z / uDecorT[c]; vec2 o = vec2(float(c - (c / 4) * 4), float(c / 4)) * .25 + 24. / A, f = fract(m / uDecorT[c]);
  gx *= s; gy *= s; float r = max(length(gx), length(gy)) * A; float k = min(1., 22. / max(r, 1e-6));
  return textureGrad(uDecor, o + vec2(f.x, 1. - f.y) * Z, vec2(gx.x, -gx.y) * k, vec2(gy.x, -gy.y) * k).rgb;
}
`,
  albedo: /* glsl */`
int d_c = int(vDc + .5); vec2 d_gx = dFdx(vDt.xy), d_gy = dFdy(vDt.xy); vec3 d_t = vec3(.50196); bool d_on = uDecorOn > .5 && d_c > 0, d_tx = d_on && d_c < 17;
if (d_tx) { d_t = decorTap(d_c - 1, vDt.xy, d_gx, d_gy); if (d_c > 2 && d_c < 7) diffuseColor.rgb = (diffuseColor.rgb + .012) * 1.1; diffuseColor.rgb *= d_t.r * 1.992;
  float d_w = vDt.z * smoothstep(.35, .7, d_t.r + vDt.z * .4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .075, .03) * (.6 + d_t.r), d_w); }`,
  normal: /* glsl */`
if (d_tx && uDetail > .5 && uDecorN > 0.) { vec2 d_n = (d_t.gb - .50196) * 2. * uDecorN; vec3 d_q0 = dFdx(-vViewPosition), d_q1 = dFdy(-vViewPosition), d_a = cross(d_q1, normal), d_b = cross(normal, d_q0);
  vec3 d_T = d_a * d_gx.x + d_b * d_gy.x, d_B = d_a * d_gx.y + d_b * d_gy.y; float d_d = max(dot(d_T, d_T), dot(d_B, d_B)), d_s = d_d > 0. ? inversesqrt(d_d) : 0.;
  normal = normalize(normal + (d_T * d_n.x + d_B * d_n.y) * d_s); }`,
  glow: (build) => /* glsl : une pièce éclairée n'est pas un aplat : la lueur varie dans la vitre (une lampe d'un côté), prend le grain du verre, tremble à peine, et chaque façade a sa teinte et sa force (chandelle ou âtre) ; verre clair : la flamme ; vitrail (bleu, violet, rose, vert) : sa teinte, plus sombre ; maisons, 6 façades sur 10 veillent, une fenêtre haute jamais coupée en deux ; lanternes, toutes */`
if (d_on && d_c == 17) { vec3 d_v = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, .001)); ${build ? pickGlows.facade.glsl : 'float d_h = .7;'} float d_k = fract(d_h * 7.31);
  float d_g = (.56 + .44 * sin(dot(vWP, vec3(3.1, 4.3, 3.1)) + d_h * 40.)) * (d_tx ? clamp(d_t.r * 1.992, .35, 1.5) : 1.) * (1. + .07 * sin(uTime * 4.7 + d_h * 50.) * sin(uTime * 1.3 + d_h * 9.));
  outgoingLight += (d_v.b > d_v.g * 1.4 || d_v.r < .5 ? d_v * d_v * .2 : mix(vec3(1., .5, .15), vec3(1., .68, .32), d_k) * (d_v + 1.) * (.16 + .13 * d_k)) * d_g * uWindowGlow${build ? ` * step(${FLAME.win.lit}, d_h)` : ''}; }
if (d_on && d_c == 18) outgoingLight += diffuseColor.rgb * 1.6 * (.92 + .08 * sin(uTime * 8.1 + vWP.x * 3. + vWP.z * 5.) * sin(uTime * 2.3 + vWP.z));\n`
});
