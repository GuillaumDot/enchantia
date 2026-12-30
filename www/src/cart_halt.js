// www/src/cart_halt.js — Points de collecte et haltes des attelages aux lieux de regroupement (pur, sans Three ni aléa). Un lieu
// relié à une grande route par son sentier (settle_sites : t.path) est un arrêt : au camp de bûcherons on charge du bois et des
// planches, à la mine du minerai, aux cabanes du lac du poisson, au pavillon de chasse de la viande, au camp des rouliers des étoffes
// et des herbes, au relais de la bière et du pain. Le roulier ne monte au lieu que si la marchandise se revendra bien là où il va et
// qu'il a de la place : collecte rapide (une demi-heure au plus), payée au bourg dont le lieu dépend (rien ne se perd). Le soir
// (dès 16 h) l'attelage qui passe devant le relais, le péage ou le camp des rouliers y monte pour la nuit plutôt que de dormir
// sur la route. Un lieu abandonné (wild.js : grid.wild) ne vend plus rien ; un repaire de brigands n'est jamais un arrêt.
// Le chemin monte par le sentier (c.by, cases du cheval) jusqu'à la cour ; au départ, l'attelage fait le tour de sa caisse par
// la cour ou le sentier double et redescend à la route (c.kb : case de l'embranchement). c.hs : lieu visé (+) ou quitté (-),
// c.hb : arrêté dans la cour, c.hv : lieu déjà visité ce voyage (effacé à l'arrivée au bourg).
import { SITES } from './settle_sites.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { TC, cellAt } from './settle_grid.js';
import { PATHS, roadLen as len } from './cart_road.js';
import { lanePath } from './cart_lane.js';
import { solidAt } from './collide.js';
import { goodPrice, townPay } from './economy.js';
import { placeOf } from './wild.js';
import { mineOffer, mineWants, mineDeal } from './mine_trade.js';
import { haulLeft, haulTake } from './farm_haul.js'; // la vraie réserve du lieu

export const HALT = Object.freeze({ load: 36, take: 8, dwell: 0.4, eve: 16, dawn: 6, cheap: 0.7, gain: 1.2, room: 4 });
const SELL = { lumber: [5, 6], mine: [7], fisher: [3], hunt: [2], nomad: [10, 11], inn: [4, 1] }; // ce que chaque lieu fournit (economy.GOODS)
const NIGHT = new Set(['inn', 'nomad', 'tower']); // où l'on dort à l'abri
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

let STOPS = null; // route -> [{ i: indice du lieu, k: indice de l'embranchement, town: id du bourg tuteur }]
export function haltsOf(r) {
  if (!STOPS) {
    STOPS = PATHS.map(() => []);
    SITES.forEach((t, i) => {
      if (!t.path || !t.path.length || t.kind === 'bandit' || !(SELL[t.kind] || NIGHT.has(t.kind))) return;
      const p = t.path, ex = p[p.length - 2], ey = p[p.length - 1]; let br = -1, bk = 0, bd = 3;
      PATHS.forEach((P, r) => { for (let k = 0; k < P.length; k += 2) { const d = cheb(P[k], P[k + 1], ex, ey); if (d < bd && !len.inLane(r, k / 2)) { bd = d; br = r; bk = k / 2; } } });
      if (br < 0) return;
      let tn = -1, td = 1e9; for (const T of SETTLEMENTS) if (T.r > 0) { const d = Math.hypot(T.x - t.x, T.y - t.y); if (d < td) { td = d; tn = T.id; } }
      STOPS[br].push({ i, k: bk, town: tn });
    });
  }
  return STOPS[r] || [];
}
haltsOf.town = (s, st) => st.town; // power_camp.js : un camp peut changer de patron
haltsOf.reset = () => { STOPS = null; }; // une route a changé de tracé (way_net.js)

