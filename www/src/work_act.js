// www/src/work_act.js — Contrôleur d'action de travail strictement borné à l'objet (CORE pur, 0 Three/DOM/aléa).
// Couvre : champ (labourer -> semer -> entretenir -> récolter), miner (entamer -> casser rocher/filon),
// couper un arbre (entailler -> abattre -> souche 3D), pêche, cueillette, et postes d'artisanat.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { farmAction, mineAction, fishAction } from './ecology.js';
import { transientOf } from './climate.js';
import { emitSound, setFacing } from './npc_sense.js';
import { recordWork } from './job_quota.js';
import { useEnv } from './interact_env.js';
import { townTake, townFor } from './economy.js';
export const WORK_ACT = Object.freeze({
  reach: 1.5,
  stages: {
    farm: ['till', 'sow', 'tend', 'harvest'],
    mine: ['chip', 'extract'],
    chop: ['notch', 'fell', 'split'],
    fish: ['cast'],
    forage: ['pick'],
    station: ['craft'],
  },
  stepTime: {
    till: 1.4, sow: 1.1, tend: 1.0, harvest: 1.2,
    chip: 1.3, extract: 1.6,
    notch: 1.2, fell: 1.5, split: 1.1,
    cast: 2.2, pick: 1.3, craft: 2.0,
  },
  soundPower: { farm: 4, mine: 11, chop: 9, fish: 3, forage: 3, station: 7 },
  clipOf: {
    till: 'hoe', sow: 'hoe', tend: 'hoe', harvest: 'harvest',
    chip: 'mine', extract: 'mine',
    notch: 'chop', fell: 'chop', split: 'chop',
    cast: 'loot_chest', pick: 'loot_chest', craft: 'forge_hammer',
  },
  hp: { tree: 3, rock: 2 },
});
const FL = MATH_CAPS.FLAGS, N = {}, KEYS = [];
const rk = (x, y) => x + ',' + y;
function worksOf(s) { const wt = transientOf(s); return wt.workAct || (wt.workAct = new Map()); }
function hpMap(s) { const wt = transientOf(s); return wt.resHp || (wt.resHp = new Map()); }
function creditTown(s, idx, good, amt) {
  const e = s.ext && s.ext[idx], tn = e ? townFor(s, e) : -1;
  if (tn >= 0 && amt > 0) townTake(s, tn, good, -amt);
}
export function activeWork(s, idx) { const W = s && s.wt && s.wt.workAct; return W ? W.get(idx) || null : null; }
export function targetStage(s, kind, tx, ty) {
  if (!s || !s.grid) return '';
  const v = getCell(s.grid, tx, ty), surf = v & 15, cov = (v >> 10) & 3;
  if (kind === 'farm') {
    const f = (s.fields || []).find((q) => q.x === tx && q.y === ty);
    if (!f) return (surf === 0 || surf === 1) ? 'till' : '';
    if (f.crop === null || f.crop === undefined) return 'sow';
    if (f.stage < 1) return 'tend';
    return 'harvest';
  }
  if (kind === 'mine') return (surf === 6 || surf === 3) ? 'chip' : '';
  if (kind === 'chop') return cov === 2 ? 'notch' : '';
  if (kind === 'fish') return surf === 4 ? 'cast' : '';
  if (kind === 'forage') return (cov === 1 && !(v & (1 << 20))) ? 'pick' : '';
  if (kind === 'station') return 'craft';
  return '';
}
export function canWorkTarget(s, idx, kind, tx, ty) {
  if (!s || idx < 0 || idx >= s.npcCount) return { ok: false, reason: 'actor' };
  const n = getNpc(s, idx, N);
  if (!(n.bitFlags & FL.ALIVE) || (n.bitFlags & FL.DEAD) || (n.bitFlags & FL.COMBAT)) return { ok: false, reason: 'state' };
  const dist = Math.hypot(tx - n.gridX, ty - n.gridY);
  if (dist > WORK_ACT.reach) return { ok: false, reason: 'range' };
  const stg = targetStage(s, kind, tx, ty);
  if (!stg) return { ok: false, reason: 'target' };
  return { ok: true, stage: stg, dist };
}
export function stopWork(s, idx, reason = 'cancel') {
  const W = worksOf(s), cur = W.get(idx);
  if (!cur) return false;
  W.delete(idx);
  s.events.push({ t: 'work_stop', idx, kind: cur.kind, x: cur.x, y: cur.y, reason, tick: s.tick });
  return true;
}
export function startWork(s, idx, kind, tx, ty, opt = {}) {
  const chk = canWorkTarget(s, idx, kind, tx, ty);
  if (!chk.ok) return { ok: false, reason: chk.reason };
  const n = getNpc(s, idx, N);
  setFacing(s, idx, tx - n.gridX, ty - n.gridY);
  const stg = opt.stage || chk.stage;
  const rec = {
    idx, kind, x: tx, y: ty, stage: stg,
    prog: 0, dur: WORK_ACT.stepTime[stg] || 1.2,
    cropIdx: opt.cropIdx | 0, good: opt.good || '',
    active: true, clip: opt.clip || WORK_ACT.clipOf[stg] || kind,
    t0: s.tick | 0,
  };
  worksOf(s).set(idx, rec);
  s.events.push({ t: 'work_start', idx, kind, stage: stg, x: tx, y: ty, clip: rec.clip, tick: s.tick });
  return { ok: true, work: rec };
}
export function releaseWork(s, idx) { return stopWork(s, idx, 'released'); }
function hitRes(s, kind, x, y, by) {
  const M = hpMap(s), k = rk(x, y), maxHp = WORK_ACT.hp[kind] || 2;
  const hp = Math.max(0, (M.has(k) ? M.get(k) : maxHp) - 1);
  if (hp > 0) M.set(k, hp); else M.delete(k);
  s.events.push({ t: 'res_hit', kind, x, y, hp, maxHp, by, tick: s.tick });
  return hp;
}
function finishStage(s, rec) {
  const { idx, kind, x, y, stage } = rec;
  const e = s.ext[idx] || (s.ext[idx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  if (kind === 'farm') {
    if (stage === 'till') { const r = farmAction(s, idx, x, y, 'till'); if (r.ok) recordWork(s, idx, 'farm', 0.5); return r; }
    if (stage === 'sow') { const r = farmAction(s, idx, x, y, 'sow', rec.cropIdx); if (r.ok) recordWork(s, idx, 'farm', 0.5); return r; }
    if (stage === 'tend') {
      const r = farmAction(s, idx, x, y, 'water');
      const f = (s.fields || []).find((q) => q.x === x && q.y === y);
      if (f && f.stage < 1) f.stage = Math.min(1, +(f.stage + 0.35).toFixed(4));
      if (r.ok) recordWork(s, idx, 'farm', 0.5);
      return r;
    }
    if (stage === 'harvest') {
      const r = farmAction(s, idx, x, y, 'harvest');
      if (r.ok) { const q = Math.max(1, r.kg || 1); recordWork(s, idx, 'farm', q); creditTown(s, idx, 'grain', q); }
      return r;
    }
  }
  if (kind === 'mine') {
    const v0 = getCell(s.grid, x, y), isOre = (v0 & 15) === 6;
    const rem = hitRes(s, 'rock', x, y, idx);
    if (stage === 'chip' && rem > 0) {
      rec.stage = 'extract'; rec.prog = 0; rec.dur = WORK_ACT.stepTime.extract;
      return { ok: true, nextStage: 'extract', hp: rem };
    }
    if (rec.fin) { hpMap(s).delete(rk(x, y)); return rec.fin(s, rec); } // le héros : son propre geste (useEnv) donne la récolte (work_hero.js)
    let r = mineAction(s, idx, x, y, true);
    if (!r.ok && idx !== s.playerIdx && (r.reason === 'firedamp' || r.reason === 'cave_in')) {
      const item = isOre ? 'ore_iron' : 'stone';
      e.inv[item] = (e.inv[item] | 0) + 2;
      setCell(s.grid, x, y, ((v0 & ~15 & ~(3 << 12)) | 1) >>> 0);
      r = { ok: true, item, amt: 2 };
    }
    if (r.ok) {
      hpMap(s).delete(rk(x, y));
      useEnv.fell(s, x, y, 'rubble', isOre ? 1 : 0, idx);
      const q = Math.max(1, r.amt || 1);
      recordWork(s, idx, r.item || 'mine', q);
      creditTown(s, idx, isOre ? 'ore' : 'plank', q * 0.5);
    }
    return r;
  }
  if (kind === 'chop') {
    const rem = hitRes(s, 'tree', x, y, idx);
    if (stage === 'notch' && rem > 0) { rec.stage = 'fell'; rec.prog = 0; rec.dur = WORK_ACT.stepTime.fell; return { ok: true, nextStage: 'fell', hp: rem }; }
    if (stage === 'fell' && rem > 0) { rec.stage = 'split'; rec.prog = 0; rec.dur = WORK_ACT.stepTime.split; return { ok: true, nextStage: 'split', hp: rem }; }
    hpMap(s).delete(rk(x, y)); if (rec.fin) return rec.fin(s, rec);
    useEnv.fell(s, x, y, 'tree', 0, idx);
    e.inv.wood = (e.inv.wood | 0) + 2;
    const n = getNpc(s, idx, N);
    setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 5) });
    recordWork(s, idx, 'wood', 2);
    creditTown(s, idx, 'wood', 2);
    return { ok: true, item: 'wood', amt: 2 };
  }
  if (kind === 'fish') {
    const r = fishAction(s, idx, x, y, 'line');
    if (r.ok && r.fish) { recordWork(s, idx, 'fish', r.fish); creditTown(s, idx, 'fish', r.fish); }
    return r;
  }
  if (kind === 'forage') {
    useEnv.fell(s, x, y, 'bush', 0, idx);
    e.inv.herb = (e.inv.herb | 0) + 2;
    recordWork(s, idx, 'herb', 2);
    creditTown(s, idx, 'herb', 1);
    return { ok: true, item: 'herb', amt: 2 };
  }
  if (kind === 'station') {
    const g = rec.good || 'tool';
    recordWork(s, idx, g, 1);
    creditTown(s, idx, g, 0.5);
    s.events.push({ t: 'work_station', idx, good: g, x, y, tick: s.tick });
    return { ok: true, item: g, amt: 1 };
  }
  return { ok: false, reason: 'unknown' };
}
export function stepWork(s, idx, dt = 0.1) {
  const W = s && s.wt && s.wt.workAct, rec = W ? W.get(idx) : null;
  if (!rec) return { ok: false, active: false, reason: 'idle' };
  if (!rec.active) { stopWork(s, idx, 'inactive'); return { ok: false, active: false, reason: 'inactive' }; }
  const chk = canWorkTarget(s, idx, rec.kind, rec.x, rec.y);
  if (!chk.ok) { stopWork(s, idx, chk.reason); return { ok: false, active: false, reason: chk.reason }; }
  rec.prog += Math.max(0.01, dt) * (rec.k || 1);
  if (((s.tick | 0) % 5) === 0) emitSound(s, rec.x, rec.y, WORK_ACT.soundPower[rec.kind] || 6, 'work', idx);
  if (rec.prog < rec.dur) return { ok: true, active: true, stage: rec.stage, ratio: +(rec.prog / rec.dur).toFixed(3), clip: rec.clip };
  const res = finishStage(s, rec);
  if (res && res.nextStage) {
    s.events.push({ t: 'work_stage', idx, kind: rec.kind, stage: res.nextStage, x: rec.x, y: rec.y, tick: s.tick });
    return { ok: true, active: true, stage: rec.stage, ratio: 0, clip: rec.clip, advanced: true };
  }
  stopWork(s, idx, res && res.ok ? 'done' : (res && res.reason) || 'stopped');
  return { ok: !!(res && res.ok), active: false, done: true, result: res };
}
stepWork.strike = (s, idx) => { const r = activeWork(s, idx); if (!r || r.prog < r.dur * 0.25) return false; r.prog = r.dur; return true; }; // l'outil frappe (instant du clip, hero_work_fx.js) : l'étape aboutit au prochain pas
stepWork.all = function stepAllWorks(s, dt = 0.1) {
  const W = s && s.wt && s.wt.workAct;
  if (!W || !W.size) return 0;
  KEYS.length = 0;
  for (const idx of W.keys()) KEYS.push(idx);
  let n = 0;
  for (let i = 0; i < KEYS.length; i++) { if (stepWork(s, KEYS[i], dt).ok) n++; }
  return n;
};
