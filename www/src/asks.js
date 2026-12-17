// www/src/asks.js — Les questions qui naissent des situations (pur, 0 DOM/Three/aléa). Un habitant ne pose pas de question au hasard : il
// demande ce que sa mémoire (memo.js) et ce qu'il voit lui font demander. Le frère de celui que tu as tué veut savoir si c'est toi ; celui
// que tu as détroussé ne l'a pas oublié ; celle dont tu as soigné la fille veut te remercier ; la mère de ta recrue demande des nouvelles ;
// celui dont les loups ont tué le fils te demande de le venger ; celui à qui tu as promis attend ; le forgeron reconnaît son poinçon sur ta
// lame ; celui qui ne t'a pas vu depuis des semaines veut savoir d'où tu viens. Une question posée et répondue ne revient pas (souvenir
// 'said' : x = numéro de la question). D'autres modules ajoutent les leurs (ASK_SRC : le savoir, la recrue et son métier, les héros du pays).
// Les réponses et leurs effets : asks_do.js. Une question vaut { t, id, w, line, ans: [[code, libellé, off?]], m?, j? }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { knows } from './npc_talk.js';
import { personOf } from './npc_names.js';
import { wielded } from './weapon_life.js';
import { heldBy, holds, MK, MKEY } from './memo.js';
import { nameFor, kinWord, agoFr, atFr, BEAST_FR } from './memo_say.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const ASK = Object.freeze({ T: Object.freeze(['kin_killed', 'robbed', 'saved', 'avenge', 'mate_kin', 'mate_lost', 'promise', 'deed', 'back', 'made']), blood: 30, repay: 15, back: 12, due: 6 });
export const PROM = Object.freeze({ favor: 1, avenge: 100, ret: 1000, pay: 3000 }); // genres de promesse (x du souvenir 'promise') : faveur due, vengeance (+ espèce), retour d'un proche (+ indice)
export const ASK_SRC = []; // (s, i) -> question ou null : sources des autres modules (lore_talk, mate_past, renown)
const T = Object.fromEntries(ASK.T.map((k, j) => [k, j]));
const fem = (s, i) => i >= 0 && i < s.npcCount && personOf(s, i).sex === 1;
const e_ = (s, i) => (fem(s, i) ? 'e' : '');
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const qid = (t, sub) => (t | 0) * 100000 + ((sub >>> 0) % 100000);
const subOf = (m) => m[0] * 64 + m[1] + (m[3] >= 0 ? m[3] * 7 : 0);
// Le héros a-t-il déjà répondu à cette question de i ?
export const asked = (s, i, id) => !!s.w && !!s.w.mo && s.w.mo.L.some((m) => m[1] === MKEY.said && m[2] === s.playerIdx && m[3] === i && m[6] === id);
// Les promesses du héros à i encore ouvertes (ni tenues ni trahies depuis).
export function openPromises(s, i, from = s.playerIdx, to = i) {
  if (!s.w || !s.w.mo) return [];
  const L = s.w.mo.L, done = (p) => L.some((m) => (m[1] === MKEY.kept || m[1] === MKEY.broke) && m[2] === from && m[3] === to && m[6] === p[6] && m[0] >= p[0]);
  return L.filter((m) => m[1] === MKEY.promise && m[2] === from && m[3] === to && !done(m));
}

