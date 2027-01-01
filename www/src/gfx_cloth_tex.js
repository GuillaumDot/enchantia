// www/src/gfx_cloth_tex.js — Matières peintes des humains (refonte v22) : atlas partagé des pièces hm_* (albédo de modulation, normale,
// ORM) et décals de visage, lus par le shader des habits (gfx_cloth.js). Atlas 1024² en grille 4×4 (cellules de 256 px, gouttière de
// 24 px, zone utile 208 px) : cellule = matière (0..13 = régions de gfx_cloth, 14 paille, 15 corne). Albédo neutre à 128 (= ×1) qui se
// multiplie sur la teinte du PNJ : la teinte reste maîtresse, motifs, crasse, signes et marques passent par-dessus. Projection
// cylindrique dans la pose de repos (vBP) + projection du dessus selon la normale de repos (vBN) : rien ne dépend des UV des modèles.
// Visage : décal 512² par corps (RGB modulation de la peau) sur Mesh_Head, coordonnées tirées de sa boîte de repos ; sourcils, yeux et
// bouche sont dessinés par le shader selon l'expression de l'être (gfx_face.js).
// Coût : 0 draw call, 0 programme de plus ; Tier 0 (uDetail 0) et au loin : albédo seul. Tant que les atlas ne sont pas chargés
// (et sous Node), uHmOn = 0 : le rendu d'avant, à l'identique.
import * as THREE from '../vendor/three.module.min.js';
import { FACE_PARS, FACE_GLSL, faceGeo, faceFx, FX_REST } from './gfx_face.js';

export const HM_TILE = [0.14, 0.12, 0.16, 0.14, 0.16, 0.16, 0.30, 0.20, 0.14, 0.10, 0.25, 0.12, 0.24, 0.22, 0.15, 0.12]; // taille (m) d'une tuile par cellule
// Région 10 (couleur propre du modèle) -> cellule selon la pièce ; -1 = pas de texture (gemme du diadème, verre de la lanterne, reste).
const NAT = [[/^hm_tool_lantern/, -1], [/^hm_tool_|^hm_quiver/, 10], [/^hm_(basket|straw)/, 14], [/^hm_horned/, 15], [/^hm_(bedroll|bigpack|pack|rags)/, 1], [/^hm_vest/, 13]];
export const natCell = (key) => { const r = NAT.find((x) => x[0].test(key)); return r ? r[1] : -1; };
const FACE_OF = [[/^human_base_m$/, 'sculpt_m'], [/^human_base_m/, 'adult_m'], [/^human_base_f$/, 'sculpt_f'], [/^human_base_f/, 'adult_f'], [/^human_child_f$/, 'sculpt_cf'], [/^human_child_f/, 'child_f'], [/^human_child$/, 'sculpt_c'], [/^human_child/, 'child'], [/^human_infant/, 'infant']];
export const faceKind = (key) => { const r = FACE_OF.find((x) => x[0].test(key)); return r ? r[1] : null; };
const INFANT = [[-0.0575, 0.442, 0], [0.0575, 0.5685, 0.08]]; // boîte du visage du nourrisson (repère du maillage, modelé debout, face vers +Z : scripts/beings/human/infant.mjs)

