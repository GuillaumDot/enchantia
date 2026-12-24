// www/src/cart_road.js — Ce que la route fait à une charrette (pur, 0 DOM/Three ; aléa = graine). Le roulier ne roule pas sur un
// rail : il lit le sol. Chaque case d'une route a sa mollesse (dalles et ponts : rien ; grande route empierrée : peu ; chemin de terre :
// plus ; marais, tourbière, labour du bas-côté : beaucoup), et le temps qu'il fait la détrempe (pluie, orage, heures qui suivent,
// neige qui fond) ou la durcit (gel). Boue = mollesse x eau : elle ralentit l'attelage, puis l'enlise, d'autant plus qu'il est chargé
// et que ça monte. Une ornière se creuse en poussant et se referme quand le sol sèche. Ce fichier dit aussi par où passer : le graphe
// des routes (détour par un autre axe quand celui-ci est barré, chemin d'un homme à pied vers une charrette en panne) et le pas de
// côté sur le bas-côté pour doubler un obstacle. Lectures du terrain derrière de petites fonctions (softOf, gradeOf, climbs, wetOf).
// LINK : les modules des fils voisins, posés d'une ligne à la fusion (relief.js : pente réelle ; heft.js : poids et force ;
// owner.js : à qui est la cargaison). Tant qu'ils manquent, chaque lecture a son repli ici ou dans carter.js.
import { hash2D } from './state.js';
import { getCell } from './grid.js';
import { ROADS } from './settlement.js';
import { townLanes } from './cart_town.js';
import { linkPath } from './cart_link.js';
import { wildCell } from './wild.js';
import { worldOf, transientOf, airTemp, seasonPhase, CLIMATE } from './climate.js';

export const ROAD = Object.freeze({ slow: 6, crawl: 12, give: 0.6, dry: 6, frost: 16, shut: 2, steep: 0.12 }); // boue qui ralentit / qui colle ; part de l'effort sous laquelle rien ne bouge ; ce que le sol rend par heure (sec, gel) ; jours où l'on évite un axe barré ; pente (m par m) qui compte
export const LINK = { relief: null, heft: null, owner: null }; // posés par sim_core.js (fusion 85-100) : pente réelle, poids et force, propriétaire
// Tracés continus des routes : un trou de la liste de cases suit la chaussée qui y mène (cart_link.js) ; nœuds = bourgs et carrefours. La
// liste n'est pas toujours dans l'ordre du trajet (cases ajoutées pour épaissir un coin) : le fil qui repasse sur une de ses cases, à 30
// cases au plus, laisse là sa boucle ou son aller-retour (l'attelage y tournait en rond). CUT[r], ADD[r] : cases ôtées (celle où il se
// recroise comprise), ajoutées, depuis le premier tracé : cart_turn.migrate recale les vieilles parties.
const CUT = [], ADD = [];
const RAW = ROADS.map((r, i) => {
  const c = r.cells, p = [c[0], c[1]], at = new Map([[c[0] * 4096 + c[1], 0]]); CUT[i] = 0; ADD[i] = 0;
  for (let k = 2; k < c.length; k += 2) {
    const x0 = p[p.length - 2], y0 = p[p.length - 1], far = Math.max(Math.abs(c[k] - x0), Math.abs(c[k + 1] - y0)), L = far > 1 ? linkPath(x0, y0, c[k], c[k + 1]) : far ? [c[k], c[k + 1]] : []; ADD[i] += L.length / 2 - far;
    for (let m = 0; m < L.length; m += 2) {
      const x = L[m], y = L[m + 1], q = x * 4096 + y, j = at.get(q);
      if (j === undefined || p.length - j > 60) { at.set(q, p.length); p.push(x, y); } else for (CUT[i]++; p.length > j + 2; CUT[i]++) { const v = p.pop(), u = p.pop(); at.delete(u * 4096 + v); }
    }
  }
  return p;
});
// Chaque route entre dans ses bourgs jusqu'au relais (cart_town.js) : LANE[r] = [cases de voie au départ, à l'arrivée].
const LN = townLanes(RAW);
export const PATHS = RAW.map((p, i) => LN.pre[i].concat(p, LN.post[i]));
const LANE = RAW.map((p, i) => [LN.pre[i].length / 2, LN.post[i].length / 2]);
export const NODE = {}; ROADS.forEach((r, i) => { (NODE[r.a] || (NODE[r.a] = [])).push([i, 1, r.b]); (NODE[r.b] || (NODE[r.b] = [])).push([i, -1, r.a]); }); // [route, sens, nœud d'arrivée]
export const roadLen = (r) => PATHS[r].length / 2;
roadLen.cut = (r) => CUT[r] | 0; // cases de boucle ôtées du fil de la route r
roadLen.add = (r) => ADD[r] | 0; // cases ajoutées pour contourner ce que le fil traversait
roadLen.lane = LANE; // [cases de voie dans le bourg de départ, dans celui d'arrivée] par route
roadLen.inLane = (r, k) => k < LANE[r][0] || k >= PATHS[r].length / 2 - LANE[r][1]; // case k dans les rues d'un bourg
{ const W = new Set(), S = new Set(); PATHS.forEach((P, r) => { for (let k = 0; k < P.length; k += 2) (roadLen.inLane(r, k / 2) ? S : W).add(P[k] * 4096 + P[k + 1]); }); wildCell.lanes = W; roadLen.inLane.at = (x, y) => S.has(x * 4096 + y); } // les roues entretiennent la grand-route (wild.js) ; les rues d'un bourg vidé, elles, retournent à la friche
export const roadName = (r) => (ROADS[r] ? [ROADS[r].a, ROADS[r].b] : ['', '']);
export const CARGO = Object.freeze(['wheat', 'bread', 'meat', 'fish', 'ale', 'log', 'plank', 'ore_iron', 'ingot_iron', 'hatchet', 'wool', 'herb', 'ore_coal']); // clé d'objet de chaque marchandise (economy.GOODS)

