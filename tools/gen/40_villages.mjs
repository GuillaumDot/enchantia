// tools/gen/40_villages.mjs — Villages et villes reliés : le sentier de chaque élément (mare, verger, pâture, coupe, mine, cimetière,
// ferme, atelier) rejoint-il le réseau de la place ? détour, eau, poternes, arbres du bourg, forme des places, cours de ferme, bêtes au pré.
const LINK = { pond: 3.5, harbor: 5.5, stilts: 4.5, orchard: 4, pasture: 3.6, lumber: 3, mine: 4 }, K = (x, y) => (x + 4096) * 8192 + (y + 4096);
export function netOf(at, TC, t, R = t.r + 44) { // cases de chemin d'un seul tenant (8 voisins) avec la place du bourg
  const S = new Set(), q = []; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (at(t.x + dx, t.y + dy) >= TC.ROAD) { S.add(K(t.x + dx, t.y + dy)); q.push(t.x + dx, t.y + dy); }
  while (q.length) { const y = q.pop(), x = q.pop(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy, k = K(nx, ny); if (S.has(k) || Math.abs(nx - t.x) > R || Math.abs(ny - t.y) > R || at(nx, ny) < TC.ROAD) continue; S.add(k); q.push(nx, ny); } }
  return S;
}
export function targetsOf(t) { // ce qu'un sentier doit desservir : [motif, x, y]
  const T = [];
  for (const [f, s] of Object.entries(t.spots || {})) { if (!s || s.dx === undefined) continue; const R = f === 'grave' ? (s.R || 3) + 0.5 : LINK[f]; if (R) T.push([f, s.x - s.dx * (R + 0.5), s.y - s.dy * (R + 0.5)]); }
  for (const f of t.farms) T.push(['ferme', f.hay[0] - Math.cos(f.a), f.hay[1] - Math.sin(f.a)]);
  for (const w of t.works || []) if (w.kit !== 'castle') T.push(['atelier', w.x + Math.sin(w.rot) * 2, w.y + Math.cos(w.rot) * 2]);
  return T;
}
export default async function ({ imp, seed, grid, town, land, cell }) {
  const TC = town.TC, at = (x, y) => town.townCell(Math.round(x), Math.round(y)), T = town.SETTLEMENTS.filter((t) => t.r > 0), G = await imp('settle_grid'), F = await imp('settle_feat'), I = await imp('interiors'), P = await imp('settle_path');
  const FL = await imp('fleuve'), BP = await imp('bridge_plan'), fo = {}, river = (x, y) => { if (!FL || FL.fleuveAt(seed, x, y, fo).d >= fo.w) return false; const b = BP.bridgeAt(x, y); return !!(b && !b.quay && b.cells.length); }; // sur un pont du Fleuve commun : compté par 60_zones
  let n = 0, ok = 0, okW = 0, nW = 0, eau = 0, shut = 0, shutY = 0, steps = 0, line = 0, lanes = 0, bad = 0, ring = [0, 0, 0, 0], post = [], big = 0, fy = 0, fh = 0, rond = 0, nr = 0, hs = 7;
  const king = new Set(); for (const c of [...T.map((t) => t.royal || []), ...(town.ROADS || []).filter((r) => r.royal).map((r) => r.cells)]) for (let i = 0; i < c.length; i += 2) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) king.add(K(c[i] + k, c[i + 1] + j)); // Route Royale : ses trois cases passent l'eau sur un pont ou une chaussée, comptée par 60_zones
  const kinds = [0, 0, 0], walk = (x, y) => { const c = cell(x, y); return !(c.flags & 1) && (c.surf !== 4 || c.flags & 4); };
  for (const t of T) {
    const N = netOf(at, TC, t);
    for (const [f, x, y] of targetsOf(t)) {
      let hit = false; const X = Math.round(x), Y = Math.round(y); for (let dy = -2; dy <= 2 && !hit; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5 && N.has(K(X + dx, Y + dy))) { hit = true; break; }
      if (f === 'atelier') { nW++; okW += hit; } else { n++; ok += hit; }
    }
    for (const l of t.lanes || []) { lanes++; steps += l.cells.length / 2; line += l.d; }
    const R = t.r + 40; // eau sous les rues et sentiers du bourg (hors routes) ; arbres plantés ; anneau de lisière
    for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) {
      const c = at(x, y); if (c >= TC.STREET && land.wetAt(x, y) && !river(x, y) && !king.has(K(x, y))) eau++;
      if (G.planted(x, y)) kinds[G.planted.kind ? G.planted.kind(x, y) : 0]++;
      const d = Math.hypot(x - t.x, y - t.y), v = t.plan ? 2 : 0; if (d >= t.r - 2 && d <= t.r + 6) { const q = cell(x, y); if (q.surf !== 4) { ring[v + 1]++; if (q.cover === 2 && q.flags & 1) ring[v]++; } }
    }
    for (const [x, y] of t.trees || []) { // arbres de bourg mal plantés : sur un chemin ou contre lui, dans un champ, une cour, sur une clôture
      let b = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(x + dx, y + dy) >= TC.ROAD) b = 1;
      if (at(x, y) > TC.TOWN || (await imp('fence_line')).fenceAt(x, y)) b = 1; bad += b;
    }
    if (t.walls.length) { const g = I.GATES.filter((q) => q.town === t.id); post.push(t.walls.filter((w) => w.k === 'gate' && w.post).length); for (const q of g) if (q.cells.length > 5) big++; }
    if (!t.plan) { const D = []; for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; let d = 0; while (d < 9 && (at(t.x + Math.cos(a) * d, t.y + Math.sin(a) * d) === TC.PLAZA || G.planted(Math.round(t.x + Math.cos(a) * d), Math.round(t.y + Math.sin(a) * d)))) d += 0.25; D.push(d); } const m = D.reduce((a, b) => a + b) / 32; rond += Math.sqrt(D.reduce((a, b) => a + (b - m) ** 2, 0) / 32) / m; nr++; }
    const S = new Set(), q = []; for (const k of N) { S.add(k); q.push(Math.floor(k / 8192) - 4096, (k % 8192) - 4096); } // à pied depuis la rue : seuils, cours, repères
    while (q.length) { const y = q.pop(), x = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = K(nx, ny); if (S.has(k) || Math.abs(nx - t.x) > t.r + 36 || Math.abs(ny - t.y) > t.r + 36 || !walk(nx, ny)) continue; S.add(k); q.push(nx, ny); } }
    const near = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (S.has(K(Math.round(x) + dx, Math.round(y) + dy))) return true; return false; };
    for (const r of I.ROOMS) if (r.town === t.id && !r.part) { if (!r.out || !S.has(K(r.out[0], r.out[1]))) shut++; if (r.out) hs = Math.imul(hs ^ (r.out[0] * 8192 + r.out[1]), 0x9e3779b1) >>> 0; }
    for (const l of t.lots) if (l.yard && !near(l.yard.x, l.yard.y, 1)) shutY++;
    for (const [f, s] of Object.entries(t.spots || {})) if (s && !near(s.x, s.y, /pond|harbor|stilts|mine/.test(f) ? 6 : 3)) shutY++;
    for (const f of t.farms) if (f.house) { fh++; const r = I.ROOMS.find((q) => q.x === f.house.x && q.y === f.house.y), c = r && r.out ? at(r.out[0], r.out[1]) : 0; if (c === TC.YARD || c >= TC.ROAD) fy++; }
  }
  // troupeaux de ferme : le point d'attache est-il dans un enclos fermé (tracé de clôture bouclé ou à barrière) ?
  const st = await imp('state'), H = await imp('herd'), C = await imp('collide'), s = st.createWorldState(seed); C.installCollide(s, grid.getCell); H.populateHerds(s, 0, 0);
  const den = new Map(); for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.farm !== undefined && e.kind !== 'chicken') den.set(e.grp, e.den); }
  const encl = T.flatMap((t) => (t.fences || []).filter((r) => r.gate || r.loop).map((r) => r.p)), inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  let pen = 0; for (const [x, y] of den.values()) if (encl.some((p) => inside(p, x, y))) pen++;
  const pc = (a, b) => (b ? Math.round(a / b * 1000) / 10 : 0);
  return { 'éléments à desservir': n, 'reliés à la place (%)': pc(ok, n), 'ateliers reliés (%)': pc(okW, nW), sentiers: lanes, 'cases par sentier': lanes ? +(steps / lanes).toFixed(1) : 0, 'détour (cases / vol d\'oiseau)': line ? +(steps / line).toFixed(2) : 0,
    '!cases de rue ou de sentier sur l\'eau': eau, 'poternes par bourg clos': post.join('/'), '!portails de plus de 5 cases': big, 'arbres plantés 0/1/2': kinds.join('/'), 'arbres en lisière, villages (%)': pc(ring[0], ring[1]), 'arbres en lisière, villes (%)': pc(ring[2], ring[3]),
    '!arbres de bourg mal plantés': bad, '!seuils enfermés': shut, '!cours et repères inatteignables': shutY, 'places : écart au cercle (%)': +(rond / nr * 100).toFixed(1), 'fermettes ouvrant sur une cour ou un sentier': fy + '/' + fh,
    'troupeaux attachés dans un enclos': pen + '/' + den.size, 'empreinte des seuils (une clôture recalée peut décaler une porte d\'une colonne)': hs };
}
