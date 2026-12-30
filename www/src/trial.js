// www/src/trial.js — Le jugement public (pur, 0 DOM/Three/aléa). Qui risque la geôle ou la corde (law_npc.npcSentence, theft_law.npcCaught, un brigand
// pris vivant, un traître, un meneur) attend en cellule, puis passe devant le seigneur du bourg, sur la place, le lendemain à onze heures : on dit ce
// qu'il a fait, il répond, un proche plaide, on demande qui veut parler (trial_voice.js : le héros), et le seigneur tranche. Ce qui pèse (weigh) est écrit dans le monde :
// la loi, l'âme et l'humeur du juge, la faim, l'âge, la récidive, les remords, un parent dans la foule, la colère du bourg, ce que le héros a dit.
// Sans seigneur, sans place ou sans cellule, la loi s'applique comme avant, sans cérémonie.
// État : l'affaire { a accusé, b victime, c crime, l peine prévue par la loi, h ce qu'a pesé le héros } ; ext.jl / ext.go (cellule).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { lordOf } from './laws.js';
import { npcSentence } from './law_npc.js';
import { npcCaught, cellNear } from './theft_law.js';
import { soulOf, SOUL, remorseOf } from './soul.js';
import { traitsOf } from './hero_traits.js';
import { bondOf } from './npc_bonds.js';
import { personOf } from './npc_names.js';
import { reputeOf } from './repute.js';
import { bookMoot, mootSpot, mtOf, personIs, personOfIdx, MOOT } from './moot.js';
import { installMootGo } from './moot_go.js';
import { mootAt } from './moot_spot.js';
import { passSentence, release, CRIMES, CRIME_FR } from './trial_end.js';
import { seatOf } from './law_rope.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const TRIAL = Object.freeze({ wait: 2, hold: 30, rope: 84, exile: 66, jail: 46, post: 34, fine: 20, base: [0, 20, 48, 72, 98] }); // procès en attente par bourg ; jours de cellule en attendant ; ce qu'il faut de sévérité pour chaque peine ; poids de la loi
const HARD = { hot: 9, grim: 10, proud: 7, bold: 3, wary: 2, greedy: 2, gentle: -12, jovial: -9, dreamy: -9, pious: -5 };
const MINOR = { curfew: 1, blade: 1, magic: 1 };
const DEADLY = { blood: 1, raid: 1, treason: 1, example: 1, faith: 1, arson: 1 }; // ce pour quoi l'on pend ; pour le reste, seulement si la loi du bourg le dit

// Met i en jugement au bourg tn pour le crime key (peine prévue lvl). Rend l'affaire, ou null : à la loi de faire comme avant.
export function accuse(s, i, key, tn, lvl, o = {}) {
  tn = seatOf(s, tn, true); // jugé là où il a fauté, sinon au bourg voisin qui a une place et un seigneur
  if (!s.w || !s.ext[i] || i === s.playerIdx || (MINOR[key] && lvl < 3) || !mootAt(tn)) return null; // un couvre-feu bravé ne rassemble pas un bourg
  const lord = lordOf(s, tn); if (lord.idx < 0 || lord.idx === i || lord.idx === s.playerIdx) return null;
  const L = mtOf(s).L, eid = getNpc(s, i, N).entityId; if (L.some((it) => it.a && it.a[0] === i && it.a[1] === eid)) return null; if (L.filter((it) => it.t === tn && it.k === 'try').length >= TRIAL.wait && lvl < 4) return null;
  if (!npcSentence.jail(s, i, tn, TRIAL.hold)) return null;
  const it = bookMoot(s, { t: tn, k: 'try', d: s.day + 1, m: MOOT.try, a: personOfIdx(s, i), c: CRIMES.indexOf(key), l: lvl, ...(o.victim >= 0 ? { b: personOfIdx(s, o.victim) } : {}) });
  if (!it) return null; bookMoot.tell(s, it, 'accuse', { idx: i, law: key }); return it;
}

