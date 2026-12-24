// www/src/zone_folk.js — Les gens des terres lointaines (pur, 0 DOM/Three ; aléa = graine) : chacun a son gîte, ses vivres, son but.
//   clan nomade (Z3) : il tourne entre trois camps des Marches, cueille ce que la zone donne (herbes rares, soufre, silex), le troque contre
//     du pain au bourg voisin ; son marchand vend et achète à qui passe, sans demander d'où ça vient (le marché noir des Marches). Quand
//     plus personne ne lui vend de pain, la faim en fait une bande (cause « band », outlaws.js) : le clan pillard naît d'un clan affamé.
//   cénacle du Cercle (Z4) : quelques adeptes hostiles dans une ruine ; ils tirent des cristaux de la roche, les échangent contre du pain,
//     et quand ils en ont assez lèvent un golem devant une ruine que plus rien ne garde.
//   ermites de la Frontière (Z5) : ceux qui vont au bout du monde pour la paix (retreats.js les fait vivre) ; un sur cinquante est un
//     maître caché (zone_master.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js';
import { townOf } from './economy.js';
import { generateUniqueNpcProfile } from './progression.js';
import { outfitNpc } from './outfit.js';
import { placeModule } from './building.js';
import { registry, setState, note } from './causes.js';
import { quiet, wildness, forage, grass, townNear, roadNear } from './habitat.js';
import { bring, relocate, inView } from './cause_acts.js';
import { FAUNA } from './fauna.js';
import { settle, faunaGroups } from './fauna_seed.js';
import { pickOf } from './zone_res.js';
import { variantOf } from './zone_canon.js';
import { zoneNests, wildSpots } from './zone_lairs.js';
import { veil } from './zone_master.js';
import { zoneGraph } from './zone_graph.js';

const FL = MATH_CAPS.FLAGS, N = {}, INT = 1 << 21, BREAD = 1, ORE = 7, HERB = 11, r1 = (v) => Math.round(v * 10) / 10;
// clans, size : clans nomades, têtes ; stay : jours à un camp ; bag : pièces d'une même marchandise au plus ; hungry : jours sans pain avant
// de prendre les armes ; cells, adepts : cénacles, têtes ; rite : cristaux d'un golem ; hermits : ermites de la Z5 ; meal : ration (un tiers) ; away : cases
// au-delà desquelles on n'est plus au camp
export const FOLK = Object.freeze({ clans: 2, size: 4, stay: 9, bag: 6, hungry: 5, cells: 2, adepts: 3, rite: 12, hermits: 3, meal: 1 / 3, away: 12 });
const WARES = [['sulfur', 'nightshade'], ['flint', 'sulfur'], ['wolfsbane', 'flint']]; // par variante de la Z3 : marais, gorges, vieille forêt
const free = (c, taken, d) => !taken.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < d);

function fire(s, i, x, y) { placeModule(s, i, 'campfire', x, y, { free: true }); }
function douse(s, ids, x, y) { // le feu d'un camp levé : sa place redevient le sol, son rang servira au prochain (building.js)
  const st = s.structures.find((o) => o.kind === 'campfire' && o.x === x && o.y === y && !o.taken && ids.includes(o.owner)); if (!st) return;
  st.taken = st.broken = true; const v = getCell(s.grid, x, y);
  if (getCell.sidx(v) && s.structures[getCell.sidx(v) - 1] === st) { setCell(s.grid, x, y, (v & 0x00ffffff & ~INT) >>> 0); setCell.tidy(s.grid, x, y); }
}
// n personnes s'établissent en c : la fiche r les rassemble. who(m) : { npc, ext, disc } du m-ième. Retourne leurs numéros.
function band(s, c, n, r, who, lit = true) {
  const C = registry(s), id = C.n, at = [c.x, c.y], ids = [];
  for (let m = 0; m < n; m++) {
    const a = (m / n) * Math.PI * 2, d = lit && n > 1 ? 2 : 0, home = [Math.round(c.x + Math.cos(a) * d), Math.round(c.y + Math.sin(a) * d)], w = who(m), more = { cls: w.disc, grp: id, den: at, hearth: at, ...w.ext };
    const i = bring(s, home[0], home[1], { faction: 1, bitFlags: FL.CIVIL, level: 5, copper: 12, ...w.npc }, more); if (i < 0) continue;
    generateUniqueNpcProfile(s, i); const q = getNpc(s, i, N); // le profil tire un âge et un métier : sa place dans le groupe reste
    Object.assign(s.ext[i], more, { lead: ids.length ? ids[0] : -1, home: [q.gridX, q.gridY], work: w.work || [c.x + (m % 2 ? 6 : -6), c.y + (m % 3) * 3 - 3] });
    setNpc(s, i, { primaryDisc: w.disc, ...(w.npc && w.npc.level ? { level: w.npc.level } : {}) }); outfitNpc(s, i); ids.push(i);
  }
  if (!ids.length) return ids;
  C.n++; C.g[id] = { d: s.day, p: at, ...r }; if (lit) fire(s, ids[0], c.x, c.y);
  return ids;
}

