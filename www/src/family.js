// www/src/family.js — Cour, mariage, foyer autonome, crises de couple, enfants (FamilyTimeCurve 15/15/30/30), évacuation.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, dispatchIntent, hash2D } from './state.js';
import { checkClearance } from './grid.js';
import { generateUniqueNpcProfile, addLivedTrait } from './progression.js';

const C = MATH_CAPS, FL = C.FLAGS, CURVE = C.CHILD_CURVE; // gestation 15 j, nourrisson 15 j, enfant 30 j, ado 30 j -> adulte J75
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const stageOf = (n) => n.ageLife & 7;
const adult = (n) => stageOf(n) >= 3 && n.bitFlags & FL.ALIVE;

export function courtNpc(s, a, b, gift = null) {
  const A = getNpc(s, a), B = getNpc(s, b);
  if (!adult(A) || !adult(B) || a === b) return { ok: false, reason: 'ineligible' };
  if (B.bitFlags & FL.MARRIED && B.householdId !== A.householdId) return { ok: false, reason: 'married' };
  const e = ext(s, a);
  let gain = 3 + (A.esteem >> 5);
  if (gift && (e.inv[gift] | 0) > 0) { e.inv[gift]--; gain += 6; }
  const eb = ext(s, b);
  eb.affection = eb.affection || {};
  eb.affection[a] = Math.min(100, (eb.affection[a] | 0) + gain);
  return { ok: true, affection: eb.affection[a] };
}

export function marryNpc(s, a, b) {
  const A = getNpc(s, a), B = getNpc(s, b), eb = ext(s, b);
  if (!adult(A) || !adult(B)) return { ok: false, reason: 'ineligible' };
  if (A.bitFlags & FL.MARRIED || B.bitFlags & FL.MARRIED) return { ok: false, reason: 'married' };
  if (((eb.affection || {})[a] | 0) < 60) return { ok: false, reason: 'affection' };
  const hh = A.householdId || ((hash2D(a, b, s.seed) % 254) + 1);
  setNpc(s, a, { bitFlags: A.bitFlags | FL.MARRIED, householdId: hh });
  setNpc(s, b, { bitFlags: B.bitFlags | FL.MARRIED, householdId: hh });
  ext(s, a).spouse = b; eb.spouse = a;
  s.events.push({ t: 'wedding', a, b, tick: s.tick });
  return { ok: true, household: hh };
}

export function stepHomemakerAi(s, idx) {
  const n = getNpc(s, idx), e = ext(s, idx);
  if (!adult(n) || n.bitFlags & FL.PLAYER || !(n.bitFlags & FL.MARRIED)) return null;
  const sp = e.spouse != null ? getNpc(s, e.spouse) : null, home = ext(s, e.spouse ?? idx);
  let act = 'rest';
  if ((e.inv.bread | 0) + (home.inv.bread | 0) < 2 && (e.inv.wheat | 0) >= 2) { e.inv.wheat -= 2; e.inv.bread = (e.inv.bread | 0) + 1; act = 'bake'; }
  else if (sp && sp.hunger > 120 && (e.inv.bread | 0) > 0) { e.inv.bread--; setNpc(s, e.spouse, { hunger: sp.hunger - 50 }); act = 'feed_spouse'; }
  else if (n.copper < 20) { setNpc(s, idx, { copper: n.copper + 3, fatigue: n.fatigue + 10 }); act = 'work'; }
  for (const c of e.children || []) {
    const k = getNpc(s, c);
    if (k.bitFlags & FL.ALIVE && k.hunger > 100 && (e.inv.bread | 0) > 0) { e.inv.bread--; setNpc(s, c, { hunger: k.hunger - 60 }); act = 'feed_child'; }
  }
  e.homeAct = act;
  return act;
}

export function handleFamilyCrisis(s, idx, kind = 'quarrel', choice = 'talk') {
  const e = ext(s, idx), n = getNpc(s, idx);
  if (e.spouse == null) return { ok: false, reason: 'single' };
  const sp = getNpc(s, e.spouse);
  const good = choice === 'talk' ? s.rng() < 0.6 + (n.esteem / 512) : choice === 'gift' ? true : s.rng() < 0.3;
  if (choice === 'gift' && n.copper < 10) return { ok: false, reason: 'copper' };
  if (choice === 'gift') setNpc(s, idx, { copper: n.copper - 10 });
  setNpc(s, e.spouse, { moral: sp.moral + (good ? 8 : -15), loyalty: sp.loyalty + (good ? 5 : -20) });
  if (!good && sp.loyalty < 40) {
    setNpc(s, e.spouse, { bitFlags: sp.bitFlags & ~FL.MARRIED });
    setNpc(s, idx, { bitFlags: n.bitFlags & ~FL.MARRIED });
    ext(s, e.spouse).spouse = null; e.spouse = null;
    s.events.push({ t: 'separation', idx, kind, tick: s.tick });
    return { ok: true, separated: true };
  }
  return { ok: true, resolved: good };
}

