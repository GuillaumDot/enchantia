// www/src/reserve_say.js — Les mots de la réserve (pur, 0 DOM/Three/aléa) : ce que dit l'habitant qui élude, refuse ou ment, selon le
// sujet et sa raison (timide, méfiant devant une capuche, apeuré, brigand, assassin, agent, déserteur, en deuil, tenu par son métier,
// enfant à qui l'on a appris à se taire), et le nom d'emprunt qu'il donne : le sobriquet du brigand, un faux prénom pour qui a fui.
// Le nom d'emprunt entendu est gardé dans ext.ka (1 sobriquet, 2 faux prénom) : l'étiquette le montre tant qu'on ne sait pas le vrai.
import { hash2D } from './state.js';
import { FIRST, personOf } from './npc_names.js';
import { knowOf } from './kin_know.js';

const SOBRIQUET = [['l\'Ombre', 'l\'Ombre'], ['le Gris', 'la Grise'], ['Sans-Nom', 'Sans-Nom'], ['le Passant', 'la Passante']];
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const g = (f, m, w) => (f ? w : m);
const pick = (L, s, i, k = 0) => L[(hash2D(i, s.day + k, s.seed | 0) >>> 0) % L.length];

// Le nom d'emprunt de i : { k: 1 sobriquet | 2 faux prénom, name }.
export function aliasOf(s, i, k = 1) {
  const p = personOf(s, i), h = hash2D(i, 47, s.seed | 0) >>> 0;
  if (k === 1) return { k, name: p.nick || SOBRIQUET[h % SOBRIQUET.length][p.sex ? 1 : 0] };
  const L = FIRST[p.sex ? 1 : 0]; let f = L[h % 64]; if (f === p.first) f = L[(h + 17) % 64]; // jamais son vrai prénom
  return { k, name: f };
}
// Le nom d'emprunt que le héros a entendu, tant qu'il ne sait pas le vrai ('' sinon) : « Le Balafré », ou le faux prénom tout court.
export function heardAlias(s, i) {
  const e = s.ext && s.ext[i]; if (!e || !e.ka || knowOf(s, i) > 0) return '';
  const a = aliasOf(s, i, e.ka); return a.k === 1 ? `« ${cap(a.name)} »` : a.name;
}

