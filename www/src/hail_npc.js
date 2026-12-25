// www/src/hail_npc.js — Un brigand hèle un habitant près du héros (pur, 0 DOM/Three/aléa), avant stepReactions dans simTick. Une fois par
// seconde, chaque brigand éveillé et libre (ni au combat, ni calmé, ni déjà occupé du héros : threat.js) cherche une proie qu'il voit
// (perceive.noticed) à portée de voix : un habitant seul ou mal gardé qu'il juge bon à détrousser (judge.js : attack, ambush, stand).
// Un seul de la bande hèle ; les autres restent derrière lui (bandOf les compte). Puis : la sommation (« Halte ! Ta bourse ou ta vie ! »),
// il vient à deux pas, la victime répond (hail.npcAnswer) après un temps, il réagit (hail.reactTo, settle) ; s'il insiste, elle répond
// une seconde fois. Pendant l'échange, tous deux restent sur place : s.react[i] = { act: 'hail' } suspend la journée (npc_routine) et
// npc_react ne fait pas fuir la victime. Après : il s'en va ; elle rentre se remettre (shelter), ou se bat, ou fuit, et il la poursuit.
// Rouliers, cavaliers, voyageurs s'arrêtent le temps de l'échange (hail_road.js). Transitoire : s.hl (hail.js) ; rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { judge } from './judge.js';
import { noticed } from './perceive.js';
import { strike } from './eco_hunt.js';
import { isFighter, REACT } from './npc_react.js';
import { HAIL, hl, robber, demandOf, npcAnswer, reactTo, settle, answerLine, roll, guardsNear } from './hail.js';
import { callLine } from './hail_lines.js';
import { mounted, gallop, whips } from './hail_road.js';

