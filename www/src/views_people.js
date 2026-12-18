// www/src/views_people.js — Ce que chacun dit des autres et du héros (pur, 0 DOM/Three/aléa). « Que penses-tu de Mathis ? » : ce qui
// pèse dans son avis (views.personView : le sang, ce qu'il l'a vu faire ou ce qu'on lui a raconté, la rivalité, le même métier, l'envie,
// l'amitié) dit à sa façon. « Que penses-tu de moi ? » : ce qu'il t'a vu faire (ou ce qu'on t'a fait subir, s'il en est la victime), la
// rumeur du bourg, sinon la première impression. Les mêmes phrases servent aux ragots entre passants (views_talk.js).
import { personOf } from './npc_names.js';
import { hash2D } from './state.js';
import { MK } from './memo.js';
import { personView, heroView } from './views.js';
import { jobDoes } from './talk_sense.js';
import { storyOf } from './npc_story.js';

// Genre de souvenir -> [infinitif (« je t'ai vu… »), participe (« il a… »), ce qu'on m'a fait (« il m'a… »)] ; {e} : accord de la victime.
const VERB = { kill: ['tuer quelqu\'un', 'tué quelqu\'un', 'pris un des miens'], slay: ['abattre une bête', 'abattu une bête', 'débarrassé{e} d\'une bête'],
  save: ['sauver une vie', 'sauvé une vie', 'sauvé la vie'], help: ['rendre service', 'rendu service', 'rendu service'], gift: ['faire un don', 'fait un don', 'fait un cadeau'],
  teach: ['enseigner son métier', 'appris son métier à quelqu\'un', 'appris le métier'], rob: ['détrousser quelqu\'un', 'détroussé quelqu\'un', 'détroussé{e}'],
  theft: ['voler', 'volé', 'volé{e}'], beat: ['frapper quelqu\'un', 'battu quelqu\'un', 'frappé{e}'], spare: ['épargner un homme à terre', 'épargné un homme à terre', 'épargné{e}'],
  broke: ['trahir sa parole', 'trahi sa parole', 'trahi{e}'], kept: ['tenir parole', 'tenu parole', 'tenu parole'], lie: ['mentir', 'menti', 'menti'],
  left: ['partir', 'abandonné les siens', 'abandonné{e}'], quit: ['quitter son poste', 'quitté son poste', 'laissé{e} tomber'], burn: ['mettre le feu', 'mis le feu', 'brûlé mon toit'],
  fall: ['faire tomber quelqu\'un', 'fait tomber quelqu\'un', 'fait tomber'], avenge: ['venger les siens', 'vengé les siens', 'vengé{e}'], wed: ['se marier', 'pris époux', 'épousé{e}'] };
const HERO = [['Toi ? Je ne veux plus te voir.', 'Je te méprise.'], ['Je me méfie de toi.', 'Je ne t\'aime pas beaucoup.'], ['Je ne sais pas encore quoi penser de toi.', 'On verra ce que tu vaux.'],
  ['Tu me plais bien.', 'Tu es quelqu\'un de bien, je crois.'], ['Tu es comme de la famille.', 'Je te dois beaucoup.']];
const KIN = { // ce qu'on dit des siens : [quand on s'aime, quand ça va mal] ; {Il} {il} {lui} {e} : accordés à la personne
  spouse: [['Je donnerais ma vie pour {lui}.', 'Sans {lui}, je ne tiendrais pas.', '{Il} a ses défauts, mais je ne {l}\'échangerais pour rien au monde.', 'Le plus beau jour de ma vie, c\'est le jour de nos noces.'],
    ['On ne se parle plus guère.', 'On se supporte, voilà tout.', 'Si c\'était à refaire…']],
  child: [['C\'est ma fierté.', '{Il} grandit trop vite.', '{Il} me fait tourner en bourrique, mais c\'est mon sang.', 'Je veux qu\'{il} ait une vie meilleure que la mienne.'],
    ['{Il} ne m\'écoute plus.', '{Il} me fait honte, parfois.']],
  parent: [['Je {lui} dois tout.', '{Il} m\'a tout appris.', 'Je ne serais rien sans {lui}.', '{Il} se fait {vieux}, et ça me serre le cœur.'],
    ['On ne s\'est jamais compris, {lui} et moi.', '{Il} a toujours été dur{e} avec moi.']] };
const kinRel = (s, i, j) => { const e = s.ext[i] || {}; return e.spouse === j || (s.ext[j] || {}).spouse === i ? 'spouse' : (e.children || []).includes(j) ? 'child' : (e.parents || []).includes(j) ? 'parent' : ''; };
const band = (v) => (v <= -6 ? 0 : v <= -3 ? 1 : v < 3 ? 2 : v < 6 ? 3 : 4);
const g = (f, m, w) => (f ? w : m);
const verbOf = (k, n, f) => { const V = VERB[k]; return V ? V[n].replace('{e}', f ? 'e' : '') : ''; };

