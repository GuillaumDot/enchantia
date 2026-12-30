// www/src/grid.js — GridCell4B 32 bits, chunks LRU remplis case par case, Seed-Delta, éléments, clairance.
// Bits : 0-3 Surface | 4-6 Element | 7-9 MoistSnow | 10-11 Cover | 12-13 Height | 14-16 Light
//        17-19 eau : 0 lac ou mer (ne gèle jamais), 1 eau vive peu profonde (ruisseau, mare, bief : gèle l'hiver, gués), 2 chenal du Fleuve
//        commun (fleuve.js : eau vive PROFONDE, gèle l'hiver, aucun gué, barques) ; tout code non nul gèle (climate.iceAt) ; hors eau : stade de reconquête 0-5 (wild.js) | 20-23 Flags (20 Occ, 21 Interact, 22 Route, 23 Interior) | 24-31 Duration/StructIdx
import { hash2D } from './state.js';
import { sampleBiome, treeChance, BIOME } from './biome.js';
import { townCell, TC } from './settlement.js';
import { paved, hf } from './settle_grid.js';
import { bridgeAt } from './bridge_plan.js';
import { townSolid } from './town_solid.js';
import { featAt, featCode, FEAT, FC } from './biome_feat.js';
import { wildShut } from './wild_solid.js';
import { townWet } from './settle_feat.js';
import { wildStatic } from './wild.js';
import { landAt, elev, vnoise } from './land.js'; import { variantOf } from './biome_var.js';
import { lift } from './landform.js'; import { quarryAt } from './settle_quarry.js'; import { dressCell, D } from './zone_dress.js'; import { mineGround } from './mine_sites.js'; import { depthOf } from './under.js';

const CS = 32;
const SURF = { GRASS: 0, DIRT: 1, ROAD: 2, ROCK: 3, WATER: 4, FARM: 5, ORE: 6, SNOW: 7, INTERIOR: 8, PAVE: 9 }; // PAVE : dalles des places et avenues (settle_grid.pave)
const EL = { NONE: 0, WATER: 1, FIRE: 2, OIL: 3, POISON: 4, BLOOD: 5, STEAM: 6, GAS: 7 };

function pack(surf, el, moist, cover, h, light, noise, flags, dur) {
  return (surf | (el << 4) | (moist << 7) | (cover << 10) | (h << 12) | (light << 14) | (noise << 17) | (flags << 20) | (dur << 24)) >>> 0;
}

