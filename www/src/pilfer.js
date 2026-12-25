// www/src/pilfer.js — Dérober (pur, 0 DOM ni aléa) : qui vole, à qui, quoi, et si cela se voit. Personne ne vole par hasard : on y vient
// par la faim, la misère, une âme noire, un tempérament rusé ou avide ; la loi du bourg, une condamnation, un bon cœur en détournent.
// Le voleur choisit sa victime (bourse pleine, tête ailleurs, un verre de trop, pas de garde alentour, ni parent ni ami), se place dans
// son dos et attend que nul ne regarde. Être senti ou vu est affaire de forces (perceive), comme pour le héros ; la foule couvre un peu.
// Le héros est une bourse comme une autre : rarement, une petite part, et l'argent reste sur le voleur. Suite (cri, poursuite, justice) :
// pilfer_run.js. Transitoire : s.wt.pfd (vols du jour par bourg), s.wt.pfh (jour du dernier vol au héros).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js'; import { realX } from './fold.js';
import { transientOf } from './climate.js';
import { traitsOf } from './hero_traits.js';
import { soulOf, sway } from './soul.js';
import { lawOf } from './laws.js';
import { npcRole } from './npc_look.js';
import { tradeOf } from './livelihood.js';
import { affOf } from './mind_will.js';
import { itemInfo } from './inventory.js';
import { attnOf, noticed, sneak } from './perceive.js';
import { eyesOn, isWary } from './stealth.js';
import { roomAt } from './interiors.js';
import { sides, sightGap } from './cover.js';
import { gainXp, discLevel, D } from './disciplines.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {}, G = {};
// min : tentation à partir de laquelle on regarde les bourses ; act : ce qu'il faut de tentation et d'occasion pour passer à l'acte ; rest : jours
// entre deux vols du même (sauf s'il a faim) ; reach : cases où l'on cherche une bourse ; purse : la moindre bourse qui vaille ;
// part, most : part de la bourse prise (%), au plus ; hero : [bourse au moins, part % min, max, au plus, jours entre deux] ; day : vols par bourg et par jour
export const PILFER = Object.freeze({ min: 24, act: 40, rest: 3, reach: 26, purse: 12, part: [15, 35], most: 40, hero: [25, 5, 12, 60, 3], day: 3, crowd: 5 });
const TEMPER = { sly: 18, greedy: 16, bold: 4, hot: 2, curious: 2, loyal: -20, pious: -25, gentle: -15, proud: -8, stoic: -4 };
const ORIGIN = { orphan: 10, deserter: 6, bastard: 3, peddler: 3, novice: -10, pilgrim: -8 };
const ROLE = { beggar: 8, merchant: -10, priest: -80, guard: -80, mayor: -80, king: -200, consort: -200, prince: -200, child: -200 };
const FOOD = ['bread', 'cheese', 'roast', 'fish', 'egg', 'turnip', 'honey', 'berries', 'milk'];
const cheb = (a, b) => Math.max(Math.abs(realX(a.gridX) - realX(b.gridX)), Math.abs(a.gridY - b.gridY));
const human = (n) => (n.bitFlags & (FL.ALIVE | FL.BEAST | FL.DEAD | FL.COMBAT | FL.PRISON)) === FL.ALIVE;

// Ce qui pousse i à voler, 0..100 (sous PILFER.min, il n'y songe pas ; au-dessus, l'occasion fait le larron).
export function temptOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}; if (!human(n) || (n.ageLife & 7) < 3 || e.follow || i === s.playerIdx) return 0;
  const role = npcRole(n, e), t = traitsOf(s, i), c = n.copper | 0, so = soulOf(s, i); let v = 20 + Math.min(ROLE[role] || 0, ROLE[tradeOf(s, i)] || 0) + (TEMPER[t.temper.k] || 0) + (ORIGIN[t.origin.k] || 0);
  v += c < 8 ? 18 : c < 20 ? 8 : c > 120 ? -15 : 0; if (n.hunger >= 150 && c < 4) v += n.hunger >= 190 ? 60 : 40; // le ventre vide et pas un sou
  v += so <= -60 ? 40 : so <= -20 ? 24 : so >= 40 ? -60 : so >= 20 ? -30 : 0;
  if (e.town !== undefined) { const L = lawOf(s, e.town, 'theft'); v += L ? -5 * L : 10; } // la loi du lieu : de la réprimande à la corde
  return Math.max(0, Math.min(100, v - ((e.fl | 0) * 18))); // déjà pris : il réfléchit à deux fois
}

