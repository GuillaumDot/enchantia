// www/src/way_town.js — Les chemins que les bourgs se font (pur, 0 DOM/Three/aléa). Rien au hasard : un bourg trace ce qui lui manque pour vivre.
// Un puits, un pré, une coupe, une mine où l'on va à travers champs : un sentier jusque-là. Une grande maison dont la porte donne sur la boue :
// un parvis. Une rue de terre battue par où passent les charrettes : on l'empierre. Le roi, lui, relie deux bourgs qui n'ont pas de route.
// La caisse paie d'avance (jamais sous sa réserve), les bras du bourg y vont aux heures de travail (way_life.js, job_world.js).
import { SETTLEMENTS, ROADS } from './settlement.js';
import { townOf } from './economy.js';
import { waysOf, openWay, quoteWay, frontOf } from './ways.js';
import { planRoute, courtAt } from './way_route.js';
import { WLIFE } from './way_life.js';
import { apart } from './way_net.js';

// town : chemins d'un même bourg au plus ; all : de tous les bourgs ; every : jours entre deux envies d'un bourg ; tries : recherches par appel ;
// keep : cuivres laissés par habitant ; min : pas à faire au moins ; far : cases jusqu'au lieu desservi ; link : cases entre deux bourgs à relier ; spare : cases gagnées au moins sur la route d'aujourd'hui
export const WTOWN = Object.freeze({ town: 4, all: 26, every: 13, tries: 3, keep: 2, min: 5, far: 60, link: 150, spare: 20 });
const FR = { lumber: 'la coupe', mine: 'la mine', pasture: 'le pré', orchard: 'le verger', harbor: 'le port', watch: 'la tour de guet', grave: 'le cimetière', pond: 'la mare', castle: 'le château', stilts: 'les pilotis', well: 'le puits', homes: 'de futures maisons' };
const HALL = /^(temple|tavern|tavern_port|barracks|prison|smithy|mill|granary|bathhouse|herbalist|black_market|store|stable)$/;
const own = (s, id) => waysOf(s).filter((q) => q.t === id && !q.me);
const near = (T, x, y) => { let b = [T.x, T.y], bd = Math.hypot(T.x - x, T.y - y); for (const g of T.gates || []) { const d = Math.hypot(g.x - x, g.y - y); if (d < bd) { bd = d; b = [g.x, g.y]; } } return [Math.round(b[0]), Math.round(b[1])]; };

// Ce que le bourg T pourrait tracer, du plus utile au moins : [{ w (raison), run() -> { t, quote } | null }].
export function townWants(s, T) {
  const L = [], trail = (k, x, y) => L.push({ w: k, run: () => { const r = planRoute(s, 'trail', near(T, x, y), [Math.round(x), Math.round(y)]), t = r && planRoute.trim(s, r), q = t && t.pts.length > 1 ? quoteWay(s, t) : null; return q && q.ok ? { t, quote: q } : null; } });
  for (const st of s.structures) if (st.kind === 'well' && st.town === T.id && !st.broken && !st.taken) trail('well', st.x + 1, st.y);
  for (const k in T.spots || {}) if (FR[k] && Math.hypot(T.spots[k].x - T.x, T.spots[k].y - T.y) < WTOWN.far) trail(k, T.spots[k].x, T.spots[k].y);
  const D = (T.lots || []).filter((l) => l.door && HALL.test(l.loc || l.use || '')).slice(0, 4); for (const l of D) L.push({ w: 'court', run: () => courtAt(s, l.door[0], l.door[1], 5, 3) });
  for (const g of T.gates || []) L.push({ w: 'street', run: () => { const r = planRoute(s, 'road', [Math.round(T.x), Math.round(T.y)], [Math.round(g.x), Math.round(g.y)]), t = r && planRoute.trim(s, r), q = t && t.pts.length > 1 ? quoteWay(s, t) : null; return q && q.ok ? { t, quote: q } : null; } });
  return L;
}

// Le bourg tid ouvre un chemin s'il peut le payer. day : jour qui fait tourner ses envies. Retourne le chantier (q.f : la raison), ou null.
export function townWay(s, tid, purse, day = s.day) {
  const T = SETTLEMENTS[tid], t = T && T.r > 0 ? townOf(s, tid) : null, W = waysOf(s); if (!t || !(t.pop > 0)) return null;
  const mine = own(s, tid); if (mine.length >= WTOWN.town || mine.some((q) => q.d === undefined) || W.filter((q) => q.t !== undefined && !q.me).length >= WTOWN.all) return null;
  const L = townWants(s, T), cash = purse === undefined ? t.c - WTOWN.keep * t.pop : purse; let n = 0;
  for (let k = 0; k < L.length && n < WTOWN.tries; k++) {
    const o = L[(k + day) % L.length], r = o.run(); n++; if (!r || r.quote.todo < WTOWN.min || r.quote.pay > cash) continue;
    const g = openWay(s, -1, r.t, { t: tid, p: 1 }); if (!g.ok) return null;
    t.c -= r.quote.pay; g.q.cw = WLIFE.hands; g.q.f = o.w; return g.q;
  }
  return null;
}
townWay.why = (q) => FR[q.f] || '';

// Le roi relie deux bourgs voisins sans route entre eux : la plus courte qui manque. cash : ce qu'il y met au plus. Retourne { q, pay } ou null.
export function crownRoad(s, cash, day = s.day) {
  const TT = SETTLEMENTS.filter((t) => t.r > 0), L = [], has = new Set(ROADS.map((r) => { const a = SETTLEMENTS.findIndex((t) => t.key === r.a), b = SETTLEMENTS.findIndex((t) => t.key === r.b); return Math.min(a, b) + ':' + Math.max(a, b); }));
  for (const q of waysOf(s)) if (q.lk) has.add(q.lk);
  for (const a of TT) for (const b of TT) if (a.id < b.id && !has.has(a.id + ':' + b.id)) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < WTOWN.link && apart(a.key, b.key) - d * 1.15 > WTOWN.spare) L.push([d, a, b]); } // les charrettes y gagnent vraiment
  L.sort((p, q) => p[0] - q[0]); if (!L.length) return null;
  const [, a, b] = L[day % Math.min(4, L.length)], r = planRoute(s, 'road', near(a, b.x, b.y), near(b, a.x, a.y)), t = r && planRoute.trim(s, r), q = t && t.pts.length > 1 ? quoteWay(s, t) : null;
  if (!q || !q.ok || q.todo < WTOWN.min || q.pay > cash) return null;
  const g = openWay(s, -1, t, { t: a.id, p: 1 }); if (!g.ok) return null;
  g.q.cw = WLIFE.hands + 1; g.q.lk = a.id + ':' + b.id; return { q: g.q, pay: q.pay };
}

// Un bourg par jour, à tour de rôle, regarde ce qui lui manque (sim_core.simDay). Retourne le chantier ouvert, ou null.
export function stepTownWays(s) {
  const TT = SETTLEMENTS.filter((t) => t.r > 0), k = (s.day | 0) % Math.max(WTOWN.every, TT.length); return k < TT.length ? townWay(s, TT[k].id) : null;
}

// Un front de chantier du bourg pour l'habitant i en ville (job_world.js) : { kind, x, y } ou null. Les bras se partagent les deux bouts.
export function wayJob(s, town, i) {
  for (const q of waysOf(s)) if (q.t === town && q.cw && q.d === undefined) { const end = frontOf(s, q, i & 1) ? i & 1 : 0, F = frontOf(s, q, end); if (F) return { kind: q.k === 'trail' ? 'clear' : 'pave', x: F.x, y: F.y, way: q.i, end }; }
  return null;
}
