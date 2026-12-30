// tools/gen/15_eaux.mjs — Section « eaux » de tools/gen.mjs : l'eau et le relief sont-ils logiques ? Île PvE entière, case par case.
//   cours d'eau (rivières et ruisseaux hors Fleuve commun) : composantes. Défauts « ! » : cours sans issue (n'atteint ni lac, ni mer, ni Fleuve), eau qui
//   remonte (m, en descendant du bout le plus éloigné jusqu'à l'issue), ravins à sec (cases creusées par une rivière qui ne coule pas), névés à 3 cases
//   d'un pays vert ou d'une plage. Pentes : part de l'île au-delà de 31° et de 45°.
const N8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const r1 = (v) => Math.round(v * 10) / 10;

export default async function ({ seed, imp, grid }) {
  const L = await imp('land'), R = await imp('relief'), H = 500, W = H * 2 + 1, out = {};
  const kind = new Uint8Array(W * W), lv = new Float32Array(W * W), c = grid.createChunkCache(seed, 256), q = {}; // 1 ruisseau, 2 autre eau (lac, mer, fleuve), 3 ravin à sec
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const g = L.elev.at(seed, i - H, j - H, 0), k = j * W + i; kind[k] = g.rv === 1 && g.e >= 0.2 ? 1 : g.rv === 2 || g.e < 0.2 ? 2 : g.bank > 0.6 && !g.rv && g.rn < 0.012 && g.rw < 0.002 ? 3 : 0; }
  const seen = new Uint8Array(W * W), list = []; let dry = 0; for (let k = 0; k < W * W; k++) if (kind[k] === 3) dry++;
  for (let k0 = 0; k0 < W * W; k0++) { if (kind[k0] !== 1 || seen[k0]) continue; const C = [k0]; seen[k0] = 1; for (let h = 0; h < C.length; h++) { const i = C[h] % W, j = (C[h] / W) | 0; for (const [a, b] of N8) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= W) continue; const n = y * W + x; if (kind[n] === 1 && !seen[n]) { seen[n] = 1; C.push(n); } } } if (C.length >= 6) list.push(C); }
  let blind = 0, up = 0, worst = 0, cells = 0, len = 0;
  for (const C of list) { // distance à l'issue (parcours en largeur dans le cours) ; niveau de l'eau de chaque case
    cells += C.length; const D = new Map(), Q = []; for (const k of C) { const i = k % W, j = (k / W) | 0; lv[k] = R.reliefCell(c, i - H, j - H, q).water; if (lv[k] !== lv[k]) lv[k] = q.walk; if (N8.some(([a, b]) => kind[(j + b) * W + i + a] === 2)) { D.set(k, 0); Q.push(k); } }
    if (!Q.length) { blind++; continue; }
    const P = new Map(); for (let h = 0; h < Q.length; h++) { const k = Q[h], i = k % W, j = (k / W) | 0; for (const [a, b] of N8) { const n = (j + b) * W + i + a; if (kind[n] === 1 && !D.has(n)) { D.set(n, D.get(k) + 1); P.set(n, k); Q.push(n); } } }
    let far = Q[Q.length - 1], rise = 0; len += D.get(far); for (let k = far; P.has(k); k = P.get(k)) rise += Math.max(0, lv[P.get(k)] - lv[k] - 0.02); up += rise; worst = Math.max(worst, rise);
  }
  out['cours d\'eau'] = list.length; out['cours : longueur moyenne (cases)'] = Math.round(len / Math.max(1, list.length - blind)); out['cours : cases'] = cells;
  out['!cours sans issue (n\'atteint aucune eau)'] = blind; out['!eau qui remonte, en tout (m)'] = r1(up); out['!eau qui remonte, pire cours (m)'] = r1(worst); out['!ravins à sec (cases)'] = dry;
  // Relief : pentes sur toute l'île (une case sur 3), et falaises en pleine campagne
  let steep = 0, land = 0, cliff = 0; for (let y = -480; y <= 480; y += 3) for (let x = -480; x <= 480; x += 3) { const k = (y + H) * W + x + H; if (kind[k] === 2) continue; land++; const s = R.slopeAt(c, x, y); if (s > 0.6) steep++; if (s > 1) cliff++; }
  out['pentes de plus de 31° (%)'] = r1(steep / land * 100); out['falaises de plus de 45° (%)'] = r1(cliff / land * 100);
  // Neige : névés collés à la prairie, à la grève ou au marais
  let snow = 0, odd = 0, low = 0; const a = {}, b2 = {}, B = await imp('biome'); for (let y = -480; y <= 480; y += 3) for (let x = -480; x <= 480; x += 3) { B.sampleBiome(seed, x, y, a); if (a.b !== 8 || a.e < 0.2) continue; snow++; let bad = 0; for (const [i, j] of N8) { const n = B.sampleBiome(seed, x + i * 3, y + j * 3, b2).b; if (n !== 8 && n !== 4) bad = 1; } odd += bad; if (a.z < 4) low++; }
  out['névés (% de l\'île, 1 case sur 9)'] = r1(snow / land * 100); out['!névés à 3 cases d\'un pays vert ou d\'une plage (%)'] = snow ? r1(odd / snow * 100) : 0; out['névés en Z1 à Z3 (% des névés)'] = snow ? r1(low / snow * 100) : 0;
  return out;
}
