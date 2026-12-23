// www/src/textile_day.js — L'ouvrage de l'étoffe, jour après jour (pur, sans rendu ni aléa). Chaque bourg a son tailleur, son tisserand et
// son teinturier à l'atelier (town_use.useLots.cloth) ; au village, quelqu'un tient l'aiguille chez soi. Rien ne sort de rien : la laine des
// prés et le lin de l'été deviennent du fil, le fil de l'étoffe (stock « cloth » du bourg), les plantes des bains de couleur ; le tailleur
// coupe dans ce stock et coud à raison d'une journée par jour. Un habit s'use selon le métier (wardrobe.WEARS) : celui dont la mise a fait
// son temps commande, selon sa bourse, ce que porte son état, revient le chercher, le paie, le porte ; le vieux va à qui n'a rien.
// La journée des clients (aller commander, aller prendre) se joue dans textile_life.js ; ce que personne n'a vu se règle à minuit, ici.
// Sauvegardé : s.w.tx = { bourg : { y fil, b bains, o commandes [qui, habit, ouvrage qui reste (dixièmes de jour), jour, prix, étoffe prise], r étagère } }
// et ext.tx (métier). Transitoire : s.wt.tx (gens du bourg, tailleurs, qui doit passer à l'atelier).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf, transientOf } from './climate.js';
import { tradeOf, TRADES } from './livelihood.js';
import { townOf, townTake, townPay, goodPrice, GOODS } from './economy.js';
import { npcRole } from './npc_look.js';
import { kitOf } from './outfit.js';
import { personOf } from './npc_names.js';
import { wealthOf } from './signs.js';
import { GARB } from './garb.js';
import { garb, wornOf, putOn, wearItem, DYES } from './textile.js';
import { WEARS, wishFor } from './wardrobe.js';
import { armOf } from './arms.js';
import { SHOPS, TX_JOBS } from './textile_jobs.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, CLOTH = GOODS.indexOf('cloth'), HERB = GOODS.indexOf('herb');
// queue, shelf : commandes et habits prêts par tailleur ; fee : cuivres par journée de couture ; keep : cuivres qu'on garde pour manger ;
// shop, hearth : journées cousues par jour à l'atelier, au foyer ; weave, loom : étoffe tissée par le tisserand, par les métiers des maisons ;
// yarn, vat : fil et bains gardés au plus ; child : part d'étoffe d'un enfant ; min, big : habitants pour une aiguille, pour un tisserand au village
export const TXD = Object.freeze({ queue: 5, shelf: 4, fee: 5, keep: 5, shop: 1.2, hearth: 0.7, weave: 1.6, loom: 0.5, yarn: 14, vat: 8, child: 0.6, min: 8, big: 15, dye: [0, 1, 4], hold: 8 });
const TOWN = new Map(SETTLEMENTS.filter((t) => t.r > 0).map((t) => [t.id, t])), r1 = (v) => Math.round(v * 10) / 10, NATURAL = ['0', '1', '2', '3', 'c', 'f'];
const LIVERY = /^(guard|king|prince|warlord|smith)$/, same = (p, l) => !!p && p[0] === l.x && p[1] === l.y, kid = (n) => (n.ageLife & 7) < 3;

export const shopOf = (s, id) => { const W = worldOf(s), X = W.tx || (W.tx = {}); return X[id] || (TOWN.has(id) ? X[id] = { y: 4, b: 2, o: [], r: [] } : null); };
// Ce qui ne se sauvegarde pas, une fois par jour : { d, M : bourg -> { F gens, tailor, weaver, dyer : [indices], n : habitants par métier }, go : Map qui -> course }
export function rollCall(s) {
  const T = transientOf(s); if (T.tx && T.tx.d === s.day) return T.tx;
  const R = T.tx = { d: s.day, M: new Map(), go: new Map() };
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || !TOWN.has(e.town) || i === s.playerIdx) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PRISON)) continue;
    const Q = R.M.get(e.town) || (R.M.set(e.town, { F: [], tailor: [], weaver: [], dyer: [], n: {} }), R.M.get(e.town)), t = tradeOf(s, i, n, e);
    Q.F.push(i); Q.n[t] = (Q.n[t] | 0) + 1; if (TX_JOBS[t] && !e.follow) Q[t].push(i);
  }
  return R;
}
export const makersOf = (s, id, key = 'tailor') => { const Q = rollCall(s).M.get(id); return Q ? Q[key].filter((i) => getNpc(s, i, P).bitFlags & FL.ALIVE && s.ext[i].tx === key) : []; };

