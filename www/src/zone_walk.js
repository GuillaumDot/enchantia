// www/src/zone_walk.js — Ceux que la boucle des zones met en route (porteurs, troupes, escortes) : un vrai trajet, au pas d'un homme (pur, 0
// DOM/Three/aléa). Hors de la vue du héros, l'heure dit où ils en sont et on les y pose ; près de lui, personne n'est déplacé : ils marchent
// case par case avec leur cerveau (mind_goals.chooseGoal.more : walkGoal), et l'on n'arrive qu'en arrivant vraiment.
//   trip(a, b, h) -> { a, b, h0, h1 }      tripAt(s, ids, w, h) -> true : arrivés      walkGoal(s, i) le but de celui qui est en route
import { getNpc, setNpc } from './state.js';
import { bring, inView } from './cause_acts.js';
import { zoneGraph } from './zone_graph.js';
import { SETTLEMENTS } from './settlement.js';
import { GOOD_FR } from './economy.js';
import { placeTo, whereIs } from './causes.js';
import { loopAt, living } from './zone_ledger.js';

const N = {};
export const WALK = Object.freeze({ speed: 48, late: 6, near: 5 }); // cases par heure de jeu (mind_go : 0,8 par minute) ; heures de patience quand le héros les voit ; cases où l'on est arrivé
export const trip = (a, b, h) => ({ a: [Math.round(a[0]), Math.round(a[1])], b: [Math.round(b[0]), Math.round(b[1])], h0: h, h1: h + Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / WALK.speed)) });

export function tripAt(s, ids, w, h) {
  const k = Math.min(1, (h - w.h0) / Math.max(1, w.h1 - w.h0)), x = Math.round(w.a[0] + (w.b[0] - w.a[0]) * k), y = Math.round(w.a[1] + (w.b[1] - w.a[1]) * k), over = inView(s, x, y); let seen = 0, far = 0;
  ids.forEach((i, m) => {
    if (!living(s, i)) return; const n = getNpc(s, i, N);
    if (over || inView(s, n.gridX, n.gridY)) { const d = Math.max(Math.abs(n.gridX - w.b[0]), Math.abs(n.gridY - w.b[1])); if (d > WALK.near + m) seen++; if (d > 24) far++; return; }
    const at = bring.free(s, x + (m % 3) - 1, y + ((m / 3) | 0)); if (at) { setNpc(s, i, { gridX: at[0], gridY: at[1] }); zoneGraph.stamp(s, i); }
  });
  return h >= w.h1 && (!seen || (h >= w.h1 + WALK.late && !far) || h >= w.h1 + 24);
}

// Le trajet de i en ce moment, ou null : porteur, membre d'une troupe, garde d'un attelage.
export function walkOf(s, i) {
  const Q = loopAt(s); if (!Q) return null;
  for (const c of Q.c) if (c.i === i) return c.w;
  for (const m of Q.m) if (m.w && m.id.includes(i)) return Object.assign({ hunt: m.ph === 1 ? m.g : -1 }, m.w);
  for (const k in Q.e) if (Q.e[k][0] === i) { const c = (s.w.carts || []).find((q) => q.id === +k); if (c) return { b: [c.cx ?? c.x, c.cy ?? c.y] }; }
  return walkOf.more ? walkOf.more(s, i) : null; // une compagnie qui lève le camp (merc_work.mercWalk)
}
// « Que fais-tu ? » (mind.mindLine, enchaîné par zone_loop.js)
export function walkLine(s, i, m) {
  const Q = m.k === 'zone_trip' && loopAt(s); if (!Q) return walkLine.prev ? walkLine.prev(s, i, m) : '';
  const c = Q.c.find((q) => q.i === i); if (c) return c.b ? 'C\'est vendu. Je rentre, le dos léger.' : `Cette charge, ${GOOD_FR[c.k]}, va au marché ${placeTo(SETTLEMENTS[c.t].name)}.`;
  const p = Q.m.find((q) => q.id.includes(i)); if (p) return p.ph === 1 ? `${(s.ext[i] || {}).job === 'merc' ? 'On nous paie pour déloger ceux qui saignent ce bourg' : 'On va déloger ceux qui saignent notre bourg'}. ${foyerAt(s, p.i)}, on y sera bientôt.` : p.won ? 'C\'est fait. On rapporte ce qu\'ils avaient pris.' : 'On rentre. Ils étaient trop forts pour nous.';
  return (walkLine.more && walkLine.more(s, i)) || 'On m\'a payé pour garder cette charrette. Passe au large.'; // une compagnie en marche (merc_lines.travelLine)
}
const foyerAt = (s, i) => whereIs(s.w.zn.f[i][9], s.w.zn.f[i][10]).text.replace(/^./, (q) => q.toUpperCase());
export function walkGoal(s, i) {
  const w = walkOf(s, i); if (!w) return null; const S = [{ k: 'go', x: w.b[0], y: w.b[1], r: 3 }];
  if (w.hunt >= 0) for (let k = 0; k < 4; k++) S.push({ k: 'hunt', gid: w.hunt });
  return { k: 'zone_trip', sc: 95, S };
}
