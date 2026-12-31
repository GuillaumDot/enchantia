// scripts/beings/human/infant.mjs — Nourrisson emmailloté (sans squelette) : tête ronde et joues pleines, un poing sorti, lange croisé sur la
// poitrine, bandelettes en hélice, capuche ourlée. Modelé debout, face +Z, comme les autres corps (la peinture du visage et les matières
// du jeu se lisent dans ce repère) ; le nœud le couche sur le dos, tête vers +Z. Régions : 0 peau, 1 lange, 5 capuche, 9 bandelettes et ourlet.
import fs from 'node:fs';
import { makeBody } from '../sdf.mjs';
import { ss } from './wear/base.mjs';
import { soft, fieldOf } from './wear/cut.mjs';
import { girdle, sheet, merge } from './wear/trim.mjs';
import { graft } from './hglb.mjs';
import { paintFace, faceGeo, FACES } from './face.mjs';
import { encodeTexture } from '../glb.mjs';

const oval = (y0, w, h, z0) => (x, y, z) => Math.min((1 - Math.hypot(x / w, (y - y0) / h)) * Math.min(w, h), z - z0);
export const LIE = { rotation: [0, Math.SQRT1_2, Math.SQRT1_2, 0], scale: [1, 1, 1], translation: [0, 0.079, -0.296] }; // couché : Z -> Y, Y -> Z

