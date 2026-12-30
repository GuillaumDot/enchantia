// www/src/ghosts.js — Fantômes (pur) : les morts du monde qui ne reposent pas. Rien au hasard : un fantôme est un mort précis.
// Règle : adulte, mort violente (tué, saigné, gelé), et sans sépulture (hors d'un bourg, où les fossoyeurs enterrent) ; un innocent
// assassiné revient aussi en ville tant que son meurtrier vit ; un héros de la lignée tué revient si son tueur court encore.
// Il se lève la première nuit après que son corps a disparu, apparaît entre 21 h et 5 h près du héros (s.ght : case -> fiche),
// et s'apaise pour de bon : sépulture, prière, vengeance accomplie ou prix du sang. Le chasser par la force ne vaut que 7 nuits.
// Les morts des ruines (ruin_past.js) sont chargés à l'approche. État sauvegardé : s.w.gh = { n, g: [fiches], a: [clés apaisées], p: [cases] }.
import { foes } from './relations.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D, dispatchIntent } from './state.js'; import { realX } from './fold.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { ruinsNear, ruinById, GHOST_KIND as K, NEED } from './ruin_past.js';
import { MOOD, REACH, SIGHT, npcMood, sightOf, shows, leash } from './ghost_mind.js';
import { lawOf } from './zone_law.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, D = {}, SEEN = new WeakMap();
export const GH = Object.freeze({ MAX: 24, POOL: 6, NEAR: 26, WAKE: 60, DROP: 120, BANISH: 7, FADE: 40, WRATH: 40, CORPSE: 4 });
export const G = Object.freeze({ ID: 0, KIND: 1, X: 2, Y: 3, SLOT: 4, SRC: 5, DAY: 6, BY: 7, NEED: 8, ST: 9, WRATH: 10, UNTIL: 11, BITS: 12, KEY: 13, MOOD: 14 });
export const ST = Object.freeze({ CORPSE: 0, HAUNT: 1, BANISHED: 2 });
export const BIT = Object.freeze({ KNOWN: 1, LOOTED: 2, LINE: 4, SEEN: 8, BYHERO: 16, COLD: 32, BEAST: 64 });
const OFF = FL.ALIVE | FL.DEAD | FL.CARCASS | FL.HOSTILE | FL.COMBAT | FL.ASLEEP | FL.FLEE | FL.GHOST;
const STRIP = ['home', 'work', 'wf', 'house', 'hearth', 'den', 'grp', 'lead', 'follow', 'order', 'stance', 'hired'];
const JOB = { capitaine: 'guard', sergent: 'guard', archer: 'guard', guetteur: 'guard', piquier: 'guard', 'arbalétrier': 'guard', chevalier: 'guard', 'porte-bannière': 'guard', 'écuyer': 'guard',
  chapelain: 'priest', sacristain: 'priest', 'pèlerine': 'priest', sonneur: 'priest', seigneur: 'merchant', dame: 'merchant', intendant: 'scholar', forgeron: 'smith', 'maître mineur': 'smith', piqueur: 'smith' };

export const ghostsOf = (s) => { const w = worldOf(s); return w.gh || (w.gh = { n: 1, g: [], a: [], p: [] }); };
export const liveGhosts = (s) => s.ght || (s.ght = new Map()); // case de PNJ -> fiche, pour le rendu et le combat (non sauvegardé)
export const isGhost = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.GHOST);
export const ghostById = (s, id) => ghostsOf(s).g.find((r) => r[G.ID] === id) || null;
const night = (s, k = 0) => s.minute >= (21 - k) * 60 || s.minute < (5 + k) * 60; // k : heures de plus, soir et matin, dans un pays corrompu
const inTown = (x, y) => SETTLEMENTS.some((t) => t.r > 0 && Math.hypot(t.x - x, t.y - y) <= t.r + 3);
const flags = (s, i) => getNpc(s, i, N).bitFlags;
export const seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0; // graine des curiosités (biome_feat), donc des ruines
export const ruinGhostOf = (s, r) => { const k = r[G.KEY]; if (!k) return null; const c = k.lastIndexOf(':'), p = ruinById(seedOf(s), k.slice(0, c)); return p ? { past: p, spec: p.ghosts[+k.slice(c + 1)] } : null; };

