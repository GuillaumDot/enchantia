// www/src/relief.js — Relief continu du monde (headless, zéro Three/DOM). La grille garde ses cases de 2 m pour les règles du jeu,
// mais le sol n'est plus fait de paliers : hauteur (m) = grandes formes du pays (les 2 premières octaves de l'élévation de biome.js)
// + ondulations fines adoucies + sommets relevés et escarpements en altitude. L'eau suit la vallée : mer et lacs à 0, rivières en
// pente le long de leur plaine, mares dans leur cuvette. Bourgs, lieux et camps tiennent sur un replat à leur propre altitude
// (quai au ras de l'eau pour un port). Un pont passe au-dessus du lit, ses culées remontent la route. Entre les centres de cases
// la surface est lissée (Catmull-Rom) : aucune marche. Pour les autres systèmes : heightAt (m) et slopeAt (m par m) en un point.
import { hash2D } from './state.js';
import { sampleBiome } from './biome.js';
import { getCell } from './grid.js';
import { fleuveAt } from './fleuve.js';
import { riverAt } from './rivieres.js';
import { vnoise, landAt } from './land.js';
import { LOCATIONS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { bridgeAt } from './bridge_plan.js';
import { bedAt } from './road_bed.js';
import { cellAt, hf, TC } from './settle_grid.js';
import { lift } from './landform.js';

// MACRO, FINE, PEAK : mètres par unité d'élévation ; BANK : berge au-dessus de l'eau ; BED : lit sous l'eau ; DECK : tablier d'un pont
// au-dessus de l'eau ; QUAY : sol d'un bourg au-dessus de son eau ; EDGE, WIDE, PER : talus autour d'un replat, en cases : au moins,
// au plus, et par mètre de dénivelé (la pente reste celle d'un coteau) ; WAVE : son bord ondule de part et d'autre du cercle ; SLOPE, BROOK : du talus vers le fleuve, vers un cours d'eau ; APRON : plate-forme d'une maison, talus compris.
export const RELIEF = Object.freeze({ MACRO: 11, FINE: 4, PEAK: 34, STEP: 1.1, MICRO: 0.2, BANK: 0.04, BED: 0.45, DECK: 0.45, QUAY: 0.45, EDGE: 6, WIDE: 16, PER: 1.9, WAVE: 4, SLOPE: 8, BROOK: 6, APRON: 5.5, CELL_M: 2 });
const P = RELIEF, CS = 32, CAP = 80; // CAP : 1,7 Mo ; les attelages du pays entier tiennent dedans (à 32, une à deux dizaines de dalles refaites par heure de jeu)
const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// Replats : disques [x, y, rayon, emprise] des bourgs entiers, des lieux de regroupement et des lieux isolés (mêmes disques que les
// clairières de biome.js), rangés par dalles de 32 cases. L'emprise (murs, maisons) est toujours plane ; autour, le replat se
// raccorde au pays par un talus, ou par une rampe au replat voisin. Un lieu pris dans un bourg n'a pas de replat à lui.
// Le niveau d'un replat dépend de la graine : calculé à la première lecture, par monde.
const DISCS = [], SAME = new Map(), IDX = new Map(), DK = (x, y) => (x + 64) * 256 + (y + 64);
function disc(x, y, r, r0, own = 0) { // own : motif hors les murs, qui garde son replat s'il déborde de l'emprise plane du bourg (talus)
  for (let j = 0; j < DISCS.length; j += 4) if (DISCS[j + 2] >= r && Math.hypot(x - DISCS[j], y - DISCS[j + 1]) < (own ? DISCS[j + 3] - r0 : DISCS[j + 2])) return; // déjà sur le replat d'un plus grand
  const i = DISCS.length, m = r + P.WAVE + P.WIDE + 1; for (let j = 0; j < i && !SAME.has(i); j += 4) if (Math.hypot(x - DISCS[j], y - DISCS[j + 1]) < r0 + DISCS[j + 3]) SAME.set(i, j);
  DISCS.push(x, y, r, r0);
  for (let ty = (y - m) >> 5; ty <= (y + m) >> 5; ty++) for (let tx = (x - m) >> 5; tx <= (x + m) >> 5; tx++) { const k = DK(tx, ty); (IDX.get(k) || IDX.set(k, []).get(k)).push(i); }
}
for (const t of [...SETTLEMENTS].sort((a, b) => (b.r | 0) - (a.r | 0))) disc(t.x, t.y, t.r ? t.r + (t.flat ?? 7) : 6, t.r || 3);
const BIG = DISCS.length, MOUTH = new Map(); // replat d'un bassin de port ouvert sur le Fleuve -> la case du lit où son chenal débouche
for (const t of SETTLEMENTS) for (const f of t.flats || []) { const i = DISCS.length; disc(f[0], f[1], f[2], f[3], 1); if (f[4] && DISCS.length > i) MOUTH.set(i, f[4]); } // motifs à l'écart qui veulent un sol de niveau (settle_feat.js, settle_kits.js)
for (const t of SITES) disc(t.x, t.y, (t.wide || t.r) + 4, t.wide || t.r); // wide : une grande salle bâtie à côté (settle_halls.js)
for (const t of OUTER.places) if (t.kind !== 'bridge' && t.kind !== 'runes' && t.kind !== 'quay') disc(t.x, t.y, t.pit ? 6 : t.r + 4, t.pit ? 3 : t.r); // parvis du Grand Pont, citadelle
for (const l of LOCATIONS) disc(l.x, l.y, 6, 3);

const N = { h: 0, l: 0, w: 0, e: 0 }; // sol naturel, niveau de l'eau si la case est en eau, eau naturelle (rivière, lac, mer), élévation ; objet réutilisé
function natural(seed, x, y) {
  const g = sampleBiome.elev(seed, x, y), e = g.e, lo = g.lo, m = Math.max(0, lo - 0.2), k = sm(0.2, 0.3, e);
  const ef = lo + (e - lo) * (1 - g.bank * 0.85); // plaine d'inondation : les bosses s'effacent en approchant de la rivière
  const pk = Math.max(0, lo - 0.6), q = lo * 9, st = (sm(0.3, 0.7, q - Math.floor(q)) - (q - Math.floor(q))) * P.STEP * sm(0.52, 0.7, lo); // escarpements d'altitude : la pente se concentre en ressauts
  const big = (P.MACRO * m + P.PEAK * pk * pk + st) * k;
  N.e = e; N.w = g.rv || e < 0.2 ? 1 : 0; N.h = P.FINE * (ef - 0.2) + big + (N.w ? 0 : lift(seed, x, y)); // butte, crête de frontière, cratère (landform.js)
  N.l = N.w ? Math.max(0, big + P.FINE * m * k - 0.1) : N.h - 0.1; // rivière, lac, mer ; sinon mare ou bassin dans sa cuvette
  return N;
}

const high = (g) => { const m = Math.max(0, g.lo - 0.2), pk = Math.max(0, g.lo - 0.6); return ((P.MACRO + P.FINE) * m + P.PEAK * pk * pk) * sm(0.2, 0.3, g.e); }; // le pays sans ses petites ondulations
function levelOf(c, i) { // altitude du replat i : la moyenne du pays qu'il remplace (autant de déblai que de remblai : ni table ni cuvette), jamais plus bas qu'un quai
  let v = c.rel.lv[i >> 2]; if (v === v) return v;
  const q = MOUTH.get(i); if (q) return (c.rel.lv[i >> 2] = natural(c.seed, q[0], q[1]).l + P.QUAY); if (SAME.has(i)) return (c.rel.lv[i >> 2] = levelOf(c, SAME.get(i))); // deux emprises qui se touchent : un seul niveau, pas de marche entre elles
  const x = DISCS[i], y = DISCS[i + 1], r = DISCS[i + 2]; let s = high(sampleBiome.elev(c.seed, x, y)) * 2, n = 2;
  for (let k = 0; k < 16; k++) { const a = k * 0.3927, d = k & 1 ? r + 2 : r * 0.55; s += high(sampleBiome.elev(c.seed, Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d))); n++; }
  const v0 = s / n + lift(c.seed, x, y); let cap = 1e9; for (const [j, f] of MOUTH) if (i < BIG && Math.hypot(DISCS[j] - x, DISCS[j + 1] - y) < DISCS[i + 3] + 14) cap = natural(c.seed, f[0], f[1]).l + 1.5; if (i < BIG) for (let k = 0; k < 24; k++) for (const d of [0, 2, 4, 7]) { const a = k * 0.2618, w = natural(c.seed, Math.round(x + Math.cos(a) * (DISCS[i + 3] + d)), Math.round(y + Math.sin(a) * (DISCS[i + 3] + d))); if (w.w) cap = Math.min(cap, w.l + 0.6 + d * 0.9); }
  return (c.rel.lv[i >> 2] = Math.max(P.QUAY + 0.15, Math.min(v0, Math.max(cap, v0 - 4)))); // un bourg au bord de l'eau s'assied à sa hauteur, au lieu de la surplomber d'un mur
}

