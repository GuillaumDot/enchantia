// www/src/ecology.js — Cultures x sols (terroir), hiver/châssis, péremption & affinage, élevage, pêche, mine/grisou, ateliers.
import { MATH_CAPS, CROPS, LIVESTOCK } from './data_world.js'; import { veinOf, rockOf } from './zone_res.js';
import { COOKING_MATRIX } from './data_gear.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js'; import { bodyDay } from './physique.js';
import { frozen, airTemp } from './climate.js'; import { hydroAt } from './flora_hydro.js'; import { jobFx } from './knack_jobs.js'; import { fishOdds, takeFish } from './fish_stock.js';

const FL = MATH_CAPS.FLAGS;
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const isWinter = (s) => s.season === 1;
const STATIONS = { forge: 'bodyFitness', dummy: 'bodyFitness', archery: 'level', library: 'level', loom: 'bodyFat' };

function soilOf(s, x, y) { return hash2D(x >> 3, y >> 3, s.seed ^ 0x5011) & 3; }

export function stepDayEcology(s) {
  const winter = isWinter(s);
  for (const f of s.fields) {
    if (!f.crop && f.crop !== 0) continue;
    if (f.stage >= 1) continue;
    if (winter && !f.chassis) { f.frost = (f.frost | 0) + 1; if (f.frost > 2) { f.crop = null; f.stage = 0; } continue; }
    const c = CROPS[f.crop], terroir = c.soil[f.soil];
    const moist = Math.max(0, hydroAt(s, f.x, f.y)); if (moist >= 0.65 && f.water < 1) f.water = 1;
    const water = f.water > 0 ? 1 : 0.35 + moist * 0.35;
    f.stage = Math.min(1, f.stage + (terroir * water * (winter ? 0.5 : 1)) / c.days);
    f.water = Math.max(0, f.water - (s.weather === 2 ? 0 : 1));
    if (s.weather === 2) f.water = 2;
  }
  for (const p of s.pens) {
    const L = LIVESTOCK[p.kind];
    if (p.fed > 0) { p.fed--; p.health = Math.min(100, p.health + 2); p.stock = (p.stock | 0) + p.count; }
    else { p.health -= winter ? 12 : 6; if (p.health <= 0 && p.count > 0) { p.count--; p.health = 40; } }
    p.yieldKey = L.yield;
  }
  s.grid.winter = winter;
  return s.fields.length;
}

const RAW = { meat: 2, fish: 2, milk: 2, bread: 5, berries: 4, mushroom: 4 }; // jours avant de se gâter, vivres crus du sac (viande 2 j, pain 5 j)
export function stepSpoilage(s) {
  let spoiled = 0;
  const me = s.playerIdx >= 0 ? s.ext[s.playerIdx] : null, odd = s.day % 2 === 1, cold = s.season === 1 && odd, hot = odd && airTemp(s, 15) >= 24; // le gel conserve : un jour sur deux ne compte pas ; la canicule en mange un de plus aux vivres crus
  if (me && me.inv) for (const k in RAW) if (me.inv[k] > 0 && !(me.perish && me.perish[k])) (me.perish || (me.perish = {}))[k] = s.day + RAW[k]; // tout vivre du sac a sa date
  for (const e of s.ext) {
    if (!e || !e.perish) continue;
    for (const k in e.perish) {
      const m = COOKING_MATRIX[k] || {};
      if (cold) { e.perish[k] += 1; continue; } if (hot && RAW[k]) e.perish[k] -= 1;
      if (m.affine && e.cellar) { e.perish[k] += 1; e.aged = e.aged || {}; e.aged[k] = (e.aged[k] | 0) + 1; continue; } // Affinage cave
      if (s.day >= e.perish[k]) {
        if ((e.inv[k] | 0) > 0) { e.inv[k]--; spoiled++; e.inv.rot = (e.inv.rot | 0) + 1; }
        if ((e.inv[k] | 0) <= 0) delete e.perish[k]; else e.perish[k] = s.day + (m.spoilDays || RAW[k] || 3);
      }
    }
  }
  return spoiled;
}
stepSpoilage.life = (k) => (COOKING_MATRIX[k] || {}).spoilDays || RAW[k] || 0; // jours que tient une denrée fraîche (0 : elle ne se gâte pas)

export function stepAging(s) {
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i);
    if (!(n.bitFlags & FL.ALIVE)) continue;
    const e = ext(s, i);
    e.ageDays = (e.ageDays | 0) + 1;
    setNpc(s, i, bodyDay(s, i, n, e)); // le corps suit la vie menée (physique.js)
  }
}

export function farmAction(s, idx, x, y, action, cropIdx = 0) {
  const v = getCell(s.grid, x, y), surf = v & 15;
  let f = s.fields.find((q) => q.x === x && q.y === y);
  if (action === 'till') {
    if (surf !== 0 && surf !== 1) return { ok: false, reason: 'soil' };
    setCell(s.grid, x, y, ((v & ~15) | 5) >>> 0);
    if (!f) s.fields.push(f = { x, y, soil: soilOf(s, x, y), crop: null, stage: 0, water: 0, chassis: false, frost: 0 });
    return { ok: true };
  }
  if (!f) return { ok: false, reason: 'not_tilled' };
  const e = ext(s, idx);
  if (action === 'sow') {
    const seed = CROPS[cropIdx].key + '_seed';
    if (f.crop !== null) return { ok: false, reason: 'busy' };
    if ((e.inv[seed] | 0) < 1) return { ok: false, reason: 'no_seed' };
    e.inv[seed]--; f.crop = cropIdx; f.stage = 0; f.frost = 0;
    return { ok: true };
  }
  if (action === 'water') { f.water = 3; return { ok: true }; }
  if (action === 'chassis') { if ((e.inv.plank | 0) < 2) return { ok: false, reason: 'materials' }; e.inv.plank -= 2; f.chassis = true; return { ok: true }; }
  if (action === 'harvest') {
    if (f.crop === null || f.stage < 1) return { ok: false, reason: 'unripe' };
    const c = CROPS[f.crop], bonus = e.perks.includes('green_thumb') ? 1.2 : 1;
    const kg = Math.max(1, Math.round(c.kg * c.soil[f.soil] * bonus));
    e.inv[c.key] = (e.inv[c.key] | 0) + kg; e.inv[c.key + '_seed'] = (e.inv[c.key + '_seed'] | 0) + 1;
    (e.perish || (e.perish = {}))[c.key] = s.day + 12;
    f.crop = null; f.stage = 0;
    return { ok: true, kg, terroir: c.soil[f.soil] };
  }
  return { ok: false, reason: 'action' };
}

