// www/src/cart_turn.js — Manœuvres des attelages (pur, sans Three ni aléa). Un cheval attelé ne se retourne pas sur place et une
// charrette ne saute pas de case : pour faire demi-tour, le cheval passe par une case libre à côté de lui et de la caisse, et la
// charrette pivote derrière lui (boucle en trois temps) ; au départ du relais, l'attelage rejoint la voie de la route choisie par les
// rues (pas de saut d'une porte à l'autre) ; devant un passant, il attend qu'il s'écarte, puis le contourne ; devant un attelage de
// face, il se range sur le bas-côté pour le croiser ; au relais, une baie prise : il se gare dans la rue, juste derrière.
// Les détours passent par c.by (cases du cheval) et c.kb (indice où il reprend la route), comme le doublement de caravan.js.
import { PATHS, roadLen as len, detour } from './cart_road.js';
import { nudge, solidAt } from './collide.js';
import { haltStep } from './cart_halt.js';

export const CPV = 1; // version des tracés : 1 = les routes entrent dans les bourgs jusqu'au relais (cart_town.js)
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const cartOn = (s, x, y) => { const m = s.wt && s.wt.cartAt; return (m && m.get(x * 4096 + y)) || null; };

// Vieilles parties : la route commençait à la porte ; les indices des attelages, marcheurs et cavaliers glissent de la voie ajoutée.
export function migrate(s, w) {
  const L = len.lane, sh = (r, k) => Math.min(len(r) - 1, k + (L[r] ? L[r][0] : 0));
  for (const c of w.carts || []) { c.k = sh(c.r, c.k); if (c.kb !== undefined) c.kb = sh(c.r, c.kb); }
  for (const i in s.ext) { const e = s.ext[i]; if (e) for (const a of [e.walk, e.ride]) if (a && L[a[0]]) a[2] = sh(a[0], a[2]); }
  w.cpv = CPV;
}

// Case où le cheval peut poser le sabot : ni décor ni eau, ni autre charrette ; un passant s'écartera (collide.nudge).
function open(s, c, x, y) { const o = cartOn(s, x, y); return !solidAt(s, x, y) && (!o || (o === c && (x !== c.cx || y !== c.cy))); } // jamais à travers sa propre caisse : on en fait le tour

// Chemin du cheval vers (gx, gy), au plus r cases autour de lui, sans couper un coin de mur ; cases sans le but.
export function joinTo(s, c, gx, gy, r = 8) {
  const W = 2 * r + 1, key = (x, y) => (x - c.x + r) * W + (y - c.y + r), from = new Map([[key(c.x, c.y), -1]]), q = [c.x, c.y];
  for (let h = 0; h < q.length && q.length < 600; h += 2) {
    const x = q[h], y = q[h + 1];
    if (x === gx && y === gy) { const out = []; for (let k = from.get(key(x, y)); k !== -1 && k !== key(c.x, c.y); k = from.get(k)) out.unshift(Math.floor(k / W) - r + c.x, (k % W) - r + c.y); return out; }
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny); if (cheb(nx, ny, c.x, c.y) > r || from.has(k) || !(open(s, c, nx, ny) || (nx === gx && ny === gy))) continue;
      if (dx && dy && (solidAt(s, x + dx, y) || solidAt(s, x, y + dy))) continue;
      from.set(k, key(x, y)); q.push(nx, ny);
    }
  }
  return null;
}

// Demi-tour en boucle si la case visée (k + d) est celle de la caisse : le cheval passe par une voisine commune libre.
export function uturn(s, c) {
  const P = PATHS[c.r], j = c.k + c.d; if (j < 0 || j >= len(c.r) || P[j * 2] !== c.cx || P[j * 2 + 1] !== c.cy) return false;
  const fx = c.x - c.cx, fy = c.y - c.cy, side = [];
  for (const [dx, dy] of D8) { const x = c.x + dx, y = c.y + dy; if (cheb(x, y, c.cx, c.cy) === 1 && !(x === c.cx && y === c.cy) && open(s, c, x, y)) side.push([x, y, Math.abs(dx * fx + dy * fy)]); }
  if (!side.length) return false; // pas la place : il recule tout droit (l'attelage se retourne d'un bloc)
  side.sort((a, b) => a[2] - b[2]); c.by = [side[0][0], side[0][1]]; c.kb = j; return true;
}

