// www/src/relief_flats.js — Le pays nu et ses replats (pur, lu par relief.js) : le sol naturel d'une case, la liste des emprises planes (bourgs,
// motifs à l'écart, lieux), l'altitude de chacune, et les bâtiments rangés par dalle.
//   GROUND                       réglages du relief (exportés aussi sous RELIEF par relief.js)
//   natural(seed, x, y, o)       sol, niveau d'eau, eau naturelle et élévation d'une case, sans bourg ni chemin
//   DISCS, flatsAt(x, y)         les replats [x, y, rayon, emprise] à la file ; indices de ceux qui peuvent toucher la case
//   levelOf(c, i)                altitude du replat i dans le monde de la grille c, rangée dans c.rel.lv
//   lotsAt(x, y), lotsAt.off     bâtiments de la dalle ; distance de la case au plus proche, bornée
import { sampleBiome } from './biome.js';
import { LOCATIONS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { lift } from './landform.js';

// MACRO, FINE, PEAK : mètres par unité d'élévation ; BANK : berge au-dessus de l'eau ; BED : lit sous l'eau ; DECK : tablier d'un pont
// au-dessus de l'eau ; QUAY : sol d'un bourg au-dessus de son eau ; EDGE, WIDE, PER : talus autour d'un replat, en cases : au moins,
// au plus, et par mètre de dénivelé (la pente reste celle d'un coteau) ; WAVE : son bord ondule de part et d'autre du cercle ; SLOPE, BROOK : du talus vers le fleuve, vers un cours d'eau ; APRON : plate-forme d'une maison, talus compris.
export const GROUND = Object.freeze({ MACRO: 11, FINE: 4, PEAK: 34, STEP: 1.1, MICRO: 0.2, BANK: 0.04, BED: 0.45, DECK: 0.45, QUAY: 0.45, EDGE: 6, WIDE: 16, PER: 1.9, WAVE: 4, SLOPE: 8, BROOK: 6, APRON: 5.5, CELL_M: 2 });
const P = GROUND, sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// Replats : disques [x, y, rayon, emprise] des bourgs entiers, des lieux de regroupement et des lieux isolés (mêmes disques que les
// clairières de biome.js), rangés par dalles de 32 cases. L'emprise (murs, maisons) est toujours plane ; autour, le replat se
// raccorde au pays par un talus, ou par une rampe au replat voisin. Un lieu pris dans un bourg n'a pas de replat à lui.
// Le niveau d'un replat dépend de la graine : calculé à la première lecture, par monde.
export const DISCS = [];
const SAME = new Map(), OWN = new Map(), MOUTH = new Map(), IDX = new Map(), LOTS = new Map(), DK = (x, y) => (x + 64) * 256 + (y + 64);
function disc(x, y, r, r0, own = 0) { // own : motif hors les murs, qui garde son replat s'il déborde de l'emprise plane du bourg (talus)
  for (let j = 0; j < DISCS.length; j += 4) if (DISCS[j + 2] >= r && Math.hypot(x - DISCS[j], y - DISCS[j + 1]) < (own ? DISCS[j + 3] - r0 : DISCS[j + 2])) return; // déjà sur le replat d'un plus grand
  const i = DISCS.length, m = r + P.WAVE + P.WIDE + 1; for (let j = 0; j < i && !SAME.has(i); j += 4) if (Math.hypot(x - DISCS[j], y - DISCS[j + 1]) < r0 + DISCS[j + 3]) SAME.set(i, j);
  DISCS.push(x, y, r, r0);
  for (let ty = (y - m) >> 5; ty <= (y + m) >> 5; ty++) for (let tx = (x - m) >> 5; tx <= (x + m) >> 5; tx++) { const k = DK(tx, ty); (IDX.get(k) || IDX.set(k, []).get(k)).push(i); }
}
for (const t of [...SETTLEMENTS].sort((a, b) => (b.r | 0) - (a.r | 0))) disc(t.x, t.y, t.r ? t.r + (t.flat ?? 7) : 6, t.r || 3);
const BIG = DISCS.length; // les bourgs d'abord. MOUTH : bassin de port ouvert sur le Fleuve -> la case du lit où son chenal débouche ; OWN : motif -> son bourg ; SAME : emprises qui se touchent
for (const t of SETTLEMENTS) for (const f of t.flats || []) { // motifs à l'écart qui veulent un sol de niveau (settle_feat.js, settle_kits.js)
  const i = DISCS.length; disc(f[0], f[1], f[2], f[3], 1); if (DISCS.length === i) continue;
  if (f[4]) MOUTH.set(i, f[4]); for (let j = 0; j < BIG; j += 4) if (DISCS[j] === t.x && DISCS[j + 1] === t.y) OWN.set(i, j);
}
for (const t of SITES) disc(t.x, t.y, (t.wide || t.r) + 4, t.wide || t.r); // wide : une grande salle bâtie à côté (settle_halls.js)
for (const t of OUTER.places) if (t.kind !== 'bridge' && t.kind !== 'runes' && t.kind !== 'quay') disc(t.x, t.y, t.pit ? 6 : t.r + 4, t.pit ? 3 : t.r); // parvis du Grand Pont, citadelle
for (const l of LOCATIONS) disc(l.x, l.y, 6, 3);

const N = { h: 0, l: 0, w: 0, e: 0 }; // sol naturel, niveau de l'eau si la case est en eau, eau naturelle (rivière, lac, mer), élévation ; objet réutilisé
export function natural(seed, x, y, o = N) {
  const g = sampleBiome.elev(seed, x, y), e = g.e, lo = g.lo, m = Math.max(0, lo - 0.2), k = sm(0.2, 0.3, e);
  const ef = lo + (e - lo) * (1 - g.bank * 0.85); // plaine d'inondation : les bosses s'effacent en approchant de la rivière
  const pk = Math.max(0, lo - 0.6), q = lo * 9, st = (sm(0.3, 0.7, q - Math.floor(q)) - (q - Math.floor(q))) * P.STEP * sm(0.52, 0.7, lo); // escarpements d'altitude : la pente se concentre en ressauts
  const big = (P.MACRO * m + P.PEAK * pk * pk + st) * k;
  o.e = e; o.w = g.rv || e < 0.2 ? 1 : 0; o.h = P.FINE * (ef - 0.2) + big + (o.w ? 0 : lift(seed, x, y)); // butte, crête de frontière, cratère (landform.js)
  o.l = o.w ? Math.max(0, big + P.FINE * m * k - 0.1) : o.h - 0.1; // rivière, lac, mer ; sinon mare ou bassin dans sa cuvette
  return o;
}

const high = (g) => { const m = Math.max(0, g.lo - 0.2), pk = Math.max(0, g.lo - 0.6); return ((P.MACRO + P.FINE) * m + P.PEAK * pk * pk) * sm(0.2, 0.3, g.e); }; // le pays sans ses petites ondulations
const V = {}, gap = (i, j) => Math.hypot(DISCS[i] - DISCS[j], DISCS[i + 1] - DISCS[j + 1]) - DISCS[i + 3] - DISCS[j + 3];
function tied(c, i) { // deux emprises qui se touchent : un seul niveau, à mi-hauteur entre les bourgs qu'elle joint
  let a = levelOf(c, SAME.get(i)), b = a; for (let k = 0; k < Math.min(BIG, i); k += 4) if (gap(i, k) < 4) { const u = levelOf(c, k); a = Math.min(a, u); b = Math.max(b, u); }
  return (a + b) / 2;
}
function shoreCap(c, i) { // un bourg au bord de l'eau s'assied à sa hauteur, au lieu de la surplomber d'un mur : le plus haut qu'il puisse être
  const x = DISCS[i], y = DISCS[i + 1], r = DISCS[i + 3]; let cap = 1e9;
  for (const [j, f] of MOUTH) if (Math.hypot(DISCS[j] - x, DISCS[j + 1] - y) < r + 14) cap = natural(c.seed, f[0], f[1], V).l + 1.5;
  for (let k = 0; k < 96; k++) for (let d = 0; d < 7.5; d += 1.5) { const a = k * 0.06545, w = natural(c.seed, Math.round(x + Math.cos(a) * (r + d)), Math.round(y + Math.sin(a) * (r + d)), V); if (w.w) cap = Math.min(cap, w.l + 0.6 + d * 0.9); } // assez serré pour voir un ruisseau de deux cases
  return cap;
}
export function levelOf(c, i) { // altitude du replat i : la moyenne du pays qu'il remplace (autant de déblai que de remblai : ni table ni cuvette), jamais plus bas qu'un quai
  const lv = c.rel.lv[i >> 2], q = MOUTH.get(i); if (lv === lv) return lv;
  if (q) return (c.rel.lv[i >> 2] = natural(c.seed, q[0], q[1], V).l + P.QUAY); if (SAME.has(i)) return (c.rel.lv[i >> 2] = tied(c, i));
  const x = DISCS[i], y = DISCS[i + 1], r = DISCS[i + 2], o = OWN.get(i); let s = high(sampleBiome.elev(c.seed, x, y)) * 2, n = 2;
  for (let k = 0; k < 16; k++) { const a = k * 0.3927, d = k & 1 ? r + 2 : r * 0.55; s += high(sampleBiome.elev(c.seed, Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d))); n++; }
  let v = s / n + lift(c.seed, x, y); if (i < BIG) v = Math.min(v, Math.max(shoreCap(c, i), v - 4)); if (o !== undefined) v = Math.min(v, levelOf(c, o) + 0.3 + 0.45 * Math.max(0, gap(i, o))); // un port, un étang, un verger suit son bourg
  return (c.rel.lv[i >> 2] = Math.max(P.QUAY + 0.15, v));
}

// Bâtiments par dalle de 32 cases : chacun garde son sol de niveau, même entre les murs et l'eau.
for (const t of SETTLEMENTS) for (const l of [...t.lots, ...(t.works || []), ...(t.farms || []).map((f) => f.house).filter(Boolean)]) for (let ty = (l.y - 11) >> 5; ty <= (l.y + 11) >> 5; ty++) for (let tx = (l.x - 11) >> 5; tx <= (l.x + 11) >> 5; tx++) { const k = DK(tx, ty); (LOTS.get(k) || LOTS.set(k, []).get(k)).push(l); }
const NONE = []; export const flatsAt = (x, y) => IDX.get(DK(x >> 5, y >> 5)), lotsAt = (x, y) => LOTS.get(DK(x >> 5, y >> 5)) || NONE;
lotsAt.off = (x, y, e) => { for (const l of lotsAt(x, y)) e = Math.min(e, Math.hypot(x - l.x, y - l.y) - 3); return e; };
