// www/src/combat.js — Combat tactique headless : bulle 15/22 m, 10 PA + banking, MATH_CAPS, gore borné.
import { MATH_CAPS, CLASSES } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX, PERKS, SYNERGIES, BEAST_TRAITS } from './data_gear.js';
import { getNpc, setNpc } from './state.js'; import { ghostHit } from './ghosts.js'; import { masteryMods, duelMods } from './mastery.js'; import { jobFx } from './knack_jobs.js';
import { getCell, setCell } from './grid.js'; import { armOf, wound, fall, severLimb, splint, bodyTurn } from './combat_body.js'; import { leave, arrive, face, parry, turnStart } from './combat_react.js'; import { stain, coverHit } from './combat_chem.js'; import { evacuateChildrenToSafety } from './family.js'; import { guardHit } from './combat_guard.js'; import { foes, muster, noteAttack, stillFighting } from './relations.js'; import { afterFight } from './surrender.js'; import { isEnvAct, envPreview, envExec, envMods, reach, moveCost, turnEnv } from './combat_env.js'; import { preCombat, seize, turnSurprise } from './initiative.js';

import { blowMods, afterBlow } from './combat_blow.js'; import { koSkip } from './afflict.js'; // genre du coup, poids, assommer, enduits
import { sfMods } from './sf_mods.js'; import { withLimb, comboMods, comboAfter } from './combo.js'; // enchaînements ; pied, genou, coude, pommeau, bouclier
import { occupantAt, swapAfterStep } from './collide.js'; import { faunaTraits } from './fauna.js'; // renard, lynx, chamois, goule : leur cuir et leur dépouille
const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {};
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
const bare = () => ({ perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }), ext = (s, i) => { const e = s.ext[i]; return e ? (e.gear && e.perks ? e : Object.assign(e, bare(), { ...e })) : (s.ext[i] = bare()); }; // une fiche faite pour un seul champ ({ calm }) n'a pas d'équipement
const isChild = (s, i) => (s.dv.getUint8(i * 64 + 63) & 7) < 2; // Protection Absolue O(1)
// Talents qui encaissent (Endurci) : ce que le corps retire en plus de l'armure.
const soak = (e) => { let r = 0; for (const k of (e && e.perks) || []) r += (PERKS[k] && PERKS[k].dr) || 0; return r; };
const flags = (s, i) => s.dv.getUint32(i * 64 + 32, true);
const cells = (m) => m / C.CELL_M;

export function getMasteryModifiers(s, idx, weaponKey) {
  const n = getNpc(s, idx, A), e = ext(s, idx), w = WEAPON_MATRIX[weaponKey] || WEAPON_MATRIX.fists;
  const r = { acc: 0, dmg: 0, pen: w.pen, crit: 0, apRed: 0, fatigueRed: 0, dr: 0, bank: C.AP_BANK };
  const add = (p) => { r.acc += p.acc || 0; r.crit += p.crit || 0; r.pen += p.pen || 0; r.apRed += p.apRed || 0; r.fatigueRed += p.fatigueRed || 0; r.dr += p.dr || 0; if (p.bank) r.bank = C.AP_BANK_PERK; };
  for (const k of e.perks) if (PERKS[k]) add(PERKS[k]);
  for (const syn of SYNERGIES) if (syn.need.every((k) => e.perks.includes(k))) add(syn);
  r.acc += Math.min(20, n.level >> 2); r.dmg = Math.floor(n.level / 5) + (n.bodyFitness > 150 ? 2 : 0);
  masteryMods(s, idx, weaponKey, w, r); // discipline, arme, corps, préparations (mastery.js)
  r.pen = clamp(0, C.ARMOR_PEN_MAX, r.pen); r.crit = clamp(0, C.CRIT_MAX, r.crit);
  r.apRed = clamp(0, C.AP_RED_MAX, r.apRed); r.fatigueRed = clamp(0, C.FATIGUE_RED_MAX, r.fatigueRed);
  return r;
}