// --- qui tient l'atelier ---
const SCORE = { peasant: 0, home: 1, logger: 3, fisher: 3, mason: 3, farmer: 4, hunter: 5, groom: 5, merchant: 7, smith: 8, priest: 8 };
const rank = (s, Q, i) => { const e = s.ext[i], n = getNpc(s, i, N); if (n.bitFlags & FL.EMPLOYEE || e.follow || e.jt || e.unit !== undefined || kid(n)) return 99; const t = tradeOf(s, i, n, e), k = SCORE[t]; return k === undefined || (k > 1 && Q.n[t] < (t === 'farmer' ? 3 : 2)) ? 99 : k + (e.atel ? -0.6 : 0) + ((hash2D(i, 0x7a1, s.seed | 0) >>> 0) % 100) / 250; };
const POSTE = ['work', 'wf', 'atel', 'craft'], turn = (s, i, f) => { const e = s.ext[i], own = !!e.gear && kitOf.same(e.gear, kitOf.gear(s, i)); f(e); if (own) e.gear = kitOf.gear(s, i); if (s.rt) s.rt[i] = null; }; // son état change, sa tenue aussi (sauf ce qu'il s'est choisi)
function place(s, T, i, key, l) { // i prend l'atelier l (celui qui y était prend sa place) ; sans atelier, il coud chez lui
  const farmer = npcRole(getNpc(s, i, N), s.ext[i]) === 'farmer', mine = { ...s.ext[i] };
  if (l && !same(mine.atel, l)) { const j = rollCall(s).M.get(T.id).F.find((q) => q !== i && same(s.ext[q].atel, l)); if (j !== undefined) turn(s, j, (o) => { for (const k of POSTE) if (mine[k] !== undefined) o[k] = mine[k]; else delete o[k]; }); }
  turn(s, i, (e) => {
    const h = !l && e.house && (T.lots || []).find((q) => Math.round(q.x) === e.house[0] && Math.round(q.y) === e.house[1]);
    if (l) Object.assign(e, { work: [...l.door], wf: [l.x, l.y], atel: [l.x, l.y] }); else if (h) Object.assign(e, { work: [...h.door], wf: [...e.house] });
    e.tx = key; e.craft = TX_JOBS[key][0]; delete e.hw; if (!farmer) e.job = 'farmer';
  });
  rollCall(s).M.get(T.id)[key].push(i);
}
// Chaque place vide trouve quelqu'un (mort, parti, recruté : un autre prend l'aiguille). Rend le nombre de places pourvues.
export function staff(s) {
  let c = 0;
  for (const [id, Q] of rollCall(s).M) {
    const T = TOWN.get(id), L = (T.lots || []).filter((l) => l.use === 'workshop' && !l.part && SHOPS[l.craft]), want = L.length ? L.map((l) => [SHOPS[l.craft], l]) : Q.F.length >= TXD.min ? [['tailor', null]].concat(Q.F.length >= TXD.big ? [['weaver', null]] : []) : [];
    for (const [key, l] of want) {
      if (Q[key].length) continue; let b = -1, bk = 90;
      for (const i of Q.F) { if (s.ext[i].tx || (!l && !s.ext[i].house)) continue; const k = rank(s, Q, i); if (k < bk) { bk = k; b = i; } }
      if (b >= 0) { place(s, T, b, key, l); c++; }
    }
  }
  return c;
}

