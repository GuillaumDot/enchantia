// www/src/carter.js — Le roulier : un métier, un habitant comme les autres (pur, 0 DOM/Three ; aléa = graine). Chaque attelage a son
// meneur (c.drv, index du PNJ ; -1 : personne), habitant du bourg qui arme la charrette (c.own). Il a faim, sommeil, froid, une bourse :
// needs.js, body.js et life.js le traitent comme tout le monde. Ses gages sortent de la bourse de la charrette (c.c), le soir ; trois
// soirs sans gages et il rend les guides au prochain bourg. Affamé, il tape dans son chargement. Sans lui, rien ne roule : s'il dort,
// se bat ou fuit, l'attelage attend ; s'il meurt ou s'en va, le cheval reste dans ses brancards et le bourg engage à l'aube une relève
// (un roulier sans attelage d'abord, sinon un bras des champs, contre une prime) qui gagne la charrette À PIED par les routes, une
// case par minute, et dort en chemin. Six aubes sans meneur : on dételle, la charrette devient une épave (caravan.js). Roulier dont
// l'attelage est perdu : il rentre chez lui à pied. Ce fichier dit aussi la force (forceOf) et ce que rend une minute d'effort sur une
// charrette enlisée (heave) : seules lectures du poids et de la force, relayées par heft.js quand il est là (cart_road.LINK.heft).
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { worldOf, transientOf } from './climate.js';
import { townOf } from './economy.js';
import { generateUniqueNpcProfile } from './progression.js';
import { outfitNpc } from './outfit.js';
import { NODE, roadLen, hopToward, roadShut, dragOf, bogEase, LINK, ROAD } from './cart_road.js';
import { lanePath } from './cart_lane.js';
import { rigKg } from './cart_load.js';
import { stepBivouac } from './cart_camp.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
export const CARTER = Object.freeze({ cls: 7, wage: 3, hire: 12, unpaid: 3, idle: 6, kg: 240, unit: 12, hungry: 150, aid: 40 }); // gages du soir, prime d'engagement, soirs sans gages avant de partir, aubes sans meneur avant de dételer, charrette à vide et poids d'une unité (kg), minutes qu'un passant donne
const STOCK = SETTLEMENTS.filter((t) => t.r > 0), BY_ID = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t]));
const FAM = ['Charron', 'Voiturin', 'Limonier', 'Bourrelier', 'Lecocher', 'Routier', 'Bâtier', 'Sellier'], FOOD = [1, 2, 3]; // pain, viande, poisson
const nearTown = (x, y) => { let T = null, bd = 1e9; for (const t of STOCK) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; T = t; } } return T; };
const cartOf = (s, id) => (worldOf(s).carts || []).find((c) => c.id === id) || null;
const walkers = (s) => worldOf(s).walk || (worldOf(s).walk = []);
const load = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };

// Force d'un être : homme 45 à 110 selon la forme, le niveau et le métier ; cheval de trait 140 ; affamé ou épuisé, bien moins.
export function forceOf(s, i) {
  if (LINK.heft) return LINK.heft.forceOf(s, i);
  if (!(i >= 0) || i >= s.npcCount) return 0;
  const n = getNpc(s, i, K), e = s.ext[i] || {}; if (!(n.bitFlags & FL.ALIVE)) return 0;
  if (n.bitFlags & FL.BEAST) return e.kind === 'horse' ? 110 + (e.lv || 2) * 15 : 60; // cheval de trait : 140 ; rosse 125 … percheron 185
  const trade = e.cls === 4 || e.cls === 5 || e.job === 'carter' ? 12 : 0; // forge, champs, route : le travail fait les bras
  return Math.round((30 + n.bodyFitness * 0.25 + n.level * 2 + trade) * (n.hunger > 190 ? 0.6 : 1) * (n.fatigue > 200 ? 0.6 : 1));
}
// Poids de l'attelage à arracher (kg) : la charrette et son chargement.
export const cartKg = (c) => rigKg(c); // chaque marchandise a son poids (cart_load.js)
// Une minute d'effort sur la charrette c enlisée dans `mud` de boue : `who` = ceux qui tirent et poussent (le cheval d'abord ; les
// aides comptent pour 85 %). Retourne les points d'ornière regagnés ; 0 = rien ne bouge (il faut du renfort, ou un sol plus sec).
export function heave(s, c, who, mud, k = 1) {
  const kg = cartKg(c), mu = dragOf(mud); let ratio = 0;
  if (LINK.heft) { const ef = LINK.heft.effort(s, who, kg, mu); ratio = ef.have / ef.need; } // heft.effort.ratio = besoin / force (1 = à la limite) : ici force / besoin
  else { who.forEach((i, j) => { ratio += forceOf(s, i) * (j ? 0.85 : 1); }); ratio /= kg * mu; }
  return ratio < ROAD.give ? 0 : Math.max(1, Math.round((ratio - 0.5) * 5 * k));
}

