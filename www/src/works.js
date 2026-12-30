// www/src/works.js — Les ouvrages : tout bâtiment qui n'est pas entier, et toute maison bâtie en cours de partie (pur, 0 DOM/Three/aléa). Un ouvrage est
// une charpente (frame.js) posée sur la carte, dont chaque pièce est là, brisée, réparée ou absente. Les ouvriers (work_crew.js), le héros (work_use.js),
// le feu et les coups (collapse.js) ne changent rien d'autre que ces pièces ; l'image (gfx_works.js) et les pas (wallStep) les lisent.
// Sauvegardé, seulement pour ce qui s'écarte du plan d'origine : s.w.wk = { n, l: [{ i, x, y (case de la parcelle), r (quart de tour vers la rue), w, p, c (cases,
// colonne de la porte), k (modèle), ty, t (bourg), o (maître d'ouvrage), a (pièces, frame.packState), b : 1 maison neuve, d : jour où elle fut finie,
// g : tronçons de tranchée creusés, m : [poutres, planches, pierres, couverture] au pied du mur, u : dernier jour d'ouvrage }] }.
// Transitoire : s.wt.wk = { cell (case -> ouvrage), live (ouvrage -> { F, a, at, rev }), rev }.
// LINK étages (fil « Peupler les mines vides ») : un plancher visible sur place serait une pièce de plus, ajoutée à la fin de frameOf (off, len) ; rien ici ne suppose un seul niveau.
import { frameOf, packState, unpackState, nextPieces } from './frame.js';
import { cellsOf } from './room_fit.js';
import { roomAt, roomById, furnAt } from './interiors.js';
import { thingAt } from './thing_at.js';
import { SETTLEMENTS } from './settlement.js';
import { getCell } from './grid.js';
import { transientOf } from './climate.js';
import { lotNear } from './entropy.js';
import { roomBlock } from './doors.js';

export const WORKS = Object.freeze({ list: 48, fresh: 24 }); // ouvrages gardés en tout ; maisons neuves au plus (sauvegarde)
export const DIR4 = Object.freeze([[0, 1], [1, 0], [0, -1], [-1, 0]]);
const K = (x, y) => (x + 32768) * 65536 + y + 32768, OCC = 1 << 20;
const quarter = (d) => DIR4.findIndex((q) => q[0] === d[0] && q[1] === d[1]);

export const worksOf = (s) => (s.w && s.w.wk && s.w.wk.l) || [];
const store = (s) => { const w = s.w || (s.w = {}); return w.wk || (w.wk = { n: 0, l: [] }); };
const tr = (s) => { const w = transientOf(s); return w.wk || (w.wk = { cell: new Map(), live: new Map(), rev: 0, seen: 0 }); };
worksOf.all = (s) => { const V = s.wt && s.wt.wkv; return V && V.m.size ? worksOf(s).concat([...V.m.values()]) : worksOf(s); }; // avec les maisons usées des environs (work_wear.js), qui ne se sauvegardent pas
export const workById = (s, id) => (id < 0 ? worksOf.all(s) : worksOf(s)).find((q) => q.i === id) || null;
export const workAt = (s, x, y) => { const T = s.wt && s.wt.wk; return (T && T.cell.get(K(x, y))) || null; }; // l'ouvrage dont l'emprise contient la case
export const cellsOfWork = (q) => cellsOf(q.x, q.y, DIR4[q.r], q.w, q.p);

// L'état vivant d'un ouvrage : { F (plan), a (pièces), at (place), rev (change à chaque pièce) }.
export function liveOf(s, q) {
  const T = tr(s); let L = T.live.get(q.i); if (L && L.q === q) return L;
  const F = frameOf(q.k, q.w, q.p, q.c); L = { q, F, a: unpackState(q.a, F.N), at: { x: q.x, y: q.y, d: DIR4[q.r] }, rev: 1, room: 0 };
  const r = roomAt(q.x, q.y); L.room = r && r.x === q.x && r.y === q.y ? r.id : 0; T.live.set(q.i, L); return L;
}
// Change des pièces (indices) d'un ouvrage : v = état commun, ou fonction de l'état d'avant.
export function setPieces(s, q, list, v) {
  const L = liveOf(s, q); for (const i of list) L.a[i] = typeof v === 'function' ? v(L.a[i], i) : v; q.a = packState(L.a); q.u = s.day; L.rev++; tr(s).rev++; if (setPieces.after) setPieces.after(s, q, L); return L;
}
setPieces.after = null; // work_wear.js : l'usure du lot suit ses pièces
const index = (s, q, on = true) => { const C = tr(s).cell; for (const [x, y] of cellsOfWork(q)) if (on) C.set(K(x, y), q); else if (C.get(K(x, y)) === q) C.delete(K(x, y)); };
const ground = (s, q, code) => { if (q.b) for (const [x, y] of cellsOfWork(q)) getCell.raise(s.grid, x, y, code); }; // maison neuve : terre battue, puis maison close

