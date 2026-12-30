// www/src/nemesis_lines.js — Mots de la Némésis (pur) : genres d'actes retenus, titres gagnés, ce qu'un ennemi juré te crie et ce
// qu'un allié juré te dit en te voyant, la ligne de mémoire du Livre des Liens. Tout part d'un acte vrai (nemesis.js) et du lieu où
// il s'est passé (repute.placeName) ; la voix suit le genre de l'acte, pas un tirage.
import { placeName } from './repute.js';

// Genres d'actes : w = ce que l'acte change dans le cœur du PNJ envers le héros (négatif = rancune), t = titre qu'il peut valoir.
export const KINDS = Object.freeze([
  { k: '', w: 0 },
  { k: 'struck', w: -12, t: 1 }, // il a pris tes coups et s'en est tiré
  { k: 'humbled', w: -18, t: 2 }, // il a fui devant toi, et la honte le ronge (fier, sanguin)
  { k: 'fled', w: -8, t: 3 }, // il t'a échappé
  { k: 'survived', w: -6, t: 4 }, // un combat de plus contre toi, et il respire
  { k: 'slew', w: -15, t: 5, up: 1 }, // il t'a abattu
  { k: 'wounded', w: -4, t: 15 }, // il t'a fait saigner
  { k: 'kin', w: -45, t: 6 }, // tu as tué l'un des siens
  { k: 'robbed', w: -25, t: 7 }, // tu l'as détroussé
  { k: 'helped', w: 18, t: 9 }, // tu l'as aidé (quête rendue)
  { k: 'healed', w: 14, t: 9 }, // tu l'as soigné
  { k: 'saved', w: 30, t: 10, up: 1 }, // tu as abattu celui qui le frappait
  { k: 'gift', w: 6 }, // un présent
  { k: 'beside', w: 10, t: 11 }, // vous vous êtes battus côte à côte
  { k: 'spared', w: 20, t: 12 }, // il a fui, tu l'as laissé partir, et il t'en sait gré (doux, loyal, pieux)
  { k: 'tended', w: 6 }, // c'est lui qui t'a soigné : on tient à qui l'on a sauvé
  // D'avant le réveil (dream_mem.js) : les siens l'attendaient sans y croire ; les autres n'ont rien oublié. Rang sauvegardé : ajouter en fin.
  { k: 'mother', w: 10, past: 1 }, { k: 'father', w: 10, past: 1 }, { k: 'sister', w: 10, past: 1 }, { k: 'brother', w: 10, past: 1 }, { k: 'mate', w: 10, past: 1 },
  { k: 'owed', w: -40, past: 1 }, { k: 'rivalry', w: -40, past: 1 }, { k: 'served', w: -40, past: 1 },
  { k: 'felled', w: -10, t: 5, up: 1 } // il t'a couché et t'a laissé la vie : il s'en vante, et vous vous retrouverez (defeat.js)
]);
export const KIND_ID = Object.freeze(Object.fromEntries(KINDS.map((o, i) => [o.k, i]).filter((x) => x[0])));

// Titres (masculin, féminin) et leur poids : un titre plus lourd remplace un plus léger.
export const TITLES = Object.freeze([
  null,
  ['le Balafré', 'la Balafrée', 4], ['l\'Humilié', 'l\'Humiliée', 4], ['l\'Anguille', 'l\'Anguille', 2], ['le Revenant', 'la Revenante', 5],
  ['Tueur de héros', 'Tueuse de héros', 9], ['le Vengeur', 'la Vengeresse', 8], ['le Dépouillé', 'la Dépouillée', 3], ['le Trahi', 'la Trahie', 7],
  ['l\'Obligé', 'l\'Obligée', 3], ['le Rescapé', 'la Rescapée', 6], ['Frère d\'armes', 'Sœur d\'armes', 5], ['le Gracié', 'la Graciée', 4],
  ['le Fidèle', 'la Fidèle', 5], ['le Repenti', 'la Repentie', 7], ['le Sanglant', 'la Sanglante', 3]
]);
export const T = Object.freeze({ revenant: 4, betrayed: 8, faithful: 13, repentant: 14 });
export const titleOf = (id, fem) => (TITLES[id] ? TITLES[id][fem ? 1 : 0] : '');

const at = (pl) => (pl >= 0 ? 'à ' + placeName(pl) : 'sur la route');

