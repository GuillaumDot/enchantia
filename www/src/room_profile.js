// www/src/room_profile.js — Profils adaptatifs des bâtiments (CORE pur, 0 Three/DOM, déterministe).
// Calcule pour les 7 types (castle, townhall, chapel, forge, inn, barracks, house) un profil complet
// dérivé de richesse (wealth), grandeur du lieu (scale) et fréquentation (traffic) : tailles, mobilier, lits, lumière.
import { SETTLEMENTS } from './settlement.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { FOOT_DATA } from './foot_data.js';
import { BODY_DATA } from './body_data.js';

const FL = MATH_CAPS.FLAGS, N = {};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

export const PROFILE_KINDS = Object.freeze(['castle', 'townhall', 'chapel', 'forge', 'inn', 'barracks', 'house']);
export const DOOR_CLEAR_M = 2 * BODY_DATA.human.r; // la carrure d'un adulte, mesurée sur son modèle (body_data.js)

const ALIAS = Object.freeze({
  castle: 'castle', keep: 'castle', citadel: 'castle', palace: 'castle',
  townhall: 'townhall', hall: 'townhall', mairie: 'townhall',
  chapel: 'chapel', temple: 'chapel', church: 'chapel',
  forge: 'forge', smithy: 'forge',
  inn: 'inn', tavern: 'inn', tavern_port: 'inn',
  barracks: 'barracks', guardhouse: 'barracks', garrison: 'barracks',
  house: 'house', manor: 'house', cottage: 'house', shack: 'house', farm: 'house', cabin: 'house'
});
const SCALE_BY_KIND = Object.freeze({ city: 0.95, town: 0.68, village: 0.4, hamlet: 0.18, cross: 0.12 });
const W = (k, use, at, sc = 1, n = 0) => [k, use, at, sc, n];
const BED = W('int_bed', 'bed', 'CS'), HEARTH = W('int_hearth', 'hearth', 'BS'), CHEST = W('int_chest', 'chest', 'SCF');
const RUG = W('int_rug', '', 'R'), CANDLE = W('int_candelabra', '', 'F'), BRAZIER = W('prop_brazier', 'hearth', 'CF', 0.95);
const BANNER = W('banner_z5', '', 'BC', 0.7), BENCH = W('int_bench', 'seat', 'S'), CUP = W('int_cupboard', 'store', 'SBF');
const BARREL = W('prop_barrel', 'store', 'CFS'), CRATE = W('prop_crate', 'store', 'CFS'), BOOKS = W('int_bookshelf', 'store', 'SB');
const TABLE = (n, sc = 1) => W('int_table_wood', 'table', 'MS', sc, n);

export function canonicalKind(type) { return ALIAS[type] || null; }

