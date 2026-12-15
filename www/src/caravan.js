// www/src/caravan.js — Attelages réels sur les routes (pur, 0 DOM/Three ; aléa = graine). Jusqu'à 28 attelages, cheval et charrette
// indissociables : le cheval est une vraie bête de la simulation (on peut la tuer, les loups aussi), la charrette le suit d'une case
// et porte de vraies marchandises, prises dans le stock d'un bourg et payées, revendues là où elles manquent (economy.js).
// Ils roulent le jour, attendent la nuit aux portes des bourgs. Cheval tué : la charrette reste en travers de la route ; l'attelage
// suivant la pousse sur le bas-côté ; elle pourrit (plus vite sous la pluie) jusqu'à n'être qu'un tas de bois ; sa cargaison se fouille.
// Un bourg à écurie rachète un cheval quand sa caisse le permet. État sauvegardé : s.w.carts.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, nextItemUid, hash2D } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { worldOf, transientOf } from './climate.js';
import { GOODS, townOf, goodPrice } from './economy.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const CARAVAN = Object.freeze({ max: 28, start: 14, load: 36, dawn: 6, dusk: 19, rot: 8, horse: 140, stall: 5, float: 90 });
const BY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t])), ITEM_OF = ['wheat', 'bread', 'meat', 'fish', 'ale', 'log', 'plank', 'ore_iron', 'ingot_iron', 'hatchet', 'wool', 'herb'];

// Tracés continus des routes (les rares sauts de la liste de cases sont comblés), nœuds = bourgs et carrefours.
const PATHS = ROADS.map((r) => { const c = r.cells, p = [c[0], c[1]]; for (let k = 2; k < c.length; k += 2) { let x = p[p.length - 2], y = p[p.length - 1]; while (x !== c[k] || y !== c[k + 1]) { x += Math.sign(c[k] - x); y += Math.sign(c[k + 1] - y); p.push(x, y); } } return p; });
const NODE = {}; ROADS.forEach((r, i) => { (NODE[r.a] || (NODE[r.a] = [])).push([i, 1, r.b]); (NODE[r.b] || (NODE[r.b] = [])).push([i, -1, r.a]); }); // [route, sens, nœud d'arrivée]
const len = (r) => PATHS[r].length / 2;
export const cartsOf = (s) => worldOf(s).carts || (worldOf(s).carts = []);
const nodeOf = (c) => (c.d > 0 ? (c.k <= 0 ? ROADS[c.r].a : ROADS[c.r].b) : (c.k >= len(c.r) - 1 ? ROADS[c.r].b : ROADS[c.r].a)); // nœud où l'on se trouve / vers lequel on va
const dest = (c) => (c.d > 0 ? ROADS[c.r].b : ROADS[c.r].a);
const stockTown = (key) => (BY[key] && BY[key].r > 0 ? BY[key] : null);

function place(c) { // cases du cheval (x, y) et de la charrette (cx, cy), une case derrière
  const P = PATHS[c.r], n = len(c.r), k = Math.max(0, Math.min(n - 1, c.k)), b = Math.max(0, Math.min(n - 1, k - c.d));
  c.x = P[k * 2]; c.y = P[k * 2 + 1]; c.cx = P[b * 2]; c.cy = P[b * 2 + 1];
}

function index(s) { // cases prises par les charrettes (collisions) : s.wt.cartAt
  const m = transientOf(s).cartAt || (transientOf(s).cartAt = new Map()); m.clear();
  for (const c of cartsOf(s)) if (c.rot < 99) m.set(c.cx * 4096 + c.cy, c); // une épave coulée ou démontée ne gêne plus
  return m;
}
// Charrette (roulante ou épave) sur la case, sinon null.
export function cartAt(s, x, y) { const m = s.wt && s.wt.cartAt; return (m && m.get(x * 4096 + y)) || null; }

function harness(s, c) { // un vrai cheval, attelé : bête paisible, proie possible des loups
  const i = dispatchIntent(s, { type: 'spawn', npc: { gridX: c.x, gridY: c.y, zone: 1, faction: 3, bitFlags: FL.BEAST, beastVar: 3, stage: 0, copper: 0, hp: 120, maxHp: 120 } });
  if (i >= 0) s.ext[i] = { kind: 'horse', cart: c.id, calm: 1e12, home: [c.x, c.y] }; // fiche minimale (poids de sauvegarde)
  c.h = i; return i;
}