// Une case lue sans générer son chunk : les attelages roulent sur toute l'île, loin de la bulle du héros (grid.js, lecture clairsemée).
function peek(s, x, y) {
  const g = s.grid, keep = g.sparse;
  if (!keep) { const m = g.peek || (g.peek = new Map()); if (m.size > 512) m.clear(); g.sparse = m; }
  const v = getCell(g, x, y); g.sparse = keep;
  return v;
}

// Mollesse du sol d'une case, 0 (dalles, plancher, roc, tablier d'un pont) à 6 (labour gorgé d'eau). wide : grande route empierrée.
export function softOf(v, wide = 0) {
  const surf = v & 15, moist = (v >> 7) & 7, m = moist >= 5 ? 2 : moist >= 3 ? 1 : 0;
  if (surf === 9 || surf === 8 || surf === 3 || surf === 6 || ((v >> 10) & 3) === 3) return 0;
  if (surf === 2) return Math.max(0, 1 + m - (wide ? 1 : 0));
  return surf === 7 ? 3 : 3 + m + (surf === 5 ? 1 : 0); // hors chaussée : névé, herbe, terre battue, labour
}
// Pente entre deux cases voisines : +1 ça monte, -1 ça descend, 0 plat (aujourd'hui : les terrasses de la grille).
export const gradeOf = (v0, v1) => Math.sign(((v1 >> 12) & 3) - ((v0 >> 12) & 3));

// Eau dans le sol, pour toute l'île : 0 sec ou gelé dur, 1 ressuyé, 2 gras, 3 détrempé, 4 noyé (orage, pluie sur la neige qui fond).
export function wetOf(s) {
  const cl = worldOf(s).cl, wx = s.weather | 0, t = airTemp(s), rain = wx === 2 || wx === 3;
  if (t < -1 && !rain) return 0; // le gel durcit la boue : les routes d'hiver portent
  let w = wx === 3 ? 4 : wx === 2 ? 3 : cl.wet < 3 ? 3 : cl.wet < CLIMATE.mud ? 2 : cl.wet < 18 ? 1 : 0;
  if (seasonPhase(s).k === 3 || (cl.snow > 2 && t > 1)) w = Math.min(4, w + 1); // dégel : la neige fond dans les ornières
  return w;
}
export const WET_FR = Object.freeze(['sec', 'ressuyé', 'gras', 'détrempé', 'noyé']);

// Sol de la case k de la route r, lu une fois par partie : octet 128 | mollesse << 2 | hauteur (cache transitoire s.wt.soil).
function soil(s, r, k) {
  const T = transientOf(s), A = T.soil || (T.soil = []), a = A[r] || (A[r] = new Uint8Array(roadLen(r)));
  if (!a[k]) { const P = PATHS[r], v = peek(s, P[k * 2], P[k * 2 + 1]); a[k] = 128 | (softOf(v, ROADS[r].wide) << 2) | ((v >> 12) & 3); }
  return a[k];
}
const inRoad = (r, k) => k >= 0 && k < roadLen(r);