// Le meneur de la charrette c s'il est vivant et toujours à son poste (fiche chaude dans `out`), sinon null.
export function driverOf(s, c, out = N) {
  const i = c.drv; if (!(i >= 0) || i >= s.npcCount) return null;
  const n = getNpc(s, i, out), e = s.ext[i];
  return n.bitFlags & FL.ALIVE && e && e.cart === c.id && !e.follow ? n : null;
}

const keepHome = (e) => { if (e.h0 === undefined && e.job !== 'carter') e.h0 = e.home || null; }; // d'où il vient, s'il rentre un jour
function take(s, c, i) { // i prend les guides de c
  const e = s.ext[i]; keepHome(e);
  Object.assign(e, { job: 'carter', cls: CARTER.cls, cart: c.id, home: [c.cx, c.cy] }); delete e.walk; delete e.goal; delete e.work; delete e.wf;
  c.drv = i; c.idle = 0; c.due = 0; c.pd = s.day; delete c.rel;
  setNpc(s, i, { gridX: c.cx, gridY: c.cy });
  return i;
}

// Un roulier naît avec l'attelage (premier peuplement, vieille sauvegarde sans meneur) : habitant du bourg le plus proche.
export function bornCarter(s, c) {
  const T = BY_ID[c.own] || nearTown(c.cx, c.cy), h = hash2D(c.id, 0x5eed, s.seed) >>> 0; c.own = T ? T.id : -1; c.drv = -1;
  const i = dispatchIntent(s, { type: 'spawn', npc: { gridX: c.cx, gridY: c.cy, zone: 1, faction: 1, bitFlags: FL.CIVIL, copper: 12 + (h % 24) } });
  if (!(i >= 0)) return -1;
  const e = generateUniqueNpcProfile(s, i);
  setNpc(s, i, { primaryDisc: CARTER.cls, level: 2 + ((h >>> 5) % 5) });
  Object.assign(e, { sex: (h >>> 9) % 100 < 15 ? 1 : 0, fam: FAM[(h >>> 12) % FAM.length], town: c.own });
  take(s, c, i); outfitNpc(s, i); // sa tenue de métier (outfit.js) : un gourdin sous le siège, le gambeson
  return i;
}

function afoot(s, i, r, d, k, goal) { // i part à pied sur le réseau depuis la case k de la route r (goal : charrette à rejoindre, 0 = chez lui)
  const e = s.ext[i]; keepHome(e); e.cart = 0; e.walk = [r, d, k]; e.goal = goal; const L = lanePath(s, r, d, 1); e.home = [L[k * 2], L[k * 2 + 1]];
  if (!walkers(s).includes(i)) walkers(s).push(i);
}
function settle(s, i, n) { // rentré au bourg sans attelage : il redevient un habitant (npc_routine.js), roulier en attente d'un engagement
  const e = s.ext[i]; delete e.cart; delete e.walk; delete e.goal;
  e.home = e.h0 || (e.house ? [e.house[0], e.house[1]] : [n.gridX, n.gridY]); delete e.h0;
}
// Le meneur quitte la charrette c (elle est perdue, ou il n'est plus payé) : il rentre à pied. why : 'wreck' | 'unpaid'.
export function strand(s, c, why) {
  const n = driverOf(s, c, N), i = c.drv; c.drv = -1; c.idle = 0; reload(c);
  if (!n) return -1;
  afoot(s, i, c.r, c.d, c.k, 0); s.events.push({ t: 'carter_off', idx: i, id: c.id, why, x: c.cx, y: c.cy, tick: s.tick });
  return i;
}

