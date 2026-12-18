// www/src/fealty_lines.js — Ce que la fidélité fait dire (pur, 0 DOM/Three/aléa ; variantes par hachage). Trois usages : la bulle quand
// un être franchit un palier (« Je te suivrai jusqu'au bout. », « Le chef nous laisse crever. »), la réponse quand on lui demande où il en
// est ou ce qu'il pense de celui qu'il sert, et les mots des actes (partir, trahir, se dérober, défendre, venger, déserter). Chaque phrase
// porte sa raison, celle que fealty.whyOf a retenue : la faim, la solde, les coups, la victoire, le sang des siens. Rien n'est inventé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { personOf } from './npc_names.js';
import { FEAL, STAND_FR, standOf, liegeOf, fealtyOf, whyOf, lordWord } from './fealty.js';

const FL = MATH_CAPS.FLAGS, N = {};
// Les raisons, dites comme on les dit (« … : la faim »).
export const WHY_FR = Object.freeze({ won: 'les combats gagnés ensemble', fell: 'les camarades tombés', saved: 'la vie sauve', kin_saved: 'un proche sauvé', cared: 'les soins reçus',
  helped: 'l\'aide reçue', gift: 'les présents', taught: 'ce qu\'on lui a appris', paid: 'la solde versée', unpaid: 'la solde qui ne vient plus', share: 'sa part du butin',
  robbed: 'ce qu\'on lui a pris', hungry: 'la faim', fed: 'la gamelle pleine', beaten: 'les coups', weak: 'un chef plus faible que soi', strong: 'un chef qui en impose',
  trust: 'la confiance qu\'on lui fait', broke: 'une parole trahie', kept: 'la parole tenue', lied: 'les mensonges', kin_killed: 'le sang des siens', cruel: 'ce qu\'il a vu faire',
  angry: 'la colère du bourg', content: 'un bourg qui va bien', served: 'le chemin fait ensemble', regret: 'le métier qui lui manque', bond: 'l\'escouade', spared: 'la grâce accordée',
  brave: 'le courage qu\'il a vu', mourn: 'le deuil', denied: 'ses demandes rejetées' });
const g = (t, fem) => t.replace(/%F/g, fem ? 'fière' : 'fier').replace(/%e/g, fem ? 'e' : '');
const pick = (s, i, L) => L[(hash2D(i, s.day, (s.seed | 0) ^ 0xfa17) >>> 0) % L.length];
const first = (s, j) => (j === s.playerIdx ? 'toi' : personOf(s, j).first);
const fem = (s, i) => personOf(s, i).sex === 1;

// À toi, recrue : ce qui l'attache (UP) ou l'éloigne (DOWN), dit au héros.
const UP = { won: 'On a gagné ensemble. Ça compte.', saved: 'Tu m\'as sauvé la vie. Je ne l\'oublierai pas.', cared: 'Merci de m\'avoir soigné%e.', gift: 'Pour moi ? Merci.',
  share: 'Ma part. Voilà qui est juste.', served: 'Ça en fait, du chemin, ensemble.', strong: 'On parle de toi partout. Je suis %F de te suivre.', kept: 'Tu tiens parole. C\'est rare.',
  trust: 'Tu peux compter sur moi.', bond: 'On est soudés, maintenant.', helped: 'Tu m\'as tiré%e d\'affaire.', taught: 'Tu m\'as appris quelque chose. Merci.' };
const DOWN = { hungry: 'On crève de faim, à te suivre.', beaten: 'Lève encore la main sur moi, et tu verras.', cruel: 'Ce que tu as fait là… je ne t\'ai pas suivi%e pour ça.',
  kin_killed: 'Tu as tué les miens. Je ne l\'oublierai pas.', robbed: 'Tu m\'as volé%e. Moi !', broke: 'Ta parole ne vaut plus rien.', lied: 'Tu m\'as menti.', fell: 'On enterre trop des nôtres.',
  regret: 'Mon ancien métier me manque, et toi, tu ne vois rien.', denied: 'Je te demande si peu, et tu me le refuses.', weak: 'Je suis plus fort%e que toi. Pourquoi c\'est toi qui commandes ?', bond: 'Cette escouade se déchire.' };
const STEP = { devoted: ['Je te suivrai jusqu\'au bout. Tu as ma parole.', 'Où tu iras, j\'irai.'], faithful: ['Bon. Je reste avec toi.', 'Tu as regagné ma confiance.'],
  wavering: ['Je ne sais plus si j\'ai bien fait de te suivre.', 'Je te suis… pour l\'instant.'], leaving: ['Encore une fois et je m\'en vais.', 'Je ne tiendrai plus longtemps.'] };
