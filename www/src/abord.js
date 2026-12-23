// www/src/abord.js — Aborder une chose comme elle est faite (pur : ni rendu, ni page, ni aléa). Son modèle dit où l'on s'en sert (points
// sock_* : shape_data.js) : le siège et le côté où l'on s'assied, le milieu de la couche, le devant de l'enclume, de l'âtre, du puits. Venu
// d'un autre côté, on se tient au bord vrai de sa forme (foot.js), face à elle, à portée de main : jamais dedans, jamais à deux mètres.
// Même règle pour le héros (anim_live.js) et pour les autres : dehors (npc_life.js), dans leur pièce (gfx_interior.js), sur un banc (gfx_use.js).
//   useSpot(t, fx, fz, gap, edge) où se tenir pour se servir de t { k, x, y, rot, sx, sy, sz (ou sc) } en venant de (fx, fz) (m) ; edge : au bord, de ce côté-là, sans chercher le devant : { k, x, z, yaw, hx, hz } ; hx, hz :
//                               le point de la chose qu'on a devant soi. null : rien de mesuré.
//   abordAt(s, x, y, x0, y0, fx, fz, gap)   la même place pour la chose de la case (x, y), vue de (x0, y0) ; abordAt.tool : l'outil du métier, à côté
//   seatSpot(t, lie, n, fx, fz) la n-ième place assise (ou la couche) : { x, y, z, yaw }, y : hauteur de l'assise ; null : on ne s'y assied pas
import { footOf } from './foot.js';
import { shapeOf } from './shape.js';
import { thingAt } from './thing_at.js';
import { TX } from './textile_jobs.js';

export const ABORD = Object.freeze({ gap: 0.42, near: 0.9, max: 3, side: 2.35, own: 0.75 }); // m du corps à la chose ; écart angulaire (rad) où le devant prévu l'emporte ; m : plus loin, on n'y va pas ; écart au milieu de sa case au plus ; et quand on ne peut pas la quitter
const OUT = { k: '', x: 0, z: 0, yaw: 0, hx: 0, hz: 0 }, SEAT = { x: 0, y: 0, z: 0, yaw: 0 }, PT = {}, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), D2R = Math.PI / 180;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

export function useSpot(t, fx, fz, gap = ABORD.gap, edge = false) {
  const f = footOf.any(t.k), sh = shapeOf(t.k); if (!f || !sh) return null;
  const c = Math.cos(t.rot), s = Math.sin(t.rot), sx = t.sx || t.sc || 1, sz = t.sz || sx, X = t.x * 2, Z = t.y * 2, dx = fx - X, dz = fz - Z, lx = dx * c - dz * s, lz = dx * s + dz * c; // d'où l'on vient, dans le repère de la chose
  const x0 = f.x0 * sx, x1 = f.x1 * sx, z0 = f.z0 * sz, z1 = f.z1 * sz; let bx = lim(lx, x0, x1), bz = lim(lz, z0, z1), px = 0, pz = 0, yaw = 0, best = ABORD.near;
  const a = Math.atan2(lx, lz); let hit = false;
  for (const k in sh.socks) { if (edge || !/^use/.test(k)) continue; const p = sh.socks[k], d = Math.abs(wrap(Math.atan2(p[0], p[2]) - a)); if (d < best) { best = d; px = p[0] * sx; pz = p[2] * sz; yaw = p[3] * D2R; hit = true; } }
  if (hit) { bx = lim(px, x0, x1); bz = lim(pz, z0, z1); } else {
    let ox = lx - bx, oz = lz - bz, l = Math.hypot(ox, oz);
    if (l < 1e-3) { const m = Math.min(lx - x0, x1 - lx, lz - z0, z1 - lz); ox = oz = 0; if (m === lx - x0) { bx = x0; ox = -1; } else if (m === x1 - lx) { bx = x1; ox = 1; } else if (m === lz - z0) { bz = z0; oz = -1; } else { bz = z1; oz = 1; } l = 1; } // déjà dans son emprise : on en sort par le plus court
    px = bx + (ox / l) * gap; pz = bz + (oz / l) * gap; yaw = Math.atan2(-ox, -oz);
  }
  OUT.x = X + px * c + pz * s; OUT.z = Z - px * s + pz * c; OUT.hx = X + bx * c + bz * s; OUT.hz = Z - bx * s + bz * c; OUT.yaw = wrap(t.rot + yaw); OUT.k = t.k; return OUT;
}

