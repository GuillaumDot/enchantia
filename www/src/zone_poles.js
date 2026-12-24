// www/src/zone_poles.js — Les pôles des sous-zones (pur : tout vient du tracé de la graine). Chaque zone de l'île PvE tient en quatre
// lieux que le générateur a vraiment posés : Troc (son bourg-marché), Farm (ses champs, sa mine, sa coupe, son port), Loot (ruine, champ de
// stèles, cimetière, vieille mine), Mobs (repaire, tanière, ruine hantée, marécage). Une case appartient au pôle le plus proche de sa zone
// (zone_graph.js) : on choisit donc les quatre ensemble, les plus parlants d'abord, mais assez écartés pour que chacun ait un vrai pays
// (part mini visée : SHARE.want ; jamais moins de 5 % de la zone, tools/gen/60_zones.mjs) et répartis autour des couronnes, sinon les cases d'en
// face reviennent au hasard à l'un ou à l'autre : un « Troc » à 700 cases de son marché (SHARE.wide). Île PvP : cinq anneaux, Loot et Mobs seulement,
// personne n'y vit. Une graine qui n'est pas celle de ce monde n'a que ses bourgs (townCell.sites) et ses curiosités (biome_feat.js) :
// ses champs et ses lieux-dits ne sont tracés que dans son propre monde.
//   placesOf(seed)   { towns, sites, zone(x, y) (zone d'une case : celle du bourg ou du lieu qui la couvre, sinon biome.zoneAt),
//                      cand[z][k] = [{ x, y, w, what, id, name, lair? }] (candidats, le meilleur d'abord), rings[z][k] (île PvP) }
//   pickPoles(C, L, step, need)  les pôles d'une zone parmi ces candidats, pesés sur ses cases L (une tous les step) : [Farm, Troc, Loot, Mobs] (null : rôle non demandé)
//   LAIR             genre d'un foyer : camp, grotte, lieu hanté, cimetière, marécage (candidat .lair ; foyers : zone_state.js)
import { SETTLEMENTS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { MINES } from './settle_coron.js';
import { wildMines } from './mine_sites.js';
import { featsIn, FEAT, FEAT_FR } from './biome_feat.js';
import { ruinList, dirWord } from './ruin_past.js';
import { BIOME, zoneAt } from './biome.js';
import { straitOf } from './strait.js';
import { pvpOf } from './isles.js';
import { fleuveOf } from './fleuve.js';
import { SUB } from './zone_canon.js';

export const LAIR = Object.freeze({ CAMP: 1, CAVE: 2, HAUNT: 3, GRAVE: 4, BOG: 5 });
const F = FEAT, { FARM, TROC, LOOT, MOBS } = SUB, SHARE = { want: 0.16, min: 0.07, pull: 9, near: 0.18, far: [0, 250, 0, 1000, 1000], wide: 100 }; // part visée du plus petit pôle, part sous laquelle un choix est refusé, poids de cette part, écart mini entre deux pôles (en côtés du carré de même surface que la zone : 24 cases en Z1, 95 en Z5 ; un champ, lui, touche au marché), éloignement du marché qui coûte un point (cases, par rôle : on y porte la récolte, on en part chercher la bête), distance moyenne d'une case à son pôle qui coûte un point (cases : rien en Z1, deux points dans la couronne de Z5)
const RANK = { city: 9, town: 6, village: 3.5, hamlet: 1, cross: -9 }, ROYAL = 4, POOR = -2, BARE = -0.8; // le marché d'une zone : son plus gros bourg ; un village de la Route Royale passe avant une ville à l'écart, un hameau jamais avant un village ; BARE : une pierre levée, rien à y fouiller ; ce que vaut un lieu sans rapport avec son rôle
const SITE = { // lieu-dit -> [rôle, poids, genre de foyer]
  lumber: [FARM, 0.95], fisher: [FARM, 0.9], coron: [FARM, 0.75], hut: [FARM, 0.6], hunt: [FARM, 0.5],
  ruin: [LOOT, 1], graves: [LOOT, 0.95, LAIR.GRAVE], mark: [LOOT, BARE], stones: [LOOT, BARE], shrine: [LOOT, BARE],
  bandit: [MOBS, 1.05, LAIR.CAMP], tower: [MOBS, 0.4, LAIR.CAMP] };
const SPOT = { mine: ['Mine', 0.9], lumber: ['Coupe', 0.8], harbor: ['Port', 0.85], pasture: ['Pâtures', 0.7], orchard: ['Vergers', 0.65] };
const de = (n) => (/^Les /.test(n) ? 'des ' + n.slice(4) : /^Le /.test(n) ? 'du ' + n.slice(3) : (/^[AEÉIOUY]/.test(n) ? 'd\'' : 'de ') + n); // « Cimetière de Havre-Gris », comme « la porte de Havre-Gris »

export function placesOf(seed) {
  seed >>>= 0; const here = seed === townCell.seed >>> 0, towns = here ? SETTLEMENTS : townCell.sites(seed), sites = here ? SITES : [], sy = straitOf(seed).sy;
  const D = [...towns.map((t) => [t.x, t.y, (t.r || 1) + 2, t.zone]), ...sites.map((t) => [t.x, t.y, (t.r || 3) + 1, t.zone])];
  const zone = (x, y) => { for (const d of D) if ((x - d[0]) ** 2 + (y - d[1]) ** 2 <= d[2] * d[2]) return d[3]; return zoneAt(seed, x, y); };
  const cand = Array.from({ length: 6 }, () => [null, [], [], [], []]), rings = Array.from({ length: 6 }, () => [null, [], [], [], []]);
  const add = (k, w, what, id, name, x, y, lair, z = 0) => { x = Math.round(x); y = Math.round(y); z ||= zone(x, y); cand[z][k].push({ x, y, w, what, id, name, r: k === TROC ? towns[id].r : 0, ...(lair ? { lair } : {}) }); };
  const royal = ['brumeval', sy > 0 ? 'moulin' : 'cendres', sy > 0 ? 'havre' : 'gardebrume', 'etancons', 'basalte'];
  for (const t of towns) {
    if (t.r) add(TROC, RANK[t.kind] + t.r / 16 + (royal.includes(t.key) && RANK[t.kind] >= RANK.village ? ROYAL : 0), 'town', t.id, t.name, t.x, t.y, 0, t.zone);
    if (t.kind === 'village' || t.kind === 'hamlet') add(FARM, 0.8, 'town', t.id, t.name, t.x, t.y, 0, t.zone); // un village entier vit de sa terre
    if (t.kind === 'cross') add(MOBS, /Pendus/.test(t.name) ? 0.55 : 0.3, 'town', t.id, t.name, t.x, t.y, LAIR.CAMP, t.zone); // coupe-jarrets de la croisée
    (t.farms || []).forEach((f, i) => add(FARM, zone(f.x, f.y) === t.zone ? 0.95 : 0.45, 'field', t.id * 16 + i, 'Champs ' + de(t.name), f.x, f.y)); // un champ de l'autre côté de la frontière nourrit la zone de son bourg
    const S = here ? t.spots || {} : {}; for (const k in SPOT) if (S[k]) add(FARM, SPOT[k][1], 'spot', t.id, SPOT[k][0] + ' ' + de(t.name), S[k].x, S[k].y);
    if (S.grave) add(LOOT, 0.6, 'spot', t.id, 'Cimetière ' + de(t.name), S.grave.x, S.grave.y, LAIR.GRAVE);
  }
  for (const t of sites) { const q = SITE[t.kind]; if (q) add(q[0], q[1], 'site', t.id, t.name, t.x, t.y, q[2], t.zone); }
  if (here) {
    for (const t of OUTER.places) if (t.kind === 'ruin') add(LOOT, t.w || 4, 'outer', t.key, t.name, t.x, t.y, LAIR.HAUNT, t.zone); // le monument du pays (settle_master.js)
    for (const m of MINES) add(FARM, 1, 'mine', m.key, m.name, m.x, m.y);
    for (const m of wildMines()) add(LOOT, 0.7, 'mine', m.key, m.name, m.x, m.y);
  }
  const past = new Map(here ? ruinList(seed).map((p) => [p.id, p]) : []), wild = (f, to) => {
    const wet = f.bio === BIOME.MARSH || f.bio === BIOME.BOG, at = ' ' + dirWord(f.x - (f.pv ? pvpOf(seed).cx : 0), f.y - (f.pv ? pvpOf(seed).cy : 0)), p = past.get('f' + f.id), name = p ? p.name : FEAT_FR[f.k] + at;
    if (f.k === F.RUIN) { to(LOOT, 0.85, name); to(MOBS, p && p.ghosts.length ? 0.75 : 0.5, name, LAIR.HAUNT); }
    if (f.k === F.DEN) to(MOBS, 0.95, name, LAIR.CAVE);
    if (f.k === F.CHAOS) { to(MOBS, 0.5, name, LAIR.CAVE); to(FARM, 0.4, 'Carrière' + at); if (f.pv) to(LOOT, 0.7, name); }
    if (f.k === F.BURN) to(MOBS, f.pv ? 0.7 : 0.45, name, LAIR.HAUNT);
    if (f.k === F.STONES) to(LOOT, BARE, name);
    if (wet) to(MOBS, 0.6, 'Marécage' + at, LAIR.BOG);
    if (f.k === F.GROVE) { to(FARM, 0.3, name); if (f.pv) to(LOOT, 0.5, name); }
    if (f.pv && (f.k === F.GLADE || f.k === F.POND)) to(LOOT, 0.4, name);
    for (const k of [FARM, LOOT, MOBS]) if (k !== LOOT || f.k !== F.DEN) to(k, POOR, k === FARM ? 'Essarts' + at : name, k === MOBS ? LAIR.CAVE : 0); // à défaut de mieux, n'importe quelle curiosité vaut un pôle ; un trésor, jamais dans la tanière même
  };
  for (const f of featsIn(seed, -520, -520, 520, 520, [])) if (!f.pv && !towns.some((t) => Math.hypot(t.x - f.x, t.y - f.y) < (t.r || 2) + f.r + 4)) { const z = zone(f.x, f.y); wild(f, (k, w, n, l) => add(k, w, 'feat', f.id, n, f.x, f.y, l, z)); }
  const f = fleuveOf(seed); for (let i = 4; i < f.pts.length - 4; i += 6) for (const s of [1, -1]) { // le Fleuve commun passe par toutes les zones : ses pêcheries et ses grèves valent un pôle là où rien d'autre n'est posé (Z1 surtout)
    const [ax, ay] = f.pts[i - 1], [bx, by] = f.pts[i + 1], q = s * (f.W[i] + 4) / (Math.hypot(bx - ax, by - ay) || 1), x = Math.round(f.pts[i][0] - (by - ay) * q), y = Math.round(f.pts[i][1] + (bx - ax) * q); if (zoneAt.sea(seed, x, y)) continue;
    add(FARM, POOR, 'bank', i * s, 'Pêcherie du Fleuve', x, y); add(LOOT, POOR, 'bank', i * s, 'Grève aux Épaves', x, y);
  }
  const p = pvpOf(seed), v = straitOf(seed);
  for (const f of featsIn(seed, p.cx - 360, p.cy - 360, p.cx + 360, p.cy + 360, [])) if (f.pv) { const z = zoneAt(seed, f.x, f.y); wild(f, (k, w, n, l) => k !== FARM && rings[z][k].push({ x: f.x, y: f.y, w, what: 'feat', id: f.id, name: n, ...(l ? { lair: l } : {}) })); }
  const c = v.cit; rings[5][LOOT] = [{ x: c.x, y: c.y, w: 2, what: 'outer', id: 'citadelle', name: (OUTER.places.find((t) => t.key === 'citadelle') || { name: 'La Citadelle' }).name }]; // le trône ; l'Apex rôde derrière, du côté opposé au pont
  rings[5][MOBS] = [{ x: Math.round(c.x - Math.cos(c.a) * 30), y: Math.round(c.y - Math.sin(c.a) * 30), w: 2, what: 'outer', id: 'plateau', name: 'Plateau des Cendres', lair: LAIR.CAVE }];
  for (const G of [cand, rings]) for (const Z of G) for (const k of [FARM, TROC, LOOT, MOBS]) Z[k].sort((a, b) => b.w - a.w || a.x - b.x || a.y - b.y);
  return { towns, sites, zone, cand, rings };
}

// L : cases de la zone [x, y, …], une tous les step ; need : les rôles voulus. Le Troc est donné (le plus gros bourg) ; les autres rôles partent du meilleur mélange des
// lieux les plus parlants, puis se cherchent à tour de rôle, chacun au mieux des trois autres, jusqu'à ce que plus rien ne bouge. La valeur d'un choix : ce que vaut chaque lieu, moins son éloignement du marché, la part du plus
// petit pays, moins le chemin moyen d'une case à son pôle. Si un pays reste minuscule, on bouge deux pôles à la fois, puis on essaie le bourg suivant comme marché.
// Un rôle sans aucun candidat prend une case nue de la zone (what : cell) : quatre pôles, toujours ; gen.mjs le signale.
export function pickPoles(C, L, step, need = [FARM, TROC, LOOT, MOBS]) {
  const N = L.length / 2, near = Math.sqrt(N) * step * SHARE.near; let out = null;
  for (const k of need) if (!C[k].length) for (let j = 0; j < 40; j++) { const i = Math.floor((j + 0.5) / 40 * N) * 2; C[k].push({ x: L[i], y: L[i + 1], w: 0, what: 'cell', id: i / 2, name: 'Lande', r: 0, ...(k === MOBS ? { lair: LAIR.CAVE } : {}) }); }
  for (const T of need.includes(TROC) ? C[TROC].filter((c, i) => !i || (i < 4 && c.w >= RANK.village)) : [null]) { const r = search(C, L, T, need, near); if (!out || r.lo > out.lo) out = r; if (r.lo >= SHARE.min) break; }
  return out.best;
}
function search(C, L, T, need, near) {
  const N = L.length / 2, st = Math.max(1, Math.ceil(N / 400)), n = Math.floor(N / st), B = [null, null, null, null], own = [0, 0, 0, 0], free = need.filter((k) => k !== TROC), tr = T ? (T.r + 2) ** 2 : 0; let md = 0; // md : distance moyenne d'une case à son pôle
  const cut = () => { own.fill(0); md = 0; for (let i = 0; i < n; i++) { const x = L[i * st * 2], y = L[i * st * 2 + 1]; let b = 0, bd = 1e12; for (let k = 0; k < 4; k++) if (B[k]) { const d = (x - B[k].x) ** 2 + (y - B[k].y) ** 2; if (d < bd) { bd = d; b = k; } } md += Math.sqrt(bd); own[T && (x - T.x) ** 2 + (y - T.y) ** 2 <= tr ? TROC - 1 : b]++; } md /= n; }; // dans les murs du bourg-marché : Troc (zone_graph.js)
  const low = () => { cut(); let lo = 1; for (const k of need) lo = Math.min(lo, own[k - 1] / n); return lo; };
  const value = () => {
    let v = 0; const lo = low();
    for (const k of need) { const p = B[k - 1]; v += p.w - (T && k !== TROC ? Math.min(1.2, Math.hypot(T.x - p.x, T.y - p.y) / SHARE.far[k]) : 0); for (const q of need) if (q < k) { const o = B[q - 1]; if (Math.hypot(o.x - p.x, o.y - p.y) < (q === FARM && k === TROC ? T.r + 6 : Math.max(near, k === TROC || q === TROC ? T.r + 6 : 0))) v -= 5; } }
    return v + SHARE.pull * Math.min(SHARE.want, lo) - (lo < SHARE.min ? 4 : 0) - md / SHARE.wide;
  };
  if (T) B[TROC - 1] = T; let top = -1e9, S = null; const start = (j) => { if (j === free.length) { const v = value(); if (!S || v > top + 1e-9) { top = v; S = B.slice(); } } else for (const c of C[free[j]].slice(0, 6)) { B[free[j] - 1] = c; start(j + 1); } }; start(0); for (const k of free) B[k - 1] = S[k - 1]; // départ : le meilleur des mélanges des six premiers de chaque rôle
  const walk = () => { for (let t = 0, more = true; t < 4 && more; t++) { more = false; for (const k of free) { let best = B[k - 1], bv = value(); for (const c of C[k]) { B[k - 1] = c; const v = value(); if (v > bv + 1e-9) { bv = v; best = c; more = true; } } B[k - 1] = best; } } };
  walk();
  if (low() < SHARE.min) for (const k of free) for (const q of free) if (q > k) { let bk = B[k - 1], bq = B[q - 1], bv = value(); for (const c of C[k].slice(0, 24)) for (const o of C[q].slice(0, 24)) { B[k - 1] = c; B[q - 1] = o; const v = value(); if (v > bv + 1e-9) { bv = v; bk = c; bq = o; } } B[k - 1] = bk; B[q - 1] = bq; walk(); }
  return { best: B, lo: low() };
}