function heroMark(s) { // le héros se laisse-t-il approcher ? une bourse qui vaut la peine, pas deux fois de suite
  const h = s.playerIdx; if (h < 0 || s.combat || (s.arrest && s.arrest.by >= 0)) return false;
  const n = getNpc(s, h, V), last = transientOf(s).pfh; return (n.bitFlags & (FL.ALIVE | FL.ASLEEP)) === FL.ALIVE && (n.copper | 0) >= PILFER.hero[0] && !(s.day - (last ?? -99) < PILFER.hero[4]);
}
// À qui i pourrait-il prendre quelque chose, et quoi ? -> { j, what: 'purse' | 'food', key?, sc } ou null.
export function markFor(s, i) {
  const me = getNpc(s, i, N), e = s.ext[i] || {}, hungry = me.hunger >= 150, x = realX(me.gridX), y = me.gridY, d = s.dv, L = [], guards = []; let best = null;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += 64) { // d'abord la distance, lue brute
    if (j === i || Math.abs(d.getInt16(b + 6, true) - y) > PILFER.reach || Math.abs(d.getInt16(b + 4, true) - x) > PILFER.reach) continue;
    const n = getNpc(s, j, V), q = s.ext[j] || {}; if (!human(n) || (s.rt && s.rt[j] && s.rt[j].in) || roomAt.apart(me.gridX, y, n.gridX, n.gridY)) continue;
    const r = npcRole(n, q); if (r === 'guard') guards.push([n.gridX, n.gridY]);
    if (j === s.playerIdx ? !heroMark(s) || (e.grp !== undefined && s.w && s.w.hb && s.w.hb[0] === e.grp) : n.bitFlags & (FL.HOSTILE | FL.ASLEEP) || (n.ageLife & 7) < 3 || q.follow || r === 'guard' || r === 'king') continue;
    L.push(j);
  }
  for (const j of L) {
    if (sides(s, i, j)) continue; const n = getNpc(s, j, V), q = s.ext[j] || {}, inv = q.inv || {}, c = n.copper | 0, food = hungry && j !== s.playerIdx ? FOOD.find((k) => inv[k] > 0 && itemInfo(k).kind === 'food') : '';
    if (c < PILFER.purse && !food) continue; const dist = cheb(me, n); if (dist > PILFER.reach) continue;
    let sc = (food ? 25 : 0) + Math.min(120, c) / 4 + (n.intox > 60 ? 12 : 0) - attnOf(s, j, q) * 6 - dist * 0.6 - (isWary(s, j) ? 15 : 0) - (traitsOf(s, j).temper.k === 'dreamy' ? -8 : 0);
    for (const g of guards) if (Math.max(Math.abs(g[0] - n.gridX), Math.abs(g[1] - n.gridY)) <= 7) sc -= 12;
    if (sc < 5 || (best && sc <= best.sc)) continue; const a = j === s.playerIdx ? 0 : affOf(s, i, j); if (a >= 25) continue; // on ne vole pas les siens
    sc -= a / 3; if (!best || sc > best.sc) best = { j, what: food ? 'food' : 'purse', key: food || '', sc };
  }
  return best;
}
// Encore un vol aujourd'hui dans ce bourg ? (le monde n'est pas un repaire) ; take : le compter.
export function roomFor(s, town, take = false) {
  const T = transientOf(s); if (!T.pfd || T.pfd.d !== s.day) T.pfd = { d: s.day, n: {} };
  const k = town ?? -1; if ((T.pfd.n[k] | 0) >= PILFER.day) return false; if (take) T.pfd.n[k] = (T.pfd.n[k] | 0) + 1; return true;
}

