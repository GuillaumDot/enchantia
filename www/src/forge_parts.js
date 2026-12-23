// www/src/forge_parts.js — Forge pièce par pièce (données pures). Une arme n'est plus « une épée de fer » tirée d'une liste : c'est un
// alliage (le lingot fondu au bas-fourneau), un profil (lame, tête de masse ou branches d'arc), une garde et un enduit. Chaque pièce
// déplace un peu les chiffres ; aucune n'est la meilleure partout. Le code des pièces tient sur un octet dans l'objet forgé
// (it.p = profil | garde << 2 | enduit << 4) ; l'alliage et la forme restent la clé de l'objet (sword_iron), donc tout le reste du
// jeu (icônes, combat, sauvegarde) continue de la lire comme avant.
import { WEAPON_MATRIX } from './data_gear.js';
import { armOf } from './arms.js';

const PART_OF = { get: (b) => (armOf(b) || {}).part }; // pièce maîtresse : arms.js (lame, tête, branches)
export const PART_FR = Object.freeze({ blade: ['Lame', 'Garde'], head: ['Tête', 'Manche'], limb: ['Branches', 'Poignée'] });
// dmg = multiplicateur de dégâts ; acc = précision ; pen, crit, dr = pénétration, critique, parade ; lvl = niveau de Forge requis.
const P = (k, fr, note, lvl, m) => Object.freeze({ k, fr, note, lvl, ...m });
export const PROFILES = Object.freeze({
  blade: [P('droit', 'Droite', 'Équilibrée, sans surprise', 1, {}), P('large', 'Large', 'Frappe lourd, tranche net, vise moins bien', 10, { dmg: 0.12, acc: -5, sever: 0.05 }),
    P('effile', 'Effilée', 'Trouve les jointures de l\'armure', 10, { dmg: -0.08, acc: 5, pen: 0.08 }), P('dentele', 'Dentelée', 'Déchire : les coups heureux saignent', 25, { acc: -2, crit: 0.06 })],
  head: [P('ronde', 'Ronde', 'Équilibrée, sans surprise', 1, {}), P('ailettes', 'À ailettes', 'Enfonce les plaques', 10, { dmg: -0.05, pen: 0.1 }),
    P('pointes', 'À pointes', 'Un coup bien placé ne pardonne pas', 10, { acc: -3, crit: 0.06 }), P('lourde', 'Lourde', 'Écrase, mais part lentement', 25, { dmg: 0.15, acc: -6 })],
  limb: [P('simple', 'Simples', 'Équilibrées, sans surprise', 1, {}), P('long', 'Longues', 'Tire plus fort, plus dur à tenir', 10, { dmg: 0.12, acc: -4 }),
    P('court', 'Courtes', 'Maniable, vise vite, cogne moins', 10, { dmg: -0.08, acc: 6 }), P('recourbe', 'Recourbées', 'Le trait perce cuir et mailles', 25, { pen: 0.08 })]
});
export const GUARDS = Object.freeze({
  blade: [P('simple', 'Simple', 'Rien de plus qu\'une poignée', 1, {}), P('croisee', 'Croisée', 'Arrête une lame adverse', 5, { dr: 0.03 }),
    P('lestee', 'Pommeau lesté', 'L\'arme revient d\'elle-même en ligne', 15, { acc: 4 }), P('panier', 'À panier', 'Protège la main, gêne le poignet', 20, { dr: 0.05, acc: -3 })],
  head: [P('simple', 'Simple', 'Un manche de frêne', 1, {}), P('dragonne', 'À dragonne', 'Ne s\'échappe pas de la main', 5, { acc: 2 }),
    P('lestee', 'Lesté', 'Le coup part plus sûr', 15, { acc: 4 }), P('ferree', 'Ferré', 'Pare sans se fendre', 20, { dr: 0.04, acc: -2 })],
  limb: [P('simple', 'Simple', 'Bois nu', 1, {}), P('cuir', 'Cuir tressé', 'Ne glisse pas sous la pluie', 5, { acc: 3 }),
    P('repose', 'Repose-flèche', 'Le trait part droit', 15, { acc: 5, dmg: -0.04 }), P('stable', 'Stabilisée', 'Le tir heureux est plus fréquent', 20, { crit: 0.04 })]
});
const GUARD_COST = [{}, { leather: 1 }, { ore_iron: 1 }, { ingot_iron: 1 }];
// Enduits : cost = ce que la finition consomme ; rem = niveau de Remèdes requis (venin).
export const COATS = Object.freeze([
  P('nu', 'Aucun', 'Métal nu', 1, { cost: {} }), P('huile', 'Huilée', 'Ne rouille pas, glisse hors du fourreau', 5, { acc: 2, cost: { fat: 1 } }),
  P('noirci', 'Noircie', 'Sans reflet : le coup n\'est pas vu venir', 10, { crit: 0.04, cost: { ore_coal: 1 } }), P('poix', 'Poissée', 'La résine mord et brûle la plaie', 15, { dmg: 0.08, cost: { resin: 1 } }),
  P('argent', 'Argentée', 'L\'argent traverse le cuir des bêtes', 30, { pen: 0.1, cost: { ingot_silver: 1 } }), P('venin', 'Envenimée', 'Belladone : chaque entaille empoisonne', 20, { dmg: 0.1, crit: 0.03, rem: 10, cost: { nightshade: 2 } }),
  P('doree', 'Dorée', 'Filets d\'or : la main ne glisse pas, l\'œil suit la lame', 35, { acc: 4, dr: 0.02, cost: { ore_gold: 2 } }),
  P('orichalque', 'Trempe d\'orichalque', 'Le métal des légendes : tranche, perce, ne s\'émousse pas', 65, { dmg: 0.14, acc: 3, pen: 0.1, crit: 0.05, cost: { ingot_orichalc: 1 } })
]);

