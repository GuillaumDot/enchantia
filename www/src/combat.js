// www/src/combat.js — Combat tactique headless : bulle 15/22 m, 10 PA + banking, MATH_CAPS, gore borné.
import { MATH_CAPS, CLASSES } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX, PERKS, SYNERGIES, BEAST_TRAITS } from './data_gear.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell, isFlanking } from './grid.js'; import { guardHit } from './combat_guard.js'; import { isEnvAct, envPreview, envExec, envMods, reach, moveCost, turnEnv } from './combat_env.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {};
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const isChild = (s, i) => (s.dv.getUint8(i * 64 + 63) & 7) < 2; // Protection Absolue O(1)
const flags = (s, i) => s.dv.getUint32(i * 64 + 32, true);
const cells = (m) => m / C.CELL_M;
const hostile = (a, b) => a.faction !== b.faction && (a.faction >= 2 || b.faction >= 2) && a.faction !== 1 && b.faction !== 1;

export function getMasteryModifiers(s, idx, weaponKey) {
  const n = getNpc(s, idx, A), e = ext(s, idx), w = WEAPON_MATRIX[weaponKey] || WEAPON_MATRIX.fists;
  const r = { acc: 0, dmg: 0, pen: w.pen, crit: 0, apRed: 0, fatigueRed: 0, dr: 0, bank: C.AP_BANK };
  const add = (p) => { r.acc += p.acc || 0; r.crit += p.crit || 0; r.pen += p.pen || 0; r.apRed += p.apRed || 0; r.fatigueRed += p.fatigueRed || 0; r.dr += p.dr || 0; if (p.bank) r.bank = C.AP_BANK_PERK; };
  for (const k of e.perks) if (PERKS[k]) add(PERKS[k]);
  for (const syn of SYNERGIES) if (syn.need.every((k) => e.perks.includes(k))) add(syn);
  r.acc += Math.min(20, n.level >> 2); r.dmg = Math.floor(n.level / 5) + (n.bodyFitness > 150 ? 2 : 0);
  r.pen = clamp(0, C.ARMOR_PEN_MAX, r.pen); r.crit = clamp(0, C.CRIT_MAX, r.crit);
  r.apRed = clamp(0, C.AP_RED_MAX, r.apRed); r.fatigueRed = clamp(0, C.FATIGUE_RED_MAX, r.fatigueRed);
  return r;
}

export function enterCombat(s, centerIdx) {
  const c = getNpc(s, centerIdx, A), R = cells(C.BUBBLE_IN_M);
  const cb = { slots: new Int32Array(C.BUBBLE_SLOTS).fill(-1), ap: new Uint8Array(C.BUBBLE_SLOTS), bank: new Uint8Array(C.BUBBLE_SLOTS),
    n: 0, turn: 0, round: 1, cx: c.gridX, cy: c.gridY, undo: null, log: [], over: false };
  s.uses.clear();
  for (let i = 0; i < s.npcCount && cb.n < C.BUBBLE_SLOTS; i++) {
    const f = flags(s, i); if (!(f & FL.ALIVE) || isChild(s, i)) continue;
    const n = getNpc(s, i, B);
    if (Math.abs(n.gridX - c.gridX) > R || Math.abs(n.gridY - c.gridY) > R) continue;
    if (n.faction === 1 || f & FL.CIVIL) { setNpc(s, i, { bitFlags: f | FL.FLEE }); continue; }
    cb.slots[cb.n] = i; cb.ap[cb.n] = C.AP_TURN; cb.n++; setNpc(s, i, { bitFlags: f | FL.COMBAT });
  }
  s.combat = cb; s.events.push({ t: 'combat_start', n: cb.n, tick: s.tick });
  return cb;
}

function slotOf(cb, idx) { for (let i = 0; i < cb.n; i++) if (cb.slots[i] === idx) return i; return -1; }

