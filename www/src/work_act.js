// www/src/work_act.js — Contrôleur d'action de travail strictement borné à l'objet (CORE pur, 0 Three/DOM/aléa).
// Couvre : faire un champ (labourer -> semer -> entretenir -> récolter), miner (entamer -> extraire),
// couper du bois (entailler -> abattre -> débiter). À chaque pas, vérifie portée, orientation face à l'objet,
// validité de la cible et maintien de l'action active : dès qu'on s'éloigne, lâche ou termine, arrêt net sans action fantôme.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { farmAction, mineAction } from './ecology.js';
import { transientOf } from './climate.js';
import { emitSound, setFacing } from './npc_sense.js';
import { recordWork } from './job_quota.js';

export const WORK_ACT = Object.freeze({
  reach: 1.5,
  stages: {
    farm: ['till', 'sow', 'tend', 'harvest'],
    mine: ['chip', 'extract'],
    chop: ['notch', 'fell', 'split'],
  },
  stepTime: {
    till: 1.4, sow: 1.1, tend: 1.0, harvest: 1.2,
    chip: 1.3, extract: 1.6,
    notch: 1.2, fell: 1.5, split: 1.1,
  },
  soundPower: { farm: 4, mine: 11, chop: 9 },
  clipOf: {
    till: 'hoe', sow: 'hoe', tend: 'hoe', harvest: 'harvest',
    chip: 'mine', extract: 'mine',
    notch: 'chop', fell: 'chop', split: 'chop',
  },
});

const FL = MATH_CAPS.FLAGS, N = {}, KEYS = [];

function worksOf(s) {
  const wt = transientOf(s);
  return wt.workAct || (wt.workAct = new Map());
}

export function activeWork(s, idx) {
  const W = s && s.wt && s.wt.workAct;
  return W ? W.get(idx) || null : null;
}

// Détermine l'étape réalisable sur l'objet (tx, ty) pour un type donné ('farm' | 'mine' | 'chop'), ou '' si non travaillable.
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
  if (kind === 'mine') return surf === 6 ? 'chip' : '';
  if (kind === 'chop') return cov === 2 ? 'notch' : '';
  return '';
}

// Vérifie strictement : acteur vivant, à portée de (tx, ty), et cible toujours travaillable.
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

// Arrêt net et propre : efface l'état de travail, l'animation et le son.
export function stopWork(s, idx, reason = 'cancel') {
  const W = worksOf(s), cur = W.get(idx);
  if (!cur) return false;
  W.delete(idx);
  s.events.push({ t: 'work_stop', idx, kind: cur.kind, x: cur.x, y: cur.y, reason, tick: s.tick });
  return true;
}

// Démarre une action de travail active sur l'objet (tx, ty).
export function startWork(s, idx, kind, tx, ty, opt = {}) {
  const chk = canWorkTarget(s, idx, kind, tx, ty);
  if (!chk.ok) return { ok: false, reason: chk.reason };
  const n = getNpc(s, idx, N);
  setFacing(s, idx, tx - n.gridX, ty - n.gridY);
  const stg = opt.stage || chk.stage;
  const rec = {
    idx, kind, x: tx, y: ty, stage: stg,
    prog: 0, dur: WORK_ACT.stepTime[stg] || 1.2,
    cropIdx: opt.cropIdx | 0, active: true,
    clip: WORK_ACT.clipOf[stg] || kind,
    t0: s.tick | 0,
  };
  worksOf(s).set(idx, rec);
  s.events.push({ t: 'work_start', idx, kind, stage: stg, x: tx, y: ty, clip: rec.clip, tick: s.tick });
  return { ok: true, work: rec };
}

export function releaseWork(s, idx) {
  return stopWork(s, idx, 'released');
}

