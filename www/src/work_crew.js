// www/src/work_crew.js — L'équipe d'un chantier (pur, 0 DOM/Three/aléa). Chaque bras fait un vrai travail, dans l'ordre des métiers : creuser la tranchée,
// apporter du dépôt ce qui manque, prendre au tas une pièce, la porter à sa place, l'y poser. Rien n'apparaît : une pièce consomme ce qui est au pied du mur,
// et le tas ne se remplit que de ce que le bourg a en réserve. À vue du héros, seuls les bras qu'on voit avancent l'ouvrage (job_world.js les y mène) ;
// au loin, l'équipe avance à l'heure. De 7 h à 18 h ; ni par l'orage, ni au mortier quand il gèle.
// Transitoire (works.liveOf) : L.prog (pièce -> minutes d'ouvrage), L.mat (pièces dont la matière est à pied d'œuvre), L.spot (tas, dépôt).
// LINK porter à deux (fil « Rendre les PNJ naturels face aux obstacles ») : PIECE[…].hands dit combien de bras lèvent une pièce ; ici chacun vient à pied d'œuvre avec sa part.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { airTemp, transientOf } from './climate.js';
import { townOf, townTake, GOODS } from './economy.js';
import { tradeOf } from './livelihood.js';
import { stepNpcRoutines } from './npc_routine.js';
import { stepMind } from './mind.js';
import { PIECE, frameOf, nextPieces } from './frame.js';
import { clearRubble, BREAK } from './collapse.js';
import { worksOf, workAt, liveOf, setPieces, finishWork, wallStep, DIR4 } from './works.js';
import { furnAt } from './interiors.js';

// hands : bras d'une équipe ; dig : minutes d'un tronçon de tranchée ; trade : part d'ouvrage de qui n'est pas du métier ; far : part utile d'une heure au loin ;
// near : cases autour du héros où seuls comptent les bras qu'on voit ; load : ce qu'une charrette à bras apporte [poutres, planches, pierres, couverture] ;
// keep : réserve que le bourg ne donne pas à un chantier ; depot : cases du dépôt au plus
export const CREW = Object.freeze({ from: 7, to: 18, hands: 5, dig: 10, trade: 0.8, far: 0.6, near: 26, load: Object.freeze([4, 8, 8, 8]), keep: 4, depot: 20 });
export const MATS = Object.freeze(['beam', 'plank', 'stone', 'cover']);
const GOOD = Object.freeze({ beam: ['wood', 1], plank: ['plank', 1], cover: ['wood', 0.25] }); // d'une bûche, une poutre ou quatre brassées de bardeaux ; la pierre vient de la carrière (work_stock.js)
const RANK = { mason: 4, logger: 4, woodcutter: 4, peasant: 3, farmer: 2 };
const SKILL = { mason: { mason: 1 }, logger: { carpenter: 1 }, woodcutter: { carpenter: 1 }, peasant: { roofer: 1, digger: 1 }, farmer: { roofer: 1, digger: 1 } };
const FL = MATH_CAPS.FLAGS, N = {}, P = {}, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const hourOf = (s) => s.minute / 60;
export const crewOpen = (s) => hourOf(s) >= CREW.from && hourOf(s) < CREW.to && s.weather !== 3;
// Ce qui arrête l'ouvrage aujourd'hui, en mots : '' si rien.
export function haltOf(s, q) {
  const L = liveOf(s, q), p = raw(q) && (q.g | 0) < L.F.n ? 'base' : nextPieces.phase(L.F, L.a); if (!p) return ''; if (s.weather === 3) return 'storm';
  if ((p === 'base' || (L.F.stone && (p === 'post' || p === 'wall'))) && airTemp(s) < 0) return 'frost'; // le mortier gèle avant de prendre
  return q.st !== undefined ? 'pay' : q.h || ''; // q.st : la paie n'est pas venue (site_life.js)
}
export const HALT_FR = Object.freeze({ storm: 'L\'orage arrête le chantier.', frost: 'Il gèle : le mortier ne prendrait pas.', wood: 'On attend du bois.', plank: 'On attend des planches.', stone: 'On attend de la pierre.', coin: 'Plus un cuivre pour acheter la matière.', pay: 'L\'équipe n\'a pas été payée.' });
export const isOpenWork = (s, q) => raw(q) || nextPieces.done(liveOf(s, q).F, liveOf(s, q).a) < 1; // à bâtir, ou abîmé (neuf ou ancien)
const raw = isOpenWork.raw = (q) => !!q.b && q.d === undefined; // maison neuve pas encore finie