// Une minute du meneur de c (appelé par caravan.stepCarts). Retourne 2 s'il mène, 1 s'il est là mais dort, se bat ou fuit, 0 s'il n'y a personne.
export function stepCarter(s, c, hour) {
  if (c.drv === undefined) bornCarter(s, c);
  const n = driverOf(s, c, N), i = c.drv;
  if (!n) { // mort, emmené, ou parti avec le héros : la charrette n'a plus de meneur
    if (i >= 0) { const e = s.ext[i]; if (e && e.cart === c.id) delete e.cart; c.drv = -1; c.idle = 0; s.events.push({ t: 'cart_lone', id: c.id, idx: i, x: c.cx, y: c.cy, tick: s.tick }); }
    return 0;
  }
  const f = n.bitFlags, e = s.ext[i];
  if (f & (FL.COMBAT | FL.FLEE | FL.PRISON) || c.fl !== undefined || (s.react && s.react[i] && s.react[i].act === 'hail')) return 1; // il a quitté son siège (c.fl : il a fui le héros, ou gît à côté, cart_heist.js), ou un brigand le hèle (hail_road.js) : l'attelage attend
  if (stepCarter.flag && stepCarter.flag(s, c)) return 1; // quelqu'un l'a arrêté : ils parlent à la portière (cart_flag.js)
  if (stepCarter.inn && stepCarter.inn(s, c, i, n, hour)) return 1; // la nuit à l'auberge du relais : soupe, lit, retour à l'aube (inn_stay.js)
  if (!c.cp && (n.gridX !== c.cx || n.gridY !== c.cy)) setNpc(s, i, { gridX: c.cx, gridY: c.cy }); // au bivouac (cart_camp.js), il est à sa place, au bois ou au feu
  e.home[0] = c.cp ? c.cp.x : c.cx; e.home[1] = c.cp ? c.cp.y : c.cy;
  if (hour >= 18 && c.pd !== s.day) { // les gages du soir, sur la bourse de la charrette
    const pay = Math.max(0, Math.min(CARTER.wage, Math.floor(c.c))); c.c -= pay; c.pd = s.day; c.due = pay < CARTER.wage ? (c.due | 0) + 1 : 0;
    if (pay) setNpc(s, i, { copper: n.copper + pay });
  }
  if (n.hunger > CARTER.hungry && !(f & FL.ASLEEP)) { const k = FOOD.find((q) => c.g[q] >= 1); if (k) { c.g[k] -= 1; if (!(c.g[k] > 0)) delete c.g[k]; setNpc(s, i, { hunger: Math.max(0, n.hunger - 70) }); s.events.push({ t: 'carter_eat', idx: i, id: c.id, k, tick: s.tick }); } } // le ventre creux, il tape dans le chargement
  if (c.due >= CARTER.unpaid && c.st === 1 && (c.k === 0 || c.k === roadLen(c.r) - 1)) { strand(s, c, 'unpaid'); return 0; }
  if (c.cp) return stepBivouac(s, c, i, n, hour); // il campe au bord de la route : 1 tant que le camp tient, 2 remonté sur son banc
  return f & FL.ASLEEP || c.rob !== undefined ? 1 : 2; // braqué (cart_jobs.js) : il ne bouge pas tant que le héros est là
}

