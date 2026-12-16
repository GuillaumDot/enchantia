// www/src/arms_shape.js — Forme de chaque arme et bouclier en pièces simples (pur, aucun import, aucun Three) : même liste pour l'arme
// en main, à la ceinture, dans le dos (gfx_arms.armMesh) et couchée au sol (gfx_ground_items). Une pièce = [forme, couleur, sx, sy, sz,
// x, y, z, rx, ry, rz, métal] comme gfx_ground_kit.js (box, cyl, tap, cone, sph, tor, arc, dome ; cylindre et cône le long de Y).
// Repère : couchée le long de +X, origine = point de prise de la main, tranchant (hache, faux) vers +Z, plat de la lame sur ±Y ;
// bouclier : face vers +Z, haut vers +X ; arc : branches sur ±X, corde côté -Z ; arbalète : arbrier sur +X, arc sur ±Y. Mètres.
const H = Math.PI / 2, PI = Math.PI;
const WOOD = 0x7a5a38, DARK = 0x5a4028, GRIP = 0x4a3020, STRAP = 0x6a4428, BRASS = 0xb8873f, CORD = 0xe6dfd0, PAINT = [0x7a2a24, 0x2e3e5a, 0x3a5a3a, 0x6a5a2a];
export const ARM_TINT = Object.freeze({ wood: 0x8f6d44, bronze: 0xb8873f, iron: 0x9aa0a8, steel: 0xc6ccd4, silver: 0xe0e4ea, starsteel: 0x86a8ff });
const m1 = (c) => (c === ARM_TINT.wood ? 0 : 1);

// Pièces de base, le long de X entre x0 et x1.
const rod = (c, d, x0, x1, metal = 0, y = 0, z = 0) => ['cyl', c, d, x1 - x0, d, (x0 + x1) / 2, y, z, 0, 0, -H, metal];
const slab = (c, x0, x1, t, w, z = 0, metal = 1, ry = 0) => ['box', c, x1 - x0, t, w, (x0 + x1) / 2, 0, z, 0, ry, 0, metal];
const point = (c, x, len, w, t = 0.014, metal = 1, z = 0) => ['cone', c, w, len, t, x + len / 2, 0, z, 0, 0, -H, metal];
const ball = (c, d, x, metal = 1, z = 0) => ['sph', c, d, d, d, x, 0, z, 0, 0, 0, metal];
const ring = (c, d, x, metal = 1, z = 0, rx = 0) => ['tor', c, d, d, d * 0.9, x, 0, z, rx, 0, 0, metal];

// Lame : fusée (longueur g) centrée sur la main, garde, lame jusqu'à L, pointe, pommeau. two = fusée à deux mains.
function bladed(c, L, w, { g = 0.15, guard = 3, pom = 0.06, edge = 0, tipW = w, single = 0 } = {}) {
  const b0 = g / 2 + 0.02, tipL = Math.min(w * 1.5, 0.12), out = [rod(GRIP, 0.034, -g / 2, g / 2)];
  if (guard) out.push(['box', guard > 2 ? BRASS : c, 0.03, 0.03, w * guard, g / 2 + 0.005, 0, 0, 0, 0, 0, 1]);
  out.push(slab(c, b0, L - tipL, 0.012, w, single ? w * 0.1 : 0), point(c, L - tipL, tipL, tipW, 0.012, 1, edge));
  if (pom) out.push(ball(guard > 2 ? BRASS : c, pom, -g / 2 - pom * 0.35));
  return out;
}
const hafted = (x0, x1, d = 0.034, c = WOOD) => rod(c, d, x0, x1, 0);
function spikesAt(c, x, r) { const out = []; for (let i = 0; i < 6; i++) { const a = (i * PI) / 3; out.push(['cone', c, 0.035, 0.08, 0.035, x + Math.cos(a) * r, 0, Math.sin(a) * r, 0, -a, -H, 1]); } out.push(['cone', c, 0.035, 0.08, 0.035, x, r, 0, 0, 0, 0, 1], ['cone', c, 0.035, 0.08, 0.035, x, -r, 0, PI, 0, 0, 1]); return out; }
// Courbe (sabre, faux) : n segments qui tournent peu à peu dans le plan XZ.
function curve(c, x0, z0, len, w, n, bend, t = 0.012, metal = 1, a0 = 0) {
  const out = []; let x = x0, z = z0, a = a0, step = len / n;
  for (let i = 0; i < n; i++) { const mx = x + Math.cos(a) * step / 2, mz = z - Math.sin(a) * step / 2; out.push(['box', c, step * 1.06, t, w * (1 - (i / n) * 0.35), mx, 0, mz, 0, a, 0, metal]); x += Math.cos(a) * step; z -= Math.sin(a) * step; a += bend / n; }
  out.push(['cone', c, w * 0.7, step * 0.8, t, x + Math.cos(a) * step * 0.3, 0, z - Math.sin(a) * step * 0.3, 0, a, -H, metal]);
  return out;
}

