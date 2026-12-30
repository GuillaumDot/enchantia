// www/src/npc_path.js — Chemins des PNJ et des bêtes (pur, 0 DOM/Three/aléa) : pas direct si la voie est libre, sinon
// parcours en largeur borné sur les cases statiques (murs, maisons, eau) mis en cache dans l'état de routine r.path.
// Les autres PNJ ne bloquent qu'au moment du pas (on attend ou on contourne), jamais le calcul du chemin.
import { getNpc, setNpc } from './state.js';
import { politeStep, canYield, makeWay } from './crowd.js'; import { occupantAt } from './collide.js'; import { downOf } from './balance.js';
import { isBodySolid } from './body_col.js';
import { waterDrag } from './elem_water.js';

const R = 18, W = 2 * R + 1, MAX_NODES = 900;

const wall = (s, x, y, i) => !!(s.blocked && s.blocked(x, y) && !(s.ford && s.ford(x, y, i))); // décor seul (collide.js sans self ; i passe le gué s'il y a pied) : les êtres sont gérés par busy()

// Case occupée par un vivant (hors soi) ou par le joueur.
export function occupied(s, x, y, self) { // lecture brute des trois champs (state.js : gridX +4, gridY +6, bitFlags +32) : appelée à chaque pas de chacun
  const d = s.dv;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += 64) if (j !== self && d.getInt16(b + 4, true) === x && d.getInt16(b + 6, true) === y && isBodySolid(s, j)) return true;
  return false;
}

// Chemin (liste plate [x0,y0,x1,y1…] sans la case de départ) vers (gx, gy) ou vers la case atteignable la plus proche.
const DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1], FROM = new Int32Array(W * W), QUEUE = new Int32Array(W * W), SHUT = new Uint8Array(W * W); // un parcours à la fois : les mêmes tableaux resservent
const parked = (s, x, y, i) => { const C = s.wt && s.wt.cartAt, c = C && C.size ? C.get(x * 4096 + y) : null; return !!c && c.st > 0 && c.h !== i && c.drv !== i; }; // une charrette garée ou une épave : on en fait le tour, on ne l'attend pas
export function findPath(s, i, x0, y0, gx, gy, no) { // no : case à éviter (x * 4096 + y), une charrette garée ou quelqu'un qui ne bouge pas
  const from = FROM.fill(-2), q = QUEUE, shut = SHUT.fill(0), bar = (k, x, y) => (shut[k] || (shut[k] = wall(s, x, y, i) || (!(x === gx && y === gy) && parked(s, x, y, i)) ? 2 : 1)) === 2; // bar : le mur d'une case, lu une seule fois par parcours
  let qh = 0, qt = 0, best = R * W + R, bh = Math.max(Math.abs(gx - x0), Math.abs(gy - y0));
  from[best] = -1; q[qt++] = best;
  while (qh < qt && qt < MAX_NODES) {
    const k = q[qh++], c = k % W, l = (k / W) | 0, x = c - R + x0, y = l - R + y0, h = Math.max(Math.abs(gx - x), Math.abs(gy - y));
    if (h < bh) { bh = h; best = k; } if (!h) break;
    for (let d = 0; d < 8; d++) {
      const dx = DX[d], dy = DY[d]; if (c + dx < 0 || c + dx >= W || l + dy < 0 || l + dy >= W) continue;
      const nk = k + dy * W + dx, nx = x + dx, ny = y + dy; if (from[nk] !== -2 || nx * 4096 + ny === no || bar(nk, nx, ny)) continue;
      if (dx && dy && (bar(k + dx, nx, y) || bar(k + dy * W, x, ny))) continue; // pas de diagonale à travers un angle de mur
      from[nk] = k; q[qt++] = nk;
    }
  }
  const out = [];
  for (let k = best; from[k] >= 0; k = from[k]) out.push(((k / W) | 0) - R + y0, (k % W) - R + x0);
  return out.reverse();
}

