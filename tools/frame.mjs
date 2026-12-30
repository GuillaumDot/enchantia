#!/usr/bin/env node
// tools/frame.mjs — La charpente que cache chaque bâtiment (www/models), mesurée sur ses triangles : hauteur de rive (où le mur finit et où
// le toit pose), hauteur du faîte, sens du faîte (x : le long de la façade, z : vers la rue), mur de pierre (il porte seul) ou pan de bois.
// Écrit www/src/frame_data.js (pur, généré : ne pas éditer), lu par frame.js. À relancer après tout changement d'un modèle bldg_, house_, hall_, tavern_.
//   node tools/frame.mjs            mesure et écrit        node tools/frame.mjs --check   dit si le fichier est à jour (code 1 sinon)
import fs from 'fs';
import path from 'path';
import { www } from './lib/repo.mjs';
import { glb, tris } from './lib/glb.mjs';

const { BLDG } = await import(path.join(www(), 'src', 'room_fit.js')), OUT = path.join(www(), 'src', 'frame_data.js'), out = {};
const top = (R, x, z) => { // hauteur du toit à la verticale de (x, z), ou -1
  let y = -1; for (const [a, b, c] of R) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    y = Math.max(y, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  return y;
};
const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
for (const k of Object.keys(BLDG)) {
  const g = glb(path.join(www(), 'models', k + '.glb')), T = tris(g), R = T.filter((t) => /roof/.test(t.node)), [x0, x1, z0, z1] = BLDG[k];
  let nx = 0, nz = 0; for (const [a, b, c] of R) { // pentes du toit : tournées vers la rue (faîte le long de la façade) ou vers les côtés
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    if (n[1] / l > 0.2 && n[1] / l < 0.97) { nx += Math.abs(n[0]); nz += Math.abs(n[2]); }
  }
  const axis = nx > nz * 1.05 ? 1 : 0, S = [-0.6, -0.35, -0.1, 0.12, 0.37, 0.62], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
  const ridge = med(S.map((f) => (axis ? top(R, cx + 0.03, cz + f * hd) : top(R, cx + f * hw, cz + 0.03)))), rn = g.json.nodes.find((q) => q.name === 'roof_detachable'), eave = rn && rn.translation ? rn.translation[1] : Math.min(...R.flat().map((p) => p[1]));
  const m = (g.json.materials.find((q) => /^wall/.test(q.name)) || {}).name || '';
  out[k] = [+eave.toFixed(2), +ridge.toFixed(2), axis, /stone/.test(m) ? 1 : 0, +hw.toFixed(2), +hd.toFixed(2)]; if (process.argv.includes('--show')) console.log(k.padEnd(18), out[k].join(' '), m, (nx / nz).toFixed(2));
}
const txt = `// www/src/frame_data.js — Généré par tools/frame.mjs (ne pas éditer) : modèle -> [rive, faîte (m), sens du faîte (0 : x, 1 : z), mur porteur de pierre, demi-largeur, demi-profondeur des murs (m)].\nexport const FRAME_DATA = Object.freeze(${JSON.stringify(out).replace(/\],/g, '],\n  ')});\n`;
if (process.argv.includes('--check')) { const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === txt; console.log(ok ? 'frame_data.js : à jour' : '✗ frame_data.js : relancer node tools/frame.mjs'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(OUT, txt); console.log(Object.keys(out).length + ' bâtiments mesurés');
