// tools/gen/60_zones.mjs — Section « zones » de tools/gen.mjs : les deux îles et les 5 zones de la graine.
//   combinaison de variantes tirée par la graine (chiffres Z1..Z5 et indice 0..242) ; surface de chaque île, dans la côte et au
//   sec (km², 1 case sur 2) ; par zone PvE et par anneau PvP : surface au sec et pays (eau / forêt / marais / ouvert / roche, en %
//   de la zone) ; largeur mini du détroit d'eau profonde entre les deux îles (lignes parallèles à leur axe).
//   Fleuve commun (fleuve.js) : longueur, biefs traversés dans l'ordre, largeur (source, Z1, embouchure, maxi lue en coupe dans le
//   terrain), passage au plus près de l'origine, part du parcours au ras de la mer, creux maxi de sa vallée, routes qui le croisent,
//   ponts posés. Défauts « ! » : fleuve interrompu (case de l'axe ni en eau ni sous un pont), bief hors de sa zone, route coupée sans
//   pont, bâti ou lieu dans le lit.
//   Lieux : bourgs et hameaux habités par zone PvE, Route Royale (cases à moins de 3 de front, portes exceptées), Grand Pont (longueur),
//   débouchés, citadelle. Défauts « ! » : zone sans lieu de vie, bourg hors de sa zone, route royale coupée ou étroite, pont interrompu,
//   débouché ou chemin dans l'eau, second passage possible entre les îles (diffusion à pied depuis le parvis, pont barré), bourg, lieu ou
//   route sur l'île PvP.
//   Sous-zones (zone_graph.js) : part Farm/Troc/Loot/Mobs de chaque zone et Loot/Mobs de chaque anneau (% des cases), chemin moyen d'une case à son pôle, poids du
//   graphe (noms et places des pôles : tools/map.mjs png --sub). Défauts « ! » : pôle manquant (ou posé faute de mieux sur une case nue), pôle hors de sa zone, sous-zone de moins de 5 % de sa
//   zone, case de terre sans sous-zone, pôle qu'aucune arête ne relie aux autres.
//   Départs (start_sites.js) : zone de chacun des cinq départs du héros, « - » faute de lieu. Défauts « ! » : départ sur l'île PvP ou au-delà de la
//   zone 2, moins de quatre départs possibles.
//   Défauts « ! » : terre dans le détroit (hors des deux îles), terre PvP hors bornes (x ≤ 1024, |y| < 2000), détroit de moins
//   de 30 cases d'eau profonde. Sur un arbre d'avant les deux îles (main v22) : île PvE seule.
const KM = 4 / 1e6, r2 = (v) => Math.round(v * 100) / 100, pc = (a, b) => (b ? Math.round(a / b * 100) : 0);
const KIND = [3, 1, 1, 2, 4, 3, 1, 2, 4, 3]; // biome -> 1 forêt (pinède, forêt profonde, boulaie), 2 marais (+ tourbière), 3 ouvert (prairie, lande, grève), 4 roche (hautes terres, névés)

