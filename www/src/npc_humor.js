// www/src/npc_humor.js — L'humeur du moment d'un habitant, lue dans son état réel (pur, 0 DOM/Three/aléa) : sommeil, hostilité, peur,
// plaies, fièvre, ivresse, faim, soif, froid, fatigue, moral, bourse vide, ce qu'il pense du héros. Chaque cause pèse selon sa force ;
// la plus forte donne le mot (accordé), la suivante le complète ; quand rien ne pèse, son caractère (hero_traits) donne le ton. Ce qu'on voit sur lui : la fiche du regard (ui_ken.js) l'affiche.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { mindOf } from './mind.js';

const FL = MATH_CAPS.FLAGS, N = {};
// [clé, masculin, féminin, valence (-1 sombre, 0, +1 claire), indice visible]
const MOOD = {
  asleep: ['endormi', 'endormie', 0, 'dort'], hostile: ['hostile', 'hostile', -1, 'la main sur l\'arme'], terror: ['terrifié', 'terrifiée', -1, 'cherche à fuir'],
  uneasy: ['inquiet', 'inquiète', -1, 'jette des regards autour'], hurt: ['souffrant', 'souffrante', -1, 'ses plaies le tiraillent'],
  sick: ['fiévreux', 'fiévreuse', -1, 'tousse et frissonne'], drunk: ['éméché', 'éméchée', 0, 'a bu'], hungry: ['affamé', 'affamée', -1, 'le ventre creux'],
  thirsty: ['assoiffé', 'assoiffée', -1, 'la gorge sèche'], cold: ['transi', 'transie', -1, 'grelotte'], tired: ['épuisé', 'épuisée', -1, 'tient à peine debout'],
  low: ['abattu', 'abattue', -1, 'le moral au plus bas'], broke: ['soucieux', 'soucieuse', -1, 'sans le sou'], glad: ['joyeux', 'joyeuse', 1, 'tout lui sourit'],
  warm: ['chaleureux', 'chaleureuse', 1, 'te voir lui fait plaisir'], cool: ['froid', 'froide', -1, 'ne t\'aime guère'], calm: ['calme', 'calme', 0, ''],
  // le même état, en moins fort
  peckish: ['grognon', 'grognonne', -1, 'le ventre qui gargouille'], weary: ['las', 'lasse', -1, 'les traits tirés'], chilly: ['frileux', 'frileuse', -1, 'se frotte les mains'],
  glum: ['morose', 'morose', -1, 'la mine sombre'], cheer: ['enjoué', 'enjouée', 1, 'sourit volontiers'], sore: ['endolori', 'endolorie', -1, 'se tient le flanc'],
  pale: ['pâle', 'pâle', -1, 'le teint blafard'], tipsy: ['gai', 'gaie', 1, 'l\'œil brillant'], tense: ['tendu', 'tendue', -1, 'l\'oreille aux aguets'],
  busy: ['affairé', 'affairée', 0, 'tout à son ouvrage'],
  // rien ne pèse : son caractère (hero_traits.js)
  stoic: ['impassible', 'impassible', 0, 'rien ne se lit sur son visage'], hot: ['nerveux', 'nerveuse', 0, 'tapote sa ceinture'], wary: ['sur ses gardes', 'sur ses gardes', 0, 'te jauge du coin de l\'œil'],
  bold: ['assuré', 'assurée', 1, 'le menton haut'], gentle: ['paisible', 'paisible', 1, 'le regard doux'], proud: ['hautain', 'hautaine', 0, 'le dos bien droit'],
  sly: ['narquois', 'narquoise', 0, 'un demi-sourire aux lèvres'], dreamy: ['rêveur', 'rêveuse', 1, 'la tête ailleurs'], thrifty: ['préoccupé', 'préoccupée', 0, 'compte ses sous'],
  hardy: ['tranquille', 'tranquille', 0, 'solide sur ses jambes'], jovial: ['jovial', 'joviale', 1, 'le rire facile'], grim: ['renfrogné', 'renfrognée', 0, 'parle peu'],
  pious: ['serein', 'sereine', 1, 'murmure une prière'], curious: ['curieux', 'curieuse', 1, 'te détaille avec intérêt'], greedy: ['bon vivant', 'bonne vivante', 1, 'l\'air repu'],
  loyal: ['posé', 'posée', 0, 'droit dans ses bottes'],
};
export const HUMOR = Object.freeze({ dread: 120, hurt: 0.5, sick: 80, drunk: 100, hungry: 150, thirsty: 170, cold: 150, tired: 190, low: 70, glad: 190, warm: 60, cool: -30,
  tense: 60, sore: 0.85, pale: 30, tipsy: 40, peckish: 100, weary: 130, chilly: 100, glum: 100, cheer: 160 }); // seuils forts, puis légers

