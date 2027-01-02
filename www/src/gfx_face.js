// www/src/gfx_face.js — Le visage dessiné par le shader des corps (pur : des chaînes et des tableaux, 0 DOM/Three). La texture du visage
// (scripts/beings/human/face.mjs) ne porte plus que la peau : lumières, ombres, narines, barbe naissante. Tout ce qui bouge avec l'émotion
// est tracé ici, aux repères du corps (face_data.js) : sourcils en forme (tête épaisse, queue fine), paupières haute et basse avec épaisseur
// et ombre portée, blanc gris clair ombré, grand iris coupé au repos, point de lumière, bouche à deux lèvres teintées, dents à l'ouverture,
// plis associés (joues, front, nez, pattes d'oie) et teint.
// Corps sculpté (uFg[3].w = 2, scripts/beings/human/sculpt/) : ses yeux, paupières, lèvres et sourcils sont de vrais volumes, mus par leurs os
// (face_bones.js) ; le shader n'y peint que l'iris, la lèvre, le creux de la bouche, le bord des paupières, le teint et les plis.
//   repères alors dans le repère du fichier : [1].z rayon du globe, [1].w avancée des lèvres, [3].z profondeur de l'œil
// Simple de près, lisible de loin : un trait ne fait jamais moins d'un pixel d'écran (f_w), sinon sourcils et bouche disparaissent à 10 m.
//   uFg[4] : repères du corps (faceGeo, partagé par type de corps)       uFx[4] : [sourcils, pente, yeux, sourire] [mâchoire, teint, regard x, y]
//   [travers, iris r, v, b] [barbe, sourcils, rougeur, rousseur] (faceFx, un par être ; écrit par face_fx.js ; le dernier par face_id.js)   FX_REST : visage au repos
// Branché par gfx_cloth_tex.js (HM_PARS, HM_ALBEDO). Aucun commentaire dans les chaînes GLSL (le navigateur casse le module).
// Garde iPhone : jamais pow() d'un nombre négatif, jamais smoothstep à bornes égales ou inversées, jamais de division par un repère nul.
import { FACE_GEO } from './face_data.js';

const GEO = {}, NOGEO = { value: new Float32Array(16) }, EYE_K = 1.12;
export const FX_REST = Object.freeze([0, 0, 1, 0, 0, 0, 0, 0, 0, 0.4, 0.27, 0.15, 0.35, 1, 0, 0]);
// Repères d'un type de corps pour le shader : hauteurs comptées depuis l'œil ; chez l'homme, un œil d'écart au moins entre les deux yeux.
export function faceGeo(kind) {
  if (GEO[kind]) return GEO[kind]; const g = FACE_GEO[kind]; if (!g) return NOGEO;
  const v = new Float32Array(g); v[3] -= g[5]; v[8] -= g[5]; v[9] -= g[5]; v[5] = 0; if (g[15] > 1) { v[3] = g[3]; return (GEO[kind] = { value: v }); } v[6] *= EYE_K; v[7] *= EYE_K;
  if (g[14] < 0.5 && g[11] > 1.0) v[4] = Math.max(v[4], v[6] * 2.08);
  return (GEO[kind] = { value: v });
}
export function faceFx(iris) { const v = new Float32Array(FX_REST); if (iris) { v[9] = iris[0]; v[10] = iris[1]; v[11] = iris[2]; } return { value: v }; }
// Pose une expression (7 nombres de face_mood.js) et le regard dans l'uniforme d'un être.
export function setFx(v, e, gx = 0, gy = 0) { v[0] = e[0]; v[1] = e[1]; v[2] = e[2]; v[3] = e[3]; v[4] = e[4]; v[5] = e[5]; v[6] = gx; v[7] = gy; v[8] = e[6]; return v; }