// Ce que pèse l'affaire : { v sévérité, why [[raison, poids]…] }, du plus lourd au plus léger.
export function weigh(s, it) {
  const i = personIs(s, it.a), J = lordOf(s, it.t).idx, key = CRIMES[it.c], why = [], add = (k, v) => { if (v) why.push([k, v]); }; let v = TRIAL.base[it.l] + (key === 'blood' ? 16 : 0); if (i < 0) return { v, why };
  const n = getNpc(s, i, N), age = n.ageLife & 7, copper = n.copper | 0, hunger = n.hunger | 0, e = s.ext[i] || {};
  if (J >= 0) { const g = soulOf(s, J), t = HARD[traitsOf(s, J).temper.k] | 0; add(t > 0 ? 'hard' : 'soft', t); add('cruel', g <= SOUL.cruel ? 14 : 0); if (bondOf(s, i, J) === 'kin') add('blood_tie', g >= SOUL.just ? -4 : -30); if (g >= SOUL.just && (copper < 5 || hunger > 150)) add('fair', -8); }
  if (/^(theft|stock|raid)$/.test(key)) add('poor', copper < 5 || hunger > 150 ? -14 : copper > 60 ? 8 : 0);
  add('young', age === 3 ? -14 : age < 3 ? -40 : 0); add('again', (e.fl | 0) >= 3 || e.cv ? 14 : 0); add('sorry', remorseOf(s, i) > 0 || soulOf(s, i) >= SOUL.good ? -9 : 0); add('wicked', soulOf(s, i) <= SOUL.cruel ? 8 : 0);
  let kin = 0, foe = 0; const b = personIs(s, it.b); for (let j = 0; j < s.npcCount && kin + foe < 8; j++) { const x = s.ext[j]; if (j === i || !x || x.town !== it.t || !(getNpc(s, j, N).bitFlags & FL.ALIVE)) continue; const q = bondOf(s, i, j); if (q === 'kin') kin++; if (it.b && bondOf(s, it.b[0], j) === 'kin') foe++; }
  add('kin', kin ? -Math.min(12, 6 + kin * 2) : 0); add('foe', foe || (b >= 0 && b !== i) ? 6 : 0);
  const u = s.w.rk && s.w.rk.ur && s.w.rk.ur[it.t]; if (u && u[0] > 50) add('anger', J >= 0 && soulOf(s, J) <= SOUL.bad ? 8 : -8); add('hero', it.h | 0); if (i === s.playerIdx) add('esteem', -Math.round(Math.max(-12, Math.min(18, reputeOf(s, it.t).e / 4))));
  for (const [, d] of why) v += d; return { v, why: why.sort((a, c) => Math.abs(c[1]) - Math.abs(a[1])) };
}
// La peine que cela donne : 'rope', 'exile', 'jail', 'post' (le pilori), 'fine' ou 'free'.
export function verdictOf(s, it) {
  const { v, why } = weigh(s, it), key = CRIMES[it.c], T = TRIAL; if (v >= T.rope && (DEADLY[key] || it.l >= 4)) return { pen: 'rope', v, why };
  return { pen: v >= T.exile ? (it.l >= 3 || it.c >= 8 ? 'exile' : 'jail') : v >= T.jail ? 'jail' : v >= T.post ? (mootSpot(it).post ? 'post' : 'jail') : v >= T.fine ? 'fine' : 'free', v, why };
}

