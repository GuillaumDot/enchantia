#!/usr/bin/env node
// tools/veil.mjs — Le voile sous l'aisselle : corps et pièces portées (www/models/human_*.glb, hm_*.glb) bras levés, sans navigateur.
// Une peau maillée bras baissés soude le bras au flanc ; bras levé, ce qui les relie s'étire en voile. Le bras gauche tourne à son
// épaule (de côté 60°, 100°, 140°, et droit devant 130°) par la peau linéaire du jeu ; on compte la surface des triangles étirés plus
// de deux fois et demie dont un bord dépasse 4 cm.
//   node tools/veil.mjs              une ligne par fichier qui s'étire : pire surface (cm²), plus long bord (cm), geste
//   node tools/veil.mjs --check      code de sortie 1 au-delà de la limite : 120 cm² pour un corps, 800 pour une pièce à manches, 3000
//                                    pour ce qui est jeté sur les épaules (le drap y monte avec le bras) ; remède : scripts/beings/human/apose.mjs
//   node tools/veil.mjs --only tunic filtre sur le nom ; --root /tmp/base : les modèles d'un autre arbre ; --all : toutes les lignes
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/repo.mjs';
import { readGlb, accessor, worlds } from './lib/glb.mjs';

const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; }, DIR = path.join(opt('--root') || ROOT, 'www/models'), ONLY = opt('--only'), max = (f) => (/^human_/.test(f) ? 120 : /capelet|shawl/.test(f) ? 3000 : 800);
const POSES = [['de côté 60°', 0, 60], ['de côté 100°', 0, 100], ['de côté 140°', 0, 140], ['devant 130°', -130, 0]], D = Math.PI / 180;
const mul = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
const rows = [];
for (const f of fs.readdirSync(DIR).filter((k) => /^(hm_|human_).*\.glb$/.test(k) && (!ONLY || k.includes(ONLY))).sort()) {
  const g = readGlb(path.join(DIR, f)), sk = g.json.skins && g.json.skins[0]; if (!sk) continue; const names = sk.joints.map((j) => g.json.nodes[j].name), arm = names.map((n) => /^(UpperArm|LowerArm|Hand)_L$/.test(n)), k0 = names.indexOf('UpperArm_L'); if (k0 < 0) continue;
  const W = worlds(g), ib = accessor(g, sk.inverseBindMatrices), B = names.map((_, k) => { const a = W[sk.joints[k]], b = ib.subarray(k * 16, k * 16 + 16), r = new Float64Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let q = 0; q < 4; q++) r[c * 4 + l] += a[q * 4 + l] * b[c * 4 + q]; return r; }), S = Array.from(W[sk.joints[k0]]).slice(12, 15);
  let worst = { a: 0, e: 0, pose: '' };
  for (const n of g.json.nodes) {
    if (n.mesh === undefined || /Stump|Prosthetic|ArmR/.test(n.name || '')) continue;
    for (const p of g.json.meshes[n.mesh].primitives) {
      const A = p.attributes; if (A.JOINTS_0 === undefined) continue; const P = accessor(g, A.POSITION), J = accessor(g, A.JOINTS_0), w = accessor(g, A.WEIGHTS_0), I = accessor(g, p.indices), cnt = P.length / 3, d = w[0] + w[1] + w[2] + w[3] > 2 ? 255 : 1;
      const rest = [], parts = []; for (let i = 0; i < cnt; i++) { const v = P.subarray(i * 3, i * 3 + 3), a = [0, 0, 0], b = [0, 0, 0]; let wa = 0; for (let c = 0; c < 4; c++) { const k = w[i * 4 + c] / d; if (!k) continue; const q = mul(B[J[i * 4 + c]], v), on = arm[J[i * 4 + c]]; if (on) wa += k; for (let x = 0; x < 3; x++) (on ? a : b)[x] += k * q[x]; } rest.push([0, 1, 2].map((x) => a[x] + b[x])); parts.push([a, b, wa]); }
      for (const [say, rx, rz] of POSES) {
        const cx = Math.cos(rx * D), sx = Math.sin(rx * D), cz = Math.cos(rz * D), sz = Math.sin(rz * D), pos = parts.map(([a, b, k]) => { if (!k) return b; const x = a[0] - S[0] * k, y = a[1] - S[1] * k, z = a[2] - S[2] * k, y1 = y * cx - z * sx, z1 = y * sx + z * cx; return [b[0] + S[0] * k + x * cz - y1 * sz, b[1] + S[1] * k + x * sz + y1 * cz, b[2] + S[2] * k + z1]; });
        const L = (Q, a, b) => Math.hypot(Q[a][0] - Q[b][0], Q[a][1] - Q[b][1], Q[a][2] - Q[b][2]); let area = 0, edge = 0;
        for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]]; let bad = 0; for (let c = 0; c < 3; c++) { const a = v[c], b = v[(c + 1) % 3], e = L(pos, a, b); if (e > 0.04 && e > 2.5 * L(rest, a, b)) { bad = 1; edge = Math.max(edge, e); } } if (!bad) continue; const [a, b, c] = v.map((i) => pos[i]), u = a.map((q, x) => b[x] - q), o = a.map((q, x) => c[x] - q); area += Math.hypot(u[1] * o[2] - u[2] * o[1], u[2] * o[0] - u[0] * o[2], u[0] * o[1] - u[1] * o[0]) / 2; }
        if (area > worst.a) worst = { a: area, e: edge, pose: say };
      }
    }
  }
  rows.push({ f, a: worst.a * 1e4, e: worst.e * 100, pose: worst.pose });
}
const bad = rows.filter((r) => r.a > max(r.f));
for (const r of rows.sort((a, b) => b.a - a.a)) if (r.a > max(r.f) || argv.includes('--all')) console.log(`${r.f.padEnd(30)} ${r.a.toFixed(0).padStart(5)} cm² étirés · bord ${r.e.toFixed(1).padStart(4)} cm · ${r.pose}`);
console.log(`${rows.length} fichiers · ${bad.length} avec un voile sous l'aisselle, bras levé`); if (argv.includes('--check') && bad.length) process.exit(1);
