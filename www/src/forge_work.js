// www/src/forge_work.js — Le travail de forge, pièce par pièce (pur, headless). Quatre gestes : fondre l'alliage au bas-fourneau
// (minerai + charbon -> lingots), choisir la forme, composer les pièces (profil, garde, enduit : forge_parts.js), frapper. La main du
// forgeron (discipline Forge) borne ce qu'il sait fondre et monter, et fait la qualité ; l'objet sort poinçonné à son nom et au jour.
import { WEAPON_MATRIX } from './data_gear.js'; import { fuelOf } from './zone_goods.js';
import { armOf } from './arms.js';
import { craftGear } from './crafting.js';
import { discLevel, D } from './disciplines.js'; import { jobFx } from './knack_jobs.js';
import { partKind, partNeed, partCost, partMods, partsOf, PROFILES, GUARDS, COATS } from './forge_parts.js';

// Alliages : ce qu'un lingot demande au bas-fourneau, et le niveau de Forge pour le réussir.
export const ALLOYS = Object.freeze({
  wood: { fr: 'Bois', ingot: 'plank', lvl: 1, inp: { log: 1 } }, bronze: { fr: 'Bronze', ingot: 'ingot_bronze', lvl: 1, inp: { ore_copper: 2, ore_coal: 1 } },
  iron: { fr: 'Fer', ingot: 'ingot_iron', lvl: 5, inp: { ore_iron: 2, ore_coal: 1 } }, steel: { fr: 'Acier', ingot: 'ingot_steel', lvl: 20, inp: { ingot_iron: 2, ore_coal: 2 } },
  silver: { fr: 'Argent', ingot: 'ingot_silver', lvl: 30, inp: { ore_silver: 2, ore_coal: 1 } }, starsteel: { fr: 'Astracier', ingot: 'ingot_starsteel', lvl: 50, inp: { ore_starsteel: 2, ingot_steel: 1, ore_coal: 2 } },
  orichalc: { fr: 'Orichalque', ingot: 'ingot_orichalc', lvl: 65, inp: { ore_orichalc: 3, ingot_steel: 1, ore_coal: 4 } } // ne fait pas de lame : il trempe les autres (forge_parts.COATS)
});
export const FORGE_BASES = Object.freeze([...new Set(Object.values(WEAPON_MATRIX).map((w) => w.base))].filter((b) => b !== 'fists' && armOf(b) && armOf(b).part && !armOf(b).cost)); // ni fouet, ni gourdin, ni bâton : cuir et bois (arms.js)
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const rows = (inv, need) => Object.keys(need).map((k) => ({ k, need: need[k], have: inv[k] | 0, ok: (inv[k] | 0) >= need[k] }));

// Fondre un lingot de l'alliage `mat`. { ok, out, reason: 'level' | 'materials', lvl }
export function smelt(s, i, mat) {
  const A = ALLOYS[mat], e = ext(s, i);
  if (!A) return { ok: false, reason: 'unknown' };
  if (discLevel(s, i, D.FORGE) < A.lvl) return { ok: false, reason: 'level', lvl: A.lvl };
  const inp = fuelOf(A.inp, e.inv), hot = inp !== A.inp; // du coke au sac : moitié moins, et la fonte rate deux fois moins (zone_goods.js)
  if (rows(e.inv, inp).some((r) => !r.ok)) return { ok: false, reason: 'materials' };
  for (const k in inp) e.inv[k] -= inp[k];
  if (s.rng() * 100 < jobFx(s, i, 'smelt', 'botch') / (hot ? 2 : 1)) { s.events.push({ t: 'crafted', idx: i, out: A.ingot, cat: 'material', n: 0, tick: s.tick }); return { ok: false, reason: 'botched' }; } // fonte ratée : le métal est perdu, la main apprend quand même
  const n = 1 + (s.rng() * 100 < jobFx(s, i, 'smelt', 'more') ? 1 : 0); e.inv[A.ingot] = (e.inv[A.ingot] | 0) + n; // le fondeur doué tire un lingot de plus (knack_jobs.js)
  s.events.push({ t: 'crafted', idx: i, out: A.ingot, cat: 'material', n, tick: s.tick });
  return { ok: true, out: A.ingot, n };
}