function chunkOf(c, x, y) {
  const R = c.rel || (c.rel = { map: new Map(), order: [], lv: new Float32Array(DISCS.length >> 2).fill(NaN), k: -1, a: null });
  const cx = Math.floor(x / CS), cy = Math.floor(y / CS), k = ((cx & 0xffff) << 16 | (cy & 0xffff)) >>> 0;
  if (R.k === k) return R.a;
  let a = R.map.get(k);
  if (!a) {
    a = { ox: cx * CS, oy: cy * CS, H: new Float32Array(CS * CS).fill(NaN), L: new Float32Array(CS * CS), W: new Float32Array(CS * CS).fill(NaN), G: new Float32Array(CS * CS), F: new Uint8Array(CS * CS), V: new Uint32Array(CS * CS) };
    R.map.set(k, a); R.order.push(k); if (R.order.length > CAP) R.map.delete(R.order.shift());
  }
  R.k = k; R.a = a; return a;
}

// Le Fleuve commun garde sa pente de la source à la mer : le replat d'un bourg s'arrête à sa rive au lieu de soulever l'eau. Part du replat
// dans la hauteur d'une case à b cases de l'eau et à e cases des murs ou d'une maison : 0 dans le lit, 1 au pied du bâti et à SLOPE cases du lit.
const FV = {}, RV = {}, bank = (b, e) => (b <= 0 ? 0 : e <= 0 ? 1 : sm(0, Math.min(P.SLOPE, b + e), b)); reliefCell.shore = bank;
const LOTS = new Map(); // maisons par dalle de 32 cases : chacune garde son sol de niveau, même entre les murs et l'eau
for (const t of SETTLEMENTS) for (const l of [...t.lots, ...(t.works || []), ...(t.farms || []).map((f) => f.house).filter(Boolean)]) for (let ty = (l.y - 11) >> 5; ty <= (l.y + 11) >> 5; ty++) for (let tx = (l.x - 11) >> 5; tx <= (l.x + 11) >> 5; tx++) { const k = DK(tx, ty); (LOTS.get(k) || LOTS.set(k, []).get(k)).push(l); }
const home = (x, y, e) => { for (const l of LOTS.get(DK(x >> 5, y >> 5)) || []) e = Math.min(e, Math.hypot(x - l.x, y - l.y) - 3); return e; };
function drop(seed, x, y, e) { // ce que la rive retire au replat en (x, y), à e cases des murs : 0 loin du fleuve, 1 dans son lit
  const f = fleuveAt(seed, x, y, FV), b = f.d - f.w; let v = b >= P.SLOPE ? 0 : 1 - bank(b, b > 0 && e > 0 ? home(x, y, e) : e);
  if (landAt.gen() > 1) { const r = riverAt(seed, x, y, RV), q = r.d - r.w; if (q < P.BROOK) { const h = q > 0 ? home(x, y, P.BROOK) : 1; v = Math.max(v, q <= 0 ? 1 : h <= 0 ? 0 : 1 - sm(0, Math.min(P.BROOK, q + h), q)); } } // un ruisseau garde sa pente jusque dans les murs : le bourg descend à sa rive, au lieu de soulever l'eau
  return v;
}