// Premier peuplement : `n` attelages répartis sur les routes (une route sur deux, puis les autres), chargés à vide.
export function populateCarts(s, n = CARAVAN.start) {
  const L = cartsOf(s); if (L.length) return L.length;
  for (let j = 0; j < n && j < CARAVAN.max; j++) {
    const r = (j * 2 + (j >= 8 ? 1 : 0)) % ROADS.length, d = j & 1 ? -1 : 1, h = hash2D(j, 0xca27, s.seed) >>> 0;
    const c = { id: j + 1, r, d, k: 0, g: {}, c: 60 + (h % 40), st: 1, w: 0, rot: 0, h: -1 };
    c.k = d > 0 ? 0 : len(r) - 1; place(c); harness(s, c); L.push(c);
  }
  index(s); return L.length;
}

const load = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const keep = (t, k) => Math.max(5, (t.pop | 0) * (k === 0 ? 2 : k === 1 ? 0.9 : k < 4 ? 0.3 : 0)); // ce qu'un bourg ne vend pas : huit jours de grain, le pain du lendemain
function margin(s, T, U, k) { const t = townOf(s, T.id); return t.g[k] < keep(t, k) + 1 ? 0 : goodPrice(s, U.id, k) - goodPrice(s, T.id, k) * 1.15; }
function towns(key, from, out = [], hop = 0) { // bourgs atteignables depuis le nœud (à travers les carrefours) : [premier tronçon, bourg]
  for (const e of NODE[key] || []) { if (e[2] === from) continue; const U = stockTown(e[2]); if (U) out.push([hop || e, U]); else if (hop === 0 || hop === e) towns(e[2], key, out, hop || e); }
  return out;
}

// Troc au bourg T avant de repartir vers U : la charrette cède ce qui manque ici, prend ce qui manque là-bas, valeur contre valeur
// aux prix du lieu ; la caisse du bourg (ou une ardoise limitée) ne règle que la différence. Retourne la valeur échangée.
function trade(s, c, T, U) {
  const t = townOf(s, T.id), buy = []; let room = CARAVAN.load, cost = 0, sold = 0;
  for (const k of GOODS.map((_, k) => k).filter((k) => margin(s, T, U, k) > 0).sort((a, b) => margin(s, T, U, b) - margin(s, T, U, a)).slice(0, 3)) {
    const p = goodPrice(s, T.id, k), n = Math.floor(Math.min(room, t.g[k] - keep(t, k), k === 0 ? 30 : 18)); if (n > 0) { buy.push([k, n, p]); room -= n; cost += n * p; } // le grain à pleine charge
  }
  let budget = cost + Math.max(0, t.c + (t.pop | 0) * 6); // ce que le bourg peut régler : ses propres marchandises, sa caisse, une ardoise
  for (const k in c.g) { const p = goodPrice(s, T.id, +k), n = Math.min(c.g[k], Math.floor(budget / Math.max(0.1, p))); if (n <= 0) continue; c.g[k] -= n; t.g[+k] += n; budget -= n * p; sold += n * p; if (!(c.g[k] > 0)) delete c.g[k]; }
  let purse = c.c + sold, free = CARAVAN.load - load(c), paid = 0;
  for (const [k, n0, p] of buy) { const n = Math.floor(Math.min(n0, free, purse / Math.max(0.1, p))); if (n <= 0) continue; t.g[k] -= n; c.g[k] = (c.g[k] | 0) + n; purse -= n * p; paid += n * p; free -= n; }
  t.c += paid - sold; c.c = purse;
  if (c.c > CARAVAN.float) { const spend = (c.c - CARAVAN.float) * 0.5; c.c -= spend; t.c += spend; } // auberge, charron, fourrage : les gains du roulier reviennent aux bourgs
  return sold + paid;
}