const prog = (L) => L.prog || (L.prog = new Map()), mat = (L) => L.mat || (L.mat = new Set());
const ONE = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], pays = (q, c) => c.every((n, j) => q.m[j] >= n), take = (q, c, k = 1) => c.forEach((n, j) => { q.m[j] = Math.max(0, Math.round((q.m[j] - n * k) * 100) / 100); });
export function lacks(s, q) { // matière qui manque pour la phase en cours et la suivante : indices de MATS, la plus pressante d'abord
  const L = liveOf(s, q), D = PIECE[L.F.mat], need = [0, 0, 0, 0], Q = nextPieces(L.F, L.a); for (const i of Q.slice(0, 10)) if (!mat(L).has(i)) D[L.F.part[i]].cost.forEach((c, j) => { need[j] += c; });
  const all = nextPieces.bill(L.F, L.a); for (const i of mat(L)) if (L.a[i] < 2) D[L.F.part[i]].cost.forEach((c, j) => { all[j] -= c; });
  const o = []; for (let j = 0; j < 4; j++) if (q.m[j] < need[j]) o.push(j); for (let j = 0; j < 4; j++) if (!o.includes(j) && q.m[j] < Math.min(all[j], CREW.load[j] * 2)) o.push(j); return o;
}
lacks.now = (s, q) => { const L = liveOf(s, q), D = PIECE[L.F.mat]; return nextPieces(L.F, L.a).every((i) => !mat(L).has(i) && !pays(q, D[L.F.part[i]].cost)); }; // rien à poser avec ce qu'on a
// Le bourg charge une charrette à bras : ce que sa réserve permet, sorti de ses stocks. Retourne la quantité (0 : il n'en a pas).
export function draw(s, q, j) { const n = load(s, q, j), v = q.o !== undefined && draw.buy ? draw.buy(s, q, j, n) : n; if (v > 0) delete q.h; else if (lacks.now(s, q)) q.h = v < 0 ? 'coin' : j === 1 ? 'plank' : j === 2 ? 'stone' : 'wood'; return Math.max(0, v); }
draw.buy = null; // plot_hero.js : le héros paie la matière de sa maison
function load(s, q, j) {
  const k = MATS[j], g = GOOD[k], want = CREW.load[j]; if (!g) return draw.stone ? draw.stone(s, q, want) : want; const t = townOf(s, q.t); if (!t) return q.t === undefined ? want : 0;
  const have = (b) => Math.max(0, t.g[GOODS.indexOf(b)] - CREW.keep), n = Math.min(want, Math.floor(have(g[0]) / g[1])); if (n > 0) return townTake(s, q.t, g[0], n * g[1]) ? n : 0;
  const w = k === 'plank' ? Math.min(want / 2, Math.floor(have('wood'))) : 0; return w > 0 && townTake(s, q.t, 'wood', w) ? w * 2 : 0; // plus une planche au bourg : on refend des bûches
}
draw.stone = null; // work_stock.js : la carrière et son carreau
const bring = (s, q, j) => { const n = draw(s, q, j); if (n) take(q, ONE[j], -n); return n; };

