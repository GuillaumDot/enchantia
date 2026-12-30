// www/src/trace_fx.js — Les traces à l'image (rendu) : chope vide, os rongé, cruche brisée et sa flaque, là où traces.js les a laissées ; une
// petite pièce par trace, faite une fois (gfx_carry_kit.bakeKit) et partagée. syncTraces est appelé avec les ouvrages (gfx_build.js, deux fois
// par seconde) : ce qui a été ramassé disparaît avec la main qui le prend.
import { put, bakeKit, kitMesh, BOX, CYL, SPH, TOR, KC, METAL } from './gfx_carry_kit.js';
import { groundSmooth } from './loco.js';
import { roomById } from './interiors.js';
import { tracesOf } from './traces.js';
import { drawPasses } from './gfx_passes.js';

const CLAY = 0x5e3c28, IN = 0x3a261a, BEER = 0x3a2c18, BONE = 0xcfc4a6, FAR2 = 30 * 30;
const SHAPE = {
  mug: (L) => { put(L, CYL(10, 0.045, 0.05), KC.wood, 0, 0.065, 0, 1, 0.13, 1); put(L, CYL(10, 0.037, 0.037), IN, 0, 0.128, 0, 1, 0.006, 1); for (const y of [0.03, 0.1]) put(L, TOR(0.06, 12), METAL.iron, 0, y, 0, 0.049, 0.049, 0.049, Math.PI / 2, 0, 0, 1); put(L, TOR(0.2, 8, Math.PI), KC.wood, 0.045, 0.065, 0, 0.035, 0.035, 0.035, 0, 0, -Math.PI / 2); },
  bone: (L) => { put(L, CYL(6, 0.012, 0.012), BONE, 0, 0.018, 0, 1, 0.16, 1, Math.PI / 2, 0.3, 0); for (const z of [-0.08, 0.08]) for (const x of [-0.014, 0.014]) put(L, SPH(6, 4), BONE, x, 0.02, z, 0.02, 0.018, 0.02); put(L, SPH(5, 4), 0x9a7c50, 0.1, 0.012, 0.03, 0.03, 0.014, 0.024); },
  shard: (L) => { const P = [[0, 0, 0.5, 0.1], [0.12, 0.05, 1.4, 0.07], [-0.1, 0.09, 2.3, 0.08], [0.04, -0.13, 0.2, 0.06], [-0.13, -0.06, 3, 0.05], [0.19, -0.08, 1.9, 0.04]]; for (const [x, z, r, a] of P) put(L, BOX(), CLAY, x, 0.018, z, a, 0.014, a * 0.7, 0.25 * Math.sin(r * 5), r, 0.2 * Math.cos(r * 3)); put(L, TOR(0.18, 9, Math.PI * 1.2), CLAY, 0.02, 0.04, 0.03, 0.055, 0.055, 0.055, Math.PI / 2 - 0.3, 0, 0.7); },
  spill: (L) => { put(L, CYL(14, 1, 1), BEER, 0, 0.004, 0, 0.34, 0.006, 0.27); put(L, CYL(10, 1, 1), BEER, 0.26, 0.004, 0.12, 0.15, 0.006, 0.12); put(L, CYL(8, 1, 1), BEER, -0.22, 0.004, -0.2, 0.09, 0.006, 0.1); }
};

function make(q) { const L = []; SHAPE[q.k](L); const m = kitMesh(bakeKit('trace|' + q.k, L), 'Trace'); m.castShadow = q.k === 'mug'; m.receiveShadow = true; if (drawPasses.solid) drawPasses.solid(m); return m; }

export function syncTraces(ctx, s, p) {
  const M = ctx.traceM || (ctx.traceM = new Map()), seen = new Set();
  for (const q of tracesOf(s)) {
    if (!SHAPE[q.k] || (q.x - p.gridX) ** 2 + (q.y - p.gridY) ** 2 > FAR2) continue; seen.add(q.id); if (M.has(q.id)) continue;
    const r = q.room >= 0 ? roomById(q.room) : null, y = ctx.hmap ? (r ? groundSmooth.base(ctx.hmap, r.x, r.y) : groundSmooth(ctx.hmap, q.x * 2, q.y * 2)) : 0, m = make(q);
    m.position.set(q.x * 2, (Number.isFinite(y) ? y : 0) + q.h + (q.k === 'spill' ? 0.012 : 0), q.y * 2); m.rotation.y = q.rot; if (q.k === 'mug' && !q.h && q.id % 3 === 0) { m.rotation.z = Math.PI / 2; m.position.y += 0.05; } // une sur trois est couchée dans l'herbe
    ctx.scene.add(m); M.set(q.id, m);
  }
  for (const [id, m] of M) if (!seen.has(id)) { if (m.parent) m.parent.remove(m); M.delete(id); } // la pièce est partagée : rien à libérer
  return M.size;
}
