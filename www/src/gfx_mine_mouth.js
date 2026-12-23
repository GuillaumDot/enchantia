// www/src/gfx_mine_mouth.js — Les bouches des mines dans le paysage (Three). Celles où l'on travaille viennent avec le décor de leur lieu (gfx_town.js) ;
// ici, les vieilles mines des vallées et des monts, et celles qu'on ouvre en jeu : l'entrée taillée dans le versant, posée comme une maison sur la
// pente (gfx_found.js), quelques gravats de part et d'autre. Dessinées à portée de vue seulement, retirées quand on s'éloigne.
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { ugOf } from './mine_map.js';
import { footOf } from './gfx_found.js';

const NEAR = 46, FAR = 56, cheb = (a, b, c, d) => Math.max(Math.abs(a - c), Math.abs(b - d));

function fit(ctx, rec, key, list, root) { // chaque pièce épouse le relief ; un soubassement comble le vide sous l'entrée
  const pl = []; footOf.fit(ctx.grid, key, footOf(key, root), list, pl);
  for (const q of list) { q.a.position.y = q.h; if (q.tx || q.tz) q.a.rotation.set(q.tx, q.a.rotation.y, q.tz, 'YXZ'); }
  const im = key === 'cave_entrance' ? footOf.plinths(pl) : null; if (im) { const g = new THREE.Group(); g.add(im); ctx.scene.add(g); rec.g.push(g); }
}

function raise(ctx, U) {
  const rec = { U, a: [], g: [], dead: false }, m = U.m, [cx, cy] = m.cave, [ix, iy] = m.in, rot = Math.atan2(-ix, -iy), h = hash2D(cx, cy, 0x90d) >>> 0;
  const want = { cave_entrance: [[cx, cy, rot, 1]], rubble_pile: [-1, 1].map((d, i) => [cx - iy * d * 2.1 + ix * 0.5, cy + ix * d * 2.1 + iy * 0.5, (h >>> (i * 5)) % 6, 0.8]) }; // les gravats tiennent dans les cases fermées des flancs
  for (const key in want) ctx.townLoad(key).then((root) => {
    if (!root || rec.dead) return; const list = [];
    for (const [x, y, r, sx] of want[key]) { const a = ctx.townSpawn(ctx, key, x * 2, y * 2, r); if (!a) continue; a.scale.setScalar(sx); a.userData.vr = 120; rec.a.push(a); list.push({ a, x, y, rot: r, sx }); }
    fit(ctx, rec, key, list, root);
  }, () => null);
  return rec;
}
function raze(ctx, rec) { rec.dead = true; const gone = new Set(rec.a); for (const a of rec.a) ctx.scene.remove(a); for (const g of rec.g) { ctx.scene.remove(g); for (const im of g.children) if (im.dispose) im.dispose(); } ctx.setPieces = (ctx.setPieces || []).filter((a) => !gone.has(a)); }

// À chaque image où le héros est au jour (gfx_mine.stepMineGfx) : ne regarde que quand il change de case, ou quand une mine s'ouvre.
export function stepMouths(ctx, s, x, y) {
  if (!ctx.townSpawn || !ctx.townLoad) return 0; const R = ugOf(s), M = ctx.mouths || (ctx.mouths = { by: new Map(), k: NaN, R: null }), k = x * 4096 + y; if (M.k === k && M.R === R) return M.by.size; M.k = k; M.R = R;
  for (const [key, rec] of M.by) if (!R.by.has(key) || cheb(rec.U.m.cave[0], rec.U.m.cave[1], x, y) > FAR) { raze(ctx, rec); M.by.delete(key); }
  for (const U of R.list) if ((U.wild || U.made) && !M.by.has(U.key) && cheb(U.m.cave[0], U.m.cave[1], x, y) <= NEAR) M.by.set(U.key, raise(ctx, U));
  return M.by.size;
}
