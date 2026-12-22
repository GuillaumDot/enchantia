// www/src/room_fit.js — Chaque bâtiment visitable a la taille de sa pièce, et le modèle dessiné a la taille de la pièce (pur).
// Une maison n'est plus toujours 3x3 cases : une demeure fait 5x4, une taverne 5x4, un temple 3x4, une maison de bourg 3x4… si le
// terrain derrière et sur les côtés est libre (ni rue, ni parcelle, ni clôture, ni décor, ni eau, ni arbre, ni seuil). La façade reste
// celle de la rue : la pièce grandit vers l'arrière, et sur les deux côtés pour une largeur de 5. Le modèle du bâtiment est tourné face
// à la porte (quart de tour exact) et mis à l'échelle de la pièce (boîte de ses murs mesurée) : ce qu'on voit dehors est ce qu'on visite.
// La cabane sur pilotis (plancher à 1 m, 3 m de côté) ne peut pas représenter une pièce : elle devient une cabane de bois.
// LOTS : bâtiments visitables, dans l'ordre d'interiors.js ; shapeOf(i) : { d, w, dp } ; modelFor(r, style).
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { wetAt } from './settle_land.js';
import { planted } from './settle_grid.js';
import { fenceAt } from './fence_line.js';
import { hallCells } from './settle_halls.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
// Modèle par fonction : une forge ressemble à une forge, une prison à une prison. Tous sont bâtis au même gabarit par scripts/make_decor.mjs :
// murs de 5,76 x 5,76 m centrés (la parcelle de 3x3 cases moins la marge), porte de 1 m au milieu de la façade +Z.
const OWN = { castle: 'bldg_castle', keep: 'bldg_castle', townhall: 'bldg_townhall', chapel: 'bldg_chapel', forge: 'bldg_forge', tavern: 'tavern_z1', tavern_port: 'tavern_z1_02', inn: 'bldg_inn', smithy: 'bldg_smithy', temple: 'bldg_temple', barracks: 'bldg_barracks',
  bathhouse: 'bldg_baths', mill: 'bldg_mill', stable: 'bldg_stable', prison: 'bldg_prison', herbalist: 'bldg_herbalist', black_market: 'bldg_black_market', workshop: 'bldg_workshop', granary: 'bldg_granary', store: 'bldg_store', barn: 'bldg_barn', shed: 'bldg_shed',
  shack: 'bldg_shack', cottage: 'bldg_cottage', manor: 'bldg_manor', farm: 'bldg_farm', cabin: 'bldg_cabin' };
export const HOUSE_KEYS = Object.freeze(['house_z1_01', 'house_z1_02', 'house_z1_03']); // la maison de bourg : trois variantes, selon le pays
const WALLS = Object.freeze([-2.88, 2.88, -2.88, 2.88]); // [x0, x1, z0, z1] des murs (m, repère du modèle)
// Grandes salles : modèles bâtis à leur vraie taille (scripts/decor/halls.mjs), porte dans la colonne voulue. [largeur, profondeur, colonne].
export const GREAT = Object.freeze({ hall_tavern: [7, 4, 0], hall_tavern_l: [7, 4, -2], hall_tavern_r: [7, 4, 2], hall_tavern_sq: [5, 5, 0], hall_church: [5, 5, 0], hall_castle: [7, 7, 0] });
const GREAT_FOR = { tavern: /^hall_tavern/, tavern_port: /^hall_tavern/, inn: /^hall_tavern/, temple: /^hall_church/, chapel: /^hall_church/, castle: /^hall_castle/, keep: /^hall_castle/ };
export const BLDG = Object.freeze({ ...Object.fromEntries([...HOUSE_KEYS, ...Object.values(OWN)].map((k) => [k, WALLS])),
  ...Object.fromEntries(Object.entries(GREAT).map(([k, [w, dp]]) => [k, Object.freeze([0.12 - w, w - 0.12, 0.12 - dp, dp - 0.12])])) });
// Taille voulue [largeur de façade, profondeur] en cases (largeur impaire : la porte au milieu), puis replis si la place manque.
export const WANT = Object.freeze({ shack: [3, 3], cottage: [3, 3], cabin: [3, 3], house: [3, 4], farm: [3, 4], manor: [5, 4], tavern: [5, 4], tavern_port: [5, 4], inn: [5, 4],
  smithy: [5, 3], temple: [3, 4], barracks: [5, 3], prison: [3, 3], bathhouse: [3, 4], mill: [3, 3], herbalist: [3, 4], stable: [5, 3], black_market: [3, 3],
  workshop: [3, 4], granary: [3, 4], store: [3, 4], barn: [5, 3], shed: [3, 3] });
const SHAPES = [[5, 4], [5, 3], [3, 4], [3, 3]];
export const FIT = Object.freeze({ margin: 0.12, aniso: 1.4, syMin: 0.9, syMax: 1.4, prop: 0.75, door: 0.5 }); // marge aux bords de la parcelle (m), déformation tolérée, hauteur, demi-largeur de la porte du modèle (m) ; rayon d'un décor (cases : un tas de bois peut s'adosser au mur)
const STYLE = { stone: 'house_z1_02', wood: 'house_z1_03' };