const S = { h: 0, l: 0, wet: 0, keep: 1, flat: false }, Y = { h: 0, l: 0, wet: 0, keep: 1, calm: 1, rim: 9 };
function bare(c, x, y) { // sol nu d'une case : relief naturel et replats, sans chemin ni grain ; objet réutilisé (celui de natural aussi : levelOf l'écrase)
  const n = natural(c.seed, x, y), list = IDX.get(DK(x >> 5, y >> 5)), wet = n.w, nh = n.h, ne = n.e; let h = nh, l = n.l, keep = 1, flat = false, rim = 9;
  if (list) {
    let T = 0, hard = 0, sw = 0, sl = 0; const wave = (vnoise(x, y, 12, c.seed ^ 0x7a1) * 0.75 + vnoise(x, y, 5, c.seed ^ 0x7a2) * 0.25 - 0.45) * 2 * P.WAVE; // un bord de replat n'est jamais un cercle parfait
    for (const i of list) { // chaque replat tire vers son niveau ; son emprise l'emporte, entre deux replats voisins le sol fait une rampe
      const dist = Math.hypot(x - DISCS[i], y - DISCS[i + 1]), r0 = DISCS[i + 3], R = Math.max(r0 + 1, DISCS[i + 2] + wave); if (dist >= R + P.WIDE) continue;
      const lv = levelOf(c, i), g = Math.min(P.WIDE, Math.max(P.EDGE, Math.abs(lv - nh) * P.PER)); if (dist >= R + g) continue;
      const t = dist <= R ? 1 : 1 - sm(0, g, dist - R), q = Math.min(1, (R + g - dist) / (R + g - r0)), w = q * q * q / (1.0001 - q);
      sw += w; sl += w * lv; if (t > T) T = t; if (dist <= r0) hard = 1; if (dist - r0 < rim) rim = dist - r0;
    }
    if (sw > 0) {
      const lv = sl / sw, tg = T * (hard ? 1 : sm(0.2, 0.3, ne)) * (1 - drop(c.seed, x, y, rim)); // hors des murs, le sol redescend vers la rive d'un lac, de la mer ou du fleuve
      h += (lv - h) * tg * 0.97; l += (lv - P.QUAY - l) * (ne < 0.2 ? hard : tg); keep = 1 - tg; flat = hard === 1 && tg > 0.97; // lac et mer restent à leur niveau ; bassin, bief et rivière suivent le replat
    }
  }
  S.h = h; S.l = l; S.wet = wet; S.keep = keep; S.flat = flat; S.rim = rim; return S;
}
// Eau la plus proche de (x, y) à R cases au plus (rivière, lac, mer, mare) : distance en cases et niveau ; d'abord une case sur deux.
const NEAR = { d: 99, l: 0 }, isWet = (c, x, y) => natural(c.seed, x, y).w || (getCell(c, x, y) & 15) === 4;
function shore(c, x, y, R) {
  let far = 1, bx = 0, by = 0, bd = 99; NEAR.d = 99;
  for (let j = -R; j <= R && far; j += 2) for (let i = -R; i <= R && far; i += 2) if (isWet(c, x + i, y + j)) far = 0;
  if (far) return NEAR;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < bd && d <= R && isWet(c, x + i, y + j)) { bd = d; bx = x + i; by = y + j; } }
  if (bd < 99) { NEAR.d = bd; NEAR.l = bare(c, bx, by).l; } return NEAR;
}
const SHORE = Object.freeze({ low: 0.7, up: 1, see: 7 }); // la chaussée au ras de l'eau : 0,7 m au-dessus, puis 1 m de plus par case d'écart ; vue à 7 cases
const GUARD = [[0, 0.35, 0.75, 1], [0, 0.65, 0.9, 1]]; // part du terrassement à 0, 1, 2 cases d'une maison, d'une cour ou d'un mur de bourg : talus, chaussée ; un champ suit le talus
function guard(x, y, on) { for (let d = 0; d <= 2; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i += Math.abs(j) === d || !d ? 1 : 2 * d) { const c = cellAt(x + i, y + j); if ((c >= TC.YARD && c <= TC.WALL) || c >= TC.PLAZA) return GUARD[on][d]; } return 1; }
const nude = (c) => Object.assign((i, j) => bare(c, i, j), { cap: (i, j, half) => { const s = shore(c, i, j, SHORE.see); return s.d < 99 ? s.l + SHORE.low + SHORE.up * Math.max(0, s.d - half) : 1e9; } }); // ce que road_bed.js lit du pays
function laid(c, x, y) { // relief naturel, replats, chemins terrassés ; objet réutilisé
  let { h, l, wet, keep, rim } = bare(c, x, y), calm = 1;
  if (!wet && rim > 0) { // la route est terrassée (road_bed.js) ; l'eau garde son niveau, l'enceinte et ce qui est bâti au faubourg aussi
    const R = c.rel, b = bedAt(R.bed || (R.bed = bedAt.memo()), x, y, R.nu || (R.nu = nude(c)), h);
    if (b) {
      const on = b.t > 0.999, f = b.t * sm(0, 2.5, rim) * guard(x, y, on ? 1 : 0); let d = (b.h - h) * f; // on : sur la chaussée, tout d'une pièce
      if (d > 0.4 && !on) { const s = shore(c, x, y, 5); if (s.d < 99) d = Math.max(Math.min(d, 0.4), Math.min(d, s.l + SHORE.low + SHORE.up * (s.d - 1) - h)); } h += d; calm = 1 - f * 0.8;
    }
  }
  Y.h = h; Y.l = l; Y.wet = wet; Y.keep = keep; Y.calm = calm; Y.rim = rim; return Y;
}
// Hors des murs, au flanc d'un coteau, chaque bâtiment a sa plate-forme, entre le niveau de son seuil et le sien (autant de déblai que de remblai) : le terrain se taille autour de lui, il ne penche pas dedans.
function pad(c, x, y, h) {
  let sw = 0, sl = 0, v = 0; const M = c.rel.pad || (c.rel.pad = new Map());
  for (const l of LOTS.get(DK(x >> 5, y >> 5)) || []) {
    const d = Math.hypot(x - l.x, y - l.y); if (d >= P.APRON) continue;
    let q = M.get(l); if (q === undefined) { let f = laid(c, Math.round(l.x), Math.round(l.y)); q = f.wet ? NaN : f.h; f = laid(c, Math.round(l.x + Math.sin(l.rot) * 2), Math.round(l.y + Math.cos(l.rot) * 2)); if (!f.wet) q = (q + f.h) / 2; M.set(l, q); }
    if (q !== q) continue; const t = 1 - sm(2.3, P.APRON, d), w = t / (1.001 - t) / (0.3 + d) ** 4; sw += w; sl += w * q; if (t > v) v = t;
  }
  return sw ? h + (sl / sw - h) * v : h;
}
function raw(c, x, y) { // sol et niveau d'eau d'une case avant les règles de voisinage : le pays, les plates-formes, le grain du sol
  const a = chunkOf(c, x, y), k = (y - a.oy) * CS + (x - a.ox);
  if (a.H[k] === a.H[k]) return a;
  let { h, l, wet, keep, calm, rim } = laid(c, x, y); if (!wet && rim > 0 && cellAt(x, y) < TC.ROAD) { const g = pad(c, x, y, h); if (g !== h) { h = g; calm *= 0.4; } }
  const u = hash2D(x, y, c.seed ^ 0x2e11ef) / 4294967296 + hash2D(x >> 1, y >> 1, c.seed ^ 0x51ab) / 4294967296 - 1;
  a.H[k] = h + u * P.MICRO * keep * calm; a.L[k] = l; const b = wet ? bridgeAt(x, y) : null; a.F[k] = wet && (b ? !b.quay : keep > 0.5) ? 1 : 0; // grain du sol : ± 0,2 m hors des replats ; F : eau naturelle qu'un ouvrage enjambe (plan des ponts ; ailleurs, un pont bâti hors d'un replat), sinon quai plein
  return a;
}