export function conceiveChild(s, a, b) {
  const A = getNpc(s, a), B = getNpc(s, b);
  if (!(A.bitFlags & FL.MARRIED) || A.householdId !== B.householdId) return { ok: false, reason: 'not_couple' };
  const mother = (ext(s, b).sex | 0) === 1 ? a : b, M = mother === a ? A : B;
  if (M.bitFlags & FL.PREGNANT) return { ok: false, reason: 'pregnant' };
  if (s.rng() > 0.5) return { ok: true, conceived: false };
  setNpc(s, mother, { bitFlags: M.bitFlags | FL.PREGNANT });
  ext(s, mother).due = s.day + CURVE[0];
  ext(s, mother).father = mother === a ? b : a;
  return { ok: true, conceived: true, due: s.day + CURVE[0] };
}

export function inheritChildProfile(s, childIdx, pa, pb) {
  const A = getNpc(s, pa), B = getNpc(s, pb), h = hash2D(childIdx, s.day, s.seed);
  generateUniqueNpcProfile(s, childIdx, s.seed ^ h);
  setNpc(s, childIdx, {
    primaryDisc: h & 1 ? A.primaryDisc : B.primaryDisc, secondaryDisc: h & 2 ? A.secondaryDisc : B.secondaryDisc,
    bodyFat: (A.bodyFat + B.bodyFat) >> 1, bodyFitness: (A.bodyFitness + B.bodyFitness) >> 1, rig: h & 4 ? A.rig : B.rig,
    faction: A.faction, householdId: A.householdId, level: 1, ageLife: 0
  });
  const traits = [...ext(s, pa).traits, ...ext(s, pb).traits];
  if (traits.length) addLivedTrait(s, childIdx, traits[h % traits.length]);
  return childIdx;
}

export function stepChildrenGrowth(s) {
  let births = 0, grown = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i);
    if (!(n.bitFlags & FL.ALIVE)) continue;
    const e = ext(s, i);
    if (n.bitFlags & FL.PREGNANT && s.day >= (e.due | 0)) {
      setNpc(s, i, { bitFlags: n.bitFlags & ~FL.PREGNANT });
      const c = dispatchIntent(s, { type: 'spawn', npc: { gridX: n.gridX, gridY: n.gridY, faction: n.faction, ageLife: 0, hp: 50, maxHp: 50 } });
      if (c >= 0) {
        inheritChildProfile(s, c, i, e.father ?? i);
        setNpc(s, c, { hp: 50, maxHp: 50, gridX: n.gridX, gridY: n.gridY });
        ext(s, c).born = s.day; for (const k of ['home', 'house', 'hearth', 'town', 'fam']) if (e[k] !== undefined) ext(s, c)[k] = e[k]; ext(s, c).kin = i; // né au foyer
        for (const p of [i, e.father]) if (p != null) (ext(s, p).children || (ext(s, p).children = [])).push(c);
        births++;
        if (i === s.playerIdx || e.father === s.playerIdx) s.milestones |= 4;
        s.events.push({ t: 'birth', idx: c, tick: s.tick });
      }
      continue;
    }
    const st = stageOf(n);
    if (st >= 3 || e.born == null) continue;
    const age = s.day - e.born, limits = [CURVE[1], CURVE[1] + CURVE[2], CURVE[1] + CURVE[2] + CURVE[3]];
    const target = age >= limits[2] ? 3 : age >= limits[1] ? 2 : age >= limits[0] ? 1 : 0;
    if (target !== st) {
      const hp = target === 3 ? 90 : target === 2 ? 70 : 55;
      setNpc(s, i, { ageLife: (n.ageLife & ~7) | target, maxHp: hp, hp: Math.max(n.hp, hp - 10) });
      grown++;
    }
  }
  return { births, grown };
}

export function passSeasonAtHome(s, idx) {
  const n = getNpc(s, idx), e = ext(s, idx);
  if (s.combat) return { ok: false, reason: 'combat' };
  const days = s.season === 0 ? MATH_CAPS.DAYS_SUMMER - ((s.day - 1) % 30) : 30 - ((s.day - 1) % 30);
  const food = (e.inv.bread | 0) + (e.inv.wheat | 0) + (e.inv.meat | 0);
  const fed = food >= Math.ceil(days / 3);
  setNpc(s, idx, { hunger: fed ? 40 : 160, cold: 0, fatigue: 0, bodyFat: n.bodyFat + (fed ? 0 : -20) });
  e.inv.bread = 0; e.inv.wheat = Math.max(0, (e.inv.wheat | 0) - days);
  return { ok: true, days, fed };
}

export function evacuateChildrenToSafety(s, x, y, radius = 8) {
  const moved = [];
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i);
    if (!(n.bitFlags & FL.ALIVE) || stageOf(n) >= 2) continue;
    if (Math.abs(n.gridX - x) > radius || Math.abs(n.gridY - y) > radius) continue;
    for (let r = radius + 4; r < radius + 30; r += 2) {
      const tx = x + Math.sign(n.gridX - x || 1) * r, ty = y + Math.sign(n.gridY - y || 1) * r;
      if (checkClearance(s.grid, tx, ty, 1)) { setNpc(s, i, { gridX: tx, gridY: ty, bitFlags: n.bitFlags | FL.FLEE }); moved.push(i); break; }
    }
  }
  return moved;
}
