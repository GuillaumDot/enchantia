// www/src/settle_pick.js — Où fonder un bourg, où cacher un repaire (pur : settle_land.js + settle_grid.js). Chaque lieu garde
// son nom, son rôle et sa région, mais cherche autour de son emplacement de principe le site que le pays lui offre dans CETTE
// partie : un coeur plat et sec, des terres à labourer à sa porte, et ce que son nom promet — Port-aux-Saules sur une eau,
// Gué-du-Moulin au bord d'une rivière, Rochefer au pied de la roche, Tourbe-Noire dans la tourbière, Fort Gardebrume sur une
// hauteur, Sylve-Haute et Bois-Joli sous les arbres. need : poids de chaque attente { river, lake, water, forest, rock, bog, hill, meadow, hidden, dry, fleuve }.
import { landAt } from './land.js';
import { probe, around, bank, wetAt } from './settle_land.js';
import { hf } from './settle_grid.js';
import { fleuveOf } from './fleuve.js';
import { variantOf } from './zone_canon.js';

const REACH = { city: 22, town: 26, village: 26, hamlet: 24, cross: 14 }, GAP = 20, H = {};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function wants(need, c, h, pool) { // ce que le lieu attend de ses abords (couronne h), en points
  const q = h.n; let sc = 0;
  if (need.river) sc += need.river * (Math.min(1, h.river / 3) * 3 + Math.min(1, h.wet / 4));
  if (need.lake) sc += need.lake * (Math.min(1, h.lake / 5) * 3 + Math.min(1, h.wet / 4));
  if (need.water) sc += need.water * Math.min(1, h.wet / 4) * 3;
  if (need.forest) sc += need.forest * ((h.forest / q) * 3 + h.f * 2);
  if (need.rock) sc += need.rock * (Math.min(1, h.rock / (q * 0.5)) * 3 + c.e * 2);
  if (need.bog) sc += need.bog * Math.min(1, (h.bog + pool * 2) / (q * 0.5)) * 3;
  if (need.hill) sc += need.hill * clamp((c.e - h.e) * 30, -1, 2);
  if (need.dry) sc -= need.dry * Math.min(1, h.wet / 4) * 3; // une butte : pas d'eau au pied des murs
  if (need.meadow) sc += need.meadow * (h.meadow / q) * 3;
  return sc;
}

function score(d, x, y, R, floor) { // note d'un site de bourg : coeur (3 cercles) + abords (couronne à 4-14 cases du bord) ; floor : note à battre
  const r = Math.max(3, d.r), c = probe(x, y), need = d.need || {}, g = r >= 12 ? 4 : 2;
  if (c.sea || c.z >= 5 || bank(x, y) < r + 3) return -99; // jamais dans le lit du Fleuve commun
  if (d.ring) { const z = probe.raw(x, y); if (z < d.ring[0] || z > d.ring[1]) return -99; } // un bourg promis à une zone y reste (la capitale en Z1, les mineurs en Z4)
  let wet = c.wet === 1 || c.wet === 2 ? 3 : 0, pool = 0, lo = c.e, hi = c.e;
  for (let j = 1; j <= 3; j++) for (let i = 0, m = 2 + j * 3; i < m; i++) {
    const a = (i + j * 0.37) * 6.2832 / m, p = probe(Math.round((x + Math.cos(a) * r * j / 3) / g) * g, Math.round((y + Math.sin(a) * r * j / 3) / g) * g);
    if (p.e < lo) lo = p.e; if (p.e > hi) hi = p.e;
    if (p.sea) return -99; if (p.wet === 1 || p.wet === 2) wet += j < 3 ? 1.5 : 1; else if (p.wet === 3) pool++;
  }
  const dd = Math.hypot(x - d.x, y - d.y) / R, core = -wet * (need.bog ? 2.5 : 5) - (hi - lo) * 30 - dd * dd * 1.8 + (hf(d.id * 977 + 13, x * 31 + y, 0x51fe) - 0.5) * 1.4;
  if (core + d.top < floor) return -98; // même avec des abords parfaits, ce site ne battrait pas le meilleur déjà vu
  const b = brook(x, y, r), run = (need.fleuve && bank(x, y) < r + 20 ? Math.max(b * 4, (b - 0.62) * 130) : b * (need.bog ? 20 : 45)) + away(d, x, y); if (run && core - run + d.top < floor) return -98; // un ruisseau passe entre les mailles des trois cercles : ses cases se comptent ; un port du Fleuve garde sa rive malgré un affluent, pas malgré un lac
  const h = around(x, y, r + 4, r + 14, H, 4, 12);
  return core - run + 1.5 * h.flat / h.n + wants(need, c, h, pool) + (need.fleuve ? need.fleuve * 4 * (1 - Math.min(1, Math.abs(bank(x, y) - r - 11) / 9)) : 0); // un port du Fleuve : la place d'un bassin entre ses murs et la rive
}

