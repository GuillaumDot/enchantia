// www/src/pass_keep.js — Jamais fermer le seul passage (pur, headless, 0 aléa). Avant de poser, de ranger ou de bâtir sur une case, on regarde si
// les gens y passent et n'ont pas d'autre chemin : closesPass groupe les cases libres autour, puis cherche si on va de l'un à l'autre sans
// elle, à neuf cases à la ronde. Un renfoncement de deux cases n'est pas un passage. Lu par tote.js (où poser), haul.js (où ranger, ce qui
// gêne le passage). On peut toujours pousser une caisse à travers une ruelle : c'est l'y laisser qui gêne, et quelqu'un vient l'ôter.
const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]], D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const PASS = Object.freeze({ R: 9, nodes: 380, pocket: 3 }); // rayon du tour qu'on accepte de faire ; cases lues ; en dessous, un recoin

// Fermer (x, y) couperait-il en deux ce qui communiquait par là ? skip(x, y) : cases à tenir pour libres (l'objet qu'on déplace, là où il est).
export function closesPass(s, x, y, skip = null) {
  const free = (a, b) => !(a === x && b === y) && ((skip && skip(a, b)) || !s.blocked(a, b)), f = RING.map(([a, b]) => free(x + a, y + b)), g = new Array(8).fill(-1); let n = 0;
  for (let k = 0; k < 8; k++) if (f[k] && g[k] < 0 && (!(k & 1) || f[(k + 7) & 7] || f[(k + 1) & 7])) { // un coin libre entre deux murs ne mène nulle part
    const id = n++, todo = [k]; while (todo.length) { const q = todo.pop(); if (g[q] >= 0 || !f[q]) continue; g[q] = id; todo.push((q + 1) & 7, (q + 7) & 7); }
  }
  if (n < 2) return false; // une seule rive : on passe à côté
  const sizes = []; // chaque rive s'étend jusqu'à en toucher une autre
  for (let k = 0; k < 8; k++) {
    if (g[k] < 0 || sizes[g[k]] !== undefined) continue; const id = g[k], q = [[x + RING[k][0], y + RING[k][1]]], seen = new Set([q[0][0] * 4096 + q[0][1]]); let met = false;
    for (let h = 0; h < q.length && q.length < PASS.nodes && !met; h++) for (const [a, b] of D4) {
      const nx = q[h][0] + a, ny = q[h][1] + b, key = nx * 4096 + ny; if (seen.has(key) || Math.abs(nx - x) > PASS.R || Math.abs(ny - y) > PASS.R || !free(nx, ny)) continue;
      seen.add(key); q.push([nx, ny]); const r = RING.findIndex(([p, t]) => x + p === nx && y + t === ny); if (r >= 0 && g[r] >= 0 && g[r] !== id) { met = true; break; }
    }
    sizes[id] = met ? -1 : q.length;
  }
  return sizes.filter((v) => v === -1 || v >= PASS.pocket).length >= 2 && sizes.some((v) => v >= PASS.pocket);
}