// Hauteur de marche sur un pont du plan : droite d'une rive à l'autre, en léger dos d'âne, jamais plus bas que lo (l'eau + DECK).
const E = {}, Q = { s: 0, d: 0 };
function deckAt(c, x, y, lo) {
  const b = bridgeAt(x, y); if (!b || !b.line) return lo;
  bridgeAt.along(b, x, y, Q); return line(c, b, Q.s, lo);
}
function far(c, b, h0) { // une seule rive connue : l'autre bout descend au sol sec qui le prolonge (sinon tout le tablier garde la hauteur du remblai de la première rive, et fait une marche au bout) ; une jetée reste de niveau
  const ux = b.x1 - b.x0, uy = b.y1 - b.y0; let best = 0, h = h0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = b.x1 + i, y = b.y1 + j, d = i * ux + j * uy; if (d > best && !natural(c.seed, x, y).w && !bridgeAt(x, y)) { best = d; h = reliefCell(c, x, y, E).walk; } }
  return h;
}
function line(c, b, s, lo) { // s : 0 à la première rive, 1 à l'autre
  const M = c.rel.br || (c.rel.br = new Map()); let h = M.get(b.id);
  if (!h) { M.set(b.id, h = [lo, lo]); h[0] = reliefCell(c, b.x0, b.y0, E).walk; h[1] = b.end ? far(c, b, h[0]) : reliefCell(c, b.x1, b.y1, E).walk; }
  s = Math.max(0, Math.min(1, s)); return Math.max(lo, h[0] + (h[1] - h[0]) * s + b.arch * 4 * s * (1 - s));
}
reliefCell.bare = (grid, x, y, o = {}) => { if (!grid.rel) reliefCell(grid, x, y, E); const b = bare(grid, x, y), dry = !b.wet && b.rim > 0 && cellAt(x, y) < TC.ROAD; o.wet = b.wet; o.keep = b.keep; o.h = b.h; if (dry) o.h = pad(grid, x, y, o.h); return o; }; // le sol nu d'une case, plates-formes comprises, sans chaussée ni grain (mesures, tests)
reliefCell.deck = (grid, b, s, water) => { if (!grid.rel) reliefCell(grid, b.x0, b.y0, E); return line(grid, b, s, water + P.DECK); }; // le tablier vu du rendu (gfx_bridge_kit.js)

