// scripts/beings/gear/paint.mjs — La boîte à peinture des objets (le second argument de paint(c, P) d'une fiche) : les bruits de
// bake.mjs, plus les matières d'un atelier — acier forgé, laiton, fer battu, cuir, cuir enroulé d'une fusée, bois veiné, planches,
// toile, osier tressé, coutures, rivets, usure des arêtes. Tout part du point peint c (voir build.mjs : p, n, tag, mat, ao, edge,
// u, v, s, t) et rend une couleur sRGB [r, g, b] entre 0 et 1. Règle des pièces teintées (tint(tag) = 1 : le jeu multiplie par la
// couleur de la matière, bronze, fer, acier…) : les peindre en gris clair neutre — steel() — le détail seul (fil plus clair,
// gouttière plus sombre, martelage, usure, soie) ; une pièce non teintée porte sa vraie couleur.
import { hash3, mix, sstep, hex, noise, fbm, spots } from '../bake.mjs';
export { hash3, mix, sstep, hex, noise, fbm, spots };
const fr = (x) => x - Math.floor(x), cl = (x) => Math.max(0, Math.min(1, x));
export const clamp = cl, fract = fr;
export const lum = (c, k) => [cl(c[0] * k), cl(c[1] * k), cl(c[2] * k)];
export const grey = (g) => [cl(g), cl(g), cl(g)];
const AX = { x: 0, y: 1, z: 2 };

// Usure des arêtes : 0 au plat, 1 sur une arête vive saillante, rongée par un bruit (k : étendue).
export const wear = (c, k = 1) => cl(sstep(0.1 / k, 0.42 / k, c.edge) * (0.55 + 0.9 * fbm(c.x * 160, c.y * 160, c.z * 160, 2)));

