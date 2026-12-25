// www/src/moot_say.js — Le seigneur parle à son bourg (pur, 0 DOM/Three/aléa). À l'aube, chaque bourg qui a un roi ou un maire regarde ce qui est
// arrivé (moot_subj.js) : s'il y a de quoi, l'assemblée se tient à dix-sept heures trente, quand l'ouvrage s'achève ; pas plus d'une tous les quatre
// jours, deux quand ça presse. Trois sujets au plus, une parole toutes les cinq minutes ; la foule applaudit, siffle ou se tait. Ce que ça change : un
// bourg à qui l'on parle gronde moins, sauf quand on le menace ; ceux qui y étaient s'en souviennent ; le héros loué sur la place y gagne l'estime.
import { getNpc, setNpc, hash2D } from './state.js';
import { TOWNS_LAW, lordOf, LAWS } from './laws.js';
import { traitsOf } from './hero_traits.js';
import { soulOf, SOUL } from './soul.js';
import { addRepute, reputeOf } from './repute.js';
import { townWage } from './economy.js';
import { bookMoot, mtOf, mootOn, MOOT } from './moot.js';
import { subjectsOf, framing } from './moot_subj.js';
import { CROWN } from './crown.js';
import { familyOf } from './royals.js';

const N = {};
export const SPEECH = Object.freeze({ every: 4, rush: 2, urgent: 6, worth: 3, topics: 3, calm: 5, purse: 6, esteem: 6 }); // jours entre deux assemblées, quand ça presse ; poids qui presse, poids qui vaut le dérangement ; sujets ; colère qui retombe ; bourse et estime du héros loué

// À l'aube : qui convoque son monde aujourd'hui ?
export function mootsDay(s) {
  if (!s.w || !s.w.rk) return 0; const M = mtOf(s); let k = 0;
  for (const T of TOWNS_LAW) {
    const last = M.p[T.id] ?? (M.p[T.id] = s.day - (hash2D(T.id, 3, s.seed) >>> 0) % SPEECH.every - 1), gap = s.day - last; if (gap < SPEECH.rush) continue;
    const lord = lordOf(s, T.id); if (lord.idx < 0 || lord.idx === s.playerIdx || M.L.some((it) => it.t === T.id && it.k === 'say')) continue;
    const L = subjectsOf(s, T.id, lord), w = L[0].w; if (!(w >= SPEECH.urgent || (gap >= SPEECH.every && w >= SPEECH.worth) || gap >= SPEECH.every * 3)) continue;
    if (bookMoot(s, { t: T.id, k: 'say', d: s.day, m: MOOT.say })) { M.p[T.id] = s.day; k++; }
  }
  return k;
}
// Les édits du matin (laws.lawsDay) : la dernière loi changée de chaque bourg, pour la crier sur la place.
export function noteEdicts(s, L) { if (!L.length) return; const M = mtOf(s), E = M.e || (M.e = {}); for (const e of L) E[e.town] = [LAWS.indexOf(e.law), e.lvl, e.was, s.day]; }

function open(s, it) { const M0 = mtOf(s); if (it.q && M0.q && M0.q[it.t]) M0.q[it.t] = M0.q[it.t].filter((k) => !it.q.includes(k)); // partie relue en plein discours : il reprend le même
  const lord = lordOf(s, it.t); if (lord.idx < 0 || lord.idx === s.playerIdx) return null; const i = lord.idx, L = subjectsOf(s, it.t, lord).slice(0, SPEECH.topics), h = hash2D(it.i, s.day, s.seed ^ 0x5a1) >>> 0, [hi, by] = framing(s, lord, it.t, h), B = [{ i, say: hi }];
  for (const q of L) q.L.forEach((say, k) => B.push({ i, say, tone: k === q.L.length - 1 ? q.tone : '', k: 'say', run: k === q.L.length - 1 ? () => subject(s, it, q, lord) : null }));
  B.push({ i, say: by, tone: 'nod' }); it.w = i; const M = mtOf(s), Q = M.q || (M.q = {}); it.q = L.map((q) => q.id); Q[it.t] = [...(Q[it.t] || []), ...it.q].slice(-8); return B; // on ne répète pas le même discours la semaine d'après
}
function subject(s, it, q, lord) { // ce qu'un sujet change tout de suite
  if (q.hero > 0 && mootOn.hero(s, it) && s.playerIdx >= 0) { // le héros est dans la foule : on le paie devant tous
    const c = townWage(s, it.t, SPEECH.purse), p = getNpc(s, s.playerIdx, N); if (c) setNpc(s, s.playerIdx, { copper: (p.copper | 0) + c }); addRepute(s, it.t, SPEECH.esteem, 0);
    bookMoot.tell(s, it, 'praise', { idx: lord.idx, c, e: reputeOf(s, it.t).e }); return c ? { say: 'Et le voilà. Approche : le bourg paie ses dettes.', tone: 'cheer' } : null;
  }
  return null;
}
function end(s, it) { // on lui a parlé : le bourg gronde un peu moins ; un cruel qui menace fait taire, sans rien guérir
  const R = s.w.rk, u = R && R.ur && R.ur[it.t], i = it.w; if (!u || !(i >= 0)) return; const soft = /^(gentle|jovial|dreamy|pious|loyal)$/.test(traitsOf(s, i).temper.k), cruel = soulOf(s, i) <= SOUL.cruel;
  u[0] = Math.max(0, u[0] - (cruel ? 2 : soft ? SPEECH.calm + 2 : SPEECH.calm));
  for (const [j, q] of bookMoot.tr(s).G) if (q.id === it.i && q.role === 'crowd') setNpc(s, j, { moral: Math.min(255, (getNpc(s, j, N).moral | 0) + (cruel ? 0 : 3)) });
}
const king = (s, it) => it.t === CROWN.seat && lordOf(s, it.t).k === 'king';
bookMoot.kind.say = { open, end, all: king, cast: (s, it) => { const i = it.t < MOOT.camp ? lordOf(s, it.t).idx : -1; return { speaker: i, kin: king(s, it) ? [...familyOf(s, i).keys()] : [] }; } }; // all : le roi parle, tout son bourg vient (moot_go.js)