// --- la matière ---
const near = (c, d) => ((c >> 16) - (d >> 16)) ** 2 + (((c >> 8) & 255) - ((d >> 8) & 255)) ** 2 + ((c & 255) - (d & 255)) ** 2, PAL = {};
// Teintures qu'on sait faire au bourg id : celles de son pays (garb.js) s'il a un teinturier, sinon ce qu'on tire d'une écorce et d'un chaudron.
export function dyesOf(s, id) {
  if (!makersOf(s, id, 'dyer').length) return NATURAL;
  return PAL[id] || (PAL[id] = [...new Set([...(GARB[id] || GARB[0]).dye.map((c) => Object.keys(DYES).sort((a, b) => near(DYES[a][1], c) - near(DYES[b][1], c))[0]), '4', '6', '7', '2', '1'])]);
}
function supply(s, id, T, t) { // le fil, l'étoffe, les bains du jour
  const X = shopOf(s, id), Q = rollCall(s).M.get(id), w = makersOf(s, id, 'weaver').length, sp = T.spots || {};
  X.y = Math.min(TXD.yarn, X.y + (sp.pasture ? 0.8 : 0.2) + Math.min(1, (Q.n.home | 0) * 0.2) + (s.season === 1 ? 0 : Math.min(1.2, ((Q.n.farmer | 0) + (Q.n.peasant | 0)) * 0.12)));
  const m = Math.min(X.y, w ? TXD.weave * w : TXD.loom, Math.max(0, 24 - t.g[CLOTH])); if (m > 0.05) { X.y = r1(X.y - m); townTake(s, id, 'cloth', -r1(m)); } else X.y = r1(X.y);
  if (makersOf(s, id, 'dyer').length && X.b < TXD.vat && t.g[HERB] >= 2 && townTake(s, id, 'herb', 0.5)) X.b = Math.min(TXD.vat, X.b + 3);
}
// Prix d'un habit au bourg id : { cloth (à la caisse du bourg), work (au tailleur), all } en cuivres ; small : pour un enfant.
export function priceOf(s, id, code, small = false) {
  const g = garb(code), k = small ? TXD.child : 1, cloth = Math.max(1, Math.round(g.units * k * g.value * goodPrice(s, id, CLOTH) * 0.6 + TXD.dye[g.rank])), work = Math.max(1, Math.round(g.days * k * TXD.fee));
  return { cloth, work, all: cloth + work };
}

