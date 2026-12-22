// www/src/ruin_plan.js — Plan des ruines (pur) : ce que chaque ruine a été (hameau, ferme, chapelle, tour, domaine, mine) et
// pourquoi elle est tombée (pillage, guerre, bête, incendie, peste, famine, éboulement). Rien au hasard : tout dérive de la graine
// de la curiosité (biome_feat FEAT.RUIN). On en tire les cases (murs, portes, dalles, autel) et les traces de la chute.
// biome_feat.featCode / featProps délèguent ici ; ruin_past.js raconte l'histoire, ghosts.js réveille les morts.
import { hash2D } from './state.js';

export const RUIN = Object.freeze({ HAMLET: 0, FARM: 1, CHAPEL: 2, TOWER: 3, MANOR: 4, MINE: 5, FORT: 6, FIELD: 7 });
export const FALL = Object.freeze({ RAID: 0, WAR: 1, BEAST: 2, FIRE: 3, PLAGUE: 4, FAMINE: 5, COLLAPSE: 6 });
export const VIOLENT = Object.freeze([1, 1, 1, 1, 0, 0, 0]); // morts tués (et laissés là) ; peste, famine, éboulement : non
const W = 8, FL = 9, BL = 4, RK = 5, CL = 2; // codes FC de biome_feat (pas d'import : biome_feat importe ce module)
const BY_BIO = [[0, 1, 1, 2], [0, 4, 2, 3], [0, 4, 2, 0], [1, 2, 0], [3, 5, 3, 0], [2, 3, 1, 0], [0, 1, 2], [2, 1], [5, 3], [0, 3]];
const FALLS = [[0, 4, 3, 5, 2], [0, 5, 2, 3], [0, 4, 3], [1, 1, 0, 3], [1, 0, 3, 4], [6, 6, 2, 5]]; // causes plausibles par type
const BREACH = [0.38, 0.38, 0.26, 0.26, 0.26, 0.15, 0.15];
const DOOR = [[-2, 0], [-1, 0], [0, 3], [0, 2], [0, 2], [0, -2]]; // porte principale (repère local, le sud = ly > 0)
const HEART = [[1, -2], [-2, -1], [0, -2], [0, 0], [0, 0], [0, -1]]; // puits, âtre, autel, cœur de la tour, grand-salle, galerie
const CACHE = [[2, 1], [-1, -1], [0, -1], [1, 0], [2, 1], [-1, 0]]; // là où l'on a caché ce qui comptait (sous les dalles)
const hx = (x, y, k) => (hash2D(x, y, k) >>> 0) / 4294967296;
const memo = new WeakMap();

function info(f) { // type, chute, quart de tour : calculés une fois par curiosité
  let i = memo.get(f); if (i) return i;
  const h = f.h >>> 0, u = hx(f.x, f.y, h ^ 0x2b1), v = hx(f.y, f.x, h ^ 0x7c3), list = BY_BIO[f.bio] || BY_BIO[0];
  let kind = list[(h >>> 9) % list.length];
  if (f.z >= 5 && u < 0.55) kind = u < 0.3 ? RUIN.TOWER : RUIN.MANOR; // Frontière Maudite : places fortes tombées devant les Cendres
  const fl = FALLS[kind];
  let fall = fl[(h >>> 13) % fl.length];
  if (f.z >= 5 && v < 0.6 && kind !== RUIN.MINE) fall = FALL.WAR; else if (f.z >= 4 && v < 0.22) fall = FALL.BEAST; // le wyrm chasse loin des bourgs
  i = Object.freeze({ kind, fall, q: Math.round((f.rot || 0) / (Math.PI / 2)) & 3 }); memo.set(f, i); return i;
}
export const ruinKind = (f) => info(f).kind;
export const ruinFall = (f) => info(f).fall;

export function toLocal(f, x, y, out = [0, 0]) {
  const dx = x - f.x, dy = y - f.y, q = info(f).q;
  if (q === 0) { out[0] = dx; out[1] = dy; } else if (q === 1) { out[0] = dy; out[1] = -dx; } else if (q === 2) { out[0] = -dx; out[1] = -dy; } else { out[0] = -dy; out[1] = dx; }
  return out;
}
export function toWorld(f, lx, ly, out = [0, 0]) {
  const q = info(f).q;
  if (q === 0) { out[0] = f.x + lx; out[1] = f.y + ly; } else if (q === 1) { out[0] = f.x - ly; out[1] = f.y + lx; } else if (q === 2) { out[0] = f.x - lx; out[1] = f.y - ly; } else { out[0] = f.x + ly; out[1] = f.y - lx; }
  return out;
}

