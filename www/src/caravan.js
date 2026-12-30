// www/src/caravan.js — Attelages réels sur les routes (pur, 0 DOM/Three ; aléa = graine). Jusqu'à 28 attelages, cheval et charrette
// indissociables : le cheval est une vraie bête de la simulation (on peut la tuer, les loups aussi), la charrette le suit d'une case
// et porte de vraies marchandises, prises dans le stock d'un bourg et payées, revendues là où elles manquent (economy.js).
// Ils roulent le jour, attendent la nuit aux portes des bourgs. Cheval tué : la charrette reste en travers de la route ; l'attelage
// suivant la pousse sur le bas-côté ; elle pourrit (plus vite sous la pluie) jusqu'à n'être qu'un tas de bois ; sa cargaison se fouille.
// Un bourg à écurie rachète un cheval quand sa caisse le permet. État sauvegardé : s.w.carts.
// Rien ne roule sans son roulier (carter.js : c.drv, un habitant qui mange, dort, touche ses gages, peut mourir et se fait relever).
// La route se lit (cart_road.js) : la boue ralentit puis enlise (c.bog = ornière à vaincre), l'attelage qui suit s'arrête prêter son
// cheval, ou double par le bas-côté (c.by), ou fait demi-tour et l'axe est évité deux jours. Une halte de nuit en pleine route
// reprend à l'aube là où elle s'est faite.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { dropAt, pileAt, movePile, removePile } from './ground.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { worldOf, transientOf } from './climate.js';
import { GOODS, townOf, goodPrice } from './economy.js';
import { NODE, CARGO, roadLen as len, wetOf, mudAt, mudCell, climbs, bogRoll, detour, shutRoad, roadShut } from './cart_road.js';
import { LOAD, pullOf, rigKg, tire, breathe } from './cart_load.js';
import { bornCarter, stepCarter, stepWalkers, stepCartersDay, relieve, strand, dig, lend, CARTER } from './carter.js';
import { stuckOf, wearStep, cartHeld } from './cart_wear.js'; import { roomOf } from './cart_body.js'; import { careStep, shopIn } from './cart_care.js'; import { salvageDay } from './cart_rescue.js';
import { spawnHorse, firstLv, buildCart, smithOf, stepStudDay } from './cart_make.js';
import { lanePath, narrowAhead, overtake, trot } from './cart_lane.js';
import { CPV, migrate, aimAt, turnBack, rejoin, meet, giveWay } from './cart_turn.js';
import { relayOf } from './cart_town.js'; import { haltAt, haltStep, haltsOf } from './cart_halt.js'; import { pitchCamp } from './cart_camp.js';

const FL = MATH_CAPS.FLAGS, N = {}, FLAT = [0, 0];
export const CARAVAN = Object.freeze({ max: 28, start: 14, load: 36, dawn: 6, dusk: 19, rot: 8, horse: 140, stall: 5, float: 90 });
const BY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t])), ITEM_OF = CARGO;

export const cartsOf = (s) => { const w = worldOf(s); if (!w.carts) { w.carts = []; w.cpv = CPV; } else if (w.cpv !== CPV) migrate(s, w); return w.carts; }; // vieilles parties : routes sans les rues des bourgs (cart_turn.js)
const nodeOf = (c) => (c.d > 0 ? (c.k <= 0 ? ROADS[c.r].a : ROADS[c.r].b) : (c.k >= len(c.r) - 1 ? ROADS[c.r].b : ROADS[c.r].a)); // nœud où l'on se trouve / vers lequel on va
const dest = (c) => (c.d > 0 ? ROADS[c.r].b : ROADS[c.r].a);
const stockTown = (key) => (BY[key] && BY[key].r > 0 ? BY[key] : null);

function place(s, c) { // cases du cheval (x, y) et de la charrette (cx, cy), une case derrière, sur sa voie (cart_lane.js)
  const P = lanePath(s, c.r, c.d), n = len(c.r), k = Math.max(0, Math.min(n - 1, c.k)), b = Math.max(0, Math.min(n - 1, k - c.d));
  c.x = P[k * 2]; c.y = P[k * 2 + 1]; c.cx = P[b * 2]; c.cy = P[b * 2 + 1];
}

