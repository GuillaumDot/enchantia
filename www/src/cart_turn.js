// www/src/cart_turn.js — Manœuvres des attelages (pur, sans Three ni aléa). Un cheval attelé ne se retourne pas sur place et une
// charrette ne saute pas de case : pour faire demi-tour, le cheval passe par une case libre à côté de lui et de la caisse, et la
// charrette pivote derrière lui (boucle en trois temps) ; au départ du relais, l'attelage rejoint la voie de la route choisie par les
// rues (pas de saut d'une porte à l'autre) ; devant un passant, il attend qu'il s'écarte, puis le contourne ; devant un attelage de
// face, il se range sur le bas-côté pour le croiser ; au relais, une baie prise : il se gare dans la rue, juste derrière.
// Les détours passent par c.by (cases du cheval) et c.kb (indice où il reprend la route), comme le doublement de caravan.js.
import { roadLen as len, detour } from './cart_road.js';
import { lanePath } from './cart_lane.js';
import { MATH_CAPS } from './data_world.js';
import { setNpc } from './state.js';
import { nudge, solidAt, occupantAt } from './collide.js';
import { haltStep, haltsOf } from './cart_halt.js';
import { linkPath } from './cart_link.js';

export const CPV = 2; // version des tracés : 1 = les routes entrent dans les bourgs jusqu'au relais (cart_town.js) ; 2 = le fil ne fait plus de boucle et contourne maisons, murs et lacs (cart_road.js, cart_link.js)
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], FL = MATH_CAPS.FLAGS, ST = 64;
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const voie = (s, c) => lanePath(s, c.r, c.d); // sa voie, à droite de la route : cases à plat, indices de PATHS
const cartOn = (s, x, y) => { const m = s.wt && s.wt.cartAt; return (m && m.get(x * 4096 + y)) || null; };

// Vieilles parties : la route commençait à la porte ; les indices des attelages, marcheurs et cavaliers glissent de la voie ajoutée.
// Parties d'avant la version 2 : une boucle ôtée du fil ou un détour décale ce qui suit ; chacun reprend l'indice de la case où il se tient,
// ou celui de l'embranchement s'il est à un lieu, loin de la route ; un détour en cours, tracé sur l'ancienne voie, est refait.
export function migrate(s, w) {
  const L = len.lane, old = !(w.cpv >= 1), sh = (r, k) => Math.min(len(r) - 1, k + (old && L[r] ? L[r][0] : 0));
  const fit = (r, d, k, x, y, walk = 0) => {
    const c = len.cut(r), n = len(r), P = lanePath(s, r, d, walk); let b = k, bd = 1e9;
    for (let j = Math.max(0, k - c - 16); j <= Math.min(n - 1, k + len.add(r) + 16); j++) { const e = cheb(P[j * 2], P[j * 2 + 1], x, y) * 4 + (j === k || j === k - c ? 0 : 1); if (e < bd) { bd = e; b = j; } }
    return b;
  };
  for (const c of w.carts || []) { if (!(c.r >= 0 && c.r < L.length)) continue; const st = c.hs ? haltsOf(c.r).find((q) => q.i === Math.abs(c.hs) - 1) : null, k0 = sh(c.r, c.k), k = st ? st.k : fit(c.r, c.d, k0, c.x, c.y); if (c.by && !c.hs) { delete c.by; delete c.kb; } else if (c.kb !== undefined) c.kb = Math.max(0, Math.min(len(c.r) - 1, sh(c.r, c.kb) + k - k0)); c.k = k; }
  for (const i in s.ext) { const e = s.ext[i]; if (e) for (const a of [e.walk, e.ride]) if (a && L[a[0]]) a[2] = fit(a[0], a[1], sh(a[0], a[2]), s.dv.getInt16(i * ST + 4, true), s.dv.getInt16(i * ST + 6, true), a === e.walk ? 1 : 0); }
  w.cpv = CPV;
}

// Case où le cheval peut poser le sabot : ni décor ni eau, ni autre charrette ; un passant s'écartera (collide.nudge).
function open(s, c, x, y) { const o = cartOn(s, x, y); return !solidAt(s, x, y) && (!o || (o === c && (x !== c.cx || y !== c.cy))); } // jamais à travers sa propre caisse : on en fait le tour