const A = {
  kin_killed: (s, i, kin) => [['def', 'Il m\'a attaqué, je me suis défendu.'], ['sorry', 'Oui. Je te demande pardon.'], ...(kin ? [['blood', `Je paierai le prix du sang (${ASK.blood} c).`, getNpc(s, s.playerIdx, P).copper < ASK.blood]] : []), ['deny', 'Ce n\'était pas moi.'], ['threat', 'Et alors ? Tu veux le rejoindre ?']],
  robbed: (s) => [['repay', `Je te rends ton dû (${ASK.repay} c).`, getNpc(s, s.playerIdx, P).copper < ASK.repay], ['hunger', 'J\'avais faim.'], ['deny', 'Tu te trompes de personne.'], ['threat', 'Tais-toi, ou je recommence.']],
  saved: () => [['nothing', 'Ce n\'était rien.'], ['meal', 'Un repas chaud suffira.'], ['favor', 'Tu me devras une faveur.']],
  avenge: () => [['yes', 'Je m\'en charge.'], ['pity', 'Je suis désolé pour toi.'], ['no', 'Ce n\'est pas mon affaire.']],
  mate_kin: (s, i, j) => [['well', `${fem(s, j) ? 'Elle' : 'Il'} va bien. ${fem(s, j) ? 'Elle' : 'Il'} parle souvent de vous.`], ['home', `${fem(s, j) ? 'Elle' : 'Il'} pense à rentrer.`], ['back', `Je te ${fem(s, j) ? 'la' : 'le'} ramènerai.`]],
  mate_lost: (s, i, j) => [['brave', `Mort${e_(s, j)} en brave, à mes côtés.`], ['sorry', 'Je te demande pardon. Je n\'ai pas su le protéger.'], ['deny', 'Je ne sais pas.']],
  promise: () => [['soon', 'Bientôt, je te le jure.'], ['fail', 'Je n\'ai pas pu.']],
  deed: () => [['yes', 'Oui, c\'était moi.'], ['modest', 'J\'ai eu de la chance.'], ['boast', 'Et ce n\'est pas le premier !']],
  back: () => [['tell', 'J\'ai fait du chemin… Écoute ça.'], ['plain', 'J\'ai couru le pays.'], ['rude', 'Ça ne te regarde pas.']],
  made: () => [['true', 'Elle ne m\'a jamais trahi.'], ['honor', 'Je la porterai avec honneur.'], ['bought', 'Je l\'ai achetée, voilà tout.']]
};
const Q = (t, sub, w, line, ans, more = {}) => ({ t, id: qid(T[t] ?? t, sub), w, line, ans, ...more });