const HARDLY = /^(hot|grim|proud|bold)$/, pick = (A, h) => A[(h >>> 0) % A.length];
const fem = (s, i, a, b) => (personOf(s, i).sex === 1 ? b : a);
const DEFY = { hot: 'Je recommencerais !', proud: 'Je n\'ai de comptes à rendre à personne ici.', bold: 'Vous n\'avez pas mieux à faire de votre matinée ?', grim: 'Finissons-en.', sly: 'Il y a erreur. Demandez donc à celui qui m\'accuse où il était, lui.', stoic: 'C\'est vrai. Je l\'ai fait.', gentle: 'Je n\'ai jamais voulu ça… Je le jure.', pious: 'Je me suis déjà confessé. À vous de voir, maintenant.', wary: 'Je dirai la même chose que ce que vous voulez entendre, pas vrai ?', jovial: 'Bon… Vu comme ça, évidemment…', greedy: 'Combien pour qu\'on oublie ?', dreamy: 'Je ne sais plus. Tout est allé si vite.', curious: 'Et si c\'était vous, à ma place ?', thrifty: 'Je n\'ai rien. Prenez-le, si ça vous chante.', hardy: 'J\'ai connu pire que vous.', loyal: 'J\'ai fait ce que je devais aux miens.' };
function answer(s, i, it) { // ce que dit l'accusé : d'abord la vérité de sa vie, puis son caractère
  const n = getNpc(s, i, N), key = CRIMES[it.c]; if (key === 'example') return 'Je n\'ai fait que tendre la main…'; if (key === 'revolt') return 'J\'ai dit tout haut ce que vous dites tous tout bas !'; if (key === 'treason') return 'Vous mangez pendant qu\'on crève dehors. Voilà pourquoi.';
  if (/^(theft|stock|raid)$/.test(key) && ((n.copper | 0) < 5 || (n.hunger | 0) > 150)) return pick(['J\'avais faim. Vous comprenez ça, au moins ?', 'Il n\'y avait plus rien à la maison. Rien.', 'Trois jours sans pain. Et vous, vous auriez fait quoi ?'], it.i);
  if (remorseOf(s, i) > 0) return 'Je n\'en dors plus. Faites ce que vous avez à faire.'; return DEFY[traitsOf(s, i).temper.k] || 'Je n\'ai rien à dire.';
}
const CHARGE = { blood: (w, v, f, al) => (v ? `${w} ${al ? 'a failli tuer' : 'a tué'} ${v}. Des gens l'ont vu.` : `${w} a versé le sang. Des gens l'ont vu.`), theft: (w, v, f) => `${w} a pris ce qui n'était pas à ${f ? 'elle' : 'lui'}.`, raid: (w, v, f) => `${w} descendait la nuit avec sa bande. On l'a ${f ? 'prise vivante' : 'pris vivant'}.`,
  treason: (w) => `${w} vendait le royaume aux Écorcheurs.`, revolt: (w) => `${w} a monté les gens contre le roi.`, example: (w) => `${w} traîne ici sans travail ni maître.` };
