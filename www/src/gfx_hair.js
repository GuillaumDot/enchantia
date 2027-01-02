// www/src/gfx_hair.js — Cheveux et barbes des humains (chaînes GLSL, pur) : lues par le shader des habits (gfx_cloth.js, région 4). Une mèche porte sa
// place (attribut _hm, gfx_cloth_tex.js : y en travers, en mètres ; z = −(0..1) de la racine à la pointe) ; la calotte n'en porte pas : ses cheveux
// rayonnent du sommet de la tête. Trois finesses de cheveux, chacune effacée avant de grouiller (moins de deux pixels) ; racine sombre, pointe claire ; teinte passée (l'étalonnage sature) ;
// reflet en bande le long du cheveu (Kajiya), cassé par les mèches, au lieu du plastique d'une surface lisse.
// HAIRCARD (cheveux et barbes de près, human_rig.js) : chaque carte est découpée cheveu par cheveu (14 par carte, chacun sa longueur), le bord de la calotte
// aussi ; au loin la découpe se fond en un bord net. Le rejet (discard) vient en dernier : les dérivées d'avant restent justes sur la puce de l'iPhone. Le lissage du bord vient de l'alpha vers la couverture (cible à 4 échantillons, gfx_postfx.js).
// Garde iPhone : aucune puissance d'un négatif, aucun lissage à bornes égales. Aucun commentaire dans les chaînes.
export const HAIR_ALBEDO = /* glsl */`
#ifdef HAIRCARD
{
  float k_0 = floor(vFuv.x), k_x = clamp((vFuv.x - k_0 - .01) / .98, 0., 1.), k_v = -1. - vFuv.y, k_s = k_x * 14., k_c = floor(k_s), k_h = h21(vec2(k_c, k_0)), k_g = h21(vec2(k_c + 37., k_0)), k_e = 1. - abs(2. * k_x - 1.), k_q = 14. * max(abs(h_fx.x), abs(h_fy.x)), k_y0 = k_0 > 999.5 ? 1. : 0., k_m = mix(.13, .36, k_y0);
  float k_l = (.55 + .45 * k_g) * (.62 + .38 * smoothstep(0., .7, k_e)), k_w = (k_0 > 1999.5 ? .32 : mix(.68, .5, k_y0)) * (1. - smoothstep(k_l - .42, k_l, k_v)) * smoothstep(k_m * k_h * .8, k_m * (.25 + k_h), k_v - .015) * smoothstep(0., .3, k_e + .22 * k_h - .05), k_d = abs(k_s - k_c - .5), k_n = smoothstep(.2, .6, k_q);
  float k_f = mix(1. - smoothstep(k_w - .5 * k_q - .03, k_w + .5 * k_q + .03, k_d), clamp(k_w * (k_0 > 1999.5 ? 1.7 : 2.3), 0., 1.), k_n); if (k_0 > 2999.5) k_f = 1.;
  float k_a;
  if (vFuv.y > -1.007) { float k_z = c_a * 115.; k_n = smoothstep(.35, .9, 115. * max(abs(h_gx.x), abs(h_gy.x)) / .22); k_n = max(k_n, smoothstep(.55, .8, abs(vBN.x)) * step(0., vBP.z - uFo.z)); k_f = vFuv.x - .62 * h21(vec2(floor(k_z), 5.)) * (1. - .5 * abs(fract(k_z) - .5)); k_f = mix(smoothstep(0., .22, k_f), smoothstep(.06, .74, vFuv.x + .5 * (vn2(vec2(k_z * 1.3, vBP.y * 55.)) - .5)), k_n); }
  else if (vFuv.y > -1.013) {
    float k_y = floor(vFuv.x * .5), k_t = k_y * .25, k_b = clamp((vFuv.x - 2. * k_y) / .9, 0., 1.); vec2 k_p = (abs(vBN.y) > .75 ? vBP.xz : vec2(c_a * .078, vBP.y + k_t * .004)) * vec2(1000., 430.); k_p.y += 3. * h21(vec2(floor(k_p.x), 2.));
    vec2 k_i = floor(k_p); float k_r = h21(k_i), k_u = .8 * (1. - .5 * k_t) * smoothstep(-.12, .12, k_b * (1.15 - .2 * k_r) - .75 * k_r * (1. - k_b * .3) - k_t * .5 * k_r - .13); k_n = 1.; k_f = k_u * (.34 + .5 * vn2(k_p * .8)); k_c = k_i.x;
  }
  k_a = mix(clamp((k_f - .5) / max(fwidth(k_f), .03) + .5, 0., 1.), k_f, vFuv.y > -1.013 ? k_n : 0.); diffuseColor.a = k_a;
}
#endif
float a_sh = 0.; vec3 a_t = vec3(0., -1., 0.);
if (c_hair > .5 && vFuv.y < 0.) {
  bool a_k = vFuv.y < -1.013, a_f = !a_k && vFuv.y < -1.007; float a_l = a_k ? -1. - vFuv.y : .45, a_u = a_k ? vFuv.x * .015 : c_a * .105, a_p = a_k ? .015 * max(abs(h_fx.x), abs(h_fy.x)) : .48 * max(abs(h_gx.x), abs(h_gy.x)), a_y = a_k ? a_l * .17 : vBP.y + length(vBP.xz) * .7;
  float a_1 = (vn2(vec2(a_u * 1400., a_y * 12.)) - .5) * (1. - smoothstep(.25, .8, a_p * 1400.)), a_2 = (vn2(vec2(a_u * 460. + 7., a_y * 8.)) - .5) * (1. - smoothstep(.25, .8, a_p * 460.)), a_3 = (vn2(vec2(a_u * 130. + 3., a_y * 5.)) - .5) * (1. - smoothstep(.3, .9, a_p * 130.));
  c_col *= (1. + .55 * a_1 + .7 * a_2 + .5 * a_3) * (a_k ? (.7 + .42 * smoothstep(0., .8, a_l)) * (.84 + .32 * h21(vec2(floor(vFuv.x), 3.))) : a_f ? .72 : .6 + .24 * smoothstep(.1, 1., vFuv.x));
  c_col = mix(vec3(dot(c_col, vec3(.2126, .7152, .0722))), c_col, .62) * vec3(1.05, 1., .9);
  a_sh = a_1 * .5 + a_2 + a_3 * .6; vec3 a_d = vec3(vBP.x, -.05, vBP.z - uFo.z + .02); a_t = a_d - vBN * dot(a_d, vBN); a_t = a_t / max(length(a_t), 1e-4);
}
`;
export const HAIR_LIGHT = /* glsl */`
#ifdef HAIRCARD
vec3 a_x = dFdx(vViewPosition), a_y = dFdy(vViewPosition), a_w = a_y * h_fx.x - a_x * h_fy.x;
#endif
if (c_hair > .5 && vFuv.y < 0.) {
  vec3 a_T = normalize(normalMatrix * a_t + normal * a_sh * .3);
#ifdef HAIRCARD
  if (vFuv.y < -1.013 && dot(a_w, a_w) > 1e-16) a_T = normalize(normalize(a_w) + normal * a_sh * .3);
#endif
  vec3 a_V = normalize(vViewPosition), a_L = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz), a_H = normalize(a_L + a_V + vec3(0., 1e-4, 0.));
  float a_c = dot(a_T, a_H), a_s = sqrt(max(1. - a_c * a_c, 0.)), a_g = smoothstep(-.15, .6, dot(normal, a_L));
  outgoingLight += uSunCol * a_g * (vFuv.y > -1.007 ? .35 + .65 * smoothstep(.2, 1., vFuv.x) : vFuv.y > -1.013 ? .3 : 1.) * (vec3(.028) * pow(a_s, 90.) * (.6 + 1.6 * max(a_sh, 0.)) + c_al * 1.1 * pow(a_s, 18.));
  vec3 a_i = vec3(.2126, .7152, .0722); outgoingLight = mix(outgoingLight, c_al * dot(outgoingLight, a_i) / max(dot(c_al, a_i), .003), .6);
  outgoingLight /= 1. + 1.5 * max(dot(outgoingLight, vec3(.2126, .7152, .0722)) - .1, 0.);
}
#ifdef HAIRCARD
#ifdef ALPHA_TO_COVERAGE
if (diffuseColor.a < uHC) discard;
#else
if (diffuseColor.a < .5) discard;
#endif
#endif
`;