// Boue sur la case k de la route r (0 = on roule ; ROAD.slow = au pas ; ROAD.crawl = ça colle aux moyeux).
export function mudAt(s, r, k, wet = wetOf(s)) { return inRoad(r, k) ? ((soil(s, r, k) >> 2) & 7) * wet : 0; }
// Boue d'une case quelconque (bas-côté d'un contournement).
export function mudCell(s, x, y, wet = wetOf(s)) { return softOf(peek(s, x, y), 0) * wet; }
mudCell.peek = peek;
// La case k monte-t-elle quand on y arrive dans le sens d ? (1 oui, 0 non)
export function climbs(s, r, k, d) {
  if (!inRoad(r, k) || !inRoad(r, k - d)) return 0;
  if (LINK.relief) { const P = PATHS[r], a = (k - d) * 2, b = k * 2; return LINK.relief.slopeAt.rise(s.grid, P[a], P[a + 1], P[b], P[b + 1]) > ROAD.steep ? 1 : 0; }
  return (soil(s, r, k) & 3) > (soil(s, r, k - d) & 3) ? 1 : 0;
}
// Pente pour arriver sur la case k dans le sens d, en mètres par mètre (> 0 : ça monte) : le relief vrai, sinon les paliers de la grille.
climbs.rise = (s, r, k, d) => {
  if (!inRoad(r, k) || !inRoad(r, k - d)) return 0;
  const P = PATHS[r], a = (k - d) * 2, b = k * 2; if (!LINK.relief) return ((soil(s, r, k) & 3) - (soil(s, r, k - d) & 3)) * 0.08;
  return LINK.relief.slopeAt.rise(s.grid, P[a], P[a + 1], P[b], P[b + 1]) / (P[a] !== P[b] && P[a + 1] !== P[b + 1] ? 2.83 : 2);
};
climbs.pair = (s, r, k, d) => { // les deux d'un coup : [ça monte, pente], une seule lecture du relief
  if (!LINK.relief || !inRoad(r, k) || !inRoad(r, k - d)) return [climbs(s, r, k, d), climbs.rise(s, r, k, d)];
  const P = PATHS[r], a = (k - d) * 2, b = k * 2, v = LINK.relief.slopeAt.rise(s.grid, P[a], P[a + 1], P[b], P[b + 1]); return [v > ROAD.steep ? 1 : 0, v / (P[a] !== P[b] && P[a + 1] !== P[b + 1] ? 2.83 : 2)];
};
// Part du poids de l'attelage qu'il faut vaincre pour l'arracher à la boue (0,35 sur sol ferme, plus de 1 dans un labour noyé).
export const dragOf = (mud) => 0.35 + mud * 0.035;

// Minutes de jeu pour franchir une case : 1 sur bonne route ; 2 dans la boue grasse, la neige qui tient ou une montée en charge ; 3 quand ça colle.
export function paceOf(s, mud, load = 0, up = 0) {
  const snow = worldOf(s).cl.snow >= CLIMATE.snow ? 1 : 0;
  return Math.min(3, 1 + (mud >= ROAD.crawl ? 2 : mud >= ROAD.slow ? 1 : 0) + (up && load > 18 ? 1 : 0) + (snow && mud < ROAD.slow ? 1 : 0));
}
// Risque de s'enliser en entrant sur la case (0..1) : rien sous 3 de boue, puis la charge et la pente font le reste.
export function bogRisk(mud, load = 0, up = 0) { return mud <= 2 ? 0 : Math.min(0.12, (mud - 2) * 0.0022 * (0.35 + load / 36) * (up ? 1.6 : 1)); }
// Profondeur de l'ornière : points d'effort à fournir pour en sortir (carter.heave dit ce qu'une minute d'effort en rend).
export function bogDepth(mud, load, h) { return Math.round(10 + mud * 2 + load * 0.5 + (h % 12)); }
// Tirage déterministe : la charrette c s'enlise-t-elle sur cette case à cette minute ? Retourne la profondeur (0 = non).
export function bogRoll(s, c, mud, load, up) {
  const p = bogRisk(mud, load, up); if (!p) return 0;
  const h = hash2D(c.id * 7919 + c.k, s.day * 1440 + s.minute + (c.t | 0), s.seed ^ 0xb09) >>> 0;
  return (h & 0xffff) / 65536 < p ? bogDepth(mud, load, h >>> 16) : 0;
}
// Ce que le sol rend en une heure à une ornière : il sèche (ou gèle) autour des roues ; sous la pluie, rien.
export function bogEase(s) { const w = wetOf(s); return w === 0 ? ROAD.frost : w >= 3 ? 0 : ROAD.dry - w; }

