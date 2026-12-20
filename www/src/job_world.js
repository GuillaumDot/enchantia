// www/src/job_world.js — Métiers réels dans le monde : parcelles Minecraft, ciblage arbres/rochers/champs/postes (CORE pur, 0 Three/DOM/aléa).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf, transientOf } from './climate.js';
import { moistureAt } from './elem_water.js';
import { tradeOf } from './livelihood.js';
import { MJ } from './mine_jobs.js';
import { activeWork, startWork, WORK_ACT } from './work_act.js';
import { recordWork } from './job_quota.js';

export const JOB_WORLD = Object.freeze({
  plotCols: 3, plotRows: 3, searchR: 12, nearNpcR: 26,
  growPerMin: 0.0014, rainMult: 1.75, moistMult: 0.9, waterMult: 1.35,
  stepEvery: 20, growStep: 15, scanCool: 60,
});

const FL = MATH_CAPS.FLAGS, OCC = 1 << 20, N = {}, P = {};
const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const STATION = Object.freeze({
  smith: ['tool', 'forge_hammer'], miller: ['bread', 'work_homemaker'], baker: ['bread', 'work_homemaker'],
  mason: ['plank', 'forge_hammer'], carpenter: ['plank', 'chop'], hunter: ['meat', 'crouch'],
  merchant: ['cloth', 'talk'], innkeeper: ['ale', 'talk'], groom: ['herb', 'work_homemaker'],
  priest: ['herb', 'talk'], mage: ['herb', 'talk'], mayor: ['cloth', 'talk'],
});

// 4 stades discrets façon Minecraft : 0 terre labourée nue, 1 pousses vertes, 2 blé en croissance, 3 blé mûr doré.
export function fieldStage4(f) {
  if (!f || f.crop === null || f.crop === undefined) return 0;
  if (f.stage < 0.34) return 1;
  if (f.stage < 1) return 2;
  return 3;
}

function soilKind(s, x, y) { return (hash2D(x, y, (s.seed | 0) ^ 0x5011) >>> 0) % 3; }

// Initialise les grilles rectangulaires de carrés de terre labourée autour des fermes du monde (idempotent).
export function initTownFields(s) {
  if (!s || !s.grid) return 0;
  const W = worldOf(s);
  if (W.jwInit) return 0;
  W.jwInit = 1;
  if (!s.fields) s.fields = [];
  const have = new Set(s.fields.map((f) => f.x + ',' + f.y));
  const cols = JOB_WORLD.plotCols, rows = JOB_WORLD.plotRows;
  let added = 0;
  for (const T of SETTLEMENTS) {
    for (const fm of T.farms || []) {
      const cx = Math.round(fm.x), cy = Math.round(fm.y);
      const x0 = cx - (cols >> 1), y0 = cy - (rows >> 1);
      for (let ry = 0; ry < rows; ry++) {
        for (let rx = 0; rx < cols; rx++) {
          const x = x0 + rx, y = y0 + ry, k = x + ',' + y;
          if (have.has(k)) continue;
          const v = getCell(s.grid, x, y), surf = v & 15;
          if ((v >>> 24) || (v & OCC) || surf === 3 || surf === 4 || surf === 6) continue;
          setCell(s.grid, x, y, ((v & ~15) | 5) >>> 0);
          const h = hash2D(x, y, (s.seed | 0) ^ 0xfa12) >>> 0;
          const st4 = h & 3;
          const crop = st4 === 0 ? null : 0;
          const stage = st4 === 0 ? 0 : st4 === 1 ? 0.14 : st4 === 2 ? 0.62 : 1;
          s.fields.push({ x, y, soil: soilKind(s, x, y), crop, stage, water: st4 > 0 ? 1 : 0, chassis: false, frost: 0 });
          have.add(k); added++;
        }
      }
    }
  }
  return added;
}

function cachedMoist(s, x, y) {
  const wt = transientOf(s), M = wt.plotMoist || (wt.plotMoist = new Map()), k = x + ',' + y;
  let m = M.get(k);
  if (m === undefined) { m = moistureAt(s, x, y); M.set(k, m); }
  return m;
}

