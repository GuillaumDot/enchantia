// www/src/farm_haul.js — De la Farm au marché, à dos d'homme ou en charrette (pur, 0 DOM/Three ; aléa : aucun). Ce que produit un lieu éloigné
// reste sur place, sur une vraie réserve, tant que personne ne l'emporte : bois et planches des bûcherons, poisson des cabanes, viande du
// pavillon, étoffes et herbes des rouliers (la mine a déjà son carreau, mine.js). L'attelage qui s'y arrête charge sur cette réserve
// (cart_halt.js) ; quand elle déborde, l'un des habitants du lieu charge son dos au matin, marche jusqu'au bourg, vend à sa vraie caisse et
// rentre. L'auberge et le relais revendent ce que leur bourg leur a livré. Aux champs, la moisson se rentre à la mesure des bras : les
// gerbes de trop attendent dehors, où l'on peut les brûler ou les prendre. Un vrai feu dans un champ (fire.js) détruit la récolte sur pied.
//   farmPlaces() -> [{ key, kind 'field' | 'site' | 'mine', x, y, z, town, i, site, mine }]   handsAt(s, p) -> ouvriers vivants du lieu
//   haulLeft(s, site, k) / haulTake(s, site, k, n)   ce que l'attelage peut charger, ce qu'il charge
//   stepHaul(s, t) chaque heure   stepHaul.day(s, t) chaque jour   stepHaul.fire(s) chaque minute, seulement si quelque chose brûle
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MINES } from './settle_coron.js';
import { zoneAt } from './biome.js';
import { townOf, goodPrice, townWage, GOODS, stepEconomyDay } from './economy.js';
import { transientOf, frozen } from './climate.js';
import { takeFish } from './fish_stock.js';
import { crewsOf } from './mine_jobs.js';
import { burningAt } from './fire.js';
import { farmCrops } from './farm_crop.js';
import { loopOf, loopAt, living, heroKin, r1, nearTown as tutor } from './zone_ledger.js';
import { GOOD_ITEM } from './foyer_loot.js';
import { tripAt, trip } from './zone_walk.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = Object.fromEntries(GOODS.map((k, i) => [k, i]));
// cap : unités qu'un lieu peut garder d'un bien ; first : au premier jour ; pack : ce qu'un homme porte ; full : la réserve qui le met en route ; dawn : départ ;
// cheap : prix de gros ; sheaf : gerbes qu'un paysan rentre par jour ; fear : part de travail d'un lieu qu'on vient d'attaquer.
export const HAUL = Object.freeze({ cap: 60, first: 12, pack: 10, full: 14, dawn: 7, cheap: 0.7, sheaf: 15, fear: 0.5, burn: 1.1 });
const MAKE = { lumber: [[G.wood, 2.6], [G.plank, 1.2]], fisher: [[G.fish, 2.4]], hunt: [[G.meat, 1.6], [G.cloth, 0.4]], nomad: [[G.cloth, 0.8], [G.herb, 1]] }; // par ouvrier et par jour
const RESELL = { inn: 1 };

let LIST = null;
export function farmPlaces() {
  if (LIST) return LIST; LIST = []; const z = (x, y) => zoneAt(townCell.seed, Math.round(x), Math.round(y));
  for (const T of SETTLEMENTS) (T.farms || []).forEach((F, i) => LIST.push({ key: `f${T.id}.${i}`, kind: 'field', x: Math.round(F.x), y: Math.round(F.y), z: z(F.x, F.y), town: T.id, i, site: -1, mine: '' }));
  SITES.forEach((t, j) => { if (MAKE[t.kind]) LIST.push({ key: 's' + j, kind: 'site', x: t.x, y: t.y, z: z(t.x, t.y), town: tutor(t.x, t.y), i: -1, site: j, mine: '' }); });
  for (const m of MINES) LIST.push({ key: 'm' + m.key, kind: 'mine', x: Math.round(m.x), y: Math.round(m.y), z: z(m.x, m.y), town: m.town >= 0 ? m.town : m.tutor, i: -1, site: -1, mine: m.key });
  return LIST;
}