const line = (s, x, y, fx, fy, i) => { const k = Math.max(Math.abs(fx - x), Math.abs(fy - y)); for (let t = 1; t < k; t++) if (wall(s, Math.round(x + ((fx - x) * t) / k), Math.round(y + ((fy - y) * t) / k), i)) return false; return true; };
// Sa place (x, y) est prise par quelqu'un qui y est à son poste : il s'installe à côté, sur la case libre la plus proche d'où l'on voit encore
// l'ouvrage (r.fx, r.fy), sa case comprise ; sinon il s'arrête là où il est. Un but à lui (r.dv, mind.js) : il attend sans bouger.
function settle(s, i, n, r, x, y, busy) {
  r.stuck = 0; if (r.dv) return;
  let bx = n.gridX, by = n.gridY, bd = 99;
  if (r.face) for (let k = 0; k < 9; k++) {
    const cx = x + (k % 3) - 1, cy = y + ((k / 3) | 0) - 1; if (cx === x && cy === y) continue;
    const d = Math.max(Math.abs(cx - n.gridX), Math.abs(cy - n.gridY)) * 4 + Math.max(Math.abs(cx - r.fx), Math.abs(cy - r.fy));
    if (d < bd && !(cx === r.fx && cy === r.fy) && !wall(s, cx, cy, i) && !busy(cx, cy) && line(s, cx, cy, r.fx, r.fy, i)) { bd = d; bx = cx; by = cy; }
  }
  r.tx = bx; r.ty = by; r.path = null;
}
// Une place sans rien de particulier (la harde au repos, les enfants au jeu, le seuil au réveil) déjà prise par quelqu'un qui y est installé :
// à deux pas, il vise la case libre d'à côté ; à un pas, il est arrivé. Sinon ils attendent l'un derrière l'autre ou s'échangent la place.
const W8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], SOFT = /^(rest|graze|play|wake|shelter|social|wander|hunt)$/, CARE = /^(tend|mourn|hide)$/; // CARE : au chevet de quelqu'un, on se met à côté des autres
function nearby(s, i, n, r, busy) {
  const d = Math.max(Math.abs(r.tx - n.gridX), Math.abs(r.ty - n.gridY)); if (d > 2 || r.dv || (r.face ? !CARE.test(r.act) : !SOFT.test(r.act))) return false;
  const shut = wall(s, r.tx, r.ty, i), o = shut ? -1 : occupantAt(s, r.tx, r.ty, i); if (!shut && (o < 0 || o === s.playerIdx)) return false; // shut : une case du décor (un but tiré au hasard, un objet posé là)
  const q = !shut && s.rt && s.rt[o]; if (q && s.tick - q.seen <= 20 && (q.tx !== r.tx || q.ty !== r.ty)) return false; // il s'en va
  let c = d === 1 ? [n.gridX, n.gridY] : null, bd = 9;
  if (!c) for (const [a, b] of W8) { const x = r.tx + a, y = r.ty + b, e = Math.max(Math.abs(x - n.gridX), Math.abs(y - n.gridY)); if (e < bd && !wall(s, x, y, i) && (e === 0 || !busy(x, y))) { bd = e; c = [x, y]; } }
  if (!c) c = [n.gridX, n.gridY]; r.tx = c[0]; r.ty = c[1]; r.path = null; r.stuck = 0; return true;
}