// Une fois par partie (zone_threats.seedThreats). taken : gîtes déjà pris. Retourne le nombre de gens placés.
export function seedFolk(s, taken) {
  let k = 0;
  const L = wildSpots(s, 3, 'nomad', (x, y) => forage(s.seed, x, y) + grass(s.seed, x, y), 10), used = [];
  for (let c = 0; c < FOLK.clans; c++) { // un clan, trois camps : le premier au plus riche du pays, les autres à une journée de marche
    const a = L.find((o) => free(o, taken, 12) && free(o, used, 60)); if (!a) break;
    const ring = [a, ...L.filter((o) => { const d = Math.hypot(o.x - a.x, o.y - a.y); return d > 40 && d < 260 && free(o, used, 24); }).slice(0, 2)].map((o) => [o.x, o.y]); used.push(...ring); taken.push(ring[0]);
    k += band(s, a, FOLK.size + c % 2, { k: 'nomad', st: 'trade', f: FOLK.size * 5, c: 0, rt: ring, ri: 0 }, (m) => ({ disc: [7, 6, 1, 3, 6][m], npc: { level: 5 + (m ? 0 : 3), copper: m ? 10 : 60 }, ext: m ? {} : { job: 'merchant' } })).length;
  }
  const R = zoneNests(s, 'golem', FAUNA.golem.nest);
  for (let c = 0; c < FOLK.cells; c++) { // un cénacle dans une ruine que rien ne garde
    const a = R.find((o) => free(o, taken, 20)); if (!a) break; taken.push([a.x, a.y]);
    k += band(s, a, FOLK.adepts, { k: 'circle', st: 'dig', f: FOLK.adepts * 5, c: 0 }, (m) => ({ disc: m === 1 ? 3 : 2, npc: { faction: 2, bitFlags: FL.HOSTILE, level: m ? 7 : 8, copper: m ? 8 : 40 }, ext: {} })).length;
  }
  const still = (x, y) => Math.min(quiet(x, y), 80) + 40 * wildness(s.seed, x, y); let H = wildSpots(s, 5, 'mage', still, 30); if (!H.length) H = wildSpots(s, 5, 'sage', still, 14, 110); // une Frontière étroite (graine 4242) : moins loin des chemins, mais il y a toujours un ermite
  for (let c = 0; c < FOLK.hermits; c++) {
    const a = H.find((o) => free(o, taken, 46)) || (c ? null : H.find((o) => free(o, taken, 20)) || H[0]); if (!a) break; taken.push([a.x, a.y]);
    const ids = band(s, a, 1, { k: 'hermit', st: 'train', q: 0, f: 6 }, () => ({ disc: [3, 6, 5][c % 3], npc: { level: 6 + c, copper: 4 }, ext: { hermit: 1 }, work: [a.x, a.y] }), false);
    for (const i of ids) veil(s, i); k += ids.length;
  }
  return k;
}

function buy(s, g, r, give, price) { // le bourg voisin vend du pain contre ce qu'on lui apporte (give : indice du bien reçu) ; faux s'il n'en a pas
  const T = (townNear(g.x, g.y, (q) => townOf(s, q.id) && townOf(s, q.id).g[BREAD] > 4) || {}).T, t = T && townOf(s, T.id); if (!t) return -1;
  const q = Math.min(3 * g.n, Math.floor(t.g[BREAD] / 2)); t.g[BREAD] = r1(t.g[BREAD] - q); t.g[give] = r1((t.g[give] || 0) + q * price); r.f = r1(r.f + q); return T.id;
}
const carry = (s, i, k, n, max) => { const v = s.ext[i].inv || (s.ext[i].inv = {}); v[k] = Math.min(max, (v[k] | 0) + n); };

function nomad(s, I, g, r) {
  r.f = r1(r.f + forage(s.seed, g.x, g.y) * 0.9 * g.n);
  const w = WARES[variantOf(s.seed, 3)], h = hash2D(g.id, s.day, s.seed ^ 0x40ad) >>> 0;
  carry(s, g.lead, h % 3 ? w[h % 2] : pickOf(s.seed, g.x, g.y, h, ['herb', 2, 'sage'])[2], 1, FOLK.bag); // la cueillette du jour, au sac du marchand
  if (r.f < g.n * 2) { const T = buy(s, g, r, HERB, 1); if (T >= 0) { r.h = 0; setState(s, g.id, 'trade', ['t', T]); note(s, 'trade', g.id, { town: T }); } else r.h = (r.h | 0) + 1; } else r.h = 0;
  if (g.near) return;
  if (r.h >= FOLK.hungry) { // plus de pain nulle part : ils prennent les armes, et la première route qui passe
    const v = roadNear(g.x, g.y), T = (townNear(g.x, g.y, null) || {}).T, road = [v.x, v.y];
    for (const i of g.ids) { const n = getNpc(s, i, N), e = s.ext[i]; delete e.job; e.work = road; setNpc(s, i, { faction: 2, bitFlags: (n.bitFlags & ~FL.CIVIL) | FL.HOSTILE }); }
    r.k = 'band'; r.o = ['hunger', T ? T.id : 0]; r.t = ['r', v.r]; r.w = road; r.h = 0; delete r.rt; delete r.ri; setState(s, g.id, 'ambush'); note(s, 'found', g.id, { why: 'hunger', x: g.x, y: g.y, n: g.n }); return;
  }
  if (r.h >= 2) { setState(s, g.id, 'starve'); return; }
  if (s.day - (r.m ?? r.d) >= FOLK.stay && r.rt && r.rt.length > 1) {
    const [x, y] = r.rt[(r.ri + 1) % r.rt.length]; if (inView(s, x, y) || !relocate(s, g.ids, x, y, true)) return;
    douse(s, g.ids, g.x, g.y); fire(s, g.lead, x, y); for (const i of g.ids) s.ext[i].work = [x + (i % 2 ? 6 : -6), y + (i % 3) * 3 - 3];
    r.ri = (r.ri + 1) % r.rt.length; r.m = s.day; g.x = x; g.y = y; setState(s, g.id, 'roam'); note(s, 'move', g.id, { x, y }); return;
  }
  if (r.st !== 'trade' && s.day - r.d >= 2) setState(s, g.id, 'trade');
}

