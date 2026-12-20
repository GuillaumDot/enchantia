// www/src/mob_spawn.js — Génération écologique, jour/nuit et renouvellement maîtrisé des animaux/mobs (CORE pur, 0 DOM/Three/aléa).
// Respecte les biomes (BIOME entier), la distance aux bourgs (jamais intra-muros), la profondeur d'eau (<= 0,5 * hauteur de corps),
// l'activité jour/nuit (loups nocturnes, goules près des ruines/cimetières la nuit, bandits sur routes, faune paisible en plaine/bois) et les caps.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { checkClearance } from './grid.js';
import { sampleBiome, BIOME, zoneAt } from './biome.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { roomAt } from './interiors.js';
import { waterDepthAt } from './elem_water.js';
import { outfitNpc } from './outfit.js';

const FL = MATH_CAPS.FLAGS, B = BIOME, N = {}, P = {}, BO = {};

export const MOB_CFG = Object.freeze({
  townPad: 12,
  viewPad: 18,
  maxPerCycle: 12,
  caps: Object.freeze({
    wolf: 64, boar: 60, bear: 16, stag: 84, roe: 96, chamois: 34, fox: 28, lynx: 14, bandit: 56, ghoul: 26,
  }),
  roles: Object.freeze({
    alpha: Object.freeze({ hp: 1.25, moral: 185 }),
    scout: Object.freeze({ hp: 0.9, moral: 145 }),
    lone: Object.freeze({ hp: 1.15, moral: 160 }),
    raider: Object.freeze({ hp: 1.0, moral: 150 }),
    haunt: Object.freeze({ hp: 1.1, moral: 220 }),
    graze: Object.freeze({ hp: 1.0, moral: 110 }),
  }),
});

export function isNightHour(minute) {
  const h = ((minute | 0) / 60) % 24;
  return h >= 21 || h < 5;
}

export function nearTownSafe(x, y, pad = MOB_CFG.townPad) {
  for (let i = 0; i < SETTLEMENTS.length; i++) {
    const t = SETTLEMENTS[i];
    const r = (t.r | 0) + pad;
    if (Math.hypot(x - t.x, y - t.y) < r) return true;
  }
  return false;
}

export function isValidMobSpot(s, x, y, bodyH = 1.7, checkHero = true) {
  if (nearTownSafe(x, y)) return false;
  if (roomAt(x, y)) return false;
  if (zoneAt.sea(s.seed, x, y)) return false;
  if (s.grid && !checkClearance(s.grid, x, y, 1)) return false;
  if (s.grid && waterDepthAt(s, x, y) > bodyH * 0.5) return false;
  if (checkHero && s.playerIdx >= 0) {
    const p = getNpc(s, s.playerIdx, P);
    if (Math.hypot(x - p.gridX, y - p.gridY) < MOB_CFG.viewPad) return false;
  }
  return true;
}

export function mobCounts(s) {
  const c = { wolf: 0, boar: 0, bear: 0, stag: 0, roe: 0, chamois: 0, fox: 0, lynx: 0, bandit: 0, ghoul: 0, total: 0 };
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.CARCASS) continue;
    const e = s.ext[i] || {};
    if (e.tamed || e.follow || e.calm) continue;
    if (e.kind === 'ghoul') { c.ghoul++; c.total++; continue; }
    if (e.kind === 'roe' || e.kind === 'chamois' || e.kind === 'fox' || e.kind === 'lynx') { c[e.kind]++; c.total++; continue; }
    if (n.bitFlags & FL.BEAST) {
      const v = n.beastVar & 3;
      if (v === 0) { c.wolf++; c.total++; }
      else if (v === 1) { c.boar++; c.total++; }
      else if (v === 2 && !e.boss) { c.bear++; c.total++; }
      else if (v === 3 && !e.kind) { c.stag++; c.total++; }
    } else if (n.bitFlags & FL.HOSTILE) {
      c.bandit++; c.total++;
    }
  }
  return c;
}

function pickSlot(s) {
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    if ((n.bitFlags & FL.DEAD) && !(n.bitFlags & FL.ALIVE)) return i;
  }
  return s.npcCount < Math.min((s.cap | 0) || 2048, 2032) ? dispatchIntent(s, { type: 'spawn' }) : -1;
}

export function spawnMobUnit(s, spec, x, y, role = 'lone') {
  const bodyH = spec.beast ? (spec.bv === 2 ? 1.5 : 1.1) : 1.7;
  if (!isValidMobSpot(s, x, y, bodyH, false)) return -1;
  const idx = pickSlot(s);
  if (idx < 0) return -1;
  const mod = MOB_CFG.roles[role] || MOB_CFG.roles.lone;
  const maxHp = Math.max(12, Math.round(spec.hp * mod.hp));
  const flags = FL.ALIVE | (spec.beast ? FL.BEAST : FL.HOSTILE);
  setNpc(s, idx, {
    entityId: (hash2D(x, y, (s.seed | 0) ^ (idx * 17)) >>> 0) & 0x7fffffff,
    gridX: x,
    gridY: y,
    hp: maxHp,
    maxHp,
    moral: mod.moral,
    fatigue: 0,
    hunger: 40,
    thirst: 30,
    cold: 0,
    copper: spec.copper || 0,
    faction: spec.beast ? 3 : 2,
    beastVar: spec.bv | 0,
    stage: 1,
    bitFlags: flags,
  });
  const extObj = {
    perks: [], traits: [], inv: spec.inv ? { ...spec.inv } : {},
    gear: { weapon: spec.weapon || 'fists', armor: spec.armor || null },
    spells: {}, points: 0,
    mobRole: role,
    den: [x, y],
    home: [x, y],
  };
  if (spec.extKind) extObj.kind = spec.extKind;
  else if (!spec.beast) extObj.kind = spec.kind;
  if (spec.lairId) extObj.lair = spec.lairId;
  s.ext[idx] = extObj;
  if (!spec.beast && spec.kind !== 'ghoul') outfitNpc(s, idx);
  return idx;
}

