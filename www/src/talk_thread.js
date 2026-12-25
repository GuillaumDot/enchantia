// www/src/talk_thread.js — Le fil d'une conversation (pur, 0 DOM/Three/aléa). Dans une vraie causerie on ne récite pas sa vie d'un trait :
// « Qui es-tu ? » donne un nom et un métier, « Quelles nouvelles ? » donne le fait. Le reste vient si le héros s'y intéresse : chaque
// réponse ouvre une à trois questions qui la suivent (« Tu es d'ici ? », « Et avant ? », « Qui te l'a dit ? », « Et toi, tu en penses
// quoi ? »), en tête du dialogue, posées une seule fois. Tout est lu dans l'état : son histoire (npc_talk), son foyer, son art, ses rêves,
// ce qu'il sait (tidings). Sa réserve décide de chaque sujet (reserve_talk.rsvChoose) : il peut taire, éluder ou mentir.
// État transitoire : s._th = { i, eid, open: [suites], fact (nouvelle dont on parle), q (la question qu'il vient de poser : talk_reply.js) } ;
// s._thd = Map être -> { day, eid, said: Set, nice } ce qui s'est dit aujourd'hui.
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion, opinionOf } from './npc_bonds.js';
import { knowOf, learn, KNOW } from './kin_know.js';
import { storyOf, deP, aP } from './npc_story.js';
import { kinNow, talkWho, talkWhy, talkPast } from './npc_talk.js';
import { talkNews } from './npc_news.js';
import { patienceLeft } from './npc_patience.js';
import { tidById, knownAt, newsAt, placeNear } from './tidings.js';
import { factLine } from './tid_say.js';
import { takeOn, knewLine, toldTo } from './tid_known.js';
import { townOf } from './economy.js';

const N = {}, g = (f, m, w) => (f ? w : m), hOf = (s, i, k) => hash2D(i, k, s.seed | 0) >>> 0;
const roleOf = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]), eidOf = (s, i) => getNpc(s, i, N).entityId;
const placeOf = (s, i) => { const n = getNpc(s, i, N); return placeNear(n.gridX, n.gridY); };

// La conversation en cours avec i ; ce qui s'est dit aujourd'hui avec lui.
export function threadOf(s, i) { const t = s._th; return t && t.i === i && t.eid === eidOf(s, i) ? t : threadOpen(s, i); }
export function threadOpen(s, i) { return (s._th = { i, eid: eidOf(s, i), open: [], fact: null, q: '' }); } // on l'aborde : une nouvelle conversation commence
function today(s, i) {
  const M = s._thd || (s._thd = new Map()), d = M.get(i), eid = eidOf(s, i); if (d && d.day === s.day && d.eid === eid) return d;
  const x = { day: s.day, eid, said: new Set(), nice: 0 }; M.set(i, x); return x;
}
threadOf.nice = (s, i, d = 1) => { const T = today(s, i); if (d > 0) { if (T.nice) return; T.nice = 1; } addOpinion(s, i, d); }; // s'intéresser à quelqu'un lui plaît, une fois par jour
threadOf.said = (s, i, k) => today(s, i).said.has(k);
threadOf.say = (s, i, k) => today(s, i).said.add(k);