const brook = (x, y, r) => { let n = 0; if (landAt.gen() > 1) for (let j = -r; j <= r; j += 2) for (let i = -r; i <= r; i += 2) if (i * i + j * j <= r * r && wetAt(x + i, y + j)) n++; return n / (n + 19); }; // l'eau dans l'enceinte, une case lue sur quatre : 0 au sec, 0,5 quand un ruisseau la traverse (terrain 2)

const away = (d, x, y) => { const z = d.key === 'moulin' ? 2 : d.kind === 'hamlet' ? 0 : d.zone | 0; return landAt.gen() > 1 && z && Math.abs(probe.raw(x, y) - z) > 0.6 ? 8 : 0; }; // un village tient sa région : sans lui elle n'aurait plus de marché (terrain 2)
// Site d'un bourg d : { x, y } le mieux noté à portée de son emplacement de principe, à bonne distance des lieux déjà fondés.
// Ce que son nom promet (rivière, lac, tourbière) introuvable à portée : il va le chercher plus loin (wide).
export function pickSite(d, placed = [], wide = 1) {
  const R = Math.round((d.reach || REACH[d.kind] || 20) * wide), r = d.r | 0, st = wide > 1 ? 5 : 4, need = d.need || {}; let best = null, bs = -50;
  d.top = 1.5; for (const k in need) d.top += need[k] * (k === 'hill' ? 2 : k === 'forest' || k === 'rock' ? 5 : 4); // le mieux que des abords puissent rapporter
  for (let oy = -R; oy <= R; oy += st) for (let ox = -R; ox <= R; ox += st) {
    if (ox * ox + oy * oy > R * R) continue;
    const x = d.x + ox, y = d.y + oy;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < r + (p.r | 0) + GAP)) continue;
    const sc = score(d, x, y, R, bs);
    if (sc > bs) { bs = sc; best = { x, y, fit: sc }; }
  }
  if (best && wide === 1 && brook(best.x, best.y, r) > 0.4) { const far = pickSite(d, placed, 1.8); if (far.fit > best.fit) best = far; } // les pieds dans un lac : au sec, un peu plus loin
  if (best && wide === 1 && (need.river >= 2 || need.lake >= 2 || need.bog >= 2)) {
    const h = around(best.x, best.y, r + 4, r + 14, H, 2, 16);
    if (need.river >= 2 ? h.river < 2 : need.lake >= 2 ? h.lake < 3 : h.bog < 6) { const far = pickSite(d, placed, 1.8); if (far.fit > best.fit) best = far; }
  }
  return best || (wide < 4 ? pickSite(d, placed, wide * 1.7) : { x: d.x, y: d.y, fit: -99 }); // tout est pris à portée (un voisin s'est rapproché) : plus loin
}
// Ce que la variante de la Z1 impose aux ports et à la capitale, avant de chercher leur site : Bourg de Colline, une hauteur au sec ; Port de Brume,
// la rive du Fleuve commun, avec bassin et ponton ; Port-aux-Saules la suit s'il passe à sa portée (d.far), sinon il garde son lac. Le pays historique ne bouge pas.
const old = (seed) => variantOf.combo(seed).join('') === '00012';
pickSite.land = (T, seed) => {
  const v = variantOf(seed, 1), b = T[0], s = T.find((t) => t.key === 'saules');
  if (v === 1) { b.need = { hill: 5, meadow: 1, dry: 4 }; b.reach = 38; }
  if (v === 2 && shore(b, seed, 1e3)) b.feat = ['orchard', 'pasture', 'harbor', 'dock'];
  if (!old(seed) && shore(s, seed, 125)) s.feat = ['harbor', 'dock', 'pasture'];
  return T;
};
function shore(d, seed, far) { // l'emplacement de principe glisse jusqu'à la rive la plus proche
  let q = null, bd = far; for (const p of fleuveOf(seed).pts) { const e = Math.hypot(p[0] - d.x, p[1] - d.y), z = probe.raw(p[0], p[1]); if (e < bd && z < 2.4 && (!d.ring || (z >= 1 && z < d.ring[1] - 0.1))) { bd = e; q = p; } }
  if (!q) return false; const l = Math.hypot(d.x - q[0], d.y - q[1]) || 1, m = Math.min(l, d.r + 14); d.at0 = [d.x, d.y]; d.x = Math.round(q[0] + (d.x - q[0]) / l * m); d.y = Math.round(q[1] + (d.y - q[1]) / l * m); d.from = [d.x, d.y]; d.need = { meadow: 0.5, fleuve: 3 }; return true;
}
pickSite.at = (seed, d) => { const old = probe.use(seed), r = pickSite(d); probe.use(old); return r; }; // même bourg, autre graine (essais, outils)