function chooseSpec(s, x, y, night, salt) {
  const b = sampleBiome(s.seed, x, y, BO).b;
  const r = (hash2D(x ^ salt, y + salt, (s.seed | 0) ^ 0x511) >>> 0) % 100;
  if (night) {
    for (let i = 0; i < SITES.length; i++) {
      const st = SITES[i];
      if (/ruin|grave|tomb|crypt|barrow/i.test(st.kind || st.key || '') && Math.hypot(x - st.x, y - st.y) < 42) {
        return { kind: 'ghoul', extKind: 'ghoul', beast: true, bv: 0, hp: 42, weapon: 'fists', role: 'haunt', pack: 2 };
      }
    }
  }
  if (b === B.PINEWOOD || b === B.DEEPWOOD || b === B.BIRCH) {
    if (night && r < 48) return { kind: 'wolf', beast: true, bv: 0, hp: 30, role: 'alpha', pack: 3 };
    if (r < 34) return { kind: 'roe', extKind: 'roe', beast: true, bv: 3, hp: 30, role: 'graze', pack: 3 };
    if (r < 58) return { kind: 'boar', beast: true, bv: 1, hp: 36, role: 'lone', pack: 2 };
    if (r < 78) return { kind: 'wolf', beast: true, bv: 0, hp: 30, role: 'alpha', pack: 2 };
    if (r < 90) return { kind: 'fox', extKind: 'fox', beast: true, bv: 0, hp: 28, role: 'scout', pack: 2 };
    return { kind: 'lynx', extKind: 'lynx', beast: true, bv: 0, hp: 64, role: 'lone', pack: 1 };
  }
  if (b === B.HIGHLAND || b === B.ALPINE) {
    if (r < 55) return { kind: 'chamois', extKind: 'chamois', beast: true, bv: 3, hp: 40, role: 'graze', pack: 3 };
    if (r < 82) return { kind: 'bear', beast: true, bv: 2, hp: 64, role: 'lone', pack: 1 };
    return { kind: 'lynx', extKind: 'lynx', beast: true, bv: 0, hp: 64, role: 'lone', pack: 1 };
  }
  if (b === B.MARSH || b === B.BOG) {
    if (night && r < 45) return { kind: 'ghoul', extKind: 'ghoul', beast: true, bv: 0, hp: 42, weapon: 'fists', role: 'haunt', pack: 2 };
    return { kind: 'boar', beast: true, bv: 1, hp: 36, role: 'lone', pack: 3 };
  }
  if (r < 48) return { kind: 'stag', beast: true, bv: 3, hp: 38, role: 'graze', pack: 3 };
  if (r < 68) return { kind: 'fox', extKind: 'fox', beast: true, bv: 0, hp: 28, role: 'scout', pack: 2 };
  return { kind: 'brigand', beast: false, bv: 0, hp: 42, copper: 12, weapon: 'sword_iron', role: 'raider', pack: 2 };
}

export function stepMobSpawn(s, clk) {
  const w = s.wt || (s.wt = {});
  const slot = (s.day | 0) * 2 + (isNightHour(s.minute) ? 1 : 0);
  if (w.mobSlot === slot) return 0;
  w.mobSlot = slot;
  if (s.playerIdx < 0 || !s.grid) return 0;

  const night = isNightHour(s.minute);
  const cnt = mobCounts(s);
  const p = getNpc(s, s.playerIdx, P);
  let spawned = 0;

  for (let tries = 0; tries < 40 && spawned < MOB_CFG.maxPerCycle; tries++) {
    const h = hash2D(slot * 19 + tries, p.gridX ^ (p.gridY << 3), (s.seed | 0) ^ 0x9e37) >>> 0;
    const ang = ((h & 255) / 256) * Math.PI * 2;
    const dist = 24 + ((h >>> 8) % 68);
    const x = Math.round(p.gridX + Math.cos(ang) * dist);
    const y = Math.round(p.gridY + Math.sin(ang) * dist);
    const spec = chooseSpec(s, x, y, night, tries * 13);
    const key = spec.kind === 'brigand' ? 'bandit' : spec.kind;
    if ((cnt[key] | 0) >= (MOB_CFG.caps[key] | 0)) continue;
    const bodyH = spec.beast ? (spec.bv === 2 ? 1.5 : 1.1) : 1.7;
    if (!isValidMobSpot(s, x, y, bodyH, true)) continue;

    const lead = spawnMobUnit(s, spec, x, y, spec.role);
    if (lead < 0) continue;
    cnt[key]++; spawned++;
    const packN = Math.min(spec.pack - 1, MOB_CFG.caps[key] - cnt[key], MOB_CFG.maxPerCycle - spawned);
    for (let k = 0; k < packN; k++) {
      const ox = x + (k === 0 ? 1 : -1), oy = y + (k === 1 ? 1 : 0);
      if (!isValidMobSpot(s, ox, oy, bodyH, true)) continue;
      const m = spawnMobUnit(s, spec, ox, oy, k === 0 ? 'scout' : 'lone');
      if (m >= 0) { s.ext[m].lead = lead; cnt[key]++; spawned++; }
    }
  }
  return spawned;
}