// Attribut _hm (une fois par géométrie, au chargement comme _tuck) : x = cellule de la région 10 + 1 (0 : aucune), y = u du visage,
// z = v du visage + 1 (0 : hors visage). Tout à 0 = ni atlas ni visage : un mesh sans l'attribut retombe sur le rendu d'avant.
export function clothTexAttrs(key, scene) {
  if (!scene) return scene;
  const nat = natCell(key) + 1, face = faceKind(key);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const g = o.isMesh && o.geometry; if (!g || g.getAttribute('_hm')) return;
    const p = g.attributes.position, n = p.count, out = new Float32Array(n * 3), reg = g.getAttribute('_region');
    for (let i = 0; i < n; i++) out[i * 3] = nat;
    if (reg && g.getAttribute('color')) natColor(key, g.getAttribute('color'), reg);
    if (face === 'infant') faceInfant(p, reg, out);
    else if (face && o.name === 'Mesh_Head') faceHead(p, out);
    g.setAttribute('_hm', new THREE.BufferAttribute(out, 3));
  });
  return scene;
}
// Pièces v22 dont la couleur propre (régions 10, 12, 13 : bois, matelassé, fourrure) est un gris d'occlusion : la teinte de la pièce
// de main revient, multipliée par ce gris (le relief cuit reste). Une seule fois par géométrie (garde : l'attribut _hm).
const NAT_RGB = [[/gambeson/, [0.115, 0.063, 0.019]], [/cloak_fur|^hm_(fur|hide)/, [0.064, 0.035, 0.014]], [/^hm_rags/, [0.126, 0.081, 0.033]], [/^hm_apron/, [0.09, 0.05, 0.02]]];
export function natColor(key, col, reg) {
  const rgb = (NAT_RGB.find((x) => x[0].test(key)) || [0, [0.11, 0.07, 0.03]])[1]; let k = 0;
  for (let i = 0; i < col.count; i++) {
    const r = Math.round(reg.getX(i)); if (r !== 10 && r !== 12 && r !== 13) continue;
    const a = col.getX(i), b = col.getY(i), c = col.getZ(i), hi = Math.max(a, b, c); if (hi < 0.3 || hi - Math.min(a, b, c) > 0.03) continue;
    const s = hi / 0.72; col.setXYZ(i, rgb[0] * s, rgb[1] * s, rgb[2] * s); k++;
  }
  if (k) col.needsUpdate = true; return k;
}
function faceHead(p, out) { // u = 0,5 + x / W ; v = (ymax − y) / H, boîte de repos de la tête
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const W = x1 - x0 || 1, H = y1 - y0 || 1;
  for (let i = 0; i < p.count; i++) { out[i * 3 + 1] = 0.5 + p.getX(i) / W; out[i * 3 + 2] = 1 + (y1 - p.getY(i)) / H; }
}
function faceInfant(p, reg, out) { // sommets de peau (région 0) dans la boîte du visage (le poing n'y est pas)
  const [lo, hi] = INFANT, W = hi[0] - lo[0], H = hi[1] - lo[1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if ((reg && Math.round(reg.getX(i)) !== 0) || y < lo[1] || z < lo[2]) continue;
    out[i * 3 + 1] = 0.5 + x / W; out[i * 3 + 2] = 1 + (hi[1] - y) / H;
  }
}

// Textures : atlas partagés par tous les PNJ (uniforms communs), un visage par type de corps. NoColorSpace (modulation linéaire),
// flipY false (cellule 0 en haut à gauche, v = 0 en haut du visage), bords bornés, mipmaps.
const U = { uHmAlb: { value: null }, uHmNrm: { value: null }, uHmOrm: { value: null }, uHmOn: { value: 0 }, uHmTile: { value: HM_TILE } };
const FACE = {}, NOFACE = { tex: { value: null }, on: { value: 0 }, geo: faceGeo('') }, NOFX = { value: new Float32Array(FX_REST) };
let asked = false, loader = null;
const web = () => typeof document !== 'undefined';
function load(url, done) {
  if (!loader) loader = new THREE.TextureLoader();
  const t = loader.load(url, () => { t.needsUpdate = true; done(t); }, undefined, () => {});
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  return t;
}
export function hmUniforms() { // uniforms communs (atlas chargés au premier PNJ affiché)
  if (!asked && web()) { asked = true; let n = 0; for (const [k, f] of [['uHmAlb', 'albedo'], ['uHmNrm', 'normal'], ['uHmOrm', 'orm']]) U[k].value = load(`./textures/gear/atlas_hm_${f}.webp`, () => { if (++n === 3) U.uHmOn.value = 1; }); }
  return U;
}
export function faceOf(key) { // { tex, on } partagé par type de corps ; on = 1 une fois l'image chargée
  const k = faceKind(key); if (!k) return NOFACE;
  if (!FACE[k]) { const f = FACE[k] = { tex: { value: null }, on: { value: 0 }, geo: faceGeo(k) }; if (web()) f.tex.value = load(`./textures/humans/face_${k}_albedo.webp`, () => { f.on.value = 1; }); }
  return FACE[k];
}
// Avant le premier rendu (onBeforeCompile). iris : couleur des yeux (face_mood.eyeOf). L'expression de l'être vit dans userData.fx (face_fx.js).
export function setFace(mats, bodyKey, iris) { const f = faceOf(bodyKey), fx = faceFx(iris); for (const m of mats) { m.userData.face = f; m.userData.fx = fx; } return fx; }
export const faceUniforms = (m) => { const f = m.userData.face || NOFACE; return { uFace: f.tex, uFaceOn: f.on, uFg: f.geo, uFx: m.userData.fx || NOFX }; };