export function enterCombat(s, centerIdx) {
  if (s.net) return null; // invité d'une île : c'est l'hôte qui mène les mêlées
  const c = getNpc(s, centerIdx, A), R = cells(C.BUBBLE_IN_M);
  const cb = { slots: new Int32Array(C.BUBBLE_SLOTS).fill(-1), ap: new Uint8Array(C.BUBBLE_SLOTS), bank: new Uint8Array(C.BUBBLE_SLOTS),
    n: 0, turn: 0, round: 1, cx: c.gridX, cy: c.gridY, undo: null, log: [], over: false };
  s.uses.clear();
  const m = muster(s, c.gridX, c.gridY, R, C.BUBBLE_SLOTS); // qui se bat, qui fuit : relations.js (camps, tempérament des bêtes, garde)
  for (const i of m.flee) setNpc(s, i, { bitFlags: flags(s, i) | FL.FLEE }); const pre = preCombat(s, m.inn); // dormeurs et pris au dépourvu, lus avant que la bulle ne réveille tout le monde
  for (const i of m.inn) { cb.slots[cb.n] = i; cb.ap[cb.n] = C.AP_TURN; cb.n++; setNpc(s, i, { bitFlags: (flags(s, i) | FL.COMBAT) & ~(FL.ASLEEP | FL.FLEE) }); if (s.rt && s.rt[i]) s.rt[i].wk = s.tick + 1200; } // on ne se rendort pas dans les deux heures (npc_routine.js)
  seize(s, cb, pre); s.combat = cb; s.events.push({ t: 'combat_start', n: cb.n, tick: s.tick }); evacuateChildrenToSafety(s, cb.cx, cb.cy, Math.ceil(R)); // le plus vif d'abord (initiative.js) ; protection absolue : les enfants de la bulle sont mis à l'abri
  return cb;
}

function slotOf(cb, idx) { for (let i = 0; i < cb.n; i++) if (cb.slots[i] === idx) return i; return -1; }

export function previewAction(s, actorIdx, act) { return withLimb(s, actorIdx, act, () => preview0(s, actorIdx, act), { ok: false, hit: 0, min: 0, max: 0, ap: 0, reason: 'limb', notes: [] }); }
function preview0(s, actorIdx, act) {
  const cb = s.combat, a = getNpc(s, actorIdx, A), e = ext(s, actorIdx), slot = cb ? slotOf(cb, actorIdx) : -1;
  const res = { ok: false, hit: 0, min: 0, max: 0, ap: 0, reason: '', notes: [] }; if (isEnvAct(act)) return sfMods.env(s, actorIdx, act, envPreview(s, actorIdx, act, slot < 0 ? 99 : cb.ap[slot], res)); // pousser, parade, pierre
  if (act.kind === 'move' || act.kind === 'tourniquet' || act.kind === 'heal') {
    res.ap = act.kind === 'move' ? moveCost(s, a.gridX, a.gridY, act.x ?? a.gridX, act.y ?? a.gridY, actorIdx) : C.AP_FLOOR_ACTION; res.ok = slot < 0 || cb.ap[slot] >= res.ap; return res;
  }
  const t = act.targetIdx;
  if (t == null || t < 0 || t >= s.npcCount || isChild(s, t) || !(flags(s, t) & FL.ALIVE)) { res.reason = t >= 0 && t < s.npcCount && isChild(s, t) ? 'protected' : 'target'; return res; }
  const d = getNpc(s, t, B), wk = act.limb ? 'fists' : e.gear.weapon, w = armOf(s, actorIdx, a), m = getMasteryModifiers(s, actorIdx, wk); // crocs de la bête, arme tenue, poings du manchot (combat_body.js)
  const why = reach(s, a, d, w) || (reach.apart && reach.apart(s, actorIdx, t, w) ? 'sight' : ''); // corps à corps : cases voisines seulement ; tir : portée + ligne de vue
  if (why) { res.reason = why; return res; }
  const de = ext(s, t), ar = ARMOR_MATRIX[de.gear.armor] || { dt: 0, dr: 0 };
  const beast = flags(s, t) & FL.BEAST ? faunaTraits(s.ext[t]) || Object.values(BEAST_TRAITS)[d.beastVar % 5] : null;
  const dt = ar.dt + (beast ? beast.dt[Math.min(2, d.stage)] : 0);
  const cls = CLASSES[a.primaryDisc % CLASSES.length];
  const cover = envMods(s, actorIdx, a, t, d, w, res); // couvert, arbres, nuit, garde, tireur gêné, flanc et dos, blessures, vent
  const ha = (getCell(s.grid, a.gridX, a.gridY) >> 12) & 3, hd = (getCell(s.grid, d.gridX, d.gridY) >> 12) & 3;
  const pen = (a.fatigue > 160 ? 10 : a.fatigue > 100 ? 5 : 0) + (a.intox >> 4), part = act.part | 0;
  res.hit = clamp(C.ACC_MIN, C.ACC_MAX, Math.round(cls.acc + a.level * C.DISC_ACC + w.acc + m.acc - cover
    + (ha > hd || (envMods.high && envMods.high(s, actorIdx, t, !!w.ammo)) ? C.HEIGHT : 0) - C.ANATOMY[part] - pen));
  const effDT = Math.max(0, dt * (1 - clamp(0, C.ARMOR_PEN_MAX, m.pen)));
  const dr = clamp(0, C.DR_MAX, ar.dr + soak(de)), raw = w.dmg + m.dmg;
  res.min = Math.max(1, Math.floor((raw * 0.8 - effDT) * (1 - dr)));
  res.max = Math.max(1, Math.floor((raw * 1.2 - effDT) * (1 - dr)));
  duelMods(s, actorIdx, t, res); blowMods(s, actorIdx, t, w, res, part); comboMods(s, actorIdx, t, res); // attaque combinée, parade de l'arme adverse (mastery.js) ; armure contre tranchant, pointe ou masse, poids porté (combat_blow.js)
  if (part === 1) { res.min = Math.round(res.min * C.HEAD_DMG); res.max = Math.round(res.max * C.HEAD_DMG); } // à la tête : moins sûr, mais il le sent passer
  res.ap = Math.max(C.AP_FLOOR_ACTION, w.ap - m.apRed + (res.apHeft | 0)); // arme trop lourde pour ce bras : un PA de plus ; bois vif : un de moins (arm_heft.js)
  if (cb && cb.br) sfMods(s, actorIdx, t, act, res); // Le Souffle : le geste, celui d'en face, l'élan (sf_mods.js)
  res.ok = slot < 0 || cb.ap[slot] >= res.ap; if (!res.ok) res.reason = 'ap';
  return res;
}

