// www/src/build_world.js — Catalogue unifié de construction (joueur + PNJ) et chantiers réels (CORE pur, 0 Three/DOM/aléa).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js';
import { heightAt } from './relief.js';
import { placeModule } from './building.js';
import { townTake } from './economy.js';
import { tradeOf } from './livelihood.js';
import { activeWork, startWork } from './work_act.js';
import { recordWork } from './job_quota.js';

const FL = MATH_CAPS.FLAGS, OCC = 1 << 20, N = {};
const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const BUILDERS = { mason: 1, carpenter: 1, smith: 1, logger: 1, woodcutter: 1, miner: 1 };

export const BUILD_CFG = Object.freeze({
  maxSites: 6, maxPerTown: 4, maxTotalBuilt: 48, structCap: 238,
  stepEvery: 30, reach: 2, workPerStep: 1, maxSlope: 1.8,
});

export const BUILD_CATALOG = Object.freeze({
  castle_wall: Object.freeze({ key: 'castle_wall', label: 'Mur du château', hp: 500, dt: 16, block: true, cover: 2, work: 5,
    cost: { stone_block: 6 }, townCost: { stone: 6, wood: 1 }, model: 'castle_wall_z5' }),
  castle_gate: Object.freeze({ key: 'castle_gate', label: 'Portail du château', hp: 420, dt: 12, block: true, cover: 2, door: true, gate: true, work: 6,
    cost: { stone_block: 5, ingot_iron: 2, plank: 2 }, townCost: { stone: 5, iron: 2, wood: 2 }, model: 'castle_gate_z5' }),
  house: Object.freeze({ key: 'house', label: 'Maison', hp: 360, dt: 8, burn: true, block: true, cover: 2, bed: true, shelter: true, work: 7,
    cost: { plank: 8, stone_block: 4 }, townCost: { wood: 8, stone: 4 }, model: 'house_z1_01' }),
  well: Object.freeze({ key: 'well', label: 'Puits', hp: 260, dt: 10, block: true, cover: 1, water: true, work: 4,
    cost: { stone_block: 5, plank: 2 }, townCost: { stone: 5, wood: 2 }, model: 'prop_well' }),
  wood_pile: Object.freeze({ key: 'wood_pile', label: 'Réserve de bois', hp: 140, dt: 3, burn: true, block: true, cover: 1, storage: 'wood', work: 3,
    cost: { log: 6, plank: 2 }, townCost: { wood: 6 }, model: 'woodpile' }),
  signpost: Object.freeze({ key: 'signpost', label: 'Panneau', hp: 60, dt: 1, burn: true, block: false, sign: true, work: 2,
    cost: { plank: 2 }, townCost: { wood: 2 }, model: 'signpost' }),
  road: Object.freeze({ key: 'road', label: 'Route pavée', hp: 200, dt: 12, block: false, road: true, work: 2,
    cost: { stone: 2 }, townCost: { stone: 2 }, model: 'road_tile' }),
  door: Object.freeze({ key: 'door', label: 'Porte', hp: 90, dt: 3, burn: true, block: true, cover: 2, door: true, work: 3,
    cost: { plank: 3, ingot_iron: 1 }, townCost: { wood: 3, iron: 1 }, model: 'prop_door_wood' }),
});

export function bldOf(s) {
  if (!s.w) s.w = {};
  return s.w.bld || (s.w.bld = { sites: [], n: 0, built: 0, edicts: {}, reg: {} });
}

export function canBuildAt(s, kind, x, y) {
  const def = BUILD_CATALOG[kind];
  if (!def || !s || !s.grid) return { ok: false, reason: 'kind' };
  if (s.structures && s.structures.length >= BUILD_CFG.structCap) return { ok: false, reason: 'cap' };
  const v = getCell(s.grid, x, y), surf = v & 15;
  if (surf === 4) return { ok: false, reason: 'water' };
  if (v & OCC) return { ok: false, reason: 'occupied' };
  if (v >>> 24) return { ok: false, reason: 'occupied' };
  if (s.blocked && s.blocked(x, y)) return { ok: false, reason: 'occupied' };
  const B = bldOf(s);
  for (let i = 0; i < B.sites.length; i++) if (B.sites[i].x === x && B.sites[i].y === y) return { ok: false, reason: 'site' };
  const h0 = heightAt(s.grid, x, y), h1 = heightAt(s.grid, x + 1, y), h2 = heightAt(s.grid, x, y + 1);
  if (Math.abs(h1 - h0) > BUILD_CFG.maxSlope || Math.abs(h2 - h0) > BUILD_CFG.maxSlope) return { ok: false, reason: 'slope' };
  return { ok: true };
}

