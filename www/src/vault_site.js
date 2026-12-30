// www/src/vault_site.js — Ce qui barre la route, lu comme un coureur le lit (pur, headless, 0 aléa) : une barrière, un tas de bois, une
// caisse, une souche, un muret. Depuis la case d'un être et le sens où il va, crossAt cherche où l'on retombe derrière (deux ou trois
// cases, de biais compris), quelle chose est entre les deux, sa hauteur vue de ce côté, son épaisseur et sa largeur coupées par la route
// (l'emprise vraie du modèle, foot.js), et de combien le sol descend derrière. Le geste se choisit ensuite (vault.js). Jamais une enceinte,
// un toit, un arbre, un feu, un meuble de maison ni l'eau.
import { MATH_CAPS } from './data_world.js';
import { siteAt, groundAt } from './climb_site.js';
import { thingAt } from './thing_at.js';
import { footOf } from './foot.js';
import { occupantAt } from './collide.js';
import { ugOf } from './mine_map.js';

const CM = MATH_CAPS.CELL_M, r2 = (v) => Math.round(v * 100) / 100;
// min : en dessous, on marche dessus sans y penser ; top : au plus haut ; deep : au plus épais (m) ; drop : le sol derrière, au plus bas ; rise : au
// plus haut ; turn : écart au plus entre le stick et la route (rad) ; thin : largeur sous laquelle, passé la taille, on ne passe pas par-dessus.
export const CROSS = Object.freeze({ min: 0.4, waist: 1.35, top: 2.3, deep: 2.3, drop: 2, rise: 1, turn: 0.62, thin: 0.9, kinds: /^(rock|stone|ruin|prop)$/,
  no: /fire|brazier|forge|well|hive|cactus|altar|lantern|torch|laundry|market|mill|kiln|loom|bridge|rampart|gate|sign|pole/, slick: /cart|crate|table|counter|bench|bar$|plank|chest|boat/ });
// Où l'on peut retomber : décalages de case, au plus 3,2 cases plus loin.
const LAND = []; for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) { const m = Math.max(Math.abs(x), Math.abs(y)), l = Math.hypot(x, y); if (m >= 2 && l < 3.2) LAND.push([x, y, l]); }

// La chose t coupée par la droite (px, pz) + (ux, uz)·s (m, monde) : [entrée, sortie, largeur de part et d'autre], null si la droite passe à côté.
export function chordOf(t, px, pz, ux, uz) {
  const f = footOf.any(t.k); if (!f) return null;
  const c = Math.cos(t.rot), q = Math.sin(t.rot), dx = px - t.x * CM, dz = pz - t.y * CM, ox = (dx * c - dz * q) / t.sx, oz = (dx * q + dz * c) / t.sz, vx = (ux * c - uz * q) / t.sx, vz = (ux * q + uz * c) / t.sz;
  let a = -1e9, b = 1e9;
  for (const [o, v, lo, hi] of [[ox, vx, f.x0, f.x1], [oz, vz, f.z0, f.z1]]) {
    if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) return null; continue; }
    const s0 = (lo - o) / v, s1 = (hi - o) / v; a = Math.max(a, Math.min(s0, s1)); b = Math.min(b, Math.max(s0, s1));
  }
  return a > b ? null : [a, b, Math.abs((f.x1 - f.x0) * t.sx * vz * t.sz) + Math.abs((f.z1 - f.z0) * t.sz * vx * t.sx)];
}