export function previewAction(s, actorIdx, act) {
  const cb = s.combat, a = getNpc(s, actorIdx, A), e = ext(s, actorIdx), slot = cb ? slotOf(cb, actorIdx) : -1;
  const res = { ok: false, hit: 0, min: 0, max: 0, ap: 0, reason: '', notes: [] }; if (isEnvAct(act)) return envPreview(s, actorIdx, act, slot < 0 ? 99 : cb.ap[slot], res); // pousser, parade, pierre
  if (act.kind === 'move' || act.kind === 'tourniquet' || act.kind === 'heal') {
    res.ap = act.kind === 'move' ? moveCost(s, a.gridX, a.gridY, act.x ?? a.gridX, act.y ?? a.gridY) : C.AP_FLOOR_ACTION; res.ok = slot < 0 || cb.ap[slot] >= res.ap; return res;
  }
  const t = act.targetIdx;
  if (t == null || t < 0 || t >= s.npcCount || isChild(s, t)) { res.reason = isChild(s, t | 0) ? 'protected' : 'target'; return res; }
  const d = getNpc(s, t, B), wk = e.gear.weapon, w = WEAPON_MATRIX[wk] || WEAPON_MATRIX.fists, m = getMasteryModifiers(s, actorIdx, wk);
  const why = reach(s, a, d, w); // corps à corps : cases voisines seulement ; tir : portée + ligne de vue
  if (why) { res.reason = why; return res; }
  const de = ext(s, t), ar = ARMOR_MATRIX[de.gear.armor] || { dt: 0, dr: 0 };
  const beast = flags(s, t) & FL.BEAST ? Object.values(BEAST_TRAITS)[d.beastVar % 5] : null;
  const dt = ar.dt + (beast ? beast.dt[Math.min(2, d.stage)] : 0);
  const cls = CLASSES[a.primaryDisc % CLASSES.length];
  const cover = envMods(s, actorIdx, a, t, d, w, res); // couvert, arbres, nuit, garde, tireur gêné
  const ha = (getCell(s.grid, a.gridX, a.gridY) >> 12) & 3, hd = (getCell(s.grid, d.gridX, d.gridY) >> 12) & 3;
  const pen = (a.fatigue > 160 ? 10 : a.fatigue > 100 ? 5 : 0) + (a.intox >> 4), part = act.part | 0;
  res.hit = clamp(C.ACC_MIN, C.ACC_MAX, Math.round(cls.acc + a.level * C.DISC_ACC + w.acc + m.acc - cover
    + (isFlanking(a.gridX, a.gridY, d.gridX, d.gridY, d.posture & 7) ? C.FLANK : 0) + (ha > hd ? C.HEIGHT : 0) - C.ANATOMY[part] - pen));
  const effDT = Math.max(0, dt * (1 - clamp(0, C.ARMOR_PEN_MAX, m.pen)));
  const dr = clamp(0, C.DR_MAX, ar.dr), raw = w.dmg + m.dmg;
  res.min = Math.max(1, Math.floor((raw * 0.8 - effDT) * (1 - dr)));
  res.max = Math.max(1, Math.floor((raw * 1.2 - effDT) * (1 - dr)));
  res.ap = Math.max(C.AP_FLOOR_ACTION, w.ap - m.apRed);
  res.ok = slot < 0 || cb.ap[slot] >= res.ap; if (!res.ok) res.reason = 'ap';
  return res;
}

function juice(s, crit) {
  s.events.push({ t: 'hitstop', ms: C.HITSTOP_MS, tick: s.tick }, { t: 'haptic', style: crit ? 'heavy' : 'light', tick: s.tick });
  if (s.settings.shake) s.events.push({ t: 'shake', k: crit ? 0.4 : 0.2, tick: s.tick });
}

