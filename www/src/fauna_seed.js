// www/src/fauna_seed.js — Où vit la faune de fauna.js, et d'où elle revient (pur, 0 DOM/Three ; aléa = graine). Chaque gîte répond à
// une raison lue dans le pays (habitat.js) : le chamois prend les hautes terres libres, le lynx un grand territoire où le gibier abonde
// et où aucun autre lynx ne chasse, le renard la lisière d'une ferme qui a des poules, la goule une ruine au calme près de tombes,
// le chevreuil un canton de bois calme et assez vaste (un par canton : leur nombre suit l'étendue des forêts). Les espèces dont la
// fiche porte `nest` (aurochs, tarpan, élan, rat géant, basilic, troll) prennent les gîtes de fauna_niche.js : rien à écrire ici pour elles.
// seedFauna place les groupes une fois, avec le registre des causes (installCauses : monde neuf) ; faunaArrivals, chaque jour, fait
// venir de loin un arrivant quand une niche est vide (monde d'avant cette version, espèce éteinte) : il reprend la place d'une bête morte
// de son espèce (cause_acts.bring), jamais sous les yeux du héros. La population reste bornée par les niches, pas par un quota.
import { hash2D } from './state.js';
import { checkClearance, getCell } from './grid.js';
import { sampleBiome } from './biome.js';
import { SITES } from './settle_sites.js';
import { registry, note } from './causes.js';
import { openDens, beside, gameNear, quiet, densOf, settled, forage } from './habitat.js';
import { bring, inView } from './cause_acts.js';
import { FAUNA, FAUNA_KINDS, faunaNpc } from './fauna.js';
import { nestNiches } from './fauna_niche.js';
import { ghoulCall } from './fauna_ghoul.js';

const O = {};
// Niches au plus par espèce ; R : portée de la recherche autour du départ ; écarts entre gîtes ; d : distance au départ du héros ;
// game : gibier (têtes) à 60 cases d'un gîte de lynx ; come : un jour sur `come`, une niche vide reçoit un arrivant ; graves : tombes à fouiller d'un charnier au départ (+ près d'un champ de stèles) ; tight : écart aux autres tanières pour une espèce qui manque au pays.
// roe : cantons de bois ; roeApart : écart entre deux cantons ; roeR : portée de la recherche ; roeQuiet : calme d'un canton (cases).
const NEST = FAUNA_KINDS.filter((k) => FAUNA[k].nest); // les espèces semées par leur fiche, dans l'ordre du catalogue
export const NICHE = Object.freeze({ chamois: 7, lynx: 4, fox: 8, ghoul: 3, roe: 56, ...Object.fromEntries(NEST.map((k) => [k, FAUNA[k].nest.n])), R: 240, herd: 40, lynxApart: 60, roeApart: 17, roeR: 200, roeQuiet: 9, game: Object.freeze([60, 4]),
  d: Object.freeze({ chamois: 30, lynx: 45, fox: 15, ghoul: 90, roe: 12 }), come: 4, graves: 12, stele: 18, tight: 6 });
const OLD = ['chamois', 'lynx', 'fox', 'ghoul', 'roe'], ORDER = [...OLD, ...NEST.filter((k) => !OLD.includes(k))], ST0 = { herd: 'graze', lynx: 'hunt', fox: 'hunt', ghoul: 'den', golem: 'guard', vampire: 'den' }; // le chevreuil en dernier : un lynx de plus viendra (faunaArrivals) s'il fait son gibier
const bioOk = (s, k, x, y) => FAUNA[k].bio.includes(sampleBiome(s.seed, x, y, O).b);
const far = (s, k, c) => Math.hypot(c.x - (s.start ? s.start.x : 0), c.y - (s.start ? s.start.y : 0)) >= NICHE.d[k];
export const faunaGroups = (I, R, k) => [...I.G.values()].filter((g) => g.sp === k && g.n > 0 && R[g.id]);