// Les causes présentes, de la plus forte à la plus faible : [{ k, w }].
export function humorsOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, f = n.bitFlags, H = HUMOR, out = [], add = (k, w) => out.push({ k, w });
  if (f & FL.ASLEEP) add('asleep', 2);
  if (f & FL.HOSTILE) add('hostile', 1.5);
  if (f & FL.FLEE) add('terror', 1.4); else if (n.dread > H.dread) add('uneasy', 0.5 + (n.dread - H.dread) / 270); else if (n.dread > H.tense) add('tense', 0.22);
  const hp = n.maxHp > 0 ? n.hp / n.maxHp : 1; if (hp < H.hurt) add('hurt', 0.6 + (H.hurt - hp)); else if (hp < H.sore) add('sore', 0.24);
  if (n.disease > H.sick) add('sick', 0.55 + (n.disease - H.sick) / 350); else if (n.disease > H.pale) add('pale', 0.2);
  if (n.intox > H.drunk) add('drunk', 0.4 + (n.intox - H.drunk) / 310); else if (n.intox > H.tipsy) add('tipsy', 0.2);
  if (n.hunger > H.hungry) add('hungry', 0.45 + (n.hunger - H.hungry) / 210); else if (n.hunger > H.peckish) add('peckish', 0.18);
  if (n.thirst > H.thirsty) add('thirsty', 0.45 + (n.thirst - H.thirsty) / 170);
  if (n.cold > H.cold) add('cold', 0.45 + (n.cold - H.cold) / 210); else if (n.cold > H.chilly) add('chilly', 0.18);
  if (n.fatigue > H.tired) add('tired', 0.4 + (n.fatigue - H.tired) / 130); else if (n.fatigue > H.weary) add('weary', 0.17);
  if (n.moral < H.low) add('low', 0.4 + (H.low - n.moral) / 140); else if (n.moral < H.glum) add('glum', 0.16);
  if ((n.ageLife & 7) >= 3 && n.copper <= 0 && n.hunger > 100 && !(f & FL.PLAYER)) add('broke', 0.32); // sans le sou et le repas manqué : le foyer qui nourrit n'inquiète pas
  const op = e.op | 0; if (op >= H.warm) add('warm', 0.3); else if (op <= H.cool) add('cool', 0.3 + (H.cool - op) / 280);
  if (n.moral >= H.glad) add('glad', 0.35); else if (n.moral >= H.cheer) add('cheer', 0.14);
  const m = mindOf(s, i); if (m && m.k && !(f & FL.ASLEEP)) add('busy', 0.12); // un but en cours (mind.js)
  if (!(f & FL.PLAYER)) add(traitsOf(s, i).temper.k, 0.1); // rien ne pèse : son caractère
  return out.sort((a, b) => b.w - a.w);
}

// L'humeur en mots : { k, word, hint, tone, also } ; son caractère quand rien ne pèse. also : le mot de la cause suivante, ou ''.
export function humorOf(s, i) {
  const L = humorsOf(s, i), fem = deriveNpcLook.sexOf(getNpc(s, i, N), s.ext[i]) === 1, w = (k) => MOOD[k][fem ? 1 : 0];
  const k = L.length ? L[0].k : 'calm', m = MOOD[k], hint = fem ? m[3].replace('plaies le ', 'plaies la ') : m[3];
  const nx = L.find((x, j) => j > 0 && x.w >= 0.14 && MOOD[x.k][2] !== -m[2] && x.k !== 'asleep'); // un trait de caractère ne s'ajoute pas à un état
  return { k, word: w(k), hint, tone: m[2], also: nx ? w(nx.k) : '' };
}