export function execAction(s, actorIdx, act) {
  const cb = s.combat, slot = cb ? slotOf(cb, actorIdx) : -1, pv = previewAction(s, actorIdx, act);
  if (!pv.ok) return { ok: false, reason: pv.reason || 'ap' };
  if (slot >= 0) cb.ap[slot] -= pv.ap; if (isEnvAct(act)) return envExec(s, cb, slot, actorIdx, act, pv);
  if (act.kind === 'move') {
    const a = getNpc(s, actorIdx, A);
    if (cb) cb.undo = { idx: actorIdx, x: a.gridX, y: a.gridY, ap: pv.ap };
    if (s.blocked && s.blocked(act.x, act.y, actorIdx)) { if (slot >= 0) cb.ap[slot] += pv.ap; return { ok: false, reason: 'blocked' }; }
    setNpc(s, actorIdx, { gridX: act.x, gridY: act.y, actionAnim: 1 });
    return { ok: true, kind: 'move' };
  }
  if (cb) cb.undo = null;
  if (act.kind === 'tourniquet') return applyTourniquet(s, actorIdx, act.targetIdx ?? actorIdx);
  if (act.kind === 'heal') { // Prêtre-Guérisseur : fournitures + PA, portée 1 case, zéro soin magique
    const t = getNpc(s, act.targetIdx, B), a = getNpc(s, actorIdx, A), e = ext(s, actorIdx);
    if (Math.max(Math.abs(t.gridX - a.gridX), Math.abs(t.gridY - a.gridY)) > 1 || (e.inv.bandage | 0) < 1) { if (slot >= 0) cb.ap[slot] += pv.ap; return { ok: false, reason: 'supplies_or_range' }; }
    e.inv.bandage--; setNpc(s, act.targetIdx, { hp: Math.min(t.maxHp, t.hp + 12), injuryFlags: t.injuryFlags & ~32 }); return { ok: true, kind: 'heal' };
  }
  const t = act.targetIdx, hit = s.rng() * 100 < pv.hit;
  setNpc(s, actorIdx, { actionAnim: 2, targetId: t + 1 }); if (cb) s.memory.set(t, s.tick + C.COMBAT_MEMORY_S);
  if (!hit) { s.events.push({ t: 'miss', a: actorIdx, d: t, tick: s.tick }); return { ok: true, hit: false }; }
  const m = getMasteryModifiers(s, actorIdx, ext(s, actorIdx).gear.weapon), crit = s.rng() < 0.05 + m.crit;
  const dmg = guardHit(s, actorIdx, t, Math.max(1, Math.floor((pv.min + s.rng() * (pv.max - pv.min + 1)) * (crit ? 1.5 : 1))), act.part | 0, crit); // bouclier / casque
  const d = getNpc(s, t, B), hp = Math.max(0, d.hp - dmg);
  setNpc(s, t, { hp, actionAnim: 3 }); juice(s, crit);
  s.events.push({ t: 'hit', a: actorIdx, d: t, dmg, crit, part: act.part | 0, tick: s.tick });
  const lethal = hp === 0;
  if (act.part >= 1) resolveDismemberment(s, t, act.part | 0, dmg, lethal); if (lethal) kill(s, t);
  return { ok: true, hit: true, dmg, crit, lethal };
}

function kill(s, t) {
  const f = flags(s, t); setNpc(s, t, { bitFlags: (f & ~(FL.ALIVE | FL.COMBAT)) | FL.DEAD | (f & FL.BEAST ? FL.CARCASS : 0), actionAnim: 4, stateTimer: 0 });
  const n = getNpc(s, t, B), v = getCell(s.grid, n.gridX, n.gridY);
  if (s.settings.gore) setCell(s.grid, n.gridX, n.gridY, ((v & ~0xff000070) | (5 << 4) | (8 << 24)) >>> 0);
  s.events.push({ t: 'death', idx: t, tick: s.tick });
}

export function resolveDismemberment(s, targetIdx, part, dmg, lethal) {
  const d = getNpc(s, targetIdx, B);
  if (isChild(s, targetIdx) || !s.settings.gore) return 0;
  if (part === 1) { if (lethal && dmg >= 30) { setNpc(s, targetIdx, { injuryFlags: d.injuryFlags | 16 }); return 16; } return 0; }
  const limb = part - 2, bit = 1 << limb;
  if (limb < 0 || limb > 3 || d.injuryFlags & bit || dmg < d.maxHp * 0.22) return 0;
  const armsLost = (d.injuryFlags & 1) + ((d.injuryFlags >> 1) & 1);
  if (!lethal && limb < 2 && armsLost >= 1) return 0; // SurvivableMutilationCap
  setNpc(s, targetIdx, { injuryFlags: d.injuryFlags | bit | 32 });
  s.events.push({ t: 'sever', idx: targetIdx, limb, tick: s.tick });
  return bit;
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
  const bt = Object.values(BEAST_TRAITS)[d.beastVar % 5], e = ext(s, actorIdx), bonus = e.perks.includes('butcher') ? 1.25 : 1;
  const out = {}; for (const k of bt.loot) { const n = Math.max(1, Math.floor((1 + d.stage) * bonus)); out[k] = n; e.inv[k] = (e.inv[k] | 0) + n; }
  setNpc(s, carcassIdx, { bitFlags: f & ~FL.CARCASS });
  return { ok: true, loot: out };
}

