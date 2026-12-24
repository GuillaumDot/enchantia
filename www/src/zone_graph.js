// www/src/zone_graph.js — Le graphe des zones (pur, construit au premier usage, gardé par graine, jamais sauvegardé) : 5 zones, 4 sous-zones
// chacune, et les chemins qui les relient. Il ne contient que des lieux que le générateur a vraiment posés (zone_poles.js) et tient en
// quelques Ko : c'est lui que la simulation macro parcourt (zone_tick.js), pas la grille.
//   zoneGraph(seed) -> { seed, zones, rings, edges }
//     zones[z - 1]  { z, v (variante 0..2), name, land (nom de la variante), cells (cases au sec ou en eau, la mer non comprise), towns [indices de
//                     SETTLEMENTS], sites [indices de SITES], poles, lairs }
//       poles[k - 1]  { k, x, y, place: { what, id }, name, share (% de la zone), towns, sites, mines (clés de settle_coron.MINES) : ce que la
//                     sous-zone contient } ; k = SUB.FARM 1, TROC 2, LOOT 3, MOBS 4 ; what : town, site, field (bourg * 16 + rang), spot, mine, feat,
//                     bank (berge du Fleuve commun, à défaut d'autre lieu), outer (île PvP)
//       lairs         [{ kind (LAIR), x, y, name }] : les foyers possibles de la zone, celui du pôle Mobs d'abord
//     rings[z - 1]  île PvP, Z1 au rivage … Z5 au centre : { z, name, cells, poles: [Loot, Mobs] } ; ni Farm ni Troc, personne n'y vit
//     edges         [{ a, b (nœuds), art, len (cases), roads? (indices de ROADS suivis), reach? (bief) }] ; art : royal (Troc à Troc), road, trail,
//                   river (d'amont en aval), under (bas-fonds de Z1 et ruines de Z4), bridge (le Grand Pont)
//   zoneGraph.node(z, k, pv) -> nœud 0..19 (île PvE), 20..29 (île PvP) ; zoneGraph.of(s) : le graphe du monde s (celui des bourgs de ce monde)
//   subZoneAt(seed, x, y) -> octet subZone (zone_canon.SUB : 1 à 4, plus 0x80 sur l'île PvP) : le pôle le plus proche dans la zone de la case. Dans
//     les murs d'un bourg ou d'un lieu, la zone est la sienne (il tient parfois à cheval sur une frontière) ; dans ceux du bourg-marché : Troc.
//   subZoneAt.both(seed, x, y, cur) -> zone | subZone << 8 : les octets 08 et 09 de NpcHotState d'un coup ; cur : hystérésis de biome.zoneAt
//   zoneGraph.stamp(s, i) : écrit ces deux octets pour l'être i s'il a bougé (rien à faire, sinon : deux lectures) ; héros : pose aussi s.pvp
//   zoneGraph.pack() / zoneGraph.take(p) : le graphe tout fait d'un fil à l'autre (données simples, une centaine de ms à bâtir : world_gen.js)
//   zoneOfTown(id) -> 1..5 ; poleOf(z, k, pv) -> le pôle (monde courant)
import { SETTLEMENTS, townCell } from './settlement.js';
import { MINES } from './settle_coron.js';
import { zoneAt } from './biome.js';
import { zoneRaw } from './land.js';
import { pvpOf, ISLES } from './isles.js';
import { realX } from './fold.js';
import { surfX } from './under.js';
import { SUB, ZONES, variantOf, profileAt } from './zone_canon.js';
import { placesOf, pickPoles } from './zone_poles.js';
import { netOf } from './zone_net.js';

const HERE = townCell.seed >>> 0, SPAN = 520, STEP = 10, LAIRS = [2, 4, 5, 5, 5], GAP = [24, 40, 60, 60, 60], KEEP = 12; // cadre et maille du relevé des surfaces ; foyers possibles par zone, écart entre deux (cases) ; cases au-delà d'un mur où le héros garde la zone du lieu
const GM = new Map(), node = (z, k, pv) => (pv ? 20 + (z - 1) * 2 + (k - SUB.LOOT) : (z - 1) * 4 + k - 1);

