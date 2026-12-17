// www/src/reserve.js — Ce qu'un habitant consent à dire, et à qui (pur, 0 DOM/Three/aléa). Personne ne se livre par hasard : chacun
// pèse ce qu'il risque (ses secrets : brigand, assassin, agent des Écorcheurs, déserteur, braconnier, serf en fuite, bâtard, un tort
// commis), ce qui lui fait mal (un deuil), ce que son métier lui interdit (le guet ne dit pas ses rondes, le prêtre tait les confidences),
// contre ce qu'il accorde à celui qui demande : son caractère, la confiance (opinion, jours de causerie, les siens, un allié juré), la
// peur (lame au clair, sang, sombre renommée, recherché ici, plus fort que lui : le timide lâche tout, le rusé ment, le brave se ferme),
// une tête cachée sous la capuche. Verdict par sujet : 'tell' (il dit), 'dodge' (il élude : on peut insister), 'lie' (il ment : un nom
// d'emprunt, une fausse vie), 'deny' (il refuse). Même règle entre habitants (by = un autre PNJ). État du jour transitoire s._rs
// (Map : bonus gagné, refus, mensonges flairés) ; sauvé : ext.ka (le héros a entendu un nom d'emprunt : 1 sobriquet, 2 faux prénom).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { opinionOf } from './npc_bonds.js';
import { storyOf } from './npc_story.js';
import { knowOf } from './kin_know.js';
import { plotRole } from './unrest.js';
import { recOf, sideOfRec } from './nemesis.js';
import { viewOf } from './wanted.js';
import { brandishing } from './wield.js';
import { duesOf } from './justice.js';
import { epithetOf } from './renown.js';
import { rankOf } from './knack.js';
import { asnOf } from './assassins.js';
import { remember } from './memo.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
// Sujets : ce qu'on demande. base = ce qu'il en coûte d'en parler à un inconnu ordinaire.
export const TOPIC = Object.freeze({ name: 0, home: 0, before: 1, trade: 0, kin: 1, past: 1, goal: 0, others: 1, post: 2, news: 0, gain: 1 }); // others : ce qu'on sait des gens ; news : ce qui court ; gain : ce qu'on gagne
export const BIT = Object.freeze(Object.fromEntries(Object.keys(TOPIC).map((t, k) => [t, 1 << k]))); // un bit par sujet (ce qu'il a tu, travesti, ce qu'on a senti)
export const RSV = Object.freeze({ dodge: -2, kin: 20, talks: 3, fearOpen: 3, give: 2, coin: 5, scare: 6, press: 1, day: 3 }); // dodge : marge la plus basse où il élude encore
const OPEN = { jovial: 3, gentle: 2, curious: 2, dreamy: 2, pious: 1, loyal: 1, bold: 1, greedy: 1, hardy: 0, stoic: 0, thrifty: 0, hot: -1, proud: -1, sly: -1, grim: -2, wary: -3 };
const ROLE = { merchant: 1, beggar: 1, priest: 1, child: -1, scout: -1 }; // le garde se nomme (on le connaît au bourg) ; il tait ses rondes (secretsOf)
const SHOWN = new Set(['smith', 'guard', 'priest', 'merchant']); // un métier qui se voit (tenue, forge, étal, temple) ne se tait pas
const BRAVE = /^(bold|hot|proud)$/, SHARP = /^(wary|sly)$/, OUT = new Set(['bandit', 'raider_bow', 'cultist', 'warlord']);
const E0 = {};
const st = (s) => s._rs || (s._rs = new Map());
const tm = (s, i) => traitsOf(s, i).temper.k;

// L'état du jour de i face au héros : { day, d (bonus gagné), no (sujets refusés), lie (sujets où il a menti), seen (mensonges flairés), tried }.
export function rsvOf(s, i) {
  const S = st(s); let R = S.get(i);
  if (!R || R.day !== s.day) S.set(i, (R = { day: s.day, d: 0, no: 0, lie: 0, seen: 0, tried: 0 }));
  return R;
}

