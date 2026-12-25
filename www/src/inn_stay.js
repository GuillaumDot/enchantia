// www/src/inn_stay.js — Une nuit à l'auberge (pur, 0 DOM/Three/aléa). Celui que la nuit surprend loin d'un lit à lui ne dort plus dehors :
// roulier dont l'attelage attend au bourg ou au relais, cavalier, chasseur descendu en ville, éclaireur en route, visiteur d'un autre bourg,
// habitant sans logis qui a de quoi. Le soir, s'il y a une auberge à portée et une place, il la retient, y va à pied, paie le lit à la caisse
// du bourg (la charrette paie pour son roulier ; cavaliers et gens en course ont déjà réglé, riders.js et errand.js), soupe s'il a faim,
// se couche, et repart à l'aube d'où il venait. Les lits de la maison restent à ceux qui y vivent ; plus de lit : une paillasse, moins chère ;
// plus de paillasse : il dort dehors, comme avant. Près du héros, il marche (inn_night.js) ; hors de vue, on le pose où il en est.
// État : ext.lg = [pièce, jour, x, y (d'où il vient), lit x, lit y (case écrite, avec son niveau), marques (1 paillasse, 2 entré, 4 soupé)].
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { ROOMS, roomAt, roomById, roomSpots } from './interiors.js';
import { realX, levelOf, foldX } from './fold.js';
import { townFor, townPay, townTake, townMeal } from './economy.js';
import { NEEDS } from './needs.js';
import { npcRole } from './npc_look.js';
import { residents } from './owner.js';
import { transientOf } from './climate.js';
import { ownBed } from './bed_life.js';
import { pickSpot } from './room_walk.js';
import { freeAt } from './crown.js';
import { walkOf } from './zone_walk.js';

// bed, pallet, meal : cuivres ; ale : chope du souper (stock du bourg) ; hungry : faim qui fait souper ; from, till : heures où l'on demande un lit ;
// sleep : heure du coucher ; out : heure du départ ; give : au-delà, à minuit passé, il renonce ; reach : cases jusqu'à l'auberge ; away : cases
// au-delà desquelles on n'est plus chez soi ; purse : ce qu'il faut en poche à qui n'a pas de toit ; pallets : paillasses par auberge ; every : minutes
export const INN = Object.freeze({ bed: 2, pallet: 1, meal: 1, ale: 0.25, hungry: 20, from: 19, till: 23.5, sleep: 21, out: 5.2, give: 24.6, reach: 45, away: 40, purse: 10, pallets: 3, every: 10 });
const FL = MATH_CAPS.FLAGS, N = {}, K = {}, H = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, IS = /^(tavern|tavern_port|inn)$/;
const OFF = FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.PRISON | FL.DEAD | FL.GHOST | FL.CARCASS, RANK = { cart: 0, ride: 1, errand: 2, scout: 3, far: 4, roof: 5 }, SINCE = { cart: 19, ride: 19, errand: 20, scout: 20, far: 20.5, roof: 21 };
const cased = (q) => (q[2] ? foldX(q[0], q[2]) : q[0]); // la case du lit écrite avec son niveau, quel que soit celui que la pièce montre
const cheb = (x, y, a, b) => Math.max(Math.abs(x - a), Math.abs(y - b)), cartOf = (s, id) => ((s.w && s.w.carts) || []).find((c) => c.id === id);
let R = null; const inns = () => R || (R = ROOMS.filter((r) => IS.test(r.type) && r.in));
const townOf = (s, rm) => (rm.payT === undefined ? (rm.payT = townFor(s, { town: rm.town, work: [rm.x, rm.y] })) : rm.payT); // la caisse dont l'auberge dépend

