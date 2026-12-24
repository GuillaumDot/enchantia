// www/src/settle_quarry.js — Les carrières à ciel ouvert (pur) : ce que la zone promet se trouve toujours, quel que soit le relief que la graine lui a
// donné. Deux dans les Terres Basses (cuivre, charbon de surface), une dans les Marches (fer) : un fer à cheval de roche taillé dans un tertre
// (landform.js, « pit »), son filon à même le sol, un sentier jusqu'à la route. Posées par settle_master.layMaster, dans OUTER (kind 'quarry').
//   layQuarries(h)            h : outils de settle_master { lay, P, seat }, et towns, sites, roads, done
//   quarryAt(seed, x, y)      '' ou la clé du filon d'une case de carrière ('stone' : roche nue) ; lu par grid.genCell (ORE, ROCK) et zone_res.veinOf
import { TC, hf, put, at, disk } from './settle_grid.js';
import { trail } from './settle_trail.js';

export const QUARRY = Object.freeze({ r: 7, wide: 9, open: 0.8, ore: 0.36, near: 45, list: Object.freeze([[2, 'copper', 'Carrière de cuivre'], [2, 'coal', 'Carrière de charbon'], [3, 'iron', 'Carrière de fer']]) }); // cases : rayon, emprise ; open : demi-angle de l'entrée (rad) ; ore : part de filon dans la roche ; near : distance voulue à un bourg de la zone
const CELL = new Map(), K = (x, y) => (x + 4096) * 8192 + y + 4096;
export const quarryAt = (seed, x, y) => (seed === hf.seed ? CELL.get(K(x, y)) || '' : '');

export function layQuarries({ lay, P, seat, towns, sites, roads, done }) {
  QUARRY.list.forEach(([z, ore, name], n) => {
    const s = seat(z, { wide: QUARRY.wide, near: QUARRY.near }, towns, sites, roads); if (!s) return;
    const t = lay('carriere_' + ore, name, 'quarry', s.x, s.y, QUARRY.r, z), a = Math.atan2(s.g[1] - s.y, s.g[0] - s.x), on = (d, b) => [t.x + Math.cos(a + b) * d, t.y + Math.sin(a + b) * d]; t.face = a; t.pit = 1; t.ore = ore;
    for (let j = -QUARRY.r; j <= QUARRY.r; j++) for (let i = -QUARRY.r; i <= QUARRY.r; i++) {
      const d = Math.hypot(i, j), b = Math.abs(Math.atan2(Math.sin(Math.atan2(j, i) - a), Math.cos(Math.atan2(j, i) - a))), x = t.x + i, y = t.y + j; if (d > QUARRY.r) continue;
      if (d < 3.4 || b < QUARRY.open) { if (d < 5.5) put(x, y, TC.YARD); continue; } if (at(x, y) > TC.CLEAR) continue; // le carreau, l'entrée
      CELL.set(K(x, y), d < 6.4 && hf(x, y, 0x9c1 + n) < QUARRY.ore ? ore : 'stone');
    }
    P(t, 'prop_cart_02', ...on(1.8, 0.5), a + 1.2); P(t, 'rubble_pile', ...on(2.6, 2.4), 1, 0.8); P(t, 'rubble_pile', ...on(2.8, -2.2), 2.2, 0.7); P(t, 'prop_crate_02', ...on(2.7, -1.1), 0.6); P(t, 'prop_lantern', ...on(3, 1.2));
    if (s.g.d < 120) t.path = trail(roads, ...on(5, 0), s.g[0], s.g[1], t.id, 0); done.push(t); disk(...on(4.6, 0), 1.2, TC.YARD);
  });
}