function add(s, rec) {
  const gh = ghostsOf(s); rec[G.ID] = gh.n++; gh.g.push(rec);
  if (gh.g.length > GH.MAX) { // trop de morts sans repos : les âmes oubliées de tous s'effacent d'abord, puis la plus vieille
    let j = gh.g.findIndex((r) => r[G.SLOT] < 0 && r[G.MOOD] !== MOOD.MURDER && !(r[G.BITS] & (BIT.KNOWN | BIT.LINE | BIT.BYHERO)));
    if (j < 0) j = gh.g.findIndex((r) => r[G.SLOT] < 0); if (j >= 0) gh.g.splice(j, 1);
  }
  return rec;
}

// Un mort de la partie : devient-il un fantôme ? (écoute des événements, installée par sim_core.installSim)
function onDeath(s, e) {
  const i = e.idx, n = getNpc(s, i, D), f = n.bitFlags; if (f & (FL.BEAST | FL.GHOST) || (n.ageLife & 7) < 2) return null;
  const by = e.by ?? -1; if (by >= 0 && by < s.npcCount && flags(s, by) & FL.GHOST) return null; // tué par un mort : le lieu l'a pris
  const killer = by >= 0 && by < s.npcCount && !(flags(s, by) & FL.BEAST), beast = (by >= 0 && !killer) || e.cause === 'wild';
  if (!(by >= 0 || beast || e.why === 'bleed' || e.why === 'cold')) return null; // mort de faim, de maladie, de vieillesse : il repose
  const line = i === s.playerIdx || (s.settings && s.settings.dead && s.settings.dead.i === i), hero = by >= 0 && by === s.playerIdx && !line;
  let kind = K.LOST, need = NEED.BURY, bits = (beast ? BIT.BEAST : 0) | (e.why === 'cold' ? BIT.COLD : 0);
  if (line) { if (!killer || by === i) return null; kind = K.REVENANT; need = NEED.AVENGE; bits |= BIT.LINE; } // l'ancêtre : vengé, ou rien
  else if (killer && !(f & FL.HOSTILE) && e.cause !== 'war' && !foes.enemy(s, by, i)) { kind = K.REVENANT; need = hero ? NEED.ATONE : NEED.AVENGE; if (hero) bits |= BIT.BYHERO; } // un innocent tué
  else if (inTown(realX(n.gridX), n.gridY)) return null; // enterré par les fossoyeurs du bourg
  return add(s, [0, kind, realX(n.gridX), n.gridY, -1, i, s.day, by, need, ST.CORPSE, hero ? 20 : 0, 0, bits, '', npcMood(s, i)]); // fidèle au caractère du vivant
}

export function ghostTap(s, evs) {
  const L = liveGhosts(s);
  for (const e of evs) {
    if ((e.t === 'death' || e.t === 'down') && L.has(e.idx)) { const r = L.get(e.idx); if (moodOfRec(s, r) === MOOD.MURDER) appease(s, r, 'slain'); else banish(s, r, e.by ?? -1); continue; } // vaincu : un meurtrier est brisé, les autres chassés sept nuits
    if (e.t === 'death' && !ghostsOf(s).g.some((r) => r[G.SRC] === e.idx)) onDeath(s, e);
  }
}