const FL = MATH_CAPS.FLAGS, N = {}, Q = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
const WANT = { attack: 1, ambush: 1, stand: 1 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const free = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE;

// Peut-on héler v ? Tout humain éveillé qui marche (enfant, voyageur, roulier, cavalier), ni brigand, ni chez lui, ni déjà hélé aujourd'hui.
function prey(s, H, R, v) {
  if (v === s.playerIdx) return false;
  const q = getNpc(s, v, Q), e = s.ext[v] || {}, o = R[v], r = s.rt && s.rt[v];
  if (!free(q) || q.bitFlags & (FL.HOSTILE | FL.BEAST) || (q.ageLife & 7) < 1 || H.dn[v] === s.day || e.go) return false; // tout le monde, roulier, cavalier, enfant ; pas l'assassin qui se glisse
  if ((o && o.t > s.tick && o.act !== 'shelter') || (r && r.in) || (s.wd && s.wd.up && s.wd.up[v] !== undefined)) return false; // au combat, déjà hélé, chez lui, sur le rempart
  return true;
}

function begin(s, H, R, b, v, J) {
  const dem = demandOf(s, b, v, J.k), sur = J.k === 'ambush' && !noticed(s, v, b), until = s.tick + HAIL.hold;
  H.b[b] = { v, ph: 0, t: s.tick, dem, ans: '', n: 0, hp: getNpc(s, b, N).hp }; H.dn[v] = s.day;
  R[b] = { act: 'hail', tg: v, t: until }; R[v] = { act: 'hail', tg: b, t: until };
  s.events.push({ t: 'hail', k: 'call', a: b, d: v, dem: dem.k, c: dem.c, f: dem.f, sur: sur ? 1 : 0, line: callLine(dem, roll(s, b, v, 1), sur), tick: s.tick });
}

function scan(s, H, R) {
  const p = getNpc(s, s.playerIdx, P), busy = new Set(); // bandes déjà occupées
  for (const k in H.b) { const e = s.ext[+k]; if (e && e.grp !== undefined) busy.add(e.grp); }
  for (let b = 0; b < s.npcCount; b++) {
    if (b === s.playerIdx || H.b[b]) continue;
    const n = getNpc(s, b, N), e = s.ext[b] || {};
    if (!(n.bitFlags & FL.HOSTILE) || !free(n) || Math.abs(n.gridX - p.gridX) > NEAR || Math.abs(n.gridY - p.gridY) > NEAR) continue;
    if ((e.calm | 0) > s.tick || (R[b] && R[b].t > s.tick) || (s.th && s.th[b]) || (e.grp !== undefined && busy.has(e.grp)) || !robber(s, b, -1)) continue;
    let best = -1, bd = HAIL.voice + 1, bj = null;
    for (let v = 0; v < s.npcCount; v++) {
      if (v === b) continue;
      const d = cheb(n, getNpc(s, v, Q)); if (d >= bd || !prey(s, H, R, v) || !noticed(s, b, v)) continue; // à portée de voix d'abord : le reste coûte
      const J = judge(s, b, v); if (!WANT[J.k] || (J.grit < 1.6 && guardsNear(s, v, b))) continue; // un homme d'armes tout près : seul le hardi s'y risque
      best = v; bd = d; bj = J;
    }
    if (best < 0) continue;
    begin(s, H, R, b, best, bj); if (e.grp !== undefined) busy.add(e.grp);
  }
}

// Fin de l'échange : chacun selon la réaction r du brigand b (et la réponse de la victime).
function after(s, R, b, o, r) {
  const v = o.v, q = getNpc(s, v, Q), e = s.ext[v] || {}, t = s.tick, keep = o.ans === 'strike' || o.ans === 'defy';
  delete R[b]; delete R[v];
  if (r === 'attack' || r === 'chase') {
    R[b] = { act: 'engage', tg: v, t: t + REACT.engageT };
    if (isFighter(q, e) || (keep && q.hp > q.maxHp * REACT.quit)) R[v] = { act: 'engage', tg: b, t: t + REACT.engageT };
    else R[v] = { act: 'shelter', t: t + REACT.shelterT };
    s.events.push({ t: 'alarm', idx: v, by: b, kind: 'bandit', tick: t }); return;
  }
  if (r === 'back' || r === 'flee') R[b] = { act: 'shelter', t: t + HAIL.shelter }; // il recule, ou détale vers son camp
  if (!isFighter(q, e)) R[v] = { act: 'shelter', t: t + REACT.shelterT }; // secoué, on rentre se remettre
}

function end(s, H, R, b) { const o = H.b[b]; delete H.b[b]; if (o) { if (R[b] && R[b].act === 'hail') delete R[b]; if (R[o.v] && R[o.v].act === 'hail') delete R[o.v]; } }

function step(s, H, R, b) {
  const o = H.b[b], n = getNpc(s, b, N), q = getNpc(s, o.v, Q), d = cheb(n, q);
  if (!free(n) || !(q.bitFlags & FL.ALIVE) || q.bitFlags & FL.COMBAT || n.hp < o.hp || (d > HAIL.voice + 4 && o.ans !== 'flee') || s.tick - o.t > HAIL.hold) { end(s, H, R, b); return; } // frappé, la proie lui échappe, ou trop long
  if (R[b]) R[b].t = Math.max(R[b].t, s.tick + 50); if (R[o.v] && R[o.v].act === 'hail') R[o.v].t = R[b] ? R[b].t : s.tick + 50;
  if (o.ph === 0) { // il s'approche pendant qu'elle réfléchit
    if (d > HAIL.close && (s.tick + b) % 6 === 0) strike.toward(s, b, n, q.gridX, q.gridY);
    if (s.tick - o.t < HAIL.think) return;
    o.ans = npcAnswer(s, o.v, b, o.dem, o.n); o.ph = 1; o.t = s.tick;
    if (o.ans === 'flee') whips(s, o.v); // le roulier force le passage (cart_rush.js)
    s.events.push({ t: 'hail', k: 'answer', a: o.v, d: b, ans: o.ans, n: o.n, line: answerLine(s, o.v, o.ans), tick: s.tick });
    if (o.ans === 'flee') { R[o.v] = { act: 'shelter', t: s.tick + REACT.shelterT }; if (mounted(s, o.v)) gallop(s, o.v); else if ((s.ext[o.v] || {}).cart === undefined) setNpc(s, o.v, { bitFlags: q.bitFlags | FL.FLEE }); } // elle détale ; le cavalier pique des deux, le voyageur file sur sa route
    return;
  }
  if (s.tick - o.t < HAIL.reply) return;
  const r = settle(s, b, o.v, reactTo(s, b, o.v, o.ans, o.dem, o.n));
  if (r.r === 'insist' && o.n < 1) { o.n++; o.ph = 0; o.t = s.tick - (HAIL.think >> 1); return; } // « Tout, j'ai dit » : elle répond encore
  delete H.b[b]; after(s, R, b, o, r.r === 'insist' ? 'attack' : r.r);
}

// Un pas de simulation : les échanges en cours, puis (une fois par seconde) de nouvelles sommations. Retourne le nombre d'échanges.
export function stepHails(s) {
  const H = s.hl; if (s.combat || s.playerIdx < 0) return 0;
  if (!H && s.tick % 10 !== 3) return 0;
  const S = hl(s), R = s.react || (s.react = {});
  for (const k in S.b) step(s, S, R, +k);
  if (s.tick % 10 === 3) scan(s, S, R); // décalé du balayage de npc_react (tick % 10 === 0)
  return Object.keys(S.b).length;
}
stepHails.of = (s, b) => (s.hl && s.hl.b[b]) || null;
