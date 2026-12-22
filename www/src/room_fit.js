// www/src/room_fit.js — Chaque bâtiment visitable a la taille de sa pièce, et le modèle dessiné a la taille de la pièce (pur).
// Une maison n'est plus toujours 3x3 cases : une demeure fait 5x4, une taverne 5x4, un temple 3x4, une maison de bourg 3x4… si le
// terrain derrière et sur les côtés est libre (ni rue, ni parcelle, ni clôture, ni décor, ni eau, ni arbre, ni seuil). La façade reste
// celle de la rue : la pièce grandit vers l'arrière, et sur les deux côtés pour une largeur de 5. Le modèle du bâtiment est tourné face
// à la porte (quart de tour exact) et mis à l'échelle de la pièce (boîte de ses murs mesurée) : ce qu'on voit dehors est ce qu'on visite.
// Les modèles qui ne peuvent pas représenter une pièce sont écartés : la cabane sur pilotis (plancher à 1 m, 3 m de côté) devient une
// petite maison de bois. LOTS : bâtiments visitables, dans l'ordre d'interiors.js ; shapeOf(i) : { d, w, dp } ; modelFor(r, style).
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { wetAt } from './settle_land.js';
import { planted } from './settle_grid.js';
import { fenceAt } from './fence_line.js';
import { profileOf } from './room_profile.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
// Boîte des murs de chaque modèle [x0, x1, z0, z1] (m, repère du modèle, façade +Z), tranche 0,12-1,8 m : node tools/foot.mjs --show <clé>.
export const BLDG = Object.freeze({
  house_z1_01: [-2.23, 2.37, -2.41, 2.83], house_z1_02: [-1.93, 2.07, -2.71, 3.13], house_z1_03: [-3.49, 2.67, -2.21, 2.63],
  tavern_z1: [-3.23, 3.21, -2.91, 3.25], tavern_z1_02: [-3.43, 3.41, -2.71, 3.05], bldg_forge: [-2.8, 3.52, -2.89, 2.19],
  bldg_temple: [-2.85, 2.87, -3.33, 3.83], bldg_barracks: [-3.7, 3.46, -2.81, 2.95], bldg_baths: [-2.61, 3.31, -3.41, 3.23],
  bldg_mill: [-2.22, 2.22, -4.2, 2.48], bldg_stable: [-3.55, 3.65, -2.54, 2.58]
});
// Taille voulue [largeur de façade, profondeur] en cases (largeur impaire : la porte au milieu), puis replis si la place manque.
export const WANT = Object.freeze({ castle: [7, 5], townhall: [7, 4], chapel: [5, 5], forge: [7, 4], shack: [3, 3], cottage: [3, 3], cabin: [3, 3], house: [3, 4], farm: [3, 4], manor: [5, 4], tavern: [5, 4], tavern_port: [5, 4], inn: [5, 4],
  smithy: [5, 3], temple: [3, 4], barracks: [5, 3], prison: [3, 3], bathhouse: [3, 4], mill: [3, 3], herbalist: [3, 4], stable: [5, 3], black_market: [3, 3],
  workshop: [3, 4], granary: [3, 4], store: [3, 4], barn: [5, 3], shed: [3, 3] });
const SHAPES = [[7, 5], [7, 4], [5, 5], [5, 4], [5, 3], [3, 4], [3, 3]];
// Modèle par fonction ; les maisons prennent, parmi les trois, celle qui se déforme le moins pour la pièce (anisotropie <= FIT.aniso).
const OWN = { castle: 'bldg_barracks', townhall: 'tavern_z1', chapel: 'bldg_temple', forge: 'bldg_forge', tavern: 'tavern_z1', tavern_port: 'tavern_z1_02', inn: 'tavern_z1_02', smithy: 'bldg_forge', temple: 'bldg_temple', barracks: 'bldg_barracks', bathhouse: 'bldg_baths',
  mill: 'bldg_mill', stable: 'bldg_stable' };
export const HOUSE_KEYS = Object.freeze(['house_z1_01', 'house_z1_02', 'house_z1_03']);
export const FIT = Object.freeze({ margin: 0.12, aniso: 1.4, syMin: 0.9, syMax: 1.65, prop: 0.75 }); // marge aux bords de la parcelle (m), déformation tolérée, hauteur, rayon d'un décor (cases : un tas de bois peut s'adosser au mur)
const STYLE = { stone: 'house_z1_02', wood: 'house_z1_03' };

// Bâtiments visitables (même ordre et même typage qu'interiors.js) : bourgs, fermes, lieux (auberge-relais, cabanes ; pas les repaires).
export const LOTS = [];
for (const t of SETTLEMENTS) {
  for (const l of t.lots) {
    const fn = l.loc || l.shop || l.use; if (fn === 'cemetery') continue;
    LOTS.push({ x: Math.round(l.x), y: Math.round(l.y), rot: l.rot, type: fn || (l.kind === 'shack' ? 'shack' : l.tier === 2 ? 'manor' : l.tier === 0 ? 'cottage' : 'house'), town: t.id, tier: l.tier | 0 });
  }
  for (const f of t.farms) if (f.house) LOTS.push({ x: Math.round(f.house.x), y: Math.round(f.house.y), rot: f.house.rot, type: 'farm', town: t.id, tier: 0 });
}
for (const t of SITES) for (const l of t.lots) {
  if (!/^(house|tavern|stilt)/.test(l.key) || t.kind === 'bandit') continue;
  LOTS.push({ x: Math.round(l.x), y: Math.round(l.y), rot: l.rot, type: /^tavern/.test(l.key) ? 'inn' : 'cabin', town: t.id, tier: 1, key: l.key });
}

