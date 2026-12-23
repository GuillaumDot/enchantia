// www/src/barter_life.js — Les échanges entre habitants, branchés sur le monde (pur, 0 DOM/Three/aléa) : deux voisins qui se croisent
// règlent d'abord ce qu'ils se doivent, échangent ce que l'un a de trop et que l'autre cherche (barter.js), sinon se passent un tuyau
// utile (barter_tips.js), sinon causent comme avant (npc_cross.js). L'aube distribue la part de chaque métier, le soir la range
// (barter_day.js), et chacun va chez l'autre ou au marché de sa propre initiative (barter_goals.js).
import { transientOf, worldOf } from './climate.js';
import { stepEconomyDay, townOf } from './economy.js';
import { chooseGoal } from './mind_goals.js';
import { mindLine } from './mind.js';
import { cross } from './npc_cross.js';
import { dealOf, loansOf, stepLoansDay } from './barter.js';
import { shareOf } from './barter_need.js';
import { observe, tipBetween, installTips } from './barter_tips.js';
import { setAside, handOut, stowEvening, PART } from './barter_day.js';
import { settle, giveLoan, installBarterGoals } from './barter_goals.js';
import { tipLines } from './barter_lines.js';
import { installRefusals, spurn } from './refuse_life.js';
import { installStallHero } from './stall_hero.js';
import { installStalls, stepStalls } from './stall_life.js'; import { stallsOf } from './stall_site.js';

export const LIFE = Object.freeze({ tip: 240, no: 480 }); // minutes entre deux tuyaux d'une même bouche, entre deux refus essuyés
const last = (s) => { const T = transientOf(s); return T.bt || (T.bt = new Map()); };
const wait = (s, key, min) => { const M = last(s), now = s.day * 1440 + (s.minute | 0), t = M.get(key); if (t !== undefined && now - t < min) return true; M.set(key, now); return false; };

// Crochet npc_cross.cross.first : a et b se croisent. Rend 1 si quelque chose a changé de mains, d'avis ou de tête (la causerie attendra).
export function meetDeal(s, a, b, h = 0) {
  for (const [i, j] of [[a, b], [b, a]]) for (const r of loansOf(s, i)) if (r[0] === j && s.day - r[4] >= 2 && giveLoan(s, i, r)) return 1; // il tombe sur son prêteur
  const d = dealOf(s, a, b);
  if (d && !((d.v === 'no' || d.v === 'dear') && wait(s, 'n' + d.y, LIFE.no))) { const ok = settle(s, d, h); observe(s, a, b); observe(s, b, a); if (ok || d.v === 'no' || d.v === 'dear') return 1; }
  let tip = null; for (const [i, j] of [[a, b], [b, a]]) if (!tip && !quiet(s, i)) { tip = tipBetween(s, i, j, h); if (tip) wait(s, 't' + i, 0); }
  observe(s, a, b); observe(s, b, a); // chacun a vu ce que l'autre portait
  if (!tip) return spurn(s, a, b, h); // une offre, un tuyau dont l'autre n'a que faire : il le dit (refuse_life.js)
  const x = tipLines(s, tip, h); cross.say(s, x.a, x.b, { k: 'tip', line: x.line, reply: x.reply }, h); s.events.push({ t: 'tip', a: tip.a, b: tip.b, k: tip.kind, key: tip.k, j: tip.j ?? -1, tick: s.tick });
  return 1;
}
const quiet = (s, i) => { const t = last(s).get('t' + i); return t !== undefined && s.day * 1440 + (s.minute | 0) - t < LIFE.tip; };

// À chaque minute (sim_core.simTick) : rien, sauf à l'aube (les parts), le soir (on range) et au changement de jour (les prêts).
export function stepBarter(s, clk) {
  if (!clk) return 0; stepStalls(s);
  const T = transientOf(s), now = s.day * 3 + (s.minute >= PART.dusk * 60 ? 2 : s.minute >= PART.wake * 60 ? 1 : 0); let c = 0;
  for (let p = Math.max(now - 5, (T.bp ?? now) + 1); p <= now; p++) { // le sommeil du héros saute des heures d'un coup : ce qui a été sauté se rattrape, dans l'ordre
    if (p % 3 === 2) stowEvening(s); else if (p % 3 === 0) { stepLoansDay(s); const M = last(s), t0 = s.day * 1440; for (const [k, t] of M) if (t0 - t > 1440) M.delete(k); }
  }
  if (T.bp === undefined) { // monde neuf, ou partie reprise
    const W = worldOf(s), first = s.day === 1 && s.minute < 9 * 60 && !W.pt; // w.pt : la part de la veille du premier matin, donnée une seule fois
    if (!T.due && (first || now % 3 === 0)) { W.pt = 1; for (const id of stallsOf.towns()) { const t = townOf(s, id); if (t) setAside(s, id, t); } } else if (now % 3 === 1 && !(T.due && T.due.length)) handOut.recall(s);
  }
  T.bp = now; if (now % 3 === 1 && T.due && T.due.length) c = handOut(s); // dès l'aube, ou plus tard si la nuit du bourg se rattrape au réveil
  return c;
}

// Une fois par monde (sim_core.installSim, après installViews et installBoss) : crochets idempotents.
export function installBarter(s) {
  stepEconomyDay.share = setAside; installTips(); installBarterGoals(mindLine); installStalls(mindLine); installRefusals(); installStallHero();
  chooseGoal.keep = (st, i, k) => shareOf(st, i)[k] > 0 || shareOf.got(st, i, k) > 0 || !!((st.ext[i] || {}).ln || []).some((r) => r[2] === k); // sa part du jour et ce qu'on lui a prêté ne vont pas à l'étal
  if (!cross.first.includes(meetDeal)) cross.first.unshift(meetDeal);
  return s;
}