// Repartir sur la route r dans le sens d : on la rejoint au plus près (dans les rues du bourg), puis demi-tour s'il le faut.
export function aimAt(s, c, r, d) {
  const P = PATHS[r], n = len(r), lane = len.lane[r], from = d > 0 ? 0 : n - 1, span = Math.min(n, (d > 0 ? lane[0] : lane[1]) + 3);
  let bk = from, bd = 1e9;
  for (let j = 0; j < span; j++) { const k = from + j * d, dd = cheb(P[k * 2], P[k * 2 + 1], c.x, c.y); if (dd < bd) { bd = dd; bk = k; } }
  c.r = r; c.d = d; c.k = bk; delete c.by; delete c.kb; delete c.pk; delete c.hs; delete c.hb; delete c.hn;
  if (bd === 0) return uturn(s, c) ? 'turn' : 'on';
  const way = bd === 1 ? [] : joinTo(s, c, P[bk * 2], P[bk * 2 + 1]);
  if (way) { c.by = way; c.kb = bk; return 'join'; }
  return 'jump'; // rien ne mène à la voie : l'attelage y est posé (caravan.place au prochain pas)
}

// Retourner l'attelage là où il est (cul-de-sac, route barrée) : la boucle si la place le permet.
export function turnBack(s, c) { c.d = -c.d; delete c.by; delete c.kb; return uturn(s, c); }

// Dans les rues de son bourg d'arrivée ? (la baie du relais est prise : on se gare là)
export const nearEnd = (c) => (c.d > 0 ? c.k >= len(c.r) - 1 - len.lane[c.r][1] : c.k <= len.lane[c.r][0]);

// Un attelage w sur la case suivante : 'park' (relais plein, on se gare), 'wait', 'by' (on le croise ou le double par le côté),
// 'through' (de face dans une ruelle, après une longue attente : on se faufile, comme avant).
export function meet(s, c, w) {
  if (c.hs) return haltStep.dodge(s, c) ? 'by' : (c.stuck = (c.stuck | 0) + 1) > 20 ? 'through' : 'wait'; // sur le sentier d'un lieu : on refait le chemin autour de lui
  if (nearEnd(c) && len.inLane(c.r, c.k) && !(w.st === 0 && w.r === c.r && w.d === c.d)) return 'park'; // au relais, la place est prise (ou on y manœuvre) : on se gare là
  if (w.st === 0 && w.r === c.r && w.d === c.d) return 'wait'; // on le suit : il avance
  const way = detour(s, c, 2, (x, y) => open(s, c, x, y) && !s.blocked(x, y, c.h));
  if (way) { c.by = way; c.kb = c.k + 3 * c.d; return 'by'; }
  if ((c.stuck = (c.stuck | 0) + 1) > 6 && around(s, c)) return 'by';
  return c.stuck > 14 ? 'through' : 'wait';
}

// Contourner ce qui barre la case suivante (passant endormi, caisse poussée, autre attelage) : rejoindre la route 2 à 5 cases plus loin.
export function around(s, c) {
  const P = PATHS[c.r];
  for (let j = 2; j <= 5; j++) {
    const k = c.k + j * c.d; if (k < 0 || k >= len(c.r) || !open(s, c, P[k * 2], P[k * 2 + 1])) continue;
    const way = joinTo(s, c, P[k * 2], P[k * 2 + 1], 6); if (way && way.length <= 2 * (j + 3)) { c.by = way; c.kb = k; c.stuck = 0; return true; }
  }
  return false;
}

// Un être sur la case suivante : il s'écarte (comme devant le héros), sinon on patiente, puis on le contourne. Jamais à travers.
export function giveWay(s, c, nx, ny, stall) {
  if (nudge(s, nx, ny, c.h)) return true;
  if ((c.stuck = (c.stuck | 0) + 1) >= stall && !c.hs && around(s, c)) return false; // hors de la route (lieu) : on attend qu'il s'écarte
  return false;
}
