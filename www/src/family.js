// www/src/family.js — Cour, mariage, foyer autonome, crises de couple, enfants (FamilyTimeCurve 15/15/30/30), évacuation.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, dispatchIntent, hash2D } from './state.js';
import { checkClearance } from './grid.js';
import { generateUniqueNpcProfile, addLivedTrait } from './progression.js';
import { standing } from './repute.js';

const C = MATH_CAPS, FL = C.FLAGS, CURVE = C.CHILD_CURVE; // gestation 15 j, nourrisson 15 j, enfant 30 j, ado 30 j -> adulte J75
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const stageOf = (n) => n.ageLife & 7;
const adult = (n) => stageOf(n) >= 3 && n.bitFlags & FL.ALIVE;

export function courtNpc(s, a, b, gift = null) {
  const A = getNpc(s, a), B = getNpc(s, b);
  if (!adult(A) || !adult(B) || a === b) return { ok: false, reason: 'ineligible' };
  if (B.bitFlags & FL.MARRIED && B.householdId !== A.householdId) return { ok: false, reason: 'married' };
  const e = ext(s, a), eb = ext(s, b), st = eb.town !== undefined ? standing(s, eb.town) : ''; // ce que les siens pensent du prétendant (repute.js), pas une jauge universelle
  let gain = 3 + ({ honored: 3, liked: 2, disliked: -2, hated: -5, feared: -4 }[st] | 0);
  if (courtNpc.look && ((eb.affection || {})[a] | 0) < 10) gain += courtNpc.look(s, b, a); // le premier regard de b (impress.js) : belle mise, cran, propreté, ou crasse et haillons
  if (gift && (e.inv[gift] | 0) > 0) { e.inv[gift]--; gain += 6; }
  if (eb.cd === s.day) gain = Math.min(gain, gift ? 2 : 0); else eb.cd = s.day; // on ne conquiert pas un cœur en un après-midi : un vrai pas par jour
  eb.affection = eb.affection || {};
  eb.affection[a] = Math.max(0, Math.min(100, (eb.affection[a] | 0) + gain));
  return { ok: true, affection: eb.affection[a], gain };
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
  const mother = (ext(s, a).sex | 0) === 1 && (ext(s, b).sex | 0) !== 1 ? a : b, M = mother === a ? A : B; // sex 1 = femme (npc_look.js)
  if (M.bitFlags & FL.PREGNANT) return { ok: false, reason: 'pregnant' };
  if ((ext(s, a).children || []).filter((c) => getNpc(s, c).bitFlags & FL.ALIVE).length >= 4) return { ok: false, reason: 'full' }; // quatre enfants au plus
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
        ext(s, c).born = s.day; for (const k of ['home', 'house', 'hearth', 'town', 'fam']) { const v = e[k] !== undefined ? e[k] : (s.ext[e.father] || {})[k]; if (v !== undefined) ext(s, c)[k] = v; } ext(s, c).kin = i; // né au foyer (celui du père si la mère n'a pas de toit)
        for (const p of [i, e.father]) if (p != null) (ext(s, p).children || (ext(s, p).children = [])).push(c);
        births++;
        if (i === s.playerIdx || e.father === s.playerIdx) s.milestones |= 4;
        s.events.push({ t: 'birth', idx: c, tick: s.tick });
      }
      continue;
    }
    const st = stageOf(n);
    if (st < 3 && e.born == null && e.age !== undefined && !(n.bitFlags & FL.BEAST)) { // enfants des bourgs : un an tous les 30 jours ; à 16 ans, adulte au métier de ses parents
      const yrs = e.age + Math.floor((e.ageDays | 0) / 30), to = yrs < 11 ? 1 : yrs < 16 ? 2 : 3;
      if (to !== st) { setNpc(s, i, { ageLife: (n.ageLife & ~7) | to, maxHp: to === 3 ? 80 : 60, hp: Math.max(n.hp, to === 3 ? 70 : 50) }); if (to === 3 && e.kin != null && s.ext[e.kin]) { e.cls = s.ext[e.kin].cls ?? 5; e.work = s.ext[e.kin].work; if (s.rt) delete s.rt[i]; } grown++; }
      continue;
    }
    if (st >= 3 || e.born == null) continue;
    const age = s.day - e.born, limits = [CURVE[1], CURVE[1] + CURVE[2], CURVE[1] + CURVE[2] + CURVE[3]];
    const target = age >= limits[2] ? 3 : age >= limits[1] ? 2 : age >= limits[0] ? 1 : 0;
    if (target !== st) {
      const hp = target === 3 ? 90 : target === 2 ? 70 : 55;
      setNpc(s, i, { ageLife: (n.ageLife & ~7) | target, maxHp: hp, hp: Math.max(n.hp, hp - 10) });
      if (target === 3) e.age = 16; // l'âge tiré à sa naissance était celui d'un adulte quelconque : à 16 ans, ni cheveux gris ni voix de vieux
      grown++; if (s.rt) delete s.rt[i]; // nouvel emploi du temps (enfant qui joue, puis adulte qui travaille)
      s.events.push({ t: 'grown', idx: i, stage: target, tick: s.tick });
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