const S = {}; let GN = 0; // échantillon biome réutilisé (zéro allocation) ; cases fabriquées depuis le début (getCell.n)
const TK = [0, 0, 0, 0.22, 0.6, 1], BR = [0, 0.02, 0.05, 0.14, 0.3, 0]; // par stade de reconquête : part des arbres du biome, ronces et fourrés en plus
// Biomes naturels (biome.js) + villes/routes (settlement.js) : lacs, rivières (ponts sur les routes), relief en terrasses,
// éboulis sur les pentes raides, forêts, marais, tourbières, névés, grèves, landes. Bourgs et clairières aplanis.
// Curiosités (biome_feat.js) : étangs, cercles de pierres, chaos rocheux, bosquets, bois brûlés, ruines, tanières.
function genCell(seed, x, y, mg = seed === hf.seed ? mineGround.wild() : null) { // mg : le sol des bouches de mine (mine_sites.js ; grid.mg quand on en a ouvert en jeu)
  GN++; const b = sampleBiome(seed, x, y, S), e = b.e, r = hash2D(x, y, seed ^ 0x9e37) & 0xffff, u = r / 65536, bi = b.b;
  const tc = townCell(x, y), road = tc >= TC.ROAD, built = tc >= TC.TOWN && !road; // rues, places, routes entre lieux / bourgs (settlement.js)
  const ef = e - b.c * Math.max(0, e - 0.46) * 0.9; // les lieux habités sont aplanis
  let surf = SURF.GRASS, cover = 0, h = ef < 0.5 ? 0 : ef < 0.61 ? 1 : ef < 0.72 ? 2 : 3, flags = 0;
  const tw = tc ? townWet(x, y) : 0; // mare, bief du moulin, bassin du port (settle_feat.js) : 1 eau, 2 verger
  const ft = tc ? null : featAt(seed, x, y), fc = ft ? featCode(ft, x, y, featAt.d) : 0, st = wildStatic(x, y); // stade de reconquête (wild.js)
  const pool = !tc && st > 3 && landAt.pool(seed, x, y, b); // mares du marais, trous d'eau noire de la tourbière (land.js) : jamais au pied d'une clôture ni d'un chemin
  const wet = e < 0.2 || b.rv || (pool && b.c < 0.5 && !fc) || fc === FC.WATER; // une curiosité assèche les mares sous elle
  if (road) { surf = paved(x, y) ? SURF.PAVE : SURF.ROAD; flags |= 4; if (wet || tw === 1) { const br = seed === hf.seed && bridgeAt(x, y); cover = br && br.quay && br.id >= 0 ? 0 : 3; h = 0; } } // couvert 3 = pont ou quai ; une berge remblayée (bridge_plan.js) est une route comme une autre
  else if (tw === 1 || b.rv === 2) { surf = SURF.WATER; h = 0; } // le chenal du fleuve ne se comble pas : aucun bourg ne le barre
  else if (built) { // bourg aplani, sans arbres : parcelles en terre battue, champs labourés, remparts bloquants
    surf = tc === TC.FARM ? SURF.FARM : tc === TC.TOWN ? SURF.GRASS : SURF.DIRT;
    if (tc === TC.WALL) { flags |= 1; cover = 3; } // couvert 3 : abri sans arbre dessiné (gfx_flora)
    else if (tw === 2) { cover = 2; flags |= 1; surf = SURF.GRASS; } // verger : arbres en rangs
  } else if (wet) { surf = SURF.WATER; h = 0; }
  else if (fc && fc !== FC.TREE && fc !== FC.ASH) { // curiosité : sol et obstacles propres, jamais d'arbre au hasard
    surf = fc === FC.SHORE || fc === FC.FLOOR ? SURF.DIRT : fc === FC.ROCK || fc === FC.BLOCK ? (u < 0.07 && fc === FC.ROCK ? SURF.ORE : SURF.ROCK) : fc === FC.WALL ? SURF.DIRT : SURF.GRASS;
    if (fc === FC.WALL || (fc === FC.BLOCK && ft.k !== FEAT.STONES && ft.k !== FEAT.RUIN)) { flags |= 1; cover = 3; } // pan de ruine, chaos, tanière ; pierres levées, puits, autels, chariots des ruines : là où leur modèle ferme (wildShut, plus bas)
    else if (fc === FC.SHORE && u < 0.6) cover = 1;
  } else {
    if (e < 0.24 || (b.w > 0.82 && u < 0.55) || bi === BIOME.SHORE) surf = bi === BIOME.SHORE && b.r > 0.62 ? SURF.ROCK : SURF.DIRT; // berge boueuse, grève de galets
    else if (b.s > 0.62 && b.c < 0.4) surf = u < 0.04 && e > 0.6 ? SURF.ORE : SURF.ROCK; // éboulis, falaises
    else if (bi === BIOME.MARSH || bi === BIOME.BOG) { surf = b.r < (bi === BIOME.BOG ? 0.7 : 0.5) ? SURF.DIRT : SURF.GRASS; if (u > 0.7) cover = 1; }
    else if (bi === BIOME.ALPINE) surf = b.r > 0.42 && !(b.cs < 0) ? SURF.SNOW : u < 0.08 ? SURF.ORE : SURF.ROCK; // névés entre les dalles nues (aucun sur une caldeira)
    else if (bi === BIOME.HIGHLAND) surf = e > 0.82 ? (u < 0.06 ? SURF.ORE : SURF.ROCK) : b.r > 0.62 ? SURF.ROCK : SURF.DIRT;
    else if (bi === BIOME.HEATH && b.r > 0.55) surf = SURF.DIRT;
    const up = tc ? 0 : lift(seed, x, y); if (up > 1.6 && lift.rocky(x, y) && b.r > 0.75 - Math.min(up, 6) * 0.1 && surf !== SURF.ORE) surf = SURF.ROCK; // crête de frontière, couronne du cratère : la roche perce (landform.js)
    const vg = tc ? -1 : variantOf.ground(b); if (vg >= 0 && surf !== SURF.ORE) surf = vg; // pierrier, alpage (biome_var.js)
    if ((fc === FC.ASH && u < 0.7) || (surf === SURF.GRASS && u < b.ca)) surf = SURF.DIRT; // bois brûlé ; terre de cendre du pays (b.ca, zone_canon.js : Frontière Maudite)
    else if (b.cr > 0 && (surf === SURF.GRASS || surf === SURF.DIRT) && u >= 1 - b.cr) surf = SURF.ROCK; // roche nue : caldeira, coteaux rocailleux, chaos de l'île PvP
    const dc = b.cw > 1 && !tc && !fc ? dressCell(seed, x, y, b) : 0; if (dc && surf !== SURF.ORE) surf = dc === D.BENCH ? SURF.ROCK : dc === D.FALLOW ? SURF.DIRT : surf === SURF.ROCK ? surf : SURF.GRASS; // haies et pièces du bocage, bancs des coteaux (zone_dress.js)
    if (dc === D.HEDGE || dc === D.TRUNK) { cover = dc === D.TRUNK && TK[st] ? 2 : 1; if (cover === 2) flags |= 1; } // haie taillée près des hommes : pas d'arbre adulte
    else if (surf !== SURF.ROCK && surf !== SURF.ORE && surf !== SURF.SNOW && tc !== TC.CLEAR && dc !== D.PASTURE && dc !== D.FALLOW) { // accotements des routes dégagés
      const t = fc === FC.TREE ? 1 : treeChance(b) * TK[st], k = (hash2D(x, y, seed ^ 0x7f1) & 0xffff) / 65536; // près des hommes : pas d'arbre adulte, jeunes arbres au fourré
      if (k < t) { cover = 2; flags |= 1; }
      else if (cover === 0 && fc !== FC.ASH && k < t + (bi === BIOME.HEATH ? 0.14 : bi === BIOME.SHORE ? 0.2 : b.f * 0.12 + (b.w > 0.6 ? 0.1 : 0)) + BR[st] * (0.4 + b.m) + (st > 2 ? variantOf.brush(b) : 0)) cover = 1; // broussailles, roseaux ; ronces et fourrés là où l'on n'entretient plus
      if (b.cs > 0 && !tc) { if (cover === 2) surf = SURF.DIRT; else { surf = b.r > 0.68 - b.cs * 0.4 ? SURF.SNOW : SURF.ROCK; cover = 0; } } // Pics Glaciaires : nappes de neige trouées de dalles (bruit lissé, pas un damier de cases), terre gelée sous les arbres, jamais sur une route
    }
  }
  const qo = quarryAt(seed, x, y); if (qo && surf !== SURF.WATER) { surf = qo === 'stone' ? SURF.ROCK : SURF.ORE; cover = 0; flags &= ~1; } // carrière à ciel ouvert (settle_quarry.js)
  if (townSolid.walk(x, y)) { flags |= 1; cover = 3; } // maison, puits, étal, charrette… : ferme le passage là où son modèle le couvre (town_solid.js, foot.js)
  if (ft && surf !== SURF.WATER && wildShut(ft, x, y)) { flags |= 1; cover = 3; } // curiosité du dehors (wild_solid.js)
  const mc = mg && !tc ? mg.get(mineGround.key(x, y)) : 0; if (mc && surf !== SURF.WATER) { surf = mc === 2 ? SURF.DIRT : SURF.ROCK; cover = mc === 1 ? 3 : 0; flags = mc === 1 ? flags | 1 : flags & ~1; } // bouche d'une mine : elle ferme ses cases, le devant est battu, la roche affleure
  const moist = surf === SURF.WATER ? 7 : Math.min(7, (b.m * 7 + (bi === BIOME.MARSH || bi === BIOME.BOG ? 2 : 0) + (b.w > 0.6 ? 1 : 0)) | 0);
  return pack(surf, 0, moist, cover, h, (r >> 8) & 7, surf === SURF.WATER ? (b.rv === 2 ? 2 : e >= 0.2 ? 1 : 0) : st, flags, 0); // bits 17-19 : nature de l'eau (en-tête), sinon stade de reconquête
}