function advance(s, c, at, x, y, cx, cy) { // le cheval en (x, y), la caisse en (cx, cy), le roulier dessus ; la table suit l'attelage dans la minute : les suivants le voient où il est
  for (const k of [c.cx * 4096 + c.cy, c.x * 4096 + c.y]) if (at.get(k) === c) at.delete(k);
  c.x = x; c.y = y; c.cx = cx; c.cy = cy; at.set(cx * 4096 + cy, c); at.set(x * 4096 + y, c);
  setNpc(s, c.h, { gridX: x, gridY: y }); const e = s.ext[c.h]; e.home[0] = x; e.home[1] = y; if (c.drv >= 0) setNpc(s, c.drv, { gridX: cx, gridY: cy });
}
function index(s) { // cases prises par les charrettes (collisions) : s.wt.cartAt
  const m = transientOf(s).cartAt || (transientOf(s).cartAt = new Map()); m.clear();
  for (const c of cartsOf(s)) if (c.rot < 99) { m.set(c.cx * 4096 + c.cy, c); if (c.st < 2 && c.h >= 0) m.set(c.x * 4096 + c.y, c); } // une épave coulée ou démontée ne gêne plus ; un attelage tient deux cases, la caisse et le cheval (de face, c'est lui qu'on rencontre)
  return m;
}
// Charrette (roulante ou épave) sur la case, sinon null.
export function cartAt(s, x, y) { const m = s.wt && s.wt.cartAt; return (m && m.get(x * 4096 + y)) || null; }

function harness(s, c, lv) { c.h = spawnHorse(s, c.x, c.y, lv, { cart: c.id }); return c.h; } // un vrai cheval, attelé (cart_make.js : niveau, éleveur)

// Premier peuplement : `n` attelages répartis sur les routes (une route sur deux, puis les autres), chargés à vide.
export function populateCarts(s, n = CARAVAN.start) {
  const L = cartsOf(s); if (L.length) return L.length;
  for (let j = 0; j < n && j < CARAVAN.max; j++) {
    const r = (j * 2 + (j >= 8 ? 1 : 0)) % ROADS.length, d = j & 1 ? -1 : 1, h = hash2D(j, 0xca27, s.seed) >>> 0;
    const c = { id: j + 1, r, d, k: 0, g: {}, c: 60 + (h % 40), st: 1, w: 0, rot: 0, h: -1 };
    c.k = d > 0 ? 0 : len(r) - 1; place(s, c); harness(s, c, firstLv(s, c.id)); bornCarter(s, c); if (smithOf(SETTLEMENTS[c.own])) c.rim = 1; L.push(c);
  }
  index(s); return L.length;
}

const load = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const keep = (t, k) => Math.max(5, (t.pop | 0) * (k === 0 ? 2 : k === 1 ? 0.9 : k < 4 ? 0.3 : 0)); // ce qu'un bourg ne vend pas : huit jours de grain, le pain du lendemain
function margin(s, T, U, k) { const t = townOf(s, T.id); return t.g[k] < keep(t, k) + 1 ? 0 : goodPrice(s, U.id, k) - goodPrice(s, T.id, k) * 1.15; }
function towns(key, from, out = [], hop = 0, s = null) { // bourgs atteignables depuis le nœud (à travers les carrefours, sans pont rompu) : [premier tronçon, bourg]
  for (const e of NODE[key] || []) { if (e[2] === from || (s && roadShut.cut(s, e[0]))) continue; const U = stockTown(e[2]); if (U) out.push([hop || e, U]); else if (hop === 0 || hop === e) towns(e[2], key, out, hop || e, s); }
  return out;
}