function poolSlot(s, rec, spec) {
  const gh = ghostsOf(s), L = liveGhosts(s), job = (spec && JOB[spec.role]) || 'farmer', free = gh.p.filter((i) => !L.has(i) && !(flags(s, i) & (FL.ALIVE | FL.DEAD)));
  let i = free.find((q) => s.ext[q] && s.ext[q].job === job) ?? -1;
  if (i < 0 && gh.p.length < GH.POOL) {
    const lvl = rec[G.KIND] === K.WARDEN ? 6 : 4;
    i = dispatchIntent(s, { type: 'spawn', npc: { faction: 1, level: lvl, hp: 50 + lvl * 8, maxHp: 50 + lvl * 8, gridX: rec[G.X], gridY: rec[G.Y], ageLife: 3 } });
    if (i < 0) return -1;
    setNpc(s, i, { bitFlags: 0 }); gh.p.push(i); s.ext[i] = { job, sex: spec ? spec.sx : 0, ghost: 1, inv: {}, gear: { weapon: rec[G.KIND] === K.WARDEN ? 'spear_bronze' : 'fists', armor: null }, perks: [], traits: [] }; // case à lui : ni vivante ni morte hors de ses apparitions
  }
  if (i < 0) i = free[0] ?? -1;
  return i;
}

function manifest(s, rec) {
  const rg = rec[G.SRC] < 0 ? ruinGhostOf(s, rec) : null, i = rec[G.SRC] >= 0 ? rec[G.SRC] : poolSlot(s, rec, rg && rg.spec);
  if (i < 0) return false;
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.ALIVE | FL.DEAD)) return false; // corps encore là, ou case reprise
  setNpc(s, i, { gridX: rec[G.X], gridY: rec[G.Y], bitFlags: (n.bitFlags & ~OFF) | FL.GHOST, hp: n.maxHp, hunger: 0, thirst: 0, cold: 0, fatigue: 0, stateTimer: 0, actionAnim: 0 });
  const e = s.ext[i] || (s.ext[i] = {}); for (const k of STRIP) delete e[k]; e.ghost = 1; if (rg && rg.spec) e.sex = rg.spec.sx; // case de réserve reprise : elle prend le sexe du mort
  rec[G.SLOT] = i; liveGhosts(s).set(i, rec);
  s.events.push({ t: 'ghost_rise', id: rec[G.ID], idx: i, x: rec[G.X], y: rec[G.Y], kind: rec[G.KIND], first: !(rec[G.BITS] & BIT.SEEN), tick: s.tick });
  rec[G.BITS] |= BIT.SEEN; return true;
}

function vanish(s, rec, park = true) {
  const i = rec[G.SLOT]; if (i < 0) return;
  if (s.combat && s.combat.slots && s.combat.slots.includes(i)) return; // on ne se dissipe pas au milieu d'un combat
  liveGhosts(s).delete(i); rec[G.SLOT] = -1;
  const n = getNpc(s, i, N); setNpc(s, i, park ? { bitFlags: n.bitFlags & ~OFF, gridX: 0, gridY: 0, faction: 1 } : { bitFlags: n.bitFlags & ~OFF });
  s.events.push({ t: 'ghost_fade', id: rec[G.ID], idx: i, tick: s.tick });
}

export function banish(s, rec, by = -1) {
  rec[G.ST] = ST.BANISHED; rec[G.UNTIL] = s.day + GH.BANISH; rec[G.WRATH] = 0;
  const i = rec[G.SLOT]; if (i >= 0) { liveGhosts(s).delete(i); rec[G.SLOT] = -1; const n = getNpc(s, i, N); setNpc(s, i, { bitFlags: n.bitFlags & ~OFF, gridX: 0, gridY: 0, faction: 1, hp: n.maxHp }); const cb = s.combat; if (cb && cb.down) delete cb.down[i]; if (cb && cb.downBy) delete cb.downBy[i]; }
  s.events.push({ t: 'ghost_banish', id: rec[G.ID], idx: i, by, x: rec[G.X], y: rec[G.Y], tick: s.tick });
}

