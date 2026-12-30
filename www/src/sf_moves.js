// www/src/sf_moves.js — Le Souffle, 1 : les gestes et ce qui les départage (pur, 0 DOM/Three/aléa). Un combat n'est plus « je frappe, tu
// frappes » : à chaque souffle chacun a déjà choisi, tout part ensemble, et c'est le geste d'en face qui dit ce que vaut le tien.
//   tempo   : quand le geste porte (0 tout de suite … 9 très tard) ; le plus vif coupe le plus lent (CUTS) ;
//   hit, dmg: ce que le geste change au coup de l'arme tenue (combat.previewAction, par sf_mods.js) ;
//   MEET    : le geste d'attaque a rencontre la réponse d : précision, part des dégâts, élan gagné par chacun, mot dit au joueur.
// La règle tient en une phrase : la garde arrête le coup, la feinte ouvre la garde, le coup vif punit la feinte et l'élan trop long,
// le coup fort enfonce la garde, l'esquive le laisse passer dans le vide. Mêmes gestes pour le héros, les gens et les bêtes (BEAST_FR).
const M = (fr, fam, tempo, hit, dmg, ap, tip) => Object.freeze({ fr, fam, tempo, hit, dmg, ap, tip });
// fam : att (frappe), def (se garde), ruse, voix, soin, pas (se déplace), rien
export const MOVES = Object.freeze({
  quick: M('Devancer', 'att', 3, 6, 0.95, 0, 'Vif : coupe un coup fort, une feinte ou un sort. La garde l\'arrête.'),
  strike: M('Frapper', 'att', 5, 0, 1.35, 0, 'Franc : bon contre qui se découvre.'),
  heavy: M('Frapper fort', 'att', 8, -6, 2.05, 1, 'Lent : enfonce une garde. L\'esquive le laisse dans le vide.'),
  final: M('Coup décisif', 'att', 5, 18, 2.9, 1, 'Tout l\'élan dans un seul geste.'),
  feint: M('Feinter', 'ruse', 6, 0, 1.15, 0, 'Ouvre une garde, trompe une esquive. Un coup vif la punit.'),
  shove: M('Pousser', 'att', 4, 0, 1, 0, 'Bouscule une garde ; vers le feu, le vide ou un mur, il le paie.'),
  guard: M('Parer', 'def', 0, 0, 1, 0, 'Arrête les coups vifs et francs, puis riposte.'),
  dodge: M('Esquiver', 'def', 0, 0, 1, 2, 'Laisse passer un coup fort et prend le flanc.'),
  shoot: M('Tirer', 'att', 6, 0, 1.35, 0, 'Trait ou pierre.'),
  cast: M('Incanter', 'voix', 9, 0, 1, 0, 'Long : un coup reçu brise le sort.'),
  talk: M('Parler', 'voix', 6, 0, 1, 0, 'Use son cran.'),
  care: M('Se soigner', 'soin', 6, 0, 1, 0, 'Panse ou relève.'),
  move: M('Se déplacer', 'pas', 0, 0, 1, 0, 'Change de place.'),
  flee: M('Fuir', 'pas', 0, 0, 1, 0, 'Tourner le dos et courir. Qui est au contact frappe au passage ; un homme se sème, un loup rarement.'),
  wait: M('Souffler', 'rien', 0, 0, 1, 0, 'Reprend haleine : un cran d\'élan, un œil plus sûr.'),
  swap: M('Changer d\'arme', 'pas', 1, 0, 1, 1, 'Un temps du souffle. Une main exercée dégaine et frappe d\'un seul geste.'),
  purse: M('Jeter sa bourse', 'voix', 1, 0, 1, 0, 'La moitié de vos pièces par terre : qui vit de la route se baisse, et ne court plus.'),
  help: M('Appeler à l\'aide', 'voix', 1, 0, 1, 0, 'Votre voix porte loin : les braves du cercle entrent, la garde accourt.'),
  bind: M('Ligoter', 'soin', 5, 0, 1, 0, 'Un vaincu se lie d\'une corde, sinon de ce que vous avez. Il vous suivra.'),
  soothe: M('Apaiser', 'voix', 5, 0, 1, 0, 'Ce qu\'elle aime manger, ou votre voix quand elle doute. Une morsure coupe tout.'),
  gfeign: M('Faire le mort', 'sol', 3, 0, 1, 0, 'L\'ours s\'en va, l\'homme prend la bourse et part. Les loups et les goules, eux, sentent la vie.'),
  gcrawl: M('Ramper', 'sol', 3, 0, 1, 0, 'Une case plus loin. Hors de vue, on vous oublie.'),
  gbeg: M('Implorer', 'sol', 3, 0, 1, 0, 'Pèse sur sa pitié, s\'il en a.'),
  gkick: M('Ruer', 'sol', 3, 0, 1, 0, 'Une seule fois : se relever d\'un coup, ou tout perdre.')
});
export const ATT = Object.freeze({ quick: 1, strike: 1, heavy: 1, final: 1, feint: 1, shove: 1, shoot: 1 }); // porte un coup
export const DEF = Object.freeze({ guard: 1, dodge: 1 });
// Ce qu'un coup reçu en chemin interrompt (le geste est plus lent, ou demande les deux mains et toute l'attention).
export const CUTS = Object.freeze({ heavy: 1, cast: 1, care: 1, feint: 1, talk: 1, shoot: 1, bind: 1, soothe: 1 });

