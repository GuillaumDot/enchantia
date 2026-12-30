// www/src/settle_land.js — Lire le terrain avant de bâtir (pur : land.js + settle_grid.js). Les bourgs ne sont plus posés sur
// une carte vierge : chaque motif (champ, verger, pâture, coupe de bois, mine, mare, port, guet, cimetière…) demande au pays
// ce qu'il lui faut et prend la meilleure place libre. Une forge va vers le minerai, un bûcheron en lisière, un moulin vers
// l'eau, un cimetière au sec sur une butte, un champ sur le plat. Tout dépend de la graine du monde (hf.seed) : deux parties
// ne donnent jamais le même pays, donc jamais les mêmes bourgs.
//   probe(x, y)            sonde d'une case : { e, f, m, t, b, wet (0 sec, 1 rivière, 2 lac ou mer, 3 mare de marais), big (chenal du
//                          Fleuve commun), z, sea } (sans la pente :
//                          le dénivelé d'une couronne, hi - lo, en tient lieu)
//   wetAt(x, y)            eau naturelle sur la case (rapide : élévation seule)
//   bank(x, y)             cases jusqu'à la berge du Fleuve commun (0 et moins : dans son lit ; 1e9 : loin) : rien ne se bâtit dedans
//   around(x, y, r0, r1)   bilan d'une couronne (le fleuve y compte comme rivière et comme grande eau : un port s'y plaît) : { n, wet, river, lake, forest, rock, bog, meadow, flat, e, f }
//   fit(kind, x, y, R)     note d'une place pour un motif (plus haut = mieux ; -99 : impossible)
//   bestSpot(kind, cands)  meilleure place parmi des candidats [{ x, y, … }] (note + part de hasard de la graine)
import { landAt, elev, LAND, zoneRaw } from './land.js';
import { fleuveAt } from './fleuve.js';
import { hf, put } from './settle_grid.js';

// Ce qui a été sondé, par blocs de 16 × 16 cases : C les sondes complètes, W l'eau (1 à sec, 2 mouillée). Le tracé relit ses sondes un million de fois.
let SEED = hf.seed, C = new Map(), W = new Map(), CK = -1, CB = null, WK = -1, WB = null, SN = 0;
const S = {}, forget = () => { C = new Map(); W = new Map(); CK = WK = -1; SN = 0; };
const seen = (x, y) => { const k = ((y >> 4) + 512) * 1024 + (x >> 4) + 512; if (k !== CK) { CB = C.get(k); if (!CB) C.set(k, CB = new Array(256).fill(null)); CK = k; } return CB[(y & 15) << 4 | (x & 15)]; };
const damp = (x, y) => { const k = ((y >> 4) + 512) * 1024 + (x >> 4) + 512; if (k !== WK) { WB = W.get(k); if (!WB) W.set(k, WB = new Uint8Array(256)); WK = k; } return WB[(y & 15) << 4 | (x & 15)]; };
const WOODS = (b) => b === LAND.PINEWOOD || b === LAND.DEEPWOOD || b === LAND.BIRCH;
const OPEN = (b) => b === LAND.MEADOW || b === LAND.BIRCH || b === LAND.HEATH;

export function probe(x, y) {
  x = Math.round(x); y = Math.round(y);
  let p = seen(x, y); if (p) return p; const B0 = CB;
  const o = landAt(SEED, x, y, S, 0, true), pool = (o.b === LAND.MARSH && o.r < 0.24) || (o.b === LAND.BOG && o.r < 0.36);
  p = { e: o.e, f: o.f, m: o.m, t: o.t, b: o.b, wet: o.e < 0.2 ? 2 : o.rv ? 1 : pool ? 3 : 0, big: o.rv === 2, z: o.z, sea: o.sea };
  B0[(y & 15) << 4 | (x & 15)] = p; damp(x, y); WB[(y & 15) << 4 | (x & 15)] = p.wet === 1 || p.wet === 2 ? 2 : 1; SN++; return p;
}
probe.use = (seed) => { const old = SEED; if ((seed >>> 0) !== SEED) { SEED = seed >>> 0; forget(); } return old; }; // autre graine (essais) ; rend l'ancienne
probe.done = forget; // fin du tracé : les sondes ne servent plus
probe.n = () => SN;
probe.raw = (x, y) => zoneRaw(SEED, x, y); // coordonnée de zone (1 au centre … 5,3 au rivage)
probe.zone = (x, y, cur = 0) => { const z = Math.min(5.49, zoneRaw(SEED, x, y)); return cur && Math.abs(z - cur) < 0.7 ? cur : Math.round(z); }; // zone 1 à 5 d'un lieu, la règle du héros (biome.zoneAt) : cur, sa région promise, vaut dans la bande frontière