// Le lien de sang de j pour i, en mots (« ma femme », « mon fils », « mon père »), sinon ''.
export function kinWord(s, i, j) {
  const e = s.ext[i] || {}, f = personOf(s, j).sex;
  if (e.spouse === j || (s.ext[j] || {}).spouse === i) return g(f, 'mon mari', 'ma femme');
  if ((e.children || []).includes(j)) return g(f, 'mon fils', 'ma fille');
  if ((e.parents || []).includes(j)) return g(f, 'mon père', 'ma mère');
  return g(f, 'un parent', 'une parente');
}

// Ce que i dit de j (un habitant), selon son avis et sa raison. pv : views.personView déjà lu (facultatif).
export function personLine(s, i, j, pv = personView(s, i, j), h = 0) {
  const P = personOf(s, j), N = P.first, f = P.sex, me = personOf(s, i).sex, Il = g(f, 'Il', 'Elle'), il = g(f, 'il', 'elle'), lui = g(f, 'lui', 'elle'), v = pv.v;
  if (pv.why === 'kin') { // le sang : ce qu'il fait (son vrai métier), puis ce qu'on en pense, à sa façon
    const K = KIN[kinRel(s, i, j)], st = storyOf(s, j), d = st && st.age >= 14 ? jobDoes(s, j) : '', L = K ? K[v >= -10 ? 0 : 1] : null;
    const say = L ? L[(h >>> 0) % L.length].replace(/\{Il\}/g, Il).replace(/\{il\}/g, il).replace(/\{lui\}/g, lui).replace(/\{l\}/g, g(f, 'le', 'la')).replace('{vieux}', g(f, 'vieux', 'vieille')).replace(/\{e\}/g, f ? 'e' : '') : (v >= 0 ? 'C\'est mon sang.' : 'On ne se voit plus.');
    return `${N} ? C'est ${kinWord(s, i, j)}${d ? `, ${il} ${d}` : ''}. ${say}`;
  }
  if (pv.why.startsWith('saw:')) {
    const k = pv.why.slice(4), m = pv.m, mine = m && m[3] === i, good = MK[m ? m[1] : 0] && MK[m[1]][mine ? 3 : 5] > 0;
    if (mine && VERB[k]) return `${N} ? ${Il} m'a ${verbOf(k, 2, me)}. ${good ? 'Je lui dois beaucoup.' : 'Je ne l\'oublierai pas.'}`;
    if (VERB[k]) return good ? `${N} ? ${Il} a ${verbOf(k, 1, f)}. C'est quelqu'un de bien.` : `${N} ? Je sais ce qu'${il} a fait : ${il} a ${verbOf(k, 1, f)}. Méfie-toi.`;
  }
  if (pv.why === 'rival') return `${N} ? On ne s'est jamais entendus, ${lui} et moi.`;
  if (pv.why === 'trade') return `${N} me prend mes pratiques. Je n'en pense pas de bien.`;
  if (pv.why === 'envy') return `${N} se croit au-dessus de nous depuis qu'${il} a les poches pleines.`;
  if (pv.why === 'friend') return (h >>> 0) & 1 ? `${N} ? C'est ${g(f, 'un ami', 'une amie')}. ${g(f, 'Un vrai', 'Une vraie')}.` : `${N}, je ${g(f, 'le', 'la')} connais depuis toujours. On peut compter sur ${lui}.`;
  if (pv.why === 'stranger') return `${N} ? Je ne ${g(f, 'le', 'la')} connais pas.`;
  return v >= 25 ? `${N} ? ${g(f, 'Brave homme', 'Brave femme')}.` : v <= -25 ? `${N} ? Je n'aime pas sa façon d'être.` : `${N} ? On se salue, sans plus.`;
}

// Ce que i dit du héros (« Que penses-tu de moi ? »).
export function heroLine(s, i, h = hash2D(i, s.day, 0x4e7)) {
  const x = heroView(s, i), me = personOf(s, i).sex, L = HERO[band(x.v)], st = L[(h >>> 0) % L.length];
  if (x.why === 'unknown') return 'Toi ? Je ne te connais pas encore.';
  if (x.why.startsWith('saw:') && x.m) {
    const k = x.why.slice(4), mine = x.m[3] === i, good = MK[x.m[1]][mine ? 3 : 5] > 0; if (!VERB[k]) return st;
    return mine ? `Tu m'as ${verbOf(k, 2, me)}. ${good ? 'Ça, je ne l\'oublie pas.' : 'Je ne te le pardonne pas.'} ${st}` : `${st} Je t'ai vu ${verbOf(k, 0, me)}. ${good ? 'Ça compte, pour moi.' : 'Je n\'oublie pas.'}`;
  }
  if (x.why === 'rumor') return `${st} ${x.v >= 0 ? 'On dit du bien de toi au bourg.' : 'On dit des choses sur toi au bourg. Pas des belles.'}`;
  return st;
}
personLine.band = band;