// Il regarde deux pas devant lui. Quelqu'un tient la case d'après : il se décale tout de suite, à droite d'abord (chacun fait de même, on se
// croise), au lieu de marcher jusqu'à lui et d'attendre. Celui qui avance du même pas devant lui ne le gêne pas.
const near = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)) === 1;
const dirOf = (ax, ay, a, b) => W8.findIndex((d) => d[0] === Math.sign(a - ax) && d[1] === Math.sign(b - ay));
function inWay(s, i, x, y, bx, by) { // celui qui tient (bx, by) quand on sera en (x, y) : 0 il s'éloigne, 1 il reste là, 2 il vient droit sur nous
  const o = occupantAt(s, bx, by, i), q = o >= 0 && o !== s.playerIdx && s.rt ? s.rt[o] : null; if (!q || s.tick - q.seen > 20 || (q.tx === bx && q.ty === by)) return 1;
  const L = q.path && q.pi < q.path.length, u = L ? q.path[q.pi] : bx + Math.sign(q.tx - bx), v = L ? q.path[q.pi + 1] : by + Math.sign(q.ty - by);
  return u === x && v === y ? 2 : near(u, v, x, y) ? 1 : 0;
}
const passes = (s, i, ax, ay, a, b) => near(ax, ay, a, b) && !wall(s, a, b, i) && !(ax !== a && ay !== b && (wall(s, ax, b, i) || wall(s, a, ay, i)));
function ahead(s, i, n, r, busy) { // le long d'un chemin : la case d'après (ou les deux prochaines) glisse sur le côté
  const P = r.path, k = r.pi, x = P[k], y = P[k + 1], bx = P[k + 2], by = P[k + 3], cx = P[k + 4], cy = P[k + 5]; if (cx === undefined || !busy(bx, by)) return;
  const w = inWay(s, i, x, y, bx, by), d0 = dirOf(n.gridX, n.gridY, x, y), d1 = dirOf(x, y, bx, by); if (!w || d0 < 0 || d1 < 0) return;
  for (const t of [1, 7]) {
    if (w === 2) { const [u, v] = W8[(d0 + t) & 7], ax = n.gridX + u, ay = n.gridY + v, ex = ax + W8[d0][0], ey = ay + W8[d0][1]; if (passes(s, i, n.gridX, n.gridY, ax, ay) && passes(s, i, ax, ay, ex, ey) && passes(s, i, ex, ey, cx, cy) && !busy(ax, ay) && !busy(ex, ey)) { P[k] = ax; P[k + 1] = ay; P[k + 2] = ex; P[k + 3] = ey; return; } }
    const [u, v] = W8[(d1 + t) & 7], ex = x + u, ey = y + v; if (passes(s, i, x, y, ex, ey) && passes(s, i, ex, ey, cx, cy) && !busy(ex, ey)) { P[k + 2] = ex; P[k + 3] = ey; return; }
  }
}
function veer(s, i, n, r, x, y, busy) { // en terrain libre, droit au but : le pas de biais qui passe à côté de lui, ou null
  const bx = x + Math.sign(r.tx - x), by = y + Math.sign(r.ty - y); if ((bx === x && by === y) || (bx === r.tx && by === r.ty) || !busy(bx, by) || !inWay(s, i, x, y, bx, by)) return null;
  const d = dirOf(n.gridX, n.gridY, x, y); if (d < 0) return null;
  for (const t of [1, 7]) { const a = n.gridX + W8[(d + t) & 7][0], b = n.gridY + W8[(d + t) & 7][1], e = a + W8[d][0], f = b + W8[d][1]; if (passes(s, i, n.gridX, n.gridY, a, b) && passes(s, i, a, b, e, f) && !busy(a, b) && !busy(e, f)) return [a, b]; }
  return null;
}

