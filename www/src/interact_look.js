// www/src/interact_look.js — Le premier regard dans le dialogue (pur, headless). « Comment me trouves-tu ? » (franc, poli ou flatteur selon
// qui répond : impress_say.lookAnswer) ; la recrue qui te méprise ou te craint refuse de te suivre, sauf si elle t'apprécie déjà ; le prix
// que le marchand te fait selon ce qu'il voit de toi (lookPrice : le va-nu-pieds crasseux paie plus, le client respecté moins, le rusé
// gonfle le prix de qui a l'air riche, on ne marchande pas avec qui fait peur). La remarque d'accueil de l'inconnu : disposition.js.
// Branché dans interact_npc (choix, réplique, prix d'achat).
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { presenceOf } from './presence.js';
import { impressOf, tasteOf, IMP } from './impress.js';
import { lookAnswer } from './impress_say.js';

const N = {};
export const LOOK = Object.freeze({ min: 0.88, max: 1.2, rich: 0.08, fear: 0.05 });

// Le sujet du regard, à la racine du dialogue (enfants compris : ils disent tout haut ce qu'ils voient).
export const lookChoices = (s, i, mode) => (mode === 'root' && (getNpc(s, i, N).ageLife & 7) >= 2 ? [{ k: 'look', label: 'Comment me trouves-tu ?' }] : []);
const NO = { scorn: ['Te suivre ? Trouve-toi d\'abord une mise convenable.', 'Je ne m\'affiche pas avec n\'importe qui.', 'Avec toi ? On rirait de moi jusqu\'au bourg voisin.'],
  fear: ['Je… non. Je préfère rester ici.', 'Te suivre, toi ? Non, merci. J\'ai les miens.', 'Pas avec toi. Tu me fais froid dans le dos.'] };
export function lookChoose(s, i, k) {
  if (k === 'look') return { text: lookAnswer(s, i).text };
  if (k !== 'hire') return null;
  const I = impressOf(s, i, s.playerIdx), e = s.ext[i] || {}; if (!I || (e.op | 0) >= 30 || (I.k !== 'scorn' && I.k !== 'fear') || I[I.k] < IMP.strong) return null; // qui t'apprécie te suit
  if (I.k === 'scorn' && !tasteOf(s, i).proud) return null; // la solde fait taire le mépris, sauf chez le fier
  const L = NO[I.k]; return { text: L[(hash2D(i, s.day | 0, 0x41e) >>> 0) % L.length] };
}

// Facteur du prix d'achat chez le marchand i (LOOK.min..LOOK.max).
export function lookPrice(s, i) {
  const I = impressOf(s, i, s.playerIdx); if (!I) return 1;
  const T = traitsOf(s, i).temper.k, P = presenceOf(s, s.playerIdx);
  let f = 1 + I.scorn / 400 - I.resp / 700 - (I.like >= 30 ? 0.03 : 0);
  if (P && P.w >= 0.7 && (T === 'sly' || T === 'greedy' || T === 'thrifty')) f += LOOK.rich; // il a l'air riche : on gonfle le prix
  if (I.fear >= IMP.strong) f -= LOOK.fear; // on ne marchande pas avec qui fait peur
  return Math.max(LOOK.min, Math.min(LOOK.max, Math.round(f * 1000) / 1000));
}
