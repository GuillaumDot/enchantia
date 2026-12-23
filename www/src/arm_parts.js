// www/src/arm_parts.js — Anatomie de ce qu'on tient (pur : 0 Three, 0 DOM, 0 aléa). Un objet n'est pas un chiffre : il a un endroit
// où on le prend (fusée de l'épée, manche de la hache, hampe de la lance, énarmes du bouclier, bas du manche de la torche, anse de la
// lanterne) et des endroits qui font mal, chacun à sa façon : le tranchant taille, la pointe perce, la tête de masse écrase, le
// pommeau et le talon de hampe sonnent, l'umbo du bouclier cogne, la flamme brûle. Le manche, lui, ne fait presque rien.
// Mètres le long de l'axe de l'objet, origine = prise de la main maîtresse, + vers la pointe ou le fer (repère d'arms_shape.js et
// de gfx_grip_tools.js). Une zone = [nom, y0, y1, genre (cut | thrust | blunt | burn), part des dégâts].
// La matière compte (MATTER) : le bois ne tranche pas (une épée de bois meurtrit), il est léger et frappe sec ; le bronze coupe
// moins net que le fer, l'acier mieux, l'astracier mieux encore ; le métal dur porte plus loin son choc. Le poids vient de
// data_gear.js (grammes) ; cg = où pèse l'objet par rapport à la main (une hache pèse en tête, une épée près de la garde) ;
// H = ce qu'il coûte à mouvoir (kg × bras de levier) : lu par arm_heft.js (maniement) et gfx_grip.js (tenue, inertie).
import { armOf } from './arms.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';

export const ZONE_FR = Object.freeze({ edge: 'Tranchant', point: 'Pointe', head: 'Tête', pommel: 'Pommeau', butt: 'Talon', haft: 'Manche', boss: 'Umbo', rim: 'Bord',
  flame: 'Flamme', body: 'Corps', lash: 'Lanière', limb: 'Branche', fist: 'Poing', shot: 'Trait', face: 'Plat' });
// edge : ce que vaut le fil (0 = ne tranche pas) ; hard : ce que le choc garde de sa force ; quick : matière vive en main ;
// spark : étincelles contre le fer ; dust : éclats et poussière au choc.
const M = (fr, edge, hard, quick, spark, dust) => Object.freeze({ fr, edge, hard, quick, spark, dust, metal: spark > 0 });
export const MATTER = Object.freeze({ wood: M('bois', 0, 0.6, 1, 0, 1), bronze: M('bronze', 0.8, 0.9, 0, 0.6, 0), iron: M('fer', 1, 1, 0, 1, 0), steel: M('acier', 1.2, 1.1, 0, 1, 0),
  silver: M('argent', 1, 0.85, 0, 0.8, 0), starsteel: M('astracier', 1.4, 1.2, 0, 1.3, 0), leather: M('cuir', 0.5, 0.4, 1, 0, 0), flesh: M('chair', 0, 0.5, 0, 0, 0) });

const Z = (n, y0, y1, kind, k = 1) => Object.freeze([n, y0, y1, kind, k]);
// Lame : fusée de longueur g centrée sur la main, tranchant de la garde à la pointe, pommeau derrière la main. stab : arme d'estoc.
function blade(L, g, o = {}) {
  const tip = Math.min(0.12, L * 0.14), e = Z('edge', g / 2 + 0.03, L - tip, 'cut', o.stab ? o.ek ?? 0.8 : 1), p = Z('point', L - tip, L, 'thrust', o.stab ? 1 : 0.85);
  return { g: [-g / 2, g / 2], cg: o.cg ?? L * 0.14, z: [o.stab ? p : e, o.stab ? e : p, Z('pommel', -g / 2 - 0.06, -g / 2, 'blunt', 0.35)] };
}
// Arme d'hast ou à manche : manche de x0 au fer, fer de h0 à h1 (kind dit ce qu'il fait), pointe en plus (hallebarde), talon.
const HEAD = { cut: 'edge', thrust: 'point', blunt: 'head' };
function haft(x0, h0, h1, kind, o = {}) {
  const z = [Z(HEAD[kind], h0, h1, kind, 1)]; if (o.point) z.push(Z('point', o.point[0], o.point[1], 'thrust', 0.8));
  z.push(Z('butt', x0, x0 + 0.04, 'blunt', 0.35), Z('haft', x0 + 0.04, h0 - 0.02, 'blunt', 0.3));
  return { g: [x0 + 0.04, h0 - 0.06], cg: o.cg ?? ((h0 + h1) / 2) * (o.hs ?? 0.6), z };
}
const shot = (kind, r, g1 = 0.07, l0 = 0.15) => ({ g: [-0.07, g1], cg: 0, shot: 1, z: [Z('shot', 0, 0, kind, 1), Z('limb', l0, r, 'blunt', 0.25)] });
const shield = (r, k = 1) => ({ g: [-0.1, 0.1], cg: 0, z: [Z('boss', -0.09, 0.09, 'blunt', k), Z('rim', r - 0.05, r, 'blunt', 0.8 * k), Z('face', 0.09, r - 0.05, 'blunt', 0.5 * k)] });

