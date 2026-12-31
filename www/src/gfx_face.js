// www/src/gfx_face.js — Le visage dessiné par le shader des corps (pur : des chaînes et des tableaux, 0 DOM/Three). La texture du visage
// (scripts/beings/human/face.mjs) ne porte plus que la peau : lumières, ombres, narines, barbe naissante. Tout ce qui bouge avec l'émotion
// est tracé ici, aux repères du corps (face_data.js) : sourcils (hauteur, pente, couleur des cheveux), paupières (clignement, yeux plissés
// ou écarquillés), iris (couleur propre, regard), bouche (sourire, moue, ouverture, dents), plis du front et du sourire, teint (rouge, blême).
// Simple de près, lisible de loin : un trait ne fait jamais moins d'un pixel d'écran (f_w), sinon sourcils et bouche disparaissent à 10 m.
//   uFg[4] : repères du corps (faceGeo, partagé par type de corps)       uFx[3] : [sourcils, pente, yeux, sourire] [mâchoire, teint, regard x, y]
//   [travers, iris r, v, b] (faceFx, un par être ; écrit par face_fx.js)   FX_REST : visage au repos
// Branché par gfx_cloth_tex.js (HM_PARS, HM_ALBEDO). Aucun commentaire dans les chaînes GLSL (le navigateur casse le module).
// Garde iPhone : jamais pow() d'un nombre négatif, jamais smoothstep à bornes égales ou inversées, jamais de division par un repère nul.
import { FACE_GEO } from './face_data.js';

const GEO = {}, NOGEO = { value: new Float32Array(16) }, EYE_K = 1.12; // yeux un peu plus grands que nature : c'est là que se lit l'émotion, et la tête fait 30 pixels en jeu
export const FX_REST = Object.freeze([0, 0, 1, 0, 0, 0, 0, 0, 0, 0.4, 0.27, 0.15]);
// Repères d'un type de corps pour le shader : hauteurs comptées depuis l'œil (petits nombres, la précision du téléphone suffit).
export function faceGeo(kind) {
  if (GEO[kind]) return GEO[kind]; const g = FACE_GEO[kind]; if (!g) return NOGEO;
  const v = new Float32Array(g); v[3] -= g[5]; v[8] -= g[5]; v[9] -= g[5]; v[5] = 0; v[6] *= EYE_K; v[7] *= EYE_K; return (GEO[kind] = { value: v });
}
export function faceFx(iris) { const v = new Float32Array(FX_REST); if (iris) { v[9] = iris[0]; v[10] = iris[1]; v[11] = iris[2]; } return { value: v }; }
// Pose une expression (7 nombres de face_mood.js) et le regard dans l'uniforme d'un être.
export function setFx(v, e, gx = 0, gy = 0) { v[0] = e[0]; v[1] = e[1]; v[2] = e[2]; v[3] = e[3]; v[4] = e[4]; v[5] = e[5]; v[6] = gx; v[7] = gy; v[8] = e[6]; return v; }

