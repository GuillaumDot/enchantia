// www/src/ways.js — Les chemins qu'on construit : sentier, route, parvis (pur, 0 DOM/Three/aléa). Une seule façon de faire pour le héros et
// pour les habitants : on trace (openWay), puis on avance pas à pas, à pied d'œuvre (workWay : tant de minutes par pas ; layWay : le pas
// posé). Un pas de sentier se débroussaille et se bat ; un pas de route prend une pierre et couvre trois cases de front ; un parvis se
// dalle case par case. Un arbre sur le tracé s'abat. Deux bouts : on peut y travailler à deux et se rejoindre au milieu.
// Le sol construit est une couche de la grille (grid.getCell.lay) : mêmes cases qu'une route tracée, donc charrettes, marcheurs, carte,
// flore et bruits de pas la lisent sans rien savoir d'ici. Rien dans grid.edits.
// Sauvegardé : s.w.wy = { n, l: [{ i, k, x, y, c: pas '0'-'7' (ou w, h du parvis), a, b: pas faits par bout, m: minutes en cours, o: qui, me: 1 héros,
// t: bourg, f: raison, cw: bras payés, p: 1 pierre payée d'avance, d: jour d'achèvement, u: dernier passage }] }. Transitoire : s.wt.wayIx (case -> chemin).
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { slopeAt } from './relief.js';
import { townCell, TC } from './settlement.js';
import { transientOf } from './climate.js';

const N = {}, OCC = 1 << 20, WAYB = 1 << 22;
export const DIR8 = Object.freeze([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]);
// code : couche de la grille ; w : largeur en cases ; min : minutes d'un pas ; stone : pierres d'un pas ; tire : fatigue d'un pas ;
// max : pas d'un seul tracé ; rise : dénivelé (m) permis d'une case à l'autre ; pay : cuivres d'un pas confié à des bras (pierre comprise)
export const WAY = Object.freeze({
  trail: Object.freeze({ code: 1, w: 2, label: 'Sentier', min: 2, stone: 0, tire: 1, max: 240, rise: 1.2, pay: 0.25 }),
  road: Object.freeze({ code: 2, w: 3, label: 'Route', min: 4, stone: 1, tire: 2, max: 200, rise: 0.75, pay: 1 }),
  court: Object.freeze({ code: 3, w: 1, label: 'Parvis', min: 3, stone: 1, tire: 1, max: 144, rise: 0.6, pay: 1 }) });
// reach : on pose à deux cases de soi ; tree : minutes d'un arbre ; tired : fatigue où l'on s'arrête ; open, list, steps : plafonds (sauvegarde) ;
// fade : jours sans passage avant qu'un sentier s'efface ; stale : jours avant qu'un chantier déserté soit clos là où il en est ; sprout : jours
// avant qu'un arbre reprenne sur un chemin effacé
export const WAYS = Object.freeze({ reach: 2, tree: 5, tired: 230, open: 12, list: 80, steps: 3600, fade: 60, stale: 40, sprout: 12, side: [2, 12] });
const BRUSH = { trail: [[0, 0], [1, 0], [0, 1], [1, 1]], road: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]], court: [[0, 0]] };
const ekey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;

export const waysOf = (s) => (s.w && s.w.wy && s.w.wy.l) || [];
const store = (s) => { const w = s.w || (s.w = {}); return w.wy || (w.wy = { n: 0, l: [] }); };
export const wayById = (s, id) => waysOf(s).find((q) => q.i === id) || null;
const PTS = new WeakMap(); // tracé -> suite de cases du milieu
export function ptsOf(q) {
  let P = PTS.get(q); if (P) return P; P = [];
  if (q.k === 'court') { for (let j = 0; j < q.h; j++) for (let i = 0; i < q.w; i++) P.push([q.x + (j & 1 ? q.w - 1 - i : i), q.y + j]); } // le boustrophédon : le poseur ne traverse pas son parvis
  else { let x = q.x, y = q.y; P.push([x, y]); for (const c of q.c) { const d = DIR8[+c]; P.push([x += d[0], y += d[1]]); } }
  PTS.set(q, P); return P;
}