// Une case : out.walk = là où l'on marche (sol, glace ou tablier), out.ground = sol nu (lit sous l'eau, sous un pont), out.water = niveau de l'eau ou NaN.
export function reliefCell(grid, x, y, out = {}) { // une berge domine toujours l'eau voisine, une route rejoint son pont
  if (x < -1024) { out.walk = out.ground = grid.ug ? grid.ug.floor(x, y) : 4; out.water = NaN; return out; } // au fond d'une mine (mine_map.js)
  const a = raw(grid, x, y), k = (y - a.oy) * CS + (x - a.ox), v = getCell(grid, x, y);
  if (a.W[k] !== a.W[k] || a.V[k] !== v) { // V : la case telle qu'on l'a lue ; une case éditée (pont posé, mare comblée) se relit
    a.V[k] = v; const surf = v & 15, h = a.H[k], l = a.L[k], span = surf === 2 && ((v >> 10) & 3) === 3 && a.F[k] === 1; // route sur l'eau = pont ; dans un bourg : quai plein
    const gp = grid.seed === hf.seed && !getCell.fell(grid, x, y) ? bridgeAt.grand(x, y) : null, far4 = gp && Math.abs(x - gp.x0) === 4;
    if (gp && (!far4 || natural(grid.seed, x, y).e < 0.15)) { // Grand Pont : tablier, parapets et chaussée surélevée d'une seule ligne ; l'eau au ras du parapet le porte aussi, sinon son bord s'affaisserait au lissage
      const w = natural(grid.seed, x, y).w; a.W[k] = line(grid, gp, (y - gp.y0) / (gp.y1 - gp.y0), w ? l + P.DECK : -1e9); a.G[k] = w ? (h < l ? Math.min(h, l - 0.12) : l - P.BED) : a.W[k] - (Math.abs(x - gp.x0) < 3 && Math.abs(y - gp.y0) >= gp.bank - 1 ? 0.6 + Math.max(0, a.W[k]) * 0.07 : 0); if (!w) a.L[k] = NaN; // au sec : pas d'eau à lire ; sous le dallage la terre reste en retrait : lissée au bord de la falaise, elle le percerait
    } else if (surf === 4 || span) { a.G[k] = h < l ? Math.min(h, l - 0.12) : l - P.BED; a.W[k] = span ? deckAt(grid, x, y, l + P.DECK) : l; }
    else {
      let lo = -1e9; const road = surf === 2 || surf === 9;
      for (let j = 0; j < 9; j++) {
        if (j === 4) continue;
        const nx = x + (j % 3) - 1, ny = y + ((j / 3) | 0) - 1, nv = getCell(grid, nx, ny), ns = nv & 15, nr = ns === 2 && ((nv >> 10) & 3) === 3;
        if (ns !== 4 && !nr) continue;
        const b = raw(grid, nx, ny), q = (ny - b.oy) * CS + (nx - b.ox), nb = nr && b.F[q] === 1; if (nr && !nb) continue;
        const nl = b.L[q] + (nb && road ? P.DECK - 0.05 : P.BANK); if (nl > lo) lo = nl;
      }
      a.G[k] = a.W[k] = Math.max(h, lo);
    }
  }
  out.walk = a.W[k]; out.ground = a.G[k]; out.water = a.W[k] > a.G[k] ? a.L[k] : NaN;
  return out;
}

