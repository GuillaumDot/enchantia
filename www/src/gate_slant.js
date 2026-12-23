// www/src/gate_slant.js — Portails en biais (pur : ni Three, ni page, ni aléa). Sur la grille, un rempart à 45° est un escalier de cases :
// la rue y passe d'une case à l'autre par leur coin, entre deux cases de mur ou de pile. La règle « pas de coin coupé » (collide.js)
// fermait donc la voûte à tout le monde : le pas droit dans l'axe d'un tel portail est permis (gate_frame.gateShut.slant).
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;

// F : cadres { x, y, nx, ny, through }. Rend slant(x0, y0, x, y) : ce pas en diagonale passe-t-il sous une voûte, dans son axe ?
export function slantOf(F) {
  const M = new Map();
  for (const f of F) if (Math.min(Math.abs(f.nx), Math.abs(f.ny)) > 0.5) for (const c of f.through) M.set(K(c[0], c[1]), Math.sign(f.nx * f.ny));
  return (x0, y0, x, y) => { const d = (x - x0) * (y - y0); return (d === 1 || d === -1) && (M.get(K(x0, y0)) === d || M.get(K(x, y)) === d); };
}
