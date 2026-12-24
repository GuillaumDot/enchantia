// www/src/wells.js — Les puits sont de vraies sources (pur, 0 DOM/Three/aléa). Chaque puits des bourgs, des villages, des corons et
// du relais (le décor « prop_well » posé par le tracé) garde une hauteur d'eau, en seaux : on y puise pour boire, remplir la cruche du
// foyer, abreuver les bêtes ; la nappe la rend heure par heure, plus vite sous la pluie, presque plus au cœur d'une sécheresse (jours
// sans pluie du climat), moins quand le sol gèle. Un puits bâti (building.js, chantiers de build_world.js) en est un comme les autres. Un puits vide oblige à marcher jusqu'à la rivière ou la mare ; un puits empoisonné
// (la crise « puits empoisonné » du jour) est condamné trois jours : qui y boit attrape le flux de ventre. Les hameaux n'ont pas de puits :
// ils vont à l'eau vive, sauf si on leur en creuse un. État transitoire (s.wt.wl, s.wt.wf) : un chargement trouve les puits pleins, rien n'est sauvegardé.
import { getCell } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { LOCATIONS } from './data_world.js';
import { worldOf, transientOf, airTemp } from './climate.js';
import { sparse } from './mind_go.js';

// cap : seaux d'un puits (ville : city) ; hour : seaux rendus par heure ; rain : pluie ; dry : jours sans pluie qui tarissent la nappe ;
// low : sous ce niveau, on le dit ; reach : cases au-delà desquelles un foyer n'est pas « au puits » ; fouled : jours de condamnation
export const WELL = Object.freeze({ cap: 60, city: 90, hour: 4, rain: 1.6, dry: 12, low: 8, reach: 40, fouled: 3, water: 30 });
let ALL = null;
const near = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// Tous les puits du monde (graine courante) : [{ id, x, y, town, site, cap, name }] ; town = id du bourg (-1 hors bourg). Avec s, ceux
// qu'on a bâtis depuis s'y ajoutent, dans l'ordre des structures (jamais retirées : les rangs restent) ; dead : puits détruit.
export function wellsAll(s) {
  if (ALL) return s ? withBuilt(s) : ALL;
  ALL = [];
  const put = (t, p, town, site) => ALL.push({ id: ALL.length, x: Math.round(p.x), y: Math.round(p.y), town, site, cap: t.kind === 'city' ? WELL.city : WELL.cap, name: t.name || '' });
  for (const t of SETTLEMENTS) for (const p of t.props || []) if (p.k === 'prop_well') put(t, p, t.id, '');
  for (const t of SITES) for (const p of t.props || []) if (p.k === 'prop_well') put(t, p, -1, t.key);
  return s ? withBuilt(s) : ALL;
}
function withBuilt(s) {
  const T = transientOf(s), n = s.structures ? s.structures.length : 0; let c = T.wellB;
  if (!c || c.n !== n) {
    c = T.wellB = { n, B: [], L: ALL }; (s.structures || []).forEach((st) => { if (st.kind === 'well') c.B.push({ st, id: ALL.length + c.B.length, x: st.x, y: st.y, town: st.town ?? -1, site: '', cap: WELL.cap, name: st.town !== undefined ? (SETTLEMENTS[st.town] || {}).name || '' : '' }); });
    if (c.B.length) c.L = ALL.concat(c.B);
  }
  for (const w of c.B) w.dead = !!(w.st.broken || w.st.taken);
  return c.L;
}
// Puits posé sur (ou contre) la case (x, y), sinon null.
export function wellAt(x, y) { for (const w of wellsAll()) if (near(w.x, w.y, x, y) <= 1) return w; return null; }

const levels = (s) => { const T = transientOf(s), L = wellsAll(s), o = T.wl; if (!o || o.length < L.length) { T.wl = new Float32Array(L.length); L.forEach((w, k) => { T.wl[k] = o && k < o.length ? o[k] : w.cap; }); } return T.wl; };
// Seaux dans le puits w.
export const levelOf = (s, w) => levels(s)[w.id];
// Condamné (empoisonné) ? jusqu'au jour noté dans s.wt.wf.
export const fouled = (s, w) => { const F = transientOf(s).wf; return !!w.dead || !!(F && F.get(w.id) >= s.day); };

// Puise n seaux dans w. Retourne ce qui a vraiment été puisé (le fond racle : moins si le puits baisse). Événements well_low, well_dry.
export function drawWater(s, w, n = 1) {
  const L = levels(s), a = L[w.id], got = Math.min(n, a); L[w.id] = a - got;
  if (a >= WELL.low && L[w.id] < WELL.low) s.events.push({ t: L[w.id] < 1 ? 'well_dry' : 'well_low', well: w.id, town: w.town, x: w.x, y: w.y, tick: s.tick });
  return got;
}