const SHAPES = {
  knife: (c) => [rod(WOOD, 0.03, -0.055, 0.055), slab(c, 0.06, 0.19, 0.01, 0.028, 0.004), point(c, 0.19, 0.05, 0.026, 0.01, 1, 0.002)],
  dagger: (c) => bladed(c, 0.34, 0.045, { g: 0.1, guard: 2.2, pom: 0.05 }),
  seax: (c) => bladed(c, 0.46, 0.045, { g: 0.11, guard: 1.4, pom: 0.04, single: 1 }),
  shortsword: (c) => bladed(c, 0.62, 0.055, { g: 0.11, guard: 2.4 }),
  sword: (c) => bladed(c, 0.84, 0.055),
  falchion: (c) => [...bladed(c, 0.42, 0.05, { g: 0.12, guard: 2.6, pom: 0.05 }).slice(0, 2), slab(c, 0.08, 0.4, 0.012, 0.05), slab(c, 0.38, 0.66, 0.012, 0.075, 0.012), point(c, 0.66, 0.08, 0.075, 0.012, 1, 0.012), ball(c, 0.05, -0.08)],
  sabre: (c) => [rod(GRIP, 0.032, -0.06, 0.06), ['tor', BRASS, 0.14, 0.14, 0.4, 0, 0, -0.05, H, 0, 0, 1], ['box', BRASS, 0.025, 0.025, 0.1, 0.065, 0, 0, 0, 0, 0, 1], ...curve(c, 0.08, 0, 0.7, 0.045, 5, 0.35)],
  longsword: (c) => bladed(c, 1.1, 0.055, { g: 0.24, guard: 3.6, pom: 0.07 }),
  greatsword: (c) => bladed(c, 1.4, 0.07, { g: 0.3, guard: 4, pom: 0.08 }),
  rapier: (c) => [...bladed(c, 1.04, 0.022, { g: 0.11, guard: 5, pom: 0.05 }), ['dome', c, 0.11, 0.06, 0.11, 0.06, 0, 0, 0, 0, -H, 1], ['tor', c, 0.16, 0.16, 0.3, 0.02, 0, -0.04, H, 0, 0, 1]],
  axe: (c) => [hafted(-0.2, 0.62), slab(c, 0.48, 0.64, 0.03, 0.14, 0.09), slab(c, 0.42, 0.7, 0.02, 0.06, 0.17)],
  greataxe: (c) => [hafted(-0.2, 1.24, 0.042), slab(c, 0.98, 1.18, 0.034, 0.36, 0), slab(c, 0.88, 1.28, 0.022, 0.08, 0.2), slab(c, 0.88, 1.28, 0.022, 0.08, -0.2), point(c, 1.24, 0.12, 0.05)],
  francisca: (c) => [hafted(-0.14, 0.34, 0.03), slab(c, 0.24, 0.34, 0.026, 0.1, 0.06), slab(c, 0.18, 0.32, 0.018, 0.05, 0.13, 1, 0.5)],
  mace: (c) => [hafted(-0.18, 0.44), ['sph', c, 0.12, 0.12, 0.12, 0.48, 0, 0, 0, 0, 0, 1], ...[0, 1, 2, 3].map((i) => ['box', c, 0.12, 0.16, 0.025, 0.48, 0, 0, i * PI / 4, 0, 0, 1])],
  club: () => [['tap', WOOD, 0.13, 0.62, 0.13, 0.22, 0, 0, 0, 0, H, 0], rod(STRAP, 0.05, -0.08, 0.04), ['sph', DARK, 0.04, 0.04, 0.04, 0.4, 0.05, 0.02]],
  staff: () => [hafted(-0.6, 1.2, 0.04), rod(STRAP, 0.05, -0.08, 0.08), ['sph', DARK, 0.06, 0.06, 0.06, 1.2, 0, 0]],
  morningstar: (c) => [hafted(-0.2, 0.5), rod(c, 0.045, 0.42, 0.52, 1), ball(c, 0.15, 0.58), ...spikesAt(c, 0.58, 0.08)],
  flail: (c) => [hafted(-0.18, 0.3, 0.036), ...[0, 1, 2, 3].map((i) => ring(c, 0.05, 0.34 + i * 0.045, 1, 0, i & 1 ? H : 0)), ball(c, 0.13, 0.58), ...spikesAt(c, 0.58, 0.07)],
  warhammer: (c) => [hafted(-0.2, 0.58), ['box', c, 0.08, 0.07, 0.16, 0.52, 0, 0.06, 0, 0, 0, 1], ['cone', c, 0.06, 0.16, 0.04, 0.52, 0, -0.1, -H, 0, 0, 1], point(c, 0.58, 0.1, 0.04)],
  maul: (c) => [hafted(-0.1, 1.02, 0.042), ['box', c, 0.16, 0.16, 0.3, 1.0, 0, 0, 0, 0, 0, m1(c)], ['box', DARK, 0.17, 0.17, 0.03, 1.0, 0, 0.1, 0, 0, 0, 0], ['box', DARK, 0.17, 0.17, 0.03, 1.0, 0, -0.1, 0, 0, 0, 0]],
  warpick: (c) => [hafted(-0.2, 0.6), ['cone', c, 0.05, 0.3, 0.035, 0.54, 0, 0.17, H - 0.25, 0, 0, 1], ['box', c, 0.06, 0.06, 0.08, 0.54, 0, -0.06, 0, 0, 0, 1], point(c, 0.6, 0.06, 0.035)],
  spear: (c) => [hafted(-0.7, 1.3), point(c, 1.3, 0.26, 0.06, 0.03)],
  pike: (c) => [hafted(-1.2, 2.28, 0.036), point(c, 2.28, 0.2, 0.045, 0.03), slab(STRAP, 2.18, 2.28, 0.04, 0.04, 0, 0)],
  halberd: (c) => [hafted(-0.6, 1.36, 0.04), point(c, 1.36, 0.26, 0.05, 0.03), slab(c, 1.06, 1.32, 0.02, 0.18, 0.11), slab(c, 1.12, 1.26, 0.018, 0.1, -0.1)],
  bill: (c) => [hafted(-0.6, 1.24, 0.038), slab(c, 1.1, 1.42, 0.02, 0.07, 0.03), ...curve(c, 1.42, 0.03, 0.16, 0.06, 3, 1.4, 0.02), point(c, 1.06, 0.12, 0.04, 0.03, 1, -0.06)],
  pitchfork: (c) => [hafted(-0.5, 1.12), slab(c, 1.1, 1.14, 0.03, 0.26, 0), ...[-0.12, 0, 0.12].map((z) => point(c, 1.12, 0.3, 0.025, 0.025, 1, z))],
  scythe: (c) => [hafted(-0.5, 1.2, 0.036), rod(WOOD, 0.03, 0.2, 0.34, 0, 0, -0.08), ...curve(c, 1.18, 0.02, 0.62, 0.06, 5, -0.5, 0.012, 1, -H)],
  trident: (c) => [hafted(-0.6, 1.14), slab(c, 1.12, 1.16, 0.03, 0.22, 0), ...[-0.1, 0, 0.1].map((z, i) => point(c, 1.16, i === 1 ? 0.3 : 0.24, 0.024, 0.024, 1, z))],
  javelin: (c) => [hafted(-0.5, 0.86, 0.028), point(c, 0.86, 0.24, 0.035, 0.026), rod(STRAP, 0.04, -0.06, 0.06)],
  bow: () => [['arc', WOOD, 1.1, 0.46, 1, 0, 0, -0.23, H, 0, 0, 0], ['box', CORD, 1.1, 0.006, 0.006, 0, 0, -0.23, 0, 0, 0, 0], rod(STRAP, 0.05, -0.06, 0.06)],
  longbow: () => [['arc', WOOD, 1.7, 0.4, 1, 0, 0, -0.2, H, 0, 0, 0], ['box', CORD, 1.7, 0.006, 0.006, 0, 0, -0.2, 0, 0, 0, 0], rod(STRAP, 0.05, -0.07, 0.07)],
  crossbow: (c) => [['box', WOOD, 0.8, 0.06, 0.05, 0.1, 0, 0, 0, 0, 0, 0], ['arc', c, 0.62, 0.22, 1, 0.46, 0, 0, 0, 0, -H, m1(c)], ['box', CORD, 0.006, 0.62, 0.006, 0.46, 0, 0, 0, 0, 0, 0], ['box', DARK, 0.05, 0.08, 0.02, -0.02, -0.05, 0, 0, 0, 0, 0]],
  sling: () => [['box', STRAP, 0.6, 0.008, 0.015, 0.3, 0, 0.012], ['box', STRAP, 0.6, 0.008, 0.015, 0.3, 0, -0.012], ['sph', 0x8c6238, 0.07, 0.03, 0.06, 0.6, 0, 0]],
  whip: () => [rod(STRAP, 0.035, -0.12, 0.12), ['tor', STRAP, 0.24, 0.24, 0.5, 0.26, 0, 0, H, 0, 0, 0], ['tor', STRAP, 0.2, 0.2, 0.5, 0.26, 0.012, 0.01, H, 0.2, 0, 0]],
  knuckles: (c) => [['box', c, 0.035, 0.025, 0.11, 0.03, 0, 0, 0, 0, 0, 1], ...[-0.04, -0.013, 0.013, 0.04].map((z) => ['tor', c, 0.034, 0.034, 0.03, 0, 0, z, 0, H, 0, 1])],
  fists: () => []
};
// Boucliers : face vers +Z, la main au dos (origine), haut vers +X.
const SHIELDS = {
  shield: (c, k) => [['cyl', WOOD, 0.76, 0.04, 0.76, 0, 0, 0.05, H, 0, 0, 0], ['tor', c, 0.76, 0.76, 0.3, 0, 0, 0.05, 0, 0, 0, m1(c)], ['dome', c, 0.16, 0.08, 0.16, 0, 0, 0.07, H, 0, 0, m1(c)], ['box', PAINT[k % 4], 0.6, 0.12, 0.005, 0, 0, 0.072, 0, 0, 0.6, 0]],
  buckler: (c) => [['cyl', c, 0.36, 0.02, 0.36, 0, 0, 0.04, H, 0, 0, m1(c)], ['dome', c, 0.13, 0.06, 0.13, 0, 0, 0.05, H, 0, 0, m1(c)], ['tor', DARK, 0.36, 0.36, 0.2, 0, 0, 0.04, 0, 0, 0, 0]],
  kite: (c, k) => [['cyl', WOOD, 0.6, 0.04, 0.6, 0.2, 0, 0.05, H, 0, 0, 0], ['cone', WOOD, 0.6, 0.78, 0.04, -0.29, 0, 0.05, 0, 0, H, 0], ['box', PAINT[k % 4], 0.9, 0.08, 0.006, -0.05, 0, 0.073, 0, 0, 0, 0],
    ['box', PAINT[k % 4], 0.08, 0.42, 0.006, 0.18, 0, 0.073, 0, 0, 0, 0], ['tor', c, 0.6, 0.6, 0.2, 0.2, 0, 0.05, 0, 0, 0, m1(c)]],
  pavise: (c, k) => [['box', WOOD, 1.3, 0.62, 0.05, 0, 0, 0.05, 0, 0, 0, 0], ['box', DARK, 1.3, 0.08, 0.07, 0, 0, 0.06, 0, 0, 0, 0], ['box', PAINT[k % 4], 0.36, 0.36, 0.006, 0.15, 0, 0.083, 0, 0, 0, 0], ['box', BRASS, 0.24, 0.05, 0.006, 0.15, 0, 0.088, 0, 0, 0, 1]]
};

const baseMat = (key) => { const i = key.lastIndexOf('_'); return i < 0 ? [key, ''] : [key.slice(0, i), key.slice(i + 1)]; };
// Pièces de l'arme ou du bouclier `key` (falchion_iron, kite_steel, staff_wood, ou base seule) ; null si ce n'en est pas un.
export function armParts(key) {
  const [b0, m0] = baseMat(String(key || '')), b = SHAPES[key] || SHIELDS[key] ? key : b0, mat = b === key ? 'iron' : m0, c = ARM_TINT[mat] || ARM_TINT.iron;
  let k = 0; for (let i = 0; i < b.length; i++) k = (k * 31 + b.charCodeAt(i)) >>> 0;
  if (SHAPES[b]) return SHAPES[b](c);
  if (SHIELDS[b]) return SHIELDS[b](c, k);
  return null;
}
armParts.has = (key) => !!armParts(key);
