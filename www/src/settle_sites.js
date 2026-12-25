// www/src/settle_sites.js — Lieux de regroupement hors des bourgs (pur : settle_grid, settle_pick, settle_land) : auberge-relais
// au bord de la grande route, camp de bûcherons en forêt, autel de pèlerins, repaire de bandits palissadé (Gothic/Kenshi : le
// monde entre les villes est habité). Chaque lieu = clairière aplanie (biome.js), décors (gfx_town), habitants (town_life).
// Leur place naît de la graine et du pays : le long d'une route (u, côté et retrait tirés par la graine, sol sec) ou entre des
// bourgs (by), puis là où le terrain donne ce que le lieu attend (WANT : forêt, roche, eau, hauteur, à l'écart des routes).
import { TC, hf, put, at, disk, fillRect } from './settle_grid.js';
import { trail } from './settle_trail.js';
import { CAMPS, CAMP_BUILD } from './settle_camps.js';
import { pickCamp } from './settle_pick.js';
import { fit, around, probe, wetAt, bank } from './settle_land.js';
import { fenceRun } from './fence_line.js';
import { HUTS, HUT_BUILD } from './settle_huts.js';
import { MARKS, MARK_BUILD } from './settle_marks.js';
import { PITS } from './settle_coron.js';

const DEFS = [ // road : le long de cette route ; by : entre ces bourgs (out : écart tiré par la graine)
  { key: 'relais', name: 'Relais de la Brume', kind: 'inn', road: ['brumeval', 'saules'], u: 0.42, r: 6 },
  { key: 'haches', name: 'Camp des Haches', kind: 'lumber', by: ['brumeval', 'saules', 'moulin'], out: 16, r: 6 },
  { key: 'autel', name: 'Autel des Brumes', kind: 'shrine', by: ['brumeval', 'moulin'], out: 8, r: 5 },
  { key: 'ecorcheurs', name: 'Repaire des Écorcheurs', kind: 'bandit', by: ['saules', 'cendres'], out: 34, r: 7 }
];
const WANT = { lumber: { forest: 3 }, shrine: { hill: 1.5 }, bandit: { forest: 1.5 }, ruin: { hill: 2 }, mine: { rock: 3 }, fisher: { lake: 2, river: 1 }, // ce que le lieu attend du pays
  hermit: { forest: 1.5, bog: 0.5 }, stones: { hill: 2 }, hunt: { forest: 2.5 }, graves: { hill: 0.8, meadow: 0.5 }, hut: { forest: 3 } }; // points remarquables : d.want (settle_marks.js)
const HIDDEN = /bandit|ruin|hut|mark/; // repaires, cabanes des bois, points remarquables : loin de toute route
export const SITES = [];

function nearestRoad(roads, x, y, dry) { // case de route la plus proche (hors bourg) ; dry : départ d'un sentier, qui ne passe pas un lac pour y aller
  let b = null, bd = 1e9; const C = [];
  for (const r of roads) for (let i = 0; i < r.cells.length; i += 2) { const d = (r.cells[i] - x) ** 2 + (r.cells[i + 1] - y) ** 2; if (d < bd) { bd = d; b = [r.cells[i], r.cells[i + 1]]; } if (dry) C.push([d, r.cells[i], r.cells[i + 1]]); }
  if (b) b.d = Math.sqrt(bd);
  if (dry && b) { // parmi les 40 plus proches : la distance, plus 5 par case d'eau sur le chemin
    let bs = 1e9; for (const [d, cx, cy] of C.sort((p, q) => p[0] - q[0]).slice(0, 120).filter((_, k) => k % 3 === 0)) {
      const l = Math.sqrt(d); let w = 0; for (let u = 1; u < l; u++) w += wetAt(x + (cx - x) * u / l, y + (cy - y) * u / l) ? 1 : 0;
      if (l + w * 5 < bs) { bs = l + w * 5; b = [cx, cy]; b.d = l; }
    }
  }
  return b;
}