// Les secrets de i : { w: { sujet: poids }, k: { sujet: raison }, lie: { sujet: 1 }, alias: 0 | 1 sobriquet | 2 faux prénom, guile }.
export function secretsOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || E0, role = npcRole(n, e), story = storyOf(s, i), w = {}, k = {}, lie = {}, out = { w, k, lie, alias: 0, guile: 1 };
  const add = (t, v, why, lies) => { if (v > (w[t] | 0)) { w[t] = v; k[t] = why; } if (lies) lie[t] = 1; };
  if (!story) return out;
  if (OUT.has(role)) { add('name', 5, 'outlaw', 1); add('home', 4, 'outlaw', 1); add('goal', 3, 'outlaw'); add('others', 2, 'outlaw'); out.alias = 1; out.guile += 1; }
  if (e.asn) { const job = asnOf(s).c.some((c) => c[0] === i); add('goal', job ? 9 : 5, 'asn', 1); add('before', 3, 'asn', 1); add('others', 3, 'asn'); out.guile += e.asn | 0; }
  const pr = plotRole(s, i);
  if (pr === 'agent') { add('goal', 6, 'agent', 1); add('others', 3, 'agent'); out.guile += 1; }
  else if (pr === 'lead' || pr === 'pretender') { add('goal', 5, 'plot'); add('others', 2, 'plot'); }
  const des = story.marks.some((m) => m.how === 'deserted');
  if (story.before === 'deserter') { add('before', 4, 'deserter', des); add('past', des ? 4 : 2, 'deserter'); if (des) { add('name', 3, 'deserter', 1); out.alias = out.alias || 2; } }
  else if (story.before === 'poacher') add('before', 3, 'poacher');
  else if (story.before === 'serf') { add('before', 2, 'serf', 1); add('home', 2, 'serf', 1); }
  else if (story.before === 'bastard') add('before', 3, 'bastard'); // il dit son nom, pas de qui il est le sang
  if (s.w && s.w.mo && remember.wrongs(s, 64).some((x) => x[1] === i)) { add('past', 3, 'wrong'); add('goal', 2, 'wrong'); } // il a fait du tort à quelqu'un, et on s'en souvient
  if (e.spouse != null && !(getNpc(s, e.spouse, P).bitFlags & FL.ALIVE)) add('kin', 3, 'grief');
  if ((e.children || []).some((j) => !(getNpc(s, j, P).bitFlags & FL.ALIVE))) add('kin', 3, 'grief');
  if (story.marks.some((m) => m.how === 'lost' || m.how === 'ruined')) add('past', 2, 'grief');
  if (role === 'guard') { add('post', s.minute < 360 || s.minute >= 1260 ? 5 : 3, 'job'); add('others', 2, 'job'); }
  if (role === 'priest') add('others', 3, 'job'); // ce qu'on lui confie reste entre le dieu et lui
  if (role === 'merchant' && /^(thrifty|greedy|sly)$/.test(tm(s, i))) add('gain', 2, 'job'); // le métier se voit, le bénéfice se tait
  if (role === 'child') { add('name', 2, 'child'); add('home', 2, 'child'); add('kin', 2, 'child'); }
  if (tm(s, i) === 'sly') out.guile += 2; else if (tm(s, i) === 'wary') out.guile += 1;
  return out;
}

