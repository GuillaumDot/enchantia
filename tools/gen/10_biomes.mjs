// tools/gen/10_biomes.mjs — Section « biomes » de tools/gen.mjs : ce que le pays fait pousser, mesuré sur la graine.
//   parts des biomes et part d'arbres par biome (île entière, 1 case sur 3 ; arbres comptés sur les cases sauvages, stade 5) ;
//   rampe d'arbres en lisière (fenêtre ±288 en pleine résolution : distance d'une case de forêt à l'ouvert, et l'inverse) ;
//   variantes (part de leur biome), mares de marais (taille, trous d'une case), plage (largeur de la grève de mer sur 72 rayons,
//   rives de lac en grève), grève à sec (défaut « ! » : case de grève à plus de 6 cases de toute eau), coût de genCell.
const FR = ['prairie', 'pinède', 'forêt profonde', 'marais', 'hautes terres', 'lande', 'boulaie', 'tourbière', 'névés', 'grève'];
const pc = (a, b) => (b ? Math.round(a / b * 1000) / 10 : 0), med = (l) => (l.length ? l.slice().sort((a, b) => a - b)[l.length >> 1] : 0);

function dist(src, W) { // distance de chanfrein (cases) de chaque case à la source la plus proche (src : 1 = source)
  const D = new Float32Array(W * W), S2 = Math.SQRT2;
  for (let i = 0; i < W * W; i++) D[i] = src[i] ? 0 : 999;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const q = j * W + i; let d = D[q]; if (i) d = Math.min(d, D[q - 1] + 1); if (j) { d = Math.min(d, D[q - W] + 1); if (i) d = Math.min(d, D[q - W - 1] + S2); if (i < W - 1) d = Math.min(d, D[q - W + 1] + S2); } D[q] = d; }
  for (let j = W - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const q = j * W + i; let d = D[q]; if (i < W - 1) d = Math.min(d, D[q + 1] + 1); if (j < W - 1) { d = Math.min(d, D[q + W] + 1); if (i < W - 1) d = Math.min(d, D[q + W + 1] + S2); if (i) d = Math.min(d, D[q + W - 1] + S2); } D[q] = d; }
  return D;
}