export const FACE_PARS = 'uniform vec4 uFg[4]; uniform vec4 uFx[4]; uniform vec3 uFo;\nfloat fGs(float x, float s) { x /= s; return exp(-x * x); }\n';
// Tête anatomique : peau peinte (RVB : 0,5 = le teint ; alpha : moins de 1 = poils, teints aux cheveux), œil à iris fibreux, bouche creuse, plis et teint de l'émotion.
// uFo : de combien le corps d'un vieux s'est tassé (ses positions sont figées, gfx_layers.js). h_gl : gras de la peau (lèvres, nez, front) ; h_bp : relief des pores, lu par gfx_cloth_tex (HM_ROUGH, HM_NORMAL).
const HEAD_GLSL = /* glsl */`
  vec3 g_o = vBP - uFo; vec2 g_p = vec2(g_o.x, g_o.y - uFg[0].w); float g_x = abs(g_p.x), g_k = uFg[2].w, g_w = c_px * .6 + 1e-6, g_r = uFg[1].z;
  vec2 g_q = vec2(g_x - uFg[1].x, g_p.y); float g_d = length(g_q) / g_r, g_a = g_w / g_r;
  if (c_nat > .5 && g_d > 1.5) { c_col = sRGBTransferEOTF(vec4(vec3(.8, .75, .66) * mix(.42, 1., smoothstep(.03, .2, uFx[1].x)) * (1. - .55 * smoothstep(.006, .02, g_x)), 1.)).rgb; h_eye = .6; }
  else if (c_nat > .5) {
    vec3 g_ic = mix(vec3(dot(uFx[2].yzw, vec3(.33, .5, .17))), uFx[2].yzw, .8); float g_i = uFg[0].z, g_s = g_d / g_i, g_b = g_a / g_i, g_n = atan(g_q.y, g_q.x), g_f = mix(.5, vn2(vec2(g_n * 9., g_s * 1.7 + 5.)) * .65 + vn2(vec2(g_n * 21., g_s * 2.6)) * .35, 1. - smoothstep(.05, .22, g_b));
    vec3 g_c = g_ic * (.68 + .6 * g_f) * (.85 + .4 * (1. - smoothstep(.5, .95, g_s))) + g_ic * vec3(.4, .24, .06) * (1. - smoothstep(.4, .66, g_s + .2 * g_f));
    g_c *= 1. - .72 * smoothstep(.76, 1., g_s); g_c = mix(vec3(.022, .018, .018), g_c, smoothstep(.36 - g_b, .42 + g_b, g_s));
    float g_e = smoothstep(.55, 1., abs(g_q.x) / g_r + .1 * max(-g_q.y / g_r, 0.));
    vec3 g_l = mix(vec3(.74, .715, .69), vec3(.66, .5, .45), g_e * .8) * (1. - .22 * smoothstep(.6, 1., g_d));
    g_c = mix(g_c, g_l, smoothstep(.93 - g_b, 1.05 + g_b, g_s)); g_c *= 1. - .5 * smoothstep(-.06, .5, g_q.y / g_r);
    g_c = mix(g_c, vec3(.97), .9 * (1. - smoothstep(.05, .1, length(vec2(g_p.x < 0. ? -g_q.x : g_q.x, g_q.y) / g_r - vec2(-.13, .15)))) * (1. - smoothstep(.06, .16, g_a)));
    c_col = sRGBTransferEOTF(vec4(g_c, 1.)).rgb; h_eye = 1.;
  } else if (c_hair > .5) c_col *= .45;
  else if (vFuv.y < .0005) { c_col = mix(c_col * vec3(.5, .17, .16), vec3(.014, .004, .004), smoothstep(-.002 * g_k, .009 * g_k, uFg[1].w - .012 * g_x * g_x / (uFg[2].z * uFg[2].z) * g_k - g_o.z)); h_gl = .6; }
  else {
    float g_v = smoothstep(0., 1., (g_o.y + .3 * g_o.z - uFg[0].x) / uFg[0].y), g_n = max(-uFx[0].y, 0.), g_y = g_p.y - uFg[2].y, g_ck = fGs(g_x - .041 * g_k, .02 * g_k) * fGs(g_p.y + .026 * g_k, .016 * g_k);
    vec4 g_t = mix(vec4(.5, .5, .5, 1.), uFaceOn > .5 ? textureGrad(uFace, vFuv, h_fx, h_fy) : vec4(.5, .5, .5, 1.), g_v); float g_lu = dot(g_t.rgb, vec3(.3, .55, .15));
    g_t.rgb = mix(g_t.rgb, max(g_t.rgb, vec3(.47, .425, .42)), clamp(1. - uFx[0].z, 0., 1.) * g_t.a * (1. - smoothstep(.9, 1.35, length(vec2(g_q.x, g_q.y - .25 * g_r) / g_r))));
    if (h_full && uFaceOn > .5) h_bp = (g_t.g - textureGrad(uFace, vFuv, h_fx * 8. + vec2(.006, 0.), h_fy * 8. + vec2(0., .006)).g) * g_v * g_t.a;
    c_col *= max(mix(vec3(g_lu), g_t.rgb, 1. + .45 * uFx[3].z), 0.) * 2.;
    float g_fr = step(0., g_o.z), g_bd = 1. - smoothstep(-.008 * g_k, .004 * g_k, g_p.y - uFg[2].y - .028 * g_k), g_bw = g_fr * (1. - smoothstep(.052 * g_k, .058 * g_k, g_x)) * (1. - smoothstep(.044 * g_k, .052 * g_k, g_p.y)) * smoothstep(0., .008 * g_k, g_p.y);
    vec2 g_f2 = g_p * 310. / g_k + 2.6 * vec2(vn2(g_p * 95. / g_k), vn2(g_p * 95. / g_k + 17.)), g_f1 = floor(g_f2); float g_rr = h21(g_f1), g_fk = step(.55, g_rr) * (.45 + .55 * fract(g_rr * 31.3)) * (1. - smoothstep(.03 + .12 * fract(g_rr * 9.7), .27, length(fract(g_f2) - .27 - .46 * vec2(fract(g_rr * 7.3), fract(g_rr * 23.7)))));
    float g_hk = floor(uFx[3].x * .5), g_hs = g_hk < .5 ? 1. : g_hk < 1.5 ? .5 : g_hk < 2.5 ? .1 : 1. - .92 * max(smoothstep(.03 * g_k, .046 * g_k, g_p.y), smoothstep(-.005, .012, vBP.z - uFo.z)), g_h = clamp((1. - g_t.a) * mix(mix(g_hs, uFx[3].y, g_bw), uFx[3].x - 2. * g_hk, g_bd), 0., 1.);
    c_col = mix(c_col, uTint[4] * mix(mix(.55, .8, smoothstep(.15, .5, dot(uTint[4], vec3(.333)))), mix(.5, .82, smoothstep(.25, .6, dot(uTint[4], vec3(.333)))), g_bw) * c_occ, g_h * mix(1., .9, g_bw));
    c_col *= 1. - .34 * uFx[3].w * g_fk * max(fGs(g_x - .03 * g_k, .024 * g_k) * fGs(g_p.y + .022 * g_k, .02 * g_k), .7 * fGs(g_x, .014 * g_k) * fGs(g_p.y + .02 * g_k, .02 * g_k)) * g_fr;
    h_gl = (1. - g_h) * max(.75 * fGs(g_x, uFg[2].z * .8) * fGs(g_y, .0085 * g_k) * step(uFg[3].z, g_o.z), .35 * max(fGs(g_x, .01 * g_k) * fGs(g_p.y + .034 * g_k, .02 * g_k), .35 * fGs(g_x, .026 * g_k) * fGs(g_p.y - .046 * g_k, .014 * g_k)) * step(0., g_o.z));
    c_col *= mix(vec3(1.), vec3(1.16, .84, .82), clamp(uFx[1].y, 0., 1.) * (.45 + .55 * g_ck) * h_t);
    c_col = mix(c_col, vec3(dot(c_col, vec3(.2126, .7152, .0722))) * vec3(1.06, 1.1, 1.14), .34 * clamp(-uFx[1].y, 0., 1.) * h_t);
    c_col *= 1. - .42 * clamp(g_n + max(-uFx[0].x, 0.) * .6, 0., 1.) * h_k * (1. - smoothstep(.0005 * g_k, .0024 * g_k, abs(g_x - .0042 * g_k))) * fGs(g_p.y - uFg[2].x + .002 * g_k, .008 * g_k);
    float g_z = g_p.y - uFg[2].x - .021 * g_k + .05 * g_x * g_x / g_k;
    c_col *= 1. - clamp(uFx[0].x - .2, 0., .8) * h_k * fGs(g_x, .026 * g_k) * (.22 * fGs(g_z, .0016 * g_k) + .18 * fGs(g_z - .0075 * g_k, .0016 * g_k));
    if (dot(uFo, uFo) > 1e-6 && g_o.z > 0.) {
      float o_w = .0009 * g_k + g_w, o_x = g_x / g_k, o_y = g_p.y / g_k, o_b = uFg[2].x / g_k, o_m = uFg[2].y / g_k, o_c = uFg[2].z / g_k, o_n = vn2(g_o.xy * 160. + uStyle.w * 40.) - .5, o_l = 0., o_s = 0.; o_w /= g_k;
      float o_f = o_y - o_b - .016 + .9 * o_x * o_x - .0014 * sin(g_o.x * 95. + uStyle.w * 20.) - .0034 * o_n;
      for (int o_i = 0; o_i < 4; o_i++) { float o_d = o_f - .0078 * float(o_i); o_l += fGs(o_d, o_w * 1.15) * (1. - smoothstep(.022, .044 - .004 * float(o_i), o_x + .012 * o_n)) * (o_i == 3 ? .25 : .55 + .5 * vn2(vec2(g_o.x * 60. + uStyle.w * 30., float(o_i) * 7.))); }
      o_l += .34 * fGs(o_x - .0058 - .12 * (o_y - o_b), o_w * 1.2) * smoothstep(-.007, .0, o_y - o_b) * (1. - smoothstep(.008, .018, o_y - o_b));
      vec2 o_q = vec2(o_x - uFg[1].x / g_k - .0165, o_y - .0005); float o_r = length(o_q), o_t = atan(o_q.y, max(o_q.x, 1e-5));
      o_l += .6 * step(0., o_q.x) * smoothstep(.001, .004, o_r) * (1. - smoothstep(.007, .021, o_r + .012 * o_n)) * (fGs((o_t - .55) * o_r, o_w) + fGs((o_t - .08) * o_r, o_w) + fGs((o_t + .42) * o_r, o_w));
      vec2 o_e = vec2(o_x - uFg[1].x / g_k + .002, o_y + .0125); float o_g = o_e.y - 26. * o_e.x * o_e.x; o_l += .7 * fGs(o_g, o_w * 1.2) * (1. - smoothstep(.009, .015, abs(o_e.x))); o_s += .5 * fGs(o_g - .0042, .0032) * (1. - smoothstep(.008, .015, abs(o_e.x)));
      float o_v = clamp((o_m + .027 - o_y) / .034, 0., 1.), o_k = o_x - mix(.0175, o_c + .009, mix(o_v, sqrt(o_v), .5)); o_l += 1.1 * fGs(o_k, o_w * 1.5) * smoothstep(0., .12, o_v) * (1. - smoothstep(.78, 1., o_v)); o_s += .55 * fGs(o_k + .0035, .0042) * smoothstep(0., .2, o_v) * (1. - smoothstep(.7, 1., o_v));
      float o_u = o_m - .003 - o_y; o_l += .8 * fGs(o_x - o_c - .0025 - .12 * o_u, o_w * 1.3) * smoothstep(0., .004, o_u) * (1. - smoothstep(.014, .024, o_u));
      o_l += .3 * smoothstep(.1, .6, sin(g_o.x * 2300. / g_k + 3. * o_n)) * fGs(o_y - o_m - .0105, .0035) * (1. - smoothstep(.7 * o_c, o_c, o_x)) * (1. - smoothstep(.0006, .0014, g_w));
      o_l += .28 * smoothstep(.5, .8, vn2(vec2(g_o.x * 420. + g_o.y * 110., g_o.y * 60.))) * fGs(o_x - .042, .013) * fGs(o_y - o_m * .6, .02);
      vec2 o_p = g_p * 75. / g_k + uStyle.w * 30. + 1.7 * vec2(vn2(g_p * 60.), vn2(g_p * 60. + 9.)); float o_z = h21(floor(o_p)), o_h = fract(o_z * 37.); o_s += (.2 + .25 * o_h) * step(.86, o_z) * (1. - smoothstep(.02 + .12 * o_h, .3, length(fract(o_p) - .35 - .3 * vec2(o_h, fract(o_z * 91.))) + .35 * o_n)) * smoothstep(.03, .045, o_x + max(o_y - o_b, 0.)) * (1. - g_h);
      o_l = min(o_l, 1.3) * g_v * (1. - g_h); h_bp -= .8 * o_l; c_col *= mix(vec3(1.), vec3(.72, .6, .56), min(.5 * o_l, .7)) * mix(vec3(1.), vec3(.78, .67, .6), min(o_s, .8) * g_v);
    }
  }
`;
export const FACE_GLSL = /* glsl */`float h_gl = 0., h_bp = 0.;
if (vFuv.y >= 0.) { float h_k = smoothstep(.15, .55, vBN.z) * step(0., vBP.z), h_t = smoothstep(-.7, .4, vBN.z);
  if (uFg[3].w > 1.5) {` + HEAD_GLSL + /* glsl */`  } else if (uFg[3].w > .5 && h_k > .01) {
    if (uFaceOn > .5) c_col = mix(c_col, c_col * textureGrad(uFace, vFuv, h_fx, h_fy).rgb * 2., h_k);
    vec2 f_p = vec2(uFg[0].x * (vFuv.x - .5) + uFg[0].z, uFg[0].w - uFg[0].y * vFuv.y);
    float f_k = uFg[2].w, f_w = max(length(uFg[0].xy * h_fx), length(uFg[0].xy * h_fy)) + 1e-6, f_s = f_p.x < 0. ? -1. : 1., f_ax = abs(f_p.x);
    float f_as = uFx[2].x, f_br = uFx[0].x + f_as * f_s * .55, f_sl = uFx[0].y, f_op = clamp(uFx[0].z, 0., 1.5);
    float f_sm0 = clamp(uFx[0].w, -1., 1.), f_sm = clamp(f_sm0 + f_as * f_s * .45, -1., 1.), f_jw = clamp(uFx[1].x, 0., 1.);
    float f_an = max(-f_sl, 0.), f_sd = max(f_sl, 0.), f_up0 = max(f_sm, 0.), f_dn0 = max(-f_sm, 0.), f_wd = max(f_op - 1., 0.);
    float f_fr = clamp(f_wd * 2.2, 0., 1.) * max(-f_sm0, 0.), f_dg = clamp(abs(f_as) * 1.35, 0., 1.) * max(-f_sm0, 0.);
    float f_pn = max(-uFx[0].x, 0.) * clamp(1. - f_op * 1.4, 0., 1.), f_ds = step(0., f_p.x * f_as) * f_dg;
    float f_rd = f_jw * clamp(1. - f_up0 * 1.6, 0., 1.) * clamp(.6 - f_sm0 * .8, 0., 1.) * (1. - f_fr), f_ch = 1. - smoothstep(.94, 1., f_k); vec4 f_E = uFg[1];

    float f_ck = fGs(f_ax - .04 * f_k, .02 * f_k) * fGs(f_p.y + (.028 - .007 * f_up0) * f_k, .015 * f_k);
    c_col *= mix(vec3(1.), vec3(1.16, .84, .82), clamp(uFx[1].y, 0., 1.) * (.45 + .55 * f_ck) * h_t);
    c_col = mix(c_col, vec3(dot(c_col, vec3(.2126, .7152, .0722))) * vec3(1.06, 1.1, 1.14), .34 * clamp(-uFx[1].y, 0., 1.) * h_t);
    c_col *= 1. + vec3(.12, .09, .07) * f_up0 * f_ck * h_k;

    float f_gl = clamp(f_an + f_pn * .9, 0., 1.) * (1. - .45 * f_ch);
    c_col *= 1. - .46 * f_gl * h_k * (1. - smoothstep(.0006 * f_k, .0022 * f_k, abs(f_ax - .0038 * f_k))) * fGs(f_p.y - uFg[2].x + .003 * f_k, .0075 * f_k);
    c_col *= 1. - .26 * f_gl * h_k * fGs(f_ax, .0065 * f_k) * fGs(f_p.y - uFg[2].x + .009 * f_k, .002 * f_k);
    c_col *= 1. - .18 * clamp(uFx[0].x - .2, 0., .8) * h_k * fGs(f_ax, .024 * f_k) * fGs(f_p.y - uFg[2].x - .015 * f_k, .0022 * f_k);
    c_col *= 1. - .35 * f_ds * h_k * fGs(f_ax - .013 * f_k, .0075 * f_k) * fGs(f_p.y + .018 * f_k - (f_ax - .013 * f_k) * .55, .0032 * f_k);

    float f_mw = max(uFg[2].z * (1. + .2 * f_up0 + .16 * f_fr - .28 * f_rd - .08 * f_dn0 * (1. - f_fr)), 1e-4), f_lx = f_ax / f_mw, f_l2 = f_lx * f_lx, f_in = max(1. - f_l2, 0.);
    float f_my = uFg[2].y + f_k * (.0098 * f_sm * (f_l2 - .28) - .0055 * f_fr * (.3 + .7 * f_l2) + .0045 * f_ds * (1. - f_l2)), f_dy = f_p.y - f_my;
    float f_o = f_jw * (.0135 + .0045 * f_fr + .003 * f_rd) * f_k * sqrt(f_in);
    vec2 f_fa = vec2(f_mw * .7 + .004 * f_k, uFg[2].y + .018 * f_k), f_fb = vec2(f_mw * 1.24, uFg[2].y - .004 * f_k) - f_fa, f_fq = vec2(f_ax, f_p.y) - f_fa;
    float f_fd = length(f_fq - f_fb * clamp(dot(f_fq, f_fb) / dot(f_fb, f_fb), 0., 1.));
    c_col *= 1. - (.22 * f_up0 + .26 * f_ds) * (1. - .45 * f_ch) * h_k * (1. - smoothstep(.001 * f_k, .0062 * f_k, f_fd));
    float f_pinch = clamp(f_an * .65 + f_dn0 * .35 * (1. - f_jw), 0., 1.), f_cup = 1. - .22 * fGs(f_lx, .16);
    float f_up = .0076 * f_k * f_in * f_cup * (1. - .38 * f_pinch - .15 * f_up0 + .12 * f_rd), f_lo = .0092 * f_k * f_in * (1. - .34 * f_pinch - .1 * f_up0 + .15 * f_rd);
    float f_du = f_dy - f_o * .32, f_dl = -f_dy - f_o * .68, f_on = step(f_lx, 1.), f_lk = .5 + .45 * uFg[3].y;
    float f_ul = f_on * clamp(f_du / f_w + .5, 0., 1.) * (1. - smoothstep(f_up * .68, f_up * 1.12 + 1e-5, f_du));
    float f_ll = f_on * clamp(f_dl / f_w + .5, 0., 1.) * (1. - smoothstep(f_lo * .68, f_lo * 1.12 + 1e-5, f_dl));
    c_col *= mix(vec3(1.), vec3(.74, .5, .49), f_lk * f_ul * h_k);
    c_col *= mix(vec3(1.), vec3(.96, .66, .64), f_lk * f_ll * h_k);
    c_col *= 1. + vec3(.22, .15, .12) * f_ll * fGs(f_ax, f_mw * .48) * fGs(f_dl - f_lo * .45, f_lo * .42 + 1e-4) * h_k;
    c_col *= 1. - .22 * fGs(f_ax, f_mw * .62) * fGs(f_dl - f_lo - .0038 * f_k, .0032 * f_k) * h_k;
    float f_lt = max(.003 * f_k * (1. + .25 * f_pinch), f_w * 1.05);
    c_col *= mix(vec3(1.), vec3(.42, .28, .28), (1. - smoothstep(.86, 1.08, f_lx)) * (1. - smoothstep(f_lt * .35, f_lt, abs(f_dy + .0008 * f_k * f_l2))) * h_k);
    c_col *= 1. - (.24 + .18 * f_dn0) * fGs(f_ax - f_mw * .96, .0032 * f_k) * fGs(f_dy, .003 * f_k) * h_k;
    float f_cv = f_on * clamp(-f_du / f_w + .5, 0., 1.) * clamp(-f_dl / f_w + .5, 0., 1.) * smoothstep(0., .0014 * f_k, f_o);
    float f_th = smoothstep(.16, .34, f_jw) * (1. - smoothstep(f_o * .32, f_o * .46 + 1e-5, -f_du)) * clamp(.35 + f_up0 * .65 + f_fr * .45 - f_rd * .35, 0., 1.);
    c_col = mix(c_col, mix(vec3(.045, .014, .015), vec3(.62, .58, .5), f_th) * c_occ, f_cv * h_k);

    float f_bx = (f_ax + .0028 * f_k * f_an - f_E.x * .96) / (f_E.z * 1.54), f_ba = f_bx - .22;
    float f_ar = uFg[2].x + f_k * (.0038 * (1. + .55 * max(f_br, 0.)) * max(1. - f_ba * f_ba * 1.15, 0.) - .0014 * f_bx + .0056 * f_br - .0048 * f_sl * f_bx);
    float f_btp = mix(1.24, .24, smoothstep(-.35, 1., f_bx)) * smoothstep(-1.12, -.82, f_bx);
    float f_bt = max(.0058 * f_k * (.58 + uFg[3].x * .52) * (1. - .34 * f_ch) * f_btp, f_w * .75);
    float f_bm = (1. - smoothstep(.88, 1.12, abs(f_bx))) * (1. - smoothstep(f_bt * .42, f_bt * 1.15 + 1e-5, abs(f_p.y - f_ar))) * (.66 + .32 * uFg[3].x) * (1. - .38 * f_ch);
    c_col = mix(c_col, mix(c_col * vec3(.28, .24, .23), uTint[4] * .5 * c_occ, .52), f_bm * h_k);

    vec2 f_e = vec2((f_ax - f_E.x) / f_E.z, f_p.y / f_E.w);
    float f_ld = max(1. - f_e.x * f_e.x, 0.), f_t0 = .86 * pow(f_ld + 1e-4, .58) * (1. - .08 * f_e.x), f_b0 = -.74 * pow(f_ld + 1e-4, .78), f_md = -.28 * f_ld, f_c = min(f_op, 1.);
    float f_bo = mix(f_md, f_b0, f_c) + f_b0 * .14 * f_wd + (.34 * f_up0 + .22 * f_pn) * f_ld * f_c;
    float f_tp = max(mix(f_md, f_t0, f_c) + f_t0 * 1.25 * f_wd - (.38 * f_an * (.5 - .5 * f_e.x) + .32 * f_sd * (.5 + .5 * f_e.x) * clamp(1. - f_wd * 2.5, 0., 1.)) * f_ld * f_c, f_bo);
    float f_a = f_w / f_E.w, f_i = clamp((f_tp - f_e.y) / f_a + .5, 0., 1.) * clamp((f_e.y - f_bo) / f_a + .5, 0., 1.) * step(1e-3, f_ld) * smoothstep(0., .1, f_tp - f_bo);
    float f_lw = max(.36 + .16 * uFg[3].z + .1 * max(f_e.x, 0.), f_a * 1.25), f_open = smoothstep(.18, .72, f_op);
    float f_ln = (1. - f_i) * (1. - smoothstep(.98, 1.16, abs(f_e.x))) * (1. - smoothstep(.08, f_lw, abs(f_e.y - f_tp - .04)));
    c_col *= mix(vec3(1.), uFg[3].z > .5 ? vec3(.24, .19, .19) : vec3(.34, .28, .26), f_ln * h_k);
    c_col *= 1. + vec3(.1, .09, .08) * f_open * (1. - f_i) * (1. - smoothstep(.85, 1.05, abs(f_e.x))) * fGs(f_e.y - f_tp - .38, .22) * h_k;
    c_col *= 1. - (.32 + .1 * clamp(1. - f_op, 0., 1.)) * (1. - .45 * f_ch) * f_open * (1. - f_i) * (1. - smoothstep(.88, 1.14, abs(f_e.x))) * fGs(f_e.y - f_tp - .74, .18 + .08 * f_a) * h_k;
    c_col *= 1. - (.24 * f_open + .16 * f_up0 + .26 * f_pn) * (1. - f_i) * (1. - smoothstep(.9, 1.12, abs(f_e.x))) * fGs(f_e.y - f_bo + .2, .16 + .06 * f_a) * h_k;
    c_col *= 1. - (.14 * f_open + .24 * f_up0 + .34 * f_pn) * (1. - f_i) * (1. - smoothstep(.85, 1.25, abs(f_e.x))) * fGs(f_e.y - f_bo + .62, .22) * h_k;
    c_col *= 1. - (.18 * f_up0 + .46 * f_pn) * (1. - f_i) * fGs(f_e.x - 1.12, .28) * fGs(f_e.y - f_bo * .4, .36) * h_k;
    vec2 f_q = vec2(f_p.x - f_s * f_E.x - uFx[1].z * f_E.z * .36, f_p.y - f_E.w * (.12 - .18 * f_wd + uFx[1].w * .28));
    float f_ir = max(f_E.w * 1.1, f_E.z * .42), f_r = length(f_q) / f_ir, f_ra = f_w / f_ir;
    vec3 f_ic = uFx[2].yzw * (.62 + .52 * smoothstep(.42, .82, f_r)) * (1. - .38 * smoothstep(.74, .98, f_r)) + .015;
    vec3 f_ey = mix(vec3(.74, .72, .69) * (.82 + .18 * f_ld), f_ic, 1. - smoothstep(.88 - f_ra, 1.02 + f_ra, f_r));
    f_ey = mix(f_ey, vec3(.035), 1. - smoothstep(.36 - f_ra, .46 + f_ra, f_r));
    f_ey *= .46 + .54 * smoothstep(0., .72, f_tp - f_e.y);
    f_ey = mix(f_ey, vec3(.94), (1. - smoothstep(.00095 * f_k, .00195 * f_k, length(vec2(f_q.x + f_ir * .32, f_q.y - f_ir * .28)))) * (1. - smoothstep(.0009, .0024, f_w)));
    c_col = mix(c_col, sRGBTransferEOTF(vec4(f_ey, 1.)).rgb * c_occ, f_i * h_k); h_eye = f_i * h_k;
  }
}
`;
