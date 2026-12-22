// www/src/gfx_garden.js — Pièces des jardins clos à poser avec le bourg (gfx_town.put : instances par modèle, posées sur le relief) :
// objets de cour et rangs de potager (t.garden, garden_fill.js), et haies vives : des buissons serrés le long de chaque travée,
// taille et rotation tirées, jamais deux pareils côte à côte. Un buisson garde sa taille de la flore (aucune mesure écrite ici).
import { hf } from './settle_grid.js';

const BUSH = ['bush_01', 'bush_02', 'bush_03'], PAS = 0.56; // cases entre deux buissons d'une haie
export function gardenPieces(t) {
  const out = (t.garden || []).slice();
  for (const run of t.fences || []) {
    if (run.k !== 'hedge') continue; const q = run.q;
    for (let i = 0; i < q.length; i += 3) if (q[i + 2] & 1) {
      const j = i + 3 < q.length ? i + 3 : 0, dx = q[j] - q[i], dy = q[j + 1] - q[i + 1], n = Math.max(1, Math.round(Math.hypot(dx, dy) / PAS));
      for (let u = 0; u < n; u++) { const x = q[i] + dx * (u + 0.5) / n, y = q[i + 1] + dy * (u + 0.5) / n, h = hf(Math.round(x * 9), Math.round(y * 9), 0x91); out.push({ m: BUSH[(h * 3) | 0], x, y, rot: h * 40, s: 0.78 + hf(Math.round(y * 9), Math.round(x * 9), 0x92) * 0.24 }); }
    }
  }
  return out;
}
