// www/src/settle_urban.js — Mobilier des villes et cités tracées par settle_plan.js (pur, ZÉRO import hors settle_grid) :
// chaque place et chaque quartier a son vocabulaire. Grand-place : puits, bancs, lanternes aux angles, braseros. Marché :
// deux rangs d'étals face à l'allée, charrettes, ballots. Parvis : jardin clos planté, bancs, tombes de la paroisse.
// Place d'armes : bannières, mannequins de barricade, brasero. Avenues : lanternes en quinconce. Portes : torches, bannières,
// brasero du corps de garde, poteau. Cours : linge et tonneaux des bas-quartiers, bois et caisses des artisans, bancs des notables.
// Laisse t.stalls (poste des marchands, lu par town_life) ; les arbres passent par settle_grid.plant (dessinés par gfx_flora).
import { TC, hf, put, at, plant } from './settle_grid.js';

const SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const YARD = { low: ['laundry_line', 'woodpile', 'prop_barrel', 'laundry_line'], craft: ['woodpile', 'prop_crate', 'prop_cart', 'prop_barrel_02'],
  inn: ['prop_barrel', 'prop_barrel_02', 'haystack', 'prop_cart_02'], arms: ['prop_crate', 'prop_barrel', 'woodpile', 'prop_crate_02'], bourg: ['int_bench', 'woodpile', 'prop_barrel', 'laundry_line'] };
const face = (dx, dy) => Math.atan2(dx, dy); // rotation d'un décor dont la façade regarde (dx, dy)

