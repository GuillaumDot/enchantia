// www/src/mob_lair.js — Foyers dynamiques et harmonieux de faune et mobs (CORE pur, 0 DOM/Three/aléa).
// Tanières de loups/ours/renards/lynx, bauges de sangliers, camps de brigands sur routes sauvages, foyers hantés,
// clairières à cerfs/chevreuils/chamois. Placement déterministe hors villes et eau profonde, espacement minimum, caps et renouvellement.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { checkClearance } from './grid.js';
import { sampleBiome, BIOME, zoneAt } from './biome.js';
import { ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { roomAt } from './interiors.js';
import { waterDepthAt } from './elem_water.js';
import { MOB_CFG, isNightHour, nearTownSafe, isValidMobSpot, mobCounts, spawnMobUnit } from './mob_spawn.js';

const FL = MATH_CAPS.FLAGS, B = BIOME, N = {}, P = {}, BO = {};
const OFFSETS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2]];

export const LAIR_CFG = Object.freeze({
  maxLairs: 36,
  initLairs: 30,
  minDist: 18,
  townPad: 16,
  viewPad: 18,
  ttlDays: 12,
  maxSpawnPerTick: 12,
});

export const LAIR_KINDS = Object.freeze([
  Object.freeze({ key: 'wolf_den', capKey: 'wolf', bio: Object.freeze([B.PINEWOOD, B.DEEPWOOD, B.BIRCH]), cap: Object.freeze([3, 5]), spec: Object.freeze({ kind: 'wolf', beast: true, bv: 0, hp: 30, role: 'alpha' }) }),
  Object.freeze({ key: 'bear_cave', capKey: 'bear', bio: Object.freeze([B.HIGHLAND, B.ALPINE, B.PINEWOOD]), cap: Object.freeze([1, 2]), spec: Object.freeze({ kind: 'bear', beast: true, bv: 2, hp: 64, role: 'lone' }) }),
  Object.freeze({ key: 'boar_wallow', capKey: 'boar', bio: Object.freeze([B.DEEPWOOD, B.MARSH, B.MEADOW, B.BOG]), cap: Object.freeze([3, 5]), spec: Object.freeze({ kind: 'boar', beast: true, bv: 1, hp: 36, role: 'lone' }) }),
  Object.freeze({ key: 'bandit_camp', capKey: 'bandit', bio: Object.freeze([B.MEADOW, B.HEATH, B.PINEWOOD, B.DEEPWOOD]), cap: Object.freeze([3, 5]), road: Object.freeze([4, 24]), spec: Object.freeze({ kind: 'brigand', beast: false, bv: 0, hp: 42, copper: 14, weapon: 'sword_iron', role: 'raider' }) }),
  Object.freeze({ key: 'haunt_site', capKey: 'ghoul', bio: Object.freeze([B.MARSH, B.BOG, B.HEATH, B.DEEPWOOD]), cap: Object.freeze([2, 4]), nightOnly: true, spec: Object.freeze({ kind: 'ghoul', extKind: 'ghoul', beast: true, bv: 0, hp: 42, weapon: 'fists', role: 'haunt' }) }),
  Object.freeze({ key: 'deer_glade', capKey: 'stag', bio: Object.freeze([B.MEADOW, B.BIRCH, B.HEATH]), cap: Object.freeze([4, 6]), spec: Object.freeze({ kind: 'stag', beast: true, bv: 3, hp: 38, role: 'graze' }) }),
  Object.freeze({ key: 'roe_thicket', capKey: 'roe', bio: Object.freeze([B.DEEPWOOD, B.BIRCH, B.PINEWOOD]), cap: Object.freeze([4, 6]), spec: Object.freeze({ kind: 'roe', extKind: 'roe', beast: true, bv: 3, hp: 30, role: 'graze' }) }),
  Object.freeze({ key: 'chamois_crag', capKey: 'chamois', bio: Object.freeze([B.HIGHLAND, B.ALPINE, B.HEATH]), cap: Object.freeze([3, 5]), spec: Object.freeze({ kind: 'chamois', extKind: 'chamois', beast: true, bv: 3, hp: 40, role: 'graze' }) }),
  Object.freeze({ key: 'fox_den', capKey: 'fox', bio: Object.freeze([B.MEADOW, B.BIRCH, B.HEATH, B.PINEWOOD]), cap: Object.freeze([2, 4]), spec: Object.freeze({ kind: 'fox', extKind: 'fox', beast: true, bv: 0, hp: 28, role: 'scout' }) }),
  Object.freeze({ key: 'lynx_lair', capKey: 'lynx', bio: Object.freeze([B.PINEWOOD, B.HIGHLAND, B.BIRCH, B.DEEPWOOD]), cap: Object.freeze([1, 2]), spec: Object.freeze({ kind: 'lynx', extKind: 'lynx', beast: true, bv: 0, hp: 64, role: 'lone' }) }),
]);