// La case (x, y) pour un chemin de nature k : 1 à faire, 0 déjà aussi bien, -1 rien à y faire (eau, mur, maison, champ, jardin, meuble).
export function layable(s, k, x, y) {
  const g = s.grid, v = getCell(g, x, y), f = v & 15, cov = (v >> 10) & 3;
  if (v & WAYB && !(v & OCC)) return cov === 3 || k === 'trail' || f === 9 ? 0 : k === 'court' ? 1 : getCell.way(g, x, y) === 1 || (f === 2 && !getCell.way(g, x, y) && townCell.lane(x, y)) ? 1 : 0; // un pont reste un pont ; un sentier s'élargit en route
  if (f === 4 || f === 5 || f === 8 || getCell.sidx(v) || ((v >> 4) & 7) === 2) return -1;
  const t = townCell(x, y); if (t > TC.TOWN && t < TC.ROAD) return -1; // champs, jardins, parcelles, remparts
  return v & OCC ? (cov === 2 && t <= TC.CLEAR ? 1 : -1) : 1;
}
const treeOn = (s, x, y) => { const v = getCell(s.grid, x, y); return !!(v & OCC) && ((v >> 10) & 3) === 2; };
const DEAD_END = { water: 'L\'eau barre le tracé.', steep: 'La pente est trop raide.', shut: 'Quelque chose barre le tracé.', long: 'C\'est trop long d\'un seul tenant.', short: 'Trace au moins deux pas.', done: 'Il y a déjà un chemin ici.', side: 'Un parvis fait de 2 à 12 cases de côté.', cap: 'Trop de chantiers ouverts : finis-en un.', in: 'Pas entre quatre murs.' };

// Le devis d'un tracé { k, pts } ou { k: 'court', x, y, w, h } : { ok, why, text, n (pas), todo, min, stone, trees, m (mètres), pay }.
export function quoteWay(s, t) {
  const K = WAY[t.k], P = t.pts || ptsOf(t), o = { ok: false, why: '', n: P.length, todo: 0, min: 0, stone: 0, trees: 0, m: 0, pay: 0 }, seen = new Set();
  const bad = (w) => { if (!o.why) { o.why = w; o.text = DEAD_END[w]; } };
  if (t.k === 'court' && (Math.min(t.w, t.h) < WAYS.side[0] || Math.max(t.w, t.h) > WAYS.side[1])) bad('side');
  if (P.length > K.max + 1) bad('long'); if (P.length < 2) bad('short');
  if (!o.why) for (let i = 0; i < P.length; i++) {
    const [x, y] = P[i], c = layable(s, t.k, x, y); let n = 0, tr = 0;
    if (i && t.k !== 'court') {
      const [a, b] = P[i - 1], dg = a !== x && b !== y; o.m += dg ? 2.83 : 2;
      if (c === 1 && !((getCell(s.grid, x, y) >> 22) & 1) && Math.abs(slopeAt.rise(s.grid, a, b, x, y)) > K.rise * (dg ? 1.41 : 1)) bad('steep');
    }
    if (c < 0 && t.k !== 'court') bad((getCell(s.grid, x, y) & 15) === 4 ? 'water' : 'shut');
    for (const [dx, dy] of BRUSH[t.k]) { const k = ekey(x + dx, y + dy); if (seen.has(k)) continue; seen.add(k); if (layable(s, t.k, x + dx, y + dy) === 1) { n++; if (treeOn(s, x + dx, y + dy)) tr++; } }
    if (!n) continue;
    o.todo++; o.trees += tr; o.min += K.min + tr * WAYS.tree; o.stone += (getCell(s.grid, x, y) & 15) === 3 ? 0 : K.stone; // en terrain rocheux, la pierre est sur place
  }
  if (!o.why && !o.todo) bad('done');
  o.pay = Math.ceil(o.todo * K.pay + o.trees); o.ok = !o.why; return o;
}

// Ouvre un chantier. who : habitant ou héros (-1 : un bourg, o.t) ; o.p : pierre payée d'avance. Retourne { ok, q, quote, text }.
export function openWay(s, who, t, o = {}) {
  const quote = quoteWay(s, t); if (!quote.ok) return { ok: false, quote, text: quote.text };
  if (who >= 0 && Math.abs(getNpc(s, who, N).gridX) > 1024) return { ok: false, quote, text: DEAD_END.in };
  const L = waysOf(s), live = L.filter((q) => q.d === undefined).length, len = L.reduce((a, q) => a + (q.c ? q.c.length : 0), 0);
  if (live >= WAYS.open || L.length >= WAYS.list || len + quote.n > WAYS.steps) return { ok: false, quote, text: DEAD_END.cap };
  const S = store(s), q = { i: ++S.n, k: t.k, x: t.pts ? t.pts[0][0] : t.x, y: t.pts ? t.pts[0][1] : t.y };
  if (t.k === 'court') { q.w = t.w; q.h = t.h; }
  else { q.c = ''; for (let i = 1; i < t.pts.length; i++) { const d = DIR8.findIndex((e) => e[0] === t.pts[i][0] - t.pts[i - 1][0] && e[1] === t.pts[i][1] - t.pts[i - 1][1]); if (d < 0) return { ok: false, quote, text: DEAD_END.shut }; q.c += d; } }
  q.a = 0; q.b = 0; q.o = who; q.u = s.day; if (who >= 0 && who === s.playerIdx) q.me = 1; if (o.t !== undefined) q.t = o.t; if (o.p) q.p = 1;
  S.l.push(q); settle(s, q); s.events.push({ t: 'way_open', id: q.i, kind: q.k, who, x: q.x, y: q.y, tid: q.t, tick: s.tick });
  return { ok: true, q, quote, text: '' };
}