// La main dans la bourse : j sent-il la main de i ? qui d'autre voit le geste ? -> { felt, seen: [témoins] }. La foule serrée couvre un peu.
export function handSeen(s, i, j) {
  sneak(s, i, 30); const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, q = getNpc(s, j, V), z = q.bitFlags & FL.ASLEEP; let crowd = 0;
  for (let k = 0, b = 0; k < s.npcCount; k++, b += 64) if (k !== i && k !== j && Math.abs(s.dv.getInt16(b + 4, true) - x) <= 3 && Math.abs(s.dv.getInt16(b + 6, true) - y) <= 3 && getNpc(s, k, G).bitFlags & FL.ALIVE) crowd++;
  const skill = Math.floor(discLevel(s, i, D.TRAQUE) / 30) + (traitsOf(s, i).temper.k === 'sly' ? 1 : 0) + (crowd >= PILFER.crowd ? 1 : 0);
  const felt = !z && sightGap(s, j, i, x, y, (n.posture | 0) % 3) - skill >= 0, seen = eyesOn(s, i, j).filter((w) => !sides(s, i, w));
  if (j !== s.playerIdx && s.playerIdx >= 0) { const h = getNpc(s, s.playerIdx, G); if (h.bitFlags & FL.ALIVE && !(h.bitFlags & FL.ASLEEP) && cheb(h, n) <= 10 && noticed(s, s.playerIdx, i)) seen.hero = true; }
  if (j === s.playerIdx) for (let k = 0; k < s.npcCount; k++) if (s.ext[k] && s.ext[k].follow && !(getNpc(s, k, G).bitFlags & (FL.BEAST | FL.ASLEEP)) && cheb(G, n) <= 8 && noticed(s, k, i)) { seen.mate = k; break; } // un compagnon veille
  return { felt, seen };
}

// i prend à j : pièces ou denrée changent de poche. Rend { n (pièces), item, k (nombre) } ou null si la poche est vide.
export function lift(s, i, j, what, key = '') {
  const v = getNpc(s, j, V), c = v.copper | 0, me = s.ext[i] || (s.ext[i] = {}), q = s.ext[j] || {}, h = hash2D(i * 31 + j, s.day * 1440 + (s.minute | 0), s.seed | 0) >>> 0, H = PILFER.hero, hero = j === s.playerIdx;
  if (what === 'food' && q.inv && q.inv[key] > 0) { if (--q.inv[key] <= 0) delete q.inv[key]; const inv = me.inv || (me.inv = {}); inv[key] = (inv[key] | 0) + 1; return { n: 0, item: key, k: 1 }; }
  if (c < 3) return null; const [a, b] = hero ? [H[1], H[2]] : PILFER.part, n = Math.max(3, Math.min(hero ? H[3] : PILFER.most, Math.round(c * (a + h % (b - a + 1)) / 100)));
  setNpc(s, j, { copper: c - n }); setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) + n }); if (hero) transientOf(s).pfh = s.day;
  return { n, item: '', k: 0 };
}
// Rendre ce qui a été pris (la main lâche, le garde l'a rattrapé). Rend les pièces rendues.
lift.back = (s, i, j, L) => {
  if (!L) return 0; const e = s.ext[i] || {}, q = s.ext[j] || (s.ext[j] = {});
  if (L.item && e.inv && e.inv[L.item] > 0) { if (--e.inv[L.item] <= 0) delete e.inv[L.item]; const inv = q.inv || (q.inv = {}); inv[L.item] = (inv[L.item] | 0) + 1; }
  const c = Math.min(L.n, getNpc(s, i, N).copper | 0); if (c) { setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) - c }); setNpc(s, j, { copper: (getNpc(s, j, V).copper | 0) + c }); } return c;
};
// Ce que l'acte laisse en lui : son âme, son adresse.
export function stain(s, i, j, town) { sway(s, i, 'theft', { victim: j, town }); gainXp(s, i, D.TRAQUE, 4); }