function put(s, q, i, by = -1) { // la pièce i est en place
  const L = liveOf(s, q), was = L.a[i], fix = !q.b || q.d !== undefined || was === 1; prog(L).delete(i); mat(L).delete(i); setPieces(s, q, [i], fix ? 2 : 3);
  s.events.push({ t: 'work_piece', id: q.i, k: L.F.part[i], i, x: q.x, y: q.y, by, tick: s.tick }); finishWork(s, q);
}
// m minutes d'un bras sur la pièce i ; la matière doit être à pied d'œuvre. Retourne vrai quand la pièce est posée.
export function workPiece(s, q, i, m, by = -1) {
  const L = liveOf(s, q), D = PIECE[L.F.mat][L.F.part[i]]; if (L.a[i] >= 2) return false; const v = (prog(L).get(i) || 0) + m; if (v < D.min * D.hands) { prog(L).set(i, v); return false; } put(s, q, i, by); return true;
}
export function dig(s, q, m) { const L = liveOf(s, q); L.dug = (L.dug || 0) + m; while (L.dug >= CREW.dig && (q.g | 0) < L.F.n) { L.dug -= CREW.dig; q.g = (q.g | 0) + 1; } L.rev++; return q.g >= L.F.n; }

// Une heure d'équipe loin des yeux : tranchée, apports, pièces dans l'ordre. m : minutes de bras. Retourne les pièces posées.
export function advance(s, q, m) {
  const L = liveOf(s, q), D = PIECE[L.F.mat]; let n = 0; q.u = s.day; const h = haltOf(s, q); if (h && h !== q.h) return 0;
  if (raw(q) && (q.g | 0) < L.F.n) { const w = Math.min(m, (L.F.n - (q.g | 0)) * CREW.dig); dig(s, q, w); m -= w; }
  if (q.z) { m -= clearRubble.left(q) / BREAK.dig; clearRubble(q, 1e4); L.rev++; }
  for (let g = 0; g < 60 && m > 0; g++) {
    const l = lacks(s, q); if (l.length && (lacks.now(s, q) || m > 30)) { for (const j of l.slice(0, 2)) if (bring(s, q, j)) m -= 12; if (lacks.now(s, q)) break; } // un aller-retour au dépôt
    const Q = nextPieces(L.F, L.a), i = Q.find((k) => mat(L).has(k) || pays(q, D[L.F.part[k]].cost)); if (i === undefined) break;
    const C = D[L.F.part[i]], left = C.min * C.hands - (prog(L).get(i) || 0), w = Math.min(m, left); if (!mat(L).has(i)) { take(q, C.cost); mat(L).add(i); }
    m -= w; if (workPiece(s, q, i, w)) n++; if (!isOpenWork(s, q)) break;
  }
  return n;
}

