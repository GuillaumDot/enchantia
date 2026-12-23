// www/src/lgd_hunt.js — Les habitants chassent les bêtes légendaires (pur, 0 DOM/Three/aléa). Ils n'en savent pas plus que le héros : une
// troupe se lève quand son bourg sait où l'on a vu des traces (nouvelle 'lgd') et qu'il y a de quoi la pousser, la prime d'une bête qui
// tue ou qui vole, ou, pour un chasseur, la dépouille. Elle va au dernier signe connu, remonte la piste d'un signe au suivant (étape
// track), et ne trouve la bête que si la piste est encore chaude. Le reste est la vraie chasse (mind_verbs.hunt : coup pour coup, on
// saigne, on rompt, on meurt). Bredouille, la bête déguerpit dès le lendemain. Une chasse est une expédition comme une autre
// (s.w.ex, genre 'lgd') : on peut s'y joindre ; ici, ce qui la distingue.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townWage } from './economy.js';
import { newsAt } from './tidings.js';
import { bornAt } from './tid_born.js';
import { expOf, expWith, expeditionGoal, stepExpeditionCall, stepExpedition, EXP } from './expedition.js';
import { runStep } from './mind_verbs.js';
import { say } from './mate_past.js';
import { LEGENDS, LGD_KINDS, lgdDe } from './lgd_data.js';
import { legendsOf, legendRec, legendDen } from './lgd_life.js';
import { SAID, bountyOf, talkTap } from './lgd_talk.js';
import { openTrail, signState } from './lgd_trail.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
// rest : jours de répit après une chasse · bold : une chasse sans prime se décide 1 soir sur bold · reach : d'un signe au suivant (cases) ·
// news : au-delà, on ne part plus sur un vieux bruit · sniff : minutes pour lire un signe · range : jusqu'où l'on va (cases) · slip : une bête qui a filé est perdue pour la journée (pas de 100 ms)
export const LHUNT = Object.freeze({ rest: 5, bold: 4, reach: 46, news: 5, sniff: 8, range: 90, slip: 6000 });
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, O).bitFlags & FL.ALIVE), party = (X0) => [X0[0], ...X0.slice(10)];

// Le soir (19 h, stepExpeditionCall.more) : un bourg sait où sont ses traces, et a une raison d'y aller. -> chasses appelées
export function callHunts(s) {
  if (!s.w || !s.w.lgd || !s.w.nv) return 0; const E = expOf(s); let k = 0;
  for (const q of legendsOf(s)) {
    if (E.L.length >= EXP.max || s.day - (q.h ?? -99) < LHUNT.rest) continue; const e = s.ext[q.i]; if (!e || E.L.some((x) => x[1] === e.grp || recOf(s, x) === q)) continue;
    const ki = LGD_KINDS.indexOf(q.k), prize = bountyOf(s, q);
    for (const T of TOWNS) {
      if (s.day - (E.cd[T.id] ?? -99) < EXP.cool || E.L.some((x) => x[6] === T.id)) continue;
      const o = newsAt(s, T.id, 1).find((v) => v.t.k === 'lgd' && v.t.a[0] === ki && v.t.a[1] <= SAID.man && s.day - v.t.d <= LHUNT.news && v.t.d >= q.d); if (!o || Math.hypot(o.t.x - T.x, o.t.y - T.y) > LHUNT.range + T.r) continue;
      if (!(prize && prize.town === T.id) && (hash2D(q.i * 32 + T.id, s.day, s.seed ^ 0x4a7) >>> 0) % LHUNT.bold) continue; // sans prime, la dépouille ne décide pas tous les soirs
      const P = stepExpeditionCall.muster(s, T.id, { kind: 'lgd', sp: q.k }); if (!P || P.length < 3) continue;
      E.L.push([P[0], e.grp, o.t.x, o.t.y, s.day, 0, T.id, q.i, stepExpeditionCall.kind('lgd') << 1, 0, ...P.slice(1)]); E.cd[T.id] = s.day; q.h = s.day; k++;
      say(s, P[0], `On a revu ${LEGENDS[q.k].fr}. Demain à l'aube, je remonte sa piste. Qui vient ?`);
      s.events.push({ t: 'expedition', k: 'call', idx: P[0], town: T.id, gid: e.grp, n: P.length, lgd: q.k, tick: s.tick }); break;
    }
  }
  return k;
}
// La bête d'une chasse : l'être X0[7], pas son groupe (un vieux cerf resté seul rejoint la harde voisine). fell : sa fin, si elle n'est plus.
const recOf = (s, X0) => (X0[8] >> 1 === stepExpeditionCall.kind('lgd') ? legendRec(s, X0[7]) : null), fell = (s, X0) => s.w.lgd.K.slice().reverse().find((T) => T.i === X0[7] && T.d >= X0[4]);

