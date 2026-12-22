// www/src/mate_ask.js — Les recrues demandent (pur, 0 DOM/Three/aléa). Comme les compagnons de Final Fantasy XV ou de Baldur's Gate 3,
// celui qui te suit ne se tait pas quand il a besoin de toi : son sac est vide et il a faim, il tombe de sommeil, il gèle à l'arrêt sans
// feu, il a soif loin de toute eau, il saigne et n'a rien pour se panser, c'est l'heure du repas. Le pieux veut prier au coucher du
// soleil, le jovial raconter une histoire à la veillée, le rêveur te montrer les étoiles. Chacun à son seuil : le gourmand réclame tôt,
// le stoïque, le fier et le loyal tard ; l'orphelin connaît la faim, le marin la soif. La demande vit 90 minutes : il insiste une fois
// (30 min), puis il renonce à sa manière (le rusé se sert dans ton sac, le loyal endure, les autres boudent). Si le besoin passe avant
// (un repas partagé, un feu allumé), la demande tombe d'elle-même. Les réponses : mate_answer.js. État transitoire mateState(s).ask.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { mates } from './squad.js';
import { mateState, goOf, nearKind } from './mate_go.js';
import { kitOf, foodOf, needsCare } from './mate_care.js';
import { koNow } from './afflict.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion } from './npc_bonds.js'; import { sway, liegeOf } from './fealty.js';
import { fireNear } from './npc_wait.js'; import { hearthLit } from './hearth.js';
import { tradeOf } from './livelihood.js';
import { pastOf } from './mate_past.js';
import { useEnv } from './interact_env.js';
import { useItem, RAW_FOOD } from './inventory.js'; import { skinsIn, skinKey, SKIN } from './surv_items.js';
import { smallAt } from './small_life.js';
import { discLevel, D } from './disciplines.js';
import { COOKING_MATRIX } from './data_gear.js';
import { askSay, remindSay, sexed, GIVE_UP, HELP, REMIND } from './mate_ask_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const MASK = Object.freeze({ life: 90, remind: 30, gap: 15, again: 240, soon: 120, food: 150, sleep: 200, thirst: 170, cold: 130, meal: 90, water: 8, day: 1200 }); // minutes ; paliers des besoins ; cases
const SHIFT = { greedy: { food: -35 }, stoic: { food: 30, sleep: 20, thirst: 20, cold: 20 }, hardy: { sleep: 28, cold: 25 }, grim: { food: 20, cold: 10 }, loyal: { food: 25 }, proud: { food: 30, thirst: 15 },
  dreamy: { sleep: -15 }, wary: { cold: -20 }, hot: { food: -10, cold: -10 }, thrifty: { food: 10 } };
const ORI = { orphan: { food: 15 }, sailor: { thirst: -20 }, miner: { cold: 15 }, shepherd: { cold: 20 }, serf: { food: 10, sleep: 10 } };
const HELP_SELF = new Set(['sly', 'greedy', 'hot']), ENDURE = new Set(['loyal', 'stoic', 'hardy', 'proud', 'grim']), ONCE = new Set(['pray', 'tale', 'stars']);
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const clamp = (v, lo = 0, hi = 255) => (v < lo ? lo : v > hi ? hi : v);

// Le palier du besoin k pour i : son tempérament et son passé le déplacent.
export function limOf(s, i, k) { const T = traitsOf(s, i); return MASK[k] + ((SHIFT[T.temper.k] || {})[k] | 0) + ((ORI[T.origin.k] || {})[k] | 0); }
// Son ancien métier (mate_past.js), sinon ce qu'il fait au bourg.
export const jobOf = (s, i) => { const P0 = pastOf(s, i); return (P0 && P0.trade) || tradeOf(s, i); };
// La demande en cours de i : { k, t0, r, text } ou null.
export const askOf = (s, i) => { const M = s.wt && s.wt.mate; return (M && M.ask && M.ask[i]) || null; };

