// www/src/way_hero.js — Le héros trace son chemin (pur, 0 DOM/Three/aléa). Il choisit sentier, route ou parvis, puis il marche : sa trace devient
// le tracé, le devis suit chaque pas (longueur, temps, pierres), il ouvre le chantier quand le tracé lui plaît. Pour un parvis, la case où il
// commence est un coin, celle où il va est l'autre. L'ouvrage lui-même est celui de tout le monde (ways.js, way_life.js).
// Transitoire : s.wt.trace = { k, P, t, quote, v } (v change quand le tracé change).
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { WAY, WAYS, waysOf, ptsOf, frontOf, quoteWay, openWay, tearWay } from './ways.js';
import { traceStep, courtOf } from './way_route.js';
import { startLay, stopLay } from './way_life.js';

const N = {};
export const traceOf = (s) => (s.wt && s.wt.trace) || null;
export function traceStart(s, k) { // traceStart[k] : un autre ouvrage qu'on trace en marchant ({ label, tick, open } : plot_hero.js)
  if (!(WAY[k] || traceStart[k]) || s.playerIdx < 0 || s.combat) return null; const n = getNpc(s, s.playerIdx, N); if (Math.abs(n.gridX) > 1024) return null; // ni à l'étage, ni au fond d'une mine (fold.js, under.js)
  stopLay(s); transientOf(s).trace = { k, P: [[n.gridX, n.gridY]], t: null, quote: null, v: 0 }; return traceTick(s);
}
export function traceStop(s) { if (!traceOf(s)) return false; s.wt.trace = null; return true; }

// Le héros a bougé ? Le tracé et son devis suivent. Appelé à chaque image : ne calcule que si sa case a changé.
export function traceTick(s) {
  const T = traceOf(s); if (!T) return null; if (s.combat || s.playerIdx < 0) { traceStop(s); return null; }
  const n = getNpc(s, s.playerIdx, N), x = n.gridX, y = n.gridY; if (T.quote && ((T.x === x && T.y === y) || Math.abs(x) > 1024)) return T; // entré dans une maison ou une mine : le tracé attend dehors
  T.x = x; T.y = y; T.v++;
  if (traceStart[T.k]) { traceStart[T.k].tick(s, T, x, y); return T; }
  if (T.k === 'court') T.t = courtOf(T.P[0], [x, y]); else { traceStep(T.P, x, y); T.t = { k: T.k, pts: T.P }; }
  T.quote = quoteWay(s, T.t); return T;
}

// Ouvre le chantier du tracé en cours, et le héros s'y met. Retourne { ok, text, q }.
export function traceOpen(s) {
  const T = traceTick(s); if (!T) return { ok: false, text: '' };
  if (traceStart[T.k]) { const o = traceStart[T.k].open(s, T); if (o.ok) traceStop(s); return o; }
  const r = openWay(s, s.playerIdx, T.k === 'court' ? T.t : { k: T.k, pts: T.P.map((p) => [...p]) }); if (!r.ok) return r;
  traceStop(s); const F0 = frontOf(s, r.q, 0), n = getNpc(s, s.playerIdx, N), d = (F) => (F ? Math.hypot(F.x - n.gridX, F.y - n.gridY) : 1e9);
  const end = d(frontOf(s, r.q, 1)) < d(F0) ? 1 : 0; startLay(s, r.q.i, end); // il est au bout : il commence par là
  return { ...r, end, text: `${WAY[T.k].label} : le chantier est ouvert.` };
}

// Le front de chantier le plus proche de (x, y), à portée de bras : { id, end, x, y, d, q } ou null.
export function frontNear(s, x, y, r = WAYS.reach) {
  let b = null; for (const q of waysOf(s)) if (q.d === undefined) for (const end of [0, 1]) { const F = frontOf(s, q, end), d = F ? Math.max(Math.abs(F.x - x), Math.abs(F.y - y)) : 99; if (d <= r && (!b || d < b.d)) b = { id: q.i, end, x: F.x, y: F.y, d, q }; }
  return b;
}
// Où le héros se tient pour le pas k du bout end : le pas déjà posé derrière lui, sinon le front lui-même.
export function standOf(q, k, end) { const P = ptsOf(q), p = P[end ? k + 1 : k - 1] || P[k]; return q.k === 'court' && Math.max(Math.abs(p[0] - P[k][0]), Math.abs(p[1] - P[k][1])) > 1 ? P[k] : p; }

// L'action du bouton, près d'un front : { kind: 'way', … } (interact.js) ; le même bouton arrête l'ouvrage en cours.
export function wayAction(s, p) {
  if (!waysOf(s).length || traceOf(s)) return null; const L = startLay.of(s); if (L) return { kind: 'way', stop: 1, id: L.id, label: 'Arrêter', name: 'Chantier', x: p.gridX, y: p.gridY, dist: 0, sidx: 0 };
  const F = frontNear(s, p.gridX, p.gridY); return F ? { kind: 'way', id: F.id, end: F.end, label: 'Bâtir', name: `Chantier : ${WAY[F.q.k].label.toLowerCase()}`, x: F.x, y: F.y, dist: Math.min(1, F.d), sidx: 0 } : null;
}
export function useWay(s, it) { // sans écran aussi (gameplay.interact)
  if (it.stop) { stopLay(s, 'left'); return { ok: true, text: 'Tu poses l\'outil.' }; }
  return startLay(s, it.id, it.end);
}
// Les chemins du héros, le plus récent d'abord (page « Chemins » de l'Atelier) : [{ q, pct, m, open }].
export const heroWays = (s) => waysOf(s).filter((q) => q.me).map((q) => { const n = ptsOf(q).length; return { q, open: q.d === undefined, pct: q.d === undefined ? Math.floor((q.a + q.b) * 100 / n) : 100, m: q.k === 'court' ? n * 4 : (n - 1) * 2 }; }).reverse();
export function dropWay(s, id) { const L = startLay.of(s); if (L && L.id === id) stopLay(s, 'left'); const q = waysOf(s).find((o) => o.i === id); return !!(q && q.me) && tearWay(s, id); }