const R = (hit, dmg, a, d, w = '') => Object.freeze({ hit, dmg, a, d, w }); // élan : a à l'attaquant, d au défenseur, si le coup tourne comme prévu
// Contre une garde : ce que la garde retire déjà au coup (guard_up.pen, parade) est à part ; ici, ce que le geste d'attaque y change.
export const MEET = Object.freeze({
  quick: { guard: R(-8, 1, -1, 2, 'Sur sa garde'), dodge: R(-10, 1, 0, 1, 'Il s\'écarte'), feint: R(20, 1.1, 2, -2, 'En pleine feinte'), heavy: R(12, 1, 2, -2, 'Avant son coup'), cast: R(20, 1, 2, -2, 'Avant le sort') },
  strike: { guard: R(-5, 1, -1, 2, 'Sur sa garde'), dodge: R(-28, 1, -1, 1, 'Il s\'écarte'), feint: R(15, 1.1, 2, -1, 'En pleine feinte'), heavy: R(6, 1, 1, 0, 'Pendant son élan'), cast: R(15, 1, 2, -2, 'Avant le sort') },
  heavy: { guard: R(30, 0.75, 1, -2, 'Garde enfoncée'), dodge: R(-55, 1, -2, 2, 'Dans le vide'), feint: R(8, 1, 1, -1, 'Il feintait'), cast: R(10, 1, 1, -1, 'Pendant le sort') },
  final: { guard: R(20, 0.8, 0, -1, 'Garde brisée'), dodge: R(-30, 1, -2, 2, 'Il s\'écarte'), feint: R(10, 1, 0, -2, 'Il feintait') },
  feint: { guard: R(42, 1.3, 2, -2, 'Garde ouverte'), dodge: R(24, 1.15, 2, -2, 'Pris à contre-pied') },
  shove: { guard: R(28, 1, 2, -1, 'Garde bousculée'), dodge: R(-40, 1, -1, 2, 'Dans le vide'), heavy: R(12, 1, 1, -1, 'En plein élan') },
  shoot: { guard: R(-4, 1, 0, 1, 'Il se couvre'), dodge: R(-26, 1, 0, 1, 'Il s\'écarte'), cast: R(12, 1, 2, -2, 'Avant le sort') }
});
const OPEN = R(12, 1, 1, -1, 'À découvert'), NONE = R(0, 1, 1, -1), OPENED = { care: 1, talk: 1, wait: 1, move: 1, flee: 1, purse: 1, help: 1, bind: 1, soothe: 1 };
// Le coup a contre la réponse d ('' : on ne sait pas). Toujours un objet.
export function meet(a, d) { const r = d && MEET[a] && MEET[a][d]; return r || (d && ATT[a] && OPENED[d] ? OPEN : NONE); }

