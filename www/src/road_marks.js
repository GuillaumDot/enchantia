// www/src/road_marks.js — Jalons des routes (pur) : bornes de pierre régulières sur l'accotement, lanternes aux abords des
// bourgs, cairns le long des sentiers vers les lieux de regroupement. On suit la route à l'oeil, de jour comme de nuit.
// Tronçons {x, y, r, batch:{clé:[{x, y, rot, sx, sz}]}} construits à l'approche par gfx_road_marks.js (InstancedMesh).
import { ROADS, SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { TC, at } from './settle_grid.js';

const STEP = 14, LAMP = 5, NEAR = 16, PATH = 6, CHUNK = 10;
export const ROAD_MARKS = [];

function edgeDist(x, y) { // distance (cases) au bord du bourg le plus proche
  let d = 1e9; for (const t of SETTLEMENTS) d = Math.min(d, Math.hypot(t.x - x, t.y - y) - t.r); return d;
}

function walk(cells, off, every, pick, out) { // pose un jalon toutes les `every` cases, côté alterné, sur une case libre
  let acc = every * 0.5, side = 1;
  for (let i = 2; i < cells.length - 2; i += 2) {
    const k = pick(cells[i], cells[i + 1]); if (!k) { acc = every * 0.5; continue; }
    if ((acc += 1) < k.every) continue;
    const dx = cells[i + 2] - cells[i - 2], dy = cells[i + 3] - cells[i - 1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const x = cells[i] + nx * off * side, y = cells[i + 1] + ny * off * side;
    if (at(x, y) > TC.CLEAR) continue; // jamais sur la chaussée ni dans une cour
    out.push({ k: k.k, x, y, rot: Math.atan2(dx, dy), sx: k.sx, sz: k.sx }); acc = 0; side = -side;
  }
}

function chunks(list) { // regroupe les jalons consécutifs : quelques draw calls, masqués à distance
  for (let i = 0; i < list.length; i += CHUNK) {
    const part = list.slice(i, i + CHUNK), x = part.reduce((a, p) => a + p.x, 0) / part.length, y = part.reduce((a, p) => a + p.y, 0) / part.length;
    const t = { x, y, r: Math.max(...part.map((p) => Math.hypot(p.x - x, p.y - y))), batch: {} };
    for (const p of part) (t.batch[p.k] || (t.batch[p.k] = [])).push(p);
    ROAD_MARKS.push(t);
  }
}

for (const r of ROADS) {
  const out = [];
  walk(r.cells, r.wide ? 2.6 : 2, STEP, (x, y) => { const d = edgeDist(x, y); return d < 1 ? null : d < NEAR ? { k: 'prop_lantern', every: LAMP, sx: 1.15 } : { k: 'pillar_broken', every: STEP, sx: 0.5 }; }, out);
  chunks(out);
}
for (const t of SITES) if (t.path) { // sentier vers un lieu de regroupement : cairns, lanternes à l'arrivée
  const out = [];
  walk(t.path, 1.8, PATH, (x, y) => (Math.hypot(t.x - x, t.y - y) < t.r + 4 ? { k: 'prop_lantern', every: 4, sx: 1.1 } : { k: 'rubble_pile', every: PATH, sx: 0.32 }), out);
  chunks(out);
}