// Cantons de bois du chevreuil autour de (sx, sy) : une case dégagée par maille de 12 cases, en plein bois (4 bois sur 5 à 7 cases
// alentour), au calme ; fixe pour une graine (tout dérive du pays), gardé en cache. { x, y, d, v } du plus giboyeux au moins giboyeux.
function roeSites(s, sx, sy) {
  const c = roeSites.c; if (c && c.seed === s.seed && c.sx === sx && c.sy === sy) return c.list;
  const list = [], R = NICHE.roeR, was = s.grid.sparse, wood = (x, y) => bioOk(s, 'roe', x, y); if (!was) getCell.sparse(s.grid, true);
  for (let gy = -R; gy <= R; gy += 12) for (let gx = -R; gx <= R; gx += 12) {
    const h = hash2D(gx, gy, s.seed ^ 0x40e5) >>> 0, x = sx + gx + (h % 9) - 4, y = sy + gy + ((h >>> 5) % 9) - 4, d = Math.hypot(x - sx, y - sy);
    if (d > R || d < NICHE.d.roe || !wood(x, y)) continue;
    if ([[7, 0], [-7, 0], [0, 7], [0, -7]].filter(([a, b]) => wood(x + a, y + b)).length < 3 || settled(x, y) || !checkClearance(s.grid, x, y, 1)) continue;
    const q = quiet(x, y); if (q >= NICHE.roeQuiet) list.push({ x, y, k: 0, d, v: forage(s.seed, x, y) + Math.min(q, 40) / 80 });
  }
  if (!was) getCell.sparse(s.grid, false);
  roeSites.c = { seed: s.seed, sx, sy, list: list.sort((a, b) => b.v - a.v) };
  return list;
}

// Gîtes possibles de l'espèce k, du meilleur au moins bon. taken : gîtes déjà pris ([[x, y], …]).
export function niches(s, I, R, k, taken) {
  const sx = s.start ? s.start.x : 0, sy = s.start ? s.start.y : 0, by = (a, b) => b.v - a.v;
  const N = FAUNA[k].nest;
  if (N) { const l = nestNiches(s, k, sx, sy, faunaGroups(I, R, k).map((g) => [g.x, g.y]), taken); // nest.hunt [cases, têtes] : le chasseur s'installe où le gibier abonde, la harde d'abord, puis la plus proche
    return N.hunt ? l.map((c) => { const n = gameNear(I, c.x, c.y, N.hunt[0], -1).n; return Object.assign(c, { n, v: n - c.d / 150 }); }).filter((c) => c.n >= N.hunt[1]).sort(by) : l; }
  if (k === 'roe') { const rx = faunaGroups(I, R, 'roe').map((g) => [g.x, g.y]);
    return roeSites(s, sx, sy).filter((c) => !rx.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < NICHE.roeApart) && !taken.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < 16)).map((c) => ({ ...c })); }
  if (k === 'fox') { // une lisière par bourg qui a des poules, à 22-34 cases du poulailler, loin d'un autre renard
    const fx = densOf(I, R, ['fox']), out = [], done = new Set();
    for (const g of I.G.values()) {
      if (g.farm === undefined || g.sp !== 'chicken' || !g.n || done.has(g.farm) || fx.some((q) => Math.hypot(q[0] - g.x, q[1] - g.y) < 40)) continue;
      const c = beside(s, g.x, g.y, [24, 30, 36], taken.concat(fx), 16);
      if (c && far(s, k, c)) { done.add(g.farm); out.push(Object.assign(c, { farm: g.farm, v: -Math.hypot(c.x - sx, c.y - sy) / 100 })); }
    }
    return out.sort(by);
  }
  // goule : une ruine au calme, loin des vivants ; mieux encore près d'un champ de stèles ou de vieilles ruines (lieux-dits)
  const old = SITES.filter((t) => t.kind === 'graves' || t.kind === 'ruin');
  const kin = densOf(I, R, ['ghoul']); // loin d'un autre charnier ; une harde voisine ne l'écarte pas (elle fermait la seule ruine du pays)
  const open = (rim) => openDens(s, 'ghoul', sx, sy, NICHE.R, taken, 16, rim).filter((c) => far(s, k, c) && quiet(c.x, c.y) >= 18 && !kin.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < 50));
  let l = open(false); if (!l.length && !kin.length) l = open(2); // le cœur de presque toutes les ruines est bâti : le premier charnier du pays se creuse alors au pied des murs
  return l.map((c) => { const st = old.find((t) => Math.hypot(t.x - c.x, t.y - c.y) < 70); return Object.assign(c, { stele: st ? st.key : '', v: (st ? 2 : 0) + quiet(c.x, c.y) / 40 }); }).sort(by);
}