// Un pas vers la cible de routine r.tx/r.ty. Retourne true si le PNJ a bougé.
export function stepPath(s, i, n, r, p, run = false) {
  if (n.gridX === r.tx && n.gridY === r.ty) { r.stuck = 0; r.path = null; return false; }
  if (downOf(s, i)) return false; // tombé (égouts, commandes, routine) : le temps de se relever
  if (s.up && (s.up.on[i] || (s.up.vt && s.up.vt[i] > s.tick))) return false; // sur une paroi (climb.js), au-dessus d'une barrière (vault.js) : la grimpe le porte, pas la routine
  const drag = waterDrag(s, i); if (drag < 1) { if ((r.wd = (r.wd || 0) + drag) < 1) return false; r.wd -= 1; } // dans l'eau, il saute un pas sur deux ou trois
  const C = s.wt && s.wt.cartAt, cart = (x, y) => { const c = C && C.size ? C.get(x * 4096 + y) : null; return !!c && c.h !== i && c.drv !== i; }; // on ne passe pas à travers une charrette
  const busy = (x, y) => (x === p.gridX && y === p.gridY) || cart(x, y) || occupied(s, x, y, i);
  if (stepPath.look && nearby(s, i, n, r, busy) && n.gridX === r.tx && n.gridY === r.ty) return false;
  const goal = r.tx * 4096 + r.ty;
  if (stepPath.way && r.wayG !== goal) { r.wayG = goal; const W = stepPath.way(s, n.gridX, n.gridY, r.tx, r.ty); if (W) { r.path = W; r.pk = goal; r.pi = 0; } } // un but neuf : par le chemin battu, s'il y mène (way_net.js)
  if (!r.path || r.pk !== goal) {
    const dx = Math.sign(r.tx - n.gridX), dy = Math.sign(r.ty - n.gridY), x = n.gridX + dx, y = n.gridY + dy;
    if (!wall(s, x, y, i) && !busy(x, y) && !(dx && dy && (wall(s, n.gridX + dx, n.gridY, i) || wall(s, n.gridX, n.gridY + dy, i)))) {
      const V = stepPath.look ? veer(s, i, n, r, x, y, busy) : null; setNpc(s, i, V ? { gridX: V[0], gridY: V[1] } : { gridX: x, gridY: y }); r.stuck = 0; return true;
    }
    r.path = findPath(s, i, n.gridX, n.gridY, r.tx, r.ty, r.no); r.no = undefined; r.pk = goal; r.pi = 0;
    if (s.vault && s.vault(s, i, n, dx, dy, r.path, r.tx, r.ty, run)) { r.path = null; r.stuck = 0; return true; } // détour trop long : par-dessus (climb_path.js)
    const L = r.path.length; if (stepPath.bar && !(L && r.path[L - 2] === r.tx && r.path[L - 1] === r.ty) && stepPath.bar(s, i, n, r, run) === 2) return false; // rien n'y mène d'ici : le tour, pousser, demander de l'aide, attendre ou renoncer (bar_act.js)
  }
  const P = r.path;
  if (r.pi >= P.length) { r.path = null; if (++r.stuck > 4) { r.tx = n.gridX; r.ty = n.gridY; r.stuck = 0; } return false; } // inaccessible : on s'arrête là
  if (stepPath.look) ahead(s, i, n, r, busy);
  const x = P[r.pi], y = P[r.pi + 1];
  if (parked(s, x, y, i) && !(x === r.tx && y === r.ty)) { r.path = null; return false; } // le chemin battu ne la connaît pas : un autre, tout de suite
  if (busy(x, y)) { // quelqu'un sur le chemin : on patiente un pas, puis on contourne ou il s'écarte (crowd.js)
    if (x === r.tx && y === r.ty && (r.dv || /^(work|eat|social)$/.test(r.act)) && canYield.atPost(s, occupantAt(s, x, y, i))) { settle(s, i, n, r, x, y, busy); return false; }
    const nx = r.pi + 2 < P.length ? P[r.pi + 2] : null, ny = nx === null ? null : P[r.pi + 3];
    makeWay.run = run; const how = politeStep(s, i, x, y, nx, ny, r.stuck | 0, (a, b) => a === p.gridX && b === p.gridY); makeWay.run = false;
    if (how === 'past') { const o = getNpc(s, i, {}); if (o.gridX === nx && o.gridY === ny) r.pi += 4; else r.path = null; r.stuck = 0; return true; } // passé à côté de lui
    if (how) { r.pi += 2; r.stuck = 0; return true; }
    if ((r.stuck = (r.stuck | 0) + 1) > (r.jam ? 2 : 6)) { r.path = null; r.stuck = 0; r.no = x * 4096 + y; if (stepPath.bar) stepPath.bar.jam(s, i, n, r, x, y, nx, ny, run); } return false; // rien ne bouge : le prochain chemin fait le tour, ou il se faufile (bar_act.js) ; déjà bloqué ici, il s'impatiente plus vite
  }
  if (Math.max(Math.abs(x - n.gridX), Math.abs(y - n.gridY)) > 1 || wall(s, x, y, i)) { r.path = null; return false; } // déplacé entre-temps, ou un objet poussé en travers (movables.js)
  setNpc(s, i, { gridX: x, gridY: y }); r.pi += 2; r.stuck = 0;
  return true;
}
stepPath.look = true; // il voit venir les gens deux pas à l'avance (tools/stuck.mjs --blind : l'éteindre pour comparer)