export function roomFactors(r, s = null, opts = null) {
  const o = opts || {}, t = r && r.town >= 0 ? SETTLEMENTS[r.town] : null, pk = o.placeKind || (t ? t.kind : 'hamlet');
  let scale = o.scale !== undefined ? clamp01(o.scale) : (SCALE_BY_KIND[pk] ?? 0.2);
  if (o.scale === undefined && t && t.lots) scale = clamp01(scale + Math.min(0.05, t.lots.length / 800));

  let wealth = o.wealth !== undefined ? clamp01(o.wealth) : -1;
  if (wealth < 0) {
    const tier = r && r.tier !== undefined ? r.tier : (r && r.type === 'manor' ? 2 : r && (r.type === 'shack' || r.type === 'cottage') ? 0 : 1);
    let baseW = scale * 0.55 + (tier / 2) * 0.35 + (t && t.spots && (t.spots.harbor || t.spots.mine) ? 0.08 : 0);
    const et = s && s.w && s.w.eco && s.w.eco.t && r && r.town >= 0 ? s.w.eco.t[r.town] : null;
    if (et) {
      let stk = 0; if (et.g) for (let i = 0; i < et.g.length; i++) stk += et.g[i] || 0;
      baseW = baseW * 0.45 + clamp01((et.c || 0) / 900) * 0.35 + clamp01(stk / 800) * 0.2;
    }
    if (s && s.ext && r && canonicalKind(r.type) === 'house') {
      let sum = 0, cnt = 0;
      for (let i = 0; i < s.npcCount; i++) {
        const e = s.ext[i]; if (!e || !e.house || e.house[0] !== r.x || e.house[1] !== r.y) continue;
        const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE) { sum += n.copper || 0; cnt++; }
      }
      if (cnt > 0) baseW = baseW * 0.4 + clamp01(sum / (cnt * 180)) * 0.6;
    }
    wealth = clamp01(baseW + (r ? (hv(r.x | 0, r.y | 0, 41) - 0.5) * 0.08 : 0));
  }

  let traffic = o.traffic !== undefined ? clamp01(o.traffic) : -1;
  if (traffic < 0) {
    const kind = canonicalKind(r && r.type) || 'house', lotsN = t && t.lots ? t.lots.length : 5;
    let baseT = clamp01(lotsN / 46) * 0.65 + (kind === 'inn' || kind === 'chapel' ? 0.2 : kind === 'castle' || kind === 'townhall' ? 0.16 : kind === 'barracks' || kind === 'forge' ? 0.12 : 0.05);
    if (s && s.ext && r) {
      let occ = 0;
      for (let i = 0; i < s.npcCount; i++) {
        const e = s.ext[i]; if (!e) continue;
        const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || (n.bitFlags & FL.BEAST)) continue;
        if (kind === 'house' && e.house && e.house[0] === r.x && e.house[1] === r.y) occ++;
        else if (kind === 'barracks' && e.town === r.town && (n.bitFlags & FL.GUARD)) occ++;
        else if (e.town === r.town) occ += 0.08;
      }
      if (occ > 0) baseT = baseT * 0.45 + clamp01(occ / (kind === 'house' ? 5 : kind === 'barracks' ? 8 : 6)) * 0.55;
    }
    traffic = clamp01(baseT + (r ? (hv(r.x | 0, r.y | 0, 59) - 0.5) * 0.06 : 0));
  }

  const score = clamp01(wealth * 0.36 + scale * 0.34 + traffic * 0.3);
  const grade = score >= 0.75 ? 3 : score >= 0.52 ? 2 : score >= 0.28 ? 1 : 0;
  return { wealth, scale, traffic, score, grade };
}

function dimsFor(kind, f, type) {
  const s = f.score, g = f.grade;
  if (kind === 'castle') return g >= 3 ? [7, 5, 4.2, 4] : g === 2 ? [7, 4, 3.8, 3] : g === 1 ? [5, 4, 3.4, 2] : [5, 3, 3.1, 2];
  if (kind === 'townhall') return g >= 3 ? [7, 4, 3.7, 3] : g === 2 ? [5, 4, 3.3, 2] : g === 1 ? [5, 3, 3.0, 2] : [3, 4, 2.8, 1];
  if (kind === 'chapel') return g >= 3 ? [5, 5, 4.0, 3] : g === 2 ? [5, 4, 3.6, 2] : g === 1 ? [3, 4, 3.2, 2] : [3, 3, 2.9, 1];
  if (kind === 'forge') return g >= 3 ? [7, 4, 3.4, 3] : g === 2 ? [5, 4, 3.1, 2] : g === 1 ? [5, 3, 2.9, 2] : [3, 3, 2.7, 1];
  if (kind === 'inn') return g >= 3 ? [7, 5, 3.4, 3] : g === 2 ? [5, 5, 3.1, 3] : g === 1 ? [5, 4, 2.9, 2] : [3, 4, 2.7, 2];
  if (kind === 'barracks') return g >= 3 ? [7, 4, 3.4, 3] : g === 2 ? [5, 4, 3.1, 2] : g === 1 ? [5, 3, 2.9, 2] : [3, 3, 2.7, 1];
  if (type === 'shack') return [3, 3, 2.55, 1];
  if (type === 'manor' || g >= 3) return [5, 4, 3.2 + (s > 0.85 ? 0.2 : 0), 3];
  return g === 2 ? [5, 3, 2.95, 2] : g === 1 ? [3, 4, 2.75, 2] : [3, 3, 2.55, 1];
}

