// www/src/way_map.js — Les chemins construits sur la carte au fusain (rendu 2D) : route et parvis d'un trait plein comme les routes du pays,
// sentier en pointillés ; un chantier ouvert se devine, plus pâle, là où il reste à faire. line(pts) : le tracé de ui_map (cases découvertes seules).
import { waysOf, ptsOf } from './ways.js';

export function drawWays(s, g, z, line) {
  const L = waysOf(s); if (!L.length) return 0; const T = g.globalAlpha;
  for (const q of L) {
    const P = q.k === 'court' ? [[q.x - 0.5, q.y + (q.h - 1) / 2], [q.x + q.w - 0.5, q.y + (q.h - 1) / 2]] : ptsOf(q), n = P.length, open = q.d === undefined, thick = q.k === 'road' ? 1.1 : q.k === 'court' ? q.h : 0.7, w = Math.max(q.k === 'road' ? 1.8 : 1.2, z * thick);
    const run = (pts, a) => { if (pts.length < 2) return; g.globalAlpha = T * a; if (q.k === 'trail') { g.setLineDash([4, 3]); g.strokeStyle = 'rgba(96,62,30,.85)'; g.lineWidth = w; line(pts); return; } g.setLineDash([]); g.strokeStyle = 'rgba(70,44,20,.85)'; g.lineWidth = w + 2.4; line(pts); g.strokeStyle = q.k === 'court' ? 'rgba(196,188,170,.95)' : 'rgba(214,180,128,.95)'; g.lineWidth = w; line(pts); };
    if (!open || q.k === 'court') { const cap = g.lineCap; if (q.k === 'court') g.lineCap = 'butt'; run(P, open ? 0.35 : 1); g.lineCap = cap; continue; } // un parvis : un rectangle, bords francs
    run(P.slice(0, q.a + 1), 1); run(P.slice(Math.max(0, n - q.b - 1)), 1); run(P.slice(Math.max(0, q.a), n - q.b), 0.35);
  }
  g.globalAlpha = T; g.setLineDash([]); return L.length;
}
