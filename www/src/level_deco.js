// www/src/level_deco.js — Ce qui éclaire et perce les murs d'un étage ou d'une cave (pur) : des croisées en haut, une travée sur deux, jamais derrière un
// meuble haut ; des torches en bas, assez pour y voir, et une ou deux à l'étage. Même forme que decor.decorOf : { k, x, y, h, rot, sc, wall }.
import { FOOT_DATA } from './foot_data.js';
import { roomSpots } from './interiors.js';

const E = 0.48;
export function levelDecor(r, k = r.lv) {
  const L = r.levels && r.levels.get(k), out = []; if (!L || !k) return out;
  const w = r.w || 3, dp = r.dp || 3, hw = (w - 1) >> 1, z0 = 2 - dp, bays = [];
  for (let j = 0; j < dp; j++) for (const s of [-1, 1]) bays.push([s * hw, 1 - j, -s, 0, j + (s > 0 ? 1 : 0)]);
  for (let x = -hw; x <= hw; x++) bays.push([x, z0, 0, 1, x + hw + 1], [x, 1, 0, -1, x + hw]);
  const high = (p, h) => L.items.some((it) => (FOOT_DATA[it.k] || [0, 0, 0, 0, 1])[4] * it.sc * (it.sy || 1) > h + 0.1 && Math.hypot(it.x - p.x, it.y - p.y) < 0.75);
  const hang = ([lx, lz, nx, nz], m, h, sc, low = h) => { const p = roomSpots.local(r, lx - nx * E, lz - nz * E, nx, nz); if (high(p, low)) return false; out.push({ k: m, x: p.x, y: p.y, h, rot: p.rot, sc, tilt: 0, tint: null, why: '', wall: 1 }); return true; };
  const cap = k < 0 ? Math.min(6, 2 + ((w * dp) >> 3)) : w * dp > 20 ? 2 : 1, n = bays.length, step = Math.max(1, Math.floor(n / cap)); let lit = 0;
  for (let i = 0; i < n && lit < cap; i++) { const b = bays[(i * step + ((i / cap) | 0) + 1) % n]; if (b && !b.lit && hang(b, 'torch_wall', 1.5, 1, 1.3)) { b.lit = 1; lit++; } }
  if (k > 0) for (const b of bays) if (!b.lit && b[4] % 2 === 0) hang(b, 'int_window', L.h > 2.45 ? 0.95 : 0.8, L.h > 2.45 ? 0.95 : 0.8);
  return out;
}