// Chemin du cheval vers (gx, gy), au plus r cases autour de lui, sans couper un coin de mur ; cases sans le but.
export function joinTo(s, c, gx, gy, r = 8, held = null) {
  const W = 2 * r + 1, key = (x, y) => (x - c.x + r) * W + (y - c.y + r), from = new Map([[key(c.x, c.y), -1]]), q = [c.x, c.y];
  for (let h = 0; h < q.length && q.length < 9 * r * r; h += 2) {
    const x = q[h], y = q[h + 1];
    if (x === gx && y === gy) { const out = []; for (let k = from.get(key(x, y)); k !== -1 && k !== key(c.x, c.y); k = from.get(k)) out.unshift(Math.floor(k / W) - r + c.x, (k % W) - r + c.y); return out; }
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny); if (cheb(nx, ny, c.x, c.y) > r || from.has(k) || !(open(s, c, nx, ny) || (nx === gx && ny === gy)) || (held && held.has(nx * 4096 + ny))) continue;
      if (dx && dy && (solidAt(s, x + dx, y) || solidAt(s, x, y + dy))) continue;
      from.set(k, key(x, y)); q.push(nx, ny);
    }
  }
  return null;
}

// Demi-tour en boucle si la case visée (k + d) est celle de la caisse : le cheval passe par une voisine commune libre.
export function uturn(s, c, j = c.k + c.d) {
  const P = voie(s, c); if (j < 0 || j >= len(c.r) || P[j * 2] !== c.cx || P[j * 2 + 1] !== c.cy) return false;
  const fx = c.x - c.cx, fy = c.y - c.cy, side = [];
  for (const [dx, dy] of D8) { const x = c.x + dx, y = c.y + dy; if (cheb(x, y, c.cx, c.cy) === 1 && !(x === c.cx && y === c.cy) && open(s, c, x, y)) side.push([x, y, Math.abs(dx * fx + dy * fy)]); }
  if (!side.length) return false; // pas la place : il recule tout droit (l'attelage se retourne d'un bloc)
  side.sort((a, b) => a[2] - b[2]); c.by = [side[0][0], side[0][1]]; c.kb = j; if (folds(c, P, c.by, j)) { c.by = []; c.kb = j + c.d; } return true; // la case d'à côté est déjà la suivante de sa voie : il y va tout droit
}

// Voie lointaine (garé à la porte, la route suivante part de la place) : par les rues, comme le fil des routes ; null si une case est bâtie depuis.
function across(s, c, gx, gy) { const L = linkPath(c.x, c.y, gx, gy, 14, new Set([(c.cx + 2048) * 4096 + c.cy + 2048])).slice(0, -2); for (let k = 0; k < L.length; k += 2) if (solidAt(s, L[k], L[k + 1])) return null; return L; }