// Acier forgé, neutre (pièce teintée). along : axe du fil de la meule ('y' pour une lame debout) ; edge : force du fil clair ;
// fuller : creux de gouttière sur le plat ; hammer : facettes de martelage.
export function steel(c, { along = 'y', edge = 1, base = 0.82, fuller = 0, hammer = 1 } = {}) {
  const a = AX[along], p = [c.x, c.y, c.z], q = p.map((v, i) => (i === a ? v * 9 : v * 260));
  const brush = fbm(q[0], q[1], q[2], 2), cloud = fbm(c.x * 22 + 5, c.y * 22, c.z * 22, 3), pit = spots(c.x * 330, c.y * 330, c.z * 330);
  const h1 = spots(c.x * 78, c.y * 78, c.z * 78), h2 = spots(c.x * 165 + 4.3, c.y * 165, c.z * 165);
  let g = base + (brush - 0.5) * 0.11 + (cloud - 0.5) * 0.15;
  g += hammer * (0.08 * sstep(0.32, 0.68, h1) - 0.1 * sstep(0.26, 0.07, h1) - 0.055 * sstep(0.22, 0.06, h2));
  g -= 0.12 * sstep(0.22, 0.08, pit) * sstep(0.42, 0.7, cloud);
  g -= 0.22 * (1 - c.ao); // calamine et ombre de forge dans les creux et au départ de la soie
  if (fuller > 0) {
    const groov = (1 - sstep(0.003, 0.013, Math.abs(c.z))) * sstep(0.55, 0.9, Math.abs(c.nx));
    g -= fuller * 0.2 * groov * (0.7 + 0.3 * (1 - c.ao));
  }
  g += edge * (0.24 * sstep(0.22, 0.8, c.edge) + 0.08 * sstep(0.06, 0.26, c.edge)) + 0.11 * wear(c, 1.15);
  return [cl(g), cl(g), cl(g * 1.012)];
}
// Fer battu sombre, non teinté (ferrures qui ne changent pas avec la matière de l'objet).
export function iron(c, base = hex(0x55585e)) { const h = fbm(c.x * 60, c.y * 60, c.z * 60, 3), f = spots(c.x * 90, c.y * 90, c.z * 90); return lum(base, 0.78 + 0.32 * h + 0.16 * sstep(0.5, 0.15, f) + 0.55 * wear(c)); }
// Laiton : patine brune dans les creux, jaune clair sur les arêtes frottées.
export function brass(c, base = hex(0xb98a3e)) {
  const n = fbm(c.x * 70, c.y * 70, c.z * 70, 3), pat = cl((1 - c.ao) * 1.6 + sstep(0.55, 0.8, fbm(c.x * 30 + 9, c.y * 30, c.z * 30, 2)) * 0.5);
  return mix(mix(lum(base, 0.86 + 0.26 * n), hex(0x5d4526), pat * 0.6), hex(0xf0cf7c), 0.65 * wear(c));
}
// Cuir : grain fin, plis, arêtes râpées plus claires.
export function leather(c, base = hex(0x5a3a24), { rub = 0.45 } = {}) {
  const g = fbm(c.x * 300, c.y * 300, c.z * 300, 2), f = fbm(c.x * 40, c.y * 14, c.z * 40, 3), cr = sstep(0.6, 0.72, fbm(c.x * 55 + 3, c.y * 120, c.z * 55, 2));
  return mix(lum(base, 0.8 + 0.22 * g + 0.2 * f - 0.14 * cr), lum(base, 1.75), rub * wear(c, 1.3));
}
// Cuir enroulé d'une fusée (K.grip) : turns tours du pied au haut, lanière large de 1 / turns, couture au dos.
export function wrap(c, base = hex(0x4a3020), { turns = 9, seam = true } = {}) {
  const f = fr(c.t * turns + c.s), groove = sstep(0.18, 0.02, f) + sstep(0.88, 1, f) * 0.65, round = Math.sin(Math.min(1, f * 1.08) * Math.PI);
  let col = lum(leather(c, base, { rub: 0.35 }), (0.58 + 0.56 * round) * (1 - 0.62 * cl(groove)));
  if (seam) {
    const d = (fr(c.s + 0.5) - 0.5) * 0.075, st = stitch(c.v, d, { pitch: 0.011, len: 0.56, w: 0.0024 });
    col = mix(col, hex(0xc6b38e), st * 0.78);
  }
  return col;
}
// Bois veiné. along : axe du fil ; rings : cernes par mètre ; hand : prise assombrie par la main autour de y = 0.
export function wood(c, base = hex(0x8a6a44), { along = 'y', rings = 85, tone = 1, seed = 0, hand = false } = {}) {
  const a = AX[along], p = [c.x, c.y, c.z], l = p[a], [u, w] = p.filter((_, i) => i !== a);
  const warp = fbm(u * 9 + seed * 7.3, l * 2.2, w * 9 + seed, 3), r = fr((u * 0.8 + w * 0.6 + warp * 0.055) * rings + seed * 0.37), late = sstep(0.52, 0.9, r) * sstep(1, 0.93, r);
  const fine = fbm(u * 460 + seed, l * 14, w * 460, 2), streak = fbm(u * 180 + seed * 2, l * 4.5, w * 180, 2), knot = spots(u * 11 + seed * 3, l * 3.1 + seed, w * 11);
  let col = lum(base, tone * (0.82 + 0.24 * fine + 0.14 * (streak - 0.5) + 0.12 * warp));
  col = mix(col, lum(base, 0.5 * tone), 0.66 * late);
  col = mix(col, lum(base, 0.38), 0.82 * sstep(0.13, 0.05, knot));
  if (hand) {
    const h = (1 - sstep(0.05, 0.18, Math.abs(c.y))) * (0.7 + 0.45 * warp);
    col = mix(col, lum(base, 0.42 * tone), cl(h * 0.62));
  }
  return col;
}
// Planches jointives le long de `along`, rangées sur `across` : rend { i (rang), f (0..1 en travers de la planche), gap (0..1 : joint
// sombre), tone (teinte propre), seed }.
export function planks(coord, width = 0.09, off = 0.013) {
  const q = (coord + off) / width, i = Math.floor(q), f = q - i, d = Math.min(f, 1 - f) * width;
  return { i, f, gap: sstep(0.0035, 0.0008, d), tone: 0.86 + 0.28 * hash3(i, 17, 3), seed: i * 1.7 + 0.3 };
}
// Toile : fils de chaîne et de trame, usure claire sur les arêtes, crasse vers le bas (dirt : hauteur y sous laquelle elle fonce).
export function canvas(c, base = hex(0x7a6a50), { u = c.u, v = c.v, dirt = null } = {}) {
  const warpT = fbm(u * 520, v * 9, 1.5, 2), weft = fbm(u * 9, v * 520, 7.5, 2), blot = fbm(c.x * 12, c.y * 12, c.z * 12, 3), fold = sstep(0.62, 0.74, fbm(c.x * 26 + 4, c.y * 60, c.z * 26, 2));
  let col = lum(base, 0.8 + 0.2 * warpT + 0.2 * weft + 0.16 * (blot - 0.5) - 0.1 * fold); col = mix(col, lum(base, 1.5), 0.5 * wear(c, 1.4));
  if (dirt) col = mix(col, lum(base, 0.5), 0.55 * sstep(dirt[1], dirt[0], c.y) * (0.5 + blot)); return col;
}
// Couture : along (m le long du fil), across (m d'écart à la ligne) ; rend 0..1 (1 sur un point de fil).
export const stitch = (along, across, { pitch = 0.011, len = 0.62, w = 0.0022 } = {}) => (fr(along / pitch) < len ? 1 : 0) * sstep(w, w * 0.45, Math.abs(across));
// Osier tressé sur u (autour, m) et v (le long, m) : brins couchés qui passent dessus dessous des montants ; rend un éclat 0..1.3.
export function wicker(u, v, { strand = 0.013, stake = 0.045 } = {}) {
  const j = Math.floor(v / strand), fv = fr(v / strand), q = u / stake + (j & 1) * 0.5, fu = fr(q), over = (Math.floor(q) & 1) === 0;
  const round = Math.sin(fv * Math.PI) ** 0.6, wave = over ? 0.72 + 0.5 * Math.sin(fu * Math.PI) : 0.5 + 0.18 * Math.sin(fu * Math.PI);
  return round * wave * (0.9 + 0.2 * hash3(j, Math.floor(q), 5));
}
// Tours d'une couverture roulée vus en bout : r distance à l'axe, a angle ; rend 0..1 (1 dans un pli sombre).
export const spiral = (r, a, pitch = 0.012) => sstep(0.3, 0.05, fr(r / pitch - a / (Math.PI * 2)));
// Rivet de rayon r vu à la distance d de son centre : [masque 0..1, éclat ×] (tête bombée, cerne sombre).
export const rivet = (d, r, lx = 0) => [sstep(r * 1.5, r * 1.15, d), d < r ? 1.12 + 0.2 * lx - 0.25 * (d / r) ** 2 : 0.62];