// La case est-elle de l'eau ? Exactement ce que dirait genCell, sans la fabriquer : les bêtes cherchent la berge la plus proche sur des
// dizaines de milliers de cases (wild_water.js), et il y suffit de l'altitude et de la rivière, lues une fois au lieu de trois, sans sol
// ni forêt ni lisière. Seules les cases basses où un marais peut porter une mare sont fabriquées. WB : ce qui a été lu, par bloc de 32
// cases (1 à sec, 2 eau) ; le terrain ne change pas, la table sert donc à toutes les parties de cette graine.
const WB = new Map(); let WS = -1, WK = -1, WA = null, WN = 0; // WN : cases lues depuis le début (getCell.water.n)
const fens = (seed, x, y) => vnoise(x, y, 7, (seed ^ 0x9001) >>> 0) * 0.94 + vnoise(x, y, 4, (seed ^ 0x9002) >>> 0) * 0.06 < 0.37; // landAt.pool, à son seuil le plus large
function wetAt(seed, x, y) {
  const tc = townCell(x, y); WN++; if (tc >= TC.ROAD) return false; if (tc && townWet(x, y) === 1) return true;
  const q = elev.at(seed, x, y, 0), e = q.e; if (q.rv === 2) return true; if (tc >= TC.TOWN) return false;
  if (e < 0.2 || q.rv) return true; if (tc) return false;
  const ft = featAt(seed, x, y), fc = ft ? featCode(ft, x, y, featAt.d) : 0; if (fc) return fc === FC.WATER;
  return e < 0.38 && fens(seed, x, y) && (genCell(seed, x, y) & 15) === SURF.WATER; // marais et tourbière : au-dessous de 0,38 seulement (land.pick)
}