// Ceux qui travaillent au lieu p : ses habitants, l'équipe de la mine, les paysans du bourg (le champ de chacun est celui dont il est le plus près).
export function handsAt(s, p) {
  if (p.kind === 'mine') return (crewsOf(s)[p.mine] || { hands: [] }).hands.slice();
  const out = [], key = p.site >= 0 ? SITES[p.site].key : '';
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || (key ? e.site !== key : e.town !== p.town || e.site !== undefined || ![5, 1, 2].includes(e.cls | 0) || e.job === 'merchant' || e.unit !== undefined)) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON | FL.PLAYER)) !== FL.ALIVE || (n.ageLife & 7) < 3 || e.follow) continue;
    const w = e.work || [n.gridX, n.gridY]; out.push([key ? 0 : Math.hypot(w[0] - p.x, w[1] - p.y), i]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((q) => q[1]);
}
export const heldBy = (s, key) => { const Q = loopAt(s); return (Q && Q.o[key]) || null; };
// Ce que rend le travail au lieu key : 1, moins quand on a peur d'y aller, rien quand il est occupé.
export function workRate(s, key) { const Q = loopAt(s); if (!Q) return 1; return Q.o[key] ? 0 : Q.w[key] > (transientOf(s).zh || 0) ? HAUL.fear : 1; }

export function haulLeft(s, j, k) { // sans registre (monde d'essai nu) : comme avant, le lieu fournit
  const Q = loopAt(s), t = SITES[j]; if (!Q || (!MAKE[t.kind] && !RESELL[t.kind])) return Infinity;
  if (RESELL[t.kind]) { const T = townOf(s, tutor(t.x, t.y)); return T ? Math.max(0, Math.floor(T.g[k] - T.pop / 4)) : 0; }
  return Q.o['s' + j] ? 0 : Math.floor((Q.h['s' + j] || {})[k] || 0);
}
export function haulTake(s, j, k, n) {
  const left = haulLeft(s, j, k), q = Math.max(0, Math.min(n, left)); if (left === Infinity || !q) return q;
  if (RESELL[SITES[j].kind]) { const T = townOf(s, tutor(SITES[j].x, SITES[j].y)); T.g[k] = r1(T.g[k] - q); } else { const H = loopOf(s).h['s' + j]; H[k] = r1(H[k] - q); }
  return q;
}

// La moisson : ce que les bras rentrent aujourd'hui ; le reste attend en gerbes (economy.produce).
function reap(s, town, y, hands) {
  const H = loopOf(s).h, k = 'f' + town, all = y + ((H[k] || {})[0] || 0), q = Math.min(all, Math.round(hands * HAUL.sheaf)); if (all > q) H[k] = { 0: r1(all - q) }; else delete H[k];
  return q;
}
stepHaulHooks();
function stepHaulHooks() { stepEconomyDay.reap = (s, town, y, hands) => (loopAt(s) ? reap(s, town, y, hands) : y); stepEconomyDay.yield = (s, town, i) => workRate(s, `f${town}.${i}`); }

export function stepHaul(s, t) {
  const Q = loopOf(s); let k = 0;
  if (t.hour === HAUL.dawn) for (const p of farmPlaces()) if (p.kind === 'site' && k < 6) k += leave(s, Q, p, t);
  if (Q.c.length) Q.c = Q.c.filter((c) => walk(s, Q, c, t));
  return k;
}
function leave(s, Q, p, t) { // la réserve déborde : l'un d'eux charge son dos
  const H = Q.h[p.key]; if (!H || workRate(s, p.key) < 1 || Q.c.some((c) => c.p === p.key) || p.town < 0) return 0;
  let k = -1; for (const g in H) if (H[g] >= HAUL.full && (k < 0 || H[g] > H[k])) k = +g; if (k < 0) return 0;
  const L = handsAt(s, p).filter((j) => !heroKin(s, j)); if (L.length < 2) return 0; // il faut quelqu'un pour garder le lieu
  const i = L[t.d % L.length], T = SETTLEMENTS[p.town], e = s.ext[i], q = HAUL.pack, key = GOOD_ITEM[k], n = getNpc(s, i, N); if (n.hp < n.maxHp * 0.6) return 0;
  H[k] = r1(H[k] - q); (e.inv || (e.inv = {}))[key] = (e.inv[key] | 0) + q; // sur son dos : qui l'arrête le lui prend
  Q.c.push({ i, p: p.key, k, q, t: p.town, w: trip([p.x, p.y], [T.x, T.y], t.h) });
  s.events.push({ t: 'porter', k: 'go', idx: i, town: p.town, good: k, n: q, tick: s.tick });
  return 1;
}
function walk(s, Q, c, t) { // false : le voyage est fini
  if (!living(s, c.i)) return false; if (!tripAt(s, [c.i], c.w, t.h)) return true;
  const e = s.ext[c.i], key = GOOD_ITEM[c.k], T = townOf(s, c.t); if (c.b) return false;
  const have = Math.min(c.q, (e.inv || {})[key] | 0), p = Math.max(0.5, goodPrice(s, c.t, c.k) * HAUL.cheap), q = Math.min(have, Math.floor(Math.max(0, T.c) / p)), pay = townWage(s, c.t, Math.floor(q * p)); // la caisse du bourg achète ce qu'elle peut
  if (q > 0) { if (!((e.inv[key] -= q) > 0)) delete e.inv[key]; T.g[c.k] = r1(T.g[c.k] + q); setNpc(s, c.i, { copper: getNpc(s, c.i, N).copper + pay }); }
  s.events.push({ t: 'porter', k: 'sold', idx: c.i, town: c.t, good: c.k, n: q, pay, tick: s.tick });
  c.b = 1; c.w = trip(c.w.b, c.w.a, t.h); return true;
}