// Ce que j porte à manger (drink : à boire) : un plat (le plus léger), sinon une cueillette sans risque ; à boire, sinon sa gourde ; '' si rien.
export function bagOf(s, j, drink = false) {
  const v = (s.ext[j] && s.ext[j].inv) || {}; let best = '', bk = 1e9;
  for (const k in v) {
    if (!((v[k] | 0) > 0)) continue;
    const c = COOKING_MATRIX[k], r = !c && RAW_FOOD[k];
    if (c && !!c.drink === drink && (c.kcal | 0) < bk) { best = k; bk = c.kcal | 0; }
    else if (r && !r[2] && k !== 'rot' && (drink ? r[1] > r[0] : r[0] >= r[1]) && bk >= 1e8) { best = k; bk = 1e8; }
  }
  return best || (drink && skinsIn(v).water ? skinKey(SKIN.cap) : ''); // sinon l'eau de sa gourde (surv_items.js : une gorgée prêtée, la gourde reste à lui)
}

// Ce que son métier sait faire ici pour nourrir le groupe : 'hunt' (le chasseur, l'éclaireur, le braconnier, là où court le lièvre),
// 'fish' (une canne et de l'eau), 'gather' (serpe ou couteau, un buisson) ; de jour seulement.
export function canDo(s, i, k) {
  const n = getNpc(s, i, N), h = ((s.minute / 60) | 0) % 24, job = jobOf(s, i);
  if (h < 6 || h >= 20) return false;
  if (k === 'hunt') return (job === 'hunter' || job === 'scout' || traitsOf(s, i).origin.k === 'poacher' || discLevel(s, i, D.TRAQUE) >= 15) && smallAt(s, n.gridX, n.gridY).hare >= 0.15;
  if (k === 'fish') return useEnv.toolFor(s, i, 'fish') !== null && !!nearKind(s, n.gridX, n.gridY, 'water', 9);
  if (k === 'gather') return useEnv.toolFor(s, i, 'gather') !== null && !!nearKind(s, n.gridX, n.gridY, 'bush', 9);
  return false;
}
export const fetchOf = (s, i) => ['hunt', 'fish', 'gather'].find((k) => canDo(s, i, k)) || '';

// Ce que la réponse change : avis (ext.op), fidélité (fealty.sway : goût du tempérament, raison retenue, palier franchi), regret du
// métier (ext.pf[2], mate_past.js). Sans suzerain, l'octet loyalty bouge tel quel.
export function bump(s, i, o) {
  if (o.op) addOpinion(s, i, o.op);
  if (o.loy && !sway(s, i, o.loy, o.why || (o.loy > 0 ? 'helped' : 'denied')) && !liegeOf(s, i)) setNpc(s, i, { loyalty: clamp(getNpc(s, i, N).loyalty + o.loy) });
  const e = s.ext[i]; if (o.reg && e && e.pf) e.pf[2] = clamp(e.pf[2] + o.reg, 0, 100);
}
export const emit = (s, i, k, text, ph = 0) => { if (text) s.events.push({ t: 'mate_ask', idx: i, k, ph, text, tick: s.tick }); };

function ctx(s, p, w, list) {
  const h = ((s.minute / 60) | 0) % 24, me = s.playerIdx;
  return { halted: w ? w.m | 0 : 0, walk: !w || w.m < 2, hour: h, night: h >= 19 || h < 6, fire: !!(fireNear(s, p.gridX, p.gridY, 5) || (w && hearthLit.camp(s, w, 5))),
    food: !!bagOf(s, me), kit: !!kitOf(s, me) && !list.some((j) => kitOf(s, j)) };
}

