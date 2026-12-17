// www/src/fealty_talk.js — Parler de fidélité (pur, 0 DOM/Three/aléa). Avec une recrue : « Es-tu toujours avec moi ? » (elle dit où elle
// en est, et pourquoi), « Voici ta part » (une part de ta bourse, une fois le jour : le cupide s'y attache plus que tout), « Je compte
// sur toi » (une fois le jour : le fier s'en redresse, le rusé n'y croit pas). Avec un habitant qui sert quelqu'un : « Que penses-tu de
// ton chef / du capitaine / du maire / du roi ? » (il se tait si celui-ci est à portée de voix et qu'il en pense du mal) ; et, s'il doute,
// « Tu mérites mieux. Suis-moi. » : le brigand quitte sa bande, le soldat déserte, l'ouvrier quitte son fief pour te suivre ; le fidèle
// refuse, et son suzerain ne te le pardonne pas. Branché sur le dialogue par memoChoices.more (interact_memo.js, fealty_tick).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { traitsOf } from './hero_traits.js';
import { remember } from './memo.js';
import { knowOf } from './kin_know.js';
import { coinText } from './money.js';
import { affOf } from './mind_will.js';
import { desert } from './army.js';
import { toCivil } from './cause_acts.js';
import { leaveDomain } from './domain.js';
import { FEAL, liegeOf, fealtyOf, sway, fyOf, lordWord } from './fealty.js';
import { askLine, lordLine, lordAsk } from './fealty_lines.js';
import { ACT } from './fealty_acts.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const TALK = Object.freeze({ share: 0.1, shareMin: 3, shareMax: 60, gain: 12, trust: 4, lure: FEAL.wavering + 15, follow: 3 });
const day = (s, i, k) => { const F = fyOf(s), key = k + i; return (F.tk || (F.tk = new Map())).get(key) === s.day; };
const mark = (s, i, k) => fyOf(s).tk.set(k + i, s.day);
const near = (s, i, j) => { const a = getNpc(s, i, N), b = getNpc(s, j, P); return Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)) <= ACT.hush; };
const followers = (s) => Object.keys(s.ext).filter((k) => s.ext[k] && s.ext[k].follow && getNpc(s, +k, P).bitFlags & FL.ALIVE).length;
const LURABLE = /^(chief|officer|patron)$/;

// Les choix (memoChoices.more) : [{ k, label, low }] ; low : rangés avec « Autres ».
export function fealtyChoices(s, i) {
  const me = s.playerIdx, n = getNpc(s, i, N), e = s.ext[i] || {}, out = [];
  if (i === me || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || (n.ageLife & 7) < 3) return out;
  const L = liegeOf(s, i);
  if (e.follow && L && L.j === me) {
    out.push({ k: 'fy:ask', label: 'Es-tu toujours avec moi ?', low: true });
    const c = shareOf(s); if (!day(s, i, 'sh')) out.push({ k: 'fy:share', label: `Voici ta part : ${coinText(c)}.`, off: getNpc(s, me, P).copper < c, low: true });
    if (!day(s, i, 'tr')) out.push({ k: 'fy:trust', label: 'Je compte sur toi.', low: true });
    return out;
  }
  if (!L || L.j === me || knowOf(s, i) < 1) return out;
  out.push({ k: 'fy:lord', label: lordAsk(s, i), low: true });
  if (LURABLE.test(L.k) && fealtyOf(s, i) < TALK.lure && !day(s, i, 'lu')) out.push({ k: 'fy:lure', label: 'Tu mérites mieux. Suis-moi.', low: true });
  return out;
}
const shareOf = (s) => Math.max(TALK.shareMin, Math.min(TALK.shareMax, Math.floor(getNpc(s, s.playerIdx, P).copper * TALK.share)));