const PARTS = {
  knife: blade(0.24, 0.11), dagger: blade(0.34, 0.1, { stab: 1 }), seax: blade(0.46, 0.11), shortsword: blade(0.62, 0.11, { stab: 1 }), sword: blade(0.84, 0.15),
  falchion: blade(0.74, 0.12, { cg: 0.2 }), sabre: blade(0.8, 0.12), longsword: blade(1.1, 0.24), greatsword: blade(1.4, 0.3), rapier: blade(1.04, 0.11, { stab: 1, ek: 0.5 }),
  axe: haft(-0.2, 0.44, 0.7, 'cut', { hs: 0.75 }), greataxe: haft(-0.2, 0.88, 1.28, 'cut', { point: [1.24, 1.36], hs: 0.75 }), francisca: haft(-0.14, 0.18, 0.34, 'cut', { hs: 0.8 }),
  mace: haft(-0.18, 0.4, 0.56, 'blunt', { hs: 0.8 }), club: haft(-0.08, 0.25, 0.53, 'blunt'), morningstar: haft(-0.2, 0.5, 0.66, 'blunt', { hs: 0.8 }),
  flail: haft(-0.18, 0.5, 0.66, 'blunt', { hs: 0.85 }), warhammer: haft(-0.2, 0.46, 0.6, 'blunt', { point: [0.58, 0.68], hs: 0.8 }), maul: haft(-0.2, 0.9, 1.1, 'blunt', { hs: 0.85 }),
  warpick: haft(-0.2, 0.48, 0.6, 'thrust', { hs: 0.75 }),
  staff: { g: [-0.45, 0.95], cg: 0.1, z: [Z('head', 0.95, 1.2, 'blunt', 1), Z('butt', -0.6, -0.45, 'blunt', 0.9), Z('haft', -0.45, 0.95, 'blunt', 0.5)] },
  spear: haft(-0.7, 1.3, 1.56, 'thrust', { cg: 0.35 }), pike: haft(-1.2, 2.28, 2.48, 'thrust', { cg: 0.55 }), halberd: haft(-0.6, 1.06, 1.32, 'cut', { point: [1.36, 1.62], cg: 0.6 }),
  bill: haft(-0.6, 1.1, 1.5, 'cut', { point: [1.42, 1.58], cg: 0.55 }), pitchfork: haft(-0.5, 1.12, 1.42, 'thrust', { cg: 0.45 }), scythe: haft(-0.5, 1.1, 1.3, 'cut', { cg: 0.6 }),
  trident: haft(-0.6, 1.16, 1.46, 'thrust', { cg: 0.4 }), javelin: haft(-0.5, 0.86, 1.1, 'thrust', { cg: 0.2 }),
  bow: shot('thrust', 0.55), longbow: shot('thrust', 0.85), crossbow: shot('thrust', 0.5, 0.36, 0.4), sling: shot('blunt', 0.3),
  whip: { g: [-0.12, 0.12], cg: 0.1, z: [Z('lash', 0.3, 2, 'cut', 1), Z('haft', -0.12, 0.12, 'blunt', 0.4)] },
  knuckles: { g: [-0.04, 0.04], cg: 0, z: [Z('fist', 0, 0.06, 'blunt', 1)] }, fists: { g: [0, 0], cg: 0, z: [Z('fist', 0, 0.06, 'blunt', 1)] },
  shield: shield(0.38), buckler: shield(0.18, 0.85), kite: shield(0.5, 1.1), pavise: shield(0.65, 1.2)
};
// Ce qu'on tient sans que ce soit une arme : torche, lanterne, outils (clés = sortes de prise de grip.js). kg : poids propre.
const T = (kg, g0, g1, cg, ...z) => ({ kg, g: [g0, g1], cg, z });
const TOOLS = {
  torch: T(0.4, -0.16, 0.1, 0.12, Z('flame', 0.24, 0.36, 'burn', 1), Z('haft', -0.16, 0.24, 'blunt', 0.3)),
  lantern: { ...T(1.2, -0.02, 0.02, -0.2, Z('body', -0.32, -0.08, 'blunt', 0.4)), hang: 1 },
  spade: T(1.9, 0, 0.9, 0.6, Z('edge', 0.97, 1.22, 'cut', 0.7), Z('haft', 0.06, 0.95, 'blunt', 0.3)), shovel: T(2, -0.02, 1, 0.75, Z('face', 1.1, 1.42, 'blunt', 0.8), Z('haft', 0, 1.06, 'blunt', 0.3)),
  hoe: T(1.5, -0.02, 1.15, 0.8, Z('edge', 1.2, 1.32, 'cut', 0.6), Z('haft', 0, 1.2, 'blunt', 0.3)), fork: T(1.8, -0.02, 1.2, 0.7, Z('point', 1.26, 1.58, 'thrust', 0.8), Z('haft', 0, 1.25, 'blunt', 0.3)),
  pick: T(2.6, -0.04, 0.74, 0.7, Z('point', 0.78, 0.9, 'thrust', 1), Z('haft', 0, 0.78, 'blunt', 0.3)), scythe: T(2.2, -0.02, 1.3, 0.8, Z('edge', 1.35, 1.5, 'cut', 0.9), Z('haft', 0, 1.3, 'blunt', 0.3)),
  felling: T(2, -0.03, 0.66, 0.6, Z('edge', 0.7, 0.86, 'cut', 1), Z('haft', 0, 0.7, 'blunt', 0.3)), broom: T(0.9, -0.02, 1.05, 0.6, Z('head', 1.08, 1.42, 'blunt', 0.15)),
  saw: T(0.7, -0.06, 0.06, 0.25, Z('edge', 0.08, 0.66, 'cut', 0.5)), hammer: T(0.9, -0.06, 0.2, 0.25, Z('head', 0.25, 0.33, 'blunt', 1)), trowel: T(0.3, -0.055, 0.055, 0.1, Z('point', 0.1, 0.26, 'thrust', 0.4)),
  knife: T(0.25, -0.055, 0.055, 0.06, Z('edge', 0.06, 0.2, 'cut', 1), Z('point', 0.2, 0.24, 'thrust', 0.85)), tongs: T(0.8, -0.08, 0.14, 0.15, Z('head', 0.3, 0.44, 'blunt', 0.4)),
  pestle: T(0.6, -0.03, 0.12, 0.1, Z('head', 0.16, 0.23, 'blunt', 0.6)), beater: T(0.3, -0.04, 0.2, 0.3, Z('head', 0.3, 0.58, 'blunt', 0.2)), rod: T(0.4, -0.1, 0.2, 0.6, Z('haft', 0.2, 2, 'blunt', 0.1)),
  ladle: T(0.2, -0.05, 0.2, 0.25, Z('head', 0.38, 0.5, 'blunt', 0.15)), brush: T(0.2, -0.065, 0.065, 0, Z('face', -0.06, 0.06, 'blunt', 0.1)),
  seam: { ...T(0.5, -0.02, 0.02, -0.14, Z('body', -0.3, -0.02, 'blunt', 0.05)), hang: 1 }, drape: { ...T(0.9, -0.02, 0.02, -0.26, Z('body', -0.54, -0.02, 'blunt', 0.05)), hang: 1 },
  shuttle: T(0.15, -0.06, 0.06, 0, Z('point', 0.08, 0.15, 'blunt', 0.1)), paddle: T(1.3, -0.02, 1.1, 0.65, Z('head', 1.13, 1.37, 'blunt', 0.4)),
  sickle: T(0.4, -0.065, 0.065, 0.12, Z('edge', 0.1, 0.3, 'cut', 0.8)), hatchet: T(0.9, -0.04, 0.26, 0.28, Z('edge', 0.3, 0.42, 'cut', 0.9), Z('haft', 0, 0.3, 'blunt', 0.3))
};

