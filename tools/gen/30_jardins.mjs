// tools/gen/30_jardins.mjs — Section de tools/gen.mjs : maisons et leurs barrières (jardins clos, cours, contenu, familles de
// bordure, portes et cours atteignables). « ! » : défaut ; « = » : empreinte des pièces (taille, façade, seuil), des ateliers, des
// fermes et des lieux-dits, qui ne doivent pas bouger d'une version à l'autre (parties en cours).
const H = (h, v) => Math.imul(h ^ (v | 0), 0x9e3779b1) >>> 0, hs = (h, s) => { for (let i = 0; i < s.length; i++) h = H(h, s.charCodeAt(i)); return h; };
export default async function ({ town, sites, imp, cell, seed }) {
  const I = await imp('interiors'), G = await imp('settle_garden'), F = await imp('foot'), T = town.SETTLEMENTS, ALL = [...T, ...sites.SITES], TC = town.TC, out = {};
  const shut = (x, y) => { const c = cell(x, y); return c.flags & 1 && c.surf !== 4; }; // l'eau n'enferme pas (gué)
  const free = (x0, y0) => { // rejoint-on un chemin (ou 1200 cases de pays ouvert) sans passer un décor ?
    if (shut(x0, y0)) return false; const seen = new Set([x0 * 8192 + y0]), q = [x0, y0];
    for (let h = 0; h < q.length && q.length < 2400; h += 2) { if (town.townCell(q[h], q[h + 1]) >= TC.ROAD) return true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = q[h] + dx, y = q[h + 1] + dy, k = x * 8192 + y; if (!seen.has(k) && !shut(x, y)) { seen.add(k); q.push(x, y); } } }
    return q.length >= 2400;
  };
  const near = (x, y, R) => { let b = null, bd = 1e9; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j, d = (X - x) ** 2 + (Y - y) ** 2; if (d < bd && !shut(X, Y) && cell(X, Y).surf !== 4) { bd = d; b = [X, Y]; } } return b; };
  let hr = 7, hw = 7, houses = 0, small = 0, gs = 0, walled = 0, gw = 0, doors = 0, yards = 0, yardShut = 0, spotShut = 0, bare = 0, nude = 0, wet = 0, gates = 0, objs = 0, gateShut = 0;
  const kinds = {}, runsK = {}, by = {}, shutYard = [], shutSpot = [];
  for (const r of I.ROOMS) { hr = hs(H(H(H(H(H(hr, r.x), r.y), r.w), r.dp), r.d[0] * 3 + r.d[1]), r.type); if (r.in) { hr = H(H(H(H(hr, r.in[0]), r.in[1]), r.out[0]), r.out[1]); if (!free(r.out[0], r.out[1])) doors++; } }
  for (const t of ALL) {
    for (const w of t.works || []) hw = H(H(hw, w.x), w.y);
    for (const f of t.farms || []) { hw = H(H(hw, Math.round(f.x * 4)), Math.round(f.y * 4)); for (const v of f.path || []) hw = H(hw, v); if (f.house) hw = H(H(hw, f.house.x), f.house.y); }
    for (const k in t.spots || {}) { const p = t.spots[k]; if (!p || typeof p.x !== 'number') continue; hw = H(H(hw, Math.round(p.x * 4)), Math.round(p.y * 4)); const q = p.quay || (p.cave ? [p.x, p.y] : null) || near(p.x, p.y, 4); if (!q || !free(Math.round(q[0]), Math.round(q[1]))) { spotShut++; shutSpot.push(t.key + '.' + k); } }
    for (const r of t.fences || []) { runsK[r.k] = (runsK[r.k] | 0) + 1; gates += !!r.leaf; }
    for (const o of t.garden || []) { objs++; by[o.m] = (by[o.m] | 0) + 1; }
  }
  for (const t of T) {
    const O = [...t.props.map((p) => ({ m: p.k, x: p.x, y: p.y })), ...(t.garden || [])], burg = !!(t.plan || t.walls.length);
    for (const l of t.lots) {
      houses++; if (burg) walled++; else small++;
      const g = l.garden; if (g) { if (burg) gw++; else gs++; kinds[g.kind] = (kinds[g.kind] | 0) + 1; if (!free(g.gate[0], g.gate[1])) gateShut++; for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) if (cell(x, y).surf === 4) wet++; }
      if (!l.yard) continue; yards++;
      const c = near(l.yard.x, l.yard.y, 2), has = O.some((o) => Math.hypot(o.x - l.yard.x, o.y - l.yard.y) < 2.6 && !/^crop_/.test(o.m)), crop = O.some((o) => Math.hypot(o.x - l.yard.x, o.y - l.yard.y) < 2.6 && /^crop_/.test(o.m));
      if (!c || !free(c[0], c[1])) { yardShut++; shutYard.push(t.key + '@' + l.x + ',' + l.y); }
      if (!has && !crop) { bare++; if (l.yard.veg) nude++; }
    }
  }
  if (process.env.GEN_LIST) console.error(`graine ${seed} : cours fermées ${shutYard.join(' ')} ; lieux-dits fermés ${shutSpot.join(' ')}`);
  Object.assign(out, { maisons: houses, 'jardins clos': gs + gw, 'jardins, hameaux et villages (%)': Math.round(100 * gs / Math.max(1, small)), 'jardins, villes à remparts (%)': Math.round(100 * gw / Math.max(1, walled)) });
  for (const k of ['veg', 'flower', 'yard', 'orchard']) out['jardins : ' + k] = kinds[k] | 0;
  for (const k of ['wood', 'stone', 'hedge']) out['bordures : ' + k] = runsK[k] | 0;
  Object.assign(out, { 'portillons et battants': gates, '=empreinte des pièces': hr, '=empreinte des ateliers, fermes, lieux-dits': hw, '!portes enfermées': doors, '!portillons enfermés': gateShut, '!cours inatteignables': yardShut, '!lieux-dits inatteignables': spotShut, "!jardins sur l'eau": wet, cours: yards, '!cours vides': bare, '!potagers nus': nude, 'objets de t.garden': objs });
  for (const k of Object.keys(by).sort()) out['  ' + k] = by[k];
  if (G && G.gardens.stat) for (const k in G.gardens.stat) out[k] = G.gardens.stat[k];
  if (F && G && G.gardens.time) out['temps des jardins (ms)'] = Math.round(G.gardens.time);
  return out;
}