// Les clients de la nuit : indices, relus de la sauvegarde au premier appel.
export function guestsOf(s) { const T = transientOf(s); if (!T.lgs) { T.lgs = new Set(); s.ext.forEach((e, i) => { if (e && e.lg) T.lgs.add(i); }); } return T.lgs; }
// Ce qui le retient loin d'un lit à lui ('cart' | 'ride' | 'errand' | 'scout' | 'far' | 'roof'), ou '' : il a le sien, ou n'est pas libre.
export function strayOf(s, i, n = getNpc(s, i, K), e = s.ext[i]) {
  const f = n.bitFlags; if (!e || !(f & FL.ALIVE) || !(f & FL.CIVIL) || f & (OFF | FL.COMBAT | FL.FLEE) || (n.ageLife & 7) < 3 || e.follow || e.tamed || e.jl || e.dn || e.guet || e.m0 || (e.unit !== undefined && !e.ride) || e.ko > s.tick) return '';
  if (e.cart > 0) { const c = cartOf(s, e.cart); return c && c.drv === i && c.st === 1 && !c.cp && c.rob === undefined && c.fl === undefined && !(c.tip > 0 || c.fix > 0 || c.bog > 0 || c.sh) ? 'cart' : ''; }
  if (e.ride) return 'ride'; if (e.cart !== undefined) return ''; if (e.er) return 'errand'; if (e.go) return 'scout'; if (/^(guard|child)$/.test(npcRole(n, e))) return '';
  const h = e.house || e.home; if (h && cheb(h[0], h[1], realX(n.gridX), n.gridY) > INN.away) return 'far';
  return !e.house && e.town !== undefined && n.copper >= INN.purse ? 'roof' : '';
}
// Où en est sa nuit : 'sup' (la soirée en salle), 'bed' (couché), 'out' (l'aube : il repart). Chacun a son heure.
export function phaseOf(s, i, G = s.ext[i].lg) { const t = (s.day - G[1]) * 24 + s.minute / 60, k = (i % 8) * 0.1; return t < INN.sleep + k ? 'sup' : t < 24 + INN.out + (s.ext[i].cart > 0 ? 0 : k) ? 'bed' : 'out'; }

// Les couchages à louer de l'auberge rm : les lits que les gens de la maison n'ont pas, puis des paillasses au pied des lits, à l'étage d'abord. [x, y, niveau, paillasse]
export function placesOf(s, rm) {
  const B = roomSpots.all(rm, 'bed'), L = B.slice(residents(s, rm.id).length).map((q) => [q[0], q[1], q[2] | 0, 0]);
  if (!rm.pal) {
    const by = (x, y, k) => (B.some((b) => (b[2] | 0) === k && cheb(b[0], b[1], x, y) === 1) ? 0 : 1), door = (x, y, k) => (!k && (cheb(x, y, rm.in[0], rm.in[1]) < 2)) || (rm.stair && cheb(x, y, rm.stair.x, rm.stair.y) < 2); rm.pal = [];
    for (const k of [...(rm.floors || []).map((f) => f.k).filter((q) => q > 0), 0]) { const F = roomAt.level(rm, k).free; if (F.length < (k ? 3 : 8)) continue; rm.pal.push(...F.filter((c) => !door(c[0], c[1], k)).map((c) => [c[0], c[1], k, 1]).sort((a, b) => by(a[0], a[1], k) - by(b[0], b[1], k))); }
    rm.pal = rm.pal.filter((c, j, A) => !A.slice(0, j).some((q) => q[2] === c[2] && cheb(q[0], q[1], c[0], c[1]) < 2)).slice(0, INN.pallets); // pas deux côte à côte : on passe entre elles
  }
  return L.concat(rm.pal);
}
// Une place libre de rm pour i : ni retenue, ni occupée ; null : l'auberge est pleine.
export function vacancy(s, rm, i) {
  const T = new Set(); for (const j of guestsOf(s)) { const G = j !== i && s.ext[j] && s.ext[j].lg; if (G && G[0] === rm.id) T.add(G[4] * 65536 + G[5]); }
  return placesOf(s, rm).find((q) => !T.has(cased(q) * 65536 + q[1]) && !pickSpot.taken(s, rm, q[0], q[1], i, q[2])) || null;
}
const lay = (G, q) => { G[4] = cased(q); G[5] = q[1]; G[6] = (G[6] & ~1) | q[3]; };
// Crochet bed_life.ownBed : le lit loué par i dans rm, [x, y, niveau, paillasse] ; pris entre-temps (le héros s'y est couché) : un autre, sinon [] (par terre) ; null : il n'est pas client ici.
export function rentedBed(s, i, rm) {
  const G = s.ext[i] && s.ext[i].lg; if (!G || G[0] !== rm.id) return null; const x = realX(G[4]), k = levelOf(G[4]) | 0;
  if (!pickSpot.taken(s, rm, x, G[5], i, k)) return [x, G[5], k, G[6] & 1];
  const q = vacancy(s, rm, i); if (!q) return []; lay(G, q); return q;
}
ownBed.guest = rentedBed;
rentedBed.free = (s, i, rm, n) => { const G = s.ext[i].lg, x = realX(G[4]), k = levelOf(G[4]) | 0; return (n.gridX !== roomAt.x(rm, x, k) || n.gridY !== G[5]) && !pickSpot.taken(s, rm, x, G[5], i, k); }; // il dort ailleurs alors que son lit est libre