// Croissance déterministe en temps de jeu (mins minutes), accélérée par l'humidité (elem_water) et la pluie.
export function stepFieldGrowth(s, mins = 1) {
  if (!mins || !s || !s.fields || !s.fields.length) return 0;
  const winter = s.season === 1, rain = s.weather === 2 || s.weather === 3;
  const base = JOB_WORLD.growPerMin * mins;
  let grew = 0;
  for (let i = 0; i < s.fields.length; i++) {
    const f = s.fields[i];
    if (f.crop === null || f.crop === undefined || f.stage >= 1) continue;
    if (winter && !f.chassis) continue;
    let mult = 1 + cachedMoist(s, f.x, f.y) * JOB_WORLD.moistMult;
    if (rain) mult *= JOB_WORLD.rainMult;
    if (f.water > 0) mult *= JOB_WORLD.waterMult;
    const next = Math.min(1, +(f.stage + base * mult).toFixed(4));
    if (next !== f.stage) { f.stage = next; grew++; }
  }
  return grew;
}

function walkableStand(s, tx, ty, nx, ny) {
  let bx = tx, by = ty, bd = 1e9;
  for (let k = 0; k < ADJ.length; k++) {
    const x = tx + ADJ[k][0], y = ty + ADJ[k][1];
    const v = getCell(s.grid, x, y), surf = v & 15;
    if (surf === 4 || (v & OCC)) continue;
    if (s.blocked && s.blocked(x, y)) continue;
    const d = (x - nx) ** 2 + (y - ny) ** 2;
    if (d < bd) { bd = d; bx = x; by = y; }
  }
  return bd < 1e9 ? [bx, by] : null;
}

function scanCell(s, cx, cy, nx, ny, R, pred) {
  let best = null, bd = 1e9;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const x = cx + dx, y = cy + dy, v = getCell(s.grid, x, y);
      const prio = pred(v, x, y);
      if (prio <= 0) continue;
      const d = dx * dx + dy * dy + (prio > 1 ? -16 : 0);
      if (d >= bd) continue;
      const st = walkableStand(s, x, y, nx, ny);
      if (!st) continue;
      bd = d; best = { tx: x, ty: y, sx: st[0], sy: st[1] };
    }
  }
  return best;
}

export function findJobTarget(s, idx, trade, cx, cy) {
  const n = getNpc(s, idx, N), e = (s.ext && s.ext[idx]) || {}, R = JOB_WORLD.searchR;
  if (trade === 'logger' || trade === 'woodcutter') {
    const hit = scanCell(s, cx, cy, n.gridX, n.gridY, R, (v) => ((v & OCC) && ((v >> 10) & 3) === 2 && !(v >>> 24)) ? 1 : 0);
    return hit ? { kind: 'chop', ...hit, good: 'wood', clip: 'chop' } : null;
  }
  if (trade === 'miner' || MJ[trade]) {
    const hit = scanCell(s, cx, cy, n.gridX, n.gridY, R, (v) => {
      if (v >>> 24) return 0;
      const sf = v & 15;
      return sf === 6 ? 2 : sf === 3 ? 1 : 0;
    });
    return hit ? { kind: 'mine', ...hit, good: 'ore', clip: 'mine' } : null;
  }
  if (trade === 'farmer' || trade === 'peasant') {
    let best = null, bs = 1e9;
    const fields = s.fields || [];
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i], dx = f.x - cx, dy = f.y - cy, d2 = dx * dx + dy * dy;
      if (d2 > R * R) continue;
      const st4 = fieldStage4(f), prio = st4 === 3 ? 0 : st4 === 0 ? 12 : 36;
      const sc = d2 + prio;
      if (sc >= bs) continue;
      const st = walkableStand(s, f.x, f.y, n.gridX, n.gridY) || [f.x, f.y];
      bs = sc; best = { kind: 'farm', tx: f.x, ty: f.y, sx: st[0], sy: st[1], good: 'grain', clip: st4 === 3 ? 'harvest' : 'hoe' };
    }
    if (best) return best;
    const raw = scanCell(s, cx, cy, n.gridX, n.gridY, 6, (v) => { const sf = v & 15; return !(v >>> 24) && !(v & OCC) && (sf === 0 || sf === 1) ? 1 : 0; });
    return raw ? { kind: 'farm', ...raw, good: 'grain', clip: 'hoe' } : null;
  }
  if (trade === 'fisher') {
    const hit = scanCell(s, cx, cy, n.gridX, n.gridY, R, (v) => ((v & 15) === 4 && !(v >>> 24)) ? 1 : 0);
    return hit ? { kind: 'fish', ...hit, good: 'fish', clip: 'loot_chest' } : null;
  }
  if (trade === 'herbalist') {
    const hit = scanCell(s, cx, cy, n.gridX, n.gridY, R, (v) => (((v >> 10) & 3) === 1 && !(v & OCC) && !(v >>> 24)) ? 1 : 0);
    return hit ? { kind: 'forage', ...hit, good: 'herb', clip: 'loot_chest' } : null;
  }
  const st = STATION[trade];
  if (st) {
    const w = e.work || [cx, cy], wf = e.wf || [w[0] + 1, w[1]];
    return { kind: 'station', tx: wf[0], ty: wf[1], sx: n.gridX, sy: n.gridY, good: st[0], clip: st[1] };
  }
  return null;
}

