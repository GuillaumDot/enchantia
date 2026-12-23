// www/src/stair_spot.js — Où passe la cage d'escalier d'une pièce déjà meublée (pur) : une case libre contre un mur, jamais l'entrée ni la case devant
// elle, et telle que le reste de la pièce se parcourt encore et que chaque meuble se sert encore. Aucun meuble ne bouge : les parties en cours gardent
// leurs lits et leurs coffres. La même case sert à tous les niveaux. stairSpot(r, L, shut(case) fermée par une emprise) -> { x, y, n: [nx, ny] vers la pièce } ou null (pas d'étage).
const D4 = [[0, 1], [1, 0], [-1, 0], [0, -1]], D8 = [...D4, [1, 1], [-1, 1], [1, -1], [-1, -1]], K = (x, y) => (x + 4096) * 8192 + (y + 4096);

export function stairSpot(r, L, shut) {
  if (!r.in) return null;
  const cells = new Set(r.cells.map((c) => K(c[0], c[1]))), open = new Set(L.free.filter((c) => !shut(c)).map((c) => K(c[0], c[1]))), [ix, iy] = r.in, [dx, dy] = r.d, use = L.items.filter((q) => q.use && q.use !== 'table');
  let best = null, bs = -99;
  for (let pass = 0; pass < 3 && !best; pass++) for (const [x, y] of L.free) { // pièce serrée : un rangement ne se prend plus que depuis la marche, puis l'escalier quitte le mur
    const c = K(x, y); if (!open.has(c) || (x === ix && y === iy) || (x === ix - dx && y === iy - dy)) continue;
    const wall = D4.filter(([a, b]) => !cells.has(K(x + a, y + b))), side = D4.filter(([a, b]) => open.has(K(x + a, y + b))); if ((!wall.length && pass < 2) || !side.length) continue;
    const seen = new Set([K(ix, iy)]), q = [[ix, iy]]; while (q.length) { const [a, b] = q.pop(); for (const [i, j] of D4) { const k = K(a + i, b + j); if (k !== c && open.has(k) && !seen.has(k)) { seen.add(k); q.push([a + i, b + j]); } } }
    if (seen.size !== open.size - 1 || !use.every((it) => D8.some(([a, b]) => { const k = K(it.cx + a, it.cy + b); return seen.has(k) || (k === c && (pass > 1 || (pass && it.use === 'store'))); }))) continue;
    const n = side.find(([a, b]) => wall.some(([i, j]) => i === -a && j === -b)) || side[0], front = use.filter((it) => Math.round(it.cx + Math.sin(it.rot)) === x && Math.round(it.cy + Math.cos(it.rot)) === y).length;
    const lx = Math.abs((x - r.x) * dy - (y - r.y) * dx), back = Math.abs((x - ix) * dx + (y - iy) * dy), sc = (wall.length > 1 ? 3 : 0) + (wall.some(([i, j]) => i === -n[0] && j === -n[1]) ? 2 : 0) + (n[0] + n[1] > 0 ? 2.5 : 0) - front * 1.5 + lx * 0.4 + back * 0.15 + ((x * 7 + y * 13) & 3) * 0.01;
    if (sc > bs) { bs = sc; best = { x, y, n }; } // un coin, dos au mur du nord ou de l'ouest (la vue de départ regarde là : la volée ne cache personne), loin de l'axe de la porte et du devant d'un meuble
  }
  return best;
}
