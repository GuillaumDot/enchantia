// www/src/drill.js — L'exercice dans la cour de la caserne (pur, 0 DOM/Three/aléa). À l'heure de l'exercice de son quart (ward.js
// WATCH_SCHED, activité 'drill'), chaque homme sort devant la porte de sa caserne : le plus gradé présent (sergent, sinon le plus
// aguerri) mène l'exercice face à la troupe, les autres s'affrontent deux par deux sur des cases voisines (assaut, parade, garde),
// un archer tire à la cible et l'homme sans vis-à-vis frappe le mannequin s'il y en a (train.js), sinon il fend l'air face au sergent. Toutes les demi-heures, la troupe salue. Lu par npc_routine (plan : stepNpcRoutines.drill)
// et par le rendu (npcActivity.dr -> gesture.richClip, DRILL_ROLE : 1 meneur, 2 assaut, 3 parade, 4 seul, 5 mannequin, 6 cible). Les places se calculent une fois par heure : tous les hommes d'une
// même cour voient le même plan, qu'ils arrivent ensemble ou non. Transitoire : s.bkr (plans de l'heure), cour en cache (bourgs déterministes).
import { getNpc } from './state.js';
import { roomAt, gateAt } from './interiors.js';
import { wardKind } from './ward.js';
import { gradeOf, lodgersOf } from './barracks.js';
import { postsNear, standAt, kindFor, holder } from './train.js';

const N = {}, YARD = new Map(), D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const DRILL = Object.freeze({ depth: 6, cells: 14, post: 14 }); // post : cases de la porte au mannequin ou à la cible
export const DRILL_ROLE = Object.freeze({ lead: 1, atk: 2, def: 3, solo: 4, post: 5, shoot: 6 });

// Cour de la caserne dont la porte est door : cases praticables en dehors des pièces et des portails, par distance de marche.
export function yardOf(s, door) {
  const key = door[0] * 4096 + door[1] + ':' + (s.seed | 0); if (YARD.has(key)) return YARD.get(key);
  const out = [], seen = new Set([door[0] * 4096 + door[1]]), q = [[door[0], door[1], 0]];
  while (q.length && out.length < DRILL.cells) {
    const [x, y, d] = q.shift(); if (d >= DRILL.depth) continue;
    for (const [dx, dy] of D4) {
      const nx = x + dx, ny = y + dy, k = nx * 4096 + ny; if (seen.has(k)) continue; seen.add(k);
      if (roomAt(nx, ny) || gateAt(nx, ny) || (s.blocked && s.blocked(nx, ny))) continue;
      out.push([nx, ny]); q.push([nx, ny, d + 1]);
    }
  }
  YARD.set(key, out); return out;
}

function build(s, door, kind, h) {
  const Y = yardOf(s, door), m = new Map(), lv = (j) => getNpc(s, j, N).level;
  const L = lodgersOf(s, door).filter((j) => wardKind(s, j, getNpc(s, j, N), 'guard') === kind);
  L.sort((a, b) => gradeOf(s, b) - gradeOf(s, a) || lv(b) - lv(a) || a - b);
  if (!Y.length || !L.length) return { h, m };
  const used = new Set(), K = (c) => c[0] * 4096 + c[1], free = (c) => c && !used.has(K(c));
  const take = (c) => { used.add(K(c)); return c; }, next = () => Y.find(free) || null;
  const lead = L.length > 1 ? L[0] : -1, men = lead >= 0 ? L.slice(1) : L.slice(), at = lead >= 0 ? take(Y[0]) : null, spots = [];
  for (const p of postsNear(s, door[0], door[1], DRILL.post)) { // de quoi s'exercer dans la cour : l'archer à la cible, l'homme en trop au mannequin
    const q = p.kind === 'target' ? men.findIndex((j) => kindFor(s, j) === 'target') : men.length & 1 ? men.length - 1 : -1; const o = holder(s, p.id); if (q < 0 || (o >= 0 && o !== men[q]) || (p.town >= 0 && p.town !== (s.ext[men[q]] || {}).town)) continue;
    const c = standAt(s, men[q], p); if (!c || used.has(K(c))) continue; take(c); m.set(men[q], { x: c[0], y: c[1], fx: p.x, fy: p.y, role: p.kind === 'target' ? DRILL_ROLE.shoot : DRILL_ROLE.post, post: p }); men.splice(q, 1);
  }
  for (let k = 0; k < men.length; k += 2) {
    const a = next(); if (!a) break; take(a);
    const b = k + 1 < men.length ? D4.map(([dx, dy]) => Y.find((c) => c[0] === a[0] + dx && c[1] === a[1] + dy)).find(free) || null : null;
    if (b) { take(b); spots.push([men[k], a, b, DRILL_ROLE.atk], [men[k + 1], b, a, DRILL_ROLE.def]); }
    else { spots.push([men[k], a, at, DRILL_ROLE.solo]); if (k + 1 < men.length) { const c = next(); if (c) spots.push([men[k + 1], take(c), at, DRILL_ROLE.solo]); } }
  }
  let cx = 0, cy = 0; for (const [, c] of spots) { cx += c[0]; cy += c[1]; }
  if (lead >= 0) m.set(lead, { x: at[0], y: at[1], fx: spots.length ? Math.round(cx / spots.length) : door[0], fy: spots.length ? Math.round(cy / spots.length) : door[1], role: DRILL_ROLE.lead });
  for (const [j, c, f, role] of spots) { const g = f || door; m.set(j, { x: c[0], y: c[1], fx: g[0] === c[0] && g[1] === c[1] ? door[0] : g[0], fy: g[0] === c[0] && g[1] === c[1] ? door[1] : g[1], role }); }
  return { h, m };
}

// Place de i à l'exercice : { x, y, fx, fy, role } (npc_routine.plan), ou null (pas de caserne, cour introuvable : il fait sa ronde).
export function drillPlan(s, i, n, r) {
  const e = s.ext[i]; if (!e || !e.home || (e.unit === undefined && !e.guet)) return null;
  const C = s.bkr || (s.bkr = {}), key = e.home[0] * 4096 + e.home[1] + ':' + r.kind, h = s.day * 24 + ((s.minute / 60) | 0);
  let P = C[key]; if (!P || P.h !== h) P = C[key] = build(s, e.home, r.kind, h);
  return P.m.get(i) || null;
}