// Peut-on fondre cet alliage maintenant ? { ok, lvl, rows }
export function smeltPlan(s, i, mat) {
  const A = ALLOYS[mat], inv = ext(s, i).inv, r = rows(inv, fuelOf(A.inp, inv));
  return { ok: discLevel(s, i, D.FORGE) >= A.lvl && r.every((x) => x.ok), lvl: A.lvl, known: discLevel(s, i, D.FORGE) >= A.lvl, rows: r };
}

// Tout ce qu'il faut savoir avant de frapper : coût complet, niveaux requis, ce que les pièces changent, qualité attendue.
export function forgePlan(s, i, key, code = 0) {
  const w = WEAPON_MATRIX[key], e = ext(s, i);
  if (!w || !partKind(key)) return { ok: false, why: 'unknown' };
  const cost = { ...craftGear.cost(key) }, extra = partCost(code); for (const k in extra) cost[k] = (cost[k] | 0) + extra[k];
  const need = partNeed(key, code), A = ALLOYS[w.mat], L = discLevel(s, i, D.FORGE), R = discLevel(s, i, D.REMEDES), r = rows(e.inv, cost), m = partMods(key, code);
  const lvl = Math.max(need.forge, A ? A.lvl : 1), why = L < lvl ? 'level' : R < need.remedes ? 'remedes' : r.some((x) => !x.ok) ? 'materials' : '';
  const q0 = Math.max(1, Math.min(100, 30 + (L >> 1) + (e.perks.includes('forgemaster') ? 15 : 0) + jobFx(s, i, 'hammer', 'q'))); // rang au marteau (knack.js)
  return { ok: !why, why, key, code, cost, rows: r, lvl, remedes: need.remedes, have: L, mods: m, q: [q0, Math.min(100, q0 + 14)],
    stats: { dmg: Math.round(w.dmg * (1 + m.dmg)), acc: w.acc + m.acc, pen: Math.round((w.pen + m.pen) * 100), crit: Math.round(m.crit * 100), dr: Math.round(m.dr * 100), ap: w.ap, range: w.range } };
}

// Forge l'arme `key` avec les pièces `code`. { ok, item, reason }
export function forgeCustom(s, i, key, code = 0) {
  const p = forgePlan(s, i, key, code), e = ext(s, i);
  if (!p.ok) return { ok: false, reason: p.why };
  const extra = partCost(code); for (const k in extra) e.inv[k] -= extra[k];
  const r = craftGear(s, i, key);
  if (!r.ok || !r.item) { for (const k in extra) e.inv[k] = (e.inv[k] | 0) + extra[k]; return { ok: false, reason: r.reason || 'materials' }; }
  if (code) r.item.p = code;
  s.events.push({ t: 'crafted', idx: i, out: key, cat: 'weapon', n: 1, uid: r.item.uid, tick: s.tick });
  return { ok: true, item: r.item };
}

// Les choix offerts pour une forme d'arme : chaque pièce avec son niveau requis et si le forgeron l'atteint.
export function forgeChoices(s, i, base) {
  const key = Object.keys(WEAPON_MATRIX).find((k) => WEAPON_MATRIX[k].base === base), kind = key && partKind(key), L = discLevel(s, i, D.FORGE), R = discLevel(s, i, D.REMEDES), inv = ext(s, i).inv;
  if (!kind) return null;
  const tag = (p) => ({ fr: p.fr, note: p.note, lvl: p.lvl, ok: L >= p.lvl && R >= (p.rem || 0), why: L >= p.lvl && R < (p.rem || 0) ? 'Remèdes ' + p.rem : '' });
  const mats = Object.keys(ALLOYS).filter((m) => WEAPON_MATRIX[`${base}_${m}`]).map((m) => ({ mat: m, key: `${base}_${m}`, fr: ALLOYS[m].fr, lvl: ALLOYS[m].lvl, ok: L >= ALLOYS[m].lvl, have: inv[ALLOYS[m].ingot] | 0 }));
  return { kind, mats, profiles: PROFILES[kind].map(tag), guards: GUARDS[kind].map(tag), coats: COATS.map(tag) };
}
export const forgeParts = partsOf; // lecture du code des pièces (profil, garde, enduit) pour l'interface
