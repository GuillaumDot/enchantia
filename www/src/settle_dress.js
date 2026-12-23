// www/src/settle_dress.js — Habillage cohérent des bourgs de settlement.js (pur, ZÉRO import hors settle_grid) :
// statut social (notables au coeur, petites gens en lisière, faubourg de cabanes hors les murs le long des routes),
// arrière-cours et potagers derrière les maisons, fermes reliées au bourg par un chemin, mobilier de place, lanternes
// sur la grand-rue, torches aux portes, campement de caravanes au carrefour (Kenshi/Gothic : chaque lieu dit qui y vit).
import { TC, hf, put, at, freeRect, fillRect, track } from './settle_grid.js';
import { farms } from './settle_farm.js';
import { fenceRun } from './fence_line.js';

const NOTABLE = /temple|tavern|bathhouse|barracks/;
export function dressTown(t, st, k) {
  if (t.kind === 'cross') return caravan(t, st);
  for (const l of t.lots) if (!k.plan) l.tier = l.loc && NOTABLE.test(l.loc) ? 2 : t.kind === 'city' ? (l.d < 0.42 ? 2 : l.d < 0.78 ? 1 : 0) : l.d < 0.55 ? 1 : 0;
  if (k.wall) faubourg(t, st, k);
  yards(t, k);
  farms(t, st, k);
  if (!k.plan) props(t, st, k); // villes tracées : mobilier par quartier (settle_urban.js)
}

function faubourg(t, st, k) { // cabanes adossées à la route juste hors les murs : la ville déborde de son enceinte
  for (const s of st) {
    if (!s.road || s.post) continue;
    const g = t.gates.find((q) => q.a === s.a), dx = Math.cos(s.a), dy = Math.sin(s.a), len = k.plan ? 9 : 6, off = g.royal ? 3 : 2.6;
    if (g.royal) { const m = Math.abs(dx) > 0.5 ? 'y' : 'x', c = t[m] + g.ax; for (let u = 0; u <= len; u++) for (let j = -1; j <= 1; j++) put(m === 'y' ? g.x + dx * u : c + j, m === 'y' ? c + j : g.y + dy * u, TC.STREET); g[m] = c; } // Route Royale : trois cases, sur l'axe de l'avenue
    for (let u = 0; u <= len; u += 0.5) put(g.x + dx * u, g.y + dy * u, TC.STREET);
    for (let u = k.plan ? 3 : 1.5; u <= len; u += 3.4) for (let side = -1; side <= 1; side += 2) {
      if (hf(t.id, Math.round(s.a * 100), u * 10 + side) < 0.3) continue;
      const lx = Math.round(g.x + dx * u - dy * side * off), ly = Math.round(g.y + dy * u + dx * side * off);
      if (k.plan ? !freeRect(lx, ly, 1) : Math.hypot(lx - t.x, ly - t.y) < t.r + 2.5 || !freeRect(lx, ly, 1, TC.CLEAR)) continue;
      if (k.plan) fillRect(lx, ly, 3, TC.TOWN); // faubourg hors du disque du bourg : sol dégagé autour de la cabane
      fillRect(lx, ly, 1, TC.LOT);
      t.lots.push({ x: lx, y: ly, rot: Math.atan2(dy * side, -dx * side), door: [Math.round(lx + dy * side * 2), Math.round(ly - dx * side * 2)], d: 1.2, rank: 2, row: 0, si: 7, loc: null, kind: 'shack', tier: 0 });
    }
    g.x += dx * len; g.y += dy * len; // la route part du bout du faubourg
  }
}

function yards(t, k) { // arrière-cour (bois, linge, tonneaux) ou potager derrière chaque maison, côté opposé à la rue ; courette d'un rang dans les îlots serrés des villes
  for (const l of t.lots) {
    const fx = Math.sin(l.rot), fy = Math.cos(l.rot), veg = t.kind !== 'city' && t.zone < 5 && hf(l.x, l.y, 31) < 0.45; let n = 0; // rien ne pousse sur la cendre et le basalte : cours de réserves
    for (let b = 2; b <= 3; b++) for (let s = -1; s <= 1; s++) {
      const x = Math.round(l.x - fx * b + fy * s), y = Math.round(l.y - fy * b - fx * s);
      if (at(x, y) <= TC.TOWN) { put(x, y, veg ? TC.FARM : TC.YARD); n++; }
    }
    if (n >= 4 || (n === 3 && k.plan)) { const b = n >= 4 ? 2.5 : 2; l.yard = { x: l.x - fx * b, y: l.y - fy * b, veg }; }
  }
}