export function wetAt(x, y) { // lac, mer ou rivière sous la case (les mares de marais s'assèchent sous un lieu habité)
  x = Math.round(x); y = Math.round(y);
  const v = damp(x, y); if (v) return v === 2;
  const B0 = WB, g = elev.at(SEED, x, y), w = g.e < 0.2 || g.rv; B0[(y & 15) << 4 | (x & 15)] = w ? 2 : 1; SN++;
  return !!w;
}

const FV = {};
export function bank(x, y) { const f = fleuveAt(SEED, x, y, FV); return f.d - f.w; }
bank.clear = (x, y, r, gap) => fleuveAt(SEED, x, y, FV).d > r + gap + 6; // aucune case à r de (x, y) n'est à moins de gap de la berge (demi-lit : 6 au plus) : une lecture au lieu d'une par case
bank.side = (x, y) => fleuveAt(SEED, x, y, FV).s; // la rive : 1 ou -1 (0 : loin du fleuve)
bank.off = (x, y, s, m) => { // le point de la rive s à m cases de l'eau, en face de (x, y)
  for (let i = 0; i < 3; i++) { const g = (a, b) => { const f = fleuveAt(SEED, a, b, FV); return f.d * f.s * s; }, d = g(x, y), dx = g(x + 0.5, y) - g(x - 0.5, y), dy = g(x, y + 0.5) - g(x, y - 0.5), l = Math.hypot(dx, dy) || 1, k = fleuveAt(SEED, x, y, FV).w + m - d; if (!(Math.abs(k) < 60)) break; x += dx / l * k; y += dy / l * k; }
  return [x, y];
};
put.bed = (x, y) => { const f = fleuveAt(hf.seed, x, y, FV); return f.d < f.w; };
if (landAt.gen() > 1) put.brook = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (wetAt(x + i, y + j)) return true; return false; };

const A = { n: 0, wet: 0, river: 0, lake: 0, forest: 0, rock: 0, bog: 0, meadow: 0, flat: 0, e: 0, f: 0, lo: 1, hi: 0 };
const STAR = new Map(); // directions des sondes d'une couronne (cos et sin des n sondes du cercle j), calculées une fois : on sonde des milliers de lieux
function star(n, j) {
  const k = j * 128 + n; let L = STAR.get(k); if (L) return L;
  L = new Float64Array(n * 2); for (let i = 0; i < n; i++) { const a = (i + j * 0.5) * 6.2832 / n; L[i * 2] = Math.cos(a); L[i * 2 + 1] = Math.sin(a); }
  STAR.set(k, L); return L;
}
export function around(x, y, r0, r1, out = A, g = 1, cap = 99) { // couronne r0..r1 sondée en étoile : ce que le lieu a à sa porte (g : maille des sondes, cap : sondes par cercle)
  let N = 0, wet = 0, river = 0, lake = 0, forest = 0, rock = 0, bog = 0, meadow = 0, flat = 0, e = 0, f = 0, lo = 1, hi = 0;
  const rings = Math.max(1, Math.round((r1 - r0) / 4));
  for (let j = 0; j <= rings; j++) {
    const r = r0 + (r1 - r0) * j / rings, n = Math.min(cap, Math.max(6, Math.round(r * 1.7))), T = star(n, j);
    for (let i = 0; i < n; i++) {
      const X = Math.round((x + T[i * 2] * r) / g) * g, Y = Math.round((y + T[i * 2 + 1] * r) / g) * g, p = seen(X, Y) || probe(X, Y), b = p.b;
      N++; e += p.e; f += p.f; if (p.e < lo) lo = p.e; if (p.e > hi) hi = p.e;
      if (p.wet === 1) { river++; if (p.big) lake++; } else if (p.wet === 2) lake++;
      if (p.wet === 1 || p.wet === 2) { wet++; continue; }
      if (WOODS(b) && p.f > 0.42) forest++;
      if (b === LAND.HIGHLAND || b === LAND.ALPINE || p.e > 0.7) rock++;
      if (b === LAND.MARSH || b === LAND.BOG) bog++;
      if (OPEN(b)) meadow++;
      if (b !== LAND.BOG && b !== LAND.ALPINE && b !== LAND.HIGHLAND) flat++;
    }
  }
  out.n = N; out.wet = wet; out.river = river; out.lake = lake; out.forest = forest; out.rock = rock; out.bog = bog; out.meadow = meadow; out.flat = flat; out.e = e / N; out.f = f / N; out.lo = lo; out.hi = hi;
  return out;
}