let NR = null; // cases des routes par carré de 16 : pickCamp demande des milliers de fois si une route passe à moins de 12 ou de 46 cases, sans avoir à les relire toutes
function roadGap(roads, x, y, m) { // distance à la route la plus proche si elle est à moins de m cases, sinon Infinity
  if (!NR || NR.of !== roads) { NR = new Map(); NR.of = roads; for (const r of roads) for (let i = 0; i < r.cells.length; i += 2) { const k = ((r.cells[i] >> 4) + 512) * 1024 + (r.cells[i + 1] >> 4) + 512, L = NR.get(k); if (L) L.push(r.cells[i], r.cells[i + 1]); else NR.set(k, [r.cells[i], r.cells[i + 1]]); } }
  let bd = m * m; const far = bd;
  for (let ty = (y - m) >> 4; ty <= (y + m) >> 4; ty++) for (let tx = (x - m) >> 4; tx <= (x + m) >> 4; tx++) { const L = NR.get((tx + 512) * 1024 + ty + 512); if (L) for (let i = 0; i < L.length; i += 2) { const d = (L[i] - x) ** 2 + (L[i + 1] - y) ** 2; if (d < bd) bd = d; } }
  return bd < far ? Math.sqrt(bd) : Infinity;
}

function place(t, d, i, towns, roads) { // où poser le lieu dans CETTE partie
  const near = (x, y, m) => { for (const q of towns) if ((q.x - x) ** 2 + (q.y - y) ** 2 < (q.r + m) ** 2) return true; for (const q of SITES) if ((q.x - x) ** 2 + (q.y - y) ** 2 < (q.r + t.r + 8) ** 2) return true; return false; };
  const clear = (x, y, R) => { for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) if (at(x + dx, y + dy) > TC.CLEAR) return false; return true; };
  if (d.road) { // le long de la route : plusieurs abscisses et les deux côtés, le sol le plus sec et le plus plat l'emporte
    const r = roads.find((q) => q.a === d.road[0] && q.b === d.road[1]) || roads[0], p = r.pts, off = Math.round((d.off || 6) * (0.85 + hf(i, 0x21, 5) * 0.4)); let best = null, bs = -1e9;
    for (let far = off; far <= off + 10 && (far === off || bs < -100); far += 5) for (let k = -6; k <= 6; k++) for (const sd of d.side ? [d.side] : [1, -1]) { // toute la route au bord du fleuve : un peu plus loin d'elle
      const u = Math.min(0.86, Math.max(0.14, d.u + (hf(i, 0x21, 7) - 0.5) * 0.2 + k * 0.035)), j = Math.min(p.length - 2, Math.floor(p.length * u));
      const tx = p[j + 1][0] - p[j][0], ty = p[j + 1][1] - p[j][1], tl = Math.hypot(tx, ty) || 1, x = Math.round(p[j][0] - ty / tl * sd * far), y = Math.round(p[j][1] + tx / tl * sd * far);
      const gap = Math.min(...towns.map((q) => Math.hypot(q.x - x, q.y - y) - q.r), ...SITES.map((q) => Math.hypot(q.x - x, q.y - y) - q.r - 2)) - t.r; // route courte entre deux bourgs rapprochés : le plus loin des deux
      const o = around(x, y, t.r + 1, t.r + 9, {}, 2, 12), land = ((o.bog + o.wet) / o.n) * 6 + (/inn|nomad/.test(t.kind) ? (o.rock / o.n) * 4 - (o.meadow / o.n) * 2 : 0) + (probe(x, y).e > 0.78 ? 3 : 0); // relais, halte : au sec, dans le pré, pas au marais ni sur la roche
      const sc = fit('', x, y, t.r) + fit('', p[j][0], p[j][1], 2) * 0.5 - Math.abs(k) * 0.25 + hf(i, k, sd + 9) * 0.8 - (gap < 10 ? (10 - gap) * 3 : 0) - land - (bank(x, y) < t.r + 3 ? 200 : 0) - (bank(p[j][0], p[j][1]) < 1.5 ? 30 : 0); // ni dans le lit du fleuve, ni sur son pont
      if (sc > bs) { bs = sc; best = { x, y, face: Math.atan2(-ty / tl * sd, tx / tl * sd), rx: p[j][0], ry: p[j][1] }; }
    }
    Object.assign(t, best || { x: Math.round(p[p.length >> 1][0]) + 6, y: Math.round(p[p.length >> 1][1]), face: 0, rx: p[p.length >> 1][0], ry: p[p.length >> 1][1] });
  } else { // entre des bourgs, à l'écart : la graine tire la direction
    const by = d.by.map((k) => towns.find((q) => q.key === k)), a = hf(i, 0x22, 3) * 6.2832, o = (d.out || 0) * (0.5 + hf(i, 0x22, 4) * 0.5);
    t.x = Math.round(by.reduce((v, q) => v + q.x, 0) / by.length + Math.cos(a) * o); t.y = Math.round(by.reduce((v, q) => v + q.y, 0) / by.length + Math.sin(a) * o);
  }
  const need = d.want || WANT[t.kind]; if (!need || (d.road && !(d.off >= 12))) return; // au bord de la route : il y reste
  const hid = HIDDEN.test(t.kind), free = (x, y) => {
    if (near(x, y, 20) || !clear(x, y, t.r + 2)) return false;
    const g = roadGap(roads, x, y, hid ? 12 : 47); return hid ? g === Infinity : g >= t.r + 4 && g <= 46;
  };
  let pick = null, ps = -1e9; // le plus près d'abord ; plus loin tant que le pays ne donne pas ce que le lieu promet (pickCamp.ok)
  for (const w of [1, 1.8, 3, 4.5]) {
    const b = pickCamp(t, need, Math.round((d.road ? 9 : 26) * w), free); if (!b) continue;
    const ok = pickCamp.ok(d.ok || t.kind, b.x, b.y, t.r), v = (ok ? 100 : 0) + b.fit - (Math.hypot(b.x - t.x, b.y - t.y) / 40) ** 2 * 2;
    if (v > ps) { ps = v; pick = b; } if (ok) break;
  }
  if (pick) { t.x = pick.x; t.y = pick.y; }
}

