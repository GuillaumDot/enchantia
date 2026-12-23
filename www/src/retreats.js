// www/src/retreats.js — Ceux qui vivent à l'écart pour une raison (pur, 0 DOM/Three ; aléa = graine) : le mage ermite s'exerce là où
// personne ne vient (calme, pays rude), progresse jour après jour de silence, change de retraite quand on le dérange trop, vit de racines
// et troque ses simples contre du pain ; les chasseurs campent là où passe le gibier, le chassent pour de bon, vendent la viande au bourg
// et lèvent le camp (pour s'établir au bourg) quand il n'y en a plus ; le serpent géant hante l'étang d'un marais où les bêtes viennent
// boire. seedRetreats place, une fois par partie, ceux que le pays appelle et qui n'y sont pas encore (le serpent, un ermite).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { sampleBiome, BIOME } from './biome.js';
import { townOf, goodPrice } from './economy.js';
import { generateUniqueNpcProfile } from './progression.js';
import { outfitNpc } from './outfit.js'; // l'ermite arrive vêtu de son état, comme ceux du peuplement
import { registry, setState, note, CAUSE } from './causes.js';
import { openDens, gameNear, stockNear, quiet, wildness, forage, townNear, densOf, HABITAT } from './habitat.js';
import { bring, relocate, slay, inView } from './cause_acts.js';
import { MEAT } from './food_chain.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, MARSH = [BIOME.MARSH, BIOME.BOG];
export const RETREAT = Object.freeze({ train: 12, cap: 20, calm: 20, quit: 3, hunt: 50, unit: 40, empty: 5, meal: 1 / 3 });

function spot(s, sp, x, y, taken, ok) { // la meilleure retraite : la plus calme et la plus rude, loin des autres groupes
  let best = null, bv = 0;
  for (const c of openDens(s, sp, x, y, 260, taken, HABITAT.pack)) { if (ok && !ok(c)) continue; const v = quiet(c.x, c.y) + 40 * wildness(s.seed, c.x, c.y); if (v > bv) { bv = v; best = c; } }
  return best;
}

// Une fois par partie (installCauses) : le serpent géant et un mage ermite, s'il n'y en a pas déjà. Retourne le nombre d'êtres placés.
export function seedRetreats(s, I) {
  const C = registry(s), taken = [...I.G.values()].map((g) => [g.x, g.y]), sx = s.start ? s.start.x : 0, sy = s.start ? s.start.y : 0; let k = 0;
  const has = (f) => Object.values(C.g).some(f);
  if (!has((r) => r.k === 'apex' && r.sp === 'eel')) { // il lui faut un étang de marais, au calme, où les bêtes viennent boire
    const c = spot(s, 'eel', sx, sy, taken, (o) => MARSH.includes(sampleBiome(s.seed, o.x, o.y, O).b) && quiet(o.x, o.y) >= 16 && gameNear(I, o.x, o.y, 45, -1).n + stockNear(I, o.x, o.y, 45, true).length >= 2);
    const id = C.n, i = c ? bring(s, c.x, c.y, { faction: 3, bitFlags: FL.BEAST, beastVar: 2, stage: 1, hp: 300, maxHp: 300, level: 12, hunger: 120 }, { kind: 'eel', boss: 1, den: [c.x, c.y], home: [c.x, c.y], grp: id, lead: -1 }) : -1;
    if (i >= 0) { C.n++; C.g[id] = { k: 'apex', sp: 'eel', st: 'den', d: s.day, p: [c.x, c.y] }; taken.push([c.x, c.y]); k++; }
  }
  if (!has((r) => r.k === 'hermit' && !r.site)) { // le mage qui cherche la paix pour s'exercer : le coin le plus inaccessible du pays
    const c = spot(s, 'mage', sx, sy, taken, (o) => quiet(o.x, o.y) >= 30);
    const id = C.n, i = c ? bring(s, c.x, c.y, { faction: 1, bitFlags: FL.CIVIL, level: 8, copper: 4 }, { hermit: 1, cls: 3, grp: id, lead: -1, den: [c.x, c.y], home: [c.x, c.y], hearth: [c.x, c.y], work: [c.x, c.y] }) : -1;
    if (i >= 0) { generateUniqueNpcProfile(s, i); Object.assign(s.ext[i], { hermit: 1, cls: 3, grp: id, lead: -1, den: [c.x, c.y], home: [c.x, c.y], hearth: [c.x, c.y], work: [c.x, c.y] }); setNpc(s, i, { primaryDisc: 3 }); outfitNpc(s, i); C.n++; C.g[id] = { k: 'hermit', st: 'train', d: s.day, q: 0, f: 6, p: [c.x, c.y] }; k++; }
  }
  return k;
}

// Une heure : les repas des chasseurs et des ermites, pris sur leurs propres vivres.
export function stepRetreatsHour(s, I, R, hour) {
  if (hour !== 7 && hour !== 12 && hour !== 19) return 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || (r.k !== 'camp' && r.k !== 'hermit')) continue;
    for (const i of g.ids) { const n = getNpc(s, i, N); if (n.hunger >= 40 && r.f >= RETREAT.meal) { r.f = Math.round((r.f - RETREAT.meal) * 10) / 10; setNpc(s, i, { hunger: Math.max(0, n.hunger - 70) }); } }
  }
  return 1;
}