// Troc au bourg T avant de repartir vers U : la charrette cède ce qui manque ici, prend ce qui manque là-bas, valeur contre valeur
// aux prix du lieu ; la caisse du bourg (ou une ardoise limitée) ne règle que la différence. Retourne la valeur échangée.
function trade(s, c, T, U) {
  if (stepCarts.first) stepCarts.first(s, c, T, U); const may = stepCarts.may, t = townOf(s, T.id), buy = [], max = roomOf(c, CARAVAN.load); let room = max, cost = 0, sold = 0;
  for (const k of GOODS.map((_, k) => k).filter((k) => margin(s, T, U, k) > 0 && (!may || may(s, c, T, U, k))).sort((a, b) => margin(s, T, U, b) - margin(s, T, U, a)).slice(0, 3)) {
    const p = goodPrice(s, T.id, k), n = Math.floor(Math.min(room, t.g[k] - keep(t, k), k === 0 ? 30 : 18)); if (n > 0) { buy.push([k, n, p]); room -= n; cost += n * p; } // le grain à pleine charge
  }
  let budget = cost + Math.max(0, t.c + (t.pop | 0) * 6); // ce que le bourg peut régler : ses propres marchandises, sa caisse, une ardoise
  for (const k in c.g) { if (c.lot && c.lot[1] === +k) continue; const p = goodPrice(s, T.id, +k), n = Math.min(c.g[k], Math.floor(budget / Math.max(0.1, p))); if (n <= 0) continue; c.g[k] -= n; t.g[+k] += n; budget -= n * p; sold += n * p; if (!(c.g[k] > 0)) delete c.g[k]; if (stepCarts.flow) stepCarts.flow(s, c, T.id, +k, -n); }
  let purse = c.c + sold, free = max - load(c), paid = 0;
  for (const [k, n0, p] of buy) { const n = Math.floor(Math.min(n0, free, purse / Math.max(0.1, p))); if (n <= 0) continue; t.g[k] -= n; c.g[k] = (c.g[k] | 0) + n; purse -= n * p; paid += n * p; free -= n; if (stepCarts.flow) stepCarts.flow(s, c, T.id, k, n); } // flow : d'où vient quoi (power_flow.js)
  t.c += paid - sold; c.c = purse;
  if (c.c > CARAVAN.float) { const spend = (c.c - CARAVAN.float) * 0.5; c.c -= spend; t.c += spend; } // auberge, charron, fourrage : les gains du roulier reviennent aux bourgs
  return stepCarts.dealt ? stepCarts.dealt(s, c, T, U, sold, paid) : sold + paid; // octroi et registre des échanges entre bourgs (amity_trade.js)
}

function depart(s, c, key) { // au bourg (ou au carrefour) : choisir la destination la plus profitable, troquer, repartir
  const T = stockTown(key), all = towns(key, T ? null : (c.d > 0 ? ROADS[c.r].a : ROADS[c.r].b), [], 0, s), free = all.filter((o) => !roadShut(s, o[0][0])), open = free.filter((o) => !(stepCarts.ban && stepCarts.ban(s, c, o[1]))), opts = open.length ? open : free.length ? free : all; // les axes barrés, on les contourne tant qu'il reste une autre route
  if (!opts.length && roadShut.any(s) && (T || roadShut.cut(s, c.r))) { c.w = s.day * 24 + s.minute / 60 + 3; return true; } if (!opts.length) { turnBack(s, c); return; } // tous les ponts rompus : on attend au bourg qu'ils soient refaits ; cul-de-sac : demi-tour en boucle
  if (T && T.id === c.own && c.c < CARTER.wage * 5) { const t = townOf(s, T.id), adv = Math.min(30, Math.max(0, Math.floor(t.c - 40))); t.c -= adv; c.c += adv; } // son bourg réarme la bourse d'un attelage à sec
  let best = opts[(c.id + s.day) % opts.length], bm = 0;
  if (T) {
    for (const o of opts) { // marge espérée, partagée entre les attelages déjà en route vers ce bourg
      let m = 0, n = 1; for (let k = 0; k < GOODS.length; k++) m += Math.max(0, margin(s, T, o[1], k)) + (c.g[k] > 0 ? goodPrice(s, o[1].id, k) * 0.3 : 0);
      for (const q of cartsOf(s)) if (q !== c && q.st === 0 && q.to === o[1].id) n++;
      const w = (stepCarts.bias ? stepCarts.bias(s, c, T, o[1]) : 1) * (stepCarts.way ? stepCarts.way(s, T, o[1]) : 1); if (m * w / n > bm) { bm = m * w / n; best = o; } // pacte, froid ou besoin entre les deux bourgs (amity_trade.js) ; état du pays où l'on va (zone_law.js)
    }
  }
  const [r, d] = best[0], how = aimAt(s, c, r, d); if (how === 'busy') { c.w = s.day * 24 + s.minute / 60 + 0.1; return true; } // la voie est prise : on patiente au relais, rien n'est troqué
  if (T && !(stepCarts.ban && stepCarts.ban(s, c, T))) trade(s, c, T, best[1]); // portes fermées aux siens : il passe sans rien troquer
  if (how === 'jump') place(s, c); c.st = 0; c.stuck = 0; c.to = best[1].id; // on rejoint la voie de la route choisie par les rues, demi-tour en boucle s'il le faut
}

