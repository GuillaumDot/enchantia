// www/src/gfx_marks.js — Les marques peintes sur les humains riggés, dans le même programme que les habits (gfx_cloth.js) : sang frais
// luisant puis séché, coulures vers le bas, trous déchirés qui laissent voir la peau ou la chemise, pièce cousue au point, bandage
// de lin qui rougit, attelle de bois liée, entaille, bleu, cicatrice, pâleur. Zone du corps = os dominant du sommet (attribut _zone,
// calculé une fois par géométrie au chargement) ; place dans la zone = point d'ancrage en pose de repos, décalé par la graine du PNJ.
// Coût : 7 vec4 par PNJ dans un programme partagé ; 0 texture, 0 draw call, 0 programme de plus. Rien si l'être n'a aucune marque.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { marksOf, pastScars, MARK } from './wounds.js';

const ZB = [[/Head|Neck/, 1], [/(Arm|Hand)_?L/, 2], [/(Arm|Hand)_?R/, 3], [/(Leg|Foot)_?L/, 4], [/(Leg|Foot)_?R/, 5]], DONE = new WeakMap(), M = {}, N = {};
export const zoneOfBone = (name) => { for (const [re, z] of ZB) if (re.test(name || '')) return z; return 0; };
// Corps à 74 os : l'os du jeu dont un os ajouté descend (doigt -> Hand, lèvre -> Head). Toute lecture « par os » d'une peau passe par lui.
const GAME = /^(Hips|Spine|Chest|Neck|Head|Cape|(Upper|Lower)(Arm|Leg)_[LR]|(Hand|Foot)_[LR])$/;
zoneOfBone.host = (b) => { let o = b; while (o && !GAME.test(o.name) && o.parent && o.parent.isBone) o = o.parent; return o && GAME.test(o.name) ? o.name : (b && b.name) || ''; };

// Attribut _zone (0-5, 6 = outil ou pièce rigide : jamais marqué) : os au plus fort poids de chaque sommet. Une fois par géométrie.
export function zoneAttr(o) {
  const g = o.geometry; if (!g || g.getAttribute('_zone')) return;
  let a = DONE.get(g);
  if (!a) {
    const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), n = g.getAttribute('position').count, out = new Float32Array(n).fill(6);
    if (o.isSkinnedMesh && si && sw && o.skeleton) {
      const z = o.skeleton.bones.map((b) => zoneOfBone(zoneOfBone.host(b)));
      for (let i = 0; i < n; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } out[i] = z[best] ?? 0; }
    }
    a = new THREE.BufferAttribute(out, 1); DONE.set(g, a);
  }
  g.setAttribute('_zone', a);
}

export function markUniforms() { return { uMk: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uMk0: { value: new THREE.Vector4(0, 0, 0, 0) } }; } // Vector4() vaut (0, 0, 0, 1) : tout corps neuf naissait couvert de bleus jaunis

// Remplit les uniformes de l'être i : par zone (sang, déchirure + 4 pièce, plaie + 4 bandage + 8 attelle, bleu + 4 cicatrice),
// puis (fraîcheur du sang 0-1, pâleur 0-1, violence à l'écran 1-2, au moins une marque). Retourne true s'il y a quelque chose à peindre.
export function markView(s, i, U) {
  const n = getNpc(s, i, N), e = s.ext[i], m = marksOf(e, M), past = pastScars(n, e), sp = (e && e.splint) | 0, V = U.uMk.value;
  const nowH = s.day * 24 + s.minute / 60, bleed = n.injuryFlags & 32, r = n.hp / Math.max(1, n.maxHp);
  let any = 0, worst = 0;
  for (let z = 0; z < 6; z++) if (m.cut[z] > m.cut[worst]) worst = z;
  for (let z = 0; z < 6; z++) {
    const blood = Math.max(m.blood[z], bleed && z === worst ? 2 : 0), spl = z >= 2 && (sp >> (z - 2)) & 1, scar = (m.scar[z] && !m.cut[z]) || (past >> z) & 1;
    V[z].set(blood, m.tear[z] + 4 * m.patch[z], m.cut[z] + 4 * m.band[z] + 8 * spl, m.bruise[z] + 4 * (scar ? 1 : 0));
    any |= blood | m.tear[z] | m.patch[z] | m.cut[z] | m.band[z] | spl | m.bruise[z] | (scar ? 1 : 0);
  }
  const fresh = bleed ? 1 : m.t ? Math.max(0, Math.min(1, 1 - (nowH - m.t) / MARK.fresh)) : 0, pale = r < MARK.pale ? (MARK.pale - r) / MARK.pale : 0;
  U.uMk0.value.set(fresh, pale, Math.max(1, s.settings.gore | 0), any || pale > 0 ? 1 : 0);
  return !!(any || pale > 0);
}