export default async function ({ seed, imp, grid, c }) {
  const L = await imp('land'), ZC = await imp('zone_canon'), I = await imp('isles'), CO = await imp('collide'), out = {}, a = {};
  const p = I ? I.pvpOf(seed) : null, isPvp = (x, y) => !!(I && L.zoneRaw.pvp(seed, x, y));
  if (ZC) { out['combinaison (variantes Z1 à Z5)'] = ZC.variantOf.combo(seed).join(''); out['combinaison : indice (0 à 242)'] = ZC.variantOf.index(seed); }
  const isle = (pv, x0, y0, x1, y1) => { // surfaces et pays d'une île sur son cadre, 1 case sur 2
    const z = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]); let coast = 0, dry = 0;
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
      if (!(L.zoneRaw(seed, x, y) < L.COAST) || isPvp(x, y) !== pv) continue;
      coast++; L.landAt(seed, x, y, a); const wet = a.e < 0.2 || a.rv; if (!wet) dry++; z[a.z][wet ? 0 : KIND[a.b]]++;
    }
    const n = pv ? 'PvP' : 'PvE';
    out[`île ${n} : dans la côte (km²)`] = r2(coast * 4 * KM); out[`île ${n} : au sec (km²)`] = r2(dry * 4 * KM);
    for (let k = 1; k <= 5; k++) { const t = z[k].reduce((s, v) => s + v, 0); out[`${n} Z${k} : au sec (km²)`] = r2((t - z[k][0]) * 4 * KM); out[`${n} Z${k} : eau/forêt/marais/ouvert/roche (%)`] = z[k].map((v) => pc(v, t)).join('/'); }
  };
  isle(false, -530, -530, 530, 530);
  if (!p) return out;
  const F = await imp('fleuve'); if (F) Object.assign(out, await fleuve({ seed, imp, grid, c, L, CO, F }));
  const SR = await imp('strait'); if (SR && (await imp('settlement')).townCell.sites) Object.assign(out, await lieux({ seed, imp, grid, CO, SR }));
  const ZG = await imp('zone_graph'); if (ZG) Object.assign(out, await graphe({ seed, imp, L, ZC, ZG, p }));
  Object.assign(out, await departs({ seed, imp, grid }));
  isle(true, p.cx - 390, p.cy - 390, p.cx + 390, p.cy + 390);
  out['île PvP : centre'] = p.cx + ',' + p.cy;
  // terre hors des deux îles (îlot dans le détroit ou au large) et terre PvP hors bornes : cadre des deux îles, 1 case sur 3
  let stray = 0, far = 0; const x0 = Math.min(-560, p.cx - 420), x1 = Math.max(560, p.cx + 420), y0 = Math.min(-560, p.cy - 420), y1 = Math.max(560, p.cy + 420);
  for (let y = y0; y <= y1; y += 3) for (let x = x0; x <= x1; x += 3) {
    const g = L.elev.at(seed, x, y); if (g.e < 0.2) continue;
    if (isPvp(x, y)) { if (x > I.ISLES.XMAX || Math.abs(y) >= I.ISLES.YMAX || Math.hypot(x - p.cx, y - p.cy) > p.r + 30) far++; } else if (Math.hypot(x, y) > 520) stray++;
  }
  // détroit : plus longue suite de cases d'eau profonde (eau, ni vive ni gelable, sans pied) entre la dernière terre PvE et la première terre PvP
  const s = { grid: c, seed, cellAt: (x, y) => grid.getCell(c, x, y) }, deep = (x, y) => { const v = grid.getCell(c, x, y); return !!(SR && SR.straitOf.at(seed, x, y, 3) >= 0) || ((v & 15) === 4 && !((v >> 17) & 7) && CO.solidAt(s, x, y)); }; // le Grand Pont n'est pas une terre
  let min = 1e9;
  for (let o = -240; o <= 240; o += 12) {
    let run = 0, best = 0, hit = 0;
    for (let t = 300; t < p.d && !hit; t++) {
      const x = Math.round(p.ux * t - p.uy * o), y = Math.round(p.uy * t + p.ux * o);
      if (deep(x, y)) { run++; if (run > best) best = run; continue; }
      run = 0; if ((grid.getCell(c, x, y) & 15) === 4) continue;
      if (isPvp(x, y)) hit = 1; else best = 0;
    }
    if (best < min) min = best;
  }
  out['détroit : largeur mini d\'eau profonde (cases)'] = min;
  out['!terre hors des deux îles'] = stray * 9; out['!terre PvP hors bornes (x ≤ 1024, |y| < 2000)'] = far * 9; out['!détroit de moins de 30 cases'] = min < I.ISLES.STRAIT ? 1 : 0;
  return out;
}

