// www/src/gfx_cloth.js — Matières des habits (humains riggés) : un seul programme, la matière vient du numéro de région du sommet.
// Lin, laine, cuir, peau, cheveux, plates, mailles, matelassé, fourrure : rugosité et reflet propres, trame, grain, anneaux, losanges
// piqués, mèches ; plis des longues étoffes (relief + creux sombres), motifs par PNJ (rayures, carreaux, mi-parti, bandes, pièces),
// crasse des bas de vêtements, lumière de rebond sur le côté à l'ombre, duvet des étoffes à contre-jour.
// Tout est calculé dans la pose de repos (attribut position) : le motif suit le tissu pendant l'animation, rien ne « nage ».
// Matières peintes (refonte v22) : atlas hm_* et visages par gfx_cloth_tex.js. Coût : 0 draw call, 0 programme de plus ; le détail fin s'efface avec la distance (fwidth) et au Tier 0 (uDetail).
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { MARK_GLSL, markUniforms } from './gfx_marks.js';
import { SIGN_PARS, SIGN_ALBEDO, SIGN_POST, SIGN_LIGHT, SIGN_ROUGH, signUniforms } from './gfx_signs.js';
import { CAP_N, CAPS_GLSL } from './cloth_caps.js';
import { HAIR_ALBEDO, HAIR_LIGHT } from './gfx_hair.js';
import { HM_VERT_PARS, HM_VERT, HM_PARS, HM_ALBEDO, HM_ROUGH, HM_METAL, HM_NORMAL, HM_ID, HM_ID_PARS, hmUniforms, faceUniforms } from './gfx_cloth_tex.js';

export const REGIONS = 14; // 0 peau 1 chemise 2 braies 3 cuir 4 cheveux 5 surcouche 6 plates 7 cape 8 coiffe 9 galon 10 naturel 11 mailles 12 matelassé 13 fourrure
const REMAP = [[/mail/, 6, 11], [/gambeson/, 10, 12], [/^hm_fur|cloak_fur/, 10, 13]]; // pièce .glb : région d'origine -> matière

export function clothRegions(key, scene) { // une fois par .glb chargé : les mailles, le matelassé et la fourrure reçoivent leur matière
  const r = REMAP.find((x) => x[0].test(key)); if (!r || !scene) return scene;
  scene.traverse((o) => {
    const a = o.isMesh && o.geometry.getAttribute('_region'); if (!a) return;
    const out = new Float32Array(a.count); for (let i = 0; i < a.count; i++) { const v = Math.round(a.getX(i)); out[i] = v === r[1] ? r[2] : v; }
    o.geometry.setAttribute('_region', new THREE.BufferAttribute(out, 1));
  });
  return scene;
}

const APRON_OF = new WeakMap(); // géométrie du tablier de cuir -> ses copies de toile (région 3 cuir -> 5 surcouche ; 1 lin de la chemise, noué sur une robe : cloth 2), une fois
export function clothApron(meshes, cloth) { // tablier de toile (meunier, aubergiste, paysan) ou de cuir (forgeron, maçon) : L.apron, harmony.js
  for (const m of meshes || []) {
    if (!m.isMesh) continue;
    const o = m.geometry.userData.leather || m.geometry, M = APRON_OF.get(o) || APRON_OF.set(o, []).get(o), to = cloth === 2 ? 1 : 5; let c = M[to];
    if (!c && cloth) {
      const a = o.getAttribute('_region'), out = new Float32Array(a.count); for (let i = 0; i < a.count; i++) { const v = Math.round(a.getX(i)); out[i] = v === 3 ? to : v; }
      c = o.clone(); c.userData = { leather: o }; c.setAttribute('_region', new THREE.BufferAttribute(out, 1)); M[to] = c;
    }
    m.geometry = cloth ? c : o;
  }
}