const C = {}, walk = (grid, x, y) => reliefCell(grid, x, y, C).walk;
export const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); // Catmull-Rom

// Hauteur du sol (m) là où l'on marche, en un point quelconque (x, y en cases, décimales admises) : surface lisse, sans marche.
export function heightAt(grid, x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  if (fx === 0 && fy === 0) return walk(grid, ix, iy);
  let r0 = 0, r1 = 0, r2 = 0, r3 = 0;
  for (let j = 0; j < 4; j++) {
    const yy = iy + j - 1, r = cubic(walk(grid, ix - 1, yy), walk(grid, ix, yy), walk(grid, ix + 1, yy), walk(grid, ix + 2, yy), fx);
    if (j === 0) r0 = r; else if (j === 1) r1 = r; else if (j === 2) r2 = r; else r3 = r;
  }
  return cubic(r0, r1, r2, r3, fy);
}
heightAt.reset = (grid) => { grid.rel = null; }; // la grille a changé d'eau ou de pont (édition) : le relief se recalcule à la demande
// Pente (m de dénivelé par m parcouru : 0 plat, 0,3 raide, 1 = 45°). out reçoit dx, dy (sens de la montée, en cases) et deg.
export function slopeAt(grid, x, y, out) {
  const gx = (heightAt(grid, x + 0.5, y) - heightAt(grid, x - 0.5, y)) / P.CELL_M, gy = (heightAt(grid, x, y + 0.5) - heightAt(grid, x, y - 0.5)) / P.CELL_M, s = Math.hypot(gx, gy);
  if (out) { out.dx = s > 1e-6 ? gx / s : 0; out.dy = s > 1e-6 ? gy / s : 0; out.deg = Math.atan(s) * 57.29578; out.slope = s; }
  return s;
}
// Dénivelé (m) entre deux cases voisines : > 0 on monte. Pour le coût d'un pas, l'effort d'un attelage, la prise d'un grimpeur.
slopeAt.rise = (grid, x0, y0, x1, y1) => walk(grid, x1, y1) - walk(grid, x0, y0);
