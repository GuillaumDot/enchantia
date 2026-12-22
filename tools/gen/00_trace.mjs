// tools/gen/00_trace.mjs — Section de base de tools/gen.mjs : effectifs du tracé et empreintes qui ne doivent pas bouger
// (l'ordre des lots et des objets fixe les indices des pièces, des habitants et des objets déplaçables dans les sauvegardes ;
// « position des objets » est indicative : seul un objet de cour recalé sur sa maison peut la faire changer).
const H = (h, v) => Math.imul(h ^ (v | 0), 0x9e3779b1) >>> 0;
const hs = (h, s) => { for (let i = 0; i < s.length; i++) h = H(h, s.charCodeAt(i)); return h; };
export default async function ({ town, sites, grid, c }) {
  const T = town.SETTLEMENTS, S = sites.SITES; let lots = 0, props = 0, hl = 7, hp = 7, ho = 7, runs = 0, vide = 0, posts = 0, road = 0, solid = 0, hr = 7;
  for (const t of [...T, ...S]) {
    for (const l of t.lots || []) { lots++; hl = H(H(H(H(hl, t.id), Math.round(l.x * 4)), Math.round(l.y * 4)), Math.round((l.rot || 0) * 100)); if (l.door) hl = H(H(hl, l.door[0]), l.door[1]); }
    for (const p of t.props || []) { props++; ho = hs(H(ho, t.id), String(p.m || p.k || '')); hp = H(H(hs(H(hp, t.id), String(p.m || p.k || '')), Math.round((p.x || 0) * 4)), Math.round((p.y || 0) * 4)); }
    for (const r of t.fences || []) { runs++; const q = r.q || []; posts += q.length / 3; let sp = 0; for (let i = 2; i < q.length; i += 3) if (q[i] & 1) sp++; if (!sp) vide++; }
  }
  for (const r of town.ROADS) for (let i = 0; i < r.cells.length; i += 2) { road++; hr = H(H(hr, r.cells[i]), r.cells[i + 1]); if ((grid.getCell(c, r.cells[i], r.cells[i + 1]) >> 20) & 1) solid++; }
  return { bourgs: T.length, lieux: S.length, lots, objets: props, '=empreinte des lots': hl, '=empreinte des objets (ordre, modèle)': ho, 'position des objets': hp, 'tracés de clôture': runs, poteaux: posts, '!clôtures vides': vide, 'cases de route': road, '=empreinte des routes': hr, '!cases de route solides': solid };
}
