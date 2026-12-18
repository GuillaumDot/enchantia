// www/src/blood_lines.js — Les mots de ceux qui voient le sang (pur, 0 DOM/Three/aléa) : la question à celui qui saigne, sa réponse
// (il nomme qui l'a blessé, ou se tait), puis la réaction de celui qui regarde selon ce qu'il sait : soigner, venger un proche, accuser,
// courir après le brigand, approuver, avoir peur, plaindre. L'auteur est nommé comme celui qui parle le connaît (memo_say.nameFor : un
// nom, « mon frère », « l'étranger », « un loup ») ; le héros est tutoyé quand c'est à lui qu'on parle. Choix stable (hachage), jamais tiré au sort.
import { hash2D } from './state.js';
import { personOf } from './npc_names.js';
import { nameFor } from './memo_say.js';

// Réactions (k de blood_seen.decide) -> répliques. {a} l'auteur, {A} le même en tête de phrase, {v} la victime ; accords : {e} de la victime,
// {s} de qui parle, {t} du héros à qui l'on parle, {il} {Il} {le} {lui} de l'auteur, {Vil} de la victime, {pr} « le premier » de qui parle.
export const BLOOD_FR = Object.freeze({
  ask: ['Qui t\'a fait ça ?', 'Tu saignes ! Qui t\'a fait ça ?', 'Par les dieux… Qui t\'a mis dans cet état ?'],
  worry: ['{v} saigne… Qu\'est-ce qui s\'est passé ?', 'Il y a du sang sur {v}. Quelqu\'un a vu ?'],
  pity: ['Fais attention à toi, {v}.', 'Ça va aller ? Montre-moi ça.'],
  kin: ['{v} ! Bouge pas, je suis là.', 'Non… {v} ! Laisse-moi voir.', '{A} t\'a fait ça ? Je suis là, {v}.'],
  avenge: ['C\'est toi qui as fait ça à {v} ?! Tu vas me le payer !', 'Tu as touché à {v}. Tu ne t\'en tireras pas comme ça.'],
  tend: ['Bouge pas, je vais te panser.', 'Appuie là-dessus. Je m\'en occupe.', 'Laisse-moi voir cette plaie.'],
  accuse: ['C\'est toi qui l\'as mis{e} dans cet état. Ne bouge pas.', 'Du sang versé ici, et c\'est toi. On va causer.', 'Je t\'ai à l\'œil. Tu as blessé {v}.'],
  hunt: ['{A} ! Halte !', 'C\'est {a} qui a fait ça ? À moi, la garde !'],
  hunt_far: ['{A}, si près d\'ici ? Je vais {le} débusquer.', 'On va faire une battue. {A} ne courra pas longtemps.'],
  brawl: ['{A} a encore levé la main ? {Il} va m\'entendre.', 'On ne frappe pas les gens ici. {A} va le savoir.'],
  just: ['{Vil} l\'a bien cherché.', 'Bien fait pour {v}.', 'On ne lève pas la main sans en payer le prix.'],
  just_out: ['Un de moins pour nous détrousser.', 'Bien fait. Ça lui apprendra à rôder par ici.', 'Les brigands récoltent ce qu\'ils sèment.'],
  excuse: ['{A} ? {Il} a dû avoir ses raisons.', 'Ne dis pas de mal de {a}. On ne sait pas tout.'],
  fear_hero: ['Tu… tu l\'as blessé{e}. Ne m\'approche pas !', 'C\'est toi qui as fait ça ? Je ne reste pas là.'],
  fear_outlaw: ['Les brigands ont fait ça ? Je rentre.', '{A} rôde encore… Vite, à l\'abri !'],
  beast: ['{A}, jusqu\'ici ? Les bêtes s\'enhardissent.', 'Mordu{e} ? Il faut garder les petits à la maison.'],
  gossip: ['{A} l\'a blessé{e} ? Quelle brute.', 'Encore {a}… Il faudra qu\'{il} en réponde.'],
  guess: ['Ce sang sur {a}… C\'est {lui}, j\'en suis sûr{s}.', 'Regarde ses mains : {a} a fait ça.'],
  guess_you: ['Ce sang sur tes mains… C\'est toi, hein ?', 'Tu as du sang qui n\'est pas le tien. C\'est toi qui as fait ça.'],
  h_pity: ['{A} t\'a bien arrangé{t}. Va te faire panser.', 'Ces brutes… Assieds-toi un moment.'],
  h_beast: ['{A} t\'a eu{t} ? Il faut laver ça vite.', 'Une morsure, ça s\'infecte. Va voir le prêtre.'],
  h_hunt: ['{A} t\'a fait ça ? Je m\'en occupe.', 'On va {le} retrouver, {a}. Repose-toi.'],
  h_deserved: ['Tu l\'as bien cherché.', 'On ne lève pas la main ici sans en payer le prix.']
});
// Réponses de celui qui saigne à qui le questionne.
export const BLOOD_ANS = Object.freeze({
  tell: ['C\'est {a}…', '{A}. C\'est {a} qui m\'a fait ça.'],
  beast: ['{A}… Il m\'a sauté dessus.', '{A}, à la lisière. J\'ai eu de la chance.'],
  fault: ['C\'est {a}… J\'avoue, je l\'avais cherché.', '{A}. Mais c\'est moi qui ai frappé {pr}.'],
  you: ['C\'est toi qui m\'as fait ça, et tu le sais.', 'Tu le demandes ? C\'est toi !'],
  hush: ['Je suis tombé{s}, c\'est tout.', 'Laisse. Ça ne te regarde pas.', 'Rien… une mauvaise chute.']
});

