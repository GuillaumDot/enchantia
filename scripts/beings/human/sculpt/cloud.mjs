// scripts/beings/human/sculpt/cloud.mjs — Un corps sculpté hors de l'atelier (perso_retour.glb, 74 os, pose en A) lu en nuages, un par
// objet (Corps, Yeux, Sourcils, Cheveux) : { pos, nor, tri, mat, w } ; w = un { os: poids } par sommet, mat = nom de matière par triangle.
// Les sommets doublés par une matière sont recollés : une seule peau. Repère du jeu : Y en haut, face à +Z, gauche = +X.
import { readGlb, accessor } from '../../../../tools/lib/glb.mjs';

export function readCloud(file) {
  const g = readGlb(file), J = g.json, names = J.skins[0].joints.map((j) => J.nodes[j].name), out = {};
  for (const n of J.nodes) {
    if (n.mesh === undefined) continue; if (n.translation || n.rotation || n.scale) throw new Error(n.name + ' : transformation non appliquée');
    const o = { pos: [], nor: [], tri: [], mat: [], w: [] }, seen = new Map();
    for (const p of J.meshes[n.mesh].primitives) {
      const P = accessor(g, p.attributes.POSITION), N = accessor(g, p.attributes.NORMAL), b = accessor(g, p.attributes.JOINTS_0), W = accessor(g, p.attributes.WEIGHTS_0), ix = accessor(g, p.indices), id = [];
      for (let i = 0; i < P.length / 3; i++) {
        const q = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], k = q.map((v) => Math.round(v * 1e5)).join(); let v = seen.get(k);
        if (v === undefined) { v = o.w.length; seen.set(k, v); o.pos.push(...q); o.nor.push(0, 0, 0); const l = {}; for (let c = 0; c < 4; c++) if (W[i * 4 + c] > 0) l[names[b[i * 4 + c]]] = (l[names[b[i * 4 + c]]] || 0) + W[i * 4 + c]; o.w.push(l); }
        for (let c = 0; c < 3; c++) o.nor[v * 3 + c] += N[i * 3 + c]; id.push(v);
      }
      for (let t = 0; t < ix.length; t += 3) { const v = [id[ix[t]], id[ix[t + 1]], id[ix[t + 2]]]; if (new Set(v).size < 3) continue; o.tri.push(...v); o.mat.push(J.materials[p.material].name); }
    }
    for (let i = 0; i < o.w.length; i++) { const l = Math.hypot(o.nor[i * 3], o.nor[i * 3 + 1], o.nor[i * 3 + 2]) || 1; for (let c = 0; c < 3; c++) o.nor[i * 3 + c] /= l; }
    out[n.name] = o;
  }
  return out;
}
// quatre os au plus, poids de somme 1
export const top4 = (l) => { const e = Object.entries(l).filter((x) => x[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((k, x) => k + x[1], 0); return Object.fromEntries(e.map(([b, k]) => [b, k / s])); };
