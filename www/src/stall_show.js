// www/src/stall_show.js — La marchandise posée sur le comptoir (pur, 0 DOM/Three/aléa) : où va chaque objet. Ce que le vendeur a
// vraiment en réserve (stall_hero.laidOut), autant d'exemplaires qu'il en reste jusqu'à SHOW.most, en deux rangs : vendu, l'objet n'y est
// plus. Le bout du comptoir côté +X reste libre (on y monte, on y paie).
//   layGoods(L, size)   L : [[objet, n], …] ; size(k) -> { w, h, d } en m, une fois à sa taille d'étal
//                       -> { at: [[objet, x, y, z, lacet], …], trays: [[x, z, w, d], …] } dans le repère de l'étal
export const SHOW = Object.freeze({ top: 0.9, x0: -1.36, x1: 1.02, rows: [-0.2, 0.19], deep: 0.36, most: 6, long: 0.5, gap: 0.05, tray: 0.03 });
const per = (k) => (/^(arrow|bolt)$/.test(k) ? 5 : 1); // une botte de flèches en montre cinq
const LOOSE = /^(bread|egg|berries|mushroom|fish|meat|roast|jerky|turnip|cabbage|cheese|pie|bandage)$/; // présenté dans un plateau
const jit = (i, k) => (((i * 73 + k * 151) % 17) / 17 - 0.5); // écart fixe : le même étal se redessine à l'identique

function block(k, n, q, tight) { // les exemplaires d'une sorte, serrés : { w, C: [[x, y, z, lacet]], tray }
  const c = Math.min(SHOW.most, Math.ceil(n / per(k))), tray = LOOSE.test(k), deep = SHOW.deep - (tray ? 0.04 : 0), rows = Math.max(1, Math.min(4, Math.floor(deep / Math.max(q.d * 1.04, 0.04)))), long = q.w > (tight ? SHOW.long : 0.7);
  const cols = Math.max(1, Math.min(long ? 1 : q.w > SHOW.long ? 2 : 3, Math.ceil(c / rows))), C = [];
  for (let i = 0; i < c; i++) { const lay = Math.floor(i / (cols * rows)), j = i % (cols * rows), nx = Math.min(cols, c - lay * cols * rows), a = j % cols, b = Math.floor(j / cols), nb = Math.ceil(Math.min(cols * rows, c - lay * cols * rows) / cols);
    C.push([(a - (Math.min(cols, nx) - 1) / 2) * q.w * 1.04, (tray ? SHOW.tray : 0) + lay * q.h * 0.86, (b - (nb - 1) / 2) * Math.min(q.d * 1.04, deep / Math.max(1, nb)), jit(i, k.length) * (long ? 0.08 : 0.3)]); }
  return { k, w: cols * q.w * 1.04 + (tray ? 0.06 : 0), C, tray };
}
export function layGoods(L, size, tight = false) { // tight : tout ne tient pas à l'aise, on empile
  const R = SHOW.rows.map((z) => ({ z, w: 0, B: [] })), wide = SHOW.x1 - SHOW.x0, out = { at: [], trays: [] };
  for (const [k, n] of L) {
    if (!(n > 0)) continue; const b = block(k, n, size(k), tight), r = R[0].w <= R[1].w ? R[0] : R[1], o = r === R[0] ? R[1] : R[0], t = r.w + b.w <= wide ? r : o.w + b.w <= wide ? o : null; if (!t) { if (!tight) return layGoods(L, size, true); continue; } // plus de place : il reste dans la caisse
    t.B.push(b); t.w += b.w + SHOW.gap;
  }
  for (const r of R) { const free = Math.max(0, wide - r.w), g = free / (r.B.length + 1); let x = SHOW.x0 + g;
    for (const b of r.B) { const cx = x + b.w / 2; for (const [dx, y, dz, a] of b.C) out.at.push([b.k, cx + dx, SHOW.top + y, r.z + dz, a]); if (b.tray) out.trays.push([cx, r.z, b.w, SHOW.deep]); x += b.w + SHOW.gap + g; } }
  return out;
}
