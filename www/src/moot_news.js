// www/src/moot_news.js — Ce qu'on dit de la place (pur, 0 DOM/Three/aléa) : l'avis cloué au panneau avant une assemblée, un procès ou une
// exécution (boards.boardOf.moots) ; la nouvelle d'une sentence, qui voyage comme les autres (tid_say.factLine.verdict) ; et ce qu'en répond
// un habitant quand on lui demande ce qui se passe sur la place (law_talk : sujet l_moot), avec ce qu'il en pense selon son âme et ses liens.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { personOf } from './npc_names.js';
import { bondOf } from './npc_bonds.js';
import { soulOf, SOUL } from './soul.js';
import { lordOf } from './laws.js';
import { inPl, ago, factLine } from './tid_say.js';
import { tidOf, knownAt } from './tidings.js';
import { boardOf } from './boards.js';
import { lawChoices, lawChoose } from './law_talk.js';
import { mtOf, mootOn, personIs, bookMoot } from './moot.js';
import { mootAt } from './moot_spot.js';
import { placeName } from './repute.js';
import { CRIMES, CRIME_FR, PENS } from './trial_end.js';

const FL = MATH_CAPS.FLAGS, N = {}, fem = (s, i) => personOf(s, i).sex === 1;
export const clockFr = (m) => `${Math.floor(m / 60) % 24} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
const dayFr = (s, d) => (d <= s.day ? 'aujourd\'hui' : d === s.day + 1 ? 'demain' : `dans ${d - s.day} jours`);
const lordFr = (s, t) => { const l = lordOf(s, t); return l.k === 'king' ? 'le roi' : l.idx >= 0 && fem(s, l.idx) ? 'la mairesse' : 'le maire'; };

// Une affaire à venir, en une phrase. short : pour le bandeau.
export function mootLine(s, it) {
  const when = `${dayFr(s, it.d)} à ${clockFr(it.m)}`, i = personIs(s, it.a), nm = i >= 0 ? personOf(s, i) : null;
  if (it.k === 'say') return `Assemblée sur la place, ${when}. ${lordFr(s, it.t).replace(/^l/, 'L')} parlera.`;
  if (it.k === 'try') return nm ? `Procès de ${nm.full || nm.first}, pour ${CRIME_FR[CRIMES[it.c]]}, ${when}. Qui veut parler vienne.` : '';
  return it.k === 'rope' && nm ? `${nm.full || nm.first} sera ${fem(s, i) ? 'pendue' : 'pendu'} ${when}, pour ${CRIME_FR[CRIMES[it.c]]}.` : '';
}
// Ce que dit le bandeau quand la cloche appelle le monde ('' : rien à dire au héros).
export function mootCall(s, it) {
  const i = personIs(s, it.a), nm = i >= 0 ? personOf(s, i).full || personOf(s, i).first : ''; if (i >= 0 && i === s.playerIdx) return '';
  return it.k === 'say' ? `La cloche sonne : ${bookMoot.kind.say.all(s, it) ? 'tout le bourg est appelé, ' : ''}${lordFr(s, it.t)} parle sur la place à ${clockFr(it.m)}.` : it.k === 'try' ? `La cloche sonne : on juge ${nm} sur la place à ${clockFr(it.m)}.` : it.k === 'rope' ? `La cloche sonne, lentement. ${nm} sera ${fem(s, i) ? 'pendue' : 'pendu'} à ${clockFr(it.m)}.` : it.k === 'band' ? 'Le chef rassemble la bande autour du feu.' : '';
}
const PEN_SAY = { free: ['libre', 'libre'], fine: ['condamné à payer', 'condamnée à payer'], post: ['au pilori jusqu\'au soir', 'au pilori jusqu\'au soir'], jail: ['en geôle', 'en geôle'], exile: ['banni', 'bannie'], rope: ['condamné à la corde', 'condamnée à la corde'], kill: ['condamné par les siens', 'condamnée par les siens'], beat: ['battu devant tous', 'battue devant tous'], out: ['chassé de la bande', 'chassée de la bande'], pardon: ['pardonné', 'pardonnée'] };
mootCall.verdict = (s, i, pen) => (PEN_SAY[pen] && i >= 0 ? `${i === s.playerIdx ? 'Toi' : personOf(s, i).first} : ${PEN_SAY[pen][fem(s, i) ? 1 : 0]}.` : '');
const coming = (s, t) => (s.w && s.w.mt ? s.w.mt.L.filter((it) => it.t === t && it.k !== 'post' && bookMoot.due(it) > bookMoot.clock(s)).sort((a, b) => bookMoot.due(a) - bookMoot.due(b)) : []);
export const mootNotices = (s, t) => coming(s, t).slice(0, 2).reverse().map((it) => ({ id: `mt:${it.i}`, line: mootLine(s, it), d: s.day })).filter((x) => x.line);

// La sentence, racontée ailleurs ou plus tard : a = [qui, crime (-1 : on ne sait), peine].
export function verdictLine(s, t, place = -1) {
  const [i, c, p] = t.a, P = i >= 0 && i < s.npcCount ? personOf(s, i) : null; if (!P) return ''; const f = P.sex === 1 ? 'e' : '', w = t.at < 0 ? 'par la garde' : t.at === place ? 'sur la place' : inPl(t.at), why = CRIMES[c] ? ` pour ${CRIME_FR[CRIMES[c]]}` : '';
  const dead = !(getNpc(s, i, N).bitFlags & FL.ALIVE); if (PENS[p] === 'rope') return dead ? `${P.first} a été pendu${f} ${w}${why}.` : `${P.first} est condamné${f} à la corde ${w}${why}.`;
  return PENS[p] === 'free' ? `On a gracié ${P.first} ${w}, jugé${f}${why}.` : PENS[p] === 'exile' ? `${P.first} a été banni${f} ${t.at === place && t.at >= 0 ? 'd\'ici' : placeName.of(t.at)}${why}.` : `${P.first} a été jeté${f} en geôle ${w}${why}.`;
}

// --- en parler ---
const townOf = (s, i) => { const t = (s.ext[i] || {}).town; return t >= 0 && mootAt(t) ? t : -1; };
function choices(s, i) {
  const n = getNpc(s, i, N), t = townOf(s, i); if (t < 0 || n.faction !== 1 || n.bitFlags & (FL.HOSTILE | FL.BEAST) || !s.w || !s.w.mt) return [];
  return coming(s, t).length || mootOn(s, t) || lastVerdict(s, t) ? [{ k: 'l_moot', label: 'Que se passe-t-il sur la place ?' }] : [];
}
const lastVerdict = (s, t) => (s.w.nv ? tidOf(s).L.filter((q) => q.k === 'verdict' && q.at === t && s.day - q.d <= 6 && knownAt(s, q, t)).pop() || null : null);
function answer(s, i, k) {
  if (k !== 'l_moot') return null; const t = townOf(s, i); if (t < 0) return null; const on = mootOn(s, t), it = on || coming(s, t)[0], v = lastVerdict(s, t), h = hash2D(i, s.day, 0x6d1) >>> 0;
  if (it) { const a = personIs(s, it.a); return { text: `${on && bookMoot.due(on) <= bookMoot.clock(s) ? now(s, on) : mootLine(s, it)} ${mind(s, i, a, it, h)}`.trim() }; }
  return v ? { text: `${factLine(s, v, t).replace(/\.$/, '')}, ${ago(s, v.d)}. ${mind(s, i, v.a[0], { k: PENS[v.a[2]] === 'rope' ? 'rope' : 'try', c: v.a[1] }, h)}`.trim() } : { text: 'Rien de spécial. Les gens passent.' };
}
function now(s, it) { const a = personIs(s, it.a), nm = a >= 0 ? personOf(s, a).first : ''; return it.k === 'say' ? `${lordFr(s, it.t).replace(/^l/, 'L')} parle. Écoute.` : it.k === 'try' ? `On juge ${nm}.` : it.k === 'rope' ? `On pend ${nm}.` : `${nm} est au pilori, jusqu'au soir.`; }
// Ce qu'il en pense : d'abord ses liens, ensuite son âme.
function mind(s, i, a, it, h) {
  const b = a >= 0 && a !== i ? bondOf(s, i, a) : '', f = a >= 0 && fem(s, a), v = soulOf(s, i), pick = (A) => A[h % A.length]; if (a === i) return 'C\'est de moi qu\'on parle. J\'aimerais mieux pas.';
  if (b === 'kin') return it.k === 'rope' ? 'C\'est ma famille. Laisse-moi.' : 'C\'est quelqu\'un de chez moi. Si tu peux dire un mot pour lui…'.replace('lui', f ? 'elle' : 'lui');
  if (b === 'friend') return `Je ${f ? 'la' : 'le'} connais bien. Ce n'est pas quelqu'un de mauvais.`;
  if (it.k === 'say') return v <= SOUL.cruel ? 'Des mots. Toujours des mots.' : pick(['J\'irai écouter. On ne sait jamais.', 'Pourvu que ce ne soit pas encore un impôt.', 'La dernière fois, ça a duré une heure.']);
  if (it.k === 'rope') return v >= SOUL.good ? 'Je n\'irai pas voir ça.' : v <= SOUL.cruel ? 'J\'y serai. Au premier rang.' : pick(['C\'est la loi.', 'On n\'est pas fiers, ces jours-là.']);
  return v >= SOUL.good ? pick(['J\'espère qu\'on l\'écoutera, au moins.', 'Il y a sûrement une raison.']) : v <= SOUL.cruel ? 'Qu\'on en finisse, et vite.' : pick(['On verra ce qu\'il a à dire.', 'S\'il l\'a fait, qu\'il paie.']).replace(/\bil\b/g, f ? 'elle' : 'il').replace('S\'elle', 'Si elle');
}

export function installMootNews(s) {
  if (s.w) mtOf(s); boardOf.moots = mootNotices; factLine.verdict = verdictLine; lawChoices.more = choices; lawChoose.more = answer; return s;
}