export const partKind = (key) => { const w = WEAPON_MATRIX[key]; return (w && PART_OF.get(w.base)) || null; };
export const partCode = (profile, guard, coat) => (profile & 3) | ((guard & 3) << 2) | ((coat % COATS.length) << 4);
export const partsOf = (code) => ({ profile: code & 3, guard: (code >> 2) & 3, coat: Math.min(COATS.length - 1, (code >> 4) & 7) });

// Les trois pièces d'une arme : [profil, garde, enduit] (objets de données), null si l'arme n'a pas de pièces (poings).
export function partList(key, code) {
  const kind = partKind(key); if (!kind) return null;
  const c = partsOf(code | 0);
  return [PROFILES[kind][c.profile], GUARDS[kind][c.guard], COATS[c.coat]];
}

// Somme des effets des pièces : { dmg (multiplicateur ajouté), acc, pen, crit, dr, sever }.
export function partMods(key, code) {
  const out = { dmg: 0, acc: 0, pen: 0, crit: 0, dr: 0, sever: 0 }, list = code ? partList(key, code) : null;
  if (list) for (const p of list) for (const k in out) out[k] += p[k] || 0;
  return out;
}

export function partCost(code) { // ce que les pièces ajoutent au coût de base (garde + enduit)
  const c = partsOf(code | 0), out = { ...GUARD_COST[c.guard] };
  for (const k in COATS[c.coat].cost) out[k] = (out[k] | 0) + COATS[c.coat].cost[k];
  return out;
}

// Niveau de Forge demandé par l'ensemble des pièces (le plus exigeant), et niveau de Remèdes pour un enduit de venin.
export function partNeed(key, code) {
  const list = partList(key, code) || [];
  return { forge: Math.max(1, ...list.map((p) => p.lvl)), remedes: Math.max(0, ...list.map((p) => p.rem || 0)) };
}

// « Lame large · garde croisée · noircie » ; '' pour une arme de série (code 0).
export function partsLabel(key, code) {
  const kind = partKind(key), list = code ? partList(key, code) : null; if (!list) return '';
  const c = partsOf(code), fr = PART_FR[kind], out = [];
  if (c.profile) out.push(`${fr[0].toLowerCase()} ${list[0].fr.toLowerCase()}`);
  if (c.guard) out.push(`${fr[1].toLowerCase()} ${list[1].fr.toLowerCase()}`);
  if (c.coat) out.push(list[2].fr.toLowerCase());
  return out.join(' · ');
}
