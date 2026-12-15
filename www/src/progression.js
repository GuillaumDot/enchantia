// www/src/progression.js — Profils uniques, forge, évolution armes/sorts, perks, synergies, ValidThreatGate.
import { MATH_CAPS, CLASSES } from './data_world.js';
import { WEAPON_MATRIX, SPELL_MATRIX, PERKS, SYNERGIES } from './data_gear.js';
import { getNpc, setNpc, hash2D, nextItemUid, recordWeaponUse, recordSpellUse } from './state.js';

const STAGE_XP = [0, 12, 30, 60, 100];
const N = {};

function ext(s, i) {
  return s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0, cls: 0, age: 0, xp: 0 });
}

export function validateThreatGate(userLevel, targetLevel, usesThisCombat, isDummy = false, stage = 0) {
  if (usesThisCombat >= MATH_CAPS.THREAT_USES) return false;
  if (isDummy) return stage < MATH_CAPS.DUMMY_STAGE_CAP;
  return targetLevel >= userLevel - MATH_CAPS.THREAT_GAP;
}

export function generateUniqueNpcProfile(s, idx, seed = s.seed) {
  const h = hash2D(idx, seed, 0xC1A55), h2 = hash2D(seed, idx, 0xFACE);
  const cls = h % CLASSES.length, c = CLASSES[cls], lvl = 1 + (h2 % 12);
  const hp = Math.min(MATH_CAPS.HP_HUMAN[1], Math.max(MATH_CAPS.HP_HUMAN[0], c.hp + lvl * 6 + ((h >> 8) % 30)));
  const fat = 60 + ((h >>> 12) % 120), fit = 60 + ((h >>> 20) % 120); // >>> : un h au-dessus de 2^31 donnait des corps à 0 de muscle (un habitant sur deux)
  setNpc(s, idx, {
    level: lvl, primaryDisc: cls, secondaryDisc: (h >> 4) % CLASSES.length, maxHp: hp, hp, bodyFat: fat, bodyFitness: fit,
    rig: (h >> 16) % 6, esteem: (h2 >> 8) & 127, moral: 100 + ((h2 >> 16) & 63)
  });
  const e = ext(s, idx);
  e.cls = cls; e.age = 18 + (h2 % 40);
  const W = ['sword', 'axe', 'spear', 'bow', 'dagger', 'mace'], M = ['bronze', 'iron', 'iron', 'steel'];
  e.gear.weapon = c.key === 'mage' || c.key === 'priest' ? 'dagger_iron' : `${W[(h >>> 3) % W.length]}_${M[(h2 >>> 3) % M.length]}`;
  e.gear.armor = lvl > 6 ? 'mail_iron' : 'gambeson_wood';
  if (c.key === 'mage') e.spells.bolt_fire = { stage: 0, xp: 0 };
  return e;
}

export function forgeWeapon(s, baseKey, quality = 50, smithIdx = -1) {
  const w = WEAPON_MATRIX[baseKey];
  if (!w) return null;
  const item = { uid: nextItemUid(s), key: baseKey, q: Math.max(1, Math.min(100, quality | 0)), stage: 0, xp: 0, patina: 0, mark: 0, owner: smithIdx };
  if (s.items.length >= MATH_CAPS.FORGED_CAP) s.items.shift();
  s.items.push(item);
  return item;
}

function bump(obj) {
  obj.xp++;
  while (obj.stage < STAGE_XP.length - 1 && obj.xp >= STAGE_XP[obj.stage + 1]) obj.stage++;
  return obj.stage;
}

export function evolveWeapon(s, item, userIdx, targetIdx) {
  const r = recordWeaponUse(s, userIdx, targetIdx, item.uid);
  if (!r) return false;
  if (r === 'dummy' && item.stage >= MATH_CAPS.DUMMY_STAGE_CAP) return false;
  const before = item.stage;
  bump(item);
  if (r === 'dummy' && item.stage > MATH_CAPS.DUMMY_STAGE_CAP) { item.stage = MATH_CAPS.DUMMY_STAGE_CAP; }
  item.patina = Math.min(255, item.patina + 3);
  if (item.stage > before) s.events.push({ t: 'weapon_stage', uid: item.uid, stage: item.stage, tick: s.tick });
  return true;
}

export function evolveSpell(s, userIdx, spellKey, targetIdx) {
  if (!SPELL_MATRIX[spellKey]) return false;
  const e = ext(s, userIdx), sp = e.spells[spellKey] || (e.spells[spellKey] = { stage: 0, xp: 0 });
  const r = recordSpellUse(s, userIdx, targetIdx, spellKey);
  if (!r || (r === 'dummy' && sp.stage >= MATH_CAPS.DUMMY_STAGE_CAP)) return false;
  bump(sp);
  if (r === 'dummy') sp.stage = Math.min(sp.stage, MATH_CAPS.DUMMY_STAGE_CAP);
  return true;
}

export function unlockPerk(s, idx, perkKey) {
  const p = PERKS[perkKey], e = ext(s, idx);
  if (!p || e.perks.includes(perkKey) || e.points < p.cost) return false;
  e.points -= p.cost; e.perks.push(perkKey);
  return true;
}

export function getActiveSynergies(perks) {
  const out = [];
  for (const syn of SYNERGIES) if (syn.need.every((k) => perks.includes(k))) out.push(syn);
  return out;
}

export function addLivedTrait(s, idx, trait) {
  const e = ext(s, idx);
  if (e.traits.includes(trait)) return false;
  e.traits.push(trait);
  if (e.traits.length > 8) e.traits.shift();
  const n = getNpc(s, idx, N);
  if (trait === 'scarred') setNpc(s, idx, { dread: n.dread + 10 });
  if (trait === 'veteran') setNpc(s, idx, { moral: n.moral + 10 });
  return true;
}
