// www/src/movables.js — Plus rien n'est décor (pur, headless, 0 aléa). Chaque objet posé dans un bourg ou un lieu-dit (caisse, tonneau,
// étal, banc, charrette à bras, lanterne, brasero, enclume, barque…) et chaque meuble bâti (coffre, table, lit…) a une place, un poids
// (heft.js) et peut en bouger : on le pousse en marchant dessus (bumpPush), on le tire en le tenant (grab + dragAfterStep), un habitant
// le remet à sa place (haul.js). Ce qui est maçonné, planté, scellé ou en tas ne bouge pas (heft.objInfo().fixed) et reste hors catalogue.
// Catalogue = les props de settlement.js et settle_sites.js + l'accessoire de façade des échoppes : identifiant stable lieu * 1024 + rang.
// État sauvegardé : s.w.mv = [[id, x, y, jour, drapeaux, code]] pour les seuls objets hors de leur place (drapeaux : 1 déplacé par le héros ou
// les siens, 2 gardé là par son maître, 4 vu, 8 porté à bras par r[6] : tote.js). La grille suit : chez lui, il fermait les cases que son
// modèle couvre (town_solid.walk, foot.js) : elles se rouvrent quand tous ceux qui les fermaient sont partis ; ailleurs, il ne ferme sa
// case que s'il n'y laisse plus où tenir debout ou barre un bord (une lanterne déplacée ne barre rien).
import { getNpc } from './state.js';
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { townSolid } from './town_solid.js';
import { getCell, setCell } from './grid.js';
import { worldOf, transientOf } from './climate.js';
import { roomAt } from './interiors.js';
import { occupantAt } from './collide.js'; import { canYield, sideStep, makeWay } from './crowd.js';
import { cartAt } from './caravan.js';
import { objInfo, invKg, gripOf, effort, strain } from './heft.js';
import { slopeAt } from './relief.js';
import { WILD, wildAt, wildById, wildLeft } from './wild_mv.js';
import { footOf, footDiscs, cellShut } from './foot.js';

const N = {}, OCC = 1 << 20, INT = 1 << 21, COV = 3 << 10, SIDX = 0xff000000, PLACES = [...SETTLEMENTS, ...SITES];
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const ACC = { tavern: 'prop_barrel', smithy: 'forge_anvil', prison: 'prop_barricade', mill: 'prop_cart', black_market: 'prop_crate_02' }; // town_solid / gfx_town
export const MOVE = Object.freeze({ leash: 24, cap: 48, say: 8, HERO: 1, KEPT: 2, SEEN: 4, HELD: 8, GONE: 16, FELL: 32 }); // laisse : cases au-delà du rayon du lieu ; objets hors place au plus ; pas avant de dire que ça ne vient pas ; HELD : porté à bras (tote.js) ; GONE : dans un sac (obj_use.js)
const BY = new Map(), HOME = new Map(), CELLS = new Map(), PLACE = new Map(PLACES.map((t) => [t.id, t]));
const sd = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, look = (s, id) => (id >= WILD.base ? wildById(sd(s), id) : BY.get(id)); // objets du dehors : wild_mv.js
// Cases qu'il ferme chez lui (dehors : wild_solid.js) ; stays : la case reste-t-elle fermée sans ceux que gone(id) désigne ?
function cellsOf(s, o) {
  const c = look(s, o.id); if (!c) return [];
  if (c.cells) return c.cells;
  if (c.fx === undefined) return [];
  let L = CELLS.get(o.id); if (L) return L; L = [];
  const f = footOf(c.k), r = f ? Math.ceil((Math.hypot(Math.max(-f.x0, f.x1), Math.max(-f.z0, f.z1)) * Math.max(1, c.sx) + 1.5) / 2) : 0;
  for (let y = c.hy - r; y <= c.hy + r; y++) for (let x = c.hx - r; x <= c.hx + r; x++) {
    const w = townSolid.who(x, y); if (w && w.includes(o.id) && !w.includes(-1) && townCell(x, y) !== TC.WALL) L.push(K(x, y));
  }
  CELLS.set(o.id, L); return L;
}
// Posé hors de chez lui en (x, y) : ferme-t-il la case ? Gardant son décalage et son cap d'origine (gfx_heft.spot), oui s'il n'y laisse
// plus où tenir debout ou s'il en barre un bord (foot.cellShut.close) ; un objet sans emprise mesurée (dehors, meuble bâti) la ferme toujours.
function blk(s, o, x, y) {
  const c = look(s, o.id); if (!c || c.fx === undefined || !footOf(c.k)) return true;
  return cellShut.close(footDiscs(c.k, x + c.fx - c.hx, y + c.fy - c.hy, c.rot, c.sx, c.sz), x, y);
}
const kx = (k) => (k >>> 16) << 16 >> 16, ky = (k) => (k & 0xffff) << 16 >> 16;
const stays = (s, o, c, gone) => (look(s, o.id).cells ? wildLeft(sd(s), kx(c), ky(c), gone) : townSolid.left(kx(c), ky(c), gone));
const code = (k) => { let h = 7; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) & 0xfff; return h; };
let built = false;
function cat() { // catalogue fait au premier usage (pas à l'import : heft.js peut ne pas être prêt dans un cycle d'imports)
  if (built) return; built = true;
  for (const t of PLACES) {
    const add = (k, x, y, pi, rot = 0, sx = 1) => { // fx, fy, rot, sx : sa vraie place et son cap (gfx_town), pour son emprise (foot.js)
      if (objInfo(k).fixed) return;
      const o = Object.freeze({ id: t.id * 1024 + pi, k, hx: Math.round(x), hy: Math.round(y), t: t.id, pi, kc: code(k), fx: x, fy: y, rot, sx }), key = K(o.hx, o.hy);
      BY.set(o.id, o); if (HOME.has(key)) HOME.get(key).push(o); else HOME.set(key, [o]);
    };
    if (t.kind !== 'mark') t.props.forEach((p, i) => add(p.k, p.x, p.y, i, p.rot || 0, p.sx || 1)); // points remarquables (settle_marks.js) : pièces géantes, rien ne s'y déplace
    (t.lots || []).forEach((l, i) => { const a = ACC[l.loc || l.shop] || l.acc, fx = Math.sin(l.rot), fy = Math.cos(l.rot); if (a) add(a, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9, t.props.length + i, l.rot + 0.4); });
  }
}

