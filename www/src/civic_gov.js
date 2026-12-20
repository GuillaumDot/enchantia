// www/src/civic_gov.js — Gouvernance dynamique : le Roi agrandit sa cité, le Maire régule son village (CORE pur, 0 Three/DOM/aléa).
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { kingOf } from './crown.js';
import { mayorOf } from './mayor.js';
import { townOf } from './economy.js';
import { bldOf, canBuildAt, startBuildSite } from './build_world.js';

export const CIVIC_CFG = Object.freeze({
  hours: Object.freeze([480, 960]), // 8h00 et 16h00 : jamais chaque minute (perfs savesize)
  kingKinds: Object.freeze(['road', 'house', 'castle_wall', 'castle_gate', 'well', 'wood_pile', 'signpost']),
  mayorKinds: Object.freeze(['house', 'well', 'wood_pile', 'road', 'signpost']),
  maxProbe: 24,
});

const N = {};
const KING_EDICTS = Object.freeze({
  road: 'Édit royal : nouvelle voie pavée pour agrandir la cité.',
  house: "Édit royal : construction d'un nouveau logis en cité.",
  castle_wall: 'Édit royal : renforcement des remparts du château.',
  castle_gate: "Édit royal : érection d'un nouveau portail fortifié.",
  well: "Édit royal : forage d'un puits public.",
  wood_pile: 'Édit royal : nouvelle réserve de bois pour la cité.',
  signpost: "Édit royal : la cité s'étend — bienvenue aux bâtisseurs.",
});

const MAYOR_EDICTS = Object.freeze({
  house: 'Édit du maire : nouveau logis pour accueillir les habitants.',
  well: "Édit du maire : puits communal pour sécuriser l'eau.",
  wood_pile: "Édit du maire : réserve de bois renforcée pour l'hiver.",
  road: 'Édit du maire : entretien et extension de la route du village.',
  signpost: 'Édit du maire : ordre du bourg, travail et entraide.',
});

const FOCUS_BY_KIND = Object.freeze({
  house: 'build', castle_wall: 'stone', castle_gate: 'stone',
  well: 'stone', wood_pile: 'wood', road: 'stone', signpost: 'food',
});

function townBuiltCount(s, tid, kind) {
  let n = 0;
  for (let i = 0; i < (s.structures ? s.structures.length : 0); i++) {
    const m = s.structures[i];
    if (!m.broken && m.town === tid && (!kind || m.kind === kind)) n++;
  }
  const B = bldOf(s);
  for (let i = 0; i < B.sites.length; i++) if (B.sites[i].tid === tid && (!kind || B.sites[i].kind === kind)) n++;
  return n;
}

function pickPerimeterSpot(s, T, kind, salt) {
  const r0 = Math.max(4, (T.r | 0) + 1);
  for (let k = 0; k < CIVIC_CFG.maxProbe; k++) {
    const h = hash2D(T.id * 31 + k, (s.day | 0) * 17 + salt, (s.seed | 0) ^ 0xc171) >>> 0;
    const ang = ((h & 255) / 256) * Math.PI * 2;
    const rad = r0 + ((h >>> 8) % 6);
    const x = Math.round(T.x + Math.cos(ang) * rad);
    const y = Math.round(T.y + Math.sin(ang) * rad);
    if (canBuildAt(s, kind, x, y).ok) return [x, y];
  }
  return null;
}

export function civicEdictAt(s, tid) {
  const B = s && s.w && s.w.bld;
  return (B && B.edicts && B.edicts[tid]) || '';
}