function circle(s, I, R, g, r) {
  r.f = r1(r.f + forage(s.seed, g.x, g.y) * 0.6 * g.n);
  carry(s, g.lead, 'crystal', 1, 20); const inv = s.ext[g.lead].inv; // un cristal par jour, tiré de la roche sous la ruine
  if (r.f < g.n * 2 && inv.crystal > 0) { const T = buy(s, g, r, ORE, 0.5); if (T >= 0) { inv.crystal--; note(s, 'trade', g.id, { town: T }); } }
  if (g.near) return;
  if (inv.crystal >= FOLK.rite && faunaGroups(I, R, 'golem').length < FAUNA.golem.nest.n) { // une ruine que rien ne garde : ils y dressent la pierre
    const own = faunaGroups(I, R, 'golem').map((q) => [q.x, q.y]), c = zoneNests(s, 'golem', FAUNA.golem.nest).find((o) => free(o, own, FAUNA.golem.nest.apart) && Math.hypot(o.x - g.x, o.y - g.y) > 6 && !inView(s, o.x, o.y, 8));
    if (c && settle(s, 'golem', c, 1, 0, true)) { inv.crystal -= FOLK.rite; setState(s, g.id, 'rite'); note(s, 'rite', g.id, { x: c.x, y: c.y }); return; }
  }
  if (r.st !== 'dig' && s.day - r.d >= 2) setState(s, g.id, 'dig');
}

// Qui n'a plus rien à faire au loin (une course en ville, une demande rendue : mind.js) songe à son camp dans l'heure (ext.mh) et en reprend le
// chemin à pied (map_way.homeGoal). S'il n'y est toujours pas le soir, hors de vue, il y est rentré comme il a pu. Nomades, ermites et chasseurs
// des bois : sans cela un camp se vidait en trois jours, chacun resté là où sa dernière affaire l'avait mené.
const WOODS = /^(nomad|hermit|camp)$/, off = (n, p) => !!p && Math.hypot(n.gridX - p[0], n.gridY - p[1]) >= FOLK.away;
function homeward(s, I, R, night) {
  let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || !WOODS.test(r.k)) continue;
    for (const i of g.ids) {
      const e = s.ext[i], h = e.home, n = getNpc(s, i, N); if (!h || (s.mind && s.mind[i]) || e.follow || n.bitFlags & (FL.PRISON | FL.COMBAT) || !off(n, h) || (!night && e.work && !off(n, e.work))) continue;
      k++; if (!e.mh) { e.mh = 1; continue; }
      if (night && !inView(s, n.gridX, n.gridY) && !inView(s, h[0], h[1])) { delete e.mh; setNpc(s, i, { gridX: h[0], gridY: h[1] }); zoneGraph.stamp(s, i); }
    }
  }
  return k;
}
// Une heure : les repas, pris sur leurs vivres (ceux des ermites et des chasseurs : retreats.js) ; le soir, le retour au camp.
export function stepFolkHour(s, I, R, hour) {
  if (hour > 6) homeward(s, I, R, hour === 22);
  if (hour !== 7 && hour !== 12 && hour !== 19) return 0; let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || (r.k !== 'nomad' && r.k !== 'circle')) continue;
    for (const i of g.ids) { const n = getNpc(s, i, N); if (n.hunger >= 40 && r.f >= FOLK.meal) { r.f = r1(r.f - FOLK.meal); setNpc(s, i, { hunger: Math.max(0, n.hunger - 70) }); k++; } }
  }
  return k;
}
export function stepFolkDay(s, I, R) {
  let k = 0; for (const g of [...I.G.values()]) { const r = R[g.id]; if (!r || !g.n) continue; if (r.k === 'nomad') { nomad(s, I, g, r); k++; } else if (r.k === 'circle') { circle(s, I, R, g, r); k++; } }
  return k;
}