export function infant(lod = 0) {
  const skin = { tag: 0, part: 'Head', bone: 'Head' }, H = makeBody({ k: 0.018, ...skin });
  H.ball([0, 0.507, -0.004], [0.0555, 0.061, 0.0625]); // crâne rond
  H.ball([0, 0.518, 0.018], [0.047, 0.036, 0.042], { k: 0.016 }); // front bombé
  H.ball([0, 0.479, 0.012], [0.047, 0.039, 0.045]); // bas du visage
  for (const s of [1, -1]) {
    H.ball([0.024 * s, 0.471, 0.035], [0.0215, 0.0195, 0.02], { k: 0.014 }); // joues pleines
    H.ball([0.0205 * s, 0.4955, 0.058], [0.012, 0.0085, 0.009], { k: 0.007, cut: true }); // orbite douce
    H.ball([0.0205 * s, 0.4955, 0.0505], [0.011, 0.0082, 0.008], { k: 0.006 }); // paupière
  }
  H.ball([0, 0.4555, 0.041], [0.014, 0.011, 0.013], { k: 0.011 }); // petit menton rond
  H.cone([0, 0.495, 0.055], [0, 0.482, 0.064], 0.0048, 0.0062, { k: 0.007 }); // petit nez
  H.ball([0, 0.4815, 0.0645], [0.0062, 0.0052, 0.0058], { k: 0.005 }); // pointe du nez
  for (const s of [1, -1]) H.ball([0.0058 * s, 0.48, 0.061], [0.0042, 0.0036, 0.0044], { k: 0.004 }); // ailes du nez
  H.ball([0, 0.4695, 0.0555], [0.011, 0.004, 0.0054], { k: 0.005 }); H.ball([0, 0.4638, 0.0542], [0.0092, 0.004, 0.005], { k: 0.005 }); // lèvres douces
  // Poing sorti du lange : plus lisible, pouce détaché et doigts serrés
  const F = makeBody({ k: 0.004, ...skin }), fist = [0.03, 0.392, 0.068]; F.ball(fist, [0.016, 0.014, 0.0125]); F.cone(fist, [0.043, 0.366, 0.052], 0.0105, 0.012);
  for (let i = 0; i < 4; i++) F.cone([fist[0] - 0.0115 + i * 0.0076, fist[1] + 0.0085, fist[2] + 0.004], [fist[0] - 0.0105 + i * 0.007, fist[1] - 0.0045, fist[2] + 0.011], 0.0048, 0.0045, { k: 0.0025 }); F.cone([0.016, 0.391, 0.0745], [0.026, 0.399, 0.081], 0.005, 0.0044, { k: 0.0025 });

  const B = makeBody({ k: 0.03, tag: 1, part: 'Torso', bone: 'Chest' }); // lange : épaules douces, ventre rond, genoux un peu pliés, pieds
  B.ball([0, 0.375, -0.004], [0.094, 0.062, 0.07]); B.cone([0, 0.35, -0.002], [0, 0.21, 0.004], 0.08, 0.072, { s: [1.14, 1, 0.96] }); B.cone([0, 0.21, 0.005], [0, 0.075, 0.004], 0.071, 0.048, { s: [1.1, 1, 0.98] }); B.ball([0, 0.052, 0.014], [0.05, 0.048, 0.062]); B.cone([0, 0.42, -0.012], [0, 0.46, -0.012], 0.054, 0.049);
  const wrap = (x, y, z) => { const t = (y - 0.36) + 0.62 * x; return z > 0 ? 0.0055 * ss(-0.004, 0.004, t) : 0; }, creases = (x, y, z) => 0.0022 * Math.sin(y * 105 + x * 38 + 1.4 * Math.sin(x * 30)) + 0.0014 * Math.sin(Math.atan2(x, z) * 7 + y * 40), relief = (x, y, z) => wrap(x, y, z) * (y > 0.24 ? 1 : 0.4) + creases(x, y, z), f = fieldOf(B, relief);

  const C = makeBody({ k: 0.03, tag: 5, part: 'Torso', bone: 'Head' }); C.ball([0, 0.511, -0.009], [0.0665, 0.0735, 0.0725]); C.cone([0, 0.545, -0.045], [0, 0.55, -0.062], 0.03, 0.014); C.cone([0, 0.46, -0.008], [0, 0.4, -0.006], 0.066, 0.082, { s: [1.12, 1, 0.92] });
  const face = oval(0.489, 0.045, 0.056, 0.004), low = (x, y, z) => 0.388 + 0.01 * Math.cos(Math.atan2(x, z) * 2) + 0.028 * ss(0.03, 0.09, z) * ss(0.07, 0.0, Math.abs(x)) - y;
  const T = (n) => (lod ? Math.round(n * 0.45) : n), band = (y0, a0, k) => girdle(f, (a) => y0 + k * Math.sin(a + a0), 0.0135, { n: lod ? 8 : 13, out: 0.0032, reg: 9, bevel: 0.6, ao: 0.8 });
  const parts = merge(
    soft({ G: H, h: 0.0022, tris: T(500), split: false, rim: 0, ao: 0.012, weight: (x, y, z) => (z > 0.02 ? 3.5 : 0.35) }), soft({ G: F, h: 0.002, tris: T(140), split: false, rim: 0, ao: 0.008 }),
    soft({ G: B, h: 0.004, tris: T(420), relief, split: false, rim: 0, ao: 0.02 }),
    soft({ G: C, h: 0.0034, tris: T(300), split: false, open: [face, low], marks: [[oval(0.489, 0.0505, 0.0615, 0.0), 9]], relief: (x, y, z) => 0.002 * Math.sin(Math.atan2(x, z + 0.01) * 9 + y * 60) * ss(0.02, -0.02, z), line: (x, y, z) => z > 0.012 && y > 0.43, rim: 0.004, ao: 0.014 }),
    band(0.318, 0.4, 0.016), band(0.262, Math.PI + 0.4, 0.016), band(0.205, 0.4, 0.015), band(0.148, Math.PI + 0.4, 0.013), band(0.095, 0.4, 0.01));
  const O = { pos: [], nor: [], uv: [], col: [], reg: [], idx: [] }; for (const m of parts) { const b = O.reg.length; O.pos.push(...m.pos); O.nor.push(...m.nor); O.reg.push(...m.reg.map((r) => (r === 'Head' ? 0 : r))); O.col.push(...m.ao); for (let i = 0; i < m.reg.length; i++) O.uv.push(0.5 + Math.atan2(m.pos[i * 3], m.pos[i * 3 + 2]) / (2 * Math.PI), m.pos[i * 3 + 1] / 0.58); for (const i of m.idx) O.idx.push(b + i); }
  const P = parts[0].pos, box = [[9, 9, 9], [-9, -9, -9]]; for (let i = 0; i < P.length; i++) { box[0][i % 3] = Math.min(box[0][i % 3], P[i]); box[1][i % 3] = Math.max(box[1][i % 3], P[i]); } O.box = box; return O;
}
// Boîte du visage lue par le jeu (gfx_cloth_tex.INFANT) : largeur et hauteur de la tête nue, fixes pour que la peinture tombe juste.
export const BOX = [[-0.0575, 0.442, 0], [0.0575, 0.5685, 0.08]];
export function buildInfant(src, out, tex) {
  const o = infant(), bytes = graft(src, out, { human_infant_mesh: o }, { nodes: { human_infant_mesh: LIE } });
  const fb = { w: BOX[1][0] - BOX[0][0], h: BOX[1][1] - BOX[0][1], top: BOX[1][1] }, un = (x, y) => [x, y], e = encodeTexture(paintFace(FACES.infant, fb, un, 256), 90, true); fs.writeFileSync(tex, e.bytes);
  return { bytes, tris: o.idx.length / 3, verts: o.reg.length, box: o.box, geo: faceGeo(FACES.infant, fb, un) };
}