const REF = ['iron', 'wood', 'steel', 'bronze'], MEMO = new Map();
const gramsOf = (key, base) => { const w = WEAPON_MATRIX[key] || ARMOR_MATRIX[key]; if (w) return w.grams; for (const m of REF) { const r = WEAPON_MATRIX[base + '_' + m] || ARMOR_MATRIX[base + '_' + m]; if (r) return r.grams; } return 0; };
const fin = (o, key, base, mat, kg) => Object.freeze({ key, base, mat, g: Object.freeze(o.g), z: Object.freeze(o.z), cg: o.cg, kg, H: Math.round(kg * (0.3 + Math.max(0, o.cg)) * 100) / 100, shot: !!o.shot, hang: !!o.hang });
// Matière d'origine : celle dont l'objet est fait d'ordinaire (gourdin, bâton, arc long, bouclier : bois ; fouet : cuir ; sinon le fer).
const refMat = (a) => (!a ? 'iron' : a.kind === 'shield' ? 'wood' : a.nomat ? (a.fam === 'whip' ? 'leather' : 'wood') : 'iron');
const matOf = (a) => (a.nomat ? refMat(a) : a.mat || refMat(a));

// Anatomie d'une arme ou d'un bouclier par sa clé (sword_iron, kite_steel, staff_wood) ou sa base : { key, base, mat, g [y0, y1] (prise),
// z [zones, la première = celle qui sert d'ordinaire], cg, kg, H, shot (arme de trait : c'est le trait qui blesse) } ; null sinon.
export function partsOf(key) {
  key = String(key || ''); if (MEMO.has(key)) return MEMO.get(key);
  const a = armOf(key), o = a ? PARTS[a.base] : null, r = o ? fin(o, key, a.base, matOf(a), gramsOf(key, a.base) / 1000) : null;
  if (MEMO.size < 4096) MEMO.set(key, r); return r;
}
// Anatomie d'un outil, d'une torche, d'une lanterne (sorte de prise de grip.js) ; null si inconnu.
const WOODEN = /^(torch|broom|beater|rod|ladle|brush|shuttle|paddle)$/;
partsOf.tool = (kind) => { const k = 't:' + kind; if (MEMO.has(k)) return MEMO.get(k); const o = TOOLS[kind], r = o ? fin(o, kind, kind, WOODEN.test(kind) ? 'wood' : 'iron', o.kg) : null; MEMO.set(k, r); return r; };
partsOf.zone = (P, name) => { if (P) for (const z of P.z) if (z[0] === name) return z; return null; };
// Clé d'une arme de combat ({ base, mat } de data_gear, membre ou crocs) : 'sword_iron', '' pour la chair.
partsOf.key = (w) => (typeof w === 'string' ? w : !w || !w.base || w.limb || w.nat || w.mat === 'flesh' ? '' : w.mat ? w.base + '_' + w.mat : w.base);