// Apaisé pour de bon : how = 'bury' | 'pray' | 'avenge' | 'atone'. Ruines : la clé rejoint s.w.gh.a, il ne reviendra plus.
export function appease(s, rec, how) {
  const gh = ghostsOf(s), j = gh.g.indexOf(rec); if (j < 0) return false;
  if (rec[G.SLOT] >= 0) { const i = rec[G.SLOT]; liveGhosts(s).delete(i); rec[G.SLOT] = -1; const n = getNpc(s, i, N); setNpc(s, i, { bitFlags: n.bitFlags & ~OFF, gridX: 0, gridY: 0, faction: 1 }); }
  gh.g.splice(j, 1); if (rec[G.KEY]) gh.a.push(rec[G.KEY]);
  if (rec[G.SRC] >= 0 && rec[G.ST] === ST.CORPSE) { const n = getNpc(s, rec[G.SRC], N); if (n.bitFlags & FL.DEAD) setNpc(s, rec[G.SRC], { bitFlags: n.bitFlags & ~(FL.DEAD | FL.CARCASS), gridX: 0, gridY: 0 }); } // le corps est en terre
  if (s.playerIdx >= 0) { const p = getNpc(s, s.playerIdx, P); setNpc(s, s.playerIdx, { moral: Math.min(255, p.moral + 12) }); }
  s.events.push({ t: 'ghost_rest', id: rec[G.ID], how, key: rec[G.KEY], src: rec[G.SRC], kind: rec[G.KIND], bits: rec[G.BITS], x: rec[G.X], y: rec[G.Y], tick: s.tick });
  return true;
}

export const cacheTaken = (s, ruinId) => ghostsOf(s).a.includes(ruinId + ':c');
export function lootRuin(s, past) { // fouiller sous les dalles : une fois par ruine ; ses morts non apaisés le savent
  const gh = ghostsOf(s); if (cacheTaken(s, past.id)) return null;
  gh.a.push(past.id + ':c'); for (const r of gh.g) if (r[G.KEY].startsWith(past.id + ':')) r[G.BITS] |= BIT.LOOTED;
  return past.cache.items;
}

function syncRuins(s, p) { // morts des ruines proches chargés, ceux des ruines lointaines oubliés tant qu'on n'a rien changé
  const gh = ghostsOf(s), seed = seedOf(s);
  for (let j = gh.g.length - 1; j >= 0; j--) { const r = gh.g[j]; if (r[G.KEY] && r[G.SLOT] < 0 && !(r[G.BITS] & ~BIT.SEEN) && r[G.ST] === ST.HAUNT && Math.hypot(r[G.X] - p.gridX, r[G.Y] - p.gridY) > GH.DROP) gh.g.splice(j, 1); }
  for (const past of ruinsNear(seed, p.gridX, p.gridY, GH.WAKE)) past.ghosts.forEach((g, k) => {
    const key = past.id + ':' + k; if (gh.a.includes(key) || gh.g.some((r) => r[G.KEY] === key)) return;
    add(s, [0, g.kind, g.at[0], g.at[1], -1, -1, 0, -1, g.need, ST.HAUNT, 0, 0, cacheTaken(s, past.id) ? BIT.LOOTED : 0, key, g.mood]);
  });
}

