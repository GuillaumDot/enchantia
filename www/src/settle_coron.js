// www/src/settle_coron.js — Corons : les maisonnettes des mineurs, en rang le long d'une ruelle, à un jet de pierre du carreau (pur :
// settle_grid, settle_land, fence_line). Chaque mine du monde (mine d'un bourg, settle_feat ; mine d'un lieu, settle_camps ; puits
// ajoutés ici, PITS) a son coron : quatre ou cinq maisons pareilles, porte sur la ruelle, jardinet derrière fermé d'une clôture, un
// puits, du linge qui sèche, le tas de bois (et de charbon à la houillère), un sentier qui monte au carreau. Ses foyers y logent
// (mine_jobs.coronFolk) : piqueurs, boiseurs, herscheurs, trieuses, porion, galibots. Rien ni personne là par hasard : on loge près
// de la fosse parce qu'on y descend chaque matin. MINES : registre des mines, lu par mine.js (filon, carreau, paie).
import { TC, hf, at, disk, track, fillRect } from './settle_grid.js';
import { fit, wetAt, probe } from './settle_land.js';
import { fenceRun } from './fence_line.js';

// Puits ajoutés au grand monde, posés après les points remarquables (les ids des lieux déjà nommés ne bougent pas).
export const PITS = [
  { key: 'houillere', name: 'Houillère du Val-Noir', of: 'du Val-Noir', kind: 'mine', ore: 'coal', road: ['cendres', 'gardebrume'], u: 0.62, off: 18, r: 6, zone: 3, amb: 0 }
];
export const CORON = Object.freeze({ n: 4, step: 4, r: 8, near: 14, far: 24, big: 5 }); // maisons, pas entre deux portes, rayon, distance au carreau
export const MINES = []; // { key, name, x, y, cave, ore, town (bourg propriétaire ou -1), site (lieu ou -1), coron (id du lieu coron), tutor (bourg le plus proche) }

const P = (t, k, x, y, rot = 0, sx = 1) => t.props.push({ k, x, y, rot, sx });
const lot = (t, x, y, rot, key, sx) => { const l = { x: Math.round(x), y: Math.round(y), rot, key, sx }; fillRect(l.x, l.y, 1, TC.LOT); l.door = [Math.round(x + Math.sin(rot) * 2), Math.round(y + Math.cos(rot) * 2)]; t.lots.push(l); return l; };

function freeAt(x, y, R, towns, sites, self) { // disque sans route, ni lot, ni eau, loin des bourgs et des autres lieux
  for (const T of towns) if (T.r > 0 && Math.hypot(T.x - x, T.y - y) < T.r + R + 8) return false;
  for (const q of sites) if (q !== self && Math.hypot(q.x - x, q.y - y) < q.r + R + 3) return false;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dy * dy > R * R) continue;
    if (at(x + dx, y + dy) > TC.CLEAR || wetAt(x + dx, y + dy)) return false;
  }
  return true;
}

// Où poser le coron de la mine m : au sec et au plat, à 14-24 cases du carreau, de préférence du côté du bourg ou de la route.
function spotOf(m, towns, sites, self) {
  const T = towns.find((q) => q.id === m.tutor), aim = T ? Math.atan2(T.y - m.y, T.x - m.x) : 0; let best = null, bs = -1e9;
  for (let f = 1; f < 3 && !best; f++) for (let i = 0; i < 24 * f; i++) for (let d = CORON.near; d <= CORON.far; d += 2.5 / f) { // pays serré : un second tour, deux fois plus fin et une case plus près
    const a = aim + (i & 1 ? -1 : 1) * ((i + 1) >> 1) * 0.27 / f, x = Math.round(m.x + Math.cos(a) * d), y = Math.round(m.y + Math.sin(a) * d);
    if (!freeAt(x, y, CORON.r + 3 - f, towns, sites, self)) continue;
    const sc = fit('', x, y, CORON.r - 1) - (d - CORON.near) * 0.12 - ((i + 1) >> 1) * 0.05 + (hf(x, y, 0xc0a) - 0.5) * 0.6;
    if (sc > bs) { bs = sc; best = { x, y }; }
  }
  return best;
}

