// www/src/mate_past.js — La recrue qui repense à son métier (pur, 0 DOM/Three/aléa). Qui quitte sa forge, son étal ou ses filets pour
// suivre le héros n'oublie pas d'où il vient : chaque jour loin de chez lui, le regret monte selon ce qu'il a laissé (un métier qu'on
// aime, une famille au bourg, un chef qu'il n'estime pas) et descend quand il exerce sa main (le soir, à l'arrêt) ou vit de grandes
// choses aux côtés du héros. Il en parle (bulles), puis pose la question (asks.ASK_SRC) : exercer au camp, rentrer voir les siens,
// rentrer pour de bon avec la gratitude du héros, ou se taire. Trop de regret et trop peu d'estime : il part de lui-même ('quit').
// Sa famille se souvient qu'il est parti avec le héros ('left', memo.js) et en demande des nouvelles (asks.js, mate_kin).
// État : ext.pf = [métier, jour d'embauche, regret 0..100, dernier jour d'exercice, jour de la dernière plainte].
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { TRADES, tradeOf } from './livelihood.js';
import { knackUse } from './knack.js';
import { remember, kinOf, heldBy, MKEY } from './memo.js';
import { qid } from './asks.js';
import { personOf } from './npc_names.js';
import { TX } from './textile_jobs.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const TK = Object.keys(TRADES);
// Attachement au métier (regret par jour loin de lui) et main qu'il exerce (famille de knack.js).
const ATT = { smith: 9, herbalist: 8, priest: 8, mage: 7, innkeeper: 7, miller: 6, merchant: 6, fisher: 6, farmer: 6, mason: 6, logger: 5, miner: 5, groom: 5,
  peasant: 5, home: 4, watch: 4, hunter: 3, site: 3, scout: 2, soldier: 2, beggar: 0, child: 0, ...TX.att };
const HAND = { smith: 'hammer', herbalist: 'mortar', priest: 'bandage', innkeeper: 'pot', miller: 'pot', merchant: 'haggle', fisher: 'rod', farmer: 'sickle',
  peasant: 'sickle', mason: 'hammer', logger: 'hatchet', miner: 'pickaxe', groom: 'tame', hunter: 'trap', mage: 'rite', scout: 'bow', watch: 'spear', ...TX.hand };
const WORK = { smith: 'ma forge', herbalist: 'mes herbes', priest: 'mon temple', mage: 'mes grimoires', innkeeper: 'mon auberge', miller: 'mon moulin',
  merchant: 'mon étal', fisher: 'mes filets', farmer: 'mes champs', mason: 'mes chantiers', logger: 'ma coupe', miner: 'ma mine', groom: 'mes chevaux',
  peasant: 'ma terre', home: 'ma maison', watch: 'le guet', hunter: 'mes collets', site: 'mon coin', scout: 'mes sentes', soldier: 'ma compagnie', ...TX.mine };
export const PAST = Object.freeze({ bark: 25, ask: 45, quit: 85, low: -10, prac: 6, deed: 6, kin: 1.5, home: 30 });
const fem = (s, i) => personOf(s, i).sex === 1;

// Le passé d'une recrue (null si ce n'est pas une recrue du héros).
export function pastOf(s, i) { const e = s.ext[i]; return e && e.pf ? { trade: TK[e.pf[0]] || '', hired: e.pf[1], regret: e.pf[2], last: e.pf[3] } : null; }
export const workOf = (t) => WORK[t] || 'mon ancienne vie';

// Une nouvelle recrue (vue chaque heure, quel que soit le chemin de l'embauche) : son métier est noté, sa famille se souvient du départ.
function join(s, i, e) {
  const t = tradeOf(s, i), k = Math.max(0, TK.indexOf(t));
  e.pf = [k, s.day, 0, s.day, s.day];
  if (s.playerIdx >= 0 && kinOf(s, i).length) remember(s, 'left', s.playerIdx, i, { noWit: 1, x0: k });
}

// Chaque heure : nouvelles recrues ; le soir, à l'arrêt, celui qui a un métier l'exerce un peu (moins de regret, la main garde sa pratique).
export function stepMateHour(s) {
  const me = s.playerIdx; if (me < 0 || s.combat) return 0;
  const h = (s.minute / 60) | 0, p = getNpc(s, me, P), still = s._mpx === p.gridX * 4096 + p.gridY; s._mpx = p.gridX * 4096 + p.gridY; let k = 0;
  for (const key of Object.keys(s.ext)) {
    const i = +key, e = s.ext[i]; if (!e || !e.follow || i === me) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) continue;
    if (!e.pf) { join(s, i, e); k++; continue; }
    const t = TK[e.pf[0]], f = HAND[t];
    if (f && still && h >= 18 && h <= 21 && e.pf[3] < s.day) { e.pf[3] = s.day; e.pf[2] = Math.max(0, e.pf[2] - PAST.prac); knackUse(s, i, f, 6); say(s, i, practiceLine(t)); k++; }
  }
  return k;
}

