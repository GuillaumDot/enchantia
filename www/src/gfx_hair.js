// www/src/gfx_hair.js — Cheveux et barbes des humains (chaînes GLSL, pur) : lues par le shader des habits (gfx_cloth.js, région 4). Une mèche porte sa
// place (attribut _hm, gfx_cloth_tex.js : y en travers, en mètres ; z = −(0..1) de la racine à la pointe) ; la calotte n'en porte pas : ses cheveux
// rayonnent du sommet de la tête. Trois finesses de cheveux, chacune effacée avant de grouiller (moins de deux pixels) ; racine sombre, pointe claire ; teinte passée (l'étalonnage sature) ;
// reflet en bande le long du cheveu (Kajiya), cassé par les mèches, au lieu du plastique d'une surface lisse.
// Garde iPhone : aucune puissance d'un négatif, aucun lissage à bornes égales. Aucun commentaire dans les chaînes.
export const HAIR_ALBEDO = /* glsl */`
float a_sh = 0.; vec3 a_t = vec3(0., -1., 0.);
if (c_hair > .5 && vFuv.y < 0.) {
  bool a_k = vFuv.y < -1.01; float a_l = a_k ? -1. - vFuv.y : .45, a_u = a_k ? vFuv.x : c_a * .105, a_p = a_k ? max(abs(h_fx.x), abs(h_fy.x)) : .48 * max(abs(h_gx.x), abs(h_gy.x)), a_y = a_k ? a_l * .17 : vBP.y + length(vBP.xz) * .7;
  float a_1 = (vn2(vec2(a_u * 1400., a_y * 12.)) - .5) * (1. - smoothstep(.25, .8, a_p * 1400.)), a_2 = (vn2(vec2(a_u * 460. + 7., a_y * 8.)) - .5) * (1. - smoothstep(.25, .8, a_p * 460.)), a_3 = (vn2(vec2(a_u * 130. + 3., a_y * 5.)) - .5) * (1. - smoothstep(.3, .9, a_p * 130.));
  c_col *= (1. + .55 * a_1 + .7 * a_2 + .5 * a_3) * (a_k ? .74 + .42 * smoothstep(0., .8, a_l) : .84);
  c_col = mix(vec3(dot(c_col, vec3(.2126, .7152, .0722))), c_col, .62);
  a_sh = a_1 * .5 + a_2 + a_3 * .6; vec3 a_d = vec3(vBP.x, -.05, vBP.z - uFo.z + .02); a_t = a_d - vBN * dot(a_d, vBN); a_t = a_t / max(length(a_t), 1e-4);
}
`;
export const HAIR_LIGHT = /* glsl */`
if (c_hair > .5 && vFuv.y < 0.) {
  vec3 a_T = normalize(normalMatrix * a_t + normal * a_sh * .3), a_V = normalize(vViewPosition), a_L = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz), a_H = normalize(a_L + a_V + vec3(0., 1e-4, 0.));
  float a_c = dot(a_T, a_H), a_s = sqrt(max(1. - a_c * a_c, 0.)), a_g = smoothstep(-.15, .6, dot(normal, a_L));
  outgoingLight += uSunCol * a_g * (vec3(.028) * pow(a_s, 90.) * (.6 + 1.6 * max(a_sh, 0.)) + c_al * 1.1 * pow(a_s, 18.));
  outgoingLight /= 1. + 1.5 * max(dot(outgoingLight, vec3(.2126, .7152, .0722)) - .1, 0.);
}
`;
