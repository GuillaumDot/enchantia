// www/src/moot_band.js — Le conseil du chef, au feu du repaire (pur, 0 DOM/Three/aléa). À la nuit tombée, tous les quelques jours ou quand il s'est
// passé quelque chose (un chef neuf, un coup manqué, un homme perdu, le ventre vide), le chef parle aux siens. Et le camp a sa justice : un avide
// qui se sert dans le coffre commun finit par être vu ; il est jugé là, sur l'heure, par un seul homme. Un chef cruel tue, un dur bat, un doux
// passe l'éponge, les autres chassent. Tout est vrai : les pièces quittent la bourse commune (r.c), et y reviennent.
// Sauvé : s.w.mt.b = { bande: [pièces, vivres, pertes, événement 0 rien 1 chef neuf 2 coup 3 essaimage, voleur, son id, pièces volées] }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { bandOf, BAND } from './band_rank.js';
import { slay, toCivil } from './cause_acts.js';
import { note } from './causes.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { SETTLEMENTS } from './settlement.js';
import { bookMoot, mtOf, personIs, MOOT } from './moot.js';

const FL = MATH_CAPS.FLAGS, N = {}, SOFT = /^(gentle|jovial|dreamy|pious|loyal)$/, THIEF = /^(greedy|sly)$/;
export const COUNCIL = Object.freeze({ every: 6, rush: 2, min: 3, purse: 24, steal: 4, seen: 3, beat: 24 }); // jours entre deux conseils ; hommes au moins ; coffre assez plein pour tenter ; une chance sur… de voler, d'être vu ; points de vie d'une correction
const roll = (s, a, b, k) => (hash2D(a, s.day * 17 + b, s.seed ^ 0xc0c) >>> 0) % k, fem = (s, i, a, b) => (personOf(s, i).sex === 1 ? b : a), nameOf = (s, i) => personOf(s, i).first;
const tale = (s, gid) => { const M = mtOf(s), B = M.b || (M.b = {}); return B[gid] || (B[gid] = [0, 0, 0, 0]); };

// Écoute des faits d'une bande (s.taps) : ce dont le chef aura à parler.
export function bandTap(s, evs) {
  for (const e of evs) {
    if (e.t !== 'cause' || !(e.kind === 'band' || e.kind === 'hold') || !s.w || !s.w.mt) continue;
    if (e.k === 'racket' || e.k === 'rob') { const b = tale(s, e.g); b[0] += e.coins | 0; b[1] += e.food | 0; } else if (e.k === 'loss') tale(s, e.g)[2]++;
    else if (e.k === 'heir') tale(s, e.g)[3] = 1; else if (e.k === 'coup') tale(s, e.g)[3] = 2; else if (e.k === 'split') tale(s, e.g)[3] = 3;
  }
}
// À l'aube : qui vole, et qui réunit les siens ce soir ?
export function bandsDay(s) {
  const G = s.w && s.w.cz && s.w.cz.g; if (!G) return 0; const M = mtOf(s); let k = 0;
  for (const id of Object.keys(M.b || {})) if (!G[id]) { delete M.b[id]; delete M.p[MOOT.camp + +id]; } // la bande n'est plus
  for (const id in G) {
    const r = G[id], gid = +id; if ((r.k !== 'band' && r.k !== 'hold') || !r.p) continue; const B = bandOf(s, gid); if (B.ids.length < COUNCIL.min || B.chief < 0 || B.chief === s.playerIdx) continue;
    const t = MOOT.camp + gid, last = M.p[t] ?? (M.p[t] = s.day - (hash2D(gid, 5, s.seed) >>> 0) % COUNCIL.every), b = (M.b && M.b[gid]) || [0, 0, 0, 0];
    if (b[4] === undefined && (r.c | 0) >= COUNCIL.purse && !roll(s, gid, 1, COUNCIL.steal)) { // un avide se sert dans le coffre
      const i = B.ids.find((j) => j !== B.chief && THIEF.test(traitsOf(s, j).temper.k)); if (i >= 0) { const c = Math.min(12, r.c >> 2); r.c -= c; const n = getNpc(s, i, N); setNpc(s, i, { copper: (n.copper | 0) + c }); const q = tale(s, gid); q[4] = i; q[5] = n.entityId; q[6] = c; }
    }
    const caught = b[4] !== undefined && !roll(s, gid, 2, COUNCIL.seen), gap = s.day - last; if (gap < COUNCIL.rush || !(caught || b[3] || b[2] || (r.h | 0) >= 1 || gap >= COUNCIL.every) || M.L.some((it) => it.t === t)) continue;
    if (bookMoot(s, { t, p: [Math.round(r.p[0]), Math.round(r.p[1])], k: 'band', d: s.day, m: MOOT.band, now: 1, ...(caught ? { a: [b[4], b[5]], c: b[6] } : {}) })) { M.p[t] = s.day; k++; }
  }
  return k;
}
const gidOf = (it) => it.t - MOOT.camp, chiefOf = (s, it) => { const B = bandOf(s, gidOf(it)); return B.ids.length >= 2 ? B : null; };