// Chaque jour : le regret monte ou descend ; il en parle ; trop de regret et peu d'estime, il s'en va.
export function stepMateDay(s) {
  const me = s.playerIdx; if (me < 0) return 0; let k = 0;
  for (const key of Object.keys(s.ext)) {
    const i = +key, e = s.ext[i]; if (!e || !e.pf || i === me) continue;
    if (!e.follow) { if (!e.hired) delete e.pf; continue; } // renvoyé ou rentré : le passé redevient sa vie
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const t = TK[e.pf[0]], kin = kinOf(s, i).filter((j) => getNpc(s, j, P).bitFlags & FL.ALIVE).length, op = e.op | 0;
    const deeds = heldBy(s, i).filter((m) => m[2] === i && (m[1] === MKEY.slay || m[1] === MKEY.save || m[1] === MKEY.avenge) && s.day - m[0] <= 2).length;
    const d = (ATT[t] ?? 3) * 1.2 + kin * PAST.kin + (op < 0 ? 3 : 0) - deeds * PAST.deed;
    e.pf[2] = Math.max(0, Math.min(100, Math.round(e.pf[2] + d)));
    if (e.pf[2] >= PAST.quit && op <= PAST.low) { quit(s, i, e, t); k++; continue; }
    if (e.pf[2] >= PAST.bark && s.day - e.pf[4] >= 2) { e.pf[4] = s.day; say(s, i, missLine(s, i, t, kin)); }
  }
  return k;
}
function quit(s, i, e, t) {
  e.follow = 0; e.hired = 0; e.order = null; civil(s, i);
  remember(s, 'quit', i, s.playerIdx, { noWit: 1, x0: e.pf[0] });
  s.events.push({ t: 'mate_quit', idx: i, tick: s.tick }); // pas 'desert' : c'est le soldat qui passe brigand (army.js)
  say(s, i, `Je rentre. ${workOf(t)[0].toUpperCase() + workOf(t).slice(1)} m'attend, et toi, tu n'as pas besoin de moi.`);
  delete e.pf;
}

// Les mots de la recrue (bulles du rendu, file s._mt.q de npc_meet.js).
export function say(s, i, text, dt = 0) { // dt : délai en pas (une réponse vient après la question)
  if (!text) return; const M = s._mt || (s._mt = { who: -1, to: -1, k: '', f: null, until: 0, next: 0, day: -1, met: new Map(), told: new Set(), q: [] });
  M.q.push({ i, to: s.playerIdx, text, t: s.tick + dt }); if (M.q.length > 8) M.q.splice(0, M.q.length - 8);
  s.events.push({ t: 'npc_say', idx: i, text, tick: s.tick });
}
function practiceLine(t) {
  return { smith: 'Je bats un peu de fer, pour garder la main.', fisher: 'Je tends une ligne. Le soir, ça mord.', herbalist: 'Je trie ce que j\'ai cueilli en route.', priest: 'Je dis la prière du soir, comme au temple.',
    innkeeper: 'Je m\'occupe de la soupe. Personne ne la fera mieux.', farmer: 'J\'ai regardé la terre d\'ici. Elle est bonne.', logger: 'Je fends le bois pour la nuit.',
    merchant: 'Je compte ce qu\'on a. Il faut toujours savoir ce qu\'on a.' }[t] || 'Je reprends un peu mon ancien ouvrage, le temps d\'une veillée.';
}
function missLine(s, i, t, kin) {
  const w = workOf(t), h = hash2D(i, s.day, s.seed | 0) >>> 0;
  if (kin && h & 1) return 'Je pense aux miens. Ils doivent se demander si je suis encore en vie.';
  return [`Tu sais ce qui me manque ? ${w[0].toUpperCase() + w.slice(1)}.`, `Des fois je me demande qui s'occupe de ${w}.`, `Je n'ai pas tenu un outil de mon métier depuis des jours. Ça me ronge.`][h % 3];
}

// La question que pose la recrue au héros (asks.ASK_SRC) : code 11.
export function mateAsk(s, i) {
  const e = s.ext[i]; if (!e || !e.follow || !e.pf || e.pf[2] < PAST.ask) return null;
  const t = TK[e.pf[0]], w = workOf(t), kin = kinOf(s, i).some((j) => getNpc(s, j, P).bitFlags & FL.ALIVE);
  return { t: 'mate_past', id: qid(11, s.day >> 3), w: 3 + e.pf[2] / 40,
    line: `Je pense souvent à ${w}. ${s.day - e.pf[1]} jours que je t'ai suivi${fem(s, i) ? 'e' : ''}… Tu crois que j'ai bien fait ?`,
    ans: [['work', 'Exerce ton métier le soir, au camp. On s\'arrêtera pour ça.'], ...(kin ? [['visit', 'Va voir les tiens. Je t\'attends.']] : []), ['home', 'Rentre, si ton cœur le dit. Merci pour tout.'], ['road', 'Tu as choisi la route. Tiens-t\'y.']],
    do: mateAnswer };
}
function mateAnswer(s, i, code) { // { text, op } : l'avis qu'il en garde passe par asks_do
  const e = s.ext[i]; if (!e || !e.pf) return { text: 'Hm.' };
  if (code === 'work') { e.pf[2] = Math.max(0, e.pf[2] - 20); return { text: 'Merci. Ça compte, pour moi.', op: 6 }; }
  if (code === 'visit') { e.pf[2] = Math.max(0, e.pf[2] - PAST.home); e.follow = 0; e.order = null; civil(s, i); return { text: 'Je vais embrasser les miens. Viens me rechercher, je serai là.', op: 8 }; } // e.hired reste : « Reviens avec moi » le reprend sans payer
  if (code === 'home') { remember(s, 'kept', s.playerIdx, i, { noWit: 1, w: 3 }); quitHome(s, i, e); return { text: 'Tu es quelqu\'un de bien. Si tu passes par chez moi, ma porte est ouverte.', op: 25 }; }
  e.pf[2] = Math.min(100, e.pf[2] + 10); return { text: 'Si tu le dis…', op: -10 };
}
function quitHome(s, i, e) { e.follow = 0; e.hired = 0; e.order = null; civil(s, i); delete e.pf; }
function civil(s, i) { const n = getNpc(s, i, N); setNpc(s, i, { faction: 1, bitFlags: n.bitFlags | FL.CIVIL }); } // il reprend sa vie au bourg