// Repartir sur la route r dans le sens d : on la rejoint au plus près (dans les rues du bourg), puis demi-tour s'il le faut.
// 'busy' : rien n'est changé, la voie est prise par un autre attelage (on réessaie plus tard, deux heures au plus).
export function aimAt(s, c, r, d) {
  const P = lanePath(s, r, d), n = len(r), lane = len.lane[r], from = d > 0 ? 0 : n - 1, span = Math.min(n, (d > 0 ? lane[0] : lane[1]) + 3);
  const held = (k) => { const o = cartOn(s, P[k * 2], P[k * 2 + 1]); return !!o && o !== c; }, late = (c.stuck = (c.stuck | 0) + 1) > 20; let bk = -1, bd = 1e9;
  for (let any = 0; any <= (late ? 1 : 0) && bk < 0; any++) for (let j = 0; j < span; j++) { const k = from + j * d, dd = cheb(P[k * 2], P[k * 2 + 1], c.x, c.y); if (dd < bd && (any || !(held(k) || held(Math.max(0, Math.min(n - 1, k - d)))))) { bd = dd; bk = k; } } // au plus près, hors des cases qu'un autre attelage tient (la baie prise : on entre sur la voie juste devant lui)
  const way = bk >= 0 && bd > 1 ? (bd > 10 && across(s, c, P[bk * 2], P[bk * 2 + 1])) || joinTo(s, c, P[bk * 2], P[bk * 2 + 1], Math.max(8, Math.min(30, bd + 6))) : []; // deux routes d'un carrefour peuvent se manquer d'une vingtaine de cases
  if (bk < 0 || (bd > 0 && !late && !way && rigNear(s, c))) return 'busy'; // la voie visée est prise, ou un attelage barre les rues : on patiente plutôt que de s'y poser
  c.r = r; c.d = d; c.k = bk; delete c.by; delete c.kb; delete c.pk; delete c.hs; delete c.hb; delete c.hn;
  if (bd === 0) return uturn(s, c) ? 'turn' : 'on';
  if (P[bk * 2] === c.cx && P[bk * 2 + 1] === c.cy && uturn(s, c, bk)) return 'turn'; // la voie reprend sur notre propre caisse (un autre est garé derrière) : la boucle, pas à travers elle
  if (way) { c.by = way; c.kb = bk; snip(s, c, span); c.k = c.kb; return 'join'; }
  return 'jump'; // rien ne mène à la voie : l'attelage y est posé (caravan.place au prochain pas)
}
// Le détour (c.by, vers P[c.kb]) croise la voie plus loin dans le sens de marche : on la prend là, plutôt que d'aller au fond de la
// baie ou de revenir en arrière pour tourner bride sur place (le cheval y passerait à travers sa caisse).
const folds = (c, P, by, k) => { const m = by.length, j = (k + c.d) * 2; return (m ? by[m - 2] : c.x) === P[j] && (m ? by[m - 1] : c.y) === P[j + 1]; }; // entré là, la case suivante serait celle de sa propre caisse
function snip(s, c, far = 4) {
  const P = voie(s, c), n = len(c.r), by = c.by;
  for (let m = 0; m < by.length; m += 2) for (let j = 1; j <= far; j++) {
    const k = c.kb + j * c.d; if (k < 0 || k >= n) break; const o = cartOn(s, P[k * 2], P[k * 2 + 1]);
    if (P[k * 2] === by[m] && P[k * 2 + 1] === by[m + 1] && (!o || o === c) && !folds(c, P, by.slice(0, m), k)) { c.by = by.slice(0, m); c.kb = k; return; }
  }
}
const rigNear = (s, c) => { for (const q of (s.wt && s.wt.cartAt ? s.wt.cartAt.values() : [])) if (q !== c && q.st < 2 && cheb(q.x, q.y, c.x, c.y) <= 8) return true; return false; };

// Rejoindre sa voie depuis la case où il est (demi-tour vers la voie d'en face, vieille partie, route refaite) : la première case de
// la voie où mène un chemin court, sans se replier sur sa caisse. false : aucun passage libre.
export function rejoin(s, c, far = 6) {
  const P = voie(s, c), n = len(c.r), fx = Math.sign(c.x - c.cx), fy = Math.sign(c.y - c.cy), fold = new Set([[c.cx + fy, c.cy + fx], [c.cx - fy, c.cy - fx]].filter(([x, y]) => cheb(x, y, c.x, c.y) <= 1).map(([x, y]) => x * 4096 + y));
  for (const held of [fold, null]) for (let j = 1; j <= far; j++) {
    const k = c.k + j * c.d; if (k < 0 || k >= n) break; const x = P[k * 2], y = P[k * 2 + 1], o = cartOn(s, x, y); if (o || (held && held.has(x * 4096 + y))) continue;
    const way = joinTo(s, c, x, y, 5, held); if (!way || way.length > 2 * (j + 3) || folds(c, P, way, k)) continue;
    c.by = way; c.kb = k; snip(s, c); return true;
  }
  return false;
}

// Retourner l'attelage là où il est (cul-de-sac, route barrée) : par la voie d'en face si la chaussée est large, sinon la boucle.
export function turnBack(s, c) { c.d = -c.d; delete c.by; delete c.kb; return rejoin(s, c) || uturn(s, c); }

// Dans les rues de son bourg d'arrivée ? (la baie du relais est prise : on se gare là)
export const nearEnd = (c) => (c.d > 0 ? c.k >= len(c.r) - 1 - len.lane[c.r][1] : c.k <= len.lane[c.r][0]);