function juice(s, crit) {
  s.events.push({ t: 'hitstop', ms: C.HITSTOP_MS, tick: s.tick }, { t: 'haptic', style: crit ? 'heavy' : 'light', tick: s.tick });
  if (s.settings.shake) s.events.push({ t: 'shake', k: crit ? 0.4 : 0.2, tick: s.tick });
}

export function execAction(s, actorIdx, act) { return withLimb(s, actorIdx, act, () => exec0(s, actorIdx, act), { ok: false, reason: 'limb' }); }
function exec0(s, actorIdx, act) {
  const cb = s.combat, slot = cb ? slotOf(cb, actorIdx) : -1, pv = previewAction(s, actorIdx, act);
  if (!pv.ok || !(flags(s, actorIdx) & FL.ALIVE)) return { ok: false, reason: pv.ok ? 'dead' : pv.reason || 'ap' };
  if (slot >= 0) cb.ap[slot] -= pv.ap; if (isEnvAct(act)) { if (cb) cb.undo = null; return envExec(s, cb, slot, actorIdx, act, pv); }
  if (act.kind === 'move') {
    const a = getNpc(s, actorIdx, A), ev = s.events.length, x0 = a.gridX, y0 = a.gridY, rl = cb && actorIdx === s.playerIdx && s.cellAt ? occupantAt(s, act.x, act.y, actorIdx) : -1; // rl : le compagnon dont le héros prend la place
    if (cb) cb.undo = { idx: actorIdx, x: x0, y: y0, ap: pv.ap };
    if (s.blocked && s.blocked(act.x, act.y, actorIdx)) { if (slot >= 0) cb.ap[slot] += pv.ap; return { ok: false, reason: 'blocked' }; }
    if (rl >= 0) { // relève : ils échangent leurs places, dos à dos ; personne ne peut en profiter
      const m = getNpc(s, rl, B), mx = m.gridX, my = m.gridY; face(s, actorIdx, rl); setNpc(s, actorIdx, { gridX: act.x, gridY: act.y, actionAnim: 1 }); swapAfterStep(s, actorIdx, x0, y0); cb.undo.m = rl; cb.undo.mx = mx; cb.undo.my = my;
      const n0 = s.events.length, up = arrive(s, cb, actorIdx); if (s.events.length !== n0) cb.undo = null; s.events.push({ t: 'relay', a: actorIdx, idx: rl, tick: s.tick }); return { ok: true, kind: 'move', stopped: !up, relay: rl };
    }
    if (cb && !leave(s, cb, actorIdx, act.x, act.y)) { cb.undo = null; return { ok: true, kind: 'move', stopped: true }; } // fauché par une attaque d'opportunité
    setNpc(s, actorIdx, { gridX: act.x, gridY: act.y, actionAnim: 1 }); const up = !cb || arrive(s, cb, actorIdx); // vigilance adverse, feu, huile
    if (cb && s.events.length !== ev) cb.undo = null; // un pas qui a coûté du sang ne s'annule pas
    return { ok: true, kind: 'move', stopped: !up };
  }
  if (cb) cb.undo = null;
  if (act.kind === 'tourniquet') { const r = applyTourniquet(s, actorIdx, act.targetIdx ?? actorIdx); if (r.ok) s.events.push({ t: 'care', a: actorIdx, d: act.targetIdx ?? actorIdx, k: 'tourniquet', tick: s.tick }); else if (slot >= 0) cb.ap[slot] += pv.ap; return r; }
  if (act.kind === 'heal') { // Prêtre-Guérisseur : fournitures + PA, portée 1 case, zéro soin magique
    const t = getNpc(s, act.targetIdx, B), a = getNpc(s, actorIdx, A), e = ext(s, actorIdx);
    if (Math.max(Math.abs(t.gridX - a.gridX), Math.abs(t.gridY - a.gridY)) > 1 || (e.inv.bandage | 0) < 1) { if (slot >= 0) cb.ap[slot] += pv.ap; return { ok: false, reason: 'supplies_or_range' }; }
    e.inv.bandage--; setNpc(s, act.targetIdx, { hp: Math.min(t.maxHp, t.hp + 12 + jobFx(s, actorIdx, 'bandage', 'care') + ((e.perks || []).includes('bonesetter') ? PERKS.bonesetter.heal : 0)), injuryFlags: t.injuryFlags & ~32 }); splint(s, act.targetIdx); s.events.push({ t: 'care', a: actorIdx, d: act.targetIdx, k: 'heal', tick: s.tick }); return { ok: true, kind: 'heal' };
  }
  const t = act.targetIdx, hit = s.rng() * 100 < pv.hit;
  setNpc(s, actorIdx, { actionAnim: 2, targetId: t + 1 }); if (cb) { s.memory.set(t, s.tick + C.COMBAT_MEMORY_S); (cb.hitBy || (cb.hitBy = {}))[t] = actorIdx; } noteAttack(s, actorIdx, t); face(s, actorIdx, t);
  if (!hit) { s.events.push({ t: 'miss', a: actorIdx, d: t, part: act.part | 0, react: act.react, tick: s.tick }); comboAfter(s, actorIdx, t, act, false, 0); coverHit(s, actorIdx, t); return { ok: true, hit: false }; }
  const m = getMasteryModifiers(s, actorIdx, act.limb ? 'fists' : ext(s, actorIdx).gear.weapon), crit = s.rng() < 0.05 + m.crit;
  const dmg = ghostHit(s, actorIdx, t, parry(s, actorIdx, t, guardHit(s, actorIdx, t, Math.max(1, Math.floor((pv.min + s.rng() * (pv.max - pv.min + 1)) * (crit ? 1.5 : 1))), act.part | 0, crit))); // bouclier / casque, parade en réaction, puis fantôme : seuls l'argent et le feu mordent (ghosts.js)
  const d = getNpc(s, t, B), hp = Math.max(0, d.hp - dmg);
  setNpc(s, t, { hp, actionAnim: 3 }); juice(s, crit);
  s.events.push({ t: 'hit', a: actorIdx, d: t, dmg, crit, part: act.part | 0, react: act.react, tick: s.tick }); comboAfter(s, actorIdx, t, act, true, dmg); // geste de la série, déséquilibre du coup de pied
  const lethal = hp === 0;
  if (!(flags(s, t) & FL.GHOST)) wound(s, actorIdx, t, act.part | 0, dmg, crit, lethal); afterBlow(s, actorIdx, t, act.part | 0, dmg, crit, lethal); if (lethal) kill(s, t, actorIdx, dmg); // os brisé, membre tranché, entaille, tête ; puis à terre ou mort (combat_body.js)
  return { ok: true, hit: true, dmg, crit, lethal };
}