// Où un groupe de l'espèce k peut venir : ses niches libres ; si elle manque au pays, serrée contre une autre tanière plutôt qu'absente
// (les cantons du chevreuil, partout dans les bois, fermaient tous les gîtes du rat, du basilic ou du troll sur certaines graines).
function rooms(s, I, R, k, taken) {
  const l = niches(s, I, R, k, taken); if (l.length || faunaGroups(I, R, k).length) return l;
  return niches(s, I, R, k, []).filter((c) => !taken.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < NICHE.tight));
}

// Un groupe de l'espèce k s'installe en c : n têtes (young : les suivantes sont des petits). Retourne { id, ids } ou null.
export function settle(s, k, c, n, young = 0, come = false) {
  const C = registry(s), id = C.n, ids = [], den = [c.x, c.y];
  for (let m = 0; m < n; m++) {
    const yg = m >= n - young, i = bring(s, c.x, c.y, faunaNpc(k, yg, FAUNA[k].pred ? 90 : 60), { kind: k, den, home: den, grp: id, lead: ids.length ? ids[0] : -1, ...(yg ? { cub: s.day } : {}) });
    if (i >= 0) ids.push(i);
  }
  if (!ids.length) return null;
  C.n++; C.g[id] = settle.rec(s, k, c);
  if (come) note(s, 'come', id, { sp: k, x: c.x, y: c.y, n: ids.length });
  return { id, ids };
}
settle.rec = (s, k, c) => { // la fiche d'un groupe de l'espèce k au gîte c (aussi pour ceux repris d'une partie v22.3 à v22.5 : wild_adopt.js)
  const r = { k: FAUNA[k].cause, sp: k, st: ST0[FAUNA[k].cause], d: s.day, p: [c.x, c.y] };
  if (c.farm !== undefined) r.t = ['t', c.farm];
  if (k === 'ghoul') { r.gv = NICHE.graves + (c.stele ? NICHE.stele : 0); if (c.stele) r.site = c.stele; } // tombes à fouiller : le charnier qui les a fait venir
  return r;
};

// Monde neuf (installCauses, après le peuplement) : chaque niche reçoit son groupe. Retourne le nombre de bêtes placées.
export function seedFauna(s, I) {
  const C = registry(s), taken = [...I.G.values()].map((g) => [g.x, g.y]); let k = 0;
  for (const sp of ORDER) {
    const F0 = FAUNA[sp], want = NICHE[sp] - faunaGroups(I, C.g, sp).length;
    for (let m = 0, t = 0; m < want && t < want * 3; t++) { // un gîte refusé (en vue du héros, sans case libre) ne coûte pas sa place à l'espèce
      const c = rooms(s, I, C.g, sp, taken)[0]; if (!c) break;
      const h = hash2D(c.x, c.y, s.seed ^ 0xfa0a) >>> 0, n = F0.sz[0] + (h % (F0.sz[1] - F0.sz[0] + 1)), g = settle(s, sp, c, n, F0.cause === 'herd' ? Math.floor(n / 3) : 0);
      taken.push([c.x, c.y]); if (!g) continue;
      k += g.ids.length; m++;
      I.G.set(g.id, { id: g.id, ids: g.ids, n: g.ids.length, ad: g.ids.length, lead: g.ids[0], x: c.x, y: c.y, hun: 60, sp, near: false, host: false, hum: false }); // visible des suivants
    }
  }
  return k;
}

// Chaque jour : une niche vide reçoit, un jour sur NICHE.come, un arrivant venu de loin (un couple de chamois). Retourne les arrivées.
export function faunaArrivals(s, I, R) {
  let k = 0;
  for (const sp of ORDER) {
    if (faunaGroups(I, R, sp).length >= NICHE[sp] || (hash2D(sp.length * 31, s.day, s.seed ^ 0xa771) >>> 0) % NICHE.come || (sp === 'ghoul' && !ghoulCall(s)) || FAUNA[sp].still) continue; // la goule ne vient qu'après des morts ; un golem ne vient pas : on le lève (zone_folk.js)
    const taken = [...I.G.values()].map((g) => [g.x, g.y]), c = rooms(s, I, R, sp, taken).find((o) => !inView(s, o.x, o.y, 8));
    if (!c) continue;
    const g = settle(s, sp, c, FAUNA[sp].cause === 'herd' ? 2 : 1, 0, true); if (g) k += g.ids.length; // une harde revient par couple
  }
  return k;
}