async function graphe({ seed, imp, L, ZC, ZG, p }) { // les 20 sous-zones de l'île PvE et les 10 de l'île PvP, case par case (1 sur 3)
  const B = await imp('biome'), g = ZG.zoneGraph(seed), n = new Map(), t = new Map(), out = {}, add = (M, k, v = 1) => M.set(k, (M.get(k) || 0) + v), way = new Map(); let bare = 0;
  for (const [cx, cy, r, pv] of [[0, 0, 530, false], [p.cx, p.cy, 390, true]]) for (let y = cy - r; y <= cy + r; y += 3) for (let x = cx - r; x <= cx + r; x += 3) {
    if (B.zoneAt.sea(seed, x, y) || !!L.zoneRaw.pvp(seed, x, y) !== pv) continue; const c = ZG.subZoneAt.both(seed, x, y), k = (c >> 8) & 7; if (!(k >= (pv ? 3 : 1) && k <= 4) || !!(c & 0x8000) !== pv) { bare++; continue; } add(n, c); add(t, (pv ? 8 : 0) + (c & 255)); if (!pv) { const q = g.zones[(c & 255) - 1].poles[k - 1]; add(way, c & 255, Math.hypot(q.x - x, q.y - y)); }
  }
  let miss = 0, small = 0, off = 0; const up = Array.from({ length: 30 }, (_, i) => i), f = (i) => (up[i] === i ? i : (up[i] = f(up[i]))); for (const e of g.edges) up[f(e.a)] = f(e.b);
  for (const [A, K, pv] of [[g.zones, [1, 2, 3, 4], 0], [g.rings, [3, 4], 1]]) A.forEach((z) => {
    const P = K.map((k) => z.poles.find((q) => q.k === k)), v = K.map((k) => (n.get(z.z | (k | (pv ? 128 : 0)) << 8) || 0) / (t.get(pv * 8 + z.z) || 1) * 100), name = `${pv ? 'PvP' : 'PvE'} Z${z.z} : `;
    P.forEach((q, i) => { if (!q || !q.name || q.place.what === 'cell') miss++; else if (ZG.subZoneAt.both(seed, q.x, q.y) !== (z.z | (K[i] | (pv ? 128 : 0)) << 8)) off++; if (v[i] < 5) small++; });
    out[name + (pv ? 'Loot/Mobs (% des cases)' : 'Farm/Troc/Loot/Mobs (% des cases)')] = v.map((q) => Math.round(q)).join('/');
  });
  out['PvE Z1 à Z5 : chemin moyen d\'une case à son pôle (cases)'] = [1, 2, 3, 4, 5].map((z) => Math.round((way.get(z) || 0) / (t.get(z) || 1))).join('/');
  out['graphe des zones : arêtes'] = g.edges.length; out['graphe des zones : poids (Ko)'] = r2(JSON.stringify(g).length / 1024);
  out['!pôle manquant'] = miss; out['!pôle hors de sa sous-zone'] = off; out['!sous-zone de moins de 5 % de sa zone'] = small; out['!terre sans sous-zone (cases)'] = bare * 9; out['!pôles isolés du graphe'] = up.filter((_, i) => f(i) !== f(0)).length;
  return out;
}

async function departs({ seed, imp, grid }) { // où commence une vie sur cette graine
  const Q = await imp('start_sites'), out = {}; if (!Q) return out; const S = await imp('state'), CO = await imp('collide'), B = await imp('biome'), s = S.createWorldState(seed); CO.installCollide(s, grid.getCell); grid.getCell.sparse(s.grid, true);
  const L = Q.START_KINDS.map((_, k) => Q.pickScene(s, 0, k)), has = L.filter(Boolean);
  out['départs : zone de chacun (bas-fonds, arrivant, loup, ermite, convoi)'] = L.map((q) => (q ? B.zoneAt(seed, q.x, q.y) : '-')).join(' ');
  out['!départs : sur l\'île PvP ou au-delà de la zone 2'] = has.filter((q) => B.zoneAt.pvp(seed, q.x, q.y) || B.zoneAt(seed, q.x, q.y) > 2).length; out['!départs : moins de quatre possibles'] = has.length < 4 ? 1 : 0;
  return out;
}

