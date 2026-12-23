// www/src/ambition_mayor.js — Ce que veut chaque maire, et ce qu'il en fait (pur, 0 DOM/Three ; aléa : hachage). Le maire n'est pas
// un rouage : selon son tempérament et ce que vit son bourg, il veut l'agrandir, en chasser les indésirables, acheter la paix aux
// brigands quand aucune garnison ne le protège, tenir tête au roi quand la colère gronde (sa caisse ne verse plus la dîme : realm.js
// lit defiantTowns), ou servir le roi (il envoie de l'or au trésor à sec). Ses actes sont vrais : la caisse du bourg paie (jamais sous
// sa réserve), la bande touche son tribut et va rôder ailleurs (registre des causes), l'indésirable part vivre dans un autre bourg.
// Sauvegardé : R.ma = { bourg: [dessein, jour du dernier acte] } dans s.w.rk (quelques octets par bourg).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, chronicle } from './crown.js';
import { townOf } from './economy.js';
import { traitsOf } from './hero_traits.js';
import { tradeOf } from './livelihood.js';
import { mayorOf, MAYOR } from './mayor.js';
import { petition } from './crown_rule.js';
import { isRoyal } from './royals.js';
import { groupsOf, setState, note } from './causes.js';
import { inView, relocate } from './cause_acts.js';
import { viewOf, stanceOf } from './band_view.js';
import { openSite } from './build_world.js'; import { townWay } from './way_town.js'; // le chantier, le chemin que la caisse ouvre

const FL = MATH_CAPS.FLAGS, N = {};
export const MAYOR_AIM = Object.freeze(['grow', 'expel', 'yield', 'rebel', 'loyal']);
export const MAYOR_AIM_FR = Object.freeze({ grow: 'agrandir son bourg', expel: 'chasser les indésirables', yield: 'acheter la paix aux brigands', rebel: 'tenir tête au roi', loyal: 'servir le roi' });
// every : jours entre deux actes ; tribute : tribut versé à la bande ; reach : cases du bourg au camp ; ire : colère qui fait un maire
// rebelle ; gift : part de la caisse (au-dessus de deux réserves) envoyée au roi ; build : cuivres d'un chantier ; planks : planches
// achetées quand il ne manque rien ; hamlet : cases jusqu'aux hameaux dont le maire se soucie.
export const MAIM = Object.freeze({ every: 5, tribute: 12, food: 3, reach: 80, ire: 40, gift: 0.1, build: 15, planks: 3, shame: 3, hamlet: 160 });
const YIELD = ['gentle', 'wary', 'thrifty', 'dreamy', 'jovial'], REBEL = ['proud', 'hot', 'bold', 'grim'], LOYAL = ['loyal', 'pious', 'stoic'], HARD = ['grim', 'wary', 'proud', 'thrifty'];
const towns = () => SETTLEMENTS.filter((T) => T.r > 0 && T.kind !== 'cross' && T.id !== CROWN.seat);

function bandNear(s, T) { // la bande (ou la pègre) qui menace le bourg, hors de la vue du héros
  const C = s.w && s.w.cz; if (!C) return null; let best = null, bd = MAIM.reach;
  for (const g of groupsOf(s).G.values()) { const r = C.g[g.id]; if (!r || !['band', 'camp'].includes(r.k) || !g.n || g.near || inView(s, g.x, g.y)) continue; const d = Math.hypot(T.x - g.x, T.y - g.y) - T.r; if (d < bd) { bd = d; best = { g, r }; } }
  return best;
}

// Le dessein du maire du bourg id aujourd'hui ('' sans maire). ctx = { threats, held } (realm.js).
export function mayorAim(s, R, id, ctx = {}) {
  const m = mayorOf(s, id); if (m < 0) return '';
  const t = traitsOf(s, m).temper.k, u = R.ur && R.ur[id], held = !!(ctx.held && ctx.held[id]);
  if ((ctx.threats && ctx.threats[id]) && !held && YIELD.includes(t)) return 'yield';
  if (u && u[0] >= MAIM.ire && REBEL.includes(t)) return 'rebel';
  if (LOYAL.includes(t)) return 'loyal';
  if (HARD.includes(t) || (hash2D(m, 0x3a, 7) >>> 0) % 4 === 0) return 'expel';
  return 'grow';
}

// Les bourgs dont le maire refuse la dîme au roi (realm.js : comme une grève).
export function defiantTowns(s, R) { const out = {}; for (const id in R.ma || {}) if (R.ma[id][0] === 3) out[id] = 1; return out; }