// Humeur de la fiche (anciennes sauvegardes sans humeur : relue sur le vivant ou sur l'histoire de la ruine).
export function moodOfRec(s, rec) {
  if (rec[G.MOOD] == null) { const rg = rec[G.SRC] < 0 ? ruinGhostOf(s, rec) : null; rec[G.MOOD] = rg ? rg.spec.mood ?? MOOD.COLD : rec[G.SRC] >= 0 ? npcMood(s, rec[G.SRC]) : MOOD.COLD; }
  return rec[G.MOOD];
}
export const reachOf = (s, rec) => { const r = REACH[moodOfRec(s, rec)]; return rec[G.NEED] === NEED.ATONE && rec[G.WRATH] >= GH.WRATH ? Math.max(r, 8) : r; }; // la colère contre son meurtrier l'étire
function hostile(s, rec, a) { // contre qui se dresse-t-il ? a = distance du héros à ses os. Jamais contre l'héritier qu'il veut voir venger
  const m = moodOfRec(s, rec), r = reachOf(s, rec); if (rec[G.BITS] & BIT.LINE || a > r) return false; // hors de son périmètre, il ne peut rien
  if (rec[G.NEED] === NEED.ATONE && rec[G.WRATH] >= GH.WRATH) return true; // sa colère contre son meurtrier
  if (m === MOOD.MURDER) return true; // il tue qui entre chez lui
  if (m === MOOD.KIND) return false;
  if (rec[G.KIND] === K.WARDEN) return a <= 5; // la garnison défend encore ses murs
  return rec[G.KIND] === K.REVENANT && !!(rec[G.BITS] & BIT.LOOTED); // on a pris ce qu'ils avaient caché
}