// Chaque jour : le travail des lieux éloignés remplit leur réserve ; les gerbes restées dehors se rentrent.
stepHaul.day = (s, t) => {
  const Q = loopOf(s), out = {};
  for (const p of farmPlaces()) {
    if (p.kind !== 'site') continue; const t = SITES[p.site], hands = handsAt(s, p).length, w = workRate(s, p.key), H = Q.h[p.key] || (Q.h[p.key] = {});
    for (const [k, y] of MAKE[t.kind]) {
      let q = hands * y * w; if (k === G.fish) q = frozen(s) ? 0 : takeFish.bulk(s, t.x, t.y, Math.round(q)); // de vrais poissons
      q = Math.min(q, HAUL.cap - (H[k] || 0)); if (q > 0) H[k] = r1((H[k] || 0) + q);
    }
    out[p.key] = H;
  }
  for (const T of SETTLEMENTS) { const H = Q.h['f' + T.id]; if (!H) continue; const f = (T.farms || []).filter((_, i) => workRate(s, `f${T.id}.${i}`)).length; if (f) townOf(s, T.id).g[0] = r1(townOf(s, T.id).g[0] + reap(s, T.id, 0, handsAt(s, { kind: 'field', town: T.id, x: T.x, y: T.y, site: -1 }).length)); }
  for (const k in Q.w) if (Q.w[k] <= t.h) delete Q.w[k];
  return out;
};
stepHaul.install = (s) => { const Q = loopOf(s); for (const p of farmPlaces()) if (p.kind === 'site' && !Q.h[p.key]) { Q.h[p.key] = {}; for (const [k] of MAKE[SITES[p.site].kind]) Q.h[p.key][k] = HAUL.first; } };

// Le feu dans les blés : chaque case d'un champ qui brûle emporte sa part de la récolte sur pied, une seule fois par jour ; plus une gerbe n'attend dehors.
let CELLS = null;
function cropAt(x, y) { if (!CELLS) { CELLS = new Map(); for (const C of farmCrops()) for (const c of C.cells) CELLS.set(c[0] * 8192 + c[1], C); } return CELLS.get(x * 8192 + y) || null; }
stepHaul.fire = (s) => {
  const act = s.grid && s.grid.active; if (!act || !act.size) return 0;
  const W = transientOf(s), B = W.zfire && W.zfire.d === s.day ? W.zfire : (W.zfire = { d: s.day, at: new Map(), n: new Map() }); let k = 0;
  for (const q of act) {
    const x = ((q >>> 16) << 16) >> 16, y = ((q & 0xffff) << 16) >> 16, C = B.at.has(q) ? null : cropAt(x, y); if (!C || !burningAt(s, x, y)) continue; B.at.set(q, 1);
    const t = townOf(s, C.t), key = C.t * 16 + C.i; if (!t || !(t.f[C.i] > 0)) continue; if (!B.n.has(key)) B.n.set(key, t.f[C.i]);
    t.f[C.i] = Math.max(0, r1(t.f[C.i] - B.n.get(key) * HAUL.burn / C.cells.length)); k++;
    if (t.f[C.i] === 0) { s.events.push({ t: 'field_burnt', town: C.t, field: C.i, x: C.x, y: C.y, tick: s.tick }); const H = loopOf(s).h; delete H['f' + C.t]; }
  }
  return k;
};