// Ce que vaut la matière de l'objet (clé, ou arme de combat) par rapport à sa matière d'origine : { mat, edge (fil : 1 = comme prévu,
// 0 = ne tranche pas), hard (choc, 0,5 à 1,5), quick (plus vive en main que l'origine), spark, dust, metal }. La chair : poings, crocs.
export function matterOf(key, out = {}) {
  const k = partsOf.key(key), a = k && k !== 'fists' ? armOf(k) : null, mat = a ? matOf(a) : 'flesh', m = MATTER[mat] || MATTER.iron, ref = a ? MATTER[refMat(a)] : m;
  out.mat = mat; out.edge = ref.edge ? m.edge / ref.edge : m.edge ? 1 : 0; out.hard = Math.max(0.5, Math.min(1.5, m.hard / ref.hard)); out.quick = m.quick > ref.quick ? 1 : 0;
  if (ref === m) out.edge = 1; // la matière d'origine : le fil de l'objet est ce qu'il doit être (le fouet de cuir cingle)
  out.spark = m.spark; out.dust = m.dust; out.metal = m.metal;
  return out;
}

// Zone de l'objet qui porte le geste `clip` : la pointe pour un estoc, le pommeau ou le talon pour un coup de pommeau, le fil ou la
// tête pour une taille ; sans geste connu, celle qui sert d'ordinaire (la première).
const THRUST = /^(thrust|thrust_low|stab|stab_twin|lunge_thrust|attack_spear)$/, BUTT = /^(pommel_strike|staff_butt)$/, SWING = /^(slash|chop|attack_sword|attack_axe|spin_slash|overhead|sweep_heavy|staff_s)/;
export function zoneOf(key, clip) {
  const P = typeof key === 'string' ? partsOf(key) : key; if (!P) return null;
  const c = String(clip || '').split('@')[0], Zn = partsOf.zone;
  if (BUTT.test(c)) return Zn(P, 'pommel') || Zn(P, 'butt') || P.z[0];
  if (c === 'shield_bash') return Zn(P, 'boss') || P.z[0];
  if (THRUST.test(c)) return Zn(P, 'point') || P.z[0];
  if (SWING.test(c)) return Zn(P, 'edge') || Zn(P, 'head') || P.z[0];
  return P.z[0];
}
// Le geste de ce genre : 'point', 'swing', 'butt' ou '' (fight_fx choisit un geste qui montre la zone qui frappe).
zoneOf.motion = (clip) => { const c = String(clip || '').split('@')[0]; return BUTT.test(c) ? 'butt' : THRUST.test(c) ? 'point' : SWING.test(c) ? 'swing' : ''; };
// Milieu de la zone, en mètres depuis la main (allonge du coup, point d'impact sur l'objet).
zoneOf.mid = (z) => (z ? (z[1] + z[2]) / 2 : 0);

