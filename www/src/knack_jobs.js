// www/src/knack_jobs.js — Ce que le rang change dans chaque métier (pur, headless, 0 aléa). knack.js dit le rang (novice -> génie) ;
// ce fichier dit ce qu'il vaut à l'ouvrage, métier par métier, pour le héros comme pour l'habitant : le bûcheron novice gâche du bois,
// le forgeron génie sort des lames de qualité, la fonte d'un débutant rate, l'alchimiste doué réussit plus souvent, le pêcheur génie
// ferre deux fois plus, le trappeur doué blesse plus fort, le dresseur génie apprivoise en moins de repas, le cercle d'un novice se
// retourne contre lui, le guérisseur génie soigne plus, et au marché le plus habile des deux fixe le prix. Chaque table : novice..génie.
import { FAM, KN, famOf, rankOf } from './knack.js';

export const JOBS = Object.freeze({
  hatchet: { more: [-1, 0, 0, 1, 1], tire: [6, 3, 0, -2, -4] }, // planches par arbre, fatigue du geste
  sickle: { more: [-1, 0, 0, 1, 1] }, // cueillette par buisson
  rod: { bite: [-8, -4, 0, 6, 12] }, // points de % de touche à la ligne
  pot: { burn: [15, 6, 0, 0, 0], more: [0, 0, 0, 25, 50] }, // % de repas brûlé, % de portion de plus
  pickaxe: { more: [0, 0, 0, 1, 1], fall: [150, 120, 100, 60, 30] }, // minerai, risque d'éboulement (% du risque de base)
  hammer: { q: [-8, -3, 0, 5, 10] }, // qualité d'une pièce forgée
  smelt: { botch: [12, 5, 0, 0, 0], more: [0, 0, 0, 15, 30] }, // % de fonte ratée (minerai perdu), % de lingot de plus
  bandage: { care: [-4, -2, 0, 3, 6], heal: [20, 25, 30, 35, 42] }, // PV d'un pansement en combat, % des PV rendus par un guérisseur
  mortar: { brew: [-10, -5, 0, 5, 10] }, // points de % de réussite d'une préparation
  knife: { more: [-1, 0, 0, 1, 1] }, // viande prélevée (−1 : la peau est abîmée)
  trap: { dmg: [-30, -15, 0, 15, 30] }, // % de blessure infligée par le piège posé
  tame: { more: [0, 0, 0, 0, 1] }, // repas comptés en plus à chaque offrande
  rite: { risk: [6, 3, 0, -3, -6], pow: [-10, -5, 0, 5, 12] }, // points de % de contrecoup, % de puissance
  haggle: { step: [4] }, // % de prix par rang d'écart entre acheteur et vendeur
  needle: { save: [0, 0, 0, 20, 40] } // % de chance d'épargner un ballot d'étoffe à chaque habit cousu (textile_life.js)
});

// Effet k du métier de key pour i (0 si le métier n'en a pas).
export function jobFx(s, i, key, k) {
  const f = famOf(key), T = JOBS[f] && JOBS[f][k];
  return T ? T[rankOf(s, i, f)] : 0;
}

// Facteur de prix quand buyer achète à seller : chaque rang d'écart au marchandage vaut 4 % (vente : appeler avec les rôles inversés).
export function haggle(s, buyer, seller) {
  return 1 - JOBS.haggle.step[0] / 100 * (rankOf(s, buyer, 'haggle') - rankOf(s, seller, 'haggle'));
}

const up = (t) => t[0].toUpperCase() + t.slice(1);
const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);
const pc = (v) => Math.round(v * 100);
// Ce que vaut le rang r pour la famille f, en une ligne lisible (fiche, bannière).
const L = (...a) => a.filter(Boolean).join(' · '); // seulement ce qui change
export function jobText(f, r) {
  const J = JOBS[f], d = FAM[f] ? FAM[f][1] : -2;
  if (!J && (d === 0 || d === 1) && f !== 'shield' && f !== 'throw') {
    if (r === 2) return 'Sans malus ni bonus.';
    const out = [`précision ${sg(KN.acc[r])}`, `dégâts ${pc(KN.lo[r] * 0.8)}–${pc(KN.hi[r] * 1.2)} %`];
    if (KN.crit[r]) out.push(`critique +${pc(KN.crit[r])} %`); if (KN.parry[r] && d === 0) out.push(`parade +${pc(KN.parry[r])} %`);
    if (KN.fumble[r]) out.push(`maladresse ${KN.fumble[r]} %`);
    return up(out.join(' · ')) + '.';
  }
  if (f === 'shield') return r === 2 ? 'Sans malus ni bonus.' : `Blocage ${sg(KN.block[r])} %.`;
  if (f === 'throw') return r === 2 ? 'Sans malus ni bonus.' : `Précision du lancer ${sg(KN.acc[r])}.`;
  if (!J) return '';
  const t = {
    hatchet: () => L(J.more[r] && `planches ${sg(J.more[r])} par arbre`, J.tire[r] && `fatigue ${sg(J.tire[r])}`),
    sickle: () => `Cueillette ${sg(J.more[r])} par buisson`,
    rod: () => `Touche ${sg(J.bite[r])} %`,
    pot: () => L(J.burn[r] && `repas brûlé ${J.burn[r]} %`, J.more[r] && `portion de plus ${J.more[r]} %`),
    pickaxe: () => L(J.more[r] && `minerai ${sg(J.more[r])}`, J.fall[r] !== 100 && `éboulement ×${(J.fall[r] / 100).toFixed(1).replace('.', ',')}`),
    hammer: () => `Qualité ${sg(J.q[r])}`,
    smelt: () => L(J.botch[r] && `fonte ratée ${J.botch[r]} %`, J.more[r] && `lingot de plus ${J.more[r]} %`),
    bandage: () => L(J.care[r] && `pansement ${sg(J.care[r])} PV`, `soins de guérisseur ${J.heal[r]} % des PV`),
    mortar: () => `Réussite ${sg(J.brew[r])} %`,
    knife: () => J.more[r] < 0 ? 'Viande −1, peau abîmée' : `Viande ${sg(J.more[r])}`,
    trap: () => `Blessure du piège ${sg(J.dmg[r])} %`,
    tame: () => J.more[r] ? 'Chaque repas compte double' : 'Un repas, un pas',
    rite: () => L(J.risk[r] && `contrecoup ${sg(J.risk[r])} %`, J.pow[r] && `puissance ${sg(J.pow[r])} %`),
    haggle: () => `Prix ${sg(-J.step[0] * (r - 2))} % face à un manieur (4 % par rang d'écart)`,
    needle: () => `Étoffe épargnée ${J.save[r]} % du temps`
  }[f];
  const flat = f !== 'bandage' && f !== 'haggle' && Object.values(J).every((a) => a.length < 5 || a[r] === a[2]); // manieur : la référence
  return flat || !t ? 'Sans malus ni bonus.' : up(t()) + '.';
}