function kill(s, t, by = -1, dmg = 0) {
  const n = getNpc(s, t, B); if (s.settings.gore) stain(s, n.gridX, n.gridY); // sang au sol, effacé plus tard, jamais sur un objet posé (combat_chem.js)
  return fall(s, by, t, dmg);
}

export function resolveDismemberment(s, targetIdx, part, dmg, lethal) { // règle brute (sans arme) ; en combat : combat_body.wound
  const d = getNpc(s, targetIdx, B);
  if (isChild(s, targetIdx)) return 0;
  if (part === 1) { if (lethal && dmg >= 30) { setNpc(s, targetIdx, { injuryFlags: d.injuryFlags | 16 }); return 16; } return 0; }
  return dmg < d.maxHp * 0.22 ? 0 : severLimb(s, targetIdx, part - 2, lethal);
}

export function applyTourniquet(s, actorIdx, targetIdx) {
  const d = getNpc(s, targetIdx, B), e = ext(s, actorIdx);
  if (!(d.injuryFlags & 32)) return { ok: false, reason: 'no_bleed' };
  if ((e.inv.tourniquet | 0) > 0) e.inv.tourniquet--; else if ((e.inv.bandage | 0) > 0) e.inv.bandage--; else return { ok: false, reason: 'supplies' };
  setNpc(s, targetIdx, { injuryFlags: d.injuryFlags & ~32 });
  return { ok: true, kind: 'tourniquet' };
}