// Ce qu'il dit à la place, sujet t, verdict V { v, k } ; '' quand il se tait simplement.
const L = {
  name: { dodge: { shy: ['Qui le demande ?', 'On se connaît à peine.', 'Mon nom ? Plus tard, peut-être.'], child: ['Maman dit qu\'il faut pas dire son nom aux étrangers.'],
    hood: ['Je ne donne pas mon nom à une capuche. Montre-toi d\'abord.'], fear: ['Pourquoi tu veux le savoir ? Tu es de la garde ?'], bastard: ['Mon nom ? Je n\'en porte que la moitié.'] },
  deny: { shy: ['Mon nom ne te regarde pas.', 'Je ne dis pas mon nom au premier venu.'], fear: ['Je ne te dirai rien. Passe ton chemin.'], outlaw: ['Les noms, ça finit sur les avis de recherche.'],
    deserter: ['Mon nom ? J\'en ai changé, et ça ne te regarde pas.'], hood: ['Montre ton visage, et on verra pour les noms.'], child: ['Je dis pas mon nom aux inconnus !'] } },
  home: { lie: { outlaw: ['Je suis de passage.'], serf: ['Je viens de loin, d\'au-delà des collines. J\'ai toujours été libre.'] },
    dodge: { shy: ['D\'ici et d\'ailleurs.'], child: ['J\'habite par là.'] }, deny: { shy: ['D\'où je viens ne te regarde pas.'] } },
  before: { lie: { asn: ['Avant ? J\'ai toujours fait ce que je fais.'], deserter: ['Avant, je travaillais la terre, comme tout le monde.'], serf: ['J\'ai toujours été libre, moi.'] },
    dodge: { poacher: ['Avant… disons que je connaissais bien les bois du seigneur.'], bastard: ['Mon père ? Un grand nom qui ne veut pas du mien.'], shy: ['Le passé, c\'est le passé.'] },
    deny: { deserter: ['Ce que je faisais avant, je l\'ai laissé derrière moi.'], shy: ['Ce que je faisais avant ne regarde que moi.'] } },
  trade: { dodge: { shy: ['Je gagne mon pain.'] }, deny: { shy: ['Je gagne mon pain, ça te suffit.'] } },
  gain: { dodge: { job: ['Je vends, j\'achète. Le reste, c\'est mon affaire.'], shy: ['Je m\'en sors. Ne m\'en demande pas plus.'] }, deny: { job: ['Mes affaires sont mes affaires.'], shy: ['Ce que je gagne ne regarde que moi.'] } },
  kin: { dodge: { grief: ['Ma famille… non. Pas aujourd\'hui.'], child: ['Je dois pas parler de la maison.'], shy: ['Ma famille, c\'est mon affaire.'] },
    deny: { grief: ['Ne me parle pas des miens.'], shy: ['Laisse ma famille en dehors de ça.'] } },
  past: { dodge: { deserter: ['La guerre ? J\'y étais. Je n\'en dirai pas plus.'], wrong: ['Il y a des choses que je préfère oublier.'], grief: ['Ça fait encore mal. Parlons d\'autre chose.'], shy: ['Je n\'aime pas remuer le passé.'] },
    deny: { deserter: ['La guerre, je n\'en parle pas. Jamais.'], wrong: ['Le passé est mort. Laisse-le où il est.'], grief: ['Tais-toi. Tu ne sais pas ce que c\'est.'], shy: ['Le passé ne regarde que moi.'] } },
  goal: { lie: { asn: ['Je fais ma journée, comme tout le monde.', 'Rien de spécial. Le travail, la taverne, le lit.'], agent: ['Je mendie, tu le vois bien. Une pièce ?'], outlaw: ['Je me promène. C\'est permis ?'] },
    dodge: { plot: ['Des histoires de guilde. Rien pour toi.'], wrong: ['Rien qui te regarde.'], shy: ['Oh, rien d\'intéressant.'] },
    deny: { outlaw: ['Ça ne te regarde pas.'], plot: ['Des affaires qui ne te concernent pas.'], shy: ['Mes affaires ne regardent que moi.'], fear: ['Je ne te dirai rien. Laisse-moi.'] } },
  others: { dodge: { shy: ['Pas grand-chose à raconter.'], fear: ['Je ne veux pas d\'histoires.'] },
    deny: { job: ['Le guet ne colporte pas.'], priest: ['Ce qu\'on me confie reste entre le dieu et moi.'], asn: ['Je ne me mêle pas des affaires des autres.'],
      agent: ['Je ne sais rien, moi. Je ne vois personne.'], outlaw: ['Les nouvelles, c\'est nous qui les faisons.'], plot: ['Je ne colporte rien. Demande ailleurs.'], shy: ['Je ne suis pas du genre à colporter.', 'Rien qui te regarde, étranger.'] } },
  news: { deny: { shy: ['Rien qui te regarde, étranger.', 'Demande à d\'autres.'], fear: ['Je ne sais rien, moi.'] } },
  post: { dodge: { job: ['Le guet tient. C\'est tout ce que tu as besoin de savoir.'] }, deny: { job: ['Les rondes du guet, ça ne regarde pas les étrangers. Circule.'] } }
};
export function veilLine(s, i, t, V, role = '') {
  const T = L[t], B = T && T[V.v]; if (!B) return '';
  const k = V.k === 'job' && role === 'priest' ? 'priest' : V.k;
  return pick(B[k] || B.shy || B.job || Object.values(B)[0], s, i);
}
// Le mensonge sur le nom : le sobriquet du brigand, ou un faux prénom dit sans broncher.
export function aliasLine(s, i, a) { return a.k === 1 ? pick([`Appelle-moi ${a.name}.`, `On m'appelle ${a.name}. Ça te suffira.`], s, i) : `Je m'appelle ${a.name}.`; }
// Le nom lâché sous la peur.
export const fearName = (s, i) => `Je… je m'appelle ${personOf(s, i).full}. Ne me fais pas de mal.`;
// Quand il a tu une partie de sa vie : un mot pour le dire.
export function closeLine(s, i, k, v) {
  if (k === 'grief') return 'Pour le reste… je n\'ai pas le cœur à en parler.';
  if (k === 'deserter' || k === 'asn' || k === 'wrong') return 'Le reste, je l\'ai laissé derrière moi.';
  return v === 'deny' ? pick(['Pour le reste, passe ton chemin.', 'Je n\'en dirai pas plus.', 'Ça suffira pour aujourd\'hui.'], s, i, 5) : 'Pour le reste, on verra quand on se connaîtra mieux.';
}
// Quand le héros sent le mensonge : ce que trahit le visage (entre parenthèses, narration).
export function tellTale(s, i) { const f = personOf(s, i).sex; return pick([`(Son regard fuit.)`, `(${g(f, 'Il', 'Elle')} a hésité une seconde de trop.)`, `(Le ton sonne faux.)`], s, i, 3); }
// Ce qui le fait parler : le prénom donné en retour, la pièce, la menace, l'insistance, le mensonge démasqué.
export const LOOSE = Object.freeze({
  give: ['Enchanté. ', 'Bon. Puisque tu te présentes… '], giveNo: ['Enchanté. Le mien, je le garde.'],
  coin: ['Pour ce prix-là… ', 'Le cuivre délie les langues. '], coinNo: ['Garde ton cuivre.', 'Tu crois m\'acheter ?'], coinRich: ['Tu n\'as pas de quoi payer ce que je sais.'],
  scare: ['D\'accord, d\'accord ! ', 'Ne me fais pas de mal ! '], scareNo: ['Tes menaces ne me font pas peur.', 'Essaie donc, pour voir !'], scareLaw: ['Menacer le guet ? Passe ton chemin avant que je t\'enferme.'],
  press: ['Bon… puisque tu insistes. ', 'Tu es têtu, toi. '], pressNo: ['J\'ai dit non.', 'N\'insiste pas.'],
  bared: ['…Tu as raison. ', '…Bon. Tu m\'as percé à jour. '], baredNo: ['Tu me traites de menteur ?', 'Fais attention à ce que tu dis.']
});
export const loose = (k, s, i) => pick(LOOSE[k], s, i, 5);