function index(s) { // index transitoire des objets hors place, refait après un chargement ; une fiche qui ne colle plus au monde est oubliée
  cat(); const W = worldOf(s), T = transientOf(s), L = W.mv || (W.mv = []);
  if (T.mv && T.mv.src === L) return T.mv;
  const I = T.mv = { src: L, at: new Map(), by: new Map(), bump: { id: null, tk: 0, t0: 0, k: 0 }, grab: null };
  for (let k = L.length - 1; k >= 0; k--) {
    const r = L[k], o = look(s, r[0]);
    if (!o || o.kc !== r[5]) { L.splice(k, 1); free(s, r[1], r[2]); continue; }
    I.by.set(o.id, r); if (r[4] & MOVE.GONE) { r.pv = -1; continue; } I.at.set(K(r[1], r[2]), r); // dans un sac : nulle part au sol
    if (!(r[4] & MOVE.HELD) && !blk(s, o, r[1], r[2])) r.pv = -1; // sa case n'a pas été fermée : rien à rouvrir quand il repartira
  }
  return I;
}
function free(s, x, y, pv = 0) { if (pv === -1) return; const g = s.grid, v = getCell(g, x, y); setCell(g, x, y, ((v & ~(OCC | COV)) | (pv & COV)) >>> 0); setCell.tidy(g, x, y); } // pv -1 : case jamais fermée
function fill(s, x, y) { const g = s.grid, v = getCell(g, x, y); setCell(g, x, y, (v | OCC | COV) >>> 0); setCell.tidy(g, x, y); return v; }
const view = (o, r) => ({ id: o.id, k: o.k, x: r ? r[1] : o.hx, y: r ? r[2] : o.hy, hx: o.hx, hy: o.hy, t: o.t, pi: o.pi, away: !!r, rec: r, st: null, cat: o });
const sview = (st, sidx) => ({ id: -sidx, k: st.kind, x: st.x, y: st.y, hx: st.x, hy: st.y, t: -1, pi: -1, away: false, rec: null, st });