// Place d'un lieu de regroupement (camp, autel, repaire, ruine) : à R cases au plus de (x, y), sur un sol libre (free), selon need.
export function pickCamp(t, need, R, free) {
  const r = t.r | 0; let best = null, bs = -50;
  for (let oy = -R; oy <= R; oy += 3) for (let ox = -R; ox <= R; ox += 3) {
    if (ox * ox + oy * oy > R * R) continue;
    const x = t.x + ox, y = t.y + oy, c = probe(x, y);
    if (c.sea || c.z >= 5 || bank(x, y) < r + 2 || !free(x, y)) continue;
    const core = around(x, y, 0, r, H, 1, 10), wet = core.wet, span = core.hi - core.lo;
    if (wet > 1 && !need.water) continue;
    const h = around(x, y, r + 2, r + 10, H, 2, 14), dd = Math.hypot(ox, oy) / R;
    const sc = -wet * 3 - span * 22 + wants(need, c, h, 0) - dd * dd * 1.5 + (hf(t.id * 131 + 7, x * 31 + y, 0x7c3) - 0.5) * 1.6;
    if (sc > bs) { bs = sc; best = { x, y, fit: sc }; }
  }
  return best;
}
// Le lieu tient-il ce que son nom promet ? Cabanes du lac au bord d'une eau, mine dans la roche, camp de bûcherons ou de chasse sous
// les arbres, repaire à couvert, autel et cercle de pierres sur une hauteur, champ des morts au sec (settle_sites.place cherche plus
// loin tant que ce n'est pas le cas).
const OK = {
  fisher: (o) => o.lake + o.river >= 3, mine: (o) => o.rock / o.n >= 0.2, lumber: (o) => o.forest / o.n >= 0.35, hunt: (o) => o.forest / o.n >= 0.35,
  hermit: (o) => (o.forest + o.bog) / o.n >= 0.3, bandit: (o) => (o.forest + o.rock) / o.n >= 0.25, graves: (o) => o.wet / o.n < 0.1,
  shrine: (o, c) => c.e - o.e > 0.015, stones: (o, c) => c.e - o.e > 0.015, ruin: (o, c) => c.e - o.e > 0.01, hut: (o) => o.forest / o.n >= 0.45,
  summit: (o, c) => c.e - o.e > 0.02, meadow: (o) => o.meadow / o.n >= 0.3 && o.forest / o.n < 0.3, rock: (o) => o.rock / o.n >= 0.12, bog: (o) => o.bog / o.n >= 0.2 // points remarquables (settle_marks.js)
};
pickCamp.ok = (kind, x, y, r) => { const f = OK[kind]; return !f || f(around(x, y, r + 1, r + 10, {}, 2, 14), probe(x, y)); };
