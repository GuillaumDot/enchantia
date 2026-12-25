// www/src/building.js — Établis, modules (murs/portes/toits/meubles), 6 pièges, DT/feu/gravats, réparation.
import { TRAPS } from './data_world.js';
import { RECIPES } from './data_gear.js';
import { getNpc, setNpc, nextItemUid } from './state.js';
import { getCell, setCell } from './grid.js'; import { jobFx } from './knack_jobs.js';

const MOD = {
  wall_wood: { hp: 120, dt: 4, burn: true, block: true, cover: 2 }, wall_stone: { hp: 300, dt: 10, burn: false, block: true, cover: 2 },
  door_wood: { hp: 80, dt: 3, burn: true, block: true, cover: 2, door: true }, roof: { hp: 60, dt: 2, burn: true, roof: true },
  bed: { hp: 40, dt: 1, burn: true, furniture: true }, table: { hp: 40, dt: 1, burn: true, furniture: true, cover: 1 },
  chest: { hp: 60, dt: 2, burn: true, furniture: true }, forge_master: { hp: 400, dt: 12, burn: false, block: true, rebuild: true },
  mill: { hp: 260, dt: 6, burn: true, block: true, rebuild: true }, campfire: { hp: 20, dt: 0, burn: false, light: true },
  // kit intérieur Bloc 5 (modèles int_*, gfx_build.js)
  chair: { hp: 25, dt: 0, burn: true, furniture: true }, rug: { hp: 10, dt: 0, burn: true, furniture: true }, candelabra: { hp: 30, dt: 2, burn: false, furniture: true },
  bookshelf: { hp: 60, dt: 1, burn: true, furniture: true, block: true, cover: 2 }, cupboard: { hp: 60, dt: 1, burn: true, furniture: true, block: true, cover: 2 },
  alchemy_table: { hp: 50, dt: 1, burn: true, furniture: true, cover: 1 },
  castle_wall: { hp: 500, dt: 16, burn: false, block: true, cover: 2 }, castle_gate: { hp: 420, dt: 12, burn: false, block: true, cover: 2, door: true, gate: true },
  well: { hp: 260, dt: 10, burn: false, block: true, cover: 1, water: true },
  wood_pile: { hp: 140, dt: 3, burn: true, block: true, cover: 1 }, signpost: { hp: 60, dt: 1, burn: true, block: false, sign: true },
  dummy: { hp: 90, dt: 0, burn: true, block: true, cover: 1, face: true }, target: { hp: 70, dt: 0, burn: true, block: true, cover: 1, face: true }, // pour s'exercer (train.js) ; face : posé tourné vers qui le dresse
  road: { hp: 200, dt: 12, burn: false, block: false, road: true }, door: { hp: 90, dt: 3, burn: true, block: true, cover: 2, door: true }
};
const FLAG_OCC = 1 << 20, FLAG_INT = 1 << 21, FLAG_INTERIOR = 1 << 23;
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

function consume(inv, inp) {
  for (const k in inp) if ((inv[k] | 0) < inp[k]) return false;
  for (const k in inp) inv[k] -= inp[k];
  return true;
}

export function craftAtBench(s, idx, bench, recipeKey) {
  const r = RECIPES[recipeKey];
  if (!r || (r.bench !== bench && r.bench !== 'hand')) return { ok: false, reason: 'bench' };
  const e = ext(s, idx);
  if (!consume(e.inv, r.inp)) return { ok: false, reason: 'materials' };
  e.inv[r.out] = (e.inv[r.out] | 0) + 1;
  s.events.push({ t: 'crafted', idx, out: r.out, tick: s.tick });
  return { ok: true, out: r.out };
}

// Quart de tour (0 : +y, 1 : +x, 2 : -y, 3 : -x) qui regarde celui qui pose, vu de (x, y).
function faceTo(s, i, x, y) {
  if (!(i >= 0 && i < s.npcCount)) return 0;
  const n = getNpc(s, i, {}), dx = n.gridX - x, dy = n.gridY - y; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy >= 0 ? 0 : 2;
}

export function placeModule(s, idx, kind, x, y, opts = {}) {
  const def = MOD[kind];
  if (!def) return { ok: false, reason: 'kind' };
  const e = ext(s, idx), free = opts.free === true;
  if (!free && (e.inv[kind] | 0) < 1) return { ok: false, reason: 'missing' };
  const v = getCell(s.grid, x, y);
  if ((v & FLAG_OCC) && !def.roof) return { ok: false, reason: 'occupied' };
  if ((v & 15) === 4) return { ok: false, reason: 'water' };
  const j = kind === 'campfire' ? s.structures.findIndex((o, k) => o.kind === 'campfire' && o.taken && getCell.sidx(getCell(s.grid, o.x, o.y)) !== k + 1) : -1; // un feu ramassé cède sa place
  if (j < 0 && s.structures.length >= 255) return { ok: false, reason: 'cap' };
  const rule = !free && s.buildRule ? s.buildRule(x, y, def) : ''; if (rule) return { ok: false, reason: rule }; // ni sur la route, ni en ville hors de son bien (entropy.js)
  if (!free) e.inv[kind]--;
  const st = { uid: nextItemUid(s), kind, x, y, hp: def.hp, max: def.hp, dt: def.dt, fire: 0, open: false, locked: !!opts.locked, broken: false, owner: idx };
  if (def.face) st.face = opts.face ?? faceTo(s, idx, x, y);
  if (j >= 0) s.structures[j] = st; else s.structures.push(st);
  const sidx = j >= 0 ? j + 1 : s.structures.length;
  let nv = v;
  if (def.block) nv = (nv | FLAG_OCC) >>> 0;
  if (def.cover) nv = ((nv & ~(3 << 10)) | (def.cover << 10)) >>> 0;
  if (def.door || def.furniture || def.light || def.water || def.sign || def.bed) nv = (nv | FLAG_INT) >>> 0;
  if (def.road) nv = ((nv & ~15) | 2) >>> 0;
  if (!def.roof) nv = ((nv & 0x00ffff8f) | (sidx << 24)) >>> 0; // l'élément (sang, huile…) cède l'octet haut à la structure
  setCell(s.grid, x, y, nv);
  if (def.roof) checkRoof(s, x, y);
  s.events.push({ t: 'placed', kind, x, y, tick: s.tick });
  return { ok: true, uid: st.uid, sidx };
}

