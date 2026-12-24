// www/src/settle_halls.js — Les grandes salles du tracé (pur) : taverne, temple, chapelle, donjon et auberge-relais prennent la place
// qu'une vraie salle demande (7x5, nef de 5x6…), sans qu'aucune maison ni aucune porte ne bouge. Le bâtiment garde sa porte et sa
// façade ; il s'étend derrière lui, et de côté sur la ruelle et la remise voisine : ce bâtiment d'appoint (remise, entrepôt, grange,
// écurie : personne n'y vit ni n'y travaille) devient une aile de la salle (l.part). Un objet de cour pris dessous est rangé contre un
// mur voisin, à son rang et avec son modèle. Appelé après town_use (on sait quel bâtiment est un appoint) et avant les jardins et les
// clôtures, qui s'arrangent autour (settlement.js).
// Sortie : l.hall (parcelle), w.hall (bâtiment de travail) = { x, y, d, w, dp, col } en cases : centre des trois premières rangées,
// quart de tour vers la porte, largeur, profondeur, colonne de la porte ; l.part = rang de la parcelle qui l'a pris (0 : ce rang + 1).
import { TC, cellAt, plant, planted, put } from './settle_grid.js';
import { footOf } from './foot.js';

const K = (x, y) => (x + 4096) * 8192 + (y + 4096), R = Math.round;
export const HALL = Object.freeze({ // tailles voulues, de la plus belle à la plus modeste (la dernière vaut mieux que la pièce ordinaire de room_fit.js)
  tavern: [[7, 5], [7, 4], [5, 5], [7, 3], [5, 4], [3, 6], [3, 5]], temple: [[5, 6], [5, 5], [3, 6], [5, 4], [3, 5]], inn: [[7, 5], [7, 4], [5, 5], [7, 3], [5, 4], [5, 3], [3, 4]],
  chapel: [[5, 5], [3, 5], [5, 4], [3, 4]], keep: [[7, 5], [5, 5], [5, 4], [3, 4], [5, 3]],
  annex: /^(shed|store|barn|stable|workshop)$/, props: 6, far: 7 // bâtiments d'appoint qu'une salle peut prendre ; objets rangés au plus ; jusqu'où (cases)
});
const KIND = { tavern: 'tavern', tavern_port: 'tavern', temple: 'temple', bldg_chapel: 'chapel', bldg_castle: 'keep' };
export const quarter = (rot) => { const x = Math.sin(rot), y = Math.cos(rot); return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y) || 1]; }; // façade au quart de tour (room_fit.facadeOf)
// Cases d'une salle { x, y, d, w, dp } : même repère que room_fit.cellsOf (lz = 1 : rangée de la porte).
export function hallCells(h) {
  const out = [], hw = (h.w - 1) >> 1, [dx, dy] = h.d;
  for (let lz = 2 - h.dp; lz <= 1; lz++) for (let lx = -hw; lx <= hw; lx++) out.push([h.x + lx * dy + lz * dx, h.y - lx * dx + lz * dy]);
  return out;
}
const shift = (x, y, d, o, w, dp) => ({ x: x + o * d[1], y: y - o * d[0], d, w, dp, col: 0 - o }); // salle décalée de o cases le long de la façade, sa porte restée devant (x, y)
export const heart = (l) => (l.hall ? [l.hall.x, l.hall.y] : [Math.round(l.x), Math.round(l.y)]); // case du bâtiment qui désigne sa pièce (roomAt), la salle prise à côté comprise
export const outOf = (h) => [h.x + h.col * h.d[1] + 2 * h.d[0], h.y - h.col * h.d[0] + 2 * h.d[1]]; // le seuil, devant la porte

// Ce qui occupe le sol autour des bâtiments d'un lieu : cases des autres parcelles, seuils et postes, objets.
function survey(t) {
  const M = { lots: new Map(), keep: new Set(), post: new Set() }; // keep : seuils (rien contre eux) ; post : cases où quelqu'un se tient
  const block = (x, y, v) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) M.lots.set(K(R(x) + i, R(y) + j), v); };
  t.lots.forEach((l, i) => { block(l.x, l.y, i); if (l.door) M.keep.add(K(l.door[0], l.door[1])); const d = quarter(l.rot); if (!l.part) M.keep.add(K(R(l.x) + 2 * d[0], R(l.y) + 2 * d[1])); });
  for (const w of t.works || []) block(w.x, w.y, -2);
  for (const f of t.farms || []) { if (f.house) block(f.house.x, f.house.y, -2); M.post.add(K(R(f.hay[0]), R(f.hay[1]))); }
  for (const a of t.anchors || []) M.post.add(K(a.x, a.y));
  if (t.camp) M.post.add(K(R(t.camp[0]), R(t.camp[1])));
  t.lots.forEach((l) => { if (l.hall) for (const c of hallCells(l.hall)) M.lots.set(K(c[0], c[1]), -2); });
  return M;
}
const reach = (p) => { const f = footOf(p.k); return f ? Math.min(1.6, Math.max(f.x1, -f.x0, f.z1, -f.z0) * Math.max(1, p.sx || 1) / 2) : 0.4; }; // rayon d'un objet (cases)

