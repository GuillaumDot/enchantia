// www/src/mate_heal.js — Le soin qui va jusqu'au bout (pur, 0 DOM/Three/aléa). « Soigne-toi », « Soigne-moi » : un bandage après l'autre, tant
// qu'il saigne, qu'une plaie est à nu ou qu'il lui manque plus d'un dixième de ses forces ; puis il dit que c'est fini, ou ce qui manque. Il
// puise dans son sac, puis, tant que c'est grave, dans celui du héros et des siens. Sans bandage : le lin se noue en bandage, deux poignées
// d'herbes font une compresse, et il va en cueillir s'il y a un buisson. Avant toute nuit, ceux qui saignent sont pansés (dress.all).
// État transitoire mateState(s).heal[i] = { d, n, t, pick } : i soigne d ; jamais sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { marksOf, bandageWound } from './wounds.js';
import { mates } from './squad.js';
import { mateState, sendOn, nearKind, goOf } from './mate_go.js';
import { tend, kitOf, needsCare } from './mate_care.js';
import { useEnv } from './interact_env.js';
import { roomAt } from './interiors.js';
import { orderSay } from './mate_order_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, T = {}, M0 = {};
export const HEAL = Object.freeze({ full: 0.9, gap: 2, reach: 10, herb: 2, press: 8, bush: 12, life: 90 }); // part de PV ; minutes entre deux soins ; cases ; poignées ; PV d'une compresse ; cases ; minutes
const bagOf = (s, i) => (s.ext[i] && s.ext[i].inv) || {};
const cheb = (a, b) => (roomAt.apart(a.gridX, a.gridY, b.gridX, b.gridY) ? 99 : Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)));
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const say = (s, i, k, j = 0) => { const text = orderSay(s, i, k, j); if (text) s.events.push({ t: 'mate_say', idx: i, k: 'heal', text, tick: s.tick }); };
const bleeds = (n) => (n.injuryFlags & 32) !== 0;

// Une plaie profonde encore à nu (wounds.js) : elle ne saigne plus, mais elle s'infecte.
export const openCut = (s, i) => { const m = marksOf(s.ext[i], M0); return m.cut.some((v, z) => v >= 2 && !m.band[z]); };
// A-t-il encore besoin de soins, maintenant qu'on s'en occupe ?
export const unwell = (s, i) => { const n = getNpc(s, i, T); return (n.bitFlags & FL.ALIVE) !== 0 && (n.hp < n.maxHp * HEAL.full || bleeds(n) || openCut(s, i)); };
const grave = (s, i) => needsCare(getNpc(s, i, T)) || openCut(s, i);

// Ce que i ferait servir pour panser, dans ce sac : 'bandage', 'flax' (il le noue), une préparation qui soigne, 'herb' (deux : une compresse), un garrot ; ''.
function pickIn(v, blood, bare = false) { // bare : il ne reste qu'une plaie à couvrir ; un remède qu'on boit n'y ferait rien
  if ((v.bandage | 0) > 0) return 'bandage'; if ((v.flax | 0) > 0) return 'flax'; if (bare) return (v.herb | 0) >= HEAL.herb ? 'herb' : '';
  for (const k in v) if ((v[k] | 0) > 0 && kitOf.heals(k) && (blood || !kitOf.clots(k))) return k;
  return (v.herb | 0) >= HEAL.herb ? 'herb' : blood && (v.tourniquet | 0) > 0 ? 'tourniquet' : '';
}
// De quoi soigner d, par la main de by : { from, key } (son sac, puis, si c'est grave, celui du patient, du héros et des siens à portée) ; null.
export function kitFor(s, by, d) {
  const n = getNpc(s, by, N), q = getNpc(s, d, P), blood = bleeds(q), full = !blood && q.hp >= q.maxHp * HEAL.full, sore = needsCare(q), own = pickIn(bagOf(s, by), blood, full); if (own) return { from: by, key: own };
  if (d !== by) { const k = pickIn(bagOf(s, d), blood, full); if (k) return { from: d, key: k }; }
  if (!grave(s, d)) return null;
  for (const j of [s.playerIdx, ...mates(s)]) { if (j === by || j === d || j < 0 || cheb(getNpc(s, j, P), n) > HEAL.reach) continue; const k = pickIn(bagOf(s, j), blood, !sore); if (k) return { from: j, key: k }; }
  return null;
}
const move = (a, b, k, q = 1) => { a[k] -= q; if (!a[k]) delete a[k]; if (b) b[k] = (b[k] | 0) + q; };