export function butcherCarcass(s, actorIdx, carcassIdx) {
  const f = flags(s, carcassIdx), d = getNpc(s, carcassIdx, B);
  if (!(f & FL.CARCASS)) return { ok: false, reason: 'not_carcass' };
  const bt = faunaTraits(s.ext[carcassIdx]) || Object.values(BEAST_TRAITS)[d.beastVar % 5], e = ext(s, actorIdx), bonus = e.perks.includes('butcher') ? 1.25 : 1;
  const out = {}; for (const k of bt.loot) { const n = Math.max(1, Math.floor((1 + d.stage) * bonus)); out[k] = n; e.inv[k] = (e.inv[k] | 0) + n; }
  if (butcherCarcass.more) butcherCarcass.more(s, actorIdx, d, out, e); // les tendons d'une bête à peau (sewing.js)
  setNpc(s, carcassIdx, { bitFlags: f & ~FL.CARCASS });
  return { ok: true, loot: out };
}

export function resolveDoorAction(s, actorIdx, x, y, mode = 'open') {
  const v = getCell(s.grid, x, y), sidx = getCell.sidx(v), st = s.structures[sidx - 1];
  if (!st || (st.kind !== 'door_wood' && st.kind !== 'door' && st.kind !== 'castle_gate')) return { ok: false, reason: 'no_door' };
  const cb = s.combat, slot = cb ? slotOf(cb, actorIdx) : -1, ap = mode === 'bash' ? 4 : mode === 'lockpick' ? 3 : 1;
  if (slot >= 0) { if (cb.ap[slot] < ap) return { ok: false, reason: 'ap' }; cb.ap[slot] -= ap; }
  if (mode === 'open') { if (st.locked) return { ok: false, reason: 'locked' }; st.open = !st.open; }
  else if (mode === 'lockpick') { if (s.rng() < 0.45) st.locked = false; else return { ok: true, picked: false }; }
  else {
    const bonus = ext(s, actorIdx).perks.includes('sapper') ? 2 : 1, dmg = Math.floor((8 + s.rng() * 10) * bonus);
    st.hp -= Math.max(1, dmg - st.dt);
    if (st.hp <= 0) { st.open = true; st.broken = true; setCell(s.grid, x, y, (v & ~0x00100000) >>> 0); }
  }
  const nv = getCell(s.grid, x, y);
  setCell(s.grid, x, y, st.open ? (nv & ~0x00100000) >>> 0 : (nv | 0x00100000) >>> 0);
  return { ok: true, open: !!st.open, broken: !!st.broken };
}