async function fleuve({ seed, imp, grid, c, L, CO, F }) {
  const ST = await imp('settlement'), SI = await imp('settle_sites'), BP = await imp('bridge_plan'), B = await imp('biome'), TC = ST.TC, f = F.fleuveOf(seed), P = f.pts, n = P.length, o = {}, out = {};
  const s = { grid: c, seed, cellAt: (x, y) => grid.getCell(c, x, y) }, bed = (x, y) => { F.fleuveAt(seed, x, y, o); return o.d < o.w; }, deck = (x, y) => { const b = BP.bridgeAt(x, y); return !!(b && !b.quay && b.cells.length); };
  const reach = []; let dry = 0, off = 0, near = 1e9, wide = 0, flat = 0, dug = 0, seen = '';
  for (let i = 0; i < n; i++) {
    const [x, y] = P[i], q = P[Math.min(n - 1, i + 1)], r = P[Math.max(0, i - 1)], l = Math.hypot(q[0] - r[0], q[1] - r[1]), nx = -(q[1] - r[1]) / l, ny = (q[0] - r[0]) / l;
    F.fleuveAt(seed, x, y, o); if (reach[reach.length - 1] !== o.k) reach.push(o.k); if (B.zoneAt(seed, x, y) !== F.fleuveAt.zone[o.k]) off++; if (f.E[i] <= F.FLEUVE.LOW + 1e-4) flat++; dug = Math.max(dug, F.fleuveOf.ground.sol(seed, x, y) - f.E[i]);
    near = Math.min(near, Math.hypot(x, y)); let w = 0; for (let u = -10; u <= 10; u += 0.25) if (L.elev.at(seed, x + nx * u, y + ny * u).rv === 2) w += 0.25; if (w > wide) wide = w;
    for (let u = 0; i && u < 1; u += 0.1) { const X = Math.round(r[0] + (x - r[0]) * u), Y = Math.round(r[1] + (y - r[1]) * u), k = X + ',' + Y; if (k === seen) continue; seen = k; if ((grid.getCell(c, X, Y) & 15) !== 4 && !deck(X, Y)) dry++; }
  }
  const roads = new Set(), cut = new Set(), decks = new Set(), side = (x, y) => { let b = 0, bd = 1e9; for (let i = 0; i + 1 < n; i++) { const d = (x - P[i][0]) ** 2 + (y - P[i][1]) ** 2; if (d < bd) { bd = d; b = i; } } const [ax, ay] = P[b], [bx, by] = P[b + 1]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0; };
  for (const r of ST.ROADS) for (let i = 0, into = null, ok = 0; i < r.cells.length; i += 2) { // d'une rive à l'autre : une route, un pont
    const x = r.cells[i], y = r.cells[i + 1], id = r.a + '-' + r.b; if (!bed(x, y)) { if (into !== null && side(x, y) !== into) { roads.add(id); if (!ok) cut.add(id); } into = null; ok = 0; continue; }
    if (into === null) into = i ? side(r.cells[i - 2], r.cells[i - 1]) : side(x, y); if (deck(x, y)) { ok = 1; decks.add(BP.bridgeAt(x, y)); } if ((grid.getCell(c, x, y) & 15) === 4 || CO.solidAt(s, x, y)) cut.add(id);
  }
  const all = new Set(); let built = 0; for (const b of BP.bridgesOf()) if (!b.quay) for (let i = 0; i < b.cells.length; i += 2) if (bed(b.cells[i], b.cells[i + 1])) { all.add(b); break; }
  for (const t of [...ST.SETTLEMENTS, ...SI.SITES]) { F.fleuveAt(seed, t.x, t.y, o); if (o.d - o.w < (t.r || 1)) built++; for (const h of [...(t.lots || []), ...(t.works || []), ...(t.walls || []), ...(t.farms || []), ...(t.props || [])]) if (bed(Math.round(h.x), Math.round(h.y))) built++; }
  out['fleuve : longueur (cases)'] = Math.round(f.len); out['fleuve : biefs de la source à la mer'] = reach.map((k) => 'Z' + F.fleuveAt.zone[k]).join(' ');
  out['fleuve : largeur source / Z1 / embouchure (cases)'] = [f.W[0], f.W[P.reduce((b, p, i) => (Math.hypot(...p) < Math.hypot(...P[b]) ? i : b), 0)], f.W[n - 1]].map((w) => (w * 2).toFixed(1)).join(' / '); out['fleuve : largeur maxi en coupe (cases)'] = Math.round(wide * 10) / 10;
  out['fleuve : passe à N cases de l\'origine'] = Math.round(near); out['fleuve : au ras de la mer (%)'] = pc(flat, n); out['fleuve : creux maxi de la vallée (élévation, %)'] = Math.round(dug * 100);
  out['fleuve : routes qui le croisent'] = roads.size; out['fleuve : ponts de route posés'] = decks.size; out['fleuve : tous les ponts'] = all.size;
  out['!fleuve interrompu (cases de l\'axe à sec)'] = dry; out['!fleuve : biefs manquants ou répétés'] = Math.abs(reach.length - 9); out['!fleuve : points de l\'axe hors de la zone du bief'] = off; out['!fleuve : routes coupées sans pont'] = cut.size; out['!fleuve : bâti ou lieu dans le lit'] = built;
  return out;
}