const PLEA = { kin: ['Je vous en supplie. Il n\'a que moi, et je n\'ai que lui.', 'Pensez à ceux qui l\'attendent à la maison !'], kinF: ['Je vous en supplie. Elle n\'a que moi, et je n\'ai qu\'elle.', 'Pensez à ceux qui l\'attendent à la maison !'], friend: ['Je le connais depuis toujours. Ce n\'est pas un mauvais bougre.', 'Laissez-lui une chance. Une seule.'], friendF: ['Je la connais depuis toujours. Elle n\'est pas mauvaise.', 'Laissez-lui une chance. Une seule.'], foe: ['Et moi, qui me rendra ce que j\'ai perdu ?', 'Pas de pitié ! Il n\'en a pas eu, lui.'], foeF: ['Et moi, qui me rendra ce que j\'ai perdu ?', 'Pas de pitié ! Elle n\'en a pas eu, elle.'] };
function pleader(s, it, i) { // un proche pour, sinon un proche de la victime contre
  let fr = -1, foe = -1; for (let j = 0; j < s.npcCount; j++) { const x = s.ext[j]; if (j === i || j === s.playerIdx || !x || x.town !== it.t || x.go) continue; const n = getNpc(s, j, N); if ((n.bitFlags & (FL.ALIVE | FL.PRISON | FL.HOSTILE)) !== FL.ALIVE || (n.ageLife & 7) < 3) continue; const q = bondOf(s, i, j); if (q === 'kin') return [j, 'kin']; if (q === 'friend' && fr < 0) fr = j; if (it.b && foe < 0 && (it.b[0] === j || bondOf(s, it.b[0], j) === 'kin')) foe = j; }
  return foe >= 0 && (fr < 0 || it.i & 1) ? [foe, 'foe'] : fr >= 0 ? [fr, 'friend'] : null;
}
function open(s, it) {
  const lord = lordOf(s, it.t), i = personIs(s, it.a), J = lord.idx; if (J < 0 || J === s.playerIdx || i < 0 || !(getNpc(s, i, N).bitFlags & FL.ALIVE)) return null;
  const nm = personOf(s, i), key = CRIMES[it.c], hard = HARDLY.test(traitsOf(s, J).temper.k), h = hash2D(it.i, i, s.seed ^ 0x7a1) >>> 0, v = it.b ? personOf(s, it.b[0]).first : '', q = pleader(s, it, i), b = personIs(s, it.b), alive = b >= 0 && b !== i && getNpc(s, b, N).bitFlags & FL.ALIVE;
  const charge = CHARGE[key] ? CHARGE[key](nm.first, v, nm.sex === 1, alive) : `${nm.first} est ${fem(s, i, 'accusé', 'accusée')} ${/^[aeéiou]/.test(CRIME_FR[key]) ? 'd\'' : 'de '}${CRIME_FR[key]}.`, f = nm.sex === 1 ? 'F' : '';
  return [{ i: J, say: hard ? `Amenez ${nm.first}. Que tout le monde voie.` : `Silence. Nous sommes ici pour juger ${nm.full || nm.first}.`, k: 'say' },
    { i: alive && key === 'theft' ? b : J, to: i, say: alive && key === 'theft' ? (f ? 'C\'est elle ! Elle m\'a tout pris !' : 'C\'est lui ! Il m\'a tout pris !') : charge, tone: 'boo', k: 'charge' },
    { i, to: J, say: answer(s, i, it), k: 'plead', run: (s2, t2) => (bookMoot.kind.try.turn ? bookMoot.kind.try.turn(s2, t2) : null) },
    ...(q ? [{ i: q[0], to: J, say: pick(PLEA[q[1] + f], h >>> 4), k: 'plea', tone: q[1] === 'foe' ? 'boo' : 'hush' }] : []),
    { i: J, say: i === s.playerIdx ? '' : 'Quelqu\'un veut parler, avant que je tranche ?', k: 'ask', run: (s2, t2) => (bookMoot.kind.try.ask ? bookMoot.kind.try.ask(s2, t2) : null) }, { i: J, say: it.h ? '' : hard ? 'Personne. C\'est bien ce que je pensais.' : 'Bien. Alors c\'est à moi.', run: () => (it.h ? { say: it.h > 0 ? 'J\'ai entendu. Ça n\'arrange pas ses affaires.' : 'J\'ai entendu. J\'en tiendrai compte.' } : null) },
    { i: J, to: i, say: '…', k: 'verdict', run: (s2, t2) => passSentence(s2, t2, verdictOf(s2, t2), J) }, { i: J, say: pick(['C\'est jugé. Rentrez chez vous.', 'Voilà. Que ça serve de leçon.', 'Justice est rendue. Au travail.'], h >>> 7) }];
}
// Personne pour juger : la peine prévue par la loi, sans cérémonie.
function miss(s, it) { const i = personIs(s, it.a); if (i >= 0 && getNpc(s, i, N).bitFlags & FL.ALIVE) passSentence(s, it, { pen: it.l >= 4 ? 'rope' : 'jail', v: 0, why: [] }, -1); }
function end(s, it) { // au pilori : on l'y mène tout de suite
  if (it.next !== 'post') return; const i = personIs(s, it.a); if (i < 0) return; if (!mootSpot(it).post || s.minute > 1080 || !bookMoot(s, { t: it.t, k: 'post', d: s.day, m: s.minute + 1, a: it.a, c: it.c, l: it.l, now: 1 })) release(s, i, it);
}
bookMoot.kind.try = { open, miss, end, cast: (s, it) => ({ speaker: lordOf(s, it.t).idx }) };

// La porte de la geôle, si elle est assez près de la place pour qu'on l'en voie sortir (moot_go.js).
installMootGo.crowd.out = (s, i, it) => { const r = cellNear(it.t), m = mootSpot(it); return r && r.out && m && Math.hypot(r.out[0] - m.x, r.out[1] - m.y) < 44 ? r.out : null; };

// Crochets de la loi : ce qui menait droit en cellule passe d'abord devant le bourg.
export function installTrial() {
  npcSentence.trial = (s, i, key, tn, by, lvl, victim) => !!accuse(s, i, key, tn, lvl, { victim });
  npcCaught.trial = (s, i, tn, k) => !!accuse(s, i, 'theft', tn, k >= 4 ? 4 : 2);
}