export function urbanDress(t) {
  const P = t.plan, city = t.kind === 'city', free = (x, y) => at(x, y) <= TC.YARD, lim = 2 * P.rd - P.c * P.rd / P.W - 1;
  const inside = (x, y) => Math.abs(x - t.x) + Math.abs(y - t.y) <= lim; // en deçà du chemin de ronde (pans coupés)
  const A = (k, x, y, rot = 0, sx = 1) => { if (!put.bed || !put.bed(x, y)) t.props.push({ k, x, y, rot, sx }); }; // rien dans le lit du fleuve
  const soft = (k, x, y, rot) => { if (free(x, y)) A(k, x, y, rot); }; // jamais sur une rue ni dans une maison
  t.stalls = [];
  const stall = (x, y, dx, dy, i) => { // étal tourné vers (dx, dy), marchand devant, ballots derrière
    A('market_stall', x, y, face(dx, dy)); t.stalls.push([Math.round(x + dx * 1.2), Math.round(y + dy * 1.2)]);
    A(['prop_crate', 'prop_barrel', 'prop_crate_02', 'prop_barrel_02'][i & 3], x - dx * 0.9 + dy * 0.8, y - dy * 0.9 - dx * 0.8, i * 1.3);
  };
  // Grand-place
  const p = P.av - 1; A('prop_well', t.x, t.y, hf(t.id, 1) * 6.28);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) A('prop_lantern', t.x + sx * p, t.y + sy * p, 0);
  for (let s = 0; s < 4; s++) { const [nx, ny] = SIDE[s]; if (city || s & 1) A('int_bench', t.x + nx * (p - 1.4) + ny * 1.5, t.y + ny * (p - 1.4) - nx * 1.5, face(-nx, -ny)); }
  A('brazier_ruin', t.x + 1.8, t.y - 1.6); if (city) A('brazier_ruin', t.x - 1.8, t.y + 1.6);
  if (!t.sq.market) for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5 + t.id; stall(t.x + Math.cos(a) * (p - 0.8), t.y + Math.sin(a) * (p - 0.8), -Math.cos(a), -Math.sin(a), i); } // ville : marché sur la place
  // Place du marché (cité) : deux rangs d'étals face à l'allée centrale, charrettes aux angles, lanternes
  const m = t.sq.market;
  if (m) {
    const w = m.x1 - m.x0, h = m.y1 - m.y0, cx = (m.x0 + m.x1) / 2, cy = (m.y0 + m.y1) / 2, lx = w >= h ? 1 : 0, ly = 1 - lx, half = (lx ? w : h) / 2, off = (lx ? h : w) / 2 - 1.2;
    for (const sd of [-1, 1]) for (let i = -1; i <= 1; i++) stall(cx + lx * i * (half - 1.2) + ly * sd * off, cy + ly * i * (half - 1.2) + lx * sd * off, -ly * sd, -lx * sd, i + 1 + (sd > 0 ? 3 : 0));
    A('prop_cart', m.x0 + 0.4, m.y0 + 0.4, 0.6); A('prop_cart_02', m.x1 - 0.4, m.y1 - 0.4, 3.6); A('prop_lantern', m.x1, m.y0, 0); A('prop_lantern', m.x0, m.y1, 0);
    A('haystack', m.x1 - 0.3, m.y0 + 1.6, 1); A('prop_crate', m.x0 + 0.5, m.y1 - 1.4, 0.4);
  }
  // Jardin du temple : arbres aux quatre coins, bancs, autel et tombes au fond
  const g = t.sq.temple, tl = t.lots.find((l) => l.q === 'temple');
  if (g && tl) {
    const bx = -Math.sin(tl.rot), by = -Math.cos(tl.rot), cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2, d = (Math.abs(bx) ? g.x1 - g.x0 : g.y1 - g.y0) / 2, wd = (Math.abs(bx) ? g.y1 - g.y0 : g.x1 - g.x0) / 2;
    for (const u of [-0.2, 1]) for (const v of [-1, 1]) plant(cx + bx * d * u - by * wd * v, cy + by * d * u + bx * wd * v);
    soft('shrine_z1', cx + bx * (d - 0.5), cy + by * (d - 0.5), face(-bx, -by));
    for (const v of [-1, 1]) soft('int_bench', cx + bx * 0.5 - by * v * (wd - 1.5), cy + by * 0.5 + bx * v * (wd - 1.5), face(by * v, -bx * v));
    for (let i = 0; i < 5; i++) soft('tombstone_01', cx + bx * (d - 0.4 - (i & 1) * 1.3) - by * (wd - 2.2 - (i >> 1) * 1.2), cy + by * (d - 0.4 - (i & 1) * 1.3) + bx * (wd - 2.2 - (i >> 1) * 1.2), face(-bx, -by) + (hf(i, t.id, 5) - 0.5) * 0.5);
  }
  // Place d'armes : cour pavée derrière la caserne, bannières, mannequin, cible, brasero
  const ar = t.sq.arms, al = t.lots.filter((l) => l.q === 'arms');
  if (ar && al.length) {
    const cx = (ar.x0 + ar.x1) / 2, cy = (ar.y0 + ar.y1) / 2, bx = -Math.sin(al[0].rot), by = -Math.cos(al[0].rot);
    const yx = cx + bx * 2, yy = cy + by * 2; // centre de la cour (côté dos des bâtiments)
    for (let y = ar.y0; y <= ar.y1; y++) for (let x = ar.x0; x <= ar.x1; x++) if ((x - cx) * bx + (y - cy) * by > -0.6 && at(x, y) <= TC.TOWN && inside(x, y)) put(x, y, TC.PLAZA);
    for (const v of [-1, 1]) { A('banner_z5', yx - by * v * 2.6 - bx * 1.2, yy + bx * v * 2.6 - by * 1.2, face(bx, by)); A(v < 0 ? 'prop_dummy' : 'prop_target', yx - by * v * 1.6 + bx * 1.4, yy + bx * v * 1.6 + by * 1.4, face(-bx, -by)); } // un mannequin pour les lames, une cible pour les arcs (train.js) ; mêmes rangs qu'avant dans t.props
    A('brazier_ruin', yx, yy); A('prop_crate', yx - by * 3 + bx * 1.2, yy + bx * 3 + by * 1.2, 0.5);
  }
  // Avenues et portes
  for (const q of t.gates) {
    const [nx, ny] = SIDE[q.s], tx = -ny, ty = nx, c = q.ax; // axe de l'avenue
    for (let d = P.av + 2, i = 0; d < P.W - 2; d += city ? 4 : 3, i++) { const sd = i & 1 ? 1 : -1, o = c + sd * (q.hw - 0.15); A('prop_lantern', t.x + nx * d + (nx ? 0 : o), t.y + ny * d + (ny ? 0 : o), q.a); }
    const gx = t.x + q.lx, gy = t.y + q.ly;
    for (const sd of [-1, 1]) { A('torch_wall', gx + tx * sd * 1.3 + nx * 0.9, gy + ty * sd * 1.3 + ny * 0.9, face(nx, ny)); if (q.road && city) A('banner_z5', gx + tx * sd * 2.6 + nx * 2.2, gy + ty * sd * 2.6 + ny * 2.2, face(nx, ny)); }
    soft('prop_brazier', gx - nx * 2.5 + tx * 2.2 * Math.sign(q.o), gy - ny * 2.5 + ty * 2.2 * Math.sign(q.o), 0);
    if (q.road) { const sd = put.bed && put.bed(q.x + nx * 1.5 + tx * 1.9, q.y + ny * 1.5 + ty * 1.9) ? -1.9 : 1.9; A('signpost', q.x + nx * 1.5 + tx * sd, q.y + ny * 1.5 + ty * sd, face(nx, ny)); } // au bout du faubourg, là où part la route
  }
  if (city) for (const a of P.lines) for (const b of P.lines) if (Math.abs(a) !== Math.abs(b)) { // carrefours des rues ; sur la Route Royale, au bord de la chaussée
    let x = a + Math.sign(a) * 0.4, y = b + Math.sign(b) * 0.4; for (const q of t.gates) if (q.royal) { const [nx, ny] = SIDE[q.s]; if (nx && x * nx > 0 && Math.abs(y - q.ax) < 1.5) y = q.ax + Math.sign(y) * 1.4; else if (ny && y * ny > 0 && Math.abs(x - q.ax) < 1.5) x = q.ax + Math.sign(x) * 1.4; }
    A('prop_lantern', t.x + x, t.y + y, 0);
  }
  // Cours des maisons selon le quartier ; arbre dans les jardins des notables
  for (const l of t.lots) {
    if (!l.yard || l.kind === 'shack') continue;
    const fx = Math.sin(l.rot), fy = Math.cos(l.rot), h = hf(l.x, l.y, 6), list = YARD[l.q];
    if (!list) { if (h < 0.75) plant(l.yard.x + fy * (h < 0.4 ? 1 : -1), l.yard.y - fx * (h < 0.4 ? 1 : -1)); continue; }
    if (!l.yard.veg || h < 0.5) { const n = t.props.length; A(list[(hf(l.x, l.y, 8) * 4) | 0], l.yard.x + fy * 0.8, l.yard.y - fx * 0.8, l.rot + Math.PI / 2); if (t.props.length > n) l.yp = n; } // rang de son objet (settle_garden.js)
  }
  // Angles de l'enceinte : bosquets entre les dernières maisons et le chemin de ronde
  if (city) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 3; i++) { const u = 10.5 + i * 2, x = t.x + sx * (i === 1 ? u : 15.5), y = t.y + sy * (i === 1 ? 15.5 : 25.5 - u); if (at(x, y) <= TC.TOWN && inside(x, y)) plant(x, y); }
  // Pied du rempart : réserves entassées le long du chemin de ronde
  if (city) for (let s = 0; s < 4; s++) for (let u = -9; u <= 9; u += 6) {
    const [nx, ny] = SIDE[s], x = t.x + nx * (P.rd + 1) - ny * u, y = t.y + ny * (P.rd + 1) + nx * u, h = hf(x, y, 9);
    if (h < 0.7) soft(['woodpile', 'prop_crate', 'prop_barrel', 'prop_cart'][(h * 5.7) | 0], x, y, s * Math.PI / 2 + h);
  }
}