// Ruelle sans bas-côté, deux attelages de face : l'un recule (le cheval pousse la caisse en arrière, case par case) jusqu'à ce qu'on
// puisse se croiser. Cède le moins chargé (à charge égale, le dernier venu) ; s'il ne peut pas reculer, c'est à l'autre. Mémoire
// courte dans s.wt.cartNb, datée par s.wt.cartSeq : id -> « n'a pas pu reculer », -id -> « on lui demande de reculer » (un suiveur),
// id + 0,5 -> « il mène » (meet.live, posé par caravan.js à chaque pas où l'attelage cherche à avancer), id + 0,25 -> qui il attend.
const nb = (s) => s.wt.cartNb || (s.wt.cartNb = new Map()), seq = (s) => s.wt.cartSeq | 0, lots = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const cant = (s, c) => !!c.by || seq(s) - (nb(s).get(c.id) || -99) < 15, live = (s, c) => c.st === 0 && seq(s) - (nb(s).get(c.id + 0.5) || -99) <= 1; // live : il roule et son roulier mène (vu à ce pas ou au précédent)
function yielder(s, c, w) { const a = lots(c), b = lots(w), y = a < b || (a === b && c.id > w.id) ? c : w, o = y === c ? w : c; return cant(s, y) ? (cant(s, o) ? null : o) : y; }
const fresh = (s, c, id) => { const m = nb(s), k = c.id + 0.25; if ((m.get(k) || 0) !== id) { m.set(k, id); c.stuck = 0; } }; // l'attente se compte par obstacle : un autre barre la case, on repart de zéro
const wants = (s, w, x, y) => { const Q = voie(s, w), b = w.by, k = b ? w.kb : w.k + w.d; return b && b.length ? b[0] === x && b[1] === y : k >= 0 && k < len(w.r) && Q[k * 2] === x && Q[k * 2 + 1] === y; }; // la case que w vise est (x, y)
function canBack(s, c) {
  const P = voie(s, c), n = len(c.r), nk = c.k - c.d, kc = Math.max(0, Math.min(n - 1, nk - c.d)); if (c.by || nk < 0 || nk >= n || P[nk * 2] !== c.cx || P[nk * 2 + 1] !== c.cy) return false;
  if (kc === nk) return true; // au bout de la voie : il rentre dans sa baie
  const x = P[kc * 2], y = P[kc * 2 + 1], o = cartOn(s, x, y);
  if (o && o !== c) { if (o.st === 0 && o.r === c.r && o.d === c.d) nb(s).set(-o.id, seq(s)); return false; } // un suiveur derrière : qu'il recule d'abord
  if (solidAt(s, x, y)) return false;
  const j = occupantAt(s, x, y, c.h); return j < 0 || j === c.drv || (j !== s.playerIdx && (nudge(s, x, y, c.drv >= 0 ? c.drv : c.h) || stepAside(s, c, j)));
}

// Un attelage w sur la case suivante (far : de face, une case plus loin) : 'park' (relais plein, on se gare), 'wait', 'by' (on le
// croise ou le double par le côté), 'back' (ruelle : on recule d'une case), 'through' (dernier recours après une très longue attente).
export function meet(s, c, w, far) {
  if (c.hs) return haltStep.dodge(s, c) ? 'by' : (c.stuck = (c.stuck | 0) + 1) > 20 ? 'through' : 'wait'; // sur le sentier d'un lieu : on refait le chemin autour de lui
  if (!far && nearEnd(c) && len.inLane(c.r, c.k) && !live(s, w)) return 'park'; // au relais, la place est prise par un attelage à l'arrêt : on se gare là (s'il roule vers nous, on se croise ou l'un recule)
  if (w.st === 0 && w.r === c.r && w.d === c.d) { // on le suit : il avance ; s'il doit reculer, on recule devant lui
    if (!w.hs && (wants(s, w, c.cx, c.cy) || wants(s, w, c.x, c.y))) { fresh(s, c, w.id); return (c.stuck = (c.stuck | 0) + 1) > (c.id < w.id ? 2 : 6) ? 'through' : 'wait'; } // voie repliée (épingle) : il vise notre case, on se faufile l'un après l'autre ; s'il monte à un lieu ou en revient, il fera le tour
    return seq(s) - (nb(s).get(-c.id) || -99) < 3 && canBack(s, c) ? 'back' : 'wait';
  }
  if (far) { const P2 = voie(s, c), k2 = (c.k + 2 * c.d) * 2; if (w.x !== P2[k2] || w.y !== P2[k2 + 1] || yielder(s, c, w) !== c) { fresh(s, c, w.id); return (c.stuck = (c.stuck | 0) + 1) > 4 ? 'through' : 'wait'; } } // c'est à lui de sortir de la chaussée (ou sa caisse y est encore) : on garde une case d'écart, pas de nez à nez
  fresh(s, c, w.id); const wb = w.by && w.by.length ? w.by : null, way = detour(s, c, 2, (x, y) => open(s, c, x, y) && !s.blocked(x, y, c.h) && !(wb && cheb(x, y, wb[0], wb[1]) <= 1), voie(s, c)); // jamais le bas-côté que l'autre vient de prendre
  if (way) { c.by = way; c.kb = c.k + 3 * c.d; return 'by'; }
  const n = (c.stuck = (c.stuck | 0) + 1), P = voie(s, c), k1 = c.k + c.d; if (far) return 'wait'; // on lui laisse la place de venir
  if (n > 6 && around(s, c)) return 'by';
  if (n > (c.id < w.id ? 2 : 6) && w.st === 0 && w.cx === P[k1 * 2] && w.cy === P[k1 * 2 + 1] && wants(s, w, c.cx, c.cy)) return 'through'; // en croix : chacun attend la caisse de l'autre ; ils se dégagent ensemble, l'un après l'autre
  if (live(s, w) && ((w.x === P[k1 * 2] && w.y === P[k1 * 2 + 1]) || wants(s, w, c.x, c.y))) { // nez à nez (ou il lui faut notre case), sans place : le moins chargé recule ; si aucun ne le peut, après une demi-heure ils se faufilent
    const y = yielder(s, c, w); if (y === c) { if (canBack(s, c)) return 'back'; nb(s).set(c.id, seq(s)); }
    return y === null && n > 30 ? 'through' : 'wait';
  }
  return n > 180 ? 'through' : 'wait'; // arrêté (garé, à la halte, roulier endormi) ou en travers : il repartira
}
meet.live = (s, c) => { nb(s).set(c.id + 0.5, seq(s)); };
// L'attelage de face (son cheval ou sa caisse) deux cases plus loin : on s'arrête avant d'être nez à nez. Celui qui cède sort par
// le bas-côté, l'autre attend que la chaussée soit libre (meet, far).
meet.ahead = (s, c) => {
  const P = voie(s, c), k = c.k + 2 * c.d; if (k < 0 || k >= len(c.r) || c.stuck > 8) return null;
  const w = cartOn(s, P[k * 2], P[k * 2 + 1]); return w && w !== c && w.st === 0 && !(w.r === c.r && w.d === c.d) ? w : null;
};