// Bâtiments visitables (même ordre et même typage qu'interiors.js) : bourgs, fermes, lieux (auberge-relais, cabanes ; pas les repaires).
const typeOf = (l) => l.loc || l.shop || l.use || (l.kind === 'shack' ? 'shack' : l.tier === 2 ? 'manor' : l.tier === 0 ? 'cottage' : 'house');
export const LOTS = [];
for (const t of SETTLEMENTS) {
  for (const l of t.lots) {
    if (typeOf(l) === 'cemetery') continue; // un oratoire et des tombes, pas de murs (town_solid.dress)
    LOTS.push({ x: Math.round(l.x), y: Math.round(l.y), rot: l.rot, type: typeOf(l), town: t.id, tier: l.tier | 0, hall: l.hall, part: l.part });
  }
  for (const f of t.farms) if (f.house) LOTS.push({ x: Math.round(f.house.x), y: Math.round(f.house.y), rot: f.house.rot, type: 'farm', town: t.id, tier: 0 });
}
const LATE = []; // pièces nouvelles, à la fin : les numéros des autres ne bougent pas (sauvegardes)
for (const t of SITES) for (const l of t.lots) {
  if (!/^(house|tavern|stilt)/.test(l.key) || t.kind === 'bandit') continue;
  (l.hall && l.hall.late ? LATE : LOTS).push({ x: Math.round(l.x), y: Math.round(l.y), rot: l.rot, type: /^tavern/.test(l.key) ? 'inn' : 'cabin', town: t.id, tier: 1, key: l.key, hall: l.hall });
}
const WORK = { bldg_castle: 'keep', bldg_manor: 'manor', bldg_chapel: 'chapel' };
for (const t of SETTLEMENTS) for (const w of t.works || []) if (w.hall) LATE.push({ x: w.hall.x, y: w.hall.y, rot: w.rot, type: w.k === 'bldg_castle' && t.spots.castle.R ? 'castle' : WORK[w.k], town: t.id, tier: 2, hall: w.hall, royal: t.spots.castle && w.kit === 'castle' ? 1 : 0 }); // château, logis du roi, donjon, chapelle
LOTS.push(...LATE);

// Ce qui interdit d'agrandir : parcelles (3x3 de toutes, bâtiments de travail, grands décors), seuils et ancres, décors, clôtures.
const TAKEN = new Set(), KEEP = new Set(), PROPS = new Map();
const take = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) TAKEN.add(K(x + i, y + j)); };
const prop = (x, y, r) => { for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) if (Math.hypot(i - x, j - y) < r) PROPS.set(K(i, j), 1); };
for (const t of [...SETTLEMENTS, ...SITES]) {
  for (const l of t.lots) { take(Math.round(l.x), Math.round(l.y)); if (l.door) KEEP.add(K(l.door[0], l.door[1])); if (l.was) prop(l.was[0], l.was[1], FIT.prop); } // l.was : l'objet de cour rentré au jardin ne rend pas sa place à la pièce (parties en cours)
  for (const f of t.farms || []) { if (f.house) take(Math.round(f.house.x), Math.round(f.house.y)); if (f.hay) prop(f.hay[0], f.hay[1], FIT.prop); }
  for (const w of t.works || []) take(Math.round(w.x), Math.round(w.y));
  for (const l of [...t.lots, ...(t.works || [])]) if (l.hall) for (const c of hallCells(l.hall)) TAKEN.add(K(c[0], c[1])); // les grandes salles (settle_halls.js) sont déjà taillées
  for (const p of t.props || []) { if ((p.sx || 1) >= 2) take(Math.round(p.x), Math.round(p.y)); else prop(p.x, p.y, FIT.prop); }
  for (const a of t.anchors || []) KEEP.add(K(a.x, a.y));
}
const FENCE = new Set(); for (const [x, y] of fenceAt.cells()) FENCE.add(K(x, y));
const OPEN = new Set([TC.NONE, TC.CLEAR, TC.TOWN, TC.YARD]);
export function free(x, y, why) {
  const k = K(x, y);
  if (why) return TAKEN.has(k) ? 'taken' : KEEP.has(k) ? 'keep' : PROPS.has(k) ? 'prop' : FENCE.has(k) ? 'fence' : !OPEN.has(townCell(x, y)) ? 'tc' : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => KEEP.has(K(x + dx, y + dy))) ? 'nearkeep' : 'ok';
  const tc = townCell(x, y); // l'eau du terrain brut ne compte qu'hors des bourgs (un bourg a asséché, comblé, canalisé)
  if (TAKEN.has(k) || KEEP.has(k) || PROPS.has(k) || FENCE.has(k) || !OPEN.has(tc) || !OPEN.has(townCell.base(x, y)) || planted(x, y) || (tc <= TC.CLEAR && wetAt(x, y))) return false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (KEEP.has(K(x + dx, y + dy))) return false; // jamais contre un seuil : on y passe
  return true;
}