export default async function ({ seed, imp, grid, town }) {
  const B = await imp('biome'), V = await imp('biome_var'), out = {}, a = {}, c = grid.createChunkCache(seed, 36);
  // 1. Île entière, 1 case sur 3 : parts des biomes, arbres par biome (cases sauvages), variantes
  const nb = new Array(10).fill(0), wild = new Array(10).fill(0), tree = new Array(10).fill(0), nv = new Array(12).fill(0), VN = V ? Object.keys(V.VAR) : []; let land = 0, trees = 0, free = 0;
  grid.getCell.sparse(c, true);
  for (let y = -498; y <= 498; y += 3) for (let x = -498; x <= 498; x += 3) {
    B.sampleBiome(seed, x, y, a); if (a.e < 0.2 || a.rv) continue;
    land++; nb[a.b]++; if (V) nv[V.variantOf(a)]++;
    const v = grid.getCell(c, x, y); if ((v & 15) === 4 || town.townCell(x, y)) continue;
    const t = ((v >> 10) & 3) === 2; free++; trees += t; if (((v >> 17) & 7) === 5) { wild[a.b]++; tree[a.b] += t; }
  }
  grid.getCell.sparse(c, false);
  for (let b = 0; b < 10; b++) out[`part ${FR[b]} (%)`] = pc(nb[b], land);
  out['arbres, toute la campagne (%)'] = pc(trees, free);
  for (let b = 0; b < 8; b++) out[`arbres ${FR[b]} (%)`] = pc(tree[b], wild[b]);
  const HOST = { FLOWERS: 0, BOCAGE: 0, OLD: 2, THICKET: 2, GAPS: 1, BLOOM: 5, SCREE: 5, REEDS: 3, CARR: 3, ALP: 4, FERNS: 6 };
  for (const k of VN) if (k !== 'NONE') out[`variante ${k} (% de ${FR[HOST[k]] ?? '?'})`] = pc(nv[V.VAR[k]], nb[HOST[k]] ?? land);
  // 2. Fenêtre ±288 en pleine résolution : lisières, mares, grève à sec, rives de lac
  const R = 288, W = R * 2, bio = new Uint8Array(W * W), tr = new Uint8Array(W * W), wl = new Uint8Array(W * W), wat = new Uint8Array(W * W), pool = new Uint8Array(W * W), lake = new Uint8Array(W * W);
  const t0 = performance.now();
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = i - R, y = j - R, q = j * W + i, v = grid.getCell(c, x, y), tc = town.townCell(x, y); B.sampleBiome(seed, x, y, a);
    bio[q] = a.b; wat[q] = (v & 15) === 4 ? 1 : 0; lake[q] = a.e < 0.2 ? 1 : 0;
    pool[q] = wat[q] && !tc && a.e >= 0.2 && !a.rv && (a.b === 3 || a.b === 7) ? 1 : 0;
    wl[q] = !wat[q] && !tc && ((v >> 17) & 7) === 5 ? 1 : 0; tr[q] = ((v >> 10) & 3) === 2 && !tc ? 1 : 0;
  }
  out['fenêtre ±288 : sampleBiome + genCell (µs par case)'] = Math.round((performance.now() - t0) / (W * W) * 1e5) / 100;
  const open = new Uint8Array(W * W), wood = new Uint8Array(W * W);
  for (let q = 0; q < W * W; q++) { open[q] = !wat[q] && (bio[q] === 0 || bio[q] === 5) ? 1 : 0; wood[q] = !wat[q] && (bio[q] === 1 || bio[q] === 2) ? 1 : 0; }
  const dO = dist(open, W), dF = dist(wood, W), ramp = new Map();
  for (let q = 0; q < W * W; q++) {
    if (!wl[q]) continue; const d = wood[q] ? Math.round(dO[q]) : open[q] ? -Math.round(dF[q]) : 0; if (!d || d < -6 || d > 12) continue;
    const r = ramp.get(d) || ramp.set(d, [0, 0]).get(d); r[0]++; r[1] += tr[q];
  }
  for (const d of [-6, -4, -2, -1, 1, 2, 4, 6, 8, 12]) { const r = ramp.get(d) || [0, 0]; out[`lisière ${d > 0 ? '+' : ''}${d} : arbres (%)`] = pc(r[1], r[0]); }
  let jump = 0; for (let d = -6; d < 12; d++) { const p = ramp.get(d || 1), n = ramp.get(d + 1 || 1); if (p && n && p !== n) jump = Math.max(jump, Math.abs(n[1] / n[0] - p[1] / p[0])); }
  out['lisière : plus grande marche entre deux cases (points)'] = Math.round(jump * 1000) / 10;
  // mares de marais et de tourbière : composantes de cases en eau (4 voisines)
  const seen = new Uint8Array(W * W), sizes = [], st = [];
  for (let q0 = 0; q0 < W * W; q0++) {
    if (!pool[q0] || seen[q0]) continue; let n = 0; st.push(q0); seen[q0] = 1;
    while (st.length) { const q = st.pop(), i = q % W; n++; for (const p of [q - 1, q + 1, q - W, q + W]) if (p >= 0 && p < W * W && pool[p] && !seen[p] && Math.abs((p % W) - i) <= 1) { seen[p] = 1; st.push(p); } }
    sizes.push(n);
  }
  out['mares de marais'] = sizes.length; out['mares : cases'] = sizes.reduce((s, n) => s + n, 0); out['mares : taille médiane (cases)'] = med(sizes);
  out['mares d\'une case (%)'] = pc(sizes.filter((n) => n === 1).length, sizes.length); out['mares de 6 à 25 cases (%)'] = pc(sizes.filter((n) => n >= 6 && n <= 25).length, sizes.length);
  // grève : loin de toute eau (défaut), et part des rives de lac en grève
  const dW = dist(wat, W); let shore = 0, dry = 0, rim = 0, rimS = 0;
  for (let j = 8; j < W - 8; j++) for (let i = 8; i < W - 8; i++) {
    const q = j * W + i; if (wat[q]) continue;
    if (bio[q] === 9) { shore++; if (dW[q] > 6) dry++; }
    if (lake[q - 1] || lake[q + 1] || lake[q - W] || lake[q + W]) { rim++; rimS += bio[q] === 9; }
  }
  out['cases de grève (fenêtre)'] = shore; out['!grève à plus de 6 cases de l\'eau'] = dry; out['rives de lac en grève (%)'] = pc(rimS, rim);
  // plage de mer : cases de grève d'affilée avant la mer, sur 72 rayons
  const wid = [];
  for (let k = 0; k < 72; k++) {
    const an = k * Math.PI / 36, cx = Math.cos(an), cy = Math.sin(an); let r = 540;
    while (r > 300 && (B.sampleBiome(seed, Math.round(cx * r), Math.round(cy * r), a), a.e < 0.2)) r--; // première terre en venant du large
    let n = 0; while (n < 40 && (B.sampleBiome(seed, Math.round(cx * (r - n)), Math.round(cy * (r - n)), a), a.b === 9 && a.e >= 0.2)) n++;
    wid.push(n);
  }
  out['plage de mer : largeur moyenne (cases)'] = Math.round(wid.reduce((s, n) => s + n, 0) / wid.length * 10) / 10; out['plage de mer : largeur médiane'] = med(wid); out['plage de mer : rayons sans grève (sur 72)'] = wid.filter((n) => !n).length;
  // coût : genCell seul sur 4 chunks neufs, meilleur de 3 passes
  let best = 1e9;
  for (let p = 0; p < 3; p++) { const g = grid.createChunkCache(seed, 16), t1 = performance.now(); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) grid.getCell(g, 64 + x + p * 64, 160 + y); best = Math.min(best, (performance.now() - t1) / 4096 * 1e3); }
  out['genCell (µs par case)'] = Math.round(best * 100) / 100;
  return out;
}
