// www/src/gfx_signs.js — Dessine sur l'étoffe ce que signs.js lit du monde : armes du bourg en grand sur la cotte du guet (pal, fasce,
// chevron, croix…), couronne des soldats du roi, œil du culte, soleil du temple, brassard des bandes, écharpe du grade, fibule, broderies
// des riches, taches du métier (suie, farine, terre, sang, encre, sel…), teinture vive ou passée, toile fine ou grossière, trous des
// pauvres, lustre des belles étoffes. Morceaux de GLSL insérés dans gfx_cloth.js (même programme pour tous : 0 texture, 0 draw call).
// Repère : pose de repos en mètres (vBP), +Z devant ; torse |x| < 0,17, poitrine 1,27 m, genou 0,55 m, bras pendants |x| > 0,17.
import * as THREE from '../vendor/three.module.min.js';

export const SIGN_PARS = /* glsl */`uniform vec4 uSg; uniform vec4 uSgZ; uniform vec3 uSgC[5];
float g_bit(float b) { return step(.5, mod(floor(uSg.w / b + .01), 2.)); }
float g_tri(vec2 q, float c) { return step(q.y, .95 - abs(q.x - c) * 3.2) * step(-.2, q.y); }
`;

// Après les motifs : teinture selon la bourse, armes et insignes sur la surcouche, brassard, écharpe, fibule, broderies, taches.
export const SIGN_ALBEDO = /* glsl */`
{ float g_w = uSg.y, g_sh = uSg.x, g_tor = step(abs(vBP.x), .17) * step(.55, vBP.y) * step(vBP.y, 1.47), g_dress = 1. - min(1., c_skin + c_hair + float(c_r == 8));
  if (c_cloth > .5 && c_r != 9) { float g_l = dot(c_col, vec3(.2126, .7152, .0722)); c_col = mix(vec3(g_l), c_col, mix(.6, 1.32, g_w)) * mix(1.08, .93, g_w); } // riche : teinture profonde ; pauvre : passée
  if (c_lea > .5) c_col *= mix(vec3(.88, .9, .93), vec3(1.1, 1., .88), g_w); if (c_met > .5) c_col *= mix(.8, 1.2, g_w);      // cuir sec ou ciré, métal terne ou fourbi
  if (g_sh > .5 && c_r == 5) { float g_m = 0.;
    if (g_sh < 10.5) { vec2 p = vec2(vBP.x / .17, (vBP.y - 1.05) / .4); float ax = abs(p.x);                                  // armes en grand sur la cotte, devant et dos
      if (g_sh < 1.5) g_m = step(ax, .3); else if (g_sh < 2.5) g_m = step(abs(p.y - .3), .18); else if (g_sh < 3.5) g_m = step(abs(p.x * .9 + p.y * .5 - .1), .22);
      else if (g_sh < 4.5) g_m = step(abs(p.y - .55 + ax * .9), .17); else if (g_sh < 5.5) g_m = max(step(ax, .2), step(abs(p.y - .3), .13));
      else if (g_sh < 6.5) g_m = max(step(abs(p.x - p.y * .45), .2), step(abs(p.x + p.y * .45), .2)); else if (g_sh < 7.5) g_m = step(.62, p.y);
      else if (g_sh < 8.5) g_m = step(length(vec2(vBP.x, (p.y - .3) * .4)), .085); else if (g_sh < 9.5) g_m = step(0., vBP.x); else g_m = step(p.y, -.1);
      g_m *= g_tor * step(abs(p.y), 1.);
    } else { vec2 q = vec2(vBP.x, vBP.y - 1.27) / .085; float r = length(q), th = atan(q.y, q.x);                              // insigne de poitrine
      if (g_sh < 11.5) g_m = max(step(abs(q.y + .4), .26), max(g_tri(q, -.68), max(g_tri(q, 0.), g_tri(q, .68)))) * step(abs(q.x), .95); // couronne
      else if (g_sh < 12.5) g_m = max(step(abs(r - .62), .15), step(r, .24));                                                    // œil du culte
      else g_m = max(step(r, .4), step(r, .98) * step(.55, fract(th * 1.9099)));                                                 // soleil du temple
      g_m *= step(abs(vBP.x), .17); }
    c_col = mix(c_col, uSgC[1] * c_occ * 1.12, g_m); }
  if (g_bit(1.) > .5) c_col = mix(c_col, uSgC[3] * c_occ * (.85 + .3 * step(.5, fract(vBP.y * 70.))), step(.165, vBP.x) * step(abs(vBP.y - 1.27), .036) * g_dress); // brassard de la bande
  if (g_bit(2.) > .5) c_col = mix(c_col, uSgC[4] * c_occ * (1. + .25 * step(.5, fract((vBP.x + vBP.y) * 55.))), step(abs(vBP.x - .15 + (1.46 - vBP.y) * .62), .035) * g_tor * step(.9, vBP.y) * g_dress); // écharpe du grade
  if (g_bit(8.) > .5 && (c_r == 1 || c_r == 5)) { float g_e = step(abs(vBP.y - 1.43), .016) * step(abs(vBP.x), .13) + step(.17, abs(vBP.x)) * step(abs(vBP.y - .88), .018);
    c_col = mix(c_col, uTint[9] * c_occ * (1.1 + .3 * step(.5, fract(c_u * 40. + vBP.y * 60.))), min(g_e, 1.)); }            // broderies au col et aux poignets
  if (g_bit(4.) + g_bit(16.) > .5) { float g_d = length(vec2(vBP.x - .1, vBP.y - 1.37)), g_b = step(g_d, .019) * step(.03, vBP.z) * g_dress;
    vec3 g_bc = g_bit(8.) + g_bit(4.) * step(.45, g_w) > .5 ? vec3(.62, .46, .16) : vec3(.55, .56, .58);
    c_col = mix(c_col, g_bc * (1. + .6 * step(g_d, .008)), g_b); c_gl = max(c_gl, g_b); }                                       // fibule d'honneur ou de cape
  if (dot(uSgZ, vec4(1.)) > 0.) { float g_zf = step(abs(vBP.x), .17) * smoothstep(.82, .92, vBP.y) * smoothstep(1.42, 1.3, vBP.y) * step(0., vBP.z);
    float g_za = step(.17, abs(vBP.x)) * smoothstep(1.15, 1., vBP.y) * smoothstep(.66, .76, vBP.y), g_zl = smoothstep(.3, .44, vBP.y) * smoothstep(.76, .62, vBP.y);
    float g_z = dot(uSgZ, vec4(g_zf, g_za, g_zl, 1.)), g_n1 = vn2(vBP.xy * 9. + vBP.z * 7. + c_sd), g_n2 = vn2(vBP.xy * 31. + vBP.z * 23. - c_sd);
    float g_s = uSg.z > .5 ? g_z * (.35 + .75 * g_n1) * (.75 + .3 * g_n2) : g_z * 1.3 * smoothstep(.56, .64, g_n1 * .7 + g_n2 * .45);
    c_col = mix(c_col, uSgC[2] * (.62 + .38 * c_ao), clamp(g_s, 0., .9) * (1. - .8 * c_skin * step(.0005, vFuv.y) * step(1.5, uFg[3].w)) * (1. - c_hair) * (1. - c_met * .5)); }               // taches du métier ; à peine sur un visage sculpté, où elles faisaient des plaques
}
`;
// Après le détail : trous et fils tirés des étoffes pauvres.
export const SIGN_POST = /* glsl */`if (uSg.y < .15 && uDetail > .5) c_col *= 1. - .55 * c_cloth * c_mid * (1. - uSg.y * 6.) * step(.86, vn2(vec2(c_a * 9., vBP.y * 26.) + c_sd));\n`;
// Cuir ciré et métal fourbi des riches luisent, ceux des pauvres sont mats ; ajouté après la rugosité de gfx_cloth.
export const SIGN_ROUGH = /* glsl */`roughnessFactor *= 1. + (c_lea + c_met) * (.5 - uSg.y) * .5;\n`;
// Lustre des belles étoffes (laine fine, soie) à contre-jour ; ajouté dans LIGHT de gfx_cloth.
export const SIGN_LIGHT = /* glsl */`outgoingLight += c_al * uSunCol * c_cloth * uSg.y * uSg.y * c_f * c_f * .4;\n`;

// Uniformes d'un PNJ (partagés par ses deux matériaux) ; défaut : mise modeste, sans signe.
export function signUniforms() {
  return { uSg: { value: new THREE.Vector4(0, 0.5, 0, 0) }, uSgZ: { value: new THREE.Vector4() }, uSgC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color()) } };
}
// L.sg (signs.js) -> uniformes.
export function setSigns(u, L) {
  const g = L && L.sg; if (!u) return u;
  if (!g) { u.uSg.value.set(0, 0.5, 0, 0); u.uSgZ.value.set(0, 0, 0, 0); return u; }
  u.uSg.value.set(g.sh | 0, g.w, g.pw, g.fl | 0); u.uSgZ.value.fromArray(g.z);
  [g.f, g.c, g.st, g.bd, g.sc].forEach((h, k) => u.uSgC.value[k].set(h || 0));
  return u;
}