const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const fem = (s, i) => i >= 0 && i < s.npcCount && personOf(s, i).sex === 1;
const pick = (L, h) => L[(h >>> 0) % L.length];
function fill(s, t, who, a, v, to) { // la phrase commence par une majuscule (« Ma mère Ursule ! »)
  const an = a === -1 ? 'quelqu\'un' : nameFor(s, who, a, to), fa = fem(s, a), fv = fem(s, v), fw = fem(s, who);
  const T = { A: cap(an), a: an, v: v >= 0 ? nameFor(s, who, v, to) : '', e: fv ? 'e' : '', s: fw ? 'e' : '', t: fem(s, to) ? 'e' : '', il: fa ? 'elle' : 'il', Il: fa ? 'Elle' : 'Il', le: fa ? 'la' : 'le', lui: fa ? 'elle' : 'lui', Vil: fv ? 'Elle' : 'Il', pr: fw ? 'la première' : 'le premier' };
  return cap(t.replace(/\{(\w+)\}/g, (m, k) => T[k] ?? m));
}
const seed = (s, w, v, k) => hash2D(w * 31 + v, (s.day * 1440 + s.minute) >> 3, k.length * 7 + 3);

// Ce que w dit en voyant le sang de v (réaction k, savoir K = blood_who.knowOf). Le héros (to) est tutoyé.
export function bloodLine(s, w, v, K, k) {
  const L = k === 'guess' && K.a === s.playerIdx ? BLOOD_FR.guess_you : k === 'h_pity' && K.a <= -10 ? BLOOD_FR.h_beast : k === 'just' && K.out ? BLOOD_FR.just_out : BLOOD_FR[k];
  if (!L) return '';
  const h = seed(s, w, v, k), named = K.a !== -1, pool = L.filter((t) => named || !/\{a\}|\{A\}/.test(t));
  return fill(s, pick(pool.length ? pool : L, h), w, K.a, v, s.playerIdx);
}

// La réponse de v à w (r = 'told' : il nomme l'auteur ; 'hush' : il se tait). '' sinon.
export function bloodAnswer(s, v, w, K, r) {
  if (r !== 'told' && r !== 'hush') return '';
  const h = seed(s, v, w, r), a = K.a, k = r === 'hush' ? 'hush' : a === w ? 'you' : a <= -10 ? 'beast' : K.j > 0 ? 'fault' : 'tell';
  return fill(s, pick(BLOOD_ANS[k], h), v, a, -1, w);
}