// Le coron de la mine m, au centre (x, y) de sa ruelle : maisons d'un côté, puits et linge de l'autre, sentier vers le carreau.
function build(t, m, style) {
  const ux0 = m.x - t.x, uy0 = m.y - t.y, ul = Math.hypot(ux0, uy0) || 1, ux = ux0 / ul, uy = uy0 / ul, vx = -uy, vy = ux; // u : vers la mine ; v : le long de la ruelle
  const n = t.n, L = ((n - 1) / 2) * CORON.step + 2.5, face = Math.atan2(ux, uy), key = style === 'stone' ? 'house_z1_02' : style === 'wood' ? 'house_z1_03' : 'house_z1_01';
  disk(t.x, t.y, t.r + 1.5, TC.TOWN);
  for (let k = -L; k <= L; k += 0.5) for (let w = -1; w <= 1; w += 2) disk(t.x + vx * k + ux * w * 0.45, t.y + vy * k + uy * w * 0.45, 0.55, TC.STREET); // la ruelle, deux cases de large
  for (let k = 0; k < n; k++) {
    const o = (k - (n - 1) / 2) * CORON.step, hx = t.x - ux * 3.2 + vx * o, hy = t.y - uy * 3.2 + vy * o;
    const l = lot(t, hx, hy, face, key, 0.74); t.anchors.push({ x: l.door[0], y: l.door[1], disc: 5, host: 0, lvl: 0, fam: k + 1 }); // un foyer par maison (mine_jobs.coronFolk)
    const gx = hx - ux * 3.6, gy = hy - uy * 3.6; disk(gx, gy, 1.2, TC.YARD); // le jardinet : poireaux, choux, quelques poules
    P(t, ['crop_stage2', 'crop_stage3', 'haystack', 'crop_stage1'][(k + (hf(t.id, k, 3) * 4 | 0)) % 4], gx, gy, face + k, 0.8);
    if (k < n - 1) P(t, 'laundry_line', t.x - ux * 3.2 + vx * (o + CORON.step / 2), t.y - uy * 3.2 + vy * (o + CORON.step / 2), face); // le linge, entre deux maisons
  }
  fenceRun(t, [[t.x - ux * 6.4 - vx * L, t.y - uy * 6.4 - vy * L], [t.x - ux * 6.4 + vx * L, t.y - uy * 6.4 + vy * L]]); // la clôture du fond des jardins (fence_line.js)
  P(t, 'prop_well', t.x + ux * 2.4, t.y + uy * 2.4); P(t, 'int_bench', t.x + ux * 2.2 + vx * 2.2, t.y + uy * 2.2 + vy * 2.2, face + Math.PI);
  for (const sd of [-1, 1]) { P(t, 'woodpile', t.x - ux * 3 + vx * sd * (L + 0.8), t.y - uy * 3 + vy * sd * (L + 0.8), face); P(t, 'prop_lantern', t.x + ux * 1.6 + vx * sd * L, t.y + uy * 1.6 + vy * sd * L); }
  if (m.ore === 'coal') P(t, 'ore_coal', t.x - ux * 3 + vx * (L + 2.2), t.y - uy * 3 + vy * (L + 2.2), face, 0.9); // le charbon du coron : on se chauffe avec ce qu'on remonte
  t.camp = [Math.round(t.x + ux * 1.4), Math.round(t.y + uy * 1.4)]; disk(t.camp[0], t.camp[1], 1.1, TC.PLAZA); // devant le puits : la veillée
  t.path = track(t.x + ux * 2, t.y + uy * 2, m.x - ux * 4.5, m.y - uy * 4.5, t.id, TC.ROAD, 1); // le sentier qui monte au carreau
  P(t, 'signpost', t.x + ux * 3.4 - vx * 2, t.y + uy * 3.4 - vy * 2, face); // le poteau du coron, au départ du sentier
}

// Après les lieux et les motifs des bourgs (settlement.js) : une mine par carreau, un coron par mine, ajoutés aux lieux (ids à la suite).
export function layoutCorons(towns, sites) {
  MINES.length = 0;
  const near = (x, y) => { let b = -1, bd = 1e9; for (const T of towns) if (T.r > 0) { const d = Math.hypot(T.x - x, T.y - y); if (d < bd) { bd = d; b = T.id; } } return b; };
  const own = (T) => { const s = T.spots && T.spots.mine; if (s) MINES.push({ key: T.key, name: `Mine ${/^Les /.test(T.name) ? 'des ' + T.name.slice(4) : 'de ' + T.name}`, x: s.x, y: s.y, cave: s.cave, ore: 'iron', town: T.id, site: -1, tutor: T.id, style: T.style }); };
  for (const T of towns) if (!T.at) own(T);
  for (const q of sites) if (q.kind === 'mine') MINES.push({ key: q.key, name: q.name, x: q.x, y: q.y, cave: q.cave, ore: q.ore || 'iron', town: -1, site: q.id, tutor: near(q.x, q.y), of: q.of, style: q.zone >= 3 ? 'wood' : '', zone: q.zone });
  for (const T of towns) if (T.at) own(T); // la mine des Étançons (settlement.js) en dernier : les corons d'avant gardent leur identifiant
  for (const m of MINES) {
    const T = towns.find((q) => q.id === m.town), t = { key: 'coron_' + m.key, name: `Coron ${m.of || (T ? m.name.slice(5) : '')}`.trim(), kind: 'coron', mine: m.key, r: CORON.r, n: T ? CORON.big : CORON.n,
      id: 100 + sites.length, zone: 2, amb: 0, lots: [], props: [], anchors: [], x: 0, y: 0 };
    const sp = spotOf(m, towns, sites, t); if (!sp) continue;
    t.x = sp.x; t.y = sp.y; t.zone = probe.zone(t.x, t.y, T ? T.zone : 0); build(t, m, m.style || ''); m.coron = t.id; sites.push(t);
  }
  return MINES.length;
}
layoutCorons.free = freeAt;