// Part de dégâts que le geste a promet contre la réponse d (chances d'un coup ordinaire : HIT).
const HIT = 0.65, soft = (a) => a === 'quick' || a === 'strike' || a === 'shoot', odd = (a, d) => Math.max(0.05, Math.min(0.95, HIT + (MOVES[a].hit + meet(a, d).hit) / 100 - (d === 'guard' ? 0.2 : 0)));
const deals = (a, d) => (!ATT[a] ? 0 : a === 'shove' ? 0.2 * odd(a, d) : MOVES[a].dmg * meet(a, d).dmg * odd(a, d) * (d === 'guard' && soft(a) ? 0.5 : 1));
const cuts = (a, d) => (ATT[a] && CUTS[d] && MOVES[a].tempo + 1 < MOVES[d].tempo ? 0.85 * odd(a, d) : 0);
// Ce que vaut a contre d, d'un nombre : ce qu'il donne moins ce qu'il prend, plus ce que l'élan et le déséquilibre promettent (IA, essais).
export function worthOf(a, d) {
  let v = deals(a, d) * (1 - cuts(d, a)) - deals(d, a) * (1 - cuts(a, d)); const r = meet(a, d), q = meet(d, a);
  if (ATT[a]) v += (r.a - r.d) * 0.1 * (r.a > 0 ? odd(a, d) : 1) + (a === 'shove' ? 0.3 * odd(a, d) : 0); if (ATT[d]) v -= (q.a - q.d) * 0.1 * (q.a > 0 ? odd(d, a) : 1);
  if (a === 'guard' && soft(d)) v += 0.55; if (d === 'guard' && soft(a)) v -= 0.55; // la riposte
  if (a === 'dodge' && (d === 'heavy' || d === 'shove' || d === 'final')) v += 0.5; if (d === 'dodge' && (a === 'heavy' || a === 'shove' || a === 'final')) v -= 0.5; // emporté par son élan
  return v;
}

// Le même geste chez une bête : ce qu'elle fait vraiment.
export const BEAST_FR = Object.freeze({ quick: 'Coup de dents', strike: 'Morsure', heavy: 'Charge', final: 'Mise à mort', feint: 'Fausse charge', shove: 'Bousculade', dodge: 'Tourne autour', guard: 'Se ramasse', talk: 'Gronde', move: 'Approche', flee: 'Détale', wait: 'Guette', care: 'Lèche ses plaies' });
export const PACT = Object.freeze(['quick', 'strike', 'heavy', 'guard', 'dodge', 'feint', 'shove']); // les réponses d'un duel, dans l'ordre des boutons

// Style de combat : le poids de chaque geste (quick, strike, heavy, guard, dodge, feint, shove), son adresse à lire l'autre (wit 0..1, part
// de ses choix tirée de ce que l'autre fait d'habitude), sa constance (0 imprévisible … 1 réglé comme une horloge).
const S = (fr, w, wit, steady) => Object.freeze({ fr, w: Object.freeze(w), wit, steady });
export const STYLES = Object.freeze({
  novice: S('maladroit', [1, 5, 3, 1, 0.5, 0, 1], 0, 0.7),
  drill: S('discipliné', [2, 3, 1.5, 4, 0.7, 0.8, 1.2], 0.45, 0.8),
  brute: S('brutal', [0.6, 2.5, 5, 0.4, 0.2, 0.2, 2.2], 0.1, 0.75),
  sly: S('rusé', [2.6, 1.6, 0.6, 1.2, 2.4, 3.4, 0.8], 0.65, 0.35),
  duel: S('fier', [2.2, 2.6, 1.8, 2, 1.6, 1.8, 0.4], 0.6, 0.5),
  wary: S('prudent', [1.4, 2, 0.5, 4, 2.2, 0.6, 0.8], 0.4, 0.65),
  wild: S('téméraire', [3.4, 3, 3, 0.2, 0.6, 0.5, 1.4], 0.1, 0.45),
  drunk: S('imprévisible', [2, 2, 2, 1, 1.4, 1, 2.4], 0, 0),
  shooter: S('à distance', [2, 1.5, 0.3, 1, 3, 0.4, 1.6], 0.3, 0.5),
  // bêtes : le loup teste avant de mordre, le sanglier fonce tout droit, l'ours balaie, le cerf acculé charge puis s'écarte
  wolf: S('teste avant de mordre', [2.4, 3, 0.8, 0, 2.6, 3, 0], 0.35, 0.4),
  boar: S('fonce tout droit', [0.6, 1.2, 6, 0, 0, 0.6, 2.4], 0, 0.9),
  bear: S('balaie devant lui', [0.8, 2.6, 4, 0, 0, 1.6, 1.6], 0.15, 0.7),
  stag: S('frappe et s\'écarte', [1.6, 1.4, 2.4, 0, 3, 0.8, 0], 0.2, 0.5),
  lynx: S('bondit puis recule', [3.6, 2, 1.6, 0, 3, 1.6, 0], 0.45, 0.35),
  ghoul: S('s\'acharne', [3.4, 4, 2, 0, 0, 0, 1], 0, 0.6)
});