function roadNear(x, y) {
  let bd = 1e9;
  for (let r = 0; r < ROADS.length; r++) {
    const c = ROADS[r].cells;
    for (let j = 0; j < c.length; j += 4) {
      const d = Math.max(Math.abs(c[j] - x), Math.abs(c[j + 1] - y));
      if (d < bd) bd = d;
    }
  }
  return bd;
}

export function lairsOf(s) {
  const box = s.w || (s.wt || (s.wt = {}));
  if (!Array.isArray(box.lairs)) box.lairs = [];
  if (!box.lairSeq) box.lairSeq = 1;
  return box.lairs;
}

export function isValidLairSpot(s, x, y, kindIdx, existing, checkHero = true) {
  const K = LAIR_KINDS[kindIdx];
  if (!K) return false;
  if (nearTownSafe(x, y, LAIR_CFG.townPad)) return false;
  if (roomAt(x, y)) return false;
  if (zoneAt.sea(s.seed, x, y)) return false;
  if (s.grid && !checkClearance(s.grid, x, y, 2)) return false;
  if (s.grid && waterDepthAt(s, x, y) > 0.4) return false;
  for (let i = 0; i < SITES.length; i++) {
    const st = SITES[i];
    if (Math.hypot(x - st.x, y - st.y) < (st.r || 6) + 8) return false;
  }
  const b = sampleBiome(s.seed, x, y, BO).b;
  if (!K.bio.includes(b)) return false;
  if (K.road) {
    const rd = roadNear(x, y);
    if (rd < K.road[0] || rd > K.road[1]) return false;
  }
  const list = existing || lairsOf(s);
  for (let i = 0; i < list.length; i++) {
    if (Math.hypot(x - list[i][2], y - list[i][3]) < LAIR_CFG.minDist) return false;
  }
  if (checkHero && s.playerIdx >= 0) {
    const p = getNpc(s, s.playerIdx, P);
    if (Math.hypot(x - p.gridX, y - p.gridY) < LAIR_CFG.viewPad) return false;
  }
  return true;
}

export function sproutLair(s, cx, cy, kindIdx, salt = 0, checkHero = true) {
  const list = lairsOf(s);
  if (list.length >= LAIR_CFG.maxLairs) return null;
  const K = LAIR_KINDS[kindIdx];
  if (!K) return null;
  for (let t = 0; t < 140; t++) {
    const h = hash2D(salt * 37 + t, kindIdx * 97 + (s.day | 0), (s.seed | 0) ^ 0x6a09) >>> 0;
    const ang = ((h & 511) / 512) * Math.PI * 2;
    const dist = 24 + ((h >>> 9) % 165);
    const x = Math.round(cx + Math.cos(ang) * dist);
    const y = Math.round(cy + Math.sin(ang) * dist);
    if (!isValidLairSpot(s, x, y, kindIdx, list, checkHero)) continue;
    const box = s.w || s.wt;
    const id = box.lairSeq++;
    const cap = K.cap[0] + ((h >>> 18) % (K.cap[1] - K.cap[0] + 1));
    const entry = [id, kindIdx, x, y, s.day | 0, cap, 0];
    list.push(entry);
    return entry;
  }
  return null;
}

