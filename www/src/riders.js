// www/src/riders.js — Ceux qui vont à cheval (pur, 0 DOM/Three ; aléa = graine). Qui en a les moyens achète un cheval chez un éleveur
// (cart_make.js : niveau et prix, payé à la caisse de l'écurie) : marchands, gens aisés, et messagers de la garde (montés par leur bourg). Un matin il selle et
// part par les routes vers un autre bourg, au trot (deux cases par minute, trois sur un fort trait ; à pied, une, si on lui a tué sa
// bête), fait halte la nuit, attend le lendemain à la porte du bourg visé (l'auberge se paie au bourg) et rentre. Chez lui, le cheval
// reste attaché devant sa maison. Cavalier mort ou parti avec le héros : le cheval est libre. Les cavaliers ne sont jamais des
// rouliers. État : liste s.w.rid ; cavalier ext.mount (son cheval), ext.ride = [route, sens, case, bourg visé, retour 0|1], ext.rw
// (jour où il repart de là-bas), ext.r0 (son foyer) ; cheval ext { kind: 'horse', rider, lv, cart: 0 } (npc_routine le laisse).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { townOf } from './economy.js';
import { PATHS, NODE, roadLen, roadName, hopToward, roadShut } from './cart_road.js';
import { lanePath } from './cart_lane.js';
import { horseFor, buyHorse, spawnHorse } from './cart_make.js';
import { occupantAt, nudge } from './collide.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {}, STOCK = SETTLEMENTS.filter((t) => t.r > 0 && (NODE[t.key] || []).length);
export const RIDE = Object.freeze({ max: 5, dawn: 6, dusk: 19, inn: 3, rich: 120, wait: 8 }); // cavaliers sur les routes au plus ; heures de selle ; prix de l'auberge ; aisé
const list = (s) => worldOf(s).rid || (worldOf(s).rid = []);
const T_ID = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t]));
const mountOk = (s, i, e) => { const h = e.mount, he = h >= 0 && s.ext[h]; return he && he.rider === i && !he.follow && !he.tamed && getNpc(s, h, K).bitFlags & FL.ALIVE ? h : -1; };

function free(s, i, e) { // le cheval n'a plus de maître
  const h = e ? e.mount : -1, he = h >= 0 && s.ext[h]; if (he && he.rider === i) { delete he.rider; delete he.cart; }
  if (e) delete e.mount;
}
function home(s, i, e) { // rentré : il reprend sa vie au bourg, le cheval attaché devant chez lui
  const n = getNpc(s, i, N); delete e.ride; delete e.rw; delete e.cart; delete e.rs;
  e.home = e.r0 || [n.gridX, n.gridY]; delete e.r0;
  const h = mountOk(s, i, e), d = e.house ? [e.house[0], e.house[1]] : e.home; if (h >= 0) { setNpc(s, h, { gridX: d[0] + 1, gridY: d[1] }); s.ext[h].home = [d[0] + 1, d[1]]; }
}

// Quelques cavaliers se mettent en selle à l'aube (appelé une fois par jour). Retourne le nombre de départs.
export function stepRidersDay(s) {
  const L = list(s); let out = 0;
  for (let j = L.length - 1; j >= 0; j--) { const e = s.ext[L[j]]; if (!e || !e.ride) L.splice(j, 1); }
  if (L.length >= RIDE.max) return 0;
  const C = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || !T_ID[e.town] || e.cart !== undefined || e.follow || e.site !== undefined || e.walk || e.job === 'carter') continue;
    const n = getNpc(s, i, N), f = n.bitFlags, st = n.ageLife & 7;
    if (!(f & FL.ALIVE) || !(f & FL.CIVIL) || f & (FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.PRISON | FL.PREGNANT) || st < 3 || st > 4) continue;
    if (!(mountOk(s, i, e) >= 0 || e.cls === 7 || e.cls === 0 || n.copper >= RIDE.rich)) continue; // marchand, messager de la garde, ou gens aisés
    const mail = stepRidersDay.mail ? stepRidersDay.mail(s, e.town) : -1; // du courrier attend au bourg (tid_carry.postWant) : le messager de la garde part ce jour
    C.push([e.cls === 0 && mail >= 0 ? 0 : (hash2D(i, s.day, s.seed ^ 0x51de) >>> 0) % 1000, i]);
  }
  C.sort((a, b) => a[0] - b[0]);
  for (const [sc, i] of C) {
    if (L.length >= RIDE.max || sc > 120) break; // pas tous les jours : un sur huit environ des candidats du jour
    const e = s.ext[i], T = T_ID[e.town], n = getNpc(s, i, N);
    if (mountOk(s, i, e) < 0) { // il lui faut un cheval, chez l'éleveur : le messager de la garde est monté par son bourg, les autres paient
      free(s, i, e); const t = e.cls === 0 ? townOf(s, e.town) : null, o = horseFor(s, n.gridX, n.gridY, t ? t.c - 60 : n.copper - 20); if (!o || !buyHorse(s, o)) continue;
      if (t) t.c -= o.price; else setNpc(s, i, { copper: n.copper - o.price });
      e.mount = spawnHorse(s, n.gridX, n.gridY, o.lv, { rider: i, cart: 0 });
      if (!(e.mount >= 0)) { delete e.mount; continue; }
      s.events.push({ t: 'horse_sold', idx: i, h: e.mount, lv: o.lv, town: o.id, price: o.price, tick: s.tick });
    }
    const far = STOCK.filter((U) => U !== T && U.key !== T.key).sort((a, b) => Math.hypot(a.x - T.x, a.y - T.y) - Math.hypot(b.x - T.x, b.y - T.y)), m = stepRidersDay.mail ? stepRidersDay.mail(s, e.town) : -1;
    const U = (m >= 0 && far.find((V) => V.id === m)) || far[sc % Math.min(3, far.length)]; // le courrier d'abord, sinon un des trois bourgs les plus proches
    const hop = U && hopToward(T.key, [U.key], s); if (!hop) continue;
    const [r, d] = hop, k = d > 0 ? 0 : roadLen(r) - 1;
    e.r0 = e.home ? [e.home[0], e.home[1]] : [n.gridX, n.gridY]; e.cart = 0; e.ride = [r, d, k, U.id, 0];
    berth(s, i, e, mountOk(s, i, e)); L.push(i); out++;
    s.events.push({ t: 'ride_out', idx: i, to: U.id, x: PATHS[r][k * 2], y: PATHS[r][k * 2 + 1], tick: s.tick });
  }
  return out;
}