// Un chunk se remplit case par case, à la première lecture (genCell est pure : même monde, dans n'importe quel ordre). Avant, une seule
// case lue générait les 1 024 du chunk : 15 à 30 ms d'un coup, une image figée chaque fois qu'on changeait de chunk en marchant.
export function createChunkCache(seed, capacity = 16) { // capacity : chunks gardés (8 Ko chacun)
  return { seed: seed >>> 0, cap: Math.max(16, Math.min(256, capacity | 0)), cs: CS, map: new Map(), edits: new Map(), active: new Set(), winter: false, sparse: null, n: 0, lk: -1, la: null, ways: null };
}

// Chemins construits (ways.js) : une couche entre le terrain et les retouches, ekey -> 1 sentier, 2 route, 3 parvis. La case y prend les mêmes
// bits qu'une route tracée (drapeau Route, sol nu, arbre abattu) ; l'eau et le dur (maison, mur, roche levée) restent ce qu'ils sont.
const WAYS = [0, SURF.ROAD, SURF.ROAD, SURF.PAVE];
const over = (v, w) => ((v & 15) === SURF.WATER || ((v >> 20) & 1 && ((v >> 10) & 3) !== 2) ? v : ((v & ~(15 | (3 << 10) | (7 << 17) | (1 << 20))) | WAYS[w] | (4 << 20)) >>> 0);

const NONE = -1; // case pas encore calculée (une vraie case est un entier positif de 32 bits)
function chunk(c, cx, cy) {
  const k = (cx + 4096) * 8192 + cy + 4096; if (k === c.lk) return c.la; // presque toujours le même chunk que la lecture d'avant
  let e = c.map.get(k);
  if (!e) {
    if (c.map.size >= c.cap) { let ok = 0, ou = Infinity; for (const [q, o] of c.map) if (o.u < ou) { ou = o.u; ok = q; } c.map.delete(ok); } // le moins récemment lu
    c.map.set(k, e = { a: new Float64Array(CS * CS).fill(NONE), u: 0 });
  }
  e.u = ++c.n; c.lk = k; c.la = e.a;
  return e.a;
}

const ekey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;