// Chemin du cheval jusqu'à (gx, gy) par le lieu et son sentier (cases du lieu, jamais à travers sa propre caisse ni une autre).
function wayTo(s, c, gx, gy, avoid = false) {
  const K = (x, y) => (x + 8192) * 16384 + y + 8192, from = new Map([[K(c.x, c.y), -1]]), q = [c.x, c.y], A = s.wt && s.wt.cartAt, R = cheb(c.x, c.y, gx, gy) + 6;
  for (let h = 0; h < q.length && q.length < 4000; h += 2) {
    const x = q[h], y = q[h + 1];
    if (x === gx && y === gy) { const out = []; for (let k = K(x, y); k !== K(c.x, c.y); k = from.get(k)) out.unshift(Math.floor(k / 16384) - 8192, (k % 16384) - 8192); return out; }
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, k = K(nx, ny), o = A && A.get(nx * 4096 + ny); if (from.has(k) || cheb(nx, ny, gx, gy) > R || cellAt(nx, ny) === TC.NONE || (avoid && !(nx === gx && ny === gy) ? s.blocked(nx, ny, c.h) : solidAt(s, nx, ny)) || (o && (o !== c || (nx === c.cx && ny === c.cy)))) continue;
      if (dx && dy && (solidAt(s, x + dx, y) || solidAt(s, x, y + dy))) continue;
      from.set(k, K(x, y)); q.push(nx, ny);
    }
  }
  return null;
}
function yardOf(s, st) { // la cour : la case libre du lieu la plus proche de son centre, hors des places de ses habitants
  const t = SITES[st.i], A = new Set(t.anchors.map((a) => a.x * 4096 + a.y)); let best = null, bd = 1e9;
  for (let y = t.y - t.r - 1; y <= t.y + t.r + 1; y++) for (let x = t.x - t.r - 1; x <= t.x + t.r + 1; x++) {
    const d = Math.hypot(x - t.x, y - t.y); if (d >= bd || d < 1.5 || cellAt(x, y) === TC.NONE || A.has(x * 4096 + y) || s.blocked(x, y, -1)) continue;
    if (D8.filter(([dx, dy]) => !solidAt(s, x + dx, y + dy)).length < 4) continue; // de quoi faire le tour de sa caisse
    bd = d; best = [x, y];
  }
  return best;
}
const busy = (s, c, i) => { for (const q of s.w.carts) if (q !== c && q.st < 2 && Math.abs(q.hs | 0) === i + 1) return true; return false; }; // un attelage à la fois sur un sentier
const loadOf = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const destOf = (c) => { const key = c.d > 0 ? ROADS[c.r].b : ROADS[c.r].a; const T = SETTLEMENTS.find((t) => t.key === key); return T && T.r > 0 ? T : null; };
const open = (s, t) => { const L = s.grid && s.grid.wild, p = placeOf(t.x, t.y); return !L || p < 0 || !(L[p] >= 1); }; // un lieu vidé ne vend plus

// Ce que le lieu vend à c avec profit : [[bien, unités, prix]] (vide : rien d'intéressant).
function offer(s, c, st) {
  const t = SITES[st.i], U = destOf(c), out = []; if (!SELL[t.kind] || !U || !open(s, t)) return out;
  if (t.kind === 'mine') return mineOffer(s, c, t, U, HALT.gain); // le tas réel du carreau, payé à la caisse de la mine (mine_trade.js)
  let room = HALT.load - loadOf(c);
  for (const k of SELL[t.kind]) { const p = goodPrice(s, haltsOf.town(s, st), k) * HALT.cheap, have = haulLeft(s, st.i, k); if (room >= HALT.room && have >= 1 && goodPrice(s, U.id, k) > p * HALT.gain && c.c >= p * 2) { const n = Math.min(HALT.take, room, have); out.push([k, n, p]); room -= n; } }
  return out;
}

// À l'embranchement d'un lieu : y monter ? (charge à prendre, ou la nuit qui vient près d'un abri). true : le chemin est pris.
export function haltAt(s, c, hour) {
  if (c.hs || c.by || c.st !== 0) return false;
  for (const st of haltsOf(c.r)) {
    if (st.k !== c.k || c.hv === st.i + 1 || busy(s, c, st.i)) continue;
    const t = SITES[st.i], night = NIGHT.has(t.kind) && hour >= HALT.eve && open(s, t);
    if (!night && !offer(s, c, st).length && !mineWants(s, c, t).length) continue; // une mine qui manque de vivres ou de bois : on monte aussi lui vendre
    const y = yardOf(s, st), way = y && wayTo(s, c, y[0], y[1]); if (!way || !way.length) continue;
    c.by = way; c.kb = c.k; c.hs = st.i + 1; c.hn = night ? 1 : 0; c.stuck = 0;
    s.events.push({ t: 'cart_halt', id: c.id, site: t.key, night: c.hn, x: c.x, y: c.y, tick: s.tick });
    return true;
  }
  return false;
}