// Ce que l'ennemi juré te lance quand il te retrouve (k = dernier acte retenu, pl = lieu, heir = tu n'es pas celui qu'il a connu).
const TAUNT = {
  struck: (w) => `Tu m'as marqué ${w}. Regarde bien : c'est ton nom que je porte là.`,
  humbled: (w) => `${w[0].toUpperCase() + w.slice(1)}, j'ai fui devant toi. Plus jamais.`,
  fled: (w) => `Je t'ai filé entre les doigts ${w}. Cette fois, je reste.`,
  survived: () => 'Encore toi ? Tu ne sais donc pas finir ce que tu commences.',
  slew: (w) => `Je t'ai déjà couché une fois, ${w}. La terre se souvient de toi.`,
  felled: (w) => `Debout, déjà ? Je t'ai laissé vivre ${w}. Je ne fais pas deux fois la même erreur.`,
  wounded: (w) => `Tu saignes encore de ${w.replace(/^à /, '')} ?`,
  kin: (w) => `Tu as tué les miens ${w}. Depuis, je ne dors plus.`,
  robbed: () => 'Ce que tu m\'as pris, je viens le reprendre.',
  owed: () => 'Tu me dois de l\'argent. Dormir ne l\'a pas effacé.', rivalry: () => 'Encore debout ? Je te préfère à terre.', served: () => 'Fuir la nuit, sans un mot. Voilà comment tu remercies.',
  turned: () => 'Je t\'appelais ami. C\'est fini.'
};
const HEIR = {
  felled: (w) => `Celui qui t'a précédé, je l'ai couché ${w}. Il rampait bien.`,
  slew: (w) => `Celui qui t'a précédé est tombé sous ma main, ${w}. À ton tour.`,
  kin: () => 'Ton sang a tué les miens. Tu paieras pour lui.'
};
// Ce que l'allié juré te dit en te voyant.
const HAIL = {
  helped: (w) => `Sans toi, ${w}, je n'y serais pas arrivé. Je ne l'oublie pas.`,
  healed: (w) => `Ma blessure de ${w.replace(/^à /, '')} a guéri. C'est grâce à toi.`,
  saved: (w) => `Je te dois la vie depuis ${w.replace(/^à /, '')}. Demande, et c'est fait.`,
  gift: () => 'Ton présent, je le garde encore sur moi.',
  beside: (w) => `On s'est battus côte à côte ${w}. Compte sur moi.`,
  spared: (w) => `Tu pouvais m'achever ${w}. Tu ne l'as pas fait. Je m'en souviens.`,
  tended: () => 'Tu tiens debout ? Je n\'ai pas pansé tes plaies pour rien.', mother: () => 'Te voilà. Tu manges, au moins ?', father: () => 'Tiens-toi droit. Voilà.', sister: () => 'Encore en vie ! Bien.',
  brother: () => 'Eh, la carcasse ! Viens là.', mate: () => 'Comme au bon vieux temps, hein ?',
  turned: () => 'J\'ai eu tort sur toi. Je le sais maintenant.'
};
const JOIN = ['Je suis là !', 'À tes côtés !', 'Tiens bon, j\'arrive !'], BACK = ['Tu ne m\'échapperas pas !', 'Enfin, toi !', 'Cette fois, c\'est la fin !'];

// Réplique selon le sens (−1 ennemi juré, +1 allié juré) et l'occasion (hunt, taunt, hail, join).
export function lineOf(rec, side, mode, heir) {
  const turned = (rec[2] === T.betrayed && side < 0) || (rec[2] === T.repentant && side > 0), k = turned ? 'turned' : (KINDS[rec[3] | 0] || KINDS[0]).k, w = at(rec[4] ?? -1), n = (rec[6] | 0) + (rec[5] | 0);
  if (mode === 'join') return (side < 0 ? BACK : JOIN)[n % 3];
  if (side < 0) { const f = (heir && HEIR[k]) || TAUNT[k] || TAUNT.survived; return f(w); }
  return (HAIL[k] || HAIL.gift)(w);
}

// Ligne de mémoire pour le Livre des Liens : « Jour 12, à Brumeval : tu l'as soigné. »
const MEMO = { struck: 'tu l\'as frappé et il s\'en est tiré', humbled: 'il a fui devant toi, humilié', fled: 'il t\'a échappé', survived: 'il a survécu à un combat contre toi',
  slew: 'il t\'a abattu', felled: 'il t\'a couché et laissé la vie', wounded: 'il t\'a fait saigner', kin: 'tu as tué l\'un des siens', robbed: 'tu l\'as détroussé', helped: 'tu lui as rendu service',
  healed: 'tu l\'as soigné', saved: 'tu lui as sauvé la vie', gift: 'tu lui as fait un présent', beside: 'vous vous êtes battus côte à côte',
  spared: 'tu l\'as laissé partir', tended: 'il a pansé tes plaies',
  mother: 'ta mère. Elle ne t\'attendait plus', father: 'ton père. Il t\'attendait', sister: 'ta sœur. Elle ne t\'attendait plus', brother: 'ton frère. Il ne t\'attendait plus', mate: 'l\'enfance, le même arbre, les mêmes bêtises',
  owed: 'tu lui dois de l\'argent', rivalry: 'un serment, te voir à terre', served: 'tu as fui son service' };
export function memoOf(rec) {
  const K = KINDS[rec[3] | 0] || KINDS[0], k = K.k, w = at(rec[4] ?? -1); if (K.past) return `D'avant : ${MEMO[k]}.`;
  return k ? `Jour ${rec[5] | 0}, ${w} : ${MEMO[k]}.` : '';
}