// Ce qui l'arrête, par sorte de rêve (npc_story AMB) : l'argent, la peur, le temps, la route.
const STOP = { coin: 'own post field ox salt debt land roof retire gold granary', fear: 'apex bear avenge bailiff', time: 'star mark sergeant lodge altar fever steles circle guet magic', road: 'map road pray child inn' };
function stopLine(s, i, a) {
  const n = getNpc(s, i, N), st = storyOf(s, i), f = personOf(s, i).sex, k = Object.keys(STOP).find((x) => STOP[x].split(' ').includes(a.k));
  if (st.role === 'child') return a.k === 'trade' ? 'Il faut d\'abord que je grandisse !' : a.k === 'sea' ? 'C\'est loin, et on ne me laisse pas partir.' : `On dit que je suis trop ${g(f, 'petit', 'petite')}.`;
  if (a.k === 'fever') return 'Il faudrait un remède, et personne ne l\'a encore trouvé.'; if (a.k === 'sergeant') return 'Il faut qu\'une place se libère, et on est plusieurs à la guetter.';
  if (k === 'coin') return `L'argent, qu'est-ce que tu crois ? ${n.copper < 25 ? 'Je n\'ai presque rien de côté.' : 'Mais j\'en mets de côté, pièce après pièce.'}`;
  if (k === 'fear') return `La peur, si tu veux tout savoir. ${g(f, 'Seul', 'Seule')}, on n'en revient pas.`;
  if (k === 'road') return st.age >= 50 ? 'Mes jambes. Et la route n\'est plus de mon âge.' : 'La route. On ne la prend pas sans raison, par les temps qui courent.';
  return st.age >= 50 ? 'Le temps. Il ne m\'en reste plus tant que ça.' : 'Le temps. L\'ouvrage me prend toutes mes journées.';
}
// Son pays d'avant lui manque-t-il ? S'il en a eu des nouvelles, c'est à elles qu'il pense.
function missLine(s, i) {
  const st = storyOf(s, i), p = placeOf(s, i), nw = p >= 0 && s.w && s.w.nv ? newsAt(s, p, 1).find((o) => o.t.at === st.born && /^(crisis|death|missing|rob|body|ghost|fray)$/.test(o.t.k) && s.day - o.t.d <= 8) : null;
  if (nw) return `Si, surtout en ce moment. ${factLine(s, nw.t, p)}`;
  if (/^(outlaw|ruined)$/.test(st.why)) return 'Non. Je n\'y ai laissé que des ennuis.';
  return st.came >= 15 ? 'Plus maintenant. C\'est ici, chez moi.' : st.came >= 5 ? 'Si, de temps en temps, surtout les soirs de fête.' : 'Si. Tous les jours.';
}
function liveLine(s, i) { // « Et ça suffit pour vivre ? » : sa bourse, son ventre, le grenier du bourg
  const n = getNpc(s, i, N), e = s.ext[i] || {}, T = e.town !== undefined && e.town < 100 ? townOf(s, e.town) : null;
  if (T && T.want >= 2) return 'Non. Au bourg, plus personne ne mange à sa faim.';
  if (n.hunger > 150) return 'Non. J\'ai le ventre vide, et la journée n\'est pas finie.';
  return n.copper < 6 ? 'Non. On saute des repas.' : n.copper < 30 ? 'Tout juste. Au premier malheur, il ne reste rien.' : n.copper < 120 ? 'On mange tous les jours. C\'est déjà ça.' : 'Je ne me plains pas. Mais ne le crie pas sur les toits.';
}
const factOf = (s, i) => { const f = threadOf(s, i).fact; return f == null ? null : tidById(s, f); };
function srcLine(s, i, t) { // « Qui te l'a dit ? » : par quel chemin la nouvelle est venue jusqu'à lui
  const p = placeOf(s, i), K = p >= 0 ? knownAt(s, t, p) : null; if (!K) return 'Quelqu\'un, en chemin.';
  return knewLine.whence(s, t, { k: K.how === 'seen' && t.at === p ? 'seen' : 'known', ...K }, hOf(s, i, t.i));
}
// Les suites : clé -> [sujet de sa réserve, questions du héros, réponse]. {e} : accord avec l'habitant.
const PAST = (tag) => (s, i) => (talkPast.parts(s, i).find((p) => p[2] === tag) || [])[1];
const DET = (k) => (s, i) => talkWho.detail(s, i)[k];
function oldLine(s, i) { // « Et avant ça ? » : ce qu'il n'a pas vu lui-même, et pourquoi
  const p = talkPast.parts(s, i).find((x) => x[2] === 'told'), st = storyOf(s, i), ago = p && p[3]; if (!ago) return '';
  const no = st.age < ago ? `Je n'étais pas ${g(personOf(s, i).sex, 'né', 'née')}` : st.age - ago < 6 ? 'J\'étais trop jeune pour m\'en souvenir' : 'Je n\'étais pas encore sur l\'île';
  return p[1].replace(/^Et avant moi, (.*), à ce qu'on dit\.$/, `Il y a eu $1. ${no}, mais les anciens en parlent encore.`);
}
const FO = {
  home: ['home', ['Tu es d\'ici ?', 'Tu es né{e} ici ?'], DET('home')], before: ['before', ['Et avant, tu faisais quoi ?', 'Tu faisais quoi, avant ?'], DET('before')],
  miss: ['', ['Ton pays ne te manque pas ?'], (s, i) => (storyOf(s, i).came ? missLine(s, i) : '')],
  mentor: ['trade', ['Qui t\'a appris le métier ?'], DET('mentor')], kin: ['kin', ['Tu as de la famille ?', 'Et ta famille ?'], DET('kin')],
  art: ['trade', ['Et qu\'est-ce que tu sais faire de mieux ?', 'Tu as un talent, toi ?'], (s, i, look) => ((followParts.art ? followParts.art(s, i, look) : '') + talkWho.works(s, i)).trim()],
  loss: ['past', ['La vie n\'a pas toujours été tendre, hein ?'], DET('past')],
  dream: ['dream', ['Et toi, tu rêves de quoi ?', 'Et plus tard, tu aimerais quoi ?'], (s, i) => { const st = storyOf(s, i); return st && st.amb ? `${st.role === 'child' ? 'Moi, je voudrais' : 'Un jour, j\'aimerais'} ${st.amb.text}.` : ''; }],
  stop: ['', ['Qu\'est-ce qui t\'en empêche ?'], (s, i) => stopLine(s, i, storyOf(s, i).amb)],
  there: ['past', ['Tu y étais ?'], PAST('mark')], old: ['', ['Et avant ça ?', 'Et du temps des anciens ?'], oldLine], ruin: ['', ['Et ces ruines, dans le coin ?'], PAST('ruin')],
  src: ['', ['Qui te l\'a dit ?', 'Tu le tiens de qui ?'], (s, i) => { const t = factOf(s, i); return t ? srcLine(s, i, t) : ''; }],
  think: ['', ['Et toi, tu en penses quoi ?'], (s, i) => { const t = factOf(s, i); return t ? takeOn(s, i, t) : ''; }],
  live: ['gain', ['Et ça suffit pour vivre ?'], liveLine] };
const NEXT = { who: 'home kin mentor art', home: 'before miss', kin: 'loss', why: 'dream', dream: 'stop', past: 'there old ruin', news: 'src think', r_life: 'live' };
const CHILD = { who: 'kin dream' }, ALIKE = new Set(['src', 'think']); // d'une nouvelle à l'autre, on peut reposer ces deux-là
const NO = { dream: 'Mes rêves, je les garde pour moi.', art: 'Rien d\'extraordinaire.', mentor: 'J\'ai appris, voilà tout.' };

const parts = (s, i, x, look = false) => { const F = FO[x], t = F && storyOf(s, i) ? F[2](s, i, look) : ''; return t ? [[F[0], t]] : []; };
const mark = (x, t) => (ALIKE.has(x) ? x + ':' + (t.fact ?? '') : x); // « déjà dit » vaut pour une nouvelle, pas pour toutes

// Ce qu'il répond à la question k du héros, en parties [[sujet, texte]] : l'essentiel de « who », « why », « past », ou la suite « fo:… ».
export function followParts(s, i, k) {
  if (k === 'who') return talkWho.brief(s, i, knowOf(s, i) > 0); if (k === 'why') return talkWhy.brief(s, i); if (k === 'past') return talkPast.brief(s, i);
  return k.startsWith('fo:') ? parts(s, i, k.slice(3)) : [];
}
followParts.art = null; // son art et son don, dits à qui le demande (interact_npc.js le pose)
followParts.no = (k) => NO[k.slice(3)] || 'Je préfère ne pas en parler.';

// La question k vient d'avoir sa réponse (ok : il l'a dite, ni tue ni éludée) : les questions qui la suivent s'ouvrent.
export function followOn(s, i, k, ok = true) {
  const t = threadOf(s, i), T = today(s, i), x = k.startsWith('fo:') ? k.slice(3) : k; t.open = t.open.filter((y) => y !== x); if (FO[x]) T.said.add(mark(x, t)); t.last = x;
  if (x === 'loss' || x === 'there') T.said.add('loss').add('there'); // c'est le même souvenir
  if (!ok) { if (FO[x] && FO[x][0]) for (const y in FO) if (FO[y][0] === FO[x][0]) T.said.add(y); return; } // il a refusé d'en parler : on n'y revient pas par un autre bout
  const L = ((roleOf(s, i) === 'child' && CHILD[x]) || NEXT[x] || '').split(' ').filter((y) => y && !T.said.has(mark(y, t))); t.open = [...L, ...t.open.filter((y) => !L.includes(y))];
  if (x === 'who' && knowOf(s, i) > 0) { T.said.add('home'); if (!T.said.has('before')) t.open.push('before'); t.open = t.open.filter((y) => y !== 'home'); } // il vient de dire d'où il est
  if (/^(home|kin|before|mentor|loss|dream)$/.test(x)) threadOf.nice(s, i);
  if (T.said.has('home') && T.said.has('kin')) learn(s, i, KNOW.life); // d'où il vient, qui sont les siens : on le connaît un peu
}
// Les questions qui suivent, trois au plus, la plus fraîche d'abord ; aucune s'il ne veut plus causer.
export function followChoices(s, i) {
  const t = s._th; if (!t || t.i !== i || t.q || !t.open.length || // il vient de poser une question (talk_reply.js) : on lui répond d'abord
    t.eid !== eidOf(s, i) || patienceLeft(s, i) === 0) return [];
  const f = personOf(s, i).sex, kid = roleOf(s, i) === 'child', T = today(s, i), out = [];
  for (const x of t.open) {
    if (out.length >= 3) break; if (T.said.has(mark(x, t)) || (x === 'there' && t.last !== 'past') || !parts(s, i, x, true).length) continue;
    const L = FO[x][1], q = x === 'before' && /^(orphan|bastard|herbalist|fisher)$/.test(storyOf(s, i).before) ? 'Et ton enfance ?' : kid && x === 'kin' ? 'C\'est qui, tes parents ?' : kid && x === 'dream' ? 'Tu veux faire quoi, plus tard ?' : x === 'loss' && kinNow(s, i) && !/cimetière|enterré|n'ai plus/.test(kinNow(s, i)) ? 'Et des jours plus durs, tu en as connu ?' : x === 'stop' && t.last !== 'dream' ? 'Et ton rêve à toi, qu\'est-ce qui l\'empêche ?' : L[hOf(s, i, 71 + x.length) % L.length];
    out.push({ k: 'fo:' + x, label: q.replace('{e}', g(f, '', 'e')), fam: 'now' });
  }
  return out;
}
// Il vient de dire ces nouvelles : la dernière est celle dont on parle.
export function noteNews(s, i, told) {
  for (const x of told) { const u = /^n:\d+$/.test(x.id || '') ? tidById(s, +x.id.slice(2)) : null; if (u && !/^(deed|feat)$/.test(u.k)) for (const j of [i, ...(noteNews.near ? noteNews.near(s, i) : [])]) toldTo.mark(s, j, u.i); } // il vient de la dire : on ne la lui apprend plus (ses hauts faits, si : « C'était donc toi ! »)
  const f = told.filter((x) => /^n:\d+$/.test(x.id || '')).slice(-1)[0], t = threadOf(s, i); t.fact = f ? +f.id.slice(2) : null; if (f) followOn(s, i, 'news');
}
noteNews.near = null; // les compagnons qui écoutent (mate_voice.js le pose)
// « Et toi, tu viens d'où ? » : qui aime causer, ou t'aime bien, retourne la question (une fois par jour). La réponse est à talk_reply.js.
export function askBack(s, i, k) {
  const tm = traitsOf(s, i).temper.k, T = today(s, i); if (T.said.has('ask') || !(/^(curious|jovial|gentle|dreamy)$/.test(tm) || opinionOf(s, i) >= 20)) return '';
  const q = k === 'fo:home' ? ['from', 'Et toi, tu viens d\'où ?'] : k === 'fo:dream' ? ['wish', 'Et toi, tu cours après quoi ?'] : null; if (!q) return '';
  T.said.add('ask'); threadOf(s, i).q = q[0]; return ' ' + q[1];
}
export const whoLabel = (s, i) => (knowOf(s, i) > 0 ? 'Parle-moi de toi.' : 'Qui es-tu ?'); // on ne redemande pas son nom à qui l'a dit

// Chez soi, on ne nomme pas son bourg à chaque phrase : « à Brumeval » dit à Brumeval devient « ici ».
const hereSay = (l, id) => (id >= 0 && id < 100 ? l.replaceAll('aux abords ' + deP(id), 'aux abords du bourg').replaceAll(' ' + deP(id), ' d\'ici').replaceAll(' ' + aP(id), ' ici') : l);
// Le fait d'abord ; d'où il le tient se demande (src).
talkNews.say = (s, i, f) => { const p = placeOf(s, i), m = /^n:(\d+)$/.exec(f.id || ''), t = m && s.playerIdx >= 0 ? tidById(s, +m[1]) : null; return (t && factLine(s, t, p)) || hereSay(f.line, p); };
// Ce qui menace son bourg, en une phrase ('' si rien) : dit en passant (talk_reply.js).
export function dangerSay(s, i) { return hereSay((talkNews.plight(s, (s.ext[i] || {}).town, roleOf(s, i)) || '').split(/(?<=[.!?])\s/).find((x) => !/se tient tranquille|^Ce sont /.test(x)) || '', placeOf(s, i)); }
// Ce qu'il a déjà dit aujourd'hui en réponse à une autre question, il ne le récite pas une seconde fois.
export function echo(s, i, k, text) {
  const T = today(s, i), M = T.heard || (T.heard = new Map()), L = text.split(/(?<=[.!?…])\s+/), keep = L.filter((x) => x.length < 24 || !M.has(x) || M.get(x) === k);
  for (const x of L) if (!M.has(x)) M.set(x, k);
  return keep.length === L.length ? text : keep.length ? keep.join(' ') : `Je te l'ai dit : ${/^(Je|J'|On|Il|Elle|Le|La|Les|Un|Une|Mon|Ma|Mes|Nous|Au|Ce|C'|Ça|D'|Du|Des|En|À)(?=[ '])/.test(text) || /^(J|C|D|L)'/.test(text) ? text[0].toLowerCase() + text.slice(1) : text}`;
}