// --- les clients ---
export const payerOf = (s, i) => { if (i === s.playerIdx || !kid(getNpc(s, i, P))) return i; const e = s.ext[i]; for (const j of e.parents || [e.kin]) if (j >= 0 && j < s.npcCount && getNpc(s, j, P).bitFlags & FL.ALIVE) return j; return -1; };
const lifeOf = (t) => WEARS.life[t] || WEARS.base;
// Depuis combien de jours i porte sa mise : cousue, on le sait ; sinon chacun a commencé la sienne à son jour.
export const ageOf = (s, i, t) => { const w = wornOf(s.ext[i]).over; return w ? wornOf.age(w, s.day) : s.day + (hash2D(getNpc(s, i, P).entityId, 0xc10, s.seed | 0) >>> 0) % lifeOf(t); };
// Ce qui manque à i : { i, code, price, sc } ou null (rien, pas les moyens, une livrée qui n'est pas à lui).
export function needOf(s, id, i) {
  const n = getNpc(s, i, N), e = s.ext[i], role = npcRole(n, e), t = tradeOf(s, i, n, e); if (e.unit !== undefined || e.follow || role === 'guard' || t === 'beggar' || t === 'court') return null;
  const small = kid(n), pay = payerOf(s, i); if (pay < 0) return null; const cu = getNpc(s, pay, P).copper | 0, day = (s.day - 1) % 30, W = wornOf(e), h = hash2D(n.entityId, s.day, 0xc11) >>> 0, cold = day >= 14;
  const cuir = ((e.gear && armOf(e.gear.armor)) || {}).look | 0; // sous le cuir ou les mailles, rien ne se verrait : un gilet passé dessus, ou rien (wear.js)
  const age = ageOf(s, i, t) / lifeOf(t), at = !LIVERY.test(role) && cuir < 2 && (age >= 1 || (cu >= 34 && age >= 0.6)) ? 'over' : cold && !W.cape && !small && cu >= 16 && h % 3 === 0 ? 'cape' : !W.head && cu >= 14 && h % 9 === 0 && role !== 'smith' ? 'head' : ''; if (!at) return null;
  const w = wealthOf({ role, poor: 0 }, n, e, t), sex = personOf(s, i).sex | 0, now = W[at] ? W[at].g.code : '', D = dyesOf(s, id);
  for (let k = 0; k < 4; k++) { // trop cher : plus simple
    const code = cuir && at === 'over' ? 'v' + (w >= 2.4 ? 2 : 1) + (k < 2 ? D : NATURAL)[(h >>> 7) % (k < 2 ? D : NATURAL).length] : k < 3 ? wishFor(t === 'child' ? 'child' : t, role, sex, k ? Math.max(0.6, w - k) : w, at, k < 2 ? D : NATURAL, h + k * 31, now) : at === 'over' ? (sex ? 't' : 'b') + '0' + NATURAL[h % 4] : ''; if (!code || !garb(code)) continue;
    const p = priceOf(s, id, code, small).all; if (p <= cu - TXD.keep) return { i, pay, code, price: p, sc: (at === 'over' ? 1 : 0.4) * Math.min(2, age) + (small ? 0.2 : 0) };
  }
  return null;
}
// i passe commande au bourg id (ou prend un habit de l'étagère : now). Rend la commande, ou null si le carnet est plein.
export function order(s, id, i, code, price) {
  const X = shopOf(s, id), g = garb(code); if (!X || !g || X.o.some((o) => o[0] === i) || X.o.filter((o) => o[2] > 0).length >= TXD.queue * Math.max(1, makersOf(s, id).length)) return null;
  const o = [i, code, Math.max(1, Math.round(g.days * 10 * (i !== s.playerIdx && kid(getNpc(s, i, P)) ? TXD.child : 1))), s.day, price ?? priceOf(s, id, code).all, 0]; X.o.push(o); return o;
}
// L'habit de la commande o change de mains : le client paie l'étoffe au bourg et la façon au tailleur, l'enfile ; le vieux va à qui n'en a pas.
export function deliver(s, id, o) {
  const X = shopOf(s, id), [i, code, , , price] = o, k = X.o.indexOf(o); if (k >= 0) X.o.splice(k, 1);
  const g = garb(code), pay = payerOf(s, i), by = makersOf(s, id)[0] ?? -1, e = s.ext[i]; if (!g || !e) return false;
  if (pay < 0 || !(getNpc(s, i, P).bitFlags & FL.ALIVE)) { if (X.r.length < TXD.shelf * 2) X.r.push(code); return false; } // il n'est plus là pour le porter
  const cu = getNpc(s, pay, P).copper | 0, c = Math.min(cu, price), p = priceOf(s, id, code), w = by >= 0 && by !== pay ? Math.round(c * p.work / p.all) : 0;
  setNpc(s, pay, { copper: cu - c }); if (w) setNpc(s, by, { copper: (getNpc(s, by, P).copper | 0) + w }); townPay(s, id, c - w);
  if (i === s.playerIdx) { const v = e.inv || (e.inv = {}); v[g.key] = (v[g.key] | 0) + 1; } else hand(s, id, putOn(e, code, s.day));
  s.events.push({ t: 'tailored', idx: i, by, code, town: id, c, tick: s.tick }); if (i !== s.playerIdx) s.events.push({ t: 'equip', idx: i, slot: 'cloth', key: g.key, tick: s.tick });
  return true;
}
function hand(s, id, old) { // le vieil habit : au mendiant du bourg, sinon à l'enfant qu'on ne peut pas vêtir… sinon il finit en chiffons
  if (!old) return; const Q = rollCall(s).M.get(id), at = garb(old).at, j = Q ? Q.F.find((q) => tradeOf(s, q) === 'beggar' && !wornOf(s.ext[q])[at] && (garb(old).sex < 0 || garb(old).sex === (personOf(s, q).sex | 0))) : undefined;
  if (j === undefined) return; putOn(s.ext[j], old, s.day - WEARS.patch); s.events.push({ t: 'equip', idx: j, slot: 'cloth', key: 'cl_' + old, tick: s.tick }); // déjà rapiécé
}