function wreck(s, c, left = 0) { // cheval mort (left : dételé et emmené, steed.js) : la charrette reste où elle est, sa cargaison devient un tas fouillable ; le roulier rentre à pied
  strand(s, c, 'wreck'); for (const k of ['bog', 'by', 'jb', 'sh', 'cw']) delete c[k];
  c.st = 2; c.h = -1; c.rot = 0;
  const inv = {}; for (const k in c.g) if (c.g[k] >= 1) inv[ITEM_OF[k]] = Math.floor(c.g[k]); if (c.c >= 1) inv.copper = Math.floor(c.c);
  c.g = {}; c.c = 0;
  dropAt(s, c.cx, c.cy, inv); // la cargaison se répand au sol (ground.js)
  s.events.push({ t: 'cart_wreck', id: c.id, x: c.cx, y: c.cy, left, tick: s.tick });
}

function shove(s, w, from) { // l'épave est poussée sur le bas-côté (première case libre hors chaussée, jusqu'à trois cases) ; sur un pont, elle bascule à l'eau
  let sink = false;
  for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = w.cx + dx, y = w.cy + dy, v = s.cellAt ? s.cellAt(x, y) : 0;
    if (r === 1 && (v & 15) === 4) sink = true;
    if ((v >> 22) & 1 || (s.blocked && s.blocked(x, y)) || cartAt(s, x, y) || (x === from.x && y === from.y)) continue;
    movePile(s, w.cx, w.cy, x, y);
    w.cx = x; w.cy = y; w.off = 1; s.events.push({ t: 'cart_push', id: w.id, x, y, tick: s.tick }); return true;
  }
  if (!sink) return false;
  removePile(s, pileAt(s, w.cx, w.cy)); // la cargaison part au fil de l'eau
  w.rot = 99; w.off = 1; s.events.push({ t: 'cart_push', id: w.id, x: w.cx, y: w.cy, sunk: 1, tick: s.tick }); return true;
}

function arrive(s, c, T, hour) { // au relais (ou garé dans la rue derrière lui) : réparé, déchargé vite, le troc se fait avant de repartir
  delete c.hv; c.stuck = 0; c.st = 1; c.w = s.day * 24 + hour + shopIn(s, c, T) / 60 + (relayOf(T.key) ? 0.5 + (c.id % 2) * 0.5 : 1 + (c.id % 3)); // relais : collecte rapide
  if (s.playerIdx >= 0 && Math.abs(c.x - s.dv.getInt16(s.playerIdx * 64 + 4, true)) < 40 && Math.abs(c.y - s.dv.getInt16(s.playerIdx * 64 + 6, true)) < 40) s.events.push({ t: 'cart_in', id: c.id, town: T.id, x: c.x, y: c.y, tick: s.tick });
}