export function resolveDoorAction(s, actorIdx, x, y, mode = 'open') {
  const v = getCell(s.grid, x, y), sidx = v >>> 24, st = s.structures[sidx - 1];
  if (!st || st.kind !== 'door_wood') return { ok: false, reason: 'no_door' };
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
  const u = cb.undo, slot = slotOf(cb, u.idx);
  setNpc(s, u.idx, { gridX: u.x, gridY: u.y }); if (slot >= 0) cb.ap[slot] += u.ap;
  cb.undo = null; return true;
}

function sideAlive(s, cb) {
  let p = 0, h = 0; const out = cells(C.BUBBLE_OUT_M);
  for (let i = 0; i < cb.n; i++) {
    const idx = cb.slots[i], f = flags(s, idx);
    if (!(f & FL.ALIVE) || f & FL.FLEE) continue; // un fuyard ne compte plus
    const n = getNpc(s, idx, B);
    if (Math.abs(n.gridX - cb.cx) > out || Math.abs(n.gridY - cb.cy) > out) continue;
    if (n.faction >= 2) h++; else p++;
  }
  return p > 0 && h > 0;
}

export function endTurn(s) {
  const cb = s.combat; if (!cb) return null;
  const sl = cb.turn, bank = getMasteryModifiers(s, cb.slots[sl], 'fists').bank;
  cb.bank[sl] = Math.min(bank, cb.ap[sl]); cb.undo = null;
  if (!sideAlive(s, cb) || cb.round > 200) {
    for (let i = 0; i < cb.n; i++) { const idx = cb.slots[i]; setNpc(s, idx, { bitFlags: flags(s, idx) & ~FL.COMBAT }); }
    cb.over = true; s.combat = null; s.events.push({ t: 'combat_end', rounds: cb.round, tick: s.tick });
    return cb;
  }
  let guard = 0;
  do { cb.turn = (cb.turn + 1) % cb.n; if (cb.turn === 0) cb.round++; } while (!(flags(s, cb.slots[cb.turn]) & FL.ALIVE) && ++guard < 32);
  cb.ap[cb.turn] = Math.min(C.AP_TURN + C.AP_BANK_PERK, C.AP_TURN + cb.bank[cb.turn]); cb.bank[cb.turn] = 0; turnEnv(s, cb);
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
    if (!hostile(me, n)) continue;
    const d = Math.max(Math.abs(n.gridX - me.gridX), Math.abs(n.gridY - me.gridY)) - (s.memory.get(o) > s.tick ? 2 : 0);
    if (d < bd) { bd = d; best = o; }
  }
  for (let guard = 0; best >= 0 && guard < 12; guard++) {
    const part = me.level > 8 && s.rng() < 0.3 ? 2 + ((s.rng() * 4) | 0) : 0, r = execAction(s, idx, { kind: 'attack', targetIdx: best, part });
    if (r.ok) { if (!(flags(s, best) & FL.ALIVE)) break; continue; }
    if (r.reason !== 'range' && r.reason !== 'sight') break;
    const t = getNpc(s, best, B), a = getNpc(s, idx, A), nx = a.gridX + Math.sign(t.gridX - a.gridX), ny = a.gridY + Math.sign(t.gridY - a.gridY);
    if (((getCell(s.grid, nx, ny) >> 20) & 1) && resolveDoorAction(s, idx, nx, ny, 'bash').ok) continue; // IA sapeur
    if (!execAction(s, idx, { kind: 'move', x: nx, y: ny }).ok) break;
  }
  return endTurn(s);
}
