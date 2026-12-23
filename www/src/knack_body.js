// www/src/knack_body.js — Le corps commande la main (pur, headless, 0 aléa). Le rang appris (knack.js) n'est pas le rang du jour :
// un bras perdu ou cassé, l'ivresse, l'épuisement, l'âge et la rouille l'abaissent. Héros = PNJ : mêmes règles pour tous.
// - Bras droit (main d'arme) perdu : −2 sur tout ce qui se tient d'une main ou des deux ; la main gauche réapprend : −1 par tranche
//   de KB.relearn points gagnés depuis la perte (ext.kgl, compté par knack.knackUse). Prothèse articulée : −1. Bras cassé : −2, −1 éclissé.
// - Bras gauche : les gestes à deux mains et le bouclier (qui se sangle sur un crochet). Mains nues : −1 par bras perdu, rien au crochet.
// - Ivresse (> 90, comme body.BODY.drunk) : −1, −2 ivre mort ; épuisement (> 190 / 240, paliers de la fiche) : −1 / −2.
// - Vieillesse : −1 aux armes (le bras faiblit, la main du métier reste). Rouille : −1 après KB.rust jours sans le geste (ext.knd).
import { getNpc } from './state.js';
import { prosOf } from './combat_body.js';

export const KB = Object.freeze({ relearn: 300, rust: 40, drunk: [90, 170], tired: [190, 240] });
// Les mains que demande chaque geste : 1 main d'arme, 2 deux mains, 'L' bras gauche (bouclier), 'F' poings, 0 aucune (marchandage).
const HANDS = Object.freeze({ fists: 'F', shield: 'L', haggle: 0, dagger: 1, sword: 1, axe: 1, mace: 1, throw: 1, sling: 1, sickle: 1, knife: 1,
  hammer: 1, rite: 1, tame: 1, greatsword: 2, spear: 2, bow: 2, crossbow: 2, hatchet: 2, pickaxe: 2, rod: 2, pot: 2, smelt: 2, bandage: 2, mortar: 2, trap: 2, needle: 2 });
const ARMS = /^(fists|dagger|sword|axe|mace|spear|greatsword|shield|bow|crossbow|sling|throw)$/;
const N = {};

// Perte d'un bras i (0 gauche, 1 droit) : 0 valide, 1 éclissé ou articulé, 2 perdu ou cassé ; hook = crochet au bout.
function armLoss(n, e, i) {
  const f = n.injuryFlags | 0;
  if ((f >> i) & 1) { const p = prosOf(e, f, i); return p === 3 ? 1 : p === 2 ? -2 : 2; } // −2 : crochet (2 pour tenir, 0 pour frapper)
  if (e && (e.bone >> i) & 1) return (e.splint >> i) & 1 ? 1 : 2;
  return 0;
}

// Ce qui abaisse aujourd'hui le rang appris tr de i pour la famille f. why (tableau facultatif) reçoit [raison, malus] pour la fiche.
export function knackBody(s, i, f, tr, why) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, h = HANDS[f]; let m = 0;
  const add = (k, v) => { if (v > 0) { m += v; if (why) why.push([k, v]); } };
  if (h !== 0 && (n.injuryFlags & 3 || e.bone & 3)) {
    const R = armLoss(n, e, 1), L = armLoss(n, e, 0), hold = (x) => Math.abs(x);
    if (h === 'F') add('Bras blessé ou perdu', (L > 0 ? 1 : 0) + (R > 0 ? 1 : 0)); // le crochet frappe encore
    else if (h === 'L') add('Bras gauche', L === -2 ? 0 : L);
    else {
      let r = hold(R); const lost = (n.injuryFlags >> 1) & 1;
      if (lost && r === 2) r = Math.max(0, 2 - Math.floor((e.kgl | 0) / KB.relearn)); // la main gauche apprend
      add(lost ? (r < 2 ? 'Main gauche, encore malhabile' : 'Bras droit perdu') : 'Bras droit blessé', r);
      if (h === 2) add((n.injuryFlags & 1) ? 'Bras gauche perdu' : 'Bras gauche blessé', L === -2 ? 1 : L);
    }
  }
  add(n.intox >= KB.drunk[1] ? 'Ivre mort' : 'Ivre', n.intox >= KB.drunk[1] ? 2 : n.intox > KB.drunk[0] ? 1 : 0);
  add(n.fatigue >= KB.tired[1] ? 'À bout de forces' : 'Épuisé', n.fatigue >= KB.tired[1] ? 2 : n.fatigue > KB.tired[0] ? 1 : 0);
  if ((n.ageLife & 7) === 4 && ARMS.test(f)) add('L\'âge', 1);
  if (tr >= 2 && e.knd && e.knd[f] !== undefined && s.day - e.knd[f] > KB.rust) add('Rouillé (' + (s.day - e.knd[f]) + ' jours sans pratique)', 1);
  return Math.min(4, m);
}

// Le bras droit est-il perdu (la main gauche apprend) ? Lu par knack.knackUse pour compter ext.kgl.
export const leftLearns = (s, i) => !!((getNpc(s, i, N).injuryFlags >> 1) & 1);