// L'objet déplaçable de la case (x, y), ou null : un objet hors place d'abord, sinon celui dont c'est la place, sinon un meuble bâti.
export function objAt(s, x, y) {
  const I = index(s), k = K(x, y), r = I.at.get(k); if (r) return view(BY.get(r[0]), r);
  const l = HOME.get(k); if (l) for (const o of l) if (!I.by.has(o.id)) return view(o, null);
  if (s.grid) for (const o of wildAt(sd(s), x, y)) if (!I.by.has(o.id)) return view(o, null); // tronc, barque, pierre levée du dehors
  const v = s.grid ? getCell(s.grid, x, y) : 0, sidx = getCell.sidx(v), st = sidx && (v >> 20) & 3 && s.structures ? s.structures[sidx - 1] : null;
  return st && !st.broken && !st.taken && st.x === x && st.y === y && !objInfo(st.kind).fixed ? sview(st, sidx) : null;
}
export function objById(s, id) { cat(); if (id < 0) { const st = s.structures[-id - 1]; return st ? sview(st, -id) : null; } const o = look(s, id); return o ? view(o, index(s).by.get(id) || null) : null; }
// Fiches des objets hors de leur place (les tableaux sauvegardés eux-mêmes : haul.js y pose ses drapeaux).
export const displaced = (s) => index(s).src;
export const objCount = () => { cat(); return BY.size; };
// Ce que pèse l'objet, contenu compris (un coffre plein pèse son or).
export const kgOf = (s, o) => objInfo(o.k).kg + (o.st && o.st.inv ? invKg(o.st.inv) : 0);

// Peut-il reposer en (x, y) ? '' si oui, sinon pourquoi : blocked (décor, eau, meuble), being (quelqu'un), room, gate, leash (trop loin de son lieu).
export function canRest(s, o, x, y, skip) {
  cat();
  const b = occupantAt(s, x, y); if (b >= 0 && !(skip && skip.includes(b))) return 'being';
  const I = index(s), a = I.at.get(K(x, y));
  if (!o.st && x === o.hx && y === o.hy && !a) return ''; // sa place l'attend toujours
  if (a && a[0] !== o.id) return 'blocked'; // un autre objet déplacé y est déjà (même s'il ne ferme pas la case)
  const v = getCell(s.grid, x, y);
  if (v & (OCC | INT) || ((v & 15) === 4 && !/^boat/.test(o.k)) || cartAt(s, x, y) || ((HOME.has(K(x, y)) || wildAt(sd(s), x, y).length) && objAt(s, x, y))) return 'blocked';
  if (roomAt(x, y)) return 'room';
  if (townCell(x, y) === TC.GATE) return 'gate';
  const t = PLACE.get(o.t); if (t && Math.hypot(x - t.x, y - t.y) > (t.r || 6) + MOVE.leash) return 'leash';
  return '';
}

// Déplace l'objet o en (x, y) sans rien juger (les règles sont à l'appelant). Événement obj_move { id, k, x, y, fx, fy, by, home, far }.
export function shift(s, o, x, y, by = -1, far = 0) {
  const I = index(s), g = s.grid, fx = o.x, fy = o.y; let home = false;
  if (o.st) {
    const v0 = getCell(g, fx, fy), bits = v0 & (OCC | INT | COV | SIDX);
    setCell(g, fx, fy, (v0 & ~(OCC | INT | COV | SIDX)) >>> 0); setCell.tidy(g, fx, fy);
    setCell(g, x, y, ((getCell(g, x, y) & ~(COV | SIDX)) | bits) >>> 0); o.st.x = x; o.st.y = y;
  } else {
    let r = I.by.get(o.id);
    if (r) { I.at.delete(K(fx, fy)); free(s, fx, fy, r.pv); }
    else { const gone = (i) => i === o.id || I.by.has(i); for (const c of cellsOf(s, o)) if (!stays(s, o, c, gone)) free(s, kx(c), ky(c)); } // il quitte sa place : ce que ses voisins restés ne ferment plus se rouvre
    home = x === o.hx && y === o.hy;
    if (home) {
      if (r) { I.by.delete(o.id); I.src.splice(I.src.indexOf(r), 1); }
      { const gone = (i) => I.by.has(i); for (const c of cellsOf(s, o)) if (stays(s, o, c, gone)) fill(s, kx(c), ky(c)); }
    } else {
      if (r) { r[1] = x; r[2] = y; r[4] &= ~MOVE.FELL; } else { r = [o.id, x, y, s.day, 0, look(s, o.id).kc]; I.src.push(r); I.by.set(o.id, r); }
      r.pv = blk(s, o, x, y) ? fill(s, x, y) : -1; r.tk = s.tick; I.at.set(K(x, y), r);
    }
    o.rec = home ? null : r; o.away = !home;
  }
  o.x = x; o.y = y;
  s.events.push({ t: 'obj_move', id: o.id, k: o.k, x, y, fx, fy, by, home, far, tick: s.tick });
  return o;
}