function sell(s, g, r, units) { // la viande en trop part au bourg le plus proche, payée sur sa caisse
  const T = (townNear(g.x, g.y, null) || {}).T, t = T && townOf(s, T.id); if (!t || units < 1) return;
  const p = goodPrice(s, T.id, 2) * 0.8, paid = Math.min(Math.max(0, t.c), units * p); t.g[2] += units; t.c -= paid; r.c = (r.c | 0) + Math.floor(paid);
  for (const i of g.ids) setNpc(s, i, { copper: getNpc(s, i, N).copper + Math.floor(paid / g.n / 2) });
}

function camp(s, I, R, g, r) {
  const q = gameNear(I, g.x, g.y, RETREAT.hunt, -1).list.find((o) => o.n > 1 && !inView(s, o.x, o.y));
  if (q && r.f < g.n * 3 && (hash2D(g.id, s.day, s.seed ^ 0x4a7e) >>> 0) % 2 === 0) { // on ne chasse que ce qu'il faut pour vivre // une bête abattue (jamais la dernière d'une harde)
    const v = slay.prey(s, q.ids).pop(); slay(s, v, 'hunter', g.id, true); q.ids = q.ids.filter((i) => i !== v); q.n--;
    r.f = Math.round((r.f + (MEAT[q.sp] | 0) / RETREAT.unit) * 10) / 10; r.h = 0; setState(s, g.id, 'hunt', ['g', q.id]); note(s, 'kill', g.id, { prey: q.sp, of: q.id });
    if (r.f > g.n * 6) { const u = Math.floor(r.f - g.n * 6); r.f -= u; sell(s, g, r, u); }
  } else if (!q) r.h = (r.h | 0) + 1; else if (r.f >= g.n * 3) r.h = 0;
  if (r.h >= RETREAT.empty && !g.near) { // plus de gibier : ils s'établissent au bourg, comme chasseurs
    const T = (townNear(g.x, g.y, null) || {}).T; if (!T) return;
    for (const i of g.ids) {
      const e = s.ext[i]; for (const k of ['grp', 'den', 'lead', 'hearth']) delete e[k];
      const plaza = [Math.round(T.x), Math.round(T.y) + 1], a = (i % 8) * Math.PI / 4; e.nat ??= -1; Object.assign(e, { town: T.id, cls: 6, hearth: plaza, home: plaza, work: [Math.round(T.x + Math.cos(a) * (T.r + 7)), Math.round(T.y + Math.sin(a) * (T.r + 7))] });
    }
    relocate(s, g.ids, Math.round(T.x), Math.round(T.y) + 1); note(s, 'quit', g.id, { town: T.id }); return;
  }
  if (r.h >= 2) setState(s, g.id, 'starve');
}

function hermit(s, I, R, g, r) {
  const loud = (s.playerIdx >= 0 && inView(s, g.x, g.y, -12)) || densOf(I, R, ['band', 'hold', 'camp']).some((d) => Math.hypot(d[0] - g.x, d[1] - g.y) < 30) || quiet(g.x, g.y) < 12;
  if (loud) { r.q = 0; r.z = (r.z | 0) + 1; } else { r.q = (r.q | 0) + 1; r.z = 0; }
  if (r.q && r.q % RETREAT.train === 0) for (const i of g.ids) { const L = getNpc(s, i, N).level; if (L < RETREAT.cap) { setNpc(s, i, { level: L + 1 }); note(s, 'train', g.id, { level: L + 1 }); } } // des jours de silence : il progresse
  r.f = Math.round((r.f + forage(s.seed, g.x, g.y) * 0.8 * g.n) * 10) / 10; // racines, baies, champignons
  if (r.z >= RETREAT.quit && !g.near && g.id >= CAUSE.base) { // trop de passage : il cherche plus loin un coin plus tranquille
    const c = spot(s, 'mage', g.x, g.y, densOf(I, R, ['band', 'hold', 'pack', 'camp', 'hermit'], g.id), (o) => quiet(o.x, o.y) > quiet(g.x, g.y) + 6);
    if (c && relocate(s, g.ids, c.x, c.y)) { for (const i of g.ids) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y], hearth: [c.x, c.y], work: [c.x, c.y] }); r.z = 0; setState(s, g.id, 'roam'); note(s, 'move', g.id, { x: c.x, y: c.y }); return; }
  }
  if (r.f < g.n * 2) { // les vivres manquent : il descend troquer ses simples contre du pain
    const T = (townNear(g.x, g.y, (q) => townOf(s, q.id).g[1] > 4) || {}).T, t = T && townOf(s, T.id);
    if (t) { const q = Math.min(3 * g.n, Math.floor(t.g[1] / 2)); t.g[1] -= q; t.g[11] += q; r.f += q; setState(s, g.id, 'trade', ['t', T.id]); note(s, 'trade', g.id, { town: T.id }); return; }
  }
  setState(s, g.id, r.q ? 'train' : r.st === 'roam' && s.day - r.d < 1 ? 'roam' : 'vexed');
}

// Un jour : chasse et vente des camps, calme et exercice des ermites. Retourne le nombre de groupes traités.
export function stepRetreatsDay(s, I, R) {
  let k = 0;
  for (const g of [...I.G.values()]) {
    const r = R[g.id]; if (!r || !g.n) continue;
    if (r.k === 'camp') { camp(s, I, R, g, r); k++; } else if (r.k === 'hermit') { hermit(s, I, R, g, r); k++; }
  }
  return k;
}