// Les questions que sa mémoire pose à i, sans tri.
function fromMemory(s, i, me) {
  const out = [], L = heldBy(s, i);
  for (const m of L) {
    const k = MK[m[1]][0], r = holds(s, i, m), b = m[3], who = b >= 0 && b !== i ? nameFor(s, i, b, me) : '', when = agoFr(s, m[0]), at = atFr(m[4]);
    if (k === 'kill' && m[2] === me && b !== i) {
      const kin = r === 'kin' || !!kinWord(s, i, b), saw = m.indexOf(i, 7) >= 7;
      out.push(Q('kin_killed', subOf(m), kin ? 6 : 3, kin ? (saw ? `Je t'ai vu tuer ${who}. Tu croyais que j'oublierais ?` : `C'est toi qui as tué ${who}, ${when}, ${at} ?`) : `Je t'ai vu tuer ${who}, ${when}. Pourquoi ?`, A.kin_killed(s, i, kin), { m, j: b, kin }));
    } else if ((k === 'rob' || k === 'theft' || k === 'beat') && m[2] === me && (r === 'b' || r === 'kin' || (r === 'see' && k === 'theft'))) {
      const v = k === 'beat' ? 'frappé' : k === 'rob' ? 'détroussé' : 'volé';
      out.push(Q('robbed', subOf(m), 4, r === 'b' ? `Tu m'as ${v}${k === 'theft' ? '' : e_(s, i)}, ${when}. Tu croyais que j'avais oublié ?` : r === 'kin' ? `Tu as ${v} ${who}, ${when}.` : `Je t'ai vu voler, ${when}, ${at}.`, A.robbed(s), { m }));
    } else if ((k === 'save' || k === 'help' || k === 'spare') && m[2] === me && (r === 'b' || r === 'kin')) {
      const v = k === 'save' ? 'soigné' : k === 'spare' ? 'épargné' : 'rendu service à';
      out.push(Q('saved', subOf(m), 3, r === 'b' ? `Tu m'as ${v}${k === 'help' ? '' : e_(s, i)}, ${when}. Comment te remercier ?` : `Tu as ${v} ${who}, ${when}. Comment te remercier ?`, A.saved(), { m }));
    } else if (k === 'maul' && r === 'kin' && b >= 0 && !(getNpc(s, b, N).bitFlags & FL.ALIVE) && !L.some((x) => x[1] === MKEY.avenge && x[3] === b)) {
      out.push(Q('avenge', subOf(m), 3.5, `${cap(BEAST_FR[m[6]] ? BEAST_FR[m[6]][0] : 'une bête')} a tué ${who}, ${when}, ${at}. Toi qui portes une arme… tu ${fem(s, b) ? 'la' : 'le'} vengerais ?`, A.avenge(), { m, j: b, sp: m[6] }));
    } else if (k === 'left' && m[2] === me && r === 'kin' && b >= 0) {
      const live = !!(getNpc(s, b, N).bitFlags & FL.ALIVE), e = s.ext[b] || {};
      if (live && e.follow) out.push(Q('mate_kin', subOf(m) + Math.floor(s.day / 10), 2.5, `Comment va ${who} ? Parti${e_(s, b)} avec toi ${when}.`, A.mate_kin(s, i, b), { m, j: b }));
      else if (!live) out.push(Q('mate_lost', subOf(m), 4.5, `Où est ${who} ? Parti${e_(s, b)} avec toi, et jamais revenu${e_(s, b)}.`, A.mate_lost(s, i, b), { m, j: b }));
    } else if (k === 'slay' && m[2] === me && (r === 'see' || r === 'kin') && m[5] >= 4) {
      out.push(Q('deed', subOf(m), 2, `C'est toi qui as abattu ${m[6] === 5 && b >= 0 ? who : BEAST_FR[m[6]] ? BEAST_FR[m[6]][0] : 'la bête'}, ${at} ? On ne parle que de ça.`, A.deed(), { m }));
    }
  }
  for (const p of openPromises(s, i)) if (s.day - p[0] >= ASK.due) {
    const x = p[6], what = x >= PROM.ret && x < PROM.pay ? `de me ramener ${nameFor(s, i, x - PROM.ret, me)}` : x >= PROM.avenge && x < PROM.ret ? 'de venger les miens' : 'de revenir';
    out.push(Q('promise', p[0] * 7 + x, 4, `Tu m'avais promis ${what}. J'attends toujours.`, A.promise(), { m: p }));
  }
  return out;
}

// La question que i pose au héros maintenant (la plus pressante, pas encore répondue), ou null.
export function questionFor(s, i) {
  const me = s.playerIdx; if (me < 0 || i === me || !(i >= 0 && i < s.npcCount)) return null;
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.HOSTILE) || (n.ageLife & 7) < 2) return null;
  const out = s.w && s.w.mo ? fromMemory(s, i, me) : [], e = s.ext[i] || {};
  if (knows(s, i, me) && e.kt && s.day - e.kt >= ASK.back) out.push(Q('back', e.kt, 1.5, `Te revoilà ! ${s.day - e.kt} jours qu'on ne t'avait pas vu${e_(s, me)}. D'où tu viens ?`, A.back()));
  const it = wielded(s, me), mk = it && it.mark ? (it.mark & 0xffff) - 1 : -1;
  if (mk >= 0 && (mk === i || kinWord(s, i, mk)) && npcRole(n, e) !== 'child') out.push(Q('made', it.uid, 2, mk === i ? 'Cette lame… c\'est moi qui l\'ai forgée ! Elle te sert bien ?' : `Ce poinçon… c'est celui de ${kinWord(s, i, mk)}. Où as-tu trouvé cette lame ?`, A.made(), { j: mk }));
  for (const f of ASK_SRC) { const q = f(s, i); if (q) out.push(q); }
  let best = null;
  for (const q of out) { if (asked(s, i, q.id)) continue; const h = hash2D(q.id, i, s.seed | 0) & 7; if (!best || q.w * 8 + h > best.w * 8 + best.h) best = { ...q, h }; }
  return best;
}