// Ce que i accorde à by (héros par défaut) : { v (ouverture), fear (0..8), soft (la peur le fait parler) }.
export function openOf(s, i, by = s.playerIdx) {
  const n = getNpc(s, i, N), e = s.ext[i] || E0, T = tm(s, i), me = s.playerIdx;
  let v = (OPEN[T] | 0) + (ROLE[npcRole(n, e)] | 0), fear = 0;
  if (by !== me) { // entre habitants : les siens, ceux qu'on connaît
    const eb = s.ext[by] || E0, kin = e.spouse === by || eb.spouse === i || e.kin === by || eb.kin === i || (e.parents || []).includes(by) || (eb.parents || []).includes(i);
    const same = (e.town !== undefined && e.town === eb.town) || (e.grp !== undefined && e.grp === eb.grp);
    return { v: v + (kin ? RSV.kin : same ? 3 : 0), fear: 0, soft: false };
  }
  if (knowOf.kin(s, i)) return { v: RSV.kin, fear: 0, soft: false }; // recrue, conjoint, enfant : on se dit tout
  const op = opinionOf(s, i), talks = (e.kw | 0) >> 2, side = sideOfRec(recOf(s, i));
  v += op >= 60 ? 4 : op >= 30 ? 3 : op >= 10 ? 1 : op <= -60 ? -5 : op <= -20 ? -2 : 0;
  v += Math.min(RSV.talks, talks) + side * 4 + rsvOf(s, i).d;
  const ep = epithetOf(s, me); if (ep) { if (ep.dark) fear += ep.rank; else v += ep.rank; } // héros du pays, ou fléau dont on parle
  const du = e.town !== undefined ? duesOf(s, e.town) : null; if (du && du.lvl >= 2) { v -= 1; fear += du.lvl; }
  const vw = viewOf(s, i, me, true); if (vw.hood || vw.helm) v -= 1; // on ne se livre pas à une tête cachée
  if (brandishing(s, me)) { v -= 1; fear += 2; }
  const p = getNpc(s, me, P); if (p.level >= n.level + 3) fear += 1; if (p.level >= n.level + 6) fear += 1;
  if (side < 0) fear += 2;
  const soft = !BRAVE.test(T) && !SHARP.test(T);
  if (fear) v += soft ? fear >> 1 : SHARP.test(T) ? -(fear >> 1) : 0; // le timide lâche tout, le rusé se ferme, le brave n'en a cure
  return { v, fear, soft };
}

// Le verdict de i sur un sujet demandé par by : { v: 'tell'|'dodge'|'lie'|'deny', k (raison), m (marge), fear }.
export function tellOf(s, i, topic, by = s.playerIdx) {
  if (i < 0 || i === by) return { v: 'tell', k: '', m: 9, fear: 0 };
  const S = secretsOf(s, i), O = openOf(s, i, by), base = TOPIC[topic] | 0, sec = S.w[topic] | 0;
  if (topic === 'trade' && !sec && SHOWN.has(npcRole(getNpc(s, i, N), s.ext[i]))) return { v: 'tell', k: '', m: 0, fear: 0 };
  const hood = by === s.playerIdx && topic === 'name' && SHARP.test(tm(s, i)) && viewOf(s, i, by, true).hood ? 1 : 0;
  const m = O.v - base - sec - hood, k = sec ? S.k[topic] : hood ? 'hood' : O.fear >= 3 && !O.soft ? 'fear' : 'shy';
  if (m >= 0) return { v: 'tell', k: O.fear >= RSV.fearOpen && O.soft && sec ? 'fear' : '', m, fear: O.fear };
  if (S.lie[topic]) return { v: 'lie', k, m, fear: O.fear };
  return { v: m >= RSV.dodge ? 'dodge' : 'deny', k, m, fear: O.fear };
}

// Le flair du héros face à la ruse d'un menteur : il sent le mensonge si son flair atteint la ruse de l'autre.
export function insightOf(s, i, by = s.playerIdx) {
  return rankOf(s, by, 'haggle') + (/^(curious|wary|sly)$/.test(tm(s, by)) ? 1 : 0) + Math.min(2, knowOf(s, i)); // beau parleur, œil vif, on le connaît
}
export const smells = (s, i, by = s.playerIdx) => insightOf(s, i, by) >= secretsOf(s, i).guile;

// Ce que i dirait sur la liste de sujets : { sujet: verdict } (fiche, tests).
export const veilOf = (s, i, topics = Object.keys(TOPIC), by = s.playerIdx) => Object.fromEntries(topics.map((t) => [t, tellOf(s, i, t, by)]));
