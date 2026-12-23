// www/src/settle_wall.js — La muraille occupe les cases où elle est dessinée, et elles seules (pur : 0 DOM/Three/aléa). Le tracé d'une enceinte
// arrondit une ligne à la grille : une case de trop au coin d'un biais donnait un bout de mur isolé au pied du rempart, et une rue qui
// touchait cette case y ouvrait un portail en pleine ville, devant un mur fermé ; un bout de rue qui venait buter sur le mur d'un fort y
// perçait une porte qui ne menait nulle part. Passe après que tout est posé (settlement.js) : maisons,
// rues, portes et jardins ne bougent pas.
import { TC, put, at } from './settle_grid.js';

const TOP = 1.03, OFF = 0.62, SPAN = 1.3; // étirement d'un pan par case de long ; au-delà de 1,24 m de l'axe, la case n'est plus sous le mur ; on ne regarde que les abords (cases)
// Distance (cases) de la case (x, y) au pan de mur le plus proche.
function toWall(W, x, y) {
  let b = 9; for (const w of W) { const dx = x - w.x, dy = y - w.y; if (Math.abs(dx) + Math.abs(dy) > 5) continue; const c = Math.cos(w.rot), s = -Math.sin(w.rot); const d = Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - w.sx / TOP / 2), dy * c - dx * s); if (d < b) { b = d; toWall.near = w; } }
  return b;
}
const leads = (w, x, y) => { // au-delà du mur, de ce côté : une rue, une route, un sentier ?
  const nx = -Math.sin(w.rot), ny = -Math.cos(w.rot); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const v = at(x + i, y + j); if (i * nx + j * ny > 0.9 && v >= TC.ROAD && v !== TC.GATE) return true; } return false;
};
// Un sentier qui touche le mur n'y perce une poterne que s'il continue de l'autre côté (settle_plan.posterns).
export function fitWall(t) {
  const W = t.walls.filter((w) => w.k === 'wall' || w.k === 'pal'), G = t.walls.filter((w) => w.k === 'gate'), cs = t.spots && t.spots.castle, R = (t.plan ? t.plan.W * 1.45 : t.r) + 3, out = []; if (!W.length) return 0;
  for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) {
    const c = at(x, y); if (c !== TC.WALL && c !== TC.GATE && (t.plan || c > TC.CLEAR)) continue;
    const g = G.find((w) => Math.hypot(w.x - x, w.y - y) < 2.4);
    if (g && !t.plan && c >= TC.WALL && Math.abs((x - g.x) * Math.cos(g.a) + (y - g.y) * Math.sin(g.a)) > 0.56 && toWall(W, x, y) > 0.56) out.push(x, y, c === TC.WALL ? TC.CLEAR : TC.STREET); // devant ou derrière la porte d'un fort : la rue
    if (g || (cs && cs.R && Math.hypot(x - cs.x, y - cs.y) < cs.R + 2)) continue; // autour d'une porte : gate_frame.js ; anneau du château : settle_castle
    const d = toWall(W, x, y); if (c === TC.GATE && d <= OFF) { if (!leads(toWall.near, x, y)) out.push(x, y, TC.WALL); continue; }
    if (c === TC.WALL || c === TC.GATE) { if (d > (t.plan ? OFF : 0.56) && d < SPAN) out.push(x, y, c === TC.WALL ? (t.plan ? TC.TOWN : TC.CLEAR) : TC.STREET); } else if (d <= 0.525) out.push(x, y, TC.WALL); // enceinte ovale : elle ferme aussi les cases que son arrondi avait manquées
  }
  for (let i = 0; i < out.length; i += 3) put.set(out[i], out[i + 1], out[i + 2]); return out.length / 3;
}
fitWall.leads = leads;
