// www/src/mate_bed.js — Dormir parce que le héros l'a dit (pur, 0 DOM/Three/aléa). « Va dormir » : il va s'allonger près du feu s'il y en a un
// à quelques pas, sinon là où il est, et il dort jusqu'à être reposé (la nuit : jusqu'à l'aube). Les pas du héros autour de lui, le bois qu'on
// ramasse, l'horaire de son métier ne le réveillent plus. Ce qui le lève : un ordre, le combat, un ennemi tout près, le héros qui s'en va pour de
// bon, le froid, la soif ou la faim qui deviennent un danger ; et il dit pourquoi. Qui saigne se panse d'abord, sinon il refuse de s'endormir.
// État transitoire mateState(s).nap[i] = { end, least, go } (lu par interact_beast, npc_wait, npc_camp, squad), jamais sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { koNow } from './afflict.js';
import { hearthLit } from './hearth.js';
import { mateState, sendOn, goOf } from './mate_go.js';
import { kitFor, dress } from './mate_heal.js';
import { foeNear } from './mate_watch.js';
import { orderSay } from './mate_order_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const BED = Object.freeze({ fire: 7, least: 60, day: 480, doze: 240, rested: 20, dozed: 70, away: 26, foe: 6, start: 4, dawn: 360, dusk: 19 * 60, harm: 240, cold: 210, woke: 120 }); // cases ; minutes ; minutes ; minutes ; fatigue ; fatigue ; cases ; cases ; cases ; h ; h ; paliers ; minutes
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
const night = (s) => s.minute >= BED.dusk || s.minute < BED.dawn - BED.least;
const beast = (n) => (n.bitFlags & FL.BEAST) !== 0;

// Le sommeil commandé de i : { end, least, go } ou null.
export const bedOf = (s, i) => { const M = s.wt && s.wt.mate; return (M && M.nap && M.nap[i]) || null; };

function lie(s, i, b) { // il s'allonge
  delete b.go; const n = getNpc(s, i, N); if (koNow(s, i)) return;
  setNpc(s, i, { bitFlags: n.bitFlags | FL.ASLEEP, posture: 0 }); s.events.push({ t: 'mate_bed', idx: i, tick: s.tick });
}

// Pourquoi i ne peut pas dormir ici : clé de réplique (mate_order_lines), ou ''.
bedOf.why = (s, i) => {
  const n = getNpc(s, i, N); if (s.combat) return 'fight'; if (foeNear(s, n.gridX, n.gridY, BED.foe) >= 0) return 'sleep_foe';
  if (n.thirst >= BED.harm || n.hunger >= BED.harm) return 'up_need'; if (n.cold >= BED.cold && !hearthLit.at(s, n.gridX, n.gridY, BED.fire)) return 'up_cold';
  return n.injuryFlags & 32 && !kitFor(s, i, i) ? 'sleep_bleed' : '';
};

// « Va dormir » (doze : « Dors un peu, je veille », quelques heures au plus). Rend { ok, text } ; j : son rang parmi ceux qui répondent.
export function bedDown(s, i, doze = false, j = 0) {
  const why = bedOf.why(s, i); if (why) return { ok: false, text: orderSay(s, i, why, j) };
  const M = mateState(s), n = getNpc(s, i, N), now = clock(s), tired = n.fatigue >= 60, dark = night(s);
  while (getNpc(s, i, N).injuryFlags & 32 && dress(s, i, i)); // la plaie d'abord
  sendOn.drop(s, i); if (M.woke) delete M.woke[i];
  const end = doze ? now + BED.doze : dark ? now + ((BED.dawn - (s.minute | 0) + 1440) % 1440) : now + BED.day, b = { end, least: now + BED.least, rest: doze ? BED.dozed : dark ? -1 : BED.rested };
  (M.nap || (M.nap = {}))[i] = b;
  const f = hearthLit.at(s, n.gridX, n.gridY, BED.fire), far = f ? cheb(n, f.x, f.y) : 0;
  if (far > 2 && sendOn(s, i, 'bed', f.x, f.y, { life: 8, act: (st, a) => { const q = bedOf(st, a); if (q) lie(st, a, q); return { ok: !!q }; } })) b.go = 1; else lie(s, i, b);
  return { ok: true, text: beast(n) ? '' : orderSay(s, i, f ? 'sleep_fire' : !dark && !tired ? 'sleep_day' : 'sleep', j) };
}

// i se lève : why = 'order' (le héros l'appelle), 'rest', 'far', 'foe', 'cold', 'need', 'fight' ; quiet : sans un mot. Rend vrai s'il dormait.
export function bedUp(s, i, why = 'order', quiet = false) {
  const M = s.wt && s.wt.mate, w = s.wt && s.wt.wait, b = bedOf(s, i), n = getNpc(s, i, N), was = !!(n.bitFlags & FL.ASLEEP);
  if (b) { delete M.nap[i]; if (b.go) sendOn.drop(s, i); } if (w && w.slept) delete w.slept[i];
  if (why === 'order') { const Q = mateState(s); (Q.woke || (Q.woke = {}))[i] = s.tick + BED.woke * 10; } // le tour de sommeil du camp (npc_camp.js) ne le recouche pas aussitôt
  if (!was || koNow(s, i)) return false;
  setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.events.push({ t: 'mate_up', idx: i, why, tick: s.tick });
  const text = quiet || beast(n) || why === 'fight' ? '' : orderSay(s, i, 'up_' + why); if (text) s.events.push({ t: 'mate_say', idx: i, k: 'up', text, tick: s.tick });
  return true;
}
// Le guetteur crie, le combat commence (npc_camp.wake) : tous debout, sans un mot de plus.
bedUp.all = (s, why) => { const M = s.wt && s.wt.mate; let k = 0; if (M && M.nap) for (const i in M.nap) if (bedUp(s, +i, why, true)) k++; return k; };

// Un pas de simulation (mate_ask.stepMateAsk) ; clk : une minute de jeu vient de passer. Rend le nombre de levés.
export function stepBeds(s, clk) {
  const M = s.wt && s.wt.mate; if (!M || !M.nap) return 0;
  if (s.combat) return bedUp.all(s, 'fight'); if (!clk || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P), now = clock(s); let k = 0;
  for (const key in M.nap) {
    const i = +key, b = M.nap[key], n = getNpc(s, i, N), e = s.ext[i];
    if (!(n.bitFlags & FL.ALIVE) || !e || !e.follow) { delete M.nap[key]; continue; }
    if (b.go) { if (!goOf(s, i)) lie(s, i, b); continue; } // arrivé, ou le chemin est coupé : il s'allonge là où il est
    if (!(n.bitFlags & FL.ASLEEP)) { delete M.nap[key]; continue; } // levé par le héros qui s'éveille (rest.js), ou réveillé de près (ui_greet.js)
    const why = foeNear(s, n.gridX, n.gridY, BED.start) >= 0 ? 'foe' : n.cold >= BED.cold ? 'cold' : n.thirst >= BED.harm || n.hunger >= BED.harm ? 'need'
      : e.order !== 'hold' && cheb(p, n.gridX, n.gridY) > BED.away ? 'far' : now >= b.end || (now >= b.least && n.fatigue <= b.rest) ? 'rest' : '';
    if (why && bedUp(s, i, why)) k++;
  }
  return k;
}