const SOLID = ((1 << 20) | (3 << 10) | (3 << 12) | SURF.ROCK) >>> 0;
// Les 32 dernières cases changées et la dalle de 16 cases touchée, pour qui garde un tracé (cart_lane.js) ; jamais sauvées.
function touched(c, x, y) {
  const R = c.recent || (c.recent = { n: 0, q: new Int32Array(64), at: new Map() }), j = (R.n++ & 31) * 2; R.q[j] = x; R.q[j + 1] = y; R.at.set(((x >> 4) + 2048) * 4096 + (y >> 4) + 2048, R.n);
}
function baseCell(c, x, y) { // sous terre (under.js) : galerie ou roche, dit la mine (mine_map.js) ; en surface : le terrain, puis les chemins construits (ways.js)
  if (x < -1024) return c.ug ? c.ug.cell(x, y) : SOLID; if (c.fallen) { const q = c.fallen.get(ekey(x, y)); if (q !== undefined) return q; } // tablier tombé : l'eau qu'il cachait (bridge_state.js)
  const w = c.ways ? c.ways.get(ekey(x, y)) : 0, v = genCell(c.seed, x, y, c.mg || undefined), b = c.built ? c.built.get(ekey(x, y)) : 0; return b ? plot(v, b) : w ? over(v, w) : v;
}
const plot = (v, b) => ((v & ~(15 | (3 << 10) | (7 << 17) | (7 << 20))) | SURF.DIRT | (b === 2 ? (3 << 10) | (1 << 20) : b === 3 ? 1 << 20 : 0)) >>> 0; // chantier (1) : terre battue ; un tas (3) barre le pas ; maison bâtie en jeu (2) : close, comme une parcelle de bourg (works.js)
export function getCell(c, x, y) {
  const k = ekey(x, y), e = c.edits.get(k);
  if (e !== undefined) return e; if (x < -1024) return baseCell(c, x, y);
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), a = chunk(c, cx, cy), i = (y - cy * CS) * CS + (x - cx * CS), v = a[i];
  return v === NONE ? (a[i] = baseCell(c, x, y)) : v;
}
getCell.water = (c, x, y) => { // la case (x, y) est-elle de l'eau ? comme (getCell(c, x, y) & 15) === 4, retouches comprises, sans remplir de chunk
  if (c.edits.size) { const e = c.edits.get(ekey(x, y)); if (e !== undefined) return (e & 15) === SURF.WATER; }
  if (x < -1024 || (c.fallen && c.fallen.size && c.fallen.has(ekey(x, y)))) return (getCell(c, x, y) & 15) === SURF.WATER;
  const bx = x >> 5, by = y >> 5, k = (bx + 4096) * 8192 + by + 4096; if (c.seed !== WS) { WB.clear(); WS = c.seed; WK = -1; }
  if (k !== WK) { WA = WB.get(k); if (!WA) WB.set(k, WA = new Uint8Array(1024)); WK = k; }
  const i = (y & 31) << 5 | (x & 31); return (WA[i] || (WA[i] = wetAt(c.seed, x, y) ? 2 : 1)) === 2;
};
getCell.n = () => GN; getCell.water.n = () => WN; // une lecture neuve coûte cent fois une case déjà connue : l'éclaireur compte les premières
// Lecture clairsemée (peuplement, recherches lointaines) : chaque case est de toute façon calculée seule ; le drapeau reste, ses lecteurs le testent.
getCell.sparse = (c, on) => { c.sparse = on ? new Map() : null; };
// Indice de structure d'une case (1..255, 0 = aucune). Les bits 24-31 sont la durée de l'élément quand il y en a un (grisou, feu, sang…) :
// les lire comme une structure faisait surgir un bloc brun de 3 m sur le rocher fouillé (render3d) et trompait collisions, prises, portes.
getCell.sidx = (v) => ((v >> 4) & 7 ? 0 : v >>> 24);
getCell.way = (c, x, y) => (c.ways && c.ways.get(ekey(x, y))) || 0; // 0 rien, 1 sentier, 2 route, 3 parvis construits
getCell.base = baseCell; // la case sans ses retouches (chemins compris)
getCell.lay = (c, x, y, w) => { // pose (w > 0) ou retire (0) un chemin construit : la case est relue au prochain passage
  const k = ekey(x, y), M = c.ways || (c.ways = new Map()); if (w) M.set(k, w); else M.delete(k); stale(c, x, y);
};
function stale(c, x, y) { touched(c, x, y); const cx = Math.floor(x / CS), cy = Math.floor(y / CS), e = c.map.get((cx + 4096) * 8192 + cy + 4096); if (e) e.a[(y - cy * CS) * CS + (x - cx * CS)] = NONE; }
getCell.site = (c, x, y) => (c.built ? c.built.get(ekey(x, y)) | 0 : 0); // 1 chantier ou cour, 2 maison bâtie en jeu, 3 un tas (town_yard.js)
getCell.raise = (c, x, y, w) => { const k = ekey(x, y), M = c.built || (c.built = new Map()); if (w) { M.set(k, w); c.edits.delete(k); } else M.delete(k); stale(c, x, y); }; // une maison qu'on bâtit (works.js) : rien dans les retouches sauvées
getCell.fell = (c, x, y) => !!c && !!c.fallen && c.fallen.size > 0 && c.fallen.has(ekey(x, y)); // plus de tablier ici ?
getCell.fall = (c, x, y, v) => { const k = ekey(x, y), M = c.fallen || (c.fallen = new Map()); if (v) { M.set(k, v >>> 0); c.edits.delete(k); c.active.delete(k); } else M.delete(k); M.rev = (M.rev | 0) + 1; stale(c, x, y); }; // un tablier tombe (v : l'eau dessous) ou se repose (0) : rien dans les retouches sauvées