const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
function clear(s, x, y, i, h, side) { // case libre pour ce cavalier : ni attelage, ni être (sa monture mise à part) ; bas-côté : ni décor
  if ((side && s.blocked && s.blocked(x, y)) || (s.wt && s.wt.cartAt && s.wt.cartAt.get(x * 4096 + y))) return false;
  const o = occupantAt(s, x, y, i); return o < 0 || o === h;
}
function place(s, i, e) { // cavalier et cheval sur la case de route où il en est, ou sur le bas-côté où il double (e.rs)
  const [r, d, k] = e.ride, L = lanePath(s, r, d), x = e.rs ? e.rs[0] : L[k * 2], y = e.rs ? e.rs[1] : L[k * 2 + 1];
  setNpc(s, i, { gridX: x, gridY: y }); e.home = [x, y];
  const h = mountOk(s, i, e); if (h >= 0) { setNpc(s, h, { gridX: x, gridY: y }); s.ext[h].home = [x, y]; }
}
function berth(s, i, e, h) { // au bout de la route, il attend à côté de la baie du relais, jamais dedans : les attelages y viennent
  const R = e.ride, bx = PATHS[R[0]][R[2] * 2], by = PATHS[R[0]][R[2] * 2 + 1];
  for (let pass = 0; pass < 2 && !e.rs; pass++) for (let r = 1; r <= 2 && !e.rs; r++) for (let dy = -r; dy <= r && !e.rs; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = bx + dx, y = by + dy; if (Math.max(Math.abs(dx), Math.abs(dy)) === r && clear(s, x, y, i, h, 1) && (pass || !roadLen.inLane.at(x, y))) { e.rs = [x, y]; break; } // hors des voies d'abord
  }
  place(s, i, e);
}
function step(s, i, e, h) { // une case ; true s'il est arrivé (au bourg visé, ou rentré) ; null : barré, il retient sa bête
  const R = e.ride; let [r, d, k] = R;
  if (k !== (d > 0 ? roadLen(r) - 1 : 0)) { // un attelage, un passant devant : il double par le bas-côté, jamais à travers
    if (roadShut.gap(s, r, k + d, 1, k)) { R[1] = -d; R.length = 5; delete e.rs; return false; } // le pont est rompu : demi-tour, il cherchera un autre chemin
    const P = lanePath(s, r, d), q = (k + d) * 2, tx = P[q], ty = P[q + 1], cx = e.rs ? e.rs[0] : P[k * 2], cy = e.rs ? e.rs[1] : P[k * 2 + 1];
    const go = () => cheb(cx, cy, tx, ty) <= 1 && clear(s, tx, ty, i, h);
    if (go() || (cheb(cx, cy, tx, ty) <= 1 && !(s.wt && s.wt.cartAt && s.wt.cartAt.get(tx * 4096 + ty)) && (place(s, i, e), nudge(s, tx, ty, i)) && go())) { R[2] = k + d; R.length = 5; delete e.rs; return false; } // un passant devant : il se range
    if (e.rs && clear(s, P[k * 2], P[k * 2 + 1], i, h)) { delete e.rs; return false; } // rangé à l'écart : il revient d'abord sur la route
    for (const [dx, dy] of SIDE) { const x = tx + dx, y = ty + dy; if (cheb(cx, cy, x, y) <= 1 && (x !== cx || y !== cy) && clear(s, x, y, i, h, 1)) { R[2] = k + d; R.length = 5; e.rs = [x, y]; return false; } }
    if ((R[5] = (R[5] | 0) + 1) <= RIDE.wait) return null;
    const end = d > 0 ? roadLen(r) - 1 : 0; // rien ne s'ouvre : il coupe par le pré et reprend la route plus loin, jamais à travers ; au bout, il met pied à terre où il est
    for (let j = 2; j <= 4 && (k + j * d - end) * d <= 0 && !roadShut.gap(s, r, k + j * d, 1, k); j++) { const q2 = (k + j * d) * 2; if (clear(s, P[q2], P[q2 + 1], i, h)) { R[2] = k + j * d; R.length = 5; delete e.rs; return false; } }
    if ((k + 4 * d - end) * d >= 0) { R[2] = end; R.length = 5; e.rs = [cx, cy]; return false; }
    return null;
  }
  const T = T_ID[R[4] ? e.town : R[3]], key = roadName(r)[d > 0 ? 1 : 0];
  if (!T || key === T.key) return true;
  let hop = hopToward(key, [T.key], s); if (!hop && roadShut.any(s)) { const H = T_ID[e.town]; if (R[4] || !H) return null; R[4] = 1; if (H.key === key) return true; hop = hopToward(key, [H.key], s); if (!hop) return null; } // ponts rompus : il rentre chez lui, ou il attend
  if (!hop) return true; // plus de chemin : il s'arrête là
  delete e.rs; r = hop[0]; d = hop[1]; R[0] = r; R[1] = d; R[2] = d > 0 ? 0 : roadLen(r) - 1; return false;
}