function takePlayerCost(s, idx, cost) {
  const e = s.ext && s.ext[idx];
  if (!e || !e.inv) return false;
  for (const k in cost) if ((e.inv[k] | 0) < cost[k]) return false;
  for (const k in cost) e.inv[k] -= cost[k];
  return true;
}

function takeTownCost(s, tid, cost) {
  for (const k in cost) {
    const good = k === 'stone' ? 'ore' : k;
    if (!townTake(s, tid, good, 0)) return false;
  }
  const taken = [];
  for (const k in cost) {
    const good = k === 'stone' ? 'ore' : k;
    if (townTake(s, tid, good, cost[k])) { taken.push([good, cost[k]]); continue; }
    for (const [g, u] of taken) townTake(s, tid, g, -u);
    return false;
  }
  return true;
}

function finalizeBuilt(s, kind, x, y, opts) {
  const def = BUILD_CATALOG[kind];
  const r = placeModule(s, opts.by ?? -1, kind, x, y, { free: true, locked: !!opts.locked });
  if (!r.ok) return r;
  const st = s.structures[r.sidx - 1];
  if (st) {
    if (opts.tid >= 0) st.town = opts.tid;
    if (opts.text) st.text = opts.text;
    if (def.road) {
      const v = getCell(s.grid, x, y);
      setCell(s.grid, x, y, ((v & ~15) | 2) >>> 0);
    }
    if (def.storage === 'wood' && opts.tid >= 0) townTake(s, opts.tid, 'wood', -6);
  }
  const B = bldOf(s);
  B.built = (B.built | 0) + 1;
  s.events.push({ t: 'built', kind, x, y, tid: opts.tid ?? -1, by: opts.by ?? -1, tick: s.tick });
  return { ok: true, sidx: r.sidx, uid: r.uid, st };
}

export function buildNow(s, idx, kind, x, y, opts = {}) {
  const def = BUILD_CATALOG[kind];
  if (!def) return { ok: false, reason: 'kind' };
  const chk = canBuildAt(s, kind, x, y);
  if (!chk.ok) return chk;
  if (!opts.free && !takePlayerCost(s, idx, def.cost)) return { ok: false, reason: 'materials' };
  return finalizeBuilt(s, kind, x, y, { by: idx, tid: opts.tid ?? -1, text: opts.text || '', locked: opts.locked });
}

export function startBuildSite(s, kind, x, y, opts = {}) {
  const def = BUILD_CATALOG[kind];
  if (!def) return { ok: false, reason: 'kind' };
  const B = bldOf(s);
  if (B.sites.length >= BUILD_CFG.maxSites) return { ok: false, reason: 'site_cap' };
  if (B.built >= BUILD_CFG.maxTotalBuilt) return { ok: false, reason: 'cap' };
  const tid = opts.tid ?? -1;
  if (tid >= 0) {
    let cnt = 0;
    for (let i = 0; i < B.sites.length; i++) if (B.sites[i].tid === tid) cnt++;
    for (let i = 0; i < (s.structures ? s.structures.length : 0); i++) {
      const m = s.structures[i];
      if (!m.broken && m.town === tid && BUILD_CATALOG[m.kind]) cnt++;
    }
    if (cnt >= BUILD_CFG.maxPerTown) return { ok: false, reason: 'town_cap' };
  }
  const chk = canBuildAt(s, kind, x, y);
  if (!chk.ok) return chk;
  if (!opts.free) {
    if (tid >= 0) {
      if (!takeTownCost(s, tid, def.townCost)) return { ok: false, reason: 'materials' };
    } else if (opts.by >= 0) {
      if (!takePlayerCost(s, opts.by, def.cost)) return { ok: false, reason: 'materials' };
    }
  }
  const site = { id: ++B.n, kind, x, y, tid, p: 0, max: def.work, by: opts.by ?? -1, txt: opts.text || '' };
  B.sites.push(site);
  s.events.push({ t: 'build_site', id: site.id, kind, x, y, tid, tick: s.tick });
  return { ok: true, site };
}