function buildPlan(kind, f, type) {
  const w = f.wealth, t = f.traffic, g = f.grade, list = [];
  if (kind === 'castle') {
    list.push(W('throne_z5', 'seat', 'B', 0.68 + w * 0.14), HEARTH, CHEST);
    for (let i = 0; i < Math.min(4, 1 + Math.round(t * 2 + w)); i++) list.push(BED);
    list.push(TABLE(g >= 2 ? 4 : 2, 1.1));
    if (g >= 2) list.push(TABLE(Math.min(4, 2 + Math.round(t * 2)), 1.05));
    if (w >= 0.4) list.push(RUG, BANNER);
    if (w >= 0.65) list.push(BANNER, CHEST, BOOKS);
    list.push(CUP, BRAZIER);
    if (g >= 2) list.push(BRAZIER, CANDLE, CANDLE); else list.push(CANDLE);
    return list;
  }
  if (kind === 'townhall') {
    list.push(TABLE(Math.min(4, 2 + Math.round(t * 2)), g >= 2 ? 1.2 : 1), CHEST, BOOKS, HEARTH);
    if (g >= 2) list.push(TABLE(Math.min(4, 2 + Math.round(t * 2))), BOOKS, CHEST);
    for (let i = 0; i < Math.min(4, 1 + Math.round(t * 3)); i++) list.push(BENCH);
    if (w >= 0.45) list.push(RUG, CUP);
    if (w >= 0.65) list.push(BANNER, CANDLE, CANDLE); else list.push(CANDLE);
    return list;
  }
  if (kind === 'chapel') {
    list.push(W('shrine_z1', 'altar', 'B', 0.85 + w * 0.2), W('int_chest', 'chest', 'SCB', 0.8));
    for (let i = 0; i < Math.min(7, 2 + Math.round(t * 5)); i++) list.push(BENCH);
    if (g >= 2) list.push(BOOKS);
    if (w >= 0.4) list.push(RUG);
    for (let i = 0; i < Math.min(4, 1 + Math.round(w * 3)); i++) list.push(i < 2 ? W('int_candelabra', 'store', 'C') : CANDLE);
    if (g >= 3) list.push(BRAZIER);
    return list;
  }
  if (kind === 'forge') {
    list.push(W('forge_master', 'forge', 'BS', 0.8), W('forge_anvil', 'forge', 'CS', 0.9), BENCH, BARREL, W('int_table_wood', 'store', 'CS'));
    if (g >= 2) list.push(W('forge_master', 'forge', 'BS', 0.78), W('forge_anvil', 'forge', 'S', 0.88), CUP);
    list.push(CHEST, CRATE);
    if (w >= 0.5) list.push(W('prop_crate_02', 'store', 'CFS'), W('int_table_wood', 'bar', 'SF', 1));
    if (g >= 2) list.push(BRAZIER, W('prop_barricade', '', 'F', 0.5));
    return list;
  }
  if (kind === 'inn') {
    list.push(W('int_table_wood', 'bar', 'B', g >= 2 ? 1.25 : 1.05), HEARTH, BARREL, TABLE(g >= 2 ? 4 : 3));
    const beds = Math.min(4, Math.max(1, 1 + Math.round(t * 2 + f.scale)));
    for (let i = 0; i < beds; i++) list.push(BED);
    const extraT = Math.min(2, Math.round(t * 1.6 + g * 0.25));
    for (let i = 0; i < extraT; i++) list.push(TABLE(g >= 2 ? 3 : 2));
    list.push(W('prop_barrel_02', 'store', 'CF'), CUP);
    if (w >= 0.45) list.push(RUG, CANDLE);
    if (g >= 2) list.push(CANDLE);
    return list;
  }
  if (kind === 'barracks') {
    const beds = Math.min(6, Math.max(2, 2 + Math.round(t * 3 + f.scale)));
    for (let i = 0; i < beds; i++) list.push(i === beds - 1 && g === 0 ? W('haystack', 'bed', 'SC', 0.42) : BED);
    list.push(CHEST, CUP, TABLE(g >= 2 ? 3 : 2));
    if (g >= 2) list.push(CUP, CHEST, BRAZIER);
    if (w >= 0.55) list.push(BANNER);
    list.push(W('prop_barricade', '', 'F', 0.5));
    return list;
  }
  if (type === 'shack' && w < 0.25) return [BED, W('campfire_01', 'hearth', 'BS', 0.7), CRATE, BENCH];
  const beds = Math.min(4, Math.max(1, 1 + Math.round(t * 2 + w * 0.8 + (type === 'manor' ? 1 : 0))));
  list.push(BED, HEARTH, CHEST, TABLE(Math.min(4, 2 + Math.round(t * 2))));
  for (let i = 1; i < beds; i++) list.push(BED);
  if (w >= 0.35 || g >= 1) list.push(CUP, RUG);
  if (w >= 0.6 || type === 'manor') list.push(BOOKS, CANDLE, CANDLE);
  if (w >= 0.78) list.push(CHEST); else list.push(BARREL);
  return list;
}

