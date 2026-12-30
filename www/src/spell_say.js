// www/src/spell_say.js — La magie, 6 : ce qu'on en dit (pur). Les lignes du journal de combat, et les grandes annonces : serment, rune gravée,
// épreuve, sorcier démasqué. Le reste se voit : la lumière dans les mains, le sol qui blanchit (spell_fx.js).
//   spellLine(s, e, A, me) -> [classe, texte] ou null (sf_ui.breathLine)      mageBanner(s, e, who) -> { key, title, text, cls } ou null (progress_fx.js)
import { SPELLS, ORDERS, CIRCLE_FR } from './spells.js';

const VERB = { spark: ['lancez un trait de feu', 'lance un trait de feu'], ice: ['jetez le gel', 'jette le gel'], glow: ['levez une lueur blanche', 'lève une lueur blanche'], gust: ['déchaînez le vent', 'déchaîne le vent'], sleep: ['murmurez le sommeil', 'murmure le sommeil'], bolt: ['appelez la foudre', 'appelle la foudre'], dead: ['laissez parler les morts', 'laisse parler les morts'], leech: ['buvez la vie', 'boit la vie'] };
const RESIST = { sleep: ['luttez contre le sommeil', 'lutte contre le sommeil'], dead: ['tenez bon', 'tient bon'] };
export const HURT = Object.freeze({ bleed: ['perdez du sang', 'perd du sang'], fire: ['brûlez', 'brûle'], gas: ['suffoquez', 'suffoque'], blast: ['êtes soufflé par l\'explosion', 'est soufflé par l\'explosion'], fall: ['vous fracassez au sol', 'se fracasse au sol'],
  frost: ['êtes mordu par le gel', 'est mordu par le gel'], storm: ['êtes foudroyé', 'est foudroyé'], leech: ['vous videz de votre vie', 'se vide de sa vie'], spent: ['payez de votre vie', 'paie de sa vie'] }); // ce qui blesse sans arme : vous, lui

export function spellLine(s, e, A, me) {
  const mine = me(e.idx), T = (i) => (me(i) ? 'vous' : A(i)), c = SPELLS[e.sp]; if (!c || e.out) return null; const side = mine ? 'me' : e.d >= 0 && me(e.d) ? 'foe' : 'dim';
  if (e.t === 'sf_charge') return [mine ? 'me' : 'foe', mine ? `Vous retenez : ${c.fr}${e.n > 1 ? ', à vous brûler les mains' : ''}` : `${A(e.idx)} retient son sort, qui gonfle`];
  if (e.t === 'spell') return e.dud ? [mine ? 'foe' : 'dim', 'Le parchemin fume, et rien : un faux'] : [side, `${A(e.idx)} ${VERB[e.sp][mine ? 0 : 1]}${e.d >= 0 && e.d !== e.idx && !/^(glow|dead)$/.test(e.sp) ? ' sur ' + T(e.d) : ''}${e.ok ? '' : ` : ${me(e.d) ? 'vous esquivez' : 'esquivé'}`}`];
  if (e.t === 'sf_broke') return [mine ? 'foe' : me(e.a) ? 'me' : 'dim', e.n ? `${mine ? 'Votre sort' : 'Le sort de ' + A(e.idx)} éclate dans ${mine ? 'vos' : 'ses'} mains` : `${me(e.a) ? 'Vous brisez' : A(e.a) + ' brise'} ${mine ? 'votre sort' : 'le sort de ' + A(e.idx)}`];
  if (e.t === 'sf_fade') return [mine ? 'dim' : 'dim', `${mine ? 'Vous laissez' : A(e.idx) + ' laisse'} filer le sort`];
  if (e.t === 'sf_resist') { const R = RESIST[e.sp] || ['tenez bon', 'tient bon']; return [mine ? 'me' : 'dim', `${A(e.idx)} ${R[mine ? 0 : 1]}`]; } return null;
}

export function mageBanner(s, e, who) {
  if (e.t === 'mage_oath') return { key: 'mo', cls: 'feat', title: `Serment ${ORDERS[e.o].de}`, text: `Première rune : ${SPELLS[e.sp].fr}. Les autres ordres ferment leurs portes.` };
  if (e.t === 'rune_cut') return { key: 'rn' + e.sp, title: `Rune gravée : ${SPELLS[e.sp].fr}`, text: SPELLS[e.sp].does };
  if (e.t === 'mage_trial') return e.k === 'won' ? { key: 'mt', cls: 'feat', title: `Épreuve réussie · ${CIRCLE_FR[Math.min(3, e.g + 2)]}`, text: e.g ? 'Un sort brisé en plein geste : la suite des cercles s\'ouvre.' : 'Le sort retenu n\'a pas tremblé : la suite des cercles s\'ouvre.' } : { key: 'mt', title: e.k === 'lost' ? 'Épreuve : tout est à refaire' : `Épreuve : ${e.n} sur ${e.need}`, text: e.k === 'lost' ? 'On a brisé le sort qui se retenait.' : 'Un sort retenu, et lâché.' };
  if (e.t === 'mage_unmask' && who) return { key: 'mu' + e.idx, title: `${who} est un sorcier`, text: 'Personne ici ne le savait.' }; return null;
}
