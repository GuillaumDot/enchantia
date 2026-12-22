// www/src/wild.js — Reconquête de la nature (pur, headless). Là où les hommes passent, fauchent, coupent le bois et entretiennent,
// la végétation reste courte ; plus loin, ou quand un lieu se vide, la nature reprend ses droits par stades :
// 0 entretenu -> 1 pousses -> 2 herbes moyennes -> 3 mal entretenu (hautes herbes, ronces, jeunes plants) -> 4 haute densité
// (fourré : buissons serrés, jeunes arbres) -> 5 naturel (le biome à l'équilibre : futaie, prairie, lande, marais…).
// Statique : distance aux cases tenues par les hommes (bourgs, champs, lieux, routes de settle_grid) ; grid.genCell l'écrit dans
// les bits 17-19 des cases hors eau et n'y laisse pousser arbres et fourrés qu'à partir du stade 3. Une ruine est un lieu abandonné.
// Dynamique (simDay) : chaque bourg et chaque lieu entretient à proportion de ses habitants vivants ; un lieu qui se vide gagne un
// stade tous les WILD.DAYS jours, un lieu repeuplé est défriché bien plus vite. État : s.w.wl (sauvegardé), grid.wild (lu par le rendu).
import { TC, cellAt, hf } from './settle_grid.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MATH_CAPS } from './data_world.js';

export const WILD = Object.freeze({ KEPT: 0, SPROUT: 1, MID: 2, UNKEMPT: 3, DENSE: 4, WILD: 5, DAYS: 4, CLEAR: 1 });
export const WILD_FR = Object.freeze(['entretenu', 'pousses', 'herbes moyennes', 'mal entretenu', 'fourré dense', 'naturel']);
const LANE = 2.6; // un chemin s'entretient moins loin qu'un bourg ou un champ : les arbres reviennent à 3 ou 4 cases de son bord
const T = 8, R = 7, TILES = new Map(), FL = MATH_CAPS.FLAGS;

// Lieux qui entretiennent leurs abords : [id, x, y, rayon d'influence, ruine]. Construits au premier usage (SITES se remplit à l'import).
let PL = null, PIDX = null;
function places() {
  if (PL) return PL;
  PL = [...SETTLEMENTS.map((t) => [t.id, t.x, t.y, (t.r ? t.r + (t.flat ?? 7) : 4) + R, 0]), ...SITES.map((t) => [t.id, t.x, t.y, t.r + 4 + R, t.kind === 'ruin' ? 1 : 0])];
  PIDX = new Map();
  PL.forEach((p, i) => { for (let ty = (p[2] - p[3]) >> 5; ty <= (p[2] + p[3]) >> 5; ty++) for (let tx = (p[1] - p[3]) >> 5; tx <= (p[1] + p[3]) >> 5; tx++) { const k = (tx + 64) * 256 + ty + 64; (PIDX.get(k) || PIDX.set(k, []).get(k)).push(i); } });
  return PL;
}
// Lieu dont la case dépend (le plus proche, rapporté à son rayon), ou -1.
export function placeOf(x, y) {
  places(); const l = PIDX.get(((x >> 5) + 64) * 256 + (y >> 5) + 64); if (!l) return -1;
  let best = -1, bd = 1;
  for (const i of l) { const p = PL[i], d = Math.hypot(x - p[1], y - p[2]) / p[3]; if (d < bd) { bd = d; best = i; } }
  return best;
}
const ruin = (x, y) => { const i = placeOf(x, y); return i >= 0 && PL[i][4] && Math.hypot(x - PL[i][1], y - PL[i][2]) < PL[i][3] - R; };

// Distance (cases, x10) de chaque case d'une dalle 8x8 à la case tenue la plus proche (chanfrein 1 / 1,41, au plus R) ; null si aucune.
function tile(tx, ty) {
  const k = (tx + 4096) * 8192 + ty + 4096; let a = TILES.get(k); if (a !== undefined) return a;
  const W = T + 2 * R, x0 = tx * T - R, y0 = ty * T - R, D = new Float32Array(W * W); let any = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const c = cellAt(x0 + i, y0 + j), src = c && !ruin(x0 + i, y0 + j); D[j * W + i] = src ? (c === TC.CLEAR || c === TC.ROAD || c === TC.STREET ? LANE : 0) : 99; any |= src ? 1 : 0; }
  if (!any) { TILES.set(k, null); return null; }
  const S2 = Math.SQRT2;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { // passe avant puis arrière : distance de chanfrein
    const q = j * W + i; let d = D[q];
    if (i > 0) d = Math.min(d, D[q - 1] + 1); if (j > 0) { d = Math.min(d, D[q - W] + 1); if (i > 0) d = Math.min(d, D[q - W - 1] + S2); if (i < W - 1) d = Math.min(d, D[q - W + 1] + S2); }
    D[q] = d;
  }
  for (let j = W - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    const q = j * W + i; let d = D[q];
    if (i < W - 1) d = Math.min(d, D[q + 1] + 1); if (j < W - 1) { d = Math.min(d, D[q + W] + 1); if (i < W - 1) d = Math.min(d, D[q + W + 1] + S2); if (i > 0) d = Math.min(d, D[q + W - 1] + S2); }
    D[q] = d;
  }
  a = new Uint8Array(T * T);
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) a[j * T + i] = Math.min(255, Math.round(D[(j + R) * W + i + R] * 10));
  TILES.set(k, a); return a;
}