// Une minute de jeu : chaque attelage mené avance (une case, moins vite dans la boue), s'arrête la nuit, commerce à l'arrivée.
// Retourne le nombre d'attelages qui ont roulé.
export function stepCarts(s) {
  const L = cartsOf(s), hour = s.minute / 60, day = hour >= CARAVAN.dawn && hour < CARAVAN.dusk, wet = wetOf(s); let moving = 0;
  const at = index(s); s.wt.cartSeq = (s.wt.cartSeq | 0) + 1; stepWalkers(s); // cartSeq : l'horloge des manœuvres (la minute est rattrapée d'un bloc loin du héros)
  for (const c of L) {
    if (c.st >= 2) continue;
    const n = c.h >= 0 ? getNpc(s, c.h, N) : null, he = (c.h >= 0 && s.ext[c.h]) || {};
    if (!n || !(n.bitFlags & FL.ALIVE) || he.cart !== c.id || he.follow || he.tamed) { delete he.cart; wreck(s, c, n && n.bitFlags & FL.ALIVE ? 1 : 0); continue; } // cheval mort, ou dételé et emmené : la charrette reste là
    const dv = stepCarter(s, c, hour), end = c.k === 0 || c.k === len(c.r) - 1 || c.pk; // 2 : le roulier mène ; 1 : il dort, se bat ou fuit ; 0 : personne (pk : garé derrière le relais)
    if (n.bitFlags & (FL.COMBAT | FL.FLEE)) continue; // attaqué : l'attelage s'immobilise
    const held = careStep(s, c, dv, day); if (held) { if (held > 1) wreck(s, c); else breathe(c); continue; } // chez le charron, à l'ouvrage, essieu rompu (cart_care.js) ; abandonnée : épave
    if (c.st === 1 || dv < 2) { // à l'arrêt, le cheval reste dans ses brancards ; on repart au jour, roulier éveillé
      if (dv === 2 && day && s.day * 24 + hour >= c.w) { if (end && !c.by) { if (depart(s, c, nodeOf(c))) continue; } else c.st = 0; }
      else { if (n.gridX !== c.x || n.gridY !== c.y) setNpc(s, c.h, { gridX: c.x, gridY: c.y }); if (c.bog > 0) dig(s, c, 0, false); breathe(c); continue; }
    }
    const last = c.d > 0 ? len(c.r) - 1 : 0;
    if (c.k === last && !c.by) { // arrivée : au bourg on décharge et on attend ; au carrefour on enchaîne
      const key = dest(c), T = stockTown(key);
      if (T) { arrive(s, c, T, hour); continue; }
      if (depart(s, c, key)) continue;
    }
    if (haltStep(s, c, hour) || (day && haltAt(s, c, hour))) continue; // lieu de regroupement : on y charge vite, ou on y dort (cart_halt.js)
    if (!day || (pitchCamp.tired(s, c) && pitchCamp(s, c, 1))) { c.st = 1; c.w = 0; if (!day) pitchCamp(s, c, 0); continue; } // la nuit tombe en chemin, ou le sommeil le gagne : il campe au bord de la route (cart_camp.js), sinon il dort dans la bâche
    const P = lanePath(s, c.r, c.d), by = c.by, side = by && by.length; let back = false, nk = by ? c.kb : c.k + c.d, nx = side ? by[0] : P[nk * 2], ny = side ? by[1] : P[nk * 2 + 1];
    if (c.bog > 0 && !dig(s, c, by ? mudCell(s, c.x, c.y, wet) : mudAt(s, c.r, c.k, wet), true)) continue; // dans l'ornière : on tire, on pousse
    if (roadShut.gap(s, c.r, nk, 0, c.k)) { turnBack(s, c); c.stuck = 0; c.aid = 0; s.events.push({ t: 'cart_turn', id: c.id, r: c.r, x: c.x, y: c.y, cut: 1, tick: s.tick }); continue; } if (cartHeld(s, c)) continue; meet.live(s, c); // renversée, roue en taille (cart_wear.js) ; sinon il mène : les autres comptent sur lui pour manœuvrer
    if (!by && Math.max(Math.abs(nx - c.x), Math.abs(ny - c.y)) > 1) { if (!rejoin(s, c) && (c.stuck = (c.stuck | 0) + 1) > 20) { place(s, c); c.stuck = 0; } continue; } // hors de sa voie (vieille partie, route refaite) : il la rejoint
    const wn = c.stuck < 120 ? narrowAhead(s, c) : null; if (wn && (c.stuck < 40 || (wn.stuck | 0) < 12)) { c.stuck = (c.stuck | 0) + 1; continue; } // un pont, une porte, une ruelle : on laisse sortir celui qui vient, tant qu'il avance
    const w = at.get(nx * 4096 + ny);
    if (w && w.st === 2 && !shove(s, w, c)) { if (++c.stuck > 30) { turnBack(s, c); c.stuck = 0; shutRoad(s, c.r); } continue; } // épave en travers : on pousse, sinon on attend, puis demi-tour
    if (w && w !== c && w.st < 2 && !side && (stuckOf(w) || w.drv < 0)) { // un attelage en panne barre la route, ou le retour d'un détour
      if ((w.bog > 0 || w.tip > 0) && ((c.aid = (c.aid | 0) + 1) <= CARTER.aid || by)) { lend(s, w.id, [c.h, c.drv]); if (c.aid === 1) s.events.push({ t: 'cart_aid', id: c.id, to: w.id, x: w.cx, y: w.cy, tick: s.tick }); continue; } // on s'arrête prêter son cheval et ses bras ; jusqu'au bout si l'on est pris derrière lui
      const kk = nk + 2 * c.d; if (!by && kk >= 0 && kk < len(c.r)) { // au bout de la route : on se gare derrière (meet)
        const way = detour(s, c, 2, (x, y) => !at.get(x * 4096 + y) && !(s.blocked && s.blocked(x, y, c.h)), P);
        if (way) { c.by = way; c.kb = c.k + 3 * c.d; c.stuck = 0; } // on double par le bas-côté
        else if (++c.stuck > 30) { turnBack(s, c); c.stuck = 0; c.aid = 0; shutRoad(s, c.r); s.events.push({ t: 'cart_turn', id: c.id, r: c.r, x: c.x, y: c.y, tick: s.tick }); } // ni place ni issue : demi-tour, et l'axe est évité
        continue;
      }
    }
    const pass = w && w !== c && !by && w.st === 0 ? overtake(s, c, w, (q) => pullOf(s, q, mudAt(s, q.r, q.k, wet), climbs.rise(s, q.r, q.k + q.d, q.d)).pace) : null; if (pass) { c.by = pass[0]; c.kb = pass[1]; c.stuck = 0; continue; } // plus lent que lui : il déboîte et le double
    const w1 = by ? null : w && w !== c && w.st < 2 ? w : w ? null : meet.ahead(s, c); // un attelage devant, ou de face une case plus loin quand c'est à nous de céder
    if (w1) { const m = meet(s, c, w1, w1 !== w); if (m === 'park') { const T = stockTown(dest(c)); if (T) { c.pk = 1; arrive(s, c, T, hour); continue; } } if (m === 'back') { back = true; nk = c.k - c.d; nx = P[nk * 2]; ny = P[nk * 2 + 1]; } else if (m !== 'through') continue; } // on le suit, on le croise par le côté, on se gare derrière au relais ; dans une ruelle, l'un des deux recule
    else if (w !== c && s.blocked && s.blocked(nx, ny, c.h) && !giveWay(s, c, nx, ny, CARAVAN.stall, w && w.st < 2 ? w : null)) continue; // un passant s'écarte, sinon on patiente puis on le contourne : jamais à travers (w === c : demi-tour d'un bloc, sa propre caisse ne le retient pas)
    const [up, rise] = side ? FLAT : climbs.pair(s, c.r, nk, c.d), mud = side ? mudCell(s, nx, ny, wet) : mudAt(s, c.r, nk, wet), pl = pullOf(s, c, mud, rise), ld = Math.round((pl.kg - rigKg.empty(c)) / LOAD.unit); // ld : la charge en lots moyens (ornières, usure)
    if ((c.t = (c.t | 0) + 1) < pl.pace) continue; // le poids tiré, la boue, la neige, la côte, la roue traînée se paient en minutes : un fort trait monte au pas, une rosse peine en charge (cart_load.js)
    const ox = c.x, oy = c.y; c.t = 0; c.stuck = 0; c.aid = 0; moving++;
    if (tire(c, pl.e, pl.pace) && (c.by || c.k !== last)) { c.st = 1; c.w = s.day * 24 + hour + LOAD.halt; s.events.push({ t: 'cart_blow', id: c.id, x: c.x, y: c.y, drv: c.drv, tick: s.tick }); } // à bout de souffle : le roulier laisse souffler sa bête
    const a = Math.max(0, Math.min(len(c.r) - 1, nk - c.d)) * 2; if (side) by.splice(0, 2); else { c.k = nk; delete c.by; delete c.kb; }
    advance(s, c, at, nx, ny, back ? P[a] : ox, back ? P[a + 1] : oy);
    const b = bogRoll(s, c, mud, ld, up); if (b) { c.bog = b; c.bt = 0; s.events.push({ t: 'cart_bog', id: c.id, x: c.cx, y: c.cy, mud, tick: s.tick }); } // les roues s'enfoncent
    if (wearStep(s, c, mud, ld, side) === 3) { wreck(s, c); continue; } // usure, roue qui cède, charrette qui verse ; perdue : épave
    const q = !b && !back && !stuckOf(c) && !haltsOf(c.r).some((h) => h.k === c.k) && trot(s, c, pl, mud); if (q) { c.k += c.d; advance(s, c, at, q[0], q[1], c.x, c.y); if (wearStep(s, c, mud, ld, 0) === 3) wreck(s, c); } // bonne route, peu de charge, droit devant, pas de halte ici : il trotte
  }
  index(s);
  return moving;
}
stepCarts.items = ITEM_OF; // clé d'objet de chaque marchandise (cart_jobs.js : le chargement ouvert comme un coffre)
stepCarts.sink = (s, c) => { const he = s.ext[c.h]; if (he) delete he.cart; c.g = {}; c.c = 0; removePile(s, pileAt(s, c.cx, c.cy)); if (c.st < 2) wreck(s, c, 1); c.rot = 99; c.off = 1; index(s); }; stepCarts.index = index; stepCarts.place = place; stepCarts.trade = trade; stepCarts.margin = margin; // reprise de partie : refaire la table des cases occupées
stepCarts.shove = (s, w, from) => { const ok = shove(s, w, from); index(s); return ok; }; // le héros pousse l'épave (interact_world.js)
stepCarts.rot = (s) => stepCartsDay(s, true); // épave démontée : elle disparaît tout de suite