async function lieux({ seed, imp, grid, CO, SR }) { // la vie de chaque zone et le chemin du détroit
  const ST = await imp('settlement'), SI = await imp('settle_sites'), { OUTER } = await imp('settle_strait'), { layRoyal } = await imp('settle_royal'), B = await imp('biome'), RL = await imp('relief'), v = SR.straitOf(seed), T = ST.SETTLEMENTS, TC = ST.TC, out = {};
  const c = grid.createChunkCache(seed, 256), s = { grid: c, seed, npcCount: 0, cellAt: (x, y) => grid.getCell(c, x, y) }, live = [0, 0, 0, 0, 0, 0], gates = T.flatMap((t) => t.walls.filter((w) => w.k === 'gate')), door = (x, y) => gates.some((q) => Math.hypot(q.x - x, q.y - y) < 3.5), M = new Map();
  let off = 0, isl = 0; for (const t of T) { if (t.kind !== 'cross') live[t.zone]++; if (t.zone !== B.zoneAt(seed, t.x, t.y, t.zone)) off++; }
  for (const t of [...T, ...SI.SITES]) if (B.zoneAt.pvp(seed, t.x, t.y)) isl++; for (const r of ST.ROADS) for (let i = 0; i < r.cells.length; i += 8) if (B.zoneAt.pvp(seed, r.cells[i], r.cells[i + 1])) { isl++; break; }
  const ok = (x, y) => { const k = (x + 4096) * 8192 + y + 4096; let r = M.get(k); if (r === undefined) M.set(k, r = (ST.townCell(x, y) >= TC.ROAD || SR.straitOf.at(seed, x, y) >= 0) && !CO.solidAt(s, x, y)); return r; };
  const go = (min) => { const r = T[0].royal; if (!r) return 0; const q = [r[r.length - 2], r[r.length - 1]], seen = new Set([q.join()]); while (q.length) { const y = q.pop(), x = q.pop(); if (y === v.y1 && Math.abs(x - v.x) < 3) return 1; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Y = y + j, k = X + ',' + Y; if (seen.has(k) || !ok(X, Y) || !(door(X, Y) || layRoyal.width(X, Y, ok) >= min)) continue; seen.add(k); q.push(X, Y); } } return 0; };
  let thin = 0, len = 0; for (const c0 of [...T.map((t) => t.royal || []), ...ST.ROADS.filter((r) => r.royal).map((r) => r.cells)]) for (let i = 0; i < c0.length; i += 2) { len++; if (!door(c0[i], c0[i + 1]) && !(ok(c0[i], c0[i + 1]) && layRoyal.width(c0[i], c0[i + 1], ok) >= 2.8)) thin++; }
  const R = {}; let hole = 0; for (let y = v.a; y !== v.y1 + v.sy; y += v.sy) for (let i = -2; i <= 2; i++) { RL.reliefCell(c, v.x + i, y, R); if (CO.solidAt(s, v.x + i, y) || (R.water === R.water && R.walk < R.water + 0.3)) hole++; }
  const wet = (x, y) => (grid.getCell(c, x, y) & 15) === 4 || CO.solidAt(s, x, y); let bad = 0; for (const m of v.mouths) if (wet(m.x, m.y)) bad++; for (const p of OUTER.paths) for (let i = 0; i < p.cells.length; i += 2) if (wet(p.cells[i], p.cells[i + 1])) bad++;
  // un corps qui a pied jusqu'à la taille, lâché sur le parvis, pont barré au milieu : jusqu'où va-t-il ?
  const EW = await imp('elem_water'), mid = Math.round((v.y0 + v.y1) / 2), free = (x, y) => { const g = grid.getCell(c, x, y); return (g & 15) === 4 ? !((g >> 20) & 1) && EW.waterDepthAt(s, x, y) <= 0.95 : !CO.solidAt(s, x, y); }, q = [v.plaza.x, v.plaza.y + 3 * v.sy], seen = new Set([q.join()]); let away = 0;
  while (q.length && away < 9) { const y = q.pop(), x = q.pop(); if (Math.abs(x - v.x) > 2 && !B.zoneAt.pvp(seed, x, y)) away++; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j, k = X + ',' + Y; if (seen.has(k) || (Y === mid && Math.abs(X - v.x) <= 2) || !free(X, Y)) continue; seen.add(k); q.push(X, Y); } }
  out['lieux de vie par zone (Z1 à Z5)'] = live.slice(1).join(' '); out['Route Royale : longueur (cases)'] = len; out['Route Royale : cases à moins de 3 de front'] = thin; out['Grand Pont : cases d\'eau franchies'] = v.len; out['Grand Pont : sens et colonne'] = (v.sy > 0 ? 'sud' : 'nord') + ', x ' + v.x; out['débouchés'] = v.mouths.map((m) => m.x + ',' + m.y).join(' '); out['citadelle'] = v.cit.x + ',' + v.cit.y;
  out['!zones sans lieu de vie'] = live.slice(1).filter((n) => !n).length; out['!bourgs hors de leur zone'] = off; out['!Route Royale coupée ou étroite'] = go(2.8) ? 0 : 1; out['!Grand Pont interrompu (cases)'] = hole; out['!débouchés et chemins PvP dans l\'eau ou murés'] = bad; out['!second passage entre les îles'] = away ? 1 : 0; out['!bourg, lieu ou route sur l\'île PvP'] = isl;
  return out;
}
