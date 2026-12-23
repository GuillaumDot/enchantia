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

let SEED = hf.seed, C = new Map(), W = new Map();
const K = (x, y) => (x + 4096) * 8192 + (y + 4096), S = {};
const WOODS = (b) => b === LAND.PINEWOOD || b === LAND.DEEPWOOD || b === LAND.BIRCH;
const OPEN = (b) => b === LAND.MEADOW || b === LAND.BIRCH || b === LAND.HEATH;

export function probe(x, y) {
  x = Math.round(x); y = Math.round(y);
  const k = K(x, y); let p = C.get(k);
  if (p) return p;
  const o = landAt(SEED, x, y, S, 0, true), pool = (o.b === LAND.MARSH && o.r < 0.24) || (o.b === LAND.BOG && o.r < 0.36);
  p = { e: o.e, f: o.f, m: o.m, t: o.t, b: o.b, wet: o.e < 0.2 ? 2 : o.rv ? 1 : pool ? 3 : 0, big: o.rv === 2, z: o.z, sea: o.sea };
  C.set(k, p); return p;
}
probe.use = (seed) => { const old = SEED; if ((seed >>> 0) !== SEED) { SEED = seed >>> 0; C = new Map(); W = new Map(); } return old; }; // autre graine (essais) ; rend l'ancienne
probe.done = () => { C = new Map(); W = new Map(); }; // fin du tracé : les sondes ne servent plus
probe.n = () => C.size + W.size;
probe.raw = (x, y) => zoneRaw(SEED, x, y); // coordonnée de zone (1 au centre … 5,3 au rivage)
probe.zone = (x, y, cur = 0) => { const z = Math.min(5.49, zoneRaw(SEED, x, y)); return cur && Math.abs(z - cur) < 0.7 ? cur : Math.round(z); }; // zone 1 à 5 d'un lieu, la règle du héros (biome.zoneAt) : cur, sa région promise, vaut dans la bande frontière

export function wetAt(x, y) { // lac, mer ou rivière sous la case (les mares de marais s'assèchent sous un lieu habité)
  x = Math.round(x); y = Math.round(y);
  const k = K(x, y), p = C.get(k); if (p) return p.wet === 1 || p.wet === 2;
  let w = W.get(k);
  if (w === undefined) { const g = elev.at(SEED, x, y); w = g.e < 0.2 || g.rv ? 1 : 0; W.set(k, w); }
  return w === 1;
}

const FV = {};
export function bank(x, y) { const f = fleuveAt(SEED, x, y, FV); return f.d - f.w; }
bank.side = (x, y) => fleuveAt(SEED, x, y, FV).s; // la rive : 1 ou -1 (0 : loin du fleuve)
bank.off = (x, y, s, m) => { // le point de la rive s à m cases de l'eau, en face de (x, y)
  for (let i = 0; i < 3; i++) { const g = (a, b) => { const f = fleuveAt(SEED, a, b, FV); return f.d * f.s * s; }, d = g(x, y), dx = g(x + 0.5, y) - g(x - 0.5, y), dy = g(x, y + 0.5) - g(x, y - 0.5), l = Math.hypot(dx, dy) || 1, k = fleuveAt(SEED, x, y, FV).w + m - d; if (!(Math.abs(k) < 60)) break; x += dx / l * k; y += dy / l * k; }
  return [x, y];
};
put.bed = (x, y) => { const f = fleuveAt(hf.seed, x, y, FV); return f.d < f.w; };

const A = { n: 0, wet: 0, river: 0, lake: 0, forest: 0, rock: 0, bog: 0, meadow: 0, flat: 0, e: 0, f: 0, lo: 1, hi: 0 };
export function around(x, y, r0, r1, out = A, g = 1, cap = 99) { // couronne r0..r1 sondée en étoile : ce que le lieu a à sa porte (g : maille des sondes, cap : sondes par cercle)
  out.n = out.wet = out.river = out.lake = out.forest = out.rock = out.bog = out.meadow = out.flat = out.e = out.f = out.hi = 0; out.lo = 1;
  const rings = Math.max(1, Math.round((r1 - r0) / 4));
  for (let j = 0; j <= rings; j++) {
    const r = r0 + (r1 - r0) * j / rings, n = Math.min(cap, Math.max(6, Math.round(r * 1.7)));
    for (let i = 0; i < n; i++) {
      const a = (i + j * 0.5) * 6.2832 / n, p = probe(Math.round((x + Math.cos(a) * r) / g) * g, Math.round((y + Math.sin(a) * r) / g) * g);
      out.n++; out.e += p.e; out.f += p.f; if (p.e < out.lo) out.lo = p.e; if (p.e > out.hi) out.hi = p.e;
      if (p.wet === 1) { out.river++; if (p.big) out.lake++; } else if (p.wet === 2) out.lake++;
      if (p.wet === 1 || p.wet === 2) { out.wet++; continue; }
      if (WOODS(p.b) && p.f > 0.42) out.forest++;
      if (p.b === LAND.HIGHLAND || p.b === LAND.ALPINE || p.e > 0.7) out.rock++;
      if (p.b === LAND.MARSH || p.b === LAND.BOG) out.bog++;
      if (OPEN(p.b)) out.meadow++;
      if (p.b !== LAND.BOG && p.b !== LAND.ALPINE && p.b !== LAND.HIGHLAND) out.flat++;
    }
  }
  out.e /= out.n; out.f /= out.n;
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