function sew(s, id, t) { // la journée du tailleur : il coupe dans le stock du bourg, coud les commandes dans l'ordre, puis pour l'étagère
  const X = shopOf(s, id), L = makersOf(s, id); let w = 0; for (const i of L) w += s.ext[i].atel ? TXD.shop : TXD.hearth; w = Math.round(w * 10); if (!w) return;
  if (X.o.every((o) => o[2] <= 0) && X.r.length < TXD.shelf && t.g[CLOTH] >= 6) { const h = hash2D(id, s.day, 0xc12) >>> 0, tr = ['peasant', 'home', 'merchant', 'child', 'logger'][h % 5], c = wishFor(tr, tr === 'child' ? 'child' : 'farmer', (h >>> 4) & 1, 1.4, ['over', 'over', 'head', 'cape'][(h >>> 6) & 3], dyesOf(s, id), h >>> 3); if (garb(c)) X.o.push([-1, c, Math.round(garb(c).days * 10), s.day, 0, 0]); }
  for (const o of X.o) {
    if (w <= 0) break; if (o[2] <= 0) continue; const g = garb(o[1]), u = r1(g.units * (o[0] >= 0 && o[0] !== s.playerIdx && kid(getNpc(s, o[0], P)) ? TXD.child : 1));
    if (!o[5]) { // ciseaux : l'étoffe sort du stock, le bain de la cuve ; pas assez, on attend la pièce suivante du tisserand
      if (!townTake(s, id, 'cloth', u)) continue; if (g.rank && o[0] !== s.playerIdx) { if (X.b < 1) o[1] = g.code.slice(0, 2) + (g.piece === 'habit' ? '1' : '2'); } if (g.rank) X.b = Math.max(0, r1(X.b - 1)); o[5] = 1;
    }
    const d = Math.min(w, o[2]); o[2] -= d; w -= d; if (o[2] <= 0) { o[3] = s.day; if (o[0] < 0) X.r.push(o[1]); }
  }
  X.o = X.o.filter((o) => o[0] >= 0 || o[2] > 0);
}

// Minuit (sim_core.simDay) : ce qui était dû et que personne n'est venu faire, les places, la matière, l'aiguille, et qui passera demain.
export function stepTextileDay(s) {
  const old = transientOf(s).tx; if (old && old.d !== s.day) for (const [, g] of old.go) if (g.k === 'ask' && s.ext[g.i] && getNpc(s, g.i, P).bitFlags & FL.ALIVE) order(s, g.id, g.i, g.code, g.price);
  staff(s); const R = rollCall(s);
  for (const [id, Q] of R.M) {
    const T = TOWN.get(id), t = townOf(s, id), X = shopOf(s, id); if (!t || !X) continue; supply(s, id, T, t); if (!Q.tailor.length) { X.o = X.o.filter((o) => o[0] === s.playerIdx || o[5]); continue; }
    for (const o of [...X.o]) if (o[2] <= 0 && o[3] < s.day) { if (o[0] !== s.playerIdx) deliver(s, id, o); else if (s.day - o[3] > TXD.hold) { X.o.splice(X.o.indexOf(o), 1); X.r.push(o[1]); } } // il n'est pas venu : le tailleur a porté l'habit chez lui
    sew(s, id, t); plan(s, R, id, Q, X);
  }
  return R.go.size;
}
// Les courses du jour : prendre ce qui est prêt, commander ce qui manque.
function plan(s, R, id, Q, X) {
  for (const o of X.o) if (o[2] <= 0 && o[0] !== s.playerIdx) { const p = payerOf(s, o[0]); if (p >= 0) R.go.set(p, { k: 'get', i: o[0], id, code: o[1], o }); }
  const room = Math.min(2 * Q.tailor.length, TXD.queue * Q.tailor.length - X.o.filter((o) => o[2] > 0).length); if (room <= 0) return;
  const A = []; for (const i of Q.F) { if (X.o.some((o) => o[0] === i)) continue; const d = needOf(s, id, i); if (d && !R.go.has(d.pay)) A.push(d); }
  for (const d of A.sort((a, b) => b.sc - a.sc).slice(0, room)) if (!R.go.has(d.pay)) R.go.set(d.pay, { k: 'ask', i: d.i, id, code: d.code, price: d.price });
}
// Partie relue en cours de journée : les places et les courses du jour se retrouvent, sans rien produire.
stepTextileDay.wake = (s) => { const T = transientOf(s); if (T.tx) return; staff(s); const R = rollCall(s); for (const [id, Q] of R.M) if (townOf(s, id) && Q.tailor.length) plan(s, R, id, Q, shopOf(s, id)); };
stepTextileDay.first = (s) => { staff(s); delete transientOf(s).tx; }; // monde neuf (sim_core.populateWorld), avant les tenues : chacun naît à son atelier
wearItem.sex = (s, i) => personOf(s, i).sex | 0; // une coupe d'homme ou de femme : le corps décide (textile.wearItem)
stepTextileDay.trades = Object.keys(TRADES).filter((k) => TX_JOBS[k]);