// Note d'une place (x, y, rayon R) pour un motif. Tous veulent un sol sans eau sous eux, sauf ceux qui la cherchent.
const B = {};
export function fit(kind, x, y, R) {
  const c = probe(x, y), a = around(x, y, Math.max(1.5, R * 0.6), R + 0.5, B, 2, 10), dry = 1 - a.wet / a.n, span = a.hi - a.lo;
  if (c.sea) return -99;
  switch (kind) {
    case 'water': { // mare, étang : au creux, là où l'eau affleure déjà (bord de rivière, marais), mais creusé dans la terre ferme
      const o = around(x, y, R + 1, R + 5, B, 2, 12); return Math.min(0.4, o.wet / o.n) * 6 + (1 - c.e) * 2.5 + (o.bog / o.n) * 1.5 - span * 8 - (c.e > 0.6 ? 2 : 0) - (1 - dry) * 8 - (c.wet === 1 || c.wet === 2 ? 4 : 0);
    }
    case 'shore': { // port : le bassin creusé dans la berge, la grande eau juste derrière ; à défaut, un creux
      const o = around(x, y, R + 2, R + 8, B, 2, 12); return Math.min(0.5, o.wet / o.n) * 10 + (1 - c.e) * 2 - span * 8 - (1 - dry) * 10 - (c.wet === 1 || c.wet === 2 ? 5 : 0);
    }
    case 'field': // champ : plat, sec, terre grasse (ni roche, ni tourbe, ni sable)
      return dry * 3 - (dry < 1 ? 3 : 0) - span * 30 + (OPEN(c.b) ? 1.2 : c.b === LAND.MARSH ? 0.3 : c.b === LAND.SHORE || c.b === LAND.HIGHLAND ? -0.8 : 0) + (1 - Math.abs(c.m - 0.5) * 2) * 1.2 - (c.e > 0.72 ? 2 : 0);
    case 'orchard': // verger : versant doux, tiède et abrité
      return dry * 3 - (dry < 1 ? 3 : 0) - span * 12 + c.t * 2.4 + (OPEN(c.b) ? 1 : 0) - (c.e > 0.7 ? 2 : 0) - (c.b === LAND.BOG ? 2 : 0);
    case 'pasture': { // pâture : herbe, de l'eau pas loin pour les bêtes
      const o = around(x, y, R + 1, R + 7, B, 2, 12); return dry * 3 - (dry < 1 ? 2 : 0) - span * 10 + (OPEN(c.b) ? 1.5 : c.b === LAND.HIGHLAND ? 0.6 : 0) + Math.min(1, o.wet / 3) * 1.6 + (o.meadow / o.n) * 1.5;
    }
    case 'wood': { // coupe de bois, cabane de bûcheron : en lisière, la forêt juste derrière
      const o = around(x, y, R + 1, R + 8, B, 2, 12); return dry * 2 - (dry < 1 ? 2 : 0) + (o.forest / o.n) * 5 + o.f * 2 - span * 6;
    }
    case 'rock': { // mine, carrière : là où la roche affleure (pente, hauteur, filons)
      const o = around(x, y, R + 1, R + 6, B, 2, 12); return dry * 2 - (dry < 1 ? 2 : 0) + (o.rock / o.n) * 4 + c.e * 3 + span * 8 + (o.hi - c.e) * 6;
    }
    case 'high': { // guet, chapelle, cimetière, moulin à vent : un point qui domine, au sec
      const o = around(x, y, R + 2, R + 9, B, 2, 12); return dry * 3 - (dry < 1 ? 3 : 0) + Math.max(-1, Math.min(2, (c.e - o.e) * 30)) * 1.6 - span * 8 - (o.wet / o.n) * 2;
    }
    default: return dry * 3 - (dry < 1 ? 3 : 0) - span * 16; // maison, cour : du plat et du sec
  }
}

// Meilleure place parmi des candidats : note du terrain + malus propre au candidat (c.pen) + hasard de la graine (±0,6).
export function bestSpot(kind, cands, R, salt = 0) {
  let best = null, bs = -1e9;
  for (const c of cands) {
    const sc = fit(kind, c.x, c.y, R) - (c.pen || 0) + (hf(c.x, c.y, 0x5107 + salt) - 0.5) * 1.2;
    if (sc > bs) { bs = sc; best = c; }
  }
  if (best) best.fit = bs;
  return bs > -50 ? best : null;
}

// Direction (angle) où une ressource est la plus présente autour d'un point : 'wet', 'forest', 'rock', 'meadow' ; null si absente.
export function toward(x, y, r0, r1, what) {
  let bx = 0, by = 0, n = 0;
  for (let i = 0; i < 16; i++) {
    const a = i * 0.3927, o = around(x + Math.cos(a) * (r0 + r1) / 2, y + Math.sin(a) * (r0 + r1) / 2, 0, (r1 - r0) / 2, B, 2, 8), v = o[what] / o.n;
    bx += Math.cos(a) * v; by += Math.sin(a) * v; n += v;
  }
  return n > 0.35 && Math.hypot(bx, by) > 0.08 ? Math.atan2(by, bx) : null;
}