// Un passant (autre attelage, héros et les siens) prête ses bras à la charrette enlisée `id` pour la minute qui vient.
export function lend(s, id, who) { const T = transientOf(s), A = T.aid || (T.aid = new Map()), L = A.get(id); if (L) { for (const i of who) if (!L.includes(i)) L.push(i); } else A.set(id, who.slice()); }
const reload = (c) => { for (const k in c.lt || {}) c.g[k] = (c.g[k] || 0) + c.lt[k]; delete c.lt; }; // les sacs jetés bas pour alléger (cart_jobs.js) remontent sur la charrette
export function freeCart(s, c, by) { reload(c); s.events.push({ t: 'cart_free', id: c.id, x: c.cx, y: c.cy, by, mins: c.bt | 0, drv: c.drv, tick: s.tick }); delete c.bog; delete c.bt; return true; }
// Une minute dans l'ornière : le sol rend un peu chaque heure, le roulier et son cheval tirent, les passants arrêtés poussent.
// fit : le meneur est à l'œuvre. Retourne true quand l'attelage est dégagé.
export function dig(s, c, mud, fit) {
  const A = s.wt && s.wt.aid, help = (A && A.get(c.id)) || []; if (A) A.delete(c.id);
  c.bt = (c.bt | 0) + 1;
  if (c.bt % 60 === 0) c.bog -= bogEase(s);
  if (fit) c.bog -= heave(s, c, [c.h, c.drv, ...help], mud);
  return c.bog > 0 ? false : freeCart(s, c, help.length ? 'cart' : 'self');
}

function recruit(s, town) { // le bourg engage : un roulier sans attelage d'abord, sinon le bras des champs le plus solide
  let best = -1, bs = -1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== town || e.cart !== undefined || e.follow || e.hos || e.spy || e.site !== undefined) continue;
    const n = getNpc(s, i, K), f = n.bitFlags, st = n.ageLife & 7;
    if (!(f & FL.ALIVE) || !(f & FL.CIVIL) || f & (FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.PRISON | FL.PREGNANT | FL.EMPLOYEE) || st < 3 || st > 4) continue;
    const sc = e.job === 'carter' ? 1000 : e.job || e.mp || e.cls !== 5 ? -1 : 100 + n.bodyFitness - (n.hunger >> 2);
    if (sc > bs) { bs = sc; best = i; }
  }
  return best;
}
// Le bourg qui arme la charrette c lui trouve un meneur. Sur place : il monte aussitôt ; sinon il part la rejoindre à pied.
export function relieve(s, c) {
  if (!BY_ID[c.own]) { const T = nearTown(c.cx, c.cy); c.own = T ? T.id : -1; }
  const T = BY_ID[c.own], t = T && townOf(s, T.id), i = t ? recruit(s, T.id) : -1; if (i < 0) return -1;
  const bonus = Math.min(CARTER.hire, Math.max(0, Math.floor(t.c))); t.c -= bonus; setNpc(s, i, { copper: getNpc(s, i, K).copper + bonus });
  s.events.push({ t: 'carter_hired', idx: i, id: c.id, town: c.own, tick: s.tick });
  const e0 = (NODE[T.key] || [])[0], here = [ROADS[c.r].a, ROADS[c.r].b].includes(T.key) && (c.k === 0 || c.k === roadLen(c.r) - 1) && Math.hypot(c.cx - T.x, c.cy - T.y) <= T.r + 12;
  if (here || !e0) return take(s, c, i);
  c.rel = i; return leave(s, i, e0, c.id);
}
function leave(s, i, e0, goal) { const r = e0[0], d = -e0[1]; afoot(s, i, r, d, d > 0 ? roadLen(r) - 1 : 0, goal); return i; } // au bout d'une route qui touche le bourg : le premier pas choisira le chemin
// Un homme du bourg T part à pied vers la charrette c pour la réparer (cart_rescue.js) ; more : ce qu'il va y faire. Son index, ou -1.
relieve.take = take;
relieve.send = (s, T, c, more) => { const i = recruit(s, T.id), e0 = (NODE[T.key] || [])[0]; if (i < 0 || !e0) return -1; Object.assign(s.ext[i], more); return leave(s, i, e0, c.id); };