// ---- à vue : où se tenir, quoi faire
const cell = (F, at, x, z) => frameOf.world(F, at, x, z).map(Math.round);
export function spotsOf(s, q) { // [tas, dépôt] : cases ; le tas à un angle de la façade, le dépôt à la porte du bourg qui garde le bois, ou au bord du chemin
  const L = liveOf(s, q); if (L.spot) return L.spot; const F = L.F, T = SETTLEMENTS[q.t], ok = (c) => !s.blocked(c[0], c[1]);
  const pile = [[F.w + 1, F.dp + 1], [-F.w - 1, F.dp + 1], [F.w + 1, F.dp - 1], [-F.w - 1, F.dp - 1], [F.w + 1, -F.dp - 1], [-F.w - 1, -F.dp - 1], [1, F.dp + 3]].map((c) => cell(F, L.at, ...c)).find(ok) || cell(F, L.at, 1, F.dp + 1);
  let b = null, bd = CREW.depot; for (const l of (T && T.lots) || []) { if (!l.door || !/^(store|workshop|granary|barn)$/.test(l.use || l.shop || '')) continue; const d = cheb(l.door[0], l.door[1], q.x, q.y); if (d < bd && d > 3 && ok(l.door)) { bd = d; b = l.door; } }
  const y = spotsOf.yard && spotsOf.yard(s, q); if (y) b = y;
  if (!b) { const d = DIR4[q.r]; for (let k = 11; k > 3 && !b; k--) for (const m of [0, 2, -2]) { const c = [q.x + d[0] * k + d[1] * m, q.y + d[1] * k + d[0] * m]; if (ok(c)) { b = c; break; } } }
  return (L.spot = [pile, b || pile]);
}
spotsOf.yard = null; // town_yard.js : la réserve du bourg, si elle n'est pas trop loin
export function standFor(s, q, i, who = 0, busy = null) { // la case d'où l'on pose la pièce i, et ce qu'on regarde : [x, y, fx, fy, hauteur du plancher (m)]
  const { F, at } = liveOf(s, q), p = F.part[i], A = frameOf.at(F, i); let mx = A[0], mz = A[2], nx = A[3], nz = A[4]; const h = frameOf.deck(F, p);
  if (p === 'truss') { const c = frameOf.corner(F, F.foot(i - F.off.truss, who & 1)), sd = who & 1 ? -1 : 1; mx = c[0]; mz = c[1]; nx = F.axis ? sd : 0; nz = F.axis ? 0 : sd; if (F.axis) mz -= Math.sign(mz) || 1; else mx -= Math.sign(mx) || 1; }
  else if (p === 'roof') { const b = (i - F.off.roof) % F.A, sd = (2 * b < F.A - 1) === !F.axis ? 1 : -1; if (F.axis) { mx = sd * F.w; nx = sd; nz = 0; } else { mz = sd * F.dp; nx = 0; nz = sd; } }
  else if (p === 'post' && !F.stone) { mx -= (Math.sign(mx) || 1) * (nx ? 0 : 1); mz -= (Math.sign(mz) || 1) * (nz ? 0 : 1); }
  const gut = wallStep.open(s, q), ok = (c) => (!s.blocked(c[0], c[1]) || (gut && workAt(s, c[0], c[1]) === q && !furnAt.solid(c[0], c[1]))) && !(busy && busy.has(c[0] * 65536 + c[1])), f0 = frameOf.world(F, at, mx - nx * 0.5, mz - nz * 0.5);
  for (const o of [1, 3, -1]) { const c = cell(F, at, mx + nx * o, mz + nz * o); if (ok(c)) { return [c[0], c[1], f0[0], f0[1], o === 1 ? Math.max(0, h) : 0]; } }
  let b = null, bd = 9; for (let k = 0; k < F.n; k++) { const e = frameOf.at(F, F.off.base + k), c = cell(F, at, e[0] + e[3], e[2] + e[4]), d = Math.hypot(e[0] - mx, e[2] - mz); if (d < bd && ok(c)) { bd = d; b = c; } } // mur mitoyen : du plus près qu'on peut
  return b && [b[0], b[1], f0[0], f0[1], 0];
}
const crewAt = (s, q) => { const o = []; for (const r of ((s.wt && s.wt.workAct) || new Map()).values()) if (r.wk === q.i) o.push(r); const h = s.wt && s.wt.help; if (h && h.r && h.id === q.i) o.push(h.r); return o; };
// L'équipe du jour : des gens du bourg, choisis pour leur métier (un maçon, un bûcheron qui sait équarrir, puis des bras), les plus proches d'abord. idx -> chantier.
export function crewOf(s) {
  const T = transientOf(s), C = T.wkCrew; if (C && C.d === s.day && C.n === worksOf(s).length) return C.m; const m = new Map(); T.wkCrew = { d: s.day, n: worksOf(s).length, m };
  for (const q of worksOf(s)) {
    if (!q.cw || !isOpenWork(s, q)) continue; const L = [];
    for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== q.t || m.has(i) || i === s.playerIdx || e.follow || e.go || e.cart !== undefined || e.jb !== undefined || e.bs !== undefined || !e.work) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.hp < n.maxHp * 0.5) continue; const t = tradeOf(s, i, n, e), k = RANK[t]; if (k) L.push([k * 1000 - Math.hypot(n.gridX - q.x, n.gridY - q.y), i, t]); }
    L.sort((a, b) => b[0] - a[0] || a[1] - b[1]); const got = [], seen = new Set(); for (const o of L) if (got.length < q.cw && (o[2] === 'mason' || o[2] === 'logger') && !seen.has(o[2])) { seen.add(o[2]); got.push(o); } // d'abord un homme de chaque métier
    for (const o of L.sort((a, b) => (b[0] % 1000 + 1000) % 1000 - (a[0] % 1000 + 1000) % 1000)) if (got.length < q.cw && !got.includes(o)) got.push(o); for (const o of got) m.set(o[1], q);
  }
  return m;
}
crewOf.post = (s, i, k = 0) => { const q = s.w && s.w.wk && crewOf(s).get(i); if (!q || !isOpenWork(s, q) || !crewOpen(s)) return null; const [p] = spotsOf(s, q), o = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]].map((d) => [p[0] + d[0], p[1] + d[1]]).filter((c) => !s.blocked(c[0], c[1])), c = o[(i + k) % Math.max(1, o.length)] || p; return [c[0], c[1], q.x, q.y]; }; // entre deux ouvrages : au pied du mur
export const skillOf = (trade, who) => ((SKILL[trade] || {})[who] ? 1 : CREW.trade);