// La salle h tient-elle, pour la parcelle i de t ? own : cases déjà à elle. Rend { cost, parts, move } ou null.
function tries(t, h, i, own, M, wet) {
  const parts = new Set(), C = hallCells(h), IN = new Set(C.map((c) => K(c[0], c[1]))), [ox, oy] = outOf(h), oc = cellAt(ox, oy); let cost = 0, corn = 0;
  if (IN.has(K(ox, oy)) || oc === TC.LOT || oc === TC.WALL || wet(ox, oy) || planted(ox, oy)) return null;
  for (const [x, y] of C) {
    const k = K(x, y); if (own.has(k)) continue;
    const j = M.lots.get(k);
    if (j !== undefined) { const l = t.lots[j]; if (!(j >= 0) || !l.use || !HALL.annex.test(l.use) || l.hall || l.part || l.loc || l.shop) return null; parts.add(j); continue; }
    if ((cellAt(x, y) > TC.YARD && !planted(x, y)) || wet(x, y) || M.keep.has(k) || M.post.has(k) || (cellAt(x, y) === TC.FARM && ++corn > 7)) return null; // elle mord sur le coin d'un champ, elle ne le remplace pas
    if (planted(x, y)) cost += 0.5; // l'arbre de la cour est abattu
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (M.keep.has(K(x + a, y + b)) && (x + a !== ox || y + b !== oy)) return null; // jamais contre un seuil
  }
  for (const j of parts) { const l = t.lots[j]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!IN.has(K(R(l.x) + a, R(l.y) + b))) return null; cost += { shed: 0.2, store: 0.6, barn: 0.8, stable: 1, workshop: 2 }[l.use]; } // un appoint se prend entier
  const move = [];
  for (let n = 0; n < t.props.length; n++) {
    const p = t.props[n]; if (Math.abs(p.x - h.x) > 9 || Math.abs(p.y - h.y) > 9) continue;
    const r = Math.min(0.75, reach(p)); let hit = false;
    for (const [x, y] of C) if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < 0.5 + r * 0.6 && !own.has(K(x, y))) { hit = true; break; }
    if (!hit) continue;
    if ((p.sx || 1) >= 2 || reach(p) > 1.5) return null; // un grand décor ne se range pas
    move.push(n); cost += 0.35;
  }
  return move.length > HALL.props ? null : { h, parts, move, cost, IN };
}

// Range l'objet p hors de la salle : la case libre la plus proche, contre un mur si possible, jamais devant une porte ni sur un passage.
function stow(t, p, IN, M, wet) {
  let best = null, bs = 1e9; const X = R(p.x), Y = R(p.y);
  for (let y = Y - HALL.far; y <= Y + HALL.far; y++) for (let x = X - HALL.far; x <= X + HALL.far; x++) {
    const k = K(x, y), c = cellAt(x, y); if (IN.has(k) || M.lots.has(k) || M.keep.has(k) || M.post.has(k) || c > TC.YARD || c === TC.NONE || planted(x, y) || wet(x, y)) continue;
    let wall = 0, bad = false;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = K(x + a, y + b); if (M.keep.has(q)) bad = true; if (IN.has(q) || M.lots.has(q)) wall++; }
    if (bad || t.props.some((q) => q !== p && (q.x - x) ** 2 + (q.y - y) ** 2 < Math.max(1, reach(q) + reach(p)) ** 2)) continue;
    const s = Math.hypot(x - p.x, y - p.y) + (wall === 1 ? 0 : wall ? 1.5 : 2.5); if (s < bs) { bs = s; best = [x, y]; }
  }
  if (!best) return false; p.x = best[0]; p.y = best[1]; return true;
}