export function layoutSites(towns, roads) {
  [...DEFS, ...CAMPS, ...HUTS, ...MARKS, ...PITS].forEach((d, i) => { // + lieux du grand monde (settle_camps.js), cabanes des bois, points remarquables, puits de mine (settle_coron.js)
    const t = { ...d, id: 100 + i, zone: 1, lots: [], props: [], anchors: [] };
    place(t, d, i, towns, roads);
    t.zone = probe.zone(t.x, t.y, d.zone); // la vraie zone du site (settle_land.js)
    disk(t.x, t.y, t.r + 1.5, TC.TOWN);
    (BUILD[t.kind] || CAMP_BUILD[t.kind] || HUT_BUILD[t.kind] || MARK_BUILD[t.kind])(t, roads, { P, A, ring, fork, lot, nearestRoad: (r, x, y) => nearestRoad(r, x, y, 1) });
    SITES.push(t);
  });
}

const P = (t, k, x, y, rot = 0, sx = 1) => { if (bank(x, y) > 0) t.props.push({ k, x, y, rot, sx }); }; // rien dans le lit du fleuve
const A = (t, x, y, disc, host = 0, lvl = 0) => t.anchors.push({ x: Math.round(x), y: Math.round(y), disc, host, lvl });
const ring = (t, n, r, a0, f) => { for (let i = 0; i < n; i++) { const a = a0 + i * Math.PI * 2 / n; f(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, a, i); } };
const fork = (t) => { // poteau indicateur à l'embranchement du sentier sur la route (lisible, cf. signpost.js)
  const c = t.path;
  for (let k = 4; k < c.length >> 1; k++) for (const sd of [1, -1]) { // au plus près de la route, sur une case libre
    const i = ((c.length >> 1) - k) * 2, j = Math.max(0, i - 4), dx = c[i] - c[j], dy = c[i + 1] - c[j + 1], l = Math.hypot(dx, dy) || 1;
    const x = c[i] - dy / l * 1.6 * sd, y = c[i + 1] + dx / l * 1.6 * sd; if (at(x, y) > TC.CLEAR || bank(x, y) < 0.5) continue;
    const old = t.props.find((q) => q.fork !== undefined); P(t, 'signpost', x, y, Math.atan2(dx, dy)); const q = old ? Object.assign(old, t.props.pop()) : t.props[t.props.length - 1];
    q.fork = (c.length >> 1) - k; return;
  }
};
layoutSites.fork = fork; // sentier retracé (settle_trail.all) : le même poteau, au nouvel embranchement
const lot = (t, x, y, rot, key, sx = 1) => { fillRect(Math.round(x), Math.round(y), 1, TC.LOT); t.lots.push({ x: Math.round(x), y: Math.round(y), rot, key, sx }); };

