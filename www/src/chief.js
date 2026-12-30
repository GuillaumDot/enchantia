// www/src/chief.js — Ce que veut un chef (pur, 0 DOM/Three/aléa). Maire, porion, chef de bande : un être vivant, avec le tempérament qu'on lui
// connaît (hero_traits.traitsOf). De ce tempérament vient une ambition, et de l'ambition ses choix : le glorieux veut des bourgs sous lui, l'avare des
// marchés, le bon des ventres pleins, le prudent des murs et des alliés, le pieux la paix du temple, le loyal la faveur du roi. Rien n'est sauvé : qu'il
// meure ou qu'on le remplace, et la politique du lieu change le jour même. Il ne décide que sur ce que son bourg SAIT (hears : les nouvelles arrivées).
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { newsAt } from './tidings.js';
import { transientOf } from './climate.js';
import { chiefOf } from './power.js';

export const AIM = Object.freeze({ glory: 1, wealth: 2, people: 3, order: 4, faith: 5, crown: 6 });
export const AIM_FR = Object.freeze({ 1: 'voir d\'autres bourgs lui obéir', 2: 'tenir les marchés de l\'île', 3: 'que personne n\'ait faim chez lui', 4: 'dormir derrière de bons murs et de bons alliés', 5: 'la paix, et le temple plein', 6: 'plaire au roi' });
// tempérament -> ambition, puis penchants : guerre (âpreté), parole (ce que vaut la sienne), ruse, bourse (ce qu'il aime garder), de 0 à 3
const T = { stoic: [4, 1, 3, 0, 1], hot: [1, 3, 2, 0, 1], wary: [4, 1, 2, 2, 2], bold: [1, 3, 2, 1, 0], gentle: [3, 0, 3, 0, 0], proud: [1, 2, 3, 0, 1], sly: [2, 1, 0, 3, 2], dreamy: [5, 0, 2, 0, 0],
  thrifty: [2, 1, 2, 1, 3], hardy: [4, 2, 2, 0, 1], jovial: [3, 0, 2, 0, 0], grim: [4, 2, 1, 2, 2], pious: [5, 0, 3, 0, 1], curious: [2, 1, 2, 2, 0], greedy: [2, 2, 1, 2, 3], loyal: [6, 1, 3, 0, 1] };
const NONE = Object.freeze({ i: -1, k: '', aim: 0, war: 0, word: 2, guile: 0, purse: 1 });

// Le chef de la puissance id : { i, k (tempérament), aim, war, word, guile, purse }. i = -1 : personne ne commande, on ne décide rien.
export function chiefMind(s, id) {
  const W = transientOf(s), C = W.chm && W.chm.d === s.day ? W.chm : (W.chm = { d: s.day, m: {} }), i = chiefOf(s, id); const old = C.m[id]; if (old && old.i === i) return old;
  if (i < 0) return (C.m[id] = NONE); const k = traitsOf(s, i).temper.k, t = T[k] || T.stoic; return (C.m[id] = Object.freeze({ i, k, aim: t[0], war: t[1], word: t[2], guile: t[3], purse: t[4] }));
}
export const chiefName = (s, id) => { const i = chiefOf(s, id); return i >= 0 ? personOf(s, i).first : ''; };
export const aimLine = (s, id) => { const m = chiefMind(s, id); return m.i >= 0 ? AIM_FR[m.aim] : ''; };

// Ce que le lieu place sait d'un fait : les nouvelles de ce genre (k) arrivées jusqu'à lui depuis moins de `days` jours, triées des plus fraîches.
// test(a, t) garde celles qui comptent (a : les arguments de la nouvelle).
export function hears(s, place, k, test = null, days = 12) { return place < 0 ? [] : newsAt(s, place, 0).map((x) => x.t).filter((t) => t.k === k && s.day - t.d <= days && (!test || test(t.a, t))).sort((a, b) => b.d - a.d || b.i - a.i); }