function walled(x, y, IN, M) { if (IN.has(K(x, y))) return true; const L = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => K(x + a, y + b)); return L.some((k) => IN.has(k)) && L.filter((k) => IN.has(k) || M.lots.has(k)).length > 1; }
function build(t, l, i, sizes, dirs, spots, M, wet, own) { // la plus belle salle qui tient ; own : cases de la parcelle d'origine
  for (const [w, dp] of sizes) {
    let best = null;
    for (const d of dirs) for (const [x, y, o, pen] of spots(w, dp, d)) { const q = tries(t, shift(x, y, d, o, w, dp), i, own, M, wet); if (q && (!best || q.cost + pen < best.cost + best.pen)) { best = q; best.pen = pen; } }
    if (!best) continue;
    const was = best.move.map((n) => [n, t.props[n].x, t.props[n].y]);
    if (!best.move.every((n) => stow(t, t.props[n], best.IN, M, wet))) { for (const [n, x, y] of was) { t.props[n].x = x; t.props[n].y = y; } continue; }
    for (const [x, y] of hallCells(best.h)) { if (planted(x, y)) plant.cut(x, y); put(x, y, TC.LOT); M.lots.set(K(x, y), -2); }
    for (const q of t.lots) if (q.yard && walled(R(q.yard.x), R(q.yard.y), best.IN, M)) delete q.yard; // la cour de derrière est bâtie, ou prise entre deux murs : plus de potager à clore (settle_garden.js)
    for (const j of best.parts) { t.lots[j].part = i + 1; const d = quarter(t.lots[j].rot); M.keep.delete(K(R(t.lots[j].x) + 2 * d[0], R(t.lots[j].y) + 2 * d[1])); }
    return best.h;
  }
  return null;
}
const block3 = (x, y) => { const S = new Set(); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) S.add(K(x + i, y + j)); return S; };
const along = (x, y) => (w) => { const m = (w - 3) >> 1, out = [[x, y, 0, 0]]; for (let o = 1; o <= m; o++) if (w > 5 ? o === 2 : 0) out.push([x, y, o, 0.1], [x, y, -o, 0.1]); return out; }; // porte au milieu, ou à deux cases du milieu d'une façade de sept (modèles : scripts/decor/halls.mjs)

export function layHalls(towns, sites, wet) {
  for (const t of towns) {
    if (layHalls.castle) layHalls.castle(t, wet); // le château de la cité (settle_castle.js, posé par settlement.js)
    if (!t.lots.length) continue; const M = survey(t);
    t.lots.forEach((l, i) => { // les salles d'un bourg : la porte ne bouge pas
      const kind = KIND[l.loc || l.shop]; if (!kind) return;
      const x = R(l.x), y = R(l.y), h = build(t, l, i, HALL[kind], [quarter(l.rot)], along(x, y), M, wet, block3(x, y)); if (h) l.hall = h;
    });
    for (const w of t.works || []) { // chapelle du cimetière, donjon d'un fort ; le château de la cité : settle_castle.js
      const kind = KIND[w.k]; if (!kind || (t.spots.castle && t.spots.castle.R && w.kit === 'castle')) continue;
      const x = R(w.x), y = R(w.y), h = build(t, w, -2, HALL[kind], [quarter(w.rot)], along(x, y), M, wet, block3(x, y)); w.hall = h || shift(x, y, quarter(w.rot), 0, 3, 3);
    }
  }
  for (const t of sites) if (t.kind === 'inn' && t.camp) t.lots.forEach((l, i) => { // l'auberge-relais : la route passe sur son carré ; la salle se bâtit à côté, sur la cour du feu
    const M = survey(t), x = R(l.x), y = R(l.y), d0 = quarter(l.rot), own = new Set([...block3(x, y)].filter((k) => cellAt(((k / 8192) | 0) - 4096, (k % 8192) - 4096) === TC.LOT));
    for (const k of block3(x, y)) if (!own.has(k)) M.lots.delete(k);
    const spots = (w, dp, d) => { const out = []; for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) for (const o of w === 7 ? [0, 2, -2] : [0]) { const ox = x + a + 2 * d[0], oy = y + b + 2 * d[1], g = Math.hypot(ox - t.camp[0], oy - t.camp[1]); if (g < 8) out.push([x + a, y + b, o, g * 0.3 + Math.hypot(a, b) * 0.12 + 0.6 - 0.6 * (d[0] * d0[0] + d[1] * d0[1])]); } return out; };
    const h = build(t, l, i, HALL.inn, [d0, [d0[1], -d0[0]], [-d0[1], d0[0]], [-d0[0], -d0[1]]], spots, M, wet, own); if (!h) return;
    h.late = own.size < 9; l.hall = h; for (const c of hallCells(h)) t.wide = Math.max(t.wide || t.r, Math.ceil(Math.hypot(c[0] - t.x, c[1] - t.y) + 1)); // le replat et la clairière du lieu vont jusqu'à elle (relief.js, biome.js)
    const IN = new Set(hallCells(h).map((c) => K(c[0], c[1])));
    for (const k of own) if (!IN.has(k)) put.clear(((k / 8192) | 0) - 4096, (k % 8192) - 4096, TC.TOWN); // le coin d'ancien carré qu'elle ne couvre pas redevient de la cour
  });
}