// Entre habitants : ce que le brigand, le soldat, l'habitant disent de celui qu'ils servent (à la cantonade, ou à un camarade).
const NPC_DOWN = { chief: { hungry: 'Le chef nous laisse crever.', fell: 'Encore un frère de tombé…', weak: 'Il ne fait pas le poids, le chef.', beaten: 'Le chef cogne les siens. Ça finira mal.' },
  officer: { unpaid: 'Toujours pas de solde. Je ne vais pas tenir.', beaten: 'Le sergent nous traite comme des chiens.' },
  mayor: { angry: 'Ce maire ne fait rien pour nous.' }, king: { angry: 'Le roi nous saigne.', unpaid: 'Le roi ne paie plus ses soldats.' },
  patron: { unpaid: 'Le patron ne paie plus.', beaten: 'Le patron lève la main sur nous.' } };
const NPC_UP = { chief: 'Le chef nous mène bien. Je le suivrai partout.', officer: 'Pour mon capitaine, je donnerais ma vie.', mayor: 'Notre maire veille sur nous.',
  king: 'Vive le roi. Il nous protège.', patron: 'Bon patron. On ne trouve pas mieux.' };

// La bulle d'un palier franchi (événement 'fealty') : '' quand il n'y a rien à dire (bête, ou palier sans phrase).
export function stepLine(s, e) {
  const i = e.idx, n = getNpc(s, i, N); if (n.bitFlags & FL.BEAST) return '';
  const up = STAND_RANK[e.k] > STAND_RANK[e.was], f = fem(s, i);
  if (e.to === s.playerIdx) { const by = up ? UP[e.why] : DOWN[e.why]; return g((by && e.k !== 'devoted' ? by + ' ' : '') + pick(s, i, STEP[e.k]), f) }
  if (up) return e.k === 'devoted' ? NPC_UP[e.bond] || '' : '';
  const D = NPC_DOWN[e.bond] || {}; return e.k === 'wavering' || e.k === 'leaving' ? D[e.why] || '' : '';
}
const STAND_RANK = { leaving: 0, wavering: 1, faithful: 2, devoted: 3 };

// Ce que dit la recrue quand le héros lui demande « Es-tu toujours avec moi ? ».
export function askLine(s, i) {
  const v = fealtyOf(s, i, s.playerIdx), k = standOf(v), f = fem(s, i), dn = whyOf(s, i, -1), up = whyOf(s, i, 1);
  if (k === 'devoted') return g('Toujours. Où tu iras, j\'irai.' + (up ? ` ${cap(WHY_FR[up])}, ça ne s'oublie pas.` : ''), f);
  if (k === 'faithful') return g('Oui. Tu peux compter sur moi.' + (dn ? ` Mais ${WHY_FR[dn]}… fais attention.` : up ? ` ${cap(WHY_FR[up])}, ça compte.` : ''), f);
  if (k === 'wavering') return g('Pour l\'instant…' + (dn ? ` ${cap(WHY_FR[dn])}, ça me pèse.` : ' Je me pose des questions.'), f);
  return g('Je ne sais pas combien de temps encore.' + (dn ? ` ${cap(WHY_FR[dn])} : voilà ce qui me ronge.` : ''), f);
}
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

// Ce qu'un habitant dit de celui qu'il sert (« Que penses-tu de ton chef ? ») ; hush : le suzerain est à portée de voix.
export function lordLine(s, i, hush = false) {
  const L = liegeOf(s, i); if (!L) return 'Je ne sers personne. Je ne dois rien à personne.';
  const v = fealtyOf(s, i), k = standOf(v), who = first(s, L.j), dn = whyOf(s, i, -1), up = whyOf(s, i, 1), f = fem(s, i);
  if (hush && (k === 'wavering' || k === 'leaving')) return `(${f ? 'Elle' : 'Il'} jette un œil vers ${who}.) Pas ici.`;
  if (k === 'devoted') return g(`${who} ? Je lui dois tout. Je me ferais tuer pour ${personOf(s, L.j).sex === 1 ? 'elle' : 'lui'}.` + (up ? ` ${cap(WHY_FR[up])}, vois-tu.` : ''), f);
  if (k === 'faithful') return g(`${who} est juste. Je le sers sans me plaindre.` + (dn ? ` Même si ${WHY_FR[dn]}…` : ''), f).replace(' le sers', personOf(s, L.j).sex === 1 ? ' la sers' : ' le sers');
  if (k === 'wavering') return g(`${who}… je ne sais plus.` + (dn ? ` ${cap(WHY_FR[dn])}, à la longue, ça use.` : ''), f);
  return g(`Je ne resterai plus longtemps auprès de ${who}.` + (dn ? ` ${cap(WHY_FR[dn])} : il y a des limites.` : ''), f);
}
// Libellé de la question selon le lien : « Que penses-tu de ton chef ? », « … du roi ? ».
export function lordAsk(s, i) {
  const L = liegeOf(s, i); if (!L || L.j === s.playerIdx) return '';
  const w = lordWord(s, i, L.j, L.k).replace(/^son /, 'ton ').replace(/^sa /, 'ta ').replace(/^le /, 'du ').replace(/^la /, 'de la ');
  return `Que penses-tu ${/^(du|de la) /.test(w) ? w : 'de ' + w} ?`;
}