// Le plan d'un bâtiment déjà debout, d'après sa pièce (interiors.js) : celui que l'on voit (thing_at.block). null : pas de charpente connue.
export function planOfRoom(r) {
  if (!r || !r.in || r.part) return null; const T = SETTLEMENTS[r.town], m = thingAt.block(r.x, r.y, r.type, r.rot, (T && thingAt.WOODY[T.style]) || (T ? '' : 'wood')), g = quarter(r.d);
  return m && g >= 0 && frameOf(m.k, r.w, r.dp, r.col | 0) ? { x: r.x, y: r.y, r: g, w: r.w, p: r.dp, c: r.col | 0, k: m.k, ty: r.type, t: r.town } : null;
}
// Ouvre un ouvrage : b : maison neuve (rien n'est posé) ; sinon un bâtiment debout, encore entier, qu'on va entamer. Retourne l'ouvrage, ou null (plafond).
export function openWork(s, plan, o = {}) {
  const S = store(s); if (!plan || S.l.length >= WORKS.list || (o.b && S.l.filter((q) => q.b).length >= WORKS.fresh)) return null;
  const F = frameOf(plan.k, plan.w, plan.p, plan.c), q = { i: ++S.n, x: plan.x, y: plan.y, r: plan.r, w: plan.w, p: plan.p, c: plan.c, k: plan.k, ty: plan.ty || 'house', t: plan.t, a: packState(new Uint8Array(F.N).fill(o.b ? 0 : 3)), u: s.day, m: [0, 0, 0, 0], ...o };
  S.l.push(q); index(s, q); ground(s, q, 1); tr(s).rev++; s.events.push({ t: 'work_open', id: q.i, x: q.x, y: q.y, town: q.t, fresh: !!q.b, tick: s.tick }); return q;
}
// L'ouvrage du bâtiment qui contient (x, y) ; le crée (entier) s'il est debout et qu'on ne l'a jamais entamé.
export function workOn(s, x, y, make = true) {
  const q = workAt(s, x, y); if ((q && q.v === undefined) || !make) return q; if (!q) { const r = roomAt(x, y); return r ? openWork(s, planOfRoom(r)) : null; }
  if (store(s).l.length >= WORKS.list) return null; workOn.unview(s, q); const V = s.wt.wkv; if (V) V.m.delete(q.v); return openWork(s, q, { a: q.a, hurt: 1, ...(q.sc ? { sc: q.sc } : {}), ...(q.z ? { z: q.z } : {}) }); // une maison usée qu'on entame : on la retient désormais
}
workOn.view = (s, plan, key, a) => { const q = { i: -1 - tr(s).seen++, v: key, ...plan, a, u: s.day, m: [0, 0, 0, 0] }; index(s, q); tr(s).rev++; return q; };
workOn.unview = (s, q) => { index(s, q, false); tr(s).live.delete(q.i); tr(s).rev++; };
const forget = (s, q) => { const S = store(s), k = S.l.indexOf(q); if (k >= 0) S.l.splice(k, 1); index(s, q, false); tr(s).live.delete(q.i); tr(s).rev++; };
// Un chantier abandonné avant la première pièce, ou un bâtiment ancien redevenu entier : plus rien à retenir.
export function dropWork(s, q) { if (q.b && q.d !== undefined) return false; ground(s, q, 0); forget(s, q); return true; }

// Une maison neuve achevée entre dans le monde comme les autres : une pièce où l'on entre, un lot de son bourg que l'on habite, que l'on achète, qui s'use.
function settleIn(s, q) {
  const d = DIR4[q.r], rot = Math.atan2(d[0], d[1]), T = SETTLEMENTS[q.t], r = roomAt.grow({ x: q.x, y: q.y, rot, type: q.ty, town: q.t, tier: 0 }, { d, w: q.w, dp: q.p, col: q.c }); if (!r) return null;
  if (T && T.lots) { const l = { x: q.x, y: q.y, rot, door: [r.out[0], r.out[1]], kind: 'house', loc: null, tier: 0, neo: q.i }; T.lots.push(l); lotNear.add(T, l); }
  ground(s, q, 2); const L = liveOf(s, q); L.room = r.id; L.rev++; return r;
}
export function finishWork(s, q) {
  const L = liveOf(s, q); if (nextPieces.done(L.F, L.a) < 1) return false;
  if (q.b && q.d === undefined) { q.d = s.day; delete q.g; q.m = [0, 0, 0, 0]; const S = store(s).l; S.push(S.splice(S.indexOf(q), 1)[0]); settleIn(s, q); s.events.push({ t: 'work_done', id: q.i, x: q.x, y: q.y, town: q.t, fresh: true, tick: s.tick }); tr(s).rev++; return true; }
  if (q.hurt) { delete q.hurt; s.events.push({ t: 'work_done', id: q.i, x: q.x, y: q.y, town: q.t, fresh: false, tick: s.tick }); tr(s).rev++; return true; } // réparé : les pièces neuves se voient encore un temps
  return false;
}