export function advanceSite(s, siteId, amt = 1, builderIdx = -1) {
  const B = bldOf(s), idx = B.sites.findIndex((q) => q.id === siteId);
  if (idx < 0) return { ok: false, reason: 'none' };
  const site = B.sites[idx];
  site.p = Math.min(site.max, site.p + Math.max(1, amt | 0));
  if (builderIdx >= 0) recordWork(s, builderIdx, 'build', 1);
  if (site.p < site.max) return { ok: true, done: false, p: site.p, max: site.max, pct: Math.round(site.p * 100 / site.max) };
  B.sites.splice(idx, 1);
  const res = finalizeBuilt(s, site.kind, site.x, site.y, { by: builderIdx >= 0 ? builderIdx : site.by, tid: site.tid, text: site.txt });
  return Object.assign(res, { done: true, pct: 100 });
}

export function buildInfo(s, x, y) {
  const B = s && s.w && s.w.bld;
  if (!B || !B.sites.length) return null;
  for (let i = 0; i < B.sites.length; i++) if (B.sites[i].x === x && B.sites[i].y === y) return B.sites[i];
  return null;
}

export function findBuildSite(s, tid, nx, ny) {
  const B = s && s.w && s.w.bld;
  if (!B || !B.sites.length) return null;
  let best = null, bd = 1e9;
  for (let i = 0; i < B.sites.length; i++) {
    const q = B.sites[i];
    if (tid >= 0 && q.tid >= 0 && q.tid !== tid) continue;
    const d = (q.x - nx) ** 2 + (q.y - ny) ** 2;
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

function standNear(s, tx, ty, nx, ny) {
  let bx = tx, by = ty, bd = 1e9;
  for (let k = 0; k < ADJ.length; k++) {
    const x = tx + ADJ[k][0], y = ty + ADJ[k][1], v = getCell(s.grid, x, y);
    if ((v & 15) === 4 || (v & OCC)) continue;
    const d = (x - nx) ** 2 + (y - ny) ** 2;
    if (d < bd) { bd = d; bx = x; by = y; }
  }
  return [bx, by];
}

export function stepBuildSites(s) {
  const B = s && s.w && s.w.bld;
  if (!B || !B.sites.length || (s.tick % BUILD_CFG.stepEvery) !== 0) return 0;
  let worked = 0;
  for (let i = 0; i < s.npcCount && B.sites.length; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || (n.bitFlags & (FL.DEAD | FL.BEAST | FL.COMBAT))) continue;
    const e = s.ext && s.ext[i]; if (!e) continue;
    const tr = tradeOf(s, i);
    if (!BUILDERS[tr] && e.job !== 'mason' && e.job !== 'carpenter') continue;
    const tid = e.town !== undefined ? e.town : -1;
    const site = findBuildSite(s, tid, n.gridX, n.gridY);
    if (!site) continue;
    const dist = Math.max(Math.abs(n.gridX - site.x), Math.abs(n.gridY - site.y));
    if (dist <= BUILD_CFG.reach) {
      if (!activeWork(s, i)) startWork(s, i, 'build', site.x, site.y, { good: 'plank', clip: 'forge_hammer' });
      advanceSite(s, site.id, BUILD_CFG.workPerStep, i);
      worked++;
    } else if (dist <= 32 && ((hash2D(i, s.tick, s.seed ^ 0xb1d) >>> 0) & 3) === 0) {
      const [sx, sy] = standNear(s, site.x, site.y, n.gridX, n.gridY);
      e.work = [sx, sy]; e.wf = [site.x, site.y];
    }
  }
  return worked;
}
