// www/src/gfx_surface.js — Matières des modèles .glb (objets, armes, charrettes, bêtes) : la matière se lit dans le nom du matériau
// Grok (wood_barrel, iron_hoop, fur_dark, eye_amber…) et règle le fil du bois, le brossé et la rouille du fer, le grain de la pierre
// et du cuir, la trame des toiles, les mèches du pelage, les brins du chaume, l'éclat des yeux la nuit, la rugosité de chacun.
// Le détail est calculé dans le repère de l'objet, en mètres : il reste collé à une charrette qui roule ou à une bête qui court
// (l'ancien grain, en coordonnées du monde, glissait sur tout ce qui bouge). 0 texture, 0 draw call ; s'efface au loin et au Tier 0.
import * as THREE from '../vendor/three.module.min.js';

export const SURF = Object.freeze({ none: 0, wood: 1, metal: 2, stone: 3, leather: 4, cloth: 5, fur: 6, straw: 7, bone: 8, eye: 9, skin: 10 });
const W = (k, words) => [new RegExp('(?<![a-z])(' + words + ')(?![a-z])'), k]; // mot entier : « chair » n'est pas « hair »
const RULES = [ // premier motif trouvé ; l'ordre compte (œil avant pelage, cuir avant métal)
  W(SURF.eye, 'eye|glow|coals|crystal|glass|wax'), W(SURF.leather, 'leather|grip|strap|belt|saddle|bridle|boot|wrap'),
  W(SURF.fur, 'fur|wool|fleece|mane|hair|ruff|bristle|feathers?|coat|tail|whisker|hide'), W(SURF.bone, 'bone|ivory|horn|antler|tusk|claw|hoof|teeth|beak|crest'),
  W(SURF.skin, 'skin|flesh|nose|snout|udder|maw|comb|scales?|fin'), W(SURF.straw, 'straw|thatch|haystack|hay|reed|basket|herb|crop|weeds|net'),
  W(SURF.cloth, 'cloth|linen|sack|awning|banner|blanket|shroud|rug|cushion|rope|sails|laundry|robe|tunic|gambeson|sash|tassel|bowstring|paint'),
  W(SURF.metal, 'iron|steel|blade|metal|mail|plate|brass|pewter|buckle|hoop|rim|band|bit|hinge|silver|gold|copper|starsteel|bolt|edge|boss|ferrule|guard|fuller|anvil|hook|pot|keyhole'),
  W(SURF.stone, 'stone|rock|rubble|slate|pillar|cornice|voussoir|arch|castle|ruin|grave|coping|clay|ore|coal|vein|statue|dais|hearth|mantel|soot|ash|charcoal|earth'),
  W(SURF.wood, 'wood|timber|haft|bark|board|oak|pine|birch|log|barrel|crate|hull|pole|peg|door|table|chair|chest|bookshelf|cupboard|lid|groove|oar[lr]?|wall|seam|stump|bow|mill|throne|signpost|cart|fence|bench|bed|woodpile')
];
const RUST = /(?<![a-z])(iron|hoop|rim|band|hinge|pot)(?![a-z])/, _b = new THREE.Box3(), _s = new THREE.Vector3();

export function surfaceOf(name, path) { // nom du matériau d'abord, sinon nom des nœuds -> matière (SURF.none si inconnu)
  for (const n of [String(name || '').toLowerCase(), String(path || '').toLowerCase()]) for (const [re, k] of RULES) if (re.test(n)) return k;
  return SURF.none;
}

export function surfUniform(mesh, name, path) { // (matière, axe du fil = plus grande dimension de la pièce, graine, fer brut) pour un matériau de ce mesh
  const k = surfaceOf(name, path), g = mesh.geometry; let ax = 1, seed = 0;
  if (g && g.attributes.position) {
    if (!g.boundingBox) g.computeBoundingBox();
    _b.copy(g.boundingBox).getSize(_s).multiply(mesh.scale); ax = _s.x >= _s.y && _s.x >= _s.z ? 0 : _s.z >= _s.y ? 2 : 1;
    if (k === SURF.fur) ax = _s.z >= _s.x ? 2 : 0; // pelage : couché le long du corps, jamais debout
    seed = ((g.attributes.position.count * 31 + String(name).length * 7) % 97) / 97;
  }
  return new THREE.Vector4(k, ax, seed, k === SURF.metal && RUST.test(String(name || '').toLowerCase()) ? 1 : 0);
}