// L'ouvrage de l'habitant i, du métier trade, s'il est d'une équipe (job_world.findJobTarget) ; null : pas de bras à y mettre.
export function siteJob(s, i, trade, own = null) { // own : le chantier où le héros prête ses bras (work_use.js), à toute heure
  if ((!own && !crewOpen(s)) || !s.w || !s.w.wk) return null; const n = getNpc(s, i, N), X = n.gridX, Y = n.gridY, mine = own || crewOf(s).get(i);
  for (const q of mine ? [mine] : []) {
    if (!isOpenWork(s, q) || cheb(X, Y, q.x, q.y) > CREW.near * 1.6) continue;
    const W = crewAt(s, q), B = new Set(W.map((r) => (r.to || r).sx * 65536 + (r.to || r).sy)), L = liveOf(s, q), F = L.F, D = PIECE[F.mat]; if (W.length >= q.cw && !own) continue; const stop = haltOf(s, q); if (stop && stop !== q.h && !(own && stop === 'pay')) continue;
    const [pile, depot] = spotsOf(s, q), at = (c, k) => ({ wk: q.i, x: c[0], y: c[1], sx: c[0], sy: c[1], kind: k });
    if (q.z && !raw(q)) { let o = null; for (let k = 0; k < F.n && !o && W.length < 4; k++) o = standFor(s, q, F.off.base + (k + i * 7) % F.n, 0, B); if (o) return { wk: q.i, pc: -1, live: () => !!q.z, kind: 'wclear', x: o[2], y: o[3], sx: o[0], sy: o[1], sk: 1 }; } // d'abord, déblayer
    if (raw(q) && (q.g | 0) < F.n) { const k = (q.g | 0) + W.filter((r) => r.kind === 'wdig').length, o = k < F.n && standFor(s, q, k, 0, B); if (o && W.length < 4) return { wk: q.i, pc: k, live: () => (q.g | 0) <= k, kind: 'wdig', x: o[2], y: o[3], sx: o[0], sy: o[1], sk: skillOf(trade, 'digger') }; }
    const l = lacks(s, q), H = W.filter((r) => r.kind === 'whaul'); if (l.length && H.length < (lacks.now(s, q) ? 3 : 1)) { const j = l.find((k) => !H.some((r) => r.j === k)); if (j !== undefined) return { ...at(depot, 'whaul'), j, pile, x: q.x, y: q.y }; }
    if (raw(q) && (q.g | 0) < F.n) continue;
    const Q = nextPieces(F, L.a), on = (p) => W.filter((r) => r.pc === p && r.kind === 'wset').length;
    let p = Q.find((k) => { const c = on(k); return c > 0 && c < D[F.part[k]].hands; }); const help = p !== undefined;
    if (!help) p = Q.find((k) => !on(k) && (mat(L).has(k) || pays(q, D[F.part[k]].cost)) && skillOf(trade, D[F.part[k]].who) === 1) ?? Q.find((k) => !on(k) && (mat(L).has(k) || pays(q, D[F.part[k]].cost)));
    if (p === undefined) continue; const o = standFor(s, q, p, on(p), B); if (!o) continue;
    const job = { wk: q.i, pc: p, live: () => L.a[p] < 2, kind: 'wset', part: F.part[p], sk: skillOf(trade, D[F.part[p]].who), to: { sx: o[0], sy: o[1], x: o[2], y: o[3], h: o[4] } };
    return help || mat(L).has(p) ? { ...job, ...job.to, k0: 1 } : { ...job, ...at(pile, 'wset') };
  }
  return null;
}
// L'étape k d'un ouvrage de chantier commence pour l'habitant du relevé r (job_world.next) : il a pris sa charge, il va la porter. Faux : l'étape n'a plus lieu d'être.
siteJob.go = (s, r) => {
  const q = worksOf(s).find((w) => w.i === r.wk); if (!q) return false; const L = liveOf(s, q);
  if (r.kind === 'whaul') { if (r.k === 1) { const n = draw(s, q, r.j); if (!n) return false; r.load = MATS[r.j]; r.ln = n; r.sx = r.pile[0]; r.sy = r.pile[1]; } return true; }
  if (r.kind === 'wset' && r.k === 1) { const c = PIECE[L.F.mat][r.part].cost; if (L.a[r.pc] >= 2 || !pays(q, c)) return false; take(q, c); mat(L).add(r.pc); r.load = r.part; Object.assign(r, r.to); L.rev++; }
  return true;
};
// Il s'arrête (fini, appelé ailleurs, la nuit) : ce qu'il portait encore retourne au tas.
siteJob.end = (s, r) => {
  const q = worksOf(s).find((w) => w.i === r.wk); if (!q || !r.load) return; const L = liveOf(s, q);
  if (r.kind === 'whaul') { take(q, ONE[r.j], -r.ln); delete q.h; L.rev++; } else if (!r.active && !r.set && mat(L).has(r.pc) && L.a[r.pc] < 2) { mat(L).delete(r.pc); take(q, PIECE[L.F.mat][r.part].cost, -1); } r.load = '';
};

