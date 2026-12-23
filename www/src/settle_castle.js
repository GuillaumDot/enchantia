// www/src/settle_castle.js — Le château de la cité, où l'on entre (pur). L'enceinte ronde posée par settle_kits.castle (rayon 5) ne tenait
// que deux blocs pleins ; elle s'élargit vers le dehors, là où le pays est libre et sec, sans que sa porte bouge : la cour, la grande
// salle (trône, banquet, conseil) face à la porte, le logis du roi sur le côté. Les pièces du rempart gardent leur rang et leur modèle
// dans t.props (parties en cours) : elles se déplacent sur le nouveau tour ; les pans qui manquent vont dans spot.pans (gate_frame.js).
// Sortie : t.spots.castle { x, y, R, hall, home, pans } ; w.hall sur les deux bâtiments (même forme que settle_halls.js) ;
// spot.seat = la « parcelle » du logis royal { x, y, rot, door, hall } et spot.court celle de la grande salle (crown.manor, hall_life).
import { TC, cellAt, planted, put, disk } from './settle_grid.js';
import { hallCells, outOf } from './settle_halls.js';

const K = (x, y) => (x + 4096) * 8192 + (y + 4096), R0 = 5, TAU = Math.PI * 2, D4 = [[0, 1], [1, 0], [0, -1], [-1, 0]];
export const CASTLE = Object.freeze({ radii: [9, 8, 7, 6], hall: [[7, 7], [7, 6], [7, 5], [5, 6], [5, 5], [5, 4], [3, 4], [3, 3]], home: [[5, 4], [3, 5], [5, 3], [3, 4], [3, 3]] });

const off = (a, g) => Math.abs(((a - g) % TAU + TAU * 1.5) % TAU - Math.PI); // écart d'angle à la porte (cap g)
const ring = (cx, cy, R, g, gap) => { const S = new Set(), n = Math.round(TAU * R / 2) * 3; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; if (off(a, g) > gap / R) S.add(K(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R))); } return S; };

function room(t, s, R, wet) { // le tour élargi tient-il ? tout le terrain neuf libre, sec et sans objet d'un voisin
  const cx = s.x + Math.cos(s.a) * (R - R0), cy = s.y + Math.sin(s.a) * (R - R0), r = R + 1.2;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (Math.hypot(x - cx, y - cy) > r || Math.hypot(x - s.x, y - s.y) <= R0 + 1.4) continue;
    if (cellAt(x, y) > TC.TOWN || planted(x, y) || wet(x, y) || t.props.some((p) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < 0.7)) return null;
  }
  return [cx, cy];
}