// Un soin, tout de suite, à portée de main : by panse d. Rend ce qui a servi, ou ''.
export function dress(s, by, d) {
  const q = kitFor(s, by, d); if (!q) return '';
  const e = s.ext[by], v = e.inv || (e.inv = {}), from = bagOf(s, q.from); let key = q.key;
  if (key === 'herb') { // la compresse : deux poignées d'herbes pressées sur la plaie
    const n = getNpc(s, d, T); if (by !== d && cheb(getNpc(s, by, N), n) > 1) return '';
    move(from, null, 'herb', HEAL.herb); bandageWound(s, d); setNpc(s, d, { hp: Math.min(n.maxHp, n.hp + HEAL.press), injuryFlags: n.injuryFlags & ~32 });
    s.events.push({ t: 'care', a: by, d, k: 'heal', tick: s.tick }, { t: 'mate_care', idx: by, d, key, tick: s.tick }); return key;
  }
  if (key === 'flax') { move(from, v, 'flax'); move(v, null, 'flax'); v.bandage = (v.bandage | 0) + 1; key = 'bandage'; } else if (q.from !== by) move(from, v, key);
  return tend(s, by, d, key) ? key : '';
}
// Avant de dormir (mate_watch.WARD) : quiconque saigne est pansé, par qui a de quoi. Rend le nombre de soins.
dress.all = (s, who) => {
  let k = 0;
  for (const d of who) for (let g = 0; g < 6 && getNpc(s, d, T).bitFlags & FL.ALIVE && bleeds(getNpc(s, d, T)) && !(getNpc(s, d, T).bitFlags & FL.BEAST); g++) {
    const q = kitFor(s, d, d); if (!q || !dress(s, d, d)) break; k++;
  }
  return k;
};

function pick(s, i, h) { // plus rien pour panser : il va cueillir des herbes. Rend vrai s'il part.
  if (h.pick >= 3 || useEnv.toolFor(s, i, 'gather') === null) return false;
  const n = getNpc(s, i, N), b = nearKind(s, n.gridX, n.gridY, 'bush', HEAL.bush, 'herb'); if (!b) return false;
  h.pick = (h.pick | 0) + 1; return sendOn(s, i, 'gather', b[0], b[1], { life: 30, leash: 20, line: h.n ? orderSay(s, i, 'heal_pick') : '' });
}

// « Soigne-toi » (d = i), « Soigne-moi » (d = le héros), « Occupe-toi de lui ». Rend { ok, text } ; j : son rang parmi ceux qui répondent.
export function askHeal(s, i, d = i, j = 0) {
  if (s.combat) return { ok: false, text: orderSay(s, i, 'fight', j) };
  if (!unwell(s, d)) return { ok: false, text: orderSay(s, i, d === i ? 'heal_fine' : 'heal_fine_hero', j) };
  const M = mateState(s), H = M.heal || (M.heal = {}), h = { d, n: 0, t: clock(s) - HEAL.gap, end: clock(s) + HEAL.life, pick: 0 };
  sendOn.drop(s, i);
  if (!kitFor(s, i, d)) { if (!pick(s, i, h)) return { ok: false, text: orderSay(s, i, 'heal_none', j) }; H[i] = h; return { ok: true, text: orderSay(s, i, 'heal_pick', j) }; }
  H[i] = h; return { ok: true, text: orderSay(s, i, d === i ? 'heal_go' : d === s.playerIdx ? 'heal_hero' : 'heal_mate', j) };
}
askHeal.of = (s, i) => { const M = s.wt && s.wt.mate; return (M && M.heal && M.heal[i]) || null; }; // le soin que i donne, ou null

// Une minute de jeu (mate_care.stepMateCare) : ceux qui soignent continuent. Rend le nombre de soins donnés.
export function stepHeal(s) {
  const M = s.wt && s.wt.mate; if (!M || !M.heal || s.combat) return 0;
  const now = clock(s); let k = 0;
  for (const key in M.heal) {
    const i = +key, h = M.heal[key], n = getNpc(s, i, N), e = s.ext[i], done = (w) => { delete M.heal[key]; if (w) say(s, i, w); };
    if (!(n.bitFlags & FL.ALIVE) || !e || !e.follow || !(getNpc(s, h.d, P).bitFlags & FL.ALIVE) || now > h.end) { done(''); continue; }
    if (n.bitFlags & FL.ASLEEP || goOf(s, i) || now - h.t < HEAL.gap) continue;
    if (!unwell(s, h.d)) { done(h.d === s.playerIdx ? 'heal_done_hero' : 'heal_done'); continue; }
    if (!kitFor(s, i, h.d)) { if (!pick(s, i, h)) done(h.n ? 'heal_out' : 'heal_none'); continue; }
    const give = (st, a) => { const ok = !!dress(st, a, h.d); if (ok) { h.n++; h.t = clock(st); (M.cared || (M.cared = {}))[h.d] = clock(st); } return { ok }; };
    if (h.d === i || cheb(getNpc(s, i, N), getNpc(s, h.d, P)) <= 1) { if (give(s, i).ok) k++; else done('heal_out'); } else { const p = getNpc(s, h.d, P); sendOn(s, i, 'tend', p.gridX, p.gridY, { d: h.d, life: 15, act: give }); h.t = now; }
  }
  return k;
}