// Ce qui interdit d'agrandir : parcelles (3x3 de toutes, bâtiments de travail, grands décors), seuils et ancres, décors, clôtures.
const TAKEN = new Set(), KEEP = new Set(), PROPS = new Map();
const take = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) TAKEN.add(K(x + i, y + j)); };
const prop = (x, y, r) => { for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) if (Math.hypot(i - x, j - y) < r) PROPS.set(K(i, j), 1); };
for (const t of [...SETTLEMENTS, ...SITES]) {
  for (const l of t.lots) { take(Math.round(l.x), Math.round(l.y)); if (l.door) KEEP.add(K(l.door[0], l.door[1])); if (l.was) prop(l.was[0], l.was[1], FIT.prop); } // l.was : l'objet de cour rentré au jardin ne rend pas sa place à la pièce (parties en cours)
  for (const f of t.farms || []) { if (f.house) take(Math.round(f.house.x), Math.round(f.house.y)); if (f.hay) prop(f.hay[0], f.hay[1], FIT.prop); }
  for (const w of t.works || []) take(Math.round(w.x), Math.round(w.y));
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
  const d = facadeOf(L.rot), cap = WANT[L.type] || [3, 3], prof = profileOf(L), want = prof && prof.plan ? [Math.min(prof.w, cap[0]), Math.min(prof.dp, cap[1])] : cap;
  let got = [3, 3];
  for (const [w, dp] of SHAPES) {
    if (w > want[0] || dp > want[1] || (w === 3 && dp === 3)) continue;
    const extra = cellsOf(L.x, L.y, d, w, dp).filter((c) => Math.abs(c[2]) > 1 || c[3] < -1);
    if (extra.every((c) => free(c[0], c[1]))) { for (const c of extra) TAKEN.add(K(c[0], c[1])); got = [w, dp]; break; }
  }
  SHAPE.push({ d, w: got[0], dp: got[1] });
}
export const shapeOf = (i) => SHAPE[i] || null;
const AT = new Map(); LOTS.forEach((L, i) => AT.set(K(L.x, L.y), i));
// Cases de la parcelle dont le centre est (x, y) : la pièce agrandie, sinon le carré 3x3 (town_solid.js).
export function lotCells(x, y) { const i = AT.get(K(Math.round(x), Math.round(y))), sh = i === undefined ? null : SHAPE[i]; return cellsOf(Math.round(x), Math.round(y), sh ? sh.d : [0, 1], sh ? sh.w : 3, sh ? sh.dp : 3); }

// Échelles du modèle k pour une pièce w x dp : [sx, sy, sz, anisotropie].
export function scaleOf(k, w, dp) {
  const b = BLDG[k]; if (!b) return null;
  const sx = (w * 2 - FIT.margin * 2) / (b[1] - b[0]), sz = (dp * 2 - FIT.margin * 2) / (b[3] - b[2]);
  return [sx, Math.min(FIT.syMax, Math.max(FIT.syMin, Math.sqrt(sx * sz))), sz, Math.max(sx / sz, sz / sx)];
}

// Modèle dessiné pour la pièce r : { k, x, y, rot, sx, sy, sz } (cases, angle du rendu) ; la boîte de ses murs remplit la parcelle.
export function modelFor(r, style = '') {
  let k = OWN[r.type];
  if (!k) { // maison : la variante du style si elle tient, sinon la moins déformée (tirage stable entre égales)
    const pref = STYLE[style] || HOUSE_KEYS[(hv(r.x, r.y, 2) * 3) | 0], sc = HOUSE_KEYS.map((q) => [q, scaleOf(q, r.w, r.dp)[3]]).sort((a, b) => a[1] - b[1]);
    const p = sc.find((q) => q[0] === pref); k = p && p[1] <= Math.min(FIT.aniso, sc[0][1] * 1.12) ? pref : sc[0][0];
  }
  const [sx, sy, sz] = scaleOf(k, r.w, r.dp), b = BLDG[k], rot = Math.atan2(r.d[0], r.d[1]), mx = ((b[0] + b[1]) / 2) * sx, mz = ((b[2] + b[3]) / 2) * sz;
  const cx = r.x - r.d[0] * (r.dp - 3) / 2, cy = r.y - r.d[1] * (r.dp - 3) / 2, c = Math.cos(rot), s = Math.sin(rot); // centre de la parcelle ; décalage de la boîte du modèle
  return { k, x: cx - (mx * c + mz * s) / 2, y: cy - (-mx * s + mz * c) / 2, rot, sx, sy, sz };
}