const BUILD = {
  inn(t, roads) { // cour devant (feu, bancs), écurie et meule à côté, puits, enseigne et lanternes côté route
    const fx = Math.sin(t.face), fy = Math.cos(t.face), sx = fy, sy = -fx; // f = vers la route, s = latéral
    disk(t.x + fx * 3, t.y + fy * 3, 2.6, TC.PLAZA); t.path = trail(roads, t.x + fx * 3, t.y + fy * 3, t.rx, t.ry, t.id, 1);
    lot(t, t.x - fx * 1.5, t.y - fy * 1.5, t.face, 'tavern_z1_02');
    const cx = t.x + fx * 3, cy = t.y + fy * 3;
    P(t, 'campfire_01', cx + sx * 1.2, cy + sy * 1.2); P(t, 'int_bench', cx + sx * 2.6, cy + sy * 2.6, t.face + Math.PI / 2); P(t, 'int_bench', cx - fx * 0.2, cy - fy * 0.2 + 0.4, t.face);
    P(t, 'prop_well', cx - sx * 2.4, cy - sy * 2.4); P(t, 'signpost', t.rx + sx * 1.6, t.ry + sy * 1.6, t.face);
    P(t, 'prop_lantern', t.x + fx * 0.6 + sx * 2, t.y + fy * 0.6 + sy * 2, t.face); P(t, 'prop_lantern', t.x + fx * 0.6 - sx * 2, t.y + fy * 0.6 - sy * 2, t.face);
    const ex = t.x - sx * 4.5, ey = t.y - sy * 4.5; fillRect(Math.round(ex), Math.round(ey), 1, TC.YARD); // enclos de l'écurie
    P(t, 'haystack', ex, ey, t.face); P(t, 'prop_cart', ex + fx * 2.6, ey + fy * 2.6, t.face + 1.2);
    fenceRun(t, [[ex - sx * 1.8 - fx * 2.9, ey - sy * 1.8 - fy * 2.9], [ex - sx * 1.8 + fx * 2.9, ey - sy * 1.8 + fy * 2.9]]); // clôture de l'enclos (fence_line.js)
    P(t, 'prop_barrel', t.x + sx * 2.4 - fx * 0.4, t.y + sy * 2.4 - fy * 0.4); P(t, 'prop_barrel_02', t.x + sx * 2.6 - fx * 1.2, t.y + sy * 2.6 - fy * 1.2);
    t.camp = [Math.round(cx), Math.round(cy)];
    A(t, cx + fx, cy + fy, 7); A(t, ex + fx * 1.4, ey + fy * 1.4, 5); A(t, cx + sx * 2, cy + sy * 2 - 1, 6); A(t, cx - sx * 1.4, cy - sy * 1.4 + 1, 0);
  },
  lumber(t, roads) { // feu au centre, cabane, piles de bois, souches tout autour (arbres abattus), charrette vers la route
    const g = nearestRoad(roads, t.x, t.y, 1), a = g ? Math.atan2(g[1] - t.y, g[0] - t.x) : 0;
    if (g) { t.path = trail(roads, t.x + Math.cos(a) * 2, t.y + Math.sin(a) * 2, g[0], g[1], t.id, 1); fork(t); }
    disk(t.x, t.y, 1.6, TC.PLAZA); P(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    lot(t, t.x - Math.cos(a) * 4, t.y - Math.sin(a) * 4, Math.atan2(Math.cos(a), Math.sin(a)), 'house_z1_03', 0.85);
    ring(t, 3, 3.4, a + 1.2, (x, y, b) => P(t, 'woodpile', x, y, -b));
    ring(t, 7, 6.3 + hf(t.id, 1), a + 0.4, (x, y, b, i) => P(t, i % 3 === 2 ? 'log_fallen_01' : 'stump_01', x, y, b * 3));
    P(t, 'prop_cart_02', t.x + Math.cos(a) * 3.2 + Math.sin(a) * 1.5, t.y + Math.sin(a) * 3.2 - Math.cos(a) * 1.5, a);
    A(t, t.x + 2, t.y + 1, 5); A(t, t.x - 1, t.y + 2, 6); A(t, t.x + Math.cos(a + 1.2) * 4.6, t.y + Math.sin(a + 1.2) * 4.6, 5);
  },
  shrine(t, roads) { // statue brisée entre deux braseros, cercle de colonnes, arche d'entrée face au sentier, tombes
    const g = nearestRoad(roads, t.x, t.y, 1), a = g ? Math.atan2(g[1] - t.y, g[0] - t.x) : 0;
    if (g) { t.path = trail(roads, t.x + Math.cos(a) * 3, t.y + Math.sin(a) * 3, g[0], g[1], t.id, 1); fork(t); }
    disk(t.x, t.y, 2.4, TC.PLAZA);
    P(t, 'statue_broken', t.x - Math.cos(a) * 1.2, t.y - Math.sin(a) * 1.2, Math.atan2(Math.cos(a), Math.sin(a)));
    for (const sd of [-1, 1]) P(t, 'brazier_ruin', t.x - Math.cos(a) * 0.6 - Math.sin(a) * sd * 1.6, t.y - Math.sin(a) * 0.6 + Math.cos(a) * sd * 1.6);
    ring(t, 6, 3.6, a + Math.PI / 6, (x, y, b) => P(t, 'pillar_broken', x, y, b));
    P(t, 'archway_stone', t.x + Math.cos(a) * 4.2, t.y + Math.sin(a) * 4.2, Math.atan2(Math.cos(a), Math.sin(a)));
    ring(t, 3, 5, a + Math.PI * 0.8, (x, y, b) => P(t, 'tombstone_01', x, y, b));
    A(t, t.x + Math.cos(a) * 1.5, t.y + Math.sin(a) * 1.5, 3); A(t, t.x + Math.cos(a) * 2.2 - Math.sin(a) * 1.5, t.y + Math.sin(a) * 2.2 + Math.cos(a) * 1.5, 5);
  },
  bandit(t) { // palissade calcinée percée d'une seule entrée, tour de guet, feu, butin entassé, barricade : on n'y entre pas par hasard
    const a = hf(t.id, 9) * Math.PI * 2, R = t.r - 1, n = Math.round(Math.PI * 2 * R / 2);
    for (let i = 0; i < n * 3; i++) {
      const b = (i / (n * 3)) * Math.PI * 2, d = Math.abs(((b - a + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
      if (d > 1.6 / R) put(t.x + Math.cos(b) * R, t.y + Math.sin(b) * R, TC.WALL);
    }
    for (let i = 0; i < n; i++) {
      const b = (i / n) * Math.PI * 2, d = Math.abs(((b - a + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
      if (d > 2.2 / R) P(t, 'palisade_burnt', t.x + Math.cos(b) * R, t.y + Math.sin(b) * R, -b - Math.PI / 2);
    }
    for (let u = R - 1; u <= R + 1; u += 0.5) put(t.x + Math.cos(a) * u, t.y + Math.sin(a) * u, TC.STREET);
    disk(t.x, t.y, 1.6, TC.PLAZA); P(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    P(t, 'watchtower_z2', t.x + Math.cos(a + 0.5) * (R - 2), t.y + Math.sin(a + 0.5) * (R - 2), -a);
    P(t, 'banner_z5', t.x - Math.cos(a) * 2.5, t.y - Math.sin(a) * 2.5, Math.atan2(Math.cos(a), Math.sin(a)));
    P(t, 'prop_barricade', t.x + Math.cos(a) * (R + 1.6) + Math.sin(a) * 1.5, t.y + Math.sin(a) * (R + 1.6) - Math.cos(a) * 1.5, a);
    ring(t, 5, 3.6, a + 1.6, (x, y, b, i) => P(t, ['prop_crate', 'prop_barrel_02', 'rubble_pile', 'prop_crate_02', 'prop_cart_02'][i], x, y, b));
    P(t, 'prop_dummy', t.x + Math.cos(a - 0.9) * 3.4, t.y + Math.sin(a - 0.9) * 3.4, Math.atan2(-Math.cos(a - 0.9), -Math.sin(a - 0.9))); // ils s'y font la main entre deux coups (train.js)
    A(t, t.x + 1.5, t.y + 1, 7, 1); A(t, t.x - 1.5, t.y + 1, 0, 1); A(t, t.x, t.y - 2, 6, 1);
    A(t, t.x + Math.cos(a) * (R - 2), t.y + Math.sin(a) * (R - 2), 0, 1); A(t, t.x - Math.cos(a) * 3.5, t.y - Math.sin(a) * 3.5, 0, 1, 10); // chef
  }
};
