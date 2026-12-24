// www/src/zone_dress.js — Ce qui pousse et ce qui affleure selon la variante de la zone (pur) : trois pays des Terres Basses qui ne se confondent plus.
// Clé cw du profil (zone_canon.js), rendue par land.landAt sur chaque case (s.cw) :
//   1 Forêt de Pins        la futaie serrée de sapins, coupée de clairières ; les feuillus n'y sont que des isolés
//   2 Plaines de Bocage    des pièces de terre bordées de haies, chacune avec sa brèche ; prés, jachères, un bosquet de loin en loin
//   3 Coteaux Rocailleux   des bancs de roche au fil des courbes de niveau, une banquette d'herbe rase entre deux
//   dressTrees(s, a)          chance d'arbre a du biome, reprise par le pays (biome.treeChance)
//   dressSpecies(s, h)        espèce imposée (0 sapin, 1 feuillu) ou -1 (biome.treeSpecies)
//   dressCell(seed, x, y, s)  D.HEDGE, D.TRUNK (arbre dans la haie), D.FALLOW, D.PASTURE, D.BENCH ou 0 (grid.genCell)
import { vnoise } from './land.js';
import { VAR, variantOf } from './biome_var.js';

export const D = Object.freeze({ NONE: 0, HEDGE: 1, TRUNK: 2, FALLOW: 3, PASTURE: 4, BENCH: 5 });
export const DRESS = Object.freeze({ pine: [0.31, 0.47], fir: 0.86, plot: [19, 13], bend: 9, gap: 3, trunk: 0.2, fallow: 0.3, copse: 0.08, step: 0.085, bench: 0.3 }); // chance d'arbre au plus dru (pré ou lande, bois), part de sapins ; bocage : cases d'une pièce, haies qui ondulent, brèche, arbres d'une haie, jachères, bosquets ; coteaux : écart d'altitude entre deux bancs, part de roche sur une pente franche
const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const OK = [1, 1, 1, 0, 1, 1, 1, 0, 0, 0], OPEN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0], ok = (s) => OK[s.b] === 1, h01 = (a, b, k) => vnoise(a, b, 1, k >>> 0); // 0..1, tirage d'une case

export function dressTrees(s, a) {
  if (s.cw === 1) { // le pré et la lande s'y boisent aussi, moins que les bois, et d'autant plus qu'ils les touchent ; le pré fleuri reste la clairière
    if (!ok(s)) return a; const p = DRESS.pine, o = OPEN[s.b] ? p[0] : p[1], n = OK[s.nb] ? (OPEN[s.nb] ? p[0] : p[1]) : o, d = o + (n - o) * (1 - (s.k ?? 1)) * (n > o ? 0.8 : 0.4), v = variantOf(s);
    return Math.max(a, sm(0.2, 0.48, s.g ?? 0.5) * d * (1 - (s.c || 0)) * (1 - sm(0.5, 0.9, s.s || 0)) * (v === VAR.FLOWERS ? 1 - variantOf.edge(s) : 1)); }
  return s.cw === 2 && ok(s) ? a * 0.12 : a;
}
export const dressSpecies = (s, h) => (s.cw === 1 && ok(s) ? (h < DRESS.fir ? 0 : h < 0.97 ? 1 : 2) : s.cw === 2 && ok(s) ? 1 : -1);
export function dressCell(seed, x, y, s) {
  if (!s.cw || s.cw === 1 || s.c > 0.3 || !ok(s)) return 0;
  if (s.cw === 3) { const st = Math.min(1, (s.s || 0) * 2.2); if (st < 0.12) return 0; const q = s.e / DRESS.step, f = q - Math.floor(q); return f < DRESS.bench * (0.5 + st) && s.r > 0.3 ? D.BENCH : 0; }
  if (s.s > 0.5 || s.w > 0.7) return 0; const [W, H] = DRESS.plot, v = y + (vnoise(x, y, 46, seed ^ 0xb0c) - 0.5) * 2 * DRESS.bend, row = Math.floor(v / H), u = x + (vnoise(x, y, 52, seed ^ 0xb0d) - 0.5) * 2 * DRESS.bend + h01(row, 7, seed ^ 0xb0e) * W, col = Math.floor(u / W), fu = u - col * W, fv = v - row * H;
  const bloom = variantOf(s) === VAR.FLOWERS, across = fv < 1.15, along = fu < 1.15; if (across || along) { const g = h01(col, row, seed ^ (across ? 0xb11 : 0xb12)), at = across ? fu : fv, p = 2 + g * ((across ? W : H) - 4 - DRESS.gap); if (at > p && at < p + DRESS.gap && !(across && along)) return 0; return h01(x, y, seed ^ 0xb13) < DRESS.trunk && !bloom ? D.TRUNK : D.HEDGE; }
  const k = h01(col, row, seed ^ 0xb14); return k < DRESS.fallow ? D.FALLOW : k > 1 - DRESS.copse && !bloom ? (h01(x, y, seed ^ 0xb15) < 0.34 ? D.TRUNK : 0) : D.PASTURE;
}