// La réponse au choix k (memoChoices.more.choose) : { text, close? } ou null si ce n'est pas d'ici.
export function fealtyChoose(s, i, k) {
  if (!k.startsWith('fy:')) return null;
  const me = s.playerIdx, L = liegeOf(s, i), T = traitsOf(s, i).temper.k;
  if (k === 'fy:ask') return { text: askLine(s, i) };
  if (k === 'fy:share') {
    const c = shareOf(s), p = getNpc(s, me, P); if (p.copper < c) return { text: 'Garde-la. Tu n\'as pas de quoi.' };
    setNpc(s, me, { copper: p.copper - c }); setNpc(s, i, { copper: getNpc(s, i, N).copper + c }); mark(s, i, 'sh');
    sway(s, i, TALK.gain, 'share', L); return { text: /^(greedy|thrifty)$/.test(T) ? 'Voilà qui parle mieux que tous les discours.' : /^(pious|gentle|loyal)$/.test(T) ? 'Merci. Je ne te suis pas pour l\'argent, mais ça compte.' : 'Ma part. Voilà qui est juste.' };
  }
  if (k === 'fy:trust') {
    mark(s, i, 'tr'); const d = /^(sly|grim)$/.test(T) ? 0 : /^(proud|jovial|loyal|bold)$/.test(T) ? TALK.trust * 1.5 : TALK.trust;
    if (d) sway(s, i, d, 'trust', L); return { text: d ? (T === 'proud' ? 'Tu as raison de compter sur moi.' : 'Tu peux.') : 'Les mots ne coûtent rien.' };
  }
  if (!L) return { text: 'Je ne sers personne.' };
  if (k === 'fy:lord') return { text: lordLine(s, i, near(s, i, L.j)) };
  if (k === 'fy:lure') return lure(s, i, L, T);
  return null;
}

// Détourner un homme de celui qu'il sert : il faut qu'il doute, qu'il ne te veuille pas de mal, et de la place dans ta troupe.
function lure(s, i, L, T) {
  const me = s.playerIdx, v = fealtyOf(s, i), n = getNpc(s, i, N), e = s.ext[i] || (s.ext[i] = {}), lord = lordWord(s, i, L.j, L.k); mark(s, i, 'lu');
  if (followers(s) >= TALK.follow) return { text: 'Avec toute la troupe que tu traînes déjà ? Non merci.' };
  if (v >= FEAL.faithful || affOf(s, i, me) < 0) { remember(s, 'lie', me, L.j, { noWit: 1, w: 2 }); return { text: v >= FEAL.devoted ? `Trahir ${lord} ? Jamais. Et je le lui dirai.` : `Non. Je ne laisse pas tomber ${lord}.` }; }
  if (v >= FEAL.wavering && !/^(greedy|sly|hot|proud|bold)$/.test(T)) return { text: `Tu as peut-être raison… Mais je ne laisse pas tomber ${lord}. Pas encore.` };
  const old = L.j; leaveLord(s, i, n, e, L);
  const p = getNpc(s, i, N); setNpc(s, i, { faction: 0, bitFlags: (p.bitFlags & ~(FL.CIVIL | FL.HOSTILE)), loyalty: Math.max(FEAL.faithful, Math.min(150, p.loyalty + 60)) });
  e.follow = 1; e.hired = s.day; e.order = 'follow';
  remember(s, 'quit', i, old, { noWit: 1 }); remember(s, 'theft', me, old, { noWit: 1, w: 3 }); // il quitte son suzerain, qui sait à qui il le doit
  s.events.push({ t: 'fealty_act', idx: i, k: 'lured', from: old, lord, tick: s.tick });
  return { text: `${cap(lord)} ne me mérite pas. Je te suis.`, close: true };
}
const cap = (t) => t[0].toUpperCase() + t.slice(1);
function leaveLord(s, i, n, e, L) {
  if (L.k === 'chief') { toCivil(s, i, n.gridX, n.gridY); return; }
  if (L.k === 'officer' && e.unit !== undefined && s.w && s.w.rk) { desert(s, s.w.rk, i); return; }
  if (L.k === 'officer' && e.guet) { delete e.guet; delete e.sgt; return; }
  if (L.k === 'patron') { const d = (s.domains || []).find((q) => q.id === n.domainId); if (d) { const z = d.employees.findIndex((m) => m.idx === i); if (z >= 0) leaveDomain(s, d, z); } }
}
