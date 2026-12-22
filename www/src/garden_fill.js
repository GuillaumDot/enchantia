// www/src/garden_fill.js — Ce qu'on voit dans les cours et les jardins dit qui habite là (pur). Le métier de la maison (l.loc, l.shop,
// l.use) tire deux à quatre objets d'un bassin pondéré ; un potager est planté en rangs parallèles à la maison ; un jardin fleuri a
// son banc. Posé une fois les clôtures ajustées et les usages connus (settlement.js), dans t.garden = [{ m, x, y, rot, s }], à part de
// t.props : les rangs des objets déplaçables ne bougent pas. Jamais deux objets posés à l'identique, jamais rien sur un sentier, un
// portillon ou la rangée contre le mur ; un gros objet n'est posé que s'il ne coupe aucun passage (ses voisines libres se touchent).
import { TC, hf, cellAt, planted } from './settle_grid.js';
import { fenceAt } from './fence_line.js';
import { gardens, gardenAt, facing } from './settle_garden.js';

const POOL = { // bassins pondérés : un nom répété sort plus souvent
  wood: ['woodpile', 'woodpile', 'prop_fresh_logs_pile', 'prop_stump_notched', 'log_fallen_01'], hay: ['haystack', 'haystack', 'prop_cart', 'prop_barrel', 'prop_crate'],
  craft: ['prop_crate', 'prop_crate_02', 'prop_barrel', 'woodpile', 'int_bench'], inn: ['prop_barrel', 'prop_barrel_02', 'prop_barrel', 'int_bench', 'prop_cart_02'], store: ['prop_crate', 'prop_crate_02', 'prop_barrel_02', 'prop_cart'],
  home: ['laundry_line', 'laundry_line', 'woodpile', 'int_bench', 'prop_barrel', 'prop_stump_notched'], low: ['laundry_line', 'woodpile', 'prop_barrel', 'prop_stump_notched'], fine: ['int_bench', 'int_bench', 'laundry_line', 'prop_barrel_02']
};
const OF = { tavern: 'inn', tavern_port: 'inn', smithy: 'craft', mill: 'hay', stable: 'hay', barn: 'hay', granary: 'store', store: 'store', workshop: 'craft', black_market: 'store', barracks: 'craft', prison: 'craft', shed: 'wood', bathhouse: 'wood', temple: 'fine', herbalist: 'fine' };
const LONG = /laundry|cart|woodpile/, SMALL = /crop|bench/;
const poolOf = (l) => POOL[OF[l.loc || l.shop || l.use] || (l.tier === 2 ? 'fine' : l.tier === 0 || l.kind === 'shack' ? 'low' : 'home')];

export function fillGardens(places) {
  let bare = 0;
  for (const t of places) {
    const T = t.garden = [], B = gardens.taken(t), S = new Set(), K = (x, y) => (x + 4096) * 8192 + (y + 4096), done = new Set();
    const solid = (x, y) => { const c = cellAt(x, y), v = B.get(K(x, y)); return c === TC.LOT || c === TC.WALL || planted(x, y) || !!fenceAt(x, y) || S.has(K(x, y)) || (v !== undefined && v < 1e6 && v >= 0); };
    const cuts = (x, y) => { // poser ici séparerait-il les cases libres autour ?
      let n = 0; const R = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([i, j]) => !solid(x + i, y + j)); for (let i = 0; i < 8; i++) if (R[i] && !R[(i + 7) % 8] && (i % 2 === 0 || R[(i + 1) % 8])) n++; return n > 1; };
    const lay = (m, x, y, rot, s) => { const h = hf(x * 7, y * 5, 0x81), j = SMALL.test(m) ? 0.16 : 0.24; T.push({ m, x: x + (h - 0.5) * j, y: y + (hf(y * 3, x, 0x82) - 0.5) * j, rot: rot + (hf(x, y, 0x83) - 0.5) * (LONG.test(m) ? 0.2 : 0.7), s: s * (0.92 + hf(y, x, 0x84) * 0.16) }); if (!/crop|laundry|haystack/.test(m)) S.add(K(x, y)); };
    t.lots.forEach((l, i) => {
      if (l.loc === 'cemetery' || !(l.garden || l.yard)) return;
      const g = l.garden, f = facing(l.rot), face = Math.atan2(f[0], f[1]), pool = poolOf(l), C = [], full = l.yp >= 0; let n = full ? 1 : 0;
      if (g) { if (done.has(g)) return; done.add(g); for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) { const b = (x - Math.round(l.x)) * g.o[0] + (y - Math.round(l.y)) * g.o[1]; if (gardenAt(x, y) === g && b >= 3 && b <= g.D + 1) C.push([x, y, b]); } } // intérieur, passage le long du mur exclu
      else { const fx = Math.sin(l.rot), fy = Math.cos(l.rot); for (let s = -1; s <= 1; s++) { const x = Math.round(l.x - fx * 3 + fy * s), y = Math.round(l.y - fy * 3 - fx * s), c = cellAt(x, y); if ((c === TC.YARD || c === TC.FARM) && !gardenAt(x, y)) C.push([x, y, 3]); } }
      const ok = (x, y, m) => !solid(x, y) && cellAt(x, y) <= TC.YARD && !(g && Math.abs(x - g.gate[0]) + Math.abs(y - g.gate[1]) < 2) && (/crop|laundry|haystack/.test(m) || !cuts(x, y));
      const veg = g ? g.kind === 'veg' : l.yard.veg; C.sort((a, b) => hf(a[0], a[1], 0x85) - hf(b[0], b[1], 0x85));
      if (veg) for (const [x, y, b] of C) { if (hf(x, y, 0x86) < 0.24 || !ok(x, y, 'crop')) continue; lay('crop_stage' + (1 + Math.floor(hf(l.x + b, l.y, 0x87) * 3)), x, y, face, 0.9); n++; S.add(K(x, y)); } // un rang, un légume, un même âge
      const want = g ? (veg || g.kind === 'orchard' ? 1 : g.kind === 'flower' ? 1 : 2 + Math.floor(hf(l.x, l.y, 0x88) * 2.5)) : n ? 0 : 1; let k = 0;
      for (const [x, y] of C) { if (k >= want) break; const m = g && g.kind === 'flower' ? 'int_bench' : pool[Math.floor(hf(x, y, 0x89 + k) * pool.length)]; if (!ok(x, y, m) || (LONG.test(m) && T.some((q) => Math.hypot(q.x - x, q.y - y) < 1.7))) continue; lay(m, x, y, face, 1); k++; }
      if (!n && !k) bare++;
    });
  }
  fillGardens.bare = bare; // cours restées vides (tools/gen/30_jardins.mjs)
}
