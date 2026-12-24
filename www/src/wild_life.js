// www/src/wild_life.js — Vie sauvage et lieux de regroupement hors des bourgs (pur, 0 DOM/Three/aléa : tout dérive de la graine).
// Meutes de loups en forêt (une louve dominante + la meute), hardes de cerfs dans les prés, laies et marcassins, ours solitaires
// en altitude, camps de brigands près des routes (embuscades), camps de chasseurs en lisière. Chaque groupe a une tanière / un feu
// (ext.den, ext.home, ext.hearth, ext.lead = chef suivi par les autres) : npc_routine en tire territoire, sommeil et déplacements.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, setNpc, hash2D } from './state.js';
import { checkClearance } from './grid.js';
import { sampleBiome, BIOME } from './biome.js';
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { generateUniqueNpcProfile } from './progression.js';
import { placeModule } from './building.js';
import { gatherSpots } from './biome_feat.js';
import { livable, wetFor } from './wild_water.js'; import { wildOk } from './zone_lairs.js';
const SPOT = { stag: [1, 2], boar: [1, 5], wolf: [8, 4], bear: [8, 4] }; // curiosités où l'espèce se rassemble : étang / clairière / bosquet, tanière / chaos rocheux

const FL = MATH_CAPS.FLAGS, B = BIOME;
// k : espèce / camp, v : beastVar (0 loup, 1 sanglier, 2 ours, 3 cerf), n : nb de groupes, d : distance au départ, sz : taille
export const WILD = [
  { k: 'stag', v: 3, n: 4, bio: [B.MEADOW, B.HEATH], d: [12, 150], sz: [2, 4] },
  { k: 'boar', v: 1, n: 4, bio: [B.DEEPWOOD, B.MEADOW, B.MARSH], d: [18, 150], sz: [3, 4] },
  { k: 'wolf', v: 0, n: 4, bio: [B.PINEWOOD, B.DEEPWOOD], d: [30, 170], sz: [3, 5] },
  { k: 'bear', v: 2, n: 2, bio: [B.HIGHLAND, B.PINEWOOD, B.DEEPWOOD], d: [40, 180], sz: [1, 1] },
  { k: 'bandit', n: 2, bio: [B.MEADOW, B.HEATH, B.PINEWOOD, B.DEEPWOOD], d: [28, 170], sz: [3, 5], road: [3, 18] },
  { k: 'hunter', n: 2, bio: [B.PINEWOOD, B.DEEPWOOD, B.MEADOW], d: [16, 150], sz: [2, 2] }
];
const ORDER = [4, 5, 3, 0, 1, 2]; // les plus exigeants d'abord (un camp veut une route, un ours une hauteur), puis le gibier ; les meutes prennent le reste
const RING = [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, 2], [2, -2]];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

function roadDist(x, y) { // distance (cases) à la route la plus proche + la case de route elle-même
  let bd = 1e9, bx = x, by = y;
  for (const r of ROADS) for (let j = 0; j < r.cells.length; j += 2) { const d = Math.max(Math.abs(r.cells[j] - x), Math.abs(r.cells[j + 1] - y)); if (d < bd) { bd = d; bx = r.cells[j]; by = r.cells[j + 1]; } }
  return [bd, bx, by];
}

// Emplacement de tanière / camp : biome voulu (assoupli après 80 essais), loin des bourgs et des autres groupes. Une bête choisit,
// parmi les lieux possibles, celui qui la fait le mieux vivre : de quoi manger, de l'eau à portée, un couvert (wild_water.livable).
const SITE = { spots: 4, all: 8, feat: 0.3 }; // curiosités puis lieux tirés que la bête compare ; ce que vaut un point de rassemblement naturel
function site(s, g, gi, sx, sy, dens) {
  const o = {}, sp = SPOT[g.k] ? gatherSpots(s.seed, sx, sy, 190, SPOT[g.k]) : [], beast = g.v !== undefined, cand = [];
  for (let q = 0; q < sp.length && cand.length < SITE.spots; q++) { // d'abord un point de rassemblement naturel (biome_feat.js) : point d'eau des hardes, tanière des meutes
    const f = sp[(q + gi * 3) % sp.length], e = f.k === 1 ? f.r : 0;
    for (const [ox, oy] of [[e, 0], [-e, 0], [0, e], [0, -e]]) {
      const x = f.x + ox, y = f.y + oy, d = Math.hypot(x - sx, y - sy);
      if (d < g.d[0] || d > g.d[1] || dens.some((w) => Math.hypot(w[0] - x, w[1] - y) < 16) || !wildOk(s.seed, g.k, x, y) || !checkClearance(s.grid, x, y, 2)) continue;
      if (!beast) return { x, y, road: null, feat: f.k };
      cand.push({ x, y, road: null, feat: f.k }); break;
    }
  }
  for (let t = 0; t < 240 && cand.length < SITE.all; t++) {
    const h = hash2D(gi * 131 + t, g.k.length * 7 + gi, s.seed) >>> 0, x = -40 + (h % 200), y = -40 + ((h >>> 8) % 180), d = Math.hypot(x - sx, y - sy);
    if (d < g.d[0] || d > g.d[1] || townCell(x, y) || !wildOk(s.seed, g.k, x, y)) continue; // loups et brigands dès la Z2, ours dès la Z3 (zone_lairs.js)
    if ([...SETTLEMENTS, ...SITES].some((T) => Math.hypot(T.x - x, T.y - y) < T.r + (g.k === 'bandit' ? 20 : 12))) continue; // ni dans un bourg ni sur un lieu (repaire, camp…)
    if (dens.some((q) => Math.hypot(q[0] - x, q[1] - y) < 16)) continue;
    if (t < 80 && !g.bio.includes(sampleBiome(s.seed, x, y, o).b)) continue;
    let road = null;
    if (g.road) { const [rd, rx, ry] = roadDist(x, y); if (rd < g.road[0] || rd > g.road[1]) continue; road = [rx, ry]; }
    if (!checkClearance(s.grid, x, y, 2)) continue;
    if (!beast) return { x, y, road };
    cand.push({ x, y, road });
  }
  let best = null, bv = -1e9;
  for (const c of cand) { if (!wetFor(s, g.k, c.x, c.y)) continue; const v = livable(s, g.k, c.x, c.y) + (c.feat ? SITE.feat : 0); if (v > bv) { bv = v; best = c; } }
  return best; // aucun lieu où boire : ce groupe-là ne naît pas
}