// Ce que fait le coup porté avec `key` par le geste `clip` : { z (nom de zone), fr, kind (cut | thrust | blunt), k (part des dégâts),
// edge, hard, mat, burn, dust, spark, dull }. Le bois ne tranche pas : son fil meurtrit (kind blunt, dull 1), sa pointe perce mal (dull 1).
export function strikeOf(key, clip, out = {}) {
  const P = partsOf(key), z = zoneOf(P, clip), m = matterOf(key, out);
  out.z = z ? z[0] : ''; out.fr = ZONE_FR[out.z] || ''; out.k = z ? z[4] : 1; out.burn = !!z && z[3] === 'burn';
  let kind = z ? z[3] : 'blunt'; if (kind === 'burn') kind = 'blunt';
  out.dull = m.edge < 0.3 && (kind === 'cut' || kind === 'thrust') ? 1 : 0; if (out.dull && kind === 'cut') kind = 'blunt'; // la pointe de bois pique encore la chair, plus le fer
  if (P && P.shot && z && z[0] === 'shot') { out.edge = 1; out.hard = 1; out.dull = 0; kind = z[3]; } // c'est le trait qui blesse, pas le bois de l'arc
  out.kind = kind; return out;
}

// Le coup en cours : posé par arm_heft.heftMods à chaque aperçu (combat.previewAction), relu dans le même geste par combat_body.wound
// et combat_blow.afterBlow. Gardé par (a, t, tick, base) : un aperçu d'un autre coup ne passe jamais pour celui-ci.
const NOW = { a: -1, t: -1, tick: -1, b: '', cut: false, kind: '', z: '', mat: '', hard: 1, edge: 1, dull: 0, tired: 0 };
strikeOf.note = (a, t, tick, b, st, tired) => { NOW.a = st ? a : -1; NOW.t = t; NOW.tick = tick; NOW.b = b; if (!st) return;
  NOW.kind = st.kind; NOW.z = st.z; NOW.mat = st.mat; NOW.hard = st.hard; NOW.edge = st.edge; NOW.dull = st.dull; NOW.tired = tired | 0; NOW.cut = st.kind === 'cut' && legacy(b); };
strikeOf.last = (a, t, tick, b) => (a >= 0 && NOW.a === a && NOW.t === t && NOW.tick === tick && NOW.b === b ? NOW : null);
const legacy = (base) => (armOf(base) || {}).cut === 'cut';
// Cette arme tranche-t-elle (membre coupé, tête, entaille) ? base + w : l'arme de combat ; a, t, tick : le coup en cours s'il est connu
// (une épée qui pique ne tranche pas ce coup-là). Une lame de bois ne tranche jamais.
export function cuts(base, w, a, t, tick) {
  const L = a === undefined ? null : strikeOf.last(a, t, tick, base); if (L) return L.cut;
  if (!legacy(base)) return false; const k = partsOf.key(w); return !k || matterOf(k).edge >= 0.3;
}
