// scripts/beings/human/sculpt/identite.mjs — Un visage par habitant : la table des traits d'une tête (traits.mjs), lue par le shader des corps
// (www/textures/humans/face_sculpt_*_id.webp, sans perte). Un texel = un sommet de la tête (attribut _ROW du modèle, 1 = le premier) : déplacement à trait
// plein, puis déplacement de sa normale. Image de 256 de large, un pavé de `rows` lignes par trait et par nature (place, normale) ; 128 = rien.
//   rend { rows, size: { trait: m }, old } : hauteur d'un pavé, déplacement que vaut 127, décalage de la tête d'un vieux (www/src/face_data.js, FACE_ID)
import fs from 'node:fs';
import { encodeTexture } from '../../glb.mjs';
import { heads } from './tete.mjs';

export const NOR = 0.7; // déplacement de normale que vaut 127
export function writeId(kind, { Z, rows }, file) {
  const names = Object.keys(heads().kind[kind].trait), R = Math.ceil(rows.length / 256), W = 256, H = R * names.length * 2, D = new Uint8Array(W * H * 4).fill(128), size = {}; for (let i = 3; i < D.length; i += 4) D[i] = 255;
  names.forEach((name, t) => {
    const { d, q } = Z.traitOf(name), P = rows.map((v) => v.turn([d[v.h * 3], d[v.h * 3 + 1], d[v.h * 3 + 2]])), N = rows.map((v) => { const s = v.turn([q[v.h * 3], q[v.h * 3 + 1], q[v.h * 3 + 2]]), k = Math.hypot(...v.turn([1, 0, 0])) || 1; return s.map((e) => e / k); });
    let m = 1e-5; for (const p of P) for (const e of p) m = Math.max(m, Math.abs(e)); size[name] = +m.toFixed(5);
    [[P, m], [N, NOR]].forEach(([L, k], b) => L.forEach((p, i) => { const o = ((i % W) + W * (((i / W) | 0) + R * (t * 2 + b))) * 4; for (let c = 0; c < 3; c++) D[o + c] = Math.max(1, Math.min(255, Math.round(128 + 127 * p[c] / k))); }));
  });
  const top = rows.reduce((a, b) => (b.p[1] > a.p[1] ? b : a)), old = top.d[7].map((v) => +v.toFixed(5)); // le sommet du crâne ne fait que suivre le corps
  fs.writeFileSync(file, encodeTexture({ w: W, h: H, data: D }, 100, false, true).bytes); return { rows: R, size, old };
}