function props(t, st, k) { // place : puits / braseros / étals ; grand-rue : lanternes ; portes : torches et poteaux ; cours : vie domestique
  const P = (key, x, y, rot = 0, sx = 1) => { if (!put.bed || !put.bed(x, y)) t.props.push({ k: key, x, y, rot, sx }); }; // rien dans le lit du fleuve
  P(t.kind === 'hamlet' ? 'shrine_z1' : 'prop_well', t.x, t.y, hf(t.id, 1) * 6.28);
  for (const a of t.green || []) P('int_bench', t.x + Math.cos(a) * (k.pr - 2.2), t.y + Math.sin(a) * (k.pr - 2.2), Math.atan2(-Math.cos(a), -Math.sin(a))); // banc sous l'arbre du commun, tourné vers le puits
  if (t.kind !== 'hamlet') for (let i = 0; i < (t.kind === 'city' ? 2 : 1); i++) P('brazier_ruin', t.x + (i ? -1.8 : 1.8), t.y + (i ? 1.6 : -1.6)); // veillée sur la place (flammes gfx_fire)
  if (t.market) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5, r = k.pr - 1.2; P('market_stall', t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  else if (t.kind === 'village') P('market_stall', t.x + k.pr - 0.8, t.y + 0.6, -Math.PI / 2); // petit étal de village
  for (const s of st) {
    if (s.road) {
      const g = t.gates.find((q) => q.a === s.a) || { x: s.end[0], y: s.end[1] }, nx = -Math.sin(s.a), ny = Math.cos(s.a);
      let d = 1.5, sd = 1.6; while (put.bed && d > -8 && put.bed(g.x + Math.cos(s.a) * d + nx * sd, g.y + Math.sin(s.a) * d + ny * sd)) { sd = -sd; if (sd > 0) d--; } // jamais les pieds dans le fleuve : l'autre côté, puis en deçà du pont
      P('signpost', g.x + Math.cos(s.a) * d + nx * sd, g.y + Math.sin(s.a) * d + ny * sd, Math.atan2(Math.cos(s.a), Math.sin(s.a)));
      const tx = k.wall ? s.end[0] - Math.cos(s.a) * 2 : s.end[0], ty = k.wall ? s.end[1] - Math.sin(s.a) * 2 : s.end[1];
      if (t.kind !== 'hamlet') P('torch_wall', tx - nx * 1.6, ty - ny * 1.6, Math.atan2(nx, ny)); // torche d'entrée (gfx_fire)
    }
    if (s.rank === 1 || (s.rank === 2 && t.kind === 'city')) for (let u = (k.pr + 2) / s.L, i = 0; u < 0.95; u += 5 / s.L, i++) { // lanternes de la grand-rue
      const p = s.pt(u), q = s.pt(Math.min(1, u + 0.03)), tl = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, sd = i & 1 ? 1 : -1;
      const x = p[0] - (q[1] - p[1]) / tl * 1.4 * sd, y = p[1] + (q[0] - p[0]) / tl * 1.4 * sd;
      if (at(x, y) !== TC.LOT && at(x, y) !== TC.WALL) P('prop_lantern', x, y, s.a);
    }
  }
  const CITY = ['woodpile', 'prop_barrel', 'prop_crate', 'laundry_line'], RURAL = ['woodpile', 'laundry_line', 'haystack', 'prop_cart'];
  for (const l of t.lots) {
    if (!l.yard || l.loc) continue;
    const fx = Math.sin(l.rot), fy = Math.cos(l.rot), h = hf(l.x, l.y, 6), list = t.kind === 'city' ? CITY : RURAL;
    if (!l.yard.veg || h < 0.5) l.yp = P(list[(h * 4) | 0], l.yard.x + fy * 0.8, l.yard.y - fx * 0.8, l.rot + Math.PI / 2) - 1; // rang de son objet : il suit la cour quand elle est close (settle_garden.js)
    if (t.kind !== 'city') l.bk = fenceRun.piece(t, l.x - fx * 3.6, l.y - fy * 3.6, l.rot, 2.8); // clôture du fond de jardin (fence_line.js)
  }
}

function caravan(t, st) { // carrefour = halte des caravanes : feu, charrettes en cercle, ballots, étal, poteau, autel
  const P = (key, x, y, rot = 0) => t.props.push({ k: key, x, y, rot });
  P('signpost', t.x + 1, t.y + 1, 0.7); P('shrine_z1', t.x - 1.6, t.y - 1.4, 2.4);
  const a0 = Math.atan2(-st.reduce((v, s) => v + Math.sin(s.a), 0), -st.reduce((v, s) => v + Math.cos(s.a), 0)), cx = t.x + Math.cos(a0) * 5, cy = t.y + Math.sin(a0) * 5;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 10) put(cx + x, cy + y, TC.PLAZA);
  track(t.x, t.y, cx, cy, t.id + 3);
  t.camp = [Math.round(cx), Math.round(cy)];
  P('campfire_01', cx, cy);
  ['prop_cart', 'prop_cart_02', 'prop_cart'].forEach((key, i) => { const a = a0 + Math.PI * 0.6 + i * 0.9; P(key, cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, -a); });
  ['prop_crate', 'prop_barrel_02', 'prop_crate_02', 'woodpile'].forEach((key, i) => { const a = a0 - 0.9 + i * 0.45; P(key, cx + Math.cos(a) * 3.2, cy + Math.sin(a) * 3.2, a); });
  P('market_stall', cx - Math.cos(a0) * 3.2, cy - Math.sin(a0) * 3.2, Math.atan2(Math.cos(a0), Math.sin(a0)));
}