export const SURFACE = Object.freeze({
  pars: /* glsl */`uniform vec4 uSurf, uMkB, uMkC, uMkT; varying vec4 vLP;\n`,
  mk: Object.freeze({ uMkB: { value: new THREE.Vector4() }, uMkC: { value: new THREE.Vector4() }, uMkT: { value: new THREE.Vector4(0, 0, 0, 0) } }), // sang d'une bête (gfx_wounds.js), robe d'une bête légendaire (uMkT : couleur, part) ; zéro partout ailleurs
  // Après project_vertex (V_WORLD) : position de repos en mètres dans le repère de l'objet ; w = teinte propre à l'objet (variété entre voisins).
  vert: /* glsl */`
#ifdef USE_INSTANCING
mat4 _sm = modelMatrix * instanceMatrix;
#else
mat4 _sm = modelMatrix;
#endif
vLP = vec4(position * vec3(length(_sm[0].xyz), length(_sm[1].xyz), length(_sm[2].xyz)), vn2(_sm[3].xz * .13 + 7.));`,
  // Après color_fragment : diffuseColor.rgb = couleur du matériau x couleur des sommets.
  albedo: /* glsl */`
int s_k = int(uSurf.x + .5); float s_px = length(fwidth(vLP.xyz)), s_near = (1. - smoothstep(.004, .012, s_px)) * uDetail, s_mid = (1. - smoothstep(.03, .09, s_px)) * uDetail;
vec3 s_ax = uSurf.y < .5 ? vec3(1., 0., 0.) : uSurf.y < 1.5 ? vec3(0., 1., 0.) : vec3(0., 0., 1.), s_c = vLP.xyz - s_ax * dot(vLP.xyz, s_ax);
float s_al = dot(vLP.xyz, s_ax), s_ac = s_c.x + s_c.y * 1.31 + s_c.z * 1.73 + uSurf.z * 9., s_ro = -1., s_gl = 0., s_n = 0.;
diffuseColor.rgb *= mix(vec3(.92, 1., .9), vec3(1.12, 1.03, .88), vLP.w);
if (s_k == 6) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3333))), diffuseColor.rgb, .8) * mix(1.2, .88, smoothstep(-.5, .7, vWN.y)); // pelage : teinte moins vive, ventre clair, dos sombre
if (uDetail > .5) {
  if (s_k == 1) { s_n = vn2(vec2(s_al * 2.4, s_ac * 46.)); diffuseColor.rgb *= mix(1., (.74 + .5 * s_n) * (.86 + .3 * vn2(vec2(s_al * .6, s_ac * 7.))), s_mid); s_ro = .72 + .2 * s_n; } // bois : fil, veines larges
  else if (s_k == 2) { s_n = vn2(vec2(s_al * 5., s_ac * 240.)); s_gl = smoothstep(.52, .82, vn2(vLP.xy * 9. + vLP.z * 7. + uSurf.z * 31.)) * uSurf.w;
    diffuseColor.rgb = mix(diffuseColor.rgb * (1. + .2 * (s_n - .5) * s_near), vec3(.19, .085, .04), s_gl * .6 * s_mid); s_ro = mix(.3 + .14 * s_n * s_near, .8, s_gl); } // métal : brossé ; fer brut : rouille
  else if (s_k == 3) { s_n = vn2(vLP.xz * 38. + vLP.y * 23.); diffuseColor.rgb *= 1. + (s_n - .5) * .3 * s_mid; s_ro = .9;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .095, .045), smoothstep(.55, .8, vn2(vLP.xz * 2.3 + uSurf.z * 17.)) * smoothstep(.3, .8, vWN.y) * .45 * s_mid); } // pierre : grain, lichen sur le dessus
  else if (s_k == 4) { s_n = vn2(vLP.xy * 170. + vLP.z * 130.); diffuseColor.rgb *= 1. + (s_n - .5) * .24 * (.3 + .7 * s_near); s_ro = .44 + .2 * s_n; }                              // cuir
  else if (s_k == 5) { diffuseColor.rgb *= 1. + .12 * sin(s_al * 640.) * sin(s_ac * 520.) * s_near; s_ro = .94; }                                                                 // toile
  else if (s_k == 6) { s_n = vn2(vec2(s_al * 9., s_ac * 70.)); diffuseColor.rgb *= .84 + .32 * s_n * s_mid + .16 * (1. - s_mid); s_ro = .93; }                                               // pelage : mèches
  else if (s_k == 7) { s_n = vn2(vec2((vLP.x + vLP.z) * 40., vLP.y * 2.6)); diffuseColor.rgb *= mix(1., .76 + .48 * s_n, s_mid); s_ro = .78; }                                      // chaume, paille, osier
  else if (s_k == 8) { diffuseColor.rgb *= .9 + .2 * vn2(vec2(s_al * 30., s_ac * 6.)) * s_mid; s_ro = .42; }                                                                      // os, corne
  else if (s_k == 9) s_ro = .14; else if (s_k == 10) s_ro = .58;
  else diffuseColor.rgb *= .88 + .24 * vn2(vLP.xz * 9. + vLP.y * 7.) * s_mid;
}
if (uMkT.w > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, uMkT.rgb * (.18 + .82 * smoothstep(0., .16, dot(diffuseColor.rgb, vec3(.3, .55, .15)))), uMkT.w);
float s_bw = 0.;
if (abs(uMkB.x) + uMkB.y > 0. && s_k != 9 && s_k != 2) { // sang sur la bête (gfx_wounds.js) : un flanc (côté = signe), le museau ; coulures vers le bas
  vec3 s_d = vLP.xyz - uMkC.xyz; float s_L = uMkC.w, s_g = uMkB.w > 1.5 ? 1. : .72, s_bn = vn2(vLP.xy * 19. + vLP.z * 13.) - .5, s_fl = abs(uMkB.x);
  vec2 s_q = vec2(s_d.y - .05 * s_L, s_d.z); s_q.x *= s_q.x < 0. ? .45 : 1.; float s_rf = (.07 + .035 * s_fl) * s_L * s_g;
  if (s_fl > 0.) s_bw = (1. - smoothstep(s_rf * .6, s_rf, length(s_q) + s_bn * s_rf * .7)) * step(0., s_d.x * uMkB.x);
  vec3 s_m = s_d - vec3(0., .22, .42) * s_L; s_m.y *= s_m.y < 0. ? .5 : 1.; float s_rm = (.04 + .02 * uMkB.y) * s_L * s_g;
  if (uMkB.y > 0.) s_bw = max(s_bw, 1. - smoothstep(s_rm * .6, s_rm, length(s_m) + s_bn * s_rm * .7));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.07, .022, .014), s_g > .9 ? vec3(.3, .012, .01) : vec3(.15, .02, .012), uMkB.z), s_bw * .92);
}`,
  rough: /* glsl */`if (s_ro >= 0.) roughnessFactor = s_ro;\nroughnessFactor = mix(roughnessFactor, .3, s_bw * uMkB.z);\n`,
  // Avant opaque_fragment. Acteurs (bêtes) : rebond du sol, pelage duveteux à contre-jour ; yeux : reflet de braise la nuit.
  actor: /* glsl */`
{ float s_f = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  outgoingLight += diffuseColor.rgb * (uSunCol * (.34 - .24 * vWN.y) + vec3(.01, .014, .022) * (1. + uNightFactor));
  if (s_k == 6) outgoingLight += diffuseColor.rgb * (uSunCol + .02) * s_f * s_f * s_f * 1.1; }\n`,
  eye: /* glsl */`if (s_k == 9) outgoingLight += diffuseColor.rgb * (.5 + 2.2 * uNightFactor);\n`
});