function spawnAt(s, x, y, taken, npc) {
  for (const [dx, dy] of RING) {
    const xx = x + dx, yy = y + dy, k = xx * 4096 + yy;
    if (taken.has(k) || (s.blocked && s.blocked(xx, yy)) || !checkClearance(s.grid, xx, yy, 1)) continue;
    taken.add(k);
    return dispatchIntent(s, { type: 'spawn', npc: { gridX: xx, gridY: yy, zone: 1, ...npc } });
  }
  return -1;
}

function group(s, g, gid, at, taken) {
  const h = hash2D(at.x, at.y, s.seed ^ 0x3a17) >>> 0, size = g.sz[0] + (h % (g.sz[1] - g.sz[0] + 1)), den = [at.x, at.y], ids = [];
  let fire = null;
  if (g.k === 'bandit' || g.k === 'hunter') { // camp : feu au centre, couchages autour
    fire = [at.x, at.y]; taken.add(at.x * 4096 + at.y);
  }
  for (let m = 0; m < size; m++) {
    const lead = m === 0, hm = hash2D(gid, m, s.seed) >>> 0, a = (m / size) * Math.PI * 2, r = fire ? 2 : m ? 1 : 0;
    const hx = Math.round(at.x + Math.cos(a) * r), hy = Math.round(at.y + Math.sin(a) * r);
    let i;
    if (g.v !== undefined) {
      const young = !lead && (g.k === 'boar' || g.k === 'stag' ? m >= 2 || hm % 3 === 0 : hm % 4 === 0); // marcassins / faons / louveteaux
      i = spawnAt(s, hx, hy, taken, { faction: 3, bitFlags: FL.BEAST, beastVar: g.v, stage: young ? 0 : 1, copper: 0 });
      if (i < 0) continue;
      if (young) setNpc(s, i, { hp: 45, maxHp: 45 });
      if (g.v === 0 || g.v === 2) setNpc(s, i, { hunger: 70 + (hm % 90) }); // les prédateurs ne naissent pas repus (eco_hunt.js)
    } else {
      const bandit = g.k === 'bandit';
      i = spawnAt(s, hx, hy, taken, { faction: bandit ? 2 : 1, bitFlags: bandit ? FL.HOSTILE : FL.CIVIL, copper: 6 + (hm % 40) });
      if (i < 0) continue;
      generateUniqueNpcProfile(s, i);
      const disc = bandit ? [0, 6, 7, 0, 7][m % 5] : 6;
      setNpc(s, i, { primaryDisc: disc, level: bandit ? (lead ? 10 + (hm % 3) : 3 + (hm % 5)) : 4 + (hm % 4) });
      s.ext[i].cls = disc;
    }
    const e = ext(s, i);
    Object.assign(e, { den, home: [hx, hy], grp: gid, lead: ids.length ? ids[0] : -1 });
    if (fire) { e.hearth = fire; e.work = at.road || [at.x + ((hm % 9) - 4) * 2, at.y + (((hm >>> 4) % 9) - 4) * 2]; }
    ids.push(i);
  }
  if (fire && ids.length) placeModule(s, ids[0], 'campfire', fire[0], fire[1], { free: true });
  return ids.length;
}

// Peuple la nature autour du départ (sx, sy). Retourne le nombre de créatures et de PNJ créés.
export function populateWild(s, sx, sy) {
  const taken = new Set([sx * 4096 + sy]), dens = [[sx, sy]];
  let n = 0, gid = 1;
  ORDER.forEach((gi) => { const g = WILD[gi];
    for (let k = 0, m = Math.round(g.n * (populateWild.more[g.k] || 1)); k < m; k++) { // plus de groupes : la faune compte vraiment dans le biome (fil « êtres autonomes »)
      const at = site(s, g, gi * 10 + k, sx, sy, dens);
      if (!at) continue;
      dens.push([at.x, at.y]); n += group(s, g, gid++, at, taken);
    }
  });
  return n;
}
populateWild.more = { stag: 4, boar: 4, wolf: 2, bear: 3, bandit: 2, hunter: 1.5 }; // groupes de départ par espèce, en plus de WILD.n (mesuré par tools/crowd.mjs et tools/fauna.mjs)