// Une heure : la nappe rend l'eau (pluie, sécheresse, gel). Retourne le débit appliqué.
export function stepWellsHour(s) {
  const L = levels(s), wx = s.weather | 0, dry = worldOf(s).cl.dry | 0;
  const k = WELL.hour * (wx === 2 || wx === 3 ? WELL.rain : 1) * Math.max(0.12, 1 - dry / WELL.dry) * (airTemp(s) < -6 ? 0.5 : 1);
  wellsAll(s).forEach((w, j) => { const was = L[j]; L[j] = Math.min(w.cap, L[j] + k); if (was < WELL.low && L[j] >= WELL.low) s.events.push({ t: 'well_back', well: w.id, town: w.town, x: w.x, y: w.y, tick: s.tick }); });
  return k;
}

// Le puits le plus proche de (x, y) qu'on peut puiser (n seaux, pas condamné), à r cases au plus ; sinon null.
export function wellNear(s, x, y, r = WELL.reach, n = 1) {
  let best = null, bd = r + 1;
  for (const w of wellsAll(s)) { const d = Math.hypot(w.x - x, w.y - y); if (d < bd && levelOf(s, w) >= n && !fouled(s, w)) { bd = d; best = w; } }
  return best;
}
// Eau vive (rivière, mare, lac) la plus proche de (x, y) à r cases : [x, y] ou null. Lecture clairsemée de la grille.
export function waterNear(s, x, y, r = WELL.water) {
  return sparse(s, () => {
    for (let d = 1; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === d && (getCell(s.grid, x + dx, y + dy) & 15) === 4) return [x + dx, y + dy];
    }
    return null;
  });
}
// Où aller chercher de l'eau depuis (x, y) : { k: 'well', w, x, y } ou { k: 'water', x, y } ; null s'il n'y a rien à portée.
// Le puits d'abord (eau propre, à deux pas) ; la rivière si le puits est vide, condamné, ou trois fois plus loin qu'elle.
export function sourceFor(s, x, y, r = WELL.reach, n = 1) {
  const w = wellNear(s, x, y, r, n), v0 = waterNear(s, x, y, Math.min(r, WELL.water)), v = v0 && w && waterNear.bad && waterNear.bad(s, v0[0], v0[1]) ? null : v0, // le fleuve souillé (artery_river.js) : tant qu'il y a un puits, on n'y va pas
    dw = w ? Math.hypot(w.x - x, w.y - y) : 1e9;
  if (w && (!v || dw <= Math.hypot(v[0] - x, v[1] - y) * 3)) return { k: 'well', w, x: w.x, y: w.y };
  return v ? { k: 'water', x: v[0], y: v[1] } : null;
}

// La crise du jour « puits empoisonné » (body.outbreak, événement outbreak) condamne le puits le plus proche du lieu touché.
export function foulWell(s, x, y, days = WELL.fouled) {
  const w = wellNear(s, x, y, 40, 0); if (!w) return null;
  const T = transientOf(s), F = T.wf || (T.wf = new Map()); F.set(w.id, s.day + days - 1);
  s.events.push({ t: 'well_fouled', well: w.id, town: w.town, x: w.x, y: w.y, tick: s.tick });
  return w;
}
// Écoute (s.taps) : l'épidémie d'un puits empoisonné le condamne.
export function feedWells(s, evs) {
  for (const e of evs) if (e.t === 'outbreak' && e.crisis === 'poisoned_well') { const l = LOCATIONS.find((q) => q.key === e.loc); if (l) foulWell(s, l.x, l.y); }
}

// Ce qu'un habitant dit du puits près de (x, y) ('' s'il n'y a rien à en dire).
export function wellLine(s, x, y) {
  let w = null, bd = 31; for (const q of wellsAll(s)) { if (q.dead) continue; const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; w = q; } } if (!w) return ''; // le plus proche, même condamné
  if (fouled(s, w)) return 'Le puits est empoisonné : on va boire à la rivière, et on fait bouillir.';
  const a = levelOf(s, w);
  if (a < 1) return 'Le puits est à sec. Il faut marcher jusqu\'à l\'eau vive avec les seaux.';
  if (a < WELL.low) return (worldOf(s).cl.dry | 0) > 5 ? 'Avec cette sécheresse, le puits baisse : la corde ramène de l\'eau trouble.' : 'Le puits est bas, on l\'a beaucoup tiré.';
  return '';
}