// Stade statique d'une case (indépendant de la graine, comme les bourgs) : 0 dans un bourg, un champ, sur une route ; 1 sur un
// accotement dégagé ; puis un stade tous les ~1,5 case (bord dentelé) ; 5 au-delà de ~6 cases ; 4 dans une ruine.
export function wildStatic(x, y) {
  const c = cellAt(x, y);
  if (c) return ruin(x, y) ? WILD.DENSE : c === TC.CLEAR ? WILD.SPROUT : WILD.KEPT;
  const a = tile(x >> 3, y >> 3); if (!a) return WILD.WILD;
  const d = a[((y & 7) << 3) | (x & 7)] / 10; if (d > R - 0.5) return WILD.WILD;
  const L = 1 + (d - 0.6 + (hf(x, y, 0x3d1) - 0.5) * 1.3) / 1.45;
  return L < 1 ? 1 : L >= 5 ? 5 : L | 0;
}

// Stade effectif d'une case de valeur v (grille) : stade statique (bits 17-19) avancé par l'abandon de son lieu (grid.wild).
export function wildCell(grid, x, y, v) {
  if ((v & 15) === 4) return WILD.WILD;
  const st = (v >> 17) & 7, L = grid && grid.wild; if (!L || st >= 5) return st;
  const p = placeOf(x, y); if (p < 0 || L[p] < 1) return st;
  const e = Math.min(5, st + (L[p] | 0)), W = wildCell.lanes; if (!W) return e;
  if (W.has(x * 4096 + y)) return st; // la voie des attelages (cart_road) : les roues la tiennent rase même autour d'un lieu vidé
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (W.has((x + dx) * 4096 + y + dy)) return Math.min(e, WILD.MID); // bas-côté : rien n'y prend racine
  return e;
}
wildCell.lanes = null; // posé par cart_road.js : cases des voies des charrettes
export const wildAt = (s, x, y) => wildCell(s.grid, x, y, s.cellAt ? s.cellAt(x, y) : wildStatic(x, y) << 17); // pour les autres systèmes

// Recensement : habitants vivants (bêtes exceptées, brigands compris : ils tiennent leur camp) par lieu.
function census(s) {
  places(); const n = new Array(PL.length).fill(0), byId = new Map(PL.map((p, i) => [p[0], i])), bySite = new Map(SITES.map((t) => [t.key, byId.get(t.id)]));
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) {
    const e = s.ext[i]; if (!e || (e.town === undefined && e.site === undefined)) continue;
    const f = s.dv.getUint32(b + 32, true); if (!(f & FL.ALIVE) || f & FL.BEAST) continue;
    const k = e.site !== undefined ? bySite.get(e.site) : byId.get(e.town); if (k !== undefined) n[k]++;
  }
  return n;
}

// s.w.wl = { p: habitants au départ, l: abandon en quarts de stade } ; grid.wild = abandon en stades (lu par wildCell et le rendu).
export function installWild(s) {
  const W = s.w || (s.w = {}); places();
  if (!W.wl || !W.wl.p || W.wl.p.length !== PL.length) W.wl = { p: census(s), l: new Array(PL.length).fill(0) };
  if (s.grid) { s.grid.wild = Float32Array.from(W.wl.l, (q) => q / 4); s.grid.day = s.day; }
  return W.wl;
}

// Un jour : soin = habitants / habitants du départ ; un lieu tenu à moins de 80 % s'ensauvage d'un quart de stade par jour (un stade
// en WILD.DAYS jours) jusqu'à son niveau d'abandon ; repeuplé, il regagne un stade par jour. Rend le nombre de lieux qui ont changé.
export function stepWildDay(s) {
  const wl = installWild(s), now = census(s); let n = 0;
  for (let i = 0; i < wl.p.length; i++) {
    const p0 = wl.p[i]; if (!p0) continue;
    const care = Math.min(1, now[i] / p0 / 0.8), target = Math.round((1 - care) * 5 * 4), l = wl.l[i];
    const nl = l < target ? Math.min(target, l + 4 / WILD.DAYS) : l > target ? Math.max(target, l - 4) : l;
    if (nl !== l) { wl.l[i] = Math.round(nl); n++; }
  }
  if (s.grid) { s.grid.wild = Float32Array.from(wl.l, (q) => q / 4); s.grid.day = s.day; }
  return n;
}
// Abandon d'un lieu (id de bourg ou de lieu) en stades, 0 à 5 : pour la parole et les quêtes (« le hameau retourne à la friche »).
stepWildDay.of = (s, id) => { places(); const i = PL.findIndex((p) => p[0] === id), wl = s.w && s.w.wl; return i < 0 || !wl ? 0 : wl.l[i] / 4; };