// Verdict d'un pas (x0, y0) -> (x, y) contre les murs d'un ouvrage, avant les règles des pièces (doors.roomBlock.works) : 0 rien à dire, 1 un mur, 2 on passe.
// Les passants contournent un chantier ; qui s'y trouvait quand on a tendu le cordeau en sort où il veut.
export function wallStep(s, x0, y0, x, y, self = -1) {
  const T = s.wt && s.wt.wk; if (!T || !T.cell.size) return 0;
  const a = T.cell.get(K(x0, y0)), b = T.cell.get(K(x, y)); if (a === b) return wallStep.open(s, a) ? 2 : 0; // à ciel ouvert : plus de meubles, on marche dans les gravats
  const q = b || a, L = liveOf(s, q), F = L.F, rm = L.room && roomById(L.room); if (rm && rm.lv) return 1; // à l'étage ou à la cave, la brèche du rez-de-chaussée n'est pas là
  const own = q.b && q.d === undefined; if (own && self >= 0 && self !== s.playerIdx) return b ? 1 : getCell(s.grid, x, y) & OCC ? 1 : 2; if (x0 !== x && y0 !== y) return own ? (nextPieces.phase(F, L.a) === 'base' ? 0 : 1) : 0; // en biais : un angle de mur
  const [px, pz] = frameOf.local(F, L.at, (x0 + x) / 2, (y0 + y) / 2), s0 = frameOf.slot(F, px, pz), up = L.a[F.off.wall + s0] > 0 || (F.stone && L.a[F.off.post + s0] > 0);
  if (up) return own && s0 !== F.door ? 1 : 0; // debout : maison close, la porte et les murs ordinaires (interiors.js) ; chantier : on n'entre que par la baie
  return b ? (furnAt.solid(x, y) && !wallStep.open(s, b) ? 1 : 2) : getCell(s.grid, x, y) & OCC ? 1 : 2; // une brèche : on passe si rien ne barre derrière
}

wallStep.open = (s, q) => { if (!q || (q.b && q.d === undefined)) return false; const L = liveOf(s, q); if (L.or !== L.rev) { L.or = L.rev; let k = 0; const { F, a } = L; for (let i = 0; i < F.len.roof; i++) if (a[F.off.roof + i]) k++; L.open = k <= F.len.roof * 0.35; } return L.open; }; // le toit est tombé
wallStep.gut = (s, x, y) => wallStep.open(s, workAt(s, x, y)); thingAt.apart.gut = wallStep.gut;

// Monde neuf ou rechargé (sim_core.installSim) : les maisons neuves reviennent dans l'ordre où elles furent finies (finishWork les range en fin de liste), donc avec les mêmes numéros de pièce.
export function installWorks(s) {
  installWorks.clear();
  const w = transientOf(s); w.wk = null; w.wkv = null; w.fall = null; if (s.grid) s.grid.built = null; roomBlock.works = wallStep;
  for (const q of worksOf(s)) { index(s, q); if (!q.b) continue; ground(s, q, 1); if (q.d !== undefined) settleIn(s, q); }
  return worksOf(s).length;
}
// L'île d'un ami (online_mirror.js) : un ouvrage tel que l'hôte le dit ; ids : ceux qui restent.
installWorks.put = (s, o) => {
  if (!o || !(o.i > 0) || !DIR4[o.r] || !frameOf(o.k, o.w, o.p, o.c)) return; let q = worksOf(s).find((w) => w.i === o.i); const old = q && q.d;
  if (!q) { q = o; store(s).l.push(q); index(s, q); ground(s, q, 1); } else { for (const k in q) if (!(k in o)) delete q[k]; Object.assign(q, o); const L = tr(s).live.get(q.i); if (L) { L.a = unpackState(q.a, L.F.N); L.rev++; } }
  tr(s).rev++; if (q.b && q.d !== undefined && old === undefined) settleIn(s, q);
};
installWorks.only = (s, ids) => { const l = worksOf(s); for (let k = l.length - 1; k >= 0; k--) if (!ids.includes(l[k].i)) { index(s, l[k], false); tr(s).live.delete(l[k].i); l.splice(k, 1); tr(s).rev++; } };
installWorks.clear = () => { roomAt.prune(); lotNear.prune(); for (const T of SETTLEMENTS) if (T.lots) for (let i = T.lots.length - 1; i >= 0 && T.lots[i].neo; i--) T.lots.pop(); }; // les maisons bâties d'une autre partie s'en vont (monde neuf, chargement)
workById.room = (q) => { const r = roomAt(q.x, q.y); return r ? roomById(r.id) : null; };