// Le besoin qui le pousse à te parler maintenant ('' : rien), du plus pressant au plus doux.
function want(s, i, n, c) {
  const T = traitsOf(s, i), tk = T.temper.k, ok = T.origin.k, job = jobOf(s, i);
  if (needsCare(n) && !kitOf(s, i) && c.kit) return 'heal';
  if (n.thirst > limOf(s, i, 'thirst') && !bagOf(s, i, true) && !nearKind(s, n.gridX, n.gridY, 'water', MASK.water)) return 'drink';
  if (n.hunger > limOf(s, i, 'food') && !foodOf(s, i)) return 'food';
  if (n.fatigue > limOf(s, i, 'sleep') && (c.night || n.fatigue > limOf(s, i, 'sleep') + 30)) return 'sleep';
  if (!c.fire && ((c.halted >= 8 && (c.night || n.cold > limOf(s, i, 'cold'))) || n.cold > limOf(s, i, 'cold') + 40)) return 'fire';
  if (c.walk && (c.hour === 12 || c.hour === 19) && n.hunger > MASK.meal && (foodOf(s, i) || c.food)) return 'meal';
  if (c.halted >= 8 && c.hour === 18 && (tk === 'pious' || ok === 'pilgrim' || ok === 'novice' || job === 'priest')) return 'pray';
  if (c.halted >= 20 && c.hour >= 19 && c.hour < 23 && (tk === 'jovial' || ok === 'jester' || job === 'innkeeper')) return 'tale';
  if (c.halted >= 10 && c.hour >= 20 && c.hour < 24 && (s.weather | 0) === 0 && tk === 'dreamy') return 'stars';
  return '';
}

// Le besoin est-il toujours là ? (sinon la demande tombe d'elle-même)
function still(s, i, n, q, c) {
  switch (q.k) {
    case 'heal': return needsCare(n) && !kitOf(s, i);
    case 'drink': return n.thirst > limOf(s, i, 'thirst') - 40 && !bagOf(s, i, true);
    case 'food': return n.hunger > limOf(s, i, 'food') - 30 && !foodOf(s, i);
    case 'sleep': return n.fatigue > limOf(s, i, 'sleep') - 40 && !(n.bitFlags & FL.ASLEEP);
    case 'fire': return !c.fire;
    case 'meal': return n.hunger > MASK.meal - 30 && clock(s) - q.t0 < 60;
    default: return c.halted >= 2; // prière, histoire, étoiles : seulement à l'arrêt
  }
}

// i demande k (aussi appelé par mate_care quand son sac est vide : stepMateCare.ask). Rend vrai si la demande part.
export function raise(s, i, k, now = clock(s)) {
  const M = mateState(s), A = M.ask || (M.ask = {}); if (A[i]) return false;
  const help = k === 'food' ? HELP[fetchOf(s, i)] || '' : '', text = askSay(s, i, k, help);
  A[i] = { k, t0: now, r: 0, text }; M.askT = now;
  if (k === 'food') M.said[i] = now; // mate_care ne redemande pas un morceau par-dessus
  emit(s, i, k, text, 0);
  return true;
}
// La demande est close : réponse, besoin passé ou abandon ; again : minutes avant de redemander la même chose.
export function close(s, i, again) {
  const M = mateState(s), q = M.ask && M.ask[i]; if (!q) return null;
  delete M.ask[i]; (M.acd || (M.acd = {}))[i + ':' + q.k] = clock(s) + (ONCE.has(q.k) ? MASK.day : again ?? MASK.again);
  return q;
}

function giveUp(s, i, q, n) { // personne n'a répondu
  const tk = traitsOf(s, i).temper.k, me = s.playerIdx, f = q.k === 'food' ? bagOf(s, me) : '';
  if (q.k === 'food' && f && HELP_SELF.has(tk)) { // le rusé, le gourmand, le sanguin se servent
    const a = s.ext[me].inv, b = s.ext[i].inv || (s.ext[i].inv = {}); a[f]--; if (!a[f]) delete a[f]; b[f] = (b[f] | 0) + 1; useItem(s, i, f);
    s.events.push({ t: 'mate_took', idx: i, key: f, tick: s.tick }); emit(s, i, q.k, sexed(s, i, GIVE_UP.help), 2); return;
  }
  const hard = !ENDURE.has(tk);
  if (q.k === 'food') { emit(s, i, q.k, hard ? GIVE_UP.sulk : GIVE_UP.endure, 2); bump(s, i, hard ? { op: -4, loy: -4, reg: 4 } : { reg: 2 }); return; }
  if (GIVE_UP[q.k]) { emit(s, i, q.k, ENDURE.has(tk) ? GIVE_UP.endure : GIVE_UP[q.k], 2); bump(s, i, ENDURE.has(tk) ? { reg: 1 } : { op: -2, reg: 2 }); }
  else if (q.k === 'pray' && tk === 'pious') bump(s, i, { op: -1 });
}