const paidUp = (s, e) => !!e.er || (!!e.ride && e.rw > s.day); // réglé d'avance (riders.js) ou au départ (errand.js)
function pay(s, i, e, rm, c) { // la charrette d'abord, sinon sa bourse
  const C = e.cart > 0 && cartOf(s, e.cart), n = getNpc(s, i, K); if (C && (C.c || 0) >= c) C.c -= c; else if (n.copper >= c) setNpc(s, i, { copper: n.copper - c }); else return false;
  townPay(s, townOf(s, rm), c); return true;
}
const say = (s, i, k, rm, paid = 0) => s.events.push({ t: 'inn', idx: i, k, rid: rm.id, paid, tick: s.tick });
// Il a passé la porte : il paie son lit, une fois.
export function checkIn(s, i, rm) { const e = s.ext[i], G = e.lg; if (G[6] & 2) return false; G[6] |= 2; const c = G[6] & 1 ? INN.pallet : INN.bed, due = !paidUp(s, e) && pay(s, i, e, rm, c); say(s, i, 'in', rm, due ? c : 0); return true; }
// Il s'en va, ou il renonce (pas de nouvel essai ce soir-là).
export function checkOut(s, i) { const e = s.ext[i], G = e && e.lg; if (!G) { guestsOf(s).delete(i); return false; } if (G[6] & 2) say(s, i, 'out', roomById(G[0])); else guestsOf(s).no = Object.assign(guestsOf(s).no || {}, { [i]: G[1] }); delete e.lg; guestsOf(s).delete(i); if (s.rt) s.rt[i] = null; return true; }
function supper(s, i, n, e, rm) { // la soupe et une chope au coin du feu
  const G = e.lg, t = townOf(s, rm); if (G[6] & 4 || n.hunger <= INN.hungry || (t >= 0 && !townMeal(s, t)) || !pay(s, i, e, rm, INN.meal)) return;
  G[6] |= 4; townTake(s, t, 'ale', INN.ale); setNpc(s, i, { hunger: Math.max(0, n.hunger - NEEDS.meal), thirst: Math.max(0, (n.thirst | 0) - 30) }); say(s, i, 'meal', rm, INN.meal);
}

function sign(s, i, e, n, rm, q) { const from = roomAt(n.gridX, n.gridY) ? rm.out : [realX(n.gridX), n.gridY]; e.lg = [rm.id, s.day, from[0], from[1], 0, 0, 0]; lay(e.lg, q); guestsOf(s).add(i); } // son lit est retenu
// Le soir : qui cherche un lit, l'auberge la plus proche, les gens de la route d'abord. Retourne le nombre de nouveaux clients.
export function bookBeds(s) {
  const L = guestsOf(s), h = s.minute / 60, C = []; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || L.has(i) || !s.ext[i] || (L.no && L.no[i] === s.day)) continue; const n = getNpc(s, i, N), why = strayOf(s, i, n); if (!why || h < SINCE[why]) continue;
    const x = realX(n.gridX), at = roomAt(n.gridX, n.gridY); let rm = null, bd = INN.reach + 1; for (const r of inns()) { const d = cheb(r.out[0], r.out[1], x, n.gridY); if (d < bd && (!at || at === r)) { bd = d; rm = r; } }
    if (rm) C.push([RANK[why] * 100 + bd, i, rm]);
  }
  for (const [, i, rm] of C.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const e = s.ext[i], q = walkOf(s, i) ? null : vacancy(s, rm, i); if (!q) continue; const n = getNpc(s, i, N), c = e.cart > 0 && cartOf(s, e.cart); if (!paidUp(s, e) && n.copper < INN.bed && !(c && c.c >= INN.bed)) continue; // sans le sou : dehors
    sign(s, i, e, n, rm, q); k++;
  }
  return k;
}
// Le passager d'une charrette dont le roulier dort à l'auberge id : il y prend un lit aussi, s'il peut le payer et s'il en reste (crochet cart_lift.stepLift.lodge).
bookBeds.join = (s, i, id) => {
  const e = s.ext[i], n = getNpc(s, i, N), L = guestsOf(s), h = s.minute / 60, rm = roomById(id); if (!e || !rm || !rm.in || e.lg || h < INN.from || h >= INN.till || n.copper < INN.bed || (L.no && L.no[i] === s.day) || n.bitFlags & (OFF | FL.COMBAT | FL.FLEE)) return false;
  const q = vacancy(s, rm, i); if (!q) return false; sign(s, i, e, n, rm, q); return true;
};
// D'où il vient : le roulier, sa charrette où qu'elle soit ; les autres, leur case.
export function backTo(s, i) { const e = s.ext[i], c = e.cart > 0 && cartOf(s, e.cart); return c ? [c.cx, c.cy] : [e.lg[2], e.lg[3]]; }
function put(s, i, rm, act) { // hors de vue : à sa place en salle, ou couché
  const p = pickSpot(s, i, rm, act), r = s.rt && s.rt[i], f = getNpc(s, i, K).bitFlags; setNpc(s, i, { gridX: roomAt.x(rm, p.to[0], p.k), gridY: p.to[1], bitFlags: act === 'sleep' ? f | FL.ASLEEP : f & ~FL.ASLEEP });
  if (r) Object.assign(r, { in: 2, act, sv: null, tvo: null, path: null, rw: { rid: rm.id, to: p.to, k: p.k, use: p.use, ix: p.x, iy: p.y, go: 0, t: s.tick, act } });
}
function brink(s, i, me, a, b) { // au bord de ce que voit le héros, sur le chemin de a vers b : il finit à pied
  for (let f = 1; f >= 0; f -= 0.04) { const c = freeAt(s, Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f)); if (cheb(c[0], c[1], realX(me.gridX), me.gridY) < NEAR - 4 || roomAt(c[0], c[1]) || (s.blocked && s.blocked(c[0], c[1]))) continue; setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: getNpc(s, i, K).bitFlags & ~FL.ASLEEP }); if (s.rt && s.rt[i]) Object.assign(s.rt[i], { in: 0, rw: null, path: null }); return true; }
  return false;
}