// Un jour de jeu : les épaves pourrissent (pluie x3) puis ne sont plus qu'un tas de bois ; une écurie rachète un cheval.
// Sauvegarde : les compteurs à zéro ne s'écrivent pas (lus avec | 0), l'usure garde un dixième.
function tidy(c) { for (const k of ['idle', 'due', 'aid']) if (!c[k]) delete c[k]; for (const k of ['wr', 'bd', 'dry']) if (c[k]) c[k] = Math.round(c[k] * 10) / 10; }
export function stepCartsDay(s, only = false) {
  const L = cartsOf(s), rain = s.weather === 2 || s.weather === 3; let alive = 0;
  if (!only) for (const c of stepCartersDay(s, L)) { const he = s.ext[c.h]; if (he) delete he.cart; s.events.push({ t: 'cart_left', id: c.id, x: c.cx, y: c.cy, tick: s.tick }); } // six aubes sans meneur : on dételle, la charrette est perdue
  for (let i = L.length - 1; i >= 0; i--) {
    const c = L[i]; if (c.st < 2) { alive++; tidy(c); continue; }
    if (!only) c.rot += rain ? 3 : 1;
    if (c.rot < CARAVAN.rot) continue;
    if (c.rot < 99) dropAt(s, c.cx, c.cy, { plank: 2, log: 3 });
    if (c.rot < 99) s.events.push({ t: 'cart_rot', id: c.id, x: c.cx, y: c.cy, tick: s.tick });
    L.splice(i, 1);
  }
  if (!only) stepStudDay(s); // les poulains des écuries deviennent chevaux
  index(s); if (only || salvageDay(s, alive < CARAVAN.start) || alive >= CARAVAN.start + (stepCarts.more ? stepCarts.more(s) : 0) || s.day % 3) return alive; // une épave encore saine vaut mieux qu'une neuve
  const B = buildCart(s), e = B && NODE[B.T.key][0]; if (!e) return alive; // un bourg à charrons fait une charrette, le cheval vient d'un éleveur
  const c = { id: L.reduce((m, q) => Math.max(m, q.id), 0) + 1, r: e[0], d: e[1], k: 0, g: {}, c: 40, st: 1, w: 0, rot: 0, h: -1, ax: B.ax };
  if (B.rim) c.rim = 1;
  c.k = c.d > 0 ? 0 : len(c.r) - 1; place(s, c); harness(s, c, B.lv); c.own = B.T.id; c.drv = -1; relieve(s, c); L.push(c);
  s.events.push({ t: 'cart_new', id: c.id, town: B.T.id, rim: B.rim, lv: B.lv, tick: s.tick }); return alive + 1;
}