// GLSL : déclarations, sommet (zone), après l'albédo des habits (variables c_* de gfx_cloth.js), rugosité (sang humide luisant).
export const MARK_GLSL = Object.freeze({
  vert: 'attribute float _zone;\nflat varying float vZone;\n', // flat : un triangle à cheval sur deux os garde une seule zone (pas de zone 1-3 inventée entre 0 et 4)
  vbody: 'vZone = _zone;',
  pars: /* glsl */`uniform vec4 uMk[6]; uniform vec4 uMk0; flat varying float vZone;
const vec3 W_C[6] = vec3[6](vec3(0., 1.2, .1), vec3(.035, 1.7, .1), vec3(.225, 1.06, 0.), vec3(-.225, 1.06, 0.), vec3(.1, .56, .02), vec3(-.1, .56, .02));
const vec3 W_J[6] = vec3[6](vec3(.14, .2, 0.), vec3(.03, .04, 0.), vec3(0., .18, 0.), vec3(0., .18, 0.), vec3(0., .2, 0.), vec3(0., .2, 0.));
`,
  albedo: /* glsl */`
float w_wet = 0.;
if (uMk0.w > .5) {
  int w_z = int(clamp(vZone + .5, 0., 6.)); float w_g = uMk0.z > 1.5 ? 1. : .72;
  if (w_z < 6) {
    vec4 w_m = uMk[w_z]; vec3 w_c = W_C[w_z] + vec3(uStyle.w - .5, fract(uStyle.w * 7.31) - .5, 0.) * W_J[w_z], w_d = vBP - w_c;
    float w_n = vn2(vBP.xy * 23. + vBP.z * 17. + uStyle.w * 9.), w_r = length(w_d * vec3(1., .62, 1.));
    float w_te = mod(w_m.y, 4.), w_pa = step(3.5, w_m.y), w_cu = mod(w_m.z, 4.), w_ba = mod(floor(w_m.z * .25), 2.), w_sp = step(7.5, w_m.z), w_br = mod(w_m.w, 4.), w_sc = step(3.5, w_m.w);
    if (w_m.x > 0.) { // sang : tache au point touché, marbrée, bord plus sombre, coulures vers le bas ; frais et rouge puis brun ; moins vif en violence modérée
      float w_ra = (.035 + .04 * w_m.x) * w_g, w_dr = w_d.y < 0. ? length(w_d * vec3(1.8, .3, 1.8)) * (.8 + .7 * w_n) : 9., w_q = min(w_r, w_dr) + (w_n - .5) * w_ra * .9;
      float w_b = 1. - smoothstep(w_ra * .55, w_ra, w_q), w_rim = smoothstep(w_ra * .35, w_ra * .85, w_q) * w_b;
      vec3 w_bc = mix(vec3(.07, .022, .014), w_g > .9 ? vec3(.24, .016, .012) : vec3(.13, .02, .012), uMk0.x) * (.72 + .5 * vn2(vBP.xy * 61. + vBP.z * 43.)) * (1. - .45 * w_rim);
      c_col = mix(c_col, w_bc * (c_met > .5 ? 1.4 : 1.), w_b * (c_met > .5 ? .55 : .9)); w_wet = w_b * uMk0.x;
    }
    if (c_cloth + c_lea > .5 && w_te + w_pa > 0.) { // déchirure (par-dessus le sang : le trou est où la lame est passée), dessous la peau ou la chemise ; recousue : une pièce au point
      vec3 w_o = w_d + vec3(.03, .05, 0.) * (uStyle.w - .5); float w_t = length(w_o * vec3(1., 1.7, 1.)) + (w_n - .5) * .035;
      if (w_te > 0.) { float w_h = .014 + .017 * w_te, w_ho = 1. - smoothstep(w_h * .7, w_h, w_t), w_fr = smoothstep(w_h * 1.6, w_h, w_t) - w_ho;
        vec3 w_u = c_r == 5 || c_r == 7 || c_r == 12 ? uTint[1] * .55 : uTint[0] * .75; c_col = mix(c_col * (1. - .45 * w_fr), w_u, w_ho); }
      else { vec2 w_q = abs(w_o.xy); float w_e = max(w_q.x, w_q.y * .85), w_in = 1. - step(.05, w_e);
        c_col = mix(c_col, c_col * vec3(.72, .68, .62) + .01, w_in); c_col *= 1. - .5 * w_in * step(.043, w_e) * step(.5, fract((w_q.x + w_q.y) * 95.)); }
    }
    float w_a = atan(w_d.x, w_d.z), w_hb = w_z == 1 ? .026 : w_z == 0 ? .07 : .045;
    if (w_ba > .5) { // bandage de lin autour de la zone, rougi au milieu tant que la plaie est fraîche
      float w_bb = 1. - smoothstep(w_hb, w_hb + .006, abs(w_d.y)), w_se = smoothstep(.62, .2, w_n + abs(w_d.y) / w_hb * .35) * w_cu / 3.;
      vec3 w_li = vec3(.62, .58, .48) * (.86 + .14 * step(.5, fract(w_a * .8 + w_d.y * 42.)));
      c_col = mix(c_col, mix(w_li, vec3(.25, .03, .02), w_se * (.4 + .6 * uMk0.x) * w_g), w_bb);
    } else if (w_cu > 0. && c_skin > .5) { // plaie ouverte sur la peau : une entaille sombre en biais
      vec2 w_s = vec2(w_d.x + w_d.y, w_d.y - w_d.x + w_d.z * .6) * .7071;
      float w_l = (1. - smoothstep(.003, .004 + .003 * w_cu, abs(w_s.y))) * (1. - smoothstep(.018 + .012 * w_cu, .024 + .014 * w_cu, abs(w_s.x)));
      c_col = mix(c_col, vec3(.15, .014, .012), w_l * w_g); w_wet = max(w_wet, w_l * .6);
    }
    if (w_sp > .5) { // attelle : deux lattes devant et derrière, liées en haut et en bas
      float w_in = 1. - step(.15, abs(w_d.y)), w_sl = step(.9, abs(cos(w_a))) * w_in, w_ti = (1. - step(.011, abs(abs(w_d.y) - .1))) * w_in;
      c_col = mix(mix(c_col, vec3(.3, .2, .11) * (.8 + .4 * w_n), w_sl), vec3(.5, .46, .36), w_ti);
    }
    if (c_skin > .5) {
      if (w_br > 0.) c_col = mix(c_col, w_br > 1.5 ? vec3(.11, .05, .09) : vec3(.26, .22, .09), (1. - smoothstep(.02 + .01 * w_br, .04 + .016 * w_br, w_r + (w_n - .5) * .02)) * .65); // bleu, puis jaune
      if (w_sc > .5 && w_cu < .5) { vec2 w_s = vec2(w_d.x - w_d.y * .8, w_d.y + w_d.x * .8 + w_d.z * .5); // cicatrice : trait pâle, un peu en relief
        c_col = mix(c_col, c_col * vec3(1.3, 1.08, 1.02) + .015, (1. - smoothstep(.0025, .0045, abs(w_s.y))) * (1. - smoothstep(.022, .03, abs(w_s.x)))); }
    }
  }
  if (c_skin > .5) c_col = mix(c_col, vec3(dot(c_col, vec3(.3333))) * 1.1, uMk0.y * .55); // pâleur de celui qui a perdu son sang
}
`,
  rough: 'roughnessFactor = mix(roughnessFactor, .26, w_wet);\n'
});