export function placeTrap(s, idx, trapKey, x, y) {
  const tr = TRAPS.find((t) => t.key === trapKey), e = ext(s, idx);
  if (!tr) return { ok: false, reason: 'kind' };
  if ((e.inv[trapKey] | 0) < 1) return { ok: false, reason: 'missing' };
  const v = getCell(s.grid, x, y);
  if (v & FLAG_OCC) return { ok: false, reason: 'occupied' };
  e.inv[trapKey]--;
  const st = { uid: nextItemUid(s), kind: 'trap', trap: trapKey, x, y, hp: 10, max: 10, dt: 0, armed: true, owner: idx };
  s.structures.push(st);
  if (trapKey === 'oil_slick') setCell(s.grid, x, y, ((v & ~0xff000070) | (3 << 4) | (60 << 24)) >>> 0);
  return { ok: true, uid: st.uid };
}

function triggerTraps(s, victimIdx) {
  const n = getNpc(s, victimIdx);
  for (const st of s.structures) {
    if (st.kind !== 'trap' || !st.armed || st.x !== n.gridX || st.y !== n.gridY || st.owner === victimIdx) continue;
    const tr = TRAPS.find((t) => t.key === st.trap);
    st.armed = false;
    const dmg = Math.round(tr.dmg * (100 + (st.owner >= 0 ? jobFx(s, st.owner, 'trap', 'dmg') : 0)) / 100); // piège bien ou mal tendu (knack_jobs.js)
    setNpc(s, victimIdx, { hp: Math.max(0, n.hp - dmg), injuryFlags: tr.cripple ? n.injuryFlags | 32 : n.injuryFlags });
    s.events.push({ t: 'trap', trap: st.trap, idx: victimIdx, by: st.owner ?? -1, tick: s.tick });
    return tr;
  }
  return null;
}
placeTrap.trigger = triggerTraps;
placeModule.kinds = MOD; // inventory.js : tout module en sac se pose devant soi

export function damageModule(s, uid, dmg, fire = false) {
  const st = s.structures.find((m) => m.uid === uid);
  if (!st || st.broken) return null;
  const def = MOD[st.kind] || { burn: false };
  const eff = Math.max(1, Math.floor(dmg) - st.dt);
  st.hp -= eff;
  if (fire && def.burn) st.fire = Math.max(st.fire, 6);
  if (st.hp <= 0) {
    st.hp = 0; st.broken = true;
    const v = getCell(s.grid, st.x, st.y);
    setCell(s.grid, st.x, st.y, ((v & ~FLAG_OCC & ~(3 << 10) & ~0xff00000f) | 3 | (1 << 10)) >>> 0); // gravats = roche + couvert léger
    s.events.push({ t: 'collapse', kind: st.kind, x: st.x, y: st.y, tick: s.tick });
  }
  return st;
}

damageModule.stepFires = function stepFires(s) {
  for (const st of s.structures) {
    if (st.fire > 0 && !st.broken) {
      st.fire--; damageModule(s, st.uid, 25);
      if (s.weather === 2) st.fire = Math.max(0, st.fire - 2);
    }
  }
};

export function repairModule(s, idx, uid) {
  const st = s.structures.find((m) => m.uid === uid), e = ext(s, idx);
  if (!st) return { ok: false, reason: 'none' };
  const mat = st.kind === 'wall_stone' || st.kind === 'forge_master' ? 'stone_block' : 'plank';
  if ((e.inv[mat] | 0) < 1) return { ok: false, reason: 'materials' };
  e.inv[mat]--;
  st.hp = Math.min(st.max, st.hp + Math.ceil(st.max * 0.35)); st.fire = 0;
  if (st.broken && st.hp >= st.max * 0.5 && (MOD[st.kind] || {}).rebuild !== false) {
    st.broken = false;
    const v = getCell(s.grid, st.x, st.y), def = MOD[st.kind] || {};
    setCell(s.grid, st.x, st.y, ((v & ~0xf) | 1 | (def.block ? FLAG_OCC : 0)) >>> 0);
  }
  return { ok: true, hp: st.hp };
}

export function checkRoof(s, x, y) {
  let walls = 0;
  const roof = s.structures.some((m) => m.kind === 'roof' && !m.broken && Math.abs(m.x - x) <= 2 && Math.abs(m.y - y) <= 2);
  for (const m of s.structures) {
    if (m.broken || !MOD[m.kind] || !MOD[m.kind].block) continue;
    if (Math.abs(m.x - x) <= 3 && Math.abs(m.y - y) <= 3) walls++;
  }
  const inside = roof && walls >= 6;
  const v = getCell(s.grid, x, y);
  setCell(s.grid, x, y, inside ? (v | FLAG_INTERIOR) >>> 0 : (v & ~FLAG_INTERIOR) >>> 0);
  return inside;
}