function depart(s, c, key) { // au bourg (ou au carrefour) : choisir la destination la plus profitable, troquer, repartir
  const T = stockTown(key), opts = towns(key, T ? null : (c.d > 0 ? ROADS[c.r].a : ROADS[c.r].b));
  if (!opts.length) { c.d = -c.d; return; } // cul-de-sac : demi-tour
  let best = opts[(c.id + s.day) % opts.length], bm = 0;
  if (T) {
    for (const o of opts) { // marge espérée, partagée entre les attelages déjà en route vers ce bourg
      let m = 0, n = 1; for (let k = 0; k < GOODS.length; k++) m += Math.max(0, margin(s, T, o[1], k)) + (c.g[k] > 0 ? goodPrice(s, o[1].id, k) * 0.3 : 0);
      for (const q of cartsOf(s)) if (q !== c && q.st === 0 && q.to === o[1].id) n++;
      if (m / n > bm) { bm = m / n; best = o; }
    }
    trade(s, c, T, best[1]);
  }
  const [r, d] = best[0]; c.r = r; c.d = d; c.k = d > 0 ? 0 : len(r) - 1; c.st = 0; c.stuck = 0; c.to = best[1].id;
}

function wreck(s, c) { // cheval mort : la charrette reste où elle est, sa cargaison devient un tas fouillable
  c.st = 2; c.h = -1; c.rot = 0;
  const inv = {}; for (const k in c.g) if (c.g[k] >= 1) inv[ITEM_OF[k]] = Math.floor(c.g[k]); if (c.c >= 1) inv.copper = Math.floor(c.c);
  c.g = {}; c.c = 0;
  if (Object.keys(inv).length) s.structures.push({ uid: nextItemUid(s), kind: 'drop', key: 'pile', n: 1, inv, x: c.cx, y: c.cy, hp: 1, max: 1, dt: 0, broken: false });
  s.events.push({ t: 'cart_wreck', id: c.id, x: c.cx, y: c.cy, tick: s.tick });
}

function shove(s, w, from) { // l'épave est poussée sur le bas-côté (première case libre hors chaussée, jusqu'à trois cases) ; sur un pont, elle bascule à l'eau
  let sink = false;
  for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = w.cx + dx, y = w.cy + dy, v = s.cellAt ? s.cellAt(x, y) : 0;
    if (r === 1 && (v & 15) === 4) sink = true;
    if ((v >> 22) & 1 || (s.blocked && s.blocked(x, y)) || cartAt(s, x, y) || (x === from.x && y === from.y)) continue;
    for (const st of s.structures) if (st.kind === 'drop' && st.inv && st.x === w.cx && st.y === w.cy) { st.x = x; st.y = y; }
    w.cx = x; w.cy = y; w.off = 1; s.events.push({ t: 'cart_push', id: w.id, x, y, tick: s.tick }); return true;
  }
  if (!sink) return false;
  for (const st of s.structures) if (st.kind === 'drop' && st.inv && st.x === w.cx && st.y === w.cy) { st.inv = {}; st.broken = true; } // la cargaison part au fil de l'eau
  w.rot = 99; w.off = 1; s.events.push({ t: 'cart_push', id: w.id, x: w.cx, y: w.cy, sunk: 1, tick: s.tick }); return true;
}