export function tendLivestock(s, idx, penId, action = 'feed') {
  const p = s.pens[penId], e = ext(s, idx);
  if (!p) return { ok: false, reason: 'pen' };
  const L = LIVESTOCK[p.kind];
  if (action === 'feed') {
    const need = L.feed * Math.max(1, p.count);
    if ((e.inv.fodder | 0) < need && L.feed > 0) return { ok: false, reason: 'fodder' };
    e.inv.fodder = (e.inv.fodder | 0) - need; p.fed = 2;
    return { ok: true };
  }
  if (action === 'collect') {
    const n = p.stock | 0; p.stock = 0;
    e.inv[L.yield] = (e.inv[L.yield] | 0) + n;
    return { ok: true, n, item: L.yield };
  }
  if (action === 'breed' && p.count >= 2 && p.health > 70) { p.count++; return { ok: true }; }
  return { ok: false, reason: 'action' };
}
tendLivestock.newPen = (s, kind, count = 2) => { s.pens.push({ kind, count, health: 80, fed: 0, stock: 0 }); return s.pens.length - 1; };

export function fishAction(s, idx, x, y, mode = 'line') {
  const v = getCell(s.grid, x, y);
  if ((v & 15) !== 4) return { ok: false, reason: 'not_water' };
  if (frozen(s) && mode === 'trap') return { ok: false, reason: 'frozen' }; // nasse prise dans la glace ; la ligne passe par un trou
  const e = ext(s, idx), p = (mode === 'trap' ? 0.55 : 0.35 + (e.perks.includes('angler') ? 0.15 : 0) + jobFx(s, idx, 'rod', 'bite') / 100) * fishOdds(s, x, y); // la main du pêcheur (knack_jobs.js) // eau trop pêchée : ça ne mord plus (fish_stock.js)
  if (s.rng() < p && takeFish(s, x, y, 1)) { e.inv.fish = (e.inv.fish | 0) + 1; (e.perish || (e.perish = {})).fish = s.day + 2; return { ok: true, fish: 1 }; }
  return { ok: true, fish: 0 };
}

export function mineAction(s, idx, x, y, shored = false) {
  const v = getCell(s.grid, x, y), surf = v & 15;
  if (surf !== 3 && surf !== 6) return { ok: false, reason: 'not_rock' };
  const e = ext(s, idx), n = getNpc(s, idx), h = hash2D(x, y, s.seed ^ 0x0e) >>> 0;
  if (!shored && s.rng() < 0.08 * jobFx(s, idx, 'pickaxe', 'fall') / 100) { // effondrement sans étais ; le mineur doué sent la roche (knack_jobs.js)
    setNpc(s, idx, { hp: Math.max(1, n.hp - 25) });
    return { ok: false, reason: 'cave_in' };
  }
  if (((v >> 4) & 7) === 7 || h % 23 === 0) { // poche de grisou
    setCell(s.grid, x, y, ((v & ~0xff000070) | (7 << 4) | (20 << 24)) >>> 0);
    return { ok: false, reason: 'firedamp' };
  }
  const ore = surf === 6 ? veinOf(s.seed, x, y) : null, [key, per] = ore ? [ore.key, ore.n] : rockOf(s.seed, x, y); // le filon et la roche de cette zone (zone_res.js)
  const amt = ore ? Math.max(1, Math.round(per * (e.perks.includes('miner') ? 1.25 : 1))) : per;
  e.inv[key] = (e.inv[key] | 0) + amt;
  setCell(s.grid, x, y, ((v & ~15 & ~(3 << 12)) | 1) >>> 0);
  setNpc(s, idx, { fatigue: n.fatigue + 6 });
  return { ok: true, item: key, amt };
}

export function trainAtStation(s, idx, station) {
  const stat = STATIONS[station];
  if (!stat) return { ok: false, reason: 'station' };
  const n = getNpc(s, idx);
  if (n.fatigue > 200) return { ok: false, reason: 'exhausted' };
  const patch = { fatigue: n.fatigue + 15 };
  patch[stat] = n[stat] + (stat === 'level' ? (s.rng() < 0.1 ? 1 : 0) : 2);
  setNpc(s, idx, patch);
  return { ok: true, stat };
}

export function getPhysique(npc) {
  const fat = npc.bodyFat, fit = npc.bodyFitness;
  return {
    strength: Math.round(fit * 0.6 + fat * 0.2), endurance: Math.round(fit * 0.7 - Math.max(0, fat - 160) * 0.3),
    coldResist: Math.round(fat * 0.5), carryKg: 20 + Math.round(fit / 6),
    shape: fat > 170 ? 'fat' : fit > 170 ? 'athletic' : fat < 70 ? 'thin' : 'average'
  };
}
