// www/src/cart_lift.js — Faire monter quelqu'un (pur, 0 DOM/Three/aléa). Un voyageur, un blessé que le roulier prend à son bord (cart_flag.js) :
// il quitte la route, pèse sur l'attelage (cart_load.rigKg), pousse quand les roues sont prises, et descend au plus près d'où il va, quand
// la charrette tourne ailleurs, s'arrête au bourg, verse ou se fait braquer. Son but (mind.js) l'attend : il le reprend à pied.
// État sauvegardé : c.ps = [indices à bord] ; ext.lift = [charrette, but x, y, chez lui x, y, route, sens, indice où il descend]. À bord,
// ext.cart = 0 (comme le batelier et le marcheur) : ni routine, ni but, ni repli de foule ne le déplace.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { PATHS, roadLen } from './cart_road.js';
import { cartsOf } from './caravan.js';
import { lend } from './carter.js';
import { rigCells, sideOf } from './cart_clear.js';

const FL = MATH_CAPS.FLAGS, N = {}, ID = 0, TX = 1, TY = 2, HX = 3, HY = 4, R = 5, D = 6, K = 7;
export const LIFT = Object.freeze({ seats: 2, near: 3, keep: 6, far: 8, town: 20, home: 40 }); // places ; arrivé ; cases gagnées sans quoi il descend ; un bourg plus loin vaut la peine ; il va dans ce bourg ; il rentre dormir chez lui
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const aboard = (s, i) => { const e = s.ext[i]; return !!(e && e.lift); };

// Ce que la charrette c rapproche de (x, y) : { gain (cases), left (ce qui reste à pied), k (indice où descendre ; hors route : plus loin) }.
export function rideGain(s, c, x, y) {
  const P = PATHS[c.r], n = roadLen(c.r), d0 = cheb(c.cx, c.cy, x, y), T = SETTLEMENTS[c.to]; let bk = c.k, bd = d0;
  for (let k = c.k + c.d; k >= 0 && k < n; k += c.d) { const d = cheb(P[k * 2], P[k * 2 + 1], x, y); if (d < bd) { bd = d; bk = k; } }
  if (T && T.r > 0) { const d = cheb(T.x, T.y, x, y); if (d < bd - LIFT.far) { bd = d; bk = c.d > 0 ? n : -1; } }
  return { gain: d0 - bd, left: bd, k: bk };
}

// i monte dans la charrette c, vers (x, y).
export function board(s, c, i, x, y) {
  const e = s.ext[i], n = getNpc(s, i, N), h = e.home || [n.gridX, n.gridY], g = rideGain(s, c, x, y);
  e.lift = [c.id, x, y, h[0], h[1], c.r, c.d, g.k]; e.cart = 0; e.home = [c.cx, c.cy]; (c.ps || (c.ps = [])).push(i);
  if (s.rt) delete s.rt[i]; setNpc(s, i, { gridX: c.cx, gridY: c.cy }); return true;
}
function free(s, i, e, x, y) { const L = e.lift; delete e.lift; if (e.walk) { e.home = [x, y]; return; } if (e.cart === 0) delete e.cart; e.home = [L[HX], L[HY]]; if (s.rt) delete s.rt[i]; }
// i descend de c. how : 'here' (arrivé) | 'far' (ce n'est plus son chemin) | 'inn' (nuit à l'auberge) | 'bad' (la charrette ne roule plus).
export function alight(s, c, i, how) {
  const e = s.ext[i], at = c.ps ? c.ps.indexOf(i) : -1; if (at >= 0) { c.ps.splice(at, 1); if (!c.ps.length) delete c.ps; } if (!e || !e.lift) return false;
  const q = s.blocked ? sideOf(s, rigCells(s), c, i, c.cx, c.cy) : null, x = q ? q[0] : c.cx, y = q ? q[1] : c.cy;
  if (e.walk) { e.walk[0] = c.r; e.walk[1] = c.d; e.walk[2] = c.k; } // un marcheur des routes repart d'ici
  free(s, i, e, x, y); setNpc(s, i, { gridX: x, gridY: y });
  s.events.push({ t: 'cart_off', idx: i, id: c.id, how, x, y, tick: s.tick }); return true;
}

function night(s, c, i, e, L) { // le roulier dort à l'auberge (inn_stay.js) : son voyageur rentre s'il habite à côté, y prend un lit s'il peut le payer, sinon dort sous la bâche
  const G = (s.ext[c.drv] || L).lg, h = e.house || [L[HX], L[HY]]; if (!G || e.walk) return ''; if (cheb(c.cx, c.cy, h[0], h[1]) <= LIFT.home) return 'here'; return s.minute % 10 < 2 && stepLift.lodge && stepLift.lodge(s, i, G[0]) ? 'inn' : '';
}
function ride(s, c, i) { // une minute à bord : '' s'il reste, sinon pourquoi il descend
  const e = s.ext[i], n = getNpc(s, i, N), f = n.bitFlags, L = e.lift;
  if (c.st >= 2 || c.drv < 0 || c.tip > 0 || c.bk > 0 || c.rob !== undefined || c.fl !== undefined || f & (FL.COMBAT | FL.FLEE | FL.PRISON)) return 'bad';
  const d = cheb(c.cx, c.cy, L[TX], L[TY]); if (d <= LIFT.near) return 'here'; if (c.st === 1) { const w = night(s, c, i, e, L); if (w) return w; }
  if (c.st === 1 && (c.k === 0 || c.k === roadLen(c.r) - 1)) return d <= LIFT.town ? 'here' : 'far'; // la charrette fait halte au bourg
  if (L[R] !== c.r || L[D] !== c.d) { const g = rideGain(s, c, L[TX], L[TY]); if (g.gain < LIFT.keep) return 'far'; L[R] = c.r; L[D] = c.d; L[K] = g.k; } // carrefour, demi-tour
  if (!c.by && (c.k - L[K]) * c.d >= 0) return 'here';
  if (c.bog > 0 && !(f & FL.ASLEEP)) lend(s, c.id, [i]); // il descend pousser à la roue
  return '';
}
// Une minute de jeu (world_tick.stepWorld), après les attelages. Retourne le nombre de voyageurs à bord.
export function stepLift(s) {
  let n = 0; const T = transientOf(s);
  for (const c of cartsOf(s)) {
    if (!c.ps) continue;
    for (const i of c.ps.slice()) {
      const e = s.ext[i], q = getNpc(s, i, N), ok = e && e.lift && e.lift[ID] === c.id;
      if (!ok || !(q.bitFlags & FL.ALIVE) || e.follow) { c.ps.splice(c.ps.indexOf(i), 1); if (!c.ps.length) delete c.ps; if (ok) free(s, i, e, c.cx, c.cy); continue; } // mort, ou parti avec le héros
      const how = ride(s, c, i); if (how) { alight(s, c, i, how); continue; }
      if (q.gridX !== c.cx || q.gridY !== c.cy) setNpc(s, i, { gridX: c.cx, gridY: c.cy }); e.home[0] = c.cx; e.home[1] = c.cy; n++;
    }
  }
  if (T.liftD !== s.day) { T.liftD = s.day; const L = cartsOf(s); s.ext.forEach((e, i) => { if (e && e.lift && !L.some((c) => c.ps && c.ps.includes(i))) { const q = getNpc(s, i, N); free(s, i, e, q.gridX, q.gridY); } }); } // sa charrette n'existe plus
  return n;
}