export function clothStyle(L) { // look (npc_look.js) -> motif de la surcouche, motif de la chemise, crasse 0..1, graine 0..1
  return new THREE.Vector4(+L.pat || 0, L.pat1 | 0, Math.max(0, Math.min(1, L.dirt ?? 0.2)), ((L.seed | 0) % 997) / 997);
}

const PARS = /* glsl */`uniform vec3 uTint[${REGIONS}]; uniform vec4 uStyle; uniform float uSkinK, uHC; varying float vReg; varying vec3 vBP;\n` + SIGN_PARS;

// La peau est bien plus claire que les étoffes et le décor (albédos sombres), sur lesquels le jour est exposé : au soleil elle sortait
// presque blanche quel que soit le teint. E = lumière reçue ; la peau en rend E × (1 + keep × k) / (1 + k × E) : un peu plus à l'ombre et la nuit,
// un tiers en plein soleil. mid : sous cette clarté un teint sombre est un peu relevé. sat : l'étalonnage sature, le teint choisi reste lisible. Rendu sans étalonnage (poupée du Sac) : userData.skinK = 0.
// Un quart de E est pris à la clarté du lieu (soleil) et non à celle du point : le côté à l'ombre d'un visage reste plus sombre que l'autre, le modelé se lit.
const SKIN = Object.freeze({ k: 2.2, keep: 0.17, sat: 0.68, mid: 0.3, flat: 0.72 });