export function undoMove(s) {
  const cb = s.combat;
  if (!cb || !cb.undo) return false;
  const u = cb.undo, slot = slotOf(cb, u.idx), o = occupantAt(s, u.x, u.y, u.idx); if (o >= 0 && o !== u.m) { cb.undo = null; return false; } // un compagnon accouru a pris la case : on ne revient pas dessus
  setNpc(s, u.idx, { gridX: u.x, gridY: u.y }); if (u.m >= 0) setNpc(s, u.m, { gridX: u.mx, gridY: u.my }); if (slot >= 0) cb.ap[slot] += u.ap;
  cb.undo = null; return true;
}

const sideAlive = (s, cb) => stillFighting(s, cb, cells(C.BUBBLE_OUT_M)); // un vivant de chaque bord dans la bulle (relations.js)

export function endTurn(s) {
  const cb = s.combat; if (!cb) return null;
  const sl = cb.turn, bank = getMasteryModifiers(s, cb.slots[sl], 'fists').bank;
  cb.bank[sl] = Math.min(bank, cb.ap[sl]); cb.undo = null;
  if (!sideAlive(s, cb) || cb.round > 200) {
    for (let i = 0; i < cb.n; i++) { const idx = cb.slots[i]; setNpc(s, idx, { bitFlags: flags(s, idx) & ~FL.COMBAT }); }
    cb.over = true; s.combat = null; s.events.push({ t: 'combat_end', rounds: cb.round, tick: s.tick }); if (endTurn.fate) endTurn.fate(s, cb); bodyTurn(s, cb, true); afterFight(s, cb); // les tombés du camp vainqueur se relèvent ; qui n'épargne pas se lance à la poursuite
    return cb;
  }
  let guard = 0;
  do { cb.turn = (cb.turn + 1) % cb.n; if (cb.turn === 0) cb.round++; } while ((!(flags(s, cb.slots[cb.turn]) & FL.ALIVE) || koSkip(s, cb, cb.slots[cb.turn])) && ++guard < 32); // assommé, endormi : son tour passe (afflict.js)
  cb.ap[cb.turn] = Math.min(C.AP_TURN + C.AP_BANK_PERK, C.AP_TURN + cb.bank[cb.turn]); cb.bank[cb.turn] = 0; turnEnv(s, cb); turnStart(s, cb); turnSurprise(s, cb); // réaction rendue, hémorragie, sol en feu, surpris à demi-PA
  return cb;
}

export function runAiTurn(s, idx) {
  const cb = s.combat;
  if (!cb || !(flags(s, idx) & FL.ALIVE)) return endTurn(s);
  const me = getNpc(s, idx, {}); let best = -1, bd = 1e9;
  for (let i = 0; i < cb.n; i++) {
    const o = cb.slots[i];
    if (o === idx || !(flags(s, o) & FL.ALIVE)) continue;
    const n = getNpc(s, o, B);
    if (!foes(s, idx, o) || stillFighting.spared(cb, idx, o)) continue;
    const d = Math.max(Math.abs(n.gridX - me.gridX), Math.abs(n.gridY - me.gridY)) - (s.memory.get(o) > s.tick ? 2 : 0);
    if (d < bd) { bd = d; best = o; }
  }
  for (let guard = 0; best >= 0 && guard < 12 && flags(s, idx) & FL.ALIVE; guard++) {
    const part = me.level > 8 && s.rng() < 0.3 ? 2 + ((s.rng() * 4) | 0) : 0, r = execAction(s, idx, { kind: 'attack', targetIdx: best, part });
    if (r.ok) { if (!(flags(s, best) & FL.ALIVE)) break; continue; }
    if (r.reason !== 'range' && r.reason !== 'sight') break;
    const t = getNpc(s, best, B), a = getNpc(s, idx, A), nx = a.gridX + Math.sign(t.gridX - a.gridX), ny = a.gridY + Math.sign(t.gridY - a.gridY);
    if (((getCell(s.grid, nx, ny) >> 20) & 1) && resolveDoorAction(s, idx, nx, ny, 'bash').ok) continue; // IA sapeur
    if (!execAction(s, idx, { kind: 'move', x: nx, y: ny }).ok) break;
  }
  return endTurn(s);
}