// Contourner ce qui barre la case suivante (dormeur, caisse poussée, autre attelage) : rejoindre la route 2 à 5 cases plus loin,
// par des cases où il n'y a ni attelage ni personne (un chemin à travers un cheval attelé ne se libère jamais).
export function around(s, c) {
  const P = voie(s, c), held = new Set(), dv = s.dv;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += ST) { // ceux qui ne s'écarteront pas : dormeur, bête attelée, combattant, le héros (un passant éveillé fera un pas de côté)
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true), f = dv.getUint32(b + 32, true); if (j === c.h || j === c.drv || cheb(x, y, c.x, c.y) > 7 || !(f & FL.ALIVE)) continue;
    if (f & (FL.ASLEEP | FL.COMBAT | FL.HOSTILE | FL.PLAYER) || (s.ext[j] && s.ext[j].cart > 0)) held.add(x * 4096 + y);
  }
  for (let j = 2; j <= 5; j++) {
    const k = c.k + j * c.d; if (k < 0 || k >= len(c.r) || !open(s, c, P[k * 2], P[k * 2 + 1]) || held.has(P[k * 2] * 4096 + P[k * 2 + 1])) continue;
    const way = joinTo(s, c, P[k * 2], P[k * 2 + 1], 6, held); if (way && way.length <= 2 * (j + 3)) { c.by = way; c.kb = k; snip(s, c); return true; }
  }
  return false;
}