// Ceux qui poussent avec idx : lui d'abord, puis les siens (recrues, bêtes apprivoisées) éveillés au contact de lui ou de l'objet.
export function crew(s, idx, o) {
  const out = [idx]; if (idx !== s.playerIdx) return out;
  const p = getNpc(s, idx, N), px = p.gridX, py = p.gridY;
  for (let j = 0; j < s.npcCount; j++) {
    const e = s.ext[j]; if (j === idx || !e || !(e.follow || e.tamed)) continue;
    const n = getNpc(s, j, N); if ((n.bitFlags & 0x5) !== 1 || n.bitFlags & 16) continue; // vivant, ni mort ni endormi
    const d = Math.min(Math.max(Math.abs(n.gridX - px), Math.abs(n.gridY - py)), Math.max(Math.abs(n.gridX - o.x), Math.abs(n.gridY - o.y)));
    if (d <= 1) out.push(j);
  }
  const x = crew.extra ? crew.extra(s, idx, o) : null; if (x != null && !out.includes(x)) out.push(x); // l'habitant qui demandait de l'aide (haul.js)
  const y = crew.aid ? crew.aid(s, idx, o) : null; if (y != null && !out.includes(y)) out.push(y); // celui à qui le héros en a demandé (bar_hero.js)
  return out;
}

// who (un être ou une équipe) peut-il pousser o d'une case vers (dx, dy) ? { ok, why ('' | heavy | blocked | being | room | gate | leash),
// need, have, ratio, ticks, short, kg, x, y, o }. Ne déplace rien.
export function tryPush(s, who, o, dx, dy) {
  const list = typeof who === 'number' ? [who] : who, x = o.x + dx, y = o.y + dy, g = s.grid, f = objInfo(o.k), kg = kgOf(s, o);
  const v1 = getCell(g, x, y), r = effort(s, list, kg, (v1 & 15) === 4 && /^boat/.test(o.k) ? 0.08 : gripOf(getCell(g, o.x, o.y), v1, f.roll, slopeAt.rise(g, o.x, o.y, x, y))); // une barque à flot ne pèse rien ; la pente vraie du terrain (relief.js) : pousser en côte coûte, en descente ça aide
  Object.assign(r, { why: '', kg, x, y, o });
  if (dx && dy && s.blocked && (s.blocked(o.x + dx, o.y) || s.blocked(o.x, o.y + dy))) r.why = 'blocked'; // pas d'angle coupé
  else r.why = canRest(s, o, x, y, list) || (r.ok ? '' : 'heavy');
  r.ok = !r.why;
  return r;
}
// Pousse pour de bon : l'objet avance d'une case, chacun y laisse de la fatigue et y gagne de la force (heft.strain).
export function pushObj(s, who, o, dx, dy) {
  const list = typeof who === 'number' ? [who] : who; let r = tryPush(s, list, o, dx, dy);
  if (r.why === 'being') { const b = occupantAt(s, r.x, r.y, list[0]); if (canYield(s, b, list[0], true) && sideStep(s, b, list[0])) r = tryPush(s, list, o, dx, dy); } // « Attention ! » : qui se tient derrière la caisse s'écarte (crowd.js)
  if (!r.ok) return r;
  shift(s, o, r.x, r.y, list[0]); for (const i of list) strain(s, i, r.ratio);
  return r;
}