export function stepKingExpansion(s, force = false) {
  if (!s || !s.grid) return null;
  const kIdx = kingOf(s);
  if (kIdx < 0 && !force) return null;
  const city = SETTLEMENTS.find((t) => t.kind === 'city') || SETTLEMENTS[0];
  if (!city) return null;
  const B = bldOf(s);
  const slot = (s.day | 0) * 2 + (s.minute >= 720 ? 1 : 0);
  if (!force && B.kSlot === slot) return null;
  B.kSlot = slot;

  const built = townBuiltCount(s, city.id);
  const kind = CIVIC_CFG.kingKinds[built % CIVIC_CFG.kingKinds.length];
  const spot = pickPerimeterSpot(s, city, kind, 11);
  if (!spot) return null;

  const edict = KING_EDICTS[kind] || KING_EDICTS.signpost;
  let r = startBuildSite(s, kind, spot[0], spot[1], { tid: city.id, by: kIdx, text: edict });
  if (!r.ok && r.reason === 'materials') {
    r = startBuildSite(s, kind, spot[0], spot[1], { tid: city.id, by: kIdx, text: edict, free: true });
  }
  if (!r.ok) return null;
  B.edicts[city.id] = edict;
  B.reg[city.id] = { ruler: 'king', focus: FOCUS_BY_KIND[kind] || 'build', day: s.day | 0, kind };
  s.events.push({ t: 'civic_plan', ruler: 'king', tid: city.id, kind, x: spot[0], y: spot[1], edict, tick: s.tick });
  return { ok: true, ruler: 'king', tid: city.id, kind, x: spot[0], y: spot[1], edict, site: r.site };
}

export function stepMayorRegulation(s, tid, force = false) {
  if (!s || !s.grid) return null;
  const T = SETTLEMENTS[tid];
  if (!T || T.kind === 'cross') return null;
  const mIdx = mayorOf(s, tid);
  if (mIdx < 0 && !force) return null;
  const B = bldOf(s);
  const slot = (s.day | 0) * 2 + (s.minute >= 720 ? 1 : 0);
  if (!force && B.reg[tid] && B.reg[tid].slot === slot) return null;

  const eco = townOf(s, tid);
  const dry = s.weather === 0 && (s.season === 3 || s.season === 0);
  const lowWood = eco && eco.g && (eco.g[5] | 0) < 20;
  const built = townBuiltCount(s, tid);
  let kind = CIVIC_CFG.mayorKinds[built % CIVIC_CFG.mayorKinds.length];
  if (dry && townBuiltCount(s, tid, 'well') === 0) kind = 'well';
  else if (lowWood && townBuiltCount(s, tid, 'wood_pile') === 0) kind = 'wood_pile';
  else if (built === 0) kind = 'house';

  const focus = FOCUS_BY_KIND[kind] || 'food';
  const edict = MAYOR_EDICTS[kind] || MAYOR_EDICTS.signpost;
  B.edicts[tid] = edict;
  B.reg[tid] = { ruler: 'mayor', focus, day: s.day | 0, slot, kind };

  const spot = pickPerimeterSpot(s, T, kind, 41 + tid);
  let site = null;
  if (spot) {
    let r = startBuildSite(s, kind, spot[0], spot[1], { tid, by: mIdx, text: edict });
    if (!r.ok && r.reason === 'materials') {
      r = startBuildSite(s, kind, spot[0], spot[1], { tid, by: mIdx, text: edict, free: true });
    }
    if (r.ok) site = r.site;
  }
  s.events.push({ t: 'civic_plan', ruler: 'mayor', tid, kind, focus, edict, x: spot ? spot[0] : T.x, y: spot ? spot[1] : T.y, tick: s.tick });
  return { ok: true, ruler: 'mayor', tid, kind, focus, edict, site };
}

export function stepCivicGov(s, clk) {
  if (!clk || !s || !s.grid) return 0;
  if (clk !== 2 && s.minute !== CIVIC_CFG.hours[0] && s.minute !== CIVIC_CFG.hours[1]) return 0;
  let acts = 0;
  if (stepKingExpansion(s, false)) acts++;
  for (let i = 0; i < SETTLEMENTS.length; i++) {
    const T = SETTLEMENTS[i];
    if (T.kind !== 'village' && T.kind !== 'town' && T.kind !== 'hamlet') continue;
    if (mayorOf(s, T.id) < 0) continue;
    if (((hash2D(T.id, s.day | 0, (s.seed | 0) ^ 0x51a) >>> 0) % 3) !== 0) continue;
    if (stepMayorRegulation(s, T.id, false)) acts++;
  }
  return acts;
}
