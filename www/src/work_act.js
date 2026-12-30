// www/src/work_act.js — L'ouvrage coup par coup, borné à son objet (CORE pur, 0 Three/DOM/aléa) : couper un arbre (entailler, abattre,
// débiter), ouvrir un filon ou une roche (entamer, extraire). C'est le travail du héros (work_hero.js) : chaque coup compte, l'entaille
// reste pour qui reprendra, le dernier coup donne la récolte (rec.fin). Les habitants, eux, travaillent à la minute (job_world.js) ; les
// uns et les autres rangent leur ouvrage au même endroit, s.wt.workAct (idx -> rec, transitoire), que lisent les gestes, l'image et le son.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { transientOf } from './climate.js';
import { emitSound } from './npc_sense.js';

// stages : suite des étapes ; time : secondes d'une étape ; sound : portée du bruit (cases) ; hp : coups que tient l'objet
export const WORK_ACT = Object.freeze({ reach: 1.5, hp: { chop: 3, mine: 2 }, sound: { chop: 9, mine: 11 }, clip: { chop: 'chop', mine: 'mine' },
  stages: { chop: ['notch', 'fell', 'split'], mine: ['chip', 'extract'] }, time: { notch: 1.2, fell: 1.5, split: 1.1, chip: 1.3, extract: 1.6 } });
const FL = MATH_CAPS.FLAGS, N = {}, rk = (x, y) => x + ',' + y;
const worksOf = (s) => { const w = transientOf(s); return w.workAct || (w.workAct = new Map()); };
const hpMap = (s) => { const w = transientOf(s); return w.resHp || (w.resHp = new Map()); };

// L'ouvrage en cours de l'être idx (héros ou habitant), ou null.
export function activeWork(s, idx) { const W = s && s.wt && s.wt.workAct, r = W ? W.get(idx) : null; return r && r.active ? r : null; }

// L'objet (tx, ty) se prête-t-il à l'ouvrage kind, et idx peut-il s'y mettre ? { ok, stage } ou { ok: false, reason }.
export function canWorkTarget(s, idx, kind, tx, ty) {
  if (!s || idx < 0 || idx >= s.npcCount) return { ok: false, reason: 'actor' };
  const n = getNpc(s, idx, N), f = n.bitFlags; if (!(f & FL.ALIVE) || f & (FL.DEAD | FL.COMBAT)) return { ok: false, reason: 'state' };
  if (Math.hypot(tx - n.gridX, ty - n.gridY) > WORK_ACT.reach) return { ok: false, reason: 'range' };
  const v = getCell(s.grid, tx, ty), ok = kind === 'chop' ? ((v >> 10) & 3) === 2 || !!(canWorkTarget.log && canWorkTarget.log(s, tx, ty)) : kind === 'mine' && ((v & 15) === 6 || (v & 15) === 3);
  return ok ? { ok: true, stage: WORK_ACT.stages[kind][0] } : { ok: false, reason: 'target' };
}
export function startWork(s, idx, kind, tx, ty, opt = {}) {
  const c = canWorkTarget(s, idx, kind, tx, ty); if (!c.ok) return c;
  const rec = { idx, kind, x: tx, y: ty, stage: c.stage, prog: 0, dur: WORK_ACT.time[c.stage], active: true, clip: opt.clip || WORK_ACT.clip[kind], t0: s.tick | 0 };
  worksOf(s).set(idx, rec); s.events.push({ t: 'work_start', idx, kind, stage: rec.stage, x: tx, y: ty, clip: rec.clip, tick: s.tick });
  return { ok: true, work: rec };
}
export function stopWork(s, idx, reason = 'cancel') {
  const W = worksOf(s), r = W.get(idx); if (!r) return false;
  W.delete(idx); s.events.push({ t: 'work_stop', idx, kind: r.kind, stage: r.stage, x: r.x, y: r.y, reason, tick: s.tick });
  return true;
}

function blow(s, r) { // le coup porte : l'objet s'entame, il s'entend ; au dernier, la récolte
  const M = hpMap(s), k = rk(r.x, r.y), max = WORK_ACT.hp[r.kind], hp = Math.max(0, (M.has(k) ? M.get(k) : max) - 1);
  if (hp) M.set(k, hp); else M.delete(k);
  s.events.push({ t: 'res_hit', kind: r.kind === 'mine' ? 'rock' : 'tree', x: r.x, y: r.y, hp, maxHp: max, by: r.idx, tick: s.tick }); emitSound(s, r.x, r.y, WORK_ACT.sound[r.kind], 'work', r.idx);
  const S = WORK_ACT.stages[r.kind], nx = S[S.indexOf(r.stage) + 1];
  if (hp && nx) { r.stage = nx; r.prog = 0; r.dur = WORK_ACT.time[nx]; return { ok: true, nextStage: nx, hp }; }
  M.delete(k); return r.fin ? r.fin(s, r) : { ok: true };
}
// Un pas (dt secondes) de l'ouvrage du héros idx.
export function stepWork(s, idx, dt = 0.1) {
  const r = activeWork(s, idx); if (!r || !r.hero) return { ok: false, active: false, reason: 'idle' };
  const c = canWorkTarget(s, idx, r.kind, r.x, r.y); if (!c.ok) { stopWork(s, idx, c.reason); return { ok: false, active: false, reason: c.reason }; }
  r.prog += Math.max(0.01, dt) * (r.k || 1); if (r.prog < r.dur) return { ok: true, active: true, stage: r.stage, clip: r.clip };
  const g = blow(s, r);
  if (g && g.nextStage) { s.events.push({ t: 'work_stage', idx, kind: r.kind, stage: g.nextStage, x: r.x, y: r.y, tick: s.tick }); return { ok: true, active: true, stage: r.stage, clip: r.clip, advanced: true }; }
  stopWork(s, idx, g && g.ok ? 'done' : (g && g.reason) || 'stopped');
  return { ok: !!(g && g.ok), active: false, done: true, result: g };
}
stepWork.strike = (s, idx) => { const r = activeWork(s, idx); if (!r || !(r.prog >= r.dur * 0.25)) return false; r.prog = r.dur; return true; }; // l'outil frappe (instant du clip, hero_work_fx.js) : l'étape aboutit au prochain pas