// Le héros bute sur un objet en marchant vers (dx, dy) : il s'arc-boute, et l'objet cède après r.ticks pas de simulation (0,4 s une
// caisse, 1,4 s à la limite de ses forces). Appelé par input_move tant qu'il pousse contre l'obstacle. Retourne null (rien à pousser) ou
// le bilan de tryPush + st : 'strain' (il force, k = avancement 0..1), 'moved', ou la raison du refus. Événement obj_stuck si ça ne vient
// pas. L'effort en cours se lit dans s.wt.mv.bump { id, dx, dy, t0, tk, k } (gfx_heft : le héros penché, l'objet qui tremble).
export function bumpPush(s, idx, dx, dy) {
  const p = getNpc(s, idx, N), I = index(s), B = I.bump, solid = (x, y) => !!(s.blocked && s.blocked(x, y));
  let ax = dx, ay = dy, o = solid(p.gridX + dx, p.gridY + dy) ? objAt(s, p.gridX + dx, p.gridY + dy) : null;
  if (!o && dx && dy) { ay = 0; o = solid(p.gridX + dx, p.gridY) ? objAt(s, p.gridX + dx, p.gridY) : null; if (!o) { ax = 0; ay = dy; o = solid(p.gridX, p.gridY + dy) ? objAt(s, p.gridX, p.gridY + dy) : null; } }
  if (!o) { B.id = null; return null; }
  if (B.id !== o.id || B.dx !== ax || B.dy !== ay || s.tick - B.tk > 6) { B.id = o.id; B.dx = ax; B.dy = ay; B.t0 = s.tick; }
  B.tk = s.tick; B.k = 0;
  const who = crew(s, idx, o), r = tryPush(s, who, o, ax, ay);
  if (!r.ok) {
    if (s.tick - B.t0 > MOVE.say && s.tick - (B.say | 0) > 40) { B.say = s.tick; s.events.push({ t: 'obj_stuck', id: o.id, k: o.k, idx, why: r.why, need: r.need, have: r.have, kg: r.kg, n: who.length, x: o.x, y: o.y, tick: s.tick }); }
    r.st = r.why; return r;
  }
  B.k = r.k = Math.min(1, (s.tick - B.t0) / r.ticks); r.st = 'strain';
  if (r.k < 1) return r;
  B.id = null; shift(s, o, r.x, r.y, idx); for (const i of who) strain(s, i, r.ratio);
  r.st = 'moved'; return r;
}

// Tenir un objet pour le tirer derrière soi (o = null : lâcher). L'objet tenu, ou null s'il a été lâché, éloigné ou détruit.
export function grab(s, idx, o) { index(s).grab = o ? { id: o.id, idx } : null; return !!o; }
export function grabbed(s, idx) {
  const I = index(s), G = I.grab; if (!G || G.idx !== idx) return null;
  const o = objById(s, G.id), p = getNpc(s, idx, N);
  if (!o || (o.st && (o.st.broken || o.st.taken)) || Math.max(Math.abs(o.x - p.gridX), Math.abs(o.y - p.gridY)) > 1) { I.grab = null; return null; }
  return o;
}
makeWay.tied = (s, i) => !!grabbed(s, i); // crowd.js ne connaît pas les objets
// Allure de celui qui tire : multiplicateur du temps par case (1 = rien en main ; 1,4 une caisse ; 2,5 à la limite de ses forces).
export function dragPace(s, idx) {
  const o = grabbed(s, idx); if (!o) return 1;
  const p = getNpc(s, idx, N), g = s.grid, px = p.gridX, py = p.gridY; // le sol et la pente entre l'objet et celui qui le tire : boue, labour, côte (lus avant crew, qui réutilise N)
  return 1.2 + 1.3 * Math.min(1, effort(s, crew(s, idx, o), kgOf(s, o), gripOf(getCell(g, o.x, o.y), getCell(g, px, py), objInfo(o.k).roll, slopeAt.rise(g, o.x, o.y, px, py))).ratio) ** 2;
}
// Le meneur vient de quitter (ox, oy) : l'objet qu'il tient prend la case laissée. Retourne le bilan (ok faux : l'objet lui a échappé).
export function dragAfterStep(s, idx, ox, oy) {
  const I = index(s), G = I.grab; if (!G || G.idx !== idx) return null;
  const o = objById(s, G.id); if (!o || Math.max(Math.abs(o.x - ox), Math.abs(o.y - oy)) > 1) { I.grab = null; return null; }
  if (o.x === ox && o.y === oy) return null;
  const r = pushObj(s, crew(s, idx, o), o, ox - o.x, oy - o.y);
  if (!r.ok) { I.grab = null; s.events.push({ t: 'obj_stuck', id: o.id, k: o.k, idx, why: r.why, need: r.need, have: r.have, kg: r.kg, slip: 1, x: o.x, y: o.y, tick: s.tick }); }
  return r;
}
// Porter à bras (tote.js) : l'index et la grille des objets, sans export de plus (tote.js garde les objets tenus hors de la grille).
shift.raw = Object.freeze({ index, free, key: K });