// Pilote tous les PNJ actifs en routine 'work' vers un vrai objet concret du monde.
export function stepJobWorld(s, clk) {
  if (!s || !s.grid) return 0;
  initTownFields(s);
  if (clk && (s.minute % JOB_WORLD.growStep) === 0) stepFieldGrowth(s, JOB_WORLD.growStep);
  if ((s.tick % JOB_WORLD.stepEvery) !== 0) return 0;
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null;
  let started = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || (n.bitFlags & (FL.BEAST | FL.COMBAT | FL.DEAD | FL.FLEE | FL.PRISON))) continue;
    if (p && Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) > JOB_WORLD.nearNpcR) continue;
    const r = s.rt && s.rt[i];
    if (!r) continue;
    const e = s.ext && s.ext[i];
    if (r.act === 'patrol' || r.act === 'watch') {
      if (clk && (s.minute % 15) === (i % 15)) recordWork(s, i, 'patrol', 1);
      continue;
    }
    if (r.act !== 'work' || activeWork(s, i)) continue;
    const rawT = tradeOf(s, i, n, e || {}), trade = (rawT === 'site' && e && e.job) ? e.job : rawT;
    if (r.jtAt && s.tick < r.jtAt && !r.jt) continue;
    let tgt = r.jt;
    if (!tgt || s.tick >= (r.jtAt | 0)) {
      const ax = e && e.work ? e.work[0] : r.hx, ay = e && e.work ? e.work[1] : r.hy;
      tgt = findJobTarget(s, i, trade, ax, ay);
      r.jt = tgt; r.jtAt = s.tick + JOB_WORLD.scanCool;
    }
    if (!tgt) continue;
    if (Math.hypot(tgt.tx - n.gridX, tgt.ty - n.gridY) <= WORK_ACT.reach) {
      if (tgt.kind === 'farm' && e) {
        const inv = e.inv || (e.inv = {});
        if ((inv.wheat_seed | 0) < 1) inv.wheat_seed = 4;
      }
      const res = startWork(s, i, tgt.kind, tgt.tx, tgt.ty, { good: tgt.good, clip: tgt.clip, cropIdx: 0 });
      if (res.ok) { started++; r.jt = null; } else { r.jt = null; }
    } else if (tgt.kind !== 'station') {
      r.tx = tgt.sx; r.ty = tgt.sy; r.fx = tgt.tx; r.fy = tgt.ty; r.face = 1;
    }
  }
  return started;
}