// Les mots des actes : k = 'left' | 'betray' | 'turn' | 'shirk' | 'wild' | 'bite' | 'defend' | 'avenge' | 'desert' | 'coup' | 'sold' | 'mourn'.
export function actLine(s, i, k, o = {}) {
  const f = fem(s, i), lord = o.j !== undefined && o.j >= 0 ? first(s, o.j) : '', why = o.why ? WHY_FR[o.why] : '';
  const T = { left: o.j === s.playerIdx ? `Je m'en vais. Ne me cherche pas.${why ? ' ' + cap(why) + ', c\'en est trop.' : ''}` : `Je quitte ${lord}. C'est fini.`,
    turn: 'Tu as tué les miens. Défends-toi !', shirk: 'Je ne me bats pas pour toi. Plus maintenant.', defend: `Ne touche pas à ${lord} !`,
    avenge: o.by === s.playerIdx ? `Tu as tué ${lord}. Je te le ferai payer.` : `${lord} est mort${o.j >= 0 && personOf(s, o.j).sex === 1 ? 'e' : ''}. Je n'oublierai pas qui l'a fait.`,
    desert: 'Sans solde, pas de soldat. Je m\'en vais.', coup: 'C\'est moi qui commande, maintenant.', mourn: `${lord}… Je ne peux pas y croire.` };
  return g(T[k] || '', f);
}
// La phrase du héros (toast) quand un des siens agit : '' si rien à dire.
export function actToast(s, i, k, o = {}) {
  const n = getNpc(s, i, N), name = o.name || personOf(s, i).first, f = !(n.bitFlags & FL.BEAST) && fem(s, i), what = o.what || '';
  return g({ left: `${name} t'a quitté : ${WHY_FR[o.why] || 'il en avait assez'}.`.replace('il en', f ? 'elle en' : 'il en'), betray: `${name} t'a trahi : parti%e dans la nuit${what ? ' avec ' + what : ''}.`,
    turn: `${name} se retourne contre toi.`, shirk: `${name} refuse de se battre pour toi.`, wild: `${name} est retourné%e à la vie sauvage.`, bite: `${name} montre les crocs : tu l'as trop maltraité%e.`,
    devoted: `${name} te jure fidélité.`, wavering: `${name} doute de toi${o.why && WHY_FR[o.why] ? ' (' + WHY_FR[o.why] + ')' : ''}.`, leaving: `${name} est sur le point de partir${o.why && WHY_FR[o.why] ? ' (' + WHY_FR[o.why] + ')' : ''}.`,
    lured: `${name} quitte ${o.lord || 'les siens'} pour te suivre.` }[k] || '', f);
}

// Une ligne pour la fiche du regard : envers qui il est fidèle, et pourquoi. '' s'il ne sert personne.
export function kenLine(s, i) {
  const L = liegeOf(s, i); if (!L) return '';
  const v = fealtyOf(s, i), f = fem(s, i), w = STAND_FR[standOf(v)][f ? 1 : 0], why = whyOf(s, i, v >= FEAL.faithful ? 0 : -1);
  const to = L.j === s.playerIdx ? 'envers toi' : `envers ${lordWord(s, i, L.j, L.k)} ${L.k === 'king' || L.k === 'mayor' ? '' : first(s, L.j)}`.trim();
  return cap(w) + ' ' + to + (why && WHY_FR[why] ? ` (${WHY_FR[why]})` : '');
}
// Une ligne pour le panneau de l'escouade : la fidélité de chacun des tiens. nm(i) : son nom au rendu ('' : son prénom).
export function squadLine(s, list, nm = null) {
  const out = []; for (const i of list) { const v = fealtyOf(s, i, s.playerIdx); if (v < 0) continue; const n = getNpc(s, i, N), b = !!(n.bitFlags & FL.BEAST), dn = v < FEAL.faithful ? whyOf(s, i, -1) : '';
    out.push(`${(nm && nm(i)) || personOf(s, i).first} ${STAND_FR[standOf(v)][!b && fem(s, i) ? 1 : 0]}${dn && WHY_FR[dn] ? ' (' + WHY_FR[dn] + ')' : ''}`); }
  return out.length ? 'Fidélité : ' + out.join(' · ') : '';
}