function finishStage(s, rec) {
  const { idx, kind, x, y, stage } = rec;
  const e = s.ext[idx] || (s.ext[idx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  if (kind === 'farm') {
    if (stage === 'till') {
      const r = farmAction(s, idx, x, y, 'till');
      if (r.ok) recordWork(s, idx, 'farm', 0.5);
      return r;
    }
    if (stage === 'sow') {
      const r = farmAction(s, idx, x, y, 'sow', rec.cropIdx);
      if (r.ok) recordWork(s, idx, 'farm', 0.5);
      return r;
    }
    if (stage === 'tend') {
      const r = farmAction(s, idx, x, y, 'water');
      const f = (s.fields || []).find((q) => q.x === x && q.y === y);
      if (f && f.stage < 1) f.stage = Math.min(1, f.stage + 0.35);
      if (r.ok) recordWork(s, idx, 'farm', 0.5);
      return r;
    }
    if (stage === 'harvest') {
      const r = farmAction(s, idx, x, y, 'harvest');
      if (r.ok) recordWork(s, idx, 'farm', Math.max(1, r.kg || 1));
      return r;
    }
  }
  if (kind === 'mine') {
    if (stage === 'chip') {
      rec.stage = 'extract'; rec.prog = 0; rec.dur = WORK_ACT.stepTime.extract;
      return { ok: true, nextStage: 'extract' };
    }
    const r = mineAction(s, idx, x, y, false);
    if (r.ok) recordWork(s, idx, r.item || 'mine', Math.max(1, r.amt || 1));
    return r;
  }
  if (kind === 'chop') {
    if (stage === 'notch') {
      rec.stage = 'fell'; rec.prog = 0; rec.dur = WORK_ACT.stepTime.fell;
      return { ok: true, nextStage: 'fell' };
    }
    if (stage === 'fell') {
      rec.stage = 'split'; rec.prog = 0; rec.dur = WORK_ACT.stepTime.split;
      return { ok: true, nextStage: 'split' };
    }
    const v = getCell(s.grid, x, y);
    setCell(s.grid, x, y, (v & ~((3 << 10) | (1 << 20))) >>> 0);
    e.inv.wood = (e.inv.wood | 0) + 2;
    const n = getNpc(s, idx, N);
    setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 5) });
    recordWork(s, idx, 'wood', 2);
    return { ok: true, item: 'wood', amt: 2 };
  }
  return { ok: false, reason: 'unknown' };
}

// Avance l'action de travail active d'un acteur pour dt secondes. Revalide portée & cible à chaque tick.
export function stepWork(s, idx, dt = 0.1) {
  const W = s && s.wt && s.wt.workAct;
  const rec = W ? W.get(idx) : null;
  if (!rec) return { ok: false, active: false, reason: 'idle' };
  if (!rec.active) { stopWork(s, idx, 'inactive'); return { ok: false, active: false, reason: 'inactive' }; }
  const chk = canWorkTarget(s, idx, rec.kind, rec.x, rec.y);
  if (!chk.ok) {
    stopWork(s, idx, chk.reason);
    return { ok: false, active: false, reason: chk.reason };
  }
  rec.prog += Math.max(0.01, dt);
  if (((s.tick | 0) % 5) === 0) {
    emitSound(s, rec.x, rec.y, WORK_ACT.soundPower[rec.kind] || 6, 'work', idx);
  }
  if (rec.prog < rec.dur) {
    return { ok: true, active: true, stage: rec.stage, ratio: +(rec.prog / rec.dur).toFixed(3), clip: rec.clip };
  }
  const res = finishStage(s, rec);
  if (res && res.nextStage) {
    s.events.push({ t: 'work_stage', idx, kind: rec.kind, stage: res.nextStage, x: rec.x, y: rec.y, tick: s.tick });
    return { ok: true, active: true, stage: rec.stage, ratio: 0, clip: rec.clip, advanced: true };
  }
  stopWork(s, idx, res && res.ok ? 'done' : (res && res.reason) || 'stopped');
  return { ok: !!(res && res.ok), active: false, done: true, result: res };
}

// Fait avancer toutes les actions de travail actives (appelé depuis sim_core.js, zéro allocation).
stepWork.all = function stepAllWorks(s, dt = 0.1) {
  const W = s && s.wt && s.wt.workAct;
  if (!W || !W.size) return 0;
  KEYS.length = 0;
  for (const idx of W.keys()) KEYS.push(idx);
  for (let i = 0; i < KEYS.length; i++) stepWork(s, KEYS[i], dt);
  return KEYS.length;
};