stepNpcRoutines.site = crewOf.post; stepMind.site = siteJob.held = (s, i) => { const q = s.w && s.w.wk && crewOpen(s) && crewOf(s).get(i); return !!q && isOpenWork(s, q) && !haltOf(s, q); }; // le chantier d'abord : ni courses, ni son métier
stepWorks.hero = null; // stepHelp (work_use.js)

// Chaque pas du cœur (sim_core.simTick), au changement de minute. Retourne les chantiers à l'œuvre.
export function stepWorks(s, clk) {
  if (!clk || !worksOf(s).length) return 0; if (stepWorks.hero) stepWorks.hero(s); const W = (transientOf(s).workAct || new Map()), p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null; let k = 0;
  for (const r of W.values()) { // les bras qu'on voit
    if (r.wk === undefined || !r.active || r.hero) continue; const q = worksOf(s).find((w) => w.i === r.wk); if (!q) continue;
    if (r.kind === 'wdig') dig(s, q, r.sk || 1); else if (r.kind === 'wclear') { clearRubble(q, 1); liveOf(s, q).rev++; } else if (r.kind === 'wset' && r.k === 1) { r.set = 1; workPiece(s, q, r.pc, r.sk || 1, r.idx); }
  }
  const wt = transientOf(s), C = wt.wkNear || (wt.wkNear = new Set()); C.clear(); if (!crewOpen(s)) return 0;
  if (p) for (const [i, q] of crewOf(s)) if (cheb(p.gridX, p.gridY, q.x, q.y) <= CREW.near && siteJob.held(s, i)) C.add(i); // ils viennent de leur champ, même de loin (npc_routine.js)
  for (const q of [...worksOf(s)]) {
    if (!q.cw || !isOpenWork(s, q)) continue; k++; if (p && cheb(p.gridX, p.gridY, q.x, q.y) <= CREW.near) { if (q.h && s.minute % 60 === 0) delete q.h; continue; } // à vue : personne n'y est, rien ne bouge
    if (s.minute % 60 === 0) advance(s, q, 60 * CREW.far * q.cw);
  }
  return k;
}