// Une minute de jeu (sim_core.simTick, clk) : les demandes en cours (besoin passé, rappel, abandon), puis au plus une nouvelle par quart
// d'heure pour toute l'escouade. Rend le nombre de répliques.
// Le somme du jour (mate_answer « Dors un peu, je veille ») : il se réveille reposé, au bout d'1 h 30, au combat, ou si tu t'en vas.
function wakeNaps(s, M, now) {
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null;
  for (const key in M.nap) {
    const i = +key, [t, x, y] = M.nap[key], n = getNpc(s, i, N), w = s.wt && s.wt.wait;
    if (now < t && !s.combat && p && Math.max(Math.abs(p.gridX - x), Math.abs(p.gridY - y)) <= 1 && n.fatigue >= 30 && n.bitFlags & FL.ALIVE) continue;
    delete M.nap[key]; if (n.bitFlags & FL.ASLEEP && !(w && w.slept && w.slept[i]) && !koNow(s, i)) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP });
  }
}
export function stepMateAsk(s, clk) {
  if (!clk) return 0;
  const M0 = s.wt && s.wt.mate, w0 = s.wt && s.wt.wait; if (M0 && M0.nap) wakeNaps(s, M0, clock(s));
  if (w0 && !w0.m && w0.first !== undefined) delete w0.first; // le héros repart : le tour de garde promis ne tient plus
  if (s.combat || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P); if (!(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP) return 0;
  const M = mateState(s), A = M.ask || (M.ask = {}), C = M.acd || (M.acd = {}), now = clock(s), w = s.wt && s.wt.wait;
  const list = mates(s).filter((i) => !(getNpc(s, i, N).bitFlags & FL.BEAST));
  for (const k in A) if (!list.includes(+k)) delete A[k];
  if (!list.length) return 0;
  const c = ctx(s, p, w, list); let k = 0;
  for (const i of list) {
    const q = A[i], n = getNpc(s, i, N);
    if (!q) { if (now - (M.said[i] ?? -9) <= 1 && !((C[i + ':food'] | 0) > now) && n.hunger > limOf(s, i, 'food') - 30 && !foodOf(s, i)) A[i] = { k: 'food', t0: now, r: 0, text: askSay(s, i, 'food') }; continue; } // mate_care vient de réclamer : la demande s'ouvre
    if (!still(s, i, n, q, c)) { close(s, i, MASK.soon); if (q.k === 'fire') emit(s, i, 'fire', sexed(s, i, 'Ah, un feu. Merci.'), 3); continue; }
    if (!q.r && now - q.t0 >= MASK.remind && !(n.bitFlags & FL.ASLEEP) && REMIND[q.k]) { q.r = 1; q.text = remindSay(s, i, q.k); emit(s, i, q.k, q.text, 1); k++; }
    else if (now - q.t0 >= MASK.life) { close(s, i, MASK.soon); giveUp(s, i, q, n); k++; }
  }
  if (now - (M.askT ?? -1e9) < MASK.gap) return k;
  for (let j = 0; j < list.length; j++) {
    const i = list[(now + j) % list.length], n = getNpc(s, i, N), e = s.ext[i];
    if (A[i] || n.bitFlags & (FL.ASLEEP | FL.COMBAT) || koNow(s, i) || goOf(s, i) || e.order === 'ride') continue;
    const kd = want(s, i, n, c); if (!kd || (C[i + ':' + kd] | 0) > now) continue;
    if (raise(s, i, kd, now)) return k + 1;
  }
  return k;
}