function populateLair(s, entry, cnt, maxAdd, checkHero) {
  const [id, kindIdx, lx, ly, , cap] = entry;
  const K = LAIR_KINDS[kindIdx];
  if (!K) return 0;
  let alive = 0, lead = -1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i];
    if (!e || e.lair !== id) continue;
    const n = getNpc(s, i, N);
    if ((n.bitFlags & FL.ALIVE) && !(n.bitFlags & FL.CARCASS)) { alive++; if (lead < 0) lead = i; }
  }
  const want = Math.min(cap - alive, (MOB_CFG.caps[K.capKey] | 0) - (cnt[K.capKey] | 0), maxAdd);
  if (want <= 0) return 0;
  const bodyH = K.spec.beast ? (K.spec.bv === 2 ? 1.5 : 1.1) : 1.7;
  let added = 0;
  for (let o = 0; o < OFFSETS.length && added < want; o++) {
    const ox = lx + OFFSETS[o][0], oy = ly + OFFSETS[o][1];
    if (!isValidMobSpot(s, ox, oy, bodyH, checkHero)) continue;
    const role = lead < 0 ? K.spec.role : 'scout';
    const idx = spawnMobUnit(s, { ...K.spec, lairId: id }, ox, oy, role);
    if (idx < 0) break;
    if (lead < 0) lead = idx; else s.ext[idx].lead = lead;
    s.ext[idx].den = [lx, ly];
    s.ext[idx].home = [lx, ly];
    cnt[K.capKey] = (cnt[K.capKey] | 0) + 1;
    cnt.total++;
    entry[6]++;
    added++;
  }
  return added;
}

export function initMobLairs(s, sx = 0, sy = 0) {
  const list = lairsOf(s);
  if (list.length) return 0;
  const plan = [5, 6, 0, 2, 3, 8, 7, 5, 6, 0, 2, 3, 1, 9, 8, 7, 5, 0, 2, 4, 6, 9, 5, 6, 0, 2, 3, 1, 7, 4];
  const cnt = mobCounts(s);
  let spawned = 0;
  for (let i = 0; i < plan.length && list.length < LAIR_CFG.initLairs; i++) {
    const entry = sproutLair(s, sx, sy, plan[i], i + 1, false);
    if (!entry) continue;
    const K = LAIR_KINDS[entry[1]];
    spawned += populateLair(s, entry, cnt, K.nightOnly ? 2 : entry[5], false);
  }
  return spawned;
}

export function stepMobLairs(s, clk) {
  const wt = s.wt || (s.wt = {});
  const slot = (s.day | 0) * 2 + (isNightHour(s.minute) ? 1 : 0);
  if (wt.lairSlot === slot) return 0;
  wt.lairSlot = slot;
  if (!s.grid) return 0;

  const list = lairsOf(s);
  const night = isNightHour(s.minute);
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null;
  const aliveByLair = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i];
    if (!e || !e.lair) continue;
    const n = getNpc(s, i, N);
    if ((n.bitFlags & FL.ALIVE) && !(n.bitFlags & FL.CARCASS)) aliveByLair.set(e.lair, (aliveByLair.get(e.lair) | 0) + 1);
  }

  for (let i = list.length - 1; i >= 0; i--) {
    const L = list[i], alive = aliveByLair.get(L[0]) | 0;
    const depleted = L[6] > 0 && alive === 0;
    const expired = (s.day | 0) - L[4] >= LAIR_CFG.ttlDays && alive === 0;
    if (depleted || expired) list.splice(i, 1);
  }

  const cx = p ? p.gridX : (s.start ? s.start.x : 0);
  const cy = p ? p.gridY : (s.start ? s.start.y : 0);
  for (let k = 0; k < 2 && list.length < LAIR_CFG.maxLairs; k++) {
    const ki = (hash2D(slot + k * 7, list.length, (s.seed | 0) ^ 0x4b1d) >>> 0) % LAIR_KINDS.length;
    sproutLair(s, cx, cy, ki, slot * 3 + k, true);
  }

  const cnt = mobCounts(s);
  let spawned = 0;
  for (let i = 0; i < list.length && spawned < LAIR_CFG.maxSpawnPerTick; i++) {
    const L = list[i], K = LAIR_KINDS[L[1]];
    if (!K || (K.nightOnly && !night)) continue;
    if (p && Math.hypot(L[2] - p.gridX, L[3] - p.gridY) < LAIR_CFG.viewPad) continue;
    spawned += populateLair(s, L, cnt, Math.min(2, LAIR_CFG.maxSpawnPerTick - spawned), true);
  }
  return spawned;
}