export function seatSpot(t, lie = false, n = 0, fx, fz) {
  const sh = shapeOf(t.k), a = t.sx || t.sc || 1; if (!sh) return null; const L = Object.keys(sh.socks).filter((k) => (lie ? /^lie/ : /^sit/).test(k)); if (!L.length) return null;
  let k = L[n % L.length]; if (fx !== undefined && L.length > 1 && !n) { let b = 1e9; for (const q of L) { shapeOf.sock(t.k, q, t.x, t.y, t.rot, a, t.sy || t.sc || 1, t.sz || a, PT); const d = Math.hypot(PT.x - fx, PT.z - fz); if (d < b) { b = d; k = q; } } } // la place la plus proche
  return shapeOf.sock(t.k, k, t.x, t.y, t.rot, a, t.sy || t.sc || 1, t.sz || a, SEAT);
}

const same = (a, b) => !!b && a.k === b.k && a.x === b.x && a.y === b.y;
// La chose de la case (x, y) vue de (x0, y0), et la place où s'en servir ; null : un bâtiment, un rempart (on n'y pose pas les mains), rien de mesuré, ou trop
// loin. Si autre chose occupe le devant prévu, on reste de son côté, au bord.
export function abordAt(s, x, y, x0, y0, fx, fz, gap) {
  const t = thingAt(s, x, y, x0, y0); if (!t || /^(roof|wall|tower|pal)$/.test(t.sort)) return null;
  for (const edge of [false, true]) {
    const P = useSpot(t, fx, fz, gap, edge); if (!P) return null; const cx = Math.round(P.x / 2), cy = Math.round(P.z / 2);
    if (Math.hypot(P.x - fx, P.z - fz) > ABORD.max || Math.max(Math.abs(P.x - x0 * 2), Math.abs(P.z - y0 * 2)) > ABORD.side) continue;
    if ((cx === x0 && cy === y0) || (cx === x && cy === y) || !(s.blocked && s.blocked(cx, cy)) || same(t, thingAt(s, cx, cy, x0, y0))) return P; // au bord d'une case que la chose elle-même ferme
  }
  const P = useSpot(t, fx, fz, gap, true); P.x = lim(P.x, x0 * 2 - ABORD.own, x0 * 2 + ABORD.own); P.z = lim(P.z, y0 * 2 - ABORD.own, y0 * 2 + ABORD.own); // serré contre un mur voisin : le coin de sa case le plus près
  const ex = P.hx - P.x, ez = P.hz - P.z, l = Math.hypot(ex, ez); if (l > 0.3 && l < 1.4) { P.yaw = Math.atan2(ex, ez); return P; }
  return null;
}
// L'outil du métier à côté de (x0, y0) : l'enclume du forgeron, l'étal du marchand, la veine du piqueur, l'autel du prêtre, la meule de foin, le bois, le
// linge qui sèche (work_fit.js y mène celui dont le poste n'a rien). null : rien de tel.
const HAY = /^(haystack|prop_field)/, WOOD = /^(woodpile|prop_fresh_logs|log_fallen|stump|prop_stump)/, ORE = /^(ore_|prop_ore|rock_|rubble)/, KEG = /^(prop_barrel|prop_crate|int_table)/;
abordAt.TOOL = Object.freeze({ smith: /^forge_/, merchant: /^(market_stall|prop_cart|prop_crate)/, priest: /^(shrine|tombstone|int_altar)/, hewer: /^(ore_|prop_ore)/, miner: ORE, lumber: WOOD, logger: WOOD, timberman: WOOD,
  peasant: HAY, farmer: HAY, groom: /^(haystack|fence_wood)/, mason: /^(rubble|ruin_|pillar|statue|rock_|prop_barricade)/, miller: /^(prop_cart|prop_barrel|prop_crate)/, innkeeper: KEG, home: /^(laundry_line|prop_well|prop_barrel|prop_firepit|campfire|int_table|int_bench|prop_crate)/,
  herbalist: /^(laundry_line|prop_barrel|prop_crate|int_table|int_alchemy|mushroom)/, hunter: /^(woodpile|log_fallen|stump|prop_crate|campfire|prop_firepit)/, fisher: /^(boat_|prop_barrel|prop_crate)/, ...TX.tool });
abordAt.tool = (s, trade, x0, y0, fx, fz) => {
  const re = abordAt.TOOL[trade]; if (!re) return null;
  for (let q = 0; q < 9; q++) { const x = x0 + (q % 3) - 1, y = y0 + ((q / 3) | 0) - 1, t = q === 4 ? null : thingAt(s, x, y, x0, y0); if (t && re.test(t.k)) { const P = abordAt(s, x, y, x0, y0, fx, fz); if (P) return P; } }
  return null;
};