function build(seed) {
  const P = placesOf(seed), L = [[], [], [], [], [], []], R = [[], [], [], [], [], []], p = pvpOf(seed), e = ISLES.R + 40;
  for (let y = -SPAN; y <= SPAN; y += STEP) for (let x = -SPAN; x <= SPAN; x += STEP) if (!zoneAt.sea(seed, x, y) && !zoneAt.pvp(seed, x, y)) L[P.zone(x, y)].push(x, y); // la rive de l'île PvP mord sur ce cadre
  for (let y = p.cy - e; y <= p.cy + e; y += STEP) for (let x = p.cx - e; x <= p.cx + e; x += STEP) if (!zoneAt.sea(seed, x, y)) R[zoneAt(seed, x, y)].push(x, y);
  const pole = (q, k) => ({ k, x: q.x, y: q.y, place: { what: q.what, id: q.id }, name: q.name, share: 0 });
  const zones = ZONES.map((Z, i) => {
    const z = i + 1, best = pickPoles(P.cand[z], L[z], STEP), lairs = [];
    for (let q = best[SUB.MOBS - 1], all = [...P.cand[z][SUB.MOBS], ...P.cand[z][SUB.LOOT]].filter((c) => c.lair); q && lairs.length < LAIRS[i];) { // un foyer de chaque genre avant d'en doubler un ; jamais deux du même nom dans une zone
      lairs.push({ kind: q.lair, x: q.x, y: q.y, name: q.name }); q = null; let bv = -1; for (const c of all) { const v = c.w - lairs.filter((o) => o.kind === c.lair).length * 0.4 + 1; if (v > bv && !lairs.some((o) => o.name === c.name || Math.hypot(o.x - c.x, o.y - c.y) < GAP[i])) { bv = v; q = c; } }
    }
    return { z, v: variantOf(seed, z), name: Z.name, land: variantOf.of(seed, z).name, cells: L[z].length / 2 * STEP * STEP, towns: P.towns.filter((t) => t.zone === z).map((t) => t.id), sites: P.sites.flatMap((t, j) => (t.zone === z ? [j] : [])),
      poles: best.map((q, j) => ({ ...pole(q, j + 1), towns: [], sites: [], mines: [] })), lairs };
  });
  const rings = profileAt.rings.map((Z, i) => { const best = pickPoles(P.rings[i + 1], R[i + 1], STEP, [SUB.LOOT, SUB.MOBS]); return { z: i + 1, name: Z.name, cells: R[i + 1].length / 2 * STEP * STEP, poles: [SUB.LOOT, SUB.MOBS].map((k) => pole(best[k - 1], k)) }; });
  const g = { seed, zones, rings, edges: [] }, discs = [];
  const put = (t, r, z) => { let odd = false; for (let i = 0; i < 9 && !odd; i++) { const a = i * Math.PI / 4, d = i ? r : 0; odd = zoneAt(seed, Math.round(t.x + Math.cos(a) * d), Math.round(t.y + Math.sin(a) * d)) !== z; } const m = zones[z - 1].poles[SUB.TROC - 1].place, k = m.what === 'town' && P.towns[m.id] === t ? SUB.TROC : 0; if (odd || k) discs.push({ x: t.x, y: t.y, r2: r * r, far: (r + KEEP) ** 2, z, k }); }; // seuls comptent les lieux à cheval sur deux zones, et les bourgs-marchés
  for (const t of P.towns) put(t, (t.r || 1) + 2, t.zone); for (const t of P.sites) put(t, (t.r || 3) + 1, t.zone);
  const E = { g, discs, px: [zones, rings].map((A) => A.map((q) => q.poles)) }, sub = (x, y) => zones[(code(E, seed, x, y, 0) & 255) - 1].poles[((code(E, seed, x, y, 0) >> 8) & 7) - 1];
  for (const [A, C] of [[zones, L], [rings, R]]) for (const q of A) { const l = C[q.z], n = q.poles.map(() => 0); for (let i = 0; i < l.length; i += 2) n[q.poles.findIndex((p) => p.k === ((code(E, seed, l[i], l[i + 1], 0) >> 8) & 7))]++; q.poles.forEach((p, j) => { p.share = Math.round(n[j] / (l.length / 2 || 1) * 1000) / 10; }); }
  for (const t of P.towns) sub(t.x, t.y).towns.push(t.id); P.sites.forEach((t, j) => sub(t.x, t.y).sites.push(j)); if (seed === HERE) for (const m of MINES) sub(m.x, m.y).mines.push(m.key);
  g.edges = netOf(seed, g, P.towns, node, (x, y) => { const c = code(E, seed, x, y, 0); return node(c & 255, (c >> 8) & 7, c >> 15); });
  GM.set(seed, E); if (GM.size > 24) for (const k of GM.keys()) if (k !== HERE && k !== seed) { GM.delete(k); break; }
  return E;
}
const of = (seed) => GM.get(seed >>> 0) || build(seed >>> 0);
export function zoneGraph(seed = HERE) { return of(seed).g; }
zoneGraph.node = node;
zoneGraph.of = () => of(HERE).g; // les bourgs, les lieux et les mines d'un monde sont toujours ceux du tracé de ce processus (SETTLEMENTS), même dans un essai sur le terrain d'une autre graine

