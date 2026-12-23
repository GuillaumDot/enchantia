// tools/gen/60_zones.mjs — Section « zones » de tools/gen.mjs : les deux îles et les 5 zones de la graine.
//   combinaison de variantes tirée par la graine (chiffres Z1..Z5 et indice 0..242) ; surface de chaque île, dans la côte et au
//   sec (km², 1 case sur 2) ; par zone PvE et par anneau PvP : surface au sec et pays (eau / forêt / marais / ouvert / roche, en %
//   de la zone) ; largeur mini du détroit d'eau profonde entre les deux îles (lignes parallèles à leur axe).
//   Fleuve commun (fleuve.js) : longueur, biefs traversés dans l'ordre, largeur (source, Z1, embouchure, maxi lue en coupe dans le
//   terrain), passage au plus près de l'origine, part du parcours au ras de la mer, creux maxi de sa vallée, routes qui le croisent,
//   ponts posés. Défauts « ! » : fleuve interrompu (case de l'axe ni en eau ni sous un pont), bief hors de sa zone, route coupée sans
//   pont, bâti ou lieu dans le lit.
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
  isle(true, p.cx - 390, p.cy - 390, p.cx + 390, p.cy + 390);
  out['île PvP : centre'] = p.cx + ',' + p.cy;
  // terre hors des deux îles (îlot dans le détroit ou au large) et terre PvP hors bornes : cadre des deux îles, 1 case sur 3
  let stray = 0, far = 0; const x0 = Math.min(-560, p.cx - 420), x1 = Math.max(560, p.cx + 420), y0 = Math.min(-560, p.cy - 420), y1 = Math.max(560, p.cy + 420);
  for (let y = y0; y <= y1; y += 3) for (let x = x0; x <= x1; x += 3) {
    const g = L.elev.at(seed, x, y); if (g.e < 0.2) continue;
    if (isPvp(x, y)) { if (x > I.ISLES.XMAX || Math.abs(y) >= I.ISLES.YMAX || Math.hypot(x - p.cx, y - p.cy) > p.r + 30) far++; } else if (Math.hypot(x, y) > 520) stray++;
  }
  // détroit : plus longue suite de cases d'eau profonde (eau, ni vive ni gelable, sans pied) entre la dernière terre PvE et la première terre PvP
  const s = { grid: c, seed, cellAt: (x, y) => grid.getCell(c, x, y) }, deep = (x, y) => { const v = grid.getCell(c, x, y); return (v & 15) === 4 && !((v >> 17) & 7) && CO.solidAt(s, x, y); };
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
