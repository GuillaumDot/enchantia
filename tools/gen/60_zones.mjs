// tools/gen/60_zones.mjs — Section « zones » de tools/gen.mjs : les deux îles et les 5 zones de la graine.
//   combinaison de variantes tirée par la graine (chiffres Z1..Z5 et indice 0..242) ; surface de chaque île, dans la côte et au
//   sec (km², 1 case sur 2) ; par zone PvE et par anneau PvP : surface au sec et pays (eau / forêt / marais / ouvert / roche, en %
//   de la zone) ; largeur mini du détroit d'eau profonde entre les deux îles (lignes parallèles à leur axe).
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