// Un pas par minute de jeu (sim_core.simTick) : lever, faire apparaître la nuit près du héros, dissiper à l'aube, colère, justice.
export function stepGhosts(s, clk) {
  if (!clk || s.playerIdx < 0) return 0;
  const gh = ghostsOf(s), p = getNpc(s, s.playerIdx, P), nt = night(s, lawOf(s, s.playerIdx).dusk);
  if (s.minute % 10 === 0 || clk === 2 || !SEEN.has(s)) SEEN.set(s, sightOf(s, s.playerIdx)); // regard du héros sur l'invisible
  const sight = SEEN.get(s);
  if (s.minute % 10 === 0 || clk === 2) syncRuins(s, p);
  let on = 0, cd = 99, chill = null;
  for (const rec of gh.g.slice()) {
    const src = rec[G.SRC];
    if (rec[G.ST] === ST.CORPSE && (src < 0 || !(flags(s, src) & FL.DEAD) || s.day >= rec[G.DAY] + GH.CORPSE + 1)) rec[G.ST] = ST.HAUNT; // le corps a disparu : l'âme reste
    if (rec[G.ST] === ST.BANISHED && s.day >= rec[G.UNTIL]) rec[G.ST] = ST.HAUNT;
    if (rec[G.NEED] === NEED.AVENGE && rec[G.BY] >= 0 && !(flags(s, rec[G.BY]) & FL.ALIVE) && !(s.combat && s.combat.slots.includes(rec[G.SLOT]))) { appease(s, rec, 'avenge'); continue; } // son meurtrier est mort
    if (clk === 2) { rec[G.WRATH] = Math.max(0, rec[G.WRATH] - 20); if (src >= 0 && !(rec[G.BITS] & (BIT.KNOWN | BIT.LINE | BIT.BYHERO)) && s.day - rec[G.DAY] > GH.FADE && rec[G.SLOT] < 0 && moodOfRec(s, rec) !== MOOD.MURDER) { gh.g.splice(gh.g.indexOf(rec), 1); continue; } }
    const d = Math.hypot(rec[G.X] - p.gridX, rec[G.Y] - p.gridY), want = rec[G.ST] === ST.HAUNT && nt && d <= GH.NEAR;
    if (!want) { if (rec[G.SLOT] >= 0 && (!nt || d > GH.NEAR + 4 || rec[G.ST] !== ST.HAUNT)) vanish(s, rec); continue; }
    if (rec[G.SLOT] < 0 && !manifest(s, rec)) continue;
    on++;
    const i = rec[G.SLOT], n = getNpc(s, i, N), fight = s.combat && s.combat.slots && s.combat.slots.includes(i), m = moodOfRec(s, rec);
    if (rec[G.NEED] === NEED.ATONE && d <= 12) rec[G.WRATH] = Math.min(100, rec[G.WRATH] + 1); // sa colère monte tant que son meurtrier reste là
    const r = reachOf(s, rec), hot = hostile(s, rec, d), vex = !hot && m === MOOD.MEAN && d <= r; // vex : il vient nuire sans tuer
    if (fight && d > r + 3) setNpc(s, i, { bitFlags: n.bitFlags & ~(FL.ALIVE | FL.HOSTILE | FL.COMBAT), faction: 1 }); // sorti de son périmètre : il lâche prise
    else if (hot && !(n.bitFlags & FL.ALIVE)) setNpc(s, i, { bitFlags: n.bitFlags | FL.ALIVE | FL.HOSTILE, faction: 2 });
    else if (!hot && n.bitFlags & FL.ALIVE && !fight) setNpc(s, i, { bitFlags: n.bitFlags & ~(FL.ALIVE | FL.HOSTILE), faction: 1 });
    const q = getNpc(s, i, N);
    if (hot || vex || q.bitFlags & FL.ALIVE) { // il glisse vers le héros à travers les murs, sans quitter son périmètre
      const glide = !fight && Math.max(Math.abs(p.gridX - q.gridX), Math.abs(p.gridY - q.gridY)) > (vex ? 2 : 1);
      const at = fight ? [q.gridX, q.gridY] : leash(rec[G.X], rec[G.Y], r, q.gridX + (glide ? Math.sign(p.gridX - q.gridX) : 0), q.gridY + (glide ? Math.sign(p.gridY - q.gridY) : 0));
      setNpc(s, i, { hunger: 0, thirst: 0, cold: 0, fatigue: 0, bitFlags: q.bitFlags & ~(FL.ASLEEP | FL.FLEE), gridX: at[0], gridY: at[1] });
    }
    else if (s.minute % 4 === 0) { // il erre autour de ses os
      const h = hash2D(rec[G.ID], s.minute >> 2, 0x6057) >>> 0, [x, y] = leash(rec[G.X], rec[G.Y], r, rec[G.X] + (h % 7) - 3, rec[G.Y] + ((h >>> 4) % 7) - 3);
      if (!s.blocked || !s.blocked(x, y)) setNpc(s, i, { gridX: x, gridY: y });
    }
    const e = s.ext[i] || (s.ext[i] = {}); e.gv = shows(m, hot, d <= r, sight); // 2 il se montre, 1 discerné, 0 invisible
    if (d <= r && (e.gv === 2 || sight >= SIGHT.SENSE) && d < cd) { cd = d; chill = rec; }
  }
  if (chill && s.minute % 10 === 0) { // un frisson, pas plus, même entouré : le malveillant épuise, le bienveillant rassure
    const m = moodOfRec(s, chill), dm = m >= MOOD.MEAN ? -4 : m === MOOD.KIND ? 1 : -1;
    setNpc(s, s.playerIdx, { moral: Math.max(0, Math.min(255, p.moral + dm)), fatigue: Math.min(255, p.fatigue + (m === MOOD.MEAN ? 3 : 0)) });
    s.events.push({ t: 'ghost_chill', id: chill[G.ID], idx: chill[G.SLOT], mood: m, seen: (s.ext[chill[G.SLOT]] || {}).gv | 0, tick: s.tick });
  }
  return on;
}

// Coup porté à un fantôme : l'argent, l'astracier et le feu mordent ; l'acier ordinaire à peine ; les poings jamais. Une relique aide.
export function ghostHit(s, a, t, dmg) {
  if (!(flags(s, t) & FL.GHOST) || flags(s, a) & FL.GHOST) return dmg;
  const e = s.ext[a] || {}, w = (e.gear && e.gear.weapon) || 'fists', m = WEAPON_MATRIX[w];
  if (/torch|fire/.test(w) || (m && (m.mat === 'silver' || m.mat === 'starsteel'))) return dmg;
  if (!m || m.base === 'fists') return 0;
  return Math.max(1, Math.round(dmg * (e.inv && e.inv.relic > 0 ? 0.6 : 0.3)));
}
