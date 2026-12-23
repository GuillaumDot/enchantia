// tools/gen/20_ponts.mjs — Section de tools/gen.mjs : ponts et sentiers sur l'eau (genres d'ouvrages, berges, rives, bornes, pièces
// posées). « ! » : défaut. L'arbre de base n'a pas de plan des ponts : ses colonnes propres au plan restent vides.
export default async function ({ town, sites, imp, land, cell, c, seed }) {
  const out = {}, P = await imp('bridge_plan'), RL = await imp('relief'), M = await imp('road_marks'), TC = town.TC, R = {}, wet = land.wetAt, cap = (s) => s[0].toUpperCase() + s.slice(1);
  let marks = 0, inWater = 0; for (const t of M.ROAD_MARKS) for (const k in t.batch) for (const p of t.batch[k]) { marks++; if (wet(p.x, p.y)) inWater++; }
  const FL = await imp('fleuve'), fo = {}, river = (x, y) => { if (!FL || FL.fleuveAt(seed, x, y, fo).d >= fo.w) return false; const b = P.bridgeAt(x, y); return !!(b && !b.quay && b.cells.length); }; // sur une passerelle du Fleuve commun : compté par 60_zones
  let trail = 0; for (const t of sites.SITES) { const S = new Set(); for (let i = 0; i < (t.path || []).length; i += 2) if (wet(t.path[i], t.path[i + 1]) && !river(t.path[i], t.path[i + 1])) S.add(t.path[i] + ',' + t.path[i + 1]); trail += S.size; }
  let dam = 0, walk = 0; for (const r of town.ROADS) for (let i = 0; i < r.cells.length; i += 2) { // route posée en digue en travers d'une eau qui continue des deux côtés
    const x = r.cells[i], y = r.cells[i + 1]; if (!wet(x, y) || town.townCell(x, y) !== TC.ROAD) continue; RL.reliefCell(c, x, y, R); if (R.water === R.water) { walk++; continue; }
    const j = Math.max(0, i - 4), k = Math.min(r.cells.length - 2, i + 4), l = Math.hypot(r.cells[k] - r.cells[j], r.cells[k + 1] - r.cells[j + 1]) || 1, nx = -(r.cells[k + 1] - r.cells[j + 1]) / l, ny = (r.cells[k] - r.cells[j]) / l;
    const side = (e) => { for (let m = 1; m <= 5; m++) { const X = Math.round(x + nx * m * e), Y = Math.round(y + ny * m * e); if (town.townCell(X, Y) >= TC.ROAD) continue; return cell(X, Y).surf === 4; } return false; }; if (side(1) && side(-1)) dam++;
  }
  Object.assign(out, { 'cases de route sur une travée': walk, '!cases de digue en travers de l\'eau': dam, 'jalons de route': marks, '!jalons dans l\'eau': inWater, '!cases de sentier de lieu dans l\'eau': trail });
  if (!P || !P.bridgeAt.along) return out;
  const L = P.bridgesOf(), real = L.filter((b) => !b.quay); let fake = 0, step = 0, longest = 0;
  for (const b of real) {
    const o = {}; let a = 0, z = 0; for (let i = 0; i < b.cells.length; i += 2) for (let j = -7; j <= 7; j++) for (let k = -7; k <= 7; k++) { const x = b.cells[i] + k, y = b.cells[i + 1] + j; if (cell(x, y).surf !== 4) continue; P.bridgeAt.along(b, x, y, o); if (o.s < 0 || o.s > 1) continue; if (o.d > 0) a++; else z++; }
    if (!a || !z) fake++; longest = Math.max(longest, b.span);
    for (const [x, y, s] of [[b.x0, b.y0, 0], ...(b.end ? [] : [[b.x1, b.y1, 1]])]) { RL.reliefCell(c, x, y, R); step = Math.max(step, Math.abs(R.walk - RL.reliefCell.deck(c, b, s, -99))); }
  }
  P.BRIDGE.NAME.forEach((n, i) => { out[cap(n)] = real.filter((b) => b.type === i).length; });
  return Object.assign(out, { 'berges remblayées': L.length - real.length, 'portée la plus longue': longest, '!ponts sans eau des deux côtés': fake, '!marche à une tête de pont (cm)': Math.round(step * 100) });
}