// Une minute des marcheurs (relèves et charrons en route, rouliers qui rentrent). stepWalkers.wants, .fix, .home : cart_rescue.js (e.fx :
// il va réparer). Retourne leur nombre.
export function stepWalkers(s) {
  const L = s.w && s.w.walk; if (!L || !L.length) return 0;
  for (let j = L.length - 1; j >= 0; j--) {
    const i = L[j], e = s.ext[i], n = getNpc(s, i, N), f = n.bitFlags;
    if (!e || !e.walk || !(f & FL.ALIVE) || e.follow) { if (e) { for (const q of ['walk', 'goal', 'fx', 'fm', 'nag']) delete e[q]; if (e.cart === 0) delete e.cart; } L.splice(j, 1); continue; }
    if (e.lift || f & (FL.ASLEEP | FL.COMBAT | FL.FLEE | FL.PRISON) || (s.react && s.react[i] && s.react[i].act === 'hail')) continue; // à bord d'une charrette (cart_lift.js) ; hélé par un brigand : il s'arrête
    let c = e.goal ? cartOf(s, e.goal) : null; if (c && !(e.fx ? stepWalkers.wants(c, e, i) : c.st < 2 && c.drv < 0)) c = null;
    if (!c) { e.goal = 0; delete e.fx; delete e.fm; } // la charrette a trouvé preneur, ou n'est plus qu'une épave : il rentre
    let [r, d, k] = e.walk;
    if (c && c.r === r && Math.abs(c.k - k) <= 1) {
      if (e.fx) { if (!stepWalkers.fix(s, i, e, c)) { e.goal = 0; delete e.fx; delete e.fm; if (!e.walk) L.splice(j, 1); } continue; }
      take(s, c, i); L.splice(j, 1); s.events.push({ t: 'cart_drv', idx: i, id: c.id, x: c.cx, y: c.cy, tick: s.tick }); continue;
    }
    if (c && c.r === r) { d = Math.sign(c.k - k); k += d; }
    else if (k !== (d > 0 ? roadLen(r) - 1 : 0)) k += d;
    else { // à un nœud : la route de la charrette si elle part d'ici, sinon le plus court chemin vers elle (ou vers chez lui)
      const key = d > 0 ? ROADS[r].b : ROADS[r].a, T = BY_ID[e.town], goals = c ? [ROADS[c.r].a, ROADS[c.r].b] : [T ? T.key : key];
      const hop = goals.includes(key) ? (c ? [c.r, key === ROADS[c.r].a ? 1 : -1] : null) : hopToward(key, goals, s);
      if (!hop && !goals.includes(key) && roadShut.any(s)) continue; // tous les ponts rompus par là : il attend au carrefour
      if (!hop) { if (e.nag >= 0) stepWalkers.home(s, e); settle(s, i, n); L.splice(j, 1); continue; } // arrivé (ou nulle route n'y mène : il s'installe où il est)
      r = hop[0]; d = hop[1]; k = d > 0 ? 0 : roadLen(r) - 1;
    }
    if (r === e.walk[0] && roadShut.gap(s, r, k, 1, e.walk[2])) { e.goal = 0; delete e.fx; delete e.fm; e.walk[1] = -d; continue; } // le pont est rompu : demi-tour
    if (e.nag >= 0) stepWalkers.lead(s, e, n); e.walk[0] = r; e.walk[1] = d; e.walk[2] = k; const P = lanePath(s, r, d, 1), x = P[k * 2], y = P[k * 2 + 1]; // sur le bord : la chaussée est aux attelages
    setNpc(s, i, { gridX: x, gridY: y }); e.home[0] = x; e.home[1] = y;
  }
  return L.length;
}

// L'aube des attelages sans meneur : le bourg envoie une relève ; au bout de CARTER.idle aubes, on dételle (retourne ceux qu'il faut dételer).
export function stepCartersDay(s, L) {
  const out = [];
  for (const c of L) {
    if (c.st >= 2 || c.drv === undefined || c.drv >= 0) continue;
    c.idle = (c.idle | 0) + 1;
    if (c.idle > CARTER.idle) { out.push(c); continue; }
    const w = c.rel >= 0 ? s.ext[c.rel] : null;
    if (w && w.goal === c.id && w.walk && getNpc(s, c.rel, K).bitFlags & FL.ALIVE) continue; // la relève est en route
    relieve(s, c);
  }
  return out;
}