// L'être j barre la voie et n'a pas la place d'un pas de côté (ruelle entre deux murs, foule du marché) : il file jusqu'à la première
// case libre hors de la voie, à quatre pas au plus, en se glissant entre les gens ; jamais à travers un mur ni un attelage.
export function stepAside(s, c, j) {
  const P = voie(s, c), lane = new Set(c.by ? c.by.map((v, i, a) => (i & 1 ? -1 : v * 4096 + a[i + 1])) : []), dv = s.dv, x0 = dv.getInt16(j * ST + 4, true), y0 = dv.getInt16(j * ST + 6, true);
  for (let i = -4; i <= 4; i++) { const k = (c.by ? c.kb - c.d : c.k) + i * c.d; if (k >= 0 && k < len(c.r)) lane.add(P[k * 2] * 4096 + P[k * 2 + 1]); }
  const e = s.ext[j] || {}, m = e.ride ? e.mount : e.rider, pair = m >= 0 && dv.getInt16(m * ST + 4, true) === x0 && dv.getInt16(m * ST + 6, true) === y0 ? m : -1; // cavalier et monture se rangent ensemble
  const seen = new Set([x0 * 4096 + y0]), q = [x0, y0, 0];
  for (let h = 0; h < q.length; h += 3) {
    const x = q[h], y = q[h + 1], d = q[h + 2];
    if (d && !lane.has(x * 4096 + y) && occupantAt(s, x, y, j) < 0) {
      for (const i of pair >= 0 ? [j, pair] : [j]) { setNpc(s, i, { gridX: x, gridY: y }); if (s.rt && s.rt[i]) s.rt[i].path = null; const ei = s.ext[i]; if (ei && ei.ride) ei.rs = [x, y]; else if (ei && ei.rider >= 0) ei.home = [x, y]; } // riders.js : le cavalier repart de là
      s.events.push({ t: 'nudge', idx: j, by: c.h, how: 'aside', tick: s.tick }); return true;
    }
    if (d < 4) for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, k = nx * 4096 + ny; if (seen.has(k) || cartOn(s, nx, ny) || solidAt(s, nx, ny) || (dx && dy && (solidAt(s, x + dx, y) || solidAt(s, x, y + dy)))) continue;
      seen.add(k); q.push(nx, ny, d + 1);
    }
  }
  return false;
}

// Un être sur la case suivante : il s'écarte (comme devant le héros) ; coincé, il file se ranger plus loin ; un dormeur, on patiente
// puis on le contourne, ou le roulier le tire sur le bas-côté ; en dernier recours, après une demi-heure, l'attelage se faufile.
// Le héros, lui, on l'attend : jamais à travers. w : l'attelage qui tient la case (détour barré).
export function giveWay(s, c, nx, ny, stall, w) {
  if (giveWay.log && giveWay.log(s, c, nx, ny)) { if ((c.stuck = (c.stuck | 0) + 1) === 1 && !c.hs) around(s, c); return false; } // un arbre en travers (road_log.js) : par le bas-côté s'il passe, sinon le roulier dégage
  if (w) { // un attelage sur notre détour : on cherche un autre passage, on attend qu'il reparte
    fresh(s, c, w.id); const P = voie(s, c), n = (c.stuck = (c.stuck | 0) + 1);
    if (c.by && !c.by.length) for (let j = 1; j <= 3; j++) { const k = c.kb - j * c.d; if (k >= 0 && k < len(c.r) && P[k * 2] === c.x && P[k * 2 + 1] === c.y) { c.k = k; delete c.by; delete c.kb; return false; } } // détour fini sur la chaussée : on y est, la rencontre se règle comme sur la route (meet : croiser, reculer)
    if (n % stall === 0 && !c.hs) around(s, c); return n > (live(s, w) ? 30 : 180);
  }
  const o = occupantAt(s, nx, ny, c.h);
  if (o < 0 && nx !== c.x && ny !== c.y && !solidAt(s, nx, ny)) { // en biais, un coin est tenu (la caisse d'un attelage qu'on croise, un passant) : on passe en équerre par l'autre coin, sans le frôler
    let rig = 0;
    for (const [fx, fy] of [[nx, c.y], [c.x, ny]]) {
      const q = cartOn(s, fx, fy); if (q) rig = 1;
      if (q || (fx === c.cx && fy === c.cy) || s.blocked(fx, fy, c.h)) continue;
      if (!c.by) c.kb = c.k + c.d; c.by = [fx, fy, ...(c.by || [])]; snip(s, c); return false;
    }
    if (rig) { fresh(s, c, 0); return (c.stuck = (c.stuck | 0) + 1) > 4; } // l'autre coin est un mur (poche d'une ruelle) : après cinq minutes on passe au ras de la caisse, la sienne ou celle d'en face, plutôt que de rester bloqué
  }
  if (nudge(s, nx, ny, c.h)) return true;
  fresh(s, c, 0); const n = (c.stuck = (c.stuck | 0) + 1), f = o >= 0 ? s.dv.getUint32(o * ST + 32, true) : 0, e = (o >= 0 && s.ext[o]) || {};
  if (o >= 0 && o === s.playerIdx) return false;
  if (o >= 0 && n >= (f & FL.ASLEEP ? 12 : 2) && !(f & (FL.COMBAT | FL.HOSTILE)) && !(e.cart > 0) && stepAside(s, c, o)) return true;
  if (n >= stall && n % stall === 0 && !c.hs) around(s, c); // hors de la route (lieu) : on attend qu'il s'écarte
  return n > 30;
}