export function growCastle(t, wet) {
  const s = t.spots && t.spots.castle; if (!s || !s.R) return null;
  const g = s.a + Math.PI, own = t.props.filter((p) => /^(castle_wall_z5|watchtower_z2)$/.test(p.k) && Math.hypot(p.x - s.x, p.y - s.y) < R0 + 0.6), works = t.works.filter((w) => w.kit === 'castle');
  let R = R0, c = [s.x, s.y]; for (const q of CASTLE.radii) { const b = room(t, s, q, wet); if (b) { R = q; c = b; break; } }
  const [cx, cy] = c, x0 = s.x, y0 = s.y, old = ring(x0, y0, R0, g, 1.5), wall = ring(cx, cy, R, g, 1.5);
  // La cour : l'ancien rempart et les deux anciens blocs rendent leurs cases, le nouveau tour prend les siennes.
  disk(cx, cy, R + 1.6, TC.TOWN);
  for (const k of old) if (!wall.has(k)) put.clear(((k / 8192) | 0) - 4096, (k % 8192) - 4096, TC.TOWN);
  for (const w of works) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) put.clear(w.x + i, w.y + j, TC.TOWN);
  for (const k of wall) put(((k / 8192) | 0) - 4096, (k % 8192) - 4096, TC.WALL);
  const n = Math.round(TAU * R / 2), at = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + TAU / n / 2; if (off(a, g) > 2.1 / R) at.push(a); }
  const T = own.filter((p) => p.k === 'watchtower_z2'), W = own.filter((p) => p.k !== 'watchtower_z2'), pose = (a) => ({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, rot: -a - Math.PI / 2 });
  at.sort((a, b) => off(a, g) - off(b, g)); const tw = new Set(T.map((_, i) => at[Math.min(at.length - 1, Math.round((i + 0.5) * at.length / T.length))])); // tours réparties de la porte au fond
  const pw = at.filter((a) => !tw.has(a)), ta = [...tw];
  T.forEach((p, i) => Object.assign(p, pose(ta[i]))); W.forEach((p, i) => { if (pw[i] !== undefined) Object.assign(p, pose(pw[i])); });
  s.pans = pw.slice(W.length).map((a) => ({ k: 'wall', ...pose(a), sx: 2.05 }));
  s.x = cx; s.y = cy; s.R = R; const f = t.flats.find((q) => q[0] === x0 && q[1] === y0); if (f) { f[0] = cx; f[1] = cy; f[2] = R + 3; f[3] = R + 1; }

  // Grande salle au fond, face à la porte ; puis le logis : chacun la plus belle taille qui laisse la cour ouverte devant sa porte.
  const gx = s.gate[0], gy = s.gate[1], ux = Math.cos(g), uy = Math.sin(g), taken = new Set();
  const lane = new Set(); for (let u = 0; u <= R - 1; u += 0.5) lane.add(K(Math.round(cx + ux * u), Math.round(cy + uy * u))); // de la cour à la porte
  const shut = ring(cx, cy, R, g, 0), IN = new Set(), q0 = [[Math.round(cx), Math.round(cy)]]; // le dedans : ce que le tour fermé retient
  while (q0.length) { const [x, y] = q0.pop(), k = K(x, y); if (IN.has(k) || shut.has(k) || Math.hypot(x - cx, y - cy) > R) continue; IN.add(k); for (const [a, b] of D4) q0.push([x + a, y + b]); }
  const inside = (x, y) => IN.has(K(x, y));
  const reach = (h, o) => { // du seuil o à la porte de l'enceinte, à pied (4 voisins), la salle h bâtie
    const S = new Set(h ? hallCells(h).map((q) => K(q[0], q[1])) : []), q = [o], seen = new Set([K(o[0], o[1])]); if (S.has(K(o[0], o[1]))) return false;
    while (q.length) { const [x, y] = q.pop(); if (Math.hypot(x - gx, y - gy) < 1.6) return true; for (const [a, b] of D4) { const X = x + a, Y = y + b, k = K(X, Y); if (!seen.has(k) && inside(X, Y) && !S.has(k) && !taken.has(k)) { seen.add(k); q.push([X, Y]); } } }
    return false;
  };
  const pick = (sizes, main) => { // la plus belle salle qui tient ; main : la grande salle déjà posée, quand on cherche la place du logis
    for (const [ww, dp] of sizes) {
      let best = null, bs = -1e9;
      for (const d of D4) for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
        const h = { x, y, d, w: ww, dp, col: 0 }, C = hallCells(h), o = outOf(h), mx = x - d[0] * (dp - 3) / 2, my = y - d[1] * (dp - 3) / 2, front = d[0] * ux + d[1] * uy;
        if (!inside(o[0], o[1]) || Math.hypot(o[0] - cx, o[1] - cy) > R - 1.4 || taken.has(K(o[0], o[1])) || (!main && front < 0.3) || !C.every(([a, b]) => inside(a, b) && !taken.has(K(a, b)) && (!main || !lane.has(K(a, b))) && Math.hypot(a - gx, b - gy) > 2.2)) continue;
        const deep = (gx - mx) * ux + (gy - my) * uy, side = Math.abs((mx - gx) * uy - (my - gy) * ux); let sc = front * 6 + deep * 1.2 - side * 0.8;
        if (main) { // le logis : à l'écart de la grande salle et de son parvis, tourné vers la cour
          const m = outOf(main), near = Math.min(...C.map(([a, b]) => Math.hypot(a - m[0], b - m[1]))); if (near < 2 || !reach(h, m)) continue;
          const wall = C.reduce((v, [a, b]) => v + D4.reduce((n, [i, j]) => n + (taken.has(K(a + i, b + j)) ? 1 : 0), 0), 0);
          sc = (d[0] * (cx - mx) + d[1] * (cy - my)) * 0.6 + Math.min(near, 5) * 0.5 - (wall ? 2 : 0) + Math.min(6, Math.hypot(mx - gx, my - gy)) * 0.4;
        }
        if (sc > bs && reach(h, o)) { bs = sc; best = h; }
      }
      if (best) return best;
    }
    return null;
  };
  const raise = (w, h) => { // le bâtiment w prend la salle h ; sans place, il n'est pas bâti
    if (!w) return null; if (!h) { t.works.splice(t.works.indexOf(w), 1); return null; }
    for (const [a, b] of hallCells(h)) { put.clear(a, b, TC.TOWN); put(a, b, TC.LOT); }
    Object.assign(w, { x: h.x, y: h.y, rot: Math.atan2(h.d[0], h.d[1]), hall: h }); return { x: h.x, y: h.y, rot: w.rot, door: outOf(h), hall: h };
  };
  let hall = null, home = null; // la plus grande salle qui laisse au roi son logis ; à défaut, la plus grande tout court
  for (const q of CASTLE.hall) { const h = pick([q], null); if (!h) continue; hall = hall || h; for (const c of hallCells(h)) taken.add(K(c[0], c[1])); home = pick(CASTLE.home, h); if (home) { hall = h; break; } taken.clear(); }
  s.court = raise(works[0], hall); s.seat = raise(works[1], home); if (s.court) s.keep = [s.court.x, s.court.y];
  taken.clear(); for (const h of [hall, home]) if (h) for (const c of hallCells(h)) taken.add(K(c[0], c[1]));
  const sills = [s.court, s.seat].filter(Boolean).map((q) => q.door);
  for (const p of t.props) if (/^(brazier_ruin|prop_well)$/.test(p.k) && Math.hypot(p.x - x0, p.y - y0) < R0) { // le brasero et le puits de la cour : hors des murs, loin des seuils, sans fermer le passage
    let b = null, bs = -1e9;
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const k = K(x, y), near = Math.min(4, ...sills.map((q) => Math.hypot(q[0] - x, q[1] - y))); if (!inside(x, y) || taken.has(k) || lane.has(k) || near < 1.1 || Math.hypot(x - cx, y - cy) > R - 0.9 || Math.hypot(x - gx, y - gy) < 2) continue;
      const sc = near * 2 - Math.hypot(x - p.x, y - p.y) * 0.5; if (sc <= bs) continue;
      taken.add(k); if (sills.every((q) => reach(null, q))) { bs = sc; b = [x, y]; } taken.delete(k);
    }
    if (b) { p.x = b[0]; p.y = b[1]; taken.add(K(b[0], b[1])); }
  }
  return s;
}