// Façade : quart de tour le plus proche de l'orientation du lot (dx, dy) = direction de la rue.
export const facadeOf = (rot) => { const fx = Math.sin(rot), fy = Math.cos(rot); return Math.abs(fx) > Math.abs(fy) ? [Math.sign(fx), 0] : [0, Math.sign(fy) || 1]; };
// Cases de la pièce (W x D) en repère local : lx de -hw à hw le long de la façade, lz de 2 - D (fond) à 1 (rangée de la porte).
export function cellsOf(x, y, d, w, dp) {
  const out = [], hw = (w - 1) >> 1, [dx, dy] = d;
  for (let lz = 2 - dp; lz <= 1; lz++) for (let lx = -hw; lx <= hw; lx++) out.push([x + lx * dy + lz * dx, y - lx * dx + lz * dy, lx, lz]);
  return out;
}

const SHAPE = [];
for (const L of LOTS) { // le cœur 3x3 est déjà pris ; les cases en plus doivent être libres, puis elles sont prises (l'ordre des lots décide)
  if (L.part) { SHAPE.push({ d: facadeOf(L.rot), w: 0, dp: 0, part: L.part }); continue; } // aile d'une salle : plus de pièce à elle
  if (L.hall) { SHAPE.push(L.hall); continue; }
  const d = facadeOf(L.rot), want = WANT[L.type] || [3, 3];
  let got = [3, 3];
  for (const [w, dp] of SHAPES) {
    if (w > want[0] || dp > want[1] || (w === 3 && dp === 3)) continue;
    const extra = cellsOf(L.x, L.y, d, w, dp).filter((c) => Math.abs(c[2]) > 1 || c[3] < -1);
    if (extra.every((c) => free(c[0], c[1]))) { for (const c of extra) TAKEN.add(K(c[0], c[1])); got = [w, dp]; break; }
  }
  SHAPE.push({ d, w: got[0], dp: got[1] });
}
export const shapeOf = (i) => SHAPE[i] || null;
const AT = new Map(); LOTS.forEach((L, i) => { AT.set(K(L.x, L.y), i); if (L.hall) AT.set(K(L.hall.x, L.hall.y), i); });
// Cases de la parcelle dont le centre est (x, y) : la pièce agrandie, sinon le carré 3x3 (town_solid.js).
lotCells.room = (x, y) => AT.has(K(Math.round(x), Math.round(y))); // une pièce est prévue là (bâtiment visitable)
export function lotCells(x, y) { const i = AT.get(K(Math.round(x), Math.round(y))), sh = i === undefined ? null : SHAPE[i]; return sh && sh.part ? [] : sh && sh.col !== undefined ? cellsOf(sh.x, sh.y, sh.d, sh.w, sh.dp) : cellsOf(Math.round(x), Math.round(y), sh ? sh.d : [0, 1], sh ? sh.w : 3, sh ? sh.dp : 3); }

// Échelles du modèle k pour une pièce w x dp : [sx, sy, sz, anisotropie].
export function scaleOf(k, w, dp) {
  const b = BLDG[k]; if (!b) return null;
  const sx = (w * 2 - FIT.margin * 2) / (b[1] - b[0]), sz = (dp * 2 - FIT.margin * 2) / (b[3] - b[2]);
  return [sx, Math.min(FIT.syMax, Math.max(FIT.syMin, Math.sqrt(sx * sz))), sz, Math.max(sx / sz, sz / sx)];
}

// Modèle dessiné pour la pièce r : { k, x, y, rot, sx, sy, sz } (cases, angle du rendu) ; la boîte de ses murs remplit la parcelle.
const keyOf = (type, x, y, style) => OWN[type] || STYLE[style] || HOUSE_KEYS[(hv(x, y, 2) * 3) | 0]; // maison de bourg : celle du pays, sinon tirage stable
const place = (k, x, y, d, w, dp) => { const [sx, sy, sz] = scaleOf(k, w, dp); return { k, x: x - d[0] * (dp - 3) / 2, y: y - d[1] * (dp - 3) / 2, rot: Math.atan2(d[0], d[1]), sx, sy, sz }; };
const great = (r) => { // le modèle de grande salle le moins étiré dont la porte tombe dans la colonne de la pièce, ou '' (trop déformé : le modèle ordinaire)
  let b = '', bd = 1.45; for (const k in GREAT) { const [w, dp, c] = GREAT[k]; if (!(GREAT_FOR[r.type] || /^$/).test(k) || c !== (r.col | 0)) continue; const a = r.w / w, e = r.dp / dp, q = Math.max(a, 1 / a) * Math.max(e, 1 / e); if (q < bd) { bd = q; b = k; } }
  return b;
};
export function modelFor(r, style = '') { return place(great(r) || keyOf(r.type, r.x, r.y, style), r.x, r.y, r.d, r.w, r.dp); }
modelFor.type = typeOf;
// Bâtiment sans pièce (parcelle entamée par une rue, bâtiment de travail, repaire) : même gabarit, il remplit ses 3x3 cases closes, d'équerre.
modelFor.block = (k, x, y, rot, type = '', style = '') => { const q = BLDG[k] ? k : keyOf(type, x, y, style); return place(q, Math.round(x), Math.round(y), facadeOf(rot), 3, 3); };
