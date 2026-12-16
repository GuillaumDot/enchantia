// www/src/fight_style.js — Styles de combat bien distincts : la garde, le coup selon la zone visée, la défense selon le coup reçu.
// Pur (choix seulement) ; fight_fx.js le joue sur les corps, au bon instant.
//  - garde : poings au menton (boxe), lame de profil (escrime), masse ou hache sur l'épaule (appuis larges), lance et bâton à deux mains ;
//  - coup : au visage de haut ou en crochet, au corps à l'horizontale ou en pointe, aux jambes en fauchant bas (combat.js : act.part) ;
//  - défense : on bloque un poing de l'avant-bras, on rentre la tête sous un crochet, on se baisse sous une lame qui passe à plat,
//    on s'efface de côté devant un coup qui tombe de haut, on saute en arrière quand ça fauche aux chevilles, on lève le fer contre le
//    fer (contre visible, étincelles), le bouclier encaisse tout ce qui vient de face. Un tireur : on se baisse ou on s'écarte.
// « n » : compteur de l'attaquant (les coups s'enchaînent sans se répéter) ; « seed » : tempérament du défenseur (hash de son indice).
import { armOf } from './arms.js';
const FAM = { fists: 'fists', dagger: 'dagger', sword: 'blade', greatsword: 'heavy', axe: 'heavy', mace: 'heavy', spear: 'pole', staff: 'staff', bow: 'ranged', crossbow: 'ranged', sling: 'ranged' };
export const STYLE = Object.freeze({
  fists: { guard: 'guard_box', head: ['hook_r', 'punch_r', 'hook_l', 'punch_l'], torso: ['body_blow', 'punch_l', 'punch_r'], legs: ['kick'] },
  dagger: { guard: 'guard_blade', head: ['slash_back', 'stab'], torso: ['stab', 'slash_back', 'stab'], legs: ['thrust_low'] },
  blade: { guard: 'guard_blade', head: ['chop_down', 'slash_back'], torso: ['attack_sword', 'slash_back', 'thrust'], legs: ['slash_low'] },
  heavy: { guard: 'guard_heavy', head: ['chop_down', 'attack_axe'], torso: ['attack_axe', 'slash_back'], legs: ['slash_low'] },
  pole: { guard: 'guard_pole', head: ['thrust', 'attack_spear'], torso: ['attack_spear', 'thrust'], legs: ['thrust_low'] },
  staff: { guard: 'guard_pole', head: ['staff_swing', 'chop_down'], torso: ['thrust', 'slash_back'], legs: ['staff_sweep'] },
  ranged: { guard: null, head: ['attack_bow'], torso: ['attack_bow'], legs: ['attack_bow'] }
});
// Comment le coup arrive : de haut en bas, à plat, en pointe, en poing.
const VERT = /^(chop_down|attack_axe|staff_swing|finish_down)$/, FLAT = /^(slash_back|attack_sword|slash_low|staff_sweep)$/, FIST = /^(hook_[rl]|punch_[rl]|body_blow|kick)$/;
// Temps entre le début de la défense et sa pose clé (s) : la défense part pour être en place quand le coup arrive.
export const LEAD = Object.freeze({ duck: 0.14, slip_l: 0.12, slip_r: 0.12, block_high: 0.1, block_low: 0.12, parry_high: 0.14, parry_low: 0.14, hop_back: 0.26, dodge_back: 0.16, dodge_l: 0.15, dodge_r: 0.15, block: 0.12 });

const BY_ARMS = { blade: 'blade', axe: 'heavy', blunt: 'heavy', pole: 'pole', bow: 'ranged', xbow: 'ranged', sling: 'ranged', throw: 'ranged', fist: 'fists', whip: 'heavy' };
const LIGHT = /^(knife|seax|dagger)$/, TWOHAND = /^(greatsword|longsword)$/; // couteaux = dague ; épées à deux mains = taille lourde
export const famOf = (base) => FAM[base] || (LIGHT.test(base) ? 'dagger' : TWOHAND.test(base) ? 'heavy' : BY_ARMS[(armOf(base) || {}).fam]) || 'fists'; // les 26 armes d'arms.js
export const zoneOf = (part) => ((part | 0) === 1 ? 'head' : (part | 0) >= 4 ? 'legs' : 'torso'); // 0 buste, 1 tête, 2-3 bras, 4-5 jambes
export const guardOf = (base) => STYLE[famOf(base)].guard;
export function strikeOf(base, part, n) { const L = STYLE[famOf(base)][zoneOf(part)]; return L[(n >>> 0) % L.length]; }

// Défense contre le coup « strike » à la zone « part ». dBase : arme du défenseur ; shield : il porte un bouclier ;
// parried : le cœur dit « aucun dégât » (paré ou bloqué) ; sinon le coup est manqué (esquivé). Rend le nom du geste.
export function defendOf(strike, part, dBase, shield, parried, seed) {
  const z = zoneOf(part), h = seed >>> 0, armed = famOf(dBase) !== 'fists' && famOf(dBase) !== 'ranged', side = h & 1 ? 'dodge_l' : 'dodge_r';
  if (strike === 'attack_bow') return shield ? 'block' : h % 3 ? side : 'duck';
  if (shield && z !== 'legs') return 'block';
  if (FIST.test(strike)) { // le poing : on le bloque de l'avant-bras, ou on glisse la tête
    if (z === 'legs') return parried ? 'block_low' : 'hop_back';
    if (z === 'head') return parried || h % 3 ? 'block_high' : h & 4 ? 'slip_l' : 'duck';
    return parried || h % 4 ? 'block_low' : 'dodge_back';
  }
  if (parried) return armed ? (z === 'legs' ? 'parry_low' : 'parry_high') : z === 'legs' ? 'hop_back' : 'block_high'; // fer contre fer, ou l'avant-bras
  if (armed && h % 5 === 0) return z === 'legs' ? 'parry_low' : 'parry_high'; // il dévie la lame au lieu de s'effacer
  if (z === 'legs') return 'hop_back'; // ça fauche bas : on saute en arrière
  if (VERT.test(strike)) return side; // ça tombe de haut : on s'efface de côté
  if (FLAT.test(strike)) return z === 'head' ? 'duck' : 'dodge_back'; // à plat : sous la lame, ou buste en arrière
  return z === 'head' ? (h & 2 ? 'slip_l' : 'slip_r') : side; // en pointe : on tourne le buste hors de la ligne
}
export const metalOf = (strike, def) => /^parry_/.test(def) || (def === 'block' && !FIST.test(strike)); // fer contre fer : étincelles