export const FACE_PARS = 'uniform vec4 uFg[4]; uniform vec4 uFx[3];\nfloat fGs(float x, float s) { x /= s; return exp(-x * x); }\n';
export const FACE_GLSL = /* glsl */`
if (vFuv.y >= 0.) { float h_k = smoothstep(.15, .55, vBN.z) * step(0., vBP.z), h_t = smoothstep(-.7, .4, vBN.z);
  if (uFaceOn > .5) c_col = mix(c_col, c_col * textureGrad(uFace, vFuv, h_fx, h_fy).rgb * 2., h_k);
  if (uFg[3].w > .5 && h_k > .01) {
    vec2 f_p = vec2(uFg[0].x * (vFuv.x - .5) + uFg[0].z, uFg[0].w - uFg[0].y * vFuv.y);
    float f_k = uFg[2].w, f_w = max(length(uFg[0].xy * h_fx), length(uFg[0].xy * h_fy)) + 1e-6, f_s = f_p.x < 0. ? -1. : 1., f_ax = abs(f_p.x);
    float f_br = uFx[0].x + uFx[2].x * f_s * .6, f_sl = uFx[0].y, f_op = clamp(uFx[0].z, 0., 1.5), f_sm = clamp(uFx[0].w + uFx[2].x * f_s * .5, -1., 1.), f_jw = clamp(uFx[1].x, 0., 1.);
    float f_an = max(-f_sl, 0.), f_sd = max(f_sl, 0.), f_up0 = max(f_sm, 0.); vec4 f_E = uFg[1];

    float f_ck = fGs(f_ax - .04 * f_k, .02 * f_k) * fGs(f_p.y + .028 * f_k, .015 * f_k);
    c_col *= mix(vec3(1.), vec3(1.14, .86, .84), clamp(uFx[1].y, 0., 1.) * (.45 + .55 * f_ck) * h_t);
    c_col = mix(c_col, vec3(dot(c_col, vec3(.2126, .7152, .0722))) * vec3(1.06, 1.1, 1.14), .3 * clamp(-uFx[1].y, 0., 1.) * h_t);
    c_col *= 1. - .42 * f_an * h_k * (1. - smoothstep(.0007 * f_k, .0024 * f_k, abs(f_ax - .0045 * f_k))) * fGs(f_p.y - uFg[2].x + .002 * f_k, .0065 * f_k);

    float f_mw = uFg[2].z * (1. + .16 * f_up0 - .16 * f_jw * (1. - f_up0) - .05 * max(-f_sm, 0.)), f_lx = f_ax / f_mw, f_l2 = f_lx * f_lx, f_in = max(1. - f_l2, 0.);
    float f_my = uFg[2].y + f_k * .0068 * f_sm * (f_l2 - .3), f_dy = f_p.y - f_my, f_o = f_jw * .013 * f_k * sqrt(f_in);
    vec2 f_fa = vec2(f_mw * .72 + .004 * f_k, uFg[2].y + .017 * f_k), f_fb = vec2(f_mw * 1.22, uFg[2].y - .003 * f_k) - f_fa, f_fq = vec2(f_ax, f_p.y) - f_fa;
    float f_fd = length(f_fq - f_fb * clamp(dot(f_fq, f_fb) / dot(f_fb, f_fb), 0., 1.));
    c_col *= 1. - .15 * f_up0 * h_k * (1. - smoothstep(.0012 * f_k, .0065 * f_k, f_fd));
    float f_up = .0074 * f_k * f_in * (f_lx < .22 ? .88 + f_lx * .55 : 1.) * (1. - .18 * f_up0), f_lo = .0088 * f_k * f_in * (1. - .12 * f_up0);
    float f_du = f_dy - f_o * .3, f_dl = -f_dy - f_o * .7, f_on = step(f_lx, 1.);
    float f_lip = f_on * max(clamp(f_du / f_w + .5, 0., 1.) * (1. - smoothstep(f_up * .72, f_up * 1.15 + 1e-5, f_du)), clamp(f_dl / f_w + .5, 0., 1.) * (1. - smoothstep(f_lo * .72, f_lo * 1.15 + 1e-5, f_dl)));
    c_col *= mix(vec3(1.), vec3(.96, .68, .67), (.46 + .44 * uFg[3].y) * f_lip * h_k);
    c_col *= 1. + vec3(.24, .16, .13) * fGs(f_ax, f_mw * .55) * fGs(f_dl - .0042 * f_k, .0038 * f_k) * h_k;
    float f_lt = max(.0036 * f_k, f_w * 1.1);
    c_col *= mix(vec3(1.), vec3(.48, .34, .34), (1. - smoothstep(.88, 1.12, f_lx)) * (1. - smoothstep(f_lt * .4, f_lt, abs(f_dy + .0011 * f_k * f_l2))) * h_k);
    float f_cv = f_on * clamp(-f_du / f_w + .5, 0., 1.) * clamp(-f_dl / f_w + .5, 0., 1.) * smoothstep(0., .0012 * f_k, f_o);
    vec3 f_mc = mix(vec3(.05, .016, .016), vec3(.52, .49, .42), (1. - smoothstep(f_o * .34, f_o * .46 + 1e-5, -f_du)) * clamp(.25 + abs(f_sm), 0., 1.));
    c_col = mix(c_col, f_mc * c_occ, f_cv * h_k);

    float f_bx = (f_ax + .0025 * f_k * f_an - f_E.x * .98) / (f_E.z * 1.52);
    float f_ar = uFg[2].x + f_k * (.0034 * (1. + .6 * max(f_br, 0.)) * (1. - f_bx * f_bx) - .001 * f_bx + .0046 * f_br - .0038 * f_sl * f_bx);
    float f_bt = max(.0046 * f_k * (.62 + uFg[3].x * .48) * (1. - .35 * max(f_bx, 0.)), f_w * .6);
    float f_bm = (1. - smoothstep(.86, 1.12, abs(f_bx))) * (1. - smoothstep(f_bt * .48, f_bt * 1.22, abs(f_p.y - f_ar))) * (.6 + .34 * uFg[3].x);
    c_col = mix(c_col, mix(c_col * vec3(.34, .3, .29), uTint[4] * .55 * c_occ, .5), f_bm * h_k);

    vec2 f_e = vec2((f_ax - f_E.x) / f_E.z, f_p.y / f_E.w);
    float f_ld = max(1. - f_e.x * f_e.x, 0.), f_t0 = pow(f_ld + 1e-4, .6) * (1. - .1 * f_e.x), f_b0 = -.76 * pow(f_ld + 1e-4, .8), f_md = -.3 * f_ld, f_c = min(f_op, 1.), f_wd = max(f_op - 1., 0.);
    float f_bo = mix(f_md, f_b0, f_c) + f_b0 * .12 * f_wd + .3 * f_up0 * f_ld * f_c;
    float f_tp = max(mix(f_md, f_t0, f_c) + f_t0 * .32 * f_wd - (.36 * f_an * (.5 - .5 * f_e.x) + .3 * f_sd * (.5 + .5 * f_e.x)) * f_ld * f_c, f_bo);
    float f_a = f_w / f_E.w, f_i = clamp((f_tp - f_e.y) / f_a + .5, 0., 1.) * clamp((f_e.y - f_bo) / f_a + .5, 0., 1.) * step(1e-3, f_ld) * smoothstep(0., .1, f_tp - f_bo);
    float f_ln = (1. - f_i) * (1. - smoothstep(1., 1.14, abs(f_e.x))) * (1. - smoothstep(.1, max(.42 + .14 * uFg[3].z, f_a * 1.3), abs(f_e.y - f_tp)));
    c_col *= mix(vec3(1.), uFg[3].z > .5 ? vec3(.3, .25, .24) : vec3(.42, .35, .33), f_ln * h_k);
    vec2 f_q = vec2(f_p.x - f_s * f_E.x - uFx[1].z * f_E.z * .36, f_p.y - f_E.w * (.08 + uFx[1].w * .3));
    float f_r = length(f_q) / (f_E.w * .94), f_ra = f_a * 1.06;
    vec3 f_ey = mix(vec3(.82, .79, .75), uFx[2].yzw * (.78 + .68 * smoothstep(.45, .85, f_r)) + .02, 1. - smoothstep(.86 - f_ra, 1.02 + f_ra, f_r));
    f_ey = mix(f_ey, vec3(.04), 1. - smoothstep(.38 - f_ra, .48 + f_ra, f_r));
    f_ey *= .66 + .34 * smoothstep(0., .65, f_tp - f_e.y);
    f_ey = mix(f_ey, vec3(.96), (1. - smoothstep(.00088 * f_k, .00184 * f_k, length(vec2(f_q.x + f_E.w * .3, f_q.y - f_E.w * .28)))) * (1. - smoothstep(.0008, .002, f_w)));
    c_col = mix(c_col, sRGBTransferEOTF(vec4(f_ey, 1.)).rgb * c_occ, f_i * h_k); h_eye = f_i * h_k;
  }
}
`;