function code(E, seed, x, y, cur) { // zone | subZone << 8
  x = surfX(realX(x)); let z = 0, k = 0, pv = 0; // à l'étage ou au fond d'une mine : le pays est celui du dehors
  for (const d of E.discs) { const dx = x - d.x, dy = y - d.y; const q = dx * dx + dy * dy; if (q <= d.far && (q <= d.r2 || (d.z === cur && !z))) { z = d.z; k = d.k; if (q <= d.r2) break; } } // le héros qui longe un rempart ne change pas de zone à chaque pas (un voile couvre l'écran à chaque passage)
  if (!z) { z = zoneAt(seed, x, y, cur); pv = zoneRaw.last(); }
  if (!k) { let bd = 1e12; for (const p of E.px[pv][z - 1]) { const dx = x - p.x, dy = y - p.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; k = p.k; } } }
  return z | (pv ? k | SUB.PVP : k) << 8;
}
export function subZoneAt(seed, x, y) { return code(of(seed), seed >>> 0, x, y, 0) >> 8; }
subZoneAt.both = (seed, x, y, cur = 0) => code(of(seed), seed >>> 0, x, y, cur);

const SEEN = new WeakMap(); // monde -> dernière case et derniers octets écrits de chaque être (jamais sauvegardé)
zoneGraph.stamp = (s, i) => {
  let o = SEEN.get(s); if (!o || o.at.length < s.cap) SEEN.set(s, o = { at: new Int32Array(s.cap), c: new Uint16Array(s.cap).fill(0xffff) });
  const b = i * 64, dv = s.dv, at = dv.getInt32(b + 4, true), old = dv.getUint16(b + 8, true); const me = i === s.playerIdx; if (me) s.pvp = old >= 0x8000; if (o.at[i] === at && o.c[i] === old) return 0;
  const c = code(of(HERE), (s.grid ? s.grid.seed : s.seed) >>> 0, dv.getInt16(b + 4, true), dv.getInt16(b + 6, true), me ? old & 255 : 0); // le héros garde sa zone au passage d'une frontière (hystérésis) : ni ambiance ni carton qui clignotent
  o.at[i] = at; o.c[i] = c; if (me) s.pvp = c >= 0x8000; if (c === old) return 0;
  dv.setUint16(b + 8, c, true); return 1;
};
zoneGraph.sweep = (s, from, step) => { // un être sur step, à partir de from : qui n'a pas bougé ne coûte que deux lectures
  const o = SEEN.get(s), dv = s.dv, all = !o || o.at.length < s.cap;
  for (let i = from, b = i * 64; i < s.npcCount; i += step, b += step * 64) if (all || i === s.playerIdx || o.at[i] !== dv.getInt32(b + 4, true) || o.c[i] !== dv.getUint16(b + 8, true)) zoneGraph.stamp(s, i);
};

zoneGraph.pack = () => of(HERE);
zoneGraph.take = (p) => { if (!p || !p.g || p.g.seed !== HERE || GM.has(HERE)) return false; GM.set(HERE, p); return true; };

export function zoneOfTown(id) { return (SETTLEMENTS[id] || SETTLEMENTS[0]).zone; }
export function poleOf(z, k, pv = 0) { const Z = (pv ? of(HERE).g.rings : of(HERE).g.zones)[z - 1]; return (Z && Z.poles.find((p) => p.k === (k & 7))) || null; }
