// www/src/gfx_bridge.js — Ponts (Three) : pose, à l'approche du joueur, les ouvrages du plan (bridge_plan.js) en petites pièces selon
// leur genre (gfx_bridge_kit.js) ; toute case de pont qu'un tablier ne couvre pas (chaussée en escalier sur une diagonale, élargie
// au bord, pont bâti par quelqu'un) reçoit son plancher : on ne marche jamais sur un pont invisible. Une route qui ne fait que mordre
// la rive n'a ni planches ni tablier : c'est une berge remblayée (relief.js), et dans un bourg la route sur l'eau est un quai plein.
import { reliefCell } from './relief.js';
import { bridgeAt } from './bridge_plan.js';
import { hf } from './settle_grid.js';
import { bridgeKit, piece, hash } from './gfx_bridge_kit.js';

const C = 2, SEEN = 70, R = {}, K = (x, y) => (x + 4096) * 8192 + (y + 4096);
const span = (g, x, y) => { reliefCell(g, x, y, R); return R.water === R.water && R.walk > R.water + 0.1; };

function plank(ctx, x, y) { // une case de pont : 5 lames en travers du passage, à hauteur de marche ; pieu dans l'eau au bord
  const D = ctx.deck, k = K(x, y), g = ctx.grid; if (D.set.has(k)) return 0; D.set.add(k); D.count++;
  const q = span(g, x - 1, y) || span(g, x + 1, y) ? Math.PI / 2 : 0; span(g, x, y); const top = R.walk - 0.04, wl = R.water; // calé sur la case : les planchers voisins se jointent
  for (let b = 0; b < 5; b++) { const h = hash(x, y, b), off = (b - 2) * C / 5; piece(ctx, 'wood', x * C + off * Math.sin(q), top - 0.045 - h * 0.025, y * C + off * Math.cos(q), C * 1.02, 0.09, C / 5 - 0.035, q + (h - 0.5) * 0.05, 0, h); }
  if ((!span(g, x + 1, y) || !span(g, x - 1, y) || !span(g, x, y + 1) || !span(g, x, y - 1)) && hash(x, y, 7) < 0.6) piece(ctx, 'pile', x * C + (hash(x, y, 8) - 0.5) * 1.4, top - 0.06, y * C + (hash(x, y, 9) - 0.5) * 1.4, 1, top - wl + 0.9, 1, 0, 0, hash(x, y, 6)); // pieux de bord, plantés dans le lit
  return 1;
}

// Toutes les 20 images (gfx_town.townTick) : lit le pays par blocs de 8 x 8 autour du joueur (6 blocs neufs au plus par passage) et
// pose ce qui y passe l'eau. place(key, x, y, rot, sx, sz) pose un modèle (gfx_town.put). Rend le nombre d'ouvrages et de planchers.
export function bridgeTick(ctx, cx, cy, place) {
  const D = ctx.deck || (ctx.deck = { set: new Set(), scan: new Set(), built: new Map(), count: 0 }), g = ctx.grid, X = Math.floor(cx / 8), Y = Math.floor(cy / 8), rev = g.fallen ? g.fallen.rev | 0 : 0; let n = 0, k6 = 0;
  if ((D.rev ?? (D.rev = rev)) !== rev) { bridgeKit.clear(ctx); D.set.clear(); D.scan.clear(); D.built.clear(); D.count = 0; D.rev = rev; k6 = -43; } // un tablier est tombé ou reposé : les ouvrages d'alentour se rebâtissent d'un coup, sans les cases ôtées
  for (let r = 0; r <= 3 && k6 < 6; r++) for (let by = Y - r; by <= Y + r; by++) for (let bx = X - r; bx <= X + r; bx++) { // du plus près au plus loin
    const k = K(bx, by); if (k6 >= 6 || D.scan.has(k)) continue; D.scan.add(k); k6++;
    for (let y = by * 8; y < by * 8 + 8; y++) for (let x = bx * 8; x < bx * 8 + 8; x++) {
      if (!span(g, x, y)) continue; const b = bridgeAt(x, y) || bridgeAt.grand(x, y);
      if (b && b.line && !b.quay) { let on = D.built.get(b); if (!on) { D.built.set(b, on = bridgeKit(ctx, b, place)); n++; } if (on(x, y) || bridgeAt.grand(x, y)) continue; } // au ras du Grand Pont : son parapet, pas de planches
      n += plank(ctx, x, y);
    }
  }
  if (D.grand === undefined) D.grand = g.seed === hf.seed ? bridgeAt.grand.of() : null;
  const G = D.grand; if (G && !D.built.has(G) && Math.abs(cx - G.x0) < SEEN && cy > Math.min(G.y0, G.y1) - SEEN && cy < Math.max(G.y0, G.y1) + SEEN) { D.built.set(G, bridgeKit(ctx, G, place)); n++; } // le Grand Pont se voit de loin
  return n;
}