export function setCell(c, x, y, v) {
  v >>>= 0;
  c.edits.set(ekey(x, y), v);
  if ((v >> 4) & 7) c.active.add(ekey(x, y)); if (depthOf(x)) return;
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), a = chunk(c, cx, cy), i = (y - cy * CS) * CS + (x - cx * CS), o = a[i]; a[i] = v;
  if ((o ^ v) & 0x700000 || ((o & 15) === 4) !== ((v & 15) === 4) || getCell.sidx(o) !== getCell.sidx(v)) touched(c, x, y); // obstacle, eau, route ou ouvrage changé (pas l'herbe qui brûle)
}

// Une retouche redevenue identique au terrain d'origine (objet remis à sa place, movables.js) est oubliée : elle ne pèse plus dans la sauvegarde.
setCell.tidy = (c, x, y) => { const k = ekey(x, y); if (c.edits.get(k) === baseCell(c, x, y)) { c.edits.delete(k); c.active.delete(k); } return !c.edits.has(k); };

export function getCover(c, x, y, fromX = x, fromY = y) {
  const sx = Math.sign(fromX - x), sy = Math.sign(fromY - y);
  const own = (getCell(c, x, y) >> 10) & 3;
  const adj = sx || sy ? (getCell(c, x + sx, y + sy) >> 10) & 3 : 0;
  const lvl = Math.max(own, adj);
  return lvl >= 2 ? 50 : lvl === 1 ? 25 : 0;
}

const DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
export function isFlanking(ax, ay, tx, ty, tFacing = 0) {
  const d = DIRS[tFacing & 7], vx = ax - tx, vy = ay - ty;
  return d[0] * vx + d[1] * vy <= 0 && (vx || vy) !== 0;
}

export function stepElements(c, prng) {
  const out = [];
  const keys = Array.from(c.active);
  for (const k of keys) {
    const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16;
    let v = getCell(c, x, y);
    const el = (v >> 4) & 7;
    let dur = v >>> 24;
    if (!el) { c.active.delete(k); continue; }
    if (el === EL.FIRE) {
      for (let i = 0; i < 8; i += 2) {
        const nx = x + DIRS[i][0], ny = y + DIRS[i][1], n = getCell(c, nx, ny), ne = (n >> 4) & 7, ns = n & 15;
        if (ne === EL.GAS) { out.push({ t: 'explosion', x: nx, y: ny }); setCell(c, nx, ny, (n & ~0xff000070) | (EL.FIRE << 4) | (2 << 24)); }
        else if (ne === EL.OIL || (ne === 0 && ns === SURF.GRASS && ((n >> 7) & 7) < 4 && prng() < 0.15)) {
          setCell(c, nx, ny, ((n & ~0xff000070) | (EL.FIRE << 4) | (6 << 24)) >>> 0);
        } else if (ne === EL.WATER) { setCell(c, x, y, ((v & ~0xff000070) | (EL.STEAM << 4) | (2 << 24)) >>> 0); dur = -1; break; }
      }
      if (dur < 0) continue;
    }
    dur--;
    if (dur <= 0) {
      const surf = el === EL.FIRE && (v & 15) === SURF.GRASS ? SURF.DIRT : v & 15;
      v = ((v & ~0xff00007f) | surf) >>> 0;
      setCell(c, x, y, v); c.active.delete(k);
    } else setCell(c, x, y, ((v & 0x00ffffff) | (dur << 24)) >>> 0);
  }
  return out;
}

export function checkClearance(c, x, y, r = 3) {
  for (let dy = -r + 1; dy < r; dy++) for (let dx = -r + 1; dx < r; dx++) {
    const v = getCell(c, x + dx, y + dy), s = v & 15;
    if ((v >> 20) & 1 || s === SURF.WATER || s === SURF.ROCK || (v >> 4) & 7) return false;
  }
  return true;
}