// Après color_fragment : diffuseColor.rgb = gris cuit du modèle (occlusion) ou couleur propre (régions 10, 12, 13).
const ALBEDO = /* glsl */`
int c_r = int(clamp(vReg + .5, 0., ${REGIONS - 1}.));
float c_skin = max(float(c_r == 0), float(c_r == 1) * step(distance(uTint[0], uTint[1]), .0005)), c_lea = float(c_r == 3), c_hair = float(c_r == 4), c_mail = float(c_r == 11), c_met = max(float(c_r == 6), c_mail);
float c_quilt = float(c_r == 12), c_fur = float(c_r == 13), c_nat = float(c_r == 10), c_cloth = 1. - min(1., c_skin + c_lea + c_hair + c_met + c_fur + c_nat);
float c_px = length(fwidth(vBP)), c_near = (1. - smoothstep(.003, .009, c_px)) * uDetail, c_mid = (1. - smoothstep(.022, .06, c_px)) * uDetail;
float c_a = atan(vBP.x, vBP.z), c_u = c_a * .22, c_sd = uStyle.w * 37., c_ao = smoothstep(.06, .92, dot(diffuseColor.rgb, vec3(.3333)));
vec3 c_t = uTint[c_r]; float c_l = dot(c_t, vec3(.2126, .7152, .0722)), c_occ = .34 + .66 * c_ao, c_fa = 0., c_fd = 0., c_gl = 0.;
vec3 c_col = c_r == 10 || c_r > 11 ? diffuseColor.rgb * (c_r == 12 ? .86 : c_r == 13 ? .94 : 1.1) : c_t * c_occ * mix(1.24, c_skin > .5 ? 1. : .86, smoothstep(.04, c_skin > .5 ? ${SKIN.mid} : .42, c_l)); // teintes sombres relevées : l'habit se détache du sol ; la peau garde la sienne
c_col = mix(vec3(dot(c_col, vec3(.2126, .7152, .0722))), c_col, c_skin > .5 ? ${SKIN.sat} : c_cloth > .5 ? .8 : c_fur > .5 ? .64 : 1.); // teintures passées ; la peau, que l'étalonnage sature, reste à la teinte choisie
` + HM_ALBEDO + HAIR_ALBEDO + `float c_p = c_skin > .5 ? 0. : c_r == 5 ? uStyle.x : c_r == 1 ? uStyle.y : 0.;
if (c_p > .5) { vec3 c_c2 = mix(vec3(dot(uTint[9], vec3(.3333))), uTint[9], .78) * c_occ; float c_m, c_k = 1. - smoothstep(.02, .05, c_px) * .999;
  if (c_p < 1.5) c_m = mix(.4, smoothstep(.28, .33, abs(fract(c_a * 1.9099) - .5)), c_k);                                    // rayures (12 autour du corps)
  else if (c_p < 2.5) { vec2 c_q = abs(fract(vec2(c_a * 2.2282, vBP.y * 8.)) - .5); c_m = mix(.45, max(smoothstep(.3, .35, c_q.x), smoothstep(.3, .35, c_q.y)) * .8, c_k); } // carreaux
  else if (c_p < 3.5) c_m = step(0., vBP.x * (uStyle.w - .5));                                                                // mi-parti
  else if (c_p < 4.6) { float c_h = fract(c_p) * 2.; c_m = smoothstep(c_h + .1, c_h + .085, vBP.y) * smoothstep(c_h + .035, c_h + .045, vBP.y) + smoothstep(c_h + .028, c_h + .02, vBP.y); } // galon d'ourlet (deux bandes)
  else { c_m = step(.63, vn2(vec2(c_a * 2.6, vBP.y * 7.) + c_sd)) * .75 * c_k; c_c2 = c_col * .58 + .012; }                   // pièces rapportées
  c_col = mix(c_col, c_c2, c_m); }
if (c_r == 9) c_col *= 1.15;
` + SIGN_ALBEDO + `
if (uDetail > .5) {
  float c_n = vn2(vec2(c_a * 3.1, vBP.y * 6.3) + c_sd), c_low = smoothstep(1.32, .5, vBP.y);
  if (c_cloth > .5) { // plis : longs et creusés sur capes, robes et pans ; froissé court sur manches et braies
    float c_ph = c_a * 11. + sin(vBP.y * 4.5 + c_sd) * 1.5 + c_sd; c_fd = cos(c_ph) * .6 + cos(c_ph * 2. + 1.7) * .8;
    c_fa = c_mid * mix(.22, 1., c_low * float(c_r == 5 || c_r == 7)) * (1. - c_quilt * .7);
    c_col *= 1. - .26 * c_fa * (.5 - .5 * (sin(c_ph) * .6 + sin(c_ph * 2. + 1.7) * .4));
    c_col *= 1. - .16 * c_mid * float(c_r == 1 || c_r == 2 || c_r == 8) * smoothstep(.2, 1., sin(vBP.y * 44. + c_n * 7.)) * smoothstep(.3, .6, c_n);
    float c_wf = mix(.6, 1.4, uSg.y), c_w = c_r == 2 || c_r == 7 ? sin((c_u + vBP.y) * 610. * c_wf) : sin(c_u * 700. * c_wf) * sin(vBP.y * 700. * c_wf);                     // sergé de laine / toile de lin
    c_col *= 1. + mix(.2, .05, uSg.y) * c_w * c_near;                                                                          // toile grossière du pauvre, fine du riche (gfx_signs.js)
    if (c_quilt > .5) { vec2 c_d = fract(vec2(c_u + vBP.y, c_u - vBP.y) * 11.) - .5; c_col *= mix(1., .52 + .6 * smoothstep(0., .11, min(abs(c_d.x), abs(c_d.y))), c_mid); } // losanges piqués
    if (c_r == 9) c_col *= 1. + .3 * c_near * step(.5, fract(c_u * 55. + vBP.y * 55.));                                      // galon brodé
  } else if (c_lea > .5) { float c_g = vn2(vec2(c_u, vBP.y) * 170.); c_col *= 1. + (.2 * (c_g - .5) + .12 * (c_ao - .55)) * (.3 + .7 * c_near); c_gl = c_g * c_near; } // grain, arêtes patinées
  else if (c_fur > .5) c_col *= .78 + .44 * vn2(vec2(c_a * 46., vBP.y * 8. + c_n * 2.)) * (.4 + .6 * c_mid) + .13 * (1. - c_mid); // mèches de la fourrure ; les cheveux : gfx_hair.js
  else if (c_mail > .5) { vec2 c_q = vec2(c_u * 86., vBP.y * 86.); c_q.x += floor(c_q.y) * .5; float c_d = length(fract(c_q) - .5);
    c_col *= mix(.74, .42 + .8 * smoothstep(.48, .34, c_d) * smoothstep(.1, .24, c_d), c_near); }                              // anneaux rivés
  else if (c_met > .5) { c_gl = vn2(vec2(c_u * 34., vBP.y * 300.)) * c_near; c_col *= (.6 + .5 * c_ao) * (1. - .14 * c_gl); if (uStyle.z > .6) c_col = mix(c_col, vec3(.2, .09, .04) * c_occ, smoothstep(.55, .8, c_n) * .7); } // rayures, creux encrassés, rouille des pauvres
  float c_mud = smoothstep(.58, .02, vBP.y) * (.16 + .62 * uStyle.z) * (1. - c_skin * .6) * (.55 + .9 * c_n);                 // boue et poussière des bas
  c_col = mix(c_col, vec3(.085, .068, .05) * (.7 + .3 * c_ao), min(c_mud, .78));
  c_col *= 1. - uStyle.z * .3 * (c_cloth + c_lea) * smoothstep(.5, .78, vn2(vec2(c_a * 2.1, vBP.y * 2.9) - c_sd));           // taches
}
` + SIGN_POST + MARK_GLSL.albedo + `diffuseColor.rgb = c_col;
`; // marques : sang, déchirures, bandages, cicatrices (gfx_marks.js)
const ROUGH = /* glsl */`
float c_ro = c_skin * .56 + c_lea * (.44 + .2 * c_gl) + c_hair * .66 + c_fur * .95 + c_cloth * (c_r == 9 ? .6 : mix(.98, .82, uSg.y)) + c_met * (c_mail > .5 ? .52 : .27 + .2 * c_gl);
roughnessFactor = mix(c_ro, roughnessFactor, c_nat);
` + HM_ROUGH + SIGN_ROUGH + MARK_GLSL.rough;
const METAL = /* glsl */`metalnessFactor = mix(c_met * (c_mail > .5 ? .8 : .94), metalnessFactor, c_nat);\n` + HM_METAL;
const NORMAL = /* glsl */`if (c_fa > 0.) normal = normalize(normal - cross((viewMatrix * vec4(0., 1., 0., 0.)).xyz, normal) * c_fd * c_fa * .34);\n` + HM_NORMAL + `#ifdef HAIRCARD\nnormal *= faceDirection; { vec3 h_up = viewMatrix[1].xyz; normal = normalize(normal + h_up * max(0., .15 - dot(normal, h_up)) * .8); }\n#endif\n`;
// Avant opaque_fragment : rebond du sol et du ciel (le côté à l'ombre n'est plus noir), duvet des étoffes, peau traversée par la lumière.
const LIGHT = /* glsl */`
{ float c_f = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), c_f3 = c_f * c_f * c_f; vec3 c_al = diffuseColor.rgb * (1. - c_met * .85);
  outgoingLight += c_al * (uSunCol * (.2 - .15 * vWN.y) + vec3(.01, .014, .022) * (1. + uNightFactor));
  outgoingLight += c_al * (uSunCol * .7 + .02) * c_f3 * (c_cloth * .8 + c_fur * 1.2 + c_hair * .5);
  outgoingLight += c_al * vec3(.5, .13, .08) * uSunCol * c_skin * c_f * .5;
  float c_k = uSkinK * c_skin * (1. - h_eye); vec3 c_w = vec3(.2126, .7152, .0722); outgoingLight *= (1. + ${SKIN.keep} * c_k) / (1. + c_k * mix(2.4 * dot(uSunCol, c_w) + .25, dot(outgoingLight, c_w) / max(dot(c_al, c_w), .004), ${SKIN.flat}));
` + HAIR_LIGHT + SIGN_LIGHT + `}
`;