export function profileOf(r, s = null, opts = null) {
  const type = (r && r.type) || 'house', kind = canonicalKind(type) || type, f = roomFactors(r, s, opts);
  const [w, dp, h, zones] = dimsFor(kind, f, type), plan = canonicalKind(type) ? buildPlan(kind, f, type) : null;
  let beds = 0, seats = 0;
  if (plan) for (const q of plan) { if (q[1] === 'bed') beds++; if (q[1] === 'seat') seats++; if (q[4]) seats += q[4]; }
  return {
    kind, wealth: +f.wealth.toFixed(3), scale: +f.scale.toFixed(3), traffic: +f.traffic.toFixed(3), score: +f.score.toFixed(3),
    grade: f.grade, w, dp, h: +h.toFixed(2), zones, beds, seats,
    light: +(0.65 + f.wealth * 0.55 + f.grade * 0.12).toFixed(2), decorTier: f.grade, plan
  };
}

export function adaptivePlan(r, prof = null) {
  if (!r || !canonicalKind(r.type)) return null;
  return (prof || r.profile || profileOf(r)).plan;
}

export function validateLayout(r, items, mir = 1) {
  const hw = ((r.w || 3) - 1) >> 1, z0 = 2 - (r.dp || 3), dx = (r.col | 0) * mir, used = new Set(), errs = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i], lx = it.lx, lz = it.lz;
    if (lx < -hw || lx > hw || lz < z0 || lz > 1) errs.push('oob:' + it.k);
    if (!it.use) continue;
    const ck = (lx + 16) * 64 + (lz + 16);
    if (used.has(ck)) errs.push('overlap:' + it.k);
    used.add(ck);
    if ((lx === dx && lz === 1) || (lx === dx && lz === 0)) errs.push('door_blocked:' + it.k);
    const f = FOOT_DATA[it.k];
    if (f) {
      const rx = Math.max(-f[0], f[1]) * (it.sc || 1), rz = Math.max(-f[2], f[3]) * (it.sc || 1);
      if (Math.hypot((it.px - dx) * 2, (it.pz - 1) * 2) < Math.min(rx, rz) * 0.5 + DOOR_CLEAR_M) errs.push('door_tight:' + it.k);
    }
  }
  return { ok: errs.length === 0, errs };
}