const todoAt = (s, q, k) => { const [x, y] = ptsOf(q)[k], L = []; for (const [dx, dy] of BRUSH[q.k]) if (layable(s, q.k, x + dx, y + dy) === 1) L.push([x + dx, y + dy]); return L; };
function settle(s, q) { // les pas déjà faits (route croisée, pont) ne coûtent rien ; plus rien à poser : le chemin est fini
  const n = ptsOf(q).length;
  while (q.a + q.b < n && !todoAt(s, q, q.a).length) q.a++;
  while (q.a + q.b < n && !todoAt(s, q, n - 1 - q.b).length) q.b++;
  if (q.a + q.b < n || q.d !== undefined) return false;
  q.d = s.day; q.u = s.day; for (const k of ['m', 'p', 'cw']) delete q[k];
  s.events.push({ t: 'way_done', id: q.i, kind: q.k, who: q.o, x: q.x, y: q.y, tid: q.t, tick: s.tick }); return true;
}

// Le front d'un bout du chantier (end 0 : départ, 1 : arrivée) : { k, x, y, min, stone, trees }, ou null si tout est posé.
export function frontOf(s, q, end = 0) {
  const P = ptsOf(q), k = end ? P.length - 1 - q.b : q.a; if (!q || q.d !== undefined || q.a + q.b >= P.length) return null;
  const [x, y] = P[k], T = todoAt(s, q, k).filter((c) => treeOn(s, c[0], c[1])).length, K = WAY[q.k];
  return { k, x, y, min: K.min + T * WAYS.tree, stone: q.p || (getCell(s.grid, x, y) & 15) === 3 ? 0 : K.stone, trees: T };
}

const stoneOf = (e) => (e && e.inv ? (e.inv.stone | 0) + 2 * (e.inv.stone_block | 0) : 0);
function payStone(e, n) { // un bloc taillé vaut deux pierres : le reste retourne au sac
  if (stoneOf(e) < n) return false;
  for (; n > 0; n--) { if ((e.inv.stone | 0) > 0) e.inv.stone--; else { e.inv.stone_block--; e.inv.stone = (e.inv.stone | 0) + 1; } }
  return true;
}
openWay.stones = (s, i) => stoneOf(s.ext[i]);

function layCell(s, q, x, y, who) { // la case change de nature : souche arrachée, repousse et roussi oubliés
  const g = s.grid, k = ekey(x, y), tree = treeOn(s, x, y), cut = s.cut && x + ',' + y;
  if (cut && s.cut[cut]) delete s.cut[cut];
  if (s.wt && s.wt.scorch) s.wt.scorch.delete(k);
  g.edits.delete(k); g.active.delete(k); getCell.lay(g, x, y, WAY[q.k].code); indexOf(s).set(k, q.i);
  if (!tree) return 0;
  s.events.push({ t: 'placed', kind: 'harvest', sub: 'tree', x, y, by: who, tick: s.tick });
  if (who >= 0 && who === s.playerIdx) { const e = s.ext[who]; e.inv.log = (e.inv.log | 0) + 1; }
  return 1;
}

// Un pas de chemin posé par who (-1 : les bras d'un bourg) au bout end. Retourne { ok, done, far, need, text }.
export function layWay(s, who, id, end = 0) {
  const q = wayById(s, id), F = q && frontOf(s, q, end); if (!F) return { ok: false, done: true, text: 'Le chantier est fini.' };
  if (who >= 0) {
    const n = getNpc(s, who, N); if (Math.max(Math.abs(n.gridX - F.x), Math.abs(n.gridY - F.y)) > WAYS.reach) return { ok: false, far: true, text: 'Le chantier est plus loin.' };
    if (n.fatigue > WAYS.tired) return { ok: false, need: 'rest', text: 'Tu ne tiens plus debout.' };
    if (F.stone && !payStone(s.ext[who], F.stone)) return { ok: false, need: 'stone', text: 'Il te faut des pierres : casse un rocher.' };
    setNpc(s, who, { fatigue: Math.min(255, n.fatigue + WAY[q.k].tire + F.trees * 3) });
  }
  let log = 0; for (const [x, y] of todoAt(s, q, F.k)) log += layCell(s, q, x, y, who);
  if (end) q.b++; else q.a++; q.u = s.day;
  s.events.push({ t: 'way_lay', id, kind: q.k, who, x: F.x, y: F.y, tick: s.tick });
  return { ok: true, done: settle(s, q), log };
}