// Chaque pas d'un attelage qui monte, charge ou redescend. true : la minute est prise (caravan.stepCarts passe au suivant).
export function haltStep(s, c, hour) {
  if (!c.hs) return false;
  if (c.hs < 0) { // on redescend : un passant qui ne s'écarte pas, on refait le chemin autour de lui ; à la route, on reprend ; elle n'est pas là (vieille partie, route refaite) : on refait la fin du chemin
    if (c.by && !c.by.length) { const P = lanePath(s, c.r, c.d); if (cheb(P[c.kb * 2], P[c.kb * 2 + 1], c.x, c.y) > 1) haltStep.dodge(s, c); }
    if (!c.by) { c.hv = -c.hs; delete c.hs; } else if ((c.stuck | 0) >= 12 && c.by.length && haltStep.dodge(s, c, true)) c.stuck = 0;
    return false;
  }
  if (c.by && c.by.length) { if ((c.stuck | 0) < 10) return false; c.by.length = 0; } // en chemin vers la cour ; quelqu'un y reste planté : on s'arrête là
  const st = haltsOf(c.r).find((q) => q.i === c.hs - 1);
  if (!c.hb) { // arrivé dans la cour : on charge, ou on dételle pour la nuit
    c.hb = 1; c.st = 1; const now = s.day * 24 + hour;
    if (st && SITES[st.i].kind === 'mine') mineDeal(s, c, SITES[st.i], offer(s, c, st)); // vendre ce qui manque au coron, charger le minerai
    else if (st) for (const [k, n0, p] of offer(s, c, st)) { const n = haulTake(s, st.i, k, Math.min(n0, Math.floor(c.c / Math.max(0.1, p)))); if (n <= 0) continue; c.g[k] = (c.g[k] | 0) + n; c.c -= n * p; townPay(s, haltsOf.town(s, st), n * p); if (haltAt.flow) haltAt.flow(s, c, 100 + st.i, k, n); }
    c.w = c.hn ? (hour >= 12 ? (s.day + 1) * 24 : s.day * 24) + HALT.dawn : now + HALT.dwell;
    s.events.push({ t: 'cart_stop', id: c.id, site: st ? SITES[st.i].key : '', night: c.hn | 0, x: c.x, y: c.y, tick: s.tick });
    return true;
  }
  const k = c.kb !== undefined ? c.kb : c.k, W = down(s, c, lanePath(s, c.r, c.d), k); // on repart : le tour de la caisse, puis le sentier
  if (!W) { if ((c.stuck = (c.stuck | 0) + 1) < 60) return true; c.by = []; c.kb = k; } // la cour encombrée : on attend qu'elle se libère
  else { c.by = W[0].slice(0, -2); c.kb = W[1]; }
  c.hs = -c.hs; delete c.hb; delete c.hn; c.stuck = 0;
  return false;
}
// Redescendre à la voie P : par la case k0, sinon l'une des trois suivantes, quand k0 est sous sa propre caisse (cour collée à la route)
// ou qu'on n'y arriverait qu'en passant d'abord sur la case d'après (il lui faudrait se retourner d'un bloc). Rend [chemin, indice] ou null.
function down(s, c, P, k0, avoid = false) {
  const n = P.length / 2;
  for (let j = 0; j < 4; j++) {
    const k = k0 + j * c.d, q = k + c.d; if (!(k >= 0 && k < n)) break;
    const w = wayTo(s, c, P[k * 2], P[k * 2 + 1], avoid); if (!w) continue;
    const a = w.length - 4, px = a >= 0 ? w[a] : c.x, py = a >= 0 ? w[a + 1] : c.y; if (q >= 0 && q < n && px === P[q * 2] && py === P[q * 2 + 1]) continue;
    return [w, k];
  }
  return null;
}
// Un autre attelage sur le sentier ou dans la cour : on refait le chemin autour de lui (cart_turn.meet). false : pas de passage.
haltStep.dodge = (s, c, avoid = false) => {
  if (!(c.hs > 0 && c.by && c.by.length)) { const W = down(s, c, lanePath(s, c.r, c.d), c.kb, avoid); if (!W) return false; c.by = W[0].slice(0, -2); c.kb = W[1]; return true; }
  const way = wayTo(s, c, c.by[c.by.length - 2], c.by[c.by.length - 1], avoid); if (!way) return false;
  c.by = way; return true;
};