// Le jour de la chasse (expeditionGoal.lgd) : aller aux dernières traces, s'attendre, remonter la piste, trouver la bête, la prendre.
export function huntGoal(s, i, X0) {
  const q = recOf(s, X0); if (!q) return null; const T = { k: 'track', j: q.i }, H = { k: 'hunt', j: q.i };
  return { k: 'raid', sc: 90, S: [{ k: 'go', x: X0[2], y: X0[3], r: 8 }, { k: 'wait', min: 20 }, T, T, T, H, H, H, H, H, H, { k: 'butcher' }], o: { mem: 'raid' } };
}
// Étape « track » (mind_verbs.runStep.more) : du signe où l'on est au suivant, plus frais. -> 1 lu (ou piste déjà chaude), -1 perdue.
export function trackStep(s, i, m, st, now, n) {
  const q = legendRec(s, st.j); if (!q) return -1; if (m.hot === q.m) return 1; // la piste est chaude : le reste se fait à l'œil
  if (!m.c) {
    let best = null; for (const r of q.g) if (r[2] > (m.sg ?? -1) && Math.hypot(r[0] - n.gridX, r[1] - n.gridY) <= LHUNT.reach && signState(s, q, r) !== 'cold' && (!best || r[2] > best[2])) best = r;
    if (!best) return m.sg !== undefined && m.last === 'warm' ? 1 : -1; m.c = best;
  }
  const g = runStep.reach(s, i, m, m.c[0], m.c[1], 2); if (g <= 0) return g;
  if (runStep.beat(m, now)) runStep.gesture(s, i, 'env', '', 'tracks', m.c[0], m.c[1]);
  if (runStep.busy(m, now, LHUNT.sniff)) return 0;
  const t = signState(s, q, m.c), sk = 40 + Math.min(35, (n.level | 0) * 3); m.sg = m.c[2]; m.last = t; m.c = null;
  if ((hash2D(i * 64 + s.day, m.sg, s.seed ^ 0x51f) >>> 0) % 100 >= sk) return -1; // la piste se perd dans les pierres
  if (t === 'warm') m.hot = q.m; else if (t === 'left') { const d = legendDen(s, q); if (Math.hypot(d[0] - n.gridX, d[1] - n.gridY) > LHUNT.range) return -1; m.hot = q.m; } // le gîte est vide : elle est loin, ou à deux heures de marche
  return 1;
}

// Une bête qui fuit et qui s'est dégagée : la chasse du jour est finie pour toute la troupe. slip(s, j, 1) le note, slip(s, j) le dit.
export function slip(s, j, set) {
  const G = s.lgdSlip || (s.lgdSlip = {}); if (set) { G[j] = s.tick; const q = legendRec(s, j); if (q) q.r = 1; }
  return G[j] !== undefined && s.tick - G[j] < LHUNT.slip;
}

// La fin d'une chasse (expedition.end) : la prime payée par le bourg, ou la bête qui déguerpit et le bruit qui court.
export function huntEnd(s, X0, r, P, dead) {
  const q = recOf(s, X0);
  if (!q) { // une tête, une prime : au héros qui a pris l'avis s'il a porté le coup, à moitié s'il en était, à la troupe sinon
    const T = r === 'won' && fell(s, X0); if (!T || !(T.b + T.n > 0) || !P.length) return;
    const Q = T.h && (s.quests || []).find((x) => x.kind === 'stalk' && x.tg === T.i && !x.fail); let c = Math.min(300, 60 + 25 * T.b + 40 * T.n);
    if (Q) { if (Q.done || T.by === s.playerIdx) return; c >>= 1; Q.reward = c; }
    const each = Math.floor(townWage(s, X0[6], c) / P.length); for (const i of P) setNpc(s, i, { copper: Math.min(65535, (getNpc(s, i, N).copper | 0) + each) }); return;
  }
  q.r = 1; q.h = s.day; if (!P.length) return;
  bornAt(s, 'lgd', X0[2], X0[3], { lv: 1, u: `lg:${q.k}:h:${s.day}`, a: [LGD_KINDS.indexOf(q.k), SAID.back, X0[0], dead], carry: P });
}

export function installLgdHunt() {
  runStep.more.track = trackStep; runStep.slip = slip; expeditionGoal.lgd = huntGoal; stepExpeditionCall.more = callHunts; stepExpedition.end = huntEnd; stepExpedition.gone = (s, X0) => !recOf(s, X0);
  stepExpedition.won = (s, X0) => { const T = !recOf(s, X0) && fell(s, X0); return !!T && T.by >= 0 && (party(X0).includes(T.by) || (T.by === s.playerIdx && !!(X0[8] & 1))); };
  stepExpedition.word = (s, X0, r) => (r === 'won' ? 'C\'est fini. On l\'a eue, la vieille bête.' : !recOf(s, X0) ? 'Elle est morte sans nous. Rentrons.' : '');
  stepExpedition.foe = (s, X0, de) => { const q = recOf(s, X0); return q ? (de ? lgdDe(q.k) : LEGENDS[q.k].fr) : 'la bête'; };
  talkTap.party = (s, i) => { const X0 = expWith(s, i); return X0 ? party(X0).filter((j) => j !== i && alive(s, j)) : []; };
  stepExpedition.join = (s, X0) => { const q = recOf(s, X0); if (q) openTrail(s, q, X0[2], X0[3], 1); }; // le héros qui se joint à eux part sur la même piste
}