// Axes barrés connus des rouliers (ils se le disent aux haltes) : s.w.rd = { route: jour jusqu'auquel on l'évite }.
export function shutRoad(s, r, days = ROAD.shut) { const W = worldOf(s); (W.rd || (W.rd = {}))[r] = s.day + days; return r; }
export function roadShut(s, r) { const d = s.w && s.w.rd; if (!d || !(d[r] >= s.day)) { if (d && d[r] !== undefined) delete d[r]; return false; } return true; }
roadShut.cut = () => false; roadShut.gap = () => false; roadShut.any = () => false; // un pont rompu sur la route r (s, r, à pied) ; la case k est-elle dans le trou (s, r, k, à pied), y en a-t-il un quelque part (s) : bridge_state.js

// Premier tronçon [route, sens] du plus court chemin (en cases) du nœud `from` vers l'un des nœuds `goals` ; null si on y est ou si rien n'y mène.
export function hopToward(from, goals, s = null) { // s : le monde, pour ne pas prendre un pont rompu à pied ou à cheval
  if (goals.includes(from)) return null;
  const dist = { [from]: 0 }, first = {}, open = [from];
  while (open.length) {
    open.sort((a, b) => dist[b] - dist[a]); const k = open.pop();
    if (goals.includes(k)) return first[k];
    for (const e of NODE[k] || []) { if (s && roadShut.cut(s, e[0], 1)) continue; const d = dist[k] + roadLen(e[0]); if (dist[e[2]] === undefined || d < dist[e[2]]) { dist[e[2]] = d; first[e[2]] = first[k] || e; if (!open.includes(e[2])) open.push(e[2]); } }
  }
  return null;
}

// Contournement par le bas-côté : l'attelage (cheval en c.x, c.y, case k de sa route) double les `n` cases suivantes, prises par un
// attelage en panne. Retourne les cases à suivre [x1, y1, x2, y2...] du côté le moins boueux, ni eau ni obstacle (free(x, y) = libre
// pour lui) ; null s'il n'y a pas la place (pont, murs, bout de route).
export function detour(s, c, n, free, P = PATHS[c.r]) { // P : la voie suivie (cart_lane.js), sinon le fil de la route
  const d = c.d, ke = c.k + (n + 1) * d; if (!inRoad(c.r, ke)) return null;
  const k1 = c.k + d, ux = P[k1 * 2] - c.x, uy = P[k1 * 2 + 1] - c.y, wet = wetOf(s); let best = null, bm = 1e9;
  for (const [px, py] of ux && uy ? [[-ux, 0], [0, -uy]] : [[-uy, ux], [uy, -ux]]) { // un côté puis l'autre (route en biais : les deux cases qui la bordent)
    const out = []; let m = 0, x0 = c.x, y0 = c.y;
    for (let j = 1; j <= n; j++) {
      const k = c.k + j * d, x = P[k * 2] + px, y = P[k * 2 + 1] + py, v = peek(s, x, y);
      if ((v & 15) === 4 || (v >> 20) & 1 || Math.max(Math.abs(x - x0), Math.abs(y - y0)) > 1 || !free(x, y)) { out.length = 0; break; }
      m += softOf(v, 0) * wet - ((v >> 22) & 1); out.push(x, y); x0 = x; y0 = y;
    }
    if (out.length === n * 2 && Math.max(Math.abs(P[ke * 2] - x0), Math.abs(P[ke * 2 + 1] - y0)) <= 1 && m < bm) { bm = m; best = out; }
  }
  return best;
}

// Un arbre (couvert 2) à moins de r cases de (x, y) ? De quoi tailler un rayon, un moyeu de fortune. Du plus près au plus loin.
export function treeNear(s, x, y, r) {
  for (let d = 1; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx += (Math.abs(dy) === d ? 1 : 2 * d)) if (((peek(s, x + dx, y + dy) >> 10) & 3) === 2) return true;
  return false;
}
// Case du fossé où verse la charrette c (à côté de la caisse, en travers de la route) : [x, y, 1 si c'est l'eau].
export function ditchOf(s, c) {
  let dx = Math.sign(c.x - c.cx), dy = Math.sign(c.y - c.cy); const side = c.id & 1 ? 1 : -1; if (!dx && !dy) dx = 1;
  for (const k of [side, -side]) { const x = c.cx - dy * k, y = c.cy + dx * k; if ((peek(s, x, y) & 15) !== 4) return [x, y, 0]; }
  return [c.cx - dy * side, c.cy + dx * side, 1];
}