// Chaque minute (chores.stepChores) : les demandes du soir, puis chaque client que le héros ne voit pas ; près de lui, inn_night.js les mène.
export function stepInns(s) {
  const h = s.minute / 60; if (h >= INN.from && h < INN.till && s.minute % INN.every === 0) bookBeds(s);
  const L = guestsOf(s); if (!L.size) return 0; const p = s.playerIdx, me = p >= 0 ? getNpc(s, p, H) : null, hx = me ? realX(me.gridX) : 1e6, hy = me ? me.gridY : 1e6, hin = me && roomAt(me.gridX, me.gridY);
  for (const i of [...L]) {
    const e = s.ext[i], G = e && e.lg, rm = G && roomById(G[0]), n = getNpc(s, i, N), f = n.bitFlags; if (!G || !rm || !rm.in || !(f & FL.ALIVE) || f & OFF || e.follow) { checkOut(s, i); continue; }
    const ph = phaseOf(s, i, G), at = roomAt(n.gridX, n.gridY) === rm, near = cheb(realX(n.gridX), n.gridY, hx, hy) <= NEAR, t = (s.day - G[1]) * 24 + h;
    if (f & (FL.COMBAT | FL.FLEE) || (near && s.combat)) continue;
    if (ph === 'out') {
      const q = backTo(s, i); if (near && t < 24 + INN.out + 3) continue; // il se lève et s'en va à pied
      if (cheb(q[0], q[1], hx, hy) <= NEAR && !near && brink(s, i, me, rm.out, q)) continue;
      const c = freeAt(s, q[0], q[1]); setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: f & ~FL.ASLEEP }); checkOut(s, i); continue;
    }
    if (!at) {
      if (G[6] & 2 || (near && t > INN.give)) { checkOut(s, i); continue; } // emmené ailleurs, ou il n'a pas pu entrer
      if (near) continue; if (me && (hin === rm || cheb(rm.out[0], rm.out[1], hx, hy) <= NEAR)) { brink(s, i, me, [realX(n.gridX), n.gridY], rm.out); continue; }
      put(s, i, rm, ph === 'bed' ? 'sleep' : 'drink'); checkIn(s, i, rm);
    } else if (!near) { checkIn(s, i, rm); if (ph === 'bed' && !(f & FL.ASLEEP)) put(s, i, rm, 'sleep'); }
    if (ph === 'sup' && G[6] & 2) supper(s, i, getNpc(s, i, N), e, rm);
  }
  return L.size;
}
// Crochet carter.stepCarter : true tant que le meneur i est à l'auberge (l'attelage l'attend, dételé).
export function innStay(s, c, i) { if (c.inn) delete c.inn; return !!(s.ext[i] && s.ext[i].lg); } // c.inn : l'ancien état d'une vieille partie
