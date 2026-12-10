// www/src/grid.js — GridCell4B 32 bits, Chunk LRU 16/36, Seed-Delta, éléments, clairance.
// Bits : 0-3 Surface | 4-6 Element | 7-9 MoistSnow | 10-11 Cover | 12-13 Height | 14-16 Light
//        17-19 NoiseSmell | 20-23 Flags (20 Occ, 21 Interact, 22 Route, 23 Interior) | 24-31 Duration/StructIdx
import { hash2D } from './state.js';
import { sampleBiome, treeChance, BIOME } from './biome.js';
import { townCell, TC } from './settlement.js';

const CS = 32;
const SURF = { GRASS: 0, DIRT: 1, ROAD: 2, ROCK: 3, WATER: 4, FARM: 5, ORE: 6, SNOW: 7, INTERIOR: 8 };
const EL = { NONE: 0, WATER: 1, FIRE: 2, OIL: 3, POISON: 4, BLOOD: 5, STEAM: 6, GAS: 7 };

function pack(surf, el, moist, cover, h, light, noise, flags, dur) {
  return (surf | (el << 4) | (moist << 7) | (cover << 10) | (h << 12) | (light << 14) | (noise << 17) | (flags << 20) | (dur << 24)) >>> 0;
}

const S = {}; // échantillon biome réutilisé (zéro allocation)
function genCell(seed, x, y) { // biomes naturels (biome.js) + villes/routes (settlement.js) : lacs, forêts, marais, hautes terres, bourgs
  const b = sampleBiome(seed, x, y, S), e = b.e, r = hash2D(x, y, seed ^ 0x9e37) & 0xffff, u = r / 65536;
  const tc = townCell(x, y), road = tc >= TC.ROAD, built = tc >= TC.TOWN && !road; // rues, places, routes entre lieux / bourgs (settlement.js)
  let surf = SURF.GRASS, cover = 0, h = 0, flags = 0;
  const wet = e < 0.2 || (b.b === BIOME.MARSH && b.r < 0.24 && b.c < 0.5); // lacs + mares du marais
  if (road) { surf = SURF.ROAD; flags |= 4; if (wet) cover = 3; } // couvert 3 = pont (gfx_town pose bridge_wood + garde-corps)
  else if (built) { // bourg aplani, sans arbres : parcelles en terre battue, champs labourés, remparts bloquants
    surf = tc === TC.FARM ? SURF.FARM : tc === TC.TOWN ? SURF.GRASS : SURF.DIRT;
    if (tc === TC.WALL) { flags |= 1; cover = 3; } // couvert 3 : abri sans arbre dessiné (gfx_flora)
  } else if (wet) surf = SURF.WATER;
  else {
    if (e < 0.24) surf = SURF.DIRT; // berge boueuse
    else if (b.b === BIOME.MARSH) { surf = b.r < 0.5 ? SURF.DIRT : SURF.GRASS; if (u > 0.7) cover = 1; }
    else if (b.b === BIOME.HIGHLAND) { surf = e > 0.83 ? (u < 0.06 ? SURF.ORE : SURF.ROCK) : b.r > 0.62 ? SURF.ROCK : SURF.DIRT; h = e > 0.86 ? 3 : e > 0.8 ? 2 : 1; }
    else if (b.b === BIOME.HEATH && b.r > 0.55) surf = SURF.DIRT;
    else if (e > 0.62) h = 1;
    if (surf !== SURF.ROCK && surf !== SURF.ORE && surf !== SURF.WATER && tc !== TC.CLEAR) { // accotements des routes dégagés
      const t = treeChance(b), k = (hash2D(x, y, seed ^ 0x7f1) & 0xffff) / 65536;
      if (k < t) { cover = 2; flags |= 1; }
      else if (cover === 0 && k < t + (b.b === BIOME.HEATH ? 0.14 : b.f * 0.12)) cover = 1; // broussailles de lisière
    }
  }
  const moist = surf === SURF.WATER ? 7 : Math.min(7, (b.m * 7 + (b.b === BIOME.MARSH ? 2 : 0)) | 0);
  return pack(surf, 0, moist, cover, h, (r >> 8) & 7, 0, flags, 0);
}

export function createChunkCache(seed, capacity = 16) {
  return { seed: seed >>> 0, cap: capacity >= 36 ? 36 : 16, cs: CS, map: new Map(), order: [], edits: new Map(), active: new Set(), winter: false };
}

function chunk(c, cx, cy) {
  const k = ((cx & 0xffff) << 16 | (cy & 0xffff)) >>> 0;
  let a = c.map.get(k);
  if (a) {
    const i = c.order.indexOf(k);
    if (i !== c.order.length - 1) { c.order.splice(i, 1); c.order.push(k); }
    return a;
  }
  a = new Uint32Array(CS * CS);
  const ox = cx * CS, oy = cy * CS;
  for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) a[y * CS + x] = genCell(c.seed, ox + x, oy + y);
  c.map.set(k, a); c.order.push(k);
  while (c.order.length > c.cap) c.map.delete(c.order.shift());
  return a;
}

const ekey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;

export function getCell(c, x, y) {
  const e = c.edits.get(ekey(x, y));
  if (e !== undefined) return e;
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS);
  return chunk(c, cx, cy)[(y - cy * CS) * CS + (x - cx * CS)];
}

export function setCell(c, x, y, v) {
  v >>>= 0;
  c.edits.set(ekey(x, y), v);
  if ((v >> 4) & 7) c.active.add(ekey(x, y));
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS);
  chunk(c, cx, cy)[(y - cy * CS) * CS + (x - cx * CS)] = v;
}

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