// Une minute de jeu : chaque attelage avance d'une case, s'arrête la nuit, commerce à l'arrivée. Retourne le nombre d'attelages en route.
export function stepCarts(s) {
  const L = cartsOf(s), hour = s.minute / 60, day = hour >= CARAVAN.dawn && hour < CARAVAN.dusk; let moving = 0;
  const at = index(s);
  for (const c of L) {
    if (c.st >= 2) continue;
    const n = c.h >= 0 ? getNpc(s, c.h, N) : null;
    const he = (c.h >= 0 && s.ext[c.h]) || {};
    if (!n || !(n.bitFlags & FL.ALIVE) || he.cart !== c.id || he.follow || he.tamed) { delete he.cart; wreck(s, c); continue; } // cheval mort, ou dételé et emmené : la charrette reste là
    if (n.bitFlags & (FL.COMBAT | FL.FLEE)) continue; // attaqué : l'attelage s'immobilise
    if (c.st === 1) { if (day && s.day * 24 + hour >= c.w) depart(s, c, nodeOf(c)); else { if (n.gridX !== c.x || n.gridY !== c.y) setNpc(s, c.h, { gridX: c.x, gridY: c.y }); continue; } } // à l'arrêt, le cheval reste dans ses brancards
    const last = c.d > 0 ? len(c.r) - 1 : 0;
    if (c.k === last) { // arrivée : au bourg on décharge et on attend ; au carrefour on enchaîne
      const key = dest(c), T = stockTown(key);
      if (T) { c.st = 1; c.w = s.day * 24 + hour + 1 + (c.id % 3); if (s.playerIdx >= 0 && Math.abs(c.x - s.dv.getInt16(s.playerIdx * 64 + 4, true)) < 40 && Math.abs(c.y - s.dv.getInt16(s.playerIdx * 64 + 6, true)) < 40) s.events.push({ t: 'cart_in', id: c.id, town: T.id, x: c.x, y: c.y, tick: s.tick }); continue; } // le troc se fait avant de repartir
      depart(s, c, key);
    }
    if (!day) { c.st = 1; c.w = 0; continue; } // la nuit tombe en chemin : on dételle sur place jusqu'à l'aube
    const P = PATHS[c.r], nk = c.k + c.d, nx = P[nk * 2], ny = P[nk * 2 + 1], w = at.get(nx * 4096 + ny);
    if (w && w.st === 2 && !shove(s, w, c)) { if (++c.stuck > 30) { c.d = -c.d; c.stuck = 0; } continue; } // épave en travers : on pousse, sinon on attend, puis demi-tour
    if (s.blocked && s.blocked(nx, ny, c.h) && !(w && w.st < 2) && ++c.stuck < CARAVAN.stall) continue; // un passant : on patiente quelques instants
    c.stuck = 0; c.k = nk; place(c); moving++;
    setNpc(s, c.h, { gridX: c.x, gridY: c.y }); const e = s.ext[c.h]; e.home[0] = c.x; e.home[1] = c.y;
  }
  index(s);
  return moving;
}
stepCarts.index = index; // reprise de partie : refaire la table des cases occupées
stepCarts.shove = (s, w, from) => { const ok = shove(s, w, from); index(s); return ok; }; // le héros pousse l'épave (interact_world.js)
stepCarts.rot = (s) => stepCartsDay(s, true); // épave démontée : elle disparaît tout de suite

// Un jour de jeu : les épaves pourrissent (pluie x3) puis ne sont plus qu'un tas de bois ; une écurie rachète un cheval.
export function stepCartsDay(s, only = false) {
  const L = cartsOf(s), rain = s.weather === 2 || s.weather === 3; let alive = 0;
  for (let i = L.length - 1; i >= 0; i--) {
    const c = L[i]; if (c.st < 2) { alive++; continue; }
    if (!only) c.rot += rain ? 3 : 1;
    if (c.rot < CARAVAN.rot) continue;
    if (c.rot < 99) s.structures.push({ uid: nextItemUid(s), kind: 'drop', key: 'pile', n: 1, inv: { plank: 2, log: 3 }, x: c.cx, y: c.cy, hp: 1, max: 1, dt: 0, broken: false });
    if (c.rot < 99) s.events.push({ t: 'cart_rot', id: c.id, x: c.cx, y: c.cy, tick: s.tick });
    L.splice(i, 1);
  }
  index(s); if (only || alive >= CARAVAN.start || s.day % 3) return alive;
  for (const T of SETTLEMENTS) { // une écurie, de quoi payer et nourrir la bête : un nouvel attelage prend la route
    if (!T.r || !(T.lots || []).some((l) => l.loc === 'stable')) continue;
    const t = townOf(s, T.id), e = (NODE[T.key] || [])[0]; if (!t || !e || t.c < CARAVAN.horse || t.g[0] < 10) continue;
    t.c -= CARAVAN.horse; t.g[0] -= 6;
    const c = { id: L.reduce((m, q) => Math.max(m, q.id), 0) + 1, r: e[0], d: e[1], k: 0, g: {}, c: 40, st: 1, w: 0, rot: 0, h: -1 };
    c.k = c.d > 0 ? 0 : len(c.r) - 1; place(c); harness(s, c); L.push(c);
    s.events.push({ t: 'cart_new', id: c.id, town: T.id, tick: s.tick }); return alive + 1;
  }
  return alive;
}