const box = (lx, ly, x0, y0, x1, y1) => lx < x0 || lx > x1 || ly < y0 || ly > y1 ? 0 : lx === x0 || lx === x1 || ly === y0 || ly === y1 ? W : FL;
function cottage(lx, ly, cx, cy) { const c = box(lx, ly, cx - 1, cy - 1, cx + 1, cy + 1); return c === W && lx === cx && ly === cy + 1 ? FL : c; }

// Case du plan intact (avant la ruine) : W mur, FL sol, BL bloc (puits, autel, meule), RK roche, 0 rien de bâti.
export function planAt(kind, lx, ly) {
  switch (kind) {
    case RUIN.HAMLET: return lx === 1 && ly === -2 ? BL : cottage(lx, ly, -2, -1) || cottage(lx, ly, 2, 1);
    case RUIN.FARM: { if (lx === 2 && ly === -1) return BL; const c = box(lx, ly, -3, -2, 0, 0); return c === W && lx === -1 && ly === 0 ? FL : c; }
    case RUIN.CHAPEL: { if (lx === 0 && ly === -2) return BL; const c = box(lx, ly, -1, -3, 1, 3); return c === W && lx === 0 && ly === 3 ? FL : c; }
    case RUIN.TOWER: { const r = Math.hypot(lx, ly); return r < 1.45 || (lx === 0 && ly > 0 && r < 2.9) ? FL : r < 2.9 ? W : 0; }
    case RUIN.MANOR: { if (!lx && !ly) return BL; if (!lx && ly === -1) return W; const c = box(lx, ly, -3, -2, 3, 2); return c === W && !lx && ly === 2 ? FL : c; }
    case RUIN.MINE: {
      if (ly <= -4) return RK; // la colline au-dessus
      if (ly === -3 || (ly === -2 && Math.abs(lx) >= 2)) return BL; // front de taille
      if (ly === -2) return lx ? RK : FL;
      if (lx >= 2 && lx <= 3 && ly >= 1 && ly <= 2) return RK; // terril
      return Math.abs(lx) <= 1 && ly >= -1 && ly <= 1 ? FL : 0;
    }
    default: return 0;
  }
}

const isDoor = (k, lx, ly) => { const d = DOOR[k]; return (lx === d[0] && ly === d[1]) || (k === RUIN.HAMLET && lx === 2 && ly === 2); };
const _l = [0, 0];
// Code FC de la ruine f sur la case (x, y) à la distance relative d : murs éventrés selon la chute, porte toujours ouverte.
export function ruinCode(f, x, y, d) {
  if (d > 1.1) return 0;
  const i = info(f), l = toLocal(f, x, y, _l), c = planAt(i.kind, l[0], l[1]);
  if (!c) return d < 1 ? CL : 0;
  if (c === W && (isDoor(i.kind, l[0], l[1]) || hx(x, y, f.h) < BREACH[i.fall])) return FL;
  return c;
}

// Repères de la ruine en cases du monde : porte, cœur (autel, âtre, puits), cache sous les dalles, ossements des morts.
export function ruinSpots(f) {
  const i = info(f), w = (p) => toWorld(f, p[0], p[1], [0, 0]), door = DOOR[i.kind];
  return { door: w(door), heart: w(HEART[i.kind]), cache: w(CACHE[i.kind]), remains: w([door[0] + 0.6, door[1] + (i.kind === RUIN.MINE ? 1.2 : 0.9)]) };
}