// Ce que le chef a à dire : jusqu'à trois sujets, puis l'affaire du coffre.
function open(s, it) {
  const B = chiefOf(s, it), gid = gidOf(it), r = B && s.w.cz.g[gid]; if (!r) return null; const M = mtOf(s), b = (M.b && M.b[gid]) || [0, 0, 0, 0], i = B.chief, tp = traitsOf(s, i).temper.k, cruel = BAND.cruel.includes(tp), soft = SOFT.test(tp), h = hash2D(it.i, gid, s.seed) >>> 0, pick = (A) => A[h % A.length], L = [], say = (t, tone = '', o = {}) => L.push({ i, say: t, tone, ...o });
  say(pick(cruel ? ['Approchez du feu. Et fermez-la.', 'Tout le monde debout. J\'ai à parler.'] : soft ? ['Allez, venez vous chauffer. Il faut qu\'on parle.', 'Posez vos gamelles, les amis. Écoutez.'] : ['Approchez. Tous.', 'Écoutez-moi bien, je ne le dirai pas deux fois.']));
  if (b[3] === 1) { say('Le vieux est mort. C\'est moi qui commande, maintenant.', 'hush'); say('Celui que ça gêne prend ses affaires, et la route.'); } else if (b[3] === 2) say(cruel ? 'On a voulu ma place. Vous avez vu comment ça s\'est fini.' : 'On a voulu ma place. C\'est réglé, et je ne veux plus en entendre parler.', 'hush');
  else if (b[3] === 3) say('Les autres tiennent leur propre route, à présent. Chez eux, vous dormez en frères.', 'nod');
  if (b[2]) say(b[2] > 1 ? `On a perdu ${b[2] > 4 ? 'trop de' : ['deux', 'trois', 'quatre'][b[2] - 2]} des nôtres sous les murs. On n'y retournera pas comme ça.` : 'On a laissé quelqu\'un sous les murs. S\'il vit encore, on le jugera sur la place, comme une bête.', 'boo');
  if ((r.h | 0) >= 1 || r.f < B.ids.length) say(cruel ? 'Les ventres sont vides ? Alors demain, personne ne revient les mains vides.' : 'Il n\'y a presque plus rien à manger. Demain, on change de coin s\'il le faut.', 'gasp'); else if (b[0] + b[1] > 0) say(b[0] >= 10 ? `Bonne semaine : ${b[0]} cuivres au coffre${b[1] > 1 ? ', et de quoi manger' : ''}.` : 'On a de quoi manger. C\'est déjà ça.', 'cheer');
  if (r.t && r.t[0] === 't' && SETTLEMENTS[r.t[1]]) say(`On garde l'œil sur ${SETTLEMENTS[r.t[1]].name}. Leur grenier est mieux rempli que le nôtre.`, 'nod'); else if (r.t && r.t[0] === 'r' && L.length < 3) say('Les charrettes passent toujours sur cette route. On prend la marchandise, pas les vies.'.replace(/\. On.*/, cruel ? '. Ceux qui se défendent, tant pis pour eux.' : '$&'), 'nod');
  const a = personIs(s, it.a); if (a >= 0 && B.ids.includes(a)) {
    const nm = nameOf(s, a); say(`Encore une chose. Il manque ${it.c} cuivres au coffre.`, 'gasp'); L.push({ i: a, to: i, say: pick(['Pourquoi tu me regardes comme ça ?', 'C\'est pas moi. Demande aux autres !', 'J\'allais les remettre…']), k: 'plead' });
    say('', '', { to: a, k: 'verdict', run: () => { const J = judge(cruel, soft, h, it.h | 0); punish(s, it, a, i, J); return { say: J === 'kill' ? `${nm}. On ne vole pas les siens.` : J === 'beat' ? `Tenez-${fem(s, a, 'le', 'la')}.` : J === 'out' ? `Rends ce que tu as pris, ${nm}. Et va-t'en. Cette nuit.` : `Rends-les, ${nm}. Et la prochaine fois, demande.`, tone: J === 'kill' ? 'gasp' : J === 'beat' ? 'boo' : J === 'out' ? 'hush' : 'nod' }; } });
  }
  say(cruel ? 'C\'est tout. Dégagez.' : soft ? 'Voilà. Finissez la soupe avant qu\'elle refroidisse.' : 'C\'est dit. Aux gardes, et que ça ouvre l\'œil.'); return L;
}
const HARSH = ['pardon', 'beat', 'out', 'kill']; // du plus doux au plus dur : son caractère d'abord, puis ce que le héros, s'il est des leurs, a dit (it.h) ; seul un cruel tue
const judge = (cruel, soft, h, said) => HARSH[Math.max(0, Math.min(cruel ? 3 : 2, (cruel ? (h & 1 ? 3 : 1) : soft ? 0 : h & 1 ? 2 : 1) + (said <= -9 ? -1 : said >= 9 ? 1 : 0)))];
function punish(s, it, a, i, J) { // les pièces reviennent au coffre ; le reste dépend de qui commande
  const gid = gidOf(it), r = s.w.cz.g[gid], n = getNpc(s, a, N), c = Math.min(it.c | 0, n.copper | 0); if (!(n.bitFlags & FL.ALIVE)) return null; setNpc(s, a, { copper: (n.copper | 0) - c }); if (r) r.c = (r.c | 0) + c;
  if (J === 'kill') slay(s, a, 'coup', gid, false); else if (J === 'out') { const T = toCivil(s, a, it.p[0], it.p[1]); if (s.ext[a]) s.ext[a].ob = gid; note(s, 'quit', gid, { town: T, why: 'coup' }); }
  else if (J === 'beat') setNpc(s, a, { hp: Math.max(4, getNpc(s, a, N).hp - COUNCIL.beat), moral: Math.max(0, (getNpc(s, a, N).moral | 0) - 20) });
  bookMoot.tell(s, it, 'judged', { idx: a, by: i, pen: J, law: 'chest' }); return null;
}
function end(s, it) { const M = mtOf(s); if (M.b) delete M.b[gidOf(it)]; for (const [j, q] of bookMoot.tr(s).G) if (q.id === it.i && q.role === 'crowd') setNpc(s, j, { moral: Math.min(255, (getNpc(s, j, N).moral | 0) + 2) }); }
function miss(s, it) { end(s, it); }
bookMoot.kind.band = { open, end, miss, cast: (s, it) => { const B = chiefOf(s, it); return { speaker: B ? B.chief : -1 }; } };