// Une minute des cavaliers (rattrapée comme les attelages). Retourne le nombre en chemin.
export function stepRiders(s) {
  const L = s.w && s.w.rid; if (!L || !L.length) return 0;
  const hour = s.minute / 60, day = hour >= RIDE.dawn && hour < RIDE.dusk;
  for (let j = L.length - 1; j >= 0; j--) {
    const i = L[j], e = s.ext[i], n = getNpc(s, i, N), f = n.bitFlags;
    if (!e || !e.ride || !(f & FL.ALIVE) || e.follow) { if (e) { free(s, i, e); delete e.ride; delete e.cart; delete e.rw; delete e.rs; if (e.r0) { e.home = e.r0; delete e.r0; } } L.splice(j, 1); continue; }
    const h = mountOk(s, i, e), sp = h < 0 ? 1 : s.ext[h].lv >= 4 ? 3 : 2; if (h < 0 && e.mount !== undefined) free(s, i, e); // cheval tué ou volé : à pied
    const hk = stepRiders.hold ? stepRiders.hold(s, i, e, n) : 0; // hélé ou braqué par le héros : il retient sa bête (> 0), ou file au galop (< 0, de jour comme de nuit) : cart_heist.js
    if (f & (FL.ASLEEP | FL.COMBAT | FL.FLEE | FL.PRISON) || hk > 0 || (!day && !hk) || e.rw > s.day || e.lg) continue; // halte, combat, ou nuit à l'auberge là-bas
    let done = false; for (let m = 0; m < sp - Math.min(0, hk) && !done; m++) { const g = step(s, i, e, h); if (g === null) break; done = g; }
    place(s, i, e);
    if (!done) continue;
    if (e.ride[4]) { home(s, i, e); L.splice(j, 1); s.events.push({ t: 'ride_home', idx: i, tick: s.tick }); continue; }
    const t = townOf(s, e.ride[3]), pay = Math.min(RIDE.inn, n.copper); if (t) t.c += pay; // l'auberge, le picotin
    setNpc(s, i, { copper: n.copper - pay, hunger: Math.max(0, n.hunger - 100) });
    e.ride[4] = 1; e.rw = s.day + 1; const R = e.ride; R[1] = -R[1]; // demain, il reprend la même route en sens inverse
    berth(s, i, e, h);
    s.events.push({ t: 'ride_in', idx: i, town: R[3], tick: s.tick });
  }
  return L.length;
}

// Le cheval de l'être i, s'il en a un en selle : index ou -1 (rendu : cavalier assis sur sa bête).
stepRiders.hold = null;
export function mountOf(s, i) { const e = s.ext[i]; return e && e.ride && !e.lg ? mountOk(s, i, e) : -1; } // e.lg : à l'auberge, la bête attend dehors