// min minutes d'ouvrage au bout end : autant de pas posés que le temps le permet. Retourne { ok, n, done, far, need, text, pct }.
export function workWay(s, who, id, end = 0, min = 1) {
  const q = wayById(s, id); let F = q && frontOf(s, q, end), n = 0; if (!F) return { ok: false, done: true, n, text: 'Le chantier est fini.' };
  const m = q.m || (q.m = [0, 0]); m[end] += min;
  while (F && m[end] >= F.min) { const r = layWay(s, who, id, end); if (!r.ok) { m[end] = Math.min(m[end], F.min); return { ...r, n }; } m[end] -= F.min; n++; if (r.done) return { ok: true, done: true, n, pct: 100 }; F = frontOf(s, q, end); }
  if (!m[0] && !m[1]) delete q.m;
  return { ok: true, n, done: !F, pct: Math.floor((q.a + q.b) * 100 / ptsOf(q).length) };
}

const indexOf = (s) => { const w = transientOf(s); return w.wayIx || (w.wayIx = new Map()); };
export function wayAt(s, x, y) { return getCell.way(s.grid, x, y) ? wayById(s, indexOf(s).get(ekey(x, y))) : null; }

// Partie chargée, chemin retiré : la couche se refait d'après les tracés, dans l'ordre où ils furent ouverts.
export function rebuildWays(s) {
  const g = s.grid; for (const k of g.ways ? [...g.ways.keys()] : []) getCell.lay(g, (k >>> 16) << 16 >> 16, (k & 0xffff) << 16 >> 16, 0);
  const IX = indexOf(s); IX.clear();
  for (const q of waysOf(s)) { const P = ptsOf(q), n = P.length; for (let k = 0; k < n; k++) if (k < q.a || k >= n - q.b) for (const [x, y] of todoAt(s, q, k)) { getCell.lay(g, x, y, WAY[q.k].code); IX.set(ekey(x, y), q.i); } }
  return IX.size;
}
// Un chemin s'en va : la terre et l'herbe reviennent, les arbres abattus repoussent plus tard (s.cut, comme une coupe).
export function tearWay(s, id) {
  const L = waysOf(s), j = L.findIndex((q) => q.i === id), g = s.grid; if (j < 0 || (s.w.wy.net || []).some((e) => e[0] === id)) return false; // les charrettes y passent (way_net.js) : il reste
  const own = [...indexOf(s)].filter((e) => e[1] === id).map((e) => e[0]), [q] = L.splice(j, 1); rebuildWays(s);
  for (const k of own) { const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16; if (g.edits.has(k) || !treeOn(s, x, y)) continue; const v = getCell(g, x, y); setCell(g, x, y, (v & ~OCC & ~(3 << 10)) >>> 0); (s.cut || (s.cut = {}))[x + ',' + y] = ['tree', v, s.day + WAYS.sprout + (k % 9)]; }
  s.events.push({ t: 'way_gone', id, kind: q.k, x: q.x, y: q.y, tid: q.t, tick: s.tick }); return true;
}
// Un chantier qu'on laisse là : ce qui est posé reste, un chemin fini par bout (deux pas au moins ; rangées entières d'un parvis), le reste du tracé s'oublie.
export function cutWay(s, id) {
  const q = wayById(s, id); if (!q || q.d !== undefined) return 0; const P = ptsOf(q), n = P.length, L = waysOf(s), out = [], keep = { o: q.o, u: s.day, d: s.day }; for (const k of ['me', 't', 'f']) if (q[k] !== undefined) keep[k] = q[k];
  if (q.k === 'court') for (const [y, h] of [[q.y, Math.floor(q.a / q.w)], [q.y + q.h - Math.floor(q.b / q.w), Math.floor(q.b / q.w)]]) { if (h) out.push({ k: q.k, x: q.x, y, w: q.w, h, a: q.w * h, b: 0, ...keep }); }
  else for (const [i, m] of [[0, q.a], [n - q.b, q.b]]) if (m > 1) out.push({ k: q.k, x: P[i][0], y: P[i][1], c: q.c.slice(i, i + m - 1), a: m, b: 0, ...keep });
  for (const o of out) L.push({ i: ++s.w.wy.n, ...o }); tearWay(s, id); return out.length;
}