function tribute(s, R, T, t) { // acheter la paix : la caisse paie, la bande va rôder ailleurs
  const b = bandNear(s, T), floor = MAYOR.keep * t.pop; if (!b || t.c < floor + MAIM.tribute) return '';
  t.c -= MAIM.tribute; b.r.c = (b.r.c | 0) + MAIM.tribute; b.r.f = (b.r.f | 0) + MAIM.food;
  if (b.r.st === 'racket' && b.r.t && b.r.t[1] === T.id) setState(s, b.g.id, 'roam', null);
  const u = R.ur[T.id]; if (u) u[0] = Math.min(100, u[0] + MAIM.shame); // le bourg a honte de son maire
  note(s, 'tribute', b.g.id, { town: T.id }); chronicle(s, R, 'tribute', T.id); return 'yield';
}

function expel(s, R, T) { // chasser : un ami des brigands, ou un mendiant, part vivre ailleurs
  const m = mayorOf(s, T.id), O = towns().filter((o) => o.id !== T.id); if (!O.length) return '';
  let who = -1;
  for (let i = 0; i < s.npcCount && who < 0; i++) {
    const e = s.ext[i]; if (!e || e.town !== T.id || i === m || e.site !== undefined || e.follow || isRoyal(s, i)) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.PLAYER | FL.MARRIED)) !== (FL.ALIVE | FL.CIVIL) || (n.ageLife & 7) < 3 || inView(s, n.gridX, n.gridY)) continue;
    const st = stanceOf(viewOf(s, i)); if (st === 'join' || st === 'friend' || (tradeOf(s, i) === 'beggar' && !e.house)) who = i;
  }
  if (who < 0) return '';
  const to = O.reduce((a, o) => (Math.hypot(o.x - T.x, o.y - T.y) < Math.hypot(a.x - T.x, a.y - T.y) ? o : a)), at = [Math.round(to.x), Math.round(to.y) + 1], e = s.ext[who];
  for (const k of ['house', 'wf']) delete e[k];
  e.nat ??= e.town ?? -1; Object.assign(e, { town: to.id, home: at, work: at, hearth: at }); relocate(s, [who], at[0], at[1]);
  chronicle(s, R, 'expel', T.id); return 'expel';
}

function grow(s, R, T, t) { // agrandir : la caisse paie un chantier (ce qui manque au bourg, sinon au hameau voisin), des planches s'il ne manque rien ; sans le sou, le maire demande au roi
  if (t.c > MAYOR.keep * t.pop * 2 + MAIM.build) {
    t.c -= MAIM.build; const near = SETTLEMENTS.filter((o) => o.kind === 'hamlet' && Math.hypot(o.x - T.x, o.y - T.y) < MAIM.hamlet).sort((a, b) => Math.hypot(a.x - T.x, a.y - T.y) - Math.hypot(b.x - T.x, b.y - T.y));
    if (![T, ...near].some((o) => openSite(s, o.id))) { if (townWay(s, T.id, MAIM.build + t.c - MAYOR.keep * t.pop * 2)) t.c += MAIM.build; else if (t.g[2] !== undefined) t.g[2] += MAIM.planks; } // rien à bâtir : un sentier, un parvis, une rue empierrée (way_town.js)
    chronicle(s, R, 'town_grow', T.id); return 'grow';
  }
  return petition(s, R, T.id, 2, mayorOf(s, T.id)) ? 'grow' : '';
}

function loyal(s, R, T, t, cost) { // servir : le trésor est à sec, la caisse du bourg l'aide
  if (R.k < 0 || R.c >= cost * CROWN.reserve) return '';
  const g = Math.floor(Math.max(0, t.c - MAYOR.keep * t.pop * 2) * MAIM.gift); if (g < 1) return '';
  t.c -= g; R.c += g; chronicle(s, R, 'loyal_gift', T.id); return 'loyal';
}

// Un jour de royaume (kingdom.js) : chaque maire suit son dessein. -> { bourg: ce qu'il a fait }.
export function mayorAimsDay(s, R, ctx) {
  const M = R.ma || (R.ma = {}), out = {}, cost = Math.max(1, ctx.cost | 0);
  for (const T of towns()) {
    const a = mayorAim(s, R, T.id, ctx), t = townOf(s, T.id); if (!a || !t) { delete M[T.id]; continue; }
    const k = MAYOR_AIM.indexOf(a), o = M[T.id];
    if (!o || o[0] !== k) { M[T.id] = [k, s.day - MAIM.every]; if (a === 'rebel') chronicle(s, R, 'defy', T.id); }
    if (s.day - M[T.id][1] < MAIM.every) continue;
    const did = a === 'yield' ? tribute(s, R, T, t) : a === 'expel' ? expel(s, R, T) : a === 'grow' ? grow(s, R, T, t) : a === 'loyal' ? loyal(s, R, T, t, cost) : '';
    if (did) { M[T.id][1] = s.day; out[T.id] = did; }
  }
  return out;
}