// Décors : murs restés debout, ce qui faisait le lieu, puis les traces de sa chute. P(clé, x, y, lacet, échelle).
export function ruinProps(f, P) {
  const i = info(f), k = i.kind, qy = i.q * Math.PI / 2, wv = [0, 0];
  const put = (key, lx, ly, rot = 0, sx = 1) => { toWorld(f, lx, ly, wv); P(key, wv[0], wv[1], rot - qy, sx); };
  const u = (n) => hx(f.x + n, f.y - n, f.h ^ 0x51);
  for (let ly = -4; ly <= 4; ly++) for (let lx = -4; lx <= 4; lx++) {
    toWorld(f, lx, ly, wv); const d = Math.hypot(lx, ly) / f.r;
    if (ruinCode(f, wv[0], wv[1], d) !== W) continue;
    const s = 0.75 + hx(wv[0], wv[1], f.h ^ 0x3d) * 0.35;
    if (k === RUIN.TOWER) put('ruin_wall_01', lx, ly, Math.atan2(-lx, -ly), s);
    else put('ruin_wall_01', lx, ly, planAt(k, lx - 1, ly) === W || planAt(k, lx + 1, ly) === W ? 0 : Math.PI / 2, s);
  }
  if (k === RUIN.HAMLET) { put('prop_well', 1, -2, u(1) * 6); put('rubble_pile', -2, -1, u(2) * 6, 0.6); put('rubble_pile', 2, 1, u(3) * 6, 0.5); put('fence_wood', -2.6, 2.4, 0, 1.6); put('prop_cart_02', 3.4, -1.6, 1.2); }
  else if (k === RUIN.FARM) { put('haystack', 2, -1, u(1) * 6, 0.8); put('fence_wood', 1.5, 1.6, 0, 1.9); put('fence_wood', 3.3, 0.3, Math.PI / 2, 1.9); put('fence_wood', 1.5, -2.6, 0, 1.9); put('prop_cart_02', 2.2, 2.8, 0.4); put('prop_barrel_02', -3.6, 0.9, u(2) * 6); }
  else if (k === RUIN.CHAPEL) { put('archway_stone', 0, 3, 0); put(f.h & 0x100 ? 'shrine_z1' : 'statue_broken', 0, -2, 0); for (let n = -1; n <= 1; n++) put('tombstone_01', 2.8, n * 1.6, 0, 0.9); put('pillar_broken', -2.6, -3.1, u(3) * 6); }
  else if (k === RUIN.TOWER) { put('archway_stone', 0, 2, 0); put('rubble_pile', 0, 0, u(1) * 6, 0.9); put('pillar_broken', -3.4, 1.4, u(2) * 6, 0.9); }
  else if (k === RUIN.MANOR) { put('archway_stone', 0, 2, 0); put('pillar_broken', 0, 0, u(1) * 6); put('statue_broken', 0, 3.6, Math.PI); put('prop_crate_02', 2.4, 0.5, u(2) * 6, 0.8); put('int_table_wood', -2, -1, 0.3, 0.9); }
  else if (k === RUIN.MINE) { put('cave_entrance', 0, -2.4, 0); put('ore_iron', 1.6, 0.4, u(1) * 6); put('rubble_pile', 2.5, 1.5, u(2) * 6, 1.2); put('prop_cart_02', -1.5, 1, 0.3); for (let n = -3; n <= 3; n += 1.5) put('rock_large', n, -3.2 - u(n + 9) * 0.4, u(n + 5) * 6, 0.9 + u(n + 7) * 0.5); put('rock_large', -2.6, -2.1, u(8) * 6, 0.8); put('rock_large', 2.6, -2.1, u(9) * 6, 0.8); }
  const dr = DOOR[k], ox = dr[0], oy = dr[1] + (k === RUIN.MINE ? 1.2 : 0.9);
  switch (i.fall) { // traces de la chute : ce que l'on voit dit ce qui s'est passé
    case FALL.RAID: put('prop_barricade', ox - 1.2, oy + 0.4, 0.2); put('corpse_stage3', ox + 0.6, oy, u(4) * 6); break;
    case FALL.WAR: put('banner_z5', -3.5, 3, 0.4, 0.9); put('corpse_stage3', ox + 0.6, oy, u(4) * 6); put('corpse_stage3', 3.4, 2.6, u(5) * 6); break;
    case FALL.BEAST: put('corpse_stage3', ox + 0.6, oy, u(4) * 6); put('log_fallen_01', -3.2, -2.8, u(5) * 6); break;
    case FALL.FIRE: put('log_fallen_01', ox + 0.6, oy, u(4) * 6); put('stump_01', -3.4, 2.8, 0); put('tree_dead_01', 3.6, -3, u(5) * 6, 0.8); break;
    case FALL.PLAGUE: for (let n = 0; n < 4; n++) put('tombstone_01', -3.4 + n * 0.9, 3.5, 0.1 * n, 0.8); break;
    case FALL.FAMINE: put('prop_barrel_02', -3.4, 2.6, 1.6, 0.9); put('prop_crate_02', 3.5, -2.6, 0.7, 0.8); break;
    default: put('rubble_pile', 0, k === RUIN.MINE ? -1.6 : 0.3, u(4) * 6, 1.1);
  }
}