// GLSL (aucun commentaire dans les chaînes : le navigateur casse le module). vCell = cellule de l'atlas, constante par triangle (flat).
export const HM_VERT_PARS = 'attribute vec3 _hm;\nflat varying float vCell; varying vec2 vFuv; varying vec3 vBN;\n';
export const HM_VERT = 'vCell = abs(_region - 10.) < .5 ? _hm.x - 1. : _region; vFuv = vec2(_hm.y, _hm.z - 1.); vBN = normal;\n';
export const HM_PARS = /* glsl */`
uniform sampler2D uHmAlb, uHmNrm, uHmOrm, uFace; uniform float uHmOn, uFaceOn, uHmTile[16]; uniform mat3 normalMatrix;
` + FACE_PARS + /* glsl */`flat varying float vCell; varying vec2 vFuv; varying vec3 vBN;
void hmTap(int c, vec2 uv, vec2 gx, vec2 gy, bool full, out vec3 al, out vec3 nr, out vec3 orm) {
  const float ATLAS = 1024.0;
  vec2 cellOrg = vec2(float(c - (c / 4) * 4), float(c / 4)) * 0.25;
  vec2 tileMin = cellOrg + vec2(24.0 / ATLAS);
  vec2 tileMax = cellOrg + vec2(232.0 / ATLAS);
  vec2 tileSize = tileMax - tileMin;
  gx *= tileSize; gy *= tileSize;
  float rho = max(length(gx), length(gy)) * ATLAS;
  float lod = clamp(log2(max(rho, 1e-8)), 0.0, 6.0);
  float scl = min(exp2(lod) / max(rho, 1e-8), 1.0);
  if (rho < 1.0) scl = 1.0 / max(rho, 1e-8);
  gx *= scl; gy *= scl;
  vec2 uvA = tileMin + fract(uv) * tileSize;
  float halfTexel = 0.5 * exp2(lod) / ATLAS;
  uvA = clamp(uvA, tileMin + vec2(halfTexel), tileMax - vec2(halfTexel));
  al = textureGrad(uHmAlb, uvA, gx, gy).rgb;
  if (full) { nr = textureGrad(uHmNrm, uvA, gx, gy).rgb; orm = textureGrad(uHmOrm, uvA, gx, gy).rgb; } else { nr = vec3(.5, .5, 1.); orm = vec3(1., .5, 0.); }
}
`;
// Dans ALBEDO, juste après c_col (avant les motifs). h_s : grain de peau des corps sculptés, adouci (homme 0,4, femme 0,3, enfant 0,2) : entier, il dessinait une barbe de trois jours à tous.
// Dérivées prises hors des branches ; la couture de l'angle (dos) est recousue.
export const HM_ALBEDO = /* glsl */`
vec2 h_b = vec2(c_a * .22, vBP.y), h_gx = dFdx(h_b), h_gy = dFdy(h_b), h_tx = dFdx(vBP.xz), h_ty = dFdy(vBP.xz), h_fx = dFdx(vFuv), h_fy = dFdy(vFuv);
h_gx.x -= 1.3823 * sign(h_gx.x) * step(.6911, abs(h_gx.x)); h_gy.x -= 1.3823 * sign(h_gy.x) * step(.6911, abs(h_gy.x));
float h_on = uHmOn * step(-.5, vCell), h_eye = 0.; bool h_full = uDetail > .5 && c_mid > .01; vec3 h_n = vec3(.5, .5, 1.), h_orm = vec3(1., .5, 0.);
if (h_on > .5) { int h_c = c_skin > .5 ? 0 : clamp(int(vCell + .5), 0, 15); float h_t = 1. / uHmTile[h_c], h_w = smoothstep(.55, .85, abs(vBN.y));
  vec3 h_a1, h_n1, h_o1, h_a2 = vec3(.5), h_n2 = h_n, h_o2 = h_orm;
  hmTap(h_c, h_b * h_t, h_gx * h_t, h_gy * h_t, h_full, h_a1, h_n1, h_o1);
  if (h_w > 0.) hmTap(h_c, vBP.xz * h_t, h_tx * h_t, h_ty * h_t, h_full, h_a2, h_n2, h_o2);
  float h_s = c_skin > .5 && uFg[3].w > 1.5 ? .1 + .3 * uFg[3].x : 1.;
  c_col *= mix(vec3(1.), mix(h_a1, h_a2, h_w) * 2., h_s); h_n = mix(vec3(.5, .5, 1.), mix(h_n1, h_n2, h_w), h_s); h_orm = mix(vec3(1., .5, 0.), mix(h_o1, h_o2, h_w), vec3(h_s, 1., 1.));
  if (h_full) c_col *= mix(1., h_orm.r, .6); }
` + FACE_GLSL;
export const HM_ROUGH = 'if (h_on > .5 && h_full) roughnessFactor = mix(roughnessFactor, h_orm.g, .7);\nroughnessFactor = mix(roughnessFactor, .15, h_eye);\n';
export const HM_METAL = 'if (h_on > .5 && h_full && (abs(vCell - 6.) < .5 || abs(vCell - 11.) < .5)) metalnessFactor = h_orm.b * .95;\n';
export const HM_NORMAL = 'if (h_on > .5 && h_full) { vec3 h_v = h_n * 2. - 1.; normal = normalize(normal + normalMatrix * (vec3(cos(c_a), 0., -sin(c_a)) * h_v.x + vec3(0., 1., 0.) * h_v.y) * .8 * c_near); }\n';