// La route de (x0, y0) à (x0 + ex, y0 + ey) passe-t-elle par-dessus quelque chose de franchissable ? La fiche, ou null.
function along(s, i, x0, y0, ex, ey, len) {
  const tx = x0 + ex, ty = y0 + ey; if (s.blocked(tx, ty) || occupantAt(s, tx, ty, i) >= 0 || thingAt.apart(x0, y0, tx, ty, s)) return null;
  const C = s.wt && s.wt.cartAt, cart = (x, y) => !!(C && C.size && C.has(x * 4096 + y)); if (cart(tx, ty)) return null;
  const ux = ex / len, uy = ey / len, g0 = groundAt(s, x0, y0), g1 = groundAt(s, tx, ty), seen = new Set([x0 * 4096 + y0, tx * 4096 + ty]);
  if (g1 - g0 > CROSS.rise || g0 - g1 > CROSS.drop) return null;
  let o = null, a = 1e9, b = -1e9, w = 0, h = 0, fall = 0, best = 0, shut = false, side = 0;
  for (let k = 0; k <= len * 5; k++) for (const e of [0.15, -0.15]) { // la largeur d'un corps : les coins frôlés comptent
    const l = Math.min(len, k / 5), x = Math.round(x0 + ux * l - uy * e), y = Math.round(y0 + uy * l + ux * e), key = x * 4096 + y; if (seen.has(key)) continue; seen.add(key);
    const wall = s.blocked(x, y), q = siteAt(s, x, y, x0, y0); if (cart(x, y) || occupantAt(s, x, y, i) >= 0) return null;
    if (!q) { if (wall) return null; continue; }
    if (wall && ugOf(s).list.some((U) => U.m.cave[0] === x && U.m.cave[1] === y)) return null; // la bouche d'une mine : on y entre, on ne saute pas le charbon qui l'encombre (mine_walk.js)
    const t = thingAt(s, x, y, x0, y0); let c = null, sh = 0; for (const e2 of t ? [0, 0.3, -0.3] : []) if (!c && (c = chordOf(t, x0 * CM - uy * e2, y0 * CM + ux * e2, ux, uy))) sh = e2; // la route même, sinon la largeur des épaules
    if (!c && !wall) continue; // une chose à côté de la route, sur une case où l'on passe
    if (!CROSS.kinds.test(q.k) || CROSS.no.test(q.m) || q.room || q.sheer || q.top > CROSS.top) return null;
    if (c && c[2] < 0.45 && c[1] - c[0] > 0.9) return null; // une barrière prise par le bout
    shut = shut || wall; const go = groundAt(s, x, y), top = c ? q.top + (go - g0) * 0.25 : 0; if (!wall && top <= CROSS.min) continue; // vu du pied de la chose : le sol y a déjà fait les trois quarts de la montée
    if (c) { a = Math.min(a, c[0]); b = Math.max(b, c[1]); w = Math.max(w, c[2]); fall = Math.max(fall, q.top + (go - g1) * 0.5); }
    h = Math.max(h, top); if (!o || (c ? 2 + top : top) > best) { best = c ? 2 + top : top; o = q; o.X = x; o.Y = y; side = sh; }
  }
  if (!o) return null; if (a > b) a = b = ((o.X - x0) * ux + (o.Y - y0) * uy) * CM; // rien sous la route : une case fermée où l'on passe à côté de la chose
  a = Math.max(0.3, a); b = Math.min(len * CM - 0.3, Math.max(a, b)); if (b - a > CROSS.deep || (h > CROSS.waist && w < CROSS.thin)) return null;
  return { x0, y0, tx, ty, x: o.X, y: o.Y, k: o.k, m: o.m, h: r2(Math.max(CROSS.min, h)), d: r2(b - a), a: r2(a), b: r2(b), w: r2(w), fall: r2(Math.max(0, fall)), side, slick: CROSS.slick.test(o.m) ? 1 : 0, ux, uy, len: r2(len * CM), shut: shut ? 1 : 0 };
}

// Ce que l'être i, en (x0, y0), peut franchir en allant vers (ax, ay) (sens voulu, longueur quelconque) : la fiche de la route la plus proche de ce sens
// { tx, ty où l'on retombe, x, y la case de l'obstacle, k, m, h hauteur, d épaisseur, a, b bords (m depuis sa case), w largeur, fall chute, side (m) de combien la route se décale pour passer sur la chose, slick, ux, uy }, ou null.
export function crossAt(s, i, x0, y0, ax, ay) {
  const l = Math.hypot(ax, ay); if (!s.blocked || l < 1e-6) return null;
  const L = []; for (const [ex, ey, len] of LAND) { const an = Math.acos(Math.max(-1, Math.min(1, (ex * ax + ey * ay) / len / l))); if (an <= CROSS.turn) L.push([an + (len - 2) * 0.25, ex, ey, len]); }
  L.sort((p, q) => p[0] - q[0]);
  for (const [, ex, ey, len] of L) { const o = along(s, i, x0, y0, ex, ey, len); if (o) return o; }
  return null;
}