// Le corps rentre sous ce qui le couvre (wear.js L.tk, en mètres) : le long de sa normale de repos, avant morphs et squelette ; morceau
// par la zone de l'os (0 torse, 1 tête, 2-3 bras, 4-5 jambes) et la hauteur de repos (coude 1,15 m, genou 0,55 m). Attribut _tuck : 1 sur
// le corps, 0 sur les pièces (human_rig.js) ; un seul matériau par PNJ pour le corps et l'étoffe (deux matériaux du même programme
// qui alternent sur un même squelette étirent les pièces dans swiftshader).
const TUCK = 'float tkA = _zone < .5 ? uTk.x : _zone < 1.5 ? 0. : _zone < 3.5 ? (position.y > 1.15 * uTk2.y ? uTk.y : uTk.z) : (position.y > .55 * uTk2.y ? uTk.w : uTk2.x);\ntransformed -= normal * (tkA * max(_tuck, uTk2.z * step(.005, _tuck)));\n';

export function createClothMaterial(tint, style, metal = false, mk = markUniforms(), sg = signUniforms(), hair = false) { // matériau par PNJ : uTint[14] + uStyle + marques, programme partagé par tous
  const m = patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: metal ? 0.42 : 0.88, metalness: metal ? 0.85 : 0.12 }), { rimLight: true, grain: false });
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), tk = { value: new THREE.Vector4() }, tk2 = { value: new THREE.Vector3(0, 1, 0) }, cap = { value: new Float32Array(CAP_N * 8 + 8) }, capK = { value: metal ? 0 : 1 }, capS = { value: 1 }, skinK = { value: SKIN.k }; // capsules (gfx_caps.js) : rayons à 0 tant que le corps n'est pas proche ; plaques rigides
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r); sh.uniforms.uTint = { value: tint }; sh.uniforms.uStyle = { value: style }; sh.uniforms.uMk = mk.uMk; sh.uniforms.uMk0 = mk.uMk0; sh.uniforms.uTk = tk; sh.uniforms.uTk2 = tk2; sh.uniforms.uCap = cap; sh.uniforms.uCapK = capK; sh.uniforms.uCapS = capS; sh.uniforms.uSkinK = skinK; sh.uniforms.uHC = createClothMaterial.cut; Object.assign(sh.uniforms, sg, hmUniforms(), faceUniforms(m));
    sh.vertexShader = HM_VERT_PARS + HM_ID_PARS + 'attribute float _region; attribute float _tuck;\nvarying float vReg; varying vec3 vBP;\nuniform vec4 uTk; uniform vec3 uTk2;\n' + CAPS_GLSL.pars + MARK_GLSL.vert + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + HM_ID).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += h_idp; vReg = _region; vBP = position; ' + HM_VERT + MARK_GLSL.vbody + TUCK)
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + CAPS_GLSL.vert);
    sh.fragmentShader = PARS + HM_PARS + MARK_GLSL.pars + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + ALBEDO)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + ROUGH).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + METAL)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL).replace('#include <opaque_fragment>', LIGHT + '#include <opaque_fragment>');
  };
  m.defines = { ...m.defines, BEING: 1 }; if (hair) { m.defines.HAIRCARD = 1; m.side = THREE.DoubleSide; m.alphaToCoverage = true; } // cheveux et barbes de près : cartes découpées (gfx_hair.js)
  m.customProgramCacheKey = () => (hair ? 'clothhair' : 'cloth') + key;
  m.userData.tint = tint; m.userData.style = style; m.userData.tk = tk; m.userData.tk2 = tk2; m.userData.sg = sg; m.userData.cap = cap; m.userData.capK = capK; m.userData.capS = capS; m.userData.skinK = skinK; // uTk : de combien le corps rentre (seuls les sommets _tuck = 1 bougent)
  return m;
}
createClothMaterial.cut = { value: 0.02 }; // en dessous, le poil n'est pas dessiné ; 0,5 dans une cible sans anticrénelage (gfx_portrait.js)
createClothMaterial.SKIN = SKIN;
